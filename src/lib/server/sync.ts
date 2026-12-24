import type { Note } from "../notes-store";
import { ensureSchema, jsonResponse, verifyBearerUser, type ServerEnv } from "./db";

export async function handleSync(request: Request, env: ServerEnv): Promise<Response> {
  if (request.method !== "GET" && request.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
  const auth = await verifyBearerUser(request, env);
  if ("error" in auth) return auth.error;
  const db = env.EMBER_DB!;
  await ensureSchema(db);
  const userId = auth.userId;

  if (request.method === "GET") {
    const url = new URL(request.url);
    const since = url.searchParams.get("since");
    const now = new Date().toISOString();

    if (since) {
      const rows = await db
        .prepare("SELECT note_id, note_json, deleted, updated_at FROM ember_notes WHERE user_id = ? AND updated_at > ? ORDER BY updated_at ASC LIMIT 500")
        .bind(userId, since)
        .all<{ note_id: string; note_json: string; deleted: number; updated_at: string }>();
      const changes: Note[] = [];
      const deletedIds: string[] = [];
      for (const row of rows.results) {
        if (row.deleted) deletedIds.push(row.note_id);
        else {
          const parsed = JSON.parse(row.note_json) as Note;
          changes.push({ ...parsed, updatedAt: parsed.updatedAt ?? row.updated_at });
        }
      }
      return jsonResponse({ changes, deletedIds, cursor: rows.results.at(-1)?.updated_at ?? since ?? now });
    }

    const rows = await db
      .prepare("SELECT note_json, updated_at FROM ember_notes WHERE user_id = ? AND deleted = 0 ORDER BY updated_at DESC LIMIT 500")
      .bind(userId)
      .all<{ note_json: string; updated_at: string }>();
    const changes = rows.results.map((row) => {
      const parsed = JSON.parse(row.note_json) as Note;
      return { ...parsed, updatedAt: parsed.updatedAt ?? row.updated_at };
    });
    const latest = rows.results[0]?.updated_at ?? now;
    return jsonResponse({ changes, deletedIds: [], cursor: latest });
  }

  let body: { changes?: Array<{ id?: string; kind?: string; note?: Note; changedAt?: string }> };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: "Invalid request" }, 400);
  }
  const changes = body.changes;
  if (!Array.isArray(changes) || changes.length > 100) return jsonResponse({ error: "Invalid changes" }, 400);
  const statements = changes.flatMap((change) => {
    if (!change.id || (change.kind !== "upsert" && change.kind !== "delete")) return [];
    const stamp = change.changedAt ?? new Date().toISOString();
    if (change.kind === "delete") {
      return [
        db
          .prepare("INSERT INTO ember_notes (user_id,note_id,note_json,updated_at,deleted) VALUES (?,?, '{}',?,1) ON CONFLICT(user_id,note_id) DO UPDATE SET updated_at=excluded.updated_at,deleted=1")
          .bind(userId, change.id, stamp),
      ];
    }
    if (!change.note || change.note.id !== change.id) return [];
    const noteWithStamp: Note = { ...change.note, updatedAt: change.note.updatedAt ?? stamp };
    const encoded = JSON.stringify(noteWithStamp);
    if (encoded.length > 300_000) return [];
    return [
      db
        .prepare("INSERT INTO ember_notes (user_id,note_id,note_json,updated_at,deleted) VALUES (?,?,?,?,0) ON CONFLICT(user_id,note_id) DO UPDATE SET note_json=excluded.note_json,updated_at=excluded.updated_at,deleted=0")
        .bind(userId, change.id, encoded, stamp),
    ];
  });
  if (statements.length) await db.batch(statements);
  return jsonResponse({ synced: statements.length, cursor: new Date().toISOString() });
}
