"""第 4 章理智測試（M11-5）：python3 -I test/ch4_sanity.py <repo> [截圖資料夾]"""
import sys, os, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
repo = os.path.abspath(sys.argv[1]); outd = sys.argv[2] if len(sys.argv) > 2 else '.'
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=repo)); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
ok = True
def check(name, cond, extra=None):
    global ok
    print(('PASS ' if cond else 'FAIL ') + name + ('' if cond or extra is None else f'  {extra}')); ok = ok and cond
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 400, 'height': 860}).new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(f'http://127.0.0.1:{port}/index.html'); pg.evaluate("localStorage.setItem('fp-taphint','1')"); pg.reload(); pg.wait_for_timeout(1500)
    if pg.locator('#noticeModal:not(.hidden)').count(): pg.click('#btnNoticeClose')
    pg.locator('.classcard').nth(0).click(); pg.click('#btnStartGame'); pg.wait_for_timeout(500)
    E = lambda js: pg.evaluate('()=>{const E=FP.E,S=E.state(),D=FP.DATA,T=D.TILE;' + js + '}')
    check('第 4 章以前沒有理智', E("return E.sanity()") is None)
    E("localStorage.setItem('fp-ch4','1');S.flags={dead_abbess:1,c3_done:1,c3_seal:1,ch2_start:1,dead_regent:1,c6_done:1,c6_seal:1,ch3_start:1,dead_anselia:1,c9_done:1,c9_hold:1};S.wps=['camp','camp2','camp3'];E.useWaypoint('camp3');E.goLake();S.p.lvl=28;")
    go = "const go=id=>{if(!S.wps.includes(id))S.wps.push(id);E.useWaypoint(id);};"
    tick = "const tick=n=>{for(let k=0;k<n;k++){S.turnPending=true;E.finishTurn();S.p.hp=S.st.maxhp=99999;}};"
    check('前往鏡湖：理智 100', E("return E.sanity()") == 100)
    r = E(tick + "tick(30);return E.sanity()")
    check('營地裡不會掉', r == 100, r)
    pg.click('#btnWait'); pg.wait_for_timeout(300)
    check('狀態列顯示「🕯 理智 100」', '🕯 理智 100' in pg.inner_text('#pstat'))
    r = E(go + tick + "go('lake');S.lv.mons=[];S.p.corr.v=0;S.turn=0;tick(36);return E.sanity()")
    check('野外每 6 回合 −1（36 回合 −6）', r == 94, r)
    r = E(tick + "S.p.corr.v=80;S.p.san=100;S.turn=0;tick(60);return E.sanity()")
    check('腐化越深掉得越慢（墮落 ×0.4：60 回合只掉 4）', r == 96, r)
    r = E("S.p.corr.v=0;S.p.san=100;FP.E._loseSanity(8,'test');return E.sanity()")
    check('尖叫的 8 點理智真的扣了', r == 92, r)
    # 幻影
    r = E(tick + "S.lv.mons=[];S.p.san=45;S.turn=9;tick(1);const ph=S.lv.mons.filter(m=>m.phantom);return [ph.length, ph.length?ph[0].name:'']")
    check('理智 50 以下：每 10 回合出現一隻幻影（跟真的怪一樣）', r[0] == 1 and r[1] != '', r)
    pg.click('#btnWait'); pg.wait_for_timeout(400); pg.screenshot(path=os.path.join(outd, 'ch4_phantom.png'))
    r = E(tick + """const m=S.lv.mons.find(o=>o.phantom);m.x=S.p.x+1;m.y=S.p.y;if(S.lv.map[m.x+m.y*S.lv.w]!==T.FLOOR)S.lv.map[m.x+m.y*S.lv.w]=T.FLOOR;const hp=S.p.hp=99999;
      for(let k=0;k<5;k++){FP.E._monAct(m,FP.E._dist())}const hurt=S.p.hp<hp;const t0=S.turn;FP.E.move(1,0);const gone=!S.lv.mons.includes(m);S.turnPending&&E.finishTurn();return [hurt,gone]""")
    check('幻影不會攻擊你，打到就消失', r == [False, True], r)
    r = E(tick + "S.lv.mons=[];S.p.san=20;S.turn=5;tick(1);return S.lv.mons.filter(m=>m.phantom).length")
    check('理智 25 以下：幻影每 6 回合一隻', r == 1, r)
    r = E("S.p.san=20;const c0=S.p.corr.v=20;E.addCorruption(3);const a=S.p.corr.v-c0;S.p.san=80;const c1=S.p.corr.v;E.addCorruption(3);return [a,S.p.corr.v-c1]")
    check('理智 25 以下：腐化加深的速度加倍', r == [6, 3], r)
    # 恐慌
    r = E(tick + "S.lv.mons=[];S.p.corr.v=0;S.p.san=3;FP.E._loseSanity(8,'t');const pan=S.p.status.panic;const ok=E.skill('bash')===false;return [E.sanity(),pan,ok,E.sanStage()]")
    check('理智 0：恐慌 3 回合、不能放技能', r == [0, 3, True, 3], r)
    r = E(tick + "const p=S.p;const pos=[];for(let k=0;k<12&&p.status.panic;k++){const x=p.x,y=p.y;FP.E.move(1,0);S.turnPending&&E.finishTurn();pos.push(p.x-x)}return pos")
    print('  恐慌時往右走的結果：', r)
    check('恐慌時腳不聽使喚（往右走卻走到別的方向）', any(d != 1 for d in r[:3]))
    r = E("const a=[S.p.status.panic||0, E.sanity()];FP.E._loseSanity(20,'test');a.push(E.sanity());return a")
    check('恐慌結束後理智回到 40，之後 15 回合內不再往下掉', r == [0, 40, 40], r)
    check('劇情節點：陷入恐慌', E("return E.beats().some(b=>b.k==='panic')||FP.Bridge.beatShort({k:'panic'})==='陷入恐慌'") is True)
    r = E("S.p.san=40;const sn=E.snapshot();return [sn.sanity, sn.sanityState]")
    check('狀態快照告訴 AI 理智和狀態（動搖）', r[0] == 40 and '動搖' in r[1], r)
    # 回復
    r = E(go + "go('lake');const sh=S.lv.shrine;return sh&&sh.type")
    check('第 4 章每區都有燭台祭壇', r == 'candle', r)
    r = E("const sh=S.lv.shrine;S.p.x=sh.x;S.p.y=sh.y;S.p.san=40;const c0=S.p.corr.v;E.acceptShrine();return [E.sanity(), S.p.corr.v===c0, sh.used]")
    check('燭台祭壇：理智 +30、不加腐化、只能用一次', r == [70, True, True], r)
    r = E(go + "E.useWaypoint('camp4');S.gold=9999;const i=D.TOWN.stock.findIndex(s=>s.id==='calm');const ok=E.buyStock(i);const has=S.p.belt.some(x=>x&&x.type==='calm')||S.p.bag.some(x=>x.type==='calm');return [ok,has]")
    check('湖岸營地買得到安神香', r == [True, True], r)
    r = E(go + "go('lake');S.p.san=30;const i=S.p.belt.findIndex(x=>x&&x.type==='calm');E.usePotion(i);S.turnPending&&E.finishTurn();return E.sanity()")
    check('安神香：理智 +40', r == 70, r)
    r = E("E.useWaypoint('camp4');S.p.san=20;const n=E.npcs().find(n=>n.id==='iris');S.p.x=n.x-1;S.p.y=n.y;FP.E.move(1,0);return E.sanity()")
    check('找伊蘿絲回滿理智', r == 100, r)
    r = E("E.useWaypoint('camp3');S.p.san=20;E.useWaypoint('camp4');return E.sanity()")
    check('回營地不會自己回', r == 20, r)
    check('灰鷗號買不到安神香', E("E.useWaypoint('camp3');S.gold=9999;const i=D.TOWN.stock.findIndex(s=>s.id==='calm');return E.buyStock(i)") is False)
    r = E("S.flags.c11_night=1;S.p.san=100;E.addSanity(50);return [E.sanMax(), E.sanity()]")
    check('理智上限預留：抉擇二「在回憶裡過一夜」上限 −10', r == [90, 90], r)
    E("S.flags.c11_night=0;E.useWaypoint('camp4');S.p.san=60;E.endTalk();S.wpOpen=false")
    for _ in range(2):
        if pg.locator('#townModal:not(.hidden)').count(): pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    pg.click('#btnWait'); pg.wait_for_timeout(300)
    check('理智 50 以上狀態列正常顏色', pg.locator('#pstat .san.s0').count() == 1)
    E("S.p.san=20"); pg.click('#btnWait'); pg.wait_for_timeout(300)
    check('理智 25 以下狀態列變紅', pg.locator('#pstat .san.s2').count() == 1)
    pg.screenshot(path=os.path.join(outd, 'ch4_sanity.png'))
    check('沒有頁面錯誤', not errs, errs[:3])
    b.close()
print('ALL OK' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
