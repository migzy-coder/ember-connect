# Brag Plan: Ember

## What is this app?
Ember is a mobile-first reminder app for capturing a thought and assigning it a reminder time.

## The angle
Make the quiet, familiar moment of forgetting feel tangible, then show Ember’s real mobile flow: a thought becomes a reminder when the person chooses its time. Keep the tone calm and human; let the product UI carry the story.

## Hook (first 2-3 seconds)
Open on Ember’s real home headline, “Keep it in mind.”, with the “Make a catch” action visible immediately.

## Key moments (the middle)
- Tap into “New reminder” and enter a fictional example: “Call Mum on Sunday”.
- Show the reminder picker’s actual title and “Tomorrow · 18:00” example time.
- Land on the app’s real “Reminder saved.” confirmation.

## Outro / punchline
The Ember icon and the product’s line: “Keep it in mind.”

## User flow worth showing
Home → Make a catch → enter reminder text → choose date and time → Save reminder time → “Reminder saved.”

## Tone
- Preset: polished
- Creative direction: a warm, restrained mobile product film
- Interpretation: clear product screens, gentle motion, concise copy, and a measured music bed.

## Format: vertical — 1080x1920
## Duration: 23.4 seconds

## Visual identity (from the project)
- Background: dark theme `oklch(0.2 0.008 180)`; approximate rendered sRGB `#303332`
- Accent: sage `oklch(0.72 0.04 110)`; approximate rendered sRGB `#A8B79A`
- Text: `oklch(0.96 0.03 100)`; approximate rendered sRGB `#F1F0E6`
- Display font: system UI / DM Sans stack in the app; Segoe UI used for this raster fallback
- Body font: system UI / DM Sans stack in the app; Segoe UI used for this raster fallback
- Strongest visual element: the calm dark Ember interface, its sage reminder accents, and the “Make a catch” action

## Share copy (draft)
Ember gives a passing thought a place to land—and a time to come back to it.

## Audio direction
- Role: warm, polished bed with a few quiet interaction accents
- Music: Happy Beats / Business Moves Vol. 9 by Sascha Ende
- Music treatment: begin under the opening screen at low level, hold evenly, fade under the final icon
- Music cue guidance: bundled preset `assets/music/cues/happy-beats-business-moves-vol-9-by-ende-dot-app.music-cues.md`, 114.84 BPM; strongest cues at 4.23s and 6.34s; beat grid around 10.01–12.65s
- Audio-reactive treatment: none; motion should stay calm and independent of the music
- SFX posture: sparse, low-volume taps on the make-a-catch and save actions
- Audio-coupled moments: the “Make a catch” and “Save reminder time” interactions receive quiet clicks
- Restraint rule: no notification chime or sound implying background delivery

## Storyboard

### Scene 1 — Home — 5s
Show the actual home copy “Keep it in mind.”, “A simple place for your reminders.”, and “Make a catch”; the CTA is visible in the first frame. A fictional empty state makes the screen feel like a first use.
Sequential/interaction: one small cursor tap lands on “Make a catch”.
Audio intent: warm and immediately present.
Audio-coupled idea: a quiet click at the tap.
Transition mood: soft crossfade → Scene 2

### Scene 2 — Catch — 5s
Show the actual “New reminder” editor with the source placeholder and fictional typed example “Call Mum on Sunday”.
Sequential/interaction: type the example, then tap “Save”.
Audio intent: understated, tactile.
Audio-coupled idea: a soft click as Save is pressed.
Transition mood: soft crossfade → Scene 3

### Scene 3 — Choose a time — 5s
Show the actual reminder picker title “When should Ember remind you?”, a fictional “Tomorrow · 18:00” selection (the source defaults to tomorrow at 18:00), “Remind me on”, “This phone”, and “Save reminder time”.
Sequential/interaction: emphasize the selected time, then tap the source’s save button.
Audio intent: settle the rhythm as the choice becomes clear.
Audio-coupled idea: quiet selection and save taps.
Transition mood: soft crossfade → Scene 4

### Scene 4 — Saved — 5s
Show the app’s real “Reminder saved.” confirmation with a restrained checkmark; no lock-screen alert is shown.
Sequential/interaction: the confirmation resolves in a gentle scale and fade.
Audio intent: a soft, warm resolution.
Audio-coupled idea: a quiet confirmation accent.
Transition mood: clean crossfade → Scene 5

### Scene 5 — Ember — 5s
Use the actual app icon asset with the Ember name and “Keep it in mind.” on the app’s dark background.
Sequential/interaction: none; hold cleanly for the loop / end card.
Audio intent: music fades out with the image.
Audio-coupled idea: none.
Transition mood: hold to end

**Music mood for this video:** warm, polished
**Audio summary:** a restrained instrumental bed supports the real reminder flow, with quiet taps at the main actions and no notification sound.

## Verified questions
1. App: a mobile-first app for writing reminders and choosing a time.
2. Strongest line: “Keep it in mind.”
3. Visual hook: the product’s dark screen, sage accents, and clear home CTA.
4. Actual UI to show: home, new-reminder editor, reminder picker, saved confirmation.
5. Shortest satisfying video: about 20 seconds; 23.4 seconds gives each step room to read.
6. Tone: polished; warm, restrained mobile product film.
7. Audio: licensed warm music bed with soft interaction clicks.
8. Caption: “Ember gives a passing thought a place to land—and a time to come back to it.”
9. Flow: open home → Make a catch → write a reminder → choose a time → save.

## Source and accuracy notes
- Primary files read: `src/routes/home.tsx`, `src/routes/capture.tsx`, `src/components/ember/ReminderPicker.tsx`, `src/styles.css`, and `README.md`.
- This project’s local browser session cannot render Ember because the local Clerk secret is absent. The panels are a source-faithful visual recreation using the exact verified product copy and colors, not a live screen capture.
- “Call Mum on Sunday” is fictional sample text. The selected time is illustrative. The video does not promise background notifications; the product copy says reminders can alert while the app is open and background alerts need a future push service.
