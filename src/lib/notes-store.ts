import { useSyncExternalStore } from "react";
import { deleteMedia, isMediaRef, putMedia, getMedia } from "./media-store";
import { localStorageAdapter } from "./platform/storage";
import { syncQueue } from "./sync-queue";

export type NoteType = "idea" | "bug" | "other";
export type NoteStatus = "active" | "completed" | "archived" | "pending";
export type ReminderRecurrence = { frequency: "daily" | "weekly" | "monthly"; interval: number };
export type ReminderPlace = "anywhere" | "home" | "work" | "other";
export type ReminderLocation = { latitude: number; longitude: number; radiusMeters: number; label: string; trigger: "arrive" | "leave" };
export type ReminderPriority = "low" | "normal" | "high";
export interface NoteFileAttachment { name: string; type: string; size: number; dataUrl: string; }

export interface Note {
  id: string;
  title: string;
  body: string;
  type: NoteType;
  status: NoteStatus;
  createdAt: string;
  updatedAt?: string;
  rev?: number;
  reminder?: { at: string; device: string; deviceId?: string; place?: ReminderPlace; recurrence?: ReminderRecurrence; location?: ReminderLocation };
  priority?: ReminderPriority;
  tags?: string[];
  snoozeCount?: number;
  completedAt?: string;
  completionNote?: string;
  completionPhotoDataUrl?: string;
  readAt?: string;
  lastOpenedAt?: string;
  autoDeleteAfterRead?: boolean;
  targetDeviceIds?: string[];
  photoDataUrl?: string;
  audioDataUrl?: string;
  attachment?: NoteFileAttachment;
}

export type NewNote = Omit<Note, "id" | "createdAt" | "status"> & { status?: NoteStatus };

/** Swap this interface's implementation for cloud sync later; screens only use it. */
export interface NotesService {
  list(): Note[];
  get(id: string): Note | undefined;
  create(input: NewNote): Note;
  update(id: string, patch: Partial<Omit<Note, "id">>): void;
  clearReminder(id: string): void;
  snooze(id: string, minutes?: number): void;
  markRead(id: string): void;
  complete(id: string, details?: { completionNote?: string; completionPhotoDataUrl?: string }): Note | undefined;
  remove(id: string): void;
  subscribe(cb: () => void): () => void;
}

let cache: Note[] | null = null;
const listeners = new Set<() => void>();
let accountScope = typeof window !== "undefined" ? (localStorageAdapter.get("ember.last-user-id.v1") || "guest") : "guest";

function storageKey() { return `ember.notes.v2.${accountScope}`; }

/** Keep each signed-in account's local reminders separate on a shared device. */
export function setNotesAccountScope(userId: string | null) {
  const next = userId ? `user.${userId}` : "guest";
  if (next === accountScope) return;
  accountScope = next;
  cache = null;
  listeners.forEach((listener) => listener());
}

/** Move inline media dataUrls out of localStorage into IndexedDB without re-queuing. */
export async function offloadNoteToIdb(note: Note): Promise<Note> {
  let changed = false;
  const next: Note = { ...note };
  if (next.audioDataUrl && !isMediaRef(next.audioDataUrl)) {
    next.audioDataUrl = await putMedia(`note:${note.id}:audio`, next.audioDataUrl);
    changed = true;
  }
  if (next.photoDataUrl && !isMediaRef(next.photoDataUrl)) {
    next.photoDataUrl = await putMedia(`note:${note.id}:photo`, next.photoDataUrl);
    changed = true;
  }
  if (next.attachment?.dataUrl && !isMediaRef(next.attachment.dataUrl)) {
    next.attachment = {
      ...next.attachment,
      dataUrl: await putMedia(`note:${note.id}:att`, next.attachment.dataUrl),
    };
    changed = true;
  }
  if (changed) {
    const current = load();
    if (current.some((n) => n.id === note.id)) {
      save(current.map((n) => (n.id === note.id ? next : n)));
    }
  }
  return next;
}

/** Resolve IndexedDB media references back to dataUrls for cloud sync or AI vision. */
export async function hydrateNoteMedia(note: Note): Promise<Note> {
  const next: Note = { ...note };
  if (isMediaRef(next.audioDataUrl)) {
    const resolved = await getMedia(next.audioDataUrl);
    if (resolved) next.audioDataUrl = resolved;
  }
  if (isMediaRef(next.photoDataUrl)) {
    const resolved = await getMedia(next.photoDataUrl);
    if (resolved) next.photoDataUrl = resolved;
  }
  if (next.attachment && isMediaRef(next.attachment.dataUrl)) {
    const resolved = await getMedia(next.attachment.dataUrl);
    if (resolved) next.attachment = { ...next.attachment, dataUrl: resolved };
  }
  return next;
}

/** Merge notes downloaded for the active signed-in account without re-queuing them. */
export function mergeSyncedNotes(remote: Note[], deletedIds: string[] = []) {
  const current = load();
  const byId = new Map(current.map((note) => [note.id, note]));
  for (const id of deletedIds) {
    byId.delete(id);
    void deleteMedia(`note:${id}:audio`);
    void deleteMedia(`note:${id}:photo`);
    void deleteMedia(`note:${id}:att`);
  }
  const toOffload: Note[] = [];
  for (const note of remote) {
    const local = byId.get(note.id);
    if (!local) {
      byId.set(note.id, note);
      toOffload.push(note);
      continue;
    }
    const remoteRev = note.rev ?? 0;
    const localRev = local.rev ?? 0;
    const remoteTime = Date.parse(note.updatedAt ?? note.createdAt);
    const localTime = Date.parse(local.updatedAt ?? local.createdAt);
    if (remoteRev > localRev || (remoteRev === localRev && remoteTime >= localTime)) {
      byId.set(note.id, note);
      toOffload.push(note);
    }
  }
  save([...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  for (const n of toOffload) void offloadNoteToIdb(n);
}

/** Update local notes with server-assigned revisions without re-queuing them. */
export function applySyncedRevisions(revisions: Record<string, number>) {
  const entries = Object.entries(revisions);
  if (!entries.length) return;
  const current = load();
  let changed = false;
  const next = current.map((note) => {
    const rev = revisions[note.id];
    if (typeof rev === "number" && rev > (note.rev ?? 0)) {
      changed = true;
      return { ...note, rev };
    }
    return note;
  });
  if (changed) save(next);
}

export function getGuestNotesCount(): number {
  if (accountScope === "guest") return 0;
  try {
    const raw = localStorageAdapter.get("ember.notes.v2.guest");
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as Note[];
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

export function migrateGuestNotesToCurrentScope(): number {
  if (accountScope === "guest") return 0;
  try {
    const raw = localStorageAdapter.get("ember.notes.v2.guest");
    if (!raw) return 0;
    const guestNotes = JSON.parse(raw) as Note[];
    if (!Array.isArray(guestNotes) || !guestNotes.length) return 0;
    const current = load();
    const byId = new Map(current.map((n) => [n.id, n]));
    let moved = 0;
    for (const n of guestNotes) {
      if (!byId.has(n.id)) {
        const stamped = { ...n, updatedAt: n.updatedAt ?? new Date().toISOString() };
        byId.set(n.id, stamped);
        queueUpsert(stamped);
        moved += 1;
      }
    }
    save([...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    localStorageAdapter.remove("ember.notes.v2.guest");
    return moved;
  } catch {
    return 0;
  }
}

export function clearGuestNotes(): void {
  localStorageAdapter.remove("ember.notes.v2.guest");
}

function load(): Note[] {
  if (cache) return cache;
  const raw = localStorageAdapter.get(storageKey());
  if (raw) {
    try {
      cache = JSON.parse(raw) as Note[];
      return cache;
    } catch {
      /* Invalid local data starts a clean workspace. */
    }
  }
  cache = [];
  return cache;
}

function save(next: Note[]) {
  localStorageAdapter.set(storageKey(), JSON.stringify(next));
  cache = next;
  listeners.forEach((l) => l());
}

function queueUpsert(note: Note) { try { syncQueue.enqueueUpsert(note); } catch { /* Local saving remains available when the outbox is full. */ } }

export function addMonthsClamped(base: Date, months: number): Date {
  const targetYear = base.getFullYear();
  const targetMonth = base.getMonth() + months;
  const day = base.getDate();
  const firstOfTarget = new Date(targetYear, targetMonth, 1, base.getHours(), base.getMinutes(), base.getSeconds(), base.getMilliseconds());
  const daysInTargetMonth = new Date(firstOfTarget.getFullYear(), firstOfTarget.getMonth() + 1, 0).getDate();
  firstOfTarget.setDate(Math.min(day, daysInTargetMonth));
  return firstOfTarget;
}

export function nextRecurringAt(note: Note, anchorDay?: number): string | null {
  const reminder = note.reminder;
  if (!reminder?.recurrence) return null;
  const base = new Date(reminder.at);
  if (!Number.isFinite(base.getTime())) return null;
  const interval = Math.max(1, reminder.recurrence.interval || 1);
  if (reminder.recurrence.frequency === "daily") {
    const next = new Date(base.getTime());
    next.setDate(next.getDate() + interval);
    return next.toISOString();
  }
  if (reminder.recurrence.frequency === "weekly") {
    const next = new Date(base.getTime());
    next.setDate(next.getDate() + interval * 7);
    return next.toISOString();
  }
  const desiredDay = anchorDay ?? base.getDate();
  const withAnchor = new Date(base.getTime());
  withAnchor.setDate(1);
  const moved = addMonthsClamped(withAnchor, interval);
  const maxDay = new Date(moved.getFullYear(), moved.getMonth() + 1, 0).getDate();
  moved.setDate(Math.min(desiredDay, maxDay));
  return moved.toISOString();
}

function create(input: NewNote): Note {
  const now = new Date().toISOString();
  const note: Note = {
    ...input,
    status: input.status ?? "active",
    priority: input.priority ?? "normal",
    snoozeCount: input.snoozeCount ?? 0,
    id: `n_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: now,
    updatedAt: now,
  };
  save([note, ...load()]);
  queueUpsert(note);
  void offloadNoteToIdb(note);
  return note;
}

function update(id: string, patch: Partial<Omit<Note, "id">>) {
  const current = load().find((note) => note.id === id);
  if (!current) return;
  const changed = { ...current, ...patch, updatedAt: new Date().toISOString() };
  save(load().map((note) => note.id === id ? changed : note));
  queueUpsert(changed);
  void offloadNoteToIdb(changed);
}

export const localNotesService: NotesService = {
  list: () => load(),
  get: (id) => load().find((n) => n.id === id),
  create,
  update,
  clearReminder: (id) => {
    const note = load().find((n) => n.id === id);
    if (!note) return;
    const { reminder, ...rest } = note;
    void reminder;
    const updated: Note = { ...rest, updatedAt: new Date().toISOString() };
    save(load().map((item) => (item.id === id ? updated : item)));
    queueUpsert(updated);
  },
  snooze: (id, minutes = 10) => { const note = load().find((n) => n.id === id); if (!note?.reminder) return; const at = Date.now() + Math.max(1, minutes) * 60_000; update(id, { reminder: { ...note.reminder, at: new Date(at).toISOString() }, snoozeCount: (note.snoozeCount ?? 0) + 1 }); },
  markRead: (id) => {
    const note = load().find((n) => n.id === id);
    if (!note) return;
    const now = new Date().toISOString();
    const changed: Note = {
      ...note,
      readAt: note.readAt ?? now,
      lastOpenedAt: now,
      updatedAt: now,
    };
    save(load().map((item) => (item.id === id ? changed : item)));
    queueUpsert(changed);
  },
  complete: (id, details = {}) => {
    const note = load().find((item) => item.id === id);
    if (!note) return;
    const now = new Date().toISOString();
    const completed: Note = { ...note, ...details, status: "completed" as const, completedAt: now, updatedAt: now };
    save(load().map((item) => item.id === id ? completed : item));
    queueUpsert(completed);
    const nextAt = nextRecurringAt(note);
    if (nextAt && note.reminder) {
      const { completedAt: _completedAt, completionNote: _completionNote, completionPhotoDataUrl: _completionPhoto, ...reusable } = note;
      const next = create({ ...reusable, status: "active", reminder: { ...note.reminder, at: nextAt }, snoozeCount: 0 });
      return next;
    }
    return completed;
  },
  remove: (id) => {
    save(load().filter((n) => n.id !== id));
    void deleteMedia(`note:${id}:audio`);
    void deleteMedia(`note:${id}:photo`);
    void deleteMedia(`note:${id}:att`);
    try { syncQueue.enqueueDelete(id); } catch { /* Preserve local removal when offline storage is full. */ }
  },
  subscribe: (cb) => {
    listeners.add(cb);
    return () => listeners.delete(cb);
  },
};

export const READ_INACTIVITY_MS = 3 * 24 * 60 * 60 * 1000;

export function purgeExpiredReadNotes(nowMs = Date.now()): number {
  const current = load();
  const expired = current.filter((n) => {
    if (!n.readAt || !n.autoDeleteAfterRead) return false;
    const lastActive = Date.parse(n.lastOpenedAt ?? n.readAt);
    return Number.isFinite(lastActive) && nowMs - lastActive >= READ_INACTIVITY_MS;
  });
  for (const n of expired) {
    localNotesService.remove(n.id);
  }
  return expired.length;
}

export const notesService: NotesService = localNotesService;

export function useNotes(): Note[] {
  return useSyncExternalStore(notesService.subscribe, notesService.list, () => []);
}

/** Simple keyword guess until the AI service is connected. */
export function guessType(text: string): NoteType {
  const t = text.toLowerCase();
  if (/(bug|error|crash|fix|broken|fail|issue|exception)/.test(t)) return "bug";
  if (/(idea|maybe|what if|could|explore|feature|improve|add )/.test(t)) return "idea";
  return "other";
}

export function formatWhen(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  const millisecondsPerDay = 24 * 60 * 60 * 1000;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const reminderDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((today - reminderDay) / millisecondsPerDay);
  if (diff <= 0) return `Today · ${time}`;
  if (diff === 1) return `Yesterday · ${time}`;
  return `${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })} · ${time}`;
}
