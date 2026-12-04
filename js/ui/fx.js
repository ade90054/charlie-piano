// Celebrations: confetti, floating "Perfect!" words and counting numbers.

export function confetti(count = 120) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas');
  c.className = 'confetti';
  document.body.appendChild(c);
  const dpr = devicePixelRatio || 1;
  c.width = innerWidth * dpr;
  c.height = innerHeight * dpr;
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  const colours = ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93', '#ff924c'];
  const bits = Array.from({ length: count }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 80,
    y: innerHeight * 0.35,
    vx: (Math.random() - 0.5) * 14,
    vy: -Math.random() * 14 - 4,
    r: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.4,
    w: 6 + Math.random() * 6,
    h: 4 + Math.random() * 4,
    c: colours[(Math.random() * colours.length) | 0],
  }));
  const start = performance.now();
  (function frame(now) {
    g.clearRect(0, 0, innerWidth, innerHeight);
    for (const b of bits) {
      b.vy += 0.35;
      b.vx *= 0.99;
      b.x += b.vx;
      b.y += b.vy;
      b.r += b.vr;
      g.save();
      g.translate(b.x, b.y);
      g.rotate(b.r);
      g.fillStyle = b.c;
      g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      g.restore();
    }
    if (now - start < 2600) requestAnimationFrame(frame);
    else c.remove();
  })(start);
}

// A word that pops up and floats away, e.g. "Perfect!" over the keyboard.
export function pop(host, text, kind = 'ok') {
  const e = document.createElement('div');
  e.className = `popword ${kind}`;
  e.textContent = text;
  host.appendChild(e);
  setTimeout(() => e.remove(), 900);
}

export function countUp(el, to, ms = 900) {
  const from = Number(el.textContent) || 0;
  const start = performance.now();
  (function step(now) {
    const k = Math.min(1, (now - start) / ms);
    el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
    if (k < 1) requestAnimationFrame(step);
  })(start);
}

const PRAISE = ['Great!', 'Yes!', 'Super!', 'Nice!', 'Brilliant!', 'Wow!', 'Ace!'];
export const praise = () => PRAISE[(Math.random() * PRAISE.length) | 0];
