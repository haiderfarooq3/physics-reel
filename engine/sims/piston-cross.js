// piston-cross: four pistons stand on the walls of a round chamber, one at each side. They strike in pairs: the left
// and right pistons slam into the middle and meet, pull back, then the top and bottom pair does the same. A ball still
// between the two heads when they close is pressed flat and comes back as `spawn` balls of the next colour, squirted
// out of the ends of the heads. Between strikes a soft pull draws the balls back to the middle, so every strike finds
// more of them. At `burstAt` balls the chamber wall gives way, the pistons spin off and every ball blasts outward.
// Verlet circles with a spatial hash; the pistons are axis-aligned boxes (head + rod) moving on a fixed timetable;
// caught balls follow the squeeze exactly; fixed substeps, seeded randomness.
import { RNG } from '../core/rng.js';
import { rgba, shade, mix, clamp, ease, ballSprite } from '../core/gfx.js';

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {};
  const rng = RNG(preset.seed ?? 1), fx = rng.fork(7);
  const K = Math.min(W, H) / 1080, TAU = Math.PI * 2;
  const cx = W / 2, cy = H * (P.centerY ?? 0.445);
  const R = (P.ringRadius ?? 440) * K, RW = (P.ringWidth ?? 14) * K;
  const r = (P.ball ?? 10) * K, sub = P.substeps ?? 8, h = 1 / fps / sub;
  const HL = (P.headLength ?? 0.62) * R / 2, HT = (P.headThick ?? 34) * K / 2, RODW = (P.rodWidth ?? 30) * K / 2;
  const REST = (P.rest ?? 0.62) * R, GAP = (P.gap ?? 1.2) * K; // face distance from the centre at rest / when shut
  const cols = pal.balls || ['#ff5d73', '#ffb347', '#ffe66d', '#7bf1a8', '#45d7f5', '#7b8cff', '#d77bff', '#ff7bd5'];
  const MAX = P.maxBalls ?? 9000, spawn = P.spawn ?? 2, B = P.burstAt ?? 3000, capW = P.capture ?? 1.3;
  const X = new Float64Array(MAX), Y = new Float64Array(MAX), PX = new Float64Array(MAX), PY = new Float64Array(MAX);
  const GEN = new Int32Array(MAX), BORN = new Float64Array(MAX), CAP = new Int8Array(MAX), CQ = new Float64Array(MAX), CP = new Float64Array(MAX);
  let n = 0;
  const add = (x, y, vx, vy, gen, t0) => { if (n >= MAX) return -1; X[n] = x; Y[n] = y; PX[n] = x - vx * h; PY[n] = y - vy * h; GEN[n] = gen; BORN[n] = t0; CAP[n] = -1; return n++; };
  const kill = (i) => { n--; X[i] = X[n]; Y[i] = Y[n]; PX[i] = PX[n]; PY[i] = PY[n]; GEN[i] = GEN[n]; BORN[i] = BORN[n]; CAP[i] = CAP[n]; CQ[i] = CQ[n]; CP[i] = CP[n]; };

  // pistons 0 right, 1 down, 2 left, 3 up; pair 0 = left/right (axis x), pair 1 = up/down (axis y)
  const pist = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([ux, uy], k) => ({ ux, uy, pair: k % 2, f: REST }));

  // timetable: pairs take turns; strike = slam in (closeTime), hold, pull back (openTime); quicker each strike
  const cyc = []; {
    const D0 = P.interval ?? 1.6, dec = P.speedUp ?? 0.97, Dmin = P.minInterval ?? 1.05;
    let tS = P.firstStrike ?? 1.0;
    const fA = Math.max(capW * r + GAP, (P.captureAt ?? 0) * R), uA = Math.cbrt(clamp(1 - (fA - GAP) / (REST - GAP)));
    for (let k = 0; k < 400; k++) {
      const Dk = Math.max(Dmin, D0 * Math.pow(dec, k)), sp = clamp(Dk / D0, P.minMotion ?? 0.7, 1);
      const S = tS, C = S + (P.closeTime ?? 0.32) * sp, T = C + (P.holdTime ?? 0.14) * sp, F = T + (P.openTime ?? 0.45) * sp;
      cyc.push({ k, pair: k % 2, S, A: S + uA * (C - S), C, T, F, fA });
      tS += Dk;
    }
  }
  const ci = [0, 0];
  const fAt = (pair, tt) => { // face distance of the pair at time tt
    const list = ci; let i = list[pair];
    while (i + 2 < cyc.length && tt >= cyc[i + 2].S) i += 2;
    if (cyc[i].pair !== pair) i++;
    list[pair] = i; const c = cyc[i];
    if (tt < c.S || tt >= c.F) return REST;
    if (tt < c.C) { const u = (tt - c.S) / (c.C - c.S); return REST - (REST - GAP) * u * u * u; }
    if (tt < c.T) return GAP;
    const u = (tt - c.T) / (c.F - c.T); return GAP + (REST - GAP) * (1 - (1 - u) * (1 - u));
  };

  let t = 0, count = 0, countAt = -9, climax = null, burst = false, burstAt = 0, pops = 0, nextEv = 0;
  const events = [], curves = { count: [] }, flashes = [], shards = [], heat = [0, 0];
  for (let i = 0; i < (P.start ?? 2); i++) add(cx + fx.range(-30, 30) * K, cy + fx.range(-30, 30) * K, fx.range(-80, 80) * K, fx.range(-80, 80) * K, 0, -9);
  count = n;
  const evq = []; for (const c of cyc) { evq.push([c.A, 'catch', c]); evq.push([c.C + 0.04, 'pop', c]); }

  const cell = 2 * r, GW = Math.ceil(W / cell) + 2, GH = Math.ceil(H / cell) + 2;
  const head = new Int32Array(GW * GH), nxt = new Int32Array(MAX);

  // the pair's axis: along (ax, ay); across (bx, by)
  const axisOf = (pair) => (pair === 0 ? [1, 0, 0, 1] : [0, 1, -1, 0]);
  function doCatch(c) {
    const [ax, ay, bx, by] = axisOf(c.pair); let got = 0;
    for (let i = 0; i < n; i++) {
      if (CAP[i] >= 0) continue;
      const dx = X[i] - cx, dy = Y[i] - cy, q = dx * ax + dy * ay, p = dx * bx + dy * by;
      if (Math.abs(p) > HL - r * 0.3 || Math.abs(q) > c.fA + r * 0.2) continue;
      CAP[i] = c.pair; CQ[i] = clamp(q / c.fA, -1, 1); CP[i] = p; PX[i] = X[i]; PY[i] = Y[i]; got++;
    }
    c.got = got; events.push({ t: +t.toFixed(4), type: 'bite', n: count, got, side: c.pair ? 'v' : 'h' });
  }
  function doPop(c) {
    const [ax, ay, bx, by] = axisOf(c.pair), ends = [0, 0], genOf = [0, 0]; let got = 0;
    for (let i = n - 1; i >= 0; i--) if (CAP[i] === c.pair) { const e = CP[i] >= 0 ? 0 : 1; ends[e]++; genOf[e] = Math.max(genOf[e], GEN[i] + 1); kill(i); got++; }
    if (!got) return;
    pops++;
    for (let e = 0; e < 2; e++) {
      if (!ends[e]) continue;
      const sg = e ? -1 : 1, N = Math.min(ends[e] * spawn, MAX - n), rows = Math.max(1, Math.floor((2 * HT) / (2.06 * r))), colsN = Math.ceil(N / rows);
      const ox = cx + bx * sg * (HL + r * 1.6), oy = cy + by * sg * (HL + r * 1.6);
      for (let k = 0; k < N; k++) {
        const row = k % rows, col = Math.floor(k / rows), rr = row - (rows - 1) / 2;
        const x = ox + ax * rr * 2.06 * r + bx * sg * col * 2.06 * r, y = oy + ay * rr * 2.06 * r + by * sg * col * 2.06 * r;
        const v = (P.throwOut ?? 260) * K + fx.range(-40, 40) * K, s2 = fx.range(-1, 1) * (P.spread ?? 90) * K;
        add(x, y, bx * sg * v + ax * s2, by * sg * v + ay * s2, genOf[e], t);
      }
      flashes.push({ x: cx + bx * sg * HL, y: cy + by * sg * HL, t0: t, c: cols[genOf[e] % cols.length] });
    }
    heat[c.pair] = 1;
    count = n; countAt = t;
    events.push({ t: +t.toFixed(4), type: 'crush', n: count, got, gen: pops, side: c.pair ? 'v' : 'h', x: 0.5 });
    if (n >= B) doBurst();
  }
  function doBurst() {
    burst = true; burstAt = t;
    for (let i = 0; i < n; i++) CAP[i] = -1;
    for (const ps of pist) ps.fly = { x: cx + ps.ux * (ps.f + HT), y: cy + ps.uy * (ps.f + HT), vx: ps.ux * 900 * K + fx.range(-200, 200) * K, vy: ps.uy * 900 * K + fx.range(-200, 200) * K, a: 0, w: fx.range(-4, 4) };
    const NS = 18; for (let k = 0; k < NS; k++) { const a0 = (k / NS) * TAU, a1 = ((k + 1) / NS) * TAU, am = (a0 + a1) / 2; shards.push({ a0: a0 - am, a1: a1 - am, x: cx, y: cy, vx: Math.cos(am) * fx.range(500, 900) * K, vy: Math.sin(am) * fx.range(500, 900) * K, rot: am, w: fx.range(-2, 2) }); }
    for (let i = 0; i < n; i++) { const dx = X[i] - cx, dy = Y[i] - cy, dl = Math.hypot(dx, dy) || 1, v = fx.range(500, 1700) * K * (0.4 + dl / R); PX[i] = X[i] - (dx / dl) * v * h; PY[i] = Y[i] - (dy / dl) * v * h; }
    count = n; countAt = t; climax = t; events.push({ t: +t.toFixed(4), type: 'climax', n });
  }

  // boxes of piston ps (head + rod) in world space: [x0, y0, x1, y1]
  function boxes(ps) {
    const f = ps.f, out = [];
    const hx0 = f, hx1 = f + 2 * HT, rx0 = f + 2 * HT, rx1 = R + RW;
    const mk = (a0, a1, w) => { if (ps.ux) { const xa = cx + ps.ux * a0, xb = cx + ps.ux * a1; return [Math.min(xa, xb), cy - w, Math.max(xa, xb), cy + w]; } const ya = cy + ps.uy * a0, yb = cy + ps.uy * a1; return [cx - w, Math.min(ya, yb), cx + w, Math.max(ya, yb)]; };
    out.push(mk(hx0, hx1, HL)); out.push(mk(rx0, rx1, RODW));
    return out;
  }
  function boxHit(i, b) {
    const qx = clamp(X[i], b[0], b[2]), qy = clamp(Y[i], b[1], b[3]), dx = X[i] - qx, dy = Y[i] - qy, d2 = dx * dx + dy * dy;
    if (d2 >= r * r) return;
    if (d2 > 1e-12) { const d = Math.sqrt(d2), k = (r - d) / d; X[i] += dx * k; Y[i] += dy * k; return; }
    const l = X[i] - b[0], rr = b[2] - X[i], u = Y[i] - b[1], dd = b[3] - Y[i], m = Math.min(l, rr, u, dd);
    if (m === l) X[i] = b[0] - r; else if (m === rr) X[i] = b[2] + r; else if (m === u) Y[i] = b[1] - r; else Y[i] = b[3] + r;
  }

  function substep() {
    t += h;
    if (!burst) { const f0 = fAt(0, t), f1 = fAt(1, t); pist[0].f = pist[2].f = f0; pist[1].f = pist[3].f = f1; }
    while (!burst && nextEv < evq.length && evq[nextEv][0] <= t) { const [, kind, c] = evq[nextEv++]; if (kind === 'catch') doCatch(c); else doPop(c); }
    const damp = burst ? 0.997 : P.damping ?? 0.9993, pull = (P.pull ?? 380) * K;
    for (let i = 0; i < n; i++) {
      if (CAP[i] >= 0) { const [ax, ay, bx, by] = axisOf(CAP[i]), f = pist[CAP[i]].f, q = CQ[i] * Math.max(0, f - r * 0.1); X[i] = PX[i] = cx + ax * q + bx * CP[i]; Y[i] = PY[i] = cy + ay * q + by * CP[i]; continue; }
      const vx = (X[i] - PX[i]) * damp, vy = (Y[i] - PY[i]) * damp; PX[i] = X[i]; PY[i] = Y[i];
      let ax = 0, ay = 0;
      if (!burst) { const dx = cx - X[i], dy = cy - Y[i], dl = Math.hypot(dx, dy) || 1; ax = (dx / dl) * pull; ay = (dy / dl) * pull; }
      X[i] += vx + ax * h * h; Y[i] += vy + ay * h * h;
    }
    if (burst) return;
    const bo = P.bounce ?? 0.5, lim = R - r, tapV = (P.tapSpeed ?? 3) * K;
    const bx = pist.flatMap(boxes);
    for (let it = 0; it < (P.iterations ?? 2); it++) {
      head.fill(-1);
      for (let i = 0; i < n; i++) { if (CAP[i] >= 0) { nxt[i] = -2; continue; } const gx = Math.floor(X[i] / cell) + 1, gy = Math.floor(Y[i] / cell) + 1; if (gx < 0 || gy < 0 || gx >= GW || gy >= GH) { nxt[i] = -2; continue; } const c = gy * GW + gx; nxt[i] = head[c]; head[c] = i; }
      const d2min = 4 * r * r;
      for (let i = 0; i < n; i++) {
        if (nxt[i] === -2) continue;
        const gx = Math.floor(X[i] / cell) + 1, gy = Math.floor(Y[i] / cell) + 1;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          const qx = gx + ox, qy = gy + oy; if (qx < 0 || qy < 0 || qx >= GW || qy >= GH) continue;
          for (let j = head[qy * GW + qx]; j >= 0; j = nxt[j]) {
            if (j <= i) continue;
            const dx = X[j] - X[i], dy = Y[j] - Y[i], d2 = dx * dx + dy * dy;
            if (d2 < d2min && d2 > 1e-12) { const d = Math.sqrt(d2), push = ((2 * r - d) * 0.5) / d; X[i] -= dx * push; Y[i] -= dy * push; X[j] += dx * push; Y[j] += dy * push; }
          }
        }
      }
      for (let i = 0; i < n; i++) {
        if (CAP[i] >= 0) continue;
        for (const b of bx) boxHit(i, b);
        const dx = X[i] - cx, dy = Y[i] - cy, d = Math.hypot(dx, dy);
        if (d > lim) {
          const nx = dx / d, ny = dy / d, vx = X[i] - PX[i], vy = Y[i] - PY[i], vn = vx * nx + vy * ny;
          X[i] = cx + nx * lim; Y[i] = cy + ny * lim;
          if (vn > 0) { PX[i] = X[i] - (vx - (1 + bo) * vn * nx); PY[i] = Y[i] - (vy - (1 + bo) * vn * ny); if (it === 0 && vn > tapV && fx() < 0.3) events.push({ t: +t.toFixed(4), type: 'tap', x: +(X[i] / W).toFixed(2) }); }
        }
      }
    }
  }

  let sprites = null;
  function drawPiston(ctx, ps, ox, oy, rot, jit) {
    const steel = pal.steel || '#8d97ad', stripe = pal.stripe || '#3df2c0', dark = pal.dark || '#141824';
    ctx.save(); ctx.translate(ox + jit, oy); ctx.rotate(rot);
    // local frame: +x points from the centre out to the wall; the head face sits at x = 0
    const rodLen = burst ? R * 0.5 : R + RW - ps.f - 2 * HT;
    let g = ctx.createLinearGradient(0, -RODW, 0, RODW); g.addColorStop(0, rgba(shade(steel, 0.45))); g.addColorStop(0.5, rgba(shade(steel, -0.1))); g.addColorStop(1, rgba(shade(steel, -0.45)));
    ctx.fillStyle = g; ctx.fillRect(2 * HT, -RODW, rodLen, 2 * RODW);
    ctx.fillStyle = rgba(dark, 0.5); for (let k = 1; k < 4; k++) ctx.fillRect(2 * HT + rodLen * k / 4, -RODW, 3 * K, 2 * RODW);
    g = ctx.createLinearGradient(0, 0, 2 * HT, 0); g.addColorStop(0, rgba(shade(steel, 0.35))); g.addColorStop(1, rgba(shade(steel, -0.35)));
    ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(0, -HL, 2 * HT, 2 * HL, 5 * K); ctx.fill();
    ctx.lineWidth = 2 * K; ctx.strokeStyle = rgba(shade(steel, 0.6), 0.8); ctx.stroke();
    // a glowing strip along the face that heats up on a hit, plus chevrons on the back of the head
    const hk = burst ? 0 : clamp(heat[ps.pair]), sc = mix(stripe, pal.hot || '#ff4d6d', hk);
    ctx.save(); ctx.shadowColor = rgba(sc, 0.9); ctx.shadowBlur = (8 + 18 * hk) * K; ctx.fillStyle = rgba(sc); ctx.fillRect(1.5 * K, -HL + 6 * K, 5 * K, 2 * HL - 12 * K); ctx.restore();
    ctx.fillStyle = rgba(dark, 0.75);
    for (let y = -HL + 14 * K; y < HL - 14 * K; y += 26 * K) { ctx.beginPath(); ctx.moveTo(2 * HT - 4 * K, y); ctx.lineTo(2 * HT - 14 * K, y + 9 * K); ctx.lineTo(2 * HT - 4 * K, y + 18 * K); ctx.lineTo(2 * HT - 9 * K, y + 9 * K); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
  return {
    get t() { return t; }, get count() { return count; }, get countAt() { return countAt; }, get climax() { return climax; },
    events, curves,
    step() {
      for (let i = 0; i < sub; i++) substep();
      for (const sh of shards) { sh.x += sh.vx / fps; sh.y += sh.vy / fps; sh.rot += sh.w / fps; }
      if (burst) for (const ps of pist) { const f = ps.fly; f.x += f.vx / fps; f.y += f.vy / fps; f.a += f.w / fps; }
      for (let i = flashes.length - 1; i >= 0; i--) if (t - flashes[i].t0 > 0.45) flashes.splice(i, 1);
      heat[0] *= 0.88; heat[1] *= 0.88;
      curves.count.push(count);
    },
    checksum() { let sx = 0, sy = 0; for (let i = 0; i < n; i++) { sx += X[i] * (1 + (i % 7)); sy += Y[i] * (1 + (i % 5)); } return `${n}|${sx.toFixed(4)}|${sy.toFixed(4)}|${t.toFixed(6)}`; },
    draw(ctx, { t: now }) {
      if (!sprites) sprites = cols.map((c) => ballSprite(r, c, pal.ballStyle || 'glossy'));
      const press = clamp((n - B * 0.5) / (B * 0.5)), ring = pal.ring || '#e9eefc', hot = pal.hot || '#ff4d6d';
      const jit = !burst && press > 0.6 ? (press - 0.6) * 6 * K * Math.sin(now * 90) : 0;
      if (!burst) { const g = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R); g.addColorStop(0, rgba(pal.floor || '#0b0f1c', 0.9)); g.addColorStop(1, rgba(shade(pal.floor || '#0b0f1c', -0.5), 0.9)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx + jit, cy, R, 0, TAU); ctx.fill(); }
      const sw = sprites[0].width / 2;
      for (let i = 0; i < n; i++) {
        if (CAP[i] >= 0) continue;
        if (burst && (X[i] < -sw || X[i] > W + sw || Y[i] < -sw || Y[i] > H + sw)) continue;
        const age = now - BORN[i], k = age < 0.22 ? 0.4 + 0.6 * ease.back(age / 0.22) : 1, sp = sprites[GEN[i] % cols.length];
        if (burst) { const vx = X[i] - PX[i], vy = Y[i] - PY[i], v = Math.hypot(vx, vy) * sub; if (v > r * 1.2) { ctx.strokeStyle = rgba(cols[GEN[i] % cols.length], 0.55); ctx.lineWidth = r * 1.3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(X[i], Y[i]); ctx.lineTo(X[i] - vx * sub * 1.6, Y[i] - vy * sub * 1.6); ctx.stroke(); } }
        if (k === 1) ctx.drawImage(sp, X[i] - sw, Y[i] - sw); else ctx.drawImage(sp, X[i] - sw * k, Y[i] - sw * k, sw * 2 * k, sw * 2 * k);
      }
      // the pistons (their mounts sit outside the wall)
      for (const ps of pist) {
        const rot = Math.atan2(ps.uy, ps.ux);
        if (burst) { const f = ps.fly; if (f.x < -R || f.x > W + R || f.y < -R || f.y > H + R) continue; drawPiston(ctx, ps, f.x - Math.cos(rot + f.a) * HT, f.y - Math.sin(rot + f.a) * HT, rot + f.a, 0); continue; }
        drawPiston(ctx, ps, cx + ps.ux * ps.f, cy + ps.uy * ps.f, rot, jit);
        // mount block on the wall
        ctx.save(); ctx.translate(cx + jit + ps.ux * (R + RW + 26 * K), cy + ps.uy * (R + RW + 26 * K)); ctx.rotate(rot);
        const mg = ctx.createLinearGradient(-30 * K, 0, 30 * K, 0); mg.addColorStop(0, rgba(shade(pal.steel || '#8d97ad', -0.2))); mg.addColorStop(1, rgba(shade(pal.steel || '#8d97ad', -0.6)));
        ctx.fillStyle = mg; ctx.beginPath(); ctx.roundRect(-30 * K, -RODW * 2.1, 60 * K, RODW * 4.2, 8 * K); ctx.fill();
        ctx.fillStyle = rgba(pal.stripe || '#3df2c0', 0.9); ctx.fillRect(18 * K, -RODW * 1.2, 5 * K, RODW * 2.4);
        ctx.restore();
      }
      // caught balls, pressed flat between the heads, glowing white-hot
      if (!burst) for (let i = 0; i < n; i++) {
        if (CAP[i] < 0) continue;
        const f = pist[CAP[i]].f, c = cyc.find((cc) => cc.pair === CAP[i] && cc.S <= now && now < cc.F + 0.1), k = c ? clamp((f - GAP) / Math.max(1e-6, c.fA - GAP)) : 1;
        const along = Math.max(0.16, k), across = 1 + 0.55 * (1 - k), rot = CAP[i] === 0 ? 0 : Math.PI / 2;
        ctx.save(); ctx.translate(X[i], Y[i]); ctx.rotate(rot); ctx.scale(along, across); ctx.drawImage(sprites[GEN[i] % cols.length], -sw, -sw); ctx.restore();
        if (k < 0.97) { ctx.fillStyle = rgba('#fff4e0', 0.75 * (1 - k)); ctx.beginPath(); ctx.ellipse(X[i], Y[i], r * along, r * across, rot, 0, TAU); ctx.fill(); }
      }
      if (!burst) {
        const rc = mix(ring, hot, press * press * 0.8);
        ctx.save(); ctx.shadowColor = rgba(rc, 0.8); ctx.shadowBlur = 14 * K; ctx.lineWidth = RW; ctx.strokeStyle = rgba(rc, 0.95); ctx.beginPath(); ctx.arc(cx + jit, cy, R + RW / 2, 0, TAU); ctx.stroke(); ctx.restore();
      } else {
        const age = now - burstAt, k = clamp(1 - age / 1.6);
        if (k > 0) { ctx.save(); ctx.lineCap = 'round'; ctx.lineWidth = RW; ctx.strokeStyle = rgba(mix(ring, hot, 0.5), k); for (const sh of shards) { ctx.beginPath(); ctx.arc(sh.x, sh.y, R + RW / 2 + (now - burstAt) * 400 * K, sh.rot + sh.a0, sh.rot + sh.a1); ctx.stroke(); } ctx.restore(); }
        if (age < 0.8) { ctx.strokeStyle = rgba('#ffffff', 0.85 * (1 - age / 0.8)); ctx.lineWidth = 16 * K * (1 - age / 0.8) + 1; ctx.beginPath(); ctx.arc(cx, cy, R * (0.3 + 1.6 * ease.out(age / 0.8)), 0, TAU); ctx.stroke(); }
      }
      for (const f of flashes) {
        const k = (now - f.t0) / 0.45; if (k < 0 || k > 1) continue;
        const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 90 * K); g.addColorStop(0, rgba('#ffffff', 0.8 * (1 - k))); g.addColorStop(0.4, rgba(f.c, 0.5 * (1 - k))); g.addColorStop(1, rgba(f.c, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, 90 * K, 0, TAU); ctx.fill();
      }
    },
  };
}


