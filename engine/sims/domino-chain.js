// domino-chain: a row of dominoes, each one `ratio` times the size of the one before. A fingertip tips the first one and the
// camera backs away as the row grows, past things everybody knows at their true height. The row is worked out first: blocks
// that tip over their lower edge, no sliding, no friction, hits that don't bounce (the assumptions of J. M. J. van Leeuwen,
// arXiv 1301.0615). Then the preset says when each hit comes in the video, and the clock on screen shows the real time of the
// fall. Any frame can be drawn on its own.
import { rgba, shade, mix, clamp, lerp, canvas, roundRect, extruded } from '../core/gfx.js';
import { drawThing, drawLand, drawCloud, THINGS } from '../core/landmarks.js';

const { sin, cos, min, max, abs, floor, round, exp, log, sqrt, PI } = Math, TAU = PI * 2, G = 9.81;
const ss = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const rnd = (i, j = 0) => { let h = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ---------- the row ----------
// One angle per block, 0 = upright, 90 degrees = flat. Every step: gravity, then the touching pairs are solved as pushes, so
// nobody ends up inside its neighbour. Steps are 1/900 of the fall time of the block in front, so big and small ones are
// worked out equally well. Returns when block i touches block i + 1 (the last one: the ground) and every angle on the way.
const ROWS = new Map();
export function topple({ count: n, first, ratio, thick, gap, push = 0.06 }) {
  const key = [n, first, ratio, thick, gap, push].join('|'); if (ROWS.has(key)) return ROWS.get(key);
  const h = [], d = [], I = [], S = [], m = []; for (let i = 0; i < n; i++) { h[i] = first * ratio ** i; d[i] = thick * h[i]; m[i] = ratio ** (3 * i); I[i] = m[i] * (h[i] ** 2 + d[i] ** 2) / 3; }
  for (let i = 0; i < n - 1; i++) S[i] = gap * h[i] + d[i + 1]; // from edge to edge
  const th = new Float64Array(n), om = new Float64Array(n), lam = new Float64Array(n), hit = [], T = h.map(() => []), A = h.map(() => []), over = Math.atan(thick) * 1.0001, tau = (i) => sqrt(h[i] / G);
  let t = 0, head = 0, k = 0, let0 = 0, since = 0;
  for (; hit.length < n; k++) {
    const lo = max(0, head - 9), dt = tau(head) / 900, hi = min(n - 2, head), a = [], b = [], f = [];
    if (k % 9 === 0) for (let i = lo; i <= min(n - 1, head + 1); i++) { T[i].push(t); A[i].push(th[i]); }
    for (let i = lo; i <= head; i++) om[i] += dt * m[i] * G * (h[i] / 2 * sin(th[i]) - d[i] / 2 * cos(th[i])) / I[i];
    if (!let0) { if (th[0] < over) om[0] = max(om[0], push / (h[0] * cos(th[0]) + d[0] * sin(th[0]))); else let0 = t; } // the fingertip, until the first one is over its edge
    for (let i = lo; i <= hi; i++) { const q = th[i] - th[i + 1]; f[i] = S[i] * cos(th[i + 1]) - d[i + 1] - h[i] * sin(q); b[i] = h[i] * cos(q); a[i] = b[i] - S[i] * sin(th[i + 1]); lam[i] = 0; }
    const solve = (i) => { const w = b[i] ** 2 / I[i] + a[i] ** 2 / I[i + 1], l = max(0, lam[i] - (a[i] * om[i + 1] - b[i] * om[i] + f[i] / dt) / w), dl = l - lam[i]; if (!dl) return 0; lam[i] = l; om[i] -= b[i] * dl / I[i]; om[i + 1] += a[i] * dl / I[i + 1]; return abs(dl) * w / (b[i] * abs(om[i]) + 1e-12); };
    for (let it = 0; it < 60; it++) { let c = 0; for (let i = hi; i >= lo; i--) c = max(c, solve(i)); for (let i = lo; i <= hi; i++) c = max(c, solve(i)); if (c < 1e-9) break; }
    for (let i = lo; i <= min(n - 1, head + 1); i++) { if (th[i] + om[i] * dt < 0) om[i] = -th[i] / dt; if (i === n - 1 && th[i] + om[i] * dt > PI / 2) { hit[i] = t; om[i] = (PI / 2 - th[i]) / dt; } th[i] += om[i] * dt; }
    t += dt; if (head < n - 1 && lam[head] > 0) { hit[head] = t; head++; since = t; }
    if (t - since > 400 * tau(head)) throw new Error(`domino-chain: the row stops at domino ${head + 1}. A step of ${ratio} is too much for this gap (${gap}), thickness (${thick}) and push (${push} m/s).`);
  }
  for (let i = 0; i < n; i++) { T[i].push(t); A[i].push(th[i]); }
  const angle = (i, q) => { const x = T[i], y = A[i]; if (q <= x[0]) return y[0]; let a = 0, b = x.length - 1; if (q >= x[b]) return y[b]; while (b - a > 1) { const c = (a + b) >> 1; if (x[c] <= q) a = c; else b = c; } return lerp(y[a], y[b], (q - x[a]) / (x[b] - x[a])); };
  const R = { h, d, S, hit, let0, angle }; ROWS.set(key, R); return R;
}

// a smooth curve through points that only go up (Fritsch and Carlson); outside it runs on in a straight line
function climb(X, Y, end) {
  const n = X.length, D = [], M = []; for (let i = 0; i < n - 1; i++) D[i] = (Y[i + 1] - Y[i]) / (X[i + 1] - X[i]);
  for (let i = 1; i < n - 1; i++) { const a = X[i] - X[i - 1], b = X[i + 1] - X[i]; M[i] = D[i - 1] * D[i] <= 0 ? 0 : 3 * (a + b) / ((2 * b + a) / D[i - 1] + (b + 2 * a) / D[i]); } M[0] = D[0]; M[n - 1] = end ?? D[n - 2];
  return (x) => { if (x <= X[0]) return Y[0] + (x - X[0]) * M[0]; if (x >= X[n - 1]) return Y[n - 1] + (x - X[n - 1]) * M[n - 1]; let i = 0; while (x > X[i + 1]) i++; const w = X[i + 1] - X[i], t = (x - X[i]) / w, u = t * t, v = u * t; return (2 * v - 3 * u + 1) * Y[i] + (v - 2 * u + t) * w * M[i] + (3 * u - 2 * v) * Y[i + 1] + (v - u) * w * M[i + 1]; };
}
const along = (pts, x) => { if (x <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [a, p] = pts[i - 1], [b, q] = pts[i]; return p + (q - p) * (x - a) / (b - a); } return pts[pts.length - 1][1]; };

// 5 mm, 85 mm, 43 cm, 7.4 m, 426 m, 10,921 m and the same in inches and feet
const trim = (v, d) => v.toFixed(d).replace(/\.0$/, ''), whole = (v) => round(v).toLocaleString('en-US');
export const metric = (h) => (h < 0.01 ? `${trim(h * 1000, 1)} mm` : h < 0.0995 ? `${round(h * 1000)} mm` : h < 0.995 ? `${round(h * 100)} cm` : h < 9.95 ? `${trim(h, 1)} m` : `${whole(h)} m`);
export const feet = (h) => { const q = h / 0.0254; return q < 9.95 ? `${trim(q, 1)} in` : q < 12 ? `${round(q)} in` : q / 12 < 9.95 ? `${trim(q / 12, 1)} ft` : `${whole(q / 12)} ft`; };
const spoken = (s) => { const m = s / 60, r = round(m); return s < 100 ? `${round(s)} seconds` : r - m > 0 && r - m <= 0.1 ? `almost ${r} minutes` : m - r >= 0 && m - r < 0.02 ? `${r} minutes` : `${floor(round(s) / 60)} min ${round(s) % 60} s`; };
const clockText = (s) => (s < 10 ? `${(floor(s * 10) / 10).toFixed(1)} s` : s < 60 ? `${floor(s)} s` : `${floor(s / 60)}:${String(floor(s % 60)).padStart(2, '0')}`);

const SKINS = ['#ff4b57', '#ff8a2b', '#ffc21f', '#3ecb6b', '#1fc3c9', '#3f8cff', '#9a62ff']; // seven, like the notes: every note keeps its colour
const PIPS = [[], [[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]], [[-1, -1], [1, -1], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]];
const SCALE = [0, -1, -3, -5, -7, -8, -10]; // a major scale on its way down
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

export function create({ preset, W, H, fps }) {
  const P = preset.sim, seed = preset.seed ?? 1, K = W / 1080, Y0 = P.floor ?? 1400, n = P.count, wide = P.wide ?? 0.5, DX = P.depth?.[0] ?? 0.24, DY = P.depth?.[1] ?? 0.042;
  if (!(n >= 8) || !(P.ratio >= 1.1)) throw new Error('domino-chain: a row needs 8 or more dominoes (count) and a ratio of 1.1 or more.');
  const R = topple({ count: n, first: P.first, ratio: P.ratio, thick: P.thick ?? 0.125, gap: P.gap ?? 0.5, push: P.push ?? 0.06 }), h = R.h, last = h[n - 1], thick = P.thick ?? 0.125;
  // where the lower right edges are, in metres from the point the row grows out of
  const step = (P.gap ?? 0.5) + thick * P.ratio, REACH = step / (P.ratio - 1), X = h.map((q) => REACH * q);

  // ---------- when: V[k] = the second of the video in which domino k + 1 is touched, V[n] = the last one is down ----------
  const V = [P.touch ?? 0.95]; for (let k = 1; k < n; k++) V.push(V[k - 1] + along(P.pace, k)); V.push(V[n - 1] + P.lastFall);
  const fact = { first: metric(h[0]), last: metric(last), lastfeet: feet(last), count: n, ratio: +P.ratio.toFixed(2), fall: spoken(R.hit[n - 1] - R.hit[n - 2]), all: spoken(R.hit[n - 1]) }, say = (s) => String(s).replace(/\{(\w+)\}/g, (q, k) => (fact[k] == null ? q : String(fact[k]).toUpperCase())); // {first} {last} {lastfeet} {count} {ratio} {fall} {all}
  const REAL = [0, ...R.hit], down = V[n], tail = preset.tail ?? 4, DUR = round((down + tail) * fps) / fps;
  const realAt = climb(V, REAL, (REAL[n] - REAL[n - 1]) / P.lastFall), real = (v) => clamp(realAt(v), 0, REAL[n]);
  const no = climb(V.slice(0, n), h.map((_, i) => i + 1)), when = climb(h.map((_, i) => i + 1), V.slice(0, n)); // the number of the domino that is being touched, and back

  // ---------- the camera: `look` is the number of the domino that is `size` px tall right now ----------
  const size = P.size ?? 480, lr = log(P.ratio), first = 1 - log((P.start?.size ?? 150) / size) / lr, end = n - log((P.end?.size ?? 640) / size) / lr, KICK = P.kick ?? 0.55, SH = P.lag ?? 0.2;
  const smax = (a, b, k) => max(a, b) + log(1 + exp(-k * abs(a - b))) / k;
  const look = (v) => { const q = no(v), p = q + KICK * (sin(TAU * (q - SH)) + sin(TAU * SH)) / TAU; return -smax(-end, -smax(first, p, 3.2), 3.2) - 0.09 * (1 - ss((v - V[n - 1] + 0.4) / (P.lastFall + 0.4))) * ss((q - n + 3) / 2); };
  const x1 = (P.start?.x ?? 560) - REACH * (P.start?.size ?? 150), x2 = P.x ?? 10, x3 = (P.end?.x ?? 360) - REACH * (P.end?.size ?? 640);
  const thump = (v) => { let k = 0; for (let i = min(13, n); i <= n; i++) { const w = v - V[i]; if (w > 0 && w < 1.6) { const big = i === n, a = big ? 34 : 7 * ((i - 12) / (n - 12)) ** 1.3; k += a * exp(-w * (big ? 3.4 : 9)) * sin(w * (big ? 44 : 58)); } } return k; };
  const camera = (v) => { const q = no(v), S = size / (h[0] * exp(lr * (look(v) - 1))), x = lerp(lerp(x1, x2, ss((q - 1.9) / 3.6)), x3, ss((q - (n - 2.8)) / 2.7)), s = thump(v); return { S, x: x + 0.35 * s, y: Y0 + s, q, drift: v }; };

  // ---------- the things beside the row ----------
  const meas = canvas(8, 8).getContext('2d'), wd = (s, z, f = 'Lilita', w = 400) => { meas.font = `${w} ${z}px ${f}`; return meas.measureText(s).width; };
  const T = P.beside.map((q, i) => { let k = 0; while (k < n - 1 && h[k] <= q.height) k++; return { ...q, i, k: k + 1, at: q.at ?? 0.8, size: q.height >= 1000 ? `${whole(q.height)} m` : metric(q.height), from: when(k + 1 + (q.in ?? -0.55)), to: when(min(n, k + 1 + (q.out ?? 1.9))) + (k + 1 + (q.out ?? 1.9) > n ? (P.lastFall ?? 6) * 0.4 : 0) }; });
  for (const q of T) q.to = max(q.to, q.from + 1.25);
  const spot = (q, c) => ({ x: c.x + q.at * q.height * c.S, y: c.y - 0.06 * q.height * c.S, h: q.height * c.S });
  const NS = 48, HS = 50, LW = (q) => max(wd(q.name, NS), wd(q.size, HS));
  const tagBox = (q, v) => { const s = spot(q, camera(v)), w = LW(q) + 16, top = clamp(s.y - s.h - 116 + (q.dy ?? 0), 548, 1300), low = top + 104 > 864, x = clamp(s.x + (q.dx ?? 0), 58 + w / 2, (low ? 925 : 1022) - w / 2); return { x: x - w / 2, y: top, w, h: 104 }; };
  const meet = (a, b, m = 8) => a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;
  for (let i = 0; i < T.length - 1; i++) for (let v = T[i + 1].from - 0.05; v < T[i].to; v += 1 / 30) if (meet(tagBox(T[i], v), tagBox(T[i + 1], v))) { T[i].to = v; break; } // two names never sit on each other: the older one leaves

  // ---------- what is heard ----------
  // A hit is a knock, then the note with its overtones, then rubble, a few hundredths of a second apart (all at once would only be a
  // louder click). `body` and `deep` grow with the domino; what a phone can play of a low note is its overtones, so the preset adds those.
  const events = [], M = P.tune || {}, top = M.top ?? 103, chords = M.chords || [], CH = [0, 0, 1, 1, 2, 2, 3], stepX = (v) => clamp((camera(v).x + 1.3 * size) / 1080), put = (t, type, o = {}) => events.push({ t, type, x: 0.5, ...o });
  put(V[0], 'touch');
  for (let k = 1; k < n; k++) { // domino k + 1 is touched: one note further down, and heavier
    const j = k - 1, m = top - 12 * floor(j / 7) + SCALE[j % 7], p = j / (n - 2), f = hz(m), x = stepX(V[k]), body = ss((p - 0.42) / 0.4), rough = ss((p - 0.55) / 0.45), hump = (a, b) => exp(-(((p - a) / b) ** 2)); // p: 0 = the smallest, 1 = the last one
    put(V[k], 'hit', { n: k + 1, midi: m, f, click: 5200 * exp(-4.35 * p), knock: min(260, 900 * exp(-2.85 * p)), x, v: 0.55 + 0.45 * p, glock: p < 0.32 ? 1 - p * 1.6 : 0, xylo: hump(0.27, 0.17), marimba: hump(0.55, 0.25), thud: ss((p - 0.18) / 0.6) });
    if (body > 0) { put(V[k] + 0.014, 'body', { f, v: body, x }); put(V[k] + 0.03, 'deep', { f, v: body, x }); } if (k === n - 1) { put(V[k] + 0.04, 'slam'); put(V[k] + 0.05, 'body', { f: 2 * f, v: 1, x: 0.4 }); put(V[k] + 0.06, 'deep', { f, v: 1, x: 0.6 }); }
    if (rough > 0) for (let i = 0; i < 6; i++) put(V[k] + 0.05 + 0.26 * (i + rnd(k + 1, i)) / 6, 'rubble', { f: 420 + 700 * rnd(k + 1, i + 9), v: rough * (1 - i / 7), x: rnd(k + 1, i + 20) });
    const c = chords[CH[j % 7]]; if (!c || k >= n - 1) continue; const span = V[k + 1] - V[k], lead = j % 7 % 2 === 0, vol = ss((j - 4) / 22);
    if (vol > 0) for (let q = 0; q < 4; q++) { const at = j % 7 === 6 ? [1, 2, 4, 6][q] : lead ? q : [4, 5, 6, 5][q]; put(V[k] + span * q / 4, 'harp', { f: hz(c[at % c.length]), v: (0.35 + 0.65 * vol) * (q ? 0.8 : 1), x: 0.3 + 0.4 * (at / 6) }); }
    if (j >= 12 && lead) put(V[k], 'bass', { f: hz(c[0]), v: 0.4 + 0.6 * ss((j - 12) / 18) });
    if (j >= 19) { const N = max(4, round(span / 0.085)); for (let q = 0; q < N; q++) put(V[k] + span * q / N, 'roll', { f: hz(c[[3, 5, 4, 6][q % 4]]), v: (0.3 + 0.7 * ((j - 19) / (n - 21)) ** 1.4) * (0.7 + 0.3 * q / N), x: q % 2 ? 0.25 : 0.75 }); }
  }
  for (const [i, m] of (M.hang || []).entries()) put(V[n - 1] + 0.02 * i, 'hang', { f: hz(m), v: 0.8, x: i % 2 ? 0.3 : 0.7 });
  const leansTo = (deg) => { let a = V[n - 1], b = down; for (let i = 0; i < 40; i++) { const c = (a + b) / 2; if (R.angle(n - 1, real(c)) * 180 / PI < deg) a = c; else b = c; } return b; }; // the last one groans each time it has tipped a bit further, so the groans come faster and faster
  for (const [i, m] of (M.groan || []).entries()) put(leansTo([4, 9, 17, 28, 41, 57][i]), 'groan', { f: hz(m), v: 0.55 + 0.09 * i, x: 0.35 + 0.06 * i });
  put(down, 'crash'); put(down + 0.022, 'crack', { x: 0.4 }); put(down + 0.05, 'burst', { x: 0.6 }); for (let i = 0; i < 26; i++) put(down + 0.06 + 1.7 * ((i + rnd(i, 3)) / 26) ** 1.3, 'rubble', { f: 300 + 800 * rnd(i, 4), v: (1 - i / 28) ** 1.2, x: rnd(i, 5) });
  (M.end || []).forEach((m, i, E) => { put(down + 0.03 + 0.022 * i, 'final', { f: hz(m), v: 0.35 + 0.65 * i / (E.length - 1), x: i % 2 ? 0.25 : 0.75 }); if (m >= 67 && m < 80) put(down + 0.004 * (m - 67), 'gong', { f: hz(m), v: 1, x: 0.3 + 0.033 * (m - 67) }); });
  const back = M.back || []; back.forEach((m, i) => put(DUR - 1.35 + i * (1.1 / back.length), 'back', { f: hz(m), v: 0.45 + 0.4 * i / back.length, x: 0.3 + 0.4 * i / back.length }));
  events.sort((a, b) => a.t - b.t);
  const tip = (v) => { const e = 0.02, a = R.angle(n - 1, real(v - e)), b = R.angle(n - 1, real(v + e)); return v > V[n - 1] && v < down ? (b - a) / (2 * e) : 0; }, F = round(DUR * fps) + 2;
  const HIT = events.filter((e) => e.type === 'hit'); const curves = { wind: [], fall: [], shake: [], note: [] }; for (let i = 0; i < F; i++) { const v = i / fps, w = v - down; curves.note.push(HIT[clamp(HIT.findLastIndex((e) => e.t <= v + 0.02), 0, HIT.length - 1)].f); curves.wind.push(ss((v - V[n - 1] + 0.7) / 1.6) * (w < 0 ? 1 : exp(-w * 1.1)) * (0.8 + 0.2 * sin(v * 1.7) * sin(v * 0.6))); curves.fall.push(clamp(tip(v) / 3.4) ** 1.5); let r = w > 0 ? exp(-w * 1.25) : 0; for (let k = floor(n * 0.6); k < n; k++) { const q = v - V[k]; if (q > 0) r += 0.3 * ((k / n) ** 4) * exp(-q * 5); } curves.shake.push(min(1, r)); }

  // ---------- the picture ----------
  const HIGH = [[0, '#d9f0ff'], [1500, '#b3ddfb'], [4000, '#7dbdf2'], [8000, '#4a93e2'], [13000, '#2a65bf'], [19000, '#173c86'], [27000, '#0a1c4c'], [60000, '#040a20']];
  const airAt = (m) => { for (let i = 1; i < HIGH.length; i++) if (m <= HIGH[i][0]) return mix(HIGH[i - 1][1], HIGH[i][1], (m - HIGH[i - 1][0]) / (HIGH[i][0] - HIGH[i - 1][0])); return mix(HIGH[7][1], HIGH[7][1], 0); };
  const HZ = 118; // the horizon, px above the row
  const sky = (ctx, c) => { const g = ctx.createLinearGradient(0, 0, 0, Y0), up = Y0 / c.S, w = ss((up - 2500) / 14000); for (let i = 0; i <= 10; i++) { const y = i / 10, low = mix('#4fb0f2', '#dcf2ff', y ** 1.25); g.addColorStop(y, rgba(mix(low, airAt((1 - y) * up), w))); } ctx.fillStyle = g; ctx.fillRect(-40, -60, 1160, Y0 + 60); };
  const ground = (ctx, c) => {
    const y = c.y, g = ctx.createLinearGradient(0, y - HZ, 0, 1920), far = ss((1500 / c.S - 400) / 9000); g.addColorStop(0, rgba(mix('#cfe8b9', '#cfe3ee', far))); g.addColorStop(0.2, rgba(mix('#a4d57f', '#b2d6b0', far))); g.addColorStop(0.42, rgba(mix('#7cbf5f', '#86bd86', far))); g.addColorStop(1, rgba(mix('#3f8a4a', '#4a8762', far))); ctx.fillStyle = g; ctx.fillRect(-40, y - HZ, 1160, 1960 - y + HZ);
    // patches: they come in at the edge and shrink into the point the row grows out of
    const j0 = floor(log(16 / c.S) / lr), j1 = floor(log(900 / c.S) / lr); for (let j = j0; j <= j1; j++) for (let i = 0; i < 9; i++) { const L = P.ratio ** j * c.S, w = L * (0.5 + 0.6 * rnd(j, i)), x = c.x + L * (0.2 + 1.05 * i + 0.8 * rnd(j, i + 20)), v = L * (0.13 + 1.5 * rnd(j, i + 40)) * 0.5; if (x - w > 1100 || x + w < -20 || y + v > 1960) continue; const a = ss((w - 14) / 26) * (1 - ss((w - 380) / 380)); if (a <= 0) continue; ctx.fillStyle = rgba(rnd(j, i + 60) < 0.5 ? '#2f7a3e' : '#d2f09a', 0.2 * a); ctx.beginPath(); ctx.ellipse(x, y + v, w, w * 0.11, 0, 0, TAU); ctx.fill(); }
    // the path under the row gets wider with it
    const lane = (a, b, col) => { ctx.beginPath(); ctx.moveTo(c.x, y); ctx.lineTo(1160, y - a * (1160 - c.x)); ctx.lineTo(1160, y + b * (1160 - c.x)); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); }; lane(0.05, 0.062, rgba('#b79a68', 0.8)); lane(0.05, 0.052, rgba(mix('#f3e6c6', '#e6e6df', far)));
  };
  // what grows and stands behind, as big as it really is there
  const land = (ctx, c) => {
    const j0 = floor(log(14 / c.S / 0.003) / lr), j1 = floor(log(330 / c.S / 0.003) / lr), hazy = ss((1200 / c.S) / 5000); for (let j = j1; j >= j0; j--) { const s = 0.003 * P.ratio ** j; if (s < 0.004 || s > 2600) continue; for (let i = 0; i < 7; i++) { const z = s * (0.8 + 0.5 * rnd(j, i + 5)), Hh = z * c.S, x = c.x + Hh * (0.5 + 2.1 * i + 1.7 * rnd(j, i + 11)), y = c.y - 30 - (HZ - 42) * rnd(j, i + 17); const a = ss((Hh - 12) / 22) * (1 - ss((Hh - 130) / 150)) * 0.85; if (a <= 0.02 || x < -200 || x > 1300) continue; drawLand(ctx, z, j * 31 + i, x, y, Hh, a * (1 - 0.3 * hazy)); } }
  };
  const clouds = (ctx, c, front) => { if (1300 / c.S < 700) return; const on = ss((1300 / c.S - 700) / 900); for (let i = 0; i < 46; i++) { const near = i % 4 === 0; if (near !== front) continue; const z = 900 + 1500 * rnd(i, 3), w = (900 + 2300 * rnd(i, 4)) * (near ? 0.8 : 1), wx = 700 * i + 900 * rnd(i, 5), px = w * c.S, x = c.x + wx * c.S + c.drift * (4 + 6 * rnd(i, 6)), y = c.y - z * c.S; if (x < -px || x > 1080 + px || px < 12) continue; drawCloud(ctx, i, x, y, px, on * (near ? 0.75 : 0.9) * (1 - 0.65 * ss((px - 260) / 600))); } };

  const skin = (i) => (i === n - 1 && P.lastSkin ? P.lastSkin : (P.skins || SKINS)[i % (P.skins || SKINS).length]);
  const block = (ctx, c, i, v) => { // x, y = the edge it tips over
    const Hh = h[i] * c.S, x = c.x + X[i] * c.S, y = c.y; if (Hh < 1.2 || x - Hh * 0.5 > 1130 || x + Hh < -60) return; const a = R.angle(i, real(v)), s = sin(a), k = cos(a), d = thick * Hh, D = [-DX * Hh, -DY * Hh];
    const A = [x, y], B = [x + Hh * s, y - Hh * k], C = [B[0] - d * k, B[1] - d * s], E = [x - d * k, y - d * s], off = (p) => [p[0] + D[0], p[1] + D[1]], lw = max(0.8, Hh * 0.014), air = 0.2 * ss(log(h[i] / 60) / 5), col = (q) => rgba(mix(shade(skin(i), q), '#cfe6f7', air));
    const face = (pts, fill) => { ctx.beginPath(); pts.forEach((p, q) => (q ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fillStyle = ctx.strokeStyle = fill; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.fill(); ctx.stroke(); };
    // its shadow, straight under it
    const xl = min(E[0], x - d), xr = max(x, B[0]) + 0.1 * Hh; ctx.beginPath(); ctx.moveTo(xl + D[0], y + D[1]); ctx.lineTo(xr + D[0] * 0.8, y + D[1]); ctx.lineTo(xr, y + 0.012 * Hh); ctx.lineTo(xl, y + 0.012 * Hh); ctx.closePath(); ctx.fillStyle = `rgba(40,46,70,${0.26 - 0.08 * air})`; ctx.fill();
    face([E, C, off(C), off(E)], col(lerp(-0.2, 0.1, s))); if (s * DX < k * DY) face([C, B, off(B), off(C)], col(0.45)); else face([E, A, off(A), off(E)], col(-0.42));
    if (Hh > 20) { // the spots, on the broad side
      ctx.save(); ctx.transform(D[0], D[1], C[0] - E[0], C[1] - E[1], E[0], E[1]); ctx.fillStyle = rgba(P.lastSkin && i === n - 1 ? '#5a3a00' : '#ffffff', 0.96); ctx.fillRect(0.14, 0.494, 0.72, 0.012);
      for (const half of [0, 1]) for (const [p, q] of PIPS[1 + floor(6 * rnd(seed * 7 + i, half))]) { ctx.beginPath(); ctx.ellipse(0.5 + p * 0.27, 0.25 + half * 0.5 + q * 0.135, 0.05 / wide, 0.05, 0, 0, TAU); ctx.fill(); } ctx.restore();
    }
    const g = ctx.createLinearGradient(A[0], A[1], B[0], B[1]); g.addColorStop(0, col(-0.04)); g.addColorStop(1, col(0.16)); face([A, B, C, E], g); ctx.strokeStyle = rgba('#ffffff', 0.35); ctx.lineWidth = max(0.7, Hh * 0.007); ctx.beginPath(); ctx.moveTo(E[0], E[1]); ctx.lineTo(C[0], C[1]); ctx.stroke();
  };

  // the fingertip: 15 mm thick, the same scale as everything else
  const FR = 0.0074, tipY = 0.0077, fingerX = (v) => { const over2 = real(v), a = R.angle(0, min(over2, R.let0)), cx = X[0] + h[0] * sin(a) - R.d[0] * cos(a), up = (tipY - (R.d[0] + FR) * sin(a)) / cos(a), touch = up < h[0] * 0.98 ? X[0] - (R.d[0] + FR) * cos(a) + up * sin(a) : cx - sqrt(max(0, FR * FR - (tipY - h[0] * cos(a)) ** 2)); const w = v - V[0], gone = V[0] + 0.62; return touch - (w < 0 ? 0.0031 * (-w / V[0]) ** 1.25 * (V[0] / 0.95) + 0.0012 * (1 - cos(min(0, w) * 1.1)) : 0) - (v > gone ? 0.034 * ((v - gone) / 0.7) ** 2 : 0); };
  const finger = (ctx, c, v) => {
    if (v > V[0] + 1.6) return; const mm = c.S / 1000, x = c.x + fingerX(v) * c.S - 0.5 * DX * h[0] * c.S, y = c.y - tipY * c.S; ctx.save(); ctx.fillStyle = 'rgba(40,46,70,0.2)'; ctx.beginPath(); ctx.ellipse(x - 5 * mm, c.y - 2, 13 * mm, 1.3 * mm, 0, 0, TAU); ctx.fill(); ctx.translate(x, y); ctx.scale(mm, mm); ctx.rotate(0.3);
    const body = new Path2D('M 7.4 0.3 C 7.4 4.5 4.3 7.3 -0.6 7.4 C -7 7.5 -12 8.3 -17.5 8.3 C -21 8.3 -23 7.7 -25.5 7.9 C -32 8.4 -40 9.6 -52 9.8 L -90 10.4 L -90 -11 L -52 -10 C -40 -9.6 -31 -8.6 -25.5 -8.5 C -23 -8.4 -21 -8.9 -18 -8.7 C -12 -8.3 -6.5 -7.7 -1.4 -7 C 4 -6.2 7.4 -3.9 7.4 0.3 Z');
    const g = ctx.createLinearGradient(0, -9, 0, 9); g.addColorStop(0, '#e2ab80'); g.addColorStop(0.35, '#d0936a'); g.addColorStop(0.75, '#b3744c'); g.addColorStop(1, '#8f5735'); ctx.fillStyle = g; ctx.fill(body); ctx.save(); ctx.clip(body);
    const r = ctx.createRadialGradient(-1, -1.5, 1, -2, 0, 11); r.addColorStop(0, 'rgba(255,190,160,0.42)'); r.addColorStop(1, 'rgba(255,190,160,0)'); ctx.fillStyle = r; ctx.fillRect(-14, -10, 24, 20);
    ctx.strokeStyle = 'rgba(110,60,34,0.5)'; ctx.lineCap = 'round'; for (const [q, w, a, b] of [[-20.2, 0.42, -8.6, -4.8], [-22, 0.5, -8.4, -4], [-23.8, 0.42, -8.4, -4.6], [-21.5, 0.45, 8.4, 4.4], [-23.2, 0.38, 8, 5]]) { ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(q, a); ctx.quadraticCurveTo(q + 1, (a + b) / 2, q - 0.2, b); ctx.stroke(); } ctx.restore();
    const nail = new Path2D('M 5.7 -4.75 C 2.8 -7.1 -3.4 -8.55 -8.6 -8.1 C -10.4 -7.9 -11 -6.3 -10.6 -4.9 C -10.2 -3.6 -9 -3 -7.4 -2.95 C -2.6 -2.8 2.6 -2.7 5.6 -3.3 C 6.5 -3.5 6.5 -4.1 5.7 -4.75 Z'); const q = ctx.createLinearGradient(-10, 0, 7, 0); q.addColorStop(0, '#f6d3c2'); q.addColorStop(0.72, '#f3bfae'); q.addColorStop(0.8, '#fff8f0'); q.addColorStop(1, '#fffdf8'); ctx.fillStyle = 'rgba(110,60,34,0.4)'; ctx.save(); ctx.translate(-0.25, 0.3); ctx.fill(nail); ctx.restore(); ctx.fillStyle = q; ctx.fill(nail); ctx.save(); ctx.clip(nail); ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.beginPath(); ctx.ellipse(-9.2, -5.4, 2.1, 2, 0, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.ellipse(-2, -6.7, 6.4, 0.55, 0.1, 0, TAU); ctx.fill(); ctx.restore(); ctx.restore();
  };

  // ---------- dust ----------
  let puffs = null; const heap = (col, k) => { // one puff: a heap of lumps, lit from the upper left
    const s = canvas(320, 320), x = s.getContext('2d'); for (let i = 0; i < 22; i++) { const a = TAU * rnd(k, i), q = 92 * sqrt(rnd(k, i + 30)) * (i < 14 ? 1 : 0.4), r = 34 + 34 * rnd(k, i + 60), X1 = 160 + q * cos(a), Y1 = 160 + 0.86 * q * sin(a), g = x.createRadialGradient(X1 - r * 0.3, Y1 - r * 0.35, r * 0.1, X1, Y1, r), up = 0.5 - 0.5 * sin(a) * q / 92, c = mix(shade(col, -0.16), shade(col, 0.42), up); g.addColorStop(0, rgba(shade(c, 0.2), 0.95)); g.addColorStop(0.62, rgba(c, 0.85)); g.addColorStop(0.86, rgba(shade(c, -0.08), 0.42)); g.addColorStop(1, rgba(shade(c, -0.1), 0)); x.fillStyle = g; x.beginPath(); x.arc(X1, Y1, r, 0, TAU); x.fill(); } return s; };
  const puff = (ctx, i, x, y, r, a) => { if (a <= 0.01 || r < 1) return; puffs = puffs || Array.from({ length: 9 }, (_, k) => heap(['#ecd6aa', '#dcc08c', '#c9a970'][k % 3], k + 1)); ctx.globalAlpha = min(1, a); ctx.drawImage(puffs[i % 9], x - 1.2 * r, y - 1.2 * r, 2.4 * r, 2.4 * r); ctx.globalAlpha = 1; };
  const sparks = (ctx, c, v) => { for (let k = 1; k < n; k++) { const w = v - V[k]; if (w < 0 || w > 0.75) continue; const Hh = h[k] * c.S, x = c.x + X[k] * c.S; // a flash where it is touched, dust under its edge
      if (w < 0.17) { const p = w / 0.17, th = R.angle(k - 1, REAL[k]), px = x - thick * Hh - 0.12 * Hh, py = c.y - h[k - 1] * c.S * cos(th) - 0.02 * Hh; ctx.save(); ctx.lineCap = 'round'; for (const [col, lw] of [['rgba(20,28,60,0.55)', 13], ['#ffffff', 7]]) { ctx.strokeStyle = col; ctx.lineWidth = lw * (1 - 0.6 * p) * clamp(Hh / 330, 0.4, 1); for (let i = 0; i < 6; i++) { const a = -PI * (0.18 + 0.2 * i) + 0.2, r0 = Hh * (0.05 + 0.12 * p), r1 = Hh * (0.11 + 0.17 * sqrt(p)); ctx.beginPath(); ctx.moveTo(px + r0 * cos(a), py + r0 * sin(a)); ctx.lineTo(px + r1 * cos(a), py + r1 * sin(a)); ctx.stroke(); } } ctx.restore(); }
      if (k > 11) { const p = w / 0.75, a = (1 - p) ** 1.5 * 0.6 * ss((k - 11) / 8); for (let i = 0; i < 9; i++) { const dir = -PI * (0.06 + 0.88 * rnd(k, i)), r = Hh * (0.03 + 0.075 * sqrt(p)) * (0.7 + 0.6 * rnd(k, i + 9)); puff(ctx, i, x + Hh * 0.03 * (rnd(k, i + 30) - 0.5) + cos(dir) * Hh * 0.24 * sqrt(p), c.y + sin(dir) * Hh * 0.085 * sqrt(p) - r * 0.3, r, a); } } } };
  const CLEAR = P.clear ?? 1.15; // the dust thins out over this many seconds, up to the last frame
  const storm = (ctx, v) => { const w = v - down; if (w < 0) return; const gone = ss((v - (DUR - CLEAR)) / (CLEAR - 0.12)), x0 = P.end?.x ?? 360, len = P.end?.size ?? 640; ctx.save();
    const cover = ss((w - 0.42) / 0.5) * (1 - gone) ** 1.3; if (cover > 0) { const g = ctx.createLinearGradient(0, 0, 0, 1920); g.addColorStop(0, '#f2e2bf'); g.addColorStop(0.6, '#e4cd9d'); g.addColorStop(1, '#c9ab75'); ctx.globalAlpha = cover; ctx.fillStyle = g; ctx.fillRect(-40, -60, 1160, 2040); ctx.globalAlpha = 1; }
    for (let i = 0; i < 230; i++) { const late = 0.55 * rnd(i, 71) * (i / 230), u = w - late; if (u <= 0) continue; const e = 1 - exp(-u * 3), far = rnd(i, 72), us = i % 3 === 0, ox = x0 + len * (1.02 * rnd(i, 73)), side = (rnd(i, 74) - 0.5) * 2, x = ox + side * (260 + 560 * far) * e + side * 26 * u, y = us ? Y0 + 26 + (60 + 520 * far) * e : Y0 + 20 - (120 + 1500 * far ** 0.9) * e * (0.82 + 0.18 * rnd(i, 75)) - 34 * u - 240 * gone * rnd(i, 76), r = (60 + 300 * e) * (0.5 + 0.7 * rnd(i, 77)) * (1 + 0.35 * gone); puff(ctx, i, x, y, r, min(1, u * 9) * (0.95 - 0.3 * far) * (1 - ss((gone - 0.35 * rnd(i, 78)) / 0.65))); }
    ctx.restore(); };

  const world = (ctx, v) => {
    const c = camera(v); sky(ctx, c); const things = T.map((q) => ({ q, s: spot(q, c), a: ss((c.q - (q.k - (q.seen ?? 1.9))) / 0.7) })).filter(({ q, s, a }) => a > 0 && s.h > 5 && abs(s.x - 540) < 620 + s.h * (THINGS[q.kind] || 0.3)), far = ({ q }) => (THINGS[q.kind] || 0) > 2;
    clouds(ctx, c, false); for (const { q, s, a } of things.filter(far)) drawThing(ctx, q.kind, s.x, s.y, s.h, a);
    ground(ctx, c); for (const { q, s, a } of things.filter(far)) { ctx.save(); ctx.beginPath(); ctx.rect(-40, c.y - HZ - 1, 1160, HZ); ctx.clip(); drawThing(ctx, q.kind, s.x, s.y, s.h, a * 0.35); ctx.restore(); } land(ctx, c);
    const fog = 0.42 * ss((1000 / c.S - 250) / 5000); if (fog > 0) { const g = ctx.createLinearGradient(0, c.y - 330, 0, c.y - 20); g.addColorStop(0, 'rgba(236,246,255,0)'); g.addColorStop(0.75, `rgba(236,246,255,${fog})`); g.addColorStop(1, `rgba(236,246,255,${fog * 0.5})`); ctx.fillStyle = g; ctx.fillRect(-40, c.y - 330, 1160, 310); }
    for (const { q, s, a } of things.filter((o) => !far(o)).sort((p, r) => r.q.height - p.q.height)) { const w = (THINGS[q.kind] || 0.3) * s.h; ctx.fillStyle = `rgba(40,46,70,${0.22 * a})`; ctx.beginPath(); ctx.ellipse(s.x + 0.05 * w, s.y, 0.56 * w, max(1.5, 0.022 * s.h), 0, 0, TAU); ctx.fill(); drawThing(ctx, q.kind, s.x, s.y, s.h, a); }
    line(ctx, c, v); for (let i = n - 1; i >= 0; i--) block(ctx, c, i, v); clouds(ctx, c, true); sparks(ctx, c, v); finger(ctx, c, v);
  };

  // the height of the biggest one that really fell
  const rec = P.record, recIn = rec ? when(rec.from) : 0, recOut = rec ? when(rec.to) : 0;
  const line = (ctx, c, v) => { if (!rec || v < recIn || v > recOut + 0.3) return; const a = ss((v - recIn) / 0.25) * (1 - ss((v - recOut) / 0.3)), y = c.y - rec.height * c.S; ctx.save(); ctx.globalAlpha = a; ctx.lineCap = 'butt'; for (const [col, w] of [['rgba(20,28,60,0.75)', 11], ['#ffd23f', 6]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.setLineDash([30, 18]); ctx.lineDashOffset = -v * 40; ctx.beginPath(); ctx.moveTo(-20, y); ctx.lineTo(1100, y); ctx.stroke(); } ctx.restore(); };

  // ---------- the words ----------
  const inked = (ctx, s, x, y, z, col, o = {}) => { ctx.font = `${o.weight ?? 400} ${z}px ${o.font ?? 'Lilita'}`; ctx.textAlign = o.align ?? 'center'; ctx.textBaseline = 'alphabetic'; ctx.letterSpacing = `${((o.space ?? 0.01) * z).toFixed(1)}px`; ctx.lineJoin = 'round'; ctx.lineWidth = z * (o.edge ?? 0.17); ctx.strokeStyle = '#141c3c'; ctx.strokeText(s, x, y + z * 0.03); ctx.fillStyle = col; ctx.fillText(s, x, y); ctx.letterSpacing = '0px'; };
  const showAt = V[0] + 0.38, hud = (v) => ss((v - showAt) / 0.18) * (1 - ss((v - down) / 0.25)), nowNo = (v) => { let k = 1; while (k < n && V[k] <= v) k++; return k; };
  const CY = P.counterY ?? 212, notes = (P.notes || []).map((q) => ({ ...q, text: say(q.text), a: q.from == null ? showAt : typeof q.from === 'string' ? V[0] + Number(q.from) : when(q.from), b: q.to > n ? down - 0.25 : when(q.to) }));
  const slow = (P.slow || []).map(say), sticker = P.sticker ? say(P.sticker) : '', banner = (P.banner || []).map(say), slowA = V[n - 1] + (P.slowFrom ?? 2.5), slowB = down - (P.slowTo ?? 0.55);
  const words = (ctx, v) => {
    const a = hud(v);
    if (a > 0) { const k = nowNo(v), w = v - (k === 1 ? showAt : V[k - 1]), pop = 1 + 0.13 * exp(-w * 11); ctx.save(); ctx.globalAlpha = a; inked(ctx, `NO. ${k}`, 540, CY, 84, '#ffffff'); ctx.save(); ctx.translate(540, CY + 90); ctx.scale(pop, pop); inked(ctx, metric(h[k - 1]), 0, 50, 146, '#ffd23f', { edge: 0.13, space: 0.03 }); ctx.restore(); inked(ctx, feet(h[k - 1]), 540, CY + 216, 62, '#ffffff'); ctx.restore(); }
    for (const q of notes) { const f = ss((v - q.a) / 0.2) * (1 - ss((v - q.b) / 0.2)); if (f <= 0) continue; const w = wd(q.text, 44) + 56, y = CY + 246; ctx.save(); ctx.globalAlpha = f; ctx.translate(540, y + 33); ctx.scale(0.9 + 0.1 * f, 0.9 + 0.1 * f); roundRect(ctx, -w / 2, -33, w, 66, 33); ctx.fillStyle = q.gold ? '#ffd23f' : 'rgba(16,24,56,0.86)'; ctx.fill(); ctx.font = '400 44px Lilita'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = q.gold ? '#1b2247' : '#ffffff'; ctx.fillText(q.text, 0, 15); ctx.restore(); }
    for (const q of T) { const f = ss((v - q.from) / 0.18) * (1 - ss((v - q.to + 0.18) / 0.18)); if (f <= 0 || v > down) continue; const b = tagBox(q, v), x = b.x + b.w / 2; ctx.save(); ctx.globalAlpha = f; inked(ctx, q.name, x, b.y + 44, NS, '#ffffff'); inked(ctx, q.size, x, b.y + 95, HS, '#ffd23f'); ctx.restore(); }
    if (a > 0) { const s = clockText(real(v)), x = 58, y = 1450, w = wd(P.clock ?? 'REAL TIME', 34), ww = 146; ctx.save(); ctx.globalAlpha = a; roundRect(ctx, x, y, w + ww + 62, 70, 35); ctx.fillStyle = 'rgba(16,24,56,0.86)'; ctx.fill(); ctx.font = '400 34px Lilita'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#c9d8ff'; ctx.fillText(P.clock ?? 'REAL TIME', x + 28, y + 47); ctx.font = '800 46px Rubik'; ctx.fillStyle = '#ffffff'; ctx.fillText(s, x + 28 + w + 20, y + 51); ctx.restore(); }
    const f = ss((v - slowA) / 0.25) * (1 - ss((v - slowB) / 0.25)); if (f > 0) { ctx.save(); ctx.globalAlpha = f; slow.forEach((s, i) => extruded(ctx, s, 540, 610 + i * 84, { size: i ? 88 : 54, color: i ? '#ffd23f' : '#ffffff', depth: 0.05, outline: 0.13, outlineColor: '#141c3c', spacing: 0.01 })); ctx.restore(); }
    const e = v < 0 ? ss((v + 0.42) / 0.3) : 1 - ss((v - V[0] - 0.12) / 0.25); if (e > 0 && sticker) { const c = camera(v), x = c.x + X[0] * c.S - 0.1 * h[0] * c.S, y = c.y - h[0] * c.S, bx = 676, by = 905 + 5 * sin(v * 5); ctx.save(); ctx.globalAlpha = e; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; for (const [col, lw] of [['#141c3c', 24], ['#ffd23f', 12]]) { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(bx - 40, by + 34); ctx.quadraticCurveTo(x + 34, by + 120, x + 2, y - 34); ctx.moveTo(x - 30, y - 78); ctx.lineTo(x + 2, y - 34); ctx.lineTo(x + 46, y - 66); ctx.stroke(); } extruded(ctx, sticker, bx, by, { size: 128, color: '#ffd23f', depth: 0.06, outline: 0.13, outlineColor: '#141c3c' }); ctx.restore(); }
    const o = v - down - (P.bannerAt ?? 0.6), z = 1 - ss((v - (DUR - CLEAR - 0.12)) / 0.25); if (o > 0 && z > 0) { const p = ss(o / 0.22); banner.forEach((s, i) => { const big = i === 1; ctx.save(); ctx.globalAlpha = p * z; ctx.translate(540, [560, 720, 850][i]); ctx.scale(0.8 + 0.2 * p, 0.8 + 0.2 * p); extruded(ctx, s, 0, 0, { size: P.bannerSize?.[i] ?? (big ? 168 : 88), color: big ? '#ffd23f' : '#ffffff', depth: 0.06, outline: 0.13, outlineColor: '#141c3c', spacing: 0.01 }); ctx.restore(); }); }
  };

  let f = 0, t = 0;
  return {
    get t() { return t; }, get count() { return nowNo(t); }, get countAt() { return -9; }, get climax() { return t >= down - 1e-9 ? down : null; }, get winner() { return ''; }, get note() { return ''; }, events, curves,
    info() { const w = V[n] - V[n - 1]; return { score: 0, line: `${n} dominoes, ${metric(h[0])} to ${metric(last)} (${feet(last)}); real time ${clockText(REAL[n])}, the last fall ${(REAL[n] - REAL[n - 1]).toFixed(1)} s; hits at ${V.map((q, i) => `${i + 1}:${q.toFixed(2)}`).join(' ')} (last ${w.toFixed(1)} s); names ${T.map((q) => `${q.name} ${q.from.toFixed(1)}-${q.to.toFixed(1)}`).join(', ')}` }; },
    step() { f++; t = f / fps; },
    checksum() { const v = real(t); return `${f}|${v.toFixed(5)}|${R.h.map((_, i) => R.angle(i, v).toFixed(4)).join(',')}|${look(t).toFixed(5)}`; },
    boxes(now) {
      const v = now, out = [], put = (kind, text, x, y, w, hh) => out.push({ kind, text, x, y, w, h: hh }), mid = (kind, s, y, z, font, wt, dy = 0.74) => { const w = wd(s, z, font, wt); put(kind, s, 540 - w / 2, y - z * dy, w, z * dy + 2); };
      if (hud(v) > 0.5) { const k = nowNo(v); mid('no', `NO. ${k}`, CY, 84); mid('height', metric(h[k - 1]), CY + 140, 146); mid('feet', feet(h[k - 1]), CY + 216, 62); put('clock', clockText(real(v)), 58, 1450, wd(P.clock ?? 'REAL TIME', 34) + 208, 70); }
      for (const q of notes) if (v > q.a + 0.1 && v < q.b + 0.1) { const w = wd(q.text, 44) + 56; put('note', q.text, 540 - w / 2, CY + 246, w, 66); }
      for (const q of T) if (v > q.from + 0.09 && v < q.to - 0.09 && v < down) { const b = tagBox(q, v); put('name', `${q.name} ${q.size}`, b.x, b.y, b.w, b.h); }
      if (v > slowA + 0.12 && v < slowB + 0.12) slow.forEach((s, i) => mid('slow', s, 610 + i * 84, i ? 88 : 54)); if (sticker && v < V[0] + 0.2) put('size', sticker, 676 - wd(sticker, 128) / 2, 810, wd(sticker, 128), 100);
      if (v > down + (P.bannerAt ?? 0.6) + 0.1 && v < DUR - CLEAR) banner.forEach((s, i) => mid('banner', s, [560, 720, 850][i], P.bannerSize?.[i] ?? (i === 1 ? 168 : 88)));
      return out.map((b) => ({ ...b, x: b.x * K, y: b.y * K, w: b.w * K, h: b.h * K }));
    },
    draw(ctx, { t: v }) {
      ctx.save(); ctx.setTransform(K, 0, 0, K, 0, 0); const again = v > DUR - CLEAR - 0.05; world(ctx, again ? v - DUR : v); storm(ctx, v); ctx.globalAlpha = 1; words(ctx, again && v > DUR - 0.45 ? v - DUR : v); ctx.restore();
    },
  };
}
