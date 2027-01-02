// miturin-recent: 密林お買い得情報ページ「直近の偵察内容」セクション描画
// データは miturin-recent.json（Threadsの #密林偵察 #楽天偵察 #Yahoo偵察 から生成、過去7日分保持）。
// 表示は最新投稿日から遡って5日分。初期20件＋「残りを表示する」。
// マウント要素の data 属性で表示を切り替えられる（属性なし＝従来のハブ表示）:
//   data-initial="15"   初期表示件数（既定20）
//   data-extras="off"   画像・価格の取得とサムネイル列・価格行を出さない
//   data-order="mall-mix" 初期表示に楽天最新2件・Yahoo!最新3件を確保する
//   data-pr="1"         見出しにPRバッジを付け、注意書きを差し替える
// 画像・現在価格は ton3img Worker（Creators API）から表示時に取得する。
// 過去価格との比較はしない（価格追跡機能にしないため）。
(function () {
  var JSON_URL =
    "https://cdn.jsdelivr.net/gh/tonpukusan/blog-parts@main/miturin-recent.json";
  var WORKER = "https://ton3img.tonpukusan.workers.dev";
  var WINDOW_DAYS = 5;
  var INITIAL = 20;

  var targets = document.querySelectorAll(".miturin-recent");
  if (!targets.length) return;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function amazonUrl(asin) {
    var url = "https://www.amazon.co.jp/dp/" + asin;
    if (typeof generateAmazonAffiliateLink === "function") {
      return generateAmazonAffiliateLink(url, "yusatosh-22") || url;
    }
    return url;
  }
  var MALLS = {
    amazon: { label: "Amazon", view: "Amazonで見る", search: "Amazonで探す" },
    rakuten: { label: "楽天市場", view: "楽天市場で見る", search: "楽天市場で探す" },
    yahoo: {
      label: "Yahoo!ショッピング",
      view: "Yahoo!ショッピングで見る",
      search: "Yahoo!ショッピングで探す"
    }
  };
  function mallOf(item) {
    // mall が無い旧項目はAmazon扱い（後方互換）
    return MALLS[item.mall] ? item.mall : "amazon";
  }
  function configOf(host) {
    var initial = parseInt(host.getAttribute("data-initial"), 10);
    return {
      initial: initial > 0 ? initial : INITIAL,
      extras: host.getAttribute("data-extras") !== "off",
      mallMix: host.getAttribute("data-order") === "mall-mix",
      pr: host.getAttribute("data-pr") === "1"
    };
  }
  // 初期表示する行のインデックス集合を返す。行自体は常に新しい順に描画し、
  // 集合外を hidden にするので、初期表示・展開後とも年代順で重複は出ない。
  function initialIndexes(shown, cfg) {
    var limit = Math.min(cfg.initial, shown.length);
    var picked = {};
    var count = 0;
    if (cfg.mallMix && shown.length > cfg.initial) {
      // Amazon投稿が続いても楽天・Yahoo!が初期表示から押し出されないよう確保する
      var quota = { rakuten: 2, yahoo: 3 };
      shown.forEach(function (item, idx) {
        var mall = mallOf(item);
        if (count < limit && quota[mall] > 0) {
          quota[mall]--;
          picked[idx] = true;
          count++;
        }
      });
    }
    for (var idx = 0; idx < shown.length && count < limit; idx++) {
      if (!picked[idx]) {
        picked[idx] = true;
        count++;
      }
    }
    return { picked: picked, count: count };
  }
  function searchQuery(text) {
    // 商品名らしき部分（「現在」以降を落として先頭60字）で検索への入口を付ける
    return String(text).replace(/現在.*$/, "").trim().slice(0, 60);
  }
  function amazonUrlSearch(text) {
    var url = "https://www.amazon.co.jp/s?k=" + encodeURIComponent(searchQuery(text));
    if (typeof generateAmazonAffiliateLink === "function") {
      return generateAmazonAffiliateLink(url, "yusatosh-22") || url;
    }
    return url;
  }
  function rakutenUrl(url) {
    // 通常URLを表示時に楽天アフィリエイト形式へラップする（既存ヘルパー利用）。
    // ヘルパーが無い場合は誤変換を避けて通常URLのまま出す。
    if (typeof generateRakutenAffiliateUrl === "function") {
      return generateRakutenAffiliateUrl(url) || url;
    }
    return url;
  }
  function mallSearchUrl(mall, text) {
    var q = encodeURIComponent(searchQuery(text));
    if (mall === "rakuten") return "https://search.rakuten.co.jp/search/mall/" + q + "/";
    if (mall === "yahoo") return "https://shopping.yahoo.co.jp/search?p=" + q;
    return amazonUrlSearch(text);
  }
  function buttonFor(item) {
    var mall = mallOf(item);
    var view = MALLS[mall].view;
    var search = MALLS[mall].search;
    if (mall === "amazon") {
      if (item.url && item.kind !== "original") return { href: item.url, label: view };
      if (item.asin) return { href: amazonUrl(item.asin), label: view };
      return { href: mallSearchUrl(mall, item.text), label: search };
    }
    if (mall === "rakuten") {
      if (item.url && item.kind === "plain")
        return { href: rakutenUrl(item.url), label: view };
      if (item.url) return { href: item.url, label: view }; // 短縮等は展開・再ラップしない
      return { href: mallSearchUrl(mall, item.text), label: search };
    }
    // yahoo: 通常URLはLinkSwitch変換に任せ、直接リンクはそのまま置く。
    // 判定不能（original）・URL無しは検索フォールバックに落とす。
    if (item.url && item.kind !== "original") return { href: item.url, label: view };
    return { href: mallSearchUrl(mall, item.text), label: search };
  }
  function fmtDate(iso) {
    var p = iso.split("-");
    return Number(p[1]) + "月" + Number(p[2]) + "日";
  }
  function fmtShort(iso) {
    var p = iso.split("-");
    return Number(p[1]) + "/" + Number(p[2]);
  }

  var CSS =
    ".mh-recent{font-size:15px;line-height:1.6}" +
    ".mh-recent h2{font-size:20px;margin:0 0 8px}" +
    ".mh-note{background:#f4f7f4;border-left:4px solid #2e7d32;padding:10px 12px;margin:0 0 12px;font-size:13.5px}" +
    ".mh-list{list-style:none;margin:0;padding:0}" +
    ".mh-item[hidden]{display:none}" +
    ".mh-item{display:flex;gap:12px;align-items:center;padding:10px 4px;border-bottom:1px solid #e3e8e3}" +
    ".mh-thumb{flex:0 0 72px;width:72px;height:72px;display:flex;align-items:center;justify-content:center;background:#fafafa;border:1px solid #eee;border-radius:6px;overflow:hidden}" +
    ".mh-thumb img{max-width:72px;max-height:72px;object-fit:contain}" +
    ".mh-noimg{font-size:11px;color:#999}" +
    ".mh-main{flex:1;display:flex;flex-direction:column;gap:3px}" +
    ".mh-badges{display:flex;gap:6px;align-items:center;flex-wrap:wrap}" +
    ".mh-date{font-size:11.5px;color:#fff;background:#2e7d32;border-radius:4px;padding:1px 7px}" +
    ".mh-mall{font-size:11.5px;font-weight:bold;border-radius:4px;padding:1px 7px}" +
    ".mh-mall-amazon{background:#f3e2c7;color:#7a4a00}" +
    ".mh-mall-rakuten{background:#f8d7da;color:#842029}" +
    ".mh-mall-yahoo{background:#dbe7fb;color:#1d4e89}" +
    ".mh-price{font-size:13px;color:#b12704;font-weight:bold;min-height:1.2em}" +
    ".mh-price .mh-asof{color:#666;font-weight:normal;font-size:11.5px}" +
    ".mh-deal{background:#cc0c39;color:#fff;border-radius:4px;padding:1px 7px;font-size:11.5px;font-weight:bold}" +
    ".mh-btn{flex:0 0 auto;background:#ff9900;color:#111!important;font-weight:bold;text-decoration:none;border-radius:6px;padding:8px 10px;font-size:13px;text-align:center;max-width:180px}" +
    ".mh-more{display:block;width:100%;margin:14px 0 0;padding:16px;border:2px solid #2e7d32;background:#2e7d32;color:#fff;border-radius:8px;font-size:16px;font-weight:bold;cursor:pointer}" +
    "@media(max-width:560px){.mh-item{flex-wrap:wrap}.mh-btn{margin-left:84px}}";

  function loadExtras(img) {
    if (img.dataset.done) return;
    img.dataset.done = "1";
    var asin = img.dataset.asin;
    fetch(WORKER + "/image?asin=" + encodeURIComponent(asin))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (j && j.imageUrl) img.src = j.imageUrl; })
      .catch(function () {});
    var li = img.closest(".mh-item");
    var pe = li ? li.querySelector(".mh-price") : null;
    if (!pe) return;
    fetch(WORKER + "/offer?asin=" + encodeURIComponent(asin))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !(j.displayAmount || j.amount)) return;
        var t = new Date(j.fetchedAt);
        var asof =
          t.getMonth() + 1 + "/" + t.getDate() + " " +
          String(t.getHours()).padStart(2, "0") + ":" +
          String(t.getMinutes()).padStart(2, "0");
        pe.innerHTML =
          "現在 " +
          esc(j.displayAmount || Number(j.amount).toLocaleString() + "円") +
          (j.savingsPercentage ? "（" + esc(j.savingsPercentage) + "%OFF）" : "") +
          (j.dealBadge ? ' <span class="mh-deal">' + esc(j.dealBadge) + "</span>" : "") +
          ' <span class="mh-asof">' + asof + "時点・価格は変動します</span>";
      })
      .catch(function () {});
  }

  function observe(root) {
    var imgs = root.querySelectorAll(".mh-thumb img[data-asin]");
    if (!("IntersectionObserver" in window)) {
      imgs.forEach(loadExtras);
      return;
    }
    var io = new IntersectionObserver(
      function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting) {
            loadExtras(e.target);
            io.unobserve(e.target);
          }
        });
      },
      { rootMargin: "200px" }
    );
    imgs.forEach(function (img) {
      if (!img.closest("[hidden]")) io.observe(img);
    });
    root._mhObserve = function () {
      root.querySelectorAll(".mh-thumb img[data-asin]").forEach(function (img) {
        io.observe(img);
      });
    };
  }

  function removeTargets() {
    // 取得失敗・表示対象なしのときは空枠を残さずマウント要素ごと除去する
    targets.forEach(function (host) {
      if (host.parentNode) host.parentNode.removeChild(host);
    });
  }

  fetch(JSON_URL)
    .then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    })
    .then(function (data) {
      var items = (data.items || []).slice();
      if (!items.length) {
        removeTargets();
        return;
      }
      var latest = items[0].date;
      var lp = latest.split("-").map(Number);
      var cutoff = new Date(lp[0], lp[1] - 1, lp[2] - (WINDOW_DAYS - 1));
      var cutoffIso =
        cutoff.getFullYear() + "-" +
        String(cutoff.getMonth() + 1).padStart(2, "0") + "-" +
        String(cutoff.getDate()).padStart(2, "0");
      var shown = items.filter(function (i) { return i.date >= cutoffIso; });
      if (!shown.length) {
        removeTargets();
        return;
      }
      var oldest = shown[shown.length - 1].date;

      targets.forEach(function (host) {
        var cfg = configOf(host);
        var initial = initialIndexes(shown, cfg);
        // Shadow DOM内に描画し、AdSense自動広告が一覧の途中に割り込まないようにする
        // 見出しはSEOのためShadow DOMの外（通常DOM）に置く
        var prBadge = cfg.pr
          ? '<span class="mh-pr" style="display:inline-block;border:1px solid #666;' +
            'border-radius:4px;color:#555;font-size:11px;font-weight:bold;' +
            'line-height:1.4;padding:1px 6px;vertical-align:middle">PR</span> '
          : "";
        host.innerHTML =
          '<h2 class="mh-h2">' + prBadge + "直近の偵察内容（" + fmtDate(oldest) + "〜" + fmtDate(latest) + "）</h2>" +
          '<div class="miturin-recent-body"></div>';
        var bodyEl = host.querySelector(".miturin-recent-body");
        var el = bodyEl.shadowRoot || bodyEl.attachShadow({ mode: "open" });
        var rows = shown
          .map(function (i, idx) {
            var mall = mallOf(i);
            // 画像・現在価格はAmazon（ASIN）分のみ表示時に取得する。
            // extras=off ではサムネイル列自体を描かない（取得もしない）。
            var img = !cfg.extras
              ? ""
              : mall === "amazon" && i.asin
                ? '<span class="mh-thumb"><img data-asin="' + esc(i.asin) +
                  '" alt="" width="72" height="72" loading="lazy"></span>'
                : '<span class="mh-thumb mh-noimg">画像なし</span>';
            var b = buttonFor(i);
            var btn =
              '<a class="mh-btn" href="' + esc(b.href) +
              '" target="_blank" rel="nofollow noopener sponsored">' +
              esc(b.label) + "</a>";
            return (
              '<li class="mh-item"' + (initial.picked[idx] ? "" : " hidden") + ">" +
              img +
              '<span class="mh-main"><span class="mh-badges">' +
              '<span class="mh-date">' + fmtShort(i.date) + "偵察分</span>" +
              '<span class="mh-mall mh-mall-' + mall + '">' +
              esc(MALLS[mall].label) + "</span></span>" +
              '<span class="mh-text">' + esc(i.text) + "</span>" +
              (cfg.extras ? '<span class="mh-price"></span>' : "") +
              "</span>" +
              btn +
              "</li>"
            );
          })
          .join("");
        var more =
          shown.length > initial.count
            ? '<button class="mh-more" type="button">続きを見る（残り' +
              (shown.length - initial.count) + "件）</button>"
            : "";
        var note = cfg.pr
          ? "Amazon・楽天市場・Yahoo!ショッピングで見つけた" +
            "お買い得アイテムを、SNSの偵察ポスト（#密林偵察 #楽天偵察 #Yahoo偵察）から" +
            "直近分だけ一覧にしています。価格・在庫は変動します。" +
            "リンク先でご確認ください。"
          : "Amazon・楽天市場・Yahoo!ショッピングで見つけた" +
            "お買い得アイテムを、SNSの偵察ポスト（#密林偵察 #楽天偵察 #Yahoo偵察）から" +
            "直近分だけ一覧にしています。" +
            "価格は頻繁に変動するため、ご覧いただいた時点で既に値上がりしている場合もありますが、ご容赦ください。" +
            "価格・在庫はリンク先でご確認ください。";
        // サムネイル列が無いときはモバイル時のボタン左余白（列幅分）を打ち消す
        var css = cfg.extras
          ? CSS
          : CSS + "@media(max-width:560px){.mh-btn{margin-left:0}}";
        el.innerHTML =
          "<style>" + css + "</style>" +
          '<section class="mh-recent">' +
          '<p class="mh-note">' + note + "</p>" +
          '<ul class="mh-list">' + rows + "</ul>" + more + "</section>";
        if (cfg.extras) observe(el);
        var btn = el.querySelector(".mh-more");
        if (btn) {
          btn.addEventListener("click", function () {
            el.querySelectorAll(".mh-item[hidden]").forEach(function (e) {
              e.hidden = false;
            });
            if (el._mhObserve) el._mhObserve();
            btn.remove();
          });
        }
      });
    })
    .catch(function (err) {
      console.error("miturin-recent JSON load error:", err);
      removeTargets();
    });
})();
