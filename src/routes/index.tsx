import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/ember/Logo";
import { Screen } from "@/components/ember/Screen";
import { pageHead } from "@/components/ember/meta";

export const Route = createFileRoute("/")({
  head: () => pageHead("Welcome", "Ember keeps your ideas and bugs safe until you're back at your computer."),
  component: Welcome,
});

function Welcome() {
  return (
    <Screen className="relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 size-56 rounded-full border-[12px] border-cream/90" />
      <div className="mt-36 flex flex-col items-center text-center">
        <Logo size="lg" />
        <p className="mt-10 text-xl font-semibold leading-snug text-cream">
          Your Thoughts,
          <br />
          Never lost
        </p>
      </div>
      <Link
        to="/auth"
        className="mt-auto mb-10 flex items-center justify-between rounded-full bg-cream py-2.5 pl-10 pr-2.5 text-2xl font-bold text-cream-foreground"
      >
        GET STARTED
        <span className="grid size-11 place-items-center rounded-full bg-cream-foreground text-cream">
          <ArrowRight className="size-6" strokeWidth={3} />
        </span>
      </Link>
    </Screen>
  );
}
