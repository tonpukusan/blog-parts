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
//  Amazon画像の表示時取得（Creators API / Cloudflare Worker経由）
//  asins[0] があるカードは初期imgUrlを読み込まず（空白枠で場所確保）、
//  Workerから取得したAPI画像を表示する。取得失敗・タイムアウト時は
//  JSONのimgUrl（無ければ空白枠）へフォールバックする。
//  初期画像とAPI画像の二重読み込みを避けるための方式（2026-12-20）。
// ===============================
const KATTENE_IMAGE_API = "https://ton3img.tonpukusan.workers.dev/image";
// Workerキャッシュヒット時は即応答し、API呼び出し時も通常1秒前後。
// 2.5秒を超えたら障害とみなしてimgUrl表示へ切り替える
// （空白枠のまま長く待たせない／通常応答を切り捨てない中間値）。
const KATTENE_IMAGE_API_TIMEOUT_MS = 2500;

function katteneRepresentativeAsin(data) {
  const asin = Array.isArray(data.asins) ? String(data.asins[0] || "").toUpperCase() : "";
  return /^[A-Z0-9]{10}$/.test(asin) ? asin : "";
}

// フォールバック表示（JSONのimgUrl、無ければ空白枠）へ戻す
function katteneRestoreFallbackImage(holder, data, mainUrl) {
  const safeTitle = data.title ? escapeHTML(data.title) : "商品";
  holder.innerHTML = isUsableHttpUrl(data.imgUrl)
    ? (mainUrl
        ? `<a target="_blank" rel="noopener" href="${escapeHTML(mainUrl)}"><img src="${escapeHTML(data.imgUrl.trim())}" width="${data.imgWidth}" alt="${safeTitle}の商品画像" loading="lazy" onerror="katteneImageError(this)"></a>`
        : `<img src="${escapeHTML(data.imgUrl.trim())}" width="${data.imgWidth}" alt="${safeTitle}の商品画像" loading="lazy" onerror="katteneImageError(this)">`)
    : katteneNoImagePart(mainUrl, safeTitle);
}

async function katteneApplyApiImage(el, data, mainUrl) {
  const asin = katteneRepresentativeAsin(data);
  if (!asin) return;
  const holder = el.querySelector(".kattene__imgpart");
  if (!holder) return;
  let imageUrl = "";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), KATTENE_IMAGE_API_TIMEOUT_MS);
  try {
    const res = await fetch(`${KATTENE_IMAGE_API}?asin=${asin}`, { signal: controller.signal });
    if (!res.ok) throw new Error("image api failed: " + res.status);
    const body = await res.json();
    imageUrl = body && typeof body.imageUrl === "string" ? body.imageUrl : "";
  } catch {
    katteneRestoreFallbackImage(holder, data, mainUrl);
    return;
  } finally {
    clearTimeout(timer);
  }
  if (!isUsableHttpUrl(imageUrl)) {
    katteneRestoreFallbackImage(holder, data, mainUrl);
    return;
  }

  const safeTitle = data.title ? escapeHTML(data.title) : "商品";
  const img = document.createElement("img");
  img.width = data.imgWidth;
  img.alt = `${safeTitle}の商品画像`;
  img.loading = "lazy";
  img.onerror = () => {
    // API画像が読めなければ元のimgUrl／空白枠へ戻す
    katteneRestoreFallbackImage(holder, data, mainUrl);
  };
  img.src = imageUrl;
  holder.innerHTML = "";
  if (mainUrl) {
    const a = document.createElement("a");
    a.target = "_blank";
    a.rel = "noopener";
    a.href = mainUrl;
    a.appendChild(img);
    holder.appendChild(a);
  } else {
    holder.appendChild(img);
  }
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

    // ASINがあるカードはAPI画像待ちの空白枠で描画し、初期imgUrlを
    // 読み込まない（二重読み込み防止）。失敗時はimgUrlへ戻す。
    el.innerHTML = insKattene(
      data.title,
      katteneRepresentativeAsin(data) ? "" : (data.imgUrl || ""),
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

    // ASINがあればAPI画像へ差し替えを試みる（失敗時は現表示のまま）
    katteneApplyApiImage(el, data, amazonUrl || yahooUrl || rakutenUrl || "");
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
