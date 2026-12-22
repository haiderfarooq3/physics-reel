// poly-pi: a ball bounces inside a shape and every bounce adds a side. The wall kinks outward where the ball hit, the
// new corner pops out to the dotted circle and the others shuffle round until all the sides are equal again. A string
// ties each new corner to the one before, so the path of the ball stays behind as string art. The counter is measured
// from the shape on screen: the distance around it divided by the width of the dotted circle. A triangle gives 2.598, a
// hexagon exactly 3, and it creeps up to 3.141 at 96 sides, the shape Archimedes used to pin down pi (climax). Then the
// sides unwind back to the first triangle, so the Short loops.
// The bounces land on the notes of the tune in their own rhythm, at a tempo that climbs from bpm[0] to bpm[1]: a long
// note gets a long flight, a short note a short one, so the ball keeps a steady pace and the tune stays recognisable.
import { RNG } from '../core/rng.js';
import { rgba, mix, clamp, gradient, ease, ballSprite, extruded } from '../core/gfx.js';
import { sequence } from '../../tools/melodies.mjs';

const TAU = Math.PI * 2;

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {};
  const rng = RNG(preset.seed ?? 1), fx = rng.fork(5);
  const K = Math.min(W, H) / 1080;
  const n0 = Math.max(3, Math.round(P.from ?? 3)), n1 = Math.max(n0 + 1, Math.round(P.to ?? 96)), M = n1 - n0;
  const cx = W * (P.centerX ?? 0.5), cy = H * (P.centerY ?? 0.462), R = (P.radius ?? 440) * K;
  const rb = (P.ball ?? 17) * K, lw = (P.line ?? 10) * K, inset = rb + lw * 0.5;
  const grad = gradient(pal.sides || ['#ff3d7f', '#ff8a3d', '#ffd23f', '#5cff9d', '#3dd6ff', '#8b7bff', '#ff5cf0']);
  const colOf = (n) => grad((n - n0) / (n1 - n0));

  // the timetable: hit h lands on note h of the tune
  let lens = P.beats || sequence(preset.audio && preset.audio.melody).map((n) => n.beats); if (!lens.length) lens = [1];
  const bpm = P.bpm || [84, 250], tFirst = P.first ?? 0.5, at = [0];
  for (let h = 1; h < M; h++) at.push(at[h - 1] + lens[(h - 1) % lens.length]);
  const B = at[M - 1] || 1, lr = Math.log(bpm[1] / bpm[0]);
  const timeOf = (b) => tFirst + (Math.abs(lr) < 1e-6 ? b * 60 / bpm[0] : (60 * B / (bpm[0] * lr)) * (1 - Math.exp(-lr * b / B)));
  const tHit = at.map(timeOf), tClimax = tHit[M - 1], tail = preset.tail ?? 5.2;
  const tUn0 = tClimax + (P.hold ?? 2.9), dUn = P.unwind ?? 1.4, tEnd = tClimax + tail;

  // the shape: corners in order round the middle, each with an angle (in the turning frame) and a distance from the middle
  const rot0 = (P.turn ?? -90) * Math.PI / 180, spin = (P.spin ?? 0.2) * (P.spinDir ?? rng.sign());
  const tauA = P.settle ?? 0.15, tauR = P.bulge ?? 0.06;
  const rotAt = (tt) => rot0 + spin * tt;
  let verts = [], tIns = -9;
  for (let i = 0; i < n0; i++) { const a = TAU * i / n0; verts.push({ a0: a, r0: 1, aT: a }); }
  const angOf = (v, tt) => v.aT + (v.a0 - v.aT) * Math.exp(-(tt - tIns) / tauA);
  const radOf = (v, tt) => 1 + (v.r0 - 1) * Math.exp(-(tt - tIns) / tauR);
  const posOf = (v, tt) => { const a = angOf(v, tt) + rotAt(tt), r = radOf(v, tt) * R; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
  const polyAt = (tt) => verts.map((v) => posOf(v, tt));
  const around = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += Math.hypot(b[0] - a[0], b[1] - a[1]); } return s; };

  // how far the ball can fly from (ax, ay) before it touches a wall of polygon p, and which wall that is
  function cast(p, ax, ay, dx, dy) {
    let s = 1e9, side = -1, nx = 0, ny = 0;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey) || 1e-9;
      const ux = ey / l, uy = -ex / l, vd = ux * dx + uy * dy; if (vd <= 1e-6) continue;
      const q = (ux * (a[0] - ax) + uy * (a[1] - ay) - inset) / vd;
      if (q < s) { s = q; side = i; nx = ux; ny = uy; }
    }
    return { s, side, nx, ny };
  }

  // how close the ball centre at (x, y) is to the nearest wall of polygon p, less the ball: under 0 it would be in the wall
  function room(p, x, y) {
    let m = 1e9; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey) || 1e-9; m = Math.min(m, (ey * (a[0] - x) - ex * (a[1] - y)) / l - inset); }
    return m;
  }

  let t = 0, h = 0, fly = null, count = 0, countAt = -9, climax = null, sides = n0, lastHit = -9, unwound = n1, beatK = 0;
  const events = [], curves = { speed: [], sides: [] }, strings = [], hits = [], sparks = [], path = [];
  const stride = (P.stride ?? 390) * K, clear = (P.clear ?? 0.36) * R, step = 3 * Math.PI / 180;

  // the next flight leaves close to a mirror bounce, nudged so its length fits the note and it stays clear of the number
  function launch(ax, ay, t0, dir, nx, ny, len) {
    const t1 = tHit[h], p = polyAt(t1), mid = [0.15, 0.3, 0.45, 0.6, 0.8].map((k) => [k, polyAt(t0 + (t1 - t0) * k)]); let best = null;
    const base = Math.atan2(dir[1], dir[0]);
    for (let k = -26; k <= 26; k++) {
      const a = base + k * step, dx = Math.cos(a), dy = Math.sin(a), noise = rng();
      if (nx != null && -(dx * nx + dy * ny) < 0.24) continue;
      const c = cast(p, ax, ay, dx, dy); if (!(c.s > 0.22 * R) || room(p, ax + dx * c.s, ay + dy * c.s) < -0.5) continue; // it has to end inside the shape, on one wall
      let through = 0; for (const [k, q] of mid) through = Math.max(through, -room(q, ax + dx * c.s * k, ay + dy * c.s * k)); // the walls move while it flies: stay clear of them
      const D = Math.abs((cx - ax) * dy - (cy - ay) * dx), near = sides >= 6 && D < clear ? 1 - D / clear : 0;
      const cost = 2 * Math.abs(Math.log(c.s / len)) + 0.7 * (k * step) * (k * step) + 2.2 * near + 0.22 * noise + 6 * Math.max(0, through) / inset;
      if (!best || cost < best.cost) best = { cost, dx, dy, ...c };
    }
    if (!best) { const a = Math.atan2(cy - ay, cx - ax), dx = Math.cos(a), dy = Math.sin(a); best = { dx, dy, ...cast(p, ax, ay, dx, dy) }; }
    fly = { t0, t1, ax, ay, bx: ax + best.dx * best.s, by: ay + best.dy * best.s, dx: best.dx, dy: best.dy, side: best.side, nx: best.nx, ny: best.ny, v: best.s / Math.max(1e-6, t1 - t0) };
  }
  { const a = rng() * TAU; launch(cx, cy, 0, [Math.cos(a), Math.sin(a)], null, null, stride * 0.9); }
  count = around(polyAt(0)) / (2 * R);
  path.push([cx, cy]);

  function hit() {
    const th = tHit[h], f = fly, qx = f.bx + f.nx * inset, qy = f.by + f.ny * inset, i = f.side;
    // freeze every corner where it is now, then add the new one on the wall between corners i and i + 1
    for (const v of verts) { const a = angOf(v, th), r = radOf(v, th); v.a0 = a; v.r0 = r; }
    let a = Math.atan2(qy - cy, qx - cx) - rotAt(th); while (a < verts[i].a0) a += TAU; while (a >= verts[i].a0 + TAU) a -= TAU;
    const nv = { a0: a, r0: Math.hypot(qx - cx, qy - cy) / R, aT: a };
    verts.splice(i + 1, 0, nv); tIns = th; sides = verts.length;
    let off = 0; for (let j = 0; j < sides; j++) off += verts[j].a0 - TAU * j / sides; off /= sides;
    for (let j = 0; j < sides; j++) verts[j].aT = off + TAU * j / sides;
    if (prevV) strings.push({ p: prevV, q: nv, c: colOf(sides), h }); prevV = nv;
    const c = colOf(sides); lastHit = th; countAt = th;
    events.push({ t: +th.toFixed(4), type: 'bounce', n: h + 1, sides, v: +(f.v / K).toFixed(0), x: +(qx / W).toFixed(3) });
    hits.push({ t: th, x: qx, y: qy, nx: f.nx, ny: f.ny, c });
    const burst = sides > 40 ? 5 : 9; for (let s = 0; s < burst; s++) { const aa = Math.atan2(-f.ny, -f.nx) + fx.range(-1.2, 1.2), sp = fx.range(160, 620) * K; sparks.push({ x: qx, y: qy, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, age: 0, life: fx.range(0.2, 0.5), c }); }
    path.push([f.bx, f.by]);
    h++;
    if (h >= M) {
      climax = th; events.push({ t: +th.toFixed(4), type: 'climax', n: sides }); fly = { ...f, t0: th, t1: th + 0.3, ax: f.bx, ay: f.by, bx: cx, by: cy, home: true };
      for (let s = 0; s < 110; s++) { const v = verts[Math.floor(fx() * sides)], [x, y] = posOf(v, th), aa = Math.atan2(y - cy, x - cx) + fx.range(-0.6, 0.6), sp = fx.range(120, 900) * K; sparks.push({ x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, age: 0, life: fx.range(0.4, 1.3), c: grad(fx()) }); }
      return;
    }
    const d = f.dx * f.nx + f.dy * f.ny;
    launch(f.bx, f.by, th, [f.dx - 2 * d * f.nx, f.dy - 2 * d * f.ny], f.nx, f.ny, clamp(stride * (lens[(h - 1) % lens.length] / (P.unit ?? 0.5)), 300 * K, 0.93 * 2 * (R - inset)));
  }
  let prevV = null;

  const ballAt = (tt) => { if (!fly) return [cx, cy]; const k = clamp((tt - fly.t0) / Math.max(1e-6, fly.t1 - fly.t0)), q = fly.home ? k * k : k; return [fly.ax + (fly.bx - fly.ax) * q, fly.ay + (fly.by - fly.ay) * q]; };
  const unK = (tt) => clamp((tt - tUn0) / dUn), nUn = (tt) => n0 + (n1 - n0) * Math.pow(1 - unK(tt), P.unwindPow ?? 2.4);
  // while it unwinds, n is not whole: every side is as long as in a regular shape of n sides and the last one is what is left
  function unwindPoly(tt) { const n = nUn(tt), turn = rot0 + spin * (tt - tEnd), out = []; for (let i = 0; i < n - 1e-3; i++) { const a = TAU * i / n + turn; out.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R]); } return out; }

  let spr = null;
  const line = (ctx, p) => { ctx.beginPath(); p.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); };
  return {
    get t() { return t; }, get count() { return count; }, get countAt() { return countAt; }, get climax() { return climax; }, get sub() { return sides; },
    events, curves,
    step() {
      const h0 = 1 / fps; t += h0;
      while (h < M && tHit[h] <= t + 1e-9) hit();
      while (beatK <= B && timeOf(beatK) <= t + 1e-9) { events.push({ t: +timeOf(beatK).toFixed(4), type: 'beat', n: beatK + 1, x: 0.5 }); beatK++; }
      if (climax != null && t >= tUn0) {
        const n = nUn(t), r = Math.max(n0, Math.round(n)); count = around(unwindPoly(t)) / (2 * R);
        if (r < unwound) { unwound = r; sides = r; events.push({ t: +t.toFixed(4), type: 'unwind', n: r, x: 0.5 }); }
      } else count = around(polyAt(t)) / (2 * R);
      const [x, y] = ballAt(t); path.push([x, y]); while (path.length > 14) path.shift();
      for (const p of sparks) { p.age += h0; p.x += p.vx * h0; p.y += p.vy * h0; p.vx *= 0.94; p.vy = p.vy * 0.94 + 260 * K * h0; }
      for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].age > sparks[i].life) sparks.splice(i, 1);
      while (hits.length && t - hits[0].t > 0.45) hits.shift();
      curves.speed.push(climax == null && fly ? +(fly.v / K).toFixed(0) : 0); curves.sides.push(sides);
    },
    checksum() { const [x, y] = ballAt(t); return `${x.toFixed(5)}|${y.toFixed(5)}|${count.toFixed(8)}|${sides}|${h}|${t.toFixed(5)}`; },
    draw(ctx) {
      const un = climax != null && t >= tUn0, poly = un ? unwindPoly(t) : polyAt(t), c = un ? colOf(Math.max(n0, nUn(t))) : colOf(sides);
      const age = climax == null ? -1 : t - climax, gold = pal.pi || '#ffd23f';
      const flash = clamp(1 - (t - lastHit) / 0.13), won = age >= 0 && !un ? clamp(age / 0.25) : un ? 1 - unK(t) : 0, edge = mix(mix(c, gold, won), '#ffffff', 0.45 * flash);
      ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      // light on the floor of the arena
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 1.25); g.addColorStop(0, rgba(c, 0)); g.addColorStop(0.72, rgba(c, 0.05)); g.addColorStop(0.82, rgba(c, 0.13)); g.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 1.25, 0, TAU); ctx.fill();
      // the dotted circle the shape is growing into
      ctx.strokeStyle = rgba(pal.guide || '#ffffff', 0.38); ctx.lineWidth = 4.5 * K; ctx.setLineDash([0.1, TAU * R / 120]); ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      // the inside
      line(ctx, poly); ctx.fillStyle = rgba(pal.inside || '#0a0818', 0.9); ctx.fill(); ctx.fillStyle = rgba(c, 0.025 + 0.05 * flash); ctx.fill();
      // how many sides it has now, big and quiet in the middle
      const numA = age >= 0 ? (un ? clamp((unK(t) - 0.9) / 0.1) : clamp(1 - age / 0.25)) : 1;
      if (numA > 0) {
        const pop = 1 + 0.16 * Math.exp(-Math.max(0, t - lastHit) * 12), fs = 190 * K;
        ctx.save(); ctx.globalAlpha = numA; ctx.translate(cx, cy); ctx.scale(pop, pop); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
        ctx.font = `800 ${fs}px Rubik`; ctx.fillStyle = rgba('#ffffff', 0.3); ctx.fillText(String(un ? n0 : sides), 0, fs * 0.27);
        ctx.font = `400 ${40 * K}px Lilita`; ctx.letterSpacing = `${(4 * K).toFixed(1)}px`; ctx.fillStyle = rgba('#ffffff', 0.36); ctx.fillText('SIDES', 2 * K, fs * 0.27 + 52 * K); ctx.restore();
      }
      // the strings: one per bounce, tied corner to corner
      const dim = age < 0 ? 1 : un ? 0.22 * clamp(1 - unK(t) / 0.3) : age < 0.18 ? 1.5 : 0.22 + 1.28 * Math.exp(-(age - 0.18) / 0.22);
      if (dim > 0.01) { ctx.globalCompositeOperation = 'lighter'; for (const s of strings) { const a = posOf(s.p, t), b = posOf(s.q, t), old = h - 1 - s.h, al = clamp(((P.stringAlpha ?? 0.4) + 0.55 * Math.exp(-old / 3.2)) * dim); ctx.strokeStyle = rgba(mix(s.c, '#ffffff', 0.35 * Math.exp(-old / 1.4)), al); ctx.lineWidth = ((P.string ?? 3) + 2.2 * Math.exp(-old / 2)) * K; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); } ctx.globalCompositeOperation = 'source-over'; }
      // the string being drawn right now
      const [x, y] = ballAt(t);
      if (climax == null && prevV) { const a = posOf(prevV, t); ctx.strokeStyle = rgba(mix(c, '#ffffff', 0.4), 0.95); ctx.lineWidth = 4.6 * K; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(x, y); ctx.stroke(); }
      // the walls and corners
      line(ctx, poly); ctx.strokeStyle = rgba(edge, 0.28); ctx.lineWidth = lw * 2.6; ctx.stroke(); ctx.strokeStyle = rgba(edge); ctx.lineWidth = lw * (1 + 0.25 * flash); ctx.stroke();
      { const rv = Math.max(3.4, 11 - sides * 0.16) * K; for (let i = 0; i < poly.length; i++) { const p = poly[i]; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(p[0], p[1], rv, 0, TAU); ctx.fill(); } }
      for (const q of hits) { const k = (t - q.t) / 0.45; if (k < 0) continue; ctx.strokeStyle = rgba(mix(q.c, '#ffffff', 0.5), 0.85 * (1 - k)); ctx.lineWidth = 5 * K * (1 - k) + 1; ctx.beginPath(); ctx.arc(q.x, q.y, rb * (0.6 + 4.2 * ease.out(k)), 0, TAU); ctx.stroke(); }
      for (const p of sparks) { const k = p.age / p.life; ctx.fillStyle = rgba(p.c, 1 - k); ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.4, 5 * K * (1 - 0.6 * k)), 0, TAU); ctx.fill(); }
      // the ball with a short comet tail
      const born = un ? clamp((unK(t) - 0.86) / 0.14) : 1, gone = age >= 0 && !un ? clamp(1 - (age - 0.26) / 0.06) : 1, ba = climax == null ? 1 : un ? born : gone;
      if (ba > 0) {
        if (!un) { // comet tail: soft dots every few px back along the path, so it bends round a bounce without seams
          const len = 230 * K, gap = 6 * K, pts = []; let at = gap, run = 0;
          for (let i = path.length - 1; i > 0 && at < len; i--) { const p = path[i], q = path[i - 1], d = Math.hypot(p[0] - q[0], p[1] - q[1]); while (at <= run + d && at < len) { const m = (at - run) / Math.max(1e-6, d); pts.push([p[0] + (q[0] - p[0]) * m, p[1] + (q[1] - p[1]) * m, 1 - at / len]); at += gap; } run += d; }
          ctx.fillStyle = rgba(mix(c, '#ffffff', 0.3), 0.13 * ba); for (let i = pts.length - 1; i >= 0; i--) { const f = pts[i][2]; ctx.beginPath(); ctx.arc(pts[i][0], pts[i][1], rb * (0.2 + 0.72 * f), 0, TAU); ctx.fill(); }
        }
        if (!spr) spr = ballSprite(rb, pal.ball || '#ffffff', pal.ballStyle || 'glossy');
        ctx.globalAlpha = ba; ctx.fillStyle = rgba(c, 0.4); ctx.beginPath(); ctx.arc(x, y, rb * 1.8, 0, TAU); ctx.fill(); ctx.drawImage(spr, x - spr.width / 2, y - spr.height / 2); ctx.globalAlpha = 1;
      }
      // the payoff: the ball lands in the middle and turns into the sign for pi
      if (age >= 0) {
        if (age < 1.2) { const k = age / 1.2; ctx.strokeStyle = rgba(gold, 0.9 * (1 - k)); ctx.lineWidth = 16 * K * (1 - k) + 1; ctx.beginPath(); ctx.arc(cx, cy, R + 620 * K * ease.out(k), 0, TAU); ctx.stroke(); }
        const k = un ? 1 - clamp(unK(t) / 0.55) : clamp((age - 0.28) / 0.45);
        if (k > 0) { const s = un ? ease.inOut(k) : ease.back(k), size = (P.piSize ?? 470) * K, breathe = 1 + 0.018 * Math.sin((age - 0.3) * 4.2); ctx.save(); ctx.globalAlpha = clamp(k * 3); ctx.translate(cx, cy); ctx.scale(s * breathe, s * breathe); extruded(ctx, '\u03c0', 0, size * 0.235, { size, family: 'Georgia, "Times New Roman", serif', weight: 700, color: gold, depth: 0.06, depthColor: pal.piDepth || '#7a4a00', outline: 0.05, outlineColor: '#000000', glow: 0.18 }); ctx.restore(); }
        if (age < 0.3) { ctx.fillStyle = rgba('#ffffff', 0.32 * (1 - age / 0.3)); ctx.fillRect(0, 0, W, H); }
      }
      ctx.restore();
    },
  };
}
