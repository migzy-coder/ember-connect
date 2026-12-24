import { AnimatePresence, motion, useDragControls, type PanInfo } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Pressable } from "./Pressable";
import { spring } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** Bottom sheet: springs up, dims the page, dismisses by swipe down, tapping the backdrop or Escape. */
export function Sheet({
  open,
  onClose,
  title,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  const drag = useDragControls();
  const dialog = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = requestAnimationFrame(() => dialog.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
      if (e.key !== "Tab") return;
      const items = dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input, textarea, [tabindex="0"]');
      const first = items?.[0]; const last = items?.[items.length - 1];
      if (!first || !last) { e.preventDefault(); return; }
      if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || document.activeElement === dialog.current)) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("keydown", onKey); document.body.style.overflow = previousOverflow; if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true }); };
  }, [open]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 90 || info.velocity.y > 500) onClose();
  };

  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50">
          <motion.div
            className="absolute inset-0 bg-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            ref={dialog}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={cn(
              "absolute inset-x-0 bottom-0 mx-auto flex max-h-[calc(90dvh-env(safe-area-inset-top))] max-w-md flex-col rounded-t-[28px] bg-popover text-popover-foreground shadow-float outline-none",
              "pb-[max(1.25rem,env(safe-area-inset-bottom))]",
              className,
            )}
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={spring.gentle}
            drag="y"
            dragListener={false}
            dragControls={drag}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.05, bottom: 0.8 }}
            onDragEnd={onDragEnd}
          >
            <div
              className="flex min-h-8 shrink-0 cursor-grab touch-none justify-center pt-2.5 pb-2"
              onPointerDown={(e) => drag.start(e)}
            >
              <span className="h-1.5 w-10 rounded-full bg-muted-foreground/35" />
            </div>
            {title && (
              <h2 className="touch-none px-6 pb-3 text-lg font-semibold" onPointerDown={(e) => drag.start(e)}>
                {title}
              </h2>
            )}
            <div className="min-h-0 overflow-y-auto overscroll-contain px-4">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>, document.body
  );
}

export function SheetAction({
  icon,
  label,
  hint,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  hint?: string;
  onClick: () => void;
}) {
  return (
    <Pressable
      type="button"
      whileTap={{ scale: 0.98 }}
      transition={spring.snappy}
      onClick={onClick}
      className="grid w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-4 rounded-2xl px-3 py-3 text-left active:bg-accent"
    >
      <span className="grid size-11 place-items-center rounded-full bg-secondary text-foreground">{icon}</span>
      <span className="min-w-0">
        <span className="block font-medium">{label}</span>
        {hint && <span className="block truncate text-sm text-muted-foreground">{hint}</span>}
      </span>
    </Pressable>
  );
}
