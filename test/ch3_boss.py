"""第 3 章首領測試（M8-4）：python3 -I test/ch3_boss.py <repo> [截圖資料夾]"""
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
    E("localStorage.setItem('fp-ch3','1');S.flags={dead_abbess:1,c3_done:1,c3_seal:1,ch2_start:1,dead_regent:1,c6_done:1,c6_seal:1,kira_alive:1};S.wps=['camp','camp2'];E.useWaypoint('camp2');E.sail();S.p.lvl=22;")
    go = "const go=id=>{if(!S.wps.includes(id))S.wps.push(id);E.useWaypoint(id);};"
    r = E(go + "go('wreck2');const b=S.lv.mons.find(m=>m.type==='captain');return [S.lv.id,!!b,b&&b.boss,S.lv.tidal.length>0]")
    check('沉船墓場 2 層有溺死的船長、有潮間帶', r == ['wreck2', True, True, True])
    r = E("const lv=S.lv,br=lv.bossRoom;return lv.tidal.some(i=>{const x=i%lv.w,y=(i/lv.w)|0;return Math.abs(x-br.cx)<=6&&Math.abs(y-br.cy)<=6})")
    check('船長房間附近有潮間帶', r is True)
    r = E(go + "go('grove3');const b=S.lv.mons.find(m=>m.type==='anselia');return [S.lv.id,!!b,b&&b.maxhp>400]")
    check('腐林聖所 3 層有慈光院長安瑟拉', r == ['grove3', True, True])
    arena = ("const lv=S.lv,p=S.p;lv.mons=lv.mons.filter(m=>m.boss);const B=lv.mons[0];S.allies=[];lv.mpend=[];"
             "for(let y=-9;y<=9;y++)for(let x=-9;x<=9;x++){const X=p.x+x,Y=p.y+y;if(X>0&&Y>0&&X<lv.w-1&&Y<lv.h-1)lv.map[X+Y*lv.w]=T.FLOOR}"
             "B.x=p.x+2;B.y=p.y;B.awake=true;S.p.hp=S.st.maxhp=99999;const tick=n=>{for(let k=0;k<n;k++){S.turnPending=true;E.finishTurn();S.p.hp=99999;S.p.status={}}};")
    # ---------- 溺死的船長 ----------
    E(go + "go('wreck2');FP.E._setTide(false);")
    r = E(arena + "lv.tidal=lv.tidal.filter(i=>lv.map[i]===T.TIDE);B.cd.summon=0;tick(1);return lv.mons.filter(o=>o.guardOf===B.uid).length")
    check('退潮：船長叫出 1 具溺屍', r == 1)
    r = E("const lv=S.lv,B=lv.mons.find(m=>m.type==='captain');lv.mons=lv.mons.filter(o=>!o.guardOf);for(let k=0;k<6;k++){const i=lv.tidal[k];lv.map[i]=T.TIDE}B.hp=Math.round(B.maxhp*0.5);FP.E._setTide(true);const u=B.under;const h=B.hp;FP.E._monAct(B,FP.E._dist());const h2=B.hp;FP.E._damageMon(B,999,{quiet:true});return [u,h2>h,B.hp===h2,lv.map[B.x+B.y*lv.w]===T.SEA]")
    check('漲潮：船長潛進海水、回血、打不到', r == [True, True, True, True])
    r = E("const lv=S.lv,B=lv.mons.find(m=>m.type==='captain');FP.E._setTide(false);return [B.under,lv.map[B.x+B.y*lv.w]===T.TIDE]")
    check('退潮：船長浮上來', r == [False, True])
    r = E("const lv=S.lv,B=lv.mons.find(m=>m.type==='captain');const n0=lv.items.filter(f=>f.kind==='gear'&&f.item.rarity==='unique').length;FP.E._damageMon(B,99999,{quiet:true});const n1=lv.items.filter(f=>f.kind==='gear'&&f.item.rarity==='unique').length;return [!!S.flags.dead_captain,n1-n0>=1,E.beats().some(b=>b.k==='boss'&&b.name==='溺死的船長')]")
    check('打倒船長：旗標、必掉暗金、劇情節點', r == [True, True, True])
    # ---------- 安瑟拉 ----------
    E(go + "go('grove3');")
    r = E(arena + "tick(1);const nuns=lv.mons.filter(o=>o.guardOf===B.uid);B.hp=1e5;B.maxhp=1e5*1.2;FP.E._damageMon(B,100,{quiet:true});return [B.phase,nuns.length,1e5-B.hp,nuns.every(o=>!o.healer)]")
    check('第一階段：3 名唱詩修女（傷害較低），修女在時傷害 -20%', r == [1, 3, 80, True])
    r = E("const lv=S.lv,B=lv.mons.find(m=>m.type==='anselia');B.maxhp=1000;B.hp=800;B.cd.choir=0;S.turnPending=true;E.finishTurn();return B.hp>800")
    check('修女一起唱詩治療她', r is True)
    r = E("const lv=S.lv,B=lv.mons.find(m=>m.type==='anselia');lv.mons=lv.mons.filter(o=>!o.guardOf);B.hp=1e5;B.maxhp=1.2e5;FP.E._damageMon(B,100,{quiet:true});return 1e5-B.hp")
    check('修女全倒後傷害恢復', r == 100)
    r = E(arena + "B.maxhp=1000;B.hp=600;B.phase=1;const x0=B.x,y0=B.y;tick(1);const pend=lv.mpend.length+(B.cd.root>S.turn-1?1:0);const mv=[];for(let k=0;k<3;k++){S.p.x=B.x-4;tick(1)}return [B.phase,B.still,B.x===x0&&B.y===y0,pend>0]")
    check('第二階段：長根不動、預告纏根', r == [2, True, True, True])
    r = E("const lv=S.lv,p=S.p,B=lv.mons.find(m=>m.type==='anselia');lv.mpend=[];B.cd.root=0;S.p.status={};S.turnPending=true;E.finishTurn();const mp=lv.mpend[0];const hit=mp&&mp.cells.some(([x,y])=>x===p.x&&y===p.y);B.cd.root=1e9;S.turnPending=true;E.finishTurn();return [hit,S.p.status.stuck]")
    check('站在預告範圍裡被根纏住', r == [True, 'vine'])
    r = E("const lv=S.lv,p=S.p,B=lv.mons.find(m=>m.type==='anselia');S.p.status={};S.p.x=B.x-3;S.p.y=B.y;const hp=S.p.hp=99999;for(let k=0;k<6;k++){B.cd.root=1e9;FP.E._monAct(B,FP.E._dist())}return S.p.hp<hp")
    check('第二階段：藤蔓遠程攻擊', r is True)
    r = E("const lv=S.lv,B=lv.mons.find(m=>m.type==='anselia');B.hp=250;B.cd.root=1e9;S.turnPending=true;E.finishTurn();let sp=null;for(let dy=-7;dy<=7&&!sp;dy++)for(let dx=-7;dx<=7&&!sp;dx++){if(Math.max(Math.abs(dx),Math.abs(dy))!==7)continue;const x=B.x+dx,y=B.y+dy;if(x>0&&y>0&&x<lv.w&&y<lv.h&&!FP.solid(lv.map[x+y*lv.w])&&!lv.mons.some(m=>m.hp>0&&m.x===x&&m.y===y))sp=[x,y]}S.p.x=sp[0];S.p.y=sp[1];S.turnPending=true;E.finishTurn();S.p.hp=99999;const a=[B.phase,B.closed,(lv.dw||[]).length>0];const inside=Math.max(Math.abs(S.p.x-B.x),Math.abs(S.p.y-B.y));return a.concat([inside<=6])")
    check('第三階段：外圈長成樹牆、站在外面的人被推進來', r == [3, 1, True, True])
    r = E("const lv=S.lv,B=lv.mons.find(m=>m.type==='anselia');B.cd.close=0;let sp=null;for(let rr=12;rr>=8&&!sp;rr--)for(let dy=-rr;dy<=rr&&!sp;dy++)for(let dx=-rr;dx<=rr&&!sp;dx++){if(Math.max(Math.abs(dx),Math.abs(dy))!==rr)continue;const x=B.arena.x+dx,y=B.arena.y+dy;if(x>0&&y>0&&x<lv.w&&y<lv.h&&!FP.solid(lv.map[x+y*lv.w])&&!lv.mons.some(m=>m.hp>0&&m.x===x&&m.y===y))sp=[x,y]}S.p.x=sp[0];S.p.y=sp[1];S.p.hp=99999;S.turnPending=true;E.finishTurn();const d=FP.bfs(lv.map,lv.w,lv.h,B.x,B.y);return [Math.max(Math.abs(S.p.x-B.arena.x),Math.abs(S.p.y-B.arena.y))<=B.arena.r, d[S.p.x+S.p.y*lv.w]>=0]")
    check('站在樹牆圈外很遠的人也會被推進來，走得到她', r == [True, True])
    r = E("const lv=S.lv,B=lv.mons.find(m=>m.type==='anselia');const n=(lv.dw||[]).length;E.useWaypoint('camp3');S.wps.includes('grove3')||S.wps.push('grove3');E.useWaypoint('grove3');const L=S.lv;const B2=L.mons.find(m=>m.type==='anselia');const d=FP.bfs(L.map,L.w,L.h,B2.x,B2.y);return [n>0,(L.dw||[]).length,B2.closed,d[S.p.x+S.p.y*L.w]>=0]")
    check('倒下後回來：樹牆收回去重來，走得到她', r == [True, 0, 0, True])
    r = E("const lv=S.lv,B=lv.mons.find(m=>m.type==='anselia');for(let k=0;k<30;k++){B.cd.root=1e9;S.turnPending=true;E.finishTurn();S.p.hp=99999;S.p.status={}}const ok=[];for(let y=-3;y<=3;y++)for(let x=-3;x<=3;x++)ok.push(lv.map[B.x+x+(B.y+y)*lv.w]!==T.WALL||lv.dw.indexOf(B.x+x+(B.y+y)*lv.w)<0);return [B.closed,B.arena.r,ok.every(Boolean)]")
    check('最多縮到中間 7×7', r == [4, 3, True])
    r = E("const lv=S.lv,B=lv.mons.find(m=>m.type==='anselia');const h=B.hp=1e5;B.maxhp=1.2e5;FP.E._damageMon(B,100,{quiet:true});return h-B.hp")
    check('房間越小她越難躲：受到傷害 +32%', r == 132)
    sv = E("const n=S.lv.dw.length;const s=E.serialize();E.load(s);return [n,S.lv.dw.length,S.lv.dw.every(i=>S.lv.map[i]===T.WALL)]")
    check('樹牆存讀檔還在', sv[0] == sv[1] and sv[2])
    pg.click('#btnWait'); pg.wait_for_timeout(700); pg.screenshot(path=os.path.join(outd, 'ch3_anselia.png'))
    r = E("const lv=S.lv,B=lv.mons.find(m=>m.type==='anselia');const w=lv.dw.slice();FP.E._damageMon(B,1e7,{quiet:true});return [!!S.flags.dead_anselia,lv.dw.length,w.every(i=>lv.map[i]===T.FLOOR),lv.items.some(f=>f.kind==='gear'&&f.item.rarity==='unique')]")
    check('打倒安瑟拉：通關旗標、樹牆退掉、必掉暗金', r == [True, 0, True, True])
    rk = pg.evaluate("()=>{const i=FP.Rank.info();return [i.deep,i.deepName]}")
    check('排行榜：第 3 章通關＝36', rk == [36, '第 3 章通關'])
    check('首領頭像與立繪設定', E("return ['boss_captain','boss_anselia'].every(k=>FP.IMG.full.has(k))&&FP.IMG.mon.captain==='boss_captain'") is True)
    check('沒有頁面錯誤', not errs)
    if errs: print(errs[:3])
    E("localStorage.removeItem('fp-ch3')")
    b.close()
print('ALL OK' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
