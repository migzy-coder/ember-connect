import { beforeEach, describe, expect, it } from "vitest";
import { notesService, purgeExpiredReadNotes, READ_INACTIVITY_MS, setNotesAccountScope } from "@/lib/notes-store";

describe("Read catches and 3-day inactivity purge", () => {
  beforeEach(() => {
    localStorage.clear();
    setNotesAccountScope("test-read-user");
    for (const n of notesService.list()) notesService.remove(n.id);
  });

  it("marks catches as read and permanently deletes after 3 days of inactivity only when autoDeleteAfterRead is enabled", () => {
    const autoDel = notesService.create({ title: "Temp catch", body: "Delete after 3d", type: "idea", autoDeleteAfterRead: true });
    const keepForever = notesService.create({ title: "Keep catch", body: "Never auto-delete", type: "idea", autoDeleteAfterRead: false });
    const unread = notesService.create({ title: "Unread catch", body: "Not opened yet", type: "idea", autoDeleteAfterRead: true });

    notesService.markRead(autoDel.id);
    notesService.markRead(keepForever.id);

    const readAtMs = Date.parse(notesService.get(autoDel.id)!.readAt!);

    // 2 days later: nothing purged yet.
    expect(purgeExpiredReadNotes(readAtMs + 2 * 24 * 60 * 60 * 1000)).toBe(0);
    expect(notesService.get(autoDel.id)).toBeDefined();

    // 3 days + 1 minute later: autoDel is permanently deleted; keepForever and unread remain.
    expect(purgeExpiredReadNotes(readAtMs + READ_INACTIVITY_MS + 60_000)).toBe(1);
    expect(notesService.get(autoDel.id)).toBeUndefined();
    expect(notesService.get(keepForever.id)).toBeDefined();
    expect(notesService.get(unread.id)).toBeDefined();
  });
});
