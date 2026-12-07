import { EmberThinking } from "@/components/ember/EmberThinking";
import { createFileRoute } from "@tanstack/react-router";
import { Copy, Laptop, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { LargeTitle, Screen } from "@/components/ember/Screen";
import { AppMenu } from "@/components/ember/Menu";
import { Pressable } from "@/components/ember/Pressable";
import { pageHead } from "@/components/ember/meta";
import { createPairingCode } from "@/lib/platform";
import { copyText } from "@/lib/platform/clipboard";

export const Route = createFileRoute("/connect")({ head: () => pageHead("Your devices", "Keep Ember with you on your phone and prepare to connect your PC."), component: Connect });
function Connect() {
  const [pair, setPair] = useState<{ code: string; expiresAt: number } | null>(null);
  const [left, setLeft] = useState(0);
  const [copied, setCopied] = useState(false);
  const [making, setMaking] = useState(false);
  useEffect(() => {
    if (!pair) return;
    const timer = setInterval(() => { const seconds = Math.max(0, Math.ceil((pair.expiresAt - Date.now()) / 1000)); setLeft(seconds); if (!seconds) setPair(null); }, 1000);
    return () => clearInterval(timer);
  }, [pair]);
  return <Screen tabs>
    <LargeTitle title="Your devices" subtitle="A thought can travel with you" trailing={<AppMenu />} />
    <div className="my-10 flex items-center justify-center gap-6 text-sage"><Smartphone className="size-10" strokeWidth={1.2} /><span className="w-12 border-t border-dashed border-border" /><Laptop className="size-13" strokeWidth={1.2} /></div>
    <h2 className="text-center text-xl font-medium">Phone now. PC next.</h2><p className="mx-auto mt-3 max-w-xs text-center text-sm leading-relaxed text-muted-foreground">Your notes stay on this device. PC pairing will be available once your sync service is connected.</p>
    <AnimatePresence mode="wait">{pair ? <motion.div key={pair.code} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-7 text-center"><p className="text-xs text-muted-foreground">Preview pairing code</p><p className="mt-2 font-mono text-4xl font-light">{pair.code}</p><p className="mt-2 text-xs text-muted-foreground">Expires in {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</p><Pressable aria-label="Copy pairing code" onClick={() => void copyText(pair.code).then((ok) => setCopied(ok))} className="mx-auto mt-2 flex items-center gap-2 py-2 text-sm text-muted-foreground"><Copy className="size-3.5" />{copied ? "Copied" : "Copy"}</Pressable></motion.div> : making ? <motion.div key="making" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-7 flex flex-col items-center gap-2 text-xs text-muted-foreground"><EmberThinking size={40} />Creating a code…</motion.div> : <motion.div key="none" className="mt-8" />}</AnimatePresence>
    <Pressable disabled={making} onClick={() => { setMaking(true); setPair(null); setTimeout(() => { setPair(createPairingCode()); setLeft(300); setCopied(false); setMaking(false); }, 1200); }} className="mx-auto mt-5 rounded-xl bg-secondary px-5 py-3 text-sm font-medium">{pair ? "New preview code" : "Preview pairing"}</Pressable>
    <h2 className="mt-10 text-lg font-semibold">On this device</h2><div className="mt-3 flex items-center gap-3 border-y border-border py-4"><Smartphone className="size-5 text-muted-foreground" /><div><p className="text-sm font-medium">Ember on your phone</p><p className="mt-0.5 text-xs text-muted-foreground">Local notes · Not syncing</p></div></div>
    <p className="mt-8 text-xs leading-relaxed text-muted-foreground">On iPhone, open in Safari and choose Share → Add to Home Screen.</p>
  </Screen>;
}
