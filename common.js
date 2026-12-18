// ===============================
//  コンテキストメニュー・コピー抑止
// ===============================
document.addEventListener("contextmenu", e => e.preventDefault());
document.addEventListener("copy", e => {
    e.preventDefault();
    alert("テキストのコピーは禁止されています。");
});

// ===============================
//  ナビゲーションメニュー開閉
// ===============================
document.addEventListener("DOMContentLoaded", () => {
    const btn = document.getElementById("navigation-button");
    const content = document.getElementById("navigation-content");
    if (!btn || !content) return;

    btn.addEventListener("change", () => {
        content.style.maxHeight = btn.checked ? "500px" : "0";
    });
});

// ===============================
//  Kattene パーツ生成
// ===============================
// 画像が無い／無効な場合の薄い空白枠（A2案）。テンプレートを触らずに済むよう
// common.js から一度だけスタイルを注入する。
function ensureKatteneStyle() {
  if (document.getElementById("kattene-noimg-style")) return;
  const style = document.createElement("style");
  style.id = "kattene-noimg-style";
  style.textContent = `
    .kattene__noimg {
      display: block;
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      min-height: 120px;
      background: #fafafa;
      border: 1px solid #eeeeee;
      border-radius: 6px;
    }
    a.kattene__noimg { text-decoration: none; }
  `;
  document.head.appendChild(style);
}

function isUsableHttpUrl(url) {
  if (typeof url !== "string") return false;
  const value = url.trim();
  if (!value) return false;
  if (/^(nan|null|undefined|imageurl)$/i.test(value)) return false;
  return /^https?:\/\//i.test(value);
}

function katteneNoImagePart(linkUrl, safeTitle) {
  ensureKatteneStyle();
  if (linkUrl) {
    return `<a class="kattene__noimg" target="_blank" rel="noopener" href="${escapeHTML(linkUrl)}" aria-label="${safeTitle}"></a>`;
  }
  return `<div class="kattene__noimg" aria-hidden="true"></div>`;
}

// 画像の読み込みに失敗したら、壊れた画像とalt文の代わりに薄い空白枠へ差し替える。
function katteneImageError(img) {
  const link = img.closest("a");
  const holder = document.createElement("div");
  holder.innerHTML = katteneNoImagePart(
    link ? link.href : "",
    escapeHTML(img.alt ? img.alt.replace(/の商品画像$/, "") : "商品")
  );
  const placeholder = holder.firstElementChild;
  if (link) {
    link.replaceWith(placeholder);
  } else {
    img.replaceWith(placeholder);
  }
}

function insKattene(title, imgUrl, imgWidth, aUrl, yUrl, rUrl, btnStyle, desc) {
  let buttons = '';
  if (aUrl) buttons += `<div><a class="kattene__btn __orange" target="_blank" rel="noopener" href="${escapeHTML(aUrl)}">Amazon</a></div>`;
  if (yUrl) buttons += `<div><a class="kattene__btn __pink" target="_blank" rel="noopener" href="${escapeHTML(yUrl)}">Yahoo!</a></div>`;
  if (rUrl) buttons += `<div><a class="kattene__btn __red" target="_blank" rel="noopener" href="${escapeHTML(rUrl)}">楽天</a></div>`;

  const safeTitle = title ? escapeHTML(title) : "商品";
  const mainUrl = aUrl || yUrl || rUrl || "";
  let imgPart;
  if (isUsableHttpUrl(imgUrl)) {
    const imgTag = `<img src="${escapeHTML(imgUrl.trim())}" width="${imgWidth}" alt="${safeTitle}の商品画像" loading="lazy" onerror="katteneImageError(this)">`;
    imgPart = mainUrl
      ? `<a target="_blank" rel="noopener" href="${escapeHTML(mainUrl)}">${imgTag}</a>`
      : imgTag;
  } else {
    imgPart = katteneNoImagePart(mainUrl, safeTitle);
  }

  const safeBtnStyle = /^__(one|two|three|four|five)$/.test(btnStyle || "")
    ? btnStyle
    : "__three";

  return `
    <div class="kattene">
      <div class="kattene__imgpart">${imgPart}</div>
      <div class="kattene__infopart">
        <div class="kattene__title">
          ${mainUrl ? `<a target="_blank" rel="noopener" href="${escapeHTML(mainUrl)}">${safeTitle}</a>` : safeTitle}
        </div>
        <div class="kattene__description">${desc || ""}</div>
        <div class="kattene__btns ${safeBtnStyle}">${buttons}</div>
      </div>
    </div>`;
}

// ===============================
//  Kattene パーツの構築（data-json / data-cont 両対応）
// ===============================
document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".kattene-parts").forEach(async (el) => {
    const jsonUrl = el.dataset.json;     // 新方式
    const rawData = el.getAttribute("data-cont"); // 旧方式

    let data = {};

    // -----------------------------
    // 1) data-json（GitHub Pages）優先
    // -----------------------------
    if (jsonUrl) {
      try {
        const res = await fetch(jsonUrl);
        if (!res.ok) throw new Error("fetch failed: " + res.status);
        data = await res.json();
      } catch (e) {
        console.error("kattene: JSON fetch error", e);
        el.innerHTML = "<p>パーツの読み込みに失敗しました。</p>";
        return;
      }
    }

    // -----------------------------
    // 2) data-cont（旧方式）もサポート
    // -----------------------------
    else if (rawData) {
      try {
        const clean = rawData.replace(/\\"/g, '"');
        data = JSON.parse(clean);
      } catch (e) {
        console.error("kattene: data-cont parse error", e);
        el.innerHTML = "<p>パーツの読み込みに失敗しました。</p>";
        return;
      }
    }

    // -----------------------------
    // 3) どちらも無い場合はスキップ
    // -----------------------------
    else {
      console.warn("kattene: no data-json or data-cont on element", el);
      return;
    }

    // -----------------------------
    // 描画処理
    // 画像（imgUrl）は無くても描画する。必須なのはタイトルと、
    // どれか1つのモールURLだけ。
    // -----------------------------
    data.imgWidth = parseInt(data.imgWidth, 10) || 200;

    const amazonUrl = data.aUrl
      ? generateAmazonAffiliateLink(data.aUrl, "yusatosh-22")
      : "";
    const yahooUrl = isUsableHttpUrl(data.yUrl) ? data.yUrl.trim() : "";
    const rakutenUrl = isUsableHttpUrl(data.rUrl)
      ? generateRakutenAffiliateUrl(data.rUrl.trim())
      : "";

    if (!data.title || (!amazonUrl && !yahooUrl && !rakutenUrl)) {
      console.warn("kattene: missing required fields", data);
      el.innerHTML = "<p>パーツ情報が不完全です。</p>";
      return;
    }

    el.innerHTML = insKattene(
      data.title,
      data.imgUrl || "",
      data.imgWidth,
      amazonUrl || "",
      yahooUrl,
      rakutenUrl,
      data.btnStyle || "__three",
      data.desc || ""
    );

    // キャッシュ済みの壊れた画像は onerror が発火しないことがあるため、
    // 描画直後にも読み込み結果を確認して空白枠へ差し替える。
    el.querySelectorAll(".kattene__imgpart img").forEach((img) => {
      if (img.complete && img.naturalWidth === 0) {
        katteneImageError(img);
      }
    });
  });
});

// ===============================
//  楽天アフィリエイトリンク生成
// ===============================
function generateRakutenAffiliateUrl(originalUrl) {
    const affiliateBase = "https://hb.afl.rakuten.co.jp/hgc/15844848.ec827d24.15844849.84443345/";
    const encodedUrl = encodeURIComponent(originalUrl);
    return `${affiliateBase}?pc=${encodedUrl}&link_type=hybrid_url`;
}

// ===============================
//  Amazonアフィリエイトリンク生成
// ===============================
function generateAmazonAffiliateLink(url, affiliateId) {
    try {
        const urlObj = new URL(url);
        const host = urlObj.hostname;

        if (!host.includes("amazon.co.jp") && !host.includes("amazon.com")) {
            throw new Error("AmazonのURLではありません");
        }

        let asinMatch = url.match(/(?:dp|gp\/product)\/([A-Z0-9]{10})/);
        if (asinMatch) {
            return `https://${host}/dp/${asinMatch[1]}/?tag=${affiliateId}`;
        }

        if (url.includes("/s?")) {
            return `${url}&tag=${affiliateId}`;
        }

        // セールイベント・タイムセール一覧などの一般URLは tag を付与する
        // （カード部品の生URL変換用。商品JSONの既存動作には影響しない）
        urlObj.searchParams.set("tag", affiliateId);
        return urlObj.toString();
    } catch (error) {
        console.error("Amazonリンク生成エラー:", error.message);
        return null;
    }
}

// ===============================
//  HTMLエスケープ
// ===============================
function escapeHTML(html) {
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
        '`': '&#96;'
    };
    return html.replace(/[&<>"'`]/g, m => map[m]);
}


// ===============================
//  HTMLエスケープ
// ===============================
document.addEventListener('DOMContentLoaded', () => {
  const links = document.querySelectorAll('.nav-link');
  const currentHost = location.hostname;

  links.forEach(link => {
    const linkHost = new URL(link.href).hostname;
    if (linkHost !== currentHost) {
      link.setAttribute('target', '_blank');
    }
  });
});
