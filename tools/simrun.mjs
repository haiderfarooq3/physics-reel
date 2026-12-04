#!/usr/bin/env node
// Fast headless run of a sim in Node (no drawing) for tuning a preset: prints the counter over time and the climax.
// The browser run (render.mjs plan) is the reference for the final video; this is for quick iteration.
//   node tools/simrun.mjs <preset> [--seed N] [--every 2] [--set sim.key=value ...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const file = [argv[0], `${argv[0]}.json`, path.join(SKILL, 'presets', `${argv[0]}.json`)].find((p) => p && fs.existsSync(p));
const preset = JSON.parse(fs.readFileSync(file, 'utf8'));
if (opt('seed')) preset.seed = Number(opt('seed'));
for (let i = 0; i < argv.length; i++) if (argv[i] === '--set') { const [k, v] = argv[i + 1].split('='); const ks = k.split('.'); let o = preset; for (const kk of ks.slice(0, -1)) o = o[kk] ??= {}; o[ks.at(-1)] = isNaN(Number(v)) ? v : Number(v); }
const kind = await import(pathToFileURL(path.join(SKILL, 'engine', 'sims', `${preset.kind}.js`)).href);
const fps = preset.fps || 30, sim = kind.create({ preset, W: 1080, H: 1920, fps, format: '9:16' });
const maxF = Math.round((preset.maxDuration ?? 50) * fps), every = Number(opt('every', '2')), tail = preset.tail ?? 4;
const t0 = Date.now(); let line = [];
for (let f = 1; f <= maxF; f++) {
  sim.step();
  if (f % Math.round(every * fps) === 0) line.push(`${(f / fps).toFixed(0)}s:${sim.count}`);
  if (sim.climax != null && sim.t >= sim.climax + tail) break;
}
const climax = sim.climax ?? (sim.finalClimax ? sim.finalClimax() : null);
const counts = {}; for (const e of sim.events) counts[e.type] = (counts[e.type] || 0) + 1;
console.log(line.join(' '));
console.log(`seed ${preset.seed}: climax ${climax == null ? 'none' : climax.toFixed(2) + ' s'}, count ${sim.count}, events ${JSON.stringify(counts)}, ${Date.now() - t0} ms`);
