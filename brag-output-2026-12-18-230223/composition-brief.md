# Hyperframes Composition Brief: Ember

## Objective
Create a short vertical product film showing Ember’s mobile reminder flow.

## Output
- Composition directory: `composition/`
- Rendered video: `brag.mp4`
- Format: vertical — 1080x1920
- Duration: 23.4 seconds

## Source Material
- Project root: `C:/Users/Ultra Tech/Desktop/Ember/ember-connect`
- Primary files read: `src/routes/home.tsx`, `src/routes/capture.tsx`, `src/components/ember/ReminderPicker.tsx`, `src/styles.css`, `README.md`
- Product name: Ember
- Tagline: “Keep it in mind.”
- Key UI: home, New reminder editor, time picker and saved confirmation
- Copy to show verbatim: “Keep it in mind.”, “A simple place for your reminders.”, “Make a catch”, “New reminder”, “What should Ember remind you about?”, “When should Ember remind you?”, “Remind me on”, “This phone”, “Save reminder time”, “Reminder saved.”

## Creative Direction
- Tone preset: polished
- Creative direction: warm, restrained mobile product film
- Interpretation: large readable copy, gentle motion, real product labels and a measured music bed.
- Angle: give a passing thought a chosen time, with Ember’s actual mobile capture flow as the centerpiece.
- Hook: show Ember home and “Make a catch” from frame 0.
- Outro: actual app icon, “Ember”, “Keep it in mind.”
- Avoid generic SaaS language, unsupported notification promises, personal data and unrelated visuals.

## Visual Identity
- Background: `oklch(0.2 0.008 180)` (dark theme); rendered approximation `#303332`
- Text: `oklch(0.96 0.03 100)`; rendered approximation `#F1F0E6`
- Accent: sage `oklch(0.72 0.04 110)`; rendered approximation `#A8B79A`
- Display/body font: app system UI / DM Sans stack; raster fallback: Segoe UI
- Project visual references: actual `public/icon-512.png`, mobile screen copy and sage interface accents

## Storyboard
1. Home — 5s — “Keep it in mind.” and “Make a catch” CTA.
2. Catch — 5s — “New reminder” with fictional “Call Mum on Sunday”.
3. Choose a time — 5s — actual reminder picker with “Tomorrow · 18:00”.
4. Saved — 5s — actual “Reminder saved.” confirmation.
5. Ember — 5s — actual app icon and tagline.

## Audio
- Audio role: warm, restrained bed
- Music: `assets/music/happy-beats-business-moves-vol-9-by-ende-dot-app.mp3`
- Music treatment: low, even level; fade out across the last 1.2 seconds
- Music cue guidance: bundled cues indicate strong beats at 4.23s, 6.34s, and 10.54s; used only as loose timing hints
- Audio-reactive treatment: none
- Audio-coupled moments: soft clicks at Make a catch and Save reminder time
- SFX posture: sparse
- Audio files: music and a low-risk click copied into `composition/assets/`

## Rendering note
The HyperFrames HTML composition and final MP4 are authored from this plan. The available HyperFrames browser check could not start Chrome on this Windows host; the MP4 is rendered through FFmpeg from source-faithful PNG panels and the licensed audio asset. The panels are reconstructed from source code because local Ember SSR requires a Clerk secret not present in this checkout; no secret or account data was read.
