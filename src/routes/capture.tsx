import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Bell, Mic, Square, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BackHeader, Screen } from "@/components/ember/Screen";
import { typeLabel } from "@/components/ember/NoteBadges";
import { pageHead } from "@/components/ember/meta";
import { guessType, notesService, type NoteType } from "@/lib/notes-store";
import { createWebRecorder, type AudioRecorder } from "@/lib/platform";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/capture")({
  head: () => pageHead("New capture", "Save an idea, a bug or a thought in seconds."),
  component: Capture,
});

const types: NoteType[] = ["idea", "bug", "other"];

function Capture() {
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<NoteType | null>(null);
  const [remind, setRemind] = useState(false);
  const [remindAt, setRemindAt] = useState("21:00");
  const [recState, setRecState] = useState<"idle" | "recording" | "saved" | "failed">("idle");
  const [seconds, setSeconds] = useState(0);
  const [audio, setAudio] = useState<string | null>(null);
  const recRef = useRef<AudioRecorder | null>(null);

  const type = picked ?? guessType(text);

  useEffect(() => {
    if (recState !== "recording") return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [recState]);

  const startRec = async () => {
    try {
      recRef.current = createWebRecorder();
      await recRef.current.start();
      setSeconds(0);
      setRecState("recording");
    } catch {
      setRecState("failed");
    }
  };
  const stopRec = async () => {
    const blob = await recRef.current?.stop();
    if (!blob) return;
    const reader = new FileReader();
    reader.onload = () => setAudio(String(reader.result));
    reader.readAsDataURL(blob);
    setRecState("saved");
  };
  const cancelRec = () => {
    recRef.current?.cancel();
    setRecState("idle");
    setAudio(null);
  };

  const canSave = text.trim().length > 0 || audio !== null;
  const save = () => {
    const body = text.trim();
    const firstLine = body.split("\n")[0] ?? "";
    const note = notesService.create({
      title: firstLine.slice(0, 60) || "Voice note",
      body: body || "Voice note — transcription coming soon.",
      type,
      ...(audio ? { audioDataUrl: audio } : {}),
      ...(remind ? { reminder: { at: todayAt(remindAt), device: "PC" } } : {}),
    });
    void navigate({ to: "/notes/$id", params: { id: note.id } });
  };

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");

  return (
    <Screen>
      <BackHeader title="New capture" />
      <textarea
        autoFocus
        aria-label="Your note"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="What's on your mind?"
        className="min-h-48 w-full resize-none rounded-2xl bg-cream p-5 text-base text-cream-foreground placeholder:text-cream-foreground/50 outline-hidden focus:ring-3 focus:ring-ring"
      />

      <div className="mt-5 flex items-center gap-3 rounded-2xl bg-card p-3">
        {recState === "recording" ? (
          <>
            <span className="size-3 animate-pulse rounded-full bg-bug" />
            <span className="flex-1 font-mono text-foreground">Recording… {mm}:{ss}</span>
            <button onClick={cancelRec} aria-label="Cancel recording" className="grid size-10 place-items-center rounded-full bg-secondary text-foreground">
              <X className="size-5" />
            </button>
            <button onClick={() => void stopRec()} aria-label="Stop recording" className="grid size-10 place-items-center rounded-full bg-cream text-cream-foreground">
              <Square className="size-4" fill="currentColor" />
            </button>
          </>
        ) : (
          <>
            <button onClick={() => void startRec()} aria-label="Record voice note" className="grid size-11 place-items-center rounded-full bg-cream text-cream-foreground">
              <Mic className="size-5" />
            </button>
            <span className="flex-1 text-sm text-muted-foreground">
              {recState === "saved" && `Voice note saved (${mm}:${ss})`}
              {recState === "failed" && "Ember needs your microphone to record. Allow it in your settings."}
              {recState === "idle" && "Tap to record a voice note"}
            </span>
            {recState === "saved" && (
              <button onClick={cancelRec} className="text-sm text-muted-foreground underline">Remove</button>
            )}
          </>
        )}
      </div>
      {audio && <audio controls src={audio} className="mt-3 w-full" />}

      <p className="mt-6 mb-2 text-sm text-muted-foreground">{picked ? "Category" : "Ember thinks this is"}</p>
      <div className="flex rounded-xl bg-sage p-1">
        {types.map((t) => (
          <button
            key={t}
            onClick={() => setPicked(t)}
            className={cn(
              "flex-1 rounded-lg py-2 text-sm font-semibold",
              type === t ? "bg-background text-foreground" : "text-cream-foreground",
            )}
          >
            {typeLabel[t]}
          </button>
        ))}
      </div>

      <label className="mt-5 flex items-center gap-3 rounded-2xl bg-card p-4 text-foreground">
        <Bell className="size-5 text-cream" />
        <span className="flex-1 text-sm">Remind me on my PC</span>
        <input type="checkbox" checked={remind} onChange={(e) => setRemind(e.target.checked)} className="size-5 accent-[var(--cream)]" />
      </label>
      {remind && (
        <div className="mt-2 flex items-center gap-3 px-4 text-sm text-muted-foreground">
          Remind me at
          <input
            type="time"
            aria-label="Reminder time"
            value={remindAt}
            onChange={(e) => setRemindAt(e.target.value)}
            className="rounded-lg bg-cream px-2 py-1 text-cream-foreground"
          />
          on my PC
        </div>
      )}

      <button
        disabled={!canSave}
        onClick={save}
        className="mt-auto mb-4 h-13 rounded-full bg-cream text-lg font-bold uppercase text-cream-foreground disabled:opacity-40 pt-0"
      >
        Save
      </button>
    </Screen>
  );
}

function todayAt(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date();
  d.setHours(h ?? 21, m ?? 0, 0, 0);
  return d.toISOString();
}
