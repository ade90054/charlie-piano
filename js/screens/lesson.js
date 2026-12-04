// Plays one lesson: its steps in order, then stars and XP.
import { loadCurriculum, findLesson, lessonState, unitDone } from '../content.js';
import { createKeyboard } from '../ui/keyboard.js';
import { createMascot } from '../ui/mascot.js';
import { runStep } from '../engine/exercise.js';
import { starsFor } from '../engine/judge.js';
import * as store from '../store.js';
import { confetti, countUp } from '../ui/fx.js';
import { fanfare } from '../audio/synth.js';
import { go, onLeave } from '../app.js';
import { BADGES } from './me.js';

export async function lessonScreen(root, id) {
  await loadCurriculum();
  const lesson = findLesson(id);
  if (!lesson || lessonState(id) === 'locked') return go('#path');

  root.innerHTML = `
    <section class="lesson" style="--unit:${lesson.unit.colour}">
      <header class="lesson-top">
        <button class="close" aria-label="Leave lesson">✕</button>
        <div class="progress"><div class="bar"></div></div>
      </header>
      <div class="lesson-main">
        <div class="mascot-spot"></div>
        <div class="stage"></div>
        <div class="fx"></div>
      </div>
      <div class="actions"></div>
      <div class="kb-spot"></div>
    </section>`;
  const $ = (s) => root.querySelector(s);
  const mascot = createMascot($('.mascot-spot'));
  const kb = createKeyboard($('.kb-spot'), { from: 48, to: 72 });
  const abort = new AbortController();
  const bar = $('.bar');
  const actionsEl = $('.actions');

  // Practice time counts while the lesson is open and on screen.
  let last = performance.now();
  let seconds = 0;
  const tick = setInterval(() => {
    const now = performance.now();
    if (document.visibilityState === 'visible') seconds += (now - last) / 1000;
    last = now;
  }, 1000);
  const savePractice = () => {
    clearInterval(tick);
    if (seconds >= 1) store.addPractice(Math.round(seconds));
    seconds = 0;
  };

  let pendingResolve = null;
  const ctx = {
    stage: $('.stage'),
    fx: $('.fx'),
    mascot,
    kb,
    signal: abort.signal,
    actions(buttons) {
      actionsEl.innerHTML = '';
      return new Promise((resolve) => {
        pendingResolve = resolve;
        for (const b of buttons) {
          const btn = document.createElement('button');
          btn.className = 'btn ' + (b.kind || 'primary');
          btn.innerHTML = b.label;
          btn.onclick = () => {
            actionsEl.innerHTML = '';
            resolve(b.id);
          };
          actionsEl.appendChild(btn);
        }
      });
    },
    busy(on) {
      actionsEl.classList.toggle('busy', on);
    },
    record(midi, ok, skill) {
      if (midi >= 0) store.recordNote(midi, ok, skill);
      else if (skill) {
        const k = (store.get().skills[skill] ||= { hit: 0, miss: 0 });
        ok ? k.hit++ : k.miss++;
      }
    },
  };

  const leave = () => {
    abort.abort();
    savePractice();
    kb.destroy();
  };

  onLeave(leave, root);

  $('.close').onclick = () => {
    if (confirm('Leave this lesson? You can start it again any time.')) {
      leave();
      go('#path');
    }
  };

  const scores = [];
  try {
    for (let i = 0; i < lesson.steps.length; i++) {
      bar.style.width = `${(i / lesson.steps.length) * 100}%`;
      const r = await runStep(lesson.steps[i], ctx);
      if (r && typeof r.score === 'number') scores.push(r.score);
    }
  } catch (e) {
    if (e.name === 'AbortError') return;
    throw e;
  }
  bar.style.width = '100%';
  leave();

  const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 1;
  const stars = starsFor(avg);
  const before = store.get().lessons[id]?.stars || 0;
  const first = store.finishLesson(id, stars);
  const xp = Math.round((10 + scores.length * 5 + stars * 5) * (first ? 1 : 0.5));
  store.addXp(xp);
  const badges = [];
  if (store.award('first-lesson')) badges.push('first-lesson');
  if (stars === 3 && store.award('three-stars')) badges.push('three-stars');
  if (lesson.song && store.award('first-song')) badges.push('first-song');
  if (unitDone(lesson.unit) && store.award('unit-' + lesson.unit.id)) badges.push('unit-' + lesson.unit.id);
  const streak = store.currentStreak();
  if (streak >= 3 && store.award('streak-3')) badges.push('streak-3');
  if (streak >= 7 && store.award('streak-7')) badges.push('streak-7');
  if (first) sessionStorage.setItem('charlie.justDone', id);

  showResults(root, { lesson, stars, before, xp, badges });
}

function showResults(root, { lesson, stars, xp, badges }) {
  root.innerHTML = `
    <section class="results" style="--unit:${lesson.unit.colour}">
      <div class="mascot-spot"></div>
      <h1>${stars === 3 ? 'Superstar!' : stars === 2 ? 'Great job!' : 'Well done!'}</h1>
      <p class="sub">${lesson.title}</p>
      <div class="stars">${[1, 2, 3].map((n) => `<span class="star ${n <= stars ? 'on' : ''}" style="--d:${n * 0.25}s">★</span>`).join('')}</div>
      <div class="xp">+<span class="num">0</span> XP</div>
      ${badges
        .map((b) => BADGES[b])
        .filter(Boolean)
        .map((b) => `<div class="new-badge"><span class="badge-icon">${b.icon}</span><div><b>New badge!</b><br>${b.name}</div></div>`)
        .join('')}
      <div class="actions">
        <button class="btn ghost again">🔁 Play again</button>
        <button class="btn primary next">Continue</button>
      </div>
    </section>`;
  const m = createMascot(root.querySelector('.mascot-spot'), { size: 'lg' });
  m.cheer();
  fanfare();
  confetti(stars * 60);
  countUp(root.querySelector('.num'), xp);
  root.querySelector('.next').onclick = () => go('#path');
  root.querySelector('.again').onclick = () => go('#lesson/' + lesson.id);
}
