import { createFileRoute, redirect } from '@tanstack/react-router';
import { pageHead } from '@/components/ember/meta';
import type { NoteStatus } from '@/lib/notes-store';
export const Route = createFileRoute('/categories')({
 validateSearch: (s: Record<string, unknown>): { status?: 'all' | NoteStatus } => { const status = s['status']; return status === 'all' || status === 'active' || status === 'pending' || status === 'completed' || status === 'archived' ? { status } : {}; },
 head: () => pageHead('Catch lists', 'Your Ember lists are now part of your unified catches.'),
 beforeLoad: ({ search }) => { throw redirect({ to: '/notes', search: { status: search.status ?? 'all' }, statusCode: 301 }); },
});
