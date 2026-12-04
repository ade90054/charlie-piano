// Pitch detection shared by the microphone worklet and the tests.
// Pure functions and a small state machine: no DOM, no Web Audio.

export const A4 = 440;

export function freqToMidi(f, a4 = A4) {
  return 69 + 12 * Math.log2(f / a4);
}

export function midiToFreq(m, a4 = A4) {
  return a4 * Math.pow(2, (m - 69) / 12);
}

// YIN (de Cheveigné & Kawahara 2002). Returns {freq, clarity} or null.
// clarity is 1 - the dip's depth in the cumulative mean normalised difference.
export function yin(buf, sr, { minF = 60, maxF = 2400, threshold = 0.15 } = {}) {
  const maxTau = Math.min(Math.floor(sr / minF), buf.length >> 1);
  const minTau = Math.max(2, Math.floor(sr / maxF));
  const W = buf.length - maxTau;
  const d = new Float32Array(maxTau + 1);
  for (let tau = 1; tau <= maxTau; tau++) {
    let s = 0;
    for (let i = 0; i < W; i++) {
      const x = buf[i] - buf[i + tau];
      s += x * x;
    }
    d[tau] = s;
  }
  d[0] = 1;
  let run = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    run += d[tau];
    d[tau] = run > 0 ? (d[tau] * tau) / run : 1;
  }
  let tau = -1;
  for (let t = minTau; t <= maxTau; t++) {
    if (d[t] < threshold) {
      while (t + 1 <= maxTau && d[t + 1] < d[t]) t++;
      tau = t;
      break;
    }
  }
  if (tau < 0) {
    let best = minTau;
    for (let t = minTau; t <= maxTau; t++) if (d[t] < d[best]) best = t;
    if (d[best] > 0.35) return null;
    tau = best;
  }
  let better = tau;
  if (tau > 1 && tau < maxTau) {
    const a = d[tau - 1], b = d[tau], c = d[tau + 1];
    const den = a + c - 2 * b;
    if (den !== 0) better = tau + (a - c) / (2 * den);
  }
  return { freq: sr / better, clarity: 1 - d[tau] };
}

function rms(buf, from = 0, to = buf.length) {
  let s = 0;
  for (let i = from; i < to; i++) s += buf[i] * buf[i];
  return Math.sqrt(s / Math.max(1, to - from));
}

// Turns a stream of samples into noteon / noteoff events for single notes.
// push(samples) returns the events found; each has a time in seconds measured
// from the first sample pushed.
export class NoteTracker {
  constructor(sampleRate, opts = {}) {
    this.dec = sampleRate >= 44100 ? 2 : 1;
    this.sr = sampleRate / this.dec;
    this.size = opts.size || 1024;       // analysis window (decimated samples)
    this.hop = opts.hop || 512;          // ~21 ms at 24 kHz
    this.minLevel = opts.minLevel ?? 0.004;
    this.minClarity = opts.minClarity ?? 0.8;
    this.a4 = opts.a4 || A4;
    this.minMidi = opts.minMidi ?? 36;   // C2
    this.maxMidi = opts.maxMidi ?? 96;   // C7
    this.ring = new Float32Array(this.size);  // circular
    this.w = 0;
    this.frame = new Float32Array(this.size);  // linear copy for analysis
    this.filled = 0;
    this.sinceHop = 0;
    this.decPhase = 0;
    this.decAcc = 0;
    this.samples = 0;                    // decimated samples seen
    this.floor = 0.002;
    this.prevHop = 0;
    this.recent = new Float32Array(8); // last ~170 ms of hop levels
    this.recentAt = 0;
    this.restrike = opts.restrike ?? 1.3;
    // A note must hold its pitch this steady (in semitones) over `steadyReads`
    // readings in a row (~21 ms apart). A piano's pitch is fixed once a key is
    // struck; a speaking voice glides, so it doesn't pass.
    this.steady = opts.steady ?? 0.15;
    this.steadyReads = opts.steadyReads ?? 4;
    this.hopBuf = new Float32Array(this.hop);
    this.hopFill = 0;
    this.active = null;                  // {midi, peak}
    this.pending = null;                 // {time, tries, level, recentMax, reads, heard}
    this.candidate = null;               // {midi, reads}
  }

  setOptions(o) {
    Object.assign(this, o);
  }

  push(input) {
    const events = [];
    for (let i = 0; i < input.length; i++) {
      this.decAcc += input[i];
      if (++this.decPhase < this.dec) continue;
      const x = this.decAcc / this.dec;
      this.decAcc = 0;
      this.decPhase = 0;
      this.ring[this.w] = x;
      this.w = (this.w + 1) % this.size;
      this.hopBuf[this.hopFill++] = x;
      this.samples++;
      if (this.filled < this.size) this.filled++;
      if (this.hopFill === this.hop) {
        this.hopFill = 0;
        if (this.filled === this.size) this._analyse(events);
      }
    }
    return events;
  }

  _midiOf(res) {
    if (!res || res.clarity < this.minClarity) return null;
    const m = freqToMidi(res.freq, this.a4);
    const r = Math.round(m);
    if (Math.abs(m - r) > 0.4 || r < this.minMidi || r > this.maxMidi) return null;
    return { midi: r, m, cents: Math.round((m - r) * 100) };
  }

  // Do the latest readings agree on one note, with a pitch that holds still?
  _isSteady(reads) {
    if (reads.length < this.steadyReads) return false;
    const last = reads.slice(-this.steadyReads);
    if (last.some((r) => !r || r.midi !== last[0].midi)) return false;
    const ms = last.map((r) => r.m);
    return Math.max(...ms) - Math.min(...ms) <= this.steady;
  }

  _linear() {
    const n = this.size - this.w;
    this.frame.set(this.ring.subarray(this.w), 0);
    this.frame.set(this.ring.subarray(0, this.w), n);
    return this.frame;
  }

  _analyse(events) {
    const now = this.samples / this.sr;
    const level = rms(this.hopBuf);
    const rising = level > this.prevHop * 1.6 && level > this.floor * 5 && level > this.minLevel;
    this.prevHop = level;
    let recentMax = 0;
    for (let i = 0; i < this.recent.length; i++) recentMax = Math.max(recentMax, this.recent[i]);
    this.recent[this.recentAt] = level;
    this.recentAt = (this.recentAt + 1) % this.recent.length;

    if (!this.active && !this.pending) {
      this.floor = Math.max(1e-4, this.floor * 0.97 + level * 0.03);
    }

    if (rising) {
      // A new strike. Look for its pitch once the window holds mostly new sound.
      // A second rise straight after a note began (a metronome tick on top
      // of it) belongs to the same strike, so it keeps the note's time. If no
      // pitch was heard yet, the first rise was only a tick: start afresh.
      if (this.pending && this.pending.heard && this.pending.tries < 3) {
        this.pending.level = Math.max(this.pending.level, level);
        this.pending.reads = [];
      } else {
        this.pending = { time: now - this.hop / this.sr, tries: 0, level, recentMax, reads: [] };
      }
      this.candidate = null;
      return;
    }

    if (this.pending) {
      this.pending.tries++;
      this.pending.level = Math.max(this.pending.level, level);
      const res = this._midiOf(yin(this._linear(), this.sr, { minF: 60 }));
      // The key that is already ringing only counts as played again when the
      // sound gets clearly louder than anything in the last ~170 ms.
      // A piano's sustain swells and fades as it dies away (its strings beat
      // against each other), and each swell is a little quieter than the last.
      if (res && this.active && res.midi % 12 === this.active.midi % 12 &&
          this.pending.level < this.pending.recentMax * this.restrike) {
        this.pending = null;
        return;
      }
      // Several readings in a row must agree on a steady pitch. That stops a
      // muddled window (a note changing under a tick) giving a wrong note, and
      // stops voices, whose pitch slides about, counting as notes.
      if (res) this.pending.heard = true;
      this.pending.reads.push(res);
      if (this._isSteady(this.pending.reads)) {
        if (this.active) events.push({ type: 'noteoff', midi: this.active.midi, time: this.pending.time });
        this.active = { midi: res.midi, peak: Math.max(level, this.pending.level) };
        events.push({ type: 'noteon', midi: res.midi, time: this.pending.time, cents: res.cents, level });
        this.pending = null;
      } else if (this.pending.tries >= 8) {
        this.pending = null;
      }
      return;
    }

    if (this.active) {
      this.active.peak = Math.max(this.active.peak, level);
      if (level < this.active.peak * 0.08 || level < this.floor * 2.5) {
        events.push({ type: 'noteoff', midi: this.active.midi, time: now });
        this.active = null;
        this.candidate = null;
        return;
      }
      // A different, steady pitch without a clear attack: a legato change.
      const res = this._midiOf(yin(this._linear(), this.sr, { minF: 60 }));
      if (res && res.midi !== this.active.midi && res.midi % 12 !== this.active.midi % 12) {
        if (this.candidate && this.candidate.midi === res.midi) this.candidate.reads.push(res);
        else this.candidate = { midi: res.midi, reads: [res] };
        if (this._isSteady(this.candidate.reads)) {
          const t = now - (2 * this.hop) / this.sr;
          events.push({ type: 'noteoff', midi: this.active.midi, time: t });
          events.push({ type: 'noteon', midi: res.midi, time: t, cents: res.cents, level });
          this.active = { midi: res.midi, peak: level };
          this.candidate = null;
        }
      } else {
        this.candidate = null;
      }
    }
  }
}

// Checks whether a set of expected notes is sounding, from a magnitude spectrum.
// Used for chords and two hands on the microphone, where free transcription is
// unreliable but checking for known notes is not.
export function matchExpected(mags, sr, fftSize, expected, a4 = A4) {
  const binHz = sr / fftSize;
  const peakNear = (f) => {
    const c = Math.round(f / binHz);
    let m = 0;
    for (let b = Math.max(1, c - 1); b <= Math.min(mags.length - 1, c + 1); b++) m = Math.max(m, mags[b]);
    return m;
  };
  const semi = Math.pow(2, 1 / 12);
  let total = 0;
  for (let b = 1; b < mags.length; b++) total += mags[b];
  const noise = total / mags.length;
  const strength = expected.map((midi) => {
    const f = midiToFreq(midi, a4);
    return peakNear(f) + 0.6 * peakNear(2 * f) + 0.3 * peakNear(3 * f);
  });
  // A note counts when it is well above the noise and louder than the notes a
  // semitone either side (which a neighbouring note's leakage would favour).
  const present = expected.map((midi, k) => {
    const f = midiToFreq(midi, a4);
    const here = peakNear(f);
    const side = Math.max(peakNear(f * semi), peakNear(f / semi));
    return strength[k] > noise * 8 && here > side * 1.2;
  });
  return { present, all: present.every(Boolean), strength, noise };
}
