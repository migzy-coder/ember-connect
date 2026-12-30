import { verifyToken } from "@clerk/backend";

export interface D1Prepared {
  bind(...values: unknown[]): D1Prepared;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ meta: { changes: number } }>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1Prepared;
  batch(statements: D1Prepared[]): Promise<unknown[]>;
}

export interface SyncHubNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(input: Request | string, init?: RequestInit): Promise<Response> };
}

export type ServerEnv = {
  CLERK_SECRET_KEY?: string;
  CLERK_PUBLISHABLE_KEY?: string;
  EMBER_DB?: D1DatabaseLike;
  SYNC_HUB?: SyncHubNamespace;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  BREVO_API_KEY?: string;
  BREVO_SENDER_EMAIL?: string;
  BREVO_SENDER_NAME?: string;
  GROQ_API_KEY?: string;
  MISTRAL_API_KEY?: string;
  OPENROUTER_API_KEY?: string;
  GEMINI_API_KEY?: string;
  KING_ADMIN_EMAIL?: string;
  KING_ADMIN_PASSWORD?: string;
  KING_SESSION_SECRET?: string;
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
  const token =
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    new URL(request.url).searchParams.get("token") ||
    "";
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

/** Ensure all Ember D1 tables and revision columns exist once per worker isolate. */
export async function ensureSchema(db: D1DatabaseLike): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      await db.batch([
        db.prepare(`CREATE TABLE IF NOT EXISTS ember_notes (
          user_id TEXT NOT NULL,
          note_id TEXT NOT NULL,
          note_json TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted INTEGER NOT NULL DEFAULT 0,
          rev INTEGER NOT NULL DEFAULT 0,
          PRIMARY KEY (user_id, note_id)
        )`),
        db.prepare(`CREATE TABLE IF NOT EXISTS ember_user_revs (
          user_id TEXT PRIMARY KEY,
          rev INTEGER NOT NULL DEFAULT 0
        )`),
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
        db.prepare(`CREATE TABLE IF NOT EXISTS ember_app_config (
          config_key TEXT PRIMARY KEY,
          value_json TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`),
        db.prepare(`CREATE TABLE IF NOT EXISTS ember_user_plans (
          email TEXT PRIMARY KEY,
          plan TEXT NOT NULL,
          note TEXT NOT NULL DEFAULT '',
          granted_by TEXT NOT NULL DEFAULT '',
          updated_at TEXT NOT NULL
        )`),
        db.prepare(`CREATE TABLE IF NOT EXISTS ember_feedback (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          user_email TEXT NOT NULL DEFAULT '',
          message TEXT NOT NULL,
          audio_data_url TEXT NOT NULL DEFAULT '',
          device_kind TEXT NOT NULL DEFAULT 'phone',
          status TEXT NOT NULL DEFAULT 'new',
          created_at TEXT NOT NULL
        )`),
        db.prepare(`CREATE TABLE IF NOT EXISTS ember_ai_usage (
          user_key TEXT NOT NULL,
          day TEXT NOT NULL,
          count INTEGER NOT NULL DEFAULT 0,
          PRIMARY KEY (user_key, day)
        )`),
        db.prepare(`CREATE TABLE IF NOT EXISTS ember_user_controls (
          user_id TEXT PRIMARY KEY,
          suspended INTEGER NOT NULL DEFAULT 0,
          ai_daily_limit INTEGER,
          note TEXT NOT NULL DEFAULT '',
          updated_at TEXT NOT NULL
        )`),
        db.prepare(`CREATE TABLE IF NOT EXISTS ember_audit_logs (
          id TEXT PRIMARY KEY,
          admin_email TEXT NOT NULL,
          action TEXT NOT NULL,
          detail TEXT NOT NULL,
          created_at TEXT NOT NULL
        )`),
        db.prepare(`CREATE TABLE IF NOT EXISTS ember_error_logs (
          id TEXT PRIMARY KEY,
          source TEXT NOT NULL,
          message TEXT NOT NULL,
          stack TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        )`),
      ]);
      try {
        await db.prepare("ALTER TABLE ember_notes ADD COLUMN rev INTEGER NOT NULL DEFAULT 0").run();
      } catch {
        /* Column already exists on fresh or migrated databases. */
      }
      await db.prepare("CREATE INDEX IF NOT EXISTS idx_ember_notes_user_rev ON ember_notes (user_id, rev)").run();
    })().catch((err: unknown) => {
      schemaReady = null;
      throw err;
    });
  }
  await schemaReady;
}
