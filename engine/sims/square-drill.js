// square-drill: can a drill make a square hole? The bit is a Reuleaux triangle: three arcs, as wide as the hole whichever
// way it is turned, so it touches all four walls the whole time while its middle wobbles round a small loop. Its tips
// sweep 2 * sqrt(3) + pi / 6 - 3 = 98.77 percent of the square; only a sliver in each corner is left. A third of a turn
// (four corners) clears one layer. The first layer is slow, then the bit lifts off and shows the hole, comes back and
// goes faster and faster, straight through the Earth and out the other side, where it is night. The counter is the real
// depth and the colours follow it; the layers are not to scale. Every corner it reaches is a note, and the last ones
// come so fast that they are a note of their own (sim.rate[1] corners a second).
import { RNG } from '../core/rng.js';
import { rgba, mix, shade, clamp, ease, canvas, extruded, fitFont } from '../core/gfx.js';

const TAU = Math.PI * 2, DEG = Math.PI / 180, TIP = 1 / Math.sqrt(3);
const EARTH = 12742e3, CORE = 2891e3; // metres: right through the middle, and down to the edge of the core

// how far a Reuleaux triangle of width 1 reaches from its middle in direction a when one of its tips points at p
function reach(a, p) {
  let d = (((a - p) % (TAU / 3)) + TAU / 3) % (TAU / 3); if (d > TAU / 6) d -= TAU / 3; d = Math.abs(d);
  return d <= TAU / 12 ? TIP * Math.cos(d) : 1 + TIP * Math.cos(d + TAU / 3); // a tip, or the arc drawn round the tip behind it
}
// where its middle has to be so that it touches all four walls of a square of side 1 round the origin
const middle = (p) => [0.5 - reach(0, p), 0.5 - reach(Math.PI / 2, p)];

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {};
  const rng = RNG(preset.seed ?? 1), fx = rng.fork(3), tex = rng.fork(9);
  const K = Math.min(W, H) / 1080, S = (P.side ?? 740) * K, CX = W * (P.centerX ?? 0.5), CY = H * (P.centerY ?? 0.46);

  // ---------- the timetable, counted in corners: 4 corners = a third of a turn = one layer ----------
  const tA = P.first ?? 2.2, tB = tA + (P.lift ?? 1.1), NL = Math.max(12, Math.round(P.layers ?? 116)), H0 = P.start ?? 0.12;
  const [r1, r2] = P.rate || [2.6, 130.8128], HB = 4 * (NL - 1), k = (r2 - r1) / HB, tEnd = tB + Math.log(r2 / r1) / k, tail = preset.tail ?? 4.2;
  const cornersAt = (t) => { // how many corners' worth it has turned
    if (t <= 0) return H0; if (t < tA) { const x = t / tA; return H0 + (4 - H0) * (0.7 * x + 0.3 * x * x); }
    if (t < tB) return 4; return Math.min(4 * NL, 4 + (r1 / k) * (Math.exp(k * (t - tB)) - 1));
  };
  const timeOf = (c) => { if (c <= 4) { const f = (c - H0) / (4 - H0); return tA * (-0.7 + Math.sqrt(0.49 + 1.2 * f)) / 0.6; } return tB + Math.log(1 + (k * (c - 4)) / r1) / k; };
  const rateAt = (t) => (t < tA ? ((4 - H0) * (0.7 + (0.6 * t) / tA)) / tA : t < tB || t >= tEnd ? 0 : r1 * Math.exp(k * (t - tB)));
  // the angle of the first tip; while the bit is lifted it makes one more third of a turn, which looks the same when it lands
  const angleAt = (t) => {
    if (t >= tA && t < tB) { const x = (t - tA) / (tB - tA), m0 = 30 * rateAt(tA - 1e-6) * (tB - tA), m1 = 30 * r1 * (tB - tA); return (120 + (x ** 3 - 2 * x * x + x) * m0 + (3 * x * x - 2 * x ** 3) * 120 + (x ** 3 - x * x) * m1) * DEG; }
    return (30 * cornersAt(t) + (t >= tB ? 120 : 0)) * DEG;
  };
  const CORNER = [135, 45, 315, 225].map((a) => [Math.sign(Math.cos(a * DEG)), Math.sign(Math.sin(a * DEG))]); // the order the tips reach them

  // ---------- the real depth in metres: ten times deeper every 1.7 s down to the core, then on at that speed ----------
  const d1 = P.firstDepth ?? 0.3, kd = (Math.log(CORE / d1) + (EARTH - CORE) / CORE) / (tEnd - tB), tCore = tB + Math.log(CORE / d1) / kd;
  const depthAt = (t) => (t < tA ? (d1 * (cornersAt(t) - H0)) / (4 - H0) : t < tB ? d1 : t < tCore ? d1 * Math.exp(kd * (t - tB)) : Math.min(EARTH, CORE + CORE * kd * (t - tCore)));
  const timeAtDepth = (d) => (d <= CORE ? tB + Math.log(d / d1) / kd : tCore + (d - CORE) / (CORE * kd));
  const tKola = timeAtDepth(12262), tMid = timeAtDepth(EARTH / 2);

  // ---------- colours by depth (log10 of the metres), the same on the way out ----------
  const STRATA = pal.strata || [[-0.55, '#7b5030'], [0.3, '#5c3a24'], [0.85, '#a9693a'], [1.3, '#d3ab6c'], [1.7, '#bdb5a2'], [2.3, '#918e8a'], [3, '#6d7079'], [3.9, '#4d5363'], [4.5, '#33364a'], [5, '#5a1a1e'], [5.6, '#a02a18'], [6.2, '#dd4a17'], [6.461, '#ff7f1e'], [6.6, '#ffae2b'], [6.712, '#ffd95c'], [6.804, '#fffbe6']];
  const strataAt = (d) => { const x = Math.log10(Math.max(0.01, Math.min(d, EARTH - d))); if (x <= STRATA[0][0]) return STRATA[0][1]; for (let i = 1; i < STRATA.length; i++) if (x <= STRATA[i][0]) return mix(STRATA[i - 1][1], STRATA[i][1], (x - STRATA[i - 1][0]) / (STRATA[i][0] - STRATA[i - 1][0])); return STRATA[STRATA.length - 1][1]; };
  const grass = pal.grass || '#58b548', OUT_LAYERS = pal.wayOut || ['#7a2018', '#33364a', '#4d5363', '#6d7079', '#918e8a', '#d3ab6c', '#7b5030', '#2c6a3a'];
  const layerStart = (j) => (j <= 0 ? 0 : timeOf(4 * j));
  const layers = []; for (let j = 0; j < NL; j++) layers.push({ c: j === 0 ? grass : j >= NL - OUT_LAYERS.length ? OUT_LAYERS[j - NL + OUT_LAYERS.length] : strataAt(depthAt(layerStart(j) + 1e-4)), stones: Array.from({ length: 15 }, () => ({ u: tex() * 4, q: tex.range(0.12, 0.88), r: tex.range(0.005, 0.017), l: tex.range(-0.22, 0.24) })), dots: Array.from({ length: 26 }, () => [tex.range(-0.48, 0.48), tex.range(-0.48, 0.48), tex.range(0.003, 0.011), tex.range(-0.2, 0.2)]) });

  // ---------- the shape of the hole: the way one tip goes round ----------
  const HOLE = []; for (let i = 0; i < 480; i++) { const p = (i / 480) * TAU, m = middle(p); HOLE.push([m[0] + TIP * Math.cos(p), m[1] + TIP * Math.sin(p)]); }
  const area = Math.abs(HOLE.reduce((s, a, i) => { const b = HOLE[(i + 1) % HOLE.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2);
  const holePath = (g, s) => { const q = s * S; HOLE.forEach((v, i) => (i ? g.lineTo(CX + v[0] * q, CY + v[1] * q) : g.moveTo(CX + v[0] * q, CY + v[1] * q))); g.closePath(); };
  const bitPath = (g, p, s, ox = CX, oy = CY) => { const q = s * S, m = middle(p), x = ox + m[0] * q, y = oy + m[1] * q; for (let i = 0; i < 3; i++) { const a = p + (i * TAU) / 3, vx = x + TIP * q * Math.cos(a), vy = y + TIP * q * Math.sin(a); if (!i) g.moveTo(vx + q * Math.cos(a + 150 * DEG), vy + q * Math.sin(a + 150 * DEG)); g.arc(vx, vy, q, a + 150 * DEG, a + 210 * DEG); } g.closePath(); };

  // ---------- the state ----------
  let t = 0, nextC = 0, nextL = 1, climax = null, lifted = false, slammed = false, kola = false, mid = false, lastCorner = -9;
  const events = [], curves = { speed: [] }, chips = [], rings = [];
  const ch = P.camera ?? 0.085; // one layer, as a part of the height of the camera over the bit
  const cornerPx = (i) => { const c = CORNER[i % 4]; return [CX + c[0] * 0.466 * S, CY + c[1] * 0.466 * S, c]; };
  function burst(i, n, c, tt) {
    const [x, y, dir] = cornerPx(i), base = Math.atan2(dir[1], dir[0]);
    for (let s = 0; s < n && chips.length < 220; s++) { const a = base + fx.range(-1.25, 1.25), sp = fx.range(180, 980) * K; chips.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: fx.range(5, 15) * K, w: fx.range(-9, 9), a: fx() * TAU, age: 0, life: fx.range(0.35, 0.85), c: rgba(shade(c, fx.range(-0.3, 0.25))) }); }
    if (tt < tB + 5) rings.push({ x, y, t: tt });
  }

  // ---------- pictures made once ----------
  let lawn = null, steel = null, hotSteel = null, night = null, blurC = null;
  function makeLawn() {
    const c = canvas(W * 1.06, H * 1.06), g = c.getContext('2d'), r = RNG((preset.seed ?? 1) + 77); g.fillStyle = rgba(grass); g.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < 26; i++) { const x = r() * c.width, y = r() * c.height, q = r.range(120, 360) * K, gr = g.createRadialGradient(x, y, 0, x, y, q), l = r.range(-0.2, 0.16); gr.addColorStop(0, rgba(shade(grass, l), 0.5)); gr.addColorStop(1, rgba(shade(grass, l), 0)); g.fillStyle = gr; g.fillRect(x - q, y - q, 2 * q, 2 * q); }
    g.lineCap = 'round'; for (let i = 0; i < 5200; i++) { const x = r() * c.width, y = r() * c.height, a = -Math.PI / 2 + r.range(-0.8, 0.8), l = r.range(9, 26) * K; g.strokeStyle = rgba(shade(grass, r.range(-0.34, 0.3)), r.range(0.35, 0.8)); g.lineWidth = r.range(1.6, 3.6) * K; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    return c;
  }
  // the bit from above: three curved cutting edges on a steel body, bright tips, a hub in the middle (first tip points right)
  function makeBit(hot) {
    const c = canvas(S * 1.3, S * 1.3), g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2);
    const m = middle(0), body = () => { g.beginPath(); bitPath(g, 0, 1, -m[0] * S, -m[1] * S); };
    body(); const b = g.createRadialGradient(0, 0, 0.05 * S, 0, 0, 0.58 * S); (hot ? ['#7a2410', '#d9481a', '#ffb648'] : ['#55616f', '#8f9baa', '#dfe6ee']).forEach((q, i) => b.addColorStop([0, 0.55, 1][i], q)); g.fillStyle = b; g.fill();
    g.save(); body(); g.clip();
    for (let i = 0; i < 3; i++) { // the three pockets the chips come up through
      g.save(); g.rotate((i * TAU) / 3 + 58 * DEG); const px = 0.245 * S, gr = g.createRadialGradient(px, 0, 0.02 * S, px, 0, 0.2 * S); gr.addColorStop(0, hot ? '#2a0a06' : '#141a22'); gr.addColorStop(0.75, hot ? '#4a140a' : '#27303c'); gr.addColorStop(1, hot ? '#7a2410' : '#465260'); g.fillStyle = gr; g.beginPath(); g.ellipse(px, 0, 0.125 * S, 0.175 * S, 0.35, 0, TAU); g.fill(); g.strokeStyle = hot ? 'rgba(255,190,110,0.55)' : 'rgba(255,255,255,0.4)'; g.lineWidth = 0.008 * S; g.beginPath(); g.ellipse(px, 0, 0.125 * S, 0.175 * S, 0.35, -1.2, 1.7); g.stroke(); g.restore();
      g.save(); g.rotate((i * TAU) / 3); g.beginPath(); g.moveTo(0.02 * S, -0.075 * S); g.quadraticCurveTo(0.3 * S, -0.13 * S, 0.6 * S, 0); g.quadraticCurveTo(0.32 * S, -0.01 * S, 0.04 * S, 0.075 * S); g.closePath(); const e = g.createLinearGradient(0, 0, 0.58 * S, 0); e.addColorStop(0, hot ? '#e2622a' : '#aab5c2'); e.addColorStop(1, hot ? '#fff1c4' : '#ffffff'); g.fillStyle = e; g.fill(); g.strokeStyle = hot ? 'rgba(80,16,4,0.7)' : 'rgba(20,28,38,0.55)'; g.lineWidth = 0.007 * S; g.stroke();
      g.beginPath(); g.arc(TIP * S, 0, 0.088 * S, 0, TAU); g.fillStyle = hot ? '#ffffff' : pal.tip || '#ff9a2e'; g.fill(); g.restore();
    }
    body(); g.strokeStyle = hot ? 'rgba(255,240,190,0.9)' : 'rgba(255,255,255,0.75)'; g.lineWidth = 0.022 * S; g.stroke(); g.restore();
    body(); g.strokeStyle = hot ? '#6a1a08' : '#1b232d'; g.lineWidth = 0.011 * S; g.stroke();
    const hub = g.createRadialGradient(-0.03 * S, -0.04 * S, 0.01 * S, 0, 0, 0.115 * S); hub.addColorStop(0, hot ? '#ffd98a' : '#ffffff'); hub.addColorStop(1, hot ? '#b53a14' : '#76828f'); g.fillStyle = hub; g.beginPath(); g.arc(0, 0, 0.115 * S, 0, TAU); g.fill(); g.strokeStyle = hot ? '#6a1a08' : '#1b232d'; g.lineWidth = 0.009 * S; g.stroke();
    g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; g[i ? 'lineTo' : 'moveTo'](0.056 * S * Math.cos(a), 0.056 * S * Math.sin(a)); } g.closePath(); g.fillStyle = hot ? '#5a1406' : '#2a333e'; g.fill();
    return c;
  }
  function makeNight() {
    const c = canvas(S * 1.12, S * 1.12), g = c.getContext('2d'), r = RNG((preset.seed ?? 1) + 5), q = c.width, gr = g.createLinearGradient(0, 0, 0, q); gr.addColorStop(0, '#070d33'); gr.addColorStop(0.6, '#15246b'); gr.addColorStop(1, '#2f4aa8'); g.fillStyle = gr; g.fillRect(0, 0, q, q);
    for (let i = 0; i < 170; i++) { g.fillStyle = `rgba(255,255,255,${r.range(0.35, 1).toFixed(2)})`; g.beginPath(); g.arc(r() * q, r() * q, r.range(0.9, 3.1) * K, 0, TAU); g.fill(); }
    const mx = 0.69 * q, my = 0.3 * q, mr = 0.125 * q, hl = g.createRadialGradient(mx, my, mr * 0.7, mx, my, mr * 2.6); hl.addColorStop(0, 'rgba(255,244,200,0.5)'); hl.addColorStop(1, 'rgba(255,244,200,0)'); g.fillStyle = hl; g.fillRect(0, 0, q, q);
    g.fillStyle = '#fff3cf'; g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.fill(); g.fillStyle = 'rgba(205,184,140,0.6)'; for (const [x, y, z] of [[-0.35, -0.2, 0.2], [0.3, 0.1, 0.26], [-0.1, 0.45, 0.16], [0.15, -0.5, 0.12], [-0.55, 0.3, 0.1]]) { g.beginPath(); g.arc(mx + x * mr, my + y * mr, z * mr, 0, TAU); g.fill(); }
    return c;
  }

  // who lives there: a kiwi (awake at night, and New Zealand is where a hole through the Earth from Spain comes out) leans
  // over the edge and looks down. a: seconds since the bit came out
  const plume = Array.from({ length: 300 }, (_, i) => { const u = tex(), v = tex.range(-1, 1), on = i % 5 < 2; return on ? [-0.46 + 0.2 * u, 0.3 - 0.2 * u + 0.07 * v, tex.range(0.025, 0.05), tex.range(1.9, 2.6), tex.range(-0.3, 0.28)] : [-0.5 + 0.255 * Math.cos(u * TAU) * Math.sqrt(Math.abs(v)), 0.38 + 0.215 * Math.sin(u * TAU) * Math.sqrt(Math.abs(v)), tex.range(0.03, 0.06), tex.range(1.7, 2.7), tex.range(-0.3, 0.28)]; });
  const tuft = Array.from({ length: 34 }, () => { const a = tex() * TAU, r = 0.085 * Math.sqrt(tex()); return [r * Math.cos(a), r * Math.sin(a), tex.range(0.014, 0.028), tex.range(2.3, 3.4), tex.range(-0.26, 0.24)]; });
  function kiwi(g, a) {
    const L = ease.back(clamp((a - 0.95) / 0.6)); if (a <= 0.95) return; const q = S, x0 = CX - 0.5 * (1 - L) * q, y0 = CY + 0.3 * (1 - L) * q, X = (x) => x0 + x * q, Y = (y) => y0 + y * q;
    const tilt = -0.34 * ease.inOut(clamp((a - 1.95) / 0.3)) + 0.42 * ease.inOut(clamp((a - 2.75) / 0.35)), shut = (a > 1.68 && a < 1.79) || (a > 2.58 && a < 2.68), fur = pal.kiwi || '#6d4a2c';
    const strokes = (list, x, y) => { g.lineWidth = 0.009 * q; for (const [u, v, l, an, c] of list) { g.strokeStyle = rgba(shade(fur, c), 0.85); g.beginPath(); g.moveTo(x(u), y(v)); g.lineTo(x(u) + Math.cos(an) * l * q, y(v) + Math.sin(an) * l * q); g.stroke(); } };
    g.save(); g.beginPath(); holePath(g, 1); g.clip(); g.lineCap = 'round'; const big = 1.2, ax = CX - 0.5 * q, ay = CY + 0.5 * q; g.translate(ax, ay); g.scale(big, big); g.translate(-ax, -ay);
    g.fillStyle = rgba(shade(fur, -0.18)); g.beginPath(); g.ellipse(X(-0.5), Y(0.4), 0.28 * q, 0.24 * q, -0.5, 0, TAU); g.fill();
    g.strokeStyle = rgba(shade(fur, -0.1)); g.lineWidth = 0.165 * q; g.beginPath(); g.moveTo(X(-0.47), Y(0.33)); g.quadraticCurveTo(X(-0.38), Y(0.1), X(-0.235), Y(0.075)); g.stroke(); strokes(plume, X, Y);
    g.translate(X(-0.235), Y(0.075)); g.rotate(tilt); const U = (v) => v * q;
    const bk = g.createLinearGradient(U(0.07), 0, U(0.34), U(0.12)); bk.addColorStop(0, '#f3e4c6'); bk.addColorStop(1, '#c9ac7c'); g.fillStyle = bk; g.strokeStyle = 'rgba(40,24,10,0.55)'; g.lineWidth = 0.005 * q; g.beginPath(); g.moveTo(U(0.06), U(-0.03)); g.quadraticCurveTo(U(0.25), U(0.005), U(0.345), U(0.135)); g.quadraticCurveTo(U(0.21), U(0.075), U(0.06), U(0.045)); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(U(0.09), U(0.012)); g.quadraticCurveTo(U(0.235), U(0.04), U(0.335), U(0.128)); g.stroke();
    g.fillStyle = 'rgba(30,18,8,0.9)'; g.beginPath(); g.ellipse(U(0.312), U(0.094), 0.007 * q, 0.004 * q, 0.8, 0, TAU); g.fill();
    g.fillStyle = rgba(fur); g.beginPath(); g.ellipse(0, 0, 0.108 * q, 0.098 * q, 0.1, 0, TAU); g.fill(); strokes(tuft, U, U);
    g.strokeStyle = 'rgba(30,20,10,0.55)'; g.lineWidth = 0.004 * q; for (const [x, y] of [[0.2, -0.075], [0.21, -0.045], [0.19, 0.085]]) { g.beginPath(); g.moveTo(U(0.085), U(0.004)); g.quadraticCurveTo(U(0.14), U(y * 0.4), U(x), U(y)); g.stroke(); } // its whiskers
    if (shut) { g.strokeStyle = '#120b05'; g.lineWidth = 0.008 * q; g.beginPath(); g.moveTo(U(0.022), U(-0.034)); g.lineTo(U(0.062), U(-0.03)); g.stroke(); }
    else { g.fillStyle = '#0c0704'; g.beginPath(); g.arc(U(0.042), U(-0.034), 0.0215 * q, 0, TAU); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(U(0.05), U(-0.042), 0.0072 * q, 0, TAU); g.fill(); }
    g.strokeStyle = 'rgba(255,238,190,0.75)'; g.lineWidth = 0.009 * q; g.beginPath(); g.ellipse(0, 0, 0.104 * q, 0.094 * q, 0.1, -1.75, -0.5); g.stroke(); // moonlight
    g.restore();
  }

  // ---------- the words of the sim: one thing at a time, where the hook was ----------
  const meas = canvas(8, 8).getContext('2d'), hookY = H * ((preset.hook && preset.hook.y) ?? 0.08), T = P.texts || {};
  const words = [[tA + 0.12, tB + 0.55, T.yes || ['YES!', '98.8% SQUARE']], [tB + 0.85, tB + 4.1, T.deep || ['HOW DEEP', 'CAN IT GO?']], [tKola, tKola + 1.9, T.kola || ['PAST THE DEEPEST', 'HOLE EVER DRILLED']], [tMid - 0.5, tMid + 0.5, T.mid || ['THE CENTER', 'OF THE EARTH']]].filter((q) => q[2]).map(([a, b, lines]) => {
    let y = hookY; const laid = lines.map((text, i) => { const f = fitFont(meas, text, 'Lilita', 400, [84, 122][i] * K, W * 0.86, 0.02); y += f.size * 0.8; const o = { text, size: f.size, w: f.w, y, color: ['#ffffff', '#ffd23f'][i] || '#ffffff' }; y += f.size * 0.22 + H * 0.008; return o; });
    return { a, b, laid };
  });
  const metres = (d) => (d < 0.995 ? [String(Math.round(d * 100)), 'CENTIMETERS DEEP'] : d < 9.95 ? [d.toFixed(1), 'METERS DEEP'] : d < 999.5 ? [String(Math.round(d)), 'METERS DEEP'] : d < 99950 ? [(d / 1000).toFixed(1), 'KILOMETERS DEEP'] : [Math.round(d / 1000).toLocaleString('en-US'), 'KILOMETERS DEEP']);
  const cs = 150 * K, ls = 52 * K, cY = H * (P.counterY ?? 0.775), tOff = tEnd + tail - (preset.end?.loop ?? 0.6);
  function counter(tt) { const [num, unit] = metres(depthAt(tt)), label = tt >= tEnd ? T.out || 'KILOMETERS LATER' : unit; meas.font = `800 ${cs}px Rubik`; const cell = meas.measureText('0').width * 1.02, ws = [...num].map((q) => (q >= '0' && q <= '9' ? cell : meas.measureText(q).width)), tw = ws.reduce((a, b) => a + b, 0); meas.font = `400 ${ls}px Lilita`; return { num, ws, tw, label, lw: meas.measureText(label).width * 1.08 }; }

  const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
  const liftAt = (tt) => { if (tt < tA || tt >= tB) return 0; const x = (tt - tA) / (tB - tA); return x < 0.26 ? ease.inOut(x / 0.26) : x > 0.8 ? 1 - Math.pow((x - 0.8) / 0.2, 2) : 1; }; // 0 in the hole, 1 up past the camera

  return {
    get t() { return t; }, get count() { return Math.round(depthAt(t) / 1000); }, get countAt() { return -9; }, get climax() { return climax; },
    events, curves,
    step() {
      const h0 = 1 / fps; t += h0;
      while (nextC < 4 * NL && timeOf(nextC + 0.5) <= t + 1e-9 && (nextC < 4 || t >= tB)) {
        const tc = timeOf(nextC + 0.5), r = Math.max(2, rateAt(tc)), j = Math.floor(nextC / 4), c = CORNER[nextC % 4];
        // v: the note (it fades while the corners blur), b: the tap (it grows into the hum), c: the digging
        events.push({ t: +tc.toFixed(5), type: 'corner', n: nextC + 1, v: +clamp(1 - (r - (P.blur ?? 26)) / (P.blurOver ?? 44)).toFixed(3), b: +clamp(Math.pow(r / r2, 0.8)).toFixed(3), c: +clamp(1.05 - r / 34).toFixed(3), x: +(0.5 + 0.22 * c[0]).toFixed(3) });
        burst(nextC, r < 8 ? 13 : r < 20 ? 6 : r < 60 ? 3 : 1, layers[Math.min(NL - 1, j)].c, tc); lastCorner = tc; nextC++;
      }
      while (nextL < NL && layerStart(nextL) <= t + 1e-9) { events.push({ t: +layerStart(nextL).toFixed(5), type: 'layer', n: nextL, x: 0.5 }); nextL++; }
      if (!lifted && t >= tA) { lifted = true; events.push({ t: +(tA + 0.12).toFixed(4), type: 'yes', x: 0.5 }); }
      if (!slammed && t >= tB) { slammed = true; events.push({ t: +tB.toFixed(4), type: 'slam', x: 0.5 }); for (let i = 0; i < 4; i++) burst(i, 9, layers[1].c, tB); }
      if (!kola && t >= tKola) { kola = true; events.push({ t: +tKola.toFixed(4), type: 'mark', x: 0.5 }); }
      if (!mid && t >= tMid) { mid = true; events.push({ t: +tMid.toFixed(4), type: 'mark', x: 0.5 }); }
      if (climax == null && t >= tEnd) { climax = tEnd; events.push({ t: +tEnd.toFixed(4), type: 'climax', n: NL }); for (let i = 0; i < 4; i++) burst(i, 24, OUT_LAYERS[OUT_LAYERS.length - 1 - (i % 2)], tEnd); if (P.kiwi !== false) for (const [a, p] of [[1.32, 1], [1.46, 1.33], [2.12, 1.12], [2.24, 1.5]]) events.push({ t: +(tEnd + a).toFixed(4), type: 'chirp', p, x: 0.36 }); for (let a = 0.7; a < tail - 0.5; a += 0.58) for (let i = 0; i < 3; i++) events.push({ t: +(tEnd + a + i * 0.047).toFixed(4), type: 'cricket', x: 0.72 }); }
      for (const p of chips) { p.age += h0; p.x += p.vx * h0; p.y += p.vy * h0; p.vx *= 0.96; p.vy *= 0.96; p.a += p.w * h0; }
      for (let i = chips.length - 1; i >= 0; i--) if (chips[i].age > chips[i].life) chips.splice(i, 1);
      while (rings.length && t - rings[0].t > 0.5) rings.shift();
      curves.speed.push(+(climax != null ? Math.exp(-(t - tEnd) * 9) : rateAt(t) / r2).toFixed(4));
    },
    checksum() { return `${angleAt(t).toFixed(7)}|${cornersAt(t).toFixed(6)}|${depthAt(t).toFixed(4)}|${chips.length}|${t.toFixed(5)}`; },
    // the numbers on screen, worked out from the shape that is drawn: how much of the square the tips clear, and that it touches all four walls
    proof() {
      let off = 0, stay = 0; const want = 2 * Math.sqrt(3) + Math.PI / 6 - 3;
      for (let i = 0; i < 3600; i++) { const p = (i / 3600) * TAU, m = middle(p); off = Math.max(off, Math.abs(m[0] - reach(Math.PI, p) + 0.5), Math.abs(m[1] - reach(-Math.PI / 2, p) + 0.5)); }
      for (let i = 0; i < 4 * NL; i++) { const p = angleAt(timeOf(i + 0.5)), m = middle(p), c = CORNER[i % 4]; let best = 9; for (let q = 0; q < 3; q++) best = Math.min(best, Math.hypot(m[0] + TIP * Math.cos(p + (q * TAU) / 3) - 0.46593 * c[0], m[1] + TIP * Math.sin(p + (q * TAU) / 3) - 0.46593 * c[1])); stay = Math.max(stay, best); }
      return [
        { name: 'the hole', ok: Math.abs(area - want) < 1e-4, detail: `the tips clear ${(100 * area).toFixed(2)}% of the square (2 sqrt 3 + pi / 6 - 3 = ${(100 * want).toFixed(2)}%)` },
        { name: 'all four walls', ok: off < 1e-9, detail: `the bit touches them the whole way round (biggest gap ${off.toExponential(1)} of the side)` },
        { name: 'every note', ok: stay < 1e-3, detail: `${4 * NL} notes, each with a tip in its corner; the last ones ${r2.toFixed(2)} a second` },
        { name: 'the depth', ok: Math.abs(depthAt(tKola) - 12262) < 1 && Math.abs(depthAt(tMid) - EARTH / 2) < 1 && Math.abs(depthAt(tEnd) - EARTH) < 1, detail: `12,262 m at ${tKola.toFixed(2)} s, the center at ${tMid.toFixed(2)} s, 12,742 km at ${tEnd.toFixed(2)} s` },
      ];
    },
    boxes(tt) {
      const out = []; for (const w of words) if (tt > w.a + 0.3 && tt < w.b - 0.15) for (const l of w.laid) out.push({ kind: 'text', text: l.text, x: W / 2 - l.w / 2, y: l.y - l.size * 0.8, w: l.w, h: l.size * 1.1 });
      if (tt < tOff - 0.25) { const c = counter(tt), w = Math.max(c.tw, c.lw); out.push({ kind: 'counter', text: `${c.num} ${c.label}`, x: W / 2 - w / 2, y: cY - cs * 0.74, w, h: cs * 0.74 + ls * 1.15 }); }
      return out;
    },
    draw(ctx) {
      const age = climax == null ? -1 : t - tEnd, corners = cornersAt(t), lev = age >= 0 ? NL : corners / 4, J = Math.min(NL - 1, Math.floor(lev + 1e-7)), lps = rateAt(t) / 4;
      const sAt = (j) => 1 / Math.max(0.02, 1 - (lev - j) * ch), sMax = (1.3 * Math.max(CX, W - CX, CY, H - CY)) / (S / 2), fine = age >= 0 ? clamp(age / 0.12) : clamp(1 - (lps - 5) / 8), fast = age >= 0 ? Math.exp(-age * 14) : clamp((lps - 3) / 15);
      const f = Math.round(t * fps), sh = (age >= 0 ? 24 * Math.exp(-4.5 * age) : (t >= tB ? 17 * Math.exp(-9 * (t - tB)) + 1 + 6.5 * (rateAt(t) / r2) : 0) + 5 * Math.exp(-16 * Math.max(0, t - lastCorner)) * (t < tB + 4 ? 1 : 0)) * K;
      const depth = depthAt(t), lg = Math.log10(Math.max(0.01, Math.min(depth, EARTH - depth))), heat = age >= 0 ? Math.exp(-1.6 * age) : clamp((lg - 4.6) / 1.7);
      if (!steel) { steel = makeBit(false); hotSteel = makeBit(true); }
      ctx.save(); ctx.translate((hash(f, 1) - 0.5) * 2 * sh, (hash(f, 2) - 0.5) * 2 * sh); ctx.lineJoin = 'round';

      // 1) the lawn, or the walls that are already past the camera
      const jMin = Math.max(0, Math.floor(lev - 0.78 / ch)), s0 = sAt(0), open = jMin === 0 && s0 < sMax;
      if (open) {
        if (!lawn) lawn = makeLawn(); const w = lawn.width * s0, hh = lawn.height * s0; ctx.drawImage(lawn, CX - (CX + 0.03 * W) * s0, CY - (CY + 0.03 * H) * s0, w, hh);
        if (corners >= 4) { ctx.strokeStyle = rgba('#000000', 0.22); ctx.lineWidth = 22 * K * s0; ctx.beginPath(); holePath(ctx, s0); ctx.stroke(); }
        const q = (S / 2 + 5 * K) * s0; ctx.strokeStyle = rgba(pal.chalk || '#ffffff', 0.96 * clamp((1.42 - s0) / 0.22)); ctx.lineWidth = 12 * K * s0; ctx.strokeRect(CX - q, CY - q, 2 * q, 2 * q);
      } else { ctx.fillStyle = rgba(shade(layers[jMin].c, -0.2)); ctx.fillRect(-60, -60, W + 120, H + 120); }

      // 2) the walls of every layer above the bit, from the camera down
      const wall = (g, u, s) => { const i = Math.floor(u), a = u - i - 0.5, q = S * s; return i === 0 ? [CX + a * q, CY - q / 2, 0] : i === 1 ? [CX + q / 2, CY + a * q, 1] : i === 2 ? [CX - a * q, CY + q / 2, 0] : [CX - q / 2, CY - a * q, 1]; };
      for (let j = jMin; j < J; j++) {
        const s = sAt(j); if (j > jMin || open) { ctx.beginPath(); holePath(ctx, Math.min(s, 40)); ctx.fillStyle = rgba(shade(j === 0 ? pal.turf || '#6e7a34' : layers[j].c, -0.2)); ctx.fill(); if (fine > 0.01 && s < sMax) { ctx.strokeStyle = rgba('#000000', 0.3 * fine); ctx.lineWidth = 5 * K * s; ctx.stroke(); } }
        if (fine > 0.01) for (const q of layers[j].stones) { const z = sAt(j + q.q); if (z > sMax || lev - j - q.q < 0.02) continue; const [x, y, up] = wall(ctx, q.u, z), rr = q.r * S * z; ctx.fillStyle = rgba(shade(layers[j].c, q.l - 0.15), 0.85 * fine); ctx.beginPath(); ctx.ellipse(x, y, up ? rr * 0.45 : rr, up ? rr : rr * 0.45, 0, 0, TAU); ctx.fill(); }
      }
      // each wall in its own light, darker towards the camera, and the rush past it
      if (J > 0 || age >= 0) {
        ctx.save(); ctx.beginPath(); if (open) holePath(ctx, s0); else ctx.rect(-60, -60, W + 120, H + 120); ctx.clip();
        const far = 3000 * K; [[-1, -1, 1, -1, 0.36], [1, -1, 1, 1, 0.2], [-1, 1, 1, 1, 0.02], [-1, -1, -1, 1, 0.12]].forEach(([ax, ay, bx, by, a]) => { ctx.fillStyle = rgba('#000000', a); ctx.beginPath(); ctx.moveTo(CX, CY); ctx.lineTo(CX + ax * far, CY + ay * far); ctx.lineTo(CX + bx * far, CY + by * far); ctx.closePath(); ctx.fill(); });
        if (fast > 0.01) for (let i = 0; i < 110; i++) { const z = ((hash(i, 7) + (lev * ch) / 0.72) % 1) * 0.72, len = 0.02 + 0.1 * fast, u = hash(i, 3) * 4, a = wall(ctx, u, 1 / (1 - z)), b = wall(ctx, u, 1 / (1 - Math.min(0.8, z + len))); ctx.strokeStyle = rgba(i % 4 ? '#ffffff' : '#000000', (i % 4 ? 0.34 : 0.3) * fast * (0.35 + 0.65 * hash(i, 5))); ctx.lineWidth = (1.5 + 5 * z) * K; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
        const v = ctx.createRadialGradient(CX, CY, S * 0.5, CX, CY, S * 1.7); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.5)'); ctx.fillStyle = v; ctx.fillRect(-60, -60, W + 120, H + 120); ctx.restore();
      }

      // 3) the bottom: what is not cut yet, and under it the next layer
      const top = (j, s, path) => {
        ctx.save(); ctx.beginPath(); path(s); ctx.clip();
        if (j >= NL) { if (!night) night = makeNight(); const z = 1 + 0.05 * clamp(age / tail), q = night.width * z; ctx.drawImage(night, CX - q / 2, CY - q / 2, q, q); }
        else { ctx.fillStyle = rgba(j === 0 ? grass : layers[j].c); ctx.fillRect(CX - S * s, CY - S * s, 2 * S * s, 2 * S * s); if (j === 0) { if (!lawn) lawn = makeLawn(); ctx.drawImage(lawn, CX - (CX + 0.03 * W) * s, CY - (CY + 0.03 * H) * s, lawn.width * s, lawn.height * s); } else if (fine > 0.01) for (const [x, y, r, l] of layers[j].dots) { ctx.fillStyle = rgba(shade(layers[j].c, l), 0.8 * fine); ctx.beginPath(); ctx.arc(CX + x * S * s, CY + y * S * s, r * S, 0, TAU); ctx.fill(); } }
        ctx.restore();
      };
      const whole = (s) => holePath(ctx, s), t0 = layerStart(J), short = lps > 0 && 1 / lps < 2.5 / fps;
      if (age >= 0) { top(NL, 1, whole); }
      else {
        top(J, sAt(J), whole);
        if (!(t >= tA && t < tB)) { // what this layer has lost so far: every position of the bit since the layer began
          const p1 = angleAt(t), p0 = short ? p1 : angleAt(Math.max(t0, J === 1 ? tB : 0)), n = Math.max(1, Math.ceil((p1 - p0) / (3 * DEG))), cut = short ? whole : (s) => { for (let i = 0; i <= n; i++) bitPath(ctx, p0 + ((p1 - p0) * i) / n, s); };
          ctx.beginPath(); cut(sAt(J)); ctx.fillStyle = rgba(shade(J === 0 ? pal.turf || '#6e7a34' : layers[J].c, -0.42)); ctx.fill(); top(J + 1, sAt(J + 1), cut);
        }
        // the foot of the walls is in the shade (in the first layer only where it is cut)
        ctx.save(); ctx.beginPath(); if (J === 0) { const p1 = angleAt(t), p0 = angleAt(0), n = Math.max(1, Math.ceil((p1 - p0) / (3 * DEG))); for (let i = 0; i <= n; i++) bitPath(ctx, p0 + ((p1 - p0) * i) / n, 1); } else whole(1); ctx.clip(); ctx.strokeStyle = 'rgba(0,0,0,0.16)'; for (const w of [70, 44, 20]) { ctx.lineWidth = w * K; ctx.beginPath(); whole(1); ctx.stroke(); } ctx.restore();
      }
      // it glows down there
      if (heat > 0.01 && age < 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(CX, CY, S * 0.15, CX, CY, S * 1.25); g.addColorStop(0, rgba(layers[J].c, 0.34 * heat)); g.addColorStop(1, rgba(layers[J].c, 0)); ctx.fillStyle = g; ctx.fillRect(-60, -60, W + 120, H + 120); ctx.restore(); }

      // 4) while the bit is up: the hole it made, and the four slivers it cannot reach
      const up = liftAt(t);
      if (t >= tA && t < tB) { const a = clamp((t - tA - 0.1) / 0.2) * clamp((tB - t) / 0.12), q = S / 2; ctx.save(); ctx.beginPath(); ctx.rect(CX - q, CY - q, 2 * q, 2 * q); holePath(ctx, 1); ctx.fillStyle = rgba(pal.miss || '#ff3b30', (0.75 + 0.25 * Math.sin((t - tA) * 16)) * a); ctx.fill('evenodd'); ctx.strokeStyle = rgba(pal.gold || '#ffd23f', a); ctx.lineWidth = 9 * K; ctx.beginPath(); holePath(ctx, 1); ctx.stroke(); ctx.restore(); }

      // 5) the bit
      const p = angleAt(t);
      if (age < 0 && up < 0.999) {
        const zoom = 1 + 1.7 * up, al = clamp(1 - up * 1.05), pic = (g, a, q, al2) => { const m = middle(a), s = zoom; g.save(); g.translate(q[0] + m[0] * S * s, q[1] + m[1] * S * s); g.rotate(a); g.scale(s, s); g.globalAlpha = al2; g.drawImage(steel, -steel.width / 2, -steel.height / 2); if (heat > 0.01) { g.globalAlpha = al2 * heat; g.drawImage(hotSteel, -steel.width / 2, -steel.height / 2); } g.restore(); };
        if (up < 0.02) { ctx.save(); ctx.beginPath(); whole(1); ctx.clip(); for (const [w, a] of [[30, 0.14], [18, 0.16], [9, 0.18]]) { ctx.strokeStyle = rgba('#000000', a); ctx.lineWidth = w * K; ctx.beginPath(); bitPath(ctx, p, 1, CX + 5 * K, CY + 8 * K); ctx.stroke(); } ctx.restore(); }
        const sweep = (rateAt(t) * 30 * 0.75) / fps, M = Math.min(36, Math.max(1, Math.ceil(sweep / 2.2)));
        if (M === 1) pic(ctx, p, [CX, CY], al);
        else { // too fast for one picture: the average of every position in this frame
          if (!blurC) blurC = canvas(S * 1.3, S * 1.3); const g = blurC.getContext('2d'), c = blurC.width / 2; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, blurC.width, blurC.height); g.globalCompositeOperation = 'lighter';
          for (let i = 0; i < M; i++) { const a = p - (sweep * DEG * i) / M; if (heat > 0.01) { const m = middle(a); for (const [im, w] of [[steel, 1 - heat], [hotSteel, heat]]) { if (w < 0.01) continue; g.save(); g.translate(c + m[0] * S, c + m[1] * S); g.rotate(a); g.globalAlpha = w / M; g.drawImage(im, -im.width / 2, -im.height / 2); g.restore(); } } else pic(g, a, [c, c], 1 / M); }
          ctx.drawImage(blurC, CX - c, CY - c);
        }
      }
      // out it goes, past the moon
      if (age >= 0 && age < 2.4) { const s = 1 / (1 + 6 * age + 10 * age * age), a = p + 14 * (1 - Math.exp(-1.6 * age)), x = CX + 0.05 * S * (1 - s) * 2, y = CY + 0.02 * S * (1 - s), al = clamp((2.4 - age) / 0.8); ctx.save(); ctx.beginPath(); whole(1); if (age > 0.12) ctx.clip(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(s, s); ctx.globalAlpha = al; ctx.drawImage(steel, -steel.width / 2, -steel.height / 2); ctx.globalAlpha = al * heat; ctx.drawImage(hotSteel, -steel.width / 2, -steel.height / 2); ctx.restore(); }

      // 6) rings, chips, and at the end the shape of the hole in gold
      for (const r of rings) { const q = (t - r.t) / 0.5; if (q < 0 || q > 1) continue; ctx.strokeStyle = rgba(pal.gold || '#ffd23f', 0.95 * (1 - q)); ctx.lineWidth = 9 * K * (1 - q) + 1; ctx.beginPath(); ctx.arc(r.x, r.y, (16 + 92 * ease.out(q)) * K, 0, TAU); ctx.stroke(); }
      for (const c of chips) { const q = c.age / c.life, z = c.r * (1 + 0.9 * q); ctx.save(); ctx.globalAlpha = 1 - q * q; ctx.translate(c.x, c.y); ctx.rotate(c.a); ctx.fillStyle = c.c; ctx.fillRect(-z / 2, -z * 0.35, z, z * 0.7); ctx.restore(); }
      if (age >= 0) {
        if (P.kiwi !== false) kiwi(ctx, age);
        const q = ease.inOut(clamp((age - 0.25) / 0.9)), len = 4 * S; if (q > 0) { ctx.strokeStyle = rgba(pal.gold || '#ffd23f'); ctx.lineWidth = 11 * K; ctx.setLineDash([len * q, len]); ctx.beginPath(); holePath(ctx, 1); ctx.stroke(); ctx.setLineDash([]); }
        if (age < 0.35) { ctx.fillStyle = rgba('#ffffff', 0.85 * (1 - age / 0.35)); ctx.fillRect(-60, -60, W + 120, H + 120); }
      }
      ctx.restore();

      // 7) words and the depth
      for (const w of words) { if (t < w.a || t > w.b) continue; const s = ease.back((t - w.a) / 0.32), a = clamp((t - w.a) / 0.1) * clamp((w.b - t) / 0.15), my = (w.laid[0].y + w.laid[w.laid.length - 1].y) / 2; ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, my); ctx.scale(s, s); ctx.translate(-W / 2, -my); w.laid.forEach((l, i) => extruded(ctx, l.text, W / 2, l.y, { size: l.size, color: l.color, depth: i ? 0.075 : 0.045, depthColor: rgba(shade(l.color, -0.62)), outline: 0.1, outlineColor: '#000000', spacing: 0.02 })); ctx.restore(); }
      const ca = clamp((tOff - t) / 0.25);
      if (ca > 0) {
        const c = counter(t), col = age >= 0 ? pal.gold || '#ffd23f' : '#ffffff'; ctx.save(); ctx.globalAlpha = ca; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round'; ctx.font = `800 ${cs}px Rubik`;
        let x = W / 2 - c.tw / 2; ctx.lineWidth = cs * 0.11; ctx.strokeStyle = 'rgba(0,0,0,0.88)'; [...c.num].forEach((q, i) => { ctx.strokeText(q, x + c.ws[i] / 2, cY); x += c.ws[i]; }); x = W / 2 - c.tw / 2; ctx.fillStyle = rgba(col); [...c.num].forEach((q, i) => { ctx.fillText(q, x + c.ws[i] / 2, cY); x += c.ws[i]; });
        ctx.font = `400 ${ls}px Lilita`; ctx.letterSpacing = `${(ls * 0.08).toFixed(1)}px`; ctx.lineWidth = ls * 0.2; ctx.strokeText(c.label, W / 2, cY + ls * 1.05); ctx.fillStyle = rgba(age >= 0 ? '#ffffff' : pal.gold || '#ffd23f'); ctx.fillText(c.label, W / 2, cY + ls * 1.05); ctx.restore();
      }
    },
  };
}
