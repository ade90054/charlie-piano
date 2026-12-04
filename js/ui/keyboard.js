// The on-screen keyboard. It shows what's being played (from any source),
// glows to show which key to press, carries finger numbers, and can be tapped.
import { isBlack, letter, colourOf } from '../music.js';
import { input } from '../input/input.js';
import { playNote, unlockAudio } from '../audio/synth.js';
import { settings } from '../store.js';

export function createKeyboard(host, { from = 48, to = 72 } = {}) {
  const el = document.createElement('div');
  el.className = 'kb';
  host.appendChild(el);
  const keys = new Map();
  let labels = settings().labels;

  function build() {
    el.innerHTML = '';
    keys.clear();
    const whites = [];
    for (let m = from; m <= to; m++) if (!isBlack(m)) whites.push(m);
    const w = 100 / whites.length;
    let wi = 0;
    for (let m = from; m <= to; m++) {
      const k = document.createElement('button');
      k.className = 'key ' + (isBlack(m) ? 'black' : 'white');
      k.dataset.midi = m;
      k.setAttribute('aria-label', letter(m) + (isBlack(m) ? ' sharp' : ''));
      if (isBlack(m)) {
        k.style.left = `calc(${wi * w}% - ${w * 0.3}%)`;
        k.style.width = `${w * 0.6}%`;
      } else {
        k.style.left = `${wi * w}%`;
        k.style.width = `${w}%`;
        const lab = document.createElement('span');
        lab.className = 'lab';
        lab.textContent = letter(m);
        lab.style.color = colourOf(m);
        if (m === 60) lab.classList.add('middle');
        k.appendChild(lab);
        wi++;
      }
      const fin = document.createElement('span');
      fin.className = 'fin';
      k.appendChild(fin);
      k.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        k.setPointerCapture(e.pointerId);
        unlockAudio();
        playNote(m, { dur: 0.5 });
        input.note('noteon', m, { time: e.timeStamp, source: 'touch' });
      });
      const up = (e) => input.note('noteoff', m, { time: e.timeStamp, source: 'touch' });
      k.addEventListener('pointerup', up);
      k.addEventListener('pointercancel', up);
      keys.set(m, k);
      el.appendChild(k);
    }
    el.classList.toggle('nolabels', !labels);
  }
  build();

  const offOn = input.on('noteon', ({ midi }) => keys.get(midi)?.classList.add('down'));
  const offOff = input.on('noteoff', ({ midi }) => keys.get(midi)?.classList.remove('down'));

  const api = {
    el,
    get range() {
      return [from, to];
    },
    setRange(a, b) {
      if (a === from && b === to) return;
      from = a;
      to = b;
      build();
    },
    setLabels(on) {
      labels = on;
      el.classList.toggle('nolabels', !on);
    },
    // Glow on keys to press. fingers: optional {midi: finger}
    hint(midis = [], fingers = {}) {
      keys.forEach((k, m) => {
        k.classList.toggle('hint', midis.includes(m));
        k.querySelector('.fin').textContent = fingers[m] || '';
      });
    },
    clear() {
      api.hint([]);
      keys.forEach((k) => k.classList.remove('ok', 'bad', 'demo', 'family'));
    },
    // Soft highlight without the "press me" pulse (e.g. black-key families).
    mark(midis = [], cls = 'family') {
      keys.forEach((k, m) => k.classList.toggle(cls, midis.includes(m)));
    },
    flash(midi, kind) {
      const k = keys.get(midi);
      if (!k) return;
      k.classList.remove('ok', 'bad');
      void k.offsetWidth;
      k.classList.add(kind);
      setTimeout(() => k.classList.remove(kind), 650);
    },
    demo(midi, ms = 400) {
      const k = keys.get(midi);
      if (!k) return;
      k.classList.add('demo');
      setTimeout(() => k.classList.remove('demo'), ms);
    },
    destroy() {
      offOn();
      offOff();
      el.remove();
    },
  };
  return api;
}
