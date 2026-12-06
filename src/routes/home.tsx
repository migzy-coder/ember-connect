import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Bell, ChevronRight, Mic, PenLine } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { Logo } from "@/components/ember/Logo";
import { AppMenu } from "@/components/ember/Menu";
import { NoteRow } from "@/components/ember/NoteRow";
import { Screen } from "@/components/ember/Screen";
import { pageHead } from "@/components/ember/meta";
import { hasDraft } from "@/lib/draft";
import { listItem } from "@/lib/motion";
import { useNotes } from "@/lib/notes-store";

export const Route = createFileRoute("/home")({
  head: () => pageHead("Your workspace", "A quiet place for your ideas, recent captures and reminders."),
  component: Home,
});

function Home() {
  const notes = useNotes();
  const [draft, setDraft] = useState(false);
  const [greeting, setGreeting] = useState("Welcome back");
  const [date, setDate] = useState("");
  useEffect(() => {
    setDraft(hasDraft());
    const now = new Date();
    const hour = now.getHours();
    setGreeting(hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening");
    setDate(now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }));
  }, []);
  const recent = notes.filter((n) => n.status !== "archived").slice(0, 3);
  const reminders = notes.filter((n) => n.reminder && n.status !== "completed" && n.status !== "archived").sort((a, b) => (a.reminder?.at ?? "").localeCompare(b.reminder?.at ?? "")).slice(0, 2);
  const active = notes.filter((n) => n.status === "active" || n.status === "pending").length;
  return (
    <Screen tabs>
      <header className="mt-2 flex items-center justify-between">
        <Logo size="sm" />
        <AppMenu />
      </header>
      <div className="mt-9">
        <p className="mb-1 text-xs font-medium uppercase text-muted-foreground">{date || "Your personal workspace"}</p>
        <h1 className="text-[34px] font-semibold leading-tight">{greeting}<span className="text-sage">.</span></h1>
        <p className="mt-2 text-sm text-muted-foreground">A little space for what’s on your mind.</p>
      </div>
      <section className="mt-7 border-l-2 border-sage pl-4">
        <p className="flex items-center gap-2 text-xs font-medium uppercase text-sage">Welcome back <ArrowUpRight className="size-3.5" /></p>
        <Link to={draft ? "/capture" : "/categories"} search={draft ? {} : { status: "active" }} className="mt-1 flex items-center justify-between gap-3 py-1 active:opacity-60">
          <div className="min-w-0">
            <h2 className="text-lg font-medium">{draft ? "Your thought is still here" : "Pick up where you left off"}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{draft ? "Continue your unsaved draft" : `${active} thoughts waiting to become something.`}</p>
          </div>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
        </Link>
      </section>
      <div className="mt-6 grid grid-cols-2 gap-3">
        <Link to="/capture" className="flex items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-semibold text-primary-foreground active:scale-[0.98]">
          <PenLine className="size-4" /> Write a thought
        </Link>
        <Link to="/voice" className="flex items-center justify-center gap-2 rounded-xl bg-secondary py-3 text-sm font-medium active:scale-[0.98]">
          <Mic className="size-4" /> Record voice
        </Link>
      </div>
      <section className="mt-8">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Recent captures</h2>
          <Link to="/notes" className="flex items-center gap-0.5 py-2 text-xs text-muted-foreground">See all <ChevronRight className="size-3.5" /></Link>
        </div>
        <div className="divide-y divide-border">
          {recent.map((note, i) => <motion.div key={note.id} {...listItem(i)}><NoteRow note={note} /></motion.div>)}
          {!recent.length && <p className="py-6 text-sm text-muted-foreground">Your next idea starts here.</p>}
        </div>
      </section>
      {reminders.length > 0 && <section className="mt-7">
        <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><Bell className="size-4 text-sage" /> Reminders</h2>
        {reminders.map((n) => <Link key={n.id} to="/notes/$id" params={{ id: n.id }} className="flex items-center gap-3 border-t border-border py-3">
          <span className="h-8 w-0.5 rounded-full bg-other" />
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{n.title}</span><span className="block text-xs text-muted-foreground">{n.reminder && new Date(n.reminder.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })} · On your PC</span></span>
          <ChevronRight className="size-4 text-muted-foreground" />
        </Link>)}
      </section>}
    </Screen>
  );
}
