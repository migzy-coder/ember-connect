import { createFileRoute } from '@tanstack/react-router';
import { Download, Share2, ArrowUpRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { BackHeader, Screen } from '@/components/ember/Screen';
import { Pressable } from '@/components/ember/Pressable';
import { Logo } from '@/components/ember/Logo';
import { pageHead } from '@/components/ember/meta';
import { useNotes } from '@/lib/notes-store';
import { yearStats } from '@/lib/catch-rules';
import { downloadRecap, shareText } from '@/lib/platform/share';
export const Route = createFileRoute('/wrapped')({ head: () => pageHead('Your year in catches', 'A shareable Ember recap of your ideas, captured bugs, photos and completed catches.'), component: Wrapped });
function Wrapped() {
  const notes = useNotes(); const [year, setYear] = useState(2026); const [status, setStatus] = useState('');
  useEffect(() => setYear(new Date().getFullYear()), []);
  const stats = yearStats(notes, year);
  const years = [...new Set([year, ...notes.map(n => new Date(n.createdAt).getFullYear())])].sort((a,b) => b-a);
  return <Screen><BackHeader to="/profile" backLabel="Profile" title="Your year" /><div className="my-4 flex items-center justify-between"><h2 className="text-xl font-semibold">My year in catches</h2><select aria-label="Recap year" value={year} onChange={e => setYear(Number(e.target.value))} className="h-11 rounded-lg bg-secondary px-3 text-sm">{years.map(y => <option key={y}>{y}</option>)}</select></div>
    <section aria-label="Year recap" className="relative mt-2 aspect-[4/5] overflow-hidden rounded-lg bg-welcome-paper p-7 text-welcome-ink"><Logo size="sm" /><div className="mt-8 flex items-center gap-2 text-xs font-medium uppercase">{year} · A year of little sparks <ArrowUpRight className="size-4" /></div><motion.p key={stats.total} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-3 text-[88px] font-bold leading-none tabular-nums">{stats.total}</motion.p><p className="mt-2 text-xl font-medium">thoughts worth keeping.</p><div className="mt-7 grid grid-cols-2 gap-y-5">{[{ n: stats.ideas, label: 'Ideas caught' }, { n: stats.bugs, label: 'Bugs captured' }, { n: stats.completed, label: 'Completed' }, { n: stats.photos, label: 'Photo catches' }].map(item => <div key={item.label}><p className="text-2xl font-semibold">{item.n}</p><p className="mt-1 text-xs">{item.label}</p></div>)}</div><p className="mt-7 text-[10px] font-medium">ember-note-bridge.lovable.app</p></section>
    <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{year === new Date().getFullYear() ? 'Year so far' : 'Annual recap'} · Catches on this device, including starter catches. Shared recaps contain counts only, never your private catch text or photos.</p><div className="mt-5 grid grid-cols-2 gap-3"><Pressable onClick={() => void downloadRecap(stats).then(() => setStatus('Recap downloaded')).catch(() => setStatus('Download is unavailable.'))} className="flex items-center justify-center gap-2 rounded-lg bg-secondary px-3 py-3 text-sm font-medium"><Download className="size-4" />Save image</Pressable><Pressable onClick={() => void shareText('My Ember year', `${year} with Ember: ${stats.total} catches, ${stats.ideas} ideas, ${stats.bugs} bugs captured and ${stats.completed} completed. https://ember-note-bridge.lovable.app`).then(setStatus)} className="flex items-center justify-center gap-2 rounded-lg bg-primary px-3 py-3 text-sm font-medium text-primary-foreground"><Share2 className="size-4" />Share</Pressable></div><p role="status" className="mt-3 text-center text-xs text-muted-foreground">{status}</p></Screen>;
}
