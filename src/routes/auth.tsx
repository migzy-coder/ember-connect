import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { SignIn, SignUp, useAuth } from "@clerk/tanstack-react-start";
import { Logo } from "@/components/ember/Logo";
import { BackHeader, Screen } from "@/components/ember/Screen";
import { pageHead } from "@/components/ember/meta";
export const Route = createFileRoute("/auth")({ head: () => pageHead("Your account", "Sign in or create your private Ember account."), component: Auth });
function Auth() {
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const configured = Boolean(import.meta.env["VITE_CLERK_PUBLISHABLE_KEY"]);
  return <Screen>
    <BackHeader title="" />
    <div className="mt-12"><Logo size="md" /><h1 className="mt-8 text-[32px] font-semibold">{mode === "signup" ? "A place of your own." : "Welcome back."}</h1><p className="mt-3 text-sm text-muted-foreground">Sign in with Google or your email using the secure Ember account flow.</p></div>
    <div className="mt-8 flex gap-4 text-sm"><button onClick={() => setMode("signup")} className={mode === "signup" ? "font-semibold" : "text-muted-foreground"}>Create account</button><button onClick={() => setMode("login")} className={mode === "login" ? "font-semibold" : "text-muted-foreground"}>Sign in</button></div>
    <div className="mt-6 flex justify-center">{configured ? <ConfiguredAuth mode={mode} /> : <p className="rounded-xl border border-border p-4 text-sm text-muted-foreground">Authentication is not configured. Add the Clerk publishable key to this app build, then deploy the updated app.</p>}</div>
  </Screen>;
}

function ConfiguredAuth({ mode }: { mode: "signup" | "login" }) {
  const { isLoaded, isSignedIn } = useAuth();
  if (isLoaded && isSignedIn) return <div className="w-full rounded-2xl border border-border bg-card p-5"><p className="font-medium">You’re already signed in.</p><p className="mt-2 text-sm text-muted-foreground">Your thoughts are ready in your workspace.</p><a href="/home" className="mt-5 flex w-full justify-center rounded-xl bg-primary py-3 font-semibold text-primary-foreground">Open my workspace</a></div>;
  return mode === "signup" ? <SignUp routing="hash" signInUrl="/auth#sign-in" signUpForceRedirectUrl="/home" signInForceRedirectUrl="/home" /> : <SignIn routing="hash" signUpUrl="/auth#sign-up" forceRedirectUrl="/home" fallbackRedirectUrl="/home" signUpForceRedirectUrl="/home" />;
}
