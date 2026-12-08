// fallen-panel M1 — 遊戲引擎（不碰畫面；ui.js 負責顯示）
(function () {
  const FP = window.FP, D = FP.DATA, T = D.TILE;
  const E = FP.E = {};
  const DIR8 = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  const BAG_MAX = 20;
  let S = null, uid = 1;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const R = () => S.rng;

  function log(text, cls) {
    S.log.push({ text, cls: cls || '', turn: S.turn });
    S.logSeq = (S.logSeq || 0) + 1;
    if (S.log.length > 80) S.log.shift();
  }

  // ---------- 物品 ----------
  function rollRange(r, ilvl, scale) {
    const bonus = scale ? Math.floor((ilvl - 1) / 2) : 0;
    return R().int(r[0] + bonus, r[1] + bonus);
  }
  function slotGroup(slot) { return slot === 'ring1' || slot === 'ring2' ? 'ring' : slot; }

  function makeItem(baseId, ilvl, rarity) {
    const b = D.BASES[baseId];
    if (b.magicOnly) rarity = 'magic';
    const it = { uid: uid++, kind: 'gear', base: baseId, slot: b.slot, ch: b.ch, rarity, ilvl, mods: {}, affixText: [] };
    if (b.dmg) it.dmg = b.dmg.slice();
    if (b.def) it.def = R().int(b.def[0], b.def[1]);
    let pre = null, suf = null;
    if (rarity === 'magic') {
      const pres = D.PREFIXES.filter(a => a.slots.includes(b.slot));
      const sufs = D.SUFFIXES.filter(a => !a.slots || a.slots.includes(b.slot));
      const roll = R()();
      if (roll < 0.4 && pres.length) pre = R().pick(pres);
      else if (roll < 0.75) suf = R().pick(sufs);
      else { if (pres.length) pre = R().pick(pres); suf = R().pick(sufs); }
      for (const a of [pre, suf]) {
        if (!a) continue;
        const v = rollRange(a.v, ilvl, a.scale);
        it.mods[a.key] = (it.mods[a.key] || 0) + v;
        it.affixText.push(a.fmt.replace('{v}', v));
      }
    }
    it.name = (pre ? pre.name : '') + b.name + (suf ? suf.name : '');
    return it;
  }
  function randomGear(ilvl, rarity) {
    // 戒指、護符只在擲出藍裝時才會出現（避免白裝擲到首飾被強制變藍）
    const ids = Object.keys(D.BASES).filter(k => D.BASES[k].lvl <= ilvl && (rarity === 'magic' || !D.BASES[k].magicOnly));
    return makeItem(R().pick(ids), ilvl, rarity);
  }
  function potion(type) { return { uid: uid++, kind: 'pot', type, name: D.POTIONS[type].name, ch: D.POTIONS[type].ch }; }
  E.itemLines = function (it) {
    const L = [];
    if (it.dmg) L.push(`傷害 ${it.dmg[0]}–${it.dmg[1]}`);
    if (it.def) L.push(`防禦 ${it.def}`);
    return L.concat(it.affixText || []);
  };

  // ---------- 角色數值 ----------
  function recalc() {
    const p = S.p, lv = p.lvl;
    const st = { str: p.base.str + (lv - 1), dex: p.base.dex + (lv - 1), vit: p.base.vit + (lv - 1), ene: p.base.ene,
      edPct: 0, defPct: 0, fire: 0, cold: 0, ar: 0, hp: 0, ls: 0, def: 0, dmin: 1, dmax: 3 };
    for (const slot of D.SLOTS) {
      const it = p.equip[slot]; if (!it) continue;
      if (it.dmg) { st.dmin = it.dmg[0]; st.dmax = it.dmg[1]; }
      if (it.def) st.def += it.def;
      for (const k in it.mods) st[k] += it.mods[k];
    }
    st.maxhp = 30 + st.vit * 2 + lv * 4 + st.hp;
    st.maxmp = 8 + Math.floor(st.ene * 1.5) + lv;
    st.arTotal = 20 + st.dex * 5 + st.ar;
    st.defTotal = Math.floor(st.dex / 4) + Math.floor(st.def * (1 + st.defPct / 100));
    st.mult = 1 + st.str / 100 + st.edPct / 100;
    S.st = st;
    p.hp = Math.min(p.hp, st.maxhp); p.mp = Math.min(p.mp, st.maxmp);
  }
  const hitChance = (ar, def, al, dl) => clamp(Math.round(200 * ar / (ar + def) * al / (al + dl)), 5, 95);

  // ---------- 關卡 ----------
  function getLevel(id) {
    if (S.levels[id]) return S.levels[id];
    const area = D.AREAS[id], seed = FP.hashSeed(S.seed, id);
    const lv = FP.genLevel(area, seed);
    lv.id = id;
    lv.seen = new Uint8Array(lv.w * lv.h);
    lv.vis = new Uint8Array(lv.w * lv.h);
    lv.mons = []; lv.items = [];
    spawnMonsters(lv, FP.RNG(seed ^ 0x51ed));
    S.levels[id] = lv;
    return lv;
  }

  function makeMonster(type, mlvl, x, y, rng) {
    const md = D.MONSTERS[type], k = 1 + 0.35 * (mlvl - 1), kd = 1 + 0.25 * (mlvl - 1);
    const hp = Math.round(rng.int(md.hp[0], md.hp[1]) * k);
    return { uid: uid++, type, name: md.name, ch: md.ch, x, y, hp, maxhp: hp, mlvl,
      dmin: Math.round(md.dmg[0] * kd), dmax: Math.round(md.dmg[1] * kd),
      xp: md.xp * mlvl, fast: !!md.fast, slow: !!md.slow, ranged: !!md.ranged, boss: !!md.boss,
      awake: false, stun: 0 };
  }

  function spawnMonsters(lv, rng) {
    const a = lv.area, floors = [];
    for (let i = 0; i < lv.w * lv.h; i++) if (lv.map[i] === T.FLOOR && lv.dist[i] > 7) floors.push(i);
    const total = Math.floor(floors.length / (a.type === 'field' ? 45 : 32));
    let placed = 0, guard = 0;
    while (placed < total && guard++ < 200) {
      const c = rng.pick(floors), type = rng.pick(a.monsters), n = rng.int(2, 4);
      for (let j = 0; j < n && placed < total; j++) {
        const x = (c % lv.w) + rng.int(-1, 1), y = ((c / lv.w) | 0) + rng.int(-1, 1);
        if (!passable(lv, x, y) || monAt(lv, x, y) || lv.dist[x + y * lv.w] <= 7) continue;
        lv.mons.push(makeMonster(type, a.mlvl, x, y, rng)); placed++;
      }
    }
    if (a.boss && lv.bossRoom) {
      const r = lv.bossRoom;
      const boss = makeMonster(a.boss, a.mlvl, r.cx, r.cy, rng);
      if (monAt(lv, r.cx, r.cy)) lv.mons = lv.mons.filter(m => !(m.x === r.cx && m.y === r.cy));
      lv.mons.push(boss);
    }
  }

  function inside(lv, x, y) { return x >= 0 && y >= 0 && x < lv.w && y < lv.h; }
  function passable(lv, x, y) { return inside(lv, x, y) && lv.map[x + y * lv.w] !== T.WALL; }
  function monAt(lv, x, y) { return lv.mons.find(m => m.x === x && m.y === y && m.hp > 0); }
  E.monAt = (x, y) => monAt(S.lv, x, y);
  E.passable = (x, y) => passable(S.lv, x, y);
  E.itemsAt = (x, y) => S.lv.items.filter(f => f.x === x && f.y === y);

  function enterLevel(id, where) {
    S.lv = getLevel(id);
    const lv = S.lv, pos = where === 'up' ? lv.up : where === 'down' ? lv.down : lv.start;
    let px = pos.x, py = pos.y;
    if (monAt(lv, px, py)) {
      for (const [dx, dy] of DIR8) if (passable(lv, px + dx, py + dy) && !monAt(lv, px + dx, py + dy)) { px += dx; py += dy; break; }
    }
    S.p.x = px; S.p.y = py;
    updateFov();
  }

  // ---------- 視野 ----------
  function los(lv, x0, y0, x1, y1) {
    let dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx + dy;
    let x = x0, y = y0;
    while (!(x === x1 && y === y1)) {
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x += sx; }
      if (e2 <= dx) { err += dx; y += sy; }
      if (x === x1 && y === y1) break;
      if (lv.map[x + y * lv.w] === T.WALL) return false;
    }
    return true;
  }
  function updateFov() {
    const lv = S.lv, p = S.p, r = lv.area.type === 'field' ? 7 : 6;
    lv.vis.fill(0);
    for (let y = p.y - r; y <= p.y + r; y++) for (let x = p.x - r; x <= p.x + r; x++) {
      if (!inside(lv, x, y)) continue;
      const dx = x - p.x, dy = y - p.y;
      if (dx * dx + dy * dy > r * r + 1) continue;
      if (los(lv, p.x, p.y, x, y)) { const i = x + y * lv.w; lv.vis[i] = 1; lv.seen[i] = 1; }
    }
  }

  // ---------- 戰鬥 ----------
  function rollPlayerDmg(mult) {
    const st = S.st;
    const phys = Math.max(1, Math.round(R().int(st.dmin, st.dmax) * st.mult * mult));
    const fire = st.fire > 0 ? R().int(Math.ceil(st.fire / 2), st.fire) : 0;
    const cold = st.cold > 0 ? R().int(Math.ceil(st.cold / 2), st.cold) : 0;
    return { phys, fire, cold, total: phys + fire + cold };
  }

  function attackMon(m, mult, opt) {
    opt = opt || {};
    S.target = m;
    const def = 5 + m.mlvl * 6;
    const chance = hitChance(S.st.arTotal + (opt.arBonus || 0), def, S.p.lvl, m.mlvl);
    if (!opt.noLunge) fx({ k: 'lunge', who: 'p', dx: sgn(m.x - S.p.x), dy: sgn(m.y - S.p.y) });
    if (R()() * 100 >= chance) { log(`你的攻擊被 ${m.name} 閃過了。`, 'miss'); fx({ k: 'float', x: m.x, y: m.y, t: '閃避', c: 'miss' }); return false; }
    const d = rollPlayerDmg(mult);
    fx({ k: 'float', x: m.x, y: m.y, t: String(d.total), c: 'out' });
    m.hp -= d.total; m.awake = true;
    let extra = '';
    if (d.fire) extra += ` 🔥${d.fire}`;
    if (d.cold) extra += ` ❄️${d.cold}`;
    log(`${opt.verb || '你擊中'} ${m.name}，造成 ${d.total} 點傷害${extra ? '（' + extra.trim() + '）' : ''}。`, 'hit');
    if (S.st.ls > 0) {
      const heal = Math.floor(d.total * S.st.ls / 100);
      if (heal > 0) S.p.hp = Math.min(S.st.maxhp, S.p.hp + heal);
    }
    if (opt.stun) m.stun = Math.max(m.stun, opt.stun);
    if (m.hp <= 0) killMon(m);
    return true;
  }

  function killMon(m) {
    const lv = S.lv;
    lv.mons = lv.mons.filter(x => x !== m);
    fx({ k: 'die', uid: m.uid });
    if (S.target === m) S.target = null;
    log(`${m.name} 倒下了。`, m.boss ? 'boss' : 'kill');
    gainXp(m.xp);
    dropLoot(m.x, m.y, m.mlvl, m.boss);
    if (m.boss) log('【M1 試玩目標達成】你擊敗了墓窖深處的守墓人。', 'boss');
  }

  function gainXp(n) {
    const p = S.p; p.xp += n;
    while (p.xp >= D.xpNeed(p.lvl)) {
      p.xp -= D.xpNeed(p.lvl); p.lvl++;
      recalc();
      p.hp = Math.min(S.st.maxhp, p.hp + Math.floor(S.st.maxhp * 0.5));
      p.mp = S.st.maxmp;
      log(`⬆ 你升到了 ${p.lvl} 級！`, 'lvl');
    }
  }

  function placeItem(x, y, obj) {
    const lv = S.lv;
    const spots = [[0, 0]].concat(DIR8);
    for (const [dx, dy] of spots) {
      const nx = x + dx, ny = y + dy;
      if (passable(lv, nx, ny) && !lv.items.some(f => f.x === nx && f.y === ny)) { lv.items.push(Object.assign({ x: nx, y: ny }, obj)); return; }
    }
    lv.items.push(Object.assign({ x, y }, obj));
  }

  function dropLoot(x, y, mlvl, boss) {
    const n = boss ? 4 : 1;
    for (let i = 0; i < n; i++) {
      if (!boss && R()() > 0.45) continue;
      const r = R()();
      if (!boss && r < 0.4) placeItem(x, y, { kind: 'gold', amount: R().int(3, 10) * mlvl, ch: '💰' });
      else if (!boss && r < 0.6) placeItem(x, y, { kind: 'pot', item: potion(R()() < 0.65 ? 'hp' : 'mp') });
      else {
        // 藍裝機率：一般怪 6%／9%／12%…隨怪物等級提高；首領第一件必藍，其餘 30%
        const magicP = boss ? (i === 0 ? 1 : 0.3) : 0.06 + 0.03 * (mlvl - 1);
        const rarity = R()() < magicP ? 'magic' : 'normal';
        placeItem(x, y, { kind: 'gear', item: randomGear(mlvl + (boss ? 1 : 0), rarity) });
      }
    }
  }

  // ---------- 怪物行動 ----------
  function monstersAct() {
    const lv = S.lv, p = S.p;
    const dist = FP.bfs(lv.map, lv.w, lv.h, p.x, p.y);
    for (const m of lv.mons.slice()) {
      if (m.hp <= 0) continue;
      const i = m.x + m.y * lv.w;
      if (!m.awake) { if (lv.vis[i]) m.awake = true; else continue; }
      if (m.stun > 0) { m.stun--; continue; }
      if (m.slow && S.turn % 2 === 1) continue;
      const acts = m.fast && S.turn % 2 === 0 ? 2 : 1;
      for (let a = 0; a < acts && !S.dead; a++) monAct(m, dist);
      if (S.dead) return;
    }
  }

  function monAct(m, dist) {
    const lv = S.lv, p = S.p;
    const cheb = Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y));
    if (cheb === 1) return monAttack(m, false);
    if (m.ranged && cheb <= 6 && los(lv, m.x, m.y, p.x, p.y)) return monAttack(m, true);
    let best = null, bd = dist[m.x + m.y * lv.w];
    if (bd < 0) bd = 9999;
    for (const [dx, dy] of DIR8) {
      const nx = m.x + dx, ny = m.y + dy;
      if (!passable(lv, nx, ny) || monAt(lv, nx, ny) || (nx === p.x && ny === p.y)) continue;
      const d = dist[nx + ny * lv.w];
      if (d >= 0 && d < bd) { bd = d; best = [nx, ny]; }
    }
    if (best) { m.x = best[0]; m.y = best[1]; }
  }

  function monAttack(m, ranged) {
    const p = S.p;
    const ar = 15 + m.mlvl * 12;
    const chance = hitChance(ar, S.st.defTotal, m.mlvl, p.lvl);
    const verb = ranged ? '射中' : '擊中';
    if (ranged) fx({ k: 'shot', x0: m.x, y0: m.y, x1: p.x, y1: p.y });
    else fx({ k: 'lunge', who: m.uid, dx: sgn(p.x - m.x), dy: sgn(p.y - m.y) });
    if (R()() * 100 >= chance) { log(`${m.name} 的攻擊落空了。`, 'mmiss'); fx({ k: 'float', x: p.x, y: p.y, t: '閃避', c: 'miss' }); return; }
    const dmg = R().int(m.dmin, m.dmax);
    p.hp -= dmg;
    fx({ k: 'float', x: p.x, y: p.y, t: '-' + dmg, c: 'in' });
    log(`${m.name} ${verb}你，造成 ${dmg} 點傷害。`, 'hurt');
    if (p.hp <= 0) { p.hp = 0; S.dead = true; log('你倒下了……', 'death'); }
  }

  // ---------- 回合 ----------
  // 玩家行動結束：先更新視野，怪物的回合由 E.finishTurn() 執行（讓畫面能分兩段播放）
  function endTurn() {
    updateFov();
    S.turnPending = true;
  }
  E.finishTurn = function () {
    if (!S.turnPending) return false;
    S.turnPending = false;
    S.turn++;
    monstersAct();
    if (!S.dead) {
      if (S.turn % 4 === 0) S.p.hp = Math.min(S.st.maxhp, S.p.hp + 1);
      if (S.turn % 2 === 0) S.p.mp = Math.min(S.st.maxmp, S.p.mp + 1);
    }
    updateFov();
    return true;
  };
  function fx(o) { S.fx.push(o); }
  const sgn = v => (v > 0) - (v < 0);

  function autoPickup() {
    const lv = S.lv, p = S.p;
    for (const f of lv.items.slice()) {
      if (f.x !== p.x || f.y !== p.y) continue;
      if (f.kind === 'gold') { S.gold += f.amount; log(`撿到 ${f.amount} 金幣。`, 'loot'); lv.items.splice(lv.items.indexOf(f), 1); }
      else if (f.kind === 'pot') {
        const slot = S.p.belt.indexOf(null);
        if (slot >= 0) { S.p.belt[slot] = f.item; log(`${f.item.name} 放進腰帶。`, 'loot'); lv.items.splice(lv.items.indexOf(f), 1); }
        else if (S.p.bag.length < BAG_MAX) { S.p.bag.push(f.item); log(`${f.item.name} 放進背包。`, 'loot'); lv.items.splice(lv.items.indexOf(f), 1); }
      }
    }
    const gear = E.itemsAt(p.x, p.y).filter(f => f.kind === 'gear');
    if (gear.length) log(`地上有：${gear.map(f => f.item.name).join('、')}（按「拾取」）`, 'floor');
  }

  // ---------- 玩家指令（回傳 true＝畫面要更新） ----------
  E.newGame = function (seed) {
    uid = 1;
    S = { seed: seed >>> 0, turn: 0, rng: FP.RNG((seed ^ 0x9e3779b9) >>> 0), levels: {}, lv: null, log: [], gold: 0,
      p: { x: 0, y: 0, lvl: 1, xp: 0, hp: 1, mp: 1, base: { str: 25, dex: 20, vit: 25, ene: 10 },
        equip: {}, bag: [], belt: [null, null, null, null] },
      st: null, target: null, mode: 'normal', pending: null, dead: false, fx: [], turnPending: false };
    S.p.equip.weapon = makeItem('shortsword', 1, 'normal');
    S.p.equip.armor = makeItem('leather', 1, 'normal');
    S.p.belt = [potion('hp'), potion('hp'), potion('mp'), null];
    recalc(); S.p.hp = S.st.maxhp; S.p.mp = S.st.maxmp;
    enterLevel('wild1', 'start');
    log('你踏上了荒原。北方某處，墓窖的入口吐出腐臭的風。', 'sys');
    log('找到 ▼ 入口進入墓窖，擊敗最深處的守墓人。', 'sys');
    return S;
  };
  E.state = () => S;

  E.move = function (dx, dy) {
    if (S.dead) return false;
    if (S.mode === 'target') return E.castDir(dx, dy);
    const lv = S.lv, p = S.p, nx = p.x + dx, ny = p.y + dy;
    const m = monAt(lv, nx, ny);
    if (m) { attackMon(m, 1); endTurn(); return true; }
    if (!passable(lv, nx, ny)) return false;
    p.x = nx; p.y = ny;
    autoPickup();
    const t = lv.map[nx + ny * lv.w];
    if (t === T.DOWN) log('這裡有往下的入口（按「樓梯」）。', 'floor');
    if (t === T.UP) log('這裡有往上的出口（按「樓梯」）。', 'floor');
    endTurn();
    return true;
  };

  E.wait = function () { if (S.dead) return false; endTurn(); return true; };

  E.pickup = function () {
    if (S.dead) return false;
    const gear = E.itemsAt(S.p.x, S.p.y).filter(f => f.kind === 'gear');
    if (!gear.length) { log('腳下沒有可以撿的東西。'); return true; }
    for (const f of gear) {
      if (S.p.bag.length >= BAG_MAX) { log('背包滿了。', 'warn'); break; }
      S.p.bag.push(f.item); S.lv.items.splice(S.lv.items.indexOf(f), 1);
      log(`撿起 ${f.item.name}。`, f.item.rarity === 'magic' ? 'magic' : 'loot');
    }
    return true;
  };

  E.useStairs = function () {
    if (S.dead) return false;
    const lv = S.lv, t = lv.map[S.p.x + S.p.y * lv.w];
    if (t === T.DOWN && lv.area.down) { enterLevel(lv.area.down, 'up'); log(`你進入了 ${S.lv.area.name}。`, 'sys'); return true; }
    if (t === T.UP && lv.area.up) { enterLevel(lv.area.up, 'down'); log(`你回到了 ${S.lv.area.name}。`, 'sys'); return true; }
    log('這裡沒有樓梯。'); return true;
  };

  E.skill = function (i) {
    if (S.dead) return false;
    const sk = D.SKILLS[i];
    if (S.mode === 'target' && S.pending === i) { S.mode = 'normal'; S.pending = null; log('取消技能。'); return true; }
    if (S.p.mp < sk.mp) { log(`法力不足（${sk.name} 需要 ${sk.mp}）。`, 'warn'); return true; }
    if (sk.target === 'self') return doWhirl(sk);
    S.mode = 'target'; S.pending = i;
    log(`${sk.name}：請選擇方向。`, 'sys');
    return true;
  };

  function doWhirl(sk) {
    const p = S.p, targets = [];
    for (const [dx, dy] of DIR8) { const m = monAt(S.lv, p.x + dx, p.y + dy); if (m) targets.push(m); }
    if (!targets.length) { log('周圍沒有敵人。'); return true; }
    p.mp -= sk.mp;
    log('🌀 你揮劍旋斬！', 'skill');
    for (const m of targets) attackMon(m, 1.1, { verb: '旋斬擊中', noLunge: true });
    fx({ k: 'spin' });
    endTurn(); return true;
  }

  E.castDir = function (dx, dy) {
    const sk = D.SKILLS[S.pending], p = S.p, lv = S.lv;
    S.mode = 'normal'; S.pending = null;
    if (sk.id === 'bash') {
      const m = monAt(lv, p.x + dx, p.y + dy);
      if (!m) { log('那個方向沒有敵人。'); return true; }
      p.mp -= sk.mp;
      attackMon(m, 1.8, { arBonus: 60, verb: '💥 重擊命中' });
      endTurn(); return true;
    }
    if (sk.id === 'charge') {
      let steps = 0, hit = null;
      while (steps < 4) {
        const nx = p.x + dx, ny = p.y + dy;
        const m = monAt(lv, nx, ny);
        if (m) { hit = m; break; }
        if (!passable(lv, nx, ny)) break;
        p.x = nx; p.y = ny; steps++;
      }
      if (!steps && !hit) { log('那個方向衝不過去。'); return true; }
      p.mp -= sk.mp;
      log(`⚡ 你突進了 ${steps} 格！`, 'skill');
      if (hit) attackMon(hit, 1.5, { stun: 1, verb: '⚡ 突進撞上' });
      autoPickup();
      endTurn(); return true;
    }
    return true;
  };

  E.usePotion = function (i) {
    if (S.dead) return false;
    const it = S.p.belt[i];
    if (!it) return false;
    const pd = D.POTIONS[it.type];
    if (pd.heal) { const before = S.p.hp; S.p.hp = Math.min(S.st.maxhp, S.p.hp + pd.heal); log(`你喝下${it.name}，恢復 ${S.p.hp - before} 點生命。`, 'heal'); }
    if (pd.mana) { const before = S.p.mp; S.p.mp = Math.min(S.st.maxmp, S.p.mp + pd.mana); log(`你喝下${it.name}，恢復 ${S.p.mp - before} 點法力。`, 'heal'); }
    S.p.belt[i] = null;
    const refill = S.p.bag.findIndex(b => b.kind === 'pot' && b.type === it.type);
    if (refill >= 0) S.p.belt[i] = S.p.bag.splice(refill, 1)[0];
    endTurn(); return true;
  };

  E.equip = function (bagIdx) {
    const p = S.p, it = p.bag[bagIdx];
    if (!it || it.kind !== 'gear') return false;
    let slot = it.slot;
    if (slot === 'ring') slot = !p.equip.ring1 ? 'ring1' : !p.equip.ring2 ? 'ring2' : 'ring1';
    p.bag.splice(bagIdx, 1);
    if (p.equip[slot]) p.bag.push(p.equip[slot]);
    p.equip[slot] = it;
    recalc(); log(`裝備了 ${it.name}。`, 'loot');
    return true;
  };
  E.unequip = function (slot) {
    const p = S.p, it = p.equip[slot];
    if (!it) return false;
    if (p.bag.length >= BAG_MAX) { log('背包滿了。', 'warn'); return true; }
    delete p.equip[slot]; p.bag.push(it); recalc();
    log(`卸下了 ${it.name}。`); return true;
  };
  E.drop = function (bagIdx) {
    const it = S.p.bag.splice(bagIdx, 1)[0];
    if (!it) return false;
    S.lv.items.push({ x: S.p.x, y: S.p.y, kind: it.kind === 'pot' ? 'pot' : 'gear', item: it });
    log(`丟下了 ${it.name}。`); return true;
  };

  E.respawn = function () {
    const lost = Math.floor(S.gold * 0.1);
    S.gold -= lost; S.dead = false;
    S.p.hp = S.st.maxhp; S.p.mp = S.st.maxmp; S.target = null; S.mode = 'normal'; S.turnPending = false;
    enterLevel('wild1', 'start');
    log(`你在荒原醒來，遺失了 ${lost} 金幣。`, 'sys');
    return true;
  };
})();
