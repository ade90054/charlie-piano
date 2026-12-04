# Charlie - Piano Man

A piano tutor for young children. It's an installable web app (PWA) for an Android phone or tablet. It listens to the piano through the microphone or a USB MIDI cable, checks the notes and leads the player through a fixed, game-like learning path.

## Decisions
- Vanilla JS ES modules with no build step and no npm. Node isn't installed. Served as static files; the microphone needs HTTPS, except on localhost.
- Every played note goes through `js/input/input.js`. Screens never touch Web MIDI or getUserMedia directly. This keeps the later Android APK routes open: a Trusted Web Activity via Bubblewrap first, Capacitor or native later.
- Not every keyboard has MIDI, so the app uses MIDI when it's plugged in and the microphone otherwise. Tapping the on-screen keyboard always works.
- Progress is stored on the device in localStorage `charlie.v1` (`js/store.js`). There is no server. Song requests will be listed in a PIN-protected Grown-ups area.
- **Song content must be public domain or written for the app.** No copyrighted chart or musical-theatre songs; those go through the request list.
- Fonts are bundled under the SIL OFL: Bravura (music glyphs, SMuFL) and Nunito.

## Layout
- `js/input/pitch.js` holds YIN pitch detection, `NoteTracker` (onsets → noteon/noteoff) and `matchExpected` (checks known chords from the spectrum). It's pure, and shared by `mic-worklet.js` and the tests. A ringing key only counts as played again when the sound gets clearly louder than the last ~170 ms, because real piano sustain swells and fades. The mic mute after the app's own sounds includes the speaker delay (`speakerDelayMs` in `synth.js`); on tablets this delay is 100–300 ms. Metronome clicks are filtered noise with no pitch, so they keep playing while the mic listens and are never heard as notes; a new note needs four pitch readings in a row (~85 ms) that agree within 15 cents. That steadiness is what keeps voices out: a speaking voice glides, a piano note holds still. Singing a steady note will still count.
- `js/engine/judge.js` judges in wait mode and timing mode and is pure. `js/engine/exercise.js` holds the step types: talk, demo, find-key, read-note, melody, rhythm.
- `js/ui/staff.js` is the SVG staff renderer, `keyboard.js` the on-screen keyboard and `mascot.js` the Charlie character. Charlie has a picture per mood (happy, talk, think, oops, wow) in `img/charlie*.webp`, made from `art/` by `tools/make_mascot.py`, which puts every pose on the same frame so he doesn't jump when the pose changes. All poses are in the page and the mood class shows one; the talking pose shows while he speaks in his happy mood. `tools/make_icons.py` makes the app icons from the same artwork.
- `content/curriculum.json` holds units → lessons → steps. Note sequences are written like `"E4:1:3 D4:1:2 C4+E4+G4:2 r:1"` (note:beats:finger).
- Themes: `js/theme.js` sets `data-theme` (light/dark) and `data-bg` on `<html>`. Colours are CSS variables, with dark overrides under `:root[data-theme='dark']`. Never put `data-theme`/`data-bg` on other elements, because the CSS would match them. The piano keys keep real-piano colours in both themes. Settings live on `#settings`, the fifth tab in the bottom bar.
- `js/app.js` gives every screen its own container (`#app > .view`, `display: contents`). Screens load asynchronously, so one that finishes after the user has moved on draws into a detached container; pass the screen's root as the second argument to `onLeave(fn, root)` so a late screen is cleaned up at once.
- Every button, tab link and checkbox plays `tapSound()` (`synth.js`, volume `TAP_VOLUME`) from one click listener in `app.js`; the piano keys (`.kb`) and the rhythm drum (`.drum`) are left out. It obeys the App sounds setting.
- Settings has a "Reset all progress" button behind a confirmation `<dialog>`; `store.reset()` keeps settings.
- `sw.js` is network-first with a cache fallback. Add new files to `CORE` and bump `CACHE` when shipping.

## Status
- Build step 1 is done: the shell, input (MIDI, mic and touch), the staff, the engine, Unit 1 (8 lessons), the path, stars, XP, the streak, badges, the Me screen and piano setup.
- Next is build step 2: Unit 2, the song library with search and requests, the song JSON format, wait and tempo play.
- Then chords and Unit 3, both hands and Unit 4, workouts, the Grown-ups area, latency calibration, Unit 5.
- Not yet tried on a real piano or tablet.

## Testing
- `.venv\Scripts\python -m pytest` runs:
  - the JS unit tests in `tests/js/` inside Chromium, through `tests/runner.html`;
  - an end-to-end lesson;
  - the real microphone worklet fed `tests/audio/c-d-e.wav` through Chromium's fake microphone.
- To run the app locally: `.venv\Scripts\python tools\serve.py`, then open http://localhost:8020.
- `window.__charlie.play(midi)` plays a note in tests.
- Check UI at 390×844 and 844×390 (phone), 1280×800 and 800×1280 (tablet), and look at the screenshots. Short landscape screens (height ≤ 640px, which includes some tablets in fullscreen) have their own side-by-side lesson layout at the end of `css/app.css`; in any landscape view the rhythm drum sits beside the rhythm line. Also check 1000×600 and 1024×768.
- Lesson nodes bob, so click them with `force=True` in Playwright.

## Git
- Use the personal GitHub identity set in the repo's local config.
- Commit and push only when asked. Every push to `main` updates the live site on GitHub Pages.
