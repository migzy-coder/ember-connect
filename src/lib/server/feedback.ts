import { createClerkClient, verifyToken } from "@clerk/backend";
import {
  getAppAnnouncement,
  getAppFlags,
  getAppPlanSettings,
  getAppReleaseConfig,
  getUserControl,
  getUserGrantedPlan,
} from "./app-config-store";
import { ensureSchema, jsonResponse, type ServerEnv } from "./db";

async function resolveOptionalUser(request: Request, env: ServerEnv): Promise<{ userId: string; email: string | null } | null> {
  if (!env.CLERK_SECRET_KEY) return null;
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!bearer) return null;
  try {
    const verified = await verifyToken(bearer, { secretKey: env.CLERK_SECRET_KEY });
    let email: string | null = null;
    try {
      const clerk = createClerkClient({ secretKey: env.CLERK_SECRET_KEY });
      const user = await clerk.users.getUser(verified.sub);
      email = user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId)?.emailAddress ?? user.emailAddresses[0]?.emailAddress ?? null;
    } catch {
      /* Email lookup is optional. */
    }
    return { userId: verified.sub, email };
  } catch {
    return null;
  }
}

export async function handlePublicConfig(request: Request, env: ServerEnv): Promise<Response> {
  if (request.method !== "GET") return jsonResponse({ error: "Method not allowed" }, 405);
  const db = env.EMBER_DB;
  const [flags, plans, release, announcement, user] = await Promise.all([
    getAppFlags(db),
    getAppPlanSettings(db),
    getAppReleaseConfig(db),
    getAppAnnouncement(db),
    resolveOptionalUser(request, env),
  ]);
  const effectivePlan = await getUserGrantedPlan(db, user?.email ?? null);
  const control = user ? await getUserControl(db, user.userId) : { suspended: false, aiDailyLimit: null };
  const isTester = Boolean(user?.email && release.testerEmails.includes(user.email.toLowerCase()));
  return jsonResponse({
    flags,
    plans,
    effectivePlan,
    suspended: control.suspended,
    announcement: announcement.enabled ? announcement : null,
    release: {
      version: isTester ? release.stagedVersion : release.liveVersion,
      liveVersion: release.liveVersion,
      stagedVersion: isTester ? release.stagedVersion : undefined,
      isTester,
      notes: release.notes,
    },
  });
}

export async function handleFeedbackSubmit(request: Request, env: ServerEnv): Promise<Response> {
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
  const db = env.EMBER_DB;
  if (!db) return jsonResponse({ error: "Feedback storage is unavailable." }, 503);
  await ensureSchema(db);

  let body: { message?: unknown; audioDataUrl?: unknown; deviceKind?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: "Invalid request" }, 400);
  }

  const message = typeof body.message === "string" ? body.message.trim().slice(0, 4000) : "";
  const audioDataUrl =
    typeof body.audioDataUrl === "string" && body.audioDataUrl.startsWith("data:audio/")
      ? body.audioDataUrl
      : "";
  const deviceKind = body.deviceKind === "computer" ? "computer" : "phone";

  if (!message && !audioDataUrl) {
    return jsonResponse({ error: "Write a comment or record a voice note first." }, 400);
  }
  if (audioDataUrl.length > 1_800_000) {
    return jsonResponse({ error: "Voice feedback is too long. Please keep it under 60 seconds." }, 400);
  }

  const user = await resolveOptionalUser(request, env);
  const id = `fb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

  await db
    .prepare(
      "INSERT INTO ember_feedback (id, user_id, user_email, message, audio_data_url, device_kind, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'new', ?)",
    )
    .bind(
      id,
      user?.userId ?? "guest",
      user?.email ?? "",
      message || "(Voice feedback)",
      audioDataUrl,
      deviceKind,
      new Date().toISOString(),
    )
    .run();

  return jsonResponse({ ok: true, id });
}
