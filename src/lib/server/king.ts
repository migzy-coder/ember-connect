import { createClerkClient } from "@clerk/backend";
import {
  getAppFlags,
  getAppPlanSettings,
  getAppReleaseConfig,
  writeConfigValue,
  type AppFeatureFlags,
  type AppPlanSettings,
  type AppReleaseConfig,
} from "./app-config-store";
import { ensureSchema, jsonResponse, type ServerEnv } from "./db";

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
      catchesRow,
      devicesRow,
      pushRow,
      aiTodayRow,
      notesByUser,
      devicesByUser,
      userPlansRows,
      feedbackRows,
    ] = await Promise.all([
      getAppFlags(db),
      getAppPlanSettings(db),
      getAppReleaseConfig(db),
      db.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN note_json LIKE '%\"reminder\":%' AND note_json NOT LIKE '%\"status\":\"completed\"%' AND note_json NOT LIKE '%\"status\":\"archived\"%' THEN 1 ELSE 0 END) AS reminders FROM ember_notes WHERE deleted = 0").first<{ total: number; reminders: number }>(),
      db.prepare("SELECT COUNT(*) AS total FROM ember_devices").first<{ total: number }>(),
      db.prepare("SELECT COUNT(*) AS total FROM ember_push_subscriptions").first<{ total: number }>(),
      db.prepare("SELECT COALESCE(SUM(count), 0) AS total FROM ember_ai_usage WHERE day = ?").bind(today).first<{ total: number }>(),
      db.prepare("SELECT user_id, COUNT(*) AS catches FROM ember_notes WHERE deleted = 0 GROUP BY user_id").all<{ user_id: string; catches: number }>(),
      db.prepare("SELECT user_id, COUNT(*) AS devices FROM ember_devices GROUP BY user_id").all<{ user_id: string; devices: number }>(),
      db.prepare("SELECT email, plan, note, granted_by, updated_at FROM ember_user_plans ORDER BY updated_at DESC").all<{ email: string; plan: string; note: string; granted_by: string; updated_at: string }>(),
      db.prepare("SELECT id, user_id, user_email, message, audio_data_url, device_kind, status, created_at FROM ember_feedback ORDER BY created_at DESC LIMIT 100").all<{ id: string; user_id: string; user_email: string; message: string; audio_data_url: string; device_kind: string; status: string; created_at: string }>(),
    ]);

    const userIds = new Set<string>([
      ...notesByUser.results.map((r) => r.user_id),
      ...devicesByUser.results.map((r) => r.user_id),
    ]);
    const catchesMap = new Map(notesByUser.results.map((r) => [r.user_id, r.catches]));
    const devicesMap = new Map(devicesByUser.results.map((r) => [r.user_id, r.devices]));
    const planMap = new Map(userPlansRows.results.map((r) => [r.email.toLowerCase(), r.plan]));

    const clerkUsersMap = new Map<string, { email: string; name: string }>();
    if (env.CLERK_SECRET_KEY) {
      try {
        const clerk = createClerkClient({ secretKey: env.CLERK_SECRET_KEY });
        const list = await clerk.users.getUserList({ limit: 100 });
        for (const u of list.data) {
          userIds.add(u.id);
          const primaryEmail = u.emailAddresses.find((e) => e.id === u.primaryEmailAddressId)?.emailAddress ?? u.emailAddresses[0]?.emailAddress ?? "";
          const name = [u.firstName, u.lastName].filter(Boolean).join(" ") || primaryEmail || u.id;
          clerkUsersMap.set(u.id, { email: primaryEmail, name });
        }
      } catch {
        /* Fallback to D1 user IDs if Clerk API is temporarily unavailable. */
      }
    }

    const users = [...userIds].map((id) => {
      const info = clerkUsersMap.get(id);
      const email = info?.email ?? "";
      return {
        id,
        name: info?.name ?? id,
        email,
        catches: catchesMap.get(id) ?? 0,
        devices: devicesMap.get(id) ?? 0,
        plan: (email && planMap.get(email.toLowerCase())) || "free",
      };
    });

    return jsonResponse({
      adminEmail,
      stats: {
        users: userIds.size,
        catches: catchesRow?.total ?? 0,
        activeReminders: catchesRow?.reminders ?? 0,
        devices: devicesRow?.total ?? 0,
        pushSubscriptions: pushRow?.total ?? 0,
        aiToday: aiTodayRow?.total ?? 0,
        feedbackTotal: feedbackRows.results.length,
      },
      flags,
      plans,
      release,
      userPlans: userPlansRows.results,
      users,
      feedback: feedbackRows.results,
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
    return jsonResponse({ flags: next });
  }

  if (pathname === "/api/king/plans" && request.method === "POST") {
    const incoming = (await request.json()) as Partial<AppPlanSettings>;
    const current = await getAppPlanSettings(db);
    const next: AppPlanSettings = {
      plusPriceXaf: typeof incoming.plusPriceXaf === "number" && incoming.plusPriceXaf >= 0 ? Math.round(incoming.plusPriceXaf) : current.plusPriceXaf,
      studioPriceXaf: typeof incoming.studioPriceXaf === "number" && incoming.studioPriceXaf >= 0 ? Math.round(incoming.studioPriceXaf) : current.studioPriceXaf,
      aiDailyLimit: typeof incoming.aiDailyLimit === "number" && incoming.aiDailyLimit >= 1 ? Math.min(100, Math.round(incoming.aiDailyLimit)) : current.aiDailyLimit,
    };
    await writeConfigValue(db, "plans", next);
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
    return jsonResponse({ ok: true, email, plan });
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
    return jsonResponse({ release: next });
  }

  if (pathname === "/api/king/feedback" && request.method === "POST") {
    const body = (await request.json()) as { id?: unknown; status?: unknown };
    const id = typeof body.id === "string" ? body.id.trim() : "";
    const status = body.status === "new" || body.status === "reviewed" || body.status === "resolved" ? body.status : null;
    if (!id || !status) return jsonResponse({ error: "Feedback id and valid status required." }, 400);
    await db.prepare("UPDATE ember_feedback SET status = ? WHERE id = ?").bind(status, id).run();
    return jsonResponse({ ok: true });
  }

  return jsonResponse({ error: "Not found" }, 404);
}
