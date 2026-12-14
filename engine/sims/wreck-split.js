// wreck-split: a wrecking ball on a chain swings through a U-shaped steel bowl under an overhead girder. Every ball it
// smacks hard enough splits in two, and both halves take the next colour. The bowl fills, the pile climbs to the lips
// and spills over both sides, and at `burstAt` balls the bowl cracks open and everything pours out.
// Verlet circles with a spatial hash; the pendulum is a real pendulum (RK4 with its energy held); the bowl wall is a
// half circle around the pivot with straight sides and round lips; a ball pinned between the wrecking ball and the
// wall is batted along the wall ahead of the swing; fixed substeps, seeded randomness.
import { RNG } from '../core/rng.js';
import { rgba, shade, mix, clamp, ease, ballSprite } from '../core/gfx.js';

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {};
  const rng = RNG(preset.seed ?? 1), fx = rng.fork(6);
  const K = Math.min(W, H) / 1080, TAU = Math.PI * 2;
  const cx = W / 2, beamY = H * (P.beamY ?? 0.205), beamH = (P.beamHeight ?? 40) * K, beamBot = beamY + beamH / 2;
  const topY = beamBot + (P.headroom ?? 110) * K, py = topY + (P.sides ?? 70) * K; // lips, then the pivot (centre of the half circle)
  const R = (P.bowlRadius ?? 450) * K, RW = (P.wallWidth ?? 26) * K, lipR = R + RW / 2;
  const r = (P.ball ?? 9) * K, Rb = (P.wreck ?? 78) * K, L = R - (P.gap ?? 1.1) * r - Rb;
  const G = (P.gravity ?? 2200) * K, sub = P.substeps ?? 8, h = 1 / fps / sub;
  const cols = pal.balls || ['#ffd166', '#2ee6a6', '#4cc9f0', '#9b7bff', '#ff4fa3', '#ff9e3d', '#9ef01a', '#ff4d4d'];
  const MAX = P.maxBalls ?? 4000, B = P.burstAt ?? 1300, N0 = P.start ?? 1;
  const climaxAt = P.climaxAt ?? 32, kGrow = Math.log(B / N0) / climaxAt, slack = P.slack ?? 1.25, free = P.freeSplits ?? 10;
  const vSplit = (P.splitSpeed ?? 220) * K, cool = P.cooldown ?? 0.35, eW = P.kick ?? 0.2, spread = (P.spread ?? 150) * K;
  const vCap = (P.maxSpeed ?? 1050) * K, band = (P.floorBand ?? 1) * r, rodW = (P.rod ?? 16) * K;
  // optional soft cap (sim.softCap: true): a hit only splits while the count is under a growth curve that reaches burstAt
  // at climaxAt; off by default, so every hard hit on a ball that has not just split, splits
  const softCap = P.softCap ?? false, allowed = (tt) => { if (!softCap) return Infinity; const nn = N0 * Math.exp(kGrow * tt); return Math.max(nn * slack, nn + free); };

  const X = new Float64Array(MAX), Y = new Float64Array(MAX), PX = new Float64Array(MAX), PY = new Float64Array(MAX);
  const GEN = new Int32Array(MAX), BORN = new Float64Array(MAX), OUT = new Int8Array(MAX), TOUCH = new Int32Array(MAX).fill(-1);
  let n = 0, stepNo = 0;
  const add = (x, y, vx, vy, gen, t0) => { if (n >= MAX) return -1; X[n] = x; Y[n] = y; PX[n] = x - vx * h; PY[n] = y - vy * h; GEN[n] = gen; BORN[n] = t0; OUT[n] = 0; TOUCH[n] = -1; return n++; };
  const kill = (i) => { n--; X[i] = X[n]; Y[i] = Y[n]; PX[i] = PX[n]; PY[i] = PY[n]; GEN[i] = GEN[n]; BORN[i] = BORN[n]; OUT[i] = OUT[n]; TOUCH[i] = TOUCH[n]; };

  // the pendulum: angle th from straight down (positive = right of the pivot), released from +A
  const A = ((P.amplitude ?? 48) * Math.PI) / 180, gl = G / L, E0 = -gl * Math.cos(A);
  let th = A * (P.startSide ?? 1), om = 0, wx = cx + L * Math.sin(th), wy = py + L * Math.cos(th), wvx = 0, wvy = 0;
  const acc = (a) => -gl * Math.sin(a);
  function swing() {
    const k1a = om, k1o = acc(th), k2a = om + (h / 2) * k1o, k2o = acc(th + (h / 2) * k1a), k3a = om + (h / 2) * k2o, k3o = acc(th + (h / 2) * k2a), k4a = om + h * k3o, k4o = acc(th + h * k3a);
    th += (h / 6) * (k1a + 2 * k2a + 2 * k3a + k4a); om += (h / 6) * (k1o + 2 * k2o + 2 * k3o + k4o);
    if (Math.abs(th) < A * 0.9) { const o2 = 2 * (E0 + gl * Math.cos(th)); if (o2 > 0) om = Math.sign(om || 1) * Math.sqrt(o2); } // hold the energy
    wx = cx + L * Math.sin(th); wy = py + L * Math.cos(th); wvx = L * Math.cos(th) * om; wvy = -L * Math.sin(th) * om;
  }

  let t = 0, count = 0, countAt = -9, climax = null, burst = false, burstAt = 0, gone = 0, spilled = 0, lastSpillEv = -9, passHits = 0, lastSide = Math.sign(th);
  const events = [], curves = { count: [], swing: [], fill: [] }, flashes = [], shards = [];
  for (let i = 0; i < N0; i++) add(cx + (i - (N0 - 1) / 2) * 2.2 * r + fx.range(-1, 1) * K, py + R - r - 0.5 * K, 0, 0, 0, -9);
  count = n;

  const cell = 2 * r, GW = Math.ceil(W / cell) + 2, GH = Math.ceil((H * 1.2) / cell) + 2;
  const head = new Int32Array(GW * GH), nxt = new Int32Array(MAX);

  function split(i, nx, ny, vx, vy, vrel) {
    // the twin appears just ahead of the hit ball (away from the wrecking ball); the two fan out a little
    const tx = -ny, ty = nx, sg = tx * (cx - X[i]) + ty * (py - Y[i]) >= 0 ? 1 : -1, sv = spread * (0.6 + 0.4 * fx());
    GEN[i]++; BORN[i] = t;
    const j = add(X[i] + nx * 2.05 * r, Y[i] + ny * 2.05 * r, vx + sg * tx * sv + nx * sv * 0.3, vy + sg * ty * sv + ny * sv * 0.3, GEN[i], t);
    PX[i] = X[i] - (vx - sg * tx * sv * 0.4) * h; PY[i] = Y[i] - (vy - sg * ty * sv * 0.4) * h;
    if (j < 0) return;
    count++; countAt = t; passHits++;
    events.push({ t: +t.toFixed(4), type: 'split', n: count, v: +(vrel / K).toFixed(1), gen: GEN[i], x: +(X[i] / W).toFixed(2) });
    flashes.push({ x: X[i] + nx * r, y: Y[i] + ny * r, t0: t, c: cols[GEN[i] % cols.length] });
    if (flashes.length > 90) flashes.shift();
    if (count >= B) doBurst();
  }
  // the bowl outline (centre line of the wall) as points, from the left lip down round the bottom and up to the right lip
  const outline = []; {
    const sideN = 6, arcN = 40;
    for (let k = 0; k <= sideN; k++) outline.push([cx - lipR, topY + ((py - topY) * k) / sideN]);
    for (let k = 1; k < arcN; k++) { const a = Math.PI - (k / arcN) * Math.PI; outline.push([cx + Math.cos(a) * lipR, py + Math.sin(a) * lipR]); }
    for (let k = 0; k <= sideN; k++) outline.push([cx + lipR, py - ((py - topY) * k) / sideN]);
  }
  function doBurst() {
    burst = true; burstAt = t; climax = t; countAt = t;
    const NS = 16, per = Math.ceil(outline.length / NS);
    for (let k = 0; k < NS; k++) {
      const pts = outline.slice(k * per, Math.min(outline.length, (k + 1) * per + 1)); if (pts.length < 2) continue;
      const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, my = pts.reduce((s, p) => s + p[1], 0) / pts.length, dx = mx - cx, dy = my - (py - R * 0.2), dl = Math.hypot(dx, dy) || 1;
      shards.push({ pts: pts.map((p) => [p[0] - mx, p[1] - my]), x: mx, y: my, vx: (dx / dl) * fx.range(300, 700) * K, vy: (dy / dl) * fx.range(200, 500) * K - fx.range(200, 420) * K, rot: 0, w: fx.range(-2.5, 2.5) });
    }
    for (let i = 0; i < n; i++) { const dx = X[i] - cx, dl = Math.abs(dx) || 1; PX[i] -= (dx / dl) * fx.range(1, 4) * K; PY[i] += fx.range(0, 3) * K; OUT[i] = 1; }
    events.push({ t: +t.toFixed(4), type: 'climax', n: count });
  }

  function substep() {
    t += h; stepNo++;
    swing();
    const side = Math.sign(th); if (side !== lastSide && side !== 0) { if (!burst) events.push({ t: +t.toFixed(4), type: 'pass', got: passHits, n: count, v: +((Math.abs(om) * L) / K).toFixed(0) }); passHits = 0; lastSide = side; }
    const damp = P.damping ?? 0.9995, capH = vCap * h;
    for (let i = 0; i < n; i++) {
      const vx = (X[i] - PX[i]) * damp, vy = (Y[i] - PY[i]) * damp, vv = Math.hypot(vx, vy), kk = vv > capH ? capH / vv : 1; PX[i] = X[i]; PY[i] = Y[i];
      X[i] += vx * kk; Y[i] += vy * kk + G * h * h;
    }
    const bo = P.bounce ?? 0.45, tapV = (P.tapSpeed ?? 3.2) * K, its = P.iterations ?? 2, inR = R - r, outR = R + RW + r, capR = RW / 2 + r, inX = R - r, outX = R + RW + r;
    for (let it = 0; it < its; it++) {
      head.fill(-1);
      for (let i = 0; i < n; i++) { const gxI = Math.floor(X[i] / cell) + 1, gyI = Math.floor(Y[i] / cell) + 1; if (gxI < 0 || gyI < 0 || gxI >= GW || gyI >= GH) { nxt[i] = -2; continue; } const c = gyI * GW + gxI; nxt[i] = head[c]; head[c] = i; }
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
      for (let i = 0; i < n; i++) {
        // the wrecking ball: heavy and driven, it always wins; the first contact of a substep sets the bounce
        let dx = X[i] - wx, dy = Y[i] - wy;
        const d2 = dx * dx + dy * dy, lim = Rb + r;
        if (d2 < lim * lim && d2 > 1e-12) {
          const d = Math.sqrt(d2); let nx = dx / d, ny = dy / d, sh = lim - d;
          // a ball pinned between the wrecking ball and the bowl wall is batted along the wall ahead of the swing
          const px0 = X[i] - cx, py0 = Y[i] - py, rho = Math.hypot(px0, py0) || 1;
          if (!burst && py0 > 0 && rho > R - r - band) {
            const rx = px0 / rho, ry = py0 / rho, sg = om >= 0 ? 1 : -1; let mx = ry * sg - rx * 0.28, my = -rx * sg - ry * 0.28; const ml = Math.hypot(mx, my); mx /= ml; my /= ml;
            const dm = dx * mx + dy * my; nx = mx; ny = my; sh = -dm + Math.sqrt(Math.max(0, dm * dm - d2 + lim * lim));
          }
          TOUCH[i] = stepNo;
          if (it === 0) {
            const bvx = (X[i] - PX[i]) / h, bvy = (Y[i] - PY[i]) / h, vrel = (wvx - bvx) * nx + (wvy - bvy) * ny;
            X[i] += nx * sh; Y[i] += ny * sh;
            const kv = vrel > 0 ? (1 + eW) * vrel : 0; let vx = bvx + kv * nx, vy = bvy + kv * ny; const vv = Math.hypot(vx, vy); if (vv > vCap) { vx *= vCap / vv; vy *= vCap / vv; }
            PX[i] = X[i] - vx * h; PY[i] = Y[i] - vy * h;
            if (!burst && vrel > vSplit && t - BORN[i] > cool && n < MAX && count < allowed(t)) split(i, nx, ny, vx, vy, vrel);
          } else { X[i] += nx * sh; Y[i] += ny * sh; PX[i] += nx * sh; PY[i] += ny * sh; }
        }
        // the girder and the sides of the frame (the hanger rod and the chain sit behind the balls)
        if (Y[i] < beamBot + r) { const vy = Y[i] - PY[i]; Y[i] = beamBot + r; if (vy < 0) PY[i] = Y[i] + vy * 0.4; }

        if (X[i] < r) { const vx = X[i] - PX[i]; X[i] = r; if (vx < 0) PX[i] = X[i] + vx * 0.5; }
        if (X[i] > W - r) { const vx = X[i] - PX[i]; X[i] = W - r; if (vx > 0) PX[i] = X[i] + vx * 0.5; }
        if (burst) continue;
        // the bowl: a half circle of radius R around the pivot, straight sides up to the lips, round lips
        dx = X[i] - cx; dy = Y[i] - py;
        if (dy > 0) {
          const d = Math.hypot(dx, dy) || 1e-9;
          if (d < lipR) {
            if (d > inR) {
              const nx = dx / d, ny = dy / d, vx = X[i] - PX[i], vy = Y[i] - PY[i], vn = vx * nx + vy * ny;
              X[i] = cx + nx * inR; Y[i] = py + ny * inR;
              if (vn > 0 && TOUCH[i] !== stepNo) { PX[i] = X[i] - (vx - (1 + bo) * vn * nx); PY[i] = Y[i] - (vy - (1 + bo) * vn * ny); if (it === 0 && vn > tapV && fx() < 0.3) events.push({ t: +t.toFixed(4), type: 'tap', x: +(X[i] / W).toFixed(2) }); }
            }
          } else if (d < outR) { const nx = dx / d, ny = dy / d; X[i] = cx + nx * outR; Y[i] = py + ny * outR; }
        } else if (Y[i] >= topY) {
          const ax = Math.abs(dx), sg = dx >= 0 ? 1 : -1;
          if (ax < lipR) { if (ax > inX) { const vx = X[i] - PX[i]; X[i] = cx + sg * inX; if (vx * sg > 0 && TOUCH[i] !== stepNo) PX[i] = X[i] + vx * bo; } }
          else if (ax < outX) X[i] = cx + sg * outX;
        } else {
          for (const sg of [-1, 1]) { const lx = cx + sg * lipR, ddx = X[i] - lx, ddy = Y[i] - topY, dd = Math.hypot(ddx, ddy); if (dd < capR && dd > 1e-9) { X[i] = lx + (ddx / dd) * capR; Y[i] = topY + (ddy / dd) * capR; } }
        }
      }
    }
    // spills: a ball that went over a lip and is now outside the wall
    for (let i = 0; i < n; i++) {
      if (!OUT[i] && Y[i] > topY && Math.abs(X[i] - cx) > lipR && (Y[i] < py || Math.hypot(X[i] - cx, Y[i] - py) > lipR)) {
        OUT[i] = 1; spilled++;
        if (t - lastSpillEv > 0.06) { events.push({ t: +t.toFixed(4), type: 'spill', n: spilled, x: +(X[i] / W).toFixed(2) }); lastSpillEv = t; }
      }
    }
    for (let i = n - 1; i >= 0; i--) if (Y[i] > H + 4 * r) { kill(i); gone++; }
  }

  let sprites = null, fill = 0;
  const capEst = P.capacity ?? Math.round((((Math.PI * R * R) / 2 + 2 * R * (py - topY)) * 0.84) / (Math.PI * r * r) - (Rb * Rb) / (r * r));
  const inBowl = () => { let k = 0; for (let i = 0; i < n; i++) if (!OUT[i]) k++; return k; };
  const pathU = (ctx, rad, ox = 0) => { ctx.beginPath(); ctx.moveTo(cx + ox - rad, topY); ctx.lineTo(cx + ox - rad, py); ctx.arc(cx + ox, py, rad, Math.PI, 0, true); ctx.lineTo(cx + ox + rad, topY); };
  return {
    get t() { return t; }, get count() { return count; }, get countAt() { return countAt; }, get climax() { return climax; },
    events, curves,
    step() {
      for (let i = 0; i < sub; i++) substep();
      for (const sh of shards) { sh.x += sh.vx / fps; sh.y += sh.vy / fps; sh.vy += (1700 * K) / fps; sh.rot += sh.w / fps; }
      for (let i = flashes.length - 1; i >= 0; i--) if (t - flashes[i].t0 > 0.4) flashes.splice(i, 1);
      fill = burst ? 0 : clamp(inBowl() / Math.max(1, capEst));
      curves.count.push(count); curves.swing.push(+((Math.abs(om) * L) / K).toFixed(1)); curves.fill.push(+fill.toFixed(3));
    },
    checksum() { let sx = 0, sy = 0; for (let i = 0; i < n; i++) { sx += X[i] * (1 + (i % 7)); sy += Y[i] * (1 + (i % 5)); } return `${n}|${count}|${sx.toFixed(4)}|${sy.toFixed(4)}|${th.toFixed(6)}|${t.toFixed(6)}`; },
    draw(ctx, { t: now }) {
      if (!sprites) sprites = cols.map((c) => ballSprite(r, c, pal.ballStyle || 'glossy'));
      const steel = pal.steel || '#3a4560', rim = pal.rim || '#4cc9f0', hot = pal.hot || '#ff5a3d', bowlC = pal.bowl || '#2a3348';
      const heat = clamp((fill - 0.65) / 0.35), jit = !burst && heat > 0.5 ? (heat - 0.5) * 4 * K * Math.sin(now * 85) : 0;
      // the bowl's inside: dark glass
      if (!burst) {
        const g = ctx.createLinearGradient(0, topY, 0, py + R);
        g.addColorStop(0, rgba(pal.floor || '#0e1628', 0.55)); g.addColorStop(1, rgba(shade(pal.floor || '#0e1628', -0.3), 0.92));
        ctx.fillStyle = g; pathU(ctx, R, jit); ctx.closePath(); ctx.fill();
      }
      // the hanger rod from the girder to the pivot (behind the balls)
      {
        const g = ctx.createLinearGradient(cx - rodW / 2, 0, cx + rodW / 2, 0); g.addColorStop(0, rgba(shade(steel, -0.3))); g.addColorStop(0.45, rgba(shade(steel, 0.35))); g.addColorStop(1, rgba(shade(steel, -0.45)));
        ctx.fillStyle = g; ctx.fillRect(cx - rodW / 2, beamBot - 2 * K, rodW, py - beamBot + 2 * K);
      }
      // balls
      const sw = sprites[0].width / 2;
      for (let i = 0; i < n; i++) {
        const age = now - BORN[i], k = age < 0.22 ? 0.45 + 0.55 * ease.back(age / 0.22) : 1, spr = sprites[GEN[i] % cols.length];
        if (k === 1) ctx.drawImage(spr, X[i] - sw, Y[i] - sw); else ctx.drawImage(spr, X[i] - sw * k, Y[i] - sw * k, sw * 2 * k, sw * 2 * k);
      }
      // the bowl wall: a thick steel band with a lit inner rim, gauge ticks and round lips; it heats up as it fills
      if (!burst) {
        const wc = mix(bowlC, hot, heat * heat * 0.55), rc = mix(rim, hot, heat);
        ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.lineWidth = RW; ctx.strokeStyle = rgba(wc); pathU(ctx, lipR, jit); ctx.stroke();
        ctx.lineWidth = 2.5 * K; ctx.strokeStyle = rgba(shade(wc, 0.4), 0.8); pathU(ctx, R + RW, jit); ctx.stroke();
        ctx.shadowColor = rgba(rc, 0.9); ctx.shadowBlur = 16 * K; ctx.lineWidth = 4 * K; ctx.strokeStyle = rgba(rc); pathU(ctx, R + 1 * K, jit); ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = rgba(shade(wc, 0.5), 0.7); ctx.lineWidth = 2.5 * K;
        const NT = 36;
        for (let k = 0; k <= NT; k++) { const a = Math.PI - (k / NT) * Math.PI, l = k % 6 ? 0.3 : 0.62; ctx.beginPath(); ctx.moveTo(cx + jit + Math.cos(a) * (R + RW * 0.22), py + Math.sin(a) * (R + RW * 0.22)); ctx.lineTo(cx + jit + Math.cos(a) * (R + RW * (0.22 + l)), py + Math.sin(a) * (R + RW * (0.22 + l))); ctx.stroke(); }
        for (const sg of [-1, 1]) { const lx = cx + jit + sg * lipR; ctx.fillStyle = rgba(shade(wc, 0.25)); ctx.beginPath(); ctx.arc(lx, topY, RW * 0.62, 0, TAU); ctx.fill(); ctx.fillStyle = rgba(shade(wc, -0.4)); ctx.beginPath(); ctx.arc(lx, topY, RW * 0.24, 0, TAU); ctx.fill(); }
      } else {
        const age = now - burstAt, k = clamp(1 - age / 2.2);
        if (k > 0) {
          ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = RW; ctx.strokeStyle = rgba(mix(bowlC, hot, 0.55), k);
          for (const sh of shards) { ctx.save(); ctx.translate(sh.x, sh.y); ctx.rotate(sh.rot); ctx.beginPath(); sh.pts.forEach((p, q) => (q ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); ctx.restore(); }
          ctx.restore();
        }
        if (age < 0.8) { ctx.strokeStyle = rgba('#ffffff', 0.8 * (1 - age / 0.8)); ctx.lineWidth = 12 * K * (1 - age / 0.8) + 1; ctx.beginPath(); ctx.arc(cx, py + R * 0.3, R * (0.5 + 1.2 * ease.out(age / 0.8)), 0, TAU); ctx.stroke(); }
      }
      // split flashes
      for (const f of flashes) {
        const k = (now - f.t0) / 0.4; if (k < 0 || k > 1) continue;
        ctx.strokeStyle = rgba(shade(f.c, 0.45), 0.9 * (1 - k)); ctx.lineWidth = 3 * K * (1 - k) + 0.8; ctx.beginPath(); ctx.arc(f.x, f.y, r * 1.2 + 30 * K * ease.out(k), 0, TAU); ctx.stroke();
      }
      // the girder: an I-beam across the frame with bolts and hazard-striped ends
      {
        const top = beamY - beamH / 2, g = ctx.createLinearGradient(0, top, 0, top + beamH);
        g.addColorStop(0, rgba(shade(steel, 0.35))); g.addColorStop(0.18, rgba(shade(steel, 0.1))); g.addColorStop(0.5, rgba(shade(steel, -0.25))); g.addColorStop(0.82, rgba(shade(steel, 0.05))); g.addColorStop(1, rgba(shade(steel, 0.3)));
        ctx.fillStyle = g; ctx.fillRect(-4, top, W + 8, beamH);
        ctx.fillStyle = rgba(shade(steel, 0.55), 0.6); ctx.fillRect(-4, top, W + 8, 3 * K); ctx.fillRect(-4, top + beamH - 3 * K, W + 8, 3 * K);
        for (let x = 45 * K; x < W; x += 90 * K) for (const yy of [top + beamH * 0.22, top + beamH * 0.78]) { ctx.fillStyle = rgba(shade(steel, -0.5)); ctx.beginPath(); ctx.arc(x, yy, 4 * K, 0, TAU); ctx.fill(); ctx.fillStyle = rgba(shade(steel, 0.45), 0.7); ctx.beginPath(); ctx.arc(x - 1.2 * K, yy - 1.2 * K, 1.6 * K, 0, TAU); ctx.fill(); }
        ctx.save(); ctx.beginPath(); ctx.rect(-4, top + 6 * K, 74 * K, beamH - 12 * K); ctx.rect(W - 70 * K, top + 6 * K, 74 * K, beamH - 12 * K); ctx.clip();
        ctx.fillStyle = rgba(pal.hazard || '#ffc23d'); ctx.fillRect(-4, top, W + 8, beamH); ctx.fillStyle = rgba('#14161c');
        for (let x = -60 * K; x < W + 60 * K; x += 28 * K) { ctx.beginPath(); ctx.moveTo(x, top + beamH); ctx.lineTo(x + 14 * K, top + beamH); ctx.lineTo(x + 14 * K + beamH, top); ctx.lineTo(x + beamH, top); ctx.closePath(); ctx.fill(); }
        ctx.restore();
        // clamp where the rod meets the girder
        ctx.fillStyle = rgba(shade(steel, -0.1)); ctx.fillRect(cx - 30 * K, beamBot - 4 * K, 60 * K, 16 * K); ctx.strokeStyle = rgba(shade(steel, 0.45), 0.8); ctx.lineWidth = 2 * K; ctx.strokeRect(cx - 30 * K, beamBot - 4 * K, 60 * K, 16 * K);
      }
      // chain: links from the pivot to the shackle on top of the ball
      {
        const ux = Math.sin(th), uy = Math.cos(th), top = L - Rb - 14 * K, link = 15 * K, nl = Math.floor(top / link);
        ctx.save(); ctx.lineWidth = 4.5 * K; ctx.strokeStyle = rgba(pal.chain || '#c3cad9');
        for (let k = 0; k < nl; k++) {
          const s0 = k * link + link / 2, lx = cx + ux * s0, ly = py + uy * s0;
          ctx.save(); ctx.translate(lx, ly); ctx.rotate(Math.atan2(uy, ux)); ctx.beginPath();
          if (k % 2 === 0) ctx.ellipse(0, 0, link * 0.62, 5 * K, 0, 0, TAU); else { ctx.moveTo(-link * 0.55, 0); ctx.lineTo(link * 0.55, 0); }
          ctx.stroke(); ctx.restore();
        }
        ctx.restore();
        ctx.fillStyle = rgba(shade(steel, 0.5)); ctx.beginPath(); ctx.arc(cx, py, 15 * K, 0, TAU); ctx.fill(); ctx.fillStyle = rgba(shade(steel, -0.45)); ctx.beginPath(); ctx.arc(cx, py, 6 * K, 0, TAU); ctx.fill();
        const sx = cx + ux * (L - Rb - 4 * K), sy = py + uy * (L - Rb - 4 * K);
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(-th); ctx.fillStyle = rgba(shade(steel, 0.2)); ctx.fillRect(-14 * K, -10 * K, 28 * K, 20 * K); ctx.strokeStyle = rgba(shade(steel, 0.55), 0.8); ctx.lineWidth = 2 * K; ctx.strokeRect(-14 * K, -10 * K, 28 * K, 20 * K); ctx.restore();
      }
      // the wrecking ball: dark steel with a hazard band that turns with the swing
      {
        const wc = pal.wreck || '#5a637a', g = ctx.createRadialGradient(wx - Rb * 0.35, wy - Rb * 0.4, Rb * 0.08, wx, wy, Rb);
        g.addColorStop(0, rgba(shade(wc, 0.55))); g.addColorStop(0.45, rgba(wc)); g.addColorStop(1, rgba(shade(wc, -0.6)));
        ctx.save(); ctx.beginPath(); ctx.arc(wx, wy, Rb, 0, TAU); ctx.fillStyle = g; ctx.fill(); ctx.clip();
        ctx.translate(wx, wy); ctx.rotate(-th);
        const bh = Rb * 0.34; ctx.fillStyle = rgba(pal.hazard || '#ffc23d', 0.95); ctx.fillRect(-Rb, -bh / 2, 2 * Rb, bh);
        ctx.fillStyle = rgba('#14161c', 0.9);
        for (let x = -Rb * 1.6; x < Rb * 1.6; x += 26 * K) { ctx.beginPath(); ctx.moveTo(x, bh / 2); ctx.lineTo(x + 13 * K, bh / 2); ctx.lineTo(x + 13 * K + bh, -bh / 2); ctx.lineTo(x + bh, -bh / 2); ctx.closePath(); ctx.fill(); }
        ctx.restore();
        const shd = ctx.createRadialGradient(wx, wy, Rb * 0.55, wx, wy, Rb); shd.addColorStop(0, 'rgba(0,0,0,0)'); shd.addColorStop(1, 'rgba(0,0,0,0.45)');
        ctx.fillStyle = shd; ctx.beginPath(); ctx.arc(wx, wy, Rb, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.beginPath(); ctx.ellipse(wx - Rb * 0.38, wy - Rb * 0.42, Rb * 0.22, Rb * 0.12, -0.6, 0, TAU); ctx.fill();
        ctx.strokeStyle = rgba(shade(wc, 0.3), 0.6); ctx.lineWidth = 2 * K; ctx.beginPath(); ctx.arc(wx, wy, Rb - 1 * K, 0, TAU); ctx.stroke();
      }
    },
  };
}
