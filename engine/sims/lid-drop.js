// lid-drop: why are manhole covers round? Every lid is a flat plate a bit bigger than its hole (the rim is 5 percent). The
// square, the triangle and the hexagon stand up, turn their narrow side to the widest gap and drop straight in. The round
// one can't: its edge is a slice of a ball that is bigger than the hole, so however it is turned, its middle stays
// sqrt(R * R - r * r) above the street and it touches the rim in two places. Spin it fast enough and you see that ball.
// Then it tips over and settles like a coin on a table: the wobble gets faster and faster until it shuts. The way each
// lid moves is laid out by hand; what is worked out (and checked, see proof) is where it fits and where it is stuck.
import { RNG } from '../core/rng.js';
import { rgba, shade, clamp, lerp, ease, canvas, extruded, fitFont, roundRect } from '../core/gfx.js';

const TAU = Math.PI * 2, DEG = Math.PI / 180, N = 120; // N points round every outline, so corners at multiples of 3 degrees are exact
const poly = (n, apothem, rot) => Array.from({ length: N }, (_, i) => { const w = TAU / n, d = ((((i * TAU) / N - rot * DEG + w / 2) % w) + w) % w - w / 2; return apothem / Math.cos(d); });
const pts = (r, k = 1) => r.map((q, i) => [k * q * Math.cos((i * TAU) / N), k * q * Math.sin((i * TAU) / N)]);

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {}, T = P.texts || {};
  const rng = RNG(preset.seed ?? 1), fx = rng.fork(3);
  const K = Math.min(W, H) / 1080, U = (P.size ?? 640) * K, CX = W * (P.centerX ?? 0.5), CY = H * (P.centerY ?? 0.545);
  const PHI = (P.pitch ?? 50) * DEG, SF = Math.sin(PHI), CF = Math.cos(PHI), VIEW = [0, CF, SF], RIM = P.rim ?? 0.95, TH = P.thick ?? 0.055, SUN = [-0.42, 0.33, 0.85];
  // the world: x to the right, y towards you, z up, the street is z = 0. One unit is the round lid from edge to edge
  const scr = (p) => [CX + U * p[0], CY + U * (p[1] * SF - p[2] * CF)], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  // ---------- the lids: outline, how each one stands when it drops (al: which way it faces, psi: turned in its own plane, c: where) ----------
  const COL = pal.lids || ['#2f86e8', '#ff8a2b', '#a35cf0', '#22b573'];
  const LIDS = [
    { name: 'square', r: poly(4, 0.43, 0), al: 45, psi: 0, c: [0, 0], up: 0.62, narrow: 0.86, gap: RIM * 0.86 * Math.SQRT2 },
    { name: 'triangle', r: poly(3, 0.3175, 90), al: 0, psi: 90, c: [-0.15875, RIM * 0.3175 - TH / 2 - 0.01], up: 0.74, narrow: 3 * 0.3175, gap: RIM * 0.3175 * 2 * Math.sqrt(3) },
    { name: 'hexagon', r: poly(6, 0.45, 30), al: 0, psi: 30, c: [0, 0], up: 0.72, narrow: 0.9, gap: (RIM * 0.9 * 2) / Math.sqrt(3) },
    { name: 'round', r: Array(N).fill(0.5), al: 0, psi: 0, c: [0, 0], up: 0.76, narrow: 1, gap: RIM },
  ].map((q, i) => ({ ...q, p: pts(q.r), col: COL[i] }));
  const R = 0.5, STUCK = Math.sqrt(R * R - (RIM * R) ** 2); // how high the middle of the round lid stays

  // ---------- the timetable ----------
  const G = 4.5; // z = up - G * t * t
  const plan = [{ in0: -9, in1: 0.12, set: 0.95, drop: 1.2 }, { in0: 3.0, in1: 3.42, set: 3.86, drop: 4.0 }, { in0: 5.45, in1: 5.82, set: 6.18, drop: 6.3 }, { in0: 7.75, in1: 8.15, set: 8.55, drop: 8.75 }].map((q, i) => ({ ...q, gone: q.drop + Math.sqrt((LIDS[i].up + 0.55) / G), splash: q.drop + 0.84 }));
  const worker = [[2.2, 3.02], [5.0, 5.6], [7.28, 7.9]], morph = [[3.02, 3.3], [5.62, 5.86], [7.9, 8.14]];
  const tHit = plan[3].drop + Math.sqrt((LIDS[3].up - STUCK) / G); // the round one lands on the rim
  const HOPS = [[0.42, 0.95, 75, 90, 0.34], [0.95, 1.4, 165, 62, 0.28], [1.4, 1.75, 275, 78, 0.2], [1.75, 2.05, 400, 90, 0.13]].map(([a, b, al, th, h]) => ({ a: tHit + a, b: tHit + b, al, th, h })); // it tries again, turned another way every time
  const tS = HOPS[3].b, tFast = tS + 1.9, tTip = tFast + (P.ballTime ?? 1.35), tWob = tTip + 0.75, tEnd = tWob + (P.wobble ?? 2.5), top = P.spin ?? 12, tail = preset.tail ?? 4;
  // the spin, in turns a second, and the tilt in degrees: a ball first, then over like a coin. Laid out once in small steps
  const DT = 1 / 600, track = [];
  { let al = 400, psi = 0; const n = Math.ceil((tEnd - tS) / DT) + 1; for (let i = 0; i <= n; i++) { const t = tS + i * DT; let om, th; if (t < tFast) { om = 1.4 * Math.pow(top / 1.4, (t - tS) / (tFast - tS)); th = 90; } else if (t < tTip) { om = top; th = 90; } else if (t < tWob) { const x = (t - tTip) / (tWob - tTip); om = top * Math.pow(2.2 / top, x); th = 90 - 48 * ease.inOut(x); } else { const x = clamp((tEnd - t) / (tEnd - tWob)); th = 42 * Math.pow(x, 0.42); om = Math.min(24, 2.2 * Math.sqrt(42 / Math.max(0.05, th))); } track.push([al, psi, th, om]); al += om * 360 * DT; psi -= om * 360 * DT * Math.cos(th * DEG); } }
  const spinAt = (t) => { const x = clamp((t - tS) / DT, 0, track.length - 1.001), i = Math.floor(x), f = x - i, a = track[i], b = track[i + 1]; return [0, 1, 2, 3].map((j) => a[j] + (b[j] - a[j]) * f); };
  const restZ = (th) => Math.min(STUCK, R * Math.sin(th * DEG)) + (TH / 2) * Math.cos(th * DEG);

  // where the lid is at time t: k which one, x y z its middle, al th psi how it is turned (th: 0 flat, 90 on its edge)
  function pose(t) {
    if (t >= tEnd) { const e = track[track.length - 1]; let z = TH / 2, th = 0; for (const [q, h] of KNOCKS) { const x = (t - q) / 0.13; if (x > 0 && x < 1) { z += h * 4 * x * (1 - x); th = 60 * h * 4 * x * (1 - x); } } return { k: 3, x: 0, y: 0, z, al: e[0], th, psi: e[1], om: 0 }; }
    let k = 0; while (k < 3 && t >= plan[k + 1].in0) k++; const L = LIDS[k], q = plan[k];
    if (t >= q.drop) {
      if (k < 3) return { k, x: L.c[0], y: L.c[1], z: L.up - G * (t - q.drop) ** 2, al: L.al, th: 90, psi: L.psi, om: 0, gone: t > q.splash };
      if (t < tHit) return { k, x: 0, y: 0, z: L.up - G * (t - q.drop) ** 2, al: 0, th: 90, psi: 0, om: 0 };
      if (t >= tS) { const [al, psi, th, om] = spinAt(t); return { k, x: 0, y: 0, z: restZ(th), al, th, psi, om }; }
      let al = 0, th = 90, z = STUCK; const b0 = (t - tHit) / 0.2; if (b0 < 1) z += 0.045 * 4 * b0 * (1 - b0);
      for (const h of HOPS) { if (t < h.a) break; const x = clamp((t - h.a) / (h.b - h.a)), e = ease.inOut(x); al = lerp(al, h.al, e); th = lerp(th, h.th, e); z = restZ(th) + h.h * 4 * x * (1 - x); }
      return { k, x: 0, y: 0, z, al, th, psi: 0, om: 0 };
    }
    // it slides in from the left, lying down, and stands up over the hole
    const e = ease.out(clamp((t - q.in0) / (q.in1 - q.in0))), s = ease.inOut(clamp((t - q.in1) / (q.set - q.in1))), lie = k ? 14 : 24;
    return { k, x: lerp(-2.1 * (1 - e), L.c[0], s), y: lerp(0, L.c[1], s), z: lerp(k ? 0.3 : 0.4, L.up, s) + 0.012 * Math.sin(t * 9) * (1 - s), al: lerp(k ? -20 : -14, L.al, s), th: lerp(lie, 90, s), psi: L.psi * s, om: 0 };
  }
  const KNOCKS = (P.knocks || [1.25, 1.42, 1.59, 2.72, 2.89]).map((a) => [tEnd + a, 0.05]);

  // ---------- the hole at time t: its outline changes from one lid to the next ----------
  const holeR = (t) => { let r = LIDS[0].r; morph.forEach(([a, b], i) => { if (t > a) { const x = ease.inOut(clamp((t - a) / (b - a))); r = x >= 1 ? LIDS[i + 1].r : LIDS[i].r.map((q, j) => lerp(q, LIDS[i + 1].r[j], x)); } }); return r; };

  // ---------- events, all known beforehand ----------
  const all = [], add = (t, type, o = {}) => all.push({ t: +t.toFixed(5), type, x: 0.5, ...o });
  plan.forEach((q, i) => { if (i) add(q.in0 + 0.05, 'slide'); if (i < 3) { for (let j = 0; j < 9; j++) add(q.drop + 0.12 + j * 0.07, 'fall', { p: 1 - j * 0.075 }); add(q.splash, 'splash'); add(worker[i][0], 'peek', { p: 1 - 0.12 * i }); } });
  add(tHit, 'clang', { v: 1 }); HOPS.forEach((h, i) => add(h.b, 'clang', { v: 0.95 - i * 0.12 }));
  for (let i = 1, half = Math.floor(track[0][0] / 180); i < track.length; i++) { const h = Math.floor(track[i][0] / 180); if (h > half) { half = h; const t = tS + i * DT; if (t < tEnd - 0.01) add(t, t < tWob ? 'whirr' : 'wobble', t < tWob ? { v: clamp(track[i][3] / top) } : { v: +clamp(0.35 + 0.65 * Math.sqrt(track[i][2] / 42)).toFixed(3), p: +(1 + 0.9 * (1 - track[i][2] / 42)).toFixed(3) }); } }
  add(tEnd, 'climax', { n: 4 }); add(tEnd, 'shut'); KNOCKS.forEach(([t]) => add(t, 'knock')); all.sort((a, b) => a.t - b.t);

  // ---------- pictures made once ----------
  let street = null, blurC = null, deepC = null; const faces = {}, F_PX = 760;
  function makeStreet() {
    const c = canvas(W + 80, H + 80), g = c.getContext('2d'), r = RNG((preset.seed ?? 1) + 41), base = pal.street || '#4a5059'; g.fillStyle = rgba(base); g.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < 30; i++) { const x = r() * c.width, y = r() * c.height, q = r.range(150, 420) * K, l = r.range(-0.16, 0.1), gr = g.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, rgba(shade(base, l), 0.55)); gr.addColorStop(1, rgba(shade(base, l), 0)); g.fillStyle = gr; g.fillRect(x - q, y - q, 2 * q, 2 * q); }
    for (let i = 0; i < 15000; i++) { g.fillStyle = rgba(shade(base, r.range(-0.4, 0.34)), r.range(0.25, 0.7)); const q = r.range(1, 3.6) * K; g.fillRect(r() * c.width, r() * c.height, q, q * 0.8); }
    g.lineCap = 'round'; for (let i = 0; i < 5; i++) { let x = r() * c.width, y = r() * c.height, a = r() * TAU; g.strokeStyle = rgba('#1d2025', 0.55); g.lineWidth = 2.6 * K; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 9; j++) { a += r.range(-0.6, 0.6); x += Math.cos(a) * 34 * K; y += Math.sin(a) * 26 * K; g.lineTo(x, y); } g.stroke(); }
    for (const [x, w, col] of [[0.045, 26, '#f3f0e4'], [0.955, 26, '#f3f0e4']]) for (let y = -120; y < H + 200; y += 330 * K) { g.fillStyle = rgba(col, 0.82); g.fillRect(40 + x * W - (w * K) / 2, y, w * K, 190 * K); }
    const v = g.createRadialGradient(40 + CX, 40 + CY, 0.3 * W, 40 + CX, 40 + CY, 1.15 * W); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.5)'); g.fillStyle = v; g.fillRect(0, 0, c.width, c.height); return c;
  }
  // a cast iron lid with painted fields, the way they are made in Japan. The sheet covers -0.7 .. 0.7 of the lid's own plane
  function face(k, under) {
    const id = `${k}${under ? 'u' : ''}`; if (faces[id]) return faces[id]; const L = LIDS[k], c = canvas(F_PX, F_PX), g = c.getContext('2d'), S = F_PX / 1.4, tr = (m) => { g.beginPath(); L.p.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](a * m * S, b * m * S)); g.closePath(); };
    g.translate(F_PX / 2, F_PX / 2); g.lineJoin = 'round'; tr(1.03); g.fillStyle = under ? '#565c65' : '#a9b0ba'; g.fill(); if (under) { tr(0.86); g.fillStyle = '#474c54'; g.fill(); g.strokeStyle = '#656c76'; g.lineWidth = 0.03 * S; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(-0.4 * S, i * 0.16 * S); g.lineTo(0.4 * S, i * 0.16 * S); g.stroke(); } return (faces[id] = c); }
    tr(0.9); g.fillStyle = '#5a616b'; g.fill(); tr(0.86); g.fillStyle = L.col; g.fill(); g.save(); tr(0.86); g.clip(); g.fillStyle = rgba(shade(L.col, 0.42)); for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) { g.beginPath(); g.ellipse((x + (y & 1) / 2) * 0.088 * S, y * 0.076 * S, 0.024 * S, 0.024 * S, 0, 0, TAU); g.fill(); } g.restore();
    tr(0.86); g.strokeStyle = '#e4e8ee'; g.lineWidth = 0.016 * S; g.stroke(); tr(0.52); g.fillStyle = '#5a616b'; g.fill(); g.strokeStyle = '#e4e8ee'; g.lineWidth = 0.016 * S; g.stroke(); tr(0.44); g.fillStyle = rgba(shade(L.col, -0.2)); g.fill(); tr(0.24); g.fillStyle = '#f5f7fa'; g.fill();
    return (faces[id] = c);
  }

  // ---------- drawing a lid: only the part above the street, or only the part below it ----------
  function drawLid(g, o, up, blur) {
    const L = LIDS[o.k], ca = Math.cos(o.al * DEG), sa = Math.sin(o.al * DEG), ct = Math.cos(o.th * DEG), st = -Math.sin(o.th * DEG), cp = Math.cos(o.psi * DEG), sp = Math.sin(o.psi * DEG);
    const t1 = [ca, sa, 0], t2 = [-sa * ct, ca * ct, st], n = [sa * st, -ca * st, ct], A = t1.map((q, i) => cp * q + sp * t2[i]), B = t1.map((q, i) => -sp * q + cp * t2[i]), C = [o.x, o.y, o.z], h = TH / 2;
    const at = (a, b, w) => [0, 1, 2].map((i) => C[i] + a * A[i] + b * B[i] + w * n[i]), side = up ? 1 : -1;
    const cut = (q) => { const out = []; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length], za = a[2] * side, zb = b[2] * side; if (za >= 0) out.push(a); if (za >= 0 !== zb >= 0) { const f = za / (za - zb); out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, 0]); } } return out; };
    const trace = (q) => { g.beginPath(); q.forEach((v, i) => { const s = scr(v); if (i) g.lineTo(s[0], s[1]); else g.moveTo(s[0], s[1]); }); g.closePath(); };
    for (let i = 0; i < N; i++) { // the edge all round
      const [a, b] = L.p[i], [c, d] = L.p[(i + 1) % N], ma = d - b, mb = a - c, l = Math.hypot(ma, mb) || 1, m = [0, 1, 2].map((j) => (ma * A[j] + mb * B[j]) / l); if (dot(m, VIEW) <= 0) continue;
      const q = cut([at(a, b, h), at(c, d, h), at(c, d, -h), at(a, b, -h)]); if (q.length < 3) continue; const col = rgba(shade('#9aa1ab', clamp(0.75 * dot(m, SUN), -0.1, 1) * 0.62 - 0.36)); g.fillStyle = col; trace(q); g.fill(); if (!blur) { g.strokeStyle = col; g.lineWidth = 1.2 * K; g.stroke(); }
    }
    const top = dot(n, VIEW) > 0, w = top ? h : -h, q = cut(L.p.map(([a, b]) => at(a, b, w))); if (q.length < 3) return;
    g.save(); trace(q); g.clip(); const o0 = scr(at(0, 0, w)); g.transform(U * A[0], U * (A[1] * SF - A[2] * CF), U * B[0], U * (B[1] * SF - B[2] * CF), o0[0], o0[1]); g.drawImage(face(o.k, !top), -0.7, -0.7, 1.4, 1.4); g.restore();
    if (!blur) { const lit = dot(n, SUN) * (top ? 1 : -1); trace(q); g.fillStyle = lit < 0.7 ? rgba('#000000', clamp((0.7 - lit) * 0.42, 0, 0.45)) : rgba('#ffffff', clamp((lit - 0.7) * 0.5, 0, 0.16)); g.fill(); }
  }
  function lidPart(g, t, up) {
    const o = pose(t); if (o.gone) return; const M = o.om ? Math.round(clamp(Math.ceil((((o.om * 360 * 0.8) / fps) * Math.max(0.12, Math.sin(o.th * DEG))) / 4), 1, 30)) : 1;
    if (M === 1) return drawLid(g, o, up, false);
    if (!blurC) blurC = canvas(W, H); const b = blurC.getContext('2d'); b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = 'source-over'; b.globalAlpha = 1; b.clearRect(0, 0, W, H); b.globalCompositeOperation = 'lighter'; b.globalAlpha = 1 / M; for (let i = 0; i < M; i++) drawLid(b, pose(Math.max(tS, t - (0.8 * i) / M / fps)), up, true); g.drawImage(blurC, 0, 0);
  }

  // ---------- the man down there ----------
  function man(g, t) {
    const i = worker.findIndex(([a, b]) => t >= a && t <= b); if (i < 0) return; const [a, b] = worker[i], e = ease.back(clamp((t - a) / 0.2)) * (1 - ease.inOut(clamp((t - b + 0.15) / 0.15))), q = U, dy = (1 - e) * 0.8 * q, tt = t - a, look = tt < 0.32 && i === 0 ? -1 : 0;
    g.save(); g.translate(CX, CY + (i === 1 ? 0.05 : 0.02) * q + dy); g.rotate(i === 2 ? 0.09 * Math.sin(tt * 11) : 0); g.lineJoin = 'round'; g.lineCap = 'round'; const E = (x, y, rx, ry, c, a0 = 0, a1 = TAU) => { g.fillStyle = c; g.beginPath(); g.ellipse(x * q, y * q, rx * q, ry * q, 0, a0, a1); g.fill(); }, Ln = (w, c, ...p) => { g.strokeStyle = c; g.lineWidth = w * q; g.beginPath(); p.forEach(([x, y], j) => g[j ? 'lineTo' : 'moveTo'](x * q, y * q)); g.stroke(); };
    g.fillStyle = '#ff6f1f'; roundRect(g, -0.25 * q, 0.02 * q, 0.5 * q, 0.6 * q, 0.1 * q); g.fill(); Ln(0.045, '#fff27a', [-0.13, 0.05], [-0.13, 0.5]); Ln(0.045, '#fff27a', [0.13, 0.05], [0.13, 0.5]); g.fillStyle = '#d99a70'; g.fillRect(-0.06 * q, -0.04 * q, 0.12 * q, 0.1 * q);
    E(-0.155, -0.15, 0.03, 0.04, '#e2a67c'); E(0.155, -0.15, 0.03, 0.04, '#e2a67c'); E(0, -0.15, 0.152, 0.165, '#f3bd94');
    if (i === 2) for (const x of [-0.06, 0.06]) { Ln(0.016, '#2b1a10', [x - 0.026, -0.186], [x + 0.026, -0.134]); Ln(0.016, '#2b1a10', [x + 0.026, -0.186], [x - 0.026, -0.134]); }
    else for (const x of [-0.058, 0.058]) { E(x, -0.162, 0.034, 0.038, '#ffffff'); E(x, -0.162 + 0.016 * look + 0.004, 0.016, 0.019, '#1b1410'); Ln(0.017, '#5a3218', [x - 0.034 * Math.sign(x), -0.192 + (look ? -0.022 : 0.006)], [x + 0.036 * Math.sign(x), -0.214 + (look ? -0.01 : -0.004)]); }
    E(0, -0.112, 0.026, 0.021, '#e39f76'); g.fillStyle = '#5a3218'; g.beginPath(); g.moveTo(0, -0.098 * q); g.quadraticCurveTo(0.07 * q, -0.115 * q, 0.095 * q, -0.052 * q); g.quadraticCurveTo(0.045 * q, -0.062 * q, 0, -0.07 * q); g.quadraticCurveTo(-0.045 * q, -0.062 * q, -0.095 * q, -0.052 * q); g.quadraticCurveTo(-0.07 * q, -0.115 * q, 0, -0.098 * q); g.fill(); Ln(0.013, '#8a4a34', [-0.028, -0.036 - 0.004 * i], [0.028, -0.036 + 0.006 * i]);
    const hc = pal.helmet || '#ffd21f'; E(0, -0.235, 0.178, 0.155, hc, Math.PI, TAU); g.fillStyle = rgba(shade(hc, -0.14)); roundRect(g, -0.215 * q, -0.246 * q, 0.43 * q, 0.036 * q, 0.018 * q); g.fill(); Ln(0.022, rgba(shade(hc, 0.4)), [-0.045, -0.36], [-0.03, -0.262]); Ln(0.022, rgba(shade(hc, 0.4)), [0.045, -0.36], [0.03, -0.262]); E(0, -0.292, 0.036, 0.036, '#6a6f78'); E(0, -0.292, 0.026, 0.026, '#fffbe0');
    if (i >= 1) { E(0.098, -0.352, 0.05, 0.034, rgba(shade(hc, -0.36))); Ln(0.009, '#8a6a00', [0.06, -0.33], [0.085, -0.3], [0.078, -0.275]); } // the dents add up
    if (i === 2) { E(-0.09, -0.352, 0.045, 0.03, rgba(shade(hc, -0.36))); for (let j = 0; j < 4; j++) { const an = tt * 5.2 + (j * TAU) / 4, x = 0.25 * Math.cos(an), y = -0.44 + 0.055 * Math.sin(an); g.save(); g.translate(x * q, y * q); g.rotate(an); g.fillStyle = '#fff04a'; g.beginPath(); for (let s = 0; s < 10; s++) { const rr = (s % 2 ? 0.016 : 0.038) * q, aa = (s * TAU) / 10; g[s ? 'lineTo' : 'moveTo'](rr * Math.cos(aa), rr * Math.sin(aa)); } g.closePath(); g.fill(); g.restore(); } }
    g.restore();
  }

  // ---------- words, the four shapes at the bottom ----------
  const meas = canvas(8, 8).getContext('2d'), hookY = H * ((preset.hook && preset.hook.y) ?? 0.08);
  const words = [[tHit + 0.05, tS + 0.25, T.stuck || ['NOT', 'THIS ONE'], [84, 132]], [tFast - 0.75, tWob - 0.1, T.ball || ['SPIN IT: A BALL', 'TOO BIG FOR THE HOLE'], [92, 100]]].map(([a, b, lines, sizes]) => { let y = hookY; return { a, b, laid: lines.map((text, i) => { const f = fitFont(meas, text, 'Lilita', 400, sizes[i] * K, W * 0.86, 0.02); y += f.size * 0.8; const o = { text, size: f.size, w: f.w, y, color: i ? '#ffc02e' : '#ffffff' }; y += f.size * 0.22 + H * 0.008; return o; }) }; });
  const iconY = H * (P.iconY ?? 0.755), iconS = 56 * K, iconX = (i) => CX + (i - 1.5) * 158 * K, fell = plan.slice(0, 3).map((q) => q.gone - 0.12), says = [[worker[0][0] + 0.14, worker[0][1] - 0.02, T.first || 'HEY!', 0.36, -0.5], [worker[1][0] + 0.12, worker[1][1] - 0.02, T.second || 'AGAIN?', 0.37, -0.52], [tEnd + 1.95, 1e9, T.hello || 'HELLO?', 0.3, -0.62]];

  // ---------- the state: only time and the loose bits ----------
  let t = 0, nx = 0, climax = null; const events = [], curves = { tempo: [], air: [] }, bits = [];
  const throwBits = (n, x, y, sp, cols, up, tt) => { for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + fx.range(-up, up), s = fx.range(0.35, 1) * sp * K; bits.push({ x: x + fx.range(-0.2, 0.2) * U, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: fx.range(4, 13) * K, c: fx.pick(cols), age: 0, life: fx.range(0.5, 1), hole: tt }); } };
  const shakes = [...plan.slice(0, 3).map((q) => [q.splash, 7]), [tHit, 15], ...HOPS.map((h, i) => [h.b, 11 - 2 * i]), [tEnd, 16], ...KNOCKS.map(([q]) => [q, 5])], hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

  return {
    get t() { return t; }, get count() { return clamp(fell.filter((q) => t >= q).length, 0, 3); }, get countAt() { return -9; }, get climax() { return climax; }, events, curves,
    step() {
      const h0 = 1 / fps; t += h0;
      while (nx < all.length && all[nx].t <= t + 1e-9) { const e = all[nx++]; events.push(e); if (e.type === 'climax') climax = tEnd; if (e.type === 'splash') throwBits(34, CX, CY + 0.1 * U, 1500, ['#8fd0ff', '#5aa7e0', '#dff3ff'], 0.42, true); if (e.type === 'clang') for (const s of [-1, 1]) throwBits(9, CX + s * 0.4 * U, CY, 700, ['#ffe08a', '#ffb02e', '#ffffff'], 1.2, false); if (e.type === 'shut') for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, s = fx.range(260, 620) * K; bits.push({ x: CX + 0.5 * U * Math.cos(a), y: CY + 0.5 * U * SF * Math.sin(a), vx: Math.cos(a) * s, vy: Math.sin(a) * s * SF, r: fx.range(9, 20) * K, c: 'rgba(214,206,190,0.55)', age: 0, life: fx.range(0.4, 0.75), dust: true }); } }
      for (const p of bits) { p.age += h0; p.x += p.vx * h0; p.y += p.vy * h0; if (p.dust) { p.vx *= 0.9; p.vy *= 0.9; } else p.vy += 3400 * K * h0; }
      for (let i = bits.length - 1; i >= 0; i--) if (bits[i].age > bits[i].life) bits.splice(i, 1);
      const o = pose(t), b = pose(Math.max(0, t - h0)); curves.air.push(+Math.min(1.4, o.k === b.k && !o.gone ? (Math.hypot(o.x - b.x, o.y - b.y, o.z - b.z) * fps) / 6 + o.om / 14 : 0).toFixed(4));
      curves.tempo.push(+(t < tHit ? 1 : t < tS ? 1.12 : t < tTip ? 1.12 + 1.3 * clamp((t - tS) / (tFast - tS)) : t < tWob ? 1.5 : 1.5 + 1.1 * clamp((t - tWob) / (tEnd - tWob))).toFixed(4));
    },
    checksum() { const o = pose(t); return `${o.k}|${o.x.toFixed(6)}|${o.z.toFixed(6)}|${o.al.toFixed(4)}|${o.th.toFixed(4)}|${bits.length}|${t.toFixed(5)}`; },
    // worked out from the shapes that are drawn: does the standing plate fit through the hole, and does the round one always hang on the rim
    proof() {
      const inside = (r, x, y) => { const a = (Math.atan2(y, x) + TAU) % TAU, i = Math.floor((a / TAU) * N) % N, p = pts(r, RIM), u = p[i], v = p[(i + 1) % N], c = (v[0] - u[0]) * (y - u[1]) - (v[1] - u[1]) * (x - u[0]); return c / Math.hypot(v[0] - u[0], v[1] - u[1]); }, rows = [];
      for (const L of LIDS.slice(0, 3)) { // the cut through the falling plate at street level, for every height of the fall: its four corners have to be inside the hole
        let room = 9; const ca = Math.cos(L.al * DEG), sa = Math.sin(L.al * DEG), cp = Math.cos(L.psi * DEG), sp = Math.sin(L.psi * DEG), q = L.p.map(([a, b]) => [a * cp - b * sp, a * sp + b * cp]);
        for (let z = -0.8; z <= 0.8; z += 0.004) { let lo = 9, hi = -9; for (let i = 0; i < N; i++) { const a = q[i], b = q[(i + 1) % N]; if (a[1] - z < 0 !== b[1] - z < 0) { const x = a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]); lo = Math.min(lo, x); hi = Math.max(hi, x); } } if (hi < lo) continue; for (const e of [lo, hi]) for (const w of [-TH / 2, TH / 2]) room = Math.min(room, inside(L.r, L.c[0] + e * ca + w * sa, L.c[1] + e * sa - w * ca)); }
        rows.push({ name: `${L.name} lid`, ok: room > 0 && L.narrow < L.gap, detail: `falls in: ${L.narrow.toFixed(2)} at its narrowest, the hole is ${L.gap.toFixed(2)} at its widest; ${(100 * room).toFixed(1)}% to spare on the way down` });
      }
      let off = 0; for (let th = 19; th <= 90; th += 0.5) { const s = Math.sin(th * DEG), b = -STUCK / s, a = Math.sqrt(R * R - b * b); off = Math.max(off, Math.abs(Math.hypot(a, b * Math.cos(th * DEG)) - RIM * R)); }
      rows.push({ name: 'round lid', ok: LIDS[3].narrow > LIDS[3].gap && off < 1e-9, detail: `can't: ${LIDS[3].narrow.toFixed(2)} at its narrowest, the hole is ${LIDS[3].gap.toFixed(2)} at its widest; turned any way it hangs on the rim with its middle ${STUCK.toFixed(3)} above the street` }); return rows;
    },
    boxes(tt) { const out = []; for (const w of words) if (tt > w.a + 0.3 && tt < w.b - 0.15) for (const l of w.laid) out.push({ kind: 'text', text: l.text, x: W / 2 - l.w / 2, y: l.y - l.size * 0.8, w: l.w, h: l.size * 1.1 }); out.push({ kind: 'icons', text: 'four shapes', x: iconX(0) - iconS, y: iconY - iconS, w: iconX(3) - iconX(0) + 2 * iconS, h: 2 * iconS }); return out; },
    draw(ctx) {
      let sh = 0; for (const [a, s] of shakes) if (t >= a) sh = Math.max(sh, s * Math.exp(-14 * (t - a))); const f = Math.round(t * fps), hr = holeR(t), o = pose(t), hole = pts(hr, RIM), age = climax == null ? -1 : t - tEnd;
      if (!street) street = makeStreet(); ctx.save(); ctx.translate((hash(f, 1) - 0.5) * 2 * sh * K, (hash(f, 2) - 0.5) * 2 * sh * K); ctx.lineJoin = 'round'; ctx.drawImage(street, -40, -40);
      const path = (q, z = 0) => { q.forEach(([x, y], i) => { const s = scr([x, y, z]); if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); }); ctx.closePath(); };
      // the iron frame in the street
      ctx.beginPath(); path(pts(hr, 1.17)); ctx.fillStyle = '#23262b'; ctx.fill(); ctx.beginPath(); path(pts(hr, 1.15), 0.012); ctx.fillStyle = '#828994'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3 * K; ctx.stroke(); ctx.beginPath(); path(pts(hr, 1.03), 0.006); ctx.fillStyle = '#41464e'; ctx.fill();
      // the shadow of the lid
      if (!o.gone && o.z > 0) { const L = LIDS[o.k], ca = Math.cos(o.al * DEG), sa = Math.sin(o.al * DEG), ct = Math.cos(o.th * DEG), cp = Math.cos(o.psi * DEG), sp = Math.sin(o.psi * DEG), hgt = clamp(o.z / 1.6); ctx.fillStyle = `rgba(0,0,0,${(0.42 * (1 - 0.6 * hgt)).toFixed(3)})`; ctx.beginPath(); path(L.p.map(([a, b]) => { const u = a * cp - b * sp, v = (a * sp + b * cp) * ct; return [o.x + u * ca - v * sa + 0.05 + 0.1 * hgt, o.y + u * sa + v * ca + 0.05]; })); ctx.fill(); }

      // the hole: brick walls on the far side, darker the deeper
      ctx.save(); ctx.beginPath(); path(hole); ctx.clip(); ctx.fillStyle = '#0a0b0e'; ctx.fillRect(CX - U, CY - U, 2 * U, 2 * U);
      const deep = 1.25, rows = 14, dz = deep / rows, len = [0]; for (let i = 0; i < N; i++) { const a = hole[i], b = hole[(i + 1) % N]; len.push(len[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
      for (let i = 0; i < N; i++) { const a = hole[i], b = hole[(i + 1) % N], my = -(b[0] - a[0]), mx = b[1] - a[1], l = Math.hypot(mx, my) || 1; if (my / l >= -0.02) continue; const lit = clamp(0.25 + 0.5 * (-mx / l) * -0.6 - 0.3 * (my / l)); ctx.fillStyle = ctx.strokeStyle = rgba(shade(pal.brick || '#a8604a', lit * 0.5 - 0.3)); ctx.lineWidth = 1.5 * K; ctx.beginPath(); for (const [j, p] of [[0, [a[0], a[1], 0]], [1, [b[0], b[1], 0]], [1, [b[0], b[1], -deep]], [1, [a[0], a[1], -deep]]]) { const s = scr(p); if (j) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); } ctx.closePath(); ctx.fill(); ctx.stroke(); }
      const onRim = (s) => { s = ((s % len[N]) + len[N]) % len[N]; let i = 0; while (i < N - 1 && len[i + 1] < s) i++; const q = (s - len[i]) / (len[i + 1] - len[i] || 1), a = hole[i], b = hole[(i + 1) % N]; return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, -(b[0] - a[0])]; };
      ctx.strokeStyle = 'rgba(226,205,186,0.5)'; ctx.lineWidth = 3 * K; for (let j = 1; j < rows; j++) { ctx.beginPath(); path(hole, -j * dz); ctx.stroke(); } for (let j = 0; j < rows; j++) for (let s = (j % 2) * 0.095; s < len[N]; s += 0.19) { const [x, y, m] = onRim(s); if (m >= -0.001) continue; const a = scr([x, y, -j * dz]), b = scr([x, y, -(j + 1) * dz]); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
      { const g = ctx.createLinearGradient(0, CY - 0.42 * U * SF, 0, CY + 0.5 * U); g.addColorStop(0, 'rgba(6,7,10,0.12)'); g.addColorStop(0.45, 'rgba(6,7,10,0.72)'); g.addColorStop(0.85, 'rgba(6,7,10,0.97)'); g.addColorStop(1, 'rgba(6,7,10,1)'); ctx.fillStyle = g; ctx.fillRect(CX - U, CY - U, 2 * U, 2 * U); }
      if (!o.gone && o.z < 0.75) { if (!deepC) deepC = canvas(W, H); const d = deepC.getContext('2d'); d.globalCompositeOperation = 'source-over'; d.clearRect(0, 0, W, H); lidPart(d, t, false); if (o.z < 0) { d.globalCompositeOperation = 'source-atop'; d.fillStyle = `rgba(6,7,10,${clamp(-o.z / 1.3, 0, 0.9).toFixed(3)})`; d.fillRect(0, 0, W, H); } ctx.drawImage(deepC, 0, 0); }
      ctx.restore(); ctx.beginPath(); path(hole); ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 5 * K; ctx.stroke();

      // whatever comes up out of the hole is hidden by the near edge of the street
      const mouth = () => { let iR = 0, iL = 0; hole.forEach((q, i) => { if (q[0] > hole[iR][0] + 1e-9) iR = i; if (q[0] < hole[iL][0] - 1e-9) iL = i; }); if (iR > N / 2) iR -= N; ctx.beginPath(); for (let i = iR; i <= iL; i++) { const s = scr([...hole[(i + N) % N], 0]); if (i > iR) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); } const a = scr([...hole[iL], 0]), b = scr([...hole[(iR + N) % N], 0]); ctx.lineTo(a[0] - 0.2 * U, a[1] - 0.12 * U); ctx.lineTo(a[0] - 0.2 * U, -80); ctx.lineTo(b[0] + 0.2 * U, -80); ctx.lineTo(b[0] + 0.2 * U, b[1] - 0.12 * U); ctx.closePath(); };
      ctx.save(); mouth(); ctx.clip(); man(ctx, t); for (const p of bits) if (p.hole) { ctx.globalAlpha = 1 - (p.age / p.life) ** 2; ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill(); } ctx.restore();

      // the ball the spinning lid belongs to
      const ball = o.k === 3 && o.om && t < tWob ? clamp((o.om - 4.5) / 5) * clamp((o.th - 48) / 34) : 0;
      if (!o.gone) lidPart(ctx, t, true);
      if (ball > 0) { const [x, y] = scr([0, 0, STUCK]), r = R * U; ctx.save(); mouth(); ctx.clip(); const g = ctx.createRadialGradient(x - 0.35 * r, y - 0.42 * r, 0.05 * r, x, y, r); g.addColorStop(0, rgba('#ffffff', 0.55 * ball)); g.addColorStop(0.45, rgba(shade(LIDS[3].col, 0.35), 0.3 * ball)); g.addColorStop(1, rgba(shade(LIDS[3].col, -0.45), 0.5 * ball)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.strokeStyle = rgba(pal.gold || '#ffd23f', ball); ctx.lineWidth = 9 * K; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); ctx.restore(); }
      for (const p of bits) if (!p.hole) { ctx.globalAlpha = 1 - (p.age / p.life) ** 2; ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (p.dust ? 1 + 2 * (p.age / p.life) : 1), 0, TAU); ctx.fill(); } ctx.globalAlpha = 1;
      for (const [a] of [[tHit], ...HOPS.map((h) => [h.b])]) { const q = (t - a) / 0.3; if (q < 0 || q > 1) continue; ctx.strokeStyle = rgba('#ffffff', 0.9 * (1 - q)); ctx.lineWidth = 8 * K * (1 - q); for (const s of [-1, 1]) for (const d of [-0.5, 0, 0.5]) { const x = CX + s * 0.5 * U, y = CY - 0.05 * U; ctx.beginPath(); ctx.moveTo(x + s * Math.cos(d) * (0.06 + 0.1 * q) * U, y + Math.sin(d) * (0.06 + 0.1 * q) * U); ctx.lineTo(x + s * Math.cos(d) * (0.12 + 0.16 * q) * U, y + Math.sin(d) * (0.12 + 0.16 * q) * U); ctx.stroke(); } }
      for (const [a, b, text, bx, by] of says) { // a speech bubble, its tail towards the hole
        if (t < a || t > b) continue; const s = ease.back((t - a) / 0.2), size = 78 * K; ctx.save(); ctx.translate(CX + bx * U, CY + by * U); ctx.scale(s, s); ctx.font = `400 ${size}px Lilita`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; const w = ctx.measureText(text).width + 84 * K;
        const tail = () => { ctx.beginPath(); ctx.moveTo(-w / 2 + 104 * K, 40 * K); ctx.lineTo(-w / 2 + 34 * K, 138 * K); ctx.lineTo(-w / 2 + 160 * K, 46 * K); ctx.closePath(); }; ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#14161a'; ctx.lineWidth = 9 * K; tail(); ctx.stroke(); roundRect(ctx, -w / 2, -66 * K, w, 124 * K, 46 * K); ctx.stroke(); ctx.fill(); tail(); ctx.fill(); ctx.fillStyle = '#14161a'; ctx.fillText(text, 0, 24 * K); ctx.restore();
      }
      ctx.restore();

      // the score: which ones fell in
      for (let i = 0; i < 4; i++) {
        const x = iconX(i), done = i < 3 ? t - fell[i] : age, on = done >= 0, pop = 1 + 0.35 * Math.exp(-9 * Math.max(0, done)) * (on ? 1 : 0), L = LIDS[i], cy = i === 1 ? 0.1 : 0; ctx.save(); ctx.translate(x, iconY); ctx.scale(pop, pop); ctx.beginPath(); L.p.forEach(([a, b], j) => ctx[j ? 'lineTo' : 'moveTo'](a * 1.72 * iconS, (b + cy) * 1.72 * iconS)); ctx.closePath(); ctx.lineJoin = 'round'; ctx.lineWidth = 15 * K; ctx.strokeStyle = '#0d0f12'; ctx.stroke(); ctx.fillStyle = on && i < 3 ? '#5b616a' : L.col; ctx.fill(); ctx.lineWidth = 7 * K; ctx.strokeStyle = on && i < 3 ? '#9aa1ab' : '#ffffff'; ctx.stroke();
        if (on) { ctx.lineCap = 'round'; for (const [w, c] of [[25, '#0d0f12'], [15, i < 3 ? '#ff4136' : '#ffffff']]) { ctx.lineWidth = w * K; ctx.strokeStyle = c; ctx.beginPath(); if (i < 3) { ctx.moveTo(-0.6 * iconS, -0.6 * iconS); ctx.lineTo(0.6 * iconS, 0.6 * iconS); ctx.moveTo(0.6 * iconS, -0.6 * iconS); ctx.lineTo(-0.6 * iconS, 0.6 * iconS); } else { ctx.moveTo(-0.48 * iconS, 0.02 * iconS); ctx.lineTo(-0.12 * iconS, 0.42 * iconS); ctx.lineTo(0.55 * iconS, -0.45 * iconS); } ctx.stroke(); } }
        ctx.restore();
      }
      for (const w of words) { if (t < w.a || t > w.b) continue; const s = ease.back((t - w.a) / 0.32), a = clamp((t - w.a) / 0.1) * clamp((w.b - t) / 0.15), my = (w.laid[0].y + w.laid[w.laid.length - 1].y) / 2; ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, my); ctx.scale(s, s); ctx.translate(-W / 2, -my); w.laid.forEach((l, i) => extruded(ctx, l.text, W / 2, l.y, { size: l.size, color: l.color, depth: i ? 0.075 : 0.045, depthColor: rgba(shade(l.color, -0.62)), outline: 0.1, outlineColor: '#000000', spacing: 0.02 })); ctx.restore(); }
    },
  };
}
