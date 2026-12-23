// land-grab: a hexagon board of small tiles split between six colours, one ball each, and a clock. A ball rolls freely over
// its own tiles and bounces off everybody else's, and the tiles it hits join its colour. More land = a bigger ball
// (`ball` px at a fair share, `growth` = the power), and a bigger ball bites off more tiles. Every `round` seconds the
// colour with the fewest tiles is out: its ball pops and its land goes blank, and blank tiles belong to whoever rolls over
// them first. The last one standing wins the whole board (climax): it rolls to the middle and gets a crown, then the tiles
// go back to their first owners, so the Short can start again.
// Nobody is favoured: all balls share one speed that climbs with time, every bounce is a mirror bounce with a small seeded
// wobble, and it leans a little toward a tile somebody else owns (`aim`), so nobody loops for ever. The clock is fixed, so
// every seed has the same climax time; the seed decides who wins. Pick one with close calls (`info()` lists the margins).
// Fixed substeps and seeded randomness: the same seed gives the same winner.
import { RNG } from '../core/rng.js';
import { rgba, shade, mix, clamp, lerp, ease, hex, canvas } from '../core/gfx.js';

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {};
  const rng = RNG(preset.seed ?? 1), fx = rng.fork(9);
  const K = Math.min(W, H) / 1080, TAU = Math.PI * 2, R3 = Math.sqrt(3);
  const names = P.names || ['RED', 'YELLOW', 'ORANGE', 'BLUE', 'GREEN', 'PURPLE'], N = names.length;
  const cols = (pal.sides || ['#ff3850', '#ffd92e', '#ff8a1f', '#2f8bff', '#28d565', '#b95cff']).map(hex);
  const n = P.rings ?? 11, s = ((P.board ?? 960) * K) / (R3 * (2 * n + 1)); // s = tile radius (centre to corner)
  const cx = W * (P.centerX ?? 0.5), cy = H * (P.centerY ?? 0.47);
  const rb = (P.ball ?? 27) * K, rmin = (P.minBall ?? 11) * K, rmax = (P.maxBall ?? 92) * K, GROW = P.growth ?? 0.75, BITE = P.bite ?? 0.4;
  const rt = s * (P.tileHit ?? 0.88), wall = 1.5 * s * n + s; // wall = middle to each side of the frame
  const sub = P.substeps ?? 10, h = 1 / fps / sub;
  const V0 = (P.speed ?? 620) * K, VA = (P.accel ?? 26) * K, VMAX = (P.maxSpeed ?? 1700) * K;
  const WOB = ((P.wobble ?? 7) * Math.PI) / 180, REST = P.recharge ?? 0.12, HOLD = P.hold ?? 2.7, UNDO = P.unwind ?? 0.9, ROUND = P.round ?? 5, SAY = 0.9;
  const NX = [], NY = []; for (let k = 0; k < 6; k++) { NX.push(Math.cos(((30 + 60 * k) * Math.PI) / 180)); NY.push(Math.sin(((30 + 60 * k) * Math.PI) / 180)); }

  // tiles: axial q, r with the corner up; the big hexagon has a corner left and right
  const T = [], side = 2 * n + 1, grid = new Int32Array(side * side).fill(-1), DIR = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
  const sector = (q, r) => { if (!q && !r) return -1; for (let k = 0; k < 6; k++) { if (q > 0 && r >= 0) return k; const q2 = q + r; r = -q; q = q2; } return -1; };
  for (let r = -n; r <= n; r++) for (let q = -n; q <= n; q++) {
    if (Math.abs(q + r) > n) continue;
    const k = sector(q, r), i = k < 0 ? -1 : (k + 2) % 6; // 0 = the top slice, then clockwise
    const o = i < 0 ? -1 : Math.floor((i * N) / 6);
    grid[(r + n) * side + (q + n)] = T.length;
    T.push({ q, r, x: cx + s * R3 * (q + r / 2), y: cy + s * 1.5 * r, o, o0: o, p: o, t: -9, ring: Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)), v: fx.int(0, 2) });
  }
  const total = T.length, cnt = new Int32Array(N), outAt = new Float64Array(N).fill(NaN), low = new Int32Array(N);
  for (const c of T) if (c.o >= 0) cnt[c.o]++;
  const start = [...cnt], shown = [...cnt]; for (let c = 0; c < N; c++) low[c] = cnt[c];
  const tileAt = (x, y) => { // the tile under a point, or -1
    const r = ((y - cy) * 2) / 3 / s, q = (x - cx) / (R3 * s) - r / 2, z = -q - r; let rq = Math.round(q), rr = Math.round(r); const rz = Math.round(z);
    const dq = Math.abs(rq - q), dr = Math.abs(rr - r), dz = Math.abs(rz - z); if (dq > dr && dq > dz) rq = -rr - rz; else if (dr > dz) rr = -rq - rz;
    return [rq, rr];
  };
  const get = (q, r) => (q < -n || q > n || r < -n || r > n ? -1 : grid[(r + n) * side + (q + n)]);

  // one ball per colour in the middle of its slice
  const balls = [], pops = [], cuts = [], duel = []; // duel: the two scores in every frame of the last round
  let t = 0, climax = null, winner = -1, origin = null, alive = N, countAt = -9, undone = 0, rounds = 0, ticks = 0;
  const events = [], curves = { heat: [], lead: [], alive: [] };
  const put = (type, extra) => events.push({ t: +t.toFixed(4), type, ...extra });
  for (let c = 0; c < N; c++) {
    let x = 0, y = 0; for (const a of T) if (a.o === c) { x += a.x; y += a.y; } x /= cnt[c]; y /= cnt[c];
    const a = rng() * TAU; balls.push({ c, x, y, r: rb, ux: Math.cos(a), uy: Math.sin(a), a0: a, last: -9, hit: -9, trail: [] });
  }
  const starts = balls.map((b) => ({ c: b.c, x: b.x, y: b.y, a: b.a0 })); // where everybody goes back to at the end
  const speed = () => Math.min(VMAX, V0 + VA * t), sizeOf = (c) => clamp(rb * Math.pow((cnt[c] * N) / total, GROW), rmin, rmax);
  const NOTE = (P.notes || [523.25, 587.33, 659.25, 783.99, 880, 1046.5]);

  function target(c) { for (let i = 0; i < 8; i++) { const a = T[Math.floor(rng() * total)]; if (a.o !== c) return a; } return null; } // a tile somebody else owns
  function turn(b, nx, ny) { // after the mirror bounce off a surface with normal (nx, ny)
    let a = Math.atan2(b.uy, b.ux) + rng.normal() * WOB;
    const lean = clamp((P.aim ?? 0.1) + (P.aimGrow ?? 0.012) * t, 0, P.aimMax ?? 0.6) * rng.range(0.4, 1.3);
    const g = target(b.c);
    if (g && lean > 0) { let d = Math.atan2(g.y - b.y, g.x - b.x) - a; d -= TAU * Math.round(d / TAU); const a2 = a + d * Math.min(1, lean); if (Math.cos(a2) * nx + Math.sin(a2) * ny > 0.15) a = a2; }
    let ux = Math.cos(a), uy = Math.sin(a); const out = ux * nx + uy * ny;
    if (out < 0.12) { ux += nx * (0.2 - out); uy += ny * (0.2 - out); const l = Math.hypot(ux, uy); ux /= l; uy /= l; }
    b.ux = ux; b.uy = uy;
  }
  function take(a, b) { const old = a.o; a.p = old; a.o = b.c; a.t = t; cnt[b.c]++; if (old >= 0) { cnt[old]--; if (cnt[old] < low[old]) low[old] = cnt[old]; } }

  function whistle() { // the end of a round: the smallest colour is out (a tie goes against the ball that bit last longest ago)
    const left = [...balls].sort((p, q) => cnt[p.c] - cnt[q.c] || p.last - q.last), m = left[0], c = m.c;
    const by = left.length > 1 ? cnt[left[1].c] - cnt[c] : 0; cuts.push({ t, c, order: left.map((b) => [b.c, cnt[b.c]]), by: left.length > 2 && by >= 1 && by <= (P.close ?? 3) ? by : 0, said: false });
    balls.splice(balls.indexOf(m), 1); pops.push({ x: m.x, y: m.y, c, t0: t, r: m.r }); alive--; outAt[c] = t; countAt = t; rounds++;
    put('out', { c, who: names[c], n: alive, x: +(m.x / W).toFixed(3) });
    for (const a of T) if (a.o === c) { a.p = c; a.o = -1; a.t = t + Math.hypot(a.x - m.x, a.y - m.y) / (2400 * K); } cnt[c] = 0;
    if (alive > 1) return;
    const b = balls[0]; winner = b.c; climax = t; origin = b; put('climax', { who: names[b.c], x: 0.5 });
    for (const a of T) if (a.o !== b.c) { a.p = a.o < 0 ? c : a.o; a.o = b.c; a.t = t + 0.12 + Math.hypot(a.x - b.x, a.y - b.y) / ((P.floodSpeed ?? 1150) * K); } cnt[b.c] = total;
  }

  function substep() {
    t += h;
    if (climax != null) return;
    const left = ROUND * (rounds + 1) - t, sec = Math.ceil(left - 1e-6); // the clock ticks on every full second, higher near the end
    if (sec !== ticks) { ticks = sec; if (sec < ROUND && sec > 0) put('tick', { sec, f: sec <= 1 ? 1568 : sec === 2 ? 1318.5 : sec === 3 ? 1174.7 : 1046.5, v: sec <= 3 ? 1 : 0.45 }); }
    if (left <= 1e-6) return whistle();
    const k0 = cuts[cuts.length - 1]; if (k0 && k0.by && !k0.said && t >= k0.t + SAY) { k0.said = true; put('safe', { c: k0.order[1][0], by: k0.by, x: 0.5 }); }
    const v = speed() * h;
    for (const b of balls) {
      b.r += (sizeOf(b.c) - b.r) * (1 - Math.exp(-h * 7)); b.x += b.ux * v; b.y += b.uy * v;
      for (let k = 0; k < 6; k++) { // the frame
        const d = (b.x - cx) * NX[k] + (b.y - cy) * NY[k] - (wall - b.r); if (d <= 0) continue;
        b.x -= d * NX[k]; b.y -= d * NY[k]; const vn = b.ux * NX[k] + b.uy * NY[k];
        if (vn > 0) { b.ux -= 2 * vn * NX[k]; b.uy -= 2 * vn * NY[k]; turn(b, -NX[k], -NY[k]); b.hit = t; put('wall', { x: +(b.x / W).toFixed(3) }); }
      }
      let best = null, bp = 0, bd = 0, free = 0; const near = [], reach = b.r + rt, bite = b.r * BITE; // tiles that aren't ours and touch the ball; the deepest one is the wall we bounce off
      for (const a of T) {
        if (a.o === b.c) continue; const dx = b.x - a.x, dy = b.y - a.y; if (dx > reach + bite || dx < -reach - bite || dy > reach + bite || dy < -reach - bite) continue;
        const d = Math.hypot(dx, dy), pen = reach - d;
        if (a.o < 0) { if (pen > rt * 0.6) { take(a, b); free++; } continue; } // blank land: no bounce, it is yours as you roll over it
        if (pen > -bite) near.push([d, a]); if (pen > bp) { bp = pen; best = a; bd = d; }
      }
      if (free) put('paint', { c: b.c, got: free, n: cnt[b.c], x: +(b.x / W).toFixed(3), f: NOTE[b.c % NOTE.length] });
      if (!best) continue;
      const nx = bd > 1e-6 ? (b.x - best.x) / bd : -b.ux, ny = bd > 1e-6 ? (b.y - best.y) / bd : -b.uy, vn = b.ux * nx + b.uy * ny;
      const out = Math.min(bp, 6 * K); b.x += nx * out; b.y += ny * out;
      if (vn < 0) { b.ux -= 2 * vn * nx; b.uy -= 2 * vn * ny; turn(b, nx, ny); b.hit = t; }
      if (t - b.last < REST) continue; // a ball needs a moment between bites
      b.last = t; near.sort((p, q) => p[0] - q[0]); for (const [, a] of near) take(a, b);
      put('take', { c: b.c, got: near.length, n: cnt[b.c], x: +(best.x / W).toFixed(3), f: NOTE[b.c % NOTE.length] });
    }
  }

  // ---------- drawing ----------
  const hexPath = (g, x, y, a) => { g.beginPath(); for (let k = 0; k < 6; k++) { const w = ((60 * k - 90) * Math.PI) / 180; if (k) g.lineTo(x + a * Math.cos(w), y + a * Math.sin(w)); else g.moveTo(x + a * Math.cos(w), y + a * Math.sin(w)); } g.closePath(); };
  // the frame of the board, starting at the top and going clockwise, because it is also the clock
  const frameHex = (g, d) => { const a = d / Math.cos(Math.PI / 6); g.beginPath(); g.moveTo(cx, cy - d); for (const k of [5, 0, 1, 2, 3, 4]) g.lineTo(cx + a * Math.cos((60 * k * Math.PI) / 180), cy + a * Math.sin((60 * k * Math.PI) / 180)); g.closePath(); };
  const RIM = wall + 18 * K, LAP = (6 * RIM) / Math.cos(Math.PI / 6);
  let SP = null; const SS = 2; // tile sprites at twice the size: [colour][shade]
  function sprites() {
    const mk = (col, k) => {
      const a = s * SS, c = canvas(a * 2 + 4, a * 2 + 4), g = c.getContext('2d'), m = c.width / 2, base = shade(col, k);
      let gr = g.createLinearGradient(0, m - a, 0, m + a); gr.addColorStop(0, rgba(shade(base, -0.12))); gr.addColorStop(1, rgba(shade(base, -0.46)));
      hexPath(g, m, m, a * 0.95); g.fillStyle = gr; g.fill();
      gr = g.createLinearGradient(0, m - a * 0.75, 0, m + a * 0.75); gr.addColorStop(0, rgba(shade(base, 0.2))); gr.addColorStop(0.55, rgba(base)); gr.addColorStop(1, rgba(shade(base, -0.14)));
      hexPath(g, m, m - a * 0.05, a * 0.76); g.fillStyle = gr; g.fill();
      return c;
    };
    const V = [-0.13, -0.04, 0.03]; SP = cols.map((c) => V.map((k) => mk(c, k))); SP.none = V.map((k) => mk(hex(pal.none || '#dfe6f5'), k)); SP.dead = mk(hex('#39404f'), -0.1);
  }
  const spr = (o, v) => (o < 0 ? SP.none[v] : SP[o][v]);
  const stamp = (g, c, x, y, k = 1) => { const w = (c.width / SS) * k; g.drawImage(c, x - w / 2, y - w / 2, w, w); };
  function crown(g, r) { g.fillStyle = '#ffd23f'; g.strokeStyle = 'rgba(60,30,0,0.85)'; g.lineWidth = r * 0.07; g.lineJoin = 'round'; g.beginPath(); g.moveTo(-r * 0.62, -r * 0.72); g.lineTo(-r * 0.74, -r * 1.42); g.lineTo(-r * 0.34, -r * 1.08); g.lineTo(0, -r * 1.6); g.lineTo(r * 0.34, -r * 1.08); g.lineTo(r * 0.74, -r * 1.42); g.lineTo(r * 0.62, -r * 0.72); g.closePath(); g.fill(); g.stroke(); }
  function face(g, x, y, r, col, ux, uy, smile = 0) { // a ball with eyes that look where it is going
    g.save(); g.translate(x, y);
    const gr = g.createRadialGradient(-r * 0.35, -r * 0.42, r * 0.1, 0, 0, r); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, rgba(shade(col, 0.72))); gr.addColorStop(1, rgba(shade(col, 0.3)));
    g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = gr; g.fill(); g.lineWidth = Math.max(3 * K, r * 0.12); g.strokeStyle = 'rgba(8,10,20,0.92)'; g.stroke();
    for (const sgn of [-1, 1]) { g.fillStyle = '#0a0c16'; g.beginPath(); g.ellipse(ux * r * 0.24 + sgn * r * 0.3, uy * r * 0.24 - r * 0.06, r * 0.16, r * 0.24, 0, 0, TAU); g.fill(); }
    if (smile) { g.globalAlpha *= smile; g.strokeStyle = '#0a0c16'; g.lineCap = 'round'; g.lineWidth = r * 0.1; g.beginPath(); g.arc(0, r * 0.12, r * 0.42, 0.16 * Math.PI, 0.84 * Math.PI); g.stroke(); }
    g.restore();
  }
  const conf = []; { const cf = rng.fork(31); for (let i = 0; i < 110; i++) conf.push({ a: cf.range(-Math.PI, 0), v: cf.range(500, 1500), w: cf.range(8, 18), k: cf.int(0, 3), sp: cf.range(-9, 9), ph: cf() * TAU, dx: cf.range(-420, 420) }); }
  const DRAW = P.ballDraw ?? 1.18; // balls are drawn a little bigger than they roll, so their faces read on a phone
  // the colour that goes out if the clock stops now (not in the first moments of a round)
  const danger = () => { if (climax != null || t - ROUND * rounds < (P.dangerFrom ?? 1)) return -1; let m = null; for (const b of balls) if (!m || cnt[b.c] < cnt[m.c] || (cnt[b.c] === cnt[m.c] && b.last < m.last)) m = b; return m.c; };
  const pitch = (P.scorePitch ?? 134) * K, scoreY = H * (P.scoreY ?? 0.735), chip = 37 * K, noteY = H * (P.noteY ?? 0.221);
  // the note above the board: who is out, and when it was close (1 to `close` tiles) who only just stayed in
  const noteNow = (now) => {
    const k = cuts[cuts.length - 1]; if (!k || climax != null || now < k.t) return null; const a = now - k.t, len = k.by ? SAY : 1.35, c2 = k.order[1][0];
    if (a < len) return { text: `${names[k.c]} IS OUT`, age: a, len, c: k.c };
    return k.by && a < SAY + 1.5 ? { text: `${names[c2]} SAFE BY ${k.by} TILE${k.by === 1 ? '' : 'S'}`, age: a - SAY, len: 1.5, c: c2 } : null;
  };

  function scores(ctx, now, age) { // under the board: how many tiles every colour owns; the smallest one blinks, the biggest wears a crown
    if (P.scores === false) return;
    const bad = danger(); let lead = 0; for (let c = 1; c < N; c++) if (cnt[c] > cnt[lead]) lead = c;
    ctx.save(); ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    for (let c = 0; c < N; c++) {
      const x = cx + (c - (N - 1) / 2) * pitch, dead = !cnt[c], first = c === lead && cnt[c] > start[c] + 2;
      stamp(ctx, dead ? SP.dead : SP[c][2], x, scoreY, (chip / s) * (first ? 1.12 : 1) * (dead ? 0.86 : 1));
      if (c === bad) { const p = 0.5 + 0.5 * Math.cos((now - Math.floor(now)) * TAU * 2); ctx.strokeStyle = `rgba(255,255,255,${(0.35 + 0.65 * p).toFixed(3)})`; ctx.lineWidth = 6 * K; hexPath(ctx, x, scoreY, chip * (1.24 + 0.08 * p)); ctx.stroke(); }
      if (first) { ctx.save(); ctx.translate(x, scoreY + chip * 0.12); crown(ctx, chip * 0.78); ctx.restore(); }
      const txt = dead ? 'OUT' : String(Math.max(1, Math.round(shown[c]))), y = scoreY + chip + 54 * K;
      ctx.font = `800 ${(dead ? 36 : 52) * K}px Rubik`; ctx.textBaseline = 'alphabetic'; ctx.lineWidth = 8 * K; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.strokeText(txt, x, y);
      ctx.fillStyle = dead ? '#7d8698' : rgba(shade(cols[c], 0.42)); ctx.fillText(txt, x, y);
    }
    const m = noteNow(now);
    if (m) { const a = clamp(m.age / 0.08) * clamp((m.len - m.age) / 0.14), z = ease.back(m.age / 0.2); ctx.globalAlpha = a; ctx.translate(cx, noteY); ctx.scale(z, z); ctx.font = `400 ${66 * K}px Lilita`; ctx.textBaseline = 'middle'; ctx.lineWidth = 15 * K; ctx.strokeStyle = 'rgba(0,0,0,0.92)'; ctx.strokeText(m.text, 0, 0); ctx.fillStyle = rgba(shade(cols[m.c], 0.28)); ctx.fillText(m.text, 0, 0); }
    ctx.restore();
  }

  return {
    get t() { return t; }, get count() { return alive; }, get countAt() { return countAt; }, get climax() { return climax; },
    get winner() { return winner >= 0 ? names[winner] : ''; },
    get note() { const k = cuts[cuts.length - 1]; return climax != null ? `${k.order[1][1]} TO ${k.order[0][1]}` : ''; }, // the last score, for the banner
    events, curves,
    // how good a story the run is (`scan` sorts by it): close whistles, no ties, a winner who nearly went out, a late comeback
    info() {
      if (winner < 0) return { score: -99, line: 'no winner' };
      const by = cuts.map((k) => k.order[1][1] - k.order[0][1]), near = cuts.slice(0, -1).filter((k, i) => k.order[1][0] === winner && by[i] >= 1 && by[i] <= 3).length;
      const loser = cuts[cuts.length - 1].c, gap = duel.map((d) => d[winner] - d[loser]), worst = Math.min(0, ...gap); let turn = 0; gap.forEach((g, i) => { if (g <= 0) turn = i + 1; }); const late = (gap.length - turn) / fps; // seconds the winner led at the end
      const score = by.reduce((z, m, i) => z + (m < 1 ? -4 : i < by.length - 1 ? 2 * Math.exp(-(m - 1) / 3) : 6 * Math.exp(-(m - 1) / 4)), 0) + 2.5 * Math.min(2, near) + 0.12 * Math.min(60, -worst) + (worst < -5 && late < 1.2 ? 3 : 0);
      return { score: +score.toFixed(2), winner: names[winner], order: cuts.map((k) => names[k.c]), by, near, worst, late: +late.toFixed(2), line: `${names[winner]} beats ${names[loser]} ${cuts[cuts.length - 1].order[1][1]} to ${cuts[cuts.length - 1].order[0][1]}, out: ${cuts.map((k, i) => `${names[k.c]} by ${by[i]}`).join(', ')} | winner nearly out ${near}x, ${-worst} tiles behind in the last round, ahead for good only in the last ${late.toFixed(2)} s` };
    },
    shares: () => [...cnt].map((v) => v / total),
    sizes: () => balls.map((b) => +b.r.toFixed(1)),
    step() {
      for (let i = 0; i < sub; i++) { substep(); if (climax == null && i % 2 === 1) for (const b of balls) { b.trail.push([b.x, b.y]); if (b.trail.length > 12) b.trail.shift(); } }
      if (climax != null) { // the tiles go back to their first owners, ring by ring from the middle
        const u = (t - climax - HOLD) / UNDO; while (u > 0 && undone <= n && u * n >= undone) { for (const a of T) if (a.ring === undone && a.o !== a.o0) { cnt[a.o]--; if (a.o0 >= 0) cnt[a.o0]++; a.p = a.o; a.o = a.o0; a.t = t; } put('ring', { n: undone }); undone++; }
      }
      if (climax == null && alive === 2) duel.push([...cnt]);
      let m = 0; for (let c = 0; c < N; c++) { if (cnt[c] > m) m = cnt[c]; const d = cnt[c] - shown[c]; shown[c] = climax == null || undone || Math.abs(d) < 0.5 || !cnt[c] ? cnt[c] : shown[c] + d * 0.12; } // exact numbers, only the winner's count rolls up
      curves.heat.push(climax == null ? speed() / V0 : 1); curves.lead.push(m / total); curves.alive.push(alive);
      for (let i = pops.length - 1; i >= 0; i--) if (t - pops[i].t0 > 1) pops.splice(i, 1);
    },
    checksum() { return balls.map((b) => `${b.c}:${b.x.toFixed(3)},${b.y.toFixed(3)},${b.r.toFixed(3)}`).join('|') + `|${[...cnt].join(',')}|${t.toFixed(5)}`; },
    boxes(now) { // for the check: the numbers under the board and the note above it
      const out = P.scores === false ? [] : [{ kind: 'scores', text: [...cnt].join(' '), x: cx - ((N - 1) / 2) * pitch - 50 * K, y: scoreY - chip * 1.45, w: (N - 1) * pitch + 100 * K, h: chip * 2.45 + 66 * K }];
      const m = noteNow(now); if (m) { const w = m.text.length * 34 * K; out.push({ kind: 'note', text: m.text, x: cx - w / 2, y: noteY - 40 * K, w, h: 80 * K }); }
      return out;
    },
    draw(ctx, { t: now }) {
      if (!SP) sprites();
      const age = climax == null || now < climax ? -1 : now - climax, back = age < 0 ? 0 : clamp((age - HOLD) / UNDO); // back: 0 -> 1 while the board resets
      const left = ROUND * (rounds + 1) - now, sec = Math.ceil(left - 1e-6), beat = climax == null && sec <= 3 ? Math.exp(-(sec - left) * 6) : 0; // beat: a kick on 3, 2, 1
      ctx.save(); { const q = now - countAt, a = q >= 0 && q < 0.6 ? 11 * K * Math.exp(-q * 9) : 0; if (a > 0.2) ctx.translate(a * Math.sin(q * 71), a * Math.cos(q * 59)); }
      // the floor, then the rim: it runs down like a clock, and the winner lights it up
      ctx.save(); ctx.lineJoin = 'round'; ctx.lineWidth = 14 * K;
      frameHex(ctx, RIM); ctx.strokeStyle = 'rgba(146,162,204,0.24)'; ctx.stroke();
      const win = age >= 0 ? 1 - ease.inOut(back) : 0, part = age >= 0 ? (back > 0 ? 1 : clamp(0.02 + age / 0.35)) : clamp(left / ROUND), light = age >= 0 ? mix('#ffffff', cols[winner], 0.9 * win) : hex('#ffffff');
      if (part > 0.001) { ctx.setLineDash([LAP * part, LAP * 2]); ctx.lineDashOffset = age >= 0 ? 0 : -LAP * (1 - part); ctx.shadowColor = rgba(light, 0.95); ctx.shadowBlur = (26 + 34 * beat + 24 * win) * K; ctx.lineWidth = (14 + 9 * beat) * K; frameHex(ctx, RIM); ctx.strokeStyle = rgba(light); ctx.stroke(); ctx.setLineDash([]); ctx.shadowBlur = 0; }
      frameHex(ctx, wall + 10 * K); ctx.fillStyle = rgba(pal.floor || '#05070f'); ctx.fill(); ctx.restore();
      // tiles: a tile that just changed hands pops in with a flash
      for (const a of T) {
        const k = (now - a.t) / 0.24;
        if (k < 0 && a.t > 0) stamp(ctx, spr(a.p, a.v), a.x, a.y); // still waiting for the wave
        else if (k >= 0 && k < 1) { stamp(ctx, spr(a.p, a.v), a.x, a.y); stamp(ctx, spr(a.o, a.v), a.x, a.y, 0.35 + 0.65 * ease.back(k)); ctx.globalAlpha = 0.85 * (1 - k); ctx.fillStyle = '#ffffff'; hexPath(ctx, a.x, a.y, s * 0.9); ctx.fill(); ctx.globalAlpha = 1; }
        else stamp(ctx, spr(a.o, a.v), a.x, a.y);
      }
      if (climax == null && sec >= 1 && sec <= 3) { // 3, 2, 1 on the floor, under the balls
        const k = sec - left, a = 0.62 * clamp(k / 0.06) * (1 - clamp((k - 0.2) / 0.65)), z = 1.3 - 0.3 * ease.out(k / 0.2);
        if (a > 0.01) { ctx.save(); ctx.globalAlpha = a; ctx.translate(cx, cy); ctx.scale(z, z); ctx.font = `400 ${(P.clockSize ?? 390) * K}px Lilita`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = 26 * K; ctx.strokeStyle = 'rgba(6,8,18,0.75)'; ctx.strokeText(String(sec), 0, 14 * K); ctx.fillStyle = '#ffffff'; ctx.fillText(String(sec), 0, 14 * K); ctx.restore(); }
      }
      // two rings where a colour went out
      for (const p of pops) { const k = clamp((now - p.t0) / 0.9); if (k >= 1) continue; for (const m of [1, 0.6]) { ctx.strokeStyle = rgba(m === 1 ? '#ffffff' : shade(cols[p.c], 0.35), 0.95 * (1 - k)); ctx.lineWidth = 18 * K * (1 - k) + 1; ctx.beginPath(); ctx.arc(p.x, p.y, (24 + 340 * m * ease.out(k)) * K, 0, TAU); ctx.stroke(); } }
      if (age < 0) {
        ctx.save(); ctx.lineCap = 'round';
        for (const b of balls) for (let i = 1; i < b.trail.length; i++) { const f = i / b.trail.length; ctx.strokeStyle = rgba(shade(cols[b.c], 0.8), 0.62 * f * f); ctx.lineWidth = b.r * 1.7 * f; ctx.beginPath(); ctx.moveTo(b.trail[i - 1][0], b.trail[i - 1][1]); ctx.lineTo(b.trail[i][0], b.trail[i][1]); ctx.stroke(); }
        const bad = danger();
        for (const b of [...balls].sort((p, q) => p.r - q.r)) {
          const r = b.r * DRAW * (1 + 0.14 * Math.exp(-Math.max(0, now - b.hit) * 16));
          if (b.c === bad) { const p = 0.5 + 0.5 * Math.cos((now - Math.floor(now)) * TAU * 2); ctx.strokeStyle = `rgba(255,255,255,${(0.45 + 0.55 * p).toFixed(3)})`; ctx.lineWidth = 7 * K; ctx.beginPath(); ctx.arc(b.x, b.y, r + (15 + 9 * p) * K, 0, TAU); ctx.stroke(); }
          face(ctx, b.x, b.y, r, cols[b.c], b.ux, b.uy);
        }
        ctx.restore();
      } else {
        // the winner rolls to the middle, grows and gets the crown; at the end it hands the board back
        const b0 = balls[0], u = ease.inOut(age / 0.6), big = lerp(b0.r * DRAW, (P.winnerBall ?? 150) * K, ease.back((age - 0.25) / 0.6)) * (1 - ease.inOut(back * 1.4));
        for (const f of conf) { const a = age - 0.45; if (a < 0 || a > 3.2) continue; const x = cx + (Math.cos(f.a) * f.v * 0.62 * (1 - Math.exp(-1.6 * a)) + f.dx * 0.2) * K, y = cy + (Math.sin(f.a) * f.v * 0.75 * (1 - Math.exp(-1.6 * a)) + 330 * a * a) * K; if (y > H * 0.72) continue; ctx.save(); ctx.globalAlpha = clamp((3.2 - a) / 0.6); ctx.translate(x, y); ctx.rotate(f.ph + f.sp * a); ctx.scale(1, Math.cos(f.ph + a * 7)); ctx.fillStyle = f.k === 0 ? '#ffffff' : f.k === 1 ? '#ffd23f' : rgba(shade(cols[winner], f.k === 2 ? 0.45 : 0.1)); ctx.fillRect((-f.w / 2) * K, (-f.w / 3) * K, f.w * K, f.w * 0.66 * K); ctx.restore(); }
        if (back < 0.7) { ctx.save(); ctx.translate(lerp(b0.x, cx, u), lerp(b0.y, cy, u)); ctx.rotate(Math.sin(age * 5.2) * 0.07 * u); ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 40 * K; face(ctx, 0, 0, big, cols[winner], 0, 0, u); ctx.shadowBlur = 0; if (age > 0.55) { ctx.translate(0, (-1 + clamp(ease.back((age - 0.55) / 0.35), 0, 1)) * 260 * K); crown(ctx, big * 0.98); } ctx.restore(); }
        if (back > 0.25) for (const b of starts) { const m = ease.out((back - 0.25) / 0.75); face(ctx, lerp(cx, b.x, m), lerp(cy, b.y, m), rb * DRAW * clamp(0.4 + m), cols[b.c], Math.cos(b.a), Math.sin(b.a)); }
      }
      ctx.restore();
      scores(ctx, now, age);
    },
  };
}
