"""灰羽獵人測試：python3 -I test/hunter.py <repo> [截圖資料夾]"""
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
    pg.goto(base + 'index.html'); pg.wait_for_timeout(1500)
    if pg.locator('#noticeModal:not(.hidden)').count(): pg.click('#btnNoticeClose')
    check('職業選擇有三個職業', pg.locator('.classcard').count() == 3)
    pg.locator('.classcard').nth(2).click(); pg.wait_for_timeout(200)
    check('獵人預設名字凱恩', pg.input_value('#idName') == '凱恩')
    pg.check('input[name="idSex"][value="女"]'); pg.wait_for_timeout(100)
    check('改成女性→希爾妲', pg.input_value('#idName') == '希爾妲')
    pg.screenshot(path=os.path.join(outd, 'hunter_class.png'))
    pg.click('#btnStartGame'); pg.wait_for_timeout(800)
    st = pg.evaluate("()=>{const S=FP.E.state();return {cls:S.p.cls,name:S.p.pname,bow:S.st.bow,range:FP.E.bowRange(),w:S.p.equip.weapon.name}}")
    check('開局拿短弓、射程 5', st['cls'] == 'hunter' and st['name'] == '希爾妲' and st['bow'] and st['range'] == 5 and st['w'] == '短弓')
    # 到荒原，放一隻怪在 4 格外
    pg.evaluate("""()=>{const E=FP.E,S=E.state();S.wps.push('wild1');E.useWaypoint('wild1');
      const p=S.p; S.lv.mons.forEach(m=>m.hp=0); S.lv.mons=[];
      E.wait(); E.finishTurn(); window._t=null;
      for(const [dx,dy] of [[4,0],[0,4],[-4,0],[0,-4],[3,3],[-3,3],[3,-3],[-3,-3],[3,0],[0,3],[-3,0],[0,-3]]){ const x=p.x+dx,y=p.y+dy; if(E.passable(x,y)&&S.lv.vis[x+y*S.lv.w]&&E.passable(p.x+Math.sign(dx),p.y+Math.sign(dy))&&E.passable(p.x+2*Math.sign(dx),p.y+2*Math.sign(dy))){window._t=[x,y];window._d=[Math.sign(dx),Math.sign(dy)];break;} }
      const m={uid:9001,type:'zombie',name:'腐屍',ch:'🧟',x:window._t[0],y:window._t[1],hp:200,maxhp:200,mlvl:1,xp:5,dmin:1,dmax:2,status:{},cd:{},faction:'enemy',awake:true,slow:true,still:true,undead:true};
      S.lv.mons.push(m); E.wait(); E.finishTurn(); }""")
    pg.click('#btnNotice'); pg.click('#btnNoticeClose'); pg.wait_for_timeout(500)
    # 點那隻怪
    box = pg.evaluate("()=>{const r=document.getElementById('world').getBoundingClientRect();const cs=r.width/FP.E.state().lv.w;return [r.left+(window._t[0]+.5)*cs, r.top+(window._t[1]+.5)*cs]}")
    hp0 = pg.evaluate("()=>FP.E.state().lv.mons[0].hp"); px0 = pg.evaluate("()=>[FP.E.state().p.x,FP.E.state().p.y]")
    pg.mouse.click(box[0], box[1]); pg.wait_for_timeout(900)
    hp1 = pg.evaluate("()=>FP.E.state().lv.mons[0].hp"); px1 = pg.evaluate("()=>[FP.E.state().p.x,FP.E.state().p.y]")
    log=pg.evaluate("()=>FP.E.state().log.slice(-3).map(l=>l.text)")
    check('點射程內的怪＝射箭，人沒有移動', px0 == px1 and any(('箭' in l) for l in log))
    if px0 != px1: print('   ', px0, px1, log, box, pg.evaluate("()=>[window._t, FP.E.canShoot(FP.E.state().lv.mons[0]), FP.E.state().lv.mons[0].x, FP.E.state().lv.mons[0].y]"))
    # 學技能並施放
    r = pg.evaluate("""()=>{const E=FP.E,S=E.state();S.p.lvl=30;S.p.skillPts=40;
      for(const id of ['aimed','multishot','pierce','ember','rain','hawkeye','trap','roll','mark','crow']){ if(E.canLearn(id)) return 'cant '+id+':'+E.canLearn(id); E.learn(id);}
      E.allocAttr&&0; S.p.mp=999; return 'ok:'+FP.E.bowRange()}""")
    check('十個技能都能學、鷹眼讓射程 +1', r == 'ok:6')
    def cast(id, x, y):
        return pg.evaluate(f"()=>{{const E=FP.E,S=E.state();S.p.mp=999;S.p.cd={{}};E.skill('{id}');if(S.mode==='target')E.castAt({x},{y});const ok=S.turnPending;E.finishTurn();return ok}}")
    t = pg.evaluate("()=>window._t")
    res = {}
    for id in ['aimed', 'multishot', 'pierce', 'ember', 'mark']:
        res[id] = cast(id, t[0], t[1])
    res['rain'] = cast('rain', t[0], t[1])
    check('投射技能與標記都會出手', all(res.values()))
    if not all(res.values()): print('   ', res, pg.evaluate("()=>FP.E.state().log.slice(-6).map(l=>l.text)"))
    mk = pg.evaluate("()=>{const m=FP.E.state().lv.mons[0];return m?!!m.status.mark:'dead'}")
    check('獵殺標記掛上', mk is True or mk == 'dead')
    pg.evaluate("()=>{FP.E.state().lv.mons[0]&&(FP.E.state().lv.mons[0].hp=500)}")
    rain = pg.evaluate("()=>{const S=FP.E.state(),m=S.lv.mons[0],h=m.hp;for(let i=0;i<3;i++){S.turnPending=true;FP.E.finishTurn();}return [h,m.hp,S.lv.rain.length]}")
    check('箭雨連下三回合後結束', rain[1] < rain[0] and rain[2] == 0)
    # 捕獸夾：放在怪前面一格
    tr = pg.evaluate("""()=>{const E=FP.E,S=E.state(),p=S.p,m=S.lv.mons[0];S.p.mp=999;S.p.cd={};
      const [dx,dy]=window._d; const tx=p.x+dx*2,ty=p.y+dy*2; S.lv.traps=[];
      m.x=p.x+dx*3; m.y=p.y+dy*3; m.slow=false; m.still=false; m.status={};
      E.skill('trap'); E.castAt(tx,ty); const n=S.lv.traps.length; E.finishTurn();
      return [n,S.lv.traps.length,m.status.root||0]}""")
    check('捕獸夾放下、踩中後定身', tr[0] == 1 and tr[1] == 0 and tr[2] > 0)
    if not (tr[0] == 1 and tr[1] == 0 and tr[2] > 0): print('   ', tr, pg.evaluate("()=>FP.E.state().log.slice(-4).map(l=>l.text)"))
    pg.wait_for_timeout(500)
    pg.screenshot(path=os.path.join(outd, 'hunter_play.png'))
    cr = pg.evaluate("()=>{const E=FP.E,S=E.state();S.p.mp=999;S.p.cd={};E.skill('crow');return S.allies.some(a=>a.crow)}")
    check('灰鴉召喚', cr)
    rl = pg.evaluate("""()=>{const E=FP.E,S=E.state(),p=S.p;S.p.cd={};const x0=p.x,y0=p.y;
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1]]){E.skill('roll');E.castDir(dx,dy);if(p.x!==x0||p.y!==y0)return true;E.cancelTarget();}return false}""")
    check('翻滾會移動', rl)
    # 貼身射擊 −30%
    adj = pg.evaluate("""()=>{const E=FP.E,S=E.state(),p=S.p,m=S.lv.mons[0];if(!m)return 'nomon';
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) if(E.passable(p.x+dx,p.y+dy)&&!E.unitAt(p.x+dx,p.y+dy)){m.x=p.x+dx;m.y=p.y+dy;return E.canShoot(m)}return 'nospot'}""")
    check('貼身也能射（傷害較低）', adj is True)
    # 存檔讀檔
    sv = pg.evaluate("()=>{const s=FP.E.serialize();FP.E.load(s);const S=FP.E.state();return S.p.cls==='hunter'&&Array.isArray(S.lv.traps)&&S.st.bow}")
    check('存讀檔後仍是獵人', sv)
    # 頭像
    hp = pg.evaluate("()=>getComputedStyle(document.querySelector('#heroPic')).backgroundImage||document.querySelector('#heroPic').outerHTML")
    check('頂欄頭像是獵人圖', 'hero_hunter_f_0' in pg.evaluate("()=>document.querySelector('#heroPic').outerHTML") or 'hero_hunter_f_0' in hp)
    check('頁面沒有錯誤', not errs)
    if errs: print(errs[:3])
    b.close()
print('ALL PASS' if ok else 'SOME FAIL')
