// fill-split: one ball in every box grows a little each time it bounces off a wall. When the balls fill their
// boxes, every box splits in four and a small new ball starts in each quarter: 4, 16, 64, 256, 1,024 ...
// Neighbouring boxes are mirror images of each other (a kaleidoscope: every grid line is a mirror), so the run
// is one ball in a unit box, drawn once per box and mirrored. Each flight is solved exactly from wall to wall
// (no time step), so every bounce lands at its true time whatever the frame rate. A stage is solved once at
// unit speed and then timed to last `times[stage]` seconds: the path doesn't depend on the speed, only the
// timing does. So every seed has the same climax time; the seed only changes the flight angles.
import { RNG } from '../core/rng.js';
import { gradient, rgba, hex, shade, mix, clamp, ease, ballSprite, canvas, roundRect } from '../core/gfx.js';

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {};
  const rng = RNG(preset.seed ?? 1);
  const K = Math.min(W, H) / 1080;
  const side = (P.board ?? 840) * K, cx = W / 2, cy = H * (P.centerY ?? 0.47);
  const bx = cx - side / 2, by = cy - side / 2;
  const n0 = P.start ?? 2, stages = P.stages ?? 5;
  const r0 = P.r0 ?? 0.12, grow = P.grow ?? 0.018;
  const times = P.times || [5.5, 5.5, 6, 6, 6.5];
  const lead = P.lead ?? 0.5, pause = P.splitPause ?? 0.42;
  const deg = Math.PI / 180;
  const cellsAt = (k) => n0 * 2 ** k;

  // one stage at unit speed: a ball of radius r0 starts in the middle of a unit box and flies at angle `ang`;
  // every wall hit adds `grow` to the radius (the ball stays touching that wall and grows away from it)
  function solve(ang) {
    let u = 0.5, v = 0.5, du = Math.cos(ang), dv = Math.sin(ang), r = r0, t = 0;
    const segs = [{ t: 0, u, v, du, dv, r, hit: 0, side: 0 }];
    for (let guard = 0; guard < 20000; guard++) {
      const tx = du > 0 ? (1 - r - u) / du : du < 0 ? (u - r) / -du : Infinity;
      const ty = dv > 0 ? (1 - r - v) / dv : dv < 0 ? (v - r) / -dv : Infinity;
      const dt = Math.max(0, Math.min(tx, ty)), hitX = tx <= ty;
      t += dt; u += du * dt; v += dv * dt;
      const sideHit = hitX ? (du > 0 ? 1 : -1) : (dv > 0 ? 1 : -1);
      if (hitX) du = -du; else dv = -dv;
      r = Math.min(0.5, r + grow);
      if (u < r) { u = r; if (du < 0) du = -du; }
      if (u > 1 - r) { u = 1 - r; if (du > 0) du = -du; }
      if (v < r) { v = r; if (dv < 0) dv = -dv; }
      if (v > 1 - r) { v = 1 - r; if (dv > 0) dv = -dv; }
      const full = r >= 0.5 - 1e-9;
      segs.push({ t, u, v, du, dv, r, hit: hitX ? 1 : 2, side: sideHit, full });
      if (full) break;
    }
    return segs;
  }

  // the timetable: lead-in, then each stage for times[k] seconds, a short split between stages
  const aMin = P.angleMin ?? 22, aMax = P.angleMax ?? 38;
  const plan = [];
  let tStart = lead;
  for (let k = 0; k < stages; k++) {
    // steep or shallow, never near 45 degrees (that path just retraces a diamond) and never flat
    const a = (rng() < 0.5 ? rng.range(aMin, aMax) : rng.range(90 - aMax, 90 - aMin)) * deg;
    // up and to the left in the first box = away from the middle of the box it split from, in every box
    const segs = solve(Math.PI + a);
    const T = times[Math.min(k, times.length - 1)], speed = segs[segs.length - 1].t / T;
    plan.push({ k, start: tStart, end: tStart + T, speed, segs, n: cellsAt(k), angle: +(a / deg).toFixed(2) });
    tStart += T + pause;
  }
  const last = plan[stages - 1], climaxT = last.end;

  // every sound event, in time order
  const all = [];
  let bi = 0;
  for (const S of plan) {
    for (let i = 1; i < S.segs.length; i++) {
      const g = S.segs[i];
      all.push({ t: S.start + g.t / S.speed, type: 'bounce', n: ++bi, k: S.k, fill: (g.r - r0) / (0.5 - r0), x: g.hit === 1 ? (g.side < 0 ? 0.3 : 0.7) : 0.5 });
    }
    if (S.k < stages - 1) all.push({ t: S.end, type: 'split', n: cellsAt(S.k + 1) ** 2, gen: S.k + 1 });
    else all.push({ t: S.end, type: 'climax', n: cellsAt(S.k) ** 2 });
  }
  // after the climax a colour wave rolls out from the middle in square rings: one `ring` event each time a ring
  // pulses (d = 0 is the middle ring), so a sound can climb from the middle to the edge with the wave
  const rings = cellsAt(stages - 1) / 2, wv = P.waveSpeed ?? 0.55, tail = preset.tail ?? 4;
  for (let j = 1; j <= 8; j++) for (let d = 0; d < rings; d++) {
    const a = (d / rings + j - 0.25) / wv;
    if (a > 0.3 && a < tail - 0.6) all.push({ t: climaxT + a, type: 'ring', n: d, gen: j });
  }
  all.sort((p, q) => p.t - q.t);

  // where the ball is at time t: { k, u, v, r, scale, last bounce } (k = stage on screen)
  function segAt(S, tt) {
    const tau = (tt - S.start) * S.speed, segs = S.segs;
    let lo = 0, hi = segs.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (segs[m].t <= tau) lo = m; else hi = m - 1; }
    const g = segs[lo], d = Math.max(0, tau - g.t);
    if (g.full) return { u: 0.5, v: 0.5, r: 0.5, g, idx: lo };
    return { u: g.u + g.du * d, v: g.v + g.dv * d, r: g.r, g, idx: lo };
  }
  const fillAt = (tt) => {
    const S = plan.find((p) => tt >= p.start && tt <= p.end);
    if (!S) return 0;
    return (segAt(S, tt).r - r0) / (0.5 - r0);
  };

  let f = 0, t = 0, count = cellsAt(0) ** 2, countAt = -9, climax = null, ei = 0;
  const events = [], curves = { fill: [], count: [] };

  // ---------- drawing ----------
  const stageCols = (pal.stages || [['#ffd166', '#ff9e3d'], ['#ff8fab', '#ff4f8b'], ['#c77dff', '#7b5cff'], ['#5ad1ff', '#3a86ff'], ['#5dffb5', '#21d4a8']]).map((c) => (Array.isArray(c) ? c : [c, c]));
  const colOf = (k) => stageCols[Math.min(k, stageCols.length - 1)];
  const ring = (i, j, n) => Math.max(Math.abs(2 * i - (n - 1)), Math.abs(2 * j - (n - 1))) >> 1; // 0 = the middle ring
  const bandColor = (k, d) => { const n = cellsAt(k), [a, b] = colOf(k); return mix(a, b, n <= 2 ? 0 : d / (n / 2 - 1)); };
  const lineW = (L) => Math.max(1, (P.line ?? 4.5) * K * Math.pow(P.lineFade ?? 0.74, L));
  const lineLevel = (i, k) => { const n = cellsAt(k); for (let L = 0; L <= k; L++) if ((i * cellsAt(L)) % n === 0) return L; return k; };
  const style = pal.ballStyle || 'glossy';
  const spriteCache = new Map();
  function sprites(k) {
    if (spriteCache.has(k)) return spriteCache.get(k);
    const n = cellsAt(k), cell = side / n, R = Math.max(2, cell * 0.5);
    const list = [];
    for (let d = 0; d < Math.max(1, n / 2); d++) { const c = bandColor(k, d); list.push({ img: ballSprite(R, c, style), white: ballSprite(R, shade(c, 0.8), 'flat'), lite: ballSprite(R, shade(c, 0.1), 'flat'), R }); }
    spriteCache.set(k, list); return list;
  }
  let waveSprites = null;
  function waves() {
    if (waveSprites) return waveSprites;
    const n = cellsAt(stages - 1), R = Math.max(2, side / n * 0.5), wave = gradient(pal.wave || ['#ff4d6d', '#ffb703', '#ffe14d', '#5dffb5', '#3a86ff', '#9b5cff', '#ff4fd8', '#ff4d6d']);
    waveSprites = Array.from({ length: 36 }, (_, i) => ballSprite(R, wave(i / 36), style));
    return waveSprites;
  }
  // ghosts: the full balls of every finished stage stay behind as faint rings (cached per finished count)
  let ghostKey = -1, ghostCanvas = null;
  function ghosts(done) {
    if (done === ghostKey) return ghostCanvas;
    ghostKey = done;
    if (done <= 0) { ghostCanvas = null; return null; }
    const c = canvas(W, H), x = c.getContext('2d');
    for (let k = Math.max(0, done - (P.ghosts ?? 2)); k < done; k++) {
      const n = cellsAt(k), old = k < done - 1 ? 0.5 : 1, cell = side / n, R = cell * 0.5 - lineW(k) * 0.5;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const col = bandColor(k, ring(i, j, n)), px = bx + (i + 0.5) * cell, py = by + (j + 0.5) * cell;
        x.beginPath(); x.arc(px, py, R, 0, Math.PI * 2);
        x.fillStyle = rgba(col, (pal.ghostFill ?? 0.1) * old); x.fill();
        x.lineWidth = Math.max(1, 2.2 * K * Math.pow(0.8, k)); x.strokeStyle = rgba(col, (pal.ghostRing ?? 0.32) * old); x.stroke();
      }
    }
    ghostCanvas = c; return c;
  }

  function drawGrid(ctx, k, p) {
    // the lines of stage k; the ones new at stage k grow out from the middle of each parent box (p = 0..1)
    const n = cellsAt(k), cell = side / n;
    ctx.lineCap = 'round';
    for (let i = 1; i < n; i++) {
      const L = lineLevel(i, k), w = lineW(L), x = bx + i * cell, y = by + i * cell;
      ctx.strokeStyle = rgba(pal.grid || '#8fa6d8', (pal.gridAlpha ?? 0.42) * Math.pow(0.88, L)); ctx.lineWidth = w;
      if (L < k || p >= 1) { ctx.beginPath(); ctx.moveTo(x, by); ctx.lineTo(x, by + side); ctx.moveTo(bx, y); ctx.lineTo(bx + side, y); ctx.stroke(); continue; }
      if (p <= 0) continue;
      const pn = cellsAt(k - 1), pc = side / pn, half = ease.out(p) * pc / 2;
      ctx.beginPath();
      for (let j = 0; j < pn; j++) { const m = by + (j + 0.5) * pc; ctx.moveTo(x, m - half); ctx.lineTo(x, m + half); }
      for (let j = 0; j < pn; j++) { const m = bx + (j + 0.5) * pc; ctx.moveTo(m - half, y); ctx.lineTo(m + half, y); }
      ctx.stroke();
    }
  }

  function drawBalls(ctx, k, st, opt = {}) {
    // st = { u, v, r } of the one simulated ball; every box draws it mirrored
    const n = cellsAt(k), cell = side / n, sp = sprites(k);
    let R = Math.max(0.6, st.r * cell - lineW(k) * 0.5) * (opt.scale ?? 1);
    const small = R < 5 * K && (opt.scale ?? 1) >= 1; if (small) R = Math.max(R, 2.7 * K); // tiny balls: a bright dot, so thousands of them still read as light
    if (R <= 0.3 || (opt.alpha != null && opt.alpha <= 0)) return;
    const sqA = opt.squash || 0, axis = opt.axis || 0, sideHit = opt.side || 0;
    for (let i = 0; i < n; i++) {
      const mu = i & 1 ? 1 - st.u : st.u;
      for (let j = 0; j < n; j++) {
        const mv = j & 1 ? 1 - st.v : st.v, s = sp[Math.min(sp.length - 1, ring(i, j, n))];
        let px = bx + (i + mu) * cell, py = by + (j + mv) * cell, sx = 1, sy = 1;
        if (sqA > 0.002) {
          // squash against the wall it just hit, anchored at the contact point
          if (axis === 1) { const dir = (i & 1 ? -sideHit : sideHit); sx = 1 - sqA; sy = 1 + sqA * 0.55; px += dir * R * sqA; }
          else { const dir = (j & 1 ? -sideHit : sideHit); sy = 1 - sqA; sx = 1 + sqA * 0.55; py += dir * R * sqA; }
        }
        const k2 = R / s.R, size = s.img.width * k2;
        ctx.setTransform(sx, 0, 0, sy, px, py);
        if (opt.alpha != null && opt.alpha < 1) ctx.globalAlpha = opt.alpha;
        ctx.drawImage(small ? s.lite : s.img, -size / 2, -size / 2, size, size);
        if (opt.flash > 0) { ctx.globalAlpha = Math.min(1, opt.flash) * (opt.alpha ?? 1); ctx.drawImage(s.white, -size / 2, -size / 2, size, size); }
        ctx.globalAlpha = 1;
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  return {
    get t() { return t; }, get count() { return count; }, get countAt() { return countAt; }, get climax() { return climax; },
    events, curves,
    plan: plan.map((p) => ({ k: p.k, start: +p.start.toFixed(3), end: +p.end.toFixed(3), bounces: p.segs.length - 1, angle: p.angle })),
    step() {
      f++; t = f / fps;
      while (ei < all.length && all[ei].t <= t + 1e-9) {
        const e = all[ei++], o = { t: +e.t.toFixed(4), type: e.type, n: e.n };
        if (e.type === 'bounce') { o.k = e.k; o.fill = +e.fill.toFixed(3); o.x = e.x; }
        if (e.type === 'split') { o.gen = e.gen; count = e.n; countAt = e.t; }
        if (e.type === 'climax') climax = e.t;
        if (e.type === 'ring') { o.gen = e.gen; o.x = +(0.5 + 0.3 * (e.n / Math.max(1, rings - 1)) * (e.n % 2 ? 1 : -1)).toFixed(3); }
        events.push(o);
      }
      curves.fill.push(+fillAt(t).toFixed(3)); curves.count.push(count);
    },
    checksum() { return `${f}|${ei}|${count}|${climax == null ? '-' : climax.toFixed(6)}|${plan.map((p) => p.segs.length + ':' + p.speed.toFixed(9)).join(',')}`; },
    draw(ctx, { t: now }) {
      // board
      const rr = 10 * K;
      ctx.save();
      ctx.shadowColor = rgba(pal.frameGlow || '#7aa2ff', 0.55); ctx.shadowBlur = 40 * K;
      roundRect(ctx, bx - 3 * K, by - 3 * K, side + 6 * K, side + 6 * K, rr); ctx.fillStyle = rgba(pal.board || '#070b16'); ctx.fill();
      ctx.restore();
      // which stage is on screen: the first one that hasn't filled yet (none after the climax)
      const cur = plan.find((S) => now <= S.end);
      const inSplit = cur && cur.k > 0 && now < cur.start ? plan[cur.k - 1] : null;
      const done = plan.filter((S) => now >= S.end).length;
      ctx.save(); roundRect(ctx, bx, by, side, side, rr * 0.7); ctx.clip();
      const gh = ghosts(Math.min(done, stages - 1));
      if (gh) ctx.drawImage(gh, 0, 0);
      // grid: the lines new at a stage grow in during the split before it
      const gp = inSplit ? clamp((now - inSplit.end - 0.03) / (pause * 0.6)) : 1;
      drawGrid(ctx, cur ? cur.k : stages - 1, gp);
      if (cur && cur.k === 0 && now < cur.start) {
        // the first balls pop in (already showing on frame 0)
        const p = clamp((now + 0.12) / Math.max(0.2, lead - 0.08));
        if (p > 0) drawBalls(ctx, 0, { u: 0.5, v: 0.5, r: r0 }, { scale: ease.back(p) });
      } else if (inSplit) {
        // the full balls flash and fade into rings; four small ones pop out in each box
        const a = now - inSplit.end;
        drawBalls(ctx, inSplit.k, { u: 0.5, v: 0.5, r: 0.5 }, { flash: 1 - a / 0.16, alpha: 1 - clamp((a - 0.05) / 0.2) });
        const p = clamp((a - 0.07) / (pause - 0.1));
        if (p > 0) drawBalls(ctx, inSplit.k + 1, { u: 0.5, v: 0.5, r: r0 }, { scale: ease.back(p) });
      } else if (cur) {
        const S = cur, k = S.k, st = segAt(S, now), g = st.g;
        // squash on each bounce, less as the box fills (the last bounces come so fast they'd stay squashed)
        const room = clamp((1 - 2 * st.r) / 0.3), tb = S.start + g.t / S.speed;
        const sq = g.hit ? (P.squash ?? 0.2) * room * Math.exp(-(now - tb) / 0.07) : 0;
        drawBalls(ctx, k, st, { squash: sq, axis: g.hit, side: g.side, flash: g.hit ? (0.25 + 0.3 * room) * Math.exp(-(now - tb) / 0.05) : 0 });
      } else {
        // the end: every box is full; a colour wave rolls out from the middle in square rings
        const a = now - climaxT, n = cellsAt(stages - 1), cell = side / n, sp = waves(), base = sprites(stages - 1);
        const R = cell * 0.5 - lineW(stages - 1) * 0.5, mixIn = clamp((a - 0.12) / 0.6);
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          const d = ring(i, j, n), ph = d / rings - a * wv, fr = ph - Math.floor(ph);
          const pulse = 1 + 0.08 * mixIn * Math.max(0, Math.sin(Math.PI * 2 * (ph))) ** 3;
          const px = bx + (i + 0.5) * cell, py = by + (j + 0.5) * cell, Rr = R * pulse;
          const b = base[Math.min(base.length - 1, d)], w = sp[Math.floor(fr * sp.length) % sp.length];
          const k2 = Rr / b.R, size = b.img.width * k2;
          ctx.globalAlpha = 1 - mixIn; if (ctx.globalAlpha > 0) ctx.drawImage(b.img, px - size / 2, py - size / 2, size, size);
          ctx.globalAlpha = mixIn; if (mixIn > 0) ctx.drawImage(w, px - size / 2, py - size / 2, size, size);
          if (a < 0.2) { ctx.globalAlpha = 1 - a / 0.2; ctx.drawImage(b.white, px - size / 2, py - size / 2, size, size); }
          ctx.globalAlpha = 1;
        }
      }
      ctx.restore();
      // frame on top
      const glow = now > climaxT ? 0.5 + 0.5 * clamp((now - climaxT) / 0.4) : 0.35;
      ctx.save();
      ctx.shadowColor = rgba(pal.frameGlow || '#7aa2ff', glow); ctx.shadowBlur = 26 * K;
      roundRect(ctx, bx, by, side, side, rr * 0.7); ctx.lineWidth = (P.frame ?? 6) * K; ctx.strokeStyle = rgba(pal.frame || '#e8f0ff'); ctx.stroke();
      ctx.restore();
    },
  };
}
