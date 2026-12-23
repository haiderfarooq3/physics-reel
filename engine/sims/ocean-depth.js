// ocean-depth: a steel ball drops off a boat and sinks to the deepest point there is. 1 pixel = 1 metre all the way down.
// Only the depths are to scale, the drawings are not (the screen says so). The water gets dark the way clear sea water does:
// red goes first, then green, then blue. At the end the camera pulls back up and shows where a real steel ball would be by now:
// that one sinks by the real physics (gravity, buoyancy in water that gets denser with depth, drag of a smooth sphere).
import { RNG } from '../core/rng.js';
import { rgba, mix, clamp, lerp, ease, canvas, shade, roundRect, extruded } from '../core/gfx.js';

const TAU = Math.PI * 2, FT = 1 / 0.3048, smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); }, comma = (n) => Math.round(n).toLocaleString('en-US'), mod = (a, n) => ((a % n) + n) % n;

// ---------- how fast a real ball sinks ----------
// density of sea water, UNESCO equation of state EOS-80: salt in psu, temperature in C, pressure in bar
const dens = (S, T, p) => {
  const r0 = 999.842594 + 6.793952e-2 * T - 9.09529e-3 * T ** 2 + 1.001685e-4 * T ** 3 - 1.120083e-6 * T ** 4 + 6.536332e-9 * T ** 5 + (0.824493 - 4.0899e-3 * T + 7.6438e-5 * T ** 2 - 8.2467e-7 * T ** 3 + 5.3875e-9 * T ** 4) * S + (-5.72466e-3 + 1.0227e-4 * T - 1.6546e-6 * T ** 2) * S ** 1.5 + 4.8314e-4 * S * S;
  const K0 = 19652.21 + 148.4206 * T - 2.327105 * T ** 2 + 1.360477e-2 * T ** 3 - 5.155288e-5 * T ** 4 + (54.6746 - 0.603459 * T + 1.09987e-2 * T ** 2 - 6.167e-5 * T ** 3) * S + (7.944e-2 + 1.6483e-2 * T - 5.3009e-4 * T ** 2) * S ** 1.5;
  const A = 3.239908 + 1.43713e-3 * T + 1.16092e-4 * T ** 2 - 5.77905e-7 * T ** 3 + (2.2838e-3 - 1.0981e-5 * T - 1.6078e-6 * T ** 2) * S + 1.91075e-4 * S ** 1.5, B = 8.50935e-5 - 6.12293e-6 * T + 5.2787e-8 * T ** 2 + (-9.9348e-7 + 2.0816e-8 * T + 9.1697e-10 * T ** 2) * S;
  return r0 / (1 - p / (K0 + A * p + B * p * p));
};
const visc = (T, S) => { const s = S / 1000, w = 4.2844e-5 + 1 / (0.157 * (T + 64.993) ** 2 - 91.296), A = 1.541 + 1.998e-2 * T - 9.52e-5 * T * T, B = 7.974 - 7.561e-2 * T + 4.724e-4 * T * T; return w * (1 + A * s + B * s * s); }; // Sharqawy, Lienhard and Zubair (2010)
const drag = (Re) => (24 / Re) * (1 + 0.15 * Re ** 0.681) + 0.407 / (1 + 8710 / Re); // a smooth sphere: Brown and Lawler (2003)
const known = new Map();
function sinking(R, H) { // where the real ball is after t seconds, and when it lands
  const key = JSON.stringify([R, H]); if (known.has(key)) return known.get(key);
  const temp = (z) => { const T = R.temp; for (let i = 1; i < T.length; i++) if (z <= T[i][0]) return lerp(T[i - 1][1], T[i][1], (z - T[i - 1][0]) / (T[i][0] - T[i - 1][0])); return T[T.length - 1][1]; };
  const q = Math.sin((R.lat * Math.PI) / 180) ** 2, g0 = 9.780318 * (1 + (5.2788e-3 + 2.36e-5 * q) * q), rows = [], pass = R.marks.map(() => 0); let z = -R.from, v = 0, t = 0, p = 0, n = 0, m = 0, rho = 0;
  while (z < H) {
    const dt = t < 60 ? 0.002 : 0.05; if (t < 60 && n++ % 25 === 0) rows.push(z); const g = g0 + 1.092e-5 * p; let a = g;
    if (z >= 0) { const T = temp(z); rho = dens(R.salt, T, p); const Re = Math.max(1, (rho * v * R.size) / visc(T, R.salt)); a = (g * (R.steel - rho) - (0.75 * drag(Re) * rho * v * v) / R.size) / (R.steel + 0.5 * rho); p += (rho * g * v * dt) / 1e5; }
    v += a * dt; z += v * dt; t += dt; while (m < R.marks.length && z >= R.marks[m]) pass[m++] = t;
  }
  const o = { total: t, speed: H / t, last: v, rho, bar: p, pass, at: (s) => { const k = clamp(s, 0, 59.9) / 0.05, i = Math.floor(k); return Math.max(0, lerp(rows[i], rows[Math.min(rows.length - 1, i + 1)], k - i)); } }; known.set(key, o); return o;
}

// a smooth curve through [t, value] points that never overshoots them
function through(K, s0) {
  const n = K.length, h = [], m = [], s = []; for (let i = 0; i < n - 1; i++) { h[i] = K[i + 1][0] - K[i][0]; m[i] = (K[i + 1][1] - K[i][1]) / h[i]; } s[0] = s0 ?? m[0]; s[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) s[i] = m[i - 1] * m[i] <= 0 ? 0 : (3 * (h[i - 1] + h[i])) / ((2 * h[i] + h[i - 1]) / m[i - 1] + (h[i] + 2 * h[i - 1]) / m[i]);
  return (t) => { let i = 0; while (i < n - 2 && t > K[i + 1][0]) i++; const u = (t - K[i][0]) / h[i], a = u * u * (3 - 2 * u); return K[i][1] * (1 - a) + K[i + 1][1] * a + h[i] * (u * (1 - u) * (1 - u) * s[i] + u * u * (u - 1) * s[i + 1]); };
}

// ---------- drawing helpers ----------
function noise(seed) { // smooth noise in 3D, 0 to 1
  const r = RNG(seed), p = Array.from({ length: 256 }, (_, i) => i), V = Float32Array.from(p, () => r()); for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  const Q = Uint8Array.from({ length: 512 }, (_, i) => p[i & 255]), f = (t) => t * t * (3 - 2 * t);
  const one = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = f(x - X), v = f(y - Y), w = f(z - Z), h = (i, j, k) => V[Q[Q[Q[(X + i) & 255] + ((Y + j) & 255)] + ((Z + k) & 255)]]; return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), u), lerp(h(0, 1, 0), h(1, 1, 0), u), v), lerp(lerp(h(0, 0, 1), h(1, 0, 1), u), lerp(h(0, 1, 1), h(1, 1, 1), u), v), w); };
  return (x, y, z, n = 4) => { let s = 0, a = 1, t = 0; for (let i = 0; i < n; i++) { s += a * one(x, y, z); t += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 3.7; z = z * 2.03 + 9.2; } return s / t; };
}
const fade = (g, S) => { for (const [o, c, a = 1] of S) g.addColorStop(o, rgba(c, a)); return g; }, lin = (x, a, b, c, d, ...S) => fade(x.createLinearGradient(a, b, c, d), S), rad = (x, a, b, r, ...S) => fade(x.createRadialGradient(a, b, 0, a, b, r), S);
const glow = (r, ...S) => { const c = canvas(r * 2, r * 2), x = c.getContext('2d'); x.fillStyle = rad(x, r, r, r, ...S); x.fillRect(0, 0, r * 2, r * 2); return c; };
const Q = 2, pic = (w, h, paint) => { const c = canvas(w * Q, h * Q), x = c.getContext('2d'); x.scale(Q, Q); paint(x, w, h); return { c, w, h }; };
const curve = (x, P, close = true) => { const n = P.length, g = (i) => (close ? P[(i + n) % n] : P[clamp(i, 0, n - 1)]); x.moveTo(P[0][0], P[0][1]); for (let i = 0; i < (close ? n : n - 1); i++) { const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); x.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]); } if (close) x.closePath(); };
const blob = (x, fill, P) => { x.beginPath(); curve(x, P); x.fillStyle = fill; x.fill(); }, poly = (x, fill, P) => { x.beginPath(); P.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fillStyle = fill; x.fill(); };
const wire = (x, col, w, P, soft = false) => { x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); if (soft) curve(x, P, false); else P.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); };
const disc = (x, fill, a, b, r) => { x.fillStyle = fill; x.beginPath(); x.arc(a, b, r, 0, TAU); x.fill(); }, box = (x, fill, a, b, w, h, r = 4) => { roundRect(x, a, b, w, h, r); x.fillStyle = fill; x.fill(); };
// an animal that swims: its picture in thin upright slices, the tail swings, the head hardly moves
const swim = (ctx, p, x, y, k, amp, ph) => { const n = 60, w = p.w / n; for (let i = 0; i < n; i++) { const u = i / (n - 1); ctx.drawImage(p.c, i * w * Q, 0, w * Q, p.h * Q, x + i * w * k, y + amp * (0.06 + u * u) * Math.sin(ph - u * 3) * k, w * k + 0.7, p.h * k); } };

// ---------- pictures ----------
const BOAT = { w: 640, h: 330, x: 30, y: 266 }; // the end of its crane is at x, the water at y
function paintBoat(x) {
  const deck = 200, o1 = '#ff9a2b', o2 = '#c9630f';
  // bridge and deckhouse
  box(x, lin(x, 0, 140, 0, deck, [0, '#ffffff'], [1, '#cfdcea']), 296, 140, 200, 62, 6); box(x, lin(x, 0, 94, 0, 142, [0, '#ffffff'], [1, '#dbe6f1']), 336, 94, 132, 50, 7); box(x, '#9fb4c9', 328, 90, 148, 7, 3); box(x, '#9fb4c9', 288, 136, 214, 7, 3);
  box(x, lin(x, 0, 104, 0, 126, [0, '#11304f'], [1, '#3f7fb8']), 344, 105, 116, 21, 5); x.fillStyle = 'rgba(255,255,255,0.35)'; for (const a of [352, 392, 432]) poly(x, 'rgba(255,255,255,0.28)', [[a, 105], [a + 9, 105], [a + 1, 126], [a - 8, 126]]); for (const a of [372, 402, 432]) box(x, '#f2f7fc', a, 104, 3, 23, 0);
  for (let i = 0; i < 5; i++) { disc(x, '#7c94ad', 322 + i * 38, 170, 10); disc(x, '#ffe39a', 322 + i * 38, 170, 7.4); }
  wire(x, '#e8eef5', 6, [[404, 92], [404, 30]]); wire(x, '#e8eef5', 4, [[384, 52], [424, 52]]); box(x, '#33485f', 386, 36, 36, 8, 4); disc(x, '#ffffff', 446, 82, 11); wire(x, '#e8eef5', 2.5, [[366, 92], [360, 44]]); disc(x, '#ff5748', 404, 28, 4);
  box(x, lin(x, 252, 0, 288, 0, [0, '#ffb04a'], [1, '#e0730f']), 252, 122, 34, 80, 5); box(x, '#ffffff', 252, 138, 34, 12, 0); box(x, '#22303f', 250, 118, 38, 8, 3);
  // hull
  x.beginPath(); x.moveTo(126, deck - 4); x.lineTo(480, deck - 4); x.quadraticCurveTo(566, deck - 8, 628, deck - 50); x.quadraticCurveTo(606, 246, 556, 296); x.lineTo(172, 296); x.quadraticCurveTo(138, 284, 126, deck - 4); x.closePath(); x.save(); x.clip();
  x.fillStyle = lin(x, 0, deck - 40, 0, 296, [0, '#3a76c4'], [0.5, '#1d4788'], [1, '#0f2a57']); x.fillRect(100, 100, 540, 200); x.fillStyle = '#d3452f'; x.fillRect(100, 262, 540, 40); x.fillStyle = '#ffffff'; x.fillRect(100, 256, 540, 6); poly(x, '#ffffff', [[126, 203], [480, 203], [566, 199], [628, 157], [626, 166], [566, 209], [480, 213], [126, 213]]); x.restore();
  for (let i = 0; i < 7; i++) { disc(x, '#0c2146', 196 + i * 46, 232, 7); disc(x, '#a9d4f5', 196 + i * 46, 232, 4.6); }
  // rail, crate, winch
  for (let a = 138; a <= 244; a += 15) wire(x, '#eef4fa', 2.4, [[a, deck - 5], [a, deck - 26]]); wire(x, '#eef4fa', 2.4, [[136, deck - 26], [246, deck - 26]]); wire(x, '#eef4fa', 1.8, [[136, deck - 15], [246, deck - 15]]); for (let a = 512; a <= 600; a += 18) wire(x, '#eef4fa', 2.4, [[a, deck - 8 - (a - 512) * 0.2], [a, deck - 28 - (a - 512) * 0.24]]); wire(x, '#eef4fa', 2.4, [[510, deck - 28], [606, deck - 52]]);
  box(x, '#f4c542', 204, deck - 30, 36, 26, 3); box(x, '#c99718', 204, deck - 19, 36, 4, 0);
  // the crane
  wire(x, o2, 15, [[168, deck - 6], [168, 128]]); wire(x, o1, 9, [[166, deck - 6], [166, 128]]); wire(x, '#8da2b8', 6, [[168, 172], [108, 116]]); wire(x, o2, 15, [[172, 128], [BOAT.x + 2, 104]]); wire(x, o1, 9, [[172, 126], [BOAT.x + 2, 102]]); disc(x, '#33485f', 170, 128, 10); disc(x, '#dfe8f2', 170, 128, 4); disc(x, '#33485f', BOAT.x + 2, 106, 9); disc(x, '#dfe8f2', BOAT.x + 2, 106, 3.6);
}
const WHALE = { w: 540, h: 210, y: 112 };
function paintWhale(x) { // a Cuvier's beaked whale: a stout body, a short beak, a small fin far back, a pale head, scars
  const body = [[14, 118], [30, 104], [58, 92], [92, 74], [140, 60], [210, 52], [290, 54], [366, 70], [430, 90], [486, 106], [486, 118], [430, 130], [366, 148], [290, 162], [210, 166], [140, 158], [88, 144], [50, 134], [26, 128]];
  blob(x, lin(x, 0, 60, 0, 150, [0, '#7d6d60'], [1, '#5d5047']), [[352, 74], [384, 34], [398, 44], [402, 84]]); poly(x, lin(x, 480, 70, 530, 150, [0, '#8d7c6d'], [1, '#5d5047']), [[476, 108], [500, 92], [532, 66], [524, 96], [518, 111], [526, 128], [536, 158], [502, 132], [476, 117]]);
  x.save(); x.beginPath(); curve(x, body); x.clip(); x.fillStyle = lin(x, 0, 50, 0, 168, [0, '#8b7a6b'], [0.42, '#a08e7e'], [0.75, '#c3b2a0'], [1, '#d9cbbb']); x.fillRect(0, 0, 540, 210); x.fillStyle = rad(x, 62, 100, 128, [0, '#fbf3e8', 0.95], [0.5, '#efe3d3', 0.7], [1, '#efe3d3', 0]); x.fillRect(0, 0, 540, 210);
  const r = RNG(5); for (let i = 0; i < 26; i++) { const a = r.range(110, 440), b = r.range(66, 140), l = r.range(20, 70), q = r.range(-0.5, 0.5); wire(x, `rgba(255,248,236,${r.range(0.18, 0.5).toFixed(2)})`, r.range(1, 2.2), [[a, b], [a + l * 0.5, b + q * 16 - 3], [a + l, b + q * 30]], true); } for (let i = 0; i < 16; i++) { x.fillStyle = 'rgba(255,250,240,0.4)'; x.beginPath(); x.ellipse(r.range(130, 420), r.range(110, 152), r.range(3, 7), r.range(2, 4), 0.3, 0, TAU); x.fill(); }
  x.fillStyle = lin(x, 0, 46, 0, 84, [0, '#ffffff', 0.28], [1, '#ffffff', 0]); x.fillRect(0, 0, 540, 210); x.fillStyle = rad(x, 106, 106, 24, [0, '#4a3c33', 0.65], [1, '#4a3c33', 0]); x.fillRect(70, 70, 80, 80); x.restore();
  wire(x, 'rgba(70,54,44,0.8)', 3, [[17, 120], [44, 121], [68, 116], [80, 108]], true); disc(x, '#160f0c', 106, 106, 6.4); disc(x, '#ffffff', 104, 104, 2); blob(x, lin(x, 150, 140, 200, 196, [0, '#94836f'], [1, '#5d5047']), [[152, 146], [184, 150], [214, 176], [216, 190], [196, 188], [164, 166]]);
}
const WRECK = { w: 640, h: 380, y: 270 }; // the sea bed is at y
function paintWreck(x) { // the front half of the ship, nose first in the mud
  const r = RNG(12), top = (a) => (a < 210 ? 84 + (a - 40) * 0.07 : a < 236 ? 96 + (a - 210) * 1 : 122 + (a - 236) * 0.2), rust = '#c0642c';
  x.save(); x.beginPath(); x.moveTo(36, 82); x.lineTo(210, 96); x.lineTo(236, 122); x.lineTo(520, 180); for (const [a, b] of [[528, 200], [516, 214], [534, 232], [520, 250], [540, 290]]) x.lineTo(a, b); x.lineTo(60, 300); x.quadraticCurveTo(44, 200, 36, 82); x.closePath(); x.clip();
  x.fillStyle = lin(x, 0, 80, 0, 290, [0, '#8a5638'], [0.35, '#6d412b'], [0.7, '#4f3127'], [1, '#33241f']); x.fillRect(0, 0, 640, 380); for (let i = 0; i < 46; i++) { const a = r.range(30, 540), b = r.range(90, 260); x.fillStyle = rad(x, a, b, r.range(16, 54), [0, r.pick(['#4c7470', '#9a5a33', '#2e2422', '#a9693f']), 0.34], [1, '#4c7470', 0]); x.fillRect(0, 0, 640, 380); }
  for (let i = 1; i < 5; i++) wire(x, 'rgba(20,12,10,0.35)', 1.6, [[36, 82 + i * 30], [236, 100 + i * 31], [540, 176 + i * 27]]); for (let a = 60; a < 540; a += 44) wire(x, 'rgba(20,12,10,0.22)', 1.4, [[a, top(a)], [a + 6, 300]]);
  for (const [row, off] of [[34, 0], [66, 12]]) for (let a = 92 + off; a < 505; a += 25) { const b = top(a) + row + (a > 236 ? 4 : 0); disc(x, '#a3714d', a, b, 5.2); disc(x, '#120c0c', a, b, 3.6); }
  for (let i = 0; i < 150; i++) { const a = r.range(34, 536), b = r() < 0.5 ? top(a) : r.range(110, 210), l = r.range(12, 62) * (r() < 0.2 ? 1.5 : 1); x.fillStyle = lin(x, 0, b, 0, b + l, [0, r.pick([rust, '#a9532a', '#d98a4a', '#8f4a2a']), 0.85], [1, '#6b3620', 0]); x.beginPath(); x.moveTo(a - r.range(1.5, 3.6), b); x.lineTo(a + r.range(1.5, 3.6), b); x.lineTo(a + r.range(-0.6, 0.6), b + l); x.fill(); } x.restore();
  // deck edge, rail, bridge, fallen mast, anchor
  wire(x, '#b97a52', 6, [[34, 82], [210, 96], [236, 122], [520, 180]]); for (let a = 40; a < 206; a += 12) if (a !== 100 && a !== 172) wire(x, '#cf9a72', 2.2, [[a, 82 + (a - 36) * 0.08], [a + (a > 150 ? 3 : 0), 62 + (a - 36) * 0.08]]); for (const h of [19, 10]) { wire(x, '#cf9a72', 2, [[36, 82 - h], [96, 87 - h]]); wire(x, '#cf9a72', 2, [[108, 88 - h], [206, 96 - h]]); } for (const a of [52, 88, 124, 152]) wire(x, rust, 2.4, [[a, 64 + (a - 36) * 0.08], [a - 1, 78 + (a - 36) * 0.08]]);
  for (const [a, b, w, h] of [[338, 104, 128, 42], [366, 76, 72, 32]]) { box(x, lin(x, 0, b, 0, b + h, [0, '#a9b3a6'], [1, '#5f6a62']), a, b, w, h, 3); for (let i = 0; i < Math.floor(w / 20); i++) box(x, '#141414', a + 9 + i * 19, b + 9, 10, 12, 2); for (let i = 0; i < w / 9; i++) { const q = a + i * 9 + r.range(0, 5); x.fillStyle = lin(x, 0, b, 0, b + r.range(12, 30), [0, rust, 0.9], [1, rust, 0]); x.fillRect(q, b, 3, 30); } }
  wire(x, '#7c452c', 11, [[262, 124], [330, 92], [420, 58]]); wire(x, '#c17a4e', 4, [[262, 121], [330, 89], [420, 55]]); wire(x, '#c98d63', 3, [[112, 86], [112, 60], [130, 60]]); disc(x, '#1a100d', 70, 122, 9); wire(x, '#3a241b', 7, [[70, 122], [70, 152]]); wire(x, '#3a241b', 6, [[56, 142], [60, 156], [70, 160], [80, 156], [84, 142]], true);
  // the mud it stands in
  x.beginPath(); x.moveTo(0, 292); curve(x, [[0, 292], [22, 276], [52, 262], [110, 270], [220, 276], [340, 270], [460, 276], [560, 268], [640, 272]], false); x.lineTo(640, 380); x.lineTo(0, 380); x.closePath(); x.fillStyle = lin(x, 0, 262, 0, 372, [0, '#b8ad92'], [0.3, '#8e846c'], [1, '#4b4438', 0]); x.fill(); x.globalCompositeOperation = 'destination-out'; x.fillStyle = lin(x, 0, 0, 46, 0, [0, '#000000', 1], [1, '#000000', 0]); x.fillRect(0, 250, 46, 130); x.globalCompositeOperation = 'source-over';
}
const FISH = { w: 320, h: 170, y: 86 };
function paintFish(x) { // a snailfish: soft, pale, a big round head, a long tail
  blob(x, lin(x, 60, 0, 316, 0, [0, '#ffd9d6', 0.5], [1, '#ffd9d6', 0.25]), [[96, 44], [150, 34], [220, 48], [292, 72], [316, 84], [292, 96], [220, 116], [150, 134], [96, 128]]);
  const B = [[16, 92], [20, 70], [38, 48], [70, 36], [108, 38], [150, 52], [205, 66], [262, 78], [312, 84], [262, 92], [205, 102], [150, 116], [110, 130], [70, 132], [36, 120], [20, 106]]; x.save(); x.beginPath(); curve(x, B); x.clip(); x.fillStyle = lin(x, 0, 34, 0, 134, [0, '#fff1ee'], [0.5, '#fbd0cf'], [1, '#ffe9e4']); x.fillRect(0, 0, 320, 170); x.fillStyle = rad(x, 122, 96, 40, [0, '#e4737c', 0.62], [0.6, '#ee9a9c', 0.35], [1, '#ee9a9c', 0]); x.fillRect(60, 40, 140, 110); wire(x, 'rgba(236,140,146,0.35)', 5, [[104, 76], [170, 80], [250, 84], [306, 85]], true); x.fillStyle = lin(x, 0, 34, 0, 60, [0, '#ffffff', 0.75], [1, '#ffffff', 0]); x.fillRect(0, 0, 320, 70); x.restore();
  wire(x, 'rgba(196,96,104,0.75)', 3, [[21, 101], [32, 109], [46, 111], [58, 106]], true); disc(x, '#ffffff', 52, 74, 11); disc(x, '#1c1216', 50, 75, 8); disc(x, '#ffffff', 47, 71, 3); x.fillStyle = 'rgba(240,120,130,0.45)'; x.beginPath(); x.ellipse(66, 98, 9, 5.5, 0, 0, TAU); x.fill(); wire(x, 'rgba(206,112,118,0.5)', 2.4, [[92, 62], [98, 80], [94, 100]], true);
  blob(x, 'rgba(255,214,212,0.9)', [[98, 100], [124, 96], [150, 112], [158, 134], [140, 150], [120, 146], [102, 126]]); for (const [a, b] of [[146, 126], [144, 138], [132, 146], [120, 142]]) wire(x, 'rgba(226,130,136,0.55)', 1.8, [[106, 108], [a, b]]);
}
function paintDiver(x, wave = 0) { // drawn live: he waves. The origin is his chest, he looks to the left
  const suit = '#27303c', trim = '#ff8a1f', leg = (a, b, c, k) => { wire(x, k, 25, [a, b]); wire(x, k, 20, [b, c]); }, fin = (a, b, q) => { x.save(); x.translate(a, b); x.rotate(q); poly(x, '#e2b400', [[-6, -9], [58, -17], [66, 0], [58, 17], [-6, 9]]); poly(x, '#ffd52e', [[-6, -9], [58, -17], [62, -6], [-6, 0]]); for (const e of [-9, 0, 9]) wire(x, 'rgba(120,90,0,0.5)', 2, [[8, e * 0.5], [56, e]]); x.restore(); };
  fin(150, 34, 0.42); leg([62, 14], [106, 30], [146, 34], '#1b222b'); fin(152, 2, -0.12); leg([62, 8], [108, 4], [148, 2], suit);
  box(x, lin(x, 0, -48, 0, -14, [0, '#ffe27a'], [0.5, '#f0b51c'], [1, '#a97503']), -22, -46, 88, 28, 13); box(x, '#4a5768', -34, -38, 14, 11, 3); box(x, '#39424e', 2, -47, 7, 30, 2); box(x, '#39424e', 38, -47, 7, 30, 2);
  wire(x, suit, 46, [[-12, 0], [58, 10]]); wire(x, trim, 9, [[-14, 16], [58, 26]]); wire(x, 'rgba(255,255,255,0.14)', 8, [[-14, -14], [54, -4]]);
  wire(x, '#1b222b', 17, [[-14, 8], [-40, 38], [-66, 30]]); wire(x, '#ffd52e', 13, [[-70, 28], [-92, 24]]); disc(x, '#fffbe0', -98, 23, 7);
  const q = -2.2 + wave * 0.32, ex = -16 + 34 * Math.cos(-2.5), ey = -10 + 34 * Math.sin(-2.5); wire(x, suit, 17, [[-16, -8], [ex, ey], [ex + 32 * Math.cos(q), ey + 32 * Math.sin(q)]]); disc(x, '#f0c39a', ex + 38 * Math.cos(q), ey + 38 * Math.sin(q), 8.5);
  disc(x, suit, -44, -14, 25); disc(x, '#f0c39a', -54, -10, 15); box(x, '#10161d', -76, -27, 34, 22, 8); box(x, lin(x, -74, -25, -46, -8, [0, '#d9f6ff'], [0.5, '#6cc7ea'], [1, '#2e86b4']), -73, -24, 27, 16, 6); box(x, '#59677a', -74, -3, 17, 13, 5); wire(x, '#12181f', 5, [[-60, 6], [-36, 26], [-10, 0], [-24, -32]], true);
}
function paintPeak(w, h, seed) { // a snowy mountain with its top down: a small landscape in 3D (three ridges, rough rock), seen from the side and lit from the left
  const n = Math.round(w / 2), T = new Float32Array(n * n), N = noise(seed), c = canvas(w, h), x = c.getContext('2d'), img = x.createImageData(w, h), D = img.data, ridge = (a, b) => { let s = 0, k = 0.5, f = 1; for (let i = 0; i < 6; i++) { const v = 1 - Math.abs(2 * N(a * f + i * 7.3, b * f + i * 3.1, 2.5 + i, 1) - 1); s += k * v * v; k *= 0.44; f *= 2.07; } return s; };
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) { const a = (i / (n - 1)) * 2 - 1, b = (j / (n - 1)) * 2 - 1, r = Math.hypot(a, b * 0.9), q = Math.atan2(b, a) + 0.5 * (N(a * 2 + 5, b * 2 + 5, 1, 2) - 0.5), face = Math.abs(Math.sin(1.5 * q + 0.95)); T[k] = 1 - 1.04 * r ** 0.92 * (0.86 + 0.42 * face) + (ridge(a * 1.7 + 9, b * 1.7 + 4) - 0.52) * 0.7 * Math.min(1, r * 1.3 + 0.02); }
  let top = 0; for (const v of T) top = Math.max(top, v); const line = [], at = (i, j) => T[clamp(j, 0, n - 1) * n + clamp(i, 0, n - 1)] / top, S = [-0.78, 0.42, -0.46], sl = Math.hypot(...S), g = 2 / (n - 1);
  for (let X = 0; X < w; X++) {
    const i = Math.min(n - 2, Math.floor(X / 2)), u = X / 2 - i; let low = h;
    for (let j = 0; j < n && low > 0; j += 1) { // front to back: whatever sticks out above what is already there gets painted
      const z = lerp(at(i, j), at(i + 1, j), u), y = Math.round((1 - z) * h * 0.985 - (j / n - 0.5) * h * 0.1 + h * 0.012); if (y >= low) continue;
      const gx = (at(i + 1, j) - at(i - 1, j)) / (2 * g), gz = (at(i, j + 1) - at(i, j - 1)) / (2 * g), m = Math.hypot(gx, 1, gz), lit = clamp((-gx * S[0] * 1.5 + S[1] - gz * S[2] * 1.5) / (Math.hypot(gx * 1.5, 1, gz * 1.5) * sl) * 1.25 - 0.04, 0, 1), steep = 1 - 1 / m, rough = N(X / 30, y / 20, 4, 4) - 0.5, rock = smooth((steep + rough * 0.55 - 0.5 - 0.1 * z) / 0.07), snow = mix('#4f6fa8', '#f4f9ff', lit ** 0.9), stone = mix('#1c2436', '#7f8593', lit), q = mix(snow, stone, rock * 0.92);
      for (let Y = Math.max(0, y); Y < low; Y++) { const p = ((h - 1 - Y) * w + X) * 4; D[p] = q[0]; D[p + 1] = q[1]; D[p + 2] = q[2]; D[p + 3] = 255; } low = Math.max(0, y);
    }
    if (X % 5 === 0) line.push([X, h - 1 - low]);
  }
  x.putImageData(img, 0, 0); return { c, w, h, line: line.filter(([, y]) => y > 2), tip: line.reduce((a, b) => (b[1] > a[1] ? b : a)) };
}
function paintBed(w, h, seed) { // soft mud with small stones; its top edge is at y = 24
  const c = canvas(w, h), x = c.getContext('2d'), img = x.createImageData(w, h), D = img.data, N = noise(seed);
  for (let i = 0; i < w; i++) { const e = 24 + (N(i / 170, 2, 1, 3) - 0.5) * 26 - 5 * Math.exp(-(((i - 400) / 60) ** 2)); for (let j = Math.floor(e - 1); j < h; j++) { const cov = clamp(j - e + 1); if (cov <= 0) continue; const dp = (j - e) / h, sc = 1 / (0.35 + dp * 1.5), rip = Math.sin((j - e) * 0.16 * sc + (N(i / 120, j / 60, 4, 2) - 0.5) * 9), g = N(i / 26, (j / 9) * sc * 0.7, 6, 4) - 0.5, v = clamp(1.02 - 0.5 * dp + 0.075 * rip + 0.34 * g + 0.26 * Math.exp(-(j - e) / 5), 0, 1.25), k = (j * w + i) * 4; D[k] = 206 * v; D[k + 1] = 190 * v; D[k + 2] = 158 * v; D[k + 3] = 255 * cov; } }
  x.putImageData(img, 0, 0); const r = RNG(seed + 4); for (let i = 0; i < 46; i++) { const a = r.range(0, w), b = r.range(50, h - 40), q = r.range(3, 10) * (0.6 + b / h); x.fillStyle = 'rgba(40,30,20,0.35)'; x.beginPath(); x.ellipse(a + 2, b + q * 0.5, q * 1.3, q * 0.5, 0, 0, TAU); x.fill(); x.fillStyle = lin(x, 0, b - q, 0, b + q, [0, '#e2d6ba'], [1, '#6d6250']); x.beginPath(); x.ellipse(a, b, q, q * 0.72, r.range(-0.4, 0.4), 0, TAU); x.fill(); } return { c, w, h };
}
function paintBall(q) { // polished steel: sky above, sea below, a bright spot
  const c = canvas(q * 2, q * 2), x = c.getContext('2d'); x.beginPath(); x.arc(q, q, q - 0.5, 0, TAU); x.clip(); x.fillStyle = lin(x, 0, 0, 0, q * 2, [0, '#f7fbff'], [0.3, '#c3d0de'], [0.47, '#8193a8'], [0.53, '#34414f'], [0.7, '#5d6d80'], [0.88, '#a9b8c8'], [1, '#6a7888']); x.fillRect(0, 0, q * 2, q * 2);
  const g = x.createRadialGradient(q, q, q * 0.55, q, q, q); fade(g, [[0, '#0b1420', 0], [0.75, '#0b1420', 0.28], [1, '#0b1420', 0.85]]); x.fillStyle = g; x.fillRect(0, 0, q * 2, q * 2); x.fillStyle = rad(x, q * 0.66, q * 0.5, q * 0.46, [0, '#ffffff', 1], [0.35, '#ffffff', 0.75], [1, '#ffffff', 0]); x.fillRect(0, 0, q * 2, q * 2); return c;
}
const paintCloud = (seed) => pic(360, 150, (x) => { const r = RNG(seed); for (let i = 0; i < 26; i++) { const u = r(), a = 50 + u * 260, q = r.range(20, 46) * (0.5 + Math.sin(u * Math.PI)); x.fillStyle = rad(x, a, 104 - q * 0.7 + r.range(-6, 6), q, [0, '#ffffff', 0.75], [0.6, '#ffffff', 0.5], [1, '#ffffff', 0]); x.fillRect(0, 0, 360, 150); } });

export function create({ preset, W, fps }) {
  const P = preset.sim || {}, pal = { accent: '#ffd23f', soft: '#bfe6ff', lamp: '#8fdcff', ...(preset.palette || {}) }, K = W / 1080, seed = preset.seed ?? 1;
  const beat = 60 / P.bpm, B = (b) => b * beat, H = P.bottom, hang = P.hang ?? 60, r0 = P.ball ?? 30, YB = 930, X1 = 400, X2 = 170, YS = 960, Y2 = P.far?.y ?? 1500, S2 = (Y2 - (P.far?.top ?? 600)) / H;
  const Tw = P.water ?? 0.42, stops = P.stops.map(([b, d, what]) => ({ t: B(b), d, what })), Tl = B(P.lamp), Tland = B(P.land), Tc = B(P.reveal), end = B(P.beats), real = sinking(P.real, H), of = (what) => stops.find((s) => s.what === what);

  // ---------- where the ball and the camera are: 1 px = 1 m until the ball has landed ----------
  const path = through([[Tw, 0], ...stops.map((s) => [s.t, s.d]), [Tland, H]], 100), depth = (t) => (t <= 0 ? -hang : t < Tw ? -hang * (1 - (t / Tw) ** 2) : t >= Tland ? H : path(t));
  const slack = through([[Tw, 30], [1.05, 108], [2.2, 74], [3.5, 0]]), ballY = (t) => YB + (t < Tw ? depth(t) + 30 : t < 3.5 ? slack(t) : 0), tp = P.pull.map(B), tz = P.back.map(B), part = (t, z) => smooth((t - z[0]) / (z[1] - z[0]));
  const view = (t) => { // s = px per metre, y = where the surface is, x = where the ball falls, far = how far the camera is out
    if (t >= tz[0]) { const p = part(t, tz); return { s: Math.exp(lerp(Math.log(S2), 0, p)), y: lerp(Y2 - H * S2, YS, p), x: lerp(X2, X1, p), far: 1 - p }; }
    if (t >= Tland) { const p = part(t, tp), s = Math.exp(Math.log(S2) * p); return { s, y: lerp(YB, Y2, p) - H * s, x: lerp(X1, X2, p), far: p }; }
    return { s: 1, y: ballY(t) - depth(t), x: X1, far: 0 };
  };
  const lamp = (t) => { const u = t - Tl; if (u < 0) return 0; let a = u < 0.05 ? 0.85 : u < 0.12 ? 0.12 : lerp(0.12, 1, clamp((u - 0.12) / 0.12)); for (const q of P.flicker || []) { const w = t - B(q); if (w > 0 && w < 0.34) a *= w < 0.07 ? 0.2 : w < 0.15 ? 0.9 : w < 0.22 ? 0.25 : lerp(0.25, 1, (w - 0.22) / 0.12); } return a; };
  // sunlight: what is left of red, green and blue at a depth, as bright as the eye sees it
  const LIGHT = P.light, eye = P.eye ?? 1 / 3, left = (d, k) => Math.exp(-LIGHT[k] * Math.max(0, d) * eye), DARK = [2, 6, 15], sea = [92, 214, 236];

  // ---------- the tune: every bar starts three half steps lower than the one before, until the ball lands ----------
  const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, hz = (n) => { const m = /^([A-G])([#b]?)(\d)$/.exec(n); return 440 * 2 ** ((STEP[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1) - 69) / 12); }, up = (n) => 2 ** (n / 12);
  const M = P.music, score = [], put = (t, type, o) => score.push({ t, type, ...o });
  M.bars.forEach(([form, drop, loud, run], k) => {
    if (!form) return; const F = M.forms[form], b0 = k * 4;
    for (const [voice, x, v] of [['tune', 0.44, 1], ['low', 0.56, 0.9]]) F[voice].split(' ').forEach((n, i, all) => { if (n !== '-') put(B(b0 + i), voice + (all[i + 1] === '-' ? 'long' : ''), { f: hz(n) * up(drop), v: loud * v * (i ? 0.84 : 1), x }); });
    if (run) F.runs.forEach((name, i) => M.runs[name].split(' ').forEach((n, j) => put(B(b0 + i + j / 6), 'run', { f: hz(n) * up(drop), v: run * (0.55 + 0.09 * j), x: 0.3 + 0.08 * j })));
  });
  for (const [b, n, v, type = 'ping'] of M.extra || []) put(B(b), type, { f: hz(n), v, x: 0.5 });
  const drop = (t) => { const k = clamp(Math.floor(t / B(4)), 0, M.bars.length - 1), D = (i) => M.bars[clamp(i, 0, M.bars.length - 1)][1]; return t >= tp[0] ? lerp(D(9), M.home ?? 0, part(t, [tp[0], tp[1] + 0.35])) : lerp(D(Math.max(0, k - 1)), D(k), smooth((t - k * B(4)) / 0.3)); };
  // ---------- everything that makes a sound ----------
  put(Tw, 'splash', { x: 0.4 }); for (let i = 0; i < 9; i++) put(Tw + 0.16 + i * 0.13 + (i % 3) * 0.03, 'bubble', { f: 0.8 + ((i * 7) % 5) * 0.16, v: 1 - i * 0.08, x: 0.4 }); for (const s of stops) put(s.t, 'stop', { f: hz('A6') * up(drop(s.t + 0.31)), x: 0.6 }); put(Tl, 'lamp', { x: 0.4 }); put(Tland, 'land', { x: 0.4 });
  const list = P.list.map(([d, name, b, art]) => ({ d, name, t: B(b), art })); for (const q of list) if (q.d < H) put(q.t, 'mark', { f: hz('A6') * up((stops.find((s) => s.d === q.d) ? drop(stops.find((s) => s.d === q.d).t + 0.31) : 0)), x: 0.4 }); for (const q of P.say) put(B(q[0]), 'say', { x: 0.5 }); score.push({ t: Tc, type: 'climax', x: 0.35 }); score.sort((a, b) => a.t - b.t);
  const events = [], curves = { sink: [], sea: [], deep: [], zoom: [] }; let t = 0, n = 0, climax = null;

  // ---------- pictures, painted once ----------
  let art = null; const G = () => (art = art || (() => {
    const strip = canvas(1, 1600), x = strip.getContext('2d'); for (let d = 0; d < 1600; d++) { x.fillStyle = rgba([0, 1, 2].map((k) => DARK[k] + (sea[k] - DARK[k]) * left(d, k))); x.fillRect(0, d, 1, 1); }
    return { strip, boat: pic(BOAT.w, BOAT.h, paintBoat), whale: pic(WHALE.w, WHALE.h, paintWhale), wreck: pic(WRECK.w, WRECK.h, paintWreck), fish: pic(FISH.w, FISH.h, paintFish), peak: paintPeak(820, 900, seed + 21), all: paintPeak(540, Math.round(of('peak').d * S2), seed + 33), bed: paintBed(1080, 1010, seed + 7), ball: paintBall(120), clouds: [3, 8, 14].map(paintCloud), lamp: glow(300, [0, '#8fd6f2', 0.5], [0.22, '#4fa6cf', 0.33], [0.5, '#1f6a97', 0.15], [0.78, '#0f3d62', 0.045], [1, '#0f3d62', 0]), halo: glow(64, [0, '#ffffff', 0.9], [0.3, '#cdefff', 0.42], [0.65, '#7fcdf2', 0.12], [1, '#7fcdf2', 0]), gold: glow(64, [0, pal.accent, 0.9], [0.3, pal.accent, 0.4], [0.65, pal.accent, 0.12], [1, pal.accent, 0]), torch: glow(64, [0, '#fff8d8', 0.9], [0.3, '#ffeeb0', 0.4], [1, '#ffeeb0', 0]), puff: glow(64, [0, '#cdbf9f', 0.55], [0.5, '#b3a688', 0.28], [1, '#b3a688', 0]), layer: canvas(1080, 1920) };
  })());
  const rnd = RNG(seed + 50), flakes = Array.from({ length: 330 }, () => ({ x: rnd.range(-20, 1100), d: rnd.range(0, 2100), z: rnd.range(0.62, 1.22), r: rnd.range(0.9, 2.6), a: rnd.range(0.35, 1) })), drops = Array.from({ length: 34 }, () => ({ a: rnd.range(-1, 1), v: rnd.range(230, 560), r: rnd.range(2.5, 6.5), x: rnd.range(-18, 18) })), foam = Array.from({ length: 44 }, (_, i) => ({ t: Tw + 0.02 + (i / 44) ** 1.4 * 2, x: rnd.range(-22, 22), v: rnd.range(50, 130), r: rnd.range(2.5, 8.5), q: rnd.range(0, 6) })), silt = Array.from({ length: 60 }, () => ({ a: rnd.range(-1, 1), up: rnd.range(0.1, 1), v: rnd.range(120, 460), r: rnd.range(24, 74) })), school = Array.from({ length: 22 }, () => ({ x: rnd.range(0, 1400), y: rnd.range(-34, 34), k: rnd.range(0.7, 1.25), q: rnd.range(0, 6) }));
  const puff = (ctx, p, x, y, r, a) => { if (a <= 0.003) return; ctx.globalAlpha = clamp(a); ctx.drawImage(p, x - r, y - r, 2 * r, 2 * r); ctx.globalAlpha = 1; }, loop = (now, n, q = 0) => Math.sin((TAU * n * now) / end + q); // loop(): waves that are back where they were when the video starts again
  const wave = (x, now) => 5 * Math.sin(x / 74 + (TAU * 9 * now) / end) + 3 * Math.sin(x / 31 - (TAU * 14 * now) / end) + 2.4 * Math.sin(x / 150 - (TAU * 5 * now) / end);

  // ---------- parts of the picture ----------
  function sky(ctx, now, C) {
    if (C.y < -20) return; const g = G(), y = C.y + 12; ctx.fillStyle = lin(ctx, 0, y - 980, 0, y, [0, '#1a5cbd'], [0.45, '#3a8dd8'], [0.8, '#6fb2e2'], [1, '#aacfe0']); ctx.fillRect(0, 0, 1080, Math.max(0, y));
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = rad(ctx, 190, C.y - 40, 520, [0, '#ffcf80', 0.46], [0.22, '#ffb765', 0.2], [1, '#ffb060', 0]); ctx.fillRect(0, 0, 1080, Math.max(0, y)); ctx.restore(); disc(ctx, '#fff6d8', 190, C.y - 40, 44);
    for (const [i, a, h, k, al] of [[0, 640, 640, 1.25, 0.85], [1, 90, 470, 1, 0.8], [2, 820, 330, 0.9, 0.75], [1, 420, 250, 0.62, 0.6], [0, -60, 240, 0.7, 0.65]]) { ctx.globalAlpha = al; ctx.drawImage(g.clouds[i].c, a + 16 * loop(now, 1, a), C.y - h, 360 * k, 150 * k); } ctx.globalAlpha = 1;
  }
  function water(ctx, now, C) {
    const g = G(), y0 = Math.max(0, C.y), d0 = (y0 - C.y) / C.s, d1 = (1920 - C.y) / C.s; ctx.fillStyle = rgba(DARK); ctx.fillRect(0, y0, 1080, 1920 - y0);
    if (d0 < 1599) { const a = Math.min(1599, d1); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(g.strip, 0, d0, 1, Math.max(1, a - d0), 0, y0, 1080, (a - d0) * C.s + 1); }
    if (C.y > -420 && C.s > 0.4) { // shafts of light under the surface
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = clamp((C.s - 0.4) / 0.4); for (let i = 0; i < 8; i++) { const a = 40 + i * 150 + 26 * loop(now, 2, i * 1.7), w = 26 + 20 * ((i * 5) % 3), al = 0.13 + 0.07 * loop(now, 5 + (i % 3), i * 2.1), L = 210 + 45 * (i % 3), y = C.y; ctx.fillStyle = lin(ctx, 0, y, 0, y + L, [0, '#d8fbff', al * 1.5], [0.4, '#7fd8ff', al * 0.7], [1, '#3a8fe0', 0]); ctx.beginPath(); ctx.moveTo(a, y); ctx.lineTo(a + w, y); ctx.lineTo(a + w * 1.8 - 52, y + L); ctx.lineTo(a - w * 0.5 - 52, y + L); ctx.fill(); } ctx.restore();
      ctx.save(); ctx.globalAlpha = clamp((C.s - 0.4) / 0.4); for (const f of school) { const a = mod(f.x - (1400 * 2 * now) / end, 1400) - 160, y = C.y + 128 + f.y + 7 * loop(now, 4, f.q), k = f.k * 10; ctx.fillStyle = 'rgba(214,246,255,0.8)'; ctx.beginPath(); ctx.ellipse(a, y, k, k * 0.42, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.moveTo(a + k * 0.8, y); ctx.lineTo(a + k * 1.6, y - k * 0.45); ctx.lineTo(a + k * 1.6, y + k * 0.45); ctx.fill(); } ctx.restore();
    }
  }
  function surface(ctx, now, C) { // the boat, the water in front of it, the foam
    if (C.y < -60) return; const g = G(), k = lerp(1, 0.2, C.far), bob = 3 * loop(now, 5), top = [], w = (x) => wave(x / Math.max(k, 0.35), now) * Math.max(k, 0.3);
    ctx.save(); ctx.translate(C.x, C.y + bob * k); ctx.rotate(0.008 * loop(now, 4)); ctx.drawImage(g.boat.c, -BOAT.x * k, -BOAT.y * k, BOAT.w * k, BOAT.h * k); ctx.restore();
    for (let x = -10; x <= 1090; x += 12) top.push([x, C.y + w(x)]); const under = () => { ctx.beginPath(); top.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); ctx.lineTo(1090, C.y + 70 * k + 8); ctx.lineTo(-10, C.y + 70 * k + 8); ctx.closePath(); }; under(); ctx.fillStyle = lin(ctx, 0, C.y - 8, 0, C.y + 70 * k + 8, [0, '#4fd0e8', 0.92], [0.3, '#38b7dd', 0.5], [1, '#2a9fd2', 0]); ctx.fill();
    ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 5 * Math.max(k, 0.5); ctx.beginPath(); top.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); ctx.stroke();
  }
  const cable = (ctx, C, now, y) => { ctx.strokeStyle = '#39485a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(C.x + 2, C.y - 158 + 3 * loop(now, 5)); ctx.lineTo(C.x, y); ctx.stroke(); box(ctx, '#e8483a', C.x - 13, y - 12, 26, 12, 4); };
  const ball = (ctx, x, y, r, light) => { ctx.drawImage(G().ball, x - r, y - r, 2 * r, 2 * r); if (light < 1) disc(ctx, `rgba(2,7,18,${((1 - light) * 0.9).toFixed(3)})`, x, y, r + 0.4); };
  // things in the dark are only as bright as the lamp makes them: paint them on a layer, put the dark over them, then lay it on the picture
  function lit(ctx, now, C, list) {
    const g = G(), L = lamp(now), l = g.layer, x = l.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.clearRect(0, 0, 1080, 1920); let any = false; for (const f of list) any = f(x) || any; if (!any) return;
    x.globalCompositeOperation = 'source-atop'; const cx = C.x + 150, cy = ballY(now) + 6, R = 760; x.fillStyle = rgba(DARK, 1 - L); x.fillRect(0, 0, 1080, 1920); x.fillStyle = rad(x, cx, cy, R, [0, DARK, 0], [0.3, DARK, 0.06], [0.52, DARK, 0.36], [0.74, DARK, 0.8], [0.92, DARK, 0.98], [1, DARK, 1]); x.fillRect(0, 0, 1080, 1920); x.globalCompositeOperation = 'source-over'; ctx.save(); ctx.globalAlpha = 1 - smooth(C.far / 0.4); ctx.drawImage(l, 0, 0); ctx.restore();
  }
  const near = (C, d, a, b) => { const y = C.y + d; return C.s > 0.9 && y > -a && y < 1920 + b ? y : null; };

  // ---------- words: one list, used to draw them and to check them ----------
  let meter = null; const wide = (s, size, fam, wt) => { meter = meter || canvas(4, 4).getContext('2d'); meter.font = `${wt} ${size}px ${fam}`; if (fam !== 'Rubik') return meter.measureText(s).width; const z = meter.measureText('0').width; return [...s].reduce((q, ch) => q + (ch >= '0' && ch <= '9' ? z : meter.measureText(ch).width), 0); };
  const fits = (s, size, fam, wt, max) => { const w = wide(s, size, fam, wt); return w > max ? (size * max) / w : size; }, during = (now, a, b) => ({ a: clamp((now - a) / 0.12) * clamp((b - now) / 0.12), k: lerp(0.74, 1, ease.back((now - a) / 0.3)) });
  const hours = `${Math.round(real.total / 3600)} HOURS`, fill = (s) => s.replace('{hours}', hours).replace('{size}', `${+(P.real.size * 100).toFixed(1)} CM`), again = end - (preset.hook?.back ?? 0.46);
  const metres = (now) => (now >= again ? 0 : now >= Tc ? real.at(now) : Math.max(0, depth(now)));
  function words(now) {
    const L = [], add = (o) => { if (o.a > 0.01) L.push({ kind: 'label', fam: 'Lilita', wt: 400, col: '#ffffff', align: 'center', k: 1, ...o }); }, C = view(now), cy = 338 + 62 * C.far, m = metres(now), slow = now >= Tc && now < again, hit = Math.max(0, ...[...stops, { t: Tland }].map((s) => (now >= s.t ? Math.exp(-(now - s.t) * 3.4) : 0))), gold = slow ? 1 : now >= Tland && now < Tc ? 1 : clamp(hit * 1.4);
    for (const [a, b, ...T] of P.head) { const q = during(now, B(a), B(b)); T.forEach((raw, i) => { const hot = raw[0] === '*', s = fill(raw.replace(/^\*/, '')), one = T.length === 1, size = fits(s, one ? 96 : i ? 78 : 58, 'Lilita', 400, 900); add({ kind: 'line', text: s, x: 540, y: one ? 196 : i ? 262 : 180, size, big: true, col: hot ? pal.accent : '#ffffff', ...q }); }); }
    const jump = now >= Tc ? Math.exp(-(now - Tc) * 7) : 0; add({ kind: 'counter', text: `${slow ? m.toFixed(1) : comma(Math.floor(m + 1e-6))} m`, x: 540, y: cy, size: 140, fam: 'Rubik', wt: 800, col: mix('#ffffff', pal.accent, gold), a: 1, k: 1 + 0.05 * hit + 0.16 * jump }); add({ kind: 'feet', text: `${comma(Math.floor((slow ? m : Math.floor(m + 1e-6)) * FT + 0.5))} ft`, x: 540, y: cy + 98, size: 52, fam: 'Rubik', wt: 700, col: pal.soft, a: 1 });
    // what we pass
    for (const [a, b, y0, ...T] of P.say) { const q = during(now, B(a), B(b)); if (q.a <= 0) continue; let [x0, y, most] = !Array.isArray(y0) ? [540, y0, 880] : typeof y0[0] === 'string' ? [(y0[0] === 'ball' ? C.x : 746) + y0[1], (y0[0] === 'ball' ? ballY(now) : C.y + of(y0[0]).d) + y0[2], y0[3]] : y0; for (const raw of T) { const c = raw[0], s = fill(raw.replace(/^[*#\-~]/, '')), num = c === '#', small = c === '-', dim = c === '~', fam = num ? 'Rubik' : 'Lilita', wt = num ? 800 : 400, size = fits(s, num ? 92 : small ? 46 : dim ? 58 : 86, fam, wt, most); add({ kind: small ? 'note' : 'say', text: s, x: x0, y: y + size * 0.5, size, fam, wt, col: c === '*' || num ? pal.accent : small ? '#dcecff' : '#ffffff', ...q, a: q.a * (dim ? 0.72 : 1) }); y += size * (small ? 1.2 : num ? 1.04 : 1.08); } }
    // the ruler, metres on the left
    if (!C.far && now > 0.6 && now < tz[0]) for (let k = Math.max(1, Math.ceil((810 - C.y) / 500)); C.y + k * 500 < 1520 && k * 500 <= H; k++) { const y = C.y + k * 500; add({ kind: 'ruler', text: `${comma(k * 500)} m`, x: 116, y, size: 34, fam: 'Rubik', wt: 600, align: 'left', col: pal.soft, a: 0.95 * clamp((y - 810) / 60) * clamp((1510 - y) / 60) * clamp((now - 0.6) / 0.3) }); }
    // the whole way, once the camera is back
    const f = clamp((C.far - 0.75) / 0.25); if (f > 0) for (const q of list) { const a = f * clamp((now - q.t) / 0.1) * (now < Tc ? 1 : lerp(1, 0.62, clamp((now - Tc) / 0.4))), k = lerp(0.6, 1, ease.back((now - q.t) / 0.28)), y = C.y + q.d * C.s + (q.d >= H ? -16 : 0); if (now >= q.t) { add({ kind: 'depth', text: `${comma(Math.floor(q.d))} m`, x: 366, y, size: 37, fam: 'Rubik', wt: 700, align: 'right', col: pal.accent, a, k }); add({ kind: 'name', text: q.name, x: 384, y, size: 40, align: 'left', a, k }); } }
    return L;
  }
  function write(ctx, o) {
    ctx.save(); ctx.globalAlpha = clamp(o.a); ctx.translate(o.x, o.y); ctx.scale(o.k, o.k);
    if (o.big) extruded(ctx, o.text, 0, o.size * 0.35, { size: o.size, color: rgba(o.col), depth: 0.06, depthColor: rgba(shade(o.col, -0.62)), outline: 0.1, outlineColor: '#000000', spacing: 0.02 });
    else {
      const w = wide(o.text, o.size, o.fam, o.wt), x0 = o.align === 'left' ? 0 : o.align === 'right' ? -w : -w / 2, dy = o.size * 0.04; ctx.font = `${o.wt} ${o.size}px ${o.fam}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = o.size * (o.kind === 'counter' ? 0.12 : 0.2); ctx.strokeStyle = 'rgba(2,6,18,0.9)'; ctx.fillStyle = rgba(o.col);
      if (o.fam === 'Rubik') { const z = ctx.measureText('0').width, cells = []; let x = x0; for (const ch of o.text) { const q = ctx.measureText(ch).width, d = ch >= '0' && ch <= '9'; cells.push([ch, d ? x + (z - q) / 2 : x]); x += d ? z : q; } for (const [ch, x] of cells) ctx.strokeText(ch, x, dy); for (const [ch, x] of cells) ctx.fillText(ch, x, dy); }
      else { ctx.strokeText(o.text, x0, dy); ctx.fillText(o.text, x0, dy); }
    }
    ctx.restore();
  }

  return {
    get t() { return t; }, get count() { return stops.filter((s) => t >= s.t).length; }, get countAt() { return -9; }, get climax() { return climax; }, get winner() { return ''; }, get note() { return ''; }, events, curves,
    info() { const hm = (s) => `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min ${Math.round(s % 60)} s`; return { score: 0, line: `bottom ${H} m at ${Tland.toFixed(2)} s, half of that at ${(() => { let a = Tw; while (depth(a) < H / 2) a += 0.001; return a.toFixed(2); })()} s | a real ${P.real.size * 100} cm steel ball: ${hm(real.total)}, ${real.speed.toFixed(3)} m/s on average, ${real.last.toFixed(3)} m/s at the end, water ${real.rho.toFixed(1)} kg/m3 and ${(real.bar / 10).toFixed(1)} MPa there | passes ${P.real.marks.map((z, i) => `${z} m after ${(real.pass[i] / 60).toFixed(1)} min`).join(', ')} | it is ${real.at(Tc).toFixed(1)} m down at ${Tc.toFixed(2)} s, ${real.at(end).toFixed(1)} m at ${end.toFixed(2)} s (${((real.at(end) / H) * 100).toFixed(2)}% of the way) | ball in the video ${(real.total / Tland).toFixed(0)} times as fast` }; },
    step() {
      t = Math.round((t + 1 / fps) * 1e6) / 1e6; while (n < score.length && score[n].t < t) { const { t: u, type, ...o } = score[n++]; events.push({ t: u, type, ...o }); if (type === 'climax') climax = u; }
      const C = view(t), d = metres(t), v = Math.abs(Math.log(view(t + 0.02).s / view(t - 0.02).s)) / 0.04; curves.sink.push(+up(drop(t)).toFixed(5)); curves.sea.push(+clamp(C.y > -400 ? 0.25 + 0.75 * clamp((C.y + 400) / 1200) : 0.25 * Math.exp(-(-400 - C.y) / 900)).toFixed(4)); curves.deep.push(+(C.far > 0 ? 1 - C.far : clamp(d / H)).toFixed(4)); curves.zoom.push(+(v / 6).toFixed(4));
    },
    checksum() { const C = view(t); return `${t.toFixed(6)}|${metres(t).toFixed(4)}|${C.s.toExponential(6)}|${C.y.toFixed(3)}|${n}`; },
    boxes(now) { return words(now).filter((o) => o.a > 0.5).map((o) => { const w = wide(o.text, o.size, o.fam, o.wt) + (o.big ? o.size * 0.02 * (o.text.length - 1) : 0), h = o.size * (o.big ? 0.9 : o.kind === 'counter' ? 0.74 : 0.8), x = o.align === 'left' ? o.x : o.align === 'right' ? o.x - w : o.x - w / 2; return { kind: o.kind, text: o.text, x: x * K, y: (o.y - h / 2) * K, w: w * K, h: h * K }; }); },
    draw(ctx, { t: now }) {
      const g = G(), C = view(now), L = lamp(now), u0 = now - Tland, shake = u0 > 0 && u0 < 0.6 ? 15 * Math.exp(-u0 * 8) * Math.sin(u0 * 62) : 0, far = C.far; ctx.save(); ctx.scale(K, K); ctx.save(); ctx.translate(0, shake);
      sky(ctx, now, C); water(ctx, now, C); const by = now >= Tland ? C.y + H * C.s - r0 * 0.72 * (1 - far) : ballY(now);
      if (L > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; puff(ctx, g.lamp, C.x + 60, by + 10, 640 * (1 - 0.5 * far), L * (1 - clamp(far * 2.2))); ctx.restore(); }
      // what the ball passes
      const show = smooth((now - of('fish').t - 1.2) / 0.42);
      lit(ctx, now, C, [
        (x) => { const y = near(C, of('whale').d, 200, 200); if (y == null) return false; swim(x, g.whale, 556, y - WHALE.y * 0.92 + 6 * Math.sin(now * 1.7), 0.92, 26, now * 3.4); return true; },
        (x) => { const y = near(C, of('wreck').d, 200, 420); if (y == null) return false; x.drawImage(g.wreck.c, 478, y - WRECK.y, WRECK.w, WRECK.h); return true; },
        (x) => { const y = near(C, of('peak').d, 40, 900); if (y == null || show <= 0) return false; x.globalAlpha = show; x.drawImage(g.peak.c, 760 - g.peak.tip[0], y - g.peak.tip[1]); x.globalAlpha = 1; return true; },
        (x) => { const y = near(C, of('fish').d, 200, 200); if (y == null) return false; const u = now - of('fish').t, turn = Math.cos(Math.PI * smooth((u - 0.52) / 0.24)), go = 1150 * Math.max(0, u - 0.62) ** 2; if (go > 700) return false; x.save(); x.translate(746 + go, y + 5 * Math.sin(now * 2.3)); x.scale(Math.abs(turn) < 0.08 ? 0.08 : turn, 1); swim(x, g.fish, -186, -FISH.y * 1.16, 1.16, u > 0.6 ? 24 : 17, now * (u > 0.6 ? 15 : 7)); x.restore(); return true; },
        (x) => { const y = C.y + H * C.s; if (y > 1960 || C.s < 0.12) return false; x.drawImage(g.bed.c, 0, y - 26, 1080, 1010); return true; },
      ]);
      { const y = near(C, of('peak').d, 40, 900); if (y != null && show > 0 && far < 0.2) { ctx.save(); ctx.beginPath(); ctx.rect(0, y - 560, 1080, 600); ctx.clip(); ctx.globalAlpha = 0.85 * show * (1 - clamp(far * 5)) * clamp(1.2 - Math.abs(y - by) / 430); ctx.setLineDash([16, 13]); ctx.strokeStyle = lin(ctx, 0, y - 560, 0, y, [0, '#dff2ff', 0], [0.5, '#dff2ff', 0.7], [1, '#ffffff', 1]); ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.beginPath(); g.peak.line.forEach(([a, b], i) => (i ? ctx.lineTo(a + 760 - g.peak.tip[0], b + y - g.peak.tip[1]) : ctx.moveTo(a + 760 - g.peak.tip[0], b + y - g.peak.tip[1]))); ctx.stroke(); ctx.restore(); } }
      { const y = near(C, of('diver').d, 160, 160); if (y != null) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = lin(ctx, 660, 0, 440, 0, [0, '#fff3c0', 0.42], [1, '#fff3c0', 0]); ctx.beginPath(); ctx.moveTo(664, y + 18); ctx.lineTo(440, y - 40); ctx.lineTo(440, y + 74); ctx.closePath(); ctx.fill(); puff(ctx, g.torch, 660, y + 22, 90, 0.9); puff(ctx, g.lamp, 770, y, 230, 0.75); ctx.restore(); ctx.save(); ctx.translate(762, y + 4 * Math.sin(now * 2)); ctx.rotate(-0.05); paintDiver(ctx, Math.sin(now * 9)); ctx.restore(); for (let i = 0; i < 9; i++) { const q = mod(now * 0.9 + i / 9, 1), a = 684 + 9 * Math.sin(i * 2.4 + now * 5); ctx.strokeStyle = `rgba(225,248,255,${(0.85 * (1 - q)).toFixed(3)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(a, y - 10 - q * 170, 3 + 5 * q + (i % 3), 0, TAU); ctx.stroke(); } } }
      // bits that drift in the water: they streak when the ball is fast
      if (C.s > 0.9 && C.y < 1900) { const v = (view(now + 0.02).y - view(now - 0.02).y) / 0.04; ctx.lineCap = 'round'; for (const f of flakes) { const y = mod(f.d + C.y * f.z, 2100) - 90, dq = (y - C.y); if (dq < 14) continue; const a = f.x + 7 * loop(now, 6, f.d), r = Math.hypot(a - C.x - 70, y - by), b = f.a * Math.max(L * Math.exp(-((r / 350) ** 2)), 0.34 * left(dq, 2) * clamp(dq / 60)); if (b < 0.02) continue; ctx.strokeStyle = `rgba(212,240,255,${b.toFixed(3)})`; ctx.lineWidth = f.r * f.z * 1.5; const l = Math.max(0.1, Math.abs(v) * f.z * 0.018); ctx.beginPath(); ctx.moveTo(a, y - l / 2); ctx.lineTo(a, y + l / 2); ctx.stroke(); } }
      // the ruler; at the very end it is back, so the last frame runs into the first
      const ready = now > end - 0.62 ? smooth((now - end + 0.62) / 0.5) : 0, home = now >= tz[0]; if (far < 0.2 && (!home || ready > 0)) { const a = home ? ready : 1 - clamp(far * 8), y0 = Math.max(C.y, 500), y1 = Math.min(1920, C.y + H * C.s); ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = C.y > 500 ? 'rgba(191,230,255,0.55)' : lin(ctx, 0, 500, 0, 640, [0, pal.soft, 0], [1, pal.soft, 0.55]); if (y1 > y0) ctx.fillRect(74, y0 + 8, 4, y1 - y0 - 8); for (let k = Math.max(1, Math.ceil((y0 - C.y) / 100 / C.s)); C.y + k * 100 * C.s < y1; k++) { const y = C.y + k * 100 * C.s, big = k % 5 === 0; ctx.fillStyle = rgba(pal.soft, (big ? 0.95 : 0.6) * (C.y > 500 ? 1 : clamp((y - 500) / 140))); ctx.fillRect(78, y - (big ? 2.5 : 1.5), big ? 28 : 15, big ? 5 : 3); } ctx.restore(); }
      for (const s of stops) { const y = C.y + s.d * C.s; if (far > 0.2 || y < -10 || y > 1930 || (home && !ready)) continue; const full = s.what === 'sun', a = (home ? ready : 1) * clamp(1 - Math.abs(y - (home ? ballY(0) : by)) / 620) * (s.what === 'peak' ? show : 1) * (1 - clamp(far * 5)) * (full ? (home ? 0 : smooth((now - s.t + 0.48) / 0.3)) : s.what === 'diver' ? 1 : L); if (a <= 0.01) continue; ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = pal.accent; ctx.lineWidth = full ? 5 : 4; ctx.setLineDash(full ? [22, 14] : [10, 10]); ctx.beginPath(); const by500 = Math.round(s.d / 500) * 500; ctx.moveTo(Math.abs(by500 - s.d) < 34 && now > 0.6 && !home ? 262 : 92, y); ctx.lineTo(full ? 1080 : { diver: 640, whale: 566, wreck: 510, fish: 566, peak: 740 }[s.what] ?? 540, y); ctx.stroke(); disc(ctx, pal.accent, 76, y, 9); ctx.restore(); }
      // the boat, then the ball
      surface(ctx, now, C); if (far < 0.02 && C.y > 60) { if (now < 1) cable(ctx, C, now, C.y - hang - r0 + 2 - 44 * smooth(now / 0.7)); else if (now > tz[1]) cable(ctx, C, now, C.y - hang - r0 + 2 - 44 * (1 - ready)); }
      for (const f of foam) { const u = now - f.t; if (u < 0 || u > 1.5 || far > 0) continue; const y = C.y + depth(f.t) - f.v * u, a = 1 - u / 1.5; if (y < C.y + 8) continue; ctx.strokeStyle = `rgba(235,252,255,${(0.95 * a).toFixed(3)})`; ctx.lineWidth = 2.2; ctx.fillStyle = `rgba(200,244,255,${(0.3 * a).toFixed(3)})`; ctx.beginPath(); ctx.arc(X1 + f.x * (1 + u) + 6 * Math.sin(f.q + u * 9), y, f.r, 0, TAU); ctx.fill(); ctx.stroke(); }
      if (now < tz[0]) {
        const light = Math.max(0.12, now < Tw ? 1 : Math.sqrt(left(depth(now), 2)) * 1.06, L), r = lerp(r0, 9, far); if (L > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; puff(ctx, g.halo, C.x, by, 118 * (1 - 0.6 * far), 0.62 * L * (1 - far)); ctx.restore(); } ball(ctx, C.x, by, r, Math.min(1, light));
        if (now > Tland && far < 0.98) { ctx.save(); ctx.globalAlpha = 1 - far; ctx.beginPath(); ctx.ellipse(C.x, by + r0 * 0.78, 44, 11, 0, 0, TAU); ctx.fillStyle = rgba('#b9aa8a'); ctx.fill(); ctx.restore(); }
      }
      if (now > Tw && now < Tw + 0.9) { const u = now - Tw; for (const f of drops) { const x = C.x + f.x + f.a * 190 * u, y = C.y - f.v * u + 560 * u * u; if (y > C.y + 4) continue; disc(ctx, 'rgba(240,253,255,0.95)', x, y, f.r * (1 - u * 0.5)); } ctx.save(); ctx.globalAlpha = clamp(1 - u / 0.8); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6 * (1 - u); for (const q of [1, 0.62]) { ctx.beginPath(); ctx.ellipse(C.x, C.y + 2, (24 + 190 * ease.out(u / 0.9)) * q, (5 + 16 * ease.out(u / 0.9)) * q, 0, 0, TAU); ctx.stroke(); } ctx.restore(); }
      if (u0 > 0 && u0 < 3 && far < 0.5) for (const f of silt) { const q = 1 - Math.exp(-u0 * 2.4), x = C.x + f.a * f.v * q, y = by + r0 * 0.7 - f.up * 120 * q * (1 - 0.35 * f.a * f.a) + 10; if (Math.abs(x - C.x) > 26 + 40 * f.up || f.up > 0.7) puff(ctx, g.puff, x, y, f.r * (0.4 + 1.1 * q), 0.5 * Math.exp(-u0 * 1.2) * (1 - far * 2)); }
      // the whole way at once: the line, the marks, the mountain, and the real ball at the very top
      const f = now >= tz[0] ? clamp((far - 0.55) / 0.35) : clamp((far - 0.03) / 0.2); if (f > 0) {
        const Y = (d) => C.y + d * C.s, y1 = Y(H), dim = now < Tc ? 1 : lerp(1, 0.55, clamp((now - Tc) / 0.4)); ctx.save(); ctx.globalAlpha = f; { const h = of('peak').d * C.s, k = h / g.all.tip[1], w = g.all.w * k, x0 = 902 - g.all.tip[0] * k, q = list.find((o) => o.art === 'peak'), a = clamp((now - q.t) / 0.35); if (a > 0) { ctx.save(); const e = now >= tz[0] ? clamp((far - 0.86) / 0.14) : 1; ctx.beginPath(); ctx.rect(0, C.y + 6, 1080, h + 20); ctx.clip(); ctx.globalAlpha = 0.62 * f * a * dim * e; ctx.drawImage(g.all.c, x0, C.y, w, g.all.h * k); ctx.globalAlpha = 0.85 * f * a * dim * e; ctx.setLineDash([9, 9]); ctx.strokeStyle = '#dff2ff'; ctx.lineWidth = 2.6; ctx.beginPath(); g.all.line.forEach(([p, b], i) => (i ? ctx.lineTo(x0 + p * k, C.y + b * k) : ctx.moveTo(x0 + p * k, C.y + b * k))); ctx.stroke(); ctx.restore(); } }
        ctx.fillStyle = lin(ctx, 0, y1 - 2, 0, y1 + 200, [0, '#a2957a'], [0.2, '#6a604d'], [1, '#17151a']); ctx.fillRect(0, y1 + 3, 1080, 1920 - y1); const y0 = Math.max(C.y + 6, 560), thin = (y) => (C.y > 550 ? 1 : clamp((y - 560) / 140)); ctx.strokeStyle = C.y > 550 ? 'rgba(191,230,255,0.75)' : lin(ctx, 0, 560, 0, 700, [0, '#bfe6ff', 0], [1, '#bfe6ff', 0.75]); ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(C.x, y0); ctx.lineTo(C.x, y1); ctx.stroke(); for (let d = 1000; d < H; d += 1000) { ctx.fillStyle = `rgba(191,230,255,${(0.7 * thin(Y(d))).toFixed(3)})`; ctx.fillRect(C.x - 9, Y(d) - 1.5, 18, 3); }
        for (const q of list) { const u = (now - q.t) / 0.28; if (u < 0) continue; const y = Y(q.d), k = lerp(0.4, 1, ease.back(u)), a = clamp(u * 2); ctx.globalAlpha = f * a * dim; disc(ctx, pal.accent, C.x, y, 8 * k); if (q.d < H) wire(ctx, rgba(pal.accent, 0.8), 3, [[C.x + 10, y], [C.x + 32, y]]); const p = q.art === 'whale' ? [g.whale, 104, WHALE.y] : q.art === 'wreck' ? [g.wreck, 112, WRECK.y] : q.art === 'fish' ? [g.fish, 92, FISH.y] : null; if (p) { const e = (p[1] / p[0].w) * k; ctx.drawImage(p[0].c, 96 - p[1] / 2, y - p[2] * e, p[0].w * e, p[0].h * e); } if (q.art === 'diver' && now < Tc + 0.3) { ctx.save(); ctx.globalAlpha *= clamp((Tc + 0.3 - now) / 0.3); ctx.translate(92, y); ctx.scale(0.36 * k, 0.36 * k); paintDiver(ctx, Math.sin(now * 9)); ctx.restore(); } }
        ctx.restore();
      }
      if (now >= Tc - 0.05) { // the real one
        const u = now - Tc, d = real.at(now), a = clamp((u + 0.05) / 0.1) * (1 - clamp((now - again + 0.1) / 0.3)), y = C.y + d * C.s, r = lerp(r0, 13, far); ctx.save(); ctx.globalAlpha = a; ctx.globalCompositeOperation = 'lighter'; puff(ctx, g.gold, C.x, y, lerp(92, 60, far), a * (0.6 + 0.4 * Math.exp(-u * 2))); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = a; ball(ctx, C.x, y, r, 1);
        ctx.lineWidth = 5; ctx.strokeStyle = pal.accent; for (const k of [0, 0.5]) { const q = mod(u * 0.9 + k, 1); ctx.globalAlpha = a * (1 - q) * 0.95; ctx.beginPath(); ctx.arc(C.x, y, r + 6 + 58 * q, 0, TAU); ctx.stroke(); }
        ctx.globalAlpha = a * smooth((far - 0.45) / 0.4); const s = 9 * Math.sin(u * 7), ay = y - 24 + s - 90 * (1 - ease.back(u / 0.35)), arrow = (e) => [[C.x, ay + e * 1.5], [C.x - 42 - e * 1.9, ay - 48 - e * 0.9], [C.x - 16 - e, ay - 48 - e * 0.9], [C.x - 16 - e, ay - 150 - e], [C.x + 16 + e, ay - 150 - e], [C.x + 16 + e, ay - 48 - e * 0.9], [C.x + 42 + e * 1.9, ay - 48 - e * 0.9]]; poly(ctx, '#0b1322', arrow(7)); poly(ctx, pal.accent, arrow(0)); ctx.restore();
      }
      if (now < Tw) ball(ctx, C.x, ballY(now), r0, 1); if (ready > 0) { ctx.save(); ctx.globalAlpha = clamp(ready * 3); ball(ctx, C.x, C.y - hang - 44 * (1 - ready), r0, 1); ctx.restore(); }
      ctx.restore(); if (now >= Tc && now < Tc + 0.7) { const u = (now - Tc) / 0.7; ctx.save(); ctx.globalCompositeOperation = 'lighter'; puff(ctx, g.gold, C.x, C.y + 4, 150 + 420 * ease.out(u), 0.8 * (1 - u) ** 2); ctx.restore(); }
      for (const o of words(now)) write(ctx, o);
      ctx.restore();
    },
  };
}
