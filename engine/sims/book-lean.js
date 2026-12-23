// book-lean: can the top book leave the table? A cat pushes one book over the edge: past the half it falls. With four books
// it works: the top one sticks out 1/2, the next 1/4, then 1/6 and 1/8 of a book, together 25/24. The cat goes on and shoves
// more books in at the bottom. Every stack on the way is the balanced one (half the harmonic sum), so the top moves out by
// 1 / (2 n) with every book: 31 books for two book lengths, 227 for three. By then the roof is gone. Then a fly lands on it.
import { rgba, shade, clamp, lerp, ease, extruded, fitFont } from '../core/gfx.js';

const TAU = Math.PI * 2, smooth = (a, b, t) => { if (b <= a) return t >= b ? 1 : 0; const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };
const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, T = P.texts || {}, pal = { ink: '#1f1a2e', wall: '#2c8f8c', wall2: '#257f7d', wood: '#c98545', cat: '#ff9b3d', cat2: '#e0741c', roof: '#e2503f', ...(preset.palette || {}) };
  const COL = pal.books || ['#ef4b4b', '#ffc531', '#3f8cff', '#38c172', '#b35cf0', '#ff7fb2', '#ff8f2e', '#27c0cf', '#f4f1e6', '#7a5cff'];
  const K = Math.min(W, H) / 1080, L = P.book ?? 440, TH = P.thick ?? 28, D = [46, 33], N4 = 4, N2 = 31, NMAX = P.books ?? 227, FLOOR = -520, CEIL = 930;
  const HS = [0]; for (let k = 1; k <= NMAX + 1; k++) HS.push(HS[k - 1] + 1 / k); // harmonic sums
  const out = (n, k = 1) => 0.5 * L * (HS[n] - HS[k - 1]); // how far the right end of book k (from the top) is past the edge in a stack of n
  // x: to the right, 0 = the edge of the table. h: up, 0 = the top of the table

  // ---------- the timetable ----------
  const taps = [0.1, 0.38, 0.66, 0.94], steps = [0.33, 0.4, 0.455, 0.497, 0.53], TIP = 1.06, B0 = 2.0, plop = [0, 1, 2, 3].map((j) => B0 + 0.15 * j), push = [2.92, 3.36, 3.8, 4.24], PL = 0.26, YES = push[3] + PL, C0 = YES + 1.45, C1 = C0 + (P.first ?? 2.9), D0 = C1 + 1.05, D1 = D0 + (P.second ?? 3.9), FLY = D1 + 1.75, CR = FLY + 1.05, BACK = CR + 1.35;
  const nAt = (t) => (t < C0 ? N4 : t < C1 ? N4 + (N2 - N4) * Math.pow((t - C0) / (C1 - C0), 1.45) : t < D0 ? N2 : t < D1 ? N2 + (NMAX - N2) * Math.pow((t - D0) / (D1 - D0), 1.7) : NMAX);
  const when = (n) => (n <= N2 ? C0 + (C1 - C0) * Math.pow((n - N4) / (N2 - N4), 1 / 1.45) : D0 + (D1 - D0) * Math.pow((n - N2) / (NMAX - N2), 1 / 1.7)), ROOF = when(33);
  if (preset.hook && preset.hook.until == null) preset.hook.until = TIP + 0.75;

  // ---------- the first book: tips over the edge, slips, falls ----------
  const fall = (() => { const o = [], dt = 1 / 240; let a = 0.02, w = 0.25, free = null; for (let i = 0; i < 480; i++) { if (!free) { const r = (steps[4] - 0.5) * L + 90 * a, cx = r * Math.cos(a) + (TH / 2) * Math.sin(a), ch = -r * Math.sin(a) + (TH / 2) * Math.cos(a); o.push([cx, ch, -a]); w += (6.5 * a + 0.4) * dt * 3.4; a += w * dt; if (a > 0.95) free = { x: cx, h: ch, vx: 210, vh: -330, a, w }; } else { free.vh -= 2600 * dt; free.x += free.vx * dt; free.h += free.vh * dt; free.a += free.w * 0.8 * dt; o.push([free.x, free.h, -free.a]); } } return (u) => o[Math.min(o.length - 1, Math.max(0, Math.round(u / dt)))]; })();

  // ---------- where every book is: right end x, bottom h, or a free one with its middle and its turn ----------
  const bump = (u) => ease.out(clamp(u));
  function books(t) {
    const o = [];
    if (t < B0 - 0.05) { if (t < TIP) { let s = steps[0]; taps.forEach((a, i) => { if (t >= a) s = lerp(steps[i], steps[i + 1], bump((t - a) / 0.13)); }); o.push({ k: 1, x: s * L, h: 0, c: 0 }); } else { const [x, h, r] = fall(t - TIP); if (h > -1500) o.push({ k: 1, cx: x, ch: h, rot: r, c: 0 }); } return o; }
    if (t < C0) { // four books: they drop in, then the cat pushes one, two, three and all four of them
      for (let j = 0; j < N4; j++) { const u = t - plop[j]; if (u < -0.2) continue; const k = N4 - j, sh = push.reduce((a, q, i) => a + (k <= i + 1 ? (L / (2 * (i + 1))) * bump((t - q) / PL) : 0), 0); o.push({ k, x: sh, h: j * TH + (u < 0 ? 2300 * u * u * 10 : 13 * Math.exp(-12 * u) * Math.abs(Math.sin(u * 26))), c: (k * 3) % COL.length }); }
      return o;
    }
    const nf = nAt(t), n = Math.floor(nf + 1e-6), f = ease.inOut(clamp(nf - n)), dn = n < NMAX ? (f * L) / (2 * (n + 1)) : 0;
    if (t < CR) {
      if (n < NMAX && f > 0) o.push({ k: n + 1, x: lerp(-L * 1.25, dn / Math.max(f, 1e-6), f), h: 0, c: ((n + 1) * 3) % COL.length });
      const cr = t > FLY + 0.35 ? 0.06 * smooth(FLY + 0.35, CR, t) ** 2 : 0; // the fly's weight: it starts to lean
      for (let k = n; k >= 1; k--) { const h = (n - k) * TH + f * TH, x = out(n, k) + dn; o.push(cr ? { k, cx: x - L / 2 + h * Math.sin(cr) * (h / (NMAX * TH)), ch: h + TH / 2, rot: -cr * (h / (NMAX * TH)) * 2, c: (k * 3) % COL.length } : { k, x, h, c: (k * 3) % COL.length }); }
      return o;
    }
    for (let k = NMAX; k >= 1; k--) { // down it comes, the top first
      const h0 = (NMAX - k) * TH + TH / 2, q = h0 / (NMAX * TH), x0 = out(NMAX, k) - L / 2 + h0 * Math.sin(0.06) * q, u = t - CR - 0.5 * ((k - 1) / (NMAX - 1)); if (u <= 0) { o.push({ k, cx: x0 + 60 * smooth(0, 0.5, t - CR) * q, ch: h0, rot: -0.12 * q, c: (k * 3) % COL.length }); continue; }
      const vx = 190 + 900 * q * hash(k, 1) + 240 * hash(k, 2), vh = 120 + 420 * hash(k, 3), G = 8200, w = -(1.2 + 5 * hash(k, 4)), gx = x0 + vx * 1.15, rest = FLOOR + TH / 2 + (30 + 430 * Math.exp(-(((gx - 1000) / 900) ** 2))) * hash(k, 5), hit = (vh + Math.sqrt(vh * vh + 2 * G * Math.max(0, h0 - rest))) / G, v = Math.min(u, hit);
      const turn = -0.12 * q + w * v, flat = Math.round(turn / Math.PI) * Math.PI + (hash(k, 6) - 0.5) * 0.5; o.push({ k, cx: x0 + vx * v, ch: Math.max(rest, h0 + vh * v - 0.5 * G * v * v), rot: u > hit ? lerp(turn, flat, smooth(0, 0.12, u - hit)) : turn, c: (k * 3) % COL.length, front: true });
    }
    return o;
  }

  // ---------- camera: the middle of the picture (x, h) and how close ----------
  const CZ = P.cat ?? 1.24, home = [44, 150, 1.13], camN = (n) => { const q = clamp((n - N2) / 130), top = n * TH + 70, low = lerp(-100, -640, clamp((n - N2) / 50)), avail = lerp(690, 1050, q), s = avail / (top - low); return [lerp(118, 560, clamp((n - N2) / 90)), top - 545 / s, s]; };
  const tipC = [out(NMAX) - 170, NMAX * TH + 30, 1.12], mix = (a, b, w) => [lerp(a[0], b[0], w), lerp(a[1], b[1], w), Math.exp(lerp(Math.log(a[2]), Math.log(b[2]), w))];
  function cam(t) { let c = t < C0 ? home : mix(home, camN(Math.max(N2, nAt(t))), smooth(C0, C0 + 1.0, t)); const near = smooth(D1 + 0.35, D1 + 1.15, t) * (1 - smooth(CR - 0.1, CR + 0.28, t)); if (near > 0) { const s = Math.exp(lerp(Math.log(c[2]), Math.log(tipC[2]), near)), w = (1 / c[2] - 1 / s) / (1 / c[2] - 1 / tipC[2]); c = [lerp(c[0], tipC[0], w), lerp(c[1], tipC[1], w), s]; } const b = smooth(BACK, BACK + 0.65, t); if (b > 0) { const s = Math.exp(lerp(Math.log(c[2]), Math.log(home[2]), b)), w = (1 / c[2] - 1 / s) / (1 / c[2] - 1 / home[2]); c = [lerp(c[0], home[0], w), lerp(c[1], home[1], w), s]; } return c; }

  // ---------- events ----------
  const all = [], add = (t, type, o = {}) => all.push({ t: +t.toFixed(5), type, x: 0.5, ...o }), SC = [0, 2, 4, 7, 9];
  taps.forEach((a, i) => add(a, 'tap', { p: 1 + 0.1 * i, x: 0.3 })); add(TIP + 0.05, 'slip'); add(TIP + 0.86, 'crash'); plop.forEach((a, i) => add(a, 'plop', { p: 1 + 0.12 * i, v: 0.8 })); push.forEach((a, i) => { add(a, 'tap', { p: 1.1 + 0.12 * i, x: 0.3 }); add(a + 0.03, 'slide', { p: 2 ** (SC[i] / 12), v: 0.9 }); });
  [YES + 0.02, C1, D1].forEach((a, i) => add(a, 'mark', { p: [1, 1.26, 1.5][i], v: 0.8 + 0.1 * i }));
  for (let n = N4 + 1; n <= NMAX; n++) { const j = n <= N2 ? n - N4 : 6 + (n - N2) / 9, s = Math.floor(j); add(when(n), 'slide', { p: 2 ** ((SC[s % 5] + 12 * Math.floor(s / 5)) / 12 - (n > N2 ? 1 : 0)), v: n <= N2 ? 0.9 : 0.6 }); if (n % 3 === 0 && n < 60) add(when(n) - 0.02, 'tap', { p: 1.2, x: 0.3 }); }
  add(ROOF, 'roof'); for (let i = 0; i < 26; i++) add(D1 + 0.7 + i * 0.038, 'buzz', { p: 1 + 0.12 * Math.sin(i * 0.9), v: 0.5 + 0.02 * i }); add(FLY, 'land'); add(FLY + 0.42, 'creak', { p: 1 }); add(FLY + 0.64, 'creak', { p: 0.9 }); add(FLY + 0.84, 'creak', { p: 0.78 });
  add(CR, 'climax', { n: NMAX }); for (let i = 0; i < 30; i++) add(CR + 0.22 + 0.036 * i + 0.02 * hash(i, 9), 'rain', { p: 0.7 + 0.8 * hash(i, 8), v: 0.35 + 0.6 * hash(i, 7) }); add(BACK + 0.62, 'hat', {}); all.sort((a, b) => a.t - b.t);

  // ---------- words ----------
  const meas = document.createElement('canvas').getContext('2d'), hookY = H * ((preset.hook && preset.hook.y) ?? 0.08), say = T.say || [['ONE BOOK:', 'HALF, THEN IT FALLS'], ['FOUR BOOKS:', 'A WHOLE BOOK OUT!'], ['31 BOOKS:', 'TWO BOOKS OUT!'], ['227 BOOKS:', 'THREE BOOKS OUT!']];
  const laid = [[TIP + 0.8, push[0] + 0.02, say[0]], [YES + 0.04, C0 + 0.3, say[1]], [C1 - 0.02, D0 + 0.55, say[2]], [D1 - 0.02, FLY - 0.1, say[3]]].map(([a, b, lines]) => { let y = hookY; return { a, b, laid: lines.map((text, i) => { const f = fitFont(meas, text, 'Lilita', 400, [96, 142][i] * K, W * 0.88, 0.02); y += f.size * 0.8; const o = { text, size: f.size, w: f.w, y, color: i ? '#ffd23f' : '#ffffff' }; y += f.size * 0.22 + H * 0.008; return o; }) }; });

  // ---------- drawing ----------
  const ell = (g, x, y, rx, ry, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); }, box = (g, x, y, w, h) => { g.beginPath(); g.rect(x, y, w, h); };
  function book(g, b, s) { // front face, top, right end with the pages
    const c = COL[b.c], lw = Math.max(6, 1.3 / s); g.save(); if (b.cx == null) g.translate(b.x - L, -b.h); else { g.translate(b.cx, -b.ch); g.rotate(-b.rot); g.translate(-L / 2, TH / 2); } g.lineJoin = 'round'; g.lineWidth = lw; g.strokeStyle = pal.ink;
    g.beginPath(); g.moveTo(0, -TH); g.lineTo(D[0], -TH - D[1]); g.lineTo(L + D[0], -TH - D[1]); g.lineTo(L, -TH); g.closePath(); g.stroke(); g.fillStyle = rgba(shade(c, 0.24)); g.fill();
    g.beginPath(); g.moveTo(L, 0); g.lineTo(L + D[0], -D[1]); g.lineTo(L + D[0], -TH - D[1]); g.lineTo(L, -TH); g.closePath(); g.stroke(); g.fillStyle = '#fff6dc'; g.fill();
    if (s > 0.45) { g.lineWidth = 1.6; g.strokeStyle = 'rgba(120,90,60,0.55)'; for (let i = 1; i < 5; i++) { const y = -TH + (TH * i) / 5; g.beginPath(); g.moveTo(L + 2, y); g.lineTo(L + D[0] - 2, y - D[1]); g.stroke(); } g.strokeStyle = rgba(shade(c, -0.1)); g.lineWidth = 5; for (const y of [0, -TH]) { g.beginPath(); g.moveTo(L, y + (y ? 3 : -3)); g.lineTo(L + D[0], y - D[1] + (y ? 3 : -3)); g.stroke(); } g.strokeStyle = pal.ink; g.lineWidth = lw; }
    box(g, 0, -TH, L, TH); g.stroke(); g.fillStyle = c; g.fill(); if (s > 0.45) { g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(4, -TH + 4, L - 8, 5); g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect(3, -8, L - 6, 5); const d = rgba(shade(c, -0.35)); g.fillStyle = d; for (const x of [30, 44, L - 52, L - 38]) g.fillRect(x, -TH + 3, 6, TH - 6); g.fillRect(L * 0.3 + 60 * hash(b.k, 21), -TH / 2 - 3, 90 + 70 * hash(b.k, 22), 6); }
    g.restore();
  }
  function cat(g, o) { // sits at 0, 0, looks to the right; o: t, eye, look [x, y], paws [[x, y], ...], tilt, smile, hat
    const ink = pal.ink, c = pal.cat, c2 = pal.cat2; g.lineJoin = g.lineCap = 'round'; const both = (w, col, f) => { g.strokeStyle = ink; g.lineWidth = w + 13; f(); g.stroke(); g.strokeStyle = col; g.lineWidth = w; f(); g.stroke(); };
    both(30, c, () => { g.beginPath(); g.moveTo(-70, -30); g.bezierCurveTo(-190, -10, -185, -150, -150 + 26 * Math.sin(o.t * 5), -215 + 10 * Math.cos(o.t * 5)); });
    g.beginPath(); g.moveTo(-96, 4); g.bezierCurveTo(-128, -120, -70, -232, 14, -236); g.bezierCurveTo(88, -230, 104, -100, 92, 4); g.closePath(); g.lineWidth = 14; g.strokeStyle = ink; g.stroke(); g.fillStyle = c; g.fill(); g.save(); g.clip(); g.fillStyle = '#fff3df'; ell(g, 52, -96, 50, 92, 0.12); g.fill(); g.strokeStyle = c2; g.lineWidth = 15; for (const [x, y] of [[-104, -120], [-108, -78], [-100, -36]]) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 34, y - 10, x + 58, y + 4); g.stroke(); } g.restore();
    g.save(); g.translate(26, -262); g.rotate(o.tilt || 0);
    for (const [x, a] of [[-52, -0.35], [48, 0.32]]) { g.save(); g.translate(x, -62); g.rotate(a + 0.05 * Math.sin(o.t * 7 + x)); g.beginPath(); g.moveTo(-38, 26); g.lineTo(-4, -52); g.lineTo(36, 24); g.closePath(); g.lineWidth = 14; g.strokeStyle = ink; g.stroke(); g.fillStyle = c; g.fill(); g.beginPath(); g.moveTo(-18, 18); g.lineTo(-3, -26); g.lineTo(18, 18); g.closePath(); g.fillStyle = '#ff9fb2'; g.fill(); g.restore(); }
    ell(g, 0, 0, 104, 86); g.lineWidth = 14; g.strokeStyle = ink; g.stroke(); g.fillStyle = c; g.fill(); g.save(); g.clip(); g.strokeStyle = c2; g.lineWidth = 13; for (const x of [-24, 4, 32]) { g.beginPath(); g.moveTo(x, -92); g.lineTo(x * 0.8 + 1, -52); g.stroke(); } for (const y of [-6, 20]) { g.beginPath(); g.moveTo(-112, y); g.lineTo(-74, y + 5); g.stroke(); } g.fillStyle = '#fff3df'; ell(g, 34, 42, 58, 38); g.fill(); g.restore();
    const e = o.eye, L2 = o.look || [0, 0]; for (const [x, rx] of [[-6, 27], [66, 23]]) { const ry = e === 'wide' ? 34 : 29; ell(g, x, -10, rx * (e === 'wide' ? 1.12 : 1), ry); g.lineWidth = 8; g.strokeStyle = ink; g.stroke(); g.fillStyle = '#eaff9a'; g.fill(); g.save(); g.clip(); ell(g, x + 3 + L2[0] * 11, -10 + L2[1] * 13, e === 'wide' ? 9 : 14, e === 'wide' ? 11 : 20); g.fillStyle = ink; g.fill(); ell(g, x + 8 + L2[0] * 11, -18 + L2[1] * 13, 5, 6); g.fillStyle = '#ffffff'; g.fill(); if (e === 'smug') { g.fillStyle = c; g.fillRect(x - 40, -50, 80, 26); g.strokeStyle = ink; g.lineWidth = 8; g.beginPath(); g.moveTo(x - 40, -24); g.lineTo(x + 40, -24); g.stroke(); } g.restore(); }
    g.fillStyle = '#ff7f96'; g.beginPath(); g.moveTo(32, 20); g.lineTo(54, 20); g.lineTo(43, 32); g.closePath(); g.fill(); g.lineWidth = 6; g.strokeStyle = ink; g.stroke(); g.lineWidth = 7; g.beginPath(); if (e === 'wide') { ell(g, 43, 54, 11, 14); g.fillStyle = '#7a2338'; g.fill(); } else { g.moveTo(43, 34); g.quadraticCurveTo(38, 52, 20, 46); g.moveTo(43, 34); g.quadraticCurveTo(50, 54, 70, 42); } g.stroke(); g.lineWidth = 4.5; for (const [x, y, d] of [[4, 34, -1], [4, 46, -1], [82, 32, 1], [82, 44, 1]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + d * 74, y - 8 + (y - 38) * 1.2); g.stroke(); }
    if (o.hat) { g.save(); g.translate(0, -78 - o.hat); g.rotate(-0.08); book(g, { cx: 0, ch: TH / 2, rot: 0, c: 0, k: 5 }, 1); g.restore(); } g.restore();
  }
  const paw = (g, x0, y0, x1, y1) => { for (const [w, col] of [[59, pal.ink], [44, pal.cat]]) { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 - 46, (y0 + y1) / 2 - 34, x1 - 14, y1); g.stroke(); } ell(g, x1 - 12, y1, 32, 27); g.lineWidth = 8; g.strokeStyle = pal.ink; g.stroke(); g.fillStyle = '#fff3df'; g.fill(); g.lineWidth = 5; for (const d of [-8, 8]) { g.beginPath(); g.moveTo(x1 + 4, y1 + d); g.lineTo(x1 + 18, y1 + d); g.stroke(); } };

  // ---------- the house and the sky ----------
  const clouds = Array.from({ length: 30 }, (_, i) => ({ x: -3600 + hash(i, 41) * 8200, h: 1500 + hash(i, 42) * 6200, s: 1.1 + 1.7 * hash(i, 43), v: 40 + 60 * hash(i, 44) })), stars = Array.from({ length: 90 }, (_, i) => [hash(i, 45) * 1080, hash(i, 46) * 1920, 1.6 + 3.2 * hash(i, 47)]);
  function outside(g, c, t) {
    const sky = g.createLinearGradient(0, 0, 0, 1920); sky.addColorStop(0, '#1b2466'); sky.addColorStop(0.55, '#4a4bb0'); sky.addColorStop(1, '#d783b6'); g.fillStyle = sky; g.fillRect(0, 0, 1080, 1920); for (const [x, y, r] of stars) { g.fillStyle = `rgba(255,255,255,${(0.35 + 0.5 * Math.abs(Math.sin(t * 1.7 + x))).toFixed(3)})`; ell(g, x, (y + c[1] * 0.02) % 1920, r, r); g.fill(); }
  }
  function world(g, c, t) {
    const s = c[2], ink = pal.ink, lw = Math.max(9, 2.2 / s); g.lineJoin = 'round';
    { const m = [2350, 6750]; const gl = g.createRadialGradient(m[0], -m[1], 100, m[0], -m[1], 1500); gl.addColorStop(0, 'rgba(255,244,200,0.55)'); gl.addColorStop(1, 'rgba(255,244,200,0)'); g.fillStyle = gl; g.fillRect(m[0] - 1500, -m[1] - 1500, 3000, 3000); g.fillStyle = '#fff4c8'; ell(g, m[0], -m[1], 330, 330); g.fill(); g.fillStyle = 'rgba(226,200,140,0.6)'; for (const [x, y, r] of [[-90, -60, 70], [80, 60, 90], [40, -150, 44], [-130, 110, 40]]) { ell(g, m[0] + x, -m[1] + y, r, r * 0.9); g.fill(); } }
    for (const q of clouds) { const x = q.x + q.v * t; g.fillStyle = 'rgba(236,226,255,0.8)'; for (const [a, b, r] of [[0, 0, 130], [150, 26, 100], [-150, 30, 96], [60, -76, 104], [270, 46, 62], [-260, 52, 58]]) { ell(g, x + a * q.s, -q.h + b * q.s, r * q.s * 1.15, r * q.s * 0.78); g.fill(); } }
    // hills, trees, the ground
    g.fillStyle = '#3c4a8f'; g.beginPath(); g.moveTo(-9000, 700); for (let x = -9000; x <= 9000; x += 200) g.lineTo(x, 200 - 420 * Math.sin(x * 0.0011 + 1) * Math.sin(x * 0.00047) - 260); g.lineTo(9000, 700); g.closePath(); g.fill();
    for (let i = 0; i < 22; i++) { const x = -5200 + i * 480 + 200 * hash(i, 51); if (x > -1150 && x < 1200) continue; const r = 210 + 130 * hash(i, 52); g.strokeStyle = '#4b3a4f'; g.lineWidth = 60; g.beginPath(); g.moveTo(x, 580); g.lineTo(x, 200); g.stroke(); g.fillStyle = ['#2f7d5c', '#378d63', '#2a6d58'][i % 3]; ell(g, x, 60, r, r * 1.15); g.fill(); }
    const gr = g.createLinearGradient(0, 560, 0, 2400); gr.addColorStop(0, '#5fb55d'); gr.addColorStop(1, '#2a6a4c'); g.fillStyle = gr; g.fillRect(-9000, 560, 18000, 6000);
    // the room, open to us like a doll's house
    const x0 = -960, x1 = 1000; g.fillStyle = '#e8d9c0'; box(g, x0 - 60, -CEIL - 20, x1 - x0 + 120, CEIL - FLOOR + 80); g.lineWidth = lw * 1.6; g.strokeStyle = ink; g.stroke(); g.fill(); g.save(); box(g, x0, -CEIL, x1 - x0, CEIL - FLOOR); g.clip(); g.fillStyle = pal.wall; g.fillRect(x0, -CEIL, x1 - x0, 3000);
    if (s > 0.12) { g.fillStyle = pal.wall2; for (let x = x0; x < x1; x += 130) g.fillRect(x, -CEIL, 65, 2000); if (s > 0.4) { g.fillStyle = 'rgba(255,255,255,0.13)'; for (let i = 0; i < 16; i++) for (let j = 0; j < 12; j++) { const x = x0 + 32 + i * 130, y = -CEIL + 60 + j * 120 + (i & 1) * 60; ell(g, x, y, 9, 15); g.fill(); ell(g, x - 13, y + 11, 6, 9, 0.7); g.fill(); ell(g, x + 13, y + 11, 6, 9, -0.7); g.fill(); } } }
    const glow = g.createRadialGradient(120, -430, 40, 120, -430, 900); glow.addColorStop(0, 'rgba(255,226,150,0.42)'); glow.addColorStop(1, 'rgba(255,226,150,0)'); g.fillStyle = glow; g.fillRect(x0, -CEIL, x1 - x0, 3000);
    // a window, a picture of a fish, the skirting and the floor
    { const wx = 344, wy = -628, ww = 330, wh = 400; g.fillStyle = '#fff3df'; box(g, wx - 24, wy - 24, ww + 48, wh + 48); g.lineWidth = 11; g.strokeStyle = ink; g.stroke(); g.fill(); const sk = g.createLinearGradient(0, wy, 0, wy + wh); sk.addColorStop(0, '#2b3486'); sk.addColorStop(1, '#8f6cc4'); box(g, wx, wy, ww, wh); g.fillStyle = sk; g.fill(); g.stroke(); g.fillStyle = '#ffffff'; for (let i = 0; i < 12; i++) { ell(g, wx + 20 + hash(i, 61) * (ww - 40), wy + 20 + hash(i, 62) * (wh - 160), 3 + 3 * hash(i, 63), 3 + 3 * hash(i, 63)); g.fill(); } g.fillStyle = '#2f7d5c'; g.save(); box(g, wx, wy, ww, wh); g.clip(); ell(g, wx + 90, wy + wh + 10, 150, 90); g.fill(); ell(g, wx + 290, wy + wh + 20, 140, 120); g.fill(); g.restore(); g.fillStyle = '#fff3df'; box(g, wx + ww / 2 - 9, wy, 18, wh); g.fill(); box(g, wx, wy + wh / 2 - 9, ww, 18); g.fill(); g.lineWidth = 11; box(g, wx, wy, ww, wh); g.stroke(); }
    { g.save(); g.translate(-700, -560); g.rotate(-0.04); g.fillStyle = '#ffce4a'; box(g, -130, -90, 260, 180); g.lineWidth = 11; g.strokeStyle = ink; g.stroke(); g.fill(); box(g, -104, -64, 208, 128); g.fillStyle = '#bfe9ff'; g.fill(); g.stroke(); g.fillStyle = '#ff7c5c'; ell(g, -8, 0, 58, 32); g.lineWidth = 9; g.stroke(); g.fill(); g.beginPath(); g.moveTo(42, 0); g.lineTo(82, -28); g.lineTo(82, 28); g.closePath(); g.stroke(); g.fill(); g.fillStyle = ink; ell(g, -36, -8, 6, 6); g.fill(); g.restore(); }
    g.fillStyle = '#fff3df'; g.fillRect(x0, -FLOOR - 74, x1 - x0, 44); g.fillStyle = '#a8653a'; g.fillRect(x0, -FLOOR - 34, x1 - x0, 80); g.strokeStyle = ink; g.lineWidth = 8; g.beginPath(); g.moveTo(x0, -FLOOR - 74); g.lineTo(x1, -FLOOR - 74); g.moveTo(x0, -FLOOR - 32); g.lineTo(x1, -FLOOR - 32); g.stroke(); g.restore(); g.lineWidth = lw * 1.3; g.strokeStyle = ink; box(g, x0, -CEIL, x1 - x0, CEIL - FLOOR); g.stroke();
  }
  function roof(g, c, t) { // sits on the walls until the books lift it off
    const u = Math.max(0, t - ROOF); if (u > 2.2 && t < BACK + 9) return; const lw = Math.max(9, 2.2 / c[2]); g.save(); g.translate(20 + 1150 * u, -CEIL - 20 - 4300 * u + 1500 * u * u); g.rotate(1.5 * u); g.lineJoin = 'round'; g.lineWidth = lw * 1.6; g.strokeStyle = pal.ink; g.beginPath(); g.moveTo(-1140, 0); g.lineTo(-150, -640); g.lineTo(150, -640); g.lineTo(1140, 0); g.closePath(); g.stroke(); g.fillStyle = pal.roof; g.fill(); g.save(); g.clip(); g.strokeStyle = rgba(shade(pal.roof, -0.25)); g.lineWidth = 16; for (let j = 1; j < 6; j++) { g.beginPath(); for (let i = -12; i <= 12; i++) { g.moveTo(i * 100 + (j & 1) * 50, -j * 107); g.arc(i * 100 + (j & 1) * 50 - 50, -j * 107, 50, 0, Math.PI); } g.stroke(); } g.restore(); g.fillStyle = '#e8d9c0'; box(g, -1140, -26, 2280, 52); g.stroke(); g.fill(); g.restore();
  }
  function table(g, c) {
    const lw = Math.max(9, 2.2 / c[2]), w = pal.wood; g.lineJoin = 'round'; g.strokeStyle = pal.ink; g.lineWidth = lw; for (const [x, dy] of [[-96, -52], [-150, 0]]) { box(g, x, 40 + dy, 62, -FLOOR - 74 - 40 - dy + 44); g.stroke(); g.fillStyle = rgba(shade(w, dy ? -0.35 : -0.12)); g.fill(); }
    g.beginPath(); g.moveTo(-1400, 0); g.lineTo(-1300, -92); g.lineTo(118, -92); g.lineTo(0, 0); g.closePath(); g.stroke(); g.fillStyle = rgba(shade(w, 0.22)); g.fill(); g.save(); g.clip(); g.strokeStyle = rgba(shade(w, 0.06)); g.lineWidth = 6; for (const y of [-22, -48, -70]) { g.beginPath(); g.moveTo(-1400, y); g.quadraticCurveTo(-500, y + 12, 120, y - 3); g.stroke(); } g.restore();
    g.beginPath(); g.moveTo(0, 0); g.lineTo(118, -92); g.lineTo(118, -44); g.lineTo(0, 50); g.closePath(); g.lineWidth = lw; g.strokeStyle = pal.ink; g.stroke(); g.fillStyle = rgba(shade(w, -0.3)); g.fill(); box(g, -1400, 0, 1400, 50); g.stroke(); g.fillStyle = w; g.fill(); g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(-1400, 5, 1396, 7);
  }
  function marks(g, c, t, tipX, tipH) { // the ruler in the air: one box per book length, and a line down from the tip
    const s = c[2], a = smooth(YES - 0.5, YES, t) * (1 - smooth(D1 + 0.5, D1 + 0.9, t)); if (a <= 0) return; const lw = Math.max(7, 2.4 / s), hh = Math.max(TH * 1.5, 26 / s), y = 78 + hh; g.save(); g.globalAlpha = a; const n = t < C0 ? 1 : t < D0 ? 2 : 3;
    for (let i = 0; i < n; i++) { const full = tipX >= (i + 1) * L - 0.5, at = [YES, C1, D1][i], pop = full ? 1 + 0.25 * Math.exp(-7 * Math.max(0, t - at)) : 1; g.save(); g.translate((i + 0.5) * L, y - hh / 2); g.scale(pop, pop); box(g, -L / 2 + lw, -hh / 2, L - 2 * lw, hh); g.fillStyle = full ? '#ffd23f' : 'rgba(255,255,255,0.18)'; g.fill(); g.setLineDash(full ? [] : [lw * 3, lw * 2.4]); g.lineWidth = lw; g.strokeStyle = full ? pal.ink : '#ffffff'; g.stroke(); g.setLineDash([]); g.fillStyle = full ? pal.ink : '#ffffff'; g.font = `400 ${hh * 0.95}px Lilita`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), 0, hh * 0.05); g.restore(); }
    g.setLineDash([lw * 2.6, lw * 2.2]); for (const [col, w] of [['rgba(31,26,46,0.7)', lw * 1.8], ['#ffffff', lw * 0.9]]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(tipX, -tipH); g.lineTo(tipX, y - hh); g.stroke(); } g.setLineDash([]); g.restore();
  }
  function fly(g, x, y, t, air) { g.save(); g.translate(x, y); g.scale(2, 2); g.lineWidth = 5; g.strokeStyle = pal.ink; const f = air ? Math.sin(t * 90) * 0.7 : 0.1; for (const d of [-1, 1]) { g.save(); g.translate(-3, -18); g.rotate(-2.25 - 0.36 * d - 0.6 * f * d); ell(g, 24, 0, 26, 11); g.fillStyle = 'rgba(214,240,255,0.85)'; g.fill(); g.stroke(); g.restore(); } g.lineWidth = 4; for (const d of [-12, 0, 12]) { g.beginPath(); g.moveTo(d, -6); g.lineTo(d * 1.4, air ? 4 : 1); g.stroke(); } ell(g, -4, -12, 22, 14); g.fillStyle = '#3b3550'; g.fill(); g.stroke(); ell(g, 19, -15, 12, 12); g.fill(); g.stroke(); ell(g, 23, -19, 7, 8); g.fillStyle = '#ff5a5a'; g.fill(); g.lineWidth = 3; g.stroke(); g.restore(); }

  // ---------- the state ----------
  let t = 0, nx = 0, climax = null; const events = [], curves = { speed: [], tempo: [] };
  const count = (tt) => (tt < TIP + 0.86 ? 1 : tt < plop[0] ? 0 : tt < C0 ? plop.filter((q) => tt >= q).length : Math.floor(nAt(tt) + 1e-6)), shakes = [[TIP + 0.86, 12], [YES, 8], [C1, 12], [ROOF, 16], [D1, 14], [CR + 0.3, 30], [CR + 0.7, 24]];
  return {
    get t() { return t; }, get count() { return count(t); }, get countAt() { return -9; }, get climax() { return climax; }, events, curves,
    step() { t += 1 / fps; while (nx < all.length && all[nx].t <= t + 1e-9) { const e = all[nx++]; events.push(e); if (e.type === 'climax') climax = CR; } const v = t > C0 && t < D1 ? (nAt(t) - nAt(t - 1 / fps)) * fps : 0; curves.speed.push(+(t > CR ? 1.2 * Math.exp(-2.2 * (t - CR)) : v / 90).toFixed(4)); curves.tempo.push(+(t > D1 + 0.3 ? 0 : t < C0 ? 0.95 : 1 + 0.5 * clamp(v / 60)).toFixed(4)); },
    checksum() { const b = books(t); return `${b.length}|${b.slice(0, 40).map((q) => (q.x ?? q.cx).toFixed(3)).join(',')}|${t.toFixed(5)}`; },
    proof() {
      const half = (n) => 0.5 * HS[n], first = (d) => { let n = 1; while (half(n) < d) n++; return n; }, bal = (n) => { let w = 0; for (let k = 1; k <= n; k++) { let m = 0; for (let j = 1; j <= k; j++) m += out(n, j) - L / 2; const edge = k < n ? out(n, k + 1) : 0; w = Math.max(w, (m / k - edge) / L); } return w; };
      const b = books(YES + 0.5), top = b.find((q) => q.k === 1), tw = books(D1 + 0.1).find((q) => q.k === 1);
      return [{ name: '4 books', ok: Math.abs(top.x / L - 25 / 24) < 1e-6 && half(3) < 1, detail: `the top book is ${(top.x / L).toFixed(4)} books out (25/24), with 3 books only ${half(3).toFixed(4)}` }, { name: '2 books out', ok: first(2) === N2, detail: `needs ${first(2)} books (${half(first(2)).toFixed(4)}), 30 give ${half(30).toFixed(4)}` }, { name: '3 books out', ok: first(3) === NMAX, detail: `needs ${first(3)} books (${half(first(3)).toFixed(5)}), 226 give ${half(226).toFixed(5)}; on screen ${(tw.x / L).toFixed(5)}` }, { name: 'balance', ok: Math.max(bal(4), bal(31), bal(NMAX)) < 1e-9, detail: 'the middle of the weight above every book is on or behind the edge that carries it' }];
    },
    boxes(tt) { const o = []; for (const w of laid) if (tt > w.a + 0.3 && tt < w.b - 0.12) for (const l of w.laid) o.push({ kind: 'text', text: l.text, x: W / 2 - l.w / 2, y: l.y - l.size * 0.8, w: l.w, h: l.size * 1.1 }); return o; },
    draw(ctx) {
      const c = cam(t), s = c[2], f = Math.round(t * fps), list = books(t); let sh = 0; for (const [a, q] of shakes) if (t >= a) sh = Math.max(sh, q * Math.exp(-7 * (t - a)));
      ctx.save(); ctx.scale(K, K); outside(ctx, c, t); ctx.save(); ctx.translate(540 + (hash(f, 1) - 0.5) * 2 * sh, 960 + (hash(f, 2) - 0.5) * 2 * sh); ctx.scale(s, s); ctx.translate(-c[0], c[1]); world(ctx, c, t); if (t < ROOF) roof(ctx, c, t); table(ctx, c);
      // the cat behind the books
      const busy = t > C0 && t < D1, n = nAt(t), v = busy ? (nAt(t + 0.02) - nAt(t - 0.02)) / 0.04 : 0, late = t > CR, away = late ? 0 : ease.inOut((t - YES - 0.75) / 0.5), hx = lerp(-236, -548, away), hy = -46 - 120 * Math.sin(Math.PI * away), wide = (t > TIP + 0.1 && t < B0 + 0.05) || (t > ROOF && t < ROOF + 0.7) || t > FLY + 0.4, smug = (t > YES + 0.05 && t < C0) || (t > C1 && t < D0) || (t > D1 && t < FLY + 0.3);
      const look = t > TIP && t < B0 - 0.1 ? [1, 1] : t < C0 ? (smug ? [1, 0.1] : [0.9, 0.7]) : late ? [0.8, t < BACK + 0.4 ? -1 : 0.6] : busy ? [0.7, 0.8] : [0.6, -1], hat = t > BACK + 0.35 ? Math.max(0.01, 900 * Math.max(0, BACK + 0.62 - t) / 0.27) : 0;
      ctx.save(); ctx.translate(hx + (busy ? 3 * Math.sin(t * 60) : 0), hy - (busy ? 5 * Math.abs(Math.sin(t * 24)) : 0)); ctx.scale(CZ, CZ); cat(ctx, { t, eye: wide ? 'wide' : smug ? 'smug' : 'ok', look, tilt: late && t < BACK + 0.4 ? -0.2 : (t > C1 && t < D0) || t > D1 ? -0.16 : 0.05 * Math.sin(t * 6), hat }); ctx.restore();
      const back = list.filter((b) => !b.front), top = list.find((b) => b.k === 1); if (t < TIP || t >= B0) { ctx.fillStyle = 'rgba(31,26,46,0.22)'; ctx.beginPath(); ctx.moveTo(-L - 26, 0); ctx.lineTo(-L + 20, -46); ctx.lineTo(60, -46); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill(); }
      for (const b of back) book(ctx, b, s);
      // the paw: at the left end of the book it pushes
      { let px = null, py = 0; if (t < TIP + 0.12) { const b = list[0]; const last = taps.reduce((a, q) => (t >= q - 0.1 ? q : a), taps[0]), u = t - last; px = (b.x ?? steps[4] * L) - L - 6 - 58 * smooth(0.13, 0.24, u) * (1 - smooth(0.2, 0.28, u - 0)); py = -TH / 2 - 4; } else if (t > push[0] - 0.3 && t < YES + 0.2) { const i = Math.max(0, push.reduce((a, q, j) => (t >= q - 0.16 ? j : a), 0)), u = t - push[i], b = list.find((q) => q.k === i + 1); px = (b?.x ?? 0) - L - 6 - 74 * (1 - smooth(-0.16, 0, u)) - 60 * smooth(PL, PL + 0.14, u); py = -(N4 - 1 - i) * TH - TH / 2 - 6; } else if (busy) { const fr = v > 22 ? (t * 11) % 1 : n % 1; px = -L * 1.25 - 20 + lerp(-40, L * 0.3, ease.inOut(fr)); py = -TH / 2 - 2 - 26 * Math.sin(fr * Math.PI); } if (px != null) paw(ctx, hx - 46 * CZ, hy - 128 * CZ, px, py); }
      if (top && top.x != null) marks(ctx, c, t, top.x, top.h);
      if (t >= ROOF) roof(ctx, c, t); if (t > ROOF && t < ROOF + 0.8) for (let i = 0; i < 26; i++) { const u = (t - ROOF) / 0.8, a = hash(i, 71) * TAU, r = (260 + 900 * hash(i, 72)) * ease.out(u); ctx.fillStyle = `rgba(255,246,226,${(0.8 * (1 - u)).toFixed(3)})`; ell(ctx, 20 + (hash(i, 73) - 0.5) * 1900 + Math.cos(a) * r * 0.4, -CEIL - 20 - Math.abs(Math.sin(a)) * r * 0.5, 26 + 54 * hash(i, 74) * (1 - u), 26 + 54 * hash(i, 74) * (1 - u)); ctx.fill(); }
      if (t > D1 + 0.55 && t < CR + 0.6) { const u = clamp((t - D1 - 0.6) / (FLY - D1 - 0.6)), tb = top && top.rot != null && t <= CR ? [top.cx + (L / 2 - 40) * Math.cos(top.rot) + 48 * Math.sin(-top.rot), top.ch + (L / 2 - 40) * Math.sin(top.rot) + 30 * Math.cos(top.rot)] : [out(NMAX) - 40, NMAX * TH + 30], tx = tb[0], ty = tb[1], a = (1 - u) * 11, r = 420 * (1 - u) ** 1.2, x = tx + r * Math.cos(a) + (t > CR ? 500 * (t - CR) : 0), y = -ty - 30 * (u >= 1 ? 0 : 1) * Math.abs(Math.sin(u * 22)) - r * 0.55 * Math.sin(a) - 200 * (1 - u) - (t > CR ? 700 * (t - CR) : 0) + (t > FLY + 0.35 && t <= CR ? -6 * Math.abs(Math.sin(t * 40)) : 0); fly(ctx, x, y + 6, t, u < 1 || t > CR); }
      const front = list.filter((b) => b.front); for (const b of front) book(ctx, b, s);
      ctx.restore(); ctx.restore();
      for (const w of laid) { if (t < w.a || t > w.b) continue; const q = ease.back((t - w.a) / 0.26), a = clamp((t - w.a) / 0.08) * clamp((w.b - t) / 0.1), my = (w.laid[0].y + w.laid[w.laid.length - 1].y) / 2; ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, my); ctx.scale(q, q); ctx.translate(-W / 2, -my); w.laid.forEach((l, i) => extruded(ctx, l.text, W / 2, l.y, { size: l.size, color: l.color, depth: i ? 0.075 : 0.045, depthColor: rgba(shade(l.color, -0.62)), outline: 0.1, outlineColor: '#000000', spacing: 0.02 })); ctx.restore(); }
    },
  };
}
