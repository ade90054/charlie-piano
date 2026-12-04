// "Charlie", the Piano Man: the character from the artwork in art/, made into
// img/charlie*.webp by tools/make_mascot.py. He talks in a speech bubble and
// has a picture for each mood:
//   happy  thumbs up (resting)       think  hand on chin (hints, "nearly")
//   talk   talking (while he speaks) oops   hand on head (a wrong note)
//   wow    arms up (cheering)
// All the pictures are in the page at once and the mood class picks which
// one shows, so changing mood is instant.

const POSES = {
  happy: 'charlie',
  talk: 'charlie-talking',
  think: 'charlie-thinking',
  oops: 'charlie-oops',
  wow: 'charlie-wow',
};
const url = (f) => new URL(`../../img/${f}.webp`, import.meta.url).href;
const ART = `
<div class="mascot-svg mascot-art" aria-hidden="true">
  <div class="body">${Object.entries(POSES)
    .map(([m, f]) => `<img class="pose pose-${m}" src="${url(f)}" alt="" draggable="false">`)
    .join('')}</div>
</div>`;

// How long he looks as if he's talking: longer sentences take longer to say.
function talkMs(html) {
  const words = html.replace(/<[^>]*>/g, ' ').trim().split(/\s+/).length;
  return Math.min(4000, Math.max(1200, words * 320));
}

export function createMascot(host, { size = 'md' } = {}) {
  const wrap = document.createElement('div');
  wrap.className = `mascot ${size} mood-happy`;
  wrap.innerHTML = `${ART}<div class="bubble" hidden></div>`;
  host.appendChild(wrap);
  const bubble = wrap.querySelector('.bubble');
  let moodTimer = null;
  let talkTimer = null;

  const api = {
    el: wrap,
    mood(m, ms) {
      wrap.className = wrap.className.replace(/mood-\w+/, 'mood-' + m);
      clearTimeout(moodTimer);
      if (ms) moodTimer = setTimeout(() => api.mood('happy'), ms);
    },
    say(text, mood) {
      if (mood) api.mood(mood);
      clearTimeout(talkTimer);
      wrap.classList.remove('speaking');
      if (!text) {
        bubble.hidden = true;
        return;
      }
      bubble.hidden = false;
      bubble.innerHTML = text;
      bubble.classList.remove('pop');
      void bubble.offsetWidth;
      bubble.classList.add('pop');
      wrap.classList.remove('talk');
      void wrap.offsetWidth;
      wrap.classList.add('talk');
      // The talking picture shows only in his everyday mood; thinking, oops
      // and wow have their own faces.
      wrap.classList.add('speaking');
      talkTimer = setTimeout(() => wrap.classList.remove('speaking'), talkMs(text));
    },
    cheer() {
      api.mood('wow', 1200);
      wrap.classList.remove('jump');
      void wrap.offsetWidth;
      wrap.classList.add('jump');
    },
  };
  return api;
}

// A hand with numbered fingers, for the finger-number lesson.
export function handDiagram(side = 'right') {
  const flip = side === 'left' ? 'scale(-1 1) translate(-200 0)' : '';
  const fingers = [
    { n: 1, x: 40, y: 120, r: -50, h: 46 },
    { n: 2, x: 72, y: 70, r: -12, h: 62 },
    { n: 3, x: 100, y: 62, r: 0, h: 68 },
    { n: 4, x: 127, y: 70, r: 10, h: 62 },
    { n: 5, x: 152, y: 92, r: 22, h: 48 },
  ];
  const parts = fingers
    .map(
      (f) => `<g transform="rotate(${f.r} ${f.x} ${f.y + f.h})"><rect x="${f.x - 12}" y="${f.y}" width="24" height="${f.h + 20}" rx="12" class="finger-shape"/>
      <circle cx="${f.x}" cy="${f.y + 12}" r="11" class="finger-tip f${f.n}"/><g transform="rotate(${-f.r} ${f.x} ${f.y + 12})"><text x="${f.x}" y="${f.y + 17}" class="finger-num" ${side === 'left' ? `transform="scale(-1 1) translate(${-2 * f.x} 0)"` : ''}>${f.n}</text></g></g>`
    )
    .join('');
  return `<svg viewBox="0 0 200 210" class="hand"><g transform="${flip}"><rect x="52" y="120" width="112" height="80" rx="34" class="finger-shape"/>${parts}</g></svg>`;
}
