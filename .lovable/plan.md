# Ember — mobile frontend (phase 1)

Build the phone experience of Ember following your 6 screens exactly: dark charcoal background, cream pill buttons and cards, flame logo next to the "Ember" name. Frontend only; the desktop part comes later.

## How iPhone users get it
iPhones can't install an .apk, so Ember will also work as an installable web app: iPhone users open the link in Safari, tap Share → "Add to Home Screen", and get an Ember icon that opens full screen like a real app. Android users can use the same link or your .apk later.

## Screens
1. **Welcome** — flame logo, "Your Thoughts, Never lost", cream "GET STARTED" button with arrow, decorative cream ring top-right.
2. **Sign up / Log in** — tabs Sign Up / Log In, email and password fields, "Continue with Google", big cream button. Visual only for now (no real accounts); it moves you into the app.
3. **Home** — logo + menu, "what is on your mind today?", "Your ideas deserve a place.", round "+" button opening quick capture.
4. **Quick capture** (new, same style) — one text box, mic button to record a voice note (recording timer, stop/cancel), auto-suggested category Idea / Bug / Other you can change, optional "Remind me at… on my PC".
5. **My Notes** — search, Idea / Bug / Other switch, two-column cream cards with colored label (green Idea, red Bug), title, text, date.
6. **My Categories** — chips All Notes / Active / Completed / Archived / Pending, list of dark cards with status badge, title, type and time.
7. **Note detail** (new) — full note, change category or status, reminder, and an "AI help" area showing placeholder suggestions (questions for ideas, likely causes for bugs).
8. **Menu** — links to Home, My Notes, My Categories, "Connect to PC" (shows a pairing code screen as a visual placeholder for your .exe link).

## Data for now
Notes are sample data plus anything you add, kept on the device so the app feels real. Everything goes through one small "notes service" file so you can later plug in your own server/sync with your PC app without touching the screens.

## Technical details
- TanStack routes: `/`, `/auth`, `/home`, `/capture`, `/notes` (search param `type`), `/categories` (search param `status`), `/notes/$id`, `/connect`.
- Design tokens in `src/styles.css` (charcoal `#232B2A`, cream `#FFFBD6`, sage `#B5B89A`, idea green, bug red, status blue/grey); Inter font.
- `src/lib/notes-store.ts`: typed `Note` model (id, title, body, type, status, createdAt, reminder, audio) with an interface (`list/get/create/update`) backed by localStorage, guarded for SSR — swap for an API later.
- Voice recording via MediaRecorder (client-only), no transcription yet.
- Logo: generate a flame mark matching the design (orange/red gradient flame), used in header and as app icon/favicon.
- Installable web app: `manifest.webmanifest`, apple-touch-icon, `apple-mobile-web-app-capable` meta, theme color. No offline/service worker.
- Layout capped to phone width, centered on larger screens until the desktop phase.

## Not in this phase
Real accounts, real AI, sync with the PC app, desktop "Welcome back" view, push notifications.
