import { describe, expect, it } from 'vitest';
import { canAddComputer, futureReminder, isOnDevice, yearStats } from '@/lib/catch-rules';
import { PLAN_PRICES_XAF } from '@/lib/plan-config';
import { hasFeature } from '@/lib/entitlements';
import { formatWhen, notesService, type Note } from '@/lib/notes-store';
const catchNote: Note = { id: 'test', title: 'Fix checkout', body: 'Reproduce the error', type: 'bug', status: 'completed', createdAt: '2026-12-10T10:00:00Z', targetDeviceIds: ['phone', 'work'], photoDataUrl: 'data:image/png;base64,test' };
describe('Ember product rules', () => {
 it('free supports a phone and exactly one other computer', () => { expect(canAddComputer('free', 0)).toBe(true); expect(canAddComputer('free', 1)).toBe(false); expect(canAddComputer('free', 2)).toBe(false); });
 it('paid plans allow multiple computer destinations', () => { expect(canAddComputer('plus', 2)).toBe(true); expect(canAddComputer('studio', 3)).toBe(true); });
 it('a work catch is not automatically sent to home', () => { expect(isOnDevice(catchNote, 'work')).toBe(true); expect(isOnDevice(catchNote, 'home')).toBe(false); expect(isOnDevice({}, 'work')).toBe(false); });
 it('future Plus and Studio prices match the feedback plan', () => { expect(PLAN_PRICES_XAF).toEqual({ plus: 1000, studio: 1500 }); });
 it('makes all available features accessible during the feedback launch', () => { expect(hasFeature('voice-transcription')).toBe(true); expect(hasFeature('location-reminders')).toBe(true); expect(hasFeature('custom-templates')).toBe(true); });
 it('reminders must be in the future', () => { const now = new Date('2026-12-10T10:00:00Z'); expect(futureReminder('2026-12-11T19:30:00Z', now)).toBe(true); expect(futureReminder('2026-12-09T19:30:00Z', now)).toBe(false); });
 it('formats catch dates without crashing the detail page', () => { expect(formatWhen(new Date(2026, 11, 12, 14, 30).toISOString(), new Date(2026, 11, 12, 10, 0))).toMatch(/^Today/); });
 it('annual recap includes only selected year and counts no private content', () => { const stats = yearStats([catchNote, { ...catchNote, createdAt: '2025-01-01T10:00:00Z' }], 2026); expect(stats).toEqual({ year: 2026, total: 1, ideas: 0, bugs: 1, completed: 1, photos: 1 }); });
 it('removing a reminder preserves the same catch and attachment', () => { const note = notesService.create({ title: catchNote.title, body: catchNote.body, type: 'bug', photoDataUrl: catchNote.photoDataUrl ?? '', reminder: { at: '2026-12-11T19:30:00Z', device: 'Work', deviceId: 'work' } }); notesService.clearReminder(note.id); expect(notesService.get(note.id)?.reminder).toBeUndefined(); expect(notesService.get(note.id)?.photoDataUrl).toBe(catchNote.photoDataUrl); notesService.remove(note.id); });
});
