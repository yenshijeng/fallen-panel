// fallen-panel — 版本設定（分支版本改這個檔就好）
var FP = window.FP = window.FP || {};
FP.CONFIG = {
  game: 'fallen',          // 遊戲代號：存檔命名空間（lt-store）也用它
  saveKey: 'save.v1',      // 存檔鍵名
  saveVersion: 4,          // 存檔格式版本（v3：單位結構、名冊）
  party: { rosterMax: 8, deployMax: 1 },   // 名冊上限、同時派出幾個隊友
  // 測試用功能：正式上架前全部改成 false
  debug: {
    levelUp: true          // 頁尾「測試：升5級」按鈕
  }
};
