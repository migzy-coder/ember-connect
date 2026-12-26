import { useRef } from "react";
import { Link } from "@tanstack/react-router";
import { Archive, Bell, Check, Lightbulb, Bug, Bookmark, Laptop, Smartphone } from "lucide-react";
import { animate, motion, useMotionValue, useTransform, type PanInfo } from "motion/react";
import { toast } from "sonner";
import { useMediaUrl } from "@/lib/media-store";
import { formatWhen, notesService, type Note } from "@/lib/notes-store";
import { haptic } from "@/lib/platform";
import { spring } from "@/lib/motion";
import { typeLabel } from "./NoteBadges";
import { cn } from "@/lib/utils";

/** List row: swipe right to complete, left to archive. */
export function NoteRow({ note, meta }: { note: Note; meta?: string }) {
  const x = useMotionValue(0);
  const doneOpacity = useTransform(x, [0, 80], [0, 1]);
  const archOpacity = useTransform(x, [-80, 0], [1, 0]);
  const dragged = useRef(false);
  const photoUrl = useMediaUrl(note.photoDataUrl);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const dx = info.offset.x;
    if (dx > 90) {
      haptic("success");
      const prevStatus = note.status;
      const nextStatus = prevStatus === "completed" ? "active" : "completed";
      void animate(x, nextStatus === "completed" ? 360 : 0, { duration: 0.22 }).then(() => {
        if (nextStatus === "completed") notesService.complete(note.id);
        else notesService.update(note.id, { status: "active" });
      });
      toast(nextStatus === "completed" ? "Marked done" : "Reopened", {
        action: {
          label: "Undo",
          onClick: () => notesService.update(note.id, { status: prevStatus }),
        },
      });
      return;
    } else if (dx < -90) {
      haptic("success");
      const prevStatus = note.status;
      const nextStatus = prevStatus === "archived" ? "active" : "archived";
      void animate(x, -360, { duration: 0.22 }).then(() => {
        notesService.update(note.id, { status: nextStatus });
      });
      toast(nextStatus === "archived" ? "Archived" : "Restored", {
        action: {
          label: "Undo",
          onClick: () => notesService.update(note.id, { status: prevStatus }),
        },
      });
      return;
    }
    void animate(x, 0, spring.snappy);
  };

  const preview = note.body && note.body !== note.title ? note.body : "";
  const done = note.status === "completed";
  const Icon = note.type === "idea" ? Lightbulb : note.type === "bug" ? Bug : Bookmark;

  return (
    <div className="relative overflow-hidden rounded-lg">
      <motion.div style={{ opacity: doneOpacity }} className="absolute inset-y-0 left-0 flex items-center gap-2 pl-5 text-sm font-medium text-idea">
        <Check className="size-5" /> {done ? "Reopen" : "Done"}
      </motion.div>
      <motion.div style={{ opacity: archOpacity }} className="absolute inset-y-0 right-0 flex items-center gap-2 pr-5 text-sm font-medium text-muted-foreground">
        {note.status === "archived" ? "Restore" : "Archive"} <Archive className="size-5" />
      </motion.div>
      <motion.div
        layout
        transition={spring.gentle}
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.5}
        style={{ x }}
        onPointerDown={() => (dragged.current = false)}
        onDragStart={() => (dragged.current = true)}
        onDragEnd={onDragEnd}
        className={cn("relative touch-pan-y rounded-lg border", `catch-${note.type}`)}
      >
        <Link
          to="/notes/$id"
          params={{ id: note.id }}
          draggable={false}
          onClick={(e) => {
            if (dragged.current) e.preventDefault();
          }}
          className="block p-4 transition-opacity active:opacity-60"
        >
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3">
            <p className={done ? "break-words font-semibold text-muted-foreground line-through decoration-1" : "break-words font-semibold"}>{note.title}</p>
            <span className="shrink-0 text-xs text-muted-foreground">{meta ?? formatWhen(note.createdAt).split(" · ")[0]}</span>
          </div>
          {preview && <p className="mt-0.5 line-clamp-2 text-sm leading-snug text-muted-foreground">{preview}</p>}
          {photoUrl && <img src={photoUrl} alt="Attached catch" className="mt-3 h-32 w-full rounded object-cover" />}
          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Icon className="size-3.5" /> {typeLabel[note.type]}
            {note.status !== "active" && <span className="capitalize">· {note.status}</span>}
            {note.audioDataUrl && <span>· Voice</span>}
            {note.photoDataUrl && <span>· Photo</span>}
            {note.attachment && <span>· File</span>}
          </p>
          {note.reminder && <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground"><Bell className="size-3" /><span className="min-w-0 truncate">{new Date(note.reminder.at).toLocaleDateString()} · {note.reminder.device}</span></p>}
          <div className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">{(note.targetDeviceIds ?? ['phone']).includes('phone') && <Smartphone className="size-3" />}{note.targetDeviceIds?.some(id => id !== 'phone') && <Laptop className="size-3" />}</div>
        </Link>
      </motion.div>
    </div>
  );
}
