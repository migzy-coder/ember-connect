import { useEffect } from "react";

const DAY_KEY = "ember.intro.last-day.v1";

/** Plays a brief welcome animation once per day on first open. Tap to skip. */
export function WelcomeIntro() {
  useEffect(() => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      if (localStorage.getItem(DAY_KEY) === today) return;
      localStorage.setItem(DAY_KEY, today);
    } catch {
      return;
    }
    let handle: { close: () => void } | undefined;
    let dead = false;
    void import("@/lib/anim/ember-anim.js").then(({ welcome }) => {
      if (dead) return;
      handle = welcome({ theme: "light", autoClose: true, holdMs: 380 });
    });
    return () => {
      dead = true;
      handle?.close();
    };
  }, []);
  return null;
}
