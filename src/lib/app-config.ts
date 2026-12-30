import { useSyncExternalStore } from "react";
import type { Plan } from "./catch-rules";
import { applyVerifiedPlan } from "./entitlements";
import { localStorageAdapter } from "./platform/storage";

export interface PublicAppConfig {
  flags: {
    aiEnabled: boolean;
    voiceCaptureEnabled: boolean;
    photoCaptureEnabled: boolean;
    fileAttachmentsEnabled: boolean;
    notchEnabled: boolean;
    syncEnabled: boolean;
    enforcePlans: boolean;
  };
  plans: {
    plusPriceXaf: number;
    studioPriceXaf: number;
    aiDailyLimit: number;
  };
  effectivePlan: Plan;
  suspended?: boolean;
  announcement?: {
    id: string;
    enabled: boolean;
    title: string;
    body: string;
    tone: "info" | "warning";
  } | null;
  release: {
    version: string;
    liveVersion: string;
    stagedVersion?: string;
    isTester: boolean;
    notes: string;
  };
}

const KEY = "ember.app-config.v1";
const defaults: PublicAppConfig = {
  flags: {
    aiEnabled: true,
    voiceCaptureEnabled: true,
    photoCaptureEnabled: true,
    fileAttachmentsEnabled: true,
    notchEnabled: true,
    syncEnabled: true,
    enforcePlans: false,
  },
  plans: {
    plusPriceXaf: 1000,
    studioPriceXaf: 1500,
    aiDailyLimit: 6,
  },
  effectivePlan: "free",
  release: {
    version: "1.0.11",
    liveVersion: "1.0.11",
    isTester: false,
    notes: "",
  },
};

let cache: PublicAppConfig | null = null;
const listeners = new Set<() => void>();

export function getAppConfig(): PublicAppConfig {
  if (cache) return cache;
  try {
    const raw = localStorageAdapter.get(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PublicAppConfig>;
      cache = {
        ...defaults,
        ...parsed,
        flags: { ...defaults.flags, ...(parsed.flags ?? {}) },
        plans: { ...defaults.plans, ...(parsed.plans ?? {}) },
        release: { ...defaults.release, ...(parsed.release ?? {}) },
      };
      return cache;
    }
  } catch {
    /* ignore */
  }
  cache = defaults;
  return cache;
}

export async function syncAppConfig(getToken?: (() => Promise<string | null>) | null): Promise<PublicAppConfig> {
  if (typeof window === "undefined" || (typeof navigator !== "undefined" && !navigator.onLine)) {
    return getAppConfig();
  }
  try {
    const token = getToken ? await getToken().catch(() => null) : null;
    const res = await fetch("/api/config", {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return getAppConfig();
    const data = (await res.json()) as Partial<PublicAppConfig>;
    const next: PublicAppConfig = {
      flags: { ...defaults.flags, ...(data.flags ?? {}) },
      plans: { ...defaults.plans, ...(data.plans ?? {}) },
      effectivePlan: data.effectivePlan === "studio" || data.effectivePlan === "plus" ? data.effectivePlan : "free",
      suspended: Boolean(data.suspended),
      announcement: data.announcement ?? null,
      release: { ...defaults.release, ...(data.release ?? {}) },
    };
    cache = next;
    localStorageAdapter.set(KEY, JSON.stringify(next));
    applyVerifiedPlan(next.effectivePlan);
    listeners.forEach((l) => l());
    return next;
  } catch {
    return getAppConfig();
  }
}

export function useAppConfig(): PublicAppConfig {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getAppConfig,
    () => defaults,
  );
}
