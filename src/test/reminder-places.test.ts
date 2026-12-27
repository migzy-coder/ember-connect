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

describe("PC places and overdue reminders", () => {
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

  it("collects all unfinished overdue reminders together when a PC opens the next day", () => {
    const homePc = { id: "pc-home", kind: "computer" as const };
    const nowMs = Date.parse("2026-12-27T09:00:00Z");

    const overdueYesterdayMorning = makeNote("o1", "Yesterday morning", "2026-12-26T08:00:00Z", "anywhere");
    const overdueYesterdayEvening = makeNote("o2", "Yesterday evening", "2026-12-26T20:00:00Z", "home");
    const overdueOtherPlace = makeNote("o3", "Work task", "2026-12-26T12:00:00Z", "work");
    const completedYesterday = makeNote("o4", "Already done", "2026-12-26T10:00:00Z", "home", "completed");
    const upcomingTomorrow = makeNote("o5", "Tomorrow", "2026-12-28T10:00:00Z", "home");

    const notes = [overdueYesterdayEvening, overdueYesterdayMorning, overdueOtherPlace, completedYesterday, upcomingTomorrow];
    const overdue = collectOverdueReminders(notes, nowMs, {}, homePc, "home");

    expect(overdue.map((n) => n.id)).toEqual(["o1", "o2"]);

    const today = new Date(nowMs).toISOString().slice(0, 10);
    const notified = { [`o1:${today}`]: true, [`o2:${today}`]: true };
    expect(collectOverdueReminders(notes, nowMs + 60_000, notified, homePc, "home")).toEqual([]);
  });
});
