import { useEffect, useState, type ReactNode } from "react";
import { useLocation, useRouter } from "@tanstack/react-router";
import { motion } from "motion/react";
import { spring } from "@/lib/motion";

/** Non-blocking route transition so single clicks on desktop and mobile always navigate immediately. */
export function NavigationMotion({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { pathname } = useLocation();
  const [direction, setDirection] = useState(1);
  useEffect(() => router.history.subscribe(({ action }) => {
    setDirection(action.type === "BACK" || (action.type === "GO" && action.index < 0) ? -1 : 1);
  }), [router]);
  return (
    <motion.div
      key={pathname}
      className="min-h-dvh"
      initial={{ opacity: 0.94, x: direction * 8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={spring.snappy}
    >
      {children}
    </motion.div>
  );
}
