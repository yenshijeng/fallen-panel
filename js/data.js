// fallen-panel M1 — 資料表（地形、區域、怪物、裝備、詞綴、技能）
(function () {
  const FP = window.FP;
  const D = FP.DATA = {};

  D.TILE = { WALL: 0, FLOOR: 1, DOWN: 2, UP: 3 };

  // 區域：M1 只有荒原＋墓窖兩層
  D.AREAS = {
    wild1:  { id: 'wild1',  name: '荒原',       type: 'field',   w: 40, h: 30, mlvl: 1,
              monsters: ['imp', 'skel', 'zombie'], down: 'crypt1' },
    crypt1: { id: 'crypt1', name: '墓窖 第1層', type: 'dungeon', w: 32, h: 24, mlvl: 2,
              monsters: ['skel', 'archer', 'zombie', 'imp'], up: 'wild1', down: 'crypt2' },
    crypt2: { id: 'crypt2', name: '墓窖 第2層', type: 'dungeon', w: 32, h: 24, mlvl: 3,
              monsters: ['skel', 'archer', 'zombie'], up: 'crypt1', boss: 'keeper' }
  };

  // 怪物（數值是 1 級基準，會依區域等級放大）
  // fast：偶數回合多動一次；slow：奇數回合不動；ranged：會遠程攻擊
  D.MONSTERS = {
    imp:    { name: '墮落小鬼', ch: '👺', hp: [6, 9],   dmg: [1, 3], xp: 8,  fast: true },
    skel:   { name: '骷髏兵',   ch: '💀', hp: [10, 14], dmg: [2, 4], xp: 10 },
    zombie: { name: '腐屍',     ch: '🧟', hp: [16, 22], dmg: [2, 5], xp: 14, slow: true },
    archer: { name: '骷髏弓手', ch: '☠️', hp: [8, 11],  dmg: [1, 4], xp: 12, ranged: true },
    keeper: { name: '守墓人',   ch: '👹', hp: [110, 120], dmg: [4, 8], xp: 120, boss: true }
  };

  // 裝備欄位
  D.SLOTS = ['weapon', 'shield', 'helm', 'armor', 'gloves', 'boots', 'belt', 'amulet', 'ring1', 'ring2'];
  D.SLOT_NAME = { weapon: '主手', shield: '副手', helm: '頭部', armor: '身體', gloves: '手部',
    boots: '腳部', belt: '腰帶', amulet: '項鍊', ring1: '戒指', ring2: '戒指' };

  // 裝備基底：lvl＝最低出現的物品等級
  D.BASES = {
    shortsword: { name: '短劍', slot: 'weapon', lvl: 1, dmg: [2, 5],  ch: '🗡️' },
    handaxe:    { name: '手斧', slot: 'weapon', lvl: 2, dmg: [3, 7],  ch: '🪓' },
    longsword:  { name: '長劍', slot: 'weapon', lvl: 3, dmg: [3, 9],  ch: '🗡️' },
    warhammer:  { name: '戰錘', slot: 'weapon', lvl: 4, dmg: [5, 11], ch: '🔨' },
    buckler:    { name: '圓盾', slot: 'shield', lvl: 1, def: [4, 6],  ch: '🛡️' },
    cap:        { name: '皮帽', slot: 'helm',   lvl: 1, def: [2, 3],  ch: '⛑️' },
    leather:    { name: '皮甲', slot: 'armor',  lvl: 1, def: [5, 8],  ch: '🥋' },
    chain:      { name: '鎖甲', slot: 'armor',  lvl: 3, def: [10, 14], ch: '🥋' },
    lgloves:    { name: '皮手套', slot: 'gloves', lvl: 1, def: [1, 2], ch: '🧤' },
    lboots:     { name: '皮靴', slot: 'boots',  lvl: 1, def: [1, 2],  ch: '🥾' },
    sash:       { name: '布腰帶', slot: 'belt', lvl: 1, def: [1, 2],  ch: '🎗️' },
    ring:       { name: '戒指', slot: 'ring',   lvl: 1, ch: '💍', magicOnly: true },
    amulet:     { name: '護符', slot: 'amulet', lvl: 2, ch: '📿', magicOnly: true }
  };

  // 詞綴：slots＝可以出現的部位；v＝數值範圍（會隨物品等級略為提高）
  const WEAPONISH = ['weapon', 'ring', 'amulet'];
  const ARMORISH = ['shield', 'helm', 'armor', 'gloves', 'boots', 'belt'];
  D.PREFIXES = [
    { name: '銳利',  key: 'edPct',  v: [10, 30], slots: ['weapon'], fmt: '+{v}% 傷害' },
    { name: '堅韌',  key: 'defPct', v: [10, 30], slots: ARMORISH, fmt: '+{v}% 防禦' },
    { name: '熾燃',  key: 'fire',   v: [1, 4],   slots: WEAPONISH, fmt: '+{v} 火焰傷害', scale: true },
    { name: '霜寒',  key: 'cold',   v: [1, 4],   slots: WEAPONISH, fmt: '+{v} 冰冷傷害', scale: true },
    { name: '鷹眼',  key: 'ar',     v: [10, 40], slots: ['weapon', 'gloves', 'ring', 'amulet'], fmt: '+{v} 命中值', scale: true },
    { name: '強健',  key: 'hp',     v: [5, 15],  slots: ['armor', 'belt', 'ring', 'amulet', 'shield'], fmt: '+{v} 生命', scale: true }
  ];
  D.SUFFIXES = [
    { name: '之力',  key: 'str', v: [1, 5], slots: null, fmt: '+{v} 力量' },
    { name: '之敏',  key: 'dex', v: [1, 5], slots: null, fmt: '+{v} 敏捷' },
    { name: '之軀',  key: 'vit', v: [1, 5], slots: null, fmt: '+{v} 體魄' },
    { name: '之靈',  key: 'ene', v: [1, 5], slots: null, fmt: '+{v} 靈力' },
    { name: '嗜血',  key: 'ls',  v: [2, 5], slots: WEAPONISH, fmt: '{v}% 生命竊取' }
  ];

  D.POTIONS = {
    hp: { name: '小型生命藥水', ch: '🧪', heal: 30 },
    mp: { name: '小型法力藥水', ch: '🫙', mana: 20 }
  };

  // 斷誓騎士（暫名）M1 測試技能
  D.SKILLS = [
    { id: 'bash',   name: '重擊', ch: '💥', mp: 3, target: 'dir',  desc: '對一個方向的敵人造成 180% 傷害，命中提高' },
    { id: 'whirl',  name: '旋斬', ch: '🌀', mp: 6, target: 'self', desc: '攻擊周圍八格所有敵人，110% 傷害' },
    { id: 'charge', name: '突進', ch: '⚡', mp: 5, target: 'dir',  desc: '朝一個方向衝刺最多 4 格，撞到敵人造成 150% 傷害並暈眩 1 回合' }
  ];

  // 升級所需經驗
  D.xpNeed = lvl => Math.floor(60 * Math.pow(lvl, 1.6));
})();
