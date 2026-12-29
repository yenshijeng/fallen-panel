"""第 4 章裝備與傭兵測試（M11-6）：python3 -I test/ch4_gear.py <repo> [截圖資料夾]"""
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
    r = E("const t4=Object.keys(D.BASES).filter(k=>D.BASES[k].tier===4);return [t4.length,t4.every(k=>D.BASES[k].lvl>=22&&D.BASES[k].lvl<=28)]")
    check('第四階底材 14 種，等級 22～28', r == [14, True])
    r = E("const c={1:0,2:0,3:0,4:0};for(let i=0;i<400;i++){const it=E._randomGear(25,'magic');if(!D.BASES[it.base].magicOnly)c[D.BASES[it.base].tier||1]++}return c")
    check('物品等級 25：大部分是第四階', r['4'] > (r['1'] + r['2'] + r['3']) * 2, r)
    r = E("let n=0;for(let i=0;i<300;i++){const it=E._randomGear(20,'magic');if(D.BASES[it.base].tier===4)n++}return n")
    check('第 3 章（物品等級 20）不會掉第四階', r == 0)
    r = E("const t=(a,b)=>{const x=D.BASES[a],y=D.BASES[b];return x.dmg?(x.dmg[0]+x.dmg[1])/(y.dmg[0]+y.dmg[1]):(x.def[0]+x.def[1])/(y.def[0]+y.def[1])};return [t('oathblade','longblade'),t('fullplate','reefplate'),t('shadowbow','whalebow'),t('towershield','coralshield')].map(v=>Math.round(v*10)/10)")
    check('數值約第三階的 1.5 倍', all(1.35 <= v <= 1.65 for v in r), r)
    r = E("let a=0,b=0;for(let i=0;i<900;i++){const it=E._randomGear(25,'rare');if('calmPct' in it.mods)a++;if('steadyPct' in it.mods)b++}let c=0;for(let i=0;i<600;i++){const it=E._randomGear(20,'rare');if('calmPct' in it.mods||'steadyPct' in it.mods)c++}let d=0;for(let i=0;i<600;i++){const it=E._randomGear(25,'magic');if('calmPct' in it.mods||'steadyPct' in it.mods)d++}return [a>0,b>0,c,d]")
    check('安神、定心只出在第 4 章的黃裝以上', r == [True, True, 0, 0], r)
    r = E("const L=D.UNIQUES.filter(u=>D.BASES[u.base].tier===4||['ago','mirror'].includes(u.boss)||['u_ashring','u_fourthlamp'].includes(u.id));return [L.length,L.filter(u=>u.boss).length]")
    check('第 4 章暗金 14 件（含首領必掉 2 件）', r == [14, 2], r)
    r = E("let n=0;for(let i=0;i<600;i++){const it=E._randomGear(28,'unique');if(D.UNIQUES.find(u=>u.id===it.uniq).boss)n++}return n")
    check('首領暗金不會隨機掉落', r == 0)
    E("localStorage.setItem('fp-ch4','1');S.flags={dead_abbess:1,c3_done:1,c3_seal:1,ch2_start:1,dead_regent:1,c6_done:1,c6_seal:1,ch3_start:1,dead_anselia:1,c9_done:1,c9_hold:1};S.wps=['camp','camp2','camp3'];E.useWaypoint('camp3');E.goLake();S.gold=9999999;FP.E._setLevel(30);")
    r = E("S.lv.items=[];for(const t of ['ago','mirror']){const m=FP.E._makeMonster(t,26,S.p.x+1,S.p.y);S.lv.mons.push(m);FP.E._damageMon(m,1e9,{quiet:true})}return S.lv.items.filter(i=>i.kind==='gear'&&i.item.uniq).map(i=>i.item.uniq).sort()")
    check('亞戈、倒影各必掉自己的暗金', 'u_brokenhalo' in r and 'u_yourself' in r, r)
    # 安神、定心
    r = E("S.p.bag=[];const it=E._makeUnique('u_drownhelm',26);delete it.unid;S.p.bag.push(it);E.equip(0);S.wps.push('lake');E.useWaypoint('lake');S.p.corr.v=0;S.p.san=100;E._loseSanity(10,'t');return [S.st.calmPct,E.sanity()]")
    check('溺者之盔：理智下降 −30%（扣 10 只掉 7）', r == [30, 93], r)
    r = E("S.p.bag=[];const it=E._makeUnique('u_yourself',28);delete it.unid;S.p.bag.push(it);E.equip(0);S.p.san=80;E.addSanity(-1);const m0=S.st.mult;S.p.san=60;E.addSanity(-15);const m1=S.st.mult;S.p.san=40;E.addSanity(20);const m2=S.st.mult;return [Math.round((m1-m0)*100),Math.round((m2-m0)*100)]")
    check('你自己（定心 40）：理智 50 以下傷害 +40%，回到 50 以上就沒了', r == [40, 0], r)
    # 傭兵
    r = E("const L=Object.keys(D.MERCS);return [L.includes('laosuo'),L.includes('nichang'),E.mercHirePrice('laosuo')===Math.round(E.mercHirePrice('tiee')*2)]")
    check('老鎖、霓裳；價格貴一倍', r == [True, True, True])
    r = E("E.useWaypoint('camp3');const a=E.canHire('laosuo');E.useWaypoint('camp4');const b=E.canHire('laosuo');S.flags.loen_saved=1;return [a,b,E.canHire('laosuo')]")
    check('老鎖：只在湖岸營地雇得到，救出洛恩後才肯走', r[0] == '只在湖岸營地、城門雇得到' and '洛恩' in r[1] and r[2] == '', r)
    r = E("S.p.corr.v=0;const a=E.canHire('nichang');S.p.corr.v=30;return [a,E.canHire('nichang')]")
    check('霓裳：腐化「沾染」以上才雇得到', r[0] != '' and r[1] == '', r)
    pg.click('#btnWait'); pg.wait_for_timeout(300)
    E("S.talk={npc:'kald',svc:['merc']};"); pg.click('#btnWait'); pg.wait_for_timeout(400)
    txt = pg.inner_text('body')
    check('傭兵頁列出老鎖與霓裳', '獄卒・老鎖' in txt and '夢魔・霓裳' in txt)
    pg.screenshot(path=os.path.join(outd, 'ch4_merc.png'))
    E("E.endTalk()")
    for _ in range(2):
        if pg.locator('#townModal:not(.hidden)').count(): pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    arena = "const lv=S.lv,a=S.allies[0];lv.mons=[];for(let y=-6;y<=6;y++)for(let x=-6;x<=6;x++){const X=a.x+x,Y=a.y+y;if(X>0&&Y>0&&X<lv.w-1&&Y<lv.h-1)lv.map[X+Y*lv.w]=T.FLOOR}lv.vis.fill(1);"
    r = E("S.roster=[];S.allies=[];E.hire('laosuo');const a=S.roster.find(x=>x.mid==='laosuo');a.lvl=5;E.useWaypoint('lake');return [S.allies.length,S.allies[0]&&S.allies[0].mid]")
    check('雇用老鎖並帶出戰', r == [1, 'laosuo'], r)
    r = E(arena + "S.p.x=a.x-2;S.p.y=a.y;const m=FP.E._makeMonster('fallenCitizen',24,a.x+1,a.y);m.hp=m.maxhp=1e6;m.awake=true;lv.mons=[m];a.cd={};let got=0;for(let k=0;k<6&&!got;k++){FP.E._allyMelee(a,m);got=m.status.root||0}return got")
    check('鎖住：命中的敵人 2 回合不能移動', r == 2, r)
    r = E(arena + "S.p.x=a.x-1;S.p.y=a.y;const ms=[];for(const [dx,dy] of [[-1,1],[-1,-1]]){const m=FP.E._makeMonster('fallenCitizen',24,S.p.x+dx,S.p.y+dy);m.hp=m.maxhp=1e6;m.awake=true;lv.mons.push(m);ms.push(m)}a.cd={shackle:99};S.turnPending=true;E.finishTurn();return ms.map(m=>m.status.taunt&&m.status.taunt.by===a.uid)")
    check('看守（Lv4）：你身邊的敵人改打老鎖', r == [True, True], r)
    r = E("E.useWaypoint('camp4');for(const a of S.allies.slice())E.recall(a.uid);S.p.corr.v=30;E.hire('nichang');const l=S.roster.find(x=>x.mid==='nichang');l.lvl=5;E.deploy(l.uid);E.useWaypoint('lake');return S.allies.map(a=>a.mid)")
    check('雇用霓裳並帶出戰', r == ['nichang'], r)
    r = E(arena + "S.p.x=a.x-1;S.p.y=a.y;const A=FP.E._makeMonster('fallenCitizen',24,a.x+3,a.y),B=FP.E._makeMonster('fallenCitizen',24,a.x+4,a.y);for(const m of [A,B]){m.hp=m.maxhp=1e6;m.awake=true;lv.mons.push(m)}a.cd={soothe:99};S.turnPending=true;E.finishTurn();const ch=lv.mons.find(m=>m.status.charm);if(!ch)return null;const o=lv.mons.find(m=>m!==ch);const h=o.hp;for(let k=0;k<3;k++){S.turnPending=true;E.finishTurn();S.p.hp=99999}return [ch.faction==='player'||ch.faction==='enemy', o.hp<h]")
    check('魅惑：被魅惑的敵人去打自己的同伴', r == [True, True], r)
    r = E("const lv=S.lv;S.allies[0].cd.charm=99;for(let k=0;k<4;k++){S.turnPending=true;E.finishTurn();S.p.hp=99999}return lv.mons.every(o=>!o.status.charm&&o.faction==='enemy')")
    check('魅惑 3 回合後回過神來', r is True)
    r = E("const a=S.allies[0];S.lv.mons=[];a.cd={charm:99};S.p.san=50;S.turnPending=true;E.finishTurn();return E.sanity()")
    check('安撫（Lv4）：替你回 10 理智', r == 60, r)
    check('霓裳可以邀請私下相處、老鎖不行', E("return [D.PRIVATE.who.nichang===1,!D.PRIVATE.who.laosuo]") == [True, True])
    check('新底材、安神香、老鎖、霓裳都有圖', E("return ['it_oathblade','it_shadowbow','it_fullplate','it_platebelt','it_pot_calm'].every(k=>FP.IMG.icons.has(k))&&FP.IMG.merc.laosuo==='merc_laosuo'&&FP.IMG.full.has('merc_nichang')") is True)
    check('沒有頁面錯誤', not errs, errs[:3])
    E("localStorage.removeItem('fp-ch4')")
    b.close()
print('ALL OK' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
