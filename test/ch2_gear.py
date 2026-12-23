"""第 2 章裝備與傭兵測試（M8-6）：python3 -I test/ch2_gear.py <repo> [截圖資料夾]"""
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
    r = E("const t2=Object.keys(D.BASES).filter(k=>D.BASES[k].tier===2);return [t2.length,t2.every(k=>D.BASES[k].lvl>=8&&D.BASES[k].lvl<=14)]")
    check('第二階底材 14 種，等級 8～14', r == [14, True])
    r = E("const c={1:0,2:0};for(let i=0;i<400;i++){const it=E._randomGear(12,'magic');const t=D.BASES[it.base].tier||1;if(!D.BASES[it.base].magicOnly)c[t]++}return c")
    check('物品等級 12：大部分是第二階', r['2'] > r['1'] * 2)
    r = E("let n=0;for(let i=0;i<300;i++){const it=E._randomGear(5,'magic');if(D.BASES[it.base].tier===2)n++}return n")
    check('第 1 章（物品等級 5）不會掉第二階', r == 0)
    r = E("let a=0,b=0;for(let i=0;i<600;i++){const it=E._randomGear(12,'rare');if('lootPct' in it.mods)a++;if('bountyRed' in it.mods)b++}let c=0;for(let i=0;i<600;i++){const it=E._randomGear(5,'rare');if('lootPct' in it.mods||'bountyRed' in it.mods)c++}let d=0;for(let i=0;i<600;i++){const it=E._randomGear(12,'magic');if('lootPct' in it.mods||'bountyRed' in it.mods)d++}return [a>0,b>0,c,d]")
    check('新詞綴只出在第 2 章的黃裝以上', r == [True, True, 0, 0])
    # 暗金
    r = E("return D.UNIQUES.filter(u=>D.BASES[u.base].tier===2||['thirster','regent'].includes(u.boss)||['u_saintbone','u_queenseal'].includes(u.id)).length")
    check('第 2 章暗金 14 件（含首領必掉 2 件）', r == 14)
    r = E("let n=0;for(let i=0;i<500;i++){const it=E._randomGear(14,'unique');if(D.UNIQUES.find(u=>u.id===it.uniq).boss)n++}return n")
    check('首領暗金不會隨機掉落', r == 0)
    E("localStorage.setItem('fp-ch2','1');S.flags.dead_abbess=1;S.flags.c3_done=1;S.flags.c3_devour=1;E.goSouth();S.gold=99999;S.p.lvl=14;")
    r = E("S.lv.items=[];for(const t of ['thirster','regent']){const m=FP.E._makeMonster(t,12,S.p.x+1,S.p.y);S.lv.mons.push(m);FP.E._damageMon(m,1e9,{quiet:true})}return S.lv.items.filter(i=>i.kind==='gear'&&i.item.uniq).map(i=>i.item.uniq).sort()")
    check('渴死者、瓦洛斯各必掉自己的暗金', 'u_gavel' in r and 'u_lastamber' in r)
    # 懸賞減少、掉寶率、黑琥珀加成
    r = E("S.p.bag=[];const it=E._makeUnique('u_queenseal');delete it.unid;S.p.bag.push(it);E.equip(0);const b0=E.bounty();E.addBounty(20,'測試');return [S.st.bountyRed,E.bounty()-b0]")
    check('女王的密印：懸賞增加 −30%', r == [30, 14])
    r = E("S.p.bag=[];const it=E._makeUnique('u_lastamber');delete it.unid;S.p.bag.push(it);E.equip(0);S.p.buffs={};const m0=S.st.mult;S.p.buffs={amber:{t:5}};FP.E.recalcNow&&0;E.equip&&0;return [S.st.amberPct,m0]")
    check('最後一瓶黑琥珀：黑琥珀效果 +50%', r[0] == 50)
    # 傭兵
    r = E("const L=Object.keys(D.MERCS);return [L.includes('yaz'),L.includes('lala'),E.mercHirePrice('yaz')===Math.round(E.mercHirePrice('tiee')*1.3)]")
    check('亞茲、菈菈；價格貴三成', r == [True, True, True])
    r = E("E.useWaypoint('camp');const a=E.canHire('lala');E.useWaypoint('camp2');return [a,E.canHire('lala')]")
    check('只在七泉驛、灰鷗號雇得到', r == ['只在七泉驛、灰鷗號雇得到', ''])
    r = E("S.roster=[];S.allies=[];E.hire('yaz');const a=S.roster.find(x=>x.mid==='yaz');a.lvl=5;S.wps.push('sands');E.useWaypoint('sands');const m=FP.E._makeMonster('golem',8,a.x+1,a.y);m.hp=m.maxhp=1e6;S.lv.mons=[m];m.awake=true;let hits=0;const d0=FP.E._damageMon;return [S.allies.length,a.mid]")
    check('雇用亞茲並帶出戰', r == [1, 'yaz'])
    r = E("const a=S.allies[0];const m=S.lv.mons[0];m.x=a.x+1;m.y=a.y;const h0=m.hp;let logs0=S.log.length;FP.E._allyMelee(a,m);return h0-m.hp>=a.dmin*2")
    check('連斬：一回合砍兩下', r)
    r = E("const a=S.allies[0];a.hp=a.maxhp=1e6;let miss=0;const m=S.lv.mons[0];for(let k=0;k<200;k++){const h=a.hp;FP.E._monAttackAlly(m,false,0,a);if(a.hp===h)miss++}return miss")
    check('閃避：有一部分攻擊被閃掉', r >= 50)
    r = E("E.useWaypoint('camp2');for(const a of S.allies.slice())E.recall(a.uid);E.hire('lala');const l=S.roster.find(x=>x.mid==='lala');l.lvl=5;E.deploy(l.uid);E.useWaypoint('sands');const a=S.allies.find(x=>x.mid==='lala');S.lv.mons=[];const ms=[];for(const [dx,dy] of [[0,0],[1,0],[0,1]]){const m=FP.E._makeMonster('golem',8,a.x+3+dx,a.y+dy);m.hp=m.maxhp=1e6;m.awake=true;S.lv.mons.push(m);ms.push(m)}a.cd={};FP.E._allyShoot(a,ms[0]);return ms.filter(m=>m.hp<1e6).length")
    check('星落：3×3 範圍打到多個敵人', r == 3)
    r = E("const p=S.p,m=S.lv.mons[0];const h=()=>{let n=0;for(let k=0;k<400;k++){const hp=p.hp;S.p.hp=1e6;FP.E._monAttackOnce(m,true,0);if(S.p.hp<1e6)n++}return n};S.st.maxhp=2e6;const with_=h();const keep=S.allies.slice();S.allies=[];const without=h();S.allies=keep;return [with_,without]")
    check('沙之帷幕：敵人打中你的機率下降', r[0] < r[1])
    check('菈菈可以邀請私下相處、亞茲不行', E("return [D.PRIVATE.who.lala===1,!D.PRIVATE.who.yaz]") == [True, True])
    check('沒有頁面錯誤', not errs)
    if errs: print(errs[:3])
    b.close()
print('ALL OK' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
