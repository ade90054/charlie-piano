// Judging, kept free of the DOM so it can be tested directly.
import { accepts, pc } from '../music.js';

export function starsFor(score) {
  if (score >= 0.9) return 3;
  if (score >= 0.65) return 2;
  return 1;
}

// Points for a target that took `misses` wrong notes before it was right.
export function firstTryCredit(misses) {
  return misses === 0 ? 1 : misses === 1 ? 0.5 : 0.25;
}

// Wait mode: the music waits until the right note (or chord) is played.
// targets: [{notes:[midi]} | {pc:[..]} | {range} | {any} | {chord:[midi,..]} | {pcset:[..]}]
export class WaitJudge {
  constructor(targets, { octaveTolerant = false, chordWindow = 450 } = {}) {
    this.targets = targets;
    this.i = 0;
    this.misses = targets.map(() => 0);
    this.octaveTolerant = octaveTolerant;
    this.chordWindow = chordWindow;
    this.held = new Map(); // for chords / sets: key -> time
  }

  get done() {
    return this.i >= this.targets.length;
  }

  get current() {
    return this.targets[this.i];
  }

  // Returns 'ok' (target complete), 'part' (a correct note of a chord/set),
  // 'bad' or 'done' (nothing left to play).
  play(midi, time = performance.now()) {
    if (this.done) return 'done';
    const t = this.current;
    if (t.chord || t.pcset) {
      const keyOf = (m) => (t.pcset ? pc(m) : m);
      const want = t.pcset ? t.pcset : t.chord;
      let k = keyOf(midi);
      if (!want.includes(k) && t.chord && this.octaveTolerant) {
        const alt = t.chord.find((n) => pc(n) === pc(midi) && Math.abs(n - midi) === 12);
        if (alt != null) k = alt;
      }
      if (!want.includes(k)) {
        this.misses[this.i]++;
        this.held.clear();
        return 'bad';
      }
      this.held.set(k, time);
      // Sets (e.g. "both keys of a black-key pair") may be played one by one;
      // chords must sound together.
      const recent = [...this.held].filter(([, tm]) => t.pcset || time - tm <= this.chordWindow);
      if (want.every((w) => recent.some(([key]) => key === w))) {
        this.held.clear();
        this.i++;
        return 'ok';
      }
      return 'part';
    }
    if (accepts(t, midi, { octaveTolerant: this.octaveTolerant })) {
      this.i++;
      return 'ok';
    }
    this.misses[this.i]++;
    return 'bad';
  }

  // The microphone can confirm a chord from the spectrum instead of note events.
  confirmCurrent() {
    if (this.done) return;
    this.held.clear();
    this.i++;
  }

  score() {
    if (!this.targets.length) return 1;
    return this.misses.reduce((a, m) => a + firstTryCredit(m), 0) / this.targets.length;
  }
}

// Timing: pairs each expected onset with the nearest unused tap.
// Times in ms. Returns per-note results and an overall score in 0..1.
export function judgeTiming(expected, taps, { perfect = 90, good = 180, window = 320 } = {}) {
  const used = new Set();
  const results = expected.map((e) => {
    let best = -1;
    let bestDt = Infinity;
    taps.forEach((t, j) => {
      if (used.has(j)) return;
      const dt = t - e;
      if (Math.abs(dt) < Math.abs(bestDt) && Math.abs(dt) <= window) {
        best = j;
        bestDt = dt;
      }
    });
    if (best < 0) return { kind: 'miss', dt: null };
    used.add(best);
    const a = Math.abs(bestDt);
    return { kind: a <= perfect ? 'perfect' : a <= good ? 'good' : 'late', dt: Math.round(bestDt) };
  });
  const extras = taps.length - used.size;
  const pts = results.reduce((s, r) => s + (r.kind === 'perfect' ? 1 : r.kind === 'good' ? 0.75 : r.kind === 'late' ? 0.35 : 0), 0);
  const score = expected.length ? Math.max(0, (pts - extras * 0.25) / expected.length) : 1;
  return { results, extras, score };
}

// Onset times (in beats) of the notes in a pattern of durations, skipping rests.
export function onsets(pattern) {
  let b = 0;
  const out = [];
  for (const p of pattern) {
    const beats = typeof p === 'number' ? p : p.beats;
    const rest = typeof p === 'object' && p.rest;
    if (!rest) out.push(b);
    b += beats;
  }
  return { onsets: out, total: b };
}
