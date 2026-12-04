// Drawing helpers shared by every sim: colours, gradients in OKLab, background, bloom, text.
export const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = { out: (t) => 1 - Math.pow(1 - clamp(t), 3), inOut: (t) => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }, back: (t) => { t = clamp(t); const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); } };

export function hex(h) {
  if (Array.isArray(h)) return h;
  h = String(h).replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgba = (c, a = 1) => { const [r, g, b] = hex(c); return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${+a.toFixed(4)})`; };
export const mix = (a, b, t) => { const A = hex(a), B = hex(b); return [lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)]; };
export const shade = (c, k) => (k >= 0 ? mix(c, [255, 255, 255], k) : mix(c, [0, 0, 0], -k));

// OKLab interpolation keeps gradients bright (no muddy middle)
const s2l = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
const l2s = (c) => 255 * clamp(c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
function toLab([r, g, b]) {
  r = s2l(r); g = s2l(g); b = s2l(b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function fromLab([L, A, B]) {
  const l = Math.pow(L + 0.3963377774 * A + 0.2158037573 * B, 3), m = Math.pow(L - 0.1055613458 * A - 0.0638541728 * B, 3), s = Math.pow(L - 0.0894841775 * A - 1.291485548 * B, 3);
  return [l2s(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), l2s(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), l2s(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
}
export function gradient(stops) {
  const labs = stops.map((s) => toLab(hex(s)));
  if (labs.length === 1) return () => hex(stops[0]);
  return (t) => {
    t = clamp(t) * (labs.length - 1);
    const i = Math.min(labs.length - 2, Math.floor(t)), f = t - i, a = labs[i], b = labs[i + 1];
    return fromLab([lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)]);
  };
}

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }

export function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// Background: vertical gradient, optional centre glow, vignette and a fixed star/dust field. Painted once, reused.
export function background(W, H, bg = {}, rng) {
  const c = canvas(W, H), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H);
  const stops = bg.stops || [bg.top || '#05060c', bg.bottom || '#0b1020'];
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), rgba(s)));
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  if (bg.glow) {
    const [gx, gy] = bg.glowAt || [0.5, 0.45], R = Math.max(W, H) * (bg.glowSize || 0.55);
    const rg = x.createRadialGradient(W * gx, H * gy, 0, W * gx, H * gy, R);
    rg.addColorStop(0, rgba(bg.glow, bg.glowAlpha ?? 0.35)); rg.addColorStop(1, rgba(bg.glow, 0));
    x.fillStyle = rg; x.fillRect(0, 0, W, H);
  }
  if (bg.dots && rng) {
    for (let i = 0; i < bg.dots; i++) { x.fillStyle = rgba(bg.dotColor || '#ffffff', rng.range(0.03, bg.dotAlpha ?? 0.18)); const r = rng.range(0.6, 1.8); x.beginPath(); x.arc(rng() * W, rng() * H, r, 0, Math.PI * 2); x.fill(); }
  }
  if (bg.grid) {
    x.strokeStyle = rgba(bg.grid.color || '#ffffff', bg.grid.alpha ?? 0.04); x.lineWidth = 1.5; const s = bg.grid.size || 90;
    for (let gx = (W / 2) % s; gx < W; gx += s) { x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, H); x.stroke(); }
    for (let gy = (H / 2) % s; gy < H; gy += s) { x.beginPath(); x.moveTo(0, gy); x.lineTo(W, gy); x.stroke(); }
  }
  const v = bg.vignette ?? 0.45;
  if (v > 0) {
    const vg = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.62);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(0,0,0,${v})`);
    x.fillStyle = vg; x.fillRect(0, 0, W, H);
  }
  return c;
}

// Cheap bloom: blur a 1/4 and a 1/8 size copy of the frame and add them back with 'lighter'.
export function makeBloom(W, H) {
  const a = canvas(W / 4, H / 4), b = canvas(W / 8, H / 8), ax = a.getContext('2d'), bx = b.getContext('2d');
  return (ctx, src, strength = 0.8, radius = 1) => {
    if (strength <= 0) return;
    ax.globalCompositeOperation = 'copy'; ax.filter = `blur(${(2.5 * radius).toFixed(2)}px)`; ax.drawImage(src, 0, 0, a.width, a.height); ax.filter = 'none';
    bx.globalCompositeOperation = 'copy'; bx.filter = `blur(${(3.5 * radius).toFixed(2)}px)`; bx.drawImage(a, 0, 0, b.width, b.height); bx.filter = 'none';
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(strength * 0.55); ctx.drawImage(a, 0, 0, W, H);
    ctx.globalAlpha = clamp(strength * 0.6); ctx.drawImage(b, 0, 0, W, H);
    ctx.restore();
  };
}

// Pre-rendered round sprites (much faster than arc() for thousands of balls)
export function ballSprite(r, color, style = 'glossy') {
  const s = Math.ceil(r * 2 + 4), c = canvas(s, s), x = c.getContext('2d'), m = s / 2;
  const col = hex(color);
  if (style === 'flat') { x.fillStyle = rgba(col); x.beginPath(); x.arc(m, m, r, 0, Math.PI * 2); x.fill(); return c; }
  const g = x.createRadialGradient(m - r * 0.35, m - r * 0.4, r * 0.1, m, m, r);
  g.addColorStop(0, rgba(shade(col, 0.55))); g.addColorStop(0.45, rgba(col)); g.addColorStop(1, rgba(shade(col, -0.35)));
  x.fillStyle = g; x.beginPath(); x.arc(m, m, r, 0, Math.PI * 2); x.fill();
  return c;
}

export function fitFont(ctx, text, family, weight, size, maxW, spacing = 0) {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  let w = ctx.measureText(text).width + spacing * s * (text.length - 1);
  if (w > maxW) { s = Math.floor(s * maxW / w); ctx.font = `${weight} ${s}px ${family}`; w = ctx.measureText(text).width + spacing * s * (text.length - 1); }
  return { size: s, w };
}

// Text with a solid extruded "sticker" depth, the hook style of this kit
export function extruded(ctx, text, x, y, { size, family = 'Lilita', weight = 400, color = '#fff', depth = 0.07, depthColor, outline = 0, outlineColor = '#000', glow = 0, glowColor, spacing = 0 }) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${family}`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  if (spacing) ctx.letterSpacing = `${(spacing * size).toFixed(1)}px`;
  const dc = depthColor || rgba(shade(color, -0.55));
  const steps = Math.max(1, Math.round(depth * size / 2));
  if (outline) { ctx.lineJoin = 'round'; ctx.strokeStyle = rgba(outlineColor); ctx.lineWidth = outline * size; for (let i = steps; i >= 0; i--) ctx.strokeText(text, x, y + i * 2); }
  ctx.fillStyle = dc; for (let i = steps; i >= 1; i--) ctx.fillText(text, x, y + i * 2);
  if (glow) { ctx.shadowColor = rgba(glowColor || color, 0.9); ctx.shadowBlur = glow * size; }
  ctx.fillStyle = typeof color === 'string' ? color : rgba(color); ctx.fillText(text, x, y);
  ctx.restore();
}
