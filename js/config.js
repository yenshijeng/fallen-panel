// fallen-panel — 版本設定（分支版本改這個檔就好）
var FP = window.FP = window.FP || {};
FP.CONFIG = {
  game: 'fallen',          // 遊戲代號：存檔命名空間（lt-store）也用它
  saveKey: 'save.v1',      // 存檔鍵名
  saveVersion: 4,          // 存檔格式版本（v3：單位結構、名冊）
  party: { rosterMax: 8, deployMax: 1 },   // 名冊上限、同時派出幾個隊友
  // 測試用功能：正式上架前全部改成 false
  debug: {
    levelUp: false         // 頁尾「測試：升5級」按鈕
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
// 地磚材質：class → 檔名（img/tex/）；精靈圖：怪物 type → 檔名
FP.IMG.tex = { 'f-floor': 'tx_wild_f', 'f-wall': 'tx_wild_w', 'sw-floor': 'tx_swamp_f', 'sw-wall': 'tx_swamp_w', 'r-floor': 'tx_ruin_f', 'r-wall': 'tx_ruin_w',
  'd-floor': 'tx_crypt_f', 'd-wall': 'tx_crypt_w', 's-floor': 'tx_sewer_f', 's-wall': 'tx_sewer_w', 'y-floor': 'tx_yard_f', 'y-wall': 'tx_yard_w',
  'a-floor': 'tx_abbey_f', 'a-wall': 'tx_abbey_w', 'c-floor': 'tx_camp_f', 'c-ash': 'tx_camp_f', 'c-wall': 'tx_camp_w', 'water': 'tx_swamp_water', 'water-s': 'tx_sewer_water' };
FP.IMG.camp = { ash: 'camp_ash', abbey: 'camp_abbey' };
FP.IMG.mon = { keeper: 'boss_keeper', abbess: 'boss_abbess' };
// 地圖上的全身立繪（M7-6）：檔名跟頭像一樣，放在 img/full/；列在這裡的才用立繪，其他照舊用圓形頭像
FP.IMG.full = new Set(['boss_abbess','boss_keeper','hero_hunter_f_0','hero_hunter_f_1','hero_hunter_f_2','hero_hunter_m_0','hero_hunter_m_1','hero_hunter_m_2','hero_knight_f_0','hero_knight_f_1','hero_knight_f_2','hero_knight_m_0','hero_knight_m_1','hero_knight_m_2','hero_mage_f_0','hero_mage_f_1','hero_mage_f_2','hero_mage_m_0','hero_mage_m_1','hero_mage_m_2','merc_mola','merc_tiee','merc_xilo','mon_archer','mon_bellPriest','mon_charred','mon_halfFallen','mon_imp','mon_leech','mon_monk','mon_nunGhost','mon_skel','mon_tentacle','mon_toad','mon_zombie','npc_aura','npc_faceless','npc_hed','npc_iris','npc_kald','npc_leia','npc_marin','npc_sister']);
FP.fullPic = file => {
  if (!file || !FP.IMG.full.size) return '';
  const b = String(file).split('/').pop();
  return FP.IMG.full.has(b) ? 'full/' + b : '';
};
FP.IMG.merc = { xilo: 'merc_xilo', tiee: 'merc_tiee', mola: 'merc_mola' };
FP.img = function (file) { const I = FP.IMG; return I.base && file ? I.base + file + I.ext : ''; };

// 圖示（M7-8）：img/icon/<key>.webp；列在這裡的才用圖，其他照舊顯示 emoji
// 物品 it_<底材>、it_pot_hp／it_pot_mp、it_<素材>、it_gold、it_shrine；技能 sk_<技能>
FP.IMG.icons = new Set(['it_amulet','it_buckler','it_cap','it_chain','it_gold','it_handaxe','it_huntbow','it_lboots','it_leather','it_lgloves','it_longbow','it_longsword','it_pot_hp','it_pot_mp','it_ring','it_robe','it_sash','it_scroll_id','it_scroll_tp','it_shard','it_shortbow','it_shortsword','it_shrine','it_wand','it_warhammer','sk_aegis','sk_aimed','sk_avatar','sk_bash','sk_blackpact','sk_blades','sk_blaze','sk_blink','sk_charge','sk_corpseblast','sk_crow','sk_ember','sk_fiend','sk_fireball','sk_firewall','sk_frostarmor','sk_glacier','sk_hawkeye','sk_icebolt','sk_judgement','sk_mark','sk_mend','sk_meteor','sk_might','sk_multishot','sk_nova','sk_pierce','sk_pyre','sk_rain','sk_resolve','sk_rift','sk_roll','sk_rot','sk_trap','sk_whirl']);
FP.itemKey = it => !it ? '' : it.kind === 'gold' ? 'it_gold' : it.kind === 'pot' ? 'it_pot_' + it.type : it.kind === 'mat' ? 'it_' + it.id : it.base ? 'it_' + it.base : '';
FP.ico = (key, ch) => FP.IMG.base && key && FP.IMG.icons.has(key) ? `<i class="icn ic-${key}"></i>` : (ch || '');
