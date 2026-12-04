// Draws sheet music as SVG with the Bravura font (SMuFL glyphs).
// Kept deliberately small: one or two staves, notes from eighths to wholes,
// rests, ledger lines, sharps, chords, barlines, finger numbers and a cursor.
import { diatonic, accidental, colourOf, letter, durCode } from '../music.js';

const NS = 'http://www.w3.org/2000/svg';
const SP = 10; // staff space in SVG units
const G = {
  gClef: '', fClef: '', brace: '',
  whole: '', half: '', black: '',
  flagUp: '', flagDown: '',
  restW: '', restH: '', restQ: '', rest8: '',
  sharp: '', flat: '', dot: '',
  ts: (n) => String(n).split('').map((d) => String.fromCharCode(0xe080 + Number(d))).join(''),
};

// Bottom-line diatonic number for each clef: treble E4, bass G2.
const CLEF = {
  treble: { bottom: 30, glyph: G.gClef, glyphLine: 1, mid: 34 },
  bass: { bottom: 18, glyph: G.fClef, glyphLine: 3, mid: 22 },
};

function el(name, attrs = {}, text) {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
}

// notes: [{midi | midis | rest, beats, finger, staff: 'treble'|'bass', id}]
// opts: {clef: 'treble'|'bass'|'grand'|'rhythm', time: [4,4] | null, names, colours, minWidth}
export function renderStaff(host, notes, opts = {}) {
  const clef = opts.clef || 'treble';
  const staves = clef === 'grand' ? ['treble', 'bass'] : [clef];
  const top = 5 * SP; // room above the first staff for ledger lines and fingers
  const gap = 10 * SP; // between treble bottom line and bass top line (grand)
  const staffY = {};
  staves.forEach((s, i) => (staffY[s] = top + 4 * SP + i * (4 * SP + gap)));
  const tallest = Math.max(1, ...notes.map((n) => (n.midis ? n.midis.length : 1)));
  const height = staffY[staves[staves.length - 1]] + 6 * SP + (opts.names ? 2 * SP + (tallest - 1) * 1.7 * SP : 0);

  // Horizontal layout.
  let x = clef === 'rhythm' ? 2 * SP : clef === 'grand' ? 6 * SP : 4.5 * SP;
  const timeX = x;
  if (opts.time) x += 3.2 * SP;
  x += 1.6 * SP;
  const items = [];
  let beat = 0;
  const bar = opts.time ? opts.time[0] * (4 / opts.time[1]) : 0;
  notes.forEach((n, i) => {
    const w = SP * (2.6 + Math.min(4, n.beats) * 1.1);
    items.push({ n, i, x });
    x += w;
    beat += n.beats;
    if (bar && Math.abs(beat / bar - Math.round(beat / bar)) < 1e-6 && i < notes.length - 1) {
      items.push({ bar: true, x: x - SP * 0.8 });
      x += SP * 0.6;
    }
  });
  const width = Math.max(x + 1.5 * SP, opts.minWidth || 0);

  const svg = el('svg', { viewBox: `0 0 ${width} ${height}`, class: 'staff', role: 'img' });
  if (opts.fit) svg.classList.add('fit');
  const lines = el('g', { class: 'lines' });
  svg.appendChild(lines);

  const yOf = (staff, dia) => staffY[staff] - (dia - CLEF[staff === 'rhythm' ? 'treble' : staff].bottom) * (SP / 2);

  // Staff lines and clefs.
  staves.forEach((s) => {
    const y0 = staffY[s];
    if (s === 'rhythm') {
      const y = y0 - 2 * SP;
      lines.appendChild(el('line', { x1: SP, x2: width - SP * 0.5, y1: y, y2: y }));
      if (opts.time) {
        svg.appendChild(el('text', { x: timeX, y: y - SP, class: 'glyph' }, G.ts(opts.time[0])));
        svg.appendChild(el('text', { x: timeX, y: y + SP, class: 'glyph' }, G.ts(opts.time[1])));
      }
      return;
    }
    for (let l = 0; l < 5; l++) {
      const y = y0 - l * SP;
      lines.appendChild(el('line', { x1: SP * 0.5, x2: width - SP * 0.5, y1: y, y2: y }));
    }
    const c = CLEF[s];
    svg.appendChild(el('text', { x: clef === 'grand' ? 2.2 * SP : SP * 1.2, y: y0 - c.glyphLine * SP, class: 'glyph' }, c.glyph));
    if (opts.time) {
      svg.appendChild(el('text', { x: timeX, y: y0 - 3 * SP, class: 'glyph' }, G.ts(opts.time[0])));
      svg.appendChild(el('text', { x: timeX, y: y0 - 1 * SP, class: 'glyph' }, G.ts(opts.time[1])));
    }
  });
  if (clef === 'grand') {
    const yTop = staffY.treble - 4 * SP;
    const yBot = staffY.bass;
    lines.appendChild(el('line', { x1: SP * 0.5, x2: SP * 0.5, y1: yTop, y2: yBot }));
    const brace = el('text', { x: 0, y: yBot, class: 'glyph brace' }, G.brace);
    brace.setAttribute('transform', `translate(${SP * 0.3} ${yBot}) scale(1 ${(yBot - yTop) / (4 * SP)}) translate(0 ${-yBot})`);
    svg.appendChild(brace);
  }
  const endX = width - SP * 0.5;
  staves.forEach((s) => {
    if (s === 'rhythm') return;
    lines.appendChild(el('line', { x1: endX, x2: endX, y1: staffY[s] - 4 * SP, y2: staffY[s], class: 'thick' }));
  });

  const noteEls = [];
  for (const it of items) {
    if (it.bar) {
      const yTop = staffY[staves[0]] - (clef === 'rhythm' ? 3 * SP : 4 * SP);
      const yBot = staffY[staves[staves.length - 1]] - (clef === 'rhythm' ? SP : 0);
      lines.appendChild(el('line', { x1: it.x, x2: it.x, y1: yTop, y2: yBot }));
      continue;
    }
    const { n, i } = it;
    const g = el('g', { class: 'note', 'data-i': i });
    svg.appendChild(g);
    noteEls[i] = g;
    const code = durCode(n.beats);
    const dotted = code.endsWith('d');
    const kind = code[0];
    const staff = clef === 'grand' ? n.staff || (Math.min(...(n.midis || [n.midi ?? 60])) < 60 ? 'bass' : 'treble') : clef;

    if (n.rest || (n.midi == null && !n.midis)) {
      const mid = staff === 'rhythm' ? staffY[staves[0]] - 2 * SP : staffY[staff] - 2 * SP;
      const glyph = { w: G.restW, h: G.restH, q: G.restQ, 8: G.rest8 }[kind];
      const y = kind === 'w' ? mid - SP : mid;
      g.appendChild(el('text', { x: it.x, y, class: 'glyph' }, glyph));
      if (dotted) g.appendChild(el('text', { x: it.x + SP * 1.6, y: mid - SP / 2, class: 'glyph' }, G.dot));
      continue;
    }

    const midis = n.midis || [n.midi];
    const head = kind === 'w' ? G.whole : kind === 'h' ? G.half : G.black;
    const headW = kind === 'w' ? SP * 1.7 : SP * 1.18;
    const dias = midis.map((m) => (staff === 'rhythm' ? null : diatonic(m)));
    const ys = midis.map((m, k) => (staff === 'rhythm' ? staffY[staves[0]] - 2 * SP : yOf(staff, dias[k])));
    const c = CLEF[staff];

    // Ledger lines.
    if (staff !== 'rhythm') {
      const lo = Math.min(...dias), hi = Math.max(...dias);
      for (let d = c.bottom - 2; d >= lo; d -= 2) {
        const y = yOf(staff, d);
        g.appendChild(el('line', { x1: it.x - SP * 0.5, x2: it.x + headW + SP * 0.5, y1: y, y2: y, class: 'ledger' }));
      }
      for (let d = c.bottom + 10; d <= hi; d += 2) {
        const y = yOf(staff, d);
        g.appendChild(el('line', { x1: it.x - SP * 0.5, x2: it.x + headW + SP * 0.5, y1: y, y2: y, class: 'ledger' }));
      }
    }

    midis.forEach((m, k) => {
      const fill = opts.colours && staff !== 'rhythm' ? colourOf(m) : null;
      const h = el('text', { x: it.x, y: ys[k], class: 'glyph head' }, head);
      if (fill) h.style.fill = fill;
      g.appendChild(h);
      if (accidental(m) && staff !== 'rhythm') {
        g.appendChild(el('text', { x: it.x - SP * 1.3, y: ys[k], class: 'glyph' }, G.sharp));
      }
      if (dotted) {
        const onLine = staff !== 'rhythm' && (dias[k] - c.bottom) % 2 === 0;
        g.appendChild(el('text', { x: it.x + headW + SP * 0.4, y: ys[k] - (onLine ? SP / 2 : 0), class: 'glyph' }, G.dot));
      }
    });

    // Stem and flag.
    if (kind !== 'w') {
      const avg = staff === 'rhythm' ? -1 : dias.reduce((a, b) => a + b, 0) / dias.length;
      const up = staff === 'rhythm' || avg < c.mid;
      const yHi = Math.min(...ys), yLo = Math.max(...ys);
      const sx = up ? it.x + headW - 0.6 : it.x + 0.6;
      const y1 = up ? yLo - SP * 0.2 : yHi + SP * 0.2;
      const y2 = up ? yHi - SP * 3.5 : yLo + SP * 3.5;
      g.appendChild(el('line', { x1: sx, x2: sx, y1, y2, class: 'stem' }));
      if (kind === '8') g.appendChild(el('text', { x: sx - 0.6, y: y2, class: 'glyph' }, up ? G.flagUp : G.flagDown));
    }

    if (n.finger) {
      const fy = staff === 'bass' ? staffY.bass + 3.2 * SP : staffY[staff === 'rhythm' ? staves[0] : staff] - 5.2 * SP;
      const fyy = Math.min(fy, Math.min(...ys) - 4.2 * SP);
      g.appendChild(el('text', { x: it.x + headW / 2, y: staff === 'bass' ? Math.max(fy, Math.max(...ys) + 4.5 * SP) : fyy, class: 'finger' }, n.finger));
    }
    if (opts.names && staff !== 'rhythm') {
      const ny = staffY[staves[staves.length - 1]] + 4.6 * SP;
      midis.forEach((m, k) => {
        // One name per chord note, stacked lowest at the bottom.
        const t = el('text', { x: it.x + headW / 2, y: ny + (midis.length - 1 - k) * 1.7 * SP, class: 'name' }, letter(m));
        t.style.fill = colourOf(m);
        g.appendChild(t);
      });
    }
    g.dataset.x = it.x;
  }

  // The cursor: a yellow bar, plus a faint line through its middle that marks
  // exactly "now" in timed play (it lines up with the middle of a note head).
  const cursor = el('g', { class: 'cursor' });
  cursor.appendChild(el('rect', { x: -SP * 0.6, y: SP, width: SP * 2.4, height: height - 2 * SP, rx: SP * 0.8 }));
  cursor.appendChild(el('line', { class: 'now', x1: SP * 0.6, x2: SP * 0.6, y1: SP * 1.4, y2: height - SP * 1.4 }));
  svg.insertBefore(cursor, lines);
  cursor.style.display = 'none';
  const moveCursor = (nx) => (cursor.style.transform = `translateX(${nx}px)`);

  host.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.className = 'staff-wrap';
  wrap.appendChild(svg);
  host.appendChild(wrap);

  return {
    svg,
    width,
    set(i, state) {
      const g = noteEls[i];
      if (!g) return;
      g.classList.remove('ok', 'bad', 'good');
      if (state) {
        void g.getBBox; // keep animation restartable
        g.classList.add(state);
      }
    },
    cursor(i) {
      const g = noteEls[i];
      if (!g) {
        cursor.style.display = 'none';
        return;
      }
      cursor.style.display = '';
      cursor.classList.remove('live');
      const nx = Number(g.dataset.x);
      moveCursor(nx);
      const px = (nx / width) * svg.clientWidth;
      if (wrap.scrollWidth > wrap.clientWidth) {
        const view = px - wrap.scrollLeft;
        if (view > wrap.clientWidth * 0.6 || view < 0) {
          const left = px < wrap.clientWidth * 0.6 ? 0 : px - wrap.clientWidth * 0.3;
          wrap.scrollTo({ left, behavior: 'smooth' });
        }
      }
    },
    // Cursor at an arbitrary x between notes, for timed play. It's moved
    // every frame, so it doesn't glide (that would make it lag the beat), and
    // it shows the "now" line.
    cursorX(nx) {
      cursor.style.display = '';
      cursor.classList.add('live');
      moveCursor(nx);
    },
    xOf(i) {
      return Number(noteEls[i]?.dataset.x);
    },
  };
}
