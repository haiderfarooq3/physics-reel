// world-jars: a whole split into 100 balls, one glass jar per group, and what happens to the split as the years go by.
// The balls start as a turning Earth, pour into the jars, and hop from jar to jar in the years when the shares change.
// The numbers come from the preset (`years`, `jars[].values`); the sim turns them into whole balls itself:
//  - at every year in `marks` the counts are the shares rounded by largest remainder, so they always add up to 100
//  - in between, one ball moves from the fullest-for-its-share jar to the emptiest once the pair is off by more than `gap`
//    (so balls don't flicker to and fro); a jar only goes past its next mark if its share really does
// Throws are aimed (gravity does the arc, never through glass); the falling, hitting and piling in the jars is simulated.
// A jar that rounds to 0 shows how much of one ball it has. At the end every ball flies home and the Earth turns on, for the loop.
import { RNG } from '../core/rng.js';
import { rgba, mix, clamp, lerp, ease, canvas, shade, roundRect, extruded, fitFont } from '../core/gfx.js';

const TAU = Math.PI * 2, smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };

// ---------- the Earth: coastlines as [lon, lat] on a flat map (no borders), then wrapped round a ball ----------
export const LAND = [
  [[-168, 66], [-156, 71.3], [-141, 69.7], [-128, 70], [-115, 69], [-108, 68], [-95, 68], [-94, 72], [-82, 69.5], [-81, 67], [-87, 64.5], [-94, 61], [-94.5, 58.5], [-88, 56.5], [-82.5, 55.2], [-82, 52.5], [-79.5, 51.5], [-79, 54.5], [-76.5, 57], [-78.5, 60], [-77.5, 62.5], [-73.5, 62.3], [-69.5, 61], [-69.5, 59], [-66, 58.7], [-64.5, 60.3], [-61.5, 57], [-57.5, 54.5], [-55.7, 52.5], [-60, 50.2], [-66, 50.2], [-69, 48.5], [-65, 49.2], [-64.3, 47.8], [-65, 46.5], [-61, 45.5], [-65.5, 43.5], [-67, 45], [-70, 43.7], [-70.5, 41.8], [-74, 40.5], [-75.5, 38], [-76, 35], [-81, 31.5], [-80, 27], [-80.4, 25.3], [-81.8, 26.2], [-82.8, 29], [-84, 30], [-89, 30.2], [-94, 29.5], [-97.3, 27.5], [-97.6, 23], [-96, 19], [-94, 18.2], [-91, 18.6], [-90.3, 21], [-87, 21.5], [-88, 18], [-88.3, 15.8], [-83.3, 15], [-83.7, 11], [-81.5, 9], [-79.5, 9.5], [-77.3, 8.5], [-78.3, 7.5], [-80.5, 7.4], [-83, 8.3], [-85.7, 10], [-87.6, 12.9], [-92, 14.5], [-95, 16], [-99.5, 16.7], [-105.5, 20], [-105.5, 22.5], [-109, 25.7], [-112.5, 30], [-114.7, 31.7], [-112, 28], [-110, 24.3], [-109.5, 23], [-112, 25], [-115, 28], [-117, 32.5], [-120.5, 34.5], [-124, 40], [-124, 46.5], [-123, 49], [-128, 51], [-131, 55], [-136, 58.5], [-140, 60], [-148, 60.5], [-152, 59.5], [-158, 56.5], [-163, 54.8], [-158, 58.5], [-162, 59.5], [-165, 61.5], [-161, 64.3], [-166, 64.5]],
  [[-77.3, 8.5], [-72, 12], [-68, 11.5], [-62, 10.5], [-57, 6], [-51.5, 4], [-50, 0], [-44.5, -2.5], [-38, -3.5], [-35, -6], [-35, -9], [-39, -13], [-39, -17.5], [-41, -22], [-48, -25.5], [-48.7, -28.5], [-53.5, -34], [-57, -36.5], [-57.7, -38], [-62, -39], [-65, -41], [-65, -45], [-67.5, -46.5], [-65.8, -48], [-69, -51], [-68.5, -53], [-66, -55], [-72, -54], [-75.5, -50], [-75, -46], [-73, -41.5], [-73.5, -37], [-71.5, -30], [-70.3, -20], [-76, -14], [-81, -6], [-80, -2.5], [-80, 1], [-77.5, 4], [-77.5, 7]],
  [[-6, 35.8], [3, 37], [10, 37.2], [11, 33.5], [20, 31], [25, 31.8], [32, 31.2], [35, 27], [37, 21], [43, 12], [51, 12], [47, 4], [41, -2], [39, -7], [40.5, -15], [35, -20], [35.5, -24], [32.5, -28], [28, -33], [19.5, -34.8], [17, -29], [14.5, -22], [12, -17], [13.5, -10], [12, -5], [9, -1], [9.5, 4], [4, 6.3], [-4, 5], [-8, 4.4], [-13, 9], [-17, 14.5], [-16.5, 21], [-13, 27.5], [-9.5, 31]],
  [[-9, 37], [-9, 43], [-1.5, 43.5], [-1, 46], [-4.5, 48.5], [2, 51], [8, 54], [8, 57], [10.5, 57.5], [12, 54.5], [20, 55], [24, 59], [30, 60], [22, 60.5], [21.5, 63], [25, 65.5], [17, 61], [16, 56], [12.5, 56], [11, 59], [5.5, 59], [5, 62], [14, 67.5], [25, 71], [31, 70], [41, 67], [33, 66.5], [38, 64], [44, 66], [46, 68], [55, 68.5], [68, 68.5], [68, 73], [73, 71.5], [80, 73.5], [98, 76], [104, 77.5], [113, 74], [128, 72], [140, 72.7], [160, 70], [171, 70], [180, 69], [180, 65.5], [178, 63], [171, 60], [163, 60], [162, 56.5], [156.7, 51], [156, 57], [163, 62], [155, 59.3], [143, 59.3], [135.5, 55], [141, 53], [140.5, 48.5], [132, 43], [128, 39.5], [129.5, 36], [126.5, 34.5], [125, 39.5], [121.5, 39], [122, 37], [119.5, 35], [121.7, 31.5], [120, 26], [114, 22.3], [108.5, 21.5], [105.7, 19], [109, 12.5], [105, 8.7], [102.5, 12], [100, 13.3], [99.5, 9.5], [103.5, 1.5], [100.5, 5.5], [98, 10], [97.5, 16], [94.5, 16], [91.5, 22.5], [87, 21.5], [80, 15.5], [80, 13], [77.5, 8], [73, 17], [72.5, 21], [70, 20.8], [67, 24.8], [61.5, 25], [57, 26.8], [51, 27.8], [48.5, 30], [50.5, 26.5], [51.5, 24.5], [54, 24], [56.3, 26.2], [59.8, 22.5], [55, 17], [45, 12.8], [43, 13], [39, 21], [35, 28], [34.5, 31.5], [36, 36.5], [30, 36.5], [27, 37], [26.5, 39.5], [29, 41], [36, 41.5], [41.5, 41.5], [38, 44.5], [39, 47], [35, 46], [33.5, 44.5], [31, 46.5], [28, 43.5], [28, 41.5], [24, 40.5], [23, 37], [19.5, 41], [13.5, 45.5], [12.5, 44], [18.3, 40], [16, 38], [12, 42], [8.5, 44.3], [3.2, 43], [0, 39.5], [-2, 36.8], [-5.5, 36]],
  [[114, -22], [122, -18], [126, -14], [131, -11.5], [136.5, -12], [136, -15], [140, -17.5], [142.5, -10.7], [146, -19], [153, -25], [153, -31], [150, -37.5], [146, -39], [140.5, -38], [138, -34], [135, -34.8], [131, -31.5], [124, -33], [118, -35], [115, -34], [115.7, -31.5], [113.5, -26]],
  [[-73, 78], [-60, 82], [-35, 83.5], [-20, 80], [-20, 74], [-25, 70], [-40, 65], [-43, 60], [-48, 61], [-53, 66], [-55, 70], [-60, 75.5]],
  [[-62, 66.5], [-68, 63], [-78, 65], [-73, 68], [-80, 70], [-90, 73], [-80, 73.8], [-72, 71.5]], [[-90, 77], [-75, 78], [-65, 82], [-80, 83], [-92, 81]], [[-117, 70], [-105, 69], [-101, 70], [-105, 73], [-117, 73]],
  [[-85, 22], [-80, 23.2], [-74.5, 20.2], [-78, 20]], [[-74.3, 18.5], [-72, 20], [-68.5, 18.6]], [[-5.5, 50], [1.5, 51.3], [0, 53.5], [-2, 56], [-2, 57.7], [-5, 58.6], [-6, 56.5], [-3, 54], [-5, 52]], [[-10, 52], [-6, 52.3], [-6, 55], [-8.5, 55]], [[-24, 65.5], [-14, 66.3], [-14, 64.5], [-20, 63.4]],
  [[130, 31.5], [131, 34], [136, 35.7], [140, 40], [140.5, 43.3], [145, 43.5], [141.8, 39.5], [140.5, 35.5], [135.5, 33.7]], [[80, 9.7], [82, 7], [80.2, 6]], [[95.5, 5.5], [104, -2], [106, -6], [102, -4]], [[105, -6.5], [114, -7.5], [114, -8.5], [106, -7.5]], [[109, 1.5], [117, 7], [119, 1], [116, -4], [110.5, -3]], [[119.5, 0.5], [125, 1.3], [121, -1], [123, -4.5], [120, -5.5]],
  [[131, -1], [138, -1.7], [145, -4.5], [150.5, -10.5], [144, -8], [138, -8.3], [133, -4]], [[120.5, 18.5], [122.3, 18], [121.5, 14], [126, 9], [125, 5.8], [122, 7.5], [120, 14.5]], [[49, -12], [50, -16], [47, -25], [44, -24], [44, -17]], [[144.7, -40.8], [148.3, -41], [147, -43.6]], [[173, -34.5], [178.5, -37.7], [175.3, -41.5], [173.8, -39.2]], [[172.7, -40.5], [174.3, -41.8], [170.7, -45.9], [168, -46.6], [166.5, -45.8]],
  [[-180, -78], [-150, -76], [-120, -73.5], [-100, -72.5], [-75, -73], [-62, -64.5], [-58, -63.5], [-62, -74], [-40, -78], [-20, -73], [0, -70], [40, -68.5], [80, -67.5], [120, -66.5], [150, -68.5], [170, -73], [180, -78], [180, -90], [-180, -90]],
];
function earth(q, seed) { // -> draw(lon): the globe as seen from over that longitude, q px in radius
  const w = 1440, h = 720, flat = canvas(w, h), x = flat.getContext('2d', { willReadFrequently: true }), at = ([lo, la]) => [((lo + 180) / 360) * w, ((90 - la) / 180) * h], r = RNG(seed);
  const land = canvas(w, h), l = land.getContext('2d'), shape = (c, p) => { c.beginPath(); p.forEach((k, i) => (i ? c.lineTo(...at(k)) : c.moveTo(...at(k)))); c.closePath(); c.fill(); };
  const spots = (col, px, list) => { l.save(); l.filter = `blur(${px}px)`; l.fillStyle = col; for (const [lo, la, a, b, rot] of list) { const [u, v] = at([lo, la]); l.beginPath(); l.ellipse(u, v, a * 4, b * 4, rot || 0, 0, TAU); l.fill(); } l.restore(); };
  l.fillStyle = '#5fbb4f'; for (const p of LAND) shape(l, p); l.globalCompositeOperation = 'source-atop';
  spots('#2f8f46', 9, [[-60, -5, 13, 9], [22, 0, 11, 7], [105, 15, 9, 8], [113, 0, 7, 6], [140, -5, 9, 5], [100, 60, 50, 5], [-95, 54, 30, 5], [-83, 36, 8, 8], [30, 58, 18, 5]]);
  spots('#e6c87c', 7, [[5, 23.5, 22, 8.5], [27, 22, 10, 8], [47, 23, 9, 8], [57, 32, 7, 5], [63, 41, 10, 4], [103, 41, 13, 4], [80, 39, 7, 3], [132, -25, 14, 7.5], [-111, 34, 7, 6], [22, -24, 6, 5], [-69, -22, 2.5, 7], [-68, -45, 3, 6]]);
  spots('#f3f9ff', 6, [[-42, 73, 14, 13], [-90, 80, 30, 5], [100, 77, 60, 4], [0, -82, 180, 12]]);
  x.fillStyle = '#1c78e4'; x.fillRect(0, 0, w, h); const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(215,238,255,0.9)'); g.addColorStop(0.09, 'rgba(120,180,240,0.35)'); g.addColorStop(0.3, 'rgba(20,90,205,0.25)'); g.addColorStop(0.5, 'rgba(40,150,255,0.25)'); g.addColorStop(0.75, 'rgba(14,76,180,0.3)'); g.addColorStop(1, 'rgba(230,244,255,1)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.save(); x.filter = 'blur(7px)'; x.globalAlpha = 0.5; x.drawImage(land, 0, 0); x.restore(); x.drawImage(land, 0, 0);
  x.save(); x.filter = 'blur(3px)'; x.strokeStyle = 'rgba(255,255,255,0.6)'; x.lineCap = 'round'; for (let i = 0; i < 26; i++) { const u = r() * w, v = h * (r() < 0.5 ? r.range(0.16, 0.36) : r.range(0.62, 0.84)), L = r.range(40, 120), k = r.range(-14, 14); x.lineWidth = r.range(4, 9); for (const o of [-w, 0, w]) { x.beginPath(); x.moveTo(u + o - L / 2, v); x.quadraticCurveTo(u + o, v + k, u + o + L / 2, v + k * 0.4); x.stroke(); } } x.restore();
  const T = x.getImageData(0, 0, w, h).data, n = q * 2, out = canvas(n, n), o = out.getContext('2d'), img = o.createImageData(n, n), U = new Float32Array(n * n), V = new Int32Array(n * n), S = new Float32Array(n * n), tilt = (16 * Math.PI) / 180, ct = Math.cos(tilt), st = Math.sin(tilt);
  for (let j = 0, p = 0; j < n; j++) for (let i = 0; i < n; i++, p++) { const a = (i + 0.5 - q) / q, b = (j + 0.5 - q) / q, d = a * a + b * b; if (d >= 1) { V[p] = -1; continue; } const z = Math.sqrt(1 - d), lat = Math.asin(clamp(-b * ct + z * st, -1, 1)), lon = Math.atan2(a, z * ct + b * st); U[p] = (lon / TAU) * w; V[p] = clamp(Math.floor((0.5 - lat / Math.PI) * h), 0, h - 1) * w; S[p] = clamp(0.44 + 0.86 * Math.max(0, -0.42 * a - 0.46 * b + 0.78 * z), 0, 1.24); }
  let last = null;
  return { q, at(lon) { if (lon === last) return out; last = lon; const s = ((lon + 180) / 360) * w + 4 * w, D = img.data; for (let p = 0, k = 0; p < V.length; p++, k += 4) { if (V[p] < 0) continue; const c = (V[p] + (Math.floor(U[p] + s) % w)) * 4, f = S[p]; D[k] = T[c] * f; D[k + 1] = T[c + 1] * f; D[k + 2] = T[c + 2] * f; D[k + 3] = 255; } o.putImageData(img, 0, 0); return out; } };
}

// n equal discs pressed into one round heap by a ring that closes in on them: [x, y] in disc radii
function heap(n) {
  const end = Math.sqrt(n / 0.792), p = Array.from({ length: n }, (_, i) => { const a = i * 2.399963, d = (end * 1.12 - 1) * Math.sqrt((i + 0.5) / n); return [Math.cos(a) * d, Math.sin(a) * d]; });
  for (let k = 0; k < 900; k++) {
    const R = lerp(end * 1.12, end, clamp(k / 650)) - 1;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const dx = p[j][0] - p[i][0], dy = p[j][1] - p[i][1], d2 = dx * dx + dy * dy; if (d2 < 4.0001 && d2 > 0) { const d = Math.sqrt(d2), q = (2 - d) / d / 2; p[i][0] -= dx * q; p[i][1] -= dy * q; p[j][0] += dx * q; p[j][1] += dy * q; } }
    for (const q of p) { const d = Math.hypot(q[0], q[1]); if (d > R) { q[0] *= R / d; q[1] *= R / d; } }
  }
  return p;
}

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {}, K = W / 1080, rng = RNG(preset.seed ?? 1), SUB = P.substeps ?? 16, H1 = 1 / fps / SUB;
  const N = P.balls ?? 100, r = (P.r ?? 19.5) * K, G = (P.gravity ?? 2200) * K, zoom = P.zoom ?? 1.48, hw = ((P.inner ?? 136) / 2) * K, floor = (P.floor ?? 1330) * K, wall = 4 * K;
  const Y = P.years, J = P.jars.map((j, i) => ({ ...j, i, x: ((P.left ?? 108) + i * (P.pitch ?? 152)) * K, list: [], n: 0, popT: -9, seen: [] }));

  // ---------- shares -> whole balls -> hops ----------
  const val = (j, y) => { let k = 0; while (k < Y.length - 2 && y > Y[k + 1]) k++; return lerp(j.values[k], j.values[k + 1], clamp((y - Y[k]) / (Y[k + 1] - Y[k]))); };
  const total = (y) => J.reduce((s, j) => s + val(j, y), 0), share = (y) => { const T = total(y); return J.map((j) => (val(j, y) / T) * N); };
  const whole = (s) => { const c = s.map(Math.floor), left = N - c.reduce((a, b) => a + b, 0); s.map((v, i) => [v - c[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, left).forEach(([, i]) => c[i]++); return c; };
  const marks = P.marks, at = marks.map((y) => whole(share(y))), gap = P.gap ?? 1.2, most = at[0].slice(), runs = P.runs.map(([t0, t1], i) => ({ t0, t1, y0: marks[i], y1: marks[i + 1] }));
  const RAMP = 0.1, prog = (u) => { u = clamp(u); const v = 1 / (1 - RAMP); return u < RAMP ? (v * u * u) / (2 * RAMP) : u > 1 - RAMP ? 1 - (v * (1 - u) * (1 - u)) / (2 * RAMP) : v * (u - RAMP / 2); };
  const yearAt = (t) => { let y = marks[0]; for (const q of runs) if (t >= q.t0) y = lerp(q.y0, q.y1, prog((t - q.t0) / (q.t1 - q.t0))); return y; };
  const timeOf = (q, y) => { let a = q.t0, b = q.t1; for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (lerp(q.y0, q.y1, prog((m - q.t0) / (q.t1 - q.t0))) < y) a = m; else b = m; } return b; };
  const hops = []; runs.forEach((q, m) => {
    const c = at[m].slice(), end = at[m + 1], move = (y, a, b) => { c[a]--; c[b]++; most[b] = Math.max(most[b], c[b]); hops.push({ y, a, b, run: m, ca: c[a] + 1, cb: c[b] - 1 }); };
    for (let y = q.y0 + 1; y <= q.y1; y++) for (;;) {
      const d = share(y).map((v, i) => v - c[i]); let a = -1, b = -1;
      d.forEach((v, i) => { if (c[i] > 0 && (c[i] > end[i] || -v > 0.75) && (a < 0 || v < d[a])) a = i; if ((c[i] < end[i] || v > 0.75) && (b < 0 || v > d[b])) b = i; });
      if (a < 0 || b < 0 || a === b || d[b] - d[a] <= gap) break; move(y, a, b);
    }
    for (;;) { const a = c.findIndex((v, i) => v > end[i]), b = c.findIndex((v, i) => v < end[i]); if (a < 0 || b < 0) break; move(q.y1, a, b); } // exact at the mark
  });
  const pileH = (n) => (n <= 0 ? 0 : (Math.ceil(n / 3) - 1) * r * 1.76 + 2 * r);
  for (const j of J) { j.h = Math.max(pileH(most[j.i]) * 1.02 + 52 * K, 112 * K); j.rim = floor - j.h; j.pitch = (P.pitches || [293.66, 369.99, 440, 493.88, 587.33, 880])[j.i % 6]; }

  // ---------- one throw: up with gravity, over every rim on the way, down into the jar ----------
  function arc(x0, y0, x1, to, from) {
    const a = from ? Math.min(from.i, to.i) : to.i, b = from ? Math.max(from.i, to.i) : to.i, over = J.slice(a, b + 1), clear = Math.min(...over.map((j) => j.rim)) - r - 8 * K, dist = Math.abs(x1 - x0);
    const apex = Math.min(clear - (44 * K + (from ? 0.26 : 0.13) * dist), y0 - (from ? 50 : 30) * K), v0 = Math.sqrt(2 * G * (y0 - apex)), up = v0 / G, when = (y, s) => up + s * Math.sqrt(Math.max(0, (2 * (y - apex)) / G)), own = to.rim - r - 6 * K, th = when(to.rim + r * 0.6, 1);
    const p = { x0, y0, x1, v0, th, apex, y: (t) => y0 - v0 * t + (G * t * t) / 2 };
    const opts = !from ? [[0, when(own, 1), 1]] : [[when(from.rim - r - 6 * K, -1), when(own, 1), 0.45], [when(from.rim - r - 6 * K, -1), when(clear, 1), 0.3], [when(clear, -1), when(own, 1), 0.3], [when(clear, -1), when(clear, 1), 0]];
    for (const [t0, t1, k] of opts) {
      p.x = (t) => { const u = clamp((t - t0) / (t1 - t0)); return lerp(x0, x1, k * u + (1 - k) * smooth(u)); };
      let ok = true; if (from) for (let t = 0; t <= th && ok; t += 0.008) { const x = p.x(t), y = p.y(t); for (const j of over) for (const s of [-1, 1]) if (y > j.rim - r - 2 * K && Math.abs(x - (j.x + s * (hw + wall / 2))) < r + 1 * K) ok = false; }
      if (ok) break;
    }
    return p;
  }
  // how long a hop takes from the launch to the landing, from the size of the two piles
  for (const h of hops) { const A = J[h.a], B = J[h.b], p = arc(A.x, floor - pileH(h.ca) + r, B.x, B, A), fall = floor - pileH(h.cb + 1) + r; h.dur = p.v0 / G + Math.sqrt((2 * (fall - p.apex)) / G); }
  { const lastA = {}; for (const h of hops) { const q = runs[h.run]; h.t = Math.max(q.t0 + 0.05, timeOf(q, h.y) - h.dur, (lastA[h.a] ?? -9) + 0.14); lastA[h.a] = h.t; } hops.sort((a, b) => a.t - b.t || a.a - b.a); }

  // ---------- the balls ----------
  const slots = heap(N), Rg = Math.max(...slots.map(([a, b]) => Math.hypot(a, b))) + 1, [gx, gy] = (P.globe || [690, 672]).map((v) => v * K), z = zoom * r;
  const order = slots.map((s, i) => [Math.hypot(s[0], s[1]) + rng.range(-1.6, 1.6) + s[1] * 0.12, i]).sort((a, b) => b[0] - a[0]).map((q) => q[1]); // the outer ones go first
  const seats = []; { const c = at[0], got = c.map(() => 0), ph = c.map(() => rng.range(0.15, 0.85)); for (let k = 0; k < N; k++) { let best = -1, bv = -9; c.forEach((n, i) => { if (got[i] >= n) return; const v = ((k + 1) * n) / N - got[i] - ph[i]; if (v > bv) { bv = v; best = i; } }); got[best]++; seats.push(best); } }
  const [p0, p1] = P.pour || [0.95, 3.45], B = slots.map((s, i) => ({ i, slot: s, mode: 0, x: 0, y: 0, vx: 0, vy: 0, from: null, jar: null, landed: false, t0: 0 }));
  const pour = order.map((i, k) => ({ i, t: +(p0 + (p1 - p0) * Math.pow(k / (N - 1), 0.92)).toFixed(4), to: seats[k] }));
  const tEnd = runs[runs.length - 1].t1, Tc = tEnd + (P.settle ?? 0.4), tG = Tc + (P.gather ?? 3.15), total_ = Tc + (preset.tail ?? 4.5), home = 0.8, spread = Math.max(0.1, total_ - (preset.end?.loop ?? 0) - 0.3 - tG - home);
  const loopT = (now) => (now < tG ? now : now - total_), lon = (now) => (P.lon ?? 24) - (P.spin ?? 26) * loopT(now), bob = (now) => Math.sin(loopT(now) * 2.1) * 7 * K; // the same Earth at the end as on frame 0
  const seat = (b, now) => [gx + b.slot[0] * z, gy + bob(now) + b.slot[1] * z];

  const events = [], curves = { sweep: [] }; let t = 0, nPour = 0, nHop = 0, climax = null, gone = false, stops = runs.map(() => false), stopped0 = false;
  const put = (at2, type, o) => events.push({ t: +at2.toFixed(4), type, ...o }), px = (x) => +(x / W).toFixed(3);

  // ---------- the piles: position-based, 16 small steps a frame ----------
  const D2 = 4 * r * r, SOFT = 1.6 * K, CAP = Math.sqrt(2 * G * 900 * K);
  function hit(b, v, now) { if (b.landed) return; b.landed = true; const j = b.jar; j.n++; j.popT = now; put(now, 'in', { jar: j.id, f: j.pitch, v: +(clamp(v / CAP + 0.25, 0, 1) * (now < runs[0].t0 ? 0.42 : 1)).toFixed(3), x: px(j.x) }); if (j.first && j.n === 1 && now > runs[0].t0) { j.firstT = now; put(now + 0.12, 'first', { x: px(j.x) }); } }
  function solve(now) {
    for (const j of J) {
      const L = j.list; if (!L.length) continue; for (const b of L) { b.px = b.x; b.py = b.y; b.vy += G * H1; b.ux = b.vx; b.uy = b.vy; b.x += b.vx * H1; b.y += b.vy * H1; b.c = 0; }
      const xl = j.x - hw + r, xr = j.x + hw - r, yf = floor - r, hits = [];
      for (let k = 0; k < 4; k++) {
        for (let i = 0; i < L.length; i++) for (let m = i + 1; m < L.length; m++) { const a = L[i], b = L[m], dy = b.y - a.y; if (dy > 2 * r || dy < -2 * r) continue; const dx = b.x - a.x, d2 = dx * dx + dy * dy; if (d2 >= D2 || d2 === 0) continue; const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, s = Math.min((2 * r - d) / 2, SOFT); a.x -= nx * s; a.y -= ny * s; b.x += nx * s; b.y += ny * s; if (!k) hits.push([a, b, nx, ny]); }
        for (const b of L) { if (b.x < xl) { b.x = xl; if (!k) hits.push([b, null, -1, 0]); } else if (b.x > xr) { b.x = xr; if (!k) hits.push([b, null, 1, 0]); } if (b.y > yf) { b.y = yf; if (!k) hits.push([b, null, 0, 1]); } }
      }
      for (const b of L) { b.vx = (b.x - b.px) / H1; b.vy = (b.y - b.py) / H1; }
      for (const [a, b, nx, ny] of hits) { // give back a little of a hard hit, and count a ball once it lies on the pile or the floor
        const was = (a.ux - (b ? b.ux : 0)) * nx + (a.uy - (b ? b.uy : 0)) * ny, is = (a.vx - (b ? b.vx : 0)) * nx + (a.vy - (b ? b.vy : 0)) * ny;
        const want = was > 60 * K ? -(b ? 0.22 : ny ? 0.34 : 0.3) * was : 0, dv = is > want && want < 0 ? want - is : is < want - 30 * K ? want - 30 * K - is : 0; // never more push than that: two balls that enter on top of each other part gently
        if (dv) { const q = b ? dv / 2 : dv; a.vx += q * nx; a.vy += q * ny; if (b) { b.vx -= q * nx; b.vy -= q * ny; } }
        a.c = b ? b.c || 1 : 1; if (b) b.c = 1; if (b ? b.landed || a.landed : ny > 0) { hit(a, was, now); if (b) hit(b, was, now); }
      }
      for (const b of L) if (b.c) { const f = 1 - 5 * H1; b.vx *= f; if (b.vy > -40 * K) b.vy *= f; }
    }
  }
  const pathOf = (b, now) => { const u = now - b.t0; return [b.p.x(u), b.p.y(u)]; };
  function throwBall(b, now, to, from) { b.t0 = now; b.from = from || null; b.jar = to; b.mode = 1; b.landed = false; b.p = arc(b.x, b.y, to.x + rng.range(-1, 1) * (hw - r - 8 * K), to, from); }

  // the gather: up and out of the jar, then a curve to the old place in the Earth
  const back = (b, now) => { const u = ease.inOut((now - b.t0) / home), a = 1 - u, [sx, sy] = seat(b, now), top = Math.min(b.jar.rim - 60 * K, b.y0 - 60 * K), c = [3 * a * a * u, 3 * a * u * u, u * u * u, a * a * a]; return [c[3] * b.x0 + c[0] * b.x0 + c[1] * lerp(b.x0, sx, 0.55) + c[2] * sx, c[3] * b.y0 + c[0] * top + c[1] * Math.min(top, sy) + c[2] * sy, u]; };

  // ---------- pictures ----------
  let art = null;
  function pictures() {
    if (art) return art; const s = Math.ceil(r * 2.4) * 2, gloss = (dark) => { const c = canvas(s, s), x = c.getContext('2d'), m = s / 2, q = m - 2; x.beginPath(); x.arc(m, m, q, 0, TAU); x.clip(); const g = x.createRadialGradient(m - q * 0.34, m - q * 0.4, q * 0.04, m, m, q * 1.04); g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.17, 'rgba(255,255,255,0.5)'); g.addColorStop(0.42, 'rgba(255,255,255,0.02)'); g.addColorStop(0.78, `rgba(0,0,20,${dark * 0.35})`); g.addColorStop(1, `rgba(0,0,20,${dark})`); x.fillStyle = g; x.fillRect(0, 0, s, s); return c; }, shine = gloss(0.62);
    const balls = J.map((j) => { const c = canvas(s, s), x = c.getContext('2d'); x.fillStyle = rgba(j.color); x.beginPath(); x.arc(s / 2, s / 2, s / 2 - 2, 0, TAU); x.fill(); x.drawImage(shine, 0, 0); return c; });
    const jars = J.map((j) => { // two layers of glass, one behind the balls and one in front
      const pad = 30 * K, w = 2 * (hw + wall) + pad * 2, h = j.h + 12 * K + pad * 2, x0 = pad, x1 = w - pad, y0 = pad, y1 = pad + j.h + 9 * K, R = 17 * K, mk = () => { const c = canvas(w, h); return [c, c.getContext('2d')]; }, body = (x) => { x.beginPath(); x.moveTo(x0, y0); x.lineTo(x0, y1 - R); x.arcTo(x0, y1, x0 + R, y1, R); x.lineTo(x1 - R, y1); x.arcTo(x1, y1, x1, y1 - R, R); x.lineTo(x1, y0); }, ring = (x, a0, a1) => { x.beginPath(); x.ellipse(w / 2, y0, (x1 - x0) / 2 + 2 * K, 8.5 * K, 0, a0, a1); x.stroke(); };
      const [bc, b] = mk(), g = b.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, rgba(j.color, 0.05)); g.addColorStop(1, rgba(j.color, 0.2)); body(b); b.fillStyle = g; b.fill(); const e = b.createLinearGradient(x0, 0, x1, 0); e.addColorStop(0, 'rgba(255,255,255,0.2)'); e.addColorStop(0.13, 'rgba(255,255,255,0.03)'); e.addColorStop(0.87, 'rgba(255,255,255,0.03)'); e.addColorStop(1, 'rgba(255,255,255,0.17)'); b.fillStyle = e; b.fill(); b.strokeStyle = 'rgba(225,235,255,0.42)'; b.lineWidth = 4 * K; ring(b, Math.PI, TAU);
      const [fc, f] = mk(); body(f); f.strokeStyle = rgba(j.color, 0.4); f.lineWidth = 9 * K; f.stroke(); body(f); f.strokeStyle = 'rgba(235,242,255,0.86)'; f.lineWidth = 3.4 * K; f.stroke(); f.strokeStyle = 'rgba(255,255,255,0.95)'; f.lineWidth = 5 * K; ring(f, 0, Math.PI);
      const v = f.createLinearGradient(0, y0, 0, y1); v.addColorStop(0, 'rgba(255,255,255,0.5)'); v.addColorStop(0.75, 'rgba(255,255,255,0.12)'); v.addColorStop(1, 'rgba(255,255,255,0)'); f.fillStyle = v; roundRect(f, x0 + 11 * K, y0 + 22 * K, 8 * K, (y1 - y0) * 0.78, 4 * K); f.fill(); f.globalAlpha = 0.45; roundRect(f, x1 - 15 * K, y0 + 22 * K, 4 * K, (y1 - y0) * 0.6, 2 * K); f.fill();
      return { back: bc, front: fc, pad };
    });
    return (art = { shine, balls, jars, globe: earth(Math.round(Rg * z), (preset.seed ?? 1) * 31 + 7) });
  }
  const sprite = (ctx, pic, x, y, q) => { q *= pic.width / (pic.width - 4); ctx.drawImage(pic, x - q, y - q, q * 2, q * 2); };
  const earthy = (b, now) => (b.mode === 0 ? 1 : b.mode === 3 ? smooth((now - b.t0 - home * 0.42) / (home * 0.45)) : b.mode === 1 && !b.from ? 1 - smooth((now - b.t0 - 0.1) / 0.36) : 0);
  function ball(ctx, b, now, x, y, q) {
    const A = pictures(), e = earthy(b, now); if (e < 1) { if (b.mode === 1 && b.from) { const u = smooth(((now - b.t0) / b.p.th - 0.3) / 0.4); sprite(ctx, A.balls[b.from.i], x, y, q); if (u > 0) { ctx.globalAlpha = u; sprite(ctx, A.balls[b.jar.i], x, y, q); ctx.globalAlpha = 1; } } else if (b.jar) sprite(ctx, A.balls[b.jar.i], x, y, q); }
    if (e > 0) { const k = q / z, R = A.globe.q; ctx.save(); ctx.globalAlpha = e; ctx.beginPath(); ctx.arc(x, y, q - 0.7 * K, 0, TAU); ctx.clip(); ctx.drawImage(A.globe.at(lon(now)), x - b.slot[0] * z * k - R * k, y - b.slot[1] * z * k - R * k, 2 * R * k, 2 * R * k); ctx.restore(); ctx.globalAlpha = 0.62 * e; sprite(ctx, A.shine, x, y, q); ctx.globalAlpha = 1; }
  }

  const noteOf = (dir) => { const a = at[0], b = at[at.length - 1], d = b.map((v, k) => (v - a[k]) * dir), i = d.indexOf(Math.max(...d)); return `${J[i].name.join(' ')}: ${a[i]} TO ${b[i]} BALLS`; }; // the jar that changes most, up (1) or down (-1)

  // ---------- words ----------
  let meter = null; const M = () => (meter = meter || canvas(4, 4).getContext('2d')), width = (s, size, fam = 'Lilita', w = 400) => { M().font = `${w} ${size}px ${fam}`; return M().measureText(s).width; };
  const words = (ctx, s, x, y, size, col, a = 1, fam = 'Lilita', w = 400) => { if (a <= 0) return; ctx.save(); ctx.globalAlpha = a; ctx.font = `${w} ${size}px ${fam}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.2; ctx.strokeStyle = 'rgba(3,6,22,0.94)'; ctx.strokeText(s, x, y); ctx.fillStyle = rgba(col); ctx.fillText(s, x, y); ctx.restore(); };
  const sum = P.total || '{total} BILLION PEOPLE', cx = (P.right ?? 690) * K, rowY = floor + 68 * K, nameY = floor + 124 * K, soon = (now) => yearAt(now) > marks[1] + 0.5, fill = (s, now) => s.replace('{ball}', Math.round(total(yearAt(now)) / N / 1000)).replace('{total}', (total(yearAt(now)) / 1e6).toFixed(1));
  const during = (list, now) => { const c = (list || []).find((q) => now >= q[0] && now < q[1]); return c ? { c, a: clamp((now - c[0]) / 0.2 + (c[0] === 0 ? 1 : 0)) * clamp((c[1] - now) / 0.2) } : null; };
  const lineNow = (now) => { const l = during(P.lines, now); if (!l) return null; const k = climax == null ? 1 : clamp(1 - (now - climax) / Math.max(0.1, preset.end?.delay ?? 0.35)); if (k <= 0) return null; const f = fitFont(M(), l.c[2], 'Lilita', 400, (P.lineSize ?? 92) * K, W * 0.86, 0.02); return { text: l.c[2], a: l.a * k, ...f, y: (P.lineY ?? 312) * K, pop: ease.back((now - l.c[0]) / 0.32 + (l.c[0] === 0 ? 1 : 0)) }; };
  const second = (now) => { if (!P.second || climax == null) return null; const u = now - Tc - (preset.end?.delay ?? 0.15) - 0.45, a = clamp(u / 0.12) * (1 - clamp((now - tG) / 0.25)); return a > 0 ? { a, k: ease.back(u / 0.38), y: (P.secondY ?? 376) * K, ...fitFont(M(), noteOf(-1), 'Lilita', 400, (P.secondSize ?? 82) * K, W * 0.86, 0.02) } : null; };
  const showYear = (now) => clamp((now - p1 - 0.05) / 0.3) * (1 - clamp((now - tG) / 0.25));
  const tag = (now) => { const y = yearAt(now); return y < marks[1] - 0.5 ? null : soon(now) ? { text: P.tags?.soon || 'PROJECTION', col: pal.soon || '#7fe3ff' } : { text: P.tags?.today || 'TODAY', col: pal.accent || '#ffd23f' }; };
  const notes = (now) => J.flatMap((j) => { if (!j.empty) return []; const y = Math.min(j.rim, J[j.i - 1]?.rim ?? j.rim) - 46 * K; if (j.firstT != null) { const a = clamp((now - j.firstT) / 0.12) * clamp((j.firstT + 2.3 - now) / 0.25); return a > 0 ? [{ j, text: j.first, a, y, hot: true }] : []; } if (j.n > 0) return []; const m = now >= runs[0].t1 - 0.1 ? 1 : 0, a = m ? clamp((now - runs[0].t1) / 0.25) * clamp((runs[1].t0 + 0.2 - now) / 0.25) : clamp((now - p1 - 0.7) / 0.25) * clamp((runs[0].t0 + 0.2 - now) / 0.25); return a > 0 ? [{ j, text: j.empty[Math.min(m, j.empty.length - 1)], a, y }] : []; });
  const noteS = 36 * K, noteX = (n) => Math.min(n.j.x, 922 * K - width(n.text, noteS) / 2), names = (j) => { const n = j.name.length, s = Math.min(...j.name.map((q) => { const want = (n > 1 ? 31 : 39) * K, w = width(q, want), mx = 140 * K; return w > mx ? (want * mx) / w : want; })); return j.name.map((text, k) => ({ text, s, y: n > 1 ? nameY - 3 * K + k * 30 * K : nameY + 3 * K })); };
  const yearS = 190 * K, yearY = 556 * K, totalY = 690 * K, capY = 764 * K, capS = 40 * K, tagS = 38 * K, tagY = 434 * K, numS = 75 * K, totalS = 60 * K, srcS = 26 * K, srcY = 850 * K;

  return {
    get t() { return t; }, get count() { return J.reduce((s, j) => s + j.n, 0); }, get countAt() { return -9; }, get climax() { return climax; },
    get winner() { return noteOf(1); }, get note() { return noteOf(-1); },
    events, curves,
    info() { return { score: 0, line: marks.map((y, i) => `${y}: ${at[i].join(' ')}`).join(' | ') + ` | hops ${hops.length}: ` + hops.map((h) => `${h.y} ${J[h.a].id}>${J[h.b].id}`).join(', ') }; },
    step() {
      for (let k = 0; k < SUB; k++) {
        const now = t + k * H1;
        while (nPour < pour.length && pour[nPour].t <= now) { const q = pour[nPour++], b = B[q.i]; [b.x, b.y] = seat(b, now); throwBall(b, now, J[q.to]); if (nPour === 1) put(now, 'burst', { x: px(gx) }); }
        while (nHop < hops.length && hops[nHop].t <= now) { const h = hops[nHop], A = J[h.a], T = J[h.b], s = Math.sign(T.x - A.x); let best = null, bv = 1e9; for (const b of A.list) { const v = b.y - s * (b.x - A.x) * 0.12 + (b.landed ? 0 : 1e6); if (v < bv) { bv = v; best = b; } } if (!best || !best.landed) { h.t = now + 0.08; break; } nHop++; A.list.splice(A.list.indexOf(best), 1); A.n--; A.popT = now; throwBall(best, now, T, A); put(now, 'hop', { f: A.pitch, x: px(A.x) }); }
        if (!gone && now >= tG) { gone = true; for (const j of J) { const L = j.list.slice().sort((a, b) => a.y - b.y); L.forEach((b, i) => { b.mode = 3; b.x0 = b.x; b.y0 = b.y; b.t0 = tG + (i / Math.max(20, L.length)) * spread * 0.96 + (b.i % 5) * 0.008; }); j.list = []; } put(now, 'gather', { x: px(gx) }); }
        for (const b of B) if (b.mode === 1 && now - b.t0 >= b.p.th) { const u = now - b.t0; [b.x, b.y] = pathOf(b, now); b.vx = clamp((b.p.x(u) - b.p.x(u - 0.004)) / 0.004, -420 * K, 420 * K); b.vy = -b.p.v0 + G * u; b.mode = 2; b.jar.list.push(b); }
        solve(now);
      }
      t = Math.round((t + 1 / fps) * 1e6) / 1e6;
      if (!stopped0 && t >= p1 + 0.95) { stopped0 = true; put(t, 'stop', { n: 0, x: 0.5 }); J.forEach((j) => j.seen.push(j.n)); }
      runs.forEach((q, i) => { if (!stops[i] && t >= q.t1) { stops[i] = true; if (i < runs.length - 1) put(t, 'stop', { n: i + 1, x: 0.5 }); J.forEach((j) => j.seen.push(at[i + 1][j.i])); } });
      if (climax == null && t >= Tc) { climax = Tc; put(Tc, 'climax', { x: 0.5 }); }
      const w = (c, a, b) => { const u = (t - c) / (t < c ? a : b); return Math.exp(-u * u * 2); }; let s = 0; for (const q of runs) s = Math.max(s, w(q.t0 + 0.25, 0.3, 0.8), t > q.t0 && t < q.t1 ? 0.3 : 0); s = Math.max(s, w(p0 + 0.1, 0.2, 0.9) * 0.8, w(tG + 0.35, 0.35, 0.6)); curves.sweep.push(+s.toFixed(4));
    },
    checksum() { return B.map((b) => `${b.mode}:${b.x.toFixed(4)}:${b.y.toFixed(4)}`).join(',') + `|${J.map((j) => j.n).join(',')}|${t.toFixed(6)}`; },
    boxes(now) {
      const out = [], add = (kind, text, x, y, size, fam, w) => { const q = width(text, size, fam, w); out.push({ kind, text, x: x - q / 2, y: y - size * 0.42, w: q, h: size * 0.84 }); };
      const l = lineNow(now); if (l && l.a > 0.5) out.push({ kind: 'line', text: l.text, x: W / 2 - l.w / 2, y: l.y - l.size * 0.8, w: l.w, h: l.size * 1.08 }); const q = second(now); if (q && q.a > 0.5) out.push({ kind: 'banner', text: noteOf(-1), x: W / 2 - q.w / 2, y: q.y - q.size * 0.8, w: q.w, h: q.size * 1.05 });
      if (showYear(now) > 0.5) { add('year', String(Math.floor(yearAt(now) + 1e-6)), cx, yearY, yearS, 'Rubik', 800); add('total', fill(sum, now), cx, totalY, totalS); if (P.source) add('source', P.source, cx, srcY, srcS); const g = tag(now); if (g) add('tag', g.text, cx, tagY, tagS); }
      const c = during(P.captions, now); if (c && c.a > 0.5) c.c.slice(2).forEach((s, k) => add('caption', fill(s, now), cx, capY + k * 44 * K, capS));
      for (const j of J) { add('count', now < p0 || now > tG + 0.5 ? '?' : String(j.n), j.x, rowY, numS, 'Rubik', 800); for (const n of names(j)) add('name', n.text, j.x, n.y, n.s); } for (const n of notes(now)) if (n.a > 0.5) add('note', n.text, noteX(n), n.y, noteS);
      return out;
    },
    draw(ctx, { t: now }) {
      const A = pictures(), some = B.filter((b) => earthy(b, now) > 0).length / N;
      // the glow of the air round the Earth
      if (some > 0) { const y = gy + bob(now), R = Rg * z, g = ctx.createRadialGradient(gx, y, R * 0.8, gx, y, R * 1.28); g.addColorStop(0, rgba('#6fc0ff', 0.55 * some)); g.addColorStop(0.35, rgba('#4a9bff', 0.2 * some)); g.addColorStop(1, rgba('#4a9bff', 0)); ctx.fillStyle = g; ctx.fillRect(gx - R * 1.3, y - R * 1.3, R * 2.6, R * 2.6); const k = B.filter((b) => b.mode === 0 || (b.mode === 3 && now >= b.t0 + home)).length / N; if (k > 0.5 || now < p0) { ctx.fillStyle = rgba('#0a2a66', 0.9 * clamp((k - 0.5) * 2)); ctx.beginPath(); ctx.arc(gx, y, R - 6 * K, 0, TAU); ctx.fill(); } }
      // the shelf
      const sy = floor + 9 * K, sg = ctx.createLinearGradient(0, sy, 0, sy + 16 * K); sg.addColorStop(0, '#8fa4f0'); sg.addColorStop(0.22, '#4b5fb4'); sg.addColorStop(1, '#1a2558'); ctx.fillStyle = sg; roundRect(ctx, 14 * K, sy, 948 * K, 15 * K, 7 * K); ctx.fill();
      J.forEach((j, i) => { const g = ctx.createRadialGradient(j.x, sy, 0, j.x, sy, hw * 1.5); g.addColorStop(0, rgba(j.color, 0.28)); g.addColorStop(1, rgba(j.color, 0)); ctx.fillStyle = g; ctx.fillRect(j.x - hw * 1.1, sy - 20 * K, hw * 2.2, 90 * K); const p = A.jars[i]; ctx.drawImage(p.back, j.x - hw - wall - p.pad, j.rim - p.pad); });
      // a jar with no whole ball: how much of one it has
      for (const j of J) if (j.empty && !j.n && now > 0) { const s = clamp(share(yearAt(now))[j.i]), a = clamp((now - p1 - 0.5) / 0.4) * (gone ? 0 : 1); if (a > 0) { const y = floor - r, h = y + r - 2 * r * s; ctx.save(); ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(j.x, y, r - 1 * K, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fill(); ctx.save(); ctx.clip(); ctx.fillStyle = rgba(j.color, 0.95); ctx.fillRect(j.x - r, h, 2 * r, 2 * r); ctx.restore(); ctx.setLineDash([6 * K, 5 * K]); ctx.lineWidth = 2.6 * K; ctx.strokeStyle = rgba(mix(j.color, '#ffffff', 0.5)); ctx.stroke(); ctx.restore(); } }
      // balls in the jars, then the glass in front of them, then the ones in the air
      const air = []; for (const b of B) { if (b.mode === 2) ball(ctx, b, now, b.x, b.y, r); else if (b.mode === 1 && now >= b.t0) { const [x, y] = pathOf(b, now), inside = b.from ? (y > b.from.rim && Math.abs(x - b.from.x) < hw) || (y > b.jar.rim && Math.abs(x - b.jar.x) < hw) : y > b.jar.rim; (inside ? ball(ctx, b, now, x, y, r) : air.push([b, x, y, b.from ? r : lerp(z, r, smooth((now - b.t0) / b.p.th))])); } else if (b.mode === 3) { const [x, y, u] = back(b, Math.max(b.t0, now)); if (u < 0.03) ball(ctx, b, now, x, y, r); else air.push([b, x, y, lerp(r, z, smooth((u - 0.3) / 0.7))]); } else { const [x, y] = seat(b, now), s = 2.4 * K * smooth((now - p0 + 0.45) / 0.5); air.push([b, x + s * Math.sin(now * 71 + b.i * 2.4), y + s * Math.cos(now * 83 + b.i * 1.7), z]); } }
      J.forEach((j, i) => { const p = A.jars[i], x = j.x - hw - wall - p.pad, hot = now > runs[0].t0 && !gone ? Math.exp(-Math.max(0, now - j.popT) * 5) : 0; ctx.drawImage(p.front, x, j.rim - p.pad); if (hot > 0.03) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.75 * hot; ctx.drawImage(p.front, x, j.rim - p.pad); ctx.restore(); } });
      for (const [b, x, y, q] of air) if (b.mode === 1) { // a short tail
        const n = b.from ? 14 : 8, u = now - b.t0; for (let k = n; k > 0; k--) { const v = u - k * 0.013; if (v < 0) continue; const X = b.p.x(v), Yy = b.p.y(v); ctx.fillStyle = rgba(b.from && u / b.p.th < 0.5 ? b.from.color : b.jar.color, (b.from ? 0.36 : 0.18) * (1 - k / (n + 1))); ctx.beginPath(); ctx.arc(X, Yy, q * (1 - (0.6 * k) / n), 0, TAU); ctx.fill(); }
      }
      for (const [b, x, y, q] of air) ball(ctx, b, now, x, y, q);
      // where the pile stood at the earlier marks, like a child's height on a door frame
      J.forEach((j) => { if (gone) return; j.seen.slice(0, 2).forEach((n, m) => { const q = runs[m], a = clamp((now - q.t0 - 0.1) / 0.4); if (a <= 0 || n < 1 || Math.abs((at[at.length - 1][j.i] ?? 0) - at[0][j.i]) < 8) return; const y = floor - pileH(n) - 3 * K; ctx.save(); ctx.globalAlpha = a; ctx.setLineDash([11 * K, 7 * K]); ctx.lineWidth = 6 * K; ctx.strokeStyle = 'rgba(3,6,22,0.85)'; ctx.beginPath(); ctx.moveTo(j.x - hw + 2 * K, y); ctx.lineTo(j.x + hw - 2 * K, y); ctx.stroke(); ctx.lineWidth = 3.4 * K; ctx.strokeStyle = '#ffffff'; ctx.stroke(); ctx.restore(); words(ctx, String(marks[m]), j.x, y - 17 * K, 29 * K, '#ffffff', a, 'Rubik', 800); }); });
      // counts and names
      for (const j of J) { const p = now - j.popT, k = 1 + 0.16 * Math.exp(-Math.max(0, p) * 11), show = gone ? 1 - clamp((now - tG) / 0.25) : clamp((now - p0 - 0.15) / 0.2), ask = gone ? clamp((now - tG - 0.5) / 0.3) : 1 - clamp((now - p0) / 0.2); if (ask > 0) words(ctx, '?', j.x, rowY + 2 * K, numS * 1.02, mix(j.color, '#ffffff', 0.25), ask); if (show > 0) { ctx.save(); ctx.translate(j.x, rowY); ctx.scale(k, k); words(ctx, String(j.n), 0, 4 * K, numS, mix(j.color, '#ffffff', 0.25 + 0.6 * Math.exp(-Math.max(0, p) * 9)), show, 'Rubik', 800); ctx.restore(); } for (const n of names(j)) words(ctx, n.text, j.x, n.y, n.s, '#ffffff'); }
      // the year, the total, one line of help
      const ya = showYear(now); if (ya > 0) {
        const y = Math.floor(yearAt(now) + 1e-6), s = String(y), cell = width('0', yearS, 'Rubik', 800) * 1.0, col = soon(now) ? pal.soon || '#7fe3ff' : '#ffffff', run = runs.some((q) => now > q.t0 && now < q.t1), beat = run ? 0 : Math.exp(-Math.min(...[p1 + 0.3, ...runs.map((q) => q.t1)].map((v) => (now >= v ? now - v : 9))) * 6), k = 1 + 0.08 * beat; ctx.save(); ctx.translate(cx, yearY); ctx.scale(k, k); [...s].forEach((c, i) => words(ctx, c, (i - (s.length - 1) / 2) * cell, 10 * K, yearS, col, ya, 'Rubik', 800)); ctx.restore();
        words(ctx, fill(sum, now), cx, totalY, totalS, '#ffffff', ya); if (P.source) words(ctx, P.source, cx, srcY, srcS, '#93a4dc', ya * 0.95); const g = tag(now); if (g) { const w = width(g.text, tagS) + 44 * K, h = tagS * 1.42; ctx.save(); ctx.globalAlpha = ya; roundRect(ctx, cx - w / 2, tagY - h / 2, w, h, h / 2); ctx.fillStyle = rgba(g.col); ctx.fill(); ctx.font = `400 ${tagS}px Lilita`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#0a1230'; ctx.fillText(g.text, cx, tagY + 2 * K); ctx.restore(); }
      }
      const c = during(P.captions, now); if (c) c.c.slice(2).forEach((s, k) => words(ctx, fill(s, now), cx, capY + k * 44 * K, capS, '#c9d8ff', c.a * (gone ? 0 : 1)));
      for (const n of notes(now)) { const x = noteX(n), col = n.hot ? pal.accent || '#ffd23f' : mix(n.j.color, '#ffffff', 0.35), dy = Math.sin(now * 7) * 3 * K; words(ctx, n.text, x, n.y, noteS, col, n.a); const y1 = n.j.rim - 20 * K + dy, y0 = n.y + 25 * K; ctx.save(); ctx.globalAlpha = n.a; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; for (const [c, w] of [['rgba(3,6,22,0.9)', 13], [rgba(col), 6]]) { ctx.strokeStyle = c; ctx.lineWidth = w * K; ctx.beginPath(); ctx.moveTo(n.j.x, y0); ctx.lineTo(n.j.x, y1); ctx.moveTo(n.j.x - 12 * K, y1 - 13 * K); ctx.lineTo(n.j.x, y1); ctx.lineTo(n.j.x + 12 * K, y1 - 13 * K); ctx.stroke(); } ctx.restore(); }
      const l = lineNow(now); if (l) { ctx.save(); ctx.globalAlpha = clamp(l.a); ctx.translate(W / 2, l.y - l.size * 0.3); ctx.scale(l.pop, l.pop); extruded(ctx, l.text, 0, l.size * 0.3, { size: l.size, color: pal.accent || '#ffd23f', depth: 0.075, depthColor: rgba(shade(pal.accent || '#ffd23f', -0.62)), outline: 0.1, outlineColor: '#000000', spacing: 0.02 }); ctx.restore(); }
      const q = second(now); if (q) { const d = at[at.length - 1].map((v, k) => v - at[0][k]), col = J[d.indexOf(Math.min(...d))].color; ctx.save(); ctx.globalAlpha = q.a; ctx.translate(W / 2, q.y - q.size * 0.3); ctx.scale(q.k, q.k); extruded(ctx, noteOf(-1), 0, q.size * 0.3, { size: q.size, color: col, depth: 0.075, depthColor: rgba(shade(col, -0.62)), outline: 0.1, outlineColor: '#000000', spacing: 0.02 }); ctx.restore(); }
    },
  };
}
