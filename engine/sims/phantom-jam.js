// phantom-jam: cars on a round road. No accident, no red light, and still they end up standing: one car brakes for a second,
// the next ones brake a little harder, and the dip grows into a jam that rolls backwards around the ring. Then one car stops
// racing to the next bumper: it holds the average speed, a gap opens in front of it, and the jam runs dry.
// The same thing was done with real cars: Sugiyama et al. 2008 (the jam) and Stern et al. 2018 (one steady car calms it).
//
// The model is the intelligent driver model (IDM), a standard one: every car only looks at the car in front. It speeds up
// towards `v0`, wants `s0` metres plus `T` seconds of distance, and brakes when it closes in. Nothing else is in there, no
// noise and no script: `tap` is the only push. The gold car follows the rule from the 2018 paper instead (FollowerStopper):
// drive at a set speed, slow down only when the car in front gets too close. Its set speed is the average of all cars over
// the last `avg` seconds, about one lap in the jam (in one of their runs a trained driver did just that: he held the average
// speed of the lap before); when nobody has stood for `hold` s it goes up to the even speed over `ramp` s.
//
// All of it is worked out before the first frame, in the model's own time. The video plays that `speed` times as fast; the
// number is bent a little so that at the last frame every car has done whole laps: the end is the start.
import { RNG } from '../core/rng.js';
import { rgba, shade, mix, clamp, lerp, ease, gradient, canvas, extruded, fitFont, roundRect } from '../core/gfx.js';

const KMH = 3.6, STAND = 1; // km/h: slower than this is standing

export function drive(P, seed = 1) {
  const N = P.cars ?? 22, L = P.ring ?? 230, LEN = P.carLength ?? 4.5, D = P.driver || {}, v0 = (D.v0 ?? 40) / KMH, HW = D.T ?? 0.8, a = D.a ?? 1.3, b = D.b ?? 4, s0 = D.s0 ?? 1.5, q = 2 * Math.sqrt(a * b);
  const TAP = { at: 10, car: 0, for: 1, brake: 4, ...P.tap }, G = P.gold === false ? null : { at: 138, avg: 60, hold: 8, ramp: 40, gaps: [4.5, 5.25, 6], soft: [1.5, 1, 0.5], ...P.gold };
  const dt = 0.02, steps = Math.round((P.length ?? 300) / dt), gap0 = L / N - LEN;
  const idm = (s, v, vl) => Math.max(-9, a * (1 - Math.pow(v / v0, 4) - Math.pow((s0 + Math.max(0, v * HW + (v * (v - vl)) / q)) / Math.max(s, 0.1), 2)));
  let lo = 0, hi = v0; for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if ((s0 + m * HW) / Math.sqrt(1 - Math.pow(m / v0, 4)) < gap0) lo = m; else hi = m; } const ve = lo; // the speed at which even gaps stay even
  const x = new Float64Array(N), v = new Float64Array(N), ac = new Float64Array(N), X = new Float64Array((steps + 1) * N), V = new Float32Array((steps + 1) * N), A = new Float32Array((steps + 1) * N), mean = new Float64Array(steps + 1), stand = new Uint8Array(steps + 1), spread = new Float32Array(steps + 1);
  const rng = RNG(seed), J = P.jitter ? [].concat(P.jitter) : null; // [metres, km/h]: a random start, to try many
  for (let i = 0; i < N; i++) { x[i] = -(i * L) / N + (J ? rng.range(-J[0], J[0]) : 0); v[i] = ve + (J && J[1] ? rng.range(-J[1], J[1]) / KMH : 0); }
  const tapCar = J ? rng.int(0, N - 1) : TAP.car; let gold = -1, goldAt = null, set = 0, clear = null, rampAt = null, minGap = 1e9;
  for (let k = 0; k <= steps; k++) {
    const t = k * dt; let n = 0, sum = 0, mn = 1e9, mx = 0;
    if (G && gold < 0 && t >= G.at) { // the gold car: one that has just left the jam and is getting faster
      const w = Math.min(k, Math.round(G.avg / dt)); let m = 0; for (let j = k - w; j < k; j++) m += mean[j] / w;
      for (let i = 0; i < N; i++) if (ac[i] > 0.2 && v[i] >= m * 0.8 && v[i] <= m * 1.05 && v[(i + 1) % N] < v[i]) { gold = i; goldAt = t; set = m; break; }
    }
    for (let i = 0; i < N; i++) {
      const l = (i + N - 1) % N, s = x[l] - x[i] - LEN + (i ? 0 : L); if (s < minGap) minGap = s; let acc = idm(s, v[i], v[l]);
      if (i === gold) {
        const h = rampAt == null ? 0 : clamp((t - rampAt) / G.ramp), U = lerp(set, ve, h * h * (3 - 2 * h)), dv = Math.min(v[l] - v[i], 0), g = G.gaps.map((d, j) => d + (dv * dv) / (2 * G.soft[j])), u = Math.min(Math.max(v[l], 0), U);
        const want = s <= g[0] ? 0 : s <= g[1] ? (u * (s - g[0])) / (g[1] - g[0]) : s <= g[2] ? u + ((U - u) * (s - g[1])) / (g[2] - g[1]) : U; acc = clamp((want - v[i]) / 0.6, -4, 1.5);
      }
      if (i === tapCar && t >= TAP.at && t < TAP.at + TAP.for) acc = Math.min(acc, -TAP.brake);
      ac[i] = acc; if (v[i] * KMH < STAND) n++; sum += v[i]; if (v[i] < mn) mn = v[i]; if (v[i] > mx) mx = v[i];
      X[k * N + i] = x[i]; V[k * N + i] = v[i]; A[k * N + i] = acc;
    }
    mean[k] = sum / N; stand[k] = n; spread[k] = (mx - mn) * KMH;
    if (gold >= 0) { if (n) clear = rampAt = null; else if (clear == null) clear = t; if (clear != null && rampAt == null && t >= clear + G.hold) rampAt = t; }
    for (let i = 0; i < N; i++) { const nv = Math.max(0, v[i] + ac[i] * dt); x[i] += ((v[i] + nv) / 2) * dt; v[i] = nv; }
  }
  const at = (f, from = 0) => { for (let k = Math.round(from / dt); k <= steps; k++) if (f(k)) return k * dt; return null; }, gk = goldAt == null ? steps : Math.round(goldAt / dt), first = at((k) => stand[k] > 0);
  let most = 0; for (let k = 0; k < gk; k++) most = Math.max(most, stand[k]); let ek = steps; while (ek > 0 && spread[ek] < 0.5) ek--; const even = clear != null && ek < steps ? ek * dt : null; // from here on everybody drives within half a km/h of each other
  let jm = 0, jn = 0; for (let k = Math.max(0, gk - Math.round(60 / dt)); k < gk; k++) { jm += mean[k]; jn++; }
  return { N, L, LEN, dt, steps, ve, X, V, A, mean, stand, spread, tap: TAP, tapCar, gold, goldAt, set, clear, rampAt, rampFor: G ? G.ramp : 0, even, first, most, full: most ? at((k) => stand[k] >= most) : null, jam: jn ? jm / jn : 0, minGap, stays: stand[steps] };
}

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {}, K = Math.min(W, H) / 1080, TAU = Math.PI * 2, RAW = P.words || {};
  const run = drive(P, preset.seed ?? 1), { N, L, dt } = run, tail = preset.tail ?? 9, meanX = (k) => { let s = 0; for (let i = 0; i < N; i++) s += run.X[k * N + i] / N; return s; };

  // ---------- the clock: whole laps between the first frame and the last ----------
  let S = P.speed ?? 8, laps = null, over = null; // over = model time of the last frame
  if (run.even != null) {
    const x0 = meanX(0); let best = null;
    for (let k = Math.round(run.even / dt), lap = Math.ceil((meanX(k) - x0) / L); k < run.steps; k++) { const d = meanX(k) - x0; if (d < lap * L) continue; const e = meanX(k - 1) - x0, tk = (k - 1 + (lap * L - e) / (d - e)) * dt, F = Math.round((tail * fps) / (1 - run.clear / tk)), s = (tk * fps) / F; if (!best || Math.abs(s - S) < Math.abs(best.s - S)) best = { s, lap, tk }; lap++; }
    if (best) { S = best.s; laps = best.lap; over = best.tk; }
  }
  const vt = (m) => (m == null ? null : m / S), tTap = vt(run.tap.at), tFirst = vt(run.first), tFull = vt(run.full), tGold = vt(run.goldAt), climax = vt(run.clear), tRamp = vt(run.rampAt), tEven = vt(run.even), end = climax == null ? null : climax + tail;

  // ---------- every moment of the run, between two model steps ----------
  const px = new Float64Array(N), pv = new Float64Array(N), pa = new Float64Array(N);
  function look(t) { const m = Math.min(run.steps - 1, Math.max(0, (t * S) / dt)), k = Math.floor(m), u = m - k; for (let i = 0; i < N; i++) { const o = k * N + i; px[i] = lerp(run.X[o], run.X[o + N], u); pv[i] = lerp(run.V[o], run.V[o + N], u) * KMH; pa[i] = run.A[o]; } return k; }
  const kOf = (t) => clamp(Math.round((t * S) / dt), 0, run.steps), average = (t) => run.mean[kOf(t)] * KMH;

  // in a rolling jam one car leaves as the next one comes, so the bare count flips 7, 8, 7, 8: what is shown is the middle value of half a second
  const standing = (t) => { if (climax != null && t >= climax - 1e-6) return run.stand[kOf(t)]; const a = []; for (let j = -7; j <= 7; j++) a.push(run.stand[kOf(t + j / 30)]); const n = a.sort((p, q) => p - q)[7]; return climax != null && t > tFull ? Math.max(1, n) : n; };

  // ---------- the ring ----------
  const cx = W / 2, cy = H * (P.y ?? 0.486), RAD = (P.radius ?? 462) * K, ROAD = (P.road ?? 86) * K, PX = (TAU * RAD) / L, rad = (d) => (d * Math.PI) / 180;
  const turn = rad(P.tapFrom ?? -58) - (run.X[Math.round(run.tap.at / dt) * N + run.tapCar] / L) * TAU, th = (x) => turn + (x / L) * TAU, LINE = rad(P.line ?? -90);
  const pt = (r, q) => [cx + r * Math.cos(q), cy + r * Math.sin(q)];

  // ---------- what can be heard: a car over the line = the next note, a car that stops = a click ----------
  const events = [], curves = { speed: [], jam: [] }, put = (type, t, o = {}) => { if (t != null && t >= 0) events.push({ t: +t.toFixed(4), type, ...o }); }, pass = [];
  const lineX = ((LINE - turn) / TAU) * L;
  for (let i = 0; i < N; i++) {
    let was = true;
    for (let k = 1, z = Math.floor((run.X[i] - lineX) / L); k <= run.steps; k++) {
      const x1 = run.X[k * N + i], z1 = Math.floor((x1 - lineX) / L); if (z1 > z) { z = z1; const x0 = run.X[(k - 1) * N + i], t = (k - 1 + (z1 * L + lineX - x0) / (x1 - x0)) * dt; pass.push({ t: t / S, i }); put('pass', t / S, { x: +(0.5 + 0.44 * Math.cos(LINE)).toFixed(3), who: i }); }
      const v = run.V[k * N + i] * KMH; if (was && v < STAND && k > 1) { was = false; const q = th(x1); put('stop', (k * dt) / S, { x: +(0.5 + 0.42 * Math.cos(q)).toFixed(3), who: i }); } else if (!was && v > 10) was = true;
    }
  }
  pass.sort((p, q) => p.t - q.t);
  put('tap', tTap, { x: 0.7 }); put('gold', tGold, { x: 0.5 }); if (climax != null) put('climax', climax, { x: 0.5 });
  events.sort((p, q) => p.t - q.t);

  // where the jam is: the middle of the cars that crawl, followed from frame to frame
  const jamQ = []; { let last = null; const hold = Math.ceil((end ?? 40) * fps) + 2; for (let f = 0; f < hold; f++) { const t = f / fps; look(t); let sx = 0, sy = 0; for (let i = 0; i < N; i++) if (pv[i] < 5) { const q = th(px[i]), w = 5 - pv[i]; sx += w * Math.cos(q); sy += w * Math.sin(q); } if (sx || sy) { let q = Math.atan2(sy, sx); if (last != null) q += Math.round((last - q) / TAU) * TAU; last = q; } jamQ.push(last); } }
  const jamAt = (t) => { const f = Math.round(t * fps); let s = 0, n = 0; for (let j = f - 5; j <= f + 5; j++) if (jamQ[j] != null) { s += jamQ[j]; n++; } return n ? s / n : null; };
  const changed = []; { let c = -1, at = -9; const hold = Math.ceil((end ?? 40) * fps) + 2; for (let f = 0; f < hold; f++) { const n = standing(f / fps); if (n !== c) { c = n; at = f / fps; } changed.push(at); } }

  // ---------- colours ----------
  const TOP = P.top ?? 35, marks = P.marks || [0, 6, 12, run.ve * KMH, 33], grad = gradient(pal.speed || ['#ff1f38', '#ff7a1f', '#ffd52e', '#25dd7c', '#2db4ff']), asphalt = pal.asphalt || '#1a1926', disc = pal.disc || '#0a0c17';
  const raw = (v) => { let i = 0; while (i < marks.length - 2 && v > marks[i + 1]) i++; return grad((i + clamp((v - marks[i]) / (marks[i + 1] - marks[i]))) / (marks.length - 1)); };
  const LUT = Array.from({ length: 201 }, (_, i) => raw((i / 200) * TOP)), C1 = LUT.map((c) => rgba(c)), C2 = LUT.map((c) => rgba(mix(asphalt, c, P.tint ?? 0.36))), C3 = LUT.map((c) => rgba(mix(disc, c, 0.3))), ix = (v) => clamp(Math.round((v / TOP) * 200), 0, 200);
  const GOLD = pal.gold || '#ffcb2b', RED = pal.jam || '#ff3b4e', GREEN = pal.free || '#3be98c';
  const paints = pal.cars || ['#ff5d8f', '#7a5cff', '#29c5ff', '#ff7a45', '#36d6a0', '#e85dff', '#4d7dff', '#ff4d5e', '#22d3d3', '#b06bff', '#ff8fb3', '#5ad15a', '#3fa2ff', '#ff6bd0', '#8f7bff', '#ff9166', '#2fe0b8', '#d24dff', '#5f9bff', '#ff5470', '#4fd98a', '#a88bff'], paint = (i) => paints[i % paints.length];

  // ---------- one little car, seen from above, driving to the right ----------
  const CL = (P.carPx ?? 64) * K, CB = (P.carWide ?? 37) * K, SS = 2, BW = 118 * K, BH = 84 * K;
  function sprite(c, gold) {
    const cv = canvas(BW * SS, BH * SS), g = cv.getContext('2d'); g.scale(SS, SS); g.translate(BW / 2, BH / 2); const l = CL / 2, w = CB / 2, k = K;
    g.save(); g.shadowColor = 'rgba(0,0,0,0.75)'; g.shadowBlur = 9 * k * SS; g.shadowOffsetY = 4 * k * SS; roundRect(g, -l, -w, 2 * l, 2 * w, 13 * k); g.fillStyle = '#05040a'; g.fill(); g.restore();
    g.fillStyle = '#0a0910'; for (const sx of [-1, 1]) for (const sy of [-1, 1]) { roundRect(g, sx * l * 0.56 - 8 * k, sy * (w + 0.5 * k) - 4 * k, 16 * k, 8 * k, 3 * k); g.fill(); }
    const bd = g.createLinearGradient(0, -w, 0, w); bd.addColorStop(0, rgba(shade(c, 0.32))); bd.addColorStop(0.45, rgba(c)); bd.addColorStop(1, rgba(shade(c, -0.3)));
    roundRect(g, -l, -w, 2 * l, 2 * w, 13 * k); g.fillStyle = bd; g.fill(); g.lineWidth = 2.6 * k; g.strokeStyle = 'rgba(5,4,10,0.9)'; g.stroke();
    g.fillStyle = '#101a2c'; g.beginPath(); g.moveTo(7 * k, -w * 0.62); g.quadraticCurveTo(18 * k, -w * 0.7, 18 * k, -w * 0.5); g.quadraticCurveTo(21 * k, 0, 18 * k, w * 0.5); g.quadraticCurveTo(18 * k, w * 0.7, 7 * k, w * 0.62); g.closePath(); g.fill(); // windscreen
    g.fillStyle = 'rgba(160,215,255,0.5)'; g.beginPath(); g.moveTo(10 * k, -w * 0.52); g.lineTo(16.5 * k, -w * 0.5); g.lineTo(18 * k, -w * 0.05); g.lineTo(11 * k, -w * 0.12); g.closePath(); g.fill();
    roundRect(g, -l + 7 * k, -w * 0.6, 6 * k, w * 1.2, 2.5 * k); g.fillStyle = '#101a2c'; g.fill(); // rear window
    roundRect(g, -l + 15 * k, -w * 0.7, 21 * k, w * 1.4, 6 * k); g.fillStyle = rgba(shade(c, gold ? 0.5 : 0.38)); g.fill(); // roof
    g.fillStyle = '#fff7d2'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(l - 3.4 * k, s * w * 0.58, 3 * k, 4.6 * k, 0, 0, TAU); g.fill(); }
    g.fillStyle = '#7d0f1e'; for (const s of [-1, 1]) { roundRect(g, -l - 0.6 * k, s * w * 0.56 - 5 * k, 4.6 * k, 10 * k, 2 * k); g.fill(); }
    return cv;
  }
  const beam = (() => { const bw = 130 * K, bh = 96 * K, cv = canvas(bw, bh), g = cv.getContext('2d'); g.filter = `blur(${(5 * K).toFixed(1)}px)`; const lg = g.createLinearGradient(6 * K, 0, bw - 12 * K, 0); lg.addColorStop(0, 'rgba(255,240,190,0.42)'); lg.addColorStop(1, 'rgba(255,240,190,0)'); g.fillStyle = lg; g.beginPath(); g.moveTo(6 * K, bh / 2 - 12 * K); g.lineTo(bw - 10 * K, 12 * K); g.lineTo(bw - 10 * K, bh - 12 * K); g.lineTo(6 * K, bh / 2 + 12 * K); g.closePath(); g.fill(); return cv; })();
  const glow = (c, r) => { const cv = canvas(2 * r, 2 * r), g = cv.getContext('2d'), rg = g.createRadialGradient(r, r, 0, r, r, r); rg.addColorStop(0, rgba(c, 1)); rg.addColorStop(0.25, rgba(c, 0.55)); rg.addColorStop(1, rgba(c, 0)); g.fillStyle = rg; g.fillRect(0, 0, 2 * r, 2 * r); return cv; };
  const cars = paints.slice(0, N).map((c) => sprite(c)), goldCar = sprite(GOLD, true), redGlow = glow('#ff1a2e', 34 * K), goldGlow = glow(GOLD, 74 * K);
  while (cars.length < N) cars.push(cars[cars.length % paints.length]);
  const goldA = (t) => (tGold == null || t < tGold ? 0 : clamp((t - tGold) / 0.35) * (end == null ? 1 : 1 - clamp((t - (end - 2.1)) / 1.1))); // the gold car is an ordinary one again before the loop

  // ---------- the words ----------
  const g0 = canvas(4, 4).getContext('2d'), hk = preset.hook || {}, hookY = H * (hk.y ?? 0.085), hgap = H * (hk.gap ?? 0.008), kmh = (v) => String(Math.round(v * KMH)), fillIn = (s) => String(s).replace('{n}', run.most).replace('{slow}', kmh(run.jam)).replace('{even}', kmh(run.ve)).replace('{speed}', S.toFixed(0));
  const tFaster = P.fasterAfter ?? 4.2, say = (from, to, w) => (w && from != null && to != null && to > from ? { from, to, ...w, laid: null } : null);
  const story = [say(hk.until != null ? hk.until + 0.25 : tFirst, tFull, RAW.grow), say(tFull, RAW.real && tGold != null ? lerp(tFull, tGold, P.realAt ?? 0.5) : tGold, RAW.back), say(tGold == null ? null : lerp(tFull, tGold, P.realAt ?? 0.5), tGold, RAW.real), say(tGold, climax, RAW.gold), say(climax, climax == null ? null : climax + tFaster, RAW.gone), say(climax == null ? null : climax + tFaster, end == null ? null : end - (hk.back ?? 0), RAW.faster)].filter(Boolean);
  function laid(w) { if (w.laid) return w.laid; let y = hookY; return (w.laid = w.lines.map((s, i) => { const text = fillIn(s), f = fitFont(g0, text, 'Lilita', 400, (w.sizes?.[i] ?? [62, 98][i]) * K, W * 0.86, 0.02), up = f.size * 0.8, dn = f.size * 0.22; y += up; const o = { text, size: f.size, y, color: w.colors?.[i] ?? ['#ffffff', '#ffd23f'][i], box: { x: W / 2 - f.w / 2, y: y - up, w: f.w, h: up + dn + f.size * 0.08 } }; y += dn + hgap; return o; })); }
  const storyA = (w, t) => clamp((t - w.from) / 0.14) * clamp((w.to - t) / 0.14);
  // the middle of the ring: the speed, then who braked, then how many stand, then the speed again
  const sayTap = P.tapSay ?? 2.9, sayZero = P.zeroSay ?? 3.4, tCount = tTap + sayTap, tSpeed = climax == null ? 1e9 : climax + sayZero;
  const midAt = (t) => (t < tTap ? ['speed', 0, tTap] : t < tCount ? ['tap', tTap, tCount] : t < tSpeed ? ['count', tCount, tSpeed] : ['speed', tSpeed, 1e9]);
  const midA = (t, [, from, to]) => (from ? clamp((t - from) / 0.14) : 1) * clamp((to - t) / 0.14);
  const NUM = (P.numSize ?? 176) * K, LAB = (P.labSize ?? 38) * K, CALL = (P.callSize ?? 56) * K, TAPSAY = RAW.tap || ['1 CAR', 'BRAKES FOR', '1 SECOND'], note = RAW.under === undefined ? 'SIMULATION, {speed} TIMES AS FAST' : RAW.under, NOTE = (P.noteSize ?? 34) * K;
  const lw = (s, size) => { g0.font = `400 ${size}px Lilita`; return g0.measureText(s).width; };
  const midWords = (t) => { const m = midAt(t); return m[0] === 'tap' ? { m } : m[0] === 'count' ? { m, num: String(standing(t)), lab: standing(t) === 1 ? 'CAR STANDING' : 'CARS STANDING' } : { m, num: String(Math.round(average(t))), lab: RAW.speed || 'KM/H ON AVERAGE' }; };

  // ---------- drawing ----------
  const r0 = (P.zeroR ?? 176) * K, r1 = (P.topR ?? 356) * K, rOf = (v) => r0 + (r1 - r0) * clamp(v / TOP, 0, 1.08), arc = (ctx, r, q0, q1, w, c) => { ctx.beginPath(); ctx.arc(cx, cy, r, q0, q1); ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); };
  function pieces(fn) { for (let i = 0; i < N; i++) { const l = (i + N - 1) % N, q0 = th(px[i]), span = ((px[l] - px[i] + (i ? 0 : L)) / L) * TAU, n = Math.max(2, Math.ceil(span / 0.03)); for (let k = 0; k < n; k++) fn(q0 + (span * k) / n, q0 + (span * (k + 1)) / n, i, l, k / n, (k + 1) / n); } }
  function road(ctx) {
    arc(ctx, RAD, 0, TAU, ROAD + 22 * K, pal.kerb || '#06050c'); const e = 0.004, w = 7 * K, ri = RAD - ROAD / 2 + w / 2, ro = RAD + ROAD / 2 - w / 2;
    pieces((q0, q1, i, l, a, b) => arc(ctx, RAD, q0 - e, q1 + e, ROAD, C2[ix(lerp(pv[i], pv[l], (a + b) / 2))]));
    pieces((q0, q1, i, l, a, b) => { const c = C1[ix(lerp(pv[i], pv[l], (a + b) / 2))]; arc(ctx, ri, q0 - e, q1 + e, w, c); arc(ctx, ro, q0 - e, q1 + e, w, c); }); // the edges after the road, or every piece cuts a hairline into the one before
  }
  function graph(ctx) {
    ctx.beginPath(); ctx.arc(cx, cy, r1 + 16 * K, 0, TAU); ctx.fillStyle = rgba(disc, 0.82); ctx.fill();
    const sm = (u) => u * u * (3 - 2 * u), R = (i, l, u) => rOf(lerp(pv[i], pv[l], sm(u)));
    pieces((q0, q1, i, l, a, b) => { const j = ix(lerp(pv[i], pv[l], sm((a + b) / 2))), A = pt(R(i, l, a), q0 - 0.002), B = pt(R(i, l, b), q1 + 0.002), C = pt(r0, q1 + 0.002), D = pt(r0, q0 - 0.002); ctx.beginPath(); ctx.moveTo(...A); ctx.lineTo(...B); ctx.lineTo(...C); ctx.lineTo(...D); ctx.closePath(); ctx.fillStyle = C3[j]; ctx.fill(); });
    for (const v of [10, 20, 30]) arc(ctx, rOf(v), 0, TAU, 1.6 * K, 'rgba(255,255,255,0.1)');
    ctx.lineCap = 'round'; pieces((q0, q1, i, l, a, b) => { const j = ix(lerp(pv[i], pv[l], sm((a + b) / 2))); ctx.beginPath(); ctx.moveTo(...pt(R(i, l, a), q0)); ctx.lineTo(...pt(R(i, l, b), q1)); ctx.lineWidth = 8 * K; ctx.strokeStyle = C1[j]; ctx.stroke(); }); ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.arc(cx, cy, r0 - 6 * K, 0, TAU); ctx.fillStyle = rgba(disc); ctx.fill(); arc(ctx, r0 - 6 * K, 0, TAU, 3 * K, 'rgba(255,255,255,0.2)');
  }
  function dots(ctx, t) { const ga = goldA(t); for (let i = 0; i < N; i++) { const [x, y] = pt(rOf(pv[i]), th(px[i])), g = i === run.gold ? ga : 0; ctx.beginPath(); ctx.arc(x, y, (9 + 4 * g) * K, 0, TAU); ctx.fillStyle = rgba(g ? mix(paint(i), GOLD, g) : paint(i)); ctx.fill(); ctx.lineWidth = 2.6 * K; ctx.strokeStyle = '#ffffff'; ctx.stroke(); } }
  function hand(ctx, i, c, a) { if (a <= 0) return; const q = th(px[i]), [x0, y0] = pt(r0 - 4 * K, q), [x1, y1] = pt(RAD - ROAD / 2 - 8 * K, q); ctx.save(); ctx.globalAlpha = a; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineWidth = 11 * K; ctx.strokeStyle = 'rgba(5,4,10,0.7)'; ctx.stroke(); ctx.lineWidth = 6 * K; ctx.strokeStyle = c; ctx.stroke(); ctx.restore(); }
  function halo(ctx, i, c, a, age) { if (a <= 0) return; const [x, y] = pt(RAD, th(px[i])), p = 1 + 0.9 * Math.exp(-age * 5) + 0.05 * Math.sin(age * 11); ctx.save(); ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(x, y, 47 * K * p, 0, TAU); ctx.lineWidth = 7 * K; ctx.strokeStyle = c; ctx.stroke(); ctx.restore(); }
  function gapBand(ctx, t) { // the gap in front of the gold car
    const a = tGold == null ? 0 : goldA(t) * (tEven == null ? 1 : 1 - clamp((t - lerp(tRamp ?? t, tEven, 0.55)) / 0.8)); if (a <= 0) return; const i = run.gold, l = (i + N - 1) % N, half = (CL / 2 + 7 * K) / RAD, q0 = th(px[i]) + half, q1 = th(px[l] + (i ? 0 : L)) - half; if (q1 - q0 < 0.05) return;
    ctx.save(); ctx.globalAlpha = a; arc(ctx, RAD, q0, q1, ROAD - 16 * K, rgba(GOLD, 0.2)); ctx.setLineDash([20 * K, 13 * K]); arc(ctx, RAD, q0 + 0.01, q1, 6 * K, rgba(GOLD, 0.95)); ctx.setLineDash([]); ctx.restore();
  }
  function arrow(ctx, t) { // the way the jam has gone since it is complete
    if (tFull == null || tGold == null || t < tFull) return; const a = clamp((t - tFull) / 0.3) * (1 - clamp((t - tGold) / 0.3)); if (a <= 0) return; const q1 = jamAt(t), qa = jamAt(tFull); if (q1 == null || qa == null) return;
    const r = (r1 + 16 * K + RAD - ROAD / 2) / 2, from = Math.min(qa, q1 + rad(290)) + rad(14), to = q1 - rad(9), n = Math.max(6, Math.ceil((from - to) / 0.05)), w = 20 * K; ctx.save(); ctx.globalAlpha = a;
    for (let k = 0; k < n; k++) { const u = (k + 1) / n; arc(ctx, r, lerp(from, to, u) - 0.003, lerp(from, to, k / n) + 0.003, w * (0.45 + 0.55 * u), rgba(mix(disc, RED, 0.12 + 0.88 * u * u))); }
    const hl = 46 * K, hw = 27 * K, q = to + 0.012, [x, y] = pt(r, q); ctx.translate(x, y); ctx.rotate(q - Math.PI / 2); ctx.beginPath(); ctx.moveTo(hl, 0); ctx.lineTo(-4 * K, -hw); ctx.lineTo(-4 * K, hw); ctx.closePath(); ctx.fillStyle = RED; ctx.fill(); ctx.lineWidth = 3 * K; ctx.strokeStyle = 'rgba(5,4,10,0.8)'; ctx.stroke(); ctx.restore();
  }
  function musicLine(ctx, t) {
    let last = null; for (const p of pass) { if (p.t > t) break; last = p; } const age = last ? t - last.t : 9, z = Math.exp(-age * 9), c = last ? mix('#ffffff', paint(last.i), z * 0.6) : [255, 255, 255];
    const [x0, y0] = pt(RAD - ROAD / 2 + 9 * K, LINE), [x1, y1] = pt(RAD + ROAD / 2 - 9 * K, LINE); ctx.save(); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineWidth = (6 + 7 * z) * K; ctx.strokeStyle = rgba(c, 0.62 + 0.38 * z); ctx.stroke();
    const [nx, ny] = pt(RAD + ROAD / 2 + 34 * K, LINE), s = (1 + 0.28 * z) * K; ctx.translate(nx, ny); ctx.scale(s, s); ctx.rotate(0.1); ctx.fillStyle = ctx.strokeStyle = rgba(c, 0.7 + 0.3 * z); ctx.beginPath(); ctx.ellipse(-6, 12, 8.5, 6.4, -0.4, 0, TAU); ctx.fill(); ctx.lineWidth = 3.6; ctx.beginPath(); ctx.moveTo(1.2, 10); ctx.lineTo(1.2, -17); ctx.quadraticCurveTo(4, -9, 12, -5); ctx.stroke(); ctx.restore();
  }
  function traffic(ctx, t) {
    const ga = goldA(t); ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < N; i++) { const q = th(px[i]), [x, y] = pt(RAD, q); ctx.save(); ctx.translate(x, y); ctx.rotate(q + Math.PI / 2); ctx.drawImage(beam, CL / 2 - 8 * K, -beam.height / 2); if (i === run.gold && ga) { ctx.globalAlpha = 0.6 * ga; ctx.drawImage(goldGlow, -goldGlow.width / 2, -goldGlow.height / 2); } ctx.restore(); } ctx.restore();
    for (let i = 0; i < N; i++) {
      const q = th(px[i]), [x, y] = pt(RAD, q), br = pv[i] < STAND ? 1 : clamp((-pa[i] - 0.45) / 0.7); ctx.save(); ctx.translate(x, y); ctx.rotate(q + Math.PI / 2);
      ctx.drawImage(cars[i], -BW / 2, -BH / 2, BW, BH); if (i === run.gold && ga) { ctx.globalAlpha = ga; ctx.drawImage(goldCar, -BW / 2, -BH / 2, BW, BH); ctx.globalAlpha = 1; }
      if (br > 0.02) { ctx.globalAlpha = br; ctx.fillStyle = '#ff3044'; for (const s of [-1, 1]) { roundRect(ctx, -CL / 2 - 1.4 * K, s * CB * 0.28 - 5.6 * K, 6.4 * K, 11.2 * K, 2.4 * K); ctx.fill(); } ctx.globalCompositeOperation = 'lighter'; for (const s of [-1, 1]) ctx.drawImage(redGlow, -CL / 2 - 3 * K - redGlow.width / 2, s * CB * 0.28 - redGlow.height / 2); }
      ctx.restore();
    }
  }
  function free(ctx, t) { // the road is free: a ring of light runs off it
    const u = climax == null ? -1 : (t - climax) / 0.9; if (u < 0 || u >= 1) return; const k = 1 - (1 - u) ** 3; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.75 * (1 - u) ** 1.5; for (const s of [-1, 1]) arc(ctx, RAD + s * (ROAD / 2 + 62 * K * k), 0, TAU, (14 - 9 * k) * K, GREEN); ctx.restore();
  }
  function middle(ctx, t) {
    const w = midWords(t), a = midA(t, w.m); if (a <= 0) return; ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
    if (w.m[0] === 'tap') { const z = 0.8 + 0.2 * ease.back((t - tTap) / 0.3); ctx.translate(cx, cy); ctx.scale(z, z); TAPSAY.forEach((s, i) => extruded(ctx, s, 0, (i - (TAPSAY.length - 1) / 2) * CALL * 1.06 + CALL * 0.36, { size: CALL, color: i === TAPSAY.length - 1 ? '#ffd23f' : '#ffffff', depth: 0.05, outline: 0.1, spacing: 0.01 })); ctx.restore(); return; }
    const n = standing(t), count = w.m[0] === 'count', c = count ? (n ? RED : GREEN) : rgba(raw(average(t))), z = count ? 1 + 0.16 * Math.exp(-(t - changed[Math.min(changed.length - 1, Math.round(t * fps))]) * 9) : 1;
    ctx.save(); ctx.translate(cx, cy - 4 * K); ctx.scale(z, z); ctx.font = `800 ${NUM}px Rubik`; ctx.shadowColor = rgba(count ? c : raw(average(t)), 0.8); ctx.shadowBlur = 26 * K; ctx.fillStyle = count && !n && t < (climax ?? 0) ? '#ffffff' : c; ctx.fillText(w.num, 0, NUM * 0.27); ctx.restore();
    ctx.font = `400 ${LAB}px Lilita`; ctx.fillStyle = '#ffffff'; ctx.fillText(w.lab, cx, cy + NUM * 0.27 + LAB * 1.18); ctx.restore();
  }
  function words(ctx, t) {
    for (const w of story) { const a = storyA(w, t); if (a <= 0 || t < w.from) continue; const z = ease.back((t - w.from) / 0.3), L0 = laid(w), my = (L0[0].box.y + L0[L0.length - 1].box.y + L0[L0.length - 1].box.h) / 2; ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, my); ctx.scale(0.85 + 0.15 * z, 0.85 + 0.15 * z); ctx.translate(-W / 2, -my); const big = Math.max(...L0.map((l) => l.size)), age = t - w.from; L0.forEach((l) => extruded(ctx, l.text, W / 2, l.y, { size: l.size, color: l.color, depth: l.size === big ? 0.075 : 0.045, depthColor: rgba(shade(l.color, -0.62)), outline: 0.1, spacing: 0.02, glow: w.flash && age < 0.6 ? 0.25 * (1 - age / 0.6) : 0 })); ctx.restore(); }
    if (note) { ctx.save(); ctx.font = `400 ${NOTE}px Lilita`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = pal.note || '#a9a3c9'; ctx.fillText(fillIn(note), W / 2, noteY); ctx.restore(); }
  }
  const noteY = cy + RAD + ROAD / 2 + (P.noteGap ?? 58) * K;

  let t = 0, f = 0; const near = (v) => Math.round(v * 10) / 10;
  return {
    get t() { return t; }, get count() { return standing(t); }, get countAt() { return -9; }, get climax() { return climax != null && t >= climax - 1e-9 ? climax : null; },
    events, curves, run,
    // what one start does; with `jitter` every seed is another start, so `scan` tells in how many of them the jam comes and goes
    info() {
      const jam = run.most > 0, gone = run.clear != null && !run.stays, line = `jam ${jam ? 'YES' : 'NO'}, gone ${gone ? 'YES' : 'NO'} | first car stands ${jam ? near(run.first - run.tap.at) : '-'} s after the brake, up to ${run.most} stand | average ${near(run.jam * KMH)} km/h in the jam, ${near(run.ve * KMH)} when even | gold car ${run.gold} holds ${near(run.set * KMH)} km/h, nobody stands after ${gone ? near(run.clear - run.goldAt) : '-'} s, even after ${run.even == null ? '-' : near(run.even - run.goldAt)} s | smallest gap ${run.minGap.toFixed(2)} m`;
      return { score: +((jam ? 5 : 0) + (gone ? 5 : 0) - (run.even == null ? 3 : 0)).toFixed(2), line: `${line}${over ? ` | video: first stop ${near(tFirst)}, full ${near(tFull)}, gold ${near(tGold)}, gone ${near(climax)}, even ${near(tEven)}, end ${near(over / S)} s, x${S.toFixed(3)}, ${laps} laps, ${pass.filter((p) => p.t < climax).length} notes before the climax` : ''}` };
    },
    step() { f++; t = f / fps; curves.speed.push(+(average(t) / (run.ve * KMH)).toFixed(4)); curves.jam.push(+(standing(t) / N).toFixed(4)); },
    checksum() { look(t); let h = 7; for (let i = 0; i < N; i++) h = (h * 31 + Math.round(px[i] * 1000)) % 1000003; return `${f}|${h}|${standing(t)}`; },
    boxes(now) {
      const out = [], w = midWords(now), a = midA(now, w.m);
      for (const s of story) if (now >= s.from && storyA(s, now) > 0.3) for (const l of laid(s)) out.push({ kind: 'story', text: l.text, ...l.box });
      if (a > 0.3) { if (w.m[0] === 'tap') TAPSAY.forEach((s, i) => { const wd = lw(s, CALL) * 1.03; out.push({ kind: 'call', text: s, x: cx - wd / 2, y: cy + (i - (TAPSAY.length - 1) / 2) * CALL * 1.06 - CALL * 0.44, w: wd, h: CALL * 0.96 }); }); else { g0.font = `800 ${NUM}px Rubik`; const wn = g0.measureText(w.num).width, wl = lw(w.lab, LAB); out.push({ kind: 'number', text: w.num, x: cx - wn / 2, y: cy - NUM * 0.5, w: wn, h: NUM * 0.76 }, { kind: 'label', text: w.lab, x: cx - wl / 2, y: cy + NUM * 0.27 + LAB * 0.38, w: wl, h: LAB }); } }
      if (note) { const wn = lw(fillIn(note), NOTE); out.push({ kind: 'note', text: fillIn(note), x: W / 2 - wn / 2, y: noteY - NOTE * 0.8, w: wn, h: NOTE }); }
      return out;
    },
    draw(ctx, { t: now }) {
      look(now); const ta = tTap == null || now < tTap ? 0 : clamp((now - tTap) / 0.1) * (1 - clamp((now - tCount + 0.3) / 0.3)), ga = tGold == null || now < tGold ? 0 : clamp((now - tGold) / 0.15) * (climax == null ? 1 : 1 - clamp((now - climax - 0.5) / 0.4));
      graph(ctx); arrow(ctx, now); road(ctx); gapBand(ctx, now); musicLine(ctx, now); hand(ctx, run.tapCar, '#ffffff', ta); if (run.gold >= 0) hand(ctx, run.gold, GOLD, ga); dots(ctx, now); traffic(ctx, now); free(ctx, now);
      halo(ctx, run.tapCar, '#ffffff', ta, now - tTap); if (run.gold >= 0) halo(ctx, run.gold, GOLD, ga, now - tGold); middle(ctx, now); words(ctx, now);
    },
  };
}
