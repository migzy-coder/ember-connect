import { beforeEach, describe, expect, it } from "vitest";
import {
  clearGuestNotes,
  getGuestNotesCount,
  hydrateNoteMedia,
  mergeSyncedNotes,
  migrateGuestNotesToCurrentScope,
  notesService,
  offloadNoteToIdb,
  setNotesAccountScope,
} from "@/lib/notes-store";
import { getSyncCursor, setSyncAccountScope, setSyncCursor, syncQueue } from "@/lib/sync-queue";
import type { SyncChange, SyncProvider } from "@/lib/integrations/contracts";

describe("Phase 1 sync engine", () => {
  beforeEach(() => {
    localStorage.clear();
    syncQueue.setTransport(null);
    setNotesAccountScope("__reset__");
    setNotesAccountScope(null);
    setSyncAccountScope("__reset__");
    setSyncAccountScope(null);
  });

  it("updates updatedAt on complete() and clearReminder()", () => {
    const note = notesService.create({
      title: "Test reminder",
      body: "Body",
      type: "idea",
      reminder: { at: new Date(Date.now() + 60_000).toISOString(), device: "PC" },
    });
    const createdAt = note.updatedAt!;

    notesService.clearReminder(note.id);
    const afterClear = notesService.get(note.id)!;
    expect(afterClear.reminder).toBeUndefined();
    expect(Date.parse(afterClear.updatedAt!)).toBeGreaterThanOrEqual(Date.parse(createdAt));

    notesService.complete(note.id);
    const afterComplete = notesService.get(note.id)!;
    expect(afterComplete.status).toBe("completed");
    expect(afterComplete.updatedAt).toBeTruthy();
  });

  it("scopes outbox and cursor per account and migrates guest notes", () => {
    const guestNote = notesService.create({ title: "Guest note", body: "Local", type: "other" });
    expect(syncQueue.list().some((c) => c.id === guestNote.id)).toBe(true);

    setNotesAccountScope("user_A");
    setSyncAccountScope("user_A");
    expect(syncQueue.list()).toHaveLength(0);
    expect(getGuestNotesCount()).toBe(1);

    setSyncCursor("42");
    expect(getSyncCursor()).toBe("42");

    setSyncAccountScope("user_B");
    expect(getSyncCursor()).toBeUndefined();

    setSyncAccountScope("user_A");
    expect(getSyncCursor()).toBe("42");

    const moved = migrateGuestNotesToCurrentScope();
    expect(moved).toBe(1);
    expect(notesService.get(guestNote.id)).toBeDefined();
    expect(getGuestNotesCount()).toBe(0);
    clearGuestNotes();
  });

  it("batches >100 outbox changes into chunks of 25", async () => {
    setNotesAccountScope("user_batch");
    setSyncAccountScope("user_batch");

    for (let i = 0; i < 120; i++) {
      notesService.create({ title: `Note ${i}`, body: "x", type: "idea" });
    }
    expect(syncQueue.list()).toHaveLength(120);

    const batchSizes: number[] = [];
    const provider: SyncProvider = {
      async push(changes: SyncChange[]) {
        batchSizes.push(changes.length);
        return {
          acceptedIds: changes.map((c) => c.id),
          rejected: [],
          revisions: Object.fromEntries(changes.map((c, idx) => [c.id, idx + 1])),
          cursor: "120",
        };
      },
      async pull() {
        return { changes: [], deletedIds: [], cursor: "120" };
      },
    };

    syncQueue.setTransport(provider);
    const ok = await syncQueue.flush();
    expect(ok).toBe(true);
    expect(batchSizes).toEqual([25, 25, 25, 25, 20]);
    expect(syncQueue.list()).toHaveLength(0);
  });

  it("keeps too_large notes in outbox and surfaces error while clearing accepted ones", async () => {
    setNotesAccountScope("user_reject");
    setSyncAccountScope("user_reject");

    const small = notesService.create({ title: "Small", body: "ok", type: "idea" });
    const huge = notesService.create({ title: "Huge", body: "x", type: "bug" });

    const provider: SyncProvider = {
      async push() {
        return {
          acceptedIds: [small.id],
          rejected: [{ id: huge.id, reason: "too_large" }],
          revisions: { [small.id]: 1 },
          cursor: "1",
        };
      },
      async pull() {
        return { changes: [], deletedIds: [], cursor: "1" };
      },
    };

    syncQueue.setTransport(provider);
    const ok = await syncQueue.flush();
    expect(ok).toBe(false);
    expect(syncQueue.list().map((c) => c.id)).toEqual([huge.id]);
    expect(syncQueue.getLastError()).toContain("1.9 MB");
  });

  it("applies serverNote on conflict rejection and handles deletedIds", () => {
    setNotesAccountScope("user_conflict");
    setSyncAccountScope("user_conflict");

    const local = notesService.create({ title: "Old local", body: "stale", type: "idea" });
    const serverNote = { ...local, title: "Newer server", rev: 5, updatedAt: new Date(Date.now() + 5000).toISOString() };

    const provider: SyncProvider = {
      async push() {
        return {
          acceptedIds: [],
          rejected: [{ id: local.id, reason: "conflict", serverNote }],
          cursor: "5",
        };
      },
      async pull() {
        return { changes: [], deletedIds: [], cursor: "5" };
      },
    };

    syncQueue.setTransport(provider);
    return syncQueue.flush().then(() => {
      expect(notesService.get(local.id)?.title).toBe("Newer server");
      expect(notesService.get(local.id)?.rev).toBe(5);
      expect(syncQueue.list()).toHaveLength(0);

      mergeSyncedNotes([], [local.id]);
      expect(notesService.get(local.id)).toBeUndefined();
    });
  });

  it("offloads 1-minute voice audio out of localStorage and hydrates it on sync", async () => {
    setNotesAccountScope("user_media");
    setSyncAccountScope("user_media");

    const bigAudio = `data:audio/webm;base64,${"A".repeat(600_000)}`;
    const note = notesService.create({ title: "1 min voice", body: "", type: "idea", audioDataUrl: bigAudio });
    const offloaded = await offloadNoteToIdb(note);
    expect(offloaded.audioDataUrl?.startsWith("idb://")).toBe(true);

    const hydrated = await hydrateNoteMedia(offloaded);
    expect(hydrated.audioDataUrl).toBe(bigAudio);

    let pushedAudio: string | undefined;
    const provider: SyncProvider = {
      async push(changes) {
        pushedAudio = changes[0]?.note?.audioDataUrl;
        return { acceptedIds: changes.map((c) => c.id), rejected: [], cursor: "1" };
      },
      async pull() {
        return { changes: [], deletedIds: [], cursor: "1" };
      },
    };
    syncQueue.setTransport(provider);
    await syncQueue.flush();
    expect(pushedAudio).toBe(bigAudio);
  });
});
