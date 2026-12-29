"""第 4 章骨架測試（M11-1）：python3 -I test/ch4.py <repo> [截圖資料夾]"""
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
SETUP = ("localStorage.removeItem('fp-ch4'); FP.CONFIG.ch4=false;"
         "S.flags={dead_abbess:1,c3_done:1,c3_seal:1,ch2_start:1,dead_regent:1,c6_done:1,c6_seal:1,ch3_start:1,dead_anselia:1,c9_done:1,%s};"
         "S.wps=['camp','camp2','camp3']; S.lv.id!=='camp3'&&E.useWaypoint('camp3');")
with sync_playwright() as p:
    b = p.chromium.launch()
    def fresh():
        pg = b.new_context(viewport={'width': 400, 'height': 860}).new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(base + 'index.html'); pg.wait_for_timeout(1500)
        if pg.locator('#noticeModal:not(.hidden)').count(): pg.click('#btnNoticeClose')
        pg.locator('.classcard').nth(0).click(); pg.click('#btnStartGame'); pg.wait_for_timeout(500)
        return pg, errs
    pg, errs = fresh()
    E = lambda js: pg.evaluate('()=>{const E=FP.E,S=E.state(),D=FP.DATA;' + js + '}')
    E(SETUP % 'c9_hold:1')
    check('第 4 章沒開放時不能前往鏡湖', E("return E.canGoLake()") is False)
    E("FP.CONFIG.ch4=true")
    check('開放後、做完第 3 章抉擇三才能前往', E("return E.canGoLake()") is True)
    E("S.flags.c9_done=0")
    check('還沒做第 3 章抉擇三不能前往', E("return E.canGoLake()") is False)
    E("S.flags.c9_done=1")
    E("S.wpOpen=true"); pg.click('#btnWait'); pg.wait_for_timeout(300)
    txt = pg.inner_text('#townBody') if pg.locator('#townModal:not(.hidden)').count() else ''
    check('傳送點畫面有第 4 章與「前往鏡湖」', '第 4 章' in txt and '前往鏡湖' in txt)
    pg.screenshot(path=os.path.join(outd, 'ch4_wp.png'))
    if pg.locator('#townModal:not(.hidden)').count(): pg.keyboard.press('Escape')
    check('前往成功', E("return E.goLake()") is True)
    st = E("return {id:S.lv.id,camp:E.campId(),ch:E.chapter(),snap:E.snapshot(),name:E.campName()}")
    check('到了湖岸營地、第 4 章', st['id'] == 'camp4' and st['camp'] == 'lake' and st['ch'] == 4 and st['name'] == '湖岸營地')
    check('狀態快照帶第 4 章開局來由', st['snap']['ch'] == 4 and st['snap'].get('ch4From') == '讓根繼續撐著第三封印')
    check('劇情節點 lake', E("const b=E.beats().find(b=>b.k==='lake');return !!b&&b.route==='c9_hold'&&FP.Bridge.beatLine(b).includes('鏡湖')") is True)
    check('營地地圖 24×18、有傳送點／倉庫／回城門／出口', E("const c=D.CAMPS.lake,m=c.map.join('');return [c.map.length,c.map.every(r=>r.length===24),['W','B','O','>'].every(k=>m.includes(k))]") == [18, True, True])
    check('NPC 都站在地板上', E("const c=D.CAMPS.lake;return c.npcs.every(n=>c.map[n.y][n.x]==='.')") is True)
    check('營地有 NPC 與私人地點', E("return [E.npcs().length>=4, E.privatePlaces().map(p=>p.id).join(',')]") == [True, 'mytent,theirtent,lighthouse'])
    # M11-2 會合：封印路線（c3_seal）蕾雅娜、伊蘿絲、麥琳、卡爾德、蘿珊都跟過來
    ids = E("return E.npcs().map(n=>n.id).sort().join(',')")
    print('  湖岸營地：', ids)
    check('會合：麥琳、卡爾德、蕾雅娜、伊蘿絲、蘿珊、赫德、奧菈都在', all(k in ids.split(',') for k in ['marin','kald','leia','iris','rosa','hed','aura']))
    check('還沒救出洛恩、蘭希不在', 'loen' not in ids and 'lanxi' not in ids)
    check('營地手繪圖（俯視與斜角）', E("return [FP.IMG.camp[E.campId()], FP.IMG.campIso[E.campId()]].join(',')") == 'camp_lake,camp_lake_iso')
    E("S.flags.loen_saved=1")
    check('救出洛恩後他在營地', 'loen' in E("return E.npcs().map(n=>n.id).join(',')"))
    E("S.flags.loen_saved=0")
    check('不會再出現前往鏡湖', E("return E.canGoLake()") is False)
    pg.click('#btnWait'); pg.wait_for_timeout(500); pg.screenshot(path=os.path.join(outd, 'ch4_camp.png'))
    # 走下鏡湖、每一區都能進
    ids = E("return Object.keys(D.AREAS).filter(k=>D.AREAS[k].ch===4&&D.AREAS[k].type!=='camp')")
    check('第 4 章有 11 個區域', len(ids) == 11)
    wpids = E("return Object.keys(D.AREAS).filter(k=>D.AREAS[k].ch===4&&D.AREAS[k].wp&&D.AREAS[k].type!=='camp')")
    bad = []
    for a in wpids:
        r = E(f"S.wps.includes('{a}')||S.wps.push('{a}'); E.useWaypoint('{a}'); return S.lv.id+'|'+(S.lv.mons||S.mons||[]).length")
        if not r.startswith(a + '|'): bad.append((a, r))
    print('  進得去：', wpids, bad)
    check('有傳送點的區域都進得去、等級 22–28', not bad and len(wpids) >= 6 and E("return Object.keys(D.AREAS).filter(k=>D.AREAS[k].ch===4&&D.AREAS[k].type!=='camp').every(k=>D.AREAS[k].mlvl>=22&&D.AREAS[k].mlvl<=28)") is True)
    E("E.useWaypoint('camp4')")
    rk = E("const i=FP.Rank.info();S.flags.dead_mirror=1;const k=FP.Rank.info();S.flags.dead_mirror=0;return [i.deepName,i.deep,k.deepName,k.deep]")
    print('  排行：', rk)
    check('排行最深進度往第 4 章數', rk[0] == '深淵之心 第2層' and rk[2] == '第 4 章通關' and rk[3] > rk[1] > 36)
    check('委託頁有第 4 章', E("return D.QUEST.ch4.length") == 8)
    check('回得去第 3 章', E("E.useWaypoint('camp3');return S.lv.id") == 'camp3')
    sh = E("return E.npcs().map(n=>n.id).sort().join(',')")
    print('  灰鷗號：', sh)
    check('灰鷗號：跟去的人不在了，大副替蘿珊顧船（商店、倉庫）', sh == 'mate' and E("return E.npcs()[0].svc.join(',')") == 'shop,stash')
    check('沒有頁面錯誤', not errs) ; print(errs[:3]) if errs else None
    # 四種開局
    for route, frag in [('c9_self:1,vio_met:1', '斬斷所有的根'), ('c9_devour:1', '吞噬'), ('c9_devour:1,ch3_warden:1', '取代')]:
        pg, errs = fresh()
        E = lambda js: pg.evaluate('()=>{const E=FP.E,S=E.state(),D=FP.DATA;' + js + '}')
        E(SETUP % route); E("FP.CONFIG.ch4=true")
        c0 = E("return JSON.stringify(S.p.corr)")
        E("E.goLake()")
        st = E("return {from:E.snapshot().ch4From, id:S.lv.id, camp:E.campId(), npcs:E.npcs().map(n=>n.id).sort().join(','), name:E.campName()}")
        print('   ', route, st['camp'], st['npcs'])
        check(f'開局 {route}：{st["from"]}', st['id'] == 'camp4' and frag in (st['from'] or ''))
        if 'ch3_warden' in route:
            check('取代路線：營地是倒懸之城的城門，赫德、伊蘿絲不在', st['camp'] == 'gate' and st['name'] == '倒懸之城・城門' and 'hed' not in st['npcs'] and 'iris' not in st['npcs'] and 'gatekeep' in st['npcs'])
            check('取代路線：城門地圖、NPC 站在地板上', E("const c=D.CAMPS.gate;return c.map.length===18&&c.npcs.every(n=>c.map[n.y][n.x]==='.')") is True)
            check('取代路線：回城也回城門', E("E.useWaypoint('camp3');E.useWaypoint('camp4');return E.campId()") == 'gate')
            E("E.useWaypoint('camp3')")
            check('取代路線：伊蘿絲留在灰鷗號', 'iris' in E("return E.npcs().map(n=>n.id).join(',')"))
            E("E.useWaypoint('camp4')"); pg.click('#btnWait'); pg.wait_for_timeout(600); pg.screenshot(path=os.path.join(outd, 'ch4_gate.png'))
        if route.startswith('c9_self'):
            check('自己當根：薇歐跟來（在灰鷗號遇過她）', 'vio' in st['npcs'])
        if route == 'c9_devour:1':
            c1 = E("return JSON.stringify(S.p.corr)")
            check('吞噬開局：腐化有增加', c1 != c0)
    b.close()
print('ALL OK' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
