import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { EmberThinking } from "./EmberThinking";

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: { label: string; to?: "/capture" | "/home" | "/notes" | "/auth" | "/ai"; onClick?: () => void };
}) {
  return (
    <div className="my-6 flex flex-col items-center rounded-2xl border border-border bg-card/80 px-6 py-8 text-center">
      <div className="grid size-12 place-items-center rounded-2xl bg-secondary text-sage">{icon}</div>
      <h2 className="mt-4 text-base font-semibold text-foreground">{title}</h2>
      <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-muted-foreground">{description}</p>
      {action && (
        action.to ? (
          <Link
            to={action.to}
            className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity active:opacity-80"
          >
            {action.label}
          </Link>
        ) : action.onClick ? (
          <button
            type="button"
            onClick={action.onClick}
            className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity active:opacity-80"
          >
            {action.label}
          </button>
        ) : null
      )}
    </div>
  );
}

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" className="my-8 flex flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-card/60 px-6 py-8 text-sm text-muted-foreground">
      <EmberThinking size={28} />
      <span>{label}</span>
    </div>
  );
}
