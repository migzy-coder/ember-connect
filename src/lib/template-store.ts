import { useSyncExternalStore } from "react";
import { localStorageAdapter } from "./platform/storage";
import type { Note } from "./notes-store";

export interface ReminderTemplate { id: string; name: string; title: string; body: string; category: Note["type"]; dueInMinutes?: number; recurrence?: "daily" | "weekly" | "monthly"; }
export const STARTER_TEMPLATES: ReminderTemplate[] = [
  { id: "starter-water", name: "Drink water", title: "Drink a glass of water", body: "", category: "other", recurrence: "daily" },
  { id: "starter-call", name: "Make a call", title: "Call ", body: "", category: "other", dueInMinutes: 60 },
  { id: "starter-review", name: "Review the day", title: "Review today", body: "What needs to move to tomorrow?", category: "idea", dueInMinutes: 360 },
];
const KEY = "ember.reminder-templates.v1";
const listeners = new Set<() => void>();
let snapshot: ReminderTemplate[] | null = null;
function customTemplates(): ReminderTemplate[] { try { return JSON.parse(localStorageAdapter.get(KEY) ?? "[]") as ReminderTemplate[]; } catch { return []; } }
export const templateStore = {
  list(): ReminderTemplate[] { return snapshot ??= [...STARTER_TEMPLATES, ...customTemplates()]; },
  save(template: Omit<ReminderTemplate, "id">) {
    const current = customTemplates();
    const saved = { ...template, id: `template_${crypto.randomUUID()}` };
    localStorageAdapter.set(KEY, JSON.stringify([...current, saved])); snapshot = null; listeners.forEach((listener) => listener()); return saved;
  },
  subscribe(listener: () => void) { listeners.add(listener); return () => listeners.delete(listener); },
};
export function useTemplates() { return useSyncExternalStore(templateStore.subscribe, templateStore.list, () => STARTER_TEMPLATES); }
