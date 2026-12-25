import { EmberThinking } from "@/components/ember/EmberThinking";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Check, Mic, Pause, Play, Square, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Screen } from "@/components/ember/Screen";
import { Pressable } from "@/components/ember/Pressable";
import { Waveform } from "@/components/ember/Waveform";
import { pageHead } from "@/components/ember/meta";
import { loadDraft, saveDraft } from "@/lib/draft";
import { putMedia, useMediaUrl } from "@/lib/media-store";
import { spring } from "@/lib/motion";
import { notesService } from "@/lib/notes-store";
import { createWebRecorder, haptic, type AudioRecorder } from "@/lib/platform";
import { transcribeVoice } from "@/lib/speech";
import { useFeature } from "@/lib/entitlements";
import { UpgradePrompt } from "@/components/ember/UpgradePrompt";

export const Route = createFileRoute("/voice")({
  head: () => pageHead("Voice capture", "Keep your spoken thoughts with a live waveform and focused recording controls."),
  component: Voice,
});
type State = "idle" | "starting" | "recording" | "paused" | "processing" | "ready" | "saved" | "error";
function Voice() {
  const navigate = useNavigate();
  const [state, setState] = useState<State>("idle");
  const [seconds, setSeconds] = useState(0);
  const [audio, setAudio] = useState<string | null>(null);
  const audioUrl = useMediaUrl(audio);
  const [error, setError] = useState("");
  const canTranscribe = useFeature("voice-transcription");
  const recorder = useRef<AudioRecorder | null>(null);
  const read = useCallback((bands: number) => recorder.current?.levels(bands) ?? [], []);
  useEffect(() => () => recorder.current?.cancel(), []);
  useEffect(() => {
    if (state !== "recording") return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [state]);
  const start = async () => {
    setError(""); setState("starting");
    try { recorder.current = createWebRecorder(); await recorder.current.start(); setSeconds(0); setState("recording"); haptic(); }
    catch { recorder.current?.cancel(); setError("Microphone access is unavailable. Allow access in your browser settings, then try again."); setState("error"); }
  };
  const pause = () => {
    if (state === "recording") { recorder.current?.pause(); setState("paused"); }
    else { recorder.current?.resume(); setState("recording"); }
  };
  const stop = async () => {
    setState("processing");
    try {
      const blob = await recorder.current?.stop();
      if (!blob || !blob.size) throw new Error("Empty recording");
      const url = await new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = reject; r.readAsDataURL(blob); });
      const ref = await putMedia("draft:audio", url);
      setAudio(ref); setState("ready"); haptic("success");
      try { saveDraft({ ...loadDraft(), audio: ref }); } catch { setError("Storage is full. Keep this recording open until you save it."); }
    } catch { setState("error"); setError("The recording couldn’t be prepared. Please try again."); }
  };
  const close = async () => {
    if (state === "recording" || state === "paused") { await stop(); return; }
    void navigate({ to: "/home" });
  };
  const save = () => {
    if (!audio) return;
    try {
      saveDraft({ ...loadDraft(), audio });
      void navigate({ to: "/capture" });
    } catch { setError("Your recording couldn’t be saved. Please try again."); }
  };
  const transcribe = () => {
    if (!canTranscribe) return;
    setError("Listening for a new spoken reminder…");
    const stop = transcribeVoice((text) => { const draft = loadDraft(); saveDraft({ ...draft, text: [draft.text, text].filter(Boolean).join("\n") }); }, () => setError("Transcript added to your reminder draft."), setError);
    window.setTimeout(stop, 30_000);
  };
  const label: Record<State, string> = { idle: "A thought, out loud.", starting: "Opening microphone…", recording: "Listening", paused: "Take your time", processing: "Keeping your recording…", ready: "Ready to keep", saved: "Voice kept.", error: "Let’s try again" };
  const recording = state === "recording" || state === "paused";
  const busy = state === "starting" || state === "processing" || state === "saved";
  return (
    <Screen className="relative">
      <header className="flex h-12 items-center justify-between"><Pressable aria-label="Close voice capture" disabled={busy} onClick={() => void close()} className="grid size-11 place-items-center rounded-full text-muted-foreground"><X className="size-5" /></Pressable><h1 className="text-sm font-medium">Voice capture</h1><span className="size-11" /></header>
      <div className="voice-focus flex flex-1 flex-col items-center justify-center py-8">
        <AnimatePresence mode="wait"><motion.p key={label[state]} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} className="flex items-center gap-3 text-[26px] font-medium">{state === "processing" && <EmberThinking size={28} />}{label[state]}</motion.p></AnimatePresence>
        <p role="status" className="mt-2 flex h-5 items-center gap-2 text-sm text-muted-foreground">{state === "recording" && <span className="size-1.5 rounded-full bg-bug" />}{recording ? state === "paused" ? "Paused" : "Recording" : state === "ready" ? "Recording ready" : ""}</p>
        <div className="voice-wave my-8 w-full"><Waveform read={read} active={state === "recording"} /></div>
        <p className="font-mono text-[42px] font-light tabular-nums text-foreground">{String(Math.floor(seconds / 60)).padStart(2, "0")}<span className="text-muted-foreground">:</span>{String(seconds % 60).padStart(2, "0")}</p>
        <div className="voice-controls mt-10 flex h-24 shrink-0 items-center justify-center gap-7">
          {recording ? <>
            <Pressable aria-label={state === "paused" ? "Resume recording" : "Pause recording"} onClick={pause} className="grid size-13 place-items-center rounded-full bg-secondary">{state === "paused" ? <Play className="size-5" /> : <Pause className="size-5" />}</Pressable>
            <Pressable aria-label="Stop recording" onClick={() => void stop()} className="grid size-20 place-items-center rounded-full bg-primary text-primary-foreground"><Square className="size-6" fill="currentColor" /></Pressable>
          </> : <motion.div layout transition={spring.gentle}><Pressable aria-label={state === "ready" ? "Save recording" : "Start recording"} disabled={busy} onClick={state === "ready" ? save : () => void start()} className="grid size-22 place-items-center rounded-full bg-primary text-primary-foreground shadow-float">{state === "ready" || state === "saved" ? <Check className="size-8" /> : <Mic className="size-8" strokeWidth={1.7} />}</Pressable></motion.div>}
        </div>
        {state === "ready" && <div className="voice-playback mt-7 w-full"><audio aria-label="Listen to recording" controls src={audioUrl ?? ""} className="w-full" />{canTranscribe ? <Pressable onClick={transcribe} className="mt-3 w-full rounded-lg bg-secondary py-3 text-sm">Dictate reminder text</Pressable> : <div className="mt-3"><UpgradePrompt feature="voice-transcription" compact /></div>}<Pressable onClick={() => void navigate({ to: "/capture" })} className="mt-4 w-full py-2 text-sm text-muted-foreground">Add a written thought</Pressable></div>}
        {error && <p role="alert" className="mt-6 text-center text-sm text-bug">{error}</p>}
      </div>
      <p className="mx-auto mb-5 max-w-xs text-center text-xs leading-relaxed text-muted-foreground">{state === "ready" ? "Saved in on-device storage and synced privately to your Ember account when signed in." : "Your words have a place here."}</p>
    </Screen>
  );
}
