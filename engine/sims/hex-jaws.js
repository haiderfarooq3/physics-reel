// hex-jaws: balls float in a hexagon with a claw mounted on its left and right walls. A claw swings in from behind
// its wall, closes all the way around whatever is in its mouth (the two L-shaped arms make a square), then keeps
// turning until the square is flat: the balls inside are squeezed and crushed. Each crushed ball comes back as
// `spawn` balls of the next colour, thrown at the other claw, which does the same. The claws take turns, the count
// multiplies, and when the hexagon holds `burstAt` balls its walls give way and everything pours out.
// Verlet circles with a spatial hash; each arm is two capsules turning rigidly on a gear; the bite timetable is fixed
// up front; fixed substeps, seeded randomness.
import { RNG } from '../core/rng.js';
import { rgba, hex, shade, mix, clamp, ease, ballSprite } from '../core/gfx.js';

const D2R = Math.PI / 180;

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {};
  const rng = RNG(preset.seed ?? 1), fx = rng.fork(6);
  const K = Math.min(W, H) / 1080;
  const cx = W / 2, cy = H * (P.centerY ?? 0.445);
  const R = (P.hexRadius ?? 450) * K, ap = (R * Math.sqrt(3)) / 2; // pointy top and bottom: flat left and right walls
  const r = (P.ball ?? 13) * K, sub = P.substeps ?? 8, h = 1 / fps / sub;
  const a = (P.arm ?? 0.56) * ap, armR = ((P.armWidth ?? 20) * K) / 2, hubR = (P.hub ?? 34) * K;
  const AL = 45 * D2R, L0 = a * Math.SQRT2; // closed trap = a square with one corner on the hub, far corner at L0
  const REST = (P.rest ?? 75) * D2R, CRUSH = -(P.crushTo ?? 42) * D2R;
  const cols = pal.balls || ['#2ee6a6', '#4cc9f0', '#9b7bff', '#ff4fa3', '#ff4d4d', '#ffd166', '#9ef01a', '#ff9e3d'];
  const MAX = P.maxBalls ?? 6000, spawn = P.spawn ?? 3, B = P.burstAt ?? 640;
  const X = new Float64Array(MAX), Y = new Float64Array(MAX), PX = new Float64Array(MAX), PY = new Float64Array(MAX);
  const GEN = new Int32Array(MAX), BORN = new Float64Array(MAX), HOME = new Int32Array(MAX), CAP = new Int8Array(MAX), CP = new Float64Array(MAX), CQ = new Float64Array(MAX);
  let n = 0;
  const add = (x, y, vx, vy, gen, t0, home) => { if (n >= MAX) return -1; X[n] = x; Y[n] = y; PX[n] = x - vx * h; PY[n] = y - vy * h; GEN[n] = gen; BORN[n] = t0; HOME[n] = home; CAP[n] = -1; return n++; };
  const kill = (i) => { n--; X[i] = X[n]; Y[i] = Y[n]; PX[i] = PX[n]; PY[i] = PY[n]; GEN[i] = GEN[n]; BORN[i] = BORN[n]; HOME[i] = HOME[n]; CAP[i] = CAP[n]; CP[i] = CP[n]; CQ[i] = CQ[n]; };

  // the two claws: hub on the middle of the left / right wall, axis pointing at the centre
  const claws = [1, -1].map((s) => ({ hx: cx - s * ap, hy: cy, ux: s, uy: 0, nx: 0, ny: s, th: REST, cap: 0, segs: [], gear: 0 }));
  const toWorld = (cl, p, q) => [cl.hx + p * cl.ux + q * cl.nx, cl.hy + p * cl.uy + q * cl.ny];
  const toLocal = (cl, x, y) => { const dx = x - cl.hx, dy = y - cl.hy; return [dx * cl.ux + dy * cl.uy, dx * cl.nx + dy * cl.ny]; };
  // arm s (+1 / -1) at opening angle th: hub -> elbow -> tip, a right-angle bend; th 0 = closed square, < 0 = squeezing flat
  function armPts(cl, th) {
    const ph = AL + th, c = Math.cos(ph), sn = Math.sin(ph), out = [];
    for (const s of [1, -1]) out.push([toWorld(cl, 0, 0), toWorld(cl, a * c, s * a * sn), toWorld(cl, a * (c + sn), s * a * (sn - c))]);
    return out;
  }
  const mouth = (cl) => toWorld(cl, a * Math.cos(AL), 0); // centre of the closed square
  for (const cl of claws) cl.segs = armPts(cl, REST);

  // bite timetable: pops every `interval` s at first, quicker each time down to `minInterval`; claws take turns
  const bites = []; {
    const I0 = P.interval ?? 3.0, dec = P.speedUp ?? 0.94, Imin = P.minInterval ?? 1.6;
    let tp = P.firstPop ?? 2.3;
    for (let k = 0; k < 400; k++) {
      const Ik = Math.max(Imin, I0 * Math.pow(dec, k)), sp = clamp(Ik / I0, P.minMotion ?? 0.6, 1);
      const dCr = (P.crushTime ?? 0.34) * sp, dHo = 0.1 * sp, dCl = (P.closeTime ?? 0.36) * sp, dSw = (P.swingTime ?? 0.42) * sp, C = tp - dCr - dHo;
      bites.push({ k, c: k % 2, S: C - dCl - dSw, A: C - dCl, C, Q: C + dHo, T: tp, O: tp + 0.16, E: tp + 0.16 + (P.openTime ?? 0.6) * sp });
      tp += Ik;
    }
  }
  const angleAt = (c, tt) => {
    for (let k = c; k < bites.length; k += 2) {
      const b = bites[k]; if (tt < b.S) return REST; if (tt >= b.E) continue;
      if (tt < b.A) return REST + (45 * D2R - REST) * ease.inOut((tt - b.S) / (b.A - b.S));
      if (tt < b.C) { const u = (tt - b.A) / (b.C - b.A); return 45 * D2R * (1 - u * u * u); }
      if (tt < b.Q) return 0;
      if (tt < b.T) return CRUSH * ease.inOut((tt - b.Q) / (b.T - b.Q));
      if (tt < b.O) return CRUSH;
      return CRUSH + (REST - CRUSH) * ease.inOut((tt - b.O) / (b.E - b.O));
    }
    return REST;
  };
  // where a captured ball sits while the square is squeezed flat: same place along the trap, pressed toward the axis
  function squeezed(cl, p0, q0, th) {
    const ph = Math.min(AL, AL + th), c = Math.cos(ph), sn = Math.sin(ph);
    const u = p0 / L0, half0 = Math.min(p0, L0 - p0), w = half0 > 1e-6 ? q0 / half0 : 0;
    const Xp = a / c, Ep = a * c, Eq = a * sn, p = u * Xp;
    const half = p <= Ep ? (p * Eq) / Math.max(1e-6, Ep) : (Eq * (Xp - p)) / Math.max(1e-6, Xp - Ep);
    return toWorld(cl, p, w * half);
  }

  // newborns are laid out on a hex grid (closest points first) so a fresh cluster starts with no overlaps
  const grid = []; { const s = 2.06 * r, m = 40; for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) { const gx = (i + (j & 1) * 0.5) * s, gy = j * s * 0.866; grid.push([gx, gy, Math.hypot(gx, gy), Math.atan2(gy, gx)]); } grid.sort((p, q) => p[2] - q[2] || p[3] - q[3]); }

  let t = 0, count = 0, countAt = -9, climax = null, burst = false, burstAt = 0, nextClamp = 0, nextPop = 0, pops = 0;
  const events = [], curves = { count: [] }, flashes = [], shards = [];
  for (let i = 0; i < (P.start ?? 1); i++) add(cx + fx.range(-30, 30) * K, cy + fx.range(-30, 30) * K, 0, 0, 0, -9, 0);
  count = n;

  const hexPts = () => { const out = []; for (let i = 0; i < 6; i++) { const ang = -Math.PI / 2 + (i * Math.PI) / 3; out.push([cx + R * Math.cos(ang), cy + R * Math.sin(ang)]); } return out; };
  const edges = (() => { const v = hexPts(), out = []; for (let i = 0; i < 6; i++) { const [ax, ay] = v[i], [bx, by] = v[(i + 1) % 6], mx = (ax + bx) / 2, my = (ay + by) / 2, dl = Math.hypot(cx - mx, cy - my); out.push([ax, ay, bx, by, (cx - mx) / dl, (cy - my) / dl]); } return out; })();

  // spatial hash over the screen
  const cell = 2 * r, GW = Math.ceil(W / cell) + 2, GH = Math.ceil((H * 1.2) / cell) + 2;
  const head = new Int32Array(GW * GH), nxt = new Int32Array(MAX);
  const capsule = (i, ax, ay, bx, by, rad) => { const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy; let u = l2 > 0 ? ((X[i] - ax) * dx + (Y[i] - ay) * dy) / l2 : 0; u = u < 0 ? 0 : u > 1 ? 1 : u; const qx = ax + u * dx, qy = ay + u * dy, ex = X[i] - qx, ey = Y[i] - qy, d = Math.hypot(ex, ey), m = rad + r; if (d < m && d > 1e-9) { X[i] = qx + (ex / d) * m; Y[i] = qy + (ey / d) * m; } };

  function clampBite(b) {
    const cl = claws[b.c]; let got = 0;
    for (let i = 0; i < n; i++) {
      if (CAP[i] >= 0) continue;
      const [p, q] = toLocal(cl, X[i], Y[i]), aq = Math.abs(q);
      if ((p - aq) / Math.SQRT2 > armR * 0.55 && (L0 - p - aq) / Math.SQRT2 > armR * 0.55) { CAP[i] = b.c; CP[i] = p; CQ[i] = q; PX[i] = X[i]; PY[i] = Y[i]; HOME[i] = -1; got++; }
    }
    cl.cap = got;
    if (!got) for (let i = 0; i < n; i++) if (HOME[i] === b.k) HOME[i] = b.k + 1; // a miss: the batch goes on to the other claw
    events.push({ t: +t.toFixed(4), type: 'bite', n: count, got });
  }
  function popBite(b) {
    const cl = claws[b.c], gen = pops + 1, nb = bites[b.k + 1];
    let got = 0; for (let i = n - 1; i >= 0; i--) if (CAP[i] === b.c) { kill(i); got++; }
    cl.cap = 0; pops++;
    if (!got) return;
    const N = Math.min(got * spawn, MAX - n), rc = grid[Math.max(0, N - 1)][2];
    const [px, py] = toWorld(cl, a + rc + r * 1.3, 0), other = claws[nb.c], [mx, my] = mouth(other);
    const arrive = nb.A + 0.35 * (nb.C - nb.A), dist = Math.hypot(mx - px, my - py), sp = dist / Math.max(0.45, arrive - t);
    const ux = (mx - px) / dist, uy = (my - py) / dist, spread = P.spread ?? 0.9;
    for (let k = 0; k < N; k++) {
      const [gx, gy] = grid[k], jx = fx.range(-0.12, 0.12) * r, jy = fx.range(-0.12, 0.12) * r;
      const x = px + gx * cl.ux - gy * cl.uy + jx, y = py + gx * cl.uy + gy * cl.ux + jy, ang = fx.range(-0.06, 0.06);
      const vx = (ux * Math.cos(ang) - uy * Math.sin(ang)) * sp + (x - px) * spread, vy = (ux * Math.sin(ang) + uy * Math.cos(ang)) * sp + (y - py) * spread;
      add(x, y, vx, vy, gen, t, k < (P.homeCore ?? 36) ? b.k + 1 : -1); // the core of the batch steers for the other claw, the rest flies free
    }
    count = n; countAt = t;
    const [fxp, fyp] = toWorld(cl, a * 0.85, 0);
    events.push({ t: +t.toFixed(4), type: 'crush', n: count, got, gen, x: +(fxp / W).toFixed(3) });
    flashes.push({ x: fxp, y: fyp, t0: t, c: cols[gen % cols.length] });
    if (n >= B) doBurst();
  }
  function doBurst() {
    burst = true; burstAt = t;
    for (const cl of claws) { cl.fall = { th: cl.th, w: cl.ux * 1.4 }; for (let i = 0; i < n; i++) if (CAP[i] >= 0) CAP[i] = -1; }
    for (const [ax, ay, bx, by] of edges) { const mx = (ax + bx) / 2, my = (ay + by) / 2, dx = mx - cx, dy = my - cy, dl = Math.hypot(dx, dy); shards.push({ ax: ax - mx, ay: ay - my, bx: bx - mx, by: by - my, x: mx, y: my, vx: (dx / dl) * 800 * K, vy: (dy / dl) * 800 * K - 250 * K, a: 0, w: fx.range(-3, 3) }); }
    const n0 = n, extra = P.burstSplit ?? 2;
    for (let i = 0; i < n0; i++) { const dx = X[i] - cx, dy = Y[i] - cy, dl = Math.hypot(dx, dy) || 1; PX[i] -= (dx / dl) * fx.range(4, 12) * K; PY[i] -= (dy / dl) * fx.range(4, 12) * K; for (let k = 0; k < extra; k++) { const an = fx() * Math.PI * 2; add(X[i] + Math.cos(an) * r * 1.2, Y[i] + Math.sin(an) * r * 1.2, (dx / dl) * fx.range(150, 500) * K + Math.cos(an) * 120 * K, (dy / dl) * fx.range(150, 500) * K + Math.sin(an) * 120 * K, GEN[i], t, -1); } }
    count = n; countAt = t; climax = t; events.push({ t: +t.toFixed(4), type: 'climax', n });
  }

  function substep() {
    t += h;
    if (!burst) for (const cl of claws) { cl.th = angleAt(cl === claws[0] ? 0 : 1, t); cl.segs = armPts(cl, cl.th); }
    while (!burst && nextClamp < bites.length && bites[nextClamp].C <= t) clampBite(bites[nextClamp++]);
    while (!burst && nextPop < bites.length && bites[nextPop].T <= t) popBite(bites[nextPop++]);
    const damp = P.damping ?? 0.9995, gain = P.homeGain ?? 4, vcap = (P.homeMax ?? 650) * K;
    for (let i = 0; i < n; i++) {
      if (CAP[i] >= 0) { const cl = claws[CAP[i]]; const [x, y] = squeezed(cl, CP[i], CQ[i], cl.th); X[i] = PX[i] = x; Y[i] = PY[i] = y; continue; }
      const vx = (X[i] - PX[i]) * damp, vy = (Y[i] - PY[i]) * damp; PX[i] = X[i]; PY[i] = Y[i];
      let ax = 0, ay = burst ? (P.fall ?? 2400) * K : 0;
      if (!burst && HOME[i] >= 0) {
        const b = bites[HOME[i]];
        if (b && t < b.C) {
          const [mx, my] = mouth(claws[b.c]), rem = Math.max(0.25, b.A + 0.35 * (b.C - b.A) - t);
          let dvx = (mx - X[i]) / rem, dvy = (my - Y[i]) / rem; const vm = Math.hypot(dvx, dvy); if (vm > vcap) { dvx *= vcap / vm; dvy *= vcap / vm; }
          ax += (dvx - vx / h) * gain; ay += (dvy - vy / h) * gain;
        }
      }
      X[i] += vx + ax * h * h; Y[i] += vy + ay * h * h;
    }
    const e = P.bounce ?? 0.55;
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
        const reach = L0 + armR + r + 4 * K;
        for (let i = 0; i < n; i++) {
          if (CAP[i] >= 0) continue;
          for (const cl of claws) {
            const dx = X[i] - cl.hx, dy = Y[i] - cl.hy; if (dx * dx + dy * dy > reach * reach) continue;
            for (const pts of cl.segs) { capsule(i, pts[0][0], pts[0][1], pts[1][0], pts[1][1], armR); capsule(i, pts[1][0], pts[1][1], pts[2][0], pts[2][1], armR); }
            const ex = X[i] - cl.hx, ey = Y[i] - cl.hy, d = Math.hypot(ex, ey); if (d < hubR + r && d > 1e-9) { X[i] = cl.hx + (ex / d) * (hubR + r); Y[i] = cl.hy + (ey / d) * (hubR + r); }
          }
          for (const [ax, ay, , , nx, ny] of edges) {
            const s = (X[i] - ax) * nx + (Y[i] - ay) * ny;
            if (s < r) {
              const vx = X[i] - PX[i], vy = Y[i] - PY[i], vn = vx * nx + vy * ny;
              X[i] += (r - s) * nx; Y[i] += (r - s) * ny;
              if (vn < 0) { PX[i] = X[i] - (vx - (1 + e) * vn * nx); PY[i] = Y[i] - (vy - (1 + e) * vn * ny); if (it === 0 && vn < -(P.tapSpeed ?? 2.5) * K && fx() < 0.35) events.push({ t: +t.toFixed(4), type: 'tap', x: +(X[i] / W).toFixed(2) }); }
            }
          }
        }
      } else {
        for (let i = 0; i < n; i++) { if (X[i] < r) X[i] = r + fx() * r * 0.4; if (X[i] > W - r) X[i] = W - r - fx() * r * 0.4; if (Y[i] > H - r) { Y[i] = H - r; const vx = X[i] - PX[i]; PX[i] = X[i] - vx * 0.7; } }
      }
    }
  }

  let sprites = null;
  return {
    get t() { return t; }, get count() { return count; }, get countAt() { return countAt; }, get climax() { return climax; },
    events, curves,
    step() {
      for (let i = 0; i < sub; i++) substep();
      for (const s of shards) { s.x += s.vx / fps; s.y += s.vy / fps; s.vy += (1600 * K) / fps; s.a += s.w / fps; }
      for (let i = flashes.length - 1; i >= 0; i--) if (t - flashes[i].t0 > 0.5) flashes.splice(i, 1);
      curves.count.push(count);
    },
    checksum() { let sx = 0, sy = 0; for (let i = 0; i < n; i++) { sx += X[i] * (1 + (i % 7)); sy += Y[i] * (1 + (i % 5)); } return `${n}|${sx.toFixed(4)}|${sy.toFixed(4)}|${t.toFixed(6)}`; },
    draw(ctx, { t: now }) {
      if (!sprites) sprites = cols.map((c) => ballSprite(r, c, pal.ballStyle || 'glossy'));
      const press = clamp((n - B * 0.55) / (B * 0.45), 0, 1);
      if (!burst) {
        const jit = press > 0.6 ? (press - 0.6) * 7 * K * Math.sin(now * 90) : 0, ec = mix(pal.hex || '#f4f6ff', pal.hot || '#ff5a3d', press * press);
        ctx.save(); ctx.translate(jit, 0); ctx.beginPath(); edges.forEach(([ax, ay], i) => (i ? ctx.lineTo(ax, ay) : ctx.moveTo(ax, ay))); ctx.closePath();
        ctx.fillStyle = rgba(ec, 0.03); ctx.fill(); ctx.lineJoin = 'round'; ctx.lineWidth = (6 + 6 * press) * K; ctx.strokeStyle = rgba(ec); ctx.stroke(); ctx.restore();
      } else {
        const age = now - burstAt, k = clamp(1 - age / 1.6);
        if (k > 0) { ctx.save(); ctx.lineCap = 'round'; ctx.lineWidth = 9 * K; ctx.strokeStyle = rgba(pal.hot || '#ff5a3d', k); for (const s of shards) { const c = Math.cos(s.a), sn = Math.sin(s.a); ctx.beginPath(); ctx.moveTo(s.x + c * s.ax - sn * s.ay, s.y + sn * s.ax + c * s.ay); ctx.lineTo(s.x + c * s.bx - sn * s.by, s.y + sn * s.bx + c * s.by); ctx.stroke(); } ctx.restore(); }
        if (age < 0.9) { ctx.strokeStyle = rgba('#ffffff', 0.8 * (1 - age / 0.9)); ctx.lineWidth = 14 * K * (1 - age / 0.9) + 1; ctx.beginPath(); ctx.arc(cx, cy, R * (1 + 1.4 * ease.out(age / 0.9)), 0, Math.PI * 2); ctx.stroke(); }
      }
      const sw = sprites[0].width / 2;
      for (let i = 0; i < n; i++) {
        if (CAP[i] >= 0) continue;
        const age = now - BORN[i], s = age < 0.25 ? 0.4 + 0.6 * ease.back(age / 0.25) : 1, sp = sprites[GEN[i] % cols.length];
        if (s === 1) ctx.drawImage(sp, X[i] - sw, Y[i] - sw); else ctx.drawImage(sp, X[i] - sw * s, Y[i] - sw * s, sw * 2 * s, sw * 2 * s);
      }
      // balls caught in a trap: flattened between the arms and glowing white-hot as the square is squeezed flat
      if (!burst) for (let ci = 0; ci < 2; ci++) {
        const cl = claws[ci]; if (!cl.cap) continue;
        const k = clamp(Math.sin(Math.min(AL, AL + cl.th)) / Math.sin(AL)), sx = 1 + 0.45 * (1 - k), sy = Math.max(0.16, k), rot = Math.atan2(cl.uy, cl.ux);
        for (let i = 0; i < n; i++) {
          if (CAP[i] !== ci) continue;
          ctx.save(); ctx.translate(X[i], Y[i]); ctx.rotate(rot); ctx.scale(sx, sy); ctx.drawImage(sprites[GEN[i] % cols.length], -sw, -sw); ctx.restore();
          if (k < 0.97) { ctx.fillStyle = rgba('#fff6e0', 0.75 * (1 - k)); ctx.beginPath(); ctx.ellipse(X[i], Y[i], r * sx, r * sy, rot, 0, Math.PI * 2); ctx.fill(); }
        }
      }
      for (const f of flashes) {
        const k = (now - f.t0) / 0.5; if (k < 0 || k > 1) continue;
        const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 95 * K); g.addColorStop(0, rgba('#ffffff', 0.85 * (1 - k))); g.addColorStop(0.4, rgba(f.c, 0.5 * (1 - k))); g.addColorStop(1, rgba(f.c, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, 95 * K, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = rgba(shade(f.c, 0.35), 1 - k); ctx.lineWidth = 5 * K * (1 - k) + 1; ctx.beginPath(); ctx.arc(f.x, f.y, (24 + 150 * ease.out(k)) * K, 0, Math.PI * 2); ctx.stroke();
      }
      // the claws: two bent metal arms on a gear, fixed to the wall (after the burst they fall away)
      const metal = hex(pal.jaw || '#d9dde8'), age = burst ? now - burstAt : 0;
      for (const cl of claws) {
        let segs = cl.segs, gx = cl.hx, gy = cl.hy, gr = 0;
        if (burst) { const dy = 0.5 * (P.fall ?? 2400) * K * age * age, dx = -cl.ux * 160 * K * age; gr = cl.fall.w * age; const c = Math.cos(gr), sn = Math.sin(gr); segs = armPts(cl, cl.fall.th).map((pts) => pts.map(([x, y]) => [cl.hx + dx + c * (x - cl.hx) - sn * (y - cl.hy), cl.hy + dy + sn * (x - cl.hx) + c * (y - cl.hy)])); gx = cl.hx + dx; gy = cl.hy + dy; if (gy - L0 > H) continue; }
        const squeeze = clamp(-cl.th / (-CRUSH)), hot = burst ? 0 : squeeze;
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        for (const pts of segs) {
          const body = mix(metal, pal.hot || '#ff5a3d', 0.35 * hot);
          ctx.strokeStyle = rgba(shade(metal, -0.5)); ctx.lineWidth = armR * 2 + 5 * K; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
          ctx.strokeStyle = rgba(body); ctx.lineWidth = armR * 2; ctx.stroke();
          ctx.strokeStyle = rgba(shade(body, 0.55), 0.75); ctx.lineWidth = armR * 0.5; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y - armR * 0.35) : ctx.moveTo(x, y - armR * 0.35))); ctx.stroke();
          const [ex, ey] = pts[1]; ctx.fillStyle = rgba(shade(metal, -0.35)); ctx.beginPath(); ctx.arc(ex, ey, armR * 0.42, 0, Math.PI * 2); ctx.fill();
        }
        ctx.save(); ctx.translate(gx, gy); ctx.rotate(gr - cl.th * 1.5 * cl.ux); ctx.fillStyle = rgba(shade(metal, -0.05)); ctx.beginPath();
        for (let k = 0; k < 24; k++) { const an = (k * Math.PI * 2) / 24, rr = k % 2 ? hubR : hubR * 1.22; ctx.lineTo(Math.cos(an) * rr, Math.sin(an) * rr); } ctx.closePath(); ctx.fill();
        ctx.strokeStyle = rgba(shade(metal, -0.45)); ctx.lineWidth = 3 * K; ctx.stroke();
        ctx.fillStyle = rgba(shade(metal, -0.55)); ctx.beginPath(); ctx.arc(0, 0, hubR * 0.42, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
    },
  };
}
