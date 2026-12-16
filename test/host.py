"""載入器＋假聊天頁整合測試：python3 -I test/host.py <repo> [截圖資料夾]"""
import sys, os, threading, http.server, socketserver, functools, json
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
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 400, 'height': 860}, device_scale_factor=2).new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(base + 'test/host.html?roleId=test-role')
    pg.evaluate(f"()=>{{window.FP_URL='{base}';var s=document.createElement('script');s.src='{base}loader/loader.js';document.head.appendChild(s)}}")
    pg.wait_for_timeout(1500)
    fr = pg.frame_locator('#fp-root iframe')
    check('面板 iframe 載入', pg.locator('#fp-root iframe').count() == 1)
    pg.wait_for_timeout(500)
    check('公告第一次自動跳出', fr.locator('#noticeModal:not(.hidden)').count() == 1 and '第 1 章' in fr.locator('#noticeList').inner_text())
    pg.screenshot(path=os.path.join(outd, 'm7_notice.png'))
    fr.locator('#btnNoticeClose').click(); pg.wait_for_timeout(200)
    check('看過後紅點消失', fr.locator('#noticeModal.hidden').count() == 1 and fr.locator('#noticeDot.hidden').count() == 1)
    fr.locator('.classcard').nth(0).click(); fr.locator('#idName').fill('莉茵'); fr.locator('input[name=idSex][value=女]').check(); fr.locator('#btnStartGame').click(); pg.wait_for_timeout(400)
    check('劇情列顯示', fr.locator('#embedBar:not(.hidden)').count() == 1)
    # 撞伊蘿絲 → 交談
    f = pg.frames[1]
    f.evaluate("()=>{const S=FP.E.state();S.p.x=6;S.p.y=8;}")
    f.evaluate("()=>{document.dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowLeft',key:'ArrowLeft'}))}"); pg.wait_for_timeout(700)
    check('交談鈕出現', fr.locator('#btnTalkAI:not(.hidden)').count() == 1)
    fr.locator('#btnTalkAI').click(); pg.wait_for_timeout(300)
    fr.locator('#storyIn').fill('妳還好嗎？')
    fr.locator('#btnStorySend').click(); pg.wait_for_timeout(2500)
    sent = pg.evaluate('window.SENT')
    check('送出一則', len(sent) == 1)
    print('   ', sent[0][:160].replace('\n',' | '))
    check('含交談與狀態區塊（狀態在前、行動在後、帶名字性別）', '"name":"莉茵","sex":"女"' in sent[0] and sent[0].rstrip().endswith('【交談：伊蘿絲修女】妳還好嗎？') and sent[0].startswith('[[FP]]') and '[[FP]]' in sent[0] and '"area":"灰燼哨站"' in sent[0])
    check('劇情頁讀到 AI 回覆', fr.locator('.st-a').count() >= 1 and '伊蘿絲' in fr.locator('#storyList').inner_text())
    pg.screenshot(path=os.path.join(outd, 'm5_story.png'))
    # 選項鈕
    fr.locator('.st-btn').nth(0).click(); pg.wait_for_timeout(2500)
    sent = pg.evaluate('window.SENT')
    check('AI 選項鈕送出（數字選項轉按鈕）', len(sent) == 2 and sent[1].rstrip().endswith('坐到她身邊'))
    # 劇情節點：進荒原
    fr.locator('#btnStoryClose').click()
    f.evaluate("()=>{const S=FP.E.state();S.p.x=S.lv.down.x;S.p.y=S.lv.down.y;FP.E.useStairs();}"); pg.wait_for_timeout(300)
    f.evaluate("()=>{document.dispatchEvent(new KeyboardEvent('keydown',{code:'Space',key:' '}))}"); pg.wait_for_timeout(500)
    check('待播徽章', '1' in fr.locator('#beatN').inner_text())
    # 原生聊天自己打字 → beforeSend 附上
    pg.wait_for_timeout(1700)
    pg.evaluate("()=>{document.querySelector('textarea').value='我四處看看';document.querySelector('[data-lt=send]').click()}"); pg.wait_for_timeout(1500)
    sent = pg.evaluate('window.SENT')
    check('原生聊天附上狀態與待播劇情', len(sent) == 3 and sent[2].rstrip().endswith('【劇情】第一次踏入荒原。\n我四處看看') and sent[2].startswith('[[FP]]'))
    pg.wait_for_timeout(1200)
    check('待播清空', fr.locator('#beatN').inner_text().strip() == '')
    # 回聊天 → 浮動鈕
    fr.locator('#btnChat').click(); pg.wait_for_timeout(300)
    check('縮成浮動鈕', pg.locator('#fp-root.fp-min .fp-fab').is_visible())
    pg.locator('.fp-fab').click(); pg.wait_for_timeout(300)
    check('再打開', not pg.locator('#fp-root.fp-min').count())
    # 抉擇自動送出
    f.evaluate("()=>{const S=FP.E.state();S.lv.event={id:'note_scout',x:S.p.x+1,y:S.p.y,used:false};}")
    f.evaluate("()=>{const S=FP.E.state();if(!FP.E.passable(S.p.x+1,S.p.y)){S.lv.event.x=S.p.x;S.lv.event.y=S.p.y-1}}")
    pg.screenshot(path=os.path.join(outd, 'm5_game.png'))
    check('沒有錯誤 ' + str(errs), not errs)
    b.close()
srv.shutdown()
print('ALL PASS' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
