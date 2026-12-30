import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@clerk/tanstack-react-start";
import { toast } from "sonner";
import { Bell, Camera, Check, Mic, Paperclip, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Screen } from "@/components/ember/Screen";
import { Pressable } from "@/components/ember/Pressable";
import { Sheet } from "@/components/ember/Sheet";
import { ReminderPicker } from "@/components/ember/ReminderPicker";
import { getLocalDevice, useCatchDevices } from "@/lib/platform/workspace";
import { preparePhoto } from "@/lib/platform/photo";
import { futureReminder } from "@/lib/catch-rules";
import { pageHead } from "@/components/ember/meta";
import { clearDraft, loadDraft, saveDraft, type Draft } from "@/lib/draft";
import { putMedia, useMediaUrl } from "@/lib/media-store";
import { guessType, notesService, type NoteType } from "@/lib/notes-store";
import { TypeDot } from "@/components/ember/TypeDot";
import { cn } from "@/lib/utils";
import { haptic } from "@/lib/platform";
import { useKeyboardViewport } from "@/lib/platform/keyboard";
import { FileUploadAnimation } from "@/components/ember/FileUploadAnimation";
import { requestNotificationPermission } from "@/lib/reminder-runtime";
import { useLocale } from "@/lib/locale";

export const Route = createFileRoute("/capture")({
  validateSearch: (s: Record<string, unknown>): { photo?: boolean } => s["photo"] === true || s["photo"] === "true" ? { photo: true } : {},
  head: () => pageHead("New reminder", "Quickly create a reminder and keep your draft safe."),
  component: Capture,
});

function Capture() {
  const { locale } = useLocale(); const fr = locale === "fr";
  const navigate = useNavigate();
  const auth = import.meta.env["VITE_CLERK_PUBLISHABLE_KEY"] ? useAuth() : null;
  const photoMode = Route.useSearch().photo;
  const isDesktop = typeof window !== "undefined" && ("__TAURI_INTERNALS__" in window || window.location.hostname === "desktop.ember.miguelyango.com" || getLocalDevice().kind === "computer");
  const devices = useCatchDevices();
  const file = useRef<HTMLInputElement>(null);
  const attachmentFile = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<Draft>({ text: "", audio: null, type: null, remindAt: null });
  const [ready, setReady] = useState(false);
  const [sheet, setSheet] = useState<"reminder" | null>(null);
  const [saveAfterReminder, setSaveAfterReminder] = useState(false);
  const [uploadingName, setUploadingName] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const textarea = useRef<HTMLTextAreaElement>(null);
  const viewport = useKeyboardViewport();
  const photoUrl = useMediaUrl(draft.photo);
  const audioUrl = useMediaUrl(draft.audio);
  useEffect(() => { setDraft(loadDraft()); setReady(true); }, []);
  useEffect(() => {
    if (!ready || saved) return;
    try { saveDraft(draft); setError(""); } catch { setError(fr ? "Le stockage de cet appareil est plein. Gardez cette page ouverte jusqu’à l’enregistrement." : "This device is out of storage. Keep this page open until you save."); }
  }, [draft, ready, saved]);
  useEffect(() => {
    if (!ready || photoMode) return;
    const frame = requestAnimationFrame(() => textarea.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [ready, photoMode]);
  const update = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const dismiss = () => { textarea.current?.blur(); void navigate({ to: "/home" }); };
  const canSave = Boolean(draft.text.trim() || draft.audio || draft.photo || draft.attachment);
  const finishUploadAnimation = useCallback(() => setUploadingName(null), []);
  const attachFile = (selected: File) => {
    if (selected.size > 1_500_000) { setError(fr ? "Choisissez un fichier de moins de 1,5 Mo." : "Choose a file smaller than 1.5 MB."); return; }
    setError("");
    setUploadingName(selected.name);
    const reader = new FileReader();
    reader.onload = () => {
      void putMedia("draft:attachment", String(reader.result)).then((ref) => {
        update({ attachment: { name: selected.name, type: selected.type || "application/octet-stream", size: selected.size, dataUrl: ref } });
      });
    };
    reader.onerror = () => { setUploadingName(null); setError(fr ? "Impossible d’ajouter ce fichier. Essayez-en un autre." : "This file couldn’t be added. Try another file."); };
    reader.readAsDataURL(selected);
  };
  const persistReminder = (entry: Draft) => {
    try {
      if (!entry.remindAt || !futureReminder(entry.remindAt)) { setError(fr ? "Choisissez une date de rappel future." : "Choose a reminder time in the future."); return; }
      if (entry.photo && !entry.text.trim()) { setError(fr ? "Ajoutez quelques mots pour vous rappeler le contexte de cette photo." : "Add a few words so you remember what this photo is about."); return; }
      const body = entry.text.trim();
      const note = notesService.create({ title: body.split("\n")[0]?.slice(0, 80) || "Voice reminder", body, type: entry.type ?? guessType(body), priority: entry.priority ?? "normal", autoDeleteAfterRead: entry.autoDeleteAfterRead ?? true, targetDeviceIds: ["phone"],
        ...(entry.photo ? { photoDataUrl: entry.photo } : {}),
        ...(entry.audio ? { audioDataUrl: entry.audio } : {}),
        ...(entry.attachment ? { attachment: entry.attachment } : {}),
        reminder: { at: new Date(entry.remindAt).toISOString(), device: devices.find(d => d.id === (entry.reminderDeviceId ?? "phone"))?.name ?? (isDesktop ? "This PC" : "This phone"), deviceId: entry.reminderDeviceId ?? "phone", ...(entry.reminderPlace && entry.reminderPlace !== "anywhere" ? { place: entry.reminderPlace } : {}), ...(entry.recurrence ? { recurrence: entry.recurrence } : {}), ...(entry.location ? { location: entry.location } : {}) },
      });
      clearDraft();
      setSaved(true);
      if (typeof Notification !== "undefined" && Notification.permission === "default") void requestNotificationPermission();
      if (!auth?.isSignedIn) {
        try { localStorage.setItem("ember.guest-sync-prompt.v1", "1"); } catch { /* ignore */ }
        toast(fr ? "Enregistré sur cet appareil" : "Saved on this device", {
          description: fr ? "Connectez-vous pour retrouver cette pensée sur votre PC aussi." : "Sign in so you can use this catch on your PC too.",
          action: { label: fr ? "Connexion" : "Sign in", onClick: () => void navigate({ to: "/auth" }) },
          duration: 7000,
        });
      }
      haptic("success");
      textarea.current?.blur();
      setTimeout(() => void navigate({ to: "/notes/$id", params: { id: note.id }, search: { created: true } }), 450);
    } catch { setError(fr ? "Impossible d’enregistrer votre pensée. Réessayez." : "Your note couldn’t be saved. Please try again."); }
  };
  const save = () => {
    if (!canSave || saved) return;
    // Ember reminders always have a time; choosing it completes the save flow.
    if (!draft.remindAt) { setSaveAfterReminder(true); setSheet("reminder"); return; }
    persistReminder(draft);
  };
  return (
    <Screen className="capture-screen" style={viewport ? { height: viewport.height, top: viewport.top } : {}}>
      <header className="flex h-12 shrink-0 items-center justify-between">
        <Pressable aria-label={fr ? 'Fermer l’éditeur' : "Dismiss editor"} onClick={dismiss} className="-ml-1 grid size-11 place-items-center rounded-full text-muted-foreground"><X className="size-5" /></Pressable>
        <span className="text-sm font-medium">{saved ? (fr ? 'Enregistré' : 'Saved') : (fr ? 'Nouveau rappel' : 'New reminder')}</span>
        <Pressable onClick={save} disabled={!canSave || saved} className="min-h-11 min-w-14 py-2 text-base font-semibold disabled:opacity-30">{saved ? <Check className="mx-auto size-5 text-idea" /> : (fr ? 'Enregistrer' : 'Save')}</Pressable>
      </header>
      <input ref={file} type="file" accept="image/*" capture="environment" aria-label="Catch photo" className="hidden" onChange={e => { const selected = e.target.files?.[0]; if (!selected) return; void preparePhoto(selected).then(photo => putMedia("draft:photo", photo)).then(ref => update({ photo: ref })).catch(e => setError(e instanceof Error ? e.message : "Could not open this photo.")); e.target.value = ""; }} />
      <input ref={attachmentFile} type="file" aria-label="Attach a file to this reminder" className="hidden" onChange={e => { const selected = e.target.files?.[0]; if (selected) attachFile(selected); e.target.value = ""; }} />
      <div className="mt-2 flex shrink-0 items-center gap-2" role="group" aria-label={fr ? 'Type de pensée' : 'Catch type'}>
        {(["idea", "bug", "other"] as NoteType[]).map((kind) => {
          const active = draft.type === kind;
          const label = fr ? (kind === "idea" ? "Idée" : kind === "bug" ? "Bug" : "Autre") : (kind === "idea" ? "Idea" : kind === "bug" ? "Bug" : "Other");
          return (
            <button
              key={kind}
              type="button"
              aria-pressed={active}
              onClick={() => update({ type: active ? null : kind })}
              className={cn(
                "inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 text-xs font-medium transition-colors",
                active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-secondary/60 text-muted-foreground",
              )}
            >
              <TypeDot type={kind} />
              {label}
            </button>
          );
        })}
      </div>
      {photoMode && !draft.photo && <Pressable onClick={() => file.current?.click()} className="mt-4 flex items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-secondary py-8"><Camera className="size-6" />{fr ? 'Prendre ou choisir une photo' : 'Snap or choose a photo'}</Pressable>}
      {photoUrl && <div className="relative mt-3 shrink-0"><img src={photoUrl} alt="Reminder attachment" className="max-h-44 w-full rounded-lg object-contain" /><Pressable aria-label="Remove photo" onClick={() => update({ photo: null })} className="absolute top-1 right-1 grid size-11 place-items-center rounded-full bg-background/90"><X className="size-4" /></Pressable></div>}
      {draft.attachment && <div className="my-2 flex items-center gap-3 rounded-lg bg-secondary px-3 py-2"><Paperclip className="size-4 shrink-0 text-sage" /><span className="min-w-0 flex-1 truncate text-sm">{draft.attachment.name}</span><Pressable aria-label="Remove attached file" onClick={() => update({ attachment: null })}><X className="size-4" /></Pressable></div>}
      <textarea ref={textarea} aria-label={fr ? 'Détails du rappel' : 'Reminder details'} value={draft.text} onChange={(e) => update({ text: e.target.value })} onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); save(); } }} placeholder={draft.photo ? (fr ? 'Que devez-vous retenir à propos de ceci ?' : 'What should you remember about this?') : (fr ? 'Que souhaitez-vous qu’Ember vous rappelle ?' : 'What should Ember remind you about?')} className="mt-2 min-h-0 w-full flex-1 resize-none overflow-y-auto bg-transparent text-[22px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/55" />
      {audioUrl && <audio aria-label="Voice recording" controls src={audioUrl} className="my-4 w-full" />}
      {draft.remindAt && <Pressable onClick={() => { textarea.current?.blur(); setSheet("reminder"); }} className="my-2 flex min-h-10 w-full items-center gap-2 text-left text-sm text-muted-foreground"><Bell className="size-4 text-sage" /><span className="flex-1">{new Date(draft.remindAt).toLocaleString(fr ? 'fr-FR' : undefined)}</span><span>{fr ? 'Modifier' : 'Change'}</span></Pressable>}
      <label className="my-1 flex shrink-0 items-center justify-between gap-3 rounded-xl border border-border bg-card/60 px-3 py-2 text-xs text-muted-foreground">
        <span>{fr ? "Supprimer 3 jours après lecture (si inactif)" : "Auto-delete 3 days after reading (if unopened)"}</span>
        <input
          type="checkbox"
          checked={draft.autoDeleteAfterRead ?? true}
          onChange={(e) => update({ autoDeleteAfterRead: e.target.checked })}
          className="size-4 accent-primary"
        />
      </label>
      {error && <p role="alert" className="my-3 text-sm text-bug">{error}</p>}
      <div className="-mx-5 mt-3 flex shrink-0 items-center justify-between gap-2 border-t border-border bg-glass px-5 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl">
        <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground"><span className="size-2 rounded-full bg-sage" />{isDesktop ? (fr ? 'Ce PC' : 'This PC') : (fr ? 'Ce téléphone' : 'This phone')}</span>
        <div className="flex items-center gap-3">
          <Pressable aria-label={fr ? 'Ajouter une photo' : 'Add photo'} onClick={() => file.current?.click()} className="grid size-11 place-items-center rounded-full text-muted-foreground"><Camera className="size-5" /></Pressable>
          <Pressable aria-label={fr ? 'Joindre un fichier' : 'Attach any file'} onClick={() => attachmentFile.current?.click()} className="grid size-11 place-items-center rounded-full text-muted-foreground"><Paperclip className="size-5" /></Pressable>
          <Pressable aria-label={fr ? 'Enregistrer un vocal' : 'Record voice'} onClick={() => void navigate({ to: "/voice" })} className="grid size-11 place-items-center rounded-full bg-secondary"><Mic className="size-5" /></Pressable>
        </div>
      </div>
      {sheet === "reminder" && <ReminderPicker at={draft.remindAt} deviceId={draft.reminderDeviceId ?? "phone"} place={draft.reminderPlace} recurrence={draft.recurrence} location={draft.location} onClose={() => { setSheet(null); setSaveAfterReminder(false); }} onRemove={() => { update({ remindAt: null, reminderPlace: undefined, recurrence: undefined, location: undefined }); setSaveAfterReminder(false); }} onSave={r => { const entry = { ...draft, remindAt: r.at, reminderDeviceId: r.deviceId, reminderPlace: r.place, recurrence: r.recurrence, location: r.location, targetDeviceIds: [...new Set([...(draft.targetDeviceIds ?? ["phone"]), r.deviceId])] }; update(entry); setSheet(null); if (saveAfterReminder) { setSaveAfterReminder(false); persistReminder(entry); } }} />}
      <AnimatePresence>{saved && <motion.div role="status" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-background/65 backdrop-blur-sm"><div className="flex flex-col items-center gap-3"><Check className="size-12 text-idea" strokeWidth={1.5} /><p className="font-medium">{fr ? 'Rappel enregistré.' : 'Reminder saved.'}</p></div></motion.div>}</AnimatePresence>
      {uploadingName && <FileUploadAnimation name={uploadingName} onDone={finishUploadAnimation} />}
    </Screen>
  );
}
