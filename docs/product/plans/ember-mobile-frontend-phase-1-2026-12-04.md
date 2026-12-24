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

# ADDITIONAL ARCHITECTURE REQUIREMENTS — EMBER CROSS-PLATFORM DEVELOPMENT

Ember must be developed as a cross-platform application from the beginning.

The final product must support:

1. Web/PWA.
2. Windows desktop application (.exe).
3. Android application (.apk/.aab).
4. iOS application (PWA initially, native Capacitor application later).

## Shared application architecture

Use React + TypeScript + Vite as the primary frontend.

The same core application and business logic should be reusable across all platforms.

Structure the application so that platform-specific functionality is isolated behind reusable service interfaces.

For example:

- Authentication service.
- Cloud synchronization service.
- Local storage service.
- Audio recording service.
- Notification service.
- Device management service.
- AI service.

Do not tightly couple the application to browser-only APIs.

## Platform packaging

Prepare the project for:

- Tauri 2 for Windows desktop packaging.
- Capacitor for Android and iOS packaging.
- PWA support for browser-based installation.

Do not attempt to build three separate frontend applications.

Maintain one shared frontend with platform-specific adapters where required.

## Device synchronization

All devices must use the same authenticated user account and cloud backend.

When a user captures a note on mobile:

1. Save the note locally.
2. Upload it to the backend.
3. Synchronize it with other authenticated devices.
4. Update the desktop application when it becomes available.
5. Include the new capture in the next Welcome Back experience.

Support real-time synchronization when online and reliable synchronization when offline.

Prevent duplicate captures and handle conflicting edits appropriately.

## Device management

Create a My Devices section in Settings.

Users should be able to:

- View their connected devices.
- See device names and platform types.
- See last synchronization time.
- See device connection status where available.
- Revoke device access.
- Connect another device through QR-code pairing.

Device pairing must use secure, short-lived authorization tokens.

Never expose authentication tokens inside QR codes or URLs in a way that allows permanent account access.

## Windows desktop requirements

Prepare the application for Tauri 2.

Support:

- Windows installer generation.
- System tray.
- Optional launch at startup.
- Desktop notifications.
- Background synchronization.
- Secure local storage.
- Native window behavior.
- Offline capture where possible.

## Android requirements

Prepare the application for Capacitor.

Support:

- APK and Android App Bundle generation.
- Microphone access.
- Native notifications.
- Local persistence.
- Background synchronization where supported.
- Secure authentication.
- Android-safe navigation.

## iOS requirements

Ensure the web application works correctly as an installable iOS PWA.

Support:

- Safari compatibility.
- Add to Home Screen.
- Standalone application display.
- Safe-area insets.
- Touch-friendly controls.
- Audio recording.
- Web Push notifications where supported.
- Reliable cloud synchronization.

Keep the architecture compatible with future Capacitor iOS packaging.

Do not assume browser APIs are available identically on Windows, Android and iOS.

## Important implementation rule

Do not package the application until the core web application is stable.

Build the platform adapters and architecture early, but implement and test the main application experience before producing installation builds.

The goal is one Ember product, one account system, one synchronized data source and multiple platform experiences.