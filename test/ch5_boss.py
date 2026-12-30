"""第 5 章首領測試（M12-4）：python3 -I test/ch5_boss.py <repo> [截圖資料夾]
劍之聖者（倒下三次、換劍）、大誓約（誓言之影 → 審判 → 你的誓言）"""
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
         "ch4_start:1,dead_mirror:1,c12_done:1,c12_break:1%s};"
         "S.wps=['camp','camp2','camp3','camp4']; S.lv.id!=='camp4'&&E.useWaypoint('camp4'); E.goSummit(); S.p.lvl=36;")
GO = "const go=id=>{if(!S.wps.includes(id))S.wps.push(id);E.useWaypoint(id);};"
ARENA = ("const lv=S.lv,p=S.p;lv.mons=lv.mons.filter(m=>m.boss);const B=lv.mons[0];S.allies=[];lv.mpend=[];"
         "for(let y=-9;y<=9;y++)for(let x=-9;x<=9;x++){const X=p.x+x,Y=p.y+y;if(X>0&&Y>0&&X<lv.w-1&&Y<lv.h-1)lv.map[X+Y*lv.w]=T.FLOOR}"
         "B.x=p.x+2;B.y=p.y;B.awake=true;S.p.hp=S.st.maxhp=99999;S.p.corr.v=0;"
         "const tick=n=>{for(let k=0;k<n;k++){S.turnPending=true;E.finishTurn();S.p.hp=99999;S.p.status={};S.dead=false}};lv.vis.fill(1);"
         "const act=()=>FP.E._monAct(B,FP.E._dist());")
with sync_playwright() as p:
    b = p.chromium.launch()
    def fresh(cls=0, extra=''):
        pg = b.new_context(viewport={'width': 400, 'height': 860}).new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://127.0.0.1:{port}/index.html'); pg.evaluate("localStorage.setItem('fp-taphint','1')"); pg.reload(); pg.wait_for_timeout(1500)
        if pg.locator('#noticeModal:not(.hidden)').count(): pg.click('#btnNoticeClose')
        pg.locator('.classcard').nth(cls).click(); pg.click('#btnStartGame'); pg.wait_for_timeout(500)
        E = lambda js: pg.evaluate('()=>{const E=FP.E,S=E.state(),D=FP.DATA,T=D.TILE;' + js + '}')
        E(SETUP % extra)
        return pg, errs, E
    pg, errs, E = fresh()
    check('首領都在：劍塚 2 層有劍之聖者、誓約之巔 3 層有大誓約',
          E(GO + "go('sword2');const a=S.lv.mons.some(m=>m.type==='sword'&&m.boss);go('summit3');const b=S.lv.mons.some(m=>m.type==='oath'&&m.boss);return [a,b]") == [True, True])
    # ---------- 劍之聖者 ----------
    E(GO + "go('sword2');")
    r = E(ARENA + """act();const kill=()=>FP.E._damageMon(B,B.hp+5,{quiet:true});
      const k1=kill();const a=[k1,B.hp===B.maxhp,B.blade,!!B.chill,(B.innate||[]).includes('coldEnch'),S.lv.mons.includes(B)];
      const k2=kill();const c=[k2,B.blade,(B.innate||[]).includes('fireEnch'),!(B.innate||[]).includes('coldEnch')];
      window._B=B;return a.concat(c)""")
    print('  劍之聖者：', r)
    check('劍之聖者：倒下後站起來，換冰劍（命中冰凍、帶冰傷）', r[:6] == [False, True, 'ice', True, True, True], r)
    check('劍之聖者：第二次站起來換火劍', r[6:] == [False, 'fire', True, True], r)
    pg.click('#btnWait'); pg.wait_for_timeout(400); pg.screenshot(path=os.path.join(outd, 'ch5_sword.png'))
    r = E("const B=window._B,p=S.p;B.x=p.x+2;B.y=p.y;S.p.hp=99999;S.turn+=(S.turn%2);const h=S.p.hp;FP.E._monAct(B,FP.E._dist());return h-S.p.hp")
    check('火劍：身邊兩格的人會被燒', r > 0, r)
    r = E("const B=window._B,lv=S.lv;const n0=lv.items.filter(f=>f.kind==='gear'&&f.item.rarity==='unique').length;FP.E._damageMon(B,B.hp+5,{quiet:true});const n1=lv.items.filter(f=>f.kind==='gear'&&f.item.rarity==='unique').length;"
          "return [!!S.flags.dead_sword, lv.mons.includes(B), n1-n0>=1, E.beats().some(b=>b.k==='boss'&&/沒有回應/.test(b.see||''))]")
    check('第三次倒下就真的倒了：旗標 dead_sword、必掉暗金、劇情節點帶線索（神從來沒有回應過）', r == [True, False, True, True], r)
    # ---------- 大誓約：第一階段 ----------
    E(GO + "go('summit3');")
    r = E(ARENA + "act();B.cd.shade=0;act();const s1=S.lv.mons.filter(o=>o.shadeOf);window._B=B;return [B.phase, B.queue.join(','), s1.map(o=>o.shadeOf+':'+o.name).join(',')]")
    print('  大誓約開場：', r)
    check('第一階段：依序叫出誓言之影（院長先）', r[0] == 1 and r[2].startswith('abbess:') and r[1] == 'regent,anselia,mirror', r)
    r = E("const B=window._B,S1=S.lv.mons.find(o=>o.shadeOf);const md=D.MONSTERS.abbess,k=1+0.35*(B.mlvl-1);const want=Math.round((md.hp[0]+md.hp[1])/2*k*0.35);"
          "const h=B.hp;FP.E._damageMon(B,1000,{quiet:true});return [S1.maxhp===want, h-B.hp, S1.boss]")
    check('誓言之影血量＝原首領的 35%；影子在場時大誓約受傷 −50%', r == [True, 500, False], r)
    pg.click('#btnWait'); pg.wait_for_timeout(400)
    v = pg.evaluate("()=>{const e=document.querySelector('.spr.mon.shade');if(!e)return null;const b=e.querySelector('.body');return [(b.style.backgroundImage||'').includes('boss_abbess'), getComputedStyle(b).filter.includes('grayscale')]}")
    check('誓言之影用院長的立繪加白光', v == [True, True], v)
    pg.screenshot(path=os.path.join(outd, 'ch5_oath1.png'))
    r = E("const B=window._B,lv=S.lv;lv.mpend=[];const S1=lv.mons.find(o=>o.shadeOf);S1.cd.move=0;S1.x=S.p.x+1;S1.y=S.p.y+1;FP.E._monAct(S1,FP.E._dist());return lv.mpend.length")
    check('院長之影：用院長的冰冷彈幕（預告一回合）', r == 1, r)
    seq = E("""const B=window._B,lv=S.lv,out=[];for(let k=0;k<6;k++){const s=lv.mons.find(o=>o.shadeOf&&o.hp>0);if(s){out.push(s.shadeOf);FP.E._damageMon(s,1e6,{quiet:true});}B.cd.shade=0;FP.E._monAct(B,FP.E._dist());}return out.join(',')""")
    check('影子倒下後叫下一個：院長 → 攝政 → 安瑟拉 → 倒影', seq == 'abbess,regent,anselia,mirror', seq)
    r = E("const B=window._B;const h=B.hp;FP.E._damageMon(B,1000,{quiet:true});return h-B.hp")
    check('影子全倒後傷害恢復', r == 1000, r)
    # 抉擇二替她敲鐘：少一個影子
    pg2, errs2, E2 = fresh(0, ',c14_ring:1')
    r = E2(GO + "go('summit3');" + ARENA + "act();return B.queue.join(',')")
    check('抉擇二「替她敲鐘」：第一階段少一個影子（沒有攝政）', r == 'abbess,anselia,mirror', r)
    check('（敲鐘的那一局）沒有頁面錯誤', not errs2, errs2[:3])
    # ---------- 第二階段：審判 ----------
    r = E("""const B=window._B,lv=S.lv;lv.mons.filter(o=>o.shadeOf).forEach(o=>o.hp=0);B.hp=Math.round(B.maxhp*0.6);lv.mpend=[];
      FP.E._monAct(B,FP.E._dist());const w=lv.mpend.find(m=>m.toHoly);return [B.phase, !!w, w?w.cells.length:0]""")
    check('第二階段：預告一回合，一大片地板要變成聖光格', r[0] == 2 and r[1] and r[2] >= 10, r)
    r = E("""const lv=S.lv;let h0=0;for(const i of lv.map)if(i===T.HOLY)h0++;S.turnPending=true;E.finishTurn();S.p.hp=99999;let h1=0;for(const i of lv.map)if(i===T.HOLY)h1++;return [h1-h0, (lv.dh||[]).length]""")
    check('落下後地板真的變成聖光格（存檔記得住）', r[0] > 0 and r[1] == r[0], r)
    r = E("""const B=window._B,lv=S.lv,p=S.p;lv.mpend=[];B.cd.wave=1e9;B.cd.judge=0;FP.E._monAct(B,FP.E._dist());const j=lv.mpend.find(m=>!m.toHoly);
      for(let i=0;i<lv.map.length;i++)if(lv.map[i]===T.HOLY)lv.map[i]=T.FLOOR;B.x=p.x+7;const x0=p.x;const hp=p.hp=99999;p.x-=1;S.turnPending=true;E.finishTurn();const dodged=!S.log.slice(-6).some(l=>/審判之光落在你身上/.test(l.text||''));
      B.cd.judge=0;lv.mpend=[];FP.E._monAct(B,FP.E._dist());lv.map[p.x+p.y*lv.w]=T.FLOOR;S.turnPending=true;E.finishTurn();const hit=S.log.slice(-6).some(l=>/審判之光落在你身上/.test(l.text||''))?1:0;return [!!j&&j.cells.length===1, dodged, hit>0]""")
    check('審判之光：預告一回合落在你那一格，走開就沒事、不走會中', r == [True, True, True], r)
    r = E("""const lv=S.lv,p=S.p;lv.map[p.x+p.y*lv.w]=T.HOLY;p.onHoly=true;p.corr.v=80;p.status={};S.st.hpRegen=-1;p.hp=Math.round(S.st.maxhp/2);const b=p.hp;lv.mpend=[];window._B.cd.judge=1e9;window._B.x=p.x+5;S.turnPending=true;E.finishTurn();const d=p.hp-b;p.corr.v=0;return [d, S.st.maxhp]""")
    check('審判中聖光加倍：墮落者每回合扣 8%', r[0] == -round(r[1] * 0.08), r)
    E("S.p.hp=S.st.maxhp=99999")
    pg.click('#btnWait'); pg.wait_for_timeout(400); pg.screenshot(path=os.path.join(outd, 'ch5_oath2.png'))
    # ---------- 第三階段：你的誓言（騎士） ----------
    r = E("""const B=window._B,lv=S.lv,p=S.p;lv.mpend=[];B.hp=Math.round(B.maxhp*0.3);FP.E._monAct(B,FP.E._dist());
      return [B.phase, B.vow, !!B.door, B.door?Math.max(Math.abs(B.door.x-B.x),Math.abs(B.door.y-B.y)):0]""")
    check('第三階段（騎士）：場上出現一扇門（離它 4～6 格，它之後會走動）', r[0] == 3 and r[1] == 'knight' and r[2] and 3 <= r[3] <= 7, r)
    r = E("""const B=window._B,p=S.p;p.x=B.door.x;p.y=B.door.y;const c0=p.corr.v,h=B.hp;FP.E._monAct(B,FP.E._dist());const h1=B.hp;FP.E._damageMon(B,100,{quiet:true});
      const kept=[p.corr.v-c0, h1-h, h1-B.hp, E.vowState().ok];
      p.x=B.door.x+(B.door.x>B.x?3:-3);p.y=B.door.y;const h2=B.hp,c1=p.corr.v;FP.E._monAct(B,FP.E._dist());
      return kept.concat([p.corr.v-c1, B.hp-h2, E.vowState().ok])""")
    print('  騎士的誓言：', r)
    check('守在門旁邊：不加腐化、它受傷 ×1.5', r[:4] == [0, 0, 150, True], r)
    check('離開門：每回合腐化 +1、它回 2% 生命', r[4] == 1 and r[5] > 0 and r[6] is False, r)
    pg.click('#btnWait'); pg.wait_for_timeout(400)
    check('門畫在地圖上、狀態列顯示誓言', pg.locator('.gfx.oathdoor').count() == 1 and '不離開這扇門' in pg.inner_text('body'))
    pg.screenshot(path=os.path.join(outd, 'ch5_oath3.png'))
    r = E("""const B=window._B,lv=S.lv;const n0=lv.items.filter(f=>f.kind==='gear'&&f.item.rarity==='unique').length;FP.E._damageMon(B,1e6,{quiet:true});
      const n1=lv.items.filter(f=>f.kind==='gear'&&f.item.rarity==='unique').length;return [!!S.flags.dead_oath, n1-n0>=1, E.vowState()===null, E.beats().some(b=>b.k==='boss'&&b.name==='大誓約')]""")
    check('打倒大誓約：旗標 dead_oath、必掉暗金、誓言結束、劇情節點', r == [True, True, True, True], r)
    check('排行榜算全破', E("return FP.Rank && FP.Rank.depthName ? FP.Rank.depthName(S) : 'skip'") in ('全破', 'skip'))
    check('沒有頁面錯誤', not errs, errs[:3])
    # ---------- 術士、獵人的誓言 ----------
    for cls, name in [(1, 'mage'), (2, 'hunter')]:
        pg3, errs3, E3 = fresh(cls)
        info = E3("return S.p.cls")
        r = E3(GO + "go('summit3');" + ARENA + "act();B.phase=2;B.p2=true;lv.mons=lv.mons.filter(o=>!o.shadeOf);B.hp=Math.round(B.maxhp*0.3);FP.E._monAct(B,FP.E._dist());window._B=B;return [B.phase,B.vow]")
        check(f'第三階段（{info}）：出的是自己職業的誓言', r == [3, name], r)
        if name == 'mage':
            r = E3("""const B=window._B,p=S.p;B.lastBreak=-99;const h=B.hp;FP.E._damageMon(B,100,{quiet:true});const keep=h-B.hp;
              p.skills={fireball:1};p.mp=999;const c0=p.corr.v,h1=B.hp;const x=B.x,y=B.y;
              FP.E.skill('fireball');if(S.mode==='target')FP.E.castDir(Math.sign(x-p.x),Math.sign(y-p.y));S.turnPending&&E.finishTurn();
              const broke=[p.corr.v-c0, B.lastBreak===S.turn||B.lastBreak===S.turn-1];const h2=B.hp;FP.E._damageMon(B,100,{quiet:true});return [keep].concat(broke,[h2-B.hp])""")
            print('  術士的誓言：', r)
            check('術士：沒用火時它受傷 ×1.25；用了火系技能腐化 +3、之後幾回合沒有加成', r[0] == 125 and r[1] == 3 and r[2] and r[3] == 100, r)
        else:
            r = E3("""const B=window._B,p=S.p;p.x=B.x-2;p.y=B.y;B.lastBreak=-99;const cr=E.vowCrit();const c0=p.corr.v;FP.E.move(-1,0);S.turnPending&&E.finishTurn();
              return [cr, p.corr.v-c0, E.vowCrit()]""")
            print('  獵人的誓言：', r)
            check('獵人：守住時暴擊 +20%；往後退腐化 +1、暴擊加成沒了', r == [20, 1, 0], r)
        check(f'（{info}）沒有頁面錯誤', not errs3, errs3[:3])
    b.close()
print('ALL OK' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
