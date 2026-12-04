// App shell: start screen, hash routing and the bottom navigation.
import { get, settings } from './store.js';
import { unlockAudio } from './audio/synth.js';
import { startMidi } from './input/midi.js';
import { startMic } from './input/mic.js';
import { input } from './input/input.js';
import { createMascot } from './ui/mascot.js';
import { startTheme } from './theme.js';

startTheme();

const root = document.getElementById('app');
const nav = document.getElementById('nav');
let cleanup = null;
let started = false;

export function onLeave(fn) {
  cleanup = fn;
}

export function go(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

const ROUTES = {
  path: () => import('./screens/path.js').then((m) => m.pathScreen(root)),
  lesson: (id) => import('./screens/lesson.js').then((m) => m.lessonScreen(root, id)),
  setup: () => import('./screens/setup.js').then((m) => m.setupScreen(root)),
  me: () => import('./screens/me.js').then((m) => m.meScreen(root)),
  settings: () => import('./screens/settings.js').then((m) => m.settingsScreen(root)),
  songs: () => soon('Songs', '🎵', 'Finish <b>Piano Basics</b> and the song library opens here, with songs that grow with you.'),
  workout: () => soon('Workout', '💪', 'Five-minute workouts made just for you are on their way!'),
};

function soon(title, icon, text) {
  import('./screens/topbar.js').then(({ topBar }) => {
    root.innerHTML = `<section class="soon-screen">${topBar()}<div class="card soon-card"><div class="soon-icon">${icon}</div><h2>${title}</h2><p>${text}</p></div></section>`;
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
  await route(arg);
}

// Browsers only allow sound after a tap, so the app opens with a big button.
function startScreen() {
  document.body.classList.add('fullscreen');
  root.innerHTML = `
    <section class="start">
      <div class="mascot-spot"></div>
      <h1 class="title">Charlie<br><span>Piano Man</span></h1>
      <button class="btn primary huge go">▶ Let's play!</button>
    </section>`;
  const m = createMascot(root.querySelector('.mascot-spot'), { size: 'lg' });
  m.mood('wow');
  root.querySelector('.go').onclick = async () => {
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
