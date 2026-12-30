import { createClerkClient } from "@clerk/backend";
import {
  getAppAnnouncement,
  getAppFlags,
  getAppPlanSettings,
  getAppReleaseConfig,
  logAdminAudit,
  writeConfigValue,
  type AppAnnouncement,
  type AppFeatureFlags,
  type AppPlanSettings,
  type AppReleaseConfig,
} from "./app-config-store";
import { ensureSchema, jsonResponse, type ServerEnv } from "./db";
import { sendWebPush } from "./web-push";

const SESSION_COOKIE = "ember_king_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i += 1) diff |= ab[i]! ^ bb[i]!;
  return diff === 0;
}

async function signPayload(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function getCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

function sessionSecret(env: ServerEnv): string {
  return env.KING_SESSION_SECRET || env.CLERK_SECRET_KEY || env.VAPID_PRIVATE_KEY || "";
}

async function verifyKingSession(request: Request, env: ServerEnv): Promise<string | null> {
  const token = getCookie(request, SESSION_COOKIE);
  const secret = sessionSecret(env);
  if (!token || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return null;
  const expected = await signPayload(payloadB64, secret);
  if (!timingSafeEqual(sig, expected)) return null;
  try {
    const parsed = JSON.parse(atob(payloadB64.replace(/-/g, "+").replace(/_/g, "/"))) as { email?: string; exp?: number };
    if (!parsed.email || !parsed.exp || Date.now() > parsed.exp) return null;
    return parsed.email;
  } catch {
    return null;
  }
}

function makeCookieHeader(value: string, maxAgeSeconds: number): string {
  return `${SESSION_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAgeSeconds}`;
}

async function listClerkUsers(env: ServerEnv): Promise<Map<string, { email: string; name: string }>> {
  const map = new Map<string, { email: string; name: string }>();
  if (!env.CLERK_SECRET_KEY) return map;
  try {
    const clerk = createClerkClient({ secretKey: env.CLERK_SECRET_KEY });
    const list = await clerk.users.getUserList({ limit: 100 });
    for (const u of list.data) {
      const primaryEmail =
        u.emailAddresses.find((e) => e.id === u.primaryEmailAddressId)?.emailAddress ??
        u.emailAddresses[0]?.emailAddress ??
        "";
      const name = [u.firstName, u.lastName].filter(Boolean).join(" ") || primaryEmail || u.id;
      map.set(u.id, { email: primaryEmail, name });
    }
  } catch {
    /* Fallback to D1 user IDs if Clerk API is temporarily unavailable. */
  }
  return map;
}

export async function handleKingApi(request: Request, env: ServerEnv, pathname: string): Promise<Response> {
  const db = env.EMBER_DB;
  if (!db) return jsonResponse({ error: "Database unavailable" }, 503);

  if (pathname === "/api/king/login") {
    if (request.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
    const adminEmail = env.KING_ADMIN_EMAIL?.trim().toLowerCase();
    const adminPassword = env.KING_ADMIN_PASSWORD?.trim();
    const secret = sessionSecret(env);
    if (!adminEmail || !adminPassword || !secret) {
      return jsonResponse({ error: "King admin credentials are not configured on the server." }, 503);
    }
    let body: { email?: unknown; password?: unknown };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return jsonResponse({ error: "Invalid request" }, 400);
    }
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!timingSafeEqual(email, adminEmail) || !timingSafeEqual(password, adminPassword)) {
      return jsonResponse({ error: "Invalid email or password." }, 401);
    }
    const payload = btoa(JSON.stringify({ email, exp: Date.now() + SESSION_TTL_MS }))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    const sig = await signPayload(payload, secret);
    await logAdminAudit(db, email, "login", "Signed in to King Console");
    return new Response(JSON.stringify({ ok: true, email }), {
      status: 200,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "set-cookie": makeCookieHeader(`${payload}.${sig}`, Math.floor(SESSION_TTL_MS / 1000)),
      },
    });
  }

  if (pathname === "/api/king/logout") {
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "set-cookie": makeCookieHeader("", 0),
      },
    });
  }

  const adminEmail = await verifyKingSession(request, env);
  if (!adminEmail) return jsonResponse({ error: "Unauthorized" }, 401);

  await ensureSchema(db);

  if (pathname === "/api/king/dashboard" && request.method === "GET") {
    const today = new Date().toISOString().slice(0, 10);
    const [
      flags,
      plans,
      release,
      announcement,
      catchesRow,
      devicesRows,
      pushRow,
      sentTodayRow,
      aiTodayRow,
      notesByUser,
      devicesByUser,
      userPlansRows,
      userControlRows,
      feedbackRows,
      auditRows,
      errorRows,
      clerkUsersMap,
    ] = await Promise.all([
      getAppFlags(db),
      getAppPlanSettings(db),
      getAppReleaseConfig(db),
      getAppAnnouncement(db),
      db.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN note_json LIKE '%\"reminder\":%' AND note_json NOT LIKE '%\"status\":\"completed\"%' AND note_json NOT LIKE '%\"status\":\"archived\"%' THEN 1 ELSE 0 END) AS reminders FROM ember_notes WHERE deleted = 0").first<{ total: number; reminders: number }>(),
      db.prepare("SELECT name, kind, platform FROM ember_devices").all<{ name: string; kind: string; platform: string }>(),
      db.prepare("SELECT COUNT(*) AS total FROM ember_push_subscriptions").first<{ total: number }>(),
      db.prepare("SELECT COUNT(*) AS total FROM ember_sent_notifications WHERE sent_at >= ?").bind(today).first<{ total: number }>(),
      db.prepare("SELECT COALESCE(SUM(count), 0) AS total FROM ember_ai_usage WHERE day = ?").bind(today).first<{ total: number }>(),
      db.prepare("SELECT user_id, COUNT(*) AS catches FROM ember_notes WHERE deleted = 0 GROUP BY user_id").all<{ user_id: string; catches: number }>(),
      db.prepare("SELECT user_id, COUNT(*) AS devices FROM ember_devices GROUP BY user_id").all<{ user_id: string; devices: number }>(),
      db.prepare("SELECT email, plan, note, granted_by, updated_at FROM ember_user_plans ORDER BY updated_at DESC").all<{ email: string; plan: string; note: string; granted_by: string; updated_at: string }>(),
      db.prepare("SELECT user_id, suspended, ai_daily_limit, note, updated_at FROM ember_user_controls").all<{ user_id: string; suspended: number; ai_daily_limit: number | null; note: string; updated_at: string }>(),
      db.prepare("SELECT id, user_id, user_email, message, audio_data_url, device_kind, status, created_at FROM ember_feedback ORDER BY created_at DESC LIMIT 100").all<{ id: string; user_id: string; user_email: string; message: string; audio_data_url: string; device_kind: string; status: string; created_at: string }>(),
      db.prepare("SELECT id, admin_email, action, detail, created_at FROM ember_audit_logs ORDER BY created_at DESC LIMIT 40").all<{ id: string; admin_email: string; action: string; detail: string; created_at: string }>(),
      db.prepare("SELECT id, source, message, stack, created_at FROM ember_error_logs ORDER BY created_at DESC LIMIT 40").all<{ id: string; source: string; message: string; stack: string; created_at: string }>(),
      listClerkUsers(env),
    ]);

    const userIds = new Set<string>([
      ...notesByUser.results.map((r) => r.user_id),
      ...devicesByUser.results.map((r) => r.user_id),
      ...clerkUsersMap.keys(),
    ]);
    const catchesMap = new Map(notesByUser.results.map((r) => [r.user_id, r.catches]));
    const devicesMap = new Map(devicesByUser.results.map((r) => [r.user_id, r.devices]));
    const planMap = new Map(userPlansRows.results.map((r) => [r.email.toLowerCase(), r.plan]));
    const controlMap = new Map(userControlRows.results.map((r) => [r.user_id, r]));

    const deviceBreakdown = { windows: 0, android: 0, iphone: 0, other: 0 };
    for (const d of devicesRows.results) {
      const n = d.name.toLowerCase();
      if (d.platform === "tauri" || n.includes("windows")) deviceBreakdown.windows += 1;
      else if (n.includes("android")) deviceBreakdown.android += 1;
      else if (n.includes("iphone") || n.includes("ipad")) deviceBreakdown.iphone += 1;
      else deviceBreakdown.other += 1;
    }

    const users = [...userIds].map((id) => {
      const info = clerkUsersMap.get(id);
      const email = info?.email ?? "";
      const ctrl = controlMap.get(id);
      return {
        id,
        name: info?.name ?? id,
        email,
        catches: catchesMap.get(id) ?? 0,
        devices: devicesMap.get(id) ?? 0,
        plan: (email && planMap.get(email.toLowerCase())) || "free",
        suspended: Boolean(ctrl?.suspended),
        aiDailyLimit: ctrl?.ai_daily_limit ?? null,
      };
    });

    return jsonResponse({
      adminEmail,
      stats: {
        users: userIds.size,
        catches: catchesRow?.total ?? 0,
        activeReminders: catchesRow?.reminders ?? 0,
        devices: devicesRows.results.length,
        pushSubscriptions: pushRow?.total ?? 0,
        pushesSentToday: sentTodayRow?.total ?? 0,
        aiToday: aiTodayRow?.total ?? 0,
        feedbackTotal: feedbackRows.results.length,
      },
      deviceBreakdown,
      flags,
      plans,
      release,
      announcement,
      userPlans: userPlansRows.results,
      users,
      feedback: feedbackRows.results,
      auditLogs: auditRows.results,
      errorLogs: errorRows.results,
    });
  }

  if (pathname === "/api/king/flags" && request.method === "POST") {
    const incoming = (await request.json()) as Partial<AppFeatureFlags>;
    const current = await getAppFlags(db);
    const next: AppFeatureFlags = {
      aiEnabled: typeof incoming.aiEnabled === "boolean" ? incoming.aiEnabled : current.aiEnabled,
      voiceCaptureEnabled: typeof incoming.voiceCaptureEnabled === "boolean" ? incoming.voiceCaptureEnabled : current.voiceCaptureEnabled,
      photoCaptureEnabled: typeof incoming.photoCaptureEnabled === "boolean" ? incoming.photoCaptureEnabled : current.photoCaptureEnabled,
      fileAttachmentsEnabled: typeof incoming.fileAttachmentsEnabled === "boolean" ? incoming.fileAttachmentsEnabled : current.fileAttachmentsEnabled,
      notchEnabled: typeof incoming.notchEnabled === "boolean" ? incoming.notchEnabled : current.notchEnabled,
      syncEnabled: typeof incoming.syncEnabled === "boolean" ? incoming.syncEnabled : current.syncEnabled,
      enforcePlans: typeof incoming.enforcePlans === "boolean" ? incoming.enforcePlans : current.enforcePlans,
    };
    await writeConfigValue(db, "flags", next);
    await logAdminAudit(db, adminEmail, "flags", JSON.stringify(incoming));
    return jsonResponse({ flags: next });
  }

  if (pathname === "/api/king/plans" && request.method === "POST") {
    const incoming = (await request.json()) as Partial<AppPlanSettings>;
    const current = await getAppPlanSettings(db);
    const next: AppPlanSettings = {
      plusPriceXaf: typeof incoming.plusPriceXaf === "number" && incoming.plusPriceXaf >= 0 ? Math.round(incoming.plusPriceXaf) : current.plusPriceXaf,
      studioPriceXaf: typeof incoming.studioPriceXaf === "number" && incoming.studioPriceXaf >= 0 ? Math.round(incoming.studioPriceXaf) : current.studioPriceXaf,
      aiDailyLimit: typeof incoming.aiDailyLimit === "number" && incoming.aiDailyLimit >= 1 ? Math.min(500, Math.round(incoming.aiDailyLimit)) : current.aiDailyLimit,
    };
    await writeConfigValue(db, "plans", next);
    await logAdminAudit(db, adminEmail, "plans", `plus=${next.plusPriceXaf}, studio=${next.studioPriceXaf}, aiLimit=${next.aiDailyLimit}`);
    return jsonResponse({ plans: next });
  }

  if (pathname === "/api/king/user-plan" && request.method === "POST") {
    const body = (await request.json()) as { email?: unknown; plan?: unknown; note?: unknown };
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const plan = body.plan === "studio" || body.plan === "plus" || body.plan === "free" ? body.plan : null;
    if (!email || !email.includes("@") || !plan) {
      return jsonResponse({ error: "Valid email and plan (free, plus, studio) required." }, 400);
    }
    if (plan === "free") {
      await db.prepare("DELETE FROM ember_user_plans WHERE email = ?").bind(email).run();
    } else {
      await db
        .prepare("INSERT INTO ember_user_plans (email, plan, note, granted_by, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(email) DO UPDATE SET plan = excluded.plan, note = excluded.note, granted_by = excluded.granted_by, updated_at = excluded.updated_at")
        .bind(email, plan, typeof body.note === "string" ? body.note.slice(0, 140) : "", adminEmail, new Date().toISOString())
        .run();
    }
    await logAdminAudit(db, adminEmail, "user-plan", `${email} -> ${plan}`);
    return jsonResponse({ ok: true, email, plan });
  }

  if (pathname === "/api/king/user-control" && request.method === "POST") {
    const body = (await request.json()) as { userId?: unknown; action?: unknown; aiDailyLimit?: unknown };
    const userId = typeof body.userId === "string" ? body.userId.trim() : "";
    const action = typeof body.action === "string" ? body.action : "";
    if (!userId) return jsonResponse({ error: "User ID required." }, 400);
    const now = new Date().toISOString();
    if (action === "suspend" || action === "unsuspend") {
      const suspended = action === "suspend" ? 1 : 0;
      await db
        .prepare("INSERT INTO ember_user_controls (user_id, suspended, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET suspended = excluded.suspended, updated_at = excluded.updated_at")
        .bind(userId, suspended, now)
        .run();
      await logAdminAudit(db, adminEmail, action, userId);
      return jsonResponse({ ok: true });
    }
    if (action === "set-ai-limit") {
      const limit = typeof body.aiDailyLimit === "number" && body.aiDailyLimit >= 1 ? Math.min(500, Math.round(body.aiDailyLimit)) : null;
      await db
        .prepare("INSERT INTO ember_user_controls (user_id, ai_daily_limit, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET ai_daily_limit = excluded.ai_daily_limit, updated_at = excluded.updated_at")
        .bind(userId, limit, now)
        .run();
      await logAdminAudit(db, adminEmail, "set-ai-limit", `${userId} -> ${limit ?? "default"}`);
      return jsonResponse({ ok: true });
    }
    if (action === "reset-ai-today") {
      const today = now.slice(0, 10);
      await db.prepare("DELETE FROM ember_ai_usage WHERE user_key = ? AND day = ?").bind(`user:${userId}`, today).run();
      await logAdminAudit(db, adminEmail, "reset-ai-today", userId);
      return jsonResponse({ ok: true });
    }
    if (action === "disconnect-devices") {
      await db.batch([
        db.prepare("DELETE FROM ember_devices WHERE user_id = ?").bind(userId),
        db.prepare("DELETE FROM ember_push_subscriptions WHERE user_id = ?").bind(userId),
      ]);
      await logAdminAudit(db, adminEmail, "disconnect-devices", userId);
      return jsonResponse({ ok: true });
    }
    return jsonResponse({ error: "Unknown action." }, 400);
  }

  if (pathname === "/api/king/announcement" && request.method === "POST") {
    const body = (await request.json()) as Partial<AppAnnouncement>;
    const next: AppAnnouncement = {
      id: typeof body.id === "string" && body.id.trim() ? body.id.trim() : `ann_${Date.now().toString(36)}`,
      enabled: Boolean(body.enabled),
      title: typeof body.title === "string" ? body.title.trim().slice(0, 120) : "",
      body: typeof body.body === "string" ? body.body.trim().slice(0, 300) : "",
      tone: body.tone === "warning" ? "warning" : "info",
    };
    await writeConfigValue(db, "announcement", next);
    await logAdminAudit(db, adminEmail, "announcement", `${next.enabled ? "ON" : "OFF"}: ${next.title}`);
    return jsonResponse({ announcement: next });
  }

  if (pathname === "/api/king/release" && request.method === "POST") {
    const body = (await request.json()) as Partial<AppReleaseConfig> & { promoteStaged?: boolean };
    const current = await getAppReleaseConfig(db);
    const next: AppReleaseConfig = {
      liveVersion: typeof body.liveVersion === "string" && body.liveVersion.trim() ? body.liveVersion.trim() : current.liveVersion,
      stagedVersion: typeof body.stagedVersion === "string" && body.stagedVersion.trim() ? body.stagedVersion.trim() : current.stagedVersion,
      liveDesktopUrl: typeof body.liveDesktopUrl === "string" ? body.liveDesktopUrl.trim() : current.liveDesktopUrl,
      stagedDesktopUrl: typeof body.stagedDesktopUrl === "string" ? body.stagedDesktopUrl.trim() : current.stagedDesktopUrl,
      testerEmails: Array.isArray(body.testerEmails)
        ? body.testerEmails.map((e) => String(e).trim().toLowerCase()).filter(Boolean)
        : current.testerEmails,
      notes: typeof body.notes === "string" ? body.notes.slice(0, 500) : current.notes,
    };
    if (body.promoteStaged) {
      next.liveVersion = next.stagedVersion;
      if (next.stagedDesktopUrl) next.liveDesktopUrl = next.stagedDesktopUrl;
    }
    await writeConfigValue(db, "release", next);
    await logAdminAudit(db, adminEmail, body.promoteStaged ? "release-promote" : "release-stage", `live=${next.liveVersion}, staged=${next.stagedVersion}`);
    return jsonResponse({ release: next });
  }

  if (pathname === "/api/king/feedback" && request.method === "POST") {
    const body = (await request.json()) as { id?: unknown; status?: unknown };
    const id = typeof body.id === "string" ? body.id.trim() : "";
    const status = body.status === "new" || body.status === "reviewed" || body.status === "resolved" ? body.status : null;
    if (!id || !status) return jsonResponse({ error: "Feedback id and valid status required." }, 400);
    await db.prepare("UPDATE ember_feedback SET status = ? WHERE id = ?").bind(status, id).run();
    await logAdminAudit(db, adminEmail, "feedback-status", `${id} -> ${status}`);
    return jsonResponse({ ok: true });
  }

  if (pathname === "/api/king/ai-health" && request.method === "POST") {
    const checks: Array<{ provider: string; status: string; detail: string; ms: number }> = [];
    const probe = async (name: string, hasKey: boolean, fn: () => Promise<Response>) => {
      if (!hasKey) {
        checks.push({ provider: name, status: "missing", detail: "API key not set", ms: 0 });
        return;
      }
      const start = Date.now();
      try {
        const res = await fn();
        checks.push({ provider: name, status: res.ok ? "ok" : `error (${res.status})`, detail: res.ok ? "Reachable" : res.statusText, ms: Date.now() - start });
      } catch (err) {
        checks.push({ provider: name, status: "error", detail: err instanceof Error ? err.message : "Failed", ms: Date.now() - start });
      }
    };

    await Promise.all([
      probe("Groq", Boolean(env.GROQ_API_KEY), () =>
        fetch("https://api.groq.com/openai/v1/models", { headers: { authorization: `Bearer ${env.GROQ_API_KEY}` } }),
      ),
      probe("Mistral", Boolean(env.MISTRAL_API_KEY), () =>
        fetch("https://api.mistral.ai/v1/models", { headers: { authorization: `Bearer ${env.MISTRAL_API_KEY}` } }),
      ),
      probe("OpenRouter", Boolean(env.OPENROUTER_API_KEY), () =>
        fetch("https://openrouter.ai/api/v1/models", { headers: { authorization: `Bearer ${env.OPENROUTER_API_KEY}` } }),
      ),
      probe("Gemini", Boolean(env.GEMINI_API_KEY), () =>
        fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(env.GEMINI_API_KEY || "")}`),
      ),
    ]);
    return jsonResponse({ checks });
  }

  if (pathname === "/api/king/push-broadcast" && request.method === "POST") {
    if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
      return jsonResponse({ error: "VAPID push keys are not configured." }, 503);
    }
    const body = (await request.json()) as { title?: unknown; message?: unknown; url?: unknown; mode?: unknown };
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 80) : "";
    const message = typeof body.message === "string" ? body.message.trim().slice(0, 240) : "";
    const targetUrl = typeof body.url === "string" && body.url.startsWith("/") ? body.url : "/home";
    const mode = body.mode === "all" ? "all" : "test";
    if (!title || !message) return jsonResponse({ error: "Title and message are required." }, 400);

    let subs: Array<{ user_id: string; endpoint: string; p256dh: string; auth: string }> = [];
    if (mode === "test") {
      const clerkUsers = await listClerkUsers(env);
      const adminIds = [...clerkUsers.entries()].filter(([, u]) => u.email.toLowerCase() === adminEmail).map(([id]) => id);
      if (adminIds.length) {
        const rows = await db
          .prepare("SELECT user_id, endpoint, p256dh, auth FROM ember_push_subscriptions WHERE user_id = ?")
          .bind(adminIds[0])
          .all<{ user_id: string; endpoint: string; p256dh: string; auth: string }>();
        subs = rows.results;
      }
    } else {
      const rows = await db
        .prepare("SELECT user_id, endpoint, p256dh, auth FROM ember_push_subscriptions LIMIT 500")
        .all<{ user_id: string; endpoint: string; p256dh: string; auth: string }>();
      subs = rows.results;
    }

    const vapid = {
      publicKey: env.VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY,
      subject: env.VAPID_SUBJECT || "mailto:contact@miguelyango.com",
    };

    let sent = 0;
    let removed = 0;
    for (const sub of subs) {
      try {
        const res = await sendWebPush(sub, { title, body: message, noteId: "", tag: "ember-broadcast", url: targetUrl } as never, vapid);
        if (res.ok) sent += 1;
        else if (res.gone) {
          removed += 1;
          await db.prepare("DELETE FROM ember_push_subscriptions WHERE user_id = ? AND endpoint = ?").bind(sub.user_id, sub.endpoint).run();
        }
      } catch {
        /* continue */
      }
    }
    await logAdminAudit(db, adminEmail, "push-broadcast", `${mode}: "${title}" -> sent=${sent}, cleaned=${removed}`);
    return jsonResponse({ ok: true, sent, total: subs.length, removed });
  }

  if (pathname === "/api/king/email-broadcast" && request.method === "POST") {
    if (!env.BREVO_API_KEY) return jsonResponse({ error: "BREVO_API_KEY is not configured." }, 503);
    const body = (await request.json()) as {
      subject?: unknown;
      message?: unknown;
      senderEmail?: unknown;
      senderName?: unknown;
      mode?: unknown;
      testEmail?: unknown;
    };
    const subject = typeof body.subject === "string" ? body.subject.trim().slice(0, 140) : "";
    const message = typeof body.message === "string" ? body.message.trim().slice(0, 8000) : "";
    const senderEmail =
      typeof body.senderEmail === "string" && body.senderEmail.includes("@")
        ? body.senderEmail.trim()
        : "migzyyango@gmail.com";
    const senderName = typeof body.senderName === "string" && body.senderName.trim() ? body.senderName.trim().slice(0, 60) : "Miguel from Ember";
    const mode = body.mode === "all" ? "all" : "test";
    const testEmail = typeof body.testEmail === "string" && body.testEmail.includes("@") ? body.testEmail.trim() : "migzyyango@gmail.com";

    if (!subject || !message) return jsonResponse({ error: "Subject and message are required." }, 400);

    let recipients: string[] = [];
    if (mode === "test") {
      recipients = [testEmail];
    } else {
      const clerkUsers = await listClerkUsers(env);
      recipients = [...new Set([...clerkUsers.values()].map((u) => u.email.trim()).filter((e) => e.includes("@")))];
    }
    if (!recipients.length) return jsonResponse({ error: "No recipient emails found." }, 400);

    const escaped = message
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\n/g, "<br>");
    const htmlContent = `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;line-height:1.6;color:#1b1b1a"><h2 style="margin:0 0 12px">${subject.replace(/</g, "&lt;")}</h2><p>${escaped}</p><hr style="border:0;border-top:1px solid #e5e5e0;margin:24px 0"><p style="font-size:12px;color:#666">Sent by Ember · <a href="https://ember.miguelyango.com">ember.miguelyango.com</a></p></div>`;

    let sent = 0;
    let failed = 0;
    let lastError = "";
    for (const to of recipients) {
      try {
        const res = await fetch("https://api.brevo.com/v3/smtp/email", {
          method: "POST",
          headers: { "api-key": env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({
            sender: { email: senderEmail, name: senderName },
            replyTo: { email: senderEmail, name: senderName },
            to: [{ email: to }],
            subject,
            htmlContent,
            textContent: message,
          }),
        });
        if (res.ok) {
          sent += 1;
        } else {
          failed += 1;
          lastError = await res.text().catch(() => `HTTP ${res.status}`);
        }
      } catch (err) {
        failed += 1;
        lastError = err instanceof Error ? err.message : "Network error";
      }
    }
    await logAdminAudit(db, adminEmail, "email-broadcast", `${mode} from ${senderEmail}: "${subject}" -> sent=${sent}, failed=${failed}`);
    return jsonResponse({ ok: sent > 0, sent, failed, total: recipients.length, ...(lastError ? { lastError: lastError.slice(0, 200) } : {}) });
  }

  if (pathname === "/api/king/errors/clear" && request.method === "POST") {
    await db.prepare("DELETE FROM ember_error_logs").run();
    await logAdminAudit(db, adminEmail, "errors-clear", "Cleared server error logs");
    return jsonResponse({ ok: true });
  }

  return jsonResponse({ error: "Not found" }, 404);
}
