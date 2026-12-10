import { createFileRoute, Link } from '@tanstack/react-router';
import { Check, Sparkles } from 'lucide-react';
import { BackHeader, Screen } from '@/components/ember/Screen';
import { PLAN_PRICES_XAF } from '@/lib/plan-config';
import { useRolloutPreview } from '@/lib/platform/rollout';
import { pageHead } from '@/components/ember/meta';
export const Route = createFileRoute('/plans')({ head: () => pageHead('Ember plans', 'Compare Ember Free and the upcoming Plus and Studio subscriptions.'), component: Plans });
function Plans() {
  const rollout = useRolloutPreview();
  const plans = [
    { id: 'free', name: 'Free', line: 'A thought. A phone. Your computer.', features: ['Phone + 1 computer', 'Text & voice catches', 'Choose a destination for every catch'], price: 'Free' },
    { id: 'plus', name: 'Plus', line: 'Give your thoughts more room.', features: ['AI intelligence', 'Multiple computer destinations', 'More catches each month', 'Photo catches'], price: `${PLAN_PRICES_XAF.plus.toLocaleString('en-US')} FCFA / month` },
    { id: 'studio', name: 'Studio', line: 'For every side of your life.', features: ['AI intelligence', 'Multiple computer destinations', 'Higher monthly catch allowance', 'Photo catches'], price: `${PLAN_PRICES_XAF.studio.toLocaleString('en-US')} FCFA / month` },
  ] as const;
  return <Screen><BackHeader to="/profile" backLabel="Profile" title="Plans" /><div className="py-4"><Sparkles className="mb-4 size-7 text-sage" /><h2 className="text-[30px] font-semibold leading-tight">More room for<br />what comes next.</h2><p className="mt-3 text-sm text-muted-foreground">Three plans. One place for your catches.</p></div><div className="mt-3 space-y-4">{plans.map(p => <article key={p.id} className="rounded-lg border border-border bg-card p-5"><div className="flex items-baseline justify-between gap-3"><h3 className="text-xl font-semibold">{p.name}</h3><span className="text-xs text-muted-foreground">{p.id === 'free' ? 'Free plan' : rollout[p.id] ? 'Local preview enabled' : 'Version 2 · Disabled'}</span></div><p className="mt-1 text-sm text-muted-foreground">{p.line}</p><p className="mt-4 font-medium">{p.price}</p><ul className="mt-4 space-y-2.5">{p.features.map(f => <li key={f} className="flex gap-2 text-sm"><Check className="mt-0.5 size-4 shrink-0 text-idea" />{f}</li>)}</ul><Link to="/connect" search={{ preview: p.id }} className="mt-5 block rounded-lg bg-secondary px-3 py-3 text-center text-sm font-semibold">Preview {p.name} devices</Link></article>)}</div><p className="mt-5 text-xs leading-relaxed text-muted-foreground">Paid plans are reserved for version 2. Monthly prices are in FCFA (XAF). Exact catch limits and tier differences are not finalized. No checkout or subscription is active.</p></Screen>;
}
