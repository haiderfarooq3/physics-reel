// elephant-sheet: can an elephant walk through a sheet of paper? An A4 sheet is folded in half like a book and cut from the fold
// and from the open edge in turn, never all the way; then the fold is cut open except for the first and the last strip. What is
// left is one closed ring. The ring is worked out, not drawn by eye: every strip is stiff, it goes from the tip of one cut to the
// tip of the next and only turns there (chain): from the flat sheet (the tips 5 mm apart) through a star to a circle (all the tips
// on one line). Strips of 5 mm make a ring 11.7 m around and 3.7 m across. Sheet, elephant (2.7 m at the shoulder) and ring always
// stand in the same picture at the same scale. How the elephant moves is laid out by hand; proof() measures whether it fits.
import { RNG } from '../core/rng.js';
import { rgba, shade, clamp, lerp, ease, canvas, extruded, fitFont } from '../core/gfx.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, { sin, cos, hypot, abs, min, max, floor, sqrt, exp } = Math;

// ---------- the cut plan and the chain (metres, the middle of the sheet is 0, 0 and y goes down) ----------
const A4 = [0.297, 0.21];
export function cutPlan(strip = 0.005, stop = 0.005) {
  const h = A4[0] / 2, n = 2 * Math.round(A4[1] / strip / 2), w = A4[1] / n, m = stop, N = n - 1, M = N - 1; // n strips (an even number), N cuts: the first and the last one start at the fold
  const l = hypot(w, h - 2 * m), end = 2 * (h - m), rho = (c, th) => c / (2 * sin(th / M / 2)); // l: a strip from tip to tip. end: the whole strip at the top and at the bottom
  let a = 2, b = Math.PI; for (let i = 0; i < 80; i++) { const q = (a + b) / 2; if (h - m - rho(l, q) * cos(q / 2) < 0) a = q; else b = q; }
  return { h, n, w, m, N, M, l, end, rho, full: (a + b) / 2, R: rho(l, (a + b) / 2), around: 2 * M * l + 2 * end };
}
// the tips of the cuts on the right half (the left half is its mirror image) for any opening: c = how far apart neighbouring tips
// are along the ring, th = how far round each half goes (0 = the flat sheet, C.full = a circle)
export function chain(C, c, th) {
  th = max(th, 1e-5); const d = th / C.M, r = C.rho(c, th), a = sqrt(max(0, (C.l * C.l - c * c) / (2 * (1 + cos(d))))), cx = C.h - C.m - (r + a) * cos(th / 2), P = [];
  for (let k = 0; k <= C.M; k++) { const f = -th / 2 + k * d, q = r + (k % 2 ? -a : a); P.push([cx + q * cos(f), q * sin(f)]); } return P;
}

// ---------- small geometry ----------
// a closed soft shape through points: as a path to draw, and as points to measure
const bez = (p, i, k) => { const n = p.length, a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], d = p[(i + 2) % n]; return [b, [b[0] + (c[0] - a[0]) * k, b[1] + (c[1] - a[1]) * k], [c[0] - (d[0] - b[0]) * k, c[1] - (d[1] - b[1]) * k], c]; };
const soft = (p, k = 1 / 6) => { const P = new Path2D(); P.moveTo(p[0][0], p[0][1]); for (let i = 0; i < p.length; i++) { const [, u, v, c] = bez(p, i, k); P.bezierCurveTo(u[0], u[1], v[0], v[1], c[0], c[1]); } P.closePath(); return P; };
const dots = (p, m = 8, k = 1 / 6) => p.flatMap((_, i) => { const [a, b, c, d] = bez(p, i, k); return Array.from({ length: m }, (_, j) => { const t = j / m, s = 1 - t; return [0, 1].map((q) => s * s * s * a[q] + 3 * s * s * t * b[q] + 3 * s * t * t * c[q] + t * t * t * d[q]); }); });
const both = (half) => [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y])], up = (p) => p.map(([x, y]) => [x, -y]);
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const put = (m, [x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
// a value that goes through [time, value, easing] keys; the value may be a list
const key = (t, K, e = ease.inOut) => { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t < K[i][0]) { const [a, u] = K[i - 1], [b, v, f] = K[i], x = (f || e)((t - a) / (b - a)); return Array.isArray(u) ? u.map((q, j) => lerp(q, v[j], x)) : lerp(u, v, x); } return K[K.length - 1][1]; };
const line = (x) => clamp(x), quick = ease.out, spring = ease.back;
const hash = (a, b) => { const x = sin(a * 127.1 + b * 311.7) * 43758.5453; return x - floor(x); };

// ---------- the elephant from the front, in centimetres above the ground: 2.7 m at the shoulder, the head is its highest point ----------
const HEAD = up(both([[0, 293], [17, 301], [37, 297], [53, 279], [61, 252], [62, 226], [68, 203], [63, 181], [46, 166], [23, 158], [0, 156]]));
const TORSO = up(both([[0, 268], [42, 262], [69, 236], [79, 194], [81, 150], [73, 112], [46, 98], [0, 96]]));
const BARREL = up(both([[0, 275], [46, 269], [78, 240], [93, 190], [94, 142], [81, 98], [50, 74], [0, 68]]));
const EAR = [[44, 276], [60, 298], [92, 302], [121, 280], [130, 240], [117, 198], [92, 166], [66, 170], [50, 204]], EARIN = [[57, 268], [70, 286], [92, 288], [111, 270], [118, 238], [107, 204], [89, 180], [71, 184], [61, 212]];
const POSES = { // the trunk: which way it points (degrees, 90 = up) at seven places from the face to the tip
  hold: [-89, -78, -41, 14, 68, 93, 93], dip: [-92, -90, -78, -34, 26, 56, 66], side: [-80, -42, 18, 70, 92, 97, 92],
  hang: [-90, -90, -86, -72, -38, 22, 72], call: [98, 96, 86, 66, 68, 92, 118], proud: [84, 94, 108, 96, 52, -10, -64], drag: [-90, -88, -84, -70, -52, -30, -10],
};

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {}, T = P.texts || {}, seed = preset.seed ?? 1, rng = RNG(seed), fx = rng.fork(3);
  const K = min(W, H) / 1080, CX = W / 2, Y0 = H * 0.516, F = 2430 * K, tail = preset.tail ?? 5.6; // Y0: where the horizon is. F: the lens
  const C = cutPlan((P.strip ?? 5) / 1000, (P.stop ?? 5) / 1000), INK = pal.ink || '#241a4e', SKIN = pal.skin || '#a09ff0', PINK = pal.ear || '#ff97b8', PAPER = pal.paper || '#fffef7';

  // ---------- the timetable ----------
  const tHole = 1.7, tToss = 2.0, tOn = 2.42, tJam = 2.6, tOff = 3.72, tMat = 3.8, tFold = 4.32, tCut = 5.0;
  const dur = Array.from({ length: C.N }, (_, i) => max(P.fastest ?? 0.047, (P.slowest ?? 0.5) * (P.quicker ?? 0.84) ** i)), cutAt = []; dur.reduce((a, d) => { cutAt.push(a + d); return a + d; }, tCut); // the moment each cut is through
  const tCut1 = cutAt[C.N - 1], tSlit = tCut1 + 0.06, tSlit1 = tSlit + 0.5, tBook = tSlit1 + 0.1, tOpen = tBook + 0.42, tRing = tOpen + (P.openTime ?? 2.6), stepT = P.step ?? 0.72, tWalk = tRing + 0.66;
  const land = [0, 1, 2, 3, 3.95].map((k) => tWalk + k * stepT), tStuck = land[4] + 0.06, tPop = tStuck + (P.stuck ?? 0.68), tDown = tPop + 0.34, tToot = tPop + 0.52, tHoop = tPop + 1.5, tHula = tHoop + 0.5, tSnap = tHula + (P.hula ?? 2), tHome = tSnap + 0.62, TOTAL = Math.round((tPop + tail) * fps) / fps;

  // ---------- the tune keeps step: how fast it runs at every moment, so that a phrase starts when the ring opens and at the pop, and the feet land on the beat ----------
  const BPM = 150 / 60, cutF = (t) => lerp(0.95, 2.1, clamp((t - tCut) / (tSlit1 - tCut)) ** 1.3), beatsTo = (() => { let b = 0; const n = 2000; for (let i = 0; i < n; i++) b += cutF(tCut + ((i + 0.5) / n) * (tSlit1 - tCut)) * ((tSlit1 - tCut) / n) * BPM; return tCut * BPM + b; })();
  const fBook = (32 - beatsTo) / (tOpen - tSlit1) / BPM, fOpen = 8 / (tWalk - tOpen) / BPM, fWalk = 2 / stepT / BPM;
  const tempo = (t) => (t < tCut ? 1 : t < tSlit1 ? cutF(t) : t < tOpen ? fBook : t < tWalk ? fOpen : t < land[4] ? fWalk : t < tPop ? 0.02 : 1.3);

  // ---------- the camera: S = pixels per metre in the plane z = 0, z goes away from us ----------
  const proj = (c, X, Y, Z) => { const s = c.S / max(0.05, 1 + (Z * c.S) / F); return [CX + (X - c.x) * s, Y0 + (c.y - Y) * s, s]; };
  const NEAR = 437 * K, CLOSE = 3300 * K, WALK = 270 * K, SHOW = 209 * K, EYE = [0.34, 2.37];
  const opening = (t) => clamp((t - tOpen) / (tRing - tOpen));
  function cam(t) {
    let S, x = 0, y = 1.7;
    if (t < tBook) y = 1.79, S = NEAR * (1 + 0.03 * ease.inOut(t / tHole) + 0.05 * key(t, [[tJam, 0], [tJam + 0.12, 1, quick], [tOff, 1], [tOff + 0.3, 0]]));
    else if (t < tPop) { const q = ease.inOut(opening(t)) * 0.55 + 0.45 * opening(t); S = CLOSE * (WALK / CLOSE) ** q; const [, , , , X, Y, sy] = ringPlace(t); x = X; y = Y + (sy - Y0) / S; }
    else { S = key(t, [[tPop, WALK], [tPop + 0.5, WALK * 0.94, quick], [tHoop - 0.15, WALK * 0.94], [tHula, SHOW], [tSnap, SHOW], [tHome, NEAR]]); y = key(t, [[tPop, 1.7], [tPop + 0.45, 2.1], [tHoop - 0.15, 2.1], [tHula, 2.2], [tSnap, 2.2], [tHome, 1.79]]); }
    let sh = 0; for (const [a, s] of SHAKES) if (t >= a && t < a + 0.6) sh = max(sh, s * exp(-9 * (t - a))); const f = Math.round(t * fps); return { S, x, y, sh: [(hash(f, 1) - 0.5) * 2 * sh * K, (hash(f, 2) - 0.5) * 2 * sh * K] };
  }
  const SHAKES = [[tJam, 7], [tMat + 0.4, 5], ...land.map((q) => [q, 13]), [tPop, 12], [tDown, 24]];

  // ---------- the ring at time t: how far it is open (c, th), its middle in the world and on the screen ----------
  const HUG = [P.hugC ?? 0.0745, 2.86], OPEN = [C.l, C.full], lift = C.R; // HUG: snapped shut round the belly, lift: the middle of the ring when it stands on the ground
  function ringPlace(t) {
    const q = opening(t), c = C.w * (C.l / C.w) ** (ease.inOut(q) * 0.5 + q * 0.5), th = C.full * (0.35 * quick(q * 1.6) + 0.65 * ease.inOut(q)); let a = [q >= 1 ? C.l : c, q >= 1 ? C.full : th];
    const X = key(t, [[tOpen, EYE[0]], [tRing - 0.2, 0]]), Y = key(t, [[tOpen, EYE[1]], [tRing - 0.05, lift]]) + 0.09 * key(t, [[tRing - 0.05, 0], [tRing + 0.12, 1, quick], [tRing + 0.26, 0, (x) => x * x]]), sy = key(t, [[tBook, 930 * K], [tRing, Y0 + (1.7 - lift) * WALK]]);
    let y = Y; if (t > tRing) for (const [i, s] of land.entries()) if (t >= s && i < 5) { const v = t - s, c = C.l * (1 - 0.035 * exp(-6.5 * v) * abs(sin(v * 30))); a = [c, C.full]; if (c < C.l) y = C.rho(c, C.full); } // it ripples with every step
    if (t >= tStuck) { const s = t < tPop ? spring((t - tStuck) / 0.16) : 1 - spring((t - tPop) / 0.2), w = clamp(s, 0, 1.12), wig = t < tPop ? 0.035 * sin((t - tStuck) * 34) : 0; a = [clamp(lerp(C.l, HUG[0], w), 0.05, C.l), lerp(C.full, HUG[1] + wig, clamp(w))]; y = lerp(lift, 1.72, clamp(w)); if (t >= tPop) a[1] = lerp(a[1], C.full * (1 + 0.05 * sin((t - tPop) * 26) * exp(-5 * (t - tPop))), clamp((t - tPop) / 0.2)); }
    return [...a, 0, 0, X, y, sy];
  }
  // the ring as a hoop in the world: its middle and two directions in its plane (right, up)
  const spinAt = (t) => (t - tHula) * TAU * (P.turns ?? 1.5), hoopZ = -1.2;
  function hoop(t) {
    const [c, th, , , X, Y] = ringPlace(min(t, tHoop)); if (t < tHoop) return { c, th, O: [X, Y, 0], U: [1, 0, 0], V: [0, 1, 0] };
    const e = clamp((t - tHoop) / (tHula - tHoop)), k = clamp((t - tHula + 0.15) / 0.3) * (1 - clamp((t - tSnap) / 0.2)), a = spinAt(t), tau = lerp(0, 101, ease.inOut(e * 1.15)) * RAD, rock = 12 * RAD * k;
    let O = [0.24 * k * cos(a), lerp(lift, 1.33, ease.inOut(e)) + 0.62 * 4 * e * (1 - e), lerp(0, hoopZ, ease.inOut(e)) + 0.2 * k * sin(a)], U = [1, 0, 0], V = [0, cos(tau), -sin(tau)];
    // it rocks: the lowest side runs round with the hips
    if (rock) { const tilt = (v) => { const u = v[0] * cos(a) - v[2] * sin(a); return [v[0], v[1] - u * sin(rock), v[2]]; }; U = tilt(U); V = tilt(V); }
    if (t < tSnap) return { c: C.l, th: C.full, O, U, V, spin: a };
    // and at the end it folds up again into the sheet in the trunk
    const x = clamp((t - tSnap) / (tHome - tSnap - 0.08)), q = ease.inOut(x), goal = sheetSpot(t), r = (90 + 360 * q - 360) * RAD * q, V2 = [sin(r), cos(r), 0], U2 = [cos(r), -sin(r), 0], mix3 = (p, u) => { const v = p.map((s, i) => lerp(s, u[i], q)), n = 1; return v.map((s) => s / n); };
    return { c: C.w * (C.l / C.w) ** (1 - q), th: C.full * (1 - q) ** 1.4, O: O.map((s, i) => lerp(s, goal[i], q)), U: mix3(U, U2), V: mix3(V, V2), spin: a * (1 - q), q };
  }

  // the strips on the tips of the cuts: every one keeps its size and only turns. In the frame of the line from tip to tip (u along it, v across): both ends of its middle line, and the open ends of the two cuts beside it
  const LOC = [0, 1].map((odd) => { const x0 = odd ? C.m : C.h - C.m, x1 = odd ? C.h - C.m : C.m, e = [(x1 - x0) / C.l, C.w / C.l], n = [-e[1], e[0]]; return [[0, C.w / 2], [C.h, C.w / 2], [odd ? C.h : 0, 0], [odd ? 0 : C.h, C.w]].map(([x, y]) => [(x - x0) * e[0] + y * e[1], (x - x0) * n[0] + y * n[1]]); });
  function strips(p) {
    const out = [], end = (q, s) => out.push({ a: [-C.h, q[1] + (s * C.w) / 2], b: [C.h, q[1] + (s * C.w) / 2], k: s < 0 ? 0 : C.N, p: q, s1: [0, q[1]] }); end(p[0], -1);
    const R = []; for (let k = 0; k < C.M; k++) { const u = p[k], q = p[k + 1], L = hypot(q[0] - u[0], q[1] - u[1]), e = [(q[0] - u[0]) / L, (q[1] - u[1]) / L], n = [-e[1], e[0]], [a, b, s1, s2] = LOC[k % 2].map(([x, y]) => [u[0] + x * e[0] + y * n[0], u[1] + x * e[1] + y * n[1]]); R.push({ a, b, k: k + 1, p: u, s1, q, s2 }); }
    out.push(...R); end(p[C.M], 1); const flip = (v) => v && [-v[0], v[1]]; for (let k = C.M - 1; k >= 0; k--) { const s = R[k]; out.push({ a: flip(s.a), b: flip(s.b), k: s.k, p: flip(s.p), s1: flip(s.s1), q: flip(s.q), s2: flip(s.s2), left: true }); } return out;
  }
  // map: from metres in the plane of the paper to the screen, px = pixels per metre there. The band never gets thinner than P.band pixels, or nobody would see it
  function paintStrips(g, list, map, px, o = {}) {
    const real = C.w * px, band = max(real, (P.band ?? 11) * K), thin = band > real * 1.05, ow = o.ow ?? clamp(4.2 * K * sqrt(band / (11 * K)), 4 * K, 7 * K), op = o.open ?? 1; g.save(); g.lineJoin = 'round';
    const seg = list.map((s) => [map(s.a), map(s.b), s]), draw = (a, b, e = 0) => { const l = hypot(b[0] - a[0], b[1] - a[1]) || 1, x = ((b[0] - a[0]) / l) * e, y = ((b[1] - a[1]) / l) * e; g.beginPath(); g.moveTo(a[0] - x, a[1] - y); g.lineTo(b[0] + x, b[1] + y); g.stroke(); };
    g.lineCap = thin ? 'round' : 'butt'; g.strokeStyle = INK; g.lineWidth = band + 2 * ow; for (const [a, b] of seg) draw(a, b, thin ? 0 : ow); g.lineWidth = band; if (o.more) seg.push(...o.more.map((s) => [map(s.a), map(s.b), s])); // more: neighbours that are painted already, once more without an outline, so that no seam shows
    for (const [a, b, s] of seg) { const tint = (s.k % 2 ? 0.13 : 0) * op + 0.1 * op * clamp((b[1] - a[1]) / (abs(b[0] - a[0]) + abs(b[1] - a[1]) + 1e-6)) * (s.k % 2 ? 1 : 0); g.strokeStyle = rgba([255 - 150 * tint, 254 - 110 * tint, 247 - 20 * tint]); draw(a, b, thin ? 0 : 0.4); }
    if (!thin || band < real * 1.6) { g.lineCap = 'round'; g.strokeStyle = rgba(INK, 0.9 * clamp((real - 4 * K) / (5 * K))); g.lineWidth = clamp(real * 0.13, 1.4 * K, 3.4 * K); g.beginPath(); for (const [, , s] of seg) for (const [u, v] of [[s.p, s.s1], [s.q, s.s2]]) if (u && v) { const a = map(u), b = map(v); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); if (s.k === 0 || s.k === C.N) { const c = map([-u[0], u[1]]); g.moveTo(c[0], c[1]); g.lineTo(b[0], b[1]); } } g.stroke(); }
    g.restore();
  }

  // ---------- how the elephant stands at time t ----------
  const DZ = { head: -0.35, torso: -0.1, barrel: 0.3, hind: 0.42, front: -0.2 }, SW = 0.42, ZE = [3.3, 2.62, 1.94, 1.26, 0.58, -0.1], AHEAD = -0.75; // how far in front of the middle of the elephant each part is
  const wave = (t, period, ph = 0) => sin((t / period + ph) * TAU), blink = (t, at) => max(0, ...at.map((a) => (t > a && t < a + 0.16 ? sin(((t - a) / 0.16) * Math.PI) : 0)));
  const base = () => ({ x: 0, y: 0, z: 0, sx: 1, sy: 1, bob: 0, sway: 0, hip: 0, hx: 0, hy: 0, tilt: 0, hs: 1, ears: [0.4, 0.4], lid: 0, look: [0, 0, 0, 0], wide: 0, brow: [0, 0, 0, 0], eyes: 'open', mouth: 'smile', puff: 0, blush: 0.32, trunk: POSES.hold, len: 1, tail: 0, front: [[0, 0], [0, 0]], hind: [[0, 0], [0, 0]], held: null, tug: 0 });
  // frame 1: it looks at the little sheet in its trunk. Also for times below 0, so that the end runs into the beginning
  function poseHold(t) {
    const p = base(), e = 0.4 + 0.4 * wave(t, 0.76); p.ears = [e, 0.4 + 0.4 * wave(t, 0.76, 0.06)]; p.bob = 1.7 * wave(t, 1.52); p.tilt = 0.035 * wave(t, 1.52, 0.2); p.tail = 10 * wave(t, 0.76);
    const us = key(t, [[0.86, 0], [0.98, 1], [1.34, 1], [1.46, 0]]); p.look = [0.95, -0.2, 0.62, -0.1].map((q, i) => lerp(q, [0, 0.05, 0, 0.05][i], us)); p.lid = max(0.1, blink(t, [0.46, 1.5])); p.brow = [-1 + us * 5, 0.16 - us * 0.2, 4 + us * 3, -0.12];
    p.trunk = POSES.hold.map((a, i) => a + [0, 1, 2, 3, 4, 6, 9][i] * wave(t, 0.76, 0.1)); p.held = { hole: 0, wig: 0.07 * wave(t, 0.38) }; return p;
  }
  // beat 1: a round hole, and only the tip of the trunk gets through
  const HOLE = 8.4; // the round hole: its radius in centimetres. The sheet is 21 cm wide, so this is about as big as it can get
  const JAM = 0.79; // how far along the trunk the sheet gets stuck: where the trunk is as thick as the hole
  function poseHole(t) {
    const p = poseHold(t), ha = key(t, [[tHole, 0], [tHole + 0.1, 1, spring]]); p.held.hole = HOLE * ha; p.trunk = key(t, [[tHole, p.trunk], [tToss - 0.14, POSES.hold], [tToss, POSES.dip], [tToss + 0.2, POSES.side], [tOn, POSES.side.map((a, i) => a + (i > 3 ? -6 : 0))], [tJam, POSES.side.map((a, i) => a + (i > 2 ? 9 : 0)), quick], [tJam + 0.2, POSES.side]]);
    p.brow = key(t, [[tHole, [0, 0, 5, 0]], [tHole + 0.1, [8, -0.1, 8, -0.1]], [tJam, [8, -0.1, 8, -0.1]], [tJam + 0.12, [-3, 0.4, -3, 0.4]], [tOff, [-3, 0.4, -3, 0.4]], [tOff + 0.08, [9, -0.2, 9, -0.2]]]); p.wide = key(t, [[tHole, 0], [tHole + 0.08, 0.5], [tToss, 0.5], [tToss + 0.2, 0.2]]);
    p.look = key(t, [[tHole, p.look], [tHole + 0.12, [0.7, -0.5, 0.4, -0.5]], [tToss, [0.7, -0.5, 0.4, -0.5]], [tToss + 0.14, [0.7, 0.85, 0.6, 0.9]], [tOn, [0.8, 0.8, 0.7, 0.8]], [tJam + 0.1, [1, 0.35, 0.75, 0.4]]]); p.lid = 0.06;
    if (t > tToss) { p.held = null; p.toss = tossAt(t); }
    if (t > tJam) { // it pulls: three times, harder every time
      const pull = [0.26, 0.56, 0.86].reduce((s, a, i) => { const x = (t - tJam - a) / 0.22; return x > 0 && x < 1 ? sin(x * Math.PI) * (0.7 + 0.15 * i) : s; }, 0), hit = exp(-9 * (t - tJam)); p.tug = pull; p.puff = clamp((t - tJam) / 0.2) * (t < tOff ? 1 : 0); p.blush = 0.32 + 0.4 * p.puff; p.hy = -4 * pull - 5 * hit; p.sy = 1 - 0.05 * hit - 0.025 * pull; p.sx = 1 + 0.05 * hit + 0.02 * pull; p.tilt += -0.06 * pull; p.mouth = t < tOff ? 'grit' : 'o'; if (pull > 0.25 || hit > 0.4) p.eyes = 'squeeze'; if (t > tOff) { p.look = [0.8, 0.9, 0.7, 0.9]; p.wide = 0.6; }
      p.trunk = p.trunk.map((a, i) => a + pull * [0, -4, -8, -6, 5, 8, 9][i] * (sin(t * 60) * 0.25 + 1));
    } return p;
  }
  // the sheet with the hole in the air, on the trunk and gone (in centimetres, in the frame of the head)
  function tossAt(t) {
    const p = { hole: HOLE }; if (t < tOn) { const x = (t - tToss) / (tOn - tToss), y1 = TIPS.side[1]; return { ...p, x: lerp(TIPS.hold[0], TIPS.side[0], quick(x)), y: lerp(TIPS.hold[1] - 12, y1 - 6, x) - 4 * 62 * x * (1 - x), spin: lerp(0, 450, x) * RAD, flat: lerp(1, 0.36, ease.inOut(x)), tilt: 0.05 * (1 - x), free: true }; }
    if (t < tOff) { const s = lerp(1, JAM, ease.inOut((t - tOn) / (tJam - tOn))); return { ...p, on: s, spin: 90 * RAD, flat: 0.36, tilt: 0 }; }
    const u = t - tOff; return { ...p, x: TIPS.jam[0] + 150 * u, y: TIPS.jam[1] - 640 * u + 500 * u * u, spin: 90 * RAD + u * 17, flat: 0.36 + 0.5 * abs(sin(u * 11)), tilt: u * 3, free: true };
  }
  // from the big eye behind the cut sheet to the walk, the pop and the trumpet
  const foot = (t, times, zs, h) => { let i = -1; while (i < times.length - 1 && t >= times[i + 1]) i++; if (i === times.length - 1) return [zs[i + 1], 0]; const q = clamp((t - (times[i + 1] - SW)) / SW); return [lerp(zs[i + 1], zs[i + 2], ease.inOut(q)), h * sin(Math.PI * q)]; };
  function poseStory(t) {
    const p = base(), k = land.findIndex((q) => t < q), W0 = tWalk - stepT; p.z = key(t, [[tOpen + 0.1, 0.44], [tRing, ZE[0]]]);
    p.trunk = POSES.hang.map((a, i) => a + i * 1.6 * wave(t, 1.44, 0.1)); const e = 0.3 + 0.3 * wave(t, 0.9); p.ears = [e, e]; p.look = [0, 0, 0, 0]; p.wide = key(t, [[tOpen, 0.15], [tOpen + 0.5, 0.7], [tRing, 0.7], [tWalk - 0.2, 0]]); p.lid = max(0.05, blink(t, [tBook + 0.3, tOpen + 0.75, tRing + 0.1])); p.brow = key(t, [[tOpen, [2, 0, 2, 0]], [tOpen + 0.6, [9, -0.2, 9, -0.2]], [tRing + 0.2, [9, -0.2, 9, -0.2]], [tRing + 0.45, [-1, 0.3, -1, 0.3]]]); p.mouth = t < tRing + 0.3 ? 'o' : 'smile'; p.bob = 1.4 * wave(t, 1.4); p.y = 0.16 * max(0, sin(clamp((t - tRing) / 0.3) * Math.PI));
    const rel = (v) => p.z + v; let F0 = [[rel(DZ.front), 0], [rel(DZ.front), 0]], F1 = [[rel(DZ.hind), 0], [rel(DZ.hind), 0]];
    if (t >= W0) { // the walk: five steps, a foot lands on every second beat. The last hind step stops in front of the paper: that side only comes through with the pop
      const n = k < 0 ? 4 : k, a = n ? land[n - 1] : W0, x = clamp((t - a) / (land[n] - a)), s = n % 2 ? 1 : -1; p.z = lerp(ZE[n], ZE[n + 1], 0.45 * x + 0.55 * ease.inOut(x)); const since = n || k < 0 ? t - (k < 0 ? land[4] : a) : 9, dip = exp(-8 * since) * cos(since * 16);
      p.bob = -6 * dip + 3 * sin(x * Math.PI); p.sway = 5 * s * sin(x * Math.PI) * (k < 0 ? 0 : 1); p.tilt = 0.05 * s * sin(x * Math.PI); p.hip = -p.sway; p.tail = 14 * s * cos(x * Math.PI); p.ears = [0.62 - 0.3 * dip, 0.62 - 0.3 * dip]; p.sy = 1 - 0.018 * dip;
      const go = (ks, off, z0, h) => foot(t, ks.map((q) => land[q]), [ZE[0] + z0, ...ks.map((q) => ZE[q + 1] + off + (q === 4 && off > -0.5 ? 0.3 : 0))], h); F0 = [go([0, 2, 4], AHEAD, DZ.front, 34), go([1, 3], AHEAD, DZ.front, 34)]; F1 = [go([1, 3], DZ.hind - 0.35, DZ.hind, 18), go([0, 2, 4], DZ.hind - 0.35, DZ.hind, 18)];
    }
    if (t >= tStuck) {
      const u = t - tStuck, g = clamp(u / 0.12), tug = sin(u * 30) * (0.5 + u); if (t < tPop) { p.z = ZE[5] - 0.02 * tug; p.eyes = 'squeeze'; p.mouth = 'grit'; p.puff = g; p.blush = 0.32 + 0.45 * g; p.hs = 1 + 0.05 * g + 0.015 * tug; p.hy = -5 * g; p.tilt = 0.05 * tug; p.hip = 4 * tug; p.sway = 2 * tug; p.sx = 1 + 0.02 * g; p.sy = 1 - 0.03 * g; p.ears = [0.75 + 0.1 * tug, 0.75 - 0.1 * tug]; p.trunk = key(t, [[tStuck, POSES.hang], [tStuck + 0.15, POSES.drag]]).map((a, i) => a + i * 2.2 * tug); p.brow = [-5, 0.5, -5, 0.5]; }
      else {
        const v = t - tPop, x = clamp((v - 0.08) / 0.26), fly = clamp(v / 0.34), hit = v > 0.34 ? exp(-8 * (v - 0.34)) : 0, wob = v > 0.34 ? hit * cos((v - 0.34) * 20) : 0; p.z = key(t, [[tPop, ZE[5]], [tPop + 0.08, ZE[5]], [tDown, -1.25, (q) => 0.6 * q + 0.4 * ease.inOut(q)], [tHoop, hoopZ]]); p.y = 0.5 * 4 * fly * (1 - fly); p.bob = 0; p.sy = 1 - 0.1 * wob + 0.04 * sin(fly * Math.PI); p.sx = 1 + 0.08 * wob - 0.03 * sin(fly * Math.PI); p.sway = 0; p.tilt = 0; p.hip = 0; p.hs = 1; p.hy = 0; p.puff = 0;
        F0 = F0.map(([z]) => [lerp(z, p.z + DZ.front, x), 8 * sin(fly * Math.PI)]); F1 = F1.map(([z]) => [lerp(z, p.z + DZ.hind, x), 16 * sin(fly * Math.PI)]);
        const call = key(t, [[tToot - 0.14, 0], [tToot + 0.08, 1, spring], [tToot + 0.82, 1], [tToot + 1.0, 0]]), up1 = clamp((t - tHoop + 0.1) / 0.15) * clamp((tHula - t) / 0.12), shiver = 2.4 * sin(t * 90) * clamp(call); p.trunk = key(t, [[tPop, POSES.drag], [tPop + 0.2, POSES.hang], [tToot - 0.16, POSES.hang], [tToot + 0.1, POSES.call, spring], [tToot + 0.84, POSES.call], [tHoop + 0.1, POSES.proud]]).map((a, i) => a + (i * shiver) / 4); p.len = key(t, [[tToot - 0.16, 1], [tToot + 0.1, 0.67, spring]]);
        p.eyes = call > 0.5 ? 'happy' : 'open'; p.mouth = call > 0.4 ? 'open' : v < 0.4 ? 'o' : 'smile'; p.wide = v < 0.5 ? 0.7 : 0; p.brow = call > 0.4 ? [8, -0.15, 8, -0.15] : [7, -0.1, 7, -0.1]; p.hy = 7 * clamp(call); p.ears = [0.05, 0.05].map((q, i) => q + 0.5 * (1 - clamp(call)) * (0.5 + 0.5 * wave(t, 0.5, i * 0.08)) + 0.06 * clamp(call) * sin(t * 80 + i)); p.look = [0, lerp(0, 0.95, up1), 0, lerp(0, 0.95, up1)]; p.lid = 0.04; p.blush = 0.5;
        const hu = clamp((t - tHula + 0.12) / 0.25); if (hu > 0) { const a = spinAt(t); p.eyes = 'happy'; p.hip = -13 * hu * cos(a); p.sway = -7 * hu * cos(a); p.bob = -4 * hu * abs(sin(a)); p.hx = 9 * hu * cos(a); p.tilt = 0.09 * hu * cos(a); p.brow = [8, -0.12, 8, -0.12]; p.tail = 24 * hu * sin(a); p.ears = [0.3 + 0.3 * sin(2 * a), 0.3 + 0.3 * sin(2 * a + 0.6)]; p.blush = 0.62; p.trunk = p.trunk.map((q, i) => q + i * 2.6 * hu * sin(a + i * 0.4)); }
      }
    }
    p.front = F0; p.hind = F1; return p;
  }
  const blend = (a, b, x) => { const o = {}; for (const k in b) { const u = a[k], v = b[k]; o[k] = typeof v === 'number' ? lerp(u ?? v, v, x) : Array.isArray(v) ? v.map((q, i) => (Array.isArray(q) ? q.map((s, j) => lerp(u[i][j], s, x)) : lerp(u[i], q, x))) : x < 0.5 ? u ?? null : v; } return o; };
  const stand = (p) => { p.front = p.front.map(() => [p.z + DZ.front, 0]); p.hind = p.hind.map(() => [p.z + DZ.hind, 0]); return p; };
  const pose = (t) => { if (t < tHole) return stand(poseHold(t)); if (t < tBook - 0.5) return stand(poseHole(t)); if (t < tSnap) return poseStory(t); const q = ease.inOut((t - tSnap) / (tHome - tSnap - 0.1)), b = stand(poseHold(t - TOTAL)); return q >= 1 ? b : { ...blend(poseStory(t), b, q), held: null }; };

  // where the parts are: from centimetres in the elephant (y up is minus) to centimetres over the ground
  function rig(p) {
    const sq = [p.sx, 0, 0, p.sy, 0, 0], h = 214, c = cos(p.tilt) * p.hs, s = sin(p.tilt) * p.hs;
    return { barrel: mul(sq, [1, 0, -p.hip / 200, 1, 0, 0]), torso: mul(sq, [1, 0, -p.sway / 270, 1 + p.bob / 270, 0, 0]), head: mul(sq, [c, s, -s, c, p.sway * 0.9 + p.hx - s * h, -p.bob - p.hy - h + c * h]) };
  }
  const rad = (s) => 6.4 + 14.8 * (1 - s) ** 1.12; // the trunk: 42 cm across at the face, 13 at the tip
  function trunkLine(p) { const n = 36, out = [], L = (200 * p.len) / n; let x = 0, y = -214; for (let i = 0; i <= n; i++) { const s = i / n, u = min(5.999, s * 6), j = floor(u), f = u - j, k = (q) => p.trunk[clamp(q, 0, 6)], a = k(j - 1), b = k(j), c = k(j + 1), d = k(j + 2), g = (b + (f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))) / 2) * RAD; out.push([x, y, rad(s), g]); x += cos(g) * L; y -= sin(g) * L; } return out; }
  const TIPS = (() => { const at = (q, s = 1) => { const L = trunkLine({ trunk: q, len: 1 }); return L[Math.round(s * 36)]; }; return { hold: at(POSES.hold), side: at(POSES.side), jam: at(POSES.side, JAM) }; })();
  const heldAt = (p) => { const L = trunkLine(p), [x, y, , g] = L[L.length - 1]; return [x + cos(g) * 14, y - sin(g) * 14, Math.PI / 2 - g]; };
  function sheetSpot(t) { const p = stand(poseHold(t - TOTAL)), [x, y] = put(rig(p).head, heldAt(p)); return [p.x + x / 100, p.y - y / 100, DZ.head]; }
  // ---------- drawing the elephant ----------
  const DARK = rgba(shade(SKIN, -0.34)), OW = (k) => clamp(8.4 * K * sqrt(k / (4.3 * K)), 5.6 * K, 26 * K) / k; // the outline, in centimetres
  const glow = (g, x, y, r, c, a = 0.3, b = -0.2) => { const q = g.createRadialGradient(x, y, r * 0.05, x, y, r); q.addColorStop(0, rgba(shade(c, a))); q.addColorStop(0.5, rgba(c)); q.addColorStop(1, rgba(shade(c, b))); return q; };
  const inked = (g, path, fill, ow) => { g.lineWidth = 2 * ow; g.strokeStyle = INK; g.stroke(path); g.fillStyle = fill; g.fill(path); };
  const rub = (g, ...p) => { g.beginPath(); p.forEach(([x, y, u, v], i) => (i ? (u == null ? g.lineTo(x, y) : g.quadraticCurveTo(x, y, u, v)) : g.moveTo(x, y))); g.stroke(); };
  const oval = (g, x, y, a, b, c, r = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, r, 0, TAU); g.fill(); };
  const earOf = (pts, s, f) => { const c = 1 - 0.46 * f; return pts.map(([x, y]) => { const q = (x - 44) / 86; return [s * (44 + (x - 44) * c), -(y - 10 * f * q - 16 * f * f * q * q)]; }); };

  const legC = canvas(W, H);
  function leg(g, a, b, back, o = {}) { // a = [x, y, pixels per cm] at the top, b = under the foot, both on the screen
    const N = 12, wide = (u) => key(u, [[0, 27], [0.28, 25.5], [0.58, 22.6], [0.8, 23], [0.94, 26.5], [1, 27]]), L = [], R = []; for (let i = 0; i <= N; i++) { const u = i / N, k = lerp(a[2], b[2], u), x = lerp(a[0], b[0], u), y = lerp(a[1], b[1], u), w = wide(u) * k * (back ? 0.94 : 1); L.push([x - w, y]); R.push([x + w, y]); }
    const k = b[2], ow = OW(k) * k, col = back ? DARK : SKIN, low = 3.4 * k; if (o.lift > 1) { g.lineWidth = 2 * ow; g.strokeStyle = INK; g.beginPath(); g.ellipse(b[0], b[1] - k, 24 * k, (4 + o.lift * 0.26) * k, 0, 0, TAU); g.stroke(); g.fillStyle = '#8d7fb4'; g.fill(); }
    const side = (g, from) => { g.beginPath(); g.moveTo(...L[from]); for (let i = from + 1; i < N; i++) g.lineTo(...L[i]); g.quadraticCurveTo(L[N][0], b[1] + low * 0.4, b[0] - 14 * k, b[1] + low * 0.5); g.quadraticCurveTo(b[0], b[1] + low, b[0] + 14 * k, b[1] + low * 0.5); g.quadraticCurveTo(R[N][0], b[1] + low * 0.4, ...R[N - 1]); for (let i = N - 2; i >= from; i--) g.lineTo(...R[i]); };
    g.strokeStyle = INK; g.lineWidth = 2 * ow; g.lineCap = back ? 'butt' : 'round'; side(g, back ? 0 : 2); g.stroke(); const paint = (c) => { side(c, 0); c.closePath(); const q = c.createLinearGradient(b[0] - 26 * k, 0, b[0] + 26 * k, 0); q.addColorStop(0, rgba(shade(back ? shade(SKIN, -0.34) : SKIN, 0.16))); q.addColorStop(0.45, col); q.addColorStop(1, rgba(shade(back ? shade(SKIN, -0.34) : SKIN, -0.2))); c.fillStyle = q; c.fill(); };
    if (back) paint(g); else { const y0 = max(0, a[1] - 9), y1 = min(H, b[1] + 60 * K), x0 = max(0, min(a[0], b[0]) - 36 * k), x1 = min(W, max(a[0], b[0]) + 36 * k); if (y1 > y0 + 2 && x1 > x0 + 2) { const c = legC.getContext('2d'); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, W, H); paint(c); c.globalCompositeOperation = 'destination-in'; const q = c.createLinearGradient(0, a[1], 0, lerp(a[1], b[1], 0.19)); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(0.4, 'rgba(0,0,0,0.2)'); q.addColorStop(1, '#000'); c.fillStyle = q; c.fillRect(0, 0, W, H); g.drawImage(legC, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0); } }
    g.lineCap = 'round'; g.strokeStyle = rgba(INK, 0.32); g.lineWidth = 1.5 * k; for (const [u, w] of [[0.56, 0.62], [0.62, 0.8], [0.68, 0.55]]) { const x = lerp(a[0], b[0], u), y = lerp(a[1], b[1], u); rub(g, [x - 21 * k * w, y - 1.5 * k], [x - 4 * k, y + 4 * k, x + 9 * k * w, y + 1 * k]); }
    for (const d of back ? [-15, -5, 5, 15] : [-19.5, -10.4, 0, 10.4, 19.5]) { const w = (5.1 - abs(d) * 0.07) * k, y = b[1] + low * (0.8 - (d / 24) ** 2 * 0.62); g.beginPath(); g.ellipse(b[0] + d * k, y, w, 6.4 * k, 0, Math.PI, TAU); g.closePath(); g.fillStyle = back ? '#cdb8b0' : '#ffe9cf'; g.fill(); g.strokeStyle = rgba(INK, 0.65); g.lineWidth = 1.3 * k; g.stroke(); }
  }
  const BPATH = soft(BARREL), TPATH = soft(TORSO), HPATH = soft(HEAD);
  function eye(g, s, p, ow) {
    const [lx, ly] = s < 0 ? [p.look[0], p.look[1]] : [p.look[2], p.look[3]], [bh, bt] = s < 0 ? [p.brow[0], p.brow[1]] : [p.brow[2], p.brow[3]]; g.save(); g.translate(s * 34, -237); g.lineCap = 'round'; g.lineJoin = 'round';
    if (p.eyes === 'squeeze') { g.strokeStyle = INK; g.lineWidth = 5.6; rub(g, [s * 12, -10], [-s * 9, 0], [s * 12, 9]); } else if (p.eyes === 'happy') { g.strokeStyle = INK; g.lineWidth = 5.6; g.beginPath(); g.ellipse(0, 5, 13, 13.5, 0, Math.PI * 1.06, TAU - Math.PI * 0.06); g.stroke(); for (const [a, b] of [[14, -3], [17, 3]]) rub(g, [s * (a - 2), b + 1], [s * (a + 4), b - 3]); }
    else if (p.lid > 0.8) { oval(g, 0, 1, 17, 20, rgba(shade(SKIN, -0.3), 0.4)); oval(g, 0, 0, 14.4, 17, rgba(shade(SKIN, -0.05))); g.strokeStyle = INK; g.lineWidth = 4.6; g.beginPath(); g.ellipse(0, 1, 14, 13, 0, Math.PI * 0.08, Math.PI * 0.92); g.stroke(); g.lineWidth = 2.8; for (const [a, l] of [[0.16, 7], [0.32, 7], [0.48, 6]]) { const c = cos(a * Math.PI) * s, d = sin(a * Math.PI); rub(g, [c * 14, 1 + d * 13], [c * (14 + l), 1 + d * (13 + l)]); } }
    else {
      const rx = 13.4 * (1 + 0.07 * p.wide), ry = 16 * (1 + 0.1 * p.wide); oval(g, 0, 1, rx + 4, ry + 4.4, rgba(shade(SKIN, -0.3), 0.55)); g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU); g.strokeStyle = INK; g.lineWidth = 2 * min(ow, 2.2); g.stroke(); const w = g.createLinearGradient(0, -ry, 0, ry); w.addColorStop(0, '#cfd3f4'); w.addColorStop(0.35, '#ffffff'); g.fillStyle = w; g.fill(); g.save(); g.clip();
      const x = lx * 5.4, y = -ly * 6.6, r = 9.2, q = g.createRadialGradient(x, y + 3, 1, x, y, r); q.addColorStop(0, '#ffc04d'); q.addColorStop(0.7, '#b5651d'); q.addColorStop(1, '#5b2a10'); oval(g, x, y, r + 0.7, r + 0.7, '#2b1230'); oval(g, x, y, r, r, q); g.strokeStyle = 'rgba(255,225,150,0.4)'; g.lineWidth = 0.35; for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU, u = 5.4 + hash(i, 7) * 1.4; rub(g, [x + cos(a) * u, y + sin(a) * u], [x + cos(a) * (r - 0.8), y + sin(a) * (r - 0.8)]); }
      const pr = 5.5 * (1 - 0.16 * p.wide); oval(g, x, y, pr, pr, '#170c28'); oval(g, x - 3.2, y - 4, 2.7, 3, '#ffffff', 0.4); oval(g, x + 3, y + 3.4, 1.2, 1.2, 'rgba(255,255,255,0.85)');
      const lid = -ry + 2 * ry * p.lid, sag = 5 * (1 - 2 * abs(p.lid - 0.5)) + 1.5; g.beginPath(); g.moveTo(-rx - 3, -ry - 6); g.lineTo(rx + 3, -ry - 6); g.lineTo(rx + 3, lid); g.quadraticCurveTo(0, lid + sag * (p.lid > 0.5 ? 1 : -0.6), -rx - 3, lid); g.closePath(); g.fillStyle = rgba(shade(SKIN, -0.14)); g.fill(); g.strokeStyle = INK; g.lineWidth = 2.2; g.stroke(); g.restore();
      g.strokeStyle = INK; g.lineWidth = 2.6; for (const [a, l] of [[-0.62, 7], [-0.34, 7.6], [-0.06, 6.4]]) { const c = cos(a) * s, d = sin(a), ex = 0.55 * p.lid * ry; rub(g, [c * rx, d * ry + ex], [c * (rx + l * 0.6), d * (ry + l * 0.5) + ex, c * (rx + l), d * (ry + l) + ex - 3]); }
      g.strokeStyle = rgba(INK, 0.3); g.lineWidth = 1.5; rub(g, [-10, ry + 4], [0, ry + 9, 11, ry + 3]); rub(g, [-7, ry + 8.5], [1, ry + 12.5, 9, ry + 7.5]);
    }
    g.translate(s, -25 - bh); g.rotate(s * bt); g.strokeStyle = INK; g.lineWidth = 6.4; rub(g, [-11.5, 1.5], [0, -4.4, 11.5, 1.5]); g.restore();
  }
  // a sheet of A4, true size, in centimetres. flat: 1 = facing us, 0.36 = lying down. half: only the side that is nearer to us
  function sheet(g, o, ow, half) {
    const f = o.flat ?? 1, c = cos(o.spin || 0), s = sin(o.spin || 0), pt = (x, y) => [x * c - y * s, (x * s + y * c) * f]; g.save(); g.translate(o.x, o.y); g.rotate(o.tilt || 0); if (half) { g.beginPath(); g.rect(-60, 0, 120, 60); g.clip(); }
    const q = [[-10.5, -14.85], [10.5, -14.85], [10.5, 14.85], [-10.5, 14.85]].map(([x, y]) => pt(x, y)), Q = new Path2D(); q.forEach(([x, y], i) => (i ? Q.lineTo(x, y) : Q.moveTo(x, y))); Q.closePath(); const hole = o.hole > 0.2, E = new Path2D(); if (hole) { E.ellipse(0, 0, o.hole, o.hole * f, 0, 0, TAU); Q.addPath(E); }
    g.lineJoin = 'round'; g.lineWidth = 2 * ow; g.strokeStyle = INK; g.stroke(Q); const w = g.createLinearGradient(-10, -14 * f, 10, 14 * f); w.addColorStop(0, '#ffffff'); w.addColorStop(0.6, PAPER); w.addColorStop(1, '#d8def6'); g.fillStyle = w; g.fill(Q, 'evenodd'); g.restore();
  }
  function headArt(g, k, p) {
    const ow = OW(k); g.lineJoin = 'round';
    for (const s of [-1, 1]) {
      const f = clamp(p.ears[s < 0 ? 0 : 1], -0.1, 1), E = soft(earOf(EAR, s, f)); inked(g, E, glow(g, s * 66, -270, 110, SKIN, 0.2, -0.24), ow); const I2 = soft(earOf(EARIN, s, f)), q = g.createLinearGradient(s * 50, 0, s * 122, 0); q.addColorStop(0, rgba(shade(PINK, -0.34))); q.addColorStop(0.5, PINK); q.addColorStop(1, rgba(shade(PINK, 0.24))); g.fillStyle = q; g.fill(I2);
      g.save(); g.clip(I2); g.lineCap = 'round'; g.strokeStyle = rgba(shade(PINK, -0.42), 0.5); g.lineWidth = 2; for (const [a, b, c, d] of [[62, 262, 100, 272], [66, 244, 108, 240], [70, 226, 100, 206]]) { const [u, v] = earOf([[a, b], [c, d]], s, f); rub(g, u, [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2 - 5, ...v]); } g.restore();
      for (const [x, y, r] of [[118, 268, 2.2], [123, 252, 1.6], [112, 186, 2], [101, 174, 1.5], [122, 218, 1.8], [84, 295, 1.7], [104, 291, 2.1]]) { const [u] = earOf([[x, y]], s, f); oval(g, u[0], u[1], r, r, rgba(PINK, 0.75)); }
    }
    g.strokeStyle = INK; g.lineCap = 'round'; g.lineWidth = 2.6; for (const [x, a] of [[-13, -9], [-5, -5], [3, 1], [10, 6], [17, 12]]) rub(g, [x, -294], [x + a * 0.2, -306, x + a, -313 + abs(x) * 0.3]); // a few hairs
    g.save(); if (p.puff) g.transform(1 + 0.05 * p.puff, 0, 0, 1, 0, 0); inked(g, HPATH, glow(g, -22, -262, 118, SKIN, 0.34, -0.16), ow); g.restore();
    g.fillStyle = rgba(shade(SKIN, 0.3), 0.5); g.beginPath(); g.ellipse(-22, -284, 14, 6.4, -0.12, 0, TAU); g.fill(); // light on the dome
    for (const s of [-1, 1]) { const r = 12.5 + 5 * p.puff, q = g.createRadialGradient(s * 47, -196, 1, s * 47, -196, r); q.addColorStop(0, rgba('#ff6f9c', p.blush)); q.addColorStop(1, rgba('#ff6f9c', 0)); g.fillStyle = q; g.beginPath(); g.arc(s * 47, -196, r, 0, TAU); g.fill(); }
    g.strokeStyle = rgba(INK, 0.28); g.lineWidth = 1.7; for (const [y, w] of [[262, 15], [254, 11]]) rub(g, [-w, -y], [0, -y - 5, w, -y]);
    eye(g, -1, p, ow); eye(g, 1, p, ow);
    // the mouth
    g.strokeStyle = INK; g.lineCap = 'round'; const m = p.mouth; if (m === 'smile') { g.lineWidth = 3.4; for (const s of [-1, 1]) { rub(g, [s * 16, -171], [s * 36, -168, s * 46, -186]); rub(g, [s * 43, -188.5], [s * 47, -188, s * 50, -184.5]); } }
    else if (m === 'grit') { g.lineWidth = 2 * min(ow, 2); const M = new Path2D(); M.roundRect(-35, -186, 70, 18, 7); g.stroke(M); g.fillStyle = '#fff8ea'; g.fill(M); g.lineWidth = 1.8; rub(g, [-34, -177], [34, -177]); for (let x = -26; x <= 26; x += 9) rub(g, [x, -185], [x, -169]); }
    else { const w = m === 'open' ? 33 : 27, h = m === 'open' ? 21 : 13, y = m === 'open' ? -178 : -175, M = new Path2D(); M.moveTo(-w, y - 7); M.quadraticCurveTo(0, y - 13, w, y - 7); M.quadraticCurveTo(w * 0.92, y + h * 1.25, 0, y + h * 1.25); M.quadraticCurveTo(-w * 0.92, y + h * 1.25, -w, y - 7); M.closePath(); inked(g, M, '#7a1c42', min(ow, 2.2)); g.save(); g.clip(M); oval(g, 0, y + h * 1.1, w * 0.62, h * 0.72, '#ff7f9b'); g.restore(); }
    // the trunk, with the sheet
    const L = trunkLine(p), n = L.length - 1, t = p.toss, h = p.held && (() => { const [x, y, a] = heldAt(p); return { x, y, spin: a + p.held.wig, flat: 1, hole: p.held.hole }; })(); if (t && t.on != null) { const q = L[Math.round(t.on * n)]; t.x = q[0]; t.y = q[1] + 5 * p.tug; t.tilt = Math.PI / 2 - q[3] + 0.16 * p.tug * sin(p.tug * 9); sheet(g, t, min(ow, 1.7)); }
    const edge = (s) => L.map(([x, y, r, a], i) => { const j = t && t.on != null ? 1 + 0.2 * p.puff * exp(-(((i / n - t.on + 0.09) / 0.05) ** 2)) : 1; return [x - s * sin(a) * r * j, y - s * cos(a) * r * j]; }), A = edge(1), B = edge(-1), tube = (from, first = from) => { g.beginPath(); g.moveTo(...A[first]); for (let i = first + 1; i <= n; i++) g.lineTo(...A[i]); const [x, y, r, a] = L[n]; g.arc(x, y, r, -a - Math.PI / 2, -a + Math.PI / 2); for (let i = n; i >= from; i--) g.lineTo(...B[i]); };
    g.lineCap = 'butt'; g.strokeStyle = INK; g.lineWidth = 2 * ow; tube(3, p.trunk[0] < 0 && p.trunk[2] > 0 ? 8 : 3); g.stroke(); { const [x, y, , a] = L[0], q = g.createLinearGradient(x, y, x + cos(a) * 26, y - sin(a) * 26); q.addColorStop(0, rgba(SKIN, 0)); q.addColorStop(1, SKIN); g.beginPath(); [...A.slice(0, 7), ...B.slice(0, 7).reverse()].forEach(([u, v], i) => (i ? g.lineTo(u, v) : g.moveTo(u, v))); g.closePath(); g.fillStyle = q; g.fill(); } tube(5); g.closePath(); g.fillStyle = SKIN; g.fill(); g.save(); tube(0); g.closePath(); g.clip(); // the root melts into the face
    g.lineCap = 'round'; g.lineJoin = 'round'; const along = (e, w, c, i0) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); e.forEach(([x, y], i) => i >= i0 && (i > i0 ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }; along(B, 11, rgba(shade(SKIN, -0.3), 0.55), 5); along(A, 6, rgba(shade(SKIN, 0.45), 0.6), 4); g.restore();
    g.lineCap = 'round'; g.strokeStyle = rgba(INK, 0.34); g.lineWidth = 1.7; for (let i = 5; i < n - 1; i += 2) { const s = (i >> 1) % 2 ? 1 : -1, [x, y, r, a] = L[i], nx = -sin(a) * s, ny = -cos(a) * s; rub(g, [x + nx * r * 0.92, y + ny * r * 0.92], [x + nx * r * 0.45 + cos(a) * 2.6, y + ny * r * 0.45 - sin(a) * 2.6, x - nx * r * 0.12, y - ny * r * 0.12]); }
    for (const s of [-1, 1]) { const Q = new Path2D(); Q.moveTo(s * 20, -198); Q.quadraticCurveTo(s * 24, -176, s * 36, -163); Q.quadraticCurveTo(s * 41, -160, s * 40, -167); Q.quadraticCurveTo(s * 33, -180, s * 32, -199); Q.closePath(); inked(g, Q, '#fff3d8', min(ow, 2)); } // tusks
    if (t && t.on != null) sheet(g, t, min(ow, 1.7), true); if (t && t.free) sheet(g, t, min(ow, 1.7));
    if (h) sheet(g, h, min(ow, 1.7)); { const [x, y, r, a] = L[n], q = h ? 4.6 : 3.4; g.save(); g.translate(x, y); g.rotate(-a); g.strokeStyle = INK; g.lineWidth = 2 * min(ow, 1.7); const G = new Path2D(); G.moveTo(-r * 0.4, -r * 0.55); G.quadraticCurveTo(r * 0.6, -r * 0.7, q + r * 0.3, -r * 0.12); G.quadraticCurveTo(q + r * 0.5, r * 0.3, q, r * 0.36); G.quadraticCurveTo(r * 0.3, r * 0.5, -r * 0.4, r * 0.5); if (h) { g.stroke(G); g.fillStyle = SKIN; g.fill(G); } else { oval(g, r * 0.42, 0, r * 0.34, r * 0.5, rgba(INK, 0.55)); } g.restore(); }
  }

  // mid = what stands in the plane z = 0 (the ring): it is drawn between the parts behind it and the parts in front of it
  function elephant(g, c, p, mid) {
    const R = rig(p), part = (z, m, fn) => { const [x, y, s] = proj(c, p.x, p.y, p.z + z), k = s / 100; g.save(); g.translate(x, y); g.scale(k, k); g.transform(...m); g.lineJoin = 'round'; fn(k); g.restore(); };
    const legs = (list, z, hip, m, back) => list.map(([fz, lift], i) => { const s = i ? 1 : -1, top = put(m, [s * hip[0], -hip[1]]), a = proj(c, p.x + top[0] / 100, p.y - top[1] / 100, p.z + z), b = proj(c, p.x + (s * (hip[0] + (back ? 2 : 1))) / 100, p.y + lift / 100, fz); return { fz, i, fn: () => leg(g, [a[0], a[1], a[2] / 100], [b[0], b[1], b[2] / 100], back, { lift }) }; }).sort((u, v) => v.fz - u.fz);
    { const [x, y, s] = proj(c, p.x, 0, p.z), k = 1 - clamp(p.y / 1.6); g.fillStyle = `rgba(20,30,60,${(0.34 * k).toFixed(3)})`; for (const m of [1, 0.8]) { g.beginPath(); g.ellipse(x, y + 0.02 * s, 1.28 * s * m * (0.75 + 0.25 * k), 0.2 * s * m, 0, 0, TAU); g.fill(); } }
    const hl = legs(p.hind, DZ.barrel, [56, 112], R.barrel, true), fl = legs(p.front, DZ.torso, [44, 140], R.torso, false);
    const L = [...hl.map((q) => [p.z + DZ.barrel, q.fn]), [p.z + DZ.barrel, () => part(DZ.barrel, R.barrel, (k) => {
      const ow = OW(k), w = p.tail; g.lineCap = 'round'; for (const [q, col] of [[9 + 2 * ow, INK], [9, rgba(shade(SKIN, -0.2))]]) { g.strokeStyle = col; g.lineWidth = q; rub(g, [74, -196], [108, -190, 112 + w * 0.5, -146], [114 + w, -124, 110 + w * 1.5, -112]); } const Q = soft([[104 + w * 1.5, -114], [116 + w * 1.5, -114], [119 + w * 1.7, -98], [110 + w * 2, -84], [102 + w * 1.7, -98]]); inked(g, Q, INK, ow * 0.3);
      inked(g, BPATH, glow(g, -24, -214, 150, shade(SKIN, -0.16), 0.2, -0.26), ow); g.save(); g.clip(BPATH); g.fillStyle = rgba(INK, 0.22); g.fillRect(-120, -112, 240, 60); g.restore(); })],
    [p.z + DZ.torso, () => part(DZ.torso, R.torso, (k) => { inked(g, TPATH, glow(g, -26, -196, 128, SKIN, 0.14, -0.2), OW(k)); g.save(); g.clip(TPATH); const q = g.createRadialGradient(0, -190, 30, 0, -190, 92); q.addColorStop(0, rgba(INK, 0.42)); q.addColorStop(1, rgba(INK, 0)); g.fillStyle = q; g.fillRect(-100, -280, 200, 200); g.fillStyle = rgba(INK, 0.2); g.beginPath(); g.ellipse(0, -98, 24, 26, 0, 0, TAU); g.fill(); g.restore(); })],
    ...fl.map((q) => [q.fz, q.fn, q]), [p.z + DZ.head, () => part(DZ.head, R.head, (k) => headArt(g, k, p))]];
    let done = !mid; for (const [z, fn] of L) { if (!done && z < 0) { mid(); done = true; } fn(); } if (!done) mid(); else if (mid) for (const [z, , q] of L) if (q && z > 0 && p.z + DZ.torso < 0) { const [x, y, s] = proj(c, p.x + (q.i ? 0.44 : -0.44), 0, 0); g.save(); g.beginPath(); g.rect(x - 0.42 * s, y - 0.5 * s, 0.84 * s, 0.7 * s); g.clip(); mid(); g.restore(); } // a foot that is still behind the ring
  }
  // ---------- the land, painted once: sky, sun, clouds, hills, a jungle on the horizon, grass. The path and the plants on it stand in true perspective ----------
  let land0 = null, mat0 = null;
  function makeLand() {
    const c = canvas(W, H), g = c.getContext('2d'), r = RNG(seed + 41), s = g.createLinearGradient(0, 0, 0, Y0); [[0, '#1496bd'], [0.45, '#46c6d3'], [0.8, '#a8ead2'], [1, '#fff1b8']].forEach(([a, b]) => s.addColorStop(a, b)); g.fillStyle = s; g.fillRect(0, 0, W, Y0 + 2);
    const blob = (x, y, q, col, a = 1) => { g.globalAlpha = a; g.fillStyle = col; g.beginPath(); g.arc(x, y, q, 0, TAU); g.fill(); g.globalAlpha = 1; };
    { const x = 150 * K, y = 500 * K, q = g.createRadialGradient(x, y, 40 * K, x, y, 460 * K); q.addColorStop(0, 'rgba(255,246,190,0.95)'); q.addColorStop(0.25, 'rgba(255,240,170,0.42)'); q.addColorStop(1, 'rgba(255,240,170,0)'); g.fillStyle = q; g.fillRect(0, 0, W, Y0); blob(x, y, 78 * K, '#fff6c9'); }
    for (const [x, y, w] of [[800, 470, 330], [330, 690, 250], [980, 700, 260], [60, 250, 300], [620, 250, 210]]) { const n = 9; for (const [dy, col, a] of [[9, '#7fc9d8', 0.55], [0, '#ffffff', 0.95]]) for (let i = 0; i < n; i++) { const u = i / (n - 1), q = (0.1 + 0.15 * sin(u * Math.PI) * (0.75 + 0.5 * hash(i, x))) * w; blob((x + (u - 0.5) * w) * K, (y + dy - q * 0.42) * K, q * K, col, a); } }
    const ridge = (y0, h, col, f, ph) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, Y0 + 4); for (let x = 0; x <= W; x += 12) g.lineTo(x, y0 - h * (0.55 + 0.3 * sin(x * f + ph) + 0.18 * sin(x * f * 2.3 + ph * 2))); g.lineTo(W, Y0 + 4); g.closePath(); g.fill(); };
    ridge(Y0 - 30 * K, 200 * K, '#86d3c0', 0.0052 / K, 0.6); ridge(Y0 - 12 * K, 130 * K, '#5fbf9e', 0.0078 / K, 2.4);
    const bush = (x, y, q, col) => { for (const [dx, dy, m, l] of [[-0.6, 0.1, 0.62, -0.16], [0.6, 0.12, 0.6, -0.2], [0, -0.28, 0.8, 0], [-0.24, -0.52, 0.46, 0.14], [0.3, -0.5, 0.36, 0.06]]) blob(x + dx * q, y + dy * q, m * q, rgba(shade(col, l))); };
    for (let i = 0; i < 30; i++) bush((i + r.range(-0.5, 0.5)) * 39 * K, Y0 - r.range(0, 14) * K, r.range(28, 52) * K, r.pick(['#2f9f6b', '#38ab66', '#279062']));
    const palm = (x, y, h, lean) => { g.lineCap = 'round'; g.strokeStyle = '#8a5a34'; g.lineWidth = h * 0.05; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + lean * 0.2, y - h * 0.6, x + lean, y - h); g.stroke(); for (const [col, dx] of [['#1f8a58', 0], ['#3dbb63', -3 * K]]) { g.strokeStyle = col; g.lineWidth = h * 0.05; for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.62, l = h * (0.42 - 0.03 * abs(i - 3)); g.beginPath(); g.moveTo(x + lean + dx, y - h + dx); g.quadraticCurveTo(x + lean + cos(a) * l * 0.7 + dx, y - h + sin(a) * l * 0.9 + dx, x + lean + cos(a) * l * 1.15 + dx, y - h + sin(a) * l * 0.35 + l * 0.42 + dx); g.stroke(); } } };
    palm(56 * K, Y0 + 8 * K, 250 * K, 34 * K); palm(150 * K, Y0 + 2 * K, 180 * K, -22 * K); palm(1010 * K, Y0 + 8 * K, 270 * K, -40 * K); palm(905 * K, Y0, 170 * K, 20 * K);
    const q = g.createLinearGradient(0, Y0, 0, H); [[0, '#bfe56a'], [0.18, '#8fd355'], [0.6, '#57b948'], [1, '#2f8f43']].forEach(([a, b]) => q.addColorStop(a, b)); g.fillStyle = q; g.fillRect(0, Y0, W, H - Y0);
    for (let i = 0; i < 900; i++) { const u = r() ** 1.6, y = Y0 + 4 + u * (H - Y0), x = r() * W, l = (3 + 26 * u) * K; g.strokeStyle = rgba(r() < 0.5 ? '#d9f28a' : '#2d8a40', r.range(0.12, 0.34)); g.lineWidth = (1 + 3 * u) * K; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l * 0.1, y - l * 0.7, x + r.range(-0.5, 0.5) * l, y - l); g.stroke(); }
    for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${r.range(0.02, 0.07)})` : `rgba(0,30,50,${r.range(0.02, 0.07)})`; const u = r.range(1, 3) * K; g.fillRect(r() * W, r() * H, u, u); } return c;
  }
  const props = (() => { const r = RNG(seed + 77), o = []; for (let i = 0; i < 74; i++) { const s = r.sign(), z = -4 + 30 * r() ** 1.5; o.push({ x: s * (2.35 + r() * (1.2 + abs(z) * 0.35)), z, k: r.pick(['tuft', 'tuft', 'tuft', 'flower', 'stone']), q: r.range(0.75, 1.25), c: r.pick(['#ff5d8f', '#ffd23f', '#ffffff', '#ff8a3c']), h: r() }); } return o.sort((a, b) => b.z - a.z); })();
  function ground(g, c, t) {
    const zs = [90, 45, 26, 16, 11, 8, 6, 4.5, 3.2, 2.2, 1.4, 0.7, 0, -0.6, -1.2, -1.8, -2.4, -3, -3.6, -4.2, -4.8, -5.4, -6, -6.6, -7.2, -7.8, -8.4].filter((z) => 1 + (z * c.S) / F > 0.09), side = (s, w) => zs.map((z) => proj(c, s * (w + 0.16 * sin(z * 1.7 + s)), 0, z)), way = (w, col) => { const l = side(-1, w), r = side(1, w).reverse(), low = H + 60, u = l[l.length - 1], v = r[0]; g.fillStyle = col; g.beginPath(); [...l, ...(u[1] < low ? [[u[0], low], [v[0], low]] : []), ...r].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
    const sand = g.createLinearGradient(0, Y0, 0, H); [[0, '#ffe2ae'], [0.3, '#fbcf8b'], [0.7, '#efb468'], [1, '#d9954c']].forEach(([a, b]) => sand.addColorStop(a, b)); way(2.12, '#4d9f3e'); way(2, '#c07f45'); way(1.9, sand); g.lineCap = 'round';
    const hop = (p) => land.concat(tDown).reduce((m, s, i) => { const u = (t - s - 0.03 * abs(p.z)) / (0.24 + 0.1 * p.h); return u > 0 && u < 1 ? max(m, 4 * u * (1 - u) * (i > 4 ? 0.26 : 0.11 + 0.012 * i) * (0.6 + 0.8 * p.h)) : m; }, 0); // everything jumps when the elephant puts a foot down
    for (const s of [-1, 1]) for (const [w, a] of [[0.62, 0.16], [0.98, 0.12]]) { const e = (d) => zs.filter((z) => z < 30).map((z) => proj(c, s * w + d * (1 + 0.25 * sin(z * 3.3 + w)) + 0.05 * sin(z * 2.1 + w * 9), 0, z)); g.fillStyle = `rgba(150,88,40,${a})`; g.beginPath(); [...e(-0.06), ...e(0.06).reverse()].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); } // two worn tracks
    for (let i = 0; i < 120; i++) { const z = -4 + 34 * hash(i, 3) ** 1.6, [x, y, s] = proj(c, (hash(i, 4) - 0.5) * 3.4, 0, z); if (1 + (z * c.S) / F < 0.12 || y > H + 40) continue; g.fillStyle = i % 3 ? 'rgba(160,96,46,0.36)' : 'rgba(255,240,200,0.5)'; g.beginPath(); g.ellipse(x, y, (0.04 + 0.1 * hash(i, 5)) * s, (0.012 + 0.02 * hash(i, 6)) * s, 0, 0, TAU); g.fill(); }
    for (const p of props) { if (1 + (p.z * c.S) / F < 0.14) continue; const up1 = hop(p), [x, y, s0] = proj(c, p.x, p.k === 'stone' ? up1 : up1 * 0.45, p.z), s = s0 * p.q; if (x < -90 || x > W + 90 || y > H + 200) continue; const sway = 0.02 * sin((t / TOTAL) * TAU * 9 + p.h * 9);
      if (p.k === 'stone') { g.fillStyle = 'rgba(20,50,40,0.3)'; g.beginPath(); g.ellipse(x, y + 0.02 * s, 0.2 * s, 0.05 * s, 0, 0, TAU); g.fill(); g.fillStyle = '#8b93a8'; g.beginPath(); g.ellipse(x, y - 0.05 * s, 0.17 * s, 0.11 * s, 0, 0, TAU); g.fill(); g.fillStyle = '#b9c0d0'; g.beginPath(); g.ellipse(x - 0.04 * s, y - 0.09 * s, 0.09 * s, 0.045 * s, -0.2, 0, TAU); g.fill(); continue; }
      for (const [col, w] of [['#1f7a3f', 0.05], ['#4cc05a', 0.03]]) { g.strokeStyle = col; g.lineWidth = w * s; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(x + i * 0.03 * s, y); g.quadraticCurveTo(x + i * 0.05 * s, y - 0.16 * s, x + (i * 0.1 + sway) * s, y - (0.3 - 0.05 * abs(i)) * s); g.stroke(); } }
      if (p.k === 'flower') { const u = x + sway * s, v = y - 0.36 * s; for (let i = 0; i < 5; i++) { g.fillStyle = p.c; g.beginPath(); g.arc(u + cos((i * TAU) / 5) * 0.05 * s, v + sin((i * TAU) / 5) * 0.05 * s, 0.045 * s, 0, TAU); g.fill(); } g.fillStyle = '#ffb11f'; g.beginPath(); g.arc(u, v, 0.034 * s, 0, TAU); g.fill(); }
    }
  }

  const LEAVES = (() => { const r = RNG(seed + 123), o = []; for (const s of [-1, 1]) for (let i = 0; i < 8; i++) o.push({ s, a: 6 + i * 11.5 + r.range(-4, 4), l: r.range(300, 430) * (1 - 0.03 * i), w: r.range(0.13, 0.19), c: r.pick(['#0c5f42', '#107a4c', '#0a4f3c', '#159157']), p: r(), d: r.range(-20, 40) }); return o; })();
  function leaves(g, c, t) {
    const off = ((c.S / WALK) ** 1.35 - 1) * 210 * K; if (off > 520 * K) return; for (const q of LEAVES) {
      const a = (-90 + q.s * -1 * (q.a - 4)) * RAD + 0.05 * sin((t / TOTAL) * TAU * (3 + floor(q.p * 3)) + q.p * TAU), L = q.l * K, x0 = CX + q.s * (CX + (30 + q.d) * K + off), y0 = H + 70 * K + off * 0.5, dx = cos(a), dy = sin(a), nx = -dy, ny = dx, bend = q.s * 0.16 * L, X = (u, v) => [x0 + dx * u * L + nx * (v * L - bend * u * u), y0 + dy * u * L + ny * (v * L - bend * u * u)];
      const e1 = [], e2 = []; for (let i = 0; i <= 14; i++) { const u = i / 14, w = q.w * sin(Math.PI * u ** 0.8) ** 0.9 * (1 - 0.25 * u); e1.push(X(u, w)); e2.push(X(u, -w)); } g.fillStyle = q.c; g.beginPath(); [...e1, ...e2.reverse()].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill();
      g.fillStyle = rgba(shade(q.c, 0.14), 0.55); g.beginPath(); e1.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); for (let i = 14; i >= 0; i--) g.lineTo(...X(i / 14, 0)); g.closePath(); g.fill(); g.strokeStyle = rgba(shade(q.c, 0.34), 0.7); g.lineWidth = 3 * K; g.beginPath(); for (let i = 0; i <= 13; i++) { const [x, y] = X(i / 14, 0); if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke();
    }
  }

  // ---------- the cutting mat: 1 cm squares, true size next to the sheet ----------
  const MM = 3.75 * K, MW = 330, MH = 620; // pixels per millimetre at the closest, the size of the painted mat in millimetres
  function makeMat() {
    const c = canvas(MW * MM, MH * MM), g = c.getContext('2d'), r = RNG(seed + 5), b = pal.mat || '#12806b'; g.fillStyle = b; g.fillRect(0, 0, c.width, c.height); g.scale(MM, MM);
    for (let i = 0; i < 26; i++) { const x = r() * MW, y = r() * MH, q = r.range(40, 120), a = g.createRadialGradient(x, y, 0, x, y, q), k = r.range(-0.2, 0.12); a.addColorStop(0, rgba(shade(b, k), 0.6)); a.addColorStop(1, rgba(shade(b, k), 0)); g.fillStyle = a; g.fillRect(x - q, y - q, 2 * q, 2 * q); }
    for (let i = 0; i * 10 <= MW; i++) { g.fillStyle = rgba('#8ff0d0', i % 5 ? 0.2 : 0.46); g.fillRect(i * 10 - 0.25, 0, i % 5 ? 0.45 : 0.75, MH); } for (let i = 0; i * 10 <= MH; i++) { g.fillStyle = rgba('#8ff0d0', i % 5 ? 0.2 : 0.46); g.fillRect(0, i * 10 - 0.25, MW, i % 5 ? 0.45 : 0.75); }
    g.lineCap = 'round'; for (let i = 0; i < 46; i++) { const x = r() * MW, y = r() * MH, a = r() * TAU, l = r.range(8, 60); g.strokeStyle = r() < 0.5 ? 'rgba(0,30,25,0.28)' : 'rgba(210,255,240,0.13)'; g.lineWidth = r.range(0.2, 0.5); g.beginPath(); g.moveTo(x, y); g.lineTo(x + cos(a) * l, y + sin(a) * l); g.stroke(); }
    for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,20,20,0.09)'; g.fillRect(r() * MW, r() * MH, 0.5, 0.5); }
    { g.save(); g.translate(MW / 2 - 4, MH / 2 + 172); g.rotate(-0.16); g.fillStyle = 'rgba(0,30,25,0.35)'; g.fillRect(-88, 1.6, 172, 7.4); const w = 7.6; for (const [y, h, col] of [[0, 2.6, '#ffdf5e'], [2.6, 2.4, '#ffc21f'], [5, 2.6, '#e39a0c']]) { g.fillStyle = col; g.fillRect(-72, y, 138, h); } g.fillStyle = '#f7d7a8'; g.beginPath(); g.moveTo(-72, 0); g.lineTo(-90, w / 2); g.lineTo(-72, w); g.fill(); g.fillStyle = '#2b2340'; g.beginPath(); g.moveTo(-84.6, 2.6); g.lineTo(-90, w / 2); g.lineTo(-84.6, 5); g.fill(); g.fillStyle = '#b9c2cf'; g.fillRect(66, 0, 9, w); g.fillStyle = '#ff7f9b'; g.beginPath(); g.roundRect(75, 0, 12, w, 2.4); g.fill(); g.restore(); } // a pencil
    { g.save(); g.translate(MW / 2 - 118, MH / 2 + 206); g.rotate(0.035); g.fillStyle = 'rgba(0,30,25,0.35)'; g.fillRect(2, 2.4, 312, 31); const q = g.createLinearGradient(0, 0, 0, 30); q.addColorStop(0, '#f4cf8c'); q.addColorStop(0.5, '#e9b665'); q.addColorStop(1, '#cf9343'); g.fillStyle = q; g.beginPath(); g.roundRect(0, 0, 312, 30, 1.6); g.fill(); g.strokeStyle = 'rgba(120,70,20,0.22)'; g.lineWidth = 0.5; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(0, 5 + i * 3); g.bezierCurveTo(100, 3 + i * 3 + 3 * hash(i, 8), 200, 8 + i * 3 - 3 * hash(i, 9), 312, 5 + i * 3); g.stroke(); } g.strokeStyle = '#3a2410'; g.fillStyle = '#3a2410'; g.font = '800 6.4px Rubik'; g.textAlign = 'center'; for (let i = 0; i <= 300; i++) { g.lineWidth = i % 10 ? 0.22 : 0.42; g.beginPath(); g.moveTo(6 + i, 0); g.lineTo(6 + i, i % 10 ? (i % 5 ? 3 : 4.6) : 7); g.stroke(); if (i % 10 === 0) g.fillText(String(i / 10), 6 + i, 13.6); } g.restore(); } // a ruler
    g.strokeStyle = rgba('#8ff0d0', 0.75); g.lineWidth = 1.1; g.strokeRect(5, 5, MW - 10, MH - 10); g.strokeStyle = 'rgba(0,30,25,0.5)'; g.lineWidth = 2; g.strokeRect(1, 1, MW - 2, MH - 2); return c;
  }
  // ---------- the scissors, 15 cm long, true size: the point where they cut is 0, 0, they look to the right. open: 0 shut, 1 wide ----------
  const SC = 0.86;
  function scissors(g, open, shadow) {
    const a = 0.33 * open + 0.012, piv = -lerp(92, 34, open); g.save(); if (shadow) g.translate(2.4, 4.2); g.translate(piv, 0); g.lineJoin = 'round'; g.lineCap = 'round';
    const blade = new Path2D(); blade.moveTo(-9, 4.4); blade.quadraticCurveTo(10, -8.6, 40, -7.4); blade.quadraticCurveTo(74, -5.6, 97, 0.4); blade.lineTo(94, 1.4); blade.lineTo(0, 3.4); blade.closePath();
    const grip = new Path2D(); grip.moveTo(-4, -5.4); grip.quadraticCurveTo(-26, 0, -34, 6); grip.quadraticCurveTo(-44, -3, -66, 0.6); grip.quadraticCurveTo(-88, 6, -87, 21); grip.quadraticCurveTo(-85, 36, -62, 35); grip.quadraticCurveTo(-38, 34, -31, 18); grip.quadraticCurveTo(-20, 7, -2, 4.6); grip.closePath(); const ring = new Path2D(); ring.ellipse(-60, 18, 18, 10.4, 0.06, 0, TAU); const both2 = new Path2D(grip); both2.addPath(ring);
    if (shadow) { g.fillStyle = g.strokeStyle = 'rgba(0,22,28,0.2)'; g.lineWidth = 3; for (const s of [1, -1]) { g.save(); g.scale(1, s); g.rotate(-a); g.fill(blade); g.fill(both2, 'evenodd'); g.restore(); } g.restore(); return; }
    for (const s of [1, -1]) { g.save(); g.scale(1, s); g.rotate(-a); g.strokeStyle = INK; g.lineWidth = 3; g.stroke(blade); const q = g.createLinearGradient(0, -8, 0, 4); q.addColorStop(0, '#ffffff'); q.addColorStop(0.5, '#cfd8e6'); q.addColorStop(1, '#8b97ad'); g.fillStyle = q; g.fill(blade); g.lineWidth = 3; g.stroke(grip); g.stroke(ring); const o = g.createLinearGradient(0, -2, 0, 36); o.addColorStop(0, '#ff8a4c'); o.addColorStop(1, '#e8372f'); g.fillStyle = o; g.fill(both2, 'evenodd'); g.strokeStyle = 'rgba(255,225,190,0.75)'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(-81, 14); g.quadraticCurveTo(-79, 5, -64, 4); g.stroke(); g.restore(); }
    g.fillStyle = INK; g.beginPath(); g.arc(0, 0, 4.6, 0, TAU); g.fill(); g.fillStyle = '#ffd76a'; g.beginPath(); g.arc(0, 0, 3.2, 0, TAU); g.fill(); g.strokeStyle = '#8a5a10'; g.lineWidth = 1; g.beginPath(); g.moveTo(-1.8, -1.4); g.lineTo(1.8, 1.4); g.stroke(); g.restore();
  }
  // where the scissors of one side are: every side has its own pair and they take turns. front = how far the cut has come, y = on which line (metres), open = how wide
  const LEN = C.h - C.m, SPAN = dur.map((d) => min(0.44, d * 1.3)), lineY = (k) => (k + 1) * C.w;
  function blades(t, side) {
    let k = side; while (k < C.N && cutAt[k] <= t) k += 2; const prev = k - 2, out = -0.012 - 0.05 * clamp((dur[min(k, C.N - 1)] - 0.05) / 0.2); if (k >= C.N) { const x = clamp((t - cutAt[prev]) / 0.22); return { front: lerp(LEN, -0.2, ease.inOut(x)), y: lineY(prev), open: x, gone: x >= 1 }; }
    const w0 = cutAt[k] - SPAN[k], t0 = prev >= 0 ? cutAt[prev] : tCut - 0.42; if (t < w0) { const x = clamp((t - t0) / max(1e-3, w0 - t0)), b = ease.inOut(min(1, x * 1.7)); return { front: lerp(prev >= 0 ? LEN : -0.17, out, b), y: lerp(lineY(max(prev, side)), lineY(k), ease.inOut(x)), open: prev >= 0 ? b : 1 }; }
    const n = SPAN[k] > 0.3 ? 2 : 1, s = clamp((t - w0) / SPAN[k], 0, 0.9999) * n, i = floor(s), f = s - i, go = i || n === 1 ? 0.24 : 0.1; return { front: lerp(out, LEN, (i + (f < go ? 0 : ease.inOut((f - go) / (1 - go)))) / n), y: lineY(k), open: f < go ? (i || n === 1 ? f / go : 1) : 1 - (f - go) / (1 - go) };
  }

  // ---------- the paper on the mat: one flat sheet, folded like a book, cut, the fold cut open, unfolded ----------
  const bookT = (t) => ({ s: key(t, [[tFold, 3.3 * K], [tFold + 0.5, MM], [tBook, MM], [tOpen, CLOSE / 1000]]) * 1000, fold: key(t, [[tFold, 0], [tFold + 0.46, 1], [tBook, 1], [tOpen - 0.04, 0]]), sy: 930 * K });
  function paper(g, t) {
    const { s, fold, sy } = bookT(t), x0 = CX - (C.h / 2) * s * fold, L = A4[1], a = fold * Math.PI, rise = sin(a), cut = t >= tCut, y = (v) => sy + (v - L / 2) * s, turn = ([u, v]) => { const d = -u, q = 1 + (0.24 * rise * d) / C.h; return [x0 - d * cos(a) * s * (1 + 0.06 * rise), sy + v * s * q - 0.02 * rise * d * s]; }; // turn: a point of the left half while it is on its way over
    g.save(); g.lineJoin = 'round'; if (t < tBook) {
      const q = (list, col, w = 5 * K) => { g.beginPath(); list.forEach(([u, v], i) => (i ? g.lineTo(u, v) : g.moveTo(u, v))); g.closePath(); g.lineWidth = 2 * w; g.strokeStyle = INK; g.stroke(); g.fillStyle = col; g.fill(); }, soft1 = (u0, u1, b) => { const w = g.createLinearGradient(u0, 0, u1, 0); w.addColorStop(0, b ? '#e3e9fb' : '#ffffff'); w.addColorStop(1, b ? '#ffffff' : '#eef1fb'); return w; };
      const calm = clamp((t - tSlit1) / 0.09); g.save(); g.shadowColor = `rgba(0,25,30,${(0.55 * (1 - calm)).toFixed(3)})`; g.shadowBlur = 26 * K; g.shadowOffsetX = 9 * K; g.shadowOffsetY = 14 * K; q([[x0, y(0)], [x0 + C.h * s, y(0)], [x0 + C.h * s, y(L)], [x0, y(L)]], '#ffffff'); if (fold < 1) q([[0, -L / 2], [-C.h, -L / 2], [-C.h, L / 2], [0, L / 2]].map(turn), '#ffffff'); g.restore();
      q([[x0, y(0)], [x0 + C.h * s, y(0)], [x0 + C.h * s, y(L)], [x0, y(L)]], soft1(x0, x0 + C.h * s)); const F1 = [[0, -L / 2], [-C.h, -L / 2], [-C.h, L / 2], [0, L / 2]].map(turn); q(F1, soft1(x0, F1[1][0], fold > 0.5));
      if (fold > 0.99) { const w = g.createLinearGradient(x0, 0, x0 + 26 * K, 0); w.addColorStop(0, 'rgba(96,110,170,0.5)'); w.addColorStop(0.35, 'rgba(255,255,255,0.7)'); w.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = w; g.fillRect(x0, y(0), 26 * K, L * s); g.fillStyle = 'rgba(70,80,130,0.35)'; g.fillRect(x0 + C.h * s - 7 * K, y(0), 2.4 * K, L * s); } // the fold on the left, the two open edges on the right
      if (cut) for (let k = 0; k < C.N; k++) { // the slits: open at the side the scissors came from, shut at the tip
        const b = blades(t, k % 2), len = t >= cutAt[k] ? LEN : t >= cutAt[k] - SPAN[k] ? max(0, b.front) : 0; if (len <= 0) continue; const o = k % 2 ? C.h : 0, d = k % 2 ? -1 : 1, v = y(lineY(k)), wob = 2.2 * K * exp(-7 * max(0, t - cutAt[k])) * sin((t - cutAt[k]) * 60), w = 4.4 * K * clamp(len / 0.03) * (1 - 0.68 * calm); g.fillStyle = '#0a3a33'; g.beginPath(); g.moveTo(x0 + o * s - d * 6 * K, v - w + wob); g.lineTo(x0 + (o + d * len) * s, v); g.lineTo(x0 + o * s - d * 6 * K, v + w + wob); g.closePath(); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1.6 * K; g.beginPath(); g.moveTo(x0 + o * s, v + w + 1.4 * K + wob); g.lineTo(x0 + (o + d * len) * s, v + 1.4 * K); g.stroke();
      }
      if (t >= tSlit) { const e = lerp(C.w, L - C.w, clamp((t - tSlit) / (tSlit1 - tSlit))); g.fillStyle = '#0a3a33'; g.fillRect(x0 - 6 * K, y(C.w), 7.5 * K, (e - C.w) * s); } // the fold, cut open
    } else { // it opens like a book again, now with all its cuts
      const S0 = strips(chain(C, C.w, 0)), flat = ([u, v]) => [x0 + u * s, sy + v * s], halves = (left) => S0.filter((q) => q.k === 0 || q.k === C.N || !!q.left === left).map((q) => (q.k === 0 || q.k === C.N ? { ...q, a: [left ? -C.h : 0, q.a[1]], b: [0.0004 * (left ? 1 : 0) + (left ? 0 : C.h), q.b[1]], p: null } : q)); paintStrips(g, halves(false), flat, s, { open: 0 }); paintStrips(g, halves(true), turn, s, { open: 0 });
    } g.restore();
  }

  // ---------- words, the number of cuts ----------
  const meas = canvas(8, 8).getContext('2d'), hookY = H * ((preset.hook && preset.hook.y) ?? 0.08), round1 = (C.around).toFixed(1);
  const words = [[tJam + 0.02, tMat + 0.1, T.hole || ['A ROUND HOLE?', 'NOPE'], [92, 190]], [tCut - 0.1, cutAt[min(C.N - 1, 22)], T.cut || ['NEVER CUT', 'ALL THE WAY'], [84, 122]], [tOpen + 1.55, tWalk + 1.6, T.ring || ['ONE BIG RING', '{m} METERS AROUND'], [104, 110]], [tStuck + 0.06, tPop, T.stuck || ['UH-OH!'], [170]], [tPop + 0.2, tHome + 0.12, T.yes || ['YES!', 'ONE SHEET OF PAPER'], [170, 104], ['#ffd23f', '#ffffff']]].map(([a, b, lines, sizes, cols]) => { let y = hookY; return { a, b, laid: lines.map((text, i) => { text = text.replace('{m}', round1); const f = fitFont(meas, text, 'Lilita', 400, sizes[i] * K, W * 0.86, 0.02); y += f.size * 0.8; const o = { text, size: f.size, w: f.w, y, color: cols ? cols[i] : i || lines.length === 1 ? '#ffd23f' : '#ffffff' }; y += f.size * 0.22 + H * 0.008; return o; }) }; });
  const cutsAt = (t) => { let n = 0; while (n < C.N && cutAt[n] <= t) n++; return n + (t >= tSlit1 ? 1 : 0); }, countFrom = tCut + 0.05, countTo = tBook + 0.12, countY = H * (P.countY ?? 0.766);
  meas.font = `800 ${150 * K}px Rubik`; const digit = meas.measureText('0').width * 1.02;

  // ---------- events, all known beforehand ----------
  const all = [], add = (t, type, o = {}) => all.push({ t: +t.toFixed(5), type, x: 0.5, ...o }), ear = 0.76; for (let i = 0; i < 3; i++) add(0.06 + i * ear, 'flap', { v: 0.9 }); for (const a of [tHome - 0.1, tHome + 0.6]) add(a, 'flap', { v: 0.7 });
  add(tHole, 'punch'); add(tToss, 'flick'); add(tOn, 'thread'); add(tJam, 'jam'); [0.26, 0.56, 0.86].forEach((a, i) => add(tJam + a + 0.04, 'creak', { f: [330, 392, 466][i] })); [0, 0.17].forEach((a, i) => add(tJam + 0.05 + a, 'nope', { f: [233.08, 174.61][i] })); add(tOff, 'pfft'); add(tMat + 0.36, 'slap'); add(tFold + 0.04, 'turn'); add(tFold + 0.46, 'crease');
  cutAt.forEach((q, k) => { const n = SPAN[k] > 0.3 ? 2 : 1; for (let i = 0; i < n; i++) add(q - (SPAN[k] * (n - 1 - i)) / n - 0.012, 'snip', { p: 1 + 0.9 * (k / C.N), v: n === 2 ? 1 : 0.8, x: k % 2 ? 0.75 : 0.25 }); }); for (let i = 0; i < 20; i++) add(tSlit + ((i + 0.5) / 20) * (tSlit1 - tSlit), 'zip', { p: 1.2 + i * 0.05 }); add(tSlit1, 'cutout'); add(tBook + 0.1, 'turn');
  { const r = rng.fork(9), N = 22, scale = [0, 2, 4, 7, 9]; for (let i = 0; i < N; i++) add(tOpen + 0.1 + (i / N) * (tRing - tOpen - 0.12), 'open', { f: 261.63 * 2 ** ((scale[i % 5] + 12 * floor(i / 5)) / 12 / (N > 25 ? 2 : 1)), v: 0.6 + 0.4 * (i / N) }); for (let i = 0; i < 70; i++) add(tOpen + r() ** 0.8 * (tRing - tOpen), 'rustle', { v: r.range(0.35, 1), p: r.range(0.7, 1.5), x: r.range(0.2, 0.8) }); add(tRing, 'twang'); add(tRing + 0.24, 'set'); }
  land.forEach((q, i) => { add(q, 'step', { v: 0.72 + 0.07 * i }); if (i < 4) add(q + stepT * 0.5, 'half', { v: 0.6 }); }); add(tStuck, 'squeeze'); [0.16, 0.34, 0.5].forEach((a, i) => add(tStuck + a, 'creak', { f: [294, 370, 466][i] })); add(tPop, 'climax', { n: C.N + 1 }); add(tPop, 'pop'); add(tDown, 'stomp');
  { const r = rng.fork(21); let q = tToot; while (q < tToot + 0.86) { const u = q - tToot, f = key(u, [[0, 250], [0.1, 350], [0.24, 372], [0.46, 560], [0.66, 590], [0.86, 400]]) * (1 + 0.02 * sin(u * 52)), v = clamp(u / 0.04) * clamp((0.86 - u) / 0.16) * (0.82 + 0.18 * sin(u * 180)); add(q, 'toot', { v: +max(0.02, v).toFixed(3) }); q += (1 / f) * (1 + 0.05 * (r() - 0.5)); } } // a trumpet call: hundreds of little taps a second, the pitch is how many
  add(tHoop, 'fly'); add(tHula - 0.06, 'drop'); { const n = Math.ceil((tSnap - tHula) * (P.turns ?? 1.5) * 2); for (let i = 1; i <= n; i++) { const q = tHula + i / (P.turns ?? 1.5) / 2; if (q < tSnap - 0.05) add(q, 'swing', { x: i % 2 ? 0.8 : 0.2, p: i % 2 ? 1 : 1.12 }); } } for (let i = 0; i < 16; i++) add(tSnap + 0.05 + i * 0.03, 'rustle', { v: 0.9, p: 0.8 + i * 0.05 }); add(tHome - 0.1, 'back'); all.sort((a, b) => a.t - b.t);
  // ---------- the state: only time and the loose bits ----------
  let t = 0, nx = 0, climax = null; const events = [], curves = { tempo: [], air: [] }, bits = [];
  const throwBits = (n, x, y, sp, cols, o = {}) => { for (let i = 0; i < n; i++) { const a = o.ring ? (i / n) * TAU : -Math.PI / 2 + fx.range(-(o.up ?? 1), o.up ?? 1), s = fx.range(0.4, 1) * sp * K; bits.push({ x: x + (o.ring ? cos(a) * o.ring : fx.range(-1, 1) * (o.wide ?? 10) * K), y: y + (o.ring ? sin(a) * o.ring : 0), vx: cos(a) * s, vy: sin(a) * s * (o.flat ?? 1), r: fx.range(...(o.r ?? [4, 12])) * K, c: fx.pick(cols), age: 0, life: fx.range(...(o.life ?? [0.5, 1])), kind: o.kind ?? 'dot', a: fx.range(0, TAU), w: fx.range(-9, 9) }); } };
  const burst = (e) => {
    const c = cam(e.t), dust = ['rgba(233,196,140,0.75)', 'rgba(214,170,112,0.7)', 'rgba(255,232,190,0.7)'], P0 = pose(e.t); if (e.type === 'step' || e.type === 'stomp') { for (const s of e.type === 'stomp' ? [-1, 1] : [e.v < 0.75 || abs(e.v - 0.86) < 0.01 || e.v > 0.99 ? -1 : 1]) { const [x, y] = proj(c, s * 0.46, 0, P0.z - 0.4); throwBits(e.type === 'stomp' ? 26 : 14, x, y, e.type === 'stomp' ? 620 : 380, dust, { up: 1.35, flat: 0.5, r: [10, 26], life: [0.35, 0.75], kind: 'dust', wide: 70 }); } }
    if (e.type === 'pop') { const [x, y, s] = proj(c, 0, 1.72, 0); throwBits(46, x, y, 1150, ['#ffffff', '#ffd23f', '#ff7fa6', '#8ff0ff'], { ring: 1.05 * s, r: [8, 18], life: [0.6, 1.2], kind: 'bit' }); } if (e.type === 'jam') { const [x, y] = proj(c, 0.74, 2.5, DZ.head); throwBits(12, x, y, 520, ['#ffd23f', '#ffffff'], { ring: 60 * K, r: [6, 11], life: [0.3, 0.55] }); } if (e.type === 'punch') { const [x, y] = proj(c, 0.55, 2.3, DZ.head); throwBits(10, x, y, 420, ['#ffffff', '#e6ecff'], { ring: 24 * K, r: [3, 7], life: [0.3, 0.5] }); }
    if (e.type === 'cutout' || (e.type === 'zip' && e.p > 1.3)) { const { s, sy } = bookT(e.t), x = CX - (C.h / 2) * s, q = clamp((e.t - tSlit) / (tSlit1 - tSlit)); throwBits(e.type === 'cutout' ? 14 : 3, x, sy + (q - 0.5) * A4[1] * s, 460, ['#ffffff', '#e6ecff'], { up: 1.4, r: [4, 10], life: [0.4, 0.8], kind: 'bit' }); }
  };
  const boxOf = (l) => ({ kind: 'text', text: l.text, x: W / 2 - l.w / 2, y: l.y - l.size * 0.8, w: l.w, h: l.size * 1.1 });

  return {
    get t() { return t; }, get count() { return cutsAt(t); }, get countAt() { return -9; }, get climax() { return climax; }, events, curves,
    step() {
      const h0 = 1 / fps; curves.tempo.push(+tempo(t).toFixed(4)); t += h0;
      while (nx < all.length && all[nx].t <= t + 1e-9) { const e = all[nx++]; events.push(e); if (e.type === 'climax') climax = tPop; if (/^(step|stomp|pop|jam|punch|cutout|zip)$/.test(e.type)) burst(e); }
      for (const p of bits) { p.age += h0; p.x += p.vx * h0; p.y += p.vy * h0; if (p.kind === 'dust') { p.vx *= 0.88; p.vy = p.vy * 0.88 - 30 * K * h0; } else { p.vy += (p.kind === 'bit' ? 1700 : 2600) * K * h0; p.vx *= 0.985; } } for (let i = bits.length - 1; i >= 0; i--) if (bits[i].age > bits[i].life) bits.splice(i, 1);
      curves.air.push(+(key(t, [[tToss - 0.1, 0], [tToss + 0.1, 0.8], [tOn, 0.2], [tOff - 0.02, 0], [tOff + 0.06, 1], [tMat + 0.15, 1.1], [tMat + 0.45, 0], [tFold, 0], [tFold + 0.25, 0.55], [tFold + 0.46, 0], [tBook, 0], [tBook + 0.2, 0.8], [tOpen, 0.25], [tRing - 0.4, 1.05], [tRing + 0.1, 0], [tPop - 0.01, 0], [tPop + 0.05, 1.3], [tDown, 0.2], [tDown + 0.2, 0], [tHoop, 0], [tHoop + 0.25, 1.1], [tHula, 0.3]], line) + (t > tHula && t < tSnap ? 0.35 + 0.4 * abs(sin(spinAt(t))) : 0) + (t >= tSnap && t < tHome ? 0.9 * sin(((t - tSnap) / (tHome - tSnap)) * Math.PI) : 0)).toFixed(4));
    },
    checksum() { const p = pose(t), h = hoop(t); return `${p.z.toFixed(6)}|${p.trunk.map((q) => q.toFixed(3)).join(',')}|${h.c.toFixed(7)}|${h.th.toFixed(6)}|${bits.length}|${t.toFixed(5)}`; },
    // measured on the shapes that are drawn: is it one ring of stiff strips, how big is it, and does every part of the elephant fit when it goes through
    proof() {
      const rows = [], M = C.M, m1 = (v, n = 1) => v.toFixed(n); let off = 0; for (let q = tOpen; q < tHoop; q += 1 / 240) { const [c, th] = ringPlace(q), p = chain(C, c, th); for (let k = 0; k < M; k++) off = max(off, abs(hypot(p[k + 1][0] - p[k][0], p[k + 1][1] - p[k][1]) - C.l)); off = max(off, abs(2 * p[0][0] - C.end), abs(2 * p[M][0] - C.end)); }
      rows.push({ name: 'cut plan', ok: C.N % 2 === 1 && abs(C.n * C.w - A4[1]) < 1e-9, detail: `A4 folded to ${m1(C.h * 1000)} x ${A4[1] * 1000} mm: ${C.n} strips of ${m1(C.w * 1000)} mm, ${C.N} cuts that stop ${m1(C.m * 1000)} mm before the other side and one along the fold` });
      rows.push({ name: 'stiff strips', ok: off < 1e-9, detail: `each of the ${2 * M} short strips stays ${m1(C.l * 1000)} mm from tip to tip and the two end ones ${m1(C.end * 1000)} mm, all the way from the sheet to the ring (largest error ${off.toExponential(1)} m)` });
      const p = chain(C, C.l, C.full), S = strips(p), loop = (q, O) => [...q.map(([x, y]) => [x, O - y]), ...q.slice().reverse().map(([x, y]) => [-x, O - y])]; let len = 0; const ringP = loop(p, 0); ringP.forEach((a, i) => { const b = ringP[(i + 1) % ringP.length]; len += hypot(b[0] - a[0], b[1] - a[1]); });
      const segD = (P0, a, b) => { const vx = b[0] - a[0], vy = b[1] - a[1], u = clamp(((P0[0] - a[0]) * vx + (P0[1] - a[1]) * vy) / (vx * vx + vy * vy || 1)); return hypot(P0[0] - a[0] - u * vx, P0[1] - a[1] - u * vy); }, inner = min(...S.map((s) => segD([0, 0], s.a, s.b))) - C.w / 2;
      rows.push({ name: 'the ring', ok: abs(len - C.around) < 1e-6 && abs(len - 11.7) < 0.05 === (round1 === '11.7'), detail: `${len.toFixed(2)} m around the tips of the cuts and ${(2 * inner).toFixed(2)} m wide inside; area of the sheet / width of a strip = ${((A4[0] * A4[1]) / C.w).toFixed(2)} m of paper strip` });
      // the elephant goes through: every part, at the moment it is in the plane of the ring
      const parts = (q) => { const o = pose(q), R = rig(o), w = (m, l) => l.map((v) => { const [x, y] = put(m, v); return [o.x + x / 100, o.y - y / 100]; }), L = trunkLine(o), f = (list, wx, hx) => list.map(([z, lift], i) => ({ name: 'foot', z, pts: [-1, 1].flatMap((s) => [0, 12].map((u) => [(i ? 1 : -1) * wx / 100 + (s * hx) / 100, o.y + (lift + u) / 100])) })); return [{ name: 'head and ears', z: o.z + DZ.head, pts: [...w(R.head, dots(HEAD)), ...[-1, 1].flatMap((s) => w(R.head, dots(earOf(EAR, s, clamp(o.ears[s < 0 ? 0 : 1], -0.1, 1)))))] }, { name: 'trunk', z: o.z + DZ.head, pts: w(R.head, L.flatMap(([x, y, r, a]) => [-1, 1].map((s) => [x - s * sin(a) * r, y - s * cos(a) * r]))) }, { name: 'shoulders', z: o.z + DZ.torso, pts: w(R.torso, dots(TORSO)) }, { name: 'belly', z: o.z + DZ.barrel, pts: w(R.barrel, dots(BARREL)) }, ...f(o.front, 45, 27.5), ...f(o.hind, 58, 26)]; };
      let room = 9, who = '', n = 0, last = parts(tWalk - 0.4); for (let q = tWalk - 0.4; q < tDown + 0.05; q += 1 / 240) { const now = parts(q); now.forEach((a, i) => { if (last[i].z > 0 && a.z <= 0) { n++; const [c, th, , , , Y] = ringPlace(q), poly = loop(chain(C, c, th), Y); for (const v of a.pts) { let inn = false, d = 9; poly.forEach((b, j) => { const e = poly[(j + 1) % poly.length]; d = min(d, segD(v, b, e)); if (b[1] > v[1] !== e[1] > v[1] && v[0] < ((e[0] - b[0]) * (v[1] - b[1])) / (e[1] - b[1]) + b[0]) inn = !inn; }); const s = (inn ? d : -d) - C.w; if (s < room) { room = s; who = a.name; } } } }); last = now; }
      const o = parts(land[0] - 0.2), pts = o.flatMap((a) => (a.name === 'foot' ? a.pts.map(([x, y]) => [x, max(0, y - 9)]) : a.pts)), box = [min(...pts.map((v) => v[0])), max(...pts.map((v) => v[0])), max(...pts.map((v) => v[1]))]; for (const s of [-1, 1]) pts.push([s * 0.73, 0]); let O = [0, 1.5]; for (let i = 1; i < 4000; i++) { let far = pts[0], d = 0; for (const v of pts) { const e = hypot(v[0] - O[0], v[1] - O[1]); if (e > d) { d = e; far = v; } } O = [O[0] + (far[0] - O[0]) / (i + 1), O[1] + (far[1] - O[1]) / (i + 1)]; } const need = max(...pts.map((v) => hypot(v[0] - O[0], v[1] - O[1])));
      rows.push({ name: 'it fits', ok: inner > need * 1.02, detail: `the whole elephant from the front (${m1(box[2], 2)} m high, ${m1(box[1] - box[0], 2)} m from ear to ear) needs a circle ${(2 * need).toFixed(2)} m wide, the ring is ${(2 * inner).toFixed(2)} m: ${(100 * (inner / need - 1)).toFixed(0)}% to spare. A box of 3 x 2 m needs ${hypot(3, 2).toFixed(2)} m` });
      rows.push({ name: 'it goes through', ok: room > 0 && n >= 8, detail: `${n} parts cross the plane of the ring, each inside it; the closest is the ${who} with ${(100 * room).toFixed(1)} cm` });
      rows.push({ name: 'a round hole', ok: HOLE * 2 < A4[1] * 100 && 2 * rad(1) < 2 * HOLE && 2 * rad(0.5) > A4[1] * 100, detail: `at most 21 cm wide in this sheet; the trunk is ${m1(2 * rad(1), 0)} cm thick at the tip, ${m1(2 * rad(0.5), 0)} cm in the middle and sticks at ${m1(100 * (1 - JAM), 0)}% of its length, the head is ${m1(max(...HEAD.map((v) => v[0])) * 2, 0)} cm wide` });
      return rows;
    },
    boxes(tt) { const out = []; for (const w of words) if (tt > w.a + 0.3 && tt < w.b - 0.15) out.push(...w.laid.map(boxOf)); if (tt > countFrom && tt < countTo) out.push({ kind: 'counter', text: `${cutsAt(tt)} cuts`, x: CX - digit * 1.1, y: countY - 111 * K, w: digit * 2.2, h: 170 * K }); return out; },
    draw(ctx) {
      const c = cam(t), p = pose(t), age = t - tPop, mat = key(t, [[tMat, 0], [tMat + 0.42, 1], [tBook + 0.02, 1], [tOpen - 0.02, 0, (x) => x * x]]), world = mat < 1; ctx.save(); ctx.translate(...c.sh); ctx.lineJoin = 'round';
      if (world) {
        if (!land0) land0 = makeLand(); const z = 1.02 + 0.05 * clamp(Math.log(c.S / SHOW) / 0.75); ctx.save(); ctx.translate(CX, Y0); ctx.scale(z, z); ctx.drawImage(land0, -CX, -Y0); ctx.restore(); if (c.S < 1500 * K) ground(ctx, c, t);
        // the ring: in the plane z = 0 it stands between the parts of the elephant, as a hoop half of it is behind and half in front
        const h = hoop(t), S = t >= tOpen && t < tHome - 0.1 ? strips(chain(C, h.c, h.th)) : null, ca = cos(h.spin || 0), sa = sin(h.spin || 0), at3 = ([x, y]) => { const u = x * ca - y * sa, v = -(x * sa + y * ca); return [0, 1, 2].map((i) => h.O[i] + u * h.U[i] + v * h.V[i]); }, map = (v) => proj(c, ...at3(v)), px = c.S / (1 + (h.O[2] * c.S) / F), op = clamp((h.c - C.w) / 0.03), paint = (list, more) => paintStrips(ctx, list, map, px, { open: op, more });
        if (S && t < tHoop && t > tOpen) { const q = clamp((t - tRing + 0.5) / 0.5) * (t > tStuck ? 1 - clamp((HUG[0] * 1.6 - h.c) / 0.04) : 1), w = (h.th > 1 ? 1 : 0) * q; if (w > 0) { const [x, y, s] = proj(c, 0, 0, 0); ctx.strokeStyle = `rgba(40,30,60,${(0.3 * w).toFixed(3)})`; ctx.lineWidth = 9 * K; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - 0.9 * s, y + 7 * K); ctx.lineTo(x + 0.9 * s, y + 7 * K); ctx.stroke(); } }
        if (S && t >= tHoop) { const back = S.filter((s) => at3([(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2])[2] > p.z), front = S.filter((s) => !back.includes(s)); paint(back); elephant(ctx, c, p); if (t > tHula && t < tSnap) speedLines(ctx, c, h); paint(front, back.filter((s) => { const i = S.indexOf(s), n = S.length; return front.includes(S[(i + 1) % n]) || front.includes(S[(i + n - 1) % n]); })); } else elephant(ctx, c, p, S && t < tHoop ? () => paint(S) : null);
        if (t >= tHole && t < tHole + 0.75) { const u = t - tHole, q = heldAt(poseHold(tHole)), [x, y, s] = proj(c, (q[0] + 16 * u) / 100, (-q[1] + 60 * u - 490 * u * u) / 100, DZ.head), r = (HOLE / 100) * s; ctx.save(); ctx.translate(x, y); ctx.rotate(u * 5); ctx.scale(1, 0.25 + 0.75 * abs(cos(u * 11))); ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.lineWidth = 7 * K; ctx.strokeStyle = INK; ctx.stroke(); ctx.fillStyle = PAPER; ctx.fill(); ctx.restore(); } // the round piece that falls out
        leaves(ctx, c, t); if (t < tHole || t > tHome - 0.1) shine(ctx, c, t < tHole ? t : t - TOTAL);
        if (t > tToot && t < tToot + 1) toot(ctx, c, p);
        if (t > tRing && t < tRing + 0.4) { const u = (t - tRing) / 0.4, [x, y, s] = proj(c, 0, lift, 0); ctx.strokeStyle = `rgba(255,255,255,${(0.9 * (1 - u)).toFixed(3)})`; ctx.lineWidth = 9 * K * (1 - u); ctx.lineCap = 'round'; for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, r = (C.R + 0.08 + 0.2 * u) * s, l = (0.05 + 0.1 * u) * s; ctx.beginPath(); ctx.moveTo(x + cos(a) * r, y + sin(a) * r); ctx.lineTo(x + cos(a) * (r + l), y + sin(a) * (r + l)); ctx.stroke(); } }
      }
      if (mat > 0) { // the mat comes up from below, everything on it at true size, and drops away again
        if (!mat0) mat0 = makeMat(); const { s, sy } = bookT(t), q = s / 1000 / MM, up1 = t < tBook, dy = (1 - mat) * H * (up1 ? 1 : 1.15); ctx.save(); ctx.translate(CX, sy + dy); ctx.shadowColor = 'rgba(0,20,40,0.6)'; ctx.shadowBlur = 40 * K; ctx.scale(q, q); ctx.drawImage(mat0, (-MW / 2) * MM, (-MH / 2) * MM); ctx.restore();
        if (up1) { ctx.save(); ctx.translate(0, dy); paper(ctx, t); ctx.restore(); }
      }
      if (t >= tBook && t < tOpen) paper(ctx, t);
      if (t > tCut - 0.45 && t < tBook) { const { s, sy } = bookT(t), x0 = CX - (C.h / 2) * s, k = s / 1000, Y = (y) => sy + (y - A4[1] / 2) * s; for (const side of [1, 0]) { const b = blades(t, side); if (b.gone) continue; ctx.save(); ctx.translate(side ? x0 + (C.h - b.front) * s : x0 + b.front * s, Y(b.y)); ctx.scale(side ? -k : k, k); ctx.scale(SC, SC); scissors(ctx, clamp(b.open), true); scissors(ctx, clamp(b.open)); ctx.restore(); }
        if (t > tCut1 - 0.1) { const a = clamp((t - tCut1 + 0.1) / 0.16), e = clamp((t - tSlit) / (tSlit1 - tSlit)), o = clamp((t - tSlit1) / 0.09); ctx.save(); ctx.translate(x0, Y(lerp(lerp(-0.12, C.w, ease.out(a)), A4[1] - C.w, e) + 0.46 * o * o)); ctx.rotate(Math.PI / 2); ctx.scale(k * SC, k * SC); { const w = clamp(e >= 1 ? 0.2 : 0.42 + 0.4 * sin(e * 44)); scissors(ctx, w, true); scissors(ctx, w); } ctx.restore(); } }
      for (const q of bits) { const a = 1 - (q.age / q.life) ** 2; ctx.globalAlpha = a; ctx.fillStyle = q.c; if (q.kind === 'bit') { ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.a + q.w * q.age); ctx.fillRect(-q.r, -q.r * 0.55, 2 * q.r, 1.1 * q.r * (0.3 + 0.7 * abs(cos(q.age * 9 + q.a)))); ctx.restore(); } else { ctx.beginPath(); ctx.arc(q.x, q.y, q.r * (q.kind === 'dust' ? 0.7 + 1.5 * (q.age / q.life) : 1), 0, TAU); ctx.fill(); } } ctx.globalAlpha = 1; ctx.restore();

      if (t > countFrom && t < countTo) { // how many cuts so far
        const n = cutsAt(t), at = n > C.N ? tSlit1 : n ? cutAt[n - 1] : -9, a = clamp((t - countFrom) / 0.15) * clamp((countTo - t) / 0.12), pop = 1 + 0.13 * exp(-13 * (t - at)), size = 150 * K, txt = String(n); ctx.save(); ctx.globalAlpha = a; ctx.translate(CX, countY - 50 * K); ctx.scale(pop, pop); ctx.translate(-CX, -(countY - 50 * K)); ctx.font = `800 ${size}px Rubik`; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.13; ctx.strokeStyle = '#06201c'; [...txt].forEach((ch, i) => ctx.strokeText(ch, CX + (i - (txt.length - 1) / 2) * digit, countY)); ctx.fillStyle = n > C.N ? '#ffd23f' : '#ffffff'; [...txt].forEach((ch, i) => ctx.fillText(ch, CX + (i - (txt.length - 1) / 2) * digit, countY)); ctx.restore();
        ctx.save(); ctx.globalAlpha = a; ctx.font = `400 ${50 * K}px Lilita`; ctx.textAlign = 'center'; ctx.letterSpacing = `${4 * K}px`; ctx.lineJoin = 'round'; ctx.lineWidth = 9 * K; ctx.strokeStyle = '#06201c'; const l = n === 1 ? 'CUT' : 'CUTS'; ctx.strokeText(l, CX, countY + 54 * K); ctx.fillStyle = '#ffd23f'; ctx.fillText(l, CX, countY + 54 * K); ctx.restore();
      }
      for (const w of words) { if (t < w.a || t > w.b) continue; const s = spring((t - w.a) / 0.32), a = clamp((t - w.a) / 0.1) * clamp((w.b - t) / 0.15), my = (w.laid[0].y + w.laid[w.laid.length - 1].y) / 2; ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, my); ctx.scale(s, s); ctx.translate(-W / 2, -my); w.laid.forEach((l, i) => extruded(ctx, l.text, W / 2, l.y, { size: l.size, color: l.color, depth: i ? 0.075 : 0.045, depthColor: rgba(shade(l.color, -0.62)), outline: 0.1, outlineColor: '#000000', spacing: 0.02 })); ctx.restore(); }
    },
  };
  // little rays round the sheet, so that the eye finds it at once
  function shine(g, c, u) { const p = poseHold(u), q = heldAt(p), v = put(rig(p).head, q), [x, y, s] = proj(c, v[0] / 100, -v[1] / 100, DZ.head), a = u < 0 ? clamp((u + 0.9) / 0.3) : 1; g.save(); g.lineCap = 'round'; for (let i = 0; i < 9; i++) { const b = -Math.PI * 0.8 + (i / 8) * Math.PI * 1.6, w = 0.5 + 0.5 * wave(u, 0.76, i * 0.33), r0 = (0.215 + 0.02 * w) * s, r1 = r0 + (0.035 + 0.035 * w) * s; for (const [lw, col] of [[15, INK], [8, '#ffe45c']]) { g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = lw * K; g.beginPath(); g.moveTo(x + cos(b) * r0, y + sin(b) * r0); g.lineTo(x + cos(b) * r1, y + sin(b) * r1); g.stroke(); } } g.restore(); }
  function toot(g, c, p) { const L = trunkLine(p), [x0, y0, , a] = L[L.length - 1], v = put(rig(p).head, [x0, y0]), [x, y, s] = proj(c, p.x + v[0] / 100, p.y - v[1] / 100, p.z + DZ.head), u = t - tToot; g.save(); g.lineCap = 'round'; for (let i = 0; i < 4; i++) { const q = ((u * 2.6 + i / 4) % 1), al = clamp(u / 0.1) * clamp((1 - u) / 0.15) * (1 - q) ** 0.8; for (const [w, col] of [[17, INK], [9, i % 2 ? '#ffffff' : '#ffe45c']]) { g.globalAlpha = al; g.strokeStyle = col; g.lineWidth = w * K; g.beginPath(); g.arc(x, y, (0.1 + 0.17 * q) * s, -a - 0.7, -a + 0.7); g.stroke(); } } g.restore(); }
  function speedLines(g, c, h) { g.save(); g.lineCap = 'round'; for (let i = 0; i < 3; i++) { const a0 = h.spin * 1 + (i * TAU) / 3; g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 6 * K; g.beginPath(); for (let j = 0; j <= 12; j++) { const a = a0 + j * 0.055, r = C.R * (1.05 + 0.03 * i), v = [0, 1, 2].map((q) => h.O[q] + cos(a) * r * h.U[q] - sin(a) * r * h.V[q]), [x, y] = proj(c, ...v); if (j) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); } g.restore(); }
}
