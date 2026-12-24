# Ember — welcome animation, thinking animation and iOS polish

Add the two animations from your demo file and give the whole phone app a more native iPhone feel.

## 1. Welcome animation (first open only)
- Plays when someone lands on the app: the thinker is drawn line by line with a glowing pen, the question mark lights up in ember orange with soft sparks, then "ember" appears letter by letter.
- Shown once per visit (not again when moving between screens); tap anywhere to skip.
- Fades smoothly into the Welcome screen, matching dark or light mode.
- Respects the iPhone "Reduce Motion" setting with a short simple fade instead.

## 2. "Ember is thinking" animation
- Small animated thinker with the glowing question mark, in four sizes.
- Used in: AI help on a note, after finishing a voice recording while it is prepared, and while a pairing code is created on the Devices screen.

## 3. iOS design and animation polish
- Screens slide in from the right and back out when going back, like iPhone apps; swipe from the left edge to go back.
- Bottom sheets (quick capture, filters) with a drag handle, swipe down to close and a rubber-band feel.
- Frosted glass tab bar and headers; large titles that shrink into the top bar while scrolling.
- Light haptic-style press feedback on buttons, cards and toggles; iOS-style switches and segmented controls.
- Note cards appear with a gentle stagger; deleting or changing status animates in place.
- Typography and spacing tuned to iPhone sizes, proper safe areas for the notch and home bar, larger touch targets.
- Keyboard-aware capture screen so the text box and Save button stay visible.

## Technical details
- `src/components/ember/WelcomeIntro.tsx`: port of `Ember.welcome` canvas animation as a client-only React component, mounted from `__root.tsx`, gated by `sessionStorage` via the storage adapter, `prefers-reduced-motion` fallback.
- `src/components/ember/EmberThinking.tsx`: port of `Ember.inline` SVG, sizes 20/28/40/56, used in `notes.$id.tsx`, `voice.tsx`/`capture.tsx`, `connect.tsx`.
- Route transitions with motion `AnimatePresence` keyed on pathname, direction from history; edge-swipe back gesture via pointer events.
- Extend `Sheet.tsx` with drag-to-dismiss; collapsing title in `Screen.tsx`; new motion tokens in `src/lib/motion.ts`; `navigator.vibrate` where available behind a platform adapter.
- No service worker added; verify in an iPhone-sized preview in light and dark mode.
