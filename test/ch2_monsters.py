"""第 2 章野外、地城與新怪物測試（M8-3）：python3 -I test/ch2_monsters.py <repo> [截圖資料夾]"""
import sys, os, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
repo = os.path.abspath(sys.argv[1]); outd = sys.argv[2] if len(sys.argv) > 2 else '.'
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=repo)); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{port}/'
ok = True
def check(name, cond):
    global ok
    print(('PASS ' if cond else 'FAIL ') + name); ok = ok and cond
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 400, 'height': 860}).new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(base + 'index.html'); pg.wait_for_timeout(1500)
    if pg.locator('#noticeModal:not(.hidden)').count(): pg.click('#btnNoticeClose')
    pg.locator('.classcard').nth(0).click(); pg.click('#btnStartGame'); pg.wait_for_timeout(500)
    E = lambda js: pg.evaluate('()=>{const E=FP.E,S=E.state(),D=FP.DATA,T=D.TILE;' + js + '}')
    E("localStorage.setItem('fp-ch2','1');S.flags.dead_abbess=1;S.flags.c3_done=1;S.flags.c3_devour=1;E.goSouth();S.p.lvl=14;")
    # 每一區都蓋得起來、用自己的地形與怪物
    ids = ['sands','well1','well2','canal','city','mine1','mine2','tombs','sanct1','sanct2','sanct3']
    r = E("const out={};for(const id of " + str(ids).replace("'",'"') + "){if(!S.wps.includes(id))S.wps.push(id);E.useWaypoint(id);if(S.lv.id!==id){E.enterLevel?E.enterLevel(id,'start'):0}const t=new Set(S.lv.mons.map(m=>m.type));out[id]={ok:S.lv.id===id,style:S.lv.area.style,mons:[...t],quick:Array.from(S.lv.map).filter(v=>v===T.QUICK).length,n:S.lv.mons.length};}return out;")
    check('11 區都進得去', all(v['ok'] for v in r.values()))
    old = {'skel','archer','zombie','imp','charred','leech','toad','tentacle','halfFallen','monk','bellPriest','nunGhost'}
    check('第 2 章都換成新地形', all(v['style'] in ('sand','well','canal','city','mine','tomb','palace') for v in r.values()))
    check('第 2 章沒有第 1 章的怪', all(not (set(v['mons']) & old) for v in r.values()) and all(v['n'] > 0 for v in r.values()))
    check('流沙道與聖所第3層有流沙', r['sands']['quick'] > 0 and r['sanct3']['quick'] > 0 and r['city']['quick'] == 0)
    # 流沙：踩進去下一步動不了
    q = E("""E.useWaypoint('sands');const lv=S.lv,p=S.p;lv.mons=[];let i=-1;for(let k=0;k<lv.map.length;k++){if(lv.map[k]!==T.QUICK)continue;const x=k%lv.w,y=(k/lv.w)|0;for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const j=(x+dx)+(y+dy)*lv.w;if(lv.map[j]===T.FLOOR){i=k;p.x=x+dx;p.y=y+dy;var d=[-dx,-dy];break}}if(i>=0)break}
      E.move(d[0],d[1]);E.finishTurn();const a=[p.x+p.y*lv.w===i,!!p.status.stuck];E.move(-d[0],-d[1]);E.finishTurn();const b=p.x+p.y*lv.w===i;E.move(-d[0],-d[1]);E.finishTurn();return a.concat([b,p.x+p.y*lv.w!==i]);""")
    check('流沙：陷進去、下一步掙扎、再下一步才出來', q == [True, True, True, True])
    # 沙暴
    s = E("const lv=S.lv;lv.stormNext=S.turn+1;for(let k=0;k<3;k++){E.wait?E.wait():E.rest&&E.rest();E.finishTurn()}const on=E.storming();const n1=Array.from(lv.vis).filter(Boolean).length;lv.storm.until=S.turn+1;for(let k=0;k<3;k++){E.wait?E.wait():E.rest&&E.rest();E.finishTurn()}return [on,E.storming()];")
    check('流沙道會起沙暴、會停', s == [True, False])
    # 新怪物行為：用生成器直接造
    mk = "const mk=(t,dx,dy)=>{const m=FP.E._makeMonster(t,12,S.p.x+dx,S.p.y+dy);m.awake=true;S.lv.mons.push(m);return m};S.lv.mons=[];S.lv.map[S.p.x+S.p.y*S.lv.w]=T.FLOOR;for(let y=-3;y<=3;y++)for(let x=-3;x<=3;x++)S.lv.map[S.p.x+x+(S.p.y+y)*S.lv.w]=T.FLOOR;"
    check('鹽晶魔像抗冰怕火', E(mk + "const g=mk('golem',2,0);g.hp=g.maxhp=1000;FP.E._damageMon(g,100,{c:'cold',quiet:true});const c=1000-g.hp;g.hp=1000;FP.E._damageMon(g,100,{c:'fire',quiet:true});return [c,1000-g.hp]") == [50, 130])
    check('琥珀成癮者血少時狂暴', E(mk + "const a=mk('addict',2,0);const d0=a.dmax;FP.E._damageMon(a,Math.ceil(a.hp*0.6),{quiet:true});return [a.raged,a.fast,a.dmax>d0]") == [True, True, True])
    rv = E(mk + "let hit=0;for(let k=0;k<40;k++){S.lv.mons=[];S.lv.risers=[];const m=mk('mummy',2,0);FP.E._damageMon(m,9999,{quiet:true});S.turn+=3;E.finishTurn?0:0;S.turnPending=true;E.finishTurn();if(S.lv.mons.some(o=>o.uid===m.uid))hit++}return hit")
    check('乾屍有機會爬起來（40 次裡 5～35 次）', 5 <= rv <= 35)
    check('運河爬蟲埋著看不到、靠近才現身', E(mk + "const c=mk('crawler',3,0);const h0=c.hidden;S.p.hp=9999;S.turnPending=true;E.finishTurn();const h1=c.hidden;c.x=S.p.x+2;S.turnPending=true;E.finishTurn();return [h0,h1,c.hidden]") == [True, True, False])
    check('木乃伊祭司的詛咒讓你多受 20% 傷害', E(mk + "S.p.status={};S.p.hp=9999;S.st.maxhp=99999;const m=mk('mummyPriest',1,0);for(let k=0;k<30&&!S.p.status.hexed;k++)FP.E._monAttackOnce(m,false,0);const a=!!S.p.status.hexed;const h=S.p.hp;FP.E._hurtPlayer(100);return [a,h-S.p.hp]") == [True, 120])
    check('毒囊屍死掉噴毒', E(mk + "S.p.status={};S.p.hp=9999;const m=mk('bloater',1,0);FP.E._damageMon(m,9999,{quiet:true});return !!S.p.status.poison"))
    kb = E(mk + "let moved=0;for(let k=0;k<40;k++){S.p.hp=9999;S.p.status={};const m=mk('camelBeast',1,0);const x0=S.p.x;FP.E._monAttackOnce(m,false,0);if(S.p.x!==x0){moved++;S.p.x=x0}S.lv.mons=[]}return moved")
    check('墮落駝獸會把你撞退', kb > 0)
    bh = E(mk + "S.p.hp=9999;S.lastDir=[1,0];const f=mk('sandFiend',4,0);FP.E._monAct(f,FP.E._dist());return [f.x-S.p.x,f.y-S.p.y]")
    check('流沙魔從背後冒出來', bh == [-1, 0])
    # 城衛：懸賞不到通緝只是看著
    E("E.useWaypoint('city')")
    g = E("for(let k=0;k<8&&!S.lv.mons.some(m=>m.type==='guard');k++){E.useWaypoint('camp2');delete S.levels.city;E.useWaypoint('city')}const g=S.lv.mons.filter(m=>m.type==='guard');return [g.length>0,g.every(m=>m.faction==='watch')]")
    check('下城區城衛（懸賞平民）不主動攻擊', g == [True, True])
    g2 = E("const g=S.lv.mons.find(m=>m.type==='guard');FP.E._damageMon(g,1,{quiet:true});return S.lv.mons.filter(m=>m.type==='guard'&&m.faction==='enemy').length>0")
    check('打城衛會翻臉', g2)
    g3 = E("S.bounty=40;E.useWaypoint('camp2');delete S.levels.city;E.useWaypoint('city');return S.lv.mons.filter(m=>m.type==='guard').every(m=>m.faction==='enemy')")
    check('懸賞到通緝，城衛見人就打', g3)
    # 守墓人的鏽鏟：對亡靈 +50% 真的有效（舊 bug）
    check('對亡靈加成對亡靈怪生效', E(mk + "S.st.undeadPct=50;const m=mk('mummy',1,0);m.hp=m.maxhp=1000;FP.E._damageMon(m,100,{quiet:true});S.st.undeadPct=0;return 1000-m.hp") == 150)
    # 截圖：流沙道
    E("E.useWaypoint('sands')"); pg.wait_for_timeout(600); pg.screenshot(path=os.path.join(outd, 'ch2_sands.png'))
    E("E.useWaypoint('city')"); pg.wait_for_timeout(600); pg.screenshot(path=os.path.join(outd, 'ch2_city.png'))
    E("E.useWaypoint('tombs')"); pg.wait_for_timeout(600); pg.screenshot(path=os.path.join(outd, 'ch2_tombs.png'))
    check('沒有頁面錯誤', not errs)
    if errs: print(errs[:3])
    b.close()
print('ALL OK' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
