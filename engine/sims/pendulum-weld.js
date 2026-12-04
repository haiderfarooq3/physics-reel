// pendulum-weld: a double pendulum swings through floating blocks. Every block it touches welds on where it hit,
// adds its mass and inertia to that arm, and counts. Two rigid bodies in generalised coordinates (theta1, theta2),
// Lagrange equations integrated with RK4 at a fixed substep. A capture keeps the generalised momentum (M * omega),
// then a gentle energy keeper holds energy per unit mass so the swing stays lively as it gets heavier.
import { RNG } from '../core/rng.js';
import { gradient, rgba, hex, shade, mix, roundRect, clamp, ease } from '../core/gfx.js';

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {};
  const rng = RNG(preset.seed ?? 1), fx = rng.fork(2);
  const K = Math.min(W, H) / 1080;
  const px = W / 2, py = H * (P.pivotY ?? 0.455);
  const L1 = (P.arm1 ?? 190) * K, L2 = (P.arm2 ?? 165) * K, armR = (P.armWidth ?? 11) * K / 2;
  const g = (P.gravity ?? 2200) * K, sub = P.substeps ?? 8, h = 1 / fps / sub;
  const bs = (P.block ?? 32) * K, mb = P.blockMass ?? 0.16, N = P.blocks ?? 102;
  const field = (P.field ?? 470) * K, deg = Math.PI / 180;

  // bodies: first moment S (mass * centre, body frame) and inertia I about the body's own hinge
  const b1 = { m: 1, Sx: L1 / 2, Sy: 0, I: L1 * L1 / 3, blocks: [] };
  const tipM = P.tipMass ?? 0.7, knob = P.jointMass ?? 0.25;
  const b2 = { m: 1 + tipM + knob, Sx: L2 / 2 + tipM * L2, Sy: 0, I: L2 * L2 / 3 + tipM * L2 * L2, blocks: [] };
  let th1 = (P.start?.[0] ?? 95) * deg, th2 = (P.start?.[1] ?? 140) * deg, w1 = (P.startSpin?.[0] ?? 0), w2 = (P.startSpin?.[1] ?? 0);

  const massMatrix = (t1, t2) => { const phi = t2 - t1, c = L1 * (b2.Sx * Math.cos(phi) - b2.Sy * Math.sin(phi)); return [b1.I + b2.m * L1 * L1, c, b2.I]; };
  function acc(t1, t2, o1, o2, out) {
    const phi = t2 - t1, cp = Math.cos(phi), sp = Math.sin(phi);
    const M12 = L1 * (b2.Sx * cp - b2.Sy * sp), cd = L1 * (-b2.Sx * sp - b2.Sy * cp);
    const M11 = b1.I + b2.m * L1 * L1, M22 = b2.I;
    const S1x = b1.Sx + b2.m * L1, S1y = b1.Sy;
    const dV1 = g * (S1x * Math.cos(t1) - S1y * Math.sin(t1)), dV2 = g * (b2.Sx * Math.cos(t2) - b2.Sy * Math.sin(t2));
    const damp = P.damping ?? 0;
    const r1 = -cd * o2 * o2 - dV1 - damp * o1, r2 = cd * o1 * o1 - dV2 - damp * (o2 - o1);
    const det = M11 * M22 - M12 * M12;
    out[0] = (r1 * M22 - M12 * r2) / det; out[1] = (M11 * r2 - M12 * r1) / det;
  }
  function energy() {
    const [M11, M12, M22] = massMatrix(th1, th2);
    const T = 0.5 * M11 * w1 * w1 + 0.5 * M22 * w2 * w2 + M12 * w1 * w2;
    const S1x = b1.Sx + b2.m * L1, S1y = b1.Sy;
    const V = g * (S1x * Math.sin(th1) + S1y * Math.cos(th1) + b2.Sx * Math.sin(th2) + b2.Sy * Math.cos(th2));
    return { T, V };
  }
  const a = [0, 0], k1 = [0, 0], k2 = [0, 0], k3 = [0, 0], k4 = [0, 0];
  function rk4() {
    acc(th1, th2, w1, w2, k1);
    acc(th1 + 0.5 * h * w1, th2 + 0.5 * h * w2, w1 + 0.5 * h * k1[0], w2 + 0.5 * h * k1[1], k2);
    acc(th1 + 0.5 * h * (w1 + 0.5 * h * k1[0]), th2 + 0.5 * h * (w2 + 0.5 * h * k1[1]), w1 + 0.5 * h * k2[0], w2 + 0.5 * h * k2[1], k3);
    acc(th1 + h * (w1 + 0.5 * h * k2[0]), th2 + h * (w2 + 0.5 * h * k2[1]), w1 + h * k3[0], w2 + h * k3[1], k4);
    th1 += h * (w1 + (h / 6) * (k1[0] + k2[0] + k3[0])); th2 += h * (w2 + (h / 6) * (k1[1] + k2[1] + k3[1]));
    w1 += (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]); w2 += (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
  }

  // floating blocks (Poisson darts in a disc around the pivot, clear of the starting arms)
  const segD2 = (x, y, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy; let u = l ? ((x - ax) * dx + (y - ay) * dy) / l : 0; u = u < 0 ? 0 : u > 1 ? 1 : u; const ex = ax + u * dx - x, ey = ay + u * dy - y; return ex * ex + ey * ey; };
  // floating blocks: a few are there from the start, the rest float in over time (spawnEvery), never more than `visible` at once
  const total = N, free = [];
  let spawned = 0, nextSpawn = P.spawnFrom ?? 0.6;
  function trySpawn(tt, now, wbList) {
    const c1 = Math.cos(th1), s1 = Math.sin(th1), jx = L1 * c1, jy = L1 * s1, tx = jx + L2 * Math.cos(th2), ty = jy + L2 * Math.sin(th2);
    for (let tries = 0; tries < 80; tries++) {
      const r = field * Math.sqrt(rng.range(((P.innerClear ?? 80) * K / field) ** 2, 1)), an = rng() * Math.PI * 2, x = r * Math.cos(an), y = r * Math.sin(an);
      if (segD2(x, y, 0, 0, jx, jy) < (bs * 2.2) ** 2 || segD2(x, y, jx, jy, tx, ty) < (bs * 2.2) ** 2) continue;
      if (free.some((b) => b.alive && (b.x - x) ** 2 + (b.y - y) ** 2 < (bs * (P.spacing ?? 2.2)) ** 2)) continue;
      if (wbList.some((q) => (q[0] - x) ** 2 + (q[1] - y) ** 2 < (bs * 1.9) ** 2)) continue;
      free.push({ x, y, x0: x, y0: y, rot: rng() * Math.PI, spin: rng.range(-0.3, 0.3), ph: rng() * 6.28, ph2: rng() * 6.28, alive: true, born: now ? -9 : tt, age0: tt });
      spawned++; return true;
    }
    return false;
  }  const col = gradient(pal.blocks || ['#22e4ff', '#7b5cff', '#ff3fb4', '#ff8a1f', '#ffe14d']);

  let t = 0, count = 0, countAt = -9, climax = null;
  const worldBlocks = () => { const c1 = Math.cos(th1), s1 = Math.sin(th1), c2 = Math.cos(th2), s2 = Math.sin(th2), jx = L1 * c1, jy = L1 * s1, out = []; for (const q of b1.blocks) out.push([c1 * q.x - s1 * q.y, s1 * q.x + c1 * q.y]); for (const q of b2.blocks) out.push([jx + c2 * q.x - s2 * q.y, jy + s2 * q.x + c2 * q.y]); return out; };
  for (let i = 0; i < (P.startBlocks ?? P.visible ?? 12); i++) trySpawn(0, true, []);
  const events = [], curves = { swing: [] }, sparks = [], rings = [], trail = [];
  const M0 = b1.m + b2.m, E0 = energy(), eps = (E0.T + E0.V) / M0 * (P.energy ?? 1);
  let reach = L1 + L2;

  const freePos = (b, tt) => { const bob = (P.bob ?? 3) * K; return [b.x + bob * Math.sin(1.3 * tt + b.ph), b.y + bob * Math.cos(1.1 * tt + b.ph2), b.rot + b.spin * tt]; };
  const ready = (b, tt) => tt - b.born > (P.fadeIn ?? 0.45);

  function weld(b, body, x, y, ang, c1, s1, c2, s2, jx, jy) {
    // generalised momentum before
    const [A11, A12, A22] = massMatrix(th1, th2), p1 = A11 * w1 + A12 * w2, p2 = A12 * w1 + A22 * w2;
    let lx, ly, la;
    if (body === 1) { lx = c1 * x + s1 * y; ly = -s1 * x + c1 * y; la = ang - th1; }
    else { const dx = x - jx, dy = y - jy; lx = c2 * dx + s2 * dy; ly = -s2 * dx + c2 * dy; la = ang - th2; }
    const B = body === 1 ? b1 : b2, rr = lx * lx + ly * ly;
    B.m += mb; B.Sx += mb * lx; B.Sy += mb * ly; B.I += mb * (rr + bs * bs / 6);
    count++; countAt = t;
    B.blocks.push({ x: lx, y: ly, a: la, n: count, at: t });
    const [N11, N12, N22] = massMatrix(th1, th2), det = N11 * N22 - N12 * N12;
    w1 = (p1 * N22 - N12 * p2) / det; w2 = (N11 * p2 - N12 * p1) / det;
    b.alive = false;
    // contact speed for the sound
    let vx, vy; if (body === 1) { vx = -w1 * y; vy = w1 * x; } else { vx = -w1 * jy - w2 * (y - jy); vy = w1 * jx + w2 * (x - jx); }
    const sx = px + x, sy = py - y, c = col((count - 1) / Math.max(1, total - 1));
    events.push({ t: +t.toFixed(4), type: 'weld', n: count, x: +(sx / W).toFixed(3), v: +(Math.hypot(vx, vy) / K).toFixed(1) });
    rings.push({ x: sx, y: sy, t0: t, c });
    for (let i = 0; i < (P.sparks ?? 12); i++) { const an = fx() * Math.PI * 2, sp = fx.range(120, 520) * K; sparks.push({ x: sx, y: sy, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, life: fx.range(0.35, 0.8), age: 0, c }); }
    if (count === total && spawned === total && climax == null) { climax = t; events.push({ t: +t.toFixed(4), type: 'climax', n: count }); }
  }

  function substep() {
    rk4(); t += h;
    const c1 = Math.cos(th1), s1 = Math.sin(th1), c2 = Math.cos(th2), s2 = Math.sin(th2);
    const jx = L1 * c1, jy = L1 * s1, tx = jx + L2 * c2, ty = jy + L2 * s2;
    // welded block centres in world space
    const wb = [];
    for (const q of b1.blocks) wb.push([c1 * q.x - s1 * q.y, s1 * q.x + c1 * q.y, 1]);
    for (const q of b2.blocks) wb.push([jx + c2 * q.x - s2 * q.y, jy + s2 * q.x + c2 * q.y, 2]);
    const armHit = (bs * 0.5 + armR + 1.5 * K) ** 2, blockHit = (bs * (P.touch ?? 1.0)) ** 2, far = (reach + bs * 1.5) ** 2;
    for (const b of free) {
      if (!b.alive || !ready(b, t)) continue;
      const [x, y, ang] = freePos(b, t);
      if (x * x + y * y > far) continue;
      let body = 0;
      if (segD2(x, y, jx, jy, tx, ty) < armHit) body = 2;
      else if (segD2(x, y, 0, 0, jx, jy) < armHit) body = 1;
      else for (const q of wb) { const dx = q[0] - x, dy = q[1] - y; if (dx * dx + dy * dy < blockHit) { body = q[2]; break; } }
      if (body) {
        weld(b, body, x, y, ang, c1, s1, c2, s2, jx, jy);
        const d = Math.hypot(x, y) + bs; if (d > reach) reach = d;
      }
    }
  }

  return {
    get t() { return t; }, get count() { return count; }, get countAt() { return countAt; }, get climax() { return climax; },
    events, curves,
    step() {
      for (let i = 0; i < sub; i++) substep();
      // keep the energy per unit mass (lively swing), gently
      const M = b1.m + b2.m, { T, V } = energy(), Tt = eps * M - V;
      if (T > 1e-9 && Tt > 0) { const s = clamp(Math.sqrt(Tt / T), 1 - (P.keep ?? 0.03), 1 + (P.keep ?? 0.03)); w1 *= s; w2 *= s; }
      const cap = P.maxSpin ?? 16; const m = Math.max(Math.abs(w1), Math.abs(w2)); if (m > cap) { w1 *= cap / m; w2 *= cap / m; }
      // drift: a block that has floated for a while drifts toward the pivot (faster the longer it waits), so every run ends
      const dA = P.driftAfter ?? 2.5;
      for (const b of free) { if (!b.alive) continue; const age = t - b.age0, d = Math.hypot(b.x, b.y); if (age > dA && d > 1) { const v = ((P.drift ?? 12) + (P.driftGrow ?? 5) * (age - dA)) * K / fps, k = Math.max(0, d - v) / d; b.x *= k; b.y *= k; } }
      // float new blocks in
      const alive = free.reduce((n, b) => n + (b.alive ? 1 : 0), 0);
      if (spawned < total && alive < (P.visible ?? 12) && t >= nextSpawn && trySpawn(t, false, worldBlocks())) nextSpawn = t + (P.spawnEvery ?? 0.3);
      for (const s of sparks) { s.age += 1 / fps; s.x += s.vx / fps; s.y += s.vy / fps; s.vx *= 0.93; s.vy *= 0.93; }
      for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].age > sparks[i].life) sparks.splice(i, 1);
      for (let i = rings.length - 1; i >= 0; i--) if (t - rings[i].t0 > 0.6) rings.splice(i, 1);
      const jx = L1 * Math.cos(th1), jy = L1 * Math.sin(th1), tx = jx + L2 * Math.cos(th2), ty = jy + L2 * Math.sin(th2);
      trail.push([px + tx, py - ty]); if (trail.length > (P.trail ?? 9)) trail.shift();
      curves.swing.push(+(Math.hypot(-w1 * jy - w2 * (ty - jy), w1 * jx + w2 * (tx - jx)) / K).toFixed(1));
    },
    checksum() { return `${th1.toFixed(9)}|${th2.toFixed(9)}|${w1.toFixed(9)}|${w2.toFixed(9)}|${count}|${t.toFixed(6)}`; },
    draw(ctx, { t: now }) {
      const c1 = Math.cos(th1), s1 = Math.sin(th1), c2 = Math.cos(th2), s2 = Math.sin(th2);
      const jx = L1 * c1, jy = L1 * s1, tx = jx + L2 * c2, ty = jy + L2 * s2;
      const sq = (x, y, ang, fillC, strokeC, lw, alpha = 1, scale = 1) => {
        ctx.save(); ctx.translate(px + x, py - y); ctx.rotate(-ang); const s = bs * scale;
        roundRect(ctx, -s / 2, -s / 2, s, s, s * 0.2);
        if (fillC) { ctx.fillStyle = rgba(fillC, alpha); ctx.fill(); }
        if (strokeC) { ctx.lineWidth = lw; ctx.strokeStyle = rgba(strokeC, alpha); ctx.stroke(); }
        ctx.restore();
      };
      // free blocks: dim glass outlines
      const fc = hex(pal.free || '#3b4a72');
      for (const b of free) { if (!b.alive) continue; const [x, y, ang] = freePos(b, t), k = clamp((t - b.born) / (P.fadeIn ?? 0.45)); if (k <= 0) continue; sq(x, y, ang, fc, shade(fc, 0.3), 2.5 * K, 0.62 * k, ease.back(k)); }
      // tip trail
      if (trail.length > 1) { ctx.lineCap = 'round'; for (let i = 1; i < trail.length; i++) { const f = i / trail.length; ctx.strokeStyle = rgba(pal.trail || '#9fe8ff', 0.28 * f); ctx.lineWidth = armR * 2 * f; ctx.beginPath(); ctx.moveTo(trail[i - 1][0], trail[i - 1][1]); ctx.lineTo(trail[i][0], trail[i][1]); ctx.stroke(); } }
      // welded blocks: lit tiles in palette order
      const drawWelded = (B, ox, oy, c, s, th) => {
        for (const q of B.blocks) {
          const x = ox + c * q.x - s * q.y, y = oy + s * q.x + c * q.y, age = now - q.at, base = col((q.n - 1) / Math.max(1, total - 1));
          const flash = clamp(1 - age / 0.22), pop = 1 + 0.35 * Math.exp(-age * 18);
          const fillC = mix(base, [255, 255, 255], flash * 0.85);
          sq(x, y, q.a + th, fillC, shade(base, 0.45), 2 * K, 1, pop);
          sq(x, y, q.a + th, shade(base, 0.5), null, 0, 0.32, 0.5 * pop);
        }
      };
      drawWelded(b1, 0, 0, c1, s1, th1);
      drawWelded(b2, jx, jy, c2, s2, th2);
      // arms
      ctx.lineCap = 'round'; ctx.strokeStyle = rgba(pal.arms || '#f4f7ff'); ctx.lineWidth = armR * 2;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + jx, py - jy); ctx.lineTo(px + tx, py - ty); ctx.stroke();
      ctx.fillStyle = rgba(pal.arms || '#f4f7ff');
      ctx.beginPath(); ctx.arc(px + jx, py - jy, armR * 1.55, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(px + tx, py - ty, armR * 1.75, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 3 * K; ctx.strokeStyle = rgba(pal.arms || '#f4f7ff'); ctx.fillStyle = rgba(preset.background?.top || '#05060c');
      ctx.beginPath(); ctx.arc(px, py, armR * 2.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // weld flashes
      for (const r of rings) { const k = (now - r.t0) / 0.6; if (k < 0 || k > 1) continue; ctx.strokeStyle = rgba(shade(r.c, 0.4), 0.9 * (1 - k)); ctx.lineWidth = 4 * K * (1 - k) + 1; ctx.beginPath(); ctx.arc(r.x, r.y, bs * (0.6 + 1.8 * Math.sqrt(k)), 0, Math.PI * 2); ctx.stroke(); }
      for (const s of sparks) { const k = s.age / s.life; ctx.fillStyle = rgba(shade(s.c, 0.5), 1 - k); ctx.beginPath(); ctx.arc(s.x, s.y, 3.2 * K * (1 - k * 0.6), 0, Math.PI * 2); ctx.fill(); }
    },
  };
}
