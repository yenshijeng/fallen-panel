"""角色動作測試（M10-6）：python3 -I test/anim.py <repo> [截圖資料夾]"""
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
    pg.click('#btnWait'); pg.wait_for_timeout(600)
    xy = pg.evaluate(OPEN); pg.click('#btnWait'); pg.wait_for_timeout(500)
    check('找到開闊的地', xy is not None)
    pg.evaluate("()=>{const S=FP.E.state();S.p.hp=S.st.maxhp*50;const m=FP.E._makeMonster('skel',3,S.p.x+1,S.p.y);m.hp=m.maxhp=5000;m.awake=true;S.lv.mons.push(m)}")
    pg.click('#btnWait'); pg.wait_for_timeout(600)
    an = pg.evaluate("()=>[...document.querySelectorAll('.spr.full.pic .body')].map(b=>getComputedStyle(b).animationName)")
    check('待機：站著的立繪會呼吸', len(an) >= 2 and all(a == 'fidle' for a in an), an)
    ph = pg.evaluate("()=>[...document.querySelectorAll('.spr.full.pic .body')].map(b=>getComputedStyle(b).animationDelay)")
    check('待機：每個人呼吸的節奏錯開', len(set(ph)) >= 2, ph)
    def clickMon():
        pg.evaluate("()=>{const S=FP.E.state(),m=S.lv.mons[0];if(m&&Math.max(Math.abs(m.x-S.p.x),Math.abs(m.y-S.p.y))>1){m.x=S.p.x+1;m.y=S.p.y}}")
        sc = pg.evaluate("()=>{const m=FP.E.state().lv.mons[0];return m?FP.screenOf(m.x,m.y):[0,0]}")
        pg.mouse.click(sc[0], sc[1])
    seen = {'lunge': False, 'hurt': False}
    for i in range(120):
        if i % 12 == 0:
            if seen['hurt']: break
            clickMon()
        pg.wait_for_timeout(40)
        st = pg.evaluate("()=>{const p=document.querySelector('.spr.player .body'),m=document.querySelector('.spr.mon .body');return [p&&getComputedStyle(p).animationName,m&&getComputedStyle(m).animationName]}")
        if st[0] == 'flunge': seen['lunge'] = True
        if st[1] == 'fhurt': seen['hurt'] = True
        if i in (2, 5): pg.screenshot(path=os.path.join(outd, f'anim_hit{i}.png'))
    check('攻擊：主角蓄力前衝（flunge）', seen['lunge'], st)
    check('受傷：怪物閃紅晃動（fhurt）', seen['hurt'], st)
    pg.wait_for_timeout(500)
    an2 = pg.evaluate("()=>[...document.querySelectorAll('.spr.full.pic .body')].map(b=>getComputedStyle(b).animationName)")
    check('動作播完回到待機', all(a == 'fidle' for a in an2), an2)
    # 怪物也會轉身：往畫面上方移動看背影、往下看正面
    MPIC = "()=>{const e=document.querySelector('.spr.mon .body');return e?(e.style.backgroundImage.match(/mon_\\w+?(_s|_b)?\\.webp/)||[''])[0]:''}"
    faces = []
    for dx, dy in [(0, -1), (1, 1), (0, 1)]:
        pg.evaluate(f"()=>{{const S=FP.E.state(),m=S.lv.mons[0];m.status.stun=9;m.x+={dx};m.y+={dy};}}"); pg.click('#btnWait'); pg.wait_for_timeout(350)
        faces.append(pg.evaluate(MPIC))
    check('怪物會轉身（背面／正面圖會換）', any(f.endswith('_b.webp') for f in faces) and any(not f.endswith(('_b.webp', '_s.webp')) for f in faces), faces)
    pg.evaluate("()=>{const S=FP.E.state(),m=S.lv.mons[0];m.status.stun=0;m.x=S.p.x+1;m.y=S.p.y}")
    pg.evaluate("()=>{const m=FP.E.state().lv.mons[0];m.hp=1}")
    got = {'die': False, 'ash': 0}
    for i in range(150):
        if i % 15 == 0 and not got['die']: clickMon()
        if got['die'] and i > 60 and got['ash'] >= 8: break
        pg.wait_for_timeout(50)
        r = pg.evaluate("()=>[!!document.querySelector('.spr.mon.dying'),document.querySelectorAll('.ash i').length]")
        if r[0] and not got['die'] and os.environ.get('SLOW'):
            pg.evaluate("()=>{const e=document.querySelector('.spr.mon.dying');e.remove=()=>{};window._da=e.firstChild.getAnimations();window._da.forEach(a=>a.pause())}")
            for k, t in enumerate([60, 250, 420, 620]):
                pg.evaluate(f"()=>window._da.forEach(a=>a.currentTime={t})"); pg.wait_for_timeout(80); pg.screenshot(path=os.path.join(outd, f'anim_slow{k}.png'))
            pg.evaluate("()=>{const e=document.querySelector('.spr.mon.dying');if(e)e.parentNode.removeChild(e)}")
        got['die'] = got['die'] or r[0]; got['ash'] = max(got['ash'], r[1])
        if got['die'] and got.setdefault('n', 0) < 3 and i % 3 == 0: got['n'] += 1; pg.screenshot(path=os.path.join(outd, f'anim_die{got["n"]}.png'))
    check('倒下：怪物播倒地動畫', got['die'], got)
    check('倒下：身上飄起火星', got['ash'] >= 8, got)
    pg.wait_for_timeout(300)
    pg.wait_for_timeout(900)
    check('倒下後立繪移除', pg.evaluate("()=>!document.querySelector('.spr.mon')"))
    check('沒有錯誤', not errs, errs)
    b.close()
print('ALL OK' if ok else 'SOME FAIL')
