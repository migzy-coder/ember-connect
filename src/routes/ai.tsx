import { createFileRoute, Link } from "@tanstack/react-router";
import { useAuth } from "@clerk/tanstack-react-start";
import { Bell, Check, Send, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { EmberThinking } from "@/components/ember/EmberThinking";
import { Pressable } from "@/components/ember/Pressable";
import { LargeTitle, Screen } from "@/components/ember/Screen";
import { TypeDot } from "@/components/ember/TypeDot";
import { pageHead } from "@/components/ember/meta";
import { useLocale } from "@/lib/locale";
import { hydrateNoteMedia, notesService, useNotes, type Note, type NoteType, type ReminderRecurrence } from "@/lib/notes-store";
import { useMediaUrl } from "@/lib/media-store";
import { getLocalDevice, useCatchDevices } from "@/lib/platform/workspace";
import type { AiChatAction } from "@/lib/server/ai-chat";

interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  text: string;
  appliedSummary?: string;
  createdNoteId?: string;
}

export const Route = createFileRoute("/ai")({
  validateSearch: (s: Record<string, unknown>): { noteId?: string } =>
    typeof s["noteId"] === "string" && s["noteId"] ? { noteId: s["noteId"] } : {},
  head: () => pageHead("Ember AI", "Discuss your catches, analyze code or photos, and regulate reminders."),
  component: AiPage,
});

function buildRecurrence(freq?: string, interval?: number): ReminderRecurrence | undefined {
  if (freq !== "daily" && freq !== "weekly" && freq !== "monthly") return undefined;
  return { frequency: freq, interval: Math.max(1, interval ?? 1) };
}

const GUEST_AI_COUNT_KEY = "ember.guest-ai-count.v1";
const GUEST_ID_KEY = "ember.guest-id.v1";
const MAX_GUEST_AI_QUESTIONS = 4;

function getOrCreateGuestId(): string {
  try {
    const existing = localStorage.getItem(GUEST_ID_KEY);
    if (existing) return existing;
    const id = `g_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(GUEST_ID_KEY, id);
    return id;
  } catch {
    return "guest";
  }
}

function readGuestAiCount(): number {
  try {
    const raw = Number(localStorage.getItem(GUEST_AI_COUNT_KEY) || "0");
    return Number.isFinite(raw) && raw > 0 ? raw : 0;
  } catch {
    return 0;
  }
}

function AiPage() {
  const { locale } = useLocale();
  const fr = locale === "fr";
  const notes = useNotes();
  const devices = useCatchDevices();
  const initialNoteId = Route.useSearch().noteId ?? "";
  const [selectedId, setSelectedId] = useState<string>(initialNoteId);
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [guestCount, setGuestCount] = useState(0);
  const [guestLimitReached, setGuestLimitReached] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const selectedNote: Note | undefined = notes.find((n) => n.id === selectedId);
  const selectedPhotoUrl = useMediaUrl(selectedNote?.photoDataUrl);
  const auth = import.meta.env["VITE_CLERK_PUBLISHABLE_KEY"] ? useAuth() : null;
  const isSignedIn = Boolean(auth?.isSignedIn);

  useEffect(() => {
    if (isSignedIn) {
      setGuestLimitReached(false);
      return;
    }
    const count = readGuestAiCount();
    setGuestCount(count);
    setGuestLimitReached(count >= MAX_GUEST_AI_QUESTIONS);
  }, [isSignedIn]);

  useEffect(() => {
    if (initialNoteId) setSelectedId(initialNoteId);
  }, [initialNoteId]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  const applyAction = (action: AiChatAction): { summary?: string; createdId?: string } => {
    if (!action || action.kind === "none") return {};
    const localDev = getLocalDevice();
    const targetDevice = devices.find((d) => d.id === action.deviceId) ?? localDev;
    const recurrence = buildRecurrence(action.recurrenceFrequency, action.recurrenceInterval);

    if (action.kind === "create_note") {
      const title = action.title?.trim() || "New catch";
      const body = action.body?.trim() || title;
      const type: NoteType = action.type ?? "idea";
      const created = notesService.create({
        title,
        body,
        type,
        status: action.status ?? "active",
        targetDeviceIds: [targetDevice.id],
        ...(action.reminderAt && Number.isFinite(Date.parse(action.reminderAt))
          ? {
              reminder: {
                at: new Date(action.reminderAt).toISOString(),
                device: targetDevice.name,
                deviceId: targetDevice.id,
                ...(recurrence ? { recurrence } : {}),
              },
            }
          : {}),
      });
      setSelectedId(created.id);
      return {
        summary: fr ? `Nouvelle pensée créée : ${created.title}` : `Created catch: ${created.title}`,
        createdId: created.id,
      };
    }

    if (action.kind === "update_note" && selectedNote) {
      const patch: Partial<Omit<Note, "id">> = {};
      if (action.title) patch.title = action.title;
      if (action.body) patch.body = action.body;
      if (action.type) patch.type = action.type;
      if (action.status) patch.status = action.status;

      if (action.reminderAt && Number.isFinite(Date.parse(action.reminderAt))) {
        patch.reminder = {
          at: new Date(action.reminderAt).toISOString(),
          device: targetDevice.name,
          deviceId: action.deviceId ?? selectedNote.reminder?.deviceId ?? targetDevice.id,
          ...(recurrence ? { recurrence } : action.recurrenceFrequency === "none" ? {} : selectedNote.reminder?.recurrence ? { recurrence: selectedNote.reminder.recurrence } : {}),
        };
      } else if (recurrence && selectedNote.reminder) {
        patch.reminder = { ...selectedNote.reminder, recurrence };
      } else if (action.recurrenceFrequency === "none" && selectedNote.reminder) {
        const { recurrence: _r, ...rest } = selectedNote.reminder;
        patch.reminder = rest;
      }

      if (Object.keys(patch).length > 0) {
        notesService.update(selectedNote.id, patch);
        const parts: string[] = [];
        if (patch.title || patch.body) parts.push(fr ? "contenu" : "note");
        if (patch.type) parts.push(patch.type);
        if (patch.status) parts.push(patch.status);
        if (patch.reminder) parts.push(fr ? "rappel" : "reminder");
        return {
          summary: fr ? `Mis à jour (${parts.join(", ")})` : `Updated ${parts.join(", ")}`,
        };
      }
    }
    return {};
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || loading) return;
    if (!isSignedIn && (guestLimitReached || guestCount >= MAX_GUEST_AI_QUESTIONS)) {
      setGuestLimitReached(true);
      return;
    }
    setError("");
    if (!textOverride) setInput("");

    const userTurn: ChatTurn = { id: `u_${Date.now()}`, role: "user", text };
    const nextHistory = [...messages, userTurn];
    setMessages(nextHistory);
    setLoading(true);

    try {
      const token = auth ? await auth.getToken().catch(() => null) : null;
      const hydratedNote = selectedNote ? await hydrateNoteMedia(selectedNote) : null;
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(token ? { authorization: `Bearer ${token}` } : { "x-ember-guest": getOrCreateGuestId() }),
        },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          note: hydratedNote,
          nowIso: new Date().toISOString(),
          devices: devices.map((d) => ({ id: d.id, name: d.name, kind: d.kind })),
        }),
      });
      const result = (await response.json()) as { reply?: string; action?: AiChatAction; error?: string; guestLimitReached?: boolean };
      if (!response.ok || !result.reply) {
        if (result.guestLimitReached) {
          setGuestLimitReached(true);
          setGuestCount(MAX_GUEST_AI_QUESTIONS);
          try { localStorage.setItem(GUEST_AI_COUNT_KEY, String(MAX_GUEST_AI_QUESTIONS)); } catch { /* ignore */ }
        }
        throw new Error(result.error || (fr ? "Ember AI n’a pas pu répondre." : "Ember AI couldn’t respond right now."));
      }
      if (!isSignedIn) {
        const nextCount = guestCount + 1;
        setGuestCount(nextCount);
        setGuestLimitReached(nextCount >= MAX_GUEST_AI_QUESTIONS);
        try { localStorage.setItem(GUEST_AI_COUNT_KEY, String(nextCount)); } catch { /* ignore */ }
      }
      const applied = result.action ? applyAction(result.action) : {};
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: "assistant",
          text: result.reply!,
          ...(applied.summary ? { appliedSummary: applied.summary } : {}),
          ...(applied.createdId ? { createdNoteId: applied.createdId } : {}),
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : fr ? "Erreur de connexion à Ember AI." : "Could not reach Ember AI.");
    } finally {
      setLoading(false);
    }
  };

  const quickPrompts = selectedNote
    ? [
        fr ? "Analyse cette pensée et donne-moi des idées concrètes" : "Analyze this catch and give me concrete ideas",
        fr ? "Découpe ceci en prochaines étapes" : "Break this down into next steps",
        fr ? "Rappelle-moi demain à 09:00" : "Remind me tomorrow at 09:00",
        fr ? "Répète ce rappel chaque jour" : "Make this reminder repeat daily",
      ]
    : [
        fr ? "Aide-moi à structurer une nouvelle idée" : "Help me brainstorm a new idea",
        fr ? "Crée un rappel pour demain matin à 09:00" : "Create a catch and remind me tomorrow at 9am",
      ];

  return (
    <Screen tabs className="flex flex-col">
      <LargeTitle
        title="Ember AI"
        subtitle={fr ? "Analysez vos pensées, images et réglez vos rappels." : "Analyze catches, code or photos, and regulate reminders."}
      />

      <div className="mb-3 space-y-2">
        <label className="block text-xs font-medium text-muted-foreground">
          {fr ? "Pensée sélectionnée" : "Talking about"}
          <select
            aria-label={fr ? "Choisir une pensée" : "Select a catch"}
            value={selectedId}
            onChange={(e) => {
              setSelectedId(e.target.value);
              setMessages([]);
              setError("");
            }}
            className="mt-1 h-11 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground"
          >
            <option value="">{fr ? "Nouvelle discussion / Nouvelle pensée" : "New topic / Create a new catch"}</option>
            {notes
              .filter((n) => n.status !== "archived")
              .map((n) => (
                <option key={n.id} value={n.id}>
                  {n.title || "Untitled"} ({n.type})
                </option>
              ))}
          </select>
        </label>

        {selectedNote && (
          <Link
            to="/notes/$id"
            params={{ id: selectedNote.id }}
            className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 text-xs"
          >
            <TypeDot type={selectedNote.type} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-foreground">{selectedNote.title}</p>
              {selectedNote.reminder && (
                <p className="mt-0.5 flex items-center gap-1 text-muted-foreground">
                  <Bell className="size-3 text-sage" />
                  {new Date(selectedNote.reminder.at).toLocaleString()}
                  {selectedNote.reminder.recurrence
                    ? ` · every ${selectedNote.reminder.recurrence.interval} ${selectedNote.reminder.recurrence.frequency}`
                    : ""}
                </p>
              )}
            </div>
            {selectedPhotoUrl && (
              <img src={selectedPhotoUrl} alt="" className="size-10 rounded-lg object-cover" />
            )}
          </Link>
        )}
      </div>

      <div ref={listRef} className="min-h-48 flex-1 space-y-3 overflow-y-auto pb-4">
        {!isSignedIn && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-secondary/50 px-3 py-2 text-xs text-muted-foreground">
            <span>
              {guestLimitReached
                ? (fr ? "Limite gratuite atteinte (4/4)" : "Free preview used (4/4)")
                : (fr ? `${Math.max(0, MAX_GUEST_AI_QUESTIONS - guestCount)} question(s) IA gratuite(s) restante(s)` : `${Math.max(0, MAX_GUEST_AI_QUESTIONS - guestCount)} free AI question${MAX_GUEST_AI_QUESTIONS - guestCount === 1 ? "" : "s"} left`)}
            </span>
            <Link to="/auth" search={{ redirect: "/ai" }} className="shrink-0 font-semibold text-foreground underline underline-offset-2">
              {fr ? "Connexion" : "Sign in"}
            </Link>
          </div>
        )}

        {!messages.length && (
          <div className="rounded-2xl border border-border bg-card/80 p-5">
            <div className="flex items-center gap-2.5">
              <div className="grid size-9 place-items-center rounded-xl bg-secondary text-sage">
                <Sparkles className="size-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">{fr ? "Discutez avec Ember AI" : "Ask Ember AI anything"}</p>
                <p className="text-xs text-muted-foreground">{fr ? "Idées, code, photos ou réglages de rappels." : "Analyze catches, code, or regulate your reminders."}</p>
              </div>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              {fr ? "Suggestions rapides :" : "Try asking:"}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={!isSignedIn && guestLimitReached}
                  onClick={() => void sendMessage(prompt)}
                  className="rounded-full border border-border bg-secondary/70 px-3 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-secondary disabled:opacity-40"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div
            key={m.id}
            className={
              m.role === "user"
                ? "ml-auto max-w-[85%] rounded-2xl bg-primary px-4 py-2.5 text-sm text-primary-foreground"
                : "mr-auto max-w-[90%] space-y-2 rounded-2xl border border-border bg-card px-4 py-3 text-sm text-foreground"
            }
          >
            <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
            {m.appliedSummary && (
              <div className="flex items-center gap-1.5 border-t border-border pt-2 text-xs font-medium text-sage">
                <Check className="size-3.5" />
                <span>{m.appliedSummary}</span>
                {m.createdNoteId && (
                  <Link to="/notes/$id" params={{ id: m.createdNoteId }} className="ml-auto underline">
                    {fr ? "Ouvrir" : "Open"}
                  </Link>
                )}
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div role="status" className="mr-auto flex items-center gap-2.5 rounded-2xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
            <EmberThinking size={20} />
            <span>{fr ? "Ember réfléchit…" : "Ember is thinking…"}</span>
          </div>
        )}
        {error && (
          <p role="alert" className="text-xs text-bug">
            {error}
          </p>
        )}
        {!isSignedIn && guestLimitReached && (
          <div className="rounded-2xl border border-border bg-card p-4 text-sm">
            <p className="font-semibold text-foreground">
              {fr ? "Continuez avec un compte Ember" : "Sign in to keep chatting"}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {fr
                ? "Vous avez utilisé vos 4 questions gratuites. Créez un compte pour continuer avec Ember AI et synchroniser vos pensées sur votre PC."
                : "You’ve used your 4 free AI questions. Sign in or create an account to keep chatting and sync your catches to your PC."}
            </p>
            <Link
              to="/auth"
              search={{ redirect: "/ai" }}
              className="mt-3 inline-flex min-h-10 items-center justify-center rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
            >
              {fr ? "Créer un compte / Connexion" : "Sign in / Create account"}
            </Link>
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage();
        }}
        className="mt-2 flex items-center gap-2 border-t border-border pt-3"
      >
        <input
          value={input}
          disabled={!isSignedIn && guestLimitReached}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            !isSignedIn && guestLimitReached
              ? fr ? "Connectez-vous pour continuer avec Ember AI…" : "Sign in to continue chatting with Ember AI…"
              : selectedNote
                ? fr ? "Discutez de cette pensée ou modifiez le rappel…" : "Ask about this catch or adjust its reminder…"
                : fr ? "Parlez d’une idée, collez du code ou créez un rappel…" : "Talk through an idea, paste code, or create a catch…"
          }
          className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-card px-3 text-sm text-foreground outline-none disabled:opacity-50"
        />
        <Pressable
          type="submit"
          disabled={!input.trim() || loading || (!isSignedIn && guestLimitReached)}
          aria-label={fr ? "Envoyer" : "Send"}
          className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground disabled:opacity-40"
        >
          <Send className="size-4" />
        </Pressable>
      </form>
    </Screen>
  );
}
