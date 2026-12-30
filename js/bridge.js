/* fallen-panel 與 LunaTalk 的橋接（面板端）v1.0
 * 面板放在 LunaTalk 頁面的 iframe 裡（由 loader/loader.js 建立），用 postMessage 溝通。
 * AI 只負責演出（不改數值）：面板把「劇情節點」和狀態快照送進聊天，AI 的回覆由載入器讀回來，在面板的劇情頁顯示。
 * 面板 → 宿主：hello、fill(text,send)、arm(obj,tail)、min
 * 宿主 → 面板：hist(items,busy)、busy(on)、fillres(s)、consumed
 * 直接開網頁（沒有宿主）時 Bridge.on 為 false，劇情功能整個隱藏。 */
(function () {
  const FP = window.FP;
  const OPN = '[[' + 'FP]]', CLS = '[[' + '/FP]]';
  const TAIL = '（以上是面板狀態，下面是主角這一輪的行動。請直接用劇情回應：純演出，不寫數值、獎勵、物品；不替主角做決定；交談時由那位角色回應主角。）';
  const B = FP.Bridge = {
    on: window.parent !== window,
    ready: false, busy: false, items: [], note: '',
    onChange: null
  };
  function post(m) { try { window.parent.postMessage(Object.assign({ lt: 1, fp: 1 }, m), '*'); } catch (e) {} }
  function changed() { if (B.onChange) B.onChange(); }

  // 劇情節點 → 給 AI 看的一行字
  B.beatLine = function (b) {
    switch (b.k) {
      case 'area': return `【劇情】第一次踏入${b.area}。` + (b.see ? `主角會看見：${b.see}（只描寫看見，不替主角下結論）。` : '');
      case 'event': return (b.choice ? `【抉擇】${b.title}：主角已經選了「${b.pick}」。請直接演出主角這麼做的當下與結果，不要再讓主角選一次。` : `【劇情】${b.title}（${b.area}）。`) + (b.see ? `這一幕要寫出：${b.see}。` : '') +
        (b.speak ? '主角要親口說出立下或打破的那一句誓言：請演到主角開口之前停下，讓玩家自己說出那一句話，不要替主角說。選擇已經定了：行動按鈕只放這個選擇底下、主角可以說的幾種誓言說法，不要放其他結局或其他選項。' : '');
      case 'ending': return `【結局】「${b.name}」。` + (b.speak ? '等玩家說出主角的那一句話之後，再照這個結局演下去：' : '請照這個結局演出：') + '主角做了選擇之後，山頂、營地和整個誓燼之地的樣子；結尾停在一個安靜的畫面。';
      case 'after': return `【後日談】結局「${b.ending}」之後。請為營地裡還在的每一位同伴各演一小段後日談：${b.who.join('、')}。照前面所有的選擇和他們跟主角的關係寫，每人幾句就好，最後回到主角身上。`;
      case 'duel': return '【劇情】主角在大審判的決鬥打贏了圍上來的精英聖騎士。寒衣起身宣判：依古法，主角無罪；她把總院的一件寶物交給主角。';
      case 'exposed': return '【劇情】主角一走進倒懸之城的外城，就有人認出主角是斷誓宴上說謊的那個人；一個城衛帶著幾個墮落者拔刀圍了上來。';
      case 'boss': return `【劇情】${b.name}倒下了（${b.area}）。` + (b.see ? `這一幕要寫出：${b.see}。` : '');
      case 'death': return `【劇情】在${b.area}倒下${b.by ? '（' + b.by + '）' : ''}，醒來時回到了營地。`;
      case 'corr': return `【劇情】腐化加深：${b.from}→${b.to}。`;
      case 'plague': return b.n >= 3 ? '【劇情】主角的灰疫重到第三層：高燒、咳血、走路發抖。身邊的人看得出來主角撐不了多久了。' : '【劇情】主角第一次染上霧雨港的灰疫：開始發燒、咳嗽。港裡的人都知道，喝一口聖水就會好。';
      case 'root': return `【劇情】主角喝下聖水之後，身上的「根」長到新的階段：${b.stage}。不痛，反而很平靜。` + (b.n >= 3 ? '慈光會的信徒從此把主角當成自己人；賽斯看到會非常生氣，梅會難過。' : '賽斯如果看到會生氣，梅會難過。');
      case 'trim': return `【劇情】賽斯在灰鷗號的船艙裡，用燒紅的小刀替主角剪掉一截根。很痛。剪完之後：${b.stage}。`;
      case 'bounty': return `【劇情】主角在沉沙商都的懸賞從「${b.from}」變成「${b.to}」。城裡的人會照新的懸賞對待主角。`;
      case 'kira': return `【劇情】以女王的血封印第二封印時，綺菈自己做了決定：${b.see} 請照這個結果演出，讓這是她自己的選擇，主角不能替她決定。`;
      case 'chend': return `【章末】第 ${b.ch} 章結束。` + (b.ch === 4 ? '深淵第四次叫出主角的身分，這次用的是主角自己的聲音：「只剩最後一個誓言了——你的。」演到這句話為止，第 5 章之後開放。' : '');
      case 'south': return `【劇情】第 1 章結束後，主角跟著商隊南下，抵達沉沙商都城外的商隊驛站「七泉驛」，第 2 章開始。這一幕要寫出：${b.see}。結尾停在主角剛抵達驛站、可以開始行動的地方。`;
      case 'meet': return `【劇情】遇見${b.who}。這一幕要寫出：${b.see}。`;
      case 'truth': return b.out === 'calm' ? '【劇情】主角說出聖水的真相之後，人群安靜下來，一半的信徒看著自己的手背，放下聖水離開了。' : b.out === 'hunt' ? '【劇情】主角說出真相，但主角身上的墮落太明顯——人群尖叫「瘟疫的化身」，整個霧雨港的慈光會從此追殺主角；一名救護騎士帶著三名信徒當場圍了上來。' : '【劇情】主角說出真相，人群沉默了一下，又繼續唱聖詩，遊行從主角身邊走了過去。';
      case 'panic': return '【劇情】主角的理智崩潰，陷入恐慌：分不清幻覺與現實，只想逃，幾個回合內腳步完全不聽使喚。請把這一刻的恐懼與幻覺寫出來。';
      case 'vow': return b.out === 'kept' ? `【劇情】主角守住了在誓言祭壇立下的誓言「${b.name}」。這一次，主角沒有背棄。請寫出主角守住誓言那一刻的樣子，短短一段就好。` : `【劇情】主角在誓言祭壇立下「${b.name}」，又背棄了。深淵在主角耳邊說：「你又背棄了一次。」請寫出這一刻，短短一段就好。`;
      case 'summit': return `【劇情】第 4 章結束後，主角離開鏡湖往北走到誓約之巔的山腳，第 5 章（最終章）開始。整座雪山從山腳亮到山頂，像一根插在地上的白燭。這一幕要寫出：${b.see}。結尾停在主角剛抵達山腳營地、可以開始行動的地方。`;
      case 'lake': return `【劇情】第 3 章結束後，主角離開灰鷗號，往內陸走到鏡湖岸邊，第 4 章開始。湖面黑得像鏡子，映著一座倒過來的城。這一幕要寫出：${b.see}。結尾停在主角剛抵達湖岸、可以開始行動的地方。`;
      case 'sail': return `【劇情】第 2 章結束後，主角搭上走私船「灰鷗號」，北上來到終年下雨的霧雨港外，第 3 章開始。港口的鐵鍊拉起來了，只有慈光會的船能進出，灰鷗號在港外下錨。` + (b.kira === 'alive' ? '綺菈活著：她用王室的錢替主角付了船資，附上一封信。' : b.kira === 'gone' ? '綺菈不在了：出發前，艾絲黛把綺菈留下的戒指交給主角。' : '') + `這一幕要寫出：${b.see}。船長蘿珊第一次出場。結尾停在主角剛上船、可以開始行動的地方。`;
      case 'arrive': return '【劇情】主角剛走進灰燼哨站，伊蘿絲修女迎上來，拉著主角到篝火邊替手臂的傷口包紮。請演出這一場：照主角的名字、性別、職業與外貌寫出主角的樣子；伊蘿絲邊包紮邊說話，篝火旁的人也注意到了新來的人。結尾停在伊蘿絲問主角一個問題（例如這七天去了哪裡），讓主角回應，不替主角回答。';
      default: return '';
    }
  };
  B.beatShort = function (b) {
    switch (b.k) {
      case 'area': return '踏入' + b.area;
      case 'event': return (b.choice ? '抉擇：' : '') + b.title.replace(/^抉擇.　/, '');
      case 'boss': return b.name + '倒下';
      case 'death': return '倒下';
      case 'corr': return '腐化：' + b.to;
      case 'bounty': return '懸賞：' + b.to;
      case 'plague': return '染上灰疫';
      case 'root': return '根：' + b.stage;
      case 'trim': return '賽斯剪根';
      case 'kira': return b.fate === 'alive' ? '綺菈留在了金頂宮' : '綺菈封住了封印';
      case 'chend': return '章末';
      case 'ending': return '結局：' + b.name;
      case 'after': return '後日談';
      case 'duel': return '決鬥打贏了';
      case 'south': return '南下沉沙商都';
      case 'sail': return '搭灰鷗號出海';
      case 'lake': return '前往鏡湖';
      case 'summit': return '前往誓約之巔';
      case 'vow': return (b.out === 'kept' ? '守住誓言：' : '背棄誓言：') + b.name;
      case 'panic': return '陷入恐慌';
      case 'exposed': return '在外城被識破';
      case 'meet': return '遇見' + b.who;
      case 'truth': return '說出真相';
      case 'arrive': return '伊蘿絲替你包紮';
      default: return '';
    }
  };
  // 組成要送出的訊息：可見的文字＋藏起來的狀態區塊（版面規則會把區塊換成「🕯️ 已附遊戲狀態」）
  B.compose = function (o) {
    const E = FP.E, beats = E.beats();
    const lines = beats.map(B.beatLine).filter(Boolean);
    if (o.npc && o.npc.priv) lines.push(`【私下相處：${o.npc.name}】主角邀請${o.npc.name}到「${o.npc.priv.name}」，那裡只有你們兩個人。${o.text ? '主角說：' + o.text : ''}請照${o.npc.name}的個性、主角的腐化階段與兩人的關係演出回應：可以答應、猶豫或拒絕；答應的話，場景轉到那裡，不受旁人打擾。`);
    else if (o.npc) lines.push(`【交談：${o.npc.name}】${o.text ? o.text : '（走過去搭話）'}`);
    else if (o.text) lines.push(o.text);
    const snap = Object.assign(E.snapshot(), { beats });
    if (o.npc) snap.npc = { name: o.npc.name, title: o.npc.title || '', line: o.npc.line || '' };
    if (o.npc && o.npc.priv) snap.npc.private = { place: o.npc.priv.name, see: o.npc.priv.see };
    // 狀態放前面、主角的行動放最後：實測（Sonnet 4.5）狀態放在最後時，AI 會把整則當成設定，只回「OK」
    return { text: OPN + JSON.stringify(snap) + CLS + TAIL + '\n\n' + lines.join('\n'), n: beats.length };
  };
  // 送出：填入聊天輸入框並按送出（由載入器代按）
  B.send = function (o) {
    if (!B.on) return false;
    if (B.busy) { B.note = 'AI 還在回覆，等它寫完再送。'; changed(); return false; }
    const c = B.compose(o || {});
    if (!c.text.trim()) return false;
    post({ t: 'fill', text: c.text, send: true, keep: true });
    FP.E.clearBeats(c.n);
    B.busy = true; B.note = '已送出，AI 回覆中…';
    changed();
    return true;
  };
  // 平常就把狀態交給載入器：玩家在原生聊天自己打字時，載入器會在送出前附上
  let armSig = '';
  B.arm = function () {
    if (!B.on || !B.ready) return;
    const snap = Object.assign(FP.E.snapshot(), { beats: FP.E.beats() });
    const sig = JSON.stringify(snap);
    if (sig === armSig) return;
    armSig = sig;
    post({ t: 'arm', obj: snap, tail: TAIL, lines: FP.E.beats().map(B.beatLine).filter(Boolean) });
  };
  B.min = () => post({ t: 'min' });
  // 同步碼備份到 LunaTalk 頁面（換卡也讀得到；空字串＝移除）
  B.cloudCode = c => post({ t: 'cloud', code: c || '' });
  B.post = post;

  window.addEventListener('message', e => {
    const d = e.data;
    if (!d || d.lt !== 1 || e.source !== window.parent) return;
    if (d.t === 'hist') { B.items = d.items || []; if (typeof d.busy === 'boolean') B.busy = d.busy; if (!B.busy && /回覆中/.test(B.note)) B.note = ''; changed(); }
    else if (d.t === 'busy') { B.busy = !!d.on; if (!B.busy && /回覆中/.test(B.note)) B.note = ''; changed(); }
    else if (d.t === 'fillres') { if (d.s && d.s !== '已送出') { B.note = d.s; B.busy = false; } changed(); }
    else if (d.t === 'consumed') { FP.E.clearBeats(); armSig = ''; changed(); }
    else if (typeof d.t === 'string' && d.t.indexOf('model:') === 0 && window.LTModelUI) { LTModelUI.handle(d); if (B.onModel) B.onModel(); }
    else if (d.t === 'ctx') { B.role = d.role || ''; changed(); if (FP.Cloud) FP.Cloud.host(d.cloud || ''); }
  });
  B.start = function () {
    if (!B.on) return;
    B.ready = true;
    post({ t: 'hello', ver: '1.0' });
    setInterval(B.arm, 1500);
  };
})();
