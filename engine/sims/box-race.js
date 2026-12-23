// box-race: the same ball in four boxes, one rule per box, and the first full box wins. All four start exactly alike (same
// spot, same angle, same speed, so the first bounce is one sound). After that every bounce does something else:
//   grow    the ball gets a little bigger; when it touches all four walls it squeezes into the corners
//   add     one more ball joins (only the wall hits of the white ball count)
//   shrink  the wall it hit moves in, one plank at a time
//   paint   the ball leaves a stripe of paint behind, and a blot on the wall it hits
// The number over a box is the part of it that is covered, measured from what is drawn: ball areas, planks, painted cells.
// Why it makes a good race: paint covers an empty box fast and then has to find the last gaps, so it hangs at 99%; the walls
// slow down in the same way; one ball per bounce is steady; and the growing ball is last for nearly the whole run and then
// takes off, because a bigger ball has less room, so it hits the walls more often, so it grows more often.
// Single balls are solved exactly from wall to wall (no time step), the crowd of the `add` box runs on fixed substeps.
// The seed picks the start spot and the angle. `scan` puts the best races first (info()).
import { RNG } from '../core/rng.js';
import { rgba, shade, mix, clamp, lerp, ease, hex, canvas, ballSprite, roundRect } from '../core/gfx.js';

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {};
  const rng = RNG(preset.seed ?? 1), fx = rng.fork(9), cf = rng.fork(31);
  const K = Math.min(W, H) / 1080, TAU = Math.PI * 2, PI = Math.PI;
  const rules = P.rules || ['grow', 'add', 'shrink', 'paint'], N = rules.length;
  const names = P.names || ['GROWS', '+1 BALL', 'SHRINKS', 'PAINTS'], letters = P.letters || ['A', 'B', 'C', 'D'];
  const cols = (pal.boxes || ['#ff4d6d', '#38a3ff', '#ffb627', '#2ee08a']).map(hex);
  // layout: two by two, a header line over every box
  const side = Math.round((P.box ?? 452) * K), gap = Math.round((P.gap ?? 36) * K), headH = Math.round((P.head ?? 80) * K), rowGap = Math.round((P.rowGap ?? 28) * K);
  const left = Math.round((W - 2 * side - gap) / 2), top = Math.round(H * (P.top ?? 0.192));
  const BX = (i) => left + (i % 2) * (side + gap), BY = (i) => top + headH + (i >> 1) * (side + headH + rowGap);
  // one box = 1 x 1; speeds in boxes a second
  const R0 = P.ball ?? 0.06, V = P.speed ?? 1.6, GROW = P.grow ?? 0.0036, STEP = P.step ?? 0.0165, HALF = (P.brush ?? 0.046) / 2, BLOT = P.blot ?? 0.075;
  const PACKED = P.packed ?? 0.84, PAINTED = P.painted ?? 0.997, SQ = P.squeeze ?? 0.3, POP = P.popTime ?? 0.24, sub = P.substeps ?? 12;
  const HOLD = P.hold ?? 2.9, UNDO = P.unwind ?? 0.8;
  const aMin = P.angleMin ?? 27, aMax = P.angleMax ?? 40;
  const a0 = (() => { const a = ((rng() < 0.5 ? rng.range(aMin, aMax) : rng.range(90 - aMax, 90 - aMin)) * PI) / 180, q = rng.int(0, 3); return q === 0 ? a : q === 1 ? PI - a : q === 2 ? PI + a : TAU - a; })();
  const sx = rng.range(0.38, 0.62), sy = rng.range(0.38, 0.62);

  const events = [], curves = { heat: [], grow: [], lead: [] };
  let t = 0, f = 0, climax = null, winner = -1, leadI = -1, leadAt = -9, leads = 0;
  const put = (type, at, extra) => events.push({ t: +at.toFixed(4), type, ...extra });
  const px = (i, x) => +((BX(i) + x * side) / W).toFixed(3); // 0-1 across the frame, for the stereo place of a sound

  const mk = (i) => ({ i, rule: rules[i], x: sx, y: sy, ux: Math.cos(a0), uy: Math.sin(a0), r: R0, x0: 0, x1: 1, y0: 0, y1: 1, hits: 0, hit: -9, axis: 0, dir: 0, lx: Math.cos(a0), ly: Math.sin(a0), fill: PI * R0 * R0, fullAt: null, stop: false });
  const B = rules.map((_, i) => mk(i));

  // ---------- one ball in a box: straight lines from wall to wall ----------
  function fly(b, dt, onHit, onMove) {
    let rest = dt;
    for (let g = 0; g < 4000 && rest > 1e-12 && !b.stop; g++) {
      const vx = b.ux * V, vy = b.uy * V;
      const tx = vx > 1e-9 ? (b.x1 - b.r - b.x) / vx : vx < -1e-9 ? (b.x0 + b.r - b.x) / vx : Infinity;
      const ty = vy > 1e-9 ? (b.y1 - b.r - b.y) / vy : vy < -1e-9 ? (b.y0 + b.r - b.y) / vy : Infinity;
      const d = Math.max(0, Math.min(tx, ty)), go = Math.min(d, rest), ox = b.x, oy = b.y;
      b.x += vx * go; b.y += vy * go; rest -= go;
      if (onMove) onMove(ox, oy, b.x, b.y);
      if (d > go || rest <= 1e-12) return;
      const axis = tx <= ty ? 0 : 1, dir = Math.sign(axis ? vy : vx);
      if (axis) b.uy = -b.uy; else b.ux = -b.ux;
      b.hits++; b.hit = t - rest; b.axis = axis; b.dir = dir; onHit(b, axis, dir, t - rest);
    }
  }

  const NOTE = P.notes || [493.88, 587.33, 659.25, 739.99, 880, 987.77]; // B minor pentatonic with the A: sits on the tune
  // grow
  const growHit = (b, axis, dir, at) => {
    b.r = Math.min(0.5, b.r + GROW);
    if (axis) b.y = dir > 0 ? 1 - b.r : b.r; else b.x = dir > 0 ? 1 - b.r : b.r; // it stays on that wall and grows away from it
    b.x = clamp(b.x, b.r, 1 - b.r); b.y = clamp(b.y, b.r, 1 - b.r);
    const g = (b.r - R0) / (0.5 - R0);
    put('grow', at, { n: b.hits, f: +(260 * Math.pow(4.2, g)).toFixed(1), v: +(0.55 + 0.45 * g).toFixed(3), x: px(b.i, b.x) });
    if (b.r >= 0.5 - 1e-9) { b.r = 0.5; b.x = b.y = 0.5; b.stop = true; b.fullAt = at; put('squeeze', at, { x: px(b.i, 0.5) }); }
  };
  // shrink: planks, each as long as the free space was when it went in
  const planks = [];
  const shrinkHit = (b, axis, dir, at) => {
    const room = axis ? b.y1 - b.y0 : b.x1 - b.x0, d = Math.min(STEP, room - 2 * b.r);
    if (d > 0) {
      planks.push({ t: at, k: axis * 2 + (dir > 0 ? 1 : 0), n: planks.length, x: axis ? b.x0 : dir > 0 ? b.x1 - d : b.x0, y: axis ? (dir > 0 ? b.y1 - d : b.y0) : b.y0, w: axis ? b.x1 - b.x0 : d, h: axis ? d : b.y1 - b.y0 });
      if (axis) { if (dir > 0) { b.y1 -= d; b.y = b.y1 - b.r; } else { b.y0 += d; b.y = b.y0 + b.r; } } else if (dir > 0) { b.x1 -= d; b.x = b.x1 - b.r; } else { b.x0 += d; b.x = b.x0 + b.r; }
    }
    put('shrink', at, { n: b.hits, f: +(150 * Math.pow(2, 1 - Math.min(1, (b.x1 - b.x0) * (b.y1 - b.y0)))).toFixed(1), x: px(b.i, axis ? b.x : dir > 0 ? 1 : 0) });
    const cx = b.x1 - b.x0 <= 2 * b.r + 1e-6, cy = b.y1 - b.y0 <= 2 * b.r + 1e-6; // no room left that way: all its speed goes the other way
    if (cx && cy) { b.stop = true; b.fullAt = at; } else if (cx) { b.ux = 0; b.uy = Math.sign(b.uy) || 1; } else if (cy) { b.uy = 0; b.ux = Math.sign(b.ux) || 1; }
  };
  // paint: a grid of cells keeps the score, the drawing repeats the same strokes
  const G = P.cells ?? 120, cell = new Uint8Array(G * G), strokes = []; let painted = 0;
  function mark(ax, ay, bx, by, h) {
    const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - h) * G)), x1 = Math.min(G - 1, Math.floor((Math.max(ax, bx) + h) * G)), y0 = Math.max(0, Math.floor((Math.min(ay, by) - h) * G)), y1 = Math.min(G - 1, Math.floor((Math.max(ay, by) + h) * G));
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-12, h2 = h * h;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const c = j * G + i; if (cell[c]) continue;
      const qx = (i + 0.5) / G - ax, qy = (j + 0.5) / G - ay, u = clamp((qx * dx + qy * dy) / L2), ex = qx - dx * u, ey = qy - dy * u;
      if (ex * ex + ey * ey <= h2) { cell[c] = 1; painted++; }
    }
  }
  // the spots still missing, biggest first: neighbouring empty cells, as [x, y, radius, cells] in box units
  function gaps(max) {
    const seen = new Uint8Array(G * G), out = [];
    for (let c0 = 0; c0 < G * G; c0++) {
      if (cell[c0] || seen[c0]) continue;
      const st = [c0]; seen[c0] = 1; let n = 0, mx = 0, my = 0, x0 = G, x1 = 0, y0 = G, y1 = 0;
      while (st.length) {
        const c = st.pop(), x = c % G, y = (c / G) | 0; n++; mx += x; my += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (const [i, j] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) { if (i < 0 || j < 0 || i >= G || j >= G) continue; const k = j * G + i; if (!cell[k] && !seen[k]) { seen[k] = 1; st.push(k); } }
      }
      if (n >= 3) out.push([(mx / n + 0.5) / G, (my / n + 0.5) / G, Math.hypot(x1 - x0 + 1, y1 - y0 + 1) / 2 / G, n]);
    }
    return out.sort((a, b) => b[3] - a[3]).slice(0, max);
  }
  let from = [sx, sy];
  const paintMove = (ax, ay, bx, by) => mark(ax, ay, bx, by, HALF);
  const paintHit = (b, axis, dir, at) => {
    const wx = axis ? b.x : dir > 0 ? 1 : 0, wy = axis ? (dir > 0 ? 1 : 0) : b.y;
    strokes.push({ x0: from[0], y0: from[1], x1: b.x, y1: b.y, wx, wy, t: at }); from = [b.x, b.y];
    mark(b.x, b.y, wx, wy, HALF); mark(wx, wy, wx, wy, BLOT);
    put('paint', at, { n: b.hits, f: NOTE[(strokes.length * 2) % NOTE.length], x: px(b.i, wx) });
  };
  if (rules.includes('paint')) mark(sx, sy, sx, sy, R0);
  // add: discs of the same size and speed; the white one is balls[0]
  const balls = [], born = [];
  if (rules.includes('add')) balls.push(B[rules.indexOf('add')]);
  let queue = 0, away = null; // away: the wall the white ball hit last and how far it got from it since
  function crowd(h) {
    const T = t, n = balls.length, hero = balls[0];
    for (let i = 0; i < n; i++) {
      const b = balls[i]; if (i) b.r = R0 * Math.min(1, 0.3 + (0.7 * (T - b.born)) / POP);
      b.x += b.ux * V * h; b.y += b.uy * V * h;
      let nx = 0, ny = 0;
      if (b.x < b.r) { b.x = b.r; if (b.ux < 0) { b.ux = -b.ux; nx = 1; } } else if (b.x > 1 - b.r) { b.x = 1 - b.r; if (b.ux > 0) { b.ux = -b.ux; nx = -1; } }
      if (b.y < b.r) { b.y = b.r; if (b.uy < 0) { b.uy = -b.uy; ny = 1; } } else if (b.y > 1 - b.r) { b.y = 1 - b.r; if (b.uy > 0) { b.uy = -b.uy; ny = -1; } }
      if (!i) { const w = away; if (w) w.d = Math.max(w.d, w.k === 0 ? b.x - b.r : w.k === 1 ? 1 - b.r - b.x : w.k === 2 ? b.y - b.r : 1 - b.r - b.y); }
      const k = nx > 0 ? 0 : nx < 0 ? 1 : ny > 0 ? 2 : 3;
      if (!i && (nx || ny) && !(away && away.k === k && away.d < R0 * 0.5)) { // pushed back onto the same wall by the crowd is not a new bounce
        away = { k, d: 0 }; hero.hits++; hero.hit = T; hero.axis = nx ? 0 : 1; hero.dir = nx ? -nx : -ny;
        if (area() < PACKED - PI * R0 * R0) queue++;
        put('add', T, { n: hero.hits, f: NOTE[hero.hits % NOTE.length] * 2, x: px(hero.i, b.x) });
        while (queue > 0) { queue--; const a = Math.atan2(ny, nx) + rng.range(-0.9, 0.9), rr = R0 * 0.3, c = { x: b.x + Math.cos(a) * (R0 + rr), y: b.y + Math.sin(a) * (R0 + rr), ux: Math.cos(a), uy: Math.sin(a), r: rr, born: T, tint: fx.int(0, 2) }; c.x = clamp(c.x, rr, 1 - rr); c.y = clamp(c.y, rr, 1 - rr); born.push(c); }
      }
    }
    while (born.length) balls.push(born.shift());
    for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
      const a = balls[i], b = balls[j], dx = b.x - a.x, dy = b.y - a.y, s = a.r + b.r; if (dx > s || dx < -s || dy > s || dy < -s) continue;
      const d2 = dx * dx + dy * dy; if (d2 >= s * s) continue;
      const d = Math.sqrt(d2) || 1e-6, nx = dx / d, ny = dy / d, o = (s - d) / 2;
      a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o;
      const vn = (b.ux - a.ux) * nx + (b.uy - a.uy) * ny; if (vn < 0) { a.ux += vn * nx; a.uy += vn * ny; b.ux -= vn * nx; b.uy -= vn * ny; }
    }
    for (const b of balls) { const l = Math.hypot(b.ux, b.uy); if (l > 1e-6) { b.ux /= l; b.uy /= l; } else { b.ux = 1; b.uy = 0; } } // every ball always flies at the same speed
  }
  const area = () => { let s = 0; for (const b of balls) s += PI * b.r * b.r; return s; };

  // ---------- the score ----------
  const lastFor = new Float64Array(N), at99 = new Float64Array(N); let lastAt = 0, half = null; const order = []; // order: every change of leader
  const pct = (i) => (B[i].fill >= 1 ? 100 : Math.min(99, Math.floor(B[i].fill * 100 + 1e-6)));
  function measure() {
    for (const b of B) {
      if (b.rule === 'grow') b.fill = b.fullAt == null ? PI * b.r * b.r : lerp(PI / 4, 1, ease.inOut((t - b.fullAt) / SQ));
      else if (b.rule === 'shrink') b.fill = b.stop ? 1 : Math.min(0.9999, 1 - (b.x1 - b.x0) * (b.y1 - b.y0) + PI * b.r * b.r);
      else if (b.rule === 'paint') { b.fill = painted / (G * G); if (b.fill >= PAINTED && b.fullAt == null) { b.fullAt = t; b.stop = true; } if (b.fullAt != null) b.fill = 1; }
      else { b.fill = area(); if (b.fill >= PACKED && b.fullAt == null) { b.fullAt = t; b.fill = 1; } }
    }
  }

  function step() {
    f++; const t0 = t; t = f / fps; const dt = t - t0;
    if (climax != null) { curves.heat.push(1.15); curves.grow.push(0); curves.lead.push(1); return; }
    for (const b of B) {
      if (b.rule === 'grow') fly(b, dt, growHit); else if (b.rule === 'shrink') fly(b, dt, shrinkHit); else if (b.rule === 'paint') fly(b, dt, paintHit, paintMove);
      else { const T1 = t; for (let k = 0; k < sub; k++) { t = t0 + (dt * (k + 1)) / sub; crowd(dt / sub); } t = T1; }
      const q = 0.3; b.lx += (b.ux - b.lx) * q; b.ly += (b.uy - b.ly) * q; // where the eyes look: a little behind the ball
    }
    measure();
    let hi = 0, lo = 0; for (let i = 1; i < N; i++) { if (B[i].fill > B[hi].fill) hi = i; if (B[i].fill < B[lo].fill) lo = i; }
    lastFor[lo] += dt; for (let i = 0; i < N; i++) if (pct(i) === 99) at99[i] += dt;
    if (t > 0.5 && (leadI < 0 || (hi !== leadI && B[hi].fill > B[leadI].fill + 0.004))) { if (leadI >= 0) { leads++; put('lead', t, { n: leads, x: px(hi, 0.5) }); } leadI = hi; leadAt = t; order.push({ t: +t.toFixed(2), i: hi }); }
    const g = B.find((b) => b.rule === 'grow'), gr = g ? (g.r - R0) / (0.5 - R0) : 0;
    curves.heat.push(+(1 + 0.3 * Math.min(1, t / 12) + 1.2 * gr).toFixed(4)); curves.grow.push(+gr.toFixed(4)); curves.lead.push(+B[hi].fill.toFixed(4));
    const w = B.filter((b) => b.fill >= 1).sort((p, q) => p.fullAt - q.fullAt)[0];
    if (w) {
      winner = w.i; climax = w.rule === 'grow' ? w.fullAt + SQ : w.fullAt; if (leadI !== winner) { leadI = winner; leadAt = t; order.push({ t: +t.toFixed(2), i: winner }); }
      put('climax', climax, { who: letters[winner], x: 0.5 });
      [0, 4, 7, 12, 16, 19, 24].forEach((s, k) => put('cheer', climax + 0.95 + k * 0.13, { n: k, f: +(493.88 * Math.pow(2, s / 12)).toFixed(2), x: +(0.3 + k * 0.065).toFixed(3) }));
      for (let k = 0; k < 10; k++) put('ring', climax + HOLD + (UNDO * k) / 10, { n: k, x: 0.5 });
      events.sort((a, b) => a.t - b.t);
    }
  }

  // ---------- drawing ----------
  let SP = null, art = null, baked = 0;
  function sprites() {
    const R = R0 * side; SP = { R, crowd: {} };
    rules.forEach((rule, i) => { if (rule === 'add') SP.crowd = [-0.12, 0, 0.16].map((k) => ballSprite(R * 1.5, shade(cols[i], k))); });
  }
  const inks = (c) => [shade(c, 0.02), shade(mix(c, '#00b7c8', 0.32), -0.08), shade(mix(c, '#d8ff5a', 0.34), 0.06), shade(mix(c, '#0090a8', 0.42), -0.16)];
  function stroke(g, s, col, live) { // one stripe, and the blot where it ends
    g.lineCap = 'round'; g.strokeStyle = rgba(col); g.lineWidth = 2 * HALF * side; g.beginPath(); g.moveTo(s.x0 * side, s.y0 * side); g.lineTo(s.x1 * side, s.y1 * side); if (!live) g.lineTo(s.wx * side, s.wy * side); g.stroke();
    if (!live) { g.fillStyle = rgba(col); g.beginPath(); g.arc(s.wx * side, s.wy * side, BLOT * side, 0, TAU); g.fill(); }
    g.strokeStyle = rgba(shade(col, 0.4), 0.5); g.lineWidth = 0.42 * HALF * side; g.beginPath(); g.moveTo(s.x0 * side, s.y0 * side); g.lineTo(s.x1 * side, s.y1 * side); g.stroke();
  }
  function crown(g, r) { g.fillStyle = '#ffd23f'; g.strokeStyle = 'rgba(60,30,0,0.85)'; g.lineWidth = r * 0.09; g.lineJoin = 'round'; g.beginPath(); g.moveTo(-r * 0.62, 0); g.lineTo(-r * 0.76, -r * 0.72); g.lineTo(-r * 0.34, -r * 0.36); g.lineTo(0, -r * 0.9); g.lineTo(r * 0.34, -r * 0.36); g.lineTo(r * 0.76, -r * 0.72); g.lineTo(r * 0.62, 0); g.closePath(); g.fill(); g.stroke(); }
  // a ball with a face; q > 2 squeezes the circle toward a square
  function face(g, x, y, r, col, lx, ly, o = {}) {
    const q = o.q ?? 2, line = Math.max(2.5 * K, Math.min(r * 0.12, 7 * K));
    g.save(); g.translate(x, y);
    const outline = (rr) => { g.beginPath(); if (q <= 2.01) { g.arc(0, 0, rr, 0, TAU); return; } for (let k = 0; k < 120; k++) { const a = (k / 120) * TAU, c = Math.cos(a), s = Math.sin(a), X = Math.sign(c) * Math.pow(Math.abs(c), 2 / q) * rr, Y = Math.sign(s) * Math.pow(Math.abs(s), 2 / q) * rr; if (k) g.lineTo(X, Y); else g.moveTo(X, Y); } g.closePath(); };
    const gr = g.createRadialGradient(-r * 0.35, -r * 0.42, r * 0.08, 0, 0, r * (q > 2.01 ? 1.42 : 1));
    gr.addColorStop(0, rgba(shade(col, 0.75))); gr.addColorStop(0.42, rgba(shade(col, 0.12))); gr.addColorStop(1, rgba(shade(col, -0.24)));
    outline(r - line / 2); g.fillStyle = gr; g.fill(); g.lineWidth = line; g.strokeStyle = 'rgba(8,10,20,0.9)'; g.stroke();
    if (o.nod) { g.rotate(o.nod * 0.06); g.translate(0, -Math.abs(o.nod) * r * 0.05); }
    const ex = lx * r * 0.22, ey = ly * r * 0.22 - r * 0.08, big = clamp((r - 40 * K) / (60 * K));
    for (const s of [-1, 1]) {
      g.fillStyle = '#0a0c16'; g.beginPath(); g.ellipse(ex + s * r * 0.3, ey, r * 0.15, r * 0.23, 0, 0, TAU); g.fill();
      if (big > 0) { g.fillStyle = `rgba(255,255,255,${(0.95 * big).toFixed(3)})`; g.beginPath(); g.arc(ex + s * r * 0.3 - r * 0.05, ey - r * 0.09, r * 0.05, 0, TAU); g.fill(); }
    }
    const m = o.smile ?? 0; if (m > 0.01) { g.globalAlpha *= m; g.strokeStyle = '#0a0c16'; g.lineCap = 'round'; g.lineWidth = r * 0.075; g.beginPath(); g.arc(ex * 0.8, ey + r * 0.2, r * 0.36, 0.14 * PI, 0.86 * PI); g.stroke(); }
    g.restore();
  }
  const conf = []; for (let i = 0; i < 90; i++) conf.push({ a: cf.range(-PI, 0), v: cf.range(420, 1300), w: cf.range(8, 17), k: cf.int(0, 3), sp: cf.range(-9, 9), ph: cf() * TAU });
  const pctW = 56 * K;
  function head(ctx, i, now, age, back) { // the line over a box: letter, rule, percent
    const x = BX(i), cy = BY(i) - headH * 0.5, b = B[i], on = i === leadI, c = cols[i], win = i === winner && age >= 0, p = age >= 0 && back > 0 ? Math.max(1, Math.round(lerp(pct(i), Math.floor(PI * R0 * R0 * 100), ease.inOut(back)))) : pct(i);
    const s = 62 * K, pop = on ? 1 + 0.22 * Math.exp(-Math.max(0, now - leadAt) * 9) : 1;
    ctx.save(); ctx.translate(x + s / 2, cy); ctx.scale(pop, pop);
    roundRect(ctx, -s / 2, -s / 2, s, s, 14 * K); ctx.fillStyle = rgba(c); ctx.fill();
    ctx.font = `400 ${50 * K}px Lilita`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#0a0d18'; ctx.fillText(letters[i], 0, 17 * K);
    if (on && !(back > 0.5)) { ctx.translate(-s * 0.36, -s * 0.4); ctx.rotate(-0.32); crown(ctx, 27 * K); }
    ctx.restore();
    ctx.save(); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.lineJoin = 'round';
    ctx.font = `400 ${(P.nameSize ?? 48) * K}px Lilita`; const nx = x + s + 12 * K, w = ctx.measureText(names[i]).width; ctx.fillStyle = '#ffffff'; ctx.fillText(names[i], nx, cy + 17 * K);
    ctx.font = `800 ${pctW}px Rubik`; const cw = ctx.measureText('0').width * 1.0; let qx = nx + w + 16 * K; ctx.fillStyle = rgba(win && back < 0.5 ? hex('#ffd23f') : age < 0 && p >= 97 ? mix(shade(c, 0.34), '#ffffff', 0.5 + 0.5 * Math.sin(now * 11)) : shade(c, 0.34));
    for (const ch of `${p}%`) { ctx.fillText(ch, qx, cy + 19 * K); qx += ch === '%' ? 0 : cw; }
    ctx.restore();
  }
  const WHY = P.why || { grow: 'BIGGER BALL = MORE BOUNCES = BIGGER BALL' }, whyY = BY(N - 1) + side + 52 * K;
  const whyOn = (now) => (climax == null || now < climax ? 0 : clamp((now - climax - 0.9) / 0.25) * (1 - clamp((now - climax - HOLD) / 0.3)));
  function reason(ctx, now) {
    const s = WHY[rules[winner]], a = whyOn(now); if (!s || a <= 0) return;
    ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round'; ctx.font = `400 ${(P.whySize ?? 39) * K}px Lilita`;
    ctx.lineWidth = 9 * K; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.strokeText(s, W / 2, whyY); ctx.fillStyle = '#ffffff'; ctx.fillText(s, W / 2, whyY); ctx.restore();
  }
  const headBox = (i) => { const n = names[i].length * 24 * K, p = pct(i); return { kind: 'head', text: `${letters[i]} ${names[i]} ${p}%`, x: BX(i), y: BY(i) - headH * 0.5 - 31 * K, w: 62 * K + 12 * K + n + 16 * K + String(p).length * 34 * K + 48 * K, h: 62 * K }; };

  function drawBox(ctx, i, now, age, back) {
    const b = B[i], c = cols[i], x = BX(i), y = BY(i), S = side, u = back > 0 ? ease.inOut(back) : 0, rr = 16 * K, on = i === leadI && age < 0, win = i === winner && age >= 0;
    const hx = lerp(b.x, sx, u) * S, hy = lerp(b.y, sy, u) * S, lx = lerp(b.lx, Math.cos(a0), u), ly = lerp(b.ly, Math.sin(a0), u), hop = Math.exp(-Math.max(0, now - b.hit) * 18);
    ctx.save(); ctx.translate(x, y);
    ctx.save(); ctx.shadowColor = rgba(c, win ? lerp(0.95, 0.3, u) : on ? 0.75 : 0.3); ctx.shadowBlur = (win ? lerp(60, 22, u) : on ? 44 : 22) * K; roundRect(ctx, 0, 0, S, S, rr); ctx.fillStyle = rgba(pal.floor || '#070b18'); ctx.fill(); ctx.restore();
    ctx.save(); roundRect(ctx, 0, 0, S, S, rr); ctx.clip();
    if (b.rule === 'paint') {
      if (!art) { art = canvas(S, S); const g = art.getContext('2d'); g.fillStyle = rgba(inks(c)[0]); g.beginPath(); g.arc(sx * S, sy * S, R0 * S, 0, TAU); g.fill(); }
      const g = art.getContext('2d'), I = inks(c); while (baked < strokes.length) { stroke(g, strokes[baked], I[baked % I.length]); baked++; }
      ctx.globalAlpha = 1 - u; ctx.drawImage(art, 0, 0); if (age < 0) stroke(ctx, { x0: from[0], y0: from[1], x1: b.x, y1: b.y }, I[strokes.length % I.length], true); ctx.globalAlpha = 1;
      if (win) { ctx.globalAlpha = 1 - u; ctx.fillStyle = rgba(c); ctx.globalAlpha *= clamp(age / 0.2) * 0.35; ctx.fillRect(0, 0, S, S); ctx.globalAlpha = 1; }
      if (age < 0 && b.fill >= (P.hunt ?? 0.965)) for (const [gx, gy, gr] of gaps(P.huntMax ?? 7)) { // the hunt for the last spots
        const p = 0.5 + 0.5 * Math.sin(now * 11), R = Math.max(15 * K, gr * S + 9 * K) + 3 * K * p;
        ctx.lineWidth = 3.5 * K; ctx.strokeStyle = `rgba(255,255,255,${(0.45 + 0.55 * p).toFixed(3)})`; ctx.beginPath(); ctx.arc(clamp(gx * S, R * 0.4, S - R * 0.4), clamp(gy * S, R * 0.4, S - R * 0.4), R, 0, TAU); ctx.stroke();
      }
    } else if (b.rule === 'shrink') {
      const TINT = [-0.2, 0.02, 0.16, -0.34], n = Math.ceil(planks.length * (1 - u));
      for (let k = 0; k < n; k++) { const q = planks[k]; ctx.fillStyle = rgba(shade(c, TINT[q.k] + (q.n % 8 < 4 ? 0.05 : -0.05))); ctx.fillRect(q.x * S, q.y * S, q.w * S + 0.6, q.h * S + 0.6); const a = now - q.t; if (a < 0.18 && age < 0) { ctx.fillStyle = `rgba(255,255,255,${(0.8 * (1 - a / 0.18)).toFixed(3)})`; ctx.fillRect(q.x * S, q.y * S, q.w * S, q.h * S); } ctx.strokeStyle = 'rgba(40,18,0,0.35)'; ctx.lineWidth = 1.2 * K; ctx.strokeRect(q.x * S, q.y * S, q.w * S, q.h * S); }
    } else if (b.rule === 'add') {
      const k0 = 1 - u; for (let k = balls.length - 1; k > 0; k--) { const q = balls[k], R = q.r * S * k0; if (R < 0.6) continue; const im = SP.crowd[q.tint], z = (im.width * R) / (SP.R * 1.5); ctx.drawImage(im, q.x * S - z / 2, q.y * S - z / 2, z, z); const a = now - q.born; if (a < 0.3 && age < 0) { ctx.strokeStyle = `rgba(255,255,255,${(0.9 * (1 - a / 0.3)).toFixed(3)})`; ctx.lineWidth = 4 * K; ctx.beginPath(); ctx.arc(q.x * S, q.y * S, R + 10 * K * (a / 0.3), 0, TAU); ctx.stroke(); } }
    }
    // the white ball
    let r = b.r * S, col = hex('#f4f7ff'), o = {};
    if (b.rule === 'grow') {
      const g = (b.r - R0) / (0.5 - R0), sqz = b.fullAt == null ? 0 : ease.inOut((now - b.fullAt) / SQ) * (1 - u); r = lerp(b.r, R0, u) * S; col = mix('#f4f7ff', c, clamp(g * 6) * (1 - u));
      o = { q: 2 + 22 * sqz * sqz, smile: Math.max(clamp((g - 0.12) / 0.2), win ? 1 : 0) * (1 - u) };
    } else { r *= 1 + 0.1 * hop; if (win) o.smile = 1 - u; }
    if (win) { o.nod = Math.sin(age * 7) * (1 - u); if (b.rule === 'grow' && back === 0) { ctx.fillStyle = rgba(shade(c, -0.12)); ctx.fillRect(0, 0, S, S); } }
    face(ctx, hx, hy, r, col, win ? 0 : lx, win ? 0 : ly, o);
    if (age >= 0 && !win) { ctx.fillStyle = `rgba(4,7,16,${(0.62 * clamp(age / 0.25) * (1 - u)).toFixed(3)})`; ctx.fillRect(0, 0, S, S); }
    if (win && age < 0.35) { ctx.fillStyle = `rgba(255,255,255,${(0.55 * (1 - age / 0.35)).toFixed(3)})`; ctx.fillRect(0, 0, S, S); }
    ctx.restore();
    roundRect(ctx, 0, 0, S, S, rr); ctx.lineWidth = (win ? lerp(9, 6, u) : on ? 9 : 6) * K; ctx.strokeStyle = rgba(win ? mix(mix(c, '#ffffff', 0.25 + 0.25 * Math.sin(age * 9)), shade(c, -0.05), u) : shade(c, on ? 0.2 : -0.05)); ctx.stroke();
    ctx.restore();
  }

  return {
    get t() { return t; }, get count() { return B[0].hits; }, get countAt() { return -9; }, get climax() { return climax; },
    get winner() { return winner >= 0 ? `BOX ${letters[winner]}` : ''; },
    get note() { if (winner < 0) return ''; const s = Math.floor(lastFor[winner]); return s >= 5 && lastFor[winner] >= climax * 0.5 ? `LAST FOR ${s} SECONDS` : `${names[winner]} IS FULL`; },
    events, curves,
    fills: () => B.map((b) => +b.fill.toFixed(4)),
    // how good the race is: a winner that was last for long, somebody stuck at 99%, changes of the lead, 21 to 27 s
    info() {
      if (winner < 0) return { score: -99, line: `nobody full: ${B.map((b, i) => `${letters[i]} ${pct(i)}%`).join(' ')}` };
      const r2 = B.map((b) => b.fill).map((v, i) => [v, i]).filter(([, i]) => i !== winner).sort((p, q) => q[0] - p[0]), stuck = at99[r2[0][1]];
      const score = 10 * (lastFor[winner] / climax) + Math.min(4, stuck) * 1.2 + Math.min(3, leads) - Math.abs(climax - (P.aimFor ?? 24)) * 0.8 + (r2[0][0] >= 0.99 ? 2 : 0) + (r2[1][0] >= 0.95 ? 1 : 0);
      return { score: +score.toFixed(2), winner, line: `BOX ${letters[winner]} ${names[winner]} at ${climax.toFixed(1)} s, last for ${lastFor[winner].toFixed(1)} s | ${r2.map(([v, i]) => `${letters[i]} ${(v * 100).toFixed(1)}%`).join(', ')} | runner-up at 99% for ${stuck.toFixed(1)} s | leaders ${order.map((q) => `${letters[q.i]}@${q.t}`).join(' ')} | ${((a0 * 180) / PI).toFixed(1)} deg, hits ${B.map((b) => b.hits).join('/')}, balls ${balls.length}` };
    },
    step,
    checksum() { return `${f}|${B.map((b) => `${b.x.toFixed(5)},${b.y.toFixed(5)},${b.r.toFixed(5)},${b.hits}`).join('|')}|${painted}|${planks.length}|${balls.length}|${balls.reduce((s, b) => s + b.x * 3 + b.y, 0).toFixed(4)}`; },
    boxes(now) {
      const out = B.map((_, i) => headBox(i)), s = winner >= 0 && WHY[rules[winner]]; if (s && whyOn(now) > 0) { const w = s.length * 18.6 * K; out.push({ kind: 'why', text: s, x: W / 2 - w / 2, y: whyY - 34 * K, w, h: 44 * K }); }
      return out;
    },
    draw(ctx, { t: now }) {
      if (!SP) sprites();
      const age = climax == null || now < climax ? -1 : now - climax, back = age < 0 ? 0 : clamp((age - HOLD) / UNDO);
      const q = age >= 0 ? 12 * K * Math.exp(-age * 8) : 0;
      ctx.save(); if (q > 0.2) ctx.translate(q * Math.sin(age * 71), q * Math.cos(age * 59));
      const list = B.map((_, i) => i).sort((p, r) => (p === winner) - (r === winner));
      for (const i of list) drawBox(ctx, i, now, age, back);
      for (let i = 0; i < N; i++) head(ctx, i, now, age, back);
      if (winner >= 0 && age >= 0 && back < 1) { // a crown drops onto the winner, and confetti
        const x = BX(winner) + side / 2, y = BY(winner);
        for (const c of conf) { if (age > 2.8) break; const a = age, X = x + Math.cos(c.a) * c.v * 0.55 * (1 - Math.exp(-1.8 * a)) * K, Y = y + side * 0.35 + (Math.sin(c.a) * c.v * 0.7 * (1 - Math.exp(-1.8 * a)) + 340 * a * a) * K; if (Y > H * 0.78) continue; ctx.save(); ctx.globalAlpha = clamp((2.8 - a) / 0.6); ctx.translate(X, Y); ctx.rotate(c.ph + c.sp * a); ctx.scale(1, Math.cos(c.ph + a * 7)); ctx.fillStyle = c.k === 0 ? '#ffffff' : c.k === 1 ? '#ffd23f' : rgba(shade(cols[winner], c.k === 2 ? 0.45 : 0.1)); ctx.fillRect((-c.w / 2) * K, (-c.w / 3) * K, c.w * K, c.w * 0.66 * K); ctx.restore(); }
      }
      if (age >= 0) reason(ctx, now);
      ctx.restore();
    },
  };
}
