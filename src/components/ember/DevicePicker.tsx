import { Check, Laptop, Smartphone } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { useCatchDevices } from '@/lib/platform/workspace';
import { Pressable } from './Pressable';
import { cn } from '@/lib/utils';
export function DevicePicker({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const devices = useCatchDevices();
  return <div className="space-y-2"><p className="mb-2 text-sm font-medium">Keep this catch on</p>{devices.map(d => {
    const selected = value.includes(d.id); const Icon = d.kind === 'phone' ? Smartphone : Laptop;
    return <Pressable key={d.id} role="checkbox" aria-checked={selected} aria-label={d.name} onClick={() => onChange(selected ? value.filter(id => id !== d.id) : [...value, d.id])} className={cn('flex w-full items-center gap-3 rounded-lg border px-3 py-3 text-left', selected ? 'border-sage bg-accent' : 'border-border')}><Icon className="size-5 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1"><span className="block break-words text-sm font-medium">{d.name}</span><span className="text-xs text-muted-foreground">{d.kind === 'phone' ? 'Saved locally' : 'Destination preview · sync pending'}</span></span><span className={cn('grid size-5 shrink-0 place-items-center rounded border', selected ? 'border-primary bg-primary text-primary-foreground' : 'border-input')}>{selected && <Check className="size-3.5" />}</span></Pressable>;
  })}<Link to="/connect" className="block py-2 text-xs text-muted-foreground underline underline-offset-4">Manage computers</Link></div>;
}
