import { useEffect, useState } from "react";
/** Keeps the capture toolbar above the real software keyboard; desktop remains at zero. */
export function useKeyboardViewport() {
  const [viewportSize, setViewportSize] = useState<{ height: number; top: number } | null>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    const resize = () => setViewportSize({ height: viewport?.height ?? window.innerHeight, top: viewport?.offsetTop ?? 0 });
    viewport?.addEventListener("resize", resize);
    viewport?.addEventListener("scroll", resize);
    window.addEventListener("resize", resize);
    resize();
    return () => { viewport?.removeEventListener("resize", resize); viewport?.removeEventListener("scroll", resize); window.removeEventListener("resize", resize); };
  }, []);
  return viewportSize;
}
