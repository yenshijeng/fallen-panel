"""第 5 章裝備與傭兵測試（M12-6）：python3 -I test/ch5_gear.py <repo> [截圖資料夾]"""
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
    print(('PASS ' if cond else 'FAIL ') + name + ('' if cond or extra is None else f'  → {extra}')); ok = ok and cond
SETUP = ("FP.CONFIG.ch5=true;"
         "S.flags={dead_abbess:1,c3_done:1,c3_seal:1,ch2_start:1,dead_regent:1,c6_done:1,c6_seal:1,ch3_start:1,dead_anselia:1,c9_done:1,c9_hold:1,"
         "ch4_start:1,dead_mirror:1,c12_done:1,c12_break:1,lake_kald:1};"
         "S.wps=['camp','camp2','camp3','camp4']; S.lv.id!=='camp4'&&E.useWaypoint('camp4'); E.goSummit(); S.gold=9999999; FP.E._setLevel(34);"
         "for(const k of ['pilgrim','holycity','stair1'])if(!S.wps.includes(k))S.wps.push(k);")
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 400, 'height': 860}).new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(f'http://127.0.0.1:{port}/index.html'); pg.evaluate("localStorage.setItem('fp-taphint','1')"); pg.reload(); pg.wait_for_timeout(1500)
    if pg.locator('#noticeModal:not(.hidden)').count(): pg.click('#btnNoticeClose')
    pg.locator('.classcard').nth(0).click(); pg.click('#btnStartGame'); pg.wait_for_timeout(500)
    E = lambda js: pg.evaluate('()=>{const E=FP.E,S=E.state(),D=FP.DATA,T=D.TILE;' + js + '}')
    # ---------- 底材 ----------
    r = E("const t5=Object.keys(D.BASES).filter(k=>D.BASES[k].tier===5);return [t5.length,t5.every(k=>D.BASES[k].lvl>=28&&D.BASES[k].lvl<=34)]")
    check('第五階底材 14 種，等級 28～34', r == [14, True], r)
    r = E("const c={};for(let i=0;i<400;i++){const it=E._randomGear(31,'magic');if(!D.BASES[it.base].magicOnly){const t=D.BASES[it.base].tier||1;c[t]=(c[t]||0)+1}}return c")
    check('物品等級 31：大部分是第五階', r.get('5', 0) > sum(v for k, v in r.items() if k != '5') * 2, r)
    r = E("let n=0;for(let i=0;i<300;i++){const it=E._randomGear(26,'magic');if(D.BASES[it.base].tier===5)n++}return n")
    check('第 4 章（物品等級 26）不會掉第五階', r == 0, r)
    r = E("const t=(a,b)=>{const x=D.BASES[a],y=D.BASES[b];return x.dmg?(x.dmg[0]+x.dmg[1])/(y.dmg[0]+y.dmg[1]):(x.def[0]+x.def[1])/(y.def[0]+y.def[1])};"
          "return [t('paladinsword','oathblade'),t('holymaul','maul'),t('snowbow','shadowbow'),t('silverplate','fullplate'),t('holyshield','towershield'),t('whitehelm','greathelm')].map(v=>Math.round(v*100)/100)")
    check('數值約第四階的 1.4 倍', all(1.3 <= v <= 1.5 for v in r), r)
    # ---------- 詞綴 ----------
    r = E("let a=0,b=0;for(let i=0;i<900;i++){const it=E._randomGear(31,'rare');if('holyPct' in it.mods)a++;if('wardPct' in it.mods)b++}"
          "let c=0;for(let i=0;i<600;i++){const it=E._randomGear(26,'rare');if('holyPct' in it.mods||'wardPct' in it.mods)c++}"
          "let d=0;for(let i=0;i<600;i++){const it=E._randomGear(31,'magic');if('holyPct' in it.mods||'wardPct' in it.mods)d++}return [a>0,b>0,c,d]")
    check('聖輝、遮光只出在物品等級 28 起的黃裝以上', r == [True, True, 0, 0], r)
    # ---------- 暗金 ----------
    r = E("const L=D.UNIQUES.filter(u=>D.BASES[u.base].tier===5||['sword','oath'].includes(u.boss)||['u_bellring','u_seventhname'].includes(u.id));return [L.length,L.filter(u=>u.boss).length]")
    check('第 5 章暗金 14 件（含首領必掉 2 件）', r == [14, 2], r)
    r = E("const L=D.UNIQUES.filter(u=>!u.boss&&(D.BASES[u.base].tier===5||['u_bellring','u_seventhname'].includes(u.id)));return L.every(u=>Object.keys(u.mods).every(k=>D.PREFIXES.concat(D.SUFFIXES).some(a=>a.key===k)||D.MOD_FMT[k]))")
    check('暗金的每一條屬性都有說明文字', r is True, r)
    r = E("let n=0,s=0;for(let i=0;i<800;i++){const it=E._randomGear(33,'unique');const u=D.UNIQUES.find(u=>u.id===it.uniq);if(u&&u.boss)n++;if(u&&D.BASES[u.base].tier===5)s++}return [n,s>0]")
    check('首領暗金不會隨機掉落；第 5 章暗金會隨機掉', r == [0, True], r)
    E(SETUP)
    r = E("S.lv.items=[];for(const t of ['sword','oath']){const m=FP.E._makeMonster(t,32,S.p.x+1,S.p.y);S.lv.mons.push(m);m.lives=1;FP.E._damageMon(m,1e9,{quiet:true})}return S.lv.items.filter(i=>i.kind==='gear'&&i.item.uniq).map(i=>i.item.uniq).sort()")
    check('劍之聖者、大誓約各必掉自己的暗金', 'u_threeblades' in r and 'u_greatoath' in r, r)
    # ---------- 聖輝、遮光 ----------
    r = E("S.p.bag=[];const it=E._makeUnique('u_penitenthand',32);delete it.unid;S.p.bag.push(it);E.equip(0);E.useWaypoint('pilgrim');const lv=S.lv,p=S.p;lv.mons=[];"
          "lv.map[p.x+p.y*lv.w]=T.FLOOR;S.turnPending=true;E.finishTurn();const m0=S.st.mult;lv.map[p.x+p.y*lv.w]=T.HOLY;S.turnPending=true;E.finishTurn();const m1=S.st.mult;"
          "lv.map[p.x+p.y*lv.w]=T.FLOOR;S.turnPending=true;E.finishTurn();return [S.st.holyPct,Math.round((m1-m0)*100),Math.round((S.st.mult-m0)*100)]")
    check('懺悔者的手（聖輝 20）：站上聖光格傷害 +20%，走開就沒了', r == [20, 20, 0], r)
    r = E("const lv=S.lv,p=S.p;p.status={};S.st.hpRegen=-1;p.corr.v=80;lv.map[p.x+p.y*lv.w]=T.HOLY;p.hp=Math.round(S.st.maxhp/2);let b=p.hp;S.turnPending=true;E.finishTurn();const d0=b-p.hp;"
          "S.p.bag=[];const it=E._makeUnique('u_whiteaegis',32);delete it.unid;S.p.bag.push(it);E.equip(0);S.st.hpRegen=-1;b=p.hp;S.turnPending=true;E.finishTurn();const d1=b-p.hp;p.corr.v=0;return [S.st.wardPct,d0,d1,S.st.maxhp]")
    check('白燭聖盾（遮光 30）：聖光格扣的血少三成', r[0] == 30 and r[2] == round(r[3] * 0.04 * 0.7), r)
    # ---------- 傭兵 ----------
    r = E("const L=Object.keys(D.MERCS);return [L.includes('chenxing'),L.includes('wufeng'),E.mercHirePrice('chenxing')===Math.round(E.mercHirePrice('tiee')*2)]")
    check('晨星、無鋒；價格貴一倍', r == [True, True, True], r)
    r = E("E.useWaypoint('camp4');const a=E.canHire('chenxing');E.useWaypoint('camp5');S.p.corr.v=0;const b=E.canHire('chenxing');S.p.corr.v=80;const c=E.canHire('chenxing');S.p.corr.v=0;return [a,b,c]")
    check('晨星：只在山門營地雇得到，腐化「侵蝕」以下才肯跟', r[0] == '只在山門營地雇得到' and r[1] == '' and '侵蝕' in r[2], r)
    r = E("S.flags.dead_sword=0;const a=E.canHire('wufeng');S.flags.dead_sword=1;S.p.corr.v=100;const b=E.canHire('wufeng');S.p.corr.v=0;return [a,b]")
    check('無鋒：打倒劍之聖者之後才雇得到，不看腐化', '劍之聖者' in r[0] and r[1] == '', r)
    E("S.talk={npc:'kald'};"); pg.click('#btnWait'); pg.wait_for_timeout(400)
    txt = pg.inner_text('#townModal') if pg.locator('#townModal:not(.hidden)').count() else ''
    check('卡爾德的傭兵頁列出晨星與無鋒', '晨星' in txt and '無鋒' in txt, txt[:60])
    pg.screenshot(path=os.path.join(outd, 'ch5_merc.png'))
    for _ in range(2):
        if pg.locator('#townModal:not(.hidden)').count(): pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    arena = "const lv=S.lv,a=S.allies[0];lv.mons=[];for(let y=-6;y<=6;y++)for(let x=-6;x<=6;x++){const X=a.x+x,Y=a.y+y;if(X>0&&Y>0&&X<lv.w-1&&Y<lv.h-1)lv.map[X+Y*lv.w]=T.FLOOR}lv.vis.fill(1);"
    r = E("S.roster=[];S.allies=[];E.hire('chenxing');const a=S.roster.find(x=>x.mid==='chenxing');a.lvl=5;E.useWaypoint('pilgrim');return [S.allies.length,S.allies[0]&&S.allies[0].mid]")
    check('雇用晨星並帶出戰', r == [1, 'chenxing'], r)
    r = E(arena + "S.p.x=a.x-1;S.p.y=a.y;const near=E.holyRed();S.p.x=a.x-4;const far=E.holyRed();return [near,far]")
    check('聖盾：你在她身邊 2 格內，受到的聖光傷害再 −50%（跟遮光 30 加起來，最多 75%）', r == [75, 30], r)
    r = E(arena + "S.p.x=a.x-1;S.p.y=a.y;a.cd={};const m=FP.E._makeMonster('paladin',30,S.p.x-1,S.p.y);m.sureHit=true;m.dmin=m.dmax=30;lv.mons=[m];const hp=S.p.hp=5000,ah=a.hp=a.maxhp=99999;"
          "FP.E._monAttackOnce(m,false,0);const blocked=[S.p.hp===hp,a.hp<ah,a.cd.guardian];FP.E._monAttackOnce(m,false,0);return blocked.concat([S.p.hp<hp])")
    check('守護（Lv4）：替你擋下一次攻擊，冷卻 8 回合', r == [True, True, 8, True], r)
    r = E("E.useWaypoint('camp5');S.flags.dead_sword=1;for(const a of S.allies.slice())E.recall(a.uid);E.hire('wufeng');const w=S.roster.find(x=>x.mid==='wufeng');w.lvl=5;E.deploy(w.uid);E.useWaypoint('pilgrim');return S.allies.map(a=>a.mid)")
    check('雇用無鋒並帶出戰', r == ['wufeng'], r)
    r = E(arena + "const m=FP.E._makeMonster('paladin',30,a.x+1,a.y);m.hp=m.maxhp=1e7;lv.mons=[m];a.dmin=a.dmax=100;a.cd={};let h=m.hp;FP.E._allyMelee(a,m);const first=h-m.hp;"
          "const cds=[a.cd.drawCut,a.cd.quickSlash];h=m.hp;FP.E._allyMelee(a,m);const second=h-m.hp;return [first,cds,second]")
    check('拔劍＋連斬：第一回合 200＋100，之後冷卻中只砍一下', r == [300, [7, 4], 100], r)
    # 親密
    r = E("E.useWaypoint('camp5');for(const a of S.allies.slice())E.recall(a.uid);const c=S.roster.find(x=>x.mid==='chenxing');E.deploy(c.uid);S.p.corr.v=0;const a=E.canPrivate('chenxing'),inv=E.inviteList().some(o=>o.id==='chenxing');S.p.corr.v=80;const b=E.canPrivate('chenxing');S.p.corr.v=0;return [a,inv,b,E.canPrivate('wufeng')]")
    check('晨星可以邀請私下相處（腐化高就不行）；無鋒不行', r == [True, True, False, False], r)
    check('沒有頁面錯誤', not errs, errs[:3])
    b.close()
print('ALL OK' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
