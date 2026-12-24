#!/usr/bin/env node
// physics-reel renderer: plan, stills, checks and the final export, all through headless Chromium (GPU when available).
//   node tools/render.mjs plan   <preset> [--seeds 1-20] [--format F]
//   node tools/render.mjs scan   <preset> [--seeds 1-300] [--top 12] [--workers 2]   many seeds in the real browser, best first
//   node tools/render.mjs still  <preset> <t1,t2,..|auto> <out.png> [--format 9:16|16:9] [--scale 0.3] [--cols 5]
//   node tools/render.mjs check  <preset> [out.mp4] [--sources sources.md] [--format F]   one PASS or FAIL for the look and the file
//   node tools/render.mjs export <preset> <out.mp4> [--format F] [--workers 2] [--crf 18] [--keep-frames] [--no-check]   runs check at the end
//   node tools/render.mjs verify <file.mp4>
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { serve } from './server.mjs';
import { renderAudio, writeWav } from './audio.mjs';
import { qaVideo, printRows, findSources } from './qa.mjs';
import { checkWords, strings, postTexts } from './words.mjs';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(SKILL, 'package.json'));
const GPU_ARGS = process.platform === 'win32' ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu']
  : process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=vulkan', '--enable-features=Vulkan', '--enable-gpu', '--ignore-gpu-blocklist'];

const argv = process.argv.slice(2), cmd = argv[0];
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const flag = (k) => argv.includes('--' + k);
const VALUED = new Set(['--sources', '--format', '--scale', '--workers', '--cols', '--crf', '--seeds', '--seed', '--top']);
const pos = []; for (let i = 0; i < argv.length; i++) { if (VALUED.has(argv[i])) { i++; continue; } if (!argv[i].startsWith('--')) pos.push(argv[i]); }

export function resolvePreset(p) {
  if (!p) return null;
  const cands = [p, `${p}.json`, path.join(SKILL, 'presets', p), path.join(SKILL, 'presets', `${p}.json`)];
  return cands.map((c) => path.resolve(c)).find((c) => fs.existsSync(c) && fs.statSync(c).isFile()) || null;
}

// ffmpeg 6 and newer: hold 1 second instead of 10 of unpacked pictures in memory while the sound catches up
// (about 1 GB less at 1080x1920); older versions don't know the option, so ask first
const SHORTEST = (spawnSync('ffmpeg', ['-hide_banner', '-h', 'long'], { encoding: 'utf8' }).stdout || '').includes('-shortest_buf_duration')
  ? ['-shortest', '-shortest_buf_duration', '1'] : ['-shortest'];
const lufsOf = (file) => { const r = spawnSync('ffmpeg', ['-nostats', '-hide_banner', '-i', file, '-af', 'ebur128=framelog=quiet:peak=true', '-f', 'null', '-'], { encoding: 'utf8' }); const I = /I:\s+(-?[\d.]+) LUFS/.exec(r.stderr || ''), P = /Peak:\s+(-?[\d.]+) dBFS/.exec(r.stderr || ''); return { I: I ? +I[1] : null, peak: P ? +P[1] : null }; };

function verify(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height,r_frame_rate,pix_fmt,sample_rate,channels:format=duration', '-of', 'json', file], { encoding: 'utf8' });
  const j = JSON.parse(r.stdout || '{}'), v = (j.streams || []).find((s) => s.codec_type === 'video'), a = (j.streams || []).find((s) => s.codec_type === 'audio');
  const dur = +(j.format?.duration || 0), L = lufsOf(file), [n, d] = String(v?.r_frame_rate || '0/1').split('/').map(Number);
  const problems = [];
  if (!v || v.codec_name !== 'h264') problems.push('video is not H.264');
  if (v && !((v.width === 1080 && v.height === 1920) || (v.width === 1920 && v.height === 1080))) problems.push(`size ${v.width}x${v.height}`);
  if (Math.abs(n / d - 30) > 0.01) problems.push(`fps ${n}/${d}`);
  if (v && v.pix_fmt !== 'yuv420p') problems.push(`pix_fmt ${v.pix_fmt}`);
  if (!a || a.codec_name !== 'aac') problems.push('audio is not AAC');
  if (L.I == null || Math.abs(L.I + 14) > 1) problems.push(`loudness ${L.I} LUFS (want -14 +/- 1)`);
  if (L.peak != null && L.peak > -0.5) problems.push(`peak ${L.peak} dBFS`);
  console.log(`verify ${path.basename(file)}: ${v?.width}x${v?.height} ${(n / d).toFixed(2)} fps ${v?.codec_name}/${v?.pix_fmt}, ${a?.codec_name} ${a?.sample_rate} Hz ${a?.channels}ch, ${dur.toFixed(2)} s, ${L.I} LUFS, peak ${L.peak} dBFS -> ${problems.length ? 'FAIL: ' + problems.join('; ') : 'PASS'}`);
  return problems.length === 0;
}

if (cmd === 'verify') { process.exit(verify(path.resolve(pos[1])) ? 0 : 1); }

const PRESET_FILE = resolvePreset(pos[1]);
if (!PRESET_FILE) { console.error(`preset not found: ${pos[1]} (give a name from presets/ or a path to a .json file)`); process.exit(2); }
const PRESET = JSON.parse(fs.readFileSync(PRESET_FILE, 'utf8'));
const FORMAT = opt('format', (PRESET.formats || ['9:16'])[0]);

async function start() {
  const { chromium } = require('playwright');
  const srv = await serve({ '/engine/': path.join(SKILL, 'engine'), '/tools/': path.join(SKILL, 'tools'), '/preset/': path.dirname(PRESET_FILE) });
  const browser = await chromium.launch({ args: flag('no-gpu') ? [] : GPU_ARGS });
  return { srv, browser, done: async () => { await browser.close(); await srv.close(); } };
}
async function open(E, seed) {
  const [w, h] = FORMAT === '16:9' ? [1920, 1080] : [1080, 1920];
  const ctx = await E.browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !/willReadFrequently/.test(m.text())) console.log(`  [page ${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => console.log('  [page error]', e.message));
  const q = new URLSearchParams({ preset: `/preset/${path.basename(PRESET_FILE)}`, format: FORMAT }); if (seed != null) q.set('seed', String(seed));
  await page.goto(`http://127.0.0.1:${E.srv.port}/engine/page.html?${q}`);
  await page.waitForFunction(() => window.READY || window.LOAD_ERROR, null, { timeout: 600000 });
  const err = await page.evaluate(() => window.LOAD_ERROR || null);
  if (err) throw new Error('page failed to load: ' + err);
  return page;
}
const gpuName = (page) => page.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return 'none'; const e = gl.getExtension('WEBGL_debug_renderer_info'); return String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); });
const frameB64 = (page, f, type = 'image/jpeg', q = 0.95) => page.evaluate(([ff, ty, qq]) => { window.renderFrame(ff); return document.getElementById('c').toDataURL(ty, qq).split(',')[1]; }, [f, type, q]);
const planOf = (page) => page.evaluate(() => { const p = window.PLAN; const counts = {}; for (const e of p.events) counts[e.type] = (counts[e.type] || 0) + 1; return { ...p, events: undefined, curves: undefined, counts, eventsJson: JSON.stringify(p.events) }; });
const summary = (p) => `${p.duration.toFixed(2)} s (${p.frames} frames), climax ${p.climax == null ? 'NONE' : p.climax.toFixed(2) + ' s'}, final count ${p.count}, events ${JSON.stringify(p.counts)}, plan ${p.planMs} ms`;

if (cmd === 'plan') {
  const E = await start();
  const seeds = opt('seeds') ? (() => { const [a, b] = opt('seeds').split('-').map(Number); return Array.from({ length: (b ?? a) - a + 1 }, (_, i) => a + i); })() : [opt('seed') != null ? Number(opt('seed')) : null];
  for (const s of seeds) { const page = await open(E, s); const p = await planOf(page); console.log(`${PRESET.name || PRESET.kind} seed ${p.seed}: ${summary(p)}`); await page.context().close(); }
  await E.done();
} else if (cmd === 'scan') { // in the browser on purpose: Node rounds sin, pow and hypot a hair differently, so a seed can end another way there
  const E = await start(), [a, b] = String(opt('seeds', '1-300')).split('-').map(Number), top = Number(opt('top', '12')), rows = [], t0 = Date.now();
  const pages = []; for (let i = 0; i < Math.max(1, Number(opt('workers', '2'))); i++) pages.push(await open(E));
  let next = a; await Promise.all(pages.map(async (page) => { while (next <= b) { const s0 = next, s1 = Math.min(b, s0 + 19); next = s1 + 1; rows.push(...await page.evaluate(([x, y]) => window.scanSeeds(x, y), [s0, s1])); } }));
  await E.done(); const fin = rows.filter((r) => r.climax != null).map((r) => r.climax).sort((x, y) => x - y);
  console.log(`${rows.length} seeds in ${((Date.now() - t0) / 1000).toFixed(0)} s: ${fin.length} finish${fin.length ? `, climax ${fin[0].toFixed(1)} to ${fin[fin.length - 1].toFixed(1)} s, median ${fin[fin.length >> 1].toFixed(1)} s` : ''}`);
  rows.sort((x, y) => (y.score ?? -1e9) - (x.score ?? -1e9) || x.seed - y.seed);
  for (const r of rows.slice(0, top)) console.log(`  seed ${String(r.seed).padStart(5)}  ${r.score != null ? `score ${r.score.toFixed(1).padStart(5)}  ` : ''}climax ${r.climax == null ? 'none' : r.climax.toFixed(2) + ' s'}  ${r.line}`);
} else if (cmd === 'still') {
  const spec = String(pos[2] || 'auto'), outPng = path.resolve(pos[3] || 'still.png'), scale = Number(opt('scale', '0.3'));
  const E = await start();
  const page = await open(E, opt('seed'));
  const p = await planOf(page);
  console.log(`gpu: ${await gpuName(page)} | ${summary(p)}`);
  const D = p.duration;
  const times = spec === 'auto' ? [0, D * 0.12, D * 0.28, D * 0.45, D * 0.62, p.climax != null ? p.climax - 0.2 : D * 0.78, p.climax != null ? p.climax + 1.2 : D * 0.9, D - 0.9].map((t) => Math.max(0, Math.min(D - 1 / p.fps, t))) : spec.split(',').map(Number);
  const cols = Number(opt('cols', String(Math.min(times.length, 8))));
  const b64 = await page.evaluate(async ([ts, sc, cols, fps]) => {
    const src = document.getElementById('c'), w = Math.round(src.width * sc), h = Math.round(src.height * sc), pad = 6, rows = Math.ceil(ts.length / cols);
    const sheet = document.createElement('canvas'); sheet.width = cols * (w + pad) + pad; sheet.height = rows * (h + pad + 26) + pad; const x = sheet.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, sheet.width, sheet.height); x.font = '600 17px Arial'; x.fillStyle = '#222';
    const order = ts.map((t, i) => [t, i]).sort((a, b) => a[0] - b[0]);
    for (const [t, i] of order) { const cx = pad + (i % cols) * (w + pad), cy = pad + Math.floor(i / cols) * (h + pad + 26); window.renderFrame(Math.round(t * fps)); x.drawImage(src, cx, cy, w, h); x.fillText(`${t.toFixed(2)}s`, cx + 4, cy + h + 19); }
    return sheet.toDataURL('image/png').split(',')[1];
  }, [times, scale, cols, p.fps]);
  fs.writeFileSync(outPng, Buffer.from(b64, 'base64'));
  console.log('wrote', outPng);
  await E.done();
} else if (cmd === 'check') {
  const E = await start();
  const page = await open(E, opt('seed'));
  const p = await planOf(page);
  const W = p.width, H = p.height, wide = W > H, issues = [], warn = [];
  console.log(`gpu: ${await gpuName(page)} | ${W}x${H} | ${summary(p)}`);
  // Shorts UI: buttons on the right of the lower half, title + description over the bottom fifth, header at the top
  const safe = wide ? { x0: W * 0.04, x1: W * 0.96, y0: H * 0.04, y1: H * 0.96 } : { x0: W * 0.05, x1: W * 0.95, xLow: W * 0.86, yLow: H * 0.45, y0: H * 0.075, y1: H * 0.8 };
  let n = 0;
  for (let f = 0; f < p.frames; f += Math.max(1, Math.round(p.fps / 3))) {
    const boxes = await page.evaluate((ff) => window.textBoxes(ff), f); n++;
    const t = (f / p.fps).toFixed(2);
    for (const b of boxes) {
      const x1 = safe.xLow && b.y + b.h > safe.yLow ? safe.xLow : safe.x1;
      if (b.x < safe.x0 || b.x + b.w > x1 || b.y < safe.y0 || b.y + b.h > safe.y1) issues.push(`${t}s ${b.kind} "${b.text}" outside the safe zone (${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.w)}x${Math.round(b.h)})`);
    }
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i], b = boxes[j]; if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) issues.push(`${t}s "${a.text}" overlaps "${b.text}"`); }
  }
  if (p.climax == null) warn.push('no climax: the run hit maxDuration (raise it or tune the sim)');
  else if (p.climax < 20 || p.climax > 46) warn.push(`climax at ${p.climax.toFixed(1)} s (aim for 25-45 s)`);
  // determinism: a fresh page must plan the same run (state checksum + every event) and draw the same pixels
  const page2 = await open(E, opt('seed'));
  const p2 = await planOf(page2);
  const sameSim = p.checksum === p2.checksum && p.eventsJson === p2.eventsJson;
  const probe = [Math.round(p.frames * 0.15), Math.round(p.frames * 0.55), Math.max(0, (p.climax != null ? Math.round((p.climax + 0.5) * p.fps) : p.frames - 10))].map((f) => Math.min(p.frames - 1, f));
  const sig = (pg, f) => pg.evaluate((ff) => { window.renderFrame(ff); const c = document.getElementById('c'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, B = 24, out = []; for (let by = 0; by < c.height; by += B) for (let bx = 0; bx < c.width; bx += B) { let s = 0, n = 0; for (let y = by; y < Math.min(by + B, c.height); y += 2) for (let x = bx; x < Math.min(bx + B, c.width); x += 2) { const i = (y * c.width + x) * 4; s += d[i] + d[i + 1] + d[i + 2]; n += 3; } out.push(s / n); } return out; }, f);
  const h1 = [], h2 = [];
  for (const f of probe) h1.push(await sig(page, f));
  for (const f of [...probe].reverse()) h2.unshift(await sig(page2, f)); // other order: forces a rewind + re-sim
  let worst = 0; h1.forEach((a, i) => a.forEach((v, j) => { worst = Math.max(worst, Math.abs(v - h2[i][j])); }));
  const det = sameSim && worst < 0.75;
  const uniq = [...new Set(issues)];
  // the hook must be on the very first frame, and something must happen in the first 3 seconds
  const start0 = await page.evaluate(() => window.textBoxes(0).some((b) => b.kind === 'hook')), acts = JSON.parse(p.eventsJson).filter((e) => e.type !== 'climax').map((e) => e.t), act = acts.length ? Math.min(...acts) : null;
  console.log(`text: ${uniq.length ? 'FAIL' : 'PASS'} (${n} samples)`);
  for (const u of uniq.slice(0, 20)) console.log('  -', u);
  if (uniq.length > 20) console.log(`  ... ${uniq.length - 20} more`);
  for (const w of warn) console.log('  warning:', w);
  console.log(`deterministic: ${det} (same run: ${sameSim}, checksum ${crypto.createHash('sha1').update(p.checksum + p.eventsJson).digest('hex').slice(0, 12)}, largest block difference ${worst.toFixed(3)}/255)`);
  await E.done();
  const rows = [{ name: 'text on screen', ok: !uniq.length, detail: uniq.length ? `${uniq.length} problem(s), see above` : 'inside the safe zone, no overlaps' }, { name: 'same run twice', ok: det, detail: det ? 'yes' : 'no: the second run was different' }];
  if (PRESET.hook?.lines?.length) rows.push({ name: 'hook on frame 1', ok: start0, detail: start0 ? 'yes' : 'the hook is not on the first frame (hook.from?)' });
  rows.push({ name: 'fast start', ok: act != null && act <= 3, detail: act == null ? 'nothing ever happens' : `the first hit or merge comes at ${act.toFixed(2)} s${act <= 3 ? '' : ' (make it 3 s or sooner)'}` });
  rows.push({ name: 'payoff', ok: p.climax != null, detail: p.climax == null ? 'no climax: the run hit maxDuration' : `at ${p.climax.toFixed(1)} s` });
  rows.push(...(p.proof || [])); // what the sim promises about its own run (proof() -> [{ name, ok, detail }]), for example that two runs end the same
  // words: nothing about gambling, betting or crypto and no game's name in the preset (tools/words.mjs)
  rows.push({ name: 'words', ...checkWords(strings(PRESET), PRESET.allow) });
  // the finished file: size, fps, length, black and frozen frames, loudness, clicks, sources, a contact sheet next to it
  const file = pos[2] ? path.resolve(pos[2]) : null, needFacts = PRESET.facts ?? !!(PRESET.kind === 'merge-drop' && (PRESET.sim?.flags || PRESET.sim?.clubs));
  if (file) {
    const v = qaVideo(file, { w: W, h: H, fps: p.fps, minDur: 12, maxDur: 60, freeze: 3, startSilence: 0.35, facts: needFacts ? true : false, noFacts: 'no facts to check (a simulation)', sources: opt('sources') ? path.resolve(opt('sources')) : findSources(path.dirname(file), path.dirname(PRESET_FILE)), sheet: file.replace(/\.mp4$/i, '-sheet.jpg') });
    rows.push(...v.rows); const posts = postTexts(path.dirname(file)); if (posts.length) rows.push({ name: 'post texts', ...checkWords(posts, PRESET.allow) }); if (v.dur != null) { const same = Math.abs(v.dur - p.duration) < 0.25; rows.push({ name: 'right file', ok: same, detail: same ? 'its length matches this preset' : `the video is ${v.dur.toFixed(2)} s, this preset makes ${p.duration.toFixed(2)} s: export it again` }); }
  }
  printRows(rows); const bad = rows.filter((q) => !q.ok).map((q) => q.name);
  console.log(bad.length ? `CHECK: FAIL (${bad.join(', ')})` : `CHECK: PASS${file ? '' : ' (the look only: add the exported .mp4 to check the file too)'}`);
  process.exit(bad.length ? 1 : 0);
} else if (cmd === 'export') {
  const outMp4 = path.resolve(pos[2] || `${PRESET.name || PRESET.kind}.mp4`), workers = Math.max(1, Number(opt('workers', '2')));
  const FR = outMp4.replace(/\.mp4$/i, '') + `.frames-${FORMAT.replace(':', 'x')}`;
  fs.rmSync(FR, { recursive: true, force: true }); fs.mkdirSync(FR, { recursive: true });
  const T0 = Date.now();
  const E = await start();
  const first = await open(E, opt('seed'));
  const p = await planOf(first);
  const plan = await first.evaluate(() => ({ events: window.PLAN.events, curves: window.PLAN.curves }));
  console.log(`gpu: ${await gpuName(first)} | ${p.width}x${p.height} @ ${p.fps} fps | ${summary(p)}`);
  const audioOnly = flag('audio-only') && fs.existsSync(outMp4); // re-mix the sound onto an existing render (video stream copied)
  const pages = [first]; if (!audioOnly) for (let i = 1; i < workers; i++) pages.push(await open(E, opt('seed')));
  const t0 = Date.now(), N = p.frames, per = Math.ceil(N / workers); let done = 0;
  if (!audioOnly) await Promise.all(pages.map(async (page, w) => {
    for (let i = w * per; i < Math.min(N, (w + 1) * per); i++) { // contiguous chunks: each worker re-simulates up to its start once
      const b64 = await frameB64(page, i);
      fs.writeFileSync(path.join(FR, `f${String(i).padStart(5, '0')}.jpg`), Buffer.from(b64, 'base64'));
      if (++done % 150 === 0) console.log(`  ${done}/${N} frames, ${((Date.now() - t0) / done).toFixed(0)} ms/frame`);
    }
  }));
  await E.done();
  const framesS = (Date.now() - t0) / 1000;
  console.log(`frames: ${N} in ${framesS.toFixed(1)} s (${(framesS * 1000 / N).toFixed(0)} ms/frame)`);
  // audio: synthesized from the run's events, then two-pass loudness to -14 LUFS
  const raw = FR + '/audio-raw.wav', wav = FR + '/audio.wav';
  const audio = renderAudio({ events: plan.events, curves: plan.curves, preset: PRESET, duration: p.duration, fps: p.fps });
  writeWav(raw, audio);
  const m = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', raw, '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'], { encoding: 'utf8' });
  const js = JSON.parse((/\{[\s\S]*\}/.exec(m.stderr || '') || ['{}'])[0]);
  const ln = js.input_i ? `loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=${js.input_i}:measured_TP=${js.input_tp}:measured_LRA=${js.input_lra}:measured_thresh=${js.input_thresh}:offset=${js.target_offset}:linear=true` : 'loudnorm=I=-14:TP=-1.5:LRA=11';
  const r1 = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', raw, '-af', `${ln},alimiter=limit=0.75:level=0:attack=1:release=60,aresample=48000`, '-ar', '48000', wav], { stdio: 'inherit' });
  if (r1.status !== 0) { console.error('audio loudness pass failed'); process.exit(1); }
  if (audioOnly) {
    const tmpOut = FR + '/remux.mp4';
    const ra = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', outMp4, '-i', wav, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-aac_pns', '0', '-movflags', '+faststart', '-shortest', tmpOut], { stdio: 'inherit' });
    if (ra.status !== 0) { console.error('remux failed'); process.exit(1); }
    fs.copyFileSync(tmpOut, outMp4); fs.rmSync(FR, { recursive: true, force: true });
    console.log(`re-mixed the sound of ${outMp4} in ${((Date.now() - T0) / 1000).toFixed(0)} s`);
    process.exit(verify(outMp4) ? 0 : 1);
  }
  // sound at 320k without noise substitution: at 192k ffmpeg's AAC could push a clean mix over the true-peak limit
  const r2 = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-framerate', String(p.fps), '-i', path.join(FR, 'f%05d.jpg'), '-i', wav, '-map', '0:v:0', '-map', '1:a:0', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709', '-c:v', 'libx264', '-preset', 'medium', '-crf', String(opt('crf', PRESET.crf ?? 18)), '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-r', String(p.fps), '-frames:v', String(N), '-c:a', 'aac', '-b:a', '320k', '-aac_pns', '0', '-movflags', '+faststart', ...SHORTEST, outMp4], { stdio: 'inherit' });
  if (r2.status !== 0) { console.error('ffmpeg encode failed'); process.exit(1); }
  if (!flag('keep-frames')) fs.rmSync(FR, { recursive: true, force: true });
  console.log(`wrote ${outMp4} (${(fs.statSync(outMp4).size / 1e6).toFixed(1)} MB) in ${((Date.now() - T0) / 1000).toFixed(0)} s total`);
  // the whole check straight away, so one command ends in CHECK: PASS or CHECK: FAIL (--no-check: only the old verify line)
  if (flag('no-check')) process.exit(verify(outMp4) ? 0 : 1);
  const keep = ['format', 'seed', 'sources'].flatMap((k) => (opt(k) != null ? ['--' + k, String(opt(k))] : []));
  process.exit(spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'check', pos[1], outMp4, ...keep, ...(flag('no-gpu') ? ['--no-gpu'] : [])], { stdio: 'inherit' }).status ?? 1);
} else {
  console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 8).join('\n'));
}
