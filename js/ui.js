// fallen-panel M2 — 畫面與操作（職業、技能樹、技能特效、存檔）
(function () {
  const FP = window.FP, D = FP.DATA, T = D.TILE, E = FP.E;
  const $ = id => document.getElementById(id);
  const P_MS = 130, M_MS = 170;
  // 斜角視角（預設）：地板旋轉 45 度再壓扁成菱形；玩家可切回俯視（記在這台瀏覽器）
  let ISO = true; try { ISO = localStorage.getItem('fp-iso') !== '0'; } catch (e) { }
  let IL = false, OX = 0, blocks = [];
  let IK = 1;
  const R2 = Math.SQRT2, WALL_H = 0.8;
  const pj = (gx, gy) => [OX + (gx - gy) * IK / R2, (gx + gy) * IK / (2 * R2)];   // 格子座標（像素）→ 畫面座標
  let VIEW = 11, HALF = 5, CS = 40, WIDE = false;
  let tiles = [], tileCache = [], curLevel = null;
  const sprites = new Map();
  let busy = false, queued = null, walk = null, lastLogSeq = -1, mini, miniCtx, store = null;
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const DIR8 = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  const BELT_KEYS = ['Q', 'W', 'E', 'R'];

  // ---------- 材質（M6-3）：依 FP.IMG.tex 產生 CSS ----------
  function injectTex() {
    if (!FP.IMG.base || document.getElementById('texCss')) return;
    let css = '';
    for (const [k, f] of Object.entries(FP.IMG.tex)) {
      const sel = k === 'water-s' ? '.cell.water.sewer' : '.cell.' + k;
      css += `${sel}{background-image:url("${FP.IMG.base}tex/${f}.webp");background-size:calc(var(--cs) * 4) calc(var(--cs) * 4);}`;
    }
    // 變數裡的 url() 會照「用到它的那份 CSS」解析，所以先換成絕對網址
    for (const k of FP.IMG.icons) css += `.ic-${k}{--ic:url("${new URL(FP.IMG.base + 'icon/' + k + '.webp', document.baseURI).href}")}`;
    const st = document.createElement('style'); st.id = 'texCss'; st.textContent = css; document.head.appendChild(st);
    document.body.classList.add('tx');
  }
  function sprFile(kind, o) {
    if (kind === 'mon' && o.type === 'mirror') return heroFile(E.state().p);   // 倒影：用主角現在的樣子（顏色反過來）
    if (kind === 'mon' && o.echo) return FP.IMG.merc[o.echo] || '';            // 傭兵的倒影
    if (kind === 'mon' && o.shadeOf) return o.shadeOf === 'mirror' ? heroFile(E.state().p) : FP.IMG.mon[o.shadeOf] || '';   // 誓言之影：舊首領的立繪加白光
    if (kind === 'mon') return FP.IMG.mon[o.type] || 'mon/mon_' + o.type;
    if (kind === 'ally') return o.mid ? FP.IMG.merc[o.mid] : o.type ? (FP.IMG.mon[o.type] || 'mon/mon_' + o.type) : '';
    if (kind === 'npc') return FP.IMG.npc[o.id] || '';
    return '';
  }

  // ---------- 版面 ----------
  function layout() {
    WIDE = window.innerWidth >= 1100 && window.innerHeight >= 600;
    document.body.classList.toggle('wide', WIDE);
    if (WIDE) {
      // 中欄：扣掉左欄 360、右欄 440、邊距；格子 44～52
      const aw = window.innerWidth - 360 - 440 - 48, ah = window.innerHeight - 40;
      CS = Math.max(36, Math.min(52, Math.floor(Math.min(aw, ah) / 15)));
      VIEW = Math.floor(Math.min(aw, ah) / CS); if (VIEW % 2 === 0) VIEW--; VIEW = Math.max(11, Math.min(17, VIEW));
    } else {
      VIEW = window.innerWidth < 480 ? 9 : 11;
      CS = Math.floor(Math.min(43, (Math.min(window.innerWidth, 520) - 20) / VIEW));
    }
    HALF = (VIEW - 1) >> 1;
    document.documentElement.style.setProperty('--cs', CS + 'px');
    document.documentElement.style.setProperty('--view', VIEW);
    curLevel = null;
  }

  function build() {
    mini = $('mini'); miniCtx = mini.getContext('2d');
    // 方向鍵拿掉了：點地圖移動、點怪物攻擊、點自己等待；鍵盤方向鍵照樣能用
    $('btnWait').onclick = () => { stopWalk(); act(() => E.wait()); };
    const sk = $('skills'); sk.innerHTML = '';
    for (let i = 0; i < D.HOTBAR; i++) {
      const b = document.createElement('button');
      b.className = 'skill'; b.id = 'sk' + i;
      b.onclick = () => { stopWalk(); const id = E.state().p.hotbar[i]; if (id) act(() => E.skill(id)); else openSkills(); };
      sk.appendChild(b);
    }
    const belt = $('belt'); belt.innerHTML = '';
    for (let i = 0; i < 4; i++) {
      const b = document.createElement('button');
      b.className = 'pot'; b.id = 'belt' + i;
      b.onclick = () => { stopWalk(); act(() => E.usePotion(i)); };
      belt.appendChild(b);
    }
    $('btnPick').onclick = () => act(E.pickup);
    $('btnStairs').onclick = () => act(E.useStairs);
    $('btnBag').onclick = openBag;
    $('btnSkills').onclick = openSkills;
    $('btnShrineYes').onclick = () => { $('shrineModal').classList.add('hidden'); E.acceptShrine(); render(); };
    $('btnShrineNo').onclick = () => { $('shrineModal').classList.add('hidden'); render(); };
    $('btnEventLater').onclick = () => { $('eventModal').classList.add('hidden'); render(); };
    $('btnEndGo').onclick = () => { E.closeEnding(); $('endingModal').classList.add('hidden'); render(); };
    $('btnAfter').onclick = () => { E.requestAfter(); E.closeEnding(); $('endingModal').classList.add('hidden'); render();
      if (FP.Bridge.on) { openStory(); FP.Bridge.send({}); renderStory(); } };
    // 劇情（只在 LunaTalk 裡顯示）
    $('embedBar').classList.toggle('hidden', !FP.Bridge.on);
    $('btnStory').onclick = () => openStory(null);
    $('btnChat').onclick = () => FP.Bridge.min();
    // 選 AI 模型（共用模組 js/lt-model-ui.js，宿主端 loader/lt-model.js，正本在 xiuxian-panel）＋創角畫面的「回聊天」
    const emb = FP.Bridge.on && window.LTModelUI;
    $('cmTools').classList.toggle('hidden', !FP.Bridge.on);
    $('cmHint').classList.toggle('hidden', !emb);
    $('cmModel').classList.toggle('hidden', !emb);
    $('cmChat').onclick = () => FP.Bridge.min();
    const modelTxt = () => { if (emb) $('cmModel').textContent = '🤖 ' + (LTModelUI.current() || '選擇模型'); };
    if (emb) {
      LTModelUI.init({ post: m => FP.Bridge.post(m), mount: $('embedBar'), before: $('btnChat'), toast: t => { $('aiNote').textContent = t; }, busy: () => !!FP.Bridge.busy, recommend: [
        { family: 'Claude Sonnet 4.5', line: '凌波', note: '劇情、人物最穩，無限卡可用' },
        { family: 'Gemini 3.8 Flash', line: '曙光', note: '點數較低的大模型' },
        { family: 'DeepSeek V4 Pro', line: '凌波', note: '平價推薦，無限卡可用' },
        { family: 'DeepSeek V4 Flash', line: '凌波', note: '最省點數，長時間遊玩首選，無限卡可用' }
      ] });
      $('cmModel').onclick = () => LTModelUI.open();
      FP.Bridge.onModel = modelTxt; modelTxt();
    }
    $('btnStoryClose').onclick = closeStory;
    $('btnStorySend').onclick = storySend;
    $('storyIn').addEventListener('input', () => renderStory(true));
    $('storyIn').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); storySend(); } });
    $('btnTalkAI').onclick = () => { const n = talkNpc; closeTown(); openStory(n); };
    $('btnPrivate').onclick = () => { townTab = 'private'; renderTown(); };
    FP.Bridge.onChange = () => renderStory();
    $('btnTown').onclick = () => { stopWalk(); if (E.useTownPortal()) render(); else render(); };
    $('btnLeaveTown').onclick = closeTown;
    document.querySelectorAll('#townTabs button').forEach(b => b.onclick = () => { townTab = b.dataset.tab; renderTown(); });
    document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => { $(b.dataset.close).classList.add('hidden'); render(); });
    $('btnRespawn').onclick = () => act(E.respawn);
    $('btnNew').onclick = () => { if (twoStep($('btnNew'), '重新開始')) { $('saveModal').classList.add('hidden'); openClassSelect(); } };
    $('btnSave').onclick = openSave;
    $('clFindGo').onclick = () => { $('clFindMsg').textContent = '讀取中…'; FP.Cloud.find($('clFindIn').value).then(e => { $('clFindMsg').textContent = e; }); };
    FP.Cloud.onChange = () => { $('clGlyph').textContent = FP.Cloud.glyph(); $('btnSave').classList.toggle('bad', FP.Cloud.st === 'conflict' || FP.Cloud.st === 'err'); if (!$('saveModal').classList.contains('hidden')) renderCloud(); };
    FP.Cloud.onConflict = () => openCompare('conflict');
    FP.Cloud.onOffer = x => openOffer(x);
    FP.Cloud.onLoaded = () => { stopWalk(); busy = false; queued = null; curLevel = null; lastLogSeq = -1; ['clModal', 'saveModal', 'classModal'].forEach(id => $(id).classList.add('hidden')); render(); };
    $('btnDebug').onclick = () => {
      if (!E.state().p.cheat && !confirm('用了測試按鈕，這個角色就不會上排行榜。確定要升 5 級嗎？')) return;
      E.debugLevels(5); render();
    };
    $('btnRank').onclick = openRank;
    const isoLabel = () => { $('btnIso').textContent = ISO ? '▦ 切換俯視' : '◇ 切換斜角'; };
    isoLabel();
    $('btnIso').onclick = () => { ISO = !ISO; try { localStorage.setItem('fp-iso', ISO ? '1' : '0'); } catch (e) { } isoLabel(); curLevel = null; if (E.state()) render(); };
    $('btnNotice').onclick = openNotice;
    $('btnNoticeClose').onclick = closeNotice;
    FP.Notice.onChange = () => { $('noticeDot').classList.toggle('hidden', !FP.Notice.unread()); if (!$('noticeModal').classList.contains('hidden')) renderNotice(); };
    $('btnRkOn').onclick = () => { const r = E.state().p.rk; FP.Rank.setOn(!r.on); renderRank(); };
    $('btnRkAnon').onclick = () => { const r = E.state().p.rk; FP.Rank.setAnon(!r.anon); renderRank(); };
    FP.Rank.onChange = () => { if (!$('rankModal').classList.contains('hidden')) renderRank(); };
    $('btnDebug').classList.toggle('hidden', !FP.CONFIG.debug.levelUp);
    $('view').addEventListener('click', onTap);
    bindHold();
  }

  // 二次確認（不用 confirm()）
  function twoStep(b, label) {
    if (b.dataset.armed) { delete b.dataset.armed; b.textContent = label; return true; }
    b.dataset.armed = '1'; b.textContent = '再按一次確認';
    setTimeout(() => { if (b.dataset.armed) { delete b.dataset.armed; b.textContent = label; } }, 2500);
    return false;
  }

  // ---------- 行動與兩段動畫 ----------
  let shrineShownAt = '';
  // 結局畫面：選完抉擇三就跳出來（讀檔時沒關掉的也會再跳）
  function showEnding() {
    const S = E.state(); if (!S || !E.endPending() || !$('endingModal').classList.contains('hidden')) return false;
    const en = E.endingInfo(); if (!en) return false;
    stopWalk();
    const eimg = FP.img('end_' + en.id.replace('c15_', ''));   // 四種結局各一張圖（M12-8）
    $('endingModal').style.backgroundImage = eimg ? `linear-gradient(rgba(6, 5, 4, .45), rgba(6, 5, 4, .9) 60%), url("${eimg}")` : '';
    $('endName').textContent = `「${en.name}」`;
    $('endText').innerHTML = en.text.split('\n').map(t => `<p>${esc(t)}</p>`).join('');
    const row = (a, b) => `<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`;
    $('endRecord').innerHTML = row('斷誓者', `${en.who}（${en.cls}）`) + row('等級', 'Lv ' + en.lvl) + row('腐化最深到', en.peak) + row('現在', en.now) +
      en.picks.map(x => row(x.label, x.pick)).join('') + row('一共走了', en.turns + ' 回合');
    $('btnAfter').classList.toggle('hidden', !FP.Bridge.on);
    $('endingModal').classList.remove('hidden');
    return true;
  }
  FP.showEnding = showEnding;
  function checkShrine() {
    if (showEnding()) return;
    if (E.vowPick() && $('townModal').classList.contains('hidden')) { stopWalk(); talkNpc = null; openTalk(['vowreward'], '🛐 守住了誓言', '選一樣祭壇給你的東西。'); return; }
    const sh = E.shrineHere();
    if (!sh) { shrineShownAt = ''; return; }
    const key = E.state().lv.id + ':' + sh.x + ',' + sh.y;
    if (shrineShownAt === key) return;
    shrineShownAt = key; stopWalk();
    if (sh.type === 'oath') { talkNpc = null; openTalk(['oath'], '🛐 誓言祭壇　山上每一區都有一座', '石台上刻著三百年來每一個上山的人的名字。'); return; }
    const t = sh.type === 'candle' ? D.CANDLE : D.SHRINE.types.find(x => x.id === sh.type);
    $('shrineText').innerHTML = `<div class="sh-name">「${esc(t.name)}」</div><div>${esc(t.desc)}</div>` +
      (sh.type === 'candle' ? '<div class="hint">🕯 不用付出代價。祭壇只能使用一次。</div>' : `<div class="cwarn">⛧ 代價：腐化加深（約 ${D.SHRINE.corruption} 點）</div><div class="hint">祭壇只能使用一次。</div>`);
    $('shrineModal').classList.remove('hidden');
  }
  let eventShownAt = '';
  function checkEvent() {
    const ev = E.eventHere();
    if (!ev) { eventShownAt = ''; return false; }
    const key = E.state().lv.id + ':' + ev.x + ',' + ev.y;
    if (eventShownAt === key) return false;
    eventShownAt = key; stopWalk();
    const def = E.eventDef(ev.id);
    $('eventTitle').textContent = `${def.icon} ${def.title}`;
    $('eventText').innerHTML = E.eventText(ev.id).split('\n').map(t => `<p>${esc(t)}</p>`).join('');
    const box = $('eventOpts'); box.innerHTML = '';
    for (const { i, o } of E.eventOptions(ev.id)) {
      const b = document.createElement('button'); b.className = 'ev-opt' + (o.need ? (o.need.maxStage != null || o.need.flag ? ' light' : o.need.stage != null ? ' dark' : '') : '');
      b.innerHTML = `<b>${esc(o.t)}</b>` + (o.d ? `<small>${esc(o.d)}</small>` : '');
      b.onclick = () => {
        $('eventModal').classList.add('hidden'); E.chooseEvent(i); render(); showEnding();
        // 抉擇（含章末）直接交給 AI 演出
        if (FP.Bridge.on && def.choice) { openStory(); FP.Bridge.send({}); renderStory(); }
      };
      box.appendChild(b);
    }
    $('btnEventLater').classList.toggle('hidden', !def.choice);
    $('eventModal').classList.remove('hidden');
    return true;
  }
  function act(fn, done) {
    if (busy) { queued = { fn, done }; return; }
    const r = fn();
    if (!r) { if (done) done(false); return; }
    const S = E.state();
    const fxLen = render();
    if (r === 'talk' || S.talk) { stopWalk(); if (done) done(false); return checkTalk(); }
    if (!S.turnPending) { if (done) done(true); checkTalk(); return; }
    busy = true;
    setTimeout(() => {
      E.finishTurn();
      const fx2 = render();
      setTimeout(() => {
        busy = false;
        checkShrine();
        if (checkEvent()) { stopWalk(); queued = null; return; }
        if (checkTalk()) { stopWalk(); queued = null; return; }
        if (done) done(true);
        if (queued) { const q = queued; queued = null; act(q.fn, q.done); }
      }, Math.max(M_MS, fx2));
    }, Math.max(P_MS, fxLen));
  }

  // ---------- 點擊地圖 ----------
  function tileFromEvent(ev) {
    const r = $('world').getBoundingClientRect();
    if (IL) {
      const X = (ev.clientX - r.left - OX) / IK, Y = (ev.clientY - r.top) / IK;
      return { x: Math.floor((X / R2 + R2 * Y) / CS), y: Math.floor((R2 * Y - X / R2) / CS) };
    }
    return { x: Math.floor((ev.clientX - r.left) / CS), y: Math.floor((ev.clientY - r.top) / CS) };
  }
  // 第一次玩：提示點地圖移動（點過一次就不再出現，記在這台瀏覽器）
  let tapSeen = false; try { tapSeen = localStorage.getItem('fp-taphint') === '1'; } catch (e) { }
  function tapDone() { if (tapSeen) return; tapSeen = true; try { localStorage.setItem('fp-taphint', '1'); } catch (e) { } $('tapHint').classList.add('hidden'); }
  FP.cellAt = (cx, cy) => tileFromEvent({ clientX: cx, clientY: cy });
  function onTap(ev) {
    if (eatClick) { eatClick = false; return; }
    const S = E.state(); if (!S || S.dead) return;
    const { x, y } = tileFromEvent(ev);   // 先算點到哪一格，再收提示（提示收掉版面會往上移）
    tapDone();
    const lv = S.lv, p = S.p;
    if (x < 0 || y < 0 || x >= lv.w || y >= lv.h) return;
    stopWalk();
    if (S.mode === 'target') return act(() => E.castAt(x, y));
    if (E.isTent(x, y)) return openTent();
    const dx = x - p.x, dy = y - p.y;
    const m = lv.vis[x + y * lv.w] ? E.monAt(x, y) : null;
    if (!dx && !dy) {
      const t = lv.map[x + y * lv.w];
      if (t === T.DOWN || t === T.UP || t === T.NEXT) return act(E.useStairs);
      if (E.eventHere()) { eventShownAt = ''; return checkEvent(); }
      if (E.itemsAt(x, y).some(f => f.kind === 'gear')) return act(E.pickup);
      return act(E.wait);
    }
    const near = Math.max(Math.abs(dx), Math.abs(dy)) === 1;
    if (m && E.canShoot(m)) return act(() => E.shoot(m));   // 拿弓：點射程內的敵人就射
    const merc = E.inCamp() && S.allies.find(a => a.mid && a.x === x && a.y === y);
    const npc = E.npcAt(x, y) || (lv.box && lv.box.x === x && lv.box.y === y) || merc;
    if ((m || npc) && near) return act(() => E.move(Math.sign(dx), Math.sign(dy), !!merc));
    if (!lv.seen[x + y * lv.w]) return;
    startWalk(x, y, !!(m || npc), !!npc);
  }
  function note(text) { const S = E.state(); S.log.push({ text, cls: 'warn' }); S.logSeq++; render(); }
  function visibleMonIds() {
    const S = E.state(), lv = S.lv;
    return new Set(lv.mons.filter(m => lv.vis[m.x + m.y * lv.w]).map(m => m.uid));
  }
  // ---------- 走路（M10-2）----------
  // 視野裡沒有敵人時一路走不停頓（一回合照算，只是不等怪物）；按住地圖不放就朝手指／游標一直走
  const WALK_MS = 170;
  const hostileInView = () => { const S = E.state(), lv = S.lv; return lv.mons.some(m => m.hp > 0 && m.faction === 'enemy' && !m.under && lv.vis[m.x + m.y * lv.w]); };
  function startWalk(tx, ty, toMonster, talk, hold) { walk = { tx, ty, toMonster, talk, hold, seen: visibleMonIds(), hp: E.state().p.hp, steps: 0 }; walkStep(); }
  function stopWalk() { walk = null; document.body.classList.remove('walking'); }
  function nextStep(tx, ty) {
    const S = E.state(), lv = S.lv, p = S.p;
    const map = new Uint8Array(lv.map);
    for (let i = 0; i < map.length; i++) if (!lv.seen[i]) map[i] = T.WALL;
    const dist = FP.bfs(map, lv.w, lv.h, tx, ty);
    let best = null, bd = dist[p.x + p.y * lv.w];
    if (bd < 0) return null;
    for (const [dx, dy] of DIR8) {
      const nx = p.x + dx, ny = p.y + dy;
      if (!E.passable(nx, ny) || E.monAt(nx, ny)) continue;
      const d = dist[nx + ny * lv.w];
      if (d >= 0 && d < bd) { bd = d; best = [dx, dy]; }
    }
    return best;
  }
  function walkStep() {
    if (!walk) return;
    const S = E.state(), lv = S.lv, p = S.p, w = walk;
    if (S.dead || (!w.hold && w.steps++ > 40)) return stopWalk();
    if (w.hold) { const c = holdCell(); if (c) { w.tx = c.x; w.ty = c.y; const m = lv.vis[c.x + c.y * lv.w] && E.monAt(c.x, c.y); w.toMonster = !!m; w.talk = false; } }
    const again = () => { if (walk === w) w.hold && !holding ? stopWalk() : walkStep(); };
    if (p.x === w.tx && p.y === w.ty) { if (w.hold) return setTimeout(again, 120); return stopWalk(); }
    const near = Math.max(Math.abs(w.tx - p.x), Math.abs(w.ty - p.y)) <= 1;
    if (w.toMonster && w.hold) {   // 按住在怪物身上：射得到就射、貼身就砍
      const m = E.monAt(w.tx, w.ty);
      if (m && E.canShoot(m)) return act(() => E.shoot(m), () => setTimeout(again, 60));
      if (m && near) return act(() => E.move(Math.sign(w.tx - p.x), Math.sign(w.ty - p.y)), () => setTimeout(again, 60));
    } else if (w.toMonster && near) {
      stopWalk();
      if (w.talk) act(() => E.move(Math.sign(w.tx - p.x), Math.sign(w.ty - p.y), true));
      return;
    }
    const best = nextStep(w.tx, w.ty);
    if (!best) return w.hold ? setTimeout(again, 120) : stopWalk();
    if (!hostileInView() && !busy) {
      // 順走：這一步直接把回合跑完，畫面用等速滑過去，不等怪物
      document.body.classList.add('walking');
      if (!E.move(best[0], best[1])) return stopWalk();
      if (E.state().turnPending) E.finishTurn();
      render(); checkShrine();
      if (checkEvent() || checkTalk()) return stopWalk();
      if (!w.hold) {
        const now = visibleMonIds();
        for (const id of now) if (!w.seen.has(id)) { note('發現敵人，停下腳步。'); return stopWalk(); }
        if (E.state().p.hp < w.hp) return stopWalk();
        w.seen = now;
      }
      return setTimeout(again, WALK_MS);
    }
    document.body.classList.remove('walking');
    act(() => E.move(best[0], best[1]), ok => {
      if (walk !== w || !ok) return stopWalk();
      if (!w.hold) {
        const now = visibleMonIds();
        for (const id of now) if (!w.seen.has(id)) { note('發現敵人，停下腳步。'); return stopWalk(); }
        if (E.state().p.hp < w.hp) return stopWalk();
        w.seen = now;
      }
      again();
    });
  }
  // 按住不放：0.25 秒後進入「一直走」，放開就停；放開時不要再觸發一次點擊
  let holding = false, holdPt = null, holdTimer = 0, eatClick = false;
  function holdCell() { if (!holdPt) return null; const S = E.state(), lv = S.lv, c = tileFromEvent(holdPt); return c.x < 0 || c.y < 0 || c.x >= lv.w || c.y >= lv.h ? null : c; }
  function bindHold() {
    const v = $('view');
    v.addEventListener('pointerdown', ev => {
      if (ev.button > 0) return;
      const S = E.state(); if (!S || S.dead || S.mode === 'target') return;
      holdPt = { clientX: ev.clientX, clientY: ev.clientY };
      clearTimeout(holdTimer);
      holdTimer = setTimeout(() => {
        if (!holdPt) return;
        holding = true; eatClick = true; tapDone();
        const c = holdCell(); if (!c) return;
        stopWalk(); startWalk(c.x, c.y, false, false, true);
      }, 250);
    });
    v.addEventListener('pointermove', ev => { if (holdPt) holdPt = { clientX: ev.clientX, clientY: ev.clientY }; });
    const end = () => { clearTimeout(holdTimer); holdPt = null; if (holding) { holding = false; if (walk && walk.hold) walk.hold = false, walk.tx = E.state().p.x, walk.ty = E.state().p.y; } };
    v.addEventListener('pointerup', end); v.addEventListener('pointercancel', end); v.addEventListener('pointerleave', end);
    v.addEventListener('contextmenu', ev => ev.preventDefault());
  }

  // ---------- 繪製 ----------
  const artOk = {};
  let wpFx = [], pFx = [], pOpen = null;
  // 營地手繪圖上，傳送點和回城門畫的位置跟格子中心有點偏（單位：格），特效對齊畫的位置
  const CAMP_FX = { ash: { wp: [0.19, 0.38], portal: [0.38, -0.42] }, abbey: { wp: [-0.21, 0.38], portal: [0.07, 0.31] }, oasis: { wp: [0.45, 0] } };
  function buildLevel(lv) {
    curLevel = lv;
    const world = $('world'), layer = $('tiles'), plane = $('plane');
    const camp = lv.area.type === 'camp';
    IL = ISO && (!camp || !!(FP.IMG.base && FP.IMG.campIso && FP.IMG.campIso[lv.campId]));   // 營地要有斜角版的圖才用斜角
    IK = WIDE ? 1.3 : 1.05;   // 菱形格子放大一點，人物才不會顯得太小
    document.body.classList.toggle('iso', IL);
    OX = IL ? lv.h * CS * IK / R2 : 0;
    const isoW = (lv.w + lv.h) * CS * IK / R2;
    world.style.width = (IL ? isoW : lv.w * CS) + 'px';
    world.style.height = (IL ? isoW / 2 : lv.h * CS) + 'px';
    plane.style.width = lv.w * CS + 'px'; plane.style.height = lv.h * CS + 'px';
    plane.style.transform = IL ? `translate(${OX}px, 0) scale(${IK}) scale(1, .5) rotate(45deg)` : '';
    layer.style.gridTemplateColumns = `repeat(${lv.w}, ${CS}px)`;
    const art0 = camp && FP.IMG.base ? FP.img((IL ? FP.IMG.campIso : FP.IMG.camp)[lv.campId]) : '';
    const art = art0 && artOk[art0] === true ? art0 : '';
    if (art0 && artOk[art0] === undefined) {
      artOk[art0] = 'wait';
      const im = new Image();
      im.onload = () => { artOk[art0] = true; if (E.state() && E.state().lv === lv) { curLevel = null; render(); } };
      im.onerror = () => { artOk[art0] = false; };
      im.src = art0;
    }
    layer.classList.toggle('campart', !!art || (IL && camp));
    layer.style.backgroundImage = art && !IL ? `url("${art}")` : '';
    layer.style.backgroundSize = art && !IL ? `${lv.w * CS}px ${lv.h * CS}px` : '';
    // 斜角營地：圖本身就是斜角畫的，貼在沒有旋轉的那一層，大小跟菱形地圖一樣
    const ia = $('isoart'); ia.classList.toggle('on', IL && camp && !!art);
    ia.style.backgroundImage = IL && camp && art ? `url("${art}")` : '';
    ia.style.width = world.style.width; ia.style.height = world.style.height;
    layer.innerHTML = '';
    tiles = []; tileCache = [];
    for (let i = 0; i < lv.w * lv.h; i++) {
      const d = document.createElement('div');
      d.className = 'cell void';
      const x = i % lv.w, y = (i / lv.w) | 0;
      d.style.backgroundPosition = `${-(x % 4) * CS}px ${-(y % 4) * CS}px`;
      layer.appendChild(d);
      tiles.push(d); tileCache.push({ cls: 'cell void', txt: '' });
    }
    $('ents').innerHTML = '';
    blocks = [];
    if (IL && !camp) {
      // 牆：只立起旁邊有路的那幾格，畫成有頂面和兩個側面的方塊
      const st = STYLE[lv.area.style] || (lv.area.type === 'field' ? STYLE.wild : STYLE.crypt);
      const tf = FP.IMG.base && FP.IMG.tex[st[1]];
      const wtx = tf ? `url("${new URL(FP.IMG.base + 'tex/' + tf + '.webp', document.baseURI).href}")` : 'none';
      const Wd = CS * IK * R2, Hd = Wd / 2, Hw = CS * WALL_H;
      for (let i = 0; i < lv.w * lv.h; i++) {
        if (lv.map[i] !== T.WALL) continue;
        const x = i % lv.w, y = (i / lv.w) | 0;
        let edge = false;
        for (const [dx, dy] of DIR8) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < lv.w && ny < lv.h && lv.map[nx + ny * lv.w] !== T.WALL) { edge = true; break; } }
        if (!edge) continue;
        const d = document.createElement('div'); d.className = 'wblk hidden';
        d.style.width = Wd + 'px'; d.style.height = Hd + Hw + 'px';
        d.style.transform = `translate(${pj(x * CS, (y + 1) * CS)[0]}px, ${pj(x * CS, y * CS)[1] - Hw}px)`;
        d.style.zIndex = 10 + (x + y) * 2;
        d.style.setProperty('--wtx', wtx);
        const h2 = Hd / 2;
        d.innerHTML = `<i class="wl" style="clip-path:polygon(0 ${h2}px,50% ${Hd}px,50% ${Hd + Hw}px,0 ${h2 + Hw}px)"></i>` +
          `<i class="wr" style="clip-path:polygon(50% ${Hd}px,100% ${h2}px,100% ${h2 + Hw}px,50% ${Hd + Hw}px)"></i>` +
          `<i class="wt" style="clip-path:polygon(50% 0,100% ${h2}px,50% ${Hd}px,0 ${h2}px)"></i>`;
        $('ents').appendChild(d); blocks.push({ i, x, y, d, cls: '' });
      }
    }
    // 傳送點特效：法陣、光柱、光點（地圖上每個傳送點一組）
    $('fx').innerHTML = ''; $('ufx').innerHTML = '';
    const fx = IL ? $('ufx') : $('fx'); wpFx = [];   // 斜角視角：特效改放在站著的那一層
    const at = (d, cx, cy) => { const [X, Y] = IL ? pj(cx * CS, cy * CS) : [cx * CS, cy * CS]; d.style.left = X + 'px'; d.style.top = Y + 'px'; };
    const off = (art && !IL && CAMP_FX[lv.campId]) || {}, ow = off.wp || [0, 0], op = off.portal || [0, 0];
    for (let i = 0; i < lv.w * lv.h; i++) if (lv.map[i] === T.WP) {
      const d = document.createElement('div');
      d.className = 'wpfx hidden';
      at(d, (i % lv.w) + 0.5 + ow[0], ((i / lv.w) | 0) + 0.5 + ow[1]);
      d.innerHTML = '<i class="wp-glow"></i><i class="wp-ring"></i><i class="wp-ring2"></i><i class="wp-beam"></i><i class="wp-sp s1"></i><i class="wp-sp s2"></i><i class="wp-sp s3"></i><i class="wp-sp s4"></i><b class="wp-lb">傳送點</b>';
      fx.appendChild(d); wpFx.push({ i, d, cls: '' });
    }
    // 回城門：營地那道（熄／亮）＋在地城開的那道（位置跟著 S.portal）
    const mkGate = () => {
      const d = document.createElement('div'); d.className = 'pfx hidden';
      d.innerHTML = '<i class="pg-mute"></i><i class="pg-glow"></i><i class="pg-door"><i class="pg-swirl"></i></i><i class="wp-sp s1"></i><i class="wp-sp s2"></i><i class="wp-sp s3"></i><b class="wp-lb"></b>';
      fx.appendChild(d); return d;
    };
    pFx = [];
    for (let i = 0; i < lv.w * lv.h; i++) if (lv.map[i] === T.PORTAL) {
      const d = mkGate(); at(d, (i % lv.w) + 0.5 + op[0], ((i / lv.w) | 0) + 0.5 + op[1]);
      pFx.push({ i, d, cls: '' });
    }
    pOpen = lv.area.type === 'camp' ? null : { d: mkGate(), cls: '', at: -1 };
    // 灰燼哨站的大帳篷：底下標「帳篷」，點了可以邀人（M7-4b）
    if (lv.area.type === 'camp') {
      const done = new Set();
      for (let i = 0; i < lv.w * lv.h; i++) {
        const x = i % lv.w, y = (i / lv.w) | 0;
        if (done.has(i) || !E.isTent(x, y)) continue;
        let x0 = x, x1 = x, y1 = y; const q = [i]; done.add(i);
        while (q.length) { const j = q.pop(), cx = j % lv.w, cy = (j / lv.w) | 0; x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); y1 = Math.max(y1, cy);
          for (const [dx, dy] of DIR8) { const k = (cx + dx) + (cy + dy) * lv.w; if (!done.has(k) && E.isTent(cx + dx, cy + dy)) { done.add(k); q.push(k); } } }
        const d = document.createElement('div'); d.className = 'tentfx';
        at(d, (x0 + x1 + 1) / 2, y1 + 0.5);
        d.innerHTML = `<b class="wp-lb">${tentLabel()}</b>`; fx.appendChild(d);
      }
    }
    sprites.clear();
    world.classList.add('noanim');
  }
  // 區域畫面樣式：地板 class、牆 class、牆上的裝飾字
  const STYLE = {
    wild:  ['f-floor', 'f-wall', ['🌲', '🌳', '🌲', '']],
    swamp: ['sw-floor', 'sw-wall', ['🌳', '', '🍂', '']],
    ruin:  ['r-floor', 'r-wall', ['🧱', '', '🏚️', '']],
    crypt: ['d-floor', 'd-wall', ['', '', '', '']],
    sewer: ['s-floor', 's-wall', ['', '', '', '']],
    yard:  ['y-floor', 'y-wall', ['', '🕯️', '', '']],
    abbey: ['a-floor', 'a-wall', ['', '', '', '']],
    // 第 2 章
    sand:   ['sa-floor', 'sa-wall', ['🌵', '', '', '']],
    well:   ['we-floor', 'we-wall', ['', '', '', '']],
    canal:  ['ca-floor', 'ca-wall', ['', '🪨', '', '']],
    city:   ['ci-floor', 'ci-wall', ['', '', '🏺', '']],
    mine:   ['mi-floor', 'mi-wall', ['', '💎', '', '']],
    tomb:   ['to-floor', 'to-wall', ['', '⚱️', '', '']],
    palace: ['pa-floor', 'pa-wall', ['', '', '', '']],
    // 第 3 章
    dock:   ['dk-floor', 'dk-wall', ['', '⚓', '', '']],
    wreck:  ['wr-floor', 'wr-wall', ['', '', '🪵', '']],
    port:   ['po-floor', 'po-wall', ['', '', '', '🏮']],
    hosp:   ['ho-floor', 'ho-wall', ['', '🕯️', '', '']],
    fishv:  ['fv-floor', 'fv-wall', ['', '', '🪵', '']],
    bog:    ['bo-floor', 'bo-wall', ['🌳', '', '🌳', '']],
    grove:  ['gr-floor', 'gr-wall', ['', '🌿', '', '']],
    // 第 4 章（M11-3）
    mirror: ['mr-floor', 'mr-wall', ['', '', '', '']],
    sunk:   ['sk-floor', 'sk-wall', ['', '🕯️', '', '']],
    invcity:['iv-floor', 'iv-wall', ['', '', '🏮', '']],
    prison: ['pr-floor', 'pr-wall', ['', '⛓️', '', '']],
    memory: ['me-floor', 'me-wall', ['', '🖼️', '', '']],
    throne: ['th-floor', 'th-wall', ['', '', '🕯️', '']],
    abyss:  ['ab-floor', 'ab-wall', ['', '', '', '']],
    // 第 5 章（M12-3）
    snow:      ['sn-floor', 'sn-wall', ['🌲', '', '🪨', '']],
    swordtomb: ['sd-floor', 'sd-wall', ['', '🗡️', '', '']],
    holycity:  ['hy-floor', 'hy-wall', ['', '', '🕯️', '']],
    heaven:    ['hv-floor', 'hv-wall', ['', '', '', '']],
    belltower: ['bt-floor', 'bt-wall', ['', '🔔', '', '']],
    hall:      ['hl-floor', 'hl-wall', ['', '', '', '']],
    peak:      ['pk-floor', 'pk-wall', ['', '', '', '']]
  };
  function tileLook(lv, i) {
    const t = lv.map[i], type = lv.area.type, field = type === 'field', v = lv.variant[i];
    if (type === 'camp') {
      const ab = lv.campId === 'abbey';
      if (t === T.WALL) return [ab ? 'a-wall' : 'c-wall', ''];
      const base = v === 4 ? (ab ? 'carpet' : 'c-ash') : (ab ? 'a-floor' : 'c-floor');
      const look = (D.CAMPS[lv.campId] || {}).look || {}, art = $('tiles').classList.contains('campart');
      if (t === T.TENT) return [base + ' deco', art ? '' : look.T || '⛺'];
      if (t === T.FIRE) return lv.altar && lv.altar.x + lv.altar.y * lv.w === i ? [base + ' fire altar', art ? '' : look.A || '⛧'] : [base + ' fire', art ? '' : look.F || '🔥'];
      if (t === T.BOX) return [base + ' deco', art ? '' : '📦'];
      if (t === T.PORTAL) return [base + ' portal' + (E.state().portal ? '' : ' off'), ''];
      if (t === T.WP) return [base + ' wp', ''];
      if (t === T.DOWN) return [base + ' stair', '▼'];
      return [base, ''];
    }
    const st = STYLE[lv.area.style] || (field ? STYLE.wild : STYLE.crypt);
    if (t === T.WALL) return [st[1], st[2][v] || ''];
    if (t === T.WATER) return [lv.area.style === 'sewer' ? 'water sewer' : 'water', v === 0 && !document.body.classList.contains('tx') ? '〰' : ''];
    const base = st[0];
    if (t === T.DOWN) return [base + ' stair', '▼'];
    if (t === T.UP) return [base + ' stair', '▲'];
    if (t === T.NEXT) return [base + ' stair', '»'];
    if (t === T.WP) return [base + ' wp' + (E.state().wps.includes(lv.id) ? '' : ' off'), ''];
    if (t === T.QUICK) return [base + ' quick', ''];
    if (t === T.HOLY) return [base + ' holyt', ''];
    if (t === T.TIDE) { const ti = E.tideInfo(); return [base + ' tide' + (ti && ti.warn ? ' tidewarn' : ''), '']; }
    if (t === T.SEA) return lv.area.style === 'abyss' ? ['water abyssvoid', ''] : ['water sea', ''];   // 倒影翻進深淵的地板
    return [base, ''];
  }
  // 某一格中心在螢幕上的位置（測試和之後的功能用）
  FP.screenOf = (x, y) => { const r = $('world').getBoundingClientRect(); const [X, Y] = IL ? pj((x + 0.5) * CS, (y + 0.5) * CS) : [(x + 0.5) * CS, (y + 0.5) * CS]; return [r.left + X, r.top + Y]; };
  const posG = (x, y) => `translate(${x * CS}px, ${y * CS}px)`;   // 貼在地板上的東西
  const pos = (x, y) => { if (!IL) return posG(x, y); const [X, Y] = pj((x + 0.5) * CS, (y + 0.5) * CS); return `translate(${X - CS / 2}px, ${Y - CS * 0.9}px)`; };   // 站著的東西

  function placeSprite(id, x, y, ch, cls, instant, pic, look) {
    let el = sprites.get(id);
    if (!el) {
      el = document.createElement('div');
      el.innerHTML = '<span class="body"></span><span class="badge"></span>';
      el.firstChild.style.setProperty('--idel', (-Math.random() * 2.8).toFixed(2) + 's');
      el.firstChild.style.setProperty('--idur', (2.4 + Math.random() * 0.9).toFixed(2) + 's');
      $('ents').appendChild(el);
      sprites.set(id, el);
      instant = true;
    }
    if (el.dataset.hidden) instant = true;
    if (instant) el.style.transition = 'none';
    el.style.transform = pos(x, y);
    if (instant) { void el.offsetWidth; el.style.transition = ''; }
    delete el.dataset.hidden;
    const fu = FP.fullPic(pic);
    if (fu) {
      pic = fu;
      // 有正面／背面／側面三張圖的人物：照移動方向換圖（往上走看背影、往下看正面、正左右看側面）
      const base = fu.slice(5);
      if (FP.IMG.dirs && FP.IMG.dirs.has(base)) {
        const px = el.dataset.x != null ? +el.dataset.x : x, py = el.dataset.y != null ? +el.dataset.y : y;
        if (!instant && (x !== px || y !== py)) faceTo(el, x - px, y - py);
        else if (look) lookAt(el, look[0] - x, look[1] - y);
        pic = fu + ({ b: '_b', s: '_s' }[el._face] || '');
      }
    }
    const u = pic ? FP.img(pic) : '';
    el.className = 'spr ' + cls + (u && !el.dataset.bad ? ' pic' : '') + (fu && !el.dataset.bad ? ' full' : '');
    if (fu) {
      // 全身立繪：下面一排擋住上面一排、往左走就翻面、每走一步晃一下
      el.style.zIndex = IL ? 10 + (x + y) * 2 + 1 : 10 + y;
      const px = el.dataset.x != null ? +el.dataset.x : x, py = el.dataset.y != null ? +el.dataset.y : y;
      const sx = IL ? (x - px) - (y - py) : x - px;   // 畫面上往左還是往右
      if (sx < 0) el.style.setProperty('--fx', -1); else if (sx > 0) el.style.setProperty('--fx', 1);
      else if (look && el._lookX) el.style.setProperty('--fx', el._lookX);
      if (!instant && (x !== px || y !== py)) { el._alt = !el._alt; el.classList.remove('step', 'alt'); void el.offsetWidth; el.classList.add('step'); if (el._alt) el.classList.add('alt'); clearTimeout(el._st); el._st = setTimeout(() => el.classList.remove('step', 'alt'), 400); }
      el.dataset.x = x; el.dataset.y = y;
    } else el.style.zIndex = IL ? 10 + (x + y) * 2 + 1 : '';
    if (fu && FP.IMG.dirs && FP.IMG.dirs.has(fu.slice(5))) preloadDirs(fu.slice(5));
    if (u && el.dataset.pu !== u) {
      el.dataset.pu = u; delete el.dataset.bad;
      el.firstChild.style.backgroundImage = `url("${u}")`;
      const probe = new Image(); probe.onerror = () => { el.dataset.bad = '1'; el.classList.remove('pic'); }; probe.src = u;
    }
    if (el.firstChild.textContent !== ch) el.firstChild.textContent = ch;
    return el;
  }

  // 面向：格子方向換成畫面方向。上面是背影、下面是正面、水平是側面
  function faceTo(el, dx, dy) {
    if (!dx && !dy) return;
    const sx = IL ? dx - dy : dx, sy = IL ? dx + dy : dy;
    el._face = sy < 0 ? 'b' : sy > 0 ? 'f' : 's';
  }
  // 站著不動的人轉頭看某一點（營地 NPC 看玩家）；look 是 null 時轉回正面
  function lookAt(el, dx, dy) {
    const sx = IL ? dx - dy : dx, sy = IL ? dx + dy : dy;
    if (Math.abs(sx) > Math.abs(sy) * 1.6) el._face = 's'; else el._face = sy < 0 ? 'b' : 'f';
    el._lookX = sx < 0 ? -1 : sx > 0 ? 1 : 0;
  }
  // 預先載入三個方向的圖，換方向時不會閃一下
  const preDir = new Set();
  function preloadDirs(base) { if (preDir.has(base)) return; preDir.add(base); for (const suf of ['', '_s', '_b']) { const im = new Image(); im.src = FP.img('full/' + base + suf); } }

  function targetCells(S) {
    if (S.mode !== 'target') return null;
    const sk = D.SKILLS[S.pending], p = S.p, lv = S.lv, out = new Set();
    if (sk.type === 'dir') {
      const r = sk.id === 'charge' ? sk.v(E.sl(sk.id)).steps : sk.id === 'rift' ? 4 : 1;
      for (const [dx, dy] of DIR8) for (let i = 1; i <= r; i++) {
        const x = p.x + dx * i, y = p.y + dy * i;
        if (!E.passable(x, y)) break;
        out.add(x + y * lv.w);
      }
      return out;
    }
    const r = E.skillRange(sk.id);
    for (let y = p.y - r; y <= p.y + r; y++) for (let x = p.x - r; x <= p.x + r; x++) {
      if (x < 0 || y < 0 || x >= lv.w || y >= lv.h) continue;
      const i = x + y * lv.w;
      if (lv.vis[i] && lv.map[i] !== T.WALL && !(x === p.x && y === p.y)) out.add(i);
    }
    return out;
  }

  // 回傳本次特效需要的時間（毫秒），讓回合等它播完
  function render() {
    const S = E.state(), lv = S.lv, p = S.p;
    if (curLevel !== lv) buildLevel(lv);
    const inRange = targetCells(S);

    const itemAt = new Map();
    for (const f of lv.items) itemAt.set(f.x + f.y * lv.w, f);
    for (let i = 0; i < lv.w * lv.h; i++) {
      let cls = 'cell void', txt = '';
      if (lv.seen[i]) {
        const look = tileLook(lv, i);
        cls = 'cell ' + look[0] + (lv.vis[i] ? '' : ' fog');
        txt = look[1];
        const f = itemAt.get(i);
        if (f) {
          const ik = FP.itemKey(f.kind === 'gold' ? f : f.item);
          if (FP.IMG.base && FP.IMG.icons.has(ik)) { txt = ''; cls += ' gicn ic-' + ik; }
          else txt = f.kind === 'gold' ? '💰' : f.item.ch;
          if (f.kind === 'gear') cls += ' it-' + f.item.rarity;
        }
        if (lv.shrine && lv.shrine.x + lv.shrine.y * lv.w === i && lv.shrine.type === 'oath') { txt = '🛐'; cls += ' shrine candle' + (lv.shrine.used ? ' used' : ''); }
        else if (lv.shrine && lv.shrine.x + lv.shrine.y * lv.w === i && lv.shrine.type === 'candle') { txt = lv.shrine.used ? '🪔' : '🕯️'; cls += ' shrine candle' + (lv.shrine.used ? ' used' : ''); }
        else if (lv.shrine && lv.shrine.x + lv.shrine.y * lv.w === i) { const si = FP.IMG.base && FP.IMG.icons.has('it_shrine'); txt = si ? '' : '⛧'; cls += ' shrine' + (lv.shrine.used ? ' used' : '') + (si ? ' gicn ic-it_shrine' : ''); }
        if (S.portal && S.portal.id === lv.id && S.portal.x + S.portal.y * lv.w === i) { txt = ''; cls += ' portal'; }
        if (lv.event && !lv.event.used && lv.event.x + lv.event.y * lv.w === i) { txt = D.EVENTS[lv.event.id].icon; cls += ' event' + (D.EVENTS[lv.event.id].choice ? ' choice' : ''); }
        if (inRange && inRange.has(i)) cls += ' inrange';
      }
      const c = tileCache[i];
      if (c.cls !== cls) { tiles[i].className = cls; c.cls = cls; }
      if (c.txt !== txt) {
        if (IL) { tiles[i].textContent = ''; if (txt && !cls.includes('-wall')) tiles[i].dataset.t = txt; else delete tiles[i].dataset.t; }
        else { tiles[i].textContent = txt; delete tiles[i].dataset.t; }
        c.txt = txt;
      }
    }
    // 斜角視角的牆：看過才出現；擋在主角前面、離得近的牆變半透明（跟暗黑一樣）
    for (const b of blocks) {
      const cls = 'wblk' + (lv.seen[b.i] ? '' : ' hidden') + (lv.vis[b.i] ? '' : ' fog') +
        (b.x + b.y > p.x + p.y && Math.max(Math.abs(b.x - p.x), Math.abs(b.y - p.y)) <= 3 ? ' see' : '');
      if (b.cls !== cls) { b.d.className = cls; b.cls = cls; }
    }

    // 傳送點：看過才顯示；營地一律啟動，其他地方要先踩過才亮
    const wpOn = lv.area.type === 'camp' || S.wps.includes(lv.id);
    for (const w of wpFx) {
      const cls = 'wpfx' + (lv.seen[w.i] ? '' : ' hidden') + (wpOn ? ' on' : ' off') + (lv.vis[w.i] || lv.area.type === 'camp' ? '' : ' dim');
      if (w.cls !== cls) { w.d.className = cls; w.cls = cls; }
    }

    for (const g of pFx) {
      const on = !!S.portal, cls = 'pfx' + (lv.seen[g.i] ? '' : ' hidden') + (on ? ' on' : ' off');
      if (g.cls !== cls) { g.d.className = cls; g.cls = cls; g.d.lastChild.textContent = on ? '回城門' : '回城門（未開啟）'; }
    }
    if (pOpen) {
      const here = S.portal && S.portal.id === lv.id, at = here ? S.portal.x + S.portal.y * lv.w : -1;
      const cls = 'pfx on' + (here && lv.seen[at] ? '' : ' hidden') + (here && !lv.vis[at] ? ' dim' : '');
      if (at !== pOpen.at && here) { const [X, Y] = IL ? pj((S.portal.x + 0.5) * CS, (S.portal.y + 0.5) * CS) : [(S.portal.x + 0.5) * CS, (S.portal.y + 0.5) * CS]; pOpen.d.style.left = X + 'px'; pOpen.d.style.top = Y + 'px'; pOpen.d.lastChild.textContent = '回城門'; }
      pOpen.at = at;
      if (pOpen.cls !== cls) { pOpen.d.className = cls; pOpen.cls = cls; }
    }

    // 地面效果（火牆、隕火警示）
    const g = $('ground'); g.innerHTML = '';
    for (const gd of lv.ground) if (lv.seen[gd.x + gd.y * lv.w]) {
      const d = document.createElement('div'); d.className = 'gfx firewall'; d.style.transform = posG(gd.x, gd.y);
      d.innerHTML = '<span>🔥</span>'; g.appendChild(d);
    }
    for (const c of lv.corpses || []) {
      if (!lv.vis[c.x + c.y * lv.w]) continue;
      const d = document.createElement('div'); d.className = 'gfx corpse'; d.style.transform = posG(c.x, c.y); d.textContent = '🦴'; g.appendChild(d);
    }
    for (const h of lv.hazard || []) {
      const d = document.createElement('div'); d.className = 'gfx crack'; d.style.transform = posG(h.x, h.y); g.appendChild(d);
    }
    for (const mp of lv.mpend || []) for (const [x, y] of mp.cells) {
      const d = document.createElement('div'); d.className = 'gfx warn ' + (mp.c === 'cold' ? 'cold' : mp.c === 'holy' ? 'holy' : 'sand'); d.style.transform = posG(x, y); g.appendChild(d);
    }
    { const vs = E.vowState(); if (vs && vs.door) {   // 騎士的誓言：那扇門
      const d = document.createElement('div'); d.className = 'gfx oathdoor'; d.style.transform = posG(vs.door.x, vs.door.y); d.textContent = '🚪'; g.appendChild(d); } }
    for (const tp of lv.traps || []) {
      const d = document.createElement('div'); d.className = 'gfx trap'; d.style.transform = posG(tp.x, tp.y); d.textContent = '🪤'; g.appendChild(d);
    }
    for (const r of lv.rain || []) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const d = document.createElement('div'); d.className = 'gfx warn rain'; d.style.transform = posG(r.x + dx, r.y + dy); g.appendChild(d);
    }
    for (const pd of lv.pend) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const d = document.createElement('div'); d.className = 'gfx warn'; d.style.transform = posG(pd.x + dx, pd.y + dy); g.appendChild(d);
    }

    const world = $('world');
    if (IL) { const [X, Y] = pj((p.x + 0.5) * CS, (p.y + 0.5) * CS); world.style.transform = `translate(${VIEW * CS / 2 - X}px, ${VIEW * CS / 2 - Y + CS * 0.35}px)`; }
    else world.style.transform = `translate(${(HALF - p.x) * CS}px, ${(HALF - p.y) * CS}px)`;
    if (world.classList.contains('noanim')) { void world.offsetWidth; world.classList.remove('noanim'); }

    const blink = S.fx.some(f => f.k === 'blink');
    if (blink) { world.style.transition = 'none'; void world.offsetWidth; world.style.transition = ''; }
    const alive = new Set(['p']);
    let pcls = 'player';
    if (p.aura === 'might') pcls += ' aura-might';
    if (p.aura === 'judgement') pcls += ' aura-judge';
    if (p.buffs.frost) pcls += ' buff-frost';
    if (p.buffs.aegis) pcls += ' buff-aegis';
    if (p.status.slow) pcls += ' slowed';
    if (p.buffs.avatar) pcls += ' avatar';
    const pel = placeSprite('p', p.x, p.y, p.buffs.avatar ? '😈' : D.CLASSES[p.cls].ch, pcls, blink, p.buffs.avatar ? '' : heroFile(p));
    const pb = (p.status.slow ? '🐌' : '') + (p.status.burn ? '🔥' : '') + (p.status.poison ? '🤢' : '') + (p.status.hexed ? '🪬' : '') + (p.status.stuck ? '⏳' : '') + (p.plague ? '🦠' : '');
    if (pel.lastChild.textContent !== pb) pel.lastChild.textContent = pb;
    for (const a of S.allies) {
      alive.add(a.uid);
      const el = placeSprite(a.uid, a.x, a.y, a.ch, 'ally' + (a.status.slow ? ' slowed' : '') + (a.status.poison ? ' poisoned' : ''), false, sprFile('ally', a));
      el.style.setProperty('--hp', Math.max(0, a.hp / a.maxhp));
    }
    for (const n of E.npcs()) {
      const id = 'npc-' + n.id; alive.add(id);
      const near = Math.max(Math.abs(n.x - p.x), Math.abs(n.y - p.y)) <= 4;   // 玩家走近時 NPC 會轉向玩家
      const el = placeSprite(id, n.x, n.y, n.ch, 'npc', false, sprFile('npc', n), near ? [p.x, p.y] : [n.x + (IL ? 1 : 0), n.y + 1]);
      if (el.lastChild.textContent !== n.name) el.lastChild.textContent = n.name;
    }
    for (const m of lv.mons) {
      alive.add(m.uid);
      if (!lv.vis[m.x + m.y * lv.w] || m.hidden || m.under) {   // 埋在沙裡、潛在水底的也看不到
        const el = sprites.get(m.uid);
        if (el) { el.dataset.hidden = '1'; el.className = 'spr gone'; }
        continue;
      }
      let cls = 'mon' + (m.boss ? ' boss' : '') + (m.elite ? ' elite' : m.minion ? ' minion' : '') + (S.target === m ? ' targeted' : '');
      if (m.faction === 'neutral') cls += ' kneel';
      if (m.faction === 'watch') cls += ' watch';
      if (m.type === 'mirror' || m.echo) cls += ' mirrored';
      if (m.shadeOf) cls += ' shade';
      if (m.status.rot) cls += ' rotting';
      if (m.status.freeze) cls += ' frozen';
      else if (m.status.slow) cls += ' slowed';
      if (inRange && inRange.has(m.x + m.y * lv.w)) cls += ' aimable';
      const el = placeSprite(m.uid, m.x, m.y, m.ch, cls, false, sprFile('mon', m));
      el.style.setProperty('--hp', Math.max(0, m.hp / m.maxhp));
      const badge = (m.faction === 'watch' ? '⚖' : '') + (m.raged ? '💢' : '') + (m.status.freeze ? '🧊' : '') + (m.status.stun ? '💫' : '') + (m.status.burn ? '🔥' : '');
      if (el.lastChild.textContent !== badge) el.lastChild.textContent = badge;
    }
    const fxLen = playFx(S);
    for (const [id, el] of sprites) if (!alive.has(id)) { sprites.delete(id); el.remove(); }

    applyDock();
    $('stage').classList.toggle('storm', !!lv.storm);
    if (FP.Rank) FP.Rank.soon();
    const lt = $('light');
    if (lt) {
      const cx = (HALF + 0.5) * CS, camp = lv.area.type === 'camp', r0 = (camp ? 5 : 2.6) * CS, r1 = (camp ? 9 : 5.2) * CS;
      lt.style.background = `radial-gradient(circle at ${cx}px ${cx}px, rgba(0,0,0,0) ${r0}px, rgba(0,0,0,.42) ${(r0 + r1) / 2}px, rgba(0,0,0,.78) ${r1}px)`;
    }
    renderMini(S);
    renderHud(S);
    renderLog(S);
    $('deathModal').classList.toggle('hidden', !S.dead);
    document.body.classList.toggle('targeting', S.mode === 'target');
    $('tapHint').classList.toggle('hidden', tapSeen);
    return fxLen;
  }

  function later(ms, fn) { if (ms > 0) setTimeout(fn, ms); else fn(); }
  function addEnt(cls, x, y, html, life) {
    const d = document.createElement('div');
    const flat = IL && /^(area|trail)\b/.test(cls);   // 範圍、殘影貼在地板上
    d.className = cls; d.style.transform = flat ? posG(x, y) : pos(x, y);
    if (html != null) d.innerHTML = html;
    if (IL && !flat) d.style.zIndex = 10 + (x + y) * 2 + 1;
    (flat ? $('ground') : $('ents')).appendChild(d);
    setTimeout(() => d.remove(), life);
    return d;
  }

  // 受傷：那一格上的立繪閃紅、晃一下（暴擊晃久一點）
  function hurtAt(x, y, crit) {
    for (const el of sprites.values()) {
      if (el.dataset.x != x || el.dataset.y != y || el.classList.contains('dying')) continue;
      const b = el.firstChild; if (b.classList.contains('lunge')) continue;
      b.classList.remove('hurt', 'crit'); void b.offsetWidth; b.classList.add('hurt'); if (crit) b.classList.add('crit');
      clearTimeout(b._ht); b._ht = setTimeout(() => b.classList.remove('hurt', 'crit'), crit ? 440 : 320);
    }
  }
  // 倒下：從身上飄起火星或灰燼
  function ashAt(x, y, n, delay, kind) {
    if (!(x >= 0)) return;
    const d = addEnt('ash' + (kind ? ' ' + kind : ''), x, y, '', delay + 1500);
    let h = '';
    for (let i = 0; i < n; i++) {
      const ax = (Math.random() * 0.8 - 0.4) * CS, ay = -(0.2 + Math.random() * 0.9) * CS;
      h += `<i style="--ax:${ax.toFixed(1)}px;--ay:${ay.toFixed(1)}px;--adx:${((Math.random() - .5) * 0.5 * CS).toFixed(1)}px;--ad:${(700 + Math.random() * 600) | 0}ms;--ae:${(delay + Math.random() * 300) | 0}ms"></i>`;
    }
    d.innerHTML = h;
  }

  function playFx(S) {
    const list = S.fx.splice(0);
    let end = 0;
    for (const f of list) {
      const dl = f.delay || 0;
      if (f.k === 'lunge') {
        end = Math.max(end, dl + 200);
        later(dl, () => {
          const el = sprites.get(f.who); if (!el) return;
          const b = el.firstChild;
          if (el.dataset.pu && FP.IMG.dirs) {   // 攻擊時轉向目標
            const m = el.dataset.pu.match(/full\/([^/?]+?)(_s|_b)?\.webp/);
            if (m && FP.IMG.dirs.has(m[1])) {
              faceTo(el, f.dx, f.dy);
              const u2 = FP.img('full/' + m[1] + ({ b: '_b', s: '_s' }[el._face] || ''));
              if (u2 !== el.dataset.pu) { el.dataset.pu = u2; b.style.backgroundImage = `url("${u2}")`; }
              const sx = IL ? f.dx - f.dy : f.dx; if (sx) el.style.setProperty('--fx', sx < 0 ? -1 : 1);
            }
          }
          const lx = IL ? (f.dx - f.dy) * IK / R2 : f.dx, ly = IL ? (f.dx + f.dy) * IK / (2 * R2) : f.dy;
          b.style.setProperty('--lx', lx * CS * 0.35 + 'px');
          b.style.setProperty('--ly', ly * CS * 0.35 + 'px');
          b.classList.remove('lunge', 'hurt', 'crit'); void b.offsetWidth; b.classList.add('lunge');
          clearTimeout(b._lt); b._lt = setTimeout(() => b.classList.remove('lunge'), 300);
        });
      } else if (f.k === 'float') {
        end = Math.max(end, dl + 200);
        later(dl, () => {
          const d = addEnt('float ' + f.c + (f.big ? ' big' : ''), f.x, f.y, '<span></span>', 900);
          d.firstChild.textContent = f.t;
          if (!/^(heal|miss|corrupt)$/.test(f.c)) hurtAt(f.x, f.y, f.c === 'crit' || f.big);
        });
      } else if (f.k === 'die') {
        const el = sprites.get(f.uid); if (!el) continue;
        sprites.delete(f.uid);
        end = Math.max(end, dl + 200);
        later(dl, () => {
          const boss = el.classList.contains('boss'), full = el.classList.contains('full');
          el.firstChild.classList.remove('lunge', 'hurt', 'crit');
          el.className += ' dying';
          if (full) ashAt(+el.dataset.x, +el.dataset.y, boss ? 22 : 10, boss ? 0 : 280, el.classList.contains('mon') ? '' : 'dark');
          setTimeout(() => el.remove(), boss ? 1350 : 750);
        });
      } else if (f.k === 'proj') {
        const ms = f.ms || Math.max(120, 40 * Math.max(Math.abs(f.x1 - f.x0), Math.abs(f.y1 - f.y0)));
        end = Math.max(end, dl + ms);
        later(dl, () => {
          const d = addEnt('proj' + (f.fall ? ' fall' : ''), f.x0, f.y0, '<span></span>', ms + 60);
          d.firstChild.textContent = f.ch;
          if (f.arrow && f.ch === '➶') d.firstChild.style.rotate = (Math.atan2(f.y1 - f.y0, f.x1 - f.x0) * 180 / Math.PI + 45) + 'deg';
          d.style.transitionDuration = ms + 'ms';
          void d.offsetWidth;
          d.style.transform = pos(f.x1, f.y1);
        });
      } else if (f.k === 'area') {
        end = Math.max(end, dl + 250);
        later(dl, () => {
          f.cells.forEach(([x, y], i) => {
            const d = addEnt('area ' + f.c + (f.slash ? ' slash' : ''), x, y, null, 700);
            if (f.ring) d.style.animationDelay = (Math.max(Math.abs(x - S.p.x), Math.abs(y - S.p.y)) * 50) + 'ms';
          });
        });
      } else if (f.k === 'trail') {
        f.cells.forEach(([x, y], i) => addEnt('trail ' + f.c, x, y, `<span>${esc(f.ch || D.CLASSES[S.p.cls].ch)}</span>`, 500));
      } else if (f.k === 'spin') {
        const el = sprites.get('p'); if (!el) continue;
        const b = el.firstChild; b.classList.remove('spin'); void b.offsetWidth; b.classList.add('spin');
        end = Math.max(end, 260);
      } else if (f.k === 'shake') {
        later(dl, () => { const v = $('view'); v.classList.remove('shake'); void v.offsetWidth; v.classList.add('shake'); });
        end = Math.max(end, dl + 200);
      }
    }
    return end;
  }

  function renderMini(S) {
    const lv = S.lv, k = 3;
    if (mini.width !== lv.w * k) { mini.width = lv.w * k; mini.height = lv.h * k; }
    miniCtx.fillStyle = '#000'; miniCtx.fillRect(0, 0, mini.width, mini.height);
    for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
      const i = x + y * lv.w;
      if (!lv.seen[i]) continue;
      const t = lv.map[i];
      miniCtx.fillStyle = FP.solid(t) && t !== T.SEA ? (t === T.WALL ? '#4a4038' : '#5a5040') : t === T.FLOOR ? (lv.vis[i] ? '#a89878' : '#6b6050')
        : t === T.WP ? '#7fd4ff' : t === T.PORTAL ? '#b07fff' : t === T.WATER || t === T.SEA ? '#2f5f78' : t === T.TIDE ? '#4a6a70' : t === T.HOLY ? (lv.vis[i] ? '#fff2b0' : '#bfb37a') : '#ffd34d';
      miniCtx.fillRect(x * k, y * k, k, k);
    }
    for (const m of lv.mons) if (lv.vis[m.x + m.y * lv.w]) { miniCtx.fillStyle = '#e04040'; miniCtx.fillRect(m.x * k, m.y * k, k, k); }
    for (const n of E.npcs()) { miniCtx.fillStyle = '#9fe0a8'; miniCtx.fillRect(n.x * k, n.y * k, k, k); }
    if (lv.event && !lv.event.used && lv.seen[lv.event.x + lv.event.y * lv.w]) { miniCtx.fillStyle = '#ff9f40'; miniCtx.fillRect(lv.event.x * k, lv.event.y * k, k, k); }
    if (S.portal && S.portal.id === lv.id) { miniCtx.fillStyle = '#b07fff'; miniCtx.fillRect(S.portal.x * k, S.portal.y * k, k, k); }
    miniCtx.fillStyle = '#4de0ff'; miniCtx.fillRect(S.p.x * k - 1, S.p.y * k - 1, k + 2, k + 2);
  }

  function renderHud(S) {
    const p = S.p, st = S.st;
    $('hpFill').style.width = (100 * p.hp / st.maxhp) + '%';
    $('hpText').textContent = `${p.hp}/${st.maxhp}`;
    $('mpFill').style.width = (100 * p.mp / st.maxmp) + '%';
    $('mpText').textContent = `${p.mp}/${st.maxmp}`;
    $('xpFill').style.width = (p.lvl >= D.MAX_LVL ? 100 : 100 * p.xp / D.xpNeed(p.lvl)) + '%';
    $('lvl').textContent = `${D.CLASSES[p.cls].name} Lv ${p.lvl}`;
    setPic($('heroPic'), heroFile(p));
    $('gold').textContent = `💰 ${S.gold}`;
    $('area').textContent = S.lv.area.name;
    const ps = [];
    if (p.status.slow) ps.push(`🐌 緩速 ${p.status.slow}`);
    if (p.status.burn) ps.push(`🔥 燃燒 ${p.status.burn.t}`);
    if (p.status.poison) ps.push(`🤢 中毒 ${p.status.poison.t}`);
    if (p.status.hexed) ps.push(`🪬 詛咒 ${p.status.hexed}（受傷 +20%）`);
    if (p.status.stuck) ps.push(p.status.stuck === 'vine' ? '🌿 被根纏住' : '⏳ 陷在流沙裡');
    { const sv = E.sanity(); if (sv != null) ps.push(`<span class="san s${E.sanStage()}">🕯 理智 ${sv}${p.status.panic ? `（恐慌 ${p.status.panic}）` : ''}</span>`); }
    if (S.lv && S.lv.storm) ps.push('🌪 沙暴（視野 -3）');
    { const fl = E.cityFactionLabel(); if (fl) ps.push(`⚖ 墮落者：${fl}`); }
    { const hl = E.holyFactionLabel(); if (hl) ps.push(`✨ 聖騎士：${hl}`); }
    if (p.status.judged) ps.push(`⚖️ 審判記號 ${p.status.judged}（下一次受傷 ×1.5）`);
    if (p.status.daze) ps.push('🔔 被鐘聲震暈');
    if (p.buffs.ward) ps.push(`🧿 淨化護符 ${p.buffs.ward.t}`);
    { const v = E.vowInfo(); if (v) ps.push(`🛐 誓言：${v.name}${v.pct != null ? `（已清 ${v.pct}%）` : '（下一區開始算）'}`); }
    if (E.vowLoot()) ps.push('🎁 誓言的獎勵：掉寶率 +50%');
    { const vs = E.vowState(); if (vs) ps.push(`🕯 ${{ knight: '不離開這扇門', mage: '不讓火離開手', hunter: '不後退' }[vs.vow]}：${vs.ok ? '守住了' : '違背了'}`); }
    { const ti = E.tideInfo(); if (ti) ps.push(ti.high ? `🌊 漲潮（${ti.left} 回合後退）` : ti.warn ? `🌊 快漲潮了（${ti.left}）` : `🌊 退潮（${ti.left} 回合後漲）`); }
    if (p.buffs.amber) ps.push(`🟤 黑琥珀 ${p.buffs.amber.t}`);
    if (p.plague) ps.push(`🦠 疫病 ${p.plague} 層（最大生命 −${p.plague * D.PLAGUE.hpPct}%、回血變慢）`);
    if (p.buffs.holy) ps.push(`✨ 聖水 ${p.buffs.holy.t}（不會染疫、回血 +${D.PLAGUE.holyRegen}%）`);
    if (p.buffs.trim) ps.push(`✂️ 剛剪過根 ${p.buffs.trim.t}（最大生命 −${D.PLAGUE.trimHpPct}%）`);
    if (p.buffs.thirst) ps.push(`🥵 乾渴 ${p.buffs.thirst.t}`);
    const cl = E.carryLeft(); if (cl !== null) ps.push(`🧍 背著村民：${cl} 回合內回營`);
    if (p.buffs.frost) ps.push(`🧊 霜甲 ${p.buffs.frost.t}`);
    if (p.buffs.aegis) ps.push(`🔰 誓約之盾 ${p.buffs.aegis.t}`);
    if (p.buffs.shrine) ps.push(`⛧ ${D.SHRINE.types.find(t => t.id === p.buffs.shrine.type).name} ${p.buffs.shrine.t}`);
    $('pstat').innerHTML = ps.join('　');
    const a0 = S.allies[0], downOne = S.roster.find(r => r.down);
    if (a0) {
      $('mercbar').classList.remove('hidden');
      $('mercbar').innerHTML = `<span class="mb-name">${a0.ch} ${esc(a0.name)} Lv${a0.lvl}</span>` +
        `<span class="bar mb"><span class="fill" style="width:${100 * a0.hp / a0.maxhp}%"></span><span>${a0.hp}/${a0.maxhp}</span></span>` +
        `<button id="btnMode" class="ghost">${D.MERC_MODE[a0.mode]}</button>`;
      $('btnMode').onclick = () => { E.cycleMode(); render(); };
    } else if (downOne) {
      $('mercbar').classList.remove('hidden');
      $('mercbar').innerHTML = `<span class="mb-name down">${downOne.ch} ${esc(downOne.name)} 倒下了（回城找卡爾德復活）</span>`;
    } else $('mercbar').classList.add('hidden');
    const ci = E.CG.stage(p.corr);
    $('corr').textContent = `${D.CORRUPTION.icons[ci]} ${D.CORRUPTION.stages[ci]}`;
    $('corr').className = 'corr c' + ci + (E.CG.near(p.corr) ? ' near' : '');
    { const bt = $('bountyTag'), on = !!S.flags.ch2_start && E.chapter() === 2, bs = E.bountyStage(); bt.classList.toggle('hidden', !on); if (on) { bt.textContent = '🎯 ' + bs.name; bt.className = 'bounty b' + D.BOUNTY.stages.indexOf(bs); bt.title = `懸賞 ${E.bounty()}／100`; } }
    $('seed').textContent = `種子 ${S.seed}` + (store ? `｜存檔：${store.mode === 'idb' ? 'IndexedDB' : store.mode === 'local' ? '本機' : '僅記憶體'}` : '');
    const tg = S.target && S.target.hp > 0 && S.lv.mons.includes(S.target) ? S.target : null;
    $('tbar').classList.toggle('invis', !tg);
    if (tg) {
      const st2 = [tg.status.freeze ? '凍結' : '', tg.status.stun ? '暈眩' : '', tg.status.slow ? '緩速' : '', tg.status.burn ? '燃燒' : ''].filter(Boolean).join('・');
      const af = tg.aff && tg.aff.length ? '［' + tg.aff.map(k => D.ELITE_AFFIX[k].name).join('・') + '］' : '';
      $('tName').textContent = tg.name + (tg.boss ? '（首領）' : '') + af + (st2 ? '　' + st2 : '');
      $('tFill').style.width = (100 * tg.hp / tg.maxhp) + '%';
    }
    for (let i = 0; i < D.HOTBAR; i++) {
      const id = p.hotbar[i], b = $('sk' + i), sk = id && D.SKILLS[id];
      if (!sk) { b.className = 'skill empty'; b.innerHTML = `<span class="ico">＋</span><span class="key">${i + 1}</span>`; continue; }
      const cd = p.cd[id];
      b.className = 'skill' + (p.mp < sk.mp ? ' nomp' : '') + (S.mode === 'target' && S.pending === id ? ' armed' : '') +
        (p.aura === id ? ' on' : '') + (cd ? ' cooling' : '');
      b.innerHTML = `<span class="ico">${FP.ico('sk_' + id, sk.ch)}</span><span class="nm">${sk.name}</span>` +
        `<span class="mp">${sk.type === 'aura' ? (p.aura === id ? '開' : '光環') : sk.mp}</span><span class="key">${i + 1}</span>` +
        (cd ? `<span class="cd">${cd}</span>` : '');
    }
    for (let i = 0; i < 4; i++) {
      const it = p.belt[i], b = $('belt' + i);
      b.innerHTML = (it ? FP.ico(FP.itemKey(it), it.ch) : '') + `<span class="key">${BELT_KEYS[i]}</span>`;
      b.classList.toggle('empty', !it);
    }
    const t = S.lv.map[p.x + p.y * S.lv.w];
    $('btnStairs').classList.toggle('lit', t === T.DOWN || t === T.UP || t === T.NEXT);
    $('btnPick').classList.toggle('lit', E.itemsAt(p.x, p.y).some(f => f.kind === 'gear'));
    $('btnTown').innerHTML = `回城<small>${E.matCount('scroll_tp')}</small>`;
    $('btnTown').disabled = E.inCamp();
    if (FP.Bridge.on) renderStory();
    $('btnBag').classList.toggle('dot', p.attrPts > 0);
    $('btnSkills').classList.toggle('dot', p.skillPts > 0);
  }

  function renderLog(S) {
    if (S.logSeq === lastLogSeq) return;
    lastLogSeq = S.logSeq;
    $('log').innerHTML = S.log.slice(-7).map(l => `<div class="l ${l.cls}">${esc(l.text)}</div>`).join('');
    $('log').scrollTop = $('log').scrollHeight;
  }

  // ---------- 職業選擇 ----------
  const isDefName = v => Object.values(D.CLASSES).some(k => k.defName === v || (k.defNames && Object.values(k.defNames).includes(v)));
  let pickCls = null;
  function openClassSelect() {
    $('clFind').classList.toggle('hidden', !FP.Cloud.on() || !!E.state());
    $('clFindIn').value = FP.Cloud.code() ? FP.Cloud.fmt(FP.Cloud.code()) : ''; $('clFindMsg').textContent = '';
    const box = $('classCards'); box.innerHTML = '';
    for (const id in D.CLASSES) {
      const c = D.CLASSES[id], tr = c.trees.map(t => D.TREES[t].name).join('、');
      const b = document.createElement('button');
      b.className = 'classcard';
      const ccp = FP.img(`hero_${id}_${c.defSex === '女' ? 'f' : 'm'}_0`);
      b.innerHTML = `<div class="cc-ico${ccp ? ' cc-pic' : ''}">${ccp ? `<img src="${ccp}" alt="" onerror="this.parentNode.classList.remove('cc-pic');this.parentNode.textContent='${c.ch}'">` : c.ch}</div><div class="cc-name">${c.name}</div><div class="cc-desc">${esc(c.desc)}</div>` +
        `<div class="cc-stat">力量 ${c.base.str}　敏捷 ${c.base.dex}　體魄 ${c.base.vit}　靈力 ${c.base.ene}</div><div class="cc-tree">技能：${tr}</div>`;
      b.onclick = () => {
        pickCls = id;
        box.querySelectorAll('.classcard').forEach(x => x.classList.toggle('on', x === b));
        const nm = $('idName');
        if (!nm.value || isDefName(nm.value)) {
          nm.value = c.defName;
          const r = document.querySelector(`input[name="idSex"][value="${c.defSex}"]`); if (r) r.checked = true;
        }
        $('idForm').classList.remove('hidden');
        $('idForm').scrollIntoView({ block: 'nearest' });
      };
      box.appendChild(b);
    }
    pickCls = null; $('idForm').classList.add('hidden'); $('idName').value = '';
    // 有分性別預設名的職業（獵人：凱恩／希爾妲）：換性別時，名字還是預設的就跟著換
    document.querySelectorAll('input[name="idSex"]').forEach(r => r.onchange = () => {
      const c = pickCls && D.CLASSES[pickCls], nm = $('idName');
      if (c && c.defNames && r.checked && (!nm.value || isDefName(nm.value))) nm.value = c.defNames[r.value] || c.defName;
    });
    $('btnStartGame').onclick = () => {
      if (!pickCls) return;
      const sexEl = document.querySelector('input[name="idSex"]:checked');
      const who = { name: $('idName').value.trim() || D.CLASSES[pickCls].defName, sex: sexEl ? sexEl.value : '男', look: $('idLook').value.trim() };
      $('classModal').classList.add('hidden'); start(Date.now(), pickCls, who);
    };
    $('classModal').classList.remove('hidden');
  }

  // ---------- 角色與背包 ----------
  function openBag() { stopWalk(); $('bagModal').classList.remove('hidden'); renderBag(); }
  function itemCard(it) {
    if (it.kind === 'mat') return `<div class="iname mat">${FP.ico(FP.itemKey(it), it.ch)} ${esc(it.name)} ×${it.n}</div><div class="ilines">${esc(E.itemLines(it)[0])}</div>`;
    if (it.kind === 'pot') {
      const A = D.AMBER, sub = it.type === 'amber' ? `<div class="ilines cwarn">${A.turns} 回合內傷害 +${A.dmg}%、每 ${A.actEvery} 回合多動一次、掉寶率 +${A.loot}%。腐化 +${A.corr}；退了之後乾渴 ${A.thirst} 回合（傷害 −${A.thirstDmg}%、不能再喝）</div>`
        : it.type === 'cure' ? `<div class="ilines">腐化 −${D.POTIONS.cure.cure}（不會低於已經刻進骨頭的那部分）</div>`
        : it.type === 'herb' ? '<div class="ilines">治好 1 層疫病</div>'
        : it.type === 'holy' ? `<div class="ilines cwarn">疫病全治，${D.PLAGUE.holyTurns} 回合內不會染疫、回血 +${D.PLAGUE.holyRegen}%。腐化 +${D.PLAGUE.holyCorr}，身上的「根」會再長一點</div>` : '';
      return `<div class="iname pot${it.type === 'amber' || it.type === 'holy' ? ' corrupt' : ''}">${FP.ico(FP.itemKey(it), it.ch)} ${esc(it.name)}</div>` + sub;
    }
    const rn = D.RARITY[it.rarity].name;
    let lines = E.itemLines(it).map(esc).join('<br>');
    if (it.corrupt && !it.unid) lines += '<br><span class="cwarn">⛧ 穿著時每 30 回合腐化 +1</span>';
    if (it.lore && !it.unid) lines += `<br><span class="lore">「${esc(it.lore)}」</span>`;
    return `<div class="iname ${it.rarity}${it.unid ? ' unid' : ''}">${FP.ico(FP.itemKey(it), it.ch)} ${esc(E.itemName(it))}${it.rarity !== 'normal' ? ` <small>${rn}</small>` : ''}</div><div class="ilines">${lines}</div>`;
  }
  function renderBag() {
    const S = E.state(), p = S.p, st = S.st;
    const attr = (k, name, hint) => `<div class="attr"><span class="an">${name}</span><b>${st[k]}</b><span class="ah">${hint}</span>` +
      (p.attrPts > 0 ? `<button data-attr="${k}">＋</button>` : '') + '</div>';
    const ci = E.CG.stage(p.corr), cf = D.CORRUPTION.effects[ci];
    $('stats').innerHTML =
      `<div class="st-head"><b>${D.CLASSES[p.cls].name}</b> Lv ${p.lvl}　經驗 ${p.lvl >= D.MAX_LVL ? '（已滿級）' : p.xp + '/' + D.xpNeed(p.lvl)}</div>` +
      (p.attrPts > 0 ? `<div class="pts">可分配屬性點：<b>${p.attrPts}</b></div>` : '') +
      D.ATTRS.map(a => attr(a.key, a.name, a.hint)).join('') +
      `<div class="st-line">生命 ${st.maxhp}　法力 ${st.maxmp}　傷害 ${Math.round(st.dmin * st.mult)}–${Math.round(st.dmax * st.mult)}` +
      (st.fire ? `　🔥+${st.fire}` : '') + (st.cold ? `　❄️+${st.cold}` : '') +
      `<br>命中值 ${st.arTotal}　防禦 ${st.defTotal}　法術加成 ${Math.round((st.spell - 1) * 100)}%` + (st.ls ? `　生命竊取 ${st.ls}%` : '') +
      `<br>抗性：火 ${st.resF}%　冰 ${st.resC}%　雷 ${st.resL}%　毒 ${st.resP}%` +
      (st.crit ? `　致命一擊 ${st.crit}%` : '') + (st.mfPct ? `　魔法尋獲 +${st.mfPct}%` : '') + '</div>' +
      `<div class="st-corr corr c${ci}">${D.CORRUPTION.icons[ci]} 腐化：<b>${D.CORRUPTION.stages[ci]}</b>` +
      (ci ? `　傷害 +${cf.dmg}%` + (cf.ls ? `、生命竊取 +${cf.ls}%` : '') + (cf.pot ? `、藥水 −${cf.pot}%` : '') + (cf.oath ? `、誓約系 −${cf.oath}%` : '') + (cf.fallenPeace ? '、低階墮落者不主動攻擊' : '') : '') + '</div>' +
      (p.root || p.plague ? `<div class="st-line">${p.root ? `🌱 根：<b>${esc(E.rootStage())}</b>` : ''}${p.root && p.plague ? '　' : ''}${p.plague ? `🦠 疫病 <b>${p.plague}</b> 層` : ''}</div>` : '') +
      (S.flags.ch2_start ? `<div class="st-line">🎯 沉沙商都的懸賞：<b>${E.bounty()}</b>／100（${E.bountyStage().name}）` + (E.bountyStage().shop > 1 ? `　七泉驛價格 ×${E.bountyStage().shop}` : '') + '</div>' : '') +
      `<div class="hint">洗點、淨化請用回城卷軸到城鎮。</div>`;
    $('stats').querySelectorAll('[data-attr]').forEach(b => b.onclick = () => { E.allocAttr(b.dataset.attr); renderBag(); render(); });
    const eq = $('equip'); eq.innerHTML = '';
    for (const slot of D.SLOTS) {
      const it = p.equip[slot], row = document.createElement('div');
      row.className = 'irow';
      row.innerHTML = `<div class="slot">${D.SLOT_NAME[slot]}</div><div class="ibody">${it ? itemCard(it) : '<span class="emptyslot">—</span>'}</div>`;
      if (it) {
        const b = document.createElement('button'); b.textContent = '卸下';
        b.onclick = () => { E.unequip(slot); renderBag(); render(); };
        row.appendChild(b);
      }
      eq.appendChild(row);
    }
    const bag = $('bag'); bag.innerHTML = '';
    $('bagCount').textContent = `${p.bag.length}/20`;
    p.bag.forEach((it, idx) => {
      const row = document.createElement('div');
      row.className = 'irow';
      row.innerHTML = `<div class="ibody">${itemCard(it)}</div>`;
      if (it.kind === 'gear' && it.unid) {
        const n = E.matCount('scroll_id');
        const b = document.createElement('button'); b.textContent = n ? `鑑定（${n}）` : '需鑑定卷軸';
        b.disabled = !n;
        b.onclick = () => { E.identify(idx); renderBag(); render(); };
        row.appendChild(b);
      } else if (it.kind === 'gear') {
        const b = document.createElement('button'); b.textContent = '裝備';
        b.onclick = () => { E.equip(idx); renderBag(); render(); };
        row.appendChild(b);
      }
      const d = document.createElement('button'); d.textContent = '丟棄'; d.className = 'ghost';
      d.onclick = () => { E.drop(idx); renderBag(); render(); };
      row.appendChild(d);
      bag.appendChild(row);
    });
    if (!p.bag.length) bag.innerHTML = '<div class="emptyslot">背包是空的</div>';
  }

  // ---------- 技能樹 ----------
  let pickSlotFor = null;
  function openSkills() { stopWalk(); pickSlotFor = null; $('skillModal').classList.remove('hidden'); renderSkills(); }
  function renderSkills() {
    const S = E.state(), p = S.p, c = D.CLASSES[p.cls];
    $('skillPts').textContent = p.skillPts;
    const hb = $('hotbarEdit'); hb.innerHTML = '';
    p.hotbar.forEach((id, i) => {
      const b = document.createElement('button');
      b.className = 'hbslot' + (pickSlotFor ? ' picking' : '');
      b.innerHTML = `<span class="key">${i + 1}</span>${id ? FP.ico('sk_' + id, D.SKILLS[id].ch) + '<small>' + D.SKILLS[id].name + '</small>' : '<small>空</small>'}`;
      b.onclick = () => {
        if (pickSlotFor) { E.setHotbar(i, pickSlotFor); pickSlotFor = null; }
        else if (id) { E.setHotbar(i, null); }
        renderSkills(); render();
      };
      hb.appendChild(b);
    });
    $('hbHint').textContent = pickSlotFor ? `選一格放入「${D.SKILLS[pickSlotFor].name}」` : '點技能卡的「放技能欄」，再點上面一格；點已放的格子可以清空。';
    const box = $('trees'); box.innerHTML = '';
    const fallenOpen = E.fallenUnlocked();
    for (const t of c.trees.concat(['fallen'])) {
      const col = document.createElement('div'); col.className = 'tree' + (t === 'fallen' ? ' fallen-tree' : '');
      col.innerHTML = `<h3>${D.TREES[t].name}</h3>`;
      if (t === 'fallen' && !fallenOpen) {
        col.insertAdjacentHTML('beforeend', '<div class="emptyslot cwarn">尚未解鎖。吞噬院長的核心、接受修女妹妹的「交換」，或是找無面者用腐化結晶交換。<br>墮落系的需求看腐化階段，施放時消耗生命。</div>');
        box.appendChild(col); continue;
      }
      D.TREES[t].skills.forEach(id => {
        const sk = D.SKILLS[id], L = E.sl(id), why = E.canLearn(id);
        const card = document.createElement('div');
        card.className = 'scard' + (L ? ' learned' : '') + (why && !L ? ' locked' : '');
        const req = sk.req.length ? `前置：${sk.req.map(r => D.SKILLS[r].name).join('、')}` : '';
        card.innerHTML =
          `<div class="sc-top"><span class="sc-ico">${FP.ico('sk_' + id, sk.ch)}</span><span class="sc-name">${sk.name}</span>` +
          `<span class="sc-lv">${L}/${D.SKILL_MAX}${E.slx(id) > L ? ` <em>(+${E.slx(id) - L})</em>` : ''}</span></div>` +
          `<div class="sc-meta">${D.TYPE_NAME[sk.type]}　需求 ${sk.corr ? '腐化「' + D.CORRUPTION.stages[sk.corr] + '」' : 'Lv' + D.TIER_LVL[sk.tier - 1]}${sk.mp ? '　法力 ' + sk.mp : ''}${sk.hp ? '　生命 ' + sk.hp : ''}${req ? '　' + req : ''}</div>` +
          `<div class="sc-desc">${L ? '目前：' + esc(sk.desc(E.slx(id))) : esc(sk.desc(1))}</div>` +
          (L && L < D.SKILL_MAX ? `<div class="sc-next">下一級：${esc(sk.desc(E.slx(id) + 1))}</div>` : '');
        const row = document.createElement('div'); row.className = 'sc-btns';
        const lb = document.createElement('button');
        lb.textContent = L ? '升級' : '學習';
        lb.disabled = !!why;
        lb.title = why;
        lb.onclick = () => { E.learn(id); renderSkills(); render(); };
        row.appendChild(lb);
        if (why) { const s = document.createElement('span'); s.className = 'sc-why'; s.textContent = why; row.appendChild(s); }
        if (L && sk.type !== 'passive') {
          const hb2 = document.createElement('button'); hb2.className = 'ghost';
          hb2.textContent = p.hotbar.includes(id) ? `技能欄 ${p.hotbar.indexOf(id) + 1}` : '放技能欄';
          hb2.onclick = () => { pickSlotFor = id; renderSkills(); };
          row.appendChild(hb2);
        }
        card.appendChild(row);
        col.appendChild(card);
      });
      box.appendChild(col);
    }
  }

  // ---------- 等級排行榜（M6-4） ----------
  function renderRank() {
    const S = E.state(); if (!S) return;
    const r = S.p.rk || {}, i = FP.Rank.info();
    $('rkSt').textContent = FP.Rank.status();
    $('btnRkOn').textContent = r.on ? '參加排行榜：是（點一下退出）' : '參加排行榜：否（點一下參加）';
    $('btnRkAnon').textContent = r.anon ? '名字：匿名斷誓者（點一下改用角色名字）' : `名字：${i.name}（點一下改成匿名）`;
    $('btnRkAnon').classList.toggle('hidden', !r.on);
  }
  // ---------- 存檔與雲端存檔（邏輯在 cloud.js） ----------
  function openSave() { stopWalk(); $('saveModal').classList.remove('hidden'); renderCloud(); }
  function when(t) { try { return t ? new Date(t).toLocaleString('zh-TW', { hour12: false }) : '—'; } catch (e) { return '—'; } }
  function renderCloud() {
    const C = FP.Cloud, box = $('cloudBox');
    if (!C.on()) { box.innerHTML = '<div class="mut">這個瀏覽器不能用雲端存檔。</div>'; return; }
    if (!C.hasRole()) { box.innerHTML = '<div class="mut">只有在 LunaTalk 裡打開這張卡時才能用雲端存檔。</div>'; return; }
    const c = C.code();
    if (!c) {
      box.innerHTML = '<div class="mut">開啟後會得到一組「同步碼」。換裝置時輸入同一組同步碼，就能讀回這張卡的進度。異世界迷宮、修仙、萬界已經有同步碼的話，貼同一組就好。</div>' +
        '<button id="clOn" class="big">開啟雲端存檔</button>' +
        '<div class="cl-in"><input id="clIn" maxlength="24" placeholder="已經有同步碼？貼在這裡"><button id="clSet">使用</button></div><div id="clMsg" class="mut"></div>';
      $('clOn').onclick = () => C.turnOn();
      $('clSet').onclick = () => C.useCode($('clIn').value).then(e => { if (e) $('clMsg').textContent = e; });
      return;
    }
    box.innerHTML = `<div class="cl-code">同步碼　<b>${esc(C.fmt(c))}</b></div>` +
      '<div class="mut">同步碼像鑰匙，不要給別人。用它只讀得到這張卡的雲端存檔。</div>' +
      '<div class="cl-btns"><button id="clCopy">複製同步碼</button>' +
      `<button id="clAuto" class="${C.auto ? 'on' : ''}">${C.auto ? '自動上傳：開' : '自動上傳：關'}</button></div>` +
      `<div id="clSt" class="cl-st">${esc(C.statusText() || (C.auto ? '存檔後約 10 秒、離開頁面時自動上傳' : ''))}</div>` +
      '<div class="cl-btns"><button id="clUp">立刻上傳</button><button id="clDown">從雲端載入</button></div>' +
      '<div id="clMsg" class="mut"></div>' +
      '<button id="clOff" class="ghost small">在這台裝置移除同步碼</button>';
    $('clCopy').onclick = () => {
      const done = () => { $('clMsg').textContent = '已複製。請另外抄下來或存好，換裝置時要用。'; };
      try { navigator.clipboard.writeText(C.fmt(c)).then(done, () => { $('clMsg').textContent = '沒辦法自動複製，請手動抄下同步碼。'; }); } catch (e) { $('clMsg').textContent = '沒辦法自動複製，請手動抄下同步碼。'; }
    };
    $('clAuto').onclick = () => C.setAuto(!C.auto);
    $('clUp').onclick = () => C.useMine().then(e => { if (e === 'conflict') openCompare('conflict'); else $('clMsg').textContent = e || '已上傳。'; });
    $('clDown').onclick = () => { if (E.state()) openCompare('down'); else C.useCloud().then(e => { if (e) $('clMsg').textContent = e; }); };
    $('clOff').onclick = () => { if (twoStep($('clOff'), '在這台裝置移除同步碼')) C.turnOff(); };
  }
  function clShow(title, html) { $('clTitle').textContent = title; $('clBody').innerHTML = html; $('clModal').classList.remove('hidden'); }
  function clClose() { $('clModal').classList.add('hidden'); if (E.state()) render(); }
  // 這台還沒開局，雲端有進度
  function openOffer(x) {
    clShow('☁ 雲端有這張卡的進度', `<p>${esc(x.label || '')}</p><div class="mut">上傳時間：${esc(when(x.updated))}</div>` +
      '<button id="clLoadIt" class="big">載入雲端的進度</button><button id="clNo" class="ghost big">先不要，開新角色</button><div id="clErr" class="mut"></div>');
    $('clLoadIt').onclick = () => { $('clLoadIt').disabled = true; FP.Cloud.useCloud().then(e => { $('clLoadIt').disabled = false; if (e) $('clErr').textContent = e; }); };
    $('clNo').onclick = clClose;
  }
  // 雲端和這台並排比較（mode：conflict＝別台玩過；down＝玩家按了「從雲端載入」）
  function openCompare(mode) {
    stopWalk();
    clShow(mode === 'conflict' ? '雲端和這台的進度不一樣' : '從雲端載入', '<div class="mut">讀取雲端那份來比較…</div>');
    FP.Cloud.peekRemote().then(x => {
      if ($('clModal').classList.contains('hidden')) return;
      if (x.err) { $('clBody').innerHTML = `<div class="mut">${esc(x.err === 'not_found' ? '雲端還沒有這張卡的存檔。' : FP.Cloud.msgOf(x.err))}</div><button id="clNo" class="big">返回</button>`; $('clNo').onclick = clClose; return; }
      const cl = x.info, s = E.snapshot(), S = E.state();
      const me = { name: s.name, cls: s.cls, lvl: s.lvl, area: s.area, turn: S.turn, gold: S.gold, at: S.savedAt };
      const tCl = (cl && cl.at) || x.body.updated || 0, tMe = me.at || 0;
      const newer = tCl && tMe ? (tCl > tMe ? 'cl' : tMe > tCl ? 'me' : '') : '';
      const pr = o => o ? o.lvl * 1e7 + o.turn : -1, more = cl && pr(cl) !== pr(me) ? (pr(cl) > pr(me) ? 'cl' : 'me') : '';
      const tag = (on, t) => on ? ` <span class="cl-tag">${t}</span>` : '';
      const v = (o, f) => o ? esc(f(o)) : '—';
      const row = (h, f) => `<tr><th>${h}</th><td>${v(cl, f)}</td><td>${v(me, f)}</td></tr>`;
      let hint = newer ? (newer === 'cl' ? '雲端那份比較新（別的裝置後來又玩過）。' : '這台的比較新。') : '分不出哪一份比較新，請看內容決定。';
      if (newer && more && newer !== more) hint += `不過${more === 'cl' ? '雲端' : '這台'}那份等級或回合比較多，請確認。`;
      $('clBody').innerHTML = `<div class="mut">${hint}</div><table class="cl-tb"><tr><th></th><th>☁ 雲端${tag(newer === 'cl', '較新')}${tag(more === 'cl', '進度較多')}</th><th>💻 這台${tag(newer === 'me', '較新')}${tag(more === 'me', '進度較多')}</th></tr>` +
        row('角色', o => `${o.name}・${o.cls}`) + row('等級', o => 'Lv ' + o.lvl) + row('所在', o => o.area) + row('回合', o => o.turn) + row('金幣', o => o.gold) +
        `<tr><th>最後存檔</th><td>${esc(when(tCl))}</td><td>${esc(when(tMe))}</td></tr></table>` +
        `<button id="clUseCl" class="big${newer !== 'me' ? '' : ' ghost'}">用雲端的進度</button>` +
        `<button id="clUseMe" class="big${newer === 'me' ? '' : ' ghost'}">用這台的進度（覆蓋雲端）</button>` +
        `<button id="clNo" class="ghost big">${mode === 'conflict' ? '先不要決定' : '取消'}</button>` +
        `<div id="clErr" class="mut">${mode === 'conflict' ? '不決定的話，自動上傳會暫停，下次打開面板再問。' : '沒選的那一份會被取代，不能復原。'}</div>`;
      $('clUseCl').onclick = () => FP.Cloud.useCloud().then(e => { if (e) $('clErr').textContent = e; });
      $('clUseMe').onclick = () => FP.Cloud.useMine(true).then(e => { if (e && e !== 'conflict') $('clErr').textContent = e; else if (!e) clClose(); });
      $('clNo').onclick = clClose;
    });
  }

  // ---------- 公告（內容在 notice.json） ----------
  function renderNotice() {
    const box = $('noticeList'), N = FP.Notice;
    if (!N.items) { box.innerHTML = '<div class="mut">讀取中…</div>'; return; }
    if (!N.items.length) { box.innerHTML = `<div class="mut">${N.err ? '讀不到公告，請檢查網路後再打開一次。' : '目前沒有公告。'}</div>`; return; }
    const one = x => `<div class="nt-h"><b>${esc(x.title || '')}</b>${x.date ? `<small>${esc(x.date)}</small>` : ''}</div>` +
      `<div class="nt-b">${esc(x.body || '').replace(/\n/g, '<br>')}</div>`;
    box.innerHTML = `<div class="nt">${one(N.items[0])}</div>` +
      N.items.slice(1, 20).map(x => `<details class="nt old"><summary>${esc(x.date || '')} ${esc(x.title || '')}</summary><div class="nt-b">${esc(x.body || '').replace(/\n/g, '<br>')}</div></details>`).join('');
  }
  function openNotice() {
    stopWalk();
    $('noticeModal').classList.remove('hidden');
    renderNotice();
    FP.Notice.load().then(() => { renderNotice(); FP.Notice.markRead(); });
  }
  function closeNotice() { FP.Notice.markRead(); $('noticeModal').classList.add('hidden'); if (E.state()) render(); }

  async function openRank() {
    const S = E.state(); if (!S) return;
    $('rankModal').classList.remove('hidden');
    renderRank();
    const box = $('rkList');
    box.innerHTML = '<div class="mut">讀取中…</div>';
    const res = await FP.Rank.list();
    if (!res.ok) { box.innerHTML = `<div class="mut">${res.err === 'no_role' ? '只有在 LunaTalk 裡打開這張卡時才看得到排行榜。' : esc(FP.Rank.msg(res.err))}</div>`; return; }
    const it = res.body.items || [], me = S.p.rk && S.p.rk.on ? S.p.rk.n | 0 : 0;
    if (!it.length) { box.innerHTML = '<div class="mut">還沒有人上榜。</div>'; return; }
    box.innerHTML = '<table class="rk-tb"><tr><th>名次</th><th class="l">斷誓者</th><th>Lv</th><th class="l">最深進度</th></tr>' +
      it.map(x => {
        const mine = me && x.n === me;
        return `<tr class="${mine ? 'me' : ''}"><td class="c">${x.n <= 3 ? ['🥇', '🥈', '🥉'][x.n - 1] : x.n}</td>` +
          `<td>${x.anon ? '<span class="mut">匿名斷誓者</span>' : esc(x.name)}${mine ? ' <small>（你）</small>' : ''}<br><small class="mut">${esc(x.job || '')}</small></td>` +
          `<td class="c">${x.lv}</td><td><small>${esc(x.deepName || '—')}</small></td></tr>`;
      }).join('') + '</table>' +
      `<div class="mut">共 ${res.body.total | 0} 位斷誓者上榜${me && me > it.length ? `；你是第 ${me} 名` : ''}。名次約每分鐘更新一次。</div>`;
  }

  // ---------- 城鎮 ----------
  let townTab = 'shop', talkSvc = [], talkNpc = null;
  const SVC_NAME = { talk: '交談', shop: '商店', stash: '倉庫', identify: '鑑定', merc: '傭兵', purify: '淨化', respec: '洗點', oath: '立誓', vowreward: '獎勵', quest: '委託', faceless: '黑市', wp: '傳送點' };
  // ---------- 劇情頁（M5：LunaTalk 的 AI 演出，面板讀回來顯示） ----------
  let storyNpc = null;
  function openStory(npc) {
    if (npc !== undefined) storyNpc = npc;
    $('storyModal').classList.remove('hidden');
    renderStory(true);
    if (storyNpc) setTimeout(() => $('storyIn').focus(), 50);
  }
  function closeStory() {
    storyNpc = null;
    if (docked()) { renderStory(true); return; }
    $('storyModal').classList.add('hidden'); render();
  }
  // 桌機寬螢幕：劇情固定在右欄
  const docked = () => WIDE && FP.Bridge && FP.Bridge.on;
  function applyDock() {
    const m = $('storyModal'), d = docked();
    if (m.classList.contains('dock') === d) return;
    m.classList.toggle('dock', d);
    if (d) { m.classList.remove('hidden'); renderStory(true); } else m.classList.add('hidden');
  }
  let storySig = '';
  // ---------- 圖片 ----------
  function heroFile(p) {
    const st = E.CG.stage(p.corr), k = st <= 1 ? 0 : st <= 3 ? 1 : 2;
    return `hero_${p.cls}_${p.sex === '女' ? 'f' : 'm'}_${k}`;
  }
  function setPic(el, file) {
    const u = FP.img(file);
    if (!u) { el.classList.add('hidden'); return; }
    if (el.dataset.u === u) return;
    el.dataset.u = u; el.classList.remove('hidden');
    el.onerror = () => el.classList.add('hidden');
    el.src = u;
  }
  function picTag(file, cls) {
    const u = FP.img(file);
    return u ? `<img class="${cls}" src="${u}" alt="" onerror="this.remove()">` : '';
  }
  function whoFile(t) {
    const m = String(t).match(/^【([^】]{1,12})】/); if (!m) return '';
    for (const k in FP.IMG.who) if (m[1].indexOf(k) >= 0) return FP.IMG.who[k];
    return '';
  }
  function bgFile(area) {
    for (const [k, f] of FP.IMG.bg) if (String(area || '').indexOf(k) >= 0) return f;
    return '';
  }

  function renderStory(force) {
    const Bd = FP.Bridge, S = E.state();
    // 頂欄徽章
    const n = S ? E.beats().length : 0;
    $('beatN').textContent = n ? ' ' + n : '';
    $('btnStory').classList.toggle('pulse', n > 0);
    $('arriveHint').classList.toggle('hidden', !(S && Bd.on && E.beats().some(b => b.k === 'arrive')));
    $('aiNote').textContent = Bd.busy ? '⏳ AI 回覆中' : '';
    if ($('storyModal').classList.contains('hidden')) return;
    const sig = JSON.stringify(Bd.items) + Bd.busy + Bd.note + n + (storyNpc ? storyNpc.name : '');
    if (sig === storySig && !force) return;
    storySig = sig;
    const box = $('storyList'), atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    const bgu = S && S.lv ? FP.img(bgFile(S.lv.area.name)) : '';
    box.style.backgroundImage = bgu ? `linear-gradient(rgba(14,11,9,.66),rgba(14,11,9,.82)),url("${bgu}")` : '';
    box.innerHTML = '';
    const items = Bd.items.slice(-12);
    if (!items.length) box.innerHTML = '<div class="emptyslot">還沒有劇情。踏入新區域、做出抉擇、或在營地跟人「交談」時，這裡會出現 AI 的演出。</div>';
    for (const it of items) {
      if (it.r === 'u') {
        const t = String(it.t || '').split('\n').filter(l => l.trim() && !/已附遊戲狀態/.test(l)).join('　');
        box.insertAdjacentHTML('beforeend', `<div class="st-u">${esc(t.length > 120 ? t.slice(0, 120) + '…' : t)}</div>`);
        continue;
      }
      const d = document.createElement('div'); d.className = 'st-a';
      for (const b of it.b || []) {
        if (b.k === 'hr') { d.insertAdjacentHTML('beforeend', '<hr>'); continue; }
        if (b.k === 'btn') {
          const bt = document.createElement('button'); bt.className = 'st-btn'; bt.textContent = b.t;
          bt.disabled = Bd.busy;
          bt.onclick = () => { FP.Bridge.send({ text: b.s || b.t, npc: storyNpc }); storyNpc = null; renderStory(true); };
          d.appendChild(bt); continue;
        }
        if (b.k === 'col') { d.insertAdjacentHTML('beforeend', `<details class="st-col"><summary>${esc(b.h || '狀態')}</summary><div>${esc(b.t).replace(/\n/g, '<br>')}</div></details>`); continue; }
        const av = b.k === 'd' ? picTag(whoFile(b.t), 'st-av') : '';
        d.insertAdjacentHTML('beforeend', `<p class="st-${b.k}${av ? ' has-av' : ''}">${av}${esc(b.t).replace(/\n/g, '<br>')}</p>`);
      }
      box.appendChild(d);
    }
    if (Bd.busy) box.insertAdjacentHTML('beforeend', '<div class="st-wait">⏳ AI 正在寫……</div>');
    if (atEnd || force) box.scrollTop = box.scrollHeight;
    // 待播劇情
    const pend = $('storyPend'); pend.innerHTML = '';
    const bs = E.beats();
    if (bs.length) pend.innerHTML = '<span class="hint">待播：</span>' + bs.map(b => `<span class="chip">${esc(FP.Bridge.beatShort(b))}</span>`).join('');
    $('storyNpc').classList.toggle('hidden', !storyNpc);
    if (storyNpc) $('storyNpc').innerHTML = (storyNpc.priv ? `🌙 邀請<b>${esc(storyNpc.name)}</b>到「${esc(storyNpc.priv.name)}」（可以寫想說的話，留空就直接邀請）` : `💬 正在跟<b>${esc(storyNpc.name)}</b>說話`) + ' <button class="ghost small" id="btnNpcX">取消</button>';
    const x = $('btnNpcX'); if (x) x.onclick = () => { storyNpc = null; renderStory(true); };
    $('storyNote').textContent = Bd.note || '';
    $('btnStorySend').disabled = Bd.busy;
    $('btnStorySend').textContent = storyNpc ? (storyNpc.priv ? '邀請' : '說出口') : bs.length && !$('storyIn').value.trim() ? `讓 AI 演出（${bs.length}）` : '送出';
  }
  function storySend() {
    const t = $('storyIn').value.trim();
    if (!t && !storyNpc && !E.beats().length) { FP.Bridge.note = '寫點什麼，或等有待播的劇情再送。'; renderStory(true); return; }
    if (FP.Bridge.send({ text: t, npc: storyNpc })) { $('storyIn').value = ''; storyNpc = null; }
    renderStory(true);
  }

  // 對話：S.talk（撞到 NPC／箱子）或 S.wpOpen（踩到傳送點）
  function checkTalk() {
    const S = E.state(); if (!S) return false;
    if (S.talk) {
      const t = S.talk, n = t.npc ? E.npcs().find(x => x.id === t.npc) : null;
      E.endTalk();
      if (t.merc) {
        const md = D.MERCS[t.merc], line = (md.lines && md.lines[0]) || '……';
        talkNpc = { id: t.merc, name: md.name, title: `${md.name}　你的${md.role}傭兵`, line: '' };
        openTalk(['talk'], `${md.ch} ${md.name}　你的${md.role}傭兵`, '', picTag(FP.IMG.merc[t.merc], 'npc-pic'));
        return true;
      }
      talkNpc = n && !n.noAI ? { id: n.id, name: n.name, title: n.title || n.name, line: E.npcLine(n) } : null;
      if (n) openTalk(n.svc, `${n.ch} ${n.title || n.name}`, E.npcLine(n), picTag(FP.IMG.npc[n.id], 'npc-pic'));
      else openTalk(t.svc, `📦 ${t.title}`, t.line);
      return true;
    }
    if (S.wpOpen) { E.closeWaypoint(); talkNpc = null; openTalk(['wp'], '✴ 傳送點', '選一個已經啟動的地方。'); return true; }
    return false;
  }
  function openTalk(svc, title, line, pic) {
    talkSvc = svc; townTab = svc[0];
    const [t0, t1] = title.split('　');
    $('townTitle').innerHTML = (pic || '') + esc(t0) + (t1 ? `<small class="npc-role">${esc(t1)}</small>` : '');
    $('townLine').textContent = line ? `「${line}」` : '';
    $('townLine').classList.toggle('hidden', !line);
    document.querySelectorAll('#townTabs button').forEach(b => b.classList.toggle('hidden', !svc.includes(b.dataset.tab)));
    $('townTabs').classList.toggle('hidden', svc.length < 2);
    $('btnTalkAI').classList.toggle('hidden', !(FP.Bridge.on && talkNpc));
    $('btnPrivate').classList.toggle('hidden', !(FP.Bridge.on && talkNpc && E.canPrivate(talkNpc.id)));
    $('townModal').classList.remove('hidden'); renderTown();
  }
  // 帳篷的叫法：灰鷗號上是甲板的艙口（船艙）
  const tentName = () => (D.CAMPS[E.campId()] || {}).tentName || '帳篷';
  const tentLabel = () => ((D.CAMPS[E.campId()] || {}).tentIcon || '⛺') + ' ' + tentName();
  function openTent() {
    talkNpc = null;
    openTalk(['tent'], tentLabel(), '');
  }
  function closeTown() { $('townModal').classList.add('hidden'); render(); }
  function btn(label, fn, cls, disabled) {
    const b = document.createElement('button'); b.textContent = label; if (cls) b.className = cls;
    b.disabled = !!disabled; b.onclick = () => { fn(); renderTown(); render(); }; return b;
  }
  function row(html, ...buttons) {
    const r = document.createElement('div'); r.className = 'irow';
    r.innerHTML = `<div class="ibody">${html}</div>`; buttons.forEach(b => b && r.appendChild(b)); return r;
  }
  function renderTown() {
    const S = E.state(), p = S.p, box = $('townBody');
    $('townGold').textContent = `💰 ${S.gold}`;
    document.querySelectorAll('#townTabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === townTab));
    box.innerHTML = '';
    const h = t => { const d = document.createElement('h3'); d.textContent = t; box.appendChild(d); };
    if (townTab === 'wp') {
      h('傳送點');
      const wps = E.waypoints(), two = wps.some(w => w.ch > 1) || E.canGoSouth() || E.canSail() || E.canGoLake() || E.canGoSummit();
      for (const ch of [1, 2, 3, 4, 5]) {
        const L = wps.filter(w => w.ch === ch);
        if (two) { if (!L.length && !(ch === 2 && E.canGoSouth()) && !(ch === 3 && E.canSail()) && !(ch === 4 && E.canGoLake()) && !(ch === 5 && E.canGoSummit())) continue; box.insertAdjacentHTML('beforeend', `<div class="wp-ch">第 ${ch} 章　${esc(D.CHAPTERS[ch].name)}</div>`); }
        for (const w of L)
          box.appendChild(row(`<div class="iname normal">✴ ${esc(w.name)}</div>` + (w.sealed ? '<div class="isub cwarn">🎯 重金懸賞：城衛封住了這座傳送點，要從枯運河走進城</div>' : ''),
            w.here ? btn('你在這裡', () => {}, 'ghost', true) : w.sealed ? btn('被封鎖', () => {}, 'ghost', true) : btn('傳送', () => { E.useWaypoint(w.id); closeTown(); })));
        if (ch === 2 && E.canGoSouth())
          box.appendChild(row(`<div class="iname unique">🐪 跟商隊南下</div><div class="isub">前往沉沙商都城外的七泉驛，開始第 2 章。之後隨時可以從傳送點回來。</div>`,
            btn('出發', () => { closeTown(); act(() => E.goSouth()); })));
        if (ch === 3 && E.canSail())
          box.appendChild(row(`<div class="iname unique">🚢 搭灰鷗號出海</div><div class="isub">北上前往霧雨港，以港外的走私船為營地，開始第 3 章。之後隨時可以從傳送點回來。</div>`,
            btn('出發', () => { closeTown(); act(() => E.sail()); })));
        if (ch === 4 && E.canGoLake())
          box.appendChild(row(`<div class="iname unique">🕯 前往鏡湖</div><div class="isub">離開灰鷗號往內陸走，到鏡湖岸邊的湖岸營地，開始第 4 章。之後隨時可以從傳送點回來。</div>`,
            btn('出發', () => { closeTown(); act(() => E.goLake()); })));
        if (ch === 5 && E.canGoSummit())
          box.appendChild(row(`<div class="iname unique">🏔 前往誓約之巔</div><div class="isub">離開鏡湖往北走，到誓約之巔山腳的營地，開始第 5 章（最終章）。之後隨時可以從傳送點回來。</div>`,
            btn('出發', () => { closeTown(); act(() => E.goSummit()); })));
      }
      box.insertAdjacentHTML('beforeend', '<p class="hint">每個區域入口附近都有一座傳送點，第一次走上去就會啟動。</p>');
    } else if (townTab === 'quest') {
      const qlist = (L, side) => { let cur = true; for (const st of L) { const done = st.flag && S.flags[st.flag]; const cls = done ? 'q-done' : side ? 'q-todo' : cur ? 'q-cur' : 'q-todo';
        box.insertAdjacentHTML('beforeend', `<div class="qstep ${cls}">${done ? '✔' : !side && cur ? '▶' : '・'} ${esc(st.text)}</div>`); if (!done) cur = false; } };
      if (S.flags.ch5_start) {
        h('第 5 章　誓約之巔');
        qlist(D.QUEST.ch5);
        h('支線');
        qlist(D.QUEST.side5, true);
      }
      if (S.flags.ch4_start) {
        h(S.flags.ch5_start ? '第 4 章　倒懸之城（已完成）' : '第 4 章　倒懸之城');
        qlist(D.QUEST.ch4);
        h('支線');
        qlist(D.QUEST.side4, true);
        if (S.flags.c12_done && !S.flags.ch5_start) box.insertAdjacentHTML('beforeend', `<div class="qstep q-cur">${E.ch5Open() ? '【第 4 章　完】在傳送點選「前往誓約之巔」，開始第 5 章。' : '【第 4 章　完】第 5 章將在之後的版本開放。'}</div>`);
      }
      if (S.flags.ch3_start) {
        h(S.flags.ch4_start ? '第 3 章　雨港與腐林（已完成）' : '第 3 章　雨港與腐林');
        qlist(D.QUEST.ch3);
        h('支線');
        qlist(D.QUEST.side3, true);
        if (S.flags.c9_done && !S.flags.ch4_start) box.insertAdjacentHTML('beforeend', `<div class="qstep q-cur">${E.ch4Open() ? '【第 3 章　完】在傳送點選「前往鏡湖」，開始第 4 章。' : '【第 3 章　完】第 4 章將在之後的版本開放。'}</div>`);
      }
      if (S.flags.ch2_start) {
        h(S.flags.ch3_start ? '第 2 章　沉沙商都（已完成）' : '第 2 章　沉沙商都');
        qlist(D.QUEST.ch2);
        if (S.flags.c6_done && !S.flags.ch3_start) box.insertAdjacentHTML('beforeend', `<div class="qstep q-cur">${E.ch3Open() ? '【第 2 章　完】在傳送點選「搭灰鷗號出海」，開始第 3 章。' : '【第 2 章　完】第 3 章將在之後的版本開放。'}</div>`);
        if (E.knightJobOpen()) {
          h('🛡️ 替騎士團辦事');
          box.insertAdjacentHTML('beforeend', `<p class="hint">蕾雅娜手上總有騎士團殘部的差事。辦一件，騎士團就會替你在城裡說話（懸賞 −${D.KNIGHT_JOB.bounty}）。每次從野外回來可以接一件。</p>`);
          box.appendChild(row(`<div class="iname normal">${esc(E.knightJobName())}</div><div class="isub">目前懸賞 ${E.bounty()}／100</div>`,
            btn(E.knightJobReady() ? '去辦' : (E.bounty() ? '先去野外走一趟' : '沒有懸賞'), () => E.knightJob(), '', !E.knightJobReady())));
        }
        h('支線');
        qlist(D.QUEST.side2, true);
        h('第 1 章　霜燭修道院（已完成）');
      } else h('第 1 章　霜燭修道院');
      let cur = true;
      for (const st of D.QUEST.ch1) {
        const done = st.flag && S.flags[st.flag];
        const cls = done ? 'q-done' : cur ? 'q-cur' : 'q-todo';
        box.insertAdjacentHTML('beforeend', `<div class="qstep ${cls}">${done ? '✔' : cur ? '▶' : '・'} ${esc(st.text)}</div>`);
        if (!done) cur = false;
      }
      if (S.flags.c3_done && !S.flags.ch2_start) box.insertAdjacentHTML('beforeend', `<div class="qstep q-cur">${E.ch2Open() ? '【第 1 章　完】在營地的傳送點選「跟商隊南下」，開始第 2 章。' : '【第 1 章　完】第 2 章將在之後的版本開放。'}</div>`);
      if (S.flags.ch1_warden) {
        h('看守者');
        box.insertAdjacentHTML('beforeend', `<div class="qstep">蕾雅娜：${S.flags.leia_stays ? '留在你身邊' : '離開了，第 2 章會來追殺你'}</div>`);
        const vs = E.vassals();
        box.insertAdjacentHTML('beforeend', `<div class="qstep">部下 ${vs.length}/${D.WARDEN.vassalMax}${vs.length ? '：' + vs.map(v => esc(v.name)).join('、') : '（撞一下跪著的精英墮落者就能收為部下）'}</div>`);
      }
      h('支線');
      for (const st of D.QUEST.side) {
        const done = S.flags[st.flag];
        box.insertAdjacentHTML('beforeend', `<div class="qstep ${done ? 'q-done' : 'q-todo'}">${done ? '✔' : '・'} ${esc(st.text)}</div>`);
      }
    } else if (townTab === 'private') {
      h(`🌙 邀請${talkNpc.name}私下相處`);
      box.insertAdjacentHTML('beforeend', `<p class="hint">選一個只有你們兩個人的地方。對方會照自己的個性和你們目前的關係回應，可能答應、猶豫，也可能拒絕。${E.tentCamp() ? `（也可以直接點地圖上的${tentName()}邀人。）` : ''}</p>`);
      for (const pl of E.privatePlaces())
        box.appendChild(row(`<div class="iname normal">${esc(pl.name)}</div><div class="isub">${esc(pl.see)}</div>`,
          btn('邀請', () => { const n = Object.assign({}, talkNpc, { priv: pl }); closeTown(); openStory(n); })));
      box.appendChild(btn('返回', () => { townTab = talkSvc[0]; }, 'ghost'));
    } else if (townTab === 'tent') {
      const pl = E.privatePlaces(), tp = D.CAMPS[E.campId()].tentPlaces, mine = pl.find(o => o.id === tp[0]), theirs = pl.find(o => o.id === tp[1]);
      h(`🌙 邀誰到${tentName()}裡？`);
      if (!FP.Bridge.on) { box.insertAdjacentHTML('beforeend', '<p class="hint">私下相處要在 LunaTalk 的聊天裡玩才能用（AI 會演出這一段）。</p>'); return; }
      box.insertAdjacentHTML('beforeend', `<p class="hint">${tentName()}裡只有你們兩個人。對方會照自己的個性和你們目前的關係回應，可能答應、猶豫，也可能拒絕。</p>`);
      const L = E.inviteList();
      if (!L.length) box.insertAdjacentHTML('beforeend', '<p class="hint">營地裡現在沒有可以邀請的人。</p>');
      for (const n of L) {
        const go = place => () => { closeTown(); openStory(Object.assign({}, n, { priv: place })); };
        box.appendChild(row(`<div class="iname normal">${n.ch || ''} ${esc(n.name)}</div><div class="isub">${esc(n.title.split('　')[1] || '')}</div>`,
          btn(mine.name, go(mine)), btn(n.merc ? '對方的鋪位' : theirs.name, go(n.merc ? Object.assign({}, theirs, { name: '對方的鋪位', see: '傭兵們在營地角落搭的簡陋鋪位，對方的行囊和武器擱在一旁' }) : theirs), 'ghost')));
      }
      box.insertAdjacentHTML('beforeend', '<p class="hint">也可以撞一下對方，在交談視窗按「私下相處」，選其他地點（例如城牆上的瞭望台）。</p>');
    } else if (townTab === 'talk') {
    } else if (townTab === 'faceless') {
      const n = E.shardCount();
      h('收購腐化結晶');
      box.appendChild(row(`<div class="iname mat">🔻 腐化結晶 ×${n}</div><div class="ilines">每顆 ${D.CAMP_RULES.faceless.shardPrice} 金幣（其他人只出一半）</div>`,
        btn(n ? `全賣 ${n * D.CAMP_RULES.faceless.shardPrice}` : '沒有結晶', () => E.sellShards(), '', !n)));
      if (!E.fallenUnlocked()) {
        const need = D.FALLEN_TREE.shardPrice;
        h('墮落之力');
        box.appendChild(row(`<div class="iname corrupt">🖤 墮落系技能</div><div class="ilines">用 ${need} 顆腐化結晶交換，解鎖第三棵技能樹（你有 ${n} 顆）</div>`,
          btn(`交換（${need} 顆）`, () => E.unlockFallenTree(), '', n < need)));
      }
      if (E.amberStock() || (S.flags.ch2_start && (S.lv.campId === 'oasis' || S.lv.campId === 'ship'))) {
        h('黑琥珀');
        box.appendChild(row(`<div class="iname corrupt">🟤 黑琥珀 ×${E.amberStock()}</div><div class="ilines">${E.amberPrice()} 金幣。喝下 ${D.AMBER.turns} 回合內傷害 +${D.AMBER.dmg}%、每 ${D.AMBER.actEvery} 回合多動一次、掉寶率 +${D.AMBER.loot}%；腐化 +${D.AMBER.corr}，退了之後乾渴 ${D.AMBER.thirst} 回合</div>`,
          btn('買', () => E.buyAmber(), '', !E.amberStock() || S.gold < E.amberPrice())));
      }
      if (E.holyStock() || (S.flags.c6_devour && S.lv.campId === 'ship')) {
        h('聖水');
        box.appendChild(row(`<div class="iname corrupt">✨ 聖水 ×${E.holyStock()}</div><div class="ilines">${D.PLAGUE.holyPrice} 金幣。疫病全治、${D.PLAGUE.holyTurns} 回合內不會染疫；腐化 +${D.PLAGUE.holyCorr}，身上的根會再長一點</div>`,
          btn('買', () => E.buyHoly(), '', !E.holyStock() || S.gold < D.PLAGUE.holyPrice)));
      }
      h('暗紅裝（每次回營刷新）');
      (p.black || []).forEach((it, i) => box.appendChild(row(itemCard(it) + `<div class="ilines price">${it.price} 金幣</div>`, btn('買', () => E.buyBlack(i), '', S.gold < it.price))));
      if (!(p.black || []).length) box.insertAdjacentHTML('beforeend', '<div class="emptyslot">他兩手空空地看著你</div>');
    } else if (townTab === 'bribe') {
      const b = E.bounty(), bs = E.bountyStage(), c = E.bribeCost();
      h('🎯 打點城裡的人');
      box.insertAdjacentHTML('beforeend', `<p>你現在的懸賞：<b>${b}</b>／100（${esc(bs.name)}）。</p><p class="hint">艾絲黛認識城衛隊長，也認識貼告示的人。每打點一次懸賞 −${D.BOUNTY.bribeStep}，下一次會更貴。</p>`);
      box.appendChild(row(`<div class="iname normal">打點一次（懸賞 −${D.BOUNTY.bribeStep}）</div><div class="ilines">${c} 金幣</div>`, btn('打點', () => E.bribe(), '', !b || S.gold < c)));
      box.insertAdjacentHTML('beforeend', '<p class="hint">懸賞 20 起七泉驛漲價、賞金獵人出沒；40 起城衛見人就打；70 起下城區的傳送點被封。打倒攝政之後懸賞減半。</p>');
    } else if (townTab === 'shop') {
      h('雜貨' + (E.shopMul() > 1 ? (S.lv.campId === 'oasis' && E.bountyStage().shop > 1 ? `（懸賞在身，艾絲黛的價錢 ×${E.bountyStage().shop}）` : '（赫德漲價了）') : ''));
      D.TOWN.stock.forEach((s0, i) => {
        if (s0.camp && ![].concat(s0.camp).includes(S.lv.campId)) return;   // 草藥只在灰鷗號
        const nm = s0.kind === 'pot' ? D.POTIONS[s0.id] : D.MATS[s0.id], pr = E.stockPrice(i);
        box.appendChild(row(`<div class="iname ${s0.kind === 'pot' ? 'pot' : 'mat'}">${FP.ico(s0.kind === 'pot' ? 'it_pot_' + s0.id : 'it_' + s0.id, nm.ch)} ${esc(nm.name)}</div><div class="ilines">${pr} 金幣</div>`,
          btn('買', () => E.buyStock(i), '', S.gold < pr)));
      });
      h('裝備（每次回營刷新）');
      p.shop.forEach((it, i) => box.appendChild(row(itemCard(it) + `<div class="ilines price">${it.price} 金幣</div>`, btn('買', () => E.buyGear(i), '', S.gold < it.price))));
      if (!p.shop.length) box.insertAdjacentHTML('beforeend', '<div class="emptyslot">賣完了</div>');
      h(`賣出（背包 ${p.bag.length}/20）`);
      p.bag.forEach((it, i) => box.appendChild(row(itemCard(it), btn(`賣 ${E.sellPrice(it)}`, () => E.sell(i), 'ghost'))));
      if (!p.bag.length) box.insertAdjacentHTML('beforeend', '<div class="emptyslot">背包是空的</div>');
    } else if (townTab === 'stash') {
      h(`倉庫（${p.stash.length}/${D.TOWN.stashSize}）— 放在這裡的東西死亡也不會遺失`);
      p.stash.forEach((it, i) => box.appendChild(row(itemCard(it), btn('取出', () => E.stashTake(i)))));
      if (!p.stash.length) box.insertAdjacentHTML('beforeend', '<div class="emptyslot">倉庫是空的</div>');
      h(`背包（${p.bag.length}/20）`);
      p.bag.forEach((it, i) => box.appendChild(row(itemCard(it), btn('存入', () => E.stashPut(i)))));
    } else if (townTab === 'identify') {
      const n = p.bag.filter(b => b.unid).length, cost = E.identifyAllCost();
      h('鑑定');
      box.insertAdjacentHTML('beforeend', `<p class="hint">一次鑑定背包裡全部未鑑定的物品，每件 ${D.TOWN.identifyPrice} 金幣。</p>`);
      box.appendChild(btn(n ? `鑑定 ${n} 件（${cost} 金幣）` : '沒有未鑑定的物品', () => E.identifyAll(), 'big', !n || S.gold < cost));
    } else if (townTab === 'purify') {
      const ci = E.CG.stage(p.corr), cost = E.purifyCost(), pn = (talkNpc && talkNpc.name) || '伊蘿絲';
      h('淨化');
      box.insertAdjacentHTML('beforeend', `<p class="corr c${ci}">${D.CORRUPTION.icons[ci]} 目前腐化：<b>${D.CORRUPTION.stages[ci]}</b></p>` +
        `<p class="hint">${esc(pn)}能洗去你身上的黑氣，但曾經到達過的深處，會留下洗不掉的痕跡。到了「侵蝕」費用加倍，「墮落」之後${esc(pn)}做不到了。</p>`);
      if (E.purifyRefused()) box.insertAdjacentHTML('beforeend', `<div class="emptyslot cwarn">${esc(pn)}搖頭。${pn.startsWith('伊蘿絲') ? '她的禱詞已經碰不到你了。' : '你身上的黑氣已經深到洗不掉了。'}</div>`);
      else box.appendChild(btn(cost ? `淨化（${cost} 金幣）` : '已經無法再淨化', () => E.purify(), 'big', !cost || S.gold < cost));
      if (talkNpc && talkNpc.id === 'seth') {   // 賽斯：治疫病、剪根
        h('疫病');
        box.insertAdjacentHTML('beforeend', `<p class="hint">${p.plague ? `你身上有 ${p.plague} 層疫病。賽斯免費替你治好。` : '你身上沒有疫病。'}</p>`);
        box.appendChild(btn('治好疫病（免費）', () => E.sethCure(), 'big', !p.plague));
        h('剪根');
        box.insertAdjacentHTML('beforeend', `<p class="hint">${p.root ? `你身上：${esc(E.rootStage())}。` : '你身上沒有根。'}賽斯每次只剪一點，剪完 ${D.PLAGUE.trimTurns} 回合內最大生命 −${D.PLAGUE.trimHpPct}%。每出去一趟回來，才能再剪一次。</p>`);
        box.appendChild(btn(p.root && !E.canTrim() ? '這趟剪過了' : '剪掉一截根', () => E.sethTrim(), 'big', !E.canTrim()));
      }
    } else if (townTab === 'merc') {
      h('雇用');
      box.insertAdjacentHTML('beforeend', `<p class="hint">雇用價格＝你的等級 × ${D.MERC_PRICE.hire}（傭兵與你同級；沙漠來的貴三成，灰鷗號上的貴五成，倒懸之城和山上來的貴一倍）。一次帶一位，雇過的都留在名冊。</p>`);
      for (const id in D.MERCS) {
        const md = D.MERCS[id], why = E.canHire(id);
        if (md.ch2 && !S.flags.ch2_start) continue;
        if (md.ch3 && !S.flags.ch3_start) continue;
        if (md.ch4 && !S.flags.ch4_start) continue;
        if (md.ch5 && !S.flags.ch5_start) continue;
        const sk = md.skills.map(([lv, k]) => `${D.MERC_SKILL[k].name}（Lv${lv}）：${D.MERC_SKILL[k].desc}`).join('<br>');
        box.appendChild(row(`<div class="iname normal">${md.ch} ${md.name}　<small>${md.role}</small></div><div class="ilines">${esc(md.desc)}<br>${sk}</div>` +
          (why && why !== '金幣不夠' ? `<div class="sc-why">${esc(why)}</div>` : ''),
          btn(`雇用 ${E.mercHirePrice(id)}`, () => E.hire(id), '', !!why)));
      }
      h(`名冊（${S.roster.length}/${FP.CONFIG.party.rosterMax}）`);
      if (!S.roster.length) box.insertAdjacentHTML('beforeend', '<div class="emptyslot">還沒有雇用任何傭兵</div>');
      for (const a of S.roster) {
        if (!a.mid) continue;
        const out = S.allies.includes(a);
        const st = a.down ? '<span class="cwarn">倒下</span>' : out ? '<span class="on">出戰中</span>' : '待命';
        const eq = D.MERC_SLOTS.map(k => `${D.SLOT_NAME[k]}：${a.equip[k] ? esc(a.equip[k].name) : '—'}`).join('　');
        const card = row(`<div class="iname normal">${a.ch} ${a.name} Lv${a.lvl}　${st}</div>` +
          `<div class="ilines">生命 ${a.hp}/${a.maxhp}　傷害 ${a.dmin}–${a.dmax}　防禦 ${a.def}${a.res ? '　全抗 ' + a.res + '%' : ''}<br>${eq}</div>`,
          a.down ? btn(`復活 ${E.mercRevivePrice(a)}`, () => E.reviveMerc(a.uid), '', S.gold < E.mercRevivePrice(a)) : null,
          !a.down && !out ? btn('出戰', () => E.switchMerc(a.uid)) : null);
        box.appendChild(card);
        if (!a.down) {
          const modes = document.createElement('div'); modes.className = 'sc-btns';
          for (const k in D.MERC_MODE) modes.appendChild(btn(D.MERC_MODE[k], () => E.setMode(a.uid, k), a.mode === k ? 'on' : 'ghost'));
          for (const k of D.MERC_SLOTS) if (a.equip[k]) modes.appendChild(btn(`卸下${D.SLOT_NAME[k]}`, () => E.mercUnequip(a.uid, k), 'ghost'));
          box.appendChild(modes);
          const gear = S.p.bag.map((it, i) => [it, i]).filter(([it]) => it.kind === 'gear' && !it.unid && ['weapon', 'armor', 'helm'].includes(it.slot));
          if (gear.length) {
            const g2 = document.createElement('div'); g2.className = 'sc-btns';
            g2.insertAdjacentHTML('beforeend', '<span class="hint">給裝備：</span>');
            gear.forEach(([it, i]) => g2.appendChild(btn(it.name, () => E.mercEquip(a.uid, i), 'ghost small')));
            box.appendChild(g2);
          }
        }
      }
    } else if (townTab === 'oath') {
      const V = D.VOW, cur = E.vowInfo();
      h('立誓');
      box.insertAdjacentHTML('beforeend', '<p class="hint">一次只能立一個誓言，只在第 5 章的山上算。立誓之後進入的那一區（在山上的祭壇立誓就是那一區）清掉七成的怪物就算守住，可以三選一拿獎勵；違背了，腐化 +3、誓言作廢。倒下的話誓言作廢，不算背棄。</p>');
      if (cur) box.insertAdjacentHTML('beforeend', `<div class="emptyslot">你身上已經有一個誓言：「${esc(cur.name)}」${cur.pct != null ? `（已清 ${cur.pct}%）` : ''}。</div>`);
      for (const v of V.list) box.appendChild(row(`<b>「${esc(v.name)}」</b><span class="mut">　${esc(v.desc)}</span>`,
        btn('立誓', () => { if (E.swear(v.id)) closeTown(); }, '', !E.canSwear())));
    } else if (townTab === 'vowreward') {
      h('守住誓言的獎勵（三選一）');
      for (const r of D.VOW.rewards) box.appendChild(row(`<b>${esc(r.name)}</b><span class="mut">　${esc(r.desc)}</span>`,
        btn('選這個', () => { if (E.vowReward(r.id)) closeTown(); }, '', !E.vowPick())));
    } else if (townTab === 'respec') {
      const cost = E.respecCost();
      h('洗點');
      box.insertAdjacentHTML('beforeend', `<p class="hint">退回全部屬性點與技能點重新分配。價格會隨洗點次數越來越貴（已洗 ${p.respecs} 次）。</p>`);
      const b = btn(`洗點（${cost} 金幣）`, () => {}, 'big', S.gold < cost);
      b.onclick = () => { if (twoStep(b, `洗點（${cost} 金幣）`)) { E.respec(); renderTown(); render(); } };
      box.appendChild(b);
    }
    renderLog(S);
  }

  // ---------- 鍵盤 ----------
  const KEYMOVE = {
    ArrowUp: [0,-1], ArrowDown: [0,1], ArrowLeft: [-1,0], ArrowRight: [1,0],
    Numpad8: [0,-1], Numpad2: [0,1], Numpad4: [-1,0], Numpad6: [1,0],
    Numpad7: [-1,-1], Numpad9: [1,-1], Numpad1: [-1,1], Numpad3: [1,1],
    KeyK: [0,-1], KeyJ: [0,1], KeyH: [-1,0], KeyL: [1,0], KeyY: [-1,-1], KeyU: [1,-1], KeyB: [-1,1], KeyN: [1,1]
  };
  function anyModal() { return ['endingModal', 'bagModal', 'skillModal', 'classModal', 'townModal', 'shrineModal', 'eventModal', 'storyModal', 'rankModal', 'noticeModal', 'saveModal', 'clModal'].some(id => !$(id).classList.contains('hidden') && !(id === 'storyModal' && docked())); }
  function onKey(e) {
    const tg = e.target && e.target.tagName;
    if (tg === 'TEXTAREA' || tg === 'INPUT') { if (e.code === 'Escape' && docked()) e.target.blur(); return; }
    if (anyModal()) {
      if (!$('townModal').classList.contains('hidden')) { if (e.code === 'Escape') closeTown(); return; }
      if (!$('shrineModal').classList.contains('hidden')) { if (e.code === 'Escape') $('btnShrineNo').click(); return; }
      if (!$('storyModal').classList.contains('hidden')) { if (e.code === 'Escape') closeStory(); return; }
      if (!$('eventModal').classList.contains('hidden')) { if (e.code === 'Escape' && !$('btnEventLater').classList.contains('hidden')) $('btnEventLater').click(); return; }
      if (e.code === 'Escape' || e.code === 'KeyI' || e.code === 'KeyT') {
        if ($('classModal').classList.contains('hidden')) { $('bagModal').classList.add('hidden'); $('skillModal').classList.add('hidden'); $('rankModal').classList.add('hidden'); $('noticeModal').classList.add('hidden'); $('saveModal').classList.add('hidden'); render(); }
      }
      return;
    }
    const S = E.state(); if (!S) return;
    stopWalk();
    const mv = KEYMOVE[e.code];
    if (mv) { e.preventDefault(); if (e.repeat && busy) return; return act(() => E.move(mv[0], mv[1])); }
    if (/^Digit[1-6]$/.test(e.code)) { const id = S.p.hotbar[+e.code.slice(5) - 1]; if (id) act(() => E.skill(id)); return; }
    const bi = ['KeyQ', 'KeyW', 'KeyE', 'KeyR'].indexOf(e.code);
    if (bi >= 0) return act(() => E.usePotion(bi));
    switch (e.code) {
      case 'KeyG': return act(E.pickup);
      case 'Enter': case 'Period': return act(E.useStairs);
      case 'Space': case 'Numpad5': e.preventDefault(); return act(E.wait);
      case 'KeyI': case 'KeyC': return openBag();
      case 'KeyT': return openSkills();
      case 'KeyP': return $('btnTown').click();
      case 'KeyM': if (E.cycleMode()) render(); return;
      case 'Escape': if (S.mode === 'target') { E.cancelTarget(); render(); } return;
    }
  }

  function start(seed, cls, who) {
    stopWalk(); busy = false; queued = null;
    E.newGame(seed, cls, who);
    curLevel = null; lastLogSeq = -1;
    render();
  }

  let resizeT = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeT);
    resizeT = setTimeout(() => { const ov = VIEW, oc = CS; layout(); if (E.state() && (ov !== VIEW || oc !== CS)) render(); else curLevel = E.state() && E.state().lv; if (E.state()) applyDock(); }, 200);
  });

  window.addEventListener('DOMContentLoaded', () => {
    injectTex();
    layout();
    build();
    document.addEventListener('keydown', onKey);
    store = window.LTStore ? window.LTStore.create(FP.CONFIG.game) : null;
    const boot = () => {
      if (store) {
        const errBar = () => {
          const e = store.lastError || {}, mem = store.mode === 'memory', cl = FP.Cloud.on() && FP.Cloud.code();
          $('saveErr').innerHTML = (mem ? '⚠ 這個瀏覽器不讓面板存資料（可能是私密瀏覽，或封鎖了跨網站資料），關掉頁面進度就會消失。'
            : '⚠ 存檔暫時失敗，會自動再試。') + (cl ? '雲端存檔仍會備份。' : '建議開啟「☁ 存檔」裡的雲端存檔。') +
            (e.msg ? `<small>原因：${esc(e.where || '')} ${esc(e.msg)}</small>` : '');
          $('saveErr').classList.remove('hidden');
        };
        store.onError = errBar;
        store.onOk = () => $('saveErr').classList.add('hidden');
        E.attachStore(store);
        FP.Cloud.init(store);
        E.onSave = () => FP.Cloud.soon();
        if (store.mode === 'memory') errBar();
      }
      const saved = store && store.get(FP.CONFIG.saveKey);
      if (saved && E.load(saved)) { curLevel = null; lastLogSeq = -1; render(); showEnding(); }
      else openClassSelect();
      FP.Bridge.start();
      FP.Notice.load().then(() => { if (FP.Notice.shouldPop()) openNotice(); });
    };
    if (store) store.ready.then(boot, boot); else boot();
  });
})();
