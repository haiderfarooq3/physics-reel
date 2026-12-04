// merge-drop: balls with drawn faces drop down a neck into a round flask. Two of the same size that touch merge into
// the next, bigger character. Climax: the final form. Verlet circles of different sizes (mass by area), gravity,
// a round flask with a neck, fixed substeps, seeded drops. Every face is drawn in code.
import { RNG } from '../core/rng.js';
import { rgba, hex, shade, mix, clamp, ease } from '../core/gfx.js';

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {};
  const rng = RNG(preset.seed ?? 1), fx = rng.fork(8);
  const K = Math.min(W, H) / 1080;
  const cx = W / 2, cy = H * (P.centerY ?? 0.53), R = (P.flask ?? 400) * K, neck = (P.neck ?? 120) * K;
  const g = (P.gravity ?? 1800) * K, sub = P.substeps ?? 8, h = 1 / fps / sub;
  const levels = P.levels ?? 10, r0 = (P.r0 ?? 24) * K, grow = P.grow ?? 1.27;
  const rad = (l) => r0 * Math.pow(grow, l - 1);
  // a fresh merge grows into its size over a moment, so it doesn't shove its neighbours across the flask
  const radOf = (i) => { const a = t - BORN[i]; return rad(L[i]) * (a < 0.22 ? 0.8 + 0.2 * (a / 0.22) : 1); };
  const cols = pal.levels || ['#9be15d', '#ffcf5c', '#ff9a5c', '#ff6b8b', '#c86bff', '#6b8bff', '#4fd6e8', '#5cf2a0', '#ffd23f', '#ff5a3d', '#ffffff'];
  const MAX = 400;
  const X = new Float64Array(MAX), Y = new Float64Array(MAX), PX = new Float64Array(MAX), PY = new Float64Array(MAX), L = new Int32Array(MAX), BORN = new Float64Array(MAX);
  let n = 0;
  const add = (x, y, vx, vy, l, t0) => { X[n] = x; Y[n] = y; PX[n] = x - vx * h; PY[n] = y - vy * h; L[n] = l; BORN[n] = t0; return n++; };
  const kill = (i) => { n--; X[i] = X[n]; Y[i] = Y[n]; PX[i] = PX[n]; PY[i] = PY[n]; L[i] = L[n]; BORN[i] = BORN[n]; };
  const neckTop = H * (P.neckTop ?? 0.2), neckBottom = cy - Math.sqrt(Math.max(0, R * R - neck * neck));

  let t = 0, count = 0, countAt = -9, climax = null, best = 1, nextDrop = P.firstDrop ?? 0.3, drops = 0;
  const events = [], curves = {}, pops = [];
  // a few already resting in the flask so the first frame isn't empty
  for (let i = 0; i < (P.startBalls ?? 0); i++) { const l = 1 + Math.floor(fx() * 3), a = Math.PI * (0.25 + 0.5 * fx()); add(cx + Math.cos(a) * (R - rad(l) - 40 * K) * 0.9, cy + Math.sin(a) * (R - rad(l)) * 0.85, 0, 0, l, -9); }
  const pickLevel = () => { const w = P.dropWeights ?? [5, 4, 3, 1.5]; let s = w.reduce((a, b) => a + b, 0), u = fx() * s; for (let i = 0; i < w.length; i++) { u -= w[i]; if (u <= 0) return i + 1; } return 1; };

  function substep() {
    t += h;
    const damp = P.damping ?? 0.996;
    const vmax = (P.maxSpeed ?? 1400) * K * h;
    for (let i = 0; i < n; i++) { let vx = (X[i] - PX[i]) * damp, vy = (Y[i] - PY[i]) * damp; const sp = Math.hypot(vx, vy); if (sp > vmax) { vx *= vmax / sp; vy *= vmax / sp; } PX[i] = X[i]; PY[i] = Y[i]; X[i] += vx; Y[i] += vy + g * h * h; }
    for (let it = 0; it < (P.iterations ?? 3); it++) {
      // pairs (n is small: a few dozen)
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const ri = radOf(i), rj = radOf(j), dx = X[j] - X[i], dy = Y[j] - Y[i], d2 = dx * dx + dy * dy, m = ri + rj;
        if (d2 >= m * m || d2 < 1e-12) continue;
        const d = Math.sqrt(d2);
        // same size and settled a moment: merge into the next form
        if (L[i] === L[j] && L[i] < levels && t - BORN[i] > 0.08 && t - BORN[j] > 0.08) {
          const l = L[i] + 1, nx = (X[i] + X[j]) / 2, ny = (Y[i] + Y[j]) / 2, vx = ((X[i] - PX[i]) + (X[j] - PX[j])) / 2, vy = ((Y[i] - PY[i]) + (Y[j] - PY[j])) / 2;
          const a = Math.max(i, j), b = Math.min(i, j); kill(a); kill(b);
          const k = add(nx, ny, vx / h * 0.3, vy / h * 0.3 - 30 * K, l, t);
          count++; countAt = t; if (l > best) best = l;
          events.push({ t: +t.toFixed(4), type: 'merge', n: count, level: l, x: +(nx / W).toFixed(3) });
          pops.push({ x: nx, y: ny, r: rad(l), t0: t, c: cols[(l - 1) % cols.length] });
          if (l === levels && climax == null) { climax = t; events.push({ t: +t.toFixed(4), type: 'climax', n: count, level: l }); }
          return substepConstraintsOnly();
        }
        const wi = rj * rj / (ri * ri + rj * rj), wj = 1 - wi, push = (m - d) / d;
        X[i] -= dx * push * wi; Y[i] -= dy * push * wi; X[j] += dx * push * wj; Y[j] += dy * push * wj;
      }
      walls();
    }
  }
  function substepConstraintsOnly() { walls(); }
  function walls() {
    for (let i = 0; i < n; i++) {
      const r = radOf(i);
      if (Y[i] < neckTop - 20 * K + r) { Y[i] = neckTop - 20 * K + r; if (PY[i] < Y[i] - 0) PY[i] = Y[i]; }
      if (Y[i] < neckBottom + r * 0.2 && Math.abs(X[i] - cx) < neck) { // in the neck
        if (X[i] < cx - neck + r) X[i] = cx - neck + r; if (X[i] > cx + neck - r) X[i] = cx + neck - r;
        if (neck < r) X[i] = cx;
        continue;
      }
      const dx = X[i] - cx, dy = Y[i] - cy, d = Math.hypot(dx, dy);
      if (d > R - r) {
        // allow the opening at the top (where the neck joins)
        if (dy < 0 && Math.abs(dx) < neck - r * 0.5 && Y[i] < neckBottom + r) continue;
        X[i] = cx + (dx / d) * (R - r); Y[i] = cy + (dy / d) * (R - r);
      }
    }
  }

  return {
    get t() { return t; }, get count() { return count; }, get countAt() { return countAt; }, get climax() { return climax; },
    events, curves,
    step() {
      if (t >= nextDrop && (climax == null || t < climax + 0.2) && n < MAX - 2) {
        // drop the next one at the top of the neck (if the neck isn't blocked)
        const l = pickLevel(), r = rad(l), blocked = (() => { for (let i = 0; i < n; i++) if (Math.abs(X[i] - cx) < neck && Y[i] < neckTop + rad(L[i]) + r * 2) return true; return false; })();
        if (!blocked) { add(cx + fx.range(-6, 6) * K, neckTop + r, 0, 60 * K, l, t); drops++; events.push({ t: +t.toFixed(4), type: 'drop', level: l, x: 0.5 }); }
        nextDrop = t + (P.dropEvery ?? 0.5);
      }
      for (let s = 0; s < sub; s++) substep();
      for (let i = pops.length - 1; i >= 0; i--) if (t - pops[i].t0 > 0.5) pops.splice(i, 1);
    },
    checksum() { let s = 0; for (let i = 0; i < n; i++) s += X[i] * 3 + Y[i] * 7 + L[i]; return `${n}|${count}|${best}|${s.toFixed(4)}|${t.toFixed(5)}`; },
    draw(ctx, { t: now }) {
      // flask + neck
      const glass = hex(pal.glass || '#9fe870');
      const a0 = Math.asin(clamp(neck / R, -1, 1));
      ctx.save();
      ctx.fillStyle = rgba(glass, 0.04); ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
      ctx.lineCap = 'round'; ctx.lineWidth = 6 * K; ctx.strokeStyle = rgba(glass, 0.95); ctx.shadowColor = rgba(glass, 0.8); ctx.shadowBlur = 18 * K;
      ctx.beginPath(); ctx.arc(cx, cy, R, -Math.PI / 2 + a0, -Math.PI / 2 - a0 + Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - neck, neckTop - 30 * K); ctx.lineTo(cx - neck, neckBottom); ctx.moveTo(cx + neck, neckTop - 30 * K); ctx.lineTo(cx + neck, neckBottom); ctx.stroke();
      ctx.restore();
      // balls with faces, smallest first so big ones sit on top
      const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => L[a] - L[b] || a - b);
      for (const i of idx) drawFace(ctx, X[i], Y[i], rad(L[i]), L[i], now - BORN[i], now);
      for (const p of pops) { const k = (now - p.t0) / 0.5; ctx.strokeStyle = rgba(shade(p.c, 0.4), 1 - k); ctx.lineWidth = 5 * K * (1 - k) + 1; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 + 0.7 * ease.out(k)), 0, Math.PI * 2); ctx.stroke(); }
    },
  };

  // the characters: one face per form, drawn in code (no photos)
  function drawFace(ctx, x, y, r, l, age, now) {
    const c = hex(cols[(l - 1) % cols.length]), s = age < 0.18 ? 0.55 + 0.45 * ease.back(age / 0.18) : 1, R2 = r * s;
    ctx.save(); ctx.translate(x, y);
    const gr = ctx.createRadialGradient(-R2 * 0.35, -R2 * 0.4, R2 * 0.1, 0, 0, R2);
    gr.addColorStop(0, rgba(shade(c, 0.45))); gr.addColorStop(0.6, rgba(c)); gr.addColorStop(1, rgba(shade(c, -0.25)));
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, R2, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = Math.max(2, R2 * 0.06); ctx.strokeStyle = rgba(shade(c, -0.5)); ctx.stroke();
    const ink = '#1d1b2c', e = R2 * 0.3, ey = -R2 * 0.12, ew = R2 * 0.16;
    const blink = ((now * 0.7 + l * 0.37) % 4) < 0.12;
    ctx.fillStyle = ink; ctx.strokeStyle = ink; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(2, R2 * 0.07);
    const eyes = (kind) => {
      for (const sx of [-1, 1]) {
        const ex = sx * e;
        if (kind === 'sleepy' || blink) { ctx.beginPath(); ctx.arc(ex, ey, ew * 0.8, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); continue; }
        if (kind === 'happy') { ctx.beginPath(); ctx.arc(ex, ey + ew * 0.3, ew * 0.8, 1.15 * Math.PI, 1.85 * Math.PI); ctx.stroke(); continue; }
        if (kind === 'heart') { ctx.fillStyle = '#ff3d6e'; ctx.beginPath(); const hs = ew * 1.1; ctx.moveTo(ex, ey + hs * 0.6); ctx.bezierCurveTo(ex - hs * 1.2, ey - hs * 0.2, ex - hs * 0.4, ey - hs * 1.1, ex, ey - hs * 0.35); ctx.bezierCurveTo(ex + hs * 0.4, ey - hs * 1.1, ex + hs * 1.2, ey - hs * 0.2, ex, ey + hs * 0.6); ctx.fill(); ctx.fillStyle = ink; continue; }
        if (kind === 'star') { ctx.fillStyle = '#fff6b0'; ctx.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? ew * 0.45 : ew * 1.1; ctx.lineTo(ex + Math.cos(a) * rr, ey + Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); ctx.fillStyle = ink; continue; }
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(ex, ey, ew, ew * 1.15, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(ex + ew * 0.15, ey + ew * 0.15, ew * (kind === 'wide' ? 0.65 : 0.5), 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ex + ew * 0.35, ey - ew * 0.15, ew * 0.18, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = ink;
      }
    };
    const mouth = (kind) => {
      const my = R2 * 0.28, mw = R2 * 0.26;
      if (kind === 'o') { ctx.beginPath(); ctx.ellipse(0, my, mw * 0.4, mw * 0.5, 0, 0, Math.PI * 2); ctx.fill(); return; }
      if (kind === 'grin') { ctx.beginPath(); ctx.moveTo(-mw, my - mw * 0.2); ctx.quadraticCurveTo(0, my + mw * 1.2, mw, my - mw * 0.2); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.fillRect(-mw * 0.6, my - mw * 0.12, mw * 1.2, mw * 0.28); ctx.fillStyle = ink; return; }
      if (kind === 'flat') { ctx.beginPath(); ctx.moveTo(-mw * 0.5, my); ctx.lineTo(mw * 0.5, my); ctx.stroke(); return; }
      ctx.beginPath(); ctx.arc(0, my - mw * 0.5, mw, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
    };
    const looks = [['wide', 'o'], ['sleepy', 'flat'], ['round', 'smile'], ['happy', 'grin'], ['round', 'o'], ['shades', 'smile'], ['heart', 'grin'], ['happy', 'smile'], ['star', 'grin'], ['round', 'grin'], ['star', 'grin']];
    const [eyeK, mouthK] = looks[(l - 1) % looks.length];
    if (eyeK === 'shades') { ctx.fillStyle = ink; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sx * e, ey, ew * 1.35, ew * 0.95, 0, 0, Math.PI * 2); ctx.fill(); } ctx.fillRect(-e, ey - ew * 0.25, 2 * e, ew * 0.3); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.ellipse(-e + ew * 0.4, ey - ew * 0.3, ew * 0.4, ew * 0.18, -0.4, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = ink; }
    else eyes(eyeK);
    mouth(mouthK);
    ctx.fillStyle = 'rgba(255,90,120,0.35)'; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sx * R2 * 0.55, R2 * 0.18, R2 * 0.14, R2 * 0.09, 0, 0, Math.PI * 2); ctx.fill(); }
    if (l === levels) { // the final form wears a crown
      ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#a8740a'; ctx.lineWidth = Math.max(2, R2 * 0.03); const cw = R2 * 0.7, ch = R2 * 0.42, cyy = -R2 * 0.92;
      ctx.beginPath(); ctx.moveTo(-cw / 2, cyy + ch * 0.4); ctx.lineTo(-cw / 2, cyy - ch * 0.4); ctx.lineTo(-cw / 4, cyy); ctx.lineTo(0, cyy - ch * 0.6); ctx.lineTo(cw / 4, cyy); ctx.lineTo(cw / 2, cyy - ch * 0.4); ctx.lineTo(cw / 2, cyy + ch * 0.4); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
}
