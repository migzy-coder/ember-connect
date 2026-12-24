import { useSyncExternalStore } from "react";
import { localStorageAdapter } from "./platform/storage";
import { syncQueue } from "./sync-queue";

export type NoteType = "idea" | "bug" | "other";
export type NoteStatus = "active" | "completed" | "archived" | "pending";
export type ReminderRecurrence = { frequency: "daily" | "weekly" | "monthly"; interval: number };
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
  reminder?: { at: string; device: string; deviceId?: string; recurrence?: ReminderRecurrence; location?: ReminderLocation };
  priority?: ReminderPriority;
  tags?: string[];
  snoozeCount?: number;
  completedAt?: string;
  completionNote?: string;
  completionPhotoDataUrl?: string;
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
  complete(id: string, details?: { completionNote?: string; completionPhotoDataUrl?: string }): Note | undefined;
  remove(id: string): void;
  subscribe(cb: () => void): () => void;
}

let cache: Note[] | null = null;
const listeners = new Set<() => void>();
let accountScope = "guest";

function storageKey() { return `ember.notes.v2.${accountScope}`; }

/** Keep each signed-in account's local reminders separate on a shared device. */
export function setNotesAccountScope(userId: string | null) {
  const next = userId ? `user.${userId}` : "guest";
  if (next === accountScope) return;
  accountScope = next;
  cache = null;
  listeners.forEach((listener) => listener());
}

/** Merge notes downloaded for the active signed-in account without re-queuing them. */
export function mergeSyncedNotes(remote: Note[], deletedIds: string[] = []) {
  const current = load();
  const byId = new Map(current.map((note) => [note.id, note]));
  for (const id of deletedIds) byId.delete(id);
  for (const note of remote) {
    const local = byId.get(note.id);
    const remoteTime = Date.parse(note.updatedAt ?? note.createdAt);
    const localTime = local ? Date.parse(local.updatedAt ?? local.createdAt) : 0;
    if (!local || remoteTime >= localTime) byId.set(note.id, note);
  }
  save([...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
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
function nextRecurringAt(note: Note): string | null {
  const reminder = note.reminder;
  if (!reminder?.recurrence) return null;
  const next = new Date(reminder.at);
  const interval = Math.max(1, reminder.recurrence.interval || 1);
  if (reminder.recurrence.frequency === "daily") next.setDate(next.getDate() + interval);
  else if (reminder.recurrence.frequency === "weekly") next.setDate(next.getDate() + interval * 7);
  else next.setMonth(next.getMonth() + interval);
  return next.toISOString();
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
  return note;
}

function update(id: string, patch: Partial<Omit<Note, "id">>) {
  const current = load().find((note) => note.id === id);
  if (!current) return;
  const changed = { ...current, ...patch, updatedAt: new Date().toISOString() };
  save(load().map((note) => note.id === id ? changed : note));
  queueUpsert(changed);
}

export const localNotesService: NotesService = {
  list: () => load(),
  get: (id) => load().find((n) => n.id === id),
  create,
  update,
  clearReminder: (id) => { const note = load().find((n) => n.id === id); if (!note) return; const { reminder, ...rest } = note; void reminder; save(load().map((item) => item.id === id ? rest : item)); queueUpsert(rest); },
  snooze: (id, minutes = 10) => { const note = load().find((n) => n.id === id); if (!note?.reminder) return; const at = Date.now() + Math.max(1, minutes) * 60_000; update(id, { reminder: { ...note.reminder, at: new Date(at).toISOString() }, snoozeCount: (note.snoozeCount ?? 0) + 1 }); },
  complete: (id, details = {}) => {
    const note = load().find((item) => item.id === id);
    if (!note) return;
    const completed = { ...note, ...details, status: "completed" as const, completedAt: new Date().toISOString() };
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
  remove: (id) => { save(load().filter((n) => n.id !== id)); try { syncQueue.enqueueDelete(id); } catch { /* Preserve local removal when offline storage is full. */ } },
  subscribe: (cb) => {
    listeners.add(cb);
    return () => listeners.delete(cb);
  },
};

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
