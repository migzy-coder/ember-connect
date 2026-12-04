import type { NoteStatus, NoteType } from "@/lib/notes-store";
import { cn } from "@/lib/utils";

export const typeLabel: Record<NoteType, string> = { idea: "Idea", bug: "Bug", other: "Other" };
export const typeText: Record<NoteType, string> = { idea: "text-idea", bug: "text-bug", other: "text-other" };

const statusStyle: Record<NoteStatus, string> = {
  completed: "bg-idea/25 text-idea",
  pending: "bg-bug/25 text-bug",
  archived: "bg-muted-foreground/40 text-foreground",
  active: "bg-status-active/30 text-status-active",
};

export function StatusBadge({ status }: { status: NoteStatus }) {
  return (
    <span className={cn("inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase", statusStyle[status])}>
      {status}
    </span>
  );
}
