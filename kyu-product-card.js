/**
 * kyu-product-card.js
 * 旧・スモールフィッシングの記事末尾に、記事の題材にマッチした商品カードを
 * 1枚だけ表示する（価格表示なし）。
 *
 * テーマ側の前提:
 *   <div id="kyu-product-card"></div>
 *   common.js（アフィリエイト変換ヘルパー）を先に読み込むこと。
 *   <script src="https://tonpukusan.github.io/blog-parts/kyu-product-card.js" defer></script>
 *
 * データ源:
 *   kyu-product-map.json（記事URL -> 商品ファイル名、generate-kyu-product-map.py で生成）
 *   products/<商品ファイル名>（商品JSON。通常URLのみ保存する規約）
 * マッチしない記事・取得失敗時はスロットごと除去し、何も表示しない。
 * 画像は商品JSONの imgUrl をそのまま使い、Worker の画像／価格取得は行わない。
 * Amazon／楽天の変換は common.js の既存ヘルパーに任せ、Yahoo! は通常URLの
 * まま置いて LinkSwitch の変換に任せる。
 */
(function () {
  'use strict';

  var BASE = 'https://tonpukusan.github.io/blog-parts/';
  var MAP_URL = BASE + 'kyu-product-map.json';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function usableUrl(u) {
    return typeof u === 'string' && /^https?:\/\/[^\s/]+/.test(u.trim())
      ? u.trim() : '';
  }
  function amazonUrl(url) {
    if (typeof generateAmazonAffiliateLink === 'function') {
      return generateAmazonAffiliateLink(url, 'yusatosh-22') || url;
    }
    return url;
  }
  function rakutenUrl(url) {
    if (typeof generateRakutenAffiliateUrl === 'function') {
      return generateRakutenAffiliateUrl(url) || url;
    }
    return url;
  }

  function ensureStyle() {
    if (document.getElementById('kyu-product-card-style')) return;
    var style = document.createElement('style');
    style.id = 'kyu-product-card-style';
    style.textContent = [
      '.kyu-product-card{border:1px solid #ddd;border-radius:8px;padding:12px;',
      'margin:16px 0;background:#fff;box-sizing:border-box}',
      '.kyu-product-card__pr{display:inline-block;font-size:11px;line-height:1;',
      'padding:3px 6px;border:1px solid #999;border-radius:3px;color:#555;',
      'margin-bottom:8px}',
      '.kyu-product-card__body{display:flex;gap:12px;align-items:flex-start}',
      '.kyu-product-card__img{flex:0 0 140px;max-width:140px}',
      '.kyu-product-card__img img{width:100%;height:auto;display:block}',
      '.kyu-product-card__info{flex:1 1 auto;min-width:0}',
      '.kyu-product-card__title{font-weight:bold;margin:0 0 6px}',
      '.kyu-product-card__desc{font-size:0.9em;color:#444;margin:0 0 10px;',
      'display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;',
      'overflow:hidden}',
      '.kyu-product-card__btns{display:flex;flex-wrap:wrap;gap:6px}',
      '.kyu-product-card__btn{flex:1 1 30%;min-width:140px;text-align:center;',
      'color:#fff !important;text-decoration:none;font-weight:bold;',
      'padding:10px 4px;border-radius:3px;box-sizing:border-box}',
      '.kyu-product-card__btn--amazon{background:#ff9901;box-shadow:0 3px 0 #cc7a01}',
      '.kyu-product-card__btn--rakuten{background:#c20004;box-shadow:0 3px 0 #9b0003}',
      '.kyu-product-card__btn--yahoo{background:#ff0033;box-shadow:0 3px 0 #c20028}',
      '@media screen and (max-width:560px){',
      '.kyu-product-card__body{flex-direction:column}',
      '.kyu-product-card__img{flex:none;max-width:180px;margin:0 auto}',
      '.kyu-product-card__btn{flex:1 1 100%}}'
    ].join('');
    document.head.appendChild(style);
  }

  function render(container, data) {
    var title = String(data.title || '').trim();
    var aUrl = usableUrl(data.aUrl);
    var rUrl = usableUrl(data.rUrl);
    var yUrl = usableUrl(data.yUrl);
    if (!title || (!aUrl && !rUrl && !yUrl)) return false;

    var buttons = '';
    if (aUrl) {
      buttons += '<a class="kyu-product-card__btn kyu-product-card__btn--amazon" ' +
        'target="_blank" rel="nofollow noopener sponsored" href="' +
        esc(amazonUrl(aUrl)) + '">Amazonで見る</a>';
    }
    if (rUrl) {
      buttons += '<a class="kyu-product-card__btn kyu-product-card__btn--rakuten" ' +
        'target="_blank" rel="nofollow noopener sponsored" href="' +
        esc(rakutenUrl(rUrl)) + '">楽天市場で見る</a>';
    }
    if (yUrl) {
      buttons += '<a class="kyu-product-card__btn kyu-product-card__btn--yahoo" ' +
        'target="_blank" rel="nofollow noopener sponsored" href="' +
        esc(yUrl) + '">Yahoo!ショッピングで見る</a>';
    }

    var imgUrl = usableUrl(data.imgUrl);
    var imgPart = imgUrl
      ? '<div class="kyu-product-card__img"><img src="' + esc(imgUrl) +
        '" alt="' + esc(title) + 'の商品画像" loading="lazy"></div>'
      : '';
    var desc = String(data.desc || '').trim();

    ensureStyle();
    container.innerHTML =
      '<div class="kyu-product-card">' +
        '<span class="kyu-product-card__pr">PR</span>' +
        '<div class="kyu-product-card__body">' + imgPart +
          '<div class="kyu-product-card__info">' +
            '<p class="kyu-product-card__title">' + esc(title) + '</p>' +
            (desc ? '<p class="kyu-product-card__desc">' + esc(desc) + '</p>' : '') +
            '<div class="kyu-product-card__btns">' + buttons + '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    return true;
  }

  function removeSlot(container) {
    if (container.parentNode) {
      container.parentNode.removeChild(container);
    } else {
      container.innerHTML = '';
      container.style.display = 'none';
    }
  }

  function currentUrls() {
    var href = location.href.split('?')[0].split('#')[0];
    var urls = [href];
    try {
      var decoded = decodeURI(href);
      if (decoded !== href) urls.push(decoded);
    } catch (e) { /* ignore */ }
    if (href.indexOf('http://') === 0) urls.push('https://' + href.slice(7));
    return urls;
  }

  function init() {
    var container = document.getElementById('kyu-product-card');
    if (!container) return;
    if (!window.fetch) { removeSlot(container); return; }

    fetch(MAP_URL)
      .then(function (r) {
        if (!r.ok) throw new Error('map fetch failed: ' + r.status);
        return r.json();
      })
      .then(function (map) {
        var articles = (map && map.articles) || map || {};
        var file = null;
        var urls = currentUrls();
        for (var i = 0; i < urls.length; i++) {
          if (articles[urls[i]]) { file = articles[urls[i]]; break; }
        }
        // 対応表の値は商品ファイル名のみを許可する（パス混入防止）
        if (!file || !/^[A-Za-z0-9][A-Za-z0-9._-]*\.json$/.test(file)) {
          removeSlot(container);
          return null;
        }
        return fetch(BASE + 'products/' + encodeURIComponent(file));
      })
      .then(function (r) {
        if (!r) return null;
        if (!r.ok) throw new Error('product fetch failed: ' + r.status);
        return r.json();
      })
      .then(function (data) {
        if (!data) return;
        if (!render(container, data)) removeSlot(container);
      })
      .catch(function () { removeSlot(container); });
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { render: render, esc: esc, usableUrl: usableUrl };
  } else if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
