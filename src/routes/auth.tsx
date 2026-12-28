import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth, useClerk, useSignIn, useSignUp } from "@clerk/tanstack-react-start";
import { Logo } from "@/components/ember/Logo";
import { BackHeader, Screen } from "@/components/ember/Screen";
import { Pressable } from "@/components/ember/Pressable";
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

function extractClerkError(err: unknown, fallback: string): string {
  if (err && typeof err === "object" && "errors" in err) {
    const errors = (err as { errors?: Array<{ longMessage?: string; message?: string }> }).errors;
    const msg = errors?.[0]?.longMessage || errors?.[0]?.message;
    if (msg) return msg;
  }
  return err instanceof Error ? err.message : fallback;
}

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
              ? fr ? "Créer votre compte." : "Create your account."
              : fr ? "Bon retour." : "Welcome back."}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {fr
            ? "Pas besoin de compte Google : inscrivez-vous avec votre nom, e-mail et mot de passe, ou continuez avec Google."
            : "No Google account needed — sign up with your name, email, and password, or continue with Google."}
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
      <div className="mt-6 pb-8">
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
  const { signUp } = useSignUp();
  const { signIn } = useSignIn();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setError("");
    setVerifying(false);
    setCode("");
  }, [mode]);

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

  const handleGoogle = async () => {
    setError("");
    try {
      const { error: ssoErr } = await signIn.sso({
        strategy: "oauth_google",
        redirectUrl: redirect,
        redirectCallbackUrl: "/auth",
      });
      if (ssoErr) setError(extractClerkError(ssoErr, fr ? "Connexion Google impossible." : "Could not start Google sign-in."));
    } catch (err) {
      setError(extractClerkError(err, fr ? "Connexion Google impossible." : "Could not start Google sign-in."));
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) { setError(fr ? "Entrez votre nom." : "Enter your name."); return; }
    if (!email.trim()) { setError(fr ? "Entrez votre e-mail." : "Enter your email."); return; }
    if (password.length < 8) { setError(fr ? "Mot de passe : 8 caractères minimum." : "Password must be at least 8 characters."); return; }
    setSubmitting(true);
    setError("");
    try {
      const [firstName, ...rest] = cleanName.split(/\s+/);
      const lastName = rest.join(" ");
      const { error: createErr } = await signUp.password({
        firstName: firstName ?? cleanName,
        ...(lastName ? { lastName } : {}),
        emailAddress: email.trim(),
        password,
      });
      if (createErr) {
        setError(extractClerkError(createErr, fr ? "Impossible de créer le compte." : "Could not create your account."));
        return;
      }
      if (signUp.status === "complete") {
        await signUp.finalize({ navigate: async () => { window.location.assign(redirect); } });
        return;
      }
      const { error: sendErr } = await signUp.verifications.sendEmailCode();
      if (sendErr) {
        setError(extractClerkError(sendErr, fr ? "Impossible d’envoyer le code." : "Could not send verification code."));
        return;
      }
      setVerifying(true);
    } catch (err) {
      setError(extractClerkError(err, fr ? "Impossible de créer le compte." : "Could not create your account."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const { error: verifyErr } = await signUp.verifications.verifyEmailCode({ code: code.trim() });
      if (verifyErr) {
        setError(extractClerkError(verifyErr, fr ? "Code invalide ou expiré." : "Invalid or expired verification code."));
        return;
      }
      if (signUp.status === "complete") {
        await signUp.finalize({ navigate: async () => { window.location.assign(redirect); } });
        return;
      }
      setError(fr ? "Vérification supplémentaire requise." : "Additional verification is required.");
    } catch (err) {
      setError(extractClerkError(err, fr ? "Vérification impossible." : "Verification failed."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const { error: signInErr } = await signIn.password({
        emailAddress: email.trim(),
        password,
      });
      if (signInErr) {
        setError(extractClerkError(signInErr, fr ? "E-mail ou mot de passe incorrect." : "Incorrect email or password."));
        return;
      }
      if (signIn.status === "complete") {
        await signIn.finalize({ navigate: async () => { window.location.assign(redirect); } });
        return;
      }
      setError(fr ? "Vérification supplémentaire requise." : "Additional verification is required.");
    } catch (err) {
      setError(extractClerkError(err, fr ? "E-mail ou mot de passe incorrect." : "Incorrect email or password."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
      {verifying ? (
        <form onSubmit={(e) => void handleVerify(e)} className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {fr ? `Entrez le code envoyé à ${email}` : `Enter the verification code sent to ${email}`}
          </p>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={fr ? "Code à 6 chiffres" : "6-digit code"}
            className="h-12 w-full rounded-xl border border-border bg-background px-3 text-base text-foreground outline-none"
          />
          {error && <p role="alert" className="text-xs text-bug">{error}</p>}
          <Pressable type="submit" disabled={submitting || !code.trim()} className="w-full rounded-xl bg-primary py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50">
            {submitting ? (fr ? "Vérification…" : "Verifying…") : (fr ? "Confirmer mon compte" : "Verify & continue")}
          </Pressable>
        </form>
      ) : mode === "signup" ? (
        <form onSubmit={(e) => void handleSignUp(e)} className="space-y-3">
          <label className="block text-xs font-medium text-muted-foreground">
            {fr ? "Nom complet" : "Full name"}
            <input
              type="text"
              autoComplete="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={fr ? "Votre nom" : "Your name"}
              className="mt-1 h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none"
            />
          </label>
          <label className="block text-xs font-medium text-muted-foreground">
            {fr ? "Adresse e-mail" : "Email"}
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1 h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none"
            />
          </label>
          <label className="block text-xs font-medium text-muted-foreground">
            {fr ? "Mot de passe" : "Password"}
            <input
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={fr ? "8 caractères minimum" : "At least 8 characters"}
              className="mt-1 h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none"
            />
          </label>
          {error && <p role="alert" className="text-xs text-bug">{error}</p>}
          <Pressable type="submit" disabled={submitting} className="w-full rounded-xl bg-primary py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50">
            {submitting ? (fr ? "Création…" : "Creating account…") : (fr ? "Créer mon compte" : "Create account")}
          </Pressable>
        </form>
      ) : (
        <form onSubmit={(e) => void handleSignIn(e)} className="space-y-3">
          <label className="block text-xs font-medium text-muted-foreground">
            {fr ? "Adresse e-mail" : "Email"}
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1 h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none"
            />
          </label>
          <label className="block text-xs font-medium text-muted-foreground">
            {fr ? "Mot de passe" : "Password"}
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none"
            />
          </label>
          {error && <p role="alert" className="text-xs text-bug">{error}</p>}
          <Pressable type="submit" disabled={submitting} className="w-full rounded-xl bg-primary py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50">
            {submitting ? (fr ? "Connexion…" : "Signing in…") : (fr ? "Se connecter" : "Sign in")}
          </Pressable>
        </form>
      )}

      <div className="relative py-1 text-center text-xs text-muted-foreground">
        <span className="bg-card px-2">{fr ? "ou" : "or"}</span>
      </div>
      <Pressable
        onClick={() => void handleGoogle()}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-secondary/60 py-3 text-sm font-medium text-foreground"
      >
        {fr ? "Continuer avec Google" : "Continue with Google"}
      </Pressable>
    </div>
  );
}
