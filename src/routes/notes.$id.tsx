import { createFileRoute, Link } from "@tanstack/react-router";
import { Bell, Sparkles } from "lucide-react";
import { BackHeader, Screen } from "@/components/ember/Screen";
import { typeLabel, typeText } from "@/components/ember/NoteBadges";
import { pageHead } from "@/components/ember/meta";
import { formatWhen, notesService, useNotes, type Note, type NoteStatus, type NoteType } from "@/lib/notes-store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/notes/$id")({
  head: () => pageHead("Note", "Pick up right where you left off."),
  component: NoteDetail,
});

const types: NoteType[] = ["idea", "bug", "other"];
const statuses: NoteStatus[] = ["active", "pending", "completed", "archived"];

function NoteDetail() {
  const { id } = Route.useParams();
  const note = useNotes().find((n) => n.id === id);

  if (!note) {
    return (
      <Screen>
        <BackHeader title="Note" to="/notes" />
        <p className="text-muted-foreground">This note isn't here anymore.</p>
        <Link to="/notes" className="mt-4 text-cream underline">Back to My Notes</Link>
      </Screen>
    );
  }

  return (
    <Screen>
      <BackHeader title="Note" to="/notes" />
      <article className="rounded-md bg-cream p-5 text-cream-foreground">
        <p className={cn("text-sm font-semibold uppercase", typeText[note.type])}>{typeLabel[note.type]}</p>
        <h2 className="text-xl font-bold leading-snug">{note.title}</h2>
        <p className="mt-2 whitespace-pre-wrap leading-relaxed">{note.body}</p>
        {note.audioDataUrl && <audio controls src={note.audioDataUrl} className="mt-3 w-full" />}
        <p className="mt-4 text-xs">{formatWhen(note.createdAt)}</p>
      </article>

      {note.reminder && (
        <div className="mt-4 flex items-center gap-3 rounded-2xl bg-card p-4 text-sm text-foreground">
          <Bell className="size-5 text-cream" />
          Reminder on your {note.reminder.device} at{" "}
          {new Date(note.reminder.at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
        </div>
      )}

      <p className="mt-6 mb-2 text-sm text-muted-foreground">Category</p>
      <div className="flex rounded-xl bg-sage p-1">
        {types.map((t) => (
          <button
            key={t}
            onClick={() => notesService.update(note.id, { type: t })}
            className={cn("flex-1 rounded-lg py-2 text-sm font-semibold", note.type === t ? "bg-background text-foreground" : "text-cream-foreground")}
          >
            {typeLabel[t]}
          </button>
        ))}
      </div>

      <p className="mt-5 mb-2 text-sm text-muted-foreground">Status</p>
      <div className="flex flex-wrap gap-2">
        {statuses.map((s) => (
          <button
            key={s}
            onClick={() => notesService.update(note.id, { status: s })}
            className={cn(
              "rounded-md border px-3 py-1.5 text-sm capitalize",
              note.status === s ? "border-cream bg-cream font-semibold text-cream-foreground" : "border-muted-foreground/60 text-muted-foreground",
            )}
          >
            {s}
          </button>
        ))}
      </div>

      <AiHelp note={note} />
    </Screen>
  );
}

function AiHelp({ note }: { note: Note }) {
  const content =
    note.type === "bug"
      ? { heading: "Let's figure this out", items: ["When did it start happening — after a recent change?", "Can you reproduce it every time, or only sometimes?", "Check the error message and the last code you touched around it."] }
      : note.type === "idea"
        ? { heading: "Let's grow this idea", items: ["Who would this help most?", "What's the smallest version you could try this week?", "What would make it a clear win?"] }
        : { heading: "A few questions", items: ["Is this something to do, or something to remember?", "When do you want to come back to it?"] };
  return (
    <section className="mt-8 mb-6 rounded-2xl bg-card p-5">
      <div className="flex items-center gap-2 text-cream">
        <Sparkles className="size-5" />
        <h3 className="font-semibold">{content.heading}</h3>
      </div>
      <ul className="mt-3 space-y-2 text-sm text-foreground/90">
        {content.items.map((i) => (
          <li key={i} className="rounded-lg bg-secondary px-3 py-2">{i}</li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">AI help will answer these with you once it's connected.</p>
    </section>
  );
}
