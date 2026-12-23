// planet-drop: the same ball is let go from the same height on several worlds at the same moment. Real time and no air: the
// clock on screen is the clock of the video. The fall is solved exactly (height = h - g t^2 / 2), so a landing time is
// sqrt(2h / g) from the `g` in the preset and no time is ever typed in. Worlds with a ground give back `bounce` of the
// speed; gas giants have none, so the ball sinks into their clouds. One world stays under a "?" (its ball hangs there and
// hardly moves) until all the others have landed (climax); then the cover comes off.
// Two rows: when the fast row is done it shrinks into a strip of results and the slow row gets the whole height.
// At the end everything runs back (`rewind` s): the balls fly up, the clock returns to 0.0, so the Short loops without a jump.
// Nothing is random: the seed only moves the craters and the dust.
import { RNG } from '../core/rng.js';
import { rgba, mix, clamp, lerp, ease, canvas, hex, shade, roundRect } from '../core/gfx.js';

const TAU = Math.PI * 2;

// ---------- the worlds, drawn once each in a [-1, 1] square (y down, light from the upper left) ----------
const oval = (x, a, b, rx, ry = rx, rot = 0) => { x.beginPath(); x.ellipse(a, b, rx, ry, rot, 0, TAU); x.fill(); };
const poly = (x, pts) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fill(); };
const soft = (x, px, fn) => { x.save(); x.filter = `blur(${px}px)`; fn(); x.restore(); };
const bands = (x, list, wave = 0.012) => list.forEach(([y0, y1, col], i) => {
  x.fillStyle = col; x.beginPath(); const N = 28;
  for (let k = 0; k <= N; k++) { const u = -1 + (2 * k) / N; x.lineTo(u, y0 + Math.sin(u * (5 + (i % 3)) + i * 1.7) * wave); }
  for (let k = N; k >= 0; k--) { const u = -1 + (2 * k) / N; x.lineTo(u, y1 + 0.004 + Math.sin(u * (5 + ((i + 1) % 3)) + (i + 1) * 1.7) * wave); }
  x.closePath(); x.fill();
});
// a crater, squeezed toward the edge of the disc the way a round thing on a globe is
function crater(x, a, b, s, dark, light) {
  const d = Math.min(0.97, Math.hypot(a, b)), sq = Math.sqrt(1 - d * d), rot = Math.atan2(b, a);
  x.fillStyle = light; oval(x, a + s * 0.14, b + s * 0.16, s * sq * 1.08, s * 1.08, rot); x.fillStyle = dark; oval(x, a, b, s * sq, s, rot);
}
const scatter = (r, n, lo, hi, fn) => { for (let i = 0; i < n; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.95; fn(Math.cos(a) * d, Math.sin(a) * d, lerp(lo, hi, Math.pow(r(), 2.4))); } };

function globe(q, base, paint, o = {}) {
  const pad = o.pad ?? 1.28, c = canvas(q * 2 * pad, q * 2 * pad), x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.scale(q, q);
  if (o.air) { const g = x.createRadialGradient(0, 0, 0.92, 0, 0, 1.24); g.addColorStop(0, rgba(o.air, 0.6)); g.addColorStop(1, rgba(o.air, 0)); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1.24, 0, TAU); x.fill(); }
  if (o.back) o.back(x);
  x.save(); x.beginPath(); x.arc(0, 0, 1, 0, TAU); x.clip(); x.fillStyle = rgba(base); x.fillRect(-1, -1, 2, 2); paint(x);
  const g = x.createRadialGradient(-0.4, -0.44, 0.04, -0.12, -0.14, 1.24); g.addColorStop(0, 'rgba(255,255,255,0.36)'); g.addColorStop(0.36, 'rgba(255,255,255,0.05)'); g.addColorStop(0.62, 'rgba(0,0,12,0.1)'); g.addColorStop(1, 'rgba(0,0,16,0.72)');
  x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore();
  x.strokeStyle = rgba(o.rim || shade(base, 0.55), 0.6); x.lineWidth = 0.028; x.lineCap = 'round'; x.beginPath(); x.arc(0, 0, 0.985, Math.PI * 0.92, Math.PI * 1.72); x.stroke();
  if (o.front) o.front(x);
  return { c, pad };
}
function saturnRing(x, front) {
  x.save(); x.rotate(-0.3); x.lineWidth = 0.017;
  for (let k = 1.24; k < 1.9; k += 0.012) {
    const [col, a] = k < 1.4 ? ['#a8956f', 0.35] : k < 1.66 ? ['#efdfb8', 0.95] : k < 1.72 ? ['#efdfb8', 0.06] : ['#d3c092', 0.82];
    x.strokeStyle = rgba(mix(col, '#7d6a48', 0.22 * Math.abs(Math.sin(k * 47))), a); x.beginPath(); x.ellipse(0, 0, k, k * 0.3, 0, front ? 0 : Math.PI, front ? Math.PI : TAU); x.stroke();
  }
  x.restore();
}
// coastlines as [lon, lat], turned into a globe seen from over 18 E, 8 N
const LAND = {
  africa: [[-6, 35.8], [3, 37], [10, 37.2], [11, 33.5], [20, 31], [25, 31.8], [32, 31.2], [35, 27], [37, 21], [43, 12], [51, 12], [47, 4], [41, -2], [39, -7], [40.5, -15], [35, -20], [35.5, -24], [32.5, -28], [28, -33], [19.5, -34.8], [17, -29], [14.5, -22], [12, -17], [13.5, -10], [12, -5], [9, -1], [9.5, 4], [4, 6.3], [-4, 5], [-8, 4.4], [-13, 9], [-17, 14.5], [-16.5, 21], [-13, 27.5], [-9.5, 31]],
  sahara: [[-14, 27], [-6, 34], [10, 33], [20, 30], [32, 30], [36, 22], [35, 15], [20, 14], [5, 15], [-14, 17]],
  europe: [[-9, 37], [-9, 43], [-1.5, 43.5], [-1, 46], [-4.5, 48.5], [2, 51], [8, 54], [8, 57], [12, 54.5], [20, 55], [24, 59], [30, 60], [22, 60.5], [21.5, 63], [25, 65.5], [17, 61], [16, 56], [12.5, 56], [11, 59], [5.5, 59], [5, 62], [14, 67.5], [25, 71], [45, 68], [70, 69], [95, 72], [100, 50], [95, 20], [88, 22], [80, 14], [77, 8], [72.5, 20], [66, 25], [57, 26.5], [50, 30], [51, 25], [56, 26], [59, 22], [52, 16.5], [45, 12.8], [43, 13], [39, 21], [35, 28], [34.5, 31.5], [36, 36.5], [30, 36.5], [26, 38], [29, 41], [23, 37], [19.5, 41], [13.5, 45.5], [18, 40], [16, 38], [12, 42], [8.5, 44.3], [3.2, 43], [0, 39.5], [-2, 36.8], [-5.5, 36]],
  madagascar: [[49, -12], [50, -16], [47, -25], [44, -24], [44, -17]],
};
const onGlobe = ([lon, lat]) => { const R = Math.PI / 180, l = (lon - 18) * R, p = lat * R, p0 = 8 * R; const a = Math.cos(p) * Math.sin(l), b = -(Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(l)), back = Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(l) < 0; const d = Math.hypot(a, b) || 1; return back ? [a / d, b / d] : [a, b]; };

const ART = {
  MER: { dust: '#cfc4b6', make: (q, r) => globe(q, '#a59a8e', (x) => {
    soft(x, q * 0.05, () => { x.fillStyle = 'rgba(92,84,78,0.5)'; oval(x, -0.35, 0.25, 0.45, 0.3, 0.4); oval(x, 0.45, -0.3, 0.35, 0.25); });
    scatter(r, 46, 0.03, 0.2, (a, b, s) => crater(x, a, b, s, 'rgba(98,89,82,0.85)', 'rgba(205,196,184,0.75)'));
    x.strokeStyle = 'rgba(236,230,220,0.55)'; x.lineWidth = 0.02; for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.2; x.beginPath(); x.moveTo(0.3 + Math.cos(a) * 0.07, 0.42 + Math.sin(a) * 0.07); x.lineTo(0.3 + Math.cos(a) * (0.24 + 0.16 * r()), 0.42 + Math.sin(a) * (0.24 + 0.16 * r())); x.stroke(); } x.fillStyle = '#f1ece4'; oval(x, 0.3, 0.42, 0.075);
  }) },
  VEN: { dust: '#f8e3b0', make: (q) => globe(q, '#e6bd72', (x) => soft(x, q * 0.035, () => {
    const s = (col, w, y, k, a) => { x.strokeStyle = rgba(col, a); x.lineWidth = w; x.beginPath(); for (let i = 0; i <= 30; i++) { const u = -1.05 + (2.1 * i) / 30; x.lineTo(u, y + k * (Math.abs(u - 0.25) - 0.4) + 0.035 * Math.sin(u * 7 + y * 9)); } x.stroke(); };
    s('#fbecc6', 0.17, -0.62, -0.3, 0.9); s('#c98f45', 0.1, -0.4, -0.28, 0.7); s('#fff3d6', 0.13, -0.2, -0.16, 0.9); s('#d39c52', 0.12, 0.02, 0.02, 0.65); s('#fbeac2', 0.16, 0.24, 0.18, 0.95); s('#c58a42', 0.1, 0.46, 0.28, 0.7); s('#f7e0ae', 0.14, 0.7, 0.32, 0.9);
  }), { air: '#ffd98a' }) },
  EAR: { dust: '#bfe3ff', make: (q) => globe(q, '#1f6fd8', (x) => {
    const g = x.createRadialGradient(-0.2, -0.2, 0.1, 0, 0, 1); g.addColorStop(0, '#3f9bf2'); g.addColorStop(1, '#154fae'); x.fillStyle = g; x.fillRect(-1, -1, 2, 2);
    x.fillStyle = '#4ea84a'; poly(x, LAND.africa.map(onGlobe)); poly(x, LAND.europe.map(onGlobe)); poly(x, LAND.madagascar.map(onGlobe));
    soft(x, q * 0.03, () => { x.fillStyle = '#e3c27a'; poly(x, LAND.sahara.map(onGlobe)); x.fillStyle = 'rgba(227,194,122,0.95)'; poly(x, [[37, 27], [45, 30], [55, 21], [46, 15]].map(onGlobe)); x.fillStyle = 'rgba(40,130,58,0.8)'; oval(x, 0.05, 0.14, 0.2, 0.13); });
    x.fillStyle = '#f4faff'; oval(x, 0, 1.02, 0.62, 0.16); oval(x, 0.05, -1.03, 0.45, 0.12);
    soft(x, q * 0.022, () => { x.strokeStyle = 'rgba(255,255,255,0.82)'; x.lineCap = 'round'; for (const [a, b, w, l, k] of [[-0.62, -0.3, 0.06, 0.34, 0.1], [-0.5, 0.42, 0.075, 0.5, -0.12], [0.3, 0.6, 0.07, 0.5, 0.1], [0.62, 0.02, 0.05, 0.25, 0.12], [-0.05, -0.62, 0.05, 0.4, 0.08], [-0.72, 0.08, 0.045, 0.2, -0.05]]) { x.lineWidth = w; x.beginPath(); x.moveTo(a - l / 2, b); x.quadraticCurveTo(a, b + k * 1.6, a + l / 2, b + k * 0.4); x.stroke(); } });
  }, { air: '#69b7ff', rim: '#d6f0ff' }) },
  MOO: { dust: '#e2e2e6', make: (q, r) => globe(q, '#d2d2d6', (x) => {
    soft(x, q * 0.03, () => { x.fillStyle = 'rgba(112,114,124,0.88)'; for (const [a, b, rx, ry, k] of [[-0.24, -0.44, 0.27, 0.24, 0], [0.17, -0.4, 0.15, 0.15, 0], [0.36, -0.14, 0.21, 0.17, 0.3], [0.68, -0.28, 0.07, 0.11, 0.2], [0.6, 0.06, 0.1, 0.16, 0.1], [0.42, 0.2, 0.08, 0.09, 0], [-0.62, -0.12, 0.2, 0.42, 0.15], [-0.36, 0.02, 0.26, 0.16, 0], [-0.5, 0.36, 0.11, 0.11, 0], [-0.18, 0.3, 0.2, 0.15, 0], [0, -0.74, 0.4, 0.05, 0]]) oval(x, a, b, rx, ry, k); });
    scatter(r, 34, 0.02, 0.085, (a, b, s) => crater(x, a, b, s, 'rgba(140,140,150,0.6)', 'rgba(244,244,248,0.7)'));
    x.strokeStyle = 'rgba(250,250,255,0.6)'; x.lineWidth = 0.018; for (let i = 0; i < 13; i++) { const a = (i / 13) * TAU, l = 0.2 + 0.3 * r(); x.beginPath(); x.moveTo(-0.08 + Math.cos(a) * 0.07, 0.7 + Math.sin(a) * 0.05); x.lineTo(-0.08 + Math.cos(a) * l, 0.7 + Math.sin(a) * l * 0.75); x.stroke(); }
    x.fillStyle = '#ffffff'; oval(x, -0.08, 0.7, 0.07, 0.05); oval(x, -0.3, -0.13, 0.045);
  }) },
  MAR: { dust: '#f0a27c', make: (q, r) => globe(q, '#cf5d38', (x) => {
    soft(x, q * 0.045, () => { x.fillStyle = 'rgba(240,150,100,0.55)'; oval(x, -0.35, -0.35, 0.5, 0.3, 0.2); x.fillStyle = 'rgba(110,42,30,0.8)'; poly(x, [[0.32, -0.3], [0.72, -0.34], [0.66, 0.02], [0.52, 0.3], [0.42, 0.05]]); oval(x, -0.35, 0.56, 0.62, 0.15, 0.14); oval(x, 0.34, 0.66, 0.3, 0.1, -0.2); oval(x, -0.2, -0.66, 0.4, 0.07, -0.08); });
    x.strokeStyle = 'rgba(92,30,22,0.9)'; x.lineWidth = 0.035; x.lineCap = 'round'; x.beginPath(); x.moveTo(-0.62, 0.02); x.quadraticCurveTo(-0.34, 0.06, -0.06, 0.24); x.moveTo(-0.36, 0.03); x.lineTo(-0.2, 0.13); x.stroke();
    scatter(r, 16, 0.02, 0.07, (a, b, s) => crater(x, a, b, s, 'rgba(120,48,32,0.55)', 'rgba(240,160,118,0.5)'));
    x.fillStyle = 'rgba(150,62,42,0.7)'; oval(x, -0.6, -0.24, 0.09); x.fillStyle = 'rgba(238,150,108,0.9)'; oval(x, -0.6, -0.24, 0.05);
    x.fillStyle = '#fff6ee'; oval(x, 0.02, -0.98, 0.36, 0.13); oval(x, 0, 1.0, 0.22, 0.07);
  }, { air: '#ff9a6b' }) },
  JUP: { dust: '#f3dcb6', make: (q) => globe(q, '#e6cfa9', (x) => {
    bands(x, [[-1, -0.72, '#a27c62'], [-0.72, -0.54, '#d9bb94'], [-0.54, -0.43, '#b7875f'], [-0.43, -0.31, '#efddbd'], [-0.31, -0.1, '#b2603a'], [-0.1, 0.15, '#f6ead2'], [0.15, 0.38, '#c0764a'], [0.38, 0.54, '#e9d3ad'], [0.54, 0.64, '#b78a66'], [0.64, 0.78, '#d6b68e'], [0.78, 1, '#9c785f']], 0.014);
    x.strokeStyle = 'rgba(122,62,38,0.45)'; x.lineWidth = 0.018; for (const y of [-0.2, 0.25, 0.02]) { x.beginPath(); for (let k = 0; k <= 40; k++) { const u = -1 + k / 20; x.lineTo(u, y + 0.022 * Math.sin(u * 17 + y * 20)); } x.stroke(); }
    x.fillStyle = '#f4e2c0'; oval(x, 0.3, 0.36, 0.3, 0.17); x.fillStyle = '#c9492a'; oval(x, 0.3, 0.36, 0.235, 0.125); x.fillStyle = '#e57a50'; oval(x, 0.29, 0.355, 0.13, 0.06);
  }, { air: '#e8c79a' }) },
  SAT: { size: 0.76, dust: '#f6e4b8', make: (q) => globe(q, '#ecd6a2', (x) => {
    bands(x, [[-1, -0.7, '#c4a56f'], [-0.7, -0.42, '#e0c48d'], [-0.42, -0.16, '#f4e2b8'], [-0.16, 0.1, '#e4ca94'], [0.1, 0.36, '#f7eac9'], [0.36, 0.66, '#dabd86'], [0.66, 1, '#bd9c68']], 0.006);
    x.save(); x.rotate(-0.3); x.strokeStyle = 'rgba(70,48,20,0.42)'; x.lineWidth = 0.09; x.beginPath(); x.ellipse(0, 0.07, 1.36, 0.42, 0, 0, Math.PI); x.stroke(); x.restore();
  }, { pad: 2, back: (x) => saturnRing(x, false), front: (x) => saturnRing(x, true) }) },
  URA: { dust: '#d9fbfb', make: (q) => globe(q, '#93dfe4', (x) => soft(x, q * 0.08, () => { x.fillStyle = 'rgba(220,255,252,0.7)'; oval(x, 0.45, -0.1, 0.4, 0.75, 0.2); x.fillStyle = 'rgba(70,170,190,0.45)'; oval(x, -0.6, 0.1, 0.35, 0.8, 0.2); }), { pad: 1.6, air: '#a8f0f2', back: (x) => { x.strokeStyle = 'rgba(210,240,245,0.55)'; x.lineWidth = 0.03; x.beginPath(); x.ellipse(0, 0, 0.32, 1.5, 0.25, Math.PI / 2, Math.PI * 1.5); x.stroke(); }, front: (x) => { x.strokeStyle = 'rgba(225,250,252,0.8)'; x.lineWidth = 0.03; x.beginPath(); x.ellipse(0, 0, 0.32, 1.5, 0.25, -Math.PI / 2, Math.PI / 2); x.stroke(); } }) },
  NEP: { dust: '#a9c6ff', make: (q) => globe(q, '#2c62e6', (x) => {
    soft(x, q * 0.05, () => bands(x, [[-1, -0.66, '#1c45b8'], [-0.4, -0.16, '#3f7bf6'], [0.12, 0.34, '#2350cf'], [0.62, 1, '#1a3fae']], 0.012));
    soft(x, q * 0.02, () => { x.fillStyle = 'rgba(17,42,122,0.9)'; oval(x, -0.2, 0.24, 0.26, 0.13, -0.05); });
    soft(x, q * 0.012, () => { x.fillStyle = 'rgba(240,247,255,0.92)'; for (const [a, b, l, h] of [[-0.16, 0.4, 0.27, 0.03], [0.28, -0.42, 0.34, 0.022], [0.1, -0.5, 0.22, 0.015], [0.42, 0.62, 0.2, 0.018]]) oval(x, a, b, l, h, -0.08); });
  }, { air: '#5f92ff' }) },
  PLU: { dust: '#f1e2cd', make: (q, r) => globe(q, '#c9ab8b', (x) => {
    soft(x, q * 0.05, () => { x.fillStyle = 'rgba(88,54,40,0.92)'; oval(x, -0.66, 0.34, 0.42, 0.2, 0.12); oval(x, 0.86, 0.3, 0.2, 0.16); x.fillStyle = 'rgba(176,120,84,0.8)'; oval(x, -0.1, -0.7, 0.75, 0.22); x.fillStyle = 'rgba(232,214,190,0.6)'; oval(x, -0.3, -0.2, 0.4, 0.25); });
    scatter(r, 22, 0.02, 0.07, (a, b, s) => crater(x, a, b, s, 'rgba(120,88,68,0.5)', 'rgba(240,222,200,0.5)'));
    soft(x, q * 0.012, () => { x.fillStyle = '#fbf1e2'; x.beginPath(); x.moveTo(0.16, 0.78); x.bezierCurveTo(-0.42, 0.42, -0.34, -0.12, -0.04, -0.12); x.bezierCurveTo(0.1, -0.12, 0.2, -0.02, 0.24, 0.1); x.bezierCurveTo(0.3, -0.06, 0.44, -0.14, 0.58, -0.08); x.bezierCurveTo(0.86, 0.06, 0.66, 0.5, 0.16, 0.78); x.fill(); });
  }) },
  COM: { top: 0.2, dust: '#d8d2c8', make: (q, r) => { // comet 67P: a big lobe, a small lobe and a neck, the famous rubber duck
    const pad = 1.6, c = canvas(q * 2 * pad, q * 2 * pad), x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.scale(q, q);
    const lump = (a0, b0, rx, ry, rot, amp, ph) => { x.beginPath(); for (let i = 0; i <= 110; i++) { const a = (i / 110) * TAU, k = 1 + amp * (Math.sin(a * 3 + ph) + 0.6 * Math.sin(a * 5 + ph * 2.1) + 0.5 * Math.sin(a * 9 + ph * 0.7) + 0.3 * Math.sin(a * 17 + ph)), u = Math.cos(a) * rx * k, v = Math.sin(a) * ry * k; x.lineTo(a0 + u * Math.cos(rot) - v * Math.sin(rot), b0 + u * Math.sin(rot) + v * Math.cos(rot)); } x.closePath(); x.fill(); };
    x.fillStyle = '#827c74'; lump(-0.2, 0.3, 0.84, 0.5, 0.05, 0.035, 1.1); lump(0.6, -0.3, 0.44, 0.38, -0.2, 0.04, 2.6); poly(x, [[0.05, -0.12], [0.34, -0.2], [0.86, -0.02], [0.62, 0.36], [0.1, 0.4]]);
    x.globalCompositeOperation = 'source-atop';
    soft(x, q * 0.05, () => { x.fillStyle = 'rgba(28,26,30,0.6)'; oval(x, 0.42, 0.04, 0.3, 0.1, 0.35); x.fillStyle = 'rgba(190,182,170,0.5)'; oval(x, -0.45, 0.08, 0.4, 0.12, -0.1); oval(x, 0.52, -0.52, 0.28, 0.1, -0.1); });
    for (let i = 0; i < 46; i++) { const big = i % 3 === 0, a = big ? 0.6 + (r() - 0.5) * 0.7 : -0.2 + (r() - 0.5) * 1.5, b = big ? -0.3 + (r() - 0.5) * 0.6 : 0.3 + (r() - 0.5) * 0.8, s = lerp(0.015, 0.1, Math.pow(r(), 2.2)); x.fillStyle = 'rgba(196,188,176,0.55)'; oval(x, a + s * 0.2, b + s * 0.22, s, s * 0.8); x.fillStyle = 'rgba(62,58,58,0.72)'; oval(x, a, b, s, s * 0.8); }
    soft(x, q * 0.012, () => { x.lineCap = 'round'; for (const [a, b, c, d, e, f] of [[-0.95, 0.2, -0.5, 0.02, 0.0, 0.1], [-0.9, 0.42, -0.4, 0.3, 0.2, 0.4], [-0.7, 0.62, -0.2, 0.52, 0.3, 0.58], [0.3, -0.42, 0.6, -0.56, 0.95, -0.4], [0.28, -0.2, 0.6, -0.3, 0.98, -0.18]]) for (const [col, off] of [['rgba(40,37,40,0.34)', 0], ['rgba(222,214,200,0.2)', 0.028]]) { x.strokeStyle = col; x.lineWidth = 0.026; x.beginPath(); x.moveTo(a, b + off); x.quadraticCurveTo(c, d + off, e, f + off); x.stroke(); } });
    const g = x.createLinearGradient(-0.75, -0.75, 0.75, 0.95); g.addColorStop(0, 'rgba(255,246,230,0.5)'); g.addColorStop(0.42, 'rgba(255,246,230,0.04)'); g.addColorStop(0.62, 'rgba(0,0,10,0.2)'); g.addColorStop(1, 'rgba(0,0,12,0.82)'); x.fillStyle = g; x.fillRect(-2, -2, 4, 4);
    x.globalCompositeOperation = 'destination-over'; // thin jets of gas and dust behind it
    soft(x, q * 0.06, () => { for (const [a, l, w] of [[-2.35, 1.25, 0.2], [-1.95, 1.05, 0.13], [-0.45, 1.3, 0.16], [-2.8, 1.15, 0.13]]) { const j = x.createLinearGradient(0.2, 0, 0.2 + Math.cos(a) * l, Math.sin(a) * l); j.addColorStop(0, 'rgba(196,226,255,0.5)'); j.addColorStop(1, 'rgba(196,226,255,0)'); x.fillStyle = j; poly(x, [[0.2, 0], [0.2 + Math.cos(a - w) * l, Math.sin(a - w) * l], [0.2 + Math.cos(a + w) * l, Math.sin(a + w) * l]]); } });
    return { c, pad };
  } },
};

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {}, rng = RNG(preset.seed ?? 1);
  const K = Math.min(W, H) / 1080, H0 = P.height ?? 100, E = P.bounce ?? 0.3, rows = P.rows, x0 = P.left ?? 40, span = P.width ?? 900;
  const lanes = []; rows.forEach((row, ri) => row.forEach((code, ci) => {
    const w = P.worlds[code], T = Math.sqrt((2 * H0) / w.g), lw = span / row.length;
    lanes.push({ code, name: w.name, g: w.g, gas: !!w.gas, hidden: !!w.hidden, T, v: w.g * T, row: ri, col: ci, lw, x: x0 + lw * (ci + 0.5), i: lanes.length, art: ART[code] });
  }));
  const seen = lanes.filter((l) => !l.hidden), last = lanes.find((l) => l.hidden) || null, two = rows.length > 1, staged = two && P.regroup !== false;
  const Tc = Math.max(...seen.map((l) => l.T)), vMax = Math.max(...seen.map((l) => l.v)); // the climax: the slowest world we can see has landed
  const tB = staged ? Math.max(...lanes.filter((l) => l.row === 0 && !l.hidden).map((l) => l.T)) + (P.regroup ?? 0.55) : 1e9, tR = Tc + (P.reveal ?? 1.25), flip = tR + 0.5, MOVE = 0.8;
  const back = P.rewind ?? 0.9, tU = back ? Tc + (preset.tail ?? 4) - (preset.end?.loop === false ? 0 : Number(preset.end?.loop ?? 0.6)) - back : 1e9, rew = (now) => (now <= tU ? 0 : ease.inOut((now - tU) / back));
  const clock = (now) => lerp(now, 0, rew(now)), shown = (now) => (now <= tU ? clamp((now - flip) / 0.4) : 1 - clamp((now - tU - back * 0.3) / (back * 0.45))); // how far the cover is off, 0 to 1
  lanes.forEach((l) => { l.hit = l.v / vMax; l.pitch = (P.pitch ?? 150) * Math.pow(27.3 / l.v, 0.85); });

  // where a ball is at time t: { h: metres over the ground, v: m/s downwards }
  const vStop = (l) => Math.sqrt(2 * l.g * (P.stopBounce ?? 0.25));
  function where(l, t) {
    if (t <= 0) return { h: H0, v: 0 };
    if (t < l.T) return { h: H0 - 0.5 * l.g * t * t, v: l.g * t };
    let a = t - l.T; if (l.gas) return { h: -l.v * a, v: l.v, sunk: a };
    let u = l.v * E; while (u > vStop(l)) { const T = (2 * u) / l.g; if (a < T) return { h: u * a - 0.5 * l.g * a * a, v: l.g * a - u, down: true }; a -= T; u *= E; }
    return { h: 0, v: 0, down: true };
  }

  const ballAt = (l, now) => { const m = where(l, now), u = rew(now); return u > 0 ? { h: lerp(Math.max(0, m.h), H0, u), v: 0, up: u } : m; };

  // every sound event of the run, known up front
  const all = [{ t: 0.02, type: 'release', x: 0.5 }], put = (t, type, o) => all.push({ t: +t.toFixed(4), type, ...o });
  for (const l of seen) {
    const x = +((l.x * K) / W).toFixed(3); put(l.T, 'land', { who: l.name, v: +l.hit.toFixed(3), f: +l.pitch.toFixed(1), x }); put(l.T, l.gas ? 'cloud' : 'rock', { v: +l.hit.toFixed(3), f: +l.pitch.toFixed(1), x });
    if (!l.gas) { let u = l.v * E, t = l.T; while (u > vStop(l)) { t += (2 * u) / l.g; put(t, 'bounce', { v: +(u / vMax).toFixed(3), f: +(l.pitch * 1.25).toFixed(1), x }); u *= E; } }
  }
  for (let s = 1; s < Math.min(tU, tR + 60); s++) put(s, s < Tc ? 'tick' : 'tock', { n: s, x: 0.5 });
  if (back) put(tU, 'rewind', { x: 0.5 }); if (staged) put(tB, 'slide', { x: 0.5 }); if (last) { put(tR, 'slide', { x: 0.6 }); put(flip + 0.2, 'open', { x: 0.5 }); for (let s = Math.ceil(flip + 0.1); s < tU && s < tR + 60; s++) put(s, 'slow', { n: s, x: 0.5 }); } put(Tc, 'climax', { who: seen.find((l) => l.T === Tc).name, x: 0.5 });
  all.sort((a, b) => a.t - b.t);
  const events = [], curves = { fall: [] }; let t = 0, next = 0, climax = null;

  // the layout in three stages, in px of a 1080 x 1920 page: both rows, the fast row as a strip, the last world on its own
  const tops = P.tops || (two ? [512, 1046] : [520]), grounds = P.grounds || (two ? [800, 1336] : [1336]), fit = (l) => Math.min(P.planet ?? 70, l.lw / 2 - 14);
  const A = (l) => ({ x: l.x, top: tops[l.row], ground: grounds[l.row], R: fit(l), rb: P.ball ?? 27, name: 1, timeY: (tops[l.row] + grounds[l.row]) / 2, ts: 62, panel: 1, h: 0 });
  const strip = (l, y, x) => ({ x: x ?? l.x, top: y - 46, ground: y, R: 40, rb: 12, name: 0, timeY: y + 80 + 36, ts: 46, panel: 0, h: 0 });
  const B = (l) => (!staged ? A(l) : l.row === 0 ? strip(l, 520) : { ...A(l), top: 742, R: Math.min(74, l.lw / 2 - 13), rb: P.ballBig ?? 30, timeY: 1040, ts: 68, h: 1 });
  const row2 = lanes.filter((l) => l.row === rows.length - 1 && !l.hidden);
  const C = (l) => (l === last ? { x: 490, top: 900, ground: 1262, R: 170, rb: 40, name: 1, timeY: 1080, ts: 70, panel: 0, h: 0 } : l.row === 0 && two ? strip(l, 520) : strip(l, two ? 690 : 520, 490 + (row2.indexOf(l) - (row2.length - 1) / 2) * Math.min(180, 900 / row2.length)));
  const blend = (a, b, u) => { if (u <= 0) return a; if (u >= 1) return b; const o = {}; for (const k in a) o[k] = lerp(a[k], b[k], u); return o; };
  function place(l, now) { const o = blend(blend(blend(A(l), B(l), ease.inOut((now - tB) / MOVE)), C(l), last ? ease.inOut((now - tR) / MOVE) : 0), A(l), rew(now)), q = {}; for (const k in o) q[k] = ['name', 'panel', 'h'].includes(k) ? o[k] : o[k] * K; return q; }

  const pics = new Map(), pic = (l) => { let s = pics.get(l.code); if (!s) { const q = Math.round((l.hidden ? 200 : 150) * K); s = { ...l.art.make(q, RNG((preset.seed ?? 1) * 131 + l.i * 17)), q }; pics.set(l.code, s); } return s; };
  const ballCol = pal.ball || '#ff3f6c'; let ballPic = null;
  const ball = (ctx, x, y, r, a = 1) => {
    if (!ballPic) { const q = 80; ballPic = canvas(q * 2 + 8, q * 2 + 8); const c = ballPic.getContext('2d'); c.translate(q + 4, q + 4); c.scale(q, q); c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.clip(); c.fillStyle = rgba(ballCol); c.fillRect(-1, -1, 2, 2); const g = c.createRadialGradient(-0.34, -0.4, 0.05, -0.05, -0.05, 1.12); g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.16, 'rgba(255,255,255,0.6)'); g.addColorStop(0.42, 'rgba(255,255,255,0.04)'); g.addColorStop(1, 'rgba(70,0,30,0.5)'); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.strokeStyle = 'rgba(255,225,235,0.9)'; c.lineWidth = 0.13; c.beginPath(); c.arc(0, 0, 0.945, 0, TAU); c.stroke(); }
    if (a <= 0) return; ctx.save(); ctx.globalAlpha = a; const g = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 2.1); g.addColorStop(0, rgba(ballCol, 0.45)); g.addColorStop(1, rgba(ballCol, 0)); ctx.fillStyle = g; ctx.fillRect(x - r * 2.2, y - r * 2.2, r * 4.4, r * 4.4); const s = r * (ballPic.width / 160); ctx.drawImage(ballPic, x - s, y - s, s * 2, s * 2); ctx.restore();
  };
  const dust = lanes.map((l, i) => { const r = RNG((preset.seed ?? 1) * 77 + i); return Array.from({ length: l.gas ? 16 : 20 }, () => ({ a: r.range(-1, 1), v: r.range(0.35, 1), s: r.range(0.5, 1), d: r.range(0.55, 1.15) })); });

  let meter = null; const width = (s, size, fam = 'Lilita', w = 400) => { meter = meter || canvas(4, 4).getContext('2d'); meter.font = `${w} ${size}px ${fam}`; return meter.measureText(s).width; };
  function words(ctx, s, x, y, size, col, a = 1, align = 'center') { if (a <= 0) return; ctx.save(); ctx.globalAlpha = a; ctx.font = `400 ${size}px Lilita`; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.2; ctx.strokeStyle = 'rgba(0,0,0,0.92)'; ctx.strokeText(s, x, y); ctx.fillStyle = rgba(col); ctx.fillText(s, x, y); ctx.restore(); }
  const bigger = (p) => clamp((p.R / K - 74) / 96), nameOf = (l, now) => (l.hidden && shown(now) < 0.5 ? '???' : l.name), timeOf = (l) => `${l.T.toFixed(1)} s`;
  const nameSize = (l, now, p) => { const z = l.hidden ? bigger(p) : 0, s = lerp(P.nameSize ?? 38, 54, z) * K, w = width(nameOf(l, now), s), m = lerp(l.lw - 34, 420, z) * K; return w > m ? (s * m) / w : s; };
  const nameY = (l, p) => p.ground + (l.hidden ? lerp(2 * p.R, 1.2 * p.R, bigger(p)) : 2 * p.R) + 26 * K;
  const clockY = (P.clockY ?? 400) * K, clockS = (P.clockSize ?? 98) * K;
  const callNow = (now) => { const c = last && (P.calls || []).find(([a, b]) => now >= a && now <= b); return c ? { text: c[2], a: clamp((now - c[0]) / 0.2) * clamp((c[1] - now) / 0.3) } : null; };
  const fell = (now) => `FELL ${Math.floor(50 * last.g * now * now)} CM`; // centimetres: 100 x g t^2 / 2
  const left = (now, l) => where(l, now).h;

  return {
    get t() { return t; }, get count() { return Math.floor(t); }, get countAt() { return -9; }, get climax() { return climax; },
    get winner() { return last ? `${Math.round(last.T / 60)} MINUTES` : seen.find((l) => l.T === Tc).name; }, get note() { return `${Tc.toFixed(1)} SECONDS`; },
    events, curves,
    info() { return { score: 0, line: lanes.slice().sort((a, b) => a.T - b.T).map((l) => `${l.name} ${l.T < 60 ? l.T.toFixed(2) + ' s' : (l.T / 60).toFixed(1) + ' min'}`).join(', ') }; },
    step() {
      t = Math.round((t + 1 / fps) * 1e6) / 1e6; while (next < all.length && all[next].t <= t) events.push(all[next++]);
      if (climax == null && t >= Tc) climax = Tc;
      curves.fall.push(+Math.max(0, ...seen.map((l) => (t < l.T ? l.g * t : 0)).map((v) => v / vMax)).toFixed(4));
    },
    checksum() { return lanes.map((l) => where(l, t).h.toFixed(6)).join(',') + `|${t.toFixed(6)}`; },
    boxes(now) {
      const out = [], add = (kind, text, x, y, size, align = 'center') => { const w = width(text, size); out.push({ kind, text, x: align === 'left' ? x : x - w / 2, y: y - size * 0.45, w, h: size * 0.86 }); };
      out.push({ kind: 'clock', text: clock(now).toFixed(1), x: W / 2 - 150 * K, y: clockY - clockS * 0.4, w: 300 * K, h: clockS * 0.8 });
      for (const l of lanes) { const p = place(l, now); if (p.name > 0.5) add('name', nameOf(l, now), p.x, nameY(l, p), nameSize(l, now, p)); if (now >= l.T && now <= tU) add('time', timeOf(l), p.x, p.timeY, p.ts); }
      if (last && now > flip + 0.5 && now <= tU) { const p = place(last, now); add('fell', fell(now), p.x + 66 * K, p.top, 70 * K, 'left'); }
      const cn = callNow(now); if (cn && cn.a > 0.5) { const p = place(last, now), s = 46 * K, w = width(cn.text, s); out.push({ kind: 'call', text: cn.text, x: p.x - 92 * K - w, y: p.top - s * 0.45, w, h: s * 0.86 }); }
      return out;
    },
    draw(ctx, { t: now }) {
      let sx = 0, sy = 0; for (const l of seen) { const a = now - l.T; if (a >= 0 && a < 0.6) { const q = 11 * K * l.hit * l.hit * Math.exp(-a * 9); sx += Math.sin(a * 88 + l.i) * q * 0.45; sy += Math.cos(a * 74) * q; } }
      ctx.save(); ctx.translate(sx, sy);
      const order = lanes.filter((l) => !l.hidden).concat(last ? [last] : []);
      // 1) the lanes: a faint plate and a scale with a mark every tenth of the way
      for (const l of order) {
        const p = place(l, now); if (p.panel > 0.01) { const w = (l.lw - 10) * K, y = p.top - 44 * K, h = nameY(l, p) + 28 * K - y; roundRect(ctx, p.x - w / 2, y, w, h, 22 * K); ctx.fillStyle = l.hidden ? rgba(pal.accent || '#ffd23f', 0.1 * p.panel) : rgba('#ffffff', 0.05 * p.panel); ctx.fill(); if (l.hidden) { ctx.strokeStyle = rgba(pal.accent || '#ffd23f', 0.45 * p.panel); ctx.lineWidth = 3 * K; ctx.setLineDash([14 * K, 10 * K]); ctx.stroke(); ctx.setLineDash([]); } }
        const D = p.ground - p.rb - p.top, a = l.hidden ? Math.max(p.panel, clamp((now - tR) / 0.8)) : p.panel; if (D < 60 * K || a <= 0.01) continue;
        ctx.lineWidth = 3 * K; ctx.lineCap = 'round'; for (let k = 0; k <= 10; k++) { const y = p.top + p.rb + (D * k) / 10, w = (k % 5 ? 9 : 20) * K; ctx.strokeStyle = rgba('#ffffff', (k % 5 ? 0.13 : 0.24) * a); ctx.beginPath(); ctx.moveTo(p.x - w, y); ctx.lineTo(p.x + w, y); ctx.stroke(); }
      }
      // 2) balls, worlds, dust
      for (const l of order) {
        const p = place(l, now), m = ballAt(l, now), D = p.ground - p.rb - p.top, k = D / H0, y = p.ground - p.rb - m.h * k, land = now - l.T;
        const ru = rew(now), hold = ru ? 1 - clamp((ru - 0.75) / 0.25) : clamp(now / 0.22), ca = ru ? clamp((ru - 0.6) / 0.4) : 1 - clamp((now - 0.35) / 0.5); // the two arms that held the ball swing open at 0.0
        if (ca > 0) { ctx.save(); ctx.globalAlpha = ca; ctx.strokeStyle = '#c9d6f2'; ctx.lineWidth = 6 * K; ctx.lineCap = 'round'; for (const s of [-1, 1]) { ctx.save(); ctx.translate(p.x + s * 5 * K, p.top - p.rb - 14 * K); ctx.rotate(-s * 0.95 * ease.out(hold)); ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(s * (p.rb + 12 * K), 2 * K, s * (p.rb + 1 * K), p.rb + 20 * K); ctx.stroke(); ctx.restore(); } ctx.restore(); }
        const falling = land < 0 && m.v > 0; if (falling && !l.hidden) { const m0 = where(l, Math.max(0, now - 0.3)), y0 = p.ground - p.rb - m0.h * k, len = y - y0; if (len > 3 * K) { const g = ctx.createLinearGradient(0, y0, 0, y); g.addColorStop(0, rgba('#ffffff', 0)); g.addColorStop(1, rgba(mix(ballCol, '#ffffff', 0.45), 0.7)); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(p.x - p.rb * 0.25, y0); ctx.lineTo(p.x + p.rb * 0.25, y0); ctx.lineTo(p.x + p.rb * 0.88, y); ctx.lineTo(p.x - p.rb * 0.88, y); ctx.closePath(); ctx.fill(); } }
        const under = m.sunk != null; if (under && m.sunk < 0.5) ball(ctx, p.x, y, p.rb, 1 - clamp(m.sunk / 0.4)); // into the clouds: behind the disc
        // the world itself, knocked down a little by the hit
        const s = pic(l), size = (l.art.size ?? 1) * p.R, dip = land >= 0 ? 12 * K * l.hit * Math.exp(-land * 7) * Math.sin(land * 26) * (p.R / (70 * K)) : 0;
        let cy = p.ground + size + dip, sxx = 1, cover = false;
        if (l.hidden) { const u = shown(now), big = bigger(p); sxx = Math.abs(Math.cos(Math.PI * u)); cover = u < 0.5; cy = p.ground + (cover ? p.R * lerp(1, 0.72, big) : (l.art.top ?? 1) * p.R); }
        const wob = l.hidden && cover ? Math.sin(now * 7) * 0.05 * clamp((now - tR + 0.2) / 0.3) * (now <= tU ? 1 : 0) : 0;
        ctx.save(); ctx.translate(p.x, cy); ctx.rotate(wob); ctx.scale(Math.max(0.02, sxx), 1);
        if (cover) { const R = p.R * lerp(1, 0.72, bigger(p)), spin = clock(now) * 0.5, g = ctx.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R); g.addColorStop(0, '#5b6fae'); g.addColorStop(1, '#1a2348'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill(); ctx.strokeStyle = rgba(pal.accent || '#ffd23f'); ctx.lineWidth = 5 * K; ctx.setLineDash([R * 0.24, R * 0.16]); ctx.beginPath(); ctx.arc(0, 0, R - 5 * K, spin, spin + TAU); ctx.stroke(); ctx.setLineDash([]); words(ctx, '?', 0, R * 0.06, R * 1.35, pal.accent || '#ffd23f'); }
        else { const w = (size / s.q) * s.c.width; ctx.drawImage(s.c, -w / 2, -w / 2, w, w); }
        ctx.restore();
        if (!under) ball(ctx, p.x, y + (m.down ? dip : 0), p.rb, l.gas && m.up ? clamp(m.up * 6) : 1);
        if (land >= 0 && land < 1.4) {
          const z = p.R / 70, q = land / 0.45, col = l.art.dust; if (q < 1) { ctx.strokeStyle = rgba('#ffffff', 0.9 * (1 - q)); ctx.lineWidth = (3 + 9 * (1 - q)) * z; ctx.beginPath(); ctx.ellipse(p.x, p.ground, (16 + 78 * ease.out(q)) * z, (7 + 24 * ease.out(q)) * z, 0, 0, TAU); ctx.stroke(); }
          for (const f of dust[l.i]) { const u = land / f.d; if (u >= 1) continue; const go = (0.45 + 0.75 * l.hit) * z; if (l.gas) { const X = p.x + f.a * 74 * go * ease.out(u), Y = p.ground + 6 * z - (6 + 70 * f.v * (1 - Math.abs(f.a) * 0.6) * ease.out(u)) * go, R = (24 + 30 * ease.out(u)) * f.s * z, g = ctx.createRadialGradient(X, Y, 0, X, Y, R); g.addColorStop(0, rgba(mix(col, '#ffffff', 0.4), 0.85 * (1 - u))); g.addColorStop(0.5, rgba(col, 0.5 * (1 - u))); g.addColorStop(1, rgba(col, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X, Y, R, 0, TAU); ctx.fill(); } else { ctx.fillStyle = rgba(col, 0.95 * (1 - u)); const G = 260 + (l.g / 9.8) * 420; ctx.beginPath(); ctx.arc(p.x + f.a * 170 * go * land, p.ground - (230 * f.v * go * land - 0.5 * G * land * land) * z, (3 + 4.5 * f.s) * z, 0, TAU); ctx.fill(); } }
        }
      }
      // 3) the words: names, landing times, metres to go
      for (const l of order) {
        const p = place(l, now), land = now - l.T, m = ballAt(l, now), nm = nameOf(l, now); words(ctx, nm, p.x, nameY(l, p), nameSize(l, now, p), l.hidden ? pal.accent || '#ffd23f' : '#ffffff', p.name * (l.hidden ? Math.abs(Math.cos(Math.PI * shown(now))) : 1));
        if (p.h > 0.02 && land < 0 && P.meters !== false) { const y = p.ground - p.rb - (m.h * (p.ground - p.rb - p.top)) / H0, a = p.h * clamp((m.h - 9) / 5); words(ctx, `${Math.round(m.h)} m`, p.x, y + p.rb + 30 * K, 36 * K, l.hidden ? pal.accent || '#ffd23f' : '#e9f0ff', a); }
        if (land >= 0 && !l.hidden) { const z = ease.back(land / 0.3), hot = l.T === Tc ? 1 : 1 - clamp((land - 0.5) / 0.6); ctx.save(); ctx.translate(p.x, p.timeY); ctx.scale(z, z); words(ctx, timeOf(l), 0, 0, p.ts, mix('#ffffff', pal.accent || '#ffd23f', hot), clamp(land / 0.08) * (1 - clamp((now - tU) / 0.2))); ctx.restore(); }
      }
      const cn = callNow(now); if (cn && cn.a > 0) { const ca2 = cn.a, p = place(last, now), nudge = Math.sin(now * 8) * 5 * K, xa = p.x - 86 * K + nudge; words(ctx, cn.text, p.x - 92 * K, p.top, 46 * K, pal.accent || '#ffd23f', ca2, 'right'); ctx.save(); ctx.globalAlpha = ca2; ctx.fillStyle = rgba(pal.accent || '#ffd23f'); ctx.strokeStyle = 'rgba(0,0,0,0.9)'; ctx.lineWidth = 7 * K; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(xa + 36 * K, p.top); ctx.lineTo(xa + 6 * K, p.top - 20 * K); ctx.lineTo(xa + 6 * K, p.top + 20 * K); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore(); }
      if (last && now > flip + 0.3) { const p = place(last, now), a = clamp((now - flip - 0.3) / 0.2) * (1 - clamp((now - tU) / 0.15)); words(ctx, fell(now), p.x + 66 * K, p.top, 70 * K, '#ffffff', a, 'left'); }
      ctx.restore();
      // 4) the clock: fixed-width digits, a hand that goes round once a second
      const since = Math.min(9, ...seen.map((l) => (now >= l.T ? now - l.T : 9))), pop = 1 + 0.09 * Math.exp(-since * 8), txt = clock(now).toFixed(1), cell = width('0', clockS, 'Rubik', 800) * 1.02, dot = width('.', clockS, 'Rubik', 800), r = clockS * 0.33, unit = width('s', clockS * 0.62, 'Rubik', 800);
      const ws = [...txt].map((c) => (c === '.' ? dot : cell)), tw = ws.reduce((a, b) => a + b, 0), full = r * 2 + 26 * K + tw + 10 * K + unit; ctx.save(); ctx.translate(W / 2, clockY); ctx.scale(pop, pop); let x = -full / 2;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.fillStyle = '#ffffff'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.arc(x + r, 3 * K, r, 0, TAU); ctx.lineWidth = 8 * K; ctx.stroke(); ctx.fill(); ctx.fillRect(x + r - 6 * K, -r - 9 * K, 12 * K, 12 * K); ctx.strokeStyle = '#1b2547'; ctx.lineWidth = 7 * K; ctx.lineCap = 'round'; const h = clock(now) * TAU - Math.PI / 2; ctx.beginPath(); ctx.moveTo(x + r, 3 * K); ctx.lineTo(x + r + Math.cos(h) * r * 0.62, 3 * K + Math.sin(h) * r * 0.62); ctx.stroke(); x += r * 2 + 26 * K;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = clockS * 0.1; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.font = `800 ${clockS}px Rubik`; const x1 = x; [...txt].forEach((c, i) => { ctx.strokeText(c, x + ws[i] / 2, 6 * K); x += ws[i]; }); x = x1; [...txt].forEach((c, i) => { ctx.fillText(c, x + ws[i] / 2, 6 * K); x += ws[i]; });
      ctx.font = `800 ${clockS * 0.62}px Rubik`; ctx.textAlign = 'left'; ctx.strokeText('s', x + 10 * K, 17 * K); ctx.fillText('s', x + 10 * K, 17 * K); ctx.restore();
    },
  };
}
