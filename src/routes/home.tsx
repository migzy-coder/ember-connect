import { createFileRoute, Link } from "@tanstack/react-router";
import { Bell, ChevronRight, Plus } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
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
  const [notificationStatus, setNotificationStatus] = useState<NotificationPermission | "unsupported">("default");
  useEffect(() => setNotificationStatus(typeof Notification === "undefined" ? "unsupported" : Notification.permission), []);
  const upcoming = notes
    .filter((note) => note.reminder && note.status !== "completed" && note.status !== "archived")
    .sort((a, b) => (a.reminder?.at ?? "").localeCompare(b.reminder?.at ?? ""))[0];
  const recent = notes.filter((note) => note.status !== "archived" && note.status !== "completed").slice(0, 3);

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
      {recent.length > 0 && <section className="mt-8">
        <div className="mb-2 flex items-center justify-between"><h2 className="text-lg font-semibold">{fr ? 'Récent' : 'Recent'}</h2><Link to="/notes" className="flex min-h-11 items-center gap-1 text-sm text-muted-foreground">{fr ? 'Toutes les pensées' : 'All catches'} <ChevronRight className="size-4" /></Link></div>
        <div className="space-y-2"><AnimatePresence initial={false}>{recent.map((note, index) => <motion.div layout key={note.id} {...listItem(index)} exit={{ opacity: 0, x: 60, height: 0, overflow: "hidden" }} transition={{ duration: 0.24 }}><NoteRow note={note} /></motion.div>)}</AnimatePresence></div>
      </section>}
      {!recent.length && <p className="mt-8 text-center text-sm text-muted-foreground">{fr ? 'Vos pensées apparaîtront ici.' : 'Your catches will appear here.'}</p>}
    </Screen>
  );
}
