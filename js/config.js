// fallen-panel — 版本設定（分支版本改這個檔就好）
var FP = window.FP = window.FP || {};
FP.CONFIG = {
  game: 'fallen',          // 遊戲代號：存檔命名空間（lt-store）也用它
  saveKey: 'save.v1',      // 存檔鍵名
  saveVersion: 4,          // 存檔格式版本（v3：單位結構、名冊）
  party: { rosterMax: 8, deployMax: 1 },   // 名冊上限、同時派出幾個隊友
  ch5: true,               // 第 5 章開放（M12-8）；false＝關閉，只能用 localStorage fp-ch5=1 測試
  ch4: true,               // 第 4 章開放（M11-8）；false＝關閉，只能用 localStorage fp-ch4=1 測試
  ch3: true,               // 第 3 章開放（M9-8）；false＝關閉，只能用 localStorage fp-ch3=1 測試
  ch2: true,               // 第 2 章開放（M8-8）；false＝關閉，只能用 localStorage fp-ch2=1 測試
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
         sister: 'npc_sister', faceless: 'npc_faceless', mola: 'merc_mola', esther: 'npc_esther', nova: 'npc_nova', kira: 'npc_kira',
         rosa: 'npc_rosa', seth: 'npc_seth', vio: 'npc_vio', loen: 'npc_loen', lanxi: 'npc_lanxi', hanyi: 'npc_hanyi', envoy: 'npc_envoy' },
  // 劇情頁【名字】→ 頭像
  who: { '蕾雅娜': 'npc_leia', '赫德': 'npc_hed', '伊蘿絲': 'npc_iris', '麥琳': 'npc_marin', '卡爾德': 'npc_kald',
         '奧菈': 'npc_aura', '莉瑟': 'npc_sister', '無面者': 'npc_faceless', '希蘿': 'merc_xilo', '鐵顎': 'merc_tiee',
         '墨菈': 'merc_mola', '守墓人': 'boss_keeper', '瑟芙蘭': 'boss_abbess', '艾絲黛': 'npc_esther', '諾瓦': 'npc_nova',
         '菈菈': 'merc_lala', '綺菈': 'npc_kira', '葛雷': 'merc_grey', '梅': 'merc_mei', '亞茲': 'merc_yaz', '渴死者': 'boss_thirster', '瓦洛斯': 'boss_regent', '溺死的船長': 'boss_captain', '安瑟拉': 'boss_anselia', '亞戈': 'boss_ago', '老鎖': 'merc_laosuo', '霓裳': 'merc_nichang', '洛恩': 'npc_loen', '蘭希': 'npc_lanxi',
         '蘿珊': 'npc_rosa', '賽斯': 'npc_seth', '薇歐': 'npc_vio',
         '寒衣': 'npc_hanyi', '聯絡人': 'npc_envoy', '晨星': 'merc_chenxing', '無鋒': 'merc_wufeng', '第七位聖者': 'npc_saint7', '鐘之聖者': 'npc_bellsaint', '劍之聖者': 'boss_sword', '大誓約': 'boss_oath' },
  // 區域名稱（含）→ 背景；由上往下比
  bg: [['山門營地', 'bg_summitcamp'], ['黑帳營地', 'bg_blackcamp'], ['朝聖之路', 'bg_pilgrim'], ['劍塚', 'bg_swordtomb'], ['白燭聖城', 'bg_holycity'], ['天梯', 'bg_stair'], ['鐘樓', 'bg_belltower'], ['七聖者之廳', 'bg_hall'], ['誓約之巔', 'bg_peak'],
       ['湖岸營地', 'bg_lakecamp'], ['城門', 'bg_gate'], ['鏡湖', 'bg_lake'], ['沉沒的聖堂', 'bg_chapel'], ['外城', 'bg_outer'], ['斷誓者之塔', 'bg_tower'], ['回憶迴廊', 'bg_memory'], ['倒懸王宮', 'bg_palace'], ['深淵之心', 'bg_heart'],
       ['灰鷗號', 'bg_ship'], ['雨碼頭', 'bg_dock'], ['沉船', 'bg_wreck'], ['霧雨港', 'bg_port'], ['救護院', 'bg_hosp'], ['疫村', 'bg_plague'], ['腐林聖所', 'bg_grove'], ['腐林', 'bg_forest'],
       ['七泉驛', 'bg_oasis'], ['流沙道', 'bg_sands'], ['乾井', 'bg_mine'], ['枯運河', 'bg_canal'], ['鹽礦', 'bg_mine'], ['王陵', 'bg_tombs'], ['聖所', 'bg_sanct'], ['商都', 'bg_city'],
       ['灰燼哨站', 'bg_camp'], ['荒原', 'bg_wild'], ['墓窖', 'bg_crypt'], ['黑沼', 'bg_swamp'], ['鹿角村', 'bg_village'],
       ['水道', 'bg_sewer'], ['修道院', 'bg_abbey'], ['霜燭', 'bg_abbey']]
};
// 地磚材質：class → 檔名（img/tex/）；精靈圖：怪物 type → 檔名
FP.IMG.tex = { 'f-floor': 'tx_wild_f', 'f-wall': 'tx_wild_w', 'sw-floor': 'tx_swamp_f', 'sw-wall': 'tx_swamp_w', 'r-floor': 'tx_ruin_f', 'r-wall': 'tx_ruin_w',
  'd-floor': 'tx_crypt_f', 'd-wall': 'tx_crypt_w', 's-floor': 'tx_sewer_f', 's-wall': 'tx_sewer_w', 'y-floor': 'tx_yard_f', 'y-wall': 'tx_yard_w',
  'a-floor': 'tx_abbey_f', 'a-wall': 'tx_abbey_w', 'c-floor': 'tx_camp_f', 'c-ash': 'tx_camp_f', 'c-wall': 'tx_camp_w', 'water': 'tx_swamp_water', 'water-s': 'tx_sewer_water',
  'sa-floor': 'tx_sand_f', 'sa-wall': 'tx_sand_w', 'we-floor': 'tx_well_f', 'we-wall': 'tx_well_w', 'ca-floor': 'tx_canal_f', 'ca-wall': 'tx_canal_w', 'ci-floor': 'tx_city_f', 'ci-wall': 'tx_city_w', 'mi-floor': 'tx_mine_f', 'mi-wall': 'tx_mine_w', 'to-floor': 'tx_tomb_f', 'to-wall': 'tx_tomb_w', 'pa-floor': 'tx_palace_f', 'pa-wall': 'tx_palace_w',
  'dk-floor': 'tx_dock_f', 'dk-wall': 'tx_dock_w', 'wr-floor': 'tx_wreck_f', 'wr-wall': 'tx_wreck_w', 'po-floor': 'tx_port_f', 'po-wall': 'tx_port_w', 'ho-floor': 'tx_hosp_f', 'ho-wall': 'tx_hosp_w',
  'fv-floor': 'tx_fishv_f', 'fv-wall': 'tx_fishv_w', 'bo-floor': 'tx_bog_f', 'bo-wall': 'tx_bog_w', 'gr-floor': 'tx_grove_f', 'gr-wall': 'tx_grove_w', 'sea': 'tx_sea_water',
  'mr-floor': 'tx_mirror_f', 'mr-wall': 'tx_mirror_w', 'sk-floor': 'tx_sunk_f', 'sk-wall': 'tx_sunk_w', 'iv-floor': 'tx_inv_f', 'iv-wall': 'tx_inv_w', 'pr-floor': 'tx_prison_f', 'pr-wall': 'tx_prison_w',
  'me-floor': 'tx_memory_f', 'me-wall': 'tx_memory_w', 'th-floor': 'tx_throne_f', 'th-wall': 'tx_throne_w', 'ab-floor': 'tx_abyss_f', 'ab-wall': 'tx_abyss_w',
  'sn-floor': 'tx_snow_f', 'sn-wall': 'tx_snow_w', 'sd-floor': 'tx_swordtomb_f', 'sd-wall': 'tx_swordtomb_w', 'hy-floor': 'tx_holycity_f', 'hy-wall': 'tx_holycity_w', 'hv-floor': 'tx_heaven_f', 'hv-wall': 'tx_heaven_w',
  'bt-floor': 'tx_belltower_f', 'bt-wall': 'tx_belltower_w', 'hl-floor': 'tx_hall_f', 'hl-wall': 'tx_hall_w', 'pk-floor': 'tx_peak_f', 'pk-wall': 'tx_peak_w' };
FP.IMG.camp = { ash: 'camp_ash', abbey: 'camp_abbey', oasis: 'camp_oasis', ship: 'camp_ship', lake: 'camp_lake', gate: 'camp_gate', summit: 'camp_summit', blackcamp: 'camp_blackcamp' };
FP.IMG.campIso = { ash: 'camp_ash_iso', abbey: 'camp_abbey_iso', oasis: 'camp_oasis_iso', ship: 'camp_ship_iso', lake: 'camp_lake_iso', gate: 'camp_gate_iso', summit: 'camp_summit_iso', blackcamp: 'camp_blackcamp_iso' };   // 斜角視角的營地圖（M10-3）
FP.IMG.mon = { keeper: 'boss_keeper', abbess: 'boss_abbess', thirster: 'boss_thirster', regent: 'boss_regent', captain: 'boss_captain', anselia: 'boss_anselia', ago: 'boss_ago', sword: 'boss_sword', oath: 'boss_oath' };
// 有正面、側面（_s，朝右）、背面（_b）三張圖的全身立繪（M10-4）
FP.IMG.dirs = new Set(['hero_hunter_f_0','hero_hunter_f_1','hero_hunter_f_2','hero_hunter_m_0','hero_hunter_m_1','hero_hunter_m_2','hero_knight_f_0','hero_knight_f_1','hero_knight_f_2','hero_knight_m_0','hero_knight_m_1','hero_knight_m_2','hero_mage_f_0','hero_mage_f_1','hero_mage_f_2','hero_mage_m_0','hero_mage_m_1','hero_mage_m_2','merc_grey','merc_lala','merc_mei','merc_mola','merc_tiee','merc_xilo','merc_yaz','npc_aura','npc_esther','npc_faceless','npc_hed','npc_iris','npc_kald','npc_kira','npc_leia','npc_marin','npc_nova','npc_rosa','npc_seth','npc_sister','npc_vio','boss_abbess','boss_keeper','boss_thirster','boss_regent','boss_captain','boss_anselia','mon_archer','mon_bellPriest','mon_charred','mon_halfFallen','mon_imp','mon_monk','mon_skel','mon_toad','mon_zombie','mon_sandRaider','mon_scorpion','mon_camelBeast','mon_mummy','mon_bloater','mon_addict','mon_guard','mon_golem','mon_mummyPriest','mon_sandFiend','mon_servant','mon_bountyHunter','mon_dockWorker','mon_drowned','mon_cultist','mon_sproutPatient','mon_choirNun','mon_hospKnight','mon_rootBeliever','mon_nunGhost','mon_reflection','mon_screamMask','mon_oathKnight','mon_gargoyle','mon_fallenCitizen','mon_succubus','mon_scavenger','mon_invGuard','mon_chainBeast','mon_hangedCorpse','boss_ago','merc_laosuo','merc_nichang','npc_loen','npc_lanxi','mon_frozenPilgrim','mon_snowWolf','mon_oathGhost','mon_swordSpirit','mon_tombKnight','mon_paladin','mon_inquisitor','mon_priest','mon_hound','mon_stoneAngel','mon_penitent','mon_lightWarden','mon_bellEcho','mon_deafMonk','mon_oathShade','boss_sword','boss_oath','npc_hanyi','npc_envoy','merc_chenxing','merc_wufeng']);
// 地圖上的全身立繪（M7-6）：檔名跟頭像一樣，放在 img/full/；列在這裡的才用立繪，其他照舊用圓形頭像
FP.IMG.full = new Set(['merc_grey','merc_mei','boss_abbess','boss_keeper','boss_thirster','boss_regent','boss_captain','boss_anselia','hero_hunter_f_0','hero_hunter_f_1','hero_hunter_f_2','hero_hunter_m_0','hero_hunter_m_1','hero_hunter_m_2','hero_knight_f_0','hero_knight_f_1','hero_knight_f_2','hero_knight_m_0','hero_knight_m_1','hero_knight_m_2','hero_mage_f_0','hero_mage_f_1','hero_mage_f_2','hero_mage_m_0','hero_mage_m_1','hero_mage_m_2','merc_mola','merc_tiee','merc_xilo','merc_yaz','merc_lala','mon_archer','mon_bellPriest','mon_charred','mon_halfFallen','mon_imp','mon_leech','mon_monk','mon_nunGhost','mon_skel','mon_tentacle','mon_toad','mon_zombie','npc_aura','npc_faceless','npc_hed','npc_iris','npc_kald','npc_leia','npc_marin','npc_sister','npc_esther','npc_nova','npc_kira','npc_rosa','npc_seth','npc_vio','mon_sandRaider','mon_scorpion','mon_camelBeast','mon_mummy','mon_crawler','mon_bloater','mon_addict','mon_guard','mon_golem','mon_mummyPriest','mon_sandFiend','mon_servant','mon_bountyHunter','mon_dockWorker','mon_drowned','mon_crab','mon_eel','mon_cultist','mon_ratSwarm','mon_sproutPatient','mon_choirNun','mon_hospKnight','mon_faceTree','mon_sporeShroom','mon_rootBeliever','mon_vine','mon_reflection','mon_screamMask','mon_oathKnight','mon_gargoyle','mon_fallenCitizen','mon_succubus','mon_scavenger','mon_invGuard','mon_chainBeast','mon_hangedCorpse','mon_gazeEye','mon_abyssHand','boss_ago','merc_laosuo','merc_nichang','npc_loen','npc_lanxi','mon_frozenPilgrim','mon_snowWolf','mon_oathGhost','mon_swordSpirit','mon_tombKnight','mon_paladin','mon_inquisitor','mon_priest','mon_hound','mon_stoneAngel','mon_penitent','mon_lightWarden','mon_bellEcho','mon_deafMonk','mon_oathShade','boss_sword','boss_oath','npc_hanyi','npc_envoy','merc_chenxing','merc_wufeng']);
FP.fullPic = file => {
  if (!file || !FP.IMG.full.size) return '';
  const b = String(file).split('/').pop();
  return FP.IMG.full.has(b) ? 'full/' + b : '';
};
FP.IMG.merc = { xilo: 'merc_xilo', tiee: 'merc_tiee', mola: 'merc_mola', yaz: 'merc_yaz', lala: 'merc_lala', grey: 'merc_grey', mei: 'merc_mei', laosuo: 'merc_laosuo', nichang: 'merc_nichang', chenxing: 'merc_chenxing', wufeng: 'merc_wufeng' };
FP.img = function (file) { const I = FP.IMG; return I.base && file ? I.base + file + I.ext : ''; };

// 圖示（M7-8）：img/icon/<key>.webp；列在這裡的才用圖，其他照舊顯示 emoji
// 物品 it_<底材>、it_pot_hp／it_pot_mp、it_<素材>、it_gold、it_shrine；技能 sk_<技能>
FP.IMG.icons = new Set(['it_longblade','it_rainstaff','it_harpoon','it_tideblade','it_anchorhammer','it_whalebow','it_coralshield','it_tidehelm','it_tidemail','it_rainrobe','it_reefplate','it_sharkgrip','it_reefboots','it_netbelt','it_pot_herb','it_pot_holy','it_amulet','it_buckler','it_cap','it_chain','it_gold','it_handaxe','it_huntbow','it_lboots','it_leather','it_lgloves','it_longbow','it_longsword','it_pot_hp','it_pot_mp','it_pot_amber','it_pot_cure','it_scimitar','it_starstaff','it_battleaxe','it_greatsword','it_morningstar','it_recurve','it_scaleshield','it_wrapcap','it_scale','it_starrobe','it_plate','it_bracers','it_sandboots','it_carvbelt','it_ring','it_robe','it_sash','it_scroll_id','it_scroll_tp','it_shard','it_shortbow','it_shortsword','it_shrine','it_wand','it_warhammer','sk_aegis','sk_aimed','sk_avatar','sk_bash','sk_blackpact','sk_blades','sk_blaze','sk_blink','sk_charge','sk_corpseblast','sk_crow','sk_ember','sk_fiend','sk_fireball','sk_firewall','sk_frostarmor','sk_glacier','sk_hawkeye','sk_icebolt','sk_judgement','sk_mark','sk_mend','sk_meteor','sk_might','sk_multishot','sk_nova','sk_pierce','sk_pyre','sk_rain','sk_resolve','sk_rift','sk_roll','sk_rot','sk_trap','sk_whirl','it_oathblade','it_abyssstaff','it_warscythe','it_shadowbow','it_knightgreat','it_maul','it_towershield','it_greathelm','it_abyssrobe','it_breastplate','it_fullplate','it_gauntlets','it_greaves','it_platebelt','it_pot_calm','it_paladinsword','it_candlestaff','it_judgeaxe','it_snowbow','it_oathgreat','it_holymaul','it_holyshield','it_whitehelm','it_holyrobe','it_paladinplate','it_silverplate','it_holygaunt','it_snowboots','it_oathbelt','it_pot_ward']);
FP.itemKey = it => !it ? '' : it.kind === 'gold' ? 'it_gold' : it.kind === 'pot' ? 'it_pot_' + it.type : it.kind === 'mat' ? 'it_' + it.id : it.base ? 'it_' + it.base : '';
FP.ico = (key, ch) => FP.IMG.base && key && FP.IMG.icons.has(key) ? `<i class="icn ic-${key}"></i>` : (ch || '');
