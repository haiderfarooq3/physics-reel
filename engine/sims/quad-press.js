// quad-press: four press plates, each a quarter of a disc, sit in a round chamber. They slide out to the wall, which
// opens an X-shaped gap between them, then slam back in until the quarters meet. A ball still in the X when the seams
// close is caught and pressed flat; each one comes back as `spawn` balls of the next colour, thrown out of the seam
// ends into the ring of space around the shut plates. When the plates slam out again, the balls caught in front of
// them are pressed against the wall and crushed the same way, and their children are thrown into the opening X. The
// count multiplies at every press until the chamber holds `burstAt` balls and its wall gives way.
// Verlet circles with a spatial hash; each plate is a convex quarter disc moving on a fixed timetable; caught balls
// follow the squeeze exactly; fixed substeps, seeded randomness.
import { RNG } from '../core/rng.js';
import { rgba, hex, shade, mix, clamp, ease, ballSprite } from '../core/gfx.js';

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {};
  const rng = RNG(preset.seed ?? 1), fx = rng.fork(6);
  const K = Math.min(W, H) / 1080, SQ = Math.SQRT2, TAU = Math.PI * 2;
  const cx = W / 2, cy = H * (P.centerY ?? 0.445);
  const R = (P.ringRadius ?? 440) * K, RW = (P.ringWidth ?? 24) * K;
  const r = (P.ball ?? 12) * K, sub = P.substeps ?? 8, h = 1 / fps / sub;
  const Rp = (P.plate ?? 0.6) * R, e = (P.seam ?? 1.5) * K, SO = R - Rp; // plate radius, half seam when shut, plate travel
  const cols = pal.balls || ['#ffd166', '#2ee6a6', '#4cc9f0', '#9b7bff', '#ff4fa3', '#ff9e3d', '#9ef01a', '#ff4d4d'];
  const MAX = P.maxBalls ?? 7000, spawn = P.spawn ?? 3, B = P.burstAt ?? 800, capW = P.capture ?? 1.25;
  const X = new Float64Array(MAX), Y = new Float64Array(MAX), PX = new Float64Array(MAX), PY = new Float64Array(MAX);
  const GEN = new Int32Array(MAX), BORN = new Float64Array(MAX), CAP = new Int8Array(MAX), CA = new Float64Array(MAX), CQ = new Float64Array(MAX);
  let n = 0;
  const add = (x, y, vx, vy, gen, t0) => { if (n >= MAX) return -1; X[n] = x; Y[n] = y; PX[n] = x - vx * h; PY[n] = y - vy * h; GEN[n] = gen; BORN[n] = t0; CAP[n] = -1; return n++; };
  const kill = (i) => { n--; X[i] = X[n]; Y[i] = Y[n]; PX[i] = PX[n]; PY[i] = PY[n]; GEN[i] = GEN[n]; BORN[i] = BORN[n]; CAP[i] = CAP[n]; CA[i] = CA[n]; CQ[i] = CQ[n]; };

  // plates: axis u (right, down, left, up), edge normals m1 / m2 point into the plate (the plate is the quarter disc
  // q.m1 >= e, q.m2 >= e, |q| <= Rp around its own centre c + s u)
  const plates = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([ux, uy]) => { const vx = -uy, vy = ux; return { ux, uy, vx, vy, m1x: (ux - vx) / SQ, m1y: (uy - vy) / SQ, m2x: (ux + vx) / SQ, m2y: (uy + vy) / SQ, ox: cx, oy: cy }; });
  // seams: the two diagonals through the centre, half as wide as half(s)
  const seams = [[1 / SQ, -1 / SQ], [1 / SQ, 1 / SQ]].map(([dx, dy]) => ({ dx, dy, nx: -dy, ny: dx }));
  const half = (s) => e + s / SQ;
  // distance from the centre to plate k's arc in direction (wx, wy) when the plates sit s out
  const inner = (pl, wx, wy, s) => { const c = wx * pl.ux + wy * pl.uy; return s * c + Math.sqrt(Math.max(0, Rp * Rp - s * s * (1 - c * c))); };

  // press timetable: shut (closing slams in), hold, open (slams out against the wall), hold; quicker each cycle
  const cyc = []; {
    const D0 = P.interval ?? 3.2, dec = P.speedUp ?? 0.95, Dmin = P.minInterval ?? 2.2;
    let tS = P.firstClose ?? 1.3;
    const sA = clamp((capW * r - e) * SQ, 0, SO), uA = Math.cbrt(clamp(1 - sA / SO));
    const sB = clamp(SO - capW * 2 * r, 0, SO), uB = Math.cbrt(clamp(sB / SO));
    for (let k = 0; k < 300; k++) {
      const Dk = Math.max(Dmin, D0 * Math.pow(dec, k)), sp = clamp(Dk / D0, P.minMotion ?? 0.65, 1);
      const S = tS, C = S + (P.closeTime ?? 0.55) * sp, T = C + (P.holdTime ?? 0.24) * sp, F = T + (P.openTime ?? 0.7) * sp;
      cyc.push({ k, S, A: S + uA * (C - S), C, T, Bt: T + uB * (F - T), F, sA, sB });
      tS += Dk;
    }
  }
  let ci = 0;
  const sAt = (tt) => {
    while (ci < cyc.length - 1 && tt >= cyc[ci + 1].S) ci++;
    const c = cyc[ci];
    if (tt < c.S) return SO;
    if (tt < c.C) { const u = (tt - c.S) / (c.C - c.S); return SO * (1 - u * u * u); }
    if (tt < c.T) return 0;
    if (tt < c.F) { const u = (tt - c.T) / (c.F - c.T); return SO * u * u * u; }
    return SO;
  };

  // newborns are laid out on a hex grid, closest points first, so a fresh cluster starts with no overlaps
  const grid = []; { const s = 2.06 * r, m = 30; for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) { const gx = (i + (j & 1) * 0.5) * s, gy = j * s * 0.866; grid.push([gx, gy, Math.hypot(gx, gy), Math.atan2(gy, gx)]); } grid.sort((p, q) => p[2] - q[2] || p[3] - q[3]); }

  let t = 0, s = SO, count = 0, countAt = -9, climax = null, burst = false, burstAt = 0, pops = 0, nextEv = 0;
  for (const pl of plates) { pl.ox = cx + SO * pl.ux; pl.oy = cy + SO * pl.uy; } // the run starts with the plates out
  const events = [], curves = { count: [] }, flashes = [], shards = [], heat = [0, 0, 0, 0];
  for (let i = 0; i < (P.start ?? 1); i++) add(cx + fx.range(-20, 20) * K, cy + fx.range(-20, 20) * K, fx.range(-60, 60) * K, fx.range(-60, 60) * K, 0, -9);
  count = n;
  // the plan of every capture / pop in time order (built lazily from the timetable)
  const evq = []; for (const c of cyc) { evq.push([c.A, 'shut', c]); evq.push([c.C + 0.05, 'popShut', c]); evq.push([c.Bt, 'open', c]); evq.push([c.F + 0.05, 'popOpen', c]); }

  // spatial hash
  const cell = 2 * r, GW = Math.ceil(W / cell) + 2, GH = Math.ceil((H * 1.25) / cell) + 2;
  const head = new Int32Array(GW * GH), nxt = new Int32Array(MAX);

  function catchShut(c) { // balls still in the X when the seams are capW radii wide
    const hw0 = half(c.sA); let got = 0;
    for (let i = 0; i < n; i++) {
      if (CAP[i] >= 0) continue;
      const dx = X[i] - cx, dy = Y[i] - cy, rho = Math.hypot(dx, dy); if (rho > Rp + r * 0.6) continue;
      const q0 = dx * seams[0].nx + dy * seams[0].ny, q1 = dx * seams[1].nx + dy * seams[1].ny, j = Math.abs(q0) <= Math.abs(q1) ? 0 : 1, q = j ? q1 : q0;
      if (Math.abs(q) > hw0 + r * 0.35) continue;
      CAP[i] = j; CA[i] = dx * seams[j].dx + dy * seams[j].dy; CQ[i] = clamp(q, -hw0, hw0) / hw0; PX[i] = X[i]; PY[i] = Y[i]; got++;
    }
    c.gotShut = got; events.push({ t: +t.toFixed(4), type: 'bite', n: count, got, side: 'shut' });
  }
  function catchOpen(c) { // balls in front of a plate when the gap to the wall is capW diameters thick
    let got = 0;
    for (let i = 0; i < n; i++) {
      if (CAP[i] >= 0) continue;
      for (let k = 0; k < 4; k++) {
        const pl = plates[k], qx = X[i] - (cx + c.sB * pl.ux), qy = Y[i] - (cy + c.sB * pl.uy);
        if (qx * pl.m1x + qy * pl.m1y < e + r * 0.5 || qx * pl.m2x + qy * pl.m2y < e + r * 0.5 || Math.hypot(qx, qy) < Rp) continue;
        const dx = X[i] - cx, dy = Y[i] - cy, rho = Math.hypot(dx, dy) || 1, wx = dx / rho, wy = dy / rho, rin = inner(pl, wx, wy, c.sB);
        CAP[i] = 2 + k; CA[i] = Math.atan2(dy, dx); CQ[i] = clamp((rho - rin) / Math.max(1e-6, R - rin)); PX[i] = X[i]; PY[i] = Y[i]; got++;
        break;
      }
    }
    c.gotOpen = got; events.push({ t: +t.toFixed(4), type: 'bite', n: count, got, side: 'open' });
  }
  // lay N balls in a block around (ox, oy): rows across `depth` along (ax, ay), columns along (bx, by); velocity v along (ax, ay) + spread
  function spray(N, ox, oy, ax, ay, bx, by, depth, va, spread, gen) {
    const rows = Math.max(1, Math.floor(depth / (2.06 * r))), colsN = Math.ceil(N / rows);
    for (let k = 0; k < N; k++) {
      const row = k % rows, col = Math.floor(k / rows), cc = col - (colsN - 1) / 2, rr = row - (rows - 1) / 2;
      const x = ox + ax * rr * 2.06 * r + bx * cc * 2.06 * r + fx.range(-0.1, 0.1) * r, y = oy + ay * rr * 2.06 * r + by * cc * 2.06 * r + fx.range(-0.1, 0.1) * r;
      const vb = cc * spread * K + fx.range(-40, 40) * K;
      add(x, y, ax * va * K + bx * vb, ay * va * K + by * vb, gen, t);
    }
  }
  function popShut(c) { // seams shut: every caught ball becomes `spawn` balls, thrown out of its seam end into the ring
    const ends = [0, 0, 0, 0], genOf = [0, 0, 0, 0]; let got = 0;
    for (let i = n - 1; i >= 0; i--) if (CAP[i] === 0 || CAP[i] === 1) { const end = CAP[i] * 2 + (CA[i] >= 0 ? 0 : 1); ends[end]++; genOf[end] = Math.max(genOf[end], GEN[i] + 1); kill(i); got++; }
    if (!got) return;
    pops++;
    for (let end = 0; end < 4; end++) {
      if (!ends[end]) continue;
      const sm = seams[end >> 1], sg = end & 1 ? -1 : 1, dx = sm.dx * sg, dy = sm.dy * sg, N = Math.min(ends[end] * spawn, MAX - n);
      const ox = cx + dx * (Rp + SO * 0.5), oy = cy + dy * (Rp + SO * 0.5);
      spray(N, ox, oy, dx, dy, sm.nx, sm.ny, SO - 2.4 * r, P.throwOut ?? 120, P.spread ?? 70, genOf[end]);
      flashes.push({ x: cx + dx * Rp, y: cy + dy * Rp, t0: t, c: cols[genOf[end] % cols.length] });
    }
    count = n; countAt = t;
    events.push({ t: +t.toFixed(4), type: 'crush', n: count, got, gen: pops, side: 'shut', x: 0.5 });
    if (n >= B) doBurst();
  }
  function popOpen(c) { // plates out against the wall: the balls pressed in front of them come back in the X arms
    const arms = [0, 0, 0, 0], genOf = [0, 0, 0, 0]; let got = 0;
    for (let i = n - 1; i >= 0; i--) {
      if (CAP[i] < 2) continue;
      const pl = plates[CAP[i] - 2], wx = Math.cos(CA[i]), wy = Math.sin(CA[i]), side = wx * pl.vx + wy * pl.vy >= 0 ? 1 : -1;
      // the arm between this plate and its neighbour on that side: direction (u + side v) / sqrt 2
      const ax = (pl.ux + side * pl.vx) / SQ, ay = (pl.uy + side * pl.vy) / SQ;
      let arm = 0; for (let a = 0; a < 4; a++) { const ang = Math.PI / 4 + (a * Math.PI) / 2; if (Math.abs(Math.cos(ang) - ax) < 0.01 && Math.abs(Math.sin(ang) - ay) < 0.01) arm = a; }
      arms[arm]++; genOf[arm] = Math.max(genOf[arm], GEN[i] + 1); kill(i); got++;
    }
    if (!got) return;
    pops++;
    const hw = half(SO);
    for (let a = 0; a < 4; a++) {
      if (!arms[a]) continue;
      const ang = Math.PI / 4 + (a * Math.PI) / 2, dx = Math.cos(ang), dy = Math.sin(ang), N = Math.min(arms[a] * spawn, MAX - n);
      const ox = cx + dx * R * 0.62, oy = cy + dy * R * 0.62;
      spray(N, ox, oy, -dy, dx, -dx, -dy, 2 * hw - 2.4 * r, 0, P.spreadIn ?? 40, genOf[a]);
      for (let i = n - N; i < n; i++) { PX[i] += dx * (P.throwIn ?? 160) * K * h; PY[i] += dy * (P.throwIn ?? 160) * K * h; }
      flashes.push({ x: cx + dx * R * 0.9, y: cy + dy * R * 0.9, t0: t, c: cols[genOf[a] % cols.length] });
    }
    count = n; countAt = t;
    events.push({ t: +t.toFixed(4), type: 'crush', n: count, got, gen: pops, side: 'open', x: 0.5 });
    if (n >= B) doBurst();
  }
  function doBurst() {
    burst = true; burstAt = t;
    for (let i = 0; i < n; i++) CAP[i] = -1;
    for (const pl of plates) { pl.fall = { x: pl.ox, y: pl.oy, vx: pl.ux * 700 * K + fx.range(-80, 80) * K, vy: pl.uy * 700 * K - 300 * K, a: 0, w: fx.range(-2.5, 2.5) }; }
    const NS = 16; for (let k = 0; k < NS; k++) { const a0 = (k / NS) * TAU, a1 = ((k + 1) / NS) * TAU, am = (a0 + a1) / 2; shards.push({ a0: a0 - am, a1: a1 - am, x: cx + Math.cos(am) * (R + RW / 2), y: cy + Math.sin(am) * (R + RW / 2), vx: Math.cos(am) * fx.range(600, 1000) * K, vy: Math.sin(am) * fx.range(600, 1000) * K - 200 * K, rot: am, w: fx.range(-3, 3) }); }
    const n0 = n, extra = P.burstSplit ?? 2;
    for (let i = 0; i < n0; i++) { const dx = X[i] - cx, dy = Y[i] - cy, dl = Math.hypot(dx, dy) || 1; PX[i] -= (dx / dl) * fx.range(4, 12) * K; PY[i] -= (dy / dl) * fx.range(4, 12) * K; for (let k = 0; k < extra; k++) { const an = fx() * TAU; add(X[i] + Math.cos(an) * r * 1.2, Y[i] + Math.sin(an) * r * 1.2, (dx / dl) * fx.range(150, 500) * K + Math.cos(an) * 120 * K, (dy / dl) * fx.range(150, 500) * K + Math.sin(an) * 120 * K, GEN[i], t); } }
    count = n; countAt = t; climax = t; events.push({ t: +t.toFixed(4), type: 'climax', n });
  }

  // push a free ball out of plate pl (convex quarter disc); returns true when it touched
  function plateHit(i, pl) {
    const qx = X[i] - pl.ox, qy = Y[i] - pl.oy;
    const d1 = qx * pl.m1x + qy * pl.m1y - e, d2 = qx * pl.m2x + qy * pl.m2y - e;
    if (d1 < -r || d2 < -r) return false;
    const q = Math.hypot(qx, qy), d3 = Rp - q;
    if (d3 < -r) return false;
    if (d1 >= 0 && d2 >= 0 && d3 >= 0) { // inside: out through the nearest face
      if (d1 <= d2 && d1 <= d3) { X[i] -= pl.m1x * (d1 + r); Y[i] -= pl.m1y * (d1 + r); }
      else if (d2 <= d3) { X[i] -= pl.m2x * (d2 + r); Y[i] -= pl.m2y * (d2 + r); }
      else { const k = (d3 + r) / Math.max(q, 1e-9); X[i] += qx * k; Y[i] += qy * k; }
      return true;
    }
    if (d1 < 0 && d2 < 0) { // past both edges: the tip corner is the closest point
      const dd = Math.hypot(d1, d2); if (dd >= r) return false;
      const k = (r - dd) / dd; X[i] += (d1 * pl.m1x + d2 * pl.m2x) * k; Y[i] += (d1 * pl.m1y + d2 * pl.m2y) * k; return true;
    }
    const o1 = -d1, o2 = -d2, o3 = -d3;
    if (o1 >= o2 && o1 >= o3) { if (o1 < r) { X[i] -= pl.m1x * (r - o1); Y[i] -= pl.m1y * (r - o1); return true; } return false; }
    if (o2 >= o3) { if (o2 < r) { X[i] -= pl.m2x * (r - o2); Y[i] -= pl.m2y * (r - o2); return true; } return false; }
    if (o3 < r) { const k = (r - o3) / Math.max(q, 1e-9); X[i] += qx * k; Y[i] += qy * k; return true; }
    return false;
  }

  function substep() {
    t += h;
    if (!burst) { s = sAt(t); for (const pl of plates) { pl.ox = cx + s * pl.ux; pl.oy = cy + s * pl.uy; } }
    while (!burst && nextEv < evq.length && evq[nextEv][0] <= t) {
      const [, kind, c] = evq[nextEv++];
      if (kind === 'shut') catchShut(c); else if (kind === 'popShut') popShut(c); else if (kind === 'open') catchOpen(c); else popOpen(c);
    }
    const damp = P.damping ?? 0.9995, pull = (P.pull ?? 220) * K;
    for (let i = 0; i < n; i++) {
      if (CAP[i] >= 0) { // follow the squeeze exactly
        if (CAP[i] < 2) { const sm = seams[CAP[i]], hw = half(s), q = CQ[i] * Math.max(0, hw - r * 0.15); X[i] = PX[i] = cx + CA[i] * sm.dx + q * sm.nx; Y[i] = PY[i] = cy + CA[i] * sm.dy + q * sm.ny; }
        else { const pl = plates[CAP[i] - 2], wx = Math.cos(CA[i]), wy = Math.sin(CA[i]), rin = inner(pl, wx, wy, s), rho = rin + CQ[i] * Math.max(0, R - rin); X[i] = PX[i] = cx + wx * rho; Y[i] = PY[i] = cy + wy * rho; }
        continue;
      }
      const vx = (X[i] - PX[i]) * damp, vy = (Y[i] - PY[i]) * damp; PX[i] = X[i]; PY[i] = Y[i];
      let ax = 0, ay = 0;
      if (burst) ay = (P.fall ?? 2400) * K;
      else { const dx = cx - X[i], dy = cy - Y[i], dl = Math.hypot(dx, dy) || 1; ax = (dx / dl) * pull; ay = (dy / dl) * pull; }
      X[i] += vx + ax * h * h; Y[i] += vy + ay * h * h;
    }
    const bo = P.bounce ?? 0.55, lim = R - r, tapV = (P.tapSpeed ?? 2.5) * K;
    for (let it = 0; it < (P.iterations ?? 2); it++) {
      head.fill(-1);
      for (let i = 0; i < n; i++) { if (CAP[i] >= 0) { nxt[i] = -2; continue; } const gxI = Math.floor(X[i] / cell) + 1, gyI = Math.floor(Y[i] / cell) + 1; if (gxI < 0 || gyI < 0 || gxI >= GW || gyI >= GH) { nxt[i] = -2; continue; } const c = gyI * GW + gxI; nxt[i] = head[c]; head[c] = i; }
      const d2min = 4 * r * r;
      for (let i = 0; i < n; i++) {
        if (nxt[i] === -2) continue;
        const gxI = Math.floor(X[i] / cell) + 1, gyI = Math.floor(Y[i] / cell) + 1;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          const qx = gxI + ox, qy = gyI + oy; if (qx < 0 || qy < 0 || qx >= GW || qy >= GH) continue;
          for (let j = head[qy * GW + qx]; j >= 0; j = nxt[j]) {
            if (j <= i) continue;
            const dx = X[j] - X[i], dy = Y[j] - Y[i], d2 = dx * dx + dy * dy;
            if (d2 < d2min && d2 > 1e-12) { const d = Math.sqrt(d2), push = ((2 * r - d) * 0.5) / d; X[i] -= dx * push; Y[i] -= dy * push; X[j] += dx * push; Y[j] += dy * push; }
          }
        }
      }
      if (!burst) {
        for (let i = 0; i < n; i++) {
          if (CAP[i] >= 0) continue;
          for (const pl of plates) plateHit(i, pl);
          const dx = X[i] - cx, dy = Y[i] - cy, d = Math.hypot(dx, dy);
          if (d > lim) {
            const nx = dx / d, ny = dy / d, vx = X[i] - PX[i], vy = Y[i] - PY[i], vn = vx * nx + vy * ny;
            X[i] = cx + nx * lim; Y[i] = cy + ny * lim;
            if (vn > 0) { PX[i] = X[i] - (vx - (1 + bo) * vn * nx); PY[i] = Y[i] - (vy - (1 + bo) * vn * ny); if (it === 0 && vn > tapV && fx() < 0.35) events.push({ t: +t.toFixed(4), type: 'tap', x: +(X[i] / W).toFixed(2) }); }
          }
        }
      } else {
        for (let i = 0; i < n; i++) { if (X[i] < r) X[i] = r + fx() * r * 0.4; if (X[i] > W - r) X[i] = W - r - fx() * r * 0.4; if (Y[i] > H - r) { Y[i] = H - r; const vx = X[i] - PX[i]; PX[i] = X[i] - vx * 0.7; } }
      }
    }
  }

  let sprites = null;
  // the outline of plate pl when its centre sits at (ox, oy)
  function platePath(ctx, pl, ox, oy, rot = 0) {
    const q = Math.sqrt(Math.max(0, Rp * Rp - e * e)), c = Math.cos(rot), sn = Math.sin(rot);
    const tf = (lx, ly) => [ox + c * lx - sn * ly, oy + sn * lx + c * ly];
    const tip = tf(SQ * e * pl.ux, SQ * e * pl.uy), p1 = tf(e * pl.m1x + q * pl.m2x, e * pl.m1y + q * pl.m2y), au = Math.atan2(pl.uy, pl.ux) + rot;
    ctx.beginPath(); ctx.moveTo(tip[0], tip[1]); ctx.lineTo(p1[0], p1[1]);
    const a1 = Math.atan2(p1[1] - oy, p1[0] - ox), p2l = [e * pl.m2x + q * pl.m1x, e * pl.m2y + q * pl.m1y], p2 = tf(p2l[0], p2l[1]), a2 = Math.atan2(p2[1] - oy, p2[0] - ox);
    // sweep through the axis direction
    const dA = ((a1 - au + 3 * Math.PI) % TAU) - Math.PI;
    ctx.arc(ox, oy, Rp, a1, a2, dA > 0);
    ctx.closePath();
    return { tip, p1, p2, au };
  }
  return {
    get t() { return t; }, get count() { return count; }, get countAt() { return countAt; }, get climax() { return climax; },
    events, curves,
    step() {
      for (let i = 0; i < sub; i++) substep();
      for (const sh of shards) { sh.x += sh.vx / fps; sh.y += sh.vy / fps; sh.vy += (1600 * K) / fps; sh.rot += sh.w / fps; }
      if (burst) for (const pl of plates) { const f = pl.fall; f.x += f.vx / fps; f.y += f.vy / fps; f.vy += (1800 * K) / fps; f.a += f.w / fps; }
      for (let i = flashes.length - 1; i >= 0; i--) if (t - flashes[i].t0 > 0.5) flashes.splice(i, 1);
      // plate edges heat up while they squeeze something
      for (let k = 0; k < 4; k++) { let hot = 0; for (let i = 0; i < n; i++) if (CAP[i] >= 0) { hot = 1; break; } heat[k] = Math.max(0, heat[k] * 0.86 + (hot && !burst ? 0.14 : 0)); }
      curves.count.push(count);
    },
    checksum() { let sx = 0, sy = 0; for (let i = 0; i < n; i++) { sx += X[i] * (1 + (i % 7)); sy += Y[i] * (1 + (i % 5)); } return `${n}|${sx.toFixed(4)}|${sy.toFixed(4)}|${t.toFixed(6)}`; },
    draw(ctx, { t: now }) {
      if (!sprites) sprites = cols.map((c) => ballSprite(r, c, pal.ballStyle || 'glossy'));
      const press = clamp((n - B * 0.5) / (B * 0.5)), ring = pal.ring || '#2a3348', rim = pal.rim || '#4cc9f0', hot = pal.hot || '#ff5a3d';
      const jit = !burst && press > 0.6 ? (press - 0.6) * 6 * K * Math.sin(now * 90) : 0;
      if (!burst) { // chamber floor
        const g = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R);
        g.addColorStop(0, rgba(pal.floor || '#0e1628', 0.95)); g.addColorStop(1, rgba(shade(pal.floor || '#0e1628', -0.4), 0.95));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx + jit, cy, R, 0, TAU); ctx.fill();
      }
      const sw = sprites[0].width / 2;
      for (let i = 0; i < n; i++) {
        if (CAP[i] >= 0) continue;
        const age = now - BORN[i], k = age < 0.25 ? 0.4 + 0.6 * ease.back(age / 0.25) : 1, sp = sprites[GEN[i] % cols.length];
        if (k === 1) ctx.drawImage(sp, X[i] - sw, Y[i] - sw); else ctx.drawImage(sp, X[i] - sw * k, Y[i] - sw * k, sw * 2 * k, sw * 2 * k);
      }
      const drawCaught = () => {
        const cSh = cyc[ci], kSh = clamp((half(s) - e) / Math.max(1e-6, half(cSh.sA) - e)), kOp = clamp((SO - s) / Math.max(1e-6, SO - cSh.sB));
        for (let i = 0; i < n; i++) {
          if (CAP[i] < 0) continue;
          let k, rot;
          if (CAP[i] < 2) { k = kSh; const sm = seams[CAP[i]]; rot = Math.atan2(sm.dy, sm.dx); }
          else { k = kOp; rot = CA[i] + Math.PI / 2; }
          const sx = 1 + 0.5 * (1 - k), sy = Math.max(0.14, k);
          ctx.save(); ctx.translate(X[i], Y[i]); ctx.rotate(rot); ctx.scale(sx, sy); ctx.drawImage(sprites[GEN[i] % cols.length], -sw, -sw); ctx.restore();
          if (k < 0.97) { ctx.fillStyle = rgba('#fff6e0', 0.75 * (1 - k)); ctx.beginPath(); ctx.ellipse(X[i], Y[i], r * sx, r * sy, rot, 0, TAU); ctx.fill(); }
        }
      };
      // the plates: dark steel quarters with an amber edge strip and bolts; the strip glows while they squeeze
      const plate = pal.plate || '#39415a', edge = pal.edge || '#ffb703';
      for (let k = 0; k < 4; k++) {
        const pl = plates[k];
        let ox = pl.ox + jit, oy = pl.oy, rot = 0;
        if (burst) { ox = pl.fall.x; oy = pl.fall.y; rot = pl.fall.a; if (oy - Rp > H * 1.1) continue; }
        const { tip, p1, p2, au } = platePath(ctx, pl, ox, oy, rot);
        const g = ctx.createLinearGradient(tip[0], tip[1], ox + Math.cos(au) * Rp, oy + Math.sin(au) * Rp);
        g.addColorStop(0, rgba(shade(plate, 0.22))); g.addColorStop(1, rgba(shade(plate, -0.28)));
        ctx.fillStyle = g; ctx.fill();
        ctx.lineJoin = 'round'; ctx.lineWidth = 3 * K; ctx.strokeStyle = rgba(shade(plate, 0.5), 0.7); ctx.stroke();
        const hk = burst ? 0 : clamp(heat[k]), ec = mix(edge, hot, hk);
        ctx.save(); ctx.lineCap = 'round'; ctx.lineWidth = 6 * K; ctx.strokeStyle = rgba(ec, 0.95);
        if (hk > 0.05) { ctx.shadowColor = rgba(hot, 0.9); ctx.shadowBlur = 18 * K * hk; }
        const inset = 9 * K, ux = Math.cos(au), uy = Math.sin(au);
        for (const p of [p1, p2]) { const ex = p[0] - tip[0], ey = p[1] - tip[1], el = Math.hypot(ex, ey) || 1, nx = -ey / el, ny = ex / el, sg = nx * ux + ny * uy > 0 ? 1 : -1; ctx.beginPath(); ctx.moveTo(tip[0] + ux * inset * 1.8 + nx * sg * inset, tip[1] + uy * inset * 1.8 + ny * sg * inset); ctx.lineTo(p[0] - (ex / el) * inset * 1.6 + nx * sg * inset, p[1] - (ey / el) * inset * 1.6 + ny * sg * inset); ctx.stroke(); }
        ctx.restore();
        ctx.fillStyle = rgba(shade(plate, -0.45));
        for (const da of [-0.42, 0, 0.42]) { const bx = ox + Math.cos(au + da) * Rp * 0.8, by = oy + Math.sin(au + da) * Rp * 0.8; ctx.beginPath(); ctx.arc(bx, by, 7 * K, 0, TAU); ctx.fill(); ctx.fillStyle = rgba(shade(plate, 0.35), 0.8); ctx.beginPath(); ctx.arc(bx - 1.5 * K, by - 1.5 * K, 3 * K, 0, TAU); ctx.fill(); ctx.fillStyle = rgba(shade(plate, -0.45)); }
      }
      // caught balls sit in the seams / against the wall on top of the plates: flattened and glowing white-hot
      if (!burst) drawCaught();
      // the chamber wall: a thick dark ring with a lit inner rim and ticks; it heats up as the chamber fills
      if (!burst) {
        const rc = mix(ring, hot, press * press * 0.6), rimc = mix(rim, hot, press * press);
        ctx.lineWidth = RW; ctx.strokeStyle = rgba(rc); ctx.beginPath(); ctx.arc(cx + jit, cy, R + RW / 2, 0, TAU); ctx.stroke();
        ctx.lineWidth = 2 * K; ctx.strokeStyle = rgba(shade(rc, 0.35), 0.8); ctx.beginPath(); ctx.arc(cx + jit, cy, R + RW, 0, TAU); ctx.stroke();
        ctx.save(); ctx.shadowColor = rgba(rimc, 0.9); ctx.shadowBlur = 16 * K; ctx.lineWidth = 4 * K; ctx.strokeStyle = rgba(rimc); ctx.beginPath(); ctx.arc(cx + jit, cy, R + 1 * K, 0, TAU); ctx.stroke(); ctx.restore();
        ctx.strokeStyle = rgba(shade(rc, 0.45), 0.75); ctx.lineWidth = 2.5 * K;
        for (let k = 0; k < 60; k++) { const a = (k / 60) * TAU, l = k % 5 ? 0.35 : 0.7; ctx.beginPath(); ctx.moveTo(cx + jit + Math.cos(a) * (R + RW * 0.2), cy + Math.sin(a) * (R + RW * 0.2)); ctx.lineTo(cx + jit + Math.cos(a) * (R + RW * (0.2 + l)), cy + Math.sin(a) * (R + RW * (0.2 + l))); ctx.stroke(); }
      } else {
        const age = now - burstAt, k = clamp(1 - age / 1.8);
        if (k > 0) { ctx.save(); ctx.lineCap = 'round'; ctx.lineWidth = RW * 0.8; ctx.strokeStyle = rgba(mix(ring, hot, 0.6), k); for (const sh of shards) { ctx.beginPath(); ctx.arc(sh.x - Math.cos(sh.rot) * (R + RW / 2), sh.y - Math.sin(sh.rot) * (R + RW / 2), R + RW / 2, sh.rot + sh.a0, sh.rot + sh.a1); ctx.stroke(); } ctx.restore(); }
        if (age < 0.9) { ctx.strokeStyle = rgba('#ffffff', 0.8 * (1 - age / 0.9)); ctx.lineWidth = 14 * K * (1 - age / 0.9) + 1; ctx.beginPath(); ctx.arc(cx, cy, R * (1 + 1.4 * ease.out(age / 0.9)), 0, TAU); ctx.stroke(); }
      }
      for (const f of flashes) {
        const k = (now - f.t0) / 0.5; if (k < 0 || k > 1) continue;
        const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 95 * K); g.addColorStop(0, rgba('#ffffff', 0.85 * (1 - k))); g.addColorStop(0.4, rgba(f.c, 0.5 * (1 - k))); g.addColorStop(1, rgba(f.c, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, 95 * K, 0, TAU); ctx.fill();
        ctx.strokeStyle = rgba(shade(f.c, 0.35), 1 - k); ctx.lineWidth = 5 * K * (1 - k) + 1; ctx.beginPath(); ctx.arc(f.x, f.y, (24 + 150 * ease.out(k)) * K, 0, TAU); ctx.stroke();
      }
    },
  };
}
