import { useSyncExternalStore } from "react";
import { localStorageAdapter } from "./platform/storage";

export type NoteType = "idea" | "bug" | "other";
export type NoteStatus = "active" | "completed" | "archived" | "pending";

export interface Note {
  id: string;
  title: string;
  body: string;
  type: NoteType;
  status: NoteStatus;
  createdAt: string;
  reminder?: { at: string; device: string; deviceId?: string };
  targetDeviceIds?: string[];
  photoDataUrl?: string;
  audioDataUrl?: string;
}

export type NewNote = Omit<Note, "id" | "createdAt" | "status"> & { status?: NoteStatus };

/** Swap this interface's implementation for cloud sync later; screens only use it. */
export interface NotesService {
  list(): Note[];
  get(id: string): Note | undefined;
  create(input: NewNote): Note;
  update(id: string, patch: Partial<Omit<Note, "id">>): void;
  clearReminder(id: string): void;
  remove(id: string): void;
  subscribe(cb: () => void): () => void;
}

const KEY = "ember.notes.v1";
const day = 86_400_000;
const at = (offsetDays: number, h: number, m: number) => {
  const d = new Date(Date.UTC(2026, 11, 4, h, m) - offsetDays * day);
  return d.toISOString();
};

export const SEED_NOTES: Note[] = [
  { id: "n1", type: "idea", status: "completed", title: "Improve the onboarding experience", body: "Make the sign-up process simpler so new users can start capturing notes faster.", createdAt: at(0, 10, 30) },
  { id: "n2", type: "idea", status: "active", title: "Add dark mode", body: "Explore a dark theme option to make the app more comfortable to use at night.", createdAt: at(1, 16, 20) },
  { id: "n3", type: "idea", status: "pending", title: "Explore a voice capture feature", body: "Allow users to record thoughts instead of typing them manually.", createdAt: at(5, 15, 10) },
  { id: "n4", type: "idea", status: "active", title: "Redesign the user registration process", body: "I think the registration process has too many steps. I want to explore a simpler approach where users can create an account quickly without having to fill in unnecessary information. Maybe we can introduce a short welcome walkthrough after registration.", createdAt: at(5, 15, 10) },
  { id: "n5", type: "bug", status: "pending", title: "Fix login authentication error", body: "Users sometimes get an error when trying to log in with their existing accounts.", createdAt: at(0, 4, 30), reminder: { at: at(0, 21, 0), device: "PC" } },
  { id: "n6", type: "bug", status: "active", title: "Check microphone permission handling", body: "Voice recording does not always start correctly when microphone permission has not been granted. The app should explain why microphone access is needed and provide a clear way for users to enable it.", createdAt: at(1, 16, 20) },
  { id: "n7", type: "bug", status: "active", title: "Fix incorrect category assignment", body: "Some notes about possible new features are automatically being categorized as bugs. Review the classification process and consider whether the AI needs more context before assigning a category.", createdAt: at(4, 13, 40) },
  { id: "n8", type: "other", status: "archived", title: "Compare different database solutions", body: "Look at a few options for storing and syncing notes across devices.", createdAt: at(0, 10, 30) },
];

let cache: Note[] | null = null;
const listeners = new Set<() => void>();

function load(): Note[] {
  if (cache) return cache;
  const raw = localStorageAdapter.get(KEY);
  if (raw) {
    try {
      cache = JSON.parse(raw) as Note[];
      return cache;
    } catch {
      /* fall through to seed */
    }
  }
  cache = SEED_NOTES;
  return cache;
}

function save(next: Note[]) {
  localStorageAdapter.set(KEY, JSON.stringify(next));
  cache = next;
  listeners.forEach((l) => l());
}

export const localNotesService: NotesService = {
  list: () => load(),
  get: (id) => load().find((n) => n.id === id),
  create: (input) => {
    const note: Note = {
      ...input,
      status: input.status ?? "active",
      id: `n_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
    };
    save([note, ...load()]);
    return note;
  },
  update: (id, patch) => save(load().map((n) => (n.id === id ? { ...n, ...patch } : n))),
  clearReminder: (id) => save(load().map(n => { if (n.id !== id) return n; const { reminder, ...rest } = n; void reminder; return rest; })),
  remove: (id) => save(load().filter((n) => n.id !== id)),
  subscribe: (cb) => {
    listeners.add(cb);
    return () => listeners.delete(cb);
  },
};

export const notesService: NotesService = localNotesService;

export function useNotes(): Note[] {
  return useSyncExternalStore(notesService.subscribe, notesService.list, () => SEED_NOTES);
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
  const diff = Math.floor((now.setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / day);
  if (diff <= 0) return `Today · ${time}`;
  if (diff === 1) return `Yesterday · ${time}`;
  return `${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })} · ${time}`;
}
