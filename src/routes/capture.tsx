import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Bell, Check, ChevronDown, Mic, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Screen } from "@/components/ember/Screen";
import { Pressable } from "@/components/ember/Pressable";
import { Segmented } from "@/components/ember/Segmented";
import { Sheet } from "@/components/ember/Sheet";
import { TypeDot } from "@/components/ember/TypeDot";
import { typeLabel } from "@/components/ember/NoteBadges";
import { pageHead } from "@/components/ember/meta";
import { clearDraft, loadDraft, saveDraft, type Draft } from "@/lib/draft";
import { guessType, notesService, type NoteType } from "@/lib/notes-store";
import { haptic } from "@/lib/platform";
import { useKeyboardViewport } from "@/lib/platform/keyboard";

export const Route = createFileRoute("/capture")({
  head: () => pageHead("Capture a thought", "A distraction-free space to write, with a draft that stays safe."),
  component: Capture,
});

function Capture() {
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Draft>({ text: "", audio: null, type: null, remindAt: null });
  const [ready, setReady] = useState(false);
  const [sheet, setSheet] = useState<"category" | "reminder" | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const textarea = useRef<HTMLTextAreaElement>(null);
  const viewport = useKeyboardViewport();
  const type = draft.type ?? guessType(draft.text);
  useEffect(() => { setDraft(loadDraft()); setReady(true); }, []);
  useEffect(() => {
    if (!ready || saved) return;
    try { saveDraft(draft); setError(""); } catch { setError("This device is out of storage. Keep this page open until you save."); }
  }, [draft, ready, saved]);
  useEffect(() => {
    if (!ready) return;
    const frame = requestAnimationFrame(() => textarea.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [ready]);
  const update = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const dismiss = () => { textarea.current?.blur(); void navigate({ to: "/home" }); };
  const canSave = Boolean(draft.text.trim() || draft.audio);
  const save = () => {
    if (!canSave || saved) return;
    try {
      const body = draft.text.trim();
      const note = notesService.create({ title: body.split("\n")[0]?.slice(0, 80) || "Voice note", body, type,
        ...(draft.audio ? { audioDataUrl: draft.audio } : {}),
        ...(draft.remindAt ? { reminder: { at: new Date(draft.remindAt).toISOString(), device: "PC" } } : {}),
      });
      clearDraft();
      setSaved(true);
      haptic("success");
      textarea.current?.blur();
      setTimeout(() => void navigate({ to: "/notes/$id", params: { id: note.id } }), 450);
    } catch { setError("Your note couldn’t be saved. Please try again."); }
  };
  return (
    <Screen className="capture-screen" style={viewport ? { height: viewport.height, top: viewport.top } : {}}>
      <header className="flex h-12 shrink-0 items-center justify-between">
        <Pressable aria-label="Dismiss editor" onClick={dismiss} className="-ml-1 grid size-11 place-items-center rounded-full text-muted-foreground"><X className="size-5" /></Pressable>
        <span className="text-xs text-muted-foreground">{saved ? "Saved" : draft.text || draft.audio ? "Draft kept on this device" : "New thought"}</span>
        <Pressable onClick={save} disabled={!canSave || saved} className="min-h-11 min-w-14 py-2 text-base font-semibold disabled:opacity-30">{saved ? <Check className="mx-auto size-5 text-idea" /> : "Save"}</Pressable>
      </header>
      <Pressable onClick={() => { textarea.current?.blur(); setSheet("category"); }} className="mt-6 flex w-fit items-center gap-2 py-2 text-sm text-muted-foreground">
        <TypeDot type={type} /> {typeLabel[type]} <ChevronDown className="size-3" />
      </Pressable>
      <textarea ref={textarea} aria-label="Your note" value={draft.text} onChange={(e) => update({ text: e.target.value })} placeholder="What’s on your mind?" className="mt-2 min-h-0 w-full flex-1 resize-none overflow-y-auto bg-transparent text-[22px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/55" />
      {draft.audio && <audio aria-label="Voice recording" controls src={draft.audio} className="my-4 w-full" />}
      {draft.remindAt && <p className="mb-4 flex items-center gap-2 text-xs text-muted-foreground"><Bell className="size-3.5" /> {new Date(draft.remindAt).toLocaleString()} · PC</p>}
      {error && <p role="alert" className="my-3 text-sm text-bug">{error}</p>}
      <div className="-mx-5 mt-3 flex shrink-0 items-center justify-between gap-2 border-t border-border bg-glass px-5 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl">
        <span className="text-xs text-muted-foreground">{draft.text.trim() ? `${draft.text.trim().split(/\s+/).length} words` : "A thought worth keeping"}</span>
        <div className="flex items-center gap-3">
          <Pressable aria-label="Set reminder" onClick={() => { textarea.current?.blur(); setSheet("reminder"); }} className="grid size-11 place-items-center rounded-full text-muted-foreground"><Bell className="size-5" /></Pressable>
          <Pressable aria-label="Record voice" onClick={() => void navigate({ to: "/voice" })} className="grid size-11 place-items-center rounded-full bg-secondary"><Mic className="size-5" /></Pressable>
        </div>
      </div>
      <Sheet open={sheet === "category"} onClose={() => setSheet(null)} title="Category">
        <div className="px-2 pt-1 pb-5"><Segmented<NoteType> label="Note category" value={type} onChange={(t) => update({ type: t })} options={["idea", "bug", "other"].map((t) => ({ id: t as NoteType, label: typeLabel[t as NoteType] }))} /><p className="mt-3 text-xs text-muted-foreground">{draft.type ? "Chosen by you" : "Suggested from your words"}</p></div>
      </Sheet>
      <Sheet open={sheet === "reminder"} onClose={() => setSheet(null)} title="Reminder">
        <div className="space-y-4 px-2 pb-4"><label className="block text-sm text-muted-foreground">Date & time<input aria-label="Reminder date and time" type="datetime-local" value={draft.remindAt ?? ""} onChange={(e) => update({ remindAt: e.target.value || null })} className="mt-2 block w-full rounded-xl bg-secondary p-3 text-foreground" /></label><p className="text-xs text-muted-foreground">PC delivery will be available when sync is connected.</p><Pressable onClick={() => { update({ remindAt: null }); setSheet(null); }} className="py-2 text-sm text-muted-foreground">Remove reminder</Pressable></div>
      </Sheet>
      <AnimatePresence>{saved && <motion.div role="status" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-background/65 backdrop-blur-sm"><div className="flex flex-col items-center gap-3"><Check className="size-12 text-idea" strokeWidth={1.5} /><p className="font-medium">Thought kept.</p></div></motion.div>}</AnimatePresence>
    </Screen>
  );
}
