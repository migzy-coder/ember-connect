import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Logo } from "@/components/ember/Logo";
import { Screen } from "@/components/ember/Screen";
import { pageHead } from "@/components/ember/meta";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/auth")({
  head: () => pageHead("Sign up", "Create your Ember account or log in."),
  component: Auth,
});

const field =
  "h-13 w-full rounded-full bg-cream px-6 text-center text-sm text-cream-foreground placeholder:uppercase placeholder:text-cream-foreground/60 outline-hidden focus:ring-3 focus:ring-ring";

function Auth() {
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const navigate = useNavigate();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void navigate({ to: "/home" });
  };
  return (
    <Screen>
      <div className="mt-28 flex justify-center">
        <Logo size="lg" />
      </div>
      <div className="mt-14 flex items-center justify-between px-2">
        {(["signup", "login"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={cn("text-cream", mode === m ? "text-2xl font-extrabold" : "text-base")}
          >
            {m === "signup" ? "Sign Up" : "Log In"}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="mt-8 flex flex-1 flex-col">
        <div className="space-y-5">
          <input aria-label="Email or username" placeholder="Enter your email or username" className={field} />
          <input aria-label="Password" type="password" placeholder="Enter your password" className={field} />
        </div>
        <div className="mx-auto my-6 h-px w-3/5 bg-foreground/80" />
        <button
          type="button"
          onClick={() => void navigate({ to: "/home" })}
          className="flex h-13 items-center justify-center gap-3 rounded-full bg-secondary text-sm uppercase text-muted-foreground"
        >
          <GoogleIcon /> Continue with Google
        </button>
        <button type="submit" className="mt-auto mb-6 h-13 rounded-full bg-cream text-xl font-bold uppercase text-cream-foreground">
          {mode === "signup" ? "Sign Up" : "Log In"}
        </button>
      </form>
    </Screen>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="size-7" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
