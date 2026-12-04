// Offline support: tries the network first (so updates arrive), and falls
// back to the cached copy when there's no connection.
const CACHE = 'charlie-v12';
const CORE = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'fonts/Bravura.woff2', 'fonts/Nunito.ttf', 'content/curriculum.json',
  'js/app.js', 'js/store.js', 'js/theme.js', 'js/music.js', 'js/content.js',
  'js/input/input.js', 'js/input/midi.js', 'js/input/mic.js', 'js/input/mic-worklet.js', 'js/input/pitch.js',
  'js/audio/synth.js',
  'js/ui/keyboard.js', 'js/ui/staff.js', 'js/ui/mascot.js', 'js/ui/fx.js',
  'js/engine/exercise.js', 'js/engine/judge.js',
  'js/screens/path.js', 'js/screens/lesson.js', 'js/screens/setup.js', 'js/screens/me.js', 'js/screens/topbar.js', 'js/screens/settings.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'img/charlie.webp', 'img/charlie-talking.webp', 'img/charlie-thinking.webp', 'img/charlie-oops.webp', 'img/charlie-wow.webp',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const net = await Promise.race([
          fetch(e.request),
          new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 4000)),
        ]);
        if (net.ok) cache.put(e.request, net.clone());
        return net;
      } catch {
        const hit = await cache.match(e.request, { ignoreSearch: true });
        if (hit) return hit;
        throw new Error('offline and not cached');
      }
    })()
  );
});
