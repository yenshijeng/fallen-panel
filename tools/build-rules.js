/* 產生卡片的版面規則：loader/rules.json
 * 用法：node tools/build-rules.js
 * 版面規則只放一小段啟動碼：載入 GitHub Pages 上的 loader/loader.js（每 10 分鐘換一次快取參數）。
 * 之後改載入器或面板只要 push，不必重送版面規則。 */
var fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..');
var LOADER = 'https://yenshijeng.github.io/fallen-panel/loader/loader.js';
var js = "this.onerror=null;window.FP_LOADER=1;if(!window.FPL&&!document.getElementById('fp-ld')){var s=document.createElement('script');s.id='fp-ld';s.src='" + LOADER + "?v='+Math.floor(Date.now()/600000);s.onload=function(){s.remove()};s.onerror=function(){s.remove()};document.head.appendChild(s)}";
var rules = [
  { id: 'fp-panel', name: '墮落者面板載入器 v1.0', find: '[[FALLEN_PANEL]]',
    replace: '<span hidden></span><img src="data:," alt="" style="display:none" onerror="' + js + '">', enabled: true },
  { id: 'fp-state', name: '藏起面板狀態', find: '/\\[\\[FP\\]\\][\\s\\S]*?\\[\\[\\/FP\\]\\]/g', replace: '🕯️ 已附遊戲狀態', enabled: true },
  { id: 'fp-tail', name: '藏起面板提醒句', find: '/（以上是面板狀態[\\s\\S]*?）/g', replace: '', enabled: true }
];
var out = path.join(root, 'loader/rules.json');
fs.writeFileSync(out, JSON.stringify(rules, null, 2));
console.log('寫入', path.relative(root, out), fs.statSync(out).size, 'bytes');
