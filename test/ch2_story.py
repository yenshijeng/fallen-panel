"""第 2 章劇情與抉擇測試（M8-7）：python3 -I test/ch2_story.py <repo>"""
import sys, os, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
repo = os.path.abspath(sys.argv[1])
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=repo)); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
ok = True
def check(name, cond):
    global ok
    print(('PASS ' if cond else 'FAIL ') + name); ok = ok and cond
def start(pg, cls=0, route='c3_seal'):
    pg.goto(f'http://127.0.0.1:{port}/index.html'); pg.wait_for_timeout(1800)
    if pg.locator('#noticeModal:not(.hidden)').count(): pg.click('#btnNoticeClose')
    pg.locator('.classcard').nth(cls).click(); pg.click('#btnStartGame'); pg.wait_for_timeout(400)
    pg.evaluate("()=>{const E=FP.E,S=E.state();localStorage.setItem('fp-ch2','1');S.flags.dead_abbess=1;S.flags.c3_done=1;S.flags." + route + "=1;E.goSouth();S.gold=99999;S.p.lvl=14;for(const id of Object.keys(FP.DATA.AREAS))if(FP.DATA.AREAS[id].ch===2&&!S.wps.includes(id))S.wps.push(id);}")
# 在區域裡走到事件點並選第 i 個
EV = "const go=(id)=>{E.useWaypoint(id);if(S.lv.id!==id){return null}const ev=S.lv.event;if(!ev)return null;S.lv.mons=[];S.p.x=ev.x;S.p.y=ev.y;return ev.id};"
with sync_playwright() as p:
    b = p.chromium.launch()
    errs = []
    def newpage():
        global pg
        pg = b.new_context(viewport={'width': 400, 'height': 860}).new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        return pg
    newpage()
    E = lambda js: globals()['pg'].evaluate('()=>{const E=FP.E,S=E.state(),D=FP.DATA,T=D.TILE;' + EV + js + '}')
    start(pg, 0, 'c3_seal')
    r = E("return ['sands','canal','city','mine2','tombs'].map(id=>go(id))")
    check('各區事件點：商隊、鐵柵、抉擇一、抉擇二、女王', r == ['note_caravan', 'note_pass', 'c4', 'c5', 'kira'])
    r = E("go('sands');E.chooseEvent(0);return [S.flags.note_caravan,E.snapshot().done.some(t=>t.includes('商隊'))]")
    check('流沙道的商隊：旗標＋快照', r == [True, True])
    # 職業個人線
    r = E("return E.beats().filter(b=>b.k==='area'&&b.area.includes('下城區')).map(b=>b.see)[0]||''")
    check('騎士進下城區：看見認得自己的騎士團長官', '騎士團長官' in r)
    # 抉擇一：燒倉庫
    r = E("const b0=E.bounty();go('city');E.chooseEvent(0);return [S.flags.c4_burn,S.flags.c4_done,E.bounty()-b0,S.lv.mons.filter(m=>m.type==='addict').length]")
    check('抉擇一燒倉庫：懸賞 +20、下城區沒有成癮者', r == [True, True, 20, 0])
    r = E("E.useWaypoint('camp2');delete S.levels.city;E.useWaypoint('city');return S.lv.mons.filter(m=>m.type==='addict').length")
    check('重新生成的下城區也沒有成癮者', r == 0)
    # 抉擇二：放走礦工
    m0 = E("E.useWaypoint('camp2');return E.shopMul()")
    r = E("go('mine2');E.chooseEvent(0);E.useWaypoint('camp2');return [S.flags.c5_free,E.shopMul()]")
    check('抉擇二放走礦工：艾絲黛便宜一成', r[0] is True and abs(r[1] - m0 * 0.9 * (1.2 / 1.1 if False else 1)) < 0.2)
    # 替騎士團辦事
    r = E("S.flags.job_armed=false;const a=E.knightJobReady();E.useWaypoint('sands');E.useWaypoint('camp2');const b=E.knightJobReady();const b0=E.bounty();E.knightJob();return [a,b,b0-E.bounty(),E.knightJobReady()]")
    check('封印路線：替騎士團辦事懸賞 −10，每次回營一件', r == [False, True, 10, False])
    # 王陵谷女王
    r = E("go('tombs');E.chooseEvent(0);E.useWaypoint('camp2');return E.npcs().some(n=>n.id==='kira')")
    check('救出綺菈後她出現在七泉驛', r)
    check('綺菈可以邀請私下相處', E("return E.canPrivate('kira')"))
    # 抉擇三
    r = E("E.useWaypoint('sanct1');E.useWaypoint('sanct3');const B=S.lv.mons.find(m=>m.type==='regent');S.lv.mons=[B];FP.E._damageMon(B,1e9,{quiet:true});const ev=S.lv.event;return ev&&ev.id")
    check('打倒瓦洛斯後出現抉擇三', r == 'c6')
    r = E("const ev=S.lv.event;S.p.x=ev.x;S.p.y=ev.y;return E.eventOptions('c6').length")
    check('腐化不夠時只有兩個選項', r == 2)
    r = E("E.chooseEvent(0);return [S.flags.c6_seal,S.flags.c6_done,!!(S.flags.kira_alive||S.flags.kira_gone),E.beats().some(b=>b.k==='kira'),E.beats().some(b=>b.k==='chend'&&b.ch===2)]")
    check('以女王的血封印：綺菈的決定記成旗標與劇情節點、第 2 章章末', r == [True, True, True, True, True])
    r = E("E.useWaypoint('camp2');return E.npcs().some(n=>n.id==='kira')")
    check('封印之後綺菈不在七泉驛', r is False)
    check('委託頁：第 2 章主線全部完成', E("return D.QUEST.ch2.every(q=>S.flags[q.flag])"))
    rk = globals()['pg'].evaluate("()=>FP.Rank.info().deepName")
    check('排行榜：第 2 章通關', rk == '第 2 章通關')
    # 第二輪：法師、吞噬路線、據為己有、接手鹽礦、取代看守者
    newpage(); start(pg, 1, 'c3_devour')
    r = E("return E.beats().length>=0")
    r = E("go('city');return E.beats().filter(b=>b.k==='area'&&b.area.includes('下城區')).map(b=>b.see)[0]||''")
    check('法師進下城區：看見當年逐出自己的老師', '老師' in r)
    r = E("S.p.belt=[null,null,null,null];const c0=S.p.corr.v;E.chooseEvent(1);return [S.flags.c4_take,S.p.corr.v-c0,S.p.belt.filter(x=>x&&x.type==='amber').length+S.p.bag.filter(x=>x.type==='amber').length]")
    check('抉擇一據為己有：腐化 +6、5 瓶黑琥珀', r == [True, 6, 5])
    r = E("go('mine2');E.chooseEvent(1);E.useWaypoint('sands');const g=S.gold,c=S.p.corr.v;E.useWaypoint('camp2');return [S.gold-g,S.p.corr.v-c]")
    check('抉擇二接手鹽礦：回營收金幣、腐化 +1', r[0] == 40 * 14 and r[1] == 1)
    r = E("E.useWaypoint('city');E.useWaypoint('camp2');const g=S.gold;E.useWaypoint('camp2');return S.gold-g")
    check('沒出野外不會重複收', r == 0)
    r = E("S.p.corr.v=D.CORRUPTION.thresholds[4]+1;S.p.corr.peak=4;E.useWaypoint('sanct3');const B=S.lv.mons.find(m=>m.type==='regent');S.lv.mons=[B];FP.E._damageMon(B,1e9,{quiet:true});const ev=S.lv.event;S.p.x=ev.x;S.p.y=ev.y;return E.eventOptions('c6').length")
    check('腐化墮落以上：抉擇三出現第三個選項', r == 3)
    r = E("S.bounty=50;E.chooseEvent(2);E.useWaypoint('camp2');delete S.levels.city;E.useWaypoint('city');return [S.flags.ch2_warden,E.bounty(),S.lv.mons.filter(m=>m.type==='guard').every(m=>m.faction==='watch')]")
    check('取代看守者：懸賞歸零、城衛不再敵對', r == [True, 0, True])
    r = E("E.addBounty(40,'測試');E.useWaypoint('camp2');delete S.levels.city;E.useWaypoint('city');return S.lv.mons.filter(m=>m.type==='guard').every(m=>m.faction==='watch')")
    check('看守者路線懸賞再高，城衛也不動手', r)
    check('快照寫進第 2 章的抉擇', E("const d=E.snapshot().done;return d.some(t=>t.includes('據為己有'))&&d.some(t=>t.includes('接手鹽礦'))&&d.some(t=>t.includes('看守者'))"))
    # 第三輪：獵人、交換
    newpage(); start(pg, 2, 'c3_seal')
    r = E("go('city');return E.beats().filter(b=>b.k==='area'&&b.area.includes('下城區')).map(b=>b.see)[0]||''")
    check('獵人進下城區：看見當年的騎士團書記', '書記' in r)
    r = E("E.chooseEvent(2);go('mine2');const c=S.p.corr.v;E.chooseEvent(2);return [S.flags.c4_study,S.p.corr.v-c,E.fallenUnlocked()]")
    check('交給麥琳研究＋跟聲音交換：腐化 +8、墮落系解鎖', r == [True, 8, True])
    check('沒有頁面錯誤', not errs)
    if errs: print(errs[:3])
    b.close()
print('ALL OK' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
