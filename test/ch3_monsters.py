"""第 3 章野外與地城測試（M9-3）：python3 -I test/ch3_monsters.py <repo> [截圖資料夾]"""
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
    pg.locator('.classcard').nth(0).click(); pg.click('#btnStartGame'); pg.wait_for_timeout(500)
    E = lambda js: pg.evaluate('()=>{const E=FP.E,S=E.state(),D=FP.DATA,T=D.TILE;' + js + '}')
    E("localStorage.setItem('fp-ch3','1');S.flags={dead_abbess:1,c3_done:1,c3_seal:1,ch2_start:1,dead_regent:1,c6_done:1,c6_seal:1,kira_alive:1};S.wps=['camp','camp2'];E.useWaypoint('camp2');E.sail();S.p.lvl=20;")
    ids = ['dock','wreck1','wreck2','harbor','hosp1','hosp2','forest','plague','grove1','grove2','grove3']
    r = E("const out={};for(const id of " + str(ids).replace("'",'"') + "){if(!S.wps.includes(id))S.wps.push(id);E.useWaypoint(id);const t=new Set(S.lv.mons.map(m=>m.type));out[id]={ok:S.lv.id===id,style:S.lv.area.style,mons:[...t],tide:(S.lv.tidal||[]).length,n:S.lv.mons.length};}return out;")
    check('11 區都進得去、都有怪', all(v['ok'] and v['n'] > 0 for v in r.values()))
    check('第 3 章都換成新地形', all(v['style'] in ('dock','wreck','port','hosp','fishv','bog','grove') for v in r.values()))
    ch3 = {'dockWorker','drowned','crab','eel','cultist','ratSwarm','sproutPatient','choirNun','hospKnight','faceTree','sporeShroom','rootBeliever','vine','captain','anselia'}
    check('第 3 章只出第 3 章的怪', all(set(v['mons']) <= ch3 for v in r.values()))
    check('雨碼頭、沉船墓場有潮間帶，其他區沒有', all(r[k]['tide'] > 0 for k in ('dock','wreck1','wreck2')) and all(r[k]['tide'] == 0 for k in ids if k not in ('dock','wreck1','wreck2')))
    # 潮汐
    E("E.useWaypoint('dock')")
    t0 = E("const lv=S.lv;lv.mons=[];lv.items=[];return [lv.tidal.every(i=>lv.map[i]===T.TIDE), !!E.tideInfo()]")
    check('雨碼頭一開始退潮（潮間帶是地面）、狀態列有潮汐', t0 == [True, True])
    tw = E("const lv=S.lv;lv.tide.next=S.turn+4;S.turnPending=true;E.finishTurn();return [E.tideInfo().warn, document.querySelectorAll('.cell.tidewarn').length>=0]")
    check('漲潮前 3 回合提示', tw[0] is True)
    hi = E("""const lv=S.lv,p=S.p,i=lv.tidal[0];p.x=i%lv.w;p.y=(i/lv.w)|0;const hp=p.hp=S.st.maxhp;
      const m=FP.E._makeMonster('drowned',15,0,0);const j=lv.tidal[lv.tidal.length-1];m.x=j%lv.w;m.y=(j/lv.w)|0;m.awake=true;lv.mons.push(m);
      const k=FP.E._makeMonster('dockWorker',15,0,0);const j2=lv.tidal[Math.floor(lv.tidal.length/2)];k.x=j2%lv.w;k.y=(j2/lv.w)|0;lv.mons.push(k);
      FP.E._setTide(true);const t=new Set(lv.tidal);
      return [lv.tidal.every(i=>lv.map[i]===T.SEA), !t.has(p.x+p.y*lv.w), p.hp<hp, m.under===true, !t.has(k.x+k.y*lv.w)];""")
    check('漲潮：潮間帶變海水', hi[0])
    check('漲潮：站在潮間帶上的人被推上岸、嗆水扣血', hi[1] and hi[2])
    check('漲潮：溺屍潛進水裡，碼頭苦力被推上岸', hi[3] and hi[4])
    un = E("const lv=S.lv,m=lv.mons.find(o=>o.type==='drowned');m.hp=10;FP.E._monAct(m,FP.E._dist());const healed=m.hp>10;const h=m.hp;FP.E._damageMon(m,50,{quiet:true});return [healed,m.hp===h]")
    check('潛在水裡：會回血、打不到', un == [True, True])
    los = E("""const lv=S.lv;const i=lv.tidal.find(i=>{const x=i%lv.w,y=(i/lv.w)|0;return lv.map[i-1]!==T.SEA&&lv.map[i+1]!==T.SEA&&lv.map[i-1]!==T.WALL&&lv.map[i+1]!==T.WALL});
      if(i===undefined)return 'skip';const x=i%lv.w,y=(i/lv.w)|0;lv.map[i-1]=T.FLOOR;lv.map[i+1]=T.FLOOR;
      const m=FP.E._makeMonster('faceTree',15,x+1,y);lv.mons.push(m);S.p.x=x-1;S.p.y=y;S.p.hp=9999;const hp=S.p.hp;
      for(let k=0;k<5;k++)FP.E._monAct(m,FP.E._dist());const hit=S.p.hp<hp;lv.mons=lv.mons.filter(o=>o!==m);return hit""")
    check('漲潮的海水擋住遠程攻擊', los in (False, 'skip'))
    lo = E("const lv=S.lv;lv.items=[];FP.E._setTide(false);const m=lv.mons.find(o=>o.type==='drowned');const box=lv.items.filter(f=>f.tide).length;return [lv.tidal.every(i=>lv.map[i]===T.TIDE), m.under, box>=1&&box<=2]")
    check('退潮：潮間帶變回地面、溺屍浮上來、沖上 1～2 個漂流箱', lo == [True, False, True])
    gone = E("FP.E._setTide(true);return S.lv.items.filter(f=>f.tide).length")
    check('沒撿的漂流箱，下次漲潮被沖走', gone == 0)
    sv = E("const lv=S.lv;const s=E.serialize();E.load(s);return [S.lv.tide.high, S.lv.tidal.every(i=>S.lv.map[i]===T.SEA)]")
    check('存讀檔保留漲潮', sv == [True, True])
    cyc = E("FP.E._setTide(false);const lv=S.lv;lv.tide.next=S.turn+1;let seen=[];for(let k=0;k<45;k++){S.p.hp=99999;S.dead=false;S.turnPending=true;E.finishTurn();seen.push(lv.tide.high)}S.p.hp=S.st.maxhp;S.lv.mons=[];const a=seen.indexOf(true),b=seen.indexOf(false,a);return [a>=0&&b>a, b-a]")
    check('潮汐自己會漲退（20 回合漲）', cyc[0] and 19 <= cyc[1] <= 21)
    pg.click('#btnWait'); pg.wait_for_timeout(500)
    stat = pg.inner_text('body')
    check('狀態列顯示潮汐', '漲潮' in stat or '退潮' in stat)
    pg.screenshot(path=os.path.join(outd, 'ch3_dock.png'))
    # 新怪物特性
    mk = "S.dead=false;S.p.hp=Math.max(S.p.hp,S.st.maxhp);const mk=(t,dx,dy)=>{const m=FP.E._makeMonster(t,15,S.p.x+dx,S.p.y+dy);m.awake=true;S.lv.mons.push(m);return m};S.lv.mons=[];S.lv.hazard=[];for(let y=-3;y<=3;y++)for(let x=-3;x<=3;x++)S.lv.map[S.p.x+x+(S.p.y+y)*S.lv.w]=T.FLOOR;"
    E("E.useWaypoint('forest')")
    en = E(mk + "let n=0;for(let k=0;k<40;k++){S.p.hp=99999;S.p.status={};const m=mk('rootBeliever',1,0);FP.E._monAttackOnce(m,false,0);if(S.p.status.stuck==='vine')n++;S.lv.mons=[]}return n")
    check('纏繞：根之信徒命中有機會纏住你（40 次裡 5～30 次）', 5 <= en <= 30)
    st = E(mk + "S.p.status={stuck:'vine'};const x0=S.p.x;E.move(1,0);E.finishTurn();const a=S.p.x===x0&&!S.p.status.stuck;E.move(1,0);E.finishTurn();return [a,S.p.x===x0+1]")
    check('被根纏住：下一步先掙脫，再下一步才走得動', st == [True, True])
    sp = E(mk + "const m=mk('sporeShroom',2,0);FP.E._damageMon(m,9999,{quiet:true});const n=S.lv.hazard.length;S.p.x=m.x;S.p.y=m.y;S.p.hp=9999;const h=S.p.hp;S.turnPending=true;E.finishTurn();const hurt=S.p.hp<h;for(let k=0;k<4;k++){S.turnPending=true;E.finishTurn()}return [n>=5,hurt,S.lv.hazard.length]")
    check('孢子：毒菇死掉留下毒霧，站上去會受傷，幾回合後散掉', sp == [True, True, 0])
    sr = E(mk + "let n=0;for(let k=0;k<60;k++){S.lv.mons=[];const m=mk('sproutPatient',2,0);FP.E._damageMon(m,9999,{quiet:true});if(S.lv.mons.some(o=>o.type==='vine'&&o.hp>0))n++}return n")
    check('長出：長枝芽的病人倒下時有機會長出藤蔓（60 次裡 6～35 次）', 6 <= sr <= 35)
    check('樹人臉、毒菇、藤蔓不會移動', E(mk + "const a=mk('faceTree',3,3),b=mk('sporeShroom',-3,3),c=mk('vine',3,-3);const pos=[a,b,c].map(m=>m.x+','+m.y);for(const m of [a,b,c])FP.E._monAct(m,FP.E._dist());return [a,b,c].every((m,i)=>m.x+','+m.y===pos[i])") is True)
    hl = E(mk + "const n=mk('choirNun',3,0),k=mk('hospKnight',2,2);k.hp=Math.round(k.maxhp*0.3);const h=k.hp;FP.E._monAct(n,FP.E._dist());return k.hp>h")
    check('唱詩修女會治療同伴', hl is True)
    fl = E("const L=Object.entries(D.MONSTERS);const g=k=>D.MONSTERS[k];return [['dockWorker','cultist','choirNun','hospKnight','rootBeliever'].every(k=>g(k).cult),['drowned','ratSwarm','sproutPatient'].every(k=>g(k).plague),['drowned','crab','eel'].every(k=>g(k).dive)]")
    check('慈光會、染疫、潛水的標記都有（染疫的效果在 M9-5）', fl == [True, True, True])
    check('新怪物都有立繪設定', E("const s=FP.IMG.full;return ['dockWorker','drowned','crab','eel','cultist','ratSwarm','sproutPatient','choirNun','hospKnight','faceTree','sporeShroom','rootBeliever','vine'].every(k=>s.has('mon_'+k))") is True)
    for a in ('harbor','hosp1','forest','grove1'):
        E(f"E.useWaypoint('{a}')"); pg.click('#btnWait'); pg.wait_for_timeout(600); pg.screenshot(path=os.path.join(outd, f'ch3_{a}.png'))
    check('沒有頁面錯誤', not errs)
    if errs: print(errs[:3])
    E("localStorage.removeItem('fp-ch3')")
    b.close()
print('ALL OK' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
