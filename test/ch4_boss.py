"""第 4 章首領測試（M11-4）：python3 -I test/ch4_boss.py <repo> [截圖資料夾]"""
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
    E("localStorage.setItem('fp-ch4','1');S.flags={dead_abbess:1,c3_done:1,c3_seal:1,ch2_start:1,dead_regent:1,c6_done:1,c6_seal:1,ch3_start:1,dead_anselia:1,c9_done:1,c9_hold:1};S.wps=['camp','camp2','camp3'];E.useWaypoint('camp3');E.goLake();S.p.lvl=30;S.p.skills={bash:3,whirl:1,resolve:2};")
    go = "const go=id=>{if(!S.wps.includes(id))S.wps.push(id);E.useWaypoint(id);};"
    r = E(go + "go('chapel2');const b=S.lv.mons.find(m=>m.type==='ago');return [S.lv.id,!!b,b&&b.boss]")
    check('沉沒的聖堂 2 層有亞戈', r == ['chapel2', True, True])
    r = E(go + "go('heart3');const b=S.lv.mons.find(m=>m.type==='mirror');return [S.lv.id,!!b,b&&b.maxhp>1500]")
    check('深淵之心 3 層有倒影', r == ['heart3', True, True])
    arena = ("const lv=S.lv,p=S.p;lv.mons=lv.mons.filter(m=>m.boss);const B=lv.mons[0];S.allies=[];lv.mpend=[];"
             "for(let y=-9;y<=9;y++)for(let x=-9;x<=9;x++){const X=p.x+x,Y=p.y+y;if(X>0&&Y>0&&X<lv.w-1&&Y<lv.h-1)lv.map[X+Y*lv.w]=T.FLOOR}"
             "B.x=p.x+2;B.y=p.y;B.awake=true;S.p.hp=S.st.maxhp=99999;const tick=n=>{for(let k=0;k<n;k++){S.turnPending=true;E.finishTurn();S.p.hp=99999;S.p.status={}}};lv.vis.fill(1);")
    # ---------- 亞戈 ----------
    E(go + "go('chapel2');")
    r = E(arena + "S.p.buffs.frost={t:50,red:10};S.p.buffs.holy={t:50};S.p.sanHit=0;tick(1);const hit=f=>FP.E._damageMon(B,B.hp-Math.round(B.maxhp*f),{quiet:true});hit(0.74);const a=[!!S.p.buffs.frost&&!!S.p.buffs.holy, B.step];hit(0.49);const b=[!S.p.buffs.frost&&!S.p.buffs.holy, B.step, S.p.sanHit];hit(0.2);return a.concat(b,[B.step,S.p.sanHit])")
    print('  亞戈：', r)
    check('亞戈：每掉 25% 血說一個誓言、拿走一個增益', r[0] is False and r[1] == 1 and r[2] is True and r[3] == 2 and r[4] == 0)
    check('亞戈：沒有增益可拿時改成理智 −10', r[5] == 3 and r[6] == 10)
    r = E("const lv=S.lv,B=lv.mons.find(m=>m.type==='ago');const n0=lv.items.filter(f=>f.kind==='gear'&&f.item.rarity==='unique').length;FP.E._damageMon(B,999999,{quiet:true});const n1=lv.items.filter(f=>f.kind==='gear'&&f.item.rarity==='unique').length;return [!!S.flags.dead_ago,n1-n0>=1,E.beats().some(b=>b.k==='boss'&&b.name==='第一位斷誓者・亞戈'&&/丟掉/.test(b.see||''))]")
    check('打倒亞戈：旗標、必掉暗金、劇情節點帶線索', r == [True, True, True])
    # ---------- 倒影 ----------
    E(go + "go('heart3');")
    r = E(arena + "B.cd.skill=0;tick(1);B.cd.skill=0;const hp=S.p.hp=99999;FP.E._monAct(B,FP.E._dist());return [B.phase, S.p.hp<hp, E.state().log?1:1]")
    check('倒影第一階段：用你學會的主動技能打你', r[0] == 1 and r[1] is True, r)
    pg.click('#btnWait'); pg.wait_for_timeout(500)
    v = pg.evaluate("()=>{const e=[...document.querySelectorAll('.spr.mon.boss')][0];if(!e)return null;const b=e.querySelector('.body');return [e.classList.contains('mirrored'), (b.style.backgroundImage||'').includes('hero_'), getComputedStyle(b).filter.includes('invert')]}")
    check('倒影的外型是主角的立繪、顏色反過來', v == [True, True, True], v)
    pg.screenshot(path=os.path.join(outd, 'ch4_mirror1.png'))
    r = E("const lv=S.lv,B=lv.mons.find(m=>m.type==='mirror');S.roster=[];S.allies=[];B.hp=Math.round(B.maxhp*0.6);S.turnPending=true;E.finishTurn();S.p.hp=99999;const es=lv.mons.filter(o=>o.echoOf===B.uid);const h=B.hp;FP.E._damageMon(B,1000,{quiet:true});return [B.phase, es.length, es.every(o=>D.MERCS[o.echo]&&o.name.endsWith('的倒影')), h-B.hp]")
    check('第二階段：叫出 2 個傭兵的倒影；倒影們在時它受到的傷害 −30%', r == [2, 2, True, 700], r)
    pg.click('#btnWait'); pg.wait_for_timeout(500); pg.screenshot(path=os.path.join(outd, 'ch4_mirror2.png'))
    r = E("const lv=S.lv,B=lv.mons.find(m=>m.type==='mirror');const es=lv.mons.filter(o=>o.echoOf===B.uid);es.forEach(o=>o.hp=Math.round(o.maxhp*0.5));B.cd.heal=0;FP.E._monAct(B,FP.E._dist());return es.every(o=>o.hp>Math.round(o.maxhp*0.5))")
    check('倒影本人替叫出來的倒影補血', r is True)
    r = E("const lv=S.lv,B=lv.mons.find(m=>m.type==='mirror');S.p.x=B.x+1;S.p.y=B.y;const d0=Math.max(Math.abs(B.x-S.p.x),Math.abs(B.y-S.p.y));B.cd.heal=1e9;FP.E._monAct(B,FP.E._dist());return [d0, Math.max(Math.abs(B.x-S.p.x),Math.abs(B.y-S.p.y))]")
    check('倒影們還在時，它自己往後退', r[1] > r[0], r)
    r = E("const lv=S.lv,B=lv.mons.find(m=>m.type==='mirror');lv.mons.filter(o=>o.echoOf===B.uid).forEach(o=>FP.E._damageMon(o,1e6,{quiet:true}));B.hp=Math.round(B.maxhp*0.5);const h=B.hp;FP.E._damageMon(B,1000,{quiet:true});return h-B.hp")
    check('倒影們全倒後傷害恢復', r == 1000)
    r = E("""const lv=S.lv,p=S.p,B=lv.mons.find(m=>m.type==='mirror');B.hp=Math.round(B.maxhp*0.25);S.p.sanHit=0;B.x=p.x+3;B.y=p.y;
      S.turnPending=true;E.finishTurn();S.p.hp=99999;const F=B.flip;if(!F)return null;
      for(let k=0;k<6&&!F.cur;k++){S.turnPending=true;E.finishTurn();S.p.hp=99999;}
      const nA=F.a.filter(i=>lv.map[i]===T.SEA).length,nB=F.b.filter(i=>lv.map[i]===T.SEA).length;
      return [B.phase, F.cur, nA>0&&nB===0, F.a.length>0&&F.b.length>0]""")
    check('第三階段：房間分兩層，一層翻進深淵', r is not None and r[0] == 3 and r[1] == 'a' and r[2] and r[3], r)
    pg.click('#btnWait'); pg.wait_for_timeout(500); pg.screenshot(path=os.path.join(outd, 'ch4_mirror3.png'))
    r = E("""const lv=S.lv,p=S.p,B=lv.mons.find(m=>m.type==='mirror'),F=B.flip;const i=F.b.find(i=>!lv.mons.some(o=>o.hp>0&&o.x+o.y*lv.w===i));p.x=i%lv.w;p.y=(i/lv.w)|0;S.p.sanHit=0;
      F.next=S.turn+2;F.warned=false;S.turnPending=true;E.finishTurn();const warned=F.warned&&F.cur==="a";S.p.hp=99999;
      let k=0;while(F.cur!=='b'&&k++<6){S.turnPending=true;E.finishTurn();S.p.hp=99999;}
      return [warned, F.cur, lv.map[p.x+p.y*lv.w]!==T.SEA, F.a.every(i=>lv.map[i]!==T.SEA), S.p.sanHit]""")
    check('翻轉前一回合預告、翻轉後站在消失格子上的人被推開、理智 −3', r == [True, 'b', True, True, 3], r)
    r = E("const lv=S.lv,B=lv.mons.find(m=>m.type==='mirror');const F=B.flip,cells=F.a.concat(F.b);const n0=lv.items.filter(f=>f.kind==='gear'&&f.item.rarity==='unique').length;FP.E._damageMon(B,1e7,{quiet:true});const n1=lv.items.filter(f=>f.kind==='gear'&&f.item.rarity==='unique').length;return [!!S.flags.dead_mirror,n1-n0>=1,cells.every(i=>lv.map[i]!==T.SEA),FP.Rank.info().deepName]")
    check('打倒倒影：旗標、必掉暗金、地板復原、排行榜「第 4 章通關」', r == [True, True, True, '第 4 章通關'], r)
    check('沒有頁面錯誤', not errs, errs[:3])
    b.close()
print('ALL OK' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
