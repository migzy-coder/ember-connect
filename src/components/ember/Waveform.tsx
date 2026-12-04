import { useEffect, useRef } from "react";

/** Bars drawn from the microphone's live level. Flat when silent or paused. */
export function Waveform({ read, active, bars = 32 }: { read: (n: number) => number[]; active: boolean; bars?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const nodes = Array.from(el.children) as HTMLElement[];
    const smooth = new Array<number>(bars).fill(0);
    let raf = 0;
    const tick = () => {
      const lv = read(bars / 2);
      for (let i = 0; i < bars; i++) {
        // Mirror around the centre so the loudest band sits in the middle.
        const half = bars / 2;
        const band = i < half ? half - 1 - i : i - half;
        const target = active ? (lv[band] ?? 0) : 0;
        smooth[i] = (smooth[i] ?? 0) + (target - (smooth[i] ?? 0)) * 0.35;
        const n = nodes[i];
        if (n) n.style.transform = `scaleY(${0.08 + (smooth[i] ?? 0) * 0.92})`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [read, active, bars]);
  return (
    <div ref={ref} aria-hidden className="flex h-28 items-center justify-center gap-[5px]">
      {Array.from({ length: bars }, (_, i) => (
        <span key={i} className="h-full w-[4px] origin-center rounded-full bg-foreground/85" style={{ transform: "scaleY(0.08)" }} />
      ))}
    </div>
  );
}
