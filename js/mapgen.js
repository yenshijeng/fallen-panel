// fallen-panel M1 — 地圖生成（野外：細胞自動機；地城：房間＋走廊）
(function () {
  const FP = window.FP, T = FP.DATA.TILE;
  const DIR8 = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];

  function blank(w, h, v) { const m = new Uint8Array(w * h); m.fill(v); return m; }

  // 從 (sx,sy) 出發的 BFS 距離圖（只走非牆格）
  function bfs(map, w, h, sx, sy) {
    const dist = new Int16Array(w * h).fill(-1);
    const q = [sx + sy * w]; dist[q[0]] = 0;
    for (let i = 0; i < q.length; i++) {
      const c = q[i], x = c % w, y = (c / w) | 0;
      for (const [dx, dy] of DIR8) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const n = nx + ny * w;
        if (dist[n] >= 0 || map[n] === T.WALL) continue;
        dist[n] = dist[c] + 1; q.push(n);
      }
    }
    return dist;
  }
  FP.bfs = bfs;

  function genField(area, rng) {
    const { w, h } = area;
    let m = blank(w, h, T.FLOOR);
    for (let i = 0; i < w * h; i++) if (rng() < 0.42) m[i] = T.WALL;
    for (let it = 0; it < 4; it++) {
      const n = new Uint8Array(m);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let c = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || m[nx + ny * w] === T.WALL) c++;
        }
        n[x + y * w] = c >= 5 ? T.WALL : T.FLOOR;
      }
      m = n;
    }
    for (let x = 0; x < w; x++) { m[x] = T.WALL; m[x + (h - 1) * w] = T.WALL; }
    for (let y = 0; y < h; y++) { m[y * w] = T.WALL; m[w - 1 + y * w] = T.WALL; }
    // 只保留最大的連通區
    const seen = new Uint8Array(w * h); let best = null;
    for (let i = 0; i < w * h; i++) {
      if (m[i] === T.WALL || seen[i]) continue;
      const d = bfs(m, w, h, i % w, (i / w) | 0), cells = [];
      for (let j = 0; j < w * h; j++) if (d[j] >= 0) { seen[j] = 1; cells.push(j); }
      if (!best || cells.length > best.length) best = cells;
    }
    const keep = new Uint8Array(w * h); best.forEach(c => keep[c] = 1);
    for (let i = 0; i < w * h; i++) if (!keep[i]) m[i] = T.WALL;
    const s = rng.pick(best), sx = s % w, sy = (s / w) | 0;
    return finish(area, m, sx, sy, rng, null);
  }

  function genDungeon(area, rng) {
    const { w, h } = area;
    const m = blank(w, h, T.WALL), rooms = [];
    for (let tries = 0; tries < 80 && rooms.length < 9; tries++) {
      const rw = rng.int(4, 8), rh = rng.int(3, 6);
      const rx = rng.int(1, w - rw - 2), ry = rng.int(1, h - rh - 2);
      if (rooms.some(r => rx <= r.x + r.w + 1 && rx + rw + 1 >= r.x && ry <= r.y + r.h + 1 && ry + rh + 1 >= r.y)) continue;
      rooms.push({ x: rx, y: ry, w: rw, h: rh, cx: rx + (rw >> 1), cy: ry + (rh >> 1) });
      for (let y = ry; y < ry + rh; y++) for (let x = rx; x < rx + rw; x++) m[x + y * w] = T.FLOOR;
    }
    for (let i = 1; i < rooms.length; i++) {
      const a = rooms[i - 1], b = rooms[i];
      const carveH = (x1, x2, y) => { for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) m[x + y * w] = T.FLOOR; };
      const carveV = (y1, y2, x) => { for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) m[x + y * w] = T.FLOOR; };
      if (rng() < 0.5) { carveH(a.cx, b.cx, a.cy); carveV(a.cy, b.cy, b.cx); }
      else { carveV(a.cy, b.cy, a.cx); carveH(a.cx, b.cx, b.cy); }
    }
    const r0 = rooms[0], rl = rooms[rooms.length - 1];
    return finish(area, m, r0.cx, r0.cy, rng, rl, rooms);
  }

  // 放入口、樓梯
  function finish(area, m, sx, sy, rng, lastRoom, rooms) {
    const { w, h } = area;
    const lv = { area, w, h, map: m, start: { x: sx, y: sy }, up: null, down: null, bossRoom: null, rooms: rooms || null };
    const dist = bfs(m, w, h, sx, sy);
    if (area.up) { m[sx + sy * w] = T.UP; lv.up = { x: sx, y: sy }; }
    // 往下的入口：離起點最遠的地板（地城放在最後一個房間）
    if (area.down) {
      let far = -1, fc = 0;
      if (lastRoom) { fc = lastRoom.cx + lastRoom.cy * w; }
      else for (let i = 0; i < w * h; i++) if (dist[i] > far && m[i] === T.FLOOR) { far = dist[i]; fc = i; }
      m[fc] = T.DOWN; lv.down = { x: fc % w, y: (fc / w) | 0 };
    }
    if (area.boss && lastRoom) lv.bossRoom = lastRoom;
    lv.dist = dist;
    // 牆的外觀變化（純裝飾）
    lv.variant = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) lv.variant[i] = (rng() * 4) | 0;
    return lv;
  }

  FP.genLevel = function (area, seed) {
    const rng = FP.RNG(seed);
    return area.type === 'field' ? genField(area, rng) : genDungeon(area, rng);
  };
})();
