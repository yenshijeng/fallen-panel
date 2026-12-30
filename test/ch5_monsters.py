"""第 5 章野外與地城測試（M12-3）：python3 -I test/ch5_monsters.py <repo> [截圖資料夾]
新地形、新怪的特性、聖光格、聖騎士陣營、淨化護符"""
import sys, os, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
repo = os.path.abspath(sys.argv[1]); outd = sys.argv[2] if len(sys.argv) > 2 else '.'
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=repo)); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{port}/'
ok = True
def check(name, cond, extra=None):
    global ok
    print(('PASS ' if cond else 'FAIL ') + name + ('' if cond or extra is None else f'  → {extra}')); ok = ok and cond
SETUP = ("FP.CONFIG.ch5=true;"
         "S.flags={dead_abbess:1,c3_done:1,c3_seal:1,ch2_start:1,dead_regent:1,c6_done:1,c6_seal:1,ch3_start:1,dead_anselia:1,c9_done:1,c9_hold:1,"
         "ch4_start:1,dead_mirror:1,c12_done:1,%s};"
         "S.wps=['camp','camp2','camp3','camp4']; S.lv.id!=='camp4'&&E.useWaypoint('camp4'); E.goSummit(); S.p.lvl=34;")
CH5 = ['pilgrim', 'sword1', 'sword2', 'holycity', 'stair1', 'stair2', 'bell', 'hall', 'summit1', 'summit2', 'summit3']
NEW = ['frozenPilgrim', 'snowWolf', 'oathGhost', 'swordSpirit', 'tombKnight', 'paladin', 'inquisitor', 'priest', 'hound',
       'stoneAngel', 'penitent', 'lightWarden', 'bellEcho', 'deafMonk', 'oathShade']
with sync_playwright() as p:
    b = p.chromium.launch()
    def fresh(route='c12_break:1'):
        pg = b.new_context(viewport={'width': 400, 'height': 860}).new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(base + 'index.html'); pg.wait_for_timeout(1500)
        if pg.locator('#noticeModal:not(.hidden)').count(): pg.click('#btnNoticeClose')
        pg.locator('.classcard').nth(0).click(); pg.click('#btnStartGame'); pg.wait_for_timeout(500)
        E = lambda js: pg.evaluate('()=>{const E=FP.E,S=E.state(),D=FP.DATA,T=D.TILE;' + js + '}')
        E(SETUP % route)
        return pg, errs, E
    pg, errs, E = fresh()
    check('到了山門營地', E("return S.lv.id") == 'camp5')
    r = E("const out={};for(const id of " + str(CH5).replace("'", '"') + "){if(!S.wps.includes(id))S.wps.push(id);E.useWaypoint(id);"
          "const t=new Set(S.lv.mons.map(m=>m.type));let h=0,f=0;for(let i=0;i<S.lv.map.length;i++){if(S.lv.map[i]===T.HOLY)h++;if(S.lv.map[i]!==T.WALL)f++;}"
          "out[id]={ok:S.lv.id===id,style:S.lv.area.style,mons:[...t],n:S.lv.mons.length,holy:h,frac:h/f};}return out;")
    check('11 區都進得去、都有怪', all(v['ok'] and v['n'] > 0 for v in r.values()), {k: (v['ok'], v['n']) for k, v in r.items()})
    check('第 5 章都換成新地形', all(v['style'] in ('snow', 'swordtomb', 'holycity', 'heaven', 'belltower', 'hall', 'peak') for v in r.values()))
    check('第 5 章出的都是新怪（加上兩個首領）', all(set(v['mons']) <= set(NEW) | {'sword', 'oath'} for v in r.values()), {k: v['mons'] for k, v in r.items()})
    used = set().union(*[set(v['mons']) for v in r.values()])
    check('15 種新怪都出現在某一區', set(NEW) <= set(E("return [].concat(..." + str(CH5).replace("'", '"') + ".map(k=>D.AREAS[k].monsters))")), set(NEW) - used)
    print('  聖光格數量：', {k: v['holy'] for k, v in r.items()})
    check('聖光格：聖城、天梯、七聖者之廳、誓約之巔有；朝聖之路、劍塚、鐘樓沒有',
          all(r[k]['holy'] > 0 for k in ['holycity', 'stair1', 'stair2', 'hall', 'summit1', 'summit2', 'summit3'])
          and all(r[k]['holy'] == 0 for k in ['pilgrim', 'sword1', 'sword2', 'bell']))
    check('天梯的聖光格占地板比例最多', r['stair1']['frac'] > r['holycity']['frac'] and r['stair1']['frac'] > r['hall']['frac'], {k: round(v['frac'], 3) for k, v in r.items()})
    check('怪物等級 28～34', E("return " + str(CH5).replace("'", '"') + ".map(k=>D.AREAS[k].mlvl)") == [28, 29, 30, 30, 31, 31, 32, 32, 33, 33, 34])
    # 試驗場：朝聖之路清一塊空地
    E("E.useWaypoint('pilgrim')")
    SET = """const lv=S.lv,p=S.p;lv.mons=[];S.st.dmgRed=0;S.st.defTotal=0;S.st.dodge=0;p.status={};p.buffs={};p.hp=S.st.maxhp;p.regAcc=0;S.st.hpRegen=-1;
      function put(t,dx,dy){const m=FP.E._makeMonster(t,30,p.x+dx,p.y+dy);m.awake=true;lv.mons.push(m);return m;}
      for(let dy=-5;dy<=5;dy++)for(let dx=-5;dx<=5;dx++){const x=p.x+dx,y=p.y+dy;if(x>0&&y>0&&x<lv.w-1&&y<lv.h-1)lv.map[x+y*lv.w]=T.FLOOR;}lv.vis.fill(1);"""
    turn = lambda n=1: [E("S.turnPending=true;E.finishTurn();") for _ in range(n)]
    # 聖光格
    def holy(corr, flags=''):
        return E(SET + f"S.p.corr.v={corr};{flags}lv.map[p.x+p.y*lv.w]=T.HOLY;p.hp=Math.round(S.st.maxhp/2);const b=p.hp;S.turnPending=true;E.finishTurn();"
                 "return [E.holyStage(), S.p.hp-b, S.st.maxhp]")
    h0 = holy(0); h2 = holy(30); h4 = holy(80); h4a = holy(80, "S.flags.c12_accept=1;")
    E("S.flags.c12_accept=0")
    print('  聖光格：', h0, h2, h4, h4a)
    mh = h0[2]
    check('聖光格：純淨每回合回 2% 生命', h0[0] == 0 and h0[1] >= round(mh * 0.02) - 1 and h0[1] > 0, h0)
    check('聖光格：沾染扣 2%、墮落扣 4%', h2[1] == -round(mh * 0.02) and h4[1] == -round(mh * 0.04), (h2, h4))
    check('聖光格：接納倒影的開局聖光傷害 ×1.2', h4a[1] == -round(mh * 0.04 * 1.2), h4a)
    k = E(SET + "S.p.corr.v=100;lv.map[p.x+p.y*lv.w]=T.HOLY;p.hp=2;for(let i=0;i<5;i++){S.turnPending=true;E.finishTurn();}return [p.hp,S.dead]")
    check('聖光格不會直接把人燒死（最多剩 1 點）', k == [1, False], k)
    # 聖光攻擊
    def hit(corr, flags=''):
        return E(SET + f"S.p.corr.v={corr};{flags}const m=put('paladin',1,0);m.dmin=m.dmax=20;m.sureHit=true;const b=p.hp;FP.E._monAttackOnce(m,false,0);return b-p.hp")
    a0, a2, a2x = hit(0), hit(30), hit(30, "S.flags.c12_accept=1;")
    E("S.flags.c12_accept=0")
    check('聖光攻擊：純淨正常，沾染以上 +25%，接納倒影再 ×1.2', (a0, a2, a2x) == (20, 25, 26), (a0, a2, a2x))
    # 審判
    j = E(SET + "S.p.corr.v=60;D.HOLY.judgeChance=[1,1,1,1,1,1];const m=put('inquisitor',3,0);S.turnPending=true;E.finishTurn();const st=S.p.status.judged;"
          "m.x=p.x+20;const q=put('paladin',1,0);q.dmin=q.dmax=20;q.sureHit=true;const b=p.hp;FP.E._monAttackOnce(q,false,0);return [st, b-p.hp, !!S.p.status.judged]")
    check('審判官：在你身上做記號（3 回合），下一次受傷 ×1.5、用掉就沒了', j[0] == 3 and j[1] == round(25 * 1.5) and j[2] is False, j)
    # 祝福
    bl = E(SET + "S.p.corr.v=0;const pr=put('priest',3,0),pa=put('paladin',4,0);pa.hp=pa.maxhp=999;S.turnPending=true;E.finishTurn();const w=!!pa.ward;"
           "const hp=pa.hp;const killed=FP.E._damageMon(pa,50,{quiet:true});return [w, pa.hp===hp, !!pa.ward]")
    check('祭司：替身邊的同伴加護盾，擋下一次傷害後就碎掉', bl == [True, True, False], bl)
    # 懺悔
    def conf(corr):
        return E(SET + f"S.p.corr.v={corr};p.hp=Math.round(S.st.maxhp/2);const b=p.hp;const m=put('penitent',1,0);m.hp=1;FP.E._damageMon(m,50,{{quiet:true}});return p.hp-b")
    c0, c3 = conf(0), conf(60)
    check('懺悔者：倒下時替乾淨的人回 5% 生命，腐化高就不回', c0 == round(mh * 0.05) and c3 == 0, (c0, c3))
    # 鐘聲
    bel = E(SET + "S.p.corr.v=0;const m=put('bellEcho',4,0);S.turnPending=true;E.finishTurn();const d=!!S.p.status.daze;const x=p.x;FP.E.move(-1,0);S.turnPending&&E.finishTurn();return [d, p.x===x, !!S.p.status.daze]")
    check('鐘聲的回音：敲鐘讓你暈 1 回合（這回合動不了）', bel == [True, True, False], bel)
    bel2 = E("const m=S.lv.mons.find(m=>m.bell);return m.cd.bell-S.turn")
    check('鐘聲：每 6 回合一次', 0 < bel2 <= 6, bel2)
    # 冰凍
    ch = E(SET + "const m=put('snowWolf',1,0);m.sureHit=true;FP.E._monAttackOnce(m,false,0);return S.p.status.slow||0")
    check('雪狼：命中讓你變慢', ch > 0, ch)
    # 群體
    pk = E("D.AREAS.pilgrim.monsters=['snowWolf'];delete S.levels.pilgrim;E.useWaypoint('camp5');E.useWaypoint('pilgrim');return S.lv.mons.length")
    check('雪狼一群 4～6 隻（朝聖之路只放雪狼時，數量照區域密度）', pk >= 8, pk)
    # 聖騎士陣營
    def fac(corr, flags='', ward=False):
        return E(f"""S.p.corr.v={corr};S.flags.c12_break=0;S.flags.ch4_warden=0;{flags}S.p.buffs={{}};{'S.p.buffs.ward={t:300};' if ward else ''}
          E.useWaypoint('holycity');E._cityFaction();
          const L=S.lv.mons.filter(m=>m.holyf&&m.hp>0&&!m.provoked);return [E.holyTier(), L.length, L.filter(m=>m.faction==='watch').length, E.holyFactionLabel()]""")
    f0, f2, f4 = fac(0), fac(30), fac(80)
    print('  陣營：', f0, f2, f4)
    check('聖騎士：純淨多數中立、沾染半數、墮落全部敵對', f0[0] == 2 and f2[0] == 1 and f4[0] == 0 and f0[2] > f2[2] > 0 and f4[2] == 0 and f4[3] == '全部敵對', (f0, f2, f4))
    fb = fac(0, "S.flags.c12_break=1;")
    check('擊碎倒影的開局：再友善一階（純淨時全部中立）', fb[0] == 3 and fb[2] == fb[1] and fb[3] == '全部中立', fb)
    fw = fac(0, "S.flags.ch4_warden=1;")
    check('登上倒懸王座的開局：聖城全城敵對', fw[0] == 0 and fw[2] == 0, fw)
    fwd = fac(80, '', True)
    check('淨化護符：墮落的人也被當成「動搖」（多數中立）', fwd[0] == 2 and fwd[2] > 0, fwd)
    pr = E("""S.p.buffs={};S.p.corr.v=0;E._cityFaction();const L=S.lv.mons.filter(m=>m.faction==='watch');if(L.length<2)return null;
      const a=L[0],b=L[1];a.hp=a.maxhp=99999;S.p.x=a.x-1;S.p.y=a.y;if(!FP.E.move(1,0))return 'nomove';return [a.faction,b.faction]""")
    check('聖騎士：中立的被你打到才敵對，旁邊的不跟著翻臉', pr is not None and pr[0] == 'enemy' and pr[1] == 'watch', pr)
    E("S.turnPending&&E.finishTurn()")
    tw = E("E.useWaypoint('pilgrim');return E.holyFactionLabel()")
    check('朝聖之路不看聖騎士陣營（狀態列不顯示）', tw == '', tw)
    # 淨化護符
    sh = E("S.dead=false;S.p.hp=S.st.maxhp;E.useWaypoint('camp5');S.gold=9999;const i=D.TOWN.stock.findIndex(s=>s.id==='ward');const ok=E.buyStock(i);"
           "const n=S.p.belt.concat(S.p.bag).filter(x=>x&&x.type==='ward').length;E.useWaypoint('camp4');const no=E.buyStock(i);return [!!ok,n,!!no]")
    check('淨化護符在山門營地買得到（湖岸營地沒有）', sh == [True, 1, False], sh)
    wu = E("S.dead=false;S.p.hp=S.st.maxhp;S.p.corr.v=80;S.p.belt[0]={uid:9999,kind:'pot',type:'ward',name:'淨化護符',ch:'🧿'};E.useWaypoint('pilgrim');const st0=E.holyStage();FP.E.usePotion(0);S.turnPending&&E.finishTurn();return [st0,E.holyStage(),S.p.buffs.ward&&S.p.buffs.ward.t]")
    check('淨化護符：用了之後 300 回合內聖光把你當成「動搖」', wu[0] == 4 and wu[1] == 1 and 295 <= wu[2] <= 300, wu)
    wt = E("S.p.buffs.ward.t=1;S.turnPending=true;E.finishTurn();return [!!S.p.buffs.ward,E.holyStage()]")
    check('淨化護符：時間到就失效', wt == [False, 4], wt)
    # 畫面
    E("S.p.corr.v=0;E.useWaypoint('holycity')"); pg.click('#btnWait'); pg.wait_for_timeout(600)
    check('狀態列顯示「✨ 聖騎士」', '✨ 聖騎士' in pg.inner_text('body'))
    check('地圖上畫出聖光格', pg.locator('.cell.holyt').count() > 0)
    pg.screenshot(path=os.path.join(outd, 'ch5_holycity.png'))
    for a in ['pilgrim', 'sword1', 'stair1', 'bell', 'hall', 'summit1']:
        E(f"E.useWaypoint('{a}')"); pg.click('#btnWait'); pg.wait_for_timeout(500); pg.screenshot(path=os.path.join(outd, f'ch5_{a}.png'))
    check('沒有頁面錯誤', not errs, errs[:3])
    b.close()
print('ALL OK' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
