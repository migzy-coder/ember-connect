import { useSyncExternalStore } from "react";
import { localStorageAdapter } from "./platform/storage";
import type { Note } from "./notes-store";
import type { SyncChange, SyncProvider } from "./integrations/contracts";

const KEY = "ember.sync-outbox.v1";
const listeners = new Set<() => void>();
let transport: SyncProvider | null = null;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function read(): SyncChange[] {
  try { return JSON.parse(localStorageAdapter.get(KEY) ?? "[]") as SyncChange[]; } catch { return []; }
}
function write(changes: SyncChange[]) { localStorageAdapter.set(KEY, JSON.stringify(changes)); listeners.forEach((listener) => listener()); }

function scheduleFlush() {
  if (!transport || typeof window === "undefined") return;
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void syncQueue.flush().catch(() => {});
  }, 250);
}

export const syncQueue = {
  list: read,
  subscribe(listener: () => void) { listeners.add(listener); return () => listeners.delete(listener); },
  enqueueUpsert(note: Note) {
    const changes = read();
    changes.push({ id: note.id, kind: "upsert", note, changedAt: note.updatedAt ?? new Date().toISOString() });
    write(changes);
    scheduleFlush();
  },
  enqueueDelete(id: string) {
    const changes = read();
    changes.push({ id, kind: "delete", changedAt: new Date().toISOString() });
    write(changes);
    scheduleFlush();
  },
  setTransport(provider: SyncProvider | null) {
    transport = provider;
    if (provider) scheduleFlush();
  },
  async flush() {
    if (!transport || (typeof navigator !== "undefined" && !navigator.onLine)) return false;
    const pending = read();
    if (!pending.length) return true;
    await transport.push(pending);
    write(read().filter((change) => !pending.some((sent) => sent.id === change.id && sent.changedAt === change.changedAt)));
    return true;
  },
};

export function createHttpSyncProvider(getToken: () => Promise<string | null>): SyncProvider {
  return {
    async push(changes) {
      const token = await getToken();
      if (!token) throw new Error("Sign in to sync your catches.");
      const response = await fetch("/api/sync", {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ changes }),
      });
      if (!response.ok) throw new Error("Could not sync catches.");
    },
    async pull(cursor) {
      const token = await getToken();
      if (!token) throw new Error("Sign in to sync your catches.");
      const query = cursor ? `?since=${encodeURIComponent(cursor)}` : "";
      const response = await fetch(`/api/sync${query}`, { headers: { authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error("Could not load synced catches.");
      return (await response.json()) as { changes: Note[]; deletedIds?: string[]; cursor?: string };
    },
  };
}

export function usePendingSyncCount() {
  return useSyncExternalStore(syncQueue.subscribe, () => read().length, () => 0);
}
