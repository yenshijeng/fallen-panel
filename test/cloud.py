"""雲端存檔兩台裝置測試（假的 lt-save 伺服器）：python3 -I test/cloud.py <repo> [截圖資料夾]"""
import sys, os, threading, http.server, socketserver, functools, json, time
from urllib.parse import urlparse, parse_qs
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

# ---- 假伺服器：和 lt-save v0.4 一樣的版本號規則 ----
DB = {}
def api(route):
    req = route.request; u = urlparse(req.url); q = {k: v[0] for k, v in parse_qs(u.query).items()}
    H = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*'}
    def out(o, st=200): route.fulfill(status=st, headers=H, content_type='application/json', body=json.dumps(o))
    if req.method == 'OPTIONS': return route.fulfill(status=204, headers=H)
    if u.path.startswith('/v1/rank'): return out({'ok': True, 'n': 1, 'total': 1, 'items': []})
    code = req.headers.get('x-sync-code', '')
    if u.path == '/v1/list':
        return out({'items': [{'key': k[3], 'ver': v['ver'], 'updated': v['updated'], 'size': len(v['data']), 'label': v['label']} for k, v in DB.items() if k[:3] == (code, q['game'], q['role'])]})
    if u.path == '/v1/save' and req.method == 'GET':
        v = DB.get((code, q['game'], q['role'], q['key']))
        return out(v) if v else out({'error': 'not_found'}, 404)
    if u.path == '/v1/save' and req.method == 'POST':
        b = json.loads(req.post_data); k = (code, b['game'], b['role'], b['key']); cur = DB.get(k)
        if cur:
            if cur['ver'] != b['base']: return out({'error': 'conflict', 'remote': {'ver': cur['ver'], 'updated': cur['updated'], 'label': cur['label']}}, 409)
            cur.update(ver=cur['ver'] + 1, updated=int(time.time() * 1000), label=b['label'], data=b['data']); return out({'ver': cur['ver'], 'updated': cur['updated']})
        if b['base'] != 0: return out({'error': 'conflict', 'remote': None}, 409)
        DB[k] = {'ver': 1, 'updated': int(time.time() * 1000), 'label': b['label'], 'data': b['data'], 'mode': ''}; return out({'ver': 1, 'updated': DB[k]['updated']})
    return out({'error': 'bad'}, 400)
def ver(): return next(iter(DB.values()))['ver'] if DB else 0

with sync_playwright() as p:
    b = p.chromium.launch()
    def device(pre_code=None):
        cx = b.new_context(viewport={'width': 400, 'height': 860})
        cx.route('https://lt-save.chicofy.workers.dev/**', api)
        pg = cx.new_page(); pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e)))
        pg.goto(base + 'test/host.html?roleId=test-role')
        if pre_code: pg.evaluate(f"()=>localStorage.setItem('isk.cloud.code','{pre_code}')")
        return pg
    def boot(pg):
        pg.evaluate(f"()=>{{window.FP_URL='{base}';var s=document.createElement('script');s.src='{base}loader/loader.js';document.head.appendChild(s)}}")
        pg.wait_for_timeout(1500)
        f = pg.frames[1]; f.evaluate("()=>{window.FP_CLOUD_DELAY=300}")
        fr = pg.frame_locator('#fp-root iframe')
        if fr.locator('#noticeModal:not(.hidden)').count(): fr.locator('#btnNoticeClose').click()
        return f, fr
    def reopen(pg):
        cx = pg.context; pg.close(); n = cx.new_page(); n.errs = pg.errs; n.on('pageerror', lambda e: n.errs.append(str(e)))
        n.goto(base + 'test/host.html?roleId=test-role'); f, fr = boot(n); return n, f, fr
    def walk(f, n):
        for i in range(n):
            f.evaluate("k=>document.dispatchEvent(new KeyboardEvent('keydown',{code:k,key:k}))", 'ArrowRight' if i % 2 == 0 else 'ArrowLeft'); f.wait_for_timeout(250)

    # ---- 裝置 A：開新角色、開啟雲端、上傳 ----
    A = device(); cxA = A.context; fA, frA = boot(A)
    frA.locator('.classcard').nth(1).click(); frA.locator('#idName').fill('薇拉'); frA.locator('#btnStartGame').click(); A.wait_for_timeout(400)
    frA.locator('#btnSave').click(); frA.locator('#clOn').click(); A.wait_for_timeout(1200)
    code = fA.evaluate("()=>FP.Cloud.code()")
    check('A 開啟雲端，拿到同步碼', len(code) == 16 and code in frA.locator('#cloudBox').inner_text().replace('-', ''))
    check('同步碼備份到 LunaTalk 頁面', A.evaluate("()=>localStorage.getItem('fp.cloud.code')") == code)
    check('開啟後自動上傳第一份', ver() == 1 and fA.evaluate("()=>FP.Cloud.st") == 'ok')
    A.screenshot(path=os.path.join(outd, 'cl_save.png'))
    frA.locator('[data-close=saveModal]').click()
    walk(fA, 4); A.wait_for_timeout(1500)
    check('A 走動存檔後自動上傳', ver() == 2 and frA.locator('#clGlyph').inner_text() == '✓')
    # 一直在玩：停手才上傳的話會一直等；最久等待時間到就要上傳
    fA.evaluate("()=>{window.FP_CLOUD_DELAY=5000;window.FP_CLOUD_MAXWAIT=1500}"); v0 = ver()
    walk(fA, 12)
    check('一直走動時，最久等待時間到也會上傳', ver() > v0)
    # 離開頁面：送出準備好的那份（就算落後一兩步）
    A.wait_for_timeout(5500); fA.evaluate("()=>{window.FP_CLOUD_DELAY=60000;window.FP_CLOUD_MAXWAIT=60000}"); v1 = ver()
    walk(fA, 2); A.wait_for_timeout(3500); walk(fA, 1)
    fA.evaluate("()=>window.dispatchEvent(new Event('pagehide'))"); A.wait_for_timeout(800)
    check('離開頁面時立刻送出', ver() > v1)
    fA.evaluate("()=>{window.FP_CLOUD_DELAY=300;window.FP_CLOUD_MAXWAIT=60000}"); walk(fA, 1)
    A.wait_for_timeout(1500); turnA = fA.evaluate("()=>FP.E.state().turn"); vA = ver()
    errA = A.errs; A.close()   # 換到另一台：這台關掉

    # ---- 裝置 B：沒有存檔、頁面上有別張卡的同步碼 → 問要不要載入 ----
    B = device(code); fB, frB = boot(B); B.wait_for_timeout(1200)
    check('B 沿用別張卡的同步碼', fB.evaluate("()=>FP.Cloud.code()") == code)
    check('B 跳出「雲端有這張卡的進度」', frB.locator('#clModal:not(.hidden)').count() == 1 and '薇拉' in frB.locator('#clBody').inner_text())
    B.screenshot(path=os.path.join(outd, 'cl_offer.png'))
    frB.locator('#clLoadIt').click(); B.wait_for_timeout(800)
    sB = fB.evaluate("()=>[FP.E.snapshot().name,FP.E.state().turn,document.getElementById('classModal').classList.contains('hidden')]")
    check('B 載入雲端進度（名字、回合一致，選職業畫面關掉）', sB == ['薇拉', turnA, True])
    check('B 載入後存檔沒被標成改過', not fB.evaluate("()=>!!FP.E.state().p.tamp"))
    walk(fB, 6); B.wait_for_timeout(3000)
    check('B 玩過後上傳（版本變新、狀態已同步）', ver() > vA and fB.evaluate("()=>FP.Cloud.st") == 'ok')
    turnB = fB.evaluate("()=>FP.E.state().turn"); vB = ver()
    B, fB, frB = (lambda: None, None, None) if False else (B, fB, frB)
    cxB = B.context; errB = B.errs; B.close()

    # ---- 回到 A：雲端是 B 後來玩的 → 並排比較 → 用雲端的 ----
    A = cxA.new_page(); A.errs = errA; A.on('pageerror', lambda e: A.errs.append(str(e))); A.goto(base + 'test/host.html?roleId=test-role'); fA, frA = boot(A); A.wait_for_timeout(1500)
    check('A 重開後跳出比較', frA.locator('#clModal:not(.hidden)').count() == 1 and frA.locator('.cl-tb').count() == 1)
    check('比較表標出雲端較新', '較新' in frA.locator('.cl-tb th').nth(1).inner_text())
    A.screenshot(path=os.path.join(outd, 'cl_conflict.png'))
    frA.locator('#clUseCl').click(); A.wait_for_timeout(800)
    check('A 用雲端的進度（回合跟 B 一樣）', fA.evaluate("()=>FP.E.state().turn") == turnB and frA.locator('#clModal.hidden').count() == 1)
    walk(fA, 2); A.wait_for_timeout(3000)
    check('A 接著玩、上傳', ver() > vB); vA2 = ver(); A.close()

    # ---- B 重開：雲端是 A 的 → 這次選「用這台的」覆蓋雲端 ----
    B = cxB.new_page(); B.errs = errB; B.on('pageerror', lambda e: B.errs.append(str(e))); B.goto(base + 'test/host.html?roleId=test-role'); fB, frB = boot(B); B.wait_for_timeout(1500)
    check('B 重開後跳出比較', frB.locator('#clModal:not(.hidden)').count() == 1)
    frB.locator('#clUseMe').click(); B.wait_for_timeout(1000)
    check('B 用這台的覆蓋雲端（版本變新、狀態已同步、回合是 B 的）', ver() > vA2 and fB.evaluate("()=>FP.Cloud.st") == 'ok' and fB.evaluate("()=>FP.E.state().turn") == turnB)
    B.wait_for_timeout(3000); v5 = ver()

    # ---- 裝置 C：全新手機，頁面上也沒有同步碼 → 在選職業畫面輸入同步碼 ----
    C = device(); fC, frC = boot(C); C.wait_for_timeout(800)
    check('C 選職業畫面有輸入同步碼的地方', frC.locator('#classModal:not(.hidden) #clFind:not(.hidden)').count() == 1)
    frC.locator('#clFindIn').fill('ABCD-EFGH-JKLM-NPQR'); frC.locator('#clFindGo').click(); C.wait_for_timeout(800)
    check('C 打錯同步碼：說雲端沒有這張卡的存檔', '沒有這張卡' in frC.locator('#clFindMsg').inner_text())
    frC.locator('#clFindIn').fill(code[:4] + ' ' + code[4:]); frC.locator('#clFindGo').click(); C.wait_for_timeout(800)
    C.screenshot(path=os.path.join(outd, 'cl_find.png'))
    check('C 輸入正確同步碼：跳出要不要載入', frC.locator('#clModal:not(.hidden)').count() == 1)
    frC.locator('#clLoadIt').click(); C.wait_for_timeout(800)
    check('C 載入後進到遊戲（回合是 B 的）', fC.evaluate("()=>FP.E.state().turn") == turnB and frC.locator('#classModal.hidden').count() == 1)
    check('C 的同步碼也存到頁面', C.evaluate("()=>localStorage.getItem('fp.cloud.code')") == code)
    C.close()

    # ---- 沒變動就不重複上傳；移除同步碼 ----
    B, fB, frB = reopen(B); B.wait_for_timeout(2500)
    check('沒有新進度就不跳比較', frB.locator('#clModal.hidden').count() == 1 and fB.evaluate("()=>FP.Cloud.st") in ('ok', '')); print('    ver', v5, '→', ver())
    frB.locator('#btnSave').click(); frB.locator('#clOff').click(); frB.locator('#clOff').click(); B.wait_for_timeout(300)
    check('移除同步碼（面板與頁面都清掉）', fB.evaluate("()=>FP.Cloud.code()") == '' and B.evaluate("()=>localStorage.getItem('fp.cloud.code')") is None and frB.locator('#clOn').count() == 1)
    check('沒有錯誤', not A.errs and not B.errs); print('   ', A.errs, B.errs)
    b.close()
print('ALL PASS' if ok else 'SOME FAILED')
