import { useEffect, useRef } from "react";

/** "Ember is thinking" — the question mark writes itself and sparks. Sizes 20 / 28 / 40 / 56. */
export function EmberThinking({ size = 28, className }: { size?: 20 | 28 | 40 | 56; className?: string }) {
  const host = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let destroy: (() => void) | undefined;
    let dead = false;
    void import("@/lib/anim/ember-anim.js").then(({ inline }) => {
      if (!dead && host.current) destroy = inline(host.current, { size }).destroy;
    });
    return () => { dead = true; destroy?.(); };
  }, [size]);
  return <span ref={host} className={className} style={{ display: "inline-flex", minHeight: size }} />;
}
