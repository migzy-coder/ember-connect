import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@clerk/tanstack-react-start";
import { Check, MessageSquareHeart, Mic, Send, Square, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BackHeader, LargeTitle, Screen } from "@/components/ember/Screen";
import { Pressable } from "@/components/ember/Pressable";
import { pageHead } from "@/components/ember/meta";
import { useLocale } from "@/lib/locale";
import { createWebRecorder, type AudioRecorder } from "@/lib/platform";
import { getLocalDevice } from "@/lib/platform/workspace";

export const Route = createFileRoute("/feedback")({
  head: () => pageHead("Send feedback", "Share a text comment or voice note about Ember."),
  component: FeedbackPage,
});

function FeedbackPage() {
  const { locale } = useLocale();
  const fr = locale === "fr";
  const auth = import.meta.env["VITE_CLERK_PUBLISHABLE_KEY"] ? useAuth() : null;

  const [message, setMessage] = useState("");
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [audioDataUrl, setAudioDataUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const recorder = useRef<AudioRecorder | null>(null);

  useEffect(() => () => recorder.current?.cancel(), []);
  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [recording]);

  const startVoice = async () => {
    setError("");
    setSent(false);
    try {
      recorder.current = createWebRecorder();
      await recorder.current.start();
      setSeconds(0);
      setRecording(true);
    } catch {
      recorder.current?.cancel();
      setError(fr ? "Micro indisponible. Vérifiez les permissions." : "Microphone unavailable. Check browser permissions.");
    }
  };

  const stopVoice = async () => {
    try {
      const blob = await recorder.current?.stop();
      setRecording(false);
      if (!blob || !blob.size) return;
      const url = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      setAudioDataUrl(url);
    } catch {
      setRecording(false);
      setError(fr ? "Impossible d’enregistrer le vocal." : "Could not save voice recording.");
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() && !audioDataUrl) {
      setError(fr ? "Écrivez un message ou enregistrez un vocal." : "Write a comment or record a voice note.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const token = auth ? await auth.getToken().catch(() => null) : null;
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          message: message.trim(),
          audioDataUrl,
          deviceKind: getLocalDevice().kind,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || (fr ? "Envoi impossible." : "Could not send feedback."));
      }
      setSent(true);
      setMessage("");
      setAudioDataUrl("");
    } catch (err) {
      setError(err instanceof Error ? err.message : fr ? "Envoi impossible." : "Could not send feedback.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen>
      <BackHeader to="/profile" backLabel={fr ? "Profil" : "Profile"} title={fr ? "Avis" : "Feedback"} />
      <LargeTitle
        title={fr ? "Votre avis compte" : "Share feedback"}
        subtitle={fr ? "Envoyez un commentaire écrit ou un message vocal directement à l’équipe." : "Send a written comment or voice note directly to the Ember team."}
      />

      {sent && (
        <div role="status" className="mb-5 flex items-center gap-3 rounded-2xl border border-sage/40 bg-card p-4 text-sm text-foreground">
          <Check className="size-5 shrink-0 text-sage" />
          <span>{fr ? "Merci ! Votre retour a bien été envoyé." : "Thank you! Your feedback has been sent."}</span>
        </div>
      )}

      <form onSubmit={(e) => void submit(e)} className="space-y-4 pb-10">
        <label className="block text-sm font-medium">
          {fr ? "Commentaire écrit" : "Written comment"}
          <textarea
            rows={5}
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              setSent(false);
            }}
            placeholder={fr ? "Qu’est-ce qui fonctionne bien ou devrait être amélioré ?" : "What’s working well, or what should we improve?"}
            className="mt-2 w-full rounded-2xl border border-border bg-card p-4 text-sm text-foreground outline-none placeholder:text-muted-foreground/60"
          />
        </label>

        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <MessageSquareHeart className="size-4 text-sage" />
              <span>{fr ? "Commentaire vocal (optionnel)" : "Voice comment (optional)"}</span>
            </div>
            {recording ? (
              <Pressable onClick={() => void stopVoice()} className="inline-flex items-center gap-2 rounded-xl bg-bug px-3.5 py-2 text-xs font-semibold text-white">
                <Square className="size-3.5 fill-current" />
                {fr ? `Arrêter (${seconds}s)` : `Stop (${seconds}s)`}
              </Pressable>
            ) : (
              <Pressable onClick={() => void startVoice()} className="inline-flex items-center gap-2 rounded-xl bg-secondary px-3.5 py-2 text-xs font-semibold text-foreground">
                <Mic className="size-3.5 text-sage" />
                {audioDataUrl ? (fr ? "Réenregistrer" : "Re-record") : (fr ? "Enregistrer" : "Record voice")}
              </Pressable>
            )}
          </div>

          {audioDataUrl && (
            <div className="mt-3 flex items-center gap-2">
              <audio controls src={audioDataUrl} className="h-10 flex-1" />
              <button
                type="button"
                aria-label={fr ? "Supprimer l’audio" : "Remove audio"}
                onClick={() => setAudioDataUrl("")}
                className="grid size-10 shrink-0 place-items-center rounded-xl border border-border text-muted-foreground hover:text-bug"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          )}
        </div>

        {error && <p role="alert" className="text-xs text-bug">{error}</p>}

        <Pressable
          type="submit"
          disabled={submitting || recording || (!message.trim() && !audioDataUrl)}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3.5 text-sm font-semibold text-primary-foreground disabled:opacity-40"
        >
          <Send className="size-4" />
          {submitting ? (fr ? "Envoi…" : "Sending…") : (fr ? "Envoyer mon avis" : "Send feedback")}
        </Pressable>
      </form>
    </Screen>
  );
}
