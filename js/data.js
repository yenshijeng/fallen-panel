// fallen-panel M1 — 資料表（地形、區域、怪物、裝備、詞綴、技能）
(function () {
  const FP = window.FP;
  const D = FP.DATA = {};

  D.TILE = { WALL: 0, FLOOR: 1, DOWN: 2, UP: 3, TENT: 4, FIRE: 5, PORTAL: 6, WP: 7, BOX: 8, NEXT: 9, WATER: 10 };
  D.SOLID = [0, 4, 5, 8, 10];   // 走不過去的圖塊（水看得穿、走不過）

  // 區域：第 1 章
  // 連接：up＝往回（入口 ▲）；next＝往下一個野外（最遠處 »）；down＝主線往下（最遠處 ▼）；side＝支線地城（中段 ▼）
  // style：畫面樣式；gen：野外生成參數（wall 牆密度、water 水窪）
  // dens：怪物密度倍率；safe：入口附近幾格內不放怪；firstElite：第一群必定精英；elite：精英出現率（預設 D.ELITE.chance）
  // event／eventAt：事件點（D.EVENTS）；eventAt 是離入口的距離比例，或 'last'（地城最後一個房間）
  D.AREAS = {
    camp:    { id: 'camp',    name: '灰燼哨站',     type: 'camp',    w: 24, h: 18, mlvl: 0,
               monsters: [], down: 'wild1', camp: 'ash', wp: true },
    wild1:   { id: 'wild1',   name: '荒原',         type: 'field',   style: 'wild',  w: 40, h: 30, mlvl: 1,
               monsters: ['imp', 'skel', 'zombie'], up: 'camp', side: 'crypt1', next: 'swamp', wp: true,
               event: 'note_scout', eventAt: 0.4 },
    crypt1:  { id: 'crypt1',  name: '墓窖 第1層',   type: 'dungeon', style: 'crypt', w: 32, h: 24, mlvl: 2,
               monsters: ['skel', 'archer', 'zombie', 'imp'], up: 'wild1', down: 'crypt2', wp: true },
    crypt2:  { id: 'crypt2',  name: '墓窖 第2層',   type: 'dungeon', style: 'crypt', w: 32, h: 24, mlvl: 3,
               monsters: ['skel', 'archer', 'zombie'], up: 'crypt1', boss: 'keeper' },
    swamp:   { id: 'swamp',   name: '黑沼',         type: 'field',   style: 'swamp', w: 42, h: 32, mlvl: 3, dens: 1.1, safe: 10,
               monsters: ['leech', 'toad', 'tentacle', 'zombie'], up: 'wild1', next: 'village', wp: true,
               gen: { wall: 0.40, water: 0.46 }, firstElite: true, event: 'note_swamp', eventAt: 0.6 },
    village: { id: 'village', name: '焚毀的鹿角村', see: '廢墟裡一枚燒焦的哨站部隊徽記，和幾個空了的火油桶', type: 'field',   style: 'ruin',  w: 42, h: 32, mlvl: 4, dens: 1.3, safe: 10,
               monsters: ['imp', 'charred', 'charred', 'skel'], up: 'swamp', side: 'sewer1', next: 'yard', wp: true,
               gen: { wall: 0.36 }, event: 'c1', eventAt: 0.65 },
    sewer1:  { id: 'sewer1',  name: '地下水道 第1層', type: 'dungeon', style: 'sewer', w: 38, h: 28, mlvl: 4, dens: 1.6,
               monsters: ['leech', 'halfFallen', 'toad'], up: 'village', down: 'sewer2', wp: true },
    sewer2:  { id: 'sewer2',  name: '地下水道 第2層', type: 'dungeon', style: 'sewer', w: 38, h: 28, mlvl: 5, dens: 1.6,
               monsters: ['leech', 'halfFallen', 'halfFallen'], up: 'sewer1', event: 'c2', eventAt: 'last' },
    yard:    { id: 'yard',    name: '修道院外庭',   type: 'dungeon', style: 'yard',  w: 44, h: 32, mlvl: 5, dens: 2.2,
               monsters: ['monk', 'monk', 'bellPriest', 'imp'], up: 'village', down: 'abbey1', wp: true,
               elite: 0.35, event: 'note_bell', eventAt: 0.7 },
    abbey1:  { id: 'abbey1',  name: '修道院地下 第1層', type: 'dungeon', style: 'abbey', w: 40, h: 30, mlvl: 6, dens: 1.8,
               monsters: ['nunGhost', 'monk', 'halfFallen'], up: 'yard', down: 'abbey2', wp: true },
    abbey2:  { id: 'abbey2',  name: '修道院地下 第2層', type: 'dungeon', style: 'abbey', w: 40, h: 30, mlvl: 6, dens: 1.8,
               monsters: ['nunGhost', 'monk', 'bellPriest'], up: 'abbey1', down: 'abbey3', wp: true },
    abbey3:  { id: 'abbey3',  name: '修道院地下 第3層', type: 'dungeon', style: 'abbey', w: 40, h: 30, mlvl: 7, dens: 1.6,
               monsters: ['nunGhost', 'monk', 'monk'], up: 'abbey2', boss: 'abbess' }
  };

  // 怪物（數值是 1 級基準，會依區域等級放大）
  // fast：偶數回合多動一次；slow：奇數回合不動；ranged：會遠程攻擊；still：不會移動
  // innate：天生帶的精英詞綴效果（不顯示成精英）；poison：命中附毒；chill：命中緩速；burst：死亡時爆炸；healer：會治療同伴
  D.MONSTERS = {
    imp:    { name: '墮落小鬼', ch: '👺', hp: [6, 9],   dmg: [1, 3], xp: 8,  fast: true, fallen: true },
    skel:   { name: '骷髏兵',   ch: '💀', hp: [10, 14], dmg: [2, 4], xp: 10, undead: true },
    zombie: { name: '腐屍',     ch: '🧟', hp: [16, 22], dmg: [2, 5], xp: 14, slow: true, undead: true },
    archer: { name: '骷髏弓手', ch: '☠️', hp: [8, 11],  dmg: [1, 4], xp: 12, ranged: true, undead: true },
    keeper: { name: '守墓人', reveal: { all: '他身邊的日記寫著：院長下令，死者不入土，送往地下' },   ch: '👹', hp: [110, 120], dmg: [4, 8], xp: 120, boss: true, undead: true,
              deathLog: ['守墓人倒在他挖了一輩子的土裡。懷裡掉出一本日記。', '📜 日記：「院長下令，死者不入土，送往地下。我送了。我一直在送。」'] },
    // 黑沼
    leech:  { name: '沼蛭',     ch: '🐛', hp: [7, 10],  dmg: [1, 3], xp: 10, fast: true, innate: ['vampiric'] },
    toad:   { name: '毒蟾',     ch: '🐸', hp: [10, 14], dmg: [1, 2], xp: 14, ranged: true, poison: true },
    tentacle: { name: '腐蝕觸手', ch: '🦑', hp: [24, 32], dmg: [3, 6], xp: 22, still: true, poison: true },
    // 鹿角村、水道
    charred: { name: '焦屍',    ch: '👿', hp: [18, 24], dmg: [3, 5], xp: 16, slow: true, undead: true, burst: true },
    halfFallen: { name: '半墮落者', ch: '🧛', hp: [16, 22], dmg: [3, 6], xp: 18, fallen: true },
    // 修道院
    monk:   { name: '墮落修士', ch: '🦹', hp: [20, 26], dmg: [4, 7], xp: 20, fallen: true },
    bellPriest: { name: '鐘樓祭司', ch: '🔔', hp: [14, 18], dmg: [1, 4], xp: 24, ranged: true, healer: true, fallen: true },
    nunGhost: { name: '修女亡魂', ch: '👻', hp: [12, 16], dmg: [2, 5], xp: 22, ranged: true, undead: true, chill: true },
    abbess: { name: '無眠院長・瑟芙蘭', reveal: { knight: '她倒下前親口承認：那封說主角母親病危的家書，是她偽造的，為了把守門的騎士引開', mage: '她倒下前說出：她打開封印，是為了救瘟疫裡的修士', hunter: '她倒下前承認：燒村前一天，是她托騎士團雇主角進山帶路——她要村裡最熟山路的獵人那夜不在' }, ch: '👑', hp: [150, 160], dmg: [6, 10], xp: 420, boss: true, fallen: true, phases: true,
              deathLog: ['瑟芙蘭跪了下來。她的眼睛第一次變回人的顏色。', '「我只是……想救他們。」', '她的胸口浮出一顆跳動的黑色核心。'] }
  };
  // 院長三階段
  D.ABBESS = {
    summonEvery: 6, summonMax: 4, summonType: 'monk',
    phase2: 0.6, barrageEvery: 3, phase3: 0.25, crackEvery: 4, crackCount: 4, crackLife: 12,
    lines: ['', '「孩子們，起來。」', '瑟芙蘭張開雙手，冰冷的禱詞落滿整個地窖！', '封印在她腳下裂開了——地面滲出黑色的光！']
  };

  // 事件與抉擇（踩到事件點跳出視窗）
  // fx：flag 旗標、corr 腐化、hpMax 永久生命、skillPts／attrPts 點數、gold 金幣、carry 帶村民回營（限時）
  // need.stage：腐化階段達到才會出現的選項
  D.EVENTS = {
    note_scout: { title: '斥候的屍體', icon: '📜',
      text: '失聯的斥候倒在路邊，手裡攥著一張字條：「他們不是在殺人，是在帶走人。」旁邊的墮落小鬼身上，還掛著見習修士的念珠。',
      opts: [{ t: '收好字條', fx: { flag: 'note_scout' } }] },
    note_swamp: { title: '泡爛的筆記', icon: '📓',
      text: '學者助手的筆記卡在樹根間，字跡被水泡得模糊：「修道院底下有一座封印。近半年來，它一直在……呼吸。」',
      opts: [{ t: '帶回去給麥琳', fx: { flag: 'note_swamp' } }] },
    note_bell: { title: '停擺的鐘樓', icon: '🔔',
      text: '鐘樓的牆上刻滿了院長的禱詞。那不是向神的祈禱——每一句的對象，都是「深處的那一位」。',
      opts: [{ t: '記下禱詞', fx: { flag: 'note_bell' } }] },
    c1: { title: '抉擇一　鹿角村的倖存者', icon: '🔥', choice: true,
      text: '燒焦的屋子裡，一個村民半邊身體已經變黑。他抓住你的腳踝：「求你……不管怎樣都好，別讓我變成牠們。」\n廢墟的牆上釘著一塊白燭騎士團的徽章——放火燒村的，是哨站隊長自己的部隊。',
      opts: [
        { t: '給他解脫', d: '腐化不變。', fx: { flag: 'c1_mercy' }, log: '你讓他走得很快。他最後說了一聲謝謝。' },
        { t: '把他身上溢出的黑暗吸進自己體內', d: '腐化 +6，永久生命 +10。', fx: { flag: 'c1_absorb', corr: 6, hpMax: 10 },
          log: '黑色的東西順著你的手臂爬進來。他的眼睛清明了，你的卻暗了一點。' },
        { t: '背他回哨站，讓伊蘿絲試著救', d: '要在 400 回合內回到營地；腐化太深的人背著他，救不回來。', fx: { flag: 'c1_carry', carry: 400 },
          log: '你把他背上。他很輕，輕得不像一個活人。' }
      ] },
    c2: { title: '抉擇二　修女的妹妹', icon: '🕯️', choice: true,
      text: '水道最深處，一個少女被鎖鏈綁在牆上。她的修女袍和伊蘿絲的一樣，只是已經被染黑了一半。\n「姊姊還活著嗎？……那就好。」她笑了，「你要怎麼處置我？」',
      opts: [
        { t: '帶她回去', d: '伊蘿絲會很感激；妹妹留在營地。獎勵 1 技能點。', fx: { flag: 'c2_rescue', skillPts: 1 },
          log: '你斬斷鎖鏈。她走得搖搖晃晃，但沒有放開你的手。' },
        { t: '照她的請求，殺了她', d: '伊蘿絲會難過，但她會說謝謝。獎勵 5 屬性點。', fx: { flag: 'c2_mercy', attrPts: 5 },
          log: '「謝謝你。」她閉上眼睛之前這麼說。「替我跟姊姊說……對不起。」' },
        { t: '接受她的「交換」', d: '讓她把墮落的力量分給你。腐化 +8，獲得墮落之力的雛形。', fx: { flag: 'c2_gift', corr: 8 },
          log: '她吻上你的手腕。黑色從她身上退去，流進你的血裡。她的眼神變得很溫柔——也很飢餓。' }
      ] },
    c3: { title: '抉擇三　院長的核心', icon: '🖤', choice: true,
      text: '黑色的核心懸在半空，一下一下地跳動，和封印深處的某個東西同步。\n你可以把它封回去，也可以把它吞下去。',
      opts: [
        { t: '封印它', d: '封印暫時恢復。獎勵 1 技能點。', fx: { flag: 'c3_seal', skillPts: 1 },
          log: '你把核心按回封印。裂縫闔上了，地窖安靜得能聽見燭火的聲音。' },
        { t: '吞噬它', d: '腐化 +15。墮落之力在你體內甦醒；黑市的人會來找你。', fx: { flag: 'c3_devour', corr: 15 },
          log: '核心在你嘴裡化開，又苦又甜。你聽見了七個聲音裡的第一個。' },
        { t: '取代她，成為封印新的看守者', d: '只有墮落的人才能做到。從此再也回不去了。', need: { stage: 4 }, fx: { flag: 'ch1_warden' },
          log: '你在封印前坐下，接過她的位置。修道院裡所有墮落的眼睛，同時轉向了你。' }
      ] }
  };
  // 抉擇一「背回哨站」的結果
  D.CARRY = {
    maxStage: 2,
    ok: ['伊蘿絲接過村民，整夜沒睡。天亮時，他睜開了眼睛。', '赫德老爹塞給你一袋金幣：「他是我鄰居。謝了。」'], okGold: 150,
    late: '你回來得太晚了。他在你背上停止了呼吸。',
    deep: '伊蘿絲碰到他的瞬間就縮回了手：「他身上的黑暗……跟你身上的連在一起了。救不了。」'
  };
  // 章末
  D.CH1_END = ['封印深處傳出一個聲音，第一次叫出了你的名字——「{title}」。', '「還有六座。」', '【第 1 章　完】'];

  // 裝備欄位
  D.SLOTS = ['weapon', 'shield', 'helm', 'armor', 'gloves', 'boots', 'belt', 'amulet', 'ring1', 'ring2'];
  D.SLOT_NAME = { weapon: '主手', shield: '副手', helm: '頭部', armor: '身體', gloves: '手部',
    boots: '腳部', belt: '腰帶', amulet: '項鍊', ring1: '戒指', ring2: '戒指' };

  // 裝備基底：lvl＝最低出現的物品等級
  D.BASES = {
    shortsword: { name: '短劍', slot: 'weapon', lvl: 1, dmg: [2, 5],  ch: '🗡️' },
    wand:       { name: '短杖', slot: 'weapon', lvl: 1, dmg: [1, 4],  ch: '✨' },
    handaxe:    { name: '手斧', slot: 'weapon', lvl: 2, dmg: [3, 7],  ch: '🪓' },
    longsword:  { name: '長劍', slot: 'weapon', lvl: 3, dmg: [3, 9],  ch: '🗡️' },
    warhammer:  { name: '戰錘', slot: 'weapon', lvl: 4, dmg: [5, 11], ch: '🔨' },
    // 弓（M7-7）：點視線內、射程內的敵人就是射一箭；貼身射擊傷害 −30%；傷害吃敏捷而不是力量
    shortbow:   { name: '短弓', slot: 'weapon', lvl: 1, dmg: [1, 5],  ch: '🏹', bow: true, range: 5 },
    huntbow:    { name: '獵弓', slot: 'weapon', lvl: 3, dmg: [2, 8],  ch: '🏹', bow: true, range: 6 },
    longbow:    { name: '長弓', slot: 'weapon', lvl: 5, dmg: [3, 11], ch: '🏹', bow: true, range: 7, needDex: 40 },
    buckler:    { name: '圓盾', slot: 'shield', lvl: 1, def: [4, 6],  ch: '🛡️' },
    cap:        { name: '皮帽', slot: 'helm',   lvl: 1, def: [2, 3],  ch: '⛑️' },
    leather:    { name: '皮甲', slot: 'armor',  lvl: 1, def: [5, 8],  ch: '🥋' },
    robe:       { name: '布袍', slot: 'armor',  lvl: 1, def: [2, 4],  ch: '👘' },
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
  // rare：只出在黃裝以上；slots null＝所有部位
  const JEWEL = ['ring', 'amulet'];
  const CASTER = ['weapon', 'amulet'];
  D.PREFIXES = [
    { name: '銳利', key: 'edPct',  v: [10, 30], slots: ['weapon'], fmt: '+{v}% 傷害' },
    { name: '堅韌', key: 'defPct', v: [10, 30], slots: ARMORISH, fmt: '+{v}% 防禦' },
    { name: '熾燃', key: 'fire',   v: [1, 4],   slots: WEAPONISH, fmt: '+{v} 火焰傷害', scale: true },
    { name: '霜寒', key: 'cold',   v: [1, 4],   slots: WEAPONISH, fmt: '+{v} 冰冷傷害', scale: true },
    { name: '雷鳴', key: 'light',  v: [1, 6],   slots: WEAPONISH, fmt: '+{v} 雷電傷害', scale: true },
    { name: '劇毒', key: 'poison', v: [2, 5],   slots: WEAPONISH, fmt: '+{v} 毒素傷害', scale: true },
    { name: '鷹眼', key: 'ar',     v: [10, 40], slots: ['weapon', 'gloves', 'ring', 'amulet'], fmt: '+{v} 命中值', scale: true },
    { name: '強健', key: 'hp',     v: [5, 15],  slots: ['armor', 'belt', 'ring', 'amulet', 'shield'], fmt: '+{v} 生命', scale: true },
    { name: '湛藍', key: 'mp',     v: [5, 15],  slots: ['helm', 'ring', 'amulet', 'weapon'], fmt: '+{v} 法力', scale: true },
    { name: '斬魔', key: 'fallenPct', v: [15, 40], slots: ['weapon'], fmt: '對墮落系 +{v}% 傷害' },
    { name: '荊棘', key: 'thorns', v: [2, 6],   slots: ['armor', 'shield'], fmt: '反彈 {v} 點近戰傷害', scale: true },
    { name: '壁壘', key: 'dmgRed', v: [1, 3],   slots: ['armor', 'shield', 'helm', 'belt'], fmt: '受到傷害 -{v}' },
    { name: '殘暴', key: 'crit',   v: [3, 10],  slots: ['weapon', 'gloves', 'amulet'], fmt: '{v}% 致命一擊' },
    { name: '紅玉', key: 'resF',   v: [10, 25], slots: null, fmt: '火焰抗性 +{v}%' },
    { name: '藍玉', key: 'resC',   v: [10, 25], slots: null, fmt: '冰冷抗性 +{v}%' },
    { name: '黃玉', key: 'resL',   v: [10, 25], slots: null, fmt: '雷電抗性 +{v}%' },
    { name: '翡翠', key: 'resP',   v: [10, 25], slots: null, fmt: '毒素抗性 +{v}%' },
    { name: '稜鏡', key: 'resAll', v: [5, 12],  slots: ['shield', 'ring', 'amulet', 'armor'], fmt: '全抗 +{v}%' },
    { name: '幸運', key: 'mfPct',  v: [5, 20],  slots: ['ring', 'amulet', 'helm', 'boots', 'gloves'], fmt: '魔法物品尋獲 +{v}%' }
  ];
  D.SUFFIXES = [
    { name: '之力', key: 'str', v: [1, 5], slots: null, fmt: '+{v} 力量', scale: true },
    { name: '之敏', key: 'dex', v: [1, 5], slots: null, fmt: '+{v} 敏捷', scale: true },
    { name: '之軀', key: 'vit', v: [1, 5], slots: null, fmt: '+{v} 體魄', scale: true },
    { name: '之靈', key: 'ene', v: [1, 5], slots: null, fmt: '+{v} 靈力', scale: true },
    { name: '嗜血', key: 'ls',  v: [2, 5], slots: WEAPONISH, fmt: '{v}% 生命竊取' },
    { name: '之再生', key: 'hpRegen', v: [1, 3], slots: ['armor', 'belt', 'ring', 'amulet', 'helm'], fmt: '生命回復 +{v}' },
    { name: '之冥想', key: 'mpRegen', v: [1, 2], slots: ['helm', 'ring', 'amulet', 'weapon'], fmt: '法力回復 +{v}' },
    { name: '之吞噬', key: 'lifeKill', v: [1, 4], slots: ['weapon', 'gloves', 'ring'], fmt: '擊殺回復 {v} 生命', scale: true },
    { name: '之汲取', key: 'manaKill', v: [1, 3], slots: ['weapon', 'helm', 'ring', 'amulet'], fmt: '擊殺回復 {v} 法力', scale: true },
    { name: '之貪婪', key: 'goldPct', v: [15, 50], slots: ['gloves', 'boots', 'ring', 'amulet', 'belt'], fmt: '金幣掉落 +{v}%' },
    { name: '之明眼', key: 'sight', v: [1, 1], slots: ['helm', 'amulet'], fmt: '視野 +{v}' },
    { name: '之藥師', key: 'potPct', v: [10, 30], slots: ['belt', 'gloves'], fmt: '藥水效果 +{v}%' },
    { name: '之劍技', key: 'tree_sword', v: [1, 1], slots: CASTER, rare: true, fmt: '劍技系技能 +{v}' },
    { name: '之誓約', key: 'tree_oath',  v: [1, 1], slots: CASTER, rare: true, fmt: '誓約系技能 +{v}' },
    { name: '之焚燼', key: 'tree_fire',  v: [1, 1], slots: CASTER, rare: true, fmt: '焚燼系技能 +{v}' },
    { name: '之冰霜', key: 'tree_frost', v: [1, 1], slots: CASTER, rare: true, fmt: '冰霜系技能 +{v}' },
    { name: '之弓術', key: 'tree_bow',   v: [1, 1], slots: CASTER, rare: true, fmt: '弓術系技能 +{v}' },
    { name: '之灰羽', key: 'tree_feather', v: [1, 1], slots: CASTER, rare: true, fmt: '灰羽系技能 +{v}' }
  ];

  // 稀有度
  D.RARITY = {
    normal:  { name: '普通', aff: [0, 0] },
    magic:   { name: '魔法', aff: [1, 2] },
    rare:    { name: '稀有', aff: [3, 4] },
    unique:  { name: '暗金', aff: [0, 0] },
    corrupt: { name: '暗紅', aff: [3, 5], boost: 1.4 }
  };
  D.RARE_A = ['血鴉', '灰燼', '骸骨', '暮光', '鐵棘', '荒魂', '腐月', '霜痕', '焦土', '亡誓', '黑潮', '碎星', '夜鴞', '殘燭'];
  D.RARE_B = ['之握', '低語', '之咬', '之印', '之縛', '之殤', '之痕', '之誓', '之火', '之眼', '之牙', '之息'];
  D.CORRUPT_PREFIX = ['蝕骨', '瀆神', '腐心', '噬魂', '血契', '黑誓'];

  // 掉寶分層開關（分支版本可以整層關閉）
  D.LOOT = { rarity: true, affixes: true, identify: true };

  // 第 1 章暗金
  D.UNIQUES = [
    { id: 'u_shovel',  name: '守墓人的鏽鏟', base: 'warhammer', mods: { edPct: 60, undeadPct: 50, str: 5 }, lore: '他埋了一輩子的人，最後一個是自己。' },
    { id: 'u_oath',    name: '斷誓者的誓詞', base: 'longsword', mods: { str: 8, ls: 6, tree_oath: 1, edPct: 30 }, lore: '劍脊上刻的誓詞被刮去了一半。' },
    { id: 'u_ashheart', name: '灰燼之心',    base: 'amulet', mods: { fire: 6, tree_fire: 1, ene: 6 }, lore: '握在掌心，像一顆還沒熄滅的炭。' },
    { id: 'u_frostwhisper', name: '霜語',    base: 'ring', mods: { cold: 5, mp: 20, tree_frost: 1 }, lore: '戴上它的人，說話時會吐出白霧。' },
    { id: 'u_rosary',  name: '修女的念珠',   base: 'amulet', mods: { resAll: 15, hpRegen: 3, vit: 5 }, lore: '珠子少了一顆，祈禱永遠念不完。' },
    { id: 'u_bogboots', name: '黑沼長靴',    base: 'lboots', mods: { resP: 40, dex: 6, dodge: 10 }, lore: '鞋底的泥從來沒乾過。' },
    { id: 'u_bonegrip', name: '碎骨護手',    base: 'lgloves', mods: { ar: 60, crit: 12, str: 4 }, lore: '指節處嵌著不屬於主人的骨片。' },
    { id: 'u_burnhood', name: '焚村者的頭巾', base: 'cap', mods: { resF: 35, fire: 4, hp: 15 }, lore: '布料聞起來還有煙味。' },
    { id: 'u_lantern', name: '墓窖燈籠',     base: 'buckler', mods: { sight: 2, defPct: 50, resL: 20 }, lore: '燈芯早就燒盡，光卻沒有熄。' },
    { id: 'u_exile',   name: '流亡者斗篷',   base: 'robe', mods: { mp: 25, mpRegen: 2, ene: 8 }, lore: '縫補的痕跡，比原本的布還多。' },
    { id: 'u_ironbelt', name: '鐵誓腰帶',    base: 'sash', mods: { hp: 25, vit: 6, potPct: 40 }, lore: '扣環是用一枚碎掉的勳章打的。' },
    { id: 'u_lastbow', name: '鹿角村的最後一把弓', base: 'huntbow', mods: { edPct: 40, dex: 6, ar: 40, tree_bow: 1 }, lore: '弓臂上刻著一整排名字，最後一個還沒刻完。' },
    { id: 'u_greyoath', name: '灰羽之誓',     base: 'longbow', mods: { edPct: 50, crit: 10, lifeKill: 3, tree_feather: 1 }, lore: '弦上綁著一根灰羽。村裡的獵人說，那是回不了家的人留下的。' },
    { id: 'u_nameless', name: '無名者之戒',  base: 'ring', mods: { mfPct: 35, goldPct: 60, dex: 3 }, lore: '內圈原本刻著名字，現在只剩刮痕。' }
  ];
  // 暗金獨有的詞綴文字
  D.MOD_FMT = { undeadPct: '對亡靈 +{v}% 傷害', dodge: '{v}% 閃避近戰攻擊' };

  // 可堆疊物品（素材、卷軸）
  D.MATS = {
    scroll_id: { name: '鑑定卷軸', ch: '📜', price: 30, desc: '鑑定一件未鑑定的物品' },
    scroll_tp: { name: '回城卷軸', ch: '🌀', price: 40, desc: '開啟通往灰燼哨站的傳送門；從營地的傳送門走回來會回到原地' },
    shard:     { name: '腐化結晶', ch: '🔻', price: 25, desc: '墮落者體內凝結的黑色結晶。現在只能賣錢。' }
  };

  // 精英怪詞綴
  D.ELITE = { chance: 0.12, hpMult: 3, xpMult: 3, minionHp: 1.3 };
  D.ELITE_AFFIX = {
    swift:     { name: '迅捷',     title: '迅捷的', desc: '每回合多動一次' },
    stoneskin: { name: '石膚',     title: '石膚的', desc: '物理傷害 −50%' },
    coldEnch:  { name: '冰冷強化', title: '霜凍的', desc: '攻擊附加冰冷並緩速' },
    fireEnch:  { name: '火焰強化', title: '焚燒的', desc: '攻擊附加火焰；死亡時爆炸' },
    lightEnch: { name: '雷電強化', title: '雷擊的', desc: '被擊中時放電' },
    multishot: { name: '多重射擊', title: '連射的', desc: '一次射兩箭', rangedOnly: true },
    vampiric:  { name: '吸血',     title: '嗜血的', desc: '攻擊時回血' },
    berserk:   { name: '狂暴',     title: '狂暴的', desc: '生命低於 30% 時傷害 +50%' },
    blinkstep: { name: '瞬步',     title: '瞬步的', desc: '每隔幾回合瞬移到你身旁', eliteOnly: true },
    spellRes:  { name: '魔法抗性', title: '抗魔的', desc: '法術傷害 −40%' }
  };

  // 傭兵（第 1 章）
  // range：攻擊距離（1＝近戰）；grow：每級成長；skills：[解鎖等級, 技能]
  D.MERCS = {
    xilo:  { name: '希蘿', ch: '🏹', role: '弓手', desc: '鹿角村的獵人，話少，想替家人報仇。保持距離射擊。',
             hp: 40, dmg: [2, 5], def: 8, range: 5, grow: { hp: 6, dmg: 0.6, def: 2 },
             skills: [[1, 'volley'], [4, 'frostArrow']] },
    tiee:  { name: '鐵顎', ch: '🛡️', role: '持盾戰士', desc: '退役老兵，嘴上抱怨不停，卻總是擋在最前面。',
             hp: 70, dmg: [3, 6], def: 20, range: 1, grow: { hp: 10, dmg: 0.7, def: 4 },
             skills: [[1, 'taunt'], [4, 'shieldBash']] },
    mola:  { name: '墨菈', ch: '🕯️', role: '暗祭司', desc: '曾是修道院的見習修女，身上已經沾染墮落。只跟隨同樣沾染的人。',
             hp: 45, dmg: [2, 4], def: 10, range: 4, grow: { hp: 6, dmg: 0.5, def: 2 },
             skills: [[1, 'darkHeal'], [4, 'curse']], needCorr: 2 }
  };
  D.MERC_SKILL = {
    volley:     { name: '連射', desc: '每 4 回合一次射出兩箭', cd: 4 },
    frostArrow: { name: '冰箭', desc: '25% 機率讓目標緩速 2 回合' },
    taunt:      { name: '挑釁', desc: '每 6 回合讓周圍 3 格的敵人改打他（3 回合）', cd: 6 },
    shieldBash: { name: '盾擊', desc: '25% 機率暈眩目標 1 回合' },
    darkHeal:   { name: '治療禱言', desc: '你的生命低於 60% 時治療你，冷卻 5 回合', cd: 5 },
    curse:      { name: '衰弱詛咒', desc: '讓目標 3 回合內受到的傷害 +25%，冷卻 6 回合', cd: 6 }
  };
  D.MERC_PRICE = { hire: 40, revive: 30 };   // ×傭兵等級
  D.MERC_SLOTS = ['weapon', 'armor', 'helm'];
  D.MERC_MODE = { follow: '跟隨並攻擊', passive: '跟隨不攻擊', stay: '原地待命' };

  // 黑暗祭壇（腐化來源）
  D.SHRINE = { chance: 0.6, corruption: 8, turns: 100,
    types: [
      { id: 'power', name: '嗜血之力', desc: '100 回合內傷害 +30%' },
      { id: 'ward',  name: '黑曜護身', desc: '100 回合內全抗 +30%' },
      { id: 'greed', name: '貪婪之眼', desc: '100 回合內魔法物品尋獲 +100%、金幣 +100%' }
    ] };

  // 城鎮（M3 暫用選單；M4 改成營地地圖＋NPC）
  D.TOWN = {
    stock: [ { kind: 'pot', id: 'hp', price: 25 }, { kind: 'pot', id: 'mp', price: 25 },
             { kind: 'mat', id: 'scroll_id', price: 30 }, { kind: 'mat', id: 'scroll_tp', price: 40 } ],
    gearCount: [6, 8], magicChance: 0.25,
    identifyPrice: 20,      // 每件
    purifyPrice: 20,        // 每點腐化
    stashSize: 40,
    sellRatio: 0.25, unidSellRatio: 0.12
  };
  // ---------- 營地（資料驅動：取代院長路線就換一份） ----------
  // 圖例：# 牆　. 地面　, 灰燼地　T 帳篷　F 篝火　O 傳送門　W 傳送點　B 倉庫箱　> 出口（往荒原）
  // svc：shop 商店、stash 倉庫、purify 淨化、identify 鑑定、merc 傭兵、respec 洗點、quest 主線、faceless 黑市
  // lines：依腐化階段挑台詞（超出長度取最後一句）；cond.corr：腐化階段達到才出現
  D.CAMPS = {
    ash: {
      name: '灰燼哨站',
      intro: '廢棄關卡的石牆擋住了荒原的風。倖存者在篝火旁搭起帳篷，這裡是鹿角村剩下的一切。',
      map: [
        '########################',
        '########################',
        '##...TTT..#..#.TTTT..T##',
        '##...TTT.......TTTT...##',
        '##.............W......##',
        '##......B.............##',
        '##....................##',
        '##........,,,,........##',
        '##..T.....,FF,.......T##',
        '##........,FF,.......T##',
        '##........,,,,........##',
        '##....................##',
        '##...O................##',
        '##....................##',
        '##........#..#........##',
        '##........#>.#........##',
        '########################',
        '########################'
      ],
      start: [12, 10], box: 'stash',
      npcs: [
        { id: 'leia', name: '蕾雅娜', ch: '🛡️', x: 8, y: 3, svc: ['quest'],
          title: '蕾雅娜・霍斯特　哨站隊長',
          lines: ['活著回來就好。坐下，把你看到的都告訴我。', '你的眼神……跟出發前不太一樣。算了，先說正事。',
                  '你身上有修道院的味道。我不問，你也別讓我問。', '別靠太近。我還記得那天晚上修士們的眼睛。',
                  '我燒過一座村子，我知道人會變成什麼樣子。……你也一樣嗎？'] },
        { id: 'hed', name: '赫德老爹', ch: '🔨', x: 3, y: 5, svc: ['shop', 'stash'],
          title: '赫德老爹　鐵匠兼雜貨商',
          lines: ['鹿角村的鐵砧只剩這一座了，東西不多，將就用。', '要什麼自己挑，錢放桌上。',
                  '最近不太平，東西貴一點，你多擔待。', '……你要的東西在那，拿了就走吧。'] },
        { id: 'iris', name: '伊蘿絲修女', ch: '🕯️', x: 5, y: 8, svc: ['purify'], heal: true,
          title: '伊蘿絲修女　從修道院逃出的見習修女',
          lines: ['願燭光護佑你。過來，我替你包紮。', '願燭光……嗯，傷口我替你處理好了。',
                  '你身上的黑氣，比上次濃了。……我會試試看。', '我做不到了。你身上的東西，我的禱詞已經碰不到。'] },
        { id: 'marin', name: '麥琳・朵恩', ch: '📖', x: 10, y: 11, svc: ['identify'],
          title: '麥琳・朵恩　流亡學者',
          lines: ['又撿了一堆不知道是什麼的東西？拿來，我看看。', '放著。我在算封印的紋路，別擋光。',
                  '有意思。你身上的紋路比你帶回來的東西還值得研究。', '別走。讓我再看一下你的眼睛……只是學術興趣。'] },
        { id: 'kald', name: '卡爾德・灰鬃', ch: '🪓', x: 17, y: 4, svc: ['merc'],
          title: '卡爾德・灰鬃　傭兵隊長',
          lines: ['要人手？我這裡的傢伙都還能打，價錢公道。', '外頭死了不少人，你別成為下一個。',
                  '有幾個弟兄說你身上有怪味。我叫他們閉嘴了，你給錢就行。'] },
        { id: 'aura', name: '奧菈婆婆', ch: '🔮', x: 20, y: 12, svc: ['respec'],
          title: '盲眼的奧菈婆婆　占卜師',
          lines: ['坐吧，孩子。命運的線還沒打結，還能重新編。', '嘻……你的線開始發黑了。要重編，趁現在。',
                  '黑線也是線。婆婆照樣替你編。'] },
        { id: 'sister', name: '莉瑟', ch: '🕊️', x: 6, y: 9, svc: ['talk'], cond: { flag: 'c2_rescue' },
          title: '莉瑟　伊蘿絲的妹妹',
          lines: ['姊姊每天晚上都在幫我禱告。……我還是會聽見那些聲音，但小聲多了。', '你身上的味道，和水道裡的一樣。我不討厭。'] },
        { id: 'faceless', name: '無面者', ch: '🎭', x: 20, y: 15, svc: ['faceless'], cond: { corr: 3, orFlag: 'c3_devour' },
          title: '無面者　黑市商人',
          lines: ['……', '……', '……', '你終於聞得到我們了。結晶，我收。你要的東西，我有。',
                  '同類。價錢好說。', '主人。'] }
      ]
    }
  };
  // 私下相處（M7-4）：可以邀請到私人地點的人，與每座營地的私人地點
  D.PRIVATE = {
    who: { leia: 1, iris: 1, marin: 1, kald: 1, faceless: 1, xilo: 1, mola: 1 },
    places: {
      ash: [
        { id: 'mytent', name: '你的帳篷', see: '主角自己的帳篷，篝火的光透過帆布，外面的人聲聽得到、但看不見裡面' },
        { id: 'theirtent', name: '對方的帳篷', see: '對方自己的帳篷，擺著對方的私人物品' },
        { id: 'wall', name: '關卡城牆上的瞭望台', see: '城牆上的瞭望台，夜裡只有風和遠處荒原的灰燼，沒有人會上來' }
      ],
      abbey: [
        { id: 'cell', name: '空出來的僧房', see: '修道院裡一間空僧房，只有窄床、燭台和一扇能上鎖的門' },
        { id: 'library', name: '院長的書房', see: '院長原本的書房，滿牆的書和黑色燭火，門外沒有人敢靠近' },
        { id: 'belfry', name: '停擺的鐘樓', see: '停了的鐘樓頂端，看得見整片霜燭山谷' }
      ]
    }
  };

  D.CAMPS.abbey = {
    name: '霜燭修道院',
    intro: '修道院的燭火換成了黑色。跪在長椅間的墮落者抬起頭，等你開口。',
    look: { T: '🪑', F: '🕯️', A: '⛧' },
    map: [
      '########################',
      '#..........TTTT........#',
      '#......#.TTTTTTTT.#....#',
      '#.TTTT.#..........#....#',
      '#......#..........#....#',
      '#........,,,,,,,,.....T#',
      '#..B.....,,,AF,,,.....T#',
      '#........,,,,,,,,.....T#',
      '#........,,,,,,,,......#',
      '#T...W...,,,,,,,,...O..#',
      '#T.......,,,,,,,,......#',
      '#T.......,,,,,,,,......#',
      '#........,,,,,,,,......#',
      '#........,,,,,,,,......#',
      '#.......#........#.....#',
      '#.TTTT..#........#.....#',
      '#.......#..#>.#..#.....#',
      '########################'
    ],
    start: [12, 8], box: 'stash',
    npcs: [
      { id: 'leia', name: '蕾雅娜', ch: '🛡️', x: 12, y: 4, svc: ['quest'], cond: { flag: 'leia_stays' },
        title: '蕾雅娜・霍斯特　墮落的哨站隊長',
        lines: ['我燒了一座村子，你吞了一座封印。我們誰也沒資格審判誰。', '……跪在這裡的人越來越多了。他們叫你「看守者」。'] },
      { id: 'mola', name: '墨菈', ch: '🕯️', x: 15, y: 7, svc: ['merc', 'quest'],
        title: '墨菈　暗祭司',
        lines: ['修道院是你的了。要人手，我替你找；要方向，我替你看。', '那些跪著的人，挑幾個能打的帶走吧。他們會很高興。'] },
      { id: 'faceless', name: '無面者', ch: '🎭', x: 20, y: 6, svc: ['shop', 'faceless'],
        title: '無面者　修道院的管事',
        lines: ['主人。', '補給都準備好了。結晶，照收。'] },
      { id: 'marin', name: '麥琳・朵恩', ch: '📖', x: 4, y: 14, svc: ['identify'],
        title: '麥琳・朵恩　留下來的學者',
        lines: ['我留下來不是因為忠誠，是因為你是我見過最有趣的研究對象。', '封印在你身上的紋路，每天都在長。'] },
      { id: 'aura', name: '奧菈婆婆', ch: '🔮', x: 20, y: 14, svc: ['respec'],
        title: '盲眼的奧菈婆婆　占卜師',
        lines: ['婆婆看不見你的臉，只看得見你的線。黑的，很長。'] }
    ]
  };
  // 取代院長
  D.WARDEN = {
    corrFloor: 70,                            // 腐化永久底線
    leiaStays: ['c1_absorb', 'c2_gift'],      // 有這些旗標之一，蕾雅娜留下；否則成為第 2 章的追殺者
    vassalMax: 8,
    lines: {
      leave: '伊蘿絲、赫德與卡爾德離開了灰燼哨站。你的營地，從此是霜燭修道院。',
      leiaStay: '蕾雅娜沒有走。「我早就沒有回頭路了。」',
      leiaHunt: '蕾雅娜帶著剩下的騎士離開了。她留下一句話：「下次見面，我會親手了結你。」',
      kneel: '跪著的{name}低下頭，讓出了路。',
      recruit: '{name}向你宣誓效忠。（第 2 章起可以當成傭兵帶出門）'
    }
  };
  // 營地服務規則（腐化階段影響）
  D.CAMP_RULES = {
    purifyDouble: 3,        // 侵蝕起淨化加倍
    purifyRefuse: 4,        // 墮落起伊蘿絲拒絕
    shopMarkup: { stage: 3, mul: 1.2 },
    faceless: { shardPrice: 50, gearCount: [2, 3], markup: 0.8 }
  };
  // 第 1 章主線（M4-4 會補完；flag 由引擎設：visit_<區域>、dead_<首領>）
  D.QUEST = {
    ch1: [
      { flag: 'note_scout', text: '到荒原找失聯的斥候。' },
      { flag: 'visit_swamp', text: '穿過荒原北邊的出口，前往黑沼。' },
      { flag: 'note_swamp', text: '在黑沼找到學者助手的下落。' },
      { flag: 'c1_done', text: '前往焚毀的鹿角村，看看那裡發生了什麼。' },
      { flag: 'visit_yard', text: '前往修道院外庭。' },
      { flag: 'dead_abbess', text: '深入修道院地下，找到院長。' },
      { flag: 'c3_done', text: '決定院長核心的下場。' }
    ],
    side: [
      { flag: 'dead_keeper', text: '（支線）荒原的墓窖：擊敗守墓人。' },
      { flag: 'c2_done', text: '（支線）鹿角村的地下水道：有人被困在深處。' }
    ]
  };
  D.RARITY_VALUE = { normal: 1, magic: 2.5, rare: 5, unique: 12, corrupt: 8 };

  // 屬性（分支版本可以改這張表）
  D.ATTRS = [
    { key: 'str', name: '力量', hint: '物理傷害', apply: (s, v) => { s.physPct += v; } },
    { key: 'dex', name: '敏捷', hint: '命中、防禦', apply: (s, v) => { s.arAttr += v * 5; s.defAttr += v / 4; } },
    { key: 'vit', name: '體魄', hint: '生命', apply: (s, v) => { s.hpAttr += v * 2; } },
    { key: 'ene', name: '靈力', hint: '法力、法術傷害', apply: (s, v) => { s.mpAttr += v * 1.5; s.spellPct += v * 0.5; } }
  ];

  // 腐化值（以階段量表實作）
  D.CORRUPTION = {
    stages: ['純淨', '動搖', '沾染', '侵蝕', '墮落', '墮落者'],
    icons: ['🕯️', '🌘', '🩸', '🕸️', '😈', '⛧'],
    thresholds: [0, 10, 25, 45, 70, 100],
    max: 120, floorRatio: 0.5,
    effects: [
      { dmg: 0,  ls: 0, pot: 0,  oath: 0 },
      { dmg: 5,  ls: 0, pot: 0,  oath: 0 },
      { dmg: 10, ls: 2, pot: 0,  oath: 0 },
      { dmg: 15, ls: 4, pot: 15, oath: 20 },
      { dmg: 22, ls: 6, pot: 30, oath: 40, fallenPeace: true },
      { dmg: 30, ls: 8, pot: 45, oath: 60, fallenPeace: true }
    ],
    msgUp: ['', '你開始在夜裡聽見低語。', '低語越來越清楚，你的血有一瞬間是黑的。', '傷口癒合得太快了，快得不像人。', '墮落者看你的眼神，像在看同類。', '你已經聽不見自己的心跳，只聽得見它們的。'],
    corruptTurns: 30
  };

  D.POTIONS = {
    hp: { name: '小型生命藥水', ch: '🧪', heal: 30 },
    mp: { name: '小型法力藥水', ch: '💧', mana: 20 }
  };

  // 升級所需經驗
  D.xpNeed = lvl => Math.floor(60 * Math.pow(lvl, 1.6));
  D.MAX_LVL = 30;
  D.SKILL_MAX = 5;
  D.TIER_LVL = [1, 6, 12, 18, 24];
  D.HOTBAR = 6;

  // ---------- 職業 ----------
  D.CLASSES = {
    knight: { id: 'knight', name: '斷誓騎士', defName: '埃爾文', defSex: '男', ch: '⚔️', base: { str: 25, dex: 20, vit: 25, ene: 10 },
      start: ['shortsword', 'leather'], trees: ['sword', 'oath'],
      desc: '背棄了誓言的騎士。衝進怪群、貼身砍殺，靠厚實的生命與神聖之力撐住戰線。' },
    mage:   { id: 'mage', name: '灰燼術士', defName: '薇菈', defSex: '女', ch: '🧙', base: { str: 10, dex: 20, vit: 15, ene: 35 },
      start: ['wand', 'robe'], trees: ['fire', 'frost'],
      desc: '操縱灰燼與寒霜的術士。拉開距離從遠處清怪，身體脆弱，法力見底就危險。' },
    hunter: { id: 'hunter', name: '灰羽獵人', defName: '凱恩', defSex: '男', defNames: { 男: '凱恩', 女: '希爾妲' }, ch: '🏹', base: { str: 15, dex: 35, vit: 20, ene: 10 },
      start: ['shortbow', 'leather'], trees: ['bow', 'feather'], title: '最後的灰羽',
      desc: '鹿角村的獵戶，燒村那夜不在村裡。拿弓保持距離，用陷阱和標記控場；被貼身時最弱。' }
  };
  D.TREES = {
    sword: { name: '劍技系', skills: ['bash', 'whirl', 'charge', 'rift', 'blades'] },
    oath:  { name: '誓約系', skills: ['resolve', 'might', 'mend', 'judgement', 'aegis'] },
    fire:  { name: '焚燼系', skills: ['fireball', 'firewall', 'blaze', 'pyre', 'meteor'] },
    frost: { name: '冰霜系', skills: ['icebolt', 'frostarmor', 'nova', 'blink', 'glacier'] },
    bow:     { name: '弓術系', skills: ['aimed', 'multishot', 'pierce', 'ember', 'rain'] },
    feather: { name: '灰羽系', skills: ['hawkeye', 'trap', 'roll', 'mark', 'crow'] },
    // 第三棵樹：所有職業共用，要先解鎖；需求看腐化階段、消耗生命
    fallen: { name: '墮落系', shared: true, skills: ['blackpact', 'rot', 'corpseblast', 'avatar', 'fiend'] }
  };

  // ---------- 技能 ----------
  // type：dir 方向／self 自身／proj 投射／tile 指定格／aura 光環／passive 被動
  // v(L)：該等級的數值；desc(L)：說明文字
  const up = (a, d, L) => a + d * (L - 1);
  const rng = (lo, hi, d, L) => `${up(lo, d, L)}–${up(hi, d, L)}`;
  const pct = x => Math.round(x * 100) + '%';
  D.SKILLS = {
    // 劍技系
    bash:   { name: '重擊', ch: '💥', tier: 1, req: [], type: 'dir', mp: 3,
      v: L => ({ mult: up(1.8, 0.2, L), ar: up(60, 15, L) }),
      desc: L => `對相鄰敵人造成 ${pct(up(1.8, 0.2, L))} 武器傷害，命中 +${up(60, 15, L)}` },
    whirl:  { name: '旋斬', ch: '🌀', tier: 2, req: ['bash'], type: 'self', mp: 6,
      v: L => ({ mult: up(1.1, 0.1, L) }),
      desc: L => `攻擊周圍 8 格所有敵人，${pct(up(1.1, 0.1, L))} 武器傷害` },
    charge: { name: '突進', ch: '⚡', tier: 3, req: ['bash'], type: 'dir', mp: 5,
      v: L => ({ steps: 4 + (L >= 3) + (L >= 5), mult: up(1.5, 0.15, L) }),
      desc: L => `直線衝刺最多 ${4 + (L >= 3) + (L >= 5)} 格，撞到敵人造成 ${pct(up(1.5, 0.15, L))} 並暈眩 1 回合` },
    rift:   { name: '裂地斬', ch: '🗡️', tier: 4, req: ['whirl'], type: 'dir', mp: 9,
      v: L => ({ mult: up(1.4, 0.15, L), len: 4 }),
      desc: L => `劍氣貫穿前方 4 格內所有敵人，${pct(up(1.4, 0.15, L))} 武器傷害` },
    blades: { name: '千刃', ch: '⚔️', tier: 5, req: ['rift', 'charge'], type: 'dir', mp: 14,
      v: L => ({ hits: 3 + (L >= 2) + (L >= 4), mult: up(0.7, 0.05, L) }),
      desc: L => `對相鄰敵人連擊 ${3 + (L >= 2) + (L >= 4)} 次，每次 ${pct(up(0.7, 0.05, L))}` },
    // 誓約系
    resolve:   { name: '堅守誓約', ch: '🛡️', tier: 1, req: [], type: 'passive', mp: 0,
      desc: L => `被動：防禦 +${15 * L}%，生命 +${5 * L}` },
    might:     { name: '戰意光環', ch: '🔥', tier: 2, req: [], type: 'aura', mp: 0,
      v: L => ({ pct: up(15, 10, L) }),
      desc: L => `光環：物理傷害 +${up(15, 10, L)}%（一次只能開一個光環）` },
    mend:      { name: '聖療', ch: '✨', tier: 3, req: ['resolve'], type: 'self', mp: 8, cd: 6,
      v: L => ({ pct: up(25, 5, L) }),
      desc: L => `回復最大生命 ${up(25, 5, L)}%，冷卻 6 回合` },
    judgement: { name: '審判光環', ch: '☀️', tier: 4, req: ['might'], type: 'aura', mp: 0,
      v: L => ({ lo: up(4, 3, L), hi: up(8, 3, L) }),
      desc: L => `光環：每回合對周圍 1 格的敵人造成神聖傷害 ${rng(4, 8, 3, L)}（＋角色等級的一半），對墮落系怪物 ×1.5` },
    aegis:     { name: '誓約之盾', ch: '🔰', tier: 5, req: ['mend', 'judgement'], type: 'self', mp: 12, cd: 12,
      v: L => ({ red: up(50, 5, L), turns: 3 }),
      desc: L => `3 回合內受到的傷害 −${up(50, 5, L)}%，並把 30% 反彈給攻擊者，冷卻 12 回合` },
    // 焚燼系
    fireball: { name: '火球', ch: '🔥', tier: 1, req: [], type: 'proj', mp: 3, range: 6, elem: 'fire',
      v: L => ({ lo: up(4, 3, L), hi: up(8, 3, L) }),
      desc: L => `射程 6，火焰傷害 ${rng(4, 8, 3, L)}` },
    firewall: { name: '灰燼之牆', ch: '🧱', tier: 2, req: ['fireball'], type: 'tile', mp: 8, range: 4, elem: 'fire',
      v: L => ({ lo: up(3, 2, L), hi: up(6, 2, L), turns: 4 }),
      desc: L => `4 格內生成 3 格火牆，持續 4 回合，站在上面的敵人每回合受火焰 ${rng(3, 6, 2, L)}` },
    blaze:    { name: '爆炎', ch: '💥', tier: 3, req: ['fireball'], type: 'proj', mp: 9, range: 6, elem: 'fire',
      v: L => ({ lo: up(6, 4, L), hi: up(12, 4, L) }),
      desc: L => `射程 6，命中後 3×3 爆炸，火焰傷害 ${rng(6, 12, 4, L)}` },
    pyre:     { name: '焚身', ch: '♨️', tier: 4, req: ['firewall'], type: 'passive', mp: 0,
      v: L => ({ pct: 12 * L, burn: up(20, 5, L) }),
      desc: L => `被動：火焰技能傷害 +${12 * L}%，${up(20, 5, L)}% 機率讓敵人燃燒 3 回合` },
    meteor:   { name: '隕火', ch: '☄️', tier: 5, req: ['blaze', 'pyre'], type: 'tile', mp: 18, cd: 8, range: 6, elem: 'fire',
      v: L => ({ lo: up(20, 8, L), hi: up(36, 8, L) }),
      desc: L => `6 格內指定一格，下一回合落下，5×5 範圍火焰傷害 ${rng(20, 36, 8, L)} 並燃燒，冷卻 8 回合` },
    // 冰霜系
    icebolt:    { name: '冰刺', ch: '❄️', tier: 1, req: [], type: 'proj', mp: 3, range: 6, elem: 'cold',
      v: L => ({ lo: up(3, 2, L), hi: up(6, 2, L) }),
      desc: L => `射程 6，冰冷傷害 ${rng(3, 6, 2, L)}，緩速 2 回合` },
    frostarmor: { name: '霜甲', ch: '🧊', tier: 2, req: [], type: 'self', mp: 7,
      v: L => ({ def: up(20, 10, L), turns: 20 }),
      desc: L => `20 回合內防禦 +${up(20, 10, L)}，近戰攻擊你的敵人會被緩速` },
    nova:       { name: '冰環', ch: '💠', tier: 3, req: ['icebolt'], type: 'self', mp: 8, cd: 4, elem: 'cold',
      v: L => ({ lo: up(4, 3, L), hi: up(8, 3, L), freeze: 1 + (L >= 3) + (L >= 5) }),
      desc: L => `周圍 8 格冰冷傷害 ${rng(4, 8, 3, L)}，凍結 ${1 + (L >= 3) + (L >= 5)} 回合，冷卻 4 回合` },
    blink:      { name: '閃現', ch: '✴️', tier: 4, req: ['frostarmor'], type: 'tile', mp: 9, cd: 3,
      v: L => ({ range: 5 + (L >= 2) + (L >= 4) }),
      desc: L => `瞬移到視野內 ${5 + (L >= 2) + (L >= 4)} 格內的空地，冷卻 3 回合` },
    glacier:    { name: '冰封之域', ch: '🌨️', tier: 5, req: ['nova', 'blink'], type: 'self', mp: 20, cd: 10, elem: 'cold',
      v: L => ({ lo: up(15, 6, L), hi: up(25, 6, L), r: 4 }),
      desc: L => `半徑 4 格內看得見的敵人受冰冷傷害 ${rng(15, 25, 6, L)} 並凍結 2 回合，冷卻 10 回合` },
    // 弓術系（bow：要拿弓才能用；傷害以武器傷害計算）
    aimed:     { name: '瞄準射擊', ch: '🎯', tier: 1, req: [], type: 'proj', mp: 2, bow: true,
      v: L => ({ mult: up(1.5, 0.15, L), ar: up(40, 10, L) }),
      desc: L => `射一箭 ${pct(up(1.5, 0.15, L))} 武器傷害，命中 +${up(40, 10, L)}` },
    multishot: { name: '多重箭', ch: '🪶', tier: 2, req: ['aimed'], type: 'proj', mp: 4, bow: true,
      v: L => ({ n: 3 + (L >= 3) + (L >= 5), mult: up(0.7, 0.05, L) }),
      desc: L => `朝目標方向扇形射出 ${3 + (L >= 3) + (L >= 5)} 箭，每箭 ${pct(up(0.7, 0.05, L))}` },
    pierce:    { name: '穿透箭', ch: '➶', tier: 3, req: ['aimed'], type: 'proj', mp: 5, bow: true,
      v: L => ({ mult: up(1.2, 0.12, L), len: 6 }),
      desc: L => `貫穿前方 6 格內所有敵人，${pct(up(1.2, 0.12, L))} 武器傷害` },
    ember:     { name: '燼羽箭', ch: '🔥', tier: 4, req: ['multishot'], type: 'proj', mp: 7, bow: true, elem: 'fire',
      v: L => ({ mult: 1, lo: up(4, 3, L), hi: up(8, 3, L) }),
      desc: L => `命中後 3×3 爆燃：火焰傷害 ${rng(4, 8, 3, L)}（吃物理傷害加成），並燃燒 3 回合` },
    rain:      { name: '箭雨', ch: '🌧️', tier: 5, req: ['pierce', 'ember'], type: 'tile', mp: 12, cd: 8, bow: true,
      v: L => ({ mult: up(0.6, 0.08, L), turns: 3 }),
      desc: L => `射程內指定一格，5×5 範圍連下 3 回合箭雨，每回合 ${pct(up(0.6, 0.08, L))} 武器傷害，冷卻 8 回合` },
    // 灰羽系
    hawkeye:   { name: '鷹眼', ch: '🦅', tier: 1, req: [], type: 'passive', mp: 0,
      v: L => ({ range: 1 + (L >= 4), ar: up(15, 5, L) }),
      desc: L => `被動：弓的射程 +${1 + (L >= 4)}，命中 +${up(15, 5, L)}%` },
    trap:      { name: '捕獸夾', ch: '🪤', tier: 2, req: [], type: 'tile', mp: 4, range: 4,
      v: L => ({ lo: up(4, 3, L), hi: up(8, 4, L), root: 2 + (L >= 4), max: 2 + (L >= 3) }),
      desc: L => `4 格內放一個陷阱，踩到的敵人受到 ${rng(4, 8, 3, L)} 傷害（吃物理加成）並定身 ${2 + (L >= 4)} 回合；最多同時 ${2 + (L >= 3)} 個` },
    roll:      { name: '翻滾', ch: '🤸', tier: 3, req: ['hawkeye'], type: 'dir', mp: 3, cd: 3,
      v: L => ({ steps: 2 + (L >= 3), dodge: L >= 5 }),
      desc: L => `往指定方向翻滾 ${2 + (L >= 3)} 格（可以從敵人旁邊擦過），冷卻 3 回合` },
    mark:      { name: '獵殺標記', ch: '🔖', tier: 4, req: ['trap'], type: 'tile', mp: 3, mark: true,
      v: L => ({ pct: up(30, 5, L), turns: 8, mana: 5 }),
      desc: L => `射程內的敵人受到的傷害 +${up(30, 5, L)}%，持續 8 回合；被標記的敵人死掉時回 5 法力` },
    crow:      { name: '灰鴉', ch: '🐦', tier: 5, req: ['roll', 'mark'], type: 'self', mp: 10, cd: 25,
      v: L => ({ hp: up(30, 10, L), lo: up(3, 2, L), hi: up(6, 3, L), turns: 20 }),
      desc: L => `召喚一隻灰鴉 20 回合：啄傷附近的敵人（${rng(3, 6, 2, L)}）、讓牠啄中的敵人緩速，並讓你視野 +2。冷卻 25 回合` },
    // 墮落系（corr：需要的腐化階段；hp：生命消耗；corrUse：每次施放累積的腐化）
    blackpact:   { name: '黑血契約', ch: '🩸', corr: 1, req: [], type: 'passive', mp: 0,
      v: L => ({ ls: 2 * L }),
      desc: L => `被動：生命竊取 +${2 * L}%` },
    rot:         { name: '腐蝕之觸', ch: '🦠', corr: 2, req: ['blackpact'], type: 'proj', mp: 0, hp: 4, corrUse: 0.3, range: 5, elem: 'dark',
      v: L => ({ lo: up(5, 3, L), hi: up(9, 3, L), turns: 3 }),
      desc: L => `射程 5，墮落傷害 ${rng(5, 9, 3, L)}，並腐蝕目標 3 回合（受到的傷害 +20%）` },
    corpseblast: { name: '屍爆', ch: '🦴', corr: 3, req: ['rot'], type: 'tile', mp: 0, hp: 6, corrUse: 0.4, range: 6, elem: 'dark',
      v: L => ({ pct: up(40, 8, L) }),
      desc: L => `引爆 6 格內一具屍體，周圍 3×3 的敵人受到屍體最大生命 ${up(40, 8, L)}% 的墮落傷害（怪物死後屍體留 20 回合）` },
    avatar:      { name: '墮落化身', ch: '😈', corr: 4, req: ['corpseblast'], type: 'self', mp: 0, hp: 12, cd: 30, corrUse: 0,
      v: L => ({ dmg: up(50, 5, L), ls: 10, turns: 10 }),
      desc: L => `10 回合內傷害 +${up(50, 5, L)}%、生命竊取 +10%，外觀改變；結束時腐化 +2。冷卻 30 回合` },
    fiend:       { name: '深淵爪牙', ch: '👾', corr: 5, req: ['avatar'], type: 'self', mp: 0, hp: 15, cd: 25, corrUse: 1,
      v: L => ({ hp: up(60, 25, L), lo: up(6, 3, L), hi: up(12, 4, L), turns: 20 }),
      desc: L => `召喚一隻墮落爪牙（生命 ${up(60, 25, L)}、傷害 ${rng(6, 12, 3, L)}）為你作戰 20 回合。冷卻 25 回合` }
  };
  // 墮落系解鎖
  D.FALLEN_TREE = { shardPrice: 10, unlockFlags: ['c3_devour', 'c2_gift', 'ch1_warden', 'fallen_tree'] };
  for (const t in D.TREES) D.TREES[t].skills.forEach(id => { D.SKILLS[id].id = id; D.SKILLS[id].tree = t; });
  D.TYPE_NAME = { dir: '方向', self: '自身', proj: '投射', tile: '指定格', aura: '光環', passive: '被動' };
})();
