import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SignIn, SignUp, useAuth, useClerk } from "@clerk/tanstack-react-start";
import { Logo } from "@/components/ember/Logo";
import { BackHeader, Screen } from "@/components/ember/Screen";
import { Segmented } from "@/components/ember/Segmented";
import { pageHead } from "@/components/ember/meta";
import { useLocale } from "@/lib/locale";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { redirect?: string; mode?: "signup" | "login" } => ({
    ...(typeof s["redirect"] === "string" && s["redirect"].startsWith("/") ? { redirect: s["redirect"] } : {}),
    ...(s["mode"] === "signup" || s["mode"] === "login" ? { mode: s["mode"] } : {}),
  }),
  head: () => pageHead("Your account", "Sign in or create your private Ember account."),
  component: Auth,
});

function Auth() {
  const { locale } = useLocale();
  const fr = locale === "fr";
  const { redirect = "/home", mode: searchMode } = Route.useSearch();
  const [mode, setMode] = useState<"signup" | "login">(
    searchMode ?? (redirect === "/capture" ? "signup" : "login"),
  );
  const configured = Boolean(import.meta.env["VITE_CLERK_PUBLISHABLE_KEY"]);

  useEffect(() => {
    if (searchMode) setMode(searchMode);
    else if (typeof window !== "undefined" && window.location.hash.includes("sign-up")) setMode("signup");
  }, [searchMode]);

  return (
    <Screen>
      <BackHeader title="" />
      <div className="mt-8">
        <Logo size="md" />
        <h1 className="mt-6 text-[32px] font-semibold">
          {redirect === "/capture"
            ? fr ? "Enregistrez votre pensée." : "Save your catch."
            : mode === "signup"
              ? fr ? "Créer votre compte." : "A place of your own."
              : fr ? "Bon retour." : "Welcome back."}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {fr
            ? "Pas besoin de compte Google : inscrivez-vous avec votre nom, e-mail et mot de passe, ou continuez avec Google."
            : "No Google account needed — create an account with your name, email, and password, or continue with Google."}
        </p>
      </div>
      <div className="mt-6">
        <Segmented<"signup" | "login">
          label={fr ? "Mode de connexion" : "Account mode"}
          value={mode}
          onChange={setMode}
          options={[
            { id: "login", label: fr ? "Connexion" : "Sign in" },
            { id: "signup", label: fr ? "Créer un compte" : "Create account" },
          ]}
        />
      </div>
      <div className="mt-6 flex justify-center pb-8">
        {configured ? (
          <ConfiguredAuth mode={mode} redirect={redirect} fr={fr} />
        ) : (
          <p className="rounded-xl border border-border p-4 text-sm text-muted-foreground">
            Authentication is not configured. Add the Clerk publishable key to this app build, then deploy the updated app.
          </p>
        )}
      </div>
    </Screen>
  );
}

function ConfiguredAuth({ mode, redirect, fr }: { mode: "signup" | "login"; redirect: string; fr: boolean }) {
  const { isLoaded, isSignedIn } = useAuth();
  const { signOut } = useClerk();
  if (isLoaded && isSignedIn) {
    return (
      <div className="w-full space-y-3 rounded-2xl border border-border bg-card p-5">
        <p className="font-medium">{fr ? "Vous êtes connecté." : "You’re signed in."}</p>
        <p className="text-sm text-muted-foreground">{fr ? "Vos pensées sont synchronisées sur vos appareils." : "Your thoughts sync across your devices."}</p>
        <a href={redirect} className="flex w-full justify-center rounded-xl bg-primary py-3 font-semibold text-primary-foreground">
          {redirect === "/capture" ? (fr ? "Continuer" : "Continue saving my catch") : (fr ? "Ouvrir mon espace" : "Open my workspace")}
        </a>
        <button
          type="button"
          onClick={() => void signOut({ redirectUrl: "/auth" })}
          className="flex w-full justify-center rounded-xl border border-border py-3 text-sm font-medium text-muted-foreground"
        >
          {fr ? "Déconnexion" : "Sign out"}
        </button>
      </div>
    );
  }
  return mode === "signup" ? (
    <SignUp routing="hash" signInUrl="/auth?mode=login" forceRedirectUrl={redirect} fallbackRedirectUrl={redirect} />
  ) : (
    <SignIn routing="hash" signUpUrl="/auth?mode=signup" forceRedirectUrl={redirect} fallbackRedirectUrl={redirect} />
  );
}
