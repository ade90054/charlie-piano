// AudioWorklet: runs the note tracker on the microphone signal and posts events.
import { NoteTracker } from './pitch.js';

class CharlieMic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.tracker = new NoteTracker(sampleRate);
    this.start = currentTime;
    this.levelEvery = Math.round(sampleRate / 128 / 15); // ~15 level updates a second
    this.blocks = 0;
    this.peak = 0;
    this.port.onmessage = (e) => {
      if (e.data && e.data.options) this.tracker.setOptions(e.data.options);
    };
  }

  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) this.peak = Math.max(this.peak, Math.abs(ch[i]));
    const events = this.tracker.push(ch);
    for (const ev of events) {
      ev.time += this.start; // to AudioContext time
      this.port.postMessage(ev);
    }
    if (++this.blocks >= this.levelEvery) {
      this.port.postMessage({ type: 'level', peak: this.peak, floor: this.tracker.floor });
      this.blocks = 0;
      this.peak = 0;
    }
    return true;
  }
}

registerProcessor('charlie-mic', CharlieMic);
