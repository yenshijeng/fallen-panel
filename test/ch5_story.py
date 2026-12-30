"""第 5 章劇情、抉擇與結局測試（M12-7）：python3 -I test/ch5_story.py <repo> [截圖資料夾]"""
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
         "ch4_start:1,dead_mirror:1,c12_done:1,lake_marin:1,lake_kald:1,lake_leia:1,lake_iris:1,lake_rosa:1,%s};"
         "S.wps=['camp','camp2','camp3','camp4']; S.lv.id!=='camp4'&&E.useWaypoint('camp4'); E.goSummit(); FP.E._setLevel(36); S.p.hp=S.st.maxhp;"
         "for(const k of ['pilgrim','holycity','bell','hall','summit3','sword2'])if(!S.wps.includes(k))S.wps.push(k);")
# 走到某區的事件點，回傳看得到的選項旗標
H = ("const at=id=>{E.useWaypoint(id);const ev=S.lv.event;if(!ev)return null;S.p.x=ev.x;S.p.y=ev.y;return ev.id;};"
     "const opts=()=>{const ev=E.eventHere();return ev?E.eventOptions(ev.id).map(x=>x.o.fx.flag):null;};"
     "const pick=f=>{const ev=E.eventHere();const o=E.eventOptions(ev.id).find(x=>x.o.fx.flag===f);return E.chooseEvent(o.i);};")
with sync_playwright() as p:
    b = p.chromium.launch()
    def fresh(extra='c12_break:1', cls=0):
        pg = b.new_context(viewport={'width': 400, 'height': 860}).new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://127.0.0.1:{port}/index.html'); pg.evaluate("localStorage.setItem('fp-taphint','1')"); pg.reload(); pg.wait_for_timeout(1500)
        if pg.locator('#noticeModal:not(.hidden)').count(): pg.click('#btnNoticeClose')
        pg.locator('.classcard').nth(cls).click(); pg.click('#btnStartGame'); pg.wait_for_timeout(500)
        E = lambda js: pg.evaluate('()=>{const E=FP.E,S=E.state(),D=FP.DATA,T=D.TILE;' + H + js + '}')
        E(SETUP % extra)
        return pg, errs, E
    pg, errs, E = fresh()
    r = E("return ['pilgrim','holycity','bell','hall'].map(at)")
    check('事件點：朝聖之路、白燭聖城（抉擇一）、鐘樓（抉擇二）、七聖者之廳', r == ['note_pilgrim', 'c13', 'c14', 'saint7'], r)
    r = E("at('pilgrim');pick('note_pilgrim');return [!!S.flags.note_pilgrim, E.snapshot().done.some(t=>t.includes('沒走到山頂'))]")
    check('朝聖之路：沒走到山頂的人（劇情旗標、交給 AI 的狀態）', r == [True, True], r)
    # ---------- 抉擇一：認罪 ----------
    r = E("at('holycity');return opts()")
    check('抉擇一三個選項：認罪、決鬥、撕掉判決書', r == ['c13_confess', 'c13_duel', 'c13_tear'], r)
    r = E("S.p.corr.v=30;const t0=E.holyTier(),hp0=S.st.maxhp;pick('c13_confess');return [S.p.corr.v,Math.round(100*S.st.maxhp/hp0),E.holyTier()-t0,!!S.flags.hanyi_join,!!S.flags.c13_done]")
    check('認罪：腐化 −10、生命上限 −5%、聖騎士再友善一階、寒衣加入', r[0] == 20 and r[1] == 95 and r[2] == 1 and r[3] and r[4], r)
    r = E("E.useWaypoint('camp5');return E.npcs().some(n=>n.id==='hanyi')")
    check('寒衣出現在山門營地', r is True)
    check('委託頁：抉擇一打勾', E("return D.QUEST.ch5.length===9&&D.QUEST.side5.length===2&&!!S.flags[D.QUEST.ch5[2].flag]") is True)
    # ---------- 抉擇一：決鬥 ----------
    pg, errs2, E = fresh()
    r = E("at('holycity');const n0=S.lv.mons.length;pick('c13_duel');const d=S.lv.mons.filter(m=>m.duel);return [d.length,d.every(m=>m.elite&&m.faction==='enemy'&&m.type==='paladin')]")
    check('決鬥：當場出現 4 個精英聖騎士', r == [4, True], r)
    r = E("S.p.corr.v=30;E._cityFaction();const t0=E.holyTier();S.lv.items=[];const d=S.lv.mons.filter(m=>m.duel);d.slice(0,3).forEach(m=>FP.E._damageMon(m,1e9,{quiet:true}));const mid=!!S.flags.c13_duel_win;FP.E._damageMon(d[3],1e9,{quiet:true});"
          "const u=S.lv.items.filter(i=>i.kind==='gear'&&i.item.uniq).map(i=>D.UNIQUES.find(x=>x.id===i.item.uniq));return [mid,!!S.flags.c13_duel_win,E.holyTier()-t0,u.some(x=>D.BASES[x.base].tier===5),E.beats().some(b=>b.k==='duel')]")
    check('打贏決鬥：無罪、聖騎士再友善一階、一件總院暗金、劇情節點', r == [False, True, 1, True, True], r)
    check('（決鬥）沒有頁面錯誤', not errs2, errs2[:3])
    # ---------- 抉擇一：撕掉判決書、取代路線 ----------
    pg, errs3, E = fresh()
    r = E("at('holycity');S.p.corr.v=0;pick('c13_tear');E._cityFaction();const L=S.lv.mons.filter(m=>m.holyf&&!m.duel);return [S.p.corr.v,E.holyTier(),L.every(m=>m.faction==='enemy'),E.holyMul()]")
    check('撕掉判決書：腐化 +6、聖城全城敵對、聖光傷害 ×1.5', r == [6, 0, True, 1.5], r)
    pg, errs4, E = fresh('ch4_warden:1')
    r = E("at('holycity');return opts()")
    check('取代路線：直接判有罪，只能決鬥或撕掉判決書', r == ['c13_duel', 'c13_tear'], r)
    # ---------- 抉擇二 ----------
    pg, errs5, E = fresh()
    r = E("at('bell');const o=opts();const s0=S.p.skillPts;pick('c14_ring');return [o,S.p.skillPts-s0,!!S.flags.c14_ring]")
    check('抉擇二：敲鐘 +1 技能點（大誓約少一個影子，見首領測試）', r == [['c14_ring', 'c14_silence', 'c14_abyss'], 1, True], r)
    pg, _, E = fresh()
    r = E("at('bell');const a=S.p.attrPts;pick('c14_silence');return S.p.attrPts-a")
    check('讓鐘沉默：屬性點 +5', r == 5, r)
    pg, _, E = fresh()
    r = E("at('bell');S.p.corr.v=0;const s=S.p.skillPts;pick('c14_abyss');return [S.p.corr.v,S.p.skillPts-s]")
    check('把鐘聲交給深淵：腐化 +8、技能點 +1', r == [8, 1], r)
    # ---------- 第七位聖者（職業個人線）----------
    for cls, frag in [(0, '那扇門'), (1, '灰燼之火'), (2, '灰羽')]:
        pg, _, E = fresh('c12_break:1', cls)
        r = E("at('hall');const t=E.eventText('saint7');pick('saint7_met');const b=E.beats().find(b=>b.k==='event'&&b.id==='saint7');return [t,b&&b.see,!!S.flags.saint7_met]")
        check(f'第七位聖者：{["騎士","術士","獵人"][cls]}看到自己的「{frag}」，AI 也拿到這一條', frag in r[0] and frag in r[1] and r[2], r[0][:40])
    # ---------- 抉擇三：結局的條件 ----------
    def ending_opts(extra, corr):
        pg, _, E = fresh(extra)
        return E(f"E.useWaypoint('summit3');const B=S.lv.mons.find(m=>m.type==='oath');S.p.corr.v={corr};FP.E._damageMon(B,1e9,{{quiet:true}});const ev=S.lv.event;S.p.x=ev.x;S.p.y=ev.y;return [ev.id,opts()]")
    r = ending_opts('c12_break:1', 0)
    check('大誓約倒下後出現抉擇三；乾淨的人：立下新的誓約、打破大誓約', r == ['c15', ['c15_oath', 'c15_break']], r)
    r = ending_opts('c12_free:1,lanxi_free:1', 0)
    check('帶蘭希離開的人：多一條「一起立誓」', r[1] == ['c15_oath', 'c15_break', 'c15_together'], r)
    r = ending_opts('c12_accept:1', 80)
    check('墮落的人：打破大誓約、成為深淵之主', r[1] == ['c15_break', 'c15_abyss'], r)
    r = ending_opts('ch4_warden:1', 10)
    check('走過取代路線、腐化不高：也能成為深淵之主', r[1] == ['c15_oath', 'c15_break', 'c15_abyss'], r)
    # ---------- 結局畫面 ----------
    pg, errs6, E = fresh('c12_free:1,lanxi_free:1')
    E("E.useWaypoint('summit3');const B=S.lv.mons.find(m=>m.type==='oath');FP.E._damageMon(B,1e9,{quiet:true});const ev=S.lv.event;S.p.x=ev.x;S.p.y=ev.y;")
    pg.click('#btnWait'); pg.wait_for_timeout(900)
    check('走到祭壇：跳出抉擇三', pg.locator('#eventModal:not(.hidden)').count() == 1 and '下一個三百年' in pg.inner_text('#eventModal'))
    pg.locator('#eventOpts button', has_text='一起立誓').click(); pg.wait_for_timeout(600)
    check('選完跳出結局畫面', pg.locator('#endingModal:not(.hidden)').count() == 1)
    txt = pg.inner_text('#endingModal')
    check('結局畫面：結局名稱、結局文字、這一路的紀錄', all(k in txt for k in ['眾人的誓言', '蘭希', '腐化最深到', '第 4 章', '帶蘭希離開', '回合']), txt[:120])
    pg.screenshot(path=os.path.join(outd, 'ch5_ending.png'))
    r = E("return [S.flags.ending,!!S.flags.c15_done,E.beats().some(b=>b.k==='ending'&&b.name==='眾人的誓言'),FP.Rank.info().deepName]")
    check('結局旗標、劇情節點、排行榜記「全破：眾人的誓言」', r == ['c15_together', True, True, '全破：眾人的誓言'], r)
    r = E("const s=E.serialize();E.load(s);return E.endPending()")
    check('結局畫面還沒關：讀檔後會再跳出來', r is True)
    pg.click('#btnEndGo'); pg.wait_for_timeout(300)
    check('按「繼續遊戲」：關掉結局畫面，可以繼續玩', pg.locator('#endingModal.hidden').count() == 1 and E("return E.endPending()") is False)
    r = E("E.useWaypoint('camp5');E.requestAfter();const b=E.beats().find(b=>b.k==='after');return [b.ending,b.who.includes('赫德老爹'),b.who.includes('蘭希'),FP.Bridge.beatLine(b).includes('後日談')]")
    check('後日談：請 AI 為營地裡還在的同伴各演一段', r == ['眾人的誓言', True, True, True], r)
    check('（結局）沒有頁面錯誤', not errs6, errs6[:3])
    # 結局 ①②：AI 停在主角開口前
    pg, errs7, E = fresh()
    r = E("E.useWaypoint('summit3');const B=S.lv.mons.find(m=>m.type==='oath');FP.E._damageMon(B,1e9,{quiet:true});const ev=S.lv.event;S.p.x=ev.x;S.p.y=ev.y;pick('c15_oath');"
          "const e=E.beats().find(b=>b.k==='event'&&b.id==='c15'),f=E.beats().find(b=>b.k==='ending');return [FP.Bridge.beatLine(e).includes('開口之前停下'),f.speak,FP.Bridge.beatLine(f).includes('等玩家說出'),E.endingInfo().name]")
    check('結局「第八位聖者」：AI 演到主角開口前停下，等玩家說那一句誓言', r == [True, True, True, '第八位聖者'], r)
    check('沒有頁面錯誤', not errs and not errs7, (errs + errs7)[:3])
    b.close()
print('ALL OK' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
