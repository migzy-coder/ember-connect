import type { Plan } from "./catch-rules";

export const PLAN_PRICES_XAF = { plus: 1000, studio: 1500 } as const;
export type PlanFeature =
  | "basic-reminders" | "daily-briefing" | "offline-local" | "pwa-shortcuts" | "starter-templates" | "local-notifications"
  | "natural-language" | "voice-transcription" | "recurring-reminders" | "smart-reschedule" | "completion-notes" | "cloud-sync" | "custom-templates"
  | "location-reminders" | "focus-mode" | "priority-rules" | "advanced-briefing" | "home-screen-widgets" | "unlimited-templates";

export const PLAN_CATALOG = {
  free: {
    name: "Free", price: "Free", line: "The essentials for keeping your day on track.",
    limits: { devices: 1, customTemplates: 0 },
    features: ["basic-reminders", "daily-briefing", "offline-local", "pwa-shortcuts", "starter-templates", "local-notifications", "natural-language", "recurring-reminders", "smart-reschedule"],
    bullets: ["Everything needed to create and schedule reminders", "Choose a date and time every time", "Recurring reminders and quick snooze", "Today and overdue briefing", "Offline saves, notifications and starter templates"],
  },
  plus: {
    name: "Plus", price: `${PLAN_PRICES_XAF.plus.toLocaleString("en-US")} FCFA / month`, line: "Less time planning, more time doing.",
    limits: { devices: 3, customTemplates: 20 },
    features: ["voice-transcription", "completion-notes", "custom-templates"],
    bullets: ["Everything in Free", "Voice-to-text capture", "Add a note when you complete a task", "Save up to 20 custom routines", "Designed for people juggling more reminders"],
  },
  studio: {
    name: "Studio", price: `${PLAN_PRICES_XAF.studio.toLocaleString("en-US")} FCFA / month`, line: "Your complete system for focused days.",
    limits: { devices: 10, customTemplates: Infinity },
    features: ["location-reminders", "focus-mode", "priority-rules", "advanced-briefing", "home-screen-widgets", "unlimited-templates"],
    bullets: ["Everything in Plus", "Location arrival and departure reminders", "Focus mode and priority controls", "An expanded daily briefing", "Unlimited custom routines", "Best for managing reminders across work and personal life"],
  },
} as const satisfies Record<Plan, { name: string; price: string; line: string; limits: { devices: number; customTemplates: number }; features: readonly PlanFeature[]; bullets: readonly string[] }>;

export function planIncludes(plan: Plan, feature: PlanFeature): boolean {
  const tiers: Plan[] = ["free", "plus", "studio"];
  return tiers.slice(0, tiers.indexOf(plan) + 1).some((tier) => (PLAN_CATALOG[tier].features as readonly PlanFeature[]).includes(feature));
}

export function minimumPlanFor(feature: PlanFeature): Plan {
  if (planIncludes("free", feature)) return "free";
  if (planIncludes("plus", feature)) return "plus";
  return "studio";
}
