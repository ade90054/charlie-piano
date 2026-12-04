// Runs the steps of a lesson. Each step type is a function that takes the step
// from curriculum.json and the lesson context, and resolves when it's done:
// with {score} for exercises, or null for steps that only show something.
import { input } from '../input/input.js';
import { parseNote, name } from '../music.js';
import { renderStaff } from '../ui/staff.js';
import { handDiagram } from '../ui/mascot.js';
import { pop, praise } from '../ui/fx.js';
import { playSequence, click, chime, audioContext, speakerDelayMs } from '../audio/synth.js';
import { WaitJudge, judgeTiming, onsets } from './judge.js';
import { settings } from '../store.js';
import { micHears, micRunning } from '../input/mic.js';

// "E4:1:3 D4:1:2 C4+E4+G4:2 r:1" -> [{midi|midis|rest, beats, finger}]
export function parseSeq(seq) {
  if (Array.isArray(seq)) return seq;
  return seq
    .trim()
    .split(/\s+/)
    .map((tok) => {
      const [n, beats = '1', finger] = tok.split(':');
      const b = Number(beats);
      if (n === 'r') return { rest: true, beats: b };
      if (n.includes('+')) return { midis: n.split('+').map(parseNote), beats: b, finger };
      return { midi: parseNote(n), beats: b, finger };
    });
}

const sleep = (ms, signal) =>
  new Promise((res, rej) => {
    const t = setTimeout(res, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      rej(new DOMException('aborted', 'AbortError'));
    });
  });

function wantOf(n) {
  if (n.midis) return { chord: n.midis };
  return { notes: [n.midi] };
}

// Waits for played notes and feeds them to a WaitJudge, showing feedback.
// onResult(result, midi, judgeIndexBefore) is called for each note.
function waitLoop(ctx, judge, onResult) {
  return new Promise((resolve, reject) => {
    let chordTimer = null;
    const off = input.on('noteon', ({ midi, time, source }) => {
      if (judge.done) return;
      const i = judge.i;
      const r = judge.play(midi, time);
      onResult(r, midi, i, source);
      if (judge.done) finish();
    });
    // On the microphone, chords are confirmed from the spectrum.
    if (micRunning()) {
      chordTimer = setInterval(() => {
        const t = judge.current;
        if (!t || !t.chord) return;
        const heard = micHears(t.chord);
        if (heard && heard.all) {
          const i = judge.i;
          judge.confirmCurrent();
          onResult('ok', t.chord[0], i, 'mic');
          if (judge.done) finish();
        }
      }, 80);
    }
    function finish() {
      off();
      clearInterval(chordTimer);
      resolve(judge.score());
    }
    ctx.signal.addEventListener('abort', () => {
      off();
      clearInterval(chordTimer);
      reject(new DOMException('aborted', 'AbortError'));
    });
  });
}

function showVisual(step, ctx) {
  ctx.stage.innerHTML = '';
  if (step.hand) {
    ctx.stage.innerHTML = `<div class="hands">${step.hand === 'both' ? handDiagram('left') + handDiagram('right') : handDiagram(step.hand)}</div>`;
  } else if (step.staff != null) {
    const notes = step.staff ? parseSeq(step.staff) : [];
    renderStaff(ctx.stage, notes, {
      clef: step.clef || 'treble',
      time: step.time || null,
      names: step.names ?? settings().labels,
      colours: settings().colours,
      minWidth: 200,
    });
  } else if (step.big) {
    ctx.stage.innerHTML = `<div class="big-text">${step.big}</div>`;
  }
}

function applyKeyboard(step, ctx) {
  if (step.range) ctx.kb.setRange(...step.range.map((n) => (typeof n === 'string' ? parseNote(n) : n)));
  ctx.kb.setLabels(step.labels ?? settings().labels);
  ctx.kb.clear();
  const toMidis = (a) => (a || []).map((n) => (typeof n === 'string' ? parseNote(n) : n));
  if (step.mark) ctx.kb.mark(toMidis(step.mark));
  if (step.hint) ctx.kb.hint(toMidis(step.hint), step.fingers || {});
}

// --- step types ---------------------------------------------------------------

async function talk(step, ctx) {
  applyKeyboard(step, ctx);
  showVisual(step, ctx);
  ctx.mascot.say(step.text, step.mood || 'happy');
  await ctx.actions([{ id: 'next', label: step.button || 'Next' }]);
  return null;
}

async function demo(step, ctx) {
  applyKeyboard(step, ctx);
  showVisual(step, ctx);
  ctx.mascot.say(step.text, 'happy');
  const notes = parseSeq(step.notes);
  let staff = null;
  if (step.staff === true) {
    staff = renderStaff(ctx.stage, notes, { clef: step.clef || 'treble', names: settings().labels, colours: settings().colours, time: step.time });
  }
  const play = async () => {
    ctx.busy(true);
    const p = playSequence(notes, {
      bpm: step.bpm || 100,
      onNote: (i) => {
        const n = notes[i];
        (n.midis || (n.midi != null ? [n.midi] : [])).forEach((m) => ctx.kb.demo(m, 60000 / (step.bpm || 100) * n.beats * 0.9));
        staff?.cursor(i);
      },
    });
    ctx.signal.addEventListener('abort', () => p.cancel());
    await p;
    staff?.cursor(-1);
    ctx.busy(false);
  };
  await play();
  for (;;) {
    const a = await ctx.actions([
      { id: 'again', label: '🔁 Hear it again', kind: 'ghost' },
      { id: 'next', label: 'Next' },
    ]);
    if (a === 'next') return null;
    await play();
  }
}

async function findKey(step, ctx) {
  applyKeyboard(step, ctx);
  showVisual(step, ctx);
  let total = 0;
  for (const round of step.rounds) {
    const want = { ...round.want };
    if (want.notes) want.notes = want.notes.map((n) => (typeof n === 'string' ? parseNote(n) : n));
    const hintMidis = (round.hint || []).map((n) => (typeof n === 'string' ? parseNote(n) : n));
    ctx.kb.clear();
    if (round.mark) ctx.kb.mark(round.mark.map((n) => (typeof n === 'string' ? parseNote(n) : n)));
    if (round.showHint) ctx.kb.hint(hintMidis, round.fingers ? Object.fromEntries(hintMidis.map((m, i) => [m, round.fingers[i]])) : {});
    if (round.big) ctx.stage.innerHTML = `<div class="big-text">${round.big}</div>`;
    ctx.mascot.say(round.prompt, 'happy');
    ctx.actions([]);
    const judge = new WaitJudge([want], { octaveTolerant: input.octaveTolerant });
    const score = await waitLoop(ctx, judge, (r, midi) => {
      if (r === 'ok') {
        ctx.kb.flash(midi, 'ok');
        ctx.record(midi, true, 'find-key');
        chime(true);
        pop(ctx.fx, praise(), 'ok');
        ctx.mascot.cheer();
      } else if (r === 'part') {
        ctx.kb.flash(midi, 'ok');
      } else if (r === 'bad') {
        ctx.kb.flash(midi, 'bad');
        ctx.record(midi, false, 'find-key');
        ctx.mascot.mood('oops', 900);
        const miss = judge.misses[0];
        if (miss === 2 && hintMidis.length) {
          ctx.mascot.say(round.helpText || `${round.prompt}<br><small>Look for the glowing key!</small>`, 'think');
          ctx.kb.hint(hintMidis);
        } else {
          pop(ctx.fx, 'Try again', 'bad');
        }
      }
    });
    total += score;
    await sleep(650, ctx.signal);
  }
  return { score: total / step.rounds.length };
}

async function readNote(step, ctx) {
  applyKeyboard(step, ctx);
  const notes = parseSeq(step.notes);
  ctx.mascot.say(step.text || 'Play the note you see!', 'happy');
  ctx.actions([]);
  let total = 0;
  for (const n of notes) {
    const staff = renderStaff(ctx.stage, [{ ...n, beats: 4 }], {
      clef: step.clef || 'treble',
      names: step.names ?? false,
      colours: settings().colours && step.colours !== false,
      minWidth: 160,
    });
    staff.svg.classList.add('flashcard');
    ctx.kb.clear();
    const judge = new WaitJudge([wantOf(n)], { octaveTolerant: input.octaveTolerant });
    const score = await waitLoop(ctx, judge, (r, midi) => {
      if (r === 'ok') {
        staff.set(0, 'ok');
        ctx.kb.flash(midi, 'ok');
        ctx.record(n.midi, true, 'read-note');
        chime(true);
        pop(ctx.fx, name(n.midi) + '!', 'ok');
      } else if (r === 'bad') {
        staff.set(0, 'bad');
        ctx.kb.flash(midi, 'bad');
        ctx.record(n.midi, false, 'read-note');
        ctx.mascot.mood('oops', 900);
        if (judge.misses[0] >= 2) {
          ctx.mascot.say(`This one is <b>${name(n.midi)}</b>. Find the glowing key!`, 'think');
          ctx.kb.hint([n.midi]);
        } else pop(ctx.fx, 'Try again', 'bad');
      }
    });
    total += score;
    await sleep(600, ctx.signal);
    ctx.mascot.say(step.text || 'Play the note you see!', 'happy');
  }
  return { score: total / notes.length };
}

// Play a phrase from the staff (or following the lights), waiting for each note.
async function melody(step, ctx) {
  applyKeyboard(step, ctx);
  const notes = parseSeq(step.notes);
  const showStaff = step.staff !== false;
  const staff = showStaff
    ? renderStaff(ctx.stage, notes, {
        clef: step.clef || 'treble',
        time: step.time || [4, 4],
        names: step.names ?? settings().labels,
        colours: settings().colours,
      })
    : null;
  if (!showStaff) ctx.stage.innerHTML = step.big ? `<div class="big-text">${step.big}</div>` : '';
  const playable = notes.map((n, i) => ({ n, i })).filter(({ n }) => !n.rest);
  const fingerMap = (n) => (n.finger ? Object.fromEntries((n.midis || [n.midi]).map((m) => [m, n.finger])) : {});

  const listen = async () => {
    ctx.busy(true);
    ctx.mascot.say(step.listenText || 'Listen first…', 'happy');
    const p = playSequence(notes, {
      bpm: step.bpm || 90,
      onNote: (i) => {
        const n = notes[i];
        (n.midis || (n.midi != null ? [n.midi] : [])).forEach((m) => ctx.kb.demo(m, 300));
        staff?.cursor(i);
      },
    });
    ctx.signal.addEventListener('abort', () => p.cancel());
    await p;
    ctx.busy(false);
  };
  if (step.listen !== false) {
    await listen();
    const a = await ctx.actions([
      { id: 'again', label: '🔁 Listen again', kind: 'ghost' },
      { id: 'go', label: "I'm ready!" },
    ]);
    if (a === 'again') await listen();
  }

  const show = (k) => {
    const cur = playable[k];
    ctx.kb.clear();
    if (!cur) {
      staff?.cursor(-1);
      return;
    }
    staff?.cursor(cur.i);
    if (step.hint !== false) ctx.kb.hint(cur.n.midis || [cur.n.midi], step.fingers === false ? {} : fingerMap(cur.n));
  };
  ctx.mascot.say(step.text || 'Your turn! Play each note.', 'happy');
  ctx.actions([]);
  const judge = new WaitJudge(playable.map(({ n }) => wantOf(n)), { octaveTolerant: input.octaveTolerant });
  show(0);
  let combo = 0;
  const score = await waitLoop(ctx, judge, (r, midi, k) => {
    const { n, i } = playable[k];
    if (r === 'ok') {
      staff?.set(i, judge.misses[k] ? 'good' : 'ok');
      ctx.kb.flash(midi, 'ok');
      ctx.record(n.midi ?? n.midis[0], true, step.skill || 'melody');
      combo = judge.misses[k] ? 0 : combo + 1;
      if (combo && combo % 5 === 0) pop(ctx.fx, `${combo} in a row!`, 'ok');
      show(k + 1);
    } else if (r === 'part') {
      ctx.kb.flash(midi, 'ok');
    } else if (r === 'bad') {
      combo = 0;
      staff?.set(i, 'bad');
      ctx.kb.flash(midi, 'bad');
      ctx.record(n.midi ?? n.midis[0], false, step.skill || 'melody');
      ctx.mascot.mood('oops', 700);
      if (step.hint === false && judge.misses[k] >= 2) ctx.kb.hint(n.midis || [n.midi]);
    }
  });
  chime(true);
  ctx.mascot.cheer();
  ctx.mascot.say(score >= 0.9 ? 'Amazing playing!' : score >= 0.6 ? 'Well done!' : 'You did it! It gets easier every time.', 'wow');
  await sleep(1100, ctx.signal);
  return { score };
}

// Tap (or play any key) in time with the beat.
async function rhythm(step, ctx) {
  applyKeyboard(step, ctx);
  const pattern = step.pattern.map((p) => (typeof p === 'number' ? { beats: p } : p));
  const notes = pattern.map((p) => (p.rest ? { rest: true, beats: p.beats } : { midi: 71, beats: p.beats }));
  const bpm = step.bpm || 80;
  const beatMs = 60000 / bpm;
  const countIn = step.countIn || 4;
  const { onsets: ons, total } = onsets(pattern);
  let best = 0;

  ctx.stage.innerHTML = '';
  const holder = document.createElement('div');
  ctx.stage.appendChild(holder);
  const staff = renderStaff(holder, notes, { clef: 'rhythm', time: step.time || [4, 4], fit: true });
  const pad = document.createElement('button');
  pad.className = 'drum';
  pad.innerHTML = '<span>TAP</span>';
  ctx.stage.appendChild(pad);

  // x positions of note onsets, for moving the cursor smoothly in time.
  const noteIdx = pattern.map((p, i) => i);
  const xs = noteIdx.map((i) => staff.xOf(i));
  const beatX = (b) => {
    let acc = 0;
    for (let i = 0; i < pattern.length; i++) {
      if (b < acc + pattern[i].beats) {
        const nextX = i + 1 < xs.length ? xs[i + 1] : staff.width - 20;
        return xs[i] + ((b - acc) / pattern[i].beats) * (nextX - xs[i]);
      }
      acc += pattern[i].beats;
    }
    return staff.width - 20;
  };

  async function attempt() {
    ctx.busy(true);
    ctx.actions([]);
    [...Array(pattern.length).keys()].forEach((i) => staff.set(i, null));
    ctx.mascot.say(step.text || 'Listen to the clicks, then tap on each note!', 'happy');
    const ac = audioContext();
    const audioStart = ac.currentTime + 0.4;
    const perfStart = performance.now() + 400 + speakerDelayMs();
    const micMode = input.primary === 'mic';
    const clicksThrough = micMode ? countIn : countIn + Math.ceil(total);
    for (let k = 0; k < clicksThrough; k++) click(audioStart + (k * beatMs) / 1000, k % 4 === 0);
    if (micMode) input.muteMic(400 + speakerDelayMs() + countIn * beatMs - 120);
    const firstBeat = perfStart + countIn * beatMs;
    const expected = ons.map((b) => firstBeat + b * beatMs);
    const taps = [];
    const tap = (t) => {
      taps.push(t);
      pad.classList.remove('hit');
      void pad.offsetWidth;
      pad.classList.add('hit');
    };
    const onPad = (e) => {
      e.preventDefault();
      tap(e.timeStamp - (settings().latency.touch || 0));
    };
    pad.addEventListener('pointerdown', onPad);
    const off = input.on('noteon', ({ time }) => tap(time));
    const endAt = firstBeat + total * beatMs + 500;
    let raf;
    await new Promise((resolve, reject) => {
      const frame = () => {
        const now = performance.now();
        const b = (now - firstBeat) / beatMs;
        if (b < 0) {
          const n = Math.floor((now - perfStart) / beatMs) + 1;
          pad.classList.add('counting');
          pad.firstChild.textContent = n >= 1 ? n : '…';
          staff.cursorX(beatX(0));
        } else {
          pad.classList.remove('counting');
          pad.firstChild.textContent = 'TAP';
          staff.cursorX(beatX(Math.min(b, total)));
        }
        if (now >= endAt) return resolve();
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
      ctx.signal.addEventListener('abort', () => {
        cancelAnimationFrame(raf);
        reject(new DOMException('aborted', 'AbortError'));
      });
    }).finally(() => {
      pad.removeEventListener('pointerdown', onPad);
      off();
    });
    const res = judgeTiming(expected, taps.filter((t) => t > firstBeat - 400));
    let k = 0;
    pattern.forEach((p, i) => {
      if (p.rest) return;
      const r = res.results[k++];
      staff.set(i, r.kind === 'perfect' ? 'ok' : r.kind === 'good' ? 'good' : 'bad');
      ctx.record(-1, r.kind === 'perfect' || r.kind === 'good', 'rhythm');
    });
    ctx.busy(false);
    return res.score;
  }

  for (let tries = 0; ; tries++) {
    const s = await attempt();
    best = Math.max(best, s);
    if (s >= 0.8) {
      chime(true);
      ctx.mascot.cheer();
      ctx.mascot.say(s >= 0.95 ? 'Perfect timing! 🥁' : 'Great rhythm!', 'wow');
    } else if (s >= 0.5) {
      ctx.mascot.say('Nearly! Try to tap right on the beat.', 'think');
    } else {
      ctx.mascot.say('Listen to the clicks and tap along with them. Want another go?', 'think');
    }
    const a = await ctx.actions([
      { id: 'again', label: '🔁 Try again', kind: s >= 0.8 ? 'ghost' : 'primary' },
      { id: 'next', label: 'Next', kind: s >= 0.8 ? 'primary' : 'ghost' },
    ]);
    if (a === 'next') return { score: best };
  }
}

export const STEPS = {
  talk,
  demo,
  'find-key': findKey,
  'read-note': readNote,
  melody,
  rhythm,
};

export async function runStep(step, ctx) {
  const fn = STEPS[step.type];
  if (!fn) throw new Error('Unknown step type ' + step.type);
  return fn(step, ctx);
}
