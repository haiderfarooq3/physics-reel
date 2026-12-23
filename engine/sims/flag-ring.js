// flag-ring: a crowd of flag balls bounces inside a ring that turns and has one gap. A flag that slips through the gap is
// out: it flies off, and its place on the board under the ring goes dark. The fewer are left, the bigger they get.
// Climax: the last flag but one goes out, the ring closes round the last one, which rolls to the middle and wears a crown.
// Every flag has the same ball and the same rules, and the start places are shuffled, so it's pure chance: the seed picks
// the winner, nothing is ranked. Collisions: equal masses, elastic, plus an energy keeper at the wall so nobody dies down.
// Fixed substeps and seeded randomness: the same seed gives the same winner.
import { RNG } from '../core/rng.js';
import { FLAGS, drawFlagBall } from '../core/flags.js';
import { rgba, mix, clamp, lerp, ease, canvas, hex } from '../core/gfx.js';

const TAU = Math.PI * 2;

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {};
  const rng = RNG(preset.seed ?? 1), fx = rng.fork(5);
  const K = Math.min(W, H) / 1080;
  const codes = P.flags || Object.keys(FLAGS), N = codes.length;
  const names = codes.map((c) => ((P.names || {})[c] || (FLAGS[c] ? FLAGS[c].name : c)).toUpperCase());
  const cx = W * (P.centerX ?? 0.5), cy = H * (P.centerY ?? 0.452), R = (P.radius ?? 430) * K, lw = (P.line ?? 16) * K;
  const g = (P.gravity ?? 620) * K, lift = P.lift ?? 0.86, vMin = (P.vMin ?? 300) * K, keep = P.keep ?? 0.5, jit = (P.jitter ?? 3) * Math.PI / 180;
  const r0 = (P.ball ?? 29) * K, rMax = (P.ballMax ?? 74) * K, growPow = P.grow ?? 0.3;
  const gap0 = P.gap ?? 40, gap1 = P.gapEnd ?? gap0, w0 = P.spin ?? 1.05, w1 = P.spinEnd ?? w0, SUB = P.substeps ?? 10;
  const dir = rng.sign(), minSp = (P.maxSpeed ?? 1250) * K;

  // the crowd: a sunflower pattern (evenly spread, nobody overlaps), the flags shuffled over it
  const order = codes.map((_, i) => i);
  for (let i = N - 1; i > 0; i--) { const j = rng.int(0, i);[order[i], order[j]] = [order[j], order[i]]; }
  const spread = R - lw / 2 - r0 - 10 * K, turn = rng() * TAU;
  const balls = order.map((c, i) => {
    const d = spread * Math.sqrt((i + 0.5) / N), a = turn + i * 2.399963, va = rng() * TAU, v = rng.range(320, 620) * K;
    return { c, x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, vx: Math.cos(va) * v, vy: Math.sin(va) * v, out: -1 };
  });
  const byCode = []; balls.forEach((b) => { byCode[b.c] = b; });
  let live = balls.slice(), r = r0, t = 0, climax = null, winner = null, gapA = dir > 0 ? Math.PI * (P.gapStart ?? 0.9) : Math.PI * (1 - (P.gapStart ?? 0.9)), spinNow = w0 * dir, lastHit = -9;
  const outs = [], hits = [], events = [], curves = { speed: [], danger: [] }, near = new Map();
  const put = (type, o) => events.push({ t: +t.toFixed(4), type, ...o });
  const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  const halfGap = () => { const u = 1 - (live.length - 1) / Math.max(1, N - 1); return lerp(gap0, gap1, u) * Math.PI / 360; };

  function reflect(b, nx, ny, wx, wy, keeper) { // bounce off a wall point that moves with (wx, wy); n points into the wall
    const vn = (b.vx - wx) * nx + (b.vy - wy) * ny; if (vn <= 0) return 0;
    b.vx -= 2 * vn * nx; b.vy -= 2 * vn * ny;
    if (keeper) {
      const a = rng.range(-jit, jit), c = Math.cos(a), s = Math.sin(a), nvx = b.vx * c - b.vy * s; b.vy = b.vx * s + b.vy * c; b.vx = nvx;
      const h = Math.max(0, cy + R - b.y), want = Math.sqrt(Math.max(vMin * vMin, 2 * (g * 2 * R * lift - g * h))), sp = Math.hypot(b.vx, b.vy) || 1, k = lerp(1, want / sp, keep);
      b.vx *= k; b.vy *= k;
      const back = b.vx * nx + b.vy * ny; if (back > -60 * K) { b.vx -= (back + 60 * K) * nx; b.vy -= (back + 60 * K) * ny; } // always leave the wall
    }
    return vn;
  }

  function goOut(b) {
    b.out = t; b.p0 = [b.x, b.y]; b.v0 = [b.vx, b.vy]; b.r0 = r; live = live.filter((o) => o !== b); outs.push(b); b.place = live.length + 1;
    put('out', { who: names[b.c], left: live.length, x: +(b.x / W).toFixed(3) });
    if (live.length === 1) { climax = t; winner = live[0]; winner.p0 = [winner.x, winner.y]; winner.v0 = [winner.vx, winner.vy]; winner.r0 = r; put('climax', { who: names[winner.c], x: 0.5 }); }
  }

  function substep(h) {
    const u = 1 - (live.length - 1) / Math.max(1, N - 1); spinNow += (lerp(w0, w1, u) * dir - spinNow) * Math.min(1, h * 1.5);
    gapA = wrap(gapA + spinNow * h); t += h;
    const gh = halfGap(), want = Math.min(rMax, r0 * Math.pow(N / live.length, growPow)); r += (want - r) * Math.min(1, h * 2.2);
    for (const b of live) { b.vy += g * h; const sp = Math.hypot(b.vx, b.vy); if (sp > minSp) { b.vx *= minSp / sp; b.vy *= minSp / sp; } b.x += b.vx * h; b.y += b.vy * h; }
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j], dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy; if (d2 >= 4 * r * r || d2 === 0) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, push = (2 * r - d) / 2, vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      if (vn > 0) { a.vx -= vn * nx; a.vy -= vn * ny; b.vx += vn * nx; b.vy += vn * ny; if (vn > 160 * K) put('knock', { v: +(vn / K).toFixed(0), x: +((a.x + b.x) / 2 / W).toFixed(3) }); }
    }
    for (const b of live.slice()) {
      if (climax != null) return;
      let dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy) || 1e-9;
      if (d > R + r + lw / 2) { goOut(b); continue; }
      const del = wrap(Math.atan2(dy, dx) - gapA), ws = spinNow * R;
      if (Math.abs(del) >= gh) {
        const nx = dx / d, ny = dy / d;
        if (d <= R) {
          const lim = R - lw / 2 - r;
          if (d > lim) {
            const v = reflect(b, nx, ny, -ny * ws * 0.12, nx * ws * 0.12, true); b.x = cx + nx * lim; b.y = cy + ny * lim;
            if (v > 60 * K) { hits.push({ t, a: Math.atan2(ny, nx), c: b.c }); lastHit = t; put('bounce', { v: +(v / K).toFixed(0), x: +(b.x / W).toFixed(3) }); }
          }
        } else { const lim = R + lw / 2 + r; if (d < lim) { reflect(b, -nx, -ny, 0, 0, false); b.x = cx + nx * lim; b.y = cy + ny * lim; } }
      }
      for (const s of [-1, 1]) { // the two ends of the ring
        const a = gapA + s * gh, ex = cx + Math.cos(a) * R, ey = cy + Math.sin(a) * R, qx = ex - b.x, qy = ey - b.y, q = Math.hypot(qx, qy) || 1e-9, lim = r + lw / 2;
        if (q < lim) {
          const nx = qx / q, ny = qy / q; reflect(b, nx, ny, -Math.sin(a) * ws, Math.cos(a) * ws, false); b.x = ex - nx * lim; b.y = ey - ny * lim;
          if (d < R) { near.set(b, [...(near.get(b) || []), t]); put('edge', { x: +(b.x / W).toFixed(3) }); }
        }
      }
    }
  }

  // the board under the ring: one place per flag, in the order of `flags`
  const cols = P.boardCols ?? 16, br = (P.boardBall ?? 20) * K, px = (P.boardPitch ?? 53) * K, py = (P.boardRow ?? 52) * K, by = H * (P.boardY ?? 0.726), rows = Math.ceil(N / cols), noteY = H * (P.noteY ?? 0.6975);
  const slot = (c) => { const row = Math.floor(c / cols), n = Math.min(cols, N - row * cols); return [cx + ((c % cols) - (n - 1) / 2) * px, by + row * py]; };
  const FLY = P.fly ?? 0.75, DARK = 0.12; // seconds a flag that is out keeps flying, and when its place on the board goes dark
  const sprites = new Map(); // every flag once as a big round picture, scaled when drawn
  const sprite = (c) => { let s = sprites.get(c); if (!s) { const q = 120; s = canvas(q * 2 + 16, q * 2 + 16); drawFlagBall(s.getContext('2d'), codes[c], q + 8, q + 8, q); sprites.set(c, s); } return s; };
  const ball = (ctx, c, x, y, rr, a = 1) => { const s = sprite(c), q = (rr / 120) * (s.width / 2); if (a < 1) ctx.globalAlpha = a; ctx.drawImage(s, x - q, y - q, q * 2, q * 2); if (a < 1) ctx.globalAlpha = 1; };
  const herm = (p0, v0, p1, u, T) => { const u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * v0 * T + (-2 * u3 + 3 * u2) * p1; };
  const conf = Array.from({ length: 110 }, () => ({ a: fx() * TAU, v: fx.range(250, 1150), s: fx.range(8, 17), w: fx.range(-9, 9), c: fx.int(0, 5), d: fx.range(0, 0.25) }));
  const confCols = (pal.confetti || ['#ffd23f', '#ff5a6e', '#5fe08a', '#58b7ff', '#ffffff', '#ff9d3d']).map(hex);

  function noteNow(now) { // the line between the ring and the board: who just went out, and how many are left near the end
    if (climax != null && now >= climax - 1e-6) return null;
    const b = outs[outs.length - 1]; if (!b) return { a: 1, z: 1, parts: [[P.startNote || 'THROUGH THE GAP = OUT', '#ffffff']] };
    const age = now - b.out, few = live.length <= (P.fewFrom ?? 5) && live.length > 1, n = `ONLY ${live.length} LEFT`;
    if (few && age > 1.1) { const q = age - 1.1; return { a: clamp(q / 0.1), z: ease.back(q / 0.25), parts: [[n, pal.accent || '#ffd23f']] }; }
    return { a: clamp(age / 0.06), z: 0.86 + 0.14 * ease.back(age / 0.18), parts: [[names[b.c], '#ffffff'], [' IS OUT', pal.out || '#ff5a5a']] };
  }
  function drawNote(ctx, now) {
    const m = noteNow(now); if (!m) return; ctx.save(); ctx.globalAlpha = m.a; ctx.translate(cx, noteY); ctx.scale(m.z, m.z);
    ctx.font = `400 ${(P.noteSize ?? 46) * K}px Lilita`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.lineJoin = 'round'; ctx.lineWidth = 9 * K; ctx.strokeStyle = 'rgba(0,0,0,0.9)';
    const ws = m.parts.map(([s]) => ctx.measureText(s).width); let x = -ws.reduce((a, b) => a + b, 0) / 2;
    m.parts.forEach(([s], i) => { ctx.strokeText(s, x + ws.slice(0, i).reduce((a, b) => a + b, 0), 0); }); m.parts.forEach(([s, col], i) => { ctx.fillStyle = col; ctx.fillText(s, x, 0); x += ws[i]; }); ctx.restore();
  }
  function crown(ctx, rr) {
    ctx.save(); ctx.translate(0, -rr * 0.9); const w = rr * 0.62, h = rr * 0.52; ctx.lineJoin = 'round'; ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#7a4a00'; ctx.lineWidth = Math.max(3 * K, rr * 0.045);
    ctx.beginPath(); ctx.moveTo(-w, 0); ctx.lineTo(-w * 1.12, -h); ctx.lineTo(-w * 0.45, -h * 0.45); ctx.lineTo(0, -h * 1.22); ctx.lineTo(w * 0.45, -h * 0.45); ctx.lineTo(w * 1.12, -h); ctx.lineTo(w, 0); ctx.closePath(); ctx.stroke(); ctx.fill();
    for (const [x, y] of [[-w * 1.12, -h], [0, -h * 1.22], [w * 1.12, -h]]) { ctx.beginPath(); ctx.arc(x, y, rr * 0.075, 0, TAU); ctx.stroke(); ctx.fill(); } ctx.restore();
  }

  return {
    get t() { return t; }, get count() { return live.length; }, get countAt() { return outs.length ? outs[outs.length - 1].out : -9; }, get climax() { return climax; },
    get winner() { return winner ? names[winner.c] : ''; }, get note() { return winner ? names[outs[outs.length - 1].c] : ''; },
    events, curves,
    // how good a story the run is (`scan` sorts by it): a length that fits a Short, a duel that takes a while, close calls of the winner, no long wait early on
    info() {
      if (!winner) return { score: -99, line: `no winner, ${live.length} left` };
      const at = outs.map((b) => b.out), n = at.length, duel = at[n - 1] - at[n - 2], three = at[n - 2] - at[n - 3], calls = (near.get(winner) || []).filter((q, i, l) => !i || q - l[i - 1] > 0.4), late = calls.filter((q) => q > at[n - 2]).length;
      let wait = 0; for (let i = 1; i < n - 2; i++) wait = Math.max(wait, at[i] - at[i - 1]);
      const inside = (v, lo, hi, s) => (v < lo ? -(lo - v) / s : v > hi ? -(v - hi) / s : 0);
      const score = 10 + inside(climax, P.want?.[0] ?? 31, P.want?.[1] ?? 39, 1.5) + 2 * inside(duel, 3.2, 7.5, 1) + inside(three, 1.2, 5, 1) + inside(wait, 0, 4, 1) + 1.2 * Math.min(3, late) + 0.25 * Math.min(4, calls.length) + inside(at[0], 0, 2.2, 0.7);
      const avoid = P.avoidLast || []; const last2 = [codes[winner.c], codes[outs[n - 1].c]];
      return { score: +(score - (avoid.some((c) => last2.includes(c)) ? 6 : 0)).toFixed(2), winner: codes[winner.c], line: `${codes[winner.c]} beats ${codes[outs[n - 1].c]} (3rd ${codes[outs[n - 2].c]}) | duel ${duel.toFixed(1)} s, last 3 ${three.toFixed(1)} s, longest wait ${wait.toFixed(1)} s, first out ${at[0].toFixed(1)} s, close calls ${calls.length} (${late} in the duel)` };
    },
    step() {
      const h0 = 1 / fps;
      if (climax == null) { for (let i = 0; i < SUB && climax == null; i++) substep(h0 / SUB); if (climax != null) t = Math.ceil(climax * fps - 1e-6) / fps; }
      else { t += h0; gapA = wrap(gapA + spinNow * h0); }
      while (hits.length && t - hits[0].t > 0.35) hits.shift();
      for (const b of outs) if (!b.landed && t >= b.out + DARK) { b.landed = true; put('land', { x: +(slot(b.c)[0] / W).toFixed(3), left: b.place - 1 }); }
      const bottom = Math.cos(wrap(gapA - Math.PI / 2)); curves.danger.push(climax == null ? +Math.max(0, bottom).toFixed(3) : 0); curves.speed.push(live.length);
    },
    checksum() { return live.map((b) => `${b.x.toFixed(5)},${b.y.toFixed(5)}`).join(';') + `|${outs.map((b) => b.c).join(',')}|${t.toFixed(6)}`; },
    boxes(now) {
      const out = [{ kind: 'board', text: `${N} flags`, x: cx - ((cols - 1) / 2) * px - br, y: by - br, w: (cols - 1) * px + 2 * br, h: (rows - 1) * py + 2 * br }];
      const m = noteNow(now); if (m) { const len = m.parts.reduce((a, [s]) => a + s.length, 0), w = len * (P.noteSize ?? 46) * 0.52 * K; out.push({ kind: 'note', text: m.parts.map((q) => q[0]).join(''), x: cx - w / 2, y: noteY - 26 * K, w, h: 50 * K }); }
      return out;
    },
    draw(ctx, { t: now }) {
      ctx.save(); ctx.lineCap = 'round';
      const age = climax == null ? -1 : now - climax, won = age >= 0, gh = won ? halfGap() * (1 - ease.inOut(age / 0.5)) : halfGap();
      // the floor of the ring and the number of flags left, big and faint
      const fl = ctx.createRadialGradient(cx, cy, 0, cx, cy, R); fl.addColorStop(0, rgba(pal.floorIn || '#20365c', 0.95)); fl.addColorStop(1, rgba(pal.floorOut || '#0d1830', 0.95));
      ctx.fillStyle = fl; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
      const since = outs.length ? now - outs[outs.length - 1].out : 9, pop = 1 + 0.1 * Math.exp(-since * 9), na = won ? 0.2 * (1 - clamp(age / 0.3)) : 0.17 + 0.16 * Math.exp(-since * 7);
      if (na > 0.005) { ctx.save(); ctx.translate(cx, cy); ctx.scale(pop, pop); ctx.font = `800 ${430 * K}px Rubik`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = rgba(pal.number || '#ffffff', na); ctx.fillText(String(live.length), 0, 22 * K); ctx.restore(); }
      // the board
      for (let c = 0; c < N; c++) {
        const b = byCode[c], [sx, sy] = slot(c), land = b.out >= 0 ? now - b.out - DARK : -1;
        if (land < 0) { ball(ctx, c, sx, sy, br * (won ? 1 + 0.16 * Math.sin(age * 9) ** 2 : 1)); continue; }
        const k = clamp(land / 0.4); ball(ctx, c, sx, sy, br * (1 + 0.35 * (1 - ease.out(k))), lerp(1, P.dim ?? 0.24, ease.out(k)));
        if (k < 1) { ctx.strokeStyle = rgba(pal.out || '#ff5a5a', 1 - k); ctx.lineWidth = 5 * K; ctx.beginPath(); ctx.arc(sx, sy, br * (1.1 + 0.9 * k), 0, TAU); ctx.stroke(); }
      }
      // the ring, its two ends and the hits on it
      const accent = pal.accent || '#ffd23f', col = won ? mix(pal.ring || '#7fd4ff', accent, ease.out(age / 0.4)) : hex(pal.ring || '#7fd4ff'), a0 = gapA + gh, a1 = gapA - gh + TAU;
      ctx.strokeStyle = rgba(col, 0.28); ctx.lineWidth = lw * 2.1; ctx.beginPath(); ctx.arc(cx, cy, R, a0, a1); ctx.stroke();
      ctx.strokeStyle = rgba(col); ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(cx, cy, R, a0, a1); ctx.stroke();
      ctx.lineCap = 'butt'; for (const q of hits) { const k = (now - q.t) / 0.35; if (k < 0 || k > 1 || Math.abs(wrap(q.a - gapA)) < gh + 0.07) continue; ctx.strokeStyle = rgba('#ffffff', 0.85 * (1 - k)); ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(cx, cy, R, q.a - 0.07, q.a + 0.07); ctx.stroke(); } ctx.lineCap = 'round';
      if (!won || age < 0.5) for (const s of [-1, 1]) { const a = gapA + s * gh, ex = cx + Math.cos(a) * R, ey = cy + Math.sin(a) * R; ctx.fillStyle = rgba(pal.gap || '#ff4d5e', 0.4); ctx.beginPath(); ctx.arc(ex, ey, lw * 1.25, 0, TAU); ctx.fill(); ctx.fillStyle = rgba(pal.gap || '#ff4d5e'); ctx.beginPath(); ctx.arc(ex, ey, lw * 0.72, 0, TAU); ctx.fill(); }
      // the flags still in
      if (!won) for (const b of live) ball(ctx, b.c, b.x, b.y, r);
      drawNote(ctx, now);
      // the ones that just went out: they fly on, get smaller and fade
      for (const b of outs) { const q = now - b.out, u = q / FLY; if (u < 0 || u >= 1) continue; ball(ctx, b.c, b.p0[0] + b.v0[0] * q * 0.8, b.p0[1] + b.v0[1] * q * 0.8 + 0.5 * g * q * q, b.r0 * (1 - 0.45 * u), 1 - ease.inOut((u - 0.35) / 0.65)); }
      if (won) {
        const u = clamp(age / 0.6), k = ease.back((age - 0.2) / 0.55), big = lerp(winner.r0, (P.winnerBall ?? 200) * K, clamp(k, 0, 1.2)), x = herm(winner.p0[0], winner.v0[0], cx, u, 0.6), y = herm(winner.p0[1], winner.v0[1], cy + 18 * K, u, 0.6);
        const gl = ctx.createRadialGradient(x, y, big * 0.6, x, y, big * 2.1); gl.addColorStop(0, rgba(accent, 0.5 * u)); gl.addColorStop(1, rgba(accent, 0)); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, big * 2.1, 0, TAU); ctx.fill();
        for (const f of conf) { const a = age - 0.3 - f.d; if (a < 0 || a > 3) continue; const px2 = cx + Math.cos(f.a) * f.v * 0.6 * (1 - Math.exp(-1.7 * a)) * K, py2 = cy + (Math.sin(f.a) * f.v * 0.62 * (1 - Math.exp(-1.7 * a)) + 210 * a * a) * K; ctx.save(); ctx.globalAlpha = clamp((3 - a) / 0.6); ctx.translate(px2, py2); ctx.rotate(f.w * a); ctx.fillStyle = rgba(confCols[f.c]); ctx.fillRect(-f.s * K / 2, -f.s * K * 0.3, f.s * K, f.s * K * 0.6 * (0.4 + 0.6 * Math.abs(Math.cos(f.w * a * 1.3)))); ctx.restore(); }
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(age * 4.6) * 0.05 * u); drawFlagBall(ctx, codes[winner.c], 0, 0, big); if (age > 0.45) { const ck = ease.back((age - 0.45) / 0.35); ctx.translate(0, -(1 - clamp(ck)) * 120 * K); ctx.globalAlpha = clamp((age - 0.45) / 0.12); crown(ctx, big); } ctx.restore();
      }
      ctx.restore();
    },
  };
}
