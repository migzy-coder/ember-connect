import type { Note } from './notes-store';
export type Plan = 'free' | 'plus' | 'studio';
export const FREE_COMPUTER_LIMIT = 1;
export function canAddComputer(plan: Plan, count: number) { return plan !== 'free' || count < FREE_COMPUTER_LIMIT; }
export function isOnDevice(note: Pick<Note, 'targetDeviceIds'>, id: string) { return (note.targetDeviceIds ?? ['phone']).includes(id); }
export function futureReminder(at: string, now = new Date()) { return Number.isFinite(new Date(at).getTime()) && new Date(at).getTime() > now.getTime(); }
export function yearStats(notes: Note[], year: number) {
  const catches = notes.filter(n => new Date(n.createdAt).getFullYear() === year);
  return { year, total: catches.length, ideas: catches.filter(n => n.type === 'idea').length, bugs: catches.filter(n => n.type === 'bug').length, completed: catches.filter(n => n.status === 'completed').length, photos: catches.filter(n => n.photoDataUrl).length };
}
