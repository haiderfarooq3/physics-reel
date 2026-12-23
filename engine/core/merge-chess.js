// The chess look of merge-drop (sim.scene: "chess"): the flask stands on a wooden board in a dim club room, an ivory king
// on its left and an ebony king on its right. The ebony king wobbles each time a new flag comes out on top and falls over
// at the climax. Looks only: everything here follows the time and the run, it never changes the run.
import { rgba, shade, mix, clamp, ease, canvas, roundRect } from './gfx.js';

// a turned king: [height, half width] as shares of its height, from the foot to the dome; the cross is drawn on top
const KING = [[0, 0.198], [0.01, 0.212], [0.036, 0.215], [0.056, 0.206], [0.064, 0.172], [0.074, 0.168], [0.1, 0.166], [0.114, 0.15], [0.145, 0.12], [0.2, 0.093], [0.3, 0.073], [0.44, 0.062], [0.56, 0.061], [0.582, 0.07], [0.59, 0.108], [0.606, 0.118], [0.622, 0.11], [0.63, 0.078], [0.646, 0.092], [0.66, 0.09], [0.668, 0.068], [0.69, 0.068], [0.75, 0.083], [0.81, 0.106], [0.846, 0.123], [0.858, 0.12], [0.866, 0.098], [0.884, 0.082], [0.904, 0.05], [0.916, 0.022]];
const halfAt = (a) => { for (let i = 1; i < KING.length; i++) if (a <= KING[i][0]) { const [a0, b0] = KING[i - 1], [a1, b1] = KING[i], k = (a - a0) / (a1 - a0); return b0 + (b1 - b0) * (k * k * (3 - 2 * k)); } return 0; };

// the king as a picture: thin slices, each lit from the upper left like a turned piece of wood
function kingSprite(h, light, mid, dark, rim) {
  const c = canvas(h * 0.5, h * 1.03), x = c.getContext('2d'), m = c.width / 2, base = h * 1.015, step = 1;
  for (let py = 0; py <= h * 0.916; py += step) {
    const a = py / h, w = halfAt(a) * h, lean = clamp((halfAt(a - 0.004) - halfAt(a + 0.004)) * 55, -1, 1); // + = faces up
    const tone = (col) => rgba(lean >= 0 ? shade(col, 0.3 * lean) : shade(col, 0.42 * lean));
    const g = x.createLinearGradient(m - w, 0, m + w, 0); g.addColorStop(0, tone(mix(mid, dark, 0.55))); g.addColorStop(0.26, tone(light)); g.addColorStop(0.5, tone(mid)); g.addColorStop(0.86, tone(dark)); g.addColorStop(1, tone(mix(dark, mid, 0.35)));
    x.fillStyle = g; x.fillRect(m - w, base - py - step, 2 * w, step + 0.8);
  }
  // the cross
  const bar = (x0, y0, w, hh) => { const g = x.createLinearGradient(x0, 0, x0 + w, 0); g.addColorStop(0, rgba(light)); g.addColorStop(1, rgba(dark)); x.fillStyle = g; roundRect(x, x0, y0, w, hh, h * 0.006); x.fill(); };
  bar(m - 0.013 * h, base - h, 0.026 * h, 0.1 * h); bar(m - 0.037 * h, base - 0.976 * h, 0.074 * h, 0.025 * h);
  // the outline, so the steps of the slices don't show and the dark king reads on a dark wall
  x.strokeStyle = rim; x.lineWidth = Math.max(1.5, h * 0.0028); x.lineJoin = 'round';
  for (const s of [-1, 1]) { x.beginPath(); for (let a = 0; a <= 0.916; a += 0.002) x.lineTo(m + s * halfAt(a) * h, base - a * h); x.stroke(); }
  return { c, m, base };
}

export function chessScene({ W, H, K, cx, cy, R, neck, rimY, neckBottom, pal, h1, inside, floatUp, flagCols, levels, ladderY, note = false }) {
  const gold = pal.gold || '#ffd88a', ivory = pal.ivory || '#fff3d8', wood = pal.darkSquare || '#6f4226', maple = pal.lightSquare || '#e2c795', night = pal.night || '#160b10';
  const kh = H * 0.472, footY = H * 0.668, wx = 146 * K, bx = W - 146 * K, TAU = Math.PI * 2;
  let room = null, white = null, black = null;

  function paint() {
    room = canvas(W, H); const x = room.getContext('2d');
    const lamp = x.createRadialGradient(cx, H * 0.27, 0, cx, H * 0.27, W * 0.95); lamp.addColorStop(0, rgba(pal.lamp || '#ff9d5c', 0.3)); lamp.addColorStop(1, rgba(pal.lamp || '#ff9d5c', 0)); x.fillStyle = lamp; x.fillRect(0, 0, W, H);
    // the board: rows of squares that get smaller toward the back edge
    const yH = H * 0.531, deep = H - yH + 4 * K, yAt = (k) => yH + deep / (1 + 0.33 * k), xAt = (i, k) => cx + (i * 292 * K) / (1 + 0.33 * k), far = 12;
    for (let k = far - 1; k >= 0; k--) for (let i = -14; i < 14; i++) {
      const c = (i + k) & 1 ? wood : maple; x.fillStyle = rgba(shade(c, 0.12 * h1(i * 7 + k * 31 + 5) - 0.09));
      x.beginPath(); x.moveTo(xAt(i, k), yAt(k) + 1); x.lineTo(xAt(i + 1, k) + 1, yAt(k) + 1); x.lineTo(xAt(i + 1, k + 1) + 1, yAt(k + 1)); x.lineTo(xAt(i, k + 1), yAt(k + 1)); x.closePath(); x.fill();
    }
    x.fillStyle = rgba(shade(wood, -0.45)); x.fillRect(0, yAt(far) - 9 * K, W, 10 * K); x.fillStyle = rgba(gold, 0.35); x.fillRect(0, yAt(far) - 10 * K, W, 2 * K);
    // the light falls off to the back and to the front
    const f = x.createLinearGradient(0, yAt(far) - 10 * K, 0, H); f.addColorStop(0, rgba(night, 0.8)); f.addColorStop(0.18, rgba(night, 0.42)); f.addColorStop(0.45, rgba(night, 0.36)); f.addColorStop(1, rgba(night, 0.72)); x.fillStyle = f; x.fillRect(0, yAt(far) - 10 * K, W, H);
    // shadows under the kings and the flask
    const shadow = (sx, sy, rx, ry, a) => { x.save(); x.translate(sx, sy); x.scale(rx, ry); const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(0.6, `rgba(0,0,0,${a * 0.75})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, TAU); x.fill(); x.restore(); };
    shadow(wx + 26 * K, footY, 270 * K, 44 * K, 0.75); shadow(cx, cy + R + 2 * K, 330 * K, 46 * K, 0.8);
    white = kingSprite(kh, '#fffaf0', pal.ivoryMid || '#e8d5ab', pal.ivoryDark || '#8d6f45', 'rgba(255,250,235,0.55)');
    black = kingSprite(kh, '#a88a78', pal.ebony || '#3d2a26', '#0f0807', 'rgba(255,216,160,0.6)');
  }
  const put = (ctx, s, x, a, px) => { ctx.save(); ctx.translate(x + px, footY); ctx.rotate(a); ctx.drawImage(s.c, -s.m - px, -s.base); ctx.restore(); };

  return {
    draw(ctx, now, { climax, firstAt }) {
      if (!room) paint();
      const since = climax != null ? now - climax : -1, up = floatUp(now);
      ctx.drawImage(room, 0, 0);
      put(ctx, white, wx, 0, 0);
      // the ebony king: a wobble for every new flag on top, then the fall
      let a = 0; for (let l = 4; l < levels; l++) { const u = now - firstAt[l]; if (u > 0 && u < 2) a += 0.062 * Math.exp(-3.6 * u) * Math.sin(17 * u); }
      const s = since - 0.2, fall = s > 0 ? (s < 0.8 ? Math.pow(s / 0.8, 2.3) : 1 - 0.05 * Math.exp(-5 * (s - 0.8)) * Math.abs(Math.sin(13 * (s - 0.8)))) : 0;
      put(ctx, black, bx, s > 0 ? 1.42 * fall : a, s > 0 ? 0.2 * kh : 0);
      // squares in the winner's colours and ivory, thrown out of the neck
      if (since >= 0) {
        const cs = [...(flagCols[levels - 1] || []), ivory, gold];
        for (let j = 0; j < 230; j++) { const age = since - 0.02 - Math.pow(h1(j + 900), 1.5) * 3.2; if (age <= 0 || age > 2.6) continue; const vx = (h1(j + 1300) - 0.5) * 900 * K, vy = -(560 + 560 * h1(j + 1700)) * K, q = (7 + 9 * h1(j + 2100)) * K; ctx.save(); ctx.translate(cx + (h1(j + 2500) - 0.5) * 1.6 * neck + vx * age, rimY + vy * age + 0.5 * 900 * K * age * age); ctx.rotate(j + age * (h1(j + 2900) - 0.5) * 9); ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(age * 5 + j))); ctx.fillStyle = rgba(cs[j % cs.length], clamp((2.6 - age) * 3)); ctx.fillRect(-q, -q, 2 * q, 2 * q); ctx.restore(); }
      }
      // the wooden ring the flask stands on
      ctx.save(); ctx.fillStyle = rgba(shade(wood, -0.35)); ctx.beginPath(); ctx.ellipse(cx, cy + R - 4 * K, 190 * K, 22 * K, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = rgba(gold, 0.55); ctx.lineWidth = 3 * K; ctx.stroke(); ctx.restore();
      // the inside of the flask: dark glass, a little lamp light at the top, rays behind the last flag
      ctx.save(); inside(ctx);
      ctx.fillStyle = rgba(pal.chamber || '#1a0e14', 0.9); ctx.fillRect(cx - R, rimY, 2 * R, cy + R - rimY);
      const g = ctx.createRadialGradient(cx, neckBottom, 0, cx, neckBottom, R * 1.5); g.addColorStop(0, rgba(gold, 0.17 + 0.16 * up)); g.addColorStop(1, rgba(gold, 0)); ctx.fillStyle = g; ctx.fillRect(cx - R, rimY, 2 * R, 2 * R + neckBottom - rimY);
      if (up > 0) { ctx.translate(cx, cy + 26 * K); ctx.rotate(now * 0.22); ctx.fillStyle = rgba(gold, 0.15 * up); for (let q = 0; q < 14; q++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R * 1.5, (q / 14) * TAU, ((q + 0.5) / 14) * TAU); ctx.closePath(); ctx.fill(); } }
      ctx.restore();
      // the score board the ranking is written on
      const py = ladderY - (note ? 80 : 84) * K; ctx.save(); roundRect(ctx, cx - 436 * K, py, 872 * K, (note ? 202 : 186) * K, 20 * K); ctx.fillStyle = rgba(night, 0.84); ctx.fill(); ctx.strokeStyle = rgba(gold, 0.45); ctx.lineWidth = 2.5 * K; ctx.stroke(); ctx.restore();
    },
  };
}

// the ring of a merge as the edge of a chess board: two rows of squares round the ball, the new flag's colours against
// ivory, and loose squares that fly out and fall
export function boardRing(ctx, p, now, { K, levels, colors, ivory = '#fff3d8', h1 }) {
  const dark = colors.filter((c) => { const v = parseInt(c.slice(1), 16); return ((v >> 16) + ((v >> 8) & 255) + (v & 255)) / 3 < 225; }); if (dark.length) colors = dark; // white next to ivory would melt into one ring
  const age = now - p.t0, life = 0.5 + 0.09 * p.l, k = age / life; if (k < 0 || k >= 1) return;
  const TAU = Math.PI * 2, big = (p.l - 1) / (levels - 1), seg = 12 + 2 * p.l, w = p.r * 0.14 * Math.pow(1 - k, 0.8), r0 = p.r * (1.02 + (0.24 + 0.2 * big) * ease.out(k)), turn = (p.n % 2 ? 1 : -1) * 0.5 * ease.out(k);
  ctx.save(); ctx.globalAlpha = clamp(1.5 * (1 - k)); ctx.lineCap = 'butt';
  for (let row = 0; row < 2; row++) for (let q = 0; q < seg; q++) { const a = (q / seg) * TAU + turn; ctx.strokeStyle = rgba((q + row) % 2 ? colors[(q >> 1) % colors.length] : ivory); ctx.lineWidth = w; ctx.beginPath(); ctx.arc(p.x, p.y, r0 + (row + 0.5) * w, a, a + TAU / seg + 0.004); ctx.stroke(); }
  const n = 5 + 3 * p.l;
  for (let j = 0; j < n; j++) {
    const a = ((j + h1(p.n * 13 + j)) / n) * TAU, v = p.r * (1.2 + 1.4 * h1(p.n * 7 + j * 3)) + 90 * K, q = (3.5 + 1.15 * p.l) * K * (0.6 + 0.7 * h1(p.n * 5 + j * 11)) * (1 - 0.6 * k);
    ctx.save(); ctx.translate(p.x + Math.cos(a) * (p.r + v * age), p.y + Math.sin(a) * (p.r + v * age) - 110 * K * age + 450 * K * age * age); ctx.rotate(j + age * 7 * (h1(j + p.n) - 0.5)); ctx.fillStyle = rgba(j % 3 ? colors[j % colors.length] : ivory); ctx.fillRect(-q, -q, 2 * q, 2 * q); ctx.restore();
  }
  ctx.restore();
}
