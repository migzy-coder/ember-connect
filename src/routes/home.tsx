import { createFileRoute, Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { Logo } from "@/components/ember/Logo";
import { AppMenu } from "@/components/ember/Menu";
import { Screen } from "@/components/ember/Screen";
import { pageHead } from "@/components/ember/meta";
import { useNotes } from "@/lib/notes-store";

export const Route = createFileRoute("/home")({
  head: () => pageHead("Home", "What is on your mind today?"),
  component: Home,
});

function Home() {
  const notes = useNotes();
  const open = notes.filter((n) => n.status !== "completed" && n.status !== "archived").length;
  return (
    <Screen className="px-6">
      <header className="mt-10 flex items-center justify-between">
        <Logo size="sm" className="-ml-2" />
        <AppMenu />
      </header>
      <p className="mt-1 text-sm text-cream">what is on your mind today?</p>
      <h1 className="mt-20 text-4xl font-semibold leading-tight text-cream">
        Your ideas deserve
        <br />a place.
      </h1>
      <p className="mt-2 max-w-xs text-cream/85">
        Capture your thoughts, save your ideas, and pick up right where you left off.
      </p>
      <Link to="/notes" className="mt-8 self-start rounded-full border border-border px-4 py-2 text-sm text-muted-foreground">
        {open} open {open === 1 ? "note" : "notes"} · View all
      </Link>
      <Link
        to="/capture"
        aria-label="New capture"
        className="mx-auto mt-auto grid h-18 w-21 place-items-center rounded-full bg-sage text-cream-foreground shadow-lg transition-transform active:scale-95"
      >
        <Plus className="size-10" strokeWidth={1.5} />
      </Link>
      <div className="mt-20 mb-6 h-px bg-foreground/80" />
    </Screen>
  );
}
