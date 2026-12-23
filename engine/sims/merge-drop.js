// merge-drop: balls with drawn faces drop down a neck into a round flask. Two of the same size that touch merge into
// the next, bigger character. Climax: the final form. Verlet circles of different sizes (mass by area), gravity,
// a round flask with a neck, fixed substeps, seeded drops. Every face is drawn in code.
// With `sim.flags` (a country code per level, see core/flags.js) the balls are flag balls instead of faces: the
// levels become a ranking (lowest first), `sim.values` puts a number under each flag in a ladder below the flask
// (unreached levels show '?'), `sim.names` (or the flag names) label the bigger balls and give the banner its
// {winner}, and `sim.spotlight` fades the rest after the climax so the final flag stands alone.
// With `sim.clubs` (one { name, tag, colors, pattern } per level, lowest first) the balls are football club balls:
// the club's colours as a shirt pattern (see clubBall in core/flags.js; never a crest or logo), the short `tag` on
// the small balls and the ladder, the `name` across the middle of the bigger ones.
// A look of its own for a ranking: `sim.scene: "volcano"` cuts a basalt mountain open around the flask (the flask is its
// magma chamber, the neck its vent; the lava rises with the ranking and the crater erupts at the climax, curves `heat`
// and `erupt` for the sound), `sim.burst` turns the ring of a merge into an eruption ring in the new flag's colours
// (`palette.flagColors`, a list per level), `ladder.title` says in small type what the numbers count (`ladder.note`: a
// second line under the ladder, for a rule or a date) and `ladder.codes`
// puts a short country code under each number once its flag is there (never before: the last one is the answer).
// `sim.scene: "chess"` stands the flask on a chess board between two kings, the ebony one falls at the climax (see
// core/merge-chess.js; events `clock` = tick, tock until the climax, `first` = a new flag on top, `topple`), `sim.burst: "squares"` makes the ring of board squares.
import { RNG } from '../core/rng.js';
import { rgba, hex, shade, mix, clamp, ease, canvas } from '../core/gfx.js';
import { FLAGS, drawFlagBall, clubBall } from '../core/flags.js';
import { chessScene, boardRing } from '../core/merge-chess.js';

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
  const clubs = Array.isArray(P.clubs) && P.clubs.length ? P.clubs : null;
  const flagCodes = clubs ? clubs.map((c) => clubBall(c)) : Array.isArray(P.flags) && P.flags.length ? P.flags : null;
  const names = (P.names || (clubs ? clubs.map((c) => c.name || '') : flagCodes ? flagCodes.map((c) => (FLAGS[c] ? FLAGS[c].name : c)) : [])).map((s) => String(s).toUpperCase());
  const tags = (clubs ? clubs.map((c) => c.tag || '') : Array.isArray(P.tags) ? P.tags : []).map((s) => String(s).toUpperCase());
  const nameY = P.nameY ?? (clubs ? 0.04 : 0.6);
  const values = Array.isArray(P.values) ? P.values : null, LAD = P.ladder ? (P.ladder.note ? { y: 0.7437, r: 26, valueSize: 27, titleSize: 28, codeSize: 21, ...P.ladder } : P.ladder) : flagCodes ? {} : null; // with a note the ladder is a little smaller, so all of it stays in the safe zone
  const VOLC = P.scene === 'volcano', CHESS = P.scene === 'chess', SCENE = VOLC || CHESS, BURST = !!P.burst, flagCols = Array.isArray(pal.flagColors) ? pal.flagColors : [];
  const firstAt = new Float64Array(levels + 2).fill(NaN); // when each level first showed up (for the ladder)
  let n = 0;
  const add = (x, y, vx, vy, l, t0) => { X[n] = x; Y[n] = y; PX[n] = x - vx * h; PY[n] = y - vy * h; L[n] = l; BORN[n] = t0; if (!(firstAt[l] <= t0)) firstAt[l] = t0; return n++; };
  const kill = (i) => { n--; X[i] = X[n]; Y[i] = Y[n]; PX[i] = PX[n]; PY[i] = PY[n]; L[i] = L[n]; BORN[i] = BORN[n]; };
  const neckTop = H * (P.neckTop ?? 0.2), neckBottom = cy - Math.sqrt(Math.max(0, R * R - neck * neck));
  // the volcano: h1 = a fixed random number per index (looks only, it never touches the run's own), the crater's rim, the slopes
  const h1 = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const rimY = neckTop - 34 * K, rows = Math.ceil((H - rimY) / (26 * K)) + 1;
  const edgeX = (i, side) => cx + side * (neck + 88 * K + 0.52 * 26 * K * i + (h1(i + (side > 0 ? 400 : 0)) - 0.5) * 24 * K);
  let rock = null, seams = null; // painted once, on the first frame that is drawn
  const chess = CHESS ? chessScene({ W, H, K, cx, cy, R, neck, rimY, neckBottom, pal, h1, inside, floatUp, flagCols, levels, ladderY: H * ((LAD && LAD.y) ?? 0.755), note: !!(LAD && LAD.note) }) : null;
  let seen = 3, fell = false, ticks = 0; // the chess scene's own events: the last new top flag, the king's fall, the clock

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
          pops.push({ x: nx, y: ny, r: rad(l), t0: t, c: cols[(l - 1) % cols.length], l, n: count });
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
    get winner() { return names[levels - 1] || ''; },
    events, curves,
    // for `scan` (the browser that draws the run also rates it: Node rounds a hair differently and can end it another way):
    // big merges chained in the last 1.2 s, no long wait, a new top flag at even steps, the end inside `sim.aim` (s)
    info() {
      const M = events.filter((e) => e.type === 'merge' && (climax == null || e.t <= climax + 1e-3)), first = []; for (const e of M) if (first[e.level] == null) first[e.level] = e.t; // event times are rounded, so allow a hair
      let wait = 0, prev = 0; for (const e of M) { wait = Math.max(wait, e.t - prev); prev = e.t; }
      const chain = climax == null ? 0 : M.filter((e) => e.level >= levels - 3 && e.t < climax - 1e-3 && climax - e.t <= 1.2).length, tops = [3, 2, 1, 0].map((d) => first[levels - d] ?? 0), step = Math.max(...tops.slice(1).map((x, i) => x - tops[i]));
      const pair = M.filter((e) => e.level === levels - 1)[1], apart = climax != null && pair ? climax - pair.t : 0; // two of the last flag but one that don't touch yet: the best seconds of a run
      const [lo, hi] = P.aim || [27, 33], off = climax == null ? 99 : Math.max(0, lo - climax, climax - hi);
      return { score: 2 * Math.min(chain, 6) + 1.2 * Math.min(apart, 4) - 1.5 * Math.max(0, wait - 1.5) - 0.5 * Math.max(0, step - 8) - 3 * off, line: `last 1.2 s: ${chain} big merges, the last two apart for ${apart.toFixed(1)} s | ${tops.map((x, i) => `${tags[levels - 4 + i] || (P.flags || [])[levels - 4 + i] || 'level ' + (levels - 3 + i)} ${x.toFixed(1)}`).join(', ')} | longest wait ${wait.toFixed(1)} s` };
    },
    // the small words over and under the ladder, for the safe zone check
    boxes: LAD && (LAD.title || LAD.note) ? () => smallType().map((b) => ({ kind: 'label', text: b.text, x: b.x, y: b.y, w: b.w, h: b.h })) : undefined,
    step() {
      if (t >= nextDrop && (climax == null || t < climax + 0.2) && n < MAX - 2) {
        // drop the next one at the top of the neck (if the neck isn't blocked)
        const l = pickLevel(), r = rad(l), blocked = (() => { for (let i = 0; i < n; i++) if (Math.abs(X[i] - cx) < neck && Y[i] < neckTop + rad(L[i]) + r * 2) return true; return false; })();
        if (!blocked) { add(cx + fx.range(-6, 6) * K, neckTop + r, 0, 60 * K, l, t); drops++; events.push({ t: +t.toFixed(4), type: 'drop', level: l, x: 0.5 }); }
        nextDrop = t + (P.dropEvery ?? 0.5);
      }
      for (let s = 0; s < sub; s++) substep();
      for (let i = pops.length - 1; i >= 0; i--) if (t - pops[i].t0 > (BURST ? 1.4 : 0.5)) pops.splice(i, 1);
      if (CHESS) {
        while (climax == null && 0.5 * (ticks + 1) <= t) { ticks++; events.push({ t: 0.5 * ticks, type: 'clock', level: 1 + (ticks % 2), x: 0.5 }); } // the chess clock stops when the last flag is there
        while (seen < levels - 1 && firstAt[seen + 1] <= t) { seen++; events.push({ t: +t.toFixed(4), type: 'first', level: seen, x: 0.86 }); }
        if (!fell && climax != null && t >= climax + 1) { fell = true; events.push({ t: +t.toFixed(4), type: 'topple', x: 0.92 }); }
      }
      if (VOLC) { (curves.heat = curves.heat || []).push(+heatAt(t).toFixed(4)); (curves.erupt = curves.erupt || []).push(climax == null ? 0 : +(clamp((t - climax) / 0.05) * Math.exp(-(t - climax) / 2.4)).toFixed(4)); }
    },
    checksum() { let s = 0; for (let i = 0; i < n; i++) s += X[i] * 3 + Y[i] * 7 + L[i]; return `${n}|${count}|${best}|${s.toFixed(4)}|${t.toFixed(5)}`; },
    draw(ctx, { t: now }) {
      if (VOLC) drawVolcano(ctx, now); else if (CHESS) chess.draw(ctx, now, { climax, firstAt });
      // flask + neck
      const glass = hex(pal.glass || '#9fe870');
      const a0 = Math.asin(clamp(neck / R, -1, 1));
      ctx.save();
      ctx.fillStyle = rgba(glass, 0.04); ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
      ctx.lineCap = 'round'; ctx.lineWidth = 6 * K; ctx.strokeStyle = rgba(glass, 0.95); ctx.shadowColor = rgba(glass, 0.8); ctx.shadowBlur = 18 * K;
      ctx.beginPath(); ctx.arc(cx, cy, R, -Math.PI / 2 + a0, -Math.PI / 2 - a0 + Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - neck, neckTop - 30 * K); ctx.lineTo(cx - neck, neckBottom); ctx.moveTo(cx + neck, neckTop - 30 * K); ctx.lineTo(cx + neck, neckBottom); ctx.stroke();
      ctx.restore();
      // balls with faces (or flags), smallest first so big ones sit on top
      const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => L[a] - L[b] || a - b);
      if (flagCodes) {
        // after the climax the others fade so the final flag stands alone
        const fade = P.spotlight && climax != null ? clamp((now - climax - 0.5) / 0.8) : 0;
        for (const i of idx) { const top = L[i] === levels; if (top && fade > 0) continue; drawFlag(ctx, X[i], Y[i], rad(L[i]), L[i], now - BORN[i], fade > 0 ? 1 - fade : 1); }
        if (fade > 0) for (const i of idx) if (L[i] === levels) { if (SCENE) { drawLast(ctx, i, now, fade); continue; } ctx.save(); ctx.shadowColor = 'rgba(255,210,63,0.85)'; ctx.shadowBlur = 60 * K * fade; drawFlag(ctx, X[i], Y[i], rad(L[i]), L[i], now - BORN[i], 1); ctx.restore(); }
      } else for (const i of idx) drawFace(ctx, X[i], Y[i], rad(L[i]), L[i], now - BORN[i], now);
      if (BURST) { ctx.save(); inside(ctx); for (const p of pops) if (P.burst === 'squares') boardRing(ctx, p, now, { K, levels, colors: flagCols[p.l - 1] && flagCols[p.l - 1].length ? flagCols[p.l - 1] : [p.c], ivory: pal.ivory, h1 }); else erupt(ctx, p, now); ctx.restore(); } // inside the glass, so the ladder stays clean
      else for (const p of pops) { const k = (now - p.t0) / 0.5; ctx.strokeStyle = rgba(shade(p.c, 0.4), 1 - k); ctx.lineWidth = 5 * K * (1 - k) + 1; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 + 0.7 * ease.out(k)), 0, Math.PI * 2); ctx.stroke(); }
      if (flagCodes && LAD) drawLadder(ctx, now);
    },
  };

  // a flag ball: the flag, its name across the lower half once the ball is big enough, a crown on the final one
  function drawFlag(ctx, x, y, r, l, age, alpha) {
    const s = age < 0.18 ? 0.55 + 0.45 * ease.back(age / 0.18) : 1, R2 = r * s;
    drawFlagBall(ctx, flagCodes[(l - 1) % flagCodes.length], x, y, R2, { alpha });
    const nm = names[l - 1];
    if (nm && P.showNames !== false && l >= (P.nameFrom ?? 4)) {
      const fs = clamp(R2 * 0.3, 15 * K, (P.nameMax ?? 40) * K);
      ctx.save(); ctx.globalAlpha *= alpha; ctx.font = `400 ${fs}px Lilita`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      let f2 = fs; while (ctx.measureText(nm).width > R2 * 1.7 && f2 > 10) { f2 *= 0.92; ctx.font = `400 ${f2}px Lilita`; }
      plate(ctx, ctx.measureText(nm).width, f2, x, y + R2 * nameY - f2 * 0.03);
      ctx.lineJoin = 'round'; ctx.lineWidth = f2 * 0.22; ctx.strokeStyle = 'rgba(0,0,0,0.9)'; ctx.strokeText(nm, x, y + R2 * nameY); ctx.fillStyle = '#ffffff'; ctx.fillText(nm, x, y + R2 * nameY);
      ctx.restore();
    } else if (tags[l - 1]) tagText(ctx, tags[l - 1], x, y, R2, alpha);
    if (l === levels) { ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); crown(ctx, R2); ctx.restore(); }
  }

  // the small type of the ladder: what the numbers count over it (title), a rule or a date under it (note)
  function smallType() {
    const x = canvas(4, 4).getContext('2d'), at = LAD.y ?? 0.755, out = [];
    for (const [words, size, h0, color] of [[LAD.title, LAD.titleSize ?? 30, LAD.titleY ?? at - (LAD.note ? 0.0262 : 0.0315), LAD.titleColor || '#ffffff'], [LAD.note, LAD.noteSize ?? 23, LAD.noteY ?? at + 0.0506, LAD.noteColor || '#ffffff']]) {
      if (!words) continue; const fs = size * K, text = String(words), y = H * h0; x.font = `700 ${fs}px Rubik`; const w = x.measureText(text).width; out.push({ text, fs, color, y0: y, x: cx - w / 2, y: y - fs * 0.45, w, h: fs * 0.9 });
    }
    return out;
  }

  // the ranking under the flask: every level in order, '?' until it first shows up, its number below
  function drawLadder(ctx, now) {
    const y = H * (LAD.y ?? 0.755), rr = (LAD.r ?? 30) * K, gap = (LAD.gap ?? 104) * K, x0 = cx - (gap * (levels - 1)) / 2;
    for (const b of smallType()) { ctx.save(); ctx.font = `700 ${b.fs}px Rubik`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = b.fs * 0.24; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.strokeText(b.text, cx, b.y0); ctx.fillStyle = b.color; ctx.fillText(b.text, cx, b.y0); ctx.restore(); }
    let top = 0; for (let l = 1; l <= levels; l++) if (firstAt[l] <= now) top = l;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 4 * K; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + gap * (levels - 1), y); ctx.stroke();
    for (let l = 1; l <= levels; l++) {
      const x = x0 + gap * (l - 1), fa = firstAt[l];
      if (fa <= now) {
        const age = now - fa, s = age < 0.3 ? 0.4 + 0.6 * ease.back(clamp(age / 0.3)) : 1;
        if (l === top) { ctx.save(); ctx.shadowColor = 'rgba(255,210,63,0.9)'; ctx.shadowBlur = 24 * K; ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(x, y, rr * s + 5 * K, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
        drawFlagBall(ctx, flagCodes[(l - 1) % flagCodes.length], x, y, rr * s);
        if (tags[l - 1]) tagText(ctx, tags[l - 1], x, y, rr * s, 1);
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3 * K; ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.font = `400 ${rr * 1.15}px Lilita`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', x, y + rr * 0.06);
      }
      if (values && values[l - 1] != null) {
        const fs = (LAD.valueSize ?? 32) * K, vy = y + rr + fs * 0.75;
        ctx.font = `800 ${fs}px Rubik`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
        ctx.lineWidth = fs * 0.2; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.strokeText(String(values[l - 1]), x, vy);
        ctx.fillStyle = l === top ? '#ffd23f' : (fa <= now ? '#ffffff' : 'rgba(255,255,255,0.55)'); ctx.fillText(String(values[l - 1]), x, vy);
        if (LAD.codes && LAD.codes[l - 1] && fa <= now) { const cs = (LAD.codeSize ?? 23) * K, y2 = vy + fs * 0.5 + cs * 0.62; ctx.font = `700 ${cs}px Rubik`; ctx.lineWidth = cs * 0.22; ctx.strokeText(LAD.codes[l - 1], x, y2); ctx.fillText(LAD.codes[l - 1], x, y2); }
      }
    }
    ctx.restore();
  }

  // ---------- the volcano (sim.scene) and the eruption ring (sim.burst): looks only, they never touch the run ----------
  function inside(ctx) { ctx.beginPath(); ctx.rect(cx - neck, rimY + 6 * K, 2 * neck, neckBottom - rimY); ctx.moveTo(cx + R, cy); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip(); } // the vent and the chamber
  function floatUp(now) { return climax == null ? 0 : ease.inOut((now - climax - 0.6) / 1.5); } // after the climax the last flag rises to the middle (on the lava, in the volcano)
  // the last flag on the lava: the glow is drawn on its own behind it, so the flag keeps its true colours
  function drawLast(ctx, i, now, fade) {
    const q = floatUp(now), x = X[i] + (cx - X[i]) * q, y = Y[i] + (cy + 26 * K + 7 * K * Math.sin(now * 1.9) - Y[i]) * q, r = rad(L[i]) * (1 + 0.45 * q);
    ctx.save(); ctx.shadowColor = 'rgba(255,210,63,0.9)'; ctx.shadowBlur = 80 * K * fade; ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    drawFlag(ctx, x, y, r, L[i], now - BORN[i], 1);
  }
  // 0 at the start, 1 once the last form is there: how far the ranking has climbed
  function heatAt(now) { let s = 0; for (let l = 2; l <= levels; l++) if (firstAt[l] <= now) s += clamp((now - firstAt[l]) / 1.2); return s / (levels - 1); }

  function mountain(x) {
    x.beginPath(); x.moveTo(cx - neck, rimY + 8 * K); x.lineTo(cx - neck - 26 * K, rimY - 12 * K); x.lineTo(cx - neck - 60 * K, rimY - 3 * K);
    for (let i = 0; i <= rows; i++) x.lineTo(edgeX(i, -1), rimY + i * 26 * K);
    x.lineTo(-900 * K, H + 60 * K); x.lineTo(W + 900 * K, H + 60 * K);
    for (let i = rows; i >= 0; i--) x.lineTo(edgeX(i, 1), rimY + i * 26 * K);
    x.lineTo(cx + neck + 64 * K, rimY - 8 * K); x.lineTo(cx + neck + 30 * K, rimY - 2 * K); x.lineTo(cx + neck, rimY + 8 * K); x.closePath();
  }
  function paintRock() {
    rock = canvas(W, H); seams = canvas(W, H);
    const x = rock.getContext('2d'), s = seams.getContext('2d'), base = pal.rock || '#2b2523', lava = pal.lava || '#ff6a24';
    x.save(); mountain(x); x.clip(); x.fillStyle = rgba(shade(base, -0.5)); x.fillRect(0, 0, W, H);
    s.save(); mountain(s); s.clip(); s.lineJoin = 'round';
    // basalt: broken prisms side by side, each block its own grey, light on the left face and dark on the right one
    for (let u = -30 * K, j = 0; u < W + 30 * K; j++) {
      const w = (46 + 32 * h1(j * 3 + 1)) * K;
      for (let y = rimY - (40 + 150 * h1(j * 5 + 2)) * K, q = 0; y < H + 20 * K; q++) {
        const hh = (120 + 170 * h1(j * 31 + q * 7 + 3)) * K, sl = (h1(j * 11 + q * 19 + 7) - 0.5) * 34 * K, up = Math.abs(sl) * 0.5 + 8 * K;
        const block = (c) => { c.beginPath(); c.moveTo(u, y + sl); c.lineTo(u + w * 0.34, y - up); c.lineTo(u + w, y - sl); c.lineTo(u + w, y + hh + 60 * K); c.lineTo(u, y + hh + 60 * K); c.closePath(); };
        x.fillStyle = rgba(shade(base, -0.42 + 0.5 * h1(j * 17 + q * 13 + 5))); block(x); x.fill();
        x.save(); block(x); x.clip(); x.fillStyle = 'rgba(255,226,205,0.055)'; x.fillRect(u, y - up, w * 0.34, hh + 90 * K); x.fillStyle = 'rgba(0,0,0,0.26)'; x.fillRect(u + w * 0.72, y - up, w * 0.3, hh + 90 * K); x.restore();
        x.strokeStyle = 'rgba(0,0,0,0.7)'; x.lineWidth = 3 * K; block(x); x.stroke();
        // lava in the joints, only close to the chamber and the vent
        const mx = clamp(cx, u, u + w), my = clamp(cy, y, y + hh), d = Math.min(Math.hypot(mx - cx, my - cy) - R, y < neckBottom ? Math.abs(mx - cx) - neck : 1e9), a = Math.exp(-Math.max(0, d) / (46 * K));
        if (a > 0.05) { s.strokeStyle = rgba(lava, 0.75 * a); s.lineWidth = (1.5 + 3 * a) * K; block(s); s.stroke(); }
        y += hh;
      }
      u += w;
    }
    s.restore();
    // no glowing joints behind the ladder: they fade out toward the chamber's floor
    const off = s.createLinearGradient(0, cy + R * 0.62, 0, cy + R * 1.02); off.addColorStop(0, 'rgba(0,0,0,0)'); off.addColorStop(1, 'rgba(0,0,0,1)'); s.globalCompositeOperation = 'destination-out'; s.fillStyle = off; s.fillRect(0, cy + R * 0.62, W, H); s.globalCompositeOperation = 'source-over';
    const top = x.createLinearGradient(0, rimY, 0, rimY + 420 * K); top.addColorStop(0, rgba(lava, 0.3)); top.addColorStop(1, rgba(lava, 0)); x.fillStyle = top; x.fillRect(0, 0, W, H);
    const low = x.createLinearGradient(0, cy + R * 0.9, 0, cy + R * 1.5); low.addColorStop(0, 'rgba(0,0,0,0)'); low.addColorStop(1, 'rgba(6,3,3,0.62)'); x.fillStyle = low; x.fillRect(0, 0, W, H);
    x.restore();
    x.save(); mountain(x); x.strokeStyle = rgba(shade(lava, 0.2), 0.42); x.lineWidth = 4 * K; x.stroke(); x.restore();
  }

  function drawVolcano(ctx, now) {
    if (!rock) paintRock();
    const lava = pal.lava || '#ff6a24', hot = pal.lavaHot || '#ffc46b', heat = heatAt(now), since = climax != null ? now - climax : -1, breathe = 0.5 + 0.5 * Math.sin(now * 1.7), blast = since >= 0 ? Math.exp(-since / 1.3) : 0;
    const dot = (px, py, r, c, a) => { ctx.fillStyle = rgba(c, clamp(a)); ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill(); };
    // light over the crater, and sparks that rise out of it: a few at first, many once the mountain is hot
    const gr = (300 + 330 * heat + 260 * blast) * K, g = ctx.createRadialGradient(cx, rimY, 0, cx, rimY, gr); g.addColorStop(0, rgba(lava, clamp(0.26 + 0.3 * heat + 0.05 * breathe + 0.35 * blast))); g.addColorStop(1, rgba(lava, 0));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, rimY + gr);
    const nS = 8 + 34 * heat;
    for (let j = 0; j < nS; j++) { const ph = (h1(j) + now * (0.1 + 0.12 * h1(j + 200))) % 1; dot(cx + (h1(j + 33) - 0.5) * 2 * neck * (0.8 + 2.2 * ph) + Math.sin(now * 1.3 + j) * 16 * K * ph, rimY + 14 * K - ph * rimY * (0.55 + 0.5 * h1(j + 90)), (1.8 + 2.6 * h1(j + 11)) * K, hot, Math.sin(Math.PI * ph) * 0.62 * clamp(nS - j)); }
    // the eruption: lava and pieces in the winner's colours thrown out of the crater, falling behind the slopes
    if (since >= 0) {
      const cs = [...(flagCols[levels - 1] || []), lava, hot, lava];
      // the jet: a glowing column over the crater that dies down
      for (const [rx, ry, c, a] of [[210, 420, lava, 0.75], [105, 330, hot, 0.7], [48, 230, '#fff2cf', 0.6]]) { ctx.save(); ctx.translate(cx, rimY + 20 * K); ctx.scale((rx * K * (0.75 + 0.25 * blast)), ry * K * (0.55 + 0.45 * blast)); const jg = ctx.createRadialGradient(0, -0.35, 0, 0, -0.35, 1); jg.addColorStop(0, rgba(c, a * blast * clamp(since / 0.08))); jg.addColorStop(1, rgba(c, 0)); ctx.fillStyle = jg; ctx.beginPath(); ctx.arc(0, -0.35, 1, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
      for (let j = 0; j < 340; j++) { const age = since - 0.02 - Math.pow(h1(j + 900), 1.5) * 3.8; if (age <= 0 || age > 2.4) continue; const vx = (h1(j + 1300) - 0.5) * 760 * K, vy = -(640 + 560 * h1(j + 1700)) * K, r = (5 + 9 * h1(j + 2100)) * K, c = cs[j % cs.length], px = cx + (h1(j + 2500) - 0.5) * 1.5 * neck + vx * age, py = rimY + 10 * K + vy * age + 0.5 * 980 * K * age * age; ctx.strokeStyle = rgba(c, 0.35); ctx.lineWidth = r * 1.1; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - vx * 0.045, py - (vy + 980 * K * age) * 0.045); ctx.stroke(); dot(px, py, r, c, 1); }
    }
    ctx.drawImage(rock, 0, 0);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = clamp(0.22 + 0.55 * heat + 0.1 * breathe + 0.2 * blast); ctx.drawImage(seams, 0, 0); ctx.restore();
    // lava down both slopes once it has erupted
    if (since > 0.2) for (const side of [-1, 1]) {
      const run = ease.out((since - 0.2) / 2.8) * 860 * K; ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.setLineDash([run, 5000 * K]);
      const path = () => { ctx.beginPath(); ctx.moveTo(cx + side * (neck - 8 * K), rimY + 12 * K); ctx.lineTo(cx + side * (neck + 30 * K), rimY - 6 * K); for (let i = 0; i <= rows; i++) ctx.lineTo(edgeX(i, side) - side * 4 * K, rimY + i * 26 * K); };
      ctx.shadowColor = rgba(lava, 0.9); ctx.shadowBlur = 26 * K; ctx.strokeStyle = rgba(lava, 0.95); ctx.lineWidth = 17 * K; path(); ctx.stroke(); ctx.shadowBlur = 0; ctx.strokeStyle = rgba(hot, 0.95); ctx.lineWidth = 6 * K; path(); ctx.stroke(); ctx.restore();
    }
    // the vent and the chamber: dark, with a lake of lava that rises with the ranking
    ctx.save(); inside(ctx);
    ctx.fillStyle = pal.chamber || '#130a08'; ctx.fillRect(cx - R, rimY, 2 * R, cy + R - rimY);
    // the mouth of the vent is lit by the glow over the crater, so it has no hard edge
    const mo = ctx.createLinearGradient(0, rimY, 0, rimY + 190 * K); mo.addColorStop(0, rgba(mix(lava, '#000000', 0.45), clamp(0.5 + 0.35 * heat + 0.3 * blast))); mo.addColorStop(1, rgba(lava, 0)); ctx.fillStyle = mo; ctx.fillRect(cx - neck, rimY, 2 * neck, 190 * K);
    const top = cy + R * (0.8 - 0.62 * heat - 0.12 * floatUp(now)), lg = ctx.createLinearGradient(0, top - 330 * K, 0, top); lg.addColorStop(0, rgba(lava, 0)); lg.addColorStop(1, rgba(lava, 0.24 + 0.08 * breathe)); ctx.fillStyle = lg; ctx.fillRect(cx - R, top - 330 * K, 2 * R, 340 * K);
    const wave = () => { ctx.beginPath(); for (let i = 0; i <= 40; i++) { const px = cx - R + (2 * R * i) / 40; ctx.lineTo(px, top + 8 * K * Math.sin(px / (74 * K) + now * 1.5) + 4 * K * Math.sin(px / (31 * K) - now * 2.2)); } };
    const lk = ctx.createLinearGradient(0, top, 0, cy + R); lk.addColorStop(0, rgba(mix(lava, hot, 0.55), 0.78)); lk.addColorStop(0.16, rgba(lava, 0.66)); lk.addColorStop(1, 'rgba(110,20,8,0.8)');
    wave(); ctx.lineTo(cx + R, cy + R); ctx.lineTo(cx - R, cy + R); ctx.closePath(); ctx.fillStyle = lk; ctx.fill(); wave(); ctx.strokeStyle = rgba(shade(hot, 0.35), 0.75); ctx.lineWidth = 4 * K; ctx.stroke();
    for (let j = 0; j < 20; j++) { const ph = (h1(j + 500) + now * (0.12 + 0.14 * h1(j + 540))) % 1; dot(cx + (h1(j + 580) - 0.5) * 1.7 * R + Math.sin(now * 1.1 + j * 2) * 12 * K, top - ph * (R * 1.1), (1.6 + 2.4 * h1(j + 620)) * K, hot, Math.sin(Math.PI * ph) * 0.55); }
    ctx.restore();
  }

  // the ring of a merge as an eruption: ragged waves in the new flag's colours and sparks that fly out and fall;
  // the higher the flag, the bigger and longer it is
  function erupt(ctx, p, now) {
    const age = now - p.t0, life = 0.5 + 0.09 * p.l, k = age / life; if (k < 0 || k >= 1) return;
    const cs = flagCols[p.l - 1] && flagCols[p.l - 1].length ? flagCols[p.l - 1] : [p.c], big = (p.l - 1) / (levels - 1);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (let i = cs.length - 1; i >= 0; i--) {
      const grow = 1 + (0.2 + 0.15 * i + 0.2 * big) * ease.out(k), w = p.r * (0.2 - 0.03 * i) * Math.pow(1 - k, 0.9); if (w < 0.4) continue;
      ctx.beginPath(); for (let q = 0; q <= 64; q++) { const a = (q / 64) * Math.PI * 2, r = p.r * grow * (1 + 0.045 * k * Math.sin(7 * a + p.n * 1.7 + i) + 0.035 * k * Math.sin(13 * a - p.n * 0.9 + i * 2)); if (q) ctx.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r); else ctx.moveTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r); } ctx.closePath();
      ctx.strokeStyle = rgba(cs[i], clamp(1.3 * Math.pow(1 - k, 1.6))); ctx.lineWidth = w; ctx.stroke();
    }
    const n = 6 + Math.round(4 * p.l), gy = 900 * K;
    for (let j = 0; j < n; j++) {
      const a = ((j + h1(p.n * 13 + j)) / n) * Math.PI * 2, v = p.r * (1.3 + 1.5 * h1(p.n * 7 + j * 3)) + 90 * K, vx = Math.cos(a) * v, vy = Math.sin(a) * v - 120 * K, px = p.x + Math.cos(a) * p.r * 0.95 + vx * age, py = p.y + Math.sin(a) * p.r * 0.95 + vy * age + 0.5 * gy * age * age, r = (3 + 1.1 * p.l) * K * (0.6 + 0.7 * h1(p.n * 5 + j * 11)) * (1 - 0.7 * k);
      ctx.strokeStyle = rgba(cs[j % cs.length], clamp(1.5 * (1 - k))); ctx.lineWidth = 2 * r; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - vx * 0.03, py - (vy + gy * age) * 0.03); ctx.stroke();
    }
    ctx.restore();
  }

  // a dark rounded plate behind a name on a patterned club ball
  function plate(ctx, w, fs, x, y) { if (!clubs || P.plate === false) return; const pw = w + fs * 0.7, ph = fs * 1.32; ctx.save(); ctx.fillStyle = 'rgba(8,10,20,0.78)'; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(1, fs * 0.06); ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x - pw / 2, y - ph / 2, pw, ph, ph / 2); else ctx.rect(x - pw / 2, y - ph / 2, pw, ph); ctx.fill(); if (fs > 13 * K) ctx.stroke(); ctx.restore(); }

  // a short tag (a club's 3 letters) across the middle of a small ball
  function tagText(ctx, tag, x, y, R2, alpha) {
    let fs = clamp(R2 * 0.62, 10 * K, (P.tagMax ?? 34) * K);
    ctx.save(); ctx.globalAlpha *= alpha; ctx.font = `400 ${fs}px Lilita`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    while (ctx.measureText(tag).width > R2 * 1.55 && fs > 8) { fs *= 0.92; ctx.font = `400 ${fs}px Lilita`; }
    plate(ctx, ctx.measureText(tag).width, fs, x, y + R2 * 0.01);
    ctx.lineJoin = 'round'; ctx.lineWidth = fs * 0.24; ctx.strokeStyle = 'rgba(0,0,0,0.9)'; ctx.strokeText(tag, x, y + R2 * 0.04); ctx.fillStyle = '#ffffff'; ctx.fillText(tag, x, y + R2 * 0.04);
    ctx.restore();
  }

  function crown(ctx, R2) {
    ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#a8740a'; ctx.lineWidth = Math.max(2, R2 * 0.03); const cw = R2 * 0.7, ch = R2 * 0.42, cyy = -R2 * 0.92;
    ctx.beginPath(); ctx.moveTo(-cw / 2, cyy + ch * 0.4); ctx.lineTo(-cw / 2, cyy - ch * 0.4); ctx.lineTo(-cw / 4, cyy); ctx.lineTo(0, cyy - ch * 0.6); ctx.lineTo(cw / 4, cyy); ctx.lineTo(cw / 2, cyy - ch * 0.4); ctx.lineTo(cw / 2, cyy + ch * 0.4); ctx.closePath(); ctx.fill(); ctx.stroke();
  }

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
    if (l === levels) crown(ctx, R2); // the final form wears a crown
    ctx.restore();
  }
}
