// year-in-balls: one ball for every hour of a year. The calendar runs on them: when ball n lies in the pile, hour n is over.
// The pile turns out to be a picture that is drawn right here (picture() below): the number of the next year, fireworks, a small town at night.
// The fall, the glass box and the colours come from picture-pour. Again nothing looks at the balls or steers them: MACHINE is a timetable.
//   January to September   both pipes and the wheels fill the box evenly: sky, town and sparks, but no number yet
//   October to December    the pipes fill the rest from the left, so the digits come one after the other
//   the last day           24 balls fall one by one into the last gap, the bar on top of the last digit; the last 12 are the 12 strokes of the clock
// `check` compares the calendar with the real one (Date), hour by hour, and runs the whole fall twice.
import { RNG } from '../core/rng.js';
import { rgba, clamp, lerp, ease, canvas, shade, mix, extruded, roundRect } from '../core/gfx.js';
import { TAU, smooth, part, along, total, lin, BOX, WALL, BRASS, pic, blob, hz, line, work, painter, paintWall, machine as wheelsOf } from './picture-pour.js';

// ---------- the calendar ----------
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], NAMES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'], LAST = 24;
export const dateOf = (n) => { let m = 0, h = Math.max(1, n) - 1; while (h >= DAYS[m] * 24) h -= DAYS[m++] * 24; return { m, day: Math.floor(h / 24) + 1, hour: h % 24 }; }; // the day hour n belongs to (n = 1: the first hour of the year)

// ---------- the machine ----------
export const MACHINE = {
  x: 82, y: 412, nozzle: 50, mouth: 68, jet: 690, fan: 0.06, step: 47, lanes: [0, 0.5, -0.5, 1, -1],
  pour: [[0, 45], [0.45, 90], [0.95, 480], [14.6, 480], [15.1, 330], [19.3, 330], [19.6, 300], [21.45, 300]], // balls per second (both pipes together, scaled to fit the year)
  share: [[14.6, 0.5], [15.1, 0.6192], [19.3, 0.6192], [19.6, 0.1192]], // the left pipe's part of them
  fold: 14.6, // October: the wheels fold up
  level: [ // January to September: until when, seconds there and back, how much of its time a pipe points at each distance (steps of 47 px, the first one lies behind it by the glass)
    { until: 2.6, sweep: 1.64, time: [0.02, 0.02, 0.05, 0.5, 0.82, 0.76, 1.49, 1.37, 1.54, 2.15, 2.29] },
    { until: 4.6, sweep: 1.64, time: [0.02, 0.02, 0.02, 0.17, 1.49, 1.48, 1.54, 1.15, 0.55, 1.06, 3.5] },
    { until: 6.6, sweep: 1.64, time: [0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.03, 1.16, 4.59, 5.15] },
    { until: 8.6, sweep: 1.64, time: [0.09, 0.81, 0.6, 0.13, 0.07, 0.06, 2.52, 5.88, 0.82, 0.02, 0.02] },
    { until: 10.6, sweep: 1.64, time: [0.01, 0.01, 0.01, 0.01, 0.02, 0.94, 4.42, 4.19, 1.35, 0.02, 0.01] },
    { until: 12.6, sweep: 1.64, time: [0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.03, 0.76, 2.69, 4.46, 3] },
    { until: 14.6, sweep: 1.64, time: [0.01, 0.01, 0.01, 0.01, 0.01, 0.22, 0.03, 0.05, 10.21, 0.41, 0.01] }],
  // October to December: [second, distance from the pipe, height] for the left and the right pipe. The left one moves on from the wall, the right one helps and then closes everything but the last gap
  left: [[14.74, -12, 595], [15.63, -12, 595], [15.89, 23, 595], [16.65, 23, 595], [16.86, 68, 595], [17.45, 68, 595], [17.64, 118, 595], [18.27, 118, 595], [18.45, 168, 595], [18.91, 168, 595], [19.06, 218, 595], [19.52, 218, 595], [19.73, 268, 595], [20.59, 268, 595], [20.78, 318, 595], [21.09, 318, 595], [21.16, 368, 595], [21.27, 368, 595], [21.3, 418, 595], [21.43, 418, 595]],
  right: [[14.7, 10, 915], [15.6, 420, 894], [16.5, 10, 873], [17.4, 420, 852], [18.3, 10, 831], [19.2, 420, 810], [19.32, 438, 595], [19.49, 438, 595], [19.53, 388, 595], [19.62, 388, 595], [19.65, 338, 595], [19.73, 338, 595], [19.76, 288, 595], [19.82, 288, 595], [19.84, 243, 595], [19.91, 243, 595], [19.95, 203, 595], [20.12, 203, 595], [20.19, 173, 595], [20.45, 173, 595], [20.56, 93, 595], [20.99, 93, 595], [21.11, -10, 595], [21.4, -10, 595]],
  wheel: { x: 314.5, r: 92, blade: 8, from: 925, to: 480, turn: [[0, 9], [8, 9], [9.5, 4]], glide: [38.7, 3.46], at: 0.3 },
  solo: { at: 931, x: [0, -12, 12, 0, -24, 24, -12, 12, -36, 36, -24, 24, -12, 12, 0, -48, 48, -36, 36, -24, 24, -12, 12, 0], y: [640, 606], push: 0.42, stroke: 0.3, quick: 0.1, air: [0.38, 0.38, 0.366, 0.368, 0.382, 0.348, 0.365, 0.354, 0.394, 0.327, 0.376, 0.344, 0.359, 0.35, 0.352, 0.426, 0.301, 0.39, 0.311, 0.369, 0.328, 0.354, 0.332, 0.342] }, // the last day: where each ball should come down, one every tenth of a second, then one on every stroke
};
export function machine(P, reveal, N) {
  const M = { ...MACHINE, ...P.machine }, S = M.solo, g = P.gravity ?? 1500, over = M.pour[M.pour.length - 1][0], all = total(M.pour, over), flood = N - LAST;
  const { wheel } = wheelsOf({ gravity: g, machine: { start: 0, calm: reveal - M.fold, parts: [{ until: 1, sweep: 1, time: [1] }], wheel: M.wheel } }, reveal);
  // when every ball leaves, and out of which pipe
  const at = new Float64Array(N), side = new Int8Array(N), lane = new Float32Array(N), push = new Float32Array(N).fill(1), k = [0, 0]; let acc = 0;
  for (let i = 0, lo = 0; i < flood; i++) { const want = ((i + 0.5) / flood) * all; let a = lo, b = over; for (let j = 0; j < 36; j++) { const c = (a + b) / 2; if (total(M.pour, c) < want) a = c; else b = c; } at[i] = lo = a; acc += along(M.share, a); const s = acc >= 0.5 ? 1 : 0; acc -= s; side[i] = s ? 1 : -1; lane[i] = M.lanes[k[s]++ % M.lanes.length]; }
  const touch = Array.from({ length: LAST }, (_, i) => reveal - (i >= 12 ? (23 - i) * S.stroke : 11 * S.stroke + (12 - i) * S.quick)); // when the last 24 should come down
  touch.forEach((t, i) => { const j = flood + i; at[j] = t - S.air[i]; side[j] = -1; push[j] = S.push; });
  // the angle (below level) at which a jet comes down x away from the pipe, D below it
  const to = (x, D, v) => { const m = Math.max(1, Math.abs(x)), q = (g * m * m) / (2 * v * v), an = Math.atan2(-m + Math.sqrt(Math.max(0, m * m - 4 * q * (q - D))), 2 * q); return x < 0 ? Math.PI - an : an; };
  const tables = M.level.map((p) => { const sum = p.time.reduce((a, b) => a + b, 0); let c = 0; return { ...p, sum: [0, ...p.time.map((v) => (c += v / sum))] }; });
  const place = (p, s, t) => { const w = 1 - Math.abs(((((t / p.sweep + (s > 0 ? 0 : 0.5)) % 1) + 1) % 1) * 2 - 1); let i = 1; while (i < p.sum.length - 1 && p.sum[i] < w) i++; const a = p.sum[i - 1], b = p.sum[i]; return M.step * (i - 2 + (b > a ? (w - a) / (b - a) : 0)); };
  const lap = (s, t) => { let i = 0; while (i < tables.length - 1 && t > tables[i].until) i++; const x = place(tables[i], s, t); return i && t < tables[i - 1].until + 0.4 ? lerp(place(tables[i - 1], s, t), x, smooth((t - tables[i - 1].until) / 0.4)) : x; };
  const high = (t) => BOX.F - (BOX.F - BOX.T) * (total(M.pour, Math.max(0, t)) / all) * (flood / N); // the pile, as long as it is level
  const spot = (s, t) => { const A = s > 0 ? M.left : M.right; let i = 1; while (i < A.length - 1 && A[i][0] < t) i++; const [a, b] = [A[i - 1], A[i]], q = smooth(part(t, a[0], b[0])); return [lerp(a[1], b[1], q), lerp(a[2], b[2], q)]; };
  const pipe = (s, t) => {
    let an; if (t < M.fold) an = to(lap(s, t), Math.max(150, high(t) - M.y - 20), M.jet);
    else { const [x, y] = spot(s, t), q = to(x, Math.max(130, y - M.y - 20), M.jet), k = part(t, M.fold, M.fold + 0.4); an = k < 1 ? lerp(to(lap(s, t), Math.max(150, high(t) - M.y - 20), M.jet), q, smooth(k)) : q; }
    if (s > 0 || t < over) return an; let i = 0; while (i < LAST - 1 && at[flood + i] < t) i++; // the last day: the pipe turns from one place to the next
    const dot = (i) => to(1080 - M.x - S.at - S.x[i], lerp(S.y[0], S.y[1], i / (LAST - 1)) - M.y - 20, M.jet * S.push); return i ? lerp(dot(i - 1), dot(i), smooth(part(t, at[flood + i - 1] + 0.02, at[flood + i] - 0.02))) : lerp(an, dot(0), smooth(part(t, over + 0.03, at[flood] - 0.02)));
  };
  return { M, g, ts: M.fold, tLast: at[N - 1], pipe, wheel, to, high, touch, plan: { at, side, lane, push, last: LAST } };
}
// ---------- the picture ----------
// Drawn here with a few strokes, no photo and no font: the digits sit two rows below the top of the pile, where the balls of October to December end up.
const SKY = 540, TOP = 610, INK = '#070a2e', GOLD = '#ffc531', PINK = '#ff4b9b', GREEN = '#3fe37d', CYAN = '#38d8ff', VIOLET = '#b072ff', BAR = [800, 1000, TOP + 64];
const BURSTS = [[712, 1165, 258, GOLD, 20], [258, 1092, 214, PINK, 18], [468, 1412, 200, CYAN, 18], [850, 1492, 168, GREEN, 16], [140, 1400, 140, VIOLET, 13], [655, 1602, 92, PINK, 11], [482, 985, 100, GREEN, 11], [940, 992, 112, CYAN, 12]]; // x, y, radius, colour, rays
function number(x, w, style) { // the next year as thick strokes, 62 wide when w is 62
  const a = TOP + 31, b = TOP + 269, two = (X) => { x.beginPath(); x.arc(X + 64, a + 64, 64, Math.PI * 1.02, TAU * 1.07); x.lineTo(X + 6, b); x.lineTo(X + 129 + w / 2, b); x.stroke(); };
  x.save(); x.beginPath(); x.rect(0, 0, 1080, b + w / 2); x.clip(); x.strokeStyle = style; x.lineWidth = w; x.lineJoin = 'round'; x.lineCap = 'butt';
  two(116); two(596); roundRect(x, 356, a, 128, b - a, 64); x.stroke(); x.beginPath(); x.moveTo(836 - w / 2, a); x.lineTo(964, a); x.lineTo(880, b + 44); x.stroke(); x.restore();
}
function picture() {
  return pic(BOX.R - BOX.L, BOX.F - SKY, (x) => {
    const r = RNG(31), dot = (X, Y, q, c, a = 1) => { x.fillStyle = rgba(c, a); x.beginPath(); x.arc(X, Y, q, 0, TAU); x.fill(); }; x.translate(-BOX.L, -SKY);
    x.fillStyle = lin(x, 0, SKY, 0, BOX.F, [0, '#141c86'], [0.32, '#1d259c'], [0.66, '#3a2aa4'], [0.8, '#6f37b6'], [0.9, '#cf57a6'], [1, '#f08a8a']); x.fillRect(0, SKY, 1080, BOX.F - SKY);
    for (let i = 0; i < 170; i++) dot(r.range(50, 1030), r.range(SKY, 1700), r.range(4, 7), r.pick(['#93a5ff', '#ccd4ff', '#7481ff']), 0.75);
    for (const [X, Y, R, c] of BURSTS) { const q = R * 1.2, g = x.createRadialGradient(X, Y, 0, X, Y, q); g.addColorStop(0, rgba(c, 0.55)); g.addColorStop(0.55, rgba(c, 0.2)); g.addColorStop(1, rgba(c, 0)); x.fillStyle = g; x.fillRect(X - q, Y - q, q * 2, q * 2); }
    x.lineCap = 'round'; for (const [X, Y, R, c, n] of BURSTS) for (let i = 0; i < n * 2; i++) { // long and short streaks, bent a little by gravity
      const an = ((i + r.range(-0.18, 0.18)) * Math.PI) / n, L = R * (i % 2 ? r.range(0.5, 0.64) : r.range(0.9, 1)), at = (u) => [X + Math.cos(an) * L * u, Y + Math.sin(an) * L * u + 0.13 * R * u * u];
      for (let k = 0; k < 9; k++) { const u = 0.16 + (0.84 * k) / 9, v = 0.16 + (0.84 * (k + 1)) / 9; x.strokeStyle = rgba(mix('#ffffff', c, clamp(0.35 + u))); x.lineWidth = (i % 2 ? 8 : 11) * (0.75 + 0.45 * u); x.beginPath(); x.moveTo(...at(u)); x.lineTo(...at(v)); x.stroke(); } dot(...at(1), i % 2 ? 6 : 9.5, shade(c, 0.45));
    }
    for (const [h0, h1, c, lit] of [[130, 240, '#2f2890', 0.3], [74, 178, '#0d1148', 0.54]]) for (let X = 40; X < 1040; ) { // two rows of houses that stand nowhere
      const w = r.range(62, 118), h = r.range(h0, h1), Y = BOX.F - h, roof = r.int(0, 4); x.fillStyle = c; x.fillRect(X, Y, w, h + 2); x.beginPath(); if (roof === 1) { x.moveTo(X, Y + 1); x.lineTo(X + w / 2, Y - w * 0.5); x.lineTo(X + w, Y + 1); } else if (roof === 2) x.arc(X + w / 2, Y + 1, w * 0.42, Math.PI, 0); else if (roof === 3) x.rect(X + w / 2 - 7, Y - 50, 14, 52); x.fill();
      for (let v = Y + 16; v < BOX.F - 52; v += 27) for (let u = X + 13; u < X + w - 16; u += 25) if (r() < lit) { x.fillStyle = r.pick(['#ffd23f', '#ffd23f', '#ffd23f', '#ffe9a8', '#ffb347', '#7fe6ff']); x.fillRect(u, v, 14, 16); } X += w + r.range(-4, 16);
    }
    for (let v = BOX.F - 5; v > BOX.F - 34; v -= 11) for (let u = BOX.L + 6; u < BOX.R; u += 12) if (r() < 0.8) dot(u, v, 7, r.pick([GOLD, PINK, CYAN, GREEN, '#fff1c4', VIOLET])); // lights in the street: the first balls that land
    number(x, 92, INK); const gold = lin(x, 0, TOP - 20, 0, TOP + 300, [0, '#fff3a6'], [0.45, '#ffca2e'], [1, '#ff9a1a']); number(x, 64, gold); x.fillStyle = gold; x.fillRect(850, TOP - 28, 120, 40); // the last gap is filled up to the very top
  }).c;
}
let PIC = null;

// ---------- the film ----------
export function create({ preset, W, fps }) {
  const P = { across: 80, ...preset.sim }, N = P.balls ?? 8760, K = W / 1080, U = P.music || {}, beat = 60 / (U.bpm ?? 100), reveal = (U.reveal ?? 45) * beat, end = (U.beats ?? 52) * beat, stop = Math.round((reveal + 0.9) * fps), opens = Math.round((end - 1.8) * fps) / fps;
  const w = work(P, preset.seed ?? 1, fps, { year: 1, reveal, end, stop, opens, make: () => machine(P, reveal, N) }), { m, r } = w, M = m.M, F = N - LAST, over = M.pour[M.pour.length - 1][0], touch = Array.from({ length: LAST }, (_, i) => w.TOUCH[F + i] || 1e9);
  // how many hours are over at each frame: a ball counts when it lies in the pile, the single ones of the last day when they touch it
  const landed = (() => { const n = new Int32Array(Math.round(end * fps) + 2); for (let i = 0; i < F; i++) if (w.LAND[i] < n.length) n[w.LAND[i]]++; for (const t of touch) if (t < end) n[Math.ceil(t * fps - 1e-6)]++; let s = 0; return n.map((v) => (s += v)); })(), full = landed.indexOf(F);
  const gone = (now) => landed[clamp(Math.round(now * fps), 0, landed.length - 1)], turned = DAYS.map((_, i) => landed.findIndex((n) => dateOf(n).m === i) / fps);
  const hood = (t) => -1200 * Math.pow(t < reveal + 1 ? part(t, reveal + 0.02, reveal + 0.5) : 1 - part(t, end - 1.25, end - 0.12), 2), clock = (t) => (t > reveal + 1 ? t - end : t);
  const lid = (t) => 800 * (t < reveal + 1 ? 1 - Math.pow(part(t, reveal + 0.15, reveal + 0.6), 1.6) : Math.pow(part(t, opens - 0.38, opens + 0.12), 1.8)), lit = (t) => smooth(part(t, reveal, reveal + 0.35)) * (1 - smooth(part(t, end - 1.7, end - 0.6)));
  // the camera: at home, close to the last gap on the last day, far back when the year is over. X and Y: where the top of the clock (540, 312) stands on the screen
  const home = { s: 1, X: 540, Y: 312 }, near = { s: 1.5, X: 150, Y: 332 }, far = (t) => ({ s: 0.72 + 0.012 * part(t, reveal + 0.9, opens), X: 540, Y: 388 }), blend = (a, b, k) => ({ s: Math.exp(lerp(Math.log(a.s), Math.log(b.s), k)), X: lerp(a.X, b.X, k), Y: lerp(a.Y, b.Y, k) });
  const camera = (t) => (t < reveal ? blend(home, near, smooth(part(t, over + 0.05, over + 1.5))) : t < end - 1.5 ? blend(near, far(t), 1 - Math.pow(1 - part(t, reveal, reveal + 0.95), 3)) : blend(far(t), home, smooth(part(t, end - 1.5, end - 0.06))));

  // the fireworks: each burst of the picture lights up, one after the other from the last ball outwards, and throws real sparks out of the frame
  const SHOW = BURSTS.map((b, i) => ({ b, t: reveal + 0.05 + Math.hypot(b[0] - 905, b[1] - 620) / 1500 })).concat([[4, 1.15], [0, 1.3], [1, 1.5], [7, 1.62], [2, 1.75]].map(([i, t]) => ({ b: BURSTS[i], t: reveal + t })), { b: [905, 612, 170, GOLD], t: reveal }).sort((a, b) => a.t - b.t), SPARKS = [];
  { const q = RNG(2027); for (const { b: [X, Y, R, c], t } of SHOW) for (let i = 0, n = Math.round(34 + R * 0.26); i < n; i++) { const an = ((i + q.range(-0.4, 0.4)) / n) * TAU, v = q.range(0.45, 1) * (820 + R * 3.6); SPARKS.push({ t, X: X + Math.cos(an) * R * 0.2, Y: Y + Math.sin(an) * R * 0.2, vx: Math.cos(an) * v, vy: Math.sin(an) * v - 120, life: q.range(0.8, 1.5), w: q.range(4, 7.5), c: i % 4 ? c : '#fff6d8', p: q.range(0, TAU) }); } }

  // the score: the tune, the pour, the twelve strokes (the last twelve balls), the fireworks
  const score = [], put = (t, type, o = {}) => { if (t >= 0 && t < end) score.push({ t: Math.round(t * 1e5) / 1e5, type, ...o }); };
  for (const [type, text, v] of [['tune', U.tune, 1], ['chord', U.chords, 0.6], ['low', U.bass, 0.8]]) for (const n of line(text)) n.notes.forEach((q, i) => put(n.at * beat + i * (type === 'chord' ? 0.028 : 0), type, { f: hz(q), v: v * ((n.at - 1) % 4 === 0 || type !== 'tune' ? 1 : 0.86), x: type === 'tune' ? 0.56 : 0.36 + 0.06 * i }));
  const ticks = (hits) => { for (const [t, v, x] of hits) put(t, 'tick', { v: +clamp(Math.pow(v / 1100, 0.7), 0.05, 1).toFixed(3), x: +(x / 1080).toFixed(3) }); }; ticks(w.hits.filter((q) => q[0] < stop / fps));
  touch.forEach((t, i) => put(t, i < 12 ? 'drop' : 'stroke', { f: hz(U.stroke || 'C6'), v: i < 12 ? 0.5 : +lerp(0.5, 1, (i - 12) / 11).toFixed(3), x: 0.66 }));
  { const q = RNG(12); for (const { b: [X, , R], t } of SHOW) { put(t, 'boom', { v: +clamp(R / 230).toFixed(3), x: +(X / 1080).toFixed(3) }); for (let i = 0; i < 16; i++) put(t + q.range(0.12, 0.85), 'crackle', { v: +q.range(0.15, 0.7).toFixed(3), x: +q.range(0.1, 0.9).toFixed(3) }); } }
  put(reveal, 'climax', { x: 0.5 }); put(reveal + 0.6, 'shut', { x: 0.5 }); put(opens, 'open', { x: 0.5 }); score.sort((a, b) => a.t - b.t);
  const events = [], curves = { leave: [], zoom: [], drain: [] }; let t = 0, f = 0, n = 0, climax = null, drain = false;

  // ---------- how it looks ----------
  const wall = (x, a, b) => { paintWall(x, a, b); x.globalCompositeOperation = 'hue'; x.fillStyle = '#5b2a9c'; x.fillRect(0, 0, a, b); x.globalCompositeOperation = 'source-over'; };
  const ring = (x, X, Y, q, a, c, wd, rim = 0.75) => { x.beginPath(); x.arc(X, Y, q, 0, TAU); x.strokeStyle = rgba(rim < 0.75 ? '#c07a12' : INK, rim * a); x.lineWidth = wd * 2.1; x.stroke(); x.strokeStyle = rgba(c, a); x.lineWidth = wd; x.stroke(); };
  const mark = (x, fr, now, pos, stamp) => { // the last day: every ball wears a ring while it falls, and its landing is seen
    for (let i = 0; i < LAST; i++) { const t0 = m.plan.at[F + i], t1 = touch[i], k = (fr * N + F + i) * 2; if (now < t0 || now > t1 + 0.6 || pos[k] === 65535) continue; const X = pos[k] / 16 - 500, Y = pos[k + 1] / 16 - 500, a = part(now, t0, t0 + 0.05) * (1 - part(now, t1 + 0.02, t1 + 0.22)), u = part(now, t1, t1 + (i < 12 ? 0.25 : 0.55));
      if (a > 0) { ring(x, X, Y, r + 5, a, '#ffd23f', 3); stamp(x, art().bead, F + i, X, Y); } if (u > 0 && u < 1) ring(x, X, Y + r * 0.5, lerp(r + 4, i < 12 ? 26 : i < 23 ? 48 : 90, ease.out(u)), (1 - u) * 0.95, '#ffe27a', lerp(5, 1.5, u), 0.5); }
  };
  const { art, balls, wheels, rail, frame, lay, finished, LY } = painter({ w, P, fps, end, gone: reveal, lid, image: PIC || (PIC = picture()), top: 481, from: SKY, res: 1.5, reach: 420, paint: { wall }, mark });

  // the clock on the rail: one hour per ball. In the flood its hands are only a blur, on the last day you can read every hour
  let FACE = null; const face = () => FACE || (FACE = pic(200, 200, (x) => {
    x.shadowColor = 'rgba(0,0,0,0.55)'; x.shadowBlur = 14; x.shadowOffsetY = 7; x.fillStyle = '#3b240b'; x.beginPath(); x.arc(100, 100, 82, 0, TAU); x.fill(); x.shadowColor = 'transparent'; x.fillStyle = lin(x, 40, 20, 160, 180, ...BRASS); x.beginPath(); x.arc(100, 100, 80.5, 0, TAU); x.fill(); x.fillStyle = '#6b4416'; x.beginPath(); x.arc(100, 100, 69, 0, TAU); x.fill();
    const g = x.createRadialGradient(88, 80, 6, 100, 100, 68); g.addColorStop(0, '#fffdf5'); g.addColorStop(1, '#eadfc6'); x.fillStyle = g; x.beginPath(); x.arc(100, 100, 66.5, 0, TAU); x.fill();
    for (let i = 0; i < 12; i++) { const big = i % 3 === 0; x.save(); x.translate(100, 100); x.rotate((i * TAU) / 12); x.fillStyle = i ? INK : '#d5203d'; roundRect(x, big ? -4 : -2, -61, big ? 8 : 4, big ? 17 : 10, 2); x.fill(); x.restore(); }
  }, 2));
  const hours = (now) => { if (now >= touch[LAST - 1]) return N; let i = 0; while (i < LAST && touch[i] <= now) i++; return i ? F + i + Math.pow(part(now, touch[i - 1], touch[i]), 2) : now < full / fps ? gone(now) : F; };
  function dial(x, now) {
    const h = hours(now), b = now < reveal && now > 0 ? clamp((h - hours(now - 1 / fps) - 0.45) / 0.6) : 0, q = now - reveal, pop = q > 0 ? 1 + 0.24 * Math.exp(-q * 5) * Math.cos(q * 15) : 1;
    x.save(); x.translate(540, 392); x.scale(pop, pop); if (q > 0 && q < 1.4) { x.save(); x.globalCompositeOperation = 'lighter'; x.globalAlpha = 1 - q / 1.4; x.drawImage(art().glow.c, -230, -230, 460, 460); x.restore(); } lay(x, face(), -100, -100);
    const hand = (an, len, wd, a) => { x.save(); x.rotate(an); x.globalAlpha = a; x.fillStyle = INK; roundRect(x, -wd / 2, -len, wd, len + 13, wd / 2); x.fill(); x.restore(); };
    if (b > 0) for (let i = 0; i < 18; i++) hand((h * 0.31 + i / 18) * TAU, i % 3 ? 53 : 38, i % 3 ? 5 : 8, 0.1 * b); if (b < 1) { hand((h / 12) * TAU, 37, 9, 1 - b); hand((h % 1) * TAU, 54, 5.5, 1 - b); }
    x.globalAlpha = 1; x.fillStyle = '#d5203d'; x.beginPath(); x.arc(0, 0, 7, 0, TAU); x.fill(); x.restore();
  }
  function shine(x) { x.save(); x.beginPath(); x.rect(BOX.L, 571, BOX.R - BOX.L, BOX.F - 571); x.clip(); for (const [X, a, k] of [[610, 150, 0.045], [800, 46, 0.04]]) { x.fillStyle = `rgba(255,255,255,${k})`; x.beginPath(); x.moveTo(X, 560); x.lineTo(X + a, 560); x.lineTo(X + a - 560, 1850); x.lineTo(X - 560, 1850); x.closePath(); x.fill(); } x.restore(); }
  // what lights up: every burst through a round window onto the same balls, only brighter, and the digits
  let LAMP = null; const lamps = () => LAMP || (LAMP = { burst: BURSTS.map(([X, Y, R]) => { const q = R * 1.25; return pic(q * 2, q * 2, (x) => { x.drawImage(finished(0), q - X, LY + q - Y, 1080, 1300); x.globalCompositeOperation = 'destination-in'; const g = x.createRadialGradient(q, q, 0, q, q, q); g.addColorStop(0, '#fff'); g.addColorStop(0.7, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, q * 2, q * 2); }); }), digits: pic(1080, 420, (x) => { x.translate(0, 60 - TOP); x.filter = 'blur(20px)'; number(x, 74, '#ffb52e'); }) });
  function glow(x, now, on) {
    const A = lamps(); x.save(); x.beginPath(); x.rect(BOX.L, 571, BOX.R - BOX.L, BOX.F - 571); x.clip(); x.globalCompositeOperation = 'lighter';
    x.globalAlpha = 0.16 * on; x.drawImage(finished(0), 0, LY, 1080, 1300); for (const { b, t } of SHOW) { const q = now - t, g = A.burst[BURSTS.indexOf(b)]; if (q < 0 || !g) continue; const a = on * clamp(q / 0.06) * (0.72 * Math.exp(-q * 2.2) + 0.1); if (a < 0.01) continue; x.globalAlpha = Math.min(1, a); lay(x, g, b[0] - g.w / 2, b[1] - g.h / 2); }
    x.globalAlpha = on * (0.42 + 0.14 * Math.sin((now - reveal) * 7)); lay(x, A.digits, 0, TOP - 60); x.restore();
  }
  function sparks(x, now) {
    x.save(); x.globalCompositeOperation = 'lighter'; x.lineCap = 'round'; for (const s of SPARKS) { const q = now - s.t; if (q <= 0 || q > s.life) continue; const at = (v) => { const e = (1 - Math.exp(-1.9 * v)) / 1.9; return [s.X + s.vx * e, s.Y + s.vy * e + 330 * v * v]; }, [X, Y] = at(q), [U, V] = at(Math.max(0, q - 0.13)), [G, J] = at(Math.max(0, q - 0.05)), z = s.w * (1 - 0.55 * (q / s.life)), a = Math.pow(1 - q / s.life, 0.6) * (0.8 + 0.2 * Math.sin(q * 60 + s.p));
      x.beginPath(); x.moveTo(U, V); x.lineTo(X, Y); x.strokeStyle = rgba(s.c, 0.2 * a); x.lineWidth = z * 3; x.stroke(); x.strokeStyle = rgba(s.c, 0.6 * a); x.lineWidth = z * 0.62; x.stroke(); x.beginPath(); x.moveTo(G, J); x.lineTo(X, Y); x.strokeStyle = rgba(shade(s.c, 0.5), a); x.lineWidth = z; x.stroke(); } x.restore();
  }

  // ---------- the calendar and the words ----------
  let meter = null; const wide = (s, size) => { meter = meter || canvas(4, 4).getContext('2d'); meter.font = '400 ' + size + 'px Lilita'; return meter.measureText(s).width + 0.02 * size * (s.length - 1); }, cells = {}, cell = (size) => cells[size] || (cells[size] = Math.max(...'0123456789'.split('').map((c) => wide(c, size))));
  const span = (s, size) => [...s].reduce((a, c) => a + (c >= '0' && c <= '9' ? cell(size) : wide(c, size) + 0.02 * size), 0), fit = (s, size, max) => { const q = span(s, size); return q > max ? (size * max) / q : size; }; // digits never jump: they all stand in cells of the same width
  const say = (kind, text, X, y, size, color, a, k = 1) => ({ kind, text, x: X, y, size, color, a, k }), hoursLeft = (n) => (N - n).toLocaleString('en-US'), SHEET = [246, 146, 190, 160];
  function words(now) {
    const L = [], head = now < reveal + 1 ? 1 - part(now, reveal + 0.22, reveal + 0.3) : part(now, end - 0.42, end - 0.14), n = now < reveal + 1 ? gone(now) : 0;
    if (head > 0) L.push({ kind: 'calendar', a: head, ...dateOf(n), flip: n && now < reveal ? 1 - part(now, turned[dateOf(n).m], turned[dateOf(n).m] + 0.2) : 0 }, say('count', hoursLeft(n), 650, 243, 128, '#ffd23f', head), say('label', N - n === 1 ? 'HOUR TO GO' : 'HOURS TO GO', 650, 307, 58, '#ffffff', head));
    const a = part(now, reveal + 0.3, reveal + 0.42) * (1 - part(now, opens - 0.36, opens - 0.24)), k = ease.back(part(now, reveal + 0.3, reveal + 0.66)); if (a > 0) L.push(say('title', 'HAPPY', 540, 229, 106, '#ffffff', a, k), say('title', 'NEW YEAR!', 540, 353, fit('NEW YEAR!', 144, 900), '#ffd23f', a, k));
    const b = part(now, opens - 0.24, opens - 0.1) * (1 - part(now, end - 0.56, end - 0.42)); if (b > 0) { const s = (v) => (P.next || '2027: # HOURS TO GO').replace('#', hoursLeft(v)); L.push(say('next', s(Math.round(N * (1 - ease.out(part(now, opens - 0.1, opens + 0.7))))), 540, 262, fit(s(0), 88, 900), '#ffffff', b)); }
    return L;
  }
  const page = (x, m, day) => { const [X, Y, w, h] = SHEET; x.fillStyle = '#fffdf6'; roundRect(x, X, Y, w, h, 16); x.fill(); x.save(); x.clip(); x.fillStyle = '#dd2442'; x.fillRect(X, Y, w, 52); x.fillStyle = 'rgba(0,0,0,0.14)'; x.fillRect(X, Y + 52, w, 3); x.restore(); x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = '#ffffff'; x.font = '400 44px Lilita'; x.fillText(NAMES[m], X + w / 2, Y + 42); x.fillStyle = INK; x.font = '400 112px Lilita'; x.fillText(String(day), X + w / 2, Y + 144); };
  const box = (o) => { if (o.kind === 'calendar') return { kind: 'calendar', text: NAMES[o.m] + ' ' + o.day, x: SHEET[0] * K, y: SHEET[1] * K, w: SHEET[2] * K, h: SHEET[3] * K }; const wd = span(o.text, o.size); return { kind: o.kind, text: o.text, x: (o.x - wd / 2) * K, y: (o.y - o.size * 0.76) * K, w: wd * K, h: o.size * 0.8 * K }; };
  function write(x, o) {
    x.save(); x.globalAlpha = o.a; if (o.kind === 'calendar') { const [X, Y, w, h] = SHEET; x.shadowColor = 'rgba(0,0,0,0.5)'; x.shadowBlur = 16; x.shadowOffsetY = 7; x.fillStyle = INK; roundRect(x, X - 5, Y - 5, w + 10, h + 10, 20); x.fill(); x.shadowColor = 'transparent'; page(x, o.m, o.day); if (o.flip > 0 && o.m) { x.translate(0, Y); x.scale(1, o.flip); x.translate(0, -Y); page(x, o.m - 1, DAYS[o.m - 1]); x.fillStyle = `rgba(0,0,0,${(0.35 * (1 - o.flip)).toFixed(3)})`; roundRect(x, X, Y, w, h, 16); x.fill(); } x.restore(); return; } // the old page folds up
    const c = o.y - o.size * 0.35; x.translate(o.x, c); x.scale(o.k, o.k); x.translate(-o.x, -c); let X = o.x - span(o.text, o.size) / 2; const st = { size: o.size, color: o.color, depth: 0.05, depthColor: rgba(shade(o.color, -0.62)), outline: 0.1, outlineColor: INK, spacing: 0.02 };
    if (!/\d/.test(o.text)) extruded(x, o.text, o.x, o.y, st); else for (const [i, ch] of [...o.text].entries()) { if (o.kind === 'next') { st.color = i < o.text.indexOf(':') + 1 ? '#ffd23f' : o.color; st.depthColor = rgba(shade(st.color, -0.62)); } const q = ch >= '0' && ch <= '9' ? cell(o.size) : wide(ch, o.size) + 0.02 * o.size; if (ch !== ' ') extruded(x, ch, X + q / 2, o.y, st); X += q; } x.restore();
  }

  // the top of the pile, one number per ball width, and the deepest place between two x
  const crest = (() => { const o = Array(80).fill(BOX.F), q = (BOX.R - BOX.L) / 80; for (let i = 0; i < N; i++) for (const k of [-0.5, 0.5]) { const b = clamp(Math.floor((w.X[i] + k * r - BOX.L) / q), 0, 79); o[b] = Math.min(o[b], w.Y[i] - r); } return (a, b) => Math.max(...o.filter((_, i) => BOX.L + (i + 0.5) * q > a && BOX.L + (i + 0.5) * q < b)); })();
  const off = touch[LAST - 1] - reveal, inBar = Array.from({ length: LAST }, (_, i) => F + i).filter((i) => w.X[i] > BAR[0] && w.X[i] < BAR[1] && w.Y[i] < BAR[2]).length, inOrder = full > 0 && full / fps <= touch[0] && touch.every((v, i) => !i || v > touch[i - 1]), digitsLow = crest(85, 760), barLow = crest(812, 990), good = { order: inOrder, time: Math.abs(off) < 0.5 / fps + 1e-9, gap: inBar === LAST, digits: digitsLow < TOP + 6, bar: barLow < TOP + 16, rest: w.rest != null };
  return {
    get t() { return t; }, get count() { return N - landed[Math.min(landed.length - 1, f)]; }, get countAt() { return -9; }, get climax() { return climax; }, get winner() { return ''; }, get note() { return ''; }, events, curves,
    step() {
      f++; t = Math.round((f / fps) * 1e6) / 1e6; if (t > reveal + 1 && !drain) { drain = true; ticks(w.second().hits); score.sort((a, b) => a.t - b.t); }
      while (n < score.length && score[n].t < t) { const { t: u, type, ...o } = score[n++]; events.push({ t: u, type, ...o }); if (type === 'climax') climax = reveal; }
      const hump = (a, b) => Math.sin(Math.PI * part(t, a, b)); curves.leave.push(+Math.max(hump(reveal, reveal + 0.7), 0.7 * hump(end - 1.3, end)).toFixed(4)); curves.zoom.push(+hump(over, over + 1.6).toFixed(4)); curves.drain.push(+hump(opens, end - 0.1).toFixed(4));
    },
    checksum() { let a = 0, b = 0; for (let i = 0; i < N; i++) { a = (a * 31 + w.X[i]) % 1e9; b = (b * 31 + w.Y[i]) % 1e9; } return [f, a.toFixed(6), b.toFixed(6), w.stop].join('|'); },
    proof() {
      const q = w.second(), num = N.toLocaleString('en-US'), rows = [], year = P.year ?? 2026, H = 3600000, long = (y) => (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)) / H, sum = Array(12).fill(0); let wrong = 0, first = '';
      for (let i = 1; i <= N; i++) { const a = dateOf(i), d = new Date(Date.UTC(year, 0, 1) + (i - 1) * H); sum[a.m]++; if (a.m !== d.getUTCMonth() || a.day !== d.getUTCDate() || a.hour !== d.getUTCHours() || d.getUTCFullYear() !== year) { if (!wrong++) first = 'ball ' + i + ' says ' + NAMES[a.m] + ' ' + a.day + ', the real calendar ' + NAMES[d.getUTCMonth()] + ' ' + d.getUTCDate(); } }
      rows.push({ name: 'one ball, one hour', ok: long(year) === N && long(year + 1) === N && !wrong, detail: wrong ? wrong + ' balls show a wrong date: ' + first : num + ' balls, ' + year + ' has ' + long(year).toLocaleString('en-US') + ' hours and ' + (year + 1) + ' has ' + long(year + 1).toLocaleString('en-US') + '; every ball shows the date the real calendar gives its hour (' + NAMES.map((v, i) => v + ' ' + sum[i]).join(', ') + ')' });
      rows.push({ name: 'the last day', ok: good.order && good.rest && landed[Math.ceil(reveal * fps)] === N, detail: (good.order ? 'every other ball lies still at ' + (full / fps).toFixed(2) + ' s, then ' + LAST + ' fall one by one' : 'the balls of the last day are not the last ones to land') + ', the last one lands at ' + touch[LAST - 1].toFixed(3) + ' s, midnight is at ' + reveal.toFixed(2) + ' s' + (landed[Math.ceil(reveal * fps)] === N ? '' : ', but then the count is not at 0') });
      rows.push({ name: 'the last gap', ok: good.gap && good.digits && good.bar, detail: inBar + ' of ' + LAST + ' lie in the bar on top of the last digit; the pile reaches y ' + digitsLow.toFixed(0) + ' over the other digits (they start at ' + TOP + ') and ' + barLow.toFixed(0) + ' over the bar' });
      rows.push({ name: 'same fall twice', ok: q.same === N, detail: q.same === N ? 'all ' + num + ' balls end exactly where they ended the first time' : (N - q.same).toLocaleString('en-US') + ' of ' + num + ' balls end somewhere else in the second run (up to ' + q.far.toFixed(2) + ' px away)' });
      rows.push({ name: 'empty for the loop', ok: q.left === 0, detail: q.left ? q.left + ' balls are still in the box on the last frame' : 'the box is empty again on the last frame' });
      return rows;
    },
    info() { const bad = Object.keys(good).filter((k) => !good[k]); return { score: (bad.length ? 0 : 100) - bad.length * 12 - Math.abs(off) * 500 - Math.max(0, digitsLow - 588) * 0.6 - Math.max(0, barLow - 600) * 0.8 - Math.max(0, 572 - w.high) * 0.05 - Math.abs(w.X[N - 1] - 905) * 0.08, line: (bad.length ? 'not: ' + bad.join(' ') : 'good') + ' | last one ' + (off * 1000).toFixed(0) + ' ms off at x ' + w.X[N - 1].toFixed(0) + ' y ' + w.Y[N - 1].toFixed(0) + ', ' + inBar + ' in the bar | pile over the digits ' + digitsLow.toFixed(0) + ', over the bar ' + barLow.toFixed(0) + ', top ' + w.high.toFixed(0) + ' | flood lies at ' + (full / fps).toFixed(2) }; },
    boxes(now) { return words(now).filter((o) => o.a > 0.5).map(box); },
    draw(ctx, { t: now, frame: fr }) {
      const A = art(), C = camera(now), on = lit(now), hy = hood(now), u = clock(now); ctx.save(); ctx.scale(K, K); const world = () => { ctx.translate(C.X, C.Y); ctx.scale(C.s, C.s); ctx.translate(-540, -312); }, up = hy > -1150;
      ctx.save(); world(); lay(ctx, A.wall, WALL.x, WALL.y); ctx.restore();
      if (on > 0) { const g = ctx.createRadialGradient(540, 1000, 380, 540, 1000, 1200); g.addColorStop(0, rgba(INK, 0.45 * on)); g.addColorStop(1, rgba(INK, 0.86 * on)); ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, 1920); }
      ctx.save(); world(); ctx.globalAlpha = 0.8; ctx.drawImage(A.drop, -120, 397, 1360, 1650); ctx.globalAlpha = 1; lay(ctx, A.linen, BOX.L, 571); if (on > 0) { ctx.fillStyle = rgba('#0d1250', 0.9 * on); ctx.fillRect(BOX.L, 571, BOX.R - BOX.L, BOX.F - 571); }
      if (up) { ctx.save(); ctx.translate(0, hy); wheels(ctx, u); ctx.restore(); }
      if (fr > 0) balls(ctx, fr, now); if (on > 0 && now < opens) glow(ctx, now, on * (1 - part(now, opens - 0.3, opens)));
      shine(ctx); if (up) { ctx.save(); ctx.translate(0, hy); rail(ctx, u); ctx.restore(); }
      dial(ctx, now); frame(ctx, now); if (now > reveal && now < reveal + 4) sparks(ctx, now); ctx.restore();
      const fl = now >= reveal ? 0.5 * (1 - part(now, reveal, reveal + 0.24)) : 0; if (fl > 0) { ctx.fillStyle = `rgba(255,250,232,${fl.toFixed(3)})`; ctx.fillRect(0, 0, 1080, 1920); }
      for (const o of words(now)) write(ctx, o); ctx.restore();
    },
  };
}