import type { Note } from "../notes-store";
import { ensureSchema, type ServerEnv } from "./db";
import { sendWebPush } from "./web-push";

export async function runDueReminderPush(env: ServerEnv): Promise<void> {
  if (!env.EMBER_DB || !env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return;
  const db = env.EMBER_DB;
  await ensureSchema(db);

  const now = Date.now();
  const windowStart = now - 24 * 60 * 60 * 1000;
  const rows = await db
    .prepare("SELECT user_id, note_id, note_json FROM ember_notes WHERE deleted = 0 AND note_json LIKE '%\"reminder\":%' LIMIT 1000")
    .all<{ user_id: string; note_id: string; note_json: string }>();

  const vapid = {
    publicKey: env.VAPID_PUBLIC_KEY,
    privateKey: env.VAPID_PRIVATE_KEY,
    subject: env.VAPID_SUBJECT || "mailto:contact@miguelyango.com",
  };

  for (const row of rows.results) {
    let note: Note;
    try {
      note = JSON.parse(row.note_json) as Note;
    } catch {
      continue;
    }
    if (!note.reminder || note.status === "completed" || note.status === "archived") continue;
    const due = Date.parse(note.reminder.at);
    if (!Number.isFinite(due) || due > now || due < windowStart) continue;

    const claim = await db
      .prepare("INSERT OR IGNORE INTO ember_sent_notifications (user_id, note_id, reminder_at, sent_at) VALUES (?, ?, ?, ?)")
      .bind(row.user_id, row.note_id, note.reminder.at, new Date(now).toISOString())
      .run();
    if (!claim.meta.changes) continue;

    const targetDevice = note.reminder.deviceId;
    const subsQuery =
      targetDevice && targetDevice !== "all" && targetDevice !== "phone"
        ? db
            .prepare("SELECT endpoint, p256dh, auth FROM ember_push_subscriptions WHERE user_id = ? AND device_id = ?")
            .bind(row.user_id, targetDevice)
        : db
            .prepare("SELECT endpoint, p256dh, auth FROM ember_push_subscriptions WHERE user_id = ?")
            .bind(row.user_id);

    let subs = await subsQuery.all<{ endpoint: string; p256dh: string; auth: string }>();
    if (!subs.results.length && targetDevice && targetDevice !== "all") {
      subs = await db
        .prepare("SELECT endpoint, p256dh, auth FROM ember_push_subscriptions WHERE user_id = ?")
        .bind(row.user_id)
        .all<{ endpoint: string; p256dh: string; auth: string }>();
    }

    for (const sub of subs.results) {
      try {
        const result = await sendWebPush(
          sub,
          {
            noteId: note.id,
            title: note.title || "Ember reminder",
            body: note.body || "Your reminder is due.",
            tag: `ember-${note.id}`,
          },
          vapid,
        );
        if (result.gone) {
          await db
            .prepare("DELETE FROM ember_push_subscriptions WHERE user_id = ? AND endpoint = ?")
            .bind(row.user_id, sub.endpoint)
            .run();
        }
      } catch (err) {
        console.warn("Web push delivery failed", err);
      }
    }
  }
}
