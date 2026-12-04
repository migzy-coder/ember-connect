import { createFileRoute, Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { BackHeader, Screen } from "@/components/ember/Screen";
import { StatusBadge, typeLabel } from "@/components/ember/NoteBadges";
import { pageHead } from "@/components/ember/meta";
import { formatWhen, useNotes, type NoteStatus } from "@/lib/notes-store";
import { cn } from "@/lib/utils";

type Filter = "all" | NoteStatus;
const filters: { id: Filter; label: string }[] = [
  { id: "all", label: "All Notes" },
  { id: "active", label: "Active" },
  { id: "completed", label: "Completed" },
  { id: "archived", label: "Archived" },
  { id: "pending", label: "Pending" },
];

export const Route = createFileRoute("/categories")({
  validateSearch: (s: Record<string, unknown>): { status?: Filter } => {
    const v = s["status"];
    return filters.some((f) => f.id === v) ? { status: v as Filter } : {};
  },
  head: () => pageHead("My Categories", "Track what's active, pending, completed or archived."),
  component: Categories,
});

function Categories() {
  const status = Route.useSearch().status ?? "all";
  const notes = useNotes().filter((n) => status === "all" || n.status === status);
  return (
    <Screen>
      <BackHeader title="My Categories" />
      <div className="-mx-6 flex gap-2 overflow-x-auto px-2 pb-2 [scrollbar-width:none]">
        {filters.map((f) => (
          <Link
            key={f.id}
            to="/categories"
            search={{ status: f.id }}
            className={cn(
              "flex shrink-0 items-center gap-2 rounded-md border px-4 py-1.5 text-base",
              status === f.id ? "border-cream bg-cream font-semibold text-cream-foreground" : "border-muted-foreground/60 text-muted-foreground/70",
            )}
          >
            {status === f.id && <Check className="size-4" />}
            {f.label}
          </Link>
        ))}
      </div>
      <div className="mt-8 flex flex-col gap-2">
        {notes.length === 0 && <p className="mt-10 text-center text-muted-foreground">No notes here.</p>}
        {notes.map((n) => (
          <Link key={n.id} to="/notes/$id" params={{ id: n.id }} className="rounded-md bg-surface px-3.5 py-3 text-foreground">
            <StatusBadge status={n.status} />
            <p className="mt-0.5 font-semibold">{n.title}</p>
            <p className="mt-1 text-xs font-medium">
              <span className="font-bold uppercase">{typeLabel[n.type]}</span> · {formatWhen(n.createdAt)}
            </p>
          </Link>
        ))}
      </div>
    </Screen>
  );
}
