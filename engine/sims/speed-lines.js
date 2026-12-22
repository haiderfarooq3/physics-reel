// speed-lines: a ball runs down a long serpentine track packed with stacks of thin lines. Every line it breaks makes
// it faster (speed = v0 + accel * lines), so the count grows exponentially inside a stack. The ball bounces between
// the walls at a fixed angle, the camera follows it and zooms out as it speeds up. Climax: it smashes the end wall.
import { RNG } from '../core/rng.js';
import { rgba, hex, shade, mix, clamp, gradient, ease } from '../core/gfx.js';

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {};
  const rng = RNG(preset.seed ?? 1), fx = rng.fork(4);
  const K = Math.min(W, H) / 1080;
  const width = (P.corridor ?? 250) * K, colGap = (P.colGap ?? 520) * K, R = colGap / 2, L = (P.colLen ?? 2300) * K;
  const pitch = (P.pitch ?? 7) * K, ballR = (P.ball ?? 15) * K;
  const v0 = (P.v0 ?? 420) * K, accel = (P.accel ?? 1.35) * K;
  const tanA = Math.tan((P.angle ?? 24) * Math.PI / 180);

  // stack plan: sizes grow, gaps stay the same length (so they pass quicker as the ball speeds up)
  const stacks = P.stacks || [60, 90, 140, 200, 300, 420, 600, 820, 1100, 1450, 1900, 2920];
  const total = stacks.reduce((a, b) => a + b, 0);
  const gap = (P.gap ?? 900) * K, lead = (P.lead ?? 700) * K, tailLen = (P.tailLen ?? 2600) * K;
  const need = lead + stacks.reduce((s, n) => s + n * pitch + gap, 0) + tailLen;

  // serpentine centreline, sampled every `ds` px (world coords, y down)
  const ds = 4 * K, pts = []; let col = 0;
  const pushLine = (x0, y0, x1, y1) => { const l = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(l / ds); for (let i = pts.length ? 1 : 0; i <= n; i++) pts.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]); };
  const pushArc = (cx, cy, a0, a1) => { const n = Math.ceil(Math.abs(a1 - a0) * R / ds); for (let i = 1; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]); } };
  while (pts.length * ds < need + 4 * L) {
    const x = col * colGap;
    if (col % 2 === 0) { pushLine(x, 0, x, L); pushArc(x + R, L, Math.PI, 0); }
    else { pushLine(x, L, x, 0); pushArc(x + R, 0, Math.PI, 2 * Math.PI); }
    col++;
  }
  const nP = pts.length, endS = need;
  const at = (s) => { const f = clamp(s / ds, 0, nP - 2), i = Math.floor(f), u = f - i, a = pts[i], b = pts[i + 1]; const tx = b[0] - a[0], ty = b[1] - a[1], tl = Math.hypot(tx, ty) || 1; return [a[0] + tx * u, a[1] + ty * u, tx / tl, ty / tl]; };

  // lines
  const lines = []; const stackCols = (pal.stacks || [['#ff3d7f', '#ffb13d'], ['#ffd23f', '#5cff9d'], ['#3dd6ff', '#7b5cff'], ['#ff5cf0', '#ff7a3d']]);
  let s = lead;
  stacks.forEach((n, si) => {
    const [c1, c2] = stackCols[si % stackCols.length], gcol = gradient([c1, c2]);
    for (let i = 0; i < n; i++) { const [x, y, tx, ty] = at(s); lines.push({ s, x, y, nx: -ty, ny: tx, c: gcol(i / Math.max(1, n - 1)), t: -1, d: 0 }); s += pitch; }
    s += gap;
  });
  const bbox = (() => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (let i = 0; i < nP; i += 8) { if (i * ds > endS + 200 * K) break; const [x, y] = pts[i]; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return { x0: x0 - width, y0: y0 - width, x1: x1 + width, y1: y1 + width }; })();

  let t = 0, bs = 0, d = 0, dir = 1, v = v0, count = 0, countAt = -9, climax = null, next = 0, done = false, doneAt = 0;
  const events = [], curves = { speed: [] }, trail = [], sparks = [];

  function substep(h) {
    if (done) return;
    bs += v * h; d += dir * v * tanA * h;
    const lim = width / 2 - ballR - 3 * K;
    if (d > lim) { d = 2 * lim - d; dir = -1; events.push({ t: +t.toFixed(4), type: 'wall', v: +(v / K).toFixed(0), x: 0.6 }); }
    if (d < -lim) { d = -2 * lim - d; dir = 1; events.push({ t: +t.toFixed(4), type: 'wall', v: +(v / K).toFixed(0), x: 0.4 }); }
    while (next < lines.length && lines[next].s <= bs) {
      const ln = lines[next]; ln.t = t; ln.d = d; next++; count++; countAt = t; v = v0 + accel * count;
      events.push({ t: +t.toFixed(4), type: 'line', n: count, v: +(v / K).toFixed(0) });
    }
    if (count === total && bs >= endS - tailLen + (P.wallAt ?? 1400) * K) {
      done = true; doneAt = t; climax = t; events.push({ t: +t.toFixed(4), type: 'climax', n: count });
      const [x, y] = at(bs);
      for (let i = 0; i < 70; i++) { const a = fx() * Math.PI * 2, sp = fx.range(300, 1800) * K; sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: fx.range(0.5, 1.6), age: 0, c: fx.pick(stackCols.flat()) }); }
    }
    t += h;
  }
  const ballXY = () => { const [x, y, tx, ty] = at(bs); return [x - ty * d, y + tx * d]; };

  // the finished track as one picture: every line in its colour (drawn once, then scaled with the camera)
  let map = null; const mapPic = () => { if (map) return map; const s = (W * 1.9) / (bbox.x1 - bbox.x0), c = document.createElement('canvas'); c.width = Math.ceil((bbox.x1 - bbox.x0) * s); c.height = Math.ceil((bbox.y1 - bbox.y0) * s); const x = c.getContext('2d'), half = width / 2 - 4 * K; x.lineWidth = Math.max(0.6, pitch * 0.62 * s); for (const ln of lines) { x.strokeStyle = rgba(ln.c); x.beginPath(); x.moveTo((ln.x + ln.nx * half - bbox.x0) * s, (ln.y + ln.ny * half - bbox.y0) * s); x.lineTo((ln.x - ln.nx * half - bbox.x0) * s, (ln.y - ln.ny * half - bbox.y0) * s); x.stroke(); } return (map = c); };

  // camera state
  let camX = 0, camY = 0, zoom = P.zoom ?? 1;
  { const [x, y] = ballXY(); camX = x; camY = y; }

  return {
    get t() { return t; }, get count() { return count; }, get countAt() { return countAt; }, get climax() { return climax; },
    events, curves,
    step() {
      const h0 = 1 / fps, nSub = Math.max(4, Math.ceil((v * h0) / (12 * K)));
      if (done) t += h0; else for (let i = 0; i < nSub; i++) substep(h0 / nSub);
      const [bx, by] = ballXY();
      trail.push([bx, by]); if (trail.length > (P.trail ?? 7)) trail.shift();
      for (const p of sparks) { p.age += h0; p.x += p.vx * h0; p.y += p.vy * h0; p.vx *= 0.96; p.vy *= 0.96; }
      for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].age > sparks[i].life) sparks.splice(i, 1);
      // camera: follow the ball, zoom out with speed; after the finish, pull back to show the whole track
      const zFast = clamp((P.zoom ?? 1) / (1 + (P.zoomK ?? 0.022) * (v / v0 - 1)), P.zoomMin ?? 0.42, P.zoom ?? 1);
      if (!done) { zoom += (zFast - zoom) * 0.08; camX = bx; camY = by; }
      else {
        const k = ease.inOut((t - doneAt - 0.6) / 2.2), zFit = Math.min(W * 0.92 / (bbox.x1 - bbox.x0), H * 0.5 / (bbox.y1 - bbox.y0));
        if (k > 0) { if (this._z0 == null) { this._z0 = zoom; this._c0 = [camX, camY]; } zoom = this._z0 + (zFit - this._z0) * k; camX = this._c0[0] + ((bbox.x0 + bbox.x1) / 2 - this._c0[0]) * k; camY = this._c0[1] + ((bbox.y0 + bbox.y1) / 2 - this._c0[1]) * k; }
      }
      curves.speed.push(+(v / K).toFixed(0));
    },
    checksum() { return `${bs.toFixed(6)}|${d.toFixed(6)}|${v.toFixed(6)}|${count}|${t.toFixed(6)}`; },
    draw(ctx, { t: now }) {
      const cy0 = H * (P.viewY ?? 0.47), S = (x, y) => [W / 2 + (x - camX) * zoom, cy0 + (y - camY) * zoom];
      const vx0 = camX - (W / 2) / zoom - 60, vx1 = camX + (W / 2) / zoom + 60, vy0 = camY - cy0 / zoom - 60, vy1 = camY + (H - cy0) / zoom + 60;
      // speed streaks in the background
      const sp = clamp((v / v0 - 1) / 18, 0, 1);
      if (sp > 0.02) { ctx.save(); ctx.strokeStyle = rgba(pal.streak || '#8fa0ff', 0.1 * sp); ctx.lineWidth = 2 * K; for (let i = 0; i < 40; i++) { const x = ((i * 0.6180339 + now * 0.07 * (1 + 6 * sp)) % 1) * W, y = ((i * 0.3819 * 7) % 1) * H, l = (60 + 260 * sp) * K; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - l * 0.3, y + l); ctx.stroke(); } ctx.restore(); }
      // after the finish: the track in full colour, lit up from its start to its end
      if (done && P.map !== false) { const p = ease.inOut(clamp((now - doneAt - 0.5) / (P.mapTime ?? 2.0))); if (p > 0) { const [mx0, my0] = S(bbox.x0, bbox.y0), [mx1, my1] = S(bbox.x1, bbox.y1), m = mapPic(), w = (mx1 - mx0) * p; ctx.drawImage(m, 0, 0, m.width * p, m.height, mx0, my0, w, my1 - my0); } }
      // walls
      const wallC = hex(pal.wall || '#c9d2ff');
      const drawWall = (off) => { ctx.beginPath(); let first = true; for (let i = 0; i < nP; i += 2) { if (i * ds > endS + 80 * K) break; const a = pts[i], b = pts[Math.min(nP - 1, i + 1)], tx = b[0] - a[0], ty = b[1] - a[1], tl = Math.hypot(tx, ty) || 1; const x = a[0] - (ty / tl) * off, y = a[1] + (tx / tl) * off; if (x < vx0 - width || x > vx1 + width || y < vy0 - width || y > vy1 + width) { first = true; continue; } const [X, Y] = S(x, y); if (first) { ctx.moveTo(X, Y); first = false; } else ctx.lineTo(X, Y); } ctx.stroke(); };
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = rgba(wallC, 0.9); ctx.lineWidth = Math.max(2, 4 * K * zoom); drawWall(width / 2); drawWall(-width / 2);
      // end wall
      { const [x, y, tx, ty] = at(endS - tailLen + (P.wallAt ?? 1400) * K + ballR); const [X1, Y1] = S(x - ty * width / 2, y + tx * width / 2), [X2, Y2] = S(x + ty * width / 2, y - tx * width / 2); if (!done) { ctx.strokeStyle = rgba(pal.finish || '#ffd23f'); ctx.lineWidth = Math.max(3, 12 * K * zoom); ctx.beginPath(); ctx.moveTo(X1, Y1); ctx.lineTo(X2, Y2); ctx.stroke(); } }
      // lines (unbroken ones in view) and the pieces of freshly broken ones
      const half = width / 2 - 4 * K, lw = Math.max(1.2, pitch * 0.55 * zoom);
      ctx.lineCap = 'butt'; ctx.lineWidth = lw;
      for (const ln of lines) {
        if (ln.x < vx0 || ln.x > vx1 || ln.y < vy0 || ln.y > vy1) continue;
        if (ln.t < 0) { const [X1, Y1] = S(ln.x + ln.nx * half, ln.y + ln.ny * half), [X2, Y2] = S(ln.x - ln.nx * half, ln.y - ln.ny * half); ctx.strokeStyle = rgba(ln.c); ctx.beginPath(); ctx.moveTo(X1, Y1); ctx.lineTo(X2, Y2); ctx.stroke(); }
        else { const age = now - ln.t; if (age < 0 || age > 0.5) continue; const k = age / 0.5, push = ease.out(k) * 90 * K, a = 1 - k;
          ctx.strokeStyle = rgba(shade(ln.c, 0.3), a);
          for (const sgn of [1, -1]) { const e0 = ln.d + sgn * 3 * K, e1 = sgn * half; const p0 = e0 + sgn * push, p1 = e1 + sgn * push; const [X1, Y1] = S(ln.x + ln.nx * p0, ln.y + ln.ny * p0 - push * 0.2), [X2, Y2] = S(ln.x + ln.nx * p1, ln.y + ln.ny * p1 - push * 0.2); ctx.beginPath(); ctx.moveTo(X1, Y1); ctx.lineTo(X2, Y2); ctx.stroke(); }
        }
      }
      // ball + trail
      if (!done || now - doneAt < 0.05) {
        const hot = clamp((v / v0 - 1) / 20, 0, 1), col = mix(pal.ball || '#5cf2ff', '#ffffff', hot);
        if (trail.length > 1) { ctx.lineCap = 'round'; for (let i = 1; i < trail.length; i++) { const f = i / trail.length; const [X1, Y1] = S(...trail[i - 1]), [X2, Y2] = S(...trail[i]); ctx.strokeStyle = rgba(col, 0.55 * f); ctx.lineWidth = ballR * 2 * zoom * (0.35 + 0.65 * f); ctx.beginPath(); ctx.moveTo(X1, Y1); ctx.lineTo(X2, Y2); ctx.stroke(); } }
        const [X, Y] = S(...ballXY()); ctx.fillStyle = rgba(col); ctx.beginPath(); ctx.arc(X, Y, Math.max(4, ballR * zoom), 0, Math.PI * 2); ctx.fill();
      }
      // finish burst
      if (done) { const age = now - doneAt; if (age >= 0 && age < 1.2) { const [X, Y] = S(...ballXY()); ctx.strokeStyle = rgba('#ffffff', 1 - age / 1.2); ctx.lineWidth = 10 * K * (1 - age / 1.2) + 1; ctx.beginPath(); ctx.arc(X, Y, (40 + 900 * ease.out(age / 1.2)) * K * Math.max(zoom, 0.3), 0, Math.PI * 2); ctx.stroke(); } }
      for (const p of sparks) { const k = p.age / p.life, [X, Y] = S(p.x, p.y); ctx.fillStyle = rgba(p.c, 1 - k); ctx.beginPath(); ctx.arc(X, Y, Math.max(1.5, 5 * K * zoom * (1 - k * 0.5)), 0, Math.PI * 2); ctx.fill(); }
    },
  };
}
