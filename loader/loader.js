(function(){
/* 墮落者 fallen-panel 載入器 v1.3（M7-3 選模型按鈕；v1.2 M7-2 雲端存檔：同步碼備份在 LunaTalk 頁面 fp.cloud.code，沒有就帶異世界迷宮、修仙、萬界的）
 * 由版面規則的啟動片段載入（GitHub Pages，改版只要 push）。做三件事：
 * 1. 在 LunaTalk 聊天頁蓋一層滿版 iframe 放遊戲面板，可縮成右下浮動鈕回原生聊天。
 * 2. 面板要送劇情時，把文字填進聊天輸入框並按送出；玩家自己在原生聊天打字時，luna.beforeSend 會附上面板狀態。
 * 3. 讀最近的聊天（玩家訊息＋AI 回覆）交給面板的劇情頁顯示。
 * AI 只演出、不改數值，所以不解析 AI 的事件區塊。
 * 從萬界面板載入器 v0.4 簡化而來。 */
if(window.FPL)return;
var URL_=window.FP_URL||'https://yenshijeng.github.io/fallen-panel/',UIK='fp.embed.ui.v1',OPN='[['+'FP]]',CLS='[['+'/FP]]',TAILK='（以上是'+'面板狀態';
var WELK='踏上'+'灰燼之路';   /* 開場白必須含這句：只讀最後一則開場白之後的訊息 */
function lg(k){try{return localStorage.getItem(k)}catch(e){return null}}
function ls(k,v){try{localStorage.setItem(k,v)}catch(e){}}
function djb(s){var h=5381;for(var i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))>>>0;return h}
var waiting=false,wStart=0,gseen=0,ROLE=new window.URL(location.href).searchParams.get('roleId'),L0=window.luna,timer=null,gone=false,away=false,open=lg(UIK)!=='min',frame=null,root=null,histSig='',ready=false,armed=null;
var CSS='#fp-root{position:fixed;z-index:9999;left:0;top:0;width:100%;height:100%;background:#0e0b09;overflow:hidden}'+
'#fp-root *{box-sizing:border-box}#fp-root.fp-min{width:auto;height:auto;left:auto;right:10px;top:auto;bottom:120px;background:none;overflow:visible}'+
'#fp-root iframe{display:block;width:100%;height:100%;border:0;background:#0e0b09}'+
'.fp-fab{min-width:58px;height:58px;padding:0 6px;border-radius:29px;background:#221812;border:2px solid #c0603a;color:#f0b080;font-size:22px;cursor:pointer;line-height:1}.fp-fab small{display:block;font-size:10px;color:#e8d8c0}'+
'.fp-fab.fp-spin{animation:fpp 1.1s ease-in-out infinite}@keyframes fpp{0%,100%{box-shadow:0 0 0 0 rgba(192,96,58,.7)}50%{box-shadow:0 0 0 10px rgba(192,96,58,0)}}'+
'.fp-fail{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);width:min(320px,86vw);background:#221812;border:1px solid #c0603a;border-radius:10px;padding:14px;color:#e8d8c0;font:14px/1.6 system-ui,sans-serif;text-align:center}.fp-fail button{margin:8px 4px 0;background:#0e0b09;border:1px solid #c0603a;color:#f0b080;border-radius:8px;padding:6px 14px;font-size:14px;cursor:pointer}'+
'@media (max-width:700px){#fp-root.fp-min{bottom:calc(90px + env(safe-area-inset-bottom,0px))}}';
function inputEl(){var a=[].slice.call(document.querySelectorAll('textarea.uni-textarea-textarea'));return a.filter(function(el){return el.offsetParent!==null||el.getClientRects().length>0})[0]||a[0]||null}
function ui(){if(!root)return;root.className=open?'':'fp-min';
if(frame)frame.style.display=open?'block':'none';
var fab=root.querySelector('.fp-fab'),sec=waiting?Math.floor((Date.now()-wStart)/1000):0;
if(fab){fab.style.display=open?'none':'block';fab.className='fp-fab'+(waiting?' fp-spin':'');fab.innerHTML=waiting?'⏳<small>'+sec+'s</small>':'⚔<small>遊戲</small>'}}
function wOn(){if(waiting)return;waiting=true;wStart=Date.now();ui();send({t:'busy',on:true})}
function wOff(){if(!waiting)return;waiting=false;ui();send({t:'busy',on:false});setTimeout(histScan,200)}
function setOpen(v){open=v;ls(UIK,v?'open':'min');ui();if(v)watch()}
/* 面板頁載不出來（例如網路擋住 github.io）：顯示說明＋回聊天，不讓玩家卡在空白 */
var wdT=0,failEl=null;function watch(){clearTimeout(wdT);if(ready)return;wdT=setTimeout(function(){if(ready||!open||!root)return;
if(!failEl){failEl=document.createElement('div');failEl.className='fp-fail';failEl.innerHTML='遊戲面板載入不出來。<br>可能是網路連不到 github.io（面板放在那裡），或連線較慢。<br><button data-f="retry">重試</button><button data-f="back">回聊天</button>';root.appendChild(failEl)}
failEl.style.display='block'},12000)}
function failHide(){clearTimeout(wdT);if(failEl)failEl.style.display='none'}
function send(m){try{frame.contentWindow.postMessage(Object.assign({lt:1},m),'*')}catch(e){}}
function fill(text,go,keep){var ta=inputEl();
if(!ta){try{navigator.clipboard.writeText(text)}catch(e){}return '找不到聊天輸入框，已改為複製到剪貼簿，請按「回聊天」自行貼上'}
Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(ta,text);
ta.dispatchEvent(new Event('input',{bubbles:true}));
if(go){var clk=function(){var b=document.querySelector('[data-lt="send"]');if(b)b.click()};setTimeout(function(){clk();wOn();setTimeout(function(){try{if(ta.isConnected&&ta.value===text){clk();setTimeout(function(){try{if(ta.isConnected&&ta.value===text){wOff();send({t:'fillres',s:'沒有自動送出，內容已在聊天輸入框，請按「回聊天」後送出'})}}catch(e){}},1200)}}catch(e){}},1200)},150);if(!keep)setOpen(false);return '已送出'}
if(!keep)setOpen(false);return '已填入輸入框，請按送出'}
/* ---- 讀聊天 ---- */
function blkTxt(el){var c=el.cloneNode(true);[].forEach.call(c.querySelectorAll('br'),function(b){b.replaceWith('\n')});return (c.textContent||'').replace(/\n{3,}/g,'\n\n').trim()}
function isDlg(t){var m0=t.match(/^[「『][^」』]*[」』]/);return (!!m0&&m0[0].length===t.length)||/^[^\s：:「」]{1,10}[：:]\s*[「『]/.test(t)||/^【[^】]{1,12}】\s*[「『]/.test(t)}
function parseMsg(item){var rt=item.querySelector('.message-bubble')||item,out=[];
var els=rt.querySelectorAll('p,hc-btn,hc-collapse,.hc-hr,hr,li');
[].forEach.call(els,function(el){var tg=el.tagName;
if(el.closest('pre,hc-form,.action-buttons,.message-actions,.thinking-panel,#fp-root'))return;
if(tg!=='HC-COLLAPSE'&&el.closest('hc-collapse'))return;
if(tg!=='HC-BTN'&&el.closest('hc-btn'))return;
if(tg==='HC-BTN'){var t=blkTxt(el);if(t)out.push({k:'btn',s:(el.getAttribute('send')||t),t:t});return}
if(tg==='HC-COLLAPSE'){out.push({k:'col',h:el.getAttribute('title')||'',t:blkTxt(el)});return}
if(tg==='HR'||el.classList.contains('hc-hr')){out.push({k:'hr'});return}
if(tg==='LI'&&el.closest('ol')){var tl=blkTxt(el);if(tl)out.push({k:'li',t:tl});return}
if(el.classList.contains('hc-h1'))return;
var t2=blkTxt(el);if(!t2)return;
var c=el.classList,k=c.contains('hc-st')?'st':c.contains('hc-d')?'d':c.contains('hc-p')?'p':isDlg(t2)?'d':'p';out.push({k:k,t:t2})});
if(!out.length){var tx=(rt.innerText||'').trim();if(tx)tx.split(/\n+/).forEach(function(l){l=l.trim();if(l)out.push({k:isDlg(l)?'d':'p',t:l})})}
/* 結尾的「1. 2. 3.」行動建議 → 選項鈕（一個段落裡可能有好幾行） */
/* 平台把「1. 2. 3.」畫成 <ol><li>：結尾連續的 li 也轉成選項鈕 */
var k2=out.length-1,lis=[];while(k2>=0&&out[k2].k==='li'){lis.unshift(out[k2]);k2--}
if(lis.length>=2){out=out.slice(0,k2+1);lis.forEach(function(o,n){out.push({k:'btn',s:o.t,t:(n+1)+'. '+o.t})});return out}
out.forEach(function(o){if(o.k==='li')o.k='p'});
var j=out.length-1,opts=[];while(j>=0&&out[j].k==='p'){var ls=out[j].t.split('\n'),ok=ls.every(function(l){return /^\s*[0-9０-９]+\s*[.．、)）]\s*\S/.test(l)});if(!ok)break;opts=ls.concat(opts);j--}
if(opts.length>=2){out=out.slice(0,j+1);opts.forEach(function(l){var s=l.replace(/^\s*[0-9０-９]+\s*[.．、)）]\s*/,'').trim();out.push({k:'btn',s:s,t:l.trim()})})}
return out}
function vis(a){var on=a.some(function(e){return e.getClientRects().length>0});return on?a.filter(function(e){return e.getClientRects().length>0}):a}
function isUser(m){return m.classList.contains('is-user')||m.getAttribute('data-lt-role')==='user'}
function allMsgs(){var all=[].slice.call(document.querySelectorAll('.message-item,[data-lt="message"]')).filter(function(m){return !root.contains(m)&&!m.classList.contains('is-system-only')&&!m.classList.contains('summary-message')});return vis(all.filter(function(m){return !all.some(function(o){return o!==m&&o.contains(m)})}))}
function welc(){var all=allMsgs(),i=-1;for(var j=all.length-1;j>=0;j--){var m=all[j];if(!isUser(m)&&((m.querySelector('.message-bubble')||m).innerText||'').indexOf(WELK)>=0){i=j;break}}return {all:all,i:i}}
function userText(m){var rt=m.querySelector('.message-bubble')||m,t=(rt.innerText||'').trim();return t.replace(/\[\[FP\]\][\s\S]*?\[\[\/FP\]\]/g,'').replace(/（以上是面板狀態[\s\S]*?）/g,'').replace(/🕯️\s*已附遊戲狀態/g,'').trim()}
/* 最近 30 則交給面板（開場白之後） */
function histScan(){if(!ready)return;
var w=welc(),all=w.i>0?w.all.slice(w.i+1):w.all.slice(w.i>=0?1:0);
var items=[];all.slice(-30).forEach(function(m){if(isUser(m)){var t=userText(m);if(t)items.push({r:'u',t:t})}else{var tx=((m.querySelector('.message-bubble')||m).innerText||'').trim();if(tx==='劇情摘要')return;var b=parseMsg(m);if(b.length)items.push({r:'a',b:b})}});
var sig=djb(JSON.stringify(items))+':'+items.length+':'+waiting;
if(sig!==histSig){histSig=sig;send({t:'hist',items:items,busy:waiting})}}
/* ---- 訊息 ---- */
/* 換 AI 模型（共用模組 lt-model.js，正本在 xiuxian-panel，萬界同一份）：選模型頁期間暫停掃描對話 */
function mpage(){return !!(window.LTModel&&LTModel.busyPage())||location.pathname.indexOf('modelSelect')>=0}
function onMsg(e){var d=e.data;if(!d||d.lt!==1||!frame||e.source!==frame.contentWindow)return;
if(typeof d.t==='string'&&d.t.indexOf('model:')===0){if(window.LTModel)LTModel.handle(d);else send({t:d.t==='model:pick'?'model:res':d.t,ok:false,err:'模型切換模組還沒載入，請稍後再試'});return}
if(d.t==='hello'){ready=true;failHide();histSig='';send({t:'ctx',role:ROLE||'',cloud:lg('fp.cloud.code')||lg('isk.cloud.code')||lg('xx.cloud.code')||lg('sim.cloud.code')||''});setTimeout(histScan,300);setTimeout(function(){if(window.LTModel)LTModel.handle({t:'model:cur?'})},800)}
else if(d.t==='min')setOpen(false);
else if(d.t==='cloud'){if(d.code)ls('fp.cloud.code',d.code);else try{localStorage.removeItem('fp.cloud.code')}catch(e){}}
else if(d.t==='open')setOpen(true);
else if(d.t==='fill')send({t:'fillres',s:fill(d.text,d.send,d.keep)});
else if(d.t==='arm'){armed=d.off?null:{obj:d.obj,tail:d.tail||'',lines:Array.isArray(d.lines)?d.lines:[]}}}
window.addEventListener('message',onMsg);
/* 站內換到另一張也用本面板的卡：新卡的啟動片段在舊載入器還在時就跑過了，幫它重跑一次 */
function rearm(){var n=0,t=setInterval(function(){if(window.FPL||++n>40){clearInterval(t);return}
var im=[].slice.call(document.querySelectorAll('img[onerror*="FP_LOADER"]')).filter(function(i){var p=i.parentElement;return i.isConnected&&p&&p.getClientRects().length>0});
if(!im.length)return;clearInterval(t);var i=im[im.length-1],h=i.getAttribute('onerror');i.removeAttribute('onerror');i.setAttribute('onerror',h);i.src='data:,'+Date.now()},500)}
function dispose(){if(gone)return;gone=true;try{var ld=document.getElementById('fp-ld');if(ld)ld.remove()}catch(e){}clearInterval(timer);window.removeEventListener('message',onMsg);armed=null;try{if(L0&&L0.beforeSend)L0.beforeSend(null)}catch(e){}try{root&&root.remove()}catch(e){}if(window.FPL&&window.FPL.dispose===dispose)delete window.FPL}
var st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
root=document.createElement('div');root.id='fp-root';
root.innerHTML='<button class="fp-fab" data-a="open"></button>';
frame=document.createElement('iframe');frame.setAttribute('title','fallen-panel');frame.setAttribute('allow','clipboard-write');frame.src=URL_+'?_='+Date.now();
root.insertBefore(frame,root.firstChild);
root.addEventListener('click',function(e){var f=e.target.closest('[data-f]');if(f){failHide();if(f.getAttribute('data-f')==='back')setOpen(false);else{frame.src=URL_+'?_='+Date.now();watch()}return}var a=e.target.closest('[data-a]');if(a)setOpen(true)});
document.body.appendChild(root);ui();if(open)watch();
window.FPL={ver:'1.3',dispose:dispose,open:function(){setOpen(true)}};
function ltmAttach(){if(window.LTModel)LTModel.attach({send:send,hide:function(){setOpen(false)}})}
if(window.LTModel)ltmAttach();else{var lm=document.createElement('script');lm.src=URL_.replace(/\?.*$/,'').replace(/index\.html$/,'')+'loader/lt-model.js?_='+Math.floor(Date.now()/600000);lm.onload=ltmAttach;document.head.appendChild(lm)}
try{if(window.luna){
/* 玩家在原生聊天自己打字：送出前附上面板狀態與待播劇情 */
if(typeof luna.beforeSend==='function')luna.beforeSend(function(t){try{
if(typeof t!=='string'||!t.trim()||t.indexOf(OPN)>=0||!armed)return t;
var pre=armed.lines.length?armed.lines.join('\n')+'\n':'';var out=OPN+JSON.stringify(armed.obj)+CLS+armed.tail+'\n\n'+pre+t;send({t:'consumed'});wOn();return out}catch(e){return t}});
if(typeof luna.on==='function')luna.on('dispose',dispose);
if(typeof luna.on==='function')luna.on('message:done',function(){wOff();setTimeout(histScan,300)})}}catch(e){}
function thinking(){try{var L=document.querySelectorAll('uni-text span');for(var i=L.length-1;i>=0;i--){if((L[i].textContent||'').trim()==='思考'+'中')return true}}catch(e){}return false}
timer=setInterval(function(){try{var r=new window.URL(location.href).searchParams.get('roleId');if(r&&ROLE&&r!==ROLE){dispose();rearm();return}
if(!r){if(!away){away=true;if(root)root.style.display='none'}return}
if(away){away=false;histSig=''}
if(root)root.style.display=location.pathname.indexOf('historySelect')<0?'':'none';
if(!root.isConnected){dispose();return}
var g=document.body.innerText.indexOf('正在'+'回覆')>=0||thinking()||!!document.querySelector('[data-lt="send"].is-stop');if(g){gseen=Date.now();wOn()}else if(waiting&&Date.now()-gseen>2500&&Date.now()-wStart>3000)wOff();if(waiting)ui();
if(!document.hidden&&!mpage()){histScan();if(window.LTModel)LTModel.tick()}}catch(e){}},1000);
})();
