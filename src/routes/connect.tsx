import { createFileRoute, Link } from '@tanstack/react-router';
import { Laptop, Plus, Smartphone, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { BackHeader, Screen } from '@/components/ember/Screen';
import { Pressable } from '@/components/ember/Pressable';
import { Segmented } from '@/components/ember/Segmented';
import { Sheet } from '@/components/ember/Sheet';
import { pageHead } from '@/components/ember/meta';
import { useWorkspace, workspaceService, type CatchDevice } from '@/lib/platform/workspace';
import { canAddComputer, type Plan } from '@/lib/catch-rules';
export const Route = createFileRoute('/connect')({
  validateSearch: (s: Record<string, unknown>): { preview?: Plan } => { const p = s['preview']; return p === 'free' || p === 'plus' || p === 'studio' ? { preview: p } : {}; },
  head: () => pageHead('Your devices', 'Choose separate destinations for work and home catches and preview Ember’s device connections.'), component: Connect,
});
function Connect() {
  const workspace = useWorkspace(); const plan = Route.useSearch().preview ?? 'free'; const navigate = Route.useNavigate();
  const [open, setOpen] = useState(false); const [name, setName] = useState(''); const [editing, setEditing] = useState<CatchDevice | null>(null); const [error, setError] = useState('');
  const add = () => { setName(''); setEditing(null); setError(''); setOpen(true); };
  const save = () => { try { if (editing) workspaceService.renameComputer(editing.id, name); else workspaceService.addComputer(name, plan); setOpen(false); } catch(e) { setError(e instanceof Error ? e.message : 'Could not save this computer.'); } };
  return <Screen><BackHeader to="/profile" backLabel="Profile" title="My devices" /><h2 className="mt-5 text-[30px] font-semibold leading-tight">Work here.<br />Think everywhere.</h2><p className="mt-3 text-sm leading-relaxed text-muted-foreground">Give each computer its own place. Choose where each catch belongs.</p>
    <div className="mt-6 border-y border-border py-4"><p className="mb-3 text-xs font-medium uppercase text-sage">Device allowance preview</p><Segmented<Plan> label="Preview plan" value={plan} onChange={p => void navigate({ to: '.', search: { preview: p }, replace: true })} options={[{ id: 'free', label: 'Free' }, { id: 'plus', label: 'Plus' }, { id: 'studio', label: 'Studio' }]} /><p className="mt-3 text-xs text-muted-foreground">{plan === 'free' ? 'Phone + one computer' : 'Multiple computer destinations · paid plan preview'}</p></div>
    <div className="mt-5 flex items-center gap-3 border-b border-border py-4"><Smartphone className="size-6 text-sage" /><div><p className="font-medium">This phone</p><p className="mt-1 text-xs text-muted-foreground">Local catches · Not syncing</p></div></div>
    {workspace.computers.map(d => <div key={d.id} className="flex items-center gap-3 border-b border-border py-3"><Laptop className="size-6 shrink-0 text-sage" /><Pressable aria-label={`Edit ${d.name}`} onClick={() => { setEditing(d); setName(d.name); setError(''); setOpen(true); }} className="min-w-0 flex-1 text-left"><span className="block break-words font-medium">{d.name}</span><span className="mt-1 block text-xs text-muted-foreground">Destination preview · Not connected</span></Pressable><Pressable aria-label={`Remove ${d.name}`} onClick={() => { try { workspaceService.removeComputer(d.id); } catch { setError('Could not remove this destination.'); } }} className="grid size-11 shrink-0 place-items-center text-muted-foreground"><Trash2 className="size-4" /></Pressable></div>)}
    <Pressable onClick={add} disabled={!canAddComputer(plan, workspace.computers.length)} className="mt-5 flex items-center justify-center gap-2 rounded-lg bg-secondary py-3 text-sm font-semibold disabled:opacity-40"><Plus className="size-4" />Add a computer destination</Pressable>
    {!canAddComputer(plan, workspace.computers.length) && <Link to="/plans" className="mt-3 text-center text-xs text-muted-foreground underline">Free includes one computer · View paid plans</Link>}
    <p className="mt-6 text-xs leading-relaxed text-muted-foreground">These are local destination labels, not paired machines. Actual pairing and sync await connection. Switching a preview plan does not buy or activate a subscription.</p>
    {error && !open && <p role="alert" className="mt-3 text-sm text-bug">{error}</p>}
    <Sheet open={open} onClose={() => setOpen(false)} title={editing ? 'Rename computer' : 'A place for this catch'}><form onSubmit={e => { e.preventDefault(); save(); }} className="space-y-4 px-2 pb-3"><label className="block text-sm">Computer name<input required maxLength={60} aria-label="Computer name" value={name} onChange={e => setName(e.target.value)} placeholder="Work computer or Home computer" className="mt-2 h-12 w-full rounded-lg bg-secondary px-3" /></label>{error && <p role="alert" className="text-sm text-bug">{error}</p>}<Pressable type="submit" className="w-full rounded-lg bg-primary py-3 font-semibold text-primary-foreground">{editing ? 'Save name' : 'Add destination'}</Pressable></form></Sheet>
  </Screen>;
}
