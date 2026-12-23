// Things everybody knows, to stand next to something and show how big it is, and the world around them. Simple shapes, true
// proportions. Every thing is exactly 1 high: y runs from 0 (the ground) to -1 (its top) and x starts in its middle, so
// drawThing(ctx, 'eiffel', x, y, h) stands on the ground at x, y and is h pixels tall. Details that would be smaller than a
// pixel are left out (px = its height on screen).
import { rgba, shade, mix, canvas } from './gfx.js';

const TAU = Math.PI * 2, { sin, cos, abs, min, max, exp } = Math;
const path = (c, pts, close = true) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); if (close) c.closePath(); };
const poly = (c, pts, fill) => { path(c, pts); c.fillStyle = fill; c.fill(); };
const rect = (c, x, y, w, h, fill) => { c.fillStyle = fill; c.fillRect(x, y, w, h); };
const disc = (c, x, y, rx, fill, ry = rx, rot = 0) => { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); c.fillStyle = fill; c.fill(); };
const line = (c, pts, color, w, cap = 'round') => { path(c, pts, false); c.strokeStyle = color; c.lineWidth = w; c.lineCap = cap; c.lineJoin = 'round'; c.stroke(); };
const lin = (c, x0, y0, x1, y1, ...stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; };
const curve = (c, d) => { c.beginPath(); d.forEach((s, i) => (i === 0 ? c.moveTo(...s) : s.length === 2 ? c.lineTo(...s) : c.bezierCurveTo(...s))); c.closePath(); };
const word = (c, s, x, y, size, fill) => { c.save(); c.translate(x, y); c.scale(size / 100, size / 100); c.font = '400 100px Lilita'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = fill; c.fillText(s, 0, 0); c.restore(); };
const at = (tab, y) => { for (let i = 1; i < tab.length; i++) if (y <= tab[i][0]) { const [a, p] = tab[i - 1], [b, q] = tab[i]; return p + (q - p) * (y - a) / (b - a); } return tab[tab.length - 1][1]; };
// the same "random" numbers every time: how patches, trees and rocks differ from each other
const wob = (i, k = 0) => { const s = sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };

const unit = (v) => { const l = Math.hypot(...v); return v.map((q) => q / l); };
const BALL = (() => {
  const g = (1 + Math.sqrt(5)) / 2, V = []; for (const a of [-1, 1]) for (const b of [-g, g]) V.push(unit([0, a, b]), unit([a, b, 0]), unit([b, 0, a]));
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const z = V[0], up = V.find((v) => v !== z && dot(v, z) > 0.4), x = unit(cross(up, z)), y = cross(x, z), turn = (v) => { const p = [dot(v, x), dot(v, y), dot(v, z)], c = cos(0.2), s = sin(0.2), q = [p[0] * c + p[2] * s, p[1], p[2] * c - p[0] * s], d = cos(0.16), e = sin(0.16); return [q[0], q[1] * d - q[2] * e, q[2] * d + q[1] * e]; }, W = V.map(turn);
  const near = W.map((a) => W.filter((b) => b !== a && dot(a, b) > 0.4)), cut = (a, b) => unit(a.map((q, k) => 2 * q + b[k]));
  const black = W.map((a, i) => { const u = unit(near[i][0].map((q, k) => q - a[k] * dot(near[i][0], a))), w = cross(a, u); return near[i].map((b) => [Math.atan2(dot(b, w), dot(b, u)), cut(a, b)]).sort((p, q) => p[0] - q[0]).map((p) => p[1]); });
  const seams = []; W.forEach((a, i) => near[i].forEach((b) => { if (W.indexOf(b) > i) seams.push([cut(a, b), cut(b, a)]); })); return { black, seams };
})();

// ---------- the things ----------
const ART = {
  // a coin on its edge (25 cents)
  coin(c, px) {
    disc(c, 0, -0.5, 0.5, lin(c, -0.35, -0.95, 0.35, -0.05, '#ffffff', '#c9d2de', '#8793a5'));
    if (px > 60) for (let i = 0; i < 80; i++) { const a = i / 80 * TAU; line(c, [[0.468 * cos(a), -0.5 + 0.468 * sin(a)], [0.496 * cos(a), -0.5 + 0.496 * sin(a)]], 'rgba(62,74,94,0.5)', 0.007, 'butt'); }
    c.beginPath(); c.arc(0, -0.5, 0.445, 0, TAU); c.strokeStyle = '#77849a'; c.lineWidth = 0.016; c.stroke();
    if (px > 26) { word(c, '25', -0.045, -0.335, 0.47, 'rgba(255,255,255,0.75)'); word(c, '25', -0.035, -0.325, 0.47, '#566277'); word(c, '¢', 0.27, -0.39, 0.27, '#566277'); }
    for (let i = 0; i < 9; i++) { const a = -Math.PI * (0.14 + 0.09 * i); disc(c, 0.375 * cos(a), -0.5 + 0.375 * sin(a), 0.013, '#66738a'); }
  },
  // an 11 oz mug: 8 cm wide, 9.5 cm tall, the handle comes on top of that
  mug(c, px) {
    c.beginPath(); c.arc(-0.4, -0.53, 0.2, Math.PI * 0.5, Math.PI * 1.5); c.lineWidth = 0.1; c.strokeStyle = '#d5dbe8'; c.stroke(); c.lineWidth = 0.055; c.strokeStyle = '#f7f9ff'; c.stroke();
    curve(c, [[-0.42, -0.965], [0.42, -0.965], [0.405, -0.09], [0.4, -0.02, 0.34, 0, 0.29, 0], [-0.29, 0], [-0.34, 0, -0.4, -0.02, -0.405, -0.09]]); c.fillStyle = lin(c, -0.42, 0, 0.42, 0, '#e3e8f3', '#ffffff', '#f2f5fc', '#c2cbdd'); c.fill();
    disc(c, 0, -0.963, 0.42, '#e6ebf5', 0.037); disc(c, 0, -0.957, 0.375, '#5a3520', 0.028);
    if (px > 20) { c.save(); c.translate(0.03, -0.49); c.scale(0.0115, 0.0115); curve(c, [[0, 18], [-34, -4, -22, -26, 0, -10], [22, -26, 34, -4, 0, 18]]); c.fillStyle = '#ff4d5e'; c.fill(); c.restore(); }
  },
  football(c, px) { // 12 black pentagons, 20 white hexagons, turned so that one pentagon looks at us
    disc(c, 0, -0.5, 0.5, '#ffffff'); c.save(); c.beginPath(); c.arc(0, -0.5, 0.5, 0, TAU); c.clip();
    const P = (v) => { const l = v[2] < 0 ? Math.hypot(v[0], v[1]) || 1 : 1; return [0.5 * v[0] / l, -0.5 + 0.5 * v[1] / l]; }, go = (a, b, n = 5) => Array.from({ length: n + 1 }, (_, i) => unit(a.map((q, k) => q + (b[k] - q) * i / n)));
    c.strokeStyle = '#1b2033'; c.lineWidth = 0.014; c.lineCap = 'round'; for (const [a, b] of BALL.seams) { const S = go(a, b).filter((v) => v[2] > 0); if (S.length > 1) { path(c, S.map(P), false); c.stroke(); } }
    for (const q of BALL.black) if (q.some((v) => v[2] > 0.02)) { path(c, q.flatMap((v, i) => go(v, q[(i + 1) % 5]).slice(0, -1)).map(P)); c.fillStyle = '#1b2033'; c.fill(); }
    const g = c.createRadialGradient(-0.16, -0.7, 0.1, 0, -0.5, 0.52); g.addColorStop(0, 'rgba(255,255,255,0.1)'); g.addColorStop(0.65, 'rgba(60,72,110,0.06)'); g.addColorStop(1, 'rgba(40,50,90,0.42)'); c.fillStyle = g; c.fillRect(-0.5, -1, 1, 1); c.restore();
  },
  penguin(c, px) {
    for (const x of [-0.085, 0.075]) disc(c, x, -0.014, 0.078, '#2a2f3d', 0.018);
    curve(c, [[-0.165, -0.68], [-0.25, -0.58, -0.285, -0.4, -0.262, -0.24], [-0.235, -0.27, -0.185, -0.42, -0.16, -0.56]]); c.fillStyle = '#323c52'; c.fill();
    curve(c, [[0.165, -0.68], [0.245, -0.58, 0.275, -0.42, 0.25, -0.26], [0.225, -0.3, 0.18, -0.44, 0.165, -0.58]]); c.fillStyle = '#161b28'; c.fill();
    curve(c, [[0.01, -1], [-0.075, -1, -0.112, -0.94, -0.108, -0.875], [-0.105, -0.82, -0.135, -0.785, -0.165, -0.725], [-0.215, -0.61, -0.228, -0.47, -0.215, -0.3], [-0.2, -0.13, -0.15, -0.02, 0, -0.02], [0.15, -0.02, 0.2, -0.13, 0.21, -0.3], [0.222, -0.47, 0.205, -0.61, 0.17, -0.71], [0.14, -0.78, 0.118, -0.82, 0.126, -0.875], [0.134, -0.94, 0.095, -1, 0.01, -1]]); c.fillStyle = lin(c, -0.22, 0, 0.22, 0, '#364057', '#222939', '#181d2b'); c.fill();
    curve(c, [[-0.02, -0.765], [-0.12, -0.68, -0.15, -0.5, -0.14, -0.3], [-0.13, -0.13, -0.09, -0.055, 0.03, -0.055], [0.12, -0.055, 0.165, -0.14, 0.17, -0.3], [0.175, -0.5, 0.15, -0.68, 0.085, -0.765]]); c.fillStyle = lin(c, 0, -0.77, 0, -0.05, '#ffd76a', '#fff3cf', '#ffffff', '#ffffff', '#e8eef8'); c.fill();
    curve(c, [[-0.055, -0.9], [-0.075, -0.84, -0.04, -0.765, 0.035, -0.755], [0.025, -0.815, 0, -0.88, -0.055, -0.9]]); c.fillStyle = '#ffb02e'; c.fill();
    curve(c, [[0.1, -0.915], [0.16, -0.92, 0.215, -0.9, 0.245, -0.868], [0.2, -0.87, 0.14, -0.865, 0.105, -0.862]]); c.fillStyle = '#10141f'; c.fill(); if (px > 60) line(c, [[0.125, -0.872], [0.2, -0.878]], '#ff9142', 0.014);
    disc(c, 0.06, -0.912, 0.0145, '#ffffff'); disc(c, 0.0635, -0.912, 0.0085, '#0b0e16');
  },
  // a 36 x 80 inch door
  door(c, px) {
    rect(c, -0.262, -1.022, 0.524, 1.022, '#fbf6ea'); rect(c, -0.262, -1.022, 0.014, 1.022, '#d9cfb8'); rect(c, -0.225, -1, 0.45, 1, lin(c, -0.225, 0, 0.225, 0, '#d8483c', '#c93c33', '#ad2f2a'));
    if (px > 30) for (const x of [-0.165, 0.015]) for (const [y, h] of [[-0.94, 0.2], [-0.68, 0.24], [-0.32, 0.24]]) { rect(c, x, y, 0.15, h, '#a32c29'); rect(c, x + 0.012, y + 0.012, 0.138, h - 0.012, '#dd5a4c'); rect(c, x + 0.02, y + 0.02, 0.118, h - 0.036, '#c63d34'); }
    disc(c, 0.198, -0.468, 0.02, '#8a5a12'); disc(c, 0.195, -0.472, 0.017, '#ffd34d');
  },
  giraffe(c, px) {
    const skin = '#f7d48c', dark = '#a55c26', leg = (dx, k, col) => { for (const L of [[[0.045, -0.47], [0.13, -0.46], [0.112, -0.25], [0.108, -0.04], [0.118, 0], [0.066, 0], [0.076, -0.04], [0.07, -0.25]], [[-0.292, -0.49], [-0.17, -0.42], [-0.212, -0.27], [-0.222, -0.04], [-0.212, 0], [-0.265, 0], [-0.254, -0.04], [-0.262, -0.24]]].slice(k, k + 1)) { poly(c, L.map(([x, y]) => [x + dx, y]), col); const [a, b] = [L[4], L[5]]; poly(c, [[a[0] + dx, 0], [b[0] + dx, 0], [b[0] + dx + 0.006, -0.03], [a[0] + dx - 0.006, -0.03]], '#4d3423'); } };
    leg(-0.07, 0, '#d9b06a'); leg(0.065, 1, '#d9b06a'); line(c, [[-0.285, -0.5], [-0.318, -0.43], [-0.32, -0.34]], '#c98f4a', 0.013); disc(c, -0.322, -0.315, 0.014, '#4d3423', 0.034);
    const body = [[-0.285, -0.5], [-0.27, -0.555, -0.2, -0.568, -0.12, -0.578], [-0.05, -0.588, 0, -0.605, 0.035, -0.645], [0.085, -0.715, 0.14, -0.82, 0.182, -0.918], [0.192, -0.955, 0.212, -0.974, 0.24, -0.97], [0.278, -0.965, 0.335, -0.93, 0.368, -0.903], [0.39, -0.885, 0.382, -0.86, 0.352, -0.86], [0.32, -0.86, 0.285, -0.872, 0.262, -0.868], [0.245, -0.8, 0.21, -0.68, 0.17, -0.575], [0.165, -0.51, 0.15, -0.455, 0.12, -0.42], [0.04, -0.378, -0.08, -0.368, -0.16, -0.388], [-0.21, -0.4, -0.262, -0.4, -0.287, -0.43], [-0.302, -0.455, -0.298, -0.48, -0.285, -0.5]];
    leg(0, 0, skin); leg(0, 1, skin); line(c, [[0.04, -0.66], [0.1, -0.76], [0.15, -0.86], [0.188, -0.95]], '#8d4c20', 0.026); curve(c, body); c.fillStyle = skin; c.fill();
    c.save(); curve(c, body); c.clip(); const n = px > 90 ? 1 : 0; // patches between light lines
    for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) { const k = j * 9 + i, x = -0.33 + i * 0.079 + (j % 2) * 0.04 + (wob(k) - 0.5) * 0.02, y = -0.36 - j * 0.068 + (wob(k, 1) - 0.5) * 0.02; if (x > 0.24 || (y > -0.4 && x > 0.1)) continue; path(c, [0, 1, 2, 3, 4, 5].map((q) => { const a = q * TAU / 6 + 0.35 + (wob(k, q + 2) - 0.5) * 0.5, r = (y < -0.62 ? 0.025 : 0.034) * (0.85 + 0.32 * wob(k, q + 9)); return [x + r * cos(a), y + r * 0.94 * sin(a)]; })); c.fillStyle = mix2(dark, '#7e4019', wob(k, 20) * 0.5); c.fill(); }
    if (n) { c.fillStyle = lin(c, 0, -0.58, 0, -0.36, 'rgba(255,240,200,0.12)', 'rgba(90,40,10,0.28)'); c.fillRect(-0.31, -0.6, 0.48, 0.25); } c.restore();
    for (const [x, y] of [[0.222, -0.97], [0.247, -0.972]]) { line(c, [[x, y], [x - 0.004, -0.99]], '#c98f4a', 0.014); disc(c, x - 0.004, -0.991, 0.0095, '#4d3423'); }
    disc(c, 0.182, -0.95, 0.034, '#e0b36c', 0.014, 0.5); disc(c, 0.352, -0.882, 0.026, '#c98f5d', 0.02, 0.5); disc(c, 0.283, -0.928, 0.0115, '#1c1410'); if (px > 200) disc(c, 0.286, -0.931, 0.004, '#ffffff'); disc(c, 0.364, -0.89, 0.005, '#5b3a22');
  },
  // two floors, 8 m up to the ridge
  house(c, px) {
    rect(c, -0.5, -0.62, 1, 0.62, lin(c, -0.5, 0, 0.5, 0, '#fff6de', '#fdebc4', '#ecd3a0')); rect(c, -0.5, -0.03, 1, 0.03, '#b9a27a'); rect(c, -0.5, -0.625, 1, 0.03, 'rgba(120,80,40,0.35)');
    poly(c, [[-0.58, -0.61], [-0.4, -1], [0.4, -1], [0.58, -0.61]], lin(c, 0, -1, 0, -0.61, '#e0664c', '#bd4333')); if (px > 60) for (let i = 1; i < 7; i++) { const y = -1 + i * 0.0557, w = 0.4 + 0.18 * i / 7; line(c, [[-w, y], [w, y]], 'rgba(110,28,20,0.35)', 0.008, 'butt'); } rect(c, -0.59, -0.625, 1.18, 0.024, '#fff9ec');
    const win = (x, y, w = 0.13, h = 0.16) => { rect(c, x - w / 2 - 0.012, y - h - 0.012, w + 0.024, h + 0.024, '#ffffff'); rect(c, x - w / 2, y - h, w, h, lin(c, 0, y - h, 0, y, '#7fc4ee', '#bfe6fa')); rect(c, x - 0.005, y - h, 0.01, h, '#ffffff'); rect(c, x - w / 2, y - h * 0.55, w, 0.01, '#ffffff'); };
    for (const x of [-0.33, 0, 0.33]) win(x, -0.375); win(-0.33, -0.09); win(0.33, -0.09); rect(c, -0.075, -0.275, 0.15, 0.275, '#ffffff'); rect(c, -0.0575, -0.255, 0.115, 0.255, '#3d7f77'); disc(c, 0.036, -0.12, 0.009, '#ffd34d'); poly(c, [[-0.11, -0.28], [0, -0.335], [0.11, -0.28]], '#c44836');
  },
  // the ground floor with blind arches, six open galleries and the smaller bell room, 4 degrees off
  pisa(c, px) {
    c.save(); c.beginPath(); c.rect(-1, -2, 2, 2); c.clip(); c.rotate(3.97 * Math.PI / 180); const R = 0.138, body = (r) => lin(c, -r, 0, r, 0, '#d8ccb2', '#fffaf0', '#f6ecd8', '#bfae8c'); rect(c, -R, -0.03, 2 * R, 0.08, body(R));
    const ring = (y, h, r, n, open) => { rect(c, -r, -y - h, 2 * r, h, body(r)); if (px > 45) { if (open) rect(c, -r * 0.985, -y - h * 0.86, 2 * r * 0.985, h * 0.72, 'rgba(96,84,66,0.75)'); for (let i = 0; i <= n; i++) { const a = -1.42 + 2.84 * i / n, x = r * 0.985 * sin(a), w = max(0.004, 0.0125 * cos(a)); if (open) rect(c, x - w / 2, -y - h * 0.86, w, h * 0.72, '#fff8ea'); if (i < n) { const x2 = r * 0.985 * sin(a + 2.84 / n), m = (x + x2) / 2, q = (x2 - x) / 2; if (open) { c.beginPath(); c.moveTo(x, -y - h * 0.86); c.lineTo(x, -y - h * 0.62); c.ellipse(m, -y - h * 0.62, q, h * 0.2, 0, Math.PI, TAU); c.lineTo(x2, -y - h * 0.86); c.closePath(); c.fillStyle = '#f4ead4'; c.fill(); } else { c.beginPath(); c.ellipse(m, -y - h * 0.62, q * 0.8, h * 0.16, 0, Math.PI, TAU); c.lineTo(m + q * 0.8, -y - h * 0.06); c.moveTo(m - q * 0.8, -y - h * 0.62); c.lineTo(m - q * 0.8, -y - h * 0.06); c.strokeStyle = 'rgba(120,104,78,0.6)'; c.lineWidth = 0.006; c.stroke(); } } } } rect(c, -r * 1.035, -y - h, 2.07 * r, h * 0.1, '#fffaf0'); rect(c, -r * 1.035, -y - h * 0.9, 2.07 * r, h * 0.035, 'rgba(110,92,66,0.4)'); };
    ring(0, 0.2, R, 9, false); for (let i = 0; i < 6; i++) ring(0.2 + i * 0.111, 0.111, R * 0.97, 12, true); ring(0.866, 0.132, R * 0.72, 5, true); c.restore();
  },
  // 47 m of base and pedestal, 46 m of statue
  liberty(c, px) {
    rect(c, -0.165, -0.055, 0.33, 0.055, '#bda67c'); rect(c, -0.138, -0.108, 0.276, 0.056, '#cdb78e'); poly(c, [[-0.118, -0.108], [-0.094, -0.462], [0.094, -0.462], [0.118, -0.108]], lin(c, -0.12, 0, 0.12, 0, '#e6d5b0', '#f1e3c4', '#c5ae83'));
    rect(c, -0.12, -0.17, 0.24, 0.012, '#c2ab80'); rect(c, -0.106, -0.478, 0.212, 0.022, '#f3e6c9'); rect(c, -0.082, -0.507, 0.164, 0.03, '#d8c49b'); if (px > 70) { rect(c, -0.056, -0.415, 0.112, 0.105, '#8d7853'); for (const x of [-0.05, -0.02, 0.01, 0.04]) rect(c, x, -0.415, 0.011, 0.105, '#f1e3c4'); for (const y of [-0.24, -0.29]) for (const x of [-0.05, 0, 0.05]) rect(c, x - 0.009, y, 0.018, 0.026, '#a08a62'); }
    const g1 = '#86cfae', g2 = '#58a487', g3 = '#b4ecd2';
    poly(c, [[-0.047, -0.77], [-0.02, -0.823], [-0.047, -0.945], [-0.069, -0.94]], g2); poly(c, [[-0.05, -0.75], [-0.018, -0.823], [-0.041, -0.882], [-0.066, -0.868]], g1); // the raised arm and its sleeve
    curve(c, [[-0.057, -0.507], [-0.062, -0.6, -0.055, -0.7, -0.05, -0.77], [-0.048, -0.8, -0.04, -0.82, -0.02, -0.826], [0.02, -0.826], [0.04, -0.822, 0.05, -0.805, 0.055, -0.78], [0.066, -0.74, 0.066, -0.7, 0.054, -0.665], [0.06, -0.6, 0.064, -0.55, 0.062, -0.507]]); c.fillStyle = lin(c, -0.06, 0, 0.06, 0, g3, g1, g2); c.fill();
    if (px > 90) { for (const [a, b, d] of [[-0.036, -0.79, -0.041], [-0.018, -0.8, -0.02], [0, -0.72, 0.002], [0.018, -0.66, 0.022], [0.034, -0.64, 0.043]]) line(c, [[a, b], [(a + d) / 2 + 0.003, (b - 0.51) / 2], [d, -0.51]], 'rgba(45,110,88,0.55)', 0.0045); line(c, [[-0.045, -0.78], [0.0, -0.735], [0.045, -0.69]], 'rgba(45,110,88,0.6)', 0.006); }
    c.save(); c.translate(0.05, -0.735); c.rotate(0.2); rect(c, -0.019, -0.034, 0.04, 0.068, '#3f8a70'); rect(c, -0.021, -0.036, 0.036, 0.066, g3); c.restore(); // the tablet
    disc(c, 0, -0.848, 0.0195, g1, 0.026); rect(c, -0.0095, -0.832, 0.019, 0.02, g2); for (let i = 0; i < 7; i++) { const a = -Math.PI * (0.11 + 0.13 * i); poly(c, [[0.0225 * cos(a - 0.09), -0.857 + 0.0225 * sin(a - 0.09)], [0.0225 * cos(a + 0.09), -0.857 + 0.0225 * sin(a + 0.09)], [0.05 * cos(a), -0.857 + 0.05 * sin(a)]], g2); } c.beginPath(); c.arc(0, -0.855, 0.0215, Math.PI * 1.02, Math.PI * 1.98); c.strokeStyle = g3; c.lineWidth = 0.0075; c.stroke();
    if (px > 260) { disc(c, -0.0065, -0.848, 0.0022, '#2f7059'); disc(c, 0.0065, -0.848, 0.0022, '#2f7059'); line(c, [[-0.004, -0.836], [0.004, -0.836]], '#2f7059', 0.002); }
    poly(c, [[-0.0665, -0.93], [-0.0505, -0.93], [-0.0465, -0.957], [-0.0705, -0.957]], '#3f8a70'); rect(c, -0.0755, -0.963, 0.034, 0.008, g1); curve(c, [[-0.0585, -1], [-0.044, -0.985, -0.046, -0.966, -0.0525, -0.962], [-0.0645, -0.962], [-0.072, -0.968, -0.07, -0.982, -0.0585, -1]]); c.fillStyle = '#ffc93c'; c.fill();
  },
  // outer and inner edges of the legs from the real plan: 125 m wide on the ground, floors at 57, 115 and 276 m
  eiffel(c, px) {
    const M = 1 / 330, OUT = [[0, 62.5], [19, 54], [38, 46], [57, 38.5], [76, 31], [95, 25], [115, 20], [135, 16.6], [155, 13.8], [180, 11], [210, 8.6], [243, 6.8], [276, 5.4], [300, 3.4]], IN = [[0, 37.5], [19, 32], [38, 26.5], [57, 21], [76, 14.5], [95, 9.5], [115, 6], [135, 3], [155, 0]];
    const b = '#7d5132', d = '#5d3a22', l = '#c08e60', Y = [0, 19, 38, 57, 76, 95, 115, 135, 155], TOP = [155, 172, 188, 203, 217, 230, 242, 254, 265, 276];
    for (const s of [-1, 1]) { path(c, [...Y.map((y) => [s * at(OUT, y) * M, -y * M]), ...[...Y].reverse().map((y) => [s * at(IN, y) * M, -y * M])]); c.fillStyle = s < 0 ? lin(c, -0.19, 0, 0, 0, '#96653f', b) : lin(c, 0, 0, 0.19, 0, b, d); c.fill(); if (px > 60) for (let i = 1; i < Y.length; i++) { const a = Y[i - 1], e = Y[i], q = (t, y) => [s * at(t, y) * M, -y * M], w = 0.0042; line(c, [q(OUT, a), q(IN, e)], l, w, 'butt'); line(c, [q(IN, a), q(OUT, e)], l, w, 'butt'); line(c, [q(OUT, e), q(IN, e)], l, w, 'butt'); } }
    poly(c, [...TOP.map((y) => [-at(OUT, y) * M, -y * M]), ...[...TOP].reverse().map((y) => [at(OUT, y) * M, -y * M])], lin(c, -0.04, 0, 0.04, 0, '#96653f', b, d)); if (px > 110) for (let i = 1; i < TOP.length; i++) { const a = TOP[i - 1], e = TOP[i]; line(c, [[-at(OUT, a) * M, -a * M], [at(OUT, e) * M, -e * M]], l, 0.0035, 'butt'); line(c, [[at(OUT, a) * M, -a * M], [-at(OUT, e) * M, -e * M]], l, 0.0035, 'butt'); }
    c.beginPath(); c.ellipse(0, -10 * M, 37 * M, 39 * M, 0, Math.PI, TAU); c.strokeStyle = d; c.lineWidth = 5.5 * M; c.stroke(); c.strokeStyle = l; c.lineWidth = 1.4 * M; c.stroke();
    for (const [y, w, h] of [[57, 41, 6], [115, 22.5, 5], [276, 8.4, 5]]) { rect(c, -w * M, -(y + h) * M, 2 * w * M, h * M, b); rect(c, -(w + 1.5) * M, -(y + h) * M, (2 * w + 3) * M, 1.7 * M, l); }
    rect(c, -4.4 * M, -296 * M, 8.8 * M, 15 * M, d); c.beginPath(); c.arc(0, -296 * M, 4.4 * M, Math.PI, TAU); c.fillStyle = b; c.fill(); poly(c, [[-1.5 * M, -299 * M], [1.5 * M, -299 * M], [0.5 * M, -1], [-0.5 * M, -1]], d);
  },
  // the wide side: setbacks, the mast that ends at 381 m, the antenna up to 443 m
  empire(c, px) {
    const M = 1 / 443.2, wall = (w) => lin(c, -w * M, 0, w * M, 0, '#ece6da', '#ddd5c6', '#b3aa99'), T = [[0, 21, 64.5], [21, 78, 53], [78, 101, 44], [101, 262, 34], [262, 299, 28.5], [299, 320, 23]];
    for (const [a, e, w] of T) { rect(c, -w * M, -e * M, 2 * w * M, (e - a) * M, wall(w)); rect(c, -w * M, -e * M, 2 * w * M, 1.8 * M, '#fbf7ee'); if (px > 60) for (let x = -w + 4; x < w - 3; x += 6.1) rect(c, x * M, -(e - 4) * M, 2.6 * M, (e - a - 6) * M, 'rgba(84,98,128,0.62)'); }
    if (px > 60) { rect(c, -11 * M, -262 * M, 22 * M, 161 * M, 'rgba(92,86,78,0.16)'); }
    rect(c, -13 * M, -331 * M, 26 * M, 11 * M, '#cfc6b6'); rect(c, -7.5 * M, -366 * M, 15 * M, 35 * M, lin(c, -7.5 * M, 0, 7.5 * M, 0, '#f4f6fa', '#c5ccd8', '#8f98a8')); if (px > 100) for (const x of [-3.4, 0, 3.4]) rect(c, (x - 0.7) * M, -363 * M, 1.4 * M, 30 * M, '#6d7a92');
    poly(c, [[-8.6 * M, -366 * M], [8.6 * M, -366 * M], [5.6 * M, -374 * M], [2.4 * M, -381 * M], [-2.4 * M, -381 * M], [-5.6 * M, -374 * M]], '#aab3c2'); poly(c, [[-1.9 * M, -381 * M], [1.9 * M, -381 * M], [0.55 * M, -1], [-0.55 * M, -1]], '#7f8796'); for (const y of [394, 408, 421]) rect(c, -2.6 * M, -y * M, 5.2 * M, 1.6 * M, '#7f8796');
  },
  // wings that end one after the other on the way up, then the spire
  burj(c, px) {
    const M = 1 / 828, T = [[88, 78, 70], [142, 70, 70], [196, 70, 59], [248, 59, 59], [300, 59, 48], [350, 48, 48], [398, 48, 38], [442, 38, 38], [486, 38, 29], [526, 29, 29], [562, 29, 21], [592, 21, 21], [624, 15, 15], [660, 11, 11], [704, 7.5, 7.5], [756, 4.4, 4.4]];
    T.forEach(([y, l, r], i) => { const g = lin(c, -l * M, 0, r * M, 0, '#dfeaf6', '#a9c0d8', '#8ba6c4', '#6785a8'); c.beginPath(); c.moveTo(-l * M, 0); c.lineTo(-l * M, -(y - 5) * M); c.quadraticCurveTo(-l * M, -y * M, -(l - 5) * M * (l > 8 ? 1 : 0.8), -y * M); c.lineTo((r - 5) * M * (r > 8 ? 1 : 0.8), -y * M); c.quadraticCurveTo(r * M, -y * M, r * M, -(y - 5) * M); c.lineTo(r * M, 0); c.closePath(); c.fillStyle = g; c.fill(); });
    if (px > 70) { T.forEach(([y, l, r], i) => { const p = i ? T[i - 1][0] : 0; for (let x = -l + 5; x < r - 2; x += 9.5) rect(c, x * M, -(y - 6) * M, 1.6 * M, (y - p - 4) * M, 'rgba(44,72,112,0.4)'); }); for (const y of [118, 230, 338, 452, 545]) { const k = T.find((q) => q[0] > y); rect(c, -k[1] * M, -y * M, (k[1] + k[2]) * M, 5 * M, 'rgba(38,62,100,0.42)'); } }
    poly(c, [[-3.2 * M, -754 * M], [3.2 * M, -754 * M], [0.7 * M, -1], [-0.7 * M, -1]], '#7f9bbb');
  },
  // the long slopes of a volcano, 33 degrees at the top and flatter all the way down
  fuji(c, px) {
    const y = (x) => -exp(-max(0, abs(x) - 0.09) / 1.5) + (abs(x) < 0.09 ? 0.02 * cos(x / 0.09 * Math.PI / 2) + 0.006 * sin(x * 90) : 0), xs = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), all = [...xs(-6, -0.75, 50), ...xs(-0.7, 0.7, 50), ...xs(0.75, 6, 50)], body = [[-6, 0], ...all.map((x) => [x, y(x)]), [6, 0]];
    path(c, body); c.fillStyle = lin(c, 0, -1, 0, 0, '#5674ad', '#6f92c4', '#93b7d6', 'rgba(170,208,226,0.9)', 'rgba(190,222,232,0)'); c.fill();
    c.save(); path(c, body); c.clip(); const low = [y(-0.52), -0.67, -0.8, -0.66, -0.75, -0.57, -0.76, -0.62, -0.7, -0.55, -0.74, -0.67, -0.79, y(0.52)]; path(c, [[-0.52, -1.1], ...low.map((v, i) => [-0.52 + i * 0.08, v]), [0.52, -1.1]]); c.fillStyle = '#ffffff'; c.fill();
    path(c, [[0.02, -1.1], [0.07, -0.93], [0.16, -0.82], [0.24, -0.64], [0.4, -0.52], [0.62, -0.36], [1.2, -0.2], [3, -0.05], [6, 0], [6, -1.1]]); c.fillStyle = lin(c, 0, -1, 0, -0.1, 'rgba(82,112,172,0.34)', 'rgba(82,112,172,0.2)', 'rgba(82,112,172,0)'); c.fill(); c.restore();
  },
  // the north side: the long ridge comes down on the left past the steps, the shoulder is on the right
  everest(c, px) {
    const R = [[-2.7, -0.3], [-2.35, -0.44], [-2.1, -0.38], [-1.75, -0.55], [-1.5, -0.5], [-1.22, -0.66], [-1.05, -0.62], [-0.86, -0.735], [-0.72, -0.7], [-0.56, -0.765], [-0.42, -0.835], [-0.3, -0.885], [-0.17, -0.948], [-0.1, -0.962], [-0.065, -0.978], [-0.02, -0.99], [0, -1], [0.03, -0.985], [0.08, -0.95], [0.16, -0.9], [0.26, -0.845], [0.34, -0.825], [0.41, -0.8], [0.52, -0.71], [0.64, -0.655], [0.78, -0.735], [0.9, -0.7], [1.12, -0.79], [1.3, -0.65], [1.55, -0.52], [1.85, -0.58], [2.2, -0.4], [2.7, -0.28]], body = [[-2.7, 0], ...R, [2.7, 0]];
    path(c, body); c.fillStyle = lin(c, 0, -1, 0, 0, '#fbfdff', '#dfeafa', '#b9cfe9', '#a4c0dd', 'rgba(160,194,222,0.8)', 'rgba(182,212,232,0)'); c.fill();
    c.save(); path(c, body); c.clip(); const dark = (pts, a) => poly(c, pts, lin(c, 0, -1, 0, -0.12, `rgba(70,98,152,${a})`, `rgba(84,116,168,${a * 0.8})`, 'rgba(110,146,190,0)'));
    dark([[0, -1], [0.018, -0.94], [-0.012, -0.885], [0.035, -0.8], [0.012, -0.7], [0.07, -0.56], [0.03, -0.4], [0.1, -0.12], [0.62, -0.12], [0.36, -0.36], [0.3, -0.5], [0.33, -0.62], [0.27, -0.72], [0.3, -0.8], [0.26, -0.845], [0.16, -0.9], [0.08, -0.95], [0.03, -0.985]], 0.62);
    dark([[0.34, -0.825], [0.345, -0.75], [0.41, -0.66], [0.38, -0.55], [0.46, -0.42], [0.44, -0.12], [1, -0.12], [0.74, -0.42], [0.64, -0.655], [0.52, -0.71], [0.41, -0.8]], 0.55);
    dark([[-0.17, -0.948], [-0.185, -0.89], [-0.15, -0.81], [-0.19, -0.71], [-0.14, -0.6], [-0.2, -0.45], [-0.16, -0.12], [-0.02, -0.12], [-0.05, -0.45], [-0.015, -0.6], [-0.07, -0.72], [-0.06, -0.83], [-0.11, -0.9], [-0.1, -0.962]], 0.42);
    dark([[-0.42, -0.835], [-0.44, -0.77], [-0.4, -0.68], [-0.45, -0.56], [-0.42, -0.4], [-0.46, -0.12], [-0.24, -0.12], [-0.3, -0.45], [-0.26, -0.62], [-0.31, -0.74], [-0.28, -0.82], [-0.3, -0.885]], 0.4);
    for (const [a, b, w, k] of [[-0.86, -0.735, 0.34, 0.4], [-1.22, -0.66, 0.36, 0.36], [-1.75, -0.55, 0.4, 0.32], [-2.35, -0.44, 0.4, 0.3], [0.78, -0.735, 0.22, 0.42], [1.12, -0.79, 0.44, 0.5], [1.85, -0.58, 0.5, 0.36]]) dark([[a, b], [a + 0.02, b + 0.1], [a - 0.03, b + 0.22], [a + 0.05, b + 0.36], [a + w, b + 0.42], [a + w * 0.8, b + 0.2], [a + w * 0.42, b + 0.06]], k);
    if (px > 60) for (const q of [[[-0.1, -0.955], [-0.035, -0.978], [-0.045, -0.945], [-0.085, -0.915]], [[0.05, -0.93], [0.11, -0.9], [0.15, -0.855], [0.1, -0.84], [0.06, -0.875]], [[-0.3, -0.86], [-0.2, -0.915], [-0.215, -0.87], [-0.27, -0.825]], [[0.15, -0.82], [0.24, -0.79], [0.25, -0.735], [0.18, -0.745]], [[-0.09, -0.86], [-0.045, -0.84], [-0.055, -0.77], [-0.09, -0.79]], [[0.41, -0.77], [0.49, -0.71], [0.47, -0.665], [0.42, -0.69]], [[-0.55, -0.745], [-0.46, -0.79], [-0.47, -0.735], [-0.53, -0.7]], [[0.06, -0.72], [0.15, -0.7], [0.16, -0.63], [0.09, -0.65]]]) poly(c, q, 'rgba(62,84,130,0.42)'); // bare rock
    c.restore();
    if (px > 150) { const g = c.createLinearGradient(0, 0, 0.55, 0); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); curve(c, [[0, -1], [0.12, -1.035, 0.3, -1.05, 0.55, -1.03], [0.32, -1.015, 0.16, -0.995, 0.03, -0.985]]); c.fillStyle = g; c.fill(); } // snow blown off the top
  },
  // for anything else: a measuring pole of that height
  pole(c) { for (let i = 0; i < 10; i++) rect(c, -0.018, -(i + 1) / 10, 0.036, 0.1, i % 2 ? '#ffffff' : '#e8483f'); rect(c, -0.09, -1, 0.18, 0.012, '#26304a'); },
};
const mix2 = (a, b, t) => rgba(mix(a, b, t));
// w = how wide it is next to its height
export const THINGS = { coin: 1, mug: 1.05, football: 1, penguin: 0.5, door: 0.52, giraffe: 0.72, house: 1.18, pisa: 0.36, liberty: 0.33, eiffel: 0.38, empire: 0.29, burj: 0.19, fuji: 6, everest: 3.4, pole: 0.18 };
export function drawThing(ctx, kind, x, y, h, a = 1) {
  if (h < 1.5 || a <= 0) return; ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y); ctx.scale(h, h); (ART[kind] || ART.pole)(ctx, h); ctx.restore();
}

// ---------- the land behind: what grows or stands there depends on how big it is (`size` in metres) ----------
const LAND = {
  pebble(c, k) { disc(c, 0, -0.42, 0.78, rgba(mix('#c9b99b', '#a08d72', wob(k, 1))), 0.44); disc(c, -0.18, -0.56, 0.36, 'rgba(255,250,235,0.3)', 0.16); },
  grass(c, k) { for (let i = 0; i < 7; i++) { const x = -0.3 + i * 0.1, b = (wob(k, i) - 0.5) * 0.55, h = 0.62 + 0.38 * wob(k, i + 9); curve(c, [[x - 0.045, 0], [x - 0.03, -h * 0.5, x + b * 0.5, -h * 0.8, x + b, -h], [x + b * 0.6 + 0.04, -h * 0.7, x + 0.05, -h * 0.4, x + 0.045, 0]]); c.fillStyle = rgba(mix('#4aa34f', '#9ad35c', wob(k, i + 20))); c.fill(); } },
  flower(c, k) { const col = ['#ffffff', '#ff7c9c', '#ffd23f', '#b48cff'][Math.floor(wob(k) * 4)]; for (const s of [-1, 1]) { curve(c, [[0, -0.02], [s * 0.2, -0.1, s * 0.26, -0.3, s * 0.24, -0.42], [s * 0.1, -0.34, 0, -0.2, 0, -0.02]]); c.fillStyle = '#5bb054'; c.fill(); } line(c, [[0, 0], [0.02, -0.4], [0, -0.78]], '#4a9a4a', 0.045); for (let i = 0; i < 8; i++) { const a = i * TAU / 8; disc(c, 0.13 * cos(a), -0.8 + 0.13 * sin(a), 0.1, col, 0.062, a); } disc(c, 0, -0.8, 0.078, '#ffb02e'); },
  bush(c, k) { const g = mix('#3f9150', '#6bb457', wob(k)); for (const [x, y, r] of [[-0.42, -0.34, 0.34], [0.4, -0.32, 0.33], [0, -0.55, 0.44], [-0.2, -0.3, 0.32], [0.22, -0.3, 0.32]]) disc(c, x, y, r, rgba(shade(g, y < -0.5 ? 0.06 : -0.1))); disc(c, -0.1, -0.68, 0.22, rgba(shade(g, 0.18)), 0.16); },
  tree(c, k) { const g = mix('#3c8c4c', '#77b957', wob(k)); rect(c, -0.045, -0.36, 0.09, 0.36, '#7d5a3a'); for (const [x, y, r] of [[-0.2, -0.5, 0.2], [0.2, -0.49, 0.2], [0, -0.6, 0.26], [-0.1, -0.76, 0.19], [0.12, -0.78, 0.2]]) disc(c, x, y, r, rgba(shade(g, y < -0.7 ? 0.08 : -0.08))); disc(c, -0.08, -0.84, 0.11, rgba(shade(g, 0.2)), 0.08); },
  pine(c, k) { rect(c, -0.03, -0.14, 0.06, 0.14, '#6d4c33'); for (let i = 0; i < 4; i++) { const y = -0.1 - i * 0.21, w = 0.25 - i * 0.052; poly(c, [[-w, y], [w, y], [0, y - 0.31]], rgba(shade(mix('#2f7a52', '#4b9a5c', wob(k)), i * 0.05))); } },
  block(c, k) { const w = 0.3 + 0.25 * wob(k), g = mix('#8fa6c4', '#b7c3d8', wob(k, 1)); rect(c, -w, -1, 2 * w, 1, rgba(g)); rect(c, w * 0.45, -1, w * 0.55, 1, rgba(shade(g, -0.12))); if (wob(k, 2) > 0.5) rect(c, -w * 0.5, -1.09, w * 0.6, 0.09, rgba(shade(g, -0.05))); const n = 5; for (let j = 0; j < n; j++) for (let i = 0; i < 4; i++) rect(c, -w + 0.09 * w + i * 0.47 * w, -0.94 + j * 0.18, 0.26 * w, 0.085, 'rgba(236,246,255,0.5)'); },
  hill(c, k) { const w = 2 + 1.5 * wob(k); path(c, [[-w, 0], ...Array.from({ length: 25 }, (_, i) => { const x = -1 + i / 12; return [x * w, -Math.pow(cos(x * Math.PI / 2), 1.6) * (1 + 0.05 * sin(i * 1.7 + k))]; }), [w, 0]]); c.fillStyle = lin(c, 0, -1, 0, 0, rgba(mix('#7fbd78', '#93c9a4', wob(k, 1))), rgba(mix('#62a566', '#6fb389', wob(k, 1)))); c.fill(); },
  mount(c, k) { const p = [[-1.7, 0], [-1.05, -0.42], [-0.72, -0.4], [-0.3, -0.82], [0, -1], [0.28, -0.76], [0.66, -0.5], [1, -0.44], [1.75, 0]]; poly(c, p, lin(c, 0, -1, 0, 0, '#8ea9cd', '#a9c7dc', 'rgba(182,214,224,0.85)')); poly(c, [[-0.3, -0.82], [0, -1], [0.28, -0.76], [0.14, -0.7], [0.03, -0.78], [-0.1, -0.68], [-0.2, -0.75]], '#ffffff'); poly(c, [[0, -1], [0.28, -0.76], [0.66, -0.5], [1, -0.44], [1.75, 0], [0.5, 0], [0.12, -0.5]], 'rgba(82,112,160,0.22)'); },
};
const KINDS = [[0.012, ['pebble']], [0.14, ['grass', 'grass', 'pebble']], [0.7, ['flower', 'grass', 'flower']], [3, ['bush', 'flower', 'bush']], [22, ['tree', 'pine', 'tree']], [170, ['block']], [900, ['hill']], [1e9, ['mount', 'hill', 'mount']]];
export function drawLand(ctx, size, k, x, y, h, a = 1) {
  if (h < 2 || a <= 0) return; const set = KINDS.find(([s]) => size < s)[1], kind = set[Math.floor(wob(k, 33) * set.length)]; ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y); ctx.scale(h, h); if (wob(k, 5) > 0.5) ctx.scale(-1, 1); LAND[kind](ctx, k); ctx.restore();
}
// a cloud, w pixels wide, its flat bottom at y (each shape is painted once, so it can also be half see-through)
const CLOUDS = [];
const cloudPic = (k) => {
  if (CLOUDS[k]) return CLOUDS[k]; const c = canvas(640, 330), x = c.getContext('2d'), H = [[-0.34, 0.1], [-0.2, 0.17], [0, 0.22], [0.19, 0.17], [0.35, 0.1]].map(([a, r], i) => [a + 0.03 * (wob(k, i) - 0.5), r * (0.82 + 0.4 * wob(k, i + 7))]);
  x.translate(320, 326); x.scale(560, 560); for (const [dx, dy, col, s] of [[0.012, 0, '#c4d8ec', 1], [-0.004, -0.014, '#ffffff', 0.97]]) { x.save(); x.beginPath(); x.rect(-0.6, -0.7, 1.2, 0.7 + dy); x.clip(); x.beginPath(); for (const [a, r] of H) { x.moveTo(a + dx + r * s, -r * 0.85 + dy); x.arc(a + dx, -r * 0.85 + dy, r * s, 0, TAU); } x.rect(-0.36 + dx, -0.12 + dy, 0.72, 0.12); x.fillStyle = col; x.fill(); x.restore(); }
  return (CLOUDS[k] = c);
};
export function drawCloud(ctx, k, x, y, w, a = 1) {
  if (w < 8 || a <= 0) return; const s = w / 560; ctx.save(); ctx.globalAlpha *= a; ctx.drawImage(cloudPic(k % 9), x - 320 * s, y - 326 * s, 640 * s, 330 * s); ctx.restore();
}
