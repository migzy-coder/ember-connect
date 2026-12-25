import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { Camera, Home, Mic, NotebookPen, PenLine, Plus, Sparkles, UserRound } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { hasDraft } from "@/lib/draft";
import { spring } from "@/lib/motion";
import { haptic } from "@/lib/platform";
import { cn } from "@/lib/utils";
import { Sheet, SheetAction } from "./Sheet";
import { Pressable } from "./Pressable";
import { useLocale } from "@/lib/locale";

const tabs = [
  { to: "/home", label: "Home", icon: Home },
  { to: "/notes", label: "Catches", icon: NotebookPen },
  { to: "/ai", label: "AI", icon: Sparkles },
  { to: "/profile", label: "Profile", icon: UserRound },
] as const;

export const TAB_PATHS = tabs.map((t) => t.to as string);

export function TabBar() {
  const { locale } = useLocale();
  const fr = locale === "fr";
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const go = (to: "/capture" | "/voice", photo = false) => {
    setOpen(false);
    if (photo) void navigate({ to: "/capture", search: { photo: true } });
    else void navigate({ to });
  };
  const left = tabs.slice(0, 2);
  const right = tabs.slice(2);
  const draft = open && hasDraft();

  const item = (t: (typeof tabs)[number]) => {
    const on = pathname === t.to || pathname.startsWith(`${t.to}/`);
    const Icon = t.icon;
    return (
      <Link
        key={t.to}
        to={t.to}
        onClick={() => haptic()}
        aria-current={on ? "page" : undefined}
        className={cn("relative flex flex-1 flex-col items-center gap-0.5 py-1.5 text-[10px] font-medium transition-colors", on ? "text-foreground" : "text-muted-foreground")}
      >
        {on && <motion.span layoutId="tab-pill" transition={spring.indicator} className="absolute inset-x-1.5 inset-y-0 rounded-2xl bg-accent" />}
        <Icon className="relative size-[22px]" strokeWidth={on ? 2.2 : 1.8} />
        <span className="relative">{fr ? ({ Home: 'Accueil', Catches: 'Pensées', AI: 'IA', Profile: 'Profil' } as const)[t.label] : t.label}</span>
      </Link>
    );
  };

  return (
    <>
      <nav
        aria-label={fr ? "Navigation principale" : "Main"}
        className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <div className="flex items-center rounded-[26px] border border-border bg-glass px-1.5 py-1.5 shadow-float backdrop-blur-2xl">
          {left.map(item)}
          <Pressable
            type="button"
            aria-label="Capture"
            whileTap={{ scale: 0.9 }}
            transition={spring.snappy}
            onClick={() => {
              setOpen(true);
            }}
            className="mx-3 grid size-13 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground shadow-float"
          >
            <motion.span animate={{ rotate: open ? 45 : 0 }} transition={spring.snappy}>
              <Plus className="size-6" strokeWidth={2.4} />
            </motion.span>
          </Pressable>
          {right.map(item)}
        </div>
      </nav>
      <Sheet open={open} onClose={() => setOpen(false)} title={fr ? "Ajouter" : "Capture"}>
        <div className="flex flex-col gap-1 pb-2">
          <SheetAction icon={<PenLine className="size-5" />} label={draft ? (fr ? "Continuer le brouillon" : "Continue your draft") : (fr ? "Écrire" : "Write")} hint={draft ? (fr ? "Votre note non enregistrée vous attend" : "Your unsaved note is waiting") : (fr ? "Écrivez une pensée, une idée ou un problème" : "Type a thought, idea or bug")} onClick={() => go("/capture")} />
          <SheetAction icon={<Mic className="size-5" />} label={fr ? "Voix" : "Voice"} hint={fr ? "Parlez, Ember garde l’enregistrement" : "Speak it — Ember keeps the recording"} onClick={() => go("/voice")} />
          <SheetAction icon={<Camera className="size-5" />} label={fr ? "Photo" : "Photo catch"} hint={fr ? "Une capture ou une photo avec votre contexte" : "A screenshot or photo, with your context"} onClick={() => go("/capture", true)} />
        </div>
      </Sheet>
    </>
  );
}
