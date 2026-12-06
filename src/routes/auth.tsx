import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Logo } from "@/components/ember/Logo";
import { BackHeader, Screen } from "@/components/ember/Screen";
import { Pressable } from "@/components/ember/Pressable";
import { Segmented } from "@/components/ember/Segmented";
import { pageHead } from "@/components/ember/meta";
export const Route = createFileRoute("/auth")({ head: () => pageHead("Your account", "Preview your Ember account experience. Notes are kept on this device."), component: Auth });
function Auth() {
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const navigate = useNavigate();
  const submit = (e: FormEvent) => { e.preventDefault(); void navigate({ to: "/home" }); };
  return <Screen>
    <BackHeader title="" />
    <div className="mt-12"><Logo size="md" /><h1 className="mt-8 text-[32px] font-semibold">{mode === "signup" ? "A place of your own." : "Welcome back."}</h1><p className="mt-3 text-sm text-muted-foreground">Account connection is coming later. For now, your thoughts stay on this device.</p></div>
    <Segmented label="Account mode" value={mode} onChange={setMode} options={[{ id: "signup", label: "Sign up" }, { id: "login", label: "Log in" }]} className="mt-8" />
    <form onSubmit={submit} className="mt-6 flex flex-1 flex-col">
      <label className="text-sm text-muted-foreground">Email<input aria-label="Email" type="email" autoComplete="email" placeholder="you@example.com" className="mt-2 h-12 w-full rounded-xl bg-secondary px-4 text-base text-foreground outline-none focus:ring-1 focus:ring-ring" /></label>
      <label className="mt-4 text-sm text-muted-foreground">Password<input aria-label="Password" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} placeholder="Your password" className="mt-2 h-12 w-full rounded-xl bg-secondary px-4 text-base text-foreground outline-none focus:ring-1 focus:ring-ring" /></label>
      <Pressable type="button" disabled className="mt-5 h-12 rounded-xl border border-border text-sm text-muted-foreground opacity-50">Continue with Google · Not connected</Pressable>
      <Pressable type="submit" className="mt-auto rounded-xl bg-primary py-4 font-semibold text-primary-foreground">Continue on this device</Pressable>
    </form>
  </Screen>;
}
