"""第 5 章骨架測試（M12-1）：python3 -I test/ch5.py <repo> [截圖資料夾]"""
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
SETUP = ("localStorage.removeItem('fp-ch5'); FP.CONFIG.ch5=false;"
         "S.flags={dead_abbess:1,c3_done:1,c3_seal:1,ch2_start:1,dead_regent:1,c6_done:1,c6_seal:1,ch3_start:1,dead_anselia:1,c9_done:1,c9_hold:1,"
         "ch4_start:1,dead_mirror:1,c12_done:1,lake_marin:1,lake_kald:1,lake_leia:1,lake_iris:1,lake_rosa:1,%s};"
         "S.wps=['camp','camp2','camp3','camp4']; S.lv.id!=='camp4'&&E.useWaypoint('camp4');")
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
    E(SETUP % 'c12_break:1')
    check('第 5 章沒開放時不能前往誓約之巔', E("return E.canGoSummit()") is False)
    E("FP.CONFIG.ch5=true")
    check('開放後、做完第 4 章抉擇三才能前往', E("return E.canGoSummit()") is True)
    E("S.flags.c12_done=0")
    check('還沒做第 4 章抉擇三不能前往', E("return E.canGoSummit()") is False)
    E("S.flags.c12_done=1")
    E("S.wpOpen=true"); pg.click('#btnWait'); pg.wait_for_timeout(300)
    txt = pg.inner_text('#townBody') if pg.locator('#townModal:not(.hidden)').count() else ''
    check('傳送點畫面有第 5 章與「前往誓約之巔」', '第 5 章' in txt and '前往誓約之巔' in txt)
    pg.screenshot(path=os.path.join(outd, 'ch5_wp.png'))
    if pg.locator('#townModal:not(.hidden)').count(): pg.keyboard.press('Escape')
    check('前往成功', E("return E.goSummit()") is True)
    st = E("return {id:S.lv.id,camp:E.campId(),ch:E.chapter(),snap:E.snapshot(),name:E.campName()}")
    check('到了山門營地、第 5 章', st['id'] == 'camp5' and st['camp'] == 'summit' and st['ch'] == 5 and st['name'] == '山門營地')
    check('狀態快照帶第 5 章開局來由', st['snap']['ch'] == 5 and st['snap'].get('ch5From') == '擊碎了自己的倒影')
    check('劇情節點 summit', E("const b=E.beats().find(b=>b.k==='summit');return !!b&&b.route==='c12_break'&&FP.Bridge.beatLine(b).includes('誓約之巔')") is True)
    check('不會再出現前往誓約之巔', E("return E.canGoSummit()") is False)
    # M12-2 山門營地
    check('營地地圖 24×18、有傳送點／倉庫／回城門／出口', E("const c=D.CAMPS.summit,m=c.map.join('');return [c.map.length,c.map.every(r=>r.length===24),['W','B','O','>'].every(k=>m.includes(k))]") == [18, True, True])
    check('山門營地與黑帳營地的 NPC 都站在地板上', E("return ['summit','blackcamp'].every(k=>{const c=D.CAMPS[k];return c.npcs.every(n=>c.map[n.y][n.x]==='.')&&c.map[c.start[1]][c.start[0]]==='.'})") is True)
    ids = E("return E.npcs().map(n=>n.id).sort().join(',')")
    print('  山門營地：', ids)
    check('最終會合：湖岸營地的人跟上山（麥琳、卡爾德、蕾雅娜、伊蘿絲、蘿珊、赫德、奧菈）', all(k in ids.split(',') for k in ['marin','kald','leia','iris','rosa','hed','aura']))
    check('蕾雅娜在，聯絡人就不在；寒衣還沒來', 'envoy' not in ids and 'hanyi' not in ids)
    check('私人地點：帳篷兩頂＋驛站頂樓的鐘室', E("return E.privatePlaces().map(p=>p.id).join(',')") == 'mytent,theirtent,belfry')
    check('營地手繪圖（俯視與斜角）', E("return [FP.IMG.camp[E.campId()], FP.IMG.campIso[E.campId()]].join(',')") == 'camp_summit,camp_summit_iso')
    r = E("S.flags.hanyi_join=1;const a=E.npcs().some(n=>n.id==='hanyi');S.p.corr={v:80,peak:4};const b=E.npcs().some(n=>n.id==='hanyi');S.p.corr={v:0,peak:0};return [a,b,E.canPrivate('hanyi')]")
    check('寒衣：審判之後來營地，腐化「墮落」以上就不在；可以邀請私下相處', r == [True, False, True])
    E("S.flags.hanyi_join=0")
    r = E("E.useWaypoint('camp4');const L=E.npcs().map(n=>n.id);E.useWaypoint('camp5');return L.join(',')")
    print('  上山之後的湖岸營地：', r)
    check('跟上山的人不再出現在湖岸營地', not any(k in r.split(',') for k in ['marin','kald','leia','iris','rosa']))
    pg.click('#btnWait'); pg.wait_for_timeout(500); pg.screenshot(path=os.path.join(outd, 'ch5_camp.png'))
    ids = E("return Object.keys(D.AREAS).filter(k=>D.AREAS[k].ch===5&&D.AREAS[k].type!=='camp')")
    check('第 5 章有 11 個區域', len(ids) == 11)
    wpids = E("return Object.keys(D.AREAS).filter(k=>D.AREAS[k].ch===5&&D.AREAS[k].wp&&D.AREAS[k].type!=='camp')")
    bad = []
    for a in wpids:
        r = E(f"S.wps.includes('{a}')||S.wps.push('{a}'); E.useWaypoint('{a}'); return S.lv.id+'|'+(S.lv.mons||[]).length")
        if not r.startswith(a + '|'): bad.append((a, r))
    print('  進得去：', wpids, bad)
    check('有傳送點的區域都進得去、等級 28–34', not bad and len(wpids) >= 6 and E("return Object.keys(D.AREAS).filter(k=>D.AREAS[k].ch===5&&D.AREAS[k].type!=='camp').every(k=>D.AREAS[k].mlvl>=28&&D.AREAS[k].mlvl<=34)") is True)
    # 區域連接：每個 up/down/side/next 都指到存在的第 5 章區域
    check('區域之間的出入口都接得上', E("const L=Object.keys(D.AREAS).filter(k=>D.AREAS[k].ch===5);return L.every(k=>['up','down','side','next'].every(f=>!D.AREAS[k][f]||D.AREAS[D.AREAS[k][f]]))") is True)
    E("E.useWaypoint('camp5')")
    rk = E("const i=FP.Rank.info();S.flags.dead_oath=1;const k=FP.Rank.info();S.flags.dead_oath=0;return [i.deepName,i.deep,k.deepName,k.deep]")
    print('  排行：', rk)
    check('排行最深進度往第 5 章數、打倒大誓約＝全破', rk[2] == '全破' and rk[3] > rk[1] > 48)
    check('委託頁有第 5 章', E("return D.QUEST.ch5.length>=5&&D.QUEST.side5.length===2") is True)
    E("S.wpOpen=true"); E("FP.UI&&0"); 
    check('回得去第 4 章', E("E.useWaypoint('camp4');return S.lv.id") == 'camp4')
    check('死亡回城回山門營地', E("E.useWaypoint('pilgrim');return FP.DATA.CHAPTERS[E.chapter()].camp") == 'camp5')
    check('沒有頁面錯誤', not errs); print(errs[:3]) if errs else None
    # 其他三種開局
    for route, frag in [('c12_accept:1', '接納'), ('c12_free:1,lanxi_free:1', '蘭希'), ('ch4_warden:1', '王座')]:
        pg, errs = fresh()
        E = lambda js: pg.evaluate('()=>{const E=FP.E,S=E.state(),D=FP.DATA;' + js + '}')
        E(SETUP % route); E("FP.CONFIG.ch5=true"); E("E.goSummit()")
        st = E("return {from:E.snapshot().ch5From, id:S.lv.id, camp:E.campId(), npcs:E.npcs().map(n=>n.id).sort().join(','), name:E.campName(), stair:S.wps.includes('stair1')}")
        print('   ', route, st['camp'], st['npcs'])
        check(f'開局 {route}：{st["from"]}', st['id'] == 'camp5' and frag in (st['from'] or ''))
        if route.startswith('c12_free'):
            check('帶蘭希離開：蘭希在營地、天梯 1 層傳送點已開', 'lanxi' in st['npcs'] and st['stair'])
        if route == 'ch4_warden:1':
            check('取代路線：黑帳營地', st['camp'] == 'blackcamp' and st['name'] == '黑帳營地')
            check('取代路線：回城也回黑帳營地', E("E.useWaypoint('camp4');E.useWaypoint('camp5');return E.campId()") == 'blackcamp')
            check('黑帳營地：守門人、無面者、奧菈在，赫德、伊蘿絲不在', all(k in st['npcs'] for k in ['gatekeep','faceless','aura']) and 'hed' not in st['npcs'] and 'iris' not in st['npcs'])
            check('黑帳營地：私人地點有黑帳與倒懸王宮的寢殿', E("return E.privatePlaces().map(p=>p.id).join(',')") == 'blacktent,theirtent,throne')
        check(f'{route} 沒有頁面錯誤', not errs)
    # 第 1 章取代過也算
    pg, errs = fresh()
    E = lambda js: pg.evaluate('()=>{const E=FP.E,S=E.state(),D=FP.DATA;' + js + '}')
    E(SETUP % 'c12_break:1,ch1_warden:1'); E("FP.CONFIG.ch5=true"); E("E.goSummit()")
    check('第 1 章取代過：第 5 章也是黑帳營地', E("return E.campId()") == 'blackcamp')
    b.close()
print('ALL OK' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
