/**
 * kyu-related-cards.js
 * 旧・スモールフィッシングのインプレ／装備品／タックル記事末尾に、
 * 関連する新ブログ（スモール／続）記事カードを自動表示する
 * （旧→新の送客用、2026-12-30。設計: kyu-dynamic-cards-design-2026-12-30.md）。
 *
 * テーマ側の前提:
 *   <div id="kyu-related-cards"></div>
 *   <script src="https://tonpukusan.github.io/blog-parts/kyu-related-cards.js" defer></script>
 * 釣行記（same-month-trip.js担当）と密林偵察では何もしない。
 * データ源: kyu-related-index.json（公開情報のみ、手動生成）。
 * 失敗・閾値未満のときは何も表示しない。
 */
(function () {
  'use strict';

  var INDEX_URL = 'https://tonpukusan.github.io/blog-parts/kyu-related-index.json';
  var THRESHOLD = 40;
  var MAX_CARDS = 4;

  var MAKERS = {
    'シマノ': 'b_SHIMANO', 'ダイワ': 'b_DAIWA', 'アイマ': 'b_ima', 'ima': 'b_ima',
    'ロンジン': 'b_LONGIN', 'DUO': 'b_DUO', 'デュオ': 'b_DUO', 'バスデイ': 'b_バスデイ',
    'アピア': 'b_APIA', 'APIA': 'b_APIA', 'DUEL': 'b_DUEL', 'デュエル': 'b_DUEL',
    'ヤマガブランクス': 'b_ヤマガブランクス', 'ヤマガ': 'b_ヤマガブランクス',
    'リップルフィッシャー': 'b_リップルフィッシャー', 'がまかつ': 'b_がまかつ',
    'メガバス': 'b_megabass', 'megabass': 'b_megabass', 'ジャクソン': 'b_Jackson',
    'Jackson': 'b_Jackson', 'タックルハウス': 'b_TackleHouse', 'エコギア': 'b_エコギア',
    'バリバス': 'b_VARIVAS', 'VARIVAS': 'b_VARIVAS', '東レ': 'b_東レ', 'YGK': 'b_YGK',
    'よつあみ': 'b_YGK', 'サンライン': 'b_SUNLINE', 'クレハ': 'b_クレハ',
    'パズデザイン': 'b_PazDesign', 'PazDesign': 'b_PazDesign', 'RBB': 'b_RBB',
    'リバレイ': 'b_RBB', 'マズメ': 'b_MAZUME', 'MAZUME': 'b_MAZUME',
    '第一精工': 'b_第一精工', 'ハピソン': 'b_ハピソン', 'ゼクサス': 'b_ZEXUS',
    'ZEXUS': 'b_ZEXUS', 'ポジドライブガレージ': 'b_pozidrivegarage',
    '邪道': 'b_ValleyHill', 'ValleyHill': 'b_ValleyHill',
    'ブルーブルー': 'b_ブルーブルー', 'BlueBlue': 'b_ブルーブルー',
    'エバーグリーン': 'b_EverGreen', 'EverGreen': 'b_EverGreen',
    'ジップベイツ': 'b_ZIPBAITS', 'コアマン': 'b_coreman', 'ジャッカル': 'b_jackall',
    'スミス': 'b_SMITH', 'SMITH': 'b_SMITH', 'サーティーフォー': 'b_34',
    'ティクト': 'b_TICT', 'TICT': 'b_TICT', 'ゴーセン': 'b_GOSEN',
    'ユニチカ': 'b_UNITIKA', 'プロックス': 'b_PROX', 'PROX': 'b_PROX', '夢屋': 'b_夢屋'
  };
  var FISH = {
    'シーバス': 'f_シーバス', 'メバリング': 'f_メバリング', 'メバル': 'f_メバリング',
    'アジング': 'f_アジング', 'チヌ': 'f_チニング', 'チニング': 'f_チニング'
  };
  var ITEMS = {
    'ルアー': 'i_ルアー', 'ロッド': 'i_ロッド', 'リール': 'i_リール',
    'ライン': 'i_ライン', 'ウェーダー': 'i_ウェーダー',
    'ライフジャケット': 'i_釣り小物', 'ベスト': 'i_釣り小物', 'バッグ': 'i_バッグ',
    'ライト': 'i_ライト', '靴下': 'i_釣り小物', '長靴': 'i_シューズ',
    'シューズ': 'i_シューズ', 'ジャケット': 'i_トップス', 'アウター': 'i_トップス'
  };
  var PATTERNS = {
    'バチ': 'p_バチパターン', 'サヨリ': 'p_サヨリパターン', 'ハク': 'p_ハクパターン',
    'イナッコ': 'p_イナッコパターン', 'アミ': 'p_アミパターン',
    'マイクロベイト': 'p_マイクロベイトパターン', 'カタクチ': 'p_カタクチパターン'
  };
  var LURE_TYPES = ['シンキングペンシル', 'シンペン', 'ミノー', 'バイブレーション',
    'トップウォーター', 'ジグヘッド', 'ワーム', 'メタルジグ', 'フローティング',
    'ポッパー', 'ペンシルベイト'];
  var STOP = ['インプレ', 'インプレッション', 'ルアー', 'シリーズ', 'モデル',
    'タックル', 'について', 'レビュー', '使い方', '評価', '装備品', 'フィッシング',
    'スモール', 'カスタム', 'スペシャル', 'リミテッド', 'エディション',
    'プロトタイプ', 'ニューモデル', 'シーズン', 'パターン', 'ゲーム', 'エリア',
    'サイズ', 'カラー', 'タイプ', 'システム', 'テクノロジー', 'コンセプト',
    'バージョン', 'ラインアップ', 'ラインナップ', 'アイテム', 'カスタマイズ',
    'チェック', 'ポイント', 'トラブル', 'リリース', 'ルアーフィッシング',
    'シーバスフィッシング', 'ウェーディング', 'オカッパリ', 'ショアジギ',
    'ライトゲーム', 'アジング', 'メバリング', 'チニング', 'エギング', 'レイン'];
  var TARGET = ['インプレ', 'レビュー', '評価', '使い方', '装備品', 'タックル'];
  var GEAR_I = ['i_釣り小物', 'i_ウェーダー', 'i_バッグ', 'i_ライト',
    'i_シューズ', 'i_トップス', 'i_パンツ', 'i_収納用品', 'i_アクセサリー'];

  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function has(arr, v) { return arr.indexOf(v) !== -1; }
  function anyIn(dict, text) {
    var out = [];
    Object.keys(dict).forEach(function (k) {
      if (text.indexOf(k) !== -1 && !has(out, dict[k])) out.push(dict[k]);
    });
    return out;
  }
  function intersects(a, b) {
    return a.some(function (v) { return has(b, v); });
  }

  function pageLabels() {
    var els = document.querySelectorAll(
      '.single-header-category-item, .single-footer-category-item');
    var labels = [];
    for (var i = 0; i < els.length; i++) {
      var t = (els[i].textContent || '').trim();
      if (t && !has(labels, t)) labels.push(t);
    }
    return labels;
  }
  function pageTitle() {
    var t = document.title || '';
    return t.replace(/[-|].*$/, '').trim();
  }
  function tokens(title) {
    var m = title.match(/[ァ-ヶー]{3,}|[A-Za-z][A-Za-z0-9\-]{3,}/g) || [];
    return m.filter(function (x) {
      return !has(STOP, x) && !MAKERS[x] &&
        x.indexOf('フィッシング') === -1 && x.indexOf('インプレ') === -1;
    });
  }
  function signals(title, labels) {
    var text = title + ' ' + labels.join(' ');
    var fish = anyIn(FISH, text);
    if (!fish.length && has(labels, 'ルアー')) fish = ['f_シーバス'];
    return {
      title: title,
      tokens: tokens(title),
      makers: anyIn(MAKERS, text),
      fish: fish,
      items: anyIn(ITEMS, text),
      patterns: anyIn(PATTERNS, text),
      gear: has(labels, '装備品') || has(labels, 'タックル'),
      impre: has(labels, 'インプレ') || has(labels, 'レビュー') ||
        has(labels, '評価')
    };
  }
  function score(sig, art, now) {
    var labels = art.labels || [];
    if (has(labels, 't_釣行記') || has(labels, 't_特価情報') ||
        has(labels, 't_お知らせ')) return 0;
    if (art.title.indexOf('ダイジェスト') !== -1 ||
        art.title.indexOf('セール情報') !== -1) return 0;
    var s = 0;
    var hay = art.title + ' ' + labels.filter(function (l) {
      return l.indexOf('s_') === 0;
    }).map(function (l) { return l.slice(2); }).join(' ');
    if (sig.tokens.some(function (t) { return hay.indexOf(t) !== -1; })) s += 50;
    if (intersects(sig.makers, labels)) s += 20;
    if (intersects(sig.fish, labels)) s += 10;
    if (intersects(sig.patterns, labels)) s += 20;
    if (intersects(sig.items, labels)) s += 15;
    else if (sig.gear && intersects(GEAR_I, labels)) s += 10;
    if (sig.impre && has(labels, 't_インプレ')) s += 10;
    if (LURE_TYPES.some(function (lt) {
      return sig.title.indexOf(lt) !== -1 && art.title.indexOf(lt) !== -1;
    })) s += 15;
    var pub = Date.parse(art.published);
    if (!isNaN(pub) && now - pub <= 365 * 24 * 3600 * 1000) s += 5;
    return s;
  }
  function pick(sig, articles, existingUrls, now) {
    var cand = [];
    articles.forEach(function (a) {
      if (has(existingUrls, a.url)) return;
      var sc = score(sig, a, now);
      if (sc >= THRESHOLD) cand.push({ score: sc, art: a });
    });
    cand.sort(function (x, y) {
      if (y.score !== x.score) return y.score - x.score;
      return x.art.published < y.art.published ? 1 : -1;
    });
    var out = [], series = {};
    cand.forEach(function (c) {
      if (out.length >= MAX_CARDS) return;
      var key = c.art.url;
      (c.art.labels || []).forEach(function (l) {
        if (l.indexOf('s_') === 0 && key === c.art.url) key = l;
      });
      if ((series[key] || 0) >= 2) return;
      series[key] = (series[key] || 0) + 1;
      out.push(c.art);
    });
    return out;
  }
  function existingUrls() {
    var urls = [], links = document.querySelectorAll('a[href]');
    for (var i = 0; i < links.length; i++) {
      urls.push(links[i].href.split('?')[0]);
    }
    return urls;
  }
  function render(container, articles) {
    if (!articles.length) return;
    var html = '<b>関連する新しい記事はコチラ！</b>';
    articles.forEach(function (a) {
      html += '<div class="ton3-card" data-url="' + escapeHtml(a.url) + '">' +
        '<a href="' + escapeHtml(a.url) + '" target="_blank" rel="noopener">' +
        escapeHtml(a.title) + '</a></div>';
    });
    container.innerHTML = html;
    var ton3 = document.createElement('script');
    ton3.src = 'https://ton3card.tonpukusan.workers.dev/ton3card.js';
    document.body.appendChild(ton3);
  }
  function init() {
    var container = document.getElementById('kyu-related-cards');
    if (!container) return;
    var labels = pageLabels();
    if (has(labels, '釣行記') || has(labels, 't_釣行記') ||
        has(labels, '密林偵察')) return;
    if (!intersects(TARGET, labels)) return;
    var sig = signals(pageTitle(), labels);
    var existing = existingUrls();
    var cached = null;
    try {
      cached = sessionStorage.getItem('kyuRelatedIndex');
    } catch (e) { /* ignore */ }
    function handle(data) {
      if (!data || !data.articles) return;
      // 冒頭バナー (kyu-top-banner) のリンク先は末尾カードで重複表示しない
      var bannerDone = function () {
        render(container, pick(sig, data.articles, existing, Date.now()));
      };
      if (!window.fetch) { bannerDone(); return; }
      fetch('https://tonpukusan.github.io/blog-parts/kyu-top-banner.json')
        .then(function (r) { return r.json(); })
        .then(function (b) {
          var cur = location.href.split('?')[0].split('#')[0];
          var entry = b && b.banners && b.banners[cur];
          if (entry && entry.url) existing.push(entry.url.split('?')[0]);
          bannerDone();
        }).catch(bannerDone);
    }
    if (cached) {
      try { handle(JSON.parse(cached)); return; } catch (e) { /* refetch */ }
    }
    if (!window.fetch) return;
    fetch(INDEX_URL).then(function (r) { return r.json(); })
      .then(function (data) {
        try {
          sessionStorage.setItem('kyuRelatedIndex', JSON.stringify(data));
        } catch (e) { /* ignore */ }
        handle(data);
      }).catch(function () { /* 何も表示しない */ });
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { signals: signals, score: score, pick: pick };
  } else if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
