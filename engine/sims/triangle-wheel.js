// triangle-wheel: a polygon tumbles down an endless ramp. When a sharp corner slams into the ramp hard enough it
// chips off (the corner is cut, one side becomes two), until the polygon is round enough to roll.
// One rigid body (exact polygon mass, centroid and inertia) against a half-plane, sequential impulses with
// restitution and Coulomb friction at a fixed substep. The camera follows along the ramp.
import { RNG } from '../core/rng.js';
import { rgba, hex, shade, mix, clamp, gradient } from '../core/gfx.js';

function props(V) { // area, centroid, inertia about the centroid (density 1)
  let A = 0, cx = 0, cy = 0, Io = 0;
  for (let i = 0; i < V.length; i++) {
    const [x0, y0] = V[i], [x1, y1] = V[(i + 1) % V.length], cr = x0 * y1 - x1 * y0;
    A += cr; cx += (x0 + x1) * cr; cy += (y0 + y1) * cr; Io += cr * (x0 * x0 + x0 * x1 + x1 * x1 + y0 * y0 + y0 * y1 + y1 * y1);
  }
  A /= 2; cx /= 6 * A; cy /= 6 * A; Io /= 12;
  return { A, cx, cy, I: Io - A * (cx * cx + cy * cy) };
}

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {};
  const rng = RNG(preset.seed ?? 1), fx = rng.fork(3), brk = rng.fork(5);
  const K = Math.min(W, H) / 1080, deg = Math.PI / 180;
  const beta = (P.slope ?? 24) * deg, nx = Math.sin(beta), ny = Math.cos(beta), tx = Math.cos(beta), ty = -Math.sin(beta);
  const g = (P.gravity ?? 2400) * K, sub = P.substeps ?? 10, h = 1 / fps / sub;
  const e = P.restitution ?? 0.25, mu = P.friction ?? 0.75, iters = P.iterations ?? 10;
  const R0 = (P.size ?? 235) * K, n0 = P.sides ?? 3, maxSides = P.maxSides ?? 400;

  // polygon in local coords (CCW), then moved so the centroid is the origin
  let V = []; const rot0 = (P.startAngle ?? 12) * deg;
  for (let i = 0; i < n0; i++) { const a = rot0 + Math.PI / 2 + (i * 2 * Math.PI) / n0; V.push([R0 * Math.cos(a), R0 * Math.sin(a)]); }
  let pr = props(V), m = pr.A, I = pr.I;
  V = V.map(([x, y]) => [x - pr.cx, y - pr.cy]);
  let touching = V.map(() => false);

  // state: centroid (cx, cy), angle a, velocity, spin. Start above the ramp, moving downhill.
  let cx = 0, cy = 0, a = 0, vx = 0, vy = 0, w = 0;
  { const s0 = 0, h0 = R0 * 1.05 + (P.drop ?? 120) * K; cx = s0 * tx + h0 * nx; cy = s0 * ty + h0 * ny; const v0 = (P.v0 ?? 420) * K; vx = v0 * tx; vy = v0 * ty; w = (P.spin0 ?? -2.5); }

  let t = 0, count = n0, countAt = -9, climax = null, camS = 0, lastBreak = 0, still = 0;
  const events = [], curves = { roll: [], speed: [] }, chips = [], sparks = [];
  // the run follows a side-count curve (exponential, like real chipping speeding up), but every break happens on a real corner impact
  const target = (tt) => Math.min(maxSides, n0 * Math.pow(maxSides / n0, Math.min(1, Math.pow(tt / (P.climaxAt ?? 31), P.curve ?? 1))));
  const sharp = (i) => { const [px, py] = V[(i - 1 + V.length) % V.length], [qx, qy] = V[i], [rx, ry] = V[(i + 1) % V.length]; const a1 = Math.atan2(py - qy, px - qx), a2 = Math.atan2(ry - qy, rx - qx); let ang = Math.abs(a1 - a2); if (ang > Math.PI) ang = 2 * Math.PI - ang; return Math.PI - ang; }; // exterior angle
  const worldOf = ([lx, ly]) => { const c = Math.cos(a), s = Math.sin(a); return [cx + c * lx - s * ly, cy + s * lx + c * ly]; };
  const inradius = () => { let r = Infinity; for (let i = 0; i < V.length; i++) { const [x0, y0] = V[i], [x1, y1] = V[(i + 1) % V.length], L = Math.hypot(x1 - x0, y1 - y0); r = Math.min(r, Math.abs(x0 * y1 - x1 * y0) / L); } return r; };

  function cut(i, u) {
    const nV = V.length, ip = (i - 1 + nV) % nV, inx = (i + 1) % nV, [qx, qy] = V[i], [px, py] = V[ip], [rx, ry] = V[inx];
    const l1 = Math.hypot(px - qx, py - qy), l2 = Math.hypot(rx - qx, ry - qy), ex = sharp(i);
    let per = 0; for (let j = 0; j < nV; j++) { const [x0, y0] = V[j], [x1, y1] = V[(j + 1) % nV]; per += Math.hypot(x1 - x0, y1 - y0); }
    const interior = Math.PI - ex, c = (per / (nV + 1)) * (P.cutScale ?? 1) / (2 * Math.sin(interior / 2)), c1 = Math.min(0.48 * l1, c), c2 = Math.min(0.48 * l2, c);
    const A = [qx + (px - qx) * c1 / l1, qy + (py - qy) * c1 / l1], B = [qx + (rx - qx) * c2 / l2, qy + (ry - qy) * c2 / l2];
    const chipW = [worldOf(A), worldOf(V[i]), worldOf(B)];
    const ca = Math.cos(a), sa = Math.sin(a);
    const rxw = ca * qx - sa * qy, ryw = sa * qx + ca * qy, cvx = vx - w * ryw, cvy = vy + w * rxw;
    V.splice(i, 1, A, B); touching.splice(i, 1, false, false);
    // wear: the fresh cut and its neighbours settle a little toward an even, round shape (keeps it rollable)
    const rk = P.relax ?? 0.3;
    if (rk > 0) {
      const n2 = V.length, pol = V.map(([x, y]) => [Math.atan2(y, x), Math.hypot(x, y)]);
      for (let j = 1; j < n2; j++) while (pol[j][0] <= pol[j - 1][0]) pol[j][0] += 2 * Math.PI;
      const step = (2 * Math.PI) / n2; let off = 0, rm = 0; pol.forEach(([an, r], j) => { off += an - j * step; rm += r; }); off /= n2; rm /= n2;
      V = pol.map(([an, r], j) => { const a2 = an + rk * (off + j * step - an), r2 = r + rk * (rm - r); return [r2 * Math.cos(a2), r2 * Math.sin(a2)]; });
    }
    // new mass properties; keep the motion of the remaining body
    const q = props(V); V = V.map(([x, y]) => [x - q.cx, y - q.cy]);
    const dcx = ca * q.cx - sa * q.cy, dcy = sa * q.cx + ca * q.cy;
    cx += dcx; cy += dcy; vx += -w * dcy; vy += w * dcx; m = q.A; I = q.I;
    count = V.length; countAt = t; lastBreak = t;
    const size = Math.sqrt(Math.abs(props(chipW.map(([x, y]) => [x, y])).A)) / K;
    events.push({ t: +t.toFixed(4), type: 'chip', n: count, u: +(u / K).toFixed(1), size: +size.toFixed(1), x: 0.5 });
    // the chip flies off; sparks at the corner
    const ccx = (chipW[0][0] + chipW[1][0] + chipW[2][0]) / 3, ccy = (chipW[0][1] + chipW[1][1] + chipW[2][1]) / 3;
    const kick = (P.chipKick ?? 260) * K * fx.range(0.7, 1.3);
    chips.push({ pts: chipW.map(([x, y]) => [x - ccx, y - ccy]), x: ccx, y: ccy, vx: cvx * 0.6 - tx * kick * 0.6 + nx * kick, vy: cvy * 0.6 - ty * kick * 0.6 + ny * kick, a: 0, w: fx.range(-14, 14), age: 0, life: fx.range(1.6, 2.4) });
    for (let k = 0; k < (P.chipSparks ?? 10); k++) { const an = fx.range(-0.2, 1.4), sp = fx.range(150, 650) * K; const dx = -tx * Math.cos(an) + nx * Math.sin(an), dy = -ty * Math.cos(an) + ny * Math.sin(an); sparks.push({ x: chipW[1][0], y: chipW[1][1], vx: dx * sp + cvx * 0.3, vy: dy * sp + cvy * 0.3, age: 0, life: fx.range(0.25, 0.6) }); }
    if (count >= maxSides && climax == null) { climax = t; events.push({ t: +t.toFixed(4), type: 'climax', n: count }); }
  }

  function substep() {
    vy -= g * h;
    // air drag keeps a terminal speed
    const sp = Math.hypot(vx, vy), drag = (P.drag ?? 0.00012) / K * sp * h; vx *= 1 - Math.min(0.5, drag); vy *= 1 - Math.min(0.5, drag); w *= 1 - (P.spinDrag ?? 0.02) * h;
    const ca = Math.cos(a), sa = Math.sin(a), cs = [];
    for (let i = 0; i < V.length; i++) {
      const [lx, ly] = V[i], rx = ca * lx - sa * ly, ry = sa * lx + ca * ly, dist = (cx + rx) * nx + (cy + ry) * ny;
      if (dist > 0.5 * K) { touching[i] = false; continue; }
      const vn = (vx - w * ry) * nx + (vy + w * rx) * ny, rn = rx * ny - ry * nx, rt = rx * ty - ry * tx;
      cs.push({ i, rx, ry, dist, vn0: vn, mn: 1 / (1 / m + (rn * rn) / I), mt: 1 / (1 / m + (rt * rt) / I), jn: 0, jt: 0, fresh: !touching[i] });
    }
    for (let it = 0; it < iters; it++) for (const c of cs) {
      const vn = (vx - w * c.ry) * nx + (vy + w * c.rx) * ny;
      const bias = Math.max(0, -c.dist - 0.5 * K) * 0.2 / h, rest = c.vn0 < -(P.bounceAbove ?? 260) * K ? -e * c.vn0 : 0;
      let dj = c.mn * (Math.max(rest, bias) - vn); const j0 = c.jn; c.jn = Math.max(0, j0 + dj); dj = c.jn - j0;
      vx += (dj * nx) / m; vy += (dj * ny) / m; w += (c.rx * dj * ny - c.ry * dj * nx) / I;
      const vt = (vx - w * c.ry) * tx + (vy + w * c.rx) * ty; let dt = -c.mt * vt; const jt0 = c.jt, lim = mu * c.jn; c.jt = clamp(jt0 + dt, -lim, lim); dt = c.jt - jt0;
      vx += (dt * tx) / m; vy += (dt * ty) / m; w += (c.rx * dt * ty - c.ry * dt * tx) / I;
    }
    // impacts: a corner that just arrived, hard enough for how sharp it is, breaks
    let breakAt = -1, bestU = 0;
    for (const c of cs) {
      touching[c.i] = true;
      if (!c.fresh) continue;
      const u = -c.vn0 / K;
      if (u > (P.hitMin ?? 60)) {
        events.push({ t: +t.toFixed(4), type: 'hit', u: +u.toFixed(1), n: count, x: 0.5 });
        const ns = Math.min(12, Math.floor(u / 90)); const wx = cx + c.rx, wy = cy + c.ry;
        for (let k = 0; k < ns; k++) { const an = fx.range(0, 1.2), s = fx.range(80, 320) * K; sparks.push({ x: wx, y: wy, vx: (-tx * Math.cos(an) + nx * Math.sin(an)) * s, vy: (-ty * Math.cos(an) + ny * Math.sin(an)) * s, age: 0, life: fx.range(0.15, 0.4), dim: 1 }); }
      }
      const ex = sharp(c.i), exMean = (2 * Math.PI) / V.length, stress = (u / exMean) * Math.pow(ex / exMean, P.sharpPow ?? 2);
      if (count < maxSides && stress > (P.minStress ?? 150) && (count < target(t) || stress > (P.bigStress ?? 4000)) && u > bestU && t - lastBreak > (P.minGap ?? 0.008)) { bestU = u; breakAt = c.i; }
    }
    cx += vx * h; cy += vy * h; a += w * h; t += h;
    if (Math.abs(w) < 0.5 && Math.hypot(vx, vy) < 90 * K) still += h; else still = 0;
    if (breakAt < 0 && still > (P.stallTime ?? 0.35) && count < maxSides) { let best = -1, far = -Infinity; for (const c of cs) { const al = c.rx * tx + c.ry * ty; if (al > far) { far = al; best = c.i; } } if (best >= 0) { breakAt = best; bestU = 80 * K; still = 0; } }
    if (breakAt >= 0) cut(breakAt, bestU * K);
  }

  return {
    get t() { return t; }, get count() { return count; }, get countAt() { return countAt; }, get climax() { return climax; },
    events, curves,
    finalClimax() { const ch = events.filter((q) => q.type === 'chip'); return ch.length ? ch[ch.length - 1].t : null; },
    step() {
      for (let i = 0; i < sub; i++) substep();
      const dtf = 1 / fps;
      for (const c of chips) { c.age += dtf; c.vy -= g * dtf; c.x += c.vx * dtf; c.y += c.vy * dtf; c.a += c.w * dtf; const d = c.x * nx + c.y * ny, r = 6 * K; if (d < r) { c.x += (r - d) * nx; c.y += (r - d) * ny; const vn = c.vx * nx + c.vy * ny; if (vn < 0) { c.vx -= 1.35 * vn * nx; c.vy -= 1.35 * vn * ny; c.vx *= 0.9; c.vy *= 0.9; c.w *= 0.8; } } }
      for (let i = chips.length - 1; i >= 0; i--) if (chips[i].age > chips[i].life) chips.splice(i, 1);
      for (const s of sparks) { s.age += dtf; s.vy -= g * 0.5 * dtf; s.x += s.vx * dtf; s.y += s.vy * dtf; }
      for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].age > sparks[i].life) sparks.splice(i, 1);
      const s = cx * tx + cy * ty; camS += (s - camS) * (P.camFollow ?? 0.35);
      const speed = Math.hypot(vx, vy) / K;
      curves.speed.push(+speed.toFixed(1)); curves.roll.push(+(Math.abs(w) * inradius() / K).toFixed(1));
    },
    debugShape() { return { V: V.map(([x, y]) => [+x.toFixed(1), +y.toFixed(1)]), a, w, m, I }; },
    checksum() { return `${cx.toFixed(6)}|${cy.toFixed(6)}|${a.toFixed(9)}|${w.toFixed(9)}|${count}|${t.toFixed(6)}`; },
    draw(ctx, { t: now }) {
      // camera: follow the distance along the ramp; the ramp stays put on screen
      const ox = W * (P.screenX ?? 0.5), oy = H * (P.screenY ?? 0.5);
      const camX = camS * tx + (R0 * 0.62) * nx, camY = camS * ty + (R0 * 0.62) * ny;
      const S = (x, y) => [ox + (x - camX), oy - (y - camY)];
      // parallax dots behind everything (they drift slower than the ramp, so speed reads)
      const par = P.parallax ?? 0.22, tile = 540 * K;
      ctx.fillStyle = rgba(pal.dots || '#ffffff', 0.07);
      for (let i = 0; i < 26; i++) {
        const bx = ((i * 197.3) % 1) * tile + (i % 5) * 113 * K, by = ((i * 71.9) % 1) * tile + Math.floor(i / 5) * 141 * K;
        const offX = -(camS * tx) * par, offY = (camS * ty) * par;
        for (let rx = -1; rx <= Math.ceil(W / tile); rx++) for (let ry = -1; ry <= Math.ceil(H / tile); ry++) {
          const X = ((bx + offX) % tile + tile) % tile + rx * tile, Y = ((by + offY) % tile + tile) % tile + ry * tile;
          ctx.beginPath(); ctx.arc(X, Y, (2 + (i % 4) * 2.5) * K, 0, Math.PI * 2); ctx.fill();
        }
      }
      // ramp slab
      const thick = (P.rampThick ?? 300) * K, far = Math.max(W, H) * 1.6, bev = (P.bevel ?? 22) * K;
      const p0 = S(camS * tx - far * tx, camS * ty - far * ty), p1 = S(camS * tx + far * tx, camS * ty + far * ty);
      const nsx = -nx, nsy = ny; // screen direction of -n (down into the slab)
      ctx.save();
      const top = hex(pal.rampTop || '#b7bde8'), face = hex(pal.ramp || '#454b7a');
      ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p1[0] + nsx * thick, p1[1] + nsy * thick); ctx.lineTo(p0[0] + nsx * thick, p0[1] + nsy * thick); ctx.closePath();
      const lg = ctx.createLinearGradient(p0[0], p0[1], p0[0] + nsx * thick, p0[1] + nsy * thick); lg.addColorStop(0, rgba(shade(face, 0.1))); lg.addColorStop(1, rgba(shade(face, -0.45))); ctx.fillStyle = lg; ctx.fill();
      // top bevel band
      ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p1[0] + nsx * bev, p1[1] + nsy * bev); ctx.lineTo(p0[0] + nsx * bev, p0[1] + nsy * bev); ctx.closePath();
      ctx.fillStyle = rgba(shade(top, -0.15)); ctx.fill();
      // seams that scroll with the ramp
      const seam = (P.seam ?? 380) * K, s0 = Math.floor((camS - far) / seam) * seam;
      ctx.lineWidth = 3 * K;
      for (let s = s0; s < camS + far; s += seam) { const q = S(s * tx, s * ty); ctx.strokeStyle = rgba(shade(face, -0.5), 0.9); ctx.beginPath(); ctx.moveTo(q[0] + nsx * bev, q[1] + nsy * bev); ctx.lineTo(q[0] + nsx * thick, q[1] + nsy * thick); ctx.stroke(); ctx.strokeStyle = rgba(shade(top, -0.45), 0.8); ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(q[0] + nsx * bev, q[1] + nsy * bev); ctx.stroke(); }
      ctx.strokeStyle = rgba(top); ctx.lineWidth = 5 * K; ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
      ctx.restore();      // chips
      const body = hex(pal.body || '#3fd6a0');
      for (const c of chips) { const k = clamp((c.life - c.age) / 0.5), [X, Y] = S(c.x, c.y); ctx.save(); ctx.translate(X, Y); ctx.rotate(-c.a); ctx.beginPath(); c.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, -y) : ctx.moveTo(x, -y))); ctx.closePath(); ctx.fillStyle = rgba(shade(body, 0.15), k); ctx.fill(); ctx.lineWidth = 2 * K; ctx.strokeStyle = rgba(shade(body, -0.35), k); ctx.stroke(); ctx.restore(); }
      // body
      const [X, Y] = S(cx, cy), ca = Math.cos(a), sa = Math.sin(a), rIn = inradius();
      ctx.save(); ctx.translate(X, Y);
      ctx.beginPath(); V.forEach(([lx, ly], i) => { const x = ca * lx - sa * ly, y = -(sa * lx + ca * ly); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath();
      const bg = ctx.createLinearGradient(-R0, -R0, R0, R0); bg.addColorStop(0, rgba(shade(body, 0.35))); bg.addColorStop(0.55, rgba(body)); bg.addColorStop(1, rgba(shade(body, -0.35)));
      ctx.fillStyle = bg; ctx.fill(); ctx.lineJoin = 'round'; ctx.lineWidth = 5 * K; ctx.strokeStyle = rgba(shade(body, -0.45)); ctx.stroke();
      // wheel face: ring, spokes (with motion blur when fast), hub
      const ink = hex(pal.ink || '#e9fff6'), ringR = rIn * 0.72;
      ctx.lineCap = 'round'; ctx.strokeStyle = rgba(ink, 0.85); ctx.lineWidth = 6 * K; ctx.beginPath(); ctx.arc(0, 0, ringR, 0, Math.PI * 2); ctx.stroke();
      const ghosts = Math.abs(w) > 6 ? 4 : 1;
      for (let gI = 0; gI < ghosts; gI++) {
        const ang = a - w * (gI / ghosts) * (1 / fps) * 0.8;
        ctx.strokeStyle = rgba(ink, gI ? 0.22 : 0.9); ctx.lineWidth = 7 * K;
        for (let k = 0; k < (P.spokes ?? 3); k++) { const an = ang + (k * 2 * Math.PI) / (P.spokes ?? 3) + Math.PI / 2; ctx.beginPath(); ctx.moveTo(Math.cos(an) * rIn * 0.16, -Math.sin(an) * rIn * 0.16); ctx.lineTo(Math.cos(an) * ringR, -Math.sin(an) * ringR); ctx.stroke(); }
      }
      ctx.fillStyle = rgba(ink); ctx.beginPath(); ctx.arc(0, 0, rIn * 0.13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgba(shade(body, -0.4)); ctx.beginPath(); ctx.arc(0, 0, rIn * 0.05, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // sparks
      const sc = hex(pal.spark || '#fff1b8');
      for (const s of sparks) { const k = 1 - s.age / s.life, [sx, sy] = S(s.x, s.y); ctx.fillStyle = rgba(sc, k * (s.dim ? 0.7 : 1)); ctx.beginPath(); ctx.arc(sx, sy, (s.dim ? 3 : 4.2) * K * (0.5 + 0.5 * k), 0, Math.PI * 2); ctx.fill(); }
    },
  };
}
