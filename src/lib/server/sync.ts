import type { Note } from "../notes-store";
import { ensureSchema, jsonResponse, verifyBearerUser, type ServerEnv } from "./db";

export interface SyncRejectedItem {
  id: string;
  reason: "invalid" | "too_large" | "conflict";
  serverNote?: Note;
  deleted?: boolean;
}

export async function handleSync(request: Request, env: ServerEnv): Promise<Response> {
  if (request.method !== "GET" && request.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
  const auth = await verifyBearerUser(request, env);
  if ("error" in auth) return auth.error;
  const db = env.EMBER_DB!;
  await ensureSchema(db);
  const userId = auth.userId;

  if (request.method === "GET") {
    const url = new URL(request.url);
    const sinceParam = url.searchParams.get("since");
    const sinceRev = sinceParam !== null ? Number.parseInt(sinceParam, 10) : NaN;
    const revRow = await db.prepare("SELECT rev FROM ember_user_revs WHERE user_id = ?").bind(userId).first<{ rev: number }>();
    const currentMaxRev = revRow?.rev ?? 0;

    if (sinceParam !== null && Number.isFinite(sinceRev) && sinceRev >= 0) {
      const rows = await db
        .prepare("SELECT note_id, note_json, deleted, updated_at, rev FROM ember_notes WHERE user_id = ? AND rev > ? ORDER BY rev ASC LIMIT 500")
        .bind(userId, sinceRev)
        .all<{ note_id: string; note_json: string; deleted: number; updated_at: string; rev: number }>();
      const changes: Note[] = [];
      const deletedIds: string[] = [];
      let maxSeen = sinceRev;
      for (const row of rows.results) {
        if (row.rev > maxSeen) maxSeen = row.rev;
        if (row.deleted) {
          deletedIds.push(row.note_id);
        } else {
          const parsed = JSON.parse(row.note_json) as Note;
          changes.push({ ...parsed, updatedAt: parsed.updatedAt ?? row.updated_at, rev: row.rev });
        }
      }
      return jsonResponse({ changes, deletedIds, cursor: String(rows.results.length === 500 ? maxSeen : Math.max(maxSeen, currentMaxRev)) });
    }

    const rows = await db
      .prepare("SELECT note_id, note_json, deleted, updated_at, rev FROM ember_notes WHERE user_id = ? ORDER BY rev ASC LIMIT 1000")
      .bind(userId)
      .all<{ note_id: string; note_json: string; deleted: number; updated_at: string; rev: number }>();
    const changes: Note[] = [];
    const deletedIds: string[] = [];
    let maxSeen = rows.results.length === 1000 ? 0 : currentMaxRev;
    for (const row of rows.results) {
      if (row.rev > maxSeen) maxSeen = row.rev;
      if (row.deleted) {
        deletedIds.push(row.note_id);
      } else {
        const parsed = JSON.parse(row.note_json) as Note;
        changes.push({ ...parsed, updatedAt: parsed.updatedAt ?? row.updated_at, rev: row.rev });
      }
    }
    return jsonResponse({ changes, deletedIds, cursor: String(maxSeen) });
  }

  let body: { changes?: Array<{ id?: string; kind?: string; note?: Note; changedAt?: string; baseRev?: number }> };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: "Invalid request" }, 400);
  }
  const changes = body.changes;
  if (!Array.isArray(changes) || changes.length > 100) return jsonResponse({ error: "Invalid changes" }, 400);

  const revRow = await db.prepare("SELECT rev FROM ember_user_revs WHERE user_id = ?").bind(userId).first<{ rev: number }>();
  const maxNoteRow = await db.prepare("SELECT COALESCE(MAX(rev), 0) AS m FROM ember_notes WHERE user_id = ?").bind(userId).first<{ m: number }>();
  let nextRev = Math.max(revRow?.rev ?? 0, maxNoteRow?.m ?? 0);

  const existingRows = await db
    .prepare("SELECT note_id, note_json, updated_at, deleted, rev FROM ember_notes WHERE user_id = ?")
    .bind(userId)
    .all<{ note_id: string; note_json: string; updated_at: string; deleted: number; rev: number }>();
  const existingMap = new Map(existingRows.results.map((r) => [r.note_id, r]));

  const acceptedIds: string[] = [];
  const rejected: SyncRejectedItem[] = [];
  const revisions: Record<string, number> = {};
  const statements: ReturnType<typeof db.prepare>[] = [];

  for (const change of changes) {
    if (!change.id || (change.kind !== "upsert" && change.kind !== "delete")) {
      rejected.push({ id: change.id ?? "unknown", reason: "invalid" });
      continue;
    }
    const stamp = change.changedAt ?? new Date().toISOString();
    const existing = existingMap.get(change.id);

    if (existing && change.baseRev !== undefined && existing.rev > change.baseRev && existing.updated_at > stamp) {
      rejected.push({
        id: change.id,
        reason: "conflict",
        ...(existing.deleted
          ? { deleted: true }
          : { serverNote: { ...(JSON.parse(existing.note_json) as Note), rev: existing.rev } }),
      });
      continue;
    }

    if (change.kind === "delete") {
      nextRev += 1;
      statements.push(
        db
          .prepare("INSERT INTO ember_notes (user_id,note_id,note_json,updated_at,deleted,rev) VALUES (?,?, '{}',?,1,?) ON CONFLICT(user_id,note_id) DO UPDATE SET updated_at=excluded.updated_at,deleted=1,rev=excluded.rev")
          .bind(userId, change.id, stamp, nextRev),
      );
      acceptedIds.push(change.id);
      revisions[change.id] = nextRev;
      continue;
    }

    if (!change.note || change.note.id !== change.id) {
      rejected.push({ id: change.id, reason: "invalid" });
      continue;
    }

    nextRev += 1;
    const noteWithStamp: Note = { ...change.note, updatedAt: change.note.updatedAt ?? stamp, rev: nextRev };
    const encoded = JSON.stringify(noteWithStamp);
    if (new TextEncoder().encode(encoded).length > 1_900_000) {
      nextRev -= 1;
      rejected.push({ id: change.id, reason: "too_large" });
      continue;
    }

    statements.push(
      db
        .prepare("INSERT INTO ember_notes (user_id,note_id,note_json,updated_at,deleted,rev) VALUES (?,?,?,?,0,?) ON CONFLICT(user_id,note_id) DO UPDATE SET note_json=excluded.note_json,updated_at=excluded.updated_at,deleted=0,rev=excluded.rev")
        .bind(userId, change.id, encoded, stamp, nextRev),
    );
    acceptedIds.push(change.id);
    revisions[change.id] = nextRev;
  }

  if (statements.length) {
    statements.push(
      db
        .prepare("INSERT INTO ember_user_revs (user_id, rev) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET rev = MAX(rev, excluded.rev)")
        .bind(userId, nextRev),
    );
    await db.batch(statements);

    if (env.SYNC_HUB) {
      try {
        const stub = env.SYNC_HUB.get(env.SYNC_HUB.idFromName(userId));
        await stub.fetch("https://sync-hub/notify", {
          method: "POST",
          body: JSON.stringify({ type: "sync", rev: nextRev }),
        });
      } catch (err) {
        console.warn("Sync hub broadcast failed", err);
      }
    }
  }

  return jsonResponse({
    synced: acceptedIds.length,
    acceptedIds,
    rejected,
    revisions,
    cursor: String(nextRev),
  });
}
