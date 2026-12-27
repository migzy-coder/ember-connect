import { createFileRoute, redirect } from "@tanstack/react-router";
import { pageHead } from "@/components/ember/meta";

export const Route = createFileRoute("/")({
  head: () => pageHead("Ember", "A personal place for the thoughts you want to keep."),
  beforeLoad: () => {
    throw redirect({ to: "/home", replace: true });
  },
});
