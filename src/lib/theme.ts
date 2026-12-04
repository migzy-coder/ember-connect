import { useSyncExternalStore } from "react";
import { localStorageAdapter } from "./platform/storage";

export type ThemePref = "system" | "light" | "dark";
const KEY = "ember.theme";
const listeners = new Set<() => void>();

export function getThemePref(): ThemePref {
  const v = localStorageAdapter.get(KEY);
  return v === "light" || v === "dark" || v === "system" ? v : "dark";
}

export function applyTheme(pref: ThemePref) {
  if (typeof document === "undefined") return;
  const dark = pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#1E2322" : "#F8F6EE");
}

export function setThemePref(pref: ThemePref) {
  localStorageAdapter.set(KEY, pref);
  applyTheme(pref);
  listeners.forEach((l) => l());
}

export function useThemePref(): ThemePref {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getThemePref,
    () => "dark",
  );
}

/** Runs before paint so the page never flashes the wrong theme. Default is dark. */
export const themeBootScript = `(function(){try{var p=localStorage.getItem("${KEY}")||"dark";var d=p==="dark"||(p==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);}catch(e){}})();`;
