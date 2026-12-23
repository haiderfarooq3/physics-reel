// physics-reel audio: every sound is synthesized here from the run's events (no samples, no recordings).
// Melodies come from tools/melodies.mjs (public-domain tunes written out by hand). Output: 48 kHz stereo float,
// then render.mjs runs a two-pass ffmpeg loudnorm to -14 LUFS.
import fs from 'node:fs';
import { TUNES, parse, hz, sequence } from './melodies.mjs';

const TAU = Math.PI * 2, SR = 48000;
const db = (x) => Math.pow(10, x / 20);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
function noise(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return (s / 4294967296) * 2 - 1; }; }

// ---------- instruments: (freq, velocity, rnd) -> mono Float32Array ----------
const env = (t, a, d) => Math.min(1, t / a) * Math.exp(-t / d);
const I = {
  bell(f, v) { const n = Math.floor(2.4 * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR, a = Math.min(1, t / 0.0015); o[i] = v * a * (Math.sin(TAU * f * t) * Math.exp(-t / 0.85) + 0.3 * Math.sin(TAU * f * 2 * t) * Math.exp(-t / 0.42) + 0.16 * Math.sin(TAU * f * 3.01 * t) * Math.exp(-t / 0.2) + 0.09 * Math.sin(TAU * f * 5.43 * t) * Math.exp(-t / 0.07)); } return o; },
  glock(f, v) { const n = Math.floor(1.4 * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR, a = Math.min(1, t / 0.001); o[i] = v * a * (Math.sin(TAU * f * t) * Math.exp(-t / 0.45) + 0.25 * Math.sin(TAU * f * 2.76 * t) * Math.exp(-t / 0.12) + 0.12 * Math.sin(TAU * f * 5.4 * t) * Math.exp(-t / 0.04)); } return o; },
  marimba(f, v) { const n = Math.floor(1.0 * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; o[i] = v * Math.min(1, t / 0.001) * (Math.sin(TAU * f * t) * Math.exp(-t / 0.32) + 0.35 * Math.sin(TAU * f * 3.93 * t) * Math.exp(-t / 0.05) + 0.1 * Math.sin(TAU * f * 9.2 * t) * Math.exp(-t / 0.012)); } return o; },
  pluck(f, v, rnd) { const n = Math.floor(1.5 * SR), o = new Float32Array(n), p = Math.max(2, Math.round(SR / f)), buf = new Float32Array(p); for (let i = 0; i < p; i++) buf[i] = rnd(); let k = 0; for (let i = 0; i < n; i++) { const a = buf[k], b = buf[(k + 1) % p]; buf[k] = 0.997 * 0.5 * (a + b); o[i] = a * v * 0.8; k = (k + 1) % p; } return o; },
  // a plucked string with a soft start (pizzicato): the noise it starts from is smoothed all the way round, so fast loud runs don't click
  pizz(f, v, rnd) { const n = Math.floor(0.8 * SR), o = new Float32Array(n), p = Math.max(2, Math.round(SR / f)), buf = new Float32Array(p); for (let i = 0; i < p; i++) buf[i] = rnd(); let lp = 0, mean = 0, top = 1e-6; for (let i = 0; i < 2 * p; i++) { lp += 0.3 * (buf[i % p] - lp); if (i >= p) o[i - p] = lp; } for (let i = 0; i < p; i++) mean += o[i] / p; for (let i = 0; i < p; i++) { buf[i] = o[i] - mean; top = Math.max(top, Math.abs(buf[i])); } let k = 0; for (let i = 0; i < n; i++) { const t = i / SR, a = buf[k] / top, b = buf[(k + 1) % p] / top; buf[k] = 0.996 * 0.5 * (a + b) * top; o[i] = v * 0.8 * a * Math.min(1, t / 0.0012) * Math.exp(-t / 0.45); k = (k + 1) % p; } return o; },
  // a xylophone bar: short and clear, for fast runs
  xylo(f, v) { const n = Math.floor(0.7 * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; o[i] = v * Math.min(1, t / 0.0008) * (Math.sin(TAU * f * t) * Math.exp(-t / 0.17) + 0.42 * Math.sin(TAU * f * 3 * t) * Math.exp(-t / 0.055) + 0.14 * Math.sin(TAU * f * 6.1 * t) * Math.exp(-t / 0.014)); } return o; },
  // one tap, the same every time: 100 or more a second melt into a buzz whose pitch is the number of taps a second
  tap(f, v) { const n = Math.floor(0.045 * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; o[i] = v * Math.min(1, t / 0.0002) * (0.8 * Math.sin(TAU * f * t) * Math.exp(-t / 0.003) + 0.75 * Math.sin(TAU * f * 0.42 * t) * Math.exp(-t / 0.008) + 0.3 * Math.sin(TAU * f * 2.3 * t) * Math.exp(-t / 0.0011)); } return o; },
  bass(f, v) { const n = Math.floor(0.45 * SR), o = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR; ph = (ph + f / SR) % 1; const tri = 4 * Math.abs(ph - 0.5) - 1; o[i] = v * (0.6 * tri + 0.6 * Math.sin(TAU * f * t)) * env(t, 0.004, 0.16); } return o; },
  tick(f, v, rnd) { const n = Math.floor(0.035 * SR), o = new Float32Array(n); let lp = 0; for (let i = 0; i < n; i++) { const t = i / SR, x = rnd(); lp += 0.45 * (x - lp); o[i] = v * (0.55 * (x - lp) * Math.exp(-t / 0.0035) + 0.55 * Math.sin(TAU * f * t) * env(t, 0.0005, 0.01)); } return o; },
  pop(f, v) { const n = Math.floor(0.14 * SR), o = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR; ph += TAU * f * (1 + 1.4 * Math.exp(-t / 0.011)) / SR; o[i] = v * Math.sin(ph) * env(t, 0.0008, 0.045); } return o; },
  thud(f, v, rnd) { const n = Math.floor(0.4 * SR), o = new Float32Array(n); let ph = 0, lp = 0; for (let i = 0; i < n; i++) { const t = i / SR; ph += TAU * f * (1 + 1.3 * Math.exp(-t / 0.018)) / SR; lp += 0.06 * (rnd() - lp); o[i] = v * (Math.sin(ph) * env(t, 0.001, 0.12) + 1.6 * lp * Math.exp(-t / 0.014)); } return o; },
  crunch(f, v, rnd) { const n = Math.floor(0.22 * SR), o = new Float32Array(n); let lp = 0, hp = 0, ph = 0; for (let i = 0; i < n; i++) { const t = i / SR, x = rnd(); lp += 0.5 * (x - lp); hp = x - lp; ph += TAU * f * (1 + 2 * Math.exp(-t / 0.01)) / SR; const grit = (Math.floor(t * 900) % 2 ? 1 : 0.4); o[i] = v * (0.8 * hp * grit * Math.exp(-t / 0.045) + 0.9 * Math.sin(ph) * env(t, 0.001, 0.07)); } return o; },
  chip(f, v, rnd) { const n = Math.floor(0.6 * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; o[i] = v * (Math.sin(TAU * f * t) * env(t, 0.0005, 0.12) + 0.5 * Math.sin(TAU * f * 2.43 * t) * env(t, 0.0005, 0.05) + 0.4 * rnd() * Math.exp(-t / 0.002)); } return o; },
  splash(f, v, rnd) { const n = Math.floor(0.3 * SR), o = new Float32Array(n); let low = 0, band = 0; for (let i = 0; i < n; i++) { const t = i / SR, fc = f * (1 + 2 * Math.exp(-t / 0.03)), k = 2 * Math.sin(Math.PI * Math.min(0.45, fc / SR)); const hi = rnd() - low - 0.4 * band; band += k * hi; low += k * band; o[i] = v * band * env(t, 0.002, 0.07); } return o; },
};
const PERC = new Set(['tick', 'tap', 'pop', 'thud', 'crunch', 'chip', 'splash']);

class Mix {
  constructor(dur) { this.n = Math.ceil((dur + 3) * SR); this.L = new Float32Array(this.n); this.R = new Float32Array(this.n); this.wL = new Float32Array(this.n); this.wR = new Float32Array(this.n); }
  add(t0, s, gain, pan = 0, send = 0.3) {
    const i0 = Math.round(t0 * SR), p = clamp(pan, -1, 1), gl = gain * Math.cos((p + 1) * Math.PI / 4), gr = gain * Math.sin((p + 1) * Math.PI / 4);
    const n = Math.min(s.length, this.n - i0);
    for (let i = Math.max(0, -i0); i < n; i++) { const x = s[i], j = i0 + i; this.L[j] += x * gl; this.R[j] += x * gr; this.wL[j] += x * gl * send; this.wR[j] += x * gr * send; }
  }
}

// Freeverb-style reverb (8 combs + 4 allpasses per channel)
function reverb(inp, size, damp, spread) {
  const n = inp.length, out = new Float32Array(n);
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617].map((d) => ({ b: new Float32Array(Math.round((d + spread) * SR / 44100)), i: 0, f: 0 }));
  const aps = [556, 441, 341, 225].map((d) => ({ b: new Float32Array(Math.round((d + spread) * SR / 44100)), i: 0 }));
  for (let k = 0; k < n; k++) {
    const x = inp[k] * 0.015; let y = 0;
    for (const c of combs) { const o = c.b[c.i]; c.f = o * (1 - damp) + c.f * damp; c.b[c.i] = x + c.f * size; c.i = (c.i + 1) % c.b.length; y += o; }
    for (const a of aps) { const bo = a.b[a.i]; const o = -y + bo; a.b[a.i] = y + bo * 0.5; a.i = (a.i + 1) % a.b.length; y = o; }
    out[k] = y;
  }
  return out;
}

const curveAt = (arr, t, fps) => { if (!arr || !arr.length) return 0; const x = t * fps, i = Math.floor(x); if (i >= arr.length - 1) return arr[arr.length - 1]; if (i < 0) return arr[0]; return arr[i] + (arr[i + 1] - arr[i]) * (x - i); };

export function renderAudio({ events, curves = {}, preset, duration, fps = 30 }) {
  const A = preset.audio || {}, mix = new Mix(duration), rnd = noise((preset.seed ?? 1) * 7919 + 17);
  const evs = [...events].sort((a, b) => a.t - b.t);
  const play = (t, inst, f, v, gainDb, pan, send) => { if (v <= 0 || t < 0 || t > duration) return; mix.add(t, I[inst](f, v, rnd), db(gainDb), pan, send ?? (PERC.has(inst) ? 0.12 : 0.32)); };
  const panOf = (e) => (e && e.x != null ? clamp((e.x - 0.5) * 1.3, -0.8, 0.8) : 0);

  // 1) melody
  const M = A.melody;
  if (M) {
    const tune = TUNES[M.tune]; if (!tune) throw new Error(`unknown tune ${M.tune} (see tools/melodies.mjs)`);
    // grid: beats per event. A note of two grid steps takes two events: the first one plays it, the second one lets it ring
    const notes = M.grid ? sequence(M).flatMap((n) => [n, ...Array(Math.max(0, Math.round(n.beats / M.grid) - 1)).fill(null)]) : sequence(M), tr = M.transpose ?? 0, inst = M.instrument || 'bell';
    if (M.on) {
      // one note per event: the run plays the tune at its own rhythm
      let k = 0;
      let lastT = -9; const list = evs.filter((e) => e.type === M.on).filter((e, i) => i % (M.every ?? 1) === 0).filter((e) => { if (M.max && e.t - lastT < 1 / M.max) return false; lastT = e.t; return true; });
      for (const e of list) {
        const n = notes[k % notes.length], pass = Math.floor(k / notes.length), vel = M.velFrom ? clamp((e[M.velFrom] || 0) / (M.velRef || 1), M.velMin ?? 0.45, 1) : 0.85;
        if (n) play(e.t, inst, hz(n.midi + tr), vel, M.gain ?? -4, panOf(e) * 0.5);
        if (n && (pass >= 1 || (M.harmonyFrom && k + 1 >= M.harmonyFrom)) && M.harmony !== false) { play(e.t, inst, hz(n.midi + tr - 12), vel * 0.6, (M.gain ?? -4) - 5, -panOf(e) * 0.5); }
        // backing: { from, every, steps } per part, counted in notes, so the beat speeds up together with the tune
        const part = (M.backing || []).filter((q) => k + 1 >= q.from).pop();
        if (part && part.steps && (k + 1 - part.from) % (part.every ?? 4) === 0) for (const m of part.steps[((k + 1 - part.from) / (part.every ?? 4)) % part.steps.length]) play(e.t, part.instrument || 'pluck', hz(m), vel * (part.vel ?? 0.9), part.gain ?? -9, 0, 0.3);
        k++;
      }
    } else {
      // continuous: tempo follows a curve (e.g. speed or ball count), loops the tune
      const all = parse(tune.notes), span = all.reduce((s, n) => s + n.beats, 0);
      const curve = M.follow ? curves[M.follow] : null, start = M.start ?? 0, won = M.stopAtClimax ? evs.find((e) => e.type === 'climax') : null, stop = Math.min(duration - (M.stopBefore ?? 0.8), M.stop ?? 1e9, won ? won.t - 0.02 : 1e9);
      let beat = 0, prevBeat = 0; const dt = 1 / 200; let idx = 0, loop = 0;
      const pulse = tune.pulse || [tune.root - 12, tune.root - 5];
      for (let t = start; t < stop; t += dt) {
        let f = 1; if (curve) f = clamp(Math.pow(Math.max(1e-6, curveAt(curve, t, fps)) / (M.followRef || 1), M.followPow ?? 0.5), M.minTempo ?? 1, M.maxTempo ?? 3);
        prevBeat = beat; beat += (tune.bpm * (M.tempo ?? 1) * f / 60) * dt;
        // melody notes
        while (true) { const n = all[idx % all.length], at = n.at + loop * span; if (at > beat) break; if (at >= prevBeat && n.midi != null) play(t, inst, hz(n.midi + tr), M.vel ?? 0.8, M.gain ?? -6, 0, 0.3); idx++; if (idx % all.length === 0) loop++; }
        // pulse on the beat
        if (M.pulse !== false && Math.floor(beat) > Math.floor(prevBeat)) { const b = Math.floor(beat); play(t, 'bass', hz(pulse[b % pulse.length] + (M.pulseTranspose ?? 0)), 0.9, M.pulseGain ?? -10, 0, 0.1); }
      }
      if (tune.bass && M.bass !== false) {
        const bl = parse(tune.bass), bspan = bl.reduce((s, n) => s + n.beats, 0); let bt = start, bb = 0;
        // fixed tempo for bass lines (calm presets)
        const spb = 60 / (tune.bpm * (M.tempo ?? 1));
        for (let loopB = 0; bt < stop; loopB++) for (const n of bl) { const t = start + (loopB * bspan + n.at) * spb; if (t >= stop) { bt = stop; break; } play(t, M.bassInstrument || 'pluck', hz(n.midi), 0.8, M.bassGain ?? -9, 0, 0.35); bt = t; }
      }
    }
  }

  // 2) one-shot sounds tied to events
  for (const S of A.sfx || []) {
    let last = -1, lastI = 0, k = 0;
    const scale = S.scale || null, base = S.base ?? 72;
    for (const e of evs) {
      if (e.type !== S.on) continue;
      k++;
      if (S.every && k % S.every) continue;
      if (S.max && e.t - last < 1 / S.max) continue;
      last = e.t;
      let f = S.pitch ?? 440;
      if (scale) { const step = S.walk === 'count' ? (lastI++) : Math.floor((rnd() * 0.5 + 0.5) * 1e6) /* rnd() is -1..1: map it to 0..1 so the step is never negative */; const oct = Math.floor((step % (scale.length * (S.octaves ?? 2))) / scale.length); f = hz(base + scale[step % scale.length] + 12 * oct); }
      if (S.pitchFrom) f *= clamp(Math.pow((e[S.pitchFrom] || 0) / (S.pitchRef || 1), S.pitchPow ?? 0.25), S.pitchMin ?? 0.7, S.pitchMax ?? 3);
      if (S.vary) f *= 1 + (rnd() * 2 - 1) * S.vary;
      const vel = S.velFrom ? clamp((e[S.velFrom] || 0) / (S.velRef || 1), S.velMin ?? 0.2, 1) : (S.vel ?? 0.8);
      play(e.t, S.sound, f, vel, S.gain ?? -12, panOf(e), S.send);
    }
  }

  // 3) continuous beds: a pad chord and noise beds that follow a curve
  for (const B of A.beds || []) {
    const t0 = B.start ?? 0, t1 = Math.min(duration, B.stop ?? duration), i0 = Math.floor(t0 * SR), i1 = Math.floor(t1 * SR), g = db(B.gain ?? -24);
    if (B.type === 'pad') {
      const oscs = (B.notes || [48, 55]).flatMap((m) => [0.997, 1.003].map((d) => ({ f: hz(m) * d, ph: rnd() * 0.5 + 0.5 })));
      const bend = B.curve ? curves[B.curve] : null; let lp = 0; // with a curve the chord slides like an engine: pitch x (value / ref) ^ pow
      for (let i = i0; i < i1; i++) {
        const t = i / SR, q = bend ? Math.pow(Math.max(0.05, curveAt(bend, t, fps) / (B.ref || 1)), B.pow ?? 1) : 1; let s = 0; for (const o of oscs) { o.ph = (o.ph + (o.f * q) / SR) % 1; s += 2 * o.ph - 1; }
        lp += (B.cut ?? 0.035) * (s / oscs.length - lp); // cut: 0.035 is dark, 0.1 bright enough for a phone
        const a = Math.min(1, (t - t0) / (B.in ?? 2.5)) * Math.min(1, (t1 - t) / (B.out ?? 1.5)) * (0.8 + 0.2 * Math.sin(TAU * 0.15 * t));
        const x = lp * a * g; mix.L[i] += x; mix.R[i] += x; mix.wL[i] += x * 0.6; mix.wR[i] += x * 0.6;
      }
    } else {
      // noise shaped by a curve: whoosh (band moves with the value), rumble (low), water (band + bubbles)
      const curve = curves[B.curve]; let low = 0, band = 0, low2 = 0;
      for (let i = i0; i < i1; i++) {
        const t = i / SR, v = clamp((curve ? curveAt(curve, t, fps) : 1) / (B.ref || 1), 0, B.cap ?? 1.5);
        if (v <= 0.001) { continue; }
        const fc = B.type === 'rumble' ? 90 + 160 * v : B.type === 'water' ? 600 + 900 * v : 250 + 2200 * v;
        const k = 2 * Math.sin(Math.PI * Math.min(0.45, fc / SR)); const x = rnd();
        const hi = x - low - (B.type === 'rumble' ? 0.9 : 0.6) * band; band += k * hi; low += k * band;
        let y = B.type === 'rumble' ? low : band;
        if (B.type === 'rumble') { low2 += 0.02 * (y - low2); y = low2 * 3; }
        const a = Math.min(1, (t - t0) / 0.5) * Math.min(1, (t1 - t) / 0.5) * Math.pow(v, B.pow ?? 1);
        const o = y * a * g; mix.L[i] += o; mix.R[i] += o * (B.type === 'water' ? 0.8 : 1); mix.wL[i] += o * 0.4; mix.wR[i] += o * 0.4;
      }
    }
  }

  // 4) climax: a riser into it, a low boom and a bright chord on it
  const C = A.climax, ce = evs.find((e) => e.type === 'climax');
  if (C && ce) {
    const tc = ce.t, rise = C.rise ?? 1.4; let low = 0, band = 0;
    for (let i = Math.max(0, Math.floor((tc - rise) * SR)); i < Math.floor(tc * SR); i++) {
      const t = i / SR, k0 = clamp((t - (tc - rise)) / rise, 0, 1), fc = 300 + 5000 * k0 * k0, k = 2 * Math.sin(Math.PI * Math.min(0.45, fc / SR));
      const hi = rnd() - low - 0.5 * band; band += k * hi; low += k * band; const o = band * Math.pow(k0, 2.2) * db(C.riseGain ?? -16);
      mix.L[i] += o; mix.R[i] += o; mix.wL[i] += o * 0.5; mix.wR[i] += o * 0.5;
    }
    play(tc, 'thud', 48, 1, (C.gain ?? -4) + 2, 0, 0.5);
    const tune = TUNES[A.melody?.tune] || { root: 48, key: 'C' }, minor = C.chord ? C.chord === 'minor' : /m$/.test(tune.key || '');
    const root = (tune.root ?? 48) + 24 + (C.transpose ?? A.melody?.transpose ?? 0);
    [0, minor ? 3 : 4, 7, 12, minor ? 15 : 16, 19, 24].forEach((iv, j) => play(tc + 0.03 + j * 0.065, C.instrument || 'bell', hz(root + iv), 0.75, (C.gain ?? -4) - 2, (j % 2 ? 0.35 : -0.35), 0.45));
  }

  // 5) the start: a soft breath of air on the very first frame, so the Short never opens on silence (audio.intro: false turns it off)
  if (A.intro !== false) {
    const n0 = Math.floor((A.introLen ?? 0.6) * SR), g = db(A.introGain ?? -18); let low = 0, band = 0;
    for (let i = 0; i < n0; i++) {
      const k0 = i / n0, k = 2 * Math.sin(Math.PI * Math.min(0.45, (400 + 2400 * k0) / SR)), hi = rnd() - low - 0.6 * band; band += k * hi; low += k * band;
      const o = band * Math.min(1, i / (0.012 * SR)) * Math.pow(1 - k0, 1.3) * g; mix.L[i] += o; mix.R[i] += o; mix.wL[i] += o * 0.5; mix.wR[i] += o * 0.5;
    }
  }

  // master: reverb, glue compression, fade out, peak normalise
  const size = A.reverbSize ?? 0.84, damp = 0.28, wet = A.reverb ?? 0.25;
  const rL = reverb(mix.wL, size, damp, 0), rR = reverb(mix.wR, size, damp, 23);
  const n = Math.ceil(duration * SR), L = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0; i < n; i++) { const l = mix.L[i] + rL[i] * wet * 3, r = mix.R[i] + rR[i] * wet * 3; L[i] = Number.isFinite(l) ? l : 0; R[i] = Number.isFinite(r) ? r : 0; }
  let envv = 0; const atk = Math.exp(-1 / (0.004 * SR)), rel = Math.exp(-1 / (0.15 * SR)), thr = A.compThreshold ?? 0.3, ratio = A.compRatio ?? 3;
  let peak0 = 1e-9; for (let i = 0; i < n; i++) peak0 = Math.max(peak0, Math.abs(L[i]), Math.abs(R[i]));
  for (let i = 0; i < n; i++) {
    const x = Math.max(Math.abs(L[i]), Math.abs(R[i])) / peak0; envv = x > envv ? atk * envv + (1 - atk) * x : rel * envv + (1 - rel) * x;
    const gr = envv > thr ? Math.pow(thr / envv, 1 - 1 / ratio) : 1; L[i] *= gr; R[i] *= gr;
  }
  if (A.limit > 0) { // optional: the highest peaks give way by up to this many dB (3 ms ahead, 80 ms back), so that a loud payoff stays louder than the rest instead of being evened out by the loudness pass
    let top = 1e-9; for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(L[i]), Math.abs(R[i])); top *= db(-A.limit);
    const g = new Float32Array(n), up = 1 / (0.003 * SR), back = 1 - Math.exp(-1 / (0.08 * SR)); for (let i = n - 1, a = 1; i >= 0; i--) { a = Math.min(1, a + up, top / Math.max(1e-9, Math.abs(L[i]), Math.abs(R[i]))); g[i] = a; }
    for (let i = 0, a = 1; i < n; i++) { a = Math.min(g[i], a + (1 - a) * back); L[i] *= a; R[i] *= a; }
  }
  const fo = preset.end?.loop === false ? preset.end?.fadeOut ?? 0.7 : Math.min(preset.end?.fadeOut ?? 0.5, 0.5);
  for (let i = Math.max(0, Math.floor((duration - fo - 0.1) * SR)); i < n; i++) { const k = clamp((duration - i / SR) / (fo + 0.1), 0, 1); L[i] *= k; R[i] *= k; }
  let peak = 1e-9; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const norm = 0.89 / peak; for (let i = 0; i < n; i++) { L[i] *= norm; R[i] *= norm; }
  return { sr: SR, L, R };
}

export function writeWav(file, { sr, L, R }) {
  const n = L.length, buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { buf.writeInt16LE(Math.round(clamp(L[i], -1, 1) * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(clamp(R[i], -1, 1) * 32767), 46 + i * 4); }
  fs.writeFileSync(file, buf);
}
