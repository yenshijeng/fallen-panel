// fallen-panel M6-4 — 等級排行榜（比照異世界迷宮 M7：lt-save /v1/rank，不用同步碼）
// 每個角色一筆（S.p.rk.id，16 碼亂數，只有這個角色的面板知道）。預設參加，可改匿名或退出。
// 排序：等級 → 最深進度（D.AREAS 裡的順序，打倒院長＝第 1 章通關）→ 先達到的人。
(function () {
  const FP = window.FP;
  const API = 'https://lt-save.chicofy.workers.dev/v1/rank';
  const GAME = 'fallen';
  const R = FP.Rank = { busy: false, t: 0 };
  const E = () => FP.E;

  function genId() {
    const A = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; let s = '';
    const a = new Uint8Array(16); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => a[i] = Math.random() * 256);
    for (let i = 0; i < 16; i++) s += A[a[i] & 31];
    return s;
  }
  const role = () => (FP.Bridge && FP.Bridge.role) || window.FP_RANK_ROLE || '';
  const msg = e => ({ net: '連不上排行榜伺服器，稍後會再試', slow_down: '上傳太頻繁，稍後會再試', quota: '伺服器今天的額度用完了，明天再試',
    implausible: '等級和最深進度對不上，排行榜沒有收下這筆', bad_name: '名字不能上榜（含網址、聯絡方式或不雅字），可以改用匿名',
    bad_args: '資料格式不對', server: '伺服器錯誤，稍後再試' }[e] || ('錯誤：' + e));

  // 角色資訊（給排行榜）
  R.info = function () {
    const S = E().state(); if (!S || !S.p) return null;
    // 最深進度：照章節往下數。第 1 章 11 區＋通關＝12（跟 M6-4 起的舊紀錄一致），第 2 章接著從 13 開始
    const D = FP.DATA, p = S.p;
    const ids1 = Object.keys(D.AREAS).filter(id => D.AREAS[id].type !== 'camp' && (D.AREAS[id].ch || 1) === 1);
    const ids2 = Object.keys(D.AREAS).filter(id => D.AREAS[id].type !== 'camp' && D.AREAS[id].ch === 2);
    let deep = 0, deepName = '';
    const seen = id => S.flags['visit_' + id] || S.lv.id === id;
    ids1.forEach((id, i) => { if (seen(id) && i + 1 >= deep) { deep = i + 1; deepName = D.AREAS[id].name; } });
    if (S.flags.dead_abbess) { deep = ids1.length + 1; deepName = '第 1 章通關'; }
    const base2 = ids1.length + 1;
    ids2.forEach((id, i) => { if (seen(id) && base2 + i + 1 >= deep) { deep = base2 + i + 1; deepName = D.AREAS[id].name; } });
    if (S.flags.dead_regent) { deep = base2 + ids2.length + 1; deepName = '第 2 章通關'; }
    // 第 3 章接著從 25 開始（M9-1）
    const ids3 = Object.keys(D.AREAS).filter(id => D.AREAS[id].type !== 'camp' && D.AREAS[id].ch === 3), base3 = base2 + ids2.length + 1;
    ids3.forEach((id, i) => { if (seen(id) && base3 + i + 1 >= deep) { deep = base3 + i + 1; deepName = D.AREAS[id].name; } });
    if (S.flags.dead_anselia) { deep = base3 + ids3.length + 1; deepName = '第 3 章通關'; }
    // 第 4 章接著往下數（M11-1）
    const ids4 = Object.keys(D.AREAS).filter(id => D.AREAS[id].type !== 'camp' && D.AREAS[id].ch === 4), base4 = base3 + ids3.length + 1;
    ids4.forEach((id, i) => { if (seen(id) && base4 + i + 1 >= deep) { deep = base4 + i + 1; deepName = D.AREAS[id].name; } });
    if (S.flags.dead_mirror) { deep = base4 + ids4.length + 1; deepName = '第 4 章通關'; }
    // 第 5 章接著往下數（M12-1）；打倒大誓約＝全破
    const ids5 = Object.keys(D.AREAS).filter(id => D.AREAS[id].type !== 'camp' && D.AREAS[id].ch === 5), base5 = base4 + ids4.length + 1;
    ids5.forEach((id, i) => { if (seen(id) && base5 + i + 1 >= deep) { deep = base5 + i + 1; deepName = D.AREAS[id].name; } });
    if (S.flags.dead_oath) { deep = base5 + ids5.length + 1; deepName = '全破'; }
    if (S.flags.ending && D.ENDINGS && D.ENDINGS[S.flags.ending]) deepName = '全破：' + D.ENDINGS[S.flags.ending].name;   // 排行榜另外記是哪一種結局
    const c = D.CLASSES[p.cls];
    return { name: p.pname || c.defName, lv: p.lvl | 0, deep, deepName, job: c.name };
  };
  function rk() { const S = E().state(); if (!S || !S.p) return null; if (!S.p.rk) S.p.rk = { on: true, anon: false }; return S.p.rk; }
  function sig(i, r) { return [i.name, r.anon ? 1 : 0, i.lv, i.deep, i.job].join('|'); }

  async function req(method, url, body) {
    const init = { method, cache: 'no-store' };
    if (body) { init.headers = { 'Content-Type': 'application/json' }; init.body = JSON.stringify(body); }
    try {
      const r = await fetch(url, init); let j = {}; try { j = await r.json(); } catch (e) {}
      return r.ok ? { ok: true, body: j } : { ok: false, err: j.error || ('http_' + r.status) };
    } catch (e) { return { ok: false, err: 'net' }; }
  }

  // 有變化就 5 秒後上傳（render 之後呼叫）
  R.soon = function () {
    const r = rk(), S = E().state();
    if (!r || !r.on || S.p.cheat || !role()) return;
    const i = R.info(); if (!i || sig(i, r) === r.sig) return;
    clearTimeout(R.t); R.t = setTimeout(R.post, window.FP_RANK_DELAY || 5000);
  };
  R.post = async function () {
    if (R.busy) { R.t = setTimeout(R.post, 3000); return; }
    const r = rk(), S = E().state();
    if (!r || !r.on || S.p.cheat || !role()) return;
    if (!r.id) r.id = genId();
    const i = R.info(), s = sig(i, r), id = r.id;
    R.busy = true;
    const res = await req('POST', API, { game: GAME, role: role(), rid: id, name: i.name, anon: r.anon ? 1 : 0, lv: i.lv, deep: i.deep, deepName: i.deepName, job: i.job });
    R.busy = false;
    if (r.id !== id) return;
    if (res.ok) { r.sig = s; r.n = res.body.n | 0; r.total = res.body.total | 0; r.err = ''; }
    else if (res.err === 'slow_down' || res.err === 'net') { R.t = setTimeout(R.post, 12000); r.err = msg(res.err); }
    else { r.err = msg(res.err); r.sig = s; }
    E().saveNow && E().saveNow();
    R.onChange && R.onChange();
  };
  R.setOn = function (on) {
    const r = rk(); if (!r) return;
    r.on = !!on; r.sig = ''; r.err = '';
    if (!on) { r.n = 0; if (r.id && role()) req('POST', API, { game: GAME, role: role(), rid: r.id, off: true }); }
    E().saveNow && E().saveNow();
    if (on) R.soon();
  };
  R.setAnon = function (a) { const r = rk(); if (!r) return; r.anon = !!a; r.sig = ''; E().saveNow && E().saveNow(); R.soon(); };
  R.status = function () {
    const r = rk(), S = E().state(); if (!r) return '';
    if (S.p.tamp) return '這份存檔被修改過，這個角色不會上榜';
    if (S.p.cheat) return '這個角色用過測試按鈕，不會上榜';
    if (!role()) return '只有在 LunaTalk 裡打開這張卡時才會上榜';
    if (!r.on) return '沒有參加排行榜';
    if (r.err) return r.err;
    return r.n ? `目前第 ${r.n} 名（共 ${r.total} 位斷誓者）` : '等級或最深進度有變化時，會自動更新名次';
  };
  R.list = async function () {
    if (!role()) return { ok: false, err: 'no_role' };
    return req('GET', API + '?game=' + GAME + '&role=' + encodeURIComponent(role()));
  };
  R.msg = msg;
})();
