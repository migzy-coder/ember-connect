import { useState } from 'react';
import { addDays, format } from 'date-fns';
import { Clock, Laptop, MapPin, Smartphone } from 'lucide-react';
import { Calendar } from '@/components/ui/calendar';
import { futureReminder } from '@/lib/catch-rules';
import { useCatchDevices } from '@/lib/platform/workspace';
import { cn } from '@/lib/utils';
import { Pressable } from './Pressable';
import { Sheet } from './Sheet';
import { Segmented } from './Segmented';
import type { ReminderLocation, ReminderPlace, ReminderRecurrence } from '@/lib/notes-store';
import { useFeature } from '@/lib/entitlements';
import { UpgradePrompt } from './UpgradePrompt';
import { fr as french } from 'date-fns/locale';
import { useLocale } from '@/lib/locale';
export interface ReminderChoice { at: string; deviceId: string; device: string; place?: ReminderPlace; recurrence?: ReminderRecurrence; location?: ReminderLocation; }
export function ReminderPicker({ at, deviceId, place: initialPlace, recurrence, location: initialLocation, onSave, onRemove, onClose }: { at?: string | null; deviceId?: string; place?: ReminderPlace | undefined; recurrence?: ReminderRecurrence | undefined; location?: ReminderLocation | undefined; onSave: (reminder: ReminderChoice) => void; onRemove: () => void; onClose: () => void }) {
  const { locale } = useLocale(); const fr = locale === 'fr';
  const initial = at ? new Date(at) : addDays(new Date(), 1);
  const [date, setDate] = useState(initial);
  const [hour, setHour] = useState(at ? initial.getHours() : 18);
  const [minute, setMinute] = useState(at ? initial.getMinutes() : 0);
  const [tab, setTab] = useState<'date' | 'time'>('date');
  const devices = useCatchDevices(); const [target, setTarget] = useState(deviceId ?? 'phone');
  const [place, setPlace] = useState<ReminderPlace>(initialPlace ?? 'anywhere');
  const canRepeat = useFeature('recurring-reminders'); const canLocate = useFeature('location-reminders');
  const [repeat, setRepeat] = useState<ReminderRecurrence | undefined>(recurrence);
  const [location, setLocation] = useState<ReminderLocation | undefined>(initialLocation);
  const [locationMessage, setLocationMessage] = useState('');
  const [error, setError] = useState('');
  const selected = new Date(date); selected.setHours(hour, minute, 0, 0);
  const save = () => {
    if (!futureReminder(selected.toISOString())) { setError(fr ? 'Choisissez une date et une heure futures.' : 'Choose a date and time in the future.'); return; }
    const device = devices.find(d => d.id === target); if (!device) { setError(fr ? 'Choisissez un appareil pour le rappel.' : 'Choose a reminder device.'); return; }
    onSave({ at: selected.toISOString(), deviceId: device.id, device: device.name, place, ...(repeat ? { recurrence: repeat } : {}), ...(location ? { location } : {}) }); onClose();
  };
  return <Sheet open onClose={onClose} title={fr ? 'Quand Ember doit-il vous le rappeler ?' : 'When should Ember remind you?'}>
    <div className="space-y-4 px-2 pb-2">
      <div className="flex items-center justify-between border-b border-border pb-3"><div><p className="text-xs text-muted-foreground">{fr ? 'Votre rappel' : 'Your reminder'}</p><p className="mt-1 text-lg font-semibold">{format(selected, 'EEE, d MMM', fr ? { locale: french } : undefined)} <span className="text-muted-foreground">· {format(selected, 'HH:mm')}</span></p></div><Clock className="size-6 text-sage" /></div>
      <Segmented label={fr ? 'Choisir le rappel' : 'Reminder picker'} value={tab} onChange={setTab} options={[{ id: 'date', label: fr ? 'Date' : 'Date' }, { id: 'time', label: fr ? 'Heure' : 'Clock' }]} />
      {tab === 'date' ? <div><div className="flex gap-2">{[0, 1, 7].map((n) => <Pressable key={n} onClick={() => { setDate(addDays(new Date(), n)); setError(''); }} className="flex-1 rounded-lg bg-secondary px-2 text-xs">{n === 0 ? (fr ? 'Aujourd’hui' : 'Today') : n === 1 ? (fr ? 'Demain' : 'Tomorrow') : (fr ? 'Dans une semaine' : 'In a week')}</Pressable>)}</div><Calendar locale={fr ? french : undefined} mode="single" required selected={date} onSelect={(d) => { setDate(d); setError(''); }} disabled={{ before: new Date(new Date().setHours(0, 0, 0, 0)) }} defaultMonth={date} className="mx-auto w-full bg-transparent px-0 [--cell-size:2.25rem]" /></div> : <div className="py-3"><div className="mb-5 flex items-center justify-center gap-2 text-[52px] font-light tabular-nums"><span>{String(hour).padStart(2, '0')}</span><span className="text-sage">:</span><span>{String(minute).padStart(2, '0')}</span></div><div className="grid grid-cols-2 gap-4">{[{ label: fr ? 'Heure' : 'Hour', value: hour, max: 24, setter: setHour }, { label: fr ? 'Minute' : 'Minute', value: minute, max: 60, setter: setMinute }].map(field => <label key={field.label} className="text-xs text-muted-foreground">{field.label}<select aria-label={`${fr ? 'Rappel' : 'Reminder'} ${field.label.toLowerCase()}`} value={field.value} onChange={e => { field.setter(Number(e.target.value)); setError(''); }} className="mt-2 h-12 w-full rounded-lg bg-secondary px-3 text-xl text-foreground">{Array.from({ length: field.max }, (_, i) => <option key={i} value={i}>{String(i).padStart(2, '0')}</option>)}</select></label>)}</div><p className="mt-3 text-center text-xs text-muted-foreground">{fr ? 'Heure locale · format 24 heures' : 'Local time · 24-hour clock'}</p></div>}
      <div><p className="mb-2 text-sm font-medium">{fr ? 'Me le rappeler sur' : 'Remind me on'}</p><div className="space-y-1">{devices.map(d => { const Icon = d.kind === 'phone' ? Smartphone : Laptop; return <Pressable key={d.id} role="radio" aria-checked={d.id === target} onClick={() => setTarget(d.id)} className={cn('flex w-full items-center gap-3 rounded-lg px-3 text-left text-sm', target === d.id ? 'bg-accent' : '')}><Icon className="size-4 shrink-0" /><span className="min-w-0 flex-1 break-words">{d.name}</span><span className={cn('size-4 shrink-0 rounded-full border-4', target === d.id ? 'border-primary bg-primary-foreground' : 'border-input')} /></Pressable>; })}</div></div>
      <div>
        <p className="mb-2 text-sm font-medium">{fr ? 'Où ?' : 'Where?'}</p>
        <Segmented<ReminderPlace>
          label={fr ? 'Lieu du rappel' : 'Reminder place'}
          value={place}
          onChange={setPlace}
          options={[
            { id: 'anywhere', label: fr ? 'Partout' : 'Anywhere' },
            { id: 'home', label: fr ? 'Maison' : 'Home' },
            { id: 'work', label: fr ? 'Travail' : 'Work' },
            { id: 'other', label: fr ? 'Autre' : 'Other' },
          ]}
        />
      </div>
      <section className="space-y-2 border-t border-border pt-4"><p className="text-sm font-medium">{fr ? 'Répétition' : 'Repeat'}</p>{canRepeat ? <select aria-label={fr ? 'Répéter le rappel' : 'Repeat reminder'} value={repeat ? `${repeat.frequency}:${repeat.interval}` : 'none'} onChange={e => { const [frequency, interval] = e.target.value.split(':'); setRepeat(frequency === 'none' ? undefined : { frequency: frequency as ReminderRecurrence['frequency'], interval: Number(interval) }); }} className="h-11 w-full rounded-lg bg-secondary px-3 text-sm"><option value="none">{fr ? 'Ne pas répéter' : 'Does not repeat'}</option><option value="daily:1">{fr ? 'Chaque jour' : 'Every day'}</option><option value="weekly:1">{fr ? 'Chaque semaine' : 'Every week'}</option><option value="monthly:1">{fr ? 'Chaque mois' : 'Every month'}</option><option value="daily:2">{fr ? 'Tous les 2 jours' : 'Every 2 days'}</option><option value="weekly:2">{fr ? 'Toutes les 2 semaines' : 'Every 2 weeks'}</option></select> : <UpgradePrompt feature="recurring-reminders" compact />}</section>
      <section className="space-y-2 border-t border-border pt-4"><p className="flex items-center gap-2 text-sm font-medium"><MapPin className="size-4" />Location</p>{canLocate ? <><div className="flex gap-2"><Pressable onClick={() => { setLocationMessage('Waiting for your location…'); void navigator.geolocation?.getCurrentPosition(position => { const loc = { latitude: position.coords.latitude, longitude: position.coords.longitude, radiusMeters: 150, label: location?.label || 'Saved place', trigger: location?.trigger ?? 'arrive' as const }; setLocation(loc); setLocationMessage('Location saved for this reminder.'); }, () => setLocationMessage('Location permission was denied or unavailable.'), { timeout: 15000 }); }} className="flex-1 rounded-lg bg-secondary px-3 text-sm">Use current location</Pressable><select aria-label="Location trigger" value={location?.trigger ?? 'arrive'} onChange={e => setLocation(location ? { ...location, trigger: e.target.value as ReminderLocation['trigger'] } : undefined)} className="h-11 rounded-lg bg-secondary px-2 text-sm"><option value="arrive">When I arrive</option><option value="leave">When I leave</option></select></div>{location && <label className="block text-xs text-muted-foreground">Place name<input value={location.label} onChange={e => setLocation({ ...location, label: e.target.value })} className="mt-1 h-10 w-full rounded-lg bg-secondary px-3 text-sm text-foreground" /></label>}{locationMessage && <p role="status" className="text-xs text-muted-foreground">{locationMessage}</p>}<p className="text-[11px] leading-relaxed text-muted-foreground">Location triggers run while Ember is open. This PWA cannot reliably monitor location in the background.</p></> : <UpgradePrompt feature="location-reminders" compact />}</section>
      <p className="text-xs leading-relaxed text-muted-foreground">{fr ? 'Ember peut vous alerter lorsque l’application est ouverte. Les alertes en arrière-plan nécessitent un service push qui sera ajouté.' : 'Ember can alert you while it is open. Background alerts need a future push service.'}</p>
      {error && <p role="alert" className="text-sm text-bug">{error}</p>}
      <Pressable onClick={save} className="w-full rounded-lg bg-primary py-3 font-semibold text-primary-foreground">{fr ? 'Enregistrer le rappel' : 'Save reminder time'}</Pressable>
      {at && <Pressable onClick={() => { onRemove(); onClose(); }} className="w-full text-sm text-muted-foreground">{fr ? 'Supprimer le rappel' : 'Remove reminder'}</Pressable>}
    </div>
  </Sheet>;
}
