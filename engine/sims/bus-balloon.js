// bus-balloon: a bus full of animals brakes. Everybody flies forward, the helium balloon goes backward. In a bus that brakes or
// speeds up with a, "down" is tilted by atan(a / g): a strap hangs along the new down, the string of a balloon points exactly the
// other way. Both follow the same acceleration curve through a small spring (motion), and proof() measures the settled angles on
// the picture that is drawn. The bus has its own clock (bus): the film slows it down, runs it back for the replay with the air
// made visible, and lets it go again. The passengers fly with the same push. The air is a few hundred times too lumpy (dots that
// push each other and the balloon), the sizes and the hard start are a cartoon.
import { RNG } from '../core/rng.js';
import { rgba, shade, mix, clamp, lerp, ease, canvas, extruded, fitFont } from '../core/gfx.js';

const TAU = Math.PI * 2, INK = '#1d1430', { sin, cos, min, max, abs, floor, hypot, sqrt, exp, atan, atan2, PI } = Math, DEG = PI / 180, G = 9.81;
const hash = (a, b = 0) => { const x = sin(a * 127.1 + b * 311.7) * 43758.5453; return x - floor(x); };
const ramp = (a, b, t) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };
const key = (t, K, e = ease.inOut) => { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t < K[i][0]) { const [a, u] = K[i - 1], [b, v, f] = K[i], x = (f || e)((t - a) / (b - a)); return Array.isArray(u) ? u.map((q, j) => lerp(q, v[j], x)) : lerp(u, v, x); } return K[K.length - 1][1]; };
// the bus inside: x to the front, y down, the floor is y = 0. PX = pixels in a metre
const X0 = -450, X1 = 450, TOP = -700, RAIL = -664, SEAT = -95, ROAD = 200, PX = 290, ANCHOR = [-30, -92], STRING = 262, KNOT = 14, BR = 104, BW = 92, REACH = STRING + KNOT + BR;
const WHEELS = [-262, 262], WR = 98, STRAPS = [[-385, 118], [-250, 118], [120, 100, 'bird'], [262, 118], [372, 118]];

// ---------- small drawing tools ----------
const shape = (f) => { const p = new Path2D(); f(p); return p; };
const oval = (x, y, a, b, r = 0) => shape((p) => p.ellipse(x, y, a, b, r, 0, TAU));
const box = (x, y, w, h, r = 0) => shape((p) => p.roundRect(x, y, w, h, r));
const line = (...q) => shape((p) => q.forEach((c, i) => (i ? (c.length === 2 ? p.lineTo(...c) : c.length === 4 ? p.quadraticCurveTo(...c) : p.bezierCurveTo(...c)) : p.moveTo(...c))));
const closed = (...q) => { const p = line(...q); p.closePath(); return p; };
const inked = (g, p, fill, w = 13) => { g.lineJoin = g.lineCap = 'round'; if (w) { g.lineWidth = w; g.strokeStyle = INK; g.stroke(p); } g.fillStyle = fill; g.fill(p); };
const stroke = (g, p, w, col = INK) => { g.lineJoin = g.lineCap = 'round'; g.lineWidth = w; g.strokeStyle = col; g.stroke(p); };
const inside = (g, p, f, rule) => { g.save(); g.clip(p, rule || 'nonzero'); f(); g.restore(); };
const soft = (g, x, y, r, col, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, rgba(col, a)); q.addColorStop(1, rgba(col, 0)); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
const lit = (g, p, x, y, r, a = 0.42, b = 0.26) => inside(g, p, () => { soft(g, x - r * 0.42, y - r * 0.55, r * 0.95, '#ffffff', a); soft(g, x + r * 0.62, y + r * 0.72, r * 1.05, INK, b); }); // light from the top left, shade at the bottom right
const limb = (g, q, w, col) => { const p = line(q[0], [...q[1], ...q[2]]); stroke(g, p, w + 13); stroke(g, p, w, col); };
const mixP = (a, b, k) => a.map((q, i) => q.map((v, j) => lerp(v, b[i][j], k)));

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, T = P.texts || {}, K = min(W, H) / 1080, seed = preset.seed ?? 1, tail = preset.tail ?? 3.6;
  const C = { bus: '#ffc424', bus2: '#f2901c', stripe: '#ef3b4b', wall: '#d9f6ee', wall2: '#9fdfd3', dado: '#35aea6', balloon: '#ff2d42', cat: '#ff9b3d', cat2: '#e0741c', dog: '#cf8f50', dog2: '#7f4b2c', cow: '#fffaf2', cow2: '#4b3330', pig: '#ffa3b8', pig2: '#ff7898', hat: '#5a35c8', bird: '#2f9dff', ...(preset.palette || {}) };
  const AG = P.brake ?? 0.7, LEAN = atan(AG), V0 = (P.speed ?? 41) / 3.6, BPM = (P.bpm ?? 226) / 60;

  // ---------- the timetable: film times ----------
  const tSlow = 2.0, t1 = 2.85, tHold = 4.3, tRew = 5.25, tAir = 5.7, tRush = 6.05, tAir1 = 8.5, tGo = 8.78, tEase = tGo + 1.0, tParty = P.party ?? 10.55;
  const quick = P.beats ?? [1.12, 1.2, 1.3, 1.42, 1.56, 1.72], D = quick.map((q) => 4 / (BPM * q)), sw = []; D.reduce((a, d) => { sw.push(a); return a + d; }, tParty); // how much faster the tune is in every round; one bar of it per round
  const tQuiet = sw[sw.length - 1] + D[D.length - 1], tC = Math.round((tQuiet + (P.quiet ?? 0.8)) * fps) / fps, tEnd = tC + tail, tMove = tEnd - 0.8, tQuack = 2.36;
  // ---------- the clock in the bus: [film, bus] ----------
  const B1 = 2.06, G1 = B1 + 1.62, G2 = G1 + 1.22, Q = G2 + (tQuiet - tParty), F1 = Q + 0.05;
  const push = [[0, 0], [B1, -AG], [G1, AG], ...sw.map((t, i) => [G2 + (t - tParty), i % 2 ? AG : -AG]), [F1, -AG]], speedAt = (n) => { let v = V0; for (let i = 0; i < n; i++) v += push[i][1] * G * (push[i + 1][0] - push[i][0]); return v; };
  const vC = speedAt(push.length - 1), STOP = F1 + vC / (AG * G), tStop = tC + 0.75 + max(0, STOP - F1 - 0.75) / 0.36; push.push([STOP, 0], [STOP + (tMove - tStop), 0.3]);
  const clock = [[0, 0], [tSlow, 2], [t1, B1], [tHold, B1 + 1.45], [tRew, B1 + 1.58], [tAir, B1 - 0.09], [tRush, B1], [tAir1, B1 + 1.5], [tGo, G1], [tEase, G1 + 1], [tParty, G2], [tQuiet, Q], [tC, F1], [tC + 0.75, F1 + 0.75], [tStop, STOP], [tEnd + 1, STOP + (tEnd + 1 - tStop)]];
  const bus = (t) => { let i = 1; while (i < clock.length - 1 && t >= clock[i][0]) i++; const [a, u] = clock[i - 1], [b, v] = clock[i], k = clamp((t - a) / (b - a)); return u + (v - u) * (v < u ? ease.inOut(k) : k); };
  const films = (s) => { const o = []; for (let i = 1; i < clock.length; i++) { const [a, u] = clock[i - 1], [b, v] = clock[i]; if (v > u && s >= u && s < v) o.push(a + ((s - u) / (v - u)) * (b - a)); } return o; };
  const pushAt = (s) => { let a = 0; for (const [u, v] of push) { if (s < u) break; a = v; } return a; };
  if (preset.hook && preset.hook.until == null) preset.hook.until = t1 + 0.02;

  // ---------- who sits where: at home, thrown to the front, thrown to the back: [x, y, turn]; pull = how fast they fly ----------
  const WHO = [
    { id: 'pig', pull: 11, home: [-338, SEAT, 0], front: [70, -40, 0.3], back: [-364, -56, -0.06], arc: 60 },
    { id: 'dog', pull: 16, home: [-196, SEAT, 0], front: [196, -262, 0.08], back: [-286, -322, -0.12], arc: 60 },
    { id: 'cow', pull: 30, home: [132, SEAT, 0], front: [346, -336, -0.04], back: [-196, -34, -0.22], arc: 40 },
  ];

  // ---------- motion: everything that follows from the push, on the clock of the bus ----------
  const DT = 1 / 240, M = (() => {
    const n = Math.ceil((bus(tEnd + 0.5) + 0.2) / DT) + 2, A = () => new Float64Array(n), o = { n, v: A(), s: A(), strap: A(), ball: A(), ballV: A(), nose: A(), cat: A(), u: WHO.map(A), du: WHO.map(A), sq: WHO.map(A), hits: [] };
    let v = V0, s = 0; const spring = (w, z) => ({ x: 0, v: 0, go(goal) { this.v += (w * w * (goal - this.x) - 2 * z * w * this.v) * DT; this.x += this.v * DT; return this.x; } });
    const st = spring(P.strapSpring ?? 10, 0.36), ba = spring(P.stringSpring ?? 8.4, 0.44), no = spring(13, 0.34), ca = spring(15, 0.5), who = WHO.map(() => ({ u: 0, d: 0, q: 0 }));
    for (let i = 0; i < n; i++) {
      const c = i * DT, a = pushAt(c), tilt = atan(-a), f = -a / AG, rest = 1 - min(1, abs(f)); // tilt: how far "down" leans to the front
      o.v[i] = v; o.s[i] = s; o.strap[i] = st.x; o.ball[i] = ba.x; o.ballV[i] = ba.v; o.nose[i] = no.x; o.cat[i] = ca.x;
      v = max(0, v + a * G * DT); s += v * DT; st.go(tilt); ba.go(-tilt); no.go(0.036 * f); ca.go(tilt);
      const k = sw.findIndex((t, j) => c >= G2 + t - tParty && c < G2 + t - tParty + D[j]), hard = k < 0 ? 1 : max(1, (0.68 / D[k]) ** 2);
      who.forEach((q, j) => {
        o.u[j][i] = q.u; o.du[j][i] = q.d; o.sq[j][i] = q.q; q.d += (WHO[j].pull * hard * f - (2 + 34 * rest) * q.u - (0.5 + 7 * rest) * q.d) * DT; q.u += q.d * DT; q.q *= 1 - 7 * DT;
        if (abs(q.u) > 1) { const side = Math.sign(q.u); q.u = side; if (q.d * side > 0.9) { if (!o.hits.some((h) => h.j === j && c - h.s < 0.2)) o.hits.push({ s: c, j, side, v: min(1, abs(q.d) / 7) }); q.q = max(q.q, min(1, abs(q.d) / 6)); q.d *= -0.2; } else q.d = 0; }
      });
    } return o;
  })();
  const at = (arr, s) => { const x = clamp(s / DT, 0, M.n - 2), i = floor(x); return arr[i] + (arr[i + 1] - arr[i]) * (x - i); };
  const nose = (s) => at(M.nose, s), hop = (s) => { const q = at(M.s, s), k = clamp(at(M.v, s) / 9); return k * (5 * sin(q * 2.1) + 3.2 * sin(q * 3.7 + 1) + 2.2 * sin(q * 6.1 + 2)); }; // the springs of the bus
  // where the string and a strap end, in the bus (the picture of the bus dips its nose, the string and the straps don't care)
  const stringEnd = (s, L = STRING) => { const a = at(M.ball, s) - nose(s); return [ANCHOR[0] + L * sin(a), ANCHOR[1] - L * cos(a), a]; };
  const strapEnd = (s, q) => { const a = at(M.strap, s) + nose(s); return [q[0] + q[1] * sin(a), RAIL + q[1] * cos(a), a]; };

  // the pig's hat at the last brake: it is heavy too, so it flies to the front with the same push and lands on the cat's cap; when the bus
  // stands still the cat rocks back and tosses it onto the balloon. catTop = where a hat sits on the cat: [x, y, turn]
  const tHat = tC + 0.06, sHat = bus(tHat), HU = 0.7, tOn = films(sHat + HU).pop(), tToss = tStop + 0.06, tLand = tToss + 0.44;
  const catTop = (s) => { const a = clamp(at(M.cat, s), -0.5, 0.75), r = a * 0.27, A = a * 0.37, x = 14 + 8 * a, y = -218 + 26 * max(0, a); return [316 + x * cos(r) - y * sin(r) + 3 * cos(A) + 80 * sin(A), SEAT + x * sin(r) + y * cos(r) + 3 * sin(A) - 80 * cos(A), A - 0.1]; };
  function hatAt(t, s) { // [x, y, turn] while nobody holds it or the cat wears it
    const u = s - sHat; if (u < HU) { const p = seat(0, sHat), x0 = p.x, y0 = p.y - 262, c = catTop(sHat + HU), q = u / HU, ax = AG * G * PX, ay = 0.62 * G * PX; return [x0 + (c[0] - x0 - (ax * HU * HU) / 2) * q + (ax * u * u) / 2, y0 + (c[1] - y0 - (ay * HU * HU) / 2) * q + (ay * u * u) / 2, lerp(-0.1, c[2] + TAU, q)]; }
    if (t < tToss) { const c = catTop(s), v = t - tOn; return [c[0], c[1] - 22 * abs(sin(v * 13)) * exp(-v * 8), c[2]]; }
    const q = clamp((t - tToss) / (tLand - tToss)), c = catTop(bus(tToss)), b = stringEnd(s, STRING + KNOT + 2 * BR - 10); return [lerp(c[0], b[0], q), max(TOP + 116, lerp(c[1], b[1], q) - 280 * q * (1 - q)), lerp(c[2], b[2] + 0.08 - TAU, q)];
  }

  // ---------- events ----------
  const all = [], add = (t, type, o = {}) => all.push({ t: +t.toFixed(5), type, x: 0.5, ...o });
  add(0.32, 'pop', { p: 1, x: 0.35 }); add(0.58, 'pop', { p: 1.26, x: 0.65 }); for (const [i, t] of [0.86, 1.12, 1.38, 1.64].entries()) add(t, 'tick', { p: i % 2 ? 1.26 : 1 });
  add(tQuack, 'quack', { v: 0.55, x: 0.8 }); add(tQuack + 0.16, 'quack', { v: 0.4, x: 0.8 });
  for (const h of M.hits) for (const t of films(h.s)) if (t < tEnd - 0.4) { const slow = t > tAir && t < tGo; add(t, 'hit', { p: [0.8, 1.15, 0.92][h.j], v: (slow ? 0.35 : t >= tC ? 1 : t < tRew ? 0.7 : 0.58) * (0.5 + 0.5 * h.v), x: h.side > 0 ? 0.8 : 0.2 }); if (!slow) add(t + 0.012, 'boing', { p: [0.8, 1.25, 1][h.j] * (h.side > 0 ? 1 : 0.84), v: 0.7 }); }
  const brakes = [t1, tC, ...sw.filter((_, i) => i % 2 === 0)], goes = [tGo, ...sw.filter((_, i) => i % 2)]; brakes.forEach((t) => add(t, 'brake', { v: t === t1 || t === tC ? 1 : 0.6 })); goes.forEach((t) => add(t, 'go', { v: t === tGo ? 0.7 : 0.55 }));
  add(t1 + 0.24, 'honk', { v: 0.9, x: 0.85 }); add(t1 + 0.5, 'mark', { p: 1 }); add(tGo + 0.3, 'mark', { p: 1.335 }); for (let i = 0; i < 11; i++) add(tRew + 0.02 + 0.04 * i, 'rew', { p: 1 + 0.12 * i });
  for (let i = 0; i < 9; i++) add(tRush + 0.55 + 0.17 * i, 'push', { p: 1 + 0.07 * i, v: 0.4 + 0.05 * i, x: 0.4 }); add(tRush + 0.1, 'rush'); add(tQuiet + 0.34, 'quack', { v: 0.5, x: 0.85 });
  add(tC, 'climax'); add(tC + 0.2, 'honk', { v: 1, x: 0.85 }); add(tOn, 'hat', { p: 0.8, x: 0.8 }); add(tToss, 'hat', { p: 1.15, x: 0.7 }); add(tLand, 'hat', { p: 1.6 }); const tDuck = tC + 0.45; for (let i = 0; i < 5; i++) add(tDuck + 0.5 + 0.42 * i + (i % 2) * 0.05, 'quack', { v: 0.75 - 0.05 * i, x: 0.8 - 0.14 * i }); for (let i = 0; i < 18; i++) add(tDuck + 0.2 + i * 0.13, 'step', { p: i % 2 ? 1.2 : 1, x: 0.85 - i * 0.04 });
  all.sort((a, b) => a.t - b.t);
  // the tune: how fast it runs. Eight beats, silence, the crash, two bars, the rewind, two slow bars, two bars, one bar per round, silence, the ending
  const flow = [[0, tSlow - 0.02, 7.9], [t1 + 0.42, tRew - 0.05, 8.1 + 1], [tAir + 0.05, tGo - 0.05, 8], [tGo, tParty, 8], ...sw.map((t, i) => [t, t + D[i], 4]), [tC + 0.5, tEnd, (tEnd - tC - 0.5) * BPM * 1.12]], tempo = (t) => { for (const [a, b, n] of flow) if (t >= a && t < b) return n / (b - a) / BPM; return 0; };

  // ---------- the air: soft dots that push each other, the walls and the balloon ----------
  let airFilm = null; const AF0 = floor((tAir - 0.1) * fps), AF1 = Math.ceil((tGo + 0.5) * fps);
  function makeAir() {
    const r = RNG(seed * 31 + 7), q = [], gap = P.airGap ?? 78; for (let j = 0; j < 14; j++) for (let i = 0; i < 16; i++) { const x = X0 + 40 + i * gap + (j % 2) * gap * 0.5, y = -38 - j * gap * 0.87; if (x < X1 - 30 && y > TOP + 30) q.push({ x: x + r.range(-9, 9), y: y + r.range(-9, 9), px: 0, py: 0, vx: 0, vy: 0, r: r.range(28, 36), k: q.length }); }
    const out = [], n = q.length;
    for (let f = AF0; f <= AF1; f++) {
      const steps = f === AF0 ? 30 : 3; for (let z = 0; z < steps; z++) {
        const t = (f + z / steps) / fps, s = bus(t), rate = clamp((bus(t + 0.02) - bus(t - 0.02)) / 0.04, 0, 1), still = t < tRush, a = still ? 0 : -pushAt(s) / AG, e = still ? [ANCHOR[0], ANCHOR[1] - REACH] : stringEnd(s, REACH), h = 1 / fps / 3, F = (P.airPush ?? 6500) * a * rate;
        for (const p of q) { p.px = p.x; p.py = p.y; p.vx = (p.vx + F * h) * 0.965; p.vy = (p.vy + 420 * abs(a) * rate * h) * 0.94; p.x += p.vx * h; p.y += p.vy * h; }
        for (let it = 0; it < 4; it++) {
          for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const u = q[i], v = q[j], dx = v.x - u.x, dy = v.y - u.y, R = (u.r + v.r) * 0.97; if (dx > R || dx < -R || dy > R || dy < -R) continue; const d = hypot(dx, dy) || 1; if (d < R) { const m = (R - d) / d / 2; u.x -= dx * m; u.y -= dy * m; v.x += dx * m; v.y += dy * m; } }
          for (const p of q) { const dx = p.x - e[0], dy = p.y - e[1], d = hypot(dx, dy) || 1, R = p.r + BW + 3; if (d < R) { p.x = e[0] + (dx / d) * R; p.y = e[1] + (dy / d) * R; } p.x = clamp(p.x, X0 + p.r + 4, X1 - p.r - 4); p.y = clamp(p.y, TOP + p.r + 8, -p.r - 6); }
        }
        for (const p of q) { p.vx = clamp((p.x - p.px) / h, -1500, 1500); p.vy = clamp((p.y - p.py) / h, -1500, 1500); }
      }
      out.push(q.map((p) => [p.x, p.y, p.r, p.vx, p.k]));
    } return out;
  }

  // ---------- words ----------
  const meas = document.createElement('canvas').getContext('2d'), hookY = H * ((preset.hook && preset.hook.y) ?? 0.08), say = T.say || [['THE BALLOON GOES', 'BACKWARD!'], ['THE AIR RUSHES FORWARD', 'AND PUSHES IT BACK'], ['THE BUS SPEEDS UP:', 'FORWARD!']], beat = T.beat || ['BRAKE!', 'GO!'];
  const lines = (list, sizes, cols) => { let y = hookY; return list.map((text, i) => { const f = fitFont(meas, text, 'Lilita', 400, sizes[i] * K, W * 0.88, 0.02); y += f.size * 0.8; const o = { text, size: f.size, w: f.w, y, color: cols[i] }; y += f.size * 0.22 + H * 0.008; return o; }); };
  const laid = [[t1 + 0.42, tRew - 0.02, say[0], [78, 164]], [tAir + 0.1, tGo - 0.1, say[1], [78, 116]], [tGo + 0.22, tParty - 0.04, say[2], [78, 164]]].map(([a, b, q, z]) => ({ a, b, laid: lines(q, z, ['#ffffff', '#ffd23f']) }));
  sw.forEach((t, i) => { const l = lines([beat[i % 2]], [205], [i % 2 ? '#5dff7e' : '#ff5a4e']); l[0].y += H * 0.018; laid.push({ a: t, b: t + D[i] - 0.02, fast: true, laid: l }); });

  // ================= drawing =================
  const HOUSES = 3000, FLOWERS = 1500; let street = null, lawn = null;
  function makeStreet() { // houses side by side, y = 0 is the pavement at the bottom of the canvas
    const c = canvas(HOUSES, 1240), g = c.getContext('2d'); g.translate(0, 1240); const r = RNG(seed + 40), cols = ['#ff8f7a', '#ffd06b', '#7fc8ff', '#c79bff', '#8fe0b0', '#ffb3d1', '#ffe6b8', '#7fd6d8'], roofs = ['#b8433f', '#4d5a9a', '#7a4a9c', '#a8562e'];
    const ws = [360, 300, 210, 420, 320, 340, 190, 460, 400]; let x = 0;
    ws.forEach((w, i) => {
      const tree = w < 220; if (tree) { inked(g, box(x + w / 2 - 20, -520, 40, 530, 8), '#8a5a3a', 11); for (const [a, b, q] of [[0, -640, 140], [-70, -560, 96], [74, -570, 98], [0, -760, 104]]) stroke(g, oval(x + w / 2 + a, b, q, q), 11); for (const [a, b, q] of [[0, -640, 140], [-70, -560, 96], [74, -570, 98], [0, -760, 104]]) { const p = oval(x + w / 2 + a, b, q, q); g.fillStyle = '#4fb95b'; g.fill(p); } soft(g, x + w / 2 - 40, -740, 130, '#c9ff9a', 0.6); soft(g, x + w / 2 + 50, -540, 150, '#0b5a4a', 0.35); x += w; return; }
      const h = 820 + r.range(-40, 90) + (i % 3) * 26, col = cols[i % cols.length], roof = roofs[i % roofs.length], wall = box(x + 8, -h, w - 16, h + 20, 4);
      if (i % 2) { const top = closed([x - 10, -h + 6], [x + w / 2, -h - 170], [x + w + 10, -h + 6]); inked(g, box(x + w * 0.68, -h - 170, 46, 130, 4), '#c9705a', 11); inked(g, top, roof, 13); inside(g, top, () => { for (let k = 1; k < 8; k++) stroke(g, line([x - 10, -h - k * 24 + 10], [x + w + 10, -h - k * 24 + 10]), 5, rgba(shade(roof, -0.25))); soft(g, x + w * 0.3, -h - 60, 200, '#ffffff', 0.25); }); const eye = oval(x + w / 2, -h - 62, 30, 30); inked(g, eye, '#ffeaa6', 9); }
      inked(g, wall, col, 13); inside(g, wall, () => { const q = g.createLinearGradient(x, 0, x + w, 0); q.addColorStop(0, 'rgba(255,255,255,0.28)'); q.addColorStop(0.35, 'rgba(255,255,255,0)'); q.addColorStop(1, rgba(INK, 0.2)); g.fillStyle = q; g.fillRect(x, -h, w, h); g.fillStyle = rgba(shade(col, -0.16)); for (let k = 0; k < 26; k++) g.fillRect(x + 20 + hash(k, i) * (w - 60), -h + 30 + hash(k, i + 9) * (h - 60), 24, 9); });
      if (!(i % 2)) { inked(g, box(x - 6, -h - 34, w + 12, 46, 8), rgba(shade(col, 0.45)), 12); for (let k = 0; k < 6; k++) inked(g, box(x + 14 + (k * (w - 50)) / 5, -h + 4, 22, 24, 4), rgba(shade(col, 0.45)), 8); }
      const nx = w > 380 ? 3 : 2, ww = 74; for (let k = 0; k < 4; k++) for (let j = 0; j < nx; j++) { const a = x + ((j + 0.5) * w) / nx - ww / 2, b = -h + 74 + k * 178, p = box(a, b, ww, 104, k % 2 ? 6 : 30); inked(g, box(a - 9, b - 9, ww + 18, 122, k % 2 ? 8 : 36), '#fff7e6', 9); inked(g, p, r() < 0.3 ? '#ffe68a' : '#5577c9', 6); inside(g, p, () => { g.fillStyle = 'rgba(255,255,255,0.35)'; g.fill(closed([a - 10, b + 70], [a + 60, b - 10], [a + 84, b - 10], [a - 10, b + 96])); g.fillStyle = '#fff7e6'; g.fillRect(a + ww / 2 - 4, b, 8, 110); g.fillRect(a, b + 48, ww, 8); }); if ((j + k + i) % 3 === 0) { inked(g, box(a - 12, b + 100, ww + 24, 22, 5), '#a8562e', 8); for (let z = 0; z < 4; z++) inked(g, oval(a + 4 + z * 22, b + 98, 12, 12), ['#ff5d8f', '#ffd23f', '#ffffff', '#ff8a3c'][(z + i) % 4], 5); } }
      x += w;
    }); return c;
  }
  function makeLawn() { const c = canvas(FLOWERS, 330), g = c.getContext('2d'), q = g.createLinearGradient(0, 0, 0, 330); q.addColorStop(0, '#7ddc55'); q.addColorStop(1, '#2f9a4a'); g.fillStyle = q; g.fillRect(0, 34, FLOWERS, 300); for (let i = 0; i < 25; i++) { const x = i * 60; inked(g, box(x + 2, 3, 56, 34, 5), i % 2 ? '#efe9f7' : '#d5cce6', 6); } for (let i = 0; i < 150; i++) { const x = hash(i, 1) * FLOWERS, y = 60 + hash(i, 2) * 250; stroke(g, line([x, y], [x + 5, y - 10, x + 9, y - 24]), 5, i % 2 ? '#58bf45' : '#a5ee6a'); } for (let i = 0; i < 26; i++) { const x = 20 + hash(i, 3) * (FLOWERS - 40), y = 84 + hash(i, 4) * 200, r = 9 + 6 * hash(i, 5), col = ['#ffffff', '#ffd23f', '#ff8fc0', '#c49bff'][i % 4]; stroke(g, line([x, y], [x + 2, y + 26]), 6, '#2f8a3c'); for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; stroke(g, oval(x + cos(a) * r, y + sin(a) * r, r * 0.72, r * 0.72), 5); } for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; g.fillStyle = col; g.fill(oval(x + cos(a) * r, y + sin(a) * r, r * 0.72, r * 0.72)); } g.fillStyle = i % 4 === 1 ? '#ff8a3c' : '#ffc21f'; g.fill(oval(x, y, r * 0.6, r * 0.6)); } return c; }
  const smeared = (pic, len) => { const c = canvas(pic.width, pic.height), g = c.getContext('2d'), w = pic.width; for (let i = 0; i < 48; i++) { g.globalAlpha = 1 / (i + 1); const o = (len * i) / 48; g.drawImage(pic, o, 0); g.drawImage(pic, o - w, 0); } return c; };
  let lawnFast = null;
  const roll = (g, pic, y, h, dist, blur, w = pic.width) => { const n = clamp(Math.round(blur / 9), 1, 14), x0 = -900, x1 = 900; g.save(); for (let i = 0; i < n; i++) { g.globalAlpha = 1 / (i + 1); const off = ((((dist - (blur * i) / n) % w) + w) % w); for (let k = -1; k * w - off < x1; k++) if ((k + 1) * w - off > x0) g.drawImage(pic, k * w - off, y, w, h); } g.restore(); };

  function sky(g, t, dist) {
    const q = g.createLinearGradient(0, 0, 0, 1250); q.addColorStop(0, '#2ea2f7'); q.addColorStop(0.3, '#7fd3ff'); q.addColorStop(0.62, '#fff0c9'); g.fillStyle = q; g.fillRect(0, 0, 1080, 1920); soft(g, 900, 120, 520, '#fff6c0', 0.75);
    for (let i = 0; i < 5; i++) { const x = ((((i * 330 + 40 - dist * 9 - t * 6) % 1650) + 1650) % 1650) - 280, y = 70 + 210 * hash(i, 11), k = 0.8 + 0.6 * hash(i, 12); g.fillStyle = 'rgba(255,255,255,0.95)'; for (const [a, b, r] of [[0, 0, 52], [58, 10, 40], [-58, 12, 38], [24, -30, 42], [-26, -22, 34], [104, 20, 24], [-102, 22, 24]]) g.fill(oval(x + a * k, y + b * k, r * k, r * k * 0.9)); g.fillStyle = 'rgba(120,180,240,0.25)'; g.fill(oval(x, y + 30 * k, 100 * k, 14 * k)); }
  }
  function ground(g, s, dist, rate) {
    const v = at(M.v, s) * rate, px = dist * PX, d = (v * PX) / fps; street = street || makeStreet(); lawn = lawn || makeLawn(); roll(g, street, 158 - 1240, 1240, px * 0.34 + 260, d * 0.34 * 0.8);
    { const q = g.createLinearGradient(0, 158, 0, 480); q.addColorStop(0, '#6d7090'); q.addColorStop(1, '#4b4d6b'); g.fillStyle = '#e6dff0'; g.fillRect(-900, 150, 1800, 34); g.fillStyle = q; g.fillRect(-900, 184, 1800, 320); stroke(g, line([-900, 150], [900, 150]), 7); stroke(g, line([-900, 184], [900, 184]), 7); }
    const off = px % 60; stroke(g, shape((p) => { for (let x = -900 - off; x < 900; x += 60) { p.moveTo(x, 152); p.lineTo(x - 8, 182); } }), 4, rgba(INK, clamp(0.6 - d / 120) * 0.8));
    const o2 = px % 300, smear = min(130, d * 0.6); for (let x = -1200 - o2; x < 1000; x += 300) { const p = closed([x - smear, 338], [x + 150, 338], [x + 128, 364], [x - 22 - smear, 364]); g.fillStyle = `rgba(255,255,255,${(0.92 * (150 / (150 + smear))).toFixed(3)})`; g.fill(p); }
    g.fillStyle = 'rgba(255,255,255,0.10)'; for (let i = 0; i < 26; i++) { const x = ((((hash(i, 31) * 1800 - px) % 1800) + 1800) % 1800) - 900, y = 205 + hash(i, 32) * 250; g.fillRect(x - d * 0.6, y, 14 + d * 0.6, 6); }
    lawnFast = lawnFast || smeared(lawn, 150); const fast = clamp((d * 1.12 - 16) / 60); if (fast < 1) roll(g, lawn, 462, 330, px * 1.12, min(40, d * 0.9)); if (fast > 0) { g.save(); g.globalAlpha = fast; const o3 = (((px * 1.12) % FLOWERS) + FLOWERS) % FLOWERS; for (let k = -1; k * FLOWERS - o3 < 900; k++) if ((k + 1) * FLOWERS - o3 > -900) g.drawImage(lawnFast, k * FLOWERS - o3, 462); g.restore(); }
  }
  function rush(g, s, dist, rate) { const v = at(M.v, s) * rate, a = clamp((v - 3.5) / 8) * 0.5; if (a <= 0.02) return; for (let i = 0; i < 13; i++) { const w = 200 + 260 * hash(i, 21), x = ((((hash(i, 22) * 2300 - dist * PX * (1.1 + 0.5 * hash(i, 23))) % 2300) + 2300) % 2300) - 1100, y = i < 8 ? -1010 + 280 * hash(i, 24) : 196 + 250 * hash(i, 24); g.fillStyle = `rgba(255,255,255,${(a * (0.5 + 0.5 * hash(i, 25))).toFixed(3)})`; g.fill(oval(x, y, w, 3.4)); } }

  // ---------- the bus ----------
  const WINS = [-420, -200, 20, 240].map((x) => [x, -604, 180, 262]);
  function room(g) {
    const wall = shape((p) => { p.rect(X0 - 6, TOP - 6, X1 - X0 + 12, -TOP + 12); for (const w of WINS) p.roundRect(...w, 34); }), q = g.createLinearGradient(0, TOP, 0, -260); q.addColorStop(0, C.wall2); q.addColorStop(0.16, C.wall); q.addColorStop(1, rgba(shade(C.wall, -0.05)));
    for (const w of WINS) { const p = box(...w, 34); g.fillStyle = 'rgba(214,242,255,0.46)'; g.fill(p); inside(g, p, () => { g.fillStyle = 'rgba(255,255,255,0.32)'; g.fill(closed([w[0] - 10, w[1] + 190], [w[0] + 120, w[1] - 10], [w[0] + 168, w[1] - 10], [w[0] - 10, w[1] + 252])); g.fill(closed([w[0] + 60, w[1] + 272], [w[0] + 190, w[1] + 86], [w[0] + 190, w[1] + 112], [w[0] + 78, w[1] + 272])); }); }
    g.fillStyle = q; g.fill(wall, 'evenodd'); for (const w of WINS) { const p = box(...w, 34); stroke(g, p, 20); stroke(g, p, 9, '#ffffff'); }
    { const d = g.createLinearGradient(0, -268, 0, 0); d.addColorStop(0, C.dado); d.addColorStop(1, rgba(shade(C.dado, -0.3))); g.fillStyle = d; g.fillRect(X0 - 6, -268, X1 - X0 + 12, 270); g.strokeStyle = rgba(shade(C.dado, -0.28), 0.8); g.lineWidth = 5; g.beginPath(); for (let x = X0 + 30; x < X1; x += 60) { g.moveTo(x, -250); g.lineTo(x, -44); } g.stroke(); inked(g, box(X0 - 20, -280, X1 - X0 + 40, 20, 4), '#fff3d6', 8); }
    { const f = g.createLinearGradient(0, -46, 0, 0); f.addColorStop(0, '#6f78ad'); f.addColorStop(1, '#8f99cf'); g.fillStyle = f; g.fillRect(X0 - 6, -46, X1 - X0 + 12, 50); stroke(g, line([X0, -46], [X1, -46]), 6); g.fillStyle = 'rgba(255,255,255,0.28)'; for (let i = 0; i < 30; i++) g.fill(oval(X0 + 18 + i * 31, -32 + (i % 2) * 18, 6, 3)); }
    soft(g, -30, TOP + 20, 420, '#fffbe0', 0.5); const r = line([X0, RAIL], [X1, RAIL]); stroke(g, r, 25); stroke(g, r, 13, '#ffd23f'); stroke(g, line([X0, RAIL - 3], [X1, RAIL - 3]), 4, 'rgba(255,255,255,0.7)');
  }
  function strap(g, s, q) { const [x, y, a] = strapEnd(s, q); g.save(); g.translate(q[0], RAIL); g.rotate(-a); inked(g, box(-13, -13, 26, 26, 8), '#ff8a3c', 8); const L = q[1] - 40; inked(g, box(-8, 8, 16, L, 4), '#6a55d8', 9); const ring = oval(0, L + 32, 27, 27); stroke(g, ring, 24); stroke(g, ring, 12, '#fff7e6'); g.restore(); return [x, y, a]; }
  function stool(g, x, col) { inked(g, box(x - 11, SEAT + 20, 22, 74, 4), '#b9c0dc', 11); inked(g, box(x - 42, -26, 84, 18, 9), '#8a93b8', 11); const c = box(x - 74, SEAT - 6, 148, 34, 16); inked(g, c, col, 12); inside(g, c, () => { g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x - 70, SEAT - 2, 140, 8); }); }
  function shell(g, s, rate, braking) {
    const outer = shape((p) => { p.moveTo(-484, -600); p.quadraticCurveTo(-484, -742, -346, -742); p.lineTo(372, -742); p.quadraticCurveTo(486, -742, 492, -628); p.lineTo(496, -250); p.quadraticCurveTo(524, -214, 526, -120); p.lineTo(526, 60); p.quadraticCurveTo(526, 118, 470, 118); p.lineTo(-440, 118); p.quadraticCurveTo(-484, 118, -484, 70); p.closePath(); }), hole = shape((p) => p.roundRect(X0, TOP, X1 - X0, -TOP, [52, 40, 6, 6])), both = shape((p) => { p.addPath(outer); p.addPath(hole); });
    g.lineJoin = 'round'; g.lineWidth = 15; g.strokeStyle = INK; g.stroke(outer); g.stroke(hole); const q = g.createLinearGradient(0, -742, 0, 118); q.addColorStop(0, rgba(shade(C.bus, 0.35))); q.addColorStop(0.1, C.bus); q.addColorStop(0.86, C.bus); q.addColorStop(1, C.bus2); g.fillStyle = q; g.fill(both, 'evenodd');
    inside(g, both, () => { g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(-380, -734, 740, 8); g.fillStyle = C.stripe; g.fillRect(-484, 44, 1010, 26); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(-484, 46, 1010, 6); g.fillStyle = rgba(INK, 0.14); g.fillRect(-484, 96, 1010, 24); g.fillRect(-460, -700, 10, 700); }, 'evenodd');
    { const w = closed([450, -640], [480, -632], [489, -262], [450, -252]); inked(g, w, '#bfeaff', 12); inside(g, w, () => { g.fillStyle = 'rgba(255,255,255,0.75)'; g.fill(closed([450, -560], [490, -600], [490, -540], [450, -500])); g.fill(closed([450, -420], [490, -460], [490, -440], [450, -400])); }); } // the front window
    { inked(g, box(486, -590, 34, 92, 12), '#5a628f', 11); stroke(g, line([488, -600], [470, -640]), 10); inked(g, box(494, -580, 18, 72, 7), '#d9f1ff', 5); } // the mirror
    { const l = oval(512, -30, 24, 38); inked(g, l, '#fff6bf', 12); soft(g, 514, -34, 46, '#ffffff', 0.9); inked(g, box(462, 78, 80, 30, 12), '#dfe4f5', 12); } // headlight, bumper
    { const on = braking, l = box(-494, -62, 28, 74, 9); if (on) soft(g, -486, -24, 150, '#ff2a1a', 0.75); inked(g, l, on ? '#ff3b2a' : '#b3202c', 11); if (on) soft(g, -480, -28, 30, '#ffffff', 0.9); inked(g, box(-532, 82, 60, 24, 8), '#8a93b8', 11); } // tail light, exhaust
    inked(g, box(-74, 26, 148, 56, 12), '#ffffff', 11); g.fillStyle = INK; g.font = '400 46px Lilita'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(T.sign || 'ZOO 35', 0, 56);
    for (const x of WHEELS) { g.fillStyle = rgba(shade(C.bus2, -0.72)); g.beginPath(); g.arc(x, 104, 120, PI, TAU); g.lineTo(x + 120, 119); g.lineTo(x - 120, 119); g.closePath(); g.lineWidth = 13; g.strokeStyle = INK; g.stroke(); g.fill(); }
  }
  function wheel(g, x, turn, blur) { const t = oval(x, 102, WR, WR); inked(g, t, '#352c47', 14); stroke(g, oval(x, 102, WR - 17, WR - 17), 5, 'rgba(255,255,255,0.16)'); inked(g, oval(x, 102, 57, 57), '#eef1fb', 11); g.save(); g.translate(x, 102); g.rotate(turn); for (let i = 0; i < 5; i++) { g.save(); g.rotate((i / 5) * TAU); if (blur > 0.2) { g.globalAlpha = 0.35; g.rotate(-0.18); inked(g, box(-9, -50, 18, 34, 7), '#a9b2d6', 0); g.rotate(0.18); g.globalAlpha = 1; } inked(g, box(-8, -48, 16, 30, 7), '#8a93b8', 6); g.restore(); } g.restore(); inked(g, oval(x, 102, 17, 17), C.stripe, 9); g.fillStyle = 'rgba(255,255,255,0.55)'; g.fill(oval(x - 22, 72, 17, 8, -0.6)); }

  // ---------- faces: eyes and mouths that every animal shares ----------
  function eyes(g, E, o, lid) {
    const m = o.eye || 'ok', L = o.look || [0, 0]; g.lineCap = g.lineJoin = 'round';
    E.forEach(([x, y, r], i) => {
      if (m === 'squeeze') { const s = i ? -1 : 1; stroke(g, line([x - s * r * 0.62, y - r * 0.62], [x + s * r * 0.5, y], [x - s * r * 0.62, y + r * 0.62]), 9); return; }
      if ((o.lid || 0) > 0.8 && m === 'ok') { stroke(g, shape((p) => p.arc(x, y - r * 0.25, r * 0.8, PI * 0.14, PI * 0.86)), 9); return; }
      if (m === 'happy') { stroke(g, shape((p) => p.arc(x, y + r * 0.35, r * 0.78, PI * 1.08, PI * 1.92)), 9); return; }
      const R = m === 'wide' ? r * 1.24 : r, e = oval(x, y, R * 0.92, R * 1.08); inked(g, e, '#ffffff', 9); inside(g, e, () => {
        if (m === 'dizzy') { const p = new Path2D(); for (let k = 0; k <= 40; k++) { const a = (k / 40) * TAU * 2.2 + (o.t || 0) * 9 * (i ? 1 : -1), q = (k / 40) * R * 0.86; p[k ? 'lineTo' : 'moveTo'](x + cos(a) * q, y + sin(a) * q); } stroke(g, p, 5); return; }
        const pr = m === 'wide' ? r * 0.3 : r * 0.58, px = x + L[0] * R * 0.4, py = y + L[1] * R * 0.46; g.fillStyle = INK; g.fill(oval(px, py, pr, pr * 1.12)); g.fillStyle = '#ffffff'; g.fill(oval(px - pr * 0.34, py - pr * 0.42, pr * 0.34, pr * 0.36)); g.fill(oval(px + pr * 0.32, py + pr * 0.38, pr * 0.16, pr * 0.16));
        const c = m === 'smug' ? 0.46 : o.lid || 0; if (c > 0) { g.fillStyle = lid; g.fillRect(x - R - 4, y - R * 1.3, 2 * R + 8, R * 0.22 + 2 * R * 1.08 * c); stroke(g, line([x - R - 4, y - R * 1.08 + 2 * R * 1.08 * c], [x + R + 4, y - R * 1.08 + 2 * R * 1.08 * c]), 8); }
      });
    });
  }
  function mouth(g, x, y, k, m) { // k = size
    if (m === 'scream') { const p = oval(x, y + 14 * k, 19 * k, 25 * k); inked(g, p, '#7a1030', 9); inside(g, p, () => { g.fillStyle = '#ff6f8b'; g.fill(oval(x, y + 34 * k, 16 * k, 13 * k)); g.fillStyle = '#fff'; g.fillRect(x - 11 * k, y - 14 * k, 22 * k, 9 * k); }); }
    else if (m === 'o') inked(g, oval(x, y + 9 * k, 10 * k, 12 * k), '#7a1030', 8); else if (m === 'wobble') stroke(g, line([x - 26 * k, y + 8 * k], [x - 13 * k, y], [x, y + 9 * k], [x + 13 * k, y], [x + 26 * k, y + 8 * k]), 8);
    else if (m === 'flat') stroke(g, line([x - 20 * k, y + 8 * k], [x + 20 * k, y + 6 * k]), 8); else { stroke(g, line([x - 24 * k, y - 2 * k], [x - 6 * k, y + 20 * k, x + 24 * k, y - 6 * k]), 8); }
  }
  // ---------- bodies: o.f = 1 thrown to the front, -1 to the back, 0 sitting; the origin is where they sit ----------
  const LEG = { sit: [[14, -20], [74, -30], [74, 52]], front: [[6, -20], [-44, 6], [-88, 34]], back: [[14, -20], [74, -44], [122, -70]] }, ARM = { sit: [[26, -112], [62, -86], [84, -58]], front: [[26, -114], [70, -150], [96, -196]], back: [[26, -112], [84, -126], [136, -138]] };
  const pose = (S, f) => mixP(S.sit, f > 0 ? S.front : S.back, clamp(abs(f)));
  const torso = (w, h) => closed([-w, 2], [-w * 1.16, -h * 0.55, -w * 0.74, -h, 0, -h], [w * 0.74, -h, w * 1.16, -h * 0.55, w, 2], [0, 18, -w, 2]);
  function legs(g, o, col, shoe, w = 30) { for (const d of [-30, 0]) { const q = pose(LEG, o.f).map(([x, y]) => [x + d, y + (d ? -5 : 0)]), a = atan2(q[2][1] - q[1][1], q[2][0] - q[1][0]) - PI / 2; limb(g, q, w, d ? rgba(shade(col, -0.18)) : col); g.save(); g.translate(...q[2]); g.rotate(a); inked(g, box(-19, -8, 50, 30, 14), shoe, 11); g.restore(); } }
  function dogBody(g, o) {
    const w = 16 * sin(o.t * 15); limb(g, [[-46, -28], [-98, -40], [-104 + w, -104]], 19, C.dog); legs(g, o, C.dog, '#ff5a5f'); const b = torso(58, 156); inked(g, b, '#2f8df0'); inside(g, b, () => { g.fillStyle = '#ffffff'; for (const y of [-128, -92, -56, -20]) g.fillRect(-90, y, 180, 15); }); lit(g, b, 0, -76, 84); const q = pose(ARM, o.f); limb(g, q, 27, C.dog); inked(g, oval(q[2][0], q[2][1], 21, 19), '#fff0d9', 11);
  }
  function dogHead(g, o) {
    const e = o.ear || 0, ear = (x, s, a, col) => { g.save(); g.translate(x, -42); g.rotate(a); const p = closed([-20 * s, -8], [-50 * s, 6, -56 * s, 84, -26 * s, 92], [8 * s, 92, 20 * s, 40, 18 * s, -4]); inked(g, p, col); lit(g, p, -20 * s, 40, 50, 0.25, 0.2); g.restore(); };
    ear(52, -1, -0.12 - e, rgba(shade(C.dog2, -0.15))); const h = oval(4, 0, 77, 69); inked(g, h, C.dog); inside(g, h, () => { g.fillStyle = C.dog2; g.fill(oval(-4, -24, 36, 42, 0.2)); }); lit(g, h, 0, 0, 78); ear(-48, 1, 0.16 - e, C.dog2);
    const m = oval(44, 24, 53, 36); inked(g, m, '#fff0d9', 11); lit(g, m, 44, 24, 44, 0.3, 0.16); if (o.mouth === 'smile') { const p = closed([46, 40], [44, 78, 72, 78, 72, 38]); inked(g, p, '#ff6f8b', 9); stroke(g, line([58, 44], [59, 58]), 4, '#c93a60'); } mouth(g, 52, 38, 0.95, o.mouth); inked(g, oval(82, 0, 20, 15), '#2a1c34', 8); g.fillStyle = 'rgba(255,255,255,0.8)'; g.fill(oval(76, -5, 6, 4)); eyes(g, [[4, -20, 24], [55, -24, 21]], o, C.dog2);
  }
  function cowBody(g, o) {
    limb(g, [[-52, -30], [-104, -30], [-110 + 8 * sin(o.t * 8), 18]], 11, C.cow); inked(g, oval(-110 + 8 * sin(o.t * 8), 26, 12, 17), C.cow2, 9); legs(g, o, C.cow, '#4b3330', 32); const b = torso(64, 160); inked(g, b, C.cow); inside(g, b, () => { g.fillStyle = C.cow2; g.fill(oval(-46, -52, 40, 32, 0.5)); g.fill(oval(56, -96, 28, 36, -0.3)); g.fill(oval(22, -4, 32, 20)); }); lit(g, b, 0, -78, 88, 0.2, 0.24);
    { const p = closed([-6, -150], [22, -150], [28, -76], [12, -52], [-4, -76]); inked(g, p, '#2bb673', 10); g.save(); g.clip(p); g.fillStyle = '#ffe27a'; for (const y of [-140, -112, -84]) g.fillRect(-20, y, 60, 9); g.restore(); }
    for (const [A, n] of [[{ sit: [[30, -112], [62, -70], [80, -44]], front: ARM.front, back: [[26, -112], [74, -96], [122, -92]] }, 0], [{ sit: [[-34, -108], [-80, -74], [-72, -112]], front: [[-26, -114], [-66, -146], [-92, -186]], back: [[20, -114], [78, -130], [134, -146]] }, 1]]) { const q = pose(A, o.f); limb(g, q, 28, C.cow); if (n && !o.nocup) cup(g, q[2][0] - 2, q[2][1] - 30, o.f * 0.45); inked(g, oval(q[2][0], q[2][1], 21, 20), C.cow2, 11); }
  }
  function cup(g, x, y, a, up) { g.save(); g.translate(x, y); g.rotate(a); if (up) g.scale(1, -1); const p = closed([-25, -34], [25, -34], [19, 36], [-19, 36]); inked(g, p, '#fff8ea', 10); inside(g, p, () => { g.fillStyle = '#b5713c'; g.fillRect(-40, -12, 80, 30); }); inked(g, box(-30, -46, 60, 16, 7), '#ffffff', 9); g.restore(); }
  function steam(g, x, y, t) { for (let i = 0; i < 3; i++) { const u = (t * 0.9 + i / 3) % 1; stroke(g, line([x - 12 + i * 12, y - 50 - u * 34], [x - 2 + i * 12 + 9 * sin(t * 5 + i), y - 66 - u * 40, x - 12 + i * 12, y - 84 - u * 44]), 6, `rgba(255,255,255,${(0.75 * sin(u * PI)).toFixed(3)})`); } }
  function cowHead(g, o) {
    const e = (o.ear || 0) * 0.7; for (const [x, s] of [[-58, 1], [66, -1]]) { g.save(); g.translate(x, -26); g.rotate(s * 0.2 - e); const p = closed([4 * s, -14], [-30 * s, -34, -66 * s, -14, -62 * s, 8], [-40 * s, 24, -8 * s, 20, 4 * s, 14]); inked(g, p, C.cow2); g.fillStyle = '#ff9fb2'; g.fill(oval(-32 * s, 0, 18, 9, -0.1 * s)); g.restore(); }
    for (const [x, s] of [[-32, 1], [42, -1]]) { const p = closed([x - 13, -58], [x - 22 * s - 6, -88, x - 14 * s, -104], [x + 6 * s, -92, x + 13, -58]); inked(g, p, '#ffe7b0', 11); }
    const h = closed([-66, -14], [-66, -74, -26, -78, 4, -78], [36, -78, 74, -74, 74, -14], [74, 40, 40, 62, 4, 62], [-34, 62, -66, 40, -66, -14]); inked(g, h, C.cow); inside(g, h, () => { g.fillStyle = C.cow2; g.fill(oval(-36, -26, 38, 44, 0.25)); g.fill(oval(72, 10, 20, 30)); }); lit(g, h, 0, -10, 80, 0.2, 0.22); stroke(g, line([-6, -78], [2, -56, 14, -52]), 9, C.cow2); stroke(g, line([6, -80], [18, -64, 26, -60]), 9, C.cow2);
    const m = oval(20, 42, 68, 40); inked(g, m, '#ffb0bf', 12); lit(g, m, 20, 40, 56, 0.35, 0.18); for (const x of [2, 46]) { g.fillStyle = '#a3405f'; g.fill(oval(x, 28, 8, 10, 0.2)); } mouth(g, 26, 52, 1, o.mouth); eyes(g, [[-20, -20, 23], [38, -22, 22]], o, C.cow2);
  }
  function pigBody(g, o) {
    stroke(g, shape((p) => { for (let i = 0; i <= 30; i++) { const a = i * 0.42, x = -72 - i * 1.5, y = -40 + 14 * sin(a) + 3 * sin(o.t * 9); p[i ? 'lineTo' : 'moveTo'](x + 7 * cos(a), y); } }), 17); stroke(g, shape((p) => { for (let i = 0; i <= 30; i++) { const a = i * 0.42, x = -72 - i * 1.5, y = -40 + 14 * sin(a) + 3 * sin(o.t * 9); p[i ? 'lineTo' : 'moveTo'](x + 7 * cos(a), y); } }), 8, C.pig2);
    legs(g, o, C.pig, '#3a2a55', 32); const b = torso(72, 152); inked(g, b, '#ffd23f'); inside(g, b, () => { g.fillStyle = '#ffffff'; g.fill(closed([-8, -170], [48, -170], [30, -60], [14, -10])); g.fillStyle = rgba(INK, 0.9); for (const y of [-84, -52]) g.fill(oval(18, y, 5, 5)); }); lit(g, b, 0, -76, 90); { const y = -140; inked(g, closed([18, y], [-10, y - 18], [-10, y + 18]), '#ff4d8d', 9); inked(g, closed([18, y], [46, y - 18], [46, y + 18]), '#ff4d8d', 9); inked(g, oval(18, y, 8, 9), '#ff4d8d', 8); } const q = pose(ARM, o.f); limb(g, q, 30, '#ffd23f'); inked(g, oval(q[2][0], q[2][1], 21, 20), C.pig, 11);
  }
  function pigHead(g, o) {
    const e = o.ear || 0; for (const [x, s] of [[-46, 1], [52, -1]]) { g.save(); g.translate(x, -50); g.rotate(-0.2 * s - e * 0.7); const p = closed([-24, 12], [-30 * s, -30, -12 * s, -44], [16 * s, -30, 24, 12]); inked(g, p, C.pig); inked(g, closed([-12, 8], [-16 * s, -14, -7 * s, -26], [6 * s, -14, 11, 8]), C.pig2, 0); g.restore(); }
    const h = oval(4, 0, 82, 71); inked(g, h, C.pig); lit(g, h, 0, 0, 82, 0.5, 0.2); inside(g, h, () => { soft(g, -42, 26, 30, '#ff4d74', 0.6); }); mouth(g, 46, 44, 0.8, o.mouth); const n = oval(48, 12, 39, 29); inked(g, n, C.pig2, 12); lit(g, n, 46, 10, 34, 0.45, 0.15); g.fillStyle = '#8e2547'; g.fill(oval(37, 12, 7, 11)); g.fill(oval(62, 12, 7, 11)); eyes(g, [[0, -22, 21], [58, -28, 19]], o, C.pig2);
  }
  function topHat(g, x, y, a, k = 1) { g.save(); g.translate(x, y); g.rotate(a); g.scale(k, k); const p = closed([-46, 0], [-52, -88, -54, -104], [0, -118, 54, -104], [52, -88, 46, 0], [0, 12, -46, 0]); inked(g, p, C.hat); inside(g, p, () => { g.fillStyle = '#ffd23f'; g.fill(closed([-60, -34], [0, -22, 60, -34], [60, -8], [0, 6, -60, -8])); }); lit(g, p, 0, -56, 62, 0.5, 0.3); const b = oval(0, 2, 82, 17); inked(g, b, C.hat); inside(g, b, () => { g.fillStyle = 'rgba(255,255,255,0.3)'; g.fill(oval(-18, -4, 50, 6)); }); g.fillStyle = C.hat; g.fill(closed([-45, -6], [0, 8, 45, -6], [44, -14], [0, -2, -44, -14])); g.restore(); }

  function catDriver(g, o) { // the house cat at the wheel; o.a = how far it is thrown to the front (radians)
    const c = C.cat, c2 = C.cat2; inked(g, box(236, -286, 36, 200, 17), '#4a56a8'); inked(g, box(236, SEAT - 4, 140, 36, 16), '#5f6cc6'); inked(g, box(290, SEAT + 30, 24, 60, 4), '#b9c0dc', 11);
    g.save(); g.translate(316, SEAT); limb(g, [[-30, -20], [-92, 10], [-88 + 10 * sin(o.t * 6), 72]], 20, c); g.rotate(o.a * 0.27); limb(g, [[10, -16], [62, -30], [78, 46]], 32, '#33418f'); inked(g, box(60, 36, 52, 30, 14), INK, 8);
    const b = torso(60, 158); inked(g, b, '#3a4aa8'); inside(g, b, () => { g.fillStyle = '#fff3df'; g.fill(closed([-4, -170], [54, -170], [30, -84])); g.fillStyle = '#ffd23f'; for (const y of [-66, -38]) g.fill(oval(34, y, 7, 7)); }); lit(g, b, 0, -78, 86); inked(g, closed([22, -138], [36, -138], [40, -92], [29, -78], [18, -92]), C.stripe, 8);
    g.save(); g.translate(14 + 8 * o.a, -218 + 26 * max(0, o.a)); g.rotate((o.tilt || 0) + o.a * 0.1); g.scale(0.8, 0.8); const sq = clamp(o.sq || 0); g.scale(1 - 0.12 * sq, 1 + 0.07 * sq);
    for (const [x, a] of [[-54, -0.35], [50, 0.32]]) { g.save(); g.translate(x, -60); g.rotate(a + 0.05 * sin(o.t * 7 + x)); inked(g, closed([-38, 26], [-4, -52], [36, 24]), c, 16); g.fillStyle = '#ff9fb2'; g.fill(closed([-18, 18], [-3, -26], [18, 18])); g.restore(); }
    const h = oval(0, 0, 106, 87); inked(g, h, c, 16); inside(g, h, () => { for (const y of [-6, 20]) stroke(g, line([-114, y], [-74, y + 5]), 13, c2); g.fillStyle = '#fff3df'; g.fill(oval(34, 44, 58, 38)); }); lit(g, h, 0, 0, 100, 0.4, 0.2); eyes(g, [[-6, -8, 29], [66, -8, 25]], { ...o, look: o.look || [0.4, 0] }, c); inked(g, closed([32, 20], [55, 20], [43, 33]), '#ff7f96', 7); if (o.mouth === 'smile') stroke(g, line([20, 46], [38, 54, 43, 35], [50, 56, 70, 43]), 8); else mouth(g, 43, 44, 1, o.mouth); for (const [x, y, d] of [[4, 36, -1], [4, 48, -1], [84, 34, 1], [84, 46, 1]]) stroke(g, line([x, y], [x + d * 74, y - 8 + (y - 40) * 1.2]), 5);
    { const k = closed([-84, -46], [-92, -98, -50, -118, 2, -116], [60, -116, 100, -92, 88, -44], [0, -72, -84, -46]); inked(g, k, '#33418f', 15); lit(g, k, 0, -90, 80, 0.4, 0.25); inked(g, closed([-10, -58], [40, -72, 90, -50], [124, -40, 122, -28], [70, -46, -4, -40]), INK, 9); inked(g, oval(26, -84, 15, 15), '#ffd23f', 9); } g.restore();
    g.restore();
  }
  function wheelAndPaws(g, o) { // the dashboard, the steering wheel, the paws on it
    inked(g, closed([398, 6], [402, -118], [424, -150], [460, -150], [460, 6]), '#2b7f86'); g.fillStyle = '#ffd23f'; g.fill(oval(424, -92, 9, 9)); g.fillStyle = '#ff5a5f'; g.fill(oval(424, -62, 9, 9)); stroke(g, line([432, -132], [402, -168]), 22); stroke(g, line([432, -132], [402, -168]), 10, '#8a93b8');
    g.save(); g.translate(398, -174); g.rotate(-0.5); const w = oval(0, 0, 17, 62); stroke(g, w, 25); stroke(g, w, 12, '#6a55d8'); g.restore(); const s = o.a * 40, sh = [336 + s * 0.6, SEAT - 104]; for (const [x, y] of [[414, -204], [384, -146]]) { limb(g, [sh, [sh[0] + 26, sh[1] + 46], [x - 6, y]], 26, '#3a4aa8'); inked(g, oval(x, y, 20, 19), '#fff3df', 11); }
  }
  function birdOn(g, s, q, o) { const [x, y, a] = strapEnd(s, [q[0], q[1] - 12]); g.save(); g.translate(x, y); g.rotate(-a * 0.8); g.translate(0, -20); const fl = o.flap; for (const d of [-7, 8]) stroke(g, line([d, 14], [d, 26]), 7, '#ff8a3c'); const tail = closed([-22, -4], [-58, -14], [-54, 8], [-24, 12]); inked(g, tail, rgba(shade(C.bird, -0.25)), 10); const b = oval(0, -8, 33, 31); inked(g, b, C.bird, 12); inside(g, b, () => { g.fillStyle = '#e9f6ff'; g.fill(oval(10, 12, 22, 20)); }); lit(g, b, 0, -8, 34, 0.45, 0.2); inked(g, closed([26, -14], [54, -6], [27, 3]), '#ffb02e', 9); if (o.mouth === 'scream') inked(g, closed([26, 0], [48, 8], [24, 12]), '#ffb02e', 8); eyes(g, [[12, -16, 11]], { ...o, eye: o.eye === 'dizzy' ? 'wide' : o.eye }, C.bird); g.save(); g.translate(-8, -10); g.rotate(-0.3 - fl); inked(g, closed([0, 0], [-34, -16, -44, 8], [-20, 20, 4, 10]), rgba(shade(C.bird, -0.18)), 9); g.restore(); for (const d of [-3, 5]) stroke(g, line([d, -38], [d - 6, -52]), 6, INK); g.restore(); }

  // ---------- the balloon ----------
  const skin = closed([0, 14], [-34, -8, -BW * 1.02, -60, -BW, -BR * 1.06], [-BW * 0.98, -BR * 1.7, -BW * 0.5, -BR * 2, 0, -BR * 2], [BW * 0.5, -BR * 2, BW * 0.98, -BR * 1.7, BW, -BR * 1.06], [BW * 1.02, -60, 34, -8, 0, 14]);
  function babySeat(g) { const x = ANCHOR[0]; inked(g, box(x - 10, -66, 20, 48, 4), '#b9c0dc', 11); inked(g, box(x - 44, -26, 88, 18, 9), '#8a93b8', 11); const b = closed([x - 74, -70], [x - 92, -150, x - 74, -162], [x - 52, -166, x - 50, -140], [x - 46, -104], [x + 56, -104], [x + 72, -88, x + 56, -66]); inked(g, b, '#27b5e8'); lit(g, b, x - 20, -110, 70, 0.4, 0.25); const belt = line([x - 62, -118], [x - 10, -132, x + 58, -84]); stroke(g, belt, 24); stroke(g, belt, 13, '#5b5f78'); inked(g, box(x - 17, -122, 34, 26, 7), '#ffd23f', 9); }
  function balloon(g, s, o) {
    const [kx, ky, a] = stringEnd(s), sag = clamp(-at(M.ballV, s) * 7, -46, 46), mx = (ANCHOR[0] + kx) / 2 + cos(a) * sag, my = (ANCHOR[1] + ky) / 2 + sin(a) * sag, st = line(ANCHOR, [mx, my, kx, ky]); stroke(g, st, 15); stroke(g, st, 6, '#ffffff');
    g.save(); g.translate(kx, ky); g.rotate(a); g.translate(0, -KNOT); const q = o.squash || 0; g.scale(1 + 0.05 * q, 1 - 0.04 * q); inked(g, closed([0, 2], [-15, 22], [15, 22]), rgba(shade(C.balloon, -0.2)), 12); inked(g, skin, C.balloon, 14);
    inside(g, skin, () => { soft(g, 60, -30, 190, '#7a0030', 0.55); soft(g, -34, -BR * 1.42, 100, '#ffffff', 0.55); g.fillStyle = 'rgba(255,255,255,0.85)'; g.fill(oval(-46, -BR * 1.56, 15, 28, 0.55)); g.fill(oval(-62, -BR * 1.18, 7, 11, 0.2)); }); g.fillStyle = 'rgba(255,120,150,0.55)'; for (const x of [-50, 56]) g.fill(oval(x, -86, 14, 9));
    eyes(g, [[-22, -112, 19], [30, -112, 19]], { t: o.t, eye: o.eye, look: o.look, lid: o.lid }, rgba(shade(C.balloon, -0.12))); if (o.mouth === 'smile') stroke(g, line([-18, -72], [6, -48, 30, -74]), 8); else if (o.mouth === 'smirk') stroke(g, line([-14, -66], [10, -56, 32, -78]), 8); else mouth(g, 5, -72, 0.7, o.mouth); if (o.hat) topHat(g, 0, -BR * 2 + 10 - o.hatUp, 0.08 - 0.5 * clamp(o.hatUp / 200), 0.92); g.restore();
  }

  // ---------- the ducks ----------
  function duck(g, x, y, k, o) { // looks to the left, stands on y
    const p = o.p, w = sin(p * TAU), body = o.small ? '#ffd93b' : '#ffffff', sh = o.small ? '#f0a51e' : '#a9c4ef'; g.save(); g.translate(x, y - 5 * abs(cos(p * TAU)) * k); g.scale(k, k); g.rotate(0.07 * w);
    for (const s of [1, -1]) { const q = s * w * 24; stroke(g, line([10 + s * 8, -36], [10 + s * 8 + q * 0.5, -6 - max(0, -s * cos(p * TAU)) * 12]), 15); stroke(g, line([10 + s * 8, -36], [10 + s * 8 + q * 0.5, -6 - max(0, -s * cos(p * TAU)) * 12]), 6, '#ff8a1f'); inked(g, oval(2 + s * 8 + q * 0.5, -4 - max(0, -s * cos(p * TAU)) * 12, 20, 8), '#ff8a1f', 9); }
    const b = o.small ? closed([-52, -58], [-52, -20, 40, -20, 56, -54], [66, -78, 74, -92, 64, -94], [50, -94, 40, -84, 20, -86], [-10, -100, -52, -96, -52, -58]) : closed([-66, -70], [-66, -18, 44, -18, 68, -62], [80, -92, 92, -112, 80, -114], [62, -114, 50, -98, 24, -98], [-10, -108, -66, -116, -66, -70]); inked(g, b, body); lit(g, b, 0, -62, 70, 0.3, 0.12); g.fillStyle = rgba(sh, 0.45); inside(g, b, () => g.fill(oval(10, -24, 80, 16))); const wing = closed([-14, -78], [4, -44, 44, -46, 60, -84], [30, -92, 0, -92, -14, -78]); inked(g, wing, rgba(shade(body, -0.06)), 9);
    const hy = o.small ? -112 : -150, hr = o.small ? 38 : 38; if (!o.small) { inked(g, closed([-62, -76], [-68, -120, -58, -140], [-20, -144, -18, -120, -10, -84]), body); g.fillStyle = body; g.fill(oval(-36, -86, 26, 26)); } const h = oval(-38, hy, hr, hr * 0.95); inked(g, h, body); lit(g, h, -38, hy, 38, 0.3, 0.12); if (!o.small) { g.fillStyle = body; g.fill(oval(-37, hy + 24, 21, 24)); inked(g, closed([-62, -112], [-36, -100, -12, -112], [-12, -98], [-36, -86, -64, -98]), '#ff4d6a', 9); }
    const op = o.quack ? 13 : 0; if (op) inked(g, closed([-68, hy + 10], [-104, hy + 16 + op], [-66, hy + 24]), '#ff8a1f', 10); inked(g, closed([-66, hy - 10], [-96, hy - 8, -112, hy + 6 - op * 0.4], [-96, hy + 18, -66, hy + 15]), '#ffab2e', 11); eyes(g, [[-50, hy - 12, 12]], { eye: 'ok', look: [-0.5, 0.1] }, body); if (o.small) for (const d of [-4, 4]) stroke(g, line([-36 + d, hy - 34], [-34 + d * 2, hy - 50]), 6); g.restore();
  }

  // ---------- where the passengers are and how they feel ----------
  function seat(j, s) { const w = WHO[j], u = at(M.u[j], s), d = at(M.du[j], s), q = u >= 0 ? w.front : w.back, k = abs(u), e = k * k * (3 - 2 * k), v = clamp(at(M.v, s) / 9), b = (1 - k) * v * 9 * abs(sin(at(M.s, s) * 2.1 + j * 0.8)); return { u, d, x: lerp(w.home[0], q[0], k), y: lerp(w.home[1], q[1], e) - w.arc * sin(PI * k) - b, rot: lerp(0, q[2], e) + clamp(d * 0.035, -0.5, 0.5) * (1 - k * 0.8), sq: at(M.sq[j], s) }; }
  const sinceHit = (j, s) => { let q = 9; for (const h of M.hits) if (h.j === j && s >= h.s) q = s - h.s; return q; };
  const toward = (x, y, a, b) => { const l = hypot(a - x, b - y) || 1; return [(a - x) / l, (b - y) / l]; };
  function mood(j, t, s, x, y, u, d) { // j = -1: the cat
    const e = stringEnd(s, REACH), see = toward(x, y, e[0], e[1]), fast = abs(d) > 1.6 && abs(u) < 0.96, blink = ((t * 0.7 + j * 0.31 + 2.62) % 1) < 0.07 ? 1 : 0, o = { t, eye: 'ok', mouth: 'smile', look: [0.75, 0.05], lid: blink };
    if (t < tSlow + 0.2) return { ...o, look: j < 0 ? [0.8, 0] : t > 0.4 && t < 1.5 ? see : o.look };
    if (t < t1) return j < 0 ? { ...o, eye: t > tQuack + 0.04 ? 'wide' : 'ok', mouth: t > tQuack + 0.04 ? 'o' : 'smile', look: [0.9, 0.5], lid: 0 } : { ...o, look: t > tQuack + 0.1 ? [0.95, 0.1] : see, lid: 0, mouth: t > tQuack + 0.1 ? 'flat' : 'smile' };
    if (t > tRew && t < tAir) return { ...o, eye: 'dizzy', mouth: 'wobble' };
    if (t >= tMove - 0.35 && t >= tC) return { ...o, look: [0.8, 0.1], mouth: 'smile' };
    const hit = j < 0 ? 9 : sinceHit(j, s), party = t > sw[2] && t < tQuiet;
    if (j < 0) { const n = t < tAir ? t - t1 : t < tGo ? 0.4 + s - B1 : t - tC; if (t > tGo && t < tC) return { ...o, eye: party ? 'dizzy' : pushAt(s) > 0 ? 'wide' : 'squeeze', mouth: t >= tQuiet && t < tC ? 'o' : pushAt(s) > 0 ? 'scream' : 'wobble', look: [0.9, 0.3], ...(t >= tQuiet ? { eye: 'wide' } : {}) }; if (n < 0.75) return { ...o, eye: 'squeeze', mouth: 'wobble' }; return { ...o, eye: 'ok', mouth: t > tC ? 'flat' : 'o', look: t > tC ? toward(x, y, duckX(t), 300) : see, lid: 0 }; }
    if (fast) return { ...o, eye: 'wide', mouth: 'scream', look: [Math.sign(d) * 0.8, -0.1], lid: 0 }; if (hit < 0.3) return { ...o, eye: 'squeeze', mouth: 'wobble' }; if (party) return { ...o, eye: 'dizzy', mouth: 'wobble' };
    if (t >= tQuiet && t < tC) return { ...o, eye: 'wide', mouth: 'flat', look: [0.9, 0.1], lid: 0 };
    if (t > tC + 0.5) return { ...o, eye: t < tC + 1.25 ? 'dizzy' : 'ok', mouth: 'flat', look: toward(x, y, duckX(t), 300) };
    return { ...o, look: see, mouth: 'o', lid: blink };
  }
  const HEADS = { dog: [6, -208, dogHead, dogBody], cow: [2, -218, cowHead, cowBody], pig: [6, -204, pigHead, pigBody] };
  function animal(g, j, t, s) {
    const w = WHO[j], q = seat(j, s), [hx, hy, head, body] = HEADS[w.id], press = clamp((abs(q.u) - 0.9) / 0.1) * clamp(abs(pushAt(s)) / AG) * 0.5 + 0.7 * q.sq, m = mood(j, t, s, q.x, q.y - 210, q.u, q.d), f = clamp(q.u * 1.5 + q.d * 0.06, -1, 1), ear = clamp(-q.d * 0.09, -0.9, 0.9);
    g.save(); g.translate(q.x, q.y - 100); g.rotate(q.rot); g.scale(1 - 0.22 * press, 1 + 0.1 * press); g.translate(0, 100); body(g, { t, f, nocup: w.id === 'cow' && t > tC + 0.12 && t < tEnd });
    g.save(); g.translate(hx + 9 * clamp(q.u * 2, -1, 1), hy + (abs(q.u) < 0.1 ? 3 * sin(t * 12 + j) : 0)); g.rotate(-q.rot * 0.55 + (abs(q.u) < 0.1 ? 0.035 * sin(t * 7.4 + j * 2) : 0)); g.scale(1 - 0.18 * press, 1 + 0.09 * press); head(g, { ...m, ear });
    if (w.id === 'pig' && t < tHat) { const up = clamp(abs(q.d) * 7, 0, 60) + 40 * q.sq; topHat(g, 2 - 26 * max(0, q.u), -56 - up + 5 * abs(q.u), -0.1 - clamp(q.d * 0.05, -0.5, 0.5) - 0.42 * max(0, q.u) + 0.1 * max(0, -q.u)); } if (w.id === 'cow' && t > tC + 0.12) { const v = t - tC - 0.12, l = clamp(v / 0.99), e = ease.inOut(l), out = 170 * sin(PI * e) ** 0.8; cup(g, lerp(-96, 4, e) - out * 0.4, lerp(20, -104, e) + 40 * sin(PI * e), (1 - e) * 9.42, true); if (l >= 1) for (const [x, h, c] of [[-24, 46, 0], [2, 66, 1], [30, 38, 2]]) { const y = h * clamp((v - 1) / 0.35 - c * 0.12); if (y > 2) { stroke(g, line([x, -84], [x + 2, -84 + y]), 21); stroke(g, line([x, -84], [x + 2, -84 + y]), 10, '#8a5228'); } } }
    g.restore(); if (w.id === 'cow' && abs(q.u) < 0.12 && (t < tSlow || t > tMove)) steam(g, -74, -148, t); g.restore();
  }

  // ---------- coffee in the air, smoke, marks ----------
  function coffee(g, t, s) { // thrown out of the cup at every change; it flies with the same push
    for (let i = 1; i < push.length - 2; i++) { const s0 = push[i][0] + 0.05, u = s - s0; if (u < 0 || u > 0.7) continue; const a = -push[i][1] * G * PX, q = seat(2, s0), x0 = q.x + (q.u < -0.3 ? 120 : -74), y0 = q.y - 176, n = i === 1 || i === push.length - 3 ? 15 : 8;
      for (let k = 0; k < n; k++) { const vx = (hash(k, i) - 0.4) * 240, vy = -220 - 360 * hash(k, i + 40), x = x0 + vx * u + 0.5 * a * u * u, y = y0 + vy * u + 0.5 * G * PX * 0.62 * u * u, r = 6 + 11 * hash(k, i + 80); if (x > X0 + 14 && x < X1 - 8 && y < -20) { const v = atan2(vy + G * PX * 0.62 * u, vx + a * u); inked(g, oval(x, max(TOP + 12, y), r * 1.3, r * 0.86, v), '#8a5228', 8); } else if (x >= X1 - 8) { const w = clamp((u - 0.1) / 0.5); inked(g, oval(X1 - 10, y0 + (hash(k, 7) - 0.75) * 210 + 20 * w, 9, r * (1 + 0.8 * w)), '#8a5228', 7); } } }
  }
  function smoke(g, t, s, front) { // from the tyres when it brakes, from the exhaust when it goes
    const S = at(M.s, s); for (let i = 1; i < push.length; i++) { const br = push[i][1] < 0, s0 = push[i][0], u = s - s0; if (u < 0 || u > 1.5 || !push[i][1]) continue; const nn = br ? 9 : 7;
      for (let k = 0; k < nn; k++) for (const x of br ? WHEELS : [-536]) { const b = k * 0.055, v = u - b; if (v < 0 || v > 0.75) continue; const o = (S - at(M.s, s0 + b)) * PX * (br ? 0.32 : 0.5), a = 1 - v / 0.75, r = (br ? 20 : 17) + 62 * v * (0.7 + 0.6 * hash(k, i)); g.globalAlpha = 0.85 * a; const p = oval(x - 46 - o + 30 * hash(k, i + 3), (br ? 188 : 96) - 70 * v - 26 * hash(k, i + 5), r, r * 0.86); inked(g, p, br ? '#f4f2fb' : '#d9d3e6', 7 * a); g.globalAlpha = 1; } }
    void front; void t;
  }
  function skid(g, s) { for (let i = 1; i < push.length; i++) { if (push[i][1] >= 0) continue; const s0 = push[i][0], s1 = push[i + 1] ? push[i + 1][0] : 1e9; if (s < s0) continue; const S = at(M.s, s) * PX, a = S - at(M.s, s0) * PX, b = S - at(M.s, min(s, s1)) * PX; if (b > 900) continue; g.fillStyle = rgba(INK, 0.42); for (const x of WHEELS) { const l = max(-900, x - a), r = x - b; if (r > l) g.fillRect(l, ROAD - 7, r - l, 13); } } }

  function arrows(g, t) { // which way? left or right of the balloon
    const y = -466; for (const [d, t0, cx] of [[-1, 0.32, ANCHOR[0] - 196], [1, 0.58, ANCHOR[0] + 200]]) { const a = (1 + (t > t0 ? 0.3 * exp(-9 * (t - t0)) : 0)) * (1 - ramp(t1 - 0.12, t1 + 0.02, t)); if (a <= 0.01) continue; const w = 9 * sin(t * 11 + d) * d; g.save(); g.translate(cx + w, y); g.scale(a * d, a); g.rotate(0.03 * sin(t * 6)); const p = closed([-66, -31], [6, -31], [6, -62], [76, 0], [6, 62], [6, 31], [-66, 31]); stroke(g, p, 26); inked(g, p, '#ffffff', 0); stroke(g, p, 10, '#ffffff'); g.scale(d, 1); g.fillStyle = '#ff2d42'; g.font = '400 82px Lilita'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', -6 * d, 4); g.restore(); }
  }
  function ghost(g, t, s, a, dir) { // where it was: a dashed outline, and an arrow to where it is
    if (a <= 0) return; g.save(); g.globalAlpha = a; g.setLineDash([24, 20]); g.save(); g.translate(ANCHOR[0], ANCHOR[1] - STRING); g.rotate(-nose(s)); g.translate(0, -KNOT); stroke(g, skin, 13, rgba(INK, 0.55)); stroke(g, skin, 7, '#ffffff'); g.restore(); stroke(g, line(ANCHOR, [ANCHOR[0], ANCHOR[1] - STRING]), 12, rgba(INK, 0.5)); stroke(g, line(ANCHOR, [ANCHOR[0], ANCHOR[1] - STRING]), 6, '#ffffff'); g.setLineDash([]);
    const k = ease.back((t - (dir < 0 ? t1 + 0.5 : tGo + 0.38)) / 0.3), x0 = ANCHOR[0] + (dir < 0 ? -64 : 192), y0 = -602; if (k > 0) { g.translate(x0, y0); g.scale(dir * k, k); const w = 8 * sin(t * 9); g.translate(w, 0); const p = closed([-40, -21], [78, -21], [78, -50], [146, 0], [78, 50], [78, 21], [-40, 21]); stroke(g, p, 24); inked(g, p, '#ffd23f', 0); stroke(g, p, 7, '#ffd23f'); g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(-34, -17, 110, 8); } g.restore();
  }

  // ---------- a comic burst where somebody hits the window ----------
  const BURST = M.hits.flatMap((h) => films(h.s).filter((t) => !(t > tAir && t < tGo)).map((t) => ({ t, h })));
  function bursts(g, t) { for (const { t: a, h } of BURST) { const u = (t - a) / 0.2; if (u < 0 || u > 1) continue; const q = h.side > 0 ? WHO[h.j].front : WHO[h.j].back, x = q[0] + h.side * (h.side > 0 && h.j ? 40 : 60), y = q[1] - 190, r = 120 + 90 * ease.out(u), p = shape((z) => { for (let i = 0; i < 22; i++) { const w = (i / 22) * TAU + 0.2 * h.j, k = i % 2 ? r * 0.62 : r * (1 + 0.24 * hash(i, h.j)); z[i ? 'lineTo' : 'moveTo'](x + cos(w) * k, y + sin(w) * k); } z.closePath(); }); g.save(); g.globalAlpha = 1 - u ** 3; inked(g, p, '#ffffff', 16); g.translate(x, y); g.scale(0.72, 0.72); g.translate(-x, -y); g.fillStyle = '#ffd83a'; g.fill(p); g.restore(); } }

  // ---------- the air dots ----------
  const DOTS = {}; function dot(face) { if (DOTS[face]) return DOTS[face]; const c = canvas(128, 128), g = c.getContext('2d'); g.translate(64, 64); const p = oval(0, 0, 52, 52); inked(g, p, '#8fdcff', 11); const q = g.createRadialGradient(-16, -20, 4, 0, 0, 54); q.addColorStop(0, '#ffffff'); q.addColorStop(0.45, '#c4f0ff'); q.addColorStop(1, '#58bdf5'); g.fillStyle = q; g.fill(p); g.fillStyle = INK; if (face === 'push') { stroke(g, line([-24, -15], [-10, -6], [-24, 3]), 7); stroke(g, line([20, -15], [6, -6], [20, 3]), 7); stroke(g, line([-12, 22], [-2, 15], [8, 22]), 7); } else if (face === 'wow') { g.fill(oval(-12, -8, 6, 9)); g.fill(oval(14, -8, 6, 9)); g.fill(oval(2, 20, 9, 11)); } else { g.fill(oval(-13, -6, 6, 8)); g.fill(oval(15, -6, 6, 8)); stroke(g, line([-10, 13], [1, 24, 13, 13]), 6); } return (DOTS[face] = c); }
  function airDots(g, t, s) { const f = t * fps, i = clamp(floor(f) - AF0, 0, AF1 - AF0 - 1); airFilm = airFilm || makeAir(); const a = airFilm[i], b = airFilm[i + 1], u = f - floor(f), e = stringEnd(s, REACH), show = clamp((t - tAir + 0.05) / 0.3) * (1 - ramp(tGo - 0.08, tGo + 0.26, t)); a.forEach((p, k) => { const x = lerp(p[0], b[k][0], u), y = lerp(p[1], b[k][1], u), late = clamp((t - tAir - 0.25 * hash(k, 3)) / 0.18), r = p[2] * ease.back(late) * 1.14, near = hypot(x - e[0], y - e[1]) < BW + p[2] + 36 && x > e[0] - 20, face = near && t > tRush + 0.35 ? 'push' : p[3] > 170 ? 'wow' : 'calm', z = near ? 2 * sin(t * 50 + k) : 0; if (r < 2) return; g.globalAlpha = 0.93 * show; g.drawImage(dot(face), x - r + z, y - r, 2 * r, 2 * r); }); g.globalAlpha = 1; }

  // ---------- camera ----------
  const HOME = [16, -234, 1.02], CAM = [[0, HOME], [tSlow, [16, -236, 1.035]], [t1 - 0.02, [34, -254, 1.12]], [t1 + 0.14, [18, -234, 1.02], ease.out], [tHold, [14, -240, 1.035]], [tRew, [14, -240, 1.035]], [tAir, [4, -276, 1.09]], [tAir1, [0, -284, 1.12]], [tGo + 0.2, HOME], [tParty, [16, -238, 1.035]], [tQuiet - 0.05, HOME], [tC - 0.02, [30, -258, 1.13]], [tC + 0.14, [16, -226, 1.0], ease.out], [tMove - 0.1, [16, -224, 1.0]], [tEnd, HOME]];
  const hard = [[t1 + 0.02, 13], ...M.hits.flatMap((h) => films(h.s).filter((t) => !(t > tAir && t < tGo)).map((t) => [t, t > tC ? 24 : 13 + 5 * h.v])), [tC + 0.02, 16]];
  function cam(t) { const [x, y, s] = key(t, CAM), f = Math.round(t * fps); let sh = 0, z = 0; for (const [a, q] of hard) if (t >= a && t < a + 0.5) sh = max(sh, q * exp(-10 * (t - a))); for (const a of sw) if (t >= a) z = 0.024 * exp(-9 * (t - a)); return { x: x + (hash(f, 1) - 0.5) * 2 * sh, y: y + (hash(f, 2) - 0.5) * 2 * sh, s: s + z }; }
  const duckX = (t) => 640 - (t - tDuck) * (P.duckSpeed ?? 540);

  // ---------- the state ----------
  let t = 0, nx = 0, climax = null; const events = [], curves = { tempo: [], road: [], air: [], squeal: [] };
  return {
    get t() { return t; }, get count() { return 0; }, get countAt() { return -9; }, get climax() { return climax; }, events, curves,
    step() {
      t += 1 / fps; while (nx < all.length && all[nx].t <= t + 1e-9) { const e = all[nx++]; events.push(e); if (e.type === 'climax') climax = tC; }
      const s = bus(t), rate = clamp((bus(t + 0.01) - bus(t - 0.01)) / 0.02, 0, 1), fly = WHO.reduce((a, _, j) => a + abs(at(M.du[j], s)), 0) / 3;
      curves.tempo.push(+tempo(t).toFixed(4)); curves.road.push(+((at(M.v, s) / 11) * rate).toFixed(4)); curves.air.push(+(min(1.4, fly / 4) * (rate > 0.8 ? 1 : 0.5) * (t > tRew && t < tAir ? 0 : 1)).toFixed(4)); curves.squeal.push(+(pushAt(s) < 0 && rate > 0.8 ? clamp(at(M.v, s) / 8) : 0).toFixed(4));
    },
    checksum() { const s = bus(t); return `${s.toFixed(5)}|${at(M.ball, s).toFixed(5)}|${at(M.strap, s).toFixed(5)}|${WHO.map((_, j) => at(M.u[j], s).toFixed(4)).join(',')}`; },
    proof() { // measured on the ends of the string and of the strap where they are drawn, turned back by the dip of the bus
      const look = (s) => { const [x, y] = stringEnd(s), q = STRAPS[2], [u, v] = strapEnd(s, q), n = nose(s); return { ball: atan2(x - ANCHOR[0], ANCHOR[1] - y) / DEG + n / DEG, strap: atan2(u - q[0], v - RAIL) / DEG - n / DEG }; }, a = look(B1 + 1.56), b = look(G2 - 0.01), L = LEAN / DEG, near = (x, y) => abs(x - y) < 1.5, d = (x) => x.toFixed(1);
      const vMin = min(...M.v.slice(0, Math.round(F1 / DT))), pile = WHO.every((_, j) => at(M.u[j], B1 + 1.2) > 0.97), thrown = WHO.every((_, j) => at(M.u[j], G2 - 0.05) < -0.97);
      return [{ name: 'it brakes', ok: near(a.ball, -L) && near(a.strap, L), detail: `${AG} g = ${(AG * G).toFixed(2)} m/s2, atan(a / g) = ${d(L)} deg; the string leans ${d(-a.ball)} deg to the back, the strap ${d(a.strap)} deg to the front` }, { name: 'it speeds up', ok: near(b.ball, L) && near(b.strap, -L), detail: `the string leans ${d(b.ball)} deg to the front, the strap ${d(-b.strap)} deg to the back` }, { name: 'one line', ok: abs(a.ball + a.strap) < 1.5 && abs(b.ball + b.strap) < 1.5, detail: `string and strap are parallel within ${d(max(abs(a.ball + a.strap), abs(b.ball + b.strap)))} deg` }, { name: 'who goes where', ok: pile && thrown, detail: 'the three passengers are at the front window when it brakes and at the back when it speeds up' }, { name: 'the bus', ok: vMin >= 0 && AG * G < 7.96, detail: `starts at ${(V0 * 3.6).toFixed(0)} km/h, never below ${(vMin * 3.6).toFixed(1)} km/h before the last stop; a real city bus in a test: 7.96 m/s2 on dry asphalt` }];
    },
    boxes(tt) { const o = []; for (const w of laid) if (tt > w.a + (w.fast ? 0.12 : 0.3) && tt < w.b - 0.08) for (const l of w.laid) o.push({ kind: 'text', text: l.text, x: W / 2 - l.w / 2, y: l.y - l.size * 0.8, w: l.w, h: l.size * 1.1 }); return o; },
    draw(ctx) {
      const s = bus(t), rate = clamp((bus(t + 0.01) - bus(t - 0.01)) / 0.02, -1, 1), dist = at(M.s, s), c = cam(t), a = pushAt(s), braking = a < 0, rew = t > tRew && t < tAir, inAir = t > tAir - 0.06 && t < tGo + 0.28, g = ctx, dark = ramp(tAir - 0.04, tAir + 0.22, t) * (1 - ramp(tGo - 0.06, tGo + 0.2, t));
      g.save(); g.scale(K, K); sky(g, t, dist); g.translate(540, 960); g.scale(c.s, c.s); g.translate(-c.x, -c.y); ground(g, s, dist, abs(rate)); rush(g, s, dist, abs(rate)); skid(g, s);
      { const q = g.createRadialGradient(0, 0, 10, 0, 0, 500); q.addColorStop(0, rgba(INK, 0.5)); q.addColorStop(0.8, rgba(INK, 0.34)); q.addColorStop(1, rgba(INK, 0)); g.save(); g.translate(10, ROAD + 4); g.scale(1.12, 0.075); g.fillStyle = q; g.fillRect(-520, -520, 1040, 1040); g.restore(); }
      g.save(); g.translate(0, 60 + hop(s)); g.rotate(nose(s)); g.translate(0, -60); room(g); for (const q of STRAPS) strap(g, s, q); const e = stringEnd(s, REACH), fly = abs(at(M.strap, s)) > 0.2 || (t > tC && t < tMove), look = toward(120, -580, e[0], e[1]);
      birdOn(g, s, STRAPS[2], { t, eye: t < t1 ? 'ok' : fly ? 'wide' : 'ok', look, mouth: fly && rate > 0.5 ? 'scream' : 'smile', flap: fly && !rew ? 0.6 + 0.6 * sin(t * 46) : 0.1 * sin(t * 6) });
      stool(g, WHO[0].home[0], '#8a5cff'); stool(g, WHO[1].home[0], '#ff8a3c'); stool(g, WHO[2].home[0], '#8a5cff'); if (!rew) bursts(g, t); for (const j of braking || a === 0 ? [2, 1, 0] : [1, 0, 2]) animal(g, j, t, s);
      const ca = at(M.cat, s), cm = mood(-1, t, s, 316, -310, 0, 0), co = { ...cm, a: clamp(ca, -0.5, 0.75), sq: clamp(ca) }; catDriver(g, co); wheelAndPaws(g, co); coffee(g, t, s); babySeat(g);
      if (dark > 0) { g.save(); g.beginPath(); g.roundRect(X0, TOP, X1 - X0, -TOP, [52, 40, 6, 6]); g.clip(); g.fillStyle = rgba('#1a2470', 0.6 * dark); g.fillRect(X0, TOP, X1 - X0, -TOP); g.restore(); babySeat(g); }
      if (inAir) airDots(g, t, s); const gh = t < tGo ? ramp(t1 + 0.4, t1 + 0.6, t) * (1 - ramp(tRew - 0.1, tRew, t)) : ramp(tGo + 0.3, tGo + 0.5, t) * (1 - ramp(tParty - 0.12, tParty, t)); ghost(g, t, s, gh, t < tGo ? -1 : 1);
      const calm = t < t1 ? { eye: 'ok', mouth: 'smile', look: t < 0.4 ? [0.3, 0] : [0.8 * Math.sign(sin(t * 5.5)), 0] } : t < tRew ? { eye: 'smug', mouth: 'smirk', look: [0.2, 0] } : t < tGo ? { eye: 'ok', mouth: t > tRush + 0.3 ? 'o' : 'smile', look: t > tRush + 0.3 ? [0.9, 0.1] : [0, 0] } : t < tC ? { eye: 'smug', mouth: 'smirk', look: [0.4, 0] } : { eye: 'smug', mouth: 'smirk', look: [0.2, 0.4] };
      if (t >= tHat && t < tOn) topHat(g, ...hatAt(t, s), 0.94); balloon(g, s, { t, ...calm, squash: inAir ? clamp((t - tRush - 0.3) / 0.4) : 0, hat: t >= tLand, hatUp: 24 * abs(sin((t - tLand) * 13)) * exp(-(t - tLand) * 8) }); if (t >= tOn && t < tLand) topHat(g, ...hatAt(t, s), 0.94);
      arrows(g, t); if (t > tQuack && t < t1 + 0.05) { const k = ease.back((t - tQuack) / 0.18); g.save(); g.translate(330, -470); g.scale(k, k); g.rotate(0.1); const p = closed([-15, -70], [15, -70], [9, 8], [-9, 8]); stroke(g, p, 26); stroke(g, oval(0, 34, 13, 13), 26); inked(g, p, '#ff3b2a', 0); inked(g, oval(0, 34, 13, 13), '#ff3b2a', 0); g.restore(); }
      shell(g, s, rate, braking); g.restore(); for (const x of WHEELS) wheel(g, x, dist * PX / WR, clamp(at(M.v, s) * rate / 9)); smoke(g, t, s);
      if (t > tDuck - 0.1 && t >= tC) { const x = duckX(t), wk = (t - tDuck) * 3.4, qk = (i) => { for (let k = 0; k < 5; k++) { const q = t - (tDuck + 0.5 + 0.42 * k + (k % 2) * 0.05); if (q > 0 && q < 0.16 && k % 4 === i) return true; } return false; }; for (let i = 3; i >= 1; i--) duck(g, x + 95 + i * 118, 330 + 6 * (i % 2), 0.82, { small: true, p: wk * 1.35 + i * 0.27, quack: qk(i) }); duck(g, x, 338, 1.22, { p: wk, quack: qk(0) }); }
      g.restore();
      if (rew) { const k = ramp(tRew, tRew + 0.08, t) * (1 - ramp(tAir - 0.08, tAir, t)); g.save(); g.scale(K, K); g.fillStyle = `rgba(20,20,60,${(0.24 * k).toFixed(3)})`; g.fillRect(0, 0, 1080, 1920); g.fillStyle = `rgba(255,255,255,${(0.16 * k).toFixed(3)})`; for (let i = 0; i < 9; i++) g.fillRect(0, (i * 230 + t * 2600) % 1980 - 30, 1080, 5 + 22 * hash(i, 5)); g.globalAlpha = k; g.translate(540, 262); for (const x of [-62, 62]) { const p = closed([x + 48, -78], [x - 62, 0], [x + 48, 78]); stroke(g, p, 36); stroke(g, p, 14, '#ffffff'); inked(g, p, '#ffffff', 0); } g.restore(); }
      for (const w of laid) { if (t < w.a || t > w.b) continue; const q = ease.back((t - w.a) / (w.fast ? 0.15 : 0.26)), al = clamp((t - w.a) / 0.06) * clamp((w.b - t) / 0.07), my = (w.laid[0].y + w.laid[w.laid.length - 1].y) / 2 - w.laid[0].size * 0.3; g.save(); g.globalAlpha = al; g.translate(W / 2, my); g.scale(q, q); g.translate(-W / 2, -my); w.laid.forEach((l, i) => extruded(g, l.text, W / 2, l.y, { size: l.size, color: l.color, depth: i || w.fast ? 0.075 : 0.045, depthColor: rgba(shade(l.color, -0.62)), outline: 0.1, outlineColor: '#000000', spacing: 0.02 })); g.restore(); }
    },
  };
}
