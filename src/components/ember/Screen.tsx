import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { screenIn } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** Phone-width page. `tabs` leaves room for the floating tab bar. */
export function Screen({ children, className, tabs = false }: { children: ReactNode; className?: string; tabs?: boolean }) {
  return (
    <div className="min-h-dvh bg-background">
      <motion.main
        {...screenIn}
        className={cn(
          "mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))]",
          tabs ? "pb-[calc(6.5rem+env(safe-area-inset-bottom))]" : "pb-[max(1.5rem,env(safe-area-inset-bottom))]",
          className,
        )}
      >
        {children}
      </motion.main>
    </div>
  );
}

/** Large iOS-style title with an optional trailing control. */
export function LargeTitle({ title, subtitle, trailing }: { title: string; subtitle?: string; trailing?: ReactNode }) {
  return (
    <header className="mt-6 mb-5 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
      <div className="min-w-0">
        {subtitle && <p className="text-sm font-medium text-muted-foreground">{subtitle}</p>}
        <h1 className="truncate text-[34px] font-bold leading-tight tracking-tight">{title}</h1>
      </div>
      {trailing}
    </header>
  );
}

export function BackHeader({
  title,
  to = "/home",
  backLabel = "Back",
  trailing,
}: {
  title?: string;
  to?: "/home" | "/notes" | "/categories";
  backLabel?: string;
  trailing?: ReactNode;
}) {
  return (
    <header className="sticky top-0 z-20 -mx-5 mb-4 grid grid-cols-[1fr_auto_1fr] items-center bg-background/80 px-3 py-2 backdrop-blur-xl">
      <Link to={to} className="flex items-center gap-0.5 justify-self-start rounded-full py-1 pr-2 text-base font-medium text-foreground active:opacity-50">
        <ChevronLeft className="size-6" strokeWidth={2.2} />
        {backLabel}
      </Link>
      <h1 className="truncate text-base font-semibold">{title}</h1>
      <div className="justify-self-end">{trailing}</div>
    </header>
  );
}
