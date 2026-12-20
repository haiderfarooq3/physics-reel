// ring-escape: a ball bounces inside a set of nested rings. Every ring has a gap and spins at its own speed
// (neighbours turn opposite ways). Gravity pulls the ball down, and each wall hit gives it back the ring's bounce
// height (an energy keeper), so it never dies down; the spinning wall also flicks it along. When the ball slips through
// the gap of the ring it is in, that ring shatters and the next one out becomes the wall. Climax: the last ring breaks
// and the ball flies free; then the rings build back from the middle out (a `ring` event each) and the ball fades in at
// the centre, so the last frame matches the first and the Short loops. Counter: wall bounces (or rings broken with
// "countWhat": "rings").
import { RNG } from '../core/rng.js';
import { rgba, mix, clamp, gradient, ease, ballSprite } from '../core/gfx.js';

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {};
  const rng = RNG(preset.seed ?? 1), fx = rng.fork(5);
  const K = Math.min(W, H) / 1080;
  const N = Math.max(1, Math.round(P.rings ?? 16));
  const cx = W * (P.centerX ?? 0.5), cy = H * (P.centerY ?? 0.462);
  const rMin = (P.rMin ?? 100) * K, rMax = (P.rMax ?? 455) * K;
  const rb = (P.ball ?? 12) * K, lw = (P.line ?? 7) * K, lwActive = lw * (P.activeWidth ?? 1.35);
  const g = (P.gravity ?? 2600) * K, lift = P.lift ?? 0.95, boost = P.boost ?? 0.02, vMin = (P.vMin ?? 320) * K;
  const mu = P.friction ?? 0.25, jit = (P.jitter ?? 4) * Math.PI / 180, cool = P.cooldown ?? 0.035;
  const countWhat = P.countWhat || 'bounces';
  const spin = P.spin || [1.0, 1.5], gap0 = P.gap ?? 64, gap1 = P.gapOuter ?? gap0;
  const ringCol = gradient(pal.rings || ['#ff3d7f', '#ff8a3d', '#ffd23f', '#5cff9d', '#3dd6ff', '#7b5cff', '#ff5cf0']);

  // the rings, inner to outer: radius, gap half-angle, the angle window the ball needs to fit through, spin, phase
  const dir0 = rng.sign(), rings = [];
  for (let j = 0; j < N; j++) {
    const u = N > 1 ? j / (N - 1) : 0, R = rMin + (rMax - rMin) * u;
    const gh = (gap0 + (gap1 - gap0) * u) * Math.PI / 360;
    const w = (spin[0] + (spin[1] - spin[0]) * u) * (P.alternate === false ? dir0 : (j % 2 ? -dir0 : dir0));
    rings.push({ R, gh, fit: gh - (rb + 0.7 * lwActive) / R, w, ph: rng() * Math.PI * 2, col: ringCol(u), broke: -1 });
  }
  const angOf = (j, tt) => rings[j].ph + rings[j].w * tt;
  const wrap = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
  const eTarget = (j) => g * lift * 2 * rings[j].R * (1 + boost * j);
  const vReq = (j, yy) => Math.sqrt(Math.max(vMin * vMin, 2 * (eTarget(j) - g * ((cy + rings[j].R) - yy))));

  let t = 0, k = 0, x = cx, y = cy, vx = 0, vy = 0, bounces = 0, broken = 0, count = 0, countAt = -9, climax = null, lastB = -9, free = false;
  { const a = rng.range(-0.85 * Math.PI, -0.15 * Math.PI), v = vReq(0, cy); vx = Math.cos(a) * v; vy = Math.sin(a) * v; }
  const events = [], curves = { speed: [], rings: [] }, trail = [], sparks = [], frags = [], hits = [];
  const rbOn = P.rebuild !== false, rbAt = P.rebuildAt ?? 1.1, rbStep = P.rebuildStep ?? 0.11, rebuiltAt = []; let rebuilt = 0;

  function shatter(j, big) {
    const r = rings[j], a = angOf(j, t), from = a + r.gh, span = Math.PI * 2 - 2 * r.gh, M = Math.round((P.pieces ?? 12) + j * 0.6) * (big ? 2 : 1);
    for (let i = 0; i < M; i++) {
      const a0 = from + span * i / M + 0.02, a1 = from + span * (i + 1) / M - 0.02, am = (a0 + a1) / 2;
      const mx = cx + Math.cos(am) * r.R, my = cy + Math.sin(am) * r.R, out = fx.range(220, 620) * K * (big ? 1.6 : 1), tang = r.w * r.R * 0.6;
      frags.push({ a0, a1, R: r.R, ox: cx - mx, oy: cy - my, x: mx, y: my, vx: Math.cos(am) * out - Math.sin(am) * tang, vy: Math.sin(am) * out + Math.cos(am) * tang - fx.range(0, 200) * K, rot: 0, vr: fx.range(-5, 5), age: 0, life: fx.range(0.8, 1.4) * (big ? 1.4 : 1), c: r.col });
    }
    for (let i = 0; i < (big ? 90 : 22); i++) { const aa = fx() * Math.PI * 2, sp = fx.range(150, big ? 1500 : 700) * K; sparks.push({ x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, age: 0, life: fx.range(0.35, big ? 1.5 : 0.8), c: big ? ringCol(fx()) : r.col }); }
  }

  function breakRing() {
    rings[k].broke = t; broken++;
    if (countWhat === 'rings') { count = broken; countAt = t; }
    const last = k === N - 1;
    events.push({ t: +t.toFixed(4), type: 'break', n: broken, k, x: +(x / W).toFixed(3) });
    shatter(k, last);
    k++;
    if (last) { climax = t; free = true; events.push({ t: +t.toFixed(4), type: 'climax', n: count }); }
  }

  function substep(h) {
    vy += g * h; x += vx * h; y += vy * h; t += h;
    if (free) return;
    const ring = rings[k], dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1e-9;
    if (d + rb <= ring.R - lwActive / 2) return;
    const del = wrap(Math.atan2(dy, dx) - angOf(k, t));
    if (Math.abs(del) < ring.fit) { if (d > ring.R) breakRing(); return; }
    const nx = dx / d, ny = dy / d, vn = vx * nx + vy * ny;
    if (vn > 0) {
      vx -= 2 * vn * nx; vy -= 2 * vn * ny;
      const tx = -ny, ty = nx, u = ring.w * ring.R, vt = vx * tx + vy * ty; // the spinning wall flicks the ball along
      vx += mu * (u - vt) * tx; vy += mu * (u - vt) * ty;
      const a = rng.range(-jit, jit), c = Math.cos(a), s = Math.sin(a), nvx = vx * c - vy * s; vy = vx * s + vy * c; vx = nvx;
      let sp = Math.hypot(vx, vy); const vn2 = vx * nx + vy * ny;
      if (vn2 > -0.2 * sp) { vx -= (vn2 + 0.2 * sp) * nx; vy -= (vn2 + 0.2 * sp) * ny; }
      const lim0 = ring.R - lwActive / 2 - rb, want = vReq(k, cy + ny * lim0);
      sp = Math.hypot(vx, vy) || 1; vx *= want / sp; vy *= want / sp;
      if (t - lastB > cool) {
        bounces++; lastB = t;
        if (countWhat === 'bounces') { count = bounces; countAt = t; }
        events.push({ t: +t.toFixed(4), type: 'bounce', n: bounces, v: +(want / K).toFixed(0), x: +(x / W).toFixed(3), k });
        hits.push({ t, x: cx + nx * (ring.R - lwActive / 2), y: cy + ny * (ring.R - lwActive / 2), c: ring.col });
      }
    }
    const lim = ring.R - lwActive / 2 - rb - 0.01 * K;
    if (d > lim) { x = cx + nx * lim; y = cy + ny * lim; }
  }

  let spr = null, sprCol = null;
  return {
    get t() { return t; }, get count() { return count; }, get countAt() { return countAt; }, get climax() { return climax; },
    events, curves,
    step() {
      const h0 = 1 / fps, sp = Math.hypot(vx, vy), nSub = free ? 2 : Math.max(6, Math.ceil(sp * h0 / (3 * K)));
      for (let i = 0; i < nSub; i++) substep(h0 / nSub);
      trail.push([x, y]); if (trail.length > (P.trail ?? 9)) trail.shift();
      for (const f of frags) { f.age += h0; f.vy += g * 0.55 * h0; f.x += f.vx * h0; f.y += f.vy * h0; f.rot += f.vr * h0; }
      for (let i = frags.length - 1; i >= 0; i--) if (frags[i].age > frags[i].life) frags.splice(i, 1);
      for (const p of sparks) { p.age += h0; p.vy += g * 0.3 * h0; p.x += p.vx * h0; p.y += p.vy * h0; p.vx *= 0.97; p.vy *= 0.97; }
      for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].age > sparks[i].life) sparks.splice(i, 1);
      while (hits.length && t - hits[0].t > 0.3) hits.shift();
      if (climax != null && rbOn) while (rebuilt < N && t >= climax + rbAt + rebuilt * rbStep) { const at = climax + rbAt + rebuilt * rbStep; rebuiltAt.push(at); rebuilt++; events.push({ t: +at.toFixed(4), type: 'ring', n: rebuilt, x: 0.5 }); }
      curves.speed.push(+(sp / K).toFixed(0)); curves.rings.push(broken);
    },
    checksum() { return `${x.toFixed(6)}|${y.toFixed(6)}|${vx.toFixed(6)}|${vy.toFixed(6)}|${bounces}|${broken}|${t.toFixed(6)}`; },
    draw(ctx) {
      ctx.save(); ctx.lineCap = 'round';
      // a faint floor of light under the arena
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, rMax * 1.15);
      glow.addColorStop(0, rgba(pal.core || '#3a2a7a', 0.35)); glow.addColorStop(1, rgba(pal.core || '#3a2a7a', 0));
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, rMax * 1.15, 0, Math.PI * 2); ctx.fill();
      // rings still standing, outer first so the one the ball is in sits on top
      for (let j = N - 1; j >= k; j--) {
        const r = rings[j], a = angOf(j, t), active = j === k && !free;
        let col = r.col;
        if (active) { const age = t - lastB; if (age >= 0 && age < 0.14) col = mix(col, '#ffffff', 0.55 * (1 - age / 0.14)); }
        ctx.strokeStyle = rgba(col, active ? 1 : (P.idleAlpha ?? 0.72)); ctx.lineWidth = active ? lwActive : lw;
        ctx.beginPath(); ctx.arc(cx, cy, r.R, a + r.gh, a - r.gh + Math.PI * 2); ctx.stroke();
      }
      // after the escape the rings build back from the middle out (the loop back to the first frame)
      for (let j = rebuilt - 1; j >= 0; j--) {
        const r = rings[j], kk = clamp((t - rebuiltAt[j]) / 0.28); if (kk <= 0) continue;
        const a = angOf(j, t), flash = 1 - clamp((t - rebuiltAt[j]) / 0.35);
        ctx.strokeStyle = rgba(mix(r.col, '#ffffff', 0.6 * flash), (P.idleAlpha ?? 0.72) * ease.out(kk) + 0.28 * flash * kk); ctx.lineWidth = lw * (1 + 0.6 * flash);
        ctx.beginPath(); ctx.arc(cx, cy, r.R * (0.9 + 0.1 * ease.out(kk)), a + r.gh, a - r.gh + Math.PI * 2); ctx.stroke();
      }
      if (rebuilt === N) { const kk = clamp((t - rebuiltAt[N - 1] - 0.15) / 0.35); if (kk > 0) { const s0 = ballSprite(rb, pal.ball || '#ffffff', pal.ballStyle || 'glossy'); ctx.globalAlpha = kk; ctx.fillStyle = rgba(rings[0].col, 0.35); ctx.beginPath(); ctx.arc(cx, cy, rb * 1.9, 0, Math.PI * 2); ctx.fill(); ctx.drawImage(s0, cx - s0.width / 2, cy - s0.height / 2); ctx.globalAlpha = 1; } }
      // pieces of broken rings
      for (const f of frags) {
        const kk = f.age / f.life; ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot);
        ctx.strokeStyle = rgba(mix(f.c, '#ffffff', 0.35 * (1 - kk)), 1 - ease.out(kk) * 0.95); ctx.lineWidth = lw * (1 - 0.4 * kk);
        ctx.beginPath(); ctx.arc(f.ox, f.oy, f.R, f.a0, f.a1); ctx.stroke(); ctx.restore();
      }
      // wall hits: a small ring of light where the ball struck
      for (const h of hits) { const kk = (t - h.t) / 0.3; if (kk < 0) continue; ctx.strokeStyle = rgba(mix(h.c, '#ffffff', 0.5), 0.8 * (1 - kk)); ctx.lineWidth = 3 * K; ctx.beginPath(); ctx.arc(h.x, h.y, rb * (0.8 + 2.2 * ease.out(kk)), 0, Math.PI * 2); ctx.stroke(); }
      for (const p of sparks) { const kk = p.age / p.life; ctx.fillStyle = rgba(p.c, 1 - kk); ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.5, 4.5 * K * (1 - 0.5 * kk)), 0, Math.PI * 2); ctx.fill(); }
      // the ball and its trail, tinted by the ring it is in
      const tint = free ? (pal.ballFree || '#ffffff') : rings[Math.min(k, N - 1)].col;
      if (trail.length > 1) { for (let i = 1; i < trail.length; i++) { const f = i / trail.length; ctx.strokeStyle = rgba(tint, (free ? 0.7 : 0.5) * f); ctx.lineWidth = rb * 2 * (0.3 + 0.7 * f); ctx.beginPath(); ctx.moveTo(trail[i - 1][0], trail[i - 1][1]); ctx.lineTo(trail[i][0], trail[i][1]); ctx.stroke(); } }
      const ballC = pal.ball || '#ffffff';
      if (!spr || sprCol !== ballC) { spr = ballSprite(rb, ballC, pal.ballStyle || 'glossy'); sprCol = ballC; }
      if (x > -60 * K && x < W + 60 * K && y > -60 * K && y < H + 60 * K) {
        ctx.fillStyle = rgba(tint, 0.35); ctx.beginPath(); ctx.arc(x, y, rb * 1.9, 0, Math.PI * 2); ctx.fill();
        ctx.drawImage(spr, x - spr.width / 2, y - spr.height / 2);
      }
      // the escape: a shockwave from the last ring
      if (climax != null) {
        const age = t - climax;
        if (age >= 0 && age < 1.3) { const kk = age / 1.3; ctx.strokeStyle = rgba('#ffffff', 0.9 * (1 - kk)); ctx.lineWidth = 14 * K * (1 - kk) + 1; ctx.beginPath(); ctx.arc(cx, cy, rMax + 900 * K * ease.out(kk), 0, Math.PI * 2); ctx.stroke(); }
        if (age >= 0 && age < 0.35) { ctx.fillStyle = rgba('#ffffff', 0.28 * (1 - age / 0.35)); ctx.fillRect(0, 0, W, H); }
      }
      ctx.restore();
    },
  };
}
