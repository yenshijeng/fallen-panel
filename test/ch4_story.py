"""第 4 章劇情與抉擇測試（M11-7）：python3 -I test/ch4_story.py <repo> [截圖資料夾]"""
import sys, os, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
repo = os.path.abspath(sys.argv[1]); outd = sys.argv[2] if len(sys.argv) > 2 else '.'
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=repo)); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
ok = True; r = None
def check(name, cond):
    global ok
    print(('PASS ' if cond else 'FAIL ') + name + ('' if cond else '  ' + repr(r))); ok = ok and cond
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 400, 'height': 860}).new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e) + str(e.stack)[:600]))
    pg.goto(f'http://127.0.0.1:{port}/index.html'); pg.wait_for_timeout(1500)
    if pg.locator('#noticeModal:not(.hidden)').count(): pg.click('#btnNoticeClose')
    pg.locator('.classcard').nth(0).click(); pg.click('#btnStartGame'); pg.wait_for_timeout(500)
    E = lambda js: pg.evaluate('()=>{const E=FP.E,S=E.state(),D=FP.DATA,T=D.TILE;' + js + '}')
    START = ("localStorage.setItem('fp-ch4','1');S.flags={dead_abbess:1,c3_done:1,c3_seal:1,ch2_start:1,dead_regent:1,c6_done:1,c6_seal:1,ch3_start:1,dead_anselia:1,c9_done:1,c9_hold:1};"
             "S.levels={};S.wps=['camp','camp2','camp3'];E.useWaypoint('camp3');E.goLake();S.p.lvl=30;S.p.corr={v:0,peak:0};S.gold=99999;S.dead=false;S.beats=[];S.p.cls=CLS;S.p.alloc={};S.p.skillPts=0;S.p.attrPts=0;S.p.bonusSkill=0;S.p.bonusAttr=0;")
    go = "const go=id=>{if(!S.wps.includes(id))S.wps.push(id);E.useWaypoint(id);};"
    pick = "const pick=(id,i)=>{go(id);const ev=S.lv.event;if(!ev)return 'noev';S.p.x=ev.x;S.p.y=ev.y;E.chooseEvent(i);return ev.id};"
    st = lambda cls='knight': E(START.replace('CLS', repr(cls)))
    st()
    r = E(go + "return ['lake','chapel1','outer','tower2','memory','palace'].map(id=>{go(id);return S.lv.event&&S.lv.event.id})")
    check('事件擺在對的地方', r == ['note_lake', 'note_chapel', 'c10', 'loen', 'c11', 'lanxi_met'])
    r = E(go + pick + "pick('lake',0);pick('chapel1',0);pick('tower2',0);pick('palace',0);go('camp4');return [!!S.flags.note_lake,!!S.flags.note_chapel,!!S.flags.loen_saved,!!S.flags.lanxi_met,E.npcs().some(n=>n.id==='loen'),E.npcs().some(n=>n.id==='lanxi'),E.beats().filter(b=>b.k==='event'&&b.see).length]")
    check('線索兩張、救出洛恩（到營地）、見到蘭希（還不在營地）、劇情都附畫面', r == [True, True, True, True, True, False, 4])
    # 抉擇一
    r = E(go + pick + "go('outer');S.p.san=80;const t0=E.cityTier();pick('outer',0);return [Math.round(S.p.san),E.cityTier()-t0,!!S.flags.c10_done,E.beats().some(b=>b.k==='event'&&b.id==='c10'&&b.see)]")
    check('抉擇一・說真話：理智 −30（不打折）、陣營再一階', r == [50, 1, True, True])
    st()
    r = E(go + pick + "pick('outer',1);let n=0;for(let k=0;k<200;k++){delete S.levels.outer;go('lake');go('outer');if(S.lv.mons.some(m=>m.elite&&m.provoked&&m.faction==='enemy'))n++;}return [S.p.corr.v,n]")
    check('抉擇一・說謊：腐化 +3、進外城約 25% 被識破', r[0] == 3 and 25 <= r[1] <= 80)
    r = E(go + "S.flags.ch4_warden=true;let n=0;for(let k=0;k<60;k++){delete S.levels.outer;go('lake');go('outer');if(S.lv.mons.some(m=>m.provoked))n++;}delete S.flags.ch4_warden;return n")
    check('登上王座之後不會再被識破', r == 0)
    st()
    r = E(go + pick + "pick('outer',2);return [S.p.corr.v,!!S.flags.c10_betray,E.snapshot().done.some(t=>t.includes('同伴的斷誓'))]")
    check('抉擇一・交出同伴的秘密：腐化 +6、旗標進快照', r == [6, True, True])
    # 抉擇二＋職業個人線
    res = []
    for cls in ['knight', 'mage', 'hunter']:
        st(cls)
        res.append(E(go + "go('memory');const t=E.eventText('c11');return [t!==D.EVENTS.c11.text, E.beats().find(b=>b.k==='area'&&b.area==='回憶迴廊').see.length>30]"))
        E(go + "go('outer')")
        res.append(E("return E.beats().find(b=>b.k==='area'&&b.area==='倒懸之城・外城').see"))
    r = res
    check('職業個人線：回憶迴廊的文字與畫面照職業給', all(x == [True, True] for x in res[0::2]))
    check('職業個人線：外城的人照職業不同（瑟芙蘭／灰塔導師／中間人）', '瑟芙蘭' in res[1] and '灰塔導師' in res[3] and '中間人' in res[5])
    st()
    r = E(go + pick + "go('memory');S.p.san=40;const sp=S.p.skillPts;pick('memory',0);return [S.p.skillPts-sp,Math.round(S.p.san),E.beats().find(b=>b.id==='c11').see.includes('瑟芙蘭')]")
    check('抉擇二・拒絕改寫：技能點 +1、理智回滿、AI 拿到職業畫面', r == [1, 100, True])
    st()
    r = E(go + pick + "go('memory');S.p.san=100;const ap=S.p.attrPts;pick('memory',1);return [S.p.attrPts-ap,E.sanMax(),Math.round(S.p.san)]")
    check('抉擇二・過一夜：屬性點 +5、理智上限 90', r == [5, 90, 90])
    st()
    r = E(go + pick + "const sp=S.p.skillPts;pick('memory',2);return [S.p.corr.v,S.p.skillPts-sp,!!S.flags.fallen_tree]")
    check('抉擇二・交給深淵：腐化 +8、技能點 +1、墮落系', r == [8, 1, True])
    # 抉擇三
    KILL = "go('heart3');const a=S.lv.mons.find(m=>m.type==='mirror');a.hp=1;FP.E._damageMon(a,999999,S.p);const ev=S.lv.event;S.p.x=ev.x;S.p.y=ev.y;"
    st()
    r = E(go + KILL + "return [ev.id,E.eventOptions('c12').map(o=>o.i)]")
    check('倒影死後出現抉擇三；純淨時能選「帶蘭希離開」、不能登上王座', r == ['c12', [0, 1, 3]])
    r = E("S.p.corr={v:80,peak:4};return E.eventOptions('c12').map(o=>o.i)")
    check('墮落時能登上王座、不能帶蘭希走', r == [0, 1, 2])
    r = E("S.p.corr={v:30,peak:2};return [E.eventOptions('c12').map(o=>o.i),E.chooseEvent(3),E.chooseEvent(2)]")
    check('中間的腐化只有擊碎、接納；選不到的選項不能硬選', r == [[0, 1], False, False])
    # 擊碎
    r = E("S.p.corr={v:60,peak:3};const f=FP.E.CG.floor(S.p.corr);const sp=S.p.skillPts;E.chooseEvent(0);return [S.p.corr.v,f,S.p.skillPts-sp,!!S.flags.c12_done,E.beats().some(b=>b.k==='chend'&&b.ch===4)]")
    check('抉擇三・擊碎：腐化 −20、技能點 +1、第 4 章完', r[0] == 40 and r[2] == 1 and r[3] and r[4])
    r = E("S.p.corr={v:30,peak:4};const ev=S.lv.event;ev.used=false;delete S.flags.c12_break;E.chooseEvent(0);return [S.p.corr.v,FP.E.CG.floor(S.p.corr)]")
    check('擊碎倒影：永久底線不變', r[0] == r[1] and r[0] > 10)
    # 接納
    st()
    r = E(go + KILL + "const s0=Object.fromEntries(D.ATTRS.map(a=>[a.key,S.st[a.key]]));const sp=S.p.skillPts;E.chooseEvent(1);return [S.p.corr.v,S.p.skillPts-sp,D.ATTRS.every(a=>S.st[a.key]===s0[a.key]+3),!!S.flags.fallen_tree]")
    check('抉擇三・接納：腐化 +12、技能點 +2、所有屬性 +3', r == [12, 2, True, True])
    # 登上王座
    st()
    r = E(go + KILL + "S.p.corr={v:80,peak:4};S.p.san=30;E.chooseEvent(2);const san=S.p.san;go('outer');const ok1=S.lv.mons.filter(m=>m.cityf&&m.hp>0&&!m.provoked).every(m=>m.faction==='watch');const s0=S.p.san;for(let k=0;k<30;k++)E.wait();FP.E._loseSanity(20,'test');go('camp4');return [!!S.flags.ch4_warden,san,ok1,S.p.san===s0,E.privatePlaces().some(p=>p.id==='throne'),E.npcs().some(n=>n.id==='lanxi')]")
    check('抉擇三・王座：理智回滿、外城全中立、理智不再掉、寢殿與蘭希在營地', r == [True, 100, True, True, True, True])
    # 帶蘭希離開
    st()
    r = E(go + KILL + "const sp=S.p.skillPts;E.chooseEvent(3);go('camp4');return [!!S.flags.c12_free,!!S.flags.lanxi_free,E.sanMax(),S.p.skillPts-sp,E.npcs().some(n=>n.id==='lanxi'),E.privatePlaces().some(p=>p.id==='throne'),E.canInvite?1:1]")
    check('抉擇三・帶蘭希離開：理智上限 120、技能點 +1、蘭希在營地、沒有寢殿', r[:6] == [True, True, 120, 1, True, False])
    # 委託頁
    r = E("return [D.QUEST.ch4.length,D.QUEST.side4.length,D.QUEST.ch4.every(q=>q.flag)]")
    check('委託頁：主線 9 步、支線 2 條', r == [9, 2, True])
    pg.evaluate("()=>{const S=FP.E.state();S.flags.note_lake=1;S.flags.visit_outer=1;S.flags.c10_done=1}")
    # 抉擇視窗（截圖）
    st()
    E(go + KILL + "S.lv.mons=[];")
    pg.keyboard.press('Space'); pg.wait_for_timeout(600)
    r = [pg.locator('#eventModal:not(.hidden)').count(), pg.locator('#eventOpts .ev-opt').count()]
    check('走到碎掉的倒影上會跳出抉擇三視窗（純淨：三個選項）', r == [1, 3])
    pg.screenshot(path=os.path.join(outd, 'm117_c12.png'))
    check('沒有頁面錯誤', not errs)
    if errs: print(errs[:3])
    b.close()
print('ALL OK' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
