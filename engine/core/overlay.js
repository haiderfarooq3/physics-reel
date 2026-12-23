// The words on screen: the hook at the top, the live counter, the payoff banner at the climax, the fade at the end.
// Every box drawn here is also reported to `check` (safe zones + overlaps).
import { clamp, rgba, hex, shade, fitFont, extruded, ease, roundRect } from './gfx.js';

const fill = (s, n, total) => String(s).replace(/\{n\}/g, n.toLocaleString('en-US')).replace(/\{total\}/g, total == null ? '' : total.toLocaleString('en-US'));

export function makeOverlay(preset, W, H) {
  const K = W / 1080, wide = W > H;
  const hook = preset.hook || {}, ctr = preset.counter || {}, end = preset.end || {};
  const L = (wide ? preset.layout16 : null) || {};
  const maxW = W * (wide ? 0.62 : 0.86);

  // measure the hook once (fixed text)
  const meas = document.createElement('canvas').getContext('2d');
  const hookLines = (hook.lines || []).map((text, i) => {
    const size = (hook.sizes || [60, 104])[i] ?? 80;
    const f = fitFont(meas, text, 'Lilita', 400, size * K, maxW, hook.spacing ?? 0.02);
    return { text, size: f.size, w: f.w, color: (hook.colors || ['#ffffff', '#ffd23f'])[i] ?? '#ffffff' };
  });
  const hookY = H * (L.hookY ?? hook.y ?? 0.085), gap = H * (hook.gap ?? 0.008);

  function layoutLines(lines, y0) {
    const out = []; let y = y0;
    for (const ln of lines) { const asc = ln.size * 0.8, desc = ln.size * 0.22; y += asc; out.push({ ...ln, x: W / 2, y, box: { x: W / 2 - ln.w / 2, y: y - asc, w: ln.w, h: asc + desc + ln.size * 0.08 } }); y += desc + gap; }
    return out;
  }
  const hookLaid = layoutLines(hookLines, hookY);

  const cSize = (ctr.size ?? 150) * K, cY = H * (L.counterY ?? ctr.y ?? 0.765), labelSize = (ctr.labelSize ?? 46) * K;
  // counter.decimalsBelow: whole numbers from there on (4.4, 9.7, 24, 180); counter.climaxLabel: other words after the climax
  function counterLayout(value, over) {
    const txt = ctr.format === 'percent' ? `${Math.round(value)}%` : ctr.decimals && !(value >= ctr.decimalsBelow) ? value.toFixed(ctr.decimals) : Math.round(value).toLocaleString('en-US');
    meas.font = `800 ${cSize}px Rubik`;
    const cell = meas.measureText('0').width * 1.02, comma = meas.measureText(',').width, pct = meas.measureText('%').width;
    const ws = [...txt].map((ch) => (ch >= '0' && ch <= '9' ? cell : ch === ',' ? comma : ch === '%' ? pct : meas.measureText(ch).width));
    const tw = ws.reduce((a, b) => a + b, 0);
    meas.font = `400 ${labelSize}px Lilita`;
    const label = ctr.label ? fill(over && ctr.climaxLabel ? ctr.climaxLabel : Math.round(value) === 1 && ctr.labelOne ? ctr.labelOne : ctr.label, value, ctr.total) : '';
    const lw = label ? meas.measureText(label).width * (1 + 0.08) : 0;
    const top = cY - cSize * 0.74, bottom = cY + (label ? labelSize * 1.15 : cSize * 0.06);
    return { txt, ws, tw, label, lw, top, bottom, box: { x: W / 2 - Math.max(tw, lw) / 2, y: top, w: Math.max(tw, lw), h: bottom - top } };
  }

  const bannerLines = (st) => (end.banner || []).map((text, i) => {
    const t = fill(text, st.count, ctr.total).replace('{winner}', st.winner || '').replace('{note}', st.note || '');
    const size = (end.sizes || [92, 120])[i] ?? 100;
    const f = fitFont(meas, t, 'Lilita', 400, size * K, maxW, 0.02);
    return { text: t, size: f.size, w: f.w, color: (end.colors || ['#ffffff', '#ffd23f'])[i] ?? '#ffffff' };
  });

  function state(st) {
    const tc = st.climax;
    const bannerT = tc == null || !end.banner?.length ? -1 : st.t - (tc + (end.delay ?? 0.15));
    let hookA = tc == null || st.t < tc ? 1 : clamp(1 - (st.t - tc) / Math.max(0.1, end.delay ?? 0.15)); // gone before the banner arrives
    if (hook.until != null) hookA *= clamp(1 - (st.t - hook.until) / 0.2); // it leaves early: the sim tells its story in the same place
    if (hook.back && st.duration) hookA = Math.max(hookA, clamp((st.t - (st.duration - hook.back)) / (hook.back * 0.7))); // and it is back for the last moment, when the picture loops by itself
    return { bannerT, hookA };
  }

  return {
    draw(ctx, st) {
      const { bannerT, hookA } = state(st);
      ctx.save();
      // hook
      if (hookA > 0) {
        ctx.globalAlpha = hookA;
        hookLaid.forEach((ln, i) => extruded(ctx, ln.text, ln.x, ln.y, { size: ln.size, color: ln.color, depth: i === hookLaid.length - 1 ? 0.075 : 0.04, depthColor: rgba(shade(ln.color, -0.62)), outline: 0.1, outlineColor: hook.outline || '#000000', spacing: hook.spacing ?? 0.02 }));
        ctx.globalAlpha = 1;
      }
      // banner (replaces the hook at the climax)
      if (bannerT >= 0) {
        const s = ease.back(bannerT / 0.38), a = clamp(bannerT / 0.12);
        const laid = layoutLines(bannerLines(st), hookY);
        const cy = (laid[0].box.y + laid[laid.length - 1].box.y + laid[laid.length - 1].box.h) / 2;
        ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, cy); ctx.scale(s, s); ctx.translate(-W / 2, -cy);
        laid.forEach((ln, i) => extruded(ctx, ln.text, ln.x, ln.y, { size: ln.size, color: ln.color, depth: i === laid.length - 1 ? 0.08 : 0.045, depthColor: rgba(shade(ln.color, -0.62)), outline: 0.1, outlineColor: hook.outline || '#000000', glow: bannerT < 0.6 ? 0.25 * (1 - bannerT / 0.6) : 0, spacing: 0.02 }));
        ctx.restore();
      }
      // counter
      if (ctr.show !== false && st.t >= (ctr.from ?? 0)) {
        const lay = counterLayout(st.count, st.climax != null && st.t >= st.climax);
        const since = st.t - (st.countAt ?? -9), pop = 1 + (ctr.pop ?? 0.12) * Math.exp(-Math.max(0, since) * 13);
        const climaxed = st.climax != null && st.t >= st.climax;
        const col = climaxed ? (ctr.climaxColor || '#ffd23f') : (ctr.color || '#ffffff');
        ctx.save(); ctx.translate(W / 2, cY - cSize * 0.3); ctx.scale(pop, pop); ctx.translate(-W / 2, -(cY - cSize * 0.3));
        ctx.font = `800 ${cSize}px Rubik`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
        let x = W / 2 - lay.tw / 2;
        ctx.lineJoin = 'round'; ctx.lineWidth = cSize * 0.09; ctx.strokeStyle = rgba(ctr.outline || '#000000', 0.85);
        [...lay.txt].forEach((ch, i) => { ctx.strokeText(ch, x + lay.ws[i] / 2, cY); x += lay.ws[i]; });
        ctx.shadowColor = rgba(ctr.glow || col, 0.75); ctx.shadowBlur = cSize * 0.22; ctx.fillStyle = rgba(col);
        x = W / 2 - lay.tw / 2;
        [...lay.txt].forEach((ch, i) => { ctx.fillText(ch, x + lay.ws[i] / 2, cY); x += lay.ws[i]; });
        ctx.restore();
        if (lay.label) {
          ctx.save(); ctx.font = `400 ${labelSize}px Lilita`; ctx.textAlign = 'center'; ctx.letterSpacing = `${(labelSize * 0.08).toFixed(1)}px`;
          ctx.lineJoin = 'round'; ctx.lineWidth = labelSize * 0.16; ctx.strokeStyle = rgba(ctr.outline || '#000000', 0.85); ctx.strokeText(lay.label, W / 2, cY + labelSize * 1.05);
          ctx.fillStyle = rgba(ctr.labelColor || '#ffd23f'); ctx.fillText(lay.label, W / 2, cY + labelSize * 1.05); ctx.restore();
        }
      }
      // fade out at the very end
      const fo = end.loop === false ? end.fadeOut ?? 0.7 : 0; // a looping Short blends into its first frame instead (main.js)
      if (st.duration && st.t > st.duration - fo) { ctx.fillStyle = `rgba(0,0,0,${clamp((st.t - (st.duration - fo)) / fo).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
      ctx.restore();
    },
    boxes(st) {
      const out = [], { bannerT, hookA } = state(st);
      if (hookA > 0) hookLaid.forEach((ln) => out.push({ kind: 'hook', text: ln.text, ...ln.box }));
      if (bannerT >= 0.4) layoutLines(bannerLines(st), hookY).forEach((ln) => out.push({ kind: 'banner', text: ln.text, ...ln.box }));
      if (ctr.show !== false && st.t >= (ctr.from ?? 0)) { const lay = counterLayout(st.count, st.climax != null && st.t >= st.climax); out.push({ kind: 'counter', text: `${lay.txt} ${lay.label}`.trim(), ...lay.box }); }
      return out;
    },
  };
}
