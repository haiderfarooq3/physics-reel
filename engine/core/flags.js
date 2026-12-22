// Country flags drawn in code, for flag balls (merge-drop with "flags"). Each flag is drawn in a square
// [-1, 1] x [-1, 1] (y down), squeezed from its real ratio the way flag balls usually are, then clipped to the
// ball. Designs are simplified: countries that have a civil flag without the coat of arms use it (Spain, Peru,
// Bolivia), and emblems are reduced to simple shapes (Brazil's globe, the suns of Argentina and Uruguay,
// Paraguay's seal, Mexico's coat of arms). Canada's maple leaf and Australia's Union Jack and stars follow the official constructions.
// National flags are public domain; no image files are used.

const H3 = (ctx, a, b, c) => { ctx.fillStyle = a; ctx.fillRect(-1, -1, 2, 2); ctx.fillStyle = b; ctx.fillRect(-1, -1 / 3, 2, 4 / 3); ctx.fillStyle = c; ctx.fillRect(-1, 1 / 3, 2, 2 / 3); };
const V3 = (ctx, a, b, c) => { ctx.fillStyle = a; ctx.fillRect(-1, -1, 2, 2); ctx.fillStyle = b; ctx.fillRect(-1 / 3, -1, 4 / 3, 2); ctx.fillStyle = c; ctx.fillRect(1 / 3, -1, 2 / 3, 2); };

export function star(ctx, x, y, R, rot = -Math.PI / 2, inner = 0.382) {
  ctx.beginPath();
  for (let k = 0; k < 10; k++) { const a = rot + (k * Math.PI) / 5, rr = k % 2 ? R * inner : R; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill();
}

// a sun with alternating long and short rays (Argentina, Uruguay)
function sun(ctx, x, y, r, col, edge) {
  ctx.fillStyle = col; ctx.beginPath();
  for (let k = 0; k < 32; k++) { const a = (k * Math.PI) / 16, rr = k % 2 ? r * 1.2 : r * 1.8; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill();
  if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = r * 0.1; ctx.stroke(); }
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); if (edge) ctx.stroke();
}

const disc = (ctx, x, y, r, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };

// a star with n points (outer radius R, inner radius R * inner), the first point straight up (Australia's stars)
function nstar(ctx, x, y, R, n, inner) {
  ctx.beginPath();
  for (let k = 0; k < 2 * n; k++) { const a = -Math.PI / 2 + (k * Math.PI) / n, rr = k % 2 ? R * inner : R; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill();
}

// the Union Jack in a w x h box at (x, y), from the usual 60 x 30 construction: a white saltire with a
// counterchanged red one inside it, then the red cross with its white edge
function unionJack(ctx, x, y, w, h) {
  ctx.save(); ctx.translate(x, y); ctx.scale(w / 60, h / 30);
  ctx.beginPath(); ctx.rect(0, 0, 60, 30); ctx.clip();
  ctx.fillStyle = '#012169'; ctx.fillRect(0, 0, 60, 30);
  const diagonals = () => { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(60, 30); ctx.moveTo(60, 0); ctx.lineTo(0, 30); };
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6; diagonals(); ctx.stroke();
  ctx.save(); ctx.beginPath();
  for (const [b, c] of [[[60, 15], [60, 30]], [[30, 30], [0, 30]], [[0, 15], [0, 0]], [[30, 0], [60, 0]]]) { ctx.moveTo(30, 15); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.closePath(); }
  ctx.clip(); ctx.strokeStyle = '#c8102e'; ctx.lineWidth = 4; diagonals(); ctx.stroke(); ctx.restore();
  ctx.fillStyle = '#ffffff'; ctx.fillRect(25, 0, 10, 30); ctx.fillRect(0, 10, 60, 10);
  ctx.fillStyle = '#c8102e'; ctx.fillRect(27, 0, 6, 30); ctx.fillRect(0, 12, 60, 6);
  ctx.restore();
}

// Canada's maple leaf (11 points) in the flag's own 9600 x 4800 units, the leaf centred on x = 4800
const MAPLE_LEAF = 'm4890 4430-45-863a95 95 0 0 1 111-98l859 151-116-320a65 65 0 0 1 20-73l941-762-212-99a65 65 0 0 1-34-79l186-572-542 115a65 65 0 0 1-73-38l-105-247-423 454a65 65 0 0 1-111-57l204-1052-327 189a65 65 0 0 1-91-27l-332-652-332 652a65 65 0 0 1-91 27l-327-189 204 1052a65 65 0 0 1-111 57l-423-454-105 247a65 65 0 0 1-73 38l-542-115 186 572a65 65 0 0 1-34 79l-212 99 941 762a65 65 0 0 1 20 73l-116 320 859-151a95 95 0 0 1 111 98l-45 863z';
let mapleLeaf = null; // a Path2D, made on first use (drawing only happens in the browser)

export const FLAGS = {
  ARG: { name: 'Argentina', draw(ctx) { H3(ctx, '#74acdf', '#ffffff', '#74acdf'); sun(ctx, 0, 0, 0.12, '#f6b40e', '#85340a'); } },
  AUS: {
    name: 'Australia',
    draw(ctx) {
      ctx.fillStyle = '#012169'; ctx.fillRect(-1, -1, 2, 2);
      unionJack(ctx, -1, -1, 1, 1);
      ctx.fillStyle = '#ffffff';
      nstar(ctx, -0.5, 0.5, 0.28, 7, 4 / 9); // the Commonwealth Star, under the Union Jack
      // the Southern Cross on the fly: Gamma (top), Beta (left), Delta (right), Alpha (bottom), small Epsilon
      for (const [x, y] of [[0.5, -0.667], [0.25, -0.125], [0.722, -0.258], [0.5, 0.667]]) nstar(ctx, x, y, 0.14, 7, 4 / 9);
      nstar(ctx, 0.6, 0.083, 0.08, 5, 4 / 9);
    },
  },
  BAN: { name: 'Bangladesh', draw(ctx) { ctx.fillStyle = '#006a4e'; ctx.fillRect(-1, -1, 2, 2); disc(ctx, -0.1, 0, 0.52, '#f42a41'); } },
  BOL: { name: 'Bolivia', draw(ctx) { H3(ctx, '#d52b1e', '#f9e300', '#007934'); } },
  BRA: {
    name: 'Brazil',
    draw(ctx) {
      ctx.fillStyle = '#009c3b'; ctx.fillRect(-1, -1, 2, 2);
      ctx.fillStyle = '#ffdf00'; ctx.beginPath(); ctx.moveTo(-0.86, 0); ctx.lineTo(0, -0.8); ctx.lineTo(0.86, 0); ctx.lineTo(0, 0.8); ctx.closePath(); ctx.fill();
      disc(ctx, 0, 0, 0.42, '#002776');
      ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 0.42, 0, Math.PI * 2); ctx.clip();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.09; ctx.beginPath(); ctx.arc(0.23, 1.4, 1.47, -2.3, -1.2); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      for (const [x, y, s] of [[-0.2, 0.2, 0.035], [0.04, 0.26, 0.032], [0.2, 0.14, 0.03], [-0.04, 0.12, 0.024], [0.13, 0.32, 0.024], [-0.27, 0.06, 0.022], [0.29, 0.24, 0.02], [-0.1, 0.33, 0.02]]) { ctx.beginPath(); ctx.arc(x, y, s, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    },
  },
  CAN: {
    name: 'Canada',
    draw(ctx) {
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-1, -1, 2, 2);
      ctx.fillStyle = '#d52b1e'; ctx.fillRect(-1, -1, 0.5, 2); ctx.fillRect(0.5, -1, 0.5, 2);
      if (!mapleLeaf && typeof Path2D !== 'undefined') mapleLeaf = new Path2D(MAPLE_LEAF);
      if (mapleLeaf) { ctx.save(); ctx.scale(1 / 4800, 1 / 4800); ctx.translate(-4800, -2415); ctx.fill(mapleLeaf); ctx.restore(); }
    },
  },
  CHI: { name: 'Chile', draw(ctx) { ctx.fillStyle = '#d52b1e'; ctx.fillRect(-1, -1, 2, 2); ctx.fillStyle = '#ffffff'; ctx.fillRect(-1, -1, 2, 1); ctx.fillStyle = '#0039a6'; ctx.fillRect(-1, -1, 0.667, 1); ctx.fillStyle = '#ffffff'; star(ctx, -0.64, -0.46, 0.22); } },
  CHN: {
    name: 'China',
    draw(ctx) {
      ctx.fillStyle = '#ee1c25'; ctx.fillRect(-1, -1, 2, 2); ctx.fillStyle = '#ffde00';
      star(ctx, -0.56, -0.44, 0.3);
      for (const [x, y] of [[-0.16, -0.78], [0.0, -0.56], [0.0, -0.27], [-0.16, -0.06]]) star(ctx, x, y, 0.1, Math.atan2(-0.44 - y, -0.56 - x));
    },
  },
  DEN: {
    name: 'Denmark',
    draw(ctx) { ctx.fillStyle = '#c8102e'; ctx.fillRect(-1, -1, 2, 2); ctx.fillStyle = '#ffffff'; ctx.fillRect(-0.35, -1, 0.22, 2); ctx.fillRect(-1, -0.14, 2, 0.28); },
  },
  GRE: {
    name: 'Greece',
    draw(ctx) {
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-1, -1, 2, 2); ctx.fillStyle = '#0d5eaf';
      for (let i = 0; i < 9; i += 2) ctx.fillRect(-1, -1 + (i * 2) / 9, 2, 2 / 9);
      ctx.fillRect(-1, -1, 0.74, 10 / 9);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-0.704, -1, 0.148, 10 / 9); ctx.fillRect(-1, -1 + 4 / 9, 0.74, 2 / 9);
    },
  },
  NED: { name: 'Netherlands', draw(ctx) { H3(ctx, '#ae1c28', '#ffffff', '#21468b'); } },
  POR: {
    name: 'Portugal',
    draw(ctx) {
      ctx.fillStyle = '#da291c'; ctx.fillRect(-1, -1, 2, 2); ctx.fillStyle = '#046a38'; ctx.fillRect(-1, -1, 0.8, 2);
      // the armillary sphere as a yellow ring with two bands, and the shield on top of it
      ctx.strokeStyle = '#ffe000'; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.arc(-0.2, 0, 0.3, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 0.03; ctx.beginPath(); ctx.ellipse(-0.2, 0, 0.3, 0.1, 0.35, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.ellipse(-0.2, 0, 0.3, 0.1, -0.35, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#da291c'; ctx.beginPath(); ctx.moveTo(-0.36, -0.2); ctx.lineTo(-0.04, -0.2); ctx.lineTo(-0.04, 0.06); ctx.quadraticCurveTo(-0.04, 0.2, -0.2, 0.24); ctx.quadraticCurveTo(-0.36, 0.2, -0.36, 0.06); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(-0.3, -0.14); ctx.lineTo(-0.1, -0.14); ctx.lineTo(-0.1, 0.05); ctx.quadraticCurveTo(-0.1, 0.14, -0.2, 0.17); ctx.quadraticCurveTo(-0.3, 0.14, -0.3, 0.05); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#003399'; for (const [x, y] of [[-0.2, -0.08], [-0.2, 0.0], [-0.2, 0.08], [-0.26, 0.0], [-0.14, 0.0]]) { ctx.beginPath(); ctx.arc(x, y, 0.025, 0, Math.PI * 2); ctx.fill(); }
    },
  },
  COL: { name: 'Colombia', draw(ctx) { ctx.fillStyle = '#ce1126'; ctx.fillRect(-1, -1, 2, 2); ctx.fillStyle = '#003893'; ctx.fillRect(-1, -1, 2, 1.5); ctx.fillStyle = '#fcd116'; ctx.fillRect(-1, -1, 2, 1); } },
  ENG: { name: 'England', draw(ctx) { ctx.fillStyle = '#ffffff'; ctx.fillRect(-1, -1, 2, 2); ctx.fillStyle = '#ce1124'; ctx.fillRect(-0.2, -1, 0.4, 2); ctx.fillRect(-1, -0.2, 2, 0.4); } },
  ESP: { name: 'Spain', draw(ctx) { ctx.fillStyle = '#aa151b'; ctx.fillRect(-1, -1, 2, 2); ctx.fillStyle = '#f1bf00'; ctx.fillRect(-1, -0.5, 2, 1); } },
  FIN: {
    name: 'Finland',
    // 18 x 11: white 5, blue 3, white 10 across; 4, 3, 4 down (squeezed like the other crosses)
    draw(ctx) {
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-1, -1, 2, 2);
      ctx.fillStyle = '#002f6c'; ctx.fillRect(-1 + 10 / 18, -1, 6 / 18, 2); ctx.fillRect(-1, -1 + 8 / 11, 2, 6 / 11);
    },
  },
  FRA: { name: 'France', draw(ctx) { V3(ctx, '#002395', '#ffffff', '#ed2939'); } },
  // the whole Union Jack, squeezed into the square like the striped flags
  GBR: { name: 'Great Britain', draw(ctx) { unionJack(ctx, -1, -1, 2, 2); } },
  GER: { name: 'Germany', draw(ctx) { H3(ctx, '#000000', '#dd0000', '#ffce00'); } },
  IDN: { name: 'Indonesia', draw(ctx) { ctx.fillStyle = '#ffffff'; ctx.fillRect(-1, -1, 2, 2); ctx.fillStyle = '#ce1126'; ctx.fillRect(-1, -1, 2, 1); } },
  IND: {
    name: 'India',
    draw(ctx) {
      H3(ctx, '#ff9933', '#ffffff', '#138808');
      ctx.strokeStyle = '#000080'; ctx.lineWidth = 0.035; ctx.beginPath(); ctx.arc(0, 0, 0.25, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 0.014; ctx.beginPath(); for (let k = 0; k < 24; k++) { const a = (k * Math.PI) / 12; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 0.25, Math.sin(a) * 0.25); } ctx.stroke();
      disc(ctx, 0, 0, 0.05, '#000080');
    },
  },
  ITA: { name: 'Italy', draw(ctx) { V3(ctx, '#009246', '#f1f2f1', '#ce2b37'); } },
  // Japan: the red disc is 3/5 of the height across, in the centre (an emblem, so it stays round)
  JPN: { name: 'Japan', draw(ctx) { ctx.fillStyle = '#ffffff'; ctx.fillRect(-1, -1, 2, 2); disc(ctx, 0, 0, 0.6, '#bc002d'); } },
  MEX: {
    name: 'Mexico',
    draw(ctx) {
      V3(ctx, '#006847', '#ffffff', '#ce1126');
      // the coat of arms reduced to simple shapes (so it never reads as Italy's plain white band): the oak and
      // laurel wreath, the lake and rock, the cactus, and the brown eagle on it with its wings up and the snake
      const oval = (x, y, rx, ry, rot, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); ctx.fill(); };
      ctx.save(); ctx.lineCap = 'round';
      ctx.strokeStyle = '#2e7d32'; ctx.lineWidth = 0.045;
      ctx.beginPath(); ctx.arc(0, -0.03, 0.27, Math.PI * 0.1, Math.PI * 0.46); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -0.03, 0.27, Math.PI * 0.54, Math.PI * 0.9); ctx.stroke();
      oval(0, 0.215, 0.11, 0.032, 0, '#4f86b8');
      oval(0, 0.135, 0.058, 0.075, 0, '#4c8c2b'); oval(-0.075, 0.085, 0.042, 0.056, -0.55, '#4c8c2b'); oval(0.078, 0.09, 0.042, 0.056, 0.55, '#4c8c2b');
      ctx.fillStyle = '#5e3714'; ctx.beginPath(); ctx.moveTo(-0.01, -0.09); ctx.lineTo(0.05, -0.27); ctx.lineTo(0.2, -0.22); ctx.lineTo(0.17, -0.07); ctx.lineTo(0.08, 0.0); ctx.closePath(); ctx.fill();
      oval(0.015, -0.04, 0.078, 0.112, -0.35, '#7b4a1e');
      ctx.fillStyle = '#7b4a1e'; ctx.beginPath(); ctx.moveTo(0.05, 0.03); ctx.lineTo(0.12, 0.08); ctx.lineTo(0.06, 0.09); ctx.closePath(); ctx.fill();
      disc(ctx, -0.07, -0.14, 0.045, '#7b4a1e');
      ctx.fillStyle = '#e0a526'; ctx.beginPath(); ctx.moveTo(-0.105, -0.155); ctx.lineTo(-0.15, -0.13); ctx.lineTo(-0.105, -0.12); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#3f8a2a'; ctx.lineWidth = 0.02; ctx.beginPath(); ctx.moveTo(-0.14, -0.125); ctx.bezierCurveTo(-0.2, -0.06, -0.08, -0.04, -0.13, 0.03); ctx.stroke();
      ctx.restore();
    },
  },
  NGA: { name: 'Nigeria', draw(ctx) { V3(ctx, '#008751', '#ffffff', '#008751'); } },
  NOR: {
    name: 'Norway',
    // 22 x 16: red 6, white 1, blue 2, white 1, red 12 across; 6, 1, 2, 1, 6 down (squeezed like the other crosses)
    draw(ctx) {
      ctx.fillStyle = '#ba0c2f'; ctx.fillRect(-1, -1, 2, 2);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-1 + 12 / 22, -1, 8 / 22, 2); ctx.fillRect(-1, -0.25, 2, 0.5);
      ctx.fillStyle = '#00205b'; ctx.fillRect(-1 + 14 / 22, -1, 4 / 22, 2); ctx.fillRect(-1, -0.125, 2, 0.25);
    },
  },
  PAK: {
    name: 'Pakistan',
    draw(ctx) {
      ctx.fillStyle = '#01411c'; ctx.fillRect(-1, -1, 2, 2); ctx.fillStyle = '#ffffff'; ctx.fillRect(-1, -1, 0.5, 2);
      // the crescent opens toward the upper right, with the star in the opening
      disc(ctx, 0.22, 0.04, 0.5, '#ffffff'); disc(ctx, 0.34, -0.08, 0.44, '#01411c');
      ctx.fillStyle = '#ffffff'; star(ctx, 0.5, -0.28, 0.14, -Math.PI / 2 + 0.6);
    },
  },
  PAR: {
    name: 'Paraguay',
    draw(ctx) {
      H3(ctx, '#d52b1e', '#ffffff', '#0038a8');
      ctx.strokeStyle = '#2f7d32'; ctx.lineWidth = 0.035; ctx.beginPath(); ctx.arc(0, 0, 0.15, Math.PI * 0.55, Math.PI * 1.45); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 0.15, -Math.PI * 0.45, Math.PI * 0.45); ctx.stroke();
      ctx.strokeStyle = '#1a1a1a'; ctx.lineWidth = 0.02; ctx.beginPath(); ctx.arc(0, 0, 0.22, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#f9d616'; star(ctx, 0, 0, 0.08);
    },
  },
  PER: { name: 'Peru', draw(ctx) { V3(ctx, '#d91023', '#ffffff', '#d91023'); } },
  RUS: { name: 'Russia', draw(ctx) { H3(ctx, '#ffffff', '#0039a6', '#d52b1e'); } },
  SUI: {
    name: 'Switzerland',
    // a square flag: the white cross is 20/32 across, its arms 6/32 wide (each arm 1/6 longer than it is wide)
    draw(ctx) {
      ctx.fillStyle = '#da291c'; ctx.fillRect(-1, -1, 2, 2);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-0.1875, -0.625, 0.375, 1.25); ctx.fillRect(-0.625, -0.1875, 1.25, 0.375);
    },
  },
  SWE: {
    name: 'Sweden',
    // 16 x 10: blue 5, yellow 2, blue 9 across; 4, 2, 4 down (squeezed like the other crosses)
    draw(ctx) {
      ctx.fillStyle = '#006aa7'; ctx.fillRect(-1, -1, 2, 2);
      ctx.fillStyle = '#fecc02'; ctx.fillRect(-1 + 10 / 16, -1, 4 / 16, 2); ctx.fillRect(-1, -0.2, 2, 0.4);
    },
  },
  URU: {
    name: 'Uruguay',
    draw(ctx) {
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-1, -1, 2, 2); ctx.fillStyle = '#0038a8';
      for (let i = 1; i < 9; i += 2) ctx.fillRect(-1, -1 + (i * 2) / 9, 2, 2 / 9);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-1, -1, 0.74, 10 / 9);
      sun(ctx, -0.6, -0.44, 0.12, '#fcd116', '#7b3f00');
    },
  },
  USA: {
    name: 'United States',
    draw(ctx) {
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-1, -1, 2, 2); ctx.fillStyle = '#b22234';
      for (let i = 0; i < 13; i += 2) ctx.fillRect(-1, -1 + (i * 2) / 13, 2, 2 / 13);
      ctx.fillStyle = '#3c3b6e'; ctx.fillRect(-1, -1, 0.84, 14 / 13);
      ctx.fillStyle = '#ffffff';
      for (let row = 0; row < 9; row++) { const odd = row % 2, cols = odd ? 5 : 6; for (let c = 0; c < cols; c++) { const x = -1 + 0.84 * ((c * 2 + 1 + odd) / 12), y = -1 + (14 / 13) * ((row + 1) / 10); ctx.beginPath(); ctx.arc(x, y, 0.028, 0, Math.PI * 2); ctx.fill(); } }
    },
  },
};

// one flag ball: the flag clipped to a circle, a soft light from the upper left, a darker edge and a light rim
// so dark flags still read on a dark background
// Club balls (merge-drop with "clubs"): a football club's colours drawn as a shirt pattern on the ball. No crest,
// badge, logo or sponsor, only the colours and the club's name as text (see merge-drop). spec = { colors: [main,
// second], pattern: 'plain' | 'stripes' | 'pinstripes' | 'hoops' | 'band' | 'halves' | 'sash', n: stripe count,
// w: band half-width }. Returns an object drawFlagBall can draw like a flag.
export function clubBall(spec = {}) {
  const cs = Array.isArray(spec.colors) && spec.colors.length ? spec.colors : ['#888888'];
  const a = cs[0], b = cs[1] || '#ffffff', pat = spec.pattern || 'plain';
  return {
    name: spec.name || '',
    draw(ctx) {
      ctx.fillStyle = a; ctx.fillRect(-1, -1, 2, 2); ctx.fillStyle = b;
      if (pat === 'stripes') { const k = spec.n ?? 5, w = 2 / k; for (let i = 1; i < k; i += 2) ctx.fillRect(-1 + i * w, -1, w, 2); }
      else if (pat === 'pinstripes') { const k = spec.n ?? 8, w = 2 / k, pw = w * (spec.w ?? 0.2); for (let i = 1; i < k; i++) ctx.fillRect(-1 + i * w - pw / 2, -1, pw, 2); }
      else if (pat === 'hoops') { const k = spec.n ?? 5, w = 2 / k; for (let i = 1; i < k; i += 2) ctx.fillRect(-1, -1 + i * w, 2, w); }
      else if (pat === 'band') { const w = spec.w ?? 0.36; ctx.fillRect(-w, -1, 2 * w, 2); }
      else if (pat === 'halves') ctx.fillRect(0, -1, 1, 2);
      else if (pat === 'sash') { const w = spec.w ?? 0.28; ctx.save(); ctx.rotate(Math.PI / 4); ctx.fillRect(-2, -w, 4, 2 * w); ctx.restore(); }
    },
  };
}

export function drawFlagBall(ctx, code, x, y, r, { rim = 'rgba(255,255,255,0.9)', alpha = 1 } = {}) {
  const f = code && typeof code === 'object' ? code : FLAGS[code];
  ctx.save(); ctx.translate(x, y); if (alpha < 1) ctx.globalAlpha *= alpha;
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.clip();
  ctx.save(); ctx.scale(r, r);
  if (f) f.draw(ctx); else { ctx.fillStyle = '#777777'; ctx.fillRect(-1, -1, 2, 2); }
  ctx.restore();
  const g = ctx.createRadialGradient(-r * 0.38, -r * 0.42, r * 0.04, 0, 0, r);
  g.addColorStop(0, 'rgba(255,255,255,0.38)'); g.addColorStop(0.4, 'rgba(255,255,255,0.06)'); g.addColorStop(0.78, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = g; ctx.fillRect(-r, -r, 2 * r, 2 * r);
  ctx.restore();
  ctx.lineWidth = Math.max(2, r * 0.055); ctx.strokeStyle = rim; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}
