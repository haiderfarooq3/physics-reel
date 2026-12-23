// light-speed: one pulse of light at its real speed. It races round the Earth, goes to the Moon and back, then leaves for the Sun.
// Nothing is sped up or slowed down: the pulse is always at (speed of light) x (time since it left), only the camera moves.
// Every travel time follows from the distances and the speed in the preset (km and km/s). The Earth, the Moon and the way between
// them are drawn to scale. The Sun is not, and the screen says so. One note of the tune = one lap of light round the Earth.
import { RNG } from '../core/rng.js';
import { rgba, mix, clamp, lerp, ease, canvas, shade, roundRect, extruded } from '../core/gfx.js';
import { LAND } from './world-jars.js';

const TAU = Math.PI * 2, smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); }, comma = (n) => Math.round(n).toLocaleString('en-US');
const clock = (s, d = 1) => { const p = 10 ** d, v = Math.floor(s * p + 1e-6) / p, m = Math.floor(v / 60 + 1e-9); return `${m}:${(v - m * 60).toFixed(d).padStart(d ? 3 + d : 2, '0')}`; };
const LIGHT = [-0.34, 0.42, 0.84]; // where the light on the balls comes from: down the screen, that is where the Sun will be

// ---------- pictures, painted once ----------
function noise(seed) { // smooth noise in 3D, so a pattern on a ball has no seam
  const r = RNG(seed), p = Array.from({ length: 256 }, (_, i) => i), V = Float32Array.from(p, () => r()); for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  const Q = Uint8Array.from({ length: 512 }, (_, i) => p[i & 255]), f = (t) => t * t * (3 - 2 * t);
  const one = (x, y, z) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = f(x - X), v = f(y - Y), w = f(z - Z), h = (i, j, k) => V[Q[Q[Q[(X + i) & 255] + ((Y + j) & 255)] + ((Z + k) & 255)]];
    return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), u), lerp(h(0, 1, 0), h(1, 1, 0), u), v), lerp(lerp(h(0, 0, 1), h(1, 0, 1), u), lerp(h(0, 1, 1), h(1, 1, 1), u), v), w);
  };
  return (x, y, z, n = 4) => { let s = 0, a = 1, t = 0; for (let i = 0; i < n; i++) { s += a * one(x, y, z); t += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 3.7; z = z * 2.03 + 9.2; } return s / t; };
}
function ball(q, paint) { // a lit ball of q px radius; paint(x, y, z) -> [r, g, b, shine]
  const n = q * 2, out = canvas(n, n), o = out.getContext('2d'), img = o.createImageData(n, n), D = img.data, ll = Math.hypot(...LIGHT), [lx, ly, lz] = LIGHT.map((v) => v / ll), hl = Math.hypot(lx, ly, lz + 1);
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 4) {
    const a = (i + 0.5 - q) / q, b = (j + 0.5 - q) / q, d = a * a + b * b, cov = clamp((1 - Math.sqrt(d)) * q + 0.5); if (cov <= 0) continue;
    const z = Math.sqrt(Math.max(0, 1 - d)), nl = a * lx + b * ly + z * lz, [r, g, bl, sh, air] = paint(a, b, z), lum = 0.09 + 1.12 * Math.pow(Math.max(0, nl), 0.85), sp = sh * 150 * Math.pow(Math.max(0, (a * lx + b * ly + z * (lz + 1)) / hl), 46), rim = air * Math.pow(1 - z, 2.4) * (0.3 + 0.9 * smooth((nl + 0.35) / 0.8));
    D[k] = r * lum + sp + 70 * rim; D[k + 1] = g * lum + sp + 150 * rim; D[k + 2] = bl * lum + sp + 255 * rim; D[k + 3] = 255 * cov;
  }
  o.putImageData(img, 0, 0); const mips = [out]; while (mips[mips.length - 1].width > 16) { const s = mips[mips.length - 1], m = canvas(s.width / 2, s.height / 2); m.getContext('2d').drawImage(s, 0, 0, m.width, m.height); mips.push(m); }
  return { q, put(ctx, x, y, r) { let m = mips[0]; for (const s of mips) if (s.width >= r * 2) m = s; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(m, x - r, y - r, 2 * r, 2 * r); } };
}
function paintEarth(q, seed, lon, lat) {
  const w = 2880, h = 1440, g = w / 360, flat = canvas(w, h), x = flat.getContext('2d', { willReadFrequently: true }), land = canvas(w, h), l = land.getContext('2d'), at = ([lo, la]) => [(lo + 180) * g, (90 - la) * g], N = noise(seed);
  l.fillStyle = '#5b9e45'; for (const p of LAND) { l.beginPath(); p.forEach((k, i) => (i ? l.lineTo(...at(k)) : l.moveTo(...at(k)))); l.closePath(); l.fill(); } l.globalCompositeOperation = 'source-atop';
  const spots = (col, px, list) => { l.save(); l.filter = `blur(${px * 2}px)`; l.fillStyle = col; for (const [lo, la, a, b] of list) { l.beginPath(); l.ellipse(...at([lo, la]), a * g, b * g, 0, 0, TAU); l.fill(); } l.restore(); };
  spots('#2c7a3c', 9, [[-60, -5, 13, 9], [20, 0, 12, 7], [105, 15, 9, 8], [113, 0, 7, 6], [140, -5, 9, 5], [100, 60, 50, 5], [-95, 54, 30, 5], [-83, 36, 8, 8], [30, 58, 18, 5], [10, 49, 14, 5]]);
  spots('#dcb877', 8, [[3, 23.5, 22, 8.5], [26, 22.5, 11, 8.5], [47, 23, 10, 8.5], [57, 32, 7, 5], [63, 41, 10, 4], [103, 41, 13, 4], [80, 39, 7, 3], [132, -25, 14, 7.5], [-111, 34, 7, 6], [21, -24, 7, 6], [46, 6, 4, 4], [-69, -22, 2.5, 7], [-68, -45, 3, 6]]);
  spots('#f3f9ff', 6, [[-42, 73, 14, 13], [-90, 80, 30, 5], [100, 77, 60, 4], [0, -82, 180, 12]]);
  const s = x.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#9ccbee'); s.addColorStop(0.1, '#2f78c4'); s.addColorStop(0.3, '#0f4a9e'); s.addColorStop(0.5, '#1560b8'); s.addColorStop(0.75, '#0d4391'); s.addColorStop(0.93, '#5a9ad2'); s.addColorStop(1, '#f2f8ff'); x.fillStyle = s; x.fillRect(0, 0, w, h);
  x.save(); x.filter = 'blur(16px) hue-rotate(80deg) brightness(1.25)'; x.globalAlpha = 0.45; x.drawImage(land, 0, 0); x.restore(); x.drawImage(land, 0, 0);
  const T = x.getImageData(0, 0, w, h).data, ct = Math.cos((lat * Math.PI) / 180), st = Math.sin((lat * Math.PI) / 180), deg = 180 / Math.PI;
  return ball(q, (a, b, z) => {
    const la = Math.asin(clamp(-b * ct + z * st, -1, 1)), lo = Math.atan2(a, z * ct + b * st) + lon / deg, X = Math.cos(la) * Math.cos(lo), Y = Math.cos(la) * Math.sin(lo), Z = Math.sin(la);
    const w1 = N(X * 8 + 5, Y * 8, Z * 8, 4) - 0.5, w2 = N(X * 8 + 40, Y * 8 + 11, Z * 8, 4) - 0.5; // the coast points are far apart: a little noise makes them ragged
    const u = ((((lo * deg + 180 + w1 * 7) % 360) + 360) % 360) * g, v = clamp((90 - la * deg + w2 * 7) * g, 0, h - 2), u0 = Math.floor(u), v0 = Math.floor(v), fu = u - u0, fv = v - v0, px = (i, j) => (((v0 + j) * w + ((u0 + i) % w)) * 4), A = px(0, 0), B = px(1, 0), C = px(0, 1), E = px(1, 1), tex = (k) => lerp(lerp(T[A + k], T[B + k], fu), lerp(T[C + k], T[E + k], fu), fv);
    let r = tex(0), gr = tex(1), bl = tex(2); const water = bl > r * 1.25 ? 1 : 0, dt = 0.84 + 0.34 * N(X * 19, Y * 19 + 50, Z * 19, 3); if (!water) { r *= dt; gr *= dt; bl *= dt; }
    const cl = 0.9 * smooth((N(X * 2.7 + w1 * 2.2, Y * 2.7 + w2 * 2.2 + 8, Z * 4.6, 5) - 0.515) / 0.15) + 0.3 * smooth((N(X * 7 + 30, Y * 7, Z * 12, 4) - 0.56) / 0.14), cc = clamp(cl);
    return [lerp(r, 246, cc), lerp(gr, 249, cc), lerp(bl, 255, cc), water * (1 - cc), 1];
  });
}
const paintMoon = (q, seed) => { const N = noise(seed); return ball(q, (a, b, z) => { const m = smooth((N(a * 2 + 9, b * 2 + 4, z * 2, 4) - 0.47) / 0.12), v = lerp(214, 138, m) * (0.86 + 0.28 * N(a * 9, b * 9, z * 9, 3)); return [v, v * 0.99, v * 0.965, 0, 0]; }); };
function paintSun(q, seed) {
  const n = q * 2, out = canvas(n, n), o = out.getContext('2d'), img = o.createImageData(n, n), D = img.data, N = noise(seed), rim = [226, 84, 12], body = [250, 150, 28], hot = [255, 214, 96];
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 4) { const a = (i + 0.5 - q) / q, b = (j + 0.5 - q) / q, d = Math.hypot(a, b), cov = clamp((1 - d) * q + 0.5); if (cov <= 0) continue; const mu = Math.sqrt(Math.max(0, 1 - d * d)), v = clamp(mu * 0.95 + (N(a * 9, b * 9, mu * 9, 4) - 0.5) * 0.75 + 0.1), c = v < 0.5 ? mix(rim, body, v * 2) : mix(body, hot, v * 2 - 1); D[k] = c[0]; D[k + 1] = c[1]; D[k + 2] = c[2]; D[k + 3] = 255 * cov; }
  o.putImageData(img, 0, 0); return out;
}
const soft = (r, stops) => { const c = canvas(r * 2, r * 2), x = c.getContext('2d'), g = x.createRadialGradient(r, r, 0, r, r, r); for (const [o, col, a] of stops) g.addColorStop(o, rgba(col, a)); x.fillStyle = g; x.fillRect(0, 0, r * 2, r * 2); return c; };

export function create({ preset, W, fps }) {
  const P = preset.sim || {}, pal = { ray: '#4db4ff', sun: '#ffbe2e', accent: '#ffd23f', soft: '#a9dcff', ...(preset.palette || {}) }, K = W / 1080, seed = preset.seed ?? 1;
  const { c, earthRadius: R, moonRadius: Rm, moonDistance: D, sunDistance: AU } = P;

  // ---------- the times, all from km and km/s ----------
  const lap = (TAU * R) / c, bar = 16 * lap, tm = D / c, ts = AU / c, legs = 2 * (P.trips ?? 2), T1 = P.laps * lap, T3 = T1 + legs * tm, end = P.tune.length * bar, Tc = P.land * bar, home = P.home * bar;
  const years = AU / P.car / 24 / 365.25, days = AU / P.probe / 24, between = D / (2 * R);

  // ---------- the camera: where the Earth is, px per km, how big the Earth is drawn ----------
  const A = P.near || { x: 540, y: 770, r: 290 }, B = P.far || { x: 140, y: 470, d: 1270, turn: 37 }, icon = P.icon ?? 42, sunY = P.sunY ?? 1400;
  const s1 = A.r / R, s2 = B.d / D, s3 = (sunY - B.y - icon) / AU, z1 = [T1 - 0.55, T1 + 0.42], z2 = [T3 - 0.05, T3 + 1.7], z3 = [home, home + 0.92], part = (t, z) => smooth((t - z[0]) / (z[1] - z[0])), zoom = (a, b, p) => Math.exp(lerp(Math.log(a), Math.log(b), p));
  const cam = (t) => {
    if (t < z2[0]) { const p = part(t, z1), s = zoom(s1, s2, p); return { x: lerp(A.x, B.x, p), y: lerp(A.y, B.y, p), s, r: R * s }; }
    if (t < z3[0]) { const s = zoom(s2, s3, part(t, z2)); return { x: B.x, y: B.y, s, r: lerp(R * s, icon, smooth((t - T3 - 0.35) / 0.8)) }; }
    const p = part(t, z3); return { x: lerp(B.x, A.x, p), y: lerp(B.y, A.y, p), s: zoom(s3, s1, p), r: zoom(icon, A.r, p) };
  };
  // the way to the Moon may run slantwise (`far.turn` degrees): the camera tilts while it pulls out and is upright again for the Sun
  const TURN = ((B.turn ?? 0) * Math.PI) / 180, tilt = (t) => (TURN ? TURN * part(t, z1) * (1 - smooth((t - T3) / 0.9)) : 0), along = (C, d, side, t) => { const q = tilt(t); return [C.x + d * Math.sin(q) + side * Math.cos(q), C.y + d * Math.cos(q) - side * Math.sin(q)]; };
  // the pulse at time u, seen through camera C
  const at = (u, C) => {
    if (u <= T1) { const a = (TAU * u) / lap; return [C.x + C.s * R * Math.cos(a), C.y + C.s * R * Math.sin(a)]; }
    if (u <= T3) { const q = (u - T1) / tm, k = Math.min(legs - 1, Math.floor(q)), f = q - k, d = (k % 2 ? 1 - f : f) * D; return [C.x + (k ? 0 : C.s * R * (1 - f)), C.y + C.s * clamp(d, k ? R : 0, D - Rm)]; }
    return [C.x, C.y + C.r + C.s * c * (u - T3)];
  };

  // ---------- the tune: one note per lap ----------
  const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, hz = (n) => { const m = /^([A-G])([#b]?)(\d)$/.exec(n); return 440 * 2 ** ((STEP[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1) - 69) / 12); };
  const tune = P.tune.map((b) => b.split(' ').map(hz)), FIG = [0, 1, 2, 3, 4, 2, 3, 4], ACC = [1, 0.6, 0.66, 0.74, 0.9, 0.62, 0.7, 0.8], loud = (t) => (t < T3 ? 1 : t < Tc - bar ? 0.72 : t < Tc ? lerp(0.72, 1, (t - Tc + bar) / bar) : 1);
  const events = [], curves = { zoom: [] }, px = (x) => +(x / 1080).toFixed(4); let t = 0, nLap = 0, nMark = 0, climax = null;
  const hits = Array.from({ length: legs }, (_, k) => ({ t: T1 + (k + 1) * tm, moon: k % 2 === 0 })), ghosts = Array.from({ length: Math.floor(between - 0.5) }, (_, k) => ({ k: k + 1, t: T1 + 2 * tm + ((k + 1) * 2 * R) / c }));
  const marks = [...hits.map((h) => [h.t, h.moon ? 'moon' : 'earth', { x: px(B.x) }]), ...ghosts.map((g) => [g.t, 'ghost', { x: px(B.x), f: 1 + g.k / 40 }]), ...P.say.map((q) => [q[0] * bar, 'say', { x: 0.5 }])].sort((a, b) => a[0] - b[0]);
  const push = (u, type, o) => events.push({ t: u, type, ...o });

  // ---------- pictures ----------
  let art = null; const G = () => (art = art || { earth: paintEarth(A.r + 6, seed * 13 + 5, P.view?.[0] ?? 20, P.view?.[1] ?? 14), moon: paintMoon(48, seed + 3), sun: paintSun(330, seed + 9), glow: soft(64, [[0, pal.ray, 0.95], [0.22, pal.ray, 0.5], [0.55, pal.ray, 0.14], [1, pal.ray, 0]]), core: soft(32, [[0, '#ffffff', 1], [0.42, '#f2fbff', 0.95], [0.7, '#cfeeff', 0.35], [1, '#9fdcff', 0]]), gold: soft(64, [[0, pal.sun, 0.95], [0.22, pal.sun, 0.5], [0.55, pal.sun, 0.14], [1, pal.sun, 0]]) });
  const puff = (ctx, pic, x, y, r, a) => { if (a <= 0) return; ctx.globalAlpha = clamp(a); ctx.drawImage(pic, x - r, y - r, 2 * r, 2 * r); };
  // the pulse: a bright head with a tail over where it has just been
  function comet(ctx, now, C, size = 1) {
    const g = G(), fast = now < T1 + 0.1, span = fast ? 0.17 : 0.26, tau = fast ? 0.05 : 0.08, n = Math.round(clamp((C.s * c * span) / 3, 70, 640)); ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = n; i >= 1; i--) { const u = now - (span * i) / n; if (u < 0 || u > T3) continue; const [x, y] = at(u, C), [x2, y2] = at(Math.min(now, u + span / n), C), step = Math.hypot(x2 - x, y2 - y), a = Math.exp(-Math.max(0, now - u - 1 / 60) / tau), r1 = 34 * size * (0.4 + 0.6 * a), r2 = 11 * size * (0.35 + 0.65 * a); puff(ctx, g.glow, x, y, r1, (a * step) / 17); puff(ctx, g.core, x, y, r2, (a * step) / 5); }
    const [x, y] = at(now, C); puff(ctx, g.glow, x, y, 78 * size, 0.95); puff(ctx, g.core, x, y, 21 * size, 1); ctx.restore();
  }
  const ringAt = (ctx, x, y, u, col, big = 150) => { if (u < 0 || u > 1) return; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (1 - u) ** 1.6; ctx.strokeStyle = rgba(col); ctx.lineWidth = 9 * (1 - u) + 1; ctx.beginPath(); ctx.arc(x, y, 10 + big * ease.out(u), 0, TAU); ctx.stroke(); ctx.restore(); };

  // ---------- the round window: a magnifier on the line, or something slower on its way to the Sun ----------
  const Z = { x: 600, y: 790, r: 230, z: 28, ...(P.lens || {}) }, LS = c * s3 * Z.z, rest = (Z.r - 56) / LS, win = P.window.map(([a, b, what]) => ({ a: a * bar, b: b * bar, what }));
  const shown = (now) => win.find((w) => now >= w.a && now < w.b), middle = (now, w) => (w.what === 'ours' ? now - T3 : rest);
  const open = (now) => { const a = win[0].a, b = win[win.length - 1].b; return now < a || now > b ? 0 : Math.min(ease.back((now - a) / 0.36), smooth((b - now) / 0.2)); };
  const stars = (() => { const r = RNG(seed + 77); return Array.from({ length: 46 }, () => [r.range(-1, 1), r.range(-1, 1), r.range(0.8, 2.2), r.range(0.2, 0.8)]); })();
  function view(ctx, now, w) { // inside the window, (0, 0) = its middle
    const g = G(), r = Z.r, bg = ctx.createLinearGradient(0, -r, 0, r); bg.addColorStop(0, '#0a1540'); bg.addColorStop(1, '#050a22'); ctx.fillStyle = bg; ctx.fillRect(-r, -r, 2 * r, 2 * r);
    if (w.what === 'car' || w.what === 'probe') {
      const u = now - w.a, v = w.what === 'car' ? 260 : 900; for (const [a, b, q, al] of stars) { const x = ((((a + 1) * r - u * v * (w.what === 'car' ? 0.04 : 1) * (0.4 + q / 3)) % (2 * r)) + 2 * r) % (2 * r) - r; ctx.globalAlpha = al; ctx.fillStyle = '#ffffff'; ctx.fillRect(x, b * r, w.what === 'car' ? q : 26 * q, q); } ctx.globalAlpha = 1;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; puff(ctx, g.gold, r * 0.86, -r * 0.42, 210, 0.75); ctx.restore(); ctx.globalAlpha = 1; ctx.drawImage(g.sun, r * 0.86 - 44, -r * 0.42 - 44, 88, 88); return (w.what === 'car' ? car : probe)(ctx, u);
    }
    for (const [a, b, q, al] of stars) { ctx.globalAlpha = al * 0.7; ctx.fillStyle = '#ffffff'; ctx.fillRect(a * r, b * r, q, q); } ctx.globalAlpha = 1;
    const mid = middle(now, w), y = (s) => (s - mid) * LS, er = icon * Z.z, y0 = y(0);
    ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(190,220,255,0.35)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, Math.max(-r, y0)); ctx.lineTo(0, r); ctx.stroke();
    if (y0 > -r) { // the edge of the Earth
      const ag = ctx.createRadialGradient(0, y0 - er, er, 0, y0 - er, er + 42); ag.addColorStop(0, rgba('#6fc4ff', 0.75)); ag.addColorStop(0.3, rgba('#4aa4ff', 0.3)); ag.addColorStop(1, rgba('#4aa4ff', 0)); ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(0, y0 - er, er + 42, 0, TAU); ctx.fill();
      const eg = ctx.createLinearGradient(0, -r, 0, y0); eg.addColorStop(0, '#0f4a9e'); eg.addColorStop(1, '#3fa0f2'); ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(0, y0 - er, er, 0, TAU); ctx.fill();
      const lit = now >= Tc && w.what === 'sunlight' ? Math.exp(-(now - Tc) * 1.6) : 0; if (lit > 0.01) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; puff(ctx, g.gold, 0, y0, 260, lit); ctx.restore(); ctx.globalAlpha = 1; }
      // the Moon's distance, as an arc round the Earth
      ctx.save(); ctx.setLineDash([9, 8]); ctx.strokeStyle = 'rgba(214,224,245,0.75)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, y0 - er, er + tm * LS, 0.2 * Math.PI, 0.8 * Math.PI); if (w.what === 'moving') ctx.stroke(); ctx.restore(); if (w.what === 'moving') g.moon.put(ctx, 62, y(tm) - 2, 14);
    }
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.font = '600 27px Rubik';
    const S = now - T3; for (let k = Math.max(1, Math.ceil(mid - r / LS)); y(k) < r + 20; k++) { const hot = w.what !== 'sunlight' && S >= k ? Math.exp(-(S - k) * 3) : 0; ctx.strokeStyle = rgba(mix('#a9c4ee', '#ffffff', hot), 0.55 + 0.45 * hot); ctx.lineWidth = 3 + 3 * hot; ctx.beginPath(); ctx.moveTo(-11 - 8 * hot, y(k)); ctx.lineTo(11 + 8 * hot, y(k)); ctx.stroke(); if (k !== 1 && w.what !== 'sunlight') { ctx.fillStyle = rgba(mix('#a9c4ee', '#ffffff', hot), 0.75 + 0.25 * hot); ctx.fillText(`${k} s`, -28, y(k) + 1); } }
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const spot = (s, dir, pic) => { for (let i = 26; i > 0; i--) { const u = i / 26; puff(ctx, pic, 0, y(s) - dir * u * 86, 30 * (1 - 0.6 * u), 0.26 * (1 - u)); } puff(ctx, pic, 0, y(s), 66, 1); puff(ctx, g.core, 0, y(s), 19, 1); };
    if (w.what === 'sunlight') { if (now < Tc) spot(Tc - now, -1, g.gold); } else spot(S, 1, g.glow);
    ctx.restore(); ctx.globalAlpha = 1; if (w.what === 'sunlight') for (const k of [0, 0.16, 0.34]) ringAt(ctx, 0, y0, (now - Tc - k) / 0.9, pal.sun, 230);
  }
  function car(ctx, u) {
    const r = Z.r, y = 92, off = (u * 760) % 110; ctx.fillStyle = '#1c2446'; ctx.fillRect(-r, y, 2 * r, r); ctx.fillStyle = '#39457a'; ctx.fillRect(-r, y, 2 * r, 5); ctx.fillStyle = pal.accent; for (let x = -r - off; x < r; x += 110) ctx.fillRect(x, y + 44, 58, 9);
    ctx.save(); ctx.translate(-18, 24 + Math.abs(Math.sin(u * 17)) * -2.4); const beam = ctx.createLinearGradient(110, 0, 250, 0); beam.addColorStop(0, 'rgba(255,240,170,0.5)'); beam.addColorStop(1, 'rgba(255,240,170,0)'); ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(108, 24); ctx.lineTo(250, 4); ctx.lineTo(250, 74); ctx.lineTo(108, 40); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d93c4c'; ctx.beginPath(); ctx.moveTo(-68, 12); ctx.lineTo(-44, -36); ctx.quadraticCurveTo(-40, -42, -32, -42); ctx.lineTo(28, -42); ctx.quadraticCurveTo(36, -42, 41, -36); ctx.lineTo(74, 12); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#ff5f6d'; roundRect(ctx, -116, 6, 232, 56, 20); ctx.fill(); ctx.fillStyle = '#ffffff33'; roundRect(ctx, -108, 11, 216, 9, 4); ctx.fill();
    ctx.fillStyle = '#c4ebff'; ctx.beginPath(); ctx.moveTo(-50, 8); ctx.lineTo(-33, -31); ctx.lineTo(-6, -31); ctx.lineTo(-6, 8); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(6, 8); ctx.lineTo(6, -31); ctx.lineTo(28, -31); ctx.lineTo(54, 8); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#fff0a8'; roundRect(ctx, 100, 22, 16, 18, 6); ctx.fill(); ctx.fillStyle = '#8e1f30'; roundRect(ctx, -117, 22, 10, 18, 4); ctx.fill();
    for (const x of [-66, 66]) { ctx.save(); ctx.translate(x, 62); ctx.fillStyle = '#0b1024'; ctx.beginPath(); ctx.arc(0, 0, 29, 0, TAU); ctx.fill(); ctx.fillStyle = '#c9d3ee'; ctx.beginPath(); ctx.arc(0, 0, 15, 0, TAU); ctx.fill(); ctx.rotate(u * 26); ctx.fillStyle = '#5b678f'; for (let i = 0; i < 5; i++) { ctx.rotate(TAU / 5); ctx.fillRect(-2, 4, 4, 10); } ctx.restore(); } ctx.restore();
  }
  function probe(ctx, u) { // a heat shield in front, the craft in its shadow
    ctx.save(); ctx.translate(-26 + Math.sin(u * 2.4) * 5, 6 + Math.sin(u * 1.7) * 5); ctx.rotate(-0.2); const tr = ctx.createLinearGradient(-230, 0, -40, 0); tr.addColorStop(0, 'rgba(140,200,255,0)'); tr.addColorStop(1, 'rgba(140,200,255,0.34)'); ctx.fillStyle = tr; ctx.fillRect(-230, -40, 190, 80);
    for (const s of [-1, 1]) { ctx.save(); ctx.scale(1, s); ctx.strokeStyle = '#aeb9d8'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-14, 30); ctx.lineTo(-30, 62); ctx.stroke(); ctx.translate(-34, 62); ctx.rotate(0.3); ctx.fillStyle = '#234a9c'; roundRect(ctx, -22, 0, 44, 70, 5); ctx.fill(); ctx.strokeStyle = '#7fb2ff'; ctx.lineWidth = 2.5; for (const q of [0, 17.5, 35, 52.5, 70]) { ctx.beginPath(); ctx.moveTo(-22, q); ctx.lineTo(22, q); ctx.stroke(); } ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 70); ctx.stroke(); ctx.restore(); }
    ctx.strokeStyle = '#c5cfe8'; ctx.lineWidth = 6; ctx.lineCap = 'round'; for (const [a, b, d, e] of [[28, -28, 84, -62], [28, 28, 84, 62], [28, -10, 84, 24], [28, 10, 84, -24], [-52, 0, -104, 0]]) { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(d, e); ctx.stroke(); }
    const bg = ctx.createLinearGradient(0, -36, 0, 36); bg.addColorStop(0, '#e9c46a'); bg.addColorStop(0.5, '#c9973a'); bg.addColorStop(1, '#8a6220'); ctx.fillStyle = bg; roundRect(ctx, -54, -36, 86, 72, 12); ctx.fill(); ctx.fillStyle = '#ffffff44'; ctx.fillRect(-42, -26, 14, 52); ctx.fillStyle = '#dfe6f8'; ctx.beginPath(); ctx.arc(-106, 0, 8, 0, TAU); ctx.fill();
    ctx.save(); ctx.shadowColor = '#ff9a2e'; ctx.shadowBlur = 34; ctx.fillStyle = '#fff6e6'; roundRect(ctx, 84, -82, 24, 164, 11); ctx.fill(); ctx.restore(); ctx.fillStyle = '#ffb14a'; roundRect(ctx, 101, -80, 8, 160, 4); ctx.fill(); ctx.restore();
  }
  function lens(ctx, now, C) {
    const k = open(now), w = shown(now); if (k <= 0.02 || !w) return; const tx = C.x, ty = C.y + C.r + (w.what === 'ours' ? c * s3 * (now - T3) : rest * c * s3 * 0.5), small = 15, cx = lerp(tx, Z.x, Math.min(1, k)), cy = lerp(ty, Z.y, Math.min(1, k)), r = Math.max(small, Z.r * k), magnify = w.what !== 'car' && w.what !== 'probe', since = now - w.a, punch = 1 + 0.05 * Math.exp(-since * 9);
    if (magnify) { // the cone from the line to the window
      const d = Math.hypot(cx - tx, cy - ty), th = Math.atan2(cy - ty, cx - tx), ph = Math.acos(clamp((small - r) / Math.max(d, 1), -1, 1)), a = clamp(since / 0.25); ctx.save(); ctx.globalAlpha = a; ctx.beginPath(); ctx.moveTo(tx + small * Math.cos(th + ph), ty + small * Math.sin(th + ph)); ctx.lineTo(cx + r * Math.cos(th + ph), cy + r * Math.sin(th + ph)); ctx.lineTo(cx + r * Math.cos(th - ph), cy + r * Math.sin(th - ph)); ctx.lineTo(tx + small * Math.cos(th - ph), ty + small * Math.sin(th - ph)); ctx.closePath(); ctx.fillStyle = 'rgba(150,195,255,0.1)'; ctx.fill(); ctx.strokeStyle = 'rgba(190,220,255,0.4)'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(tx, ty, small, 0, TAU); ctx.stroke(); ctx.restore();
    }
    ctx.save(); ctx.translate(cx, cy); ctx.scale(punch, punch); ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 40; ctx.fillStyle = '#060c26'; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.shadowBlur = 0; ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.clip(); ctx.scale(r / Z.r, r / Z.r); view(ctx, now, w); ctx.restore(); ctx.globalAlpha = 1; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 14; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke(); ctx.strokeStyle = w.what === 'sunlight' ? pal.sun : '#ffffff'; ctx.lineWidth = 8; ctx.stroke(); ctx.restore();
  }

  // ---------- words: one list, used to draw them and to check them ----------
  let meter = null; const wide = (s, size, fam, wt) => { meter = meter || canvas(4, 4).getContext('2d'); meter.font = `${wt} ${size}px ${fam}`; if (fam !== 'Rubik') return meter.measureText(s).width; const z = meter.measureText('0').width; return [...s].reduce((q, ch) => q + (ch >= '0' && ch <= '9' ? z : meter.measureText(ch).width), 0); };
  const fits = (s, size, fam, wt, max) => { const w = wide(s, size, fam, wt); return w > max ? (size * max) / w : size; };
  let fat = null; const roomy = (s, fam, wt) => { fat = fat || [...'0123456789'].sort((a, b) => wide(b, 100, 'Lilita', 400) - wide(a, 100, 'Lilita', 400))[0]; return s.replace(/\d/g, fat); }; // numbers that count: as wide as they can get
  const during = (now, a, b) => ({ a: (a <= 0 ? 1 : clamp((now - a) / 0.13)) * clamp((b - now) / 0.13), k: a <= 0 ? 1 : lerp(0.72, 1, ease.back((now - a) / 0.32)) });
  const nGhost = (now) => ghosts.filter((g) => now >= g.t).length, about = Math.round(between);
  const away = (now) => { const C = cam(now); return now >= z2[1] ? AU : lerp(B.d, sunY - B.y - icon, part(now, z2)) / C.s; };
  const span = (s) => { const v = Math.round(s), m = Math.floor(v / 60); return `${m ? `${m} MIN ` : ''}${v - m * 60} S`; };
  const fill = (s, now) => s.replace('{laps}', (1 / lap).toFixed(1)).replace('{around}', comma(TAU * R)).replace('{moon}', tm.toFixed(2)).replace('{back}', (2 * tm).toFixed(2)).replace('{dist}', comma(D)).replace('{n}', nGhost(now) >= ghosts.length ? `ABOUT ${about}` : String(nGhost(now) + 1)).replace('{km}', comma(away(now))).replace('{trip}', span(away(now) / c)).replace('{times}', String(Math.round(AU / D))).replace('{car}', String(Math.round(years))).replace('{kmh}', String(P.car)).replace('{probe}', String(Math.round(days)));
  function words(now) {
    const L = [], add = (o) => { if (o.a > 0.01) L.push({ kind: 'label', fam: 'Lilita', wt: 400, col: '#ffffff', align: 'center', k: 1, ...o }); }, C = cam(now), gone = 1 - clamp((now - home) / 0.16);
    for (const [a, b, s] of P.head) { const q = during(now, a * bar, b * bar); add({ kind: 'line', text: s, x: 540, y: 183, size: fits(s, 80, 'Lilita', 400, 880), big: true, a: q.a, k: q.k }); }
    add({ kind: 'real', text: P.real, x: 540, y: 283, size: 100, big: true, col: pal.accent, a: 1 });
    // the clock
    const sun = now >= P.gold[0] * bar && now < P.gold[1] * bar, S = now - T3, s = now < T1 ? `${now.toFixed(2)} s` : now < T3 ? `${((now - T1) % (2 * tm)).toFixed(2)} s` : now >= end - 0.32 ? '0.00 s' : `${clock(sun ? Math.min(ts, ts - (Tc - now)) : S)} OF ${clock(ts, 0)}`;
    add({ kind: 'clock', text: s, x: 540, y: 393, size: 46, fam: 'Rubik', wt: 700, a: now >= end - 0.32 ? 1 : now > home ? gone : 1, pill: sun ? pal.sun : '#ff4d5e', col: sun ? pal.sun : '#ffffff' });
    if (now < T1 + 0.12 || now > end - 0.32) { const n = now > end - 0.32 ? 0 : Math.min(P.laps, Math.floor(now / lap + 1e-9)), a = now > end - 0.32 ? 1 : 1 - clamp((now - T1) / 0.12); add({ kind: 'count', text: String(n), x: 540, y: 1186, size: 176, fam: 'Rubik', wt: 800, a, k: 1 + 0.05 * Math.exp(-(now - n * lap) * 30) }); add({ text: P.labels[0], x: 540, y: 1304, size: 56, col: pal.accent, a }); }
    if (now > z1[1] - 0.1 && now < T3 + 0.2) { const a = clamp((now - z1[1] + 0.1) / 0.2) * clamp((T3 + 0.2 - now) / 0.2); const [mx, my] = along(C, B.d, 0, now), sl = TURN > 0.1, side = sl ? -36 : 36, al = sl ? 'right' : 'left'; add({ text: P.labels[1], x: B.x + 36, y: B.y - (sl ? 14 : 0), size: 40, align: 'left', a }); add({ text: P.labels[2], x: mx + side, y: my + (sl ? 16 : 0), size: 40, align: al, a });
      const m = during(now, hits[0].t, T3 - 0.02), e = during(now, hits[1].t, T3 + 0.1); add({ kind: 'time', text: fill(P.labels[3], now), x: mx + side - (sl ? wide(P.labels[2], 40, 'Lilita', 400) + 26 : 0), y: my + (sl ? 4 : -66), size: 80, fam: 'Rubik', wt: 800, align: al, col: pal.soft, ...m }); add({ kind: 'time', text: fill(P.labels[4], now), x: B.x + (sl ? 92 : 36), y: B.y + (sl ? 40 : 62), size: 54, align: 'left', col: pal.soft, ...e }); }
    if (now > z2[1] - 0.25 && now < home + 0.2) { const a = clamp((now - z2[1] + 0.25) / 0.25) * gone, pct = (clamp(S / ts) * 100).toFixed(2); for (let k = 1; k <= Math.floor(ts / 60); k++) add({ text: `${k} MIN`, x: C.x + 26, y: C.y + C.r + C.s * c * 60 * k, size: 32, align: 'left', col: '#b9cdf3', a: a * 0.95 }); add({ kind: 'percent', text: `${pct}% ${P.labels[5]}`, x: 540, y: 466, size: 46, fam: 'Rubik', wt: 700, col: pal.soft, a: a * (sun ? 0 : 1) }); add({ text: P.labels[6], x: 600, y: 1424, size: 62, col: pal.accent, a }); add({ kind: 'scale', text: P.labels[7], x: 600, y: 1494, size: 38, a, col: '#1a1230', tag: '#ffffff' }); }
    const w = shown(now), o = open(now); if (w && o > 0.95 && w.what === 'moving') add({ text: P.labels[2], x: Z.x + 84, y: Z.y + (tm - rest) * LS, size: 34, align: 'left', col: '#dfe7fa', a: 1 }); if (w && w.what === 'sunlight' && now < Tc + 0.3) add({ text: P.labels[8], x: Z.x + 32, y: Z.y + (Math.max(Tc - now, 0.75) - rest) * LS, size: 33, align: 'left', col: pal.sun, a: clamp((now - w.a) / 0.2) * clamp((Tc + 0.3 - now) / 0.2) });
    for (const [a, b, y, ...T] of P.say) { const q = during(now, a * bar, b * bar); if (q.a <= 0) continue; const [x, y0, max] = Array.isArray(y) ? y : now < T1 ? [540, y, 760] : [600, y, 648]; let yy = y0; for (const raw of T) { const hot = raw[0] === '*', small = raw[0] === '-', s0 = raw.replace(/^[*-]/, ''), run = /\{km\}/.test(s0), fam = run ? 'Rubik' : 'Lilita', wt = run ? 800 : 400, text = fill(s0, now), size = fits(/\{(km|n|trip)\}/.test(s0) ? roomy(fill(s0, b * bar)) : text, small ? 40 : 88, fam, wt, max); add({ kind: small ? 'note' : 'say', text, x, y: yy + size * 0.5, size, fam, wt, col: hot ? pal.accent : small ? '#c9d8ff' : '#ffffff', ...q }); yy += size * (small ? 1.2 : 1.1); } }
    return L;
  }
  function write(ctx, o) {
    ctx.save(); ctx.globalAlpha = clamp(o.a); ctx.translate(o.x, o.y); ctx.scale(o.k, o.k);
    if (o.big) extruded(ctx, o.text, 0, o.size * 0.35, { size: o.size, color: o.col, depth: 0.06, depthColor: rgba(shade(o.col, -0.62)), outline: 0.1, outlineColor: '#000000', spacing: 0.02 });
    else {
      const w = wide(o.text, o.size, o.fam, o.wt), x0 = o.align === 'left' ? 0 : o.align === 'right' ? -w : -w / 2;
      if (o.pill) { const pw = w + 84, h = o.size * 1.38; roundRect(ctx, -pw / 2, -h / 2, pw, h, h / 2); ctx.fillStyle = 'rgba(4,8,26,0.78)'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = rgba(o.pill, 0.85); ctx.stroke(); ctx.fillStyle = rgba(o.pill); ctx.beginPath(); ctx.arc(-pw / 2 + 32, 0, 10, 0, TAU); ctx.fill(); ctx.translate(15, 0); }
      if (o.tag) { const pw = w + 40, h = o.size * 1.42; roundRect(ctx, -pw / 2, -h / 2, pw, h, h / 2); ctx.fillStyle = o.tag; ctx.fill(); }
      ctx.font = `${o.wt} ${o.size}px ${o.fam}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = o.size * 0.2; ctx.strokeStyle = 'rgba(2,4,16,0.92)'; ctx.fillStyle = rgba(o.col); const dy = o.size * 0.04;
      if (o.fam === 'Rubik') { const z = ctx.measureText('0').width, cells = []; let x = x0; for (const ch of o.text) { const q = ctx.measureText(ch).width, d = ch >= '0' && ch <= '9'; cells.push([ch, d ? x + (z - q) / 2 : x]); x += d ? z : q; } for (const [ch, x] of cells) ctx.strokeText(ch, x, dy); for (const [ch, x] of cells) ctx.fillText(ch, x, dy); }
      else { if (!o.tag) ctx.strokeText(o.text, x0, dy); ctx.fillText(o.text, x0, dy); }
    }
    ctx.restore();
  }

  return {
    get t() { return t; }, get count() { return Math.min(P.laps, nLap); }, get countAt() { return -9; }, get climax() { return climax; }, get winner() { return ''; }, get note() { return ''; }, events, curves,
    info() { const f = (x, n = 4) => x.toFixed(n); return { score: 0, line: `lap ${comma(TAU * R)} km = ${f(lap)} s (${f(1 / lap)} a second) | Moon ${f(tm)} s, back ${f(2 * tm)} s, ${f(between, 2)} Earths | Sun ${f(ts)} s = ${clock(ts)}, ${f(AU / D, 2)} x the Moon | car ${f(years, 2)} years, probe ${f(days, 3)} days | leaves for the Moon ${f(T1, 3)}, for the Sun ${f(T3, 3)}, sunlight lands ${f(Tc, 3)}, end ${f(end, 3)} (tail ${f(end - Tc, 4)}) | ${f(((end - T3) / ts) * 100, 3)}% of the way, ${clock(ts - end + T3)} to go | this video ${f(ts / end, 2)} times` }; },
    step() {
      t = Math.round((t + 1 / fps) * 1e6) / 1e6;
      while (nLap * lap < t && nLap < P.tune.length * 16) { const k = nLap % 16, b = tune[Math.floor(nLap / 16)], u = nLap * lap; push(u, 'lap', { f: b[FIG[k % 8]], v: +(ACC[k % 8] * loud(u)).toFixed(3), x: 0.5 }); if (!k) push(u, 'bar', { f: b[0], x: 0.5 }); nLap++; }
      while (nMark < marks.length && marks[nMark][0] < t) { const [u, type, o] = marks[nMark++]; push(u, type, o); }
      if (climax == null && t >= Tc) { climax = Tc; push(Tc, 'climax', { x: 0.5 }); }
      const v = Math.abs(Math.log(cam(t + 0.02).s / cam(t - 0.02).s)) / 0.04; curves.zoom.push(+(v / 8).toFixed(4));
    },
    checksum() { const C = cam(t); return `${t.toFixed(6)}|${at(t, C).map((v) => v.toFixed(4)).join(',')}|${C.s.toExponential(6)}|${nLap}|${nMark}`; },
    boxes(now) { return words(now).filter((o) => o.a > 0.5).map((o) => { const w = wide(o.text, o.size, o.fam, o.wt) * (o.big ? 1 : 1) + (o.big ? o.size * 0.02 * (o.text.length - 1) : 0) + (o.pill ? 84 : o.tag ? 40 : 0), h = o.size * (o.pill ? 1.38 : o.tag ? 1.42 : o.big ? 0.9 : 0.8), x = o.align === 'left' ? o.x : o.align === 'right' ? o.x - w : o.x - w / 2; return { kind: o.kind, text: o.text, x: x * K, y: (o.y - h / 2) * K, w: w * K, h: h * K }; }); },
    draw(ctx, { t: now }) {
      const g = G(), C = cam(now); ctx.save(); ctx.scale(K, K);
      // the Sun comes up from below when the camera is far enough out
      const top = C.y + C.r + AU * C.s, q = 330; if (now > T3 && top < 2300) { const y = top + q, a = 1; ctx.save(); ctx.globalCompositeOperation = 'lighter'; const b = 1 + 0.018 * Math.sin(now * 2.1), cg = ctx.createRadialGradient(C.x, y, q * 0.9, C.x, y, q * 2.5 * b); cg.addColorStop(0, rgba('#ff9a2e', 0.8 * a)); cg.addColorStop(0.16, rgba('#ff7a1c', 0.36 * a)); cg.addColorStop(0.5, rgba('#ff5a1c', 0.1 * a)); cg.addColorStop(1, rgba('#ff5a1c', 0)); ctx.fillStyle = cg; ctx.fillRect(C.x - q * 2.6, y - q * 2.6, q * 5.2, q * 5.2); ctx.restore(); ctx.drawImage(g.sun, C.x - q, top, 2 * q, 2 * q); }
      const far = part(now, z2) * (now >= home ? 1 - clamp((now - home) / 0.3) : 1), near = part(now, z1) * (1 - smooth((now - T3) / 0.35));
      const q0 = tilt(now); ctx.save(); if (q0) { ctx.translate(C.x, C.y); ctx.rotate(-q0); ctx.translate(-C.x, -C.y); }
      // the line to the Moon, then the line to the Sun
      if (near > 0) { ctx.save(); ctx.globalAlpha = 0.34 * near; ctx.strokeStyle = '#a9c8f5'; ctx.lineWidth = 3; ctx.setLineDash([3, 13]); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(C.x, C.y + C.r + 8); ctx.lineTo(C.x, C.y + D * C.s - Rm * C.s - 6); ctx.stroke(); ctx.restore(); }
      if (now > T3 && now < home + 0.4) {
        const y0 = C.y + C.r, y1 = Math.min(2000, top), yp = at(now, C)[1]; ctx.save(); ctx.globalAlpha = far; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(178,204,245,0.32)'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(C.x, y0); ctx.lineTo(C.x, y1); ctx.stroke();
        const min = clamp((now - z2[1] + 0.25) / 0.25), ruler = 1 - clamp((now - z2[1] + 0.55) / 0.28); ctx.lineWidth = 4; for (let k = 1; k <= Math.floor(ts / 60); k++) { const y = y0 + C.s * c * 60 * k; if (y > y1) break; ctx.globalAlpha = far * min; ctx.strokeStyle = '#b9cdf3'; ctx.beginPath(); ctx.moveTo(C.x - 13, y); ctx.lineTo(C.x + 13, y); ctx.stroke(); }
        // while the camera pulls out: marks at round distances run past
        for (let n = 5; n <= 8; n++) for (let m = 1; m < 10; m++) { const km = m * 10 ** n, y = y0 + C.s * km, gap = C.s * 10 ** n; if (km > AU || y > 1560 || gap < 9) continue; const a = clamp((gap - 9) / 30) * ruler * clamp((now - T3) / 0.2); if (a <= 0) continue; ctx.globalAlpha = a * 0.9; ctx.strokeStyle = '#dbe7ff'; ctx.lineWidth = m === 1 ? 5 : 3; ctx.beginPath(); ctx.moveTo(C.x - (m === 1 ? 22 : 11), y); ctx.lineTo(C.x + (m === 1 ? 22 : 11), y); ctx.stroke(); const free = Math.min(1, ...P.say.filter((q) => now >= q[0] * bar && now < q[1] * bar && !Array.isArray(q[2])).map((q) => clamp((q[2] - 24 - y) / 40) + clamp((y - q[2] - 95 * (q.length - 3) - 20) / 40))); if (m === 1 && n >= 6 && free > 0) { ctx.globalAlpha = a * 0.9 * free; ctx.font = '400 34px Lilita'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#dbe7ff'; ctx.fillText(`${10 ** (n - 6)} MILLION KM`, C.x + 36, y); } }
        ctx.globalAlpha = far; ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = rgba(pal.ray, 0.5); ctx.lineWidth = 20; ctx.beginPath(); ctx.moveTo(C.x, y0); ctx.lineTo(C.x, yp); ctx.stroke(); ctx.strokeStyle = '#dff4ff'; ctx.lineWidth = 9; ctx.stroke(); ctx.restore();
      }
      // the Moon, to scale
      if (now > z1[0] && now < T3 + 1.2) { const y = C.y + D * C.s, r = Math.max(Rm * C.s, 1.4), a = clamp((D * C.s - C.r - 6) / 30); if (y < 2000 && a > 0) { ctx.save(); ctx.globalAlpha = a; g.moon.put(ctx, C.x, y, r); ctx.globalAlpha = 0.55 * a * near; ctx.strokeStyle = '#dfe8ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(C.x, y, r + 11, 0, TAU); ctx.stroke(); ctx.restore(); } }
      // Earths in a row, one for every Earth's width the pulse has gone
      if (now > ghosts[0].t && now < T3 + 0.4) { const out = 1 - smooth((now - T3 + 0.1) / 0.35); for (const o of ghosts) { const u = now - o.t; if (u < 0) break; const y = C.y + o.k * 2 * R * C.s, r = R * C.s * lerp(0.4, 1, ease.back(u / 0.2)); ctx.globalAlpha = out * (0.62 + 0.38 * Math.exp(-u * 7)); g.earth.put(ctx, C.x, y, r); } ctx.globalAlpha = 1; }
      // the Earth and its air
      { const r = C.r, ag = ctx.createRadialGradient(C.x, C.y, r * 0.86, C.x, C.y, r * 1.24); ag.addColorStop(0, rgba('#5cb6ff', 0.6)); ag.addColorStop(0.38, rgba('#3f97ff', 0.3)); ag.addColorStop(0.6, rgba('#3f97ff', 0.09)); ag.addColorStop(1, rgba('#3f97ff', 0)); ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(C.x, C.y, r * 1.25, 0, TAU); ctx.fill(); g.earth.put(ctx, C.x, C.y, r); }
      if (now >= Tc && now < home) { const u = now - Tc; ctx.save(); ctx.globalCompositeOperation = 'lighter'; puff(ctx, g.gold, C.x, C.y + C.r * 0.6, 120, Math.exp(-u * 1.8)); ctx.restore(); ctx.globalAlpha = 1; ringAt(ctx, C.x, C.y + C.r, u / 0.8, pal.sun, 120); }
      // the pulse
      if (now < home + 0.3) { const [x, y] = at(now, C); if (now <= T3) comet(ctx, now, C, now < z1[0] ? 1 : lerp(1, 0.8, part(now, z1))); else { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const a = 1 - clamp((now - home) / 0.25); puff(ctx, g.glow, x, y, 46, a); puff(ctx, g.core, x, y, 15, a); ctx.restore(); ctx.globalAlpha = 1; } }
      for (const h of hits) ringAt(ctx, C.x, C.y + (h.moon ? D - Rm : R) * C.s, (now - h.t) / 0.55, pal.soft, h.moon ? 130 : 90);
      ctx.restore();
      // the start, and just before the end: a new pulse lights up where the first one started
      const lit = now > end - 0.36 ? smooth((now - end + 0.36) / 0.36) : 0; if (lit > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; puff(ctx, g.glow, C.x + C.r, C.y, 78 * lit, 0.95); puff(ctx, g.core, C.x + C.r, C.y, 21 * lit, 1); ctx.restore(); ctx.globalAlpha = 1; } if (now < 0.5) ringAt(ctx, C.x + C.r, C.y, now / 0.45 + 0.04, pal.soft, 190);
      lens(ctx, now, C);
      for (const o of words(now)) write(ctx, o);
      ctx.restore();
    },
  };
}