import { useSyncExternalStore } from 'react';
import { localStorageAdapter } from './storage';
import { INITIAL_ROLLOUT } from '../plan-config';
export type Rollout = typeof INITIAL_ROLLOUT;
let cache: Rollout | null = null;
const listeners = new Set<() => void>();
const key = 'ember.rollout-preview.v1';
function read(): Rollout {
  if (cache) return cache;
  try { const raw = localStorageAdapter.get(key); const value = raw ? JSON.parse(raw) as Partial<Rollout> : {}; cache = { plus: value.plus === true, studio: value.studio === true }; } catch { cache = INITIAL_ROLLOUT; }
  return cache;
}
export function setRolloutPreview(next: Rollout) { localStorageAdapter.set(key, JSON.stringify(next)); cache = next; listeners.forEach(l => l()); }
export function useRolloutPreview() { return useSyncExternalStore(cb => { listeners.add(cb); return () => { listeners.delete(cb); }; }, read, () => INITIAL_ROLLOUT); }
