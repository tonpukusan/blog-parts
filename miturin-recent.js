// miturin-recent: 密林お買い得情報ページ「直近の偵察内容」セクション描画
// データは miturin-recent.json（XアナリティクスCSVから生成、過去7日分保持）。
// 表示は最新投稿日から遡って5日分。初期20件＋「残りを表示する」。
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
  function amazonUrlSearch(text) {
    // ASINが取れなかった投稿は、商品名らしき部分でAmazon検索への入口を付ける
    var q = String(text).replace(/現在.*$/, "").trim().slice(0, 60);
    var url = "https://www.amazon.co.jp/s?k=" + encodeURIComponent(q);
    if (typeof generateAmazonAffiliateLink === "function") {
      return generateAmazonAffiliateLink(url, "yusatosh-22") || url;
    }
    return url;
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
    ".mh-date{align-self:flex-start;font-size:11.5px;color:#fff;background:#2e7d32;border-radius:4px;padding:1px 7px}" +
    ".mh-price{font-size:13px;color:#b12704;font-weight:bold;min-height:1.2em}" +
    ".mh-price .mh-asof{color:#666;font-weight:normal;font-size:11.5px}" +
    ".mh-deal{background:#cc0c39;color:#fff;border-radius:4px;padding:1px 7px;font-size:11.5px;font-weight:bold}" +
    ".mh-btn{flex:0 0 auto;background:#ff9900;color:#111!important;font-weight:bold;text-decoration:none;border-radius:6px;padding:8px 10px;font-size:13px;white-space:nowrap}" +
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

  fetch(JSON_URL)
    .then(function (r) { return r.json(); })
    .then(function (data) {
      var items = (data.items || []).slice();
      if (!items.length) return;
      var latest = items[0].date;
      var lp = latest.split("-").map(Number);
      var cutoff = new Date(lp[0], lp[1] - 1, lp[2] - (WINDOW_DAYS - 1));
      var cutoffIso =
        cutoff.getFullYear() + "-" +
        String(cutoff.getMonth() + 1).padStart(2, "0") + "-" +
        String(cutoff.getDate()).padStart(2, "0");
      var shown = items.filter(function (i) { return i.date >= cutoffIso; });
      var oldest = shown[shown.length - 1].date;

      targets.forEach(function (host) {
        // Shadow DOM内に描画し、AdSense自動広告が一覧の途中に割り込まないようにする
        // 見出しはSEOのためShadow DOMの外（通常DOM）に置く
        host.innerHTML =
          '<h2 class="mh-h2">直近の偵察内容（' + fmtDate(oldest) + "〜" + fmtDate(latest) + "）</h2>" +
          '<div class="miturin-recent-body"></div>';
        var bodyEl = host.querySelector(".miturin-recent-body");
        var el = bodyEl.shadowRoot || bodyEl.attachShadow({ mode: "open" });
        var rows = shown
          .map(function (i, idx) {
            var img = i.asin
              ? '<span class="mh-thumb"><img data-asin="' + esc(i.asin) +
                '" alt="" width="72" height="72" loading="lazy"></span>'
              : '<span class="mh-thumb mh-noimg">画像なし</span>';
            var btn = i.url
              ? '<a class="mh-btn" href="' + esc(i.url) +
                '" target="_blank" rel="nofollow noopener sponsored">Amazonで見る</a>'
              : i.asin
              ? '<a class="mh-btn" href="' + esc(amazonUrl(i.asin)) +
                '" target="_blank" rel="nofollow noopener sponsored">Amazonで見る</a>'
              : '<a class="mh-btn" href="' +
                esc(amazonUrlSearch(i.text)) +
                '" target="_blank" rel="nofollow noopener sponsored">Amazonで探す</a>';
            return (
              '<li class="mh-item"' + (idx >= INITIAL ? " hidden" : "") + ">" +
              img +
              '<span class="mh-main"><span class="mh-date">' +
              fmtShort(i.date) + "偵察分</span>" +
              '<span class="mh-text">' + esc(i.text) + "</span>" +
              '<span class="mh-price"></span></span>' +
              btn +
              "</li>"
            );
          })
          .join("");
        var more =
          shown.length > INITIAL
            ? '<button class="mh-more" type="button">続きを見る（残り' +
              (shown.length - INITIAL) + "件）</button>"
            : "";
        el.innerHTML =
          "<style>" + CSS + "</style>" +
          '<section class="mh-recent">' +
          '<p class="mh-note">Amazonで見つけたお買い得アイテムは、Xの' +
          '<a href="https://x.com/search?q=%23%E5%AF%86%E6%9E%97%E5%81%B5%E5%AF%9F%20from%3Atonpuku3&src=typed_query&f=live" target="_blank" rel="noopener">#密林偵察</a>' +
          "でも公開しています。以下はその直近分の一覧です。" +
          "Amazonの価格は頻繁に変動するため、ご覧いただいた時点で既に値上がりしている場合もありますが、ご容赦ください。" +
          "価格・在庫はリンク先でご確認ください。</p>" +
          '<ul class="mh-list">' + rows + "</ul>" + more + "</section>";
        observe(el);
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
    });
})();
