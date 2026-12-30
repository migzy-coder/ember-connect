import { EmberThinking } from "@/components/ember/EmberThinking";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useAuth } from "@clerk/tanstack-react-start";
import { Archive, Bell, Check, Ellipsis, NotebookPen, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { EmptyState } from "@/components/ember/EmptyState";
import { BackHeader, Screen } from "@/components/ember/Screen";
import { Pressable } from "@/components/ember/Pressable";
import { Segmented } from "@/components/ember/Segmented";
import { Sheet } from "@/components/ember/Sheet";
import { ReminderPicker } from "@/components/ember/ReminderPicker";
import { TypeDot } from "@/components/ember/TypeDot";
import { typeLabel } from "@/components/ember/NoteBadges";
import { pageHead } from "@/components/ember/meta";
import { formatWhen, notesService, useNotes, type NoteStatus, type NoteType } from "@/lib/notes-store";
import { useMediaUrl } from "@/lib/media-store";
import { useFeature } from "@/lib/entitlements";
import { UpgradePrompt } from "@/components/ember/UpgradePrompt";

export const Route = createFileRoute("/notes/$id")({
  validateSearch: (s: Record<string, unknown>): { created?: boolean } =>
    s["created"] === true || s["created"] === "true" ? { created: true } : {},
  head: () => pageHead("Your thought", "Read, refine and revisit a thought you kept in Ember."),
  component: NoteDetail,
});
const types: NoteType[] = ["idea", "bug", "other"];
const statuses: { id: NoteStatus; label: string }[] = [{ id: "active", label: "In progress" }, { id: "pending", label: "For later" }, { id: "completed", label: "Completed" }, { id: "archived", label: "Archived" }];
function NoteDetail() {
  const { id } = Route.useParams();
  const { created } = Route.useSearch();
  const auth = import.meta.env["VITE_CLERK_PUBLISHABLE_KEY"] ? useAuth() : null;
  const note = useNotes().find((n) => n.id === id);
  const markedRef = useRef<string>("");
  useEffect(() => {
    if (!note || created || markedRef.current === note.id) return;
    markedRef.current = note.id;
    notesService.markRead(note.id);
  }, [note, created]);
  const photoUrl = useMediaUrl(note?.photoDataUrl);
  const audioUrl = useMediaUrl(note?.audioDataUrl);
  const attachmentUrl = useMediaUrl(note?.attachment?.dataUrl);
  const [sheet, setSheet] = useState<"options" | "ai" | "delete" | "reminder" | null>(null);
  const [thinking, setThinking] = useState(false);
  const [prompts, setPrompts] = useState<string[]>([]);
  const [aiError, setAiError] = useState("");
  const navigate = Route.useNavigate();
  const [error, setError] = useState("");
  const canAddCompletionNote = useFeature("completion-notes");
  const update = (patch: Parameters<typeof notesService.update>[1]) => {
    try { notesService.update(id, patch); setError(""); } catch { setError("This change couldn’t be saved. Please try again."); }
  };
  if (!note) return <Screen><BackHeader title="Note" to="/notes" backLabel="Notes" /><EmptyState icon={<NotebookPen className="size-5" />} title="This thought isn’t here anymore" description="It may have been deleted or moved on another device." action={{ label: "Back to your catches", to: "/notes" }} /></Screen>;
  async function generateReflection() {
    if (!note) return;
    setThinking(true);
    setAiError("");
    setPrompts([]);
    try {
      const token = auth ? await auth.getToken().catch(() => null) : null;
      let guestHeader: Record<string, string> = {};
      if (!token) {
        try {
          const gid = localStorage.getItem("ember.guest-id.v1") || `g_${Date.now().toString(36)}`;
          localStorage.setItem("ember.guest-id.v1", gid);
          guestHeader = { "x-ember-guest": gid };
        } catch { /* ignore */ }
      }
      const response = await fetch("/api/ai/reflection", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(token ? { authorization: `Bearer ${token}` } : guestHeader),
        },
        body: JSON.stringify({ title: note.title, body: note.body }),
      });
      const result = await response.json() as { prompts?: string[]; error?: string };
      if (!response.ok || !result.prompts?.length) throw new Error(result.error || "Ember couldn’t create a reflection right now.");
      setPrompts(result.prompts);
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "Ember couldn’t create a reflection right now.");
    } finally {
      setThinking(false);
    }
  }
  return <Screen>
    <BackHeader to="/notes" backLabel="Notes" trailing={<Pressable aria-label="Note options" onClick={() => setSheet("options")} className="grid size-10 place-items-center rounded-full"><Ellipsis className="size-5" /></Pressable>} />
    <article className="flex flex-1 flex-col">
      <p className="mt-5 flex items-center gap-2 text-xs text-muted-foreground"><TypeDot type={note.type} />{typeLabel[note.type]}<span>· {formatWhen(note.createdAt)}</span></p>
      <textarea aria-label="Note title" value={note.title} onChange={(e) => update({ title: e.target.value })} rows={3} className="mt-5 w-full resize-none bg-transparent text-[30px] font-semibold leading-tight text-foreground outline-none" />
      <textarea aria-label="Note body" value={note.body} onChange={(e) => update({ body: e.target.value })} placeholder="Let the thought grow…" className="mt-2 min-h-56 flex-1 resize-none bg-transparent text-lg leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/50" />
      {photoUrl && <img src={photoUrl} alt={note.title} className="my-4 max-h-96 w-full rounded-lg object-contain" />}
      {note.attachment && <a href={attachmentUrl ?? note.attachment.dataUrl} download={note.attachment.name} className="my-4 flex items-center gap-3 rounded-xl border border-border bg-card p-4"><Bell className="size-5 shrink-0 text-sage" /><span className="min-w-0 flex-1 truncate text-sm font-medium">{note.attachment.name}</span><span className="text-xs text-muted-foreground">Download</span></a>}
      {audioUrl && <audio aria-label="Voice recording" controls src={audioUrl} className="my-4 w-full" />}
      {note.reminder && <Pressable onClick={() => setSheet("reminder")} className="my-3 flex items-center gap-2 text-left text-sm text-muted-foreground"><Bell className="size-4 text-other" /><span>{new Date(note.reminder.at).toLocaleString()} · {note.reminder.device}</span></Pressable>}
      {note.status === "completed" && note.completionNote && <p className="rounded-lg bg-secondary p-3 text-sm">Completed: {note.completionNote}</p>}
      {error && <p role="alert" className="my-3 text-sm text-bug">{error}</p>}
    </article>
    <footer className="mt-6 flex items-center justify-between border-t border-border pt-4"><Pressable onClick={() => setSheet("options")} className="flex items-center gap-2 py-2 text-sm text-muted-foreground">{note.status === "completed" && <Check className="size-4 text-idea" />}{statuses.find((s) => s.id === note.status)?.label}</Pressable><Pressable onClick={() => { setPrompts([]); setAiError(""); setSheet("ai"); }} className="flex items-center gap-2 rounded-full bg-secondary px-4 py-2.5 text-sm"><Sparkles className="size-4 text-sage" /> Reflect</Pressable></footer>
    <Sheet open={sheet === "options"} onClose={() => setSheet(null)} title="This thought">
      <div className="space-y-5 px-2 pb-3">
        <div><p className="mb-2 text-xs text-muted-foreground">Category</p><Segmented<NoteType> label="Category" value={note.type} onChange={(t) => update({ type: t })} options={types.map((t) => ({ id: t, label: typeLabel[t] }))} /></div>
        <Pressable onClick={() => setSheet("reminder")} className="flex w-full items-center gap-2 py-2 text-sm"><Bell className="size-4" />{note.reminder ? "Edit reminder" : "Set reminder"}</Pressable>
        {note.reminder && <Pressable onClick={() => notesService.snooze(id, 10)} className="flex w-full items-center gap-2 border-t border-border py-3 text-left text-sm"><Bell className="size-4" /> Smart snooze · 10 minutes</Pressable>}
        {note.status !== "completed" && <Pressable onClick={() => { if (canAddCompletionNote) { const completionNote = window.prompt("Add a completion note (optional)") ?? ""; notesService.complete(id, { ...(completionNote ? { completionNote } : {}) }); } else notesService.complete(id); setSheet(null); }} className="flex w-full items-center gap-2 border-t border-border py-3 text-left text-sm"><Check className="size-4" /> Mark complete</Pressable>}
        <label className="flex items-center justify-between gap-3 border-t border-border py-3 text-sm">
          <span>Auto-delete 3 days after reading</span>
          <input
            type="checkbox"
            checked={Boolean(note.autoDeleteAfterRead)}
            onChange={(e) => update({ autoDeleteAfterRead: e.target.checked })}
            className="size-5 accent-primary"
          />
        </label>
        {!canAddCompletionNote && <UpgradePrompt feature="completion-notes" compact />}
        <div><p className="mb-1 text-xs text-muted-foreground">Move to</p>{statuses.map((s) => <Pressable key={s.id} onClick={() => { update({ status: s.id }); setSheet(null); }} className="flex w-full items-center justify-between py-3 text-left"><span className="flex items-center gap-2">{s.id === "archived" && <Archive className="size-4" />}{s.label}</span>{s.id === note.status && <Check className="size-4 text-sage" />}</Pressable>)}</div>
        <Pressable onClick={() => setSheet("delete")} className="flex w-full items-center gap-2 border-t border-border py-3 text-sm text-bug"><Trash2 className="size-4" /> Delete thought</Pressable>
      </div>
    </Sheet>
    {sheet === "reminder" && <ReminderPicker at={note.reminder?.at ?? null} deviceId={note.reminder?.deviceId ?? 'phone'} place={note.reminder?.place} recurrence={note.reminder?.recurrence} location={note.reminder?.location} onClose={() => setSheet(null)} onRemove={() => { try { notesService.clearReminder(id); } catch { setError('Could not remove this reminder.'); } }} onSave={r => update({ reminder: { at: r.at, device: r.device, deviceId: r.deviceId, ...(r.place && r.place !== 'anywhere' ? { place: r.place } : {}), ...(r.recurrence ? { recurrence: r.recurrence } : {}), ...(r.location ? { location: r.location } : {}) }, targetDeviceIds: [...new Set([...(note.targetDeviceIds ?? ['phone']), r.deviceId])] })} />}
    <Sheet open={sheet === "delete"} onClose={() => setSheet(null)} title="Delete this thought?">
      <div className="space-y-3 px-2 pb-3"><p className="text-sm text-muted-foreground">This can’t be undone.</p><Pressable onClick={() => { notesService.remove(id); void navigate({ to: "/notes" }); }} className="w-full rounded-xl bg-destructive py-3 font-medium text-destructive-foreground">Delete</Pressable><Pressable onClick={() => setSheet(null)} className="w-full py-3 text-muted-foreground">Keep thought</Pressable></div>
    </Sheet>
    <Sheet open={sheet === "ai"} onClose={() => setSheet(null)} title="A little perspective">
      <div className="px-2 pb-4"><p className="mb-4 text-sm text-muted-foreground">Tap any suggestion below to add it to your catch.</p>{thinking && <div role="status" className="flex items-center gap-3 py-6 text-sm text-muted-foreground"><EmberThinking size={28} />Ember is thinking…</div>}{prompts.length > 0 && <ol className="mb-4 space-y-2">{prompts.map((p, i) => <li key={`${i}-${p}`}><Pressable onClick={() => { update({ body: note.body ? `${note.body.trimEnd()}\n\n${p}` : p }); setSheet(null); }} className="flex w-full items-start gap-3 rounded-xl border border-border bg-secondary/50 p-3 text-left text-sm leading-relaxed transition-colors hover:bg-secondary"><span className="mt-0.5 text-xs font-semibold text-sage">0{i + 1}</span><span className="min-w-0 flex-1">{p}</span><span className="shrink-0 text-xs font-medium text-sage">+ Add</span></Pressable></li>)}</ol>}{aiError && <p role="alert" className="mb-3 text-sm text-bug">{aiError}</p>}{!thinking && <><p className="mb-4 rounded-lg bg-secondary p-3 text-xs leading-relaxed text-muted-foreground">To create these questions, your thought’s title and text are sent to Google Gemini. You can choose whether to continue.</p><Pressable onClick={() => void generateReflection()} className="w-full rounded-xl bg-primary py-3 font-medium text-primary-foreground">{prompts.length ? "Try another reflection" : "Create reflection"}</Pressable></>}{prompts.length > 0 && <p className="mt-5 border-t border-border pt-4 text-xs text-muted-foreground">Generated for this thought with Google Gemini.</p>}</div>
    </Sheet>
  </Screen>;
}
