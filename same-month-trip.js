/**
 * same-month-trip.js
 * 旧・スモールフィッシングの釣行記記事末尾に、スモールフィッシングの
 * 同じ月の釣行記カードを表示する（旧→新の送客用、2026-12-24）。
 *
 * テーマ側の前提:
 *   <div id="same-month-trip"></div>
 *   <script src="https://tonpukusan.github.io/blog-parts/same-month-trip.js"></script>
 * 記事ラベルに「釣行記」または「t_釣行記」が無いページでは何もしない。
 * 月は記事ヘッダーの日付表示（#single-header-date）から取る。
 */
(function () {
  'use strict';

  var FEED_BASE = 'https://www.small-fishing.com/feeds/posts/summary/-/' +
    encodeURIComponent('t_釣行記') +
    '?alt=json-in-script&max-results=150';
  var MAX_CARDS = 3;

  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function isTripReport() {
    var labels = document.querySelectorAll(
      '.single-header-category-item, .single-footer-category-item');
    for (var i = 0; i < labels.length; i++) {
      var t = (labels[i].textContent || '').trim();
      if (t === '釣行記' || t === 't_釣行記') return true;
    }
    return false;
  }

  function articleMonth() {
    var el = document.getElementById('single-header-date');
    if (!el) return 0;
    var m = (el.textContent || '').match(/(\d{1,2})\s*月/) ||
            (el.textContent || '').match(/\d{4}[-/](\d{1,2})[-/]/);
    return m ? parseInt(m[1], 10) : 0;
  }

  function pickSameMonth(entries, month, max) {
    var same = entries.filter(function (e) {
      return e.published && parseInt(e.published.slice(5, 7), 10) === month;
    });
    // 新しい順に並べ、年が偏らないよう先頭から年違いを優先して拾う
    same.sort(function (a, b) { return a.published < b.published ? 1 : -1; });
    var picked = [], years = {};
    same.forEach(function (e) {
      if (picked.length >= max) return;
      var y = e.published.slice(0, 4);
      if (!years[y]) { picked.push(e); years[y] = true; }
    });
    same.forEach(function (e) {
      if (picked.length >= max) return;
      if (picked.indexOf(e) === -1) picked.push(e);
    });
    return picked;
  }

  function render(container, month, entries) {
    if (!entries.length) return;
    var html = '<b>' + month + '月の釣行記はコチラ！' +
      '（<a href="https://www.small-fishing.com" target="_blank" rel="noopener">' +
      'スモールフィッシング</a>）</b>';
    entries.forEach(function (e) {
      html += '<div class="ton3-card" data-url="' + escapeHtml(e.url) + '">' +
        '<a href="' + escapeHtml(e.url) + '" target="_blank" rel="noopener">' +
        escapeHtml(e.title) + '</a></div>';
    });
    container.innerHTML = html;
    var ton3 = document.createElement('script');
    ton3.src = 'https://ton3card.tonpukusan.workers.dev/ton3card.js';
    document.body.appendChild(ton3);
  }

  function init() {
    var container = document.getElementById('same-month-trip');
    if (!container || !isTripReport()) return;
    var month = articleMonth();
    if (!month) return;
    var callbackName = 'sameMonthTripCallback';
    window[callbackName] = function (data) {
      var entries = ((data.feed && data.feed.entry) || []).map(function (entry) {
        var link = (entry.link || []).filter(function (l) {
          return l.rel === 'alternate';
        })[0];
        return {
          title: entry.title && entry.title.$t ? entry.title.$t : '',
          url: link ? link.href : '',
          published: entry.published && entry.published.$t ? entry.published.$t : ''
        };
      }).filter(function (e) { return e.url && e.title; });
      render(container, month, pickSameMonth(entries, month, MAX_CARDS));
    };
    var script = document.createElement('script');
    script.src = FEED_BASE + '&callback=' + callbackName;
    document.body.appendChild(script);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { pickSameMonth: pickSameMonth };
  }
})();
