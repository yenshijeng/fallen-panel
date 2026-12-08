// fallen-panel M1-2 — 畫面與操作（移動動畫、點擊操作）
(function () {
  const FP = window.FP, D = FP.DATA, T = D.TILE, E = FP.E;
  const $ = id => document.getElementById(id);
  const P_MS = 130, M_MS = 170;           // 玩家、怪物一步的動畫時間
  let VIEW = 11, HALF = 5, CS = 40;       // 視窗格數、格子像素
  let tiles = [], tileCache = [], curLevel = null;
  const sprites = new Map();              // uid → div
  let busy = false, queued = null, walk = null, lastLogSeq = -1, mini, miniCtx;

  // ---------- 版面尺寸 ----------
  function layout() {
    VIEW = window.innerWidth < 480 ? 9 : 11;
    HALF = (VIEW - 1) >> 1;
    CS = Math.floor(Math.min(43, (Math.min(window.innerWidth, 520) - 20) / VIEW));
    document.documentElement.style.setProperty('--cs', CS + 'px');
    document.documentElement.style.setProperty('--view', VIEW);
    curLevel = null;   // 強制重建
  }

  function build() {
    mini = $('mini'); miniCtx = mini.getContext('2d');
    const dirs = [[-1,-1],[0,-1],[1,-1],[-1,0],null,[1,0],[-1,1],[0,1],[1,1]];
    const arrows = ['↖','↑','↗','←','⏳','→','↙','↓','↘'];
    const pad = $('dpad'); pad.innerHTML = '';
    dirs.forEach((d, i) => {
      const b = document.createElement('button');
      b.textContent = arrows[i];
      b.onclick = () => { stopWalk(); act(d ? () => E.move(d[0], d[1]) : () => E.wait()); };
      pad.appendChild(b);
    });
    const sk = $('skills'); sk.innerHTML = '';
    D.SKILLS.forEach((s, i) => {
      const b = document.createElement('button');
      b.className = 'skill'; b.id = 'sk' + i;
      b.innerHTML = `<span class="ico">${s.ch}</span><span class="nm">${s.name}</span><span class="mp">${s.mp}</span><span class="key">${i + 1}</span>`;
      b.title = s.desc;
      b.onclick = () => { stopWalk(); act(() => E.skill(i)); };
      sk.appendChild(b);
    });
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
    $('btnClose').onclick = () => $('bagModal').classList.add('hidden');
    $('btnRespawn').onclick = () => act(E.respawn);
    $('btnNew').onclick = () => { if (confirmNew()) start(Date.now()); };
    $('view').addEventListener('click', onTap);
  }

  function confirmNew() {
    const b = $('btnNew');
    if (b.dataset.armed) { delete b.dataset.armed; b.textContent = '重新開始'; return true; }
    b.dataset.armed = '1'; b.textContent = '再按一次確認';
    setTimeout(() => { delete b.dataset.armed; b.textContent = '重新開始'; }, 2500);
    return false;
  }

  // ---------- 行動與兩段動畫 ----------
  // 1. 玩家動作 → 畫面播放玩家移動／攻擊
  // 2. 停頓後執行怪物回合 → 播放怪物移動／攻擊
  function act(fn, done) {
    if (busy) { queued = { fn, done }; return; }
    if (!fn()) { if (done) done(false); return; }
    const S = E.state();
    render();
    if (!S.turnPending) { if (done) done(true); return; }
    busy = true;
    setTimeout(() => {
      E.finishTurn();
      render();
      setTimeout(() => {
        busy = false;
        if (done) done(true);
        if (queued) { const q = queued; queued = null; act(q.fn, q.done); }
      }, M_MS);
    }, P_MS);
  }

  // ---------- 點擊地圖 ----------
  function tileFromEvent(ev) {
    const r = $('world').getBoundingClientRect();
    return { x: Math.floor((ev.clientX - r.left) / CS), y: Math.floor((ev.clientY - r.top) / CS) };
  }

  function onTap(ev) {
    const S = E.state(), lv = S.lv, p = S.p;
    if (S.dead) return;
    const { x, y } = tileFromEvent(ev);
    if (x < 0 || y < 0 || x >= lv.w || y >= lv.h) return;
    stopWalk();
    const dx = x - p.x, dy = y - p.y, adx = Math.abs(dx), ady = Math.abs(dy);
    const m = lv.vis[x + y * lv.w] ? E.monAt(x, y) : null;

    // 點自己：樓梯 → 拾取 → 等待
    if (!dx && !dy) {
      const t = lv.map[x + y * lv.w];
      if (t === T.DOWN || t === T.UP) return act(E.useStairs);
      if (E.itemsAt(x, y).some(f => f.kind === 'gear')) return act(E.pickup);
      return act(E.wait);
    }
    const sx = Math.sign(dx), sy = Math.sign(dy);

    // 技能瞄準中：點怪物（或任一格）＝朝那個方向施放
    if (S.mode === 'target') {
      const sk = D.SKILLS[S.pending];
      if (sk.id === 'bash' && Math.max(adx, ady) !== 1) { note('重擊只能打相鄰的敵人。'); return; }
      if (sk.id === 'charge' && !(dx === 0 || dy === 0 || adx === ady)) { note('突進只能朝直線或斜線方向。'); return; }
      return act(() => E.move(sx, sy));
    }
    // 相鄰怪物：攻擊
    if (m && Math.max(adx, ady) === 1) return act(() => E.move(sx, sy));
    // 其他：自動走過去（走到怪物旁邊就停）
    if (!lv.seen[x + y * lv.w]) return;
    startWalk(x, y, !!m);
  }

  function note(text) { const S = E.state(); S.log.push({ text, cls: 'warn' }); S.logSeq++; render(); }

  function visibleMonIds() {
    const S = E.state(), lv = S.lv;
    return new Set(lv.mons.filter(m => lv.vis[m.x + m.y * lv.w]).map(m => m.uid));
  }

  function startWalk(tx, ty, toMonster) {
    walk = { tx, ty, toMonster, seen: visibleMonIds(), hp: E.state().p.hp, steps: 0 };
    walkStep();
  }
  function stopWalk() { walk = null; }

  function walkStep() {
    if (!walk) return;
    const S = E.state(), lv = S.lv, p = S.p, w = walk;
    if (S.dead || w.steps++ > 40) return stopWalk();
    if (p.x === w.tx && p.y === w.ty) return stopWalk();
    if (w.toMonster && Math.max(Math.abs(w.tx - p.x), Math.abs(w.ty - p.y)) <= 1) return stopWalk();
    // 只走已探索的格子
    const map = new Uint8Array(lv.map);
    for (let i = 0; i < map.length; i++) if (!lv.seen[i]) map[i] = T.WALL;
    const dist = FP.bfs(map, lv.w, lv.h, w.tx, w.ty);
    let best = null, bd = dist[p.x + p.y * lv.w];
    if (bd < 0) return stopWalk();
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
      const nx = p.x + dx, ny = p.y + dy;
      if (!E.passable(nx, ny) || E.monAt(nx, ny)) continue;
      const d = dist[nx + ny * lv.w];
      if (d >= 0 && d < bd) { bd = d; best = [dx, dy]; }
    }
    if (!best) return stopWalk();
    act(() => E.move(best[0], best[1]), ok => {
      if (!walk || !ok) return stopWalk();
      const S2 = E.state();
      // 看到新怪物或受傷就停下
      const now = visibleMonIds();
      for (const id of now) if (!walk.seen.has(id)) { note('發現敵人，停下腳步。'); return stopWalk(); }
      if (S2.p.hp < walk.hp) return stopWalk();
      walk.seen = now;
      walkStep();
    });
  }

  // ---------- 繪製 ----------
  function buildLevel(lv) {
    curLevel = lv;
    const world = $('world'), layer = $('tiles');
    world.style.width = lv.w * CS + 'px';
    world.style.height = lv.h * CS + 'px';
    layer.style.gridTemplateColumns = `repeat(${lv.w}, ${CS}px)`;
    layer.innerHTML = '';
    tiles = []; tileCache = [];
    for (let i = 0; i < lv.w * lv.h; i++) {
      const d = document.createElement('div');
      d.className = 'cell void';
      layer.appendChild(d);
      tiles.push(d); tileCache.push({ cls: 'cell void', txt: '' });
    }
    $('ents').innerHTML = '';
    sprites.clear();
    world.classList.add('noanim');
  }

  function tileLook(lv, i) {
    const t = lv.map[i], field = lv.area.type === 'field', v = lv.variant[i];
    if (t === T.WALL) return field ? ['f-wall', ['🌲', '🪨', '🌲', ''][v]] : ['d-wall', ''];
    const base = field ? 'f-floor' : 'd-floor';
    if (t === T.DOWN) return [base + ' stair', '▼'];
    if (t === T.UP) return [base + ' stair', '▲'];
    return [base, ''];
  }

  function placeSprite(id, x, y, ch, cls) {
    let el = sprites.get(id), instant = false;
    if (!el) {
      el = document.createElement('div');
      el.innerHTML = '<span class="body"></span>';
      $('ents').appendChild(el);
      sprites.set(id, el);
      instant = true;
    }
    if (el.dataset.hidden) instant = true;
    if (instant) el.style.transition = 'none';
    el.style.transform = `translate(${x * CS}px, ${y * CS}px)`;
    if (instant) { void el.offsetWidth; el.style.transition = ''; }
    delete el.dataset.hidden;
    el.className = 'spr ' + cls;
    const body = el.firstChild;
    if (body.textContent !== ch) body.textContent = ch;
    return el;
  }

  function render() {
    const S = E.state(), lv = S.lv, p = S.p;
    if (curLevel !== lv) buildLevel(lv);

    // 地形與地上物品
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
          txt = f.kind === 'gold' ? '💰' : f.item.ch;
          if (f.kind === 'gear') cls += f.item.rarity === 'magic' ? ' it-magic' : ' it-normal';
        }
      }
      const c = tileCache[i];
      if (c.cls !== cls) { tiles[i].className = cls; c.cls = cls; }
      if (c.txt !== txt) { tiles[i].textContent = txt; c.txt = txt; }
    }

    // 鏡頭跟著玩家
    const world = $('world');
    world.style.transform = `translate(${(HALF - p.x) * CS}px, ${(HALF - p.y) * CS}px)`;
    if (world.classList.contains('noanim')) { void world.offsetWidth; world.classList.remove('noanim'); }

    // 角色
    const alive = new Set(['p']);
    placeSprite('p', p.x, p.y, '⚔️', 'player');
    for (const m of lv.mons) {
      alive.add(m.uid);
      if (!lv.vis[m.x + m.y * lv.w]) {
        const el = sprites.get(m.uid);
        if (el) { el.dataset.hidden = '1'; el.className = 'spr gone'; }
        continue;
      }
      const el = placeSprite(m.uid, m.x, m.y, m.ch, 'mon' + (m.boss ? ' boss' : '') + (S.target === m ? ' targeted' : '') + (m.stun ? ' stunned' : ''));
      el.style.setProperty('--hp', Math.max(0, m.hp / m.maxhp));
    }
    playFx(S);
    for (const [id, el] of sprites) if (!alive.has(id)) { sprites.delete(id); el.remove(); }

    renderMini(S);
    renderHud(S);
    renderLog(S);
    $('deathModal').classList.toggle('hidden', !S.dead);
    document.body.classList.toggle('targeting', S.mode === 'target');
  }

  function playFx(S) {
    const list = S.fx.splice(0);
    for (const f of list) {
      if (f.k === 'lunge') {
        const el = sprites.get(f.who); if (!el) continue;
        const b = el.firstChild;
        b.style.setProperty('--lx', f.dx * CS * 0.35 + 'px');
        b.style.setProperty('--ly', f.dy * CS * 0.35 + 'px');
        b.classList.remove('lunge'); void b.offsetWidth; b.classList.add('lunge');
      } else if (f.k === 'float') {
        const d = document.createElement('div');
        d.className = 'float ' + f.c;
        d.innerHTML = '<span></span>';
        d.firstChild.textContent = f.t;
        d.style.transform = `translate(${f.x * CS}px, ${f.y * CS}px)`;
        $('ents').appendChild(d);
        setTimeout(() => d.remove(), 900);
      } else if (f.k === 'die') {
        const el = sprites.get(f.uid); if (!el) continue;
        sprites.delete(f.uid);
        el.className = el.className + ' dying';
        setTimeout(() => el.remove(), 400);
      } else if (f.k === 'shot') {
        const d = document.createElement('div');
        d.className = 'shot'; d.textContent = '➶';
        d.style.transform = `translate(${f.x0 * CS}px, ${f.y0 * CS}px)`;
        $('ents').appendChild(d);
        void d.offsetWidth;
        d.style.transform = `translate(${f.x1 * CS}px, ${f.y1 * CS}px)`;
        setTimeout(() => d.remove(), 260);
      } else if (f.k === 'spin') {
        const el = sprites.get('p'); if (!el) continue;
        const b = el.firstChild; b.classList.remove('spin'); void b.offsetWidth; b.classList.add('spin');
      }
    }
  }

  function renderMini(S) {
    const lv = S.lv, k = 3;
    if (mini.width !== lv.w * k) { mini.width = lv.w * k; mini.height = lv.h * k; }
    miniCtx.fillStyle = '#000'; miniCtx.fillRect(0, 0, mini.width, mini.height);
    for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
      const i = x + y * lv.w;
      if (!lv.seen[i]) continue;
      const t = lv.map[i];
      miniCtx.fillStyle = t === T.WALL ? '#4a4038' : t === T.FLOOR ? (lv.vis[i] ? '#a89878' : '#6b6050') : '#ffd34d';
      miniCtx.fillRect(x * k, y * k, k, k);
    }
    for (const m of lv.mons) if (lv.vis[m.x + m.y * lv.w]) { miniCtx.fillStyle = '#e04040'; miniCtx.fillRect(m.x * k, m.y * k, k, k); }
    miniCtx.fillStyle = '#4de0ff'; miniCtx.fillRect(S.p.x * k - 1, S.p.y * k - 1, k + 2, k + 2);
  }

  function renderHud(S) {
    const p = S.p, st = S.st;
    $('hpFill').style.width = (100 * p.hp / st.maxhp) + '%';
    $('hpText').textContent = `${p.hp}/${st.maxhp}`;
    $('mpFill').style.width = (100 * p.mp / st.maxmp) + '%';
    $('mpText').textContent = `${p.mp}/${st.maxmp}`;
    $('xpFill').style.width = (100 * p.xp / D.xpNeed(p.lvl)) + '%';
    $('lvl').textContent = `Lv ${p.lvl}`;
    $('gold').textContent = `💰 ${S.gold}`;
    $('area').textContent = S.lv.area.name;
    $('seed').textContent = `種子 ${S.seed}`;
    const tg = S.target && S.target.hp > 0 && S.lv.mons.includes(S.target) ? S.target : null;
    $('tbar').classList.toggle('invis', !tg);
    if (tg) {
      $('tName').textContent = tg.name + (tg.boss ? '（首領）' : '');
      $('tFill').style.width = (100 * tg.hp / tg.maxhp) + '%';
    }
    D.SKILLS.forEach((s, i) => {
      const b = $('sk' + i);
      b.classList.toggle('nomp', p.mp < s.mp);
      b.classList.toggle('armed', S.mode === 'target' && S.pending === i);
    });
    for (let i = 0; i < 4; i++) {
      const it = p.belt[i], b = $('belt' + i);
      b.innerHTML = it ? `${it.ch}<span class="key">${i + 5}</span>` : `<span class="key">${i + 5}</span>`;
      b.classList.toggle('empty', !it);
    }
    const t = S.lv.map[p.x + p.y * S.lv.w];
    $('btnStairs').classList.toggle('lit', t === T.DOWN || t === T.UP);
    $('btnPick').classList.toggle('lit', E.itemsAt(p.x, p.y).some(f => f.kind === 'gear'));
  }

  function renderLog(S) {
    if (S.logSeq === lastLogSeq) return;
    lastLogSeq = S.logSeq;
    $('log').innerHTML = S.log.slice(-7).map(l => `<div class="l ${l.cls}">${esc(l.text)}</div>`).join('');
  }
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

  // ---------- 背包 ----------
  function openBag() { stopWalk(); $('bagModal').classList.remove('hidden'); renderBag(); }
  function itemCard(it) {
    const cls = it.kind === 'pot' ? 'pot' : it.rarity;
    const lines = it.kind === 'gear' ? E.itemLines(it).map(esc).join('<br>') : '';
    return `<div class="iname ${cls}">${it.ch} ${esc(it.name)}</div><div class="ilines">${lines}</div>`;
  }
  function renderBag() {
    const S = E.state(), p = S.p, st = S.st;
    $('stats').innerHTML =
      `<b>斷誓騎士（暫名）</b> Lv ${p.lvl}　經驗 ${p.xp}/${D.xpNeed(p.lvl)}<br>` +
      `力量 ${st.str}　敏捷 ${st.dex}　體魄 ${st.vit}　靈力 ${st.ene}<br>` +
      `傷害 ${Math.round(st.dmin * st.mult)}–${Math.round(st.dmax * st.mult)}` +
      (st.fire ? `　🔥+${st.fire}` : '') + (st.cold ? `　❄️+${st.cold}` : '') +
      `　命中值 ${st.arTotal}　防禦 ${st.defTotal}` + (st.ls ? `　生命竊取 ${st.ls}%` : '');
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
      if (it.kind === 'gear') {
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

  // ---------- 鍵盤 ----------
  const KEYMOVE = {
    ArrowUp: [0,-1], ArrowDown: [0,1], ArrowLeft: [-1,0], ArrowRight: [1,0],
    Numpad8: [0,-1], Numpad2: [0,1], Numpad4: [-1,0], Numpad6: [1,0],
    Numpad7: [-1,-1], Numpad9: [1,-1], Numpad1: [-1,1], Numpad3: [1,1],
    KeyK: [0,-1], KeyJ: [0,1], KeyH: [-1,0], KeyL: [1,0], KeyY: [-1,-1], KeyU: [1,-1], KeyB: [-1,1], KeyN: [1,1]
  };
  function onKey(e) {
    if (!$('bagModal').classList.contains('hidden')) { if (e.code === 'Escape' || e.code === 'KeyI') $('bagModal').classList.add('hidden'); return; }
    stopWalk();
    const mv = KEYMOVE[e.code];
    if (mv) { e.preventDefault(); if (e.repeat && busy) return; return act(() => E.move(mv[0], mv[1])); }
    switch (e.code) {
      case 'Digit1': case 'Digit2': case 'Digit3': return act(() => E.skill(+e.code.slice(5) - 1));
      case 'Digit5': case 'Digit6': case 'Digit7': case 'Digit8': return act(() => E.usePotion(+e.code.slice(5) - 5));
      case 'KeyG': return act(E.pickup);
      case 'Enter': case 'Period': return act(E.useStairs);
      case 'Space': case 'Numpad5': e.preventDefault(); return act(E.wait);
      case 'KeyI': return openBag();
      case 'Escape': { const S = E.state(); if (S.mode === 'target') { S.mode = 'normal'; S.pending = null; render(); } return; }
    }
  }

  function start(seed) {
    stopWalk(); busy = false; queued = null;
    E.newGame(seed);
    curLevel = null; lastLogSeq = -1;
    render();
  }

  let resizeT = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeT);
    resizeT = setTimeout(() => { const old = VIEW, oc = CS; layout(); if (old !== VIEW || oc !== CS) render(); else curLevel = E.state().lv; }, 200);
  });
  window.addEventListener('DOMContentLoaded', () => {
    layout();
    build();
    document.addEventListener('keydown', onKey);
    start(Date.now());
  });
})();
