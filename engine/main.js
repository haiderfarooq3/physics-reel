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
  if (kind.load) await kind.load({ preset, url: qs.get('preset') }); // files a sim needs before it can start, for example a picture next to the preset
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
  window.PLAN = { width: W, height: H, fps, frames, duration: frames / fps, climax, count: ps.countAtFrame ? ps.countAtFrame(frames) : ps.count, events: ps.events.filter((e) => e.t < frames / fps), curves: ps.curves || {}, checksum: ps.checksum(), proof: ps.proof ? ps.proof() : [], planMs: Math.round(performance.now() - t0), kind: preset.kind, name: preset.name, seed: preset.seed };

  // 2) draw: a second, identical sim stepped forward frame by frame (rewinds by re-creating it)
  const bgCanvas = background(W, H, preset.background || {}, RNG((preset.seed ?? 1) + 991));
  const bloom = makeBloom(W, H);
  const overlay = makeOverlay(preset, W, H);
  let sim = null, simF = 0;
  const seek = (target) => { if (!sim || target < simF) { sim = make(); sim.plannedClimax = climax; simF = 0; } while (simF < target) { sim.step(); simF++; } };
  const st = (fr) => ({ t: fr / fps, count: sim.count, countAt: sim.countAt, climax, duration: frames / fps, winner: sim.winner, note: sim.note });

  // the loop: over the last `end.loop` seconds (0.6 unless the preset says otherwise; false = fade to black) the
  // picture blends into the first frame, so the Short starts again without a jump
  const LOOP = preset.end?.loop === false ? 0 : Math.max(0, Number(preset.end?.loop ?? 0.6)) || 0, loopN = Math.round(LOOP * fps);
  const loopMix = (fr) => { const f0 = frames - loopN; if (loopN < 2 || frames < loopN * 3 || fr < f0) return 0; const k = Math.min(1, (fr - f0 + 1) / (loopN + 1)); return k * k * (3 - 2 * k); };
  const sheet = () => { const k = document.createElement('canvas'); k.width = W; k.height = H; return k; };
  let first = null, firstWords = null, words = null;
  const paint = (fr, text = true) => {
    seek(fr);
    if (ctx.reset) ctx.reset(); // same canvas state at the start of every frame, whatever was drawn before
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.filter = 'none';
    ctx.drawImage(bgCanvas, 0, 0);
    sim.draw(ctx, { t: fr / fps, frame: fr, W, H, climax });
    const bl = preset.bloom || {};
    if (bl.strength) bloom(ctx, c, bl.strength, bl.radius ?? 1);
    if (text) overlay.draw(ctx, st(fr));
  };
  // the words don't cross-dissolve (two titles on top of each other read as a smear): the old ones leave in the first
  // half of the blend, the new ones arrive in the second
  const lay = (pic, a) => { if (a <= 0) return; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none'; ctx.shadowBlur = 0; ctx.globalAlpha = a; ctx.drawImage(pic, 0, 0); ctx.restore(); };
  const ss = (k) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
  window.renderFrame = (fr) => {
    const a = loopMix(fr);
    if (!a) return paint(fr);
    if (!first) { // the first frame, once: its picture and its words
      paint(0, false); first = sheet(); first.getContext('2d', { alpha: false }).drawImage(c, 0, 0);
      firstWords = sheet(); overlay.draw(firstWords.getContext('2d'), st(0));
    }
    paint(fr, false);
    lay(first, a);
    const k = (fr - (frames - loopN) + 1) / (loopN + 1), out = 1 - ss(k * 2);
    if (out > 0) { words = words || sheet(); const g = words.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); overlay.draw(g, st(fr)); lay(words, out); }
    lay(firstWords, ss(k * 2 - 1));
  };
  window.textBoxes = (fr) => { seek(fr); return [...overlay.boxes(st(fr)), ...(sim.boxes ? sim.boxes(fr / fps) : [])]; };
  window.simState = (fr) => { seek(fr); return sim.checksum(); };
  // many seeds, sim only: how each run ends and, for sims that rate their own runs (info().score), how good it is
  window.scanSeeds = (a, b) => { const out = []; for (let seed = a; seed <= b; seed++) { const m = kind.create({ preset: { ...preset, seed }, W, H, fps, format: FORMAT }); let k = 0; while (k < maxF && m.climax == null) { m.step(); k++; } const i = m.info ? m.info() : {}; out.push({ seed, climax: m.climax, score: i.score ?? null, line: i.line ?? `count ${m.count}` }); } return out; };
  window.TIMELINE = { width: W, height: H, fps, frames, duration: frames / fps, climax, planMs: window.PLAN.planMs, loop: loopN / fps };
  window.READY = true;
} catch (e) {
  window.LOAD_ERROR = String((e && e.stack) || e);
}
