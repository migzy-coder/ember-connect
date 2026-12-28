import { ensureSchema, jsonResponse, verifyBearerUser, type ServerEnv } from "./db";

export interface RegisteredDevice {
  id: string;
  name: string;
  kind: "phone" | "computer";
  platform?: string;
  lastSeenAt: string;
}

export async function handleDevices(request: Request, env: ServerEnv): Promise<Response> {
  if (request.method !== "GET" && request.method !== "POST" && request.method !== "DELETE") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }
  const auth = await verifyBearerUser(request, env);
  if ("error" in auth) return auth.error;
  const db = env.EMBER_DB!;
  await ensureSchema(db);

  if (request.method === "GET") {
    const rows = await db
      .prepare("SELECT device_id, name, kind, platform, last_seen_at FROM ember_devices WHERE user_id = ? ORDER BY last_seen_at DESC LIMIT 25")
      .bind(auth.userId)
      .all<{ device_id: string; name: string; kind: string; platform: string; last_seen_at: string }>();
    const seen = new Set<string>();
    const devices: RegisteredDevice[] = [];
    for (const r of rows.results) {
      const kind = r.kind === "computer" ? "computer" : "phone";
      const key = `${kind}:${r.name.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      devices.push({
        id: r.device_id,
        name: r.name,
        kind,
        ...(r.platform ? { platform: r.platform } : {}),
        lastSeenAt: r.last_seen_at,
      });
    }
    return jsonResponse({ devices });
  }

  let body: { id?: unknown; name?: unknown; kind?: unknown; platform?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: "Invalid request" }, 400);
  }

  const id = typeof body.id === "string" ? body.id.trim().slice(0, 80) : "";
  if (!id) return jsonResponse({ error: "Device id required" }, 400);

  if (request.method === "DELETE") {
    await db.batch([
      db.prepare("DELETE FROM ember_devices WHERE user_id = ? AND device_id = ?").bind(auth.userId, id),
      db.prepare("DELETE FROM ember_push_subscriptions WHERE user_id = ? AND device_id = ?").bind(auth.userId, id),
    ]);
    return jsonResponse({ removed: id });
  }

  const kind = body.kind === "computer" ? "computer" : "phone";
  const name = typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 60) : kind === "computer" ? "Computer" : "Phone";
  const platform = typeof body.platform === "string" ? body.platform.trim().slice(0, 40) : "";
  const now = new Date().toISOString();

  await db.batch([
    db
      .prepare("INSERT INTO ember_devices (user_id, device_id, name, kind, platform, last_seen_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(user_id, device_id) DO UPDATE SET name = excluded.name, kind = excluded.kind, platform = excluded.platform, last_seen_at = excluded.last_seen_at")
      .bind(auth.userId, id, name, kind, platform, now),
    db
      .prepare("DELETE FROM ember_devices WHERE user_id = ? AND name = ? AND kind = ? AND device_id != ?")
      .bind(auth.userId, name, kind, id),
  ]);

  return jsonResponse({ device: { id, name, kind, platform: platform || undefined, lastSeenAt: now } });
}
