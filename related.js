// 関連記事: 複数ファセット採点方式 (2026-12-21)
// テーマ側 includable mrp が window.ton3Related = {labels:[...], url:"..."} を渡す。
// 記事ラベルから優先順位で最大4ラベルのフィードを取得し、
// 候補記事の全ラベル (feed entry の category) との共通ファセットを重み付けして順位付けする。
(function () {
  "use strict";

  var WEIGHTS = [
    ["st_", 6], ["fs_", 2],
    ["s_", 8], ["b_", 5], ["i_", 4], ["k_", 4],
    ["p_", 3], ["l_", 3], ["f_", 2], ["t_", 1], ["c_", 0]
  ];
  // 取得元ラベルの優先順位 (接頭辞, 上限件数)。c_/t_ は広すぎるため取得元にしない。
  var SOURCE_PRIORITY = [
    ["s_", 2], ["st_", 1], ["b_", 1], ["i_", 1],
    ["k_", 1], ["p_", 1], ["l_", 1], ["f_", 1], ["fs_", 1]
  ];
  var MAX_SOURCE_LABELS = 4;
  var MAX_RESULTS = 8;
  var MIN_SCORE = 4;
  var FEED_MAX = 50;
  var TIMEOUT_MS = 2500;

  function prefixOf(label) {
    for (var i = 0; i < WEIGHTS.length; i++) {
      if (label.indexOf(WEIGHTS[i][0]) === 0) return WEIGHTS[i][0];
    }
    return "";
  }
  function weightOf(label) {
    for (var i = 0; i < WEIGHTS.length; i++) {
      if (label.indexOf(WEIGHTS[i][0]) === 0) return WEIGHTS[i][1];
    }
    return 0;
  }
  function selectSourceLabels(labels) {
    var picked = [];
    for (var i = 0; i < SOURCE_PRIORITY.length && picked.length < MAX_SOURCE_LABELS; i++) {
      var prefix = SOURCE_PRIORITY[i][0], cap = SOURCE_PRIORITY[i][1], taken = 0;
      for (var j = 0; j < labels.length && taken < cap && picked.length < MAX_SOURCE_LABELS; j++) {
        if (prefixOf(labels[j]) === prefix && picked.indexOf(labels[j]) === -1) {
          picked.push(labels[j]); taken++;
        }
      }
    }
    return picked;
  }
  function scoreCandidate(sourceLabels, candidateLabels) {
    var score = 0;
    for (var i = 0; i < candidateLabels.length; i++) {
      if (sourceLabels.indexOf(candidateLabels[i]) !== -1) score += weightOf(candidateLabels[i]);
    }
    return score;
  }
  function normalizeUrl(url) {
    return (url || "").replace(/\?m=1$/, "").replace(/\/$/, "");
  }
  // パンくず用: カテゴリとして自然な順 (釣種 > アイテム種別 > 大分類 > ...) で1ラベル選ぶ
  var BREADCRUMB_PRIORITY = ["f_", "i_", "c_", "st_", "s_", "b_", "l_", "k_"];
  function breadcrumbLabel(labels) {
    var label = "";
    for (var i = 0; i < BREADCRUMB_PRIORITY.length && !label; i++) {
      for (var j = 0; j < labels.length; j++) {
        if (prefixOf(labels[j]) === BREADCRUMB_PRIORITY[i]) { label = labels[j]; break; }
      }
    }
    if (!label) label = labels[0] || "";
    return { label: label, name: label.replace(/^[a-z]+_/, "") };
  }


  // サイドバー ラベルウィジェット整形 (2026-12-21)
  // 全ラベル一覧をファセット別グループ + 接頭辞なし表示に組み替える。
  // ブランドは扱いブランドの目安として全部常時表示。s_/st_/p_ は出さない。
  var NAV_GROUPS = [
    ["c_", "大分類"], ["f_", "釣種"], ["t_", "記事タイプ"], ["i_", "アイテム"],
    ["l_", "釣り場"], ["fs_", "釣法"], ["k_", "テーマ"], ["b_", "ブランド"]
  ];
  function groupLabels(labels) {
    return NAV_GROUPS.map(function (g) {
      return {
        prefix: g[0], title: g[1],
        labels: labels.filter(function (l) { return prefixOf(l) === g[0]; })
      };
    }).filter(function (g) { return g.labels.length; });
  }
  function buildLabelNav() {
    var widget = document.querySelector(".list-label-widget-content");
    if (!widget) return;
    var links = widget.querySelectorAll("li a, li span");
    var byLabel = {};
    var labels = [];
    links.forEach(function (a) {
      var name = a.textContent.trim();
      if (name && !byLabel[name]) { byLabel[name] = a.href || ""; labels.push(name); }
    });
    if (!labels.length) return;
    var style = document.createElement("style");
    style.textContent =
      ".ton3-label-nav h3{font-size:90%;margin:.8em 0 .3em}" +
      ".ton3-label-nav .ton3-chips{display:flex;flex-wrap:wrap;gap:.3em}" +
      ".ton3-label-nav .ton3-chips a{border:1px solid #bbb;border-radius:999px;" +
      "padding:.05em .6em;font-size:85%;line-height:1.6;text-decoration:none}";
    document.head.appendChild(style);
    var nav = document.createElement("div");
    nav.className = "ton3-label-nav";
    groupLabels(labels).forEach(function (group) {
      var h = document.createElement("h3");
      h.textContent = group.title;
      nav.appendChild(h);
      var chips = document.createElement("div");
      chips.className = "ton3-chips";
      group.labels.forEach(function (label) {
        var a = document.createElement("a");
        a.href = byLabel[label] || ("/search/label/" + encodeURIComponent(label));
        a.textContent = label.replace(/^[a-z]+_/, "");
        chips.appendChild(a);
      });
      nav.appendChild(chips);
    });
    widget.innerHTML = "";
    widget.appendChild(nav);
    var title = widget.closest(".widget") && widget.closest(".widget").querySelector("h2");
    if (title && title.textContent.trim() === "Categories") title.textContent = "カテゴリ・ブランド";
  }

  // Node テスト用エクスポート (ブラウザでは無効)
  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      selectSourceLabels: selectSourceLabels,
      scoreCandidate: scoreCandidate,
      breadcrumbLabel: breadcrumbLabel,
      groupLabels: groupLabels,
      normalizeUrl: normalizeUrl
    };
    return;
  }

  try { buildLabelNav(); } catch (e) { console.error("label nav error:", e); }

  var config = window.ton3Related;
  var container = document.getElementById("mrp-content");
  if (!config || !container || !config.labels || !config.labels.length) return;

  // パンくず書き換え (テーマは最後のラベル=t_ を出すため、優先ラベルに差し替える)
  try {
    var bc = breadcrumbLabel(config.labels);
    var bcLink = document.querySelector(".breadcrumbs a[href*='/search/label/']");
    if (bc.label && bcLink) {
      bcLink.href = "/search/label/" + encodeURIComponent(bc.label);
      var nameEl = bcLink.querySelector("[itemprop='name']") || bcLink;
      nameEl.textContent = bc.name;
    }
  } catch (e) { /* パンくずは失敗しても関連記事を止めない */ }

  var sourceLabels = selectSourceLabels(config.labels);
  if (!sourceLabels.length) return;

  // 本文内に既にカード/リンクがある記事は除外する
  var excluded = {};
  excluded[normalizeUrl(config.url)] = true;
  var bodyLinks = document.querySelectorAll(".post-body a[href], .ton3-card[data-url]");
  for (var i = 0; i < bodyLinks.length; i++) {
    var u = bodyLinks[i].getAttribute("href") || bodyLinks[i].getAttribute("data-url");
    if (u) excluded[normalizeUrl(u)] = true;
  }

  var candidates = {}; // link -> {title, link, thumbnail, labels, published}
  var pending = sourceLabels.length;
  var rendered = false;

  function render() {
    if (rendered) return;
    rendered = true;
    var list = [];
    for (var link in candidates) {
      var c = candidates[link];
      c.score = scoreCandidate(config.labels, c.labels);
      if (c.score >= MIN_SCORE) list.push(c);
    }
    list.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return (b.published || "").localeCompare(a.published || "");
    });
    list = list.slice(0, MAX_RESULTS);
    if (!list.length) {
      var wrapper = document.getElementById("mrp-wrapper");
      if (wrapper) wrapper.style.display = "none";
      return;
    }
    list.forEach(function (c) {
      var div = document.createElement("div");
      div.className = "mrp-post";
      if (c.thumbnail) {
        var img = document.createElement("img");
        img.src = c.thumbnail;
        img.className = "mrp-post-img";
        img.width = 72; img.height = 72;
        img.loading = "lazy"; img.decoding = "async";
        img.alt = "";
        div.appendChild(img);
      }
      var p = document.createElement("p");
      p.className = "mrp-post-title";
      p.textContent = c.title;
      div.appendChild(p);
      var a = document.createElement("a");
      a.href = c.link;
      a.className = "mrp-post-link";
      a.target = "_blank";
      a.rel = "noopener";
      a.setAttribute("aria-label", c.title);
      div.appendChild(a);
      container.appendChild(div);
    });
  }

  function onFeed(feed) {
    try {
      var entries = (feed && feed.feed && feed.feed.entry) || [];
      entries.forEach(function (entry) {
        var link = "";
        (entry.link || []).forEach(function (l) {
          if (l.rel === "alternate") link = l.href;
        });
        if (!link || excluded[normalizeUrl(link)] || candidates[link]) return;
        candidates[link] = {
          title: entry.title ? entry.title.$t : "",
          link: link,
          thumbnail: entry.media$thumbnail ? entry.media$thumbnail.url : "",
          labels: (entry.category || []).map(function (cat) { return cat.term; }),
          published: entry.published ? entry.published.$t : ""
        };
      });
    } catch (e) { console.error("related feed parse error:", e); }
    pending--;
    if (pending <= 0) render();
  }

  sourceLabels.forEach(function (label, idx) {
    var cbName = "__ton3RelatedCb" + idx;
    window[cbName] = function (feed) {
      delete window[cbName];
      onFeed(feed);
    };
    var script = document.createElement("script");
    script.async = true;
    script.src = "/feeds/posts/summary/-/" + encodeURIComponent(label) +
      "?alt=json-in-script&callback=" + cbName + "&max-results=" + FEED_MAX;
    script.onerror = function () { pending--; if (pending <= 0) render(); };
    document.head.appendChild(script);
  });

  setTimeout(render, TIMEOUT_MS);
})();
