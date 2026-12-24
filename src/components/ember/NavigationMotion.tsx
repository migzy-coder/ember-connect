import { useEffect, useState, type ReactNode } from "react";
import { useLocation, useRouter } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { spring } from "@/lib/motion";

/** History owns direction so back buttons, edge gestures and browser Back agree. */
export function NavigationMotion({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { pathname } = useLocation();
  const [direction, setDirection] = useState(1);
  useEffect(() => router.history.subscribe(({ action }) => {
    setDirection(action.type === "BACK" || (action.type === "GO" && action.index < 0) ? -1 : 1);
  }), [router]);
  return <AnimatePresence mode="wait" initial={false}><motion.div key={pathname} className="min-h-dvh" initial={{ opacity: 0, x: direction * 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: direction * -12 }} transition={spring.gentle}>{children}</motion.div></AnimatePresence>;
}
