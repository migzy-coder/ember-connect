/** Ember motion tokens: every animation in the app uses these so movement feels consistent. */
import type { Transition } from "motion/react";

export const spring = {
  /** Buttons, toggles, small indicators. */
  snappy: { type: "spring", stiffness: 520, damping: 34, mass: 0.7 },
  /** Sheets, cards, larger surfaces. */
  gentle: { type: "spring", stiffness: 320, damping: 32, mass: 0.9 },
  /** Selection indicators sliding between options. */
  indicator: { type: "spring", stiffness: 420, damping: 36 },
} satisfies Record<string, Transition>;

export const ease = {
  out: [0.22, 1, 0.36, 1] as const,
  inOut: [0.65, 0, 0.35, 1] as const,
};

export const duration = { fast: 0.16, base: 0.24, slow: 0.4 };

/** Screen entry: iOS-style push from the right. */
export const screenIn = {
  initial: { opacity: 0, x: 28 },
  animate: { opacity: 1, x: 0 },
  transition: { type: "spring" as const, stiffness: 380, damping: 38, mass: 0.8 },
};

/** Staggered list items. */
export const listItem = (i: number) => ({
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: duration.base, ease: ease.out, delay: Math.min(i, 8) * 0.035 },
});

export const tap = { scale: 0.96 };
