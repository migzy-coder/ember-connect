import type { Plan } from "../catch-rules";
import { ensureSchema, type D1DatabaseLike } from "./db";

export interface AppFeatureFlags {
  aiEnabled: boolean;
  voiceCaptureEnabled: boolean;
  photoCaptureEnabled: boolean;
  fileAttachmentsEnabled: boolean;
  notchEnabled: boolean;
  syncEnabled: boolean;
  enforcePlans: boolean;
}

export interface AppPlanSettings {
  plusPriceXaf: number;
  studioPriceXaf: number;
  aiDailyLimit: number;
}

export interface AppReleaseConfig {
  liveVersion: string;
  stagedVersion: string;
  liveDesktopUrl: string;
  stagedDesktopUrl: string;
  testerEmails: string[];
  notes: string;
}

export interface AppAnnouncement {
  id: string;
  enabled: boolean;
  title: string;
  body: string;
  tone: "info" | "warning";
}

export const DEFAULT_FLAGS: AppFeatureFlags = {
  aiEnabled: true,
  voiceCaptureEnabled: true,
  photoCaptureEnabled: true,
  fileAttachmentsEnabled: true,
  notchEnabled: true,
  syncEnabled: true,
  enforcePlans: false,
};

export const DEFAULT_PLANS: AppPlanSettings = {
  plusPriceXaf: 1000,
  studioPriceXaf: 1500,
  aiDailyLimit: 6,
};

export const DEFAULT_RELEASE: AppReleaseConfig = {
  liveVersion: "1.0.11",
  stagedVersion: "1.0.11",
  liveDesktopUrl: "",
  stagedDesktopUrl: "",
  testerEmails: ["contact@miguelyango.com"],
  notes: "",
};

export const DEFAULT_ANNOUNCEMENT: AppAnnouncement = {
  id: "none",
  enabled: false,
  title: "",
  body: "",
  tone: "info",
};

async function readConfigValue<T extends object>(db: D1DatabaseLike, key: string, fallback: T): Promise<T> {
  await ensureSchema(db);
  const row = await db
    .prepare("SELECT value_json FROM ember_app_config WHERE config_key = ?")
    .bind(key)
    .first<{ value_json: string }>();
  if (!row) return fallback;
  try {
    return { ...fallback, ...(JSON.parse(row.value_json) as Partial<T>) };
  } catch {
    return fallback;
  }
}

export async function writeConfigValue(db: D1DatabaseLike, key: string, value: unknown): Promise<void> {
  await ensureSchema(db);
  await db
    .prepare(
      "INSERT INTO ember_app_config (config_key, value_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(config_key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at",
    )
    .bind(key, JSON.stringify(value), new Date().toISOString())
    .run();
}

export async function getAppFlags(db?: D1DatabaseLike): Promise<AppFeatureFlags> {
  if (!db) return DEFAULT_FLAGS;
  return readConfigValue(db, "flags", DEFAULT_FLAGS);
}

export async function getAppPlanSettings(db?: D1DatabaseLike): Promise<AppPlanSettings> {
  if (!db) return DEFAULT_PLANS;
  return readConfigValue(db, "plans", DEFAULT_PLANS);
}

export async function getAppReleaseConfig(db?: D1DatabaseLike): Promise<AppReleaseConfig> {
  if (!db) return DEFAULT_RELEASE;
  return readConfigValue(db, "release", DEFAULT_RELEASE);
}

export async function getAppAnnouncement(db?: D1DatabaseLike): Promise<AppAnnouncement> {
  if (!db) return DEFAULT_ANNOUNCEMENT;
  return readConfigValue(db, "announcement", DEFAULT_ANNOUNCEMENT);
}

export async function getUserGrantedPlan(db: D1DatabaseLike | undefined, email: string | null): Promise<Plan> {
  if (!db || !email) return "free";
  await ensureSchema(db);
  const row = await db
    .prepare("SELECT plan FROM ember_user_plans WHERE email = ?")
    .bind(email.toLowerCase())
    .first<{ plan: string }>();
  if (row?.plan === "studio" || row?.plan === "plus" || row?.plan === "free") {
    return row.plan;
  }
  return "free";
}

export async function getUserControl(
  db: D1DatabaseLike | undefined,
  userId: string,
): Promise<{ suspended: boolean; aiDailyLimit: number | null }> {
  if (!db) return { suspended: false, aiDailyLimit: null };
  await ensureSchema(db);
  const row = await db
    .prepare("SELECT suspended, ai_daily_limit FROM ember_user_controls WHERE user_id = ?")
    .bind(userId)
    .first<{ suspended: number; ai_daily_limit: number | null }>();
  return {
    suspended: Boolean(row?.suspended),
    aiDailyLimit: typeof row?.ai_daily_limit === "number" ? row.ai_daily_limit : null,
  };
}

export async function consumeAiDailyQuota(
  db: D1DatabaseLike | undefined,
  userKey: string,
  limit: number,
): Promise<{ allowed: boolean; used: number; limit: number }> {
  const safeLimit = Math.max(1, Math.min(500, limit));
  if (!db) return { allowed: true, used: 1, limit: safeLimit };
  await ensureSchema(db);
  const day = new Date().toISOString().slice(0, 10);
  const row = await db
    .prepare("SELECT count FROM ember_ai_usage WHERE user_key = ? AND day = ?")
    .bind(userKey, day)
    .first<{ count: number }>();
  const used = row?.count ?? 0;
  if (used >= safeLimit) {
    return { allowed: false, used, limit: safeLimit };
  }
  await db
    .prepare(
      "INSERT INTO ember_ai_usage (user_key, day, count) VALUES (?, ?, 1) ON CONFLICT(user_key, day) DO UPDATE SET count = count + 1",
    )
    .bind(userKey, day)
    .run();
  return { allowed: true, used: used + 1, limit: safeLimit };
}

export async function logAdminAudit(
  db: D1DatabaseLike | undefined,
  adminEmail: string,
  action: string,
  detail: string,
): Promise<void> {
  if (!db) return;
  try {
    await ensureSchema(db);
    const id = `aud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    await db
      .prepare("INSERT INTO ember_audit_logs (id, admin_email, action, detail, created_at) VALUES (?, ?, ?, ?, ?)")
      .bind(id, adminEmail, action.slice(0, 80), detail.slice(0, 300), new Date().toISOString())
      .run();
  } catch {
    /* Audit logging never breaks admin actions. */
  }
}

export async function logServerError(
  db: D1DatabaseLike | undefined,
  source: string,
  err: unknown,
): Promise<void> {
  if (!db) return;
  try {
    await ensureSchema(db);
    const id = `err_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const message = err instanceof Error ? err.message : String(err);
    const stack = err instanceof Error && err.stack ? err.stack.slice(0, 1000) : "";
    await db
      .prepare("INSERT INTO ember_error_logs (id, source, message, stack, created_at) VALUES (?, ?, ?, ?, ?)")
      .bind(id, source.slice(0, 80), message.slice(0, 400), stack, new Date().toISOString())
      .run();
  } catch {
    /* Error logging never crashes the worker. */
  }
}
