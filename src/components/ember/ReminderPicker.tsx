import { useState } from 'react';
import { addDays, format } from 'date-fns';
import { Clock, Laptop, Smartphone } from 'lucide-react';
import { Calendar } from '@/components/ui/calendar';
import { futureReminder } from '@/lib/catch-rules';
import { useCatchDevices } from '@/lib/platform/workspace';
import { cn } from '@/lib/utils';
import { Pressable } from './Pressable';
import { Sheet } from './Sheet';
import { Segmented } from './Segmented';
export interface ReminderChoice { at: string; deviceId: string; device: string; }
export function ReminderPicker({ at, deviceId, onSave, onRemove, onClose }: { at?: string | null; deviceId?: string; onSave: (reminder: ReminderChoice) => void; onRemove: () => void; onClose: () => void }) {
  const initial = at ? new Date(at) : addDays(new Date(), 1);
  const [date, setDate] = useState(initial);
  const [hour, setHour] = useState(at ? initial.getHours() : 18);
  const [minute, setMinute] = useState(at ? initial.getMinutes() : 0);
  const [tab, setTab] = useState<'date' | 'time'>('date');
  const devices = useCatchDevices(); const [target, setTarget] = useState(deviceId ?? 'phone');
  const [error, setError] = useState('');
  const selected = new Date(date); selected.setHours(hour, minute, 0, 0);
  const save = () => {
    if (!futureReminder(selected.toISOString())) { setError('Choose a date and time in the future.'); return; }
    const device = devices.find(d => d.id === target); if (!device) { setError('Choose a reminder device.'); return; }
    onSave({ at: selected.toISOString(), deviceId: device.id, device: device.name }); onClose();
  };
  return <Sheet open onClose={onClose} title="When should it find you?">
    <div className="space-y-4 px-2 pb-2">
      <div className="flex items-center justify-between border-b border-border pb-3"><div><p className="text-xs text-muted-foreground">Your reminder</p><p className="mt-1 text-lg font-semibold">{format(selected, 'EEE, d MMM')} <span className="text-muted-foreground">· {format(selected, 'HH:mm')}</span></p></div><Clock className="size-6 text-sage" /></div>
      <Segmented label="Reminder picker" value={tab} onChange={setTab} options={[{ id: 'date', label: 'Date' }, { id: 'time', label: 'Clock' }]} />
      {tab === 'date' ? <div><div className="flex gap-2">{[0, 1, 7].map((n) => <Pressable key={n} onClick={() => { setDate(addDays(new Date(), n)); setError(''); }} className="flex-1 rounded-lg bg-secondary px-2 text-xs">{n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : 'In a week'}</Pressable>)}</div><Calendar mode="single" required selected={date} onSelect={(d) => { setDate(d); setError(''); }} disabled={{ before: new Date(new Date().setHours(0, 0, 0, 0)) }} defaultMonth={date} className="mx-auto w-full bg-transparent px-0 [--cell-size:2.25rem]" /></div> : <div className="py-3"><div className="mb-5 flex items-center justify-center gap-2 text-[52px] font-light tabular-nums"><span>{String(hour).padStart(2, '0')}</span><span className="text-sage">:</span><span>{String(minute).padStart(2, '0')}</span></div><div className="grid grid-cols-2 gap-4">{[{ label: 'Hour', value: hour, max: 24, setter: setHour }, { label: 'Minute', value: minute, max: 60, setter: setMinute }].map(field => <label key={field.label} className="text-xs text-muted-foreground">{field.label}<select aria-label={`Reminder ${field.label.toLowerCase()}`} value={field.value} onChange={e => { field.setter(Number(e.target.value)); setError(''); }} className="mt-2 h-12 w-full rounded-lg bg-secondary px-3 text-xl text-foreground">{Array.from({ length: field.max }, (_, i) => <option key={i} value={i}>{String(i).padStart(2, '0')}</option>)}</select></label>)}</div><p className="mt-3 text-center text-xs text-muted-foreground">Local time · 24-hour clock</p></div>}
      <div><p className="mb-2 text-sm font-medium">Remind me on</p><div className="space-y-1">{devices.map(d => { const Icon = d.kind === 'phone' ? Smartphone : Laptop; return <Pressable key={d.id} role="radio" aria-checked={d.id === target} onClick={() => setTarget(d.id)} className={cn('flex w-full items-center gap-3 rounded-lg px-3 text-left text-sm', target === d.id ? 'bg-accent' : '')}><Icon className="size-4 shrink-0" /><span className="min-w-0 flex-1 break-words">{d.name}</span><span className={cn('size-4 shrink-0 rounded-full border-4', target === d.id ? 'border-primary bg-primary-foreground' : 'border-input')} /></Pressable>; })}</div></div>
      <p className="text-xs leading-relaxed text-muted-foreground">Saved on this device. Reminder delivery awaits connection.</p>
      {error && <p role="alert" className="text-sm text-bug">{error}</p>}
      <Pressable onClick={save} className="w-full rounded-lg bg-primary py-3 font-semibold text-primary-foreground">Set reminder</Pressable>
      {at && <Pressable onClick={() => { onRemove(); onClose(); }} className="w-full text-sm text-muted-foreground">Remove reminder</Pressable>}
    </div>
  </Sheet>;
}
