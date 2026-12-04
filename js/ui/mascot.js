// "Charlie", the Piano Man: a friendly round character in a top hat with a
// piano-key bow tie. He talks in a speech bubble and changes mood.

const SVG = `
<svg viewBox="0 0 120 130" class="mascot-svg" aria-hidden="true">
  <g class="body">
    <ellipse cx="60" cy="122" rx="30" ry="5" class="shadow"/>
    <circle cx="60" cy="72" r="40" class="face"/>
    <ellipse cx="34" cy="84" rx="7" ry="5" class="cheek"/>
    <ellipse cx="86" cy="84" rx="7" ry="5" class="cheek"/>
    <g class="eyes">
      <g class="eye l"><ellipse cx="45" cy="66" rx="7" ry="9" fill="#fff"/><circle cx="46" cy="68" r="4.5" class="pupil"/><circle cx="47.5" cy="66" r="1.5" fill="#fff"/></g>
      <g class="eye r"><ellipse cx="75" cy="66" rx="7" ry="9" fill="#fff"/><circle cx="76" cy="68" r="4.5" class="pupil"/><circle cx="77.5" cy="66" r="1.5" fill="#fff"/></g>
    </g>
    <path class="brow l" d="M37 52 Q45 47 52 52"/>
    <path class="brow r" d="M68 52 Q75 47 83 52"/>
    <path class="mouth happy" d="M44 86 Q60 102 76 86 Q60 94 44 86Z"/>
    <ellipse class="mouth wow" cx="60" cy="92" rx="7" ry="9"/>
    <path class="mouth think" d="M48 92 Q60 88 72 94"/>
    <path class="mouth oops" d="M46 96 Q60 86 74 96"/>
    <g class="tie">
      <path d="M60 116 L42 107 L42 125 Z M60 116 L78 107 L78 125 Z" class="tie-bow"/>
      <rect x="47" y="110" width="4" height="9" fill="#222"/><rect x="69" y="110" width="4" height="9" fill="#222"/>
      <circle cx="60" cy="116" r="4" class="tie-knot"/>
    </g>
    <g class="hat">
      <rect x="28" y="30" width="64" height="7" rx="3.5" class="hat-brim"/>
      <rect x="38" y="4" width="44" height="28" rx="4" class="hat-top"/>
      <rect x="38" y="22" width="44" height="6" class="hat-band"/>
      <text x="74" y="19" class="hat-note">♪</text>
    </g>
  </g>
</svg>`;

export function createMascot(host, { size = 'md' } = {}) {
  const wrap = document.createElement('div');
  wrap.className = `mascot ${size} mood-happy`;
  wrap.innerHTML = `${SVG}<div class="bubble" hidden></div>`;
  host.appendChild(wrap);
  const bubble = wrap.querySelector('.bubble');
  let moodTimer = null;

  const api = {
    el: wrap,
    mood(m, ms) {
      wrap.className = wrap.className.replace(/mood-\w+/, 'mood-' + m);
      clearTimeout(moodTimer);
      if (ms) moodTimer = setTimeout(() => api.mood('happy'), ms);
    },
    say(text, mood) {
      if (mood) api.mood(mood);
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
