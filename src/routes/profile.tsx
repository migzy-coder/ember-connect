import { createFileRoute, Link } from '@tanstack/react-router';
import { ChevronRight, Gift, Laptop, Palette, Pencil, ShieldCheck, Sparkles, UserRound, Heart, ChartNoAxesCombined } from 'lucide-react';
import { useState } from 'react';
import { LargeTitle, Screen } from '@/components/ember/Screen';
import { Pressable } from '@/components/ember/Pressable';
import { Segmented } from '@/components/ember/Segmented';
import { Sheet } from '@/components/ember/Sheet';
import { pageHead } from '@/components/ember/meta';
import { setThemePref, useThemePref, type ThemePref } from '@/lib/theme';
import { useWorkspace, workspaceService } from '@/lib/platform/workspace';
export const Route = createFileRoute('/profile')({ head: () => pageHead('Your profile', 'Your Ember appearance, personal profile, devices, plans and creator credits.'), component: Profile });
function Profile() {
  const workspace = useWorkspace(); const theme = useThemePref();
  const [open, setOpen] = useState(false); const [name, setName] = useState(''); const [error, setError] = useState('');
  const entries = [
    { to: '/connect', title: 'My devices', subtitle: `${workspace.computers.length} computer destinations`, icon: Laptop },
    { to: '/plans', title: 'Ember plans', subtitle: 'Free, Plus & Studio', icon: Sparkles },
    { to: '/referrals', title: 'Invite & earn', subtitle: 'A little Ember, shared', icon: Gift },
    { to: '/wrapped', title: 'My year in catches', subtitle: 'Your thoughts, in perspective', icon: ChartNoAxesCombined },
    { to: '/admin', title: 'Admin preview', subtitle: 'Local version 2 rollout controls', icon: ShieldCheck },
    { to: '/credits', title: 'The people behind Ember', subtitle: 'Concept, development & design', icon: Heart },
  ] as const;
  return <Screen tabs><LargeTitle title="Profile" subtitle="Make Ember yours" />
    <div className="flex items-center gap-4 border-b border-border pb-6"><div className="grid size-16 shrink-0 place-items-center rounded-full bg-cream text-cream-foreground"><UserRound className="size-7" strokeWidth={1.5} /></div><div className="min-w-0 flex-1"><h2 className="break-words text-xl font-semibold">{workspace.name || 'Your space'}</h2><p className="mt-1 text-xs text-muted-foreground">Local profile · No account connected</p></div><Pressable aria-label="Edit profile" onClick={() => { setName(workspace.name); setOpen(true); }} className="grid size-11 shrink-0 place-items-center rounded-full bg-secondary"><Pencil className="size-4" /></Pressable></div>
    <section className="py-6"><h2 className="mb-3 flex items-center gap-2 text-sm font-semibold"><Palette className="size-4 text-sage" /> Appearance</h2><Segmented<ThemePref> label="Appearance" value={theme} onChange={setThemePref} options={[{ id: 'light', label: 'Light' }, { id: 'dark', label: 'Dark' }, { id: 'system', label: 'Automatic' }]} /></section>
    <div className="border-t border-border">{entries.map(entry => <Link key={entry.to} to={entry.to} className="flex items-center gap-4 border-b border-border py-4"><entry.icon className="size-5 shrink-0 text-sage" strokeWidth={1.6} /><div className="min-w-0 flex-1"><p className="font-medium">{entry.title}</p><p className="mt-0.5 text-xs text-muted-foreground">{entry.subtitle}</p></div><ChevronRight className="size-4 text-muted-foreground" /></Link>)}</div>
    <p className="mt-7 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground"><ShieldCheck className="size-4 shrink-0" />Your catches are stored on this device. Accounts and remote connections are not active yet.</p>
    <Sheet open={open} onClose={() => setOpen(false)} title="Your profile"><form onSubmit={e => { e.preventDefault(); try { workspaceService.renameProfile(name); setOpen(false); setError(''); } catch { setError('Your profile could not be saved.'); } }} className="space-y-4 px-2 pb-3"><label className="block text-sm">Name<input aria-label="Profile name" value={name} maxLength={80} onChange={e => setName(e.target.value)} className="mt-2 h-12 w-full rounded-lg bg-secondary px-3" placeholder="What should we call you?" /></label>{error && <p role="alert" className="text-sm text-bug">{error}</p>}<Pressable type="submit" className="w-full rounded-lg bg-primary py-3 font-semibold text-primary-foreground">Save profile</Pressable></form></Sheet>
  </Screen>;
}
