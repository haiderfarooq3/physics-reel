// loop-cart: a chicken in a cart wants to get round a loop. Starting as high as the top of the loop is not enough: the cart
// runs out of speed on the way up, stops pressing on the track and falls off. The run is a real one: a cart without friction
// on a track (v * v = 2 g (start height - height)), it leaves the loop where the push of the track gets to zero
// (v * v / R = -g cos a), then it flies on a parabola and bumps around inside the loop. Every try starts a bit higher. At
// 125 percent of the loop's height (2.5 times its radius) the push is zero only at the very top, and it gets round.
import { RNG } from '../core/rng.js';
import { rgba, shade, clamp, lerp, ease, extruded, fitFont } from '../core/gfx.js';

const TAU = Math.PI * 2, DEG = Math.PI / 180, smooth = (a, b, t) => { if (b <= a) return t >= b ? 1 : 0; const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, T = P.texts || {}, pal = { ink: '#1d1a2b', rail: '#ffc21f', deck: '#ff8f1f', under: '#c9541a', cart: '#e5352b', scarf: '#2d7ff0', grass: '#5fc24a', skin: '#f7b8a4', post: '#f6efe0', ...(preset.palette || {}) };
  const K = Math.min(W, H) / 1080, fx = RNG(preset.seed ?? 1).fork(3);
  // the world is laid out in pixels of a 1080 wide frame: x to the right, h up from the track's lowest line, z away from you
  const R = P.radius ?? 305, GY = P.groundY ?? 1322, LX = P.loopX ?? 585, B = (P.slope ?? 68) * DEG, RA = 250, HT = R * 2.74, G = P.gravity ?? 1200, KX = 0.46, KY = 0.3, WZ = 112, D = 150, FLAT = 60, CS = P.cast ?? 1.24; // CS = how big the cart and the hen are
  const TRIES = P.tries || [100, 110, 120, 125], N = TRIES.length, hOf = (pct) => (2 * R * pct) / 100;
  const hArc = RA * (1 - Math.cos(B)), L0 = (HT - hArc) / Math.sin(B), xF = LX - FLAT, xA = xF - RA * Math.sin(B), xT = xA - L0 * Math.cos(B), s1 = L0, s2 = s1 + RA * B, s3 = s2 + FLAT, s4 = s3 + TAU * R;
  const zAt = (a) => (D * (a - Math.sin(a))) / TAU;
  function at(s) { // a point of the track: x, h, z, the direction it runs in (tx, th), a = the angle in the loop
    if (s < s1) return { x: xT + s * Math.cos(B), h: HT - s * Math.sin(B), z: 0, tx: Math.cos(B), th: -Math.sin(B), a: 0 };
    if (s < s2) { const q = B - (s - s1) / RA; return { x: xF - RA * Math.sin(q), h: RA * (1 - Math.cos(q)), z: 0, tx: Math.cos(q), th: -Math.sin(q), a: 0 }; }
    if (s < s3) return { x: xF + s - s2, h: 0, z: 0, tx: 1, th: 0, a: 0 };
    if (s < s4) { const a = (s - s3) / R; return { x: LX + R * Math.sin(a), h: R * (1 - Math.cos(a)), z: zAt(a), tx: Math.cos(a), th: Math.sin(a), a }; }
    return { x: LX + s - s4, h: 0, z: D, tx: 1, th: 0, a: TAU };
  }
  const pr = (x, h, z) => [x + KX * z, GY - h - KY * z], sOf = (pct) => (HT - hOf(pct)) / Math.sin(B);

  // ---------- every try, worked out in small steps ----------
  const DT = 1 / 1200, V0 = 26;
  function tumble(o, r, bounce, grip, secs) { // a ball of radius r inside the loop
    const out = [], n = Math.round(secs / DT); let { x, h, vx, vh, rot, om } = o, hit = null;
    for (let i = 0; i <= n; i++) {
      out.push([x, h, rot]); vh -= G * DT; x += vx * DT; h += vh * DT; rot += om * DT;
      const dx = x - LX, dh = h - R, d = Math.hypot(dx, dh);
      if (d > R - r) { const nx = dx / d, nh = dh / d, vn = vx * nx + vh * nh; x = LX + nx * (R - r); h = R + nh * (R - r); if (vn > 0) { const tx = -nh, th = nx, vt = (vx * tx + vh * th) * grip, back = vn > 70 ? bounce * vn : 0; vx = tx * vt - nx * back; vh = th * vt - nh * back; om = -vt / r; if (hit == null && vn > 150) hit = { t: i * DT, x, h, v: vn }; } }
    }
    return { out, hit };
  }
  const runs = TRIES.map((pct, k) => {
    const h0 = hOf(pct), path = [], last = k === N - 1; let s = sOf(pct), off = null, press = 1e9, vTop = 0;
    for (let i = 0; i < 40 / DT; i++) {
      const q = at(s); let v = Math.sqrt(2 * G * Math.max(0, h0 - q.h) + V0 * V0); path.push([s, v]);
      if (q.a > 0 && s < s4) { const push = (v * v) / R + G * Math.cos(q.a); press = Math.min(press, push / G); if (Math.abs(q.a - Math.PI) < 0.01) vTop = v; if (push < 0 && q.a > Math.PI / 2 && q.a < 1.5 * Math.PI) { off = { ...q, v, s }; break; } }
      if (s >= s4) break;
      // the last run goes into slow motion over the top
      const slow = last ? 1 - (1 - (P.slowmo ?? 0.27)) * smooth(2.45, 2.95, q.a) * (1 - smooth(3.35, 3.9, q.a)) : 1; s += v * DT * slow;
    }
    const o = { pct, h0, path, off, press, vTop, len: (path.length - 1) * DT };
    if (off) {
      const nx = -off.th, nh = off.tx, w = off.v / R, base = { vx: off.tx * off.v, vh: off.th * off.v };
      o.cart = tumble({ x: off.x + nx * 46 * CS, h: off.h + nh * 46 * CS, ...base, rot: Math.atan2(off.th, off.tx), om: w }, 46 * CS, 0.34, 0.72, 2.6);
      o.hen = tumble({ x: off.x + nx * 100 * CS, h: off.h + nh * 100 * CS, vx: base.vx + nx * 70, vh: base.vh + nh * 70 + 60, rot: Math.atan2(off.th, off.tx), om: -3.4 - k }, 58 * CS, 0.42, 0.6, 2.6);
    }
    return o;
  });

  // ---------- the timetable ----------
  const HOLD = P.hold ?? 0.78, WIND = P.wind ?? 0.5, rel = [-(P.lead ?? 0.3)], off = [], bump = [], cut = [];
  runs.forEach((r, k) => { off[k] = rel[k] + r.len; if (r.off) { bump[k] = off[k] + Math.min(r.cart.hit?.t ?? 1, r.hen.hit?.t ?? 1); cut[k] = bump[k] + HOLD; if (k < N - 1) rel[k + 1] = cut[k] + WIND + 0.06; } });
  const tEnd = off[N - 1], tail = preset.tail ?? 4, BRAKE = P.brake ?? 1200, vOut = Math.sqrt(2 * G * hOf(TRIES[N - 1])), tStop = (2 * BRAKE) / vOut, R2 = R * (P.next ?? 3.2), X2 = LX + BRAKE + 240 + R2, zoomAt = tEnd + (P.reveal ?? 1.85), iTop = runs[N - 1].path.findIndex(([s]) => s >= s3 + Math.PI * R), tTop = rel[N - 1] + iTop * DT;
  if (preset.hook && preset.hook.until == null) preset.hook.until = bump[0]; // the question makes room for the first answer
  const tryAt = (t) => { let k = 0; while (k < N - 1 && t >= cut[k]) k++; return k; };
  const pick = (arr, t) => { const x = clamp(t / DT, 0, arr.length - 1.001), i = Math.floor(x), f = x - i, a = arr[i], b = arr[Math.min(arr.length - 1, i + 1)]; return a.map((q, j) => q + (b[j] - q) * f); };

  // where everything is at time t
  function pose(t) {
    const k = tryAt(t), r = runs[k], onTrack = (s, v) => ({ k, s, v, ...at(s), mode: 'track' });
    if (t < rel[k]) { const e = ease.inOut(clamp((t - cut[k - 1]) / WIND)), pct = lerp(TRIES[k - 1], TRIES[k], e); return { ...onTrack(sOf(pct), 0), pct, wind: true }; }
    if (t < off[k]) { const [s, v] = pick(r.path, t - rel[k]); return { ...onTrack(s, v), pct: r.pct }; }
    if (!r.off) { const u = Math.min(t - tEnd, tStop), dist = vOut * u - (vOut * u * u) / (2 * tStop); return { ...onTrack(s4 + dist, vOut * (1 - u / tStop)), pct: r.pct, done: true }; }
    const c = pick(r.cart.out, t - off[k]), h = pick(r.hen.out, t - off[k]); return { k, mode: 'air', pct: r.pct, v: 0, z: r.off.z, cart: c, hen: h, hurt: t >= bump[k], x: c[0], h: c[1] };
  }

  // ---------- camera: x, y = what is in the middle of the picture, s = how close ----------
  const wide = [572, 948, 1.14], shots = [];
  const near = (t, s, dx, dy) => { const o = pose(t), q = o.mode === 'air' ? pr(o.hen[0], o.hen[1], o.z) : pr(o.x - o.th * 90 * CS, o.h + o.tx * 90 * CS, o.z); return [q[0] + dx, q[1] + dy, s]; };
  shots.push([-9, -9, 0.22, 1.05, (t) => near(Math.max(0, t), P.close ?? 1.5, 118, 20)]);
  for (let k = 0; k < N - 1; k++) { shots.push([bump[k] - 0.05, bump[k] + 0.14, cut[k], cut[k], (t) => { const q = near(t, 1.42, 0, -40); return [lerp(LX, q[0], 0.55), lerp(GY - R * 0.7, q[1], 0.55), q[2]]; }]); shots.push([cut[k], cut[k], rel[k + 1] + 0.12, rel[k + 1] + 0.95, (t) => near(t, 1.36, 150, 10)]); }
  for (let k = 1; k < N; k++) shots.push([rel[k] + 1.0, rel[k] + 1.45, (bump[k] ?? tTop) - 0.05, (bump[k] ?? tTop) + 0.2, (t) => { const q = near(t, 1.42, 0, 0); return [lerp(wide[0], q[0], 0.6), lerp(wide[1], q[1], 0.28), q[2]]; }]);
  shots.push([tTop - 0.75, tTop - 0.15, tTop + 0.5, tTop + 1.0, (t) => near(t, 1.72, 0, 85)]);
  const follow = (t) => { const o = pose(t), q = pr(o.x, 0, D); return [q[0] + 60, q[1] - 230, 1.22]; }, SG = 1040 / (240 + 2 * R2 + 390), giant = [LX + BRAKE - 160 + 540 / SG, GY - 425 / SG, SG]; // hen on the left, all of the next loop on the right
  shots.push([tEnd - 0.05, tEnd + 0.5, 1e9, 1e9, follow]); shots.push([zoomAt, zoomAt + 0.8, 1e9, 1e9, () => giant]);
  const cam = (t) => { let c = wide; for (const [a, b, d, e, f] of shots) { const w = smooth(a, b, t) * (1 - smooth(d, e, t)); if (w > 0) { const q = f(t); c = [lerp(c[0], q[0], w), lerp(c[1], q[1], w), Math.exp(lerp(Math.log(c[2]), Math.log(q[2]), w))]; } } return c; };

  // ---------- events, all known beforehand ----------
  const all = [], add = (t, type, o = {}) => all.push({ t: +t.toFixed(5), type, x: 0.5, ...o });
  runs.forEach((r, k) => {
    if (k) { for (let i = 0; i < 6; i++) add(cut[k - 1] + (WIND * (i + 0.6)) / 6.6, 'ratchet', { p: 1 + 0.07 * i + 0.12 * k, x: 0.25 }); add(rel[k], 'go', { x: 0.25 }); }
    const n = r.off ? 7 : 0; if (r.off) { for (let i = 0; i < n; i++) add(off[k] + 0.02 + (i * (bump[k] - off[k] - 0.05)) / n, 'squawk', { p: 1.5 - 0.09 * i + 0.1 * k + 0.12 * (i % 2) }); add(off[k], 'loose'); add(bump[k], 'bonk', { v: 1 }); add(bump[k] + 0.02, 'poof'); [0.17, 0.3].forEach((d, i) => add(bump[k] + d, 'bump', { v: 0.6 - 0.25 * i })); add(bump[k] + 0.42, 'cluck', { p: 0.8 - 0.08 * k }); add(cut[k] - 0.2, 'wipe'); }
  });
  [0, 0.16, 0.32, 0.48, 0.64].forEach((d, i) => add(tTop - 0.32 + d, 'float', { p: [1, 1.26, 1.5, 1.89, 2][i] }));
  add(tEnd, 'climax', { n: TRIES[N - 1] }); [0.35, 0.5, 0.65, 0.95, 1.1].forEach((d, i) => add(tEnd + d, 'cluck', { p: 1.1 + 0.12 * (i % 3) }));
  [0, 0.27, 0.54].forEach((d, i) => add(zoomAt + 0.12 + d, 'doom', { p: [1, 1, 0.8][i], v: 0.8 + 0.1 * i })); add(zoomAt + 1.25, 'cluck', { p: 0.62 }); all.sort((a, b) => a.t - b.t);

  // ---------- words ----------
  const meas = document.createElement('canvas').getContext('2d'), hookY = H * ((preset.hook && preset.hook.y) ?? 0.08), HK = (preset.hook && preset.hook.lines) || ['', ''], HS = (preset.hook && preset.hook.sizes) || [92, 170];
  const say = T.say || [['NOPE.', 'START HIGHER!'], ['STILL NO.', 'HIGHER!'], ['SO CLOSE!', 'A TINY BIT HIGHER']], words = [];
  for (let k = 0; k < N - 1; k++) { words.push([bump[k] + 0.12, rel[k + 1] + 0.25, say[k] || say[say.length - 1], [92, 122]]); words.push([rel[k + 1] + 0.32, k < N - 2 ? bump[k + 1] + 0.02 : tEnd - 0.15, HK, HS]); }
  const laid = words.map(([a, b, lines, sizes]) => { let y = hookY; return { a, b, laid: lines.map((text, i) => { const f = fitFont(meas, text, 'Lilita', 400, sizes[i] * K, W * 0.86, 0.02); y += f.size * 0.8; const o = { text, size: f.size, w: f.w, y, color: i ? '#ffd23f' : '#ffffff' }; y += f.size * 0.22 + H * 0.008; return o; }) }; });

  // ---------- the track as a ribbon: near edge, far edge, seen from the right and a bit from above ----------
  const ribbon = (f, from, to, step, w) => { const out = []; for (let s = from; s <= to + 0.01; s += step) { const q = f(s); out.push({ n: pr(q.x, q.h, q.z), f: pr(q.x, q.h, q.z + w), z: q.z, s }); } return out; };
  const main = ribbon(at, 0, s4 + X2 - LX, 12, WZ), big = ribbon((a) => ({ x: X2 + R2 * Math.sin(a), h: R2 * (1 - Math.cos(a)), z: D + (3.2 * D * (a - Math.sin(a))) / TAU }), 0, TAU, TAU / 260, WZ * 2.6);
  function drawRibbon(g, q, i0, i1, k, tie) {
    for (let i = i0; i < i1; i++) { const a = q[i], b = q[i + 1], top = (b.n[0] - a.n[0]) * (a.f[1] - a.n[1]) - (b.n[1] - a.n[1]) * (a.f[0] - a.n[0]) < 0; g.fillStyle = g.strokeStyle = top ? (tie && i % 4 < 2 ? shadeD : pal.deck) : (tie && i % 4 < 2 ? shadeU : pal.under); g.lineWidth = 1.5; g.beginPath(); g.moveTo(...a.n); g.lineTo(...b.n); g.lineTo(...b.f); g.lineTo(...a.f); g.closePath(); g.fill(); g.stroke(); }
    for (const [e, w] of [['f', 12], ['n', 17]]) for (const [c, u, dy] of [[pal.ink, w + 9, 0], [pal.rail, w, 0], ['rgba(255,255,255,0.6)', w * 0.28, -w * 0.18]]) { g.strokeStyle = c; g.lineWidth = u * k; g.lineCap = 'butt'; g.beginPath(); for (let i = i0; i <= i1; i++) { const p = q[i][e]; if (i > i0) g.lineTo(p[0], p[1] + dy * k); else g.moveTo(p[0], p[1] + dy * k); } g.stroke(); } g.lineCap = 'round';
  }
  const shadeD = rgba(shade(pal.deck, -0.2)), shadeU = rgba(shade(pal.under, -0.2)), iLoop = main.findIndex((q) => q.s >= s3), iTopQ = main.findIndex((q) => q.s >= s3 + Math.PI * R);
  let iNear = iLoop; while (main[iNear].z < D - WZ) iNear++; // this much of the loop stands in front of a cart that rolls out of it

  // ---------- drawing: the hen and her cart, facing right, feet at 0, 0, y down ----------
  const ell = (g, x, y, rx, ry, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); };
  function plume(g, x, y, l, w, a, c = '#ffffff') { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.35, -w, l, 0); g.quadraticCurveTo(l * 0.35, w, 0, 0); g.closePath(); g.lineWidth = 5; g.strokeStyle = pal.ink; g.stroke(); g.fillStyle = c; g.fill(); g.lineWidth = 2.4; g.strokeStyle = 'rgba(80,90,120,0.45)'; g.beginPath(); g.moveTo(l * 0.05, 0); g.lineTo(l * 0.85, 0); g.stroke(); g.restore(); }
  function hen(g, o) { // o: bald 0..3, eye, beak 0..1, wing 0..1 (up), t, legs, wind
    const bald = o.bald, white = '#fffdf6', skin = pal.skin, bodyC = bald >= 2 ? skin : white, flap = Math.sin(o.t * 34) * o.wing * 0.35;
    g.lineJoin = g.lineCap = 'round';
    if (o.legs) for (const x of [-16, 12]) { const k = Math.sin(o.t * 30 + x) * 9; for (const [c, w] of [[pal.ink, 17], ['#ff9a1f', 9]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x, -14); g.lineTo(x + k, 20); g.lineTo(x + k + 17, 23); g.moveTo(x + k, 20); g.lineTo(x + k - 11, 25); g.stroke(); } }
    // the tail loses its feathers one crash at a time
    const tails = [[-2.55, 74], [-2.9, 80], [-3.25, 70]].slice(0, 3 - bald); tails.forEach(([a, l]) => plume(g, -34, -52, l, 19, a)); if (bald >= 3) plume(g, -38, -56, 40, 8, -2.7);
    // the scarf flies behind
    const sc = (c, w) => { g.strokeStyle = c; g.lineWidth = w; for (const d of [0, 15]) { g.beginPath(); g.moveTo(-6, -92 + d * 0.4); for (let i = 1; i <= 6; i++) g.lineTo(-6 - i * 17 * o.wind, -92 + d + i * 2.4 + Math.sin(o.t * 21 - i * 0.95 + d) * i * 2.6); g.stroke(); } }; sc(pal.ink, 21); sc(pal.scarf, 13);
    // far wing, body, neck, head: one outline round all of them
    const wing = (dx, c) => { g.save(); g.translate(-6 + dx, -66); g.rotate(-0.25 - (1.5 + flap) * o.wing); g.beginPath(); g.moveTo(8, -10); g.quadraticCurveTo(-34, -34, -70, -8); g.quadraticCurveTo(-60, 4, -52, 4); g.quadraticCurveTo(-46, 14, -34, 11); g.quadraticCurveTo(-20, 22, 8, 12); g.closePath(); g.lineWidth = 11; g.strokeStyle = pal.ink; g.stroke(); g.fillStyle = c; g.fill(); g.restore(); };
    if (o.wing > 0.2) wing(22, bald >= 3 ? rgba(shade(skin, -0.12)) : '#d9dbe6');
    const slim = bald >= 2 ? 0.86 : 1, parts = [[-2, -48, 50 * slim, 47 * slim, 0], [12, -88, 27 * slim, 36, 0.25], [24, -121, 35, 34, 0]];
    for (const p of parts) { ell(g, ...p); g.lineWidth = 12; g.strokeStyle = pal.ink; g.stroke(); } for (const [x, y, r] of [[8, -157, 12], [25, -163, 14], [41, -155, 11]]) { ell(g, x, y, r, r); g.lineWidth = 11; g.stroke(); }
    g.fillStyle = '#ef3340'; for (const [x, y, r] of [[8, -157, 12], [25, -163, 14], [41, -155, 11]]) { ell(g, x, y, r, r); g.fill(); } g.fillStyle = bodyC; for (const p of parts) { ell(g, ...p); g.fill(); }
    if (bald === 0) { g.strokeStyle = 'rgba(120,130,160,0.4)'; g.lineWidth = 4; for (const [x, y] of [[-24, -40], [2, -34], [22, -46], [-6, -58]]) { g.beginPath(); g.arc(x, y, 10, 0.2, Math.PI - 0.2); g.stroke(); } }
    if (bald === 1) { g.fillStyle = skin; for (const [x, y, a, b] of [[-22, -50, 16, 13], [16, -34, 13, 10], [12, -84, 10, 9]]) { ell(g, x, y, a, b, 0.4); g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(190,100,80,0.6)'; g.stroke(); } }
    if (bald >= 2) { g.strokeStyle = 'rgba(196,104,84,0.65)'; g.lineWidth = 3.4; for (const [x, y] of [[-20, -70], [4, -62], [-28, -46], [14, -48], [-4, -36]]) { g.beginPath(); g.moveTo(x - 4, y); g.lineTo(x + 4, y + 1); g.stroke(); } if (bald === 2) { plume(g, -26, -58, 24, 9, 2.3); plume(g, 18, -44, 22, 8, 1.2); ell(g, 24, -124, 35, 31); g.fillStyle = white; g.fill(); } }
    if (bald >= 3) { g.save(); ell(g, -2, -48, 43, 41); g.clip(); g.fillStyle = '#ffffff'; g.fillRect(-60, -44, 120, 60); g.fillStyle = '#ff4f7b'; for (let y = 0; y < 3; y++) for (let x = -3; x < 4; x++) { ell(g, x * 17 + (y & 1) * 8, -34 + y * 15, 4.6, 4.6); g.fill(); } g.fillStyle = '#ff4f7b'; g.fillRect(-60, -48, 120, 7); g.restore(); }
    // the scarf's knot
    for (const [c, w] of [[pal.ink, 25], [pal.scarf, 16]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(-12, -90); g.quadraticCurveTo(12, -78, 34, -92); g.stroke(); }
    // face
    const e = o.eye, big2 = e === 'wide' ? 1.28 : 1; for (const [x, y, rx, ry] of [[55, -130, 10, 14], [35, -128, 14, 16]]) { ell(g, x, y, rx * big2, ry * big2); g.lineWidth = 6; g.strokeStyle = pal.ink; g.stroke(); g.fillStyle = '#ffffff'; g.fill(); if (e === 'x') { g.lineWidth = 4.6; g.beginPath(); g.moveTo(x - 6, y - 6); g.lineTo(x + 6, y + 6); g.moveTo(x + 6, y - 6); g.lineTo(x - 6, y + 6); g.stroke(); } else { ell(g, x + (rx > 12 ? 5 : 3), y + (o.look ?? 0) * 6, e === 'wide' ? 4.6 : 7, e === 'wide' ? 4.6 : 7.6); g.fillStyle = pal.ink; g.fill(); if (e === 'happy') { g.fillStyle = bald >= 3 ? skin : white; g.beginPath(); g.ellipse(x, y + 13, rx * 1.5, 13, 0, 0, TAU); g.fill(); g.lineWidth = 5; g.beginPath(); g.arc(x, y + 7, rx * 0.95, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); } } }
    if (e === 'wide') { g.lineWidth = 6; g.strokeStyle = pal.ink; g.beginPath(); g.moveTo(22, -154); g.lineTo(38, -158); g.stroke(); }
    const op = o.beak * 0.55; g.lineWidth = 6; g.strokeStyle = pal.ink; ell(g, 53, -88 + op * 14, 8, 13, 0.1); g.stroke(); g.fillStyle = '#ef3340'; g.fill();
    for (const [a, pts, c] of [[op, [[50, -112], [80, -106], [52, -99]], '#e98010'], [-op * 0.5, [[48, -121], [88, -107], [50, -106]], '#ffb21f']]) { g.save(); g.translate(50, -108); g.rotate(a); g.translate(-50, 108); g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.stroke(); g.fillStyle = c; g.fill(); g.restore(); }
    wing(0, bald >= 3 ? skin : white);
  }
  const DX = KX * 62, DY = -KY * 62; // how deep the cart is
  function wheel(g, x, a) { ell(g, x, -19, 19, 19); g.fillStyle = pal.ink; g.fill(); ell(g, x, -19, 11, 11); g.fillStyle = '#cfd6e4'; g.fill(); g.strokeStyle = pal.ink; g.lineWidth = 4; g.beginPath(); for (let i = 0; i < 3; i++) { const b = a + (i * Math.PI) / 3; g.moveTo(x - 10 * Math.cos(b), -19 - 10 * Math.sin(b)); g.lineTo(x + 10 * Math.cos(b), -19 + 10 * Math.sin(b)); } g.stroke(); }
  const shell = (g) => { g.beginPath(); g.moveTo(-84, -86); g.quadraticCurveTo(-60, -78, -48, -70); g.lineTo(58, -70); g.quadraticCurveTo(100, -66, 96, -44); g.quadraticCurveTo(92, -24, 62, -24); g.lineTo(-62, -24); g.quadraticCurveTo(-88, -28, -84, -86); g.closePath(); };
  // place: puts the canvas in the frame of the cart; the far side of the cart is the same shape a bit deeper
  function cart(g, place, roll, inside) {
    g.save(); g.translate(DX, DY); place(); wheel(g, -46, roll); wheel(g, 50, roll); shell(g); g.lineJoin = 'round'; g.lineWidth = 11; g.strokeStyle = pal.ink; g.stroke(); g.fillStyle = rgba(shade(pal.cart, -0.42)); g.fill(); g.restore();
    if (inside) { g.save(); g.translate(DX / 2, DY / 2); place(); g.translate(-10, -30); inside(); g.restore(); }
    g.save(); place(); shell(g); g.lineJoin = 'round'; g.lineWidth = 11; g.strokeStyle = pal.ink; g.stroke(); g.fillStyle = pal.cart; g.fill(); g.save(); shell(g); g.clip(); g.fillStyle = '#ffffff'; g.fillRect(-100, -54, 210, 12); g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(-100, -76, 210, 10); g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(-100, -36, 210, 20); g.restore(); wheel(g, -46, roll); wheel(g, 50, roll); g.restore();
  }

  // ---------- the state: time and the loose feathers ----------
  let t = 0, nx = 0, climax = null; const events = [], curves = { speed: [], tempo: [] }, bits = [];
  const burst = (n, x, y, sp, size) => { for (let i = 0; i < n; i++) { const a = fx.range(0, TAU), v = fx.range(0.25, 1) * sp; bits.push({ x: x + fx.range(-20, 20), y: y + fx.range(-20, 20), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 160, l: fx.range(0.6, 1.15) * size, a: fx.range(0, TAU), w: fx.range(-5, 5), ph: fx.range(0, TAU), age: 0, life: fx.range(1.1, 2.2) }); } };
  const shakes = [...bump.filter((q) => q != null).map((q) => [q, 20]), [tEnd, 9]], hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
  const tent = Array.from({ length: 70 }, (_, i) => ({ x: -500 + hash(i, 5) * (X2 + 2600), y: hash(i, 6), k: Math.floor(hash(i, 7) * 3) }));

  // ---------- the background: sky, clouds, hills, a tent and a big wheel ----------
  function backdrop(g, c, tt) {
    const sky = g.createLinearGradient(0, 0, 0, 1500); sky.addColorStop(0, '#2f9fee'); sky.addColorStop(0.5, '#86d6ff'); sky.addColorStop(0.85, '#fff0c9'); g.fillStyle = sky; g.fillRect(0, 0, 1080, 1920);
    const hz = 960 + (GY - 175 - c[1]) * c[2], lay = (p, f) => { const ls = Math.exp(Math.log(c[2]) * p); g.save(); g.translate(540, hz); g.scale(ls, ls); g.translate(-540 - (c[0] - 540) * p, 0); f(); g.restore(); };
    lay(0.12, () => { for (let i = 0; i < 9; i++) { const x = -900 + ((i * 397) % 2900) + tt * (7 + (i % 3) * 3), y = -330 - ((i * 263) % 760), k = 0.7 + (i % 3) * 0.28; g.fillStyle = 'rgba(255,255,255,0.92)'; for (const [a, b, r] of [[0, 0, 52], [58, 8, 42], [-56, 10, 38], [22, -28, 44], [104, 18, 26], [-96, 20, 24]]) { ell(g, x + a * k, y + b * k, r * k * 1.15, r * k * 0.82); g.fill(); } } });
    lay(0.3, () => { g.fillStyle = '#7cc7a4'; g.beginPath(); g.moveTo(-2600, 60); for (let x = -2600; x <= 4600; x += 60) g.lineTo(x, -120 - 60 * Math.sin(x * 0.0041) - 34 * Math.sin(x * 0.011 + 1)); g.lineTo(4600, 60); g.closePath(); g.fill();
      g.save(); g.translate(900, -300); g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 9; ell(g, 0, 0, 178, 178); g.stroke(); g.lineWidth = 5; for (let i = 0; i < 12; i++) { const a = (i * TAU) / 12 + tt * 0.25; g.beginPath(); g.moveTo(0, 0); g.lineTo(178 * Math.cos(a), 178 * Math.sin(a)); g.stroke(); } for (let i = 0; i < 12; i++) { const a = (i * TAU) / 12 + tt * 0.25; g.fillStyle = ['#ff6b6b', '#ffd23f', '#5fb8ff'][i % 3]; ell(g, 178 * Math.cos(a), 178 * Math.sin(a) + 14, 17, 17); g.fill(); } g.lineWidth = 12; g.beginPath(); g.moveTo(-80, 320); g.lineTo(0, 0); g.lineTo(80, 320); g.stroke(); g.restore(); });
    lay(0.55, () => { g.fillStyle = '#4fae62'; g.beginPath(); g.moveTo(-1700, 70); for (let x = -1700; x <= 4600; x += 50) g.lineTo(x, -46 - 34 * Math.sin(x * 0.0062 + 2) - 16 * Math.sin(x * 0.017)); g.lineTo(4600, 70); g.closePath(); g.fill();
      for (const [x, k] of [[1190, 1.05], [2050, 1.2], [-420, 0.9]]) { g.save(); g.translate(x, 0); g.scale(k, k); for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#9a6bf2'; g.beginPath(); g.moveTo(0, -255); g.lineTo(-150 + i * 50, -120); g.lineTo(-100 + i * 50, -120); g.closePath(); g.fill(); g.beginPath(); g.moveTo(-150 + i * 50, -120); g.lineTo(-100 + i * 50, -120); g.lineTo(-92 + i * 46, 20); g.lineTo(-138 + i * 46, 20); g.closePath(); g.fill(); g.fillStyle = i % 2 ? '#e4dcff' : '#7a4bd6'; g.beginPath(); g.arc(-125 + i * 50, -120, 25, 0, Math.PI); g.fill(); } g.strokeStyle = '#7a5130'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, -250); g.lineTo(0, -318); g.stroke(); g.fillStyle = '#ffd23f'; g.beginPath(); g.moveTo(0, -318); g.lineTo(62 + 6 * Math.sin(tt * 7), -300); g.lineTo(0, -280); g.closePath(); g.fill(); g.restore(); } });
    const gr = g.createLinearGradient(0, hz, 0, 1920); gr.addColorStop(0, rgba(shade(pal.grass, 0.2))); gr.addColorStop(0.35, rgba(pal.grass)); gr.addColorStop(1, rgba(shade(pal.grass, -0.35))); g.fillStyle = gr; g.fillRect(0, hz, 1080, 1920 - hz + 2);
  }

  return {
    get t() { return t; }, get count() { return pose(t).pct; }, get countAt() { const k = tryAt(t); return k ? rel[k] - 0.06 : -9; }, get climax() { return climax; }, events, curves,
    step() {
      const h0 = 1 / fps; t += h0;
      while (nx < all.length && all[nx].t <= t + 1e-9) { const e = all[nx++], o = pose(e.t); if (e.x === 0.5) { const c = cam(e.t); e.x = +clamp((540 + (pr(o.x, o.h, o.z)[0] - c[0]) * c[2]) / 1080, 0.1, 0.9).toFixed(3); } events.push(e); if (e.type === 'climax') climax = tEnd; const hp = o.hen || [o.x - o.th * 100 * CS, o.h + o.tx * 100 * CS]; if (e.type === 'bonk') { const q = pr(hp[0], hp[1], o.z); burst(34, q[0], q[1], 780, 62); } if (e.type === 'loose') { const q = pr(hp[0], hp[1], o.z); burst(7, q[0], q[1], 330, 50); } }
      for (const p of bits) { p.age += h0; p.vx *= 0.93; p.vy = p.vy * 0.93 + 26; p.x += (p.vx + 60 * Math.sin(p.ph + p.age * 7)) * h0; p.y += p.vy * h0; p.a += p.w * h0; }
      for (let i = bits.length - 1; i >= 0; i--) if (bits[i].age > bits[i].life) bits.splice(i, 1);
      if (cut.some((q) => q != null && Math.abs(t - q) < h0 / 2 + 1e-9)) bits.length = 0;
      const o = pose(t), run = o.mode === 'track' && !o.wind, slow = 1 - 0.68 * smooth(tTop - 0.5, tTop - 0.2, t) * (1 - smooth(tTop + 0.35, tTop + 0.7, t));
      curves.speed.push(+(run ? (o.v / 1300) * slow : 0).toFixed(4)); curves.tempo.push(+(o.mode === 'air' ? (o.hurt ? 0 : 0.45) : o.wind ? 0 : (0.75 + 0.5 * clamp(o.v / 1200)) * (slow < 0.99 ? 0.4 : 1)).toFixed(4));
    },
    checksum() { const o = pose(t); return `${o.k}|${o.mode}|${o.x.toFixed(5)}|${o.h.toFixed(5)}|${bits.length}|${t.toFixed(5)}`; },
    proof() {
      return runs.map((r) => { const c = (2 * (r.h0 - R)) / (3 * R), want = c < 1 ? 180 - Math.acos(c) / DEG : null, got = r.off ? r.off.a / DEG : null; return r.off ? { name: `start at ${r.pct}%`, ok: want != null && Math.abs(got - want) < 0.4, detail: `falls off at ${got.toFixed(1)} degrees round the loop (formula ${want.toFixed(1)}), ${(180 - got).toFixed(1)} before the top` } : { name: `start at ${r.pct}%`, ok: r.press > -1e-9 && Math.abs(r.vTop ** 2 / (G * R) - 1) < 0.02, detail: `gets round: the track pushes with ${r.press.toFixed(3)} g at the least, speed at the top ${(r.vTop / Math.sqrt(G * R)).toFixed(3)} x the smallest that works` }; });
    },
    boxes(tt) { const out = []; for (const w of laid) if (tt > w.a + 0.3 && tt < w.b - 0.12) for (const l of w.laid) out.push({ kind: 'text', text: l.text, x: W / 2 - l.w / 2, y: l.y - l.size * 0.8, w: l.w, h: l.size * 1.1 }); return out; },
    draw(ctx) {
      const o = pose(t), c = cam(t), f = Math.round(t * fps); let sh = 0; for (const [a, s] of shakes) if (t >= a) sh = Math.max(sh, s * Math.exp(-9 * (t - a)));
      ctx.save(); ctx.scale(K, K); ctx.lineJoin = ctx.lineCap = 'round'; backdrop(ctx, c, t);
      ctx.save(); ctx.translate(540 + (hash(f, 1) - 0.5) * 2 * sh, 960 + (hash(f, 2) - 0.5) * 2 * sh); ctx.scale(c[2], c[2]); ctx.translate(-c[0], -c[1]);
      // grass: stripes and flowers
      for (const q of tent) { const y = GY - 150 + q.y * q.y * 620; ctx.fillStyle = ['#ffffff', '#ffe066', '#ff9ec4'][q.k]; const r = 4 + 9 * q.y; for (let i = 0; i < 5; i++) { ell(ctx, q.x + r * Math.cos((i * TAU) / 5), y + r * 0.7 * Math.sin((i * TAU) / 5), r * 0.62, r * 0.5); ctx.fill(); } ctx.fillStyle = '#ffb21f'; ell(ctx, q.x, y, r * 0.5, r * 0.42); ctx.fill(); }
      const post = (x0, h0, z, x1 = x0) => { const a = pr(x0, h0, z), b = pr(x1, 0, z); for (const [col, w] of [[pal.ink, 27], [pal.post, 17]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); } }, beam = (x0, h0, x1, h1, z) => { const a = pr(x0, h0, z), b = pr(x1, h1, z); for (const [col, w] of [[pal.ink, 17], [rgba(shade(pal.post, -0.12)), 9]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); } };
      const rampH = (x) => (x <= xA ? HT - (x - xT) * Math.tan(B) : RA - Math.sqrt(Math.max(0, RA * RA - (xF - x) ** 2)));
      // shadows on the grass
      ctx.fillStyle = 'rgba(20,60,30,0.22)'; ell(ctx, LX + 60, GY + 4, R * 1.12, 40); ctx.fill(); ell(ctx, 170, GY + 6, 330, 36); ctx.fill();
      // the big loop at the end, then the posts behind
      if (t > tEnd - 0.2) { ctx.fillStyle = 'rgba(20,60,30,0.22)'; ell(ctx, X2 + 260, GY - 20, R2 * 1.1, 130); ctx.fill(); const zb = D + 1.6 * D; for (const s of [-1, 1]) { const a = pr(X2 + s * R2 * 0.86, R2 * 0.55, zb), b = pr(X2 + s * R2 * 0.72, 0, zb); for (const [col, w] of [[pal.ink, 92], [pal.post, 62]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); } } drawRibbon(ctx, big, 0, big.length - 1, 3.4, false); }
      for (const z of [WZ]) { for (const x of [60, 160, 270]) post(x, rampH(x), z); beam(60, 330, 160, 40, z); }
      for (const s of [-1, 1]) post(LX + s * R * 0.98, R * 1.25, 90, LX + s * R * 1.2);
      // the track behind the cart, the cart, and the part of the loop that is in front of it when it rolls out
      const outside = o.mode === 'track' && o.s >= s4 - R * 0.9;
      { const zz = 0; for (const x of [-6, 100, 210]) post(x, rampH(x), zz); beam(-6, 420, 100, 200, zz); beam(100, 420, -6, 200, zz); beam(100, 190, 210, 20, zz); beam(-6, 190, 100, 20, zz); }
      drawRibbon(ctx, main, iTopQ, main.length - 1, 1, true); drawRibbon(ctx, main, 0, iTopQ + 1, 1, true);
      // the line at the height of the loop's top
      const showLine = t < tTop - 0.8; if (showLine) { const a = pr(at(sOf(100)).x + 40, 2 * R, WZ / 2), b = pr(LX + 30, 2 * R, WZ / 2); ctx.setLineDash([22, 20]); for (const [col, w] of [['rgba(29,26,43,0.55)', 13], ['#ffffff', 7]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(b[0], a[1]); ctx.stroke(); } ctx.setLineDash([]); }
      // the pulley and the rope that pulls the cart up
      { const a = pr(xT + 6, HT + 34, WZ / 2); if (o.wind) { const q = pr(o.x - o.tx * 74 - o.th * 40, o.h - o.th * 74 + o.tx * 40, o.z + WZ / 2); ctx.strokeStyle = pal.ink; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...q); ctx.stroke(); ctx.strokeStyle = '#d9c39a'; ctx.lineWidth = 4; ctx.stroke(); } ell(ctx, a[0], a[1], 30, 30); ctx.fillStyle = pal.ink; ctx.fill(); ell(ctx, a[0], a[1], 21, 21); ctx.fillStyle = '#b9c3d6'; ctx.fill(); ell(ctx, a[0], a[1], 7, 7); ctx.fillStyle = pal.ink; ctx.fill(); }

      const bald = Math.min(3, o.k + (o.hurt ? 1 : 0)), roll = (o.s ?? 0) / 19;
      if (o.mode === 'track') {
        const q = pr(o.x, o.h, o.z + (WZ - 62) / 2), place = () => ctx.transform(o.tx * CS, -o.th * CS, o.th * CS, o.tx * CS, 0, 0), age = t - tEnd, fast = clamp(o.v / 900), top = smooth(tTop - 0.42, tTop, t) * (1 - smooth(tTop + 0.3, tTop + 0.7, t));
        const doom = t > zoomAt - 0.35, cheer = o.done && !doom, eye = doom ? 'wide' : cheer ? 'happy' : o.wind ? 'ok' : top > 0.3 ? 'wide' : 'wide', hop = cheer ? 26 * Math.abs(Math.sin(age * 8.5)) + 22 : 0;
        const draw = () => { ctx.save(); ctx.translate(q[0], q[1]); cart(ctx, place, roll, () => { ctx.translate(0, -hop - 46 * top); hen(ctx, { bald, t, wind: 0.25 + 0.85 * fast, wing: cheer || top > 0.25 || (fast > 0.35 && !o.done) ? 1 : o.wind ? 0 : 0.12, beak: cheer ? 0.6 : o.wind ? 0 : 0.35 + 0.65 * fast, eye, look: doom ? -0.8 : o.wind ? 0.3 : 0, legs: top > 0.4 }); }); ctx.restore(); };
        draw(); if (outside) drawRibbon(ctx, main, iLoop, iNear, 1, true);
      } else {
        const q = pr(o.cart[0], o.cart[1], o.z + (WZ - 62) / 2), a = o.cart[2]; ctx.save(); ctx.translate(q[0], q[1]); cart(ctx, () => { ctx.scale(CS, CS); ctx.rotate(-a); ctx.translate(0, 46); }, roll, null); ctx.restore();
        const p = pr(o.hen[0], o.hen[1], o.z + WZ / 2), sq = o.hurt ? 1 - 0.32 * Math.exp(-10 * (t - bump[o.k])) : 1; ctx.save(); ctx.translate(p[0], p[1]); ctx.scale((2 - sq) * CS, sq * CS); ctx.rotate(-o.hen[2]); ctx.translate(-6, 76); hen(ctx, { bald, t, wind: 0.8, wing: o.hurt ? 0.45 : 1, beak: o.hurt ? 0.3 : 1, eye: o.hurt ? 'x' : 'wide', legs: true }); ctx.restore();
        if (o.hurt) for (let i = 0; i < 4; i++) { const an = t * 5 + (i * TAU) / 4, x = p[0] + 100 * Math.cos(an), y = p[1] - 118 + 28 * Math.sin(an); ctx.save(); ctx.translate(x, y); ctx.rotate(an); ctx.beginPath(); for (let s = 0; s < 10; s++) { const rr = s % 2 ? 9 : 21, aa = (s * TAU) / 10; ctx[s ? 'lineTo' : 'moveTo'](rr * Math.cos(aa), rr * Math.sin(aa)); } ctx.closePath(); ctx.lineWidth = 6; ctx.strokeStyle = pal.ink; ctx.stroke(); ctx.fillStyle = '#fff04a'; ctx.fill(); ctx.restore(); }
      }
      for (const p of bits) { ctx.save(); ctx.globalAlpha = clamp((p.life - p.age) * 4); plume(ctx, p.x, p.y, p.l, p.l * 0.27, p.a); ctx.restore(); }
      ctx.restore();

      // feathers wipe the picture between two tries
      for (const q of cut) { if (q == null) continue; const u = (t - q) / 0.24; if (Math.abs(u) > 1) continue; ctx.fillStyle = `rgba(255,253,246,${(1 - Math.abs(u) ** 1.5).toFixed(3)})`; ctx.fillRect(0, 0, 1080, 1920); for (let i = 0; i < 26; i++) { const x = hash(i, 11) * 1240 - 80, y = 960 + (hash(i, 12) - 0.5) * 2100 - u * 900 * (0.6 + 0.8 * hash(i, 13)); plume(ctx, x, y, 230 + 150 * hash(i, 14), 60, hash(i, 15) * TAU + u); } }
      ctx.restore();
      for (const w of laid) { if (t < w.a || t > w.b) continue; const s = ease.back((t - w.a) / 0.26), a = clamp((t - w.a) / 0.08) * clamp((w.b - t) / 0.1), my = (w.laid[0].y + w.laid[w.laid.length - 1].y) / 2; ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, my); ctx.scale(s, s); ctx.translate(-W / 2, -my); w.laid.forEach((l, i) => extruded(ctx, l.text, W / 2, l.y, { size: l.size, color: l.color, depth: i ? 0.075 : 0.045, depthColor: rgba(shade(l.color, -0.62)), outline: 0.1, outlineColor: '#000000', spacing: 0.02 })); ctx.restore(); }
    },
  };
}
