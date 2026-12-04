# Charlie - Piano Man

A game-like piano tutor for Android phones and tablets. It listens to you play, through the microphone or a USB MIDI cable, tells you whether each note is right, and leads you along a learning path:

1. Piano basics
2. Simple melodies
3. Chords
4. Both hands
5. Musicianship

## Run it locally
```
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\python -m playwright install chromium   # only for tests
.venv\Scripts\python tools\serve.py
```
Open http://localhost:8020 in Chrome.

## Put it on the tablet
The microphone only works over HTTPS. Publish the folder with GitHub Pages (Settings → Pages → deploy from `main`, root). Then open the site in Chrome on the tablet and choose **Add to Home screen**. After the first visit it works offline.

For MIDI, connect the keyboard's USB cable to the tablet with a USB-OTG adaptor. The app picks it up automatically: see **Me → Set up my piano**.

## Tests
```
.venv\Scripts\python -m pytest
```

## Credits
- Bravura music font © Steinberg Media Technologies, SIL Open Font License (`fonts/Bravura-OFL.txt`).
- Nunito font © The Nunito Project Authors, SIL Open Font License (`fonts/Nunito-OFL.txt`).
- All music is public domain or written for this app.
