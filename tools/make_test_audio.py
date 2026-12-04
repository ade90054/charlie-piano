"""Write tests/audio/c-d-e.wav: piano-like C4, D4, E4 for the fake-microphone test."""
import math, struct, wave
from pathlib import Path

SR = 48000
OUT = Path(__file__).resolve().parent.parent / "tests" / "audio" / "c-d-e.wav"

def tone(midi, secs):
    f = 440 * 2 ** ((midi - 69) / 12)
    out = []
    for i in range(int(secs * SR)):
        t = i / SR
        env = min(1, t / 0.004) * math.exp(-t * 3)
        v = sum(a * math.sin(2 * math.pi * f * h * t) for h, a in ((1, 1), (2, .6), (3, .35), (4, .2)))
        out.append(0.25 * env * v / 2)
    return out

samples = [0.0] * int(0.5 * SR)
for m in (60, 62, 64):
    samples += tone(m, 0.7)
samples += [0.0] * int(0.5 * SR)
with wave.open(str(OUT), "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, s)) * 32767)) for s in samples))
print("wrote", OUT)
