/* The game is one program. These files are joined in order by game/build.mjs and share one scope. */
const $ = i => document.getElementById(i),
  calm = matchMedia('(prefers-reduced-motion:reduce)').matches,
  touch = matchMedia('(pointer:coarse)').matches;
const put = (e, s) => {
    if (e.textContent !== s) e.textContent = s;
  },
  T = window.THREE;
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
  PAST = 0,
  NOW = 1,
  rand = (a, b) => a + Math.random() * (b - a),
  R2 = Math.SQRT1_2;
const seed = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

const KEY = window.__server ? 'harbor-offline-v1' : 'classic-city-v1';
let G,
  era = 0,
  play = false,
  paused = false,
  t = 0;
const P = { p: V(0, 0, 9), v: V(), dir: Math.PI * 0.25, dash: 0, cd: 0, inv: 0, stun: 0, ph: 0, lean: 0, swing: 0 };
const spin = [];
let rocket,
  chart,
  hands = [],
  muralM;
/* SHA-256 for the explorer's hash chain */
const K = [],
  H0 = [];
for (let q = 2; K.length < 64; q++) {
  let ok = true;
  for (let d = 2; d * d <= q; d++)
    if (q % d === 0) {
      ok = false;
      break;
    }
  if (ok) {
    if (H0.length < 8) H0.push(((Math.sqrt(q) % 1) * 4294967296) | 0);
    K.push(((Math.cbrt(q) % 1) * 4294967296) | 0);
  }
}
const rr = (x, n) => (x >>> n) | (x << (32 - n));
function sha(str) {
  const b = typeof str === 'string' ? new TextEncoder().encode(str) : str,
    n = ((b.length + 9 + 63) >> 6) << 4,
    m = new Int32Array(n),
    w = new Int32Array(64),
    h = new Int32Array(H0);
  b.forEach((v, i) => (m[i >> 2] |= v << (24 - (i % 4) * 8)));
  m[b.length >> 2] |= 0x80 << (24 - (b.length % 4) * 8);
  m[n - 1] = b.length * 8;
  for (let o = 0; o < n; o += 16) {
    for (let i = 0; i < 64; i++) {
      if (i < 16) {
        w[i] = m[o + i];
        continue;
      }
      const a = w[i - 15],
        z = w[i - 2];
      w[i] = (w[i - 16] + w[i - 7] + (rr(a, 7) ^ rr(a, 18) ^ (a >>> 3)) + (rr(z, 17) ^ rr(z, 19) ^ (z >>> 10))) | 0;
    }
    let [a, z, c, d, e, f, g, j] = h;
    for (let i = 0; i < 64; i++) {
      const u = (j + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0,
        y = ((rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & z) ^ (a & c) ^ (z & c))) | 0;
      j = g;
      g = f;
      f = e;
      e = (d + u) | 0;
      d = c;
      c = z;
      z = a;
      a = (u + y) | 0;
    }
    [a, z, c, d, e, f, g, j].forEach((v, i) => (h[i] += v));
  }
  return Array.from(h, v => (v >>> 0).toString(16).padStart(8, '0')).join('');
}
const GEN = sha('classic city genesis'),
  seal = (i, w, q) => sha(q + '|' + i + '|' + w);
