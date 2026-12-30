import { useSyncExternalStore } from "react";
import type { Plan } from "./catch-rules";
import { getAppConfig } from "./app-config";
import { planIncludes, type PlanFeature } from "./plan-config";

let currentPlan: Plan = "free";
const listeners = new Set<() => void>();

/** Called only by the server-verified config/subscription adapter. Never set this from a UI choice. */
export function applyVerifiedPlan(plan: Plan) {
  if (currentPlan === plan) return;
  currentPlan = plan;
  listeners.forEach((listener) => listener());
}

export function getCurrentPlan(): Plan { return currentPlan; }

export function hasFeature(feature: PlanFeature): boolean {
  const cfg = getAppConfig();
  if (!cfg.flags.enforcePlans) return true;
  return planIncludes(currentPlan, feature);
}

export function usePlan(): Plan {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, getCurrentPlan, (): Plan => "free");
}

export function useFeature(feature: PlanFeature): boolean {
  usePlan();
  return hasFeature(feature);
}
