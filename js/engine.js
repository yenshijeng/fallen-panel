// fallen-panel M2 — 遊戲引擎（不碰畫面；ui.js 負責顯示）
(function () {
  const FP = window.FP, D = FP.DATA, T = D.TILE;
  const E = FP.E = {};
  const DIR8 = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  const BAG_MAX = 20;
  let S = null, uid = 1;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sgn = v => (v > 0) - (v < 0);
  const cheb = (x0, y0, x1, y1) => Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  const R = () => S.rng;

  function log(text, cls) {
    S.log.push({ text, cls: cls || '' });
    if (S.log.length > 80) S.log.shift();
    S.logSeq = (S.logSeq || 0) + 1;
  }
  function fx(o) { S.fx.push(o); }
  const CG = FP.Gauge(D.CORRUPTION);
  E.CG = CG;
  // sl：學了幾級（配點用）；slx：實際等級＝學的等級＋裝備的「某系技能 +N」（沒學就是 0）
  const sl = id => S.p.skills[id] || 0;
  const slx = id => { const b = sl(id); return b ? b + (S.st ? (S.st['tree_' + D.SKILLS[id].tree] || 0) : 0) : 0; };
  E.sl = sl; E.slx = slx;
  const corrStage = () => CG.stage(S.p.corr);
  const corrFx = () => D.CORRUPTION.effects[corrStage()];
  const oathMult = () => 1 - corrFx().oath / 100;
  E.oathMult = oathMult;

  // ---------- 物品 ----------
  function rollRange(r, ilvl, scale) {
    const bonus = scale ? Math.floor((ilvl - 1) / 2) : 0;
    return R().int(r[0] + bonus, r[1] + bonus);
  }
  function rollAffix(a, ilvl, boost) {
    const v = Math.max(1, Math.round(rollRange(a.v, ilvl, a.scale) * (boost || 1)));
    return { key: a.key, v, text: a.fmt.replace('{v}', v) };
  }
  function pickAffixes(slot, rarity, ilvl) {
    const R0 = D.RARITY[rarity];
    if (!D.LOOT.affixes || !R0.aff[1]) return [];
    const okP = a => (!a.slots || a.slots.includes(slot)) && (!a.rare || rarity === 'rare' || rarity === 'corrupt') && (!a.minIlvl || ilvl >= a.minIlvl);
    const pres = D.PREFIXES.filter(okP), sufs = D.SUFFIXES.filter(okP);
    const n = R().int(R0.aff[0], R0.aff[1]);
    const out = [], used = new Set();
    // 藍裝最多一前一後；黃、暗紅最多三前三後
    const maxSide = rarity === 'magic' ? 1 : 3;
    let np = 0, ns = 0;
    for (let tries = 0; out.length < n && tries < 40; tries++) {
      const usePre = (R()() < 0.5 && np < maxSide) || ns >= maxSide;
      const pool = (usePre ? pres : sufs).filter(a => !used.has(a.key));
      if (!pool.length) continue;
      const a = R().pick(pool);
      used.add(a.key); usePre ? np++ : ns++;
      out.push(Object.assign(rollAffix(a, ilvl, R0.boost), { pre: usePre, name: a.name }));
    }
    return out;
  }
  function makeItem(baseId, ilvl, rarity) {
    const b = D.BASES[baseId];
    if (!D.LOOT.rarity) rarity = 'normal';
    if (b.magicOnly && rarity === 'normal') rarity = 'magic';
    const it = { uid: uid++, kind: 'gear', base: baseId, slot: b.slot, ch: b.ch, rarity, ilvl, mods: {}, affixText: [] };
    if (b.dmg) it.dmg = b.dmg.slice();
    if (b.def) it.def = R().int(b.def[0], b.def[1]);
    const affs = pickAffixes(b.slot, rarity, ilvl);
    for (const a of affs) { it.mods[a.key] = (it.mods[a.key] || 0) + a.v; it.affixText.push(a.text); }
    if (rarity === 'magic') {
      const pre = affs.find(a => a.pre), suf = affs.find(a => !a.pre);
      it.name = (pre ? pre.name : '') + b.name + (suf ? suf.name : '');
    } else if (rarity === 'rare') {
      it.name = R().pick(D.RARE_A) + R().pick(D.RARE_B);
    } else if (rarity === 'corrupt') {
      it.name = R().pick(D.CORRUPT_PREFIX) + '・' + b.name;
      it.corrupt = true;
    } else it.name = b.name;
    if (rarity !== 'normal' && D.LOOT.identify) it.unid = true;
    return it;
  }
  function makeUnique(u, ilvl) {
    const b = D.BASES[u.base];
    const it = { uid: uid++, kind: 'gear', base: u.base, slot: b.slot, ch: b.ch, rarity: 'unique', ilvl, mods: Object.assign({}, u.mods),
      affixText: [], name: u.name, lore: u.lore, uniq: u.id };
    if (b.dmg) it.dmg = b.dmg.slice();
    if (b.def) it.def = b.def[1];
    for (const k in u.mods) it.affixText.push(modText(k, u.mods[k]));
    if (D.LOOT.identify) it.unid = true;
    return it;
  }
  E._makeUnique = (id, ilvl) => makeUnique(D.UNIQUES.find(u => u.id === id), ilvl || 10);
  E._randomGear = (ilvl, rar) => randomGear(ilvl, rar);
  E._makeItem = (base, ilvl, rar) => makeItem(base, ilvl, rar);
  E._setLevel = function (L) { const p = S.p; p.lvl = L; p.attrPts = (L - 1) * 5; recalc(); };
  function modText(k, v) {
    const a = D.PREFIXES.concat(D.SUFFIXES).find(x => x.key === k);
    const f = a ? a.fmt : (D.MOD_FMT[k] || k + ' {v}');
    return f.replace('{v}', v);
  }
  function randomGear(ilvl, rarity) {
    if (rarity === 'unique') {
      const pool = D.UNIQUES.filter(u => !u.boss && !u.fixed && D.BASES[u.base].lvl <= ilvl + 2);
      if (pool.length) return makeUnique(R().pick(pool), ilvl);
      rarity = 'rare';
    }
    // 戒指、護符只在擲出藍裝以上時才會出現
    let ids = Object.keys(D.BASES).filter(k => D.BASES[k].lvl <= ilvl && (rarity !== 'normal' || !D.BASES[k].magicOnly));
    // 第 2 章：大部分掉第二階底材（戒指、護符沒有分階，照舊）
    // 第 3 章：物品等級 15 起大部分掉第三階
    if (ilvl >= D.TIER5.minIlvl && R()() < D.TIER5.chance) { const t5 = ids.filter(k => D.BASES[k].tier === 5); if (t5.length) ids = t5; }
    else if (ilvl >= D.TIER4.minIlvl && R()() < D.TIER4.chance) { const t4 = ids.filter(k => D.BASES[k].tier === 4); if (t4.length) ids = t4; }
    else if (ilvl >= D.TIER3.minIlvl && R()() < D.TIER3.chance) { const t3 = ids.filter(k => D.BASES[k].tier === 3); if (t3.length) ids = t3; }
    else if (ilvl >= D.TIER2.minIlvl && R()() < D.TIER2.chance) { const t2 = ids.filter(k => D.BASES[k].tier === 2); if (t2.length) ids = t2; }
    return makeItem(R().pick(ids), ilvl, rarity);
  }
  function mat(id, n) { return { uid: uid++, kind: 'mat', id, n: n || 1, name: D.MATS[id].name, ch: D.MATS[id].ch }; }
  // 放進背包：素材類自動堆疊；回傳是否成功
  function addBag(it) {
    const bag = S.p.bag;
    if (it.kind === 'mat') {
      const ex = bag.find(b => b.kind === 'mat' && b.id === it.id);
      if (ex) { ex.n += it.n; return true; }
    }
    if (bag.length >= BAG_MAX) return false;
    bag.push(it); return true;
  }
  E.matCount = id => { const m = S.p.bag.find(b => b.kind === 'mat' && b.id === id); return m ? m.n : 0; };
  function useMat(id) {
    const i = S.p.bag.findIndex(b => b.kind === 'mat' && b.id === id);
    if (i < 0) return false;
    if (--S.p.bag[i].n <= 0) S.p.bag.splice(i, 1);
    return true;
  }
  function potion(type) { return { uid: uid++, kind: 'pot', type, name: D.POTIONS[type].name, ch: D.POTIONS[type].ch }; }
  E.itemLines = function (it) {
    const L = [];
    if (it.kind === 'mat') return [D.MATS[it.id].desc];
    if (it.dmg) L.push(`傷害 ${it.dmg[0]}–${it.dmg[1]}`);
    const bb = D.BASES[it.base];
    if (bb && bb.bow) L.push(`弓・射程 ${bb.range}${bb.needDex ? `・需要敏捷 ${bb.needDex}` : ''}`);
    if (it.def) L.push(`防禦 ${it.def}`);
    if (it.unid) return L.concat(['（未鑑定）']);
    return L.concat(it.affixText || []);
  };
  E.itemName = it => it.unid ? `未鑑定的${D.BASES[it.base].name}` : it.name;

  // ---------- 角色數值 ----------
  function recalc() {
    const p = S.p, c = D.CLASSES[p.cls], lv = p.lvl;
    if (!p.corr) p.corr = CG.blank();
    const st = { edPct: 0, defPct: 0, fire: 0, cold: 0, light: 0, poison: 0, ar: 0, hp: 0, mp: 0, ls: 0, def: 0, dmin: 1, dmax: 3,
      physPct: 0, arAttr: 0, defAttr: 0, hpAttr: 0, mpAttr: 0, spellPct: 0,
      fallenPct: 0, undeadPct: 0, thorns: 0, dmgRed: 0, crit: 0, dodge: 0, resF: 0, resC: 0, resL: 0, resP: 0, resAll: 0,
      mfPct: 0, goldPct: 0, hpRegen: 0, mpRegen: 0, lifeKill: 0, manaKill: 0, sight: 0, potPct: 0, plagueRes: 0, ebb: 0, calmPct: 0, steadyPct: 0, holyPct: 0, wardPct: 0,
      tree_sword: 0, tree_oath: 0, tree_fire: 0, tree_frost: 0, tree_bow: 0, tree_feather: 0 };
    for (const a of D.ATTRS) st[a.key] = c.base[a.key] + (p.alloc[a.key] || 0) + (S.flags.c12_accept ? D.C12.attrAll : 0);   // 接納倒影：所有屬性 +3
    for (const slot of D.SLOTS) {
      const it = p.equip[slot]; if (!it || it.unid) continue;
      if (it.dmg) { st.dmin = it.dmg[0]; st.dmax = it.dmg[1]; }
      if (it.def) st.def += it.def;
      for (const k in it.mods) st[k] = (st[k] || 0) + it.mods[k];
    }
    for (const a of D.ATTRS) a.apply(st, st[a.key]);
    // 弓：傷害吃敏捷而不是力量
    const wb = p.equip.weapon && !p.equip.weapon.unid && D.BASES[p.equip.weapon.base];
    st.bow = !!(wb && wb.bow);
    if (st.bow) st.physPct += st.dex - st.str;
    S.st = st;   // 先掛上，slx() 要讀「某系技能 +N」
    const om = oathMult(), cf = corrFx();
    const res = slx('resolve');
    st.defPct += Math.round(15 * res * om); st.hp += Math.round(5 * res * om);
    if (p.buffs.frost) st.def += p.buffs.frost.def;
    st.maxhp = Math.round(30 + st.hpAttr + lv * 4 + st.hp + (p.bonusHp || 0));
    // 疫病每層、賽斯剛剪過根：最大生命打折
    if (S.flags.c9_self) st.maxhp = Math.max(1, Math.round(st.maxhp * (1 - D.C9_SELF.hpPct / 100)));   // 由自己當根
    if (S.flags.c13_confess) st.maxhp = Math.max(1, Math.round(st.maxhp * (1 - D.C13.confessHp / 100)));   // 大審判認罪
    if (p.plague || p.buffs.trim) st.maxhp = Math.max(1, Math.round(st.maxhp * (1 - (p.plague || 0) * D.PLAGUE.hpPct / 100) * (p.buffs.trim ? 1 - D.PLAGUE.trimHpPct / 100 : 1)));
    st.maxmp = Math.round(8 + Math.floor(st.mpAttr) + lv + st.mp);
    const hk = slx('hawkeye') ? D.SKILLS.hawkeye.v(slx('hawkeye')) : null;
    st.arTotal = Math.round((20 + st.arAttr + st.ar) * (1 + (hk ? hk.ar : 0) / 100));
    st.bowRange = st.bow ? wb.range + (hk ? hk.range : 0) : 0;
    st.defTotal = Math.floor(st.defAttr) + Math.floor(st.def * (1 + st.defPct / 100));
    st.auraPct = p.aura === 'might' ? Math.round(D.SKILLS.might.v(slx('might')).pct * om) : 0;
    const sb = p.buffs.shrine && p.buffs.shrine.type;
    const shrineDmg = sb === 'power' ? 30 : 0;
    if (sb === 'ward') st.resAll += 30;
    if (sb === 'greed') { st.mfPct += 100; st.goldPct += 100; }
    st.corrDmg = cf.dmg;
    st.ls += cf.ls;
    if (sl('blackpact')) st.ls += D.SKILLS.blackpact.v(slx('blackpact')).ls;
    const av = p.buffs.avatar;
    if (av) st.ls += av.ls;
    st.potPct -= cf.pot;
    const avDmg = (av ? av.dmg : 0) + (p.buffs.amber ? Math.round((CG.stage(p.corr) >= D.AMBER.deepStage ? D.AMBER.deepDmg : D.AMBER.dmg) * (1 + (st.amberPct || 0) / 100)) : p.buffs.thirst ? -D.AMBER.thirstDmg : 0);
    const ebbDmg = st.ebb && S.lv && S.lv.tide && S.lv.tide.high ? st.ebb : 0;   // 「退潮」詞綴：漲潮時傷害 +%
    const steadyDmg = st.steadyPct && p.san != null && S.flags.ch4_start && p.san < D.SANITY.warn ? st.steadyPct : 0;   // 「定心」：理智 50 以下時傷害 +%
    const holyDmg = st.holyPct && onHoly() ? st.holyPct : 0;   // 「聖輝」：站在聖光格上時傷害 +%
    p.onHoly = onHoly();
    st.mult = 1 + (st.physPct + st.edPct + st.auraPct + cf.dmg + shrineDmg + avDmg + ebbDmg + steadyDmg + holyDmg) / 100;
    st.spell = (1 + st.spellPct / 100) * (1 + (cf.dmg + shrineDmg + avDmg + steadyDmg + holyDmg) / 100);
    st.firePct = slx('pyre') ? D.SKILLS.pyre.v(slx('pyre')).pct : 0;
    for (const k of ['resF', 'resC', 'resL', 'resP']) st[k] = Math.min(75, st[k] + st.resAll);
    p.hp = Math.min(p.hp, st.maxhp); p.mp = Math.min(p.mp, st.maxmp);
    p.maxhp = st.maxhp; p.maxmp = st.maxmp; p.def = st.defTotal;
  }
  E.hasBow = () => !!(S.st && S.st.bow);
  E.bowRange = () => (S.st && S.st.bowRange) || 0;
  // 不擲命中的武器傷害（箭雨、陷阱用）
  const weaponRoll = mult => Math.max(1, Math.round(R().int(S.st.dmin, S.st.dmax) * S.st.mult * mult));
  const hitChance = (ar, def, al, dl) => clamp(Math.round(200 * ar / (ar + def) * al / (al + dl)), 5, 95);

  // ---------- 關卡 ----------
  function buildLevel(id) {
    let area = D.AREAS[id];
    if (area.type === 'camp') { const cid = area.fixCamp || (area.ch === 5 ? ch5CampId() : area.ch === 4 ? ch4CampId() : ch1CampId()); area = Object.assign({}, area, { camp: cid, name: D.CAMPS[cid].name }); }
    const seed = FP.hashSeed(S.seed, id);
    const lv = FP.genLevel(area, seed);
    lv.id = id;
    lv.seen = new Uint8Array(lv.w * lv.h);
    lv.vis = new Uint8Array(lv.w * lv.h);
    lv.mons = []; lv.items = []; lv.ground = []; lv.pend = []; lv.mpend = []; lv.hazard = []; lv.corpses = []; lv.traps = []; lv.rain = [];
    lv.event = lv.eventPos ? { id: lv.area.event, x: lv.eventPos.x, y: lv.eventPos.y, used: false } : null;
    return lv;
  }
  // 營地（M8-1）：第 1 章是灰燼哨站或霜燭修道院（取代院長後），第 2 章是七泉驛
  const ch1CampId = () => S.flags && S.flags.ch1_warden ? 'abbey' : 'ash';
  const ch4CampId = () => S.flags && S.flags.ch3_warden ? 'gate' : 'lake';   // 第 4 章：取代第三封印的看守者，營地改成倒懸之城的城門（M11-2）
  // 第 5 章：第 1～4 章任何一次取代路線，營地改成山腳的黑帳營地（M12-1）
  const anyWarden = () => !!(S.flags && (S.flags.ch1_warden || S.flags.ch2_warden || S.flags.ch3_warden || S.flags.ch4_warden));
  const ch5CampId = () => anyWarden() ? 'blackcamp' : 'summit';
  E.anyWarden = anyWarden;
  const chOf = lv => (lv && lv.area && lv.area.ch) || 1;
  E.chapter = () => chOf(S.lv);
  E.campId = () => S.lv && S.lv.area.type === 'camp' && S.lv.campId ? S.lv.campId : (chOf(S.lv) === 5 ? ch5CampId() : chOf(S.lv) === 4 ? ch4CampId() : chOf(S.lv) === 3 ? 'ship' : chOf(S.lv) === 2 ? 'oasis' : ch1CampId());
  // 回城、死亡、讀舊檔：回到所在章節的營地
  const homeCamp = () => D.CHAPTERS[chOf(S.lv)].camp;
  const campName = () => D.CAMPS[E.campId()].name;
  E.campName = campName;
  function getLevel(id) {
    if (S.levels[id]) return S.levels[id];
    const lv = buildLevel(id);
    if (lv.area.type !== 'camp') spawnMonsters(lv, FP.RNG(FP.hashSeed(S.seed, id) ^ 0x51ed));
    S.levels[id] = lv;
    return lv;
  }

  function makeMonster(type, mlvl, x, y, rng) {
    const md = D.MONSTERS[type], k = 1 + 0.35 * (mlvl - 1), kd = 1 + 0.25 * (mlvl - 1);
    const hp = Math.round(rng.int(md.hp[0], md.hp[1]) * k);
    return { uid: uid++, type, name: md.name, ch: md.ch, x, y, hp, maxhp: hp, mlvl,
      dmin: Math.round(md.dmg[0] * kd), dmax: Math.round(md.dmg[1] * kd),
      xp: md.xp * mlvl, fast: !!md.fast, slow: !!md.slow, ranged: !!md.ranged, boss: !!md.boss, fallen: !!md.fallen,
      still: !!md.still, poison: !!md.poison, healer: !!md.healer, chill: !!md.chill, chillP: md.chillP || 0, burst: !!md.burst, innate: md.innate ? md.innate.slice() : null,
      knock: !!md.knock, revive: !!md.revive, poisonBurst: !!md.poisonBurst, enrage: !!md.enrage, curse: !!md.curse, behind: !!md.behind,
      undead: !!md.undead, res: md.res || null, hidden: !!(md.burrow || md.hang), guard: !!md.guard,
      cult: !!md.cult, plague: !!md.plague, dive: !!md.dive, entangle: !!md.entangle, spore: !!md.spore, sprout: !!md.sprout,
      mimic: !!md.mimic, scream: !!md.scream, gaze: !!md.gaze, hang: !!md.hang, steal: !!md.steal, chain: !!md.chain, cityf: !!md.cityf,
      holy: !!md.holy, judge: !!md.judge, bless: !!md.bless, confess: !!md.confess, bell: !!md.bell, holyf: !!md.holyf,
      awake: false, kind: 'monster', faction: 'enemy', ctrl: 'ai', status: {}, buffs: {}, cd: {}, skills: {} };
  }

  function spawnMonsters(lv, rng) {
    const a = lv.area, floors = [];
    const safe = a.safe || 7;
    for (let i = 0; i < lv.w * lv.h; i++) if (lv.map[i] === T.FLOOR && lv.dist[i] > safe) floors.push(i);
    const total = Math.floor(floors.length / (a.type === 'field' ? 45 : 32) * (a.dens || 1));
    let placed = 0, guard = 0, firstDone = false;
    while (placed < total && guard++ < 400) {
      const pool = a.id === 'city' && S.flags.c4_burn ? a.monsters.filter(t => t !== 'addict') : a.monsters;   // 燒掉倉庫：下城區少了成癮者
      const c = rng.pick(floors), type = rng.pick(pool);
      const elite = (a.firstElite && !firstDone) || rng() < (a.elite || D.ELITE.chance);
      if (elite) firstDone = true;
      const n = D.MONSTERS[type].pack ? rng.int(D.HOLY.packN[0], D.HOLY.packN[1]) : elite ? rng.int(3, 5) : rng.int(2, 4);   // 雪狼一群 4～6 隻
      let leader = null;
      for (let j = 0, tries = 0; j < n && placed < total && tries < 20; tries++) {
        const x = (c % lv.w) + rng.int(-1, 1), y = ((c / lv.w) | 0) + rng.int(-1, 1);
        if (!passable(lv, x, y) || monAt(lv, x, y) || lv.dist[x + y * lv.w] <= safe) continue;
        const m = makeMonster(type, a.mlvl, x, y, rng);
        if (elite && !leader) { makeElite(m, rng); leader = m; }
        else if (elite) makeMinion(m, leader, rng);
        if (m.guard && (bountyNow() < 40 || S.flags.ch2_warden)) m.faction = 'watch';   // 城衛：懸賞還沒到「通緝」就只是看著你
        lv.mons.push(m); placed++; j++;
      }
    }
    // 黑暗祭壇
    if (a.ch === 4 || a.ch === 5 || rng() < D.SHRINE.chance) {   // 第 4 章每區都有一座燭台祭壇；第 5 章每區一座誓言祭壇
      const far = floors.filter(i => lv.dist[i] > 12);
      if (far.length) { const c = rng.pick(far); lv.shrine = { x: c % lv.w, y: (c / lv.w) | 0, type: a.ch === 4 ? 'candle' : a.ch === 5 ? 'oath' : rng.pick(D.SHRINE.types).id, used: false }; }
    }
    if (a.boss && lv.bossRoom) {
      const r = lv.bossRoom;
      lv.mons = lv.mons.filter(m => !(m.x === r.cx && m.y === r.cy));
      lv.mons.push(makeMonster(a.boss, a.mlvl, r.cx, r.cy, rng));
    }
  }

  function makeElite(m, rng) {
    const pool = Object.keys(D.ELITE_AFFIX).filter(k => !D.ELITE_AFFIX[k].rangedOnly || m.ranged);
    const n = rng() < 0.5 ? 1 : 2, aff = [];
    while (aff.length < n) { const k = rng.pick(pool); if (!aff.includes(k)) aff.push(k); }
    m.elite = true; m.aff = aff;
    m.name = D.ELITE_AFFIX[aff[0]].title + m.name;
    m.hp = m.maxhp = Math.round(m.maxhp * D.ELITE.hpMult);
    m.xp *= D.ELITE.xpMult;
    m.dmin = Math.round(m.dmin * 1.2); m.dmax = Math.round(m.dmax * 1.3);
  }
  function makeMinion(m, leader, rng) {
    const pool = leader.aff.filter(k => !D.ELITE_AFFIX[k].eliteOnly && (!D.ELITE_AFFIX[k].rangedOnly || m.ranged));
    m.minion = true; m.aff = pool.length ? [rng.pick(pool)] : [];
    m.hp = m.maxhp = Math.round(m.maxhp * D.ELITE.minionHp);
  }
  const hasAff = (m, k) => (m.aff && m.aff.includes(k)) || (m.innate && m.innate.includes(k));

  // ---------- 單位（玩家、隊友、怪物共用） ----------
  // 每個單位都有：uid kind faction ctrl name ch x y lvl hp mp status buffs cd skills
  const isPlayer = u => u === S.p;
  const alive = u => u && u.hp > 0 && !u.down;
  E.allies = () => S.allies;
  // 對某單位而言的敵對單位（目前地圖上）
  function hostilesOf(u) {
    if (u.faction === 'enemy') return [S.p].concat(S.allies).filter(alive);
    return S.lv.mons.filter(m => m.hp > 0 && m.faction === 'enemy');
  }
  const bountyNow = () => S.bounty || 0;
  // 城衛被打、或懸賞升到「通緝」：附近的城衛一起翻臉
  function provokeWatch(m) {
    if (m.cityf && chOf(S.lv) === 4) {   // 倒懸之城的墮落者：只有被你打到的那個翻臉
      m.faction = 'enemy'; m.awake = true;
      log(`${m.name}的笑容僵住了：「原來你不是我們這邊的。」`, 'warn'); return;
    }
    if (m.holyf && chOf(S.lv) === 5) {   // 聖騎士：一樣只有被你打到的那個翻臉
      m.faction = 'enemy'; m.awake = true;
      log(D.HOLY.log.provoke.replace('{n}', m.name), 'warn'); return;
    }
    for (const o of S.lv.mons) if (o.faction === 'watch' && (o === m || cheb(o.x, o.y, m.x, m.y) <= 6)) { o.faction = 'enemy'; o.awake = true; }
    log(m.cult ? '慈光會的信徒們放下手裡的聖水瓶，一起轉過頭來：「你不是我們的人。」' : '城衛吹響了哨子——整條街的衛兵都轉過頭來。', 'warn');
  }
  E.wakeWatch = function () { if (bountyNow() < 40 || S.flags.ch2_warden) return; const w = S.lv.mons.filter(o => o.faction === 'watch' && o.guard); if (w.length) provokeWatch(w[0]); };
  // 沙暴：流沙道每隔一陣子會颳起來，大約 15 回合，視野 -3
  function stormTick() {
    const lv = S.lv;
    const bossStorm = lv.mons.some(m => m.type === 'regent' && m.phase >= 3 && m.hp > 0);
    if (bossStorm) { if (!lv.storm) lv.storm = { until: 1e9, boss: true }; return; }
    if (lv.storm && lv.storm.boss) lv.storm = null;
    if (!lv.area.storm) return;
    if (lv.storm && S.turn >= lv.storm.until) { lv.storm = null; lv.stormNext = S.turn + 35 + R().int(0, 25); log('沙暴過去了，遠處的沙丘又看得見了。', 'sys'); return; }
    if (!lv.storm) {
      if (!lv.stormNext) lv.stormNext = S.turn + 20 + R().int(0, 20);
      if (S.turn >= lv.stormNext) { lv.storm = { until: S.turn + 15 }; log('🌪 風向變了。沙暴捲過來，你只看得見身邊幾步。', 'warn'); }
    }
  }
  E.storming = () => !!(S.lv && S.lv.storm);
  // ---------- 潮汐（M9-3）----------
  // 地圖生成時標好的潮間帶（lv.tidal）：退潮是 TIDE 地面，漲潮變成 SEA（走不過、箭打不過）
  function tideTick() {
    const lv = S.lv; if (!lv.tidal || !lv.tidal.length) return;
    const A = D.TIDE;
    if (!lv.tide) lv.tide = { high: false, next: S.turn + A.low };
    const left = lv.tide.next - S.turn;
    if (!lv.tide.high && left === A.warn) log('🌊 海水開始往上漲了——潮間帶上的地面變暗了。', 'warn');
    if (left <= 0) setTide(lv, !lv.tide.high);
  }
  function setTide(lv, high) {
    const A = D.TIDE;
    lv.tide = { high, next: S.turn + (high ? A.high : A.low) };
    const tidal = new Set(lv.tidal);
    for (const i of lv.tidal) lv.map[i] = high ? T.SEA : T.TIDE;
    if (high) {
      // 站在潮間帶上的人被浪推到最近的乾地
      const dry = (x, y) => inside(lv, x, y) && !tidal.has(x + y * lv.w) && passable(lv, x, y) && !unitAt(x, y);
      const shove = u => { for (let r = 1; r <= 8; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && dry(u.x + dx, u.y + dy)) { u.x += dx; u.y += dy; return true; } return false; };
      if (tidal.has(S.p.x + S.p.y * lv.w) && shove(S.p)) {
        const d = hurtPlayer(Math.max(1, Math.round(S.st.maxhp * A.choke * (1 - Math.min(80, S.st.ebb || 0) / 100))), null, true);
        log(`🌊 浪頭把你捲起來甩上岸，你嗆了好幾口海水${d ? `（${d}）` : ''}。`, 'hurt');
      }
      for (const a of S.allies) if (alive(a) && tidal.has(a.x + a.y * lv.w)) shove(a);
      for (const m of lv.mons) {
        if (m.hp <= 0) continue;
        const onTide = tidal.has(m.x + m.y * lv.w);
        if (m.dive && (m.boss || onTide || lv.tidal.some(i => cheb(m.x, m.y, i % lv.w, (i / lv.w) | 0) <= 2))) {
          // 潛水的怪：鑽進最近的海水裡
          let bi = -1, bd = 99; for (const i of lv.tidal) { const d = cheb(m.x, m.y, i % lv.w, (i / lv.w) | 0); if (d < bd && !lv.mons.some(o => o !== m && o.hp > 0 && o.x + o.y * lv.w === i)) { bd = d; bi = i; } }
          if (bi >= 0) { m.x = bi % lv.w; m.y = (bi / lv.w) | 0; m.under = true; if (m.type === 'captain' && m.awake && lv === S.lv) log(D.CAPTAIN.lines.dive, 'boss'); continue; }
        }
        if (onTide) shove(m);
      }
      // 沒撿的箱子被沖走
      const lost = lv.items.filter(f => f.tide);
      if (lost.length) { lv.items = lv.items.filter(f => !f.tide); if (lost.some(f => lv.seen[f.x + f.y * lv.w])) log('🌊 潮水把岸上的漂流箱捲回了海裡。', 'floor'); }
      if (lv === S.lv) { recalc(); log('🌊 漲潮了。潮間帶被海水淹沒，那裡走不過去，箭也射不過去。' + (S.st.ebb ? `（退潮：傷害 +${S.st.ebb}%）` : ''), 'sys'); }
    } else {
      for (const m of lv.mons) if (m.under) { m.under = false; if (lv.vis[m.x + m.y * lv.w]) fx({ k: 'float', x: m.x, y: m.y, t: '浮上來', c: 'cold' }); if (m.type === 'captain' && m.awake && lv === S.lv) log(D.CAPTAIN.lines.rise, 'boss'); }
      // 退潮：沖上岸的漂流箱
      const n = R().int(A.chests[0], A.chests[1]), free = lv.tidal.filter(i => !lv.items.some(f => f.x + f.y * lv.w === i));
      for (let k = 0; k < n && free.length; k++) {
        const i = free.splice(R().int(0, free.length - 1), 1)[0];
        const ilvl = lv.area.mlvl + 1, it = randomGear(ilvl, R()() < 0.3 ? 'rare' : 'magic');
        lv.items.push({ x: i % lv.w, y: (i / lv.w) | 0, kind: 'gear', item: it, tide: true });
      }
      if (lv === S.lv) recalc();
      if (lv === S.lv) log(`🌊 退潮了。潮間帶又露了出來${n ? '，岸邊多了幾個被沖上來的漂流箱' : ''}——下次漲潮前撿走。`, 'sys');
    }
  }
  E.tideInfo = () => { const lv = S.lv; if (!lv || !lv.tidal || !lv.tidal.length || !lv.tide) return null; const left = lv.tide.next - S.turn; return { high: lv.tide.high, left, warn: !lv.tide.high && left <= D.TIDE.warn }; };
  E._setTide = high => setTide(S.lv, high);
  function unitAt(x, y) {
    if (S.p.x === x && S.p.y === y) return S.p;
    return S.allies.find(a => a.x === x && a.y === y && alive(a)) || monAt(S.lv, x, y);
  }
  E.unitAt = unitAt;
  // 對任一單位造成傷害（元素傷害依抗性減免；回傳實際傷害）
  function hurtUnit(u, n, elem, o) {
    o = o || {};
    if (isPlayer(u)) return hurtPlayer(n, elem);
    if (u.faction === 'enemy') { const before = u.hp; damageMon(u, n, Object.assign({ c: elem || 'out', quiet: true }, o)); return before - Math.max(0, u.hp); }
    if (elem && typeof u.res === 'number') n *= 1 - Math.min(75, u.res) / 100;
    n = Math.max(0, Math.round(n));
    if (!n) return 0;
    u.hp -= n;
    fx({ k: 'float', x: u.x, y: u.y, t: '-' + n, c: elem || 'in', delay: o.delay || 0 });
    if (u.hp <= 0) downUnit(u);
    return n;
  }
  // 隊友倒下：離開地圖，名冊標記為倒下（之後在營地付錢復活）
  function downUnit(u) {
    u.hp = 0; u.down = true;
    S.allies = S.allies.filter(a => a !== u);
    fx({ k: 'die', uid: u.uid });
    log(`${u.name} 倒下了。`, 'warn');
    if (E.onDown) E.onDown(u);
  }
  // 多個起點的距離圖（怪物找最近的目標）
  function bfsMulti(lv, pts) {
    const dist = new Int16Array(lv.w * lv.h).fill(-1), q = [];
    for (const [x, y] of pts) { const i = x + y * lv.w; if (dist[i] < 0) { dist[i] = 0; q.push(i); } }
    for (let k = 0; k < q.length; k++) {
      const c = q[k], x = c % lv.w, y = (c / lv.w) | 0;
      for (const [dx, dy] of DIR8) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= lv.w || ny >= lv.h) continue;
        const n = nx + ny * lv.w;
        if (dist[n] >= 0 || FP.solid(lv.map[n])) continue;
        dist[n] = dist[c] + 1; q.push(n);
      }
    }
    return dist;
  }

  function inside(lv, x, y) { return x >= 0 && y >= 0 && x < lv.w && y < lv.h; }
  function passable(lv, x, y) { return inside(lv, x, y) && !FP.solid(lv.map[x + y * lv.w]) && !npcAt(lv, x, y); }
  // ---------- 營地 NPC ----------
  function npcShown(n) {
    if (n.follow && !S.flags['lake_' + n.id]) return false;   // 第 4 章會合：從灰鷗號跟過來的人
    if (S.lv && S.lv.campId === 'ship' && S.flags['lake_' + n.id]) return false;   // 跟去第 4 章的人不再出現在灰鷗號
    if (n.follow5 && !S.flags['sum_' + n.id]) return false;   // 第 5 章最終會合：從湖岸營地（或城門）跟上山的人（M12-2）
    if (S.lv && (S.lv.campId === 'lake' || S.lv.campId === 'gate') && S.flags['sum_' + n.id]) return false;   // 跟上山的人不再出現在湖岸
    const c = n.cond; if (!c) return true;
    const has = f => [].concat(f).some(k => S.flags[k]);
    if (c.flag && !S.flags[c.flag]) return false;
    if (c.anyFlag && !has(c.anyFlag)) return false;           // 其中一個旗標成立才出現
    if (c.notFlag && has(c.notFlag)) return false;            // 任一旗標成立就不出現（例如南下後跟去七泉驛）
    if (c.corr && CG.stage(S.p.corr) < c.corr && !(c.orFlag && has(c.orFlag))) return false;
    if (c.maxCorr != null && CG.stage(S.p.corr) > c.maxCorr) return false;   // 腐化太深就不在（總長寒衣：侵蝕以下）
    return true;
  }
  function npcAt(lv, x, y) { return lv.npcs ? lv.npcs.find(n => n.x === x && n.y === y && npcShown(n)) || null : null; }
  E.npcAt = (x, y) => npcAt(S.lv, x, y);
  E.npcs = () => (S.lv.npcs || []).filter(npcShown);
  E.inCamp = () => !!(S.lv && S.lv.area.type === 'camp');
  E.npcLine = n => n.lines[Math.min(CG.stage(S.p.corr), n.lines.length - 1)];
  // 撞到 NPC 或倉庫箱：設定 S.talk，畫面據此打開服務
  E.interactAt = function (x, y) {
    const lv = S.lv, n = npcAt(lv, x, y);
    if (n) { S.talk = { npc: n.id }; if (n.heal) campHeal(n); return true; }
    if (lv.box && lv.box.x === x && lv.box.y === y) { S.talk = { svc: ['stash'], title: '倉庫箱', line: '赫德老爹替你看著的箱子。放在這裡的東西，死了也不會丟。' }; return true; }
    return false;
  };
  E.endTalk = () => { S.talk = null; };
  // 私下相處：這個人能不能邀請、這座營地有哪些私人地點
  const privOk = id => !!(D.PRIVATE.who[id]) && !(D.PRIVATE.maxCorr && D.PRIVATE.maxCorr[id] != null && CG.stage(S.p.corr) > D.PRIVATE.maxCorr[id]);
  E.canPrivate = id => privOk(id) && E.inCamp();
  E.privatePlaces = () => ((E.inCamp() && D.PRIVATE.places[E.campId()]) || []).filter(pl => !pl.need || S.flags[pl.need]);
  // 點帳篷（M7-4b）：灰燼哨站的帳篷可以直接邀人；列出營地裡現在能邀的人（NPC＋帶在身邊的傭兵）
  // 只算畫成大帳篷的那幾塊（連在一起 4 格以上），零星的 T 是雜物
  function tentSize(lv, x, y) {
    const seen = new Set([x + y * lv.w]), q = [[x, y]];
    while (q.length && seen.size < 9) { const [cx, cy] = q.pop(); for (const [dx, dy] of DIR8) { const nx = cx + dx, ny = cy + dy, i = nx + ny * lv.w; if (inside(lv, nx, ny) && !seen.has(i) && lv.map[i] === T.TENT) { seen.add(i); q.push([nx, ny]); } } }
    return seen.size;
  }
  E.tentCamp = () => E.inCamp() && !!(D.CAMPS[E.campId()] || {}).tentPlaces;
  E.isTent = (x, y) => E.tentCamp() && inside(S.lv, x, y) && S.lv.map[x + y * S.lv.w] === T.TENT && tentSize(S.lv, x, y) >= 4;
  E.inviteList = function () {
    if (!E.inCamp()) return [];
    const L = E.npcs().filter(n => privOk(n.id)).map(n => ({ id: n.id, name: n.name, title: n.title || n.name, line: E.npcLine(n), ch: n.ch }));
    for (const a of S.allies) if (a.mid && alive(a) && privOk(a.mid) && !L.some(o => o.id === a.mid)) {
      const md = D.MERCS[a.mid]; L.push({ id: a.mid, name: md.name, title: `${md.name}　你的${md.role}傭兵`, line: '', ch: md.ch, merc: true });
    }
    return L;
  };
  function campHeal(n) {
    const p = S.p; let healed = p.hp < S.st.maxhp || p.mp < S.st.maxmp;
    p.hp = S.st.maxhp; p.mp = S.st.maxmp; p.status = {};
    for (const a of S.roster) if (!a.down && a.hp < a.maxhp) { a.hp = a.maxhp; healed = true; }
    if (healed) log(`${n.name}替你處理了傷口。生命與法力全滿。`, 'heal');
    if (sanOn() && p.san < E.sanMax() && (n.id === 'iris' || n.id === 'seth')) { p.san = E.sanMax(); log(D.SANITY.log.heal.replace('{name}', n.name), 'heal'); }
  }
  function monAt(lv, x, y) { return lv.mons.find(m => m.x === x && m.y === y && m.hp > 0); }
  E.monAt = (x, y) => monAt(S.lv, x, y);
  E.passable = (x, y) => passable(S.lv, x, y);
  E.itemsAt = (x, y) => S.lv.items.filter(f => f.x === x && f.y === y);

  function enterLevel(id, where) {
    hunterLeave(S.lv);
    const prev = S.lv;
    S.lv = getLevel(id);
    const lv = S.lv;
    const pos = (where && typeof where === 'object') ? where
      : where === 'up' ? (lv.up || lv.start) : where === 'down' ? (lv.down || lv.start)
      : where === 'wp' ? (lv.wp || lv.start) : where === 'portal' ? (lv.portal || lv.start)
      : where === 'side' ? (lv.side || lv.start) : where === 'next' ? (lv.next || lv.start) : lv.start;
    let px = pos.x, py = pos.y;
    if (monAt(lv, px, py)) {
      for (const [dx, dy] of DIR8) if (passable(lv, px + dx, py + dy) && !monAt(lv, px + dx, py + dy)) { px += dx; py += dy; break; }
    }
    S.p.x = px; S.p.y = py;
    for (const a of S.allies) placeAlly(a);
    S.p.deep = Math.max(S.p.deep || 1, lv.area.mlvl);
    S.p.inTown = lv.area.type === 'camp';
    wardenify(lv);
    if (lv.dw && lv.dw.length) {   // 倒下後再回來：樹牆收回去重來，不然人會被關在牆外
      for (const i of lv.dw) lv.map[i] = T.FLOOR; lv.dw = [];
      for (const m of lv.mons) if (m.type === 'anselia' && m.hp > 0 && m.arena) { m.arena = { x: m.x, y: m.y, r: D.ANSELIA.arena }; m.closed = 0; m.cd.close = S.turn + D.ANSELIA.closeEvery; }
    }
    if (lv.tidal && lv.tidal.length && !lv.tide) lv.tide = { high: false, next: S.turn + D.TIDE.low };
    cultCalm(lv);
    cityFaction(lv);
    vowEnter(prev, lv);
    ch3Shape(lv);
    if (!S.p.inTown && S.flags.c10_lie && lv.area.id === 'outer' && R()() < D.C10_LIE.chance) exposedPack(lv);
    if (S.p.inTown) { lv.seen.fill(1); refreshShop(); refreshBlack(); checkCarry(); if (lv.campId === 'oasis') { giveCure(); mineIncome(); } }
    if (!S.p.inTown && chOf(lv) === 3) S.flags.trim_armed = true;
    if (!S.p.inTown && chOf(lv) === 2) { S.flags.cure_armed = true; S.flags.mine_armed = true; S.flags.job_armed = true; rollHunters(lv); }
    if (!S.p.inTown && !S.flags['visit_' + id]) {
      S.flags['visit_' + id] = true;
      const see = lv.area.see && typeof lv.area.see === 'object' ? (lv.area.see[S.p.cls] || lv.area.see.all) : lv.area.see;   // 物件：照職業給不同的畫面（職業個人線）
      beat(see ? { k: 'area', area: lv.area.name, see } : { k: 'area', area: lv.area.name });
      // 第一次進這區就遇見的人（M9-2 暫代；M9-7 改成區域裡的劇情事件）
      if (lv.area.meet && !S.flags[lv.area.meet]) { S.flags[lv.area.meet] = true; const m = D.MEET[lv.area.meet]; if (m) { log(m.log, 'sys'); beat({ k: 'meet', who: m.who, see: m.see }); } }
    }
    // 傳送點：區域入口附近那座，第一次進區域不算啟動，要走到才算
    updateFov();
  }

  // ---------- 視野與直線 ----------
  function line(x0, y0, x1, y1) {
    const out = [];
    let dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx + dy, x = x0, y = y0;
    while (!(x === x1 && y === y1)) {
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x += sx; }
      if (e2 <= dx) { err += dx; y += sy; }
      out.push([x, y]);
    }
    return out;
  }
  // sight＝只看得見就好（漲潮的海水看得穿，但箭和法術打不過去）
  function los(lv, x0, y0, x1, y1, sight) {
    const pts = line(x0, y0, x1, y1);
    for (let i = 0; i < pts.length - 1; i++) { const t = lv.map[pts[i][0] + pts[i][1] * lv.w]; if (t === T.WALL || (!sight && t === T.SEA)) return false; }
    return true;
  }
  function updateFov() {
    const lv = S.lv, p = S.p, r = Math.max(2, (lv.area.type === 'field' ? 7 : 6) + (S.st ? S.st.sight : 0) + (S.allies.some(a => a.crow && alive(a)) ? 2 : 0) - (lv.storm ? 3 : 0));
    lv.vis.fill(0);
    for (let y = p.y - r; y <= p.y + r; y++) for (let x = p.x - r; x <= p.x + r; x++) {
      if (!inside(lv, x, y)) continue;
      const dx = x - p.x, dy = y - p.y;
      if (dx * dx + dy * dy > r * r + 1) continue;
      if (los(lv, p.x, p.y, x, y, true)) { const i = x + y * lv.w; lv.vis[i] = 1; lv.seen[i] = 1; }
    }
  }
  const visible = (x, y) => inside(S.lv, x, y) && S.lv.vis[x + y * S.lv.w] === 1;

  // 投射物：從玩家往 (tx,ty) 方向飛，最多 range 格，遇到怪物或牆停下
  function trace(tx, ty, range) {
    const p = S.p, lv = S.lv;
    let dx = tx - p.x, dy = ty - p.y;
    if (!dx && !dy) return null;
    const k = range / Math.max(Math.abs(dx), Math.abs(dy));
    const ex = p.x + Math.round(dx * k), ey = p.y + Math.round(dy * k);
    const path = [];
    for (const [x, y] of line(p.x, p.y, ex, ey)) {
      if (!passable(lv, x, y)) break;
      path.push([x, y]);
      const m = monAt(lv, x, y);
      if (m) return { mon: m, path, end: [x, y] };
      if (path.length >= range) break;
    }
    const end = path.length ? path[path.length - 1] : [p.x, p.y];
    return { mon: null, path, end };
  }

  // ---------- 傷害 ----------
  function damageMon(m, n, o) {
    o = o || {};
    if (m.phantom) { popPhantom(m); return false; }
    if (m.faction === 'neutral') return false;   // 跪著的墮落者不受傷
    if (m.under) { if (!o.quiet) log(`${m.name} 潛在水底下，打不到。`, 'floor'); return false; }
    if (m.status.rot) n *= 1.2;
    if (m.status.mark) n *= 1 + m.status.mark.pct / 100;
    if (m.status.cursed && !o.ally) n *= 1.25;
    if (!o.raw) { if (m.fallen && S.st.fallenPct) n *= 1 + S.st.fallenPct / 100; if (m.undead && S.st.undeadPct) n *= 1 + S.st.undeadPct / 100; }
    if (hasAff(m, 'spellRes') && o.c && o.c !== 'out') n *= 0.6;
    if (m.res && o.c && m.res[o.c]) n *= 1 - m.res[o.c] / 100;   // 鹽晶魔像：抗冰、怕火
    if (m.type === 'regent' && S.lv.mons.some(x => x.guardOf === m.uid && x.hp > 0)) { n *= 1 - D.REGENT.guardRed; o.extra = (o.extra || '') + ' 僕從擋下一半'; }
    if (m.type === 'anselia') {
      if (S.lv.mons.some(x => x.guardOf === m.uid && x.hp > 0)) { n *= 1 - D.ANSELIA.nunRed; o.extra = (o.extra || '') + ` 聖詩擋下${'零一二三四五六七八九'[Math.round(D.ANSELIA.nunRed * 10)]}成`; }
      if (m.closed) n *= 1 + m.closed * D.ANSELIA.closeBonus / 100;
    }
    if (m.type === 'mirror' && echoesOf(m).length) { n *= 1 - D.MIRROR.echoRed; o.extra = (o.extra || '') + ' 倒影們擋下三成'; }
    if (m.type === 'oath') {
      if (shadesOf(m).length) { n *= 1 - D.OATH.shadeRed; o.extra = (o.extra || '') + ' 誓言之影擋下一半'; }
      const vb = vowBonus(m); if (vb > 1) { n *= vb; o.extra = (o.extra || '') + ' 你守住了誓言'; }
    }
    if (m.faction === 'watch') provokeWatch(m);
    if (m.hidden) { m.hidden = false; }
    if (m.ward) {   // 祭司的祝福：擋下這一次
      m.ward = false; m.awake = true; m.provoked = true;
      fx({ k: 'float', x: m.x, y: m.y, t: '擋下', c: 'holy', delay: o.delay || 0 });
      if (!o.quiet) log(D.HOLY.log.blocked.replace('{n}', m.name), 'floor');
      return false;
    }
    n = Math.max(1, Math.round(n));
    m.hp -= n; m.awake = true; m.provoked = true; S.target = m;
    fx({ k: 'float', x: m.x, y: m.y, t: String(n), c: o.c || 'out', big: !!o.big, delay: o.delay || 0 });
    if (!o.quiet) log(`${o.verb || '你擊中'} ${m.name}，造成 ${n} 點傷害${o.extra ? '（' + o.extra.trim() + '）' : ''}。`, 'hit');
    if (m.hp <= 0 && m.type === 'sword' && swordRise(m)) return false;
    if (m.hp <= 0) { killMon(m, o.delay || 0); return true; }
    if (m.type === 'ago') agoOaths(m);
    if (m.enrage && !m.raged && m.hp < m.maxhp * 0.5) {   // 琥珀成癮者：血少時咬碎一顆黑琥珀
      m.raged = true; m.fast = true; m.dmin = Math.round(m.dmin * 1.3); m.dmax = Math.round(m.dmax * 1.3);
      fx({ k: 'float', x: m.x, y: m.y, t: '狂暴！', c: 'fire', delay: (o.delay || 0) + 60 });
      log(`${m.name} 咬碎了一顆黑琥珀，眼睛整個紅了。`, 'warn');
    }
    // 雷電強化：被打時放電
    if (hasAff(m, 'lightEnch') && !o.noProc && R()() < 0.4 && cheb(m.x, m.y, S.p.x, S.p.y) <= 3) {
      fx({ k: 'proj', x0: m.x, y0: m.y, x1: S.p.x, y1: S.p.y, ch: '⚡', delay: (o.delay || 0) + 80 });
      const d = hurtPlayer(R().int(2, 4) + m.mlvl * 2, 'light');
      if (d) log(`${m.name} 釋放電弧，你受到 ${d} 點雷電傷害。`, 'hurt');
    }
    return false;
  }

  // 審判的記號：下一次受傷 ×1.5，用掉就沒了
  function judgedHit(n) {
    const p = S.p;
    if (!p.status.judged || n <= 0) return n;
    delete p.status.judged; log(D.HOLY.log.judged, 'hurt'); fx({ k: 'float', x: p.x, y: p.y, t: '審判', c: 'holy' });
    return Math.round(n * D.HOLY.judgeMul);
  }
  // 玩家受傷（元素傷害會被抗性減免；回傳實際傷害）
  const RES = { fire: 'resF', cold: 'resC', light: 'resL', poison: 'resP' };
  function hurtPlayer(n, elem) {
    const p = S.p;
    if (S.dead) return 0;
    if (elem && RES[elem]) n = n * (1 - (S.st[RES[elem]] || 0) / 100);
    if (p.buffs.aegis) n = n * (1 - p.buffs.aegis.red / 100);
    if (p.status.hexed) n *= 1.2;
    if (elem === 'holy') n *= 1 - E.holyRed() / 100;   // 審判之光這類聖光傷害
    n = judgedHit(n);
    n = Math.max(0, Math.round(n));
    if (!n) return 0;
    p.hp -= n;
    fx({ k: 'float', x: p.x, y: p.y, t: '-' + n, c: elem ? elem : 'in', delay: 60 });
    if (p.hp <= 0) { p.hp = 0; S.dead = true; log('你倒下了……', 'death'); }
    return n;
  }

  function attackMon(m, mult, opt) {
    opt = opt || {};
    const d0 = opt.delay || 0;
    if (!opt.noLunge) fx({ k: 'lunge', who: 'p', dx: sgn(m.x - S.p.x), dy: sgn(m.y - S.p.y), delay: d0 });
    if (m.phantom) { popPhantom(m); return false; }   // 幻影：一碰就散（這一下白費了）
    if (m.faction === 'watch' && (m.cityf || m.holyf)) { m.provoked = true; provokeWatch(m); }   // 對中立的墮落者、聖騎士動手：沒打中也算
    const def = 5 + m.mlvl * 6;
    const chance = hitChance(S.st.arTotal + (opt.arBonus || 0), def, S.p.lvl, m.mlvl);
    if (R()() * 100 >= chance) { log(`你的攻擊被 ${m.name} 閃過了。`, 'miss'); fx({ k: 'float', x: m.x, y: m.y, t: '閃避', c: 'miss', delay: d0 }); return false; }
    const st = S.st;
    let phys = Math.max(1, Math.round(R().int(st.dmin, st.dmax) * st.mult * mult));
    const el = k => st[k] > 0 ? R().int(Math.ceil(st[k] / 2), st[k]) : 0;
    const fire = el('fire'), cold = el('cold'), light = st.light > 0 ? R().int(1, st.light) : 0, poison = st.poison;
    const crit = st.crit + E.vowCrit();   // 灰羽獵人守住「不後退」：暴擊 +20%
    if (crit && R()() * 100 < crit) { phys *= 2; fx({ k: 'float', x: m.x, y: m.y, t: '致命！', c: 'crit', delay: d0 + 40 }); }
    // 打碎凍結的敵人
    if (m.status.freeze > 0 && R()() < 0.35) {
      phys = Math.round(phys * 1.5); m.status.freeze = 0;
      fx({ k: 'float', x: m.x, y: m.y, t: '碎裂！', c: 'cold', delay: d0 + 60 });
    }
    if (hasAff(m, 'stoneskin')) phys = Math.max(1, Math.round(phys * 0.5));
    const total = phys + fire + cold + light + poison;
    if (st.ls > 0) { const heal = Math.floor(total * st.ls / 100); if (heal > 0) S.p.hp = Math.min(st.maxhp, S.p.hp + heal); }
    if (opt.stun && m.hp - total > 0) m.status.stun = Math.max(m.status.stun || 0, opt.stun);
    let extra = '';
    if (fire) extra += ` 🔥${fire}`;
    if (cold) extra += ` ❄️${cold}`;
    if (light) extra += ` ⚡${light}`;
    if (poison) extra += ` ☠${poison}`;
    return damageMon(m, total, { verb: opt.verb || '你擊中', delay: d0, big: opt.big, quiet: opt.quiet, extra, c: 'out' });
  }

  // 法術傷害（必中）
  function spellHit(m, lo, hi, elem, o) {
    o = o || {};
    let n = R().int(lo, hi);
    if (!o.flat) n *= S.st.spell * (elem === 'fire' ? 1 + S.st.firePct / 100 : 1);
    const killed = damageMon(m, n, { c: elem, quiet: o.quiet !== false, delay: o.delay || 0, big: o.big });
    if (killed) return true;
    if (elem === 'fire') {
      const pv = slx('pyre') ? D.SKILLS.pyre.v(slx('pyre')).burn : 0;
      if (o.burn || (pv && R()() * 100 < pv)) m.status.burn = { t: 3, d: Math.max(1, Math.round(n * 0.25)) };
    }
    if (o.slow) m.status.slow = Math.max(m.status.slow || 0, o.slow);
    if (o.freeze) m.status.freeze = Math.max(m.status.freeze || 0, o.freeze);
    return false;
  }

  function killMon(m, delay) {
    const lv = S.lv;
    lv.mons = lv.mons.filter(x => x !== m);
    fx({ k: 'die', uid: m.uid, delay: delay || 0 });
    if (S.target === m) S.target = null;
    log(`${m.name} 倒下了。`, m.boss ? 'boss' : m.elite ? 'rare' : 'kill');
    if (m.confess && !m.phantom && E.holyStage() <= D.HOLY.confessStage && S.p.hp > 0) {   // 懺悔者：倒下時替乾淨的人回一點血
      const b = S.p.hp; S.p.hp = Math.min(S.st.maxhp, S.p.hp + Math.max(1, Math.round(S.st.maxhp * D.HOLY.confessPct / 100)));
      if (S.p.hp > b) { log(D.HOLY.log.confess.replace('{n}', m.name).replace('{h}', S.p.hp - b), 'heal'); fx({ k: 'float', x: S.p.x, y: S.p.y, t: '+' + (S.p.hp - b), c: 'heal', delay: (delay || 0) + 80 }); }
    }
    if (m.boss) { S.flags['dead_' + m.type] = true; const md = D.MONSTERS[m.type], rv = md && md.reveal && (md.reveal[S.p.cls] || md.reveal.all);
      beat(rv ? { k: 'boss', name: m.name, area: lv.area.name, see: rv } : { k: 'boss', name: m.name, area: lv.area.name }); }
    if (hasAff(m, 'fireEnch') || m.burst) {
      fx({ k: 'area', cells: DIR8.map(([dx, dy]) => [m.x + dx, m.y + dy]).concat([[m.x, m.y]]), c: 'fire', delay: (delay || 0) + 100 });
      if (cheb(m.x, m.y, S.p.x, S.p.y) <= 1) { const d = hurtPlayer(R().int(3, 6) + m.mlvl * 3, 'fire'); if (d) log(`${m.name} 的屍體爆炸了！你受到 ${d} 點火焰傷害。`, 'hurt'); }
    }
    if (m.poisonBurst) {   // 毒囊屍：死掉時爆出一圈毒霧
      fx({ k: 'area', cells: DIR8.map(([dx, dy]) => [m.x + dx, m.y + dy]).concat([[m.x, m.y]]), c: 'poison', delay: (delay || 0) + 100 });
      if (cheb(m.x, m.y, S.p.x, S.p.y) <= 1) { const d = hurtPlayer(R().int(2, 4) + m.mlvl * 2, 'poison'); applyPoison(S.p, m); if (d) log(`${m.name} 的肚子破了，毒霧噴到你身上（${d}）。`, 'hurt'); }
    }
    if (m.revive && !m.revived && !m.summoned) { lv.risers = lv.risers || []; lv.risers.push({ m, at: S.turn + 3 }); }
    if (m.spore) {   // 毒菇：死掉時在周圍留下幾回合的毒霧格
      const cells = [[m.x, m.y]].concat(DIR8.map(([dx, dy]) => [m.x + dx, m.y + dy])).filter(([x, y]) => passable(lv, x, y));
      for (const [x, y] of cells) if (!lv.hazard.some(h => h.x === x && h.y === y)) lv.hazard.push({ x, y, until: S.turn + D.CH3_TRAITS.sporeTurns + 1, d: 2 + m.mlvl, c: 'poison', msg: '毒菇的孢子嗆得你直咳，造成 {d} 點毒素傷害。' });
      fx({ k: 'area', cells, c: 'poison', delay: (delay || 0) + 100 });
      if (lv.vis[m.x + m.y * lv.w]) log(`${m.name} 破開來，一團黃色的孢子在地上散開。`, 'warn');
    }
    if (m.sprout && !m.summoned && R()() < D.CH3_TRAITS.sprout) {   // 長出：倒下的地方冒出一株藤蔓
      const v = makeMonster('vine', m.mlvl, m.x, m.y, R()); v.summoned = true; v.awake = true; lv.mons.push(v);
      if (lv.vis[m.x + m.y * lv.w]) log(`${m.name} 倒下的地方，一株帶刺的藤蔓鑽了出來。`, 'warn');
    }
    if (!m.summoned) { lv.corpses = lv.corpses || []; lv.corpses.push({ x: m.x, y: m.y, hp: m.maxhp, until: S.turn + 20 }); if (lv.corpses.length > 30) lv.corpses.shift(); }
    if (m.status.mark) { S.p.mp = Math.min(S.st.maxmp, S.p.mp + m.status.mark.mana); fx({ k: 'float', x: S.p.x, y: S.p.y, t: '+' + m.status.mark.mana, c: 'cold', delay: 120 }); }
    if (S.st.lifeKill) S.p.hp = Math.min(S.st.maxhp, S.p.hp + S.st.lifeKill);
    if (S.st.manaKill) S.p.mp = Math.min(S.st.maxmp, S.p.mp + S.st.manaKill);
    gainXp(m.xp);
    for (const a of S.allies) mercGainXp(a, Math.round(m.xp * 0.7));
    dropLoot(m.x, m.y, m.mlvl, m.boss, m);
    if (m.elite) dropLoot(m.x, m.y, m.mlvl, false, m, 3);
    const md = D.MONSTERS[m.type];
    if (md.deathLog) md.deathLog.forEach(t => log(t, 'boss'));
    if (m.type === 'guard' && chOf(lv) === 2) E.addBounty(D.BOUNTY.guardKill, '殺了城衛');
    if (m.hunter) {
      const g = m.mlvl * D.BOUNTY.reward; S.gold += g; (S.huntDead = S.huntDead || []).push(m.hunter);
      log(`🎯 ${m.name}倒下了。你從他身上翻出寫著你名字的懸賞單，和 ${g} 金幣。`, 'loot');
    }
    for (const u of D.UNIQUES) if (u.boss === m.type) { const it = makeUnique(u, m.mlvl); placeItem(m.x, m.y, { kind: 'gear', item: it }); log(`${m.name}身上掉出了一件暗金：${u.name}。`, 'rare'); }
    if (m.type === 'addict' && R()() < D.AMBER.addictDrop) placeItem(m.x, m.y, { kind: 'pot', item: potion('amber') });
    if ((m.type === 'cultist' || m.type === 'choirNun') && !m.summoned && !S.flags.c9_self && R()() < D.PLAGUE.holyDrop) placeItem(m.x, m.y, { kind: 'pot', item: potion('holy') });
    if (m.type === 'thirster') for (let k = 0; k < D.AMBER.thirsterDrop; k++) placeItem(m.x, m.y, { kind: 'pot', item: potion('amber') });
    if (m.type === 'regent') {
      if (D.BOUNTY.clearHalf && S.bounty) { const h = Math.ceil(S.bounty / 2); E.addBounty(-h, '攝政倒台，城裡亂成一團，沒人顧得上通緝令'); }
      lv.mons.filter(o => o.summoned).forEach(o => { o.hp = 0; fx({ k: 'die', uid: o.uid, delay: 200 }); });
      lv.mons = lv.mons.filter(o => !o.summoned); lv.mpend = []; lv.storm = null;
      log('沙暴停了。聖所裡安靜得只剩下核心的嗡鳴聲。', 'sys');
      lv.event = { id: 'c6', x: m.x, y: m.y, used: false };
      log('走到核心那裡（🖤），決定第二封印的下場。', 'sys');
    }
    if (m.shadeOf) { const bo = lv.mons.find(o => o.uid === m.guardOf); if (bo) bo.cd.shade = S.turn + D.OATH.shadeGap; }
    vowKill(lv, m);
    if (m.duel && !lv.mons.some(o => o.duel && o.hp > 0 && o !== m)) duelWon(lv);
    if (m.type === 'oath') {
      lv.mons.filter(o => o.summoned).forEach(o => { o.hp = 0; fx({ k: 'die', uid: o.uid, delay: 200 }); });
      lv.mons = lv.mons.filter(o => !o.summoned); lv.mpend = []; m.door = null;
      if (D.EVENTS.c15) { lv.event = { id: 'c15', x: m.x, y: m.y, used: false }; log('走到祭壇中間那個人面前（🖤），決定下一個三百年。', 'sys'); }
      else log('（誰來立下一個三百年的誓言——第 5 章抉擇三、結局——會在之後的版本開放。）', 'sys');
    }
    if ((m.type === 'captain' || m.type === 'anselia' || m.type === 'ago' || m.type === 'mirror' || m.type === 'sword' || m.type === 'oath') && !D.UNIQUES.some(u => u.boss === m.type)) {   // 首領暗金（M9-6 換成專屬的）
      const it = randomGear(m.mlvl, 'unique'); placeItem(m.x, m.y, { kind: 'gear', item: it }); log(`${m.name}身上掉出了一件暗金。`, 'rare');
    }
    if (m.type === 'captain') { lv.mons.filter(o => o.summoned).forEach(o => { o.hp = 0; fx({ k: 'die', uid: o.uid, delay: 200 }); }); lv.mons = lv.mons.filter(o => !o.summoned); }
    if (m.type === 'anselia') {
      lv.mons.filter(o => o.summoned).forEach(o => { o.hp = 0; fx({ k: 'die', uid: o.uid, delay: 200 }); });
      lv.mons = lv.mons.filter(o => !o.summoned); lv.mpend = [];
      if (lv.dw && lv.dw.length) { for (const i of lv.dw) lv.map[i] = T.FLOOR; lv.dw = []; log('長進來的樹牆一圈圈枯萎、倒下，聖所又空了出來。', 'sys'); }
      if (D.EVENTS.c9) { lv.event = { id: 'c9', x: m.x, y: m.y, used: false }; log('走到核心那裡（🖤），決定第三封印的下場。', 'sys'); }
      else log('（第三封印的抉擇會在之後的版本開放。）', 'sys');
    }
    if (m.type === 'mirror') {
      lv.mons.filter(o => o.summoned).forEach(o => { o.hp = 0; fx({ k: 'die', uid: o.uid, delay: 200 }); });
      lv.mons = lv.mons.filter(o => !o.summoned);
      if (m.flip) { for (const i of m.flip.a.concat(m.flip.b)) if (lv.map[i] === T.SEA) lv.map[i] = T.FLOOR; m.flip = null; log('翻進深淵的地板一塊塊浮回原位，房間安靜了下來。', 'sys'); }
      if (D.EVENTS.c12) { lv.event = { id: 'c12', x: m.x, y: m.y, used: false }; log('一盞燈從深淵的另一頭走過來。走到碎掉的倒影那裡（🖤），決定它的下場。', 'sys'); }
      else log('一盞燈從深淵的另一頭走過來。（倒影的下場——第 4 章抉擇三——會在之後的版本開放。）', 'sys');
    }
    if (m.type === 'abbess') {
      lv.event = { id: 'c3', x: m.x, y: m.y, used: false };
      lv.mons.filter(o => o.summoned).forEach(o => { o.hp = 0; fx({ k: 'die', uid: o.uid, delay: 200 }); });
      lv.mons = lv.mons.filter(o => !o.summoned); lv.hazard = []; lv.mpend = [];
      log('走到核心那裡（🖤），決定它的下場。', 'sys');
    }
  }

  function gainXp(n) {
    const p = S.p;
    if (p.lvl >= D.MAX_LVL) return;
    p.xp += n;
    while (p.lvl < D.MAX_LVL && p.xp >= D.xpNeed(p.lvl)) {
      p.xp -= D.xpNeed(p.lvl); p.lvl++;
      p.attrPts += 5; p.skillPts += 1;
      recalc();
      p.hp = Math.min(S.st.maxhp, p.hp + Math.floor(S.st.maxhp * 0.5));
      p.mp = S.st.maxmp;
      log(`⬆ 你升到了 ${p.lvl} 級！獲得 5 屬性點、1 技能點。`, 'lvl');
    }
    if (p.lvl >= D.MAX_LVL) p.xp = 0;
  }

  function placeItem(x, y, obj) {
    const lv = S.lv;
    for (const [dx, dy] of [[0, 0]].concat(DIR8)) {
      const nx = x + dx, ny = y + dy;
      if (passable(lv, nx, ny) && !lv.items.some(f => f.x === nx && f.y === ny)) { lv.items.push(Object.assign({ x: nx, y: ny }, obj)); return; }
    }
    lv.items.push(Object.assign({ x, y }, obj));
  }

  // 擲稀有度：由稀有到普通依序判定；mult＝精英／首領倍率，再乘魔法物品尋獲
  function rollRarity(mlvl, mult) {
    if (!D.LOOT.rarity) return 'normal';
    const mf = 1 + (S.st.mfPct || 0) / 100, k = (mult || 1) * mf, L = mlvl - 1;
    const r = R()() * 100;
    let acc = 0;
    for (const [rar, p] of [['unique', 0.3 + 0.25 * L], ['corrupt', 0.3 + 0.25 * L], ['rare', 1 + L], ['magic', 6 + 3 * L]]) {
      acc += p * k; if (r < acc) return rar;
    }
    return 'normal';
  }
  function dropLoot(x, y, mlvl, boss, mon, eliteMult) {
    const n = boss ? 4 : eliteMult ? 2 : 1;
    for (let i = 0; i < n; i++) {
      if (eliteMult) { placeItem(x, y, { kind: 'gear', item: randomGear(mlvl, rollRarity(mlvl, eliteMult)) }); continue; }
      if (!boss && R()() > 0.45 * (S.p.buffs.amber ? 1 + D.AMBER.loot / 100 : 1) * (1 + (S.st.lootPct || 0) / 100) * (E.vowLoot() ? 1 + D.VOW.lootPct / 100 : 1)) continue;
      const r = R()();
      if (!boss && r < 0.36) placeItem(x, y, { kind: 'gold', amount: Math.round(R().int(3, 10) * mlvl * (1 + (S.st.goldPct || 0) / 100)), ch: '💰' });
      else if (!boss && r < 0.54) placeItem(x, y, { kind: 'pot', item: potion(R()() < 0.55 ? 'hp' : 'mp') });
      else if (!boss && r < 0.60) placeItem(x, y, { kind: 'mat', item: mat(R()() < 0.6 ? 'scroll_id' : 'scroll_tp') });
      else {
        // 首領第一件必定黃裝以上
        let rar = rollRarity(mlvl, boss ? 3 : 1);
        if (boss && i === 0 && (rar === 'normal' || rar === 'magic')) rar = 'rare';
        placeItem(x, y, { kind: 'gear', item: randomGear(mlvl + (boss ? 1 : 0), rar) });
      }
    }
    // 墮落系怪物偶爾掉腐化結晶
    if (mon && mon.fallen && R()() < 0.08) placeItem(x, y, { kind: 'mat', item: mat('shard') });
  }

  // ---------- 怪物行動 ----------
  function monstersAct() {
    const lv = S.lv;
    if (S.p.buffs.amber && S.turn % D.AMBER.actEvery === 0) return;   // 黑琥珀：每 3 回合你多動一次（這回合怪物來不及反應）
    const dist = bfsMulti(lv, hostilesOf({ faction: 'enemy' }).map(u => [u.x, u.y]));
    for (const m of lv.mons.slice()) {
      if (m.hp <= 0 || m.faction === 'neutral' || m.faction === 'watch') continue;
      const i = m.x + m.y * lv.w;
      if (m.fallen && !m.provoked && corrFx().fallenPeace) continue;   // 墮落階段：低階墮落者不主動攻擊
      if (!m.awake) { if (lv.vis[i]) m.awake = true; else continue; }
      if (m.status.taunt && --m.status.taunt.t <= 0) delete m.status.taunt;
      if (m.status.cursed && --m.status.cursed <= 0) delete m.status.cursed;
      if (m.status.charm && --m.status.charm <= 0) { delete m.status.charm; m.faction = 'enemy'; if (lv.vis[i]) log(`${m.name}回過神來。`, 'floor'); }
      if (m.status.rot && --m.status.rot <= 0) delete m.status.rot;
      if (m.status.mark && --m.status.mark.t <= 0) delete m.status.mark;
      if (m.status.freeze > 0) { m.status.freeze--; continue; }
      if (m.status.stun > 0) { m.status.stun--; continue; }
      let skip = m.slow && S.turn % 2 === 1;
      if (m.status.slow > 0) { m.status.slow--; if (S.turn % 2 === 1) skip = true; }
      if (skip) continue;
      let acts = m.fast && !(m.status.slow > 0) && S.turn % 2 === 0 ? 2 : 1;
      if (hasAff(m, 'swift') && !(m.status.slow > 0)) acts++;
      if (S.p.status.slow && S.turn % 2 === 0) acts++;   // 玩家被緩速：怪物每兩回合多動一次
      for (let a = 0; a < acts && !S.dead && m.hp > 0; a++) monAct(m, dist);
      if (m.status.root && --m.status.root <= 0) delete m.status.root;
      if (S.dead) return;
    }
  }

  function monAct(m, dist) {
    const lv = S.lv;
    if (m.phantom) {   // 幻影只會跟著你，不會攻擊
      const hs = hostilesOf(m); if (!hs.length) return;
      if (cheb(m.x, m.y, S.p.x, S.p.y) > 1) stepToward(m, S.p.x, S.p.y);
      return;
    }
    // 目標：最近的敵對單位（玩家或隊友）
    const hs = hostilesOf(m);
    if (!hs.length) return;
    let p = hs[0], best0 = 1e9;
    for (const u of hs) { const d = cheb(m.x, m.y, u.x, u.y); if (d < best0) { best0 = d; p = u; } }
    const tt = m.status.taunt && hs.find(u => u.uid === m.status.taunt.by);
    if (tt) { p = tt; best0 = cheb(m.x, m.y, tt.x, tt.y); }
    const c = best0;
    if (m.status.charm) { if (c === 1 || (m.ranged && c <= 6 && los(lv, m.x, m.y, p.x, p.y))) return monAttack(m, c > 1, p); stepToward(m, p.x, p.y); return; }   // 被魅惑：去打自己的同伴
    if (m.under) { m.hp = Math.min(m.maxhp, m.hp + Math.max(1, Math.round(m.maxhp * (m.boss ? D.TIDE.bossDiveHeal : D.TIDE.diveHeal)))); return; }   // 潛在水底：回血、不行動
    if (m.hidden && m.hang) {   // 倒吊的屍體：掛在天花板上，你走到旁邊才掉下來，第一下必定命中
      if (c > 1) return;
      m.hidden = false; m.sureHit = true;
      log(`頭頂上有東西鬆開了——${m.name}直直掉到你身上！`, 'warn'); fx({ k: 'float', x: m.x, y: m.y, t: '！', c: 'fire' });
      return monAttack(m, false, p);
    }
    if (m.hidden) {   // 運河爬蟲：埋在沙裡，靠近才鑽出來
      if (c > 2) return;
      m.hidden = false; log(`${m.name} 從沙底下鑽了出來！`, 'warn'); fx({ k: 'float', x: m.x, y: m.y, t: '！', c: 'fire' });
      return;
    }
    if (m.behind && c >= 2 && c <= 6 && (m.cd.dive || 0) <= S.turn && isPlayer(p)) {   // 流沙魔：沉進沙裡，從背後冒出來
      const bx = p.x - (S.lastDir ? S.lastDir[0] : 0), by = p.y - (S.lastDir ? S.lastDir[1] : 1);
      const spots = [[bx, by]].concat(DIR8.map(([dx, dy]) => [p.x + dx, p.y + dy])).filter(([x, y]) => passable(lv, x, y) && !unitAt(x, y));
      if (spots.length) {
        fx({ k: 'trail', cells: [[m.x, m.y]], c: 'poison', ch: m.ch });
        m.x = spots[0][0]; m.y = spots[0][1]; m.cd.dive = S.turn + 6;
        log(`${m.name} 沉進沙裡——下一刻從你背後冒了出來！`, 'warn');
        return;
      }
    }
    if (m.type === 'abbess' && abbessAct(m, p, c)) return;
    if (m.type === 'thirster' && thirsterAct(m, p, c)) return;
    if (m.type === 'regent' && regentAct(m, p, c)) return;
    if (m.type === 'captain' && captainAct(m, p, c)) return;
    if (m.type === 'anselia' && anseliaAct(m, p, c)) return;
    if (m.type === 'ago' && agoAct(m, p, c)) return;
    if (m.type === 'mirror' && mirrorAct(m, p, c)) return;
    if (m.type === 'sword' && swordAct(m, p, c)) return;
    if (m.type === 'oath' && oathAct(m, p, c)) return;
    if (m.shadeOf && shadeAct(m, p, c)) return;
    if (m.healer && healerAct(m)) return;
    if (ch4Act(m, p, c)) return;
    if (ch5Act(m, p, c)) return;
    if (c === 1) return monAttack(m, false, p);
    if (m.still) { if (m.ranged && c <= 6 && los(lv, m.x, m.y, p.x, p.y)) monAttack(m, true, p); return; }   // 不會動的遠程怪（樹人臉、長根的安瑟拉）
    if (m.status.root > 0) { if (m.ranged && c <= 6 && los(lv, m.x, m.y, p.x, p.y)) monAttack(m, true, p); return; }   // 被捕獸夾夾住：不能移動
    if (hasAff(m, 'blinkstep') && c > 2 && c <= 10 && S.turn % 5 === 0) {
      const spots = DIR8.map(([dx, dy]) => [p.x + dx, p.y + dy]).filter(([x, y]) => passable(lv, x, y) && !monAt(lv, x, y));
      if (spots.length) {
        fx({ k: 'trail', cells: [[m.x, m.y]], c: 'cold', ch: m.ch });
        const s0 = R().pick(spots); m.x = s0[0]; m.y = s0[1];
        log(`${m.name} 瞬間出現在你身旁！`, 'warn');
        return;
      }
    }
    if (m.ranged && c <= 6 && los(lv, m.x, m.y, p.x, p.y)) return monAttack(m, true, p);
    let best = null, bd = dist[m.x + m.y * lv.w];
    if (bd < 0) bd = 9999;
    for (const [dx, dy] of DIR8) {
      const nx = m.x + dx, ny = m.y + dy;
      if (!passable(lv, nx, ny) || unitAt(nx, ny)) continue;
      const d = dist[nx + ny * lv.w];
      if (d >= 0 && d < bd) { bd = d; best = [nx, ny]; }
    }
    if (best) { const ox = m.x, oy = m.y; m.x = best[0]; m.y = best[1]; stepTrap(m); if (m.sandTrail) makeQuick(lv, ox, oy); }
  }

  // ---------- 第 4 章怪物特性（M11-3）----------
  // 理智在 M11-5 才做：先記下扣了多少，M11-5 把 E.addSanity 接上
  function loseSanity(n, why) {
    S.p.sanHit = (S.p.sanHit || 0) + n;
    addSanity(-n, why);
  }
  // ---------- 理智（M11-5）----------
  const sanOn = () => S.p.san != null && S.flags.ch4_start;
  E.sanMax = () => D.SANITY.max - (S.flags.c11_night ? 10 : 0) + (S.flags.c12_free ? D.C12.sanUp : 0);
  E.sanity = () => sanOn() ? Math.round(S.p.san) : null;
  E.sanStage = () => { if (!sanOn()) return null; if (S.p.status.panic) return 3; const v = S.p.san; return v < D.SANITY.deep ? 2 : v < D.SANITY.warn ? 1 : 0; };
  function addSanity(n, why, raw) {
    if (!sanOn() || !n) return 0;
    const A = D.SANITY, p = S.p, before = p.san;
    if (n < 0 && !raw) {
      if (S.flags.ch4_warden) return 0;   // 登上倒懸王座：這座城不再啃你
      if (p.sanGrace && S.turn < p.sanGrace) return 0;   // 剛從恐慌回過神：一小段時間內不再往下掉
      if (chOf(S.lv) !== 4 || S.lv.area.type === 'camp' || p.status.panic) return 0;   // 營地不掉；恐慌中不再往下掉
      n *= A.stageMul[CG.stage(p.corr)] * (S.flags.c9_self ? A.selfMul : 1) * (1 - Math.min(80, S.st.calmPct || 0) / 100);
    }
    p.san = Math.max(0, Math.min(E.sanMax(), p.san + n));
    if ((before < A.warn) !== (p.san < A.warn)) recalc();   // 「定心」詞綴跟著理智 50 開關
    if (before >= A.warn && p.san < A.warn) log(A.log.warn, 'corrupt');
    if (before >= A.deep && p.san < A.deep) log(A.log.deep, 'corrupt');
    if (p.san <= 0 && before > 0) {
      p.status.panic = A.panicTurns; log(A.log.panic, 'corrupt'); fx({ k: 'shake' });
      beat({ k: 'panic' });
    }
    return p.san - before;
  }
  E.addSanity = addSanity;
  function sanityTick() {
    if (!sanOn()) return;
    const A = D.SANITY, p = S.p, lv = S.lv;
    if (p.status.panic && --p.status.panic <= 0) { delete p.status.panic; p.san = A.afterPanic; p.sanGrace = S.turn + A.panicGrace; log(A.log.calm, 'sys'); }
    if (chOf(lv) !== 4 || lv.area.type === 'camp' || S.flags.ch4_warden) return;
    if (S.turn % A.tickEvery === 0) addSanity(-1);
    const every = p.san < A.deep ? A.phantomFast : p.san < A.warn ? A.phantomSlow : 0;
    if (every && S.turn % every === 0) spawnPhantom(lv);
  }
  // 聖光格（M12-3）：乾淨的人站上去回血，墮落的人扣血；審判記號倒數；淨化護符倒數
  function holyTick() {
    const p = S.p, lv = S.lv, H = D.HOLY;
    if (p.status.judged && --p.status.judged <= 0) delete p.status.judged;
    if (p.buffs.ward && --p.buffs.ward.t <= 0) { delete p.buffs.ward; log(H.log.wardEnd, 'sys'); for (const L of Object.values(S.levels)) cityFaction(L); }
    if (!!p.onHoly !== onHoly()) recalc();   // 「聖輝」跟著站的格子開關
    if (S.dead || !lv || lv.map[p.x + p.y * lv.w] !== T.HOLY) return;
    const x2 = lv.mons.some(o => o.type === 'oath' && o.hp > 0 && o.phase >= 2) ? D.OATH.holyX : 1;   // 大誓約審判中：聖光加倍
    const pct = H.tilePct[E.holyStage()] * x2;
    let n = Math.max(1, Math.round(S.st.maxhp * Math.abs(pct) / 100 * (pct < 0 ? E.holyMul() * (1 - E.holyRed() / 100) : 1)));
    if (pct > 0) {
      const b = p.hp; p.hp = Math.min(S.st.maxhp, p.hp + n);
      if (p.hp > b) { fx({ k: 'float', x: p.x, y: p.y, t: '+' + (p.hp - b), c: 'heal' }); if (!lv.holyHint) { lv.holyHint = 1; log(H.log.heal, 'heal'); } }
    } else {
      n = Math.min(n, p.hp - 1);   // 聖光不會直接把你燒死，最多燒到剩 1 點
      if (n > 0) { p.hp -= n; fx({ k: 'float', x: p.x, y: p.y, t: '-' + n, c: 'holy' }); if (!lv.holyHint) { lv.holyHint = 1; log(H.log.burn, 'warn'); } }
    }
  }
  // 幻影：假的怪物，跟真的長一樣；打到就消失（白費一回合），不會攻擊你
  function spawnPhantom(lv) {
    const p = S.p, pool = lv.area.monsters.filter(t => D.MONSTERS[t] && !D.MONSTERS[t].boss);
    if (!pool.length) return;
    const spots = [];
    for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) {
      const d = Math.max(Math.abs(dx), Math.abs(dy)); if (d < 4 || d > 6) continue;
      const x = p.x + dx, y = p.y + dy;
      if (passable(lv, x, y) && !unitAt(x, y) && lv.vis[x + y * lv.w]) spots.push([x, y]);
    }
    if (!spots.length) return;
    const [x, y] = R().pick(spots), m = makeMonster(R().pick(pool), lv.area.mlvl, x, y, R());
    Object.assign(m, { phantom: true, awake: true, xp: 0, summoned: true });
    lv.mons.push(m);
  }
  function popPhantom(m) {
    m.hp = 0; S.lv.mons = S.lv.mons.filter(o => o !== m);
    fx({ k: 'die', uid: m.uid }); fx({ k: 'float', x: m.x, y: m.y, t: '幻影', c: 'corrupt' });
    log(D.SANITY.log.phantom.replace('{n}', m.name), 'corrupt');
  }
  E._loseSanity = loseSanity;
  function ch4Act(m, p, c) {
    const lv = S.lv, T4 = D.CH4_TRAITS, seen = lv.vis[m.x + m.y * lv.w];
    if (m.gaze && isPlayer(p) && seen && c <= T4.gazeR && (m.x === p.x || m.y === p.y || Math.abs(m.x - p.x) === Math.abs(m.y - p.y)) && los(lv, m.x, m.y, p.x, p.y)) {
      if (!m.gazed) { m.gazed = true; log(`${m.name}盯住了你。只要還在牠的視線上，你就覺得腦子裡有東西在被一點一點挖走。`, 'warn'); }
      loseSanity(T4.gazeSan, m.name); fx({ k: 'float', x: p.x, y: p.y, t: '凝視', c: 'corrupt' });
    }
    if (m.scream && seen && c <= T4.screamR && S.turn >= (m.cd.scream || 0)) {
      m.cd.scream = S.turn + T4.screamEvery;
      loseSanity(T4.screamSan, m.name);
      fx({ k: 'float', x: m.x, y: m.y, t: '尖叫！', c: 'corrupt' }); fx({ k: 'shake' });
      log(`${m.name}張大嘴尖叫——那聲音不是從耳朵進來的，是從你腦子裡響起來的。`, 'warn');
      return true;
    }
    if (m.chain && isPlayer(p) && c >= 2 && c <= T4.chainR && S.turn >= (m.cd.chain || 0) && los(lv, m.x, m.y, p.x, p.y)) {
      m.cd.chain = S.turn + T4.chainCd;
      monAttack(m, true, p); return true;
    }
    if (m.mimic && c > 1 && S.lastMoveTurn === S.turn - 1 && S.lastDir) {   // 湖中倒影：你往哪走，牠就往哪走
      const nx = m.x + S.lastDir[0], ny = m.y + S.lastDir[1];
      if (passable(lv, nx, ny) && !unitAt(nx, ny)) { m.x = nx; m.y = ny; return true; }
    }
    return false;
  }
  // 第 5 章怪物特性（M12-3）：審判、祝福、鐘聲
  function ch5Act(m, p, c) {
    const lv = S.lv, H = D.HOLY, seen = lv.vis[m.x + m.y * lv.w];
    if (m.bell && isPlayer(p) && seen && c <= H.bellR && S.turn >= (m.cd.bell || 0)) {
      m.cd.bell = S.turn + H.bellEvery;
      p.status.daze = 1;
      fx({ k: 'float', x: m.x, y: m.y, t: '噹——', c: 'holy' }); fx({ k: 'shake' });
      log(H.log.bell.replace('{n}', m.name), 'warn');
      return true;
    }
    if (m.judge && isPlayer(p) && !p.status.judged && c <= H.judgeR && S.turn >= (m.cd.judge || 0) && los(lv, m.x, m.y, p.x, p.y)
        && R()() < H.judgeChance[E.holyStage()]) {
      m.cd.judge = S.turn + H.judgeCd;
      p.status.judged = H.judgeTurns + 1;   // 這一回合結束時會先倒數一次
      fx({ k: 'float', x: p.x, y: p.y, t: '有罪', c: 'holy' });
      log(H.log.judge.replace('{n}', m.name), 'warn');
      return true;
    }
    if (m.bless && S.turn >= (m.cd.bless || 0)) {
      const t = lv.mons.find(o => o !== m && o.hp > 0 && o.faction === m.faction && !o.ward && !o.phantom && cheb(m.x, m.y, o.x, o.y) <= H.blessR);
      if (t) {
        m.cd.bless = S.turn + H.blessCd; t.ward = true;
        fx({ k: 'float', x: t.x, y: t.y, t: '祝福', c: 'holy' });
        if (seen) log(H.log.bless.replace('{n}', m.name).replace('{t}', t.name), 'floor');
        return true;
      }
    }
    return false;
  }
  // 倒懸之城的陣營：外城、王宮的墮落者看你的腐化決定敵友（每隻生成時擲過一次骰，腐化變了重算；被你打過的不算）
  E.cityTier = function () {
    const F = D.CITY_FACTION;
    if (S.flags.ch4_warden) return F.chance.length - 1;   // 登上倒懸王座：全城中立
    let t = F.stageTier[CG.stage(S.p.corr)] || 0;
    if (F.upFlags.some(k => S.flags[k])) t++;
    return Math.min(t, F.chance.length - 1);
  };
  E.cityFactionLabel = () => S.lv && S.lv.area.faction ? D.CITY_FACTION.label[E.cityTier()] : '';
  // 白燭的聖光與聖騎士（M12-3）：看腐化（淨化護符在身上時當成「動搖」）
  const onHoly = () => !!(S.lv && S.p && S.lv.map[S.p.x + S.p.y * S.lv.w] === T.HOLY);
  // 受到的聖光傷害減免：「遮光」詞綴＋晨星的聖盾（你在她身邊 2 格內 −50%），最多 75%
  E.holyRed = () => Math.min(75, (S.st.wardPct || 0) + (S.allies.some(a => alive(a) && mercHas(a, 'holyShield') && cheb(a.x, a.y, S.p.x, S.p.y) <= 2) ? 50 : 0));
  E.holyStage = () => { const st = CG.stage(S.p.corr); return S.p.buffs.ward ? Math.min(st, D.HOLY.wardStage) : st; };
  E.holyMul = () => Object.entries(D.HOLY.mulFlags).reduce((k, [f, v]) => S.flags[f] ? k * v : k, 1);
  E.holyTier = function () {
    const H = D.HOLY;
    if (H.hostileFlags.some(k => S.flags[k])) return 0;
    let t = H.stageTier[E.holyStage()] || 0;
    for (const k of H.upFlags) if (S.flags[k]) t++;
    return Math.min(t, D.CITY_FACTION.chance.length - 1);
  };
  E.holyFactionLabel = () => S.lv && S.lv.area.holyf ? D.HOLY.label[E.holyTier()] : '';
  function cityFaction(lv) {
    if (!lv || !lv.area || !(lv.area.faction || lv.area.holyf)) return;
    const holy = !!lv.area.holyf, ch = D.CITY_FACTION.chance[holy ? E.holyTier() : E.cityTier()];
    for (const m of lv.mons) {
      if (!(holy ? m.holyf : m.cityf) || m.hp <= 0 || m.boss || m.provoked) continue;
      if (m.fr == null) m.fr = R()();
      const calm = m.fr < ch;
      if (calm && m.faction === 'enemy') { m.faction = 'watch'; m.awake = false; }
      else if (!calm && m.faction === 'watch') m.faction = 'enemy';
    }
  }
  E._cityFaction = () => cityFaction(S.lv);

  // 鐘樓祭司：每 4 回合治療 4 格內傷得最重的同伴
  function healerAct(m) {
    if ((m.cd.heal || 0) > S.turn) return false;
    let best = null;
    for (const o of S.lv.mons) if (o !== m && o.hp > 0 && o.hp < o.maxhp * 0.7 && cheb(m.x, m.y, o.x, o.y) <= 4 && (!best || o.hp / o.maxhp < best.hp / best.maxhp)) best = o;
    if (!best) return false;
    const h = Math.round(best.maxhp * 0.25);
    best.hp = Math.min(best.maxhp, best.hp + h); m.cd.heal = S.turn + 4;
    fx({ k: 'float', x: best.x, y: best.y, t: '+' + h, c: 'heal' });
    if (S.lv.vis[m.x + m.y * S.lv.w]) log(`${m.name}${(D.MONSTERS[m.type] || {}).healVerb || '搖響手中的鈴'}，${best.name}恢復了 ${h} 點生命。`, 'warn');
    return true;
  }
  // 院長三階段：①召喚修士 ②冰冷彈幕（預告一回合）③封印裂縫
  function abbessAct(m, tgt, c) {
    const A = D.ABBESS, lv = S.lv, r = m.hp / m.maxhp;
    const ph = r <= A.phase3 ? 3 : r <= A.phase2 ? 2 : 1;
    if ((m.phase || 1) < ph) { m.phase = ph; log(A.lines[ph], 'boss'); fx({ k: 'shake' }); }
    if (!m.phase) { m.phase = 1; log(A.lines[1], 'boss'); }
    const t = S.turn;
    if (ph >= 3 && t % A.crackEvery === 0) {
      let n = 0;
      for (let k = 0; k < 30 && n < A.crackCount; k++) {
        const x = tgt.x + R().int(-3, 3), y = tgt.y + R().int(-3, 3);
        if (!passable(lv, x, y) || lv.hazard.some(h => h.x === x && h.y === y)) continue;
        lv.hazard.push({ x, y, until: t + A.crackLife, d: 4 + m.mlvl * 2 }); n++;
      }
      log('黑色的裂縫在地面蔓延。別站在上面。', 'warn');
      return true;
    }
    if (ph >= 2 && t % A.barrageEvery === 0) {
      const cells = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (passable(lv, tgt.x + dx, tgt.y + dy) || (dx === 0 && dy === 0)) cells.push([tgt.x + dx, tgt.y + dy]);
      lv.mpend.push({ cells, land: t + 1, lo: 5 + m.mlvl * 2, hi: 9 + m.mlvl * 3, c: 'cold', name: m.name });
      log(`${m.name}舉起雙手，冰冷的光在你周圍凝聚……`, 'warn');
      return true;
    }
    if (t % A.summonEvery === 0 && lv.mons.filter(o => o.summoned).length < A.summonMax) {
      const spots = DIR8.map(([dx, dy]) => [m.x + dx, m.y + dy]).filter(([x, y]) => passable(lv, x, y) && !unitAt(x, y) && !monAt(lv, x, y));
      if (spots.length) {
        const [x, y] = R().pick(spots), o = makeMonster(A.summonType, m.mlvl, x, y, R());
        o.summoned = true; o.awake = true; o.xp = Math.round(o.xp * 0.3); lv.mons.push(o);
        log(`${m.name}呼喚，一名${o.name}從陰影裡爬了起來。`, 'warn');
        return true;
      }
    }
    return false;
  }
  // 把一格地板變成流沙（記在 lv.dq，存檔時一起存）
  function makeQuick(lv, x, y) {
    const i = x + y * lv.w;
    if (!inside(lv, x, y) || lv.map[i] !== T.FLOOR) return false;
    lv.map[i] = T.QUICK; (lv.dq = lv.dq || []).push(i); return true;
  }
  // 渴死者：吸水、噴沙
  function thirsterAct(m, tgt, c) {
    const A = D.THIRSTER, lv = S.lv, t = S.turn;
    if (!m.half && m.hp < m.maxhp * A.sprayAt) { m.half = true; log(A.lines.half, 'boss'); fx({ k: 'shake' }); }
    if (m.half && t >= (m.cd.spray || 0)) {
      m.cd.spray = t + A.sprayEvery; let n = 0;
      for (let dy = -A.sprayR; dy <= A.sprayR; dy++) for (let dx = -A.sprayR; dx <= A.sprayR; dx++)
        if ((dx || dy) && !unitAt(m.x + dx, m.y + dy) && R()() < 0.6 && makeQuick(lv, m.x + dx, m.y + dy)) n++;
      fx({ k: 'area', cells: DIR8.map(([dx, dy]) => [m.x + dx, m.y + dy]), c: 'poison' });
      log(A.lines.spray, 'warn');
      if (n) return true;
    }
    if (t >= (m.cd.drain || 0) && c <= A.drainR) {
      m.cd.drain = t + A.drainEvery; let got = 0;
      for (const u of [S.p].concat(S.allies)) {
        if (!alive(u) || cheb(m.x, m.y, u.x, u.y) > A.drainR) continue;
        got += hurtUnit(u, R().int(2, 4) + Math.round(m.mlvl * 1.5), null) || 0;
      }
      m.hp = Math.min(m.maxhp, m.hp + got);
      fx({ k: 'float', x: m.x, y: m.y, t: '+' + got, c: 'heal' });
      log(A.lines.drain + (got ? `（他回了 ${got} 點生命）` : ''), 'warn');
      return true;
    }
    return false;
  }
  // 攝政瓦洛斯：拍賣官（叫僕從）→ 流沙之軀（留流沙、拖慢）→ 裂縫（沙暴、沙柱）
  function regentAct(m, tgt, c) {
    const A = D.REGENT, lv = S.lv, r = m.hp / m.maxhp, t = S.turn;
    const ph = r <= A.phase3 ? 3 : r <= A.phase2 ? 2 : 1;
    if (!m.phase) { m.phase = 1; log(A.lines[1], 'boss'); }
    if (m.phase < ph) {
      m.phase = ph; log(A.lines[ph], 'boss'); fx({ k: 'shake' });
      if (ph >= 2) m.sandTrail = true;
      if (ph >= 3) { lv.storm = { until: 1e9, boss: true }; m.cd.pillar = t + 1; }
    }
    if (ph >= 3 && t >= (m.cd.pillar || 0)) {   // 沙柱：預告一回合，十字五格
      m.cd.pillar = t + A.pillarEvery;
      const cells = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [tgt.x + dx, tgt.y + dy]).filter(([x, y]) => inside(lv, x, y) && !FP.solid(lv.map[x + y * lv.w]));
      lv.mpend.push({ cells, land: t + 1, lo: 6 + m.mlvl * 2, hi: 10 + m.mlvl * 3, c: 'out', name: m.name, msg: '沙柱從裂縫裡噴出來，打中你，造成 {d} 點傷害。', noSlow: true });
      log('地面在你腳邊隆起——裂縫要噴沙了！快離開十字範圍。', 'warn');
      return true;
    }
    if (t >= (m.cd.summon || 0) && lv.mons.filter(o => o.guardOf === m.uid && o.hp > 0).length < A.summonMax) {
      m.cd.summon = t + A.summonEvery;
      const spots = DIR8.map(([dx, dy]) => [m.x + dx, m.y + dy]).filter(([x, y]) => passable(lv, x, y) && !unitAt(x, y));
      let n = 0;
      for (let k = 0; k < A.summonN && spots.length; k++) {
        const [x, y] = spots.splice(R().int(0, spots.length - 1), 1)[0];
        const o = makeMonster('servant', m.mlvl, x, y, R());
        o.summoned = true; o.awake = true; o.guardOf = m.uid; o.xp = Math.round(o.xp * 0.3); lv.mons.push(o); n++;
      }
      if (n) { log(`瓦洛斯敲下拍賣槌：「${n} 號、${n + 1} 號，上。」${n} 名買下的僕從擋到他前面。`, 'warn'); return true; }
    }
    return false;
  }
  // 溺死的船長：漲潮時潛水（在 setTide 處理）；退潮時叫出溺屍
  function captainAct(m, tgt, c) {
    const A = D.CAPTAIN, lv = S.lv, t = S.turn;
    if (!m.said) { m.said = true; log(A.lines.start, 'boss'); }
    if (t >= (m.cd.summon || 0) && lv.mons.filter(o => o.guardOf === m.uid && o.hp > 0).length < A.summonMax) {
      m.cd.summon = t + A.summonEvery;
      const spots = DIR8.map(([dx, dy]) => [m.x + dx, m.y + dy]).filter(([x, y]) => passable(lv, x, y) && !unitAt(x, y));
      let n = 0;
      for (let k = 0; k < A.summonN && spots.length; k++) {
        const [x, y] = spots.splice(R().int(0, spots.length - 1), 1)[0];
        const o = makeMonster('drowned', m.mlvl, x, y, R()); o.summoned = true; o.awake = true; o.guardOf = m.uid; o.xp = Math.round(o.xp * 0.3); lv.mons.push(o); n++;
      }
      if (n) { log(A.lines.summon.replace('{n}', n), 'warn'); return true; }
    }
    return false;
  }
  // 慈光院長安瑟拉：唱詩修女 → 長根不動、預告纏根 → 四周一圈圈長成樹牆
  function anseliaAct(m, tgt, c) {
    const A = D.ANSELIA, lv = S.lv, r = m.hp / m.maxhp, t = S.turn;
    const ph = r <= A.phase3 ? 3 : r <= A.phase2 ? 2 : 1;
    if (!m.phase) {
      m.phase = 1; log(A.lines[1], 'boss');
      const spots = DIR8.map(([dx, dy]) => [m.x + dx, m.y + dy]).filter(([x, y]) => passable(lv, x, y) && !unitAt(x, y));
      for (let k = 0; k < A.nuns && spots.length; k++) {
        const [x, y] = spots.splice(R().int(0, spots.length - 1), 1)[0];
        const o = makeMonster('choirNun', m.mlvl, x, y, R()); o.summoned = true; o.awake = true; o.guardOf = m.uid; o.healer = false; o.xp = Math.round(o.xp * 0.5); o.dmin = Math.max(1, Math.round(o.dmin * A.nunDmg)); o.dmax = Math.max(1, Math.round(o.dmax * A.nunDmg)); lv.mons.push(o);
      }
      m.cd.choir = t + A.choirEvery;
    }
    if (m.phase < ph) {
      m.phase = ph; log(A.lines[ph], 'boss'); fx({ k: 'shake' });
      if (ph >= 2) { m.still = true; m.ranged = true; m.cd.root = t + 1; }
      if (ph >= 3) { m.arena = { x: m.x, y: m.y, r: A.arena }; m.closed = 0; m.cd.close = t + 1; }
    }
    if (ph >= 3 && t >= (m.cd.close || 0) && m.arena.r > A.minR) {   // 外圈一圈地面變成樹牆
      m.cd.close = t + A.closeEvery;
      const R0 = m.arena.r, cells = [];
      for (let dy = -R0; dy <= R0; dy++) for (let dx = -R0; dx <= R0; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== R0) continue;
        const x = m.arena.x + dx, y = m.arena.y + dy, i = x + y * lv.w;
        if (!inside(lv, x, y) || ![T.FLOOR, T.TIDE, T.QUICK, T.HOLY].includes(lv.map[i])) continue;
        lv.map[i] = T.WALL; (lv.dw = lv.dw || []).push(i); cells.push([x, y]);
      }
      m.arena.r = R0 - 1; m.closed++;
      // 被樹長到的人往裡面推
      // 主角和同伴就算站在圈外也一起推進來（不然會被關在樹牆外面，打不到她）；怪物只推站在樹牆上的
      const reach = FP.bfs(lv.map, lv.w, lv.h, m.x, m.y);   // 只推到走得到她的格子（圈裡可能有被舊牆隔開的死角）
      const inner = (u, rr) => { let best = null, bd = 1e9;
        for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) { const x = m.arena.x + dx, y = m.arena.y + dy;
          if (!passable(lv, x, y) || unitAt(x, y) || reach[x + y * lv.w] < 0) continue; const d = Math.max(Math.abs(x - u.x), Math.abs(y - u.y)); if (d < bd) { bd = d; best = [x, y]; } }
        if (best) { u.x = best[0]; u.y = best[1]; } };
      const outside = u => Math.max(Math.abs(u.x - m.arena.x), Math.abs(u.y - m.arena.y)) > m.arena.r;
      for (const u of [S.p].concat(S.allies)) if (alive(u) && (outside(u) || reach[u.x + u.y * lv.w] < 0)) inner(u, m.arena.r);
      for (const u of lv.mons) if (alive(u) && cells.some(([x, y]) => x === u.x && y === u.y)) inner(u, m.arena.r);
      updateFov();
      fx({ k: 'area', cells, c: 'poison' });
      log(A.close.replace('{b}', m.closed * A.closeBonus), 'warn');
      return true;
    }
    if (ph >= 2 && t >= (m.cd.root || 0)) {   // 預告一回合：你身邊一圈長出纏人的根
      m.cd.root = t + A.rootEvery;
      const cells = [[0, 0]].concat(DIR8).map(([dx, dy]) => [tgt.x + dx, tgt.y + dy]).filter(([x, y]) => inside(lv, x, y) && !FP.solid(lv.map[x + y * lv.w]));
      lv.mpend.push({ cells, land: t + 1, lo: 4 + m.mlvl, hi: 7 + m.mlvl * 2, c: 'out', name: m.name, msg: '根從地底鑽出來纏住你的腳，造成 {d} 點傷害。', noSlow: true, stuck: true });
      log(A.root, 'warn');
      return true;
    }
    if (ph === 1 && t >= (m.cd.choir || 0)) {   // 修女一起唱詩治療她
      m.cd.choir = t + A.choirEvery;
      const nuns = lv.mons.filter(o => o.guardOf === m.uid && o.hp > 0).length;
      if (nuns && m.hp < m.maxhp) {
        const h = Math.min(m.maxhp - m.hp, Math.round(m.maxhp * A.choirPct * nuns)); m.hp += h;
        fx({ k: 'float', x: m.x, y: m.y, t: '+' + h, c: 'heal' }); log(A.choir.replace('{h}', h), 'warn'); return true;
      }
    }
    return false;
  }
  // ---------- 第 4 章首領（M11-4）----------
  // 第一位斷誓者・亞戈：每掉 25% 血說出一個違背的誓言，拿走你身上一個增益；沒有就理智 −10
  function agoAct(m, tgt, c) {
    if (!m.said) { m.said = true; log(D.AGO.start, 'boss'); }
    agoOaths(m);
    return false;
  }
  function agoOaths(m) {   // 被打到也會馬上檢查（不等他的回合）
    const A = D.AGO;
    m.step = m.step || 0;
    while (m.step < A.steps.length && m.hp > 0 && m.hp <= m.maxhp * A.steps[m.step]) {
      log(A.oaths[m.step], 'boss'); fx({ k: 'shake' });
      const p = S.p, ks = Object.keys(p.buffs).filter(k => !D.CH4_TRAITS.stealSkip.includes(k));
      if (ks.length) { const k = R().pick(ks); delete p.buffs[k]; recalc(); log(A.took.replace('{b}', D.BUFF_NAME[k] || '增益'), 'hurt'); fx({ k: 'float', x: p.x, y: p.y, t: '被奪走', c: 'corrupt' }); }
      else { loseSanity(A.noBuffSan, m.name); log(A.none, 'hurt'); }
      m.step++;
    }
  }
  // 倒影：你的樣子 → 你帶過的人 → 天地翻轉
  const echoesOf = m => S.lv.mons.filter(o => o.echoOf === m.uid && o.hp > 0);
  function mirrorAct(m, tgt, c) {
    const A = D.MIRROR, lv = S.lv, t = S.turn, r = m.hp / m.maxhp;
    const ph = r <= A.phase3 ? 3 : r <= A.phase2 ? 2 : 1;
    if (!m.phase) { m.phase = 1; log(A.lines[1], 'boss'); m.cd.skill = t + 1; }
    if (m.phase < ph) {
      m.phase = ph; log(A.lines[ph], 'boss'); fx({ k: 'shake' });
      if (ph === 2) mirrorEchoes(m);
      if (ph === 3) { m.flip = mirrorCells(m); m.flip.next = t + 2; }
    }
    if (m.flip) mirrorFlip(m);
    if (S.dead) return true;
    const es = echoesOf(m);
    if (ph >= 2 && es.length) {   // 倒影們還在：自己躲在後面補血
      if (t >= (m.cd.heal || 0) && es.some(o => o.hp < o.maxhp)) {
        m.cd.heal = t + A.healEvery; let h = 0;
        for (const o of es) { const d = Math.min(o.maxhp - o.hp, Math.round(o.maxhp * A.healPct)); o.hp += d; h += d; fx({ k: 'float', x: o.x, y: o.y, t: '+' + d, c: 'heal' }); }
        log(A.heal.replace('{h}', h), 'warn'); return true;
      }
      if (c <= 3 && isPlayer(tgt)) { stepToward(m, tgt.x, tgt.y, true); return true; }
      return c > 1;
    }
    if (ph !== 2 && t >= (m.cd.skill || 0) && isPlayer(tgt) && c <= A.skillR && los(lv, m.x, m.y, tgt.x, tgt.y)) {   // 用你學會的主動技能打你
      const own = Object.keys(S.p.skills || {}).filter(k => S.p.skills[k] > 0 && D.SKILLS[k] && D.SKILLS[k].type !== 'passive');
      m.cd.skill = t + A.skillEvery;
      if (own.length) {
        const sk = D.SKILLS[R().pick(own)];
        log(A.skill.replace('{s}', sk.name), 'boss');
        fx({ k: 'proj', x0: m.x, y0: m.y, x1: tgt.x, y1: tgt.y, ch: sk.ch || '✦' });
        const d = hurtPlayer(Math.max(1, Math.round(R().int(m.dmin, m.dmax) * A.skillMult) - S.st.dmgRed), null);
        if (d) log(`倒影的「${sk.name}」打中你，造成 ${d} 點傷害。`, 'hurt');
        return true;
      }
    }
    return false;
  }
  function mirrorEchoes(m) {
    const A = D.MIRROR, lv = S.lv;
    const seen = [...new Set(S.allies.concat(S.roster || []).map(a => a.mid).filter(Boolean))];
    const pool = seen.length ? seen : Object.keys(D.MERCS);
    const pick = []; while (pick.length < A.echoes && pick.length < pool.length) { const k = R().pick(pool); if (!pick.includes(k)) pick.push(k); }
    while (pick.length < A.echoes) pick.push(R().pick(Object.keys(D.MERCS)));
    const spots = DIR8.map(([dx, dy]) => [m.x + dx, m.y + dy]).filter(([x, y]) => passable(lv, x, y) && !unitAt(x, y));
    for (const mid of pick) {
      if (!spots.length) break;
      const [x, y] = spots.splice(R().int(0, spots.length - 1), 1)[0], md = D.MERCS[mid];
      const o = makeMonster('echo', m.mlvl, x, y, R());
      Object.assign(o, { name: md.name + '的倒影', echo: mid, echoOf: m.uid, summoned: true, awake: true, ranged: (md.range || 1) > 1 });
      lv.mons.push(o);
    }
  }
  // 天地翻轉：首領房四周的地板分成兩層（2×2 一格的棋盤），輪流翻進深淵
  function mirrorCells(m) {
    const lv = S.lv, R0 = D.MIRROR.flipR, a = [], b = [];
    for (let dy = -R0; dy <= R0; dy++) for (let dx = -R0; dx <= R0; dx++) {
      const x = m.x + dx, y = m.y + dy, i = x + y * lv.w;
      if (!inside(lv, x, y) || lv.map[i] !== T.FLOOR) continue;
      if (dx === 0 || dy === 0) continue;   // 十字通道不翻：永遠走得到倒影身邊
      ((((x >> 1) + (y >> 1)) & 1) ? b : a).push(i);
    }
    return { a, b, cur: null, next: 0, warned: false };
  }
  function mirrorFlip(m) {
    const A = D.MIRROR, lv = S.lv, F = m.flip, t = S.turn;
    const nextKey = F.cur === 'a' ? 'b' : 'a';
    if (!F.warned && t >= F.next - 1) {
      F.warned = true;
      fx({ k: 'area', cells: F[nextKey].map(i => [i % lv.w, (i / lv.w) | 0]), c: 'corrupt' });
      log(A.warn, 'warn');
    }
    if (t < F.next) return;
    if (F.cur) for (const i of F[F.cur]) if (lv.map[i] === T.SEA) lv.map[i] = T.FLOOR;
    const gone = new Set(F[nextKey]);
    for (const i of gone) lv.map[i] = T.SEA;
    F.cur = nextKey; F.next = t + A.flipEvery; F.warned = false;
    const ok = (x, y) => inside(lv, x, y) && !gone.has(x + y * lv.w) && passable(lv, x, y) && !unitAt(x, y);
    const shove = u => { for (let r = 1; r <= 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && ok(u.x + dx, u.y + dy)) { u.x += dx; u.y += dy; return true; } return false; };
    log(A.flip, 'boss'); fx({ k: 'shake' });
    if (gone.has(S.p.x + S.p.y * lv.w) && shove(S.p)) { loseSanity(A.flipSan, m.name); log(A.pushed, 'hurt'); fx({ k: 'float', x: S.p.x, y: S.p.y, t: '翻轉', c: 'corrupt' }); }
    for (const u of S.allies) if (alive(u) && gone.has(u.x + u.y * lv.w)) shove(u);
    for (const o of lv.mons) if (o.hp > 0 && gone.has(o.x + o.y * lv.w)) shove(o);
    // 翻完要是走不到倒影身邊：沿著你和它之間的直線浮回一條路
    if (FP.bfs(lv.map, lv.w, lv.h, m.x, m.y)[S.p.x + S.p.y * lv.w] < 0)
      for (const [x, y] of line(S.p.x, S.p.y, m.x, m.y)) { const i = x + y * lv.w; if (gone.has(i) && lv.map[i] === T.SEA) lv.map[i] = T.FLOOR; }
    updateFov();
  }
  E._mirrorFlip = () => { const m = S.lv.mons.find(o => o.type === 'mirror'); if (m && m.flip) mirrorFlip(m); };

  // ---------- 第 5 章首領（M12-4）----------
  // 劍之聖者：倒下三次、站起來兩次，每次換一把劍
  function swordAct(m, tgt, c) {
    const A = D.SWORD;
    if (!m.said) { m.said = true; log(A.start, 'boss'); }
    if (m.blade === 'fire' && S.turn % 2 === 0) {   // 火劍：身邊兩格每兩回合燒一次
      const n = R().int(2, 4) + Math.round(m.mlvl * 0.5);
      for (const u of [S.p].concat(S.allies)) {
        if (!alive(u) || cheb(m.x, m.y, u.x, u.y) > A.burnR) continue;
        const d = hurtUnit(u, n, 'fire');
        if (isPlayer(u) && d) log(A.burn.replace('{d}', d), 'hurt');
      }
      fx({ k: 'area', cells: ringCells(m.x, m.y, A.burnR), c: 'fire' });
    }
    return false;
  }
  function ringCells(cx, cy, r) { const out = []; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (inside(S.lv, cx + dx, cy + dy)) out.push([cx + dx, cy + dy]); return out; }
  function swordRise(m) {
    const A = D.SWORD;
    m.lives = (m.lives || A.lives) - 1;
    if (m.lives <= 0) return false;
    const stage = A.lives - m.lives;   // 1：冰劍；2：火劍
    m.hp = m.maxhp; m.status = {};
    m.innate = (m.innate || []).filter(k => k !== 'coldEnch' && k !== 'fireEnch');
    if (stage === 1) { m.blade = 'ice'; m.chill = true; m.innate.push('coldEnch'); m.name = '劍之聖者（冰劍）'; }
    else { m.blade = 'fire'; m.chill = false; m.innate.push('fireEnch'); m.name = '劍之聖者（火劍）'; }
    log(A.rise[stage], 'boss'); fx({ k: 'shake' }); fx({ k: 'float', x: m.x, y: m.y, t: '再起', c: stage === 1 ? 'cold' : 'fire' });
    return true;
  }
  // 大誓約
  const shadesOf = m => S.lv.mons.filter(o => o.shadeOf && o.guardOf === m.uid && o.hp > 0);
  function spawnShade(m, orig) {
    const lv = S.lv, md = D.MONSTERS[orig], k = 1 + 0.35 * (m.mlvl - 1), kd = 1 + 0.25 * (m.mlvl - 1);
    const spots = DIR8.map(([dx, dy]) => [m.x + dx * 2, m.y + dy * 2]).concat(DIR8.map(([dx, dy]) => [m.x + dx, m.y + dy])).filter(([x, y]) => passable(lv, x, y) && !unitAt(x, y));
    if (!spots.length) return null;
    const [x, y] = spots[0], o = makeMonster('shade', m.mlvl, x, y, R());
    const hp = Math.max(1, Math.round((md.hp[0] + md.hp[1]) / 2 * k * D.OATH.shadeHp));
    Object.assign(o, { name: (orig === 'mirror' ? '倒影' : md.name) + '的誓言之影', shadeOf: orig, guardOf: m.uid, summoned: true, awake: true,
      hp, maxhp: hp, dmin: Math.round(md.dmg[0] * kd), dmax: Math.round(md.dmg[1] * kd), ranged: orig === 'abbess' || orig === 'anselia' });
    o.cd.move = S.turn + 1;
    lv.mons.push(o);
    log(D.OATH.shade.replace('{n}', o.name), 'boss'); fx({ k: 'float', x, y, t: '誓言之影', c: 'holy' });
    return o;
  }
  // 誓言之影：各自用原首領的一招
  function shadeAct(m, tgt, c) {
    const A = D.OATH, lv = S.lv, t = S.turn, L = A.shadeMove, bo = lv.mons.find(o => o.uid === m.guardOf);
    if (t < (m.cd.move || 0)) return false;
    const k = m.shadeOf;
    if (k === 'anselia') {
      if (!bo || bo.hp >= bo.maxhp) return false;
      m.cd.move = t + A.shadeEvery;
      const h = Math.min(bo.maxhp - bo.hp, Math.round(bo.maxhp * A.shadeHeal)); bo.hp += h;
      fx({ k: 'float', x: bo.x, y: bo.y, t: '+' + h, c: 'heal' }); log(L.anselia.replace('{n}', m.name).replace('{h}', h), 'warn'); return true;
    }
    if (!isPlayer(tgt) || c > 6) return false;
    m.cd.move = t + (k === 'mirror' ? 3 : A.shadeEvery);
    if (k === 'abbess') {
      const cells = ringCells(tgt.x, tgt.y, 1).filter(([x, y]) => !FP.solid(lv.map[x + y * lv.w]));
      lv.mpend.push({ cells, land: t + 1, lo: 5 + m.mlvl * 2, hi: 9 + m.mlvl * 3, c: 'cold', name: m.name });
    } else if (k === 'regent') {
      const cells = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [tgt.x + dx, tgt.y + dy]).filter(([x, y]) => inside(lv, x, y) && !FP.solid(lv.map[x + y * lv.w]));
      lv.mpend.push({ cells, land: t + 1, lo: 6 + m.mlvl * 2, hi: 10 + m.mlvl * 3, c: 'out', name: m.name, msg: '沙柱從地底噴出來，打中你，造成 {d} 點傷害。', noSlow: true });
    } else if (k === 'mirror') {
      if (!los(lv, m.x, m.y, tgt.x, tgt.y)) return false;
      const own = Object.keys(S.p.skills || {}).filter(s => S.p.skills[s] > 0 && D.SKILLS[s] && D.SKILLS[s].type !== 'passive');
      const sk = own.length ? D.SKILLS[R().pick(own)] : { name: '攻擊', ch: '✦' };
      fx({ k: 'proj', x0: m.x, y0: m.y, x1: tgt.x, y1: tgt.y, ch: sk.ch || '✦' });
      const d = hurtPlayer(Math.max(1, Math.round(R().int(m.dmin, m.dmax) * D.MIRROR.skillMult) - S.st.dmgRed), null);
      log(L.mirror.replace('{n}', m.name).replace('{s}', sk.name).replace('{d}', d), 'hurt'); return true;
    }
    log(L[k].replace('{n}', m.name), 'warn'); return true;
  }
  function oathAct(m, tgt, c) {
    const A = D.OATH, lv = S.lv, t = S.turn, r = m.hp / m.maxhp;
    const ph = r <= A.phase3 ? 3 : r <= A.phase2 ? 2 : 1;
    if (!m.phase) {
      m.phase = 1; log(A.lines[1], 'boss');
      m.queue = A.shades.filter(k => !(S.flags.c14_ring && k === A.skipRing));
      m.cd.shade = t + 1;
    }
    if (m.phase < ph) {
      m.phase = ph; log(A.lines[ph], 'boss'); fx({ k: 'shake' });
      if (ph >= 2 && !m.p2) {   // 七個誓言結束：還在的影子散掉
        m.p2 = true; m.queue = [];
        for (const o of shadesOf(m)) { o.hp = 0; fx({ k: 'die', uid: o.uid }); }
        lv.mons = lv.mons.filter(o => o.hp > 0 || !o.shadeOf);
        m.cd.wave = t; m.cd.judge = t + 2;   // 一進審判就先預告第一片聖光
      }
      if (ph === 3) startVow(m);
    }
    if (ph === 1 && m.queue && m.queue.length && !shadesOf(m).length && t >= (m.cd.shade || 0)) {
      spawnShade(m, m.queue.shift()); return true;
    }
    if (ph === 2) {
      if (t >= (m.cd.wave || 0)) {   // 預告一回合：一大片地板要變成聖光格
        m.cd.wave = t + A.waveEvery;
        const centers = [[tgt.x, tgt.y]];
        for (let k = 1; k < A.waveSpots; k++) centers.push([m.x + R().int(-4, 4), m.y + R().int(-4, 4)]);
        const set = new Set();
        for (const [cx, cy] of centers) for (const [x, y] of ringCells(cx, cy, A.waveR)) { const i = x + y * lv.w; if (lv.map[i] === T.FLOOR && R()() < 0.75) set.add(i); }
        if (set.size) { lv.mpend.push({ cells: [...set].map(i => [i % lv.w, (i / lv.w) | 0]), land: t + 1, lo: 0, hi: 0, c: 'holy', toHoly: true }); log(A.wave, 'warn'); return true; }
      }
      if (t >= (m.cd.judge || 0) && isPlayer(tgt)) {   // 審判之光：預告一回合，落在你站的那一格
        m.cd.judge = t + A.judgeEvery;
        lv.mpend.push({ cells: [[tgt.x, tgt.y]], land: t + 1, lo: 10 + m.mlvl * 3, hi: 15 + m.mlvl * 4, c: 'holy', name: m.name, msg: A.judgeHit, noSlow: true });
        log(A.judge, 'warn'); return true;
      }
    }
    if (ph === 3 && m.vow === 'knight') vowKnight(m);
    return false;
  }
  // 你的誓言（第三階段）：照職業出題
  function startVow(m) {
    const A = D.OATH, lv = S.lv, cls = S.p.cls in A.oath ? S.p.cls : 'knight';
    m.vow = cls; m.lastBreak = -99;
    log(A.vow[cls], 'boss');
    if (cls === 'knight') {   // 門：離大誓約 4～6 格、走得到的地板
      const reach = FP.bfs(lv.map, lv.w, lv.h, S.p.x, S.p.y), cand = [];
      for (let i = 0; i < lv.w * lv.h; i++) { const x = i % lv.w, y = (i / lv.w) | 0, d = cheb(x, y, m.x, m.y);
        if (d >= 4 && d <= 6 && reach[i] >= 0 && !FP.solid(lv.map[i])) cand.push([x, y]); }
      const at = cand.length ? R().pick(cand) : [S.p.x, S.p.y];
      m.door = { x: at[0], y: at[1] };
    }
  }
  function vowBreak(m, why) {
    const V = D.OATH.oath[m.vow];
    if (S.turn - m.lastBreak > 1) log(D.OATH.broke[m.vow], 'corrupt');
    m.lastBreak = S.turn;
    E.addCorruption(V.corr);
    const h = Math.min(m.maxhp - m.hp, Math.round(m.maxhp * V.heal)); m.hp += h;
    if (h) fx({ k: 'float', x: m.x, y: m.y, t: '+' + h, c: 'heal' });
  }
  function vowKnight(m) {
    const near = m.door && cheb(S.p.x, S.p.y, m.door.x, m.door.y) <= D.OATH.oath.knight.r;
    if (near) { if (!m.inDoor) { m.inDoor = true; log(D.OATH.kept, 'sys'); } }
    else { m.inDoor = false; vowBreak(m); }
  }
  // 守住誓言的好處：騎士在門旁邊它受傷 ×1.5；術士沒用火它的防禦 −25%（受傷 ×1.25）
  function vowBonus(m) {
    if (m.phase !== 3 || !m.vow) return 1;
    const V = D.OATH.oath[m.vow];
    if (m.vow === 'knight') return m.door && cheb(S.p.x, S.p.y, m.door.x, m.door.y) <= V.r ? V.bonus : 1;
    if (m.vow === 'mage') return S.turn - m.lastBreak > V.grace ? V.defDown : 1;
    return 1;
  }
  const vowBoss = k => S.lv && S.lv.mons.find(o => o.type === 'oath' && o.hp > 0 && o.phase === 3 && o.vow === k);
  E.vowCrit = () => { const m = vowBoss('hunter'); return m && S.turn - m.lastBreak > D.OATH.oath.hunter.grace ? D.OATH.oath.hunter.crit : 0; };
  E.vowState = () => { const m = S.lv && S.lv.mons.find(o => o.type === 'oath' && o.hp > 0 && o.phase === 3 && o.vow); if (!m) return null;
    const V = D.OATH.oath[m.vow];
    const ok = m.vow === 'knight' ? vowBonus(m) > 1 : S.turn - m.lastBreak > V.grace;
    return { vow: m.vow, ok, door: m.door || null }; };
  E._vowBreak = k => { const m = vowBoss(k); if (m) vowBreak(m); };
  function applyPoison(u, m) {
    const d = Math.max(1, Math.round((1 + m.mlvl) * 0.6 * (1 - (isPlayer(u) ? (S.st.resP || 0) : (typeof u.res === 'number' ? u.res : 0)) / 100)));
    u.status.poison = { t: 3, d };
  }

  function monAttack(m, ranged, tgt) {
    const shots = ranged && hasAff(m, 'multishot') ? 2 : 1;
    tgt = tgt || S.p;
    for (let i = 0; i < shots && !S.dead && m.hp > 0 && alive(tgt); i++) {
      if (isPlayer(tgt)) monAttackOnce(m, ranged, i * 120);
      else monAttackAlly(m, ranged, i * 120, tgt);
    }
  }
  // 怪物攻擊隊友（簡化版：命中看隊友防禦，元素強化照樣生效）
  function monAttackAlly(m, ranged, dl, u) {
    if (ranged) fx({ k: 'proj', x0: m.x, y0: m.y, x1: u.x, y1: u.y, ch: '➶', delay: dl });
    else fx({ k: 'lunge', who: m.uid, dx: sgn(u.x - m.x), dy: sgn(u.y - m.y), delay: dl });
    const chance = hitChance(15 + m.mlvl * 12, u.def || 10, m.mlvl, u.lvl || 1);
    if (mercHas(u, 'evade') && R()() < 0.25) { fx({ k: 'float', x: u.x, y: u.y, t: '閃避', c: 'miss', delay: dl }); return; }
    if (R()() * 100 >= chance) { fx({ k: 'float', x: u.x, y: u.y, t: '閃避', c: 'miss', delay: dl }); return; }
    let dmg = R().int(m.dmin, m.dmax);
    if (hasAff(m, 'berserk') && m.hp < m.maxhp * 0.3) dmg = Math.round(dmg * 1.5);
    if (mercHas(u, 'standFast') && u.movedTurn !== S.turn) dmg = Math.round(dmg * 0.7);   // 葛雷：站著不動 −30%
    const d = hurtUnit(u, dmg, null, { delay: dl });
    log(`${m.name} ${ranged ? '射中' : '擊中'} ${u.name}，造成 ${d} 點傷害。`, 'hurt');
    if (hasAff(m, 'coldEnch') && alive(u)) { hurtUnit(u, R().int(1, 3) + m.mlvl * 2, 'cold'); u.status.slow = Math.max(u.status.slow || 0, 2); }
    if (hasAff(m, 'fireEnch') && alive(u)) hurtUnit(u, R().int(2, 4) + m.mlvl * 2, 'fire');
    if (hasAff(m, 'vampiric')) m.hp = Math.min(m.maxhp, m.hp + Math.round(dmg * 0.5));
    if (m.poison && alive(u)) applyPoison(u, m);
    if (m.chill && alive(u)) u.status.slow = Math.max(u.status.slow || 0, 2);
  }
  function monAttackOnce(m, ranged, dl) {
    S.lastHit = m.name;
    const p = S.p;
    const gd = S.allies.find(a => alive(a) && mercHas(a, 'guardian') && !a.cd.guardian && cheb(a.x, a.y, p.x, p.y) <= 2);
    if (gd) {   // 晨星：守護，替你擋下這一擊
      gd.cd.guardian = D.MERC_SKILL.guardian.cd;
      fx({ k: 'float', x: gd.x, y: gd.y, t: '守護', c: 'holy', delay: dl });
      log(`${gd.name}舉盾擋到你前面，替你接下了${m.name}的攻擊。`, 'skill');
      return monAttackAlly(m, ranged, dl, gd);
    }
    const ar = 15 + m.mlvl * 12;
    const chance = hitChance(ar, S.st.defTotal, m.mlvl, p.lvl) - (S.allies.some(a => alive(a) && mercHas(a, 'sandVeil')) ? 10 : 0);   // 菈菈的沙之帷幕
    if (ranged) fx({ k: 'proj', x0: m.x, y0: m.y, x1: p.x, y1: p.y, ch: '➶', delay: dl });
    else fx({ k: 'lunge', who: m.uid, dx: sgn(p.x - m.x), dy: sgn(p.y - m.y), delay: dl });
    const sure = m.sureHit; m.sureHit = false;
    if (!sure && R()() * 100 >= chance) { log(`${m.name} 的攻擊落空了。`, 'mmiss'); fx({ k: 'float', x: p.x, y: p.y, t: '閃避', c: 'miss', delay: dl }); return; }
    if (!sure && !ranged && S.st.dodge && R()() * 100 < S.st.dodge) { log(`你閃過了 ${m.name} 的攻擊。`, 'mmiss'); fx({ k: 'float', x: p.x, y: p.y, t: '閃避', c: 'miss', delay: dl }); return; }
    let dmg = Math.max(1, R().int(m.dmin, m.dmax) - S.st.dmgRed);
    if (hasAff(m, 'berserk') && m.hp < m.maxhp * 0.3) dmg = Math.round(dmg * 1.5);
    if (m.holy && E.holyStage() >= 2) dmg = Math.round(dmg * (1 + D.HOLY.bonus * E.holyMul() / 100));   // 聖光：打在墮落的人身上特別痛
    if (m.holy && E.holyRed()) dmg = Math.max(1, Math.round(dmg * (1 - E.holyRed() / 100)));   // 遮光、晨星的聖盾
    dmg = judgedHit(dmg);
    const ag = p.buffs.aegis;
    let refl = 0;
    if (ag) { refl = Math.max(1, Math.round(dmg * 0.3)); dmg = Math.max(0, Math.round(dmg * (1 - ag.red / 100))); }
    p.hp -= dmg;
    log(`${m.name} ${ranged ? '射中' : '擊中'}你，造成 ${dmg} 點傷害。`, 'hurt');
    fx({ k: 'float', x: p.x, y: p.y, t: '-' + dmg, c: 'in', delay: dl });
    if (p.hp <= 0) { p.hp = 0; S.dead = true; log('你倒下了……', 'death'); return; }
    // 元素強化
    if (hasAff(m, 'coldEnch')) {
      const d = hurtPlayer(R().int(1, 3) + m.mlvl * 2, 'cold');
      p.status.slow = Math.max(p.status.slow || 0, 2);
      if (d) log(`寒氣侵入，你受到 ${d} 點冰冷傷害並被緩速。`, 'hurt');
    }
    if (hasAff(m, 'fireEnch')) {
      const d = hurtPlayer(R().int(2, 4) + m.mlvl * 2, 'fire');
      if (R()() < 0.3) p.status.burn = { t: 3, d: Math.max(1, Math.round((1 + m.mlvl) * (1 - S.st.resF / 100))) };
      if (d) log(`火焰燒灼，你受到 ${d} 點火焰傷害。`, 'hurt');
    }
    if (S.dead) return;
    if (m.poison) { if (!p.status.poison) log('你中毒了。', 'hurt'); applyPoison(p, m); }
    if (m.chill && (!m.chillP || R()() < m.chillP)) { if (!p.status.slow) log('刺骨的寒意讓你的動作變慢了。', 'hurt'); p.status.slow = Math.max(p.status.slow || 0, 2); }   // chillP：雪狼只有一部分的咬會凍住你
    if (m.sandTrail) { if (!p.status.slow) log('流沙纏上你的腿，你的動作變慢了。', 'hurt'); p.status.slow = Math.max(p.status.slow || 0, 2); }
    if (m.curse) { if (!p.status.hexed) log(`${m.name} 的詛咒纏上了你：受到的傷害 +20%。`, 'hurt'); p.status.hexed = 4; }
    if (m.plague && chOf(S.lv) === 3 && !p.buffs.holy && (p.plague || 0) < D.PLAGUE.max && R()() < D.PLAGUE.chance * (S.flags.c8_burn ? D.C8_BURN.plague : 1) * (1 - Math.min(90, S.st.plagueRes || 0) / 100)) E.addPlague(1, m.name);
    if (m.steal) {   // 拾荒者：摸走你身上一個增益
      const ks = Object.keys(p.buffs).filter(k => !D.CH4_TRAITS.stealSkip.includes(k));
      if (ks.length) { const k = R().pick(ks); delete p.buffs[k]; recalc(); log(`${m.name}的手指在你身上一撈，${D.BUFF_NAME && D.BUFF_NAME[k] || '身上的一層增益'}被摸走了。`, 'hurt'); fx({ k: 'float', x: p.x, y: p.y, t: '被偷', c: 'corrupt', delay: dl + 60 }); }
    }
    if (m.chain && cheb(m.x, m.y, p.x, p.y) > 1) {   // 鎖鏈怪：把你拉近一格
      const kx = p.x + sgn(m.x - p.x), ky = p.y + sgn(m.y - p.y);
      if (passable(S.lv, kx, ky) && !unitAt(kx, ky)) { p.x = kx; p.y = ky; updateFov(); log(`${m.name}的鎖鏈纏上你，把你往牠那邊拖了一步。`, 'hurt'); fx({ k: 'float', x: p.x, y: p.y, t: '拉近', c: 'in', delay: dl + 60 }); }
    }
    if (m.entangle && !p.status.stuck && R()() < D.CH3_TRAITS.entangle) { p.status.stuck = 'vine'; log(`${m.name} 的根纏住了你的腳，下一步得先掙脫。`, 'hurt'); }
    if (m.knock && !ranged && R()() < 0.35) {   // 墮落駝獸：把你撞退一格
      const kx = p.x + sgn(p.x - m.x), ky = p.y + sgn(p.y - m.y);
      if (passable(S.lv, kx, ky) && !unitAt(kx, ky)) { p.x = kx; p.y = ky; p.status.stuck = 1; log(`${m.name} 一頭把你撞飛出去，你一時站不穩。`, 'hurt'); fx({ k: 'float', x: p.x, y: p.y, t: '擊退', c: 'in', delay: dl + 60 }); }
    }
    if (hasAff(m, 'vampiric')) m.hp = Math.min(m.maxhp, m.hp + Math.round(dmg * 0.5));
    if (!ranged && p.buffs.frost) m.status.slow = Math.max(m.status.slow || 0, 2);
    if (refl) { if (damageMon(m, refl, { c: 'holy', verb: '誓約之盾反彈給', delay: 120, noProc: true })) return; }
    if (!ranged && S.st.thorns) damageMon(m, S.st.thorns, { c: 'out', quiet: true, delay: 140, raw: true, noProc: true });
  }

  // ---------- 隊友行動（傭兵 AI） ----------
  const mercHas = (a, k) => (D.MERCS[a.mid] ? D.MERCS[a.mid].skills : []).some(([lv, id]) => id === k && a.lvl >= lv);
  function stepToward(u, tx, ty, away) {
    const lv = S.lv;
    let best = null, bv = away ? cheb(u.x, u.y, tx, ty) : 1e9;
    const dist = away ? null : FP.bfs(lv.map, lv.w, lv.h, tx, ty);
    if (!away) { bv = dist[u.x + u.y * lv.w]; if (bv < 0) bv = 9999; }
    for (const [dx, dy] of DIR8) {
      const nx = u.x + dx, ny = u.y + dy;
      if (!passable(lv, nx, ny) || unitAt(nx, ny)) continue;
      const v = away ? cheb(nx, ny, tx, ty) : dist[nx + ny * lv.w];
      if (away ? v > bv : (v >= 0 && v < bv)) { bv = v; best = [nx, ny]; }
    }
    if (best) { u.x = best[0]; u.y = best[1]; u.movedTurn = S.turn; return true; }
    return false;
  }
  function alliesAct() {
    const lv = S.lv, p = S.p;
    for (const a of S.allies.slice()) {
      if (!alive(a)) continue;
      for (const k in a.cd) { if (--a.cd[k] <= 0) delete a.cd[k]; }
      if (a.status.freeze > 0) { a.status.freeze--; continue; }
      if (a.status.stun > 0) { a.status.stun--; continue; }
      if (a.status.slow > 0) { a.status.slow--; if (S.turn % 2 === 1) continue; }
      // 治療禱言：優先救你
      if (mercHas(a, 'darkHeal') && !a.cd.darkHeal && p.hp < S.st.maxhp * 0.6 && cheb(a.x, a.y, p.x, p.y) <= 5) {
        const h = 15 + a.lvl * 3, b0 = p.hp; p.hp = Math.min(S.st.maxhp, p.hp + h);
        a.cd.darkHeal = D.MERC_SKILL.darkHeal.cd;
        fx({ k: 'area', cells: [[p.x, p.y]], c: 'heal' }); fx({ k: 'float', x: p.x, y: p.y, t: '+' + (p.hp - b0), c: 'heal' });
        log(`${a.name}低聲禱告，你恢復了 ${p.hp - b0} 點生命。`, 'heal');
        continue;
      }
      // 梅：草藥，治你 1 層疫病、回一點血
      if (mercHas(a, 'herbal') && !a.cd.herbal && (p.plague || p.hp < S.st.maxhp * 0.7) && cheb(a.x, a.y, p.x, p.y) <= 5) {
        a.cd.herbal = D.MERC_SKILL.herbal.cd;
        const had = p.plague || 0; if (had) E.addPlague(-1);
        const h = 10 + a.lvl * 2, b0 = p.hp; p.hp = Math.min(S.st.maxhp, p.hp + h);
        fx({ k: 'area', cells: [[p.x, p.y]], c: 'heal' }); fx({ k: 'float', x: p.x, y: p.y, t: '+' + (p.hp - b0), c: 'heal' });
        log(`${a.name}把一把搗爛的草藥按在你的傷口上${had ? '，疫病退了一層' : ''}，你恢復了 ${p.hp - b0} 點生命。`, 'heal');
        continue;
      }
      const far = cheb(a.x, a.y, p.x, p.y);
      // 葛雷：魚叉拉，把 4 格內的遠程敵人拉到身邊
      if (mercHas(a, 'harpoon') && !a.cd.harpoon && a.mode !== 'passive') {
        const t = lv.mons.find(m => m.hp > 0 && m.faction === 'enemy' && m.ranged && !m.boss && !m.still && !m.under && !m.hidden && lv.vis[m.x + m.y * lv.w] && cheb(a.x, a.y, m.x, m.y) > 1 && cheb(a.x, a.y, m.x, m.y) <= 4 && los(lv, a.x, a.y, m.x, m.y));
        const spot = t && DIR8.map(([dx, dy]) => [a.x + dx, a.y + dy]).filter(([x, y]) => passable(lv, x, y) && !unitAt(x, y)).sort((u, v) => cheb(u[0], u[1], t.x, t.y) - cheb(v[0], v[1], t.x, t.y))[0];
        if (t && spot) {
          a.cd.harpoon = D.MERC_SKILL.harpoon.cd;
          fx({ k: 'proj', x0: a.x, y0: a.y, x1: t.x, y1: t.y, ch: '🔱' });
          t.x = spot[0]; t.y = spot[1]; t.awake = true;
          log(`${a.name}甩出魚叉，把${t.name}拖到了身邊。`, 'skill');
          allyMelee(a, t); continue;
        }
      }
      if (a.mode === 'passive' || (a.mode === 'stay' && false)) { if (far > 2) stepToward(a, p.x, p.y); continue; }
      // 找目標：看得見、離你不遠的敵人
      const range = a.range || 1;
      const foes = lv.mons.filter(m => m.hp > 0 && m.faction === 'enemy' && !m.hidden && !m.under && lv.vis[m.x + m.y * lv.w] && cheb(m.x, m.y, p.x, p.y) <= 7);
      let tgt = null, td = 1e9;
      for (const m of foes) { const d = cheb(a.x, a.y, m.x, m.y); if (d < td) { td = d; tgt = m; } }
      // 老鎖：看守，你身邊 1 格內的敵人改打他
      if (mercHas(a, 'warden') && !a.cd.warden && foes.some(m => cheb(p.x, p.y, m.x, m.y) <= 1 && !m.boss)) {
        let n = 0;
        for (const m of foes) if (cheb(p.x, p.y, m.x, m.y) <= 1 && !m.boss) { m.status.taunt = { by: a.uid, t: 3 }; n++; }
        a.cd.warden = D.MERC_SKILL.warden.cd;
        fx({ k: 'area', cells: [[p.x, p.y]], c: 'phys' });
        log(`${a.name}擋到你前面：「要找人麻煩，先過我這關。」${n} 個敵人轉向他。`, 'skill');
        continue;
      }
      // 霓裳：安撫，每 10 回合回 10 理智
      if (mercHas(a, 'soothe') && !a.cd.soothe && E.sanity() != null && S.p.san < E.sanMax()) {
        a.cd.soothe = D.MERC_SKILL.soothe.cd; const d = addSanity(10);
        if (d > 0) { fx({ k: 'float', x: p.x, y: p.y, t: '理智+' + Math.round(d), c: 'heal' }); log(`${a.name}在你耳邊哼了一段很輕的歌，你腦子裡的雜音退了下去。`, 'skill'); continue; }
      }
      // 霓裳：魅惑，讓一隻非首領敵人 3 回合內攻擊牠的同伴
      if (mercHas(a, 'charm') && !a.cd.charm && tgt && !tgt.boss && foes.length >= 2 && cheb(a.x, a.y, tgt.x, tgt.y) <= (a.range || 1) && los(lv, a.x, a.y, tgt.x, tgt.y)) {
        a.cd.charm = D.MERC_SKILL.charm.cd;
        tgt.faction = 'player'; tgt.status.charm = 3; delete tgt.status.taunt; tgt.awake = true;
        fx({ k: 'proj', x0: a.x, y0: a.y, x1: tgt.x, y1: tgt.y, ch: '💗' }); fx({ k: 'float', x: tgt.x, y: tgt.y, t: '魅惑', c: 'corrupt', delay: 150 });
        log(`${a.name}朝${tgt.name}眨了眨眼。牠轉過身，撲向自己的同伴。`, 'skill');
        continue;
      }
      // 挑釁
      if (mercHas(a, 'taunt') && !a.cd.taunt && foes.some(m => cheb(a.x, a.y, m.x, m.y) <= 3)) {
        let n = 0;
        for (const m of foes) if (cheb(a.x, a.y, m.x, m.y) <= 3) { m.status.taunt = { by: a.uid, t: 3 }; n++; }
        a.cd.taunt = D.MERC_SKILL.taunt.cd;
        fx({ k: 'area', cells: [[a.x, a.y]], c: 'phys' });
        log(`${a.name}大吼一聲，${n} 個敵人轉向他。`, 'skill');
        continue;
      }
      if (tgt) {
        if (range > 1) {
          // 遠程：被貼身就退一步，否則有視線就攻擊
          if (td === 1 && a.mode !== 'stay' && stepToward(a, tgt.x, tgt.y, true)) continue;
          if (td <= range && los(lv, a.x, a.y, tgt.x, tgt.y)) { allyShoot(a, tgt); continue; }
        } else if (td === 1) { allyMelee(a, tgt); continue; }
        if (a.mode !== 'stay' && far <= 4) { stepToward(a, tgt.x, tgt.y); continue; }
      }
      if (a.mode !== 'stay' && far > 2) stepToward(a, p.x, p.y);
    }
  }
  function mercDmg(a) {
    let n = R().int(a.dmin, a.dmax);
    return n;
  }
  function allyHit(a, m, n, o) {
    if (m.status.cursed) n *= 1.25;
    const killed = damageMon(m, n, Object.assign({ verb: `${a.name}擊中`, quiet: true, ally: true }, o));
    if (!killed && a.ls) a.hp = Math.min(a.maxhp, a.hp + Math.round(n * a.ls / 100));
    return killed;
  }
  function allyShoot(a, m) {
    if (mercHas(a, 'poisonCloud') && !a.cd.poisonCloud) {   // 梅：毒霧，3×3、3 回合
      a.cd.poisonCloud = D.MERC_SKILL.poisonCloud.cd;
      const cells = DIR8.map(([dx, dy]) => [m.x + dx, m.y + dy]).concat([[m.x, m.y]]).filter(([x, y]) => inside(S.lv, x, y) && !FP.solid(S.lv.map[x + y * S.lv.w]));
      (S.lv.allyHaz = S.lv.allyHaz || []).push({ cells, until: S.turn + 3, d: Math.round(mercDmg(a) * 0.8), by: a.name });
      fx({ k: 'proj', x0: a.x, y0: a.y, x1: m.x, y1: m.y, ch: '🫙' }); fx({ k: 'area', cells, c: 'poison', delay: 150 });
      log(`${a.name}丟出一罐草藥，綠色的毒霧在敵人腳下散開。`, 'skill');
      return;
    }
    if (mercHas(a, 'starfall') && !a.cd.starfall) {   // 菈菈：星落，3×3
      a.cd.starfall = D.MERC_SKILL.starfall.cd;
      const cells = DIR8.map(([dx, dy]) => [m.x + dx, m.y + dy]).concat([[m.x, m.y]]);
      fx({ k: 'area', cells, c: 'light' });
      let n = 0;
      for (const o of S.lv.mons.slice()) if (o.hp > 0 && o.faction === 'enemy' && cells.some(([x, y]) => x === o.x && y === o.y)) { allyHit(a, o, Math.round(mercDmg(a) * 1.3), { c: 'light', delay: 120 }); n++; }
      log(`${a.name}抬手指向天空，星光落在 ${n} 個敵人身上。`, 'skill');
      return;
    }
    const shots = mercHas(a, 'volley') && !a.cd.volley ? 2 : 1;
    if (shots === 2) a.cd.volley = D.MERC_SKILL.volley.cd;
    const proj = a.mid === 'mola' ? '🌑' : a.mid === 'lala' ? '✦' : '➶';
    for (let i = 0; i < shots && m.hp > 0; i++) {
      fx({ k: 'proj', x0: a.x, y0: a.y, x1: m.x, y1: m.y, ch: proj, delay: i * 120 });
      const killed = allyHit(a, m, mercDmg(a), { delay: i * 120 + 120, c: a.mid === 'mola' ? 'holy' : 'out' });
      if (!killed && mercHas(a, 'frostArrow') && R()() < 0.25) m.status.slow = Math.max(m.status.slow || 0, 2);
    }
    if (m.hp > 0 && mercHas(a, 'curse') && !a.cd.curse) {
      m.status.cursed = 3; a.cd.curse = D.MERC_SKILL.curse.cd;
      log(`${a.name}對${m.name}下了衰弱詛咒。`, 'skill');
    }
  }
  function allyMelee(a, m) {
    fx({ k: 'lunge', who: a.uid, dx: sgn(m.x - a.x), dy: sgn(m.y - a.y) });
    let first = mercDmg(a);
    if (mercHas(a, 'drawCut') && !a.cd.drawCut) {   // 無鋒：拔劍，這一擊必定暴擊
      a.cd.drawCut = D.MERC_SKILL.drawCut.cd; first *= 2;
      fx({ k: 'float', x: m.x, y: m.y, t: '拔劍！', c: 'crit' }); log(`${a.name}收劍入鞘，再拔出來的時候，${m.name}身上已經多了一道傷。`, 'skill');
    }
    let killed = allyHit(a, m, first);
    if (!killed && mercHas(a, 'quickSlash') && !a.cd.quickSlash) {   // 無鋒：連斬，冷卻 4
      a.cd.quickSlash = D.MERC_SKILL.quickSlash.cd;
      fx({ k: 'lunge', who: a.uid, dx: sgn(m.x - a.x), dy: sgn(m.y - a.y), delay: 140 }); killed = allyHit(a, m, mercDmg(a), { delay: 160 });
    }
    if (!killed && mercHas(a, 'twinSlash')) { fx({ k: 'lunge', who: a.uid, dx: sgn(m.x - a.x), dy: sgn(m.y - a.y), delay: 140 }); killed = allyHit(a, m, mercDmg(a), { delay: 160 }); }
    if (!killed && a.slowHit) m.status.slow = Math.max(m.status.slow || 0, 2);
    if (!killed && mercHas(a, 'shieldBash') && R()() < 0.25) m.status.stun = Math.max(m.status.stun || 0, 1);
    if (!killed && mercHas(a, 'shackle') && !a.cd.shackle && !m.boss) {   // 老鎖：鎖住，2 回合不能移動
      a.cd.shackle = D.MERC_SKILL.shackle.cd; m.status.root = Math.max(m.status.root || 0, 2);
      fx({ k: 'float', x: m.x, y: m.y, t: '鎖住', c: 'phys', delay: 160 }); log(`${a.name}甩出鑰匙串纏住${m.name}的腳，牠動不了了。`, 'skill');
    }
  }
  // 舊介面：相鄰攻擊（保留給其他隊友類型）
  function allyAttackAdjacent(a) {
    const m = DIR8.map(([dx, dy]) => monAt(S.lv, a.x + dx, a.y + dy)).find(Boolean);
    if (!m) return false;
    allyMelee(a, m); return true;
  }
  // 讓隊友在玩家身旁出現
  function placeAlly(a) {
    const p = S.p;
    for (const [dx, dy] of DIR8) {
      const x = p.x + dx, y = p.y + dy;
      if (passable(S.lv, x, y) && !unitAt(x, y)) { a.x = x; a.y = y; return true; }
    }
    a.x = p.x; a.y = p.y; return false;
  }

  // ---------- 名冊（擁有 N 個、同時派出 K 個；數量在 config.party） ----------
  E.roster = () => S.roster;
  E.addToRoster = function (u) {
    if (S.roster.length >= FP.CONFIG.party.rosterMax) return false;
    u.uid = u.uid || uid++; u.kind = u.kind || 'merc'; u.faction = 'player'; u.ctrl = 'ai';
    u.status = u.status || {}; u.buffs = u.buffs || {}; u.cd = u.cd || {}; u.skills = u.skills || {};
    u.mode = u.mode || 'follow'; u.down = false;
    S.roster.push(u); save(); return true;
  };
  E.deploy = function (uidv) {
    const u = S.roster.find(r => r.uid === uidv);
    if (!u || u.down || S.allies.includes(u)) return false;
    if (S.allies.length >= FP.CONFIG.party.deployMax) return false;
    placeAlly(u); S.allies.push(u); save(); return true;
  };
  E.recall = function (uidv) { S.allies = S.allies.filter(a => a.uid !== uidv); save(); return true; };
  E.reviveUnit = function (uidv) {
    const u = S.roster.find(r => r.uid === uidv);
    if (!u || !u.down) return false;
    u.down = false; u.hp = u.maxhp; u.status = {}; save(); return true;
  };
  // 受控單位替換：把玩家操控的對象換成另一個隊友（必須是可操控的單位）
  E.setControlled = function (uidv) {
    const u = S.allies.find(a => a.uid === uidv);
    if (!u || !u.playable) return false;
    const old = S.p;
    S.allies = S.allies.filter(a => a !== u);
    old.ctrl = 'ai'; u.ctrl = 'player';
    if (!S.roster.includes(old)) S.roster.push(old);
    S.roster = S.roster.filter(r => r !== u);
    S.allies.push(old);
    S.p = u;
    recalc(); updateFov(); save();
    return true;
  };

  // ---------- 傭兵 ----------
  function mercRecalc(a) {
    const md = D.MERCS[a.mid], g = md.grow, L = a.lvl - 1;
    let hp = md.hp + g.hp * L, def = md.def + g.def * L, dmin = md.dmg[0] + Math.floor(g.dmg * L), dmax = md.dmg[1] + Math.floor(g.dmg * L * 1.3);
    let ed = 0, res = 0, ls = 0;
    for (const k of D.MERC_SLOTS) {
      const it = a.equip && a.equip[k]; if (!it) continue;
      if (it.dmg) { dmin += Math.round(it.dmg[0] * 0.7); dmax += Math.round(it.dmg[1] * 0.7); }
      if (it.def) def += it.def;
      const mo = it.mods || {};
      hp += (mo.hp || 0) + (mo.vit || 0) * 2; ed += mo.edPct || 0; res += mo.resAll || 0; ls += mo.ls || 0;
      dmin += mo.fire || 0; dmax += (mo.fire || 0) + (mo.cold || 0) + (mo.light || 0);
    }
    a.maxhp = hp; a.def = def; a.res = res; a.ls = ls;
    a.dmin = Math.round(dmin * (1 + ed / 100)); a.dmax = Math.round(dmax * (1 + ed / 100));
    a.hp = Math.min(a.hp, a.maxhp);
  }
  E.mercRecalc = mercRecalc;
  function mercGainXp(a, n) {
    if (!alive(a) || !a.mid) return;
    a.xp = (a.xp || 0) + n;
    while (a.lvl < S.p.lvl && a.xp >= D.xpNeed(a.lvl)) {
      a.xp -= D.xpNeed(a.lvl); a.lvl++;
      const oh = a.maxhp; mercRecalc(a); a.hp += a.maxhp - oh;
      log(`${a.name} 升到了 ${a.lvl} 級。`, 'lvl');
    }
    if (a.lvl >= S.p.lvl) a.xp = Math.min(a.xp, D.xpNeed(a.lvl) - 1);
  }
  E.mercHireLevel = () => Math.max(1, S.p.lvl);
  E.mercHirePrice = id => Math.round(E.mercHireLevel() * D.MERC_PRICE.hire * ((id && D.MERCS[id].priceMul) || 1));
  E.mercRevivePrice = a => a.lvl * D.MERC_PRICE.revive;
  E.canHire = function (id) {
    const md = D.MERCS[id];
    if (S.roster.some(r => r.mid === id)) return '已經在名冊裡';
    if (md.needCorr && CG.stage(S.p.corr) < md.needCorr) return `她只跟隨腐化「${D.CORRUPTION.stages[md.needCorr]}」以上的人`;
    if (md.ch2 && !(S.lv && (S.lv.campId === 'oasis' || S.lv.campId === 'ship'))) return '只在七泉驛、灰鷗號雇得到';
    if (md.ch3 && !(S.lv && S.lv.campId === 'ship')) return '只在灰鷗號雇得到';
    if (md.ch4 && !(S.lv && (S.lv.campId === 'lake' || S.lv.campId === 'gate'))) return '只在湖岸營地、城門雇得到';
    if (md.ch5 && !(S.lv && md.ch5Camp.includes(S.lv.campId))) return md.ch5Camp.length > 1 ? '只在山門營地、黑帳營地雇得到' : '只在山門營地雇得到';
    if (md.maxCorr != null && CG.stage(S.p.corr) > md.maxCorr) return `她只跟隨腐化「${D.CORRUPTION.stages[md.maxCorr]}」以下的人`;
    if (md.needFlag && !S.flags[md.needFlag]) return md.needWhy || '還不能雇';
    if (md.needCity && E.cityTier() < md.needCity) return '倒懸之城的墮落者還把你當敵人，她不會跟你走';
    if (S.gold < E.mercHirePrice(id)) return '金幣不夠';
    if (S.roster.length >= FP.CONFIG.party.rosterMax) return '名冊滿了';
    return '';
  };
  E.hire = function (id) {
    if (E.canHire(id)) return false;
    const md = D.MERCS[id], lvl = E.mercHireLevel();
    S.gold -= E.mercHirePrice(id);
    const a = { mid: id, name: md.name, ch: md.ch, lvl, xp: 0, hp: 1, mp: 0, maxmp: 0, range: md.range, equip: {}, mode: 'follow' };
    mercRecalc(a); a.hp = a.maxhp;
    E.addToRoster(a);
    // 沒有人出戰就直接帶上
    if (!S.allies.length) E.deploy(a.uid);
    log(`${md.name}（${md.role}）加入了你的隊伍。`, 'lvl');
    save(); return true;
  };
  E.reviveMerc = function (uidv) {
    const a = S.roster.find(r => r.uid === uidv);
    if (!a || !a.down) return false;
    const cost = E.mercRevivePrice(a);
    if (S.gold < cost) { log(`金幣不夠，復活需要 ${cost}。`, 'warn'); return false; }
    S.gold -= cost; E.reviveUnit(uidv);
    log(`${a.name}重新站了起來。`, 'heal');
    if (!S.allies.length) E.deploy(uidv);
    return true;
  };
  E.switchMerc = function (uidv) {
    for (const a of S.allies.slice()) E.recall(a.uid);
    return E.deploy(uidv);
  };
  E.setMode = function (uidv, mode) {
    const a = S.roster.find(r => r.uid === uidv); if (!a) return false;
    a.mode = mode; log(`${a.name}：${D.MERC_MODE[mode]}。`, 'sys'); save(); return true;
  };
  E.cycleMode = function () {
    const a = S.allies[0]; if (!a) return false;
    const ks = Object.keys(D.MERC_MODE); return E.setMode(a.uid, ks[(ks.indexOf(a.mode) + 1) % ks.length]);
  };
  E.mercEquip = function (uidv, bagIdx) {
    const a = S.roster.find(r => r.uid === uidv), it = S.p.bag[bagIdx];
    if (!a || !it || it.kind !== 'gear') return false;
    if (it.unid) { log('未鑑定的物品不能給傭兵。', 'warn'); return false; }
    const slot = it.slot === 'weapon' ? 'weapon' : it.slot === 'armor' ? 'armor' : it.slot === 'helm' ? 'helm' : null;
    if (!slot) { log('傭兵只能裝備武器、身體、頭部。', 'warn'); return false; }
    S.p.bag.splice(bagIdx, 1);
    if (a.equip[slot]) addBag(a.equip[slot]);
    a.equip[slot] = it; mercRecalc(a);
    log(`${a.name}裝備了${it.name}。`, 'loot'); save(); return true;
  };
  E.mercUnequip = function (uidv, slot) {
    const a = S.roster.find(r => r.uid === uidv); if (!a || !a.equip[slot]) return false;
    if (!addBag(a.equip[slot])) { log('背包滿了。', 'warn'); return false; }
    delete a.equip[slot]; mercRecalc(a); save(); return true;
  };

  // ---------- 誓言（M12-5）----------
  const vowName = id => (D.VOW.list.find(v => v.id === id) || {}).name || '';
  const vowField = lv => lv && chOf(lv) === 5 && lv.area.type !== 'camp';
  const vowOn = id => S.vow && S.vow.id === id && vowField(S.lv);
  function vowCount(lv) { return lv.mons.filter(m => m.hp > 0 && !m.summoned && !m.phantom && m.faction === 'enemy').length; }
  function vowStart(lv) {
    const V = D.VOW, n = vowCount(lv);
    if (n < V.minTotal) { S.vow.area = null; log(V.log.few, 'sys'); return; }
    Object.assign(S.vow, { area: lv.id, total: n, kills: 0, need: Math.ceil(n * V.clearPct) });
    log(V.log.count.replace('{v}', vowName(S.vow.id)).replace('{n}', S.vow.need), 'sys');
  }
  E.vowAltarHere = () => { const sh = E.shrineHere(); return sh && sh.type === 'oath' ? sh : null; };
  E.canSwear = () => !S.vow && chOf(S.lv) === 5 && (S.lv.area.type === 'camp' || !!E.vowAltarHere());
  E.swear = function (id) {
    const V = D.VOW;
    if (S.vow) { log(V.log.busy.replace('{v}', vowName(S.vow.id)), 'warn'); return false; }
    if (!E.canSwear() || !V.list.some(v => v.id === id)) return false;
    const sh = E.vowAltarHere(); if (sh) sh.used = true;
    S.vow = { id, area: null, total: 0, kills: 0, need: 0, t: S.turn };
    let w = vowField(S.lv) ? V.log.where : V.log.next;
    if (id === 'solo' && S.allies.some(a => a.mid)) { S.allies = S.allies.filter(a => !a.mid); w += V.log.solo; }
    log(V.log.swear.replace('{v}', vowName(id)).replace('{w}', w), 'sys');
    fx({ k: 'area', cells: [[S.p.x, S.p.y]], c: 'holy' });
    if (vowField(S.lv)) vowStart(S.lv);
    save(); return true;
  };
  function vowBroke() {
    const V = D.VOW, n = vowName(S.vow.id);
    log(V.log.broke.replace('{v}', n), 'corrupt'); fx({ k: 'float', x: S.p.x, y: S.p.y, t: '背棄', c: 'corrupt' });
    beat({ k: 'vow', out: 'broke', name: n });
    S.vow = null;
    E.addCorruption(V.breakCorr);
  }
  function vowKill(lv, m) {
    if (!S.vow || S.vow.area !== lv.id || m.summoned || m.phantom) return;
    if (++S.vow.kills < S.vow.need) return;
    const n = vowName(S.vow.id);
    log(D.VOW.log.kept.replace('{v}', n), 'sys'); fx({ k: 'float', x: S.p.x, y: S.p.y, t: '守住誓言', c: 'holy' });
    beat({ k: 'vow', out: 'kept', name: n });
    S.vow = null; S.vowPick = true;
  }
  // 換區域時：不歸（從山上回營地）、獨行（帶傭兵進山）、計數換到新的一區
  function vowEnter(prev, lv) {
    if (S.vowLoot && S.vowLoot !== lv.id) S.vowLoot = null;
    if (!S.vow) return;
    if (lv.area.type === 'camp') { if (S.vow.id === 'home' && vowField(prev)) vowBroke(); return; }
    if (chOf(lv) !== 5) return;
    if (S.vow.id === 'solo' && S.allies.some(a => a.mid)) { vowBroke(); return; }
    if (S.vow.area === lv.id) return;
    if (S.vow.area) log(D.VOW.log.restart.replace('{v}', vowName(S.vow.id)), 'sys');
    vowStart(lv);
  }
  E.vowReward = function (k) {
    const V = D.VOW;
    if (!S.vowPick || !V.rewards.some(r => r.id === k)) return false;
    S.vowPick = false;
    if (k === 'xp') { const n = Math.round(D.xpNeed(S.p.lvl) * V.xpPct / 100); gainXp(n); log(V.log.xp.replace('{n}', n), 'loot'); }
    if (k === 'loot') { S.vowLoot = S.lv.id; log(V.log.loot, 'loot'); }
    if (k === 'purify') { E.addCorruption(-V.purify); log(V.log.purify, 'heal'); }
    save(); return true;
  };
  E.vowInfo = () => !S.vow ? null : Object.assign({ name: vowName(S.vow.id), pct: S.vow.need ? Math.min(100, Math.round(100 * S.vow.kills / S.vow.total)) : null }, S.vow);
  E.vowPick = () => !!S.vowPick;
  E.vowLoot = () => !!(S.vowLoot && S.lv && S.vowLoot === S.lv.id);

  // 黑暗祭壇
  E.shrineHere = function () {
    const sh = S.lv.shrine;
    return sh && !sh.used && sh.x === S.p.x && sh.y === S.p.y ? sh : null;
  };
  E.acceptShrine = function () {
    const sh = E.shrineHere(); if (!sh) return false;
    if (sh.type === 'candle') {   // 第 4 章：燭台祭壇（回理智、不加腐化）
      sh.used = true; const d = addSanity(D.SANITY.candle);
      log(D.SANITY.log.candle.replace('{n}', Math.round(d)), 'heal'); fx({ k: 'area', cells: [[S.p.x, S.p.y]], c: 'heal' });
      save(); return true;
    }
    const t = D.SHRINE.types.find(x => x.id === sh.type);
    sh.used = true;
    S.p.buffs.shrine = { t: D.SHRINE.turns + 1, type: sh.type };
    log(`⛧ 你把手按上祭壇。「${t.name}」流入體內——${t.desc}。`, 'corrupt');
    E.addCorruption(D.SHRINE.corruption);
    fx({ k: 'area', cells: [[S.p.x, S.p.y]], c: 'corrupt' });
    recalc(); save(); return true;
  };

  // ---------- 回合 ----------
  // 玩家行動結束：先更新視野，怪物的回合由 E.finishTurn() 執行（讓畫面能分兩段播放）
  function endTurn() { updateFov(); S.turnPending = true; save(); }

  E.finishTurn = function () {
    if (!S.turnPending) return false;
    S.turnPending = false;
    S.turn++;
    const lv = S.lv, p = S.p;
    // 隕火落下
    for (const pd of lv.pend.slice()) if (pd.land <= S.turn) { lv.pend.splice(lv.pend.indexOf(pd), 1); landMeteor(pd); }
    if (lv.corpses && lv.corpses.length) lv.corpses = lv.corpses.filter(c => c.until > S.turn);
    // 召喚物到期
    for (const a of S.allies.slice()) if (a.temp && --a.temp <= 0) {
      S.allies = S.allies.filter(x => x !== a); fx({ k: 'die', uid: a.uid });
      if (a.crow) log('灰鴉叫了一聲，飛回了灰燼裡。', 'sys');
      else log(`${a.name}化成一灘黑水，滲回了地底。`, 'corrupt');
    }
    // 怪物的預告攻擊落下（院長的冰冷彈幕）
    for (const mp of (lv.mpend || []).slice()) if (mp.land <= S.turn) {
      lv.mpend.splice(lv.mpend.indexOf(mp), 1);
      fx({ k: 'area', cells: mp.cells, c: mp.c });
      if (mp.toHoly) {   // 大誓約的審判：地板變成聖光格（記在 lv.dh，存檔時一起存）
        for (const [x, y] of mp.cells) { const i = x + y * lv.w; if (lv.map[i] === T.FLOOR) { lv.map[i] = T.HOLY; (lv.dh = lv.dh || []).push(i); } }
        log(D.OATH.waved, 'warn'); continue;
      }
      for (const u of [p].concat(S.allies)) {
        if (!alive(u) || !mp.cells.some(([x, y]) => x === u.x && y === u.y)) continue;
        const n = R().int(mp.lo, mp.hi);
        if (isPlayer(u)) { const d = hurtPlayer(n, mp.c === 'out' ? null : mp.c); if (d) log(mp.msg ? mp.msg.replace('{d}', d) : `冰冷的禱詞落在你身上，造成 ${d} 點冰冷傷害。`, 'hurt'); if (!mp.noSlow) p.status.slow = Math.max(p.status.slow || 0, 2); if (mp.stuck) p.status.stuck = 'vine'; }
        else { hurtUnit(u, n, mp.c === 'out' ? null : mp.c); if (!mp.noSlow) u.status.slow = Math.max(u.status.slow || 0, 2); }
      }
    }
    // 封印裂縫：站在上面就受傷
    if (lv.hazard && lv.hazard.length) {
      lv.hazard = lv.hazard.filter(h => h.until > S.turn);
      for (const u of [p].concat(S.allies)) {
        const h = alive(u) && lv.hazard.find(h => h.x === u.x && h.y === u.y);
        if (!h) continue;
        if (isPlayer(u)) { const d = hurtPlayer(h.d, h.c || null); if (d) log(h.msg ? h.msg.replace('{d}', d) : `封印的裂縫灼燒你的腳，造成 ${d} 點傷害。`, 'hurt'); }
        else hurtUnit(u, h.d, h.c || null);
      }
    }
    // 隊友丟的毒霧：每回合傷害裡面的敵人
    if (lv.allyHaz && lv.allyHaz.length) {
      lv.allyHaz = lv.allyHaz.filter(h => h.until >= S.turn);
      for (const h of lv.allyHaz) for (const m of lv.mons.slice()) if (m.hp > 0 && m.faction === 'enemy' && h.cells.some(([x, y]) => x === m.x && y === m.y)) damageMon(m, h.d, { c: 'poison', quiet: true, ally: true });
    }
    // 中毒
    for (const u of [p].concat(S.allies)) {
      const po = alive(u) && u.status && u.status.poison;
      if (!po) continue;
      po.t--; if (po.t <= 0) delete u.status.poison;
      if (isPlayer(u)) { p.hp -= po.d; fx({ k: 'float', x: p.x, y: p.y, t: '-' + po.d, c: 'poison' }); if (p.hp <= 0) { p.hp = 0; S.dead = true; log('毒素奪走了你的性命……', 'death'); } }
      else hurtUnit(u, po.d, null);
    }
    // 審判光環
    if (p.aura === 'judgement') {
      const v = D.SKILLS.judgement.v(slx('judgement'));
      for (const [dx, dy] of DIR8) {
        const m = monAt(lv, p.x + dx, p.y + dy); if (!m) continue;
        let n = (R().int(v.lo, v.hi) + Math.floor(p.lvl / 2)) * oathMult();
        if (m.fallen) n *= 1.5;
        damageMon(m, n, { c: 'holy', quiet: true });
      }
    }
    // 地面火焰
    for (const g of lv.ground) {
      const m = monAt(lv, g.x, g.y);
      if (m) damageMon(m, R().int(g.lo, g.hi), { c: 'fire', quiet: true });
      g.t--;
    }
    lv.ground = lv.ground.filter(g => g.t > 0);
    // 燃燒
    for (const m of lv.mons.slice()) {
      if (!m.status.burn) continue;
      m.status.burn.t--;
      const d = m.status.burn.d;
      if (m.status.burn.t <= 0) m.status.burn = null;
      damageMon(m, d, { c: 'fire', quiet: true });
    }
    // 玩家狀態：燃燒
    if (p.status.burn) {
      const b0 = p.status.burn; b0.t--;
      if (b0.t <= 0) delete p.status.burn;
      p.hp -= b0.d; fx({ k: 'float', x: p.x, y: p.y, t: '-' + b0.d, c: 'fire' });
      if (p.hp <= 0) { p.hp = 0; S.dead = true; log('你被燒死了……', 'death'); }
    }
    if (!S.dead) alliesAct();
    if (!S.dead) monstersAct();
    if (!S.dead) hunterGround();
    if (p.status.slow) { p.status.slow--; if (p.status.slow <= 0) delete p.status.slow; }
    if (p.status.hexed && --p.status.hexed <= 0) delete p.status.hexed;
    if (lv.risers && lv.risers.length) {   // 乾屍：倒下三回合後可能又爬起來
      for (const r of lv.risers.slice()) {
        if (S.turn < r.at) continue;
        lv.risers = lv.risers.filter(o => o !== r);
        const m = r.m; if (R()() >= 0.5 || unitAt(m.x, m.y) || !passable(lv, m.x, m.y)) continue;
        m.hp = Math.round(m.maxhp * 0.5); m.revived = true; m.status = {}; m.awake = true;
        lv.mons.push(m); lv.corpses = (lv.corpses || []).filter(c => !(c.x === m.x && c.y === m.y));
        fx({ k: 'float', x: m.x, y: m.y, t: '復起', c: 'poison' });
        log(`${m.name} 又從地上爬了起來。`, 'warn');
      }
    }
    stormTick();
    tideTick();
    sanityTick();
    holyTick();
    // 冷卻與增益
    for (const k in p.cd) { p.cd[k]--; if (p.cd[k] <= 0) delete p.cd[k]; }
    if (p.buffs.thirst && CG.stage(p.corr) >= D.AMBER.deepStage && p.hp > 1) { p.hp -= D.AMBER.deepDrain; fx({ k: 'float', x: p.x, y: p.y, t: '-' + D.AMBER.deepDrain, c: 'corrupt' }); }
    for (const k of ['amber', 'thirst']) {
      const b = p.buffs[k]; if (!b) continue;
      if (--b.t > 0) continue;
      delete p.buffs[k];
      if (k === 'amber') { p.buffs.thirst = { t: D.AMBER.thirst }; log('黑琥珀的效果退了。喉嚨乾得像吞了沙——你想再喝一瓶。', 'corrupt'); }
      else log('乾渴過去了。', 'sys');
      recalc();
    }
    for (const k of ['holy', 'trim']) {
      const b = p.buffs[k]; if (!b) continue;
      if (--b.t > 0) continue;
      delete p.buffs[k]; recalc();
      log(k === 'holy' ? '聖水帶來的那種平靜退去了。手背上的根還在。' : '賽斯剪過根的地方長好了，身體不再發虛。', 'sys');
    }
    for (const k of ['frost', 'aegis', 'shrine', 'avatar']) {
      const b = p.buffs[k]; if (!b) continue;
      b.t--;
      if (b.t <= 0) {
        delete p.buffs[k];
        if (k === 'avatar') { log('墮落化身褪去了。黑色沒有完全退乾淨。', 'corrupt'); recalc(); E.addCorruption(2); continue; }
        log(k === 'frost' ? '霜甲消散了。' : k === 'aegis' ? '誓約之盾消失了。' : '祭壇的力量退去了。', 'sys'); recalc();
      }
    }
    if (!S.dead) {
      if (S.turn % 4 === 0) {   // 疫病讓回血變慢；聖水讓回血變快
        p.regAcc = (p.regAcc || 0) + (1 + S.st.hpRegen) * Math.max(0, 1 - (p.plague || 0) * D.PLAGUE.regenPct / 100) * (p.buffs.holy ? 1 + D.PLAGUE.holyRegen / 100 : 1);
        const g = Math.floor(p.regAcc); p.regAcc -= g; p.hp = Math.min(S.st.maxhp, p.hp + g);
      }
      if (S.turn % 2 === 0) p.mp = Math.min(S.st.maxmp, p.mp + 1 + S.st.mpRegen);
      // 暗紅裝：每件每 30 回合腐化 +1
      const nc = D.SLOTS.filter(k => p.equip[k] && p.equip[k].corrupt && !p.equip[k].unid).length;
      if (nc) {
        p.corrTick = (p.corrTick || 0) + nc;
        while (p.corrTick >= D.CORRUPTION.corruptTurns) { p.corrTick -= D.CORRUPTION.corruptTurns; E.addCorruption(1); }
      }
    }
    updateFov();
    save();
    return true;
  };

  // 箭雨與捕獸夾（M7-7）：怪物行動之後結算
  function hunterGround() {
    const lv = S.lv;
    for (const r of (lv.rain || [])) {
      const cells = [];
      for (let y = r.y - 2; y <= r.y + 2; y++) for (let x = r.x - 2; x <= r.x + 2; x++) if (inside(lv, x, y) && lv.map[x + y * lv.w] !== T.WALL) cells.push([x, y]);
      fx({ k: 'area', cells, c: 'phys', rain: true });
      for (const [x, y] of cells) { const m = monAt(lv, x, y); if (m) damageMon(m, weaponRoll(r.mult), { c: 'out', quiet: true }); }
      r.t--;
    }
    if (lv.rain) lv.rain = lv.rain.filter(r => r.t > 0);
    for (const m of lv.mons.slice()) stepTrap(m);
  }
  // 怪物踩到捕獸夾：受傷並定身
  function stepTrap(m) {
    const lv = S.lv, tp = (lv.traps || []).find(t => t.x === m.x && t.y === m.y);
    if (!tp || m.hp <= 0 || m.faction === 'neutral') return;
    lv.traps.splice(lv.traps.indexOf(tp), 1);
    fx({ k: 'area', cells: [[tp.x, tp.y]], c: 'phys' });
    log(`🪤 ${m.name}踩中了捕獸夾！`, 'skill');
    const n = Math.round(R().int(tp.lo, tp.hi) * S.st.mult);
    if (!damageMon(m, n, { c: 'out', quiet: true })) m.status.root = Math.max(m.status.root || 0, tp.root + 1);
  }
  // 腐化增減（之後祭壇、劇情抉擇也走這裡）
  // ---------- 劇情節點（M5）：交給 LunaTalk 的 AI 演出，純演出、不改數值 ----------
  // k：area 第一次進入區域、event 線索／抉擇、boss 首領倒下、death 死亡、corr 腐化升階、chend 章末
  function beat(b) {
    S.beats = S.beats || [];
    b.t = S.turn; S.beats.push(b);
    if (S.beats.length > 8) S.beats.shift();
  }
  E.beats = () => ((S && S.beats) || []).slice();
  E.clearBeats = n => { if (!S) return; S.beats = n ? (S.beats || []).slice(n) : []; save(); };
  E.addCorruption = function (n) {
    const p = S.p, wasNear = CG.near(p.corr);
    if (n > 0 && sanOn() && chOf(S.lv) === 4 && p.san < D.SANITY.deep) n *= D.SANITY.corrMul;   // 理智 25 以下：腐化加深的速度加倍
    const r = CG.add(p.corr, n);
    if (r.to !== r.from) cityFaction(S.lv);
    if (r.to > r.from) {
      log(`${D.CORRUPTION.icons[r.to]} 腐化加深：${D.CORRUPTION.stages[r.to]}。${D.CORRUPTION.msgUp[r.to]}`, 'corrupt');
      beat({ k: 'corr', from: D.CORRUPTION.stages[r.from], to: D.CORRUPTION.stages[r.to] });
      fx({ k: 'area', cells: [[p.x, p.y]], c: 'corrupt' });
    } else if (r.to < r.from) log(`腐化減輕：${D.CORRUPTION.stages[r.to]}。`, 'sys');
    else if (n > 0 && !wasNear && CG.near(p.corr)) log('你感覺到某種東西正在逼近你的意識……', 'corrupt');
    if (r.to !== r.from) recalc();
    return r;
  };

  function landMeteor(pd) {
    const cells = [];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (inside(S.lv, pd.x + dx, pd.y + dy)) cells.push([pd.x + dx, pd.y + dy]);
    fx({ k: 'proj', x0: pd.x, y0: pd.y - 5, x1: pd.x, y1: pd.y, ch: '☄️', fall: true });
    fx({ k: 'area', cells, c: 'fire', delay: 260 });
    fx({ k: 'shake', delay: 260 });
    let hit = 0;
    for (const [x, y] of cells) { const m = monAt(S.lv, x, y); if (m) { hit++; spellHit(m, pd.lo, pd.hi, 'fire', { flat: true, burn: true, delay: 260, big: true }); } }
    log(`☄️ 隕火落下！${hit ? '命中 ' + hit + ' 個敵人。' : '沒有打中任何敵人。'}`, 'skill');
  }

  function autoPickup() {
    const lv = S.lv, p = S.p;
    for (const f of lv.items.slice()) {
      if (f.x !== p.x || f.y !== p.y) continue;
      if (f.kind === 'gold') { S.gold += f.amount; log(`撿到 ${f.amount} 金幣。`, 'loot'); lv.items.splice(lv.items.indexOf(f), 1); }
      else if (f.kind === 'mat') {
        if (addBag(f.item)) { log(`撿到 ${f.item.name}。`, 'loot'); lv.items.splice(lv.items.indexOf(f), 1); }
      }
      else if (f.kind === 'pot') {
        const slot = p.belt.indexOf(null);
        if (slot >= 0) { p.belt[slot] = f.item; log(`${f.item.name} 放進腰帶。`, 'loot'); lv.items.splice(lv.items.indexOf(f), 1); }
        else if (p.bag.length < BAG_MAX) { p.bag.push(f.item); log(`${f.item.name} 放進背包。`, 'loot'); lv.items.splice(lv.items.indexOf(f), 1); }
      }
    }
    const gear = E.itemsAt(p.x, p.y).filter(f => f.kind === 'gear');
    if (gear.length) log(`地上有：${gear.map(f => E.itemName(f.item)).join('、')}（按「拾取」）`, 'floor');
  }

  // ---------- 新遊戲／存讀檔 ----------
  function blankState(seed) {
    return { seed: seed >>> 0, turn: 0, rng: FP.RNG((seed ^ 0x9e3779b9) >>> 0), levels: {}, lv: null, log: [], logSeq: 0, gold: 0,
      p: null, st: null, target: null, mode: 'normal', pending: null, dead: false, fx: [], turnPending: false,
      allies: [], roster: [], flags: {}, wps: ['camp'], portal: null, talk: null, wpOpen: false };
  }
  E.newGame = function (seed, cls, who) {
    uid = 1;
    S = blankState(seed);
    const c = D.CLASSES[cls];
    S.p = { cls, x: 0, y: 0, lvl: 1, xp: 0, hp: 1, mp: 1, alloc: { str: 0, dex: 0, vit: 0, ene: 0 },
      attrPts: 0, skillPts: 1, skills: {}, hotbar: new Array(D.HOTBAR).fill(null), cd: {}, aura: null, buffs: {}, respecs: 0,
      equip: {}, bag: [], belt: [null, null, null, null], rk: { on: true, anon: false },
      pname: (who && who.name) || (D.CLASSES[cls].defNames && who && who.sex ? D.CLASSES[cls].defNames[who.sex] : D.CLASSES[cls].defName), sex: (who && who.sex) || '男', look: (who && who.look) || '' };
    S.p.equip.weapon = makeItem(c.start[0], 1, 'normal');
    S.p.equip.armor = makeItem(c.start[1], 1, 'normal');
    Object.assign(S.p, { uid: uid++, kind: 'player', faction: 'player', ctrl: 'player', playable: true, name: c.name, ch: c.ch });
    S.p.corr = CG.blank();
    S.p.bag.push(mat('scroll_id', 2));
    S.p.bag.push(mat('scroll_tp', 2));
    S.p.stash = []; S.p.shop = []; S.p.status = {};
    S.p.belt = cls === 'mage' ? [potion('hp'), potion('mp'), potion('mp'), null] : [potion('hp'), potion('hp'), potion('mp'), null];
    recalc(); S.p.hp = S.st.maxhp; S.p.mp = S.st.maxmp;
    enterLevel('camp', 'start');
    log(`${S.p.pname}（${c.name}）來到了灰燼哨站。${D.CAMPS.ash.intro}`, 'sys');
    beat({ k: 'arrive' });   // 第一場戲：伊蘿絲替主角包紮（M7-5，由玩家按「劇情」送出）
    log('走過去撞一下營地裡的人就能和他們交談。先找隊長蕾雅娜（🛡️），出口在營地南邊的 ▼。你有 1 點技能點，打開「技能」學第一個技能。', 'sys');
    save();
    return S;
  };
  E.state = () => S;

  let store = null;
  E.attachStore = st => { store = st; };
  function save() {
    if (!store || !S) return;
    S.savedAt = Date.now();
    try { store.set(FP.CONFIG.saveKey, E.serialize()); } catch (e) {}
    if (E.onSave) try { E.onSave(); } catch (e) {}
  }
  E.save = save;
  E.saveNow = save;
  // 存檔檢查碼（M6-4）：改過的存檔照樣能玩，只是不能上排行榜。程式公開，擋不住會讀 JS 的人，只擋隨手改數字
  const SGK = 'fp·ash' + '-oath·' + 'v1';
  function h53(t, sd) {
    let a = 0xdeadbeef ^ sd, b = 0x41c6ce57 ^ sd;
    for (let i = 0, c; i < t.length; i++) { c = t.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }
  const sgOf = j => h53(SGK + j, 7) + '.' + h53(j + SGK, 13);
  E.serialize = function () {
    const j = serialize0();
    return j.slice(0, -1) + ',"sg":"' + sgOf(j) + '"}';
  };
  function serialize0() {
    const lvls = {};
    for (const id in S.levels) {
      const lv = S.levels[id];
      lvls[id] = { seen: Array.from(lv.seen).join(''), mons: lv.mons, items: lv.items, ground: lv.ground, pend: lv.pend, shrine: lv.shrine || null, event: lv.event || null, mpend: lv.mpend || [], hazard: lv.hazard || [], corpses: lv.corpses || [], traps: lv.traps || [], rain: lv.rain || [], dq: lv.dq || [], tide: lv.tide || null, dw: lv.dw || [], dh: lv.dh || [] };
    }
    // ns：遊戲代號；ext：分支版本自己的欄位放這裡，不影響主線讀檔
    return JSON.stringify({ v: FP.CONFIG.saveVersion, ns: FP.CONFIG.game, ext: S.ext || {}, roster: S.roster, allyIds: S.allies.map(a => a.uid), seed: S.seed, turn: S.turn, gold: S.gold, uid, p: S.p, cur: S.lv.id, levels: lvls, flags: S.flags, wps: S.wps, portal: S.portal, vassals: S.vassals || [], beats: S.beats || [], bounty: S.bounty || 0, endPending: !!S.endPending, vow: S.vow || null, vowLoot: S.vowLoot || null, vowPick: !!S.vowPick, hunt: { left: S.huntLeft || [], dead: S.huntDead || [], seen: S.huntSeen || [], cd: S.hunterCd || 0 }, log: S.log.slice(-12), dead: S.dead, at: S.savedAt || 0 });
  };
  // v1／v2 存檔的怪物：狀態欄位搬進 status
  function migrateMon(m) {
    if (m.status) return m;
    m.status = {};
    if (m.freeze) m.status.freeze = m.freeze; if (m.stun) m.status.stun = m.stun;
    if (m.slowT) m.status.slow = m.slowT; if (m.burn) m.status.burn = m.burn;
    delete m.freeze; delete m.stun; delete m.slowT; delete m.burn;
    Object.assign(m, { kind: 'monster', faction: 'enemy', ctrl: 'ai', buffs: m.buffs || {}, cd: m.cd || {}, skills: m.skills || {} });
    return m;
  }
  // 雲端比較用：不載入，只讀出摘要
  E.peek = function (str) {
    let d; try { d = JSON.parse(str); } catch (e) { return null; }
    if (!d || !d.p || (d.ns && d.ns !== FP.CONFIG.game)) return null;
    const c = D.CLASSES[d.p.cls] || {}, a = D.AREAS[d.cur] || {};
    return { name: d.p.pname || c.defName || '？', cls: c.name || '', lvl: d.p.lvl | 0, area: a.name || '', turn: d.turn | 0, gold: d.gold | 0, at: d.at || 0 };
  };
  E.load = function (str) {
    let d; try { d = JSON.parse(str); } catch (e) { return false; }
    let tamp = false;
    if (d && d.sg != null) { const t = d.sg; delete d.sg; tamp = sgOf(JSON.stringify(d)) !== t; }
    // v1（M2 初版，沒有 ns）與 v2 都能讀；別的遊戲的存檔不讀
    if (!d || !d.p || !(d.v >= 1 && d.v <= 4) || (d.ns && d.ns !== FP.CONFIG.game)) return false;
    S = blankState(d.seed);
    S.rng = FP.RNG((d.seed ^ 0x9e3779b9 ^ (d.turn * 2654435761)) >>> 0);
    S.ext = d.ext || {};
    S.roster = d.roster || [];
    S.allies = S.roster.filter(r => (d.allyIds || []).includes(r.uid));
    for (const r of S.roster) if (r.mid) mercRecalc(r);
    S.turn = d.turn; S.gold = d.gold; S.savedAt = d.at || 0; uid = d.uid; S.p = d.p; S.log = d.log || []; S.logSeq = 1; S.dead = !!d.dead;
    for (const id in d.levels) {
      const ld = d.levels[id], lv = buildLevel(id);
      for (let i = 0; i < lv.seen.length; i++) lv.seen[i] = ld.seen.charCodeAt(i) === 49 ? 1 : 0;
      lv.mons = ld.mons.map(migrateMon); lv.items = ld.items; lv.ground = ld.ground || []; lv.pend = ld.pend || []; lv.shrine = ld.shrine || null; if (ld.event) lv.event = ld.event; lv.mpend = ld.mpend || []; lv.hazard = ld.hazard || []; lv.corpses = ld.corpses || []; lv.traps = ld.traps || []; lv.rain = ld.rain || [];
      lv.dq = ld.dq || []; for (const i of lv.dq) if (lv.map[i] === T.FLOOR) lv.map[i] = T.QUICK;
      lv.tide = ld.tide || null; if (lv.tide && lv.tide.high && lv.tidal) for (const i of lv.tidal) lv.map[i] = T.SEA;
      lv.dw = ld.dw || []; for (const i of lv.dw) lv.map[i] = T.WALL;   // 安瑟拉長進來的樹牆
      lv.dh = ld.dh || []; for (const i of lv.dh) if (lv.map[i] === T.FLOOR) lv.map[i] = T.HOLY;   // 大誓約變出來的聖光格
      S.levels[id] = lv;
    }
    S.flags = d.flags || {}; S.wps = d.wps || ['camp']; S.portal = d.portal || null; S.vassals = d.vassals || []; S.beats = d.beats || []; S.bounty = d.bounty || 0; S.endPending = !!d.endPending; S.vow = d.vow || null; S.vowLoot = d.vowLoot || null; S.vowPick = !!d.vowPick;
    { const h = d.hunt || {}; S.huntLeft = h.left || []; S.huntDead = h.dead || []; S.huntSeen = h.seen || []; S.hunterCd = h.cd || 0; }
    if (!S.wps.includes('camp')) S.wps.unshift('camp');
    S.lv = S.levels[d.cur];
    if (!S.p.corr) S.p.corr = CG.blank();
    if (!S.p.uid) Object.assign(S.p, { uid: uid++, kind: 'player', faction: 'player', ctrl: 'player', playable: true,
      name: D.CLASSES[S.p.cls].name, ch: D.CLASSES[S.p.cls].ch });
    if (!S.p.stash) S.p.stash = [];
    if (!S.p.status) S.p.status = {};
    if (!S.p.shop) S.p.shop = [];
    if (!S.p.rk) S.p.rk = { on: true, anon: false };
    if (tamp) { S.p.cheat = 1; S.p.tamp = 1; S.p.rk.sig = ''; S.p.rk.n = 0; }
    // 舊存檔裡的物品圖示是 Emoji 13 以後的字，Windows 會顯示成 ⊠ → 換成新字
    const OLDCH = { '🫙': '💧', '🪄': '✨', '🪱': '🐛', '🥷': '🦹', '🪨': '🌳' };
    const fixCh = it => { if (it && OLDCH[it.ch]) it.ch = OLDCH[it.ch]; };
    [S.p.belt, S.p.bag, S.p.stash, S.p.shop, S.p.black || []].forEach(arr => (arr || []).forEach(fixCh));
    Object.values(S.p.equip || {}).forEach(fixCh);
    recalc();
    // v3 以前：沒有營地地圖。在城鎮裡存的檔 → 放到營地；在野外的 → 留在原地
    if (d.v < 4) {
      if (S.p.inTown) { S.p.inTown = false; S.portal = { id: S.lv.id, x: S.p.x, y: S.p.y }; enterLevel('camp', 'portal'); }
      for (const id in S.levels) if (D.AREAS[id].type !== 'camp') S.flags['visit_' + id] = true;
    }
    if (S.lv.area.type === 'camp') {
      S.p.inTown = true; S.lv.seen.fill(1); if (!S.p.shop.length) refreshShop();
      // 營地地圖改版後，舊存檔的位置可能落在牆或帳篷上 → 移到起點
      if (!passable(S.lv, S.p.x, S.p.y)) { const st = (D.CAMPS[S.lv.campId] || D.CAMPS.ash).start; S.p.x = st[0]; S.p.y = st[1]; }
      for (const a of S.allies) if (!passable(S.lv, a.x, a.y)) { a.x = S.p.x; a.y = S.p.y; }
    }
    updateFov();
    log('讀取存檔。', 'sys');
    return true;
  };

  // ---------- 射箭（M7-7）：拿弓時點射程內看得見的敵人 ----------
  E.canShoot = m => !!(m && S.st.bow && visible(m.x, m.y) && cheb(S.p.x, S.p.y, m.x, m.y) <= E.bowRange() && los(S.lv, S.p.x, S.p.y, m.x, m.y));
  function arrow(x1, y1, o) {
    const p = S.p, d = cheb(p.x, p.y, x1, y1) * 40;
    fx(Object.assign({ k: 'proj', x0: p.x, y0: p.y, x1, y1, ch: '➶', ms: d, arrow: true }, o || {}));
    return d;
  }
  const closeMult = m => cheb(S.p.x, S.p.y, m.x, m.y) <= 1 ? 0.7 : 1;   // 貼身射擊 −30%
  E.shoot = function (m) {
    if (S.dead || !E.canShoot(m)) return false;
    if (dazed()) return true;
    const d = arrow(m.x, m.y);
    attackMon(m, closeMult(m), { noLunge: true, delay: d, verb: '你的箭射中' });
    endTurn(); return true;
  };

  // ---------- 玩家指令（回傳 true＝畫面要更新） ----------
  // 被鐘聲震暈：這回合什麼都做不了
  function dazed() {
    if (!S.p.status.daze || E.inCamp()) return false;
    delete S.p.status.daze; log(D.HOLY.log.dazed, 'warn'); endTurn(); return true;
  }
  E.move = function (dx, dy, talkAlly) {
    if (S.dead) return false;
    if (dazed()) return true;
    if (S.p.status.panic && !E.inCamp()) { const d = R().pick(DIR8); dx = d[0]; dy = d[1]; }   // 恐慌：腳不聽使喚，亂走
    if (S.mode === 'target') return E.castDir(dx, dy);
    const lv = S.lv, p = S.p, nx = p.x + dx, ny = p.y + dy;
    const m = monAt(lv, nx, ny);
    if (m && m.faction === 'neutral') {
      if (m.elite && !m.minion) { recruit(m); endTurn(); return true; }
      // 交換位置
      m.x = p.x; m.y = p.y; p.x = nx; p.y = ny;
      log(D.WARDEN.lines.kneel.replace('{name}', m.name), 'floor');
      endTurn(); return true;
    }
    if (m) { if (S.st.bow) return E.shoot(m); attackMon(m, 1); endTurn(); return true; }
    if (E.interactAt(nx, ny)) return 'talk';
    if (!passable(lv, nx, ny)) return false;
    if (p.status.stuck) {   // 陷在流沙裡／被撞得站不穩：這回合只能掙扎
      const why = p.status.stuck; delete p.status.stuck; log(why === 'vine' ? '你扯斷纏在腳上的根。' : '你拚命把腳從沙裡拔出來。', 'floor'); endTurn(); return true;
    }
    S.lastDir = [dx, dy]; S.lastMoveTurn = S.turn;
    { const vb = vowBoss('hunter'); if (vb && cheb(nx, ny, vb.x, vb.y) > cheb(p.x, p.y, vb.x, vb.y)) vowBreak(vb); }   // 灰羽獵人違背「不後退」
    const al = S.allies.find(a => a.x === nx && a.y === ny && alive(a));
    // 營地裡撞到自己帶的傭兵：可以跟他說話（M7-4）；野外照舊換位置
    if (al && al.mid && talkAlly && E.inCamp()) { S.talk = { merc: al.mid }; return 'talk'; }
    if (al) { al.x = p.x; al.y = p.y; }   // 跟隊友換位置
    p.x = nx; p.y = ny;
    autoPickup();
    const t = lv.map[nx + ny * lv.w];
    if (t === T.DOWN) log('這裡有往下的入口（按「樓梯」）。', 'floor');
    if (t === T.UP) log('這裡有往上的出口（按「樓梯」）。', 'floor');
    if (t === T.NEXT) log(`這條路通往${D.AREAS[lv.area.next].name}（按「樓梯」）。`, 'floor');
    if (E.eventHere()) log(`${D.EVENTS[lv.event.id].icon} 這裡有些東西。`, 'floor');
    { const sh = E.shrineHere(); if (sh) sh.type === 'oath' ? log('🛐 你站在一座誓言祭壇前。', 'sys') : log('⛧ 你站在一座黑暗祭壇上。', 'corrupt'); }
    if (t === T.WP) touchWaypoint();
    if (t === T.QUICK) { p.status.stuck = 1; log('腳下一軟——你陷進了流沙，下一步得先把腳拔出來。', 'warn'); }
    endTurn();
    // 傳送門：營地那座帶你回原地；野外那座帶你回營地
    if (t === T.PORTAL && E.inCamp()) { if (S.portal) returnThroughPortal(); else log('傳送門是熄的。用回城卷軸開過門，這裡才會亮。', 'floor'); }
    else if (S.portal && S.portal.id === lv.id && S.portal.x === nx && S.portal.y === ny) { enterLevel(homeCamp(), 'portal'); log(`🌀 你穿過傳送門，回到了${campName()}。`, 'sys'); }
    return true;
  };
  // ---------- 事件與抉擇 ----------
  E.eventHere = function () {
    const ev = S.lv.event;
    return ev && !ev.used && ev.x === S.p.x && ev.y === S.p.y ? ev : null;
  };
  E.eventDef = id => D.EVENTS[id];
  // need.stage：腐化至少到這一階；need.maxStage：腐化最多到這一階（第 4 章「帶蘭希離開」）
  // M12-7：need.flag 要有這個旗標；need.noWarden 走過取代路線的人看不到；need.orWarden 走過取代路線就不看 stage
  const needOk = n => {
    if (!n) return true;
    const st = CG.stage(S.p.corr);
    if (n.flag && !S.flags[n.flag]) return false;
    if (n.noWarden && anyWarden()) return false;
    if (n.stage != null && st < n.stage && !(n.orWarden && anyWarden())) return false;
    if (n.maxStage != null && st > n.maxStage) return false;
    return true;
  };
  E.eventText = id => { const d = D.EVENTS[id]; return (d.textBy && d.textBy[S.p.cls]) || d.text; };
  E.eventOptions = function (id) {
    return D.EVENTS[id].opts.map((o, i) => ({ i, o })).filter(({ o }) => needOk(o.need));
  };
  E.chooseEvent = function (i) {
    const ev = E.eventHere(); if (!ev) return false;
    const def = D.EVENTS[ev.id], o = def.opts[i];
    if (!o || !needOk(o.need)) return false;
    ev.used = true;
    const f = o.fx || {}, p = S.p;
    const see = [def.seeBy && def.seeBy[p.cls], o.see].filter(Boolean).join('。');
    beat({ k: 'event', id: ev.id, title: def.title, choice: !!def.choice, pick: o.t, area: S.lv.area.name, ...(see ? { see } : {}), ...(o.speak ? { speak: true } : {}) });
    if (o.log) log(o.log, def.choice ? 'boss' : 'sys');
    if (f.flag) S.flags[f.flag] = true;
    if (def.choice) S.flags[ev.id + '_done'] = true;
    if (f.hpMax) { p.bonusHp = (p.bonusHp || 0) + f.hpMax; recalc(); p.hp = Math.min(S.st.maxhp, p.hp + f.hpMax); log(`永久生命 +${f.hpMax}。`, 'heal'); }
    if (f.skillPts) { p.skillPts += f.skillPts; p.bonusSkill = (p.bonusSkill || 0) + f.skillPts; log(`獲得 ${f.skillPts} 點技能點。`, 'sys'); }
    if (f.attrPts) { p.attrPts += f.attrPts; p.bonusAttr = (p.bonusAttr || 0) + f.attrPts; log(`獲得 ${f.attrPts} 點屬性點。`, 'sys'); }
    if (f.gold) { S.gold += f.gold; }
    if (f.carry) S.flags.c1_due = S.turn + f.carry;
    if (f.corr) E.addCorruption(f.corr);
    if (f.bounty) E.addBounty(f.bounty, def.title.replace(/^抉擇.　/, ''));
    if (f.amber) { const n = giveAmber(f.amber); log(`🟤 收下 ${n} 瓶黑琥珀（腰帶滿了就放背包）。`, 'loot'); }
    if (f.root) E.addRoot(f.root);
    if (['c5_trade', 'c8_trade', 'c11_give', 'c12_accept'].includes(f.flag)) S.flags.fallen_tree = true;
    if (f.san) { const d = addSanity(f.san, def.title, true); if (d) log(`理智 ${d}。`, 'corrupt'); }
    if (f.sanFull && sanOn()) { S.p.san = E.sanMax(); log('理智回滿了。', 'heal'); }
    if (ev.id === 'c10') cityFaction(S.lv);
    if (ev.id === 'c13') {   // 大審判
      if (f.flag === 'c13_confess') {
        E.addCorruption(-D.C13.confessCorr); S.flags.hanyi_join = true; recalc(); p.hp = Math.min(p.hp, S.st.maxhp);
        log(`腐化 −${D.C13.confessCorr}，生命上限永久 −${D.C13.confessHp}%。`, 'heal');
      }
      if (f.flag === 'c13_duel') duelPack(S.lv);
      for (const L of Object.values(S.levels)) cityFaction(L);
    }
    if (ev.id === 'c15') {   // 結局
      const en = D.ENDINGS[f.flag];
      S.flags.ending = f.flag; S.endPending = true;
      log(`【結局　${en.name}】`, 'boss');
      beat({ k: 'ending', id: f.flag, name: en.name, speak: !!o.speak });
    }
    if (ev.id === 'c11' && sanOn()) S.p.san = Math.min(S.p.san, E.sanMax());
    if (ev.id === 'c12') {
      if (f.flag === 'c12_accept') { recalc(); log(`所有屬性 +${D.C12.attrAll}。`, 'corrupt'); }
      if (f.flag === 'c12_free') { S.flags.lanxi_free = true; log(`理智上限 +${D.C12.sanUp}。蘭希跟你回到了營地。`, 'heal'); }
      if (f.flag === 'ch4_warden') {
        if (sanOn()) S.p.san = E.sanMax();
        for (const L of Object.values(S.levels)) cityFaction(L);
        log('🏮 倒懸之城成了你的城。城裡的墮落者不再對你拔刀，湖水也不再啃你的腦子。', 'corrupt');
      }
      const title = D.CLASSES[p.cls].title || '斷誓者';
      D.CH4_END.forEach(t => log(t, 'boss'));
      beat({ k: 'chend', ch: 4, title, route: f.flag });
      log(E.ch5Open() ? '🏔 往北的路通了：想繼續第 5 章，就在傳送點選「前往誓約之巔」。' : '（第 5 章將在之後的版本開放。）', 'sys');
    }
    if (f.flag === 'c4_burn') for (const L of Object.values(S.levels)) if (L.id === 'city' || (L.area && L.area.id === 'city')) L.mons = L.mons.filter(m => m.type !== 'addict');
    if (ev.id === 'c7' && f.flag === 'c7_truth') {   // 說出真相：看腐化
      const st = CG.stage(p.corr), A = D.C7_TRUTH;
      if (st <= A.calmMax) { S.flags.c7_truth_calm = true; log(A.calm, 'sys'); }
      else if (st >= A.huntMin) { S.flags.cult_hunt = true; log(A.hunt, 'warn'); huntPack(S.lv); }
      else log(A.mid, 'sys');
      beat({ k: 'truth', out: S.flags.c7_truth_calm ? 'calm' : S.flags.cult_hunt ? 'hunt' : 'mid' });
    }
    if (ev.id === 'c7' || ev.id === 'c8') ch3Shape(S.lv);
    if (ev.id === 'c9') {
      if (f.flag === 'c9_hold') S.flags.vio_forest = true;
      if (f.flag === 'c9_self') { recalc(); p.hp = Math.min(p.hp, S.st.maxhp); log(`你的最大生命永久 −${D.C9_SELF.hpPct}%。港口那頭傳來鐘聲——救護院的病人，一個一個醒了過來。`, 'hurt'); }
      if (f.flag === 'ch3_warden') { E.addRoot(D.PLAGUE.rootMax); for (const L of Object.values(S.levels)) forestify(L); log('🌳 腐林成了你的第三座城。', 'corrupt'); }
      const title = D.CLASSES[p.cls].title || '斷誓者';
      D.CH3_END.forEach(t => log(t, 'boss'));
      beat({ k: 'chend', ch: 3, title, route: f.flag });
      log(E.ch4Open() ? '🕯 灰鷗號可以沿河往內陸走了：想繼續第 4 章，就在傳送點選「前往鏡湖」。' : '（第 4 章將在之後的版本開放。）', 'sys');
    }
    if (ev.id === 'c6') {
      if (f.flag === 'c6_seal') {
        const alive = R()() < 0.5; S.flags[alive ? 'kira_alive' : 'kira_gone'] = true;
        log(D.KIRA_FATE[alive ? 'alive' : 'gone'], 'boss');
        beat({ k: 'kira', fate: alive ? 'alive' : 'gone', see: D.KIRA_FATE[alive ? 'alive' : 'gone'] });
      }
      if (f.flag === 'ch2_warden') { S.bounty = 0; for (const L of Object.values(S.levels)) for (const m of L.mons || []) if (m.guard) m.faction = 'watch'; log('🎯 沉沙商都撤下了所有懸賞告示。', 'sys'); }
      const title = D.CLASSES[p.cls].title || '斷誓者';
      D.CH2_END.forEach(t => log(t, 'boss'));
      beat({ k: 'chend', ch: 2, title, route: f.flag });
      if (E.ch3Open()) log('🚢 走私船灰鷗號在港邊等你：想繼續第 3 章，就在傳送點選「搭灰鷗號出海」。', 'sys');
    }
    if (ev.id === 'c3') {
      const title = D.CLASSES[p.cls].title || (p.cls === 'knight' ? '斷誓者' : '灰燼之子');
      D.CH1_END.forEach(t => log(t.replace('{title}', title), 'boss'));
      beat({ k: 'chend', ch: 1, title, route: f.flag });
      if (f.flag === 'ch1_warden') becomeWarden();
      if (E.ch2Open()) log('🐪 營地傳送點旁的商隊準備南下了：想繼續第 2 章，就在傳送點選「跟商隊南下」。', 'sys');
    }
    save(); return true;
  };
  // 大審判的決鬥：法庭的聖騎士圍成一圈，最強的幾個走進來
  function duelPack(lv) {
    const p = S.p, spots = [];
    for (let r = 2; r <= 4 && spots.length < 12; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++)
      if (Math.max(Math.abs(dx), Math.abs(dy)) === r && passable(lv, p.x + dx, p.y + dy) && !unitAt(p.x + dx, p.y + dy)) spots.push([p.x + dx, p.y + dy]);
    let n = 0;
    for (let k = 0; k < D.C13.duelN && spots.length; k++) {
      const [x, y] = spots.splice(R().int(0, spots.length - 1), 1)[0], m = makeMonster('paladin', lv.area.mlvl + 1, x, y, R());
      makeElite(m, R()); Object.assign(m, { duel: true, awake: true, provoked: true, faction: 'enemy', fr: 1 });
      lv.mons.push(m); n++;
    }
    return n;
  }
  function duelWon(lv) {
    S.flags.c13_duel_win = true;
    log(D.C13.duelWin, 'boss');
    const pool = D.UNIQUES.filter(u => !u.boss && !u.fixed && D.BASES[u.base].tier === 5);
    if (pool.length) { const u = R().pick(pool), it = makeUnique(u, lv.area.mlvl); placeItem(S.p.x, S.p.y, { kind: 'gear', item: it }); log(`寒衣交給你：${u.name}。`, 'rare'); }
    for (const L of Object.values(S.levels)) cityFaction(L);
    beat({ k: 'duel' });
  }
  // 結局畫面（M12-7）
  E.endPending = () => !!S.endPending;
  E.closeEnding = () => { S.endPending = false; save(); return true; };
  E.endingInfo = function () {
    const id = S.flags.ending; if (!id) return null;
    const en = D.ENDINGS[id], p = S.p, c = D.CLASSES[p.cls];
    const picks = [];
    for (const [eid, label] of D.ENDINGS.chapters) {
      const def = D.EVENTS[eid]; if (!def) continue;
      const o = def.opts.find(o => o.fx && o.fx.flag && S.flags[o.fx.flag]);
      if (o) picks.push({ label, pick: o.t });
    }
    return { id, name: en.name, text: en.text, who: p.pname || c.defName, cls: c.name, lvl: p.lvl,
      peak: D.CORRUPTION.stages[p.corr.peak || 0], now: D.CORRUPTION.stages[CG.stage(p.corr)], picks, turns: S.turn };
  };
  // 後日談：請 AI 為營地每一位還在的同伴演一段
  E.requestAfter = function () {
    if (!S.flags.ending) return false;
    const camp = D.CAMPS[ch5CampId()];
    const keep = S.lv; S.lv = Object.assign({}, keep, { campId: ch5CampId() });
    const who = camp.npcs.filter(n => !n.noAI && npcShown(n)).map(n => n.name);
    S.lv = keep;
    for (const r of S.roster || []) if (r.mid && !who.includes(r.name)) who.push(r.name);
    beat({ k: 'after', ending: D.ENDINGS[S.flags.ending].name, who: [...new Set(who)] });
    save(); return true;
  };
  // 給 AI 的狀態快照（只放演出需要的，不放數字細節）
  const FLAG_TXT = {
    note_scout: '讀過斥候的字條', note_swamp: '找到學者助手的筆記', note_bell: '讀過鐘樓的禱詞', dead_keeper: '擊敗守墓人',
    c1_mercy: '抉擇一：給村民解脫', c1_absorb: '抉擇一：把村民身上的黑暗吸進自己體內', c1_carry: '抉擇一：背村民回哨站',
    c1_saved: '背回的村民被救活了', c1_lost: '背回的村民沒能救活',
    c2_rescue: '抉擇二：把伊蘿絲的妹妹莉瑟帶回營地', c2_mercy: '抉擇二：照莉瑟的請求殺了她', c2_gift: '抉擇二：接受莉瑟的「交換」，接下墮落之力',
    dead_abbess: '擊敗無眠院長瑟芙蘭', c3_seal: '抉擇三：封印院長的核心', c3_devour: '抉擇三：吞噬院長的核心', ch1_warden: '抉擇三：取代院長，成為封印的看守者',
    leia_stays: '蕾雅娜留在主角身邊', leia_hunter: '蕾雅娜離開，誓言追殺主角', fallen_tree: '向無面者換來墮落之力',
    note_caravan: '找到流沙道上失蹤的商隊和黑琥珀', note_pass: '從枯運河的鐵柵拿到通行牌', dead_thirster: '擊敗乾井底的渴死者（得知黑琥珀產自王宮）',
    c4_burn: '第 2 章抉擇一：燒掉下城區的黑琥珀倉庫', c4_take: '第 2 章抉擇一：把倉庫的黑琥珀據為己有', c4_study: '第 2 章抉擇一：把黑琥珀交給麥琳研究解藥',
    c5_free: '第 2 章抉擇二：放走鹽礦的債奴礦工', c5_run: '第 2 章抉擇二：接手鹽礦，礦工換了一個主人', c5_trade: '第 2 章抉擇二：跟礦脈深處的聲音交換',
    kira_met: '在王陵谷救出逃出宮的綺菈女王', dead_regent: '擊敗攝政瓦洛斯',
    c6_seal: '第 2 章抉擇三：以女王的血封印第二封印', c6_devour: '第 2 章抉擇三：吞噬第二封印的核心', ch2_warden: '第 2 章抉擇三：取代第二封印的看守者，沉沙商都成為主角的第二座城',
    kira_alive: '綺菈活了下來，但從此被綁在金頂宮', kira_gone: '綺菈自己選擇用命封住了第二封印',
    ch4_start: '來到鏡湖岸邊的湖岸營地，湖面映著倒懸之城（第 4 章）',
    ch5_start: '來到誓約之巔的山腳（第 5 章，最終章）',
    ch3_start: '搭走私船灰鷗號來到霧雨港外（第 3 章）', seth_saved: '從慈光救護院救出瘟疫醫生賽斯，他上了灰鷗號', vio_met: '在腐林外圍遇見守林人薇歐',
    note_queue: '在雨碼頭看到排隊領聖水、手背長根的人', note_ship: '在沉船裡找到線索：第一批聖水是從森林運出港的', dead_captain: '擊敗沉船墓場的溺死的船長',
    c7_block: '第 3 章抉擇一：擋下慈光會的遊行，把被押的人帶上灰鷗號', c7_join: '第 3 章抉擇一：喝下聖水、混進慈光會的遊行', c7_truth: '第 3 章抉擇一：在遊行前把聖水的真相說出來',
    c7_truth_calm: '說出真相之後，一半的信徒放下了聖水', cult_hunt: '說出真相時被當成瘟疫的化身，整個霧雨港的慈光會都在追殺主角',
    c8_give: '第 3 章抉擇二：把聖水分給疫村的人（他們會變成森林的根）', c8_burn: '第 3 章抉擇二：燒掉疫村', c8_trade: '第 3 章抉擇二：跟疫村老樹的聲音交換',
    dead_anselia: '擊敗慈光院長安瑟拉',
    note_lake: '在鏡湖上撿到斥候隊長的騎士盔', note_chapel: '在沉沒的聖堂拓下祭壇背面的字：白晝城沒有升天，是沉下去了，第四位聖者跟著城一起沉',
    c10_truth: '第 4 章抉擇一：在斷誓宴上說出自己違背的誓言（城裡的人把主角當自己人）', c10_lie: '第 4 章抉擇一：在斷誓宴上編了一個假的誓言（之後在外城偶爾會被識破）',
    c10_betray: '第 4 章抉擇一：在斷誓宴上交出營地某位同伴的斷誓（那位同伴之後對主角冷淡；是誰看玩家在對話裡說的）',
    loen_saved: '從斷誓者之塔救出書記官洛恩，他到了營地', lanxi_met: '在倒懸王宮見到城主、燈之聖者蘭希',
    c11_refuse: '第 4 章抉擇二：在回憶迴廊拒絕改寫那一夜，記住了真相', c11_night: '第 4 章抉擇二：在回憶裡過了一夜沒有背誓的人生（深淵知道了主角最軟的地方）', c11_give: '第 4 章抉擇二：把那一夜的記憶交給深淵（想不起細節了）',
    c12_break: '第 4 章抉擇三：擊碎自己的倒影', c12_accept: '第 4 章抉擇三：接納倒影，和它合而為一',
    ch4_warden: '第 4 章抉擇三：登上倒懸王座，取代蘭希成為倒懸之城的城主（蘭希留在主角身邊，想把王座分給主角）',
    c12_free: '第 4 章抉擇三：帶蘭希離開，倒懸之城崩塌沉回湖底；蘭希跟主角回到湖岸營地',
    dead_ago: '在沉沒的聖堂擊敗第一位斷誓者・亞戈（他說：深淵裡只有人丟掉的自己）', dead_mirror: '在深淵之心擊敗自己的倒影（第 4 章通關）',
    c9_hold: '第 3 章抉擇三：讓根繼續撐著第三封印（港口一輩子離不開聖水；薇歐留在森林）', c9_self: '第 3 章抉擇三：斬斷所有的根，由主角自己當根（全港痊癒、聖水消失；薇歐自由了）',
    note_pilgrim: '在朝聖之路看見三百年來沒走到山頂的朝聖者，懷裡都抱著誓言', dead_sword: '在劍塚打倒劍之聖者（他說：向神祈禱了三百年，神從來沒有回應過）',
    c13_confess: '第 5 章抉擇一：在大審判認罪受罰（寒衣親手扶起主角，到營地來了）', c13_duel: '第 5 章抉擇一：要求以決鬥代替審判', c13_duel_win: '在大審判的決鬥打贏了，白燭判主角無罪',
    c13_tear: '第 5 章抉擇一：撕掉判決書，白燭聖城全城敵對',
    c14_ring: '第 5 章抉擇二：替鐘之聖者敲鐘，記起每一個死去的人', c14_silence: '第 5 章抉擇二：讓鐘就此沉默，鐘之聖者終於睡著了', c14_abyss: '第 5 章抉擇二：把鐘聲裡的名字全交給深淵',
    saint7_met: '在七聖者之廳見到第七位聖者（神從沒回應過任何人；大誓約是七位聖者彼此立的；每三百年續約一次，今年就是第三百年）',
    dead_oath: '在誓約之巔打倒大誓約（全破）',
    c15_oath: '結局：主角以自己的名字立下新的大誓約，成為第八位聖者，留在山頂', c15_break: '結局：主角打破大誓約，神聖之力和深淵一起消失，世界上不再有聖騎士與墮落者',
    c15_abyss: '結局：主角吞下大誓約，成為深淵之主', c15_together: '結局：蘭希和營地裡願意的人跟主角一起分擔新的大誓約',
    c9_devour: '第 3 章抉擇三：吞噬第三封印的核心', ch3_warden: '第 3 章抉擇三：取代第三封印的看守者，腐林成了主角的第三座城', vio_forest: '薇歐留在森林裡'
  };
  E.snapshot = function () {
    if (!S || !S.p) return { ch: 1, area: '尚未開局' };
    const p = S.p, c = D.CLASSES[p.cls];
    return {
      ch: chOf(S.lv), name: p.pname || c.defName, sex: p.sex || '男', look: p.look || '', cls: c.name, lvl: p.lvl, corr: D.CORRUPTION.stages[CG.stage(p.corr)],
      hp: Math.round(100 * p.hp / Math.max(1, S.st.maxhp)) + '%',
      area: S.lv.area.name, camp: campName(),
      allies: S.allies.map(a => a.mid ? `${a.name}（${D.MERCS[a.mid].role}傭兵；${D.MERCS[a.mid].desc.split('。')[0]}）` : a.kind === 'summon' ? `${a.name}（召喚的墮落爪牙）` : a.name),
      done: Object.keys(FLAG_TXT).filter(k => S.flags[k]).map(k => FLAG_TXT[k]),
      vassals: (S.vassals || []).map(v => v.name),
      ...(S.flags.ch2_start && chOf(S.lv) === 2 ? { bounty: E.bountyStage().name } : {}),
      ...(E.sanity() != null ? { sanity: E.sanity(), sanityState: D.SANITY.see[E.sanStage()] } : {}),
      ...(chOf(S.lv) === 5 && S.lv.area.holyf ? { paladins: E.holyFactionLabel() } : {}),
      ...(chOf(S.lv) === 5 && S.p.buffs.ward ? { ward: '掛著淨化護符，聖光與聖騎士把主角當成還乾淨的人' } : {}),
      ...(S.vow ? { vow: `立下了誓言「${(D.VOW.list.find(v => v.id === S.vow.id) || {}).name}」，還沒守住也還沒背棄` } : {}),
      ...(S.flags.ending ? { ending: D.ENDINGS[S.flags.ending].name } : {}),
      ...(S.flags.ch5_start ? { ch5From: ({ c12_break: '擊碎了自己的倒影', c12_accept: '接納了倒影、和它合而為一', ch4_warden: '登上了倒懸王座，倒懸之城跟著浮到山腳', c12_free: '帶著燈之聖者蘭希離開了倒懸之城' })[summitRoute()] } : {}),
      ...(S.flags.ch4_start ? { ch4From: ({ c9_hold: '讓根繼續撐著第三封印', c9_self: '斬斷所有的根、自己當根', c9_devour: '吞噬了第三封印的核心', ch3_warden: '取代了第三封印的看守者' })[lakeRoute()] } : {}),
      ...(S.flags.ch3_start ? { ch3From: ({ c6_seal: '以女王的血封印了第二封印', c6_devour: '吞噬了第二封印的核心', ch2_warden: '取代了第二封印的看守者' })[sailRoute()] } : {}),
      ...(p.buffs.amber ? { amber: '正在黑琥珀的效果裡' } : p.buffs.thirst ? { amber: '黑琥珀退了，正在乾渴' } : {}),
      ...(p.plague ? { plague: `染上灰疫 ${p.plague} 層（發燒、咳嗽，越重越虛弱）` } : {}),
      ...(p.root ? { root: D.ROOT_STAGES[p.root] } : {}),
      ...(p.buffs.holy ? { holy: '剛喝過聖水，正處在那種不痛不病的平靜裡' } : {})
    };
  };

  // ---------- 懸賞（M8-5）----------
  const BST = D.BOUNTY.stages;
  const stageOf = b => { let st = BST[0]; for (const x of BST) if (b >= x.min) st = x; return st; };
  E.bountyStage = () => stageOf(S.bounty || 0);
  E.bounty = () => S.bounty || 0;
  E.addBounty = function (n, why) {
    if (!S.flags.ch2_start || !n) return 0;
    if (n > 0 && S.st && S.st.bountyRed) n = Math.max(1, Math.round(n * (1 - Math.min(75, S.st.bountyRed) / 100)));   // 裝備的「懸賞增加 −%」
    const b0 = S.bounty || 0, b1 = Math.max(0, Math.min(D.BOUNTY.max, b0 + n)); S.bounty = b1;
    const s0 = stageOf(b0), s1 = stageOf(b1);
    if (why) log(`🎯 懸賞 ${n > 0 ? '+' : ''}${b1 - b0}（${why}）`, n > 0 ? 'warn' : 'sys');
    if (s1 !== s0) {
      log(s1.min > s0.min ? `🎯 你的懸賞升到了「${s1.name}」。${BOUNTY_UP[s1.name] || ''}` : `🎯 懸賞降回「${s1.name}」。`, s1.min > s0.min ? 'boss' : 'sys');
      beat({ k: 'bounty', from: s0.name, to: s1.name });
    }
    if (b1 >= 40 && E.chapter() === 2) E.wakeWatch();
    return b1 - b0;
  };
  const BOUNTY_UP = { '被注意': '城裡開始有人打聽你，商隊的價錢也變了。', '通緝': '城衛見到你就會動手，賞金獵人也更常出沒。', '重金懸賞': '下城區的傳送點被封鎖了，要從枯運河走進城；賞金獵人會成對出現。' };
  E.bribeCost = () => D.BOUNTY.bribeBase + D.BOUNTY.bribeUp * (S.flags.bribes || 0);
  E.bribe = function () {
    const c = E.bribeCost();
    if (!(S.bounty > 0)) { log('你現在沒有懸賞，不用打點。', 'sys'); return false; }
    if (S.gold < c) { log('金幣不夠。', 'warn'); return false; }
    S.gold -= c; S.flags.bribes = (S.flags.bribes || 0) + 1;
    E.addBounty(-D.BOUNTY.bribeStep, `艾絲黛替你打點了城裡的人，花了 ${c} 金幣`);
    save(); return true;
  };
  E.citySealed = () => !!S.flags.ch2_start && (S.bounty || 0) >= D.BOUNTY.sealCity;
  // 賞金獵人：進第 2 章的野外或地城時擲一次；沒打倒就跑掉的，下次還會再追上來
  function rollHunters(lv) {
    const st = E.bountyStage();
    if (!S.flags.ch2_start || chOf(lv) !== 2 || lv.area.type === 'camp' || !st.hunter) return;
    if (S.turn < (S.hunterCd || 0)) return;
    const back = S.huntLeft || [];
    if (!back.length && R()() >= st.hunter) return;
    S.hunterCd = S.turn + D.BOUNTY.hunterCd;
    const n = Math.max(st.hunters, back.length ? Math.min(2, back.length) : 0);
    const far = []; for (let i = 0; i < lv.w * lv.h; i++) if (lv.map[i] === T.FLOOR && lv.dist && lv.dist[i] >= 10 && lv.dist[i] <= 18) far.push(i);
    if (!far.length) return;
    const used = new Set((lv.mons.filter(m => m.hunter)).map(m => m.hunter));
    for (let k = 0; k < n; k++) {
      let name = back.shift();
      if (!name) { const pool = D.BOUNTY.hunterNames.filter(x => !used.has(x) && !(S.huntDead || []).includes(x)); name = pool.length ? R().pick(pool) : R().pick(D.BOUNTY.hunterNames); }
      used.add(name);
      const c = R().pick(far), m = makeMonster('bountyHunter', lv.area.mlvl + 1, c % lv.w, (c / lv.w) | 0, R());
      makeElite(m, R()); m.name = '賞金獵人' + name; m.hunter = name; m.awake = true;
      lv.mons.push(m);
      log(back.length >= 0 && (S.huntSeen || []).includes(name) ? `🎯 ${m.name}又追上來了。` : `🎯 有人盯上你了——${m.name}正循著你的腳印過來。`, 'warn');
      (S.huntSeen = S.huntSeen || []).includes(name) || S.huntSeen.push(name);
    }
    S.huntLeft = back;
  }
  // 離開區域時，還活著的賞金獵人會記下來，之後再追
  function hunterLeave(lv) {
    if (!lv || !lv.mons) return;
    const alive = lv.mons.filter(m => m.hunter && m.hp > 0);
    if (!alive.length) return;
    S.huntLeft = (S.huntLeft || []).concat(alive.map(m => m.hunter).filter(n => !(S.huntLeft || []).includes(n)));
    lv.mons = lv.mons.filter(m => !m.hunter);
  }
  // ---------- 取代院長 ----------
  function becomeWarden() {
    const W = D.WARDEN, F = S.flags, p = S.p;
    p.corr.lock = W.corrFloor; E.addCorruption(0);
    const stays = W.leiaStays.some(f => F[f]);
    F[stays ? 'leia_stays' : 'leia_hunter'] = true;
    delete S.levels.camp;          // 下次回營地會換成修道院
    if (S.portal && S.portal.id === 'camp') S.portal = null;
    log(W.lines.leave, 'corrupt');
    log(stays ? W.lines.leiaStay : W.lines.leiaHunt, 'corrupt');
    log(`腐化再也不會低於「${D.CORRUPTION.stages[CG.stage({ v: W.corrFloor })]}」。第 1 章的墮落者不再與你為敵。`, 'corrupt');
    wardenify(S.lv);
  }
  // 第 1 章區域的墮落者變中立（跪下）
  function wardenify(lv) {
    if (!S.flags.ch1_warden || !lv || lv.area.type === 'camp' || (lv.area.ch || 1) !== 1) return;
    for (const m of lv.mons) if (m.fallen && !m.boss && m.faction !== 'neutral') { m.faction = 'neutral'; m.awake = false; delete m.status.taunt; }
  }
  E.vassals = () => S.vassals || [];
  function recruit(m) {
    S.vassals = S.vassals || [];
    if (S.vassals.length >= D.WARDEN.vassalMax) { log('你的部下已經夠多了。', 'warn'); return; }
    S.vassals.push({ type: m.type, name: m.name, lvl: m.mlvl, aff: (m.aff || []).slice() });
    S.lv.mons = S.lv.mons.filter(x => x !== m);
    fx({ k: 'die', uid: m.uid });
    log(D.WARDEN.lines.recruit.replace('{name}', m.name), 'corrupt');
  }

  // 抉擇一「背回哨站」：回營時結算
  function checkCarry() {
    const F = S.flags;
    if (!F.c1_carry || F.c1_saved || F.c1_lost) return;
    const C = D.CARRY;
    if (S.turn > F.c1_due) { F.c1_lost = true; log(C.late, 'corrupt'); return; }
    if (CG.stage(S.p.corr) > C.maxStage) { F.c1_lost = true; log(C.deep, 'corrupt'); return; }
    F.c1_saved = true; C.ok.forEach(t => log(t, 'heal')); S.gold += C.okGold;
  }
  E.carryLeft = () => S.flags.c1_carry && !S.flags.c1_saved && !S.flags.c1_lost ? Math.max(0, S.flags.c1_due - S.turn) : null;

  // ---------- 傳送點 ----------
  function touchWaypoint() {
    const id = S.lv.id;
    if (!S.wps.includes(id)) { S.wps.push(id); log(`✴ 傳送點啟動了：${S.lv.area.name}。`, 'sys'); }
    S.wpOpen = true;
  }
  E.waypoints = () => Object.keys(D.AREAS).filter(id => S.wps.includes(id)).map(id => ({ id, ch: D.AREAS[id].ch || 1,
    name: id === 'camp' ? D.CAMPS[ch1CampId()].name : id === 'camp4' ? D.CAMPS[ch4CampId()].name : id === 'camp5' ? D.CAMPS[ch5CampId()].name : D.AREAS[id].name, here: id === S.lv.id, sealed: id === 'city' && E.citySealed() }));
  // 南下（M8-1）：打完院長、做完抉擇三後，第 1 章營地的傳送點可以跟商隊南下；不強迫，也能隨時回第 1 章
  E.ch2Open = () => !!(FP.CONFIG.ch2 || (window.localStorage && (() => { try { return localStorage.getItem('fp-ch2') === '1'; } catch (e) { return false; } })()));
  E.canGoSouth = () => E.ch2Open() && !!S.flags.c3_done && !S.wps.includes('camp2');
  E.goSouth = function () {
    if (!E.canGoSouth()) return false;
    S.wpOpen = false;
    const F = S.flags;
    S.bounty = F.ch1_warden ? D.BOUNTY0.ch1_warden : F.c3_devour ? D.BOUNTY0.c3_devour : D.BOUNTY0.c3_seal;
    F.ch2_start = true;
    if (F.c3_seal) F.ch2_seal_left = true;                       // 封印路線：蕾雅娜以騎士團聯絡人的身分跟來
    if (!F.c2_rescue && !F.ch1_warden) F.ch2_iris_left = true;   // 莉瑟沒被帶回來：伊蘿絲跟來找治好墮落的方法
    S.wps.push('camp2');
    S.portal = null;
    beat({ k: 'south', see: D.SOUTH.see, route: F.ch1_warden ? 'warden' : F.c3_devour ? 'devour' : 'seal' });
    enterLevel('camp2', 'start');
    D.SOUTH.lines.forEach(t => log(t, 'boss'));
    log('📜 第 2 章「沉沙商都」開始。七泉驛的傳送點可以隨時送你回第 1 章。', 'sys');
    save(); return true;
  };
  // 出海（M9-1）：第 2 章抉擇三之後，傳送點可以搭灰鷗號去霧雨港；不強迫，也能隨時回前兩章
  E.ch3Open = () => !!(FP.CONFIG.ch3 || (window.localStorage && (() => { try { return localStorage.getItem('fp-ch3') === '1'; } catch (e) { return false; } })()));
  E.canSail = () => E.ch3Open() && !!S.flags.c6_done && !S.wps.includes('camp3');
  const sailRoute = () => S.flags.ch2_warden ? 'ch2_warden' : S.flags.c6_devour ? 'c6_devour' : 'c6_seal';
  E.sail = function () {
    if (!E.canSail()) return false;
    S.wpOpen = false;
    const F = S.flags, route = sailRoute(), A = D.SAIL;
    F.ch3_start = true;
    S.wps.push('camp3');
    S.portal = null;
    beat({ k: 'sail', see: A.see[route], route, kira: F.kira_alive ? 'alive' : F.kira_gone ? 'gone' : '' });
    enterLevel('camp3', 'start');
    A.lines.forEach(t => log(t, 'boss'));
    // 開局三種：看第 2 章抉擇三
    if (route === 'c6_seal' && F.kira_alive) { S.gold += A.kiraGold; log(A.kiraLog.alive + `（+${A.kiraGold} 金幣）`, 'loot'); }
    if (route === 'c6_seal' && F.kira_gone && !F.got_kira_ring) {
      F.got_kira_ring = true;
      const it = makeUnique(D.UNIQUES.find(u => u.id === A.kiraRing), 15); it.unid = false;
      log(A.kiraLog.gone, 'rare');
      if (!addBag(it)) { placeItem(S.p.x, S.p.y, { kind: 'gear', item: it }); log('背包滿了，戒指放在你腳邊。', 'warn'); }
    }
    if (route === 'c6_devour') log('🎭 無面者站在船舷邊，向你欠了欠身。黑市跟著你上了船。', 'sys');
    if (route === 'ch2_warden') log('📜 霧雨港貼出了驅逐令：慈光會說你是瘟疫的化身。森林那頭，有什麼東西在等你。', 'corrupt');
    log('📜 第 3 章「雨港與腐林」開始。灰鷗號的傳送點可以隨時送你回前兩章。', 'sys');
    save(); return true;
  };
  // 前往鏡湖（M11-1）：第 3 章抉擇三之後，灰鷗號的傳送點可以去鏡湖；不強迫，也能隨時回前三章
  E.ch4Open = () => !!(FP.CONFIG.ch4 || (window.localStorage && (() => { try { return localStorage.getItem('fp-ch4') === '1'; } catch (e) { return false; } })()));
  E.canGoLake = () => E.ch4Open() && !!S.flags.c9_done && !S.wps.includes('camp4');
  const lakeRoute = () => S.flags.ch3_warden ? 'ch3_warden' : S.flags.c9_devour ? 'c9_devour' : S.flags.c9_self ? 'c9_self' : 'c9_hold';
  E.goLake = function () {
    if (!E.canGoLake()) return false;
    S.wpOpen = false;
    const F = S.flags, route = lakeRoute(), A = D.LAKE;
    // 會合（M11-2）：灰鷗號上現在有誰，就有誰跟過來；新營地裡標了 follow 的人才會出現
    const ship = D.CAMPS.ship.npcs.filter(n => npcShown(n)).map(n => n.id);
    for (const n of D.CAMPS[ch4CampId()].npcs) if (n.follow && ship.includes(n.id)) F['lake_' + n.id] = true;
    F.ch4_start = true;
    S.p.san = D.SANITY.max;
    S.wps.push('camp4');
    S.portal = null;
    beat({ k: 'lake', see: A.see[route], route });
    enterLevel('camp4', 'start');
    A.lines.forEach(t => log(t, 'boss'));
    // 開局四種：看第 3 章抉擇三（理智、城門營地、跟來的人在 M11-2／M11-5 接上）
    if (route === 'c9_devour') E.addCorruption(A.devourCorr);
    log(A.log[route], route === 'c9_hold' || route === 'c9_self' ? 'sys' : 'corrupt');
    log('📜 第 4 章「倒懸之城」開始。湖岸營地的傳送點可以隨時送你回前三章。', 'sys');
    save(); return true;
  };
  // 前往誓約之巔（M12-1）：第 4 章抉擇三之後，湖岸營地（或城門）的傳送點可以往北走；不強迫，也能隨時回前四章
  E.ch5Open = () => !!(FP.CONFIG.ch5 || (window.localStorage && (() => { try { return localStorage.getItem('fp-ch5') === '1'; } catch (e) { return false; } })()));
  E.canGoSummit = () => E.ch5Open() && !!S.flags.c12_done && !S.wps.includes('camp5');
  const summitRoute = () => S.flags.c12_free ? 'c12_free' : S.flags.ch4_warden ? 'ch4_warden' : S.flags.c12_accept ? 'c12_accept' : 'c12_break';
  E.summitRoute = summitRoute;
  E.goSummit = function () {
    if (!E.canGoSummit()) return false;
    S.wpOpen = false;
    const F = S.flags, route = summitRoute(), A = D.SUMMIT;
    // 最終會合（M12-2）：湖岸營地（或城門）現在有誰，就有誰跟上山；山上營地標了 follow5 的人才會出現
    const keep = S.lv;
    S.lv = Object.assign({}, keep || {}, { campId: ch4CampId() });
    const here = D.CAMPS[ch4CampId()].npcs.filter(n => npcShown(n)).map(n => n.id);
    S.lv = keep;
    for (const n of D.CAMPS[ch5CampId()].npcs) if (n.follow5 && here.includes(n.id)) F['sum_' + n.id] = true;
    F.ch5_start = true;
    S.wps.push('camp5');
    if (route === 'c12_free' && !S.wps.includes('stair1')) S.wps.push('stair1');   // 蘭希知道近路
    S.portal = null;
    beat({ k: 'summit', see: A.see[route], route });
    enterLevel('camp5', 'start');
    A.lines.forEach(t => log(t, 'boss'));
    log(A.log[route], route === 'c12_break' || route === 'c12_free' ? 'sys' : 'corrupt');
    log('📜 第 5 章「誓約之巔」開始。山腳營地的傳送點可以隨時送你回前四章。', 'sys');
    save(); return true;
  };
  E.useWaypoint = function (id) {
    S.wpOpen = false;
    if (!S.wps.includes(id) || id === S.lv.id) return false;
    if (id === 'city' && E.citySealed()) { log('🎯 下城區的傳送點被城衛封住了。重金懸賞在身，只能從枯運河走進城。', 'warn'); return false; }
    enterLevel(id, 'wp');
    log(`✴ 傳送點的光把你送到了${S.lv.area.name}。`, 'sys');
    save(); return true;
  };
  E.closeWaypoint = () => { S.wpOpen = false; };
  function returnThroughPortal() {
    const pt = S.portal; S.portal = null;
    enterLevel(pt.id, { x: pt.x, y: pt.y });
    log(`🌀 你穿過傳送門，回到了${S.lv.area.name}。傳送門在你身後闔上。`, 'sys');
  }
  E.wait = function () { if (S.dead) return false; endTurn(); return true; };
  // 測試用：直接摸到內部函式（遊戲本身不用）
  Object.assign(E, { _pay: pay, _allyMelee: allyMelee, _allyShoot: allyShoot, _monAttackAlly: monAttackAlly, _makeMonster: (t, l, x, y) => makeMonster(t, l, x, y, R()), _damageMon: damageMon, _monAttackOnce: monAttackOnce, _monAct: monAct, _hurtPlayer: hurtPlayer,
    _dist: () => bfsMulti(S.lv, hostilesOf({ faction: 'enemy' }).map(u => [u.x, u.y])) });

  E.pickup = function () {
    if (S.dead) return false;
    const gear = E.itemsAt(S.p.x, S.p.y).filter(f => f.kind === 'gear');
    if (!gear.length) { log('腳下沒有可以撿的東西。'); return true; }
    for (const f of gear) {
      if (!addBag(f.item)) { log('背包滿了。', 'warn'); break; }
      S.lv.items.splice(S.lv.items.indexOf(f), 1);
      log(`撿起 ${E.itemName(f.item)}。`, f.item.rarity === 'normal' ? 'loot' : f.item.rarity);
    }
    save(); return true;
  };

  E.useStairs = function () {
    if (S.dead) return false;
    const lv = S.lv, t = lv.map[S.p.x + S.p.y * lv.w], here = (o) => o && o.x === S.p.x && o.y === S.p.y;
    const go = (id, where, verb) => { enterLevel(id, where); log(`你${verb}${S.lv.area.name}。`, 'sys'); save(); return true; };
    if (t === T.NEXT && lv.area.next) return go(lv.area.next, 'up', '來到了');
    if (t === T.DOWN) {
      const id = here(lv.side) ? lv.area.side : lv.area.down;
      if (id) return go(id, 'up', '進入了');
    }
    if (t === T.UP && lv.area.up) {
      const ta = D.AREAS[lv.area.up];
      return go(lv.area.up, ta.side === lv.id ? 'side' : ta.next === lv.id ? 'next' : 'down', '回到了');
    }
    log('這裡沒有樓梯。'); return true;
  };

  // ---------- 技能 ----------
  function pay(sk) {
    S.p.mp -= sk.mp;
    if (sk.elem === 'fire') { const m = vowBoss('mage'); if (m) vowBreak(m); }
    if (sk.corr != null && vowOn('fall')) vowBroke();   // 誓言「不墮」   // 灰燼術士違背「不讓火離開手」
    if (sk.hp) { S.p.hp -= sk.hp; fx({ k: 'float', x: S.p.x, y: S.p.y, t: '-' + sk.hp, c: 'dark' }); }
    if (sk.corrUse) { S.p.corrAcc = (S.p.corrAcc || 0) + sk.corrUse; if (S.p.corrAcc >= 1) { const n = Math.floor(S.p.corrAcc); S.p.corrAcc -= n; E.addCorruption(n); } }
    if (sk.cd) S.p.cd[sk.id] = sk.cd + 1;   // +1：本回合結束時就會先扣一次
  }
  E.skillRange = function (id) {
    const sk = D.SKILLS[id];
    if (id === 'blink') return sk.v(slx(id)).range;
    if (sk.bow || sk.mark) return E.bowRange() || 5;
    return sk.range || 1;
  };

  E.skill = function (id) {
    if (S.dead || !id) return false;
    if (S.p.status.panic) { log('你慌得連咒文都想不起來。（恐慌中不能放技能）', 'warn'); return false; }
    if (S.mode !== 'target' && dazed()) return true;
    const sk = D.SKILLS[id], L = slx(id);
    if (!sk || !L) return false;
    if (S.mode === 'target' && S.pending === id) { S.mode = 'normal'; S.pending = null; log('取消技能。'); return true; }
    if (sk.type === 'passive') { log(`${sk.name}是被動技能，學了就會生效。`); return true; }
    if (sk.type === 'aura') {
      S.p.aura = S.p.aura === id ? null : id; recalc();
      log(S.p.aura ? `開啟${sk.name}。` : `關閉${sk.name}。`, 'skill');
      save(); return true;
    }
    if (sk.bow && !S.st.bow) { log(`${sk.name}要拿弓才能用。`, 'warn'); return true; }
    if (S.p.cd[id]) { log(`${sk.name}冷卻中（還要 ${S.p.cd[id]} 回合）。`, 'warn'); return true; }
    if (S.p.mp < sk.mp) { log(`法力不足（${sk.name} 需要 ${sk.mp}）。`, 'warn'); return true; }
    if (sk.hp && S.p.hp <= sk.hp) { log(`生命不足（${sk.name} 要用 ${sk.hp} 點生命）。`, 'warn'); return true; }
    if (sk.type === 'self') return castSelf(sk, L);
    S.mode = 'target'; S.pending = id;
    log(sk.type === 'dir' ? `${sk.name}：請選擇方向或點相鄰的敵人。` :
        sk.type === 'proj' ? `${sk.name}：請點選目標，或按方向發射。` :
        `${sk.name}：請點選位置（射程 ${E.skillRange(id)}）。`, 'sys');
    return true;
  };
  E.cancelTarget = () => { S.mode = 'normal'; S.pending = null; };

  function castSelf(sk, L) {
    const p = S.p, lv = S.lv, v = sk.v ? sk.v(L) : {};
    if (sk.id === 'whirl') {
      const targets = DIR8.map(([dx, dy]) => monAt(lv, p.x + dx, p.y + dy)).filter(Boolean);
      if (!targets.length) { log('周圍沒有敵人。'); return true; }
      pay(sk);
      fx({ k: 'spin' });
      fx({ k: 'area', cells: DIR8.map(([dx, dy]) => [p.x + dx, p.y + dy]), c: 'phys' });
      log(`🌀 旋斬命中 ${targets.length} 個敵人！`, 'skill');
      for (const m of targets) attackMon(m, v.mult, { noLunge: true, quiet: true });
    } else if (sk.id === 'mend') {
      pay(sk);
      const before = p.hp; p.hp = Math.min(S.st.maxhp, p.hp + Math.round(S.st.maxhp * v.pct / 100 * oathMult()));
      delete p.status.slow; delete p.status.burn;
      fx({ k: 'area', cells: [[p.x, p.y]], c: 'heal' });
      fx({ k: 'float', x: p.x, y: p.y, t: '+' + (p.hp - before), c: 'heal' });
      log(`✨ 聖光落下，恢復 ${p.hp - before} 點生命。`, 'heal');
    } else if (sk.id === 'aegis') {
      pay(sk);
      p.buffs.aegis = { t: v.turns + 1, red: Math.round(v.red * oathMult()) };
      fx({ k: 'area', cells: [[p.x, p.y]], c: 'holy' });
      log(`🔰 誓約之盾展開（${v.turns} 回合，減傷 ${p.buffs.aegis.red}%）。`, 'skill');
    } else if (sk.id === 'frostarmor') {
      pay(sk);
      p.buffs.frost = { t: v.turns + 1, def: v.def };
      recalc();
      fx({ k: 'area', cells: [[p.x, p.y]], c: 'cold' });
      log(`🧊 霜甲覆蓋全身（防禦 +${v.def}，${v.turns} 回合）。`, 'skill');
    } else if (sk.id === 'nova') {
      pay(sk);
      const cells = DIR8.map(([dx, dy]) => [p.x + dx, p.y + dy]);
      fx({ k: 'area', cells, c: 'cold', ring: true });
      let hit = 0;
      for (const [x, y] of cells) { const m = monAt(lv, x, y); if (m) { hit++; spellHit(m, v.lo, v.hi, 'cold', { freeze: v.freeze }); } }
      log(`💠 冰環爆開${hit ? '，凍住 ' + hit + ' 個敵人' : ''}。`, 'skill');
    } else if (sk.id === 'avatar') {
      pay(sk);
      p.buffs.avatar = { t: v.turns + 1, dmg: v.dmg, ls: v.ls };
      recalc();
      fx({ k: 'area', cells: [[p.x, p.y]], c: 'dark' }); fx({ k: 'shake' });
      log(`😈 你放任黑暗吞沒自己。（${v.turns} 回合內傷害 +${v.dmg}%、生命竊取 +${v.ls}%）`, 'corrupt');
    } else if (sk.id === 'fiend') {
      const spot = DIR8.map(([dx, dy]) => [p.x + dx, p.y + dy]).find(([x, y]) => passable(lv, x, y) && !unitAt(x, y) && !monAt(lv, x, y));
      if (!spot) { log('旁邊沒有空位可以召喚。', 'warn'); return true; }
      pay(sk);
      S.allies.filter(a => a.kind === 'summon' && !a.crow).forEach(a => { S.allies = S.allies.filter(x => x !== a); fx({ k: 'die', uid: a.uid }); });
      const a = { uid: uid++, kind: 'summon', faction: 'player', ctrl: 'ai', name: '深淵爪牙', ch: '👾', lvl: p.lvl,
        hp: v.hp, maxhp: v.hp, dmin: v.lo, dmax: v.hi, def: 10 + p.lvl * 4, res: 20, ls: 10, range: 1, mode: 'follow',
        status: {}, buffs: {}, cd: {}, skills: {}, temp: v.turns, x: spot[0], y: spot[1] };
      S.allies.push(a);
      fx({ k: 'area', cells: [spot], c: 'dark' });
      log(`👾 地面裂開，一隻深淵爪牙爬了出來（${v.turns} 回合）。`, 'corrupt');
    } else if (sk.id === 'crow') {
      const spot = DIR8.map(([dx, dy]) => [p.x + dx, p.y + dy]).find(([x, y]) => passable(lv, x, y) && !unitAt(x, y) && !monAt(lv, x, y));
      if (!spot) { log('旁邊沒有空位。', 'warn'); return true; }
      pay(sk);
      S.allies.filter(a => a.crow).forEach(a => { S.allies = S.allies.filter(x => x !== a); fx({ k: 'die', uid: a.uid }); });
      const a = { uid: uid++, kind: 'summon', crow: true, faction: 'player', ctrl: 'ai', name: '灰鴉', ch: '🐦', lvl: p.lvl,
        hp: v.hp, maxhp: v.hp, dmin: v.lo, dmax: v.hi, def: 15 + p.lvl * 5, res: 30, range: 1, mode: 'follow', slowHit: true,
        status: {}, buffs: {}, cd: {}, skills: {}, temp: v.turns, x: spot[0], y: spot[1] };
      S.allies.push(a);
      fx({ k: 'area', cells: [spot], c: 'phys' });
      log(`🐦 一隻灰鴉落在你肩上（${v.turns} 回合）。周圍亮了一點。`, 'skill');
    } else if (sk.id === 'glacier') {
      pay(sk);
      const cells = [];
      for (let y = p.y - v.r; y <= p.y + v.r; y++) for (let x = p.x - v.r; x <= p.x + v.r; x++) {
        if ((x - p.x) ** 2 + (y - p.y) ** 2 <= v.r * v.r + 1 && visible(x, y) && S.lv.map[x + y * lv.w] !== T.WALL) cells.push([x, y]);
      }
      fx({ k: 'area', cells, c: 'cold', ring: true });
      fx({ k: 'shake' });
      let hit = 0;
      for (const [x, y] of cells) { const m = monAt(lv, x, y); if (m) { hit++; spellHit(m, v.lo, v.hi, 'cold', { freeze: 2, big: true, delay: 120 }); } }
      log(`🌨️ 冰封之域！${hit} 個敵人被凍結。`, 'skill');
    }
    endTurn();
    return true;
  }

  // 用方向鍵施放
  E.castDir = function (dx, dy) {
    const id = S.pending, sk = D.SKILLS[id], p = S.p;
    if (!sk) { E.cancelTarget(); return true; }
    if (sk.type === 'dir') { E.cancelTarget(); return castDirSkill(sk, slx(id), dx, dy); }
    const range = E.skillRange(id);
    if (sk.type === 'proj') return E.castAt(p.x + dx * range, p.y + dy * range);
    // 指定格：沿方向找最遠的合法格
    let best = null;
    for (let i = 1; i <= range; i++) {
      const x = p.x + dx * i, y = p.y + dy * i;
      if (!inside(S.lv, x, y)) break;
      if (validTile(sk, x, y, true)) best = [x, y];
    }
    if (!best) { log('那個方向沒有可以施放的位置。', 'warn'); return true; }
    return E.castAt(best[0], best[1]);
  };

  function validTile(sk, x, y, quiet) {
    const p = S.p, lv = S.lv;
    const range = E.skillRange(sk.id);
    const why = !visible(x, y) ? '看不到那裡。' :
      cheb(p.x, p.y, x, y) > range ? `超出射程（${range} 格）。` :
      lv.map[x + y * lv.w] === T.WALL ? '那裡是牆。' :
      sk.id === 'blink' && unitAt(x, y) ? '那裡不是空地。' :
      sk.id === 'corpseblast' && !(lv.corpses || []).some(c => c.x === x && c.y === y) ? '那裡沒有屍體。' :
      sk.id === 'trap' && (!passable(lv, x, y) || unitAt(x, y) || monAt(lv, x, y) || (lv.traps || []).some(t => t.x === x && t.y === y)) ? '那裡放不了陷阱。' :
      sk.id === 'mark' && !monAt(lv, x, y) ? '要點一個敵人。' :
      sk.id === 'rain' && !los(lv, p.x, p.y, x, y) ? '射不到那裡。' : '';
    if (why && !quiet) log(why, 'warn');
    return !why;
  }

  // 點地圖施放
  E.castAt = function (x, y) {
    const id = S.pending, sk = D.SKILLS[id], p = S.p, lv = S.lv;
    if (!sk) { E.cancelTarget(); return true; }
    const L = slx(id), v = sk.v ? sk.v(L) : {};
    if (sk.type === 'dir') {
      const dx = x - p.x, dy = y - p.y, adx = Math.abs(dx), ady = Math.abs(dy);
      if (!dx && !dy) return true;
      if (sk.id === 'charge' && !(dx === 0 || dy === 0 || adx === ady)) { log('突進只能朝直線或斜線方向。', 'warn'); return true; }
      if ((sk.id === 'bash' || sk.id === 'blades') && Math.max(adx, ady) !== 1) { log(`${sk.name}只能打相鄰的敵人。`, 'warn'); return true; }
      if (sk.id === 'roll' && !(dx === 0 || dy === 0 || adx === ady)) { log('翻滾只能朝直線或斜線方向。', 'warn'); return true; }
      if (sk.id === 'rift' && !(dx === 0 || dy === 0 || adx === ady)) { log('裂地斬只能朝直線或斜線方向。', 'warn'); return true; }
      E.cancelTarget();
      return castDirSkill(sk, L, sgn(dx), sgn(dy));
    }
    if (sk.type === 'proj' && sk.bow) return castBow(sk, v, x, y);
    if (sk.type === 'proj') {
      if (x === p.x && y === p.y) return true;
      const tr = trace(x, y, sk.range);
      if (!tr || !tr.path.length) { log('那個方向被擋住了。', 'warn'); return true; }
      E.cancelTarget(); pay(sk);
      const dur = tr.path.length * 45;
      fx({ k: 'proj', x0: p.x, y0: p.y, x1: tr.end[0], y1: tr.end[1], ch: sk.id === 'icebolt' ? '❄️' : sk.id === 'rot' ? '🦠' : '🔥', ms: dur });
      if (sk.id === 'blaze') {
        const cells = [];
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (passable(lv, tr.end[0] + dx, tr.end[1] + dy)) cells.push([tr.end[0] + dx, tr.end[1] + dy]);
        fx({ k: 'area', cells, c: 'fire', delay: dur });
        let hit = 0;
        for (const [cx, cy] of cells) { const m = monAt(lv, cx, cy); if (m) { hit++; spellHit(m, v.lo, v.hi, 'fire', { delay: dur }); } }
        log(`💥 爆炎${hit ? '炸中 ' + hit + ' 個敵人' : '炸了個空'}。`, 'skill');
      } else if (sk.id === 'rot' && tr.mon) {
        fx({ k: 'area', cells: [tr.end], c: 'dark', delay: dur });
        const m = tr.mon;
        if (!spellHit(m, v.lo, v.hi, 'dark', { quiet: false, delay: dur })) { m.status.rot = v.turns + 1; }
      } else if (tr.mon) {
        fx({ k: 'area', cells: [tr.end], c: sk.elem, delay: dur });
        spellHit(tr.mon, v.lo, v.hi, sk.elem, { slow: sk.id === 'icebolt' ? 2 : 0, quiet: false, delay: dur });
      } else log(`${sk.name}沒有打中任何東西。`, 'miss');
      endTurn(); return true;
    }
    if (sk.type === 'tile') {
      if (!validTile(sk, x, y)) return true;
      E.cancelTarget(); pay(sk);
      if (sk.id === 'firewall') {
        let dx = sgn(x - p.x), dy = sgn(y - p.y);
        if (!dx && !dy) dx = 1;
        const px = dx && dy ? dx : -dy, py = dx && dy ? -dy : dx;   // 垂直方向
        const mult = S.st.spell * (1 + S.st.firePct / 100);
        for (const k of [-1, 0, 1]) {
          const gx = x + px * k, gy = y + py * k;
          if (!passable(lv, gx, gy)) continue;
          lv.ground = lv.ground.filter(g => !(g.x === gx && g.y === gy));
          lv.ground.push({ x: gx, y: gy, kind: 'fire', t: v.turns, lo: Math.round(v.lo * mult), hi: Math.round(v.hi * mult) });
        }
        log('🧱 灰燼之牆燃起。', 'skill');
      } else if (sk.id === 'meteor') {
        const mult = S.st.spell * (1 + S.st.firePct / 100);
        lv.pend.push({ x, y, land: S.turn + 2, lo: Math.round(v.lo * mult), hi: Math.round(v.hi * mult) });
        log('☄️ 天空裂開一道火光……隕火將在下一回合落下。', 'skill');
      } else if (sk.id === 'corpseblast') {
        const c = lv.corpses.find(c => c.x === x && c.y === y);
        lv.corpses = lv.corpses.filter(o => o !== c);
        const cells = [];
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (passable(lv, x + dx, y + dy) || (!dx && !dy)) cells.push([x + dx, y + dy]);
        fx({ k: 'area', cells, c: 'dark' }); fx({ k: 'shake' });
        const n = Math.round(c.hp * v.pct / 100);
        let hit = 0;
        for (const [cx, cy] of cells) { const m = monAt(lv, cx, cy); if (m && m.faction !== 'neutral') { hit++; spellHit(m, Math.round(n * 0.8), n, 'dark', { flat: true, delay: 60 }); } }
        log(`🦴 屍體炸開${hit ? '，波及 ' + hit + ' 個敵人' : ''}。`, 'corrupt');
      } else if (sk.id === 'trap') {
        lv.traps = lv.traps || [];
        lv.traps.push({ x, y, lo: v.lo, hi: v.hi, root: v.root });
        while (lv.traps.length > v.max) lv.traps.shift();
        fx({ k: 'area', cells: [[x, y]], c: 'phys' });
        log('🪤 你埋下一個捕獸夾。', 'skill');
      } else if (sk.id === 'mark') {
        const m = monAt(lv, x, y);
        arrow(x, y, { ch: '🔖' });
        m.status.mark = { t: v.turns + 1, pct: v.pct, mana: v.mana }; m.awake = true; S.target = m;
        log(`🔖 ${m.name}被標上了獵殺標記（受到的傷害 +${v.pct}%）。`, 'skill');
      } else if (sk.id === 'rain') {
        lv.rain = lv.rain || [];
        lv.rain.push({ x, y, t: v.turns, mult: v.mult });
        arrow(x, y, { ch: '🌧️' });
        log('🌧️ 你朝天空連射，箭雨即將落下。', 'skill');
      } else if (sk.id === 'blink') {
        fx({ k: 'trail', cells: [[p.x, p.y]], c: 'cold' });
        p.x = x; p.y = y;
        fx({ k: 'blink' });
        fx({ k: 'area', cells: [[x, y]], c: 'cold' });
        autoPickup();
        log('✴️ 你化作冰晶閃現。', 'skill');
      }
      endTurn(); return true;
    }
    return true;
  };

  // 弓術系的投射技能
  function castBow(sk, v, x, y) {
    const p = S.p, lv = S.lv, R0 = E.bowRange();
    if (x === p.x && y === p.y) return true;
    if (sk.id === 'multishot') {
      const a0 = Math.atan2(y - p.y, x - p.x), hits = new Set();
      E.cancelTarget(); pay(sk);
      let hit = 0;
      for (let i = 0; i < v.n; i++) {
        const a = a0 + (i - (v.n - 1) / 2) * 0.26;
        const tr = trace(p.x + Math.round(Math.cos(a) * 20), p.y + Math.round(Math.sin(a) * 20), R0);
        if (!tr || !tr.path.length) continue;
        const d = arrow(tr.end[0], tr.end[1], { delay: i * 30 });
        if (tr.mon && !hits.has(tr.mon)) { hits.add(tr.mon); hit++; attackMon(tr.mon, v.mult * closeMult(tr.mon), { noLunge: true, quiet: true, delay: d + i * 30 }); }
      }
      log(`🪶 多重箭${hit ? '射中 ' + hit + ' 個敵人' : '沒有射中'}。`, 'skill');
      endTurn(); return true;
    }
    if (sk.id === 'pierce') {
      const ddx = x - p.x, ddy = y - p.y, k = v.len / Math.max(Math.abs(ddx), Math.abs(ddy));
      const cells = [];
      for (const [cx, cy] of line(p.x, p.y, p.x + Math.round(ddx * k), p.y + Math.round(ddy * k))) { if (!passable(lv, cx, cy) && !monAt(lv, cx, cy)) break; cells.push([cx, cy]); if (cells.length >= v.len) break; }
      if (!cells.length) { log('那個方向被擋住了。', 'warn'); return true; }
      E.cancelTarget(); pay(sk);
      const end = cells[cells.length - 1], d = arrow(end[0], end[1], { pierce: true });
      let hit = 0;
      cells.forEach((c, i) => { const m = monAt(lv, c[0], c[1]); if (m) { hit++; attackMon(m, v.mult * closeMult(m), { noLunge: true, quiet: true, arBonus: 30, delay: Math.round(d * (i + 1) / cells.length) }); } });
      log(`➶ 穿透箭${hit ? '貫穿 ' + hit + ' 個敵人' : '射進了黑暗'}。`, 'skill');
      endTurn(); return true;
    }
    const tr = trace(x, y, R0);
    if (!tr || !tr.path.length) { log('那個方向被擋住了。', 'warn'); return true; }
    E.cancelTarget(); pay(sk);
    const d = arrow(tr.end[0], tr.end[1], sk.id === 'ember' ? { ch: '🔥' } : null);
    if (sk.id === 'aimed') {
      if (tr.mon) attackMon(tr.mon, v.mult * closeMult(tr.mon), { noLunge: true, arBonus: v.ar, delay: d, verb: '🎯 瞄準射擊命中', big: true });
      else log('箭沒有射中任何東西。', 'miss');
    } else if (sk.id === 'ember') {
      if (tr.mon) attackMon(tr.mon, v.mult * closeMult(tr.mon), { noLunge: true, delay: d, quiet: true });
      const cells = [];
      for (let yy = -1; yy <= 1; yy++) for (let xx = -1; xx <= 1; xx++) if (passable(lv, tr.end[0] + xx, tr.end[1] + yy) || monAt(lv, tr.end[0] + xx, tr.end[1] + yy)) cells.push([tr.end[0] + xx, tr.end[1] + yy]);
      fx({ k: 'area', cells, c: 'fire', delay: d });
      const mm = S.st.mult; let hit = 0;
      for (const [cx, cy] of cells) { const m = monAt(lv, cx, cy); if (m) { hit++; spellHit(m, Math.round(v.lo * mm), Math.round(v.hi * mm), 'fire', { flat: true, burn: true, delay: d + 40 }); } }
      log(`🔥 燼羽箭爆燃${hit ? '，燒到 ' + hit + ' 個敵人' : ''}。`, 'skill');
    }
    endTurn(); return true;
  }

  function castDirSkill(sk, L, dx, dy) {
    const p = S.p, lv = S.lv, v = sk.v(L);
    if (sk.id === 'roll') {
      const trail = []; let steps = 0;
      while (steps < v.steps) {
        const nx = p.x + dx, ny = p.y + dy;
        if (!passable(lv, nx, ny) || unitAt(nx, ny) || monAt(lv, nx, ny)) break;
        trail.push([p.x, p.y]); p.x = nx; p.y = ny; steps++;
      }
      if (!steps) { log('那個方向滾不過去。'); return true; }
      pay(sk);
      fx({ k: 'trail', cells: trail, c: 'phys' });
      log(`🤸 你翻滾了 ${steps} 格。`, 'skill');
      autoPickup(); endTurn(); return true;
    }
    if (sk.id === 'bash') {
      const m = monAt(lv, p.x + dx, p.y + dy);
      if (!m) { log('那個方向沒有敵人。'); return true; }
      pay(sk);
      fx({ k: 'area', cells: [[m.x, m.y]], c: 'phys', delay: 80 });
      attackMon(m, v.mult, { arBonus: v.ar, verb: '💥 重擊命中', big: true });
    } else if (sk.id === 'charge') {
      let steps = 0, hit = null; const trail = [];
      while (steps < v.steps) {
        const nx = p.x + dx, ny = p.y + dy, m = monAt(lv, nx, ny);
        if (m) { hit = m; break; }
        if (!passable(lv, nx, ny) || unitAt(nx, ny)) break;
        trail.push([p.x, p.y]); p.x = nx; p.y = ny; steps++;
      }
      if (!steps && !hit) { log('那個方向衝不過去。'); return true; }
      pay(sk);
      if (trail.length) fx({ k: 'trail', cells: trail, c: 'phys' });
      log(`⚡ 你突進了 ${steps} 格！`, 'skill');
      if (hit) attackMon(hit, v.mult, { stun: 1, verb: '⚡ 突進撞上', delay: 100, big: true });
      autoPickup();
    } else if (sk.id === 'rift') {
      const cells = [];
      for (let i = 1; i <= v.len; i++) { const x = p.x + dx * i, y = p.y + dy * i; if (!passable(lv, x, y)) break; cells.push([x, y]); }
      if (!cells.length) { log('前方是牆。'); return true; }
      pay(sk);
      fx({ k: 'lunge', who: 'p', dx, dy });
      cells.forEach((c, i) => fx({ k: 'area', cells: [c], c: 'phys', delay: i * 50, slash: true }));
      let hit = 0;
      cells.forEach((c, i) => { const m = monAt(lv, c[0], c[1]); if (m) { hit++; attackMon(m, v.mult, { noLunge: true, arBonus: 30, quiet: true, delay: i * 50 }); } });
      log(`🗡️ 裂地斬${hit ? '貫穿 ' + hit + ' 個敵人' : '劈開了地面'}。`, 'skill');
    } else if (sk.id === 'blades') {
      const m = monAt(lv, p.x + dx, p.y + dy);
      if (!m) { log('那個方向沒有敵人。'); return true; }
      pay(sk);
      log(`⚔️ 千刃！連擊 ${v.hits} 次。`, 'skill');
      for (let i = 0; i < v.hits; i++) {
        if (m.hp <= 0) break;
        attackMon(m, v.mult, { quiet: true, delay: i * 120, big: i === v.hits - 1 });
      }
      fx({ k: 'shake', delay: (v.hits - 1) * 120 });
    }
    endTurn();
    return true;
  }

  // ---------- 成長：配點、學技能、技能欄、洗點 ----------
  E.allocAttr = function (k) {
    const p = S.p;
    if (p.attrPts <= 0) return false;
    p.attrPts--; p.alloc[k]++;
    const oh = S.st.maxhp, om = S.st.maxmp;
    recalc();
    p.hp += S.st.maxhp - oh; p.mp += S.st.maxmp - om;
    save(); return true;
  };
  E.canLearn = function (id) {
    const p = S.p, sk = D.SKILLS[id];
    if (!sk) return '沒有這個技能';
    if (sk.tree === 'fallen') {
      if (!E.fallenUnlocked()) return '墮落系尚未解鎖';
      if (sl(id) >= D.SKILL_MAX) return '已達最高等級';
      if (CG.stage(p.corr) < sk.corr) return `需要腐化「${D.CORRUPTION.stages[sk.corr]}」`;
    } else {
      if (!D.CLASSES[p.cls].trees.includes(sk.tree)) return '不是你的職業技能';
      if (sl(id) >= D.SKILL_MAX) return '已達最高等級';
      if (p.lvl < D.TIER_LVL[sk.tier - 1]) return `需要角色等級 ${D.TIER_LVL[sk.tier - 1]}`;
    }
    const miss = sk.req.filter(r => !sl(r));
    if (miss.length) return '需要先學：' + miss.map(r => D.SKILLS[r].name).join('、');
    if (p.skillPts <= 0) return '沒有技能點';
    return '';
  };
  E.fallenUnlocked = () => D.FALLEN_TREE.unlockFlags.some(f => S.flags[f]);
  E.unlockFallenTree = function () {
    const n = E.matCount('shard'), need = D.FALLEN_TREE.shardPrice;
    if (E.fallenUnlocked()) return false;
    if (n < need) { log(`腐化結晶不夠（要 ${need} 顆）。`, 'warn'); return false; }
    const b = S.p.bag.find(x => x.kind === 'mat' && x.id === 'shard');
    b.n -= need; if (b.n <= 0) S.p.bag.splice(S.p.bag.indexOf(b), 1);
    S.flags.fallen_tree = true;
    log('無面者把一枚黑色的種子按進你的胸口。墮落系技能解鎖了。', 'corrupt');
    save(); return true;
  };
  E.learn = function (id) {
    if (E.canLearn(id)) return false;
    const p = S.p, sk = D.SKILLS[id];
    const first = !sl(id);
    p.skills[id] = sl(id) + 1; p.skillPts--;
    recalc();
    if (first && sk.type !== 'passive' && !p.hotbar.includes(id)) {
      const i = p.hotbar.indexOf(null); if (i >= 0) p.hotbar[i] = id;
    }
    log(`${sk.name} 提升到 ${sl(id)} 級。`, 'lvl');
    save(); return true;
  };
  E.setHotbar = function (slot, id) {
    const p = S.p;
    if (!id) { p.hotbar[slot] = null; save(); return true; }
    const old = p.hotbar.indexOf(id);
    if (old >= 0) p.hotbar[old] = p.hotbar[slot];
    p.hotbar[slot] = id;
    save(); return true;
  };
  E.respecCost = () => S.p.lvl * 50 * (S.p.respecs + 1);
  E.respec = function () {
    const p = S.p, cost = E.respecCost();
    if (!E.inCamp()) { log('洗點要回營地找奧菈婆婆。', 'warn'); return false; }
    if (S.gold < cost) { log(`金幣不足，洗點需要 ${cost}。`, 'warn'); return false; }
    S.gold -= cost; p.respecs++;
    p.alloc = { str: 0, dex: 0, vit: 0, ene: 0 };
    p.attrPts = 5 * (p.lvl - 1) + (p.bonusAttr || 0); p.skillPts = 1 + (p.lvl - 1) + (p.bonusSkill || 0);
    p.skills = {}; p.hotbar = new Array(D.HOTBAR).fill(null); p.aura = null; p.cd = {}; p.buffs = {};
    recalc();
    log(`你花了 ${cost} 金幣重新分配所有點數。`, 'sys');
    save(); return true;
  };
  // 測試用：直接升級、給金幣
  E.debugLevels = function (n) {
    if (!FP.CONFIG.debug.levelUp) return false;
    for (let i = 0; i < n && S.p.lvl < D.MAX_LVL; i++) gainXp(D.xpNeed(S.p.lvl) - S.p.xp);
    S.gold += 500 * n;
    S.p.cheat = 1;   // 用過測試按鈕的角色不上排行榜
    S.p.hp = S.st.maxhp; S.p.mp = S.st.maxmp;
    log(`（測試）升到 ${S.p.lvl} 級，金幣 +${500 * n}。`, 'sys');
    save(); return true;
  };

  // ---------- 背包 ----------
  E.usePotion = function (i) {
    if (S.dead) return false;
    const it = S.p.belt[i];
    if (!it) return false;
    const pd = D.POTIONS[it.type];
    const pk = Math.max(0.1, 1 + S.st.potPct / 100);
    if (pd.amber) {
      if (S.p.buffs.thirst) { log(`你的喉嚨還在燒。乾渴還有 ${S.p.buffs.thirst.t} 回合，現在喝不下去。`, 'warn'); return false; }
      if (S.p.buffs.amber) { log('黑琥珀的效果還在。', 'warn'); return false; }
      const deep = CG.stage(S.p.corr) >= D.AMBER.deepStage;
      S.p.buffs.amber = { t: D.AMBER.turns + 1 };
      log(deep ? '你咬開瓶塞一口灌下。黑色的甜味直衝腦門——你身體裡的東西在歡呼。' : '你喝下黑琥珀。世界一下子變慢了，你的手變得很穩、很快。', 'corrupt');
      fx({ k: 'float', x: S.p.x, y: S.p.y, t: '黑琥珀', c: 'corrupt' });
      E.addCorruption(D.AMBER.corr); recalc();
    }
    if (pd.herb) {
      if (!S.p.plague) { log('你身上沒有疫病，草藥留著吧。', 'warn'); return false; }
      E.addPlague(-1); log(`你嚼下草藥，苦味衝上鼻子。疫病退了一層${S.p.plague ? `（還剩 ${S.p.plague} 層）` : '，全好了'}。`, 'heal');
    }
    if (pd.holy) {
      const had = S.p.plague || 0; S.p.plague = 0;
      S.p.buffs.holy = { t: D.PLAGUE.holyTurns + 1 }; recalc();
      log(had ? '你喝下聖水。燒了好幾天的熱一下子退了，全身輕得像要飄起來——好平靜。' : '你喝下聖水。什麼病都沒有，但那種平靜還是灌滿了全身。', 'heal');
      fx({ k: 'float', x: S.p.x, y: S.p.y, t: '聖水', c: 'heal' });
      E.addCorruption(D.PLAGUE.holyCorr); E.addRoot(1);
    }
    if (pd.cure) {
      const before = S.p.corr.v; E.addCorruption(-pd.cure);
      log(S.p.corr.v < before ? '麥琳的解藥苦得要命。體內那股黑色的東西退了一點。' : '你喝下解藥，但它碰不到你已經刻進骨頭裡的那部分。', 'heal');
    }
    if (pd.calm) {
      if (!sanOn()) { log('你點起安神香。味道很好聞，但你現在不需要它。', 'warn'); return false; }
      if (S.p.san >= E.sanMax()) { log('你的心很靜，安神香留著吧。', 'warn'); return false; }
      const d = addSanity(pd.calm); log(`你點起安神香，深吸一口。腦子裡的雜音退了下去（理智 +${Math.round(d)}）。`, 'heal');
      fx({ k: 'float', x: S.p.x, y: S.p.y, t: '理智+' + Math.round(d), c: 'heal' });
    }
    if (pd.ward) {
      S.p.buffs.ward = { t: pd.ward + 1 };
      log(D.HOLY.log.ward, 'heal'); fx({ k: 'float', x: S.p.x, y: S.p.y, t: '淨化護符', c: 'holy' });
      for (const L of Object.values(S.levels)) cityFaction(L);
    }
    if (pd.heal) { const b = S.p.hp; S.p.hp = Math.min(S.st.maxhp, S.p.hp + Math.round(pd.heal * pk)); log(`你喝下${it.name}，恢復 ${S.p.hp - b} 點生命。`, 'heal'); fx({ k: 'float', x: S.p.x, y: S.p.y, t: '+' + (S.p.hp - b), c: 'heal' }); }
    if (pd.mana) { const b = S.p.mp; S.p.mp = Math.min(S.st.maxmp, S.p.mp + Math.round(pd.mana * pk)); log(`你喝下${it.name}，恢復 ${S.p.mp - b} 點法力。`, 'heal'); fx({ k: 'float', x: S.p.x, y: S.p.y, t: '+' + (S.p.mp - b), c: 'mana' }); }
    if (vowOn('drink')) vowBroke();   // 誓言「不飲」
    S.p.belt[i] = null;
    const refill = S.p.bag.findIndex(b => b.kind === 'pot' && b.type === it.type);
    if (refill >= 0) S.p.belt[i] = S.p.bag.splice(refill, 1)[0];
    endTurn(); return true;
  };
  E.equip = function (bagIdx) {
    const p = S.p, it = p.bag[bagIdx];
    if (!it || it.kind !== 'gear') return false;
    if (it.unid) { log('未鑑定的物品不能裝備。', 'warn'); return true; }
    const nd = D.BASES[it.base] && D.BASES[it.base].needDex;
    if (nd && S.st.dex < nd) { log(`${E.itemName(it)}需要 ${nd} 點敏捷才拉得開（你現在 ${S.st.dex}）。`, 'warn'); return true; }
    let slot = it.slot;
    if (slot === 'ring') slot = !p.equip.ring1 ? 'ring1' : !p.equip.ring2 ? 'ring2' : 'ring1';
    p.bag.splice(bagIdx, 1);
    if (p.equip[slot]) addBag(p.equip[slot]);
    p.equip[slot] = it;
    recalc(); log(`裝備了 ${it.name}。`, 'loot');
    if (it.corrupt) log('⛧ 暗紅的紋路爬上你的皮膚。穿著它會慢慢累積腐化。', 'corrupt');
    save(); return true;
  };
  E.identify = function (bagIdx) {
    const it = S.p.bag[bagIdx];
    if (!it || !it.unid) return false;
    if (!useMat('scroll_id')) { log('沒有鑑定卷軸。', 'warn'); return true; }
    delete it.unid;
    log(`鑑定結果：${it.name}（${D.RARITY[it.rarity].name}）。`, it.rarity);
    if (it.corrupt) log('⛧ 這是暗紅裝。穿上它會慢慢累積腐化。', 'corrupt');
    save(); return true;
  };
  E.unequip = function (slot) {
    const p = S.p, it = p.equip[slot];
    if (!it) return false;
    if (p.bag.length >= BAG_MAX) { log('背包滿了。', 'warn'); return true; }
    delete p.equip[slot]; addBag(it); recalc();
    log(`卸下了 ${it.name}。`); save(); return true;
  };
  E.drop = function (bagIdx) {
    const it = S.p.bag.splice(bagIdx, 1)[0];
    if (!it) return false;
    S.lv.items.push({ x: S.p.x, y: S.p.y, kind: it.kind, item: it });
    log(`丟下了 ${E.itemName(it)}。`); save(); return true;
  };

  // ---------- 城鎮（M3 暫用選單） ----------
  E.itemValue = function (it) {
    if (it.kind === 'mat') return D.MATS[it.id].price;
    if (it.kind === 'pot') return it.type === 'amber' ? 120 : it.type === 'cure' ? 60 : 25;
    const b = D.BASES[it.base];
    let v = 10 + 8 * it.ilvl + (b.dmg ? (b.dmg[0] + b.dmg[1]) * 3 : 0) + (it.def || 0) * 3;
    v += Object.keys(it.mods || {}).length * 20;
    return Math.round(v * (D.RARITY_VALUE[it.rarity] || 1));
  };
  E.sellPrice = it => it.kind === 'mat' ? Math.round(E.itemValue(it) * 0.5) * it.n
    : Math.max(1, Math.round(E.itemValue(it) * (it.unid ? D.TOWN.unidSellRatio : D.TOWN.sellRatio)));

  function refreshShop() {
    const p = S.p, ilvl = Math.min(p.deep || 1, 3) + 1;
    p.shop = [];
    const n = R().int(D.TOWN.gearCount[0], D.TOWN.gearCount[1]);
    for (let i = 0; i < n; i++) {
      const it = randomGear(ilvl, R()() < D.TOWN.magicChance ? 'magic' : 'normal');
      delete it.unid;
      it.price = Math.round(E.itemValue(it) * 1.2 * E.shopMul());
      p.shop.push(it);
    }
  }
  E.useTownPortal = function () {
    if (S.dead) return false;
    if (E.inCamp()) { log('你已經在營地裡了。', 'warn'); return false; }
    if (!useMat('scroll_tp')) { log('沒有回城卷軸。', 'warn'); return false; }
    E.cancelTarget();
    S.portal = { id: S.lv.id, x: S.p.x, y: S.p.y };
    enterLevel(homeCamp(), 'portal');
    log(`🌀 傳送門在你面前展開。你回到了${campName()}（門會開著，從營地的 🌀 走回去）。`, 'sys');
    save(); return true;
  };
  // ---------- 價格（腐化影響） ----------
  E.shopMul = () => (CG.stage(S.p.corr) >= D.CAMP_RULES.shopMarkup.stage ? D.CAMP_RULES.shopMarkup.mul : 1) * (S.lv && S.lv.campId === 'oasis' ? E.bountyStage().shop * (S.flags.c5_free ? 0.9 : 1) : 1) * (S.lv && S.lv.campId === 'ship' && S.flags.c7_block ? 0.9 : 1);
  E.stockPrice = i => Math.round(D.TOWN.stock[i].price * E.shopMul());
  // 無面者的黑市
  // 黑琥珀：拿到手（劇情、黑市）先放腰帶空格，滿了放背包
  function giveAmber(n, type) {
    let got = 0;
    for (let k = 0; k < n; k++) {
      const it = potion(type || 'amber'), slot = S.p.belt.indexOf(null);
      if (slot >= 0) S.p.belt[slot] = it; else if (!addBag(it)) break;
      got++;
    }
    return got;
  }
  E.giveAmber = n => giveAmber(n);
  // 接手鹽礦：每次從野外回七泉驛，礦上送來一筆金幣，腐化 +1
  function mineIncome() {
    if (!S.flags.c5_run || !S.flags.mine_armed) return;
    S.flags.mine_armed = false;
    const g = D.MINE_INCOME.gold * S.p.lvl; S.gold += g;
    log(`⛏ 鹽礦的工頭送來這一輪的收成：${g} 金幣。帳本最後一頁，又多了幾個名字。`, 'corrupt');
    E.addCorruption(D.MINE_INCOME.corr);
  }
  // 替騎士團辦事（封印路線；蕾雅娜在七泉驛的委託頁）
  E.knightJobOpen = () => !!(S.flags.ch2_start && S.flags.c3_seal);
  E.knightJobReady = () => E.knightJobOpen() && !!S.flags.job_armed && (S.bounty || 0) > 0;
  E.knightJobName = () => D.KNIGHT_JOB.jobs[(S.flags.jobs || 0) % D.KNIGHT_JOB.jobs.length];
  E.knightJob = function () {
    if (!E.knightJobReady()) return false;
    const name = E.knightJobName();
    S.flags.job_armed = false; S.flags.jobs = (S.flags.jobs || 0) + 1;
    E.addBounty(-D.KNIGHT_JOB.bounty, `替騎士團${name.replace(/^替騎士團/, '')}`);
    beat({ k: 'event', id: 'knight_job', title: '替騎士團辦事', choice: false, pick: name, area: campName() });
    save(); return true;
  };
  // 麥琳的解藥：抉擇一選了「交給麥琳研究」後，每次從野外回七泉驛做一瓶
  function giveCure() {
    if (!(S.flags.c4_study || S.flags.c4_research) || !S.flags.cure_armed) return;
    S.flags.cure_armed = false;
    if (giveAmber(1, 'cure')) log('📖 麥琳塞給你一瓶剛做好的解藥：「拿黑琥珀反著煉的。很苦，但有用。」', 'heal');
  }
  // ---------- 疫病與「根」（M9-5）----------
  E.addPlague = function (n, who) {
    const p = S.p, b = p.plague || 0, a = Math.max(0, Math.min(D.PLAGUE.max, b + n));
    if (a === b) return 0;
    p.plague = a; recalc(); p.hp = Math.min(p.hp, S.st.maxhp);
    if (n > 0) { log(`🦠 ${who ? who + '的' : ''}灰疫沾上了你：疫病 ${a} 層（最大生命 −${a * D.PLAGUE.hpPct}%、回血變慢）。`, 'hurt'); if (a === D.PLAGUE.max || b === 0) beat({ k: 'plague', n: a }); }
    return a - b;
  };
  E.addRoot = function (n) {
    const p = S.p, b = p.root || 0, a = Math.max(0, Math.min(D.PLAGUE.rootMax, b + n));
    if (a === b) return 0;
    p.root = a;
    if (a > b) { log(D.ROOT_LOG[a], 'corrupt'); beat({ k: 'root', stage: D.ROOT_STAGES[a], n: a }); if (a >= D.PLAGUE.rootMax) cultCalm(S.lv); }
    return a - b;
  };
  E.rootStage = () => D.ROOT_STAGES[S.p.root || 0];
  // 根長到第三階：慈光會的人把你當自己人（不主動攻擊；你先動手就翻臉）
  function cultCalm(lv) {
    if (!lv || chOf(lv) !== 3 || (S.p.root || 0) < D.PLAGUE.rootMax) return;
    if (S.flags.cult_hunt || S.flags.ch2_warden) return;   // 說出真相時已經墮落／取代第二封印：慈光會不認你
    if (S.flags.c7_block && lv.area.id === 'harbor') return;   // 擋下遊行：下港區的信徒記得你
    for (const m of lv.mons) if (m.cult && m.hp > 0 && m.faction === 'enemy' && !m.provoked && !m.boss) m.faction = 'watch';
  }
  // 第 3 章抉擇讓某些區域的怪物變少（只做一次，記在區域上）
  function thinOut(lv, key, ratio, pred) {
    lv.thin = lv.thin || {};
    if (lv.thin[key]) return;
    lv.thin[key] = true;
    const cand = lv.mons.filter(m => m.hp > 0 && !m.boss && (!pred || pred(m)));
    const n = Math.round(cand.length * ratio);
    const drop = new Set(); while (drop.size < n) drop.add(cand[R().int(0, cand.length - 1)]);
    lv.mons = lv.mons.filter(m => !drop.has(m));
  }
  function ch3Shape(lv) {
    if (!lv || chOf(lv) !== 3 || lv.area.type === 'camp') return;
    const id = lv.area.id;
    if (S.flags.c7_join && id === 'hosp1') thinOut(lv, 'join', 0.5);
    if (S.flags.c7_truth_calm && id === 'harbor') thinOut(lv, 'calm', 0.5, m => m.cult);
    if (S.flags.c8_give && D.FOREST_AREAS.includes(id)) thinOut(lv, 'give', D.C8_GIVE.thin);
    forestify(lv);
  }
  // 腐林認得你：取代第二封印的看守者（不是慈光會的怪）／取代第三封印的看守者（全部）不再主動攻擊
  function forestify(lv) {
    if (!lv || !lv.area || !D.FOREST_AREAS.includes(lv.area.id)) return;
    const all = S.flags.ch3_warden, some = S.flags.ch2_warden;
    if (!all && !some) return;
    for (const m of lv.mons) if (m.hp > 0 && m.faction === 'enemy' && !m.boss && !m.provoked && (all || !m.cult)) m.faction = 'watch';
  }
  // 說出真相卻已經墮落：下港區多一群精英信徒
  function huntPack(lv) {
    const spots = []; for (let r = 3; r <= 6 && spots.length < 8; r++) for (const [dx, dy] of DIR8) { const x = S.p.x + dx * r, y = S.p.y + dy * r; if (passable(lv, x, y) && !unitAt(x, y)) spots.push([x, y]); }
    for (let k = 0; k < 4 && spots.length; k++) {
      const [x, y] = spots.splice(R().int(0, spots.length - 1), 1)[0];
      const m = makeMonster(k ? 'cultist' : 'hospKnight', lv.area.mlvl + 1, x, y, R()); if (!k) makeElite(m, R()); m.awake = true; lv.mons.push(m);
    }
  }
  E._ch3Shape = () => ch3Shape(S.lv);
  // 斷誓宴上說謊：進外城時被識破，一群精英墮落者圍上來（被識破的一定敵對）
  function exposedPack(lv) {
    if (S.flags.ch4_warden) return;
    const spots = []; for (let r = 3; r <= 6 && spots.length < 8; r++) for (const [dx, dy] of DIR8) { const x = S.p.x + dx * r, y = S.p.y + dy * r; if (passable(lv, x, y) && !unitAt(x, y)) spots.push([x, y]); }
    let n = 0;
    for (let k = 0; k < D.C10_LIE.pack && spots.length; k++) {
      const [x, y] = spots.splice(R().int(0, spots.length - 1), 1)[0];
      const m = makeMonster(k ? 'fallenCitizen' : 'invGuard', lv.area.mlvl + 1, x, y, R()); makeElite(m, R());
      Object.assign(m, { awake: true, provoked: true, faction: 'enemy' }); lv.mons.push(m); n++;
    }
    if (n) { log(D.C10_LIE.log, 'warn'); beat({ k: 'exposed' }); }
  }
  E._exposedPack = () => exposedPack(S.lv);
  // 賽斯：疫病全治（免費）；剪根每趟出船回來一次
  E.sethCure = function () {
    if (!S.p.plague) return false;
    E.addPlague(-D.PLAGUE.max); log('🩺 賽斯替你放了血、敷上藥：「三天別喝外面的水。」疫病全好了。', 'heal'); save(); return true;
  };
  E.canTrim = () => (S.p.root || 0) > 0 && !!S.flags.trim_armed;
  E.sethTrim = function () {
    if (!E.canTrim()) return false;
    S.flags.trim_armed = false; S.p.root--; S.p.buffs.trim = { t: D.PLAGUE.trimTurns + 1 }; recalc(); S.p.hp = Math.min(S.p.hp, S.st.maxhp);
    log(`🩺 賽斯用燒紅的小刀把根剪下來一截。痛得你眼前發黑。${S.p.root ? `（現在：${D.ROOT_STAGES[S.p.root]}）` : '（根清乾淨了。）'}`, 'hurt');
    beat({ k: 'trim', stage: D.ROOT_STAGES[S.p.root] || '沒有根了' }); save(); return true;
  };
  E.holyStock = () => S.p.holyStock || 0;
  E.buyHoly = function () {
    if (!E.holyStock()) return false;
    if (S.gold < D.PLAGUE.holyPrice) { log('金幣不夠。', 'warn'); return false; }
    if (!giveAmber(1, 'holy')) { log('腰帶和背包都滿了。', 'warn'); return false; }
    S.gold -= D.PLAGUE.holyPrice; S.p.holyStock--;
    log('無面者遞來一小瓶發光的水：「從救護院的地窖裡拿的。比外面的純。」', 'corrupt'); save(); return true;
  };
  E.amberStock = () => S.p.amberStock || 0;
  E.amberPrice = () => Math.round(D.AMBER.blackPrice * E.bountyStage().shop);
  E.buyAmber = function () {
    if (!E.amberStock()) return false;
    if (S.gold < E.amberPrice()) { log('金幣不夠。', 'warn'); return false; }
    if (!giveAmber(1)) { log('腰帶和背包都滿了。', 'warn'); return false; }
    S.gold -= E.amberPrice(); S.p.amberStock--;
    log('無面者把一小瓶黑色的東西推到你面前。瓶身是溫的，像剛從誰手裡拿出來。', 'corrupt');
    save(); return true;
  };
  function refreshBlack() {
    const p = S.p, f = D.CAMP_RULES.faceless, ilvl = Math.min(p.deep || 1, 3) + 2;
    p.amberStock = S.flags.ch2_start && S.lv && (S.lv.campId === 'oasis' || S.lv.campId === 'ship') ? D.AMBER.blackStock : 0;
    p.holyStock = S.flags.c6_devour && !S.flags.c9_self && S.lv && S.lv.campId === 'ship' ? D.PLAGUE.holyStock : 0;   // 吞噬路線：黑市多一欄聖水
    p.black = [];
    if (CG.stage(p.corr) < 3) return;
    const n = R().int(f.gearCount[0], f.gearCount[1]);
    for (let i = 0; i < n; i++) {
      const it = randomGear(ilvl, 'corrupt'); delete it.unid;
      it.price = Math.round(E.itemValue(it) * f.markup);
      p.black.push(it);
    }
  }
  E.shardCount = () => E.matCount('shard');
  E.sellShards = function () {
    const n = E.matCount('shard'); if (!n) return false;
    const i = S.p.bag.findIndex(b => b.kind === 'mat' && b.id === 'shard');
    S.p.bag.splice(i, 1);
    const g = n * D.CAMP_RULES.faceless.shardPrice; S.gold += g;
    log(`無面者收走了 ${n} 顆腐化結晶，指縫間落下 ${g} 金幣。`, 'corrupt');
    save(); return true;
  };
  E.buyBlack = function (i) {
    const it = (S.p.black || [])[i]; if (!it) return false;
    if (S.gold < it.price) { log('金幣不夠。', 'warn'); return false; }
    const c = Object.assign({}, it); delete c.price;
    if (!addBag(c)) { log('背包滿了。', 'warn'); return false; }
    S.gold -= it.price; S.p.black.splice(i, 1);
    log(`你從無面者手裡接過${c.name}。它是溫的。`, 'corrupt');
    save(); return true;
  };
  E.buyStock = function (i) {
    const s0 = D.TOWN.stock[i], p = S.p, price = E.stockPrice(i);
    if (s0.camp && !(S.lv && [].concat(s0.camp).includes(S.lv.campId))) return false;
    if (S.gold < price) { log('金幣不夠。', 'warn'); return false; }
    if (s0.kind === 'pot') {
      const it = potion(s0.id), slot = p.belt.indexOf(null);
      if (slot >= 0) p.belt[slot] = it; else if (!addBag(it)) { log('背包滿了。', 'warn'); return false; }
      S.gold -= price; log(`買了${it.name}。`, 'loot');
    } else {
      if (!addBag(mat(s0.id))) { log('背包滿了。', 'warn'); return false; }
      S.gold -= price; log(`買了${D.MATS[s0.id].name}。`, 'loot');
    }
    save(); return true;
  };
  E.buyGear = function (i) {
    const it = S.p.shop[i];
    if (!it) return false;
    if (S.gold < it.price) { log('金幣不夠。', 'warn'); return false; }
    if (S.p.bag.length >= BAG_MAX) { log('背包滿了。', 'warn'); return false; }
    S.gold -= it.price; S.p.shop.splice(i, 1);
    const c = Object.assign({}, it); delete c.price;
    addBag(c); log(`買了${c.name}（${it.price} 金幣）。`, 'loot');
    save(); return true;
  };
  E.sell = function (bagIdx) {
    const it = S.p.bag[bagIdx];
    if (!it) return false;
    const g = E.sellPrice(it);
    S.p.bag.splice(bagIdx, 1); S.gold += g;
    log(`賣掉${E.itemName(it)}${it.kind === 'mat' && it.n > 1 ? ' ×' + it.n : ''}，得到 ${g} 金幣。`, 'loot');
    save(); return true;
  };
  E.stashPut = function (bagIdx) {
    const p = S.p, it = p.bag[bagIdx];
    if (!it) return false;
    if (it.kind === 'mat') {
      const ex = p.stash.find(b => b.kind === 'mat' && b.id === it.id);
      if (ex) { ex.n += it.n; p.bag.splice(bagIdx, 1); save(); return true; }
    }
    if (p.stash.length >= D.TOWN.stashSize) { log('倉庫滿了。', 'warn'); return false; }
    p.stash.push(p.bag.splice(bagIdx, 1)[0]); save(); return true;
  };
  E.stashTake = function (i) {
    const p = S.p, it = p.stash[i];
    if (!it) return false;
    if (!addBag(it)) { log('背包滿了。', 'warn'); return false; }
    p.stash.splice(i, 1); save(); return true;
  };
  E.identifyAllCost = () => S.p.bag.filter(b => b.unid).length * D.TOWN.identifyPrice;
  E.identifyAll = function () {
    const list = S.p.bag.filter(b => b.unid), cost = list.length * D.TOWN.identifyPrice;
    if (!list.length) return false;
    if (S.gold < cost) { log(`金幣不夠，需要 ${cost}。`, 'warn'); return false; }
    S.gold -= cost;
    for (const it of list) { delete it.unid; log(`鑑定結果：${it.name}（${D.RARITY[it.rarity].name}）。`, it.rarity); }
    save(); return true;
  };
  E.purifyRefused = () => CG.stage(S.p.corr) >= D.CAMP_RULES.purifyRefuse;
  E.purifyCost = () => Math.max(0, S.p.corr.v - CG.floor(S.p.corr)) * D.TOWN.purifyPrice * (CG.stage(S.p.corr) >= D.CAMP_RULES.purifyDouble ? 2 : 1);
  E.purify = function () {
    if (E.purifyRefused()) { log('伊蘿絲別開臉。「我做不到。」', 'corrupt'); return false; }
    const cost = E.purifyCost();
    if (!cost) { log('你的腐化已經降到無法再淨化的底線。', 'warn'); return false; }
    if (S.gold < cost) { log(`金幣不夠，淨化需要 ${cost}。`, 'warn'); return false; }
    S.gold -= cost;
    const from = CG.stage(S.p.corr);
    const d = CG.purify(S.p.corr);
    recalc();
    const to = CG.stage(S.p.corr);
    log(`伊蘿絲低聲誦經，你身上的黑氣退去了一些（腐化 −${d}）。` + (to < from ? `階段回到「${D.CORRUPTION.stages[to]}」。` : ''), 'heal');
    if (CG.floor(S.p.corr) > 0) log('有些東西，已經洗不掉了。', 'corrupt');
    save(); return true;
  };

  E.respawn = function () {
    const lost = Math.floor(S.gold * 0.1);
    beat({ k: 'death', area: S.lv.area.name, by: S.lastHit || '' });
    S.gold -= lost; S.dead = false;
    S.p.hp = S.st.maxhp; S.p.mp = S.st.maxmp; S.target = null; S.mode = 'normal'; S.turnPending = false;
    S.p.buffs = {}; S.p.status = {}; recalc();
    if (S.vow) { log(D.VOW.log.dead.replace('{v}', vowName(S.vow.id)), 'sys'); S.vow = null; }   // 倒下：誓言作廢，不算背棄
    enterLevel(homeCamp(), 'start');
    log(`你在${campName()}醒來，遺失了 ${lost} 金幣。`, 'sys');
    save(); return true;
  };
})();
