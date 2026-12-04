import type { NoteType } from "@/lib/notes-store";
import { cn } from "@/lib/utils";

const dot: Record<NoteType, string> = { idea: "bg-idea", bug: "bg-bug", other: "bg-other" };
export function TypeDot({ type, className }: { type: NoteType; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2 shrink-0 rounded-full", dot[type], className)} />;
}
