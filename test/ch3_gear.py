"""第 3 章裝備與傭兵測試（M9-6）：python3 -I test/ch3_gear.py <repo> [截圖資料夾]"""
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
    # 底材
    r = E("const t3=Object.keys(D.BASES).filter(k=>D.BASES[k].tier===3);return [t3.length,t3.every(k=>D.BASES[k].lvl>=15&&D.BASES[k].lvl<=21)]")
    check('第三階底材 14 種，等級 15～21', r == [14, True])
    r = E("const c={1:0,2:0,3:0};for(let i=0;i<400;i++){const it=E._randomGear(18,'magic');if(!D.BASES[it.base].magicOnly)c[D.BASES[it.base].tier||1]++}return c")
    check('物品等級 18：大部分是第三階', r['3'] > (r['1'] + r['2']) * 2)
    r = E("let n=0;for(let i=0;i<300;i++){const it=E._randomGear(12,'magic');if(D.BASES[it.base].tier===3)n++}return n")
    check('第 2 章（物品等級 12）不會掉第三階', r == 0)
    r = E("const t=(a,b)=>{const x=D.BASES[a],y=D.BASES[b];return x.dmg?(x.dmg[0]+x.dmg[1])/(y.dmg[0]+y.dmg[1]):(x.def[0]+x.def[1])/(y.def[0]+y.def[1])};return [t('longblade','scimitar'),t('reefplate','plate'),t('whalebow','recurve')].map(v=>Math.round(v*10)/10)")
    check('數值約第二階的 1.6 倍', all(1.4 <= v <= 1.8 for v in r))
    r = E("let a=0,b=0;for(let i=0;i<800;i++){const it=E._randomGear(18,'rare');if('ebb' in it.mods)a++;if('plagueRes' in it.mods)b++}let c=0;for(let i=0;i<600;i++){const it=E._randomGear(12,'rare');if('ebb' in it.mods||'plagueRes' in it.mods)c++}let d=0;for(let i=0;i<600;i++){const it=E._randomGear(18,'magic');if('ebb' in it.mods||'plagueRes' in it.mods)d++}return [a>0,b>0,c,d]")
    check('抗疫、退潮只出在第 3 章的黃裝以上', r == [True, True, 0, 0])
    # 暗金
    r = E("const L=D.UNIQUES.filter(u=>D.BASES[u.base].tier===3||['captain','anselia'].includes(u.boss)||['u_rootring','u_hymnal'].includes(u.id));return [L.length,L.filter(u=>u.boss).length]")
    check('第 3 章暗金 14 件（含首領必掉 2 件）', r == [14, 2])
    r = E("let n=0;for(let i=0;i<600;i++){const it=E._randomGear(21,'unique');if(D.UNIQUES.find(u=>u.id===it.uniq).boss)n++}return n")
    check('首領暗金不會隨機掉落', r == 0)
    E("localStorage.setItem('fp-ch3','1');S.flags={dead_abbess:1,c3_done:1,c3_seal:1,ch2_start:1,dead_regent:1,c6_done:1,c6_seal:1,kira_alive:1};S.wps=['camp','camp2'];E.useWaypoint('camp2');E.sail();S.gold=999999;FP.E._setLevel(22);")
    r = E("S.lv.items=[];for(const t of ['captain','anselia']){const m=FP.E._makeMonster(t,18,S.p.x+1,S.p.y);S.lv.mons.push(m);FP.E._damageMon(m,1e9,{quiet:true})}return S.lv.items.filter(i=>i.kind==='gear'&&i.item.uniq).map(i=>i.item.uniq).sort()")
    check('溺死的船長、安瑟拉各必掉自己的暗金', 'u_firstroot' in r and 'u_greenlamp' in r)
    # 詞綴效果
    r = E("S.p.bag=[];const it=E._makeUnique('u_beakmask',18);delete it.unid;S.p.bag.push(it);E.equip(0);return S.st.plagueRes")
    check('鳥嘴面具：染疫機率 −50%', r == 50)
    r = E("S.wps.push('harbor');E.useWaypoint('harbor');S.p.status={};const mk=()=>{const m=FP.E._makeMonster('ratSwarm',15,S.p.x+1,S.p.y);S.lv.mons=[m];return m};let n=0;for(let k=0;k<400;k++){S.p.plague=0;S.p.hp=99999;FP.E._monAttackOnce(mk(),false,0);if(S.p.plague)n++}return n")
    check('抗疫 50%：染疫次數大約減半（400 下約 30～60 次）', 15 <= r <= 65)
    r = E("S.p.bag=[];S.p.equip.helm=null;const it=E._makeUnique('u_wader',18);delete it.unid;S.p.bag.push(it);E.equip(0);S.wps.push('dock');E.useWaypoint('dock');FP.E._setTide(false);const m0=S.st.mult;FP.E._setTide(true);const m1=S.st.mult;return [S.st.ebb,Math.round((m1-m0)*100)]")
    check('涉潮者之靴：退潮 30，漲潮時傷害 +30%', r == [30, 30])
    r = E("const lv=S.lv,p=S.p;FP.E._setTide(false);const i=lv.tidal[0];p.x=i%lv.w;p.y=(i/lv.w)|0;p.hp=S.st.maxhp;FP.E._setTide(true);return Math.round((S.st.maxhp-p.hp)/S.st.maxhp*1000)")
    check('退潮 30：嗆水只扣 3.5%（原本 5%）', 30 <= r <= 40)
    # 傭兵
    r = E("const L=Object.keys(D.MERCS);return [L.includes('grey'),L.includes('mei'),E.mercHirePrice('grey')===Math.round(E.mercHirePrice('tiee')*1.5)]")
    check('葛雷、梅；價格貴五成', r == [True, True, True])
    r = E("E.useWaypoint('camp2');const a=E.canHire('mei');E.useWaypoint('camp3');return [a,E.canHire('mei')]")
    check('只在灰鷗號雇得到', r == ['只在灰鷗號雇得到', ''])
    r = E("S.roster=[];S.allies=[];E.hire('grey');const a=S.roster.find(x=>x.mid==='grey');a.lvl=5;E.useWaypoint('harbor');return [S.allies.length,S.allies[0]&&S.allies[0].mid]")
    check('雇用葛雷並帶出戰', r == [1, 'grey'])
    r = E("const a=S.allies[0],lv=S.lv;lv.mons=[];for(let y=-5;y<=5;y++)for(let x=-5;x<=5;x++){const X=a.x+x,Y=a.y+y;if(X>0&&Y>0&&X<lv.w-1&&Y<lv.h-1)lv.map[X+Y*lv.w]=T.FLOOR}S.p.x=a.x-1;S.p.y=a.y;const m=FP.E._makeMonster('choirNun',15,a.x+3,a.y);m.hp=m.maxhp=1e6;m.awake=true;lv.mons=[m];a.cd={};S.turnPending=true;E.finishTurn();return [Math.max(Math.abs(m.x-a.x),Math.abs(m.y-a.y)),m.hp<1e6]")
    check('魚叉拉：把遠程的唱詩修女拉到身邊並砍一刀', r == [1, True])
    r = E("const a=S.allies[0];a.lvl=5;a.hp=a.maxhp=1e6;const m=S.lv.mons[0];m.dmin=m.dmax=100;m.mlvl=1;const avg=moved=>{let t=0,n=0;for(let k=0;k<300;k++){a.movedTurn=moved?S.turn:-1;const h=a.hp;FP.E._monAttackAlly(m,false,0,a);if(a.hp<h){t+=h-a.hp;n++}a.hp=1e6}return n?t/n:0};return [Math.round(avg(false)),Math.round(avg(true))]")
    check('堅守（Lv4）：站著不動時受到的傷害 −30%', r[0] <= r[1] * 0.75)
    r = E("E.useWaypoint('camp3');for(const a of S.allies.slice())E.recall(a.uid);E.hire('mei');const l=S.roster.find(x=>x.mid==='mei');l.lvl=5;E.deploy(l.uid);E.useWaypoint('harbor');const a=S.allies.find(x=>x.mid==='mei');const lv=S.lv;lv.mons=[];const ms=[];for(const [dx,dy] of [[0,0],[1,0],[0,1]]){const m=FP.E._makeMonster('golem',8,a.x+3+dx,a.y+dy);m.hp=m.maxhp=1e6;m.awake=true;lv.mons.push(m);ms.push(m)}a.cd={};FP.E._allyShoot(a,ms[0]);const z=lv.allyHaz.length;for(let k=0;k<3;k++){S.turnPending=true;E.finishTurn()}return [z,ms.filter(m=>m.hp<1e6).length]")
    check('毒霧：3×3 毒霧持續傷害多個敵人', r == [1, 3])
    r = E("const a=S.allies.find(x=>x.mid==='mei');S.lv.mons=[];a.x=S.p.x+1;a.y=S.p.y;a.cd={};S.p.plague=2;FP.E._setLevel(22);S.p.hp=10;S.turnPending=true;E.finishTurn();return [S.p.plague,S.p.hp>10]")
    check('草藥（Lv4）：治好你 1 層疫病、回血', r == [1, True])
    check('梅可以邀請私下相處、葛雷不行', E("return [D.PRIVATE.who.mei===1,!D.PRIVATE.who.grey]") == [True, True])
    check('新底材、草藥、聖水、葛雷、梅都有圖', E("return ['it_longblade','it_whalebow','it_netbelt','it_pot_herb','it_pot_holy'].every(k=>FP.IMG.icons.has(k))&&FP.IMG.merc.grey==='merc_grey'&&FP.IMG.full.has('merc_mei')") is True)
    check('沒有頁面錯誤', not errs)
    if errs: print(errs[:3])
    E("localStorage.removeItem('fp-ch3')")
    b.close()
print('ALL OK' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
