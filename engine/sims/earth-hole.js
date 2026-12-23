// earth-hole: what if you jumped through the Earth? A bull in Spain falls into a hole that goes straight through the middle,
// is fastest in the centre, gets slower on the way up and comes out in New Zealand with no speed left, in front of a sheep.
// Then he falls back, forever. For an Earth with the same density everywhere the pull grows evenly with the distance from the
// middle, so the fall is a swing: distance = R cos(w t), w = sqrt(g / R). The bull in the cut-open Earth and the number at the
// bottom follow exactly that function; only the clock runs faster or slower (phase(), see proof). The close views at the two
// ends are cartoon timing. The last frame is the first one: he hangs above the hole in Spain again.
import { RNG } from '../core/rng.js';
import { rgba, shade, mix, clamp, lerp, ease, canvas, extruded, fitFont, roundRect } from '../core/gfx.js';

const TAU = Math.PI * 2, PI = Math.PI, DEG = PI / 180, INK = '#1c1230', DW = 1080, DH = 1920;
const sm = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const el = (x, y, rx, ry = rx, rot = 0) => (g) => g.ellipse(x, y, rx, ry, rot, 0, TAU);
const pg = (...p) => (g) => { p.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); };
// one part of a drawing: the ink all round first, the colour on top. Several shapes at once melt into one outline
const part = (g, f, fill, lw = 0, ink = INK) => { const fs = Array.isArray(f) ? f : [f]; if (lw) { g.lineWidth = lw * 2; g.strokeStyle = ink; for (const q of fs) { g.beginPath(); q(g); g.stroke(); } } if (fill) { g.fillStyle = fill; for (const q of fs) { g.beginPath(); q(g); g.fill(); } } };
// a bent tube (legs, tail): from a over b to c
const tube = (g, [a, b, c], w, col, lw = 9, ink = INK) => { for (const [q, s] of lw ? [[w + 2 * lw, ink], [w, col]] : [[w, col]]) { g.lineWidth = q; g.strokeStyle = s; g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo(b[0], b[1], c[0], c[1]); g.stroke(); } };
const lin = (g, x0, y0, x1, y1, ...s) => { const q = g.createLinearGradient(x0, y0, x1, y1); s.forEach((c, i) => q.addColorStop(i / (s.length - 1), c)); return q; };
const rad = (g, x, y, r0, r1, ...s) => { const q = g.createRadialGradient(x, y, r0, x, y, r1); s.forEach((c, i) => q.addColorStop(i / (s.length - 1), c)); return q; };
const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

// Georges Bizet (1838-1875), Carmen, prelude, 1875: the theme of the toreadors, bars 1 to 16, written out by hand, two beats a bar
const BARS = [
  'A5/0.5 A5/0.25 A5/0.25 A5/0.25 E5/0.25 D5/0.25 E5/0.25', 'A5/0.5 A5/0.25 A5/0.25 A5/0.25 B5/0.25 C#6/0.25 B5/0.25', 'A5/0.5 A5/0.25 A5/0.25 B5/0.25 A5/0.25 G#5/0.25 A5/0.25', 'B5/0.25 C#6/0.25 B5/0.25 C#6/0.25 B5/0.25 C#6/0.25 A#5/0.25 B5/0.25',
  'D6/0.5 D6/0.25 D6/0.25 D6/0.25 A5/0.25 G5/0.25 A5/0.25', 'D6/0.5 D6/0.25 D6/0.25 D6/0.25 E6/0.25 F#6/0.25 E6/0.25', 'D6/0.5 D6/0.25 C#6/0.25 B5/0.5 B5/0.25 A5/0.25', 'G#5/0.25 A5/0.25 G#5/0.25 A5/0.25 G#5/0.25 A5/0.25 F#5/0.25 G#5/0.25',
  'A5/0.5 A5/0.25 A5/0.25 A5/0.25 E5/0.25 D5/0.25 E5/0.25', 'A5/0.5 A5/0.25 A5/0.25 A5/0.25 B5/0.25 C#6/0.25 B5/0.25', 'A5/0.5 A5/0.25 A5/0.25 B5/0.25 A5/0.25 G#5/0.25 A5/0.25', 'B5/0.25 C#6/0.25 B5/0.25 C#6/0.25 B5/0.25 C#6/0.25 A#5/0.25 B5/0.25',
  'E6/0.5 E6/0.25 E6/0.25 E6/0.25 D6/0.25 C6/0.25 D6/0.25', 'E6/0.5 E6/0.25 E6/0.25 E6/0.25 D6/0.25 C6/0.25 D6/0.25', 'E6/0.5 E5/0.25 F#5/0.25 G#5/0.5 E5/0.25 C#6/0.25', 'B5/1 A5/1',
];
const CHORD = { A: [57, 61, 64], E: [56, 59, 64], D: [57, 62, 66], C: [55, 60, 64] }, ROOT = { A: [57, 52], E: [52, 59], D: [50, 57], C: [48, 55] }, HARM = 'AAAEDDDEAAAECCEA';
const PITCH = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, hz = (m) => 440 * Math.pow(2, (m - 69) / 12), midi = (n) => { const m = /^([A-G])(#?)(\d)$/.exec(n); return 12 * (Number(m[3]) + 1) + PITCH[m[1]] + (m[2] ? 1 : 0); };

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, T = P.texts || {}, seed = preset.seed ?? 1, K = Math.min(W / DW, H / DH), OX = (W - DW * K) / 2, OY = (H - DH * K) / 2;

  // ---------- the physics ----------
  const G = P.gravity ?? 9.81, RE = (P.radius ?? 6371) * 1000, OM = Math.sqrt(G / RE), WAY = PI / OM, VTOP = Math.sqrt(G * RE) * 3.6, CMB = 3480 / 6371, ICB = 1221.5 / 6371; // metres, seconds, km/h; the two edges of the core as a part of the radius

  // ---------- the timetable: how far the swing is (phase, in radians: 0 Spain, pi New Zealand, 2 pi Spain again) at every moment of the film ----------
  const TM = { drop: 0.5, core: 4.9, nz: 9, drop2: 11.4, nz2: 15.7, drop3: 17.6, end: 20.5, ...(P.times || {}) }, SEG = [];
  const bridge = (a, b, p0, m0, p1, m1) => SEG.push({ a, b, f: (t) => { const h = b - a, s = (t - a) / h, s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * p0 + (s3 - 2 * s2 + s) * h * m0 + (3 * s2 - 2 * s3) * p1 + (s3 - s2) * h * m1; } });
  // away from a turn (go) and up to one (come): over h seconds the swing covers c radians, very slowly next to the turn, at m radians a second at the far end
  const S = (u, k) => u ** 5 * (1 + k - k * u), rest = (a, b, p) => SEG.push({ a, b, f: () => p }), go = (a, h, p, c, m) => SEG.push({ a, b: a + h, f: (t) => p + c * S((t - a) / h, 5 - (m * h) / c) }), come = (b, h, p, c, m) => SEG.push({ a: b - h, b, f: (t) => p - c * S((b - t) / h, 5 - (m * h) / c) });
  { const c = 0.55, m = 0.48, M = 1.6, A = 0.8, B = 0.95, d = 0.15, e = 0.38, s = 0.14, x = 0.65; // in the middle there is a moment of slow motion
    rest(-9, TM.drop, 0); go(TM.drop, A, 0, c, m); bridge(TM.drop + A, TM.core - x, c, m, PI / 2 - d, e); bridge(TM.core - x, TM.core, PI / 2 - d, e, PI / 2, s); bridge(TM.core, TM.core + x, PI / 2, s, PI / 2 + d, e); bridge(TM.core + x, TM.nz - B, PI / 2 + d, e, PI - c, m); come(TM.nz, B, PI, c, m); rest(TM.nz, TM.drop2, PI);
    go(TM.drop2, A, PI, c, M); bridge(TM.drop2 + A, TM.nz2 - B, PI + c, M, 3 * PI - c, M); come(TM.nz2, B, 3 * PI, c, M); rest(TM.nz2, TM.drop3, 3 * PI); go(TM.drop3, A, 3 * PI, c, M); bridge(TM.drop3 + A, TM.end - B, 3 * PI + c, M, 4 * PI - c, M); come(TM.end, B, 4 * PI, c, M); rest(TM.end, 1e9, 4 * PI); }
  const phase = (t) => { for (const s of SEG) if (t <= s.b) return s.f(t); return 4 * PI; }, clock = (t) => phase(t) / OM, speed = (t) => Math.abs(Math.sin(phase(t)));
  const when = (p, a, b) => { for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (phase(m) < p) a = m; else b = m; } return (a + b) / 2; }; // the moment the swing gets to p

  const lt = (t) => (t * TAU * Math.round(TM.end / TAU)) / TM.end; // the time for everything that wiggles: sin(n x lt) comes back to its start when the film does, for every whole n

  // the four turns, seen from close by: y = how many pixels he is below the highest point there
  const TOPS = [{ p: 0, a: -1e9, b: TM.drop }, { p: 1, a: TM.nz, b: TM.drop2 }, { p: 1, a: TM.nz2, b: TM.drop3 }, { p: 0, a: TM.end, b: 1e9 }];
  const near = (t) => { let o = null; TOPS.forEach((q, i) => { const y = t < q.a ? 2600 * (q.a - t) ** 2 : t > q.b ? 4060 * (t - q.b) ** 2 : 0; if (!o || y < o.y) o = { i, p: q.p, y, v: t < q.a ? -5200 * (q.a - t) : t > q.b ? 8120 * (t - q.b) : 0, since: t - q.a, left: q.b - t }; }); o.a = 1 - sm(1500, 2400, o.y); return o; };
  const MID = 930, GY = 985, APEX = [688, 716], SZ = 415, SHIFT = 165; // the middle of the action, the edge of the grass, how high he hangs, how tall he is
  const soft = (x) => (x > 30 ? x : Math.log(1 + Math.exp(x))), camY = (y, p) => { const l = MID - APEX[p], q = 70; return q * (soft((y - l) / q) - soft(-l / q)); };

  // the camera for the cut-open Earth: zoom, and turned by how much
  const Z0 = 5.1, ZB = 1.05, GR = 400, AMP = GR + 24, SH = 42; // the radius of the drawn Earth, how far from the middle he turns round, half the width of the hole
  const zoom = (t) => { let k = 0; TOPS.forEach((q, i) => { const d1 = i ? 0.5 : 1.05, d0 = i === 1 ? 0.95 : 0.5; if (t > q.b) k = Math.max(k, 1 - ease.inOut((t - q.b - 0.58) / d1)); if (t < q.a) k = Math.max(k, ease.inOut((t - q.a + 0.8 + d0) / d0)); }); return Math.exp(Math.log(Z0) * clamp(k) + Math.log(ZB) * (1 - clamp(k)) + Math.log(2.3) * sm(2.9, TM.core - 0.5, t) * (1 - sm(TM.core + 0.9, TM.core + 2.3, t))); };
  const swing = (t) => sm(TM.drop2 + 0.75, TM.drop2 + 1.35, t) * (1 - sm(TM.nz2 - 2, TM.nz2 - 1.4, t));
  const turn = (t) => PI * (ease.inOut((t - TM.core + 0.42) / 0.95) + ease.inOut((t - TM.drop3 - 0.78) / 0.95));
  function view(t) { const sw = swing(t), z = zoom(t) * (1 - 0.11 * sw), my = MID - 66 * sw, rot = turn(t), y = -AMP * Math.cos(phase(t)), cam = y * sm(1.06, 2.1, z), c = Math.cos(rot), s = Math.sin(rot); return { z, rot, y, cam, my, sx: DW / 2 - z * s * (y - cam), sy: my + z * c * (y - cam), size: 232 * Math.pow(z, Math.log(SZ / 232) / Math.log(Z0)) }; }

  // everything about him at time t
  function hero(t) {
    const n = near(t), v = view(t), ph = phase(t), cx = n.p ? SHIFT * (1 - sm(0, 900, camY(n.y, 1))) : 0, bx = DW / 2 - cx, by = APEX[n.p] + n.y - camY(n.y, n.p), hang = n.y === 0 ? 1 : 0;
    const w = Math.sin(ph) * Math.cos(v.rot), wc = clamp(Math.abs(n.v) / 2600) * Math.sign(n.v); // + he moves down the screen, so his ears go up
    return { n, v, x: lerp(v.sx, bx, n.a), y: lerp(v.sy, by, n.a) + hang * 7 * Math.sin(lt(t) * 14), size: lerp(v.size, SZ, n.a), cx, cam: camY(n.y, n.p), w: clamp(lerp(w, wc, n.a), -1, 1), sp: Math.abs(Math.sin(ph)), hang };
  }

  // ---------- events, all known beforehand ----------
  const all = [], add = (t, type, o = {}) => all.push({ t: +t.toFixed(5), type, x: 0.5, ...o });
  const whee = (a, b, up) => { for (let i = 0; i < 15; i++) add(lerp(a, b, i / 14), 'whee', { p: up ? 0.55 * Math.pow(2.9, i / 14) : 1.6 * Math.pow(0.24, i / 14), v: up ? 0.4 + 0.4 * (i / 14) : 0.9 - 0.6 * (i / 14) }); };
  const tIn = [[CMB, 0], [ICB, 0], [-ICB, 1], [-CMB, 1]].map(([r, out]) => ({ r, out, t: when(Math.acos((r * GR) / AMP), TM.drop, TM.nz) }));
  for (const q of tIn) add(q.t, 'layer', { v: q.out ? 0.5 : q.r > 0.4 ? 0.75 : 1, p: q.out ? 0.8 : q.r > 0.4 ? 1 : 1.3 });
  const tSpain = when(2 * PI, TM.drop2, TM.nz2), HATS = [0, TM.nz, TM.nz2, TM.end], BLINK = [TM.nz + 1.2, TM.nz + 1.58], CARD = TM.nz2 + 0.5;
  add(0.02, 'answer', { f: hz(midi('B5')) }); add(0.24, 'answer', { f: hz(midi('A5')) }); add(0.36, 'gulp'); whee(TM.drop, TM.drop + 0.6, false);
  add(TM.core, 'climax', { n: 1 }); add(TM.core - 0.3, 'turn'); whee(TM.nz - 0.75, TM.nz - 0.12, true); add(TM.nz - 0.36, 'out'); add(TM.nz + 0.38, 'hat');
  for (let i = 0; i < 6; i++) { const a = TM.nz + 0.62 + i * 0.27; if (a < TM.drop2 - 0.3 && !BLINK.some((b) => Math.abs(a - b) < 0.1)) add(a, 'chew', { v: i % 2 ? 0.7 : 1 }); }
  BLINK.forEach((a, i) => add(a, 'blink', { f: hz(midi(i ? 'A5' : 'B5')) })); add(TM.drop2 - 0.22, 'gulp'); whee(TM.drop2, TM.drop2 + 0.5, false); add(tSpain, 'boing'); whee(TM.nz2 - 0.6, TM.nz2 - 0.1, true); add(TM.nz2 - 0.36, 'out'); add(TM.nz2 + 0.42, 'hat');
  add(CARD, 'card'); add(CARD + 0.12, 'answer', { f: hz(midi('B5')) }); add(CARD + 0.34, 'answer', { f: hz(midi('A5')) }); add(TM.drop3 - 0.22, 'gulp'); whee(TM.drop3, TM.drop3 + 0.5, false); whee(TM.end - 0.6, TM.end - 0.1, true); add(TM.end - 0.36, 'out');
  // the tune: it keeps pace with him, holds its breath in the middle of the Earth and stops each time just before its last two notes. Those come from the sheep
  for (const [a, b, bars] of [[TM.drop, TM.core - 0.06, [1, 2, 3, 4, 5, 6]], [TM.core + 0.62, TM.nz - 0.12, [7, 8, 13, 14, 15]], [TM.drop2, TM.nz2 - 0.12, [1, 2, 3, 4, 13, 15]], [TM.drop3, TM.end - 0.1, [13, 14, 15]]]) {
    const dt = 1 / 600, cum = [0]; for (let t = a; t < b; t += dt) cum.push(cum[cum.length - 1] + 0.5 + speed(t)); const beats = bars.length * 2, all1 = cum[cum.length - 1], at = (q) => { let i = 1; const g = (q / beats) * all1; while (i < cum.length - 1 && cum[i] < g) i++; return a + (i - 1 + (g - cum[i - 1]) / (cum[i] - cum[i - 1])) * dt; };
    bars.forEach((n, i) => { let q = i * 2; for (const tok of BARS[n - 1].split(' ')) { const [name, d] = tok.split('/'), t = at(q); add(t, 'note', { f: hz(midi(name)), v: +(0.5 + 0.5 * speed(t)).toFixed(3) }); q += Number(d); } const c = HARM[n - 1]; for (let j = 0; j < 2; j++) { const t0 = at(i * 2 + j), t1 = at(i * 2 + j + 0.5), v = (t) => +(0.35 + 0.65 * speed(t)).toFixed(3); add(t0, 'oom', { f: hz(ROOT[c][j]), v: v(t0) }); for (const m of CHORD[c]) add(t1, 'pah', { f: hz(m), v: v(t1) }); } });
  }
  all.sort((a, b) => a.t - b.t);

  // ---------- pictures made once ----------
  const pics = {}, pic = (k, f) => pics[k] || (pics[k] = f());
  const cloud = (g, x, y, s) => { const q = [[-88, 6, 44], [-40, -22, 56], [22, -38, 66], [78, -8, 50], [116, 14, 32], [-122, 20, 28]].map(([a, b, r]) => el(x + a * s, y + b * s, r * s)); part(g, [...q, (c) => c.rect(x - 122 * s, y + 8 * s, 238 * s, 40 * s)], lin(g, 0, y - 90 * s, 0, y + 50 * s, '#ffffff', '#ffffff', '#cfe6f6'), 4 * s, '#8cc3e6'); };
  const tuft = (g, x, y, s, c, r) => { g.lineCap = 'round'; for (let i = -2; i <= 2; i++) { g.lineWidth = 5 * s; g.strokeStyle = c; g.beginPath(); g.moveTo(x + i * 4 * s, y); g.quadraticCurveTo(x + i * 6 * s, y - 18 * s, x + i * 11 * s + r.range(-4, 4), y - r.range(20, 34) * s); g.stroke(); } };
  const holeBack = (g, dark, light) => { part(g, (c) => c.ellipse(DW / 2, GY, 215, 50, 0, PI, TAU), lin(g, DW / 2 - 215, 0, DW / 2 + 215, 0, dark, light, dark), 8); };

  function makeSpain() {
    const c = canvas(DW, GY + 6), g = c.getContext('2d'), r = RNG(seed + 5); g.lineJoin = g.lineCap = 'round';
    g.fillStyle = lin(g, 0, 0, 0, 830, '#0f8fe0', '#4fc3f2', '#ffeab8'); g.fillRect(0, 0, DW, GY + 6);
    g.fillStyle = rad(g, 850, 560, 40, 420, 'rgba(255,244,190,0.95)', 'rgba(255,232,150,0.35)', 'rgba(255,232,150,0)'); g.fillRect(300, 100, 780, 880); part(g, el(850, 560, 66), '#fff3a8', 7, '#ffc93c');
    cloud(g, 200, 460, 0.95); cloud(g, 640, 500, 0.62); cloud(g, 985, 440, 0.8);
    const hill = (y, a, l, col, ph) => { g.beginPath(); g.moveTo(0, GY); for (let x = 0; x <= DW; x += 12) g.lineTo(x, y - a * Math.sin(x / l + ph) - a * 0.4 * Math.sin(x / (l * 0.43) + 2 * ph)); g.lineTo(DW, GY); g.closePath(); g.fillStyle = col; g.fill(); };
    hill(742, 34, 170, '#a9a4e0', 0.4); hill(778, 24, 120, '#8bb7a0', 2.2); hill(806, 16, 210, '#9cbb52', 4);
    // the corn field, its rows run to one point far away
    g.save(); g.beginPath(); g.rect(0, 812, DW, 200); g.clip(); g.fillStyle = '#f6bd35'; g.fillRect(0, 812, DW, 200); for (let i = -26; i <= 26; i++) { const x = DW / 2 + i * 26, X = DW / 2 + i * 120; part(g, pg([x, 806], [x + 11, 806], [X + 54, 990], [X, 990]), i % 2 ? '#e39a1e' : '#ffd45c'); } for (let i = 0; i < 520; i++) { const y = 816 + 100 * r(), k = (y - 806) / 180; g.fillStyle = r() < 0.5 ? 'rgba(255,240,170,0.8)' : 'rgba(190,110,10,0.45)'; g.fillRect(r() * DW, y, 3 + 4 * k, 8 + 16 * k); } g.restore();
    // two olive trees
    for (const [x, y, s] of [[940, 872, 0.9], [742, 838, 0.5]]) { tube(g, [[x, y], [x - 14 * s, y - 50 * s], [x + 8 * s, y - 96 * s]], 26 * s, '#8a6242', 5 * s, '#4a3020'); part(g, [[-62, -118, 48], [-8, -156, 60], [56, -122, 52], [0, -104, 50]].map(([a, b, q]) => el(x + a * s, y + b * s, q * s)), '#6f9440', 6 * s, '#36521f'); for (let i = 0; i < 26; i++) { const a = r() * TAU, d = Math.sqrt(r()); g.fillStyle = r() < 0.6 ? '#93b85a' : '#577a30'; g.beginPath(); g.ellipse(x + 78 * s * d * Math.cos(a), y - 128 * s + 50 * s * d * Math.sin(a), 13 * s, 7 * s, r() * 3, 0, TAU); g.fill(); } }
    // the windmill (its sails turn, see draw)
    part(g, pg([116, 912], [142, 676], [228, 676], [254, 912]), lin(g, 116, 0, 254, 0, '#ffffff', '#fff6e2', '#d9c9b4'), 8); part(g, pg([128, 680], [185, 596], [242, 680]), lin(g, 128, 0, 242, 0, '#4f8fe8', '#2456a8'), 8); part(g, (q) => { q.moveTo(163, 912); q.lineTo(163, 862); q.arc(185, 862, 22, PI, 0); q.lineTo(207, 912); q.closePath(); }, '#7a4a28', 6); part(g, el(160, 758, 11, 14), '#3a5a8a', 5); part(g, el(212, 802, 11, 14), '#3a5a8a', 5);
    // the grass in front with poppies
    g.beginPath(); g.moveTo(0, GY + 6); g.lineTo(0, 912); for (let x = 0; x <= DW; x += 18) g.lineTo(x, 908 + 7 * Math.sin(x / 47) + 4 * Math.sin(x / 19)); g.lineTo(DW, GY + 6); g.closePath(); g.fillStyle = lin(g, 0, 900, 0, GY, '#b6d94a', '#7fbf38'); g.fill();
    for (let i = 0; i < 60; i++) tuft(g, r() * DW, r.range(925, 984), r.range(0.55, 1), r() < 0.5 ? '#a9d64a' : '#5fa12c', r); for (let i = 0; i < 24; i++) { const x = r() < 0.5 ? r.range(20, 290) : r.range(790, 1060), y = r.range(922, 970), s = r.range(0.7, 1.15); g.lineWidth = 4; g.strokeStyle = '#3f7a24'; g.beginPath(); g.moveTo(x, y + 22 * s); g.lineTo(x, y); g.stroke(); part(g, [el(x - 8 * s, y, 11 * s, 9 * s), el(x + 8 * s, y, 11 * s, 9 * s)], '#ff3b30', 3, '#8e1414'); part(g, el(x, y + 1, 4.4 * s), '#2a1010'); }
    holeBack(g, '#4a2a18', '#7d4c2a');
    // the heaps he dug out, and the sign
    for (const [x, s] of [[262, 1], [812, 1.15]]) { part(g, (q) => { q.moveTo(x - 82 * s, GY); q.quadraticCurveTo(x - 46 * s, GY - 58 * s, x - 6 * s, GY - 66 * s); q.quadraticCurveTo(x + 44 * s, GY - 58 * s, x + 84 * s, GY); q.closePath(); }, lin(g, 0, GY - 66, 0, GY, '#b97a45', '#84512c'), 7); for (let i = 0; i < 8; i++) part(g, el(x + r.range(-46, 46) * s, GY - r.range(8, 38) * s, r.range(4, 9), r.range(4, 7)), i % 2 ? '#d99a62' : '#6e4122'); }
    tube(g, [[905, GY], [905, 900], [905, 830]], 22, '#a9713f', 7); g.save(); g.translate(905, 836); g.rotate(-0.05); part(g, (q) => { q.moveTo(-124, -46); q.lineTo(118, -46); q.lineTo(124, 44); q.lineTo(-118, 46); q.closePath(); }, lin(g, 0, -46, 0, 46, '#f0c07a', '#cf9048'), 8); g.strokeStyle = 'rgba(120,70,30,0.4)'; g.lineWidth = 3; for (const y of [-20, 12]) { g.beginPath(); g.moveTo(-108, y); g.quadraticCurveTo(0, y + 8, 106, y - 2); g.stroke(); } g.font = '400 62px Lilita'; g.textAlign = 'center'; g.fillStyle = '#5a2a12'; g.fillText(T.spain || 'SPAIN', 0, 22); g.restore();
    return c;
  }

  function makeNZ() {
    const w = DW + SHIFT + 10, c = canvas(w, GY + 6), g = c.getContext('2d'), r = RNG(seed + 9); g.lineJoin = g.lineCap = 'round';
    g.fillStyle = lin(g, 0, 0, 0, 800, '#2f9fea', '#93dcfa', '#fff2d2'); g.fillRect(0, 0, w, GY + 6); cloud(g, 330, 470, 0.8); cloud(g, 1120, 440, 0.95); cloud(g, 720, 420, 0.55);
    // mountains with snow on top
    for (const [x, y, s] of [[250, 560, 250], [1010, 520, 300], [620, 610, 220], [1230, 600, 200]]) { const b = 800; part(g, pg([x - s, b], [x - 0.34 * s, y + 0.36 * (b - y)], [x, y], [x + 0.4 * s, y + 0.42 * (b - y)], [x + s, b]), '#7f97cf', 5, '#5a6fa8'); part(g, pg([x, y], [x + 0.4 * s, y + 0.42 * (b - y)], [x + s, b], [x + 0.1 * s, b], [x - 0.06 * s, y + 0.5 * (b - y)]), '#647bb8'); const d = b - y; part(g, pg([x, y], [x + 0.32 * s, y + 0.335 * d], [x + 0.2 * s, y + 0.31 * d], [x + 0.12 * s, y + 0.42 * d], [x, y + 0.3 * d], [x - 0.12 * s, y + 0.4 * d], [x - 0.2 * s, y + 0.27 * d], [x - 0.3 * s, y + 0.32 * d]), '#ffffff'); part(g, pg([x, y], [x + 0.32 * s, y + 0.335 * d], [x + 0.2 * s, y + 0.31 * d], [x + 0.12 * s, y + 0.42 * d], [x + 0.02 * s, y + 0.3 * d]), '#d5e2f8'); }
    g.fillStyle = lin(g, 0, 780, 0, 830, '#46bfe4', '#8be3f4'); g.fillRect(0, 782, w, 60); g.fillStyle = 'rgba(255,255,255,0.6)'; for (let i = 0; i < 26; i++) g.fillRect(r() * w, r.range(788, 826), r.range(16, 50), 3);
    const hill = (y, a, l, col, ph, ink) => { g.beginPath(); g.moveTo(-9, GY + 9); for (let x = -9; x <= w + 9; x += 12) g.lineTo(x, y - a * Math.sin(x / l + ph)); g.lineTo(w + 9, GY + 9); g.closePath(); g.fillStyle = col; g.fill(); g.strokeStyle = ink; g.lineWidth = 5; g.stroke(); };
    hill(838, 26, 190, '#8fd15a', 3.6, '#5da238'); hill(872, 20, 150, '#6cc044', 1.1, '#3f8a2a');
    for (const [x, y, s] of [[90, 838, 1], [330, 852, 1.1], [486, 846, 0.9], [800, 838, 1], [1180, 832, 1.1]]) { part(g, [el(x, y, 17 * s, 11 * s), el(x + 9 * s, y - 5 * s, 9 * s), el(x - 9 * s, y - 4 * s, 9 * s)], '#ffffff', 3, '#3d5a3a'); part(g, el(x - 20 * s, y - 4 * s, 6 * s, 7 * s), '#3b3340'); }
    // tree ferns
    for (const [x, y, s] of [[208, 930, 1], [1205, 926, 1.05]]) { tube(g, [[x, y], [x + 16 * s, y - 110 * s], [x + 4 * s, y - 220 * s]], 24 * s, '#6b4a36', 6, '#33211a'); for (let i = 0; i < 9; i++) { const a = -PI + (i / 8) * PI, X = x + 4 * s + Math.cos(a) * 128 * s, Y = y - 222 * s + Math.sin(a) * 62 * s + 46 * s; tube(g, [[x + 4 * s, y - 220 * s], [x + 4 * s + Math.cos(a) * 92 * s, y - 222 * s + Math.sin(a) * 96 * s - 26 * s], [X, Y]], 15 * s, i % 2 ? '#3fa23c' : '#59c24a', 5, '#1f5a2c'); } }
    g.beginPath(); g.moveTo(0, GY + 6); g.lineTo(0, 914); for (let x = 0; x <= w; x += 18) g.lineTo(x, 912 + 6 * Math.sin(x / 53 + 1) + 4 * Math.sin(x / 21)); g.lineTo(w, GY + 6); g.closePath(); g.fillStyle = lin(g, 0, 905, 0, GY, '#8fdf4a', '#4db536'); g.fill(); for (let i = 0; i < 80; i++) tuft(g, r() * w, r.range(928, 984), r.range(0.55, 1), r() < 0.5 ? '#a6ee5e' : '#3b9a2c', r); for (let i = 0; i < 16; i++) { const x = r() * w, y = r.range(930, 975); part(g, [0, 1, 2, 3, 4].map((k) => el(x + 7 * Math.cos((k * TAU) / 5), y + 6 * Math.sin((k * TAU) / 5), 5)), '#ffffff', 2, '#6a8a9a'); part(g, el(x, y, 4), '#ffc62e'); }
    holeBack(g, '#3a2620', '#6b4a38'); return c;
  }

  // the ground, cut open: the layers get hotter the deeper it goes. The hole is in the middle
  const DEEP = 3560;
  function makeSoil(nz) {
    const w = DW + (nz ? SHIFT + 10 : 0), c = canvas(w, DEEP), g = c.getContext('2d'), r = RNG(seed + 21 + nz), L = nz ? [[0, '#6a4632'], [210, '#a07448'], [590, '#6f8a92'], [1010, '#4d566e'], [1440, '#8c2f33'], [1860, '#e85a1c'], [2420, '#ff8a24']] : [[0, '#94592f'], [230, '#d3a05c'], [610, '#8f90a8'], [1040, '#5b5474'], [1460, '#94302e'], [1880, '#ea5d1c'], [2440, '#ff8a24']], X0 = DW / 2 - 215, X1 = DW / 2 + 215; g.lineJoin = g.lineCap = 'round';
    L.forEach(([y, col], i) => {
      const y1 = i + 1 < L.length ? L[i + 1][0] : DEEP, a = r() * 9, b = r() * 9, edge = (x) => (i ? y + 17 * Math.sin(x / 92 + a) + 9 * Math.sin(x / 37 + b) : 0); g.beginPath(); g.moveTo(0, DEEP); for (let x = 0; x <= w; x += 10) g.lineTo(x, edge(x)); g.lineTo(w, edge(w)); g.lineTo(w, DEEP); g.closePath(); g.fillStyle = lin(g, 0, y, 0, y1 + 40, rgba(shade(col, 0.1)), rgba(shade(col, -0.1))); g.fill(); if (i) { g.strokeStyle = 'rgba(28,14,30,0.6)'; g.lineWidth = 7; g.beginPath(); for (let x = 0; x <= w; x += 10) g.lineTo(x, edge(x)); g.stroke(); }
      const hot = i >= 4, n = Math.round((y1 - y) / (hot ? 9 : 3.6)); for (let j = 0; j < n; j++) { const x = r() * w, q = r.range(y + 34, y1 - 6), s = r.range(4, hot ? 46 : 17); part(g, el(x, q, s * (hot ? 1.9 : 1.3), s * 0.8, r.range(-0.3, 0.3)), rgba(shade(col, r() < 0.5 ? r.range(0.1, 0.3) : r.range(-0.28, -0.1)), hot ? 0.5 : 0.85)); }
    });
    const bone = (x, y, a, s) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); part(g, [(q) => q.rect(-52, -11, 104, 22), el(-56, -13, 17), el(-56, 13, 17), el(56, -13, 17), el(56, 13, 17)], '#fff4dc', 6); g.restore(); }, gem = (x, y, s, col) => { g.save(); g.translate(x, y); g.rotate(r.range(-0.5, 0.5)); g.scale(s, s); part(g, pg([-30, -8], [-14, -30], [16, -30], [32, -8], [0, 36]), col, 6); part(g, pg([-14, -30], [16, -30], [8, -8], [-8, -8]), 'rgba(255,255,255,0.55)'); part(g, pg([-8, -8], [8, -8], [0, 36]), 'rgba(255,255,255,0.25)'); g.restore(); };
    const snail = (x, y, s) => { part(g, el(x, y, 46 * s), '#f0dcb4', 6); g.strokeStyle = '#8a6a48'; g.lineWidth = 7 * s; g.beginPath(); for (let a = 0; a < 16; a += 0.2) g.lineTo(x + 2.7 * a * s * Math.cos(a), y + 2.7 * a * s * Math.sin(a)); g.stroke(); };
    // roots, a worm, bones, stones that shine
    for (let i = 0; i < 12; i++) { const x = r() < 0.5 ? r.range(10, X0 - 40) : r.range(X1 + 40, w - 10); tube(g, [[x, 0], [x + r.range(-30, 30), 50], [x + r.range(-60, 60), r.range(70, 130)]], r.range(5, 11), nz ? '#4a2f22' : '#6e3f1e', 0); }
    g.lineWidth = 32; g.strokeStyle = INK; const worm = () => { g.beginPath(); g.moveTo(X1 + 92, 150); g.quadraticCurveTo(X1 + 122, 96, X1 + 158, 146); g.quadraticCurveTo(X1 + 192, 194, X1 + 226, 140); }; worm(); g.stroke(); g.lineWidth = 19; g.strokeStyle = '#ff8fa0'; worm(); g.stroke(); part(g, el(X1 + 224, 138, 4), INK); part(g, el(X1 + 233, 146, 4), INK);
    bone(X1 + 150, 330, 0.5, 1); bone(X1 + 230, 470, -0.7, 0.8); bone(120, 520, 0.2, 0.9); snail(X0 - 110, 760, 1.1); snail(X1 + 190, 880, 0.85); for (let i = 0; i < 9; i++) gem(i % 2 ? r.range(50, X0 - 60) : r.range(X1 + 60, w - 60), r.range(680, 1400), r.range(0.6, 1.1), ['#46e0c0', '#ff6fb5', '#7fb4ff', '#ffe066'][i % 4]);
    if (!nz) { // a mole at home
      const x = 176, y = 330; part(g, el(x, y, 122, 82), '#4a2a16', 8); part(g, el(x, y + 6, 112, 70), '#2e190e'); part(g, el(x, y + 78, 104, 16), '#6e4122'); part(g, el(x + 4, y + 40, 60, 48), lin(g, 0, y - 10, 0, y + 90, '#6a6a86', '#44445e'), 7); part(g, el(x + 6, y - 2, 48, 44), '#6f6f8c', 7); part(g, el(x + 12, y + 14, 27, 19), '#ffc7b8', 5); part(g, el(x + 14, y + 4, 11, 8), '#ff5f78', 4); for (const s of [-1, 1]) { part(g, el(x + 8 + s * 21, y - 18, 14, 16), '#ffffff', 5); part(g, el(x + 13 + s * 21, y - 21, 6, 7), INK); } part(g, [el(x - 46, y + 62, 19, 14), el(x + 58, y + 62, 19, 14)], '#ffc7b8', 5); part(g, pg([x - 30, y - 44], [x + 42, y - 44], [x + 34, y - 70], [x - 22, y - 70]), '#ffd21f', 5); part(g, el(x + 6, y - 58, 10), '#fffbe0', 4);
    }
    // the hole: its far wall is round and dark, a ring of wood or steel every few metres
    g.save(); g.beginPath(); g.rect(X0, 0, X1 - X0, DEEP); g.clip(); g.fillStyle = lin(g, X0, 0, X1, 0, 'rgba(20,8,26,0.86)', 'rgba(28,12,32,0.56)', 'rgba(40,18,34,0.42)', 'rgba(26,10,30,0.7)'); g.fillRect(X0, 0, X1 - X0, DEEP); g.fillStyle = lin(g, 0, 300, 0, DEEP, 'rgba(255,120,20,0)', 'rgba(255,120,20,0.22)', 'rgba(255,150,30,0.5)', 'rgba(255,170,40,0.6)'); g.fillRect(X0, 300, X1 - X0, DEEP);
    for (let y = 250, i = 0; y < DEEP; y += 300, i++) { const st = y > 1100, f = (d) => (q) => { q.moveTo(X0 - 4, y + d); q.quadraticCurveTo(DW / 2, y + 62 + d, X1 + 4, y + d); q.lineTo(X1 + 4, y + 34 - d); q.quadraticCurveTo(DW / 2, y + 96 - d, X0 - 4, y + 34 - d); q.closePath(); }; part(g, f(0), lin(g, X0, 0, X1, 0, st ? '#5d6680' : '#6e4322', st ? '#b9c3d8' : '#c28647', st ? '#7a849c' : '#8a5830'), 7); for (const x of [X0 + 60, DW / 2, X1 - 60]) part(g, el(x, y + 17 + 31 * (1 - ((x - DW / 2) / 215) ** 2), 6), st ? '#eef2fa' : '#3a2010', 3); } g.restore();
    for (const x of [X0, X1]) { g.strokeStyle = INK; g.lineWidth = 11; g.beginPath(); for (let y = 0; y <= DEEP; y += 20) g.lineTo(x + 2.5 * Math.sin(y / 31) + 2 * Math.sin(y / 13 + x), y); g.stroke(); }
    // the grass hangs over the edge
    const gr = nz ? '#4db536' : '#7fbf38'; for (const [a, b] of [[0, X0 + 4], [X1 - 4, w]]) { part(g, (q) => { q.moveTo(a, -12); for (let x = a; x < b; x += 22) { q.quadraticCurveTo(x + 5, 20 + 16 * r(), x + 11, 26 + 16 * r()); q.quadraticCurveTo(x + 17, 18, Math.min(b, x + 22), 10); } q.lineTo(b, -12); q.closePath(); }, gr, 6); g.fillStyle = gr; g.fillRect(a, 0, b - a, 9); }
    return c;
  }

  // the Earth cut open, seen from outside. Radii of the core are to scale, crust and hole are far too thick
  const GS = 2.2, GM = 96;
  function makeGlobe() {
    const n = 2 * (GR + GM) * GS, c = canvas(n, n), g = c.getContext('2d'), r = RNG(seed + 71); g.scale(GS, GS); g.translate(GR + GM, GR + GM); g.lineJoin = g.lineCap = 'round';
    const at = (deg, f, s = 1) => { g.save(); g.rotate(deg * DEG); g.translate(0, -GR); g.scale(s, s); f(); g.restore(); };
    // things that stand on it: 0 is Spain, 180 New Zealand
    at(-13, () => { part(g, pg([-10, 2], [-7, -34], [7, -34], [10, 2]), '#fff6e2', 2.6); part(g, pg([-9, -33], [0, -46], [9, -33]), '#2f6fd0', 2.6); for (let i = 0; i < 4; i++) { g.save(); g.translate(0, -34); g.rotate(0.5 + (i * PI) / 2); part(g, pg([0, -2], [24, -5], [24, 4]), '#fff0c8', 2); g.restore(); } });
    for (const d of [11, 16, -20, 21]) at(d, () => { part(g, (q) => q.rect(-2, -14, 4, 16), '#7a5230', 1.6); part(g, [el(-7, -19, 8), el(6, -20, 9), el(0, -26, 8)], '#6f9440', 2.4); }, 0.95); at(-31, () => part(g, pg([-26, 3], [-8, -20], [2, -10], [12, -24], [28, 3]), '#9a93d0', 2.6)); at(27, () => part(g, pg([-14, 3], [0, -15], [14, 3]), '#c9a24a', 2.4));
    at(167, () => { for (const [x, h] of [[-20, 34], [16, 42], [2, 27]]) { part(g, pg([x - 19, 3], [x, -h], [x + 19, 3]), '#7f97cf', 2.6); part(g, pg([x - 7.6, -h * 0.58], [x, -h], [x + 7.6, -h * 0.58], [x + 2, -h * 0.48], [x - 3, -h * 0.62]), '#ffffff'); } }); at(190, () => { part(g, [el(-7, -14, 8), el(2, -17, 9), el(9, -13, 8), el(1, -10, 9)], '#ffffff', 2.4); part(g, el(-15, -18, 5.5, 6.5), '#f7d9c0', 2.2); for (const x of [-5, 6]) part(g, (q) => q.rect(x - 1.6, -6, 3.4, 8), '#5b4a52', 1.2); }); at(199, () => { part(g, (q) => q.rect(-2, -22, 4, 24), '#6b4a36', 1.6); for (const a of [-2.8, -2.2, -1.57, -0.95, -0.35]) tube(g, [[0, -22], [10 * Math.cos(a), -34 + 2 * Math.sin(a)], [19 * Math.cos(a), -22 + 9 * Math.sin(a)]], 3.4, '#4db83e', 1.8); });
    at(84, () => { part(g, el(0, 1, 26, 8), '#ffe08a', 2.4); tube(g, [[-2, 0], [2, -14], [8, -27]], 4, '#9a6a3a', 1.8); for (const a of [-2.9, -2.2, -1.2, -0.3]) tube(g, [[8, -27], [8 + 9 * Math.cos(a), -36], [8 + 18 * Math.cos(a), -26 + 6 * Math.sin(a)]], 4, '#46b13c', 1.8); }); at(118, () => { part(g, (q) => { q.moveTo(-20, -7); q.lineTo(20, -7); q.lineTo(13, 4); q.lineTo(-13, 4); q.closePath(); }, '#e8483a', 2.4); part(g, pg([-1, -9], [-1, -34], [16, -11]), '#ffffff', 2.2); }); at(262, () => { part(g, (q) => { q.moveTo(-26, 3); q.quadraticCurveTo(-20, -22, 4, -18); q.quadraticCurveTo(22, -14, 28, 3); q.closePath(); }, '#4a78d8', 2.6); part(g, el(-14, -6, 2.4), INK); for (const s of [-1, 1]) tube(g, [[-2, -20], [-2 + 2 * s, -34], [-2 + 11 * s, -33]], 3, '#bfeaff', 1.2); }); at(300, () => { part(g, pg([-24, 3], [-15, -20], [-2, -13], [8, -27], [22, 3]), '#eaf7ff', 2.4); });
    part(g, el(0, 0, GR), rad(g, 0, 0, GR - 30, GR, '#1f86d8', '#38b6f2'), 5);
    for (const [a, b] of [[-37, 32], [150, 205], [76, 93], [292, 309]]) part(g, (q) => { q.arc(0, 0, GR + 2, (a - 90) * DEG, (b - 90) * DEG); for (let d = b; d >= a; d -= 3) q.lineTo((GR - 13 - 4 * Math.sin(d * 0.9)) * Math.sin(d * DEG), -(GR - 13 - 4 * Math.sin(d * 0.9)) * Math.cos(d * DEG)); q.closePath(); }, a === 292 ? '#eef8ff' : '#62c742', 3);
    part(g, el(0, 0, 383), '#8a5430', 3, '#3a1c10'); for (let i = 0; i < 260; i++) { const a = r() * TAU, d = r.range(371, 381); part(g, el(d * Math.cos(a), d * Math.sin(a), r.range(1, 3)), r() < 0.5 ? '#b87a48' : '#5f3618'); }
    const cmb = CMB * GR, icb = ICB * GR; part(g, el(0, 0, 369), rad(g, 0, 0, cmb, 369, '#ff9a2e', '#f46a1e', '#cf3d1a', '#a82a18'), 3.4, '#4a1210');
    for (let i = 0; i < 19; i++) { const a = (i / 19) * TAU + r.range(-0.07, 0.07), d = r.range(268, 322), k = r.range(0.5, 1.02), x = d * Math.cos(a), y = d * Math.sin(a); g.save(); g.translate(x, y); g.rotate(a + r.range(0, 6)); g.scale(i % 2 ? k : -k, k); g.lineWidth = 11; g.strokeStyle = `rgba(255,${Math.round(r.range(170, 215))},100,0.34)`; g.beginPath(); for (let q = 0.6; q < 9.4; q += 0.15) g.lineTo(5.1 * q * Math.cos(q), 6 * q * Math.sin(q)); g.stroke(); g.restore(); }
    for (let i = 0; i < 420; i++) { const a = r() * TAU, d = Math.sqrt(lerp(cmb * cmb, 366 * 366, r())); part(g, el(d * Math.cos(a), d * Math.sin(a), r.range(0.9, 3.4)), r() < 0.5 ? 'rgba(255,214,130,0.5)' : 'rgba(120,20,10,0.35)'); }
    part(g, el(0, 0, cmb), rad(g, 0, 0, icb, cmb, '#fff48f', '#ffd52e', '#ffb014', '#ff8d10'), 3.6, '#7a200c'); for (let i = 0; i < 40; i++) { const a = r() * TAU, d = r.range(icb + 16, cmb - 14), l = r.range(0.16, 0.5); g.lineWidth = r.range(3, 9); g.strokeStyle = r() < 0.6 ? 'rgba(255,250,190,0.5)' : 'rgba(255,130,10,0.35)'; g.beginPath(); g.arc(0, 0, d, a, a + l); g.stroke(); }
    g.fillStyle = rad(g, 0, 0, icb * 0.8, icb * 2.1, 'rgba(255,255,230,0.95)', 'rgba(255,250,190,0.4)', 'rgba(255,240,150,0)'); g.beginPath(); g.arc(0, 0, icb * 2.1, 0, TAU); g.fill(); part(g, el(0, 0, icb), rad(g, 0, 0, 4, icb, '#ffffff', '#fffdf0', '#fff2b8'), 3, '#f29a1c');
    g.save(); g.beginPath(); g.arc(0, 0, GR, 0, TAU); g.clip(); g.fillStyle = lin(g, -GR, -GR, GR, GR, 'rgba(255,255,255,0.14)', 'rgba(255,255,255,0)', 'rgba(40,0,40,0.05)', 'rgba(40,0,50,0.34)'); g.fillRect(-GR, -GR, 2 * GR, 2 * GR); g.restore();
    // the hole: a glass pipe from one side to the other
    g.fillStyle = lin(g, -SH, 0, SH, 0, 'rgba(24,10,46,0.8)', 'rgba(34,16,58,0.5)', 'rgba(44,22,66,0.42)', 'rgba(24,10,46,0.72)'); g.fillRect(-SH, -GR - 4, 2 * SH, 2 * GR + 8); g.fillStyle = rad(g, 0, 0, 10, 190, 'rgba(255,248,200,0.62)', 'rgba(255,220,100,0.3)', 'rgba(255,180,40,0)'); g.fillRect(-SH, -200, 2 * SH, 400);
    for (let y = -GR + 34; y < GR; y += 61.5) part(g, (q) => { q.moveTo(-SH - 3, y); q.quadraticCurveTo(0, y + 11, SH + 3, y); q.lineTo(SH + 3, y + 8); q.quadraticCurveTo(0, y + 19, -SH - 3, y + 8); q.closePath(); }, lin(g, -SH, 0, SH, 0, '#8b93ab', '#eef2fb', '#a4adc4'), 1.8); g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(-SH + 8, -GR, 6, 2 * GR); g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(-SH + 18, -GR, 3, 2 * GR);
    for (const x of [-SH, SH]) { g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.moveTo(x, -GR - 5); g.lineTo(x, GR + 5); g.stroke(); } for (const s of [-1, 1]) part(g, el(0, s * (GR + 3), SH + 4, 8), lin(g, -SH, 0, SH, 0, '#3a2030', '#6a4450', '#3a2030'), 3.4);
    return c;
  }

  function makeSpace() {
    const c = canvas(DW, DH), g = c.getContext('2d'), r = RNG(seed + 33); g.fillStyle = lin(g, 0, 0, 0, DH, '#150c3c', '#2c1a6c', '#1a1048'); g.fillRect(0, 0, DW, DH);
    for (const [x, y, q, col] of [[150, 420, 520, '120,70,220'], [980, 1240, 560, '40,110,220'], [260, 1560, 460, '190,60,170'], [860, 250, 380, '60,80,210']]) { g.fillStyle = rad(g, x, y, 0, q, `rgba(${col},0.42)`, `rgba(${col},0.14)`, `rgba(${col},0)`); g.fillRect(0, 0, DW, DH); }
    for (let i = 0; i < 420; i++) { g.fillStyle = rgba(r.pick(['#ffffff', '#cfe0ff', '#ffe9b0']), r.range(0.3, 1)); g.beginPath(); g.arc(r() * DW, r() * DH, r.range(0.8, 3.2), 0, TAU); g.fill(); }
    for (let i = 0; i < 15; i++) { const x = r() * DW, y = r() * DH, s = r.range(9, 21); part(g, (q) => { for (let k = 0; k < 8; k++) { const a = (k * PI) / 4, l = k % 2 ? s * 0.24 : s; q[k ? 'lineTo' : 'moveTo'](x + l * Math.sin(a), y - l * Math.cos(a)); } q.closePath(); }, '#fff6d0'); }
    const mx = 962, my = 456; g.fillStyle = rad(g, mx, my, 40, 170, 'rgba(255,248,214,0.45)', 'rgba(255,248,214,0)'); g.fillRect(mx - 180, my - 180, 360, 360); part(g, el(mx, my, 60), rad(g, mx - 20, my - 22, 6, 86, '#fffbe8', '#efe3c0', '#bfae90'), 6); for (const [x, y, q] of [[-22, -18, 13], [18, 12, 17], [-12, 28, 9], [26, -26, 8]]) part(g, el(mx + x, my + y, q, q * 0.86), 'rgba(150,130,104,0.5)'); return c;
  }

  // ---------- the bull, 500 pixels tall, the origin in his middle ----------
  function bull(g, o) {
    const w = o.w, up = clamp(w), dn = clamp(-w), a = Math.abs(w), wob = (k) => Math.sin(o.t * 52 + k) * a, run = o.run || 0, rn = (k) => run * Math.sin(o.t * 24 + k), C = ['#8a6cf0', '#6547cc', '#432a9c'], LW = 9; g.lineJoin = g.lineCap = 'round';
    { const e = [206 + 10 * Math.sin(o.t * 9), 74 - 150 * up + 96 * dn + 12 * Math.sin(o.t * 9 + 1)]; tube(g, [[86, 150], [184, 176 - 70 * up], e], 15, C[1]); part(g, el(e[0] + 3, e[1] - 10 * (up - dn), 19, 28, 0.3), '#2c1a5c', LW); }
    for (const s of [-1, 1]) { const f = [s * (108 + 52 * up) + 16 * rn(s), 226 - 66 * up + 16 * dn + 20 * rn(1.6 + s) + 7 * wob(s)]; tube(g, [[s * 66, 168], [s * (104 + 30 * up), 188], f], 56, C[2]); part(g, el(f[0], f[1] + 12 - 14 * up, 35, 23, s * (0.1 - 0.8 * up)), '#2a1c4c', LW); }
    part(g, el(0, 104, 118, 114), rad(g, -40, 50, 10, 190, C[0], C[1], C[2]), LW); part(g, el(2, 132, 72, 74), 'rgba(196,180,255,0.62)');
    for (const s of [-1, 1]) { const h = [s * (166 + 34 * up - 26 * dn) + 14 * rn(3 + s), 74 - 128 * up + 92 * dn + 40 * rn(2.2 + 2 * s) + 9 * wob(2 + s)]; tube(g, [[s * 82, 58], [s * (140 + 8 * up), 84 - 40 * up], h], 46, C[1]); part(g, el(h[0] + s * 6, h[1] - 12 * up + 8 * dn, 30, 27), '#2a1c4c', LW); }
    // the scarf
    for (const [k, x] of [[0, -96], [1, -62]]) tube(g, [[-52, 32], [x - 14, 62 - 70 * up + 40 * dn], [x - 34 + 12 * wob(k), 104 - 176 * up + 60 * dn + 14 * Math.sin(o.t * 12 + k)]], 24, k ? '#ff5a4a' : '#d9241f'); part(g, el(0, 16, 104, 36), lin(g, 0, -20, 0, 54, '#ff5a4a', '#c91d1a'), LW); for (let i = -2; i <= 2; i++) part(g, el(i * 38, 30 - 2 * i * i, 6), '#fff0d8'); part(g, el(-52, 34, 19, 16), '#ff5a4a', 7);
    for (const s of [-1, 1]) { g.save(); g.scale(s, 1); g.translate(112, -128); g.rotate(0.34 - 1.5 * up + 0.7 * dn + 0.2 * wob(s) + 0.12 * Math.sin(o.t * 11)); part(g, (q) => { q.moveTo(-8, 0); q.bezierCurveTo(26, -40, 84, -40, 112, 4); q.bezierCurveTo(84, 36, 26, 34, -8, 0); }, C[1], LW); part(g, (q) => { q.moveTo(16, 0); q.bezierCurveTo(36, -20, 74, -20, 92, 3); q.bezierCurveTo(74, 20, 36, 18, 16, 0); }, '#ff9db0'); g.restore(); }
    for (const s of [-1, 1]) { g.save(); g.scale(s, 1); part(g, (q) => { q.moveTo(58, -218); q.bezierCurveTo(116, -222, 158, -240, 160, -322); q.bezierCurveTo(206, -252, 176, -180, 98, -168); q.closePath(); }, lin(g, 70, -190, 170, -320, '#fff3d6', '#ffe3ac', '#b98a58'), LW); g.restore(); }
    part(g, (q) => { q.moveTo(-126, -150); q.bezierCurveTo(-132, -232, -70, -248, 0, -248); q.bezierCurveTo(70, -248, 132, -232, 126, -150); q.bezierCurveTo(122, -78, 92, -24, 0, -24); q.bezierCurveTo(-92, -24, -122, -78, -126, -150); q.closePath(); }, rad(g, -36, -200, 10, 240, C[0], C[1], C[2]), LW);
    if (o.mouth === 'scream') { const k = 0.75 + 0.25 * a; part(g, el(0, 6, 50, 46 * k), '#5a0f26', LW); part(g, el(0, 28 * k, 31, 19 * k), '#ff6f86'); }
    // the soft nose with the cheeks: they flap in the wind
    part(g, [el(0, -46, 92, 54), ...[-1, 1].map((s) => el(s * 66, -46 - 34 * up + 18 * dn + 10 * wob(s * 2), 52 + 7 * a, 42 + 20 * a, s * 0.2 * up))], lin(g, 0, -110, 0, 14, '#ffe9cf', '#ffd6ae', '#f0b88c'), LW); for (const s of [-1, 1]) { part(g, el(s * 32, -66, 11, 15, s * 0.2), '#8a4038'); part(g, el(s * 78, -34 - 26 * up, 19, 12), 'rgba(255,120,120,0.42)'); }
    for (const [q, col] of [[21, INK], [10, '#ffc928']]) { g.lineWidth = q; g.strokeStyle = col; g.beginPath(); g.arc(0, -42 - 8 * up, 23, 0.1 * PI, 0.9 * PI); g.stroke(); }
    g.strokeStyle = '#7a2b2b'; g.lineWidth = 8; g.beginPath(); if (o.mouth === 'gulp') { g.moveTo(-30, 0); g.quadraticCurveTo(-16, -10, -4, -1); g.quadraticCurveTo(10, 8, 28, -3); } else if (o.mouth === 'grin') { g.moveTo(-46, -20); g.quadraticCurveTo(0, 22, 46, -20); } else if (o.mouth === 'flat') { g.moveTo(-26, 0); g.lineTo(26, -3); } g.stroke(); if (o.mouth === 'oh') part(g, el(0, 3, 17, 20), '#5a0f26', 6);
    for (const s of [-1, 1]) {
      const x = s * 50, y = -146, rx = 41, ry = 50; part(g, el(x, y, rx, ry), '#ffffff', 8); g.save(); g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.clip();
      if (o.dizzy) { g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); for (let q = 0; q < 14; q += 0.3) g.lineTo(x + 2.5 * q * Math.cos(q + s * o.t * 9), y + 2.9 * q * Math.sin(q + s * o.t * 9)); g.stroke(); } else { const px = x + 17 * o.look[0], py = y + 25 * o.look[1], k = o.small ? 0.66 : 1; part(g, el(px, py, 18 * k, 22 * k), '#160c2c'); part(g, el(px - 6 * k, py - 8 * k, 6.5 * k), '#ffffff'); }
      if (o.lid > 0) { g.fillStyle = rgba(C[1]); g.fillRect(x - 60, y - ry - 8, 120, (2 * ry + 12) * o.lid); g.strokeStyle = INK; g.lineWidth = 8; g.beginPath(); g.moveTo(x - 50, y - ry + (2 * ry + 4) * o.lid); g.lineTo(x + 50, y - ry + (2 * ry + 4) * o.lid); g.stroke(); } g.restore();
      const b = o.brow || 0; g.strokeStyle = '#2c1a5c'; g.lineWidth = 15; g.beginPath(); g.moveTo(s * 24, -211 - 13 * b - 8 * up); g.quadraticCurveTo(s * 52, -224 - 6 * up, s * 84, -208 + 12 * b - 6 * up); g.stroke();
    }
    part(g, [el(-22, -246, 21, 17, 0.4), el(6, -254, 24, 19), el(32, -245, 18, 15, -0.4)], '#2c1a5c', 6);
  }
  function hat(g) { g.lineJoin = g.lineCap = 'round'; part(g, el(0, 0, 112, 27), lin(g, 0, -27, 0, 27, '#ffdf8a', '#e9a93e'), 9); part(g, (q) => { q.moveTo(-64, 0); q.bezierCurveTo(-64, -78, -44, -92, 0, -92); q.bezierCurveTo(44, -92, 64, -78, 64, 0); q.quadraticCurveTo(0, 20, -64, 0); q.closePath(); }, lin(g, -64, 0, 64, 0, '#ffe9a6', '#ffd060', '#dc9a34'), 9); part(g, (q) => { q.moveTo(-64, -4); q.quadraticCurveTo(0, 17, 64, -4); q.lineTo(63, -31); q.quadraticCurveTo(0, -12, -63, -31); q.closePath(); }, '#e8322c'); g.strokeStyle = 'rgba(160,95,20,0.45)'; g.lineWidth = 3; for (const y of [-46, -62, -77]) { g.beginPath(); g.moveTo(-54, y); g.quadraticCurveTo(0, y + 15, 54, y); g.stroke(); } }
  // how high the hat is above his head, as a part of his height: it follows him a moment later, and when he stops at a turn it flies on a little
  const hatUp = (t) => { let q = 0; HATS.forEach((a, i) => { const l = i === 1 ? 0.38 : 0.42; if (t >= a && t < a + l) { const x = (t - a) / l; q = 0.13 * 4 * x * (1 - x); } }); const n = near(t); if (n.v > 0) { const e = 4060 * Math.max(0, -n.left - 0.12) ** 2; q = Math.max(q, Math.min(0.42, (n.y - e) / SZ)); } return q; };

  // ---------- the sheep, 480 pixels tall, the origin between its feet ----------
  function sheep(g, o) {
    const LW = 9, wool = (x, y, rx, ry, n, q, rot = 0) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, X = rx * Math.cos(a), Y = ry * Math.sin(a); return el(x + X * Math.cos(rot) - Y * Math.sin(rot), y + X * Math.sin(rot) + Y * Math.cos(rot), q * (1 + 0.12 * Math.sin(i * 2.4))); }), leg = (p) => { tube(g, p, 28, '#6a5560', LW); part(g, el(p[2][0], p[2][1] - 4, 21, 14), '#33262e', 7); }; g.lineJoin = g.lineCap = 'round';
    const coat = (x, y, rx, ry, rot = 0) => { part(g, [...wool(x, y, rx, ry, 13, 56, rot), el(x, y, rx, ry, rot)], '#fffdf6', LW); g.save(); g.beginPath(); for (const f of [...wool(x, y, rx, ry, 13, 56, rot), el(x, y, rx, ry, rot)]) { g.closePath(); f(g); } g.clip(); g.fillStyle = lin(g, x - 120, y - 150, x + 120, y + 180, 'rgba(255,255,255,0)', 'rgba(214,222,246,0.5)', 'rgba(150,160,205,0.75)'); g.fillRect(x - 300, y - 260, 600, 520); g.restore(); g.strokeStyle = 'rgba(120,130,170,0.55)'; g.lineWidth = 6; for (const [a, b] of [[-90, -40], [-10, -78], [70, -30], [-50, 40], [36, 34], [104, 50], [-110, 26]]) { g.beginPath(); g.arc(x + a * 0.9, y + b * 0.8, 21, 0.25, 2.5); g.stroke(); } };
    const head = (x, y, rot) => {
      const jx = 7 * Math.sin(o.chew), jy = 5 * Math.max(0, Math.cos(o.chew)); g.save(); g.translate(x, y); g.rotate(rot); for (const s of [-1, 1]) { g.save(); g.scale(s, 1); g.translate(56, -26); g.rotate(0.42); part(g, (q) => { q.moveTo(-6, 0); q.bezierCurveTo(20, -30, 66, -28, 88, 4); q.bezierCurveTo(64, 28, 20, 26, -6, 0); }, '#f3cdb2', LW); part(g, el(42, 1, 27, 9), '#f7a3a3'); g.restore(); }
      part(g, [el(0, 8, 64, 80), el(jx, 62 + jy, 47, 36)], lin(g, 0, -80, 0, 100, '#fff0df', '#fadcc4', '#e9bd9f'), LW); part(g, el(-15 + 0.4 * jx, 50, 6, 8, 0.3), '#8a5048'); part(g, el(15 + 0.4 * jx, 50, 6, 8, -0.3), '#8a5048'); g.strokeStyle = '#7a4038'; g.lineWidth = 6; g.beginPath(); g.moveTo(jx - 21, 76 + jy); g.quadraticCurveTo(jx, 71 + jy, jx + 21, 76 + jy); g.stroke();
      if (o.grass) for (let i = 0; i < 3; i++) tube(g, [[jx - 18, 77 + jy], [jx - 46, 74 + 9 * i + jy], [jx - 66 - 5 * i, 60 + 21 * i + 8 * Math.sin(o.chew + i)]], 7, i % 2 ? '#9be24e' : '#4aa52f', 4);
      if (o.shades) { for (const s of [-1, 1]) { part(g, (q) => { q.moveTo(s * 5, -24); q.lineTo(s * 59, -29); q.quadraticCurveTo(s * 62, 14, s * 34, 16); q.quadraticCurveTo(s * 8, 15, s * 5, -24); q.closePath(); }, lin(g, 0, -28, 0, 18, '#2a2440', '#5a4a90'), 7); part(g, pg([s * 32 - 14, -20], [s * 32 - 4, -21], [s * 32 - 16, 5], [s * 32 - 23, 2]), 'rgba(255,255,255,0.75)'); } tube(g, [[-8, -20], [0, -25], [8, -20]], 9, '#2a2440', 0); }
      else for (const s of [-1, 1]) { const X = s * 29, Y = -14; part(g, el(X, Y, 25, 25), '#ffffff', 7); g.save(); g.beginPath(); g.arc(X, Y, 25, 0, TAU); g.clip(); part(g, (q) => roundRectPath(q, X - 9 + 9 * o.look[0] - 11, Y - 1 + 6 * o.look[1], 27, 13, 6), '#160c2c'); g.fillStyle = '#eec3a4'; g.fillRect(X - 30, Y - 32, 60, 7 + 50 * lerp(0.48, 1.02, o.lid)); g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); g.moveTo(X - 28, Y - 25 + 50 * lerp(0.48, 1.02, o.lid)); g.lineTo(X + 28, Y - 25 + 50 * lerp(0.48, 1.02, o.lid)); g.stroke(); g.restore(); }
      part(g, [el(-34, -68, 27), el(0, -82, 33), el(34, -68, 27), el(0, -58, 34, 22)], '#fffdf6', LW); part(g, [el(-34, -68, 22), el(0, -82, 28), el(34, -68, 22), el(0, -60, 36, 20)], '#fffdf6'); g.restore();
    };
    if (!o.chair) { for (const x of [-52, 14, 92, 142]) leg([[x, -120], [x + 3, -60], [x + (x < 30 ? -2 : 4), -6]]); part(g, [el(246, -246, 27), el(258, -226, 22)], '#fffdf6', LW); coat(50, -214, 132, 66); head(-92, -318 + 2 * Math.sin(o.chew), 0.03); return; }
    // it has put out a chair
    tube(g, [[176, 0], [40, -90], [-104, -170]], 20, '#c98a4a', 8); tube(g, [[-86, 0], [70, -200], [226, -402]], 20, '#e0a560', 8); const seat = (d) => (q) => { q.moveTo(-98, -168 + d); q.quadraticCurveTo(74, -40 + d, 220, -396 + d); }; g.lineWidth = 58; g.strokeStyle = INK; g.beginPath(); seat(0)(g); g.stroke(); g.lineWidth = 42; g.strokeStyle = '#ffffff'; g.beginPath(); seat(0)(g); g.stroke(); g.setLineDash([30, 30]); g.lineCap = 'butt'; g.strokeStyle = '#ff4a42'; g.beginPath(); seat(0)(g); g.stroke(); g.setLineDash([]); g.lineCap = 'round';
    for (const [x, y] of [[-172, -196], [-160, -132]]) leg([[-10, -168], [-90, y + 10], [x, y]]); coat(62, -236, 104, 60, -0.5); head(20, -390, -0.05 + 0.02 * Math.sin(o.chew));
    const k = o.card; if (k > 0) { g.save(); g.translate(-70, -330); g.rotate(lerp(1.4, -0.12, k) + 0.03 * Math.sin(o.t * 7)); tube(g, [[70, 60], [20, 40], [0, 0]], 28, '#6a5560', LW); tube(g, [[0, 26], [0, -50], [0, -122]], 13, '#c98a4a', 7); part(g, (q) => roundRectPath(q, -134, -286, 268, 170, 22), '#ffffff', 10); g.font = '400 118px Lilita'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#e8322c'; g.fillText(T.card || '4/10', 0, -160); part(g, el(0, 8, 24, 20), '#33262e', 7); g.restore(); }
  }
  function roundRectPath(q, x, y, w, h, r) { q.moveTo(x + r, y); q.arcTo(x + w, y, x + w, y + h, r); q.arcTo(x + w, y + h, x, y + h, r); q.arcTo(x, y + h, x, y, r); q.arcTo(x, y, x + w, y, r); q.closePath(); }

  // ---------- words ----------
  const meas = canvas(8, 8).getContext('2d'), hookY = DH * ((preset.hook && preset.hook.y) ?? 0.08);
  const words = [[2.55, TM.core - 0.6, T.guess || ['DO YOU GET STUCK', 'IN THE MIDDLE?'], [86, 122]], [TM.core - 0.35, TM.core + 1.35, T.middle || ['NO!', 'FASTEST HERE!'], [104, 136]], [TM.core + 1.6, TM.nz - 0.75, T.guess2 || ['DO YOU FLY OUT', 'INTO SPACE?'], [92, 136]], [TM.nz + 0.34, TM.drop2 + 0.06, T.out || ['42 MINUTES LATER:', 'NEW ZEALAND'], [84, 140]], [TM.drop2 + 0.3, TM.nz2 + 0.25, T.back || ['AND BACK', 'FOREVER'], [112, 150], tSpain]].map(([a, b, lines, sizes, second]) => { let y = hookY; return { a, b, second, laid: lines.map((text, i) => { const f = fitFont(meas, text, 'Lilita', 400, sizes[i], DW * 0.86, 0.02); y += f.size * 0.8; const o = { text, size: f.size, w: f.w, y, color: i ? '#ffd23f' : '#ffffff' }; y += f.size * 0.22 + DH * 0.008; return o; }) }; });

  // ---------- the state: only time ----------
  let t = 0, nx = 0, climax = null, tmp = null, sprite = null; const events = [], curves = { wind: [], heat: [] };
  const look = (tt) => { // his face at time tt
    const h = hero(tt), n = h.n, o = { w: h.w, t: lt(tt), look: [0, 0], lid: 0, brow: 0, mouth: 'scream', run: 0, small: true };
    const gulp = (b) => { const x = b - tt; return x > 0 && x < 0.34; };
    if (n.i === 0 || n.i === 3) { if (tt <= TM.drop || tt >= TM.end - 0.3) Object.assign(o, { look: [0, 0.95], brow: 0.8, mouth: 'gulp', run: tt <= TM.drop ? sm(0, 0.1, tt) : 0, small: false }); if (tt < 0.5 && tt > 0.32) o.look = [0, 0]; }
    if (n.i === 1 && h.n.a > 0.5 && tt > TM.nz - 0.4 && tt < TM.drop2 + 0.02) { o.small = false; o.mouth = tt < TM.nz + 0.1 ? 'oh' : gulp(TM.drop2) ? 'gulp' : tt < TM.nz + 0.95 ? 'grin' : 'flat'; o.look = gulp(TM.drop2) ? [0, 0.95] : [0.95, tt < TM.nz ? -0.2 : 0.1]; o.brow = gulp(TM.drop2) ? 0.9 : 0.3; o.run = gulp(TM.drop2) ? 1 : 0; const b = tt - (TM.nz + 0.8); if (b > 0 && b < 0.14) o.lid = 1; }
    if (tt > TM.drop2 + 0.4 && tt < TM.nz2 + 0.4) o.dizzy = true;
    if (n.i === 2 && tt > TM.nz2 - 0.3 && tt < TM.drop3 + 0.02) { o.small = false; o.mouth = gulp(TM.drop3) ? 'gulp' : tt > CARD + 0.25 ? 'flat' : 'oh'; o.look = gulp(TM.drop3) ? [0, 0.95] : [0.95, -0.7]; o.brow = tt > CARD + 0.25 ? -0.9 : 0.4; o.lid = tt > CARD + 0.3 && !gulp(TM.drop3) ? 0.34 : 0; o.run = gulp(TM.drop3) ? 1 : 0; }
    if (tt > TM.core - 0.28 && tt < TM.core + 0.75) { o.mouth = 'oh'; o.small = false; o.brow = 0.6; }
    if (tt >= TM.core + 0.75 && tt < TM.nz - 0.4) { o.mouth = h.sp > 0.8 ? 'scream' : 'oh'; o.small = h.sp > 0.7; o.look = [0, -0.7]; o.brow = 0.5; }
    return { h, o };
  };

  return {
    get t() { return t; }, get count() { return Math.round(VTOP * speed(t)); }, get countAt() { return climax == null ? -9 : climax; }, get climax() { return climax; }, events, curves,
    step() { t += 1 / fps; while (nx < all.length && all[nx].t <= t + 1e-9) { const e = all[nx++]; events.push(e); if (e.type === 'climax') climax = TM.core; } const s = speed(t); curves.wind.push(+s.toFixed(4)); curves.heat.push(+(t < TM.nz ? Math.pow(s, 6) : 0.5 * Math.pow(s, 6)).toFixed(4)); },
    checksum() { const h = hero(t); return `${phase(t).toFixed(8)}|${h.x.toFixed(4)}|${h.y.toFixed(4)}|${h.size.toFixed(4)}|${t.toFixed(5)}`; },
    proof() {
      const rows = [], ms = (s) => `${Math.floor(s / 60)} min ${(s % 60).toFixed(0)} s`, fall = (acc, dt) => { let x = RE, v = 0, k = 0, top = 0, at = 0; for (;;) { v += (acc(x) * dt) / 2; x += v * dt; v += (acc(x) * dt) / 2; k += dt; if (-v > top) { top = -v; at = x; } if (v >= 0) return { t: k, top: top * 3.6, at, x }; } };
      const a = fall((x) => (-G * x) / RE, 0.05); // Newton's law in small steps, without the formula
      rows.push({ name: 'one way', ok: Math.abs(a.t - WAY) < 1 && Math.abs(WAY / 60 - 42.2) < 0.05 && Math.abs(a.x + RE) < 10, detail: `pi x sqrt(R / g) = ${ms(WAY)}; worked out in small steps ${ms(a.t)}, and he turns round ${((a.x + RE) / 1).toFixed(1)} m from the grass on the other side` });
      rows.push({ name: 'top speed', ok: Math.abs(a.top - VTOP) < 2 && Math.abs(a.at) < 2000, detail: `sqrt(g R) = ${Math.round(VTOP).toLocaleString('en-US')} km/h, in small steps ${Math.round(a.top).toLocaleString('en-US')} km/h, ${Math.abs(a.at / 1000).toFixed(1)} km from the middle` });
      // the film: distance and number on the screen have to belong together. Speed = how far the drawn bull gets in the time on his clock
      let worst = 0, back = 0; for (let q = TM.drop + 0.05; q < TM.end; q += 1 / fps) { const h = 1e-4, d = clock(q + h) - clock(q - h); if (d < -1e-9) back++; if (d <= 1e-6) continue; const v = (Math.abs(view(q + h).y - view(q - h).y) / AMP) * RE / d * 3.6; worst = Math.max(worst, Math.abs(v - VTOP * speed(q)) / VTOP); }
      rows.push({ name: 'the film', ok: worst < 0.002 && !back, detail: `the drawn bull moves as fast as the number says, all the time (largest difference ${(100 * worst).toFixed(3)}% of the top speed); his clock never runs backwards; four trips = ${ms(clock(TM.end))}` });
      const e0 = hero(0), e1 = hero(TM.end); rows.push({ name: 'the loop', ok: Math.hypot(e0.x - e1.x, e0.size - e1.size) < 1e-9 && speed(TM.end) < 1e-9, detail: 'the last picture is the first one: same place, no speed' });
      // the real Earth: density by depth (PREM, Dziewonski and Anderson 1981), the pull at a depth comes from the mass further in
      const D = [[1221.5, (x) => 13.0885 - 8.8381 * x * x], [3480, (x) => 12.5815 - 1.2638 * x - 3.6426 * x * x - 5.5281 * x ** 3], [5701, (x) => 7.9565 - 6.4761 * x + 5.5283 * x * x - 3.0807 * x ** 3], [5771, (x) => 5.3197 - 1.4836 * x], [5971, (x) => 11.2494 - 8.0298 * x], [6151, (x) => 7.1089 - 3.8045 * x], [6346.6, (x) => 2.691 + 0.6924 * x], [6356, () => 2.9], [6368, () => 2.6], [6371, () => 1.02]], N = 12742, dr = 6371e3 / N, gr = [0]; let m = 0; for (let i = 1; i <= N; i++) { const q = (i - 0.5) * dr; m += 4 * PI * q * q * 1000 * D.find((k) => q / 1000 <= k[0])[1](q / 6371e3) * dr; gr.push((6.6743e-11 * m) / (i * dr) ** 2); }
      const b = fall((x) => { const q = Math.min(N - 1e-6, Math.abs(x) / dr), i = Math.floor(q); return -Math.sign(x) * lerp(gr[i], gr[i + 1], q - i); }, 0.05); rows.push({ name: 'the real density', ok: Math.abs(b.t / 60 - 38.2) < 0.1, detail: `with a heavy core it takes ${ms(b.t)} (Klotz 2015: 38 minutes)` });
      // opposite points: turn the latitude round, go half way round in longitude
      const far = (la, lo, La, Lo) => { const u = [-la * DEG, (lo + 180) * DEG, La * DEG, Lo * DEG]; return 6371 * Math.acos(clamp(Math.sin(u[0]) * Math.sin(u[2]) + Math.cos(u[0]) * Math.cos(u[2]) * Math.cos(u[1] - u[3]), -1, 1)); }, w = far(41.31, -5.21, -41.29, 174.78); rows.push({ name: 'the other side', ok: w < 30, detail: `the point opposite Alaejos in Spain is ${w.toFixed(0)} km from Wellington in New Zealand` });
      return rows;
    },
    boxes(tt) { const out = [], b = (l) => ({ kind: 'text', text: l.text, x: OX + K * (DW / 2 - l.w / 2), y: OY + K * (l.y - l.size * 0.8), w: K * l.w, h: K * l.size * 1.1 }); for (const w of words) if (tt > w.a + 0.3 && tt < w.b - 0.15) w.laid.forEach((l, i) => { if (!i || !w.second || tt > w.second + 0.3) out.push(b(l)); }); return out; },
    draw(ctx) {
      const { h, o } = look(t), n = h.n, v = h.v, f = Math.round(t * fps); let sh = 0; for (const [a, s] of [...tIn.map((q) => [q.t, q.out ? 5 : 11]), [TM.core, 15]]) if (t >= a) sh = Math.max(sh, s * Math.exp(-9 * (t - a)));
      ctx.save(); ctx.translate(OX, OY); ctx.scale(K, K); ctx.beginPath(); ctx.rect(0, 0, DW, DH); ctx.clip(); ctx.lineJoin = ctx.lineCap = 'round'; ctx.save(); ctx.translate((hash(f, 1) - 0.5) * 2 * sh, (hash(f, 2) - 0.5) * 2 * sh);

      // ---------- the whole Earth ----------
      if (n.a < 1) {
        const sp = pic('space', makeSpace), gl = pic('globe', makeGlobe), zs = 1 + 0.05 * Math.log(v.z); ctx.save(); ctx.translate(DW / 2, MID); ctx.scale(zs * 1.04, zs * 1.04); ctx.translate(-DW / 2, -MID); ctx.drawImage(sp, 0, 0); ctx.restore();
        ctx.save(); ctx.translate(DW / 2, v.my); ctx.rotate(v.rot); ctx.scale(v.z, v.z); ctx.translate(0, -v.cam); ctx.fillStyle = rad(ctx, 0, 0, GR - 10, GR + 74, 'rgba(120,205,255,0.6)', 'rgba(110,170,255,0.16)', 'rgba(110,170,255,0)'); ctx.beginPath(); ctx.arc(0, 0, GR + 74, 0, TAU); ctx.fill(); ctx.drawImage(gl, -(GR + GM), -(GR + GM), 2 * (GR + GM), 2 * (GR + GM));
        // the core glows and breathes
        const gw = 0.24 + 0.08 * Math.sin(t * 7); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = rad(ctx, 0, 0, 20, 205, `rgba(255,236,150,${gw})`, `rgba(255,190,60,${gw * 0.4})`, 'rgba(255,170,30,0)'); ctx.beginPath(); ctx.arc(0, 0, 205, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
        // clouds go round
        for (const [a, d, s] of [[0.5, 446, 0.2], [2.35, 440, 0.17], [4.1, 452, 0.22], [5.4, 438, 0.15]]) { ctx.save(); ctx.rotate(a + t * 0.09 + PI / 2); ctx.translate(0, -d); cloud(ctx, 0, 0, s); ctx.restore(); }
        // drops fly when he goes from one layer into the next
        for (const q of tIn) { const g1 = (t - q.t) / 0.55; if (g1 < 0 || g1 > 1) continue; for (let i = 0; i < 14; i++) { const s = i % 2 ? 1 : -1, a = 0.25 + 1.0 * hash(i, 5), l = (34 + 70 * hash(i, 6)) * ease.out(g1); part(ctx, el(s * (SH * 0.6 + l * Math.cos(a)), -q.r * GR - l * Math.sin(a) * (q.out ? -1 : 1) + 46 * g1 * g1 * (q.out ? -1 : 1), (3 + 5 * hash(i, 7)) * (1 - g1)), i % 3 ? '#ffe45a' : '#ffffff', 1.4, '#b8400c'); } }
        ctx.restore();
        // rays behind him in the middle of the Earth
        const ry = sm(TM.core - 0.45, TM.core, t) * (1 - sm(TM.core + 0.7, TM.core + 1.5, t)); if (ry > 0) { ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(t * 0.7); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = rad(ctx, 0, 0, 60, 620, `rgba(255,246,190,${0.5 * ry})`, `rgba(255,220,90,${0.2 * ry})`, 'rgba(255,190,40,0)'); for (let i = 0; i < 12; i++) { ctx.rotate(TAU / 12); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(620, -74); ctx.lineTo(620, 74); ctx.closePath(); ctx.fill(); } ctx.restore(); }
        // lines of wind along the hole, sparks near the core
        const s = h.sp, dir = Math.sign(Math.sin(phase(t))) || 1; if (s > 0.08) { ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(v.rot); const u = v.size / 232; for (let i = 0; i < 18; i++) { const q = (hash(i, 3) + t * (1.5 + 1.3 * hash(i, 4))) % 1, y = -dir * (q - 0.32) * 390 * u, x = (hash(i, 1) - 0.5) * 2 * 92 * u, l = (34 + 96 * hash(i, 2)) * s * u; ctx.strokeStyle = `rgba(255,255,255,${(0.75 * s * Math.sin(PI * q)).toFixed(3)})`; ctx.lineWidth = (3 + 4 * hash(i, 8)) * u; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - dir * l); ctx.stroke(); }
          const hot = sm(0.86, 1, s); if (hot > 0) for (let i = 0; i < 16; i++) { const q = (hash(i, 11) + t * (1.2 + hash(i, 12))) % 1, a = hash(i, 13) * TAU, d = (70 + 150 * q) * u, k = (1 - q) * hot * 15 * u; part(ctx, (c) => { for (let j = 0; j < 8; j++) { const b = (j * PI) / 4 + i, l = j % 2 ? k * 0.3 : k; c[j ? 'lineTo' : 'moveTo'](d * Math.cos(a) + l * Math.cos(b), d * Math.sin(a) - dir * 60 * q * u + l * Math.sin(b)); } c.closePath(); }, i % 3 ? '#ffffff' : '#ffe14a', 2, '#e07a10'); } ctx.restore(); }
      }

      // ---------- the ends of the hole, from close by ----------
      if (n.a > 0) {
        let g = ctx; if (n.a < 1) { if (!tmp) tmp = canvas(DW, DH); g = tmp.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, DW, DH); }
        const nz = n.p, top = pic(nz ? 'nz' : 'spain', nz ? makeNZ : makeSpain), soil = pic(nz ? 'soil1' : 'soil0', () => makeSoil(nz)), x = -h.cx, cam = h.cam, vb = clamp(Math.abs(camY(near(t + 0.5 / fps).y, nz) - camY(near(t - 0.5 / fps).y, nz)), 0, 260) * 0.8, M = clamp(Math.ceil(vb / 8), 1, 26);
        for (let i = 0; i < M; i++) { const c = cam + (M > 1 ? (i / (M - 1) - 0.5) * vb : 0), y = GY - c; g.globalAlpha = 1 / (i + 1); if (y > -20) g.drawImage(top, x, -c); const y0 = Math.max(0, y), src = Math.max(0, -y), hh = Math.min(DEEP - src, DH - y0); if (hh > 0) g.drawImage(soil, 0, src, soil.width, hh, x, y0, soil.width, hh); } g.globalAlpha = 1;
        if (cam < 900) { // what moves up there
          g.save(); g.translate(x, -cam); g.lineJoin = g.lineCap = 'round';
          if (!nz) { g.save(); g.translate(185, 690); g.rotate(lt(t) * 2 + 0.3); for (let i = 0; i < 4; i++) { g.rotate(PI / 2); part(g, (q) => q.rect(0, -6, 176, 12), '#a9713f', 6); part(g, pg([34, 6], [172, 6], [172, 48], [34, 40]), '#fff3d2', 6); g.strokeStyle = 'rgba(140,90,40,0.6)'; g.lineWidth = 4; for (const q of [68, 102, 136]) { g.beginPath(); g.moveTo(q, 8); g.lineTo(q, 42); g.stroke(); } } part(g, el(0, 0, 15), '#e8483a', 7); g.restore(); }
          else { const chair = n.i === 2, bl = BLINK.some((a) => t >= a && t < a + 0.17) ? 1 : 0, s2 = 1.06; g.fillStyle = 'rgba(10,50,20,0.32)'; g.beginPath(); g.ellipse(982, 968, 210, 22, 0, 0, TAU); g.fill(); g.save(); g.translate(946, 966); g.scale(s2, s2); const still = t > BLINK[0] - 0.12 && t < BLINK[1] + 0.34; sheep(g, { t, chew: chair ? t * 9 : still ? 0 : t * 23, grass: !chair, look: [-0.7, 0], lid: bl, chair, shades: chair, card: chair ? ease.back((t - CARD) / 0.3) * (t > CARD ? 1 : 0) : 0 }); g.restore();
            if (chair) { g.save(); g.translate(742, 966); part(g, pg([-22, -58], [22, -58], [16, 0], [-16, 0]), 'rgba(255,170,60,0.95)', 7); tube(g, [[4, -50], [12, -80], [26, -104]], 6, '#ff5a8a', 4); part(g, (q) => { q.arc(-12, -66, 26, PI, 0); q.closePath(); }, '#46d0c0', 6); g.restore(); } }
          // earth crumbles from the edge when he goes past
          const e = t - (nz ? (n.i === 1 ? (t < TM.nz + 0.6 ? TM.nz - 0.36 : TM.drop2 + 0.24) : t < TM.nz2 + 0.6 ? TM.nz2 - 0.36 : TM.drop3 + 0.24) : t < TM.drop + 0.2 ? -0.36 : t < 2 ? TM.drop + 0.24 : TM.end - 0.36); if (e > 0 && e < 0.62) for (let i = 0; i < 16; i++) { const s = i % 2 ? 1 : -1, X = DW / 2 + s * (196 + 30 * hash(i, 21)) + s * 190 * e * hash(i, 22), Y = GY - 8 - 560 * e * (0.5 + hash(i, 23)) + 1500 * e * e; part(g, el(X, Y, (6 + 9 * hash(i, 24)) * (1 - e / 0.62)), nz ? '#6a4632' : '#b97a45', 4); }
          g.restore();
        }
        // warm light from far below, and the walls run away in streaks
        g.fillStyle = lin(g, 0, 1180, 0, DH, 'rgba(255,120,20,0)', `rgba(255,130,20,${0.42})`); g.fillRect(DW / 2 - 210 + x, Math.max(1180, GY - cam), 420, DH); const fast = clamp((Math.abs(n.v) - 900) / 4200); if (fast > 0) for (let i = 0; i < 30; i++) { const q = (hash(i, 31) + t * (2.2 + 2 * hash(i, 32)) * (n.v > 0 ? -1 : 1) + 40) % 1, X = x + DW / 2 + (hash(i, 33) - 0.5) * 2 * (i % 3 ? 200 : 530), l = (120 + 340 * hash(i, 34)) * fast; g.strokeStyle = `rgba(255,250,230,${(0.55 * fast).toFixed(3)})`; g.lineWidth = 4 + 5 * hash(i, 35); g.beginPath(); g.moveTo(X, q * (DH + 500) - 250); g.lineTo(X, q * (DH + 500) - 250 + l); g.stroke(); }
        if (n.a < 1) { ctx.globalAlpha = n.a; ctx.drawImage(tmp, 0, 0); ctx.globalAlpha = 1; }
      }

      // ---------- him ----------
      if (!sprite) sprite = canvas(860, 900); { const g = sprite.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, 860, 900); g.translate(430, 500); bull(g, o); const heat = (1 - n.a) * sm(0.55, 1, h.sp); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; if (heat > 0) { g.fillStyle = rad(g, 430, 760, 40, 720, `rgba(255,214,70,${0.42 * heat})`, `rgba(255,160,40,${0.16 * heat})`, 'rgba(255,160,40,0)'); g.fillRect(0, 0, 860, 900); } g.globalCompositeOperation = 'source-over'; }
      const k = h.size / 500, st = 1 + 0.12 * Math.abs(h.w) * (n.a > 0 ? clamp(Math.abs(n.v) / 2600) : 0.5), tilt = 0.05 * Math.sin(lt(t) * 5) * (0.4 + h.sp) + (1 - h.hang) * 0.05 * Math.sin(lt(t) * 18) * h.sp + 0.5 * Math.sin(v.rot) * (1 - n.a);
      ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(tilt); ctx.scale(k / Math.sqrt(st), k * st); ctx.drawImage(sprite, -430, -500); const hu = n.a * hatUp(t) + (1 - n.a) * (0.2 * clamp(h.w) + sm(0.8, 1, h.sp) * (0.13 + 0.05 * Math.sin(t * 6))); ctx.translate(16 * Math.sin(lt(t) * 9) * clamp(hu * 3), -240 - hu * 500); ctx.rotate(-0.07 + 0.35 * Math.sin(lt(t) * 8) * clamp(hu * 2.4)); hat(ctx); ctx.restore();
      // sweat drops while he hangs there
      for (const b of [TM.drop, TM.drop2, TM.drop3]) { const q = (t - b + 0.36) / 0.36; if (q > 0 && q < 1) for (const s of [-1, 1]) { const X = h.x + s * (150 + 46 * q) * k, Y = h.y - (170 + 60 * q - 70 * q * q) * k; part(ctx, (c) => { c.moveTo(X, Y - 20 * k); c.quadraticCurveTo(X + 17 * k, Y + 8 * k, X, Y + 15 * k); c.quadraticCurveTo(X - 17 * k, Y + 8 * k, X, Y - 20 * k); c.closePath(); }, '#8fe0ff', 5); } }
      ctx.restore();

      // ---------- words ----------
      for (const w of words) { if (t < w.a || t > w.b) continue; w.laid.forEach((l, i) => { const a0 = i && w.second ? w.second : w.a; if (t < a0) return; const s = ease.back((t - a0) / 0.32), a = clamp((t - a0) / 0.1) * clamp((w.b - t) / 0.15), my = w.second ? l.y - l.size * 0.3 : (w.laid[0].y + w.laid[w.laid.length - 1].y) / 2; ctx.save(); ctx.globalAlpha = a; ctx.translate(DW / 2, my); ctx.scale(s, s); ctx.translate(-DW / 2, -my); extruded(ctx, l.text, DW / 2, l.y, { size: l.size, color: l.color, depth: i ? 0.075 : 0.045, depthColor: rgba(shade(l.color, -0.62)), outline: 0.11, outlineColor: '#140a26', spacing: 0.02 }); ctx.restore(); }); }
      ctx.restore();
    },
  };
}
