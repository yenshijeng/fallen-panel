"""第 4 章野外與地城測試（M11-3）：python3 -I test/ch4_monsters.py <repo> [截圖資料夾]"""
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
    print(('PASS ' if cond else 'FAIL ') + name + ('' if cond or extra is None else f'  {extra}')); ok = ok and cond
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 400, 'height': 860}).new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(base + 'index.html'); pg.evaluate("localStorage.setItem('fp-taphint','1')"); pg.reload(); pg.wait_for_timeout(1500)
    if pg.locator('#noticeModal:not(.hidden)').count(): pg.click('#btnNoticeClose')
    pg.locator('.classcard').nth(0).click(); pg.click('#btnStartGame'); pg.wait_for_timeout(500)
    E = lambda js: pg.evaluate('()=>{const E=FP.E,S=E.state(),D=FP.DATA,T=D.TILE;' + js + '}')
    E("localStorage.setItem('fp-ch4','1');S.flags={dead_abbess:1,c3_done:1,c3_seal:1,ch2_start:1,dead_regent:1,c6_done:1,c6_seal:1,ch3_start:1,dead_anselia:1,c9_done:1,c9_hold:1};S.wps=['camp','camp2','camp3'];E.useWaypoint('camp3');E.goLake();S.p.lvl=28;")
    ids = ['lake','chapel1','chapel2','outer','tower1','tower2','palace','memory','heart1','heart2','heart3']
    r = E("const out={};for(const id of " + str(ids).replace("'",'"') + "){if(!S.wps.includes(id))S.wps.push(id);E.useWaypoint(id);const t=new Set(S.lv.mons.map(m=>m.type));out[id]={ok:S.lv.id===id,style:S.lv.area.style,mons:[...t],n:S.lv.mons.length};}return out;")
    check('11 區都進得去、都有怪', all(v['ok'] and v['n'] > 0 for v in r.values()), {k: (v['ok'], v['n']) for k, v in r.items()})
    check('第 4 章都換成新地形', all(v['style'] in ('mirror','sunk','invcity','prison','memory','throne','abyss') for v in r.values()))
    ch4 = {'reflection','screamMask','oathKnight','gargoyle','fallenCitizen','succubus','scavenger','invGuard','chainBeast','hangedCorpse','gazeEye','abyssHand','drowned','servant','tentacle','ago','mirror'}
    check('第 4 章出的是新怪（少數沿用溺屍、僕從、觸手）', all(set(v['mons']) <= ch4 for v in r.values()), r)
    check('12 種新怪都有立繪與三視圖設定', E("const L=['reflection','screamMask','oathKnight','gargoyle','fallenCitizen','succubus','scavenger','invGuard','chainBeast','hangedCorpse','gazeEye','abyssHand'];return L.filter(k=>!FP.IMG.full.has('mon_'+k))") == [])
    # 新地形材質
    tx = E("return ['mr','sk','iv','pr','me','th','ab'].every(k=>FP.IMG.tex[k+'-floor']&&FP.IMG.tex[k+'-wall'])")
    check('7 種地形都有地板與牆的材質', tx)
    # 每種特性：在鏡湖開一塊空地測
    E("E.useWaypoint('lake')")
    SET = """const lv=S.lv,p=S.p;lv.mons=[];p.hp=S.st.maxhp=99999;S.st.maxhp=99999;p.hp=99999;
      function put(t,dx,dy){const m=FP.E._makeMonster(t,24,p.x+dx,p.y+dy);m.awake=true;lv.mons.push(m);return m;}
      function clear(){for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const x=p.x+dx,y=p.y+dy;if(x>0&&y>0&&x<lv.w-1&&y<lv.h-1)lv.map[x+y*lv.w]=T.FLOOR;}lv.vis.fill(1);}
      clear();"""
    def turn(n=1):
        for _ in range(n): E("S.turnPending=true;E.finishTurn();")
    # 模仿
    mi = E(SET + "const m=put('reflection',3,0);const x0=m.x,y0=m.y;window._m=m;return [x0,y0]")
    E("FP.E.move(0,1)"); E("S.turnPending&&E.finishTurn()")
    mi2 = E("const m=window._m;return [m.x,m.y]")
    check('湖中倒影：你往下走，牠也往下走', mi2[1] == mi[1] + 1 and mi2[0] == mi[0], (mi, mi2))
    # 尖叫
    sc = E(SET + "S.p.sanHit=0;put('screamMask',3,0);return 0")
    turn(6)
    s1 = E("return S.p.sanHit")
    check('尖叫的面具：每 8 回合尖叫一次，扣理智 6', s1 == 6, s1)
    # 凝視
    E(SET + "S.p.sanHit=0;put('gazeEye',4,0);return 0"); turn(3)
    g1 = E("return S.p.sanHit")
    E(SET + "S.p.sanHit=0;put('gazeEye',4,1);return 0"); turn(3)
    g2 = E("return S.p.sanHit")
    check('凝視之眼：站在直線上每回合扣理智 1，走出直線就停', g1 >= 2 and g2 == 0, (g1, g2))
    # 倒吊
    hg = E(SET + "const m=put('hangedCorpse',3,0);window._m=m;return [m.hidden, !!document.querySelector('.spr.mon:not(.gone)')]")
    check('倒吊的屍體：一開始看不到', hg[0] is True)
    E("const m=window._m;m.x=S.p.x+1;m.y=S.p.y;S.st.defTotal=99999;const hp=S.p.hp;window._hp=hp;"); turn(1)
    hg2 = E("return [window._m.hidden, S.p.hp<window._hp]")
    check('倒吊的屍體：走到旁邊才掉下來，第一下必定命中（防禦再高也打得中）', hg2 == [False, True], hg2)
    # 偷取
    st = E(SET + "S.p.buffs.frost={t:20,red:10};S.p.buffs.thirst={t:5};const m=put('scavenger',1,0);m.dmin=m.dmax=1;S.st.defTotal=0;for(let i=0;i<30&&S.p.buffs.frost;i++){S.turnPending=true;E.finishTurn();}return [!S.p.buffs.frost, !!S.p.buffs.thirst]")
    check('拾荒者：打中你時摸走一個增益（乾渴這種壞效果不算）', st == [True, True], st)
    # 鎖鏈
    ch = E(SET + "for(let i=1;i<=3;i++)S.lv.map[S.p.x+i+S.p.y*S.lv.w]=D.TILE.FLOOR;const m=put('chainBeast',3,0);m.dmin=m.dmax=1;S.st.defTotal=0;S.st.dodge=0;const x0=S.p.x;for(let i=0;i<40&&S.p.x===x0;i++){if(Math.max(Math.abs(m.x-S.p.x),Math.abs(m.y-S.p.y))<2){m.x=x0+3;m.y=S.p.y;m.cd.chain=0;}S.turnPending=true;E.finishTurn();}return [x0,S.p.x]")  # 沒命中就讓牠退回 3 格再甩一次
    check('鎖鏈怪：3 格內甩鎖鏈，命中把你拉近一格', ch[1] == ch[0] + 1, ch)
    # 深淵之手：纏住
    ah = E(SET + "const m=put('abyssHand',1,0);m.dmin=m.dmax=1;S.st.defTotal=0;let got=false;for(let i=0;i<30&&!got;i++){S.turnPending=true;E.finishTurn();got=S.p.status.stuck==='vine';}return [got, m.x===S.p.x+1]")
    check('深淵之手：不會移動、命中可能纏住你', ah == [True, True], ah)
    # 陣營
    def fac(corr, flags=''):
        return E(f"""S.p.corr.v={corr};{flags}
          if(!S.wps.includes('outer'))S.wps.push('outer');E.useWaypoint('outer');E._cityFaction();
          const L=S.lv.mons.filter(m=>m.cityf&&m.hp>0&&!m.provoked);return [E.cityTier(), L.length, L.filter(m=>m.faction==='watch').length, E.cityFactionLabel()]""")
    cv = E("return JSON.stringify(S.p.corr)")
    print('  腐化資料：', cv)
    stages = E("const out=[];for(let v=0;v<=100;v+=5){S.p.corr.v=v;out.push(E.CG.stage(S.p.corr))}return out")
    print('  腐化分段：', stages)
    f0 = fac(0)
    check('陣營：純淨時外城墮落者全部敵對', f0[0] == 0 and f0[2] == 0 and f0[3] == '敵對', f0)
    f1 = fac(30)
    print('  沾染／侵蝕：', f1)
    f2 = fac(80)
    print('  墮落：', f2)
    check('陣營：腐化越深中立越多（約一半 → 約八成）', f1[0] == 1 and f2[0] == 2 and 0 < f1[2] < f1[1] and f2[2] > f1[2], (f1, f2))
    f3 = fac(80, "S.flags.ch3_warden=1;")
    check('陣營：取代路線再往上一階（全部中立）', f3[0] == 3 and f3[2] == f3[1], f3)
    E("S.flags.ch3_warden=0")
    pr = E("""E.useWaypoint('outer');E._cityFaction();const L=S.lv.mons.filter(m=>m.faction==='watch');if(L.length<2)return null;
      const a=L[0],b=L[1];a.hp=99999;a.maxhp=99999;window._fa=a;window._fb=b;
      S.p.x=a.x-1;S.p.y=a.y;if(!FP.E.move(1,0))return 'nomove';return [a.faction,b.faction]""")
    check('陣營：中立的被你打到才敵對，旁邊的不跟著翻臉', pr is not None and pr[0] == 'enemy' and pr[1] == 'watch', pr)
    E("S.turnPending&&E.finishTurn()")
    tw = E("E.useWaypoint('tower1');return [S.lv.mons.filter(m=>m.faction==='watch').length, E.cityFactionLabel()]")
    check('斷誓者之塔不看陣營（永遠敵對、狀態列不顯示）', tw == [0, ''], tw)
    E("E.useWaypoint('outer')"); pg.click('#btnWait'); pg.wait_for_timeout(600)
    check('狀態列顯示「⚖ 墮落者」', '⚖ 墮落者' in pg.inner_text('body'))
    pg.screenshot(path=os.path.join(outd, 'ch4_outer.png'))
    for a in ['lake', 'heart1']:
        E(f"E.useWaypoint('{a}')"); pg.click('#btnWait'); pg.wait_for_timeout(600); pg.screenshot(path=os.path.join(outd, f'ch4_{a}.png'))
    check('沒有頁面錯誤', not errs, errs[:3])
    b.close()
print('ALL OK' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
