// maze-flood: a funnel pours water into a maze shaped like a diamond (or hourglass, circle). Each unit of water falls,
// spreads along whatever holds it up, drops into the nearest opening and settles at the bottom of the first basin it
// can't leave, so dead ends fill from the bottom up and the water finds its own way down. When the maze is full the
// gate at the bottom opens and it drains. A cellular fill on a fine grid, a seeded maze (recursive backtracker).
import { RNG } from '../core/rng.js';
import { rgba, hex, shade, mix, clamp, ease, canvas as mkCanvas } from '../core/gfx.js';

export function create({ preset, W, H, fps }) {
  const P = preset.sim || {}, pal = preset.palette || {};
  const rng = RNG(preset.seed ?? 1);
  const K = Math.min(W, H) / 1080;
  const cols = P.cols ?? 21, rows = P.rows ?? 27, sub = P.sub ?? 3;
  const BW = 2 * cols + 1, BH = 2 * rows + 1;
  const blk = Math.min((P.width ?? 900) * K / BW, (P.height ?? 1080) * K / BH), cellPx = blk / sub;
  const ox = W / 2 - (BW * blk) / 2, oy = H * (P.top ?? 0.235);
  // mask
  const shape = P.shape ?? 'diamond';
  const inside = (i, j) => {
    const u = (i + 0.5) / cols * 2 - 1, v = (j + 0.5) / rows * 2 - 1;
    if (shape === 'hourglass') return Math.abs(u) <= 0.2 + 0.8 * Math.abs(v) + 0.04;
    if (shape === 'circle') return u * u + v * v <= 1.04;
    return Math.abs(u) + Math.abs(v) * 0.92 <= 1.08; // diamond
  };
  // maze: recursive backtracker over the masked cells
  const cellIn = [], open = new Uint8Array(BW * BH);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) cellIn[j * cols + i] = inside(i, j);
  let top = -1, bottom = -1;
  for (let j = 0; j < rows && top < 0; j++) for (let i = 0; i < cols; i++) if (cellIn[j * cols + i] && Math.abs(i - (cols - 1) / 2) < 1) { top = j * cols + i; break; }
  for (let j = rows - 1; j >= 0 && bottom < 0; j--) for (let i = 0; i < cols; i++) if (cellIn[j * cols + i] && Math.abs(i - (cols - 1) / 2) < 1) { bottom = j * cols + i; break; }
  const seen = new Uint8Array(cols * rows), stack = [top]; seen[top] = 1;
  const B = (bx, by) => by * BW + bx;
  open[B(2 * (top % cols) + 1, 2 * Math.floor(top / cols) + 1)] = 1;
  while (stack.length) {
    const c = stack[stack.length - 1], ci = c % cols, cj = Math.floor(c / cols), nb = [];
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = ci + di, nj = cj + dj; if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue; const k = nj * cols + ni; if (!cellIn[k] || seen[k]) continue; nb.push([k, di, dj]); }
    if (!nb.length) { stack.pop(); continue; }
    const [k, di, dj] = nb[Math.floor(rng() * nb.length)];
    seen[k] = 1; open[B(2 * ci + 1 + di, 2 * cj + 1 + dj)] = 1; open[B(2 * (k % cols) + 1, 2 * Math.floor(k / cols) + 1)] = 1; stack.push(k);
  }
  const entryB = [2 * (top % cols) + 1, 2 * Math.floor(top / cols)], exitB = [2 * (bottom % cols) + 1, 2 * Math.floor(bottom / cols) + 2];
  open[B(...entryB)] = 1; // the inlet; the outlet stays shut until the maze is full

  // fluid grid
  const FW = BW * sub, FH = BH * sub, F = (x, y) => y * FW + x;
  const solid = new Uint8Array(FW * FH), water = new Uint8Array(FW * FH);
  for (let by = 0; by < BH; by++) for (let bx = 0; bx < BW; bx++) if (!open[B(bx, by)]) for (let y = 0; y < sub; y++) for (let x = 0; x < sub; x++) solid[F(bx * sub + x, by * sub + y)] = 1;
  const src = [entryB[0] * sub + Math.floor(sub / 2), entryB[1] * sub];
  let openCells = 0; for (let i = 0; i < FW * FH; i++) if (!solid[i]) openCells++;
  // everything above the inlet row is outside the maze
  const free = (x, y) => x >= 0 && y >= 0 && x < FW && y < FH && !solid[F(x, y)] && !water[F(x, y)];
  const order = [], paths = []; let tie = 0, lastBasinY = -1;
  const events = [], curves = { flow: [] };

  // a pool: the water cells connected to `start`; the next water goes to the lowest open cell touching it
  const stamp = new Int32Array(FW * FH); let gen = 0; const queue = new Int32Array(FW * FH);
  function lowestTouching(start, x0) {
    gen++; let qh = 0, qt = 0; queue[qt++] = start; stamp[start] = gen; let bx = -1, by = -1, bd = 1e9;
    while (qh < qt) {
      const c = queue[qh++], x = c % FW, y = (c - x) / FW;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= FW || ny >= FH) continue;
        const n = ny * FW + nx; if (stamp[n] === gen) continue; stamp[n] = gen;
        if (solid[n]) continue;
        if (water[n]) { queue[qt++] = n; continue; }
        const d = Math.abs(nx - x0);
        if (ny > by || (ny === by && d < bd)) { bx = nx; by = ny; bd = d; }
      }
    }
    return [bx, by];
  }
  function pourOne() {
    let x = src[0], y = src[1]; const path = [[x, y]];
    if (!free(x, y)) return false;
    for (let guard = 0; guard < 20000; guard++) {
      if (free(x, y + 1)) { y++; path.push([x, y]); continue; }
      let pool = y + 1 < FH && water[F(x, y + 1)] ? F(x, y + 1) : -1;
      if (pool < 0) {
        // on solid ground: run along the row to the nearest drop (or to the edge of a pool)
        let dl = -1, dr = -1, wl = -1, wr = -1;
        for (let xx = x - 1; xx >= 0; xx--) { if (water[F(xx, y)]) { wl = xx; break; } if (!free(xx, y)) break; if (free(xx, y + 1) || water[F(xx, y + 1)]) { dl = xx; break; } }
        for (let xx = x + 1; xx < FW; xx++) { if (water[F(xx, y)]) { wr = xx; break; } if (!free(xx, y)) break; if (free(xx, y + 1) || water[F(xx, y + 1)]) { dr = xx; break; } }
        if (dl >= 0 || dr >= 0) { const nx = dl >= 0 && dr >= 0 ? ((x - dl < dr - x || (x - dl === dr - x && (tie++ & 1))) ? dl : dr) : dl >= 0 ? dl : dr; path.push([nx, y]); x = nx; continue; }
        if (wl >= 0 || wr >= 0) pool = F(wl >= 0 && (wr < 0 || x - wl <= wr - x) ? wl : wr, y);
        else break; // a flat dead end: settle here
      }
      // landed on (or next to) a pool: go to the lowest open cell touching it; if that cell has nothing under it, the water spills on
      const [nx, ny] = lowestTouching(pool, x);
      if (nx < 0) break;
      if (nx === x && ny === y) break;
      path.push([nx, ny]); x = nx; y = ny;
      if (!free(x, y + 1)) break;
    }
    water[F(x, y)] = 1; order.push(F(x, y));
    // keep only the corners of the path (where it turns)
    const turns = [path[0]]; for (let i = 1; i < path.length - 1; i++) { const [ax, ay] = path[i - 1], [bx, by] = path[i], [cx2, cy2] = path[i + 1]; if ((bx - ax) * (cy2 - by) !== (by - ay) * (cx2 - bx)) turns.push(path[i]); } turns.push(path[path.length - 1]); paths.push(turns);
    return true;
  }
  // pour the whole run up front (cheap), so the pace and the percentage are exact; step() reveals it
  while (order.length < openCells && pourOne()) {}
  const total = order.length, fillTime = P.fillTime ?? 30, perFrame = total / (fillTime * fps);
  let t = 0, count = 0, countAt = -9, climax = null, full = false, fullAt = 0, drained = 0, shown = 0, acc = 0, lastPath = [];
  return {
    get t() { return t; }, get count() { return count; }, get countAt() { return countAt; }, get climax() { return climax; },
    events, curves,
    step() {
      t += 1 / fps;
      if (!full && t > (P.startAt ?? 0.6)) {
        acc += perFrame; const k = Math.floor(acc); acc -= k; const before = shown; shown = Math.min(total, shown + k);
        if (shown > before) { lastPath = paths[shown - 1]; const y = Math.floor(order[shown - 1] / FW); if (Math.abs(y - lastBasinY) > sub * 2) { events.push({ t: +t.toFixed(4), type: 'drip', y }); lastBasinY = y; } }
        const pct = Math.floor((100 * shown) / total);
        if (pct !== count) { count = pct; countAt = t; }
        if (shown >= total) { full = true; fullAt = t; climax = t; events.push({ t: +t.toFixed(4), type: 'climax', n: 100 }); }
        curves.flow.push(shown > before ? 1 : 0);
      } else if (full && t > fullAt + (P.drainAfter ?? 1.0)) {
        drained = Math.min(total, drained + Math.ceil(total / ((P.drainTime ?? 2.6) * fps)));
        curves.flow.push(drained < total ? 1.4 : 0);
      } else curves.flow.push(0);
    },
    checksum() { let s = 0; for (let i = 0; i < shown; i++) s = (s * 31 + order[i]) % 1000000007; return `${shown}|${total}|${s}|${drained}|${t.toFixed(4)}`; },
    draw(ctx, { t: now }) {
      const wallC = hex(pal.wall || '#2e3d52'), waterC = hex(pal.water || '#19c9ff'), deep = hex(pal.deep || '#0a63ff');
      // walls (cached)
      if (!this._walls) {
        const c = mkCanvas(W, H), x = c.getContext('2d');
        x.fillStyle = rgba(shade(wallC, -0.55)); x.fillRect(ox, oy, BW * blk, BH * blk);
        for (let by = 0; by < BH; by++) for (let bx = 0; bx < BW; bx++) {
          if (open[B(bx, by)]) continue;
          const touches = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([a, b2]) => { const X2 = bx + a, Y2 = by + b2; return X2 >= 0 && Y2 >= 0 && X2 < BW && Y2 < BH && open[B(X2, Y2)]; });
          if (!touches) continue;
          x.fillStyle = rgba(wallC); x.fillRect(ox + bx * blk - 0.5, oy + by * blk - 0.5, blk + 1, blk + 1);
        }
        // clear everything that is not a wall next to the maze (outside the shape)
        const m = mkCanvas(W, H), mx = m.getContext('2d');
        for (let by = 0; by < BH; by++) for (let bx = 0; bx < BW; bx++) { const ci = Math.floor((bx - 1) / 2), cj = Math.floor((by - 1) / 2); const near = [[0, 0], [1, 0], [0, 1], [1, 1]].some(([a, b2]) => { const i2 = Math.floor((bx - 1 + a) / 2), j2 = Math.floor((by - 1 + b2) / 2); return i2 >= 0 && j2 >= 0 && i2 < cols && j2 < rows && cellIn[j2 * cols + i2]; }); if (near) { mx.fillStyle = '#000'; mx.fillRect(ox + bx * blk - 1, oy + by * blk - 1, blk + 2, blk + 2); } }
        x.globalCompositeOperation = 'destination-in'; x.drawImage(m, 0, 0); x.globalCompositeOperation = 'source-over';
        this._walls = c;
        this._water = mkCanvas(W, H); this._drawn = 0; this._cleared = 0;
      }
      // funnel above the inlet, emptying as it pours
      const fx0 = ox + entryB[0] * blk + blk / 2, fy0 = oy + entryB[1] * blk, fw = (P.funnel ?? 300) * K, fh = (P.funnelH ?? 150) * K;
      const left = full ? 0 : 1 - (t - (P.startAt ?? 0.6)) / fillTime;
      ctx.save();
      ctx.beginPath(); ctx.moveTo(fx0 - fw / 2, fy0 - fh - 10 * K); ctx.lineTo(fx0 + fw / 2, fy0 - fh - 10 * K); ctx.lineTo(fx0 + blk * 0.6, fy0 - 6 * K); ctx.lineTo(fx0 - blk * 0.6, fy0 - 6 * K); ctx.closePath();
      ctx.fillStyle = rgba(shade(wallC, -0.4)); ctx.fill(); ctx.lineWidth = 4 * K; ctx.strokeStyle = rgba(shade(wallC, 0.25)); ctx.stroke();
      if (left > 0) { const lv = clamp(left), yTop = fy0 - 6 * K - (fh + 4 * K) * Math.sqrt(lv), wTop = blk * 1.2 + (fw - blk * 1.2) * Math.sqrt(lv); ctx.beginPath(); ctx.moveTo(fx0 - wTop / 2, yTop); ctx.lineTo(fx0 + wTop / 2, yTop); ctx.lineTo(fx0 + blk * 0.55, fy0 - 8 * K); ctx.lineTo(fx0 - blk * 0.55, fy0 - 8 * K); ctx.closePath(); const g = ctx.createLinearGradient(0, yTop, 0, fy0); g.addColorStop(0, rgba(waterC)); g.addColorStop(1, rgba(deep)); ctx.fillStyle = g; ctx.fill(); }
      ctx.restore();
      ctx.drawImage(this._walls, 0, 0);
      // water layer, drawn incrementally (cells in fill order; cleared in reverse when it drains)
      const wx = this._water.getContext('2d');
      while (this._drawn < shown) { const c = order[this._drawn++], x = c % FW, y = Math.floor(c / FW), d = clamp(y / FH); wx.fillStyle = rgba(mix(waterC, deep, d * 0.7)); wx.fillRect(ox + x * cellPx - 0.4, oy + y * cellPx - 0.4, cellPx + 0.8, cellPx + 0.8); }
      while (this._cleared < drained) { const c = order[total - 1 - this._cleared++], x = c % FW, y = Math.floor(c / FW); wx.clearRect(ox + x * cellPx - 0.5, oy + y * cellPx - 0.5, cellPx + 1, cellPx + 1); }
      ctx.drawImage(this._water, 0, 0);
      // the stream: the path the latest water took, from the funnel to where it settled
      if (!full && lastPath.length > 1 && t > (P.startAt ?? 0.6)) {
        // the stream follows the corners of the latest unit's path
        ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = rgba(shade(waterC, 0.35), 0.95); ctx.lineWidth = cellPx * 0.9;
        ctx.beginPath(); lastPath.forEach(([x, y], i) => { const X = ox + (x + 0.5) * cellPx, Y = oy + (y + 0.5) * cellPx; i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(fx0, fy0 - 8 * K); ctx.lineTo(ox + (lastPath[0][0] + 0.5) * cellPx, oy + (lastPath[0][1] + 0.5) * cellPx); ctx.stroke(); ctx.restore();
      }
      // gate at the bottom: shut until the maze is full, then the water pours out
      const gx = ox + exitB[0] * blk, gy = oy + exitB[1] * blk;
      const openK = full ? clamp((t - fullAt - (P.drainAfter ?? 1.0) + 0.3) / 0.3) : 0;
      ctx.fillStyle = rgba(pal.gate || '#ffd23f', 1 - openK); ctx.fillRect(gx + 2 * K, gy + blk * 0.2, blk - 4 * K, blk * 0.6);
      if (openK > 0 && drained < total) { const fall = (H - gy) * clamp((t - fullAt - (P.drainAfter ?? 1.0)) / 0.5); ctx.fillStyle = rgba(shade(waterC, 0.2), 0.95); ctx.fillRect(gx + blk * 0.2, gy, blk * 0.6, fall); }
    },
  };
}
