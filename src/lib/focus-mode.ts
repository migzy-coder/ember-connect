import { useSyncExternalStore } from "react";
import { localStorageAdapter } from "./platform/storage";

const KEY = "ember.focus-until.v1";
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
function read() { const value = Number(localStorageAdapter.get(KEY) ?? 0); return Number.isFinite(value) && value > Date.now() ? value : 0; }
function notify() { listeners.forEach((listener) => listener()); }
export const focusMode = {
  getUntil: read,
  active: () => read() > Date.now(),
  start(minutes: number) { localStorageAdapter.set(KEY, String(Date.now() + minutes * 60_000)); notify(); if (timer) clearInterval(timer); timer = setInterval(() => { if (!read()) { clearInterval(timer); timer = undefined; notify(); } }, 15_000); },
  stop() { localStorageAdapter.remove(KEY); if (timer) clearInterval(timer); timer = undefined; notify(); },
  subscribe(listener: () => void) { listeners.add(listener); return () => listeners.delete(listener); },
};
export function useFocusMode() { return useSyncExternalStore(focusMode.subscribe, focusMode.getUntil, () => 0); }
