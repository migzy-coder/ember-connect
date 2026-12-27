import { useSyncExternalStore } from 'react';
import { localStorageAdapter } from './storage';
import { canAddComputer, type Plan } from '../catch-rules';

export type DevicePlace = "home" | "work" | "other";

export interface CatchDevice {
  id: string;
  name: string;
  kind: 'phone' | 'computer';
  place?: DevicePlace;
  platform?: string;
  lastSeenAt?: string;
}

const DEVICE_PLACE_KEY_PREFIX = 'ember.device-place.v1.';

interface Workspace {
  name: string;
  computers: CatchDevice[];
  syncedDevices: CatchDevice[];
}

const initial: Workspace = { name: '', computers: [], syncedDevices: [] };
const key = 'ember.workspace.v1';
const DEVICE_ID_KEY = 'ember.device-id.v1';
let cache: Workspace | null = null;
const listeners = new Set<() => void>();

function read(): Workspace {
  if (cache) return cache;
  try {
    const raw = localStorageAdapter.get(key);
    cache = raw ? { ...initial, ...JSON.parse(raw) as Partial<Workspace> } : initial;
  } catch {
    cache = initial;
  }
  return cache;
}

function write(next: Workspace) {
  localStorageAdapter.set(key, JSON.stringify(next));
  cache = next;
  listeners.forEach(l => l());
}

export function getLocalDevice(): CatchDevice {
  if (typeof window === 'undefined') return { id: 'phone', name: 'This device', kind: 'phone' };
  let id = localStorageAdapter.get(DEVICE_ID_KEY);
  if (!id) {
    id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `dev_${Date.now().toString(36)}`;
    localStorageAdapter.set(DEVICE_ID_KEY, id);
  }
  const isTauri = '__TAURI_INTERNALS__' in window;
  const isDesktopHost = window.location.hostname === 'desktop.ember.miguelyango.com';
  const ua = navigator.userAgent || '';
  const isMobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const kind: 'phone' | 'computer' = isTauri || isDesktopHost || !isMobileUa ? 'computer' : 'phone';
  let name = kind === 'computer' ? 'This computer' : 'This phone';
  if (/Windows/i.test(ua)) name = 'Windows PC';
  else if (/iPhone/i.test(ua)) name = 'iPhone';
  else if (/iPad/i.test(ua)) name = 'iPad';
  else if (/Android/i.test(ua)) name = 'Android Phone';
  else if (/Macintosh|Mac OS/i.test(ua)) name = 'Mac';
  return { id, name, kind, platform: isTauri ? 'tauri' : 'web' };
}

export async function syncDevices(getToken: () => Promise<string | null>): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const token = await getToken();
    if (!token) return;
    const local = getLocalDevice();
    await fetch('/api/devices', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ id: local.id, name: local.name, kind: local.kind, platform: local.platform }),
    });
    const res = await fetch('/api/devices', { headers: { authorization: `Bearer ${token}` } });
    if (!res.ok) return;
    const data = (await res.json()) as { devices?: CatchDevice[] };
    if (Array.isArray(data.devices)) {
      write({ ...read(), syncedDevices: data.devices });
    }
  } catch (err) {
    console.warn('Device sync deferred', err);
  }
}

export const workspaceService = {
  list: read,
  subscribe(cb: () => void) { listeners.add(cb); return () => { listeners.delete(cb); }; },
  renameProfile(name: string) { write({ ...read(), name: name.trim() }); },
  addComputer(name: string, plan: Plan): CatchDevice {
    const state = read();
    if (!name.trim()) throw new Error('Give this computer a name.');
    if (!canAddComputer(plan, state.computers.length)) throw new Error('Free includes one computer. Multiple computers are part of paid plans.');
    const device: CatchDevice = { id: crypto.randomUUID(), name: name.trim(), kind: 'computer' };
    write({ ...state, computers: [...state.computers, device] }); return device;
  },
  renameComputer(id: string, name: string) { if (!name.trim()) return; write({ ...read(), computers: read().computers.map(d => d.id === id ? { ...d, name: name.trim() } : d) }); },
  removeComputer(id: string) { write({ ...read(), computers: read().computers.filter(d => d.id !== id) }); },
  clearSyncedDevices() { write({ ...read(), syncedDevices: [] }); },
};

export function getDevicePlace(deviceId?: string): DevicePlace | null {
  if (typeof window === 'undefined') return null;
  const id = deviceId ?? getLocalDevice().id;
  const raw = localStorageAdapter.get(`${DEVICE_PLACE_KEY_PREFIX}${id}`);
  return raw === 'home' || raw === 'work' || raw === 'other' ? raw : null;
}

export function setDevicePlace(place: DevicePlace, deviceId?: string): void {
  if (typeof window === 'undefined') return;
  const id = deviceId ?? getLocalDevice().id;
  localStorageAdapter.set(`${DEVICE_PLACE_KEY_PREFIX}${id}`, place);
  listeners.forEach(l => l());
}

export function useDevicePlace(deviceId?: string): DevicePlace | null {
  return useSyncExternalStore(
    workspaceService.subscribe,
    () => getDevicePlace(deviceId),
    () => null,
  );
}

export function useWorkspace() { return useSyncExternalStore(workspaceService.subscribe, workspaceService.list, () => initial); }

export function useCatchDevices(): CatchDevice[] {
  const state = useWorkspace();
  const local = getLocalDevice();
  if (state.syncedDevices.length > 0) {
    const merged = [...state.syncedDevices];
    if (!merged.some(d => d.id === local.id)) merged.unshift(local);
    if (merged.length > 1) {
      return [...merged, { id: 'all', name: 'All my devices', kind: 'phone' }];
    }
    return merged;
  }
  return [{ id: 'phone', name: local.name, kind: local.kind }];
}
