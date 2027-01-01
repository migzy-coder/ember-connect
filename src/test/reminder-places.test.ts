import { describe, expect, it } from "vitest";
import { collectOverdueReminders, shouldShowReminderOnDevice } from "@/lib/reminder-runtime";
import type { Note } from "@/lib/notes-store";

function makeNote(id: string, title: string, at: string, place?: "anywhere" | "home" | "work" | "other", status: Note["status"] = "active"): Note {
  return {
    id,
    title,
    body: title,
    type: "idea",
    status,
    createdAt: at,
    reminder: {
      at,
      device: "All my devices",
      deviceId: "all",
      ...(place ? { place } : {}),
    },
  };
}

describe("PC places and due-today reminders", () => {
  it("shows reminders matching each PC's place or Anywhere, while the phone receives all", () => {
    const homePc = { id: "pc-home", kind: "computer" as const };
    const workPc = { id: "pc-work", kind: "computer" as const };
    const phone = { id: "phone-1", kind: "phone" as const };

    const legacyAnywhere = makeNote("n1", "Legacy reminder", "2026-12-28T09:00:00Z");
    const explicitAnywhere = makeNote("n2", "Anywhere reminder", "2026-12-28T09:00:00Z", "anywhere");
    const homeOnly = makeNote("n3", "Water plants", "2026-12-28T09:00:00Z", "home");
    const workOnly = makeNote("n4", "Send invoice", "2026-12-28T09:00:00Z", "work");
    const all = [legacyAnywhere, explicitAnywhere, homeOnly, workOnly];

    expect(all.filter((n) => shouldShowReminderOnDevice(n, homePc, "home")).map((n) => n.id)).toEqual(["n1", "n2", "n3"]);
    expect(all.filter((n) => shouldShowReminderOnDevice(n, workPc, "work")).map((n) => n.id)).toEqual(["n1", "n2", "n4"]);
    expect(all.filter((n) => shouldShowReminderOnDevice(n, phone, null)).map((n) => n.id)).toEqual(["n1", "n2", "n3", "n4"]);
  });

  it("collects only unfinished reminders due today (local time) whose time has arrived, tracked by id + reminder.at", () => {
    const homePc = { id: "pc-home", kind: "computer" as const };
    const now = new Date(2026, 11, 27, 14, 0, 0);
    const nowMs = now.getTime();
    const todayMorning = new Date(2026, 11, 27, 9, 0, 0).toISOString();
    const todayNoon = new Date(2026, 11, 27, 12, 0, 0).toISOString();
    const yesterday = new Date(2026, 11, 26, 20, 0, 0).toISOString();
    const tomorrow = new Date(2026, 11, 28, 10, 0, 0).toISOString();

    const notes = [
      makeNote("t2", "Today noon", todayNoon, "home"),
      makeNote("t1", "Today morning", todayMorning, "anywhere"),
      makeNote("old", "Yesterday", yesterday, "home"),
      makeNote("work", "Work task", todayMorning, "work"),
      makeNote("done", "Already done", todayMorning, "home", "completed"),
      makeNote("future", "Tomorrow", tomorrow, "home"),
    ];

    const due = collectOverdueReminders(notes, nowMs, {}, homePc, "home");
    expect(due.map((n) => n.id)).toEqual(["t1", "t2"]);

    const notified = { [`t1::${todayMorning}`]: true, [`t2::${todayNoon}`]: true };
    expect(collectOverdueReminders(notes, nowMs + 60_000, notified, homePc, "home")).toEqual([]);
  });
});
