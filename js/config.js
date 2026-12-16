// fallen-panel — 版本設定（分支版本改這個檔就好）
var FP = window.FP = window.FP || {};
FP.CONFIG = {
  game: 'fallen',          // 遊戲代號：存檔命名空間（lt-store）也用它
  saveKey: 'save.v1',      // 存檔鍵名
  saveVersion: 4,          // 存檔格式版本（v3：單位結構、名冊）
  party: { rosterMax: 8, deployMax: 1 },   // 名冊上限、同時派出幾個隊友
  // 測試用功能：正式上架前全部改成 false
  debug: {
    levelUp: true          // 頁尾「測試：升5級」按鈕
  }
};

// ---------- 圖片（M6）：base 留空 = 不用圖，全部退回 emoji ----------
FP.IMG = {
  base: 'img/',
  ext: '.webp',
  npc: { leia: 'npc_leia', hed: 'npc_hed', iris: 'npc_iris', marin: 'npc_marin', kald: 'npc_kald', aura: 'npc_aura',
         sister: 'npc_sister', faceless: 'npc_faceless', mola: 'merc_mola' },
  // 劇情頁【名字】→ 頭像
  who: { '蕾雅娜': 'npc_leia', '赫德': 'npc_hed', '伊蘿絲': 'npc_iris', '麥琳': 'npc_marin', '卡爾德': 'npc_kald',
         '奧菈': 'npc_aura', '莉瑟': 'npc_sister', '無面者': 'npc_faceless', '希蘿': 'merc_xilo', '鐵顎': 'merc_tiee',
         '墨菈': 'merc_mola', '守墓人': 'boss_keeper', '瑟芙蘭': 'boss_abbess' },
  // 區域名稱（含）→ 背景；由上往下比
  bg: [['灰燼哨站', 'bg_camp'], ['荒原', 'bg_wild'], ['墓窖', 'bg_crypt'], ['黑沼', 'bg_swamp'], ['鹿角村', 'bg_village'],
       ['水道', 'bg_sewer'], ['修道院', 'bg_abbey'], ['霜燭', 'bg_abbey']]
};
FP.img = function (file) { const I = FP.IMG; return I.base && file ? I.base + file + I.ext : ''; };
