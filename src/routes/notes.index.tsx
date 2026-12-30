import { createFileRoute, Link } from '@tanstack/react-router';
import { ChevronDown, NotebookPen, Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { EmptyState } from '@/components/ember/EmptyState';
import { AppMenu } from '@/components/ember/Menu';
import { NoteRow } from '@/components/ember/NoteRow';
import { Pressable } from '@/components/ember/Pressable';
import { LargeTitle, Screen } from '@/components/ember/Screen';
import { Segmented } from '@/components/ember/Segmented';
import { Sheet } from '@/components/ember/Sheet';
import { pageHead } from '@/components/ember/meta';
import { listItem } from '@/lib/motion';
import { useNotes, type NoteType, type NoteStatus } from '@/lib/notes-store';
import { isOnDevice } from '@/lib/catch-rules';
import { useCatchDevices } from '@/lib/platform/workspace';
import { useLocale } from '@/lib/locale';
type Filter = 'all' | NoteType; type Status = 'all' | NoteStatus;
const statuses: { id: Status; label: string }[] = [{ id: 'all', label: 'Everything' }, { id: 'active', label: 'In progress' }, { id: 'pending', label: 'For later' }, { id: 'completed', label: 'Completed' }, { id: 'archived', label: 'Archived' }];
export const Route = createFileRoute('/notes/')({
 validateSearch: (s: Record<string, unknown>): { type?: Filter; q?: string; status?: Status; device?: string } => {
  const t = s['type']; const q = s['q']; const status = statuses.find(f => f.id === s['status'])?.id; const device = s['device'];
  return { ...(t === 'all' || t === 'idea' || t === 'bug' || t === 'other' ? { type: t } : {}), ...(typeof q === 'string' && q ? { q } : {}), ...(status ? { status } : {}), ...(typeof device === 'string' ? { device } : {}) };
 }, head: () => pageHead('Your catches', 'Ideas, bugs and other catches in one place, filtered by type, progress and destination.'), component: Notes,
});
function Notes() {
 const { locale } = useLocale(); const fr = locale === 'fr';
 const { type = 'all', q = '', status = 'all', device = 'all' } = Route.useSearch(); const navigate = Route.useNavigate(); const notes = useNotes(); const devices = useCatchDevices(); const [open, setOpen] = useState(false);
 const shown = notes.filter(n => !n.readAt && (type === 'all' || n.type === type) && (status === 'all' || n.status === status) && (device === 'all' || isOnDevice(n, device)) && `${n.title} ${n.body}`.toLowerCase().includes(q.toLowerCase()));
 const readCount = notes.filter(n => Boolean(n.readAt)).length;
 return <Screen tabs><LargeTitle title={fr ? 'Pensées' : 'Catches'} subtitle={fr ? `${notes.filter(n => !n.readAt).length} non lues` : `${notes.filter(n => !n.readAt).length} unread thoughts`} trailing={<AppMenu />} />
 <label className="flex h-11 items-center gap-2 rounded-lg bg-muted px-3 text-muted-foreground"><Search className="size-4 shrink-0" /><input aria-label={fr ? 'Rechercher des notes' : 'Search notes'} value={q} onChange={e => void navigate({ to: '.', search: prev => ({ ...prev, q: e.target.value }), replace: true })} placeholder={fr ? 'Rechercher une pensée' : 'Find a catch'} className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none" />{q && <Pressable aria-label={fr ? 'Effacer la recherche' : 'Clear search'} onClick={() => void navigate({ to: '.', search: prev => ({ ...prev, q: '' }), replace: true })}><X className="size-4" /></Pressable>}</label>
 <Segmented<Filter> label={fr ? 'Types de notes' : 'Note types'} value={type} options={[{ id: 'all', label: fr ? 'Tout' : 'All' }, { id: 'idea', label: fr ? 'Idées' : 'Ideas' }, { id: 'bug', label: 'Bugs' }, { id: 'other', label: fr ? 'Autre' : 'Other' }]} onChange={t => void navigate({ to: '.', search: prev => ({ ...prev, type: t }) })} className="mt-3" />
 <div className="my-3 flex items-center justify-between gap-2"><Pressable aria-label={fr ? 'Choisir la liste' : 'Choose list'} onClick={() => setOpen(true)} className="flex min-w-0 items-center gap-2 text-sm"><span className="truncate">{fr ? ({ all: 'Tout', active: 'En cours', pending: 'Pour plus tard', completed: 'Terminées', archived: 'Archivées' } as const)[status] : statuses.find(s => s.id === status)?.label}</span><ChevronDown className="size-3 shrink-0" /><span className="text-muted-foreground">{shown.length}</span></Pressable><div className="flex items-center gap-2"><Link to="/read" className="rounded-lg border border-border px-2.5 py-2 text-xs font-medium text-muted-foreground hover:text-foreground">{fr ? `Lues (${readCount})` : `Read (${readCount})`}</Link><select aria-label={fr ? 'Filtrer par destination' : 'Catch destination filter'} value={device} onChange={e => void navigate({ to: '.', search: prev => ({ ...prev, device: e.target.value }) })} className="h-11 max-w-[44%] truncate rounded-lg bg-secondary px-2 text-xs"><option value="all">{fr ? 'Tous les appareils' : 'All destinations'}</option>{devices.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div></div>
 <div className="space-y-3"><AnimatePresence initial={false}>{shown.map((n, i) => <motion.div layout key={n.id} {...listItem(i)} exit={{ opacity: 0, x: 60, height: 0, overflow: "hidden" }} transition={{ duration: 0.24 }}><NoteRow note={n} /></motion.div>)}</AnimatePresence></div>
 {!shown.length && (
   <EmptyState
     icon={<NotebookPen className="size-5" />}
     title={q || type !== 'all' || status !== 'all' || device !== 'all' ? (fr ? 'Aucun résultat' : 'No matching catches') : (fr ? 'Aucune pensée pour le moment' : 'No catches here yet')}
     description={q || type !== 'all' || status !== 'all' || device !== 'all' ? (fr ? 'Essayez de réinitialiser vos filtres ou votre recherche.' : 'Try clearing your search or filters to see your catches.') : (fr ? 'Capturez une idée, un bug ou un rappel en quelques secondes.' : 'Capture an idea, bug, or reminder in seconds.')}
     action={
       q || type !== 'all' || status !== 'all' || device !== 'all'
         ? { label: fr ? 'Réinitialiser les filtres' : 'Clear filters', onClick: () => void navigate({ to: '.', search: {} }) }
         : { label: fr ? 'Noter une pensée' : 'Catch a thought', to: '/capture' }
     }
   />
 )}
 <Sheet open={open} onClose={() => setOpen(false)} title={fr ? 'Vos pensées' : 'Your catches'}>{statuses.map(s => <Pressable key={s.id} onClick={() => { void navigate({ to: '.', search: prev => ({ ...prev, status: s.id }) }); setOpen(false); }} className="flex w-full justify-between py-3 text-left"><span>{fr ? ({ all: 'Tout', active: 'En cours', pending: 'Pour plus tard', completed: 'Terminées', archived: 'Archivées' } as const)[s.id] : s.label}</span><span className="text-sm text-muted-foreground">{notes.filter(n => s.id === 'all' || n.status === s.id).length}</span></Pressable>)}</Sheet>
 </Screen>;
}
