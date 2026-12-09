import { localStorageAdapter } from "./platform/storage";
import type { NoteType } from "./notes-store";

/** Unsaved capture text, kept so an accidental dismiss never loses a thought. */
export interface Draft {
  text: string;
  audio: string | null;
  type: NoteType | null;
  remindAt: string | null;
  reminderDeviceId?: string;
  targetDeviceIds?: string[];
  photo?: string | null;
}

const KEY = "ember.draft.v1";
const empty: Draft = { text: "", audio: null, type: null, remindAt: null, targetDeviceIds: ["phone"], reminderDeviceId: "phone", photo: null };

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
  if (!d.text.trim() && !d.audio && !d.remindAt && !d.photo) return clearDraft();
  localStorageAdapter.set(KEY, JSON.stringify(d));
}

export function clearDraft() {
  localStorageAdapter.remove(KEY);
}

export function hasDraft() {
  const draft = loadDraft();
  return draft.text.trim().length > 0 || draft.audio !== null || Boolean(draft.photo);
}
