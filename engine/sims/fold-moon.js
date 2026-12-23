// fold-moon: how many times do you have to fold a sheet of paper to reach the Moon? Every fold doubles the height, so after n
// folds the stack is 0.1 mm x 2^n: 13 mm after 7, taller than the tallest building after 23, in space after 30. After 41
// folds it is only 57 percent of the way, and fold 42 alone does the rest. The camera backs out by 2 with every fold, so the
// stack stays as tall on screen and the world shrinks around it. Everything next to it stands there at its true height (see
// proof). The sheet is a real A4 sheet up to fold 9; after that it is drawn far too wide, or there would be nothing to see.
// At the end the whole film runs backwards into the flat sheet, and that is the first frame again.
import { RNG } from '../core/rng.js';
import { rgba, shade, mix, clamp, lerp, ease, canvas, extruded, fitFont } from '../core/gfx.js';
import { drawThing, drawLand, drawCloud, THINGS } from '../core/landmarks.js';
import { drawPerson } from '../core/runners.js';
import { LAND } from './world-jars.js';

const TAU = Math.PI * 2, PI = Math.PI, DEG = PI / 180, INK = '#1b2340', { sin, cos, tan, min, max, abs, floor, sqrt, hypot, round, log2 } = Math;
const ss = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
const rnd = (a, b = 0) => { const s = sin(a * 127.1 + b * 311.7 + 17.3) * 43758.5453; return s - floor(s); }; // the same "random" numbers every time
const tab = (T, v) => { if (v <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (v <= T[i][0]) { const [a, p] = T[i - 1], [b, q] = T[i]; return p + ((q - p) * (v - a)) / (b - a); } return T[T.length - 1][1]; };
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, hz = (s) => { const m = /^([A-G])(#?)(-?\d)$/.exec(s); return 440 * 2 ** ((NOTE[m[1]] + (m[2] ? 1 : 0) + 12 * (+m[3] + 1) - 69) / 12); };
const N = 42, MOON = 384.4e6, EARTH = 6.371e6, SPACE = 100e3, F = 4200; // F: the lens, in pixels

// ---------- the Earth, seen from the side with Europe on top (that is where the tower stands) ----------
function noise3(seed) {
  const r = RNG(seed), p = Array.from({ length: 256 }, (_, i) => i), V = p.map(() => r()); for (let i = 255; i > 0; i--) { const j = floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  const Q = Uint8Array.from({ length: 512 }, (_, i) => p[i & 255]), f = (t) => t * t * (3 - 2 * t);
  const one = (x, y, z) => { const X = floor(x), Y = floor(y), Z = floor(z), u = f(x - X), v = f(y - Y), w = f(z - Z), h = (i, j, k) => V[Q[Q[Q[(X + i) & 255] + ((Y + j) & 255)] + ((Z + k) & 255)]]; return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), u), lerp(h(0, 1, 0), h(1, 1, 0), u), v), lerp(lerp(h(0, 0, 1), h(1, 0, 1), u), lerp(h(0, 1, 1), h(1, 1, 1), u), v), w); };
  return (x, y, z, n) => { let s = 0, a = 1, t = 0; for (let i = 0; i < n; i++) { s += a * one(x, y, z); t += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 3.7; z = z * 2.03 + 9.2; } return s / t; };
}
function globe(q, seed, lon, lat) {
  const w = 1440, h = 720, flat = canvas(w, h), x = flat.getContext('2d', { willReadFrequently: true }), land = canvas(w, h), l = land.getContext('2d'), at = ([lo, la]) => [(lo + 180) * 4, (90 - la) * 4], R = noise3(seed);
  l.fillStyle = '#58b34a'; for (const p of LAND) { l.beginPath(); p.forEach((k, i) => (i ? l.lineTo(...at(k)) : l.moveTo(...at(k)))); l.closePath(); l.fill(); } l.globalCompositeOperation = 'source-atop';
  const spots = (col, px, list) => { l.save(); l.filter = `blur(${px}px)`; l.fillStyle = col; for (const [lo, la, a, b] of list) { l.beginPath(); l.ellipse(...at([lo, la]), a * 4, b * 4, 0, 0, TAU); l.fill(); } l.restore(); };
  spots('#2b8a40', 9, [[-60, -5, 13, 9], [20, 0, 12, 7], [105, 15, 9, 8], [140, -5, 9, 5], [100, 60, 50, 5], [30, 58, 18, 5], [10, 49, 14, 5]]); spots('#efcb7d', 8, [[3, 23.5, 22, 8.5], [26, 22.5, 11, 8.5], [47, 23, 10, 8.5], [57, 32, 7, 5], [132, -25, 14, 7.5], [21, -24, 7, 6], [46, 6, 4, 4], [-69, -22, 2.5, 7]]); spots('#f3f9ff', 6, [[-42, 73, 14, 13], [100, 77, 60, 4], [0, -82, 180, 12]]);
  const s = x.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#a9d8f5'); s.addColorStop(0.12, '#2f86dc'); s.addColorStop(0.35, '#1766c6'); s.addColorStop(0.55, '#1d79dd'); s.addColorStop(0.8, '#1559b0'); s.addColorStop(1, '#f2f8ff'); x.fillStyle = s; x.fillRect(0, 0, w, h); x.save(); x.filter = 'blur(8px)'; x.globalAlpha = 0.5; x.drawImage(land, 0, 0); x.restore(); x.drawImage(land, 0, 0);
  const T = x.getImageData(0, 0, w, h).data, ct = cos(lat * DEG), st = sin(lat * DEG), n = q * 2, out = canvas(n, n), o = out.getContext('2d'), img = o.createImageData(n, n), D = img.data;
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 4) {
    const a = (i + 0.5 - q) / q, b = (j + 0.5 - q) / q, d = a * a + b * b; if (d >= 1) continue;
    const z = sqrt(1 - d), la = Math.asin(clamp(-b * ct + z * st, -1, 1)), lo = Math.atan2(a, z * ct + b * st) + lon * DEG, X = cos(la) * cos(lo), Y = cos(la) * sin(lo), Z = sin(la), w1 = R(X * 8 + 5, Y * 8, Z * 8, 3) - 0.5, w2 = R(X * 8 + 40, Y * 8 + 11, Z * 8, 3) - 0.5;
    const u = floor(((((lo / DEG + 180 + w1 * 7) % 360) + 360) % 360) * 4) % w, v = clamp(floor((90 - la / DEG + w2 * 7) * 4), 0, h - 1), c = (v * w + u) * 4, cc = clamp(0.95 * ss((R(X * 2.6 + w1 * 2.2, Y * 2.6 + w2 * 2.2 + 8, Z * 4.6, 5) - 0.52) / 0.14)), lum = clamp(0.4 + 0.86 * max(0, -0.46 * a - 0.42 * b + 0.78 * z), 0, 1.2), rim = 0.9 * (1 - z) ** 2.6;
    D[k] = lerp(T[c], 250, cc) * lum + 60 * rim; D[k + 1] = lerp(T[c + 1], 252, cc) * lum + 130 * rim; D[k + 2] = lerp(T[c + 2], 255, cc) * lum + 230 * rim; D[k + 3] = 255;
  }
  o.putImageData(img, 0, 0); return out;
}

export function create({ preset, W, fps }) {
  const P = preset.sim || {}, pal = { wood: '#c27b3f', paper: '#fffdf6', side: '#a9b9da', gold: '#ffd23f', ...(preset.palette || {}) }, TX = P.texts || {}, seed = preset.seed ?? 1, K = W / 1080;
  const SHEET = P.sheet ?? 0.0001, high = (n) => SHEET * 2 ** n; // metres

  // ---------- the timetable: T[k] = fold k lands, SW[k] = how long its flap is in the air ----------
  const GAPS = P.gaps || [[1, 0.78], [4, 0.57], [8, 0.42], [14, 0.345], [20, 0.305], [30, 0.25], [40, 0.18]], T = [0, P.first ?? 0.36], SW = [0, 0.78], tail = preset.tail ?? 6;
  for (let k = 2; k < N; k++) { const g = tab(GAPS, k - 1); T[k] = T[k - 1] + g; SW[k] = min(0.56, g * (k < 9 ? 0.94 : 0.97)); }
  SW[N] = P.slam ?? 0.8; T[N] = T[N - 1] + (P.hold ?? 1.6) + SW[N]; const tc = T[N], DUR = round((tc + tail) * fps) / fps, tR0 = tc + (P.stay ?? 2.75), tR1 = tR0 + (P.rewind ?? 1.75), tWob = tR0 - 1.0;
  const pump = (y) => y - (0.6 * sin(TAU * y)) / TAU, back = (y) => (y < 0.7 ? lerp(N, 8, (y / 0.7) ** 1.55) : 8 * (1 - (y - 0.7) / 0.3) ** 2.2);
  // k = the fold that is running, x = how far its flap is, n = where the camera is (n folds: the stack of n folds fills the picture)
  const now = (t) => {
    if (t >= tR1) t -= DUR; else if (t >= tR0) { const n = back((t - tR0) / (tR1 - tR0)); return { k: 0, x: 0, n, done: round(n), rew: true }; }
    if (t >= tc) return { k: 0, x: 0, n: N, done: N };
    let k = 1; while (t >= T[k]) k++; const from = k === 1 ? T[1] - SW[1] : k === N ? T[N] - SW[N] : T[k - 1], y = clamp((t - from) / (T[k] - from));
    return { k, x: clamp((t - T[k] + SW[k]) / SW[k]), n: k - 1 + (k === N ? ss(y) : pump(y)), done: k - 1 };
  };

  // ---------- the camera ----------
  const TALL = P.tall ?? 600, px = (n) => tab([[37, TALL], [38, TALL * 0.94], [39, TALL * 0.86], [40, TALL * 0.77], [41, TALL * 0.68]], n), nodes = (f) => Array.from({ length: N + 1 }, (_, n) => f(n));
  const LS = nodes((n) => log2(n < 8 ? 2600 * 1.37 ** n : n < N ? px(n) / high(n) : (0.86 * px(41)) / high(41)));
  const PH = nodes((n) => tab([[0, 43], [2, 42], [4, 38], [5, 35], [6, 30], [7, 23], [8, 15], [9, 8.8], [10, 5.4], [11, 3.5], [12, 2.5]], n)), YY = nodes((n) => tab([[0, 1030], [1, 1004], [2, 1004], [5, 1040], [6, 1070], [7, 1130], [8, 1205], [9, 1235], [10, 1240], [37, 1240], [38, 1226], [39, 1205], [40, 1172], [41, 1140]], n)), XX = nodes((n) => tab([[5, 540], [9, 570]], n));
  const curve = (A, n) => { n = clamp(n, 0, N); const i = min(N - 1, floor(n)), f = n - i, a = A[max(0, i - 1)], b = A[i], c = A[i + 1], d = A[min(N, i + 2)]; return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); };
  const YAW = (P.yaw ?? 18) * DEG, sy = sin(YAW), cy = cos(YAW);
  // x to the right, y towards you, z up, in metres; the foot of the stack is 0, 0, 0
  const camera = (n) => { const s = 2 ** curve(LS, n), f = curve(PH, n) * DEG, sf = sin(f), cf = cos(f); return { n, s, X: curve(XX, n), Y: curve(YY, n), D: F / s, v: [sy * cf, cy * cf, sf], r: [cy, -sy], u: [-sy * sf, -cy * sf, cf], hz: F * tan(f), lift: F * tan(f) * (1 - ss((n - 28.5) / 4.2)) + 4, R: max(EARTH * s, n > 36 ? 88 : 0) }; };
  const scr = (c, x, y, z) => { const a = x * c.r[0] + y * c.r[1], b = x * c.u[0] + y * c.u[1] + z * c.u[2], w = x * c.v[0] + y * c.v[1] + z * c.v[2], k = c.s / max(0.05, 1 - (w * c.s) / F); return [c.X + a * k, c.Y - b * k]; };
  const tall = (c, h) => scr(c, 0, 0, 0)[1] - scr(c, 0, 0, h)[1]; // how many pixels something h metres tall gets: the stack and the things beside it use the same one

  // ---------- the paper: how big the stack of n folds is. Up to 9 it is an A4 sheet folded across, then along, then across ----------
  const WX = [0.297], WY = [0.21]; for (let n = 1; n <= 9; n++) { WX[n] = n % 2 ? WX[n - 1] / 2 : WX[n - 1]; WY[n] = n % 2 ? WY[n - 1] : WY[n - 1] / 2; }
  const wide = nodes((n) => tab([[9, 109], [12, 116], [20, 108], [30, 96], [37, 82], [39, 66], [41, 48], [42, 44]], n)), SUN = [-0.5, 0.42, 0.757];
  const along = (k) => (k % 2 || k > 8 ? { e: [1, 0], f: [0, 1] } : { e: [0, -1], f: [1, 0] }); // e: the side the flap comes from, f: the crease
  const drift = [[0, 0]]; for (let k = 1; k <= N; k++) { const { e } = along(k), L = k > 9 ? 0 : (k % 2 ? WX[k] : WY[k]) / 2; drift[k] = [drift[k - 1][0] + e[0] * L, drift[k - 1][1] + e[1] * L]; }
  // the parts of the running fold: the half that stays and the half that turns over, as [q, z] corners round (0, h)
  function parts(k, x, s) {
    const h = high(k - 1), A = along(k), w = k > 9 ? lerp(wide[k - 1] / 2, wide[k], ss(x)) / s : k % 2 ? WX[k] : WY[k], d = k > 9 ? lerp(k === 10 ? 0.0131 * s : 0.8 * wide[k - 1], 0.8 * wide[k], ss(x)) / s : k % 2 ? WY[k] : WX[k];
    const th = PI * (k === N ? 0.06 * ss(x / 0.35) + 0.94 * clamp((x - 0.28) / 0.72) ** 2.1 : k < 9 ? x ** 1.7 : x ** 2), c = cos(th), n = sin(th), turn = ([q, z]) => [q * c - (z - h) * n, h + q * n + (z - h) * c];
    return { h, w, d, th, A, shift: (w / 2) * ss(x), keep: [[-w, 0], [0, 0], [0, h], [-w, h]], flap: [[0, 0], [w, 0], [w, h], [0, h]].map(turn) };
  }

  // ---------- the music: one beat of the Moonlight Sonata (first movement) for every fold, so fold 42 is the first beat of bar 12 ----------
  const M = P.music || {}, beats = (M.triplets || '').split('|').flatMap((b) => b.trim().split(/\s*,\s*/)).filter(Boolean).map((b) => b.split(/\s+/)), up = 2 ** ((M.transpose ?? 12) / 12), all = [], add = (t, type, o = {}) => all.push({ t: +max(0, t).toFixed(5), type, x: 0.5, ...o });
  const when = (b) => { const i = clamp(floor(b), 1, N), g = (T[i + 1] ?? T[i] + 0.3) - T[i]; return T[i] + (b - i) * min(g, 0.8); };
  beats.forEach((b, i) => { const k = i + 1; if (k > N) return; const g = k < 41 ? T[k + 1] - T[k] : 0.18, v = 1 - 0.48 * (k / 41), q = k === 41 || g > (M.thin ?? 0.25) ? b : [b[0], b[2]]; q.forEach((m, j) => add(T[k] + (g * j) / q.length, 'tune', { f: hz(m) * up, v: v * (j ? 0.72 : 1), x: 0.38 + 0.12 * j })); });
  for (const [b, m, v] of M.melody || []) add(when(b), 'sing', { f: hz(m) * up, v: v ?? 1 }); for (const [b, m] of M.bass || []) { add(T[b], 'low', { f: hz(m) * up, v: b === N ? 1 : 0.6 }); add(T[b], 'low', { f: hz(m) * up * 2, v: b === N ? 0.9 : 0.5 }); }
  (M.chord || []).forEach((m, j) => add(tc + 0.012 * j, 'grand', { f: hz(m), v: 1, x: 0.5 + (j % 2 ? 0.2 : -0.2) })); // the C major chord that opens bar 12, under fold 42
  (M.pickup || []).forEach((m, j) => add(0.02 + (T[1] * j) / 3, 'tune', { f: hz(m) * up, v: 0.7, x: 0.38 + 0.12 * j }));
  (M.last || []).forEach((m, j, A) => add(tR0 + 0.08 + (tR1 - tR0 - 0.2) * (j / A.length) ** 0.85, 'fall', { f: hz(m), v: 0.55 + 0.4 * (j / A.length), x: 0.7 - (0.4 * j) / A.length }));
  for (let k = 1; k <= N; k++) { add(T[k], 'snap', { v: k === N ? 1 : 1 - 0.58 * (k / N), p: 1.25 - 0.55 * (k / N), n: k }); if (k > 6) add(T[k], 'knock', { v: k === N ? 1 : 0.32 + 0.18 * ((k - 6) / 36), p: 1.3 - 0.6 * (k / N) }); if (k < 9) add(T[k] - SW[k] * 0.72, 'lift', { v: 0.7 }); }
  for (const [i, q] of [0.02, 0.16, 0.25].entries()) add(T[N] - SW[N] + q, 'creak', { p: 1 + 0.16 * i }); add(tc, 'climax', { n: N }); add(tc, 'slam'); add(tc + 0.42, 'wake'); for (const [i, q] of [1.18, 1.36].entries()) add(tc + q, 'blink', { p: 1 + 0.25 * i });
  for (let i = 0; i < 6; i++) add(tWob + 0.1 + i * 0.165, 'boing', { p: i % 2 ? 1.32 + 0.05 * i : 1 + 0.05 * i, v: 0.7 + 0.06 * i }); add(tR1 - 0.06, 'slap'); add(DUR - T[1] - 0.02, 'lift', { v: 1 });
  for (const [a, p, v] of [[T[1] + 0.03, 1, 1], [T[1] + 0.1, 1.45, 0.9], [T[11] - 0.42 * SW[11], 1.2, 0.7]]) add(a, 'squeak', { p, v }); for (const [i, q] of [1.047, 0.838, 0.628].entries()) add(DUR - q, 'hop', { p: 1 + 0.12 * i }); all.sort((a, b) => a.t - b.t);

  // ---------- helpers for the picture ----------
  const line = (g, pts, col, w, shut) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); if (shut) g.closePath(); g.strokeStyle = col; g.lineWidth = w; g.stroke(); }, area = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a; };
  const fill = (g, pts, col) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fillStyle = col; g.fill(); }, lit = (nx, ny, nz) => { const l = hypot(nx, ny, nz) || 1, q = clamp(0.5 + (0.62 * (nx * SUN[0] + ny * SUN[1] + nz * SUN[2])) / l); return rgba(mix(pal.side, pal.paper, ss(q * 1.08))); };
  // the lines on the side of the stack: the newest crease in the middle is the strongest, older ones get weaker
  const layers = (g, seg, size, age, most) => { g.strokeStyle = '#6f82ae'; for (let m = 1; m <= min(6, most); m++) { const gap = size / 2 ** m, a = 0.95 * 0.76 ** (m - 1 + age) * ss((gap - 3.5) / 6); if (a < 0.03) break; g.globalAlpha = a; g.lineWidth = max(1.2, 3.4 * 0.86 ** (m + age)); g.beginPath(); for (let j = 1; j < 2 ** m; j += 2) { const [p, q] = seg(j / 2 ** m); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); } g.stroke(); } g.globalAlpha = 1; };
  const LW = 6;
  // a block of paper: corners [q, z] bottom left, bottom right, top right, top left, pulled along the crease from -d/2 to d/2
  function slab(g, pt, A, C4, d, age, most) {
    const [a, b, c, e] = C4, r0 = -d / 2, r1 = d / 2, at = (p, r) => pt(p[0], r, p[1]), mid = (p, q, f) => [lerp(p[0], q[0], f), lerp(p[1], q[1], f)], uq = [b[0] - a[0], b[1] - a[1]], un = [e[0] - a[0], e[1] - a[1]], size = hypot(...[0, 1].map((i) => at(e, r1)[i] - at(a, r1)[i]));
    const faces = [[[at(a, r0), at(a, r1), at(b, r1), at(b, r0)], [-un[0] * A.e[0], -un[0] * A.e[1], -un[1]]], [[at(e, r0), at(c, r0), at(c, r1), at(e, r1)], [un[0] * A.e[0], un[0] * A.e[1], un[1]]],
      [[at(b, r0), at(b, r1), at(c, r1), at(c, r0)], [uq[0] * A.e[0], uq[0] * A.e[1], uq[1]], (f) => [at(mid(b, c, f), r0), at(mid(b, c, f), r1)]], [[at(a, r0), at(e, r0), at(e, r1), at(a, r1)], [-uq[0] * A.e[0], -uq[0] * A.e[1], -uq[1]], (f) => [at(mid(a, e, f), r0), at(mid(a, e, f), r1)]],
      [[at(a, r1), at(e, r1), at(c, r1), at(b, r1)], [A.f[0], A.f[1], 0], (f) => [at(mid(a, e, f), r1), at(mid(b, c, f), r1)]], [[at(a, r0), at(b, r0), at(c, r0), at(e, r0)], [-A.f[0], -A.f[1], 0], (f) => [at(mid(a, e, f), r0), at(mid(b, c, f), r0)]]].filter((q) => area(q[0]) > 0);
    g.lineJoin = 'round'; for (const [p] of faces) line(g, p, INK, LW * 2, true); for (const [p, n, seg] of faces) { fill(g, p, lit(...n)); if (seg && size > 7) layers(g, seg, size, age, most); } for (const [p] of faces) line(g, p, INK, LW * 0.55, true);
  }
  // a thin flap: it bends, the edge goes first and the crease is pressed flat last
  function bend(L, h, p, lag) { const Q = 34, out = [], a = (u) => PI * ss(p * (1 + lag) - lag * (1 - u)), up2 = (h * (1 - cos(a(0)))) / 2; let q = 0, z = h / 2 + up2; for (let i = 0; i <= Q; i++) { out.push([q, z, a(i / Q)]); const m = a((i + 0.5) / Q); q += (cos(m) * L) / Q; z += (sin(m) * L) / Q; } return out; }
  function flap(g, c, pt, A, B, h, d) {
    const r0 = -d / 2, r1 = d / 2, thick = h * c.s, off = (v, k) => [v[0] - (sin(v[2]) * h * k) / 2, v[1] + (cos(v[2]) * h * k) / 2], runs = []; g.lineJoin = 'round'; g.lineCap = 'butt';
    for (let i = 1; i < B.length; i++) { // neighbours that show the same side of the paper are drawn as one piece
      const p = B[i - 1], q = B[i], a = (p[2] + q[2]) / 2, quad = (k) => { const u = off(p, k), v = off(q, k); return [pt(u[0], r0, u[1]), pt(v[0], r0, v[1]), pt(v[0], r1, v[1]), pt(u[0], r1, u[1])]; }, top = area(quad(1)) > 0, k = top ? 1 : -1, s = { i, p, q, top, z: (p[1] + q[1]) / 2, Z: quad(k), col: lit(-sin(a) * A.e[0] * k, -sin(a) * A.e[1] * k, cos(a) * k) }, l = runs[runs.length - 1]; if (l && l[0].top === top) l.push(s); else runs.push([s]);
    }
    runs.sort((a, b) => a.reduce((s, q) => s + q.z, 0) / a.length - b.reduce((s, q) => s + q.z, 0) / b.length);
    for (const R of runs) {
      const first = R[0], last = R[R.length - 1], far = [first.Z[0], ...R.map((s) => s.Z[1])], front = [first.Z[3], ...R.map((s) => s.Z[2])], ring = first.i === 1 ? [...far, ...[...front].reverse()] : [first.Z[3], ...far, ...[...front].reverse()]; line(g, ring, INK, LW * 2);
      if (thick > 1.5) { const P1 = [first.p, ...R.map((s) => s.q)], cap = [...P1.map((v) => { const u = off(v, 1); return pt(u[0], r1, u[1]); }), ...[...P1].reverse().map((v) => { const u = off(v, -1); return pt(u[0], r1, u[1]); })]; line(g, cap, INK, LW * 2, first.i !== 1); fill(g, cap, lit(A.f[0], A.f[1], 0)); if (thick > 7) line(g, P1.map((v) => pt(v[0], r1, v[1])), 'rgba(111,130,174,0.85)', 1.8); line(g, cap, INK, LW * 0.45); }
      for (const s of R) { fill(g, s.Z, s.col); line(g, s.Z, s.col, 1.1, true); } line(g, ring, INK, LW * 0.55); if (first.i === 1) line(g, [first.Z[0], first.Z[3]], '#c3cee6', 3);
      if (last.i === B.length - 1) line(g, [last.Z[1], last.Z[2]], INK, LW * 0.8);
    }
  }
  // a child's drawing on the left half of the sheet: the Earth, the Moon and a dotted line between them
  function doodle(g, c, pt, z, a) {
    if (a <= 0) return; const at = (x, y) => pt(-0.0743 + x, y, z), ring = (x, y, r, k = 26, w = 0.03) => Array.from({ length: k + 1 }, (_, i) => at(x + r * (1 + w * (rnd(i, r * 900) - 0.5)) * cos((i * TAU) / k), y + r * (1 + w * (rnd(i + 40, r * 900) - 0.5)) * sin((i * TAU) / k))), s = c.s / 2600; g.save(); g.globalAlpha = a; g.lineCap = g.lineJoin = 'round';
    fill(g, ring(-0.028, 0.055, 0.03), '#63b7ff'); fill(g, [[-0.044, 0.043], [-0.03, 0.038], [-0.022, 0.05], [-0.03, 0.062], [-0.042, 0.058]].map((p) => at(...p)), '#55b94e'); fill(g, [[-0.014, 0.06], [-0.004, 0.056], [-0.008, 0.072], [-0.019, 0.075]].map((p) => at(...p)), '#55b94e'); line(g, ring(-0.028, 0.055, 0.03), '#1f4fa8', 7 * s, true);
    fill(g, ring(0.03, -0.056, 0.024), '#ffd84a'); line(g, ring(0.03, -0.056, 0.024), '#d98a00', 7 * s, true); for (const [x, y, r] of [[0.021, -0.062, 0.0042], [0.038, -0.05, 0.0052], [0.036, -0.068, 0.003]]) line(g, ring(x, y, r, 10), '#d98a00', 4 * s, true);
    for (let i = 0; i < 7; i++) { const q = 0.3 + i * 0.075, X = (u) => lerp(-0.028, 0.03, u) - 0.016 * sin(PI * u), Y = (u) => lerp(0.055, -0.056, u); line(g, [at(X(q), Y(q)), at(X(q + 0.036), Y(q + 0.036))], '#ff5a4d', 9 * s); } g.restore();
  }

  // ---------- the world around it ----------
  let art = null; const pictures = () => { if (art) return art; const soft = canvas(1080, 700), x = soft.getContext('2d'); x.filter = 'blur(26px)'; for (let i = 0; i < 90; i++) { const u = rnd(i, 1) * 1240 - 80, v = 250 + 330 * rnd(i, 2), r = 60 + 90 * rnd(i, 3); x.fillStyle = rgba(mix('#2f8a4c', '#8fce5c', rnd(i, 4))); x.beginPath(); x.arc(u, v + r * 0.5, r, 0, TAU); x.fill(); } x.filter = 'blur(9px)'; for (let i = 0; i < 40; i++) { x.fillStyle = rgba(['#eaffb8', '#ffffff', '#ffe28a', '#ff9db0'][i % 4], 0.35 + 0.3 * rnd(i, 8)); x.beginPath(); x.arc(rnd(i, 5) * 1080, 330 + 240 * rnd(i, 6), 10 + 20 * rnd(i, 7), 0, TAU); x.fill(); }
    const deep = canvas(1080, 1920), y = deep.getContext('2d'); for (const [u, v, r, col, a] of [[180, 620, 620, '#3a2f9e', 0.5], [930, 900, 640, '#14508f', 0.5], [620, 300, 520, '#6a2a8c', 0.32], [260, 1500, 640, '#123f7a', 0.42]]) { const q = y.createRadialGradient(u, v, 0, u, v, r); q.addColorStop(0, rgba(col, a)); q.addColorStop(1, rgba(col, 0)); y.fillStyle = q; y.fillRect(0, 0, 1080, 1920); } for (let i = 0; i < 520; i++) { y.fillStyle = rgba(['#ffffff', '#bcd4ff', '#ffe9c0'][i % 3], 0.2 + 0.5 * rnd(i, 61)); y.beginPath(); y.arc(rnd(i, 62) * 1080, rnd(i, 63) * 1920, 0.7 + 1.1 * rnd(i, 64), 0, TAU); y.fill(); }
    return (art = { soft, deep, globe: globe(P.globe ?? 520, seed * 13 + 5, 14, -36) }); };
  const AIR = [[0, '#c6eaff'], [1500, '#a3d9fe'], [4500, '#66b5f6'], [9000, '#3b8ae6'], [16000, '#2363c8'], [27000, '#163f97'], [42000, '#0d2766'], [62000, '#08153f'], [85000, '#050b26'], [110000, '#04071c']], airAt = (m) => { for (let i = 1; i < AIR.length; i++) if (m <= AIR[i][0]) return mix(AIR[i - 1][1], AIR[i][1], (m - AIR[i - 1][0]) / (AIR[i][0] - AIR[i - 1][0])); return mix('#04071c', '#04071c', 0); };
  const STARS = Array.from({ length: 170 }, (_, i) => [rnd(i, 50) * 1120 - 20, rnd(i, 51) * 1500, 0.9 + 2.1 * rnd(i, 52) ** 3, rnd(i, 53) * TAU]);
  const sky = (g, c, t) => {
    const hy = max(20, c.Y - c.lift), topAlt = hy / c.s, w = ss((topAlt - 2500) / 14000), out = ss((c.n - 31.2) / 1.5), col = (y) => mix(mix(mix('#2a98ee', '#d6f2ff', clamp(y / hy) ** 1.3), airAt((hy - y) / c.s), w), '#04071c', out), ys = [...Array.from({ length: 9 }, (_, i) => (hy * i) / 8), ...AIR.map(([m]) => hy - m * c.s)].filter((y) => y >= 0 && y <= hy).sort((a, b) => a - b), q = g.createLinearGradient(0, 0, 0, hy); for (const y of ys) q.addColorStop(clamp(y / hy), rgba(col(y))); g.fillStyle = q; g.fillRect(-60, -60, 1200, hy + 90 + (c.n > 30 ? 900 : 0));
    if (c.n > 30) { g.fillStyle = '#04071c'; g.fillRect(-60, hy + 6, 1200, 2000 - hy); } if (c.n > 30.5) { g.globalAlpha = ss((c.n - 30.5) / 3); g.drawImage(pictures().deep, 0, 0); g.globalAlpha = 1; } if (topAlt > 5e4) for (const [x, y, r, f] of STARS) { const a = ss(((hy - y) / c.s - 5e4) / 4e4) * (0.55 + 0.45 * sin(t * 3 + f)); if (a <= 0.02 && c.n < 36) continue; g.globalAlpha = c.n >= 36 ? 0.55 + 0.45 * sin(t * 3 + f) : a; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } g.globalAlpha = 1;
  };
  const rimY = (c, x) => { const u = x - c.X; return c.Y - c.lift + (abs(u) < c.R ? c.R - sqrt(c.R * c.R - u * u) : 9999); };
  const edge = (g, c) => { g.beginPath(); if (c.R < 2400) { g.arc(c.X, c.Y - c.lift + c.R, c.R, 0, TAU); return; } for (let x = -60; x <= 1140; x += 40) g[x === -60 ? 'moveTo' : 'lineTo'](x, rimY(c, x)); g.lineTo(1140, 2000); g.lineTo(-60, 2000); g.closePath(); };
  const ground = (g, c) => {
    const y = c.Y - c.lift, far = ss((1000 / c.s - 400) / 9000), sea = ss((c.n - 28.3) / 2.6); g.save(); edge(g, c);
    if (c.n < 33.2) {
      const q = g.createLinearGradient(0, y, 0, 1920), col = (a, b, d) => rgba(mix(mix(a, b, far), d, sea)); q.addColorStop(0, col('#bfe59a', '#cfe6ee', '#e4f5ff')); q.addColorStop(0.16, col('#96d06c', '#a9d4a8', '#8fc8f2')); q.addColorStop(0.4, col('#6fbb51', '#7fbb80', '#4596e0')); q.addColorStop(1, col('#378743', '#478a63', '#1a5cb4')); g.fillStyle = q; g.fill(); g.clip();
      const j0 = floor(log2(18 / c.s)), j1 = floor(log2(1100 / c.s)), sq = clamp(c.lift / 900, 0.07, 0.3); for (let j = j1; j >= j0; j--) for (let i = 0; i < 12; i++) { const L = 2 ** j * c.s, w = L * (0.45 + 0.6 * rnd(j, i)), x = c.X + (i % 2 ? 1 : -1) * L * (0.25 + 0.5 * i + 0.7 * rnd(j, i + 20)), v = L * (rnd(j, i + 40) - 0.22) * 0.62; if (x - w > 1100 || x + w < -20 || y + 6 > c.Y + v || c.Y + v > 1960) continue; const a = ss((w - 14) / 26) * (1 - ss((w - 420) / 420)); if (a <= 0) continue; const pick = rnd(j, i + 60); g.fillStyle = rgba(mix(mix(pick < 0.5 ? '#2f7a3e' : '#dcf59a', pick < 0.4 ? '#3f7fbf' : '#e9d79a', far * 0.7), pick < 0.55 ? '#ffffff' : '#2f8a55', sea), (0.2 + 0.3 * sea) * a); g.beginPath(); g.ellipse(x, c.Y + v, w, w * sq, 0, 0, TAU); g.fill(); }
    } else g.clip();
    const on = ss((c.n - 32) / 1.1); if (on > 0) { g.globalAlpha = on; g.imageSmoothingQuality = 'high'; g.drawImage(pictures().globe, c.X - c.R, c.Y - c.lift, 2 * c.R, 2 * c.R); g.globalAlpha = 1; } g.restore();
    const glow = ss((c.n - 29.5) / 2.2); if (glow > 0) { g.save(); g.lineCap = 'butt'; for (const [w, a] of [[64, 0.1], [40, 0.14], [22, 0.22], [9, 0.6]]) { g.beginPath(); if (c.R < 2400) g.arc(c.X, y + c.R, c.R + w * 0.32 * min(1, c.R / 300 + 0.3), 0, TAU); else for (let x = -60; x <= 1140; x += 40) g[x === -60 ? 'moveTo' : 'lineTo'](x, rimY(c, x) - w * 0.32); g.strokeStyle = rgba(w > 10 ? '#58b4ff' : '#d9f3ff', a * glow); g.lineWidth = w * min(1, c.R / 300 + 0.3); g.stroke(); } g.restore(); }
  };
  const land = (g, c) => { // what grows and stands behind, as big as it really is there
    if (c.n < 12.4 || c.n > 30.5) return; const j0 = floor(log2(14 / c.s / 0.003)), j1 = floor(log2(300 / c.s / 0.003)), out = (1 - ss((c.n - 28.5) / 1.6)) * ss((c.n - 12.4) / 1), low = c.n < 17 ? 0.5 : 0.08; for (let j = j1; j >= j0; j--) { const s = 0.003 * 2 ** j; if (s < 0.4 || s > 2600) continue; for (let i = 0; i < 10; i++) { const z = s * (0.8 + 0.5 * rnd(j, i + 5)), Hh = z * c.s, sg = i % 2 ? 1 : -1, x = c.X + sg * Hh * (0.7 + 0.95 * i + 1.5 * rnd(j, i + 11)), y = c.Y - 6 - (c.lift - 12) * (low + (0.94 - low) * rnd(j, i + 17)), a = ss((Hh - 12) / 22) * (1 - ss((Hh - 150) / 150)) * 0.92 * out; if (a <= 0.02 || x < -200 || x > 1280) continue; drawLand(g, z, j * 31 + i, x, y, Hh, a); } }
  };
  const clouds = (g, c, t, front) => { if (1300 / c.s < 700 || c.n > 30.5) return; const on = ss((1300 / c.s - 700) / 900) * (1 - ss((c.n - 29.2) / 1.2)); for (let i = 0; i < 46; i++) { const near = i % 5 === 0; if (near !== front) continue; const z = 1000 + 1700 * rnd(i, 3), w = (900 + 2300 * rnd(i, 4)) * (near ? 0.7 : 1), wx = (i % 2 ? 1 : -1) * (420 * i + 700 * rnd(i, 5) + (near ? 900 : 300)), q = w * c.s, x = c.X + wx * c.s, y = c.Y - z * c.s; if (x < -q || x > 1080 + q || q < 12) continue; drawCloud(g, i, x, y, q, on * (near ? 0.85 : 0.95) * (1 - 0.6 * ss((q - 300) / 600))); } };
  const deck = (g, c, o) => { // planks that run towards you; o: how far the paper has moved on them
    if (3.8 * c.s < 6) return; const PW = 0.118, yb = -1.5 - o[1], yf = 1.5 - o[1], nearY = (x) => min(yf, (0.93 * c.D - x * c.v[0]) / c.v[1]), dist = (Tpx) => { const q = c.s * (-c.u[1] / cy - (Tpx * c.v[1]) / cy / F); return q > 1e-9 ? Tpx / q : 1e9; }, y0 = max(yb, -dist(c.Y + 60) / cy - 0.12 * c.D), y1 = min(yf, dist(-(1980 - c.Y)) / -cy + 0.12 * c.D), P4 = (xa, xb) => [scr(c, xa, yb, 0), scr(c, xb, yb, 0), scr(c, xb, nearY(xb), 0), scr(c, xa, nearY(xa), 0)];
    fill(g, P4(-16 * PW - o[0], 16 * PW - o[0]), '#5d3416'); g.lineCap = 'butt';
    for (let i = -16; i < 16; i++) {
      const xa = i * PW - o[0] + 0.0022, xb = xa + PW - 0.0044, p = P4(xa, xb), X = p.map((q) => q[0]); if (max(...X) < -30 || min(...X) > 1110) continue; const base = shade(pal.wood, -0.1 + 0.2 * rnd(i, 3)); fill(g, p, rgba(base)); if (c.n > 15) continue;
      [0.03, 0.0098, 0.0031, 0.001].forEach((sp, lv) => { const q = sp * c.s, a = ss((q - 7) / 12) * (1 - ss((q - 240) / 260)); if (a < 0.03) return; const cnt = floor((PW - 0.006) / sp); for (let m = 0; m < cnt; m++) { const x0 = xa + (m + 0.5 + 0.8 * (rnd(i * 37 + m, lv) - 0.5)) * sp, amp = sp * (0.25 + 0.5 * rnd(i * 41 + m, lv + 5)), k = 5 + 9 * rnd(i, lv + 9), pts = []; for (let e = 0; e <= 12; e++) { const y = lerp(y0, min(y1, nearY(x0)), e / 12); pts.push(scr(c, x0 + amp * sin(y * k + m), y, 0)); } if (pts.every((v) => v[0] < -20) || pts.every((v) => v[0] > 1100)) continue; line(g, pts, rgba(shade(base, rnd(i * 43 + m, lv + 2) < 0.65 ? -0.3 : 0.24), a * (0.3 + 0.35 * rnd(m, i))), clamp(q * 0.12, 1.4, 9)); } });
      for (const y of [-1.35, -0.62, 0.1, 0.82]) for (const x of [0.02, PW - 0.026]) { const q = scr(c, xa + x, y - o[1], 0), r = 0.0034 * c.s; if (r < 1.2 || r > 40 || q[0] < -40 || q[0] > 1120 || q[1] < -40 || q[1] > 1960) continue; g.fillStyle = '#4b2b13'; g.beginPath(); g.ellipse(q[0], q[1], r, r * max(0.12, c.v[2]), 0, 0, TAU); g.fill(); }
    }
  };

  // ---------- the things beside it: name, true height in metres, how far to the side (metres) ----------
  const BESIDE = (P.beside || [['mug', 0.095, -0.066], ['cat', 0.3, 0.165], ['person', 1.7, -1.02], ['house', 8, -9.6], ['liberty', 93, 64], ['burj', 828, -440], ['everest', 8849, 7600]]).map(([kind, h, x]) => ({ kind, h, x }));
  const mug = (g, x, y, h) => { g.save(); g.translate(x, y); g.scale(h, h); g.lineJoin = 'round'; for (const [w, col] of [[0.155, INK], [0.1, '#e5453b']]) { g.beginPath(); g.arc(-0.4, -0.53, 0.19, PI * 0.5, PI * 1.5); g.lineWidth = w; g.strokeStyle = col; g.stroke(); } g.beginPath(); g.moveTo(-0.42, -0.95); g.lineTo(0.42, -0.95); g.lineTo(0.4, -0.1); g.quadraticCurveTo(0.39, 0, 0.29, 0); g.lineTo(-0.29, 0); g.quadraticCurveTo(-0.39, 0, -0.4, -0.1); g.closePath(); const q = g.createLinearGradient(-0.42, 0, 0.42, 0); q.addColorStop(0, '#e5453b'); q.addColorStop(0.3, '#ff6a5c'); q.addColorStop(1, '#b92d2b'); g.lineWidth = 0.05; g.strokeStyle = INK; g.stroke(); g.fillStyle = q; g.fill(); g.fillStyle = '#fff4e0'; g.fillRect(-0.413, -0.6, 0.824, 0.17); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(-0.31, -0.88, 0.07, 0.72); g.beginPath(); g.ellipse(0, -0.95, 0.42, 0.045, 0, 0, TAU); g.lineWidth = 0.03; g.stroke(); g.fillStyle = '#ffb3a8'; g.fill(); g.beginPath(); g.ellipse(0, -0.945, 0.36, 0.032, 0, 0, TAU); g.fillStyle = '#4e2a17'; g.fill(); g.restore(); };
  // our house cat, 385 units tall when it sits, looks to the right. look = where the eyes go, tilt = the head, scared = big eyes, flat ears
  const ell = (g, x, y, rx, ry, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); };
  function cat(g, t, look, tilt, scared, lies) { // sitting on 0, 0, or lying down with its chin on its paws
    const c = '#ff9b3d', c2 = '#e0741c', cream = '#fff3df', ink = (w) => { g.lineWidth = w; g.strokeStyle = INK; g.stroke(); }, put = (col) => { g.fillStyle = col; g.fill(); }; g.save(); g.lineJoin = g.lineCap = 'round';
    if (lies) {
      g.beginPath(); g.moveTo(-120, -40); g.bezierCurveTo(-206, -44, -200, -150, -172 + 16 * sin(t * 5), -200 + 8 * cos(t * 5)); ink(43); g.lineWidth = 30; g.strokeStyle = c; g.stroke();
      g.beginPath(); g.moveTo(-112, 4); g.quadraticCurveTo(-170, 2, -162, -52); g.bezierCurveTo(-150, -124, -110, -168 - 26 * scared, -40, -168 - 30 * scared); g.bezierCurveTo(60, -168, 120, -96, 106, -36); g.quadraticCurveTo(100, 4, 62, 4); g.closePath(); ink(14); put(c); g.save(); g.clip(); g.strokeStyle = c2; g.lineWidth = 15; for (const [x, y] of [[-160, -96], [-166, -58], [-160, -22]]) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 30, y - 12, x + 52, y + 2); g.stroke(); } g.restore(); face(6, -104);
      for (const x of [-38, 48]) { ell(g, x, -12, 40, 21); ink(11); put(cream); for (const d of [-13, 11]) { g.beginPath(); g.moveTo(x + d, -8); g.lineTo(x + d + 2, 4); ink(5); } } g.restore(); return;
    }
    g.beginPath(); g.moveTo(-70, -30); g.bezierCurveTo(-190, -10, -185, -150, -150 + 26 * sin(t * 5), -215 + 10 * cos(t * 5)); ink(43); g.lineWidth = 30; g.strokeStyle = c; g.stroke();
    g.beginPath(); g.moveTo(-96, 0); g.bezierCurveTo(-128, -120, -70, -232, 14, -236); g.bezierCurveTo(88, -230, 104, -100, 92, 0); g.closePath(); ink(14); put(c); g.save(); g.clip(); ell(g, 52, -96, 50, 92, 0.12); put(cream); g.strokeStyle = c2; g.lineWidth = 15; for (const [x, y] of [[-104, -120], [-108, -78], [-100, -36]]) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 34, y - 10, x + 58, y + 4); g.stroke(); } g.restore();
    for (const [x, r] of [[22, 33], [76, 29]]) { ell(g, x, -13, r, 17); ink(11); put(cream); } face(26, -262); g.restore();
    function face(fx, fy) { g.save(); g.translate(fx, fy); g.rotate(tilt); for (const [x, a] of [[-52, -0.35], [48, 0.32]]) { g.save(); g.translate(x, -62 + 12 * scared); g.rotate(a * (1 + 2 * scared) + 0.05 * sin(t * 7 + x)); g.beginPath(); g.moveTo(-38, 26); g.lineTo(-4, -52); g.lineTo(36, 24); g.closePath(); ink(14); put(c); g.beginPath(); g.moveTo(-18, 18); g.lineTo(-3, -26); g.lineTo(18, 18); g.closePath(); put('#ff9fb2'); g.restore(); }
    ell(g, 0, 0, 104, 86); ink(14); put(c); g.save(); g.clip(); g.strokeStyle = c2; g.lineWidth = 13; for (const x of [-24, 4, 32]) { g.beginPath(); g.moveTo(x, -92); g.lineTo(x * 0.8 + 1, -52); g.stroke(); } for (const y of [-6, 20]) { g.beginPath(); g.moveTo(-112, y); g.lineTo(-74, y + 5); g.stroke(); } ell(g, 34, 42, 58, 38); put(cream); g.restore();
    for (const [x, rx] of [[-6, 27], [66, 23]]) { ell(g, x, -10, rx * (1 + 0.14 * scared), 29 + 6 * scared); ink(8); put('#eaff9a'); g.save(); g.clip(); ell(g, x + 3 + look[0] * 11, -10 + look[1] * 13, 14 - 5 * scared, 20 - 8 * scared); put(INK); ell(g, x + 8 + look[0] * 11, -18 + look[1] * 13, 5, 6); put('#ffffff'); g.restore(); }
    g.beginPath(); g.moveTo(32, 20); g.lineTo(54, 20); g.lineTo(43, 32); g.closePath(); ink(6); put('#ff7f96'); if (scared) { ell(g, 43, 55, 12, 15); ink(7); put('#7a2338'); } else { g.beginPath(); g.moveTo(43, 34); g.quadraticCurveTo(38, 52, 20, 46); g.moveTo(43, 34); g.quadraticCurveTo(50, 54, 70, 42); ink(7); } for (const [x, y, d] of [[4, 34, -1], [4, 46, -1], [82, 32, 1], [82, 44, 1]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + d * 74, y - 8 + (y - 38) * 1.2); ink(4.5); } g.restore(); }
  }
  // it watches the first fold, jumps out of its skin when the paper snaps, runs, and comes back for the last second of the film
  const watch = (g, t) => {
    const v = t < 3 ? t : t - DUR, w = v - T[1]; if (w > 0.6 || v < -1.12) return; const f = min(v, T[1] - 0.07), st = now(f < 0 ? f + DUR : f), c = camera(st.n), m = st.k === 1 ? parts(1, st.x, 1).shift : 0, x0 = scr(c, m - 0.127, -0.131, 0)[0], c0 = v < 0 ? c : camera(now(0).n), m0 = v < 0 ? m : parts(1, now(0).x, 1).shift, y0 = scr(c0, m0 - 0.127, -0.131, 0)[1] + 6, s = (0.78 * tall(c0, 0.3)) / 385, away = clamp((w - 0.22) / 0.3), come = v < 0 ? 1 - ease.out(clamp((v + 1.1) / 0.42)) : 0, sc = w > 0 ? 1 : 0;
    const x = x0 - 760 * come - 1050 * away ** 1.5, y = y0 - 44 * abs(sin(v * 15)) * clamp(come * 3) - (sc ? 24 * sin(PI * clamp(w / 0.2)) + 70 * sin(PI * away) : 0), tr = now(t); let tip = [860, 900]; if (tr.k === 1 && !sc) { const p = parts(1, tr.x, c.s), B = bend(p.w, p.h, tr.x ** 1.12, 0.9), q = B[B.length - 1]; tip = scr(c, q[0] + p.shift, 0, q[1]); }
    const dx = tip[0] - x, dy = tip[1] - (y - 104 * s), l = hypot(dx, dy) || 1; g.save(); g.fillStyle = `rgba(20,12,30,${0.3 * (1 - away)})`; ell(g, x + 6 * s, y0 + 4, 150 * s, 22 * s); g.fill(); g.translate(x, y); g.rotate(-0.12 * sin(PI * away)); g.scale(away > 0 ? -s : s, s * (1 + 0.1 * sc * sin(PI * clamp(w / 0.2)))); cat(g, t, sc ? [away ? 1 : 0.9, away ? 0 : 0.7] : [dx / l, dy / l], sc ? 0 : 0.1 * (dy / l), sc, true); g.restore();
    if (sc && !away) for (const a of [-3.3, -2.95, -0.2, 0.15]) { const p = clamp(w / 0.2), R = (178 + 40 * p) * s, L = 50 * s * (1 - 0.6 * p), at = (r) => [x + 6 * s + r * cos(a), y - 112 * s + r * sin(a)]; line(g, [at(R), at(R + L)], INK, 20); line(g, [at(R), at(R + L)], '#fff2a8', 10); }
    if (away > 0) for (const [q, len] of [[-150, 300], [-96, 380], [-40, 260]]) line(g, [[x + 190 * s, y + q * s], [x + (190 + len * (1 - 0.5 * away)) * s, y + q * s]], `rgba(255,248,225,${(0.8 * (1 - away)).toFixed(3)})`, 9);
  };
  const catBy = (g, c, t, x, h) => { // it looks up at the top of the stack and ducks when the flap comes over
    const s = now(t), low = s.k > 10 && s.k < 16 ? sin(PI * clamp(parts(s.k, s.x, c.s).th / (0.8 * PI))) : 0, dx = x - 0.07 * h - c.X, dy = c.Y - tall(c, high(c.n)) - (c.Y - 0.68 * h), l = hypot(dx, dy) || 1; g.translate(x, c.Y); g.scale(-h / 385, (h / 385) * (1 - 0.2 * low)); cat(g, t, [dx / l, dy / l], (0.3 * dy) / l, low > 0.4 ? 1 : 0);
  };
  const beside = (g, c, t, which) => { if (c.n < 7.9) return; for (const o of BESIDE) { const far = (THINGS[o.kind] || 0) > 2; if (which !== (far ? 'far' : o.x > 0 ? 'back' : 'front')) continue; const h = tall(c, o.h), x = c.X + (o.x + (o.kind === 'cat' ? 0.15 * (1 - ss((c.n - 10.25) / 0.4)) : 0)) * c.s; if (h < 9 || abs(x - 540) > 640 + h * (o.kind === 'mug' || o.kind === 'cat' ? 0.6 : (THINGS[o.kind] || 0.3) * 0.55)) continue; const a = ss((h - 9) / 14) * (1 - ss((h - 2600) / 1200)), w = (THINGS[o.kind] || (o.kind === 'cat' ? 0.55 : 0.3)) * h; if (a <= 0) continue; g.save(); g.globalAlpha = a; if (!far) { g.fillStyle = 'rgba(24,30,60,0.26)'; g.beginPath(); g.ellipse(x + 0.06 * w, c.Y + 2, 0.58 * w, max(2, 0.024 * h), 0, 0, TAU); g.fill(); } if (o.kind === 'mug') mug(g, x, c.Y, h); else if (o.kind === 'cat') catBy(g, c, t, x, h); else if (o.kind === 'person') drawPerson(g, x, c.Y, h, { top: '#ff7a1a', legs: '#2b3a7a', hair: '#3a2217', skin: '#d79a6c', arms: c.n > 14.4 ? 'up' : 'swing', w: max(1.6, min(7, h * 0.011)) }); else drawThing(g, o.kind, x, c.Y, h); g.restore(); } };
  const plane = (g, c) => { const [alt, n0, n1] = P.plane || [10700, 25.4, 28.7]; if (c.n < n0 || c.n > n1) return; const u = (c.n - n0) / (n1 - n0), x = lerp(-140, 470, u), y = c.Y - tall(c, alt), k = lerp(1.25, 0.5, u); g.save(); g.translate(x, y); g.scale(k, k); g.lineJoin = 'round'; const q = g.createLinearGradient(-420, 0, -60, 0); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(255,255,255,0.85)'); g.fillStyle = q; g.fillRect(-420, -5, 360, 5); g.fillRect(-420, 6, 360, 5);
    const body = new Path2D('M -78 -6 Q -70 -14 -40 -14 L 52 -14 Q 84 -12 92 0 Q 84 10 52 11 L -40 11 Q -70 9 -78 -6 Z'), fin = new Path2D('M -76 -8 L -96 -46 L -74 -46 L -42 -12 Z'), wing = new Path2D('M 14 0 L -34 44 L -12 44 L 40 4 Z'); for (const [w, col] of [[9, INK], [0, 0]]) for (const [p, f] of [[fin, '#ff5a4d'], [body, '#ffffff'], [wing, '#dfe8f6']]) { if (w) { g.strokeStyle = col; g.lineWidth = w; g.stroke(p); } else { g.fillStyle = f; g.fill(p); } } g.fillStyle = '#4aa8ee'; for (let i = 0; i < 7; i++) g.fillRect(-40 + i * 15, -7, 7, 7); g.restore(); };
  const border = (g, c) => { const y = c.Y - tall(c, SPACE), a = ss((c.n - 28.9) / 0.5) * (1 - ss((c.n - 31.6) / 1)); if (a <= 0 || y < -20) return; g.save(); g.globalAlpha = a; g.setLineDash([26, 18]); line(g, [[-20, y], [1100, y]], '#8fd6ff', 6); g.restore(); };

  // ---------- the Moon, asleep until fold 42 ----------
  const moonAt = (c) => { const d = tall(c, MOON), b = (P.moonAngle ?? 31) * DEG; return [c.X - d * sin(b), c.Y - d * cos(b), P.moonSize ?? 74, d]; };
  const orbit = (g, c, t) => { const [, , , d] = moonAt(c); if (d > 2100) return; g.save(); g.setLineDash([16, 15]); g.lineDashOffset = -t * 14; g.beginPath(); g.arc(c.X, c.Y, d, -PI / 2 - 0.95, -PI / 2 + 0.85); g.strokeStyle = `rgba(160,186,255,${(0.75 * ss((c.n - 40) / 0.8)).toFixed(3)})`; g.lineWidth = 4.5; g.stroke(); g.restore(); };
  const moon = (g, c, t, tip) => {
    const [x, y, r] = moonAt(c); if (y < -r * 2.5) return; const w = t - tc, up = w > 0 && t < tR1, jump = up ? 26 * Math.exp(-5 * w) * abs(sin(w * 16)) : 0, sp = up ? ease.back(clamp((w - 0.06) / 0.22)) : 0, breathe = up ? 0 : sin(t * 3.2), E = (a, b, rx, ry, col, rot = 0) => { g.fillStyle = col; g.beginPath(); g.ellipse(a * r, b * r, rx * r, ry * r, rot, 0, TAU); g.fill(); };
    g.save(); g.translate(x, y - jump); g.rotate(up ? 0.05 * sin(w * 30) * Math.exp(-4 * w) : -0.14 + 0.02 * breathe); g.lineJoin = g.lineCap = 'round'; const halo = g.createRadialGradient(0, 0, r * 0.9, 0, 0, r * 1.9); halo.addColorStop(0, 'rgba(255,240,190,0.34)'); halo.addColorStop(1, 'rgba(255,240,190,0)'); g.fillStyle = halo; g.fillRect(-2 * r, -2 * r, 4 * r, 4 * r);
    g.beginPath(); g.arc(0, 0, r, 0, TAU); g.strokeStyle = INK; g.lineWidth = 0.13 * r; g.stroke(); const q = g.createRadialGradient(-0.35 * r, -0.4 * r, 0.1 * r, 0, 0, r); q.addColorStop(0, '#fffbe6'); q.addColorStop(0.6, '#f6e3a6'); q.addColorStop(1, '#d2b36a'); g.fillStyle = q; g.fill(); for (const [a, b, s] of [[-0.62, 0.34, 0.13], [-0.36, 0.66, 0.1], [0.66, 0.4, 0.14], [0.1, 0.78, 0.08], [-0.7, -0.12, 0.08]]) { E(a, b, s, s * 0.86, '#dcc07a'); E(a + 0.02, b + 0.02, s * 0.72, s * 0.6, '#cdae66'); }
    const f = up ? 0.12 * sp : -0.04, ex = [-0.3 + f, 0.32 + f]; // the face turns towards the tower
    if (!up) { for (const a of ex) { g.beginPath(); g.arc(a * r, -0.06 * r, 0.17 * r, 0.18 * PI, 0.82 * PI); g.strokeStyle = INK; g.lineWidth = 0.075 * r; g.stroke(); } E(0.02 + f, 0.36, 0.09 + 0.025 * breathe, 0.08 + 0.03 * breathe, INK); E(-0.52, 0.22, 0.13, 0.08, 'rgba(255,120,110,0.45)'); E(0.52, 0.22, 0.13, 0.08, 'rgba(255,120,110,0.45)'); }
    else { const dx = tip[0] - x, dy = tip[1] - y, l = hypot(dx, dy) || 1, look = [dx / l, dy / l], shut = [1.18, 1.36].some((b) => abs(w - b - 0.04) < 0.05) ? 0.1 : 1; for (const a of ex) { g.beginPath(); g.ellipse(a * r, -0.08 * r, 0.23 * r * sp, 0.29 * r * sp * shut, 0, 0, TAU); g.fillStyle = '#ffffff'; g.fill(); g.strokeStyle = INK; g.lineWidth = 0.07 * r; g.stroke(); if (shut === 1) { E(a + 0.1 * look[0], -0.08 + 0.13 * look[1], 0.105 * sp, 0.12 * sp, INK); E(a + 0.1 * look[0] - 0.035, -0.12 + 0.13 * look[1], 0.035, 0.04, '#ffffff'); } line(g, [[(a - 0.15) * r, -0.52 * r], [(a + 0.15) * r, -0.56 * r]], INK, 0.07 * r); } E(0.02 + f, 0.45, 0.15 * sp, 0.21 * sp, INK); E(0.02 + f, 0.54, 0.09 * sp, 0.08 * sp, '#ff6f6a'); }
    const cap = up ? [0.1 * sp, -0.16 * sp - 0.9 * sin(clamp(w / 0.55) * PI), 0.22 * sp] : [0, 0, 0]; g.translate(cap[0] * r, cap[1] * r); g.rotate(cap[2]); g.beginPath(); g.moveTo(-0.86 * r, -0.44 * r); g.quadraticCurveTo(-0.6 * r, -1.35 * r, 0.25 * r, -1.42 * r); g.quadraticCurveTo(0.95 * r, -1.4 * r, 1.1 * r, (-0.86 + 0.03 * breathe) * r); g.quadraticCurveTo(0.7 * r, -1.12 * r, 0.62 * r, -0.72 * r); g.quadraticCurveTo(-0.1 * r, -1.0 * r, -0.86 * r, -0.44 * r); g.closePath(); g.strokeStyle = INK; g.lineWidth = 0.13 * r; g.stroke(); g.fillStyle = '#4b6bff'; g.fill(); g.save(); g.clip(); for (const a of [-0.5, -0.05, 0.42, 0.86]) { g.fillStyle = '#8fa6ff'; g.beginPath(); g.ellipse(a * r, -1.05 * r, 0.09 * r, 0.6 * r, 0.35, 0, TAU); g.fill(); } g.restore();
    line(g, [[-0.9 * r, -0.4 * r], [-0.1 * r, -0.86 * r], [0.68 * r, -0.66 * r]], INK, 0.3 * r); line(g, [[-0.9 * r, -0.4 * r], [-0.1 * r, -0.86 * r], [0.68 * r, -0.66 * r]], '#ffffff', 0.18 * r); g.beginPath(); g.arc(1.12 * r, -0.8 * r, 0.17 * r, 0, TAU); g.strokeStyle = INK; g.lineWidth = 0.12 * r; g.stroke(); g.fillStyle = '#ffffff'; g.fill(); g.restore();
    if (!up && c.n > 40.6) for (let i = 0; i < 3; i++) { const u = (t * 0.55 + i / 3) % 1, a = ss(u / 0.2) * (1 - ss((u - 0.7) / 0.3)); g.save(); g.globalAlpha = a; g.translate(x - r * (0.95 + 0.75 * u) + 7 * sin(u * 9 + i), y - r * (0.55 + 0.85 * u)); g.rotate(-0.25 + 0.2 * sin(u * 6)); extruded(g, 'Z', 0, 0, { size: 30 + 26 * u, color: '#cfe0ff', depth: 0.05, depthColor: INK, outline: 0.16, outlineColor: INK }); g.restore(); }
  };

  // ---------- the stack ----------
  const shadow = (g, c, pts, a, blur) => { g.save(); if (blur > 1) g.filter = `blur(${blur.toFixed(1)}px)`; fill(g, pts, `rgba(20,12,30,${a})`); g.restore(); };
  function paper(g, c, st, t) {
    const { k, x } = st, foot = (w, d, a) => { const o = min(26, 6 + 0.12 * tall(c, high(st.n))) / c.s, u = w / 2, v = d / 2; shadow(g, c, [[-u + o * 0.4, -v - o], [u + o * 1.6, -v - o], [u + o * 1.6, v + o * 0.5], [-u + o * 0.4, v + o * 0.5]].map((p) => scr(c, p[0], p[1], 0)), a, 9); };
    if (!k) { // at rest, or on the way back: any n, also between two folds
      const n = st.n, i = min(8, floor(n)), f = n - i, gm = (A) => A[i] * (A[i + 1] / A[i]) ** f, w = n < 9 ? gm(WX) : curve(wide, n) / c.s, d = n < 9 ? gm(WY) : lerp(0.0131 * c.s, 0.8 * curve(wide, n), ss(n - 9)) / c.s; if (n < 9) { foot(w, d, 0.42); const pt = (q, r, z) => scr(c, q, r, z); slab(g, pt, along(1), [[-w / 2, 0], [w / 2, 0], [w / 2, high(n)], [-w / 2, high(n)]], d, 1, n + 0.99); if (n < 0.9) doodle(g, c, pt, high(n), 1 - ss(n / 0.7)); return; } return noodle(g, c, high(n), w, d, sway(t));
    }
    if (k > 9 && parts(k, x, c.s).th < 0.045) { const i = k - 1; noodle(g, c, high(i), wide[i] / c.s, (k === 10 ? 0.0131 * c.s : 0.8 * wide[i]) / c.s, 0.012 * sin(t * 2.1) * (k === N ? 1 : 0)); return; } // nothing has moved yet: one solid block
    const p = parts(k, x, c.s), { e, f } = p.A, pt = (q, r, z) => scr(c, e[0] * (q + p.shift) + f[0] * r, e[1] * (q + p.shift) + f[1] * r, z);
    if (k < 9) { const L = p.w, q = [[-L, -p.d / 2], [0, -p.d / 2], [0, p.d / 2], [-L, p.d / 2]].map(([a, b]) => [a + p.shift, b]), o = 16 / c.s; shadow(g, c, q.map(([a, b], i) => scr(c, e[0] * a + f[0] * b + o * (i === 1 || i === 2 ? 0.8 : 0.3), e[1] * a + f[1] * b + o * (i > 1 ? 0.45 : -0.3), 0)), 0.45, 10); }
    if (k < 6) {
      const u = x ** 1.12, B = bend(p.w, p.h, u, [0, 0.9, 0.8, 0.66, 0.5, 0.34][k]), sh = B.map(([q, z]) => [q + z * 0.55, z * 0.3]), D2 = p.d / 2, side = (r) => sh.map(([q, m]) => pt(q, r + m * (f[1] ? -1 : 1), 0)); // the shadow of the flap on the wood
      g.save(); g.filter = 'blur(9px)'; g.beginPath(); const s0 = side(-D2), s1 = side(D2); for (let i = 1; i < s0.length; i++) { const Q = [s0[i - 1], s0[i], s1[i], s1[i - 1]]; if (area(Q) < 0) Q.reverse(); Q.forEach((v, j) => (j ? g.lineTo(v[0], v[1]) : g.moveTo(v[0], v[1]))); g.closePath(); } g.fillStyle = 'rgba(20,12,30,0.34)'; g.fill(); g.restore();
      slab(g, pt, p.A, p.keep, p.d, 0, k - 1); if (k === 1) doodle(g, c, pt, p.h, 1);
      g.save(); g.beginPath(); [[-p.w, -D2], [0, -D2], [0, D2], [-p.w, D2]].forEach(([a, b], i) => { const v = pt(a, b, p.h); g[i ? 'lineTo' : 'moveTo'](v[0], v[1]); }); g.closePath(); g.clip(); g.filter = 'blur(8px)'; g.beginPath(); const lo = B.filter((v) => v[0] < p.w * 0.5); for (const v of [lo.map(([q, z]) => pt(q + z * 0.3, -D2, p.h)), lo.map(([q, z]) => pt(q + z * 0.3, D2, p.h)).reverse()].flat()) g.lineTo(v[0], v[1]); g.closePath(); g.fillStyle = `rgba(40,50,96,${(0.3 * ss((u - 0.3) / 0.3)).toFixed(3)})`; g.fill(); g.restore(); // and on the half that stays
      flap(g, c, pt, p.A, B, p.h, p.d); return;
    }
    if (k > 8) smear(g, c, k, t, p, pt); slab(g, pt, p.A, p.keep, p.d, ss(x), k - 1); slab(g, pt, p.A, p.flap, p.d, ss(x), k - 1);
  }
  // where the flap was a moment ago
  function smear(g, c, k, t, p, pt) { const th0 = (() => { const y = clamp((t - 0.05 - T[k] + SW[k]) / SW[k]); return parts(k, y, c.s).th; })(); if (p.th - th0 < 0.05) return; const R = p.h, arc = (r) => Array.from({ length: 13 }, (_, i) => { const a = lerp(th0, p.th, i / 12); return pt(sin(a) * r, 0, p.h - cos(a) * r); }); for (const [r0, r1, a] of [[0.35, 1, 0.16], [0.7, 1, 0.2]]) fill(g, [...arc(R * r0), ...arc(R * r1).reverse()], `rgba(255,255,255,${a})`); }
  // the tower as something soft: it leans more and more towards its top. lean = the angle at the top
  const sway = (t) => { const w = t - tc; if (w < 0 || t >= tR1) return 0; const hit = 0.05 * Math.exp(-3 * w) * sin(w * 19), grow = ss((t - tWob) / 1.1), n = now(t).n; return hit + 0.62 * grow ** 1.5 * sin((t - tWob) * 13.5) * ss((n - 9) / 6) + 0.012 * sin(t * 2.1); };
  const spine = (H, lean, Q = 26) => { const out = [[0, 0, 0]]; let x = 0, z = 0; for (let i = 0; i < Q; i++) { const a = lean * ((i + 0.5) / Q) ** 1.3; x += (sin(a) * H) / Q; z += (cos(a) * H) / Q; out.push([x, z, lean * ((i + 1) / Q) ** 1.3]); } return out; };
  function noodle(g, c, H, w, d, lean) {
    const S = spine(H, lean), side = (s, r) => S.map(([x, z, a]) => scr(c, x + (s * w * cos(a)) / 2, r, z - (s * w * sin(a)) / 2)), r = d / 2, L = side(-1, r), R = side(1, r), Rb = side(1, -r), size = hypot(L[S.length - 1][0] - L[0][0], L[S.length - 1][1] - L[0][1]); g.lineJoin = 'round';
    const fr = [...L, ...[...R].reverse()], sd = [...R, ...[...Rb].reverse()]; line(g, sd, INK, LW * 2, true); line(g, fr, INK, LW * 2, true); fill(g, sd, lit(1, 0, 0)); fill(g, fr, lit(0, 1, 0)); const at = (A, f) => { const v = f * (S.length - 1), i = min(S.length - 2, floor(v)); return [lerp(A[i][0], A[i + 1][0], v - i), lerp(A[i][1], A[i + 1][1], v - i)]; }; layers(g, (f) => [at(L, f), at(R, f)], size, 1, 99); layers(g, (f) => [at(R, f), at(Rb, f)], size, 1, 99); line(g, sd, INK, LW * 0.55, true); line(g, fr, INK, LW * 0.55, true); return [(L[S.length - 1][0] + R[S.length - 1][0]) / 2, (L[S.length - 1][1] + R[S.length - 1][1]) / 2];
  }
  const tipAt = (c, t) => { const H = high(c.n), S = spine(H, sway(t)), e = S[S.length - 1]; return scr(c, e[0], 0, e[1]); };

  // ---------- words and numbers ----------
  const meas = canvas(8, 8).getContext('2d'), hookY = 1920 * ((preset.hook && preset.hook.y) ?? 0.08);
  const SAY = (P.says || [[23, 26.55, ['TALLER THAN', 'ANY BUILDING']], [27, 29.6, ['HIGHER THAN', 'MOUNT EVEREST']], [30, 34, ['THE TOP IS', 'IN SPACE']]]).map(([a, b, lines]) => [when(a) + 0.02, when(b), lines, [82, 118]]); SAY.push([T[41] + 0.12, tc - 0.02, TX.half || ['41 FOLDS', 'JUST PAST HALFWAY'], [92, 112]], [tc + 0.14, tR1 + (P.leave ?? 0.3), TX.end || ['42 FOLDS', 'PAST THE MOON!'], [104, 128]]); // the last frame runs into the first one by itself, so the banner goes before the question comes back
  let words = null; const laidOut = () => { if (words) return words; return (words = SAY.map(([a, b, lines, sizes]) => { let y = hookY; return { a, b, laid: lines.map((text, i) => { const f = fitFont(meas, text, 'Lilita', 400, sizes[i], 1080 * 0.86, 0.02); y += f.size * 0.8; const o = { text, size: f.size, w: f.w, y, color: i ? pal.gold : '#ffffff' }; y += f.size * 0.22 + 1920 * 0.008; return o; }) }; })); };
  const height = (n) => { const m = high(n), sig = (v) => (v < 9.95 ? v.toFixed(1) : round(v).toLocaleString('en-US')); return m < 0.00995 ? `${sig(m * 1000)} mm` : m < 0.995 ? `${sig(m * 100)} cm` : m < 995 ? `${sig(m)} m` : `${sig(m / 1000)} km`; };
  const CY = 1920 * (P.counterY ?? 0.744), counterBox = (n) => { meas.font = '800 158px Rubik'; const a = meas.measureText(String(n)).width; meas.font = '400 92px Lilita'; const b = meas.measureText(n === 1 ? 'FOLD' : 'FOLDS').width; meas.font = '800 84px Rubik'; const h = meas.measureText(height(n)).width; return { a, b, h, w: a + 20 + b }; };
  const counter = (g, n, since, gold) => {
    const q = counterBox(n), pop = 1 + 0.13 * Math.exp(-max(0, since) * 13), x0 = 540 - q.w / 2, write = (s, x, y, font, col, lw) => { g.font = font; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.lineWidth = lw; g.strokeStyle = '#0b1024'; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); };
    g.save(); g.translate(540, CY - 50); g.scale(pop, pop); g.translate(-540, -(CY - 50)); write(String(n), x0, CY, '800 158px Rubik', gold ? pal.gold : '#ffffff', 24); write(n === 1 ? 'FOLD' : 'FOLDS', x0 + q.a + 20, CY, '400 92px Lilita', gold ? pal.gold : '#ffffff', 20); write(height(n), 540 - q.h / 2, CY + 92, '800 84px Rubik', '#ffd23f', 18); g.restore();
  };

  // ---------- the run ----------
  let t = 0, nx = 0, climax = null; const events = [], curves = { air: [] };
  const turnSpeed = (v) => { const a = now(v), b = now(max(0, v - 1 / fps)); if (a.rew || b.rew) return clamp(abs(a.n - b.n) / 1.4) * 1.3; if (!a.k || a.k !== b.k) return 0; return clamp(((parts(a.k, a.x, 1).th - parts(a.k, b.x, 1).th) * fps) / 26); };
  const hash = (a, b) => rnd(a * 0.37 + 3, b);
  const shakeAt = (v) => { let s = v >= tc ? 24 * Math.exp(-6 * (v - tc)) : 0; for (let k = 1; k <= 41; k++) if (v >= T[k] && v - T[k] < 0.3) s = max(s, (1.5 + 4.5 * (k / 41) + (k === 41 ? 5 : 0)) * Math.exp(-16 * (v - T[k]))); if (v >= tR1 - 0.05) s = max(s, 9 * Math.exp(-12 * (v - tR1 + 0.05))); return s; };
  // the look at the Moon after fold 42: closer, then back again
  const push = (v) => { const a = ease.inOut(clamp((v - tc - 0.5) / 0.45)) * (1 - ease.inOut(clamp((v - tWob - 0.05) / 0.5))); return a; };

  return {
    get t() { return t; }, get count() { return now(t).done; }, get countAt() { return -9; }, get climax() { return climax; }, events, curves,
    step() { t += 1 / fps; while (nx < all.length && all[nx].t <= t + 1e-9) { const e = all[nx++]; events.push(e); if (e.type === 'climax') climax = tc; } curves.air.push(+turnSpeed(t).toFixed(4)); },
    checksum() { const s = now(t); return `${s.k}|${s.x.toFixed(6)}|${s.n.toFixed(6)}|${t.toFixed(5)}`; },
    // measured on the drawing itself: the pixels from the ground to the top of the stack against 0.1 mm x 2^n, and against the things beside it
    proof() {
      const rows = [], foot = (c) => scr(c, 0, 0, 0)[1], topOf = (n) => { if (!n) return high(0); const c = camera(n), p = parts(n, 1, c.s); return max(...p.flap.map((q) => q[1])); }; let off = 0, bad = 0; for (let n = 0; n <= N; n++) { const c = camera(n), drawn = foot(c) - scr(c, 0, 0, topOf(n))[1], should = tall(c, 0.0001 * 2 ** n); off = max(off, abs(drawn / should - 1)); if (n > 7 && n < 38 && abs(c.s * high(n) - TALL) > 1) bad++; }
      rows.push({ name: '0.1 mm x 2^n', ok: off < 1e-6 && !bad, detail: `the drawn stack after 0 to 42 folds is off by ${(100 * off).toFixed(5)}% at most; it stays ${TALL} px tall from fold 8 to 37` });
      for (const o of BESIDE) { let n = 0; while (high(n) <= o.h) n++; const c = camera(n), a = foot(c) - scr(c, 0, 0, topOf(n))[1], b = tall(c, o.h), x = c.X + o.x * c.s; rows.push({ name: o.kind, ok: abs((a / b) * (o.h / high(n)) - 1) < 0.005 && a > b && high(n - 1) <= o.h && x > -260 && x < 1340, detail: `${o.h} m; fold ${n - 1} is lower (${height(n - 1)}), fold ${n} is higher (${height(n)}): ${a.toFixed(0)} px against ${b.toFixed(0)} px` }); }
      const at = (h) => { let n = 0; while (high(n) <= h) n++; return n; }, c41 = camera(41), c42 = camera(42), q41 = (foot(c41) - scr(c41, 0, 0, topOf(41))[1]) / moonAt(c41)[3], q42 = (foot(c42) - scr(c42, 0, 0, topOf(42))[1]) / moonAt(c42)[3]; rows.push({ name: 'edge of space', ok: at(SPACE) === 30, detail: `100 km; fold 29 is ${height(29)}, fold 30 is ${height(30)}` });
      rows.push({ name: 'the Moon', ok: abs(q41 - high(41) / MOON) < 0.002 && abs(q42 - high(42) / MOON) < 0.002 && q41 > 0.5 && q41 < 0.6 && q42 > 1, detail: `384,400 km; on the drawing fold 41 (${height(41)}) is ${(100 * q41).toFixed(1)}% of the way, fold 42 (${height(42)}) is ${(100 * q42).toFixed(1)}%` });
      rows.push({ name: 'words', ok: SAY.length < 5 || (at(828) === 23 && at(8849) === 27), detail: 'taller than the tallest building from fold 23, higher than Everest from fold 27, in space from fold 30' }); return rows;
    },
    boxes(tt) { const n = now(tt).done, q = counterBox(n), w = max(q.w, q.h), out = [{ kind: 'counter', text: `${n} folds ${height(n)}`, x: (540 - w / 2) * K, y: (CY - 118) * K, w: w * K, h: 218 * K }]; for (const s of laidOut()) if (tt > s.a + 0.2 && tt < s.b - 0.08) for (const l of s.laid) out.push({ kind: 'text', text: l.text, x: (540 - l.w / 2) * K, y: (l.y - l.size * 0.8) * K, w: l.w * K, h: l.size * 1.1 * K }); return out; },
    draw(ctx) {
      const st = now(t), c = camera(st.n), g = ctx, sh = shakeAt(t), fr = round(t * fps), z = push(t), done = st.done; let o = drift[min(9, max(0, st.k ? st.k - 1 : 0))]; if (st.k && st.k < 10) { const { e } = along(st.k), m = parts(st.k, st.x, c.s).shift; o = [o[0] + e[0] * m, o[1] + e[1] * m]; } else if (!st.k) { const i = min(8, floor(min(st.n, 9))), f = clamp(st.n - i); o = [lerp(drift[i][0], drift[i + 1][0], f), lerp(drift[i][1], drift[i + 1][1], f)]; } else o = drift[9]; o = [-o[0], -o[1]];
      g.save(); g.scale(K, K); g.save(); g.translate((hash(fr, 1) - 0.5) * 2 * sh, (hash(fr, 2) - 0.5) * 2 * sh); g.lineJoin = 'round';
      if (z > 0) { const q = lerp(1, 1.95, z), [mx, my] = moonAt(c); g.translate(lerp(mx, 272, z), lerp(my, 830, z)); g.scale(q, q); g.translate(-mx, -my); }
      const open = c.Y - c.hz > -30 || st.n > 12; if (open) { sky(g, c, t); if (st.n > 40) orbit(g, c, t); beside(g, c, t, 'far'); clouds(g, c, t, false); if (st.n < 14) { g.globalAlpha = 1 - ss((st.n - 12) / 2); g.drawImage(pictures().soft, -20, c.Y - c.hz - 560, 1120, 720); g.globalAlpha = 1; } ground(g, c); } else { g.fillStyle = '#6fbb51'; g.fillRect(-60, -60, 1200, 2040); }
      if (st.n > 24 && st.n < 31) { g.save(); edge(g, c); g.clip(); g.globalAlpha = 0.3; beside(g, c, t, 'far'); g.restore(); } land(g, c); if (st.n < 17.5) deck(g, c, o);
      if (st.n < 11) { const a = 0.55 * (1 - ss((st.n - 8) / 3)), q = g.createRadialGradient(540, 1000, 330, 540, 1000, 1150); q.addColorStop(0, 'rgba(40,14,0,0)'); q.addColorStop(1, `rgba(40,14,0,${a})`); g.fillStyle = q; g.fillRect(-60, -60, 1200, 2040); }
      if (st.n < 2.5) watch(g, t); border(g, c); plane(g, c); beside(g, c, t, 'back'); if (st.n > 9) { const w = curve(wide, st.n); g.fillStyle = `rgba(16,20,48,${0.3 * (1 - ss((st.n - 31) / 2))})`; g.beginPath(); g.ellipse(c.X + 0.35 * w, c.Y + 3, w * 0.95, 9, 0, 0, TAU); g.fill(); }
      const tip = st.n > 40 ? (st.k === N ? scr(c, 0, 0, high(41)) : tipAt(c, t)) : [0, 0]; if (st.n > 39.2) moon(g, c, t, tip); paper(g, c, st, t); beside(g, c, t, 'front'); clouds(g, c, t, true);
      const last = st.k ? st.k - 1 : done, since = t - (T[last] ?? 9e9); if (!st.rew && last > 0 && since >= 0 && since < 0.16 && t < tR0) { const p = since / 0.16, y = c.Y - tall(c, high(max(0, last - 1))), w = (last < 9 ? 0.6 * WX[last] * c.s : wide[last] * 0.62) + 8, big = last === N ? 2.6 : last < 7 ? 1.2 : 1; if (last >= 5) for (const s of [-1, 1]) for (const a of [-0.5, 0, 0.5]) line(g, [[c.X + s * (w + 16 * p * big), y + a * 34 * big], [c.X + s * (w + (30 + 46 * sqrt(p)) * big), y + a * 74 * big]], rgba('#ffffff', 1 - p), 8 * big * (1 - 0.7 * p)); }
      if (t >= tc && t < tc + 0.3) { const y = c.Y - tall(c, high(41)), a = (1 - (t - tc) / 0.3) ** 1.4, q = g.createRadialGradient(c.X, y, 0, c.X, y, 720); q.addColorStop(0, `rgba(255,255,255,${(0.95 * a).toFixed(3)})`); q.addColorStop(0.25, `rgba(255,240,190,${(0.55 * a).toFixed(3)})`); q.addColorStop(1, 'rgba(255,220,140,0)'); g.fillStyle = q; g.fillRect(-60, -60, 1200, 2040); } g.restore();
      if (st.rew) { const v = clamp(abs(now(t).n - now(t + 1 / fps).n) / 1.2); if (v > 0.15) { g.save(); g.lineCap = 'round'; for (let i = 0; i < 26; i++) { const a = rnd(i, fr) * TAU, r0 = 520 + 260 * rnd(i, fr + 1), r1 = r0 + 260 + 420 * rnd(i, fr + 2); line(g, [[570 + r0 * cos(a), 900 + r0 * sin(a)], [570 + r1 * cos(a), 900 + r1 * sin(a)]], rgba('#ffffff', 0.4 * v), 3 + 6 * rnd(i, 9)); } g.restore(); } }
      counter(g, done, st.rew ? 9 : t - (T[done] ?? -9), t >= tc && t < tR0);
      for (const w of laidOut()) { if (t < w.a || t > w.b) continue; const s = ease.back((t - w.a) / 0.24), a = clamp((t - w.a) / 0.07) * clamp((w.b - t) / 0.08), my = (w.laid[0].y + w.laid[w.laid.length - 1].y) / 2; g.save(); g.globalAlpha = a; g.translate(540, my); g.scale(s, s); g.translate(-540, -my); w.laid.forEach((l, i) => extruded(g, l.text, 540, l.y, { size: l.size, color: l.color, depth: i ? 0.075 : 0.045, depthColor: rgba(shade(l.color, -0.62)), outline: 0.1, outlineColor: '#000000', spacing: 0.02 })); g.restore(); }
      g.restore();
    },
  };
}
