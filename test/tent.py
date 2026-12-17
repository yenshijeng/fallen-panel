"""點帳篷邀人測試：python3 -I test/tent.py <repo> [截圖資料夾]"""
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
    fr.locator('.classcard').nth(0).click(); fr.locator('#btnStartGame').click(); pg.wait_for_timeout(500)
    if fr.locator('#storyModal:not(.hidden) #btnStoryClose').count(): fr.locator('#btnStoryClose').click(); pg.wait_for_timeout(200)
    check('地圖上有兩個「帳篷」標示', fr.locator('.tentfx').count() == 2)
    check('零星的雜物格不算帳篷', not f.evaluate("()=>FP.E.isTent(4,8)") and f.evaluate("()=>FP.E.isTent(6,2)") and f.evaluate("()=>FP.E.isTent(17,3)"))
    def tap(x, y):
        f.evaluate(f"()=>{{const r=document.getElementById('world').getBoundingClientRect(),cs=r.width/FP.E.state().lv.w;document.getElementById('view').dispatchEvent(new MouseEvent('click',{{bubbles:true,clientX:r.left+({x}+.5)*cs,clientY:r.top+({y}+.5)*cs}}))}}")
    f.evaluate("()=>{const S=FP.E.state();S.p.x=7;S.p.y=5;FP.E.wait();FP.E.finishTurn()}"); pg.wait_for_timeout(500)
    tap(6, 3); pg.wait_for_timeout(500)
    body = fr.locator('#townBody').inner_text() if fr.locator('#townModal:not(.hidden)').count() else ''
    check('點帳篷跳出「邀誰到帳篷裡」', '邀誰到帳篷裡' in body)
    check('列出營地裡能邀的人（不含赫德）', '伊蘿絲修女' in body and '蕾雅娜' in body and '赫德' not in body)
    check('人沒有移動', f.evaluate("()=>[FP.E.state().p.x,FP.E.state().p.y]") == [7, 5])
    pg.screenshot(path=os.path.join(outd, 'tent_menu.png'))
    rows = fr.locator('#townBody .irow')
    idx = [i for i in range(rows.count()) if '伊蘿絲' in rows.nth(i).inner_text()][0]
    rows.nth(idx).locator('button').nth(0).click(); pg.wait_for_timeout(300)
    check('劇情頁顯示邀請伊蘿絲到你的帳篷', '你的帳篷' in fr.locator('#storyNpc').inner_text())
    fr.locator('#btnStorySend').click(); pg.wait_for_timeout(2500)
    sent = pg.evaluate('window.SENT') or []; last = sent[-1] if sent else ''
    check('送出的訊息帶私下相處與地點', '【私下相處：伊蘿絲修女】' in last and '「你的帳篷」' in last)
    # 對方的帳篷
    pg.evaluate("()=>{window.SENT=[]}"); f.evaluate("()=>{FP.Bridge.busy=false}")
    if fr.locator('#storyModal:not(.hidden) #btnStoryClose').count(): fr.locator('#btnStoryClose').click(); pg.wait_for_timeout(200)
    tap(17, 3); pg.wait_for_timeout(500)
    rows = fr.locator('#townBody .irow')
    idx = [i for i in range(rows.count()) if '蕾雅娜' in rows.nth(i).inner_text()][0]
    rows.nth(idx).locator('button').nth(1).click(); pg.wait_for_timeout(300)
    check('也能選「對方的帳篷」', '對方的帳篷' in fr.locator('#storyNpc').inner_text())
    check('沒有錯誤', not errs); print('   ', errs)
    b.close()
print('ALL PASS' if ok else 'SOME FAILED')
