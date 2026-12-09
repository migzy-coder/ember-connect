import { useSyncExternalStore } from 'react';
import { localStorageAdapter } from './storage';
import { canAddComputer, type Plan } from '../catch-rules';
export interface CatchDevice { id: string; name: string; kind: 'phone' | 'computer'; }
interface Workspace { name: string; computers: CatchDevice[]; }
const initial: Workspace = { name: '', computers: [] };
const key = 'ember.workspace.v1';
let cache: Workspace | null = null;
const listeners = new Set<() => void>();
function read(): Workspace {
  if (cache) return cache;
  try { const raw = localStorageAdapter.get(key); cache = raw ? { ...initial, ...JSON.parse(raw) as Workspace } : initial; } catch { cache = initial; }
  return cache;
}
function write(next: Workspace) { localStorageAdapter.set(key, JSON.stringify(next)); cache = next; listeners.forEach(l => l()); }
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
};
export function useWorkspace() { return useSyncExternalStore(workspaceService.subscribe, workspaceService.list, () => initial); }
export function useCatchDevices(): CatchDevice[] { const state = useWorkspace(); return [{ id: 'phone', name: 'This phone', kind: 'phone' }, ...state.computers]; }
