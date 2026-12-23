#!/usr/bin/env node
// physics-reel: satisfying physics-simulation Shorts drawn in code. Free and local (Chromium canvas, ffmpeg).
//   physics-reel doctor                                   check every dependency, print the fix for anything missing
//   physics-reel list                                     the presets that ship with the skill
//   physics-reel new <file.json> [--from pendulum-weld]   copy a preset to make your own look (palette, hook, tune, sim)
//   physics-reel plan <preset> [--seeds 1-20]             run the sim only: length, climax time, final count (fast)
//   physics-reel scan <preset> [--seeds 1-300] [--top 12] many seeds in the real browser; sims that rate their own runs come best first
//   physics-reel still <preset> <t1,t2,..|auto> <out.png> [--scale 0.3] [--seed N]
//   physics-reel check <preset> [out.mp4]                 one PASS or FAIL: text safe zone, same run twice, and with the export
//                                                         size, fps, length, black or frozen frames, loudness, sources, contact sheet
//   physics-reel export <preset> <out.mp4> [--workers 2] [--seed N]
//                                                         1080x1920 30 fps H.264 + AAC at -14 LUFS, then the check (--no-check skips it)
//   physics-reel verify <file.mp4>                        size, fps, codecs, loudness of any finished file
// <preset> is a name from presets/ (e.g. triangle-wheel) or a path to your own .json.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2), cmd = argv[0] || 'help', rest = argv.slice(1);
const opt = (k, d) => { const i = rest.indexOf('--' + k); return i >= 0 ? rest[i + 1] : d; };
const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };
const env = { ...process.env }; delete env.NODE_PATH;
const node = (script, args) => { const r = spawnSync(process.execPath, [path.join(SKILL, 'tools', script), ...args], { stdio: 'inherit', env }); return r.status ?? 1; };

switch (cmd) {
  case 'doctor': {
    let ok = true; const line = (good, what, fix) => { console.log(`  ${good ? 'ok     ' : 'MISSING'} ${what}${good ? '' : `  ->  ${fix}`}`); if (!good) ok = false; };
    const WIN = process.platform === 'win32';
    console.log(`physics-reel doctor (${SKILL})`);
    line(+process.versions.node.split('.')[0] >= 18, `node ${process.versions.node}`, 'install Node 18+');
    line(spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0, 'ffmpeg', WIN ? 'winget install Gyan.FFmpeg' : 'brew install ffmpeg / apt install ffmpeg');
    line(spawnSync('ffprobe', ['-version'], { stdio: 'ignore' }).status === 0, 'ffprobe', 'comes with ffmpeg');
    const req = createRequire(path.join(SKILL, 'package.json'));
    let pw = null; try { pw = req('playwright'); } catch {}
    line(!!pw, 'playwright (skill)', `cd "${SKILL}" && npm install`);
    line(!!pw && exists(pw.chromium.executablePath()), 'chromium for playwright', `cd "${SKILL}" && npx playwright install chromium`);
    for (const f of ['LilitaOne-Regular.ttf', 'Rubik-Variable.ttf']) line(exists(path.join(SKILL, 'engine', 'fonts', f)), `font ${f}`, 'restore engine/fonts from the repo');
    if (pw && exists(pw.chromium.executablePath())) {
      const args = WIN ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] : process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=vulkan', '--enable-features=Vulkan', '--enable-gpu', '--ignore-gpu-blocklist'];
      const b = await pw.chromium.launch({ args }); const p = await b.newPage();
      const r = await p.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return 'none'; const e = gl.getExtension('WEBGL_debug_renderer_info'); return String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); });
      await b.close();
      const soft = /swiftshader|llvmpipe|software|none/i.test(r);
      console.log(`  ${soft ? 'slow   ' : 'ok     '} GPU: ${r}${soft ? '  (software rendering: correct but slower)' : ''}`);
    }
    console.log(ok ? 'all good' : 'fix the MISSING lines above'); process.exit(ok ? 0 : 1);
  }
  case 'list': {
    for (const f of fs.readdirSync(path.join(SKILL, 'presets')).filter((x) => x.endsWith('.json')).sort()) {
      const p = JSON.parse(fs.readFileSync(path.join(SKILL, 'presets', f), 'utf8'));
      console.log(`${f.replace(/\.json$/, '').padEnd(16)} kind ${String(p.kind).padEnd(15)} ${p.about || ''}`);
    }
    break;
  }
  case 'new': {
    const dest = rest[0]; if (!dest) { console.error('usage: physics-reel new <file.json> [--from pendulum-weld]'); process.exit(2); }
    const from = path.join(SKILL, 'presets', `${opt('from', 'pendulum-weld')}.json`), out = path.resolve(dest.endsWith('.json') ? dest : `${dest}.json`);
    if (!exists(from)) { console.error(`no preset ${opt('from')}`); process.exit(1); }
    if (exists(out)) { console.error(`${out} already exists`); process.exit(1); }
    const p = JSON.parse(fs.readFileSync(from, 'utf8')); p.name = path.basename(out, '.json');
    fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(p, null, 2) + '\n');
    console.log(`new preset: ${out} (kind ${p.kind}). Edit hook, palette, audio.melody.tune or sim, then: physics-reel still ${out} auto look.png`);
    break;
  }
  case 'plan': case 'scan': case 'still': case 'check': case 'export': case 'verify':
    process.exit(node('render.mjs', [cmd, ...rest]));
  case 'tune':
    process.exit(node('simrun.mjs', rest));
  default:
    console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 14).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
}
