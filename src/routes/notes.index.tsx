import { createFileRoute, Link } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useState } from "react";
import { BackHeader, Screen } from "@/components/ember/Screen";
import { typeLabel, typeText } from "@/components/ember/NoteBadges";
import { pageHead } from "@/components/ember/meta";
import { formatWhen, useNotes, type NoteType } from "@/lib/notes-store";
import { cn } from "@/lib/utils";

const types: NoteType[] = ["idea", "bug", "other"];

export const Route = createFileRoute("/notes/")({
  validateSearch: (s: Record<string, unknown>): { type?: NoteType } => {
    const t = s["type"];
    return t === "bug" || t === "other" || t === "idea" ? { type: t } : {};
  },
  head: () => pageHead("My Notes", "Your ideas, bugs and thoughts in one place."),
  component: Notes,
});

function Notes() {
  const type = Route.useSearch().type ?? "idea";
  const notes = useNotes();
  const [q, setQ] = useState("");
  const shown = notes.filter(
    (n) => n.type === type && (q === "" || `${n.title} ${n.body}`.toLowerCase().includes(q.toLowerCase())),
  );
  const cols = [shown.filter((_, i) => i % 2 === 0), shown.filter((_, i) => i % 2 === 1)];

  return (
    <Screen className="px-8">
      <BackHeader title="My Notes" />
      <label className="flex h-10 items-center gap-3 rounded-md bg-sage px-4 text-cream-foreground">
        <Search className="size-5 opacity-70" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search Notes"
          className="w-full bg-transparent outline-hidden placeholder:text-cream-foreground/60"
        />
      </label>
      <div className="mt-3 flex rounded-md bg-sage p-1">
        {types.map((t) => (
          <Link
            key={t}
            to="/notes"
            search={{ type: t }}
            className={cn(
              "flex-1 rounded-full py-1.5 text-center text-sm font-medium",
              type === t ? "bg-background text-foreground" : "text-cream-foreground",
            )}
          >
            {typeLabel[t]}
          </Link>
        ))}
      </div>
      {shown.length === 0 ? (
        <div className="mt-20 text-center text-muted-foreground">
          <p>Nothing here yet.</p>
          <Link to="/capture" className="mt-3 inline-block text-cream underline">Capture one now</Link>
        </div>
      ) : (
        <div className="-mx-1 mt-12 grid grid-cols-2 gap-3.5">
          {cols.map((col, ci) => (
            <div key={ci} className="flex flex-col gap-3.5">
              {col.map((n) => (
                <Link key={n.id} to="/notes/$id" params={{ id: n.id }} className="rounded-md bg-cream p-3.5 text-cream-foreground">
                  <p className={cn("text-sm font-semibold uppercase", typeText[n.type])}>{typeLabel[n.type]}</p>
                  <p className="text-sm font-bold leading-snug">{n.title}</p>
                  {n.body !== n.title && <p className="mt-1 text-xs leading-snug">{n.body}</p>}
                  <p className="mt-3 text-xs">{formatWhen(n.createdAt)}</p>
                </Link>
              ))}
            </div>
          ))}
        </div>
      )}
    </Screen>
  );
}
