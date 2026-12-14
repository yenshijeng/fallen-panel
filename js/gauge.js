// fallen-panel — 階段量表模組（腐化值；分支版本可拿來做狂化值等）
// 狀態是純資料物件 { v, peak }，可以直接存進存檔
var FP = window.FP = window.FP || {};
FP.Gauge = function (def) {
  // def: { thresholds:[0,10,...], max, floorRatio(0＝沒有永久底線), stages:[名稱] }
  const G = {};
  G.blank = () => ({ v: 0, peak: 0 });
  G.stage = st => { let i = 0; def.thresholds.forEach((t, k) => { if (st.v >= t) i = k; }); return i; };
  G.floor = st => Math.max(st.lock || 0, Math.floor((def.thresholds[st.peak] || 0) * (def.floorRatio || 0)));   // lock：劇情鎖定的底線
  G.name = st => def.stages[G.stage(st)];
  // 增減數值；回傳 { from, to }（階段變化）
  G.add = (st, n) => {
    const from = G.stage(st);
    st.v = Math.max(G.floor(st), Math.min(def.max, st.v + n));
    const to = G.stage(st);
    if (to > st.peak) st.peak = to;
    return { from, to };
  };
  // 淨化到底線；回傳降了多少
  G.purify = st => { const f = G.floor(st), d = st.v - f; if (d > 0) G.add(st, -d); return Math.max(0, d); };
  // 離下一階段是否很近（給暗示用，不顯示數字）
  G.near = st => { const i = G.stage(st), nx = def.thresholds[i + 1]; return nx != null && nx - st.v <= 3; };
  return G;
};
