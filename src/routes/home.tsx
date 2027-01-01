import { createFileRoute, Link } from "@tanstack/react-router";
import { useAuth } from "@clerk/tanstack-react-start";
import { Bell, ChevronRight, Laptop, NotebookPen, Plus, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { EmptyState } from "@/components/ember/EmptyState";
import { InstallPrompt } from "@/components/ember/InstallPrompt";
import { Logo } from "@/components/ember/Logo";
import { AppMenu } from "@/components/ember/Menu";
import { NoteRow } from "@/components/ember/NoteRow";
import { LargeTitle, Screen } from "@/components/ember/Screen";
import { pageHead } from "@/components/ember/meta";
import { listItem } from "@/lib/motion";
import { useNotes } from "@/lib/notes-store";
import { requestNotificationPermission } from "@/lib/reminder-runtime";
import { useLocale } from "@/lib/locale";

export const Route = createFileRoute("/home")({
  head: () => pageHead("Your reminders", "A simple place to keep the things you want to remember."),
  component: Home,
});

function Home() {
  const { locale } = useLocale();
  const fr = locale === "fr";
  const notes = useNotes();
  const auth = import.meta.env["VITE_CLERK_PUBLISHABLE_KEY"] ? useAuth() : null;
  const [notificationStatus, setNotificationStatus] = useState<NotificationPermission | "unsupported">("default");
  const [syncPromptDismissed, setSyncPromptDismissed] = useState(true);
  useEffect(() => {
    setNotificationStatus(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
    try {
      setSyncPromptDismissed(localStorage.getItem("ember.guest-sync-dismissed.v1") === "1");
    } catch {
      setSyncPromptDismissed(false);
    }
  }, []);
  const now = Date.now();
  const upcoming = notes
    .filter((note) => !note.readAt && note.reminder && note.status !== "completed" && note.status !== "archived" && Date.parse(note.reminder.at) > now)
    .sort((a, b) => Date.parse(a.reminder!.at) - Date.parse(b.reminder!.at))[0];
  const missed = notes
    .filter((note) => note.reminder && note.status !== "completed" && note.status !== "archived" && Date.parse(note.reminder.at) <= now)
    .sort((a, b) => Date.parse(b.reminder!.at) - Date.parse(a.reminder!.at));
  const recent = notes.filter((note) => !note.readAt && note.status !== "archived" && note.status !== "completed").slice(0, 3);
  const readCount = notes.filter((note) => Boolean(note.readAt)).length;
  const showGuestSyncBanner = Boolean(auth?.isLoaded && !auth.isSignedIn && notes.length > 0 && !syncPromptDismissed);

  return (
    <Screen tabs>
      <header className="mt-2 flex items-center justify-between">
        <Logo size="sm" />
        <div className="flex items-center gap-2"><Link to="/auth" className="rounded-lg border border-border px-3 py-2 text-xs font-medium">{fr ? 'Connecter mes appareils' : 'Connect devices'}</Link><AppMenu /></div>
      </header>
      <LargeTitle title={fr ? "Gardez-le en tête." : "Keep it in mind."} subtitle={fr ? "Un espace simple pour vos rappels." : "A simple place for your reminders."} />
      <InstallPrompt />
      <Link to="/capture" className="mt-2 flex min-h-14 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-4 font-semibold text-primary-foreground active:scale-[0.98]">
        <Plus className="size-5" /> {fr ? "Noter une pensée" : "Make a catch"}
      </Link>
      {notificationStatus !== "granted" && notificationStatus !== "unsupported" && <button onClick={() => { void requestNotificationPermission().then(setNotificationStatus).catch(() => setNotificationStatus("denied")); }} disabled={notificationStatus === "denied"} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 text-sm text-muted-foreground disabled:opacity-70">
        <Bell className="size-4" />{notificationStatus === "denied" ? (fr ? 'Autorisez les notifications dans les réglages' : 'Allow notifications in device settings') : (fr ? 'Activer les alertes de rappel' : 'Turn on reminder alerts')}
      </button>}
      {upcoming && <section className="mt-7">
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">{fr ? 'À venir' : 'Coming up'}</h2>
        <Link to="/notes/$id" params={{ id: upcoming.id }} className="flex items-center gap-3 rounded-xl bg-card p-4 active:scale-[0.99]">
          <Bell className="size-5 shrink-0 text-sage" />
          <span className="min-w-0 flex-1"><span className="block truncate font-medium">{upcoming.title}</span><span className="mt-1 block text-xs text-muted-foreground">{upcoming.reminder && new Date(upcoming.reminder.at).toLocaleString()}</span></span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
        </Link>
      </section>}
      {missed.length > 0 && <section className="mt-6">
        <h2 className="mb-2 text-sm font-medium text-bug">{fr ? `Manqués (${missed.length})` : `Missed (${missed.length})`}</h2>
        <div className="space-y-2">
          {missed.slice(0, 5).map((note) => (
            <Link key={note.id} to="/notes/$id" params={{ id: note.id }} className="flex items-center gap-3 rounded-xl border border-bug/25 bg-card p-3.5 active:scale-[0.99]">
              <Bell className="size-4 shrink-0 text-bug" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{note.title}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{note.reminder && new Date(note.reminder.at).toLocaleString()}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </Link>
          ))}
        </div>
      </section>}
      {showGuestSyncBanner && (
        <div className="mt-5 flex items-start gap-3 rounded-2xl border border-border bg-card p-4">
          <Laptop className="mt-0.5 size-5 shrink-0 text-sage" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{fr ? "Retrouvez vos pensées sur PC" : "Use your catches on PC too"}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {fr
                ? "Vos pensées sont sur cet appareil. Connectez-vous pour les synchroniser avec votre ordinateur."
                : "Your catches are saved on this device. Sign in to sync them to your Windows PC."}
            </p>
            <Link to="/auth" className="mt-2.5 inline-flex rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">
              {fr ? "Connecter mon compte" : "Sign in to sync"}
            </Link>
          </div>
          <button
            type="button"
            aria-label={fr ? "Ignorer" : "Dismiss"}
            onClick={() => {
              setSyncPromptDismissed(true);
              try { localStorage.setItem("ember.guest-sync-dismissed.v1", "1"); } catch { /* ignore */ }
            }}
            className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
      )}
      {recent.length > 0 && <section className="mt-8">
        <div className="mb-2 flex items-center justify-between"><h2 className="text-lg font-semibold">{fr ? 'Récent' : 'Recent'}</h2><Link to="/notes" className="flex min-h-11 items-center gap-1 text-sm text-muted-foreground">{fr ? 'Toutes les pensées' : 'All catches'} <ChevronRight className="size-4" /></Link></div>
        <div className="space-y-2"><AnimatePresence initial={false}>{recent.map((note, index) => <motion.div layout key={note.id} {...listItem(index)} exit={{ opacity: 0, x: 60, height: 0, overflow: "hidden" }} transition={{ duration: 0.24 }}><NoteRow note={note} /></motion.div>)}</AnimatePresence></div>
      </section>}
      {!recent.length && !upcoming && (
        <EmptyState
          icon={<NotebookPen className="size-5" />}
          title={fr ? "Aucune pensée non lue" : "No unread catches"}
          description={
            fr
              ? "Notez une idée, un bug ou une note vocale — les pensées ouvertes vont dans Pensées lues."
              : "Jot down an idea, bug, or voice note — opened catches move to Read catches."
          }
          action={{ label: fr ? "Noter une pensée" : "Make your first catch", to: "/capture" }}
        />
      )}
      {readCount > 0 && (
        <Link
          to="/read"
          className="mt-5 flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground hover:text-foreground"
        >
          <span>{fr ? `Pensées lues (${readCount})` : `Read catches (${readCount})`}</span>
          <ChevronRight className="size-4" />
        </Link>
      )}
    </Screen>
  );
}
