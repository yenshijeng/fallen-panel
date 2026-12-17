"""第 2 章懸賞與黑琥珀測試（M8-5）：python3 -I test/ch2_bounty.py <repo> [截圖資料夾]"""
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
    redraw = lambda: pg.evaluate("()=>document.querySelector('[data-close]').click()")
    # 第 1 章：沒有懸賞
    check('第 1 章加懸賞沒有作用', E("return [E.addBounty(20,'測試'),E.bounty()]") == [0, 0])
    E("localStorage.setItem('fp-ch2','1');S.flags.dead_abbess=1;S.flags.c3_done=1;S.flags.c3_devour=1;E.goSouth();S.gold=99999;S.wps.push('sands','canal');")
    redraw(); pg.wait_for_timeout(300)
    check('頂欄出現懸賞小圖示（平民）', pg.evaluate("()=>{const b=document.getElementById('bountyTag');return [b.classList.contains('hidden'),b.textContent]}") == [False, '🎯 平民'])
    # 商店倍率
    base = E("return E.shopMul()")
    E("E.addBounty(15,'放火')")
    st = E("return [E.bounty(),E.bountyStage().name,E.shopMul(),E.beats().some(b=>b.k==='bounty'&&b.to==='被注意')]")
    check('懸賞 25：被注意、七泉驛價格 ×1.1、劇情節點', st[0] == 25 and st[1] == '被注意' and abs(st[2] - base * 1.1) < 1e-9 and st[3])
    check('第 1 章營地價格不受懸賞影響', E("E.useWaypoint('camp');const m=E.shopMul();E.useWaypoint('camp2');return m") == base)
    check('快照帶懸賞階段', E("return E.snapshot().bounty") == '被注意')
    # 打點
    c1 = E("return E.bribeCost()")
    r = E("const g=S.gold;E.bribe();return [E.bounty(),g-S.gold,E.bribeCost()]")
    check('找艾絲黛打點：懸賞 −10、下一次更貴', r == [15, c1, c1 + 250])
    check('艾絲黛有「打點」頁', E("return D.CAMPS.oasis.npcs.find(n=>n.id==='esther').svc.includes('bribe')"))
    # 通緝：城衛
    E("E.addBounty(30,'放走礦工')")
    check('懸賞 45：通緝', E("return E.bountyStage().name") == '通緝')
    g = E("if(!S.wps.includes('city'))S.wps.push('city');E.useWaypoint('city');for(let k=0;k<8&&!S.lv.mons.some(m=>m.type==='guard');k++){E.useWaypoint('camp2');delete S.levels.city;E.useWaypoint('city')}const g=S.lv.mons.filter(m=>m.type==='guard');return [g.length>0,g.every(m=>m.faction==='enemy')]")
    check('通緝時進下城區，城衛全部敵對', g == [True, True])
    r = E("const g=S.lv.mons.find(m=>m.type==='guard');const b0=E.bounty();FP.E._damageMon(g,99999,{quiet:true});return E.bounty()-b0")
    check('殺城衛懸賞 +3', r == 3)
    # 重金懸賞：封傳送點
    E("E.addBounty(30,'測試');E.useWaypoint('camp2')")
    r = E("const w=E.waypoints().find(w=>w.id==='city');const ok=E.useWaypoint('city');return [E.bountyStage().name,w.sealed,ok,S.lv.id]")
    check('重金懸賞：下城區傳送點被封', r == ['重金懸賞', True, False, 'camp2'])
    # 賞金獵人
    r = E("D.BOUNTY.stages[3].hunter=1;S.hunterCd=0;S.huntLeft=[];E.useWaypoint('sands');const h=S.lv.mons.filter(m=>m.hunter);return [h.length,h.every(m=>m.elite&&m.awake),h.map(m=>m.hunter)]")
    check('重金懸賞進流沙道：兩個賞金獵人（精英）', r[0] == 2 and r[1])
    names = r[2]
    r = E("E.useWaypoint('camp2');return S.huntLeft.slice()")
    check('沒打倒就離開：記下來', sorted(r) == sorted(names))
    r = E("S.hunterCd=0;E.useWaypoint('canal'||'sands');if(S.lv.id!=='canal'){S.wps.push('canal');E.useWaypoint('canal')}return S.lv.mons.filter(m=>m.hunter).map(m=>m.hunter)")
    check('下次進野外，同樣的獵人又追上來', sorted(r) == sorted(names))
    r = E("const h=S.lv.mons.find(m=>m.hunter);const g=S.gold;FP.E._damageMon(h,99999,{quiet:true});return [S.gold>g,S.huntDead.includes(h.hunter)]")
    check('打倒賞金獵人拿賞金', r == [True, True])
    # 存讀檔
    r = E("const s=E.serialize();E.load(s);const S2=E.state();return [S2.bounty,S2.flags.bribes,S2.huntDead.length]")
    check('存讀檔保留懸賞、打點次數、獵人紀錄', r[0] == E("return E.bounty()") and r[1] == 1 and r[2] == 1)
    # 打倒攝政：懸賞減半
    r = E("const b0=E.bounty();S.flags.dead_regent=0;const m=FP.E._makeMonster('regent',14,S.p.x+1,S.p.y);S.lv.mons.push(m);FP.E._damageMon(m,1e9,{quiet:true});return [b0,E.bounty()]")
    check('打倒攝政：懸賞減半', r[1] == r[0] - (r[0] + 1) // 2)
    # 黑琥珀
    E("S.p.corr.v=0;S.p.corr.peak=0;S.p.belt=[null,null,null,null];S.p.buffs={};E.giveAmber(2);")
    d0 = E("return S.st.mult")
    r = E("E.usePotion(0);return [!!S.p.buffs.amber,S.p.corr.v,+(S.st.mult).toFixed(3)]")
    check('喝黑琥珀：傷害 +30%、腐化 +2', r[0] and r[1] == 2 and abs(r[2] - (d0 + 0.3)) < 0.001)
    check('效果中不能再喝', E("return E.usePotion(1)") is False)
    # 每 3 回合怪物停一次
    r = E("const m=FP.E._makeMonster('sandRaider',8,S.p.x+3,S.p.y);m.awake=true;S.lv.mons=[m];S.p.hp=99999;S.st.maxhp=99999;let still=0;for(let k=0;k<9;k++){const x=m.x,y=m.y;S.turnPending=true;E.finishTurn();if(m.x===x&&m.y===y&&Math.max(Math.abs(m.x-S.p.x),Math.abs(m.y-S.p.y))>1)still++;m.x=S.p.x+3;m.y=S.p.y;}return still")
    check('黑琥珀期間每 3 回合怪物慢一拍', r >= 3)
    r = E("S.p.buffs.amber.t=1;S.turnPending=true;E.finishTurn();return [!!S.p.buffs.amber,!!S.p.buffs.thirst,+(S.st.mult).toFixed(3)]")
    check('效果退了：乾渴 10 回合、傷害 −10%', r[0] is False and r[1] and abs(r[2] - (d0 - 0.1)) < 0.001)
    check('乾渴期間不能喝', E("return E.usePotion(1)") is False)
    r = E("S.p.buffs.thirst.t=1;S.turnPending=true;E.finishTurn();return [!!S.p.buffs.thirst,+(S.st.mult).toFixed(3)]")
    check('乾渴結束，傷害恢復', r == [False, round(d0, 3)])
    # 墮落以上
    r = E("S.p.corr.v=D.CORRUPTION.thresholds[4];S.p.corr.peak=4;FP.E.recalc&&0;S.p.buffs={};E.usePotion(1);const a=S.p.buffs.amber;const m1=S.st.mult;S.p.buffs={thirst:{t:9}};S.p.hp=100;S.lv.mons=[];for(let k=0;k<4;k++){S.turnPending=true;E.finishTurn()}return [!!a,S.p.hp<100]")
    check('墮落以上：乾渴期間每回合扣血', r == [True, True])
    # 掉落
    r = E("S.lv.items=[];const m=FP.E._makeMonster('thirster',10,S.p.x+1,S.p.y);S.lv.mons=[m];FP.E._damageMon(m,1e9,{quiet:true});return S.lv.items.filter(i=>i.kind==='pot'&&i.item.type==='amber').length")
    check('渴死者必掉 2 瓶黑琥珀', r == 2)
    # 黑市
    r = E("E.useWaypoint('camp2');return [E.amberStock(),E.amberPrice()]")
    check('七泉驛的無面者賣黑琥珀（重金懸賞時更貴）', r[0] == 2 and r[1] > 450)
    r = E("S.p.belt=[null,null,null,null];const g=S.gold;E.buyAmber();return [E.amberStock(),g-S.gold,S.p.belt[0]&&S.p.belt[0].type]")
    check('買黑琥珀放進腰帶', r[0] == 1 and r[1] > 450 and r[2] == 'amber')
    # 解藥
    r = E("S.flags.c4_study=1;S.flags.cure_armed=false;S.p.belt=[null,null,null,null];E.useWaypoint('sands');E.useWaypoint('camp2');const c=S.p.belt.findIndex(x=>x&&x.type==='cure');E.useWaypoint('sands');E.useWaypoint('camp2');const n=S.p.belt.filter(x=>x&&x.type==='cure').length;return [c>=0,n]")
    check('交給麥琳研究後，每次從野外回營拿到一瓶解藥', r == [True, 2])
    r = E("S.p.corr.v=30;S.p.corr.peak=2;S.p.corr.lock=0;const v=S.p.corr.v;const i=S.p.belt.findIndex(x=>x&&x.type==='cure');E.usePotion(i);return [v,S.p.corr.v]")
    check('喝解藥腐化 −3（不低於底線）', r[1] == max(r[0] - 3, E("return E.CG.floor(S.p.corr)")))
    redraw(); pg.wait_for_timeout(400)
    pg.screenshot(path=os.path.join(outd, 'ch2_bounty.png'))
    check('沒有頁面錯誤', not errs)
    if errs: print(errs[:3])
    b.close()
print('ALL OK' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
