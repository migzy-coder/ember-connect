import { Link, useLocation, useRouter } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { animate, motion, useMotionValue, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef, type CSSProperties, type ReactNode } from "react";
import { spring } from "@/lib/motion";
import { haptic } from "@/lib/platform";
import { useNavigationDirection } from "./NavigationMotion";
import { cn } from "@/lib/utils";

/** Phone-width page. `tabs` leaves room for the floating tab bar. */
export function Screen({ children, className, tabs = false, style }: { children: ReactNode; className?: string; tabs?: boolean; style?: CSSProperties }) {
  const router = useRouter();
  const { pathname } = useLocation();
  const direction = useNavigationDirection();
  const reduced = useReducedMotion();
  const x = useMotionValue(0);
  const gesture = useRef<{ startX: number; startY: number; active: boolean } | null>(null);
  const canBack = !tabs && pathname !== "/" && pathname !== "/voice";
  return (
    <motion.div className="min-h-dvh overflow-x-clip bg-background" style={{ x }}
      onPointerDown={(e) => {
        if (!canBack || e.clientX > 24 || e.button !== 0 || document.querySelector('[aria-modal="true"]')) return;
        gesture.current = { startX: e.clientX, startY: e.clientY, active: false };
      }}
      onPointerMove={(e) => {
        const g = gesture.current;
        if (!g) return;
        const dx = e.clientX - g.startX;
        if (!g.active && Math.abs(e.clientY - g.startY) > 12) { gesture.current = null; return; }
        if (dx > 12 && !g.active) { g.active = true; e.currentTarget.setPointerCapture(e.pointerId); }
        if (g.active) x.set(Math.max(0, dx));
      }}
      onPointerUp={() => {
        const g = gesture.current;
        gesture.current = null;
        if (g?.active && x.get() > 90) {
          haptic();
          if (router.history.canGoBack()) router.history.back();
          else void router.navigate({ to: pathname.startsWith("/notes/") ? "/notes" : "/home", replace: true });
        }
        void animate(x, 0, spring.snappy);
      }}
      onPointerCancel={() => { gesture.current = null; void animate(x, 0, spring.snappy); }}
    >
      <motion.main
        initial={{ opacity: 0, x: reduced || tabs ? 0 : direction * 32 }}
        animate={{ opacity: 1, x: 0 }}
        transition={spring.gentle}
        style={style}
        className={cn(
          "mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))]",
          tabs ? "pb-[calc(6.5rem+env(safe-area-inset-bottom))]" : "pb-[max(1.5rem,env(safe-area-inset-bottom))]",
          className,
        )}
      >
        {children}
      </motion.main>
    </motion.div>
  );
}

/** Large iOS-style title with an optional trailing control. */
export function LargeTitle({ title, subtitle, trailing }: { title: string; subtitle?: string; trailing?: ReactNode }) {
  const header = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: header, offset: ["start start", "end start"] });
  const titleSize = useTransform(scrollYProgress, [0, 1], [34, 20]);
  const subtitleOpacity = useTransform(scrollYProgress, [0, 0.6], [1, 0]);
  return (
    <header ref={header} className="sticky top-0 z-20 -mx-5 mt-6 mb-5 grid min-h-20 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 bg-glass px-5 pt-[env(safe-area-inset-top)] pb-3 backdrop-blur-xl">
      <div className="min-w-0">
        {subtitle && <motion.p style={{ opacity: subtitleOpacity }} className="text-sm font-medium text-muted-foreground">{subtitle}</motion.p>}
        <motion.h1 style={{ fontSize: titleSize }} className="break-words font-bold leading-tight">{title}</motion.h1>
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
  const router = useRouter();
  return (
    <header className="sticky top-0 z-20 -mx-5 mb-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center bg-glass px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 backdrop-blur-xl">
      <Link to={to} onClick={(e) => { haptic(); if (router.history.canGoBack()) { e.preventDefault(); router.history.back(); } }} className="flex min-h-11 items-center gap-0.5 justify-self-start rounded-full py-1 pr-2 text-base font-medium text-foreground active:opacity-50">
        <ChevronLeft className="size-6" strokeWidth={2.2} />
        {backLabel}
      </Link>
      <h1 className="truncate text-base font-semibold">{title}</h1>
      <div className="justify-self-end">{trailing}</div>
    </header>
  );
}
