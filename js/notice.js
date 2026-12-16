// fallen-panel M7-1 — 公告
// 內容放在 repo 根目錄的 notice.json，改完 push 就生效（不用改程式）。
// 格式：{"items":[{"id":"唯一代號","date":"2026-12-16","title":"標題","body":"內文，\n 換行","pop":true}]}
//   items 新的放最前面；pop:true＝玩家還沒看過時，打開面板自動跳出一次（沒寫就只亮紅點）。
// 看過的最新一則 id 存在這台瀏覽器（localStorage），讀不到也不影響遊戲。
(function () {
  const FP = window.FP;
  const KEY = 'fp-notice-seen';
  const N = FP.Notice = { items: null, err: '', onChange: null };

  function getSeen() { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
  function setSeen(id) { try { localStorage.setItem(KEY, id); } catch (e) { } }

  N.load = async function () {
    try {
      const r = await fetch('notice.json?_=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('http ' + r.status);
      const j = await r.json();
      N.items = (Array.isArray(j.items) ? j.items : []).filter(x => x && x.id && (x.title || x.body));
      N.err = '';
    } catch (e) { N.items = N.items || []; N.err = 'net'; }
    if (N.onChange) N.onChange();
    return N.items;
  };
  N.latest = () => (N.items && N.items[0]) || null;
  N.unread = () => { const l = N.latest(); return !!(l && l.id !== getSeen()); };
  N.shouldPop = () => { const l = N.latest(); return !!(l && l.pop && N.unread()); };
  N.markRead = () => { const l = N.latest(); if (l) setSeen(l.id); if (N.onChange) N.onChange(); };
})();
