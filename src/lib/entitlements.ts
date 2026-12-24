import { useSyncExternalStore } from "react";
import type { Plan } from "./catch-rules";
import type { PlanFeature } from "./plan-config";

let currentPlan: Plan = "free";
const listeners = new Set<() => void>();

/** Called only by the future server-verified subscription adapter. Never set this from a UI choice. */
export function applyVerifiedPlan(plan: Plan) {
  if (currentPlan === plan) return;
  currentPlan = plan;
  listeners.forEach((listener) => listener());
}

export function getCurrentPlan(): Plan { return currentPlan; }
/** During Ember's feedback launch, every implemented reminder feature is available to every account. */
export function hasFeature(_feature: PlanFeature) { return true; }
export function usePlan(): Plan {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, getCurrentPlan, (): Plan => "free");
}
export function useFeature(_feature: PlanFeature) { usePlan(); return true; }
