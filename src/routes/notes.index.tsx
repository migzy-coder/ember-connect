import { createFileRoute, Link } from '@tanstack/react-router';
import { ChevronDown, Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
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
type Filter = 'all' | NoteType; type Status = 'all' | NoteStatus;
const statuses: { id: Status; label: string }[] = [{ id: 'all', label: 'Everything' }, { id: 'active', label: 'In progress' }, { id: 'pending', label: 'For later' }, { id: 'completed', label: 'Completed' }, { id: 'archived', label: 'Archived' }];
export const Route = createFileRoute('/notes/')({
 validateSearch: (s: Record<string, unknown>): { type?: Filter; q?: string; status?: Status; device?: string } => {
  const t = s['type']; const q = s['q']; const status = statuses.find(f => f.id === s['status'])?.id; const device = s['device'];
  return { ...(t === 'all' || t === 'idea' || t === 'bug' || t === 'other' ? { type: t } : {}), ...(typeof q === 'string' && q ? { q } : {}), ...(status ? { status } : {}), ...(typeof device === 'string' ? { device } : {}) };
 }, head: () => pageHead('Your catches', 'Ideas, bugs and other catches in one place, filtered by type, progress and destination.'), component: Notes,
});
function Notes() {
 const { type = 'all', q = '', status = 'all', device = 'all' } = Route.useSearch(); const navigate = Route.useNavigate(); const notes = useNotes(); const devices = useCatchDevices(); const [open, setOpen] = useState(false);
 const shown = notes.filter(n => (type === 'all' || n.type === type) && (status === 'all' || n.status === status) && (device === 'all' || isOnDevice(n, device)) && `${n.title} ${n.body}`.toLowerCase().includes(q.toLowerCase()));
 return <Screen tabs><LargeTitle title="Catches" subtitle={`${notes.length} thoughts, safely kept`} trailing={<AppMenu />} />
 <label className="flex h-11 items-center gap-2 rounded-lg bg-muted px-3 text-muted-foreground"><Search className="size-4 shrink-0" /><input aria-label="Search notes" value={q} onChange={e => void navigate({ to: '.', search: prev => ({ ...prev, q: e.target.value }), replace: true })} placeholder="Find a catch" className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none" />{q && <Pressable aria-label="Clear search" onClick={() => void navigate({ to: '.', search: prev => ({ ...prev, q: '' }), replace: true })}><X className="size-4" /></Pressable>}</label>
 <Segmented<Filter> label="Note types" value={type} options={[{ id: 'all', label: 'All' }, { id: 'idea', label: 'Ideas' }, { id: 'bug', label: 'Bugs' }, { id: 'other', label: 'Other' }]} onChange={t => void navigate({ to: '.', search: prev => ({ ...prev, type: t }) })} className="mt-3" />
 <div className="my-3 flex items-center justify-between gap-2"><Pressable aria-label="Choose list" onClick={() => setOpen(true)} className="flex min-w-0 items-center gap-2 text-sm"><span className="truncate">{statuses.find(s => s.id === status)?.label}</span><ChevronDown className="size-3 shrink-0" /><span className="text-muted-foreground">{shown.length}</span></Pressable><select aria-label="Catch destination filter" value={device} onChange={e => void navigate({ to: '.', search: prev => ({ ...prev, device: e.target.value }) })} className="h-11 max-w-[48%] truncate rounded-lg bg-secondary px-2 text-xs"><option value="all">All destinations</option>{devices.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
 <div className="space-y-3"><AnimatePresence initial={false}>{shown.map((n, i) => <motion.div layout key={n.id} {...listItem(i)} exit={{ opacity: 0, height: 0 }}><NoteRow note={n} /></motion.div>)}</AnimatePresence></div>
 {!shown.length && <div className="my-16 text-center"><p className="text-lg font-medium">No catches here yet</p><Link to="/capture" className="mt-4 inline-block text-sm underline underline-offset-4">Catch a thought</Link></div>}
 <Sheet open={open} onClose={() => setOpen(false)} title="Your catches">{statuses.map(s => <Pressable key={s.id} onClick={() => { void navigate({ to: '.', search: prev => ({ ...prev, status: s.id }) }); setOpen(false); }} className="flex w-full justify-between py-3 text-left"><span>{s.label}</span><span className="text-sm text-muted-foreground">{notes.filter(n => s.id === 'all' || n.status === s.id).length}</span></Pressable>)}</Sheet>
 </Screen>;
}
