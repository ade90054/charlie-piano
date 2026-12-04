// App shell: start screen, hash routing and the bottom navigation.
import { get, settings } from './store.js';
import { unlockAudio, tapSound } from './audio/synth.js';
import { startMidi } from './input/midi.js';
import { startMic } from './input/mic.js';
import { input } from './input/input.js';
import { createMascot } from './ui/mascot.js';
import { startTheme } from './theme.js';

startTheme();

// A cheerful "bip-bip" for every button, tab and switch in the app. Not for
// the on-screen piano keys or the rhythm drum: those are instruments and play
// their own sounds (and the drum has to stay silent so timing isn't muddied).
// A tap on a switch's label clicks its checkbox, so only the checkbox counts.
document.addEventListener(
  'click',
  (e) => {
    const el = e.target.closest('button, a[href], input[type="checkbox"]');
    if (!el || el.disabled || el.closest('.kb, .drum')) return;
    tapSound();
  },
  true
);

const root = document.getElementById('app');
const nav = document.getElementById('nav');
let cleanup = null;
let started = false;
// Each screen draws into its own fresh container. Screens load their code
// and content first, so after a quick tap on another tab an older screen can
// finish loading late: it then draws into a container that's no longer on the
// page, so it can't cover the screen that was asked for.
let view = null;

function newView() {
  view = document.createElement('div');
  view.className = 'view';
  root.replaceChildren(view);
  return view;
}

// A screen registers what to stop when it's left. A screen that was already
// replaced before it got this far is stopped straight away.
export function onLeave(fn, el) {
  if (el && el !== view) fn();
  else cleanup = fn;
}

export function go(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

const ROUTES = {
  path: (v) => import('./screens/path.js').then((m) => m.pathScreen(v)),
  lesson: (v, id) => import('./screens/lesson.js').then((m) => m.lessonScreen(v, id)),
  setup: (v) => import('./screens/setup.js').then((m) => m.setupScreen(v)),
  me: (v) => import('./screens/me.js').then((m) => m.meScreen(v)),
  settings: (v) => import('./screens/settings.js').then((m) => m.settingsScreen(v)),
  songs: (v) => soon(v, 'Songs', '🎵', 'Finish <b>Piano Basics</b> and the song library opens here, with songs that grow with you.'),
  workout: (v) => soon(v, 'Workout', '💪', 'Five-minute workouts made just for you are on their way!'),
};

function soon(v, title, icon, text) {
  import('./screens/topbar.js').then(({ topBar }) => {
    v.innerHTML = `<section class="soon-screen">${topBar()}<div class="card soon-card"><div class="soon-icon">${icon}</div><h2>${title}</h2><p>${text}</p></div></section>`;
  });
}

export async function render() {
  if (cleanup) {
    const c = cleanup;
    cleanup = null;
    c();
  }
  if (!started) return startScreen();
  const [name, arg] = (location.hash.slice(1) || 'path').split('/');
  const route = ROUTES[name] || ROUTES.path;
  const full = name === 'lesson' || name === 'setup';
  document.body.classList.toggle('fullscreen', full);
  nav.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + name));
  root.scrollTop = 0;
  await route(newView(), arg);
}

// Browsers only allow sound after a tap, so the app opens with a big button.
function startScreen() {
  document.body.classList.add('fullscreen');
  const v = newView();
  v.innerHTML = `
    <section class="start">
      <div class="mascot-spot"></div>
      <h1 class="title">Charlie<br><span>Piano Man</span></h1>
      <button class="btn primary huge go">▶ Let's play!</button>
    </section>`;
  const m = createMascot(v.querySelector('.mascot-spot'), { size: 'lg' });
  m.mood('wow');
  v.querySelector('.go').onclick = async () => {
    await unlockAudio();
    started = true;
    startMidi();
    if (settings().useMic) startMic();
    if (!settings().setupDone) location.hash = '#setup';
    render();
  };
}

window.addEventListener('hashchange', render);

// Test hook: lets automated tests play notes and skip the start screen.
window.__charlie = {
  input,
  store: () => get(),
  play(midi, source = 'test') {
    input.note('noteon', midi, { source });
    input.note('noteoff', midi, { source });
  },
  async start() {
    started = true;
    await render();
  },
};

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js');
}

render();
