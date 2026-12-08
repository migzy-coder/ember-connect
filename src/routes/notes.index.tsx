import { createFileRoute, Link } from "@tanstack/react-router";
import { Search, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { AppMenu } from "@/components/ember/Menu";
import { NoteRow } from "@/components/ember/NoteRow";
import { Pressable } from "@/components/ember/Pressable";
import { LargeTitle, Screen } from "@/components/ember/Screen";
import { Segmented } from "@/components/ember/Segmented";
import { pageHead } from "@/components/ember/meta";
import { listItem } from "@/lib/motion";
import { useNotes, type NoteType } from "@/lib/notes-store";

type Filter = "all" | NoteType;
export const Route = createFileRoute("/notes/")({
  validateSearch: (s: Record<string, unknown>): { type?: Filter; q?: string } => {
    const t = s["type"]; const q = s["q"];
    return { ...(t === "all" || t === "bug" || t === "other" || t === "idea" ? { type: t } : {}), ...(typeof q === "string" && q ? { q } : {}) };
  },
  head: () => pageHead("Your notes", "All your ideas, bugs and thoughts, ready to revisit."),
  component: Notes,
});
function Notes() {
  const { type = "all", q = "" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const notes = useNotes();
  const shown = notes.filter((n) => (type === "all" || n.type === type) && `${n.title} ${n.body}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Screen tabs>
      <LargeTitle title="Notes" subtitle={`${notes.length} thoughts, safely kept`} trailing={<AppMenu />} />
      <label className="flex h-11 items-center gap-2 rounded-xl bg-muted px-3 text-muted-foreground focus-within:ring-1 focus-within:ring-ring">
        <Search className="size-4 shrink-0" /><input aria-label="Search notes" value={q} onChange={(e) => void navigate({ to: ".", search: (prev) => ({ ...prev, q: e.target.value }), replace: true })} placeholder="Search your thoughts" className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground" />
        {q && <Pressable aria-label="Clear search" onClick={() => void navigate({ to: ".", search: (prev) => ({ ...prev, q: "" }), replace: true })}><X className="size-4" /></Pressable>}
      </label>
      <Segmented<Filter> label="Note types" value={type} options={[{ id: "all", label: "All" }, { id: "idea", label: "Ideas" }, { id: "bug", label: "Bugs" }, { id: "other", label: "Other" }]} onChange={(t) => void navigate({ to: ".", search: (prev) => ({ ...prev, type: t }) })} className="mt-3" />
      <div className="mt-6 divide-y divide-border">
        <AnimatePresence initial={false}>{shown.map((n, i) => <motion.div layout key={n.id} {...listItem(i)} exit={{ opacity: 0, height: 0 }}><NoteRow note={n} /></motion.div>)}</AnimatePresence>
      </div>
      {!shown.length && <div className="my-20 text-center"><p className="text-lg font-medium">{q ? "No matching thoughts" : "A fresh page"}</p><p className="mt-2 text-sm text-muted-foreground">{q ? "Try a different word." : "There’s room for your next idea."}</p><Link to="/capture" className="mt-5 inline-block text-sm underline underline-offset-4">Write a thought</Link></div>}
    </Screen>
  );
}
