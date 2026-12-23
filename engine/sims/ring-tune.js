// ring-tune: a ball bounces round the inside of a ring. Every hit plays the next note of a tune and makes the ring a
// little smaller, so the next hit comes sooner and the tune speeds up by itself, from a few notes a second to a blur.
// Every hit turns the ball by the same angle (a mirror bounce in a round ring always does), so all the flights are
// equally long for their ring and the notes stay perfectly even: the tune is recognisable as soon as it is fast enough.
// The path is a hexagon that turns and shrinks, and the ball paints the corner it cuts off, so a whirl grows from the
// outside in. The camera moves in with the ring, slower than it shrinks. At rate[1] hits a second (climax) the ring
// pops, the camera pulls back over the whole whirl and the ball turns out to be a bumblebee.
import { RNG } from '../core/rng.js';
import { rgba, mix, clamp, lerp, gradient, ease, shade } from '../core/gfx.js';

const TAU = Math.PI * 2;
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {};
  const rng = RNG(preset.seed ?? 1);
  const K = Math.min(W, H) / 1080, cx = W * (P.centerX ?? 0.5), cy = H * (P.centerY ?? 0.466);
  const rb = (P.ball ?? 32) * K, A0 = (P.path ?? 418) * K; // A0: how far the ball's centre is from the middle at the first hit
  const [r0, r1] = P.rate || [4.4, 180], T = P.span ?? 26, tFirst = P.first ?? 0.12, dir = P.dir ?? rng.sign();

  // the timetable: every gap between two hits is q times the last one, from 1/r0 s down to exactly 1/r1 s
  const N = 2 + Math.max(8, Math.round(Math.log(r0 / r1) / Math.log(1 - 1 / (r0 * T)))), q = Math.pow(r0 / r1, 1 / (N - 2));
  const tHit = [tFirst]; for (let k = 1; k < N; k++) tHit.push(tHit[k - 1] + Math.pow(q, k - 1) / r0);
  const Tc = tHit[N - 1], tail = preset.tail ?? 4.6, rateOf = (k) => Math.min(r1, r0 / Math.pow(q, k));

  // the angle per hit: a sixth of a turn and a bit, so that every corner lands exactly on the side drawn one turn earlier
  const rad = (j) => A0 * Math.pow(q, j);
  let turn = P.turn ? P.turn * Math.PI / 180 : 0;
  if (!turn) {
    const f = (a) => { const bx = q * Math.cos(a) - 1, by = q * Math.sin(a), s = Math.pow(q, 6), px = s * Math.cos(6 * a) - 1, py = s * Math.sin(6 * a); return bx * py - by * px; };
    let lo = TAU / 6 + 1e-4, hi = TAU / 6 + 0.09; const sLo = Math.sign(f(lo)); for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (Math.sign(f(m)) === sLo) lo = m; else hi = m; } turn = (lo + hi) / 2;
  }
  // the first corner: unless sim.start says otherwise, so that the last flight heads to the right, the way the bee looks
  const last0 = Math.atan2(Math.sin(dir * turn * (N - 1)) - Math.sin(dir * turn * (N - 2)), Math.cos(dir * turn * (N - 1)) - Math.cos(dir * turn * (N - 2)));
  const phi0 = P.start != null ? P.start * Math.PI / 180 : -last0, ang = (j) => phi0 + dir * turn * j;
  const at = (j) => { const a = ang(j), r = rad(j); return [r * Math.cos(a), r * Math.sin(a)]; }; // corner j of the path, round (0, 0)

  // the ball at time tt: k = the last hit, u = how far it is towards the next one
  const last = (tt) => { let lo = -1, hi = N - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (tHit[m] <= tt + 1e-9) lo = m; else hi = m - 1; } return lo; };
  function ball(tt) {
    const k = Math.min(last(tt), N - 2), gap = k < 0 ? 1 / r0 : tHit[k + 1] - tHit[k], u = clamp(k < 0 ? 1 - (tFirst - tt) * r0 : (tt - tHit[k]) / gap);
    const r = rad(k + 1), a = ang(k), b = ang(k + 1), x0 = r * Math.cos(a), y0 = r * Math.sin(a), x1 = r * Math.cos(b), y1 = r * Math.sin(b);
    return { k, u, x: x0 + (x1 - x0) * u, y: y0 + (y1 - y0) * u, h: Math.atan2(y1 - y0, x1 - x0) };
  }
  const smoothA = (tt) => Math.max(rad(N - 1), A0 * clamp(1 - (tt - tFirst) / T)), zPow = P.zoom ?? 0.62;
  const zoomIn = (tt) => Math.pow((A0 + rb) / (smoothA(tt) + rb), zPow), zEnd = zoomIn(Tc), zFin = P.zoomEnd ?? 1.06;
  const zoom = (tt) => { if (tt < Tc) return zoomIn(tt); const m = ease.inOut((tt - Tc - 0.06) / 0.95); return Math.exp(lerp(Math.log(zEnd), Math.log(zFin), m)); };
  const beeAt = (tt) => { const g = tt - Tc, m = ease.inOut(g / 0.9); return [cx + m * 140 * K * Math.sin(1.75 * g), cy + m * (-10 + 50 * Math.sin(3.5 * g + 0.4)) * K, 0.2 * m * Math.cos(1.75 * g) - 0.06 * m]; };

  let t = 0, k = -1, count = rateOf(0), countAt = -9, climax = null, wingT = null;
  const events = [], curves = { rate: [] };
  const grad = gradient(pal.whirl || ['#ff8a00', '#ffb000', '#ffd23f', '#fff0a0']), arms = pal.arms || [1, 0, 1, 0, 1, 0], dark = pal.dark || '#1b1109';

  function whirl(ctx, tt, z) { // the painted corners, one per flight, plus the one being painted now
    const b = ball(tt), n = climax != null && tt >= Tc ? N - 1 : b.k + 1, lit = tt >= Tc ? clamp((tt - Tc) / 0.35) : 0;
    ctx.lineJoin = 'round';
    for (let j = 0; j <= n; j++) { // flight j - 1 -> j cuts off the corner j - 6
      if (j === n && tt >= Tc) break;
      const p = at(j - 1), c = at(j - 6), e = j < n ? at(j) : [b.x, b.y];
      const arm = ((j % 6) + 6) % 6, on = arms[arm], s = clamp(j / (N * 0.72)), base = on ? grad(s) : mix(dark, grad(s), 0.05), fresh = j === n ? 1 : Math.exp(-Math.max(0, tt - tHit[Math.min(N - 1, Math.max(0, j))]) * 5);
      const col = mix(shade(base, on ? -0.2 * (1 - lit) : 0), '#ffffff', (on ? 0.34 : 0.12) * fresh);
      ctx.fillStyle = rgba(col); ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(e[0], e[1]); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rgba(on ? shade(base, -0.55) : mix(dark, '#ffb000', 0.45), on ? 0.9 : 0.75); ctx.lineWidth = Math.max(1.2 / z, rad(j) * 0.0065); ctx.stroke();
    }
  }

  function comb(ctx, z, a) { // a faint honeycomb on the floor of the ring
    const s = 58 * K, w = Math.sqrt(3) * s; ctx.strokeStyle = rgba(pal.comb || '#ffcf5a', a); ctx.lineWidth = 2.4 * K / Math.sqrt(z); ctx.beginPath();
    for (let r = -6; r <= 6; r++) for (let c = -6; c <= 6; c++) {
      const x = c * w + (r & 1 ? w / 2 : 0), y = r * 1.5 * s; if (Math.hypot(x, y) > A0 + rb + s) continue;
      for (let i = 0; i < 3; i++) { const p = (i - 0.5) * TAU / 6, n = (i + 0.5) * TAU / 6; ctx.moveTo(x + s * Math.cos(p), y + s * Math.sin(p)); ctx.lineTo(x + s * Math.cos(n), y + s * Math.sin(n)); }
    }
    ctx.stroke();
  }

  function bug(ctx, x, y, r, a, { stripe = 1, wing = 0, face = 0, flap = 0 }) { // the ball, and everything it has to hide
    const ink = pal.ink || '#1a1208', yel = pal.ball || '#ffcc1f';
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    if (wing > 0) {
      ctx.save(); ctx.translate(-0.06 * r, -0.72 * r); ctx.scale(wing, wing);
      for (const [ang0, len, wd] of [[-2.5, 1.32, 0.56], [-1.72, 1.62, 0.7]]) for (const [f, al] of [[flap, 0.6], [-flap, 0.26]]) {
        ctx.save(); ctx.rotate(ang0 + 0.3 * f); ctx.beginPath(); ctx.ellipse(len * r * 0.52, 0, len * r * 0.54, wd * r * 0.5, 0, 0, TAU); ctx.fillStyle = `rgba(214,238,255,${al})`; ctx.fill(); ctx.strokeStyle = `rgba(255,255,255,${al + 0.2})`; ctx.lineWidth = 0.045 * r; ctx.stroke(); ctx.restore();
      }
      ctx.restore();
    }
    if (face > 0) {
      ctx.fillStyle = ink; ctx.beginPath(); ctx.moveTo(-0.9 * r, -0.2 * r); ctx.lineTo(-(0.9 + 0.42 * face) * r, 0.04 * r); ctx.lineTo(-0.9 * r, 0.24 * r); ctx.closePath(); ctx.fill();
      ctx.lineCap = 'round';
      for (const [col, wide] of [['#ffe9a8', 0.07], [ink, 0]]) for (const [ex, ey] of [[0.72, -1.42], [1.12, -1.2]]) { // feelers with a light edge, so they show on the dark arms too
        const qx = lerp(0.5, ex, face) * r, qy = lerp(-0.8, ey, face) * r; ctx.strokeStyle = ctx.fillStyle = col; ctx.lineWidth = (0.075 + wide) * r; ctx.beginPath(); ctx.moveTo(0.5 * r, -0.8 * r); ctx.quadraticCurveTo(0.5 * r, qy, qx, qy); ctx.stroke(); ctx.beginPath(); ctx.arc(qx, qy, (0.1 + wide / 2) * r * face, 0, TAU); ctx.fill();
      }
    }
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.clip();
    ctx.fillStyle = yel; ctx.fillRect(-r, -r, 2 * r, 2 * r);
    if (stripe > 0) { ctx.fillStyle = rgba(ink, stripe); ctx.fillRect(-0.78 * r, -r, 0.36 * r, 2 * r); ctx.fillRect(-0.12 * r, -r, 0.36 * r, 2 * r); }
    ctx.rotate(-a); const g = ctx.createRadialGradient(-0.36 * r, -0.42 * r, 0.05 * r, 0, 0, r); g.addColorStop(0, 'rgba(255,255,255,0.62)'); g.addColorStop(0.34, 'rgba(255,255,255,0.08)'); g.addColorStop(0.72, 'rgba(90,40,0,0)'); g.addColorStop(1, 'rgba(90,40,0,0.42)'); ctx.fillStyle = g; ctx.fillRect(-r, -r, 2 * r, 2 * r);
    ctx.restore();
    if (face > 0) {
      ctx.globalAlpha = face; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0.55 * r, -0.2 * r, 0.23 * r, 0, TAU); ctx.fill(); ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(0.61 * r, -0.18 * r, 0.125 * r, 0, TAU); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0.65 * r, -0.23 * r, 0.045 * r, 0, TAU); ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = 0.065 * r; ctx.beginPath(); ctx.arc(0.6 * r, 0.16 * r, 0.2 * r, 0.25, 2.3); ctx.stroke();
      ctx.fillStyle = 'rgba(255,110,70,0.5)'; ctx.beginPath(); ctx.arc(0.38 * r, 0.2 * r, 0.11 * r, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  return {
    get t() { return t; }, get count() { return count; }, get countAt() { return countAt; }, get climax() { return climax; }, get sub() { return k; },
    events, curves,
    info: () => ({ score: null, line: `${N} hits, ${r0} to ${r1} a second, turn ${(turn * 180 / Math.PI).toFixed(3)} deg, zoom ${zEnd.toFixed(2)}` }),
    step() {
      t += 1 / fps;
      while (k < N - 1 && tHit[k + 1] <= t + 1e-9) {
        k++; const th = tHit[k], r = rateOf(k), [px] = at(k), z = zoom(th); count = r; countAt = th;
        // v: how loud the note is (it fades while the hits blur), b: how loud the tap of the hit is (it grows into the buzz)
        events.push({ t: +th.toFixed(5), type: 'hit', n: k + 1, v: +clamp(1 - (r - (P.blur ?? 34)) / (P.blurOver ?? 46)).toFixed(3), b: +clamp(Math.pow(r / r1, P.buzzPow ?? 0.8)).toFixed(3), x: +clamp((cx + px * z) / W).toFixed(3) });
        if (k === N - 1) { climax = th; count = r1; events.push({ t: +th.toFixed(5), type: 'climax', n: N, x: 0.5 }); wingT = th + 0.28; }
      }
      while (wingT != null && wingT <= t + 1e-9 && wingT < Tc + tail) { // the bee flies on at the same beat, a little uneven
        const g = wingT - Tc; events.push({ t: +wingT.toFixed(5), type: 'wing', v: +(clamp((g - 0.28) / 0.3) * (0.78 + 0.22 * Math.sin(3.5 * g))).toFixed(3), x: +clamp(beeAt(wingT)[0] / W).toFixed(3) });
        wingT += 1 / (r1 * (1 + 0.055 * Math.sin(3.5 * g) + 0.02 * Math.sin(11 * g)));
      }
      curves.rate.push(climax == null ? +count.toFixed(2) : 0);
    },
    checksum() { const b = ball(t); return `${b.x.toFixed(5)}|${b.y.toFixed(5)}|${k}|${count.toFixed(6)}|${t.toFixed(5)}`; },
    draw(ctx) {
      const tt = t, z = zoom(tt), b = ball(tt), done = tt >= Tc, g = tt - Tc, r = done ? r1 : rateOf(Math.max(0, b.k)), fr = Math.round(tt * fps);
      const shake = done ? 16 * Math.exp(-g * 7) : 11 * clamp((r - 24) / 156), sx = (hash(fr, 1) - 0.5) * 2 * shake * K, sy = (hash(fr, 2) - 0.5) * 2 * shake * K;
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.save(); ctx.translate(cx + sx, cy + sy); ctx.scale(z, z); if (done) ctx.rotate(dir * 0.16 * g);
      // the ring now: it steps in behind the ball on every hit
      const kk = Math.max(-1, Math.min(b.k, N - 2)), gap = kk < 0 ? 1 : tHit[kk + 1] - tHit[kk], st = kk < 0 ? 1 : ease.out((tt - tHit[kk]) / Math.min(0.09, gap * 0.7)), R = lerp(rad(Math.max(0, kk)), rad(kk + 1), st) + rb;
      if (!done) { ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.clip(); ctx.fillStyle = rgba(pal.inside || '#0a0612', 0.72); ctx.fillRect(-R, -R, 2 * R, 2 * R); comb(ctx, z, 0.16); ctx.restore(); }
      whirl(ctx, tt, z);
      if (done) { ctx.fillStyle = rgba(pal.inside || '#0a0612'); ctx.beginPath(); for (let j = N - 6; j < N; j++) { const p = at(j); j === N - 6 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1]); } ctx.closePath(); ctx.fill(); }
      if (!done) {
        const px = 1 / z, wall = pal.ring || '#fff4cf', kick = Math.exp(-Math.max(0, b.k < 0 ? 9 : tt - tHit[b.k]) * 16);
        for (let j = Math.max(0, kk - 3); j <= kk; j++) { const age = tt - tHit[j], a = clamp(1 - age / 0.3); if (a > 0) { ctx.strokeStyle = rgba(wall, 0.34 * a); ctx.lineWidth = 4 * K * px; ctx.beginPath(); ctx.arc(0, 0, rad(j) + rb, 0, TAU); ctx.stroke(); } }
        ctx.strokeStyle = rgba(pal.glow || '#ffb000', 0.3 + 0.2 * kick); ctx.lineWidth = 30 * K * px; ctx.beginPath(); ctx.arc(0, 0, R + 4 * K * px, 0, TAU); ctx.stroke();
        ctx.strokeStyle = rgba(wall); ctx.lineWidth = (10 + 3 * kick) * K * px; ctx.beginPath(); ctx.arc(0, 0, R + 5 * K * px, 0, TAU); ctx.stroke();
        for (let j = Math.max(0, kk - 7); j <= kk; j++) { // the place of a hit lights up and throws a few sparks
          const age = tt - tHit[j], a = clamp(1 - age / 0.24), an = ang(j), rr = rad(j); if (a <= 0) continue;
          ctx.strokeStyle = rgba('#ffffff', a); ctx.lineWidth = (8 + 16 * a) * K * px; ctx.beginPath(); ctx.arc(0, 0, R + 5 * K * px, an - 0.3 * a, an + 0.3 * a); ctx.stroke();
          if (rateOf(j) < 26) for (let i = 0; i < 6; i++) { const sa = an + Math.PI + (hash(j, i) - 0.5) * 2.4, sp = (120 + 420 * hash(j, i + 20)) * K * px, d = sp * (1 - Math.exp(-age * 5)) / 3, ex = (rr + rb) * Math.cos(an) + Math.cos(sa) * d, ey = (rr + rb) * Math.sin(an) + Math.sin(sa) * d; ctx.fillStyle = rgba(hash(j, i + 40) > 0.5 ? '#ffffff' : '#ffd23f', a); ctx.beginPath(); ctx.arc(ex, ey, (5.5 - 2.5 * (1 - a)) * K * px, 0, TAU); ctx.fill(); }
        }
        // the tail: soft dots back along the path, so it bends round every hit without a seam
        const len = Math.min(P.tail ?? 0.17, 7 / r), v = 2 * rad(1) * Math.sin(turn / 2) * r0, dt = 6 * K / v, tail0 = mix(pal.ball || '#ffcc1f', '#ffffff', 0.4);
        for (let s = Math.floor(len / dt); s > 0; s--) { const back = tt - s * dt; if (back < tFirst - 1 / r0) continue; const p = ball(back), f = 1 - s * dt / len; ctx.fillStyle = rgba(tail0, 0.1); ctx.beginPath(); ctx.arc(p.x, p.y, rb * (0.16 + 0.74 * f), 0, TAU); ctx.fill(); }
        ctx.fillStyle = rgba(pal.glow || '#ffb000', 0.35); ctx.beginPath(); ctx.arc(b.x, b.y, rb * 1.5, 0, TAU); ctx.fill();
        const s0 = P.stripes || [9, 19]; bug(ctx, b.x, b.y, rb, b.h, { stripe: 0.08 + 0.92 * clamp((tt - s0[0]) / (s0[1] - s0[0])) });
      }
      ctx.restore();
      // a dark veil behind the words while the whirl fills the screen
      const veil = clamp((z * A0 - 470 * K) / (330 * K)) * 0.8;
      if (veil > 0.01) {
        let v = ctx.createLinearGradient(0, 0, 0, H * 0.3); v.addColorStop(0, rgba('#07040c', veil)); v.addColorStop(0.55, rgba('#07040c', veil * 0.85)); v.addColorStop(1, rgba('#07040c', 0)); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H * 0.3);
        v = ctx.createLinearGradient(0, H * 0.66, 0, H); v.addColorStop(0, rgba('#07040c', 0)); v.addColorStop(0.2, rgba('#07040c', veil * 0.85)); v.addColorStop(1, rgba('#07040c', veil)); ctx.fillStyle = v; ctx.fillRect(0, H * 0.66, W, H * 0.34);
      }
      if (done) {
        const R1 = (rad(N - 1) + rb) * zEnd;
        if (g < 0.8) { const m = g / 0.8; ctx.strokeStyle = rgba('#fff4cf', 0.95 * (1 - m)); ctx.lineWidth = 26 * K * (1 - m) + 1; ctx.beginPath(); ctx.arc(cx, cy, R1 + 900 * K * ease.out(m), 0, TAU); ctx.stroke(); }
        for (let i = 0; i < 90; i++) { const a = hash(i, 7) * TAU, life = 0.7 + 0.9 * hash(i, 9), m = g / life; if (m >= 1) continue; const d = R1 * 0.8 + (260 + 620 * hash(i, 8)) * K * (1 - Math.exp(-g * 3)), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d + 380 * K * g * g; ctx.fillStyle = rgba(grad(hash(i, 5)), 1 - m); ctx.beginPath(); ctx.arc(x, y, (4 + 9 * hash(i, 6)) * K * (1 - 0.5 * m), 0, TAU); ctx.fill(); }
        const [x, y, tilt] = beeAt(tt), end = ball(Tc - 1e-6), m = ease.inOut(g / 0.6), px = cx + end.x * zEnd, py = cy + end.y * zEnd, h0 = Math.atan2(Math.sin(end.h), Math.cos(end.h));
        const bx = lerp(px, x, m), by = lerp(py, y, m), br = lerp(rb * zEnd, (P.beeSize ?? 122) * K, m) * (1 + 0.16 * Math.exp(-g * 6) * Math.sin(g * 26));
        const gl = ctx.createRadialGradient(bx, by, br * 0.6, bx, by, br * 2.6); gl.addColorStop(0, rgba('#0a0612', 0.62)); gl.addColorStop(1, rgba('#0a0612', 0)); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(bx, by, br * 2.6, 0, TAU); ctx.fill();
        bug(ctx, bx, by, br, lerp(h0, 0, m) + tilt, { stripe: 1, wing: ease.back((g - 0.22) / 0.4), face: clamp((g - 0.3) / 0.25), flap: fr % 2 ? 1 : -1 });
        if (g < 0.32) { ctx.fillStyle = rgba('#fff8e0', 0.7 * (1 - g / 0.32)); ctx.fillRect(0, 0, W, H); }
      }
      ctx.restore();
    },
  };
}
