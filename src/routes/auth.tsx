import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { SignIn, SignUp, useAuth, useClerk } from "@clerk/tanstack-react-start";
import { Logo } from "@/components/ember/Logo";
import { BackHeader, Screen } from "@/components/ember/Screen";
import { pageHead } from "@/components/ember/meta";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { redirect?: string } =>
    typeof s["redirect"] === "string" && s["redirect"].startsWith("/") ? { redirect: s["redirect"] } : {},
  head: () => pageHead("Your account", "Sign in or create your private Ember account."),
  component: Auth,
});

function Auth() {
  const redirect = Route.useSearch().redirect ?? "/home";
  const [mode, setMode] = useState<"signup" | "login">(redirect === "/capture" ? "signup" : "login");
  const configured = Boolean(import.meta.env["VITE_CLERK_PUBLISHABLE_KEY"]);
  return (
    <Screen>
      <BackHeader title="" />
      <div className="mt-12">
        <Logo size="md" />
        <h1 className="mt-8 text-[32px] font-semibold">
          {redirect === "/capture" ? "Save your catch." : mode === "signup" ? "A place of your own." : "Welcome back."}
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          {redirect === "/capture"
            ? "Create an account or sign in to keep your catch and sync it across your devices."
            : "Sign in with Google or your email using the secure Ember account flow."}
        </p>
      </div>
      <div className="mt-8 flex gap-4 text-sm">
        <button onClick={() => setMode("signup")} className={mode === "signup" ? "font-semibold" : "text-muted-foreground"}>Create account</button>
        <button onClick={() => setMode("login")} className={mode === "login" ? "font-semibold" : "text-muted-foreground"}>Sign in</button>
      </div>
      <div className="mt-6 flex justify-center">
        {configured ? (
          <ConfiguredAuth mode={mode} redirect={redirect} />
        ) : (
          <p className="rounded-xl border border-border p-4 text-sm text-muted-foreground">
            Authentication is not configured. Add the Clerk publishable key to this app build, then deploy the updated app.
          </p>
        )}
      </div>
    </Screen>
  );
}

function ConfiguredAuth({ mode, redirect }: { mode: "signup" | "login"; redirect: string }) {
  const { isLoaded, isSignedIn } = useAuth();
  const { signOut } = useClerk();
  if (isLoaded && isSignedIn) {
    return (
      <div className="w-full space-y-3 rounded-2xl border border-border bg-card p-5">
        <p className="font-medium">You’re signed in.</p>
        <p className="text-sm text-muted-foreground">Your thoughts sync across your devices.</p>
        <a href={redirect} className="flex w-full justify-center rounded-xl bg-primary py-3 font-semibold text-primary-foreground">
          {redirect === "/capture" ? "Continue saving my catch" : "Open my workspace"}
        </a>
        <button
          type="button"
          onClick={() => void signOut({ redirectUrl: "/auth" })}
          className="flex w-full justify-center rounded-xl border border-border py-3 text-sm font-medium text-muted-foreground"
        >
          Sign out
        </button>
      </div>
    );
  }
  return mode === "signup" ? (
    <SignUp routing="hash" signInUrl="/auth#sign-in" forceRedirectUrl={redirect} fallbackRedirectUrl={redirect} />
  ) : (
    <SignIn routing="hash" signUpUrl="/auth#sign-up" forceRedirectUrl={redirect} fallbackRedirectUrl={redirect} />
  );
}
