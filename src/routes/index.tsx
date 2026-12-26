import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { motion } from "motion/react";
import { Logo } from "@/components/ember/Logo";
import { Screen } from "@/components/ember/Screen";
import { pageHead } from "@/components/ember/meta";

export const Route = createFileRoute("/")({
  head: () => pageHead("Welcome", "A personal place for the thoughts you want to keep."),
  component: Welcome,
});

function Welcome() {
  return (
    <Screen>
      <div className="flex flex-1 flex-col justify-center px-2">
        <Logo size="lg" />
        <motion.h1
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.4 }}
          className="mt-12 text-[42px] font-medium leading-[1.12]"
        >
          A thought.<br />A spark.<br /><span className="text-sage">A place to keep it.</span>
        </motion.h1>
        <p className="mt-6 max-w-64 text-base leading-relaxed text-muted-foreground">
          The ideas that find you deserve somewhere to stay.
        </p>
      </div>
      <Link
        to="/home"
        className="mb-4 flex items-center justify-between rounded-xl bg-primary px-5 py-4 font-semibold text-primary-foreground active:opacity-80"
      >
        Make room for your thoughts <ArrowRight className="size-5" />
      </Link>
    </Screen>
  );
}
