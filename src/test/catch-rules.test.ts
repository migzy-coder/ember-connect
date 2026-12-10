import { describe, expect, it } from 'vitest';
import { canAddComputer, futureReminder, isOnDevice, yearStats } from '@/lib/catch-rules';
import { INITIAL_ROLLOUT, PLAN_PRICES_XAF, REFERRAL_REWARD_DAYS } from '@/lib/plan-config';
import { notesService, type Note } from '@/lib/notes-store';
const catchNote: Note = { id: 'test', title: 'Fix checkout', body: 'Reproduce the error', type: 'bug', status: 'completed', createdAt: '2026-12-10T10:00:00Z', targetDeviceIds: ['phone', 'work'], photoDataUrl: 'data:image/png;base64,test' };
describe('Ember product rules', () => {
 it('free supports a phone and exactly one other computer', () => { expect(canAddComputer('free', 0)).toBe(true); expect(canAddComputer('free', 1)).toBe(false); expect(canAddComputer('free', 2)).toBe(false); });
 it('paid plans allow multiple computer destinations', () => { expect(canAddComputer('plus', 2)).toBe(true); expect(canAddComputer('studio', 3)).toBe(true); });
 it('a work catch is not automatically sent to home', () => { expect(isOnDevice(catchNote, 'work')).toBe(true); expect(isOnDevice(catchNote, 'home')).toBe(false); expect(isOnDevice({}, 'work')).toBe(false); });
 it('first paid plan costs 2000 FCFA per month', () => { expect(PLAN_PRICES_XAF.plus).toBe(2000); });
 it('second paid plan costs 3500 FCFA per month', () => { expect(PLAN_PRICES_XAF.studio).toBe(3500); });
 it('paid plans are disabled until version two rollout', () => { expect(INITIAL_ROLLOUT).toEqual({ plus: false, studio: false }); });
 it('a qualifying referral earns three premium days', () => { expect(REFERRAL_REWARD_DAYS).toBe(3); });
 it('reminders must be in the future', () => { const now = new Date('2026-12-10T10:00:00Z'); expect(futureReminder('2026-12-11T19:30:00Z', now)).toBe(true); expect(futureReminder('2026-12-09T19:30:00Z', now)).toBe(false); });
 it('annual recap includes only selected year and counts no private content', () => { const stats = yearStats([catchNote, { ...catchNote, createdAt: '2025-01-01T10:00:00Z' }], 2026); expect(stats).toEqual({ year: 2026, total: 1, ideas: 0, bugs: 1, completed: 1, photos: 1 }); });
 it('removing a reminder preserves the same catch and attachment', () => { const note = notesService.create({ title: catchNote.title, body: catchNote.body, type: 'bug', photoDataUrl: catchNote.photoDataUrl ?? '', reminder: { at: '2026-12-11T19:30:00Z', device: 'Work', deviceId: 'work' } }); notesService.clearReminder(note.id); expect(notesService.get(note.id)?.reminder).toBeUndefined(); expect(notesService.get(note.id)?.photoDataUrl).toBe(catchNote.photoDataUrl); notesService.remove(note.id); });
});
