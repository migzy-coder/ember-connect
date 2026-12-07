import { useEffect } from "react";

const KEY = "ember.intro.seen";

/** Plays the drawn-thinker welcome once per visit, when the app is first opened. Tap to skip. */
export function WelcomeIntro() {
  useEffect(() => {
    try { if (sessionStorage.getItem(KEY)) return; sessionStorage.setItem(KEY, "1"); } catch { return; }
    let handle: { close: () => void } | undefined;
    let dead = false;
    void import("@/lib/anim/ember-anim.js").then(({ welcome }) => {
      if (dead) return;
      handle = welcome({ theme: document.documentElement.classList.contains("dark") ? "dark" : "light", autoClose: true, holdMs: 1100 });
    });
    return () => { dead = true; handle?.close(); };
  }, []);
  return null;
}
