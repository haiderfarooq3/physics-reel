// Country flags drawn in code, for flag balls (merge-drop with "flags"). Each flag is drawn in a square
// [-1, 1] x [-1, 1] (y down), squeezed from its real ratio the way flag balls usually are, then clipped to the
// ball. Designs are simplified: countries that have a civil flag without the coat of arms use it (Spain, Peru,
// Bolivia), and emblems are reduced to simple shapes (Brazil's globe, the suns of Argentina and Uruguay,
// Paraguay's seal, the coats of arms of Mexico, Ecuador and Serbia). Canada's maple leaf, Papua New Guinea's bird and Australia's Union Jack and stars follow the official constructions.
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

// Papua New Guinea's bird of paradise in the flag's own 768 x 576 units (the public domain drawing on Wikimedia Commons)
const BIRD_OF_PARADISE = 'M475.48467 167.35351c-5.67222 7.32645-19.095-7.36966-35.175-7.70533-16.08-.33567-27.47067 15.40966-32.16 20.77033-4.68933 5.36067-19.76433 33.49967-19.42967 36.51467.33467 3.015 9.38067-8.37467 12.73034-10.38467.33466 4.02-3.68534 8.71034-2.68034 10.05 1.005 1.33967 11.72433-8.04 15.40967-8.37466 1.005 2.68033-2.01 5.35966-1.005 9.37966 1.34067 1.33967 7.37067-6.70033 11.39067-8.37466.66933 3.015-3.68534 8.71033-1.34067 12.39466 1.67533.33467 11.72433-11.38966 15.075-12.73033 3.35067-1.34067-1.67534 11.055 0 12.06 3.015-2.01 12.39567-12.73034 15.41067-14.07 3.015-1.33967-.33467 13.73533 1.005 13.73533 3.68433-2.68033 13.065-15.40966 14.07-17.41966 1.005-2.01-1.005 19.42966 9.37966 30.82033 10.38467 11.39067 26.13101 24.45467 27.80534 24.45467 2.01-3.68534-.66933-11.38967 1.005-11.055 4.68933 5.025 13.39966 12.39466 15.40966 12.39466s-1.34067-8.04 1.33967-8.04c5.36067 5.025 20.77033 24.79034 50.92033 33.83534-2.01-5.69534-6.36567-10.72034-6.70033-13.39967 2.01.33467 9.046 3.68534 10.38567 3.34967 1.33966-.33567-14.74034-20.1-13.73534-22.78034 3.68534-.33466 5.36067 2.01 6.70034.33467-1.67534-2.67933-15.74534-18.42467-15.74534-22.11 0-3.68534 4.35567.67033 5.69534 0 1.33966-.67034-5.35967-14.74034-4.02-16.41467 1.33966-1.67433 16.07899 9.045 19.76433 9.045 3.68533 0 1.005-13.065 2.68033-13.73533 1.67534-.67034 14.07101 7.035 16.75034 7.035 2.67933 0 2.34466-5.69534 3.34966-5.025 1.005.67033 30.15 29.81533 20.1 63.98533-10.05 24.45567-30.14899 37.52067-59.62966 26.80034 1.67433 2.68033 17.41966 15.74533 34.50466 11.055 17.085-4.69034 37.85433-18.09 35.50967-51.58967-2.34467-33.49966-13.40067-38.19-15.075-43.215-1.67433-5.025 2.68134 1.33967 6.36567 2.68034 3.68433 1.34067-.67034-7.03601-1.67534-10.72134-1.005-3.68534 11.055 7.70533 14.07 8.71033 3.015 1.005-7.035-27.46966-10.05-29.47966-3.015-2.01 3.015.66933 5.025 1.33966 2.01.67034-18.42567-31.155-22.78033-31.155-4.35467 0 3.68433-1.67533 6.03-1.67533s-23.44866-20.77034-27.80433-20.77034 9.37866-5.36067 10.71933-5.69533c2.34567.33466-29.81433-17.085-58.62467.33466-1.67533-1.33866 13.56851-11.89116 14.07-16.41366.16784-1.17283-5.02399-3.68533-5.35966-5.025-.33567-1.33966 8.04-5.35965 8.37466-8.37465-2.01-2.68033-5.69533-1.67534-7.70533-2.34466-.5015-2.512504 7.036-8.710339 6.36567-11.389669-.5025-1.5075-6.03101-2.01-7.37067-1.005-1.33967 1.005 3.5185-7.035 2.68033-9.379665-.66933-1.005-3.34966-.334665-6.03.334665-1.67533-.334665 8.71034-14.740335 6.70034-16.750335-2.01-2.01-30.15101 14.73933-40.53567 33.499665-10.38467 18.760319-2.34366 33.835319-3.68433 40.199989-1.34067 6.36466-3.01601 12.73033-7.37067 12.73033-4.35467 0-14.40366-6.70033-17.75433-10.05-3.35067-3.34966-4.02-5.69533-8.71034-7.035-4.69033-1.33966-15.40966 2.68034-19.42966 3.015-4.02.33467-19.76534-3.015-20.77034-2.01-1.005 1.005 15.40967 7.035 19.095 9.045 3.68534 2.01 4.02101 4.69034 6.70034 6.36467 2.67933 1.67433 27.80433 9.045 19.76433 19.42966zm98.15533 47.235c8.04 8.04 62.31 44.22 62.31 88.44s-39.53067 42.88134-50.92033 41.54067C597.76 355.28851 646 353.27851 646 303.02851c0-44.22-62.31-88.44-70.35-92.46-8.04-4.02-10.05-4.02-2.01 4.02z';
let birdOfParadise = null;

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
  PNG: {
    name: 'Papua New Guinea',
    // red over black, split from the top left corner to the bottom right one; the bird and the stars keep their shape
    draw(ctx) {
      ctx.fillStyle = '#000000'; ctx.fillRect(-1, -1, 2, 2);
      ctx.fillStyle = '#c8102e'; ctx.beginPath(); ctx.moveTo(-1, -1); ctx.lineTo(1, -1); ctx.lineTo(1, 1); ctx.closePath(); ctx.fill();
      if (!birdOfParadise && typeof Path2D !== 'undefined') birdOfParadise = new Path2D(BIRD_OF_PARADISE);
      if (birdOfParadise) { ctx.save(); ctx.translate(0.35, -0.27); ctx.scale(1 / 288, 1 / 288); ctx.translate(-511, -220); ctx.fillStyle = '#ffcd00'; ctx.fill(birdOfParadise); ctx.restore(); }
      // the Southern Cross: four big stars and a small one, moved in a little so the round ball doesn't cut them
      ctx.fillStyle = '#ffffff';
      for (const [x, y, r] of [[-0.48, -0.2, 0.115], [-0.7, 0.16, 0.115], [-0.48, 0.61, 0.115], [-0.28, 0.14, 0.115], [-0.38, 0.37, 0.06]]) star(ctx, x, y, r);
    },
  },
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
  ECU: {
    name: 'Ecuador',
    // Colombia's bands with the coat of arms, reduced to simple shapes: the condor, the oval shield with the sun, the
    // white Chimborazo, the land and the river, and the draped flags on both sides (drawn a little larger for the ball)
    draw(ctx) {
      ctx.fillStyle = '#ed1c24'; ctx.fillRect(-1, -1, 2, 2); ctx.fillStyle = '#034ea2'; ctx.fillRect(-1, -1, 2, 1.5); ctx.fillStyle = '#ffdd00'; ctx.fillRect(-1, -1, 2, 1);
      ctx.save(); ctx.scale(1.25, 1.25); ctx.lineCap = 'butt';
      const drape = (x, w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(-x, -0.13); ctx.lineTo(-x, 0.12); ctx.quadraticCurveTo(-x, 0.36, 0, 0.36); ctx.quadraticCurveTo(x, 0.36, x, 0.12); ctx.lineTo(x, -0.13); ctx.stroke(); };
      drape(0.262, 0.215, '#2b2118'); drape(0.318, 0.085, '#ffdd00'); drape(0.245, 0.065, '#034ea2'); drape(0.19, 0.06, '#ed1c24');
      const wing = (s) => { ctx.beginPath(); ctx.moveTo(0, -0.24); ctx.lineTo(0, -0.37); ctx.quadraticCurveTo(s * 0.2, -0.5, s * 0.46, -0.36); ctx.quadraticCurveTo(s * 0.36, -0.36, s * 0.34, -0.3); ctx.quadraticCurveTo(s * 0.27, -0.31, s * 0.24, -0.25); ctx.quadraticCurveTo(s * 0.16, -0.28, s * 0.13, -0.22); ctx.closePath(); ctx.fill(); };
      ctx.fillStyle = '#3f2b25'; wing(-1); wing(1); disc(ctx, 0, -0.39, 0.035, '#f4f1ea'); disc(ctx, 0.012, -0.425, 0.03, '#3f2b25');
      ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0.05, 0.165, 0.24, 0, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = '#8fd0ea'; ctx.fillRect(-0.2, -0.25, 0.4, 0.6); disc(ctx, 0, -0.115, 0.045, '#ffd200');
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(-0.19, 0.08); ctx.lineTo(-0.02, -0.07); ctx.lineTo(0.05, -0.03); ctx.lineTo(0.19, 0.08); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#58ab3a'; ctx.fillRect(-0.2, 0.06, 0.4, 0.13); ctx.fillStyle = '#1b75bc'; ctx.fillRect(-0.2, 0.15, 0.4, 0.2); ctx.restore();
      ctx.strokeStyle = '#aab2b6'; ctx.lineWidth = 0.04; ctx.beginPath(); ctx.ellipse(0, 0.05, 0.165, 0.24, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#9a6a2c'; ctx.fillRect(-0.09, 0.33, 0.18, 0.075); ctx.restore();
    },
  },
  ETH: {
    name: 'Ethiopia',
    // the disc is 2/3 of the height across; the star is five open rays round a pentagon, with a line between each pair
    draw(ctx) {
      H3(ctx, '#078930', '#fcdd09', '#da121a');
      disc(ctx, 0, 0, 2 / 3, '#0f47af');
      ctx.save(); ctx.scale(1 / 180, 1 / 180); ctx.fillStyle = '#fcdd09'; ctx.strokeStyle = '#fcdd09'; ctx.lineWidth = 4;
      for (let k = 0; k < 5; k++) {
        ctx.save(); ctx.rotate((k * 2 * Math.PI) / 5);
        ctx.beginPath(); for (const [x, y] of [[0, -96], [-4.206, -83.056], [13.142, -29.666], [-9.987, -29.666], [-12.587, -21.666], [61.576, -21.666], [72.587, -29.666], [21.553, -29.666]]) ctx.lineTo(x, y); ctx.closePath(); ctx.fill();
        ctx.rotate(Math.PI / 5); ctx.beginPath(); ctx.moveTo(0, -44); ctx.lineTo(0, -96); ctx.stroke(); ctx.restore();
      }
      ctx.restore();
    },
  },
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
  SRB: {
    name: 'Serbia',
    // the state flag: the arms a little left of the centre, reduced to the crown, the red shield and the white eagle with
    // two heads (without them the ball would be Russia's flag upside down)
    draw(ctx) {
      H3(ctx, '#c7363d', '#0c4077', '#ffffff');
      ctx.save(); ctx.translate(-0.16, 0.05); ctx.scale(1.2, 1.2);
      const shield = (w, h, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-w, -h * 0.5); ctx.lineTo(w, -h * 0.5); ctx.lineTo(w, h * 0.12); ctx.quadraticCurveTo(w, h * 0.42, 0, h * 0.56); ctx.quadraticCurveTo(-w, h * 0.42, -w, h * 0.12); ctx.closePath(); ctx.fill(); };
      shield(0.3, 0.7, '#ffffff'); shield(0.27, 0.64, '#c7363d');
      for (const s of [-1, 1]) {
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); for (const [x, y] of [[0.02, -0.12], [0.1, -0.19], [0.235, -0.27], [0.24, -0.08], [0.2, 0.09], [0.15, 0.05], [0.12, 0.13], [0.04, 0.1]]) ctx.lineTo(s * x, y); ctx.closePath(); ctx.fill();
        disc(ctx, s * 0.055, -0.225, 0.042, '#ffffff'); ctx.fillStyle = '#edb92e'; ctx.beginPath(); ctx.moveTo(s * 0.088, -0.25); ctx.lineTo(s * 0.145, -0.22); ctx.lineTo(s * 0.088, -0.2); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(0, -0.02, 0.075, 0.19, 0, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(-0.03, 0.12); ctx.lineTo(-0.1, 0.26); ctx.lineTo(0, 0.31); ctx.lineTo(0.1, 0.26); ctx.lineTo(0.03, 0.12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c7363d'; ctx.fillRect(-0.05, -0.08, 0.1, 0.13); ctx.fillStyle = '#ffffff'; ctx.fillRect(-0.01, -0.08, 0.02, 0.13); ctx.fillRect(-0.05, -0.027, 0.1, 0.02);
      ctx.fillStyle = '#edb92e'; ctx.beginPath(); ctx.moveTo(-0.17, -0.37); ctx.lineTo(0.17, -0.37); ctx.lineTo(0.21, -0.5); ctx.quadraticCurveTo(0.11, -0.59, 0, -0.56); ctx.quadraticCurveTo(-0.11, -0.59, -0.21, -0.5); ctx.closePath(); ctx.fill(); ctx.fillRect(-0.015, -0.64, 0.03, 0.09); ctx.fillRect(-0.04, -0.62, 0.08, 0.026);
      ctx.fillStyle = '#8f1f28'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 0.085, -0.475, 0.05, 0.05, 0, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    },
  },
  UKR: { name: 'Ukraine', draw(ctx) { ctx.fillStyle = '#0057b7'; ctx.fillRect(-1, -1, 2, 2); ctx.fillStyle = '#ffd700'; ctx.fillRect(-1, 0, 2, 1); } },
  // the flags below keep their emblems round and centred on the ball
  AUT: { name: 'Austria', draw(ctx) { H3(ctx, '#c8102e', '#ffffff', '#c8102e'); } },
  BEL: { name: 'Belgium', draw(ctx) { V3(ctx, '#000000', '#fdda24', '#ef3340'); } },
  GHA: { name: 'Ghana', draw(ctx) { H3(ctx, '#ce1126', '#fcd116', '#006b3f'); ctx.fillStyle = '#000000'; star(ctx, 0, 0.03, 0.37); } },
  IRL: { name: 'Ireland', draw(ctx) { V3(ctx, '#169b62', '#ffffff', '#ff883e'); } },
  JAM: {
    name: 'Jamaica',
    draw(ctx) {
      ctx.fillStyle = '#009b3a'; ctx.fillRect(-1, -1, 2, 2);
      ctx.fillStyle = '#000000'; for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(d, -1); ctx.lineTo(0, 0); ctx.lineTo(d, 1); ctx.closePath(); ctx.fill(); }
      ctx.strokeStyle = '#fed100'; ctx.lineWidth = 0.3; ctx.beginPath(); ctx.moveTo(-1.2, -1.2); ctx.lineTo(1.2, 1.2); ctx.moveTo(1.2, -1.2); ctx.lineTo(-1.2, 1.2); ctx.stroke();
    },
  },
  KOR: {
    name: 'South Korea',
    // the circle turned by atan(2/3), red over blue; the four trigrams on the diagonals, pulled in a little for the ball
    draw(ctx) {
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-1, -1, 2, 2);
      const T = Math.atan2(2, 3), R = 0.42;
      ctx.save(); ctx.rotate(T);
      ctx.fillStyle = '#0047a0'; ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#cd2e3a'; ctx.beginPath(); ctx.arc(0, 0, R, Math.PI, 0); ctx.arc(R / 2, 0, R / 2, 0, Math.PI, true); ctx.arc(-R / 2, 0, R / 2, 0, Math.PI); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#000000';
      // [x side, y side, which of the three bars are broken (inner to outer)]
      for (const [sx, sy, br] of [[-1, -1, [0, 0, 0]], [1, -1, [1, 0, 1]], [-1, 1, [0, 1, 0]], [1, 1, [1, 1, 1]]]) {
        ctx.save(); ctx.translate(sx * 0.6, sy * 0.42); ctx.rotate(sx * sy * T);
        [0, 1, 2].forEach((i) => { const x = sx * (i - 1) * 0.105 - 0.036; if (br[i]) { ctx.fillRect(x, -0.15, 0.072, 0.135); ctx.fillRect(x, 0.015, 0.072, 0.135); } else ctx.fillRect(x, -0.15, 0.072, 0.3); });
        ctx.restore();
      }
    },
  },
  MAR: {
    name: 'Morocco',
    draw(ctx) {
      ctx.fillStyle = '#c1272d'; ctx.fillRect(-1, -1, 2, 2);
      ctx.strokeStyle = '#006233'; ctx.lineWidth = 0.095; ctx.lineJoin = 'miter'; ctx.beginPath();
      for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k * 4 * Math.PI) / 5; ctx.lineTo(Math.cos(a) * 0.5, 0.03 + Math.sin(a) * 0.5); }
      ctx.closePath(); ctx.stroke();
    },
  },
  PHI: {
    name: 'Philippines',
    draw(ctx) {
      ctx.fillStyle = '#ce1126'; ctx.fillRect(-1, -1, 2, 2); ctx.fillStyle = '#0038a8'; ctx.fillRect(-1, -1, 2, 1);
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(-1, -1); ctx.lineTo(0.1, 0); ctx.lineTo(-1, 1); ctx.closePath(); ctx.fill();
      ctx.save(); ctx.translate(-0.56, 0); ctx.fillStyle = '#fcd116';
      for (let k = 0; k < 8; k++) { ctx.save(); ctx.rotate((k * Math.PI) / 4); for (const [o, l] of [[-0.05, 0.27], [0, 0.31], [0.05, 0.27]]) ctx.fillRect(o - 0.016, -l, 0.032, l); ctx.restore(); }
      ctx.beginPath(); ctx.arc(0, 0, 0.15, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      ctx.fillStyle = '#fcd116'; star(ctx, -0.12, 0, 0.085, 0); star(ctx, -0.74, -0.48, 0.085); star(ctx, -0.74, 0.48, 0.085);
    },
  },
  POL: { name: 'Poland', draw(ctx) { ctx.fillStyle = '#ffffff'; ctx.fillRect(-1, -1, 2, 2); ctx.fillStyle = '#dc143c'; ctx.fillRect(-1, 0, 2, 1); } },
  RSA: {
    name: 'South Africa',
    // the usual 90 x 60 construction, squeezed into the square
    draw(ctx) {
      ctx.save(); ctx.translate(-1, -1); ctx.scale(2 / 90, 2 / 60); ctx.beginPath(); ctx.rect(0, 0, 90, 60); ctx.clip(); ctx.lineJoin = 'miter';
      ctx.fillStyle = '#e03c31'; ctx.fillRect(0, 0, 90, 30); ctx.fillStyle = '#001489'; ctx.fillRect(0, 30, 90, 30);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 20; ctx.beginPath(); ctx.moveTo(90, 30); ctx.lineTo(45, 30); ctx.lineTo(0, 0); ctx.moveTo(0, 60); ctx.lineTo(45, 30); ctx.stroke();
      ctx.save(); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(45, 30); ctx.lineTo(0, 60); ctx.closePath(); ctx.clip();
      ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, 45, 60); ctx.strokeStyle = '#ffb81c'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(45, 30); ctx.lineTo(0, 60); ctx.stroke(); ctx.restore();
      ctx.strokeStyle = '#007749'; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(-9, -6); ctx.lineTo(45, 30); ctx.lineTo(95, 30); ctx.moveTo(-9, 66); ctx.lineTo(45, 30); ctx.stroke();
      ctx.restore();
    },
  },
  SEN: { name: 'Senegal', draw(ctx) { V3(ctx, '#00853f', '#fdef42', '#e31b23'); ctx.fillStyle = '#00853f'; star(ctx, 0, 0.02, 0.3); } },
  THA: { name: 'Thailand', draw(ctx) { ctx.fillStyle = '#a51931'; ctx.fillRect(-1, -1, 2, 2); ctx.fillStyle = '#f4f5f8'; ctx.fillRect(-1, -2 / 3, 2, 4 / 3); ctx.fillStyle = '#2d2a4a'; ctx.fillRect(-1, -1 / 3, 2, 2 / 3); } },
  TUR: {
    name: 'Turkey',
    // the legal construction: circles of 1/2 and 2/5 of the height, 1/16 apart, and a star of 1/4 with one point to the crescent
    draw(ctx) {
      ctx.fillStyle = '#e30a17'; ctx.fillRect(-1, -1, 2, 2);
      disc(ctx, -0.2, 0, 0.5, '#ffffff'); disc(ctx, -0.075, 0, 0.4, '#e30a17');
      ctx.fillStyle = '#ffffff'; star(ctx, 0.44, 0, 0.25, Math.PI);
    },
  },
  UAE: { name: 'United Arab Emirates', draw(ctx) { H3(ctx, '#00732f', '#ffffff', '#000000'); ctx.fillStyle = '#ff0000'; ctx.fillRect(-1, -1, 0.62, 2); } },
  VIE: { name: 'Vietnam', draw(ctx) { ctx.fillStyle = '#da251d'; ctx.fillRect(-1, -1, 2, 2); ctx.fillStyle = '#ffff00'; star(ctx, 0, 0.04, 0.6); } },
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
