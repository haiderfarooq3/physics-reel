// sort-race: the same shuffled bars in four boxes, four ways to sort them, the same number of steps a second for everybody.
// One step = one comparison of two bars, or one bar put in a place (a write). That is the same for all of them, so a swap
// is two steps. Every method runs for real on its own copy of the row and reports each step; the race then plays those
// lists back, `rate` steps a second, so the number over a box is counted, not animated, and it stops at the real total.
// The first to finish is the climax. When all but one are done the last one goes on at normal speed for a moment (the words
// say how long it would still need), then the clock runs `fast` times as fast until it is done, and the bars are dealt
// again: the last frame is the first one.
//
// The methods are the textbook versions:
//   bubble     neighbours, left to right, again and again; stops after a round without a swap
//   quick      the last bar of a part is the pivot (Lomuto), smaller bars go to the front; first the left part, then the right
//   merge      from the bottom up: runs of 1, 2, 4, 8 ... are merged into a second row, and the two rows take turns. On
//              screen it is one row: what is merged so far, then what is left of the two runs
//   heap       builds a heap with the tallest bar on top, then swaps the top to the end and repairs the heap
//   insertion  takes the next bar and shifts the taller ones to the right until it fits
//   selection  looks for the smallest bar that is left and swaps it to the front
import { RNG } from '../core/rng.js';
import { rgba, shade, mix, clamp, lerp, ease, gradient, canvas, extruded, roundRect } from '../core/gfx.js';

const LOOK = 0, LIFT = 1, SWAP = 2, TAKE = 3; // a comparison, the first and the second write of a swap, one bar moved into place
export const METHODS = {
  bubble(a, { less, swap }) { for (let end = a.length - 1; end > 0; end--) { let any = false; for (let i = 0; i < end; i++) if (less(i + 1, i)) { swap(i, i + 1); any = true; } if (!any) return; } },
  quick(a, { less, swap }) {
    const part = (lo, hi) => { if (lo >= hi) return; let i = lo; for (let j = lo; j < hi; j++) if (less(j, hi)) { if (i !== j) swap(i, j); i++; } if (i !== hi) swap(i, hi); part(lo, i - 1); part(i + 1, hi); };
    part(0, a.length - 1);
  },
  merge(a, { less, take }) {
    const n = a.length;
    for (let w = 1; w < n; w *= 2) for (let lo = 0; lo < n; lo += 2 * w) {
      let p = lo, L = Math.min(w, n - lo), R = Math.max(0, Math.min(w, n - lo - w)); // p = where the next bar goes, L and R = what is left of the two runs
      while (L + R > 0) if (L && (!R || !less(p + L, p))) { take(p, p); p++; L--; } else { take(p + L, p); p++; R--; }
    }
  },
  heap(a, { less, swap }) {
    const sift = (i, m) => { for (let c = 2 * i + 1; c < m; c = 2 * i + 1) { if (c + 1 < m && less(c, c + 1)) c++; if (!less(i, c)) return; swap(i, c); i = c; } };
    for (let i = (a.length >> 1) - 1; i >= 0; i--) sift(i, a.length);
    for (let end = a.length - 1; end > 0; end--) { swap(0, end); sift(0, end); }
  },
  insertion(a, { less, take }) { for (let i = 1; i < a.length; i++) { let j = i; while (j > 0 && less(j, j - 1)) { take(j, j - 1); j--; } } },
  selection(a, { less, swap }) { for (let i = 0; i < a.length - 1; i++) { let m = i; for (let j = i + 1; j < a.length; j++) if (less(j, m)) m = j; if (m !== i) swap(i, m); } },
};
// run one method on a copy of the row and write down every step as [what, i, j]
export function record(name, row) {
  const a = row.slice(), ops = [];
  const less = (i, j) => { ops.push(LOOK, i, j); return a[i] < a[j]; };
  const swap = (i, j) => { ops.push(LIFT, i, j, SWAP, i, j); const v = a[i]; a[i] = a[j]; a[j] = v; };
  const take = (from, to) => { ops.push(TAKE, from, to); const v = a[from]; a.copyWithin(to + 1, to, from); a[to] = v; };
  METHODS[name](a, { less, swap, take });
  return { ops: Uint16Array.from(ops), total: ops.length / 3, sorted: a.every((v, i) => !i || a[i - 1] <= v) };
}
export function shuffled(n, seed, almost = 0) { // 1 to n in a random order; almost = k: in order, but for k swaps of neighbours
  const r = RNG(seed), a = Array.from({ length: n }, (_, i) => i + 1);
  if (almost) for (let k = 0; k < almost; k++) { const i = r.int(0, n - 2), v = a[i]; a[i] = a[i + 1]; a[i + 1] = v; }
  else for (let i = n - 1; i > 0; i--) { const j = r.int(0, i), v = a[i]; a[i] = a[j]; a[j] = v; }
  return a;
}

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {}, K = Math.min(W, H) / 1080, TAU = Math.PI * 2;
  const n = P.bars ?? 96, methods = P.methods || ['bubble', 'quick', 'merge', 'heap'], N = methods.length, names = P.names || methods.map((m) => m.toUpperCase());
  const rate = P.rate ?? 120, START = P.start ?? 0.25, FAST = P.fast ?? 20, AFTER = P.after ?? 0.8, WAIT = P.wait ?? 1.7, DEAL = P.deal ?? 0.95, SWEEP = 0.5, ASK = P.ask ?? 2.6;

  // ---------- the race, worked out in full ----------
  const start = shuffled(n, preset.seed ?? 1, P.almost ?? 0), runs = methods.map((m) => record(m, start));
  const order = runs.map((_, i) => i).sort((p, q) => runs[p].total - runs[q].total || p - q), place = []; order.forEach((i, k) => { place[i] = k; });
  const first = order[0], last = order[N - 1], doneAt = runs.map((r) => START + r.total / rate);
  const t3 = doneAt[order[N - 2]], tStill = t3 + AFTER, tFast = tStill + WAIT, crawl = doneAt[last] > tFast + 1; // crawl: the last one gets the fast clock
  const s0 = Math.floor((tFast - START) * rate + 1e-6); if (crawl) doneAt[last] = tFast + (runs[last].total - s0) / (rate * FAST);
  const climax = doneAt[first], end = climax + (preset.tail ?? 4), loop = preset.end?.loop === false ? 0 : Number(preset.end?.loop ?? 0.6), tDeal = end - loop - DEAL;
  const stepsAt = (i, t) => clamp(crawl && i === last && t > tFast ? s0 + Math.floor((t - tFast) * rate * FAST + 1e-6) : Math.floor((t - START) * rate + 1e-6), 0, runs[i].total);
  const gapS = (runs[order[1]].total - runs[first].total) / rate, times = Math.floor((runs[last].total / runs[first].total) * 10) / 10;

  // ---------- layout: two by two, a line of text over every box ----------
  const bw = (P.barWidth ?? 5) * K, pad = (P.pad ?? 6) * K, side = bw * n + 2 * pad, bh = (P.height ?? 466) * K, gap = (P.gap ?? 20) * K, headH = (P.head ?? 72) * K, rowGap = (P.rowGap ?? 20) * K;
  const left = (W - 2 * side - gap) / 2, top = H * (P.top ?? 0.188), BX = (i) => left + (i % 2) * (side + gap), BY = (i) => top + headH + (i >> 1) * (bh + headH + rowGap);
  const tall = (v) => (P.shortest ?? 14) * K + (v / n) * (bh - pad - (P.shortest ?? 14) * K - (P.air ?? 12) * K);

  // ---------- sound: every box plays the bar it touches, its height is the pitch ----------
  const SCALE = P.scale || [0, 2, 4, 7, 9], base = P.base ?? 55, STEPS = P.notes ?? 14, EVERY = P.every ?? 4, hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const note = (v) => { const k = clamp(Math.round((v / n) * (STEPS - 1)), 0, STEPS - 1); return +hz(base + SCALE[k % SCALE.length] + 12 * Math.floor(k / SCALE.length)).toFixed(2); };
  const events = [], curves = { fast: [], race: [] }, put = (type, t, o) => events.push({ t: +t.toFixed(4), type, ...o }), xOf = (i) => +((BX(i) + side / 2) / W).toFixed(3);
  put('climax', climax, { x: xOf(first) });
  order.forEach((i, k) => {
    for (let q = 0; q < 22; q++) put('sweep', doneAt[i] + (SWEEP * q) / 22, { f: note(((q + 1) / 22) * n), v: +(0.55 + 0.45 * (q / 21)).toFixed(3), x: +((BX(i) + (side * q) / 21) / W).toFixed(3), n: k + 1 });
    if (k) [0, 4, 7, 12].forEach((s, q) => put('done', doneAt[i] + SWEEP + 0.02 + q * 0.03, { f: +hz(base + 24 + s).toFixed(2), x: xOf(i), n: k + 1 }));
  });
  if (crawl) { for (let q = 0; q * 0.5 < WAIT - 0.1; q++) put('tock', tStill + 0.1 + q * 0.5, { f: q % 2 ? 0.8 : 1, x: 0.5 }); put('fast', tFast, { x: xOf(last) }); }
  for (let q = 0; q < 16; q++) put('deal', tDeal + (DEAL * 0.8 * q) / 16, { f: note(start[Math.floor((q * n) / 16)]), x: +(0.15 + 0.7 * (q / 15)).toFixed(3) });

  // ---------- the state on screen ----------
  let t = 0, f = 0;
  const row = runs.map(() => start.slice()), heat = runs.map(() => new Float32Array(n)), did = new Array(N).fill(0);
  function play(i, to) { // steps did[i] to `to` of box i; returns the bar it touched last. Only the last few steps light up
    const o = runs[i].ops, a = row[i], h = heat[i], lit = to - (P.lit ?? 5); let v = 0;
    for (let k = did[i]; k < to; k++) {
      const what = o[3 * k], p = o[3 * k + 1], q = o[3 * k + 2];
      if (what === SWAP) { const x = a[p]; a[p] = a[q]; a[q] = x; } else if (what === TAKE && p !== q) { const x = a[p]; a.copyWithin(q + 1, q, p); a[q] = x; }
      if (what === TAKE) { if (k >= lit) h[q] = 1; v = a[q]; } else { if (k >= lit) h[p] = h[q] = 1; v = a[what === LOOK ? p : q]; }
    }
    did[i] = to; return v;
  }
  function step() {
    f++; t = f / fps;
    for (let i = 0; i < N; i++) {
      const h = heat[i]; for (let k = 0; k < n; k++) h[k] = h[k] < 0.03 ? 0 : h[k] * 0.58;
      const to = stepsAt(i, t); if (to <= did[i]) continue;
      const v = play(i, to), quick = crawl && i === last && t > tFast;
      if (quick || (f + i) % EVERY === 0) put('touch', (f - 1) / fps, { f: note(v), v: quick ? 1 : 0.8, x: xOf(i), who: i }); // the boxes take turns, so four notes never start together and the last box plays alone
    }
    curves.fast.push(crawl && t > tFast && t < doneAt[last] ? +(0.35 + 0.65 * ((t - tFast) / (doneAt[last] - tFast))).toFixed(4) : 0); curves.race.push(+clamp((t - START) / (climax - START)).toFixed(4));
  }

  // ---------- drawing ----------
  const rainbow = gradient(pal.rainbow || ['#ff2e4d', '#ff8a1f', '#ffe02e', '#3dff6e', '#2ee6ff', '#3d6bff', '#b04dff', '#ff4df0']);
  const RGB = Array.from({ length: n + 1 }, (_, v) => rainbow((v - 1) / (n - 1))), CSS = RGB.map((c) => rgba(c));
  const MEDAL = pal.places || ['#ffd23f', '#e6ecf8', '#ffa25c', '#ff6b8b'], NTH = ['1ST', '2ND', '3RD', '4TH'];
  let pen = null; const meas = () => pen || (pen = canvas(4, 4).getContext('2d'));
  const nameSize = (P.nameSize ?? 50) * K, numSize = (P.numSize ?? 48) * K, unitSize = (P.unitSize ?? 25) * K, UNIT = P.unit ?? 'STEPS';
  const dealt = (now) => (now >= tDeal ? clamp((now - tDeal) / DEAL) : 0), shown = (i, now) => Math.round(stepsAt(i, now) * (1 - ease.inOut(dealt(now) * 1.6)));
  function headAt(i, now) { // name, number, unit: where they go
    const g = meas(), x = BX(i) + 17 * K, y = BY(i) - headH * 0.5 + 17 * K, num = shown(i, now).toLocaleString('en-US');
    g.font = `400 ${nameSize}px Lilita`; const wn = g.measureText(names[i]).width; g.font = `800 ${numSize}px Rubik`; const cell = g.measureText('0').width, comma = g.measureText(',').width, wd = [...num].reduce((s, c) => s + (c === ',' ? comma : cell), 0);
    g.font = `400 ${unitSize}px Lilita`; const wu = g.measureText(UNIT).width; return { x, y, num, cell, comma, xn: x + wn + 14 * K, xu: x + wn + 14 * K + wd + 8 * K, w: wn + 14 * K + wd + 8 * K + wu };
  }
  function head(ctx, i, now) {
    const q = headAt(i, now), won = now >= doneAt[i] && !dealt(now);
    ctx.save(); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#ffffff'; ctx.font = `400 ${nameSize}px Lilita`; ctx.fillText(names[i], q.x, q.y);
    ctx.font = `800 ${numSize}px Rubik`; ctx.fillStyle = won ? MEDAL[place[i]] : pal.number || '#c9bfe8'; let x = q.xn; ctx.textAlign = 'center'; for (const c of q.num) { const w = c === ',' ? q.comma : q.cell; ctx.fillText(c, x + w / 2, q.y); x += w; }
    ctx.textAlign = 'left'; ctx.font = `400 ${unitSize}px Lilita`; ctx.fillStyle = pal.unit || '#9a8fc0'; ctx.fillText(UNIT, q.xu, q.y); ctx.restore();
  }
  // the sticker in the empty corner of a sorted box: its place and its time; x20 while the clock runs fast
  const stick = (P.placeSize ?? 122) * K, secs = (i) => `${(runs[i].total / rate).toFixed(1)} s`;
  function sticker(i, now) {
    if (dealt(now) > 0.12) return null;
    if (now >= doneAt[i] + 0.12) return { text: NTH[place[i]] || `${place[i] + 1}TH`, sub: secs(i), color: MEDAL[Math.min(3, place[i])], age: now - doneAt[i] - 0.12 };
    return crawl && i === last && now >= tFast ? { text: `x${FAST}`, color: '#ffffff', age: now - tFast, beat: true } : null;
  }
  function stickerBox(i, s) { const g = meas(); g.font = `400 ${stick}px Lilita`; const w = g.measureText(s.text).width * 1.04, x = BX(i) + 24 * K, y = BY(i) + 18 * K; return { x, y, w, h: stick * 0.86, cx: x + w / 2, by: y + stick * 0.78 }; }
  const RULE = P.rule ?? '1 STEP = COMPARE 2 BARS OR MOVE 1', ruleSize = (P.ruleSize ?? 38) * K, ruleY = BY(N - 1) + bh + 48 * K;

  function box(ctx, i, now) {
    const x = BX(i), y = BY(i), rr = 16 * K, u = dealt(now), age = now - doneAt[i], won = age >= 0 && !u, c = MEDAL[Math.min(3, place[i])], lone = crawl && i === last && now >= tStill && age < 0;
    ctx.save(); ctx.translate(x, y);
    ctx.save(); ctx.shadowColor = won ? rgba(c, 0.7) : lone ? 'rgba(255,255,255,0.55)' : rgba(pal.frame || '#8a78c8', 0.28); ctx.shadowBlur = (won ? 34 + 40 * Math.exp(-age * 4) : lone ? 40 : 20) * K; roundRect(ctx, 0, 0, side, bh, rr); ctx.fillStyle = rgba(pal.floor || '#0a0712'); ctx.fill(); ctx.restore();
    ctx.save(); roundRect(ctx, 0, 0, side, bh, rr); ctx.clip();
    const a = row[i], h = heat[i], front = won ? (age / SWEEP) * (n + 14) - 7 : -99;
    if (u) for (let k = 0; k < n; k++) { // the deal: every bar slides back to where it started
      const v = start[k], q = ease.inOut(clamp((u * 1.35 - (v / n) * 0.35))), X = lerp(v - 1, k, q), b = tall(v); ctx.fillStyle = CSS[v]; ctx.fillRect(pad + X * bw, bh - pad - b - Math.sin(q * Math.PI) * 26 * K * ((v % 3) - 1), bw + 0.4, b + 40 * K);
    } else for (let k = 0; k < n; k++) {
      const v = a[k], b = tall(v), z = Math.max(h[k], front > -90 ? Math.exp(-Math.pow((k - front) / 3.4, 2)) : 0);
      ctx.fillStyle = z > 0.03 ? rgba(mix(RGB[v], '#ffffff', Math.min(1, z * 1.1))) : CSS[v]; ctx.fillRect(pad + k * bw, bh - pad - b, bw + 0.4, b);
    }
    const sh = ctx.createLinearGradient(0, bh * 0.25, 0, bh); sh.addColorStop(0, 'rgba(6,3,14,0)'); sh.addColorStop(1, 'rgba(6,3,14,0.34)'); ctx.fillStyle = sh; ctx.fillRect(0, 0, side, bh);
    const dim = crawl && i !== last ? clamp((now - tStill) / 0.3) * (1 - clamp((now - doneAt[last]) / 0.3)) : 0; if (dim > 0) { ctx.fillStyle = `rgba(8,5,16,${(0.62 * dim).toFixed(3)})`; ctx.fillRect(0, 0, side, bh); }
    if (won && age < 0.3) { ctx.fillStyle = rgba(c, 0.13 * (1 - age / 0.3)); ctx.fillRect(0, 0, side, bh); }
    ctx.restore();
    roundRect(ctx, 0, 0, side, bh, rr); ctx.lineWidth = (won ? 7 : lone ? 6 : 3.5) * K; ctx.strokeStyle = won ? rgba(mix(c, '#0a0712', 0.35 * dim)) : lone ? `rgba(255,255,255,${(0.7 + 0.3 * Math.sin(now * 9)).toFixed(3)})` : rgba(pal.frame || '#8a78c8', 0.75); ctx.stroke();
    ctx.restore();
  }

  return {
    get t() { return t; }, get count() { return did[first]; }, get countAt() { return -9; }, get climax() { return t >= climax - 1e-9 ? climax : null; },
    // the two lines at the top after the first finish
    get winner() { return crawl && t >= tStill && t < doneAt[last] ? `${names[last]} IS STILL GOING` : `${names[first]} WINS!`; },
    get note() {
      if (crawl && t >= tStill && t < doneAt[last]) { const s = Math.ceil((runs[last].total - did[last]) / rate); return `${s} SECOND${s === 1 ? '' : 'S'} TO GO`; }
      const open = order.filter((i) => t < doneAt[i]), th = NTH[N - 2];
      if (N > 2 && open.length === 2 && t > doneAt[order[N - 3]] + ASK) return `${names[Math.min(...open)]} OR ${names[Math.max(...open)]} FOR ${th}?`;
      if (N > 2 && crawl && t >= t3 && t < tStill) return `${names[order[N - 2]]} TAKES ${th}`;
      return t < tStill || !crawl ? `BY ${gapS.toFixed(1)} SECONDS` : `${names[last]} TOOK ${times}X AS LONG`;
    },
    events, curves, runs, order,
    // a good race: the first two close together (a third of a second), the reel done in time
    info() {
      const hold = tDeal - doneAt[last], bad = runs.some((r) => !r.sorted), score = (bad ? -99 : 0) + 10 - Math.abs(gapS - (P.aimGap ?? 0.35)) * 8 + Math.min(0, hold - 2.4) * 3;
      return { score: +score.toFixed(2), winner: methods[first], line: `${order.map((i, k) => `${k + 1} ${methods[i]} ${runs[i].total} (${(runs[i].total / rate).toFixed(1)} s)`).join(' | ')} | last takes ${times}x | done at ${order.map((i) => doneAt[i].toFixed(1)).join(', ')} s, ${hold.toFixed(1)} s for the end words${hold < 2 ? `: set tail to ${(doneAt[last] - climax + 3 + DEAL + loop).toFixed(1)}` : ''}${bad ? ' | NOT SORTED' : ''}` };
    },
    step,
    checksum() { return `${f}|${did.join(',')}|${row.map((a) => a.reduce((s, v, k) => (s * 31 + v * (k + 1)) % 1000003, 7)).join(',')}`; },
    boxes(now) {
      const out = methods.map((_, i) => { const q = headAt(i, now); return { kind: 'head', text: `${names[i]} ${q.num}`, x: q.x, y: q.y - nameSize * 0.8, w: q.w, h: nameSize * 0.95 }; });
      for (let i = 0; i < N; i++) { const s = sticker(i, now); if (s) { const b = stickerBox(i, s); out.push({ kind: 'place', text: s.text, x: b.x, y: b.y, w: b.w, h: b.h + (s.sub ? 58 * K : 0) }); } }
      const g = meas(); g.font = `400 ${ruleSize}px Lilita`; const w = g.measureText(RULE).width; if (RULE) out.push({ kind: 'rule', text: RULE, x: W / 2 - w / 2, y: ruleY - ruleSize * 0.8, w, h: ruleSize });
      return out;
    },
    draw(ctx, { t: now }) {
      for (let i = 0; i < N; i++) { box(ctx, i, now); head(ctx, i, now); }
      for (let i = 0; i < N; i++) {
        const s = sticker(i, now); if (!s) continue; const b = stickerBox(i, s), pop = (0.2 + 0.8 * ease.back(s.age / 0.32)) * (s.beat ? 1 + 0.05 * Math.sin(now * 24) : 1);
        ctx.save(); ctx.globalAlpha = clamp(s.age / 0.08); ctx.translate(b.cx, b.y + b.h / 2); ctx.scale(pop, pop); ctx.translate(-b.cx, -(b.y + b.h / 2));
        extruded(ctx, s.text, b.cx, b.by, { size: stick, color: s.color, depth: 0.06, depthColor: rgba(shade(s.color, -0.62)), outline: 0.13, outlineColor: '#05030a' });
        if (s.sub) { ctx.font = `800 ${44 * K}px Rubik`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round'; ctx.lineWidth = 9 * K; ctx.strokeStyle = 'rgba(5,3,10,0.9)'; ctx.strokeText(s.sub, b.x + 4 * K, b.by + 62 * K); ctx.fillStyle = '#ffffff'; ctx.fillText(s.sub, b.x + 4 * K, b.by + 62 * K); }
        ctx.restore();
      }
      if (RULE) { ctx.save(); ctx.font = `400 ${ruleSize}px Lilita`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round'; ctx.lineWidth = 7 * K; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.strokeText(RULE, W / 2, ruleY); ctx.fillStyle = pal.rule || '#d8cff2'; ctx.fillText(RULE, W / 2, ruleY); ctx.restore(); }
    },
  };
}
