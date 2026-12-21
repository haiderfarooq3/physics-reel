// escape-double: balls bounce inside a spinning ring that has one gap. A ball that gets out through the gap falls
// away, and two new balls pop out of the centre in its place, so every escape adds one ball to the ring. The more balls
// inside, the more of them find the gap, so the ring fills faster and faster. Climax: the ring is full (`full` balls,
// by default `fullPack` of the ring's area covered). Then it shatters, everything falls out of the frame, the ring
// builds back and one ball fades in at the centre, so the last frame matches the first and the Short loops.
// Verlet circles with a spatial hash. An energy keeper on the wall gives a ball the ring's bounce height back when it
// hits (so the first lonely ball never dies down), the spinning wall flicks balls along, the gap ends are round caps.
// New balls grow in from a third of their size so a crowd at the centre never explodes. Fixed substeps, seeded.
import { RNG } from '../core/rng.js';
import { rgba, shade, mix, clamp, ease, ballSprite } from '../core/gfx.js';

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {};
  const rng = RNG(preset.seed ?? 1), fx = rng.fork(7);
  const K = Math.min(W, H) / 1080, TAU = Math.PI * 2;
  const cx = W * (P.centerX ?? 0.5), cy = H * (P.centerY ?? 0.455);
  const R = (P.ring ?? 330) * K, lw = (P.line ?? 12) * K, half = lw / 2, r = (P.ball ?? 12) * K;
  const G = (P.gravity ?? 2400) * K, sub = P.substeps ?? 8, h = 1 / fps / sub;
  const gh = ((P.gap ?? 40) * Math.PI) / 360, w = (P.spin ?? 1.1) * (P.spinDir ?? rng.sign());
  const lift = P.lift ?? 0.9, crowd = P.crowdCalm ?? 0.35, mu = P.friction ?? 0.2, jit = ((P.jitter ?? 5) * Math.PI) / 180;
  const keepCool = P.keepCooldown ?? 0.06, vMin = (P.vMin ?? 300) * K, vCap = (P.maxSpeed ?? 2300) * K;
  const spawnV = (P.spawnSpeed ?? 380) * K, grow = P.growTime ?? 0.3, its = P.iterations ?? 2, outerBounce = P.outerBounce ?? 0.35;
  const inR = R - half, FULL = Math.max(4, Math.round(P.full ?? ((P.fullPack ?? 0.62) * inR * inR) / (r * r)));
  const MAX = P.maxBalls ?? FULL + 1200;
  const cols = pal.balls || ['#ff4d6d', '#ff9e3d', '#ffd166', '#9ef01a', '#2ee6a6', '#4cc9f0', '#7b6cff', '#ff5cf0'];
  const ph = rng() * TAU, gapAt = (tt) => ph + w * tt;
  const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

  const X = new Float64Array(MAX), Y = new Float64Array(MAX), PX = new Float64Array(MAX), PY = new Float64Array(MAX);
  const RAD = new Float64Array(MAX), BORN = new Float64Array(MAX), KEPT = new Float64Array(MAX), GEN = new Int32Array(MAX), OUT = new Int8Array(MAX);
  let n = 0;
  const add = (x, y, vx, vy, gen, t0, rad) => { if (n >= MAX) return -1; X[n] = x; Y[n] = y; PX[n] = x - vx * h; PY[n] = y - vy * h; RAD[n] = rad; BORN[n] = t0; KEPT[n] = -9; GEN[n] = gen; OUT[n] = 0; return n++; };
  const kill = (i) => { n--; X[i] = X[n]; Y[i] = Y[n]; PX[i] = PX[n]; PY[i] = PY[n]; RAD[i] = RAD[n]; BORN[i] = BORN[n]; KEPT[i] = KEPT[n]; GEN[i] = GEN[n]; OUT[i] = OUT[n]; };

  let t = 0, inside = 0, escapes = 0, count = 0, countAt = -9, climax = null, sealed = false, burst = false, burstAt = null, lastTick = -9, lastFlash = -9;
  const hold = P.hold ?? 1.0;
  const events = [], curves = { fill: [], count: [] }, flashes = [], frags = [], sparks = [];
  const rbOn = P.rebuild !== false, rbAt = P.rebuildAt ?? 1.5, rbSeg = P.rebuildSegments ?? 12, rbStep = P.rebuildStep ?? 0.09, rebuiltAt = [];
  let rebuilt = 0;
  // the speed a ball needs at height y to rise to `lift` of the ring's height above its bottom (calmer when crowded)
  const vReq = (yy) => { const lf = lift * (1 - crowd * clamp(inside / FULL)); return Math.sqrt(Math.max(vMin * vMin, 2 * G * (lf * 2 * inR - ((cy + inR) - yy)))); };
  {
    const a = rng.range(-0.85 * Math.PI, -0.15 * Math.PI), v = vReq(cy);
    add(cx, cy, Math.cos(a) * v, Math.sin(a) * v, 0, -9, r); inside = 1; count = 1;
  }

  const cell = 2 * r, GW = Math.ceil(W / cell) + 2, GH = Math.ceil(H / cell) + 2;
  const head = new Int32Array(GW * GH), nxt = new Int32Array(MAX);

  function escape(i) {
    inside--; escapes++;
    const a = rng() * TAU, gen = GEN[i] + 1;
    for (const s of [-1, 1]) {
      const va = a + (s < 0 ? Math.PI : 0) + rng.range(-0.35, 0.35);
      const j = add(cx + Math.cos(a) * r * 0.8 * s, cy + Math.sin(a) * r * 0.8 * s, Math.cos(va) * spawnV, Math.sin(va) * spawnV - spawnV * 0.25, gen, t, r * 0.34);
      if (j >= 0) inside++;
    }
    count = inside; countAt = t;
    events.push({ t: +t.toFixed(4), type: 'escape', n: escapes, count: inside, gen, x: +(X[i] / W).toFixed(3) });
    if (t - lastFlash > (P.flashEvery ?? 0.08)) { lastFlash = t; flashes.push({ x: X[i], y: Y[i], t0: t, c: cols[GEN[i] % cols.length], big: 1 }, { x: cx, y: cy, t0: t, c: cols[gen % cols.length], big: 0 }); }
    if (flashes.length > 40) flashes.splice(0, flashes.length - 40);
    if (inside >= FULL && climax == null) doClimax();
  }

  function shatter() {
    const a = gapAt(t), from = a + gh, span = TAU - 2 * gh, M = P.pieces ?? 26;
    for (let i = 0; i < M; i++) {
      const a0 = from + (span * i) / M + 0.015, a1 = from + (span * (i + 1)) / M - 0.015, am = (a0 + a1) / 2;
      const mx = cx + Math.cos(am) * R, my = cy + Math.sin(am) * R, out = fx.range(320, 900) * K, tang = w * R * 0.5;
      frags.push({ a0, a1, ox: cx - mx, oy: cy - my, x: mx, y: my, vx: Math.cos(am) * out - Math.sin(am) * tang, vy: Math.sin(am) * out + Math.cos(am) * tang - fx.range(0, 260) * K, rot: 0, vr: fx.range(-5, 5), age: 0, life: fx.range(1.0, 1.7) });
    }
    for (let i = 0; i < 110; i++) { const aa = fx() * TAU, sp = fx.range(200, 1700) * K, rr = R * fx.range(0.2, 1); sparks.push({ x: cx + Math.cos(aa) * rr, y: cy + Math.sin(aa) * rr, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, age: 0, life: fx.range(0.4, 1.5), c: cols[Math.floor(fx() * cols.length)] }); }
  }

  // the climax: the gap seals, the energy keeper stops and the full ring holds still for `hold` s (the payoff frame)
  function doClimax() {
    climax = t; sealed = true;
    events.push({ t: +t.toFixed(4), type: 'climax', n: count });
    const dmp = P.sealDamp ?? 0.35;
    for (let i = 0; i < n; i++) if (!OUT[i]) { PX[i] = X[i] - (X[i] - PX[i]) * dmp; PY[i] = Y[i] - (Y[i] - PY[i]) * dmp; }
  }
  // then it shatters and everything rains out of the frame (lighter gravity, so the rain lasts)
  function doBurst() {
    burst = true; burstAt = t;
    events.push({ t: +t.toFixed(4), type: 'burst', n: count });
    shatter();
    for (let i = 0; i < n; i++) {
      OUT[i] = 1; RAD[i] = r;
      const dx = X[i] - cx, dy = Y[i] - cy, d = Math.hypot(dx, dy) || 1, kick = fx.range(120, 420) * K * (0.4 + 0.6 * d / R);
      const vx = 0.3 * (X[i] - PX[i]) / h + (dx / d) * kick, vy = 0.3 * (Y[i] - PY[i]) / h + (dy / d) * kick - fx.range(80, 260) * K;
      PX[i] = X[i] - vx * h; PY[i] = Y[i] - vy * h;
    }
  }

  // a wall contact: mirror the normal part (`e` = how much comes back), the spinning wall drags the tangent part along;
  // an inside hit also gets the energy keeper (a small random turn, then at least the speed for the ring's bounce height)
  function wallHit(i, nx, ny, insideHit) {
    let vx = (X[i] - PX[i]) / h, vy = (Y[i] - PY[i]) / h;
    const vdn = vx * nx + vy * ny;
    if (insideHit ? vdn > 0 : vdn < 0) {
      const e = insideHit ? 1 : outerBounce;
      vx -= (1 + e) * vdn * nx; vy -= (1 + e) * vdn * ny;
      const tx = -ny, ty = nx, u = w * R, vt = vx * tx + vy * ty;
      vx += mu * (u - vt) * tx; vy += mu * (u - vt) * ty;
      if (insideHit && !sealed && t - KEPT[i] > keepCool) {
        KEPT[i] = t;
        const a = rng.range(-jit, jit), c = Math.cos(a), s = Math.sin(a), nvx = vx * c - vy * s; vy = vx * s + vy * c; vx = nvx;
        let sp = Math.hypot(vx, vy) || 1; const want = vReq(Y[i]);
        if (sp < want) { vx *= want / sp; vy *= want / sp; sp = want; }
        const vn2 = vx * nx + vy * ny; if (vn2 > -0.2 * sp) { vx -= (vn2 + 0.2 * sp) * nx; vy -= (vn2 + 0.2 * sp) * ny; }
        if (t - lastTick > 0.045 && vdn > 120 * K) { lastTick = t; events.push({ t: +t.toFixed(4), type: 'bounce', v: +(vdn / K).toFixed(0), x: +(X[i] / W).toFixed(3) }); }
      }
      const vv = Math.hypot(vx, vy); if (vv > vCap) { vx *= vCap / vv; vy *= vCap / vv; }
    }
    PX[i] = X[i] - vx * h; PY[i] = Y[i] - vy * h;
  }

  function substep() {
    t += h;
    if (sealed && !burst && t >= climax + hold) doBurst();
    for (let i = 0; i < n; i++) {
      const vx = X[i] - PX[i], vy = Y[i] - PY[i]; PX[i] = X[i]; PY[i] = Y[i];
      X[i] += vx; Y[i] += vy + (burst ? G * (P.burstGravity ?? 0.5) : G) * h * h;
      if (RAD[i] < r) RAD[i] = Math.min(r, RAD[i] + ((r * 0.66) / grow) * h);
    }
    const gA = gapAt(t), c0 = [cx + Math.cos(gA - gh) * R, cy + Math.sin(gA - gh) * R], c1 = [cx + Math.cos(gA + gh) * R, cy + Math.sin(gA + gh) * R];
    for (let it = 0; it < its; it++) {
      head.fill(-1);
      for (let i = 0; i < n; i++) { const gxI = Math.floor(X[i] / cell) + 1, gyI = Math.floor(Y[i] / cell) + 1; if (gxI < 0 || gyI < 0 || gxI >= GW || gyI >= GH) { nxt[i] = -2; continue; } const c = gyI * GW + gxI; nxt[i] = head[c]; head[c] = i; }
      for (let i = 0; i < n; i++) {
        if (nxt[i] === -2) continue;
        const gxI = Math.floor(X[i] / cell) + 1, gyI = Math.floor(Y[i] / cell) + 1;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          const qx = gxI + ox, qy = gyI + oy; if (qx < 0 || qy < 0 || qx >= GW || qy >= GH) continue;
          for (let j = head[qy * GW + qx]; j >= 0; j = nxt[j]) {
            if (j <= i) continue;
            const dx = X[j] - X[i], dy = Y[j] - Y[i], d2 = dx * dx + dy * dy, rr = RAD[i] + RAD[j];
            if (d2 < rr * rr && d2 > 1e-12) { const d = Math.sqrt(d2), push = ((rr - d) * 0.5) / d; X[i] -= dx * push; Y[i] -= dy * push; X[j] += dx * push; Y[j] += dy * push; }
          }
        }
      }
      if (burst) continue;
      for (let i = 0; i < n; i++) {
        const dx = X[i] - cx, dy = Y[i] - cy, d = Math.hypot(dx, dy) || 1e-9, lim = half + RAD[i];
        if (Math.abs(d - R) < lim) {
          if (sealed || Math.abs(wrap(Math.atan2(dy, dx) - gA)) > gh) {
            const nx = dx / d, ny = dy / d, ins = d < R, to = ins ? R - lim : R + lim;
            X[i] = cx + nx * to; Y[i] = cy + ny * to;
            if (it === 0) wallHit(i, nx, ny, ins); else { PX[i] += nx * ((ins ? R - lim : R + lim) - d); PY[i] += ny * ((ins ? R - lim : R + lim) - d); }
          } else {
            // the round ends of the wall at the gap
            for (const cc of [c0, c1]) {
              const ex = X[i] - cc[0], ey = Y[i] - cc[1], e2 = ex * ex + ey * ey;
              if (e2 < lim * lim && e2 > 1e-12) { const ed = Math.sqrt(e2), nx = ex / ed, ny = ey / ed; X[i] = cc[0] + nx * lim; Y[i] = cc[1] + ny * lim; if (it === 0) wallHit(i, -nx, -ny, true); }
            }
          }
        }
      }
    }
    if (!sealed) {
      for (let i = 0; i < n; i++) {
        const dx = X[i] - cx, dy = Y[i] - cy, d2 = dx * dx + dy * dy;
        if (!OUT[i]) { const lo = R + half + RAD[i] * 0.5; if (d2 > lo * lo) { OUT[i] = 1; escape(i); if (sealed) break; } }
        else { const li = R - half - RAD[i]; if (d2 < li * li) { OUT[i] = 0; inside++; count = inside; countAt = t; if (inside >= FULL && climax == null) doClimax(); if (sealed) break; } }
      }
    }
    for (let i = n - 1; i >= 0; i--) if (OUT[i] && (Y[i] > H + 4 * r || X[i] < -4 * r || X[i] > W + 4 * r)) kill(i);
  }

  let sprites = null;
  return {
    get t() { return t; }, get count() { return count; }, get countAt() { return countAt; }, get climax() { return climax; },
    events, curves,
    step() {
      for (let i = 0; i < sub; i++) substep();
      const h0 = 1 / fps;
      for (const f of frags) { f.age += h0; f.vy += G * 0.55 * h0; f.x += f.vx * h0; f.y += f.vy * h0; f.rot += f.vr * h0; }
      for (let i = frags.length - 1; i >= 0; i--) if (frags[i].age > frags[i].life) frags.splice(i, 1);
      for (const p of sparks) { p.age += h0; p.vy += G * 0.3 * h0; p.x += p.vx * h0; p.y += p.vy * h0; p.vx *= 0.97; p.vy *= 0.97; }
      for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].age > sparks[i].life) sparks.splice(i, 1);
      for (let i = flashes.length - 1; i >= 0; i--) if (t - flashes[i].t0 > 0.45) flashes.splice(i, 1);
      if (burstAt != null && rbOn) while (rebuilt < rbSeg && t >= burstAt + rbAt + rebuilt * rbStep) { const at = burstAt + rbAt + rebuilt * rbStep; rebuiltAt.push(at); rebuilt++; events.push({ t: +at.toFixed(4), type: 'ring', n: rebuilt, x: 0.5 }); }
      curves.fill.push(+clamp(burst ? 0 : inside / FULL).toFixed(3)); curves.count.push(count);
    },
    checksum() { let sx = 0, sy = 0; for (let i = 0; i < n; i++) { sx += X[i] * (1 + (i % 7)); sy += Y[i] * (1 + (i % 5)); } return `${n}|${inside}|${escapes}|${sx.toFixed(4)}|${sy.toFixed(4)}|${t.toFixed(6)}`; },
    draw(ctx, { t: now }) {
      if (!sprites) sprites = cols.map((c) => ballSprite(r, c, pal.ballStyle || 'glossy'));
      const ringC = pal.ring || '#5cf2ff', hot = pal.hot || '#ff4d6d', fill = burst ? 0 : clamp(inside / FULL);
      const rc = mix(ringC, hot, Math.pow(fill, 2.2) * 0.85), gA = gapAt(now);
      ctx.save(); ctx.lineCap = 'round';
      // a pool of light behind the ring and a dark glass disc inside it
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 1.35);
      glow.addColorStop(0, rgba(pal.core || '#1c3a6e', 0.42)); glow.addColorStop(1, rgba(pal.core || '#1c3a6e', 0));
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, R * 1.35, 0, TAU); ctx.fill();
      if (!burst) { ctx.fillStyle = rgba(pal.glass || '#050b18', 0.55); ctx.beginPath(); ctx.arc(cx, cy, R - half, 0, TAU); ctx.fill(); }
      // balls (inside and falling), new ones grow in
      const sw = sprites[0].width / 2;
      for (let i = 0; i < n; i++) {
        const k = RAD[i] / r, spr = sprites[GEN[i] % cols.length];
        if (k > 0.999) ctx.drawImage(spr, X[i] - sw, Y[i] - sw); else ctx.drawImage(spr, X[i] - sw * k, Y[i] - sw * k, sw * 2 * k, sw * 2 * k);
      }
      // the ring with its gap, glowing hotter as it fills; at the climax the gap closes with a flash
      if (!burst) {
        const sk = climax == null ? 0 : ease.out(clamp((now - climax) / 0.2)), g2 = gh * (1 - sk) + 0.0005, sf = climax == null ? 0 : 1 - clamp((now - climax) / 0.6);
        const col = mix(rc, '#ffffff', 0.55 * sf);
        ctx.shadowColor = rgba(col, 0.95); ctx.shadowBlur = (22 + 20 * sf) * K; ctx.strokeStyle = rgba(col); ctx.lineWidth = lw * (1 + 0.3 * sf);
        ctx.beginPath(); ctx.arc(cx, cy, R, gA + g2, gA - g2 + TAU); ctx.stroke(); ctx.shadowBlur = 0;
        ctx.strokeStyle = rgba(shade(col, 0.65), 0.85); ctx.lineWidth = lw * 0.32;
        ctx.beginPath(); ctx.arc(cx, cy, R, gA + g2, gA - g2 + TAU); ctx.stroke();
      }
      // after the burst the ring builds back segment by segment, then one ball fades in at the centre (the loop)
      if (burst && rebuilt > 0) {
        const span = (TAU - 2 * gh) / rbSeg;
        for (let s = 0; s < rebuilt; s++) {
          const kk = clamp((now - rebuiltAt[s]) / 0.25); if (kk <= 0) continue;
          const flash = 1 - clamp((now - rebuiltAt[s]) / 0.4), a0 = gA + gh + s * span, a1 = a0 + span;
          ctx.strokeStyle = rgba(mix(ringC, '#ffffff', 0.6 * flash), ease.out(kk)); ctx.lineWidth = lw * (1 + 0.5 * flash);
          ctx.beginPath(); ctx.arc(cx, cy, R * (0.94 + 0.06 * ease.out(kk)), a0, a1 + (s === rebuilt - 1 ? 0 : 0.002)); ctx.stroke();
        }
        if (rebuilt === rbSeg) {
          const kk = clamp((now - rebuiltAt[rbSeg - 1] - 0.15) / 0.35);
          if (kk > 0) { const s0 = sprites[0]; ctx.globalAlpha = kk; ctx.fillStyle = rgba(cols[0], 0.3); ctx.beginPath(); ctx.arc(cx, cy, r * 1.9, 0, TAU); ctx.fill(); ctx.drawImage(s0, cx - sw, cy - sw); ctx.globalAlpha = 1; }
        }
      }
      // escape flashes at the gap, pops at the centre
      for (const f of flashes) {
        const kk = (now - f.t0) / 0.45; if (kk < 0 || kk > 1) continue;
        ctx.strokeStyle = rgba(mix(f.c, '#ffffff', 0.45), 0.85 * (1 - kk)); ctx.lineWidth = (f.big ? 3.5 : 2.5) * K * (1 - kk) + 0.8;
        ctx.beginPath(); ctx.arc(f.x, f.y, r * (f.big ? 1.3 : 0.9) + (f.big ? 34 : 22) * K * ease.out(kk), 0, TAU); ctx.stroke();
      }
      for (const f of frags) {
        const kk = f.age / f.life; ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot);
        ctx.strokeStyle = rgba(mix(hot, '#ffffff', 0.35 * (1 - kk)), 1 - ease.out(kk) * 0.95); ctx.lineWidth = lw * (1 - 0.4 * kk);
        ctx.beginPath(); ctx.arc(f.ox, f.oy, R, f.a0, f.a1); ctx.stroke(); ctx.restore();
      }
      for (const p of sparks) { const kk = p.age / p.life; ctx.fillStyle = rgba(p.c, 1 - kk); ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.5, 4.5 * K * (1 - 0.5 * kk)), 0, TAU); ctx.fill(); }
      if (burstAt != null) {
        const age = now - burstAt;
        if (age >= 0 && age < 1.3) { const kk = age / 1.3; ctx.strokeStyle = rgba('#ffffff', 0.9 * (1 - kk)); ctx.lineWidth = 14 * K * (1 - kk) + 1; ctx.beginPath(); ctx.arc(cx, cy, R + 900 * K * ease.out(kk), 0, TAU); ctx.stroke(); }
        if (age >= 0 && age < 0.35) { ctx.fillStyle = rgba('#ffffff', 0.28 * (1 - age / 0.35)); ctx.fillRect(0, 0, W, H); }
      }
      ctx.restore();
    },
  };
}
