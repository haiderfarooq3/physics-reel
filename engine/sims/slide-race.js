// slide-race: three penguins, three slides, the same start and the same finish. The straight slide is the shortest, one drops
// first and runs flat, the one in the middle is a cycloid (the path of a point on the rim of a rolling wheel). Ice, so no
// friction, only gravity: the curve wins and the shortest slide comes last. Then every slide becomes that curve and everybody
// starts somewhere else on it, and they still ring their gongs at the same moment. First three of them, then ten.
// The rides are worked out piece by piece (v * v = 2 g (start height - height), every short straight piece solved exactly),
// `check` compares them with the formulas.
import { rgba, shade, clamp, lerp, ease, extruded, fitFont } from '../core/gfx.js';

const TAU = Math.PI * 2, smooth = (a, b, t) => { if (b <= a) return t >= b ? 1 : 0; const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };
const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, T = P.texts || {}, pal = { ink: '#1b1a33', body: '#2a3768', beak: '#ff9a1f', snow: '#f6f7ff', shadow: '#94a6e6', ...(preset.palette || {}) };
  const LANES = pal.lanes || ['#b05cf0', '#ff5fb0', '#ff8a2a', '#33c26e', '#2f86ff', '#ffc22b', '#ff4747', '#22c3cf', '#93d13a', '#6f6bff'];
  const K = Math.min(W, H) / 1080;
  // the world in pixels of a 1080 wide frame: x to the right, h up from the lowest line of the slides, z away from you
  const r = P.radius ?? 236, X = Math.PI * r, TOP = 2 * r, G = r * (Math.PI / (P.time ?? 2.3)) ** 2, KX = 0.28, KY = 0.46, LANE = 270, SW = 158, GY = 1300, MID = 5, CS = P.cast ?? 1.15, NOSE = 112 * CS, LEAD = 150, OUT = NOSE + 46;
  const TEN = LANES.length, pr = (x, h, z) => [x + KX * z, GY - h - KY * z], zOf = (k) => (k - MID) * LANE;

  // ---------- the three slides, cut into N short straight pieces of the same length ----------
  const N = 900;
  const build = (f, len) => { const p = []; for (let i = 0; i <= N; i++) p.push(f((len * i) / N)); const s = [0]; for (let i = 1; i <= N; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return { p, s, len: s[N] }; };
  const lineL = Math.hypot(X, TOP), line = build((s) => [(X * s) / lineL, TOP * (1 - s / lineL)], lineL);
  const curve = build((s) => { const a = 2 * Math.acos(clamp(1 - s / (4 * r), 0, 1)); return [r * (a - Math.sin(a)), r * (1 + Math.cos(a))]; }, 4 * r);
  const DB = ((P.steep ?? 82) * Math.PI) / 180, DR = r * (P.bend ?? 0.75), D1 = (TOP - DR * (1 - Math.cos(DB))) / Math.sin(DB), DX = D1 * Math.cos(DB), D2 = DR * DB, DF = X - DX - DR * Math.sin(DB);
  const drop = build((s) => { if (s < D1) return [s * Math.cos(DB), TOP - s * Math.sin(DB)]; if (s < D1 + D2) { const a = DB - (s - D1) / DR; return [DX + DR * (Math.sin(DB) - Math.sin(a)), DR * (1 - Math.cos(a))]; } return [X - DF + s - D1 - D2, 0]; }, D1 + D2 + DF);
  // a ride from piece i0, starting at rest: on a straight piece gravity pulls evenly, so the time for it is 2 ds / (v0 + v1)
  function ride(sh, f = 1) {
    const i0 = Math.round((1 - f) * N), v = [], tt = []; for (let i = i0; i <= N; i++) v.push(Math.sqrt(2 * G * Math.max(0, sh.p[i0][1] - sh.p[i][1])));
    tt.push(0); for (let i = 1; i < v.length; i++) tt.push(tt[i - 1] + (2 * (sh.s[i0 + i] - sh.s[i0 + i - 1])) / Math.max(1e-9, v[i] + v[i - 1]));
    const at = (p) => { if (p <= 0) return [sh.s[i0], 0]; let a = 0, b = tt.length - 1; if (p >= tt[b]) return [sh.len, v[b]]; while (b - a > 1) { const m = (a + b) >> 1; if (tt[m] <= p) a = m; else b = m; } const d = p - tt[a], acc = (v[b] - v[a]) / (tt[b] - tt[a]); return [sh.s[i0 + a] + v[a] * d + 0.5 * acc * d * d, v[a] + acc * d]; };
    return { at, T: tt[tt.length - 1], s0: sh.s[i0], sh, f };
  }
  const pt = (sh, s) => { if (s <= 0) return [s, TOP]; if (s >= sh.len) return [X + s - sh.len, 0]; const x = (s / sh.len) * N, i = Math.min(N - 1, Math.floor(x)), q = x - i; return [lerp(sh.p[i][0], sh.p[i + 1][0], q), lerp(sh.p[i][1], sh.p[i + 1][1], q)]; };
  // a long body on a bent slide: it rests on two points
  function lie(sh, s) { const a = pt(sh, s - 62), b = pt(sh, s + 62), q = pt(sh, s), dx = b[0] - a[0], dh = b[1] - a[1], l = Math.hypot(dx, dh) || 1, nx = -dh / l, nh = dx / l, d = Math.max(0, ((a[0] + b[0]) / 2 - q[0]) * nx + ((a[1] + b[1]) / 2 - q[1]) * nh); return { x: q[0] + nx * d, h: q[1] + nh * d, rot: Math.atan2(dh, dx) }; }

  // ---------- slow motion near the finish: screen time to slide time and back ----------
  function clock(pa, pb, sl) { const d = 1 / 480, o = [0]; let p = 0; while (p < pb) { p += d * lerp(1, sl, smooth(pa - 0.12, pa + 0.12, p)); o.push(p); } const n = o.length - 1; return { at: (u) => { const x = u / d; if (x <= 0) return 0; if (x >= n) return o[n] + u - n * d; const i = Math.floor(x); return lerp(o[i], o[i + 1], x - i); }, inv: (q) => { let i = 1; while (i < n && o[i] < q) i++; return (i - (o[i] - q) / (o[i] - o[i - 1])) * d; } }; }

  // ---------- the timetable ----------
  const three = [MID - 1, MID, MID + 1], SL = P.slowmo ?? 0.55, HOP = 0.72, F2 = P.starts || [0.3, 0.62, 1], F3 = Array.from({ length: TEN }, (_, k) => 0.19 + (0.81 * k) / (TEN - 1));
  const first = [ride(drop), ride(curve), ride(line)], Tc = first[1].T, T1 = Math.max(...first.map((q) => q.T)), GO1 = P.go ?? 0.75;
  const round1 = { go: GO1, clk: clock(Tc - 0.4, T1 + 0.03, SL), rides: {} }; three.forEach((k, i) => (round1.rides[k] = first[i])); const ringAt = (rd, k) => rd.go + rd.clk.inv(rd.rides[k].T);
  const order = [...three].sort((a, b) => ringAt(round1, a) - ringAt(round1, b)), A1 = ringAt(round1, order[0]), Z1 = ringAt(round1, order[2]), M0 = Z1 + (P.hold ?? 1.5);
  const round2 = { go: M0 + HOP + 0.92, clk: clock(Tc - 0.35, Tc + 0.03, SL), rides: {} }; three.forEach((k, i) => (round2.rides[k] = ride(curve, F2[i]))); const A2 = ringAt(round2, MID), POP0 = A2 + 1.35;
  const pops = {}; [3, 7, 2, 8, 1, 9, 0].forEach((k, i) => (pops[k] = POP0 + 0.12 * i));
  const round3 = { go: POP0 + 0.12 * 7 + 0.85, clk: clock(Tc - 0.35, Tc + 0.03, SL), rides: {} }; for (let k = 0; k < TEN; k++) round3.rides[k] = ride(curve, F3[k]); const A3 = ringAt(round3, MID), AV = A3 + (P.avalanche ?? 1.15);
  if (preset.hook && preset.hook.until == null) preset.hook.until = Z1;

  // ---------- where a penguin is ----------
  function onSlide(rd, k, t, rank) {
    const q = rd.rides[k], u = t - rd.go; if (u < 0) return { ...lie(q.sh, q.s0), mode: 'wait', s: q.s0, v: 0, sh: q.sh, wait: -u };
    const p = rd.clk.at(u); if (p < q.T) { const [s, v] = q.at(p); return { ...lie(q.sh, s), mode: 'run', s, v, sh: q.sh }; }
    const age = t - ringAt(rd, k); return { ...lie(q.sh, q.sh.len - 58 * (1 - Math.exp(-8 * age))), mode: 'hit', s: q.sh.len, v: 0, sh: q.sh, age, rank };
  }
  const hop = (a, b, u, k) => ({ x: lerp(a.x, b.x, ease.inOut(u)), h: lerp(a.h, b.h, u) + 4 * (230 + 25 * (k % 3)) * u * (1 - u), rot: a.rot + (b.rot - a.rot + TAU) * ease.inOut(u), mode: 'hop', v: 0, u });
  function pose(k, t) {
    const trio = three.includes(k); if (!trio) return t < pops[k] ? null : onSlide(round3, k, t, 1);
    if (t < M0) return onSlide(round1, k, t, 1 + order.indexOf(k)); if (t < M0 + HOP) return hop(onSlide(round1, k, M0, 1), onSlide(round2, k, M0 + HOP, 1), (t - M0) / HOP, k);
    if (t < POP0) return onSlide(round2, k, t, 1); if (t < POP0 + HOP) return hop(onSlide(round2, k, POP0, 1), onSlide(round3, k, POP0 + HOP, 1), (t - POP0) / HOP, k); return onSlide(round3, k, t, 1);
  }
  const grow = (k, t) => (three.includes(k) ? 1 : t < pops[k] ? 0 : Math.max(0.02, ease.back((t - pops[k]) / 0.42)));
  const own = { [MID - 1]: drop, [MID]: curve, [MID + 1]: line }, morph = (t) => ease.inOut((t - M0 - 0.05) / 0.5);
  function shapeOf(k, t) { const m = own[k] && own[k] !== curve ? morph(t) : 1; if (m >= 1) return curve.p; if (m <= 0) return own[k].p; return own[k].p.map((q, i) => [lerp(q[0], curve.p[i][0], m), lerp(q[1], curve.p[i][1], m)]); }

  // ---------- camera ----------
  const wide = [372, GY - 206, 0.95], fin = [592, GY - 190, 0.98], ten = [356, GY - 262, 0.56], shots = [
    [-9, -9, 0.35, 1.0, () => [322, GY - 288, 1.08]], [GO1 + 1.1, GO1 + 2.1, M0 - 0.1, M0 + 0.5, () => fin], [round2.go + 1.1, round2.go + 2.1, POP0, POP0 + 0.6, () => fin],
    [POP0, POP0 + 0.85, 1e9, 1e9, () => ten], [round3.go + 1.2, round3.go + 2.3, 1e9, 1e9, () => [462, GY - 256, 0.6]]];
  const cam = (t) => { let c = wide; for (const [a, b, d, e, f] of shots) { const w = smooth(a, b, t) * (1 - smooth(d, e, t)); if (w > 0) { const q = f(t); c = [lerp(c[0], q[0], w), lerp(c[1], q[1], w), Math.exp(lerp(Math.log(c[2]), Math.log(q[2]), w))]; } } return c; };

  // ---------- events ----------
  const all = [], add = (t, type, o = {}) => all.push({ t: +t.toFixed(5), type, x: 0.5, ...o });
  for (const rd of [round1, round2, round3]) { add(rd.go - 0.6, 'ready'); add(rd.go - 0.3, 'ready'); add(rd.go, 'go', { x: 0.3 }); [0.12, 0.42, 0.8, 1.15].forEach((d, i) => add(rd.go + d, 'squeak', { p: 1.2 + 0.14 * i - 0.2 * (i % 2), x: 0.35 + 0.1 * i })); }
  order.forEach((k, i) => add(ringAt(round1, k), 'gong', { p: [1.5, 1.26, 1][i], v: 0.6, x: 0.8 })); three.forEach((k, i) => add(ringAt(round2, k), 'gong', { p: [1, 1.26, 1.5][i], v: 0.52, x: 0.7 + 0.1 * i }));
  [0.5, 0.75, 1, 1.26, 1.5, 2, 2.52, 3, 4, 5.04].slice(0, TEN).forEach((p, k) => add(ringAt(round3, k), 'gong', { p, v: p < 1 ? 1 : p > 2.5 ? 0.6 : 0.9, x: 0.5 + 0.04 * k }));
  three.forEach((k, i) => { for (const m of [M0, POP0]) { add(m + 0.03 * i, 'hop', { p: 1 + 0.18 * i }); add(m + HOP + 0.01 * i, 'land', { v: 0.6 }); } }); add(M0 + 0.12, 'morph'); add(M0 + 0.4, 'morph');
  Object.entries(pops).forEach(([, q], i) => add(q, 'lane', { p: 1 + 0.12 * i })); add(A1 + 0.55, 'cheer', { p: 1.3 }); add(A1 + 0.75, 'cheer', { p: 1.6 }); add(Z1 + 0.6, 'sad'); add(A2 + 0.65, 'cheer', { p: 0.9 }); add(A2 + 0.9, 'cheer', { p: 0.8 });
  add(A3, 'climax', { n: TEN }); for (let i = 0; i < 6; i++) add(AV + 0.02 + 0.16 * i, 'doom', { p: 1 - 0.05 * i, v: 0.45 + 0.1 * i }); all.sort((a, b) => a.t - b.t);

  // ---------- words ----------
  const meas = document.createElement('canvas').getContext('2d'), hookY = H * ((preset.hook && preset.hook.y) ?? 0.08), say = T.say || [['THE SHORTEST ONE', 'CAME LAST!'], ['SAME CURVE FOR ALL', 'WHO WINS NOW?'], ['ALL THREE', 'AT ONCE?!'], ['OK, NOW', 'TEN OF THEM']];
  const laid = [[Z1 + 0.08, M0 + 0.3, say[0]], [M0 + 0.4, A2 + 0.02, say[1]], [A2 + 0.14, POP0 + 0.1, say[2]], [POP0 + 0.2, A3 - 0.05, say[3]]].map(([a, b, lines]) => { let y = hookY; return { a, b, laid: lines.map((text, i) => { const f = fitFont(meas, text, 'Lilita', 400, [92, 150][i] * K, W * 0.88, 0.02); y += f.size * 0.8; const o = { text, size: f.size, w: f.w, y, color: i ? '#ffd23f' : '#ffffff' }; y += f.size * 0.22 + H * 0.008; return o; }) }; });

  // ---------- drawing: a penguin on its belly, facing right, the slide at y = 0 ----------
  const ell = (g, x, y, rx, ry, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); };
  function star(g, x, y, a, s) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); for (let i = 0; i < 10; i++) { const q = i % 2 ? s * 0.45 : s, b = (i * TAU) / 10; g[i ? 'lineTo' : 'moveTo'](q * Math.cos(b), q * Math.sin(b)); } g.closePath(); g.lineWidth = 7; g.strokeStyle = pal.ink; g.stroke(); g.fillStyle = '#fff04a'; g.fill(); g.restore(); }
  function penguin(g, o) { // o: hat, t, eye, beak 0..1, flap 0..1, kick 0..1, wind, look [x, y]
    const ink = pal.ink, body = pal.body, L = o.look || [0, 0]; g.lineJoin = g.lineCap = 'round';
    for (const s of [0, 1]) { g.save(); g.translate(-80, -26 - s * 12); g.rotate(-0.35 - s * 0.35 + 0.5 * Math.sin(o.t * 24 + s * 2.6) * o.kick); ell(g, -20, 0, 27, 12); g.lineWidth = 11; g.strokeStyle = ink; g.stroke(); g.fillStyle = s ? rgba(shade(pal.beak, -0.15)) : pal.beak; g.fill(); g.restore(); }
    const fl = (x, y, c, a) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(6, -13); g.quadraticCurveTo(-46, -24, -72, 4); g.quadraticCurveTo(-46, 20, 6, 13); g.closePath(); g.lineWidth = 11; g.strokeStyle = ink; g.stroke(); g.fillStyle = c; g.fill(); g.restore(); }, up = o.flap * (0.95 + 0.4 * Math.sin(o.t * 30));
    fl(16, -58, rgba(shade(body, -0.25)), 0.25 + up);
    const parts = [[-10, -42, 86, 42, -0.03], [54, -66, 44, 42, 0]]; for (const p of parts) { ell(g, ...p); g.lineWidth = 13; g.strokeStyle = ink; g.stroke(); } g.fillStyle = body; for (const p of parts) { ell(g, ...p); g.fill(); }
    g.save(); ell(g, ...parts[0]); g.clip(); g.fillStyle = '#ffffff'; ell(g, 6, -14, 92, 28); g.fill(); g.fillStyle = 'rgba(255,255,255,0.16)'; ell(g, -20, -76, 50, 12); g.fill(); g.restore();
    g.save(); ell(g, ...parts[1]); g.clip(); g.fillStyle = '#ffffff'; ell(g, 72, -56, 34, 32); g.fill(); g.fillStyle = 'rgba(255,120,150,0.55)'; ell(g, 60, -38, 12, 7); g.fill(); g.restore();
    // the woolly hat
    const w = o.wind; for (const [c, q] of [[ink, 17], [o.hat, 6]]) { g.strokeStyle = c; g.lineWidth = q; g.beginPath(); g.moveTo(40, -122); g.quadraticCurveTo(26 - 14 * w, -138, 10 - 34 * w, -132 + 5 * Math.sin(o.t * 19)); g.stroke(); }
    ell(g, 8 - 36 * w, -132 + 5 * Math.sin(o.t * 19), 17, 17); g.lineWidth = 11; g.strokeStyle = ink; g.stroke(); g.fillStyle = '#ffffff'; g.fill();
    g.beginPath(); g.moveTo(12, -84); g.quadraticCurveTo(8, -132, 50, -128); g.quadraticCurveTo(88, -124, 92, -88); g.closePath(); g.lineWidth = 12; g.strokeStyle = ink; g.stroke(); g.fillStyle = o.hat; g.fill(); g.save(); g.clip(); g.fillStyle = 'rgba(255,255,255,0.35)'; ell(g, 34, -116, 13, 20, 0.5); g.fill(); g.restore();
    for (const [c, q] of [[ink, 27], ['#ffffff', 16]]) { g.strokeStyle = c; g.lineWidth = q; g.beginPath(); g.moveTo(12, -84); g.quadraticCurveTo(52, -98, 93, -86); g.stroke(); }
    // face
    const e = o.eye, big = e === 'wide' ? 1.22 : 1; for (const [x, y, rx, ry] of [[88, -66, 11, 15], [64, -64, 15, 17]]) { ell(g, x, y, rx * big, ry * big); g.lineWidth = 6; g.strokeStyle = ink; g.stroke(); g.fillStyle = '#ffffff'; g.fill(); if (e === 'x') { g.lineWidth = 5; g.beginPath(); g.moveTo(x - 6, y - 6); g.lineTo(x + 6, y + 6); g.moveTo(x + 6, y - 6); g.lineTo(x - 6, y + 6); g.stroke(); } else { const q = e === 'wide' ? 5.4 : 7.6; ell(g, x + 3 + L[0] * 6, y + L[1] * 7, q, q); g.fillStyle = ink; g.fill(); if (e === 'happy') { ell(g, x, y + 15, rx * 1.5, 14); g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 5.5; g.beginPath(); g.arc(x, y + 7, rx * 0.95, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); } } }
    const op = o.beak * 0.5; g.lineWidth = 7; g.strokeStyle = ink; if (o.beak > 0.1) { ell(g, 92, -40 + op * 10, 8, 12 * o.beak + 2); g.stroke(); g.fillStyle = '#e8384f'; g.fill(); }
    for (const [a, pts, c] of [[op, [[88, -44], [118, -37], [90, -30]], '#e07f0e'], [-op * 0.4, [[88, -54], [126, -42], [89, -38]], pal.beak]]) { g.save(); g.translate(88, -44); g.rotate(a); g.translate(-88, 44); g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.stroke(); g.fillStyle = c; g.fill(); g.restore(); }
    fl(2, -46, body, -0.12 + up);
  }

  const crowd = Array.from({ length: 11 }, (_, i) => { const back = i < 5; return { x: back ? -70 + i * 215 + 40 * hash(i, 61) : -170 + (i - 5) * 205 + 40 * hash(i, 61), y: GY + (back ? 318 : 432) + 16 * hash(i, 62), s: 0.86 + 0.24 * hash(i, 63), c: LANES[(i * 3 + 1) % TEN], ph: hash(i, 64) * TAU }; });
  function fan(g, q, up, tt) { // up: how excited, 0..1
    const ink = pal.ink, hopH = up * 34 * Math.abs(Math.sin(tt * 9 + q.ph)), sway = 0.05 * Math.sin(tt * 3 + q.ph); g.save(); g.translate(q.x, q.y); g.scale(q.s, q.s); ell(g, 0, 4, 62, 13); g.fillStyle = 'rgba(60,70,150,0.25)'; g.fill(); g.translate(0, -hopH); g.rotate(sway);
    for (const x of [-22, 22]) { ell(g, x, -2, 21, 10); g.lineWidth = 10; g.strokeStyle = ink; g.stroke(); g.fillStyle = pal.beak; g.fill(); }
    for (const d of [-1, 1]) { g.save(); g.translate(d * 46, -92); g.rotate(-d * (0.42 + 1.75 * up + 0.35 * up * Math.sin(tt * 24 + q.ph))); ell(g, 0, 32, 15, 40); g.lineWidth = 11; g.stroke(); g.fillStyle = rgba(shade(pal.body, -0.12)); g.fill(); g.restore(); }
    g.beginPath(); g.moveTo(-50, -12); g.bezierCurveTo(-64, -90, -46, -152, 0, -152); g.bezierCurveTo(46, -152, 64, -90, 50, -12); g.quadraticCurveTo(0, 12, -50, -12); g.closePath(); g.lineWidth = 13; g.stroke(); g.fillStyle = pal.body; g.fill(); g.save(); g.clip(); g.fillStyle = 'rgba(255,255,255,0.12)'; ell(g, -20, -84, 15, 50, 0.12); g.fill(); g.restore();
    ell(g, 0, -182, 17, 17); g.lineWidth = 11; g.stroke(); g.fillStyle = '#ffffff'; g.fill(); g.beginPath(); g.moveTo(-43, -118); g.quadraticCurveTo(-42, -172, 0, -172); g.quadraticCurveTo(42, -172, 43, -118); g.closePath(); g.lineWidth = 12; g.stroke(); g.fillStyle = q.c; g.fill(); for (const [c, w] of [[ink, 27], ['#ffffff', 16]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(-42, -118); g.quadraticCurveTo(0, -108, 42, -118); g.stroke(); } g.strokeStyle = ink; g.restore();
  }

  // ---------- one lane: a wall of snow with a coloured slide on top, and its gong ----------
  const LEFT = -470, baseOf = (k) => -78 - Math.max(0, (k - MID) * LANE * KY - 40);
  function lane(g, k, t) {
    const gr = grow(k, t), z0 = zOf(k), z1 = z0 + SW, c = LANES[k], src = shapeOf(k, t), pts = [[-LEAD, TOP * gr]]; for (let i = 0; i <= N; i += 6) pts.push([src[i][0], src[i][1] * gr]); pts.push([X + OUT, 0]);
    const base = baseOf(k), xe = X + OUT, path = (z, dy = 0) => { pts.forEach(([x, h], i) => { const q = pr(x, h, z); g[i ? 'lineTo' : 'moveTo'](q[0], q[1] + dy); }); };
    // the end of the wall, then its front
    g.lineJoin = g.lineCap = 'round'; g.beginPath(); for (const [i, q] of [pr(xe, 0, z0), pr(xe, 0, z1), pr(xe, base, z1), pr(xe, base, z0)].entries()) g[i ? 'lineTo' : 'moveTo'](...q); g.closePath(); g.lineWidth = 10; g.strokeStyle = pal.ink; g.stroke(); g.fillStyle = rgba(shade(pal.shadow, -0.1)); g.fill();
    const front = () => { g.beginPath(); path(z0); g.lineTo(...pr(xe, base, z0)); g.lineTo(...pr(LEFT, base, z0)); g.quadraticCurveTo(...pr(-LEAD - 175, TOP * gr * 0.94, z0), ...pr(-LEAD, TOP * gr, z0)); g.closePath(); };
    front(); g.lineWidth = 10; g.strokeStyle = pal.ink; g.stroke(); const a = pr(0, TOP, z0)[1], b = pr(0, base, z0)[1], lg = g.createLinearGradient(0, a, 0, b); lg.addColorStop(0, '#ffffff'); lg.addColorStop(0.45, '#d8e0ff'); lg.addColorStop(1, pal.shadow); g.fillStyle = lg; g.fill();
    g.save(); front(); g.clip(); g.strokeStyle = 'rgba(110,130,215,0.25)'; g.lineWidth = 7; for (let j = 0; j < 3; j++) { g.beginPath(); for (let x = LEFT; x <= xe; x += 40) { const q = pr(x, (TOP * (0.72 - 0.27 * j) + 14 * Math.sin(x * 0.013 + j * 2 + k)) * gr, z0); g[x > LEFT ? 'lineTo' : 'moveTo'](...q); } g.stroke(); } g.fillStyle = 'rgba(110,130,215,0.22)'; for (let j = 0; j < 16; j++) { const q = pr(-300 + hash(j, k) * 900, hash(j, k + 20) * TOP * gr, z0); ell(g, q[0], q[1], 7 + 9 * hash(j, k + 40), 5 + 5 * hash(j, k + 60)); g.fill(); } g.restore();
    // the slide
    const band = (za, zb, col) => { g.beginPath(); path(za); [...pts].reverse().forEach(([x, h]) => g.lineTo(...pr(x, h, zb))); g.closePath(); g.fillStyle = col; g.fill(); };
    band(z0, z1, c); band(z0 + SW * 0.56, z0 + SW * 0.8, rgba(shade(c, 0.32))); band(z0 + SW * 0.62, z0 + SW * 0.67, 'rgba(255,255,255,0.75)'); band(z0, z0 + SW * 0.2, rgba(shade(c, -0.18)));
    for (const [z, w] of [[z1, 13], [z0, 19]]) for (const [col, q, dy] of [[pal.ink, w + 10, 0], ['#ffffff', w, 0], ['rgba(130,150,230,0.5)', w * 0.3, w * 0.28]]) { g.strokeStyle = col; g.lineWidth = q; g.lineCap = 'butt'; g.beginPath(); path(z, dy); g.stroke(); } g.lineCap = 'round';
  }
  function gong(g, k, t, o) {
    const gr = Math.min(1.12, grow(k, t)), z0 = zOf(k), x = X + NOSE + 10, R = 66, age = o && o.mode === 'hit' ? o.age : -1, sw = age >= 0 ? 0.62 * Math.exp(-2.6 * age) * Math.sin(age * 13) : 0, beam = 178, hc = 86, post = (z) => { for (const [col, w] of [[pal.ink, 25], ['#a8653a', 14]]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(...pr(x, 0, z)); g.lineTo(...pr(x, beam * gr, z)); g.stroke(); } };
    const disc = (dx) => { g.beginPath(); for (let i = 0; i <= 36; i++) { const a = (i * TAU) / 36, dh = (hc + R * Math.sin(a) - beam) * gr, z = z0 + SW / 2 + R * 1.02 * Math.cos(a) * gr; g[i ? 'lineTo' : 'moveTo'](...pr(x + dx - Math.sin(sw) * dh, beam * gr + Math.cos(sw) * dh, z)); } g.closePath(); };
    post(z0 + SW + 4); for (const z of [z0 + SW * 0.28, z0 + SW * 0.72]) { g.strokeStyle = pal.ink; g.lineWidth = 7; g.beginPath(); g.moveTo(...pr(x, beam * gr, z)); g.lineTo(...pr(x + Math.sin(sw) * 40, (beam - 40) * gr, z)); g.stroke(); }
    disc(-13); g.lineWidth = 12; g.strokeStyle = pal.ink; g.stroke(); g.fillStyle = '#b9791a'; g.fill(); disc(0); g.lineWidth = 9; g.stroke(); const m = pr(x, hc * gr, z0 + SW / 2), gg = g.createLinearGradient(m[0] - 20, m[1] - 80, m[0] + 20, m[1] + 80); gg.addColorStop(0, '#fff2a8'); gg.addColorStop(0.45, '#ffc93a'); gg.addColorStop(1, '#e58e12'); g.fillStyle = gg; g.fill();
    post(z0 - 4); for (const [col, w] of [[pal.ink, 27], ['#c47a45', 16]]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(...pr(x, beam * gr, z0 - 14)); g.lineTo(...pr(x, beam * gr, z0 + SW + 14)); g.stroke(); }
    if (age >= 0 && age < 0.55) for (let i = 0; i < 3; i++) { const q = age * 3.4 - i * 0.35; if (q <= 0 || q > 1.5) continue; g.strokeStyle = `rgba(255,244,170,${(0.9 * (1 - q / 1.5)).toFixed(3)})`; g.lineWidth = 13 * (1 - q / 1.6); ell(g, m[0] + 6, m[1], 40 + 90 * q, 84 + 110 * q); g.stroke(); }
  }
  function medal(g, k, o) {
    if (!o || o.mode !== 'hit') return; const s = ease.back(o.age / 0.3) * 1.05, q = pr(X + NOSE + 106, 62, zOf(k) + SW / 2); if (s <= 0) return; g.save(); g.translate(q[0], q[1]); g.scale(s, s); ell(g, 0, 0, 47, 47); g.lineWidth = 13; g.strokeStyle = pal.ink; g.stroke(); g.fillStyle = o.rank === 1 ? '#ffd23f' : '#ffffff'; g.fill(); ell(g, 0, 0, 36, 36); g.lineWidth = 5; g.strokeStyle = LANES[k]; g.stroke(); g.fillStyle = pal.ink; g.font = '400 62px Lilita'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(o.rank), 0, 4); g.restore();
  }

  // ---------- the background: an evening sky, two rows of mountains, firs ----------
  const peaks = (seed, n, x0, dx, lo, hi) => Array.from({ length: n }, (_, i) => ({ x: x0 + i * dx + 0.35 * dx * (hash(i, seed) - 0.5), h: lo + (hi - lo) * hash(i, seed + 1), w: dx * (0.86 + 0.4 * hash(i, seed + 2)) })), far = peaks(3, 9, -900, 330, 330, 560), near = peaks(9, 11, -1300, 370, 210, 400), firs = Array.from({ length: 26 }, (_, i) => ({ x: -1300 + i * 140 + 60 * hash(i, 31), s: 0.75 + 0.6 * hash(i, 32) }));
  const range = (g, list, c1, c2, cap) => { for (const q of list) { const gd = g.createLinearGradient(0, -q.h, 0, 40); gd.addColorStop(0, c1); gd.addColorStop(1, c2); g.beginPath(); g.moveTo(q.x - q.w, 60); g.lineTo(q.x, -q.h); g.lineTo(q.x + q.w, 60); g.closePath(); g.fillStyle = gd; g.fill(); const c = 0.36; g.beginPath(); g.moveTo(q.x, -q.h); g.lineTo(q.x - q.w * c, -q.h + (q.h + 60) * c); [[-0.55, 0.74], [-0.3, 1.02], [-0.05, 0.72], [0.22, 1.05], [0.5, 0.76]].forEach(([a, b]) => g.lineTo(q.x + q.w * c * a, -q.h + (q.h + 60) * c * b)); g.lineTo(q.x + q.w * c, -q.h + (q.h + 60) * c); g.closePath(); g.fillStyle = cap; g.fill(); } };
  function backdrop(g, c, tt) {
    const sky = g.createLinearGradient(0, 0, 0, 1350); sky.addColorStop(0, '#2c2a78'); sky.addColorStop(0.38, '#7b4fc0'); sky.addColorStop(0.68, '#f07fae'); sky.addColorStop(0.92, '#ffd9a0'); g.fillStyle = sky; g.fillRect(0, 0, 1080, 1920);
    const hz = 960 + (GY - 210 - c[1]) * c[2], lay = (p, f) => { const ls = Math.exp(Math.log(c[2]) * p); g.save(); g.translate(540, hz); g.scale(ls, ls); g.translate(-540 - (c[0] - 370) * p, 0); f(); g.restore(); };
    for (let i = 0; i < 40; i++) { const y = hash(i, 71) * 620, a = 0.75 * (1 - y / 660) * (0.6 + 0.4 * Math.sin(tt * 3 + i)); g.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`; ell(g, hash(i, 72) * 1080, y, 2.2 + 2.6 * hash(i, 73), 2.2 + 2.6 * hash(i, 73)); g.fill(); }
    lay(0.08, () => { const s = g.createRadialGradient(700, -190, 20, 700, -190, 430); s.addColorStop(0, 'rgba(255,247,214,0.95)'); s.addColorStop(0.24, 'rgba(255,240,190,0.9)'); s.addColorStop(0.26, 'rgba(255,214,160,0.45)'); s.addColorStop(1, 'rgba(255,190,150,0)'); g.fillStyle = s; g.fillRect(200, -700, 1000, 1000); range(g, far, '#b684dd', '#e79ac8', '#ffe9f1'); });
    lay(0.25, () => range(g, near, '#5d58bd', '#9a7fd6', '#ffffff'));
    lay(0.5, () => { g.fillStyle = '#e9e6ff'; g.beginPath(); g.moveTo(-2600, 80); for (let x = -2600; x <= 4200; x += 60) g.lineTo(x, -34 - 26 * Math.sin(x * 0.006) - 12 * Math.sin(x * 0.017 + 1)); g.lineTo(4200, 80); g.closePath(); g.fill(); for (const q of firs) { g.save(); g.translate(q.x, -28); g.scale(q.s, q.s); for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(0, -150 + i * 34); g.lineTo(-30 - i * 13, -78 + i * 38); g.lineTo(30 + i * 13, -78 + i * 38); g.closePath(); g.fillStyle = ['#3b5aa8', '#345099', '#2d4689'][i]; g.fill(); } g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(0, -152); g.lineTo(-15, -114); g.lineTo(-3, -122); g.lineTo(6, -112); g.lineTo(15, -114); g.closePath(); g.fill(); g.restore(); } });
    const gr = g.createLinearGradient(0, hz, 0, 1920); gr.addColorStop(0, '#fdf4ff'); gr.addColorStop(0.3, '#e4e8ff'); gr.addColorStop(1, '#a5b5ee'); g.fillStyle = gr; g.fillRect(0, hz, 1080, 1920 - hz + 2);
  }
  const mounds = Array.from({ length: 30 }, (_, i) => ({ x: -900 + hash(i, 51) * 2700, y: GY + 170 + hash(i, 52) * 760, r: 50 + 90 * hash(i, 53) })).sort((a, b) => a.y - b.y);

  // ---------- the state ----------
  let t = 0, nx = 0, climax = null; const events = [], curves = { speed: [], tempo: [] };
  const shakes = [[A1, 13], [ringAt(round1, order[1]), 9], [Z1, 9], [A2, 18], [A3, 34]], live = (tt) => { const o = []; for (let k = TEN - 1; k >= 0; k--) { const q = pose(k, tt); if (q) o.push([k, q]); } return o; };
  const rung = (tt) => live(tt).filter(([, q]) => q.mode === 'hit').length;

  return {
    get t() { return t; }, get count() { return rung(t); }, get countAt() { return -9; }, get climax() { return climax; }, events, curves,
    step() {
      t += 1 / fps; while (nx < all.length && all[nx].t <= t + 1e-9) { const e = all[nx++]; events.push(e); if (e.type === 'climax') climax = A3; }
      const run = live(t).filter(([, q]) => q.mode === 'run'), v = run.reduce((a, [, q]) => a + q.v, 0) / Math.max(1, run.length), rd = t < M0 ? round1 : t < POP0 ? round2 : round3, slow = run.length && rd.clk.at(t - rd.go) > Tc - 0.35 ? SL : 1;
      curves.speed.push(+((v / 650) * slow).toFixed(4)); curves.tempo.push(+(t >= A3 ? 0 : run.length ? (slow < 1 ? 0.6 : 1.15) : t < GO1 ? 0.6 : 0.8).toFixed(4));
    },
    checksum() { return live(t).map(([k, q]) => `${k}${q.mode[0]}${q.x.toFixed(4)},${q.h.toFixed(4)}`).join('|') + `|${t.toFixed(5)}`; },
    proof() {
      const u = Math.sqrt(r / G), want = { curve: Math.PI * u, line: Math.sqrt(Math.PI ** 2 + 4) * u }, starts = [...F2, ...F3], ts = starts.map((f) => ride(curve, f).T), a3 = Array.from({ length: TEN }, (_, k) => ringAt(round3, k)), ms = (q) => q.toFixed(3);
      return [
        { name: 'the curve', ok: Math.abs(first[1].T / want.curve - 1) < 0.001, detail: `${ms(first[1].T)} s down, formula pi x sqrt(r / g) = ${ms(want.curve)} s` },
        { name: 'the straight one', ok: Math.abs(first[2].T / want.line - 1) < 0.001, detail: `${ms(first[2].T)} s down, formula sqrt(pi x pi + 4) x sqrt(r / g) = ${ms(want.line)} s, ${((want.line / want.curve - 1) * 100).toFixed(1)}% longer than the curve` },
        { name: 'who wins', ok: first[1].T < first[0].T && first[0].T < first[2].T, detail: `curve ${ms(first[1].T)} s, steep then flat ${ms(first[0].T)} s, straight ${ms(first[2].T)} s` },
        { name: 'the shortest', ok: line.len < curve.len && curve.len < drop.len, detail: `straight ${line.len.toFixed(0)}, curve ${curve.len.toFixed(0)}, steep then flat ${drop.len.toFixed(0)} (the straight one is ${((1 - line.len / curve.len) * 100).toFixed(1)}% shorter than the curve)` },
        { name: 'any start, same time', ok: Math.max(...ts) - Math.min(...ts) < 0.002, detail: `${ts.length} starts between ${(Math.min(...starts) * 100).toFixed(0)} and 100% of the curve: ${ms(Math.min(...ts))} to ${ms(Math.max(...ts))} s` },
        { name: 'ten gongs', ok: Math.max(...a3) - Math.min(...a3) < 1 / fps / 4, detail: `all inside ${((Math.max(...a3) - Math.min(...a3)) * 1000).toFixed(2)} ms` },
      ];
    },
    boxes(tt) { const out = []; for (const w of laid) if (tt > w.a + 0.3 && tt < w.b - 0.12) for (const l of w.laid) out.push({ kind: 'text', text: l.text, x: W / 2 - l.w / 2, y: l.y - l.size * 0.8, w: l.w, h: l.size * 1.1 }); return out; },
    draw(ctx) {
      const c = cam(t), f = Math.round(t * fps), list = live(t); let sh = t > AV ? 10 * smooth(AV, AV + 0.5, t) : 0; for (const [a, s] of shakes) if (t >= a) sh = Math.max(sh, s * Math.exp(-7 * (t - a)));
      ctx.save(); ctx.scale(K, K); ctx.lineJoin = ctx.lineCap = 'round'; backdrop(ctx, c, t);
      ctx.save(); ctx.translate(540 + (hash(f, 1) - 0.5) * 2 * sh, 960 + (hash(f, 2) - 0.5) * 2 * sh); ctx.scale(c[2], c[2]); ctx.translate(-c[0], -c[1]);
      for (const q of mounds) { const m = ctx.createLinearGradient(0, q.y - q.r * 0.4, 0, q.y + q.r * 0.1); m.addColorStop(0, '#ffffff'); m.addColorStop(1, 'rgba(190,203,250,0)'); ctx.fillStyle = m; ctx.beginPath(); ctx.ellipse(q.x, q.y, q.r * 1.7, q.r * 0.42, 0, Math.PI, TAU); ctx.fill(); }
      for (const [k, o] of list) {
        lane(ctx, k, t); const gr = grow(k, t), z = zOf(k) + SW * 0.44, q = pr(o.x, o.h * gr, z), hat = LANES[k], hit = o.mode === 'hit', sad = hit && o.rank === 3, late = t > AV - 0.25;
        // the peg that holds it, the shadow, the spray behind it
        if (o.mode === 'wait' || (o.mode === 'run' && o.s < 260)) { const rd = t < M0 ? round1 : t < POP0 ? round2 : round3, u = t - rd.go, p = u < 0 ? 1 : 1 - clamp(u / 0.1); if (p > 0) { const s = rd.rides[k].s0 + 86, e = pt(o.sh, s), e2 = pt(o.sh, s + 6), a = Math.atan2(e2[1] - e[1], e2[0] - e[0]), b = pr(e[0], e[1] * gr, z - 16); ctx.save(); ctx.translate(...b); ctx.rotate(-a); for (const [col, w] of [[pal.ink, 26], ['#ff4747', 15]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -52 * p * gr); ctx.stroke(); } ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 13; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(0, -18 * p * gr); ctx.lineTo(0, -34 * p * gr); ctx.stroke(); ctx.lineCap = 'round'; ctx.restore(); } }
        if (o.mode === 'run') for (let i = 1; i < 11; i++) { const e = pose(k, t - i * 0.03); if (!e || e.mode !== 'run') break; const b = pr(e.x - 70 * Math.cos(e.rot), (e.h - 70 * Math.sin(e.rot)) * gr + i * 7 * hash(f - i, k), z + (hash(f - i, k + 7) - 0.5) * 70); ctx.fillStyle = `rgba(255,255,255,${(0.95 - i * 0.085).toFixed(3)})`; ell(ctx, b[0], b[1], 7 + i * 1.7, 7 + i * 1.7); ctx.fill(); }
        if (o.mode !== 'hop') { ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(-o.rot); ctx.fillStyle = 'rgba(27,26,51,0.25)'; ell(ctx, 0, 2, 104 * CS, 15); ctx.fill(); ctx.restore(); }
        const sq = hit ? 1 - 0.34 * Math.exp(-9 * o.age) * Math.cos(o.age * 16) : 1, wig = o.mode === 'wait' ? 0.045 * Math.sin(t * 21 + k * 1.7) : 0, cheer = hit && o.rank === 1 && t < M0 && o.age > 0.5, jump = (cheer ? 34 * Math.abs(Math.sin((o.age - 0.5) * 9)) : 0) + (late && hit ? 16 * Math.abs(Math.sin(t * 15 + k)) : 0);
        const eye = o.mode === 'hop' ? 'wide' : hit ? (o.age < 0.55 ? 'x' : cheer ? 'happy' : sad ? 'ok' : 'wide') : o.mode === 'run' ? 'wide' : 'ok', look = late ? [-1, -1] : hit && t > A2 && t < POP0 ? [-0.3, Math.sin(t * 9 + k * 2)] : o.mode === 'wait' ? [0.7, 0.8] : [0.4, 0.2];
        ctx.save(); ctx.translate(q[0], q[1] - jump); ctx.scale(CS * gr, CS * gr); ctx.rotate(-o.rot + wig); ctx.scale(sq, 2 - sq); penguin(ctx, { hat, t: t + k * 0.37, eye, look, beak: o.mode === 'run' || o.mode === 'hop' ? 0.9 : hit ? (cheer || late ? 0.8 : o.age < 0.5 ? 0.5 : 0) : 0.1, flap: o.mode === 'hop' || cheer || late ? 1 : o.mode === 'run' ? 0.75 : o.mode === 'wait' ? 0.12 : 0, kick: o.mode === 'wait' ? 1 : o.mode === 'run' ? 0.5 : o.mode === 'hop' ? 1 : 0.1, wind: o.mode === 'run' ? clamp(o.v / 420) : 0.1 }); ctx.restore();
        if (hit && o.age < 0.85) for (let i = 0; i < 3; i++) { const an = t * 6 + (i * TAU) / 3, h = pr(o.x + 62 * CS, 150 * CS, z); star(ctx, h[0] + 66 * Math.cos(an), h[1] - 6 + 20 * Math.sin(an), an, 22 * clamp((0.85 - o.age) * 5)); }
        gong(ctx, k, t, o);
      }
      for (const [k, o] of list) medal(ctx, k, o);
      // the crowd steps back when more slides grow out of the snow
      const away = 560 * smooth(POP0 - 0.1, POP0 + 0.7, t), moved = smooth(POP0 - 0.1, POP0 + 0.1, t) * (1 - smooth(POP0 + 0.6, POP0 + 0.9, t)); let ex = 0.6 * moved; for (const [a, d] of [[A1, 1.3], [A2, 1.2], [A3, 9]]) if (t >= a) ex = Math.max(ex, 1 - smooth(a + d - 0.4, a + d, t));
      ctx.lineJoin = ctx.lineCap = 'round'; for (const q of crowd) fan(ctx, { ...q, y: q.y + away, x: q.x + away * -0.12 }, ex, t);
      ctx.restore();
      // snow in the air
      for (let i = 0; i < 64; i++) { const v = 90 + 130 * hash(i, 82), y = (hash(i, 81) * 1980 + t * v) % 1980, x = hash(i, 83) * 1140 - 30 + 26 * Math.sin(t * 1.6 + i), s = 2.6 + 5 * hash(i, 84); ctx.fillStyle = `rgba(255,255,255,${(0.45 + 0.5 * hash(i, 85)).toFixed(2)})`; ell(ctx, x, y - 30, s, s); ctx.fill(); }
      // ten gongs at once wake the mountain
      if (t > AV) {
        const u = clamp((t - AV) / 1.15), d = lerp(-420, 2550, u * u * 0.75 + u * 0.25), ux = 0.42, uy = 0.9075, put = (q, w) => [540 + ux * (q - 960) + uy * w, 960 + uy * (q - 960) - ux * w]; ctx.fillStyle = '#ffffff'; ctx.beginPath(); [[-2600, -1700], [-2600, 1700], [d, 1700], [d, -1700]].forEach(([q, w], i) => ctx[i ? 'lineTo' : 'moveTo'](...put(q, w))); ctx.closePath(); ctx.fill();
        for (const [n, off, col, s] of [[17, 90, pal.ink, 13], [17, 90, '#b4c2f4', 0], [17, 20, '#dfe6ff', 0], [17, -70, '#ffffff', 0]]) for (let i = 0; i < n; i++) { const w = -1300 + (2600 * (i + 0.5)) / n, q = put(d + off + 60 * Math.sin(i * 2.1 + t * 7), w), R = 130 + 60 * hash(i, 91) + 14 * Math.sin(t * 9 + i) + s; ctx.fillStyle = col; ell(ctx, q[0], q[1], R, R); ctx.fill(); }
      }
      ctx.restore();
      for (const w of laid) { if (t < w.a || t > w.b) continue; const s = ease.back((t - w.a) / 0.26), a = clamp((t - w.a) / 0.08) * clamp((w.b - t) / 0.1), my = (w.laid[0].y + w.laid[w.laid.length - 1].y) / 2; ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, my); ctx.scale(s, s); ctx.translate(-W / 2, -my); w.laid.forEach((l, i) => extruded(ctx, l.text, W / 2, l.y, { size: l.size, color: l.color, depth: i ? 0.075 : 0.045, depthColor: rgba(shade(l.color, -0.62)), outline: 0.1, outlineColor: '#000000', spacing: 0.02 })); ctx.restore(); }
    },
  };
}
