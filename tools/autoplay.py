"""自動試玩（平衡用）：python3 -I tools/autoplay.py <repo> [次數] [章節，例如 23]
機器人只用普通攻擊（騎士近戰、獵人射箭）、血低就喝藥，各章用同一套規則跑，
比較各章的「每區倒下次數、喝掉的藥水、花的回合」，看後面的章有沒有難太多或太簡單。
每區都重新配點、換一套同等級的藍裝；安瑟拉的唱詩修女會先打；船長潛水時會等退潮。"""
import sys, os, json, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
repo = os.path.abspath(sys.argv[1]); runs = int(sys.argv[2]) if len(sys.argv) > 2 else 3
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=repo)); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
BOT = r"""
(cfg)=>{
const E=FP.E,D=FP.DATA,T=D.TILE; let S=E.state();
const DIR8=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const cls=S.p.cls, out=[];
function gear(L){ // 每個部位一件同等級的藍裝；武器挑職業用的
  S=E.state(); const p=S.p; p.bag=[]; for(const k in p.equip) delete p.equip[k];
  const t2=L>=8, t3=L>=21, t4=L>=28, t5=L>=34;
  const W=t5?{knight:'oathgreat',hunter:L>=37?'snowbow':'shadowbow'}[cls]:t4?{knight:'oathblade',hunter:'shadowbow'}[cls]:t3?{knight:L>=23?'anchorhammer':'tideblade',hunter:'whalebow'}[cls]:{knight:t2?(L>=11?'greatsword':'scimitar'):(L>=3?'longsword':'shortsword'),hunter:t2?'recurve':(L>=5?'longbow':'huntbow')}[cls];
  const A=t5?{knight:'silverplate',hunter:'paladinplate'}[cls]:t4?{knight:'fullplate',hunter:'breastplate'}[cls]:t3?{knight:'reefplate',hunter:'tidemail'}[cls]:{knight:t2?(L>=12?'plate':'scale'):'chain',hunter:t2?'scale':'leather'}[cls];
  const list=t5?[W,A,'whitehelm','holygaunt','snowboots','oathbelt','ring','ring','amulet']:t4?[W,A,'greathelm','gauntlets','greaves','platebelt','ring','ring','amulet']:t3?[W,A,'tidehelm','sharkgrip','reefboots','netbelt','ring','ring','amulet']:[W,A,t2?'wrapcap':'cap',t2?'bracers':'lgloves',t2?'sandboots':'lboots',t2?'carvbelt':'sash','ring','ring','amulet'];
  if(cls==='knight') list.push(t5?'holyshield':t4?'towershield':t3?'coralshield':t2?'scaleshield':'buckler');
  for(const b of list){ const it=E._makeItem(b,L,cfg.rar); delete it.unid; p.bag.push(it); E.equip(p.bag.length-1); }
  p.belt=[null,null,null,null];
}
function setup(L){ S=E.state(); const p0=S.p; for(const k in p0.alloc) p0.alloc[k]=0; E._setLevel(L); const p=S.p;   // 每區重新配點（舊版會一區一區累加，越後面的區域越強）
  const pri=cls==='knight'?['str','vit','dex']:['dex','vit','str'];
  let i=0; while(p.attrPts>0){ E.allocAttr(pri[i%3===2?2:(i%2)]); i++; } }
function pots(n){ S=E.state(); const p=S.p; p.pots=n; }
function step(){ S=E.state(); E.finishTurn(); }
function nearest(lv,p){ let best=null,bd=1e9; for(const m of lv.mons){ if(m.hp<=0||m.faction!=='enemy'||m.hidden||m.under) continue; if(!lv.vis[m.x+m.y*lv.w]) continue; const d=Math.max(Math.abs(m.x-p.x),Math.abs(m.y-p.y))-(m.guardOf&&m.type==='choirNun'?6:0); if(d<bd){bd=d;best=m;} } if(best) bd=Math.max(Math.abs(best.x-p.x),Math.abs(best.y-p.y)); return [best,bd]; }   // 安瑟拉的唱詩修女優先打（船長叫出來的溺屍不算，打不完）
function stepTo(lv,p,tx,ty){ const d=FP.bfs(lv.map,lv.w,lv.h,tx,ty); let b=null,bv=d[p.x+p.y*lv.w]; if(bv<0)bv=1e9;
  for(const [dx,dy] of DIR8){ const x=p.x+dx,y=p.y+dy; const v=d[x+y*lv.w]; if(v>=0&&v<bv&&!E.unitAt(x,y)){bv=v;b=[dx,dy];} } return b; }
function explore(lv,p){ // 走向最近、還沒看過的格子
  const d=FP.bfs(lv.map,lv.w,lv.h,p.x,p.y); let bi=-1,bd=1e9;
  for(let i=0;i<lv.w*lv.h;i++){ if(d[i]>0&&!lv.seen[i]&&d[i]<bd){bd=d[i];bi=i;} }
  if(bi<0) return null; return stepTo(lv,p,bi%lv.w,(bi/lv.w)|0); }
function runArea(id, L, maxT){
  S=E.state(); if(!S.wps.includes(id)) S.wps.push(id); E.useWaypoint(id); S=E.state(); S.p.plague=0; S.p.root=0; if(E._setLevel) E._setLevel(S.p.lvl);
  if(S.p.san!=null) S.p.san=100;
  if(cfg.corr!=null&&D.AREAS[id].ch===5){ S.p.corr.v=cfg.corr; S.p.corr.peak=Math.max(S.p.corr.peak||0,E.CG.stage(S.p.corr)); E._cityFaction(); }   // 第 5 章：分腐化低、高兩種跑
  const r={id,L,deaths:0,pots:0,turns:0,kills:0,start:S.lv.mons.filter(m=>m.faction==='enemy').length,hpLow:1,sanLow:100,panic:0};let wasPanic=false;
  const p0=S.p; let potsLeft=cfg.pots;
  for(let t=0;t<maxT;t++){
    S=E.state(); const lv=S.lv,p=S.p;
    if(S.dead){ r.deaths++; E.respawn(); S=E.state(); E.useWaypoint(id); potsLeft=cfg.pots; if(r.deaths>=cfg.maxDeath) break; continue; }
    r.hpLow=Math.min(r.hpLow,p.hp/S.st.maxhp); if(p.san!=null){ r.sanLow=Math.min(r.sanLow,p.san); if(p.status.panic&&!wasPanic) r.panic++; wasPanic=!!p.status.panic; }
    if(p.hp<S.st.maxhp*0.4&&potsLeft>0){ p.hp=Math.min(S.st.maxhp,p.hp+Math.round(30*(1+p.lvl*0.25))); potsLeft--; r.pots++; step(); r.turns++; continue; }
    { const vs=E.vowState&&E.vowState(); if(vs&&vs.door&&Math.max(Math.abs(vs.door.x-p.x),Math.abs(vs.door.y-p.y))>2){ const s=stepTo(lv,p,vs.door.x,vs.door.y); if(s){ E.move(s[0],s[1]); if(E.state().turnPending) step(); r.turns++; continue; } } }   // 騎士的誓言：待在門邊（獵人本來就不後退）
    const [m,d]=nearest(lv,p);
    if(m){ if(cls==='hunter'&&d>1&&E.canShoot&&E.canShoot(m)){ E.shoot(m); }
           else if(d===1){ E.move(Math.sign(m.x-p.x),Math.sign(m.y-p.y)); }
           else { const s=stepTo(lv,p,m.x,m.y); if(s) E.move(s[0],s[1]); else E.wait(); } }
    else { const alive=lv.mons.filter(x=>x.hp>0&&x.faction==='enemy'&&!x.phantom).length; const boss=lv.mons.find(x=>x.boss&&x.hp>0);
           if(boss&&boss.under){ E.wait(); if(E.state().turnPending) step(); r.turns++; continue; }   // 船長潛水：等退潮
           if(boss&&E.vowState&&E.vowState()&&E.vowState().door){ const dr=E.vowState().door; if(Math.max(Math.abs(dr.x-p.x),Math.abs(dr.y-p.y))>2){ const s=stepTo(lv,p,dr.x,dr.y); if(s){ E.move(s[0],s[1]); if(E.state().turnPending) step(); r.turns++; continue; } } }   // 騎士的誓言：回到門邊
           if(boss){ const s=stepTo(lv,p,boss.x,boss.y); if(s){ E.move(s[0],s[1]); if(E.state().turnPending) step(); r.turns++; continue; } if(boss.flip||boss.phase>=3){ E.wait(); if(E.state().turnPending) step(); r.turns++; continue; } }   // 倒影翻轉：路被切斷就等下一次翻回來
           if(alive<=r.start*0.15) break;
           const s=explore(lv,p); if(s) E.move(s[0],s[1]); else { const tg=lv.mons.find(x=>x.hp>0&&x.faction==='enemy'); if(!tg) break; const s2=stepTo(lv,p,tg.x,tg.y); if(s2) E.move(s2[0],s2[1]); else break; } }
    if(E.state().turnPending) step();
    r.turns++;
  }
  { S=E.state(); const lv=S.lv,p=S.p,B=lv.mons.find(m=>m.boss&&m.hp>0); if(B){ const d=FP.bfs(lv.map,lv.w,lv.h,B.x,B.y); r.why=`首領剩${Math.round(B.hp/B.maxhp*100)}% 階段${B.phase||0} 潛水${!!B.under} 路徑${d[p.x+p.y*lv.w]} 倒下${r.deaths} 回合${r.turns}`; } }
  S=E.state(); r.kills=r.start-S.lv.mons.filter(m=>m.hp>0&&m.faction==='enemy'&&!m.boss).length; r.boss=S.lv.mons.some(m=>m.boss&&m.hp>0)?'活著':(D.AREAS[id].boss?'倒下':'');
  return r;
}
const areas=cfg.areas;
for(const [id,L] of areas){ setup(L); gear(L); out.push(runArea(id,L,cfg.maxT)); }
return out;
}
"""
CH1 = [['wild1', 3], ['crypt1', 4], ['crypt2', 5], ['swamp', 6], ['village', 7], ['sewer1', 8], ['yard', 9], ['abbey1', 10], ['abbey2', 11], ['abbey3', 12]]
CH3 = [['dock', 21], ['wreck1', 21], ['wreck2', 22], ['harbor', 22], ['hosp1', 23], ['hosp2', 23], ['forest', 24], ['plague', 24], ['grove1', 25], ['grove2', 26], ['grove3', 27]]
ONLY = os.environ.get('ONLY', '').split(',') if os.environ.get('ONLY') else None   # 只跑某些區域：ONLY=wreck2,grove3
chs = sys.argv[3] if len(sys.argv) > 3 else '12'
CH4 = [['lake', 28], ['chapel1', 29], ['chapel2', 30], ['outer', 30], ['tower1', 31], ['tower2', 31], ['palace', 32], ['memory', 32], ['heart1', 33], ['heart2', 33], ['heart3', 34]]
CH5 = [['pilgrim', 34], ['sword1', 35], ['sword2', 36], ['holycity', 36], ['stair1', 37], ['stair2', 37], ['bell', 38], ['hall', 38], ['summit1', 39], ['summit2', 39], ['summit3', 40]]
CORR = int(os.environ.get('CORR', '0'))   # 第 5 章的腐化值：0＝純淨、80＝墮落
CH2 = [['sands', 13], ['well1', 14], ['well2', 15], ['canal', 15], ['city', 16], ['mine1', 16], ['mine2', 17], ['tombs', 17], ['sanct1', 18], ['sanct2', 19], ['sanct3', 20]]
res = {}
with sync_playwright() as p:
    b = p.chromium.launch()
    for cls_i, cls in [(0, 'knight'), (2, 'hunter')]:
        for run in range(runs):
            pg = b.new_context(viewport={'width': 400, 'height': 860}).new_page()
            pg.goto(f'http://127.0.0.1:{port}/index.html'); pg.wait_for_timeout(1500)
            if pg.locator('#noticeModal:not(.hidden)').count(): pg.click('#btnNoticeClose')
            pg.locator('.classcard').nth(cls_i).click(); pg.click('#btnStartGame'); pg.wait_for_timeout(300)
            pg.evaluate("()=>{const E=FP.E,S=E.state();localStorage.setItem('fp-ch2','1');localStorage.setItem('fp-ch3','1');localStorage.setItem('fp-ch4','1');for(const id of Object.keys(FP.DATA.AREAS))if(!S.wps.includes(id))S.wps.push(id);S.flags.c3_done=1;S.flags.c3_seal=1;E.goSouth();}")
            for ch, areas in [(1, CH1), (2, CH2), (3, CH3), (4, CH4), (5, CH5)]:
                if str(ch) not in chs: continue
                if ch == 4: pg.evaluate("()=>{const E=FP.E,S=E.state();Object.assign(S.flags,{dead_regent:1,c6_done:1,c6_seal:1,kira_alive:1});if(!S.flags.ch3_start){E.useWaypoint('camp2');E.sail();}Object.assign(S.flags,{dead_anselia:1,c9_done:1,c9_hold:1});E.useWaypoint('camp3');S.wps=S.wps.filter(w=>w!=='camp4');E.goLake();for(const id of Object.keys(FP.DATA.AREAS))if(!S.wps.includes(id))S.wps.push(id);}")
                if ch == 5: pg.evaluate("()=>{const E=FP.E,S=E.state();FP.CONFIG.ch5=true;Object.assign(S.flags,{dead_regent:1,c6_done:1,c6_seal:1,kira_alive:1,dead_anselia:1,c9_done:1,c9_hold:1,ch4_start:1,dead_mirror:1,c12_done:1});S.flags[%s]=1;if(!S.flags.ch3_start){E.useWaypoint('camp2');E.sail();}E.useWaypoint('camp3');S.wps=S.wps.filter(w=>w!=='camp4'&&w!=='camp5');E.goLake();S.wps=S.wps.filter(w=>w!=='camp5');E.goSummit();for(const id of Object.keys(FP.DATA.AREAS))if(!S.wps.includes(id))S.wps.push(id);}" % ("'c12_accept'" if CORR >= 60 else "'c12_break'"))
                if ch == 3: pg.evaluate("()=>{const E=FP.E,S=E.state();Object.assign(S.flags,{dead_regent:1,c6_done:1,c6_seal:1,kira_alive:1});E.useWaypoint('camp2');E.sail();}")
                r = pg.evaluate(BOT, {'areas': [[a, l] for a, l in areas if a in pg.evaluate("()=>Object.keys(FP.DATA.AREAS)") and (not ONLY or a in ONLY)], 'rar': 'magic', 'pots': 6, 'maxT': 2500, 'maxDeath': 4, 'corr': CORR if ch == 5 else None})
                for x in r: res.setdefault((cls, x['id']), []).append(x)
            pg.context.close()
    b.close()
for (cls, id), L in res.items():
    for x in L:
        if x.get('why'): print('首領沒倒：', cls, id, x['why'])
print('職業 | 區域 | 等級 | 倒下 | 藥水 | 回合 | 擊殺 | 最低血量 | 最低理智 | 恐慌 | 首領')
for (cls, id), L in res.items():
    n = len(L); avg = lambda k: sum(x[k] for x in L) / n
    print(f"{cls} | {id} | {L[0]['L']} | {avg('deaths'):.1f} | {avg('pots'):.1f} | {avg('turns'):.0f} | {avg('kills'):.0f} | {avg('hpLow')*100:.0f}% | {avg('sanLow'):.0f} | {avg('panic'):.1f} | {','.join(x['boss'] for x in L if x['boss'])}")
