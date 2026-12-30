/* 旧・スモールフィッシング 密林偵察記事 冒頭マーカー (2026-12-31)
 * ラベル「密林偵察」の記事のみ、タイトル直下スロット #kyu-top-banner に
 * 「セール終了＋続ブログ密林お買い得情報への誘導」ボックスを表示する。
 * 冒頭バナー36件と重なる場合はこちらを優先する（kyu-top-banner.js側で排他）。
 * 文面変更はこのファイルの差し替えだけで全記事に反映される。
 */
(function () {
  'use strict';
  var HUB_URL = 'https://tonpuku3fishing.blogspot.com/p/amazons-bargain-fishing-gear.html';
  function hasMiturinLabel() {
    var els = document.querySelectorAll(
      '.single-header-category-item, .single-footer-category-item');
    for (var i = 0; i < els.length; i++) {
      if ((els[i].textContent || '').trim() === '密林偵察') return true;
    }
    return false;
  }
  function init() {
    var container = document.getElementById('kyu-top-banner');
    if (!container || !hasMiturinLabel()) return;
    container.innerHTML =
      '<div style="border:2px solid #b45309;border-radius:10px;background:#fffbeb;' +
      'overflow:hidden;margin:8px 0 16px;min-height:118px;box-sizing:border-box;">' +
      '<div style="background:#b45309;color:#fff;font-weight:700;font-size:14px;' +
      'padding:6px 12px;letter-spacing:.02em;">⚠ この記事のセール情報は終了しています</div>' +
      '<div style="font-size:14px;padding:9px 12px 4px;line-height:1.6;color:#333;">' +
      '掲載当時のセール内容のため、価格・在庫は現在のものと異なります。' +
      '最新の密林偵察は続・スモールフィッシングの「密林お買い得情報」で公開中です。' +
      '直近5日分のセール情報投稿と、現在価格・セール継続中かどうかをその場で確認できます。</div>' +
      '<a href="' + HUB_URL + '" target="_blank" rel="noopener" ' +
      'style="display:block;margin:8px 12px 12px;background:#b45309;color:#fff;' +
      'text-align:center;text-decoration:none;font-weight:700;font-size:15px;' +
      'padding:11px;border-radius:8px;">密林お買い得情報へ →</a></div>';
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
