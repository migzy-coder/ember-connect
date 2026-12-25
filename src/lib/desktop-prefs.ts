import { useSyncExternalStore } from "react";
import { localStorageAdapter } from "./platform/storage";

export interface DesktopPrefs {
  notchEnabled: boolean;
  autostartEnabled: boolean;
  soundEnabled: boolean;
  soundVolume: number; // 0..1
}

const KEY = "ember.desktop-prefs.v1";
const defaults: DesktopPrefs = {
  notchEnabled: true,
  autostartEnabled: true,
  soundEnabled: true,
  soundVolume: 0.85,
};

let cache: DesktopPrefs | null = null;
const listeners = new Set<() => void>();

export function getDesktopPrefs(): DesktopPrefs {
  if (cache) return cache;
  try {
    const raw = localStorageAdapter.get(KEY);
    cache = raw ? { ...defaults, ...(JSON.parse(raw) as Partial<DesktopPrefs>) } : defaults;
  } catch {
    cache = defaults;
  }
  return cache;
}

export function emitTauriEvent(event: string, payload: unknown) {
  if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) return;
  try {
    const tauri = (
      window as Window & {
        __TAURI_INTERNALS__?: { invoke?: (cmd: string, args?: unknown) => Promise<unknown> };
      }
    ).__TAURI_INTERNALS__;
    void tauri?.invoke?.("plugin:event|emit", { event, payload });
  } catch {
    /* Best effort when running outside Tauri. */
  }
}

export function updateDesktopPrefs(patch: Partial<DesktopPrefs>) {
  const next = { ...getDesktopPrefs(), ...patch };
  localStorageAdapter.set(KEY, JSON.stringify(next));
  cache = next;
  listeners.forEach((l) => l());

  if ("notchEnabled" in patch) {
    emitTauriEvent("ember:set-notch-enabled", { enabled: next.notchEnabled });
  }
  if ("autostartEnabled" in patch) {
    emitTauriEvent("ember:set-autostart", { enabled: next.autostartEnabled });
  }
}

export function useDesktopPrefs(): DesktopPrefs {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getDesktopPrefs,
    () => defaults,
  );
}
