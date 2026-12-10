import { createFileRoute } from '@tanstack/react-router';
import { ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { BackHeader, Screen } from '@/components/ember/Screen';
import { Pressable } from '@/components/ember/Pressable';
import { Switch } from '@/components/ui/switch';
import { pageHead } from '@/components/ember/meta';
import { PLAN_PRICES_XAF } from '@/lib/plan-config';
import { setRolloutPreview, useRolloutPreview } from '@/lib/platform/rollout';
export const Route = createFileRoute('/admin')({ head: () => pageHead('Rollout preview', 'Local Ember version-two plan presentation controls. No production administration or billing access.'), component: Admin });
function Admin() {
 const rollout = useRolloutPreview(); const [error, setError] = useState('');
 const update = (next: typeof rollout) => { try { setRolloutPreview(next); setError(''); } catch { setError('Could not save the preview setting.'); } };
 return <Screen><BackHeader to="/profile" backLabel="Profile" title="Admin preview" /><ShieldAlert className="mt-6 size-8 text-other" /><h2 className="mt-4 text-[30px] font-semibold">Version 2 rollout</h2><p className="mt-3 text-sm leading-relaxed text-muted-foreground">Local presentation controls only. This is not a secured admin panel: it cannot change accounts, billing or other users. Production administration requires a connected account service and verified administrator access.</p><h3 className="mt-8 text-sm font-semibold">Paid plan availability</h3>{(['plus', 'studio'] as const).map(id => <div key={id} className="mt-3 flex items-center gap-3 border-b border-border py-4"><div className="min-w-0 flex-1"><p className="font-medium capitalize">{id}</p><p className="mt-1 text-xs text-muted-foreground">{PLAN_PRICES_XAF[id].toLocaleString('en-US')} FCFA / month · {rollout[id] ? 'Available in local preview' : 'Disabled · version 2'}</p></div><Switch aria-label={`Enable ${id} preview`} checked={rollout[id]} onCheckedChange={enabled => update({ ...rollout, [id]: enabled })} /></div>)}<Pressable onClick={() => update({ plus: false, studio: false })} className="mt-6 w-full rounded-lg bg-secondary py-3 text-sm font-semibold">Deactivate both plans</Pressable><p className="mt-4 text-xs leading-relaxed text-muted-foreground">Both plans are disabled by default. Enabling a preview never activates a subscription or payment.</p>{error && <p role="alert" className="mt-3 text-sm text-bug">{error}</p>}</Screen>;
}
