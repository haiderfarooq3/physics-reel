// boarding-race: four identical planes, the same 72 people with the same bags, four ways to line them up. All doors open at the
// same time: where does everybody sit first? Steffen and Hotchkiss timed it with real people (a mock cabin with 12 rows of 6 seats
// and one aisle; table 1 of arXiv 1108.5211); a lane's `real` is their time in seconds.
//
// The model: everybody walks up the aisle at their own speed, `gap` rows behind the next one. At their own row they stop IN the
// aisle, put their bags away and sit down, and nobody gets past them until then. Whoever already sits between the aisle and that
// seat has to stand up first. Walking (1 row a second), bags (5 seconds on average) and standing up (2 seconds) are the estimates
// the paper works out from that test, used as they are. From plane to plane only the order of the line changes.
//
// All of it is worked out before the first frame, in seconds of the model; the video plays it `speed` times as fast. At the end four
// new planes roll in and the last frame is the first one.
import { RNG } from '../core/rng.js';
import { hex, rgba, shade, mix, clamp, lerp, ease, gradient, canvas, background, extruded, fitFont, roundRect } from '../core/gfx.js';

const kind = (c) => (c === 0 || c === 5 ? 0 : c === 1 || c === 4 ? 1 : 2), side = (c) => (c < 3 ? -1 : 1); // window, middle, aisle; left, right
const WAYS = ['window', 'back', 'second', 'random'];

// the lines. `rank` is a number drawn by lot: the same person has the same one in every plane
export const LINES = {
  back: (a, b) => b.r - a.r || kind(a.c) - kind(b.c) || b.c - a.c, // row by row, the last row first, window before aisle
  random: (a, b) => a.rank - b.rank,
  window: (a, b) => kind(a.c) - kind(b.c) || a.rank - b.rank, // all window seats in any order, then all middle seats, then the aisle
  second: (a, b) => kind(a.c) - kind(b.c) || (a.r % 2) - (b.r % 2) || b.c - a.c || b.r - a.r, // 12F 10F 8F .. 12A 10A .. 11F 9F ..: neighbours in the line sit two rows apart
};
const MODEL = { walk: [0.8, 1.2], gap: 0.75, react: 0.5, door: 1.5, clear: 0.6, up: 2, sit: [1, 0.6], bags: [0.08, 0.52], stow: [[0.5, 0.5], [2.5, 5.5], [5, 9]] };

export function board(P = {}, seed = 1, keep = true) {
  const rows = P.rows ?? 12, M = { ...MODEL, ...P.model }, rng = RNG(seed), people = [];
  for (let r = 1; r <= rows; r++) for (let c = 0; c < 6; c++) { const u = rng(), bags = u < M.bags[0] ? 0 : u < M.bags[0] + M.bags[1] ? 1 : 2, stow = lerp(M.stow[bags][0], M.stow[bags][1], rng()); people.push({ id: people.length, r, c, bags, stow, walk: rng.range(...M.walk), rank: rng() }); }
  const dt = 0.05, every = 4, n = people.length;
  const lanes = (P.lanes || WAYS.map((line) => ({ line }))).map(({ line: way }) => {
    const line = [...people].sort(LINES[way]), x = new Float64Array(n), state = new Uint8Array(n), at = new Float64Array(n), out = new Float64Array(n), sat = new Float64Array(n), up = line.map(() => []), taken = new Map(), X = [];
    let gone = 0, sum = 0, any = 0; for (let k = 0; k < n; k++) x[k] = -k * M.gap;
    for (let j = 0; gone < n && j < 40000; j++) {
      const t = j * dt; let ahead = 1e9, busy = 0; if (keep && j % every === 0) X.push(Float32Array.from(x));
      for (let k = 0; k < n; k++) { // from the front of the line to its end; state 0 walks or waits, 1 stands at the own row, 2 has left the aisle
        const p = line[k]; if (state[k] === 2) continue;
        if (state[k] === 1) { if (t >= out[k]) { state[k] = 2; gone++; out[k] = t; sat[k] = t + M.sit[0] + M.sit[1] * (2 - kind(p.c)); } else { busy++; ahead = x[k]; } continue; }
        const goal = p.r + M.door, v = clamp((ahead - M.gap - x[k]) / M.react, 0, p.walk); x[k] = Math.min(goal, x[k] + v * dt);
        if (x[k] >= goal - 1e-6) { for (let c = p.c < 3 ? 2 : 3; c !== p.c; c += side(c)) if (taken.has(p.r * 10 + c)) up[k].push(taken.get(p.r * 10 + c)); state[k] = 1; at[k] = t; out[k] = t + p.stow + up[k].length * M.up + M.clear; taken.set(p.r * 10 + p.c, k); }
        ahead = x[k];
      }
      if (busy) { sum += busy; any++; }
    }
    return { way, line, X, at, out, sat, up, full: Math.max(...sat), together: sum / any }; // together: how many put a bag away at the same time, on average
  });
  return { rows, M, people, lanes, step: dt * every };
}

// many passenger lists instead of one: the median time of every line and how often it comes in first, second, ...
//   node -e "import('./engine/sims/boarding-race.js').then((m) => console.log(m.tally()))"
export function tally(P = {}, lists = 1000) {
  const all = []; for (let s = 1; s <= lists; s++) all.push(board(P, s, false).lanes);
  return all[0].map((l, i) => { const v = all.map((a) => a[i].full).sort((a, b) => a - b), place = all[0].map((_, q) => all.filter((a) => a.filter((o) => o.full < a[i].full).length === q).length); return { line: l.way, median: v[lists >> 1], from: v[0], to: v[lists - 1], place, together: all.reduce((s, a) => s + a[i].together / lists, 0) }; });
}

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {}, RAW = P.words || {}, K = Math.min(W / 1080, H / 1920), OX = (W - 1080 * K) / 2, TAU = Math.PI * 2; // everything below is drawn on 1080 x 1920
  const run = board(P, preset.seed ?? 1), { M, rows: R, step } = run, L = run.lanes, LN = L.length, N = run.people.length, info = P.lanes || WAYS.map((line) => ({ line })), S = P.speed ?? 17, tail = preset.tail ?? 6;
  const label = L.map((l, i) => info[i].label || [l.way.toUpperCase()]), name = label.map((s) => s.join(' ')), done = L.map((l) => l.full / S), order = L.map((_, i) => i).sort((a, b) => done[a] - done[b]), first = order[0], last = order[LN - 1], third = done[order[LN - 2]], climax = done[last], end = climax + tail;
  const mmss = (s) => { s = Math.round(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, RANK = ['1ST', '2ND', '3RD', '4TH', '5TH'];
  const sorted = L.map((l) => [...l.sat].sort((a, b) => a - b)), seated = (i, t) => { const m = t * S + 1e-9, v = sorted[i]; let a = 0, b = v.length; while (a < b) { const c = (a + b) >> 1; if (v[c] <= m) a = c + 1; else b = c; } return a; };
  const posX = (l, k, m) => { const u = clamp(m / step, 0, l.X.length - 1.001), i = Math.floor(u); return lerp(l.X[i][k], l.X[i + 1][k], u - i); };

  // ---------- the clock of the video ----------
  const tZoom = third + (P.zoomAfter ?? 1.5), tOut = climax + 0.3, tBoard = climax + (P.boardAfter ?? 1.5), tBack = end - (P.back ?? 1.35), zoomK = (t) => ease.inOut((t - tZoom) / 1.1) * (1 - ease.inOut((t - tOut) / 0.8));
  const tGo = done.map((d, i) => d + (i === last ? 0.55 : 0.4)), PULL = 2300, AWAY = 1560, tIn = (i) => tBack + 0.07 * i, IN = 0.98;
  const lift = (i, t) => (t >= tIn(i) ? -AWAY * Math.pow(1 - clamp((t - tIn(i)) / IN), 3) : t > tGo[i] ? -0.5 * PULL * (t - tGo[i]) ** 2 : 0), hidden = (i, t) => lift(i, t) < -AWAY + 1, fresh = (i, t) => t >= tIn(i);
  const rush = (i, t) => { if (t >= tIn(i)) { const u = clamp((t - tIn(i)) / IN); return 0.45 * (1 - u) ** 2 * clamp((t - tIn(i)) / 0.2); } const v = t - tGo[i], q = 0.5 * PULL * v * v / AWAY; return v > 0 && q < 1 ? 1.9 * Math.sqrt(q) * (1 - q * q) * (1 - q) : 0; }; // how much air a plane moves: swells, then dies away
  // the tune runs at full speed while there is a race, gets tired when one plane is left and is back in time for the last seat
  const PACE = P.pace ?? 0.64, pace = (t) => (t < third || t >= climax ? 1 : 1 - (1 - PACE) * ease.inOut((t - third) / 1) * (1 - ease.inOut((t - (climax - 2.2)) / 2.2)));

  // ---------- one plane from above, nose down at the gate; x counts from its middle ----------
  const PITCH = P.pitch ?? 244, MID = P.mid ?? 536, CX = L.map((_, i) => MID + (i - (LN - 1) / 2) * PITCH), HW = 107, TAIL = 560, CABIN = 668, FRONT = 1362, NOSE = 1478, DOOR = 1336, Y1 = 1273, ROW = 583 / (R - 1), SEAT = 27, AISLE = 38;
  const rowY = (r) => Y1 - (r - 1) * ROW, seatX = (c) => side(c) * (AISLE / 2 + SEAT * (c < 3 ? 2.5 - c : c - 2.5));
  // the way in: up the bridge, through the door in the left wall, round the corner, up the aisle. 0 = the door, 1 = one row further
  const way = [], lay = (x, y) => { const q = way[way.length - 1]; way.push({ x, y, s: q ? q.s + Math.hypot(x - q.x, y - q.y) : 0 }); }, bend = (x0, y0, x1, y1, x2, y2) => { for (let i = 1; i <= 14; i++) { const u = i / 14, v = 1 - u; lay(v * v * x0 + 2 * v * u * x1 + u * u * x2, v * v * y0 + 2 * v * u * y1 + u * u * y2); } };
  lay(-122, 2300); lay(-122, 1376); bend(-122, 1376, -122, DOOR, -86, DOOR); lay(-44, DOOR); bend(-44, DOOR, 0, DOOR, 0, 1290); lay(0, Y1); const s1 = way[way.length - 1].s; lay(0, rowY(R) - ROW); const s0 = way.reduce((s, q) => (q.x <= -HW ? q.s : s), 0), gate = way.filter((q) => q.x <= -HW + 14);
  function spot(x) { // -> x, y and where the nose points (0 = to the tail)
    const x1 = M.door + 1, s = x >= x1 ? s1 + (x - x1) * ROW : x >= 0 ? lerp(s0, s1, x / x1) : s0 + x * ROW; let i = way.length - 2; while (i > 0 && way[i].s > s) i--; const a = way[i], b = way[i + 1], u = (s - a.s) / (b.s - a.s); return [lerp(a.x, b.x, u), lerp(a.y, b.y, u), Math.atan2(b.x - a.x, a.y - b.y)];
  }

  // ---------- who leads: the tail of that plane is gold ----------
  const FR = Math.ceil(end * fps) + 2, lead = []; { let cur = -1, next = -1, since = 0; for (let f = 0; f < FR; f++) { const t = f / fps, on = order.filter((i) => t < done[i]); let best = -1; if (on.length > 1) { const top = Math.max(...on.map((i) => seated(i, t))), all = on.filter((i) => seated(i, t) === top); best = !top ? -1 : all.includes(cur) ? cur : all[0]; } if (best !== next) { next = best; since = t; } if (best !== cur && (t - since > 0.2 || !on.includes(cur))) cur = best; lead.push(cur); } }
  const leads = (i, t) => { const f = Math.round(t * fps); let s = 0; for (let j = 0; j < 5; j++) if (lead[clamp(f - j, 0, FR - 1)] === i) s++; return s / 5; };

  // ---------- what can be heard ----------
  const events = [], curves = { pace: [], go: [] }, put = (type, t, o = {}) => { if (t >= 0 && t < end) events.push({ t: +t.toFixed(4), type, ...o }); }, panX = (i) => +(CX[i] / 1080).toFixed(3);
  L.forEach((l, i) => { l.sat.forEach((m) => put('seat', m / S, { x: panX(i), lane: i })); put('ding', done[i], { x: panX(i), lane: i }); put('dong', done[i] + 0.3, { x: panX(i), lane: i }); });
  order.forEach((i, j) => put('real', tBoard + 0.25 + j * 0.16, { x: panX(i), lane: i })); put('climax', climax, { x: 0.5 }); events.sort((a, b) => a.t - b.t);

  // ---------- red = nobody moves, amber = a bag goes up; worked out for every frame, so it can fade ----------
  const CELL = 4, CELLS = Math.ceil((R + M.door + 0.7) * CELL); let heat = null;
  function heats() {
    if (heat) return heat; const red = new Float32Array(FR * LN * CELLS), amb = new Float32Array(FR * LN * CELLS), a = new Float32Array(CELLS), b = new Float32Array(CELLS);
    L.forEach((l, i) => {
      const ha = new Float32Array(CELLS), hb = new Float32Array(CELLS);
      for (let f = 0; f < FR; f++) {
        const m = (f / fps) * S; a.fill(0); b.fill(0);
        for (let k = 0; k < N; k++) { if (m >= l.out[k]) continue; const own = m >= l.at[k], x = own ? l.line[k].r + M.door : posX(l, k, m); if (x < 0) break; const m0 = Math.max(0, m - 0.8), w = own ? 1 : clamp(1.25 - (posX(l, k, m + 0.8) - posX(l, k, m0)) / (m + 0.8 - m0) / 0.42); if (w <= 0) continue; const to = own ? b : a; for (let c = Math.max(0, Math.floor((x - 0.45) * CELL)); c <= Math.min(CELLS - 1, Math.floor((x + 0.42) * CELL)); c++) to[c] = Math.max(to[c], w); }
        for (let c = 0; c < CELLS; c++) { ha[c] += (a[c] - ha[c]) * (a[c] > ha[c] ? 0.55 : 0.3); hb[c] += (b[c] - hb[c]) * (b[c] > hb[c] ? 0.7 : 0.35); red[(f * LN + i) * CELLS + c] = ha[c]; amb[(f * LN + i) * CELLS + c] = hb[c]; }
      }
    });
    return (heat = { red, amb });
  }

  // ---------- colours and people ----------
  const ramp = gradient(pal.order || ['#dcfff0', '#43e2cf', '#3f92ff', '#8a5cf6']), FLOOR = pal.floor || '#0e1427', RED = pal.jam || '#ff2b45', AMBER = pal.bag || '#ffb52e', GOLD = pal.gold || '#ffd23f', TAILGOLD = pal.lead || '#ffc422', OURS = pal.ours || '#5fd0ff', INK = '#121c36';
  const tone = Array.from({ length: N }, (_, k) => ramp(N > 1 ? k / (N - 1) : 0)), HAIR = ['#2a1c16', '#4b2f20', '#7d4b26', '#c99a4a', '#dcb768', '#17171d', '#7f838f', '#33241c', '#a34d28'], SKIN = ['#f5d2b3', '#e2af87', '#c48a5d', '#8f5c3c', '#6d432c'], BAGS = ['#d5dbe8', '#93a6c8', '#66799f', '#8fd8c8', '#b9a2e6', '#e9dec7', '#a5977f'];
  const lrng = RNG((preset.seed ?? 1) + 4242), look = run.people.map(() => ({ hair: lrng.pick(HAIR), skin: lrng.pick(SKIN), bag: lrng.pick(BAGS), bag2: lrng.pick(BAGS) }));
  const EDGE = 'rgba(6,9,20,0.92)', shirt = tone.map((c) => rgba(shade(c, 0.3))), lap = tone.map((c) => rgba(shade(c, -0.42))), seatOn = tone.map((c) => rgba(c)), backOn = tone.map((c) => rgba(shade(c, -0.24))), seatOff = tone.map((c) => rgba(mix(FLOOR, c, 0.33))), rimOff = tone.map((c) => rgba(mix(FLOOR, c, 0.78)));
  function chair(g, x, y, c, b, rim) { roundRect(g, x - 11.5, y - 12, 23, 31, 6); g.fillStyle = c; g.fill(); if (rim) { g.lineWidth = 2.2; g.strokeStyle = rim; roundRect(g, x - 10.4, y - 10.9, 20.8, 28.8, 5); g.stroke(); } roundRect(g, x - 11.5, y - 19, 23, 9, 4); g.fillStyle = b; g.fill(); }
  // somebody from above. q: where they look (0 = to the tail), sits: knees in front, bags: how many are still in hand, raise: 0..1 on its way into the bin
  function person(g, p, k, x, y, q, { sits = false, bags = 0, raise = -1, s = 1 } = {}) {
    const o = look[p.id]; g.save(); g.translate(x, y); g.rotate(q); if (s !== 1) g.scale(s, s); g.lineWidth = 1.7; g.strokeStyle = EDGE;
    if (sits) { roundRect(g, -6.5, -17, 13, 18, 4); g.fillStyle = lap[k]; g.fill(); g.fillStyle = shirt[k]; for (const e of [-1, 1]) { roundRect(g, e * 9.4 - 2.3, -12, 4.6, 13, 2.3); g.fill(); } } // knees and arms
    if (bags > 0 && raise < 0) { roundRect(g, -6.5, 9, 13, 15, 3); g.fillStyle = o.bag; g.fill(); g.stroke(); }
    if (bags > 1) { roundRect(g, -8, 3, 16, 9, 3.5); g.fillStyle = o.bag2; g.fill(); g.stroke(); }
    if (raise >= 0) { g.lineCap = 'round'; g.lineWidth = 5; g.strokeStyle = o.skin; for (const e of [-1, 1]) { g.beginPath(); g.moveTo(e * 8.5, -2); g.lineTo(e * 5, -13 - 5 * raise); g.stroke(); } if (bags > 0) { const z = 1 + 0.25 * raise; roundRect(g, -8.5 * z, -20 - 9 * raise - 5 * z, 17 * z, 11 * z, 3); g.fillStyle = o.bag; g.fill(); g.lineWidth = 1.7; g.strokeStyle = EDGE; g.stroke(); } g.lineWidth = 1.7; g.strokeStyle = EDGE; }
    roundRect(g, -12.4, -5.2, 24.8, 11.4, 5.2); g.fillStyle = shirt[k]; g.fill(); g.stroke(); if (!sits && raise < 0) { g.fillStyle = shirt[k]; for (const e of [-1, 1]) { roundRect(g, e * 10 - 2.4, -9.5, 4.8, 8, 2.4); g.fill(); } } // square shoulders: a pointed oval with a head in it looks like an eye
    g.beginPath(); g.ellipse(0, -7, 4, 3, 0, 0, TAU); g.fillStyle = o.skin; g.fill(); g.beginPath(); g.arc(0, -1.6, 6.1, 0, TAU); g.fillStyle = o.hair; g.fill(); g.lineWidth = 1.2; g.stroke(); g.restore();
  }

  // ---------- the plane itself, painted once per lane: the empty seats already show the order of the line ----------
  const SS = 2.4, BW = 252, BY = TAIL - 12, BH = NOSE + 14 - BY; let art = null;
  const hull = (g, d = 0) => { const w = HW - d, a = TAIL + d, b = NOSE - d, e = 15 - d / 2; g.beginPath(); g.moveTo(-e, a + 8); g.quadraticCurveTo(0, a - 5, e, a + 8); g.bezierCurveTo(56 - d, a + 30, w, a + 60, w, a + 110); g.lineTo(w, FRONT); g.bezierCurveTo(w, FRONT + 66, w * 0.56, b, 0, b); g.bezierCurveTo(-w * 0.56, b, -w, FRONT + 66, -w, FRONT); g.lineTo(-w, a + 110); g.bezierCurveTo(-w, a + 60, -56 + d, a + 30, -e, a + 8); g.closePath(); };
  const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
  function plane(l) {
    const cv = canvas(BW * SS, BH * SS), g = cv.getContext('2d'); g.scale(SS, SS); g.translate(BW / 2, -BY);
    for (const s of [-1, 1]) { const lg = g.createLinearGradient(s * 100, 0, s * 125, 0); lg.addColorStop(0, '#6d7b9b'); lg.addColorStop(0.85, 'rgba(90,104,140,0.25)'); lg.addColorStop(1, 'rgba(90,104,140,0)'); g.fillStyle = lg; poly(g, [[s * 98, 1112], [s * 125, 1086], [s * 125, 928], [s * 98, 916]]); g.fillStyle = '#aab6cb'; poly(g, [[s * 8, 568], [s * 101, 592], [s * 107, 600], [s * 107, 622], [s * 50, 612]]); }
    g.save(); g.shadowColor = 'rgba(0,0,0,0.65)'; g.shadowBlur = 14 * SS; g.shadowOffsetY = 5 * SS; hull(g); g.fillStyle = '#dfe5ef'; g.fill(); g.restore();
    const lg = g.createLinearGradient(-HW, 0, HW, 0); [[0, '#8391ae'], [0.12, '#ccd5e5'], [0.5, '#eef2f9'], [0.88, '#ccd5e5'], [1, '#8391ae']].forEach(([u, c]) => lg.addColorStop(u, c)); hull(g); g.fillStyle = lg; g.fill();
    roundRect(g, -100, CABIN, 200, FRONT - CABIN, 15); g.fillStyle = FLOOR; g.fill(); g.fillStyle = '#1a2340'; g.fillRect(-AISLE / 2 + 1, CABIN + 6, AISLE - 2, DOOR + 16 - CABIN); g.fillRect(-100, DOOR - 16, 100, 32);
    g.fillStyle = '#1a2340'; g.fillRect(-HW - 1, DOOR - 18, 12, 36); g.fillStyle = '#6f86b4'; for (let r = 1; r <= R; r++) for (const s of [-1, 1]) { roundRect(g, s * 103.5 - 2.2, rowY(r) - 9, 4.4, 18, 2); g.fill(); }
    g.fillStyle = '#24304f'; for (const s of [-1, 1]) { poly(g, [[s * 3, 1438], [s * 40, 1420], [s * 53, 1424], [s * 40, 1442], [s * 3, 1456]]); }
    l.line.forEach((p, k) => chair(g, seatX(p.c), rowY(p.r), seatOff[k], rimOff[k], rimOff[k])); return cv;
  }
  let head = null; const cover = (from, to) => { const c = canvas(W, to * K), g = c.getContext('2d'); g.drawImage(background(W, H, preset.background || {}, RNG((preset.seed ?? 1) + 991)), 0, 0); g.globalCompositeOperation = 'destination-in'; const lg = g.createLinearGradient(0, 0, 0, to * K); lg.addColorStop(0, '#000'); lg.addColorStop(from / to, '#000'); lg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = lg; g.fillRect(0, 0, W, to * K); return c; };
  function top(ctx, k) { head = head || [cover(440, 500), cover(549, 567)]; ctx.drawImage(head[0], 0, 0); if (k < 1) { ctx.save(); ctx.globalAlpha = clamp((1 - k) / 0.7); ctx.drawImage(head[1], 0, 0); ctx.restore(); } } // what leaves goes under the words

  // ---------- the camera: it goes to the plane that is still boarding ----------
  const Z = P.zoom ?? 2.45, FY = P.zoomY ?? 1205, SY = P.zoomTo ?? 970, cam = (t) => { const k = zoomK(t); return { k, z: lerp(1, Z, k), fx: CX[last], fy: FY, sx: lerp(CX[last], 540, k), sy: lerp(FY, SY, k) }; };

  // ---------- the words ----------
  const g0 = canvas(4, 4).getContext('2d'), hk = preset.hook || {}, hookY = 1920 * (hk.y ?? 0.078), hgap = 1920 * (hk.gap ?? 0.008), tHook = (hk.until ?? 3.6) + 0.25, tLegend = P.legendAt ?? 7;
  const say = (from, to, w, i) => (w && to > from ? { from, to, ...w, i, laid: null } : null), fillIn = (s, i = 0) => String(s).replace('{place}', i === last ? 'LAST' : RANK[order.indexOf(i)]).replace('{name}', name[i]).replace('{time}', mmss(L[i].full)).replace('{speed}', String(S)).replace('{n}', N).replace('{left}', LN - 1 - order.indexOf(i));
  const wins = RAW.places || [], story = [say(tHook, tLegend, RAW.same), say(tLegend, done[first], RAW.legend), ...order.slice(0, -1).map((i, j) => say(done[i], j < LN - 2 ? done[order[j + 1]] : Math.min(third + (P.whyAfter ?? 3), climax), wins[Math.min(j, wins.length - 1)], i)), say(third + (P.whyAfter ?? 3), climax, RAW.why), say(climax, tBoard, RAW.last, last), say(tBoard, end - (hk.back ?? 0), RAW.real)].filter(Boolean);
  function laid(w) { if (w.laid) return w.laid; let y = hookY; return (w.laid = w.lines.map((s, i) => { const text = fillIn(s, w.i), f = fitFont(g0, text, 'Lilita', 400, w.sizes?.[i] ?? [66, 98][i], 929, 0.02), up = f.size * 0.8, dn = f.size * 0.22; y += up; const o = { text, size: f.size, y, color: w.colors?.[i] ?? ['#ffffff', GOLD][i], box: { x: 540 - f.w / 2, y: y - up, w: f.w, h: up + dn + f.size * 0.08 } }; y += dn + hgap; return o; })); }
  const storyA = (w, t) => clamp((t - w.from) / 0.14) * clamp((w.to - t) / 0.14), width = (s, font) => { g0.font = font; return g0.measureText(s).width; };
  // the clock, with what it is right next to it
  const CS = 78, NS = 34, note = (RAW.note || ['SIMULATION', '{speed} TIMES AS FAST']).map((s) => fillIn(s)), clockY = 432; let clockBox = null;
  const clock = (t) => mmss(t < climax ? t * S : t < tBack ? L[last].full : L[last].full * (1 - ease.inOut((t - tBack) / 0.7)));
  function clockAt() { if (clockBox) return clockBox; const cell = width('0', `800 ${CS}px Rubik`) * 1.02, col = width(':', `800 ${CS}px Rubik`), w = 3 * cell + col, nw = Math.max(...note.map((s) => width(s, `400 ${NS}px Lilita`))), x = 540 - (w + 26 + nw) / 2; return (clockBox = { cell, col, w, nw, x, nx: x + w + 26 }); }

  // ---------- drawing ----------
  const popIn = (t, from, d = 0.3) => (t < from ? 0 : ease.back((t - from) / d)), GY = 684, TY = 836, TERM = 1600, boardA = (t) => clamp((t - tBoard) / 0.25) * (1 - clamp((t - tBack) / 0.22)), gateA = (i, t) => (t < tGo[i] + 0.25 ? 0 : 1 - clamp((t - tBack) / 0.22)), tShow = (i) => tGo[i] + 0.82, far = (k) => 1 - clamp(k / 0.3), close = (k) => clamp((k - 0.55) / 0.35); // tShow: the nose has cleared the number on the ground
  function ground(ctx, t, k) {
    ctx.strokeStyle = 'rgba(150,178,240,0.07)'; ctx.lineWidth = 3; for (let y = 610; y < TERM; y += 178) { ctx.beginPath(); ctx.moveTo(-700, y); ctx.lineTo(1800, y); ctx.stroke(); }
    const lg = ctx.createLinearGradient(0, TERM, 0, 1920); lg.addColorStop(0, '#2a3554'); lg.addColorStop(1, '#141b30'); ctx.fillStyle = lg; ctx.fillRect(-700, TERM, 2500, 500); ctx.fillStyle = '#465681'; ctx.fillRect(-700, TERM - 6, 2500, 8); const lane = 1 - boardA(t);
    CX.forEach((cx, i) => {
      ctx.fillStyle = rgba('#f0be3c', 0.4 * lane); ctx.fillRect(cx - 2.5, 560, 5, NOSE - 560); ctx.fillStyle = 'rgba(240,190,60,0.42)'; ctx.fillRect(cx - 84, NOSE - 2, 168, 5);
      ctx.fillStyle = '#ffdf9a'; for (const x of [-46, -8, 30, 68]) { ctx.globalAlpha = 0.5; roundRect(ctx, cx + x, TERM + 38, 26, 34, 4); ctx.fill(); } ctx.globalAlpha = 1;
      const a = gateA(i, t) * far(k), b = 1 - clamp((t - tBoard) / 0.2); if (a <= 0) return;
      ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.font = '800 76px Rubik'; ctx.fillStyle = OURS; ctx.fillText(mmss(L[i].full), cx, GY);
      if (b > 0 && i !== last) { const j = order.indexOf(i), c = ['#ffcf3a', '#cfd9ea', '#e39a5b', '#8d95b8'][Math.min(j, 3)]; ctx.globalAlpha = a * b; ctx.translate(cx, 1010); const z = popIn(t, tShow(i) - 0.35); ctx.scale(z, z); ctx.beginPath(); ctx.arc(0, 0, 62, 0, TAU); ctx.fillStyle = rgba(shade(c, -0.35)); ctx.fill(); ctx.beginPath(); ctx.arc(0, 0, 51, 0, TAU); ctx.fillStyle = c; ctx.fill(); ctx.font = '400 72px Lilita'; ctx.fillStyle = INK; ctx.fillText(String(j + 1), 0, 25); }
      ctx.restore();
    });
  }
  function bridges(ctx) { for (const cx of CX) { ctx.save(); ctx.translate(cx, 0); ctx.lineJoin = 'round'; const go = () => { ctx.beginPath(); gate.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke(); }; ctx.lineWidth = 48; ctx.strokeStyle = '#9fadc8'; go(); ctx.lineWidth = 38; ctx.strokeStyle = '#1d2743'; go(); ctx.restore(); } }
  function streak(ctx, k, x0, y0, x1, y1) { const d = Math.hypot(x1 - x0, y1 - y0); if (d < 9 || d > 160) return; ctx.save(); ctx.globalAlpha = 0.3; ctx.lineCap = 'round'; ctx.lineWidth = 15; ctx.strokeStyle = shirt[k]; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.restore(); }
  const GLOW = 16, strip = canvas(GLOW + 1, CELLS), sg = strip.getContext('2d'), sd = sg.createImageData(GLOW + 1, CELLS), red3 = hex(RED), amb3 = hex(AMBER);
  function jam(ctx, i, t) { // the floor of the aisle
    const h = heats(), o = (clamp(Math.round(t * fps), 0, FR - 1) * LN + i) * CELLS, x1 = M.door + 1, C1 = Math.floor(x1 * CELL); let sr = 0, sa = 0;
    for (let c = 0; c < CELLS; c++) { const r = h.red[o + c], a = h.amb[o + c], v = Math.max(r, a), u = a / Math.max(1e-3, r + a), y = CELLS - 1 - c; if (c < C1) { sr += r / C1; sa += a / C1; } for (let q = 0; q <= GLOW; q++) { const w = q === GLOW ? 0.94 : 0.42 * Math.sin((Math.PI * (q + 0.5)) / GLOW) ** 2 * clamp((c - C1 + 1) / 5), d = (y * (GLOW + 1) + q) * 4; for (let e = 0; e < 3; e++) sd.data[d + e] = lerp(red3[e], amb3[e], u); sd.data[d + 3] = 255 * v * w; } }
    sg.putImageData(sd, 0, 0); const y0 = Y1 - ((CELLS + 0.5) / CELL - x1) * ROW, hgt = ((CELLS - C1) / CELL) * ROW, src = CELLS - C1; ctx.save();
    ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(strip, 0.5, 0, GLOW - 1, src, -58, y0, 116, hgt); ctx.globalCompositeOperation = 'source-over'; ctx.drawImage(strip, GLOW, 0, 1, src, -AISLE / 2 + 1, y0, AISLE - 2, hgt);
    const v = Math.max(sr, sa); if (v > 0.02) { ctx.beginPath(); way.forEach((q) => { if (q.s >= s0 - 2 && q.s <= s1 + 0.01) ctx.lineTo(q.x, q.y); }); ctx.lineTo(0, y0 + hgt - 0.5); ctx.lineWidth = AISLE - 6; ctx.lineJoin = 'round'; ctx.strokeStyle = rgba(mix(RED, AMBER, (0.6 * sa) / Math.max(1e-3, sr + sa)), clamp(1.5 * v) * 0.94); ctx.stroke(); }
    ctx.restore();
  }
  function crowd(ctx, i, t) { // everybody of one plane, each in their own state
    const l = L[i], m = t * S, dm = S / fps, late = []; const rise = new Map(); for (let k = 0; k < N; k++) if (l.up[k].length && m > l.at[k] + l.line[k].stow && m < l.out[k]) for (const b of l.up[k]) rise.set(b, Math.sin((Math.PI * (m - l.at[k] - l.line[k].stow)) / (l.out[k] - l.at[k] - l.line[k].stow)));
    for (let k = 0; k < N; k++) { if (m < l.sat[k]) continue; const p = l.line[k], x = seatX(p.c), y = rowY(p.r), age = (m - l.sat[k]) / S, u = rise.get(k) || 0; chair(ctx, x, y, seatOn[k], backOn[k]); person(ctx, p, k, x - side(p.c) * 7 * u, y - 1, Math.PI, { sits: u < 0.3, s: 1 + 0.35 * Math.exp(-age * 9) + 0.12 * u }); if (age < 0.35) { ctx.save(); ctx.globalAlpha = 0.8 * (1 - age / 0.35); roundRect(ctx, x - 13 - 9 * age, y - 20 - 9 * age, 26 + 18 * age, 41 + 18 * age, 7); ctx.lineWidth = 3; ctx.strokeStyle = '#ffffff'; ctx.stroke(); ctx.restore(); } }
    for (let k = N - 1; k >= 0; k--) {
      if (m >= l.sat[k]) continue; const p = l.line[k], free = l.out[k] - M.clear, y = rowY(p.r);
      if (m < l.at[k]) { const [x, yy, q] = spot(posX(l, k, m)); if (yy > 1990) continue; const o = spot(posX(l, k, m - dm)); streak(ctx, k, o[0], o[1], x, yy); person(ctx, p, k, x, yy, q, { bags: p.bags }); } else late.push(k);
      if (m >= l.at[k] && m >= free) { const u = clamp((m - free) / (l.sat[k] - free)), e = u * u * (3 - 2 * u), x = lerp(0, seatX(p.c), e), z = lerp(0, seatX(p.c), Math.max(0, e - 0.3)); streak(ctx, k, z, y, x, y); person(ctx, p, k, x, y - 1, (side(p.c) * Math.PI) / 2 + side(p.c) * e * (Math.PI / 2)); }
    }
    for (const k of late) { const p = l.line[k]; if (m >= l.out[k] - M.clear) continue; const y = rowY(p.r), u = clamp((m - l.at[k]) / p.stow); person(ctx, p, k, 0, y, (side(p.c) * Math.PI) / 2, { bags: p.bags && u < 1 ? p.bags : 0, raise: u < 1 ? u : 0 }); ctx.beginPath(); ctx.arc(0, y, 18.5, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.04, u)); ctx.lineWidth = 4.4; ctx.lineCap = 'round'; ctx.strokeStyle = '#fff1c9'; ctx.stroke(); ctx.lineCap = 'butt'; }
  }
  function newLine(ctx, i, t) { ctx.save(); ctx.translate(CX[i], 0); const u = 1 - Math.pow(1 - clamp((t - tBack - 0.1) / (end - tBack - 0.16)), 3); for (let k = N - 1; k >= 0; k--) { const [x, y, q] = spot(-k * M.gap - 15 * (1 - u)); if (y > 1990) continue; person(ctx, L[i].line[k], k, x, y, q, { bags: L[i].line[k].bags }); } ctx.restore(); } // the next flight walks up
  const countAt = (i, t) => (fresh(i, t) ? 0 : seated(i, t)), countBox = (n) => { const a = width(String(n), '800 50px Rubik'), b = width(`/${N}`, '800 28px Rubik'); return { a, w: a + b + 2 }; };
  function flight(ctx, i, t) {
    if (hidden(i, t)) return; const l = L[i], cx = CX[i], dy = lift(i, t), isNew = fresh(i, t); ctx.save(); ctx.translate(cx, dy); art = art || L.map(plane); ctx.drawImage(art[i], -BW / 2, BY, BW, BH);
    const g = isNew ? 0 : Math.max(leads(i, t), t >= done[i] ? 1 : 0); if (g > 0) { ctx.save(); hull(ctx, 1.5); ctx.clip(); ctx.globalAlpha = g; ctx.fillStyle = t >= done[i] && i === last ? '#c9d2e4' : TAILGOLD; ctx.fillRect(-HW, TAIL, 2 * HW, CABIN - 5 - TAIL); ctx.restore(); }
    const n = countAt(i, t), b = countBox(n); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.fillStyle = INK; ctx.font = '800 50px Rubik'; ctx.fillText(String(n), -b.w / 2, 655); ctx.font = '800 28px Rubik'; ctx.fillText(`/${N}`, -b.w / 2 + b.a + 2, 655);
    if (!isNew && t < done[i] + 0.1) jam(ctx, i, t); if (isNew) { ctx.restore(); return; }
    const zk = zoomK(t); if (i === last && zk > 0 && t < climax) { let k = 0; while (k < N && t * S >= l.sat[k]) k++; if (k < N) { ctx.globalAlpha = zk; roundRect(ctx, -97, rowY(l.line[k].r) - 23, 194, 46, 9); ctx.lineWidth = 3.4; ctx.strokeStyle = '#ffffff'; ctx.stroke(); ctx.globalAlpha = 1; } } // the row that everybody at the front of the line needs
    crowd(ctx, i, t); const f = t - done[i]; if (f >= 0 && f < 0.7) { ctx.save(); hull(ctx); ctx.globalAlpha = 0.75 * Math.exp(-f * 7); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (1 - f / 0.7) ** 1.5; ctx.lineWidth = 5 + 40 * f; ctx.strokeStyle = i === last ? '#9fb4e8' : GOLD; hull(ctx, -4 - 26 * f); ctx.stroke(); ctx.restore(); }
    ctx.restore();
  }
  const crng = RNG((preset.seed ?? 1) + 77), paper = Array.from({ length: 90 }, () => ({ x: crng.range(-60, 60), vx: crng.range(-330, 330), vy: crng.range(-1250, -650), w: crng.range(9, 16), h: crng.range(6, 10), q: crng.range(0, TAU), vq: crng.range(-9, 9), late: crng.range(0, 0.35), c: crng.pick([GOLD, OURS, '#ffffff', '#43e2cf', '#8a5cf6']) }));
  function results(ctx, t) { // ours and the real test, as bars
    const a = boardA(t); if (t < tBoard || a <= 0) return; const base = 1470, k = 545 / Math.max(...L.map((l, i) => Math.max(l.full, info[i].real || 0))), down = 1 - ease.inOut((t - (tBack - 0.04)) / 0.34); ctx.save(); ctx.globalAlpha = 1;
    CX.forEach((cx, i) => { [[L[i].full, OURS, -78, 0], [info[i].real, GOLD, 6, 0.25]].forEach(([s, c, x, wait]) => { if (!s) return; const h = s * k * ease.out((t - tBoard - wait - order.indexOf(i) * 0.16) / 0.55) * down; if (h < 3) return; const lg = ctx.createLinearGradient(0, base - h, 0, base); lg.addColorStop(0, rgba(c)); lg.addColorStop(1, rgba(mix(c, FLOOR, 0.55))); roundRect(ctx, cx + x, base - h, 72, h, 11); ctx.fillStyle = lg; ctx.fill(); }); });
    const top1 = base - Math.max(L[first].full, info[first].real || 0) * k, z = popIn(t, tBoard + 0.75, 0.35); if (z > 0) { ctx.save(); ctx.globalAlpha = a; ctx.translate(CX[first], top1 - 34 + 6 * Math.sin((t - tBoard) * 5)); ctx.scale(z, z); ctx.fillStyle = GOLD; ctx.beginPath(); ctx.moveTo(-46, 16); ctx.lineTo(-54, -30); ctx.lineTo(-24, -8); ctx.lineTo(0, -44); ctx.lineTo(24, -8); ctx.lineTo(54, -30); ctx.lineTo(46, 16); ctx.closePath(); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(8,10,22,0.8)'; ctx.stroke(); ctx.fillStyle = '#fff3c4'; for (const [x, y] of [[-54, -32], [0, -46], [54, -32]]) { ctx.beginPath(); ctx.arc(x, y, 6.5, 0, TAU); ctx.fill(); } ctx.restore(); }
    for (const p of paper) { const u = t - tBoard - 0.6 - p.late; if (u <= 0) continue; const drag = (1 - Math.exp(-1.5 * u)) / 1.5, y = top1 - 40 + p.vy * drag + 330 * u * u * (u < 1 ? 1 : 1 / u ** 0.6), x = CX[first] + p.x + p.vx * drag + 16 * Math.sin(u * 4 + p.q); if (y > 1700) continue; ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.rotate(p.q + p.vq * u); ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(u * 6 + p.q))); ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore(); }
    ctx.restore();
  }
  const HEADS = [RAW.ours || 'OUR SIMULATION', RAW.test || 'REAL TEST'], headY = [602, 754], HS = 37;
  function table(ctx, t) { // the headings and the second row of times
    const a = boardA(t); if (a <= 0) return; ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.globalAlpha = a; HEADS.forEach((s, i) => { ctx.font = `400 ${HS}px Lilita`; const w = ctx.measureText(s).width / 2 + 18; ctx.fillStyle = [OURS, GOLD][i]; ctx.fillText(s, MID, headY[i]); ctx.globalAlpha = a * 0.4; ctx.fillRect(66, headY[i] - 13, MID - w - 66, 3); ctx.fillRect(MID + w, headY[i] - 13, MID - w - 66, 3); ctx.globalAlpha = a; });
    order.forEach((i, j) => { const z = popIn(t, tBoard + 0.25 + j * 0.16); if (!info[i].real || z <= 0) return; ctx.save(); ctx.translate(CX[i], TY - 27); ctx.scale(z, z); ctx.font = '800 76px Rubik'; ctx.fillStyle = GOLD; ctx.fillText(mmss(info[i].real), 0, 27); ctx.restore(); }); ctx.restore();
  }
  function names(ctx, t, k) { if (far(k) <= 0) return; ctx.save(); ctx.globalAlpha = far(k); label.forEach((s, i) => s.forEach((w, j) => extruded(ctx, w, CX[i], 545 - (s.length - 1 - j) * 43, { size: 41, color: '#ffffff', depth: 0.05, outline: 0.12, spacing: 0.01 }))); ctx.restore(); }
  function words(ctx, t, k) {
    for (const w of story) { const a = storyA(w, t); if (a <= 0 || t < w.from) continue; const z = ease.back((t - w.from) / 0.3), L0 = laid(w), my = (L0[0].box.y + L0[L0.length - 1].box.y + L0[L0.length - 1].box.h) / 2, big = Math.max(...L0.map((l) => l.size)), age = t - w.from; ctx.save(); ctx.globalAlpha = a; ctx.translate(540, my); ctx.scale(0.85 + 0.15 * z, 0.85 + 0.15 * z); ctx.translate(-540, -my); L0.forEach((l) => extruded(ctx, l.text, 540, l.y, { size: l.size, color: l.color, depth: l.size === big ? 0.075 : 0.045, depthColor: rgba(shade(l.color, -0.62)), outline: 0.1, spacing: 0.02, glow: w.flash && age < 0.6 ? 0.25 * (1 - age / 0.6) : 0 })); ctx.restore(); }
    const c = clockAt(), f = t - climax, hot = f >= 0 && f < 0.8 ? 1 - f / 0.8 : 0; ctx.save(); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center'; ctx.font = `800 ${CS}px Rubik`; ctx.fillStyle = rgba(mix('#ffffff', GOLD, hot)); let x = c.x; for (const ch of clock(t)) { const w = ch === ':' ? c.col : c.cell; ctx.fillText(ch, x + w / 2, clockY); x += w; } ctx.textAlign = 'left'; ctx.font = `400 ${NS}px Lilita`; ctx.fillStyle = pal.note || '#b3aed4'; note.forEach((s, i) => ctx.fillText(s, c.nx, clockY - 33 + i * 34)); ctx.restore();
    if (close(k) > 0) { ctx.save(); ctx.globalAlpha = close(k); ctx.textAlign = 'center'; ctx.font = '800 118px Rubik'; ctx.fillStyle = '#ffffff'; ctx.fillText(String(seated(last, t)), SIDE, 920); ctx.font = '400 46px Lilita'; ctx.fillStyle = GOLD; SEATS.forEach((s, i) => ctx.fillText(s, SIDE, 976 + i * 48)); ctx.restore(); }
  }
  const SIDE = 154, SEATS = (RAW.of || ['OF {n}', 'SEATED']).map((s) => fillIn(s));

  let t = 0, f = 0; const near = (v) => Math.round(v * 10) / 10, typical = P.typical || null;
  return {
    get t() { return t; }, get count() { return L.reduce((s, _, i) => s + seated(i, t), 0); }, get countAt() { return -9; }, get climax() { return t >= climax - 1e-9 ? climax : null; }, get winner() { return name[first]; },
    events, curves, run,
    // `scan` sorts by this: with `typical` (the medians of many lists) the most ordinary runs come first
    info() { const off = typical ? Math.max(...L.map((l, i) => Math.abs(l.full - typical[i]))) : 0; return { score: +(10 - off / 5).toFixed(2), line: `${order.map((i, j) => `${j + 1} ${L[i].way} ${mmss(L[i].full)}`).join(' | ')}${typical ? ` | at most ${near(off)} s from the usual` : ''} | together ${L.map((l) => `${l.way} ${near(l.together)}`).join(', ')} | video: ${order.map((i) => near(done[i])).join(', ')}, end ${near(end)} s` }; },
    step() { f++; t = f / fps; curves.pace.push(+pace(t).toFixed(4)); curves.go.push(+Math.min(1.5, L.reduce((s, _, i) => s + rush(i, t), 0)).toFixed(4)); },
    checksum() { let h = 7; const m = t * S; for (const l of L) for (let k = 0; k < N; k++) h = (h * 31 + Math.round((m < l.at[k] ? posX(l, k, m) : m < l.sat[k] ? 500 + k : 900 + k) * 1000)) % 1000003; return `${f}|${(h + 1000003) % 1000003}|${L.map((_, i) => seated(i, t)).join(',')}`; },
    boxes(now) {
      const out = [], put = (kindOf, text, x, y, w, h) => out.push({ kind: kindOf, text, x: OX + x * K, y: y * K, w: w * K, h: h * K }), c = clockAt(), { k } = cam(now);
      for (const s of story) if (now >= s.from && storyA(s, now) > 0.3) for (const l of laid(s)) put('story', l.text, l.box.x, l.box.y, l.box.w, l.box.h);
      put('clock', clock(now), c.x, clockY - CS * 0.74, c.w, CS * 0.76); note.forEach((s, i) => put('note', s, c.nx, clockY - 33 + i * 34 - NS * 0.76, width(s, `400 ${NS}px Lilita`), NS * 0.84));
      if (far(k) > 0.3) label.forEach((s, i) => s.forEach((w, j) => { const wd = width(w, '400 41px Lilita') * 1.02; put('lane', w, CX[i] - wd / 2, 545 - (s.length - 1 - j) * 43 - 32, wd, 35); }));
      L.forEach((l, i) => { const n = countAt(i, now), b = countBox(n); if (k < 0.05 && Math.abs(lift(i, now)) < 4) put('count', `${n}/${N}`, CX[i] - b.w / 2, 618, b.w, 38); if (far(k) > 0.3 && now >= tShow(i) && gateA(i, now) > 0.3) { const s = mmss(l.full), w = width(s, '800 76px Rubik'); put('time', s, CX[i] - w / 2, GY - 56, w, 58); if (i !== last && now < tBoard) { const wd = width('4', '400 72px Lilita'); put('place', String(order.indexOf(i) + 1), CX[i] - wd / 2, 975, wd, 62); } } });
      if (boardA(now) > 0.3) { HEADS.forEach((s, i) => { const w = width(s, `400 ${HS}px Lilita`); put('head', s, MID - w / 2, headY[i] - 28, w, 30); }); order.forEach((i, j) => { if (info[i].real && now > tBoard + 0.4 + j * 0.16) { const s = mmss(info[i].real), w = width(s, '800 76px Rubik'); put('real', s, CX[i] - w / 2, TY - 56, w, 58); } }); }
      if (close(k) > 0.3) { const w = width('00', '800 118px Rubik'); put('count', String(seated(last, now)), SIDE - w / 2, 832, w, 90); SEATS.forEach((s, i) => { const wd = width(s, '400 46px Lilita'); put('count', s, SIDE - wd / 2, 942 + i * 48, wd, 38); }); }
      return out;
    },
    draw(ctx, { t: now }) {
      const c = cam(now); ctx.save(); ctx.translate(OX, 0); ctx.scale(K, K);
      ctx.save(); ctx.translate(c.sx, c.sy); ctx.scale(c.z, c.z); ctx.translate(-c.fx, -c.fy); ground(ctx, now, c.k); bridges(ctx); results(ctx, now); if (now >= tBack) L.forEach((_, i) => newLine(ctx, i, now)); L.forEach((_, i) => flight(ctx, i, now)); ctx.restore();
      ctx.restore(); top(ctx, c.k); ctx.save(); ctx.translate(OX, 0); ctx.scale(K, K); table(ctx, now); names(ctx, now, c.k); words(ctx, now, c.k); ctx.restore();
    },
  };
}
