"""私下相處測試：python3 -I test/private.py <repo> [截圖資料夾]"""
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
    pg.goto(base + 'test/host.html?roleId=test-role')
    pg.evaluate(f"()=>{{window.FP_URL='{base}';var s=document.createElement('script');s.src='{base}loader/loader.js';document.head.appendChild(s)}}")
    pg.wait_for_timeout(3000); fr = pg.frame_locator('#fp-root iframe'); f = pg.frames[1]
    if fr.locator('#noticeModal:not(.hidden)').count(): fr.locator('#btnNoticeClose').click()
    fr.locator('.classcard').nth(0).click(); fr.locator('#btnStartGame').click(); pg.wait_for_timeout(400)
    key = lambda k: f.evaluate("k=>document.dispatchEvent(new KeyboardEvent('keydown',{code:k,key:k}))", k)
    # 1) 撞伊蘿絲 → 有「私下相處」
    f.evaluate("()=>{const S=FP.E.state();S.p.x=6;S.p.y=8;}"); key('ArrowLeft'); pg.wait_for_timeout(600)
    check('伊蘿絲有「私下相處」', fr.locator('#btnPrivate:not(.hidden)').count() == 1)
    fr.locator('#btnPrivate').click(); pg.wait_for_timeout(300)
    check('列出哨站的三個私人地點', fr.locator('#townBody .irow').count() == 3 and '你的帳篷' in fr.locator('#townBody').inner_text())
    pg.screenshot(path=os.path.join(outd, 'priv_places.png'))
    fr.locator('#townBody .irow').nth(0).locator('button').click(); pg.wait_for_timeout(300)
    check('劇情頁顯示邀請對象與地點', '邀請' in fr.locator('#storyNpc').inner_text() and '你的帳篷' in fr.locator('#storyNpc').inner_text())
    fr.locator('#btnStorySend').click(); pg.wait_for_timeout(2500)
    sent = pg.evaluate('window.SENT') or []
    last = sent[-1] if sent else ''
    check('送出的訊息帶私下相處與地點', '【私下相處：伊蘿絲修女】' in last and '「你的帳篷」' in last and '"private":{"place":"你的帳篷"' in last)
    print('   ', last[-160:].replace('\n', ' | '))
    # 2) 赫德老爹沒有私下相處
    pg.evaluate("()=>{window.SENT=[]}")
    if fr.locator('#storyModal:not(.hidden) #btnStoryClose').count(): fr.locator('#btnStoryClose').click(); pg.wait_for_timeout(200)
    f.evaluate("()=>{FP.Bridge.busy=false;const S=FP.E.state();S.p.x=4;S.p.y=5;}"); key('ArrowLeft'); pg.wait_for_timeout(600)
    check('赫德老爹沒有私下相處', fr.locator('#townModal:not(.hidden)').count() == 1 and fr.locator('#btnPrivate.hidden').count() == 1)
    fr.locator('#btnLeaveTown').click(); pg.wait_for_timeout(200)
    # 3) 營地裡點自己帶的傭兵（希蘿）→ 可以私下相處；走路路過傭兵不會跳對話
    f.evaluate("""()=>{const S=FP.E.state();S.gold=9999;FP.E.hireMerc&&FP.E.hireMerc('xilo');}""")
    has = f.evaluate("()=>FP.E.state().allies.some(a=>a.mid==='xilo')")
    if not has:
        f.evaluate("""()=>{const E=FP.E,S=E.state();const md=FP.DATA.MERCS.xilo;E.addToRoster({name:md.name,mid:'xilo',lvl:1,hp:40,maxhp:40,dmg:[2,5],def:8,range:5,x:S.p.x,y:S.p.y});E.deploy(S.roster[S.roster.length-1].uid);}""")
    f.evaluate("()=>{const S=FP.E.state(),a=S.allies.find(a=>a.mid==='xilo');S.p.x=12;S.p.y=12;a.x=13;a.y=12;}")
    key('ArrowRight'); pg.wait_for_timeout(500)
    check('用方向鍵撞傭兵只換位置、不跳對話', fr.locator('#townModal.hidden').count() == 1 and f.evaluate("()=>FP.E.state().p.x") == 13)
    f.evaluate("()=>{const S=FP.E.state(),a=S.allies.find(a=>a.mid==='xilo');S.p.x=12;S.p.y=12;a.x=13;a.y=12;FP.UI&&0}")
    # 點傭兵本人
    f.evaluate("()=>{document.dispatchEvent(new Event('fp-redraw'))}")
    key('Period'); pg.wait_for_timeout(400)   # 過一回合讓畫面更新位置
    f.evaluate("()=>{const S=FP.E.state(),a=S.allies.find(a=>a.mid==='xilo');S.p.x=12;S.p.y=12;a.x=13;a.y=12;}")
    r = f.evaluate("()=>FP.E.move(1,0,true)")
    f.evaluate("()=>{}")
    check('點傭兵本人會開對話', r == 'talk' and f.evaluate("()=>!!FP.E.state().talk && FP.E.state().talk.merc==='xilo'"))
    check('希蘿可以私下相處', f.evaluate("()=>FP.E.canPrivate('xilo')") and not f.evaluate("()=>FP.E.canPrivate('tiee')"))
    check('沒有錯誤', not errs); print('   ', errs)
    b.close()
print('ALL PASS' if ok else 'SOME FAILED')
