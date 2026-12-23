"""第 3 章疫病與聖水測試（M9-5）：python3 -I test/ch3_plague.py <repo> [截圖資料夾]"""
import sys, os, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
repo = os.path.abspath(sys.argv[1]); outd = sys.argv[2] if len(sys.argv) > 2 else '.'
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=repo)); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
ok = True
def check(name, cond):
    global ok
    print(('PASS ' if cond else 'FAIL ') + name); ok = ok and cond
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 400, 'height': 860}).new_page()
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 400, 'height': 860}).new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(f'http://127.0.0.1:{port}/index.html'); pg.wait_for_timeout(1500)
    if pg.locator('#noticeModal:not(.hidden)').count(): pg.click('#btnNoticeClose')
    pg.locator('.classcard').nth(0).click(); pg.click('#btnStartGame'); pg.wait_for_timeout(500)
    E = lambda js: pg.evaluate('()=>{const E=FP.E,S=E.state(),D=FP.DATA,T=D.TILE;' + js + '}')
    E("localStorage.setItem('fp-ch3','1');S.flags={dead_abbess:1,c3_done:1,c3_seal:1,ch2_start:1,dead_regent:1,c6_done:1,c6_seal:1,kira_alive:1};S.wps=['camp','camp2'];E.useWaypoint('camp2');E.sail();S.p.lvl=20;S.gold=99999;")
    go = "const go=id=>{if(!S.wps.includes(id))S.wps.push(id);E.useWaypoint(id);};"
    mk = "const mk=(t,dx,dy)=>{const m=FP.E._makeMonster(t,15,S.p.x+dx,S.p.y+dy);m.awake=true;S.lv.mons.push(m);return m};"
    # 染疫
    E(go + "go('harbor');")
    r = E(mk + "S.lv.mons=[];let n=0;for(let k=0;k<60;k++){S.p.hp=99999;const m=mk('ratSwarm',1,0);FP.E._monAttackOnce(m,false,0);S.lv.mons=[];if(S.p.plague>=3)break}return S.p.plague")
    check('染疫怪物命中會染疫，最多 3 層', r == 3)
    r = E("const p=S.p;const mh=S.st.maxhp;p.plague=0;FP.E._setLevel(p.lvl);const full=S.st.maxhp;p.plague=3;FP.E._setLevel(p.lvl);return [full,S.st.maxhp,Math.round(full*0.85)]")
    check('3 層疫病：最大生命 −15%', r[1] == r[2])
    r = E("const p=S.p;const reg=pl=>{p.plague=pl;p.regAcc=0;p.hp=1;FP.E._setLevel(p.lvl);for(let k=0;k<40;k++){S.turnPending=true;S.lv.mons=[];E.finishTurn()}return p.hp};const a=reg(0),c=reg(3);return [a,c]")
    check('疫病讓回血變慢', r[1] < r[0])
    r = E(go + "go('camp2');const a=S.p.plague;" + mk + "S.p.plague=0;for(let k=0;k<40;k++){S.p.hp=99999;const m=mk('ratSwarm',1,0);FP.E._monAttackOnce(m,false,0);S.lv.mons=[]}return S.p.plague")
    check('不在第 3 章的區域不會染疫', r == 0)
    # 草藥
    E(go + "go('camp3');")
    r = E("const i=D.TOWN.stock.findIndex(s=>s.id==='herb');S.p.belt=[null,null,null,null];E.buyStock(i);return [S.p.belt.filter(Boolean).map(x=>x.type)]")
    check('蘿珊賣草藥', r == [['herb']])
    r = E(go + "go('camp2');const i=D.TOWN.stock.findIndex(s=>s.id==='herb');const n=S.p.belt.filter(Boolean).length;E.buyStock(i);return S.p.belt.filter(Boolean).length-n")
    check('七泉驛買不到草藥', r == 0)
    r = E("S.p.plague=2;const i=S.p.belt.findIndex(x=>x&&x.type==='herb');E.usePotion(i);return [S.p.plague,S.p.belt.some(x=>x&&x.type==='herb')]")
    check('草藥治 1 層', r == [1, False])
    r = E("S.p.plague=0;S.p.belt[0]={uid:9e6,kind:'pot',type:'herb',name:'草藥',ch:'🌿'};const ok=E.usePotion(0);return [ok,!!S.p.belt[0]]")
    check('沒有疫病時草藥不會被喝掉', r == [False, True])
    # 聖水
    E(go + "go('harbor');")
    r = E("const p=S.p;p.plague=3;p.root=0;const c0=p.corr.v;p.belt[1]={uid:9e6+1,kind:'pot',type:'holy',name:'聖水',ch:'✨'};E.usePotion(1);return [p.plague,!!p.buffs.holy,p.corr.v-c0,p.root,E.rootStage()]")
    check('聖水：疫病全治、聖水效果、腐化 +1、根長到第一階', r == [0, True, 1, 1, '手背上長出了細細的根'])
    r = E(mk + "S.lv.mons=[];for(let k=0;k<40;k++){S.p.hp=99999;const m=mk('ratSwarm',1,0);FP.E._monAttackOnce(m,false,0);S.lv.mons=[]}return S.p.plague")
    check('聖水效果期間不會染疫', r == 0)
    r = E("return E.beats().some(b=>b.k==='root')&&!!E.snapshot().root&&!!E.snapshot().holy")
    check('根有劇情節點、AI 狀態看得到根與聖水', r is True)
    r = E("for(let k=0;k<35;k++){S.turnPending=true;S.lv.mons=[];E.finishTurn()}return !!S.p.buffs.holy")
    check('聖水效果 30 回合後退掉', r is False)
    # 根長到第三階：慈光會中立
    r = E(go + "go('hosp1');S.p.root=2;E.addRoot(1);const cult=S.lv.mons.filter(m=>m.cult&&m.hp>0);return [S.p.root,cult.length>0&&cult.every(m=>m.faction==='watch')]")
    check('根長到第三階：慈光會信徒不再主動攻擊', r == [3, True])
    r = E(go + "go('plague');const c=S.lv.mons.filter(m=>m.cult);const rat=S.lv.mons.filter(m=>m.type==='ratSwarm');return [c.every(m=>m.faction==='watch'),rat.every(m=>m.faction==='enemy')]")
    check('換區域也一樣；不是慈光會的怪照樣敵對', r == [True, True])
    r = E("const lv=S.lv,c=lv.mons.filter(m=>m.cult&&m.hp>0);if(!c.length)return 'skip';FP.E._damageMon(c[0],1,{quiet:true});return c[0].faction")
    check('先動手，附近的信徒翻臉', r in ('enemy', 'skip'))
    # 賽斯
    E(go + "go('camp3');S.flags.seth_saved=1;E.useWaypoint('camp3');")
    r = E("S.p.plague=2;E.sethCure();return S.p.plague")
    check('賽斯免費治好疫病', r == 0)
    r = E("S.flags.trim_armed=false;S.p.root=3;return E.sethTrim()")
    check('沒出去過不能剪根', r is False)
    r = E(go + "go('dock');go('camp3');const mh0=S.st.maxhp;const ok=E.sethTrim();const again=E.sethTrim();return [ok,again,S.p.root,S.st.maxhp<mh0,!!S.p.buffs.trim]")
    check('出去一趟回來：剪掉一截根（根 −1、最大生命暫時 −5%），一趟只能剪一次', r == [True, False, 2, True, True])
    pg.evaluate("()=>{const b=document.querySelector('[data-close]');b&&b.click()}"); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    E("S.talk={npc:'seth'}"); pg.evaluate("()=>document.getElementById('btnWait').click()"); pg.wait_for_timeout(400)
    pg.evaluate("()=>{const b=document.querySelector('#townTabs button[data-tab=purify]'); b&&b.click()}"); pg.wait_for_timeout(300)
    t = pg.inner_text('#townBody') if pg.locator('#townModal:not(.hidden)').count() else ''
    check('賽斯的頁面有治疫病與剪根', '治好疫病' in t and '剪' in t)
    pg.screenshot(path=os.path.join(outd, 'ch3_seth.png'))
    if pg.locator('#townModal:not(.hidden)').count(): pg.keyboard.press('Escape')
    # 掉落與黑市
    r = E(go + "go('harbor');" + mk + "S.lv.mons=[];S.lv.items=[];let n=0;for(let k=0;k<300;k++){const m=mk('cultist',1,0);FP.E._damageMon(m,99999,{quiet:true})}return S.lv.items.filter(f=>f.kind==='pot'&&f.item.type==='holy').length")
    check('慈光會信徒約 8% 掉聖水（300 隻掉 10～45 瓶）', 10 <= r <= 45)
    r = E(go + "go('camp3');return E.holyStock()")
    check('封印路線的黑市沒有聖水', r == 0)
    r = E("S.flags.c6_devour=1;S.flags.c6_seal=0;S.p.corr.v=999;" + go + "go('dock');go('camp3');const n=E.holyStock();S.p.belt=[null,null,null,null];const ok=E.buyHoly();return [n,ok,E.holyStock()]")
    check('吞噬路線：無面者的黑市有聖水', r == [2, True, 1])
    sv = E("S.p.plague=2;S.p.root=1;const s=E.serialize();E.load(s);return [S.p.plague,S.p.root]")
    check('疫病與根會存檔', sv == [2, 1])
    pg.evaluate("()=>document.getElementById('btnWait').click()"); pg.wait_for_timeout(300)
    check('狀態列顯示疫病', '疫病' in pg.inner_text('body'))
    check('沒有頁面錯誤', not errs)
    if errs: print(errs[:3])
    E("localStorage.removeItem('fp-ch3')")
    b.close()
print('ALL OK' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
