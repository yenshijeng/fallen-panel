"""走路與斜角視角測試（M10）：python3 -I test/walk.py <repo> [截圖資料夾]"""
import sys, os, threading, http.server, socketserver, functools, time
from playwright.sync_api import sync_playwright
repo = os.path.abspath(sys.argv[1]); outd = sys.argv[2] if len(sys.argv) > 2 else '.'
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def handle(self):
        try: super().handle()
        except Exception: pass
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=repo)); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{port}/'
ok = True
def check(name, cond, v=None):
    global ok
    print(('PASS ' if cond else 'FAIL ') + name + ('' if cond or v is None else '  ' + repr(v))); ok = ok and cond
# 找一塊開闊的地，把主角放在中間、清掉怪
OPEN = """()=>{const E=FP.E,S=E.state();S.wps.includes('wild1')||S.wps.push('wild1');E.useWaypoint('wild1');S.lv.mons=[];const lv=S.lv;
  for(let y=3;y<lv.h-3;y++)for(let x=3;x<lv.w-9;x++){let ok=true;for(let dy=-2;dy<=2&&ok;dy++)for(let dx=-2;dx<=8&&ok;dx++)if(!E.passable(x+dx,y+dy))ok=false;
  if(ok){S.p.x=x;S.p.y=y;for(let i=0;i<lv.seen.length;i++){const cx=i%lv.w,cy=(i/lv.w)|0;if(Math.abs(cx-x)<=10&&Math.abs(cy-y)<=6)lv.seen[i]=1;}return [x,y];}}return null;}"""
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_context(viewport={'width': 400, 'height': 860}).new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(base + 'index.html'); pg.evaluate("localStorage.setItem('fp-taphint','1')"); pg.reload(); pg.wait_for_timeout(1500)
    if pg.locator('#noticeModal:not(.hidden)').count(): pg.click('#btnNoticeClose')
    pg.locator('.classcard').nth(0).click(); pg.click('#btnStartGame'); pg.wait_for_timeout(400)
    pg.click('#btnWait'); pg.wait_for_timeout(800)
    check('營地也是斜角：用斜角版的營地圖', pg.evaluate("()=>[document.body.classList.contains('iso'),document.getElementById('isoart').classList.contains('on'),getComputedStyle(document.getElementById('isoart')).backgroundImage.includes('camp_ash_iso')]") == [True, True, True])
    check('預設是斜角視角，營地以外的區域', pg.evaluate("()=>{const E=FP.E,S=E.state();S.wps.push('wild1');E.useWaypoint('wild1');return true}") and (pg.click('#btnWait') or True) and pg.wait_for_timeout(500) is None and pg.evaluate("()=>document.body.classList.contains('iso')"))
    start = pg.evaluate(OPEN); pg.click('#btnWait'); pg.wait_for_timeout(600)
    # 1) 沒有敵人：點 6 格外，一路走不停頓
    sx, sy = pg.evaluate("()=>FP.screenOf(FP.E.state().p.x+6,FP.E.state().p.y)")
    t0 = time.time(); pg.mouse.click(sx, sy)
    arrived = None
    for k in range(60):
        pg.wait_for_timeout(50)
        if pg.evaluate("()=>FP.E.state().p.x") == start[0] + 6: arrived = time.time() - t0; break
    check('沒有敵人時點遠處：6 格在 1.6 秒內走到（不再一格一頓）', arrived is not None and arrived < 1.6, arrived)
    # 2) 按住不放：朝游標一直走，放開就停，而且放開不會多觸發一次點擊
    start = pg.evaluate(OPEN); pg.click('#btnWait'); pg.wait_for_timeout(600)
    sx, sy = pg.evaluate("()=>FP.screenOf(FP.E.state().p.x+4,FP.E.state().p.y)")
    pg.mouse.move(sx, sy); pg.mouse.down(); pg.wait_for_timeout(900)
    mid = pg.evaluate("()=>[FP.E.state().p.x,FP.E.state().p.y]")
    check('按住不放會一直走', mid[0] > start[0] + 1, (start, mid))
    pg.mouse.up(); pg.wait_for_timeout(500)
    a = pg.evaluate("()=>[FP.E.state().p.x,FP.E.state().p.y]"); pg.wait_for_timeout(600)
    b2 = pg.evaluate("()=>[FP.E.state().p.x,FP.E.state().p.y]")
    check('放開就停下來', a == b2, (a, b2))
    # 3) 走到一半看到新的敵人：停下來
    start = pg.evaluate(OPEN); pg.click('#btnWait'); pg.wait_for_timeout(600)
    pg.evaluate("()=>{const E=FP.E,S=E.state(),p=S.p,lv=S.lv;const t=FP.DATA.AREAS.wild1.monsters[0];for(let r=10;r<=14;r++){const x=p.x+r,y=p.y;if(x<lv.w&&E.passable(x,y)){const m=E._makeMonster(t,1,x,y);m.still=true;lv.mons.push(m);return;}}}")
    sx, sy = pg.evaluate("()=>FP.screenOf(FP.E.state().p.x+7,FP.E.state().p.y)")
    pg.mouse.click(sx, sy); pg.wait_for_timeout(2500)
    end = pg.evaluate("()=>[FP.E.state().p.x,FP.E.state().p.y,FP.E.state().log.slice(-4).map(l=>l.text).join('|')]")
    check('走到一半看到敵人會停下', '發現敵人' in end[2] or end[0] < start[0] + 7, end)
    # 4) 切回俯視再切回斜角
    pg.click('#btnIso'); pg.wait_for_timeout(300)
    check('切回俯視', not pg.evaluate("()=>document.body.classList.contains('iso')") and pg.evaluate("()=>localStorage.getItem('fp-iso')") == '0')
    pg.click('#btnIso'); pg.wait_for_timeout(300)
    check('再切回斜角', pg.evaluate("()=>document.body.classList.contains('iso')"))
    # 5) 斜角視角點格子：八個方向都點得到
    start = pg.evaluate(OPEN); pg.click('#btnWait'); pg.wait_for_timeout(600)
    good = 0
    for dx, dy in [(1, 0), (0, 1), (-1, 0), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)]:
        c = pg.evaluate(f"()=>{{const p=FP.E.state().p;const s=FP.screenOf(p.x+{dx},p.y+{dy});return FP.cellAt(s[0],s[1])}}")
        q = pg.evaluate("()=>[FP.E.state().p.x,FP.E.state().p.y]")
        good += (c['x'] == q[0] + dx and c['y'] == q[1] + dy)
    check('斜角視角：點到的菱形就是那一格（8 個方向）', good == 8, good)
    pg.screenshot(path=os.path.join(outd, 'walk.png'))
    check('沒有 JS 錯誤', not errs, errs[:3])
    b.close()
srv.shutdown()
print('ALL OK' if ok else 'SOME FAIL'); sys.exit(0 if ok else 1)
