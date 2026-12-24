import { useEffect, useRef, useState } from "react";
import { Download, X } from "lucide-react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
const DISMISSED = "ember.install-prompt-dismissed.v1";

export function InstallPrompt() {
  const installEvent = useRef<InstallEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);
  const [help, setHelp] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || ("standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    if (standalone) { setInstalled(true); return; }
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
    try { if (localStorage.getItem(DISMISSED) !== "1") setVisible(true); } catch { setVisible(true); }
    const onPrompt = (event: Event) => { event.preventDefault(); installEvent.current = event as InstallEvent; setVisible(true); };
    const onInstalled = () => { setInstalled(true); setVisible(false); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  if (!visible || installed) return null;
  const install = async () => {
    if (!installEvent.current) { setHelp(true); return; }
    await installEvent.current.prompt();
    const choice = await installEvent.current.userChoice;
    installEvent.current = null;
    if (choice.outcome === "accepted") { setInstalled(true); setVisible(false); }
  };
  const dismiss = () => { try { localStorage.setItem(DISMISSED, "1"); } catch { /* Keep dismissible for this session. */ } setVisible(false); };

  return <aside className="mt-4 rounded-xl border border-border bg-secondary/60 px-3 py-2" aria-label="Install Ember">
    <div className="flex min-h-11 items-center gap-2"><Download className="size-4 shrink-0 text-sage" /><p className="min-w-0 flex-1 truncate text-xs font-medium">Add Ember to your home screen</p><button onClick={() => void install()} className="min-h-9 shrink-0 rounded-lg px-2 text-xs font-semibold text-sage">{installEvent.current ? "Install" : "How to"}</button><button aria-label="Dismiss install suggestion" onClick={dismiss} className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground"><X className="size-4" /></button></div>
    {help && <p className="pb-2 pl-6 text-xs leading-relaxed text-muted-foreground">{ios ? "In Safari, tap Share, then Add to Home Screen." : "Open your browser menu and choose Install app or Add to Home screen."}</p>}
  </aside>;
}
