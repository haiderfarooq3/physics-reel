// picture-pour: a few thousand balls pour into a glass box, and the pile turns out to be a painting.
// The trick, which the video tells at the end: the same fall runs twice. The first run has no colours, it only shows where
// every ball ends up. Then each ball gets the colour the painting has at that place, and exactly the same fall runs again.
// Nothing looks at the balls or steers them: the pipes swing and the wheels turn on a timetable (MACHINE). `check` compares
// where the balls end in both runs and fails if a single one lies anywhere else.
// The timetable fills the sides first and leaves a valley in the middle, so a face in the middle of a picture comes last.
// Another picture: put the file next to the preset, set sim.picture, sim.crop ([x, y, width, height] as parts of the
// picture, trimmed to the shape of the box) and sim.title. The fall doesn't depend on the picture, so the seed stays good.
// Only another number of balls (sim.balls) needs a new `scan`.
import { RNG } from '../core/rng.js';
import { rgba, clamp, lerp, ease, canvas, shade, extruded } from '../core/gfx.js';

export const TAU = Math.PI * 2, smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); }, part = (t, a, b) => clamp((t - a) / (b - a));
// a list of [second, value] with straight lines in between: the value at t, and everything it adds up to by then
export const along = (list, t) => { if (t <= list[0][0]) return list[0][1]; for (let i = 1; i < list.length; i++) if (t <= list[i][0]) { const [a, p] = list[i - 1], [b, q] = list[i]; return p + ((q - p) * (t - a)) / (b - a); } return list[list.length - 1][1]; };
export const total = (list, t) => { let sum = Math.min(0, t) * list[0][1]; for (let i = 1; i < list.length && t > list[i - 1][0]; i++) { const a = list[i - 1][0], e = Math.min(t, list[i][0]); sum += ((list[i - 1][1] + along(list, e)) / 2) * (e - a); } return sum + Math.max(0, t - list[list.length - 1][0]) * list[list.length - 1][1]; };
export const lin = (x, x0, y0, x1, y1, ...stops) => { const g = x.createLinearGradient(x0, y0, x1, y1); for (const [a, c] of stops) g.addColorStop(a, c); return g; };

// ---------- the picture ----------
let IMG = null;
export async function load({ preset, url }) { // called by main.js before the first create()
  const file = preset.sim?.picture; if (!file) throw new Error('sim.picture is missing: the file name of a picture next to the preset');
  const img = new Image(); img.src = new URL(file, new URL(url, location.href)).href;
  try { await img.decode(); } catch { throw new Error(`cannot read the picture "${file}" (its path starts at the preset)`); }
  IMG = img;
}
const toLinear = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }, toByte = (v) => Math.round(255 * clamp(v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
// the average colour of the picture under every ball, mixed the way light mixes
function colours(X, Y, d, crop = [0, 0, 1, 1], img = IMG, T = BOX.T) {
  const w = BOX.R - BOX.L, h = BOX.F - T, c = canvas(w, h), x = c.getContext('2d', { willReadFrequently: true }), want = w / h;
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height; let cx = crop[0] * iw, cy = crop[1] * ih, cw = crop[2] * iw, ch = crop[3] * ih;
  if (cw / ch > want) { cx += (cw - ch * want) / 2; cw = ch * want; } else { cy += (ch - cw / want) / 2; ch = cw / want; }
  x.imageSmoothingQuality = 'high'; x.drawImage(img, cx, cy, cw, ch, 0, 0, w, h);
  const D = x.getImageData(0, 0, w, h).data, L = Array.from({ length: 256 }, (_, i) => toLinear(i)), a = (d / 2) * 0.93, out = [];
  for (let i = 0; i < X.length; i++) {
    const x0 = clamp(Math.round(X[i] - BOX.L - a), 0, w - 2), x1 = clamp(Math.round(X[i] - BOX.L + a), x0 + 1, w), y0 = clamp(Math.round(Y[i] - T - a), 0, h - Math.ceil(d)), y1 = clamp(Math.round(Y[i] - T + a), y0 + Math.floor(d * 0.6), h); let r = 0, g = 0, b = 0, n = 0;
    for (let v = y0; v < y1; v++) for (let u = x0, o = (v * w + x0) * 4; u < x1; u++, o += 4) { r += L[D[o]]; g += L[D[o + 1]]; b += L[D[o + 2]]; n++; }
    out.push([toByte(r / n), toByte(g / n), toByte(b / n)]);
  }
  return out;
}

// ---------- the machine: where everything stands at second t. Only the clock decides ----------
export const BOX = { L: 50, T: 616, R: 1030, F: 1830, C: 372 }, EDGE = 90, LID = [571, 661]; // the glass box (T: how high the balls come), its frame, the top bar
const MACHINE = {
  start: 1, first: 14, calm: 2.967, last: 1.6667, // a few balls in the first second, then the flood; it ends `calm` before the reveal, the last ball leaves `last` before it
  x: 82, y: 412, nozzle: 50, mouth: 60, jet: 640, fan: 0.09, lastAt: 400, step: 47,
  // the pipes: how much of its time a pipe points at each distance from it (steps of 47 px, the first one lies behind it by the glass) and how long it takes there and back
  parts: [{ until: 0.83, sweep: 1.64, time: [0.25, 0.2, 0, 0, 0.004, 0.098, 0.224, 0.368, 0.524, 0.692, 0.869] }, { until: 1, sweep: 1.5, time: [0.13, 0.22, 0.11, 0.91, 1.73, 1.8, 1.63, 1.17, 0.69, 0.74, 0.88] }],
  // the wheels climb with the pile and glide on their rail. First they throw fast and inwards (two fountains that cross), then
  // slowly outwards, which builds the sides and leaves the valley; for the last part they fold up and only the pipes pour
  wheel: { x: 314.5, r: 92, blade: 8, from: 925, to: 480, turn: [[0, 9], [8, 9], [9.5, -3.09]], glide: [38.7, 3.46], at: 0.3 },
};
export function machine(P, reveal) {
  const M = { ...MACHINE, ...P.machine }, Q = M.wheel, t0 = M.start, t1 = reveal - M.calm, ts = t0 + (t1 - t0) * M.parts[0].until, up = (t) => clamp((t - t0) / (t1 - t0)), g = P.gravity ?? 1500, turn = [...Q.turn, [ts, Q.turn[Q.turn.length - 1][1]], [ts + 0.6, 0]];
  const parts = M.parts.map(({ until, sweep, time }) => { const sum = time.reduce((a, b) => a + b, 0); let c = 0; return { until, sweep, sum: [0, ...time.map((v) => (c += v / sum))] }; });
  const place = (p, side, t) => { const w = 1 - Math.abs(((((t / p.sweep + (side > 0 ? 0 : 0.5)) % 1) + 1) % 1) * 2 - 1); let k = 1; while (k < p.sum.length - 1 && p.sum[k] < w) k++; const a = p.sum[k - 1], b = p.sum[k]; return M.step * (k - 2 + (b > a ? (w - a) / (b - a) : 0)); };
  // a pipe's angle below level, so that its jet comes down at the distance the timetable names, on a pile that grows at an even pace
  const pipe = (side, t) => {
    const u = up(t); let i = 0; while (i < parts.length - 1 && u > parts[i].until) i++;
    let x = place(parts[i], side, t); if (i && u < parts[i - 1].until + 0.03) { const o = place(parts[i - 1], side, t); x = o + (x - o) * smooth((u - parts[i - 1].until) / 0.03); }
    if (t > t1 + 0.1) x = lerp(x, M.lastAt, smooth((t - t1 - 0.1) / 0.7)); // both pipes come to rest pointing at the middle, for the last ball
    const D = Math.max(150, BOX.F - (BOX.F - BOX.T) * u - M.y - 20), m = Math.max(1, Math.abs(x)), k = (g * m * m) / (2 * M.jet * M.jet), an = Math.atan2(-m + Math.sqrt(Math.max(0, m * m - 4 * k * (k - D))), 2 * k); return x < 0 ? Math.PI - an : an;
  };
  const wheel = (side, t) => {
    const [ga, ge] = Q.glide, k = TAU / ge, u = part(t, 0, ts), fold = part(t, ts + 0.05, ts + 0.5), lift = part(t, ts, ts + 0.9), y1 = Q.to, vy = t > 0 && t < ts ? (y1 - Q.from) / ts : t >= ts && lift < 1 ? (402 - y1) / 0.9 : 0;
    const y = t < 0 ? lerp(Q.from, y1, smooth(-t / 1)) : lift > 0 ? lerp(y1, 402, lift) : lerp(Q.from, y1, u);
    return { x: 540 - side * (540 - Q.x) + side * ga * Math.sin(k * t), vx: side * ga * k * Math.cos(k * t), y, vy, th: side * (Q.at + total(turn, t)), om: side * along(turn, t), r: lerp(Q.r, 18, fold) };
  };
  return { M, g, t0, t1, ts, tLast: reveal - M.last, pipe, wheel, up };
}

// ---------- the fall ----------
// Round balls with real contacts: gravity, a little air, bounces off each other, the glass, the floor and the wheels.
// m.plan (optional): when every ball leaves (at), out of which pipe (side), where in its mouth (lane, -1 to 1), how fast (push) and how
// many at the end fall alone (last); TOUCH then says when each of those touches the pile first.
// Contacts are solved from the bottom up, a resting ball leans on the one below it; what lies still deep in the pile sleeps.
export function fall(P, seed, fps, m, opens) {
  const { M, g, plan } = m, rng = RNG(seed), N = P.balls ?? 4812, { L, T, R, F, C } = BOX, across = P.across ?? Math.round((R - L) / Math.sqrt((4 * 0.825 * (R - L) * (F - T)) / (Math.PI * N)) - 0.5), d = (R - L) / ((across + 0.5) * 1.0005), r = d / 2;
  const sub = 8, h = 1 / fps / sub, drag = g / (1250 * 1250), E = 0.3, EW = 0.4, EM = 0.35, quiet = 70, rub = 0.05, light = 0.12, slow = 1 - 4 * h, floor = 1 - 5 * h;
  const F64 = () => new Float64Array(N), X = F64(), Y = F64(), VX = F64(), VY = F64(), FX = F64(), FY = F64(), REL = F64(), ST = new Uint8Array(N), STILL = new Uint8Array(N), HIT = new Uint8Array(N), RANK = new Int32Array(N), LAND = new Int32Array(N).fill(1e9), SLEEP = new Int32Array(N).fill(1e9), TOUCH = F64();
  if (plan) REL.set(plan.at); else { const few = M.first, n = N - few - 1, ramp = 0.5, rate = n / (m.t1 - m.t0 - ramp / 2); for (let i = 0; i < few; i++) REL[i] = 0.03 + (i * (m.t0 - 0.03)) / few; for (let i = 0; i < n; i++) { const q = i / rate; REL[few + i] = q < ramp / 2 ? m.t0 + Math.sqrt(2 * q * ramp) : m.t0 + q + ramp / 2; } REL[N - 1] = m.tLast; }
  const cell = d, GX = L - 2 * cell, GY = -300, GW = Math.ceil((R - L) / cell) + 5, GH = Math.ceil((F + 1300 - GY) / cell) + 2, head = new Int32Array(GW * GH), next = new Int32Array(N), bed = new Int32Array(GW * GH).fill(-1), under = new Int32Array(N);
  const cellOf = (i) => { let a = Math.floor((X[i] - GX) / cell), b = Math.floor((Y[i] - GY) / cell); a = a < 0 ? 0 : a >= GW ? GW - 1 : a; b = b < 0 ? 0 : b >= GH ? GH - 1 : b; return b * GW + a; };
  const MP = 60000, pi = new Int32Array(MP), pj = new Int32Array(MP), act = new Int32Array(N), hits = [], lastHits = [], order = [], bins = Math.ceil((R - L) / (2 * d)), top = new Float64Array(bins), tmp = new Float64Array(bins); let na = 0, out = 0, t = 0, f = 0, open = false;

  function substep() {
    t += h;
    while (out < N && REL[out] <= t) { // out of the pipes: they take turns, three balls next to each other
      const i = out++, side = plan ? plan.side[i] : i % 2 ? -1 : 1, a = m.pipe(side, t), c = Math.cos(a) * side, s = Math.sin(a), alone = i >= N - (plan ? plan.last : 1), o = alone ? 0 : (plan ? plan.lane[i] : ((Math.floor(i / 2) * 2) % 3) - 1) * ((M.mouth - d) / 2) + rng.range(-1.5, 1.5), v = (plan ? M.jet * plan.push[i] : M.jet) * (plan && alone ? rng.range(0.985, 1.015) : rng.range(0.93, 1.07)), b = alone ? 0 : rng.range(-M.fan, M.fan);
      X[i] = (side > 0 ? M.x : 1080 - M.x) + c * M.nozzle - s * o * side; Y[i] = M.y + s * M.nozzle + c * o * side; VX[i] = v * (c - s * b * side); VY[i] = v * (s + c * b * side); ST[i] = 1; RANK[i] = na; act[na++] = i;
    }
    head.fill(-1);
    for (let a = 0; a < na; a++) {
      const i = act[a]; VY[i] += g * h; const v = Math.sqrt(VX[i] * VX[i] + VY[i] * VY[i]), k = 1 - (open ? 0 : Math.min(0.5, drag * v * h)) - 0.05 * h; VX[i] *= k; VY[i] *= k; if (HIT[i] > 2 && !open) { VX[i] *= slow; VY[i] *= slow; } HIT[i] = 0;
      X[i] += VX[i] * h; Y[i] += VY[i] * h; const c = cellOf(i); next[i] = head[c]; head[c] = i;
    }
    // who is near whom, the deepest ball first
    let np = 0; const m2 = (d + 1) * (d + 1);
    for (let a = 0; a < na; a++) {
      const i = act[a], c = cellOf(i), cx = c % GW, cy = (c - cx) / GW, xi = X[i], yi = Y[i];
      for (let yy = Math.max(0, cy - 1); yy <= cy + 1 && yy < GH; yy++) for (let xx = Math.max(0, cx - 1); xx <= cx + 1 && xx < GW; xx++) {
        const k = yy * GW + xx;
        for (let j = bed[k]; j >= 0; j = under[j]) { const dx = X[j] - xi, dy = Y[j] - yi; if (dx * dx + dy * dy < m2 && np < MP) { pi[np] = i; pj[np++] = j; } }
        for (let j = head[k]; j >= 0; j = next[j]) if (RANK[j] > a) { const dx = X[j] - xi, dy = Y[j] - yi; if (dx * dx + dy * dy < m2 && np < MP) { pi[np] = i; pj[np++] = j; } }
      }
    }
    let loud = 0, lx = 0, mine = 0; const wheels = open || t > m.ts + 0.5 ? [] : [m.wheel(1, t), m.wheel(-1, t)], tilt = open ? doors(t, opens) : 0, cd = Math.cos(tilt), sd = Math.sin(tilt), om = open ? (doors(t + 1e-3, opens) - tilt) / 1e-3 : 0;
    const heard = (v, i) => { if (v > loud) { loud = v; lx = X[i]; } if (i === N - 1 && v > mine) mine = v; };
    for (let it = 0; it < 3; it++) {
      for (let a = 0; a < na; a++) {
        const i = act[a];
        for (const w of wheels) { // two bars that cross, round at the ends
          const ex = X[i] - w.x, ey = Y[i] - w.y, B = M.wheel.blade, fr = w.r + B + r; if (ex * ex + ey * ey > fr * fr) continue;
          for (let k = 0; k < 2; k++) {
            const an = w.th + (k * Math.PI) / 2, c = Math.cos(an), s = Math.sin(an), px = X[i] - w.x, py = Y[i] - w.y, u = clamp(px * c + py * s, -w.r, w.r), qx = u * c, qy = u * s, ax = px - qx, ay = py - qy, q2 = ax * ax + ay * ay, lim = r + B; if (q2 >= lim * lim || q2 < 1e-9) continue;
            const q = Math.sqrt(q2), nx = ax / q, ny = ay / q, vn = (VX[i] - w.vx + w.om * qy) * nx + (VY[i] - w.vy - w.om * qx) * ny; X[i] = w.x + qx + nx * lim; Y[i] = w.y + qy + ny * lim;
            if (vn < 0) { if (!it) heard(-vn, i); VX[i] -= (1 + EM) * vn * nx; VY[i] -= (1 + EM) * vn * ny; }
          }
        }
        if (Y[i] < F + r) {
          if (X[i] < L + r) { X[i] = L + r; if (VX[i] < 0) { if (!it) heard(-VX[i], i); VX[i] *= VX[i] < -quiet ? -EW : 0; } }
          else if (X[i] > R - r) { X[i] = R - r; if (VX[i] > 0) { if (!it) heard(VX[i], i); VX[i] *= VX[i] > quiet ? -EW : 0; } }
        }
        if (Y[i] < C + r) { Y[i] = C + r; if (VY[i] < 0) VY[i] *= -EW; }
        if (!open) { if (Y[i] > F - r) { Y[i] = F - r; if (!it) { HIT[i]++; VX[i] *= floor; } if (VY[i] > 0) { if (!it) heard(VY[i], i); VY[i] *= VY[i] > quiet ? -EW : 0; } } }
        else if (cd > 0.02) for (const side of [1, -1]) { // the floor: two doors that swing down from the outer corners
          const px = (X[i] - (side > 0 ? L : R)) * side, py = Y[i] - F, along = px * cd + py * sd, over = px * sd - py * cd; if (along < 0 || along > 490 || over > r || over < -2 * r) continue;
          X[i] += (r - over) * sd * side; Y[i] -= (r - over) * cd; const vn = VX[i] * side * sd - VY[i] * cd + om * along; if (vn < 0) { VX[i] -= vn * sd * side; VY[i] += vn * cd; }
        }
      }
      for (let p = 0; p < np; p++) {
        const i = pi[p], j = pj[p], dx = X[j] - X[i], dy = Y[j] - Y[i], q2 = dx * dx + dy * dy; if (q2 >= d * d || q2 < 1e-9) continue;
        const q = Math.sqrt(q2), nx = dx / q, ny = dy / q, vr = (VX[j] - VX[i]) * nx + (VY[j] - VY[i]) * ny; let wi = 1, wj = ST[j] === 1 ? 1 : 0;
        if (!it) { HIT[i]++; HIT[j]++; }
        if (wj && vr > -quiet) { const s = 1 + (light - 1) * clamp(Math.abs(ny) * 1.6); if (ny < 0) wi = s; else wj = s; } // at rest the lower ball carries the upper one
        const w = wi + wj;
        if (vr < 0) {
          if (!it) { heard(-vr, i); if (j === N - 1 && -vr > mine) mine = -vr; }
          const J = (-(1 + (vr < -quiet ? E : 0)) * vr) / w, K = (rub * ((VX[i] - VX[j]) * ny - (VY[i] - VY[j]) * nx)) / w; // along the line between them, and a little rubbing across it
          VX[i] -= wi * (J * nx + K * ny); VY[i] -= wi * (J * ny - K * nx); if (wj) { VX[j] += wj * (J * nx + K * ny); VY[j] += wj * (J * ny - K * nx); }
        }
        const c = (0.7 * Math.max(0, d - q - 0.02)) / w; X[i] -= nx * c * wi; Y[i] -= ny * c * wi; if (wj) { X[j] += nx * c * wj; Y[j] += ny * c * wj; }
      }
    }
    if (loud > 130) hits.push([t, loud, lx]); if (mine > 60 && !open) lastHits.push([t, mine, X[N - 1]]);
    if (plan && !open) for (let i = N - plan.last; i < out; i++) if (HIT[i] && !TOUCH[i]) TOUCH[i] = t;
  }
  function step() {
    if (opens != null && !open && f / fps >= opens - 1e-9) { open = true; na = 0; bed.fill(-1); for (let i = 0; i < N; i++) { ST[i] = 1; VX[i] = VY[i] = 0; act[na++] = i; } } // the floor opens: everybody wakes up
    for (let a = 1; a < na; a++) { const i = act[a], y = Y[i]; let b = a - 1; while (b >= 0 && Y[act[b]] < y) { act[b + 1] = act[b]; b--; } act[b + 1] = i; }
    for (let a = 0; a < na; a++) { const i = act[a]; FX[i] = X[i]; FY[i] = Y[i]; RANK[i] = a; }
    for (let s = 0; s < sub; s++) substep(); f++; t = f / fps; // no rounding drift in the clock
    if (open) { let k = 0; for (let a = 0; a < na; a++) { const i = act[a]; if (Y[i] < 2760) act[k++] = i; else ST[i] = 3; } na = k; return; }
    top.fill(F); const bin = (i) => { const b = Math.floor((X[i] - L) / (2 * d)); return b < 0 ? 0 : b >= bins ? bins - 1 : b; };
    for (let a = 0; a < na; a++) { const i = act[a], move = Math.abs(X[i] - FX[i]) + Math.abs(Y[i] - FY[i]); if (move < 0.5) { if (STILL[i] < 250) STILL[i]++; } else STILL[i] = 0; if (LAND[i] > f && HIT[i] && move < 2.5) LAND[i] = f; if (STILL[i] >= 3 || HIT[i] >= 3) { const b = bin(i); if (Y[i] < top[b]) top[b] = Y[i]; } }
    for (let b = 0; b < bins; b++) tmp[b] = Math.max(top[b], top[Math.max(0, b - 1)], top[Math.min(bins - 1, b + 1)]);
    let k = 0; for (let a = 0; a < na; a++) { const i = act[a]; if (STILL[i] >= 8 && Y[i] - tmp[bin(i)] > 5 * d * 0.87) { ST[i] = 2; VX[i] = VY[i] = 0; SLEEP[i] = f; order.push(i); const c = cellOf(i); under[i] = bed[c]; bed[c] = i; } else act[k++] = i; } na = k;
  }
  return { step, jump(to) { f = to; t = f / fps; }, X, Y, ST, N, d, r, across, hits, lastHits, order, LAND, SLEEP, TOUCH, get f() { return f; }, get still() { return STILL[N - 1]; } };
}
export const doors = (t, opens) => (Math.PI / 2) * Math.pow(part(t, opens, opens + 0.62), 1.7); // how far the floor has swung open

// both runs, worked out once per preset and seed. The second one is only needed to draw (scan looks at the first)
const DONE = new Map();
export function work(P, seed, fps, T) {
  const key = JSON.stringify([P, seed, fps, T]); if (DONE.has(key)) return DONE.get(key); if (DONE.size > 2) DONE.clear();
  const { reveal, end } = T, m = T.make ? T.make() : machine(P, reveal), stop = T.stop ?? Math.floor((reveal - 0.42) * fps), opens = T.opens ?? Math.round((end - 1.8) * fps) / fps, a = fall(P, seed, fps, m); let rest = null;
  while (a.f < stop) { a.step(); if (rest == null && a.f / fps > m.tLast + 0.2 && a.still >= 3) rest = a.f / fps; else if (rest != null && !a.still) rest = null; }
  const N = a.N, sky = Array(a.across).fill(BOX.F); for (let i = 0; i < N; i++) for (let k = -1; k <= 1; k += 2) { const b = clamp(Math.floor((a.X[i] + k * a.r * 0.5 - BOX.L) / a.d), 0, a.across - 1); sky[b] = Math.min(sky[b], a.Y[i] - a.r); } // the top of the pile, one number per ball width
  const o = { P, m, N, d: a.d, r: a.r, across: a.across, X: a.X, Y: a.Y, hits: a.hits, lastHits: a.lastHits, order: a.order, SLEEP: a.SLEEP, LAND: a.LAND, TOUCH: a.TOUCH, stop, opens, rest, high: Math.min(...sky), low: Math.max(...sky) };
  o.togo = (() => { const n = new Int32Array(stop + 2); for (let i = 0; i < N; i++) if (a.LAND[i] <= stop) n[a.LAND[i]]++; let left = N; return Array.from(n, (v) => (left -= v)); })(); // how many are still on their way at each frame
  let two = null; o.second = () => { // the same fall again, this time every place is kept; then the floor opens
    if (two) return two; const b = fall(P, seed, fps, m, opens), frames = Math.round(end * fps) + 1, pos = new Uint16Array(frames * N * 2).fill(65535); let same = 0, far = 0, left = 0;
    const keep = (f) => { for (let i = 0, k = f * N * 2; i < N; i++, k += 2) if (b.ST[i] === 1 || b.ST[i] === 2) { pos[k] = clamp(Math.round((b.X[i] + 500) * 16), 0, 65000); pos[k + 1] = clamp(Math.round((b.Y[i] + 500) * 16), 0, 65000); } };
    while (b.f < stop) { b.step(); keep(b.f); }
    for (let i = 0; i < N; i++) { const q = Math.hypot(a.X[i] - b.X[i], a.Y[i] - b.Y[i]); if (q === 0) same++; far = Math.max(far, q); }
    const upto = Math.round(opens * fps), hush = b.hits.length; for (let f = stop + 1; f <= upto; f++) pos.copyWithin(f * N * 2, stop * N * 2, (stop + 1) * N * 2);
    b.jump(upto); while (b.f < frames - 1) { b.step(); keep(b.f); } for (let i = 0; i < N; i++) if (b.ST[i] === 1 && b.Y[i] < 1920 + a.r) left++;
    return (two = { pos, same, far, left, hits: b.hits.slice(hush) });
  };
  DONE.set(key, o); return o;
}

// ---------- how it looks ----------
export const pic = (w, h, paint, q = 1) => { const c = canvas(w * q, h * q), x = c.getContext('2d'); x.scale(q, q); paint(x, w, h); return { c, w, h }; };
export const blob = (q, ...stops) => pic(q * 2, q * 2, (x) => { const g = x.createRadialGradient(q, q, 0, q, q, q); for (const [a, c] of stops) g.addColorStop(a, c); x.fillStyle = g; x.fillRect(0, 0, q * 2, q * 2); });
export const WALL = { x: -340, y: -320, w: 1760, h: 3120 };
export function paintWall(x, w, h) { // a gallery wall in dark red, striped paper, a rail and a panel far down
  x.fillStyle = lin(x, 0, 0, 0, h, [0, '#6d212b'], [0.45, '#611c26'], [1, '#44131b']); x.fillRect(0, 0, w, h); const r = RNG(5);
  for (let i = 5; i < w; i += 116) { x.fillStyle = 'rgba(255,185,165,0.05)'; x.fillRect(i, 0, 58, h); x.fillStyle = 'rgba(20,0,5,0.16)'; x.fillRect(i + 57, 0, 1.5, h); x.fillStyle = 'rgba(255,220,200,0.07)'; x.fillRect(i, 0, 1.5, h); }
  for (let i = 5, k = 0; i < w; i += 58, k++) for (let j = k % 2 ? 90 : 0; j < h; j += 180) { x.save(); x.translate(i + 29, j); x.fillStyle = k % 2 ? 'rgba(255,205,180,0.045)' : 'rgba(30,0,8,0.10)'; for (let q = 0; q < 4; q++) { x.rotate(Math.PI / 2); x.beginPath(); x.ellipse(0, -15, 5, 13, 0, 0, TAU); x.fill(); } x.beginPath(); x.arc(0, 0, 4, 0, TAU); x.fill(); x.restore(); }
  for (let i = 0; i < 2600; i++) { x.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.03)'; x.fillRect(r() * w, r() * h, r.range(1, 3), r.range(1, 3)); }
  const y = 2400 - WALL.y; x.fillStyle = lin(x, 0, y - 26, 0, y + 26, [0, '#2a0a10'], [0.12, '#c79a5b'], [0.35, '#8b5f2e'], [0.6, '#5a3a1a'], [1, '#1c060a']); x.fillRect(0, y - 26, w, 52); x.fillStyle = lin(x, 0, y + 26, 0, h, [0, '#260a10'], [1, '#1a060b']); x.fillRect(0, y + 26, w, h);
}
export function paintCanvas(x, w, h) { // primed linen, waiting
  x.fillStyle = lin(x, 0, 0, 0, h, [0, '#f3ebdb'], [1, '#e8dcc6']); x.fillRect(0, 0, w, h);
  for (let i = 0; i < w; i += 3) { x.fillStyle = i % 2 ? 'rgba(120,90,50,0.035)' : 'rgba(255,255,255,0.05)'; x.fillRect(i, 0, 1, h); } for (let j = 0; j < h; j += 3) { x.fillStyle = j % 2 ? 'rgba(120,90,50,0.04)' : 'rgba(255,255,255,0.05)'; x.fillRect(0, j, w, 1); }
  const dark = 'rgba(66,38,16,0.42)', none = 'rgba(66,38,16,0)'; x.fillStyle = lin(x, 0, 0, 40, 0, [0, dark], [1, none]); x.fillRect(0, 0, 40, h); x.fillStyle = lin(x, w, 0, w - 26, 0, [0, dark], [1, none]); x.fillRect(w - 26, 0, 26, h); x.fillStyle = lin(x, 0, h, 0, h - 22, [0, dark], [1, none]); x.fillRect(0, h - 22, w, 22);
  x.fillStyle = lin(x, 0, 0, 0, 9, [0, '#b99a6c'], [0.5, '#dcc49a'], [1, 'rgba(120,85,45,0.0)']); x.fillRect(0, 0, w, 9);
}
function paintBar(len) { // one side of a carved gold frame, its outer edge on top, both ends cut at 45 degrees
  return pic(len, EDGE, (x, w, h) => {
    x.beginPath(); x.moveTo(0, 0); x.lineTo(w, 0); x.lineTo(w - h, h); x.lineTo(h, h); x.closePath(); x.clip();
    x.fillStyle = lin(x, 0, 0, 0, h, [0, '#3a2309'], [0.03, '#8f6424'], [0.1, '#f8dd92'], [0.17, '#c9943b'], [0.245, '#74501a'], [0.285, '#432a0a'], [0.31, '#a97a2d'], [0.4, '#e6bd63'], [0.54, '#b88634'], [0.67, '#744d18'], [0.71, '#4a2e0c'], [0.74, '#caa04a'], [0.81, '#fff0c0'], [0.89, '#bf8e39'], [0.945, '#573810'], [1, '#241404']); x.fillRect(0, 0, w, h);
    const n = Math.round((w - h) / 64), st = w / n; for (let i = 0; i < n; i++) { const c = (i + 0.5) * st; for (const [dx, dy, a] of [[0, 1.6, 'rgba(60,34,6,0.55)'], [0, 0, '#f3d384']]) { x.fillStyle = a; for (const k of [-1, 1]) { x.beginPath(); x.moveTo(c + k * 4 + dx, 45 + dy); x.bezierCurveTo(c + k * 10, 32 + dy, c + k * 22, 31 + dy, c + k * 29, 42 + dy); x.bezierCurveTo(c + k * 23, 40 + dy, c + k * 18, 47 + dy, c + k * 24, 54 + dy); x.bezierCurveTo(c + k * 14, 57 + dy, c + k * 8, 52 + dy, c + k * 4 + dx, 45 + dy); x.fill(); } x.beginPath(); x.ellipse(c, 45 + dy, 4.2, 9.5, 0, 0, TAU); x.fill(); } }
    for (let i = 7; i < w; i += 14.5) { x.fillStyle = 'rgba(60,34,6,0.6)'; x.beginPath(); x.arc(i + 0.8, 74.4, 5, 0, TAU); x.fill(); const g = x.createRadialGradient(i - 1.6, 71, 0.5, i, 73, 5); g.addColorStop(0, '#fffbe2'); g.addColorStop(0.5, '#e2b659'); g.addColorStop(1, '#8a5f20'); x.fillStyle = g; x.beginPath(); x.arc(i, 73, 4.7, 0, TAU); x.fill(); }
  });
}
function paintFrame(x, w, h) { // the two sides; the floor and the top move, so they are pieces of their own
  const side = paintBar(h); x.save(); x.translate(0, h); x.rotate(-Math.PI / 2); x.drawImage(side.c, 0, 0); x.restore(); x.save(); x.translate(w, 0); x.rotate(Math.PI / 2); x.drawImage(side.c, 0, 0); x.fillStyle = 'rgba(30,12,0,0.2)'; x.beginPath(); x.moveTo(0, 0); x.lineTo(h, 0); x.lineTo(h - EDGE, EDGE); x.lineTo(EDGE, EDGE); x.closePath(); x.fill(); x.restore();
}
export const BRASS = [[0, '#3b240b'], [0.1, '#94682a'], [0.28, '#ffe8ad'], [0.46, '#d7a34b'], [0.75, '#84591f'], [1, '#33200a']];
function paintPipe(x) { // points to the right, turns round (56, 60)
  const tube = (a, b, r) => { x.fillStyle = lin(x, 0, 60 - r, 0, 60 + r, ...BRASS); x.fillRect(a, 60 - r, b - a, r * 2); x.fillStyle = 'rgba(40,22,4,0.5)'; x.fillRect(a, 60 - r, 1.5, r * 2); x.fillRect(b - 1.5, 60 - r, 1.5, r * 2); };
  tube(20, 100, 33); tube(14, 30, 38); tube(90, 108, 39); tube(96, 102, 41);
}

export const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, hz = (n) => { const q = /^([A-G])([#b]?)(-?\d)$/.exec(n); if (!q) throw new Error('not a note: ' + n); return 440 * Math.pow(2, (NOTE[q[1]] + (q[2] === '#' ? 1 : q[2] === 'b' ? -1 : 0) + 12 * (Number(q[3]) + 1) - 69) / 12); };
export const line = (text) => { let at = 0; return String(text || '').split(/[\s|]+/).filter(Boolean).map((k) => { const [n, b] = k.split('/'), o = { at, beats: Number(b), notes: n === '-' ? [] : n.split('+') }; at += o.beats; return o; }); }; // "F#5/1 A3+C#4/2 -/1", bar lines are only for reading

// draws the balls, the machine and the frame. image: a picture (or a canvas) instead of the loaded one, paint: another wall or canvas,
// top: how high the frame goes, from: where the picture starts, reach: how far the rail goes on past the edges, res: how sharp the resting pile is kept (for a camera that comes closer), mark: what to draw around the last balls
export function painter({ w, P, fps, end, gone, wipes = null, lid, image = null, paint = {}, top = LID[0], from = BOX.T, res = 1, reach = 60, mark = null }) {
  const { m, N, r, opens, stop } = w, M = m.M;
  let ART = null; const art = () => ART || (ART = (() => {
    const img = image || IMG, col = img ? colours(w.X, w.Y, w.d, P.crop, img, from) : Array.from({ length: N }, () => [170, 150, 130]), Q = 2, S = Math.ceil(r * 1.3 * 2 * Q) + 4, per = Math.floor(2800 / S), ivory = [244, 236, 220], c0 = S / 2;
    const gloss = canvas(S, S), gx = gloss.getContext('2d'); { gx.beginPath(); gx.arc(c0, c0, r * Q, 0, TAU); gx.clip(); let g = gx.createRadialGradient(c0 - r * 0.5, c0 - r * 0.6, r * Q * 0.55, c0, c0, r * Q * 1.02); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.7, 'rgba(0,0,0,0.09)'); g.addColorStop(1, 'rgba(0,0,0,0.36)'); gx.fillStyle = g; gx.fillRect(0, 0, S, S); g = gx.createRadialGradient(c0 - r * 0.62, c0 - r * 0.7, 0, c0 - r * 0.62, c0 - r * 0.7, r * Q * 0.52); g.addColorStop(0, 'rgba(255,255,255,0.62)'); g.addColorStop(0.45, 'rgba(255,255,255,0.2)'); g.addColorStop(1, 'rgba(255,255,255,0)'); gx.fillStyle = g; gx.fillRect(0, 0, S, S); }
    const DS = Math.ceil(r * 4.8) + 2, dper = Math.floor(2800 / DS), under = (list) => { const c = canvas(dper * DS, Math.ceil(list.length / dper) * DS), x = c.getContext('2d'); list.forEach((q, i) => { const X = (i % dper) * DS + DS / 2, Y = Math.floor(i / dper) * DS + DS / 2, k = shade(q, -0.42), g = x.createRadialGradient(X, Y, 0, X, Y, r * 2.4); g.addColorStop(0, rgba(k, 0.8)); g.addColorStop(0.55, rgba(k, 0.62)); g.addColorStop(0.8, rgba(k, 0.36)); g.addColorStop(1, rgba(k, 0)); x.fillStyle = g; x.fillRect(X - DS / 2, Y - DS / 2, DS, DS); }); return c; };
    const sheet = (list, dark) => { const c = canvas(per * S, Math.ceil(list.length / per) * S), x = c.getContext('2d'); list.forEach((q, i) => { const X = (i % per) * S, Y = Math.floor(i / per) * S; x.fillStyle = rgba(dark ? shade(q, -0.5) : q, dark ? 0.94 : 1); x.beginPath(); x.arc(X + c0, Y + c0, r * Q * (dark ? 1.2 : 1), 0, TAU); x.fill(); if (!dark) x.drawImage(gloss, X, Y); }); return c; };
    return { col, bead: sheet(col), dark: sheet(col, true), plain: sheet([ivory]), plainDark: sheet([ivory], true), S, Q, per, wall: pic(WALL.w, WALL.h, paint.wall || paintWall), linen: pic(BOX.R - BOX.L, BOX.F - 583, paint.linen || paintCanvas), frame: pic(1160, 1920 - top, paintFrame), beam: paintBar(1160), pipe: pic(130, 120, paintPipe, 2), deep: under(col), plainDeep: under([ivory]), DS, dper, soft: blob(40, [0, 'rgba(50,25,8,0.5)'], [0.35, 'rgba(50,25,8,0.34)'], [1, 'rgba(50,25,8,0)']), glow: blob(120, [0, 'rgba(255,244,200,0.95)'], [0.12, 'rgba(255,226,130,0.6)'], [0.4, 'rgba(255,205,90,0.18)'], [1, 'rgba(255,205,90,0)']),
      drop: (() => { const c = canvas(340, 390), x = c.getContext('2d'); x.filter = 'blur(9px)'; x.fillStyle = 'rgba(12,2,5,0.85)'; x.fillRect(25, 28, 290, 337); return c; })(), cone: (() => { const c = canvas(270, 480), x = c.getContext('2d'); x.filter = 'blur(20px)'; x.fillStyle = lin(x, 0, 0, 0, 400, [0, 'rgba(255,236,190,0.5)'], [0.5, 'rgba(255,226,170,0.34)'], [1, 'rgba(255,220,160,0.12)']); x.beginPath(); x.moveTo(104, -60); x.lineTo(166, -60); x.lineTo(262, 372); x.lineTo(8, 372); x.closePath(); x.fill(); return c; })() };
  })());
  const stamp = (x, sheet, k, X, Y) => { const A = ART, S = A.S; x.drawImage(sheet, (k % A.per) * S, Math.floor(k / A.per) * S, S, S, X - S / 4, Y - S / 4, S / 2, S / 2); };
  const shadow = (x, sheet, k, X, Y) => { const q = ART.DS; x.drawImage(sheet, (k % ART.dper) * q, Math.floor(k / ART.dper) * q, q, q, X - q / 2, Y - q / 2, q, q); };
  const LY = 540, layer = () => { const c = canvas(1080 * res, 1300 * res); if (res !== 1) c.getContext('2d').scale(res, res); return c; }; let bed = null; // what sleeps is painted once
  const pile = (fr) => { if (!bed || fr < bed.f) bed = { f: 0, n: 0, deep: layer(), dark: layer(), bead: layer() }; const A = art(), z = bed.deep.getContext('2d'), a = bed.dark.getContext('2d'), b = bed.bead.getContext('2d'); while (bed.n < w.order.length && w.SLEEP[w.order[bed.n]] <= fr) { const i = w.order[bed.n++]; shadow(z, A.deep, i, w.X[i], w.Y[i] - LY); stamp(a, A.dark, i, w.X[i], w.Y[i] - LY); stamp(b, A.bead, i, w.X[i], w.Y[i] - LY); } bed.f = fr; return bed; };
  const whole = []; const finished = (plain) => { if (whole[plain]) return whole[plain]; const A = art(), c = layer(), x = c.getContext('2d'); for (let i = 0; i < N; i++) shadow(x, plain ? A.plainDeep : A.deep, plain ? 0 : i, w.X[i], w.Y[i] - LY); for (let i = 0; i < N; i++) stamp(x, plain ? A.plainDark : A.dark, plain ? 0 : i, w.X[i], w.Y[i] - LY); for (let i = 0; i < N; i++) stamp(x, plain ? A.plain : A.bead, plain ? 0 : i, w.X[i], w.Y[i] - LY); return (whole[plain] = c); };

  function balls(x, fr, now) {
    const A = art(), up = Math.round(opens * fps);
    if (fr >= stop && fr <= up) { // it lies still: the picture, and for the trick the first run without colours
      if (!wipes) return void x.drawImage(finished(0), 0, LY, 1080, 1300); const [p, q] = wipes, a = smooth(part(now, ...p)), b = smooth(part(now, ...q)), y0 = 560, y1 = 1840, Y = (k) => Math.round(lerp(y0, y1, k));
      if (a > 0 && b < 1) { const cut = (img, u, v) => { if (v > u) x.drawImage(img, 0, u - LY, 1080, v - u, 0, u, 1080, v - u); }; cut(finished(0), y0, Y(b)); cut(finished(1), Math.max(y0, Y(b)), Y(a)); cut(finished(0), Y(a), y1); const e = b > 0 ? b : a; if (e > 0 && e < 1) { x.save(); x.globalCompositeOperation = 'lighter'; x.fillStyle = lin(x, 0, Y(e) - 60, 0, Y(e) + 14, [0, 'rgba(255,240,200,0)'], [0.8, 'rgba(255,240,200,0.55)'], [1, 'rgba(255,240,200,0)']); x.fillRect(BOX.L, Y(e) - 60, BOX.R - BOX.L, 74); x.restore(); } }
      else x.drawImage(finished(0), 0, LY, 1080, 1300); return;
    }
    const pos = w.second().pos, o = fr * N * 2, was = Math.max(0, fr - 1) * N * 2, live = []; let L = null; if (fr < stop) { L = pile(fr); x.drawImage(L.deep, 0, LY, 1080, 1300); }
    // how much a ball belongs to the pile: 1 = it hardly moves for four frames before and after (at the top of a bounce it does). Only those get a dark rim
    const last = pos.length / (N * 2) - 1, back = Math.max(0, fr - 4) * N * 2, ahead = Math.min(last, fr + 4) * N * 2, still = fr > up ? 1 - part(now, opens, opens + 0.45) : 0, gap = (k, X, Y) => (pos[k] === 65535 ? 99 : Math.hypot(pos[k] / 16 - 500 - X, pos[k + 1] / 16 - 500 - Y));
    for (let i = 0; i < N; i++) { if (fr < stop && w.SLEEP[i] <= fr) continue; const a = pos[o + i * 2]; if (a === 65535) continue; const X = a / 16 - 500, Y = pos[o + i * 2 + 1] / 16 - 500, b = pos[was + i * 2], dx = b === 65535 ? 0 : X - (b / 16 - 500), dy = b === 65535 ? 0 : Y - (pos[was + i * 2 + 1] / 16 - 500); live.push([i, X, Y, dx, dy, Math.hypot(dx, dy), Math.max(still, clamp((10 - Math.max(gap(back + i * 2, X, Y), gap(ahead + i * 2, X, Y))) / 6))]); }
    for (const [i, X, Y, , , , q] of live) if (q > 0) { x.globalAlpha = q; shadow(x, A.deep, i, X, Y); } x.globalAlpha = 1; if (L) x.drawImage(L.dark, 0, LY, 1080, 1300);
    for (const [i, X, Y, , , , q] of live) { if (q > 0) { x.globalAlpha = q; stamp(x, A.dark, i, X, Y); } if (q < 1 && fr < stop && Y > 590) { x.globalAlpha = 1 - q; x.drawImage(A.soft.c, X - 11, Y - 7, 34, 34); } } x.globalAlpha = 1;
    if (L) x.drawImage(L.bead, 0, LY, 1080, 1300);
    x.lineCap = 'round'; x.lineWidth = r * 1.5; for (const [i, X, Y, dx, dy, v] of live) if (v > 13) { x.strokeStyle = rgba(A.col[i], 0.3); x.beginPath(); x.moveTo(X - dx * 0.62, Y - dy * 0.62); x.lineTo(X, Y); x.stroke(); }
    for (const [i, X, Y] of live) stamp(x, A.bead, i, X, Y);
    if (mark) return void mark(x, fr, now, pos, stamp); const T0 = m.tLast, a = part(now, T0, T0 + 0.12) * (1 - part(now, gone - 0.1, gone + 0.15)); if (a > 0 && fr <= stop) { const k = (fr * N + N - 1) * 2; if (pos[k] !== 65535) { const X = pos[k] / 16 - 500, Y = pos[k + 1] / 16 - 500, q = 1 + 0.12 * Math.sin(now * 16); x.save(); x.globalAlpha = a; x.globalCompositeOperation = 'lighter'; x.drawImage(A.glow.c, X - 62 * q, Y - 62 * q, 124 * q, 124 * q); x.globalCompositeOperation = 'source-over'; x.beginPath(); x.arc(X, Y, 19 * q, 0, TAU); x.strokeStyle = 'rgba(58,18,8,0.7)'; x.lineWidth = 7.5; x.stroke(); x.strokeStyle = '#ffd23f'; x.lineWidth = 4; x.stroke(); stamp(x, A.bead, N - 1, X, Y); x.restore(); } } // the last one
  }

  const bars = (x, c, p, y, blade, len) => { x.lineCap = 'round'; for (const [q, col, dx, dy] of [[blade * 2 + 3, '#3d230b', 0, 0], [blade * 2 - 1, '#b9812f', 0, 0], [blade * 0.7, '#ffe2a0', -1.5, -3]]) { x.strokeStyle = col; x.lineWidth = q; for (let k = 0; k < 2; k++) { const an = c + (k * Math.PI) / 2, a = Math.cos(an) * len, b = Math.sin(an) * len; x.beginPath(); x.moveTo(p - a + dx, y - b + dy); x.lineTo(p + a + dx, y + b + dy); x.stroke(); } } };
  function wheels(x, u) {
    for (const side of [1, -1]) {
      const q = m.wheel(side, u), B = M.wheel.blade; x.fillStyle = lin(x, q.x - 5, 0, q.x + 5, 0, [0, '#4a2d0d'], [0.35, '#f1cd80'], [1, '#6d4817']); x.fillRect(q.x - 4.5, 366, 9, q.y - 366);
      if (q.r > 24) { x.lineCap = 'round'; x.strokeStyle = 'rgba(50,25,8,0.2)'; x.lineWidth = B * 2; for (let k = 0; k < 2; k++) { const an = q.th + (k * Math.PI) / 2, a = Math.cos(an) * q.r, b = Math.sin(an) * q.r; x.beginPath(); x.moveTo(q.x - a + 11, q.y - b + 17); x.lineTo(q.x + a + 11, q.y + b + 17); x.stroke(); } bars(x, q.th, q.x, q.y, B, q.r); }
      const g = x.createRadialGradient(q.x - 6, q.y - 7, 2, q.x, q.y, 20); g.addColorStop(0, '#fff3cd'); g.addColorStop(0.45, '#d9a549'); g.addColorStop(1, '#5b3a12'); x.fillStyle = '#331d08'; x.beginPath(); x.arc(q.x, q.y, 21, 0, TAU); x.fill(); x.fillStyle = g; x.beginPath(); x.arc(q.x, q.y, 18.5, 0, TAU); x.fill(); x.fillStyle = '#4a2c0c'; x.beginPath(); x.arc(q.x, q.y, 5, 0, TAU); x.fill();
    }
  }
  function rail(x, u) { // the pipes, their hoses and the rail everything hangs on
    const A = art(); for (const side of [1, -1]) {
      x.save(); if (side < 0) { x.translate(1080, 0); x.scale(-1, 1); } const an = m.pipe(side, u), c = Math.cos(an), s = Math.sin(an), bx = M.x - c * 36, by = M.y - s * 36;
      for (const [q, col, dash] of [[60, '#2c1a08', []], [53, '#9a6f2f', []], [53, 'rgba(255,226,160,0.5)', [4, 9]], [16, 'rgba(255,240,200,0.35)', []]]) { x.strokeStyle = col; x.lineWidth = q; x.lineCap = 'butt'; x.setLineDash(dash); x.beginPath(); x.moveTo(bx, by); x.bezierCurveTo(bx - c * 80, by - s * 80, 14, 250, 10, 90); x.lineTo(10, -400); x.stroke(); } x.setLineDash([]);
      x.translate(M.x, M.y); x.rotate(an); lay(x, A.pipe, -56, -60); x.rotate(-an); x.restore();
    }
    x.fillStyle = 'rgba(20,4,8,0.35)'; x.fillRect(-reach, 372, 1080 + 2 * reach, 7); x.fillStyle = lin(x, 0, 348, 0, 373, ...BRASS); x.fillRect(-reach, 348, 1080 + 2 * reach, 25);
    for (const side of [1, -1]) { const q = m.wheel(side, u); x.fillStyle = '#2f1b07'; x.fillRect(q.x - 31, 342, 62, 37); x.fillStyle = lin(x, 0, 344, 0, 377, ...BRASS); x.fillRect(q.x - 29, 344, 58, 33); x.fillStyle = '#4a2c0c'; for (const k of [-18, 18]) { x.beginPath(); x.arc(q.x + k, 360, 4, 0, TAU); x.fill(); } }
    for (const X of [44, 1030]) { x.fillStyle = 'rgba(226,240,248,0.3)'; x.fillRect(X, 373, 6, 205); x.fillStyle = 'rgba(255,255,255,0.75)'; x.fillRect(X + (X < 500 ? 4.5 : 0), 373, 1.5, 205); }
  }
  const lay = (x, p, X, Y) => x.drawImage(p.c, X, Y, p.w, p.h);
  function frame(x, now) {
    const A = art(), a = opens - 1e-6 < now ? doors(now, opens) * (1 - smooth(part(now, end - 0.42, end - 0.04))) : 0;
    for (const side of [1, -1]) { x.save(); if (side < 0) { x.translate(1080, 0); x.scale(-1, 1); } x.translate(BOX.L, BOX.F); x.rotate(a); x.beginPath(); x.rect(-EDGE - 2, -1, 490 + EDGE + 2.5, EDGE + 2); x.clip(); x.translate(-EDGE, EDGE); x.scale(1, -1); x.drawImage(A.beam.c, 0, 0); x.restore(); }
    lay(x, A.frame, -40, top); const go = lid(now); if (go < 790) for (const side of [1, -1]) { x.save(); if (side < 0) { x.translate(1080, 0); x.scale(-1, 1); } x.translate(-40 - go, top); x.beginPath(); x.rect(-2, -2, 582.5, EDGE + 4); x.clip(); x.drawImage(A.beam.c, 0, 0); x.restore(); }
  }
  return { art, balls, wheels, rail, frame, lay, finished, stamp, LY };
}

export function create({ preset, W, fps }) {
  const P = preset.sim || {}, K = W / 1080, U = P.music || {}, bar = (U.bar ?? 62) / fps, reveal = (U.reveal ?? 13) * bar, end = (U.bars ?? 16) * bar, w = work(P, preset.seed ?? 1, fps, { reveal, end }), { m, N, r, opens, stop } = w, M = m.M, beat = bar / 3;
  const trick = reveal + 2.05, wipes = [[trick + 0.1, trick + 0.6], [trick + 1, trick + 1.5]], shut = reveal - 0.42, gone = reveal - 0.55;
  const hood = (t) => (t < reveal + 1 ? -1100 * Math.pow(part(t, gone, reveal - 0.02), 2) : -1100 * Math.pow(1 - part(t, end - 1.25, end - 0.12), 2)), clock = (t) => (t > reveal + 1 ? t - end : t); // the machine leaves upwards and comes back wound up for the first frame
  const lid = (t) => (t < reveal + 1 ? 800 * (1 - Math.pow(part(t, shut, reveal), 1.6)) : 800 * Math.pow(part(t, opens - 0.38, opens + 0.12), 1.8));
  const lit = (t) => smooth(part(t, reveal, reveal + 0.55)) * (1 - smooth(part(t, end - 1.9, end - 0.7)));
  const camera = (t) => { const k = smooth(part(t, reveal, reveal + 1.05)) * (1 - smooth(part(t, end - 1.5, end - 0.06))), hold = part(t, reveal + 0.6, opens); return { s: Math.exp(Math.log(0.7 + 0.018 * hold) * k), y: lerp(1245.5, 858, k), k }; };

  // the score: the tune, the pour (one tick for the loudest hit in every 240th of a second), the last ball, the frame
  const score = [], put = (t, type, o = {}) => { if (t >= 0 && t < end) score.push({ t: Math.round(t * 1e5) / 1e5, type, ...o }); };
  for (const [type, text, v] of [['tune', U.tune, 1], ['chord', U.chords, 0.6], ['low', U.bass, 0.8]]) for (const n of line(text)) n.notes.forEach((q, i) => put(n.at * beat + i * (type === 'chord' ? 0.028 : 0), type, { f: hz(q), v: v * (n.at % 3 === 0 || type !== 'tune' ? 1 : 0.86), x: type === 'tune' ? 0.56 : 0.36 + 0.06 * i }));
  const ticks = (hits) => { for (const [t, v, x] of hits) put(t, 'tick', { v: +clamp(Math.pow(v / 1100, 0.7), 0.05, 1).toFixed(3), x: +(x / 1080).toFixed(3) }); }; ticks(w.hits.filter((q) => q[0] < stop / fps));
  { let k = 0, was = -1; for (const [t, v, x] of w.lastHits) if (t - was > 0.05 && k < (U.last || []).length) { was = t; put(t, 'last', { f: hz(U.last[k++]), v: +clamp(0.35 + v / 900).toFixed(3), x: +(x / 1080).toFixed(3) }); } }
  put(reveal, 'climax', { x: 0.5 }); put(reveal, 'shut', { x: 0.5 }); put(opens, 'open', { x: 0.5 }); score.sort((a, b) => a.t - b.t);
  const events = [], curves = { wipe: [], leave: [], drain: [] }; let t = 0, f = 0, n = 0, climax = null, drain = false;

  const { art, balls, wheels, rail, frame, lay } = painter({ w, P, fps, end, gone, wipes, lid });

  function shine(x, now) { // light on the glass; when the picture is complete one flash runs over it
    x.save(); x.beginPath(); x.rect(BOX.L, 583, BOX.R - BOX.L, BOX.F - 583); x.clip(); const band = (X, w1, a) => { x.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')'; x.beginPath(); x.moveTo(X, 560); x.lineTo(X + w1, 560); x.lineTo(X + w1 - 560, 1850); x.lineTo(X - 560, 1850); x.closePath(); x.fill(); }; band(610, 150, 0.045); band(800, 46, 0.04);
    const k = part(now, reveal + 0.12, reveal + 0.95); if (k > 0 && k < 1) { const X = lerp(-100, 1900, smooth(k)); band(X, 190, 0.2); band(X + 60, 70, 0.22); } x.restore();
    const g = part(now, reveal, reveal + 0.8); if (g > 0 && g < 1) for (const [X, Y, q, d0] of [[4, 616, 1, 0], [1076, 616, 0.8, 0.12], [8, 1874, 0.7, 0.2], [540, 604, 0.75, 0.05]]) { const e = Math.sin(Math.PI * clamp((g - d0) / 0.7)); if (e <= 0) continue; x.save(); x.translate(X, Y); x.rotate(0.3 * g); x.globalCompositeOperation = 'lighter'; x.fillStyle = 'rgba(255,248,215,0.95)'; const R1 = 74 * q * e, R0 = 6 * q * e; x.beginPath(); for (let i = 0; i < 8; i++) { const an = (i * Math.PI) / 4, R = i % 2 ? R0 : R1; x.lineTo(Math.cos(an) * R, Math.sin(an) * R); } x.closePath(); x.fill(); x.restore(); }
  }

  // ---------- the words ----------
  let meter = null; const wide = (s, size) => { meter = meter || canvas(4, 4).getContext('2d'); meter.font = '400 ' + size + 'px Lilita'; return meter.measureText(s).width + 0.02 * size * (s.length - 1); };
  const fit = (s, size, max) => { const q = wide(s, size); return q > max ? (size * max) / q : size; }, white = '#ffffff', gold = '#ffd23f';
  function words(now) {
    const L = [], hook = preset.hook || {}, say = (kind, text, y, size, color, a, k = 1) => { if (text && a > 0) L.push({ kind, text, x: 540, y, size, color, a, k }); };
    const back = hook.back ? part(now, end - hook.back, end - hook.back * 0.3) : 0, off = hook.until ?? gone, on = Math.max(now < reveal ? 1 - part(now, off, off + 0.2) : 0, back);
    if (on > 0) L.push({ kind: 'hook', count: back > 0 ? N : w.togo[Math.min(w.togo.length - 1, Math.round(now * fps))], y: 226, size: 98, a: on, x: 540, k: 1 });
    const T = P.title || [], a = part(now, reveal + 0.1, reveal + 0.24) * (1 - part(now, trick - 0.16, trick)), k = ease.back((now - reveal - 0.1) / 0.4); if (a > 0) { say('title', T[0], 262, fit(T[0] || '', 128, 900), white, a, k); say('title', T[1], 344, fit(T[1] || '', 66, 900), gold, a, k); }
    const q = P.trick || [], out = 1 - part(now, opens - 0.12, opens + 0.06), pop = (t0) => part(now, t0, t0 + 0.13) * out; say('trick', q[0], 292, fit(q[0] || '', 92, 900), white, pop(trick)); say('trick', q[1], 1412, fit(q[1] || '', 56, 770), white, pop(wipes[0][0])); say('trick', q[2], 1492, fit(q[2] || '', 56, 770), gold, pop(wipes[1][0]));
    return L;
  }
  const digits = (o) => { const s = o.count.toLocaleString('en-US'), cell = Math.max(...'0123456789'.split('').map((c) => wide(c, o.size))), ws = [...s].map((c) => (c === ',' ? wide(',', o.size) : cell)), label = o.count === 1 ? 'BALL TO GO' : 'BALLS TO GO', num = ws.reduce((a, b) => a + b, 0), lw = wide(label, o.size), gap = o.size * 0.24; return { s, ws, label, num, lw, gap, w: num + gap + lw }; };
  const box = (o) => { const wd = o.count != null ? digits(o).w : wide(o.text, o.size); return { kind: o.kind, text: o.count != null ? o.count.toLocaleString('en-US') + ' ' + digits(o).label : o.text, x: (o.x - wd / 2) * K, y: (o.y - o.size * 0.8) * K, w: wd * K, h: o.size * 1.02 * K }; };
  function write(x, o) {
    x.save(); x.globalAlpha = o.a; x.translate(o.x, o.y - o.size * 0.35); x.scale(o.k, o.k); x.translate(-o.x, -(o.y - o.size * 0.35)); const style = (color) => ({ size: o.size, color, depth: 0.05, depthColor: rgba(shade(color, -0.62)), outline: 0.1, outlineColor: '#1c0508', spacing: 0.02 });
    if (o.count == null) extruded(x, o.text, o.x, o.y, style(o.color)); else { const q = digits(o); let X = o.x - q.w / 2; [...q.s].forEach((c, i) => { extruded(x, c, X + q.ws[i] / 2, o.y, style(gold)); X += q.ws[i]; }); extruded(x, q.label, X + q.gap + q.lw / 2, o.y, style(white)); }
    x.restore();
  }

  return {
    get t() { return t; }, get count() { return w.togo[Math.min(w.togo.length - 1, f)]; }, get countAt() { return -9; }, get climax() { return climax; }, get winner() { return ''; }, get note() { return ''; }, events, curves,
    step() {
      f++; t = Math.round((f / fps) * 1e6) / 1e6; if (t > reveal + 0.2 && !drain) { drain = true; ticks(w.second().hits); score.sort((a, b) => a.t - b.t); }
      while (n < score.length && score[n].t < t) { const { t: u, type, ...o } = score[n++]; events.push({ t: u, type, ...o }); if (type === 'climax') climax = reveal; }
      const hump = (a, b) => Math.sin(Math.PI * part(t, a, b)); curves.wipe.push(+Math.max(hump(...wipes[0]), hump(...wipes[1])).toFixed(4)); curves.leave.push(+Math.max(hump(gone, reveal + 0.1), 0.8 * hump(reveal, reveal + 1), 0.7 * hump(end - 1.3, end)).toFixed(4)); curves.drain.push(+hump(opens, end - 0.1).toFixed(4));
    },
    checksum() { let a = 0, b = 0; for (let i = 0; i < N; i++) { a = (a * 31 + w.X[i]) % 1e9; b = (b * 31 + w.Y[i]) % 1e9; } return [f, a.toFixed(6), b.toFixed(6), w.stop].join('|'); },
    proof() {
      const q = w.second(), num = N.toLocaleString('en-US'), rows = [];
      rows.push({ name: 'same fall twice', ok: q.same === N, detail: q.same === N ? 'all ' + num + ' balls end exactly where they ended the first time' : (N - q.same).toLocaleString('en-US') + ' of ' + num + ' balls end somewhere else in the second run (up to ' + q.far.toFixed(2) + ' px away)' });
      rows.push({ name: 'the last ball', ok: w.rest != null && w.togo[stop] === 0, detail: w.rest == null ? 'it is still moving when the frame closes: another seed' : 'number ' + num + ' lies still at ' + w.rest.toFixed(2) + ' s, the picture is complete at ' + reveal.toFixed(2) + ' s' + (w.togo[stop] ? ', but ' + w.togo[stop] + ' balls never came to rest' : '') });
      const hi = LID[0] + 3, lo = LID[1] - 3; rows.push({ name: 'a full picture', ok: w.high >= hi && w.low <= lo, detail: 'the pile ends between y ' + w.high.toFixed(0) + ' and ' + w.low.toFixed(0) + ', the top of the frame covers ' + hi + ' to ' + lo + (w.high >= hi && w.low <= lo ? '' : ': another seed, or about ' + Math.abs(Math.round((((w.high + w.low) / 2 - 616) * (BOX.R - BOX.L) * 0.83) / (Math.PI * r * r))) + ' balls ' + ((w.high + w.low) / 2 > 616 ? 'more' : 'fewer')) });
      rows.push({ name: 'empty for the loop', ok: q.left === 0, detail: q.left ? q.left + ' balls are still in the box on the last frame' : 'the box is empty again on the last frame' });
      return rows;
    },
    info() { const x = w.X[N - 1], y = w.Y[N - 1], ok = w.rest != null && w.high >= LID[0] + 3 && w.low <= LID[1] - 3 && w.togo[stop] === 0, jumps = w.lastHits.filter((q, i, l) => !i || q[0] - l[i - 1][0] > 0.05).length; return { score: (ok ? 100 : 0) - (w.low - w.high) * 0.25 - Math.abs(x - 540) * 0.06 - (w.rest == null ? 60 : Math.abs(w.rest - 25.95) * 20) + Math.min(jumps, 4) * 3, line: N + ' balls of ' + w.d.toFixed(2) + ' px, ' + w.across + ' across | top ' + w.high.toFixed(0) + ' to ' + w.low.toFixed(0) + ' | last one at x ' + x.toFixed(0) + ' y ' + y.toFixed(0) + ', still at ' + (w.rest == null ? 'never' : w.rest.toFixed(2) + ' s') + ', ' + jumps + ' hits' }; },
    boxes(now) { return words(now).filter((o) => o.a > 0.5).map(box); },
    draw(ctx, { t: now, frame: fr }) {
      const A = art(), C = camera(now), on = lit(now), hy = hood(now), u = clock(now); ctx.save(); ctx.scale(K, K); const world = () => { ctx.translate(540, C.y); ctx.scale(C.s, C.s); ctx.translate(-540, -1245.5); };
      ctx.save(); world(); lay(ctx, A.wall, WALL.x, WALL.y); ctx.restore();
      if (on > 0) { const g = ctx.createRadialGradient(540, 858, 420, 540, 858, 1180); g.addColorStop(0, rgba([14, 2, 6], 0.18 * on)); g.addColorStop(1, rgba([14, 2, 6], 0.72 * on)); ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, 1920); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.34 * on; ctx.drawImage(A.cone, 0, 0, 1080, 1920); ctx.restore(); }
      ctx.save(); world(); ctx.globalAlpha = 0.8; ctx.drawImage(A.drop, -40 - 80, 571 - 84, 1360, 1560); ctx.globalAlpha = 1; lay(ctx, A.linen, BOX.L, 583);
      if (hy > -1050) { ctx.save(); ctx.translate(0, hy); wheels(ctx, u); ctx.restore(); }
      if (fr > 0) balls(ctx, fr, now);
      shine(ctx, now); if (hy > -1050) { ctx.save(); ctx.translate(0, hy); rail(ctx, u); ctx.restore(); }
      frame(ctx, now); ctx.restore();
      for (const o of words(now)) write(ctx, o); ctx.restore();
    },
  };
}
