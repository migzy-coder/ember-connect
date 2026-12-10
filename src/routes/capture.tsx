import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Bell, Camera, Check, ChevronDown, Laptop, Mic, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Screen } from "@/components/ember/Screen";
import { Pressable } from "@/components/ember/Pressable";
import { Segmented } from "@/components/ember/Segmented";
import { Sheet } from "@/components/ember/Sheet";
import { DevicePicker } from "@/components/ember/DevicePicker";
import { ReminderPicker } from "@/components/ember/ReminderPicker";
import { useCatchDevices } from "@/lib/platform/workspace";
import { preparePhoto } from "@/lib/platform/photo";
import { futureReminder } from "@/lib/catch-rules";
import { TypeDot } from "@/components/ember/TypeDot";
import { typeLabel } from "@/components/ember/NoteBadges";
import { pageHead } from "@/components/ember/meta";
import { clearDraft, loadDraft, saveDraft, type Draft } from "@/lib/draft";
import { guessType, notesService, type NoteType } from "@/lib/notes-store";
import { haptic } from "@/lib/platform";
import { useKeyboardViewport } from "@/lib/platform/keyboard";

export const Route = createFileRoute("/capture")({
  validateSearch: (s: Record<string, unknown>): { photo?: boolean } => s["photo"] === true || s["photo"] === "true" ? { photo: true } : {},
  head: () => pageHead("Capture a thought", "A distraction-free space to write, with a draft that stays safe."),
  component: Capture,
});

function Capture() {
  const navigate = useNavigate();
  const photoMode = Route.useSearch().photo;
  const devices = useCatchDevices();
  const file = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<Draft>({ text: "", audio: null, type: null, remindAt: null });
  const [ready, setReady] = useState(false);
  const [sheet, setSheet] = useState<"category" | "reminder" | "devices" | null>(null);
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
    if (!ready || photoMode) return;
    const frame = requestAnimationFrame(() => textarea.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [ready, photoMode]);
  const update = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const dismiss = () => { textarea.current?.blur(); void navigate({ to: "/home" }); };
  const canSave = Boolean(draft.text.trim() || draft.audio || draft.photo);
  const save = () => {
    if (!canSave || saved) return;
    try {
      if (draft.remindAt && !futureReminder(draft.remindAt)) { setError("Choose a reminder time in the future."); return; }
      if (draft.photo && !draft.text.trim()) { setError("Add a few words so you remember what this photo is about."); return; }
      const targets = draft.targetDeviceIds ?? ["phone"];
      if (!targets.length) { setError("Choose at least one destination for this catch."); setSheet("devices"); return; }
      const body = draft.text.trim();
      const note = notesService.create({ title: body.split("\n")[0]?.slice(0, 80) || "Voice note", body, type, targetDeviceIds: targets,
        ...(draft.photo ? { photoDataUrl: draft.photo } : {}),
        ...(draft.audio ? { audioDataUrl: draft.audio } : {}),
        ...(draft.remindAt ? { reminder: { at: new Date(draft.remindAt).toISOString(), device: devices.find(d => d.id === (draft.reminderDeviceId ?? "phone"))?.name ?? "This phone", deviceId: draft.reminderDeviceId ?? "phone" } } : {}),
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
      <input ref={file} type="file" accept="image/*" capture="environment" aria-label="Catch photo" className="hidden" onChange={e => { const selected = e.target.files?.[0]; if (!selected) return; void preparePhoto(selected).then(photo => update({ photo })).catch(e => setError(e instanceof Error ? e.message : "Could not open this photo.")); e.target.value = ""; }} />
      {photoMode && !draft.photo && <Pressable onClick={() => file.current?.click()} className="mt-4 flex items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-secondary py-8"><Camera className="size-6" />Snap or choose a photo</Pressable>}
      {draft.photo && <div className="relative mt-3 shrink-0"><img src={draft.photo} alt="Catch attachment" className="max-h-44 w-full rounded-lg object-contain" /><Pressable aria-label="Remove photo" onClick={() => update({ photo: null })} className="absolute top-1 right-1 grid size-11 place-items-center rounded-full bg-background/90"><X className="size-4" /></Pressable></div>}
      <textarea ref={textarea} aria-label="Your note" value={draft.text} onChange={(e) => update({ text: e.target.value })} placeholder={draft.photo ? "What is this about? What should you revisit?" : "What’s on your mind?"} className="mt-2 min-h-0 w-full flex-1 resize-none overflow-y-auto bg-transparent text-[22px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/55" />
      {draft.audio && <audio aria-label="Voice recording" controls src={draft.audio} className="my-4 w-full" />}
      {draft.remindAt && <p className="mb-4 flex items-center gap-2 text-xs text-muted-foreground"><Bell className="size-3.5" /> {new Date(draft.remindAt).toLocaleString()} · {devices.find(d => d.id === (draft.reminderDeviceId ?? "phone"))?.name ?? "This phone"}</p>}
      {error && <p role="alert" className="my-3 text-sm text-bug">{error}</p>}
      <div className="-mx-5 mt-3 flex shrink-0 items-center justify-between gap-2 border-t border-border bg-glass px-5 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl">
        <Pressable aria-label="Choose catch destinations" onClick={() => { textarea.current?.blur(); setSheet("devices"); }} className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground"><Laptop className="size-4 shrink-0" /><span className="truncate">{(draft.targetDeviceIds ?? ["phone"]).length} destinations</span></Pressable>
        <div className="flex items-center gap-3">
          <Pressable aria-label="Add photo" onClick={() => file.current?.click()} className="grid size-11 place-items-center rounded-full text-muted-foreground"><Camera className="size-5" /></Pressable>
          <Pressable aria-label="Set reminder" onClick={() => { textarea.current?.blur(); setSheet("reminder"); }} className="grid size-11 place-items-center rounded-full text-muted-foreground"><Bell className="size-5" /></Pressable>
          <Pressable aria-label="Record voice" onClick={() => void navigate({ to: "/voice" })} className="grid size-11 place-items-center rounded-full bg-secondary"><Mic className="size-5" /></Pressable>
        </div>
      </div>
      <Sheet open={sheet === "category"} onClose={() => setSheet(null)} title="Category">
        <div className="px-2 pt-1 pb-5"><Segmented<NoteType> label="Note category" value={type} onChange={(t) => update({ type: t })} options={["idea", "bug", "other"].map((t) => ({ id: t as NoteType, label: typeLabel[t as NoteType] }))} /><p className="mt-3 text-xs text-muted-foreground">{draft.type ? "Chosen by you" : "Suggested from your words"}</p></div>
      </Sheet>
      <Sheet open={sheet === "devices"} onClose={() => setSheet(null)} title="Catch destinations"><div className="px-2 pb-3"><DevicePicker value={draft.targetDeviceIds ?? ["phone"]} onChange={targetDeviceIds => update({ targetDeviceIds })} /><Pressable onClick={() => setSheet(null)} className="mt-3 w-full rounded-lg bg-primary py-3 text-primary-foreground">Done</Pressable></div></Sheet>
      {sheet === "reminder" && <ReminderPicker at={draft.remindAt} deviceId={draft.reminderDeviceId ?? "phone"} onClose={() => setSheet(null)} onRemove={() => update({ remindAt: null })} onSave={r => update({ remindAt: r.at, reminderDeviceId: r.deviceId, targetDeviceIds: [...new Set([...(draft.targetDeviceIds ?? ["phone"]), r.deviceId])] })} />}
      <AnimatePresence>{saved && <motion.div role="status" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-background/65 backdrop-blur-sm"><div className="flex flex-col items-center gap-3"><Check className="size-12 text-idea" strokeWidth={1.5} /><p className="font-medium">Thought kept.</p></div></motion.div>}</AnimatePresence>
    </Screen>
  );
}
