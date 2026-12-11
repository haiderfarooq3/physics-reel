// flood-climb: a race up a staircase with the water rising behind. A few round climbers start at the bottom and hop
// up a corridor of steps. Rams punch out of every riser on their own beat and knock whoever stands in front of them
// back down. The water climbs the whole time, a little faster as it goes; a climber it catches is out. The first one
// to touch the flag at the top wins, and the water stops.
// Climbers are verlet circles with gravity against axis-aligned boxes (steps, ceiling, rams); each one decides when
// and how hard to jump from its own seeded stream; fixed substeps, so the same seed gives the same race.
import { RNG } from '../core/rng.js';
import { rgba, shade, mix, clamp, ease } from '../core/gfx.js';

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {};
  const rng = RNG(preset.seed ?? 1), fx = rng.fork(9);
  const K = Math.min(W, H) / 1080, TAU = Math.PI * 2;
  const N = P.steps ?? 8, size = (P.size ?? 980) * K;
  const x0 = (W - size) / 2, top = H * (P.top ?? 0.2), y0 = top + size; // stage square
  const F = P.floor ?? 2, sw = size / (N + F), sh = (size - (P.headroom ?? 0.1) * size) / (N + 1), cH = (P.corridor ?? 2.1) * sh;
  const xR = x0 + size, sub = P.substeps ?? 6, h = 1 / fps / sub, g = (P.gravity ?? 2600) * K;
  const yOf = (i) => y0 - (i + 1) * sh; // top of step i (i = -1 is the ground floor = y0)
  const sx = (i) => (i < 0 ? x0 : x0 + (i + F) * sw); // left edge of step i (level -1 starts at the left wall)
  // solid boxes: step blocks (right side) and ceiling blocks (upper left)
  const solids = [];
  solids.push([x0 - 200 * K, y0, xR + 200 * K, y0 + 400 * K]); // ground
  for (let i = 0; i < N; i++) solids.push([sx(i), yOf(i), xR + 200 * K, y0]);
  for (let i = -1; i < N; i++) solids.push([x0 - 200 * K, top - 400 * K, sx(i), yOf(i) - cH]);
  solids.push([xR, top - 400 * K, xR + 200 * K, y0]); // right wall
  solids.push([x0 - 200 * K, top - 400 * K, x0, y0]); // left wall
  const flagX = sx(N - 1) + 0.5 * sw, flagY = yOf(N - 1) + 0; // the last step is the goal platform (i = N - 1)

  // rams: one in each riser i (1..N-1) punching left along step i - 1's floor
  const ramH = (P.ramHeight ?? 0.42) * sh, ramLen = (P.ramReach ?? 0.82) * sw;
  const rams = []; for (let i = 1; i < N; i++) rams.push({ i, x: sx(i), y: yOf(i - 1), ext: 0, phase: fx.range(0, 1), period: (P.ramEvery ?? 2.4) * fx.range(0.75, 1.3), lastHit: -9 });
  const ramExt = (rm, tt) => { const u = ((tt / rm.period + rm.phase) % 1 + 1) % 1, out = P.ramOut ?? 0.1, hold = P.ramHold ?? 0.25, back = P.ramBack ?? 0.35; if (u < out) return ease.out(u / out); if (u < out + hold) return 1; if (u < out + hold + back) return 1 - (u - out - hold) / back; return 0; };
  const ramBox = (rm) => [rm.x - rm.ext * ramLen, rm.y - ramH, rm.x, rm.y - 2 * K];

  // climbers
  const names = P.names || ['ORANGE', 'CYAN', 'LIME', 'VIOLET'], cols = pal.climbers || ['#ff8a3d', '#2ed3e6', '#9be62e', '#a77bff'];
  const r = (P.climber ?? 0.3) * sh;
  const C = names.map((name, k) => {
    const x = x0 + F * sw * (0.12 + 0.76 * ((k + 0.5) / names.length)), y = y0 - r - 1;
    return { name, col: cols[k % cols.length], x, y, px: x, py: y, alive: true, out: -1, ground: false, cool: fx.range(0.2, 0.9), rs: rng.fork(20 + k), best: -1, face: 1, squash: 0, lastJump: -9 };
  });
  const water = { y: y0 + (P.waterStart ?? 40) * K };
  let t = 0, count = C.length, countAt = -9, climax = null, winner = null;
  const events = [], curves = { level: [], count: [] }, splashes = [];

  function hitBox(c, b, moving) {
    const qx = clamp(c.x, b[0], b[2]), qy = clamp(c.y, b[1], b[3]), dx = c.x - qx, dy = c.y - qy, d2 = dx * dx + dy * dy;
    if (d2 >= r * r) return 0;
    let nx, ny, pen;
    if (d2 > 1e-12) { const d = Math.sqrt(d2); nx = dx / d; ny = dy / d; pen = r - d; }
    else { const l = c.x - b[0], rr = b[2] - c.x, u = c.y - b[1], dd = b[3] - c.y, m = Math.min(l, rr, u, dd); if (m === l) { nx = -1; ny = 0; pen = l + r; } else if (m === rr) { nx = 1; ny = 0; pen = rr + r; } else if (m === u) { nx = 0; ny = -1; pen = u + r; } else { nx = 0; ny = 1; pen = dd + r; } }
    c.x += nx * pen; c.y += ny * pen;
    const vx = c.x - c.px, vy = c.y - c.py, vn = vx * nx + vy * ny;
    if (vn < 0) { const bo = P.bounce ?? 0.25, fr = P.friction ?? 0.18; const tx = vx - vn * nx, ty = vy - vn * ny; c.px = c.x - (tx * (1 - fr) - bo * vn * nx); c.py = c.y - (ty * (1 - fr) - bo * vn * ny); }
    if (ny < -0.7) c.ground = true;
    if (moving) { c.px = c.x + (P.ramKick ?? 900) * K * h; c.py = c.y + (P.ramLift ?? 300) * K * h; }
    return 1;
  }
  const stepIndex = (c) => { let best = -1; for (let i = 0; i < N; i++) if (c.x > sx(i) - r * 0.2 && c.y < yOf(i) + 2) best = i; return best; };

  function substep() {
    t += h;
    if (climax == null) { const v = ((P.waterSpeed ?? 16) + (P.waterAccel ?? 0.55) * t) * K; water.y -= v * h; }
    for (const rm of rams) rm.ext = ramExt(rm, t);
    for (const c of C) {
      if (!c.alive) { // sinks slowly, drifts
        c.py = c.y - 30 * K * h; c.y += 30 * K * h * 0.4; continue;
      }
      const vx = (c.x - c.px) * 0.9995, vy = (c.y - c.py) * 0.9995; c.px = c.x; c.py = c.y;
      c.x += vx; c.y += vy + g * h * h;
      c.ground = false;
    }
    for (let it = 0; it < 2; it++) {
      for (const c of C) {
        if (!c.alive) continue;
        for (const b of solids) hitBox(c, b, false);
        for (const rm of rams) if (rm.ext > 0.02) { const was = hitBox(c, ramBox(rm), rm.ext < 1 && rm.ext > 0); if (was && t - rm.lastHit > 0.3 && it === 0) { rm.lastHit = t; events.push({ t: +t.toFixed(4), type: 'ram', who: c.name, step: rm.i }); } }
      }
      for (let a = 0; a < C.length; a++) for (let b = a + 1; b < C.length; b++) {
        const A = C[a], Bc = C[b]; if (!A.alive || !Bc.alive) continue;
        const dx = Bc.x - A.x, dy = Bc.y - A.y, d = Math.hypot(dx, dy); if (d < 2 * r && d > 1e-9) { const p = (2 * r - d) / 2 / d; A.x -= dx * p; A.y -= dy * p; Bc.x += dx * p; Bc.y += dy * p; if (dy / d > 0.7) A.ground = true; else if (dy / d < -0.7) Bc.ground = true; if (it === 0 && fx() < 0.2) events.push({ t: +t.toFixed(4), type: 'bump' }); }
      }
    }
    for (const c of C) {
      if (!c.alive) continue;
      const si = stepIndex(c); if (si > c.best) { c.best = si; events.push({ t: +t.toFixed(4), type: 'step', who: c.name, n: si + 1 }); }
      if (c.y + r * 0.2 > water.y) { // caught by the water
        c.alive = false; c.out = t; count--; countAt = t; splashes.push({ x: c.x, t0: t, col: c.col });
        events.push({ t: +t.toFixed(4), type: 'splash', who: c.name, n: count });
        if (count === 1 && climax == null && P.lastStanding !== false) { /* keep racing: only the flag ends it */ }
        continue;
      }
      if (climax == null && c.x > flagX - sw * 0.35 && c.y < yOf(N - 1) + 1) { winner = c; climax = t; countAt = t; events.push({ t: +t.toFixed(4), type: 'climax', who: c.name, n: count }); }
      c.cool -= h;
      if (c.ground && c.cool <= 0 && climax == null) {
        const R2 = c.rs; // decide a hop: mostly up the stairs, sometimes a short hop or a pause
        // aim at a spot on the next step (or a short hop on this one); the aim is a little off, so some jumps fall short
        const cur = stepIndex(c), big = cur < N - 1 && R2() < (P.bigJump ?? 0.72), L = big ? cur + 1 : cur;
        const dh = (L - cur) * sh, apex = dh + R2.range(P.apexMin ?? 0.35, P.apexMax ?? 0.7) * sh;
        const vy = -Math.sqrt(2 * g * apex), T = -vy / g + Math.sqrt(2 * (apex - dh) / g);
        const tx = L < 0 ? x0 + F * sw * R2.range(0.15, 0.85) : sx(L) + sw * R2.range(0.3, big ? 0.75 : 0.9);
        const vx = ((tx - c.x) / T) * R2.range(1 - (P.aimError ?? 0.15), 1 + (P.aimError ?? 0.15) * 0.6);
        c.px = c.x - vx * h; c.py = c.y - vy * h; c.cool = R2.range(P.waitMin ?? 0.25, P.waitMax ?? 1.0); c.squash = 1; c.lastJump = t;
        events.push({ t: +t.toFixed(4), type: 'jump', who: c.name, big: big ? 1 : 0 });
      }
      c.face = (c.x - c.px) >= 0 ? 1 : -1;
      c.squash = Math.max(0, c.squash - h * 5);
    }
  }

  return {
    get t() { return t; }, get count() { return count; }, get countAt() { return countAt; }, get climax() { return climax; },
    get winner() { return winner && winner.name; },
    events, curves,
    step() { for (let i = 0; i < sub; i++) substep(); curves.level.push(clamp((y0 - water.y) / size)); curves.count.push(count); for (let i = splashes.length - 1; i >= 0; i--) if (t - splashes[i].t0 > 1.2) splashes.splice(i, 1); },
    checksum() { return C.map((c) => `${c.x.toFixed(3)},${c.y.toFixed(3)},${c.alive}`).join('|') + `|${water.y.toFixed(3)}|${t.toFixed(5)}`; },
    draw(ctx, { t: now }) {
      const wall = pal.wall || '#1f2a3d', wallHi = pal.wallHi || '#33445f', air = pal.air || '#f3ead8', wat = pal.water || '#1f6fd1', ramC = pal.ram || '#ffcf3d';
      // corridor (air) inside the stage, then the solid blocks over it
      ctx.fillStyle = rgba(air); ctx.fillRect(x0, top, size, size);
      // faint grid on the air
      ctx.strokeStyle = rgba(shade(air, -0.08), 0.8); ctx.lineWidth = 1.5 * K;
      for (let x = x0; x <= xR; x += sw / 2) { ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, y0); ctx.stroke(); }
      for (let y = y0; y >= top; y -= sh / 2) { ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(xR, y); ctx.stroke(); }
      ctx.save(); ctx.beginPath(); ctx.rect(x0, top, size, size); ctx.clip();
      for (const b of solids) {
        const gr = ctx.createLinearGradient(0, b[1], 0, b[3]); gr.addColorStop(0, rgba(wallHi)); gr.addColorStop(1, rgba(wall));
        ctx.fillStyle = gr; ctx.fillRect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
      }
      // brick lines on the blocks
      ctx.strokeStyle = rgba(shade(wall, -0.35), 0.6); ctx.lineWidth = 2 * K;
      for (let y = top; y < y0; y += sh / 2) { ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(xR, y); ctx.stroke(); }
      // the air again over the brick lines where the corridor is (so lines only show on the walls)
      ctx.fillStyle = rgba(air);
      for (let i = -1; i < N; i++) { const xa = sx(i), xb = i + 1 < N ? sx(i + 1) : xR, ya = yOf(i) - cH, yb = yOf(i); ctx.fillRect(xa, Math.max(top, ya), xb - xa, yb - Math.max(top, ya)); }
      // step edges
      ctx.strokeStyle = rgba(pal.edge || '#ffffff', 0.85); ctx.lineWidth = 4 * K;
      for (let i = -1; i < N - 1; i++) { ctx.beginPath(); ctx.moveTo(sx(i), yOf(i)); ctx.lineTo(sx(i + 1), yOf(i)); ctx.lineTo(sx(i + 1), yOf(i + 1)); ctx.stroke(); }
      // rams: a housing in the riser and a striped piston head
      for (const rm of rams) {
        const b = ramBox(rm), len = b[2] - b[0];
        ctx.fillStyle = rgba(shade(wall, -0.3)); ctx.fillRect(rm.x - 3 * K, b[1] - 6 * K, 16 * K, ramH + 4 * K);
        if (len > 2) {
          ctx.fillStyle = rgba('#aab3c5'); ctx.fillRect(b[0] + 14 * K, b[1] + ramH * 0.3, Math.max(0, len - 14 * K), ramH * 0.4);
          const hg = ctx.createLinearGradient(0, b[1], 0, b[3]); hg.addColorStop(0, rgba(shade(ramC, 0.3))); hg.addColorStop(1, rgba(shade(ramC, -0.3)));
          ctx.fillStyle = hg; ctx.fillRect(b[0], b[1], 16 * K, ramH - 2 * K);
          ctx.fillStyle = rgba('#1a1a1a', 0.8); for (let y = b[1] + 4 * K; y < b[3] - 4 * K; y += 12 * K) ctx.fillRect(b[0] + 3 * K, y, 10 * K, 5 * K);
        }
      }
      // flag on the goal step
      const fy = yOf(N - 1), fxp = flagX + sw * 0.15;
      ctx.strokeStyle = rgba('#e8e8e8'); ctx.lineWidth = 5 * K; ctx.beginPath(); ctx.moveTo(fxp, fy); ctx.lineTo(fxp, fy - sh * 1.4); ctx.stroke();
      const fw = sw * 0.42, fh = sh * 0.6, wave = Math.sin(now * 6) * 4 * K;
      for (let a = 0; a < 4; a++) for (let b2 = 0; b2 < 3; b2++) { ctx.fillStyle = (a + b2) % 2 ? '#111' : '#fff'; ctx.fillRect(fxp + (a * fw) / 4, fy - sh * 1.4 + (b2 * fh) / 3 + (a % 2 ? wave * 0.3 : 0), fw / 4 + 0.5, fh / 3 + 0.5); }
      // climbers: round bodies with big eyes; the winner wears a crown at the end
      for (const c of C) {
        const sq = c.alive ? c.squash : 0, k = c.alive ? 1 : clamp(1 - (now - c.out) / 1.4);
        if (k <= 0) continue;
        ctx.save(); ctx.globalAlpha = k; ctx.translate(c.x, c.y); ctx.scale(1 + 0.18 * sq, 1 - 0.18 * sq);
        const bg = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r); bg.addColorStop(0, rgba(shade(c.col, 0.45))); bg.addColorStop(1, rgba(shade(c.col, -0.2)));
        ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
        ctx.lineWidth = 3 * K; ctx.strokeStyle = rgba(shade(c.col, -0.55)); ctx.stroke();
        const ex = c.face * r * 0.28;
        for (const s of [-1, 1]) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex + s * r * 0.3, -r * 0.2, r * 0.26, 0, TAU); ctx.fill(); ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(ex + s * r * 0.3 + c.face * r * 0.08, -r * 0.18, r * 0.12, 0, TAU); ctx.fill(); }
        if (c === winner) { ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(-r * 0.6, -r * 0.85); ctx.lineTo(-r * 0.6, -r * 1.4); ctx.lineTo(-r * 0.3, -r * 1.1); ctx.lineTo(0, -r * 1.5); ctx.lineTo(r * 0.3, -r * 1.1); ctx.lineTo(r * 0.6, -r * 1.4); ctx.lineTo(r * 0.6, -r * 0.85); ctx.closePath(); ctx.fill(); }
        ctx.restore();
      }
      // water: a body with a moving surface
      const wy = water.y;
      if (wy < y0 + 8 * K) {
        ctx.fillStyle = rgba(wat, 0.88); ctx.beginPath(); ctx.moveTo(x0, y0 + 10);
        for (let x = x0; x <= xR + 1; x += 12 * K) ctx.lineTo(x, wy + Math.sin(x * 0.02 + now * 3) * 5 * K + Math.sin(x * 0.047 - now * 2) * 3 * K);
        ctx.lineTo(xR, y0 + 10); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = rgba(shade(wat, 0.5), 0.9); ctx.lineWidth = 4 * K; ctx.beginPath();
        for (let x = x0; x <= xR + 1; x += 12 * K) { const yy = wy + Math.sin(x * 0.02 + now * 3) * 5 * K + Math.sin(x * 0.047 - now * 2) * 3 * K; if (x === x0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy); }
        ctx.stroke();
      }
      for (const s of splashes) { const k = (now - s.t0) / 1.2; if (k < 0 || k > 1) continue; ctx.strokeStyle = rgba('#ffffff', 0.9 * (1 - k)); ctx.lineWidth = 4 * K; ctx.beginPath(); ctx.ellipse(s.x, wy, (20 + 90 * k) * K, (6 + 20 * k) * K, 0, 0, TAU); ctx.stroke(); }
      ctx.restore();
      // stage frame
      ctx.strokeStyle = rgba(pal.frame || '#ffcf3d'); ctx.lineWidth = 10 * K; ctx.strokeRect(x0 - 5 * K, top - 5 * K, size + 10 * K, size + 10 * K);
    },
  };
}



