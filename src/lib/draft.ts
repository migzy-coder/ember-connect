import { localStorageAdapter } from "./platform/storage";
import type { NoteType } from "./notes-store";

/** Unsaved capture text, kept so an accidental dismiss never loses a thought. */
export interface Draft {
  text: string;
  type: NoteType | null;
  remindAt: string | null;
}

const KEY = "ember.draft.v1";
const empty: Draft = { text: "", type: null, remindAt: null };

export function loadDraft(): Draft {
  const raw = localStorageAdapter.get(KEY);
  if (!raw) return empty;
  try {
    return { ...empty, ...(JSON.parse(raw) as Partial<Draft>) };
  } catch {
    return empty;
  }
}

export function saveDraft(d: Draft) {
  if (!d.text.trim() && !d.remindAt) return clearDraft();
  localStorageAdapter.set(KEY, JSON.stringify(d));
}

export function clearDraft() {
  localStorageAdapter.remove(KEY);
}

export function hasDraft() {
  return loadDraft().text.trim().length > 0;
}
