/* 旧・スモールフィッシング 上位記事 冒頭ミニバナー (2026-12-30)
 * 対象は kyu-top-banner.json の対応表（月10クリック以上、93件）のみ。該当なし・取得失敗時は何も表示しない。
 * リライト公開後は転送が先に効くため表示されない。対象の増減はJSONのPRのみで完結する。
 */
(function () {
  'use strict';
  var JSON_URL = 'https://tonpukusan.github.io/blog-parts/kyu-top-banner.json';
  var HEADLINES = {
    same: 'このルアーの新しいインプレはコチラ！',
    related: '関連する新しい記事はコチラ！',
    receiver: '新しい記事は『続・スモールフィッシング』で公開中！'
  };
  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function currentUrl() {
    var link = document.querySelector('link[rel="canonical"]');
    var url = link && link.href ? link.href : location.href;
    return url.split('?')[0].split('#')[0];
  }
  function render(container, banner) {
    var headline = HEADLINES[banner.type] || HEADLINES.related;
    container.innerHTML =
      '<a href="' + escapeHtml(banner.url) + '" target="_blank" rel="noopener" ' +
      'style="display:block;margin:8px 0;padding:8px 12px;border:1px solid #c8d6c5;' +
      'border-radius:6px;background:#f4f8f2;color:#2f4f2f;text-decoration:none;' +
      'font-size:14px;line-height:1.5;">' +
      '<b>' + escapeHtml(headline) + '</b> ' + escapeHtml(banner.title) + '</a>';
  }
  function init() {
    var container = document.getElementById('kyu-top-banner');
    if (!container || !window.fetch) return;
    /* 密林偵察記事は kyu-miturin-banner.js のマーカーを優先し、こちらは出さない */
    var labels = document.querySelectorAll(
      '.single-header-category-item, .single-footer-category-item');
    for (var i = 0; i < labels.length; i++) {
      if ((labels[i].textContent || '').trim() === '密林偵察') return;
    }
    fetch(JSON_URL).then(function (r) { return r.json(); })
      .then(function (data) {
        if (!data || !data.banners) return;
        var banner = data.banners[currentUrl()];
        if (banner && banner.url && banner.title) render(container, banner);
      }).catch(function () { /* 何も表示しない */ });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
