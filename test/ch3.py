"""第 3 章骨架測試（M9-1）：python3 -I test/ch3.py <repo> [截圖資料夾]"""
import sys, os, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
repo = os.path.abspath(sys.argv[1]); outd = sys.argv[2] if len(sys.argv) > 2 else '.'
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=repo)); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{port}/'
ok = True
def check(name, cond):
    global ok
    print(('PASS ' if cond else 'FAIL ') + name); ok = ok and cond
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 400, 'height': 860}).new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(base + 'index.html'); pg.wait_for_timeout(1500)
    if pg.locator('#noticeModal:not(.hidden)').count(): pg.click('#btnNoticeClose')
    pg.locator('.classcard').nth(0).click(); pg.click('#btnStartGame'); pg.wait_for_timeout(500)
    E = lambda js: pg.evaluate('()=>{const E=FP.E,S=E.state(),D=FP.DATA;' + js + '}')
    # 打完瓦洛斯、以女王的血封印、綺菈活著；人在七泉驛
    SETUP = "S.flags={dead_abbess:1,c3_done:1,c3_seal:1,ch2_start:1,dead_regent:1,c6_done:1,c6_seal:1,%s}; S.wps=['camp','camp2']; S.lv.id!=='camp2'&&E.useWaypoint('camp2');"
    E("localStorage.removeItem('fp-ch3'); FP.CONFIG.ch3=false;" + SETUP % 'kira_alive:1')
    check('第 3 章沒開放時不能出海', E("return E.canSail()") is False)
    E("FP.CONFIG.ch3=true")
    check('開放後、做完第 2 章抉擇三才能出海', E("return E.canSail()") is True)
    E("S.flags.c6_done=0")
    check('還沒做第 2 章抉擇三不能出海', E("return E.canSail()") is False)
    E("S.flags.c6_done=1")
    # 傳送點畫面出現「搭灰鷗號出海」
    E("S.wpOpen=true"); pg.click('#btnWait'); pg.wait_for_timeout(300)
    txt = pg.inner_text('#townBody') if pg.locator('#townModal:not(.hidden)').count() else ''
    check('傳送點畫面有第 3 章與「搭灰鷗號出海」', '第 3 章' in txt and '搭灰鷗號出海' in txt)
    pg.screenshot(path=os.path.join(outd, 'ch3_wp.png'))
    if pg.locator('#townModal:not(.hidden)').count(): pg.keyboard.press('Escape'); E("E.closeWaypoint&&E.closeWaypoint()")
    # 出海：綺菈活著 → 多一筆金幣
    g0 = E("return S.gold")
    r = E("return E.sail()")
    check('出海成功', r is True)
    st = E("return {id:S.lv.id,camp:E.campId(),ch:E.chapter(),gold:S.gold,snap:E.snapshot(),name:E.campName()}")
    check('到了灰鷗號、第 3 章', st['id'] == 'camp3' and st['camp'] == 'ship' and st['ch'] == 3 and st['name'] == '灰鷗號')
    check('綺菈活著：開局多 1500 金幣', st['gold'] - g0 == 1500)
    check('狀態快照：第 3 章、沒有懸賞、帶開局來由', st['snap']['ch'] == 3 and 'bounty' not in st['snap'] and st['snap'].get('ch3From') == '以女王的血封印了第二封印')
    check('出海劇情節點（帶綺菈的結果）', E("const b=E.beats().find(b=>b.k==='sail');return !!b&&b.kira==='alive'&&FP.Bridge.beatLine(b).includes('灰鷗號')") is True)
    check('封印路線：船上有蘿珊、麥琳、卡爾德、伊蘿絲、蕾雅娜', E("return E.npcs().map(n=>n.id).sort().join(',')") == 'iris,kald,leia,marin,rosa')
    check('船上有私人地點與可點的船艙', E("return [E.privatePlaces().map(p=>p.id).join(','), E.tentCamp()]") == ['mycabin,theirroom,captain,deck', True])
    pg.click('#btnWait'); pg.wait_for_timeout(500); pg.screenshot(path=os.path.join(outd, 'ch3_ship.png'))
    check('第 3 章不顯示懸賞標籤', pg.locator('#bountyTag.hidden').count() == 1)
    check('不會再出現出海選項', E("return E.canSail()") is False)
    # 第 2 章的傭兵在船上也雇得到
    check('亞茲在灰鷗號雇得到', E("S.gold=99999; return E.canHire('yaz')") in (None, '', False, True))
    # 七泉驛：麥琳、卡爾德、伊蘿絲、蕾雅娜上船了，艾絲黛、諾瓦留下
    E("E.useWaypoint('camp2')")
    check('七泉驛只剩艾絲黛、諾瓦', E("return E.npcs().map(n=>n.id).sort().join(',')") == 'esther,nova')
    # M9-2：灰鷗號的地圖、委託頁、賽斯與薇歐
    check('灰鷗號地圖 24×18、有傳送點／倉庫／回城門／出口', E("const c=D.CAMPS.ship,m=c.map.join('');return [c.map.length,c.map.every(r=>r.length===24),['W','B','O','>'].every(k=>m.includes(k))]") == [18, True, True])
    check('NPC 都站在地板上', E("const c=D.CAMPS.ship;return c.npcs.every(n=>c.map[n.y][n.x]==='.')") is True)
    check('蘿珊有商店、倉庫、委託', E("return D.CAMPS.ship.npcs.find(n=>n.id==='rosa').svc.join(',')") == 'shop,stash,quest')
    check('賽斯、薇歐一開始不在船上', E("const ids=E.npcs().map(n=>n.id);return ids.includes('seth')||ids.includes('vio')") is False)
    E("S.talk={npc:'rosa',svc:['quest']}"); pg.click('#btnWait'); pg.wait_for_timeout(300)
    pg.evaluate("()=>{const b=document.querySelector('#townTabs button[data-tab=quest]'); b&&b.click()}"); pg.wait_for_timeout(300)
    qt = pg.inner_text('#townBody') if pg.locator('#townModal:not(.hidden)').count() else ''
    check('委託頁有第 3 章主線與支線', '第 3 章' in qt and '賽斯' in qt and '沉船墓場' in qt)
    pg.screenshot(path=os.path.join(outd, 'ch3_quest.png'))
    if pg.locator('#townModal:not(.hidden)').count(): pg.keyboard.press('Escape')
    E("S.wps.push('hosp2'); E.useWaypoint('hosp2');const ev=S.lv.event;S.p.x=ev.x;S.p.y=ev.y;E.chooseEvent(0);")
    check('救護院 2 層最深處：救出賽斯（劇情事件）', E("return [!!S.flags.seth_saved, E.beats().some(b=>b.k==='event'&&b.id==='seth')]") == [True, True])
    E("S.wps.push('forest'); E.useWaypoint('forest');const ev=S.lv.event;S.p.x=ev.x;S.p.y=ev.y;E.chooseEvent(0);")
    check('腐林外圍：遇見薇歐', E("return !!S.flags.vio_met") is True)
    E("E.useWaypoint('camp3')")
    check('回船：賽斯、薇歐都在', E("const ids=E.npcs().map(n=>n.id);return ids.includes('seth')&&ids.includes('vio')") is True)
    check('賽斯能淨化、能邀請私下相處', E("const n=E.npcs().find(n=>n.id==='seth');return n.svc.includes('purify')&&!!D.PRIVATE.who.seth") is True)
    check('快照記得賽斯、薇歐', E("const d=E.snapshot().done.join();return d.includes('賽斯')&&d.includes('薇歐')") is True)
    E("S.flags.vio_forest=1")
    check('薇歐留在森林（抉擇三）就不在船上', E("return E.npcs().some(n=>n.id==='vio')") is False)
    E("delete S.flags.vio_forest")
    pg.click('#btnWait'); pg.wait_for_timeout(800); pg.screenshot(path=os.path.join(outd, 'ch3_ship2.png'))
    # 走到雨碼頭
    E("S.wps.push('dock'); E.useWaypoint('dock')")
    check('雨碼頭是第 3 章、怪物等級 15', E("return [S.lv.id,E.chapter(),S.lv.area.mlvl,S.lv.mons.length>0]") == ['dock', 3, 15, True])
    check('第一次進雨碼頭有區域劇情', E("return E.beats().some(b=>b.k==='area'&&b.area==='雨碼頭')") is True)
    # 回城卷軸回灰鷗號
    E("S.p.bag.push({kind:'mat',id:'scroll_tp',name:'回城卷軸',ch:'🌀',n:1}); E.useTownPortal()")
    check('在第 3 章用回城卷軸 → 灰鷗號', E("return S.lv.id") == 'camp3')
    # 傳送點三章都有
    check('傳送點列出三章', E("const w=E.waypoints();return [1,2,3].map(c=>w.some(x=>x.ch===c))") == [True, True, True])
    E("E.useWaypoint('camp')")
    check('能回第 1 章', E("return [S.lv.id,E.chapter()]") == ['camp', 1])
    # 第 3 章倒下回灰鷗號
    E("E.useWaypoint('dock'); S.p.hp=0; S.dead=true; E.respawn&&E.respawn()")
    check('第 3 章倒下回灰鷗號', E("return S.lv.id") == 'camp3')
    # 存讀檔
    sv = E("const s=E.serialize(); E.load(s); return [S.lv.id,!!S.flags.ch3_start,S.wps.includes('camp3')]")
    check('存讀檔保留第 3 章', sv == ['camp3', True, True])
    # 排行榜：第 2 章通關 24，第 3 章從 25 起
    rk = E("delete S.flags.visit_hosp2; delete S.flags.visit_forest; return FP.Rank.info()")
    check('排行榜：雨碼頭＝25', rk['deep'] == 25 and rk['deepName'] == '雨碼頭')
    rk = E("S.flags.visit_grove3=1; S.flags.dead_anselia=1; return FP.Rank.info()")
    check('排行榜：打倒安瑟拉＝第 3 章通關', rk['deepName'] == '第 3 章通關' and rk['deep'] == 36)
    # 綺菈不在：拿到她的戒指（不會隨機掉）
    E("E.useWaypoint('camp2');" + SETUP.replace("S.lv.id!=='camp2'&&E.useWaypoint('camp2');", '') % 'kira_gone:1' + "S.wps=['camp','camp2']; E.sail()")
    ring = E("return S.p.bag.concat(S.lv.items.map(i=>i.item||{})).filter(i=>i&&i.uniq==='u_kira_ring').length")
    check('綺菈不在：拿到綺菈的金戒', ring == 1)
    check('綺菈的金戒不會隨機掉落', E("let n=0;for(let i=0;i<400;i++){const it=E._randomGear(20,'unique');if(it.uniq==='u_kira_ring')n++}return n") == 0)
    # 吞噬路線：無面者跟上船（腐化不夠也在），黑市有黑琥珀
    E("E.useWaypoint('camp2'); S.flags={dead_abbess:1,c3_done:1,c3_devour:1,ch2_start:1,dead_regent:1,c6_done:1,c6_devour:1}; S.wps=['camp','camp2']; S.p.corr=0; E.sail()")
    ids = E("return E.npcs().map(n=>n.id).sort().join(',')")
    check('吞噬路線：無面者跟上船', 'faceless' in ids and 'leia' not in ids)
    check('吞噬路線：開局快照', E("return E.snapshot().ch3From") == '吞噬了第二封印的核心')
    # 取代路線：墨菈上船
    E("E.useWaypoint('camp2'); S.flags={dead_abbess:1,c3_done:1,ch1_warden:1,leia_stays:1,ch2_start:1,dead_regent:1,c6_done:1,ch2_warden:1}; S.wps=['camp','camp2']; E.sail()")
    ids = E("return E.npcs().map(n=>n.id).sort().join(',')")
    check('取代路線：墨菈、無面者、蕾雅娜上船，伊蘿絲不在', ids == 'faceless,kald,leia,marin,mola,rosa')
    check('取代路線：出海劇情提到驅逐令', E("return E.beats().filter(b=>b.k==='sail').pop().see.includes('驅逐令')") is True)
    check('頁面沒有錯誤', not errs); print('   ', errs[:3])
    b.close()
print('ALL PASS' if ok else 'SOME FAILED')
