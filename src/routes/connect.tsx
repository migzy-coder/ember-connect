import { createFileRoute } from "@tanstack/react-router";
import { Laptop, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { BackHeader, Screen } from "@/components/ember/Screen";
import { pageHead } from "@/components/ember/meta";
import { createPairingCode } from "@/lib/platform";

export const Route = createFileRoute("/connect")({
  head: () => pageHead("Connect to PC", "Pair your phone with Ember on your computer."),
  component: Connect,
});

function Connect() {
  const [pair, setPair] = useState<{ code: string; expiresAt: number } | null>(null);
  const [left, setLeft] = useState(0);

  useEffect(() => {
    if (!pair) return;
    const t = setInterval(() => {
      const s = Math.max(0, Math.round((pair.expiresAt - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) setPair(null);
    }, 1000);
    return () => clearInterval(t);
  }, [pair]);

  const newCode = () => {
    const p = createPairingCode();
    setPair(p);
    setLeft(300);
  };

  return (
    <Screen>
      <BackHeader title="Connect to PC" />
      <div className="flex items-center justify-center gap-6 py-6 text-cream">
        <Smartphone className="size-12" />
        <span className="h-px w-16 border-t-2 border-dashed border-cream/60" />
        <Laptop className="size-14" />
      </div>
      <p className="text-center text-muted-foreground">
        Open Ember on your computer, choose <span className="text-foreground">Add a phone</span>, and enter this code.
      </p>
      <div className="mt-8 rounded-2xl bg-cream p-6 text-center text-cream-foreground">
        {pair ? (
          <>
            <p className="font-mono text-4xl font-bold tracking-[0.3em]">{pair.code}</p>
            <p className="mt-2 text-sm">Expires in {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</p>
          </>
        ) : (
          <p className="text-sm">Get a one-time code to link this phone.</p>
        )}
      </div>
      <button onClick={newCode} className="mt-6 h-13 rounded-full bg-cream text-lg font-bold uppercase text-cream-foreground">
        {pair ? "New code" : "Get code"}
      </button>
      <h2 className="mt-10 mb-3 font-semibold text-foreground">My devices</h2>
      <div className="flex items-center gap-3 rounded-md bg-surface p-4">
        <Smartphone className="size-5 text-cream" />
        <div className="flex-1">
          <p className="text-sm font-semibold text-foreground">This phone</p>
          <p className="text-xs text-muted-foreground">Connected · syncing turns on once your PC app is linked</p>
        </div>
      </div>
      <p className="mt-auto pt-10 pb-2 text-center text-xs text-muted-foreground">
        On iPhone: open Ember in Safari, tap Share, then “Add to Home Screen”.
      </p>
    </Screen>
  );
}
