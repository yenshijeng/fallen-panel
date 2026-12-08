// fallen-panel M1 — 亂數工具
var FP = window.FP = window.FP || {};

// mulberry32：給一個種子，產生固定的亂數序列
FP.RNG = function (seed) {
  let s = seed >>> 0;
  const r = function () {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  r.chance = p => r() < p;
  return r;
};

// 由主種子＋區域代號算出該區域的固定種子
FP.hashSeed = function (base, str) {
  let h = (base >>> 0) ^ 2166136261;
  for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
};
