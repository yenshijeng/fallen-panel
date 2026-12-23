"""第 3 章劇情與抉擇測試（M9-7）：python3 -I test/ch3_story.py <repo> [截圖資料夾]"""
import sys, os, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
repo = os.path.abspath(sys.argv[1]); outd = sys.argv[2] if len(sys.argv) > 2 else '.'
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=repo)); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
ok = True
def check(name, cond, v=None):
    global ok, r
    print(('PASS ' if cond else 'FAIL ') + name + ('' if cond else '  '+repr(r))); ok = ok and cond
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 400, 'height': 860}).new_page()
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 400, 'height': 860}).new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(f'http://127.0.0.1:{port}/index.html'); pg.wait_for_timeout(1500)
    if pg.locator('#noticeModal:not(.hidden)').count(): pg.click('#btnNoticeClose')
    pg.locator('.classcard').nth(0).click(); pg.click('#btnStartGame'); pg.wait_for_timeout(500)
    E = lambda js: pg.evaluate('()=>{const E=FP.E,S=E.state(),D=FP.DATA,T=D.TILE;' + js + '}')
    START = "localStorage.setItem('fp-ch3','1');S.flags={dead_abbess:1,c3_done:1,c3_seal:1,ch2_start:1,dead_regent:1,c6_done:1,c6_seal:1,kira_alive:1};S.levels={};S.wps=['camp','camp2'];E.useWaypoint('camp2');E.sail();S.p.lvl=20;S.p.corr.v=0;S.p.corr.peak=0;S.p.root=0;S.gold=99999;S.dead=false;"
    go = "const go=id=>{if(!S.wps.includes(id))S.wps.push(id);E.useWaypoint(id);};"
    pick = "const pick=(id,i)=>{go(id);const ev=S.lv.event;if(!ev)return 'noev';S.p.x=ev.x;S.p.y=ev.y;E.chooseEvent(i);return ev.id};"
    E(START)
    r = E(go + "return ['dock','wreck1','harbor','hosp2','forest','plague'].map(id=>{go(id);return S.lv.event&&S.lv.event.id})")
    check('事件擺在對的地方', r == ['note_queue', 'note_ship', 'c7', 'seth', 'vio', 'c8'])
    r = E(go + pick + "pick('dock',0);pick('wreck1',0);return [!!S.flags.note_queue,!!S.flags.note_ship]")
    check('兩張線索：排隊、沉船', r == [True, True])
    # c7 擋下
    r = E(go + pick + "pick('harbor',0);go('camp3');const i=D.TOWN.stock.findIndex(s=>s.id==='herb');const a=E.stockPrice(i);delete S.flags.c7_block;const b2=E.stockPrice(i);S.flags.c7_block=true;S.p.root=3;go('harbor');const hostile=S.lv.mons.filter(m=>m.cult&&m.hp>0).every(m=>m.faction==='enemy');return [!!S.flags.c7_block,a<b2,hostile]")
    check('抉擇一・擋下：旗標、蘿珊便宜一成、根滿了下港信徒仍敵對', r == [True, True, True])
    # c7 混進
    E(START)
    r = E(go + pick + "go('hosp1');const n0=S.lv.mons.length;delete S.levels.hosp1;pick('harbor',1);go('hosp1');return [S.p.corr.v,S.p.root,S.lv.mons.length<=Math.ceil(n0*0.6)]")
    check('抉擇一・混進：腐化 +3、根一階、救護院 1 層敵人少一半', r == [3, 1, True])
    # c7 真相（乾淨）
    E(START)
    r = E(go + pick + "go('harbor');const n0=S.lv.mons.filter(m=>m.cult).length;delete S.levels.harbor;pick('harbor',2);const n1=S.lv.mons.filter(m=>m.cult).length;return [!!S.flags.c7_truth_calm,n1<n0,E.beats().some(b=>b.k==='truth'&&b.out==='calm')]")
    check('抉擇一・真相（乾淨）：下港信徒少一半、有劇情節點', r == [True, True, True])
    # c7 真相（墮落）
    E(START)
    r = E(go + pick + "S.p.corr.v=80;S.p.corr.peak=80;go('harbor');const n0=S.lv.mons.length;pick('harbor',2);const n1=S.lv.mons.length;S.p.root=3;go('hosp1');const hostile=S.lv.mons.filter(m=>m.cult&&m.hp>0).every(m=>m.faction==='enemy');return [!!S.flags.cult_hunt,n1-n0,hostile]")
    check('抉擇一・真相（墮落）：被追殺、多一群精英、根滿也不認你', r[0] is True and r[1] == 4 and r[2] is True)
    # seth / vio
    E(START)
    r = E(go + pick + "pick('hosp2',0);pick('forest',0);go('camp3');return [!!S.flags.seth_saved,!!S.flags.vio_met,E.npcs().some(n=>n.id==='seth')&&E.npcs().some(n=>n.id==='vio')]")
    check('救出賽斯、遇見薇歐，兩人都上船', r == [True, True, True])
    # c8
    E(START)
    r = E(go + pick + "go('forest');const n0=S.lv.mons.length;delete S.levels.forest;pick('plague',0);go('forest');return [!!S.flags.c8_give,S.lv.mons.length<n0]")
    check('抉擇二・分聖水：腐林怪物變少', r == [True, True])
    E(START)
    r = E(go + pick + "pick('plague',1);" + "go('harbor');S.lv.mons=[];let n=0;for(let k=0;k<400;k++){S.p.hp=99999;S.p.plague=0;const m=FP.E._makeMonster('ratSwarm',15,S.p.x+1,S.p.y);m.awake=true;S.lv.mons.push(m);FP.E._monAttackOnce(m,false,0);S.lv.mons=[];if(S.p.plague)n++}return [S.p.corr.v,!!S.flags.c8_burn,n]")
    check('抉擇二・燒村：腐化 +6、染疫機率減半', r[0] == 6 and r[1] and 20 <= r[2] <= 60)
    E(START)
    r = E(go + pick + "const sp=S.p.skillPts;pick('plague',2);return [S.p.corr.v,S.p.skillPts-sp,!!S.flags.fallen_tree]")
    check('抉擇二・交換：腐化 +8、技能點 +1、墮落系解鎖', r == [8, 1, True])
    # c9 放在安瑟拉死後
    E(START)
    r = E(go + "go('grove3');const a=S.lv.mons.find(m=>m.type==='anselia');FP.E._damageMon(a,999999,S.p);return [!!S.flags.dead_anselia,S.lv.event&&S.lv.event.id]")
    check('安瑟拉死後出現抉擇三', r == [True, 'c9'])
    r = E("const ev=S.lv.event;S.p.x=ev.x;S.p.y=ev.y;const sp=S.p.skillPts;E.chooseEvent(0);return [!!S.flags.c9_hold,!!S.flags.vio_forest,S.p.skillPts-sp,E.beats().some(b=>b.k==='chend'&&b.ch===3)]")
    check('抉擇三・讓根撐著：薇歐留在森林、技能點 +1、第 3 章完', r == [True, True, 1, True])
    r = E(go + "go('camp3');return E.npcs().some(n=>n.id==='vio')")
    check('薇歐不在船上', r is False)
    E(START)
    r = E(go + "go('grove3');const a=S.lv.mons.find(m=>m.type==='anselia');FP.E._damageMon(a,999999,S.p);const ev=S.lv.event;S.p.x=ev.x;S.p.y=ev.y;E.chooseEvent(1);S.flags.c6_devour=true;S.flags.vio_met=true;go('camp3');const lvl=S.p.lvl;delete S.flags.c9_self;FP.E._setLevel(lvl);const before=S.st.maxhp;S.flags.c9_self=true;FP.E._setLevel(lvl);return [!!S.flags.c9_self,S.st.maxhp,Math.round(before*0.9),E.npcs().some(n=>n.id==='vio'),FP.E.holyStock?FP.E.holyStock():0]")
    check('抉擇三・自己當根：最大生命 −10%、薇歐在船上、聖水不再賣', r[0] and abs(r[1] - r[2]) <= 1 and r[3] is True and r[4] == 0)
    E(START)
    r = E(go + "go('grove3');const a=S.lv.mons.find(m=>m.type==='anselia');FP.E._damageMon(a,999999,S.p);const ev=S.lv.event;S.p.x=ev.x;S.p.y=ev.y;const c=S.p.corr.v;E.chooseEvent(2);return [S.p.corr.v-c,!!S.flags.c9_devour]")
    check('抉擇三・吞噬：腐化 +15', r == [15, True])
    E(START)
    r = E(go + "go('grove3');const a=S.lv.mons.find(m=>m.type==='anselia');FP.E._damageMon(a,999999,S.p);const ev=S.lv.event;S.p.x=ev.x;S.p.y=ev.y;S.p.corr.v=10;E.chooseEvent(3);const no=!S.flags.ch3_warden;S.p.corr.v=80;S.p.corr.peak=80;E.chooseEvent(3);go('forest');return [no,!!S.flags.ch3_warden,S.p.root,S.lv.mons.filter(m=>m.hp>0&&!m.boss).every(m=>m.faction!=='enemy')]")
    check('抉擇三・取代看守者：要墮落才選得到；腐林不再攻擊、根到第三階', r == [True, True, 3, True])
    # 第 2 章取代看守者：腐林非信徒的怪不打你
    E(START)
    r = E(go + "S.flags.ch2_warden=true;go('forest');const ms=S.lv.mons.filter(m=>m.hp>0&&!m.boss);return [ms.filter(m=>!m.cult).every(m=>m.faction==='watch'),ms.filter(m=>m.cult).every(m=>m.faction==='enemy')]")
    check('第 2 章看守者：腐林的怪認得你，慈光會不認', r == [True, True])
    # 職業台詞
    r = E("return ['knight','mage','hunter'].map(c=>{const s=D.AREAS.hosp1.see,g=D.AREAS.grove1.see;return !!(s[c]&&g[c])})")
    check('救護院、聖所有三種職業的專屬描寫', r == [True, True, True])
    r = E("return D.QUEST.ch3.length")
    check('第 3 章任務清單 ≥ 7 步', r >= 7)
    check('沒有 JS 錯誤', not errs)
    if errs: print(errs[:3])
    b.close()
srv.shutdown()
print('ALL PASS' if ok else 'SOME FAIL'); sys.exit(0 if ok else 1)
