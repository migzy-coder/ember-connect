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

export async function consumeAiDailyQuota(
  db: D1DatabaseLike | undefined,
  userKey: string,
  limit: number,
): Promise<{ allowed: boolean; used: number; limit: number }> {
  const safeLimit = Math.max(1, Math.min(100, limit));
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
