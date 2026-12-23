// butterfly: 1,000 balls that look like one. All of them are dropped from the same spot in a big circle, except that
// each one starts a hair further to the right than the one before it (sim.step px). They bounce off the wall without
// losing anything. For a while they move as one ball, but bounce after bounce off the curved wall the gaps between them
// grow, until the ball smears into a line, the line folds, and all of them are everywhere. Then time stops and runs
// backwards, faster and faster, until they are one ball again (climax), which is the first frame.
//
// No tricks: the same rules for every ball, no randomness and no time steps. Between two hits a ball flies along a
// parabola, so its next hit is the first root of a cubic and is solved to the last digit: energy can't drift, and the
// same preset gives the same run everywhere (the physics only uses + - * / and sqrt). The rewind PLAYS BACK the recorded
// hits; the balls are not simulated backwards (rounding errors grow just like the start gap, so they would miss home).
//
// Counter: how many balls you can tell apart = 1 + the gaps between neighbours (ball k and k + 1), each measured in ball
// widths and counted as 1 at most. A stack is 1, a line as long as 50 balls is 51, everybody apart is 1,000.
// The light works the same way: a ball shines by how much of it you can see, so a stack is one white-hot ball, a line
// shows the rainbow and a ball on its own has its full colour. The seed only picks the side (even = mirrored).
import { rgba, clamp, gradient, ease, canvas } from '../core/gfx.js';

const TAU = Math.PI * 2;

// time to the next hit for a ball that just left the wall at (x, y) with (vx, vy); the circle is centred on 0, y points down
function nextHit(x, y, vx, vy, g) {
  const A = g * g / 4, B = g * vy, C = vx * vx + vy * vy + g * y, D = 2 * (x * vx + y * vy); // |p(u)|^2 = R^2, divided by u
  const q = (u) => ((A * u + B) * u + C) * u + D, disc = B * B - 3 * A * C;
  let lo = 0, hi = 0;
  if (disc > 0) { const s = Math.sqrt(disc), a = (-B - s) / (3 * A), b = (-B + s) / (3 * A); if (a > 0 && q(a) > 0) hi = a; else if (b > 0) lo = b; }
  if (!hi) { let w = 8 / Math.sqrt(g); hi = lo + w; while (q(hi) <= 0) { w *= 2; hi = lo + w; } }
  for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2; if (m <= lo || m >= hi) break; if (q(m) > 0) hi = m; else lo = m; }
  return (lo + hi) / 2;
}

// every hit of every ball up to time T: when, where, and the speed it leaves with
export function dropAll({ N, x0, y0, step, g, R, T, cap = 160 }) {
  const n = N * cap, tb = new Float64Array(n), xb = new Float64Array(n), yb = new Float64Array(n), ux = new Float64Array(n), uy = new Float64Array(n), nb = new Int32Array(N);
  for (let i = 0; i < N; i++) {
    let x = x0 + i * step, y = Math.sqrt(R * R - x * x), t = Math.sqrt(2 * (y - y0) / g), vx = 0, vy = g * t, k = 0; // straight down from rest
    for (;;) {
      const nx = x / R, ny = y / R, vn = vx * nx + vy * ny; vx -= 2 * vn * nx; vy -= 2 * vn * ny; // a mirror bounce
      const s = Math.sqrt(2 * g * (y - y0)) / Math.sqrt(vx * vx + vy * vy); vx *= s; vy *= s;    // the speed comes from the height it fell (rounding only)
      const j = i * cap + k; tb[j] = t; xb[j] = x; yb[j] = y; ux[j] = vx; uy[j] = vy; k++;
      if (t >= T || k >= cap) break;
      const h = nextHit(x, y, vx, vy, g); t += h; x += vx * h; y += (vy + g * h / 2) * h; vy += g * h;
      const m = R / Math.sqrt(x * x + y * y); x *= m; y *= m;                                       // back onto the wall (rounding only)
    }
    nb[i] = k;
  }
  return { N, cap, tb, xb, yb, ux, uy, nb, x0, y0, step, g, R };
}

// the last hit of ball i at or before time s (-1 = still falling from the start)
function lastHit(D, i, s) {
  const b = i * D.cap, tb = D.tb; if (s < tb[b]) return -1;
  let lo = 0, hi = D.nb[i] - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (tb[b + m] <= s) lo = m; else hi = m - 1; }
  return lo;
}

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {}, K = Math.min(W, H) / 1080;
  const N = Math.max(2, Math.round(P.balls ?? 1000)), cx = W * (P.centerX ?? 0.5), cy = H * (P.centerY ?? 0.465);
  const wall = (P.radius ?? 445) * K, lw = (P.line ?? 4) * K, rb = (P.ball ?? 8) * K, R = wall - lw / 2 - rb, wide = 2 * rb; // R: where the centres bounce
  const g = (P.gravity ?? 1300) * K, step = (P.step ?? 1e-5) * K, drop = P.drop || [0.31, -0.75], side = Math.abs(preset.seed ?? 1) % 2 ? 1 : -1;
  const T1 = P.forward ?? 18, brake = P.brake ?? 0.2, hold = P.hold ?? 0.7, rew = P.rewind ?? 7.6, pw = P.rewindPow ?? 4, w0 = P.rewindFrom ?? 0.55;
  const S1 = T1 + brake / 2, tB = T1 + brake, tC = tB + hold, home = tC + rew;             // time stops at tB, runs back from tC, all home at `home`
  const rest = P.rest ?? 0.4, again = P.again ?? 2.3, back = P.back ?? 0.85;                // after it: one more drop, and back up for the loop
  const D = dropAll({ N, x0: drop[0] * R, y0: drop[1] * R, step, g, R, T: S1 + 0.5 });

  // the rewind speeds up: a part at an even speed plus a part that grows with the power `rewindPow` (0 to 1 in, 0 to 1 out)
  const warp = (u) => w0 * u + (1 - w0) * Math.pow(u, pw), unwarp = (v) => { let lo = 0, hi = 1; for (let k = 0; k < 44; k++) { const m = (lo + hi) / 2; if (warp(m) < v) lo = m; else hi = m; } return (lo + hi) / 2; };
  // the clock: output time t -> time in the simulation
  const sAt = (t) => {
    if (t <= T1) return Math.max(0, t);
    if (t <= tB) { const u = t - T1; return T1 + u - u * u / (2 * brake); }
    if (t <= tC) return S1;
    if (t < home) return S1 * (1 - warp((t - tC) / rew));
    const a = t - home - rest;
    return a <= 0 ? 0 : a <= again ? a : a < again + back ? again * (1 - ease.inOut((a - again) / back)) : 0;
  };
  // and the other way round: every output time at which the simulation passes time s
  const whenAll = (s, put) => {
    if (s <= T1) put(s, 0); else if (s < S1) put(T1 + brake * (1 - Math.sqrt(Math.max(0, 1 - 2 * (s - T1) / brake))), 0);
    if (s < S1) put(tC + rew * unwarp(1 - s / S1), 1);
    if (s < again) { put(home + rest + s, 2); let lo = 0, hi = 1; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (again * (1 - ease.inOut(m)) > s) lo = m; else hi = m; } put(home + rest + again + back * lo, 3); }
  };

  // where every ball is at time s, in px on the screen
  const X = new Float64Array(N), Y = new Float64Array(N), o = [0, 0];
  const on = (i, k, s) => { // on its flight after hit k (-1 = the first fall)
    if (k < 0) { o[0] = D.x0 + i * step; o[1] = D.y0 + g * s * s / 2; } else { const j = i * D.cap + k, u = s - D.tb[j]; o[0] = D.xb[j] + D.ux[j] * u; o[1] = D.yb[j] + (D.uy[j] + g * u / 2) * u; }
    o[0] = cx + side * o[0]; o[1] = cy + o[1]; return o;
  };
  const at = (i, s) => on(i, lastHit(D, i, s), s);
  const place = (s) => { for (let i = 0; i < N; i++) { at(i, s); X[i] = o[0]; Y[i] = o[1]; } };
  const gapOf = (i) => { const dx = X[i] - X[i - 1], dy = Y[i] - Y[i - 1]; return Math.sqrt(dx * dx + dy * dy); };

  // the counter for every frame, and when it last changed (it goes down only when it is 0.3 of a ball too high: no flicker)
  const nF = Math.ceil((home + (preset.tail ?? 4) + 0.5) * fps) + 2, counts = new Int32Array(nF), line = new Float64Array(nF), changed = new Float64Array(nF).fill(-9);
  for (let f = 0, shown = 1; f < nF; f++) { place(sAt(f / fps)); let c = 1; for (let i = 1; i < N; i++) c += Math.min(1, gapOf(i) / wide); line[f] = c - 1; if (c + 1e-6 >= shown + 1 || c < shown - 0.3) shown = Math.floor(c + 1e-6); counts[f] = shown; changed[f] = f && counts[f] === counts[f - 1] ? changed[f - 1] : f ? f / fps : -9; }
  const countAtT = (t) => counts[clamp(Math.floor(t * fps), 0, nF - 1)];

  // every hit in output time (for the light on the wall), and the sound: `voices` balls play a note when they hit; hits
  // that come together are one note, louder the more balls are in it, its pitch from where they are in the row
  const V = Math.min(N, P.voices ?? 64), voice = new Set(Array.from({ length: V }, (_, j) => Math.round((j + 0.5) * N / V)));
  const hits = [], heard = [[], [], [], []], vMax = Math.sqrt(2 * g * (R - D.y0));
  for (let i = 0; i < N; i++) for (let k = 0; k < D.nb[i]; k++) {
    const j = i * D.cap + k, sb = D.tb[j]; if (sb >= S1) break;
    const x = cx + side * D.xb[j], y = cy + D.yb[j], a = Math.atan2(D.yb[j], side * D.xb[j]), v = Math.sqrt(D.ux[j] * D.ux[j] + D.uy[j] * D.uy[j]) / vMax;
    whenAll(sb, (t, part) => { hits.push({ t, i, a }); if (voice.has(i)) heard[part].push({ t, i, x, y, v }); });
  }
  hits.sort((p, q) => p.t - q.t || p.i - q.i); const hitT = Float64Array.from(hits, (h) => h.t);
  const SCALE = P.scale || [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24], base = P.base ?? 60, all = [], knocks = [];
  heard.forEach((list, part) => {
    list.sort((p, q) => p.t - q.t || p.i - q.i);
    for (let a = 0; a < list.length;) {
      let b = a, I = 0, x = 0, y = 0, v = 0; while (b < list.length && list[b].t - list[a].t <= 0.012) { I += list[b].i; x += list[b].x; y += list[b].y; v += list[b].v; b++; }
      const n = b - a, u = I / n / (N - 1), m = base + SCALE[clamp(Math.round(u * (SCALE.length - 1)), 0, SCALE.length - 1)];
      const e = { t: +list[a].t.toFixed(4), type: part === 1 || part === 3 ? 'back' : 'hit', n, v: +(Math.pow(n / V, 0.45) * (0.7 + 0.3 * v / n)).toFixed(3), f: +(440 * Math.pow(2, (m - 69) / 12)).toFixed(2), x: +(x / n / W).toFixed(3) };
      all.push(e); if (n >= V * 0.5) { knocks.push({ t: e.t, x: x / n, y: y / n }); if (part !== 1) all.push({ ...e, type: 'knock' }); }
      a = b;
    }
  });
  all.push({ t: +tB.toFixed(4), type: 'stop', n: countAtT(tB), x: 0.5 }, { t: +home.toFixed(4), type: 'climax', n: 1, x: +((cx + side * D.x0) / W).toFixed(3) });
  all.sort((p, q) => p.t - q.t || (p.type < q.type ? -1 : 1)); knocks.sort((p, q) => p.t - q.t);

  let t = 0, f = 0, sent = 0;
  const events = [], curves = { rewind: [], count: [] };
  const rewindAt = (tt) => (tt > tC && tt < home ? Math.min(1, (tt - tC) / 0.4) * (w0 + (1 - w0) * pw * Math.pow((tt - tC) / rew, pw - 1)) / (w0 + (1 - w0) * pw) : tt > home + rest + again && tt < home + rest + again + back ? 0.42 * Math.sin(Math.PI * (tt - home - rest - again) / back) : 0);

  // ---------- drawing ----------
  const rainbow = gradient(pal.rainbow || ['#ff2e4d', '#ff8a1f', '#ffe02e', '#3dff6e', '#2ee6ff', '#3d6bff', '#b04dff', '#ff4df0']);
  const CR = new Float64Array(N), CG = new Float64Array(N), CB = new Float64Array(N); for (let i = 0; i < N; i++) { const c = rainbow(i / (N - 1)); CR[i] = c[0]; CG[i] = c[1]; CB[i] = c[2]; }
  const faint = P.faint ?? 0.003, light = new Float64Array(N), BINS = 240, bin = new Float64Array(BINS * 3), SPREAD = 7, kern = Array.from({ length: SPREAD * 2 + 1 }, (_, j) => Math.exp(-Math.pow((j - SPREAD) / 3, 2)));
  let glow = null; const glowSprite = () => { if (glow) return glow; const r = 64; glow = canvas(r * 2, r * 2); const q = glow.getContext('2d'), h = q.createRadialGradient(r, r, 0, r, r, r); h.addColorStop(0, 'rgba(255,255,255,1)'); h.addColorStop(0.25, 'rgba(255,255,255,0.45)'); h.addColorStop(0.55, 'rgba(255,255,255,0.12)'); h.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = h; q.fillRect(0, 0, r * 2, r * 2); return glow; };
  const css = (r, gg, b, a = 1) => `rgba(${Math.min(255, r) | 0},${Math.min(255, gg) | 0},${Math.min(255, b) | 0},${a})`;

  function drawWall(ctx) {
    ctx.strokeStyle = rgba(pal.wall || '#bfeff5', P.wallAlpha ?? 0.6); ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(cx, cy, wall, 0, TAU); ctx.stroke();
    bin.fill(0); let lo = 0, hi = hitT.length; while (lo < hi) { const m = (lo + hi) >> 1; if (hitT[m] <= t) lo = m + 1; else hi = m; }
    for (let j = lo - 1; j >= 0 && t - hitT[j] < 0.36; j--) {
      const h = hits[j], w = Math.exp(-(t - h.t) / 0.09) * (0.004 + (P.spark ?? 0.13) * Math.min(1, countAtT(h.t) / N)), b0 = Math.round((h.a / TAU + 1) * BINS);
      for (let d = -SPREAD; d <= SPREAD; d++) { const b = ((b0 + d) % BINS) * 3, k = w * kern[d + SPREAD]; bin[b] += k * CR[h.i]; bin[b + 1] += k * CG[h.i]; bin[b + 2] += k * CB[h.i]; }
    }
    let top = 0; for (const v of bin) top = Math.max(top, v); if (top < 2) return;
    const ring = ctx.createConicGradient(0, cx, cy); for (let b = 0; b <= BINS; b++) { const j = (b % BINS) * 3; ring.addColorStop(b / BINS, css(bin[j], bin[j + 1], bin[j + 2])); }
    ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = ring;
    for (const [w, a] of [[13, 0.035], [10, 0.05], [7.5, 0.07], [5.4, 0.1], [3.7, 0.16], [2.3, 0.35], [1.2, 0.9]]) { ctx.globalAlpha = a; ctx.lineWidth = lw * w; ctx.beginPath(); ctx.arc(cx, cy, wall, 0, TAU); ctx.stroke(); }
    ctx.globalAlpha = 1;
  }

  // the way ball i came, from time s back to s1. `soft`: one stroke per flight, each with its part of the fade, from the
  // edge of the ball on. Otherwise (one ball, or a short line): `parts` strokes that get thinner and fainter
  function trail(ctx, i, s, s1, parts, r, gg, bb, amp, size, soft) {
    if (soft) {
      const all = s1 - s, way = all > 0 ? 1 : -1; let k = lastHit(D, i, s), a = s;
      on(i, k, s); const x = o[0], y = o[1]; on(i, k, s + way * 1e-3); const v = Math.sqrt((o[0] - x) ** 2 + (o[1] - y) ** 2) / 1e-3; let skip = Math.min(Math.abs(all) * 0.5, 0.75 * size / Math.max(1, v));
      ctx.lineWidth = 2 * size * 0.66;
      for (let guard = 0; guard < 9; guard++) {
        const kk = way > 0 ? k + 1 : k, tb = kk >= 0 && kk < D.nb[i] ? D.tb[i * D.cap + kk] : NaN, hit = way > 0 ? tb < s1 : tb > s1, e = hit ? tb : s1;
        if (Math.abs(e - a) > skip) {
          a += way * skip; skip = 0; on(i, k, a); const ax = o[0], ay = o[1]; on(i, k, e); const bx = o[0], by = o[1];
          if (Math.abs(ax - bx) + Math.abs(ay - by) > 0.7) {
            const gr = ctx.createLinearGradient(ax, ay, bx, by); for (let j = 0; j <= 5; j++) gr.addColorStop(j / 5, css(r, gg, bb, +(amp * Math.pow(Math.max(0, 1 - (a + (e - a) * j / 5 - s) / all), 1.6)).toFixed(4)));
            const m = Math.max(2, Math.ceil(Math.abs(e - a) / 0.014)); ctx.beginPath(); ctx.moveTo(ax, ay); for (let j = 1; j <= m; j++) { on(i, k, a + (e - a) * j / m); ctx.lineTo(o[0], o[1]); }
            ctx.strokeStyle = gr; ctx.stroke();
          }
        } else skip -= Math.abs(e - a);
        if (!hit) return; a = e; k += way;
      }
      return;
    }
    const n = Math.max(parts, Math.ceil(Math.abs(s1 - s) / 0.014)), dir = s1 > s ? 1 : -1; let k = lastHit(D, i, s);
    at(i, s); let px = o[0], py = o[1], part = 0; ctx.beginPath(); ctx.moveTo(px, py);
    for (let j = 1; j <= n; j++) {
      const q = s + (s1 - s) * j / n;
      for (;;) { const kk = dir > 0 ? k + 1 : k; if (kk < 0 || kk >= D.nb[i]) break; const jj = i * D.cap + kk, tb = D.tb[jj]; if (dir > 0 ? tb > q : tb < q) break; px = cx + side * D.xb[jj]; py = cy + D.yb[jj]; ctx.lineTo(px, py); k += dir; }
      at(i, q); px = o[0]; py = o[1]; ctx.lineTo(px, py);
      const p1 = Math.floor(j * parts / n); if (p1 > part || j === n) { const u = (part + 0.5) / parts; ctx.strokeStyle = css(r, gg, bb, +(amp * Math.pow(1 - u, 1.6)).toFixed(3)); ctx.lineWidth = 2 * size * (0.86 - 0.6 * u); ctx.stroke(); ctx.beginPath(); ctx.moveTo(px, py); part = p1; }
    }
  }

  function drawBalls(ctx) {
    const s = sAt(t), c = counts[f] / N, one = 1 - ease.inOut(line[f] / 3), big = rb * (1 + (P.hot ?? 0.9) * one); place(s);
    let prev = 0; for (let i = 0; i < N; i++) { const next = i + 1 < N ? gapOf(i + 1) : prev; light[i] = clamp((i ? (prev + next) / 2 : next) / wide, faint, 1); prev = next; }
    // the trail: where the balls were in the last frames of the video (none while time stands still)
    let s1 = sAt(Math.max(0, t - (P.trail ?? 5) / fps)); const most = (P.trailMost ?? 0.34) * (1 - Math.min(1, c * 2.2)) + (P.trailLeast ?? 0.085); if (Math.abs(s1 - s) > most) s1 = s + (s1 > s ? most : -most);
    ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
    // balls closer than a px or so are drawn as one, with their light added up (8-bit colour can't add 1,000 faint discs)
    const near = 1.1 * K, groups = [];
    for (let a = 0; a < N;) { let b = a, r = 0, gg = 0, bb = 0, x = 0, y = 0, sum = 0; while (b < N && Math.abs(X[b] - X[a]) + Math.abs(Y[b] - Y[a]) <= near) { const w = light[b]; r += CR[b] * w; gg += CG[b] * w; bb += CB[b] * w; x += X[b]; y += Y[b]; sum += w; b++; } if (b === a) b++; const n = b - a; groups.push([x / n, y / n, r, gg, bb, sum, (a + b) >> 1]); a = b; }
    if (Math.abs(s1 - s) > 1e-4) { // a trail every few px along the line, with the light of the balls in between (a lot of faint ones would show steps)
      const every = (P.trailEvery ?? 3) * K, soft = groups.length >= 60, parts = soft ? 7 : 16; let r = 0, gg = 0, bb = 0, from = 0, len = 0;
      for (let j = 0; j < groups.length; j++) {
        const q = groups[j], n = groups[j + 1], d = n ? Math.sqrt((n[0] - q[0]) ** 2 + (n[1] - q[1]) ** 2) : 1e9; r += q[2]; gg += q[3]; bb += q[4]; len += d;
        if (len >= every) { trail(ctx, Math.min(N - 1, groups[(from + j) >> 1][6]), s, s1, parts, r, gg, bb, P.trailAlpha ?? 0.3, big, soft); r = gg = bb = len = 0; from = j + 1; }
      }
    }
    if (one > 0) { let x = 0, y = 0; for (let i = 0; i < N; i++) { x += X[i]; y += Y[i]; } const r = big * 5.6; ctx.globalAlpha = one * (P.glow ?? 0.55); ctx.drawImage(glowSprite(), x / N - r, y / N - r, 2 * r, 2 * r); }
    ctx.globalAlpha = 1;
    for (const q of groups) { ctx.fillStyle = css(q[2], q[3], q[4]); ctx.beginPath(); ctx.arc(q[0], q[1], big, 0, TAU); ctx.fill(); }
  }

  return {
    get t() { return t; }, get count() { return counts[f]; }, get countAt() { return changed[f]; }, get climax() { return t >= home - 1e-9 ? home : null; },
    events, curves,
    info() { const when = (n) => { const k = counts.findIndex((c) => c >= n); return k < 0 ? 'never' : (k / fps).toFixed(1) + ' s'; }; let top = 0; for (const c of counts) top = Math.max(top, c); return { line: `2 at ${when(2)}, 10 at ${when(10)}, 100 at ${when(100)}, 900 at ${when(900)}, most ${top}, ${countAtT(tB)} at the stop` }; },
    step() {
      f++; t = f / fps;
      while (sent < all.length && all[sent].t <= t) events.push(all[sent++]);
      curves.rewind.push(+rewindAt(t).toFixed(4)); curves.count.push(+(counts[f] / N).toFixed(4));
    },
    checksum() { const s = sAt(t); return [0, N >> 1, N - 1].map((i) => { at(i, s); return `${o[0].toFixed(6)},${o[1].toFixed(6)}`; }).join('|') + `|${counts[f]}|${hits.length}|${t.toFixed(6)}`; },
    draw(ctx) {
      ctx.save();
      // the room: a little darker than the background, with a soft light on its floor
      const fl = ctx.createRadialGradient(cx, cy + wall * 0.35, 0, cx, cy, wall); fl.addColorStop(0, rgba(pal.floor || '#0b2a30', 0.85)); fl.addColorStop(1, rgba(pal.deep || '#020a0c', 0.85));
      ctx.fillStyle = fl; ctx.beginPath(); ctx.arc(cx, cy, wall, 0, TAU); ctx.fill();
      drawWall(ctx);
      const hot = glowSprite();
      for (let j = knocks.length - 1; j >= 0; j--) { const age = t - knocks[j].t; if (age < 0) continue; if (age > 0.4) break; const z = Math.exp(-age / 0.09), r = (70 + 160 * ease.out(age / 0.3)) * K; ctx.globalAlpha = 0.5 * z; ctx.drawImage(hot, knocks[j].x - r, knocks[j].y - r, 2 * r, 2 * r); }
      ctx.globalAlpha = 1;
      drawBalls(ctx);
      // all home: a rainbow ring runs out from the one ball
      const age = t - home;
      if (age >= 0 && age < 1.2) {
        const u = age / 1.2, hx = cx + side * D.x0, hy = cy + D.y0, r = (40 + 1150 * ease.out(u)) * K, cg = ctx.createConicGradient(-Math.PI / 2, hx, hy); for (let j = 0; j <= 14; j++) cg.addColorStop(j / 14, rgba(rainbow(j < 7 ? j / 7 : 2 - j / 7), 1));
        ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, wall - lw / 2, 0, TAU); ctx.clip(); ctx.strokeStyle = cg; ctx.beginPath(); ctx.arc(hx, hy, r, 0, TAU);
        for (const [w, al] of [[64, 0.1], [34, 0.16], [9, 0.85]]) { ctx.globalAlpha = al * Math.pow(1 - u, 1.2); ctx.lineWidth = w * (1 - 0.5 * u) * K; ctx.stroke(); } ctx.restore();
        const z = Math.exp(-age / 0.16), q = 330 * K; ctx.globalAlpha = 0.8 * z; ctx.drawImage(hot, hx - q, hy - q, 2 * q, 2 * q); ctx.globalAlpha = 1;
      }
      ctx.restore();
    },
  };
}
