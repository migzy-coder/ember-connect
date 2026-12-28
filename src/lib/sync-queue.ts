import { useSyncExternalStore } from "react";
import { localStorageAdapter } from "./platform/storage";
import { applySyncedRevisions, hydrateNoteMedia, mergeSyncedNotes, type Note } from "./notes-store";
import type { SyncChange, SyncProvider, SyncPushResult } from "./integrations/contracts";

const BATCH_SIZE = 25;
let accountScope = typeof window !== "undefined" ? (localStorageAdapter.get("ember.last-user-id.v1") || "guest") : "guest";
const listeners = new Set<() => void>();
let transport: SyncProvider | null = null;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let lastError = "";

function outboxKey() {
  return `ember.sync-outbox.v1.${accountScope}`;
}

function cursorKey() {
  return `ember.sync-cursor.v1.${accountScope}`;
}

function notify() {
  listeners.forEach((listener) => listener());
}

function read(): SyncChange[] {
  try {
    return JSON.parse(localStorageAdapter.get(outboxKey()) ?? "[]") as SyncChange[];
  } catch {
    return [];
  }
}

function write(changes: SyncChange[]) {
  localStorageAdapter.set(outboxKey(), JSON.stringify(changes));
  notify();
}

function scheduleFlush() {
  if (!transport || typeof window === "undefined") return;
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void syncQueue.flush().catch(() => {});
  }, 250);
}

export function setSyncAccountScope(userId: string | null) {
  const next = userId ? `user.${userId}` : "guest";
  if (next === accountScope) return;
  accountScope = next;
  lastError = "";
  notify();
}

export function getSyncCursor(): string | undefined {
  return localStorageAdapter.get(cursorKey()) ?? undefined;
}

export function setSyncCursor(cursor: string | undefined) {
  if (!cursor) return;
  localStorageAdapter.set(cursorKey(), cursor);
}

export const syncQueue = {
  list: read,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  enqueueUpsert(note: Note) {
    const changes = read().filter((c) => c.id !== note.id);
    changes.push({
      id: note.id,
      kind: "upsert",
      note,
      changedAt: note.updatedAt ?? new Date().toISOString(),
      ...(typeof note.rev === "number" ? { baseRev: note.rev } : {}),
    });
    write(changes);
    scheduleFlush();
  },
  enqueueDelete(id: string) {
    const existing = read().find((c) => c.id === id);
    const changes = read().filter((c) => c.id !== id);
    changes.push({
      id,
      kind: "delete",
      changedAt: new Date().toISOString(),
      ...(typeof existing?.baseRev === "number" ? { baseRev: existing.baseRev } : {}),
    });
    write(changes);
    scheduleFlush();
  },
  setTransport(provider: SyncProvider | null) {
    transport = provider;
    if (provider) scheduleFlush();
  },
  getLastError: () => lastError,
  clearError() {
    if (!lastError) return;
    lastError = "";
    notify();
  },
  async flush() {
    if (!transport || (typeof navigator !== "undefined" && !navigator.onLine)) return false;
    const pending = read();
    if (!pending.length) {
      if (lastError) {
        lastError = "";
        notify();
      }
      return true;
    }

    for (let i = 0; i < pending.length; i += BATCH_SIZE) {
      const rawBatch = pending.slice(i, i + BATCH_SIZE);
      const batch = await Promise.all(
        rawBatch.map(async (c) => (c.kind === "upsert" && c.note ? { ...c, note: await hydrateNoteMedia(c.note) } : c)),
      );
      const res = (await transport.push(batch)) as SyncPushResult | undefined;
      const acceptedSet = new Set(res?.acceptedIds ?? batch.map((c) => c.id));
      const conflictNotes: Note[] = [];
      const conflictDeletes: string[] = [];
      let rejectedMessage = "";

      if (res?.rejected?.length) {
        for (const rej of res.rejected) {
          if (rej.reason === "conflict") {
            acceptedSet.add(rej.id);
            if (rej.serverNote) conflictNotes.push(rej.serverNote);
            if (rej.deleted) conflictDeletes.push(rej.id);
          } else if (rej.reason === "too_large") {
            rejectedMessage = "A catch is over the 1.9 MB sync limit and stayed on this device.";
          } else {
            rejectedMessage = "Some changes could not be synced.";
          }
        }
      }

      if (res?.revisions) applySyncedRevisions(res.revisions);
      if (conflictNotes.length || conflictDeletes.length) {
        mergeSyncedNotes(conflictNotes, conflictDeletes);
      }

      const batchMap = new Map(batch.map((c) => [c.id, c.changedAt]));
      write(
        read().filter((change) => {
          const sentAt = batchMap.get(change.id);
          if (!sentAt) return true;
          if (!acceptedSet.has(change.id)) return true;
          return change.changedAt !== sentAt;
        }),
      );

      lastError = rejectedMessage;
      notify();
    }

    return !lastError;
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
      return (await response.json()) as SyncPushResult;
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

export function useSyncError() {
  return useSyncExternalStore(syncQueue.subscribe, () => lastError, () => "");
}
