// fallen-panel M7-2 — 雲端存檔（用共用模組 lt-cloud.js，後端 lt-save Worker，比照異世界迷宮 M7）
// ・同步碼一組通用所有卡（和萬界、修仙、異世界迷宮共用）；紀錄依卡片 roleId 分開，不能跨卡讀。
// ・這款一張卡只有一份進度，所以雲端只有一個鍵 main。
// ・存檔後約 10 秒自動上傳，離開頁面時立刻送；打開面板時，雲端那份如果是別台裝置後來玩的，就並排比較讓玩家選。
// 這裡只管邏輯；畫面在 ui.js（FP.Cloud.onChange／onConflict／onOffer／onLoaded）。
(function () {
  const FP = window.FP;
  const KEY = 'main', ZP = 'SZ1.';
  const C = FP.Cloud = { st: '', msg: '', remote: null, auto: true, onChange: null, onConflict: null, onOffer: null, onLoaded: null };
  let CL = null, store = null, t = 0, busy = false, sig = '', pre = null, checkedRole = '';
  let since = 0, prepAt = 0, prepT = 0;   // since：第一筆還沒上傳的存檔時間；prepAt：上次準備的時間
  const E = () => FP.E;
  const role = () => (FP.Bridge && FP.Bridge.role) || window.FP_CLOUD_ROLE || '';
  const changed = () => { if (C.onChange) try { C.onChange(); } catch (e) { } };
  function mark(st, msg) { C.st = st; C.msg = msg || ''; changed(); }

  // ---- 壓縮（deflate-raw + base64），和異世界迷宮同一種格式 ----
  function b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
  function unb64(t) { const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  const pipe = (u8, T) => new Response(new Blob([u8]).stream().pipeThrough(new T('deflate-raw'))).arrayBuffer().then(b => new Uint8Array(b));
  const plain = str => btoa(unescape(encodeURIComponent(str)));
  C.zip = function (str) {
    if (typeof CompressionStream === 'undefined') return Promise.resolve(plain(str));
    return pipe(new TextEncoder().encode(str), CompressionStream).then(u => ZP + b64(u)).catch(() => plain(str));
  };
  C.unzip = function (c) {
    c = String(c || '').replace(/\s+/g, '');
    if (c.indexOf(ZP) !== 0) return Promise.resolve().then(() => decodeURIComponent(escape(atob(c))));
    if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('這個瀏覽器不能讀壓縮存檔'));
    return pipe(unb64(c.slice(ZP.length)), DecompressionStream).then(u => new TextDecoder().decode(u));
  };

  // ---- 本機記錄（放在遊戲自己的 lt-store 裡） ----
  function kv() {
    return {
      get: k => Promise.resolve(store.get('cl.' + k)),
      set: (k, v) => { store.set('cl.' + k, String(v)); return Promise.resolve(); },
      del: k => { store.del('cl.' + k); return Promise.resolve(); }
    };
  }
  const atKey = () => 'cl.at.' + role();
  function syncAt(at) { if (at) store.set(atKey(), String(at)); }

  C.init = function (st) {
    store = st;
    if (!window.LTCloud || !store) return;
    C.auto = store.get('cl.auto') !== '0';
    CL = LTCloud.create({ game: FP.CONFIG.game, store: kv(), role });
    CL.load().then(changed);
  };
  C.on = () => !!CL;
  C.code = () => (CL ? CL.code() : '');
  C.fmt = c => (window.LTCloud ? LTCloud.fmt(c) : c);
  C.msgOf = e => (window.LTCloud ? LTCloud.msg(e) : String(e));
  C.hasRole = () => !!role();
  const ready = () => !!(CL && CL.code() && role() && E().state());
  function label() { const s = E().snapshot(); return `${s.name}・${s.cls} Lv${s.lvl}・${s.area}`; }

  C.statusText = function () {
    if (!CL || !CL.code()) return '';
    if (!role()) return '只有在 LunaTalk 裡打開這張卡時才能用雲端存檔';
    return { '': C.auto ? '' : '自動上傳已關閉', wait: '有新進度，稍後上傳', up: '上傳中…', ok: '已同步', err: '上次上傳失敗：' + C.msg + '（下次存檔會再試）',
      conflict: '雲端和這台的進度不一樣，自動上傳暫停' }[C.st] || '';
  };
  C.glyph = () => (!CL || !CL.code()) ? '' : ({ wait: '…', up: '↑', ok: '✓', err: '✕', conflict: '⚠' }[C.st] || '');

  // ---- 自動上傳 ----
  C.soon = function (now) {
    if (!C.auto || !ready() || C.st === 'conflict') return;
    clearTimeout(t);
    if (C.st !== 'up') mark('wait');
    // 停手 10 秒就上傳；一直在玩的話，最久 60 秒也會上傳一次
    const n = Date.now(); if (!since) since = n;
    const maxw = window.FP_CLOUD_MAXWAIT || 60000, delay = window.FP_CLOUD_DELAY || 10000;
    t = setTimeout(() => upload(), now ? 50 : Math.max(50, Math.min(delay, since + maxw - n)));
    if (!now) prepSoon();
  };
  // 準備離開頁面要送的內容：最多每 3 秒做一次壓縮，最後一步一定會補做
  function prepSoon() {
    if (prepT) return;
    const wait = Math.max(0, prepAt + 3000 - Date.now());
    prepT = setTimeout(() => { prepT = 0; prepAt = Date.now(); prep(); }, wait);
  }
  // 先準備好要送的內容：離開頁面時來不及壓縮
  function prep() {
    if (!ready() || busy) return;
    const str = E().serialize(), at = E().state().savedAt, r = role();
    pre = null;
    C.zip(str).then(code => CL.ver(KEY, r).then(base => { if (E().state() && E().state().savedAt === at && r === role()) pre = { code, base, at, r, label: label() }; }));
  }
  function put(code, base, lb, r, keep) {
    const go = b => CL.put(KEY, { base: b, label: lb, uSeen: 0, data: code }, { role: r, keep });
    // 雲端那份被刪掉（conflict 但沒有 remote）→ 當作新的再送一次
    return go(base).then(res => (!res.ok && res.err === 'conflict' && res.body && !res.body.remote) ? go(0) : res);
  }
  function done(res, code, at, r) {
    if (r !== role()) return;
    if (res.ok) { CL.setVer(KEY, res.body.ver, r); syncAt(at); sig = code; C.remote = null; pre = null; mark(t ? 'wait' : 'ok'); if (t) prepSoon(); return; }
    if (res.err === 'conflict') { C.remote = res.body && res.body.remote; mark('conflict'); if (C.onConflict) C.onConflict(); return; }
    mark('err', C.msgOf(res.err));
  }
  function upload(keep) {
    clearTimeout(t); t = 0;
    if (!ready()) return;
    if (busy) { t = setTimeout(() => upload(), 3000); return; }
    const str = E().serialize(), at = E().state().savedAt, r = role(), lb = label();
    busy = true; pre = null; since = 0; mark('up');
    C.zip(str).then(code => {
      if (code === sig) { busy = false; mark('ok'); return; }
      return CL.ver(KEY, r).then(base => put(code, base, lb, r, keep)).then(res => { busy = false; done(res, code, at, r); });
    }).catch(() => { busy = false; mark('err', C.msgOf('net')); });
  }
  function flush() {
    if (!(t && C.st === 'wait')) return;
    const p = pre;
    // 準備好的那份可能落後幾步也沒關係：下次打開時這台的存檔比較新，會自動補傳
    if (!p || busy || !E().state() || p.r !== role()) { upload(true); return; }
    clearTimeout(t); t = 0; pre = null; since = 0; busy = true; mark('up');
    put(p.code, p.base, p.label, p.r, true).then(res => { busy = false; done(res, p.code, p.at, p.r); }, () => { busy = false; mark('err', C.msgOf('net')); });
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('pagehide', flush);

  // ---- 打開面板時檢查：別台玩過 → 比較；這台還沒開局而雲端有 → 問要不要載入 ----
  C.check = function (force) {
    if (!CL || !CL.code() || !role()) return;
    const r = role();
    if (!force && checkedRole === r) return;
    checkedRole = r;
    CL.list().then(res => {
      if (!res.ok || r !== role()) return;
      const x = (res.body.items || []).filter(i => i.key === KEY)[0];
      if (!E().state()) { if (x && C.onOffer) C.onOffer(x); return; }
      if (!x) { mark(''); C.soon(true); return; }
      CL.ver(KEY, r).then(base => {
        if (x.ver === base) {
          const last = +store.get(atKey()) || 0;
          if ((E().state().savedAt || 0) > last) C.soon(true); else mark('ok');
          return;
        }
        C.remote = x; mark('conflict'); if (C.onConflict) C.onConflict();
      });
    });
  };
  // 讀雲端那份的內容（比較用，不載入）
  C.peekRemote = function () {
    return CL.get(KEY).then(res => {
      if (!res.ok) return { err: res.err };
      return C.unzip(res.body.data).then(str => ({ body: res.body, info: E().peek(str), str }), () => ({ body: res.body, info: null }));
    });
  };
  // 用雲端的進度
  C.useCloud = function () {
    clearTimeout(t); t = 0; pre = null;
    return C.peekRemote().then(x => {
      if (x.err) return C.msgOf(x.err === 'not_found' ? 'not_found' : x.err);
      if (!x.str || !E().load(x.str)) return '雲端存檔無法讀取';
      store.set(FP.CONFIG.saveKey, x.str);
      CL.setVer(KEY, x.body.ver);
      syncAt(E().state().savedAt);
      sig = ''; C.remote = null; mark('ok');
      if (C.onLoaded) C.onLoaded();
      return '';
    });
  };
  // 用這台的進度（覆蓋雲端）；也是手動上傳
  C.useMine = function (force) {
    if (!ready()) return Promise.resolve(role() ? '還沒有進度可以上傳' : C.msgOf('no_role'));
    clearTimeout(t); t = 0; pre = null;
    const str = E().serialize(), at = E().state().savedAt, r = role(), lb = label();
    busy = true; mark('up');
    return C.zip(str).then(code => CL.ver(KEY, r).then(base => put(code, force && C.remote ? C.remote.ver : base, lb, r)).then(res => {
      busy = false; done(res, code, at, r);
      return res.ok ? '' : res.err === 'conflict' ? 'conflict' : C.msgOf(res.err);
    })).catch(() => { busy = false; mark('err', C.msgOf('net')); return C.msgOf('net'); });
  };
  C.remoteVer = () => (C.remote ? C.remote.ver : 0);

  // ---- 同步碼 ----
  function setCode(c) {
    clearTimeout(t); t = 0; pre = null; sig = ''; C.remote = null; checkedRole = ''; C.st = '';
    return CL.setCode(c).then(() => { if (FP.Bridge) FP.Bridge.cloudCode(CL.code()); changed(); });
  }
  C.turnOn = () => setCode(LTCloud.genCode()).then(() => C.check(true));
  C.useCode = function (txt) {
    const c = LTCloud.norm(txt);
    if (!c) return Promise.resolve('同步碼格式不對（16 個英數字）');
    return setCode(c).then(() => { C.check(true); return ''; });
  };
  C.turnOff = () => setCode('');
  // 還沒開局（選職業畫面）：輸入同步碼找這張卡的雲端進度，找到就跳「要不要載入」
  C.find = function (txt) {
    if (!CL) return Promise.resolve('這個瀏覽器不能用雲端存檔');
    if (!role()) return Promise.resolve('只有在 LunaTalk 裡打開這張卡時才能用雲端存檔');
    const c = LTCloud.norm(txt);
    if (!c) return Promise.resolve('同步碼格式不對（16 個英數字）');
    return setCode(c).then(() => CL.list()).then(res => {
      if (!res.ok) return C.msgOf(res.err);
      checkedRole = role();
      const x = (res.body.items || []).filter(i => i.key === KEY)[0];
      if (!x) return '這組同步碼在雲端還沒有這張卡的存檔。同步碼已經記住了，開新角色後會自動上傳。';
      if (C.onOffer) C.onOffer(x);
      return '';
    }, () => C.msgOf('net'));
  };
  C.setAuto = function (on) { C.auto = !!on; store.set('cl.auto', on ? '1' : '0'); if (on) C.soon(true); else { clearTimeout(t); t = 0; mark(''); } };
  // 載入器帶來 LunaTalk 頁面那份同步碼：面板沒有就用它；面板有而頁面沒有或不同，就把面板的寫過去
  C.host = function (h) {
    if (!CL) return;
    CL.load().then(c => {
      const hc = LTCloud.norm(h);
      if (!c && hc) { CL.setCode(hc).then(() => { changed(); C.check(true); }); return; }
      if (c && hc !== c && FP.Bridge) FP.Bridge.cloudCode(c);
      C.check();
    });
  };
})();
