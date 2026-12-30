import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCheck, Clock, ShieldCheck, Trash2 } from "lucide-react";
import { EmptyState } from "@/components/ember/EmptyState";
import { BackHeader, LargeTitle, Screen } from "@/components/ember/Screen";
import { TypeDot } from "@/components/ember/TypeDot";
import { pageHead } from "@/components/ember/meta";
import { useLocale } from "@/lib/locale";
import { formatWhen, notesService, READ_INACTIVITY_MS, useNotes } from "@/lib/notes-store";

export const Route = createFileRoute("/read")({
  head: () => pageHead("Read catches", "Catches you have opened on desktop or mobile."),
  component: ReadCatches,
});

function formatRemaining(lastOpenedIso: string, fr: boolean): string {
  const remaining = READ_INACTIVITY_MS - (Date.now() - Date.parse(lastOpenedIso));
  if (remaining <= 0) return fr ? "Suppression imminente" : "Deleting soon";
  const hours = Math.ceil(remaining / (60 * 60 * 1000));
  if (hours >= 24) {
    const days = Math.ceil(hours / 24);
    return fr ? `Supprimé dans ${days}j` : `Deletes in ${days}d`;
  }
  return fr ? `Supprimé dans ${hours}h` : `Deletes in ${hours}h`;
}

function ReadCatches() {
  const { locale } = useLocale();
  const fr = locale === "fr";
  const readNotes = useNotes()
    .filter((n) => Boolean(n.readAt))
    .sort((a, b) => (b.lastOpenedAt ?? b.readAt ?? "").localeCompare(a.lastOpenedAt ?? a.readAt ?? ""));

  return (
    <Screen>
      <BackHeader to="/home" backLabel={fr ? "Accueil" : "Home"} title={fr ? "Pensées lues" : "Read catches"} />
      <LargeTitle
        title={fr ? "Pensées lues" : "Read catches"}
        subtitle={
          fr
            ? `${readNotes.length} pensée(s) ouverte(s) · suppression auto après 3j d’inactivité si activée`
            : `${readNotes.length} opened · auto-deletes after 3 days of inactivity when enabled`
        }
      />

      <div className="space-y-3 pb-12">
        {readNotes.map((note) => {
          const lastAt = note.lastOpenedAt ?? note.readAt ?? note.createdAt;
          return (
            <div key={note.id} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <Link to="/notes/$id" params={{ id: note.id }} className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <TypeDot type={note.type} />
                    <span>{fr ? "Lu" : "Read"} · {formatWhen(lastAt)}</span>
                  </div>
                  <h2 className="mt-1 truncate text-base font-semibold text-foreground">{note.title || "Untitled"}</h2>
                  {note.body && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{note.body}</p>}
                </Link>
                <button
                  type="button"
                  aria-label={fr ? "Supprimer définitivement" : "Delete permanently"}
                  onClick={() => notesService.remove(note.id)}
                  className="grid size-9 shrink-0 place-items-center rounded-xl border border-border text-muted-foreground hover:text-bug"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-xs">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <Clock className="size-3.5 text-sage" />
                  {note.autoDeleteAfterRead
                    ? formatRemaining(lastAt, fr)
                    : (fr ? "Conservé (suppression auto désactivée)" : "Kept (auto-delete off)")}
                </span>
                <button
                  type="button"
                  onClick={() => notesService.update(note.id, { autoDeleteAfterRead: !note.autoDeleteAfterRead })}
                  className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-[11px] font-medium hover:bg-secondary"
                >
                  <ShieldCheck className="size-3 text-sage" />
                  {note.autoDeleteAfterRead ? (fr ? "Garder toujours" : "Keep forever") : (fr ? "Activer 3j auto" : "Enable 3d auto-delete")}
                </button>
              </div>
            </div>
          );
        })}

        {!readNotes.length && (
          <EmptyState
            icon={<CheckCheck className="size-5" />}
            title={fr ? "Aucune pensée lue" : "No read catches yet"}
            description={
              fr
                ? "Lorsque vous ouvrez une pensée sur mobile ou PC, elle apparaît ici."
                : "When you open a catch on your phone or PC, it moves here."
            }
            action={{ label: fr ? "Voir mes pensées" : "View unread catches", to: "/notes" }}
          />
        )}
      </div>
    </Screen>
  );
}
