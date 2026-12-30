"""誓言測試（M12-5）：python3 -I test/ch5_vow.py <repo> [截圖資料夾]
營地與山上的誓言祭壇、四種誓言、守住三選一、違背加腐化"""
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
         "S.wps=['camp','camp2','camp3','camp4']; S.lv.id!=='camp4'&&E.useWaypoint('camp4'); E.goSummit(); S.p.lvl=34; S.p.hp=S.st.maxhp=99999;"
         "for(const k of ['pilgrim','holycity','sword1','stair1'])if(!S.wps.includes(k))S.wps.push(k);")
CH5 = ['pilgrim', 'sword1', 'sword2', 'holycity', 'stair1', 'stair2', 'bell', 'hall', 'summit1', 'summit2', 'summit3']
# 殺到守住為止（只殺算數的怪）
KILL = ("const kill=n=>{let k=0;for(const m of S.lv.mons.slice()){if(k>=n)break;if(m.hp>0&&!m.summoned&&!m.phantom&&m.faction==='enemy'&&!m.boss){FP.E._damageMon(m,1e7,{quiet:true});k++;}}return k;};")
with sync_playwright() as p:
    b = p.chromium.launch()
    def fresh(extra=''):
        pg = b.new_context(viewport={'width': 400, 'height': 860}).new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://127.0.0.1:{port}/index.html'); pg.evaluate("localStorage.setItem('fp-taphint','1')"); pg.reload(); pg.wait_for_timeout(1500)
        if pg.locator('#noticeModal:not(.hidden)').count(): pg.click('#btnNoticeClose')
        pg.locator('.classcard').nth(0).click(); pg.click('#btnStartGame'); pg.wait_for_timeout(500)
        E = lambda js: pg.evaluate('()=>{const E=FP.E,S=E.state(),D=FP.DATA,T=D.TILE;' + js + '}')
        E(SETUP % extra)
        return pg, errs, E
    pg, errs, E = fresh()
    # 祭壇在哪裡
    check('山門營地有誓言祭壇（站在地板上）', E("const n=D.CAMPS.summit.npcs.find(n=>n.id==='altar');return !!n&&D.CAMPS.summit.map[n.y][n.x]==='.'&&E.npcs().some(n=>n.id==='altar')") is True)
    check('黑帳營地也有誓言祭壇', E("const n=D.CAMPS.blackcamp.npcs.find(n=>n.id==='altar');return !!n&&D.CAMPS.blackcamp.map[n.y][n.x]==='.'") is True)
    r = E("const out={};for(const id of " + str(CH5).replace("'", '"') + "){if(!S.wps.includes(id))S.wps.push(id);E.useWaypoint(id);out[id]=S.lv.shrine&&S.lv.shrine.type;}E.useWaypoint('camp5');return out")
    check('山上每一區都有一座誓言祭壇', all(v == 'oath' for v in r.values()), r)
    check('前幾章沒有誓言祭壇、不能立誓', E("E.useWaypoint('camp4');const a=E.canSwear();E.useWaypoint('camp5');return a") is False)
    # 在營地立誓 → 下一區開始算
    r = E("const a=E.swear('drink');const v=E.vowInfo();const b=E.swear('fall');return [a,v.name,v.area,b,E.vowInfo().id]")
    check('在營地立誓「不飲」；一次只能立一個', r == [True, '不飲', None, False, 'drink'], r)
    r = E("const c0=S.p.corr.v;S.p.belt[0]={uid:9901,kind:'pot',type:'hp',name:'小型生命藥水',ch:'🧪'};S.p.hp=100;FP.E.usePotion(0);S.turnPending&&E.finishTurn();return [!!S.vow, S.p.corr.v-c0]")
    check('營地裡喝藥不算（誓言只在山上的區域算）', r == [True, 0], r)
    r = E("E.useWaypoint('pilgrim');const v=E.vowInfo();const n=S.lv.mons.filter(m=>m.hp>0&&!m.summoned&&m.faction==='enemy').length;return [v.area, v.total===n, v.need===Math.ceil(n*0.7), v.pct]")
    check('進朝聖之路才開始算：清掉七成就守住', r == ['pilgrim', True, True, 0], r)
    pg.click('#btnWait'); pg.wait_for_timeout(500)
    check('狀態列顯示「🛐 誓言：不飲（已清 …%）」', '🛐 誓言：不飲（已清' in pg.inner_text('body'))
    r = E(KILL + "const v=E.vowInfo();kill(v.need-1);const a=[!!S.vow,E.vowInfo().pct>=60];kill(1);return a.concat([!!S.vow,E.vowPick(),E.beats().some(b=>b.k==='vow'&&b.out==='kept'&&b.name==='不飲')])")
    check('清到七成：守住了（跳出三選一、劇情節點）', r == [True, True, False, True, True], r)
    pg.click('#btnWait'); pg.wait_for_timeout(700)
    txt = pg.inner_text('#townModal') if pg.locator('#townModal:not(.hidden)').count() else ''
    check('畫面跳出三選一：經驗、掉寶、淨化', all(k in txt for k in ['經驗', '掉寶', '淨化']), txt[:80])
    pg.screenshot(path=os.path.join(outd, 'ch5_vow_reward.png'))
    xp0 = E("return [S.p.xp,D.xpNeed(S.p.lvl),S.p.lvl]")
    pg.locator('#townModal button', has_text='選這個').first.click(); pg.wait_for_timeout(300)
    xp1 = E("return [S.p.xp,S.p.lvl,E.vowPick()]")
    check('選「經驗」：得到這一級所需經驗的 10%', xp1[2] is False and (xp1[0] - xp0[0] == round(xp0[1] * 0.1) or xp1[1] > xp0[2]), (xp0, xp1))
    # 掉寶、淨化
    r = E(KILL + "S.vowPick=true;E.vowReward('loot');const a=E.vowLoot();E.useWaypoint('holycity');const b=E.vowLoot();E.useWaypoint('pilgrim');return [a,b,E.vowLoot()]")
    check('選「掉寶」：這一區掉寶率 +50%，離開就沒了', r == [True, False, False], r)
    r = E("S.p.corr.v=40;S.vowPick=true;E.vowReward('purify');return S.p.corr.v")
    check('選「淨化」：腐化 −3', r == 37, r)
    # 違背：不飲
    r = E("E.useWaypoint('camp5');S.p.corr.v=10;E.swear('drink');E.useWaypoint('pilgrim');S.p.belt[0]={uid:9902,kind:'pot',type:'hp',name:'小型生命藥水',ch:'🧪'};S.p.hp=100;FP.E.usePotion(0);S.turnPending&&E.finishTurn();"
          "return [!!S.vow, S.p.corr.v, E.beats().some(b=>b.k==='vow'&&b.out==='broke'), FP.Bridge.beatLine(E.beats().find(b=>b.k==='vow'&&b.out==='broke')).includes('又背棄了一次')]")
    check('「不飲」：在山上喝藥＝背棄（腐化 +3、誓言作廢、AI 演「你又背棄了一次」）', r == [False, 13, True, True], r)
    # 不墮
    r = E("E.useWaypoint('camp5');S.p.corr.v=10;E.swear('fall');E.useWaypoint('pilgrim');const c0=S.p.corr.v;FP.E._pay(Object.assign({id:'fireball'},D.SKILLS.fireball));const a=!!S.vow;"
          "FP.E._pay(Object.assign({id:'rot'},D.SKILLS.rot));return [a,!!S.vow,S.p.corr.v-c0>=3]")
    check('「不墮」：一般技能沒事，用了墮落系技能＝背棄', r == [True, False, True], r)
    # 不歸
    r = E("E.useWaypoint('camp5');E.swear('home');E.useWaypoint('pilgrim');E.useWaypoint('holycity');const a=!!S.vow;const c0=S.p.corr.v;E.useWaypoint('camp5');return [a,!!S.vow,S.p.corr.v-c0]")
    check('「不歸」：在山上換區沒事，回營地＝背棄', r == [True, False, 3], r)
    r = E("E.swear('home');E.useWaypoint('pilgrim');const c0=S.p.corr.v;S.dead=true;E.respawn();return [!!S.vow,S.p.corr.v-c0,S.lv.id]")
    check('倒下：誓言作廢，不算背棄（不加腐化）', r == [False, 0, 'camp5'], r)
    # 獨行
    r = E("S.gold=99999;S.allies=[];E.hire('xilo');const a=S.allies.filter(x=>x.mid).length;E.swear('solo');const b=S.allies.filter(x=>x.mid).length;E.useWaypoint('pilgrim');const c=!!S.vow;"
          "E.useWaypoint('holycity');E.useWaypoint('pilgrim');return [a,b,c,!!S.vow]")
    check('「獨行」：立誓時傭兵留在營地，獨自進山沒事', r == [1, 0, True, True], r)
    r = E("S.vow.id='solo';E.useWaypoint('holycity');const m=S.roster.find(x=>x.mid);S.allies.push(m);const c0=S.p.corr.v;E.useWaypoint('pilgrim');return [!!S.vow,S.p.corr.v-c0]")
    check('「獨行」：帶傭兵進山＝背棄', r == [False, 3], r)
    # 山上的祭壇
    r = E("E.useWaypoint('sword1');const sh=S.lv.shrine;S.p.x=sh.x;S.p.y=sh.y;const a=E.canSwear();E.swear('fall');const v=E.vowInfo();return [a, v.area, sh.used, E.canSwear()]")
    check('山上的祭壇：在哪一區立誓就從哪一區算，祭壇只能用一次', r == [True, 'sword1', True, False], r)
    r = E("const v=S.vow;S.vow=null;E.useWaypoint('holycity');const sh=S.lv.shrine;S.p.x=sh.x;S.p.y=sh.y;E.swear('fall');const a=E.vowInfo().area;S.vow=v;return a")
    check('聖騎士全都中立、沒剩幾隻敵人的區域：誓言改從下一區開始算', r is None, r)
    r = E("E.useWaypoint('pilgrim');const v=E.vowInfo();return [v.area, v.kills]")
    check('換到別區：誓言從新的一區重新算', r == ['pilgrim', 0], r)
    # 存檔
    r = E("S.vow.kills=3;const s=E.serialize();E.load(s);const v=E.vowInfo();return [v.id,v.area,v.kills]")
    check('誓言會存檔', r == ['fall', 'pilgrim', 3], r)
    check('沒有頁面錯誤', not errs, errs[:3])
    # 畫面：營地的祭壇、山上的祭壇
    pg, errs, E = fresh()
    E("const n=E.npcs().find(n=>n.id==='altar');S.p.x=n.x;S.p.y=n.y+1;"); pg.click('#btnWait'); pg.wait_for_timeout(300)
    E("S.talk={npc:'altar'}"); pg.click('#btnWait'); pg.wait_for_timeout(500)
    txt = pg.inner_text('#townModal') if pg.locator('#townModal:not(.hidden)').count() else ''
    check('跟營地的誓言祭壇說話：四種誓言可以選', all(k in txt for k in ['不飲', '不墮', '不歸', '獨行']) and '立誓' in txt, txt[:100])
    check('祭壇沒有「跟 AI 交談」', pg.locator('#btnTalkAI:not(.hidden)').count() == 0)
    pg.screenshot(path=os.path.join(outd, 'ch5_vow_altar.png'))
    pg.locator('#townModal button', has_text='立誓').nth(2).click(); pg.wait_for_timeout(300)
    check('按下立誓：誓言是「不歸」，視窗關掉', E("return E.vowInfo()&&E.vowInfo().id") == 'home' and pg.locator('#townModal.hidden').count() == 1)
    E("S.vow=null;E.useWaypoint('pilgrim');const sh=S.lv.shrine;S.p.x=sh.x-1;S.p.y=sh.y;for(const m of S.lv.mons)if(Math.abs(m.x-sh.x)<3&&Math.abs(m.y-sh.y)<3)m.hp=0;S.lv.mons=S.lv.mons.filter(m=>m.hp>0);S.lv.map[sh.x-1+sh.y*S.lv.w]=T.FLOOR;")
    pg.click('#btnWait'); pg.wait_for_timeout(300); pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(900)
    txt = pg.inner_text('#townModal') if pg.locator('#townModal:not(.hidden)').count() else ''
    check('走到山上的祭壇：跳出立誓畫面', '不飲' in txt and '誓言祭壇' in txt, txt[:80])
    pg.screenshot(path=os.path.join(outd, 'ch5_vow_field.png'))
    check('沒有頁面錯誤（畫面）', not errs, errs[:3])
    b.close()
print('ALL OK' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
