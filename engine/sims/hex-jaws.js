// hex-jaws: balls drift in a slowly turning hexagon. In the middle, two bent arms on a gear (the jaws) spin and
// snap shut into a small hexagonal cage. Every ball caught inside is crushed and comes back as two (the next
// generation, a new colour). The count grows until the big hexagon can't hold them: it bursts and they pour out.
// Verlet circles with a spatial hash; the arms are moving capsules; fixed substeps, seeded randomness.
import { RNG } from '../core/rng.js';
import { rgba, hex, shade, mix, clamp, ease, ballSprite } from '../core/gfx.js';

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {};
  const rng = RNG(preset.seed ?? 1), fx = rng.fork(6);
  const K = Math.min(W, H) / 1080;
  const cx = W / 2, cy = H * (P.centerY ?? 0.47), Rh = (P.hexRadius ?? 440) * K, r = (P.ball ?? 11) * K;
  const g = (P.gravity ?? 160) * K, sub = P.substeps ?? 8, h = 1 / fps / sub;
  const Rc = (P.cage ?? 130) * K, armR = (P.armWidth ?? 18) * K / 2, hubR = (P.hub ?? 30) * K;
  const cols = pal.balls || ['#ff4d6d', '#ffd166', '#06d6a0', '#4cc9f0', '#b388ff', '#ff9e3d', '#f15bb5', '#9ef01a'];
  const MAX = P.maxBalls ?? 6000;
  const X = new Float64Array(MAX), Y = new Float64Array(MAX), PX = new Float64Array(MAX), PY = new Float64Array(MAX), GEN = new Int32Array(MAX), IMM = new Float64Array(MAX), BORN = new Float64Array(MAX);
  let n = 0;
  const add = (x, y, vx, vy, gen, t0) => { if (n >= MAX) return; X[n] = x; Y[n] = y; PX[n] = x - vx * h; PY[n] = y - vy * h; GEN[n] = gen; IMM[n] = t0 + (P.immune ?? 0.5); BORN[n] = t0; n++; };
  for (let i = 0; i < (P.start ?? 8); i++) { const a = fx() * Math.PI * 2, d = fx.range(0.35, 0.8) * Rh * 0.8; add(cx + Math.cos(a) * d, cy + Math.sin(a) * d, fx.range(-90, 90) * K, fx.range(-90, 90) * K, 0, -9); }

  let t = 0, count = n, countAt = -9, climax = null, hexA = 0, jawA = (P.jawStart ?? -90) * Math.PI / 180, burst = false, burstAt = 0, phase = 0;
  const events = [], curves = { count: [] }, flashes = [], shards = [];
  const hexW = P.hexSpin ?? -0.2, jawW = P.jawSpin ?? 1.0, openA = (P.open ?? 70) * Math.PI / 180;
  const period = (tt) => Math.max(P.minPeriod ?? 0.85, (P.period ?? 1.6) - (P.speedUp ?? 0.02) * tt);
  const mouth = (sec) => { const s = P.snap ?? 0.16, hold = 0.08, op = 0.5; if (sec < s) return ease.inOut(sec / s); if (sec < s + hold) return 1; if (sec < s + hold + op) return 1 - ease.inOut((sec - s - hold) / op); return 0; };
  // cage (closed): a hexagon with one corner on the hub; arm 1 = upper half, arm 2 = lower half (jaw frame, +x along jawA)
  const cageL = [[0.5, 0.866], [1.5, 0.866], [2, 0]].map(([a, b]) => [a * Rc, b * Rc]);
  function arms(beta) { const c = Math.cos(jawA), s = Math.sin(jawA); const out = []; for (const sgn of [1, -1]) { const cb = Math.cos(sgn * beta), sb = Math.sin(sgn * beta), pts = [[cx, cy]]; for (const [x, y0] of cageL) { const y = sgn * y0, xr = cb * x - sb * y, yr = sb * x + cb * y; pts.push([cx + c * xr - s * yr, cy + s * xr + c * yr]); } out.push(pts); } return out; }
  const inCage = (i, margin) => { const dx = X[i] - cx, dy = Y[i] - cy, c = Math.cos(jawA), s = Math.sin(jawA), lx = c * dx + s * dy - Rc, ly = -s * dx + c * dy, inr = Rc * 0.866 - armR - margin; for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; if (lx * Math.cos(a) + ly * Math.sin(a) > inr) return false; } return true; };

  // spatial hash
  const cell = 2 * r, gx0 = cx - Rh * 1.3, gy0 = cy - Rh * 1.3, GW = Math.ceil((Rh * 2.6) / cell) + 2, GH = Math.ceil((H * 1.1 - gy0) / cell) + 2;
  const head = new Int32Array(GW * GH), nxt = new Int32Array(MAX);
  const hexEdges = () => { const out = []; for (let i = 0; i < 6; i++) { const a0 = hexA + (i * Math.PI) / 3 + Math.PI / 6, a1 = hexA + ((i + 1) * Math.PI) / 3 + Math.PI / 6; out.push([cx + Rh * Math.cos(a0), cy + Rh * Math.sin(a0), cx + Rh * Math.cos(a1), cy + Rh * Math.sin(a1)]); } return out; };
  const capsule = (i, ax, ay, bx, by, rad) => { const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy; let u = ((X[i] - ax) * dx + (Y[i] - ay) * dy) / l2; u = u < 0 ? 0 : u > 1 ? 1 : u; const qx = ax + u * dx, qy = ay + u * dy, ex = X[i] - qx, ey = Y[i] - qy, d = Math.hypot(ex, ey), m = rad + r; if (d < m && d > 1e-9) { X[i] = qx + (ex / d) * m; Y[i] = qy + (ey / d) * m; } };
  let curArms = arms(openA);

  function substep() {
    t += h; hexA += hexW * h; jawA += jawW * h;
    const per = period(t); phase += h / per; let bit = false; if (phase >= 1) { phase -= 1; bit = true; }
    const bite = burst ? 0 : mouth(phase * per), beta = openA * (1 - bite);
    curArms = arms(beta);
    const damp = P.damping ?? 0.9995, central = !burst;
    for (let i = 0; i < n; i++) {
      const vx = (X[i] - PX[i]) * damp, vy = (Y[i] - PY[i]) * damp; PX[i] = X[i]; PY[i] = Y[i];
      let ax = 0, ay = burst ? (P.fall ?? 1600) * K : 0;
      if (central) { const dx = cx - X[i], dy = cy - Y[i], dl = Math.hypot(dx, dy) || 1; ax = (dx / dl) * g; ay = (dy / dl) * g; }
      X[i] += vx + ax * h * h; Y[i] += vy + ay * h * h;
    }
    // snapped shut: everything in the cage is crushed and comes back as more, thrown out behind the gear
    if (!burst && bite > 0.97) {
      for (let i = n - 1; i >= 0; i--) {
        if (IMM[i] > t || !inCage(i, -r * 0.4)) continue;
        const gen = GEN[i] + 1, kids = P.spawn ?? 2, bx = X[i], by = Y[i];
        n--; X[i] = X[n]; Y[i] = Y[n]; PX[i] = PX[n]; PY[i] = PY[n]; GEN[i] = GEN[n]; IMM[i] = IMM[n]; BORN[i] = BORN[n];
        for (let k = 0; k < kids; k++) { const a = jawA + Math.PI + fx.range(-0.8, 0.8), d0 = hubR + r * 1.5 + fx.range(4, 60) * K; add(cx + Math.cos(a) * d0, cy + Math.sin(a) * d0, Math.cos(a) * fx.range(120, 360) * K, Math.sin(a) * fx.range(120, 360) * K, gen, t); }
        count = n; countAt = t;
        events.push({ t: +t.toFixed(4), type: 'crush', n: count, gen, x: +(bx / W).toFixed(3) });
        flashes.push({ x: bx, y: by, t0: t, c: cols[gen % cols.length] });
      }
    }
    const edges = burst ? null : hexEdges();
    for (let it = 0; it < (P.iterations ?? 2); it++) {
      head.fill(-1);
      for (let i = 0; i < n; i++) { const gxI = Math.floor((X[i] - gx0) / cell), gyI = Math.floor((Y[i] - gy0) / cell); if (gxI < 0 || gyI < 0 || gxI >= GW || gyI >= GH) { nxt[i] = -2; continue; } const c = gyI * GW + gxI; nxt[i] = head[c]; head[c] = i; }
      const d2min = 4 * r * r;
      for (let i = 0; i < n; i++) {
        if (nxt[i] === -2) continue;
        const gxI = Math.floor((X[i] - gx0) / cell), gyI = Math.floor((Y[i] - gy0) / cell);
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          const qx = gxI + ox, qy = gyI + oy; if (qx < 0 || qy < 0 || qx >= GW || qy >= GH) continue;
          for (let j = head[qy * GW + qx]; j >= 0; j = nxt[j]) {
            if (j <= i) continue;
            const dx = X[j] - X[i], dy = Y[j] - Y[i], d2 = dx * dx + dy * dy;
            if (d2 < d2min && d2 > 1e-12) { const d = Math.sqrt(d2), push = (2 * r - d) * 0.5 / d; X[i] -= dx * push; Y[i] -= dy * push; X[j] += dx * push; Y[j] += dy * push; }
          }
        }
      }
      // arms, hub
      if (!burst) for (let i = 0; i < n; i++) {
        for (const pts of curArms) for (let k = 0; k < 3; k++) capsule(i, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], armR);
        const dx = X[i] - cx, dy = Y[i] - cy, d = Math.hypot(dx, dy); if (d < hubR + r && d > 1e-9) { X[i] = cx + (dx / d) * (hubR + r); Y[i] = cy + (dy / d) * (hubR + r); }
      }
      if (edges) {
        for (let i = 0; i < n; i++) for (const [ax, ay, bx, by] of edges) {
          const ex = bx - ax, ey = by - ay, el = Math.hypot(ex, ey), nx = -ey / el, ny = ex / el;
          const s = (X[i] - ax) * nx + (Y[i] - ay) * ny;
          if (s < r) { const vn = (X[i] - PX[i]) * nx + (Y[i] - PY[i]) * ny; X[i] += (r - s) * nx; Y[i] += (r - s) * ny; if (it === 0 && vn < -(P.tapSpeed ?? 2.5) * K && fx() < 0.35) events.push({ t: +t.toFixed(4), type: 'tap', x: +(X[i] / W).toFixed(2) }); }
        }
      } else {
        for (let i = 0; i < n; i++) { if (X[i] < r) X[i] = r + fx() * r * 0.4; if (X[i] > W - r) X[i] = W - r - fx() * r * 0.4; if (Y[i] > H - r) { Y[i] = H - r; const vx = X[i] - PX[i]; PX[i] = X[i] - vx * 0.7; } }
      }
    }
    if (bit && !burst) events.push({ t: +t.toFixed(4), type: 'bite', n: count });
    // overflow: the hexagon gives way
    if (!burst && n >= (P.burstAt ?? 900)) {
      burst = true; burstAt = t;
      for (const [ax, ay, bx, by] of hexEdges()) { const mx = (ax + bx) / 2, my = (ay + by) / 2, dx = mx - cx, dy = my - cy, dl = Math.hypot(dx, dy); shards.push({ ax: ax - mx, ay: ay - my, bx: bx - mx, by: by - my, x: mx, y: my, vx: (dx / dl) * 800 * K, vy: (dy / dl) * 800 * K - 250 * K, a: 0, w: fx.range(-3, 3) }); }
      // the overflow: every ball pops into more and they pour out
      const n0 = n, extra = P.burstSplit ?? 2;
      for (let i = 0; i < n0; i++) { const dx = X[i] - cx, dy = Y[i] - cy, dl = Math.hypot(dx, dy) || 1; PX[i] -= (dx / dl) * fx.range(4, 12) * K; PY[i] -= (dy / dl) * fx.range(4, 12) * K; for (let k = 0; k < extra; k++) { const a = fx() * Math.PI * 2; add(X[i] + Math.cos(a) * r * 1.2, Y[i] + Math.sin(a) * r * 1.2, (dx / dl) * fx.range(150, 500) * K + Math.cos(a) * 120 * K, (dy / dl) * fx.range(150, 500) * K + Math.sin(a) * 120 * K, GEN[i] + 1, t); } }
      count = n; countAt = t; climax = t; events.push({ t: +t.toFixed(4), type: 'climax', n });
    }
  }

  let sprites = null;
  return {
    get t() { return t; }, get count() { return count; }, get countAt() { return countAt; }, get climax() { return climax; },
    events, curves,
    step() {
      for (let i = 0; i < sub; i++) substep();
      for (const s of shards) { s.x += s.vx / fps; s.y += s.vy / fps; s.vy += 1600 * K / fps; s.a += s.w / fps; }
      for (let i = flashes.length - 1; i >= 0; i--) if (t - flashes[i].t0 > 0.45) flashes.splice(i, 1);
      curves.count.push(count);
    },
    checksum() { let sx = 0, sy = 0; for (let i = 0; i < n; i++) { sx += X[i] * (1 + (i % 7)); sy += Y[i] * (1 + (i % 5)); } return `${n}|${sx.toFixed(4)}|${sy.toFixed(4)}|${t.toFixed(6)}`; },
    draw(ctx, { t: now }) {
      if (!sprites) sprites = cols.map((c) => ballSprite(r, c, pal.ballStyle || 'glossy'));
      const B = P.burstAt ?? 900, press = clamp((n - B * 0.55) / (B * 0.45), 0, 1);
      if (!burst) {
        const jit = press > 0.6 ? (press - 0.6) * 7 * K * Math.sin(now * 90) : 0;
        const ec = mix(pal.hex || '#f4f6ff', pal.hot || '#ff5a3d', press * press);
        ctx.save(); ctx.translate(jit, 0);
        ctx.beginPath(); hexEdges().forEach(([ax, ay], i) => (i ? ctx.lineTo(ax, ay) : ctx.moveTo(ax, ay))); ctx.closePath();
        ctx.fillStyle = rgba(ec, 0.03); ctx.fill(); ctx.lineJoin = 'round'; ctx.lineWidth = (6 + 6 * press) * K; ctx.strokeStyle = rgba(ec); ctx.stroke();
        ctx.restore();
      } else {
        const age = now - burstAt, k = clamp(1 - age / 1.6);
        if (k > 0) { ctx.save(); ctx.lineCap = 'round'; ctx.lineWidth = 9 * K; ctx.strokeStyle = rgba(pal.hot || '#ff5a3d', k); for (const s of shards) { const c = Math.cos(s.a), sn = Math.sin(s.a); ctx.beginPath(); ctx.moveTo(s.x + c * s.ax - sn * s.ay, s.y + sn * s.ax + c * s.ay); ctx.lineTo(s.x + c * s.bx - sn * s.by, s.y + sn * s.bx + c * s.by); ctx.stroke(); } ctx.restore(); }
        if (age < 0.9) { ctx.strokeStyle = rgba('#ffffff', 0.8 * (1 - age / 0.9)); ctx.lineWidth = 14 * K * (1 - age / 0.9) + 1; ctx.beginPath(); ctx.arc(cx, cy, Rh * (1 + 1.4 * ease.out(age / 0.9)), 0, Math.PI * 2); ctx.stroke(); }
      }
      const sw = sprites[0].width / 2;
      for (let i = 0; i < n; i++) { const age = now - BORN[i], s = age < 0.25 ? 0.4 + 0.6 * ease.back(age / 0.25) : 1, sp = sprites[GEN[i] % cols.length]; if (s === 1) ctx.drawImage(sp, X[i] - sw, Y[i] - sw); else ctx.drawImage(sp, X[i] - sw * s, Y[i] - sw * s, sw * 2 * s, sw * 2 * s); }
      for (const f of flashes) { const k = (now - f.t0) / 0.45; if (k < 0 || k > 1) continue; ctx.strokeStyle = rgba(shade(f.c, 0.4), 1 - k); ctx.lineWidth = 3 * K; ctx.beginPath(); ctx.arc(f.x, f.y, r * (1 + 2.5 * k), 0, Math.PI * 2); ctx.stroke(); }
      // jaws: two bent metal arms on a gear
      if (!burst || now - burstAt < 0.05) {
        const metal = hex(pal.jaw || '#d9dde8');
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        for (const pts of curArms) {
          ctx.strokeStyle = rgba(shade(metal, -0.45)); ctx.lineWidth = armR * 2 + 4 * K; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
          ctx.strokeStyle = rgba(metal); ctx.lineWidth = armR * 2; ctx.stroke();
          ctx.strokeStyle = rgba(shade(metal, 0.5), 0.7); ctx.lineWidth = armR * 0.5; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y - armR * 0.35) : ctx.moveTo(x, y - armR * 0.35))); ctx.stroke();
          for (const [x, y] of pts.slice(1)) { ctx.fillStyle = rgba(shade(metal, -0.3)); ctx.beginPath(); ctx.arc(x, y, armR * 0.38, 0, Math.PI * 2); ctx.fill(); }
        }
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(-jawA * 0.6); ctx.fillStyle = rgba(shade(metal, -0.05)); ctx.beginPath();
        for (let k = 0; k < 20; k++) { const a = (k * Math.PI * 2) / 20, rr = k % 2 ? hubR : hubR * 1.22; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fill();
        ctx.fillStyle = rgba(shade(metal, -0.55)); ctx.beginPath(); ctx.arc(0, 0, hubR * 0.4, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
    },
  };
}
