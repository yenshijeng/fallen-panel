import sys,os,threading,http.server,socketserver,functools
from playwright.sync_api import sync_playwright
repo=os.path.abspath(sys.argv[1])
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=socketserver.TCPServer(('127.0.0.1',0),functools.partial(Q,directory=repo));port=srv.server_address[1]
threading.Thread(target=srv.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{port}/'; ok=True
def check(n,c):
    global ok; print(('PASS ' if c else 'FAIL ')+n); ok=ok and c
with sync_playwright() as p:
    b=p.chromium.launch()
    for w,h,tag in [(1920,940,'d'),(375,812,'m')]:
        pg=b.new_context(viewport={'width':w,'height':h}).new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.goto(base+'test/host.html?roleId=test-role')
        pg.evaluate("()=>history.replaceState(null,'','/pages/chat/chat?roleId=test-role')")
        # fake platform model chip
        pg.evaluate("()=>{const c=document.createElement('div');c.className='model-chip';c.innerHTML='<span class=\"model-chip-name\">DeepSeek V4 Flash 凌波</span>';document.body.appendChild(c)}")
        pg.evaluate(f"()=>{{window.FP_URL='{base}';var s=document.createElement('script');s.src='{base}loader/loader.js';document.head.appendChild(s)}}")
        pg.wait_for_timeout(2500); f=pg.frames[1]; fr=pg.frame_locator('#fp-root iframe')
        if fr.locator('#noticeModal:not(.hidden)').count(): fr.locator('#btnNoticeClose').click()
        check(tag+' 創角畫面有「回聊天」', fr.locator('#classModal:not(.hidden) #cmChat:visible').count()==1)
        check(tag+' 創角畫面有選模型按鈕，顯示目前模型', 'DeepSeek V4 Flash' in fr.locator('#cmModel').inner_text())
        pg.screenshot(path=f'/home/claude/shots/cm_{tag}.png')
        fr.locator('#cmModel').click(); pg.wait_for_timeout(600)
        check(tag+' 按選模型會打開選模型視窗', fr.locator('.ltm-box').count()==1)
        pg.screenshot(path=f'/home/claude/shots/cm_{tag}_open.png')
        fr.locator('.ltm-x').first.click(); pg.wait_for_timeout(300)
        fr.locator('#cmChat').click(); pg.wait_for_timeout(500)
        vis=pg.evaluate("()=>{const f=document.querySelector('#fp-root iframe');return f&&f.getBoundingClientRect().height>100&&getComputedStyle(f).display!=='none'&&getComputedStyle(document.getElementById('fp-root')).visibility!=='hidden'}")
        check(tag+' 按回聊天會收起面板', not vis)
        check(tag+' 沒有錯誤', not errs); print('  ',errs)
    b.close()
print('ALL PASS' if ok else 'SOME FAILED')
