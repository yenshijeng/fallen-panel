// fallen-panel M1 — 地圖生成（野外：細胞自動機；地城：房間＋走廊）
(function () {
  const FP = window.FP, T = FP.DATA.TILE;
  const DIR8 = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];

  const SOLID = new Uint8Array(16); FP.DATA.SOLID.forEach(t => SOLID[t] = 1);
  FP.solid = t => SOLID[t] === 1;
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
        if (dist[n] >= 0 || SOLID[map[n]]) continue;
        dist[n] = dist[c] + 1; q.push(n);
      }
    }
    return dist;
  }
  FP.bfs = bfs;

  function genField(area, rng) {
    const { w, h } = area;
    const G = area.gen || {};
    let m = blank(w, h, T.FLOOR);
    for (let i = 0; i < w * h; i++) if (rng() < (G.wall || 0.42)) m[i] = T.WALL;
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
    if (G.water) best = addWater(m, w, h, rng, G.water, best);
    const s = rng.pick(best), sx = s % w, sy = (s / w) | 0;
    return finish(area, m, sx, sy, rng, null);
  }

  // 水窪：在地板上長出一團團水，再把被水隔開的小塊地板也變成水（保證走得通）
  function addWater(m, w, h, rng, chance, floors) {
    let wet = new Uint8Array(w * h);
    for (const i of floors) if (rng() < chance) wet[i] = 1;
    for (let it = 0; it < 3; it++) {
      const n = new Uint8Array(w * h);
      for (const i of floors) {
        const x = i % w, y = (i / w) | 0; let c = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const j = (x + dx) + (y + dy) * w;
          if (wet[j]) c++;
        }
        n[i] = c >= 5 || (wet[i] && c >= 4) ? 1 : 0;
      }
      wet = n;
    }
    for (const i of floors) if (wet[i]) m[i] = T.WATER;
    // 只保留最大的乾地連通區
    const seen = new Uint8Array(w * h); let best = null;
    for (const i of floors) {
      if (m[i] !== T.FLOOR || seen[i]) continue;
      const d = bfs(m, w, h, i % w, (i / w) | 0), cells = [];
      for (let j = 0; j < w * h; j++) if (d[j] >= 0) { seen[j] = 1; cells.push(j); }
      if (!best || cells.length > best.length) best = cells;
    }
    const keep = new Uint8Array(w * h); best.forEach(c => keep[c] = 1);
    for (const i of floors) if (m[i] === T.FLOOR && !keep[i]) m[i] = T.WATER;
    return best;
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
    const lv = { campId: area.camp, area, w, h, map: m, start: { x: sx, y: sy }, up: null, down: null, bossRoom: null, rooms: rooms || null };
    const dist = bfs(m, w, h, sx, sy);
    if (area.up) { m[sx + sy * w] = T.UP; lv.up = { x: sx, y: sy }; }
    let maxD = 0; for (let i = 0; i < w * h; i++) if (dist[i] > maxD) maxD = dist[i];
    // 找離入口距離最接近 target 的地板
    const nearDist = target => {
      let pick = -1, bd = 1e9;
      for (let i = 0; i < w * h; i++) if (m[i] === T.FLOOR && dist[i] >= 0) {
        const d = Math.abs(dist[i] - target);
        if (d < bd) { bd = d; pick = i; }
      }
      return pick;
    };
    const at = i => ({ x: i % w, y: (i / w) | 0 });
    // 往下／往下一區：離起點最遠的地板（地城放在最後一個房間）
    if (area.down || area.next) {
      let fc = lastRoom ? lastRoom.cx + lastRoom.cy * w : nearDist(maxD);
      if (area.next) { m[fc] = T.NEXT; lv.next = at(fc); }
      else { m[fc] = T.DOWN; lv.down = at(fc); }
    }
    // 支線地城入口：中段
    if (area.side) { const c = nearDist(Math.max(8, Math.round(maxD * 0.5))); m[c] = T.DOWN; lv.side = at(c); }
    // 事件點
    if (area.event) {
      let c = -1;
      if (area.eventAt === 'last' && lastRoom) c = lastRoom.cx + lastRoom.cy * w;
      else c = nearDist(Math.round(maxD * (typeof area.eventAt === 'number' ? area.eventAt : 0.5)));
      if (c >= 0) lv.eventPos = at(c);
    }
    if (area.boss && lastRoom) lv.bossRoom = lastRoom;
    lv.dist = dist;
    // 傳送點：離入口 3～6 格的地板（怪物離入口至少 8 格）
    if (area.wp) {
      let pick = -1;
      for (let d = 3; d <= 6 && pick < 0; d++)
        for (let i = 0; i < w * h; i++) if (dist[i] === d && m[i] === T.FLOOR) { pick = i; break; }
      if (pick >= 0) { m[pick] = T.WP; lv.wp = { x: pick % w, y: (pick / w) | 0 }; }
    }
    // 流沙：一小團一小團撒在離入口遠一點的地板上（走得進去，但下一回合動不了）
    const G = area.gen || {};
    if (G.quick) {
      const ev = lv.eventPos ? lv.eventPos.x + lv.eventPos.y * w : -1;
      const ok = i => m[i] === T.FLOOR && dist[i] > 6 && i !== ev;
      const cand = []; for (let i = 0; i < w * h; i++) if (ok(i)) cand.push(i);
      const seeds = Math.round(cand.length * G.quick / 4);
      for (let k = 0; k < seeds && cand.length; k++) {
        const c = rng.pick(cand); m[c] = T.QUICK;
        for (const [dx, dy] of DIR8) { const j = c + dx + dy * w; if (j >= 0 && j < w * h && ok(j) && rng() < 0.45) m[j] = T.QUICK; }
      }
    }
    // 聖光格（M12-3）：一小片一小片的發光石板，離入口遠一點
    if (G.holy) {
      const ev = lv.eventPos ? lv.eventPos.x + lv.eventPos.y * w : -1;
      const ok = i => m[i] === T.FLOOR && dist[i] > 5 && i !== ev;
      const cand = []; for (let i = 0; i < w * h; i++) if (ok(i)) cand.push(i);
      const want = Math.round(cand.length * G.holy); let got = 0;
      for (let k = 0; k < 60 && got < want && cand.length; k++) {
        const q = [rng.pick(cand)], size = 3 + ((rng() * 6) | 0); let n = 0;
        while (q.length && n < size && got < want) {
          const c = q.shift(); if (!ok(c)) continue;
          m[c] = T.HOLY; n++; got++;
          for (const [dx, dy] of DIR8) { const j = c + dx + dy * w; if (j >= 0 && j < w * h && ok(j) && rng() < 0.55) q.push(j); }
        }
      }
    }
    // 潮間帶（M9-3）：低處一大片一大片，離入口遠一點；退潮是地面，漲潮會被淹掉
    if (G.tide) {
      const ev = lv.eventPos ? lv.eventPos.x + lv.eventPos.y * w : -1;
      const ok = i => m[i] === T.FLOOR && dist[i] > 6 && i !== ev;
      const cand = []; for (let i = 0; i < w * h; i++) if (ok(i)) cand.push(i);
      const want = Math.round(cand.length * G.tide); let got = 0; lv.tidal = [];
      // 首領房：先在房間邊上放一片，讓溺死的船長漲潮時有地方潛
      const br = lv.bossRoom, brCells = br ? cand.filter(i => { const x = i % w, y = (i / w) | 0; return x >= br.x - 1 && x <= br.x + br.w && y >= br.y - 1 && y <= br.y + br.h && Math.max(Math.abs(x - br.cx), Math.abs(y - br.cy)) >= 2; }) : [];
      for (let k = 0; k < 40 && got < want && cand.length; k++) {
        const q = [k === 0 && brCells.length ? rng.pick(brCells) : rng.pick(cand)], size = 8 + ((rng() * 14) | 0);
        let n = 0;
        while (q.length && n < size && got < want) {
          const c = q.shift(); if (!ok(c)) continue;
          m[c] = T.TIDE; lv.tidal.push(c); n++; got++;
          for (const [dx, dy] of DIR8) { const j = c + dx + dy * w; if (j >= 0 && j < w * h && ok(j) && rng() < 0.7) q.push(j); }
        }
      }
    }
    // 牆的外觀變化（純裝飾）
    lv.variant = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) lv.variant[i] = (rng() * 4) | 0;
    return lv;
  }

  // 營地：照資料表的字元地圖畫
  const CAMP_CH = { '#': T.WALL, '.': T.FLOOR, ',': T.FLOOR, 'T': T.TENT, 'F': T.FIRE, 'A': T.FIRE, 'O': T.PORTAL, 'W': T.WP, 'B': T.BOX, '>': T.DOWN };
  function genCamp(area, rng) {
    const c = FP.DATA.CAMPS[area.camp], h = c.map.length, w = c.map[0].length;
    const m = blank(w, h, T.WALL), ash = new Uint8Array(w * h);
    const lv = { campId: area.camp, area, w, h, map: m, start: { x: c.start[0], y: c.start[1] }, up: null, down: null, bossRoom: null, rooms: null };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const ch = c.map[y][x], i = x + y * w;
      m[i] = CAMP_CH[ch] !== undefined ? CAMP_CH[ch] : T.FLOOR;
      if (ch === ',') ash[i] = 1;
      if (ch === 'O') lv.portal = { x, y };
      if (ch === 'W') lv.wp = { x, y };
      if (ch === 'B') lv.box = { x, y };
      if (ch === '>') lv.down = { x, y };
      if (ch === 'A') lv.altar = { x, y };
    }
    lv.dist = bfs(m, w, h, lv.start.x, lv.start.y);
    lv.variant = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) lv.variant[i] = ash[i] ? 4 : (rng() * 4) | 0;
    lv.npcs = c.npcs.map(n => Object.assign({}, n));
    return lv;
  }

  FP.genLevel = function (area, seed) {
    const rng = FP.RNG(seed);
    if (area.type === 'camp') return genCamp(area, rng);
    return area.type === 'field' ? genField(area, rng) : genDungeon(area, rng);
  };
})();
