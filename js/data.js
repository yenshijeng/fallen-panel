// fallen-panel M1 — 資料表（地形、區域、怪物、裝備、詞綴、技能）
(function () {
  const FP = window.FP;
  const D = FP.DATA = {};

  D.TILE = { WALL: 0, FLOOR: 1, DOWN: 2, UP: 3, TENT: 4, FIRE: 5, PORTAL: 6, WP: 7, BOX: 8, NEXT: 9, WATER: 10, QUICK: 11, TIDE: 12, SEA: 13 };   // QUICK：流沙（走得進去，下一回合動不了）；TIDE：潮間帶（退潮時是地面）；SEA：漲潮時淹掉的潮間帶
  D.SOLID = [0, 4, 5, 8, 10, 13];   // 走不過去的圖塊（水看得穿、走不過）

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
               monsters: ['nunGhost', 'monk', 'monk'], up: 'abbey2', boss: 'abbess' },
    // ---------- 第 2 章：沉沙商都（M8）----------
    // gen.quick：流沙比例；storm：會起沙暴
    camp2:   { id: 'camp2',   name: '七泉驛',       type: 'camp',    ch: 2, fixCamp: 'oasis', w: 26, h: 18, mlvl: 0,
               monsters: [], down: 'sands', wp: true },
    sands:   { id: 'sands',   name: '流沙道', see: '沙丘之間被風半埋的駝鈴與車轍，遠處沙盜營地的火光', event: 'note_caravan', eventAt: 0.55,
               type: 'field',   ch: 2, style: 'sand',  w: 44, h: 32, mlvl: 8, safe: 10,
               monsters: ['sandRaider', 'sandRaider', 'scorpion', 'camelBeast'], up: 'camp2', side: 'well1', next: 'canal', wp: true, gen: { wall: 0.38, quick: 0.05 }, storm: true },
    well1:   { id: 'well1',   name: '乾井 第1層', see: '早就乾涸的深井，井壁上刻著一道道計數的刻痕，井底傳來有人喊渴的回音',   type: 'dungeon', ch: 2, style: 'well',  w: 34, h: 26, mlvl: 9,
               monsters: ['mummy', 'scorpion', 'crawler'], up: 'sands', down: 'well2', wp: true },
    well2:   { id: 'well2',   name: '乾井 第2層',   type: 'dungeon', ch: 2, style: 'well',  w: 34, h: 26, mlvl: 10,
               monsters: ['mummy', 'mummy', 'scorpion'], up: 'well1', boss: 'thirster' },
    canal:   { id: 'canal',   name: '枯運河', see: '乾裂的河床一路通往城牆底下的鐵柵，柵欄被人從裡面鋸開過', event: 'note_pass', eventAt: 0.7,       type: 'field',   ch: 2, style: 'canal', w: 44, h: 32, mlvl: 10, dens: 1.2, safe: 10,
               monsters: ['crawler', 'bloater', 'scorpion', 'sandRaider'], up: 'sands', next: 'city', wp: true, gen: { wall: 0.42 } },
    city:    { id: 'city',    name: '沉沙商都・下城區', event: 'c4', eventAt: 0.6,
               see: { all: '夜裡的黑琥珀市集：攤販、成癮者、貼滿牆的懸賞告示，遠處金頂宮的燈火；今晚宮裡有一場夜拍賣會',
                 knight: '夜裡的黑琥珀市集與滿牆懸賞告示；拍賣會的出價名單上，有白燭騎士團殘部的印記，還有一位認得主角的騎士團長官——那個人知道主角當年離崗',
                 mage: '夜裡的黑琥珀市集與滿牆懸賞告示；灰塔學院派來夜拍賣會出價的使者，正是當年把主角逐出學院的老師',
                 hunter: '夜裡的黑琥珀市集與滿牆懸賞告示；人群裡有當年雇主角進山的騎士團書記——他知道那趟委託是誰安排的，也知道自己替院長做了什麼' }, type: 'field', ch: 2, style: 'city', w: 46, h: 34, mlvl: 11, dens: 1.3, safe: 10,
               monsters: ['addict', 'addict', 'guard', 'sandRaider'], up: 'canal', side: 'mine1', next: 'tombs', wp: true, gen: { wall: 0.36 } },
    mine1:   { id: 'mine1',   name: '鹽礦 第1層',   type: 'dungeon', ch: 2, style: 'mine', w: 38, h: 28, mlvl: 11, dens: 1.5,
               monsters: ['golem', 'addict', 'crawler'], up: 'city', down: 'mine2', wp: true },
    mine2:   { id: 'mine2',   name: '鹽礦 第2層', see: '礦道深處，鹽壁裡滲出黑色的琥珀；腳鐐和債條堆在一起，礦工們抬頭看著主角', event: 'c5', eventAt: 'last',   type: 'dungeon', ch: 2, style: 'mine', w: 38, h: 28, mlvl: 12, dens: 1.5,
               monsters: ['golem', 'golem', 'addict'], up: 'mine1' },
    tombs:   { id: 'tombs',   name: '王陵谷', see: '歷代商王的陵墓，墓室牆上刻著每一代君王續誓的儀式，最近三代的刻字被人刮掉了', event: 'kira', eventAt: 'last',       type: 'dungeon', ch: 2, style: 'tomb',  w: 46, h: 34, mlvl: 12, dens: 2.0,
               monsters: ['mummy', 'mummyPriest', 'sandFiend'], up: 'city', down: 'sanct1', wp: true, elite: 0.3 },
    sanct1:  { id: 'sanct1',  name: '沉沙聖所 第1層',
               see: { all: '金頂宮底下的聖所，被打斷的夜拍賣會散落一地；攝政帶著「鑰匙」往深處逃了',
                 knight: '被打斷的夜拍賣會；騎士團長官攔在聖所入口，要主角說清楚當年為什麼離崗', mage: '被打斷的夜拍賣會；灰塔的老師站在聖所入口，像當年一樣用評分的眼神看著主角',
                 hunter: '被打斷的夜拍賣會；騎士團書記躲在聖所入口的柱子後面，手裡攥著一封從沒寄出去的信' }, type: 'dungeon', ch: 2, style: 'palace', w: 40, h: 30, mlvl: 13, dens: 1.8,
               monsters: ['addict', 'mummyPriest', 'golem'], up: 'tombs', down: 'sanct2', wp: true },
    sanct2:  { id: 'sanct2',  name: '沉沙聖所 第2層', type: 'dungeon', ch: 2, style: 'palace', w: 40, h: 30, mlvl: 13, dens: 1.8,
               monsters: ['sandFiend', 'mummyPriest', 'addict'], up: 'sanct1', down: 'sanct3', wp: true },
    sanct3:  { id: 'sanct3',  name: '沉沙聖所 第3層', see: '聖所最深處，第二封印的裂縫在地上發光，攝政瓦洛斯站在裂縫邊', type: 'dungeon', ch: 2, style: 'palace', w: 40, h: 30, mlvl: 14, dens: 1.6,
               monsters: ['sandFiend', 'golem', 'mummyPriest'], up: 'sanct2', gen: { quick: 0.03 }, boss: 'regent' },
    // ---------- 第 3 章：雨港與腐林（M9）----------
    // M9-1 骨架：地形與怪物先借第 2 章的，M9-3 換成新的；首領 M9-4 才放
    camp3:   { id: 'camp3',   name: '灰鷗號',       type: 'camp',    ch: 3, fixCamp: 'ship', w: 24, h: 18, mlvl: 0,
               monsters: [], down: 'dock', wp: true },
    dock:    { id: 'dock',    name: '雨碼頭', event: 'note_queue', eventAt: 0.55, see: '半泡在海水裡的碼頭，排隊領聖水的人龍，每個人的手背上都有細細的根',
               type: 'field',   ch: 3, style: 'dock',  w: 44, h: 32, mlvl: 15, safe: 10,
               monsters: ['dockWorker', 'dockWorker', 'drowned', 'crab'], up: 'camp3', side: 'wreck1', next: 'harbor', wp: true, gen: { wall: 0.4, tide: 0.16 } },
    wreck1:  { id: 'wreck1',  name: '沉船墓場 第1層', event: 'note_ship', eventAt: 0.7, see: '退潮後露出來的一整片沉船，船身上長滿藤壺，最大的那艘船艙裡堆著空的聖水瓶',
               type: 'dungeon', ch: 3, style: 'wreck', w: 36, h: 28, mlvl: 16,
               monsters: ['drowned', 'eel', 'crab'], up: 'dock', down: 'wreck2', wp: true, gen: { tide: 0.12 } },
    wreck2:  { id: 'wreck2',  name: '沉船墓場 第2層', type: 'dungeon', ch: 3, style: 'wreck', w: 36, h: 28, mlvl: 17,
               monsters: ['drowned', 'drowned', 'eel'], up: 'wreck1', gen: { tide: 0.12 }, boss: 'captain' },
    harbor:  { id: 'harbor',  name: '霧雨港・下港區', event: 'c7', eventAt: 0.6, see: '終年下雨的下港區，慈光會的白袍信徒在街口發聖水，牆上貼著灰疫的告示與救護院的感謝狀',
               type: 'field',   ch: 3, style: 'port',  w: 46, h: 34, mlvl: 17, dens: 1.3, safe: 10,
               monsters: ['cultist', 'cultist', 'ratSwarm', 'dockWorker'], up: 'dock', side: 'hosp1', next: 'forest', wp: true, gen: { wall: 0.36 } },
    hosp1:   { id: 'hosp1',   name: '慈光救護院 第1層',
               see: { all: '白牆與燭光的救護院，病床上的人安詳地睡著，被單底下有東西在慢慢長',
                 knight: '白牆與燭光的救護院；走廊盡頭站崗的救護騎士，是當年替主角站過一夜崗的同袍——他手背上長滿了根，抬頭時還認得主角',
                 mage: '白牆與燭光的救護院；研究室桌上攤著聖水的紀錄，頁邊引用的正是主角當年在灰塔被禁的論文——主角的禁術，是讓聖水「更純」的關鍵',
                 hunter: '白牆與燭光的救護院；一間病房裡躺著鹿角村燒村那夜活下來的幾個人，身上冒出了枝芽，還叫得出主角的名字' },
               type: 'dungeon', ch: 3, style: 'hosp',  w: 40, h: 30, mlvl: 18, dens: 1.6,
               monsters: ['sproutPatient', 'sproutPatient', 'choirNun', 'hospKnight'], up: 'harbor', down: 'hosp2', wp: true },
    hosp2:   { id: 'hosp2',   name: '慈光救護院 第2層', event: 'seth', eventAt: 'last', type: 'dungeon', ch: 3, style: 'hosp',  w: 40, h: 30, mlvl: 18, dens: 1.6,
               monsters: ['sproutPatient', 'choirNun', 'hospKnight', 'hospKnight'], up: 'hosp1', elite: 0.25 },
    forest:  { id: 'forest',  name: '腐林外圍', event: 'vio', eventAt: 0.6, see: '長在沼澤上的老森林，樹幹上浮著人臉的輪廓，霧裡有人在唱救護院的聖詩',
               type: 'field',   ch: 3, style: 'bog',   w: 46, h: 34, mlvl: 19, dens: 1.3, safe: 10,
               monsters: ['faceTree', 'sporeShroom', 'ratSwarm', 'rootBeliever'], up: 'harbor', side: 'plague', next: 'grove1', wp: true, gen: { wall: 0.42 } },
    plague:  { id: 'plague',  name: '封鎖的疫村', event: 'c8', eventAt: 0.6, see: '被木柵封起來的漁村，柵門上釘著慈光會的告示：此村已蒙恩典，閒人勿入',
               type: 'field',   ch: 3, style: 'fishv', w: 42, h: 30, mlvl: 19, safe: 10,
               monsters: ['ratSwarm', 'sproutPatient', 'sproutPatient', 'cultist'], up: 'forest', gen: { wall: 0.38 } },
    grove1:  { id: 'grove1',  name: '腐林聖所 第1層',
               see: { all: '森林底下的聖所，樹根穿過石牆，根上掛著喝過聖水的人留下的念珠',
                 knight: '森林底下的聖所；樹根上掛著一面白燭騎士團的盾——是救護院那位同袍的，他已經走進森林了',
                 mage: '森林底下的聖所；石牆上刻著一整套公式，是主角的筆跡——有人照著主角被禁的論文，抄了三十年',
                 hunter: '森林底下的聖所；樹根裡有一張主角認得的臉，是鹿角村的老鐵匠，他已經變成森林的一部分，嘴唇還在動' },
               type: 'dungeon', ch: 3, style: 'grove', w: 40, h: 30, mlvl: 20, dens: 1.8,
               monsters: ['rootBeliever', 'choirNun', 'sporeShroom'], up: 'forest', down: 'grove2', wp: true },
    grove2:  { id: 'grove2',  name: '腐林聖所 第2層', type: 'dungeon', ch: 3, style: 'grove', w: 40, h: 30, mlvl: 20, dens: 1.8,
               monsters: ['rootBeliever', 'faceTree', 'hospKnight'], up: 'grove1', down: 'grove3', wp: true },
    grove3:  { id: 'grove3',  name: '腐林聖所 第3層', see: '聖所最深處，第三封印的裂縫被樹根層層纏住，慈光院長安瑟拉跪在裂縫邊禱告',
               type: 'dungeon', ch: 3, style: 'grove', w: 40, h: 30, mlvl: 21, dens: 1.2,
               monsters: ['rootBeliever', 'choirNun', 'faceTree'], up: 'grove2', boss: 'anselia' },

    // ---------- 第 4 章：倒懸之城（M11）----------
    // M11-3：新地形與新怪物；faction：外城、王宮的墮落者看你的腐化決定敵友；首領 M11-4 才放
    camp4:   { id: 'camp4',   name: '湖岸營地',     type: 'camp',    ch: 4, w: 24, h: 18, mlvl: 0,
               monsters: [], down: 'lake', wp: true },
    lake:    { id: 'lake',    name: '鏡湖', event: 'note_lake', eventAt: 0.55, see: '黑得像鏡子的湖面，腳下映著一座倒過來的城：尖塔朝下、街道貼著天空；湖面上漂著三百年來各地的遺物',
               type: 'field',   ch: 4, style: 'mirror',  w: 44, h: 32, mlvl: 22, safe: 10,
               monsters: ['reflection', 'screamMask', 'drowned'], up: 'camp4', side: 'chapel1', next: 'outer', wp: true, gen: { wall: 0.4 } },
    chapel1: { id: 'chapel1', name: '沉沒的聖堂 第1層', event: 'note_chapel', eventAt: 0.7, see: '沉在湖底的聖堂，長椅浮在半空，祭壇上刻著七個名字，第四個被人用刀刮掉了',
               type: 'dungeon', ch: 4, style: 'sunk', w: 36, h: 28, mlvl: 23,
               monsters: ['oathKnight', 'gargoyle', 'screamMask'], up: 'lake', down: 'chapel2', wp: true },
    chapel2: { id: 'chapel2', name: '沉沒的聖堂 第2層', type: 'dungeon', ch: 4, style: 'sunk', w: 36, h: 28, mlvl: 24,
               monsters: ['oathKnight', 'gargoyle', 'screamMask', 'hangedCorpse'], up: 'chapel1', boss: 'ago' },
    outer:   { id: 'outer',   name: '倒懸之城・外城', event: 'c10', eventAt: 0.6,
               see: { all: '倒掛的街道，墮落者的市集、酒館與法庭；燈籠從地面往天空垂，所有人都在看你身上的黑氣有多濃',
                 knight: '倒掛的街道，墮落者的市集、酒館與法庭；法庭門口坐著一個穿舊院長袍的女人——是第 1 章的無眠院長瑟芙蘭，她墮落後也掉到了這裡，正看著主角，像在等主角過來問她那封信的事',
                 mage: '倒掛的街道，墮落者的市集、酒館與法庭；街角的書攤後面，是當年放逐主角的灰塔導師，他老了很多，攤上擺著一份主角認得的手稿',
                 hunter: '倒掛的街道，墮落者的市集、酒館與法庭；一間當鋪的老闆是當年出高價雇主角進山的中間人，他一眼就認出主角，笑著說他知道院長付的是什麼錢' },
               type: 'field',   ch: 4, style: 'invcity',  w: 46, h: 34, mlvl: 24, dens: 1.3, safe: 10,
               faction: true, monsters: ['fallenCitizen', 'invGuard', 'succubus', 'scavenger'], up: 'lake', side: 'tower1', next: 'palace', wp: true, gen: { wall: 0.36 } },
    tower1:  { id: 'tower1',  name: '斷誓者之塔 第1層', see: '城裡關「不肯墮落的人」的塔，每一間牢房門上都刻著一個誓言',
               type: 'dungeon', ch: 4, style: 'prison', w: 40, h: 30, mlvl: 25, dens: 1.5,
               monsters: ['invGuard', 'chainBeast', 'hangedCorpse'], up: 'outer', down: 'tower2', wp: true },
    tower2:  { id: 'tower2',  name: '斷誓者之塔 第2層', event: 'loen', eventAt: 'last', type: 'dungeon', ch: 4, style: 'prison', w: 40, h: 30, mlvl: 25, dens: 1.5,
               monsters: ['invGuard', 'chainBeast', 'hangedCorpse', 'scavenger'], up: 'tower1', elite: 0.25 },
    palace:  { id: 'palace',  name: '倒懸王宮', event: 'lanxi_met', eventAt: 0.7, see: '尖塔朝下的王宮，水晶吊燈從地板往上長，王座的影子掛在天花板上',
               type: 'field',   ch: 4, style: 'throne', w: 46, h: 34, mlvl: 26, dens: 1.3, safe: 10,
               faction: true, monsters: ['invGuard', 'servant', 'succubus', 'hangedCorpse'], up: 'outer', side: 'memory', down: 'heart1', wp: true, gen: { wall: 0.38 } },
    memory:  { id: 'memory',  name: '回憶迴廊', event: 'c11', eventAt: 'last',
               see: { all: '一條沒有盡頭的走廊，牆上的畫每一幅都是主角的過去',
                 knight: '一條沒有盡頭的走廊，牆上的畫每一幅都是主角的過去：受封那天的白燭、第一次站夜崗的城牆，越往裡走，畫越接近被逐出騎士團的那一夜',
                 mage: '一條沒有盡頭的走廊，牆上的畫每一幅都是主角的過去：灰塔的書庫、第一次點起灰燼之火的手，越往裡走，畫越接近被逐出灰塔的那一夜',
                 hunter: '一條沒有盡頭的走廊，牆上的畫每一幅都是主角的過去：雪地裡的第一頭鹿、鹿角村的鐵匠鋪，越往裡走，畫越接近接下那份差事的那一夜' },
               type: 'dungeon', ch: 4, style: 'memory', w: 36, h: 28, mlvl: 26,
               monsters: ['reflection', 'screamMask'], up: 'palace' },
    heart1:  { id: 'heart1',  name: '深淵之心 第1層', see: '城的最深處，石頭變成了黑色的肉，越往下越像主角記憶裡的地方',
               type: 'dungeon', ch: 4, style: 'abyss', w: 40, h: 30, mlvl: 27, dens: 1.7,
               monsters: ['abyssHand', 'gazeEye', 'reflection'], up: 'palace', down: 'heart2', wp: true },
    heart2:  { id: 'heart2',  name: '深淵之心 第2層', type: 'dungeon', ch: 4, style: 'abyss', w: 40, h: 30, mlvl: 27, dens: 1.7,
               monsters: ['abyssHand', 'gazeEye', 'tentacle', 'reflection'], up: 'heart1', down: 'heart3', wp: true },
    heart3:  { id: 'heart3',  name: '深淵之心 第3層', see: '深淵的最底下，一面黑色的水鏡；鏡子裡站著的，是主角自己',
               type: 'dungeon', ch: 4, style: 'abyss', w: 40, h: 30, mlvl: 28, dens: 1.2,
               monsters: ['abyssHand', 'gazeEye', 'reflection'], up: 'heart2', boss: 'mirror' }
  };
  D.CHAPTERS = { 1: { name: '霜燭修道院', camp: 'camp' }, 2: { name: '沉沙商都', camp: 'camp2' }, 3: { name: '雨港與腐林', camp: 'camp3' }, 4: { name: '倒懸之城', camp: 'camp4' } };
  // 第 2 章開局的懸賞：看第 1 章抉擇三
  D.BOUNTY0 = { ch1_warden: 40, c3_devour: 10, c3_seal: 0 };
  D.SOUTH = {
    lines: ['你跟著一支南下的商隊離開了灰燼荒原。駱駝的鈴聲走了九天，灰燼慢慢變成了沙。',
            '第十天傍晚，七座泉眼圍成的驛站出現在沙丘後面。遠方，沉沙商都的金頂在夕陽裡發亮——城門是關著的。'],
    see: '灰燼慢慢變成沙的九天路程、駝鈴、七泉驛的泉水與帳篷，以及遠方城門緊閉的沉沙商都'
  };
  // 出海（M9-1）：第 2 章抉擇三之後，從傳送點搭灰鷗號去霧雨港
  // 前往鏡湖（M11-1）：看第 3 章抉擇三
  D.LAKE = {
    lines: ['灰鷗號沿著河往內陸開了三天，河道窄到船過不去，剩下的路你用走的。',
            '第五天傍晚，你看見了鏡湖。湖面黑得像一面鏡子，鏡子裡掛著一座倒過來的城。湖岸的舊燈塔下，白燭騎士團的最後一面旗還插著。'],
    see: { c9_hold: '港口靠聖水安穩了，鏡湖的倒影卻越來越清楚；騎士團殘部在湖岸集結，派人到灰鷗號請主角，一路往內陸走到湖岸的舊燈塔',
           c9_self: '主角身上帶著森林的根，一路往內陸走；越靠近鏡湖，根就越癢，湖水對主角起了反應',
           c9_devour: '三個聲音第一次一起說話：「回家吧。」主角自己走到了湖邊，沒有人來請',
           ch3_warden: '主角已經是第三個墮落的聖者；湖面倒影裡的城門為主角打開了，城裡的人在城門口跪迎' },
    log: { c9_hold: '🛡️ 騎士團殘部在湖岸的舊燈塔下紮了營，他們在等你。',
           c9_self: '🌿 你身上的根在發癢。湖水好像認得它們。',
           c9_devour: '🌑 三個聲音一起說：「回家吧。」你的腐化 +3。',
           ch3_warden: '⛧ 湖面倒影裡的城門打開了。城裡的人在門口跪著等你。' },
    devourCorr: 3
  };
  D.SAIL = {
    lines: ['灰鷗號在夜裡離開了沙海邊的小港。船長蘿珊說，往北七天，雨就不會停了。',
            '第八天清晨，霧雨港出現在灰色的海面上。港口的鐵鍊拉起來了——只有掛著慈光會白帆的船能進出。灰鷗號在港外下錨。'],
    see: { c6_seal: '綺菈的事有了結果之後，騎士團殘部收到霧雨港的求救信；一路北上的海、越來越密的雨，以及港外下錨的灰鷗號',
           c6_devour: '第二個聲音在夜裡反覆說著「霧雨港」；無面者找來一艘不問來歷的走私船，一路北上的海、越來越密的雨',
           ch2_warden: '主角成了第二個墮落的聖者；霧雨港貼出了驅逐令，畫像上寫著「瘟疫的化身」；港外下錨的走私船，以及霧裡傳來的、只有主角聽得懂的樹的聲音' },
    kiraGold: 1500,                 // 綺菈活著：她用王室的錢替你付了船資，多的給你
    kiraRing: 'u_kira_ring',        // 綺菈不在了：艾絲黛把她的戒指交給你
    kiraLog: { alive: '💰 綺菈的信裡夾著一張金頂宮的匯票：「船資我付了。剩下的，拿去用。」', gone: '💍 艾絲黛把一枚金戒指放進你手裡：「她要我交給你。她說，你會知道為什麼。」' }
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
              deathLog: ['瑟芙蘭跪了下來。她的眼睛第一次變回人的顏色。', '「我只是……想救他們。」', '她的胸口浮出一顆跳動的黑色核心。'] },
    // ---------- 第 2 章（M8-3）----------
    // knock：命中時可能把你撞退一格；revive：死後 3 回合內可能爬起來一次；burrow：埋在沙裡，靠近 2 格才現身
    // poisonBurst：死亡時爆出毒霧；enrage：血少時喝黑琥珀變狂暴；guard：懸賞「通緝」以上才主動攻擊
    // res：元素抗性（負數＝弱點）；curse：命中讓你受到的傷害 +20%；behind：會鑽進沙裡，從你身後冒出來
    sandRaider: { name: '沙盜',     ch: '🏴', hp: [18, 24], dmg: [3, 6], xp: 16 },
    scorpion:   { name: '沙蠍',     ch: '🦂', hp: [12, 16], dmg: [2, 5], xp: 16, fast: true, poison: true },
    camelBeast: { name: '墮落駝獸', ch: '🐪', hp: [40, 50], dmg: [5, 9], xp: 28, slow: true, knock: true, fallen: true },
    mummy:      { name: '乾屍',     ch: '🧟', hp: [20, 26], dmg: [3, 6], xp: 18, undead: true, revive: true },
    crawler:    { name: '運河爬蟲', ch: '🪲', hp: [16, 22], dmg: [4, 7], xp: 18, burrow: true },
    bloater:    { name: '毒囊屍',   ch: '🤢', hp: [22, 28], dmg: [2, 4], xp: 18, slow: true, undead: true, poisonBurst: true },
    addict:     { name: '琥珀成癮者', ch: '🧪', hp: [12, 16], dmg: [5, 8], xp: 18, enrage: true, fallen: true },
    guard:      { name: '城衛',     ch: '💂', hp: [28, 34], dmg: [5, 8], xp: 24, guard: true },
    golem:      { name: '鹽晶魔像', ch: '🗿', hp: [46, 56], dmg: [6, 10], xp: 30, slow: true, res: { cold: 50, fire: -30 } },
    mummyPriest:{ name: '木乃伊祭司', ch: '🪬', hp: [16, 20], dmg: [2, 5], xp: 26, ranged: true, undead: true, curse: true },
    sandFiend:  { name: '流沙魔',   ch: '👹', hp: [24, 30], dmg: [5, 8], xp: 26, behind: true, fallen: true },
    // ---------- 第 3 章（M9-3）----------
    // cult：慈光會的人（M9-7 照抉擇與「根」決定敵對或中立）；plague：命中可能讓你染疫（M9-5）
    // dive：漲潮時潛進水裡（打不到、回血），退潮浮上來；entangle：命中後你下一回合不能移動；spore：死掉時留下 3 回合的毒霧；sprout：倒下時可能長出藤蔓
    dockWorker:   { name: '碼頭苦力',   ch: '🪝', hp: [20, 26], dmg: [4, 7],  xp: 18, cult: true },
    drowned:      { name: '溺屍',       ch: '🫧', hp: [24, 30], dmg: [4, 7],  xp: 20, slow: true, undead: true, plague: true, dive: true },
    crab:         { name: '巨蟹',       ch: '🦀', hp: [44, 54], dmg: [6, 10], xp: 30, slow: true, dive: true, res: { cold: 30 } },
    eel:          { name: '海鰻',       ch: '🐍', hp: [16, 22], dmg: [5, 8],  xp: 22, fast: true, dive: true },
    cultist:      { name: '慈光會信徒', ch: '🕯️', hp: [20, 26], dmg: [4, 7],  xp: 20, cult: true },
    ratSwarm:     { name: '灰鼠群',     ch: '🐀', hp: [10, 14], dmg: [2, 5],  xp: 14, fast: true, plague: true },
    sproutPatient:{ name: '長枝芽的病人', ch: '🌱', hp: [24, 30], dmg: [3, 6], xp: 20, slow: true, plague: true, sprout: true },
    choirNun:     { name: '唱詩修女',   ch: '🎶', hp: [16, 20], dmg: [2, 5],  xp: 26, ranged: true, healer: true, cult: true, healVerb: '唱起聖詩' },
    hospKnight:   { name: '救護騎士',   ch: '🛡️', hp: [34, 42], dmg: [6, 10], xp: 30, cult: true },
    faceTree:     { name: '樹人臉',     ch: '🌳', hp: [36, 44], dmg: [4, 7],  xp: 26, still: true, ranged: true, entangle: true },
    sporeShroom:  { name: '毒菇',       ch: '🍄', hp: [18, 24], dmg: [2, 4],  xp: 18, still: true, poison: true, spore: true },
    rootBeliever: { name: '根之信徒',   ch: '🌿', hp: [26, 32], dmg: [5, 8],  xp: 26, cult: true, entangle: true, sprout: true },
    vine:         { name: '藤蔓',       ch: '🪢', hp: [10, 14], dmg: [3, 5],  xp: 6,  still: true, entangle: true },
    // ---------- 第 4 章（M11-3）----------
    // mimic：照你上一步的方向走；scream：7 格內每 8 回合尖叫一次（理智 −6）；gaze：你站在牠 6 格內的直線上，每回合理智 −1
    // hang：躲在天花板看不到，你走到旁邊才掉下來，第一下必定命中；steal：命中時拿走你身上一個增益；chain：3 格內甩鎖鏈，命中把你拉近一格
    // cityf：倒懸之城的墮落者，在外城、王宮看你的腐化決定敵友（D.CITY_FACTION）
    reflection:   { name: '湖中倒影',   ch: '🪞', hp: [22, 28], dmg: [5, 8],  xp: 26, mimic: true },
    screamMask:   { name: '尖叫的面具', ch: '😱', hp: [14, 18], dmg: [3, 6],  xp: 24, ranged: true, scream: true },
    oathKnight:   { name: '斷誓的聖騎士', ch: '⚔️', hp: [40, 48], dmg: [6, 10], xp: 34, fallen: true },
    gargoyle:     { name: '聖者石像',   ch: '🗿', hp: [46, 56], dmg: [6, 9],  xp: 30, slow: true, res: { cold: 30, fire: 30 } },
    fallenCitizen:{ name: '墮落市民',   ch: '🔪', hp: [18, 24], dmg: [4, 7],  xp: 20, fallen: true, cityf: true },
    succubus:     { name: '夢魔',       ch: '😈', hp: [20, 26], dmg: [5, 8],  xp: 28, fast: true, fallen: true, curse: true, cityf: true },
    scavenger:    { name: '拾荒者',     ch: '🎒', hp: [18, 24], dmg: [4, 7],  xp: 24, fast: true, steal: true, cityf: true },
    invGuard:     { name: '倒懸衛士',   ch: '🪖', hp: [30, 38], dmg: [5, 9], xp: 30, fallen: true, cityf: true },
    chainBeast:   { name: '鎖鏈怪',     ch: '⛓️', hp: [28, 34], dmg: [4, 7],  xp: 30, chain: true },
    hangedCorpse: { name: '倒吊的屍體', ch: '💀', hp: [22, 28], dmg: [5, 8],  xp: 26, undead: true, hang: true },
    gazeEye:      { name: '凝視之眼',   ch: '👁️', hp: [26, 32], dmg: [4, 7],  xp: 28, still: true, ranged: true, gaze: true },
    abyssHand:    { name: '深淵之手',   ch: '🖐️', hp: [30, 38], dmg: [5, 9],  xp: 26, still: true, entangle: true },
    // ---------- 第 4 章首領（M11-4）----------
    ago: { name: '第一位斷誓者・亞戈', reveal: { all: '他最後說：深淵裡沒有怪物，只有人丟掉的自己；三百年前，他是第一個把自己丟進去的人' }, ch: '🗡️', hp: [180, 190], dmg: [7, 11], xp: 1700, boss: true, fallen: true,
           deathLog: ['亞戈單膝跪進水裡，碎掉的光環沉了下去。', '「你以為深淵裡住著怪物？」他笑了，「深淵裡只有人丟掉的自己。我丟得最早，所以我在最底下等了三百年。」', '📜 他身上最後一道沒斷的鎖鏈上，蠟封寫著：「我發誓，永遠不放下這把劍。」'] },
    mirror: { name: '倒影', reveal: { all: '倒影碎掉前，用主角自己的聲音說：你每一次背棄誓言，都把一部分的自己丟進了這裡' }, ch: '🪞', hp: [220, 230], dmg: [7, 11], xp: 2600, boss: true, phases: true,
           deathLog: ['倒影的臉裂開，裂縫裡還是你的臉。', '「你每一次背棄誓言，都把一部分的自己丟進了這裡。」它用你的聲音說，「現在你要拿我怎麼辦？」'] },
    echo: { name: '倒影', ch: '👤', hp: [44, 52], dmg: [6, 9], xp: 0 },
    // ---------- 第 3 章首領（M9-4）----------
    captain: { name: '溺死的船長', reveal: { all: '他的航海日誌寫著：第一批聖水不是從救護院來的，是從森林裡運出港口的' }, ch: '⚓', hp: [115, 125], dmg: [5, 8], xp: 450, boss: true, undead: true, dive: true, plague: true,
              deathLog: ['船長的身體散成一灘帶著海藻的黑水，提燈裡的綠火晃了一下，熄了。', '📜 他懷裡泡爛的航海日誌還看得出幾行字：「第一批貨，從森林的河口裝上船。貨單寫的是——聖水。」'] },
    anselia: { name: '慈光院長・安瑟拉', reveal: { all: '她到最後都在微笑：她說喝下聖水的人不會再痛了，森林會替他們記得一切' }, ch: '☀️', hp: [210, 220], dmg: [5, 8], xp: 1400, boss: true, cult: true, phases: true,
              deathLog: ['安瑟拉的根一條條斷開，她跪倒在樹根之間，臉上還帶著那個平靜的微笑。', '「你聽……森林在唱歌。你也會聽見的。」', '樹根往後退，裂縫深處，第三道封印的核心浮了上來，被根纏得密密麻麻，正在發光。'] },
    servant:    { name: '買下的僕從', ch: '🗡️', hp: [20, 24], dmg: [4, 7], xp: 10, fallen: true, cityf: true },
    bountyHunter: { name: '賞金獵人', ch: '🎯', hp: [22, 26], dmg: [5, 8], xp: 30, fast: true },
    // ---------- 第 2 章首領（M8-4）----------
    thirster: { name: '渴死者', reveal: { all: '他死前一直在喊：黑琥珀是從王宮裡流出來的' }, ch: '🏜️', hp: [110, 120], dmg: [5, 9], xp: 220, boss: true, undead: true,
              deathLog: ['渴死者的身體一節一節塌成沙堆，最後一句還是「水……」。', '📜 他懷裡的貨單上蓋著金頂宮的印：黑琥珀，是從王宮裡流出來的。'] },
    regent: { name: '攝政・瓦洛斯', reveal: { all: '他倒下前說：封印遲早會壞，他只是想在那之前把「鑰匙」賣個好價錢' }, ch: '⚖️', hp: [190, 200], dmg: [7, 11], xp: 900, boss: true, fallen: true, phases: true,
              deathLog: ['瓦洛斯跪在沙裡，手裡還攥著拍賣槌。', '「封印遲早會壞的……至少讓它值點錢。」', '裂縫深處，第二道封印的核心浮了上來，正在發光。'] }
  };
  // 渴死者：每 drainEvery 回合吸走 drainR 格內所有人的生命；血少於 sprayAt 後每 sprayEvery 回合噴沙，把身邊變成流沙
  D.THIRSTER = { drainEvery: 5, drainR: 3, sprayAt: 0.4, sprayEvery: 7, sprayR: 2,
    lines: { drain: '渴死者張開乾裂的嘴，你身上的水分被往他那邊抽過去！', spray: '渴死者的身體裂開，沙子噴得到處都是——腳下的地陷成了流沙！', half: '「水……給我水……」他的皮膚一片片剝落成沙。' } };
  // 攝政瓦洛斯三階段：拍賣官 → 流沙之軀 → 裂縫
  D.REGENT = { phase2: 0.65, phase3: 0.30, summonEvery: 6, summonN: 2, summonMax: 4, guardRed: 0.5, pillarEvery: 4,
    lines: ['', '「各位，今晚最後一件拍品——」瓦洛斯敲下拍賣槌，「先把這位不請自來的客人處理掉。」',
      '瓦洛斯仰頭灌下一整瓶純黑琥珀。他的身體開始崩成流沙，每一步都在地上留下陷坑。',
      '瓦洛斯的手按進封印的裂縫裡——整座聖所颳起沙暴，裂縫開始往外噴沙！'] };
  // 溺死的船長：漲潮時潛到海水裡（打不到、回血）；退潮浮上來，每 summonEvery 回合叫出溺屍
  D.CAPTAIN = { summonEvery: 8, summonN: 1, summonMax: 4,
    lines: { dive: '船長沉進了漲上來的海水裡。水面下有一盞綠色的燈在移動。', rise: '海水退了。船長從水裡站起來，提燈的綠火亮得刺眼。',
             summon: '船長舉起提燈：「全員，歸艙！」{n} 具溺屍從水裡爬了出來。', start: '「又一個來搶貨的……這批貨，誰都別想動。」' } };
  // 慈光院長安瑟拉三階段：院長（唱詩修女）→ 喝下最純的聖水（長根不動、藤蔓遠攻、預告纏根）→ 跟森林連在一起（房間外圈一圈圈長成樹）
  D.ANSELIA = { phase2: 0.65, phase3: 0.30, nuns: 3, nunRed: 0.2, nunDmg: 0.6, choirEvery: 4, choirPct: 0.02,
    rootEvery: 3, closeEvery: 5, arena: 7, minR: 3, closeBonus: 8,
    lines: ['', '安瑟拉張開雙臂：「孩子們，為我們的客人唱一首吧。」三名唱詩修女圍到她身邊，開始唱聖詩。',
      '安瑟拉喝下一整瓶發光的聖水。她的腳長進了地裡，粗大的根從裙襬底下鑽出來——她不會再移動了。',
      '安瑟拉把手按在樹根上：「森林，帶我們回家。」整座聖所的樹開始往中間長，四周的空間一圈一圈地被吃掉。'],
    choir: '唱詩修女一起唱起聖詩，安瑟拉的傷口在光裡合了起來（+{h}）。',
    root: '你腳邊的地面裂開，有根要鑽出來了——快離開那一圈！',
    close: '樹根從外圈長進來，最外面一圈的地面變成了樹牆。（她越來越躲不開了：受到的傷害 +{b}%）' };
  // 第一位斷誓者・亞戈：每掉 25% 血說出一個違背的誓言、拿走你身上一個增益；沒有增益可拿就理智 −noBuffSan
  D.AGO = { steps: [0.75, 0.5, 0.25], noBuffSan: 10,
    start: '水底的祭壇前，一個穿著長滿藤壺的聖騎士鎧甲的人慢慢站起來：「又一個來立誓的？」',
    oaths: ['「我發誓守護白晝城的每一盞燈。」——他說完，伸手往你身上一抓。', '「我發誓永遠不對同袍拔劍。」——他的手指穿過你的護身光。',
            '「我發誓，我的劍只為弱者而揮。」——他笑了，把你身上剩下的光撕下來。'],
    took: '你身上的{b}被他扯了下來，捏碎在手裡。', none: '你身上已經沒有東西可以拿了——他把那句誓言直接塞進你的腦子裡。' };
  // 倒影三階段：你的樣子（用你的技能）→ 你帶過的人（傭兵的倒影，自己躲後面補血）→ 天地翻轉（兩層格子輪流變成深淵）
  D.MIRROR = { phase2: 0.65, phase3: 0.30, skillEvery: 3, skillMult: 1.6, skillR: 6, echoes: 2, echoRed: 0.3, healEvery: 4, healPct: 0.15,
    flipEvery: 4, flipSan: 3, flipR: 7,
    lines: ['', '深淵最底下的水鏡裡，走出來的是你自己——一樣的裝備，一樣的傷疤，只是顏色全反了過來。「你來了。」它用你的聲音說。',
      '倒影往後退進黑暗裡：「你一個人走不到這裡的。讓我看看是誰陪你走過來的。」黑水裡站起了熟悉的身影。',
      '倒影把手按在地上，整個房間翻了過來——你腳下的地板一塊塊沉進深淵，又從另一邊浮上來。'],
    skill: '倒影用出了你的「{s}」！', heal: '倒影朝它叫出來的人伸手，黑色的水流回他們的傷口（+{h}）。',
    warn: '腳下的地面開始傾斜——下一回合，發光的那一層會翻進深淵！', flip: '整個房間翻了過來。', pushed: '你腳下的地板翻進了深淵，你摔到旁邊的地上，腦子裡一陣嗡鳴。' };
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
  // ---------- 第 2 章事件（M8-7）----------
  D.EVENTS.note_caravan = { title: '失蹤的商隊', icon: '🐪',
    text: '失蹤的商隊全死了。貨箱被撬開，裡面是一瓶瓶黑色的琥珀。\n倒在一旁的沙盜，眼睛和霜燭修道院裡的修士一樣，是黑的。',
    opts: [{ t: '帶一瓶回去給艾絲黛看', fx: { flag: 'note_caravan' } }] };
  D.EVENTS.note_pass = { title: '運河底的鐵柵', icon: '🪨',
    text: '鐵柵被人從城裡那一側鋸開了，鋸口還很新。柵欄上掛著一塊沒有名字的通行牌。\n有人希望外面的人進城。',
    opts: [{ t: '收下通行牌，從運河爬進城', fx: { flag: 'note_pass' } }] };
  D.EVENTS.kira = { title: '逃出宮的女王', icon: '👑',
    text: '最深的那間墓室裡，一個穿著破舊王袍的年輕女人背靠著石棺。她的鎖骨上有一道發光的印記，和封印的紋路一模一樣。\n「你也是來買我的嗎？」她說，「還是來搶的？」',
    opts: [{ t: '「我是來帶你出去的。」', fx: { flag: 'kira_met' }, log: '她看了你很久，然後伸出手。「叫我綺菈。……先說好，我不會再讓任何人替我決定任何事。」' }] };
  D.EVENTS.c4 = { title: '抉擇一　黑琥珀倉庫', icon: '🔥', choice: true,
    text: '下城區最深的倉庫裡，黑琥珀堆到天花板。整條街的人靠它活，也靠它死。\n倉庫的帳本上蓋著金頂宮的印。',
    opts: [
      { t: '燒掉倉庫', d: '懸賞 +20。下城區的成癮者從此少了一大半，但很多人失去了生計。', fx: { flag: 'c4_burn', bounty: 20 },
        log: '火燒了一整夜。甜膩的煙籠罩下城區，有人在火光裡哭，也有人在笑。' },
      { t: '據為己有', d: '腐化 +6。拿到 5 瓶黑琥珀。', fx: { flag: 'c4_take', corr: 6, amber: 5 },
        log: '你挑了最純的幾瓶收進行囊。瓶身是溫的，像在等你。' },
      { t: '交給麥琳研究', d: '之後每次從野外回七泉驛，麥琳會做一瓶解藥給你（腐化 −3）。', fx: { flag: 'c4_study' },
        log: '麥琳捧著樣本，眼鏡後面的眼睛亮得嚇人：「給我時間，我能把它反過來煉。」' }
    ] };
  D.EVENTS.c5 = { title: '抉擇二　鹽礦的債奴', icon: '⛓️', choice: true,
    text: '礦工們被腳鐐鎖在一起，在鹽壁裡挖黑色的琥珀。他們欠王宮的債，三輩子都還不完。\n礦脈最深處，有個聲音在叫你的名字。',
    opts: [
      { t: '放走礦工', d: '懸賞 +25。一部分礦工投靠七泉驛，艾絲黛的價格便宜一成。', fx: { flag: 'c5_free', bounty: 25 },
        log: '你砸開最後一副腳鐐。礦工們沒有歡呼，只是一個接一個走出礦道，走進陽光裡。' },
      { t: '接手鹽礦', d: '每次從野外回七泉驛，礦上會送來一筆金幣；但每一次腐化 +1。', fx: { flag: 'c5_run' },
        log: '你把礦主的印章收進懷裡。礦工們的腳鐐沒有解開，只是換了一個主人。' },
      { t: '跟礦脈深處的聲音交換', d: '腐化 +8。獲得 1 技能點，並解鎖墮落系技能。', fx: { flag: 'c5_trade', corr: 8, skillPts: 1 },
        log: '聲音說的話你一個字都聽不懂，但你的身體聽懂了。' }
    ] };
  D.EVENTS.c6 = { title: '抉擇三　第二封印', icon: '🖤', choice: true,
    text: '第二封印的核心從裂縫裡浮上來。綺菈站在你身邊，鎖骨上的印記和核心一起跳動。\n「它要的是我的血，」她說，「我知道。」',
    opts: [
      { t: '以女王的血封印', d: '要付出多少，由綺菈自己決定。獲得 1 技能點。', fx: { flag: 'c6_seal', skillPts: 1 },
        log: '綺菈握住你的手，把另一隻手按在核心上。' },
      { t: '吞噬核心', d: '腐化 +15。獲得 2 技能點，墮落之力再深一層。', fx: { flag: 'c6_devour', corr: 15, skillPts: 2 },
        log: '核心在你嘴裡化開，是沙子和蜜的味道。七個聲音裡的第二個醒了。' },
      { t: '取代封印的看守者', d: '只有墮落的人才能做到。沉沙商都從此是你的第二座城：懸賞歸零，城衛向你低頭。', need: { stage: 4 }, fx: { flag: 'ch2_warden' },
        log: '你在裂縫邊坐下。商都裡每一個喝過黑琥珀的人，同時抬起頭，望向金頂宮。' }
    ] };
  // ---------- 第 3 章事件與抉擇（M9-7）----------
  D.EVENTS.note_queue = { title: '排隊領聖水的人', icon: '💧',
    text: '碼頭盡頭搭著一座白棚子，排隊的人從棚子一路排進雨裡。每個人領到一小瓶發光的水，當場喝掉，臉上的灰斑就淡了。\n一個孩子把瓶子舉給你看：「喝了就不會死喔。」他的手背上，有一條白色的細根。',
    opts: [{ t: '把這件事記下來，帶回船上', fx: { flag: 'note_queue' }, log: '蘿珊聽完只說了一句：「三十年了，港裡沒有人敢不喝。」' }] };
  D.EVENTS.note_ship = { title: '第一批聖水的船', icon: '⛵',
    text: '退潮露出的最大那艘沉船，船艙裡堆滿了空瓶子，瓶底結著一層發光的沉澱。\n艙壁上用刀刻著一行字：「貨是從森林的河口裝的，不是從救護院。別喝。」',
    opts: [{ t: '撬下那塊艙板', fx: { flag: 'note_ship' }, log: '麥琳把艙板翻來覆去看了很久：「三十年前就有人知道了。」' }] };
  D.EVENTS.c7 = { title: '抉擇一　慈光會的遊行', icon: '🕯️', choice: true,
    text: '白袍的信徒唱著聖詩走過下港區，隊伍中間押著一串人——都是不肯喝聖水的。他們要被送進救護院「接受恩典」。\n路邊的人低著頭，沒有人看他們。',
    opts: [
      { t: '擋下遊行', d: '下港區的信徒從此敵對；被押的人上了灰鷗號，蘿珊的價格便宜一成。', fx: { flag: 'c7_block' },
        log: '你踹翻了押人的推車。聖詩停了。被押的人跟著你一路跑回碼頭，蘿珊罵了一聲，還是放下了跳板。' },
      { t: '混進遊行', d: '腐化 +3，身上的根長一階；之後進救護院 1 層，敵人少一半（你被當成自己人）。', fx: { flag: 'c7_join', corr: 3, root: 1 },
        log: '你從路邊接過一瓶聖水，喝下去，走進隊伍裡。聖詩很好聽。你的手背開始發癢。' },
      { t: '把真相說出來', d: '看你身上的腐化：還乾淨的話群眾會動搖；墮落了的話，群眾會把你當成瘟疫的化身。', fx: { flag: 'c7_truth' },
        log: '你站上推車，把沉船裡看到的、救護院裡長出來的，一件一件說出來。' }
    ] };
  // 說出真相的結果：腐化 calmMax 階以下，下港區信徒少一半；huntMin 階以上，整個港口的信徒敵對、下港區多一群精英
  D.C7_TRUTH = { calmMax: 1, huntMin: 4,
    calm: '人群安靜下來。有幾個信徒放下了手裡的瓶子，看著自己的手背，轉身走了。下港區的白袍少了一半。',
    hunt: '有人尖叫：「瘟疫的化身！」整條街的信徒都轉過身來。從今天起，霧雨港每一個慈光會的人都認得你的臉。',
    mid: '人群聽完，沉默了一下，然後繼續唱歌。遊行從你身邊走了過去。' };
  D.EVENTS.seth = { title: '禁閉室裡的醫生', icon: '🩺',
    text: '救護院最深處有一間上了三道鎖的禁閉室。裡面坐著一個戴鳥嘴面具的男人，身邊一瓶聖水都沒有。\n「你身上有外面的雨味，」他說，「不是來送聖水的。那就是來找我的。」',
    opts: [{ t: '「蘿珊要我帶你回去。」', fx: { flag: 'seth_saved' }, log: '賽斯站起來，拍掉面具上的灰：「那個女人還欠我三瓶酒。走吧。」他跟你回到了灰鷗號。' }] };
  D.EVENTS.vio = { title: '樹邊的守林人', icon: '🌿',
    text: '霧裡有個女人靠著一棵老樹站著。她的左半邊身體已經是樹皮，枝葉從肩膀長出來，和那棵樹連在一起。\n「你身上有封印的味道，」她說，「第一座、第二座。你是來找第三座的。」',
    opts: [{ t: '「告訴我森林的事。」', fx: { flag: 'vio_met' }, log: '「我叫薇歐。雨之聖者是我的祖先。」她摸了摸身邊的樹，「我還能走的時候，去你的船上找你。」' }] };
  D.EVENTS.c8 = { title: '抉擇二　封鎖的疫村', icon: '🏚️', choice: true,
    text: '木柵裡的村子沒有分到聖水。屋簷下躺著咳出灰的人，活著的人看著柵外，一句話也不說。\n村子中央有一棵很老的樹，樹幹上浮著好幾張臉。其中一張在對你說話。',
    opts: [
      { t: '分聖水給他們', d: '他們活下來，但會變成森林的根，第三封印更穩：腐林各區的怪物少兩成。', fx: { flag: 'c8_give' },
        log: '你把能找到的聖水全分了出去。他們喝下去，咳嗽停了，臉上有了血色。有個老人看著自己手背上冒出的根，笑了。' },
      { t: '燒掉村子', d: '腐化 +6；阻止灰疫從這裡擴散，之後你染疫的機率減半。', fx: { flag: 'c8_burn', corr: 6 },
        log: '火從木柵燒起來。沒有人逃。灰燼混在雨裡落下來，是灰色的。' },
      { t: '跟樹的聲音交換', d: '腐化 +8。獲得 1 技能點，並解鎖墮落系技能。', fx: { flag: 'c8_trade', corr: 8, skillPts: 1 },
        log: '那張臉說：「把你的一點點給我，我把我的一點點給你。」你伸出手，樹皮是溫的。' }
    ] };
  D.EVENTS.c9 = { title: '抉擇三　第三封印', icon: '🌳', choice: true,
    text: '第三封印的核心浮在裂縫上，被無數條根纏住——每一條根，都連著一個喝過聖水的人。\n封印靠他們撐著。斬斷根，他們會痊癒；封印也會沒有東西撐。',
    opts: [
      { t: '讓根繼續撐著', d: '封印穩了，港口的人一輩子離不開聖水。獲得 1 技能點。薇歐留在森林。', fx: { flag: 'c9_hold', skillPts: 1 },
        log: '你把手從根上拿開。核心慢慢沉回裂縫，根一條一條收緊。遠方的港口，有人在唱聖詩。' },
      { t: '斬斷根，由自己當根', d: '全港痊癒，聖水從此不再出現；你代替他們撐住封印：最大生命永久 −10%。獲得 1 技能點。薇歐自由了。', fx: { flag: 'c9_self', skillPts: 1 },
        log: '你一刀一刀斬斷所有的根，然後把自己的手按在核心上。有東西從你的手心長進去。很痛。港口那頭，雨停了一下。' },
      { t: '吞噬核心', d: '腐化 +15。獲得 2 技能點，墮落之力再深一層。', fx: { flag: 'c9_devour', corr: 15, skillPts: 2 },
        log: '核心在你嘴裡碎開，是泥土和雨水的味道。七個聲音裡的第三個醒了。' },
      { t: '取代封印的看守者', d: '只有墮落的人才能做到。腐林從此是你的第三座城：腐林各區的怪物不再攻擊你，身上的根直接長到第三階。', need: { stage: 4 }, fx: { flag: 'ch3_warden' },
        log: '你在裂縫邊坐下，讓根爬上你的腳。整座森林同時安靜下來，像在等你說話。' }
    ] };
  D.CH3_END = ['深淵第三次叫出了你的身分。', '「倒懸之城已經翻過來了。」', '【第 3 章　完】'];
  // ---------- 第 4 章事件與抉擇（M11-7）----------
  // see：交給 AI 的「這一幕要寫出」；seeBy：照職業給不同的畫面（職業個人線）
  D.EVENTS.note_lake = { title: '湖面上的遺物', icon: '🪞',
    text: '湖面上漂著一大片東西：斷掉的旗桿、半截聖像、一頂騎士盔、一個孩子的木馬。全都是乾的，像剛放上去。\n你低頭看。腳下那座倒過來的城裡，有一扇窗亮著燈。窗後有人在看你。',
    opts: [{ t: '撿起那頂騎士盔', fx: { flag: 'note_lake' }, see: '湖面上漂著三百年來各地失蹤的人留下的東西，全都是乾的；主角撿起一頂騎士盔，盔裡刻著派進城的斥候隊長的名字。倒影裡的城有一扇窗亮著燈，窗後有人在看主角',
      log: '盔裡刻著一個名字——是蕾雅娜派進城的斥候隊長。盔是乾的。你再低頭，那扇窗的燈熄了。' }] };
  D.EVENTS.note_chapel = { title: '七個名字的祭壇', icon: '⛪',
    text: '祭壇上刻著立下大誓約的七位聖者。第四個名字被人用刀刮掉了，刮痕底下還看得出一個「燈」字。\n祭壇背面刻著另一行字，刻得很淺，像是怕被人看見：「城沒有升天。城沉下去了。她跟著城一起沉。」',
    opts: [{ t: '把那行字拓下來', fx: { flag: 'note_chapel' }, see: '沉沒的聖堂祭壇上刻著七位聖者的名字，第四個被刮掉，底下看得出一個「燈」字；祭壇背面刻著：白晝城沒有升天，是沉下去了，第四位聖者跟著城一起沉，從裡面當蓋子',
      log: '你把紙按在石頭上，用炭筆一點一點拓。紙上浮出來的字，比刻在石頭上的還清楚。' }] };
  D.EVENTS.c10 = { title: '抉擇一　斷誓宴', icon: '🍷', choice: true,
    text: '外城的法庭今晚擺了宴。長桌從地面一路倒掛到天上，每個座位前都放著一杯黑酒。\n想進內城的人，得站上桌子，說出自己違背過的誓言當入城費。說完，整座城都會記得。\n所有人都轉過頭來看你。',
    opts: [
      { t: '說真話', d: '說出你自己違背的誓言。理智 −30；城裡的人從此把你當自己人（墮落者中立的機會再高一階）。', fx: { flag: 'c10_truth', san: -30 },
        see: '主角站上長桌，親口說出自己這一生違背的那個誓言（照主角的職業與前三章的經歷）；說完整座城安靜下來，然後有人舉杯——城裡的人從此把主角當成自己人。說出口的那一刻很痛，像把自己挖開',
        log: '你說完了。很久沒有人說話。然後最近的那個人舉起杯子，對你點了點頭。' },
      { t: '說謊', d: '編一個誓言騙過他們。腐化 +3；之後每次進外城，有 25% 機會被識破，多一群敵對的精英。', fx: { flag: 'c10_lie', corr: 3 },
        see: '主角站上長桌，編了一個沒有違背過的誓言；滿座的墮落者聽完，沒有人拆穿，可是坐在最裡面的書記模樣的人在本子上畫了一個記號',
        log: '你說得很順。順到你自己都差點信了。有人在桌子最裡面，翻過一頁本子。' },
      { t: '交出同伴的秘密', d: '說出營地某人的斷誓當入城費。腐化 +6；那位同伴之後會對你冷淡（是誰由你在文字裡決定）。', fx: { flag: 'c10_betray', corr: 6 },
        see: '主角不說自己的，改說營地裡某位同伴違背過的誓言當入城費。是哪一位、說了什麼，由玩家在文字裡決定；如果玩家還沒說是誰，演到主角開口之前停下，讓玩家說。那位同伴之後知道了，對主角冷淡',
        log: '你說的不是你自己的。滿座的人笑了，笑得很開心。「這個好，」有人說，「這個比自己的還值錢。」' }
    ] };
  D.EVENTS.loen = { title: '塔頂的書記官', icon: '📜',
    text: '斷誓者之塔最深處的牢房裡沒有鐵鍊，只有一張桌子、一盞燈，和堆到天花板的本子。\n一個四十歲上下的男人在寫字。他沒有抬頭：「斥候隊長在第七本，第三百一十二頁。他的誓言是『絕不丟下隊員』。你要我念給你聽嗎？」',
    opts: [{ t: '「跟我走。」', fx: { flag: 'loen_saved' }, see: '斷誓者之塔最深處的牢房：書記官洛恩替城裡每個墮落者記下他們違背的誓言，三百年，自己卻一直不肯墮落，被關在這裡。他翻出斥候隊長的那一頁——隊長丟下了隊員，自己走進了城。洛恩把本子收好，跟主角走',
      log: '洛恩把筆插回筆筒，抱起最上面那本：「這本我帶著。其他的，城會替我記。」他跟你回到了營地。' }] };
  D.EVENTS.c11 = { title: '抉擇二　回憶迴廊', icon: '🖼️', choice: true,
    text: '走廊盡頭的畫是那一夜。畫框裡的風吹到了你的臉上，你聞到了那天的味道。\n一個跟你一模一樣的聲音說：「這次，你可以不一樣。」',
    textBy: {
      knight: '走廊盡頭的畫是那一夜：霜燭修道院的院長室，你被押進來，桌上放著那封偽造的信。瑟芙蘭院長看著你，這一次，她先開口了。\n一個跟你一模一樣的聲音說：「這次，你可以不一樣。」',
      mage: '走廊盡頭的畫是那一夜：灰塔的審判廳，你的論文被丟進火盆。導師站在你身後，手裡拿著另一份一模一樣的手稿。\n一個跟你一模一樣的聲音說：「這次，你可以不一樣。」',
      hunter: '走廊盡頭的畫是那一夜：上山前的酒館，中間人把一袋金子推到你面前，說這是「修道院付的」。你那時沒問是什麼錢。\n一個跟你一模一樣的聲音說：「這次，你可以不一樣。」' },
    seeBy: {
      knight: '回憶迴廊重演主角被逐出騎士團的那一夜。瑟芙蘭院長墮落後也掉到了這座城裡，她在回憶裡終於說出：偽造那封信時挑上主角，是因為主角是整個騎士團裡唯一會相信她的人',
      mage: '回憶迴廊重演主角被逐出灰塔的那一夜。當年放逐主角的灰塔導師也在這座城裡，他在回憶裡承認：那篇被禁的論文，其實是他自己先寫的',
      hunter: '回憶迴廊重演主角接下那份差事的那一夜。當年出高價雇主角進山的中間人在這座城裡開店，他在回憶裡說出：院長付的錢，是賣掉鹿角村的錢' },
    opts: [
      { t: '拒絕改寫', d: '記住真相。獲得 1 技能點，理智回滿。', fx: { flag: 'c11_refuse', skillPts: 1, sanFull: true },
        see: '主角拒絕改寫那一夜，讓它照原本的樣子發生完；畫一幅一幅暗下去，走廊變得很安靜，主角的腦子是清醒的',
        log: '你看著那一夜照原本的樣子發生完。畫暗了。你很清醒，清醒得有點冷。' },
      { t: '在回憶裡過一夜', d: '過一次沒有背誓的人生。屬性點 +5，但深淵知道了你最軟的地方：理智上限 −10。', fx: { flag: 'c11_night', attrPts: 5 },
        see: '主角在回憶裡過了一夜沒有背誓的人生——那一夜沒有發生，主角照原本的路走下去，過得很好；天亮時畫框把主角推了出來，主角記得那種感覺，也知道深淵從此知道了主角最想要什麼',
        log: '天亮的時候，畫框把你推了出來。你記得那種感覺。深淵也記得。' },
      { t: '把記憶交給深淵', d: '腐化 +8。獲得 1 技能點，並解鎖墮落系技能。', fx: { flag: 'c11_give', corr: 8, skillPts: 1 },
        see: '主角把那一夜整段交給深淵；畫框裡的畫變成一片黑，主角想不起那一夜的細節了，只剩下一種被拿走東西的空，還有一股新的力量',
        log: '你伸手按在畫上。畫是溫的。等你把手拿開，畫框裡只剩一片黑，你也想不起那一夜是什麼顏色了。' }
    ] };
  D.EVENTS.lanxi_met = { title: '王座上的燈', icon: '🏮',
    text: '王座倒掛在天花板上，坐在上面的女人卻像坐在地上一樣安穩。她手裡提著一盞燈，燈火往下燒。\n「我聽了三百年的斷誓，」她說，「你的那一個，我也聽過。」',
    opts: [{ t: '「你就是第四位聖者。」', fx: { flag: 'lanxi_met' }, see: '倒懸王宮：城主蘭希坐在倒掛的王座上，手提一盞火往下燒的燈。她就是燈之聖者，三百年前自願跟著白晝城一起沉下去，從裡面當蓋子；她聽了三百年的斷誓，早就墮落了，卻還守著最後一點不讓城浮上來。她說主角的斷誓她也聽過。她撐不住了，城在翻轉；城底下的深淵之心裡，有一個長得跟主角一模一樣的東西在等',
      log: '「叫我蘭希。」她把燈往下指了指，「城底下有個東西在等你。它長得跟你一模一樣——我攔不住它了。」' }] };
  D.EVENTS.c12 = { title: '抉擇三　倒影', icon: '🖤', choice: true,
    text: '倒影碎在地上，每一片碎片裡都是你：拿著不同的武器，有不同的表情，全都在看你。\n蘭希提著燈走過來，站在碎片旁邊。「它是你丟掉的東西長出來的，」她說，「你要怎麼處理它？」',
    opts: [
      { t: '擊碎倒影', d: '腐化 −20（永久底線不變）。獲得 1 技能點。', fx: { flag: 'c12_break', corr: -20, skillPts: 1 },
        see: '主角把倒影的碎片一片一片踩碎；每碎一片，主角身上的黑氣就淡一點。蘭希看著，沒有說話',
        log: '你一片一片踩下去。每碎一片，就有一點黑從你身上散掉。最後一片裡的你，在笑。' },
      { t: '接納倒影', d: '腐化 +12。所有屬性 +3，獲得 2 技能點，墮落之力再深一層。', fx: { flag: 'c12_accept', corr: 12, skillPts: 2 },
        see: '主角撿起倒影的碎片，碎片化成黑水流進主角的手；主角和自己的倒影合而為一，從此不再分得清哪一半是丟掉的那個自己',
        log: '碎片在你手心化開，流進去。沒有痛。只是突然覺得，自己終於完整了。' },
      { t: '登上倒懸王座', d: '只有墮落的人才能做到。倒懸之城成了你的城：外城與王宮的墮落者全部中立，第 4 章的區域理智不再下降；營地多一間「倒懸王宮的寢殿」。', need: { stage: 4 }, fx: { flag: 'ch4_warden' },
        see: '主角越過倒影的碎片，走上倒掛的王座，取代蘭希成為倒懸之城的城主；整座城的墮落者同時抬頭。蘭希把燈交給主角，留在王座旁邊——她想把王座分給主角',
        log: '你坐上王座。整座城同時安靜下來。蘭希把燈放進你手裡，在你身邊坐下：「這座城，以後聽你的。」' },
      { t: '帶蘭希離開', d: '只有沒被深淵染黑的人才能做到。獲得 1 技能點，理智上限 +20；蘭希跟你回到營地，城開始崩塌。', need: { maxStage: 1 }, fx: { flag: 'c12_free', skillPts: 1 },
        see: '主角拉起蘭希的手，帶她離開王座；第四位聖者三百年來第一次離開這座城，倒懸之城在身後一層一層崩塌、沉回湖底。蘭希上了湖岸，第一次聞到湖面上的風',
        log: '你拉起她的手。她愣了一下，燈掉在地上，碎了。你們一路往上跑，身後的城一層一層塌下去。' }
    ] };
  D.C12 = { attrAll: 3, sanUp: 20 };   // 接納倒影：所有屬性 +3；帶蘭希離開：理智上限 +20
  D.C10_LIE = { chance: 0.25, pack: 3,
    log: '有人在街上指著你：「就是他！宴上說謊的那個！」幾個墮落者拔出了刀。' };
  D.CH4_END = ['深淵第四次叫出了你的身分——這次用的是你自己的聲音。', '「只剩最後一個誓言了——你的。」', '【第 4 章　完】'];
  D.C9_SELF = { hpPct: 10 };   // 斬斷根、由自己當根：最大生命永久 −10%
  D.C8_GIVE = { thin: 0.2 };   // 分聖水：腐林各區怪物少兩成
  D.C8_BURN = { plague: 0.5 }; // 燒村：之後染疫機率 ×0.5
  D.FOREST_AREAS = ['forest', 'grove1', 'grove2', 'grove3'];
  D.CH2_END = ['封印深處的聲音又叫了你一次，這次離得更近。', '「還有五座。」', '【第 2 章　完】'];
  // 以女王的血封印：綺菈自己決定（面板擲骰，AI 照結果演出她的選擇）
  D.KIRA_FATE = {
    alive: '綺菈只給了封印它要的那一點血。她活了下來，但從此被綁在金頂宮——封印在哪裡，她就得在哪裡。',
    gone: '綺菈把手按得更深。「這一次，是我自己選的。」光芒散去時，核心封住了，她不在了。'
  };
  // 第 2 章收入：接手鹽礦（每次從野外回七泉驛）
  D.MINE_INCOME = { gold: 40, corr: 1 };   // gold × 你的等級
  // 替騎士團辦事（封印路線，蕾雅娜的委託頁）：每次從野外回營可以辦一件，懸賞 −10
  D.KNIGHT_JOB = { bounty: 10,
    jobs: ['把一封密信送到下城區的接頭人手上', '替騎士團查清楚一批黑琥珀的去向', '護送一位逃出城的書記到七泉驛', '在城牆上換掉一張你的懸賞告示'] };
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
    amulet:     { name: '護符', slot: 'amulet', lvl: 2, ch: '📿', magicOnly: true },
    // 第二階（第 2 章，物品等級 8～14；數值約第一階的 1.8 倍）
    scimitar:    { name: '彎刀',   slot: 'weapon', lvl: 8,  dmg: [5, 12],  ch: '🗡️', tier: 2 },
    starstaff:   { name: '星杖',   slot: 'weapon', lvl: 8,  dmg: [2, 8],   ch: '✨', tier: 2 },
    battleaxe:   { name: '戰斧',   slot: 'weapon', lvl: 9,  dmg: [6, 14],  ch: '🪓', tier: 2 },
    greatsword:  { name: '大劍',   slot: 'weapon', lvl: 11, dmg: [6, 17],  ch: '🗡️', tier: 2 },
    morningstar: { name: '晨星錘', slot: 'weapon', lvl: 12, dmg: [9, 20],  ch: '🔨', tier: 2 },
    recurve:     { name: '反曲弓', slot: 'weapon', lvl: 10, dmg: [4, 15],  ch: '🏹', tier: 2, bow: true, range: 7, needDex: 50 },
    scaleshield: { name: '鱗盾',   slot: 'shield', lvl: 8,  def: [8, 11],  ch: '🛡️', tier: 2 },
    wrapcap:     { name: '頭巾盔', slot: 'helm',   lvl: 8,  def: [4, 6],   ch: '⛑️', tier: 2 },
    scale:       { name: '鱗甲',   slot: 'armor',  lvl: 9,  def: [11, 15], ch: '🥋', tier: 2 },
    starrobe:    { name: '星紋袍', slot: 'armor',  lvl: 8,  def: [4, 7],   ch: '👘', tier: 2 },
    plate:       { name: '板甲',   slot: 'armor',  lvl: 12, def: [18, 25], ch: '🥋', tier: 2 },
    bracers:     { name: '護臂',   slot: 'gloves', lvl: 8,  def: [2, 4],   ch: '🧤', tier: 2 },
    sandboots:   { name: '沙行靴', slot: 'boots',  lvl: 8,  def: [2, 4],   ch: '🥾', tier: 2 },
    carvbelt:    { name: '商隊腰帶', slot: 'belt', lvl: 8,  def: [2, 4],   ch: '🎗️', tier: 2 },
    // 第三階（第 3 章，物品等級 15～21；數值約第二階的 1.6 倍）
    longblade:   { name: '長刃',   slot: 'weapon', lvl: 15, dmg: [8, 19],  ch: '🗡️', tier: 3 },
    rainstaff:   { name: '雨木杖', slot: 'weapon', lvl: 15, dmg: [3, 13],  ch: '🪄', tier: 3 },
    harpoon:     { name: '魚叉',   slot: 'weapon', lvl: 16, dmg: [10, 22], ch: '🔱', tier: 3 },
    tideblade:   { name: '潮紋大劍', slot: 'weapon', lvl: 18, dmg: [10, 27], ch: '🗡️', tier: 3 },
    anchorhammer:{ name: '錨錘',   slot: 'weapon', lvl: 19, dmg: [14, 32], ch: '⚓', tier: 3 },
    whalebow:    { name: '鯨骨弓', slot: 'weapon', lvl: 17, dmg: [6, 24],  ch: '🏹', tier: 3, bow: true, range: 7, needDex: 65 },
    coralshield: { name: '珊瑚盾', slot: 'shield', lvl: 15, def: [13, 18], ch: '🛡️', tier: 3 },
    tidehelm:    { name: '潮盔',   slot: 'helm',   lvl: 15, def: [6, 10],  ch: '⛑️', tier: 3 },
    tidemail:    { name: '潮紋鎧', slot: 'armor',  lvl: 16, def: [18, 24], ch: '🥋', tier: 3 },
    rainrobe:    { name: '雨紋袍', slot: 'armor',  lvl: 15, def: [6, 11],  ch: '👘', tier: 3 },
    reefplate:   { name: '礁石板甲', slot: 'armor', lvl: 19, def: [29, 40], ch: '🥋', tier: 3 },
    sharkgrip:   { name: '鯊皮手套', slot: 'gloves', lvl: 15, def: [3, 6], ch: '🧤', tier: 3 },
    reefboots:   { name: '涉潮靴', slot: 'boots',  lvl: 15, def: [3, 6],   ch: '🥾', tier: 3 },
    netbelt:     { name: '漁網腰帶', slot: 'belt', lvl: 15, def: [3, 6],   ch: '🎗️', tier: 3 },
    // 第四階（第 4 章，物品等級 22～28；數值約第三階的 1.5 倍）
    oathblade:   { name: '斷誓劍', slot: 'weapon', lvl: 22, dmg: [12, 29], ch: '🗡️', tier: 4 },
    abyssstaff:  { name: '深淵杖', slot: 'weapon', lvl: 22, dmg: [5, 20],  ch: '🪄', tier: 4 },
    warscythe:   { name: '戰鐮',   slot: 'weapon', lvl: 23, dmg: [15, 33], ch: '⚔️', tier: 4 },
    shadowbow:   { name: '影弓',   slot: 'weapon', lvl: 24, dmg: [9, 36],  ch: '🏹', tier: 4, bow: true, range: 7, needDex: 80 },
    knightgreat: { name: '騎士巨劍', slot: 'weapon', lvl: 25, dmg: [15, 41], ch: '🗡️', tier: 4 },
    maul:        { name: '巨錘',   slot: 'weapon', lvl: 26, dmg: [21, 48], ch: '🔨', tier: 4 },
    towershield: { name: '塔盾',   slot: 'shield', lvl: 22, def: [20, 27], ch: '🛡️', tier: 4 },
    greathelm:   { name: '巨盔',   slot: 'helm',   lvl: 22, def: [9, 15],  ch: '⛑️', tier: 4 },
    abyssrobe:   { name: '深淵法袍', slot: 'armor', lvl: 22, def: [9, 17], ch: '👘', tier: 4 },
    breastplate: { name: '胸甲',   slot: 'armor',  lvl: 23, def: [27, 36], ch: '🥋', tier: 4 },
    fullplate:   { name: '全身板甲', slot: 'armor', lvl: 26, def: [44, 60], ch: '🥋', tier: 4 },
    gauntlets:   { name: '鐵手套', slot: 'gloves', lvl: 22, def: [5, 9],   ch: '🧤', tier: 4 },
    greaves:     { name: '戰靴',   slot: 'boots',  lvl: 22, def: [5, 9],   ch: '🥾', tier: 4 },
    platebelt:   { name: '鐵板腰帶', slot: 'belt', lvl: 22, def: [5, 9],   ch: '🎗️', tier: 4 }
  };
  // 物品等級到這裡以上，掉落時有 tier2Chance 的機率只從第二階底材裡挑
  D.TIER2 = { minIlvl: 8, chance: 0.75 };
  D.TIER3 = { minIlvl: 15, chance: 0.75 };
  D.TIER4 = { minIlvl: 22, chance: 0.75 };   // 第 4 章：物品等級 22 起，75% 掉第四階   // 第 3 章：物品等級 15 起，75% 掉第三階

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
    { name: '幸運', key: 'mfPct',  v: [5, 20],  slots: ['ring', 'amulet', 'helm', 'boots', 'gloves'], fmt: '魔法物品尋獲 +{v}%' },
    // 第 2 章（只出在黃裝以上、物品等級 8 起）
    { name: '琥珀', key: 'lootPct', v: [10, 25], slots: ['helm', 'gloves', 'ring', 'amulet', 'belt'], rare: true, minIlvl: 8, fmt: '掉寶率 +{v}%' },
    // 第 3 章（只出在黃裝以上、物品等級 15 起）
    { name: '退潮', key: 'ebb', v: [15, 30], slots: ['boots', 'belt', 'gloves', 'armor'], rare: true, minIlvl: 15, fmt: '漲潮時傷害 +{v}%、嗆水少受 {v}%' },
    // 第 4 章（只出在黃裝以上、物品等級 22 起）
    { name: '安神', key: 'calmPct', v: [10, 25], slots: ['helm', 'amulet', 'ring', 'belt'], rare: true, minIlvl: 22, fmt: '理智下降 −{v}%' }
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
    { name: '之灰羽', key: 'tree_feather', v: [1, 1], slots: CASTER, rare: true, fmt: '灰羽系技能 +{v}' },
    { name: '之無名', key: 'bountyRed', v: [10, 25], slots: ['helm', 'armor', 'amulet', 'boots'], rare: true, minIlvl: 8, fmt: '懸賞增加 −{v}%' },
    { name: '之抗疫', key: 'plagueRes', v: [20, 40], slots: ['helm', 'armor', 'amulet', 'ring', 'belt'], rare: true, minIlvl: 15, fmt: '染疫機率 −{v}%' },
    { name: '之定心', key: 'steadyPct', v: [15, 30], slots: ['weapon', 'gloves', 'amulet'], rare: true, minIlvl: 22, fmt: '理智 50 以下時傷害 +{v}%' }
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
    { id: 'u_nameless', name: '無名者之戒',  base: 'ring', mods: { mfPct: 35, goldPct: 60, dex: 3 }, lore: '內圈原本刻著名字，現在只剩刮痕。' },
    // ---------- 第 2 章暗金（M8-6）----------
    // 騎士
    { id: 'u_dunesword', name: '沙丘守誓劍', base: 'greatsword', mods: { edPct: 70, str: 10, tree_oath: 1, resF: 20 }, lore: '騎士團南征時留下的劍。劍柄的皮革換過三次，誓詞一次都沒改。' },
    { id: 'u_roadshield', name: '商路之盾', base: 'scaleshield', mods: { defPct: 80, dmgRed: 4, tree_sword: 1, hp: 30 }, lore: '每一片鱗都是一筆護送費。最後一片，是用命付的。' },
    // 法師
    { id: 'u_starstaff', name: '宮廷占星杖', base: 'starstaff', mods: { tree_frost: 1, tree_fire: 1, mp: 30, mpRegen: 3 }, lore: '王宮占星師被趕出宮時，只來得及帶走這根杖。星盤停在她離開那晚。' },
    { id: 'u_starfall', name: '星落之袍', base: 'starrobe', mods: { ene: 12, resAll: 15, mp: 35, manaKill: 3 }, lore: '袍上的星圖缺了一顆。占星師說，那顆星已經掉下來了。' },
    // 獵人
    { id: 'u_sandhawk', name: '沙鷹', base: 'recurve', mods: { edPct: 60, dex: 10, crit: 12, tree_bow: 1 }, lore: '沙漠獵人說，鷹看得見三天後的雨。' },
    { id: 'u_nomad', name: '遊牧者之靴', base: 'sandboots', mods: { dex: 8, dodge: 15, sight: 1, goldPct: 40 }, lore: '鞋底磨平了，走過的路卻一條都沒忘。' },
    // 通用
    { id: 'u_saltcrown', name: '鹽王的頭巾盔', base: 'wrapcap', mods: { resC: 35, resF: 20, hp: 25, defPct: 40 }, lore: '纏頭的布浸過鹽水。礦工說，戴著它的人從來不流汗。' },
    { id: 'u_saintbone', name: '沙之聖者的遺骨戒', base: 'ring', mods: { resAll: 12, hpRegen: 4, vit: 6 }, lore: '指骨磨成的戒圈。聖者死在沙裡，沙卻一直沒把他帶走。' },
    { id: 'u_debtbelt', name: '債奴的腰帶', base: 'carvbelt', mods: { str: 6, vit: 6, potPct: 50, lootPct: 20 }, lore: '扣環上刻著一個數字。那是他欠下的金幣，也是他挖過的天數。' },
    { id: 'u_queenseal', name: '女王的密印', base: 'amulet', mods: { mfPct: 40, lootPct: 25, bountyRed: 30, ene: 5 }, lore: '只要亮出它，城衛就會低頭——前提是他們還認得女王。' },
    { id: 'u_minergrip', name: '礦工的護臂', base: 'bracers', mods: { ar: 80, crit: 10, lifeKill: 4 }, lore: '鹽晶嵌進了銅片的縫裡，摳不出來，就跟主人的債一樣。' },
    { id: 'u_goldguard', name: '金頂衛隊板甲', base: 'plate', mods: { defPct: 60, thorns: 10, dmgRed: 3, resL: 25 }, lore: '衛隊長倒下前說：「我守的是金頂，不是攝政。」' },
    // 首領必掉（不會隨機出現）
    { id: 'u_lastamber', name: '最後一瓶黑琥珀', base: 'amulet', boss: 'thirster', mods: { ls: 6, crit: 8, hp: 20, amberPct: 50 }, lore: '渴死者到死都沒捨得喝的那一瓶。瓶裡的東西還在動。' },
    { id: 'u_gavel', name: '拍賣官的槌', base: 'morningstar', boss: 'regent', mods: { edPct: 90, goldPct: 80, crit: 10, bountyRed: 20 }, lore: '「成交。」他敲下這一槌的時候，從來不問賣的是什麼。' },
    // ---------- 第 3 章暗金（M9-6）----------
    // 騎士
    { id: 'u_tideoath', name: '潮誓', base: 'tideblade', mods: { edPct: 80, str: 12, tree_oath: 1, resC: 25 }, lore: '霧雨港騎士團分部最後一把沒交出去的劍。劍主喝了聖水，劍卻一直沒長出根。' },
    { id: 'u_anchorshield', name: '錨之盾', base: 'coralshield', mods: { defPct: 90, dmgRed: 5, tree_sword: 1, hp: 40 }, lore: '珊瑚長在一面舊錨上。浪打了三十年，它一步都沒退。' },
    // 法師
    { id: 'u_saintstaff', name: '雨之聖者的手杖', base: 'rainstaff', mods: { tree_frost: 1, tree_fire: 1, mp: 40, mpRegen: 4, cold: 6 }, lore: '杖頭的水晶裡封著一滴雨。三百年了，它還沒落地。' },
    { id: 'u_choirrobe', name: '唱詩班長袍', base: 'rainrobe', mods: { ene: 15, resAll: 18, mp: 40, manaKill: 4 }, lore: '袖口繡著聖詩的第一句。最後一句被人用線縫死了。' },
    // 獵人
    { id: 'u_whalesong', name: '鯨歌', base: 'whalebow', mods: { edPct: 70, dex: 12, crit: 14, tree_bow: 1 }, lore: '拉滿弦的時候，會聽見很遠的海裡有東西在唱歌。' },
    { id: 'u_wader', name: '涉潮者之靴', base: 'reefboots', mods: { dex: 10, dodge: 18, ebb: 30, sight: 1 }, lore: '老漁夫說，穿著它的人知道潮水什麼時候來——因為鞋子會先濕。' },
    // 通用
    { id: 'u_beakmask', name: '鳥嘴面具', base: 'tidehelm', mods: { plagueRes: 50, resP: 40, hp: 30, defPct: 40 }, lore: '鳥嘴裡塞滿了草藥。戴久了，聞什麼都是苦的。' },
    { id: 'u_greyrope', name: '灰鷗號的纜繩', base: 'netbelt', mods: { str: 8, vit: 8, potPct: 60, ebb: 25 }, lore: '蘿珊說這條纜繩拖回過三個人。第四個，她沒說。' },
    { id: 'u_rootring', name: '細根戒', base: 'ring', mods: { hpRegen: 6, resAll: 10, plagueRes: 30, vit: 5 }, lore: '戒圈是一圈白色的細根。戴上去之後，它會慢慢收緊。' },
    { id: 'u_sharktooth', name: '鯊齒護手', base: 'sharkgrip', mods: { ar: 110, crit: 12, lifeKill: 5 }, lore: '指節上縫著一排鯊魚牙。打出去的時候，牙會咬下一點東西回來。' },
    { id: 'u_reefbody', name: '礁石之軀', base: 'reefplate', mods: { defPct: 70, thorns: 14, dmgRed: 4, resC: 30 }, lore: '這副甲是從海底撈上來的。礁石長進了鐵裡，也長進了原本的主人身上。' },
    { id: 'u_hymnal', name: '斷頁聖詩', base: 'amulet', mods: { mfPct: 45, lootPct: 25, plagueRes: 25, ene: 6 }, lore: '從救護院的聖詩集撕下來的一頁。背面寫著：「不要喝。」' },
    // 首領必掉（不會隨機出現）
    { id: 'u_greenlamp', name: '船長的綠燈', base: 'amulet', boss: 'captain', mods: { ls: 7, crit: 10, hp: 30, ebb: 40, plagueRes: 30 }, lore: '燈裡的綠火是從沉船上帶出來的。它照得見水底下的東西，也照得見人心裡想藏的貨。' },
    { id: 'u_firstroot', name: '第一條根', base: 'ring', boss: 'anselia', mods: { hp: 45, hpRegen: 10, resAll: 20, plagueRes: 100 }, lore: '安瑟拉指尖上長出來的第一條根，乾了以後硬得像骨頭。戴著它，灰疫一步都靠不近——森林不讓它靠近。' },
    // ---------- 第 4 章暗金（M11-6）----------
    // 騎士
    { id: 'u_oathbreak', name: '斷誓之刃', base: 'knightgreat', mods: { edPct: 95, str: 14, tree_sword: 1, ls: 5 }, lore: '劍身上刻著七個誓言，六個被劃掉了。最後一個，是劍主自己劃的。' },
    { id: 'u_lastvigil', name: '最後的守夜', base: 'towershield', mods: { defPct: 100, dmgRed: 6, tree_oath: 1, calmPct: 20 }, lore: '湖岸燈塔的守夜人，在盾背刻下每一個沒有回來的斥候的名字。' },
    // 法師
    { id: 'u_upsidestaff', name: '倒懸之杖', base: 'abyssstaff', mods: { tree_fire: 1, tree_frost: 1, mp: 50, steadyPct: 30, cold: 8 }, lore: '握久了，你會分不清是你拿著它，還是它把你倒吊著。' },
    { id: 'u_lampshroud', name: '燈守的法袍', base: 'abyssrobe', mods: { ene: 18, resAll: 20, mp: 50, calmPct: 25 }, lore: '第四位聖者沉進湖底前脫下的外袍，衣擺還留著燈油的味道。' },
    // 獵人
    { id: 'u_shadowsong', name: '影歌', base: 'shadowbow', mods: { edPct: 85, dex: 14, crit: 15, tree_bow: 1 }, lore: '箭射出去之後，弓會用你的聲音小聲數到三。' },
    { id: 'u_upsidewalk', name: '倒行者之靴', base: 'greaves', mods: { dex: 12, dodge: 20, sight: 1, steadyPct: 20 }, lore: '鞋底朝上釘著鞋釘。穿上它的人，走在倒懸之城的街上比走在湖岸還穩。' },
    // 通用
    { id: 'u_drownhelm', name: '溺者之盔', base: 'greathelm', mods: { hp: 40, resAll: 15, calmPct: 30, defPct: 50 }, lore: '從湖底撈上來的頭盔，裡面還有水。戴上之後，耳邊的低語都隔了一層水。' },
    { id: 'u_jailkeys', name: '獄卒的鑰匙串', base: 'platebelt', mods: { str: 10, vit: 10, potPct: 60, thorns: 12 }, lore: '一百零八把鑰匙，開得了塔裡每一間牢房，除了獄卒自己那間。' },
    { id: 'u_ashring', name: '誓燼戒', base: 'ring', mods: { hpRegen: 8, resAll: 12, calmPct: 15, vit: 6 }, lore: '燒掉的誓約書留下的灰，壓成了一枚戒指。摸起來還是溫的。' },
    { id: 'u_scavhand', name: '拾荒者的手', base: 'gauntlets', mods: { ar: 140, crit: 14, goldPct: 60, lifeKill: 6 }, lore: '手套的手指比人的長一截。它摸到的東西，從來沒有放回去過。' },
    { id: 'u_mirrorbody', name: '倒影之軀', base: 'fullplate', mods: { defPct: 80, thorns: 18, dmgRed: 5, resAll: 15 }, lore: '鎧甲的表面亮得像鏡子。敵人砍上來的時候，會先看見自己。' },
    { id: 'u_fourthlamp', name: '第四盞燈', base: 'amulet', mods: { mfPct: 50, lootPct: 25, calmPct: 25, ene: 8 }, lore: '七盞聖燈只剩這一盞還亮著。燈芯是誰的頭髮，沒有人知道。' },
    // 首領必掉（不會隨機出現）
    { id: 'u_brokenhalo', name: '碎光環', base: 'amulet', boss: 'ago', mods: { crit: 12, ls: 6, hp: 40, calmPct: 30, steadyPct: 30 }, lore: '亞戈頭上那圈光環的碎片。三百年來，它一直在等下一個斷誓的人。' },
    { id: 'u_yourself', name: '你自己', base: 'ring', boss: 'mirror', mods: { str: 8, dex: 8, vit: 8, ene: 8, resAll: 20, steadyPct: 40 }, lore: '倒影碎掉之後留下的戒指。內側刻著的名字，是你的。' },
    // 不會隨機掉落（fixed）：第 2 章「以女王的血封印」綺菈不在時，出海前由艾絲黛交給你
    { id: 'u_kira_ring', name: '綺菈的金戒', base: 'ring', fixed: true, mods: { hp: 30, resAll: 12, mpRegen: 2, lootPct: 15 }, lore: '戒圈內側刻著歷代商王的續誓詞。最後一行是新刻的，字跡還很淺：「這一次，是我自己選的。」' },
  ];
  // 暗金獨有的詞綴文字
  D.MOD_FMT = { undeadPct: '對亡靈 +{v}% 傷害', dodge: '{v}% 閃避近戰攻擊', lootPct: '掉寶率 +{v}%', bountyRed: '懸賞增加 −{v}%', amberPct: '黑琥珀效果 +{v}%', plagueRes: '染疫機率 −{v}%', calmPct: '理智下降 −{v}%', steadyPct: '理智 50 以下時傷害 +{v}%', ebb: '漲潮時傷害 +{v}%、嗆水少受 {v}%' };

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
             skills: [[1, 'darkHeal'], [4, 'curse']], needCorr: 2 },
    // 第 2 章：只在七泉驛雇得到，價格 ×priceMul
    yaz:   { name: '沙刃・亞茲', ch: '⚔️', role: '雙刀戰士', desc: '商隊護衛出身，話多、愛賭，賭輸了就笑。兩把彎刀從不離身。',
             hp: 55, dmg: [3, 6], def: 14, range: 1, grow: { hp: 8, dmg: 0.7, def: 3 },
             skills: [[1, 'twinSlash'], [4, 'evade']], ch2: true, priceMul: 1.3 },
    lala:  { name: '星術師・菈菈', ch: '🌟', role: '星術師', desc: '被王宮趕出來的宮廷占星師，知道陵墓的秘密。嘴上說是在看星象，其實很怕一個人。',
             hp: 38, dmg: [3, 6], def: 8, range: 5, grow: { hp: 5, dmg: 0.7, def: 2 },
             skills: [[1, 'starfall'], [4, 'sandVeil']], ch2: true, priceMul: 1.3 },
    // 第 3 章：只在灰鷗號雇得到，價格 ×1.5
    grey:  { name: '魚叉手・葛雷', ch: '🔱', role: '魚叉手', desc: '灰鷗號的老船員，左手少了兩根手指，話比手指更少。只說過一句：「船上的人，我護著。」',
             hp: 75, dmg: [4, 8], def: 22, range: 1, grow: { hp: 11, dmg: 0.8, def: 4 },
             skills: [[1, 'harpoon'], [4, 'standFast']], ch3: true, priceMul: 1.5 },
    mei:   { name: '草藥女・梅', ch: '🌿', role: '草藥師', desc: '從慈光會逃出來的草藥師，會用毒，也會治病。她從不讓人碰她左手的手背。',
             hp: 40, dmg: [3, 6], def: 9, range: 4, grow: { hp: 6, dmg: 0.75, def: 2 },
             skills: [[1, 'poisonCloud'], [4, 'herbal']], ch3: true, priceMul: 1.5 },
    // 第 4 章：只在湖岸營地、城門雇得到，價格 ×2
    laosuo: { name: '獄卒・老鎖', ch: '🗝️', role: '獄卒', desc: '斷誓者之塔的前獄卒，五十多歲，拿一大串鑰匙當武器。被洛恩說動，跟你走。「我關了三十年的人，今天換我出來。」',
             hp: 90, dmg: [5, 9], def: 26, range: 1, grow: { hp: 13, dmg: 0.9, def: 5 },
             skills: [[1, 'shackle'], [4, 'warden']], ch4: true, priceMul: 2, needFlag: 'loen_saved', needWhy: '救出洛恩之後，他才肯離開斷誓者之塔' },
    nichang: { name: '夢魔・霓裳', ch: '🦋', role: '夢魔', desc: '外城酒館的夢魔，靠別人的夢過活。她說你的夢很吵，所以想跟著你，看看你到底在怕什麼。',
             hp: 44, dmg: [4, 7], def: 10, range: 5, grow: { hp: 6, dmg: 0.85, def: 2 },
             skills: [[1, 'charm'], [4, 'soothe']], ch4: true, priceMul: 2, needCorr: 2, needCity: 1 }
  };
  D.MERC_SKILL = {
    volley:     { name: '連射', desc: '每 4 回合一次射出兩箭', cd: 4 },
    frostArrow: { name: '冰箭', desc: '25% 機率讓目標緩速 2 回合' },
    taunt:      { name: '挑釁', desc: '每 6 回合讓周圍 3 格的敵人改打他（3 回合）', cd: 6 },
    shieldBash: { name: '盾擊', desc: '25% 機率暈眩目標 1 回合' },
    darkHeal:   { name: '治療禱言', desc: '你的生命低於 60% 時治療你，冷卻 5 回合', cd: 5 },
    curse:      { name: '衰弱詛咒', desc: '讓目標 3 回合內受到的傷害 +25%，冷卻 6 回合', cd: 6 },
    twinSlash:  { name: '連斬', desc: '近戰一回合砍兩下' },
    evade:      { name: '閃避', desc: '25% 機率閃過打向他的攻擊' },
    starfall:   { name: '星落', desc: '每 5 回合在目標周圍 3×3 落下星光，範圍內每個敵人都受傷', cd: 5 },
    sandVeil:   { name: '沙之帷幕', desc: '她出戰時，敵人打中你的機率 −10%' },
    harpoon:    { name: '魚叉拉', desc: '把 4 格內的遠程敵人拉到身邊，冷卻 5 回合', cd: 5 },
    standFast:  { name: '堅守', desc: '這回合沒有移動時，受到的傷害 −30%' },
    poisonCloud:{ name: '毒霧', desc: '每 5 回合在目標周圍 3×3 丟一團毒霧，3 回合內每回合傷害裡面的敵人', cd: 5 },
    herbal:     { name: '草藥', desc: '每 8 回合治好你 1 層疫病、回一點血', cd: 8 },
    shackle:    { name: '鎖住', desc: '命中的敵人 2 回合不能移動，冷卻 5 回合', cd: 5 },
    warden:     { name: '看守', desc: '你身邊 1 格內的敵人改打他（3 回合），冷卻 8 回合', cd: 8 },
    charm:      { name: '魅惑', desc: '讓一隻非首領敵人 3 回合內攻擊牠的同伴，冷卻 7 回合', cd: 7 },
    soothe:     { name: '安撫', desc: '每 10 回合替你回 10 理智', cd: 10 }
  };
  D.MERC_PRICE = { hire: 40, revive: 30 };   // ×傭兵等級
  D.MERC_SLOTS = ['weapon', 'armor', 'helm'];
  D.MERC_MODE = { follow: '跟隨並攻擊', passive: '跟隨不攻擊', stay: '原地待命' };

  // 黑暗祭壇（腐化來源）
  // 第 4 章的區域：祭壇換成燭台祭壇（M11-5），回理智、不加腐化
  D.CANDLE = { id: 'candle', name: '燭台祭壇', desc: '理智 +30。燭火熄滅前，只能用一次。' };
  D.SHRINE = { chance: 0.6, corruption: 8, turns: 100,
    types: [
      { id: 'power', name: '嗜血之力', desc: '100 回合內傷害 +30%' },
      { id: 'ward',  name: '黑曜護身', desc: '100 回合內全抗 +30%' },
      { id: 'greed', name: '貪婪之眼', desc: '100 回合內魔法物品尋獲 +100%、金幣 +100%' }
    ] };

  // 城鎮（M3 暫用選單；M4 改成營地地圖＋NPC）
  D.TOWN = {
    stock: [ { kind: 'pot', id: 'hp', price: 25 }, { kind: 'pot', id: 'mp', price: 25 },
             { kind: 'mat', id: 'scroll_id', price: 30 }, { kind: 'mat', id: 'scroll_tp', price: 40 },
             { kind: 'pot', id: 'herb', price: 60, camp: 'ship' }, { kind: 'pot', id: 'calm', price: 120, camp: ['lake', 'gate'] } ],   // 草藥只有灰鷗號的蘿珊賣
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
      start: [12, 10], box: 'stash', tentPlaces: ['mytent', 'theirtent'],
      npcs: [
        // 南下後（ch2_start）跟去七泉驛的人，不再出現在灰燼哨站：封印路線的蕾雅娜、麥琳、卡爾德、莉瑟沒被帶回營地時的伊蘿絲
        { id: 'leia', name: '蕾雅娜', ch: '🛡️', x: 8, y: 3, svc: ['quest'], cond: { notFlag: 'ch2_seal_left' },
          title: '蕾雅娜・霍斯特　哨站隊長',
          lines: ['活著回來就好。坐下，把你看到的都告訴我。', '你的眼神……跟出發前不太一樣。算了，先說正事。',
                  '你身上有修道院的味道。我不問，你也別讓我問。', '別靠太近。我還記得那天晚上修士們的眼睛。',
                  '我燒過一座村子，我知道人會變成什麼樣子。……你也一樣嗎？'] },
        { id: 'hed', name: '赫德老爹', ch: '🔨', x: 3, y: 5, svc: ['shop', 'stash'],
          title: '赫德老爹　鐵匠兼雜貨商',
          lines: ['鹿角村的鐵砧只剩這一座了，東西不多，將就用。', '要什麼自己挑，錢放桌上。',
                  '最近不太平，東西貴一點，你多擔待。', '……你要的東西在那，拿了就走吧。'] },
        { id: 'iris', name: '伊蘿絲修女', ch: '🕯️', x: 5, y: 8, svc: ['purify'], heal: true, cond: { notFlag: 'ch2_iris_left' },
          title: '伊蘿絲修女　從修道院逃出的見習修女',
          lines: ['願燭光護佑你。過來，我替你包紮。', '願燭光……嗯，傷口我替你處理好了。',
                  '你身上的黑氣，比上次濃了。……我會試試看。', '我做不到了。你身上的東西，我的禱詞已經碰不到。'] },
        { id: 'marin', name: '麥琳・朵恩', ch: '📖', x: 10, y: 11, svc: ['identify'], cond: { notFlag: 'ch2_start' },
          title: '麥琳・朵恩　流亡學者',
          lines: ['又撿了一堆不知道是什麼的東西？拿來，我看看。', '放著。我在算封印的紋路，別擋光。',
                  '有意思。你身上的紋路比你帶回來的東西還值得研究。', '別走。讓我再看一下你的眼睛……只是學術興趣。'] },
        { id: 'kald', name: '卡爾德・灰鬃', ch: '🪓', x: 17, y: 4, svc: ['merc'], cond: { notFlag: 'ch2_start' },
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
  // 第 2 章營地：七泉驛（M8-1 先放主要服務；誰跟來／誰留下、私人地點在 M8-2）
  D.CAMPS.oasis = {
    name: '七泉驛',
    intro: '七座泉眼圍著一片棕櫚。商隊的駱駝跪在沙地上，帳篷之間飄著香料和黑琥珀的甜味。',
    map: [
      '##########################',
      '##########################',
      '##########################',
      '###....TT.B......TT....###',
      '###.TTTTT...W....TTTTT.###',
      '###.TTT............TTT.###',
      '###....................###',
      '###....................###',
      '###TT.####.#..#......TT###',
      '###TT.####..FF#..O...TT###',
      '###TT.####...........TT###',
      '###TT................TT###',
      '###TT................TT###',
      '###TTT...#......#...TTT###',
      '###TTTTTT........TTTTTT###',
      '############>.############',
      '##########################',
      '##########################'
    ],
    start: [12, 11], box: 'stash', tentPlaces: ['myroom', 'theirroom'],
    npcs: [
      { id: 'esther', name: '艾絲黛', ch: '🐪', x: 9, y: 4, svc: ['shop', 'stash', 'bribe', 'quest'],
        title: '艾絲黛　商隊領隊',
        lines: ['要買什麼？沙漠裡什麼都貴，水最貴，命第二。', '城門關了三天了。你要進城，得先有通行牌。',
                '我的商隊什麼都賣，除了我的人。'] },
      { id: 'kira', name: '綺菈', ch: '👑', x: 11, y: 6, svc: ['talk'], cond: { flag: 'kira_met', notFlag: ['kira_gone', 'kira_alive'] },
        title: '綺菈　逃出宮的女王',
        lines: ['叔叔說我是鑰匙。我現在只想知道，鑰匙能不能自己選要開哪扇門。', '這裡的水真好喝。宮裡的水都是甜的，甜得讓人想吐。',
                '你看我的眼神跟別人不一樣。別人在估價，你在……我也說不上來。'] },
      { id: 'nova', name: '諾瓦', ch: '⚕️', x: 5, y: 7, svc: ['purify'], heal: true,
        title: '諾瓦　沙地醫師',
        lines: ['坐下，讓我看看。……黑琥珀的味道我聞得出來，你喝過嗎？', '傷口好處理，心裡那個東西比較難。',
                '我也喝過，所以我知道那有多難戒。'] },
      { id: 'marin', name: '麥琳・朵恩', ch: '📖', x: 15, y: 6, svc: ['identify'], cond: { notFlag: 'ch3_start' },
        title: '麥琳・朵恩　流亡學者',
        lines: ['第二座封印在王宮底下。我賭上我的眼鏡。', '拿來，我看看。這裡的東西連沙子都帶著深淵的味道。'] },
      { id: 'kald', name: '卡爾德・灰鬃', ch: '🪓', x: 19, y: 7, svc: ['merc'], cond: { notFlag: 'ch3_start' },
        title: '卡爾德・灰鬃　傭兵隊長',
        lines: ['商路上的生意好做。要人手，說一聲。', '這裡的人喝那種黑色的糖水喝到發瘋。你別碰。'] },
      // 看第 1 章的結果跟來的人
      { id: 'iris', name: '伊蘿絲修女', ch: '🕯️', x: 8, y: 11, svc: ['purify'], heal: true, cond: { notFlag: ['c2_rescue', 'ch1_warden', 'ch3_start'] },
        title: '伊蘿絲修女　跟著商隊南下的修女',
        lines: ['這裡的人喝下去的東西，和修道院底下的是同一種黑。……我想找到能治好它的方法。', '願燭光護佑你。沙漠裡的傷口好得慢，別逞強。',
                '你身上的黑氣又濃了。諾瓦說他有辦法，我……我也想試試。', '我的禱詞碰不到你了。可是我還在這裡。'] },
      { id: 'leia', name: '蕾雅娜', ch: '🛡️', x: 15, y: 4, svc: ['quest'], cond: { anyFlag: ['c3_seal', 'leia_stays'], notFlag: 'ch3_start' },
        title: '蕾雅娜・霍斯特　白燭騎士團殘部的聯絡人',
        lines: ['騎士團的殘部在城裡。他們要我替你帶句話：拍賣會那天，別擋他們的路。', '城裡的懸賞單上有你的畫像。我替你撕了兩張，剩下的你自己想辦法。',
                '封印一座、兩座……我們撐得了幾座？', '我跟你來，不是為了騎士團。……你知道的。'] },
      { id: 'mola', name: '墨菈', ch: '🕯️', x: 18, y: 11, svc: ['merc'], cond: { flag: 'ch1_warden', notFlag: 'ch3_start' },
        title: '墨菈　暗祭司',
        lines: ['下城區的人在牆上畫你的樣子。他們叫你「第一個墮落的聖者」。', '這裡的黑琥珀，是從封印裡抽出來的。你聞得出來吧？'] },
      { id: 'faceless', name: '無面者', ch: '🎭', x: 20, y: 12, svc: ['faceless'], cond: { corr: 3, orFlag: ['c3_devour', 'ch1_warden'], notFlag: 'ch3_start' },
        title: '無面者　黑市商人',
        lines: ['……', '……', '……', '商都的黑市比荒原熱鬧。結晶，我收。', '同類。這裡的貨，你會喜歡。', '主人。拍賣會的邀請函，我替你留了一張。'] }
    ]
  };
  // 第 3 章營地：走私船灰鷗號（M9-1 暫代版；新 NPC、私人地點、手繪圖在 M9-2）
  // 第 3 章營地：走私船灰鷗號（M9-2）。甲板上兩個艙口通往船艙，左邊是船長室的門
  D.CAMPS.ship = {
    name: '灰鷗號',
    intro: '停在霧雨港外的走私船。雨打在甲板上，燈籠在桅杆下搖，船艙裡飄著焦油、鹹魚和草藥的味道。',
    look: { T: '🚪', F: '🔥' },
    map: [
      '########################',
      '########################',
      '########################',
      '########################',
      '#######.#.B....####..###',
      '######T........##.#....#',
      '######T#....W.........##',
      '########TT..FF..TT##.O##',
      '########TT..FF..TT##...#',
      '#######................#',
      '########........##.....#',
      '##########......####.###',
      '############..##########',
      '############..##########',
      '############>.##########',
      '########################',
      '########################',
      '########################'
    ],
    start: [12, 10], box: 'stash', tentPlaces: ['mycabin', 'theirroom'], tentName: '船艙', tentIcon: '🚪',
    npcs: [
      { id: 'rosa', name: '蘿珊', ch: '⚓', x: 14, y: 5, svc: ['shop', 'stash', 'quest'],
        title: '蘿珊　灰鷗號船長',
        lines: ['港口封了，只有掛慈光會白帆的船進得去。想上岸，就坐小船從碼頭那頭摸上去。', '船上什麼都有，價錢比岸上公道——岸上現在只賣一種東西。',
                '你身上那股味道，跟港裡喝聖水的人有點像。……別在我的船上長出東西來。', '我這條腿是海拿走的。你身上被拿走的，是什麼？'] },
      { id: 'mate', name: '大副', ch: '⛵', x: 14, y: 5, svc: ['shop', 'stash'], cond: { flag: 'lake_rosa' },
        title: '灰鷗號的大副　替船長看船',
        lines: ['船長帶著貨去湖邊了，船我看著。要買什麼？', '河口這裡夜裡也起霧。你從湖那邊回來，臉色很差。'] },
      { id: 'seth', name: '賽斯', ch: '🩺', x: 11, y: 5, svc: ['purify'], heal: true, cond: { flag: 'seth_saved' },
        title: '賽斯　瘟疫醫生',
        lines: ['坐下，把袖子捲起來。讓我看看你的手背。', '他們說我是全港唯一的瘋子，因為我不讓病人喝那個。你知道誰才是瘋的。',
                '你喝過了。別騙我，我看得出來。', '我治得了病，治不了想要那種平靜的人。'] },
      { id: 'vio', name: '薇歐', ch: '🌿', x: 17, y: 6, svc: ['talk'], cond: { flag: 'vio_met', notFlag: 'vio_forest' },
        title: '薇歐　守林人',
        lines: ['船在晃。……原來海是這種感覺。', '我的左手已經聽不見我的話了。它在聽森林的。',
                '你身上有根的味道。跟我一樣。', '別怕。長成樹的時候，不痛的。'] },
      { id: 'marin', name: '麥琳・朵恩', ch: '📖', x: 8, y: 10, svc: ['identify'],
        title: '麥琳・朵恩　流亡學者',
        lines: ['第三封印在森林底下。森林會自己長回來，所以封印也一直在補……這設計聰明得讓人發冷。', '拿來，我看看。雨港的東西都帶著濕氣和一點……綠色的味道。'] },
      { id: 'kald', name: '卡爾德・灰鬃', ch: '🪓', x: 20, y: 9, svc: ['merc'],
        title: '卡爾德・灰鬃　傭兵隊長',
        lines: ['船上地方小，人手我照樣找得到。亞茲跟菈菈我也捎了信。', '港裡的人喝那種白水喝到不生病，可是他們看人的眼神……我不喜歡。'] },
      // 看前兩章的結果跟來的人
      { id: 'iris', name: '伊蘿絲修女', ch: '🕯️', x: 10, y: 9, svc: ['purify'], heal: true, cond: { notFlag: ['c2_rescue', 'ch1_warden'] },
        title: '伊蘿絲修女　跟上船的修女',
        lines: ['慈光會唱的聖詩，跟我從小唱的是同一首。……可是他們做的事，不是。', '願燭光護佑你。雨港的傷口會發霉，記得常換藥。',
                '你身上的黑氣又濃了。我還在這裡。', '我的禱詞碰不到你了。可是我還在這裡。'] },
      { id: 'leia', name: '蕾雅娜', ch: '🛡️', x: 15, y: 9, svc: ['quest'], cond: { anyFlag: ['c3_seal', 'leia_stays'] },
        title: '蕾雅娜・霍斯特　白燭騎士團殘部的聯絡人',
        lines: ['騎士團收到的求救信，是從救護院裡偷送出來的。寫信的人說，那裡的病人「睡得太安詳了」。', '第三座了。……你還撐得住嗎？',
                '雨港的騎士團分部早就散了。他們都喝了聖水，現在在救護院裡「休養」。', '我跟你上船，不是因為騎士團。'] },
      { id: 'mola', name: '墨菈', ch: '🕯️', x: 20, y: 5, svc: ['merc'], cond: { flag: 'ch1_warden' },
        title: '墨菈　暗祭司',
        lines: ['港口叫你「瘟疫的化身」。森林叫你別的名字。', '你聽見了嗎？樹在唱歌。'] },
      { id: 'faceless', name: '無面者', ch: '🎭', x: 21, y: 10, svc: ['faceless'], cond: { corr: 3, orFlag: ['c3_devour', 'ch1_warden', 'c6_devour'], notFlag: 'ch4_start' },
        title: '無面者　黑市商人',
        lines: ['……', '……', '……', '雨港的黑市在水底下。結晶，我照收。', '同類。這片海上的貨，我都弄得到。', '主人。船是我找的，你喜歡嗎？'] }
    ]
  };

  // 第 4 章營地：湖岸營地（M11-2）。舊燈塔在左上、營火在正中央、棧橋在下方通往鏡湖
  // follow：灰鷗號上現在有這個人，前往鏡湖時才跟過來（旗標 lake_<id>），之後不再出現在灰鷗號
  D.CAMPS.lake = {
    name: '湖岸營地',
    intro: '白燭騎士團最後的前哨，搭在鏡湖岸邊的舊燈塔下。營火燒得很旺，因為沒有人敢看湖面太久。',
    look: { T: '⛺', F: '🔥' },
    map: [
      '########################',
      '########################',
      '########################',
      '#######.TTB..#.TT.######',
      '#######.TT.....TT..#####',
      '#######...........TT####',
      '#######...........TT.###',
      '###.TT..........O....###',
      '###.TT.##..FF......TT###',
      '###........FF......TT###',
      '###.TT.........#..TT.W##',
      '###.TT.........#..TT.###',
      '###..................###',
      '####....TT.....TT...####',
      '#####...TT.....TT..#####',
      '###########..###########',
      '############>###########',
      '########################'
    ],
    start: [12, 11], box: 'stash', tentPlaces: ['mytent', 'theirtent'], tentName: '帳篷', tentIcon: '⛺',
    npcs: [
      { id: 'hed', name: '赫德老爹', ch: '🔨', x: 7, y: 7, svc: ['shop', 'stash'],
        title: '赫德老爹　跟著補給車回來的鐵匠',
        lines: ['我跟著騎士團的補給車一路晃過來的。鐵砧還在，生意照做。', '湖那邊的東西，別盯著看太久。我年輕時見過盯著它看的人。',
                '你又變了一點。……刀我照樣替你磨，別的我不問。', '小子，我打了一輩子鐵，看得出哪塊鐵已經回不了火了。'] },
      { id: 'aura', name: '奧菈婆婆', ch: '🔮', x: 5, y: 9, svc: ['respec'],
        title: '奧菈婆婆　盲眼占卜師',
        lines: ['我早就看見這座城了，孩子。從你第一次背棄誓言那天起，它就在等你。', '命運還能重塑一次。只是越往下走，能改的越少。',
                '你的線黑了一大半。婆婆還摸得到另外一小半。'] },
      { id: 'marin', name: '麥琳・朵恩', ch: '📖', x: 13, y: 5, svc: ['identify'], follow: true,
        title: '麥琳・朵恩　流亡學者',
        lines: ['一座倒著長的城。……三座封印鬆了，它就浮上來了。這不是巧合。', '拿來，我看看。湖底撈上來的東西，年代都不對，最新的也有三百年。',
                '七位聖者立誓的地方叫白晝城。史書上說它升天了。我現在懷疑史書。'] },
      { id: 'kald', name: '卡爾德・灰鬃', ch: '🪓', x: 17, y: 9, svc: ['merc'], follow: true,
        title: '卡爾德・灰鬃　傭兵隊長',
        lines: ['前三站的弟兄我都找來了。要人，開口。', '派進城的斥候沒有一個回來。……你要是進去，記得回來。'] },
      { id: 'leia', name: '蕾雅娜', ch: '🛡️', x: 12, y: 4, svc: ['quest'], follow: true,
        title: '蕾雅娜・霍斯特　白燭騎士團殘部的指揮',
        lines: ['騎士團剩下的人都在這裡了。派進城的斥候沒有一個回來，隊長也是。先把他找回來。', '湖面上那座城，越來越清楚了。……你也看見了吧。',
                '你還記得我們在灰燼哨站的第一個晚上嗎？那時候我以為最糟的是修道院。', '我跟你走到這裡，不是因為騎士團。你知道的。'] },
      { id: 'iris', name: '伊蘿絲修女', ch: '🕯️', x: 9, y: 10, svc: ['purify'], heal: true, follow: true,
        title: '伊蘿絲修女　白燭的修女',
        lines: ['我在湖邊禱告的時候，湖裡也有一個我在禱告。她的嘴型……跟我念的不一樣。', '願燭光護佑你。坐下來，讓我看看你的眼睛。',
                '你身上的黑氣又濃了。我還在這裡。', '我的禱詞碰不到你了。可是我還在這裡。'] },
      { id: 'seth', name: '賽斯', ch: '🩺', x: 13, y: 11, svc: ['purify'], heal: true, follow: true,
        title: '賽斯　瘟疫醫生',
        lines: ['我跟蘿珊的小船過來的。這裡的人不生病，他們是……少了什麼。', '坐下。看著我，別看湖。說說你昨晚夢見什麼。',
                '你在湖邊站太久了。下次我會把你拖回來。', '我治得了病，治不了想要那種平靜的人。'] },
      { id: 'rosa', name: '蘿珊', ch: '⚓', x: 7, y: 11, svc: ['shop'], follow: true,
        title: '蘿珊　灰鷗號船長',
        lines: ['船停在河口，大副看著。我帶了一船貨，跟小船一起過來。', '湖水不鹹，可是比海還沉。船在上面浮不起來，你注意到了嗎？',
                '你身上那股味道又重了。……我的貨照樣賣你。'] },
      { id: 'vio', name: '薇歐', ch: '🌿', x: 17, y: 12, svc: ['talk'], follow: true,
        title: '薇歐　守林人',
        lines: ['湖底下沒有根。……所以這裡這麼安靜。', '我的左手在發抖。它在怕那座城。',
                '你身上的根，跟我的長在一起了。', '別怕。長成樹的時候，不痛的。'] },
      { id: 'mola', name: '墨菈', ch: '🕯️', x: 10, y: 13, svc: ['merc'], follow: true,
        title: '墨菈　暗祭司',
        lines: ['湖裡的城在唱歌。你聽不見嗎？它在唱你的名字。', '城裡的人等你很久了。騎士團的人不知道，我知道。'] },
      { id: 'faceless', name: '無面者', ch: '🎭', x: 13, y: 14, svc: ['faceless'], cond: { corr: 3, orFlag: ['c3_devour', 'ch1_warden', 'c6_devour', 'c9_devour'] },
        title: '無面者　黑市商人',
        lines: ['……', '……', '……', '湖底的貨最多。結晶，照收。', '同類。城裡的東西，我替你先挑過了。', '主人。回家的路，我替你點好燈了。'] },
      // 第 4 章後半才會出現的人（旗標在 M11-7 接上劇情事件）
      { id: 'loen', name: '洛恩', ch: '📜', x: 14, y: 6, svc: ['identify'], cond: { flag: 'loen_saved' },
        title: '書記官・洛恩　倒懸之城的書記官',
        lines: ['三百年，我替城裡每個人記下他們違背的誓言。我自己的那一頁，一直是空的。', '拿來。我替人記過的東西太多了，一把刀上刻過什麼誓，我看得出來。',
                '你的那一頁，我已經開始寫了。寫到哪裡，看你。', '塔裡的人問我為什麼不墮落。我說，總要有人記得。'] },
      { id: 'lanxi', name: '蘭希', ch: '🏮', x: 9, y: 6, svc: ['talk'], cond: { anyFlag: ['lanxi_free', 'ch4_warden'] },
        title: '燈之聖者・蘭希　第四位聖者',
        lines: ['原來湖面上的風是這種味道。……三百年了。', '叫我蘭希就好。聖者那兩個字，我在湖底丟掉了。',
                '你的那一個斷誓，我也聽過。我沒有告訴任何人。', '別看湖。湖裡沒有我了。'] }
    ]
  };
  // 取代路線（ch3_warden）的第 4 章營地：倒懸之城的城門。跟第 1 章取代院長一樣，服務改由墮落者提供；赫德和伊蘿絲不在
  D.CAMPS.gate = {
    name: '倒懸之城・城門',
    intro: '倒懸之城的城門為你打開了。門前的廣場點滿黑色的蠟燭，跪著的墮落者抬起頭，叫你「第三位聖者」。',
    look: { T: '🕯️', F: '⛧' },
    map: [
      '########################',
      '########################',
      '########################',
      '########################',
      '########################',
      '########################',
      '#########......#########',
      '###...#............#.###',
      '##....#..........#....##',
      '##....#..........#....##',
      '##.B#.#....FF....#....##',
      '##....#....FF....#..O.##',
      '##....#..........#....##',
      '##....#.....W....#....##',
      '##.#..#..#....#..#..#.##',
      '##########....##########',
      '##########.>..##########',
      '########################'
    ],
    start: [12, 14], box: 'stash',
    npcs: [
      { id: 'gatekeep', name: '守門人', ch: '🗝️', x: 10, y: 7, svc: ['merc', 'quest'],
        title: '城門的守門人　跪迎你的墮落者',
        lines: ['聖者大人。城門為您開著，城裡的人隨您挑。', '外城的人都知道您來了。他們不會對您拔刀——至少一開始不會。'] },
      { id: 'faceless', name: '無面者', ch: '🎭', x: 3, y: 12, svc: ['shop', 'faceless'],
        title: '無面者　城門的管事',
        lines: ['主人。', '這座城的貨，我都替您弄來了。結晶，照收。'] },
      { id: 'aura', name: '奧菈婆婆', ch: '🔮', x: 19, y: 9, svc: ['respec'],
        title: '奧菈婆婆　盲眼占卜師',
        lines: ['婆婆看不見這座城，可是聽得見。它在叫你回家。', '命運還能重塑一次。只是越往下走，能改的越少。'] },
      { id: 'marin', name: '麥琳・朵恩', ch: '📖', x: 19, y: 13, svc: ['identify'], follow: true,
        title: '麥琳・朵恩　留下來的學者',
        lines: ['我跟來不是因為忠誠。一座倒過來的城——沒有學者會錯過。', '拿來，我看看。這裡的東西，全都比我的祖父還老。'] },
      { id: 'leia', name: '蕾雅娜', ch: '🛡️', x: 14, y: 8, svc: ['quest'], follow: true,
        title: '蕾雅娜・霍斯特　墮落的哨站隊長',
        lines: ['我燒了一座村子，你吞了三座封印。我們早就沒有資格回頭了。', '城裡的人跪著叫你聖者。……我站著。'] },
      { id: 'mola', name: '墨菈', ch: '🕯️', x: 8, y: 9, svc: ['merc'], follow: true,
        title: '墨菈　暗祭司',
        lines: ['三座城了。這是第四座，也是最後一座通往你自己的門。', '城門後面的人，都在等你開口。'] },
      { id: 'loen', name: '洛恩', ch: '📜', x: 15, y: 12, svc: ['identify'], cond: { flag: 'loen_saved' },
        title: '書記官・洛恩　倒懸之城的書記官',
        lines: ['你是第三個。我記得前兩個，也記得他們後來怎麼了。', '拿來。一把刀上刻過什麼誓，我看得出來。'] },
      { id: 'lanxi', name: '蘭希', ch: '🏮', x: 13, y: 7, svc: ['talk'], cond: { anyFlag: ['lanxi_free', 'ch4_warden'] },
        title: '燈之聖者・蘭希　第四位聖者',
        lines: ['你走到城門口的時候，我就在王座上看著你。', '三百年了，終於有人走進來，而不是被丟進來。'] }
    ]
  };

  // 私下相處（M7-4）：可以邀請到私人地點的人，與每座營地的私人地點
  D.PRIVATE = {
    who: { leia: 1, iris: 1, marin: 1, kald: 1, faceless: 1, xilo: 1, mola: 1, esther: 1, nova: 1, lala: 1, kira: 1, rosa: 1, seth: 1, vio: 1, mei: 1, loen: 1, lanxi: 1, nichang: 1 },
    places: {
      ash: [
        { id: 'mytent', name: '你的帳篷', see: '主角自己的帳篷，篝火的光透過帆布，外面的人聲聽得到、但看不見裡面' },
        { id: 'theirtent', name: '對方的帳篷', see: '對方自己的帳篷，擺著對方的私人物品' },
        { id: 'wall', name: '關卡城牆上的瞭望台', see: '城牆上的瞭望台，夜裡只有風和遠處荒原的灰燼，沒有人會上來' }
      ],
      oasis: [
        { id: 'myroom', name: '你在驛站的帳篷', see: '商隊撥給主角的帳篷，地上鋪著厚地毯，夜裡的沙漠很冷，駝鈴聲從外面傳進來' },
        { id: 'theirroom', name: '對方的帳篷', see: '對方自己的帳篷，擺著對方的私人物品，帳簾放下後外面看不見' },
        { id: 'bath', name: '綠洲的浴池', see: '泉眼旁被棕櫚樹圍住的浴池，夜裡沒有人，水是溫的，月光照在水面上' }
      ],
      lake: [
        { id: 'mytent', name: '你的帳篷', see: '湖岸營地裡主角的帳篷，營火的光透過帆布，湖面的方向一片漆黑，沒有人敢看太久' },
        { id: 'theirtent', name: '對方的帳篷', see: '對方自己的帳篷，擺著對方的私人物品，帳簾放下後外面看不見' },
        { id: 'lighthouse', name: '燈塔頂樓', see: '湖岸舊燈塔的頂樓，燈早就熄了，只剩一圈窗；整片鏡湖和湖裡倒過來的城都看得見，沒有人會爬上來' },
        { id: 'throne', name: '倒懸王宮的寢殿', need: 'ch4_warden', see: '倒懸王宮最深處的寢殿，床和燭台都倒掛在天花板上，人卻站在地上；整座城的燈火從窗外往天上垂，城主不開口，沒有人敢進來' }
      ],
      gate: [
        { id: 'gateroom', name: '城門樓上的房間', see: '城門樓上一間空房，黑色的燭火，窄窗對著倒懸之城的外城，樓下跪著的人聽不見上面的聲音' },
        { id: 'theirroom', name: '對方的房間', see: '城門邊對方自己挑的一間房，擺著對方的私人物品，門能上鎖' },
        { id: 'throne', name: '倒懸王宮的寢殿', need: 'ch4_warden', see: '倒懸王宮最深處的寢殿，床和燭台都倒掛在天花板上，人卻站在地上；整座城的燈火從窗外往天上垂，城主不開口，沒有人敢進來' }
      ],
      ship: [
        { id: 'mycabin', name: '你的船艙', see: '灰鷗號上撥給主角的小船艙，吊床、油燈、一扇圓窗，雨打在窗上，船身跟著浪輕輕搖' },
        { id: 'theirroom', name: '對方的船艙', see: '對方在船上的船艙，擺著對方的私人物品，艙門關上後只聽得到雨聲和浪聲' },
        { id: 'captain', name: '船長室', see: '船尾的船長室，海圖攤在桌上，酒櫃上了鎖，窗外是霧裡的港口燈火' },
        { id: 'deck', name: '夜裡的甲板', see: '深夜的甲板，船員都睡了，只有桅杆上的燈籠和遠方港口的燈，雨小了，霧很重' }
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
  // 第 2 章主線（委託頁）
  D.QUEST.ch2 = [
    { flag: 'note_caravan', text: '替艾絲黛查出流沙道上失蹤的商隊。' },
    { flag: 'visit_canal', text: '沿著流沙道往北，走到通往城牆底下的枯運河。' },
    { flag: 'visit_city', text: '從運河底爬進沉沙商都的下城區。' },
    { flag: 'c4_done', text: '找到下城區的黑琥珀倉庫，決定它的下場。' },
    { flag: 'visit_tombs', text: '穿過下城區，前往城外的王陵谷。' },
    { flag: 'kira_met', text: '在王陵谷最深處，找到逃出宮的女王。' },
    { flag: 'visit_sanct1', text: '進入金頂宮底下的沉沙聖所，追上攝政。' },
    { flag: 'dead_regent', text: '在聖所最深處擊敗攝政瓦洛斯。' },
    { flag: 'c6_done', text: '決定第二封印的下場。' }
  ];
  D.QUEST.side2 = [
    { flag: 'dead_thirster', text: '（支線）流沙道的乾井：井底那個喊渴的人。' },
    { flag: 'c5_done', text: '（支線）下城區的鹽礦：礦工的債。' }
  ];
  // 潮汐（M9-3）：退潮 low 回合、漲潮 high 回合；漲潮前 warn 回合先提示；被推上岸扣 choke 最大生命；退潮時沖上岸的箱子 chests 個
  D.TIDE = { low: 20, high: 20, warn: 3, choke: 0.05, chests: [1, 2], diveHeal: 0.03, bossDiveHeal: 0.01 };   // 首領潛水回血比較慢
  // 第 3 章怪物特性的數值（M9-3）
  D.CH3_TRAITS = { sprout: 0.3, sporeTurns: 3, entangle: 0.35 };
  // 第 4 章怪物特性（M11-3）。scream／gaze 扣的理智在 M11-5 接上
  D.CH4_TRAITS = { screamEvery: 8, screamSan: 6, screamR: 7, gazeSan: 1, gazeR: 6, chainR: 3, chainCd: 3,
    stealSkip: ['thirst', 'trim'] };
  // 倒懸之城的陣營（M11-3）：外城、王宮的墮落者，依腐化分四階，每隻生成時擲一次骰，骰點低於這個機率就是中立
  D.BUFF_NAME = { amber: '黑琥珀的效果', holy: '聖水的效果', frost: '霜甲', aegis: '誓約之盾', avatar: '墮落化身', shrine: '祭壇的祝福' };
  D.CITY_FACTION = { chance: [0, 0.5, 0.8, 1], label: ['敵對', '半數中立', '多數中立', '全部中立'],
    stageTier: [0, 0, 1, 1, 2, 2],                // 純淨、動搖 → 0；沾染、侵蝕 → 1；墮落以上 → 2
    upFlags: ['ch3_warden', 'c10_truth'] };       // 取代路線，或抉擇一說真話：再往上一階
  // 第 3 章：第一次進區域就遇見的人（M9-2 暫代；M9-7 改成劇情事件）
  D.MEET = {
    seth_saved: { who: '賽斯', log: '🩺 你在救護院最深處的禁閉室找到了戴鳥嘴面具的醫生賽斯。他跟你回到了灰鷗號。',
      see: '救護院最深處的禁閉室：戴鳥嘴面具的瘟疫醫生賽斯被鎖在裡面，身邊沒有一瓶聖水；他是全港唯一不肯喝、也不肯讓病人喝的人。主角帶他離開，他上了灰鷗號' },
    vio_met: { who: '薇歐', log: '🌿 霧裡有個半邊身體已經是樹的女人看著你。守林人薇歐說，她可以到船上找你。',
      see: '森林邊緣，半邊身體已經長成樹的守林人薇歐從霧裡走出來；她是雨之聖者的後代，知道森林的真相，卻離不開森林。她答應會到灰鷗號上找主角' }
  };
  // 第 3 章主線（M9-2；旗標在 M9-7 接上劇情事件）
  D.QUEST.ch3 = [
    { flag: 'note_queue', text: '划小船上雨碼頭，看看港口發生了什麼。' },
    { flag: 'visit_harbor', text: '穿過碼頭，進入霧雨港的下港區。' },
    { flag: 'c7_done', text: '慈光會的遊行擋在街上：決定你要怎麼做。' },
    { flag: 'visit_hosp1', text: '進入慈光救護院。' },
    { flag: 'seth_saved', text: '替蘿珊找回被慈光會扣下的瘟疫醫生賽斯（慈光救護院 2 層最深處）。' },
    { flag: 'vio_met', text: '前往港口後面的腐林，找到知道森林真相的守林人。' },
    { flag: 'visit_grove1', text: '找到森林底下的聖所。' },
    { flag: 'dead_anselia', text: '在聖所最深處擊敗慈光院長安瑟拉。' },
    { flag: 'c9_done', text: '決定第三封印的下場。' }
  ];
  // 第 4 章主線（M11-1 骨架；旗標在 M11-7 接上劇情事件）
  D.QUEST.ch4 = [
    { flag: 'note_lake', text: '走上鏡湖，找找斥候隊的下落。' },
    { flag: 'visit_outer', text: '從湖面走進倒懸之城的外城。' },
    { flag: 'c10_done', text: '墮落者的斷誓宴：決定你要拿什麼當入城費。' },
    { flag: 'visit_tower1', text: '找到城裡關「不肯墮落的人」的斷誓者之塔。' },
    { flag: 'loen_saved', text: '到斷誓者之塔 2 層最深處，見那位記得斥候隊長的書記官。' },
    { flag: 'lanxi_met', text: '進入倒懸王宮，見到這座城的城主。' },
    { flag: 'visit_heart1', text: '往下走進深淵之心。' },
    { flag: 'dead_mirror', text: '在深淵最底下擊敗「倒影」。' },
    { flag: 'c12_done', text: '決定倒影的下場。' }
  ];
  D.QUEST.side4 = [
    { flag: 'dead_ago', text: '（支線）鏡湖底下的沉沒的聖堂：立下大誓約的地方，和第一位斷誓者。' },
    { flag: 'c11_done', text: '（支線）倒懸王宮旁的回憶迴廊。' }
  ];
  D.QUEST.side3 = [
    { flag: 'note_ship', text: '（支線）雨碼頭外的沉船墓場：第一批運聖水的船。' },
    { flag: 'dead_captain', text: '（支線）沉船墓場深處：打倒溺死的船長。' },
    { flag: 'c8_done', text: '（支線）腐林外圍的疫村：被木柵封起來的人。' }
  ];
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
    mp: { name: '小型法力藥水', ch: '💧', mana: 20 },
    // 第 2 章（M8-5）：不會出現在商店雜貨，只能撿、買黑市、劇情拿
    amber: { name: '黑琥珀', ch: '🟤', amber: true },
    cure:  { name: '麥琳的解藥', ch: '🩹', cure: 3 },
    // 第 3 章（M9-5）
    herb:  { name: '草藥', ch: '🌿', herb: 1 },
    holy:  { name: '聖水', ch: '✨', holy: true },
    // 第 4 章（M11-5）
    calm:  { name: '安神香', ch: '🕯️', calm: 40 }
  };
  // 理智（M11-5）：只在第 4 章的野外、地城會掉（營地不掉）
  // 每 tickEvery 回合 −1；腐化越深掉得越慢（stageMul，依腐化六階）；自己當根的開局再 ×selfMul
  // 50 以下：每 phantomSlow 回合在視野邊緣出現一隻幻影；25 以下：腐化加深 ×corrMul、幻影每 phantomFast 回合；0：恐慌 panicTurns 回合，之後理智回到 afterPanic
  D.SANITY = { max: 100, tickEvery: 6, stageMul: [1, 1, 0.8, 0.6, 0.4, 0.25], selfMul: 0.8,
    warn: 50, deep: 25, phantomSlow: 10, phantomFast: 6, corrMul: 2, panicTurns: 3, afterPanic: 40, panicGrace: 15, candle: 30,
    stages: ['清醒', '動搖', '恍惚', '恐慌'],
    see: ['神智清醒', '神智動搖：眼角常看到不存在的東西，耳邊有低語', '神智恍惚：分不清哪些是幻覺，旁白裡混著不存在的人和聲音', '陷入恐慌：完全失去判斷，只想逃'],
    log: { warn: '🕯 你開始在眼角看到不該在那裡的東西。（理智 50 以下：會出現幻影）', deep: '🕯 你分不清哪些是真的了。身體裡的黑色趁虛而入。（理智 25 以下：腐化加深的速度加倍）',
      panic: '🕯 你的腦子裡一片空白——你只想逃！（恐慌 3 回合：亂走、不能放技能）', calm: '🕯 恐慌過去了。你喘著氣，勉強把自己拼回來。',
      phantom: '{n}一碰就散成了黑煙——那裡什麼都沒有。', candle: '🕯 你在燭台前坐下。燭火很穩，你的呼吸也慢慢穩了下來（理智 +{n}）。', heal: '{name}陪你坐了一會兒，讓你把看到的都說出來。（理智回滿）' } };
  // 疫病（第 3 章）：最多 max 層，每層最大生命 −hpPct%、回血 −regenPct%；染疫怪物命中 chance 機率 +1 層，不會自己好
  // 聖水：疫病全治、holyTurns 回合內不會染疫且回血 +holyRegen%；代價：腐化 +holyCorr、「根」+1
  // 賽斯剪根：每趟出船回來一次，根 −1，當下最大生命 −trimHpPct%、持續 trimTurns 回合
  D.PLAGUE = { max: 3, hpPct: 5, regenPct: 30, chance: 0.2, holyTurns: 30, holyRegen: 50, holyCorr: 1, trimHpPct: 5, trimTurns: 30,
    holyDrop: 0.08, holyPrice: 300, holyStock: 2, rootMax: 3 };
  // 「根」只分階段、不給數字：AI 照這段文字演
  D.ROOT_STAGES = ['', '手背上長出了細細的根', '手臂上冒出了枝芽', '半邊身體已經是樹'];
  D.ROOT_LOG = ['', '🌱 你低頭看手背：皮膚底下有細細的、白色的東西在動。是根。', '🌿 你的手臂上冒出了幾根細枝，枝頭還有一片嫩葉。不痛，一點也不痛。', '🌳 你半邊身體的皮膚變成了樹皮。慈光會的信徒看你的眼神變了——像在看自己人。'];
  // 黑琥珀：喝下 turns 回合內傷害 +dmg%、每 actEvery 回合多動一次、掉寶率 +loot%、腐化 +corr；
  // 之後乾渴 thirst 回合：傷害 −thirstDmg%、不能再喝。腐化到 deepStage（墮落）以上：傷害改成 +deepDmg%，乾渴期間每回合扣 deepDrain 點生命
  D.AMBER = { turns: 30, dmg: 30, actEvery: 3, loot: 50, corr: 2, thirst: 10, thirstDmg: 10, deepStage: 4, deepDmg: 40, deepDrain: 1,
    addictDrop: 0.10, thirsterDrop: 2, blackPrice: 450, blackStock: 2 };
  // 懸賞（第 2 章）：stage 照 D.BOUNTY_STAGES；shop 商店倍率、hunter 進區域時遇到賞金獵人的機率、hunters 一次幾個
  D.BOUNTY = {
    max: 100,
    stages: [
      { min: 0,  name: '平民',     shop: 1,   hunter: 0,    hunters: 0 },
      { min: 20, name: '被注意',   shop: 1.1, hunter: 0.15, hunters: 1 },
      { min: 40, name: '通緝',     shop: 1.2, hunter: 0.30, hunters: 1 },
      { min: 70, name: '重金懸賞', shop: 1.4, hunter: 0.35, hunters: 2 }
    ],
    guardKill: 3, hunterCd: 60, sealCity: 70, bribeStep: 10, bribeBase: 500, bribeUp: 250, clearHalf: true,
    hunterNames: ['「斷指」卡辛', '雙刀的妮拉', '沙鷹巴爾', '啞巴索德', '黃巾的蕾菈', '老獵犬吉姆', '「三枚金幣」佩羅'],
    reward: 60   // 打倒賞金獵人：怪物等級 × 這個數字的金幣
  };

  // 升級所需經驗
  D.xpNeed = lvl => Math.floor(60 * Math.pow(lvl, 1.6));
  D.MAX_LVL = 40;   // 第 3 章開放時從 30 提高（第 3 章打完約 28 級，留給第 4、5 章）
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
