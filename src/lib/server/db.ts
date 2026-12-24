import { verifyToken } from "@clerk/backend";

export interface D1Prepared {
  bind(...values: unknown[]): D1Prepared;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1Prepared;
  batch(statements: D1Prepared[]): Promise<unknown[]>;
}

export type ServerEnv = {
  CLERK_SECRET_KEY?: string;
  CLERK_PUBLISHABLE_KEY?: string;
  EMBER_DB?: D1DatabaseLike;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
};

export const jsonResponse = (value: unknown, status = 200) =>
  Response.json(value, { status, headers: { "cache-control": "no-store" } });

export async function verifyBearerUser(request: Request, env: ServerEnv): Promise<{ userId: string } | { error: Response }> {
  if (!env.CLERK_SECRET_KEY || !env.CLERK_PUBLISHABLE_KEY || !env.EMBER_DB) {
    return { error: jsonResponse({ error: "Sync is not configured" }, 503) };
  }
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return { error: jsonResponse({ error: "Request not allowed" }, 403) };
  }
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) {
    return { error: jsonResponse({ error: "Sign in required" }, 401) };
  }
  try {
    const result = await verifyToken(token, { secretKey: env.CLERK_SECRET_KEY });
    return { userId: result.sub };
  } catch {
    return { error: jsonResponse({ error: "Invalid sign-in" }, 401) };
  }
}

let schemaReady: Promise<void> | null = null;

/** Ensure all Ember D1 tables exist once per worker isolate. */
export async function ensureSchema(db: D1DatabaseLike): Promise<void> {
  if (!schemaReady) {
    schemaReady = db
      .batch([
        db.prepare(`CREATE TABLE IF NOT EXISTS ember_notes (
          user_id TEXT NOT NULL,
          note_id TEXT NOT NULL,
          note_json TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted INTEGER NOT NULL DEFAULT 0,
          PRIMARY KEY (user_id, note_id)
        )`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_ember_notes_user_updated ON ember_notes (user_id, updated_at)`),
        db.prepare(`CREATE TABLE IF NOT EXISTS ember_devices (
          user_id TEXT NOT NULL,
          device_id TEXT NOT NULL,
          name TEXT NOT NULL,
          kind TEXT NOT NULL,
          platform TEXT NOT NULL DEFAULT '',
          last_seen_at TEXT NOT NULL,
          PRIMARY KEY (user_id, device_id)
        )`),
        db.prepare(`CREATE TABLE IF NOT EXISTS ember_push_subscriptions (
          user_id TEXT NOT NULL,
          device_id TEXT NOT NULL,
          endpoint TEXT NOT NULL,
          p256dh TEXT NOT NULL,
          auth TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (user_id, endpoint)
        )`),
        db.prepare(`CREATE TABLE IF NOT EXISTS ember_sent_notifications (
          user_id TEXT NOT NULL,
          note_id TEXT NOT NULL,
          reminder_at TEXT NOT NULL,
          sent_at TEXT NOT NULL,
          PRIMARY KEY (user_id, note_id, reminder_at)
        )`),
      ])
      .then(() => undefined)
      .catch((err: unknown) => {
        schemaReady = null;
        throw err;
      });
  }
  await schemaReady;
}
