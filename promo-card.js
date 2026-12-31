(function() {

  const SELECTOR = ".promo-card";

  // カードJSONには生URLを書き、アフィリエイト変換は描画時に行う
  // （商品JSONと同じ設計。変換関数は common.js の共通関数を使う。
  //   Yahoo!と自ブログ等へのリンクはそのまま）
  function convertCardUrl(url) {
    try {
      const host = new URL(url).hostname;
      if ((host.includes("amazon.co.jp") || host.includes("amazon.com")) &&
          typeof generateAmazonAffiliateLink === "function") {
        return generateAmazonAffiliateLink(url, "yusatosh-22") || url;
      }
      if ((host === "rakuten.co.jp" || host.endsWith(".rakuten.co.jp")) &&
          host !== "hb.afl.rakuten.co.jp" &&
          typeof generateRakutenAffiliateUrl === "function") {
        return generateRakutenAffiliateUrl(url);
      }
    } catch (e) {
      // URLとして解釈できないものはそのまま使う
    }
    return url;
  }

  const targets = document.querySelectorAll(SELECTOR);
  if (!targets.length) return;

  targets.forEach(el => {
    const jsonUrl = el.dataset.json;
    if (!jsonUrl) return;

    // CLS対策: 高さ確保は common.css の .promo-card { min-height: 204px } に委ねる
    // （JS実行前から場所が取れるため、ここでは設定しない）

    fetch(jsonUrl)
      .then(r => r.json())
      .then(card => {

        const badge = card.badge
          ? `<div class="promo-card__badge">${card.badge}</div>`
          : "";
        if (card.badge) el.classList.add("promo-card--badge");

        const html = `
          <div class="promo-card-wrapper">
            ${badge}
            <a href="${convertCardUrl(card.url)}" class="promo-card__link${card.badge ? " promo-card__link--disabled" : ""}" target="_blank" rel="noopener noreferrer"${card.badge ? ' aria-disabled="true" tabindex="-1"' : ""}>

              <div class="promo-card__thumbnail"
                   style="background-image:url('${card.thumbnail}');">
              </div>

              <div class="promo-card__content">
                <h3 class="promo-card__title">${card.title}</h3>
                <p class="promo-card__description">${card.description}</p>

                <div class="promo-card__extra">
                  <img src="${card.favicon}" width="16" height="16" alt="" onerror="this.style.display='none'">
                  <span class="site-url">${card.site}</span>
                </div>
              </div>

            </a>
          </div>
        `;

        el.innerHTML = html;

        // テーマ側にインライン min-height が付いていても、CSS確保に統一する
        el.style.minHeight = "";

      })
      .catch(err => console.error("promo-card JSON load error:", err));
  });

})();
