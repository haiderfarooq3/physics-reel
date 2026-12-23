// flag-race: a marble race. Flag balls fall, roll and bounce down one long course and the first one over the line wins.
// The course is the list of sections in the preset (`course`), stacked from top to bottom: pegs, ramps, split (a short
// way and a long way), gate (a funnel whose doors open once `need` balls are in), seesaws, spinners, funnel (a narrow neck), bumpers, drop,
// and for cricket: wicket (a gate made of three stumps and two bails that falls over) and bats (they swing from the side walls).
// The balls are flags (`flags`) or teams (`clubs`: { name, full, tag, colors, pattern }, drawn from colours and a tag, never a crest).
// The camera frames the front group, the strip under the hook shows the first five.
// Every ball has the same size, weight and rules, and the seed shuffles the start places and pushes every ball a hair
// to one side: pure chance, the code knows no country. Physics: rolling balls with gravity, bounce and friction against
// each other, bars, pegs and turning bars, at a fixed substep, so the same seed gives the same race. Nobody can get stuck
// for good: a ball that hasn't moved for `stuckAfter` seconds (unless it waits at a closed gate) gets a small push, the
// same for everyone. World units are pixels of a 1080 wide frame, y runs down the course and 0 is the start.
import { RNG } from '../core/rng.js';
import { FLAGS, drawFlagBall, clubBall } from '../core/flags.js';
import { rgba, mix, clamp, lerp, ease, canvas, hex, shade, roundRect, extruded } from '../core/gfx.js';
import { sequence } from '../../tools/melodies.mjs';

const TAU = Math.PI * 2, MID = 540;
const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'TH' : ['TH', 'ST', 'ND', 'RD'][n % 10] || 'TH');

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {}, K = Math.min(W, H) / 1080, VH = H / K;
  const rng = RNG(preset.seed ?? 1), fx = rng.fork(5), shove = rng.fork(9);
  const clubs = Array.isArray(P.clubs) && P.clubs.length ? P.clubs : null;
  const codes = clubs ? clubs.map((c) => String(c.tag || c.name)) : P.flags || ['USA', 'IND', 'BRA', 'IDN', 'MEX', 'JPN', 'GER', 'PHI', 'TUR', 'GBR', 'FRA', 'PAK', 'KOR', 'ESP', 'ARG', 'NGA'], N = codes.length, faces = clubs ? clubs.map((c) => clubBall(c)) : codes;
  const names = clubs ? clubs.map((c) => String(c.name || c.tag).toUpperCase()) : codes.map((c) => ((P.names || {})[c] || (FLAGS[c] ? FLAGS[c].name : c)).toUpperCase());
  const full = clubs ? clubs.map((c) => String(c.full || c.name || c.tag).toUpperCase()) : names; // the banner has room for the whole name
  const R = P.ball ?? 40, D = 2 * R, G = P.gravity ?? 1500, VMAX = P.maxSpeed ?? 1350, SUB = P.substeps ?? 10, REST = 80; // slower hits than REST don't bounce
  const X0 = P.side ?? 44, X1 = 1080 - X0, WIDE = X1 - X0, TOP = P.viewTop ?? 502, ANCHOR = P.leaderAt ?? 1180, tGo = P.go ?? 0.3;

  // ---------- the course ----------
  const bars = [], pegs = [], spins = [], gates = [], signs = [], zones = [];
  const bar = (x1, y1, x2, y2, o = {}) => { const dx = x2 - x1, dy = y2 - y1; bars.push({ x1, y1, x2, y2, dx, dy, inv: 1 / (dx * dx + dy * dy), h: 12, e: 0.28, mu: 0.3, lit: -9, ...o }); };
  const peg = (x, y, r, o = {}) => pegs.push({ x, y, r, e: P.bounce ?? 0.5, mu: 0.12, kick: 0, lit: -9, ...o });
  const sign = (text, y, o = {}) => { if (text) signs.push({ text, x: MID, y, size: 150, a: 0.12, ...o }); };
  const BUILD = { // each one draws itself from y down and says how tall it is
    pegs(s, y) { // rows of pegs; every other row starts and ends on a side wall, so there is no pocket between a peg and the wall
      const per = s.per ?? 7, p = WIDE / per, gap = s.gap ?? 116, r = s.peg ?? 16, rows = s.rows ?? 7;
      for (let j = 0; j < rows; j++) for (let i = j % 2 ? 1 : 0; i <= (j % 2 ? per - 2 : per); i++) peg(X0 + (i + (j % 2 ? 0.5 : 0)) * p, y + 110 + j * gap, r);
      sign(s.name ?? 'PEGS', y + 110 + (rows - 1) * gap / 2); return 110 + rows * gap;
    },
    ramps(s, y) { // long ramps, left and right in turn, with a gap at the low end
      const n = s.n ?? 3, drop = s.drop ?? 200, gap = s.gap ?? 150, step = s.step ?? 400, hole = s.hole ?? 116; // holes: { "1": 0.5 } = a hole halfway down the second ramp: slow balls drop through it and get ahead
      for (let k = 0; k < n; k++) {
        const a = y + 90 + k * step, left = (k + (s.from === 'right' ? 1 : 0)) % 2 === 0, xa = left ? X0 : X1, xb = left ? X1 - gap : X0 + gap, at = (s.holes || {})[k], q = (f) => [lerp(xa, xb, f), a + drop * f];
        if (at == null) bar(xa, a, xb, a + drop); else { const w = (hole / 2 + 12) / Math.abs(xb - xa); bar(xa, a, ...q(at - w)); bar(...q(at + w), xb, a + drop); }
      }
      sign(s.name ?? 'RAMPS', y + 90 + (n - 1) * step / 2 + drop / 2 + 150); return 90 + (n - 1) * step + drop + 150;
    },
    split(s, y) { // a wall down the middle: a few pegs on the short side, small ramps on the long side
      const n = s.n ?? 3, step = s.step ?? 250, drop = s.drop ?? 120, gap = s.gap ?? 128, h = 170 + n * step + 40, short = s.short === 'random' ? rng.sign() : s.short === 'left' ? -1 : 1, w = 20;
      const a0 = short > 0 ? X0 : MID + w, a1 = short > 0 ? MID - w : X1, b0 = short > 0 ? MID + w : X0, b1 = short > 0 ? X1 : MID - w;
      bar(MID, y + 150, MID, y + h, { h: w }); peg(MID, y + 140, 34, { e: 0.5, post: true });
      for (let k = 0; k < n; k++) { const q = y + 210 + k * step; if ((k + (short > 0 ? 0 : 1)) % 2) bar(a1, q, a0 + gap, q + drop); else bar(a0, q, a1 - gap, q + drop); }
      for (let j = 0; j < (s.rows ?? 4); j++) for (const f of j % 2 ? [0.5] : [0.27, 0.73]) peg(lerp(b0, b1, f), y + 260 + j * (n * step - 60) / (s.rows ?? 4), s.peg ?? 18);
      sign(s.name ?? 'LEFT OR RIGHT?', y - 10, { size: 104 }); sign('LONG WAY', y + 118, { x: (a0 + a1) / 2, size: 66, a: 0.5 }); sign('SHORT WAY', y + 118, { x: (b0 + b1) / 2, size: 66, a: 0.5 }); return h + 30;
    },
    gate(s, y) { // a funnel with two sliding doors in its neck: they open once `need` balls are in, and stay open
      const neck = s.neck ?? 330, deep = s.depth ?? 300, l = MID - neck / 2, r = MID + neck / 2, gy = y + 60 + deep + 90;
      bar(X0, y + 60, l, y + 60 + deep); bar(X1, y + 60, r, y + 60 + deep); bar(l, y + 60 + deep, l, gy + 26); bar(r, y + 60 + deep, r, gy + 26);
      gates.push({ y0: y + 60, y: gy, l, r, need: Math.min(N, s.need ?? 8), wait: s.maxWait ?? 6, o: 0, h: 13, open: null, got: 0, first: null, seen: new Set(), pop: -9 });
      sign(s.name ?? 'THE GATE', y - 10, { size: 130 }); return 60 + deep + 90 + 230;
    },
    spinners(s, y) { // turning bars, two at the sides and one in the middle in turn
      const rows = s.rows ?? 3, gap = s.gap ?? 330, L = s.arm ?? 150, w = s.spin ?? 2.3;
      for (let j = 0; j < rows; j++) { const q = y + 210 + j * gap;
        if (j % 2) { spins.push({ x: MID, y: q, L: s.armMid ?? 190, w: -w * 0.9, a0: 0.4, n: s.bars ?? 2, h: 13, lit: -9 }); if (s.posts !== false) { peg(X0 + 128, q, 20); peg(X1 - 128, q, 20); } }
        else for (const d of [-1, 1]) spins.push({ x: MID + d * (s.at ?? 248), y: q, L, w: d * w * (j ? 1 : -1), a0: j + d * 0.5, n: s.bars ?? 2, h: 13, lit: -9 }); }
      sign(s.name ?? 'SPINNERS', y + 210 + (rows - 1) * gap / 2 + gap / 2); return 210 + (rows - 1) * gap + 230;
    },
    funnel(s, y) { // a funnel with a neck for one ball at a time: whoever comes first can still be stuck in the queue
      const neck = s.neck ?? 116, deep = s.depth ?? 300, l = MID - neck / 2, r = MID + neck / 2, q = y + 60 + deep;
      bar(X0, y + 60, l, q); bar(X1, y + 60, r, q); bar(l, q, l, q + 90); bar(r, q, r, q + 90); peg(MID, q + 250, 34, { post: true });
      sign(s.name ?? 'THE SQUEEZE', y - 10, { size: 120 }); return 60 + deep + 90 + 200;
    },
    seesaws(s, y) { // bars that rock up and down: one long one in the middle, two short ones at the sides in turn
      const rows = s.rows ?? 3, gap = s.gap ?? 270, A = (s.tilt ?? 18) * Math.PI / 180, w = TAU / (s.period ?? 2.7), o = { n: 1, h: 13, lit: -9, rock: A, w, col: pal.seesaw || '#4fd1e0' };
      for (let j = 0; j < rows; j++) { const q = y + 150 + j * gap; if (j % 2) for (const d of [-1, 1]) spins.push({ x: MID + d * 240, y: q, L: s.arm ?? 145, a0: d + j, ...o }); else spins.push({ x: MID, y: q, L: s.armMid ?? 300, a0: j * 1.3, ...o }); }
      sign(s.name ?? 'SEESAWS', y + 150 + (rows - 1) * gap / 2 + gap / 2); return 150 + (rows - 1) * gap + 190;
    },
    bumpers(s, y) { // big rubber pegs that throw every ball back with at least `kick`
      const rows = s.rows ?? 5, gap = s.gap ?? 165, r = s.size ?? 46, p = s.pitch ?? 230;
      for (let j = 0; j < rows; j++) for (const f of j % 2 ? [-1, 0, 1] : [-1.5, -0.5, 0.5, 1.5]) peg(MID + f * p, y + 150 + j * gap, r, { kick: s.kick ?? 520, two: (j + Math.round(f + 1.5)) & 1 });
      sign(s.name ?? 'BUMPERS', y + 150 + gap * 0.5); return 150 + (rows - 1) * gap + 190;
    },
    wicket(s, y) { // three stumps with two bails on top, across the neck of a funnel: the balls land on the bails, and with `need` of them on it the wicket falls
      const neck = s.neck ?? 350, deep = s.depth ?? 270, tall = s.stumps ?? 190, l = MID - neck / 2, r = MID + neck / 2, gy = y + 60 + deep + 90;
      bar(X0, y + 60, l, y + 60 + deep); bar(X1, y + 60, r, y + 60 + deep); bar(l, y + 60 + deep, l, gy + 26); bar(r, y + 60 + deep, r, gy + 26);
      gates.push({ y0: y + 60, y: gy, l, r, need: Math.min(N, s.need ?? 5), wait: s.maxWait ?? 6, o: 0, h: 13, open: null, got: 0, first: null, seen: new Set(), pop: -9, hit: -9, tall, out: s.out ?? 'BOWLED!' });
      sign(s.name ?? 'THE WICKET', y - 10, { size: 130 }); return 60 + deep + 90 + tall + 190;
    },
    bats(s, y) { // cricket bats that swing from the side walls, left and right in turn: a slow lift, then a quick stroke that sends a ball back up
      const n = s.n ?? 3, gap = s.gap ?? 330, L = s.length ?? 330;
      for (let j = 0; j < n; j++) { const left = (j + (s.from === 'right' ? 1 : 0)) % 2 === 0; spins.push({ bat: true, x: left ? X0 + 24 : X1 - 24, y: y + 190 + j * gap, L, n: 1, h: 20, lit: -9, side: left ? 1 : -1, period: s.period ?? 1.9, off: j * 0.37, lo: (s.low ?? 34) * Math.PI / 180, hi: -(s.high ?? 24) * Math.PI / 180 }); }
      sign(s.name ?? 'THE BATS', y + 190 + (n - 1) * gap / 2 + gap / 2); return 190 + (n - 1) * gap + 230;
    },
    drop(s, y) { if (s.name) sign(s.name, y + (s.height ?? 260) / 2); return s.height ?? 260; },
  };
  let end = 0;
  for (const s of P.course || [{ type: 'pegs' }, { type: 'ramps' }, { type: 'split' }, { type: 'gate' }, { type: 'spinners' }, { type: 'bumpers' }, { type: 'pegs', rows: 4 }]) { const h = BUILD[s.type](s, end); zones.push({ y0: end, y1: end + h, tint: hex(s.tint || pal.board || '#1d4a63') }); end += h; }
  const F = end + (P.runIn ?? 170), PEN = F + (P.pen ?? 300), HALF = F / 2; zones.push({ y0: end, y1: 1e9, tint: hex(pal.finish || pal.board || '#1d4a63') });
  // every ball only looks at the pieces in its own band of the course
  const BH = 160, BY = 700, bands = Array.from({ length: Math.ceil((PEN + BY) / BH) + 2 }, () => []), bandOf = (y) => clamp(Math.floor((y + BY) / BH), 0, bands.length - 1);
  const file = (o, a, b) => { for (let i = bandOf(a - R - 24); i <= bandOf(b + R + 24); i++) bands[i].push(o); };
  bars.forEach((s) => file(s, Math.min(s.y1, s.y2) - s.h, Math.max(s.y1, s.y2) + s.h)); pegs.forEach((s) => file(s, s.y - s.r, s.y + s.r));

  // a bat: 30% of its time goes into the stroke, then it holds and is lifted back; returns where it is (0 back, 1 through) and how fast it moves
  const stroke = (s) => { const p = (((T / s.period + s.off) % 1) + 1) % 1, q = p < 0.3 ? p / 0.3 : p < 0.42 ? 1 : 1 - (p - 0.42) / 0.58; return [q * q * (3 - 2 * q), (p < 0.3 ? 1 / 0.3 : p < 0.42 ? 0 : -1 / 0.58) * 6 * q * (1 - q) / s.period]; };
  const batAngle = (s) => { const a = lerp(s.lo, s.hi, stroke(s)[0]); return s.side > 0 ? a : Math.PI - a; };
  const angleOf = (s, k) => (s.bat ? batAngle(s) : s.rock ? s.rock * Math.sin(s.w * T + s.a0) : s.a0 + s.w * T + k * Math.PI / s.n), turnOf = (s) => (s.bat ? s.side * (s.hi - s.lo) * stroke(s)[1] : s.rock ? s.rock * s.w * Math.cos(s.w * T + s.a0) : s.w);

  // ---------- the balls ----------
  const order0 = codes.map((_, i) => i); for (let i = N - 1; i > 0; i--) { const j = rng.int(0, i);[order0[i], order0[j]] = [order0[j], order0[i]]; }
  const per = P.perRow ?? 8, sx = WIDE / per;
  const balls = order0.map((c, i) => { const row = Math.floor(i / per), n = Math.min(per, N - row * per); return { c, x: MID + (i % per - (n - 1) / 2) * sx, y: -R - 6 - row * (D + 16), vx: rng.range(-1, 1) * (P.startPush ?? 160), vy: 0, w: 0, place: 0, slot: i, ax: 0, ay: 0, at: 0, led: 0, top: 0 }; });
  let live = balls.slice(), order = balls.slice(), shown = balls.slice(), shownAt = -9, t = 0, T = 0, rate = 1, climax = null, winner = null, leader = null, halfRank = 0, halfAt = null, leadAt = -9;
  const placed = [], events = [], curves = { speed: [], cheer: [] }, leads = [], stuckAt = []; const pops = [], hum = rng.fork(13), wob = [0, 1, 2].map(() => ({ a: 0.8, b: 0.8, t0: 0, t1: 0 })); let roar = 0, lastPop = -9, nextClap = 0, shoves = 0, crowd = 0, alone = 0, early = 0; // how full the picture is: flags in view, seconds with one or two
  const cam0 = -ANCHOR + (P.startAt ?? 330), camEnd = F - (P.lineAt ?? 1210); let cam = cam0, camV = 0, vS = 0, lastTouch = -9, lastV = 0;
  const put = (type, o) => events.push({ t: +t.toFixed(4), type, ...o }), quiet = {};
  const inView = (y) => y > cam + TOP - 20 && y < cam + VH - 120;
  function heard(type, v, x, y, every = 0.03) { if (!inView(y) || t - (quiet[type] ?? -9) < every) return; quiet[type] = t; put(type, { v: Math.round(v), x: +(x / 1080).toFixed(3) }); }

  // a ball against a round point (px, py) with radius pr that moves with (vx, vy): push it out, bounce, rub. Returns how hard it hit.
  function touch(b, px, py, pr, e, mu, vx, vy) {
    let nx = b.x - px, ny = b.y - py; const lim = R + pr, d2 = nx * nx + ny * ny; if (d2 >= lim * lim) return -1;
    const d = Math.sqrt(d2); if (d < 1e-6) { nx = 0; ny = -1; } else { nx /= d; ny /= d; }
    b.x = px + nx * lim; b.y = py + ny * lim;
    const rx = b.vx - vx, ry = b.vy - vy, vn = rx * nx + ry * ny; if (b.vx * b.vx + b.vy * b.vy > 14400 && inView(b.y)) lastTouch = t; if (vn >= 0) return 0;
    const jn = -vn * (vn < -REST ? 1 + e : 1), slip = ry * nx - rx * ny - b.w * R, jt = clamp(-slip / 3.5, -mu * jn, mu * jn); // 3.5 = 1 + 1 / 0.4, a solid ball
    b.vx += jn * nx - jt * ny; b.vy += jn * ny + jt * nx; b.w -= jt / (0.4 * R); return -vn;
  }
  const loud = (v) => { if (v > lastV) lastV = v; };

  function slide(g, h) { // the doors of a gate
    if (g.open == null) {
      for (const b of live) if (b.y > (g.tall ? g.y - g.h - 2.9 * R : g.y0) && !g.seen.has(b)) { g.seen.add(b); g.got = g.seen.size; g.pop = t; if (g.first == null) g.first = T; if (g.got <= g.need) put('in', { n: g.got, x: +(b.x / 1080).toFixed(3) }); }
      if (g.first != null && (g.got >= g.need && T - g.first > 0.5 || T - g.first > g.wait)) { g.open = T; put(g.tall ? 'wicket' : 'gate', { n: g.got, x: 0.5 }); if (g.tall) { g.o = g.r - g.l; roar += 0.8; for (let i = 0; i < 7; i++) events.push({ t: +(t + 0.03 + i * 0.06).toFixed(4), type: 'clatter', v: +(1 - i * 0.1).toFixed(1), x: +(0.4 + 0.03 * i).toFixed(2) }); } }
    } else if (g.o < g.r - g.l) g.o = Math.min(g.r - g.l, g.o + h * (g.r - g.l) / 0.16);
  }
  function over(b) { // over the line
    b.place = placed.length + 1; b.done = T; b.doneT = t; placed.push(b); sortPack();
    if (b.place === 1) { climax = t; winner = b; b.p0 = [b.x, b.y - cam]; b.v0 = [b.vx * rate, b.vy * rate]; live = live.filter((o) => o !== b); put('climax', { who: names[b.c], x: +(b.x / 1080).toFixed(3) }); }
    else put('line', { n: b.place, x: +(b.x / 1080).toFixed(3) });
  }
  const key = (b) => (b.place ? 1e7 - b.place * 1e4 : b.y);
  function sortPack() { // who is in front: a ball has to be 22 px ahead before it takes a place, so the board doesn't flicker
    for (let i = 1; i < N; i++) for (let j = i; j > 0 && key(order[j]) > key(order[j - 1]) + (order[j].place ? 0 : 22); j--) [order[j], order[j - 1]] = [order[j - 1], order[j]];
  }

  function substep(h) {
    T += h; for (const g of gates) slide(g, h); if (T < tGo) return;
    const n = live.length, DD = D * D, V2 = VMAX * VMAX;
    for (let i = 0; i < n; i++) { const b = live[i]; b.vy += G * h; const s2 = b.vx * b.vx + b.vy * b.vy; if (s2 > V2) { const q = VMAX / Math.sqrt(s2); b.vx *= q; b.vy *= q; } b.x += b.vx * h; b.y += b.vy * h; }
    for (let i = 0; i < n; i++) { const a = live[i]; for (let j = i + 1; j < n; j++) { // ball against ball: equal weights
      const b = live[j], dy = b.y - a.y; if (dy > D || dy < -D) continue; const dx = b.x - a.x, d2 = dx * dx + dy * dy; if (d2 >= DD || d2 === 0) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, q = (D - d) / 2; a.x -= nx * q; a.y -= ny * q; b.x += nx * q; b.y += ny * q;
      const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny; if (vn <= 0) continue; const J = vn * (vn > REST ? 0.78 : 0.5); a.vx -= J * nx; a.vy -= J * ny; b.vx += J * nx; b.vy += J * ny;
      if (vn > 150) { heard('knock', vn, (a.x + b.x) / 2, a.y); if (inView(a.y)) { lastTouch = t; loud(vn * 0.7); } }
    } }
    for (let i = 0; i < n; i++) {
      const b = live[i];
      if (b.x < X0 + R) { const v = touch(b, X0 - 10, b.y, 10, 0.4, 0.1, 0, 0); if (v > 160) heard('peg', v * 0.6, b.x, b.y); } else if (b.x > X1 - R) { const v = touch(b, X1 + 10, b.y, 10, 0.4, 0.1, 0, 0); if (v > 160) heard('peg', v * 0.6, b.x, b.y); }
      for (const s of bands[bandOf(b.y)]) {
        if (s.r) { // a peg or a bumper
          const v = touch(b, s.x, s.y, s.r, s.e, s.mu, 0, 0); if (v < 0) continue;
          if (s.kick && v > 0) { const nx = (b.x - s.x) / (R + s.r), ny = (b.y - s.y) / (R + s.r), out = b.vx * nx + b.vy * ny; if (out < s.kick) { b.vx += (s.kick - out) * nx; b.vy += (s.kick - out) * ny; } s.lit = t; heard('bump', 900, b.x, b.y, 0.05); if (inView(b.y)) loud(900); }
          else if (v > 60) { s.lit = t; heard('peg', v, b.x, b.y); if (inView(b.y)) loud(v); }
        } else { let q = ((b.x - s.x1) * s.dx + (b.y - s.y1) * s.dy) * s.inv; q = q < 0 ? 0 : q > 1 ? 1 : q; const v = touch(b, s.x1 + s.dx * q, s.y1 + s.dy * q, s.h, s.e, s.mu, 0, 0); if (v > 130) { heard('land', v, b.x, b.y, 0.05); if (inView(b.y)) loud(v * 0.8); } }
      }
      for (const g of gates) { if (b.y < g.y - 90 || b.y > g.y + 90 || g.o >= g.r - g.l) continue; const half = g.o / 2;
        const q1 = clamp(b.x, g.l, MID - half), q2 = clamp(b.x, MID + half, g.r); const v = Math.max(touch(b, q1, g.y, g.h, 0.2, 0.3, 0, 0), touch(b, q2, g.y, g.h, 0.2, 0.3, 0, 0)); if (v > 130) { heard(g.tall ? 'stump' : 'land', v, b.x, b.y, 0.05); g.hit = t; loud(v * 0.8); } }
      for (const s of spins) { const rx = b.x - s.x, ry = b.y - s.y, far = s.L + s.h + R; if (rx * rx + ry * ry > far * far) continue;
        const w = turnOf(s); for (let k = 0; k < s.n; k++) { const a = angleOf(s, k), ux = Math.cos(a), uy = Math.sin(a), q = clamp(rx * ux + ry * uy, s.bat ? 0 : -s.L, s.L), v = touch(b, s.x + ux * q, s.y + uy * q, s.h, s.bat ? 0.12 : s.rock ? 0.25 : 0.45, s.rock || s.bat ? 0.3 : 0.2, -w * uy * q, w * ux * q); if (v > 130) { heard(s.bat ? 'bat' : s.rock ? 'land' : 'bar', v, b.x, b.y, 0.05); if (inView(b.y)) loud(v); }
          if (s.bat && b.vy < -(P.four ?? 470) && t - lastPop > 1.1 && inView(b.y - 60)) { const six = b.vy < -(P.six ?? 640); lastPop = t; pops.push({ t, x: MID + s.side * 210, y: s.y - 30, six }); put(six ? 'six' : 'four', { v: Math.round(-b.vy), x: +(b.x / 1080).toFixed(3) }); roar += six ? 0.6 : 0.35; } }
        if (!s.rock && !s.bat) touch(b, s.x, s.y, 26, 0.4, 0.1, 0, 0); }
      if (b.y > F && !b.place) { over(b); if (b.place === 1) return; }
      if (b.y > PEN - R) touch(b, b.x, PEN + 10, 10, 0.3, 0.3, 0, 0);
    }
  }

  // ---------- the tune: the next note is due in the tune's own rhythm and waits until something is hit ----------
  const lens = sequence(preset.audio && preset.audio.melody).map((q) => q.beats), bpm = P.bpm || [150, 190]; let beat = 0, due = 0.5, nk = 0, nBeat = 0;
  function music(h0) {
    if (climax != null || t < tGo) return; beat += h0 / 60 * lerp(bpm[0], bpm[1], clamp(order[0].y / F));
    while (beat >= nBeat) { put('beat', { n: nBeat, x: 0.5 }); nBeat++; }
    if (lens.length && beat >= due && t - lastTouch < 0.07) { put('note', { v: Math.round(clamp(lastV, 260, 900)), x: +clamp(order[0].x / 1080, 0.2, 0.8).toFixed(3) }); lastV = 0; const len = lens[nk++ % lens.length]; due = beat - due > 0.45 ? Math.ceil(beat * 2) / 2 + len - 0.5 : due + len; }
  }

  // ---------- drawing ----------
  const sprites = new Map(), Q = 120;
  function face(ctx, c, x, y, r) { // a flag, or a team's colours with its tag
    drawFlagBall(ctx, faces[c], x, y, r); if (!clubs) return; const tag = codes[c]; let s = r * 0.84; ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `400 ${s}px Lilita`; const w = ctx.measureText(tag).width; if (w > r * 1.56) { s *= r * 1.56 / w; ctx.font = `400 ${s}px Lilita`; }
    ctx.lineJoin = 'round'; ctx.lineWidth = s * 0.26; ctx.strokeStyle = 'rgba(8,12,24,0.95)'; ctx.strokeText(tag, x, y + s * 0.05); ctx.fillStyle = '#ffffff'; ctx.fillText(tag, x, y + s * 0.05); ctx.restore();
  }
  const sprite = (c) => { let s = sprites.get(c); if (!s) { s = canvas(Q * 2 + 16, Q * 2 + 16); face(s.getContext('2d'), c, Q + 8, Q + 8, Q); sprites.set(c, s); } return s; };
  const ball = (ctx, c, x, y, r) => { const s = sprite(c), q = r / Q * (s.width / 2); ctx.drawImage(s, x - q, y - q, q * 2, q * 2); };
  const tintAt = (y) => { let i = zones.findIndex((z) => y < z.y1); if (i < 0) i = zones.length - 1; const z = zones[i], q = zones[i + 1], w = 220; return q && y > z.y1 - w ? mix(z.tint, q.tint, 0.5 * (y - z.y1 + w) / w) : i && y < z.y0 + w ? mix(zones[i - 1].tint, z.tint, 0.5 + 0.5 * (y - z.y0) / w) : z.tint; };
  let holes = null; // the board behind the course: a pegboard, so you can see how fast it goes by
  const grassTile = () => { const s = 420, k = canvas(1080, s), x = k.getContext('2d'); x.fillStyle = 'rgba(255,255,255,0.055)'; x.fillRect(0, 0, 1080, s / 2); x.fillStyle = 'rgba(0,0,0,0.075)'; x.fillRect(0, s / 2, 1080, s / 2); for (let i = 0; i < 420; i++) { const a = (i * 0.61803399) % 1, b = (i * 0.75487767) % 1; x.fillStyle = i % 2 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)'; x.fillRect(a * 1080, b * s, 3, 13); } return k; }; // a mown field
  const holeTile = () => { const s = 92, k = canvas(1080, s), x = k.getContext('2d'); for (let q = 34; q < 1080; q += 92) { x.fillStyle = 'rgba(0,0,0,0.2)'; x.beginPath(); x.arc(q, s / 2, 8, 0, TAU); x.fill(); x.strokeStyle = 'rgba(255,255,255,0.07)'; x.lineWidth = 2; x.beginPath(); x.arc(q, s / 2 + 1, 8.5, 0.3, Math.PI - 0.3); x.stroke(); } return k; };
  const line = (ctx, x1, y1, x2, y2, w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
  function plank(ctx, x1, y1, x2, y2, h, col) { ctx.lineCap = 'round'; line(ctx, x1, y1, x2, y2, h * 2, rgba(shade(col, -0.42))); line(ctx, x1, y1 - 2, x2, y2 - 2, h * 2 - 5, rgba(col)); line(ctx, x1, y1 - h * 0.45, x2, y2 - h * 0.45, 3, 'rgba(255,255,255,0.4)'); }
  function knob(ctx, x, y, r, col, lit = 0) {
    const c = lit > 0 ? mix(col, '#ffffff', 0.55 * lit) : hex(col); if (lit > 0) { ctx.fillStyle = rgba(col, 0.35 * lit); ctx.beginPath(); ctx.arc(x, y, r * (1.35 + 0.35 * lit), 0, TAU); ctx.fill(); }
    ctx.fillStyle = rgba(shade(c, -0.4)); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.fillStyle = rgba(c); ctx.beginPath(); ctx.arc(x, y - r * 0.07, r * 0.86, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.38, r * 0.22, 0, TAU); ctx.fill();
  }
  function batArt(ctx, s, shadow) { // a plain bat: grip, willow blade, one stripe
    const L = s.L, hl = L * 0.3, h = s.h + 3; ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(batAngle(s)); if (s.side < 0) ctx.scale(1, -1); const box = (x, y, w, q, r, col) => { ctx.fillStyle = col; roundRect(ctx, x, y, w, q, r); ctx.fill(); };
    if (shadow) { box(-14, -13, hl + 20, 26, 12, shadow); box(hl, -h, L - hl + s.h, 2 * h, 16, shadow); ctx.restore(); return; }
    box(-16, -13, hl + 24, 26, 12, rgba(shade(pal.grip || '#2b3a67', -0.35))); box(-14, -12, hl + 20, 20, 10, rgba(pal.grip || '#2b3a67')); for (let x = -4; x < hl - 4; x += 15) line(ctx, x, -11, x + 6, 7, 3, 'rgba(255,255,255,0.28)');
    const wood = pal.willow || '#eac58c'; box(hl, -h, L - hl + s.h, 2 * h, 15, rgba(shade(wood, -0.42))); box(hl + 2, -h + 2, L - hl + s.h - 4, 2 * h - 9, 13, rgba(wood)); box(L - 46, -h + 2, 20, 2 * h - 9, 2, rgba(pal.stripe || '#e2463f')); line(ctx, hl + 14, 0, L - 54, 0, 3, 'rgba(120,80,30,0.35)'); line(ctx, hl + 12, -h + 7, L, -h + 7, 3, 'rgba(255,255,255,0.55)'); ctx.restore();
  }
  function wicketArt(ctx, q, now) { // the stumps stand on the crease, the bails are the floor the balls land on; when it falls everything flies
    const a = q.open == null ? -1 : T - q.open, lit = a >= 0 ? clamp(1 - a / 0.9) : clamp(1 - (now - q.hit) / 0.28), wood = hex(pal.stump || '#f4d690'), glow = pal.led || '#ff3b30', half = (q.r - q.l) / 2, foot = q.y + 12 + q.tall, al = a < 0 ? 1 : clamp((1.5 - a) / 0.5);
    line(ctx, q.l - 150, foot + 4, q.r + 150, foot + 4, 8, 'rgba(255,255,255,0.7)');
    const piece = (x, y, w, h, rot, col) => { ctx.save(); ctx.globalAlpha = al; ctx.translate(x, y); ctx.rotate(rot); ctx.fillStyle = 'rgba(0,0,0,0.25)'; roundRect(ctx, -w / 2 + 7, -h / 2 + 10, w, h, 12); ctx.fill(); ctx.fillStyle = rgba(shade(col, -0.4)); roundRect(ctx, -w / 2, -h / 2, w, h, 12); ctx.fill(); ctx.fillStyle = rgba(col); roundRect(ctx, -w / 2 + 2, -h / 2 + 2, w - 7, h - 6, 10); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.5)'; if (h > w) ctx.fillRect(-w / 2 + 7, -h / 2 + 12, 4, h - 26); else ctx.fillRect(-w / 2 + 12, -h / 2 + 6, w - 26, 4); ctx.restore(); };
    if (al > 0) {
      if (lit > 0) { ctx.save(); ctx.globalAlpha = al; const g = ctx.createRadialGradient(MID, q.y, 20, MID, q.y, half * 1.5); g.addColorStop(0, rgba(glow, 0.5 * lit)); g.addColorStop(1, rgba(glow, 0)); ctx.fillStyle = g; ctx.fillRect(MID - half * 1.5, q.y - half * 1.5, half * 3, half * 3); ctx.restore(); }
      for (const i of [-1, 0, 1]) { const k = i || 0.45; piece(MID + i * half * 0.76 + (a < 0 ? 0 : k * 420 * a), q.y + 12 + q.tall / 2 + (a < 0 ? 0 : -430 * a + 900 * a * a), 30, q.tall, a < 0 ? 0 : k * 5.4 * a, wood); }
      for (const i of [-1, 1]) piece(MID + i * (half / 2 - 3) + (a < 0 ? 0 : i * 330 * a), q.y + (a < 0 ? 0 : -760 * a + 900 * a * a), half - 12, 26, a < 0 ? 0 : i * 9 * a, mix(pal.bail || '#fff4d6', glow, 0.75 * lit));
    }
    const pop = 1 + 0.25 * Math.exp(-(now - q.pop) * 9), down = a >= 0; ctx.save(); ctx.translate(MID, foot + 72); ctx.scale(pop, pop); ctx.font = '400 96px Lilita'; ctx.fillStyle = rgba(down ? accent : '#ffffff', 0.97); ctx.fillText(down ? q.out : `${Math.min(q.got, q.need)}/${q.need}`, 0, 0); ctx.restore(); if (!down) { ctx.font = '400 36px Lilita'; ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillText(`FALLS WHEN ${q.need} ARE ON IT`, MID, foot + 138); }
  }
  function fans(ctx, y0, now, won) { // the stand behind the rope: a fan's shirt is one of the teams' colours, the winner's fans jump the highest
    const skin = ['#8d5a3b', '#a8714a', '#c48c62', '#6f4530'], cols = clubs ? clubs.map((c) => c.colors[0]) : ['#ffd23f', '#ff5a6e', '#5fe08a', '#58b7ff', '#ffffff', '#ff9d3d'];
    for (let r = 0; r < 7; r++) for (let i = 0; i <= 13; i++) { const q = (i * 7 + r * 11 + (i * r) % 5) % cols.length, mine = won && winner && clubs && q === winner.c, x = 20 + i * 80 + (r % 2) * 40, j = won ? Math.abs(Math.sin(now * (mine ? 8.5 : 6) + i * 1.7 + r)) * (mine ? 30 : 9) : 0, y = y0 + 74 + r * 78 - j;
      if (mine) { line(ctx, x - 20, y + 26, x - 32, y - 26, 9, skin[(i + r) % 4]); line(ctx, x + 20, y + 26, x + 32, y - 26, 9, skin[(i + r) % 4]); } ctx.fillStyle = rgba(shade(cols[q], -0.12)); roundRect(ctx, x - 29, y + 16, 58, 92, 24); ctx.fill(); ctx.fillStyle = skin[(i + r) % 4]; ctx.beginPath(); ctx.arc(x, y, 19, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(20,14,10,0.92)'; ctx.beginPath(); ctx.arc(x, y - 4, 19.5, Math.PI * 1.02, Math.PI * 1.98); ctx.fill(); }
  }
  const glowOf = (o, now, s) => clamp(1 - (now - o.lit) / s);
  const conf = Array.from({ length: 120 }, () => ({ a: fx() * TAU, v: fx.range(250, 1200), s: fx.range(9, 18), w: fx.range(-9, 9), c: fx.int(0, 5), d: fx.range(0, 0.25) }));
  const confCols = (pal.confetti || ['#ffd23f', '#ff5a6e', '#5fe08a', '#58b7ff', '#ffffff', '#ff9d3d']).map(hex), accent = pal.accent || '#ffd23f';
  const herm = (p0, v0, p1, u, q) => { const u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * v0 * q + (-2 * u3 + 3 * u2) * p1; };
  function crown(ctx, rr) {
    ctx.save(); ctx.translate(0, -rr * 0.9); const w = rr * 0.62, h = rr * 0.52; ctx.lineJoin = 'round'; ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#7a4a00'; ctx.lineWidth = Math.max(3, rr * 0.045);
    ctx.beginPath(); ctx.moveTo(-w, 0); ctx.lineTo(-w * 1.12, -h); ctx.lineTo(-w * 0.45, -h * 0.45); ctx.lineTo(0, -h * 1.22); ctx.lineTo(w * 0.45, -h * 0.45); ctx.lineTo(w * 1.12, -h); ctx.lineTo(w, 0); ctx.closePath(); ctx.stroke(); ctx.fill();
    for (const [x, y] of [[-w * 1.12, -h], [0, -h * 1.22], [w * 1.12, -h]]) { ctx.beginPath(); ctx.arc(x, y, rr * 0.075, 0, TAU); ctx.stroke(); ctx.fill(); } ctx.restore();
  }
  // the first five, under the hook
  const SH = P.board ?? 5, sw = 190, by = P.boardY ?? 424, cellX = (i) => MID + (i - (SH - 1) / 2) * sw;
  function board(ctx, now) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    for (let i = 0; i < SH; i++) { roundRect(ctx, cellX(i) - 88, by - 40, 176, 102, 20); ctx.fillStyle = i ? 'rgba(255,255,255,0.075)' : rgba(accent, 0.2); ctx.fill(); if (!i) { ctx.strokeStyle = rgba(accent, 0.9); ctx.lineWidth = 3; ctx.stroke(); } ctx.font = '400 30px Lilita'; ctx.fillStyle = i ? 'rgba(255,255,255,0.62)' : rgba(accent); ctx.fillText(String(i + 1), cellX(i) - 64, by - 6); }
    for (const b of shown.slice().reverse()) {
      if (b.slot > SH - 0.35) continue; const x = cellX(b.slot), a = clamp((SH - 0.35 - b.slot) / 0.35), hop = Math.abs(b.slot - Math.round(b.slot)); ctx.globalAlpha = a; ball(ctx, b.c, x, by - 6 - hop * 14, 29 + (b.slot < 0.5 ? 3 : 0));
      let s = 25; ctx.font = `400 ${s}px Lilita`; const w = ctx.measureText(names[b.c]).width; if (w > 164) { s *= 164 / w; ctx.font = `400 ${s}px Lilita`; } ctx.fillStyle = b.slot < 0.5 ? rgba(accent) : '#ffffff'; if (hop < 0.3) { ctx.globalAlpha = a * (1 - hop / 0.3); ctx.fillText(names[b.c], x, by + 51); } ctx.globalAlpha = 1;
    }
  }

  const self = {
    get t() { return t; }, get count() { return placed.length; }, get countAt() { return placed.length ? placed[placed.length - 1].doneT : -9; }, get climax() { return climax; },
    get winner() { return winner ? full[winner.c] : ''; }, get note() { return halfRank ? `${nth(halfRank)} AT HALFWAY` : 'FIRST OVER THE LINE'; },
    events, curves,
    // the numbers of a run, for tuning a course: when the front passes each section, how long the gate was shut, pushes
    stats() { return { F, tops: zones.map((z) => z.y0), zones: zones.map((z) => z.pass ?? null), gates: gates.map((g) => (g.open != null ? +(g.open - g.first).toFixed(2) : null)), shoves, stuckAt, leads: leads.length, halfRank, placed: placed.map((b) => [codes[b.c], +b.done.toFixed(2)]) }; },
    // how good a story the run is (`scan` sorts by it): a length that fits, lead changes (late ones count double), a winner
    // from the back, somebody who led for long and still lost, and a close finish
    info() {
      if (climax == null) return { score: -99, line: `nobody finished, the first is at ${(100 * order[0].y / F).toFixed(0)}%` };
      const at = climax, lastLead = leads[leads.length - 1].t, near = order.filter((b) => !b.place && b.y > F - 700).length, changes = leads.length - 1, late = leads.filter((l) => l.t > at - 8).length - (leads[leads.length - 1].t > at - 8 && leads.length === 1 ? 1 : 0), wait = Math.max(0, ...gates.map((g) => (g.open != null ? g.open - g.first : 0)));
      const best = balls.filter((b) => b !== winner).sort((a, b) => b.led - a.led)[0], rank = order.indexOf(best) + 1, fell = leads.filter((l) => l.t > at - 11 && l.t < at - 2 && codes[l.c] !== codes[winner.c]).map((l) => [codes[l.c], order.findIndex((b) => b.c === l.c) + 1]).sort((a, b) => b[1] - a[1])[0], few = gates.some((g) => g.got < g.need); let k = 0; while (placed.length < 3 && k++ < fps * 6) self.step();
      const gap = placed[1] ? placed[1].done - placed[0].done : 9, gap3 = placed[2] ? placed[2].done - placed[0].done : 9, inside = (v, lo, hi, s) => (v < lo ? -(lo - v) / s : v > hi ? -(v - hi) / s : 0), avoid = P.avoidLast || [], two = placed.slice(0, 2).map((b) => codes[b.c]);
      const score = 10 + inside(at, P.want?.[0] ?? 29, P.want?.[1] ?? 36, 1.2) + 0.25 * Math.min(12, changes) + 0.7 * Math.min(4, late) + (halfRank > N * 2 / 3 ? 3 : halfRank > N / 2 ? 1.5 : 0) + (gap <= 0.5 ? 4 - 4 * gap : -2 * (gap - 0.5)) + (gap3 <= 0.8 ? 1 : 0) + (best.led > 4 && rank > 3 ? 1.5 : 0) + (at - lastLead < 2 ? 1.5 : 0) + (fell && fell[1] > 4 ? 1 : 0) - (few ? 3 : 0) + 0.2 * Math.min(6, near) + 0.6 * (crowd / (at - 1) - 6) - 1.2 * alone - 2 * early + inside(wait, 0, P.waitMax ?? 4.2, 0.7) - (two.some((c) => avoid.includes(c)) ? 9 : 0);
      return { score: +score.toFixed(2), winner: codes[winner.c], line: `${two[0]} beats ${two[1]} by ${gap.toFixed(2)} s (3rd ${placed[2] ? codes[placed[2].c] : '-'} +${gap3.toFixed(2)}) | ${changes} lead changes, ${late} in the last 8 s | ${two[0]} was ${nth(halfRank)} at halfway | ${codes[best.c]} led for ${best.led.toFixed(1)} s and was ${nth(rank)} at the end |${fell && fell[1] > 3 ? ` ${fell[0]} led late and was ${nth(fell[1])} |` : ''} last lead change ${(at - lastLead).toFixed(1)} s before the line | gate shut ${wait.toFixed(1)} s | pushes ${shoves} | ${(crowd / (at - 1)).toFixed(1)} flags in view, under 3 for ${alone.toFixed(1)} s` };
    },
    step() {
      const h0 = 1 / fps, gone = F - order[0].y; // slow motion over the last stretch, so you can see who gets there first
      const want = climax == null ? (gone < (P.slowFrom ?? 330) ? P.slow ?? 0.45 : 1) : t - climax < 0.7 ? P.slow ?? 0.45 : 1; rate += (want - rate) * Math.min(1, h0 * 9);
      for (let i = 0; i < SUB; i++) { t += h0 / SUB; substep(h0 * rate / SUB); }
      sortPack(); const lead = order[0];
      if (lead !== leader && T > tGo + 0.2) { leader = lead; leads.push({ t, c: lead.c }); if (t - leadAt > 0.5) { put('lead', { who: names[lead.c], x: +(lead.x / 1080).toFixed(3) }); roar += 0.22; } leadAt = t; }
      if (climax == null) { lead.led += h0; for (const z of zones) if (z.pass == null && lead.y > z.y0) z.pass = +t.toFixed(2); }
      if (halfAt == null && lead.y > HALF) { halfAt = t; for (let i = 0; i < N; i++) order[i].half = i + 1; put('half', { x: 0.5 }); }
      if (climax != null && !halfRank) halfRank = winner.half || 0;
      for (const b of live) { // nobody gets stuck for good
        const shut = gates.some((g) => g.o < 40 && b.y > g.y0 && b.y < g.y), dx = b.x - b.ax, dy = b.y - b.ay;
        if (shut || b.place || dx * dx + dy * dy > 900 || T < tGo) { b.ax = b.x; b.ay = b.y; b.at = T; } else if (T - b.at > (P.stuckAfter ?? 1.8)) { b.vx += shove.range(-1, 1) * 420; b.vy -= shove.range(180, 420); b.at = T; shoves++; stuckAt.push([Math.round(b.x), Math.round(b.y), +t.toFixed(1)]); }
      }
      if (t - shownAt > (P.boardEvery ?? 0.3) || (climax != null && placed.some((b, i) => shown[i] !== b))) { shown = order.slice(); shownAt = t; }
      shown.forEach((b, i) => { b.slot += (i - b.slot) * Math.min(1, h0 * 16); if (Math.abs(i - b.slot) < 0.01) b.slot = i; });
      music(h0);
      // the camera frames the front group: a tight pack sits in the middle, a leader on his own runs near the bottom, so the
      // ones behind him stay in the picture; never back above the start or past the line
      vS += (Math.max(0, lead.vy) * rate - vS) * h0 * 5; const group = clamp(lead.y - order[Math.min(N - 1, P.group ?? 5)].y, 0, 900), low = lerp(Math.min(P.leaderLow ?? 1430, ANCHOR - 90 + group / 2), F - camEnd, clamp(1 - (F - lead.y) / 900)), aim = clamp((climax != null ? F + 400 : lead.y - low + vS * 0.2), cam0, camEnd), q = 6;
      camV += (q * q * (aim - cam) - 2 * q * camV) * h0; cam += camV * h0; if (climax == null && lead.y - cam > 1450) cam += (lead.y - cam - 1450) * 0.3; if (cam > camEnd) { cam = camEnd; camV = 0; }
      if (climax == null && t > 1) { let see = 0; for (const b of balls) if (b.y > cam + TOP - 10 && b.y < cam + 1560) see++; crowd += see * h0; if (see < 3) { alone += h0; if (t < 12) early += h0; } }
      curves.speed.push(climax == null ? +Math.min(1, Math.hypot(lead.vx, lead.vy) / 900).toFixed(3) : 0); curves.cheer.push(climax == null ? 0 : +(clamp((t - climax) / 0.25) * Math.exp(-Math.max(0, t - climax - 0.8) / 1.5)).toFixed(3));
      if (P.crowd) { // the crowd: a murmur that swells at a new leader, a wicket, a six and over the last stretch, and roars at the end. Three voices, each with its own wobble (curves crowd1 to crowd3)
        roar = Math.min(0.9, roar) * Math.exp(-h0 / 0.8); const lvl = Math.min(1.4, roar + (climax == null ? 0.34 + 0.62 * clamp(1 - (F - lead.y) / 1500) : 0.32 + 1.05 * clamp((t - climax) / 0.2) * Math.exp(-Math.max(0, t - climax - 1.2) / 1.3)));
        wob.forEach((w, i) => { if (t >= w.t1) { w.a = w.b; w.b = hum.range(0.5, 1.15); w.t0 = t; w.t1 = t + hum.range(0.07, 0.22); } (curves['crowd' + (i + 1)] ||= []).push(+(lvl * lerp(w.a, w.b, clamp((t - w.t0) / (w.t1 - w.t0)))).toFixed(3)); });
        const clap = climax != null ? 38 * Math.exp(-Math.max(0, t - climax - 1.6) / 0.9) : roar > 0.42 ? 16 : 0; if (clap > 2) for (nextClap = Math.max(nextClap, t - h0); nextClap < t; nextClap += hum.range(0.3, 1.7) / clap) put('clap', { v: +hum.range(0.35, 1).toFixed(2), x: +hum.range(0.08, 0.92).toFixed(2) });
      }
    },
    checksum() { return balls.map((b) => `${b.x.toFixed(4)},${b.y.toFixed(4)}`).join(';') + `|${order.map((b) => b.c).join(',')}|${t.toFixed(5)}|${cam.toFixed(3)}`; },
    boxes() { return [{ kind: 'board', text: 'first five', x: (cellX(0) - 88) * K, y: (by - 40) * K, w: ((SH - 1) * sw + 176) * K, h: 102 * K }]; },
    draw(ctx, { t: now }) {
      const age = climax == null ? -1 : now - climax, won = age >= 0, bcol = pal.bar || '#f0c48c', pcol = pal.peg || '#ffe6bd'; ctx.save(); ctx.scale(K, K);
      ctx.save(); ctx.beginPath(); ctx.rect(0, TOP, 1080, VH - TOP); ctx.clip();
      const g = ctx.createLinearGradient(0, TOP, 0, VH); for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, rgba(tintAt(cam + lerp(TOP, VH, i / 8)))); ctx.fillStyle = g; ctx.fillRect(0, TOP, 1080, VH - TOP);
      holes = holes || (P.ground === 'grass' ? grassTile() : holeTile()); const hs = holes.height; for (let y = -(((cam % hs) + hs) % hs); y < VH; y += hs) if (y > TOP - hs) ctx.drawImage(holes, 0, y);
      ctx.translate(0, -cam); const v0 = cam + TOP - 70, v1 = cam + VH + 70, seen = (a, b) => b > v0 && a < v1;
      // words on the board, the halfway line, the finish
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const s of signs) if (seen(s.y - s.size, s.y + s.size)) { ctx.font = `400 ${s.size}px Lilita`; ctx.fillStyle = `rgba(255,255,255,${s.a})`; ctx.fillText(s.text, s.x, s.y); }
      if (seen(HALF - 60, HALF + 60)) { ctx.setLineDash([26, 20]); line(ctx, X0, HALF, X1, HALF, 5, rgba(accent, 0.55)); ctx.setLineDash([]); ctx.font = '400 40px Lilita'; ctx.fillStyle = rgba(accent, 0.8); const hr = P.halfwaySide === 'right'; ctx.textAlign = hr ? 'right' : 'left'; ctx.fillText('HALFWAY', hr ? X1 - 22 : X0 + 22, HALF - 30); ctx.textAlign = 'center'; }
      if (P.finish === 'rope' && seen(F - 200, F + 120)) { // a boundary rope
        line(ctx, X0, F + 20, X1, F + 20, 40, 'rgba(0,0,0,0.28)'); line(ctx, X0, F + 12, X1, F + 12, 36, '#b9b19c'); line(ctx, X0, F + 9, X1, F + 9, 28, '#fbf8ef'); for (let x = X0 - 10; x < X1; x += 27) line(ctx, x, F + 25, x + 20, F - 6, 5, 'rgba(126,114,88,0.6)');
        extruded(ctx, P.finishName || 'BOUNDARY', MID, F - 40, { size: 120, color: '#ffffff', depth: 0.06, depthColor: 'rgba(0,0,0,0.5)', spacing: 0.05 });
      } else if (seen(F - 200, F + 120)) { const c = 31, m = WIDE / 32; for (let r = 0; r < 3; r++) for (let i = 0; i < 32; i++) { ctx.fillStyle = (r + i) % 2 ? '#10131a' : '#ffffff'; ctx.fillRect(X0 + i * m, F + r * c, m + 0.5, c + 0.5); } extruded(ctx, 'FINISH', MID, F - 34, { size: 120, color: '#ffffff', depth: 0.06, depthColor: 'rgba(0,0,0,0.5)', spacing: 0.06 }); }
      if (seen(-420, 40)) extruded(ctx, 'START', MID, -232, { size: 110, color: '#ffffff', depth: 0.06, depthColor: 'rgba(0,0,0,0.45)', spacing: 0.06 });
      // shadows first, then the pieces
      ctx.lineCap = 'round'; ctx.save(); ctx.translate(8, 14); const sh = 'rgba(0,0,0,0.26)'; ctx.fillStyle = sh;
      for (const s of bars) if (seen(Math.min(s.y1, s.y2), Math.max(s.y1, s.y2))) line(ctx, s.x1, s.y1, s.x2, s.y2, s.h * 2, sh);
      for (const s of pegs) if (seen(s.y - s.r, s.y + s.r)) { ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill(); }
      for (const s of spins) if (seen(s.y - s.L, s.y + s.L)) for (let k = 0; k < s.n; k++) { if (s.bat) { batArt(ctx, s, sh); continue; } const a = angleOf(s, k); line(ctx, s.x - Math.cos(a) * s.L, s.y - Math.sin(a) * s.L, s.x + Math.cos(a) * s.L, s.y + Math.sin(a) * s.L, s.h * 2, sh); }
      for (const b of live) if (seen(b.y - R, b.y + R)) { ctx.beginPath(); ctx.arc(b.x, b.y, R, 0, TAU); ctx.fill(); }
      ctx.restore();
      for (const s of pegs) if (seen(s.y - s.r, s.y + s.r)) { const lit = glowOf(s, now, s.kick ? 0.35 : 0.3); if (s.kick) { const r = s.r * (1 + 0.1 * lit), col = s.two ? pal.bumper2 || '#ff6fa8' : pal.bumper || '#ffb52e'; knob(ctx, s.x, s.y, r, col, lit); ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(s.x, s.y, r * 0.55, 0, TAU); ctx.stroke(); } else knob(ctx, s.x, s.y, s.r, s.post ? bcol : pcol, lit); }
      for (const s of bars) if (seen(Math.min(s.y1, s.y2), Math.max(s.y1, s.y2))) plank(ctx, s.x1, s.y1, s.x2, s.y2, s.h, bcol);
      for (const s of spins) if (seen(s.y - s.L, s.y + s.L)) { if (s.bat) { batArt(ctx, s); continue; } if (s.rock) { ctx.fillStyle = rgba(shade(s.col, -0.55)); ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - 30, s.y + 62); ctx.lineTo(s.x + 30, s.y + 62); ctx.closePath(); ctx.fill(); }
        for (let k = 0; k < s.n; k++) { const a = angleOf(s, k), ux = Math.cos(a) * s.L, uy = Math.sin(a) * s.L; plank(ctx, s.x - ux, s.y - uy, s.x + ux, s.y + uy, s.h, s.col || pal.spinner || '#ff5d5d'); } knob(ctx, s.x, s.y, s.rock ? 11 : 26, pcol); }
      for (const q of gates) if (seen(q.y - 100, q.y + 260 + (q.tall || 0))) { if (q.tall) { wicketArt(ctx, q, now); continue; } const open = q.open != null, col = open ? pal.open || '#3ddc84' : pal.shut || '#ff4d5e', half = q.o / 2;
        if (q.l < MID - half - 1) { ctx.save(); ctx.beginPath(); ctx.rect(q.l, q.y - 40, q.r - q.l, 80); ctx.clip(); plank(ctx, q.l - 30, q.y, MID - half - q.h, q.y, q.h, col); plank(ctx, MID + half + q.h, q.y, q.r + 30, q.y, q.h, col); ctx.restore(); }
        for (const x of [q.l, q.r]) knob(ctx, x, q.y + 26, 19, col, open ? glowOf({ lit: q.open }, T, 0.6) : 0);
        const pop = 1 + 0.25 * Math.exp(-(now - q.pop) * 9); ctx.save(); ctx.translate(MID, q.y + 108); ctx.scale(pop, pop); ctx.font = '400 92px Lilita'; ctx.fillStyle = rgba(col, 0.95); ctx.fillText(open ? 'GO!' : `${Math.min(q.got, q.need)}/${q.need}`, 0, 0); ctx.restore(); if (!open) { ctx.font = '400 34px Lilita'; ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillText(`OPENS WHEN ${q.need} ARE IN`, MID, q.y + 172); } }
      // the start bar slides away, the side walls run all the way down
      if (seen(-20, 60)) { const o = clamp((T - tGo + 0.1) / 0.18) * WIDE / 2; if (o < WIDE / 2) { ctx.lineCap = 'round'; plank(ctx, X0, 8, MID - o - 8, 8, 12, pal.shut || '#ff4d5e'); plank(ctx, MID + o + 8, 8, X1, 8, 12, pal.shut || '#ff4d5e'); } }
      if (seen(PEN - 10, PEN + 400)) { ctx.fillStyle = rgba(pal.frame || '#6b4226'); ctx.fillRect(0, PEN, 1080, 900); if (P.stands) fans(ctx, PEN, now, won); ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(0, PEN, 1080, 5); }
      for (const [x, w, e] of [[0, X0, X0 - 5], [X1, 1080 - X1, X1]]) { ctx.fillStyle = rgba(pal.frame || '#6b4226'); ctx.fillRect(x, v0, w, v1 - v0); ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(e, v0, 5, v1 - v0); }
      // the balls, the leader last with a gold ring
      for (let i = N - 1; i >= 0; i--) { const b = order[i]; if (b === winner || !seen(b.y - R, b.y + R)) continue; ball(ctx, b.c, b.x, b.y, R); if (i === 0 && !won && T > tGo + 0.2) { ctx.strokeStyle = rgba(accent, clamp((now - leadAt) / 0.15)); ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(b.x, b.y, R + 5, 0, TAU); ctx.stroke(); } }
      for (const o of pops) { const a = now - o.t; if (a < 0 || a > 0.95) continue; const k = clamp(ease.back(a / 0.22), 0, 1.25); ctx.save(); ctx.globalAlpha = clamp((0.95 - a) / 0.25); ctx.translate(o.x, o.y - 70 * a); ctx.rotate(-0.07); extruded(ctx, o.six ? 'SIX!' : 'FOUR!', 0, 0, { size: Math.max(8, (o.six ? 150 : 118) * k), color: o.six ? accent : '#ffffff', depth: 0.07, depthColor: 'rgba(0,0,0,0.6)', outline: 0.1, outlineColor: '#10131a', spacing: 0.02 }); ctx.restore(); }
      ctx.restore();
      // the header: a panel over the course with the first five
      ctx.fillStyle = rgba(pal.header || '#0b1626'); ctx.fillRect(0, 0, 1080, TOP); const s = ctx.createLinearGradient(0, TOP, 0, TOP + 34); s.addColorStop(0, 'rgba(0,0,0,0.5)'); s.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = s; ctx.fillRect(0, TOP, 1080, 34);
      board(ctx, now);
      if (won) { // the winner flies to the middle and gets the crown
        const dim = clamp(age / 0.5) * 0.42, u = clamp(age / 0.65), big = lerp(R, P.winnerBall ?? 190, clamp(ease.back((age - 0.15) / 0.55), 0, 1.2)), x = herm(winner.p0[0], winner.v0[0], MID, u, 0.65), y = herm(winner.p0[1], winner.v0[1], P.winnerAt ?? 960, u, 0.65);
        ctx.fillStyle = `rgba(4,8,18,${dim.toFixed(3)})`; ctx.fillRect(0, TOP, 1080, VH - TOP); const gl = ctx.createRadialGradient(x, y, big * 0.6, x, y, big * 2.1); gl.addColorStop(0, rgba(accent, 0.55 * u)); gl.addColorStop(1, rgba(accent, 0)); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, big * 2.1, 0, TAU); ctx.fill();
        for (const f of conf) { const a = age - 0.3 - f.d; if (a < 0 || a > 3) continue; const px = MID + Math.cos(f.a) * f.v * 0.62 * (1 - Math.exp(-1.7 * a)), py = (P.winnerAt ?? 960) + Math.sin(f.a) * f.v * 0.62 * (1 - Math.exp(-1.7 * a)) + 210 * a * a; if (py < TOP + 10) continue; ctx.save(); ctx.globalAlpha = clamp((3 - a) / 0.6); ctx.translate(px, py); ctx.rotate(f.w * a); ctx.fillStyle = rgba(confCols[f.c]); ctx.fillRect(-f.s / 2, -f.s * 0.3, f.s, f.s * 0.6 * (0.4 + 0.6 * Math.abs(Math.cos(f.w * a * 1.3)))); ctx.restore(); }
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(age * 4.6) * 0.05 * u); face(ctx, winner.c, 0, 0, big); if (age > 0.45) { const ck = ease.back((age - 0.45) / 0.35); ctx.translate(0, -(1 - clamp(ck)) * 120); ctx.globalAlpha = clamp((age - 0.45) / 0.12); crown(ctx, big); } ctx.restore();
      }
      ctx.restore();
    },
  };
  return self;
}
