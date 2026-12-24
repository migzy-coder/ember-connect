import { Link } from "@tanstack/react-router";
import { LockKeyhole, Sparkles } from "lucide-react";
import type { PlanFeature } from "@/lib/plan-config";
import { minimumPlanFor, PLAN_CATALOG } from "@/lib/plan-config";
import { hasFeature } from "@/lib/entitlements";

export function UpgradePrompt({ feature, compact = false }: { feature: PlanFeature; compact?: boolean }) {
  if (hasFeature(feature)) return null;
  const plan = minimumPlanFor(feature);
  return <div className={compact ? "rounded-lg border border-border bg-secondary/60 p-3" : "rounded-xl border border-border bg-secondary/60 p-4"}>
    <p className="flex items-center gap-2 text-sm font-semibold"><LockKeyhole className="size-4 text-sage" />{PLAN_CATALOG[plan].name} feature</p>
    {!compact && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Unlock this and more with {PLAN_CATALOG[plan].name}.</p>}
    <Link to="/plans" className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary"><Sparkles className="size-4" />See plans</Link>
  </div>;
}
