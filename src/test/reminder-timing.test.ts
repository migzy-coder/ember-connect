import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextRecurringAt, notesService, setNotesAccountScope } from "@/lib/notes-store";
import {
  advancePassedRecurringReminders,
  isDueTodayLocal,
  localDayKey,
  startReminderRuntime,
} from "@/lib/reminder-runtime";

describe("Part 1: Reminder timing with fake clock", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    setNotesAccountScope("timing-test");
    for (const n of notesService.list()) notesService.remove(n.id);
    Object.defineProperty(globalThis, "Notification", {
      configurable: true,
      writable: true,
      value: class FakeNotification {
        static permission: NotificationPermission = "granted";
        static requestPermission = vi.fn(async () => "granted" as NotificationPermission);
        onclick: (() => void) | null = null;
        constructor(public title: string, public options?: NotificationOptions) {}
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("handles due in 1 month, due yesterday, snooze, daily & monthly 31st repeats, and reopen after days", async () => {
    // 1. Start on Jan 31, 2026 at 09:00 local time
    const jan31 = new Date(2026, 0, 31, 9, 0, 0);
    vi.setSystemTime(jan31);

    const inOneMonthAt = new Date(2026, 1, 28, 9, 0, 0).toISOString();
    const dueInMonth = notesService.create({
      title: "Monthly bill",
      body: "Pay rent",
      type: "other",
      reminder: { at: inOneMonthAt, device: "This phone", deviceId: "phone", recurrence: { frequency: "monthly", interval: 1 } },
    });

    const jan31Note = notesService.create({
      title: "31st bill",
      body: "Clamp test",
      type: "other",
      reminder: { at: jan31.toISOString(), device: "This phone", deviceId: "phone", recurrence: { frequency: "monthly", interval: 1 } },
    });

    const yesterdayAt = new Date(2026, 0, 30, 10, 0, 0).toISOString();
    const dueYesterday = notesService.create({
      title: "Missed call",
      body: "Call back",
      type: "other",
      reminder: { at: yesterdayAt, device: "This phone", deviceId: "phone" },
    });

    const todayFutureAt = new Date(2026, 0, 31, 9, 5, 0).toISOString();
    const snoozeNote = notesService.create({
      title: "Standup",
      body: "Join team",
      type: "other",
      reminder: { at: todayFutureAt, device: "This phone", deviceId: "phone" },
    });

    // Monthly repeat on the 31st clamps to Feb 28 (non-leap 2026) and Mar 31
    const feb = nextRecurringAt(jan31Note, 31)!;
    expect(new Date(feb).getMonth()).toBe(1);
    expect(new Date(feb).getDate()).toBe(28);
    const mar = nextRecurringAt({ ...jan31Note, reminder: { ...jan31Note.reminder!, at: feb } }, 31)!;
    expect(new Date(mar).getMonth()).toBe(2);
    expect(new Date(mar).getDate()).toBe(31);

    // Due yesterday is NOT due today local and NOT fired on startup
    expect(isDueTodayLocal(dueYesterday.reminder!.at, Date.now())).toBe(false);
    expect(isDueTodayLocal(dueInMonth.reminder!.at, Date.now())).toBe(false);
    expect(localDayKey(jan31)).toBe("2026-01-31");

    const stop = startReminderRuntime();

    // Advance 5 minutes -> snoozeNote fires at 09:05
    await vi.advanceTimersByTimeAsync(5 * 60_000 + 50);
    const notifiedRaw = JSON.parse(localStorage.getItem("ember.notified-reminders.v1") || "{}") as Record<string, boolean>;
    expect(notifiedRaw[`${snoozeNote.id}::${todayFutureAt}`]).toBe(true);
    expect(notifiedRaw[`${dueYesterday.id}::${yesterdayAt}`]).toBeUndefined();

    // Snooze 10 minutes -> reminder.at changes -> rings again after 10 minutes
    notesService.snooze(snoozeNote.id, 10);
    const snoozedAt = notesService.get(snoozeNote.id)!.reminder!.at;
    expect(snoozedAt).not.toBe(todayFutureAt);
    await vi.advanceTimersByTimeAsync(10 * 60_000 + 50);
    const notifiedAfterSnooze = JSON.parse(localStorage.getItem("ember.notified-reminders.v1") || "{}") as Record<string, boolean>;
    expect(notifiedAfterSnooze[`${snoozeNote.id}::${snoozedAt}`]).toBe(true);

    // Daily repeat from yesterday advances to a future date when reopened after several days
    const dailyYesterday = notesService.create({
      title: "Daily stretch",
      body: "Stretch",
      type: "other",
      reminder: { at: new Date(2026, 0, 30, 8, 0, 0).toISOString(), device: "This phone", deviceId: "phone", recurrence: { frequency: "daily", interval: 1 } },
    });
    vi.setSystemTime(new Date(2026, 1, 3, 12, 0, 0));
    advancePassedRecurringReminders(Date.now());
    const advancedAt = Date.parse(notesService.get(dailyYesterday.id)!.reminder!.at);
    expect(advancedAt).toBeGreaterThan(Date.now());

    stop();
  });
});
