"""第 2 章首領測試（M8-4）：python3 -I test/ch2_boss.py <repo> [截圖資料夾]"""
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
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(f'http://127.0.0.1:{port}/index.html'); pg.wait_for_timeout(1500)
    if pg.locator('#noticeModal:not(.hidden)').count(): pg.click('#btnNoticeClose')
    pg.locator('.classcard').nth(0).click(); pg.click('#btnStartGame'); pg.wait_for_timeout(500)
    E = lambda js: pg.evaluate('()=>{const E=FP.E,S=E.state(),D=FP.DATA,T=D.TILE;' + js + '}')
    E("localStorage.setItem('fp-ch2','1');S.flags.dead_abbess=1;S.flags.c3_done=1;S.flags.c3_devour=1;E.goSouth();S.p.lvl=16;")
    # 進到首領層
    go = "const go=id=>{if(!S.wps.includes(id))S.wps.push(id);E.useWaypoint(id);};"
    r = E(go + "go('well2');const b=S.lv.mons.find(m=>m.type==='thirster');return [S.lv.id,!!b,b&&b.boss]")
    check('乾井第2層有渴死者', r == ['well2', True, True])
    r = E(go + "go('sanct3');const b=S.lv.mons.find(m=>m.type==='regent');return [S.lv.id,!!b,b&&b.maxhp>300]")
    check('聖所第3層有攝政瓦洛斯', r == ['sanct3', True, True])
    # 擂台：清空，把首領放在玩家旁邊
    arena = ("const lv=S.lv,p=S.p;lv.mons=lv.mons.filter(m=>m.boss);const B=lv.mons[0];S.allies=[];"
             "for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++){const i=p.x+x+(p.y+y)*lv.w;if(i>=0&&i<lv.map.length)lv.map[i]=T.FLOOR}"
             "B.x=p.x+2;B.y=p.y;B.awake=true;S.p.hp=S.st.maxhp=99999;const tick=n=>{for(let k=0;k<n;k++){S.turnPending=true;E.finishTurn();S.p.hp=99999}};")
    # 渴死者
    E(go + "go('well2');")
    r = E(arena + "B.hp=B.maxhp-60;B.cd.drain=0;tick(1);return [B.hp>B.maxhp-60]")
    check('渴死者吸水會回血', r == [True])
    r = E(arena + "B.hp=Math.round(B.maxhp*0.3);B.cd.spray=0;B.cd.drain=1e9;tick(1);const q=lv.dq?lv.dq.length:0;return [B.half,q>0]")
    check('渴死者血少後噴沙、身邊變流沙', r == [True, True])
    sv = E("const n=S.lv.dq.length;const s=E.serialize();E.load(s);return [n,S.lv.dq.length,S.lv.dq.every(i=>S.lv.map[i]===T.QUICK)]")
    check('噴出來的流沙存讀檔還在', sv[0] == sv[1] and sv[2])
    r = E("const B=S.lv.mons.find(m=>m.type==='thirster');FP.E._damageMon(B,99999,{quiet:true});return [!!S.flags.dead_thirster,E.beats().some(b=>b.k==='boss'&&b.name==='渴死者')]")
    check('打倒渴死者：旗標與劇情節點', r == [True, True])
    # 瓦洛斯
    E(go + "go('sanct3');")
    r = E(arena + "B.cd.summon=0;tick(1);const g=lv.mons.filter(o=>o.guardOf===B.uid);B.hp=1e6;B.maxhp=1e6*1.2;FP.E._damageMon(B,100,{quiet:true});const red=1e6-B.hp;return [B.phase,g.length,red]")
    check('第一階段：叫出 2 個僕從，僕從在時只受一半傷害', r == [1, 2, 50])
    r = E("const B=S.lv.mons.find(m=>m.type==='regent');S.lv.mons=S.lv.mons.filter(o=>!o.guardOf);B.hp=1e6;FP.E._damageMon(B,100,{quiet:true});return 1e6-B.hp")
    check('僕從死光後傷害恢復', r == 100)
    r = E(arena + "B.maxhp=1000;B.hp=600;B.cd.summon=1e9;B.x=p.x+3;tick(1);const moved=lv.dq&&lv.dq.length>0;S.p.status={};for(let k=0;k<30&&!S.p.status.slow;k++){B.x=p.x+1;B.y=p.y;FP.E._monAttackOnce(B,false,0)}return [B.phase,B.sandTrail,moved,!!S.p.status.slow]")
    check('第二階段：走過留流沙、近戰命中拖慢', r == [2, True, True, True])
    r = E(arena + "B.maxhp=1000;B.hp=250;B.cd.summon=1e9;B.x=p.x+3;tick(1);const st=E.storming();tick(1);const pend=lv.mpend.length;return [B.phase,st,pend>0]")
    check('第三階段：沙暴籠罩、沙柱先預告', r == [3, True, True])
    r = E("const p=S.p,lv=S.lv;const mp=lv.mpend[0];const hit=mp.cells.some(([x,y])=>x===p.x&&y===p.y);S.p.hp=99999;S.turnPending=true;E.finishTurn();return [hit,S.p.hp<99999]")
    check('站在預告範圍裡被沙柱打到', r == [True, True])
    sv = E("const s=E.serialize();E.load(s);const S2=E.state();S2.turnPending=true;E.finishTurn();return E.storming()")
    check('第三階段存讀檔後沙暴還在', sv is True)
    pg.evaluate("()=>document.querySelector('[data-close]').click()"); pg.wait_for_timeout(700)
    pg.screenshot(path=os.path.join(outd, 'ch2_regent.png'))
    r = E("const B=S.lv.mons.find(m=>m.type==='regent');B.cd.summon=0;B.hp=100;S.turnPending=true;E.finishTurn();FP.E._damageMon(B,99999,{quiet:true});return [!!S.flags.dead_regent,E.storming(),S.lv.mons.some(o=>o.guardOf)]")
    check('打倒瓦洛斯：第 2 章通關旗標、沙暴停、僕從消失', r == [True, False, False])
    rk = pg.evaluate("()=>{const i=FP.Rank.info();return [i.deep,i.deepName]}")
    check('排行榜：第 2 章通關＝24', rk == [24, '第 2 章通關'])
    check('沒有頁面錯誤', not errs)
    if errs: print(errs[:3])
    b.close()
print('ALL OK' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
