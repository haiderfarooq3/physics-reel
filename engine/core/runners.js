// Eight runners drawn in code for animal-race: side view, facing right, a dark outline round the whole figure, one bold
// colour each, legs that follow a gait. drawRunner(ctx, kind, p, o): the ground is y = 0, x = 0 is the middle of the body,
// one unit is about 1% of a big runner's length. p = strides run so far (the legs only depend on its fraction).
import { rgba, shade, mix, clamp, lerp } from './gfx.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, { sin, cos, hypot, min, max, floor } = Math;
export const INK = '#1c1326';

// ---------- small geometry ----------
// a closed soft shape through points
function blob(pts, k = 1 / 6) { const P = new Path2D(), n = pts.length; P.moveTo(pts[0][0], pts[0][1]); for (let i = 0; i < n; i++) { const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n], d = pts[(i + 2) % n]; P.bezierCurveTo(b[0] + (c[0] - a[0]) * k, b[1] + (c[1] - a[1]) * k, c[0] - (d[0] - b[0]) * k, c[1] - (d[1] - b[1]) * k, c[0], c[1]); } P.closePath(); return P; }
// a tube through [x, y, radius] points: limbs, necks, tails, trunks
function tube(pts, P = new Path2D()) {
  pts.forEach(([x, y, r], i) => {
    P.moveTo(x + r, y); P.arc(x, y, r, 0, TAU); if (!i) return;
    const [u, v, q] = pts[i - 1], d = hypot(x - u, y - v); if (d < 1e-3) return;
    const nx = -(y - v) / d, ny = (x - u) / d; P.moveTo(u + nx * q, v + ny * q); P.lineTo(u - nx * q, v - ny * q); P.lineTo(x - nx * r, y - ny * r); P.lineTo(x + nx * r, y + ny * r); P.closePath();
  });
  return P;
}
const poly = (pts) => { const P = new Path2D(); pts.forEach(([x, y], i) => (i ? P.lineTo(x, y) : P.moveTo(x, y))); P.closePath(); return P; };
const oval = (x, y, rx, ry, rot = 0) => { const P = new Path2D(); P.ellipse(x, y, rx, ry, rot, 0, TAU); return P; };
// a part drawn in its own coordinates (a head), put in place
const place = (P, x, y, rot = 0, s = 1) => { const Q = new Path2D(); Q.addPath(P, new DOMMatrix().translateSelf(x, y).rotateSelf(rot / RAD).scaleSelf(s)); return Q; };
// the middle joint of a two-bone limb from a to b; dir 1 = it points back (elbow), -1 = forward (knee)
function joint(ax, ay, bx, by, l1, l2, dir) { const dx = bx - ax, dy = by - ay, d = max(1e-6, hypot(dx, dy)), D = min(d, (l1 + l2) * 0.999), a = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(max(0, l1 * l1 - a * a)), ux = dx / d, uy = dy / d; return [ax + ux * a - uy * h * dir, ay + uy * a + ux * h * dir]; }
// smooth closed curve through [position 0..1, value] keys
function cyc(keys, q) {
  q = ((q % 1) + 1) % 1; const n = keys.length; let i = 0; while (i < n && keys[i][0] <= q) i++;
  const k = (j) => { const m = ((j % n) + n) % n; return [keys[m][0] + floor(j / n), keys[m][1]]; }, a = k(i - 2), b = k(i - 1), c = k(i), d = k(i + 1), w = c[0] - b[0], t = (q - b[0]) / w, m1 = ((c[1] - a[1]) / (c[0] - a[0])) * w, m2 = ((d[1] - b[1]) / (d[0] - b[0])) * w, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * b[1] + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * c[1] + (t3 - t2) * m2;
}

// ---------- legs ----------
// The foot runs round a flat loop whose lowest part lies under the ground: down there it is planted and goes back, then it
// lifts, swings forward and reaches out. PAW = how the last piece of the leg tilts on the way round.
const PAW = {
  front: [[0, -42], [0.15, -14], [0.25, 2], [0.35, 26], [0.5, 60], [0.72, 86], [0.88, 16]],
  hind: [[0, -46], [0.15, -36], [0.25, -24], [0.35, 10], [0.5, 50], [0.64, 62], [0.78, 26], [0.9, -24]],
};
function leg(A, q, C, front) {
  const th = TAU * q, deep = C.B * (1 - cos(Math.PI * C.duty)), [l1, l2, l3] = C.l; let x = A[0] + (C.x0 || 0) + C.A * cos(th), y = min(0, -(C.B - deep) + C.B * sin(th));
  const down = y > -0.01, a = cyc(PAW[front ? 'front' : 'hind'], q) * RAD * (C.fold ?? 1); let wx = x + sin(a) * l3, wy = y - cos(a) * l3;
  const dx = wx - A[0], dy = wy - A[1], d = hypot(dx, dy), m = (l1 + l2) * 0.985; if (d > m) { const k = 1 - m / d; wx -= dx * k; wy -= dy * k; x -= dx * k; y -= dy * k; }
  return { A, J: joint(A[0], A[1], wx, wy, l1, l2, front ? 1 : -1), W: [wx, wy], T: [x, y], a, down };
}
function legPath(L, r, foot = 4.6) { const [tx, ty] = L.T, a = L.down ? 0 : L.a, P = tube([[...L.A, r[0]], [...L.J, r[1]], [...L.W, r[2]], [tx, ty - r[3], r[3]]]); if (foot) tube([[tx, ty - r[3], r[3]], [tx + cos(a) * foot, ty - r[3] * 0.86 + sin(a) * foot, r[3] * 0.86]], P); return P; }

// ---------- the trunk of a four-legged runner: a bending spine with a height above and below it at each point ----------
function trunk(hip, sh, mid, st) {
  const C = [2 * mid[0] - (hip[0] + sh[0]) / 2, 2 * mid[1] - (hip[1] + sh[1]) / 2], len = hypot(sh[0] - hip[0], sh[1] - hip[1]);
  const at = (u) => { const w = clamp(u), k = 1 - w, tx = 2 * k * (C[0] - hip[0]) + 2 * w * (sh[0] - C[0]), ty = 2 * k * (C[1] - hip[1]) + 2 * w * (sh[1] - C[1]), d = hypot(tx, ty) || 1, e = (u - w) * len; return [k * k * hip[0] + 2 * k * w * C[0] + w * w * sh[0] + (tx / d) * e, k * k * hip[1] + 2 * k * w * C[1] + w * w * sh[1] + (ty / d) * e, ty / d, -tx / d]; };
  const rad = (u, i) => { let j = 0; while (j < st.length - 2 && st[j + 1][0] < u) j++; const a = st[j], b = st[j + 1]; return lerp(a[i], b[i], clamp((u - a[0]) / (b[0] - a[0]))); };
  const on = (u, v) => { const [x, y, nx, ny] = at(u), r = v >= 0 ? rad(u, 1) * v : rad(u, 2) * v; return [x + nx * r, y + ny * r]; };
  return { path: blob([...st.map(([u]) => on(u, 1)), ...st.slice().reverse().map(([u]) => on(u, -1))]), belly: (v0, v1) => blob([...st.map(([u]) => on(u, v0)), ...st.slice().reverse().map(([u]) => on(u, v1))]), on };
}

// ---------- paint: far limbs, then one outline round everything near, then the colours, then the details ----------
function paint(ctx, { far = [], main, after, w, ink = INK }) {
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = ink;
  for (const list of [far, main]) { ctx.lineWidth = w * 2; for (const [p] of list) ctx.stroke(p); for (const [p, c, edge] of list) { if (edge) { ctx.save(); ctx.strokeStyle = edge; ctx.lineWidth = w * 0.8; ctx.stroke(p); ctx.restore(); } ctx.fillStyle = c; ctx.fill(p); } }
  if (after) after();
}
export function eye(ctx, x, y, r, o = {}) { // a white eye that looks ahead; o.shut 0..1 closes it; o.eyes collects where the eyes are
  if (o.eyes) o.eyes.push([x, y, r]);
  const k = 1 - (o.shut || 0); ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(x, y, r * 1.28, max(0.5, r * 1.28 * k), 0, 0, TAU); ctx.fill(); if (k < 0.25) return;
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(x, y, r, r * k, 0, 0, TAU); ctx.fill();
  ctx.save(); ctx.clip(); ctx.fillStyle = '#17101f'; ctx.beginPath(); ctx.arc(x + r * (0.34 + (o.lx || 0) * 0.3), y + r * (o.ly || 0) * 0.4, r * 0.58, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + r * 0.1, y - r * 0.32, r * 0.2, 0, TAU); ctx.fill(); ctx.restore();
}
const dot = (ctx, x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };

// ---------- the three that gallop ----------
const GALLOP = {
  cheetah: {
    c: '#ffa51f', light: '#ffe9bd', ink: '#2a1406', len: 56, hip: 47, sh: 46, flex: 0.11, arch: [2.5, 6.5], bob: 2.4, pitch: 4.5,
    st: [[-0.2, 4, 5], [-0.08, 11, 12], [0.12, 13.5, 12], [0.4, 11.5, 9.5], [0.66, 12, 12.5], [0.92, 13, 17.5], [1.12, 9.5, 14], [1.24, 3, 6]],
    front: { A: 44, B: 17, duty: 0.2, l: [20, 21, 9], x0: 2, r: [7.6, 5.2, 3.8, 3.5] }, hind: { A: 46, B: 16, duty: 0.2, l: [22, 22, 13], x0: -1, r: [11, 6.6, 4, 3.5] }, lag: [0.09, 0.1],
    head: [28, -18],
  },
  greyhound: {
    c: '#eef1f8', light: '#ffffff', ink: '#1b2030', len: 56, hip: 50, sh: 48, flex: 0.1, arch: [4, 7], bob: 2.4, pitch: 4.5,
    st: [[-0.2, 3, 5], [-0.08, 10, 11], [0.12, 13, 11], [0.4, 12, 6.5], [0.62, 12, 11], [0.86, 12.5, 19], [1.08, 10, 17], [1.22, 3, 7]],
    front: { A: 44, B: 17, duty: 0.2, l: [21, 23, 10], x0: 3, r: [6.8, 4.4, 3.1, 3] }, hind: { A: 47, B: 16, duty: 0.2, l: [23, 24, 14], x0: -1, r: [11, 5.6, 3.3, 3] }, lag: [0.09, 0.1],
    head: [31, -25],
  },
  horse: {
    c: '#b8461a', light: '#d9672f', ink: '#260d05', len: 62, hip: 60, sh: 58, flex: 0.025, arch: [0, 1.5], bob: 2.6, pitch: 5.5,
    st: [[-0.24, 6, 6], [-0.1, 16, 17], [0.12, 18, 19], [0.42, 14, 18], [0.7, 14.5, 19.5], [0.95, 17, 22], [1.14, 12, 17], [1.26, 4, 7]],
    front: { A: 42, B: 17, duty: 0.22, l: [22, 27, 14], x0: 3, r: [9, 6, 4.4, 4.2] }, hind: { A: 42, B: 15, duty: 0.22, l: [25, 26, 18], x0: -2, r: [14, 8, 4.8, 4.2] }, lag: [0.13, 0.16],
    head: [33, -33],
  },
};
function gallop(ctx, kind, p, o) {
  const G = GALLOP[kind], s = -cos(TAU * p), w = o.w, dark = rgba(shade(G.c, -0.34)), L = G.len * (1 + G.flex * s), bob = G.bob * cos(2 * TAU * p), tilt = sin(G.pitch * RAD * sin(TAU * p)) * (L / 2);
  const hip = [-L / 2, -G.hip - bob + tilt], sh = [L / 2, -G.sh - bob - tilt], mid = [0, (hip[1] + sh[1]) / 2 - G.arch[0] + G.arch[1] * s], B = trunk(hip, sh, mid, G.st);
  const F = (q, dy = 0) => leg([sh[0] - 3, sh[1] + 5 + dy], q, G.front, true), H = (q, dy = 0) => leg([hip[0] + 1, hip[1] + 3 + dy], q, G.hind, false), hoof = kind === 'horse';
  const nearH = H(p), farH = H(p - G.lag[0], -2), nearF = F(p + 0.5), farF = F(p + 0.5 + G.lag[1], -2), foot = hoof ? 0 : 4.8, LP = (l, C) => legPath(l, C.r, foot);
  const head = [sh[0] + G.head[0] + 1.5 * s, -G.sh + G.head[1] - bob * 0.5 - tilt * 0.75], far = [], main = [], hooves = (l) => { const [x, y] = l.T, a = l.down ? 0 : l.a; return tube([[x, y - 5.2, 4.6], [x + cos(a) * 2.4, y - 4.2 + sin(a) * 2.4, 4.9]]); };
  for (const [l, C] of [[farH, G.hind], [farF, G.front]]) { far.push([LP(l, C), dark]); if (hoof) far.push([hooves(l), '#2d211c']); }
  const tb = B.on(-0.14, 0.45), wav = (i, k = 1) => sin(TAU * p - i * 0.55) * k;
  if (kind === 'cheetah') {
    const T = Array.from({ length: 12 }, (_, i) => [tb[0] - i * 5.6, tb[1] + 1 - 11 * sin(i * 0.2) + wav(i, i * 0.55), 4.3 - i * 0.08]), hd = head;
    main.push([tube(T), G.c], [tube([[sh[0] + 1, sh[1] - 1, 12.5], [head[0] - 3, head[1] + 3, 9.5]]), G.c], [oval(hd[0] - 6, hd[1] - 9.5, 4.8, 4.6), G.c], [oval(hd[0] + 1, hd[1] - 10, 4.8, 4.6), G.c], [tube([[hd[0], hd[1], 11.2], [hd[0] + 11, hd[1] + 4, 6.4]]), G.c]);
    main.push([B.path, G.c], [LP(nearH, G.hind), G.c], [LP(nearF, G.front), G.c]);
    paint(ctx, { far, main, w, ink: G.ink, after() {
      ctx.save(); ctx.clip(B.path); ctx.fillStyle = G.light; ctx.fill(B.belly(-0.45, -1.3)); ctx.restore();
      ctx.fillStyle = '#5a2a08'; for (const [u, v, r] of [[-0.06, 0.55, 2.3], [0.06, 0.05, 2.3], [0.1, 0.72, 2.2], [0.22, 0.38, 2.4], [0.3, 0.8, 2], [0.36, 0.02, 2.2], [0.44, 0.55, 2.3], [0.55, 0.15, 2.2], [0.58, 0.8, 2.1], [0.68, 0.45, 2.4], [0.78, 0.02, 2.3], [0.82, 0.74, 2.2], [0.92, 0.36, 2.3], [1.03, 0.0, 2.1], [1.04, 0.7, 2]]) { const [x, y] = B.on(u, v); dot(ctx, x, y, r); }
      for (const l of [nearH, nearF]) for (const k of [0.3, 0.72]) dot(ctx, lerp(l.A[0], l.J[0], k) + (k < 0.5 ? 3 : -1.5), lerp(l.A[1], l.J[1], k), 2);
      for (const i of [7, 9]) dot(ctx, T[i][0], T[i][1], T[i][2] + 0.3); ctx.fillStyle = '#2a1406'; dot(ctx, T[10][0], T[10][1], T[10][2]); ctx.fillStyle = '#fff'; dot(ctx, T[11][0], T[11][1], T[11][2] + 0.2);
      ctx.fillStyle = G.light; ctx.fill(tube([[hd[0] + 5, hd[1] + 5.4, 4.6], [hd[0] + 11.4, hd[1] + 5.6, 4.6]])); ctx.fillStyle = '#2a1406'; dot(ctx, hd[0] + 16.4, hd[1] + 1.7, 2.5);
      ctx.strokeStyle = '#2a1406'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(hd[0] + 6.6, hd[1]); ctx.quadraticCurveTo(hd[0] + 9.4, hd[1] + 4, hd[0] + 8, hd[1] + 8.6); ctx.stroke(); ctx.fillStyle = '#5a2a08'; dot(ctx, hd[0] - 6, hd[1] - 9.2, 2.2); eye(ctx, hd[0] + 4.4, hd[1] - 2.6, 3.4, o);
    } });
    return;
  }
  if (kind === 'greyhound') {
    const T = Array.from({ length: 9 }, (_, i) => [tb[0] - i * 5.6 + i * i * 0.12, tb[1] + 2 + 8 * sin(i * 0.36) + wav(i, i * 0.5), 3.2 - i * 0.2]), skull = [head[0], head[1]], nose = [head[0] + 23, head[1] + 5.5];
    main.push([tube(T), G.c], [tube([[sh[0] + 2, sh[1] - 2, 11.5], [sh[0] + 15, sh[1] - 14, 8], [head[0] - 1, head[1] + 1.5, 7]]), G.c], [tube([[head[0] - 3, head[1] - 5, 3.6], [head[0] - 12, head[1] - 6.6 + wav(0, 1.6), 2.4]]), '#8f9ab5'], [tube([[...skull, 8], [head[0] + 12, head[1] + 3, 5.2], [...nose, 3.4]]), G.c]);
    main.push([B.path, G.c], [LP(nearH, G.hind), G.c], [LP(nearF, G.front), G.c]);
    paint(ctx, { far, main, w, ink: G.ink, after() {
      ctx.save(); ctx.clip(B.path); ctx.fillStyle = 'rgba(110,126,166,0.30)'; ctx.fill(B.belly(-0.35, -1.4)); ctx.restore(); ctx.strokeStyle = 'rgba(70,84,120,0.55)'; ctx.lineWidth = 1.6; for (const u of [0.6, 0.7, 0.8]) { const a = B.on(u, 0.1), b = B.on(u + 0.03, -0.62); ctx.beginPath(); ctx.moveTo(...a); ctx.quadraticCurveTo(a[0] - 3, (a[1] + b[1]) / 2, ...b); ctx.stroke(); }
      const c0 = [lerp(sh[0] + 15, head[0], 0.35), lerp(sh[1] - 14, head[1], 0.35)]; ctx.save(); ctx.translate(c0[0], c0[1]); ctx.rotate(-0.72); ctx.fillStyle = '#ff3b57'; ctx.fillRect(-2.6, -8.4, 5.2, 16.8); ctx.restore();
      ctx.fillStyle = '#1b2030'; dot(ctx, nose[0] + 2.6, nose[1] - 0.8, 2.3); eye(ctx, head[0] + 4, head[1] - 1.8, 2.9, o);
    } });
    return;
  }
  // horse
  const hd = head, ang = 0.62 - tilt * 0.012, u = [cos(ang), sin(ang)], muz = [hd[0] + u[0] * 25, hd[1] + u[1] * 25], hair = '#ffd68a', nk = [[sh[0] + 1, sh[1] - 4, 17], [sh[0] + 17, sh[1] - 19, 12.5], [hd[0], hd[1], 9.5]];
  const T = Array.from({ length: 9 }, (_, i) => [tb[0] - 2 - i * 5.2, tb[1] + 1 + i * i * 0.34 - 5 * sin(i * 0.42) + wav(i, i * 0.7), 4.6 + 3.4 * sin(i * 0.42)]);
  const mane = blob([[hd[0] + 5, hd[1] - 9], [hd[0] - 6, hd[1] - 14], ...[0, 1, 2, 3].flatMap((i) => { const k = (i + 0.6) / 4, x = lerp(hd[0] - 5, sh[0] - 8, k), y = lerp(hd[1] - 7, sh[1] - 17, k), z = wav(i, 2.6); return [[x - 9, y - 9 + z], [x - 6, y - 1 + z * 0.4]]; }), [sh[0] + 4, sh[1] - 8], [hd[0] - 2, hd[1] + 4]], 0.12);
  main.push([tube(T), hair], [mane, hair], [poly([[hd[0] - 7, hd[1] - 6], [hd[0] - 5.5, hd[1] - 19], [hd[0] + 1.5, hd[1] - 8]]), G.c], [tube(nk), G.c], [tube([[hd[0], hd[1], 10.5], [hd[0] + u[0] * 12, hd[1] + u[1] * 12, 8.4], [...muz, 6.4]]), G.c]);
  main.push([B.path, G.c], [LP(nearH, G.hind), G.c], [LP(nearF, G.front), G.c], [hooves(nearH), '#3a2a22'], [hooves(nearF), '#3a2a22']);
  paint(ctx, { far, main, w, ink: G.ink, after() {
    ctx.save(); ctx.clip(B.path); ctx.fillStyle = 'rgba(60,12,0,0.22)'; ctx.fill(B.belly(-0.5, -1.4)); ctx.fillStyle = 'rgba(255,190,130,0.28)'; ctx.fill(B.belly(1.2, 0.62)); ctx.restore();
    for (const l of [nearH, nearF]) { ctx.strokeStyle = '#fff3e0'; ctx.lineWidth = 7.4; ctx.beginPath(); ctx.moveTo(lerp(l.W[0], l.T[0], 0.42), lerp(l.W[1], l.T[1], 0.42)); ctx.lineTo(lerp(l.W[0], l.T[0], 0.6), lerp(l.W[1], l.T[1], 0.6)); ctx.stroke(); }
    ctx.save(); ctx.translate(hd[0], hd[1]); ctx.rotate(ang); ctx.fillStyle = '#fff3e0'; ctx.fill(tube([[4, -7.4, 1.9], [23, -4.6, 1.7]])); ctx.fillStyle = 'rgba(60,12,0,0.35)'; ctx.fill(tube([[25, 2.4, 3.4], [28, 0.6, 3.4]])); ctx.fillStyle = '#260d05'; dot(ctx, 28, -1.6, 1.6); ctx.restore();
    eye(ctx, hd[0] + 4.4, hd[1] - 1.4, 3.3, o);
  } });
}

// ---------- the human: a sprinter ----------
const RUN = { thigh: [[0, 27], [0.11, 4], [0.22, -26], [0.32, -27], [0.45, 8], [0.58, 52], [0.7, 71], [0.84, 56]], knee: [[0, 16], [0.11, 26], [0.22, 12], [0.32, 62], [0.45, 122], [0.58, 112], [0.7, 82], [0.84, 38]], foot: [[0, 12], [0.11, 0], [0.22, 48], [0.32, 62], [0.5, 30], [0.7, 4], [0.86, -6]] };
function human(ctx, p, o) {
  const skin = '#8f5636', far1 = rgba(shade(skin, -0.3)), kit = '#ff2f4f', kit2 = rgba(shade(kit, -0.32)), w = o.w, bob = 2.2 * cos(2 * TAU * (p - 0.36)), H = [-2, -52 - bob], lean = 0.21, N = [H[0] + sin(lean) * 31, H[1] - cos(lean) * 31];
  const limb = (q) => { const a = cyc(RUN.thigh, q) * RAD, k = cyc(RUN.knee, q) * RAD, f = cyc(RUN.foot, q) * RAD, K = [H[0] + sin(a) * 24, H[1] + cos(a) * 24], b = a - k, A = [K[0] + sin(b) * 24, K[1] + cos(b) * 24], g = f * 0.75 + (b < -0.2 ? -b * 0.35 : 0); return { K, A, T: [A[0] + cos(g) * 9.5, A[1] + 2.6 + sin(g) * 9.5] }; };
  const arm = (q) => { const a = (-14 + 58 * cos(TAU * q)) * RAD, e = (94 + 18 * cos(TAU * q)) * RAD, S = [N[0] - 1, N[1] + 5], E = [S[0] + sin(a) * 15, S[1] + cos(a) * 15], h = [E[0] + sin(a + e) * 14, E[1] + cos(a + e) * 14]; return { S, E, h }; };
  const parts = (L, A, c1, c2, c3) => ({ leg: [[tube([[...H, 8], [...L.K, 5.4], [...L.A, 3.6]]), c1], [tube([[...H, 8.6], [lerp(H[0], L.K[0], 0.52), lerp(H[1], L.K[1], 0.52), 7.6]]), c2], [tube([[L.A[0], L.A[1] + 1.4, 3.8], [...L.T, 3.1]]), c3]], arm: [[tube([[...A.S, 5], [...A.E, 4], [...A.h, 3.2]]), c1], [oval(...A.h, 4.2, 4), c1]] });
  const near = parts(limb(p), arm(p + 0.5), skin, kit, '#ffffff'), back = parts(limb(p + 0.5), arm(p), far1, kit2, '#c9ccd8'), hd = [N[0] + 4.5, N[1] - 12.5];
  const torso = blob([[H[0] - 8.5, H[1] + 2], [H[0] - 8, H[1] - 12], [N[0] - 10, N[1] + 8], [N[0] - 7, N[1]], [N[0] + 5, N[1] + 0.5], [N[0] + 9.6, N[1] + 9], [H[0] + 9.5, H[1] - 11], [H[0] + 8, H[1] + 3]]);
  paint(ctx, { far: [...back.arm, ...back.leg], main: [[tube([[N[0] + 0.5, N[1] + 3, 4.6], [hd[0] - 1, hd[1] + 4, 4.6]]), skin], [oval(hd[0], hd[1], 9, 10), skin], [torso, kit], ...near.leg, ...near.arm.map(([q, c]) => [q, c, 'rgba(40,16,10,0.75)'])], w, after() {
    ctx.save(); ctx.clip(oval(hd[0], hd[1], 9.1, 10.1)); ctx.fillStyle = '#20130f'; ctx.fill(blob([[hd[0] - 12, hd[1] + 3], [hd[0] - 12, hd[1] - 13], [hd[0] + 11, hd[1] - 13], [hd[0] + 8, hd[1] - 5.2], [hd[0] - 1, hd[1] - 5], [hd[0] - 4, hd[1] + 2]])); ctx.restore();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(N[0] + 0.5, N[1] + 12); ctx.lineTo(H[0] + 0.6, H[1] - 6); ctx.stroke(); eye(ctx, hd[0] + 4.6, hd[1] - 0.4, 2.5, o); ctx.strokeStyle = '#3d1c10'; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.moveTo(hd[0] + 3.4, hd[1] + 5.6); ctx.lineTo(hd[0] + 7.4, hd[1] + 4.8); ctx.stroke();
    const A = arm(p + 0.5); ctx.fillStyle = skin; ctx.fill(tube([[...A.S, 4.8], [...A.E, 3.8], [...A.h, 3]])); ctx.fillStyle = kit; ctx.fill(oval(A.S[0], A.S[1], 5, 5.2)); ctx.fillStyle = skin; ctx.fill(oval(...A.h, 4, 3.8));
  } });
}

// ---------- the iguana ----------
function iguana(ctx, p, o) {
  const c = '#8ee03a', band = '#2f8a34', ink = '#0f2a12', w = o.w, bob = 1.3 * cos(2 * TAU * p), hip = [-23, -27 - bob], sh = [23, -29 - bob], B = trunk(hip, sh, [0, -28.5 - bob], [[-0.22, 5, 4.5], [0, 9.5, 8.5], [0.35, 11, 10.5], [0.7, 11, 10.5], [1, 9.5, 8.5], [1.2, 6.5, 6]]);
  const C = { A: 25, B: 10.5, duty: 0.27, l: [15.5, 16, 7], r: [5.4, 3.7, 2.8, 2.3], fold: 0.85 }, F = (q, dy = 0) => legPath(leg([sh[0] - 2, sh[1] + 3 + dy], q, C, true), C.r, 7), H = (q, dy = 0) => legPath(leg([hip[0] + 2, hip[1] + 3 + dy], q, { ...C, A: 28, l: [17.5, 17, 8.5] }, false), [7, 4.2, 2.9, 2.3], 8.4), dark = rgba(shade(c, -0.36));
  const T = Array.from({ length: 16 }, (_, i) => [hip[0] - 4 - i * 5.1, hip[1] + 1 - 10 * sin(i * 0.13) + sin(TAU * p - i * 0.42) * i * 0.32, max(1, 8 - i * 0.5)]), hd = [sh[0] + 19, sh[1] - 6];
  const spikes = (list, h) => list.map(([x, y, k]) => [poly([[x - 3.4, y + 2.5], [x - 3.8, y - h * k], [x + 2.8, y + 2.5]]), band]), top = [0.05, 0.22, 0.39, 0.56, 0.73, 0.9].map((u) => [...B.on(u, 0.96), 1]);
  const head = place(blob([[-9, -6], [0, -9.5], [9, -6.5], [19, -0.5], [19.5, 3.4], [9, 6.6], [-3, 8.6], [-10, 5]]), hd[0], hd[1], -0.08);
  paint(ctx, { ink, w, far: [[H(p + 0.5, -2), dark], [F(p, -2), dark]], main: [...spikes(top, 9), ...spikes(T.slice(1, 7).map(([x, y, r]) => [x, y - r + 0.5, 0.7]), 8), [tube(T), c], [tube([[sh[0], sh[1], 9], [hd[0] - 3, hd[1] + 1, 7.4]]), c], [oval(hd[0] - 2, hd[1] + 9.5, 5.4, 6), rgba(mix(c, '#ffb52e', 0.55))], [head, c], [B.path, c], [H(p), c], [F(p + 0.5), c]], after() {
    ctx.save(); ctx.clip(B.path); ctx.strokeStyle = band; ctx.lineWidth = 4.2; for (const u of [0.02, 0.24, 0.46, 0.68, 0.9]) { const a = B.on(u, 1.1), b = B.on(u + 0.03, -0.35); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); } ctx.fillStyle = 'rgba(255,255,190,0.35)'; ctx.fill(B.belly(-0.55, -1.4)); ctx.restore();
    ctx.strokeStyle = band; ctx.lineCap = 'butt'; for (let i = 1; i < 15; i += 2) { const [x, y, r] = T[i], a = Math.atan2(T[i + 1][1] - y, T[i + 1][0] - x) + Math.PI / 2; ctx.lineWidth = 4 - i * 0.12; ctx.beginPath(); ctx.moveTo(x - cos(a) * r, y - sin(a) * r); ctx.lineTo(x + cos(a) * r, y + sin(a) * r); ctx.stroke(); } ctx.strokeStyle = ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(hd[0] + 19, hd[1] + 1.6); ctx.lineTo(hd[0] + 5, hd[1] + 3.6); ctx.stroke(); eye(ctx, hd[0] + 4.6, hd[1] - 3.2, 3.1, o);
  } });
}

// ---------- the elephant: fast legs, but one foot always stays down ----------
function elephant(ctx, p, o) {
  const c = '#aba6dc', ink = '#1f1a38', dark = rgba(shade(c, -0.3)), w = o.w, bob = 1.8 * cos(2 * TAU * (p - 0.1)), hip = [-24, -55 - bob * 0.5], sh = [22, -59 - bob], B = trunk(hip, sh, [0, -60 - bob * 0.7], [[-0.42, 10, 11], [-0.2, 20, 22], [0.1, 24, 25], [0.5, 25, 26], [0.9, 24, 24], [1.2, 15, 18]]);
  const C = { A: 18, B: 8, duty: 0.44, l: [20, 21, 7], r: [12.5, 10.4, 9.4, 9.6], fold: 0.4 }, foot = (l) => { const [x, y] = l.T; return tube([[...l.A, 13], [...l.J, 10.6], [...l.W, 9.4], [x, y - 8.6, 9.2]], poly([[x - 9.6, y - 9], [x + 9.4, y - 9], [x + 10.8, y], [x - 10, y]])); };
  const F = (q, dy = 0) => leg([sh[0] - 3, sh[1] + 16 + dy], q, C, true), H = (q, dy = 0) => leg([hip[0] - 1, hip[1] + 14 + dy], q, C, false), nh = H(p), nf = F(p + 0.24), fh = H(p + 0.5, -2), ff = F(p + 0.74, -2), hd = [sh[0] + 24, sh[1] - 10 + bob * 0.4], flap = 0.5 + 0.5 * sin(TAU * p + 0.6), sw = sin(TAU * p);
  const trunkP = Array.from({ length: 13 }, (_, i) => { const k = i / 12, a = 1.35 - 2.3 * k * k + sw * 0.16 * k; return [k, a]; }).reduce((P, [k, a]) => { const q = P.length ? P[P.length - 1] : [hd[0] + 11, hd[1] + 5]; P.push([q[0] + cos(a) * 4.7, q[1] + sin(a) * 4.7, 8.6 - 4.4 * k]); return P; }, []);
  const ear = blob([[hd[0] - 6, hd[1] - 13], [hd[0] - 15 - flap * 5, hd[1] - 15], [hd[0] - 23 - flap * 6, hd[1] - 4], [hd[0] - 19 - flap * 4, hd[1] + 12], [hd[0] - 9, hd[1] + 15], [hd[0] - 3, hd[1] + 3]]), tail = [[hip[0] - 21, hip[1] - 8, 2.6], [hip[0] - 28, hip[1] + 2 + sw * 2, 2.2], [hip[0] - 31 - sw * 2, hip[1] + 14, 2]];
  paint(ctx, { ink, w, far: [[foot(fh), dark], [foot(ff), dark]], main: [[tube(tail), c], [oval(tail[2][0], tail[2][1] + 3, 3.4, 5), ink], [tube(trunkP), c], [tube([[hd[0] + 12, hd[1] + 13, 3], [hd[0] + 21, hd[1] + 17, 2.4], [hd[0] + 27, hd[1] + 14, 1.4]]), '#fff6df'], [blob([[hd[0] - 17, hd[1] - 6], [hd[0] - 9, hd[1] - 20], [hd[0] + 3, hd[1] - 21], [hd[0] + 14, hd[1] - 12], [hd[0] + 19, hd[1] + 3], [hd[0] + 13, hd[1] + 14], [hd[0] - 2, hd[1] + 17], [hd[0] - 15, hd[1] + 10]]), c], [B.path, c], [foot(nh), c], [foot(nf), c]], after() {
    ctx.save(); ctx.clip(B.path); ctx.fillStyle = 'rgba(30,20,70,0.16)'; ctx.fill(B.belly(-0.35, -1.3)); ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill(B.belly(1.2, 0.6)); ctx.restore();
    ctx.fillStyle = '#fff6df'; for (const l of [nh, nf]) for (const d of [-1, 4, 8.4]) { ctx.beginPath(); ctx.ellipse(l.T[0] + d, l.T[1] - 2.4, 2, 2.4, 0, Math.PI, TAU); ctx.fill(); }
    ctx.lineWidth = w * 1.5; ctx.strokeStyle = ink; ctx.stroke(ear); ctx.fillStyle = rgba(shade(c, 0.12)); ctx.fill(ear); ctx.save(); ctx.clip(ear); ctx.fillStyle = 'rgba(255,150,185,0.55)'; ctx.fill(blob([[hd[0] - 9, hd[1] - 9], [hd[0] - 15 - flap * 4, hd[1] - 9], [hd[0] - 19 - flap * 4, hd[1] + 1], [hd[0] - 13, hd[1] + 9]])); ctx.restore();
    ctx.strokeStyle = 'rgba(31,26,56,0.5)'; ctx.lineWidth = 1.5; for (const i of [3, 5, 7, 9]) { const [x, y, r] = trunkP[i], q = trunkP[i - 1], a = Math.atan2(y - q[1], x - q[0]) + Math.PI / 2; ctx.beginPath(); ctx.moveTo(x - cos(a) * r * 0.9, y - sin(a) * r * 0.9); ctx.lineTo(x + cos(a) * r * 0.1, y + sin(a) * r * 0.1); ctx.stroke(); } eye(ctx, hd[0] + 7.6, hd[1] - 5, 3.2, o);
  } });
}

// ---------- the tortoise (a leopard tortoise): also used big, then o.fine adds the small things ----------
function tortoise(ctx, p, o) {
  const shell = '#f0c763', mark = '#5a3412', skin = '#c9a94e', ink = '#241505', dark = rgba(shade(skin, -0.34)), w = o.w, fine = o.fine, bob = 0.9 * sin(2 * TAU * p), y0 = -18 - bob;
  const C = { A: o.reach || 13, duty: 0.62 }, L = (ax, q, dy = 0, front) => { const u = ((q % 1) + 1.25) % 1; let x, y; if (u < C.duty / 2 + 0.5 && u > 0.5 - C.duty / 2) { x = C.A * (1 - 2 * (u - 0.5 + C.duty / 2) / C.duty); y = 0; } else { const v = ((u - 0.5 - C.duty / 2 + 1) % 1) / (1 - C.duty); x = C.A * (-1 + 2 * (0.5 - 0.5 * cos(Math.PI * v))); y = -6.5 * sin(Math.PI * v); } const top = [ax, y0 + 1 + dy], T = [ax + x, y + dy]; return { P: tube([[...top, 7.6], [ax + x * 0.55 + (front ? 2.2 : -2.2), (top[1] + T[1]) / 2 - 1, 6.9], [T[0], T[1] - 5.8, 6.2]], poly([[T[0] - 6.2, T[1] - 6], [T[0] + 6.2, T[1] - 6], [T[0] + 7.6, T[1]], [T[0] - 6.6, T[1]]])), T }; };
  const nh = L(-22, p, 0, false), nf = L(21, p + 0.5, 0, true), fh = L(-19, p + 0.5, -2.4, false), ff = L(24, p, -2.4, true), stretch = 1.6 * sin(2 * TAU * p + 1), hd = [49 + stretch, -32 - bob * 1.4], rim = [[-41, y0 + 1], [-36, y0 - 7], [-30, y0 - 21], [-16, y0 - 36], [2, y0 - 41], [20, y0 - 34], [33, y0 - 19], [39, y0 - 6], [42, y0 + 2], [30, y0 + 5], [0, y0 + 6], [-30, y0 + 5]], S = blob(rim);
  paint(ctx, { ink, w, far: [[fh.P, dark], [ff.P, dark]], main: [[tube([[-38, y0 + 2, 4], [-46, y0 + 6 + sin(TAU * p), 2]]), skin], [tube([[28, y0 - 2, 9], [39 + stretch * 0.6, y0 - 7, 7.8], [hd[0] - 2, hd[1] + 2, 7.4]]), skin], [blob([[hd[0] - 9, hd[1] - 5], [hd[0] - 1, hd[1] - 9.4], [hd[0] + 8, hd[1] - 6.6], [hd[0] + 12.4, hd[1] + 0.6], [hd[0] + 9.6, hd[1] + 6.2], [hd[0] - 1, hd[1] + 8], [hd[0] - 9, hd[1] + 6]]), skin], [nh.P, skin], [nf.P, skin], [S, shell]], after() {
    ctx.save(); ctx.clip(S); const g = ctx.createLinearGradient(0, y0 - 42, 0, y0 + 6); g.addColorStop(0, 'rgba(255,248,205,0.65)'); g.addColorStop(0.5, 'rgba(255,220,130,0)'); g.addColorStop(1, 'rgba(90,40,0,0.45)'); ctx.fillStyle = g; ctx.fill(S);
    ctx.strokeStyle = mark; ctx.lineJoin = 'round'; ctx.lineWidth = fine ? 2 : 3; const base = y0 - 7; for (const [a, b, c] of [[[-31, base], [-22, y0 - 22], [-15, y0 - 40]], [[-9, base], [-7, y0 - 22], [-6, y0 - 44]], [[13, base], [10, y0 - 22], [9, y0 - 44]], [[32, base], [25, y0 - 20], [21, y0 - 38]]]) { ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.lineTo(...c); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(-44, y0 - 5); ctx.quadraticCurveTo(0, y0 - 10, 44, y0 - 5); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-32, y0 - 23); ctx.quadraticCurveTo(0, y0 - 26, 32, y0 - 21); ctx.stroke();
    ctx.fillStyle = mark; const spots = [[-20, -14, 5.2, 4], [1, -15, 5.8, 4.4], [21, -13, 5, 3.8], [-14, -30, 4.4, 3.4], [2, -34, 4.8, 3], [15, -29, 4.2, 3.2], [-33, -11, 3, 3], [34, -9, 2.6, 2.6], ...(fine ? [[-26, -18, 1.8, 1.4], [-13, -18.5, 1.7, 1.3], [-14, -10.5, 1.7, 1.2], [-5, -19.5, 1.6, 1.2], [7.6, -19, 1.7, 1.3], [8, -10.8, 1.6, 1.2], [15, -17.4, 1.6, 1.2], [27, -16.5, 1.6, 1.2], [-19.6, -26.6, 1.5, 1.1], [-8.6, -28, 1.5, 1.1], [-3.4, -29.4, 1.5, 1.1], [8, -29, 1.5, 1.1], [19.6, -25.4, 1.5, 1.1], [-34, -1.6, 2.6, 1.7], [-20, -0.6, 2.8, 1.7], [-6, 0, 2.8, 1.7], [9, 0, 2.8, 1.7], [23, -0.6, 2.8, 1.7], [36, -1.8, 2.2, 1.6]] : [])]; for (const [x, y, a, b] of spots) { ctx.beginPath(); ctx.ellipse(x, y0 + y, a, b, x * 0.012, 0, TAU); ctx.fill(); }
    if (fine) { ctx.strokeStyle = 'rgba(90,52,18,0.35)'; ctx.lineWidth = 0.8; for (const [x, y, a, b] of spots.slice(0, 6)) for (const k of [1.45, 1.8]) { ctx.beginPath(); ctx.ellipse(x, y0 + y, a * k, b * k, x * 0.012, 0, TAU); ctx.stroke(); } ctx.fillStyle = 'rgba(255,255,240,0.55)'; ctx.beginPath(); ctx.ellipse(-8, y0 - 37.4, 11, 2, -0.12, 0, TAU); ctx.fill(); } ctx.restore();
    ctx.strokeStyle = ink; ctx.lineWidth = w * 0.9; ctx.stroke(S); ctx.fillStyle = '#fff0c9'; for (const l of [nh, nf]) for (const d of [-1.5, 2.4, 6]) { ctx.beginPath(); ctx.ellipse(l.T[0] + d, l.T[1] - 1.3, 1.5, 1.7, 0, Math.PI, TAU); ctx.fill(); }
    ctx.lineWidth = fine ? 1.1 : 1.6; ctx.beginPath(); ctx.moveTo(hd[0] + 11.4, hd[1] + 2.6); ctx.quadraticCurveTo(hd[0] + 6, hd[1] + 4.4, hd[0] + 2, hd[1] + 2.6); ctx.stroke();
    if (fine) { ctx.fillStyle = ink; dot(ctx, hd[0] + 10.6, hd[1] - 1.8, 0.7); ctx.strokeStyle = 'rgba(70,46,10,0.5)'; ctx.lineWidth = 0.9; for (const k of [0, 1, 2, 3]) { ctx.beginPath(); ctx.moveTo(33 + k * 3.4 + stretch * 0.4, y0 - 12 - k * 1.1); ctx.quadraticCurveTo(35 + k * 3.4 + stretch * 0.4, y0 - 5 - k * 1.4, 32.4 + k * 3.4 + stretch * 0.4, y0 - 0.6 - k * 1.8); ctx.stroke(); } ctx.fillStyle = 'rgba(110,78,20,0.45)'; for (const l of [nh, nf]) for (const [a, b, r] of [[-3, -12, 1.5], [1.5, -10, 1.3], [-1, -7.2, 1.2], [3.4, -13, 1.2]]) dot(ctx, l.T[0] + a, l.T[1] + b, r); }
    eye(ctx, hd[0] + 4.4, hd[1] - 2.8, 3, o); if (o.brow) { ctx.strokeStyle = ink; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.moveTo(hd[0] + 0.6, hd[1] - 7.6); ctx.lineTo(hd[0] + 8.4, hd[1] - 5.4); ctx.stroke(); }
  } });
}

// ---------- the snail: o.pull 0..1 draws the eyes in; o.fine for the close-up ----------
function snail(ctx, p, o) {
  const c = '#ff6d8f', lip = '#ffd3c4', body = '#e9c08a', ink = '#33141f', w = o.w, fine = o.fine, pull = o.pull || 0, wave = (x) => 0.55 * sin(x * 0.42 - TAU * p), nod = 0.9 * sin(TAU * p * 0.5);
  const sole = Array.from({ length: 13 }, (_, i) => [-50 + i * 7.6, -min(0, wave(i * 7.6)) * 0.4]), back = [[42, -6], [44.5, -14 + nod], [41, -23 + nod], [33, -24.5 + nod], [26, -17], [14, -11], [-8, -10], [-28, -8.5], [-42, -4.4], [-51, -1]], foot = blob([...sole, ...back]);
  const len = 1 - 0.72 * pull, stalk = (x, y, a, l) => { const e = [x + sin(a) * l * len, y + nod - cos(a) * l * len]; return { P: tube([[x, y + nod, 2.6], [lerp(x, e[0], 0.5) + 0.8, lerp(y + nod, e[1], 0.5), 2], [...e, 1.9]]), e }; }, sway = 0.07 * sin(TAU * p * 0.37), s1 = stalk(41, -22, 0.42 + sway, 23), s2 = stalk(35.5, -23.5, 0.1 + sway, 24), feel = stalk(43.6, -11, 1.75 - sway, 8 * (1 - pull)), R = 26, sx = -7, sy = -33.5;
  const S = new Path2D(); S.arc(sx, sy, R, 0, TAU); const lipP = blob([[sx + 19, sy + 11], [sx + 27, sy + 5], [sx + 27.5, sy + 17], [sx + 19, sy + 25.6], [sx + 6, sy + 27], [sx + 10, sy + 20]]);
  paint(ctx, { ink, w, far: [[s2.P, rgba(shade(body, -0.16))], [oval(...s2.e, 4.2, 4.2), rgba(shade(body, -0.16))]], main: [[foot, body], [s1.P, body], [oval(...s1.e, 4.6, 4.6), body], [feel.P, body], [lipP, lip], [S, c]], after() {
    ctx.save(); ctx.clip(foot); ctx.fillStyle = 'rgba(120,62,20,0.25)'; ctx.fillRect(-60, -4.2, 120, 6); if (fine) { ctx.fillStyle = 'rgba(140,84,36,0.35)'; for (let i = 0; i < 46; i++) { const x = -44 + (i * 37) % 88, y = -3 - ((i * 53) % 17) * (x > 20 ? 1.2 : 0.42); dot(ctx, x, y, 0.75 + (i % 3) * 0.35); } ctx.strokeStyle = 'rgba(255,245,220,0.55)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(43, -15 + nod); ctx.quadraticCurveTo(42, -21 + nod, 36, -22.6 + nod); ctx.stroke(); for (let i = 0; i < 12; i++) { const x = -46 + i * 7.6 + ((p * 7.6 * 0.8) % 7.6); ctx.strokeStyle = 'rgba(110,56,18,0.4)'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(x, -4); ctx.lineTo(x + 1.4, 0); ctx.stroke(); } } ctx.restore();
    ctx.save(); ctx.clip(S); const g = ctx.createRadialGradient(sx - 9, sy - 12, 2, sx, sy, R * 1.05); g.addColorStop(0, 'rgba(255,240,235,0.8)'); g.addColorStop(0.35, 'rgba(255,190,190,0.15)'); g.addColorStop(1, 'rgba(120,10,60,0.45)'); ctx.fillStyle = g; ctx.fill(S); ctx.strokeStyle = '#8f1f48'; ctx.lineCap = 'round'; ctx.lineWidth = fine ? 2.4 : 3.4; ctx.beginPath(); for (let i = 0; i <= 90; i++) { const k = i / 90, a = 0.75 + k * TAU * 2.35, r = R * (1 - k) ** 0.92 * 0.985, x = sx + 1.6 * k + cos(a) * r, y = sy + 1.4 * k + sin(a) * r; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.stroke();
    if (fine) { ctx.strokeStyle = 'rgba(143,31,72,0.28)'; ctx.lineWidth = 0.9; for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, r0 = R * 0.62, r1 = R * 0.97; ctx.beginPath(); ctx.moveTo(sx + cos(a) * r0, sy + sin(a) * r0); ctx.quadraticCurveTo(sx + cos(a + 0.1) * (r0 + r1) / 2, sy + sin(a + 0.1) * (r0 + r1) / 2, sx + cos(a + 0.06) * r1, sy + sin(a + 0.06) * r1); ctx.stroke(); } } ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.ellipse(sx - 11, sy - 14.5, 5.2, 2.6, -0.7, 0, TAU); ctx.fill(); if (pull < 0.85) { eye(ctx, s2.e[0] + 0.6, s2.e[1], 2.9, o); eye(ctx, s1.e[0] + 0.8, s1.e[1], 3.3, o); }
    ctx.strokeStyle = ink; ctx.lineWidth = fine ? 1.1 : 1.6; ctx.beginPath(); ctx.moveTo(43, -8.6); ctx.quadraticCurveTo(39.4, -6, 36.4, -8 + nod * 0.3); ctx.stroke();
  } });
}

// nose = how far the tip of the nose is in front of x = 0; tall = top of the drawing; back = end of the tail
export const RUNNERS = {
  cheetah: { nose: 76, back: 100, tall: 84, colour: '#ffa51f' }, horse: { nose: 92, back: 82, tall: 116, colour: '#b8461a' }, greyhound: { nose: 87, back: 80, tall: 86, colour: '#eef1f8' }, human: { nose: 22, back: 36, tall: 108, colour: '#ff2f4f' },
  iguana: { nose: 63, back: 105, tall: 54, colour: '#8ee03a' }, elephant: { nose: 99, back: 60, tall: 96, colour: '#aba6dc' }, tortoise: { nose: 63, back: 48, tall: 63, colour: '#f0c763' }, snail: { nose: 47, back: 52, tall: 64, colour: '#ff6d8f' },
};
export function drawRunner(ctx, kind, p, o = {}) {
  o = { w: 2.6, ...o }; ctx.save();
  if (GALLOP[kind]) gallop(ctx, kind, p, o); else ({ human, iguana, elephant, tortoise, snail })[kind](ctx, p, o);
  ctx.restore();
}

// ---------- people: the crowd, the stewards, the starter ----------
// a spectator from the waist up; (x, y) = the middle of the waist, s = 1: about 44 px tall; up 0..1 = arms in the air
export function drawFan(ctx, x, y, s, o) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s * (o.flip ? -1 : 1), s); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; const up = o.up || 0, ink = o.ink || INK, w = o.w ?? 1.7;
  const hands = [-1, 1].map((k) => { const S = [k * 9, -15], a = lerp(0.35, Math.PI - 0.42, up) , E = [S[0] + k * sin(a) * 9, S[1] + cos(a) * 9], b = lerp(-0.2, Math.PI - 0.12, up); return [S, E, [E[0] + k * sin(b) * 9, E[1] + cos(b) * 9]]; });
  const arms = new Path2D(); for (const [a, b, c] of hands) { arms.moveTo(...a); arms.lineTo(...b); arms.lineTo(...c); } const body = blob([[-11, 6], [-11.5, -10], [-7, -17.5], [0, -19], [7, -17.5], [11.5, -10], [11, 6]]);
  ctx.strokeStyle = ink; ctx.lineWidth = 5 + w * 2; ctx.stroke(arms); ctx.lineWidth = w * 2; ctx.stroke(body); ctx.beginPath(); ctx.arc(0, -27, 8.6, 0, TAU); ctx.stroke();
  ctx.fillStyle = o.shirt; ctx.fill(body); ctx.strokeStyle = o.shirt; ctx.lineWidth = 5; ctx.stroke(arms); ctx.fillStyle = o.skin; for (const [, , c] of hands) dot(ctx, c[0], c[1], 3); dot(ctx, 0, -27, 8.6);
  ctx.fillStyle = o.hair; ctx.beginPath(); ctx.arc(0, -27, 8.8, Math.PI * 0.98, TAU + 0.06); ctx.quadraticCurveTo(0, -31, -8.8, -26.6); ctx.fill(); ctx.restore();
}
// a whole person, feet at (x, y), h px tall, looking right (o.flip: left). walk = steps so far / 2; arms: swing, push, up, carry
export function drawPerson(ctx, x, y, h, o) {
  const k = h / 100, skin = o.skin || '#c68a5e', w = (o.w ?? 2.6) / k, sw = sin(TAU * (o.walk || 0)), H = [0, -47 - abs2(sw)], N = [(o.lean || 0) * 30, -80 - abs2(sw) + (o.lean || 0) * 8]; ctx.save(); ctx.translate(x, y); ctx.scale(o.flip ? -k : k, k);
  const leg = (a) => { const K = [H[0] + sin(a) * 23, H[1] + cos(a) * 23], b = a - max(0, -a) * 0.9 - 0.06, A = [K[0] + sin(b) * 22, min(-3, K[1] + cos(b) * 22)]; return [tube([[...H, 7], [...K, 5.6], [...A, 4.4]]), tube([[A[0], A[1], 3.6], [A[0] + 6.4, A[1] + 0.4, 3]])]; };
  const arm = (a, e) => { const S = [N[0], N[1] + 6], E = [S[0] + sin(a) * 15, S[1] + cos(a) * 15], h2 = [E[0] + sin(a + e) * 14, E[1] + cos(a + e) * 14]; return { p: tube([[...S, 5], [...E, 4.2], [...h2, 3.4]]), h: h2 }; };
  const still = !o.walk, l1 = leg(still ? 0.1 : sw * 0.5), l2 = leg(still ? -0.1 : -sw * 0.5), pose = { swing: [arm(-sw * 0.6, 0.35), arm(sw * 0.6, 0.35)], push: [arm(0.95, 0.35), arm(0.8, 0.4)], up: [arm(2.75, 0.2), arm(2.5, 0.35)], carry: [arm(2.2, 1.5), arm(0.2, 0.3)] }[o.arms || 'swing'], top = o.top || '#ff7a1a', legs = o.legs || '#27304f', torso = blob([[-8.5, H[1] + 3], [N[0] - 9.5, N[1] + 9], [N[0] - 6, N[1]], [N[0] + 6, N[1]], [N[0] + 9.5, N[1] + 9], [8.5, H[1] + 3]]);
  paint(ctx, { w, far: [[pose[1].p, rgba(shade(top, -0.3))], [l2[0], rgba(shade(legs, -0.25))], [l2[1], '#15182a']], main: [[l1[0], legs], [l1[1], '#15182a'], [tube([[N[0], N[1] + 2, 4], [N[0] + 1, N[1] - 6, 4]]), skin], [oval(N[0] + 1.5, N[1] - 12, 8.6, 9.4), skin], [torso, top]], after() {
    ctx.save(); ctx.clip(torso); if (o.vest) { ctx.fillStyle = '#fff27a'; ctx.fillRect(-20, H[1] - 14, 40, 5); ctx.fillRect(-20, H[1] - 24, 40, 3.6); } ctx.restore(); ctx.save(); ctx.clip(oval(N[0] + 1.5, N[1] - 12, 8.8, 9.6)); ctx.fillStyle = o.hair || '#2a1a14'; ctx.fillRect(N[0] - 12, N[1] - 24, 26, 9.4); ctx.fillRect(N[0] - 12, N[1] - 18, 8, 10); ctx.restore();
    if (o.cap) { ctx.fillStyle = o.cap; ctx.strokeStyle = INK; ctx.lineWidth = w; const c = blob([[N[0] - 7.6, N[1] - 15], [N[0] - 5, N[1] - 23], [N[0] + 5, N[1] - 23.6], [N[0] + 10, N[1] - 16], [N[0] + 17, N[1] - 14.6], [N[0] + 6, N[1] - 14]]); ctx.stroke(c); ctx.fill(c); } ctx.fillStyle = INK; dot(ctx, N[0] + 6, N[1] - 11.6, 1.5);
    ctx.lineWidth = w * 1.2; ctx.strokeStyle = 'rgba(20,14,30,0.8)'; ctx.stroke(pose[0].p); ctx.fillStyle = top; ctx.fill(pose[0].p); ctx.fillStyle = skin; dot(ctx, ...pose[0].h, 4); if (o.arms === 'up') dot(ctx, ...pose[1].h, 4);
  } }); ctx.restore(); return { hand: [x + (o.flip ? -1 : 1) * pose[0].h[0] * k, y + pose[0].h[1] * k] };
}
const abs2 = (v) => 1.6 * (1 - Math.abs(v));