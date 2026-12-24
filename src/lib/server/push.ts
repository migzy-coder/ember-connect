import { ensureSchema, jsonResponse, verifyBearerUser, type ServerEnv } from "./db";

export async function handlePush(request: Request, env: ServerEnv, pathname: string): Promise<Response> {
  if (pathname === "/api/push/vapid-key") {
    if (request.method !== "GET") return jsonResponse({ error: "Method not allowed" }, 405);
    return jsonResponse({
      configured: Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY),
      publicKey: env.VAPID_PUBLIC_KEY ?? null,
    });
  }

  if (pathname !== "/api/push/subscribe") return jsonResponse({ error: "Not found" }, 404);
  if (request.method !== "POST" && request.method !== "DELETE") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const auth = await verifyBearerUser(request, env);
  if ("error" in auth) return auth.error;
  const db = env.EMBER_DB!;
  await ensureSchema(db);

  let body: { deviceId?: unknown; endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: "Invalid request" }, 400);
  }

  const endpoint = typeof body.endpoint === "string" ? body.endpoint.trim() : "";
  if (!endpoint.startsWith("https://")) return jsonResponse({ error: "Valid push endpoint required" }, 400);

  if (request.method === "DELETE") {
    await db
      .prepare("DELETE FROM ember_push_subscriptions WHERE user_id = ? AND endpoint = ?")
      .bind(auth.userId, endpoint)
      .run();
    return jsonResponse({ unsubscribed: true });
  }

  const deviceId = typeof body.deviceId === "string" && body.deviceId.trim() ? body.deviceId.trim().slice(0, 80) : "default";
  const p256dh = typeof body.keys?.p256dh === "string" ? body.keys.p256dh.trim() : "";
  const authKey = typeof body.keys?.auth === "string" ? body.keys.auth.trim() : "";
  if (!p256dh || !authKey) return jsonResponse({ error: "Push encryption keys required" }, 400);

  await db
    .prepare("INSERT INTO ember_push_subscriptions (user_id, device_id, endpoint, p256dh, auth, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(user_id, endpoint) DO UPDATE SET device_id = excluded.device_id, p256dh = excluded.p256dh, auth = excluded.auth, updated_at = excluded.updated_at")
    .bind(auth.userId, deviceId, endpoint, p256dh, authKey, new Date().toISOString())
    .run();

  return jsonResponse({ subscribed: true });
}
