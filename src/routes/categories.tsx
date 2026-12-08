import { createFileRoute } from "@tanstack/react-router";
import { Check, ChevronDown } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { AppMenu } from "@/components/ember/Menu";
import { NoteRow } from "@/components/ember/NoteRow";
import { Pressable } from "@/components/ember/Pressable";
import { LargeTitle, Screen } from "@/components/ember/Screen";
import { Sheet } from "@/components/ember/Sheet";
import { pageHead } from "@/components/ember/meta";
import { listItem } from "@/lib/motion";
import { useNotes, type NoteStatus } from "@/lib/notes-store";
import { useState } from "react";

type Filter = "all" | NoteStatus;
const filters: { id: Filter; label: string }[] = [{ id: "all", label: "Everything" }, { id: "active", label: "In progress" }, { id: "pending", label: "For later" }, { id: "completed", label: "Completed" }, { id: "archived", label: "Archived" }];
export const Route = createFileRoute("/categories")({
  validateSearch: (s: Record<string, unknown>): { status?: Filter } => { const f = filters.find((v) => v.id === s["status"]); return f ? { status: f.id } : {}; },
  head: () => pageHead("Your lists", "Move thoughts from for-later to in-progress and done."),
  component: Categories,
});
function Categories() {
  const status = Route.useSearch().status ?? "all";
  const navigate = Route.useNavigate();
  const all = useNotes();
  const notes = all.filter((n) => status === "all" || n.status === status);
  const [open, setOpen] = useState(false);
  return <Screen tabs>
    <LargeTitle title="Lists" subtitle="A little order for your thoughts" trailing={<AppMenu />} />
    <Pressable onClick={() => setOpen(true)} aria-label="Choose list" className="flex items-center gap-2 self-start py-3 text-sm font-medium">{filters.find((f) => f.id === status)?.label}<ChevronDown className="size-4 text-muted-foreground" /><span className="ml-1 text-muted-foreground">{notes.length}</span></Pressable>
    <div className="mt-2 divide-y divide-border"><AnimatePresence initial={false}>{notes.map((n, i) => <motion.div layout key={n.id} {...listItem(i)} exit={{ opacity: 0, height: 0 }}><NoteRow note={n} /></motion.div>)}</AnimatePresence></div>
    {!notes.length && <p className="mt-20 text-center text-muted-foreground">No thoughts in this list yet.</p>}
    <Sheet open={open} onClose={() => setOpen(false)} title="Your lists"><div className="pb-2">{filters.map((f) => <Pressable key={f.id} onClick={() => { void navigate({ to: ".", search: { status: f.id } }); setOpen(false); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3.5 text-left"><span className="flex-1">{f.label}</span><span className="text-sm text-muted-foreground">{all.filter((n) => f.id === "all" || n.status === f.id).length}</span>{f.id === status ? <Check className="size-4 text-sage" /> : <span className="size-4" />}</Pressable>)}</div></Sheet>
  </Screen>;
}
