# Ember mobile interaction redesign

Rebuild the mobile experience rather than reproducing the reference screenshots. Keep the chosen thinking-man logo, note storage and frontend-only scope. Desktop remains a later phase.

1. Establish charcoal/cream dark mode and a paper/ink light mode, system typography, consistent spring motion, safe areas and reduced-motion support.
2. Home becomes a personal workspace: greeting, welcome-back continuity, recent captures, reminders and immediate capture access. Shared tab navigation opens capture choices in a draggable bottom sheet.
3. Notes and lists use editorial rows rather than card grids, animated selection, contextual actions and swipe completion/archive.
4. Capture becomes a distraction-free, keyboard-aware editor. Preserve dismissed text drafts, restore them, and move category/reminder settings into sheets.
5. Voice gets a focused microphone, real input-driven waveform, pause/resume, timer, audio playback, processing and saved confirmation. No simulated transcription or sync.
6. Refine onboarding and device screens to match. Keep account, AI and PC pairing limitations explicit until the user's backend is connected.
7. Verify real interactions at mobile sizes, draft recovery, light/dark themes, swipe/sheet dismissal and microphone recording.

## Technical approach
Reuse notesService and platform interfaces. Use Motion consistently with shared tokens and reduced-motion configuration; extend the web recorder with an AudioContext analyser. No service worker or new backend. Keep each route's metadata unique.
