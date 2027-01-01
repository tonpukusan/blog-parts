/* 旧・スモールフィッシング 新ブログ導線 (2027-01-01)
 * 1) ラベル一覧ページ (/search/label/...) 冒頭に新ブログ案内を挿入
 * 2) 個別記事フッター (#kyu-footer-guide) に密林ハブ＋続トップへの案内を表示
 * 文面変更はこのファイルの差し替えだけで全ページに反映される。リンクは新規タブ。
 */
(function () {
  'use strict';
  var TSUZUKI = 'https://tonpuku3fishing.blogspot.com/';
  var SMALL = 'https://www.small-fishing.com/';
  var HUB = 'https://tonpuku3fishing.blogspot.com/p/amazons-bargain-fishing-gear.html';
  var boxStyle = 'margin:8px 0 16px;padding:10px 12px;border:1px solid #c8d6c5;' +
    'border-radius:6px;background:#f4f8f2;color:#2f4f2f;font-size:14px;line-height:1.6;';
  var btnStyle = 'display:inline-block;margin:6px 6px 0 0;padding:8px 14px;' +
    'border-radius:6px;background:#2f4f2f;color:#fff;text-decoration:none;font-weight:700;';
  function labelGuide() {
    if (location.pathname.indexOf('/search/label/') !== 0) return;
    var list = document.getElementById('list');
    if (!list || document.getElementById('kyu-label-guide')) return;
    var div = document.createElement('div');
    div.id = 'kyu-label-guide';
    div.setAttribute('style', boxStyle);
    div.innerHTML =
      '<b>新しい記事は続・スモールフィッシング／スモールフィッシングで公開中です。</b><br>' +
      'このブログは2021年以前の記録です。インプレ・レビューは続・スモールフィッシング、' +
      '釣行記はスモールフィッシングで更新しています。<br>' +
      '<a href="' + TSUZUKI + '" target="_blank" rel="noopener" style="' + btnStyle + '">続・スモールフィッシングへ →</a>' +
      '<a href="' + SMALL + '" target="_blank" rel="noopener" style="' + btnStyle + '">スモールフィッシングへ →</a>';
    list.parentNode.insertBefore(div, list);
  }
  function footerGuide() {
    var container = document.getElementById('kyu-footer-guide');
    if (!container) return;
    container.innerHTML =
      '<div style="' + boxStyle + '">' +
      '<b>新しい記事・セール情報はコチラで公開中です。</b><br>' +
      '<a href="' + HUB + '" target="_blank" rel="noopener" style="' + btnStyle + '">密林お買い得情報へ →</a>' +
      '<a href="' + TSUZUKI + '" target="_blank" rel="noopener" style="' + btnStyle + '">続・スモールフィッシングへ →</a>' +
      '</div>';
  }
  function init() { labelGuide(); footerGuide(); }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
