"""第 2 章骨架測試（M8-1）：python3 -I test/ch2.py <repo> [截圖資料夾]"""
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
    E = lambda js: pg.evaluate('()=>{const E=FP.E,S=E.state();' + js + '}')
    # 沒開放第 2 章：打完院長也不能南下
    E("FP.CONFIG.ch2=false;S.flags.dead_abbess=1;S.flags.c3_done=1;S.flags.c3_devour=1;")
    check('沒開放時不能南下', E("return E.canGoSouth()") is False)
    E("FP.CONFIG.ch2=true")
    check('開放後、做完抉擇三才能南下', E("return E.canGoSouth()") is True)
    # 傳送點視窗出現「跟商隊南下」
    E("S.wpOpen=true"); pg.evaluate("()=>FP.UI&&FP.UI.render&&FP.UI.render()")
    E("S.p.x=0")  # no-op
    pg.evaluate("()=>{document.querySelectorAll('#townModal').forEach(()=>0)}")
    E("FP.E.closeWaypoint()")
    r = E("return E.goSouth()")
    check('南下成功', r is True)
    st = E("return {id:S.lv.id,camp:E.campId(),ch:E.chapter(),b:S.bounty,stage:E.bountyStage().name,wps:S.wps.slice(),snap:E.snapshot()}")
    check('到了七泉驛、第 2 章', st['id'] == 'camp2' and st['camp'] == 'oasis' and st['ch'] == 2)
    check('吞噬路線開局懸賞 10', st['b'] == 10 and st['stage'] == '平民')
    check('狀態快照帶第 2 章與懸賞', st['snap']['ch'] == 2 and st['snap']['bounty'] == '平民' and st['snap']['camp'] == '七泉驛')
    check('南下劇情節點', E("return E.beats().some(b=>b.k==='south')") is True)
    check('吞噬路線：七泉驛有艾絲黛、諾瓦、麥琳、卡爾德、伊蘿絲、無面者', E("return E.npcs().map(n=>n.id).sort().join(',')") == 'esther,faceless,iris,kald,marin,nova')
    check('七泉驛有私人地點（帳篷、浴池）與可點的帳篷', E("return [E.privatePlaces().map(p=>p.id).join(','), E.tentCamp()]") == ['myroom,theirroom,bath', True])
    pg.wait_for_timeout(500); pg.screenshot(path=os.path.join(outd, 'ch2_camp.png'))
    # 走到流沙道
    E("FP.E.useWaypoint&&0; S.wps.push('sands'); E.useWaypoint('sands')")
    check('流沙道是第 2 章、怪物等級 8', E("return [S.lv.id,E.chapter(),S.lv.area.mlvl,S.lv.mons.length>0]") == ['sands', 2, 8, True])
    # 回城卷軸回七泉驛
    E("S.p.belt=S.p.belt||[]; S.p.bag.push({kind:'mat',id:'scroll_tp',name:'回城卷軸',ch:'🌀',n:1}); E.useTownPortal()")
    check('在第 2 章用回城卷軸 → 七泉驛', E("return S.lv.id") == 'camp2')
    # 傳送點可以回第 1 章
    E("E.useWaypoint('camp')")
    check('回到第 1 章營地', E("return [S.lv.id,E.campId(),E.chapter()]") == ['camp', 'ash', 1])
    check('灰燼哨站：麥琳、卡爾德、伊蘿絲南下了，蕾雅娜、赫德、奧菈留下（吞噬路線）', E("return E.npcs().map(n=>n.id).sort().join(',')") == 'aura,faceless,hed,leia')
    check('第 1 章營地傳送點列出兩章', E("const w=E.waypoints();return [w.some(x=>x.ch===1),w.some(x=>x.ch===2)]") == [True, True])
    check('南下後不會再出現南下選項', E("return E.canGoSouth()") is False)
    # 在第 1 章死掉 → 灰燼哨站；在第 2 章死掉 → 七泉驛
    E("E.useWaypoint('sands'); S.p.hp=0; S.dead=true; E.respawn&&E.respawn()")
    dead2 = E("return S.lv.id")
    check('第 2 章倒下回七泉驛', dead2 == 'camp2')
    # 存讀檔
    sv = E("const s=E.serialize(); E.load(s); return [S.lv.id,S.bounty,S.wps.includes('camp2')]")
    check('存讀檔保留懸賞與第 2 章傳送點', sv == ['camp2', 10, True])
    # 排行榜最深進度
    rk = E("S.flags.visit_city=1; return FP.Rank.info()")
    check('排行榜：第 2 章的區域排在第 1 章通關後面', rk['deep'] > 12 and rk['deepName'] == '沉沙商都・下城區')
    # 封印路線＋帶回莉瑟：蕾雅娜跟來、伊蘿絲留下
    E("S.flags={dead_abbess:1,c3_done:1,c3_seal:1,c2_rescue:1}; S.wps=['camp']; localStorage.setItem('fp-ch2','1'); E.goSouth()")
    check('封印路線＋帶回莉瑟：蕾雅娜跟來、伊蘿絲留下、懸賞 0', E("return [E.npcs().map(n=>n.id).sort().join(','),S.bounty]") == ['esther,kald,leia,marin,nova', 0])
    E("E.useWaypoint('camp')")
    check('灰燼哨站：伊蘿絲、莉瑟還在，蕾雅娜不在', E("const ids=E.npcs().map(n=>n.id);return [ids.includes('iris'),ids.includes('sister'),ids.includes('leia')]") == [True, True, False])
    # 取代路線：七泉驛有墨菈、無面者、留下的蕾雅娜，懸賞 40
    E("S.flags={dead_abbess:1,c3_done:1,ch1_warden:1,leia_stays:1}; S.wps=['camp']; E.goSouth()")
    check('取代路線：墨菈、無面者、蕾雅娜跟來，伊蘿絲不在，懸賞 40', E("return [E.npcs().map(n=>n.id).sort().join(','),S.bounty]") == ['esther,faceless,kald,leia,marin,mola,nova', 40])
    E("localStorage.removeItem('fp-ch2')")
    check('頁面沒有錯誤', not errs); print('   ', errs[:3])
    b.close()
print('ALL PASS' if ok else 'SOME FAILED')
