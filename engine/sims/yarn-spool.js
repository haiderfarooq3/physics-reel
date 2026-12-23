// yarn-spool: a cat pulls the yarn of a giant spool. Which way does it roll? Pull low and it comes to you, twice as fast as you
// pull. Pull steeply from above and it runs away. In between there is one angle (cosine = axle / wheel, 60 degrees here) where
// it doesn't roll at all, it slides after you like a dog on a leash. The rule: follow the line of the yarn down to the floor.
// It ends behind the point where the wheel stands: it comes. In front of it: it goes. Exactly on it: it only slides.
import { rgba, shade, clamp, lerp, ease, extruded, fitFont } from '../core/gfx.js';

const { sin, cos, tan, asin, acos, atan2, hypot, sqrt, abs, max, min, exp, PI } = Math, TAU = PI * 2;
const smooth = (a, b, t) => { if (b <= a) return t >= b ? 1 : 0; const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };
const hash = (a, b) => { const x = sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
const steady = (u, k = 0.14) => (u <= 0 ? 0 : u >= 1 ? 1 : u < k ? (u * u) / (2 * k * (1 - k)) : u < 1 - k ? (u - k / 2) / (1 - k) : 1 - ((1 - u) * (1 - u)) / (2 * k * (1 - k)));

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, T = P.texts || {}, pal = { ink: '#2a1a3a', wall: '#3f7be0', wall2: '#3871d3', trim: '#fff3dc', floor: '#d8935a', wood: '#e9ae66', yarn: '#ff3b5c', cat: '#ff9b3d', cat2: '#e0741c', ...(preset.palette || {}) };
  const K = min(W, H) / 1080, R = P.radius ?? 250, r = R * (P.axle ?? 0.5), MAGIC = acos(r / R), HOME = 1800, CZ = 1.12, SHELF = 560, XE = 1000;
  // x: to the right. h: up, 0 = the floor. The wall repeats every HOME pixels, so the last picture can turn into the first one

  // ---------- the timetable ----------
  const X0 = -235, CAT1 = 300, P1 = 2.25, A1 = 700, V1 = sqrt(2 * A1 * (CAT1 - X0)), SQ1 = P1 + V1 / A1, X2 = 1560, BR = 500, tb = SQ1 + (X2 - BR - CAT1) / V1, UP1 = SQ1 + 0.85, DASH = UP1 + 0.42;
  const TH2 = ((P.steep ?? 82) * PI) / 180, PH2 = SHELF + 190, foot = (th) => (r - R * cos(th)) / sin(th), OFF2 = foot(TH2) + PH2 / tan(TH2), P2 = 5.95, A2 = 560, EDGE = P2 + sqrt((2 * (X2 + OFF2 + 95 - XE)) / A2), LET = EDGE + 0.12, V2 = A2 * (LET - P2), XL = X2 - 0.5 * A2 * (LET - P2) ** 2, X3 = 140, STOP3 = LET + (2 * (XL - X3)) / V2, FALL = EDGE + 0.52, LAND = FALL + sqrt((2 * SHELF) / 9000);
  const CAT3 = 930, PH3 = 500, OFF3 = PH3 / tan(MAGIC), BACK = 80, P3 = LAND + 0.72, XF = CAT3 - BACK - OFF3, COME = P3 + 0.8, WALK = COME + 0.42, CAT4 = 2010, ARR = WALK + (P.walk ?? 2.9), FISH = 2235, P4 = ARR + 0.42, A4 = 620, X4 = CAT4 - BACK - OFF3, CATQ = 2050, V4 = sqrt(2 * A4 * (CATQ - X4)), CR = P4 + V4 / A4, UP2 = CR + 1.05, IN = CR + 1.35, END = CR + (preset.tail ?? 2.9);
  if (preset.hook && preset.hook.until == null) preset.hook.until = P1 + 0.45;

  // ---------- the spool: [x of its middle, how far it has turned, how much of the way it only slid] ----------
  const walkX = (t) => CAT3 + (CAT4 - CAT3) * steady((t - WALK) / (ARR - WALK));
  function spool(t) {
    if (t < P1) { const q = 14 * exp(-1.9 * t) * cos(7.5 * t); return [X0 + q, q / R]; }
    let x, slid = 0;
    if (t < SQ1) x = X0 + 0.5 * A1 * (t - P1) ** 2; else if (t < tb) x = CAT1 + V1 * (t - SQ1); else if (t < tb + (2 * BR) / V1) x = X2 - BR + V1 * (t - tb) - ((V1 * V1) / (4 * BR)) * (t - tb) ** 2; else if (t < P2) x = X2;
    else if (t < LET) x = X2 - 0.5 * A2 * (t - P2) ** 2; else if (t < STOP3) { const u = t - LET; x = XL - V2 * u + ((V2 * V2) / (4 * (XL - X3))) * u * u; } else if (t < P3) x = X3; else if (t < WALK) x = lerp(X3, XF, smooth(P3, COME, t));
    else if (t < P4) { x = walkX(t) - BACK - OFF3; slid = x - XF; }
    else if (t < IN) { slid = X4 - XF; x = t < CR ? X4 + 0.5 * A4 * (t - P4) ** 2 : CATQ + V4 * (t - CR); }
    else { const u = clamp((t - IN) / (END - IN)), q = 14 - 585 * (1 - u) ** 2; return [HOME + X0 + q, q / R]; }
    return [x, (x - X0 - slid) / R];
  }
  const bump = (x, t) => (t > P1 && t < SQ1 + 0.6 ? 30 * exp(-(((x - CAT1) / 120) ** 2)) : t > P4 && t < CR + 0.6 ? 30 * exp(-(((x - CATQ) / 120) ** 2)) + 14 * exp(-(((x - FISH) / 60) ** 2)) : 0);
  // the paw that holds the yarn, and the angle of the yarn when it is tight
  const angle = (xs, px, ph) => { const dx = px - xs, dy = ph - R; return atan2(dy, dx) + asin(clamp(r / hypot(dx, dy), -1, 1)); };
  function paw(t) {
    if (t < SQ1) return [178, R - r]; if (t < P2 - 0.6) return null;
    if (t < LET) return [spool(t)[0] + OFF2, PH2]; if (t < LAND + 0.45) return null;
    if (t < P4) { const up = smooth(LAND + 0.45, P3, t); return [walkX(t) - BACK + 60 * (1 - up), lerp(150, PH3, up)]; }
    if (t < CR - 0.12) { const d = ease.inOut((t - ARR - 0.3) / 0.42); return [lerp(CAT4 - BACK, CAT4 - 40, d), lerp(PH3, 150, d)]; } return null;
  }

  // ---------- camera ----------
  function cam(t) {
    let x = 0, s = 1; const a = smooth(DASH + 0.08, DASH + 0.85, t); x = lerp(0, X2 + 70, a); s = lerp(1, 0.8, a);
    if (t > P2) x = X2 + 70 - (X2 - spool(min(t, STOP3))[0]) * 0.8;
    if (t > P3) { const b = smooth(P3, WALK, t); x = lerp(X2 + 70 - (X2 - X3) * 0.8, 730, b); s = lerp(0.8, 0.92, b); }
    if (t > WALK) x = lerp(730, HOME + 90, (walkX(t) - CAT3) / (CAT4 - CAT3));
    if (t > ARR) { s = lerp(0.92, 1, smooth(ARR, ARR + 0.7, t)); x = lerp(HOME + 90, HOME, smooth(CR + 0.95, CR + 1.75, t)); }
    return [x, 330 / s, s];
  }

  // ---------- events ----------
  const all = [], add = (t, type, o = {}) => all.push({ t: +t.toFixed(5), type, x: 0.5, ...o }), whistle = (t0, d, a, b, v = 1) => { const n = Math.round(d / 0.022); for (let j = 0; j < n; j++) add(t0 + j * 0.022, 'slide', { p: +(a + (b - a) * (j / (n - 1)) ** 0.8).toFixed(3), v }); };
  [0.05, 0.62, 1.2, 1.72].forEach((a, i) => add(a, 'tug', { p: 1 + 0.12 * i, x: 0.7 })); add(P1, 'twang', { p: 1 }); add(P1 + 0.02, 'creak', { p: 1 }); add(SQ1 - 0.02, 'splat', { v: 1 }); whistle(UP1, 0.26, 0.5, 1.5); add(UP1, 'boing');
  for (let a = DASH; a < DASH + 0.62; a += 0.055) add(a, 'step', { p: 1.2 + 0.4 * hash(a, 1), v: 0.8 }); add(DASH + 0.62, 'hop'); add(DASH + 0.9, 'land', { v: 0.7 }); add(P2, 'twang', { p: 1.33 }); add(P2 + 0.02, 'creak', { p: 0.9 });
  for (let a = P2 + 0.16, g = 0.17; a < EDGE; a += g, g = max(0.062, g * 0.86)) add(a, 'step', { p: 1 + 0.3 * ((a - P2) / 2), v: 1 }); for (let a = EDGE; a < EDGE + 0.3; a += 0.034) add(a, 'air', { p: 1.5 + 0.5 * hash(a, 2) }); add(EDGE + 0.36, 'blink', { p: 1 }); whistle(FALL, LAND - FALL, 1.5, 0.4); add(LAND, 'fall');
  add(P3, 'twang', { p: 0.8 }); [0.1, 0.3, 0.47, 0.6].forEach((d, i) => add(P3 + d, 'creak', { p: 0.8 + 0.07 * i })); add(COME + 0.18, 'blink', { p: 1.2 }); const stride = 0.29; for (let a = WALK + 0.12, i = 0; a < ARR - 0.05; a += stride, i++) add(a, 'step', { p: i & 1 ? 0.8 : 1, v: 0.55 });
  add(ARR + 0.02, 'star', { p: 1 }); add(ARR + 0.12, 'star', { p: 1.5 }); [0, 0.2, 0.36, 0.5, 0.62, 0.73, 0.83].forEach((d, i) => add(P4 + d, 'creak', { p: 0.75 + 0.06 * i })); add(CR - 0.34, 'blink', { p: 1.6 }); add(CR, 'climax', { n: 1 }); add(CR, 'splat', { v: 1 }); add(CR + (FISH - CATQ) / V4, 'fish'); whistle(UP2, 0.26, 0.5, 1.5, 0.8); add(UP2, 'boing', { v: 0.8 }); all.sort((a, b) => a.t - b.t);

  // ---------- words ----------
  const meas = document.createElement('canvas').getContext('2d'), hookY = H * ((preset.hook && preset.hook.y) ?? 0.08), say = T.say || [['IT ROLLS', 'TO THE CAT!'], ['PULL FROM ABOVE:', 'IT RUNS AWAY!'], ['RIGHT IN BETWEEN:', 'IT JUST FOLLOWS']];
  const laid = [[P1 + 0.62, DASH + 0.1, say[0], 0], [P2 - 0.42, LAND + 0.2, say[1], 0.95], [COME + 0.1, ARR + 0.2, say[2], 0.3]].map(([a, b, lines, d]) => { let y = hookY; return { a, b, laid: lines.map((text, i) => { const f = fitFont(meas, text, 'Lilita', 400, [92, 142][i] * K, W * 0.88, 0.02); y += f.size * 0.8; const o = { text, size: f.size, w: f.w, y, a: a + (i ? d : 0), color: i ? '#ffd23f' : '#ffffff' }; y += f.size * 0.22 + H * 0.008; return o; }) }; });

  // ---------- drawing helpers ----------
  const ell = (g, x, y, rx, ry, rot = 0) => { g.beginPath(); g.ellipse(x, y, max(0.01, rx), max(0.01, ry), rot, 0, TAU); }, box = (g, x, y, w, h) => { g.beginPath(); g.rect(x, y, w, h); }, fs = (g, fill, lw, ink = pal.ink) => { if (lw) { g.lineWidth = lw; g.strokeStyle = ink; g.stroke(); } if (fill) { g.fillStyle = fill; g.fill(); } };
  const tube = (g, w, col, path, ink = 13) => { g.lineCap = g.lineJoin = 'round'; for (const [lw, c] of [[w + ink, pal.ink], [w, col]]) { g.beginPath(); path(); g.lineWidth = lw; g.strokeStyle = c; g.stroke(); } };

  // ---------- the cat: feet at 0, 0, looks to the right ----------
  function head(g, o) {
    const ink = pal.ink, c = pal.cat, c2 = pal.cat2, e = o.eye; g.lineJoin = g.lineCap = 'round';
    for (const [x, a] of [[-52, -0.35], [48, 0.32]]) { g.save(); g.translate(x, -62); g.rotate(a + (e === 'shut' ? (x < 0 ? -0.5 : 0.5) : 0.05 * sin(o.t * 7 + x))); g.beginPath(); g.moveTo(-38, 26); g.lineTo(-4, -52); g.lineTo(36, 24); g.closePath(); fs(g, c, 14); g.beginPath(); g.moveTo(-18, 18); g.lineTo(-3, -26); g.lineTo(18, 18); g.closePath(); fs(g, '#ff9fb2'); g.restore(); }
    ell(g, 0, 0, 104, 86); fs(g, c, 14); g.save(); g.clip(); g.strokeStyle = c2; g.lineWidth = 13; for (const x of [-24, 4, 32]) { g.beginPath(); g.moveTo(x, -92); g.lineTo(x * 0.8 + 1, -52); g.stroke(); } for (const y of [-6, 20]) { g.beginPath(); g.moveTo(-112, y); g.lineTo(-74, y + 5); g.stroke(); } g.fillStyle = 'rgba(120,40,0,0.13)'; ell(g, 0, 96, 130, 60); g.fill(); ell(g, 34, 42, 58, 38); fs(g, '#fff3df'); g.restore();
    const L = o.look || [0, 0]; g.strokeStyle = ink;
    for (const [i, x, rx] of [[0, -6, 27], [1, 66, 23]]) {
      if (e === 'shut') { g.lineWidth = 10; g.beginPath(); const d = i ? -1 : 1; g.moveTo(x - 20 * d, -30); g.lineTo(x + 12 * d, -10); g.lineTo(x - 20 * d, 10); g.stroke(); continue; }
      if (e === 'happy' || (e === 'peek' && i === 1)) { g.lineWidth = 10; g.beginPath(); g.arc(x, -4, rx * 0.8, PI * 1.08, PI * 1.92); g.stroke(); continue; }
      const big = e === 'wide' || e === 'dizzy' || e === 'star'; ell(g, x, -10, rx * (big ? 1.14 : 1), big ? 35 : 29); fs(g, '#eaff9a', 16); g.save(); g.clip();
      if (e === 'dizzy') { g.lineWidth = 5; g.beginPath(); for (let k = 0; k < 40; k++) { const a = k * 0.42 + o.t * 9, q = k * 0.72; g[k ? 'lineTo' : 'moveTo'](x + q * cos(a), -10 + q * sin(a)); } g.stroke(); }
      else { const px = x + 3 + L[0] * 11, py = -10 + L[1] * 13; ell(g, px, py, e === 'wide' ? 9 : e === 'star' ? 22 : 14, e === 'wide' ? 11 : e === 'star' ? 27 : 20); fs(g, ink); ell(g, px + 5, py - 8, e === 'star' ? 9 : 5, e === 'star' ? 10 : 6); fs(g, '#ffffff'); if (e === 'star') { ell(g, px - 8, py + 9, 5, 5); fs(g, '#ffffff'); } if (e === 'smug') { g.fillStyle = c; g.fillRect(x - 40, -50, 80, 26); g.lineWidth = 8; g.beginPath(); g.moveTo(x - 40, -24); g.lineTo(x + 40, -24); g.stroke(); } }
      g.restore();
    }
    g.beginPath(); g.moveTo(32, 20); g.lineTo(54, 20); g.lineTo(43, 32); g.closePath(); fs(g, '#ff7f96', 9); g.lineWidth = 7; if (e === 'wide') { ell(g, 43, 54, 12, 16); fs(g, '#7a2338', 13); } else if (e === 'star') { g.beginPath(); g.moveTo(16, 38); g.quadraticCurveTo(43, 88, 72, 38); g.closePath(); fs(g, '#7a2338', 13); } else if (e === 'shut') { box(g, 16, 40, 54, 20); fs(g, '#ffffff', 13); g.lineWidth = 5; for (const x of [29, 43, 57]) { g.beginPath(); g.moveTo(x, 40); g.lineTo(x, 60); g.stroke(); } } else { g.beginPath(); g.moveTo(43, 34); g.quadraticCurveTo(38, 52, 20, 46); g.moveTo(43, 34); g.quadraticCurveTo(50, 54, 70, 42); g.stroke(); }
    g.lineWidth = 4.5; for (const [x, y, d] of [[4, 34, -1], [4, 46, -1], [82, 32, 1], [82, 44, 1]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + d * 74, y - 8 + (y - 38) * 1.2); g.stroke(); }
  }
  const turn = (x, y, a) => [x * cos(a) - y * sin(a), x * sin(a) + y * cos(a)];
  function arm(g, o, i, to) { const [sx, sy] = turn([-30, 34][i], -212, o.lean || 0), mx = (sx + to[0]) / 2 + (i ? 10 : -10), my = (sy + to[1]) / 2 + 26; tube(g, 38, pal.cat, () => { g.moveTo(sx, sy); g.quadraticCurveTo(mx, my, to[0], to[1]); }); ell(g, to[0], to[1], 27, 25); fs(g, '#fff3df', 13); }
  function catBody(g, o) { // legs: a phase (turns), run: how far the feet go
    const c = pal.cat, c2 = pal.cat2, run = o.run || 0, ph = (o.legs || 0) * TAU; tube(g, 27, c, () => { const a = turn(-58, -72, o.lean || 0); g.moveTo(a[0], a[1]); g.bezierCurveTo(-165, -60, -165, -165, -128 + 18 * sin(o.t * 5), -222 + 9 * cos(o.t * 5)); });
    for (const i of [0, 1]) { const q = ph + i * PI, fx = (i ? 30 : -30) + run * 58 * sin(q), fy = -9 - run * 34 * max(0, cos(q)); tube(g, 42, i ? c : rgba(shade(c, -0.12)), () => { g.moveTo(i ? 26 : -28, -96); g.quadraticCurveTo((fx + (i ? 26 : -28)) / 2 + run * 14, -52, fx, fy - 6); }); ell(g, fx + 9, fy - 3, 31, 17); fs(g, '#fff3df', 13); }
    g.save(); g.rotate(o.lean || 0); if (o.back) arm(g, { ...o, lean: 0 }, 0, o.back); g.beginPath(); g.moveTo(-72, -78); g.bezierCurveTo(-96, -178, -62, -262, 6, -266); g.bezierCurveTo(70, -262, 92, -178, 74, -78); g.bezierCurveTo(60, -42, -58, -42, -72, -78); g.closePath(); fs(g, c, 14); g.save(); g.clip(); ell(g, 34, -138, 42, 82, 0.06); fs(g, '#fff3df'); g.strokeStyle = c2; g.lineWidth = 14; g.lineCap = 'round'; for (const y of [-196, -158, -120]) { g.beginPath(); g.moveTo(-94, y); g.quadraticCurveTo(-66, y - 10, -44, y + 4); g.stroke(); } g.fillStyle = 'rgba(120,40,0,0.14)'; ell(g, 6, -236, 92, 34); g.fill(); g.restore();
    g.translate(14, -316); g.rotate(o.tilt || 0); g.scale(0.88, 0.88); head(g, o); g.restore();
  }
  function pancake(g, o) { const c = pal.cat, w = 176, pop = o.pop ?? 1; tube(g, 16, c, () => { g.moveTo(-w + 10, -16); g.quadraticCurveTo(-w - 60, -10, -w - 92, -20 - 5 * sin(o.t * 9)); }); g.beginPath(); g.moveTo(-w, 0); g.quadraticCurveTo(-w - 16, -34, -w + 40, -36); g.lineTo(w - 40, -38); g.quadraticCurveTo(w + 18, -36, w, 0); g.closePath(); fs(g, c, 14); g.save(); g.clip(); g.strokeStyle = pal.cat2; g.lineWidth = 15; for (let x = -130; x < 60; x += 42) { g.beginPath(); g.moveTo(x, -44); g.lineTo(x + 12, 4); g.stroke(); } g.restore(); for (const x of [60, 146]) { g.beginPath(); g.moveTo(x - 26, -34); g.lineTo(x - 2, -66); g.lineTo(x + 20, -34); g.closePath(); fs(g, c, 13); } for (const x of [80, 128]) { ell(g, x, -52 - 12 * pop, 23, 25); fs(g, '#eaff9a', 13); ell(g, x + 4 * cos(o.t * 11), -52 - 12 * pop + 4 * sin(o.t * 11), 6, 7); fs(g, pal.ink); } }
  function fish(g, x, flat) { g.save(); g.translate(x, -30 * flat - 4); g.scale(1 + 0.5 * (1 - flat), flat); const c = '#7fd6ff'; g.beginPath(); g.moveTo(-34, 0); g.lineTo(-78, -30); g.lineTo(-70, 0); g.lineTo(-78, 30); g.closePath(); fs(g, '#4fb8ec', 13); ell(g, 14, 0, 60, 30); fs(g, c, 13); g.beginPath(); g.moveTo(-4, -28); g.quadraticCurveTo(14, -58, 32, -26); g.closePath(); fs(g, '#4fb8ec', 10); ell(g, 6, 12, 40, 14); fs(g, 'rgba(255,255,255,0.55)'); g.lineWidth = 5; g.beginPath(); g.arc(34, 0, 22, PI * 0.75, PI * 1.25); g.stroke(); ell(g, 50, -7, 9, 9); fs(g, '#ffffff', 8); ell(g, 52, -6, 4, 4); fs(g, pal.ink); g.restore(); }

  // ---------- the spool: a back board, the yarn, the strand, then a wheel with spokes in front ----------
  function drawSpool(g, x, y, phi, strand) {
    const w = pal.wood, n = 6; g.save(); g.translate(x, y); ell(g, 0, 0, R - 5, R - 5); fs(g, rgba(shade(w, -0.42)), 13); g.save(); g.clip(); g.strokeStyle = rgba(shade(w, -0.52)); g.lineWidth = 5; for (let i = -6; i <= 6; i++) { g.beginPath(); g.moveTo(-R, i * 40); g.quadraticCurveTo(0, i * 40 + 16, R, i * 40); g.stroke(); } g.restore();
    ell(g, 0, 0, r + 4, r + 4); const q = g.createRadialGradient(-40, -46, 10, 0, 0, r + 6); q.addColorStop(0, rgba(shade(pal.yarn, 0.34))); q.addColorStop(0.6, pal.yarn); q.addColorStop(1, rgba(shade(pal.yarn, -0.3))); fs(g, q, 13); g.save(); g.clip(); g.rotate(phi); g.lineWidth = 5; for (let i = 0; i < 9; i++) { g.strokeStyle = i & 1 ? rgba(shade(pal.yarn, -0.34)) : rgba(shade(pal.yarn, 0.3)); g.beginPath(); g.arc(3 * sin(i * 2), 3 * cos(i * 3), 24 + i * 12, i * 0.9, i * 0.9 + 4.4); g.stroke(); } g.restore(); g.restore();
    if (strand) strand();
    g.save(); g.translate(x, y); g.beginPath(); g.arc(0, 0, R, 0, TAU); g.arc(0, 0, R - 46, 0, TAU, true); const rim = g.createLinearGradient(-R, -R, R, R); rim.addColorStop(0, rgba(shade(w, 0.32))); rim.addColorStop(0.55, w); rim.addColorStop(1, rgba(shade(w, -0.22))); g.fillStyle = rim; g.fill(); g.save(); g.rotate(phi);
    for (let i = 0; i < n; i++) { g.save(); g.rotate((i * TAU) / n); box(g, 20, -15, R - 62, 30); fs(g, i % 3 ? w : rgba(shade(w, 0.1)), 12); g.fillStyle = w; g.fillRect(R - 60, -13, 20, 26); g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(44, -11, R - 100, 6); g.restore(); }
    for (let i = 0; i < n * 2; i++) { const a = ((i + 0.5) * PI) / n; ell(g, (R - 23) * cos(a), (R - 23) * sin(a), 7, 7); fs(g, rgba(shade(w, -0.45))); } g.strokeStyle = rgba(shade(w, -0.2)); g.lineWidth = 4; for (let i = 0; i < n; i++) { g.beginPath(); g.arc(0, 0, R - 33 + (i & 1) * 18, i * 1.05, i * 1.05 + 0.6); g.stroke(); } g.restore();
    ell(g, 0, 0, R, R); fs(g, null, 14); ell(g, 0, 0, R - 46, R - 46); fs(g, null, 10); ell(g, 0, 0, 44, 44); fs(g, rgba(shade(w, 0.12)), 12); ell(g, 0, 0, 20, 20); fs(g, '#8d97b4', 10); ell(g, -5, -6, 6, 6); fs(g, '#e8edff'); g.restore();
  }
  const strandPath = (g, a, b, sag) => { g.moveTo(a[0], a[1]); if (sag) g.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + sag, b[0], b[1]); else g.lineTo(b[0], b[1]); };
  const heap = (g, x, n) => { for (let i = 0; i < n; i++) { const a = hash(i, 5); tube(g, 11, pal.yarn, () => g.ellipse(x + (a - 0.5) * 90, -10 - i * 7, 46 + 22 * hash(i, 6), 13 + 7 * hash(i, 7), (hash(i, 8) - 0.5) * 0.5, 0, TAU), 9); } };

  // ---------- the room ----------
  function room(g, c, t) {
    const x0 = c[0] - 560 / c[2], x1 = c[0] + 560 / c[2], ink = pal.ink; g.fillStyle = pal.wall; g.fillRect(x0, -2600, x1 - x0, 2600); g.fillStyle = pal.wall2; for (let x = Math.floor(x0 / 100) * 100; x < x1; x += 100) g.fillRect(x, -2600, 50, 2600);
    for (let i = Math.floor(x0 / 100); i * 100 < x1; i++) for (let j = 0; j < 9; j++) if ((i + j) % 2 === 0) { const x = i * 100 + 25, y = -300 - j * 150; g.fillStyle = 'rgba(255,255,255,0.10)'; ell(g, x, y, 15, 9); g.fill(); g.beginPath(); g.moveTo(x - 12, y); g.lineTo(x - 26, y - 9); g.lineTo(x - 26, y + 9); g.closePath(); g.fill(); }
    for (let k = Math.floor(x0 / HOME) - 1; k * HOME < x1 + HOME; k++) { const X = k * HOME;
      { const wx = X + 486, wy = -858, ww = 330, wh = 430; const gl = g.createRadialGradient(wx + 165, wy + 235, 60, wx + 165, wy + 235, 720); gl.addColorStop(0, 'rgba(255,246,190,0.42)'); gl.addColorStop(1, 'rgba(255,246,190,0)'); g.fillStyle = gl; g.fillRect(wx - 560, wy - 500, 1450, 1450); box(g, wx - 24, wy - 24, ww + 48, wh + 48); fs(g, pal.trim, 13); const sk = g.createLinearGradient(0, wy, 0, wy + wh); sk.addColorStop(0, '#58c4ff'); sk.addColorStop(1, '#d9f6ff'); box(g, wx, wy, ww, wh); fs(g, sk, 13); g.save(); g.clip(); for (const [a, b, q] of [[70, 110, 1], [250, 190, 0.8]]) for (const [dx, dy, rr] of [[0, 0, 44], [46, 8, 34], [-44, 10, 32]]) { ell(g, wx + a + dx * q + 6 * sin(t * 0.6), wy + b + dy * q, rr * q * 1.2, rr * q * 0.75); fs(g, '#ffffff'); } g.fillStyle = '#5cc06a'; ell(g, wx + 80, wy + wh + 30, 190, 110); g.fill(); g.fillStyle = '#48ab5a'; ell(g, wx + 290, wy + wh + 40, 170, 130); g.fill(); g.restore(); g.fillStyle = pal.trim; g.fillRect(wx + ww / 2 - 9, wy, 18, wh); g.fillRect(wx, wy + wh / 2 - 9, ww, 18); box(g, wx - 44, wy + wh + 20, ww + 88, 30); fs(g, pal.trim, 13); }
      { g.save(); g.translate(X - 250, -732); g.scale(0.86, 0.86); g.rotate(0.035); box(g, -130, -100, 260, 200); fs(g, '#ffd05a', 13); box(g, -102, -72, 204, 144); fs(g, '#ffe9ef', 10); tube(g, 12, pal.yarn, () => g.arc(0, 0, 44, 0, TAU), 9); g.lineWidth = 5; g.strokeStyle = rgba(shade(pal.yarn, -0.25)); for (const a of [0.2, 0.9, 1.7, 2.4]) { g.beginPath(); g.ellipse(0, 0, 42, 17, a, 0, TAU); g.stroke(); } g.restore(); }
      { const a = X + XE - HOME, b = X + 280; for (const x of [a + 90, b - 130]) { g.beginPath(); g.moveTo(x, -SHELF + 30); g.lineTo(x, -SHELF + 150); g.quadraticCurveTo(x + 20, -SHELF + 60, x + 86, -SHELF + 30); g.closePath(); fs(g, '#7b5bd6', 12); } box(g, a, -SHELF, b - a, 36); fs(g, rgba(shade(pal.wood, -0.06)), 14); g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(a + 6, -SHELF + 5, b - a - 12, 8); g.fillStyle = 'rgba(20,20,70,0.16)'; g.fillRect(a + 10, -SHELF + 43, b - a - 20, 22); } }
    g.fillStyle = pal.trim; g.fillRect(x0, -190, x1 - x0, 190); g.fillStyle = 'rgba(120,80,40,0.10)'; for (let x = Math.floor(x0 / 150) * 150; x < x1; x += 150) { g.fillRect(x + 22, -140, 106, 78); } g.strokeStyle = ink; g.lineWidth = 11; for (const y of [-190, -166, -30]) { g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); }
    const fl = g.createLinearGradient(0, 0, 0, 640); fl.addColorStop(0, rgba(shade(pal.floor, -0.1))); fl.addColorStop(0.2, pal.floor); fl.addColorStop(1, rgba(shade(pal.floor, -0.28))); g.fillStyle = fl; g.fillRect(x0, 0, x1 - x0, 900); g.strokeStyle = 'rgba(90,40,20,0.35)'; g.lineWidth = 6; const rows = [0, 54, 128, 228, 360, 530, 760]; for (let j = 1; j < rows.length; j++) { g.beginPath(); g.moveTo(x0, rows[j]); g.lineTo(x1, rows[j]); g.stroke(); for (let x = Math.floor(x0 / 600) * 600 - 600; x < x1 + 200; x += 600) { const q = x + ((j * 230) % 600); g.beginPath(); g.moveTo(q, rows[j - 1]); g.lineTo(q, rows[j]); g.stroke(); } } g.lineWidth = 13; g.strokeStyle = ink; g.beginPath(); g.moveTo(x0, 0); g.lineTo(x1, 0); g.stroke();
  }
  function arrow(g, x, y, d, k) { g.save(); g.translate(x + d * 16 * max(0, sin(k)), y); g.scale(d, 1); g.lineJoin = 'round'; g.beginPath(); g.moveTo(-110, -34); g.lineTo(26, -34); g.lineTo(26, -78); g.lineTo(126, 0); g.lineTo(26, 78); g.lineTo(26, 34); g.lineTo(-110, 34); g.closePath(); fs(g, '#ffd23f', 18); g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(-104, -28, 126, 14); g.restore(); g.save(); g.translate(x + d * 16 * max(0, sin(k)) - d * 34, y + 4); g.font = '400 62px Lilita'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = pal.ink; g.fillText('?', 0, 0); g.restore(); }
  function rule(g, t, xs, th, px, ph) { // the line of the yarn down to the floor, and the point where the wheel stands
    const on2 = smooth(P2 - 0.1, P2 + 0.2, t) * (1 - smooth(LET - 0.15, LET, t)), on3 = smooth(COME - 0.1, COME + 0.3, t) * (1 - smooth(ARR + 0.2, ARR + 0.42, t)), a = max(on2, on3); if (a <= 0) return; const fx = xs + foot(th), hit = abs(fx - xs) < 4; g.save(); g.globalAlpha = a; g.lineCap = 'round'; g.setLineDash([4, 24]); for (const [w, c] of [[20, pal.ink], [11, '#ffffff']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.moveTo(xs + r * sin(th), -(R - r * cos(th))); g.lineTo(fx, 0); g.stroke(); } g.setLineDash([]);
    ell(g, xs, 6, 17, 17); fs(g, '#ff2d2d', 14); if (hit) { const q = 0.5 + 0.5 * sin(t * 9); g.lineWidth = 7; g.strokeStyle = `rgba(255,255,255,${(0.9 - 0.6 * q).toFixed(3)})`; ell(g, xs, 6, 28 + 16 * q, 28 + 16 * q); g.stroke(); } else { ell(g, fx, 6, 17, 17); fs(g, '#ffffff', 14); }
    if (on3 > 0) { const A = 150; g.lineWidth = 9; for (const [w, c] of [[18, pal.ink], [9, '#ffd23f']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.arc(xs, 0, A, -th, 0); g.stroke(); } g.font = '400 70px Lilita'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 16; g.strokeStyle = pal.ink; const s = `${Math.round((MAGIC * 180) / PI)}°`; g.strokeText(s, xs + A + 18, -70); g.fillStyle = '#ffd23f'; g.fillText(s, xs + A + 18, -70); } g.restore();
  }

  // ---------- where the cat is and what it does ----------
  function catAt(t) {
    const S = spool(t), xs = S[0], o = { t, eye: 'ok', look: [1, 0], x: 0, h: 0, dir: 1, q: 0, lean: 0, arms: [], legs: 0, run: 0 }, spring = (a, v = 1, f = 20, d = 8) => (t < a ? 0 : v * exp(-d * (t - a)) * cos(f * (t - a)));
    if (t < UP1) { const go = t > P1, pulled = go ? (xs - X0) / 2 : 6 * sin(t * 10), k = pulled / 150, touch = clamp((xs - (CAT1 - R - 44)) / 190); Object.assign(o, { x: CAT1 + 46 * touch, dir: -1, q: t > SQ1 ? 1 : 0.8 * touch ** 1.6, lean: go ? -0.13 - 0.16 * touch : -0.05 - 0.04 * sin(t * 9), eye: touch > 0 || (go && xs > -130) ? 'wide' : go ? 'ok' : t % 1.6 > 1.45 ? 'happy' : 'ok', look: [1, go ? 0.1 : 0.4 * sin(t * 3)] }); o.arms = [0, 0.5].map((f, i) => { const a = (k + f) * TAU; return [178 + 46 * cos(a) + 20 + 46 * touch, R - r + 30 * max(0, sin(a)) * (go ? 1 : 0.15)]; }); return o; }
    if (t < DASH) { o.x = CAT1; o.dir = 1; o.q = spring(UP1); o.eye = t < UP1 + 0.3 ? 'dizzy' : 'smug'; o.h = 60 * max(0, sin(clamp((t - UP1) / 0.26) * PI)); o.arms = [[CAT1 - 66, 120], [CAT1 + 66, 120]]; return o; }
    if (t < P2 - 0.02) { const a = clamp((t - DASH) / 0.62), b = clamp((t - DASH - 0.62) / 0.28), xe = X2 + OFF2 + 95, xj = xe - 330; o.x = t < DASH + 0.62 ? lerp(CAT1, xj, a * a) : lerp(xj, xe, b); o.h = b > 0 ? SHELF * ease.out(b) + 170 * sin(b * PI) : 0; o.dir = b >= 1 ? -1 : 1; o.run = b >= 1 ? 0 : 1; o.legs = t * 5; o.lean = b >= 1 ? 0 : 0.28; o.eye = 'smug'; o.q = spring(DASH + 0.9, 0.25); const f = smooth(DASH + 0.92, P2 - 0.1, t); o.arms = b >= 1 ? [[xe - 95 + 20 * (1 - f), PH2 - 60 * (1 - f)], [xe - 95 + 10, PH2 + 56 * f]] : [[o.x + 80, o.h + 230], [o.x - 70, o.h + 170]]; return o; }
    if (t < EDGE) { const px = xs + OFF2, k = (X2 - xs) / 170; Object.assign(o, { x: px + 95, h: SHELF, dir: -1, run: smooth(P2, P2 + 0.3, t), legs: t * 3.4 + (X2 - xs) / 420, lean: -0.1 + 0.2 * smooth(P2, P2 + 0.5, t), eye: t < P2 + 0.35 ? 'ok' : 'wide', look: [0.9, 1] }); o.arms = [0, 0.5].map((f) => { const a = (k + f) * TAU; return [px + 14 * max(0, sin(a)), PH2 + 28 + 28 * cos(a)]; }); return o; }
    if (t < LAND) { const u = t - EDGE, air = u < 0.3; Object.assign(o, { x: XE - 70 * (1 - exp(-u / 0.072)), h: t < FALL ? SHELF : SHELF - 4500 * (t - FALL) ** 2, dir: -1, run: air ? 1 : 0.15, legs: t * 7, eye: 'wide', look: air ? [0.8, 0.4] : [0.2, t < FALL - 0.02 ? (u < 0.42 ? 0 : 1) : 1] }); o.arms = t < LET ? [[xs + OFF2, PH2], [xs + OFF2, PH2 + 50]] : t < FALL ? [[o.x + 92, o.h + 180], [o.x - 92, o.h + 180]] : [[o.x + 120, o.h + 400], [o.x - 120, o.h + 400]]; return o; }
    if (t < P4 + 0.02) { const p = paw(t), w = walkX(t), up = smooth(LAND + 0.3, LAND + 0.55, t), moving = t > WALK && t < ARR; Object.assign(o, { x: w, dir: 1, q: spring(LAND, 0.72, 17, 9), run: moving ? 0.62 * min(1, (t - WALK) / 0.3, (ARR - t) / 0.2) : 0, legs: (w - CAT3) / 215, eye: t < LAND + 0.4 ? 'dizzy' : t < P3 + 0.2 ? 'ok' : t < COME + 0.18 ? 'shut' : t < WALK - 0.05 ? 'peek' : t < ARR ? 'happy' : 'star', look: t > ARR ? [1, 0.8] : t > LAND + 0.4 && t < P3 + 0.2 ? [0.4, -0.6] : [1, 0], tilt: moving ? 0.05 * sin(((w - CAT3) / 215) * TAU) - 0.06 : 0, lean: t > ARR ? 0.62 * ease.inOut((t - ARR - 0.3) / 0.42) : t > P3 + 0.15 && t < COME + 0.18 ? 0.16 : 0 }); if (p && up > 0) o.hold = p; o.arms = [null, t > P3 + 0.15 && t < COME + 0.18 ? [w + 74, 330] : t > ARR + 0.28 ? [w + 120, 120] : [w + 60 + (moving ? 26 * sin(((w - CAT3) / 215) * TAU) : 0), 128]]; return o; }
    if (t < UP2) { const d = ease.inOut((t - ARR - 0.3) / 0.42), touch = clamp((xs - (CAT4 - 40 - R)) / 170), see = t > CR - 0.42; Object.assign(o, { x: lerp(CAT4, CATQ, smooth(P4, CR, t)), dir: 1, q: t > CR ? 1 : 0.8 * touch ** 2, lean: see ? lerp(0.62, 0.36, smooth(CR - 0.42, CR - 0.34, t)) : 0.62 * d, eye: see ? 'wide' : 'star', look: see ? [-0.9, -0.5] : [1, 0.8], tilt: see ? -0.3 : 0 }); if (t < CR - 0.12) o.hold = paw(t); o.arms = [null, see ? [o.x + 130, 190] : [o.x + 128, 100]]; return o; }
    { const u = t - UP2, m = smooth(UP2, UP2 + 0.3, t), sit = smooth(END - 0.75, END - 0.2, t); Object.assign(o, { x: lerp(CATQ, HOME + CAT1, m), dir: -1, q: spring(UP2), h: 60 * max(0, sin(clamp(u / 0.26) * PI)), eye: u < 0.45 ? 'dizzy' : xs > HOME - 620 ? 'ok' : 'smug', look: [1, 0.1], lean: -0.05 * sit }); o.arms = [[lerp(o.x + 70, HOME + 244, sit), lerp(120, R - r, sit)], [lerp(o.x - 70, HOME + 152, sit), lerp(120, R - r, sit)]]; return o; }
  }

  // ---------- the state ----------
  let t = 0, nx = 0, climax = null; const events = [], curves = { speed: [], tempo: [], drag: [] }, shakes = [[SQ1, 22], [LAND, 16], [CR, 34]], speed = (tt) => abs(spool(tt + 0.004)[1] - spool(tt - 0.004)[1]) / 0.008;
  const tempo = (tt) => (tt < P1 - 0.1 ? 0.9 : tt < SQ1 ? 1.25 : tt < UP1 + 0.1 ? 0 : tt < P2 - 0.05 ? 1.1 : tt < EDGE ? 1.5 : tt < WALK - 0.1 ? 0 : tt < ARR ? 1 : 0);
  return {
    get t() { return t; }, get count() { return 1; }, get countAt() { return -9; }, get climax() { return climax; }, events, curves,
    step() { t += 1 / fps; while (nx < all.length && all[nx].t <= t + 1e-9) { const e = all[nx++]; events.push(e); if (e.type === 'climax') climax = CR; } curves.speed.push(+(speed(t) / 3.4).toFixed(4)); curves.tempo.push(tempo(t)); curves.drag.push(+(t > WALK && t < ARR ? 1 : 0).toFixed(2)); },
    checksum() { const s = spool(t), c = catAt(t); return `${s[0].toFixed(3)},${s[1].toFixed(4)},${c.x.toFixed(2)},${c.h.toFixed(2)},${c.q.toFixed(3)}|${t.toFixed(5)}`; },
    proof() {
      const deg = (a) => ((a * 180) / PI).toFixed(1), v = (tt) => (spool(tt + 0.001)[0] - spool(tt - 0.001)[0]) / 0.002, w = (tt) => (spool(tt + 0.001)[1] - spool(tt - 0.001)[1]) / 0.002; let slip = 0, off = 0, turned = 0;
      for (let q = 0.1; q < IN - 0.05; q += 0.05) if (q < WALK - 0.02 || q > P4 + 0.02) slip = max(slip, abs(v(q) - R * w(q))); for (let q = WALK; q < ARR + 0.25; q += 0.05) { const p = paw(q), s = spool(q); off = max(off, abs(foot(angle(s[0], p[0], p[1])))); turned = max(turned, abs(w(q))); }
      const pull = v(P1 + 0.6) - r * w(P1 + 0.6), th2 = angle(spool(P2 + 1)[0], paw(P2 + 1)[0], paw(P2 + 1)[1]);
      return [{ name: 'pulled low', ok: v(P1 + 0.6) > 0 && abs(v(P1 + 0.6) / pull - 1 / (1 - r / R)) < 1e-3, detail: `it comes ${(v(P1 + 0.6) / pull).toFixed(2)} times as fast as the yarn is pulled` }, { name: 'from above', ok: th2 > MAGIC && v(P2 + 1) < 0, detail: `the yarn points up at ${deg(th2)} degrees, more than ${deg(MAGIC)}, so it rolls away` }, { name: 'in between', ok: off < 0.5 && turned < 1e-6, detail: `the line of the yarn meets the floor ${off.toFixed(3)} px from the point where the wheel stands, it doesn't turn` }, { name: 'rolling', ok: slip < 0.5, detail: `no slipping while it rolls (at most ${slip.toExponential(1)} px a second)` }];
    },
    boxes(tt) { const o = []; for (const w of laid) for (const l of w.laid) if (tt > l.a + 0.3 && tt < w.b - 0.12) o.push({ kind: 'text', text: l.text, x: W / 2 - l.w / 2, y: l.y - l.size * 0.8, w: l.w, h: l.size * 1.1 }); return o; },
    draw(ctx) {
      const c = cam(t), s = c[2], f = Math.round(t * fps), [xs, phi] = spool(t), o = catAt(t), y = -R - bump(xs, t), p = paw(t), ink = pal.ink; let sh = 0; for (const [a, q] of shakes) if (t >= a) sh = max(sh, q * exp(-7 * (t - a)));
      ctx.save(); ctx.scale(K, K); ctx.translate(540 + (hash(f, 1) - 0.5) * 2 * sh, 960 + (hash(f, 2) - 0.5) * 2 * sh); ctx.scale(s, s); ctx.translate(-c[0], c[1]); room(ctx, c, t);
      if (t < P1 + 0.3 || t > END - 0.5) { const a = t < P1 + 0.3 ? 1 - smooth(P1, P1 + 0.3, t) : 0, X = 0; if (a > 0) { ctx.globalAlpha = a; arrow(ctx, X - 235, 158, -1, t * 7); arrow(ctx, X + 235, 158, 1, t * 7 + PI); ctx.globalAlpha = 1; } }
      const shadow = (x, w, a = 0.22) => { ctx.fillStyle = `rgba(42,16,50,${a})`; ell(ctx, x, 12, w, 17); ctx.fill(); }; shadow(xs, R * 0.8); if (o.h < SHELF - 1) shadow(o.x, 100 * (1 - 0.5 * clamp(o.h / 600)), 0.2 * (1 - 0.6 * clamp(o.h / 600))); if (t > WALK - 0.5) fish(ctx, FISH, t > CR + (FISH - CATQ) / V4 ? 0.16 : 1);
      if (t > P1 && t < UP1 + 1) heap(ctx, CAT1 + 150, Math.round(6 * clamp((t - P1) / 1.1)));
      const flat = o.q > 0.8, L = (q) => [((q[0] - o.x) * o.dir) / CZ, -(q[1] - o.h) / CZ], place = (fn) => { ctx.save(); ctx.translate(o.x, -o.h); ctx.scale(o.dir * CZ * (1 + 0.62 * o.q), CZ * (1 - 0.86 * o.q)); fn(); ctx.restore(); };
      if (flat) { ctx.save(); ctx.translate(o.x, 0); ctx.scale(o.dir, 1); pancake(ctx, { t, pop: 1 + 0.6 * exp(-6 * max(0, t - (t < P2 ? SQ1 : CR))) * cos(26 * (t - (t < P2 ? SQ1 : CR))) }); ctx.restore(); } else place(() => { if (o.hold) arm(ctx, o, 0, L(o.hold)); catBody(ctx, o); });
      // the strand: tight from the axle to the paw, or slack
      let tight = null; const strand = () => { if (!p) { const loose = t > LET && t < LAND + 0.5 ? smooth(LET, LET + 0.2, t) : 0; if (loose) tube(ctx, 12, pal.yarn, () => { ctx.moveTo(xs + r, y); ctx.quadraticCurveTo(xs + r + 20, -60, xs + R + 60, -10); ctx.lineTo(xs + R + 150, -8); }, 9); return; } const slack = t < P1 ? 74 * (1 - 0.5 * abs(sin(t * 5.4))) * (1 - smooth(P1 - 0.12, P1, t)) : t < P2 && t > P2 - 0.6 ? 60 * (1 - smooth(P2 - 0.2, P2, t)) : t > LAND && t < P3 ? 110 * (1 - smooth(P3 - 0.15, P3, t)) : 0, th = t < P1 ? 0 : angle(xs, p[0], p[1]), a = [xs + r * sin(th), y + r * cos(th)]; tight = th; tube(ctx, 16, pal.yarn, () => strandPath(ctx, a, [p[0], -p[1]], slack), 10); };
      drawSpool(ctx, xs, y, phi, strand); if (p && tight != null && t > P2 - 0.2) rule(ctx, t, xs, tight, p[0], p[1]);
      if (!flat) place(() => { const paws = o.arms.map((q, i) => q && [i, L(q)]).filter(Boolean); if (o.hold) { const q = L(o.hold); ell(ctx, q[0], q[1], 27, 25); fs(ctx, '#fff3df', 13); } for (const [i, q] of paws) arm(ctx, o, i, q); });
      if (t < SQ1 && xs + R > o.x - 60) drawSpool(ctx, xs, y, phi, null); if (t > P4 && t < CR && xs + R > o.x - 90) drawSpool(ctx, xs, y, phi, null);
      const puff = (x, h, t0, n, k) => { const u = (t - t0) / 0.6; if (u < 0 || u > 1) return; for (let i = 0; i < n; i++) { const a = -PI * hash(i, k), d = (90 + 240 * hash(i, k + 1)) * ease.out(u); ctx.globalAlpha = 0.85 * (1 - u); ell(ctx, x + d * cos(a) * 1.3, -h + d * sin(a) * 0.55 - 12, 30 * (1 - 0.5 * u), 30 * (1 - 0.5 * u)); fs(ctx, '#fff6e2'); } ctx.globalAlpha = 1; }; puff(CAT1, 0, SQ1, 14, 31); puff(CAT1 - 60, 0, DASH, 8, 33); puff(CAT3, 0, LAND, 14, 35); puff(CATQ, 0, CR, 18, 37);
      if (t > UP1 + 0.02 && t < UP1 + 0.42 || t > UP2 + 0.02 && t < UP2 + 0.6) for (let i = 0; i < 4; i++) { const a = t * 6 + (i * TAU) / 4, x = o.x + 100 * cos(a), h = o.h + 500 + 20 * sin(a); ctx.save(); ctx.translate(x, -h); ctx.rotate(a); ctx.beginPath(); for (let j = 0; j < 10; j++) { const q = (j * PI) / 5, d = j & 1 ? 9 : 21; ctx[j ? 'lineTo' : 'moveTo'](d * cos(q), d * sin(q)); } ctx.closePath(); fs(ctx, '#ffd23f', 9); ctx.restore(); }
      ctx.restore();
      for (const w of laid) { if (t < w.a || t > w.b) continue; const my = (w.laid[0].y + w.laid[w.laid.length - 1].y) / 2; w.laid.forEach((l, i) => { if (t < l.a) return; const q = ease.back((t - l.a) / 0.26), a = clamp((t - l.a) / 0.08) * clamp((w.b - t) / 0.1); ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, my); ctx.scale(q, q); ctx.translate(-W / 2, -my); extruded(ctx, l.text, W / 2, l.y, { size: l.size, color: l.color, depth: i ? 0.075 : 0.045, depthColor: rgba(shade(l.color, -0.62)), outline: 0.1, outlineColor: '#000000', spacing: 0.02 }); ctx.restore(); }); }
    },
  };
}
