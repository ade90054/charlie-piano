// One place where every played note arrives, whatever played it.
// Screens listen here and never talk to Web MIDI or the microphone directly,
// so a native wrapper can later feed the same events.
//
// Events: 'noteon' / 'noteoff' with detail {midi, velocity, time, source}
//   time is in performance.now() milliseconds, already latency-corrected.
// 'level' {peak} from the microphone, 'sources' when what's connected changes.

import { settings } from '../store.js';

class NoteInput extends EventTarget {
  constructor() {
    super();
    this.sources = { midi: false, mic: false, touch: true };
    this.micMutedUntil = 0;
    this.down = new Set();
  }

  on(type, fn) {
    const h = (e) => fn(e.detail);
    this.addEventListener(type, h);
    return () => this.removeEventListener(type, h);
  }

  emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  // Called by the sources. rawTime is performance.now() milliseconds.
  note(type, midi, { velocity = 80, time = performance.now(), source = 'touch' } = {}) {
    if (source === 'mic' && performance.now() < this.micMutedUntil) return;
    const latency = (settings().latency || {})[source] || 0;
    if (type === 'noteon') this.down.add(midi);
    else this.down.delete(midi);
    this.emit(type, { midi, velocity, time: time - latency, source });
  }

  // While the app makes sound itself, the microphone would hear it.
  muteMic(ms) {
    this.micMutedUntil = Math.max(this.micMutedUntil, performance.now() + ms);
  }

  setSource(name, on) {
    this.sources[name] = on;
    this.emit('sources', { ...this.sources });
  }

  // The device that plays notes most reliably decides how strict checks are.
  get primary() {
    if (this.sources.midi) return 'midi';
    if (this.sources.mic) return 'mic';
    return 'touch';
  }

  // The microphone often hears a note an octave out; let checks forgive that.
  get octaveTolerant() {
    return this.primary === 'mic';
  }
}

export const input = new NoteInput();
