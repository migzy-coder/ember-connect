import { useEffect, useState } from "react";

export function StateAnimation({ kind, className = "" }: { kind: "not-found" | "loading"; className?: string }) {
  const [Player, setPlayer] = useState<typeof import("lottie-react").Lottie | null>(null);
  const src = kind === "not-found" ? "/animations/404.json" : "/animations/loading.json";
  useEffect(() => {
    let active = true;
    void import("lottie-react").then(({ Lottie }) => { if (active) setPlayer(() => Lottie); }).catch(() => {});
    return () => { active = false; };
  }, []);
  return Player ? <Player src={src} autoplay loop renderer="svg" aria-hidden="true" className={className} /> : <div aria-hidden="true" className={className} />;
}
