// physics-reel page: loads a preset, plans the whole run (fixed timestep, seeded), then draws any frame on request.
// The renderer (tools/render.mjs) calls window.renderFrame(f), window.textBoxes(f) and reads window.PLAN.
import { makeOverlay } from './core/overlay.js';
import { background, makeBloom } from './core/gfx.js';
import { RNG } from './core/rng.js';

const qs = new URLSearchParams(location.search);
const FORMAT = qs.get('format') || '9:16';
const [W, H] = FORMAT === '16:9' ? [1920, 1080] : [1080, 1920];

try {
  const preset = await (await fetch(qs.get('preset'))).json();
  if (qs.get('seed')) preset.seed = Number(qs.get('seed'));
  const fps = preset.fps || 30;
  const c = document.getElementById('c'); c.width = W; c.height = H;
  const ctx = c.getContext('2d', { alpha: false });
  for (const [fam, file, desc] of [['Lilita', 'LilitaOne-Regular.ttf', {}], ['Rubik', 'Rubik-Variable.ttf', { weight: '300 900' }]]) {
    const f = new FontFace(fam, `url(/engine/fonts/${file})`, desc); await f.load(); document.fonts.add(f);
  }
  const kind = await import(`./sims/${preset.kind}.js`);
  const make = () => kind.create({ preset, W, H, fps, format: FORMAT });

  // 1) plan: run the sim once to the end so the length, the climax and every sound event are known up front
  const t0 = performance.now();
  const ps = make();
  const tail = preset.tail ?? 4, maxF = Math.round((preset.maxDuration ?? 50) * fps);
  let f = 0;
  while (f < maxF) { ps.step(); f++; if (ps.climax != null && ps.t >= ps.climax + tail - 1e-9) break; }
  let climax = ps.climax;
  if (climax == null && ps.finalClimax) climax = ps.finalClimax(); // sims that only know their climax afterwards
  const frames = climax != null ? Math.min(maxF, Math.round((climax + tail) * fps)) : f;
  window.PLAN = { width: W, height: H, fps, frames, duration: frames / fps, climax, count: ps.countAtFrame ? ps.countAtFrame(frames) : ps.count, events: ps.events.filter((e) => e.t < frames / fps), curves: ps.curves || {}, checksum: ps.checksum(), planMs: Math.round(performance.now() - t0), kind: preset.kind, name: preset.name, seed: preset.seed };

  // 2) draw: a second, identical sim stepped forward frame by frame (rewinds by re-creating it)
  const bgCanvas = background(W, H, preset.background || {}, RNG((preset.seed ?? 1) + 991));
  const bloom = makeBloom(W, H);
  const overlay = makeOverlay(preset, W, H);
  let sim = null, simF = 0;
  const seek = (target) => { if (!sim || target < simF) { sim = make(); sim.plannedClimax = climax; simF = 0; } while (simF < target) { sim.step(); simF++; } };
  const st = (fr) => ({ t: fr / fps, count: sim.count, countAt: sim.countAt, climax, duration: frames / fps, winner: sim.winner });

  window.renderFrame = (fr) => {
    seek(fr);
    if (ctx.reset) ctx.reset(); // same canvas state at the start of every frame, whatever was drawn before
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.filter = 'none';
    ctx.drawImage(bgCanvas, 0, 0);
    sim.draw(ctx, { t: fr / fps, frame: fr, W, H, climax });
    const bl = preset.bloom || {};
    if (bl.strength) bloom(ctx, c, bl.strength, bl.radius ?? 1);
    overlay.draw(ctx, st(fr));
  };
  window.textBoxes = (fr) => { seek(fr); return overlay.boxes(st(fr)); };
  window.simState = (fr) => { seek(fr); return sim.checksum(); };
  window.TIMELINE = { width: W, height: H, fps, frames, duration: frames / fps, climax, planMs: window.PLAN.planMs };
  window.READY = true;
} catch (e) {
  window.LOAD_ERROR = String((e && e.stack) || e);
}
