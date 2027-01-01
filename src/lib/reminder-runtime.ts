import { emitTauriEvent, getDesktopPrefs, updateDesktopPrefs } from "./desktop-prefs";
import { focusMode } from "./focus-mode";
import { getCurrentPlan, hasFeature } from "./entitlements";
import { guessType, hydrateNoteMedia, nextRecurringAt, notesService, type Note } from "./notes-store";
import { localStorageAdapter } from "./platform/storage";
import { getDevicePlace, getLocalDevice, type DevicePlace } from "./platform/workspace";
import { ensurePushSubscription } from "./push-client";
import { syncQueue } from "./sync-queue";

const NOTIFIED_KEY = "ember.notified-reminders.v1";
const DIGEST_KEY = "ember.desktop-digest-day.v1";
const LOCATION_STATE_KEY = "ember.location-state.v1";
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const chimeRepeats = new Map<string, { count: number; timer: ReturnType<typeof setTimeout> }>();
let midnightTimer: ReturnType<typeof setTimeout> | undefined;
let unsubscribe: (() => void) | undefined;
let watchId: number | undefined;
let started = false;

export function localDayKey(msOrDate: number | Date = Date.now()): string {
  const d = typeof msOrDate === "number" ? new Date(msOrDate) : msOrDate;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function startOfLocalDayMs(ms = Date.now()): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime();
}

export function endOfLocalDayMs(ms = Date.now()): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0).getTime();
}

export function isDueTodayLocal(atIso: string, nowMs = Date.now()): boolean {
  const due = Date.parse(atIso);
  if (!Number.isFinite(due)) return false;
  return due >= startOfLocalDayMs(nowMs) && due <= nowMs;
}

export function advancePassedRecurringReminders(nowMs = Date.now()): number {
  const startToday = startOfLocalDayMs(nowMs);
  let updated = 0;
  for (const note of notesService.list()) {
    if (!note.reminder?.recurrence || note.status === "completed" || note.status === "archived") continue;
    let atIso = note.reminder.at;
    let due = Date.parse(atIso);
    if (!Number.isFinite(due) || due >= startToday) continue;
    const anchorDay = new Date(due).getDate();
    let guard = 0;
    while (due <= nowMs && guard < 400) {
      const nextIso = nextRecurringAt({ ...note, reminder: { ...note.reminder, at: atIso } }, anchorDay);
      if (!nextIso) break;
      const nextDue = Date.parse(nextIso);
      if (!Number.isFinite(nextDue) || nextDue <= due) break;
      atIso = nextIso;
      due = nextDue;
      guard += 1;
    }
    if (atIso !== note.reminder.at) {
      notesService.update(note.id, { reminder: { ...note.reminder, at: atIso } });
      updated += 1;
    }
  }
  return updated;
}

function readSet(key: string): Record<string, number | boolean> {
  try {
    return JSON.parse(localStorageAdapter.get(key) ?? "{}") as Record<string, number | boolean>;
  } catch {
    return {};
  }
}
function writeSet(key: string, value: Record<string, number | boolean>) {
  try {
    localStorageAdapter.set(key, JSON.stringify(value));
  } catch {
    /* Notifications are best effort when local storage is full. */
  }
}

export function playAttentionChime(volumeOverride?: number) {
  if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) return;
  const prefs = getDesktopPrefs();
  if (volumeOverride === undefined && (!prefs.soundEnabled || focusMode.active())) return;
  emitTauriEvent("ember:play-chime", { volume: volumeOverride ?? prefs.soundVolume });
}

function stopChimeRepeats(noteId: string) {
  const existing = chimeRepeats.get(noteId);
  if (existing) {
    clearTimeout(existing.timer);
    chimeRepeats.delete(noteId);
  }
}

function startChimeRepeats(noteId: string, reminderAt: string) {
  stopChimeRepeats(noteId);
  const scheduleNext = (count: number) => {
    if (count >= 3) {
      chimeRepeats.delete(noteId);
      return;
    }
    const timer = setTimeout(() => {
      const current = notesService.get(noteId);
      if (
        !current?.reminder ||
        current.reminder.at !== reminderAt ||
        current.status === "completed" ||
        current.status === "archived"
      ) {
        chimeRepeats.delete(noteId);
        return;
      }
      playAttentionChime();
      scheduleNext(count + 1);
    }, 60_000);
    chimeRepeats.set(noteId, { count, timer });
  };
  scheduleNext(0);
}

export function extractMeetingJoinUrl(text: string): string | undefined {
  const match = text.match(/https:\/\/[^\s<>")]+/gi);
  if (!match) return undefined;
  return match.find((url) => {
    try {
      const host = new URL(url).hostname.toLowerCase();
      return (
        host === "zoom.us" ||
        host.endsWith(".zoom.us") ||
        host === "meet.google.com" ||
        host === "teams.microsoft.com" ||
        host === "teams.live.com"
      );
    } catch {
      return false;
    }
  });
}

async function emitDesktopNotch(title: string, items: string[], noteId?: string) {
  if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) return;
  if (!getDesktopPrefs().notchEnabled) return;
  const rawNote = noteId ? notesService.get(noteId) : undefined;
  const note = rawNote ? await hydrateNoteMedia(rawNote) : undefined;
  const joinUrl = note ? extractMeetingJoinUrl(`${note.title}\n${note.body}`) : undefined;
  emitTauriEvent("ember:show-notch", {
    title,
    items: items.slice(0, 4),
    noteId,
    joinUrl,
    photo: note?.photoDataUrl,
    audio: note?.audioDataUrl,
  });
}

let lastCatches = "";
function sendNotchCatches() {
  if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) return;
  void (async () => {
    const now = Date.now();
    const localDevice = getLocalDevice();
    const localPlace = getDevicePlace(localDevice.id);
    const activeReminders = notesService
      .list()
      .filter(
        (n) =>
          n.status !== "archived" &&
          n.status !== "completed" &&
          Boolean(n.reminder) &&
          shouldShowReminderOnDevice(n, localDevice, localPlace),
      );
    const dueToday = activeReminders
      .filter((n) => isDueTodayLocal(n.reminder!.at, now))
      .sort((a, b) => Date.parse(a.reminder!.at) - Date.parse(b.reminder!.at))
      .slice(0, 5);
    const nextUpcoming = activeReminders
      .filter((n) => Date.parse(n.reminder!.at) > now)
      .sort((a, b) => Date.parse(a.reminder!.at) - Date.parse(b.reminder!.at))[0];
    const due = await Promise.all(
      dueToday.map(async (raw) => {
        const n = await hydrateNoteMedia(raw);
        return {
          id: n.id,
          title: n.title || n.body || "Untitled catch",
          hasReminder: Boolean(n.reminder),
          photo: n.photoDataUrl,
          audio: n.audioDataUrl,
        };
      }),
    );
    const payload = {
      due,
      upcoming: nextUpcoming
        ? { id: nextUpcoming.id, title: nextUpcoming.title || nextUpcoming.body || "Upcoming reminder", at: nextUpcoming.reminder!.at }
        : null,
    };
    const json = JSON.stringify(payload);
    if (json === lastCatches) return;
    lastCatches = json;
    emitTauriEvent("ember:catches", payload);
  })();
}

export function pushNotchUpdate(expandTitle?: string, alert = false, noteId?: string) {
  if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) return;
  if (!getDesktopPrefs().notchEnabled) return;
  if (expandTitle) {
    void emitDesktopNotch(expandTitle, alert ? ["Your reminder is due."] : [], noteId);
  }
  sendNotchCatches();
}

function showRecentCatchesDigest() {
  if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) return;
  if (!getDesktopPrefs().notchEnabled) return;
  const now = Date.now();
  const today = localDayKey(now);
  if (localStorageAdapter.get(DIGEST_KEY) === today) return;
  const localDevice = getLocalDevice();
  const localPlace = getDevicePlace(localDevice.id);
  const dueToday = notesService
    .list()
    .filter(
      (n) =>
        n.status !== "archived" &&
        n.status !== "completed" &&
        Boolean(n.reminder) &&
        isDueTodayLocal(n.reminder!.at, now) &&
        shouldShowReminderOnDevice(n, localDevice, localPlace),
    )
    .slice(0, 5);
  if (!dueToday.length) return;
  localStorageAdapter.set(DIGEST_KEY, today);
  void emitDesktopNotch(
    `Ember · ${dueToday.length} reminder${dueToday.length > 1 ? "s" : ""} due today`,
    dueToday.slice(0, 4).map((n) => n.title || n.body || "Untitled catch"),
  );
}

async function notify(noteId: string, reminderAt: string, title: string, body: string) {
  if (focusMode.active()) {
    setTimeout(() => void notify(noteId, reminderAt, title, body), 60_000);
    return;
  }
  const sent = readSet(NOTIFIED_KEY);
  const notifiedKey = `${noteId}::${reminderAt}`;
  if (sent[notifiedKey] === true) return;

  if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
    void emitDesktopNotch(title || "Ember reminder", [body || "Your reminder is due."], noteId);
    playAttentionChime();
    startChimeRepeats(noteId, reminderAt);
    sent[notifiedKey] = true;
    writeSet(NOTIFIED_KEY, sent);
    if (!getDesktopPrefs().soundEnabled) {
      try {
        const notif = await import("@tauri-apps/plugin-notification");
        let granted = await notif.isPermissionGranted();
        if (!granted) granted = (await notif.requestPermission()) === "granted";
        if (granted) notif.sendNotification({ title, body });
      } catch {
        /* Native Windows toast is secondary to the desktop notch. */
      }
    }
    return;
  }

  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    const options = { body, tag: `ember-${noteId}`, icon: "/icon-192.png", data: { noteId } };
    const registration = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (registration?.showNotification) {
      await registration.showNotification(title, options);
    } else {
      const notification = new Notification(title, options);
      notification.onclick = () => {
        window.focus();
        window.location.assign(`/notes/${encodeURIComponent(noteId)}`);
      };
    }
    sent[notifiedKey] = true;
    writeSet(NOTIFIED_KEY, sent);
  } catch {
    /* Browser or OS notification settings can refuse display. */
  }
}

function matchesCurrentDevice(deviceId: string | undefined, localId: string): boolean {
  if (!deviceId || deviceId === "all" || deviceId === "phone") return true;
  return deviceId === localId;
}

export function shouldShowReminderOnDevice(
  note: Note,
  device: { id: string; kind: "phone" | "computer" },
  devicePlace: DevicePlace | null,
): boolean {
  if (!note.reminder) return false;
  if (device.kind === "phone") return true;
  if (!matchesCurrentDevice(note.reminder.deviceId, device.id)) return false;
  const place = note.reminder.place ?? "anywhere";
  if (place === "anywhere") return true;
  return devicePlace === place;
}

export function collectOverdueReminders(
  notes: Note[],
  nowMs: number,
  notified: Record<string, number | boolean>,
  device: { id: string; kind: "phone" | "computer" },
  devicePlace: DevicePlace | null,
): Note[] {
  const startToday = startOfLocalDayMs(nowMs);
  return notes
    .filter((note) => {
      if (!note.reminder || note.status === "completed" || note.status === "archived") return false;
      if (!shouldShowReminderOnDevice(note, device, devicePlace)) return false;
      const due = new Date(note.reminder.at).getTime();
      if (!Number.isFinite(due) || due < startToday || due > nowMs) return false;
      return notified[`${note.id}::${note.reminder.at}`] !== true;
    })
    .sort((a, b) => new Date(a.reminder!.at).getTime() - new Date(b.reminder!.at).getTime());
}

function schedule() {
  for (const timer of timers.values()) clearTimeout(timer);
  timers.clear();
  if (midnightTimer) clearTimeout(midnightTimer);

  const now = Date.now();
  advancePassedRecurringReminders(now);

  const notified = readSet(NOTIFIED_KEY);
  const localDevice = getLocalDevice();
  const localPlace = getDevicePlace(localDevice.id);
  const allNotes = notesService.list();
  const startToday = startOfLocalDayMs(now);

  const msToMidnight = Math.max(1_000, endOfLocalDayMs(now) - now + 50);
  midnightTimer = setTimeout(() => {
    sendNotchCatches();
    schedule();
  }, Math.min(msToMidnight, 2_147_000_000));

  for (const note of allNotes) {
    if (!note.reminder || note.status === "completed" || note.status === "archived") continue;
    if (!shouldShowReminderOnDevice(note, localDevice, localPlace)) continue;
    const due = new Date(note.reminder.at).getTime();
    if (!Number.isFinite(due)) continue;
    const key = `${note.id}::${note.reminder.at}`;
    if (due <= now) {
      // Only alert for reminders due today (local time); never burst old alerts from previous days.
      if (due >= startToday && notified[key] !== true) {
        void notify(note.id, note.reminder.at, note.title, note.body || "Your reminder is due.");
      }
      continue;
    }
    const preDelay = due - 5 * 60_000 - now;
    const preKey = `${key}::pre5`;
    if (preDelay <= 0 && notified[preKey] !== true) {
      notified[preKey] = true;
      writeSet(NOTIFIED_KEY, notified);
      void emitDesktopNotch(note.title || "Upcoming reminder", ["In 5 minutes"], note.id);
    } else if (preDelay > 0 && preDelay <= 2_147_000_000) {
      timers.set(
        `${note.id}:pre5`,
        setTimeout(() => {
          const cur = notesService.get(note.id);
          if (cur?.reminder && cur.status !== "completed" && cur.status !== "archived") {
            const sent = readSet(NOTIFIED_KEY);
            if (sent[preKey] !== true) {
              sent[preKey] = true;
              writeSet(NOTIFIED_KEY, sent);
              void emitDesktopNotch(cur.title || "Upcoming reminder", ["In 5 minutes"], cur.id);
            }
          }
        }, preDelay),
      );
    }
    const delay = Math.min(due - now, 2_147_000_000);
    timers.set(
      note.id,
      setTimeout(() => {
        const current = notesService.get(note.id);
        if (current?.reminder && current.status !== "completed" && current.status !== "archived") {
          void notify(note.id, current.reminder.at, current.title, current.body || "Your reminder is due.");
        }
        sendNotchCatches();
        schedule();
      }, delay),
    );
  }
}

function distanceMeters(aLat: number, aLon: number, bLat: number, bLon: number) {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLon = (bLon - aLon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function startLocationWatch() {
  if (watchId !== undefined || !hasFeature("location-reminders") || !navigator.geolocation) return;
  try {
    watchId = navigator.geolocation.watchPosition(
      ({ coords }) => {
        const states = readSet(LOCATION_STATE_KEY);
        for (const note of notesService.list()) {
          const location = note.reminder?.location;
          if (!location || note.status === "completed" || note.status === "archived") continue;
          const inside = distanceMeters(coords.latitude, coords.longitude, location.latitude, location.longitude) <= location.radiusMeters;
          const previous = states[note.id];
          if (typeof previous === "boolean" && previous !== inside && (inside ? location.trigger === "arrive" : location.trigger === "leave")) {
            void notify(note.id, note.reminder!.at, note.title, `${inside ? "You arrived at" : "You left"} ${location.label}.`);
          }
          states[note.id] = inside;
        }
        writeSet(LOCATION_STATE_KEY, states);
      },
      () => {
        watchId = undefined;
      },
      { enableHighAccuracy: false, maximumAge: 30_000, timeout: 20_000 },
    );
  } catch {
    watchId = undefined;
  }
}

export async function requestNotificationPermission() {
  if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
    try {
      const notif = await import("@tauri-apps/plugin-notification");
      const granted = (await notif.requestPermission()) === "granted";
      schedule();
      return granted ? "granted" : "denied";
    } catch {
      /* Fall through to standard Notification API */
    }
  }
  if (typeof Notification === "undefined") return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission === "granted") void ensurePushSubscription();
  schedule();
  return permission;
}

export async function requestLocationPermission() {
  if (!navigator.geolocation) return false;
  return new Promise<boolean>((resolve) =>
    navigator.geolocation.getCurrentPosition(
      () => {
        startLocationWatch();
        resolve(true);
      },
      () => resolve(false),
      { timeout: 15_000 },
    ),
  );
}

export function startReminderRuntime() {
  if (started || typeof window === "undefined") return () => {};
  started = true;
  schedule();
  startLocationWatch();
  let stopTauriAction: (() => void) | undefined;
  let stopTauriToggle: (() => void) | undefined;
  let onKeyShortcut: ((e: KeyboardEvent) => void) | undefined;
  if ("__TAURI_INTERNALS__" in window) {
    const prefs = getDesktopPrefs();
    emitTauriEvent("ember:set-notch-enabled", { enabled: prefs.notchEnabled });
    emitTauriEvent("ember:set-autostart", { enabled: prefs.autostartEnabled });
    sendNotchCatches();
    setTimeout(showRecentCatchesDigest, 3500);
    onKeyShortcut = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        updateDesktopPrefs({ notchEnabled: !getDesktopPrefs().notchEnabled });
      }
    };
    window.addEventListener("keydown", onKeyShortcut);
    void import("@tauri-apps/api/event").then(({ listen }) =>
      listen<{ kind?: string; id?: string; text?: string }>("ember:notch-action", (event) => {
        const detail = event.payload;
        if (!detail) return;
        if (detail.kind === "done" && detail.id) notesService.complete(detail.id);
        else if (detail.kind === "snooze" && detail.id) notesService.snooze(detail.id, 10);
        else if (detail.kind === "create" && detail.text?.trim()) {
          const text = detail.text.trim();
          notesService.create({ title: text.split("\n")[0]?.slice(0, 80) || text, body: text, type: guessType(text) });
        }
      }).then((unlisten) => {
        stopTauriAction = unlisten;
      }),
    ).catch(() => {});
    void import("@tauri-apps/api/event").then(({ listen }) =>
      listen<{ enabled?: boolean }>("ember:notch-toggled", (event) => {
        if (typeof event.payload?.enabled === "boolean" && event.payload.enabled !== getDesktopPrefs().notchEnabled) {
          updateDesktopPrefs({ notchEnabled: event.payload.enabled });
        }
      }).then((unlisten) => {
        stopTauriToggle = unlisten;
      }),
    ).catch(() => {});
  }
  unsubscribe = notesService.subscribe(() => {
    schedule();
    sendNotchCatches();
  });
  const onOnline = () => {
    void syncQueue.flush().catch(() => {});
  };
  window.addEventListener("online", onOnline);
  const syncInterval = setInterval(() => {
    schedule();
    onOnline();
  }, 15_000);
  return () => {
    started = false;
    if (onKeyShortcut) window.removeEventListener("keydown", onKeyShortcut);
    stopTauriAction?.();
    stopTauriToggle?.();
    unsubscribe?.();
    unsubscribe = undefined;
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
    if (midnightTimer) clearTimeout(midnightTimer);
    midnightTimer = undefined;
    for (const rep of chimeRepeats.values()) clearTimeout(rep.timer);
    chimeRepeats.clear();
    if (watchId !== undefined) navigator.geolocation?.clearWatch(watchId);
    watchId = undefined;
    window.removeEventListener("online", onOnline);
    clearInterval(syncInterval);
  };
}

export function currentPlanForReminderRuntime() {
  return getCurrentPlan();
}
