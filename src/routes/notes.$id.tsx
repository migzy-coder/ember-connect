import { EmberThinking } from "@/components/ember/EmberThinking";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Archive, Bell, Check, Ellipsis, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { BackHeader, Screen } from "@/components/ember/Screen";
import { Pressable } from "@/components/ember/Pressable";
import { Segmented } from "@/components/ember/Segmented";
import { Sheet } from "@/components/ember/Sheet";
import { DevicePicker } from "@/components/ember/DevicePicker";
import { ReminderPicker } from "@/components/ember/ReminderPicker";
import { TypeDot } from "@/components/ember/TypeDot";
import { typeLabel } from "@/components/ember/NoteBadges";
import { pageHead } from "@/components/ember/meta";
import { formatWhen, notesService, useNotes, type NoteStatus, type NoteType } from "@/lib/notes-store";

export const Route = createFileRoute("/notes/$id")({
  head: () => pageHead("Your thought", "Read, refine and revisit a thought you kept in Ember."),
  component: NoteDetail,
});
const types: NoteType[] = ["idea", "bug", "other"];
const statuses: { id: NoteStatus; label: string }[] = [{ id: "active", label: "In progress" }, { id: "pending", label: "For later" }, { id: "completed", label: "Completed" }, { id: "archived", label: "Archived" }];
function NoteDetail() {
  const { id } = Route.useParams();
  const note = useNotes().find((n) => n.id === id);
  const [sheet, setSheet] = useState<"options" | "ai" | "delete" | "reminder" | "devices" | null>(null);
  const [thinking, setThinking] = useState(false);
  const navigate = Route.useNavigate();
  const [error, setError] = useState("");
  const update = (patch: Parameters<typeof notesService.update>[1]) => {
    try { notesService.update(id, patch); setError(""); } catch { setError("This change couldn’t be saved. Please try again."); }
  };
  if (!note) return <Screen><BackHeader title="Note" to="/notes" backLabel="Notes" /><p className="mt-10 text-muted-foreground">This thought isn’t here anymore.</p><Link to="/notes" className="mt-4 underline">Back to your notes</Link></Screen>;
  const prompts = note.type === "bug" ? ["When did it start happening?", "What’s the smallest way to reproduce it?", "What changed most recently?"] : note.type === "idea" ? ["Who would this help most?", "What’s the smallest version to try?", "What would make it a clear win?"] : ["Is this something to do, or to remember?", "When would you like to revisit it?"];
  return <Screen>
    <BackHeader to="/notes" backLabel="Notes" trailing={<Pressable aria-label="Note options" onClick={() => setSheet("options")} className="grid size-10 place-items-center rounded-full"><Ellipsis className="size-5" /></Pressable>} />
    <article className="flex flex-1 flex-col">
      <p className="mt-5 flex items-center gap-2 text-xs text-muted-foreground"><TypeDot type={note.type} />{typeLabel[note.type]}<span>· {formatWhen(note.createdAt)}</span></p>
      <textarea aria-label="Note title" value={note.title} onChange={(e) => update({ title: e.target.value })} rows={3} className="mt-5 w-full resize-none bg-transparent text-[30px] font-semibold leading-tight text-foreground outline-none" />
      <textarea aria-label="Note body" value={note.body} onChange={(e) => update({ body: e.target.value })} placeholder="Let the thought grow…" className="mt-2 min-h-56 flex-1 resize-none bg-transparent text-lg leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/50" />
      {note.photoDataUrl && <img src={note.photoDataUrl} alt={note.title} className="my-4 max-h-96 w-full rounded-lg object-contain" />}
      {note.audioDataUrl && <audio aria-label="Voice recording" controls src={note.audioDataUrl} className="my-4 w-full" />}
      {note.reminder && <Pressable onClick={() => setSheet("reminder")} className="my-3 flex items-center gap-2 text-left text-sm text-muted-foreground"><Bell className="size-4 text-other" /><span>{new Date(note.reminder.at).toLocaleString()} · {note.reminder.device}</span></Pressable>}
      {error && <p role="alert" className="my-3 text-sm text-bug">{error}</p>}
    </article>
    <footer className="mt-6 flex items-center justify-between border-t border-border pt-4"><Pressable onClick={() => setSheet("options")} className="flex items-center gap-2 py-2 text-sm text-muted-foreground">{note.status === "completed" && <Check className="size-4 text-idea" />}{statuses.find((s) => s.id === note.status)?.label}</Pressable><Pressable onClick={() => { setSheet("ai"); setThinking(true); setTimeout(() => setThinking(false), 1400); }} className="flex items-center gap-2 rounded-full bg-secondary px-4 py-2.5 text-sm"><Sparkles className="size-4 text-sage" /> Reflect</Pressable></footer>
    <Sheet open={sheet === "options"} onClose={() => setSheet(null)} title="This thought">
      <div className="space-y-5 px-2 pb-3">
        <div><p className="mb-2 text-xs text-muted-foreground">Category</p><Segmented<NoteType> label="Category" value={note.type} onChange={(t) => update({ type: t })} options={types.map((t) => ({ id: t, label: typeLabel[t] }))} /></div>
        <Pressable onClick={() => setSheet("reminder")} className="flex w-full items-center gap-2 py-2 text-sm"><Bell className="size-4" />{note.reminder ? "Edit reminder" : "Set reminder"}</Pressable>
        <Pressable onClick={() => setSheet("devices")} className="w-full py-2 text-left text-sm">Catch destinations</Pressable>
        <div><p className="mb-1 text-xs text-muted-foreground">Move to</p>{statuses.map((s) => <Pressable key={s.id} onClick={() => { update({ status: s.id }); setSheet(null); }} className="flex w-full items-center justify-between py-3 text-left"><span className="flex items-center gap-2">{s.id === "archived" && <Archive className="size-4" />}{s.label}</span>{s.id === note.status && <Check className="size-4 text-sage" />}</Pressable>)}</div>
        <Pressable onClick={() => setSheet("delete")} className="flex w-full items-center gap-2 border-t border-border py-3 text-sm text-bug"><Trash2 className="size-4" /> Delete thought</Pressable>
      </div>
    </Sheet>
    <Sheet open={sheet === "devices"} onClose={() => setSheet(null)} title="Catch destinations"><div className="px-2 pb-3"><DevicePicker value={note.targetDeviceIds ?? ['phone']} onChange={ids => { if (!ids.length) { setError('Keep at least one destination.'); return; } update({ targetDeviceIds: ids }); }} /></div></Sheet>
    {sheet === "reminder" && <ReminderPicker at={note.reminder?.at ?? null} deviceId={note.reminder?.deviceId ?? 'phone'} onClose={() => setSheet(null)} onRemove={() => { try { notesService.clearReminder(id); } catch { setError('Could not remove this reminder.'); } }} onSave={r => update({ reminder: { at: r.at, device: r.device, deviceId: r.deviceId }, targetDeviceIds: [...new Set([...(note.targetDeviceIds ?? ['phone']), r.deviceId])] })} />}
    <Sheet open={sheet === "delete"} onClose={() => setSheet(null)} title="Delete this thought?">
      <div className="space-y-3 px-2 pb-3"><p className="text-sm text-muted-foreground">This can’t be undone.</p><Pressable onClick={() => { notesService.remove(id); void navigate({ to: "/notes" }); }} className="w-full rounded-xl bg-destructive py-3 font-medium text-destructive-foreground">Delete</Pressable><Pressable onClick={() => setSheet(null)} className="w-full py-3 text-muted-foreground">Keep thought</Pressable></div>
    </Sheet>
    <Sheet open={sheet === "ai"} onClose={() => setSheet(null)} title="A little perspective">
      <div className="px-2 pb-4"><p className="mb-5 text-sm text-muted-foreground">{note.type === "idea" ? "Let’s give this idea some room." : "A few questions to come back to."}</p>{thinking ? <div className="flex items-center gap-3 py-6 text-sm text-muted-foreground"><EmberThinking size={28} />Ember is thinking…</div> : <ol className="space-y-5">{prompts.map((p, i) => <li key={p} className="flex gap-3 text-base"><span className="text-sage">0{i + 1}</span>{p}</li>)}</ol>}<p className="mt-7 border-t border-border pt-4 text-xs text-muted-foreground">Reflection prompts · AI responses are not connected yet.</p></div>
    </Sheet>
  </Screen>;
}
