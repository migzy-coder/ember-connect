import { useEffect, useState } from "react";
import { Check, FileText, UploadCloud } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

/** Upload reference adapted to Ember's colours; progress indicates local attachment saving. */
export function FileUploadAnimation({ name, onDone }: { name: string; onDone: () => void }) {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const start = performance.now();
    let frame = 0;
    const tick = (time: number) => {
      const t = Math.min(1, (time - start) / 2200);
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      setProgress(Math.round(eased * 100));
      if (t < 1) frame = requestAnimationFrame(tick);
      else window.setTimeout(onDone, 450);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); };
  }, [onDone]);

  const done = progress === 100;
  const extension = name.includes(".") ? name.split(".").pop()?.slice(0, 5).toUpperCase() : "FILE";
  return <div className="fixed inset-0 z-[70] grid place-items-center bg-background/75 px-5 backdrop-blur-sm" role="status" aria-live="polite">
    <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-float">
      <div className="relative mx-auto flex h-32 w-full max-w-[320px] items-center">
        <div className="relative h-16 w-full overflow-hidden rounded-full border border-sage/40 bg-secondary">
          <motion.div className="absolute inset-y-0 left-0 rounded-full bg-sage/20" animate={{ width: `${progress}%` }} transition={{ duration: 0.15 }} />
          <div className="absolute inset-0 flex items-center justify-center gap-3 px-4">
            <motion.span animate={{ opacity: done ? 0 : 1, x: done ? 20 : 0 }} className="grid size-8 shrink-0 place-items-center text-sage"><UploadCloud className="size-6" /></motion.span>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{done ? "File attached" : name}</span>
            <AnimatePresence mode="wait"><motion.span key={done ? "check" : "percent"} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} className="shrink-0 text-sm font-semibold tabular-nums text-muted-foreground">{done ? <Check className="size-5 text-sage" /> : `${progress}%`}</motion.span></AnimatePresence>
          </div>
        </div>
        <motion.div className="absolute left-1/2 top-1/2 grid h-[78px] w-[62px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-lg border border-border bg-background shadow-float" animate={{ x: done ? 0 : [90, 30, -35, 5, -75, 0], y: done ? 0 : [-12, -26, 10, 15, -8, 0], rotate: done ? 0 : [6, -7, 5, 8, -5, 0], opacity: done ? 0 : [0.4, 1, 1, 1, 0.8, 0] }} transition={{ duration: 2.2, ease: "easeInOut" }}>
          <FileText className="size-7 text-muted-foreground" /><span className="absolute bottom-2 rounded bg-bug px-1.5 py-0.5 text-[9px] font-bold text-white">{extension}</span>
        </motion.div>
      </div>
      <p className="mt-2 truncate text-center text-sm font-medium">{done ? "Ready to remind you" : "Adding file to your reminder…"}</p>
      <p className="mt-1 text-center text-xs text-muted-foreground">Saved on this device</p>
    </div>
  </div>;
}
