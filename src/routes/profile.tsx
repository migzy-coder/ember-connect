import { createFileRoute, Link } from '@tanstack/react-router';
import { ChevronRight, Download, Laptop, LogIn, LogOut, MessageSquareHeart, Palette, Pencil, ShieldCheck, Smartphone, Trash2, UserRound, Heart, ChartNoAxesCombined, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useAuth, useClerk, useUser } from '@clerk/tanstack-react-start';
import { LargeTitle, Screen } from '@/components/ember/Screen';
import { Pressable } from '@/components/ember/Pressable';
import { Segmented } from '@/components/ember/Segmented';
import { Sheet } from '@/components/ember/Sheet';
import { pageHead } from '@/components/ember/meta';
import { setThemePref, useThemePref, type ThemePref } from '@/lib/theme';
import { getLocalDevice, removeSyncedDevice, setDevicePlace, useCatchDevices, useDevicePlace, useWorkspace, workspaceService, type DevicePlace } from '@/lib/platform/workspace';
import { useLocale } from '@/lib/locale';
import { checkForAppUpdate } from '@/lib/app-updater';
import { updateDesktopPrefs, useDesktopPrefs } from '@/lib/desktop-prefs';
import { playAttentionChime } from '@/lib/reminder-runtime';

export const Route = createFileRoute('/profile')({ head: () => pageHead('Your profile', 'Your account, Ember appearance and preferences.'), component: Profile });

function Profile() {
  return import.meta.env['VITE_CLERK_PUBLISHABLE_KEY'] ? <AccountProfile /> : <LocalProfile />;
}

function AccountProfile() {
  const { isLoaded, isSignedIn, user } = useUser();
  const { signOut } = useClerk();
  const workspace = useWorkspace();
  const accountName = user?.fullName || workspace.name;
  const email = user?.primaryEmailAddress?.emailAddress || user?.emailAddresses[0]?.emailAddress || '';
  const saveName = async (name: string) => {
    if (!user) throw new Error('Sign in again before changing your account name.');
    const [firstName, ...lastParts] = name.trim().split(/\s+/);
    const lastName = lastParts.join(' ');
    await user.update({ firstName: firstName ?? null, lastName: lastName || null });
  };
  return (
    <ProfilePage
      accountName={isLoaded ? accountName : ''}
      email={isLoaded ? email : ''}
      accountLoading={!isLoaded}
      signedIn={Boolean(isLoaded && isSignedIn)}
      onSignOut={() => void signOut({ redirectUrl: '/auth' })}
      onSaveName={saveName}
    />
  );
}

function LocalProfile() {
  const workspace = useWorkspace();
  return <ProfilePage accountName={workspace.name} email="" signedIn={false} onSaveName={async (name) => workspaceService.renameProfile(name)} />;
}

function ProfilePage({ accountName, email, accountLoading = false, signedIn = false, onSignOut, onSaveName }: { accountName: string; email: string; accountLoading?: boolean; signedIn?: boolean; onSignOut?: () => void; onSaveName: (name: string) => Promise<void> }) {
  const { locale, setLocale } = useLocale();
  const fr = locale === 'fr';
  const theme = useThemePref();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [updateMessage, setUpdateMessage] = useState('');
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const desktopPrefs = useDesktopPrefs();
  const isTauriDesktop = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  const isDesktop = isTauriDesktop || (typeof window !== 'undefined' && (window.location.hostname === 'desktop.ember.miguelyango.com' || getLocalDevice().kind === 'computer'));
  const devicePlace = useDevicePlace();
  const auth = import.meta.env['VITE_CLERK_PUBLISHABLE_KEY'] ? useAuth() : null;
  const connectedDevices = useCatchDevices().filter((d) => d.id !== 'all');
  const localDeviceId = getLocalDevice().id;
  const entries = [
    { to: '/feedback', title: fr ? 'Envoyer un avis' : 'Send feedback', subtitle: fr ? 'Commentaire écrit ou message vocal' : 'Written comment or voice note', icon: MessageSquareHeart },
    { to: '/download', title: fr ? 'Télécharger Ember' : 'Get Ember apps', subtitle: fr ? 'Windows (.exe) et mobile' : 'Windows (.exe) & mobile install', icon: Download },
    { to: '/plans', title: fr ? 'Offres' : 'Plans', subtitle: fr ? 'Toutes les fonctions sont gratuites pendant les retours' : 'All features free during feedback', icon: Sparkles },
    { to: '/wrapped', title: fr ? 'Mon année de pensées' : 'My year in catches', subtitle: fr ? 'Vos pensées en perspective' : 'Your thoughts, in perspective', icon: ChartNoAxesCombined },
    { to: '/credits', title: fr ? 'Les personnes derrière Ember' : 'The people behind Ember', subtitle: fr ? 'Concept, développement et design' : 'Concept, development & design', icon: Heart },
  ] as const;
  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) { setError('Enter your name first.'); return; }
    setSaving(true);
    setError('');
    try {
      await onSaveName(cleanName);
      setOpen(false);
    } catch {
      setError('Your name could not be saved. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  }
  return <Screen tabs><LargeTitle title={fr ? 'Profil' : 'Profile'} subtitle={fr ? 'Personnalisez Ember' : 'Make Ember yours'} />
    <div className="flex items-center gap-4 border-b border-border pb-6"><div className="grid size-16 shrink-0 place-items-center rounded-full bg-cream text-cream-foreground"><UserRound className="size-7" strokeWidth={1.5} /></div><div className="min-w-0 flex-1"><h2 className="break-words text-xl font-semibold">{accountLoading ? (fr ? 'Chargement du compte…' : 'Loading account…') : accountName || (fr ? 'Votre espace' : 'Your space')}</h2>{email ? <p className="mt-1 truncate text-xs text-muted-foreground">{email}</p> : !accountLoading && <p className="mt-1 text-xs text-muted-foreground">{fr ? 'Aucun e-mail associé à ce profil' : 'No email is connected to this profile'}</p>}</div><Pressable aria-label={fr ? 'Modifier le nom du profil' : 'Edit profile name'} onClick={() => { setName(accountName); setError(''); setOpen(true); }} className="grid size-11 shrink-0 place-items-center rounded-full bg-secondary"><Pencil className="size-4" /></Pressable></div>
    <section className="flex items-center justify-between gap-3 border-b border-border py-4">
      <div className="min-w-0">
        <p className="text-sm font-semibold">{signedIn ? (fr ? 'Compte connecté' : 'Account connected') : (fr ? 'Mode local' : 'Not signed in')}</p>
        <p className="text-xs text-muted-foreground">{signedIn ? (fr ? 'Synchronisation active entre téléphone et PC' : 'Syncing across phone and PC') : (fr ? 'Connectez-vous pour synchroniser vos appareils' : 'Sign in to sync across devices')}</p>
      </div>
      {signedIn && onSignOut ? (
        <Pressable onClick={onSignOut} className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-medium text-foreground">
          <LogOut className="size-3.5" />
          {fr ? 'Déconnexion' : 'Log out'}
        </Pressable>
      ) : (
        <Link to="/auth" className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground">
          <LogIn className="size-3.5" />
          {fr ? 'Connexion' : 'Log in'}
        </Link>
      )}
    </section>
    <section className="py-6"><h2 className="mb-3 flex items-center gap-2 text-sm font-semibold"><Palette className="size-4 text-sage" /> {fr ? 'Apparence' : 'Appearance'}</h2><Segmented<ThemePref> label={fr ? 'Apparence' : 'Appearance'} value={theme} onChange={setThemePref} options={[{ id: 'light', label: fr ? 'Clair' : 'Light' }, { id: 'dark', label: 'Sombre' }, { id: 'system', label: fr ? 'Automatique' : 'Automatic' }]} /></section>
    <section className="border-b border-border py-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold">
          {fr ? `Appareils connectés (${connectedDevices.length})` : `Connected devices (${connectedDevices.length})`}
        </h2>
      </div>
      <div className="space-y-2">
        {connectedDevices.map((d) => {
          const Icon = d.kind === 'phone' ? Smartphone : Laptop;
          const isCurrent = d.id === localDeviceId || (connectedDevices.length === 1 && d.id === 'phone');
          return (
            <div key={d.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-2.5 text-sm">
              <div className="flex min-w-0 items-center gap-2.5">
                <Icon className="size-4 shrink-0 text-sage" />
                <span className="truncate font-medium">{d.name}</span>
                {isCurrent && (
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                    {fr ? 'Cet appareil' : 'This device'}
                  </span>
                )}
              </div>
              {!isCurrent && auth && (
                <button
                  type="button"
                  aria-label={fr ? `Retirer ${d.name}` : `Remove ${d.name}`}
                  onClick={() => void removeSyncedDevice(d.id, auth.getToken)}
                  className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:text-bug"
                >
                  <Trash2 className="size-4" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
    {isDesktop && (
      <section className="space-y-3 border-t border-border py-5">
        <h2 className="text-sm font-semibold">{fr ? 'Lieu de ce PC' : 'This PC’s place'}</h2>
        <p className="text-xs text-muted-foreground">{fr ? 'Les rappels pour ce lieu ou « Partout » s’afficheront ici.' : 'Reminders set for this place or Anywhere will show here.'}</p>
        <Segmented<DevicePlace>
          label={fr ? 'Lieu de ce PC' : 'This PC place'}
          value={devicePlace ?? 'other'}
          onChange={(p) => setDevicePlace(p)}
          options={[
            { id: 'home', label: fr ? 'Maison' : 'Home' },
            { id: 'work', label: fr ? 'Travail' : 'Work' },
            { id: 'other', label: fr ? 'Autre' : 'Other' },
          ]}
        />
      </section>
    )}
    {isTauriDesktop && (
      <section className="space-y-3 border-t border-border py-5">
        <h2 className="text-sm font-semibold">{fr ? 'Bureau Windows' : 'Windows Desktop'}</h2>
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>{fr ? 'Afficher le Notch flottant' : 'Floating top notch'}</span>
          <input
            type="checkbox"
            checked={desktopPrefs.notchEnabled}
            onChange={(e) => updateDesktopPrefs({ notchEnabled: e.target.checked })}
            className="size-5 accent-primary"
          />
        </label>
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>{fr ? 'Démarrer avec Windows' : 'Start with Windows'}</span>
          <input
            type="checkbox"
            checked={desktopPrefs.autostartEnabled}
            onChange={(e) => updateDesktopPrefs({ autostartEnabled: e.target.checked })}
            className="size-5 accent-primary"
          />
        </label>
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>{fr ? 'Son d’attention (carillon)' : 'Attention chime sound'}</span>
          <input
            type="checkbox"
            checked={desktopPrefs.soundEnabled}
            onChange={(e) => updateDesktopPrefs({ soundEnabled: e.target.checked })}
            className="size-5 accent-primary"
          />
        </label>
        <div className="flex items-center gap-3 pt-1">
          <span className="text-xs text-muted-foreground">{fr ? 'Volume' : 'Volume'}</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={desktopPrefs.soundVolume}
            onChange={(e) => updateDesktopPrefs({ soundVolume: Number(e.target.value) })}
            className="flex-1 accent-primary"
          />
          <Pressable
            onClick={() => playAttentionChime(desktopPrefs.soundVolume)}
            className="rounded-lg bg-secondary px-3 py-1.5 text-xs font-medium"
          >
            {fr ? 'Tester' : 'Test sound'}
          </Pressable>
        </div>
      </section>
    )}
    <section className="border-b border-border py-5"><label htmlFor="ember-language" className="mb-2 block text-sm font-semibold">{fr ? 'Langue' : 'Language'}</label><select id="ember-language" value={locale} onChange={e => setLocale(e.target.value as 'en' | 'fr')} className="h-12 w-full rounded-xl border border-border bg-card px-3"><option value="fr">Français</option><option value="en">English</option></select><p className="mt-2 text-xs text-muted-foreground">{fr ? 'Détectée depuis la langue de votre téléphone. Vous pouvez la modifier ici.' : 'Detected from your phone language. You can change it here.'}</p></section>
    <div className="border-t border-border">{entries.map(entry => <Link key={entry.to} to={entry.to} className="flex items-center gap-4 border-b border-border py-4"><entry.icon className="size-5 shrink-0 text-sage" strokeWidth={1.6} /><div className="min-w-0 flex-1"><p className="font-medium">{entry.title}</p><p className="mt-0.5 text-xs text-muted-foreground">{entry.subtitle}</p></div><ChevronRight className="size-4 text-muted-foreground" /></Link>)}</div>
    <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-2 text-xs text-muted-foreground"><a href="/legal/privacy" className="underline underline-offset-4">{fr ? 'Confidentialité' : 'Privacy'}</a><a href="/legal/terms" className="underline underline-offset-4">{fr ? 'Conditions' : 'Terms'}</a><a href="/legal/cookies" className="underline underline-offset-4">{fr ? 'Cookies' : 'Cookies'}</a><a href="/legal/notice" className="underline underline-offset-4">{fr ? 'Mentions légales' : 'Legal notice'}</a></div>
    <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground"><ShieldCheck className="size-4 shrink-0" />{fr ? 'Vos rappels sont synchronisés avec votre compte Ember entre votre téléphone et votre ordinateur lorsque vous êtes connecté.' : 'Your reminders sync across your signed-in phone and computer through your Ember account.'}</p>
    <div className="mt-6 border-t border-border pt-4 flex items-center justify-between gap-3">
      <p className="text-xs text-muted-foreground">Ember {__EMBER_VERSION__} · {fr ? 'Créé le' : 'Built'} {new Date(__EMBER_BUILD_TIME__).toLocaleString(fr ? 'fr-FR' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' })}</p>
      <Pressable
        onClick={() => {
          setCheckingUpdate(true);
          setUpdateMessage('');
          void checkForAppUpdate(fr).then((res) => setUpdateMessage(res.message)).finally(() => setCheckingUpdate(false));
        }}
        disabled={checkingUpdate}
        className="shrink-0 rounded-lg bg-secondary px-3 py-2 text-xs font-medium disabled:opacity-50"
      >
        {checkingUpdate ? (fr ? 'Vérification…' : 'Checking…') : (fr ? 'Mettre à jour' : 'Check for updates')}
      </Pressable>
    </div>
    {updateMessage && <p role="status" className="mt-2 text-xs text-muted-foreground">{updateMessage}</p>}
    <Sheet open={open} onClose={() => setOpen(false)} title="Your profile"><form onSubmit={saveProfile} className="space-y-4 px-2 pb-3"><label className="block text-sm">Name<input aria-label="Profile name" type="text" autoComplete="name" value={name} maxLength={80} onChange={e => setName(e.target.value)} className="mt-2 h-12 w-full rounded-lg bg-secondary px-3" placeholder="What should we call you?" /></label>{error && <p role="alert" className="text-sm text-bug">{error}</p>}<Pressable type="submit" disabled={saving} className="w-full rounded-lg bg-primary py-3 font-semibold text-primary-foreground disabled:opacity-50">{saving ? 'Saving…' : 'Save profile'}</Pressable></form></Sheet>
  </Screen>;
}
