import sys,os,threading,http.server,socketserver,functools
from playwright.sync_api import sync_playwright
repo=os.path.abspath(sys.argv[1])
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=socketserver.TCPServer(('127.0.0.1',0),functools.partial(Q,directory=repo));port=srv.server_address[1]
threading.Thread(target=srv.serve_forever,daemon=True).start()
ok=True
def check(n,c):
    global ok; print(('PASS ' if c else 'FAIL ')+n); ok=ok and c
with sync_playwright() as p:
    b=p.chromium.launch(); cx=b.new_context(viewport={'width':375,'height':812})
    pg=cx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(f'http://127.0.0.1:{port}/index.html');pg.wait_for_timeout(1200)
    pg.click('#btnNoticeClose');pg.click('.classcard');pg.click('#btnStartGame');pg.wait_for_timeout(600)
    walk=lambda n:[ (pg.keyboard.press('ArrowRight' if i%2==0 else 'ArrowLeft'), pg.wait_for_timeout(200)) for i in range(n)]
    # 1) connection dropped once (like Safari after background): must reconnect silently
    pg.evaluate("""()=>{const o=IDBDatabase.prototype.transaction;window.__fail=1;
      IDBDatabase.prototype.transaction=function(...a){if(window.__fail>0&&a[1]==='readwrite'){window.__fail--;throw new DOMException('Connection to Indexed Database server lost. Refresh the page to try again','UnknownError')}return o.apply(this,a)}}""")
    walk(3); pg.wait_for_timeout(500)
    check('連線斷一次：自動重連，不跳提示', pg.locator('#saveErr.hidden').count()==1)
    # 2) keeps failing: banner with reason
    pg.evaluate("()=>{window.__fail=99}"); walk(2); pg.wait_for_timeout(500)
    t=pg.locator('#saveErr').inner_text()
    check('一直失敗：跳提示並寫出原因', pg.locator('#saveErr:not(.hidden)').count()==1 and 'Connection' in t)
    pg.screenshot(path='/home/claude/shots/saveerr.png')
    # 3) recovers: next save hides banner, and progress really saved
    pg.evaluate("()=>{window.__fail=0}"); walk(2); pg.wait_for_timeout(600)
    check('恢復後提示自動收起', pg.locator('#saveErr.hidden').count()==1)
    turn=pg.evaluate("()=>FP.E.state().turn")
    pg.reload(); pg.wait_for_timeout(1500)
    check('重新整理後進度還在（回合一樣）', pg.evaluate("()=>FP.E.state()&&FP.E.state().turn")==turn)
    check('沒有錯誤', not errs); print(errs)
    b.close()
print('ALL PASS' if ok else 'SOME FAILED')
