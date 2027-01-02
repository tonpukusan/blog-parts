// ===============================
//  画像保存抑止（テキスト選択・コピーは許可）
// ===============================
// テキストの選択・コピーと、テキスト／リンクの右クリックは通常通り使える。
// 画像（img要素）の右クリック・ドラッグ・スマホ長押し保存だけを抑止する。
(function () {
    if (!document.getElementById("ton3-img-save-guard-style")) {
        const style = document.createElement("style");
        style.id = "ton3-img-save-guard-style";
        style.textContent = [
            "img {",
            "  -webkit-touch-callout: none;",
            "  -webkit-user-select: none;",
            "  user-select: none;",
            "  -webkit-user-drag: none;",
            "}",
            "a:has(> img:only-child) { -webkit-touch-callout: none; }"
        ].join("\n");
        (document.head || document.documentElement).appendChild(style);
    }

    const isImageEvent = e =>
        !!(e.target && e.target.closest && e.target.closest("img"));

    document.addEventListener("contextmenu", e => {
        if (isImageEvent(e)) e.preventDefault();
    });
    document.addEventListener("dragstart", e => {
        if (isImageEvent(e)) e.preventDefault();
    });
})();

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
    .kattene__lowest {
      min-height: 1.4em;
      margin-top: 4px;
      font-size: 13px;
      font-weight: bold;
      color: #c00;
    }
    .kattene__lowest .kattene__lowest-note {
      font-size: 10px;
      font-weight: normal;
      color: #888;
    }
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
//  asins[0] があるカードは、表示時にWorkerから画像URLを取得して差し替える。
//  取得できない場合はJSONのimgUrl（無ければ空白枠）のまま表示する。
// ===============================
const KATTENE_IMAGE_API = "https://ton3img.tonpukusan.workers.dev/image";

// Yahoo! APIのレート制限（1秒1クエリ共有）を守るため、
// Yahoo! APIを使う取得（画像・最安値）はページ内で直列化し、間隔を空ける。
let katteneYahooQueue = Promise.resolve();
function katteneYahooQueued(run) {
  const result = katteneYahooQueue.then(run, run);
  katteneYahooQueue = result.then(
    () => new Promise((r) => setTimeout(r, 1100)),
    () => new Promise((r) => setTimeout(r, 1100))
  );
  return result;
}

function katteneFetchYahooImage(jan) {
  return katteneYahooQueued(async () => {
    try {
      const res = await fetch(`${KATTENE_IMAGE_API}?jan=${jan}`);
      if (!res.ok) return "";
      const body = await res.json();
      return body && typeof body.imageUrl === "string" ? body.imageUrl : "";
    } catch {
      return "";
    }
  });
}

function katteneFirstJan(data) {
  if (Array.isArray(data.jans)) {
    const jan = String(data.jans[0] || "");
    if (/^\d{12,13}$/.test(jan)) return jan;
  }
  const match = String(data.yUrl || "").match(/[?&]jan=([0-9]{12,13})/);
  return match ? match[1] : "";
}

// Yahoo! API取得画像を表示したカードにはクレジットを表示する
// （Yahoo!デベロッパーネットワーク クレジット表示ガイドライン）。
function katteneAddYahooCredit(el) {
  if (el.querySelector(".kattene__yahoo-credit")) return;
  const credit = document.createElement("div");
  credit.className = "kattene__yahoo-credit";
  credit.style.cssText = "font-size:10px;color:#888;text-align:right;margin-top:2px;";
  const a = document.createElement("a");
  a.href = "https://developer.yahoo.co.jp/sitemap/";
  a.target = "_blank";
  a.rel = "noopener";
  a.textContent = "Webサービス by Yahoo! JAPAN";
  credit.appendChild(a);
  el.appendChild(credit);
}

async function katteneApplyApiImage(el, data, mainUrl) {
  const asin = Array.isArray(data.asins) ? String(data.asins[0] || "").toUpperCase() : "";
  let imageUrl = "";
  let source = "";
  if (/^[A-Z0-9]{10}$/.test(asin)) {
    try {
      const res = await fetch(`${KATTENE_IMAGE_API}?asin=${asin}`);
      if (res.ok) {
        const body = await res.json();
        imageUrl = body && typeof body.imageUrl === "string" ? body.imageUrl : "";
        if (imageUrl) source = "amazon";
      }
    } catch {
      imageUrl = "";
    }
  }
  // Amazon画像が取れず、JSONのimgUrlも無い場合だけYahoo!画像へフォールバック
  // （imgUrlがあるカードは従来表示のまま。無駄なAPI呼び出しをしない）
  if (!isUsableHttpUrl(imageUrl) && !isUsableHttpUrl(data.imgUrl)) {
    const jan = katteneFirstJan(data);
    if (jan) {
      imageUrl = await katteneFetchYahooImage(jan);
      if (imageUrl) source = "yahoo";
    }
  }
  if (!isUsableHttpUrl(imageUrl)) return;

  const holder = el.querySelector(".kattene__imgpart");
  if (!holder) return;
  const safeTitle = data.title ? escapeHTML(data.title) : "商品";
  const img = document.createElement("img");
  img.width = data.imgWidth;
  img.alt = `${safeTitle}の商品画像`;
  img.loading = "lazy";
  img.onerror = () => {
    // API画像が読めなければ元のimgUrl／空白枠へ戻す
    holder.innerHTML = isUsableHttpUrl(data.imgUrl)
      ? (mainUrl
          ? `<a target="_blank" rel="noopener" href="${escapeHTML(mainUrl)}"><img src="${escapeHTML(data.imgUrl.trim())}" width="${data.imgWidth}" alt="${safeTitle}の商品画像" loading="lazy" onerror="katteneImageError(this)"></a>`
          : `<img src="${escapeHTML(data.imgUrl.trim())}" width="${data.imgWidth}" alt="${safeTitle}の商品画像" loading="lazy" onerror="katteneImageError(this)">`)
      : katteneNoImagePart(mainUrl, safeTitle);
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
  if (source === "yahoo") katteneAddYahooCredit(el);
}


// ===============================
//  単一JANパーツの最安値表示
//  jansが1件だけ（またはyUrlのjan=が1件だけ）のカードに限り、
//  Yahoo! JAN一致出品とAmazon現在価格の最安を表示する（楽天は含まない）。
//  複数JANのジェネリックは番手違いの価格が混ざるため対象外（従来表示）。
// ===============================
const KATTENE_LOWEST_API = "https://ton3img.tonpukusan.workers.dev/lowest";

function katteneSingleJan(data) {
  if (Array.isArray(data.jans) && data.jans.length) {
    if (data.jans.length !== 1) return "";
    const jan = String(data.jans[0] || "");
    return /^\d{12,13}$/.test(jan) ? jan : "";
  }
  const match = String(data.yUrl || "").match(/[?&]jan=([0-9]{12,13})(?![0-9,])/);
  return match ? match[1] : "";
}

function katteneApplyLowest(el, data) {
  const jan = katteneSingleJan(data);
  if (!jan) return;
  ensureKatteneStyle();
  // レイアウトシフト対策: 取得前から1行分の領域を予約する
  const row = document.createElement("div");
  row.className = "kattene__lowest";
  const btns = el.querySelector(".kattene__btns");
  if (btns) {
    btns.before(row);
  } else {
    el.appendChild(row);
  }

  const load = () => {
    // ASINが複数ある場合は番手特定ができないためAmazon分は付けない
    const asins = Array.isArray(data.asins) ? data.asins : [];
    const asin =
      asins.length === 1 && /^[A-Z0-9]{10}$/.test(String(asins[0]).toUpperCase())
        ? String(asins[0]).toUpperCase()
        : "";
    katteneYahooQueued(async () => {
      try {
        const res = await fetch(
          `${KATTENE_LOWEST_API}?jan=${jan}${asin ? `&asin=${asin}` : ""}`
        );
        if (!res.ok) throw new Error("lowest fetch failed");
        const body = await res.json();
        const lowest = body && body.lowest;
        if (!lowest || !(Number(lowest.amount) > 0)) throw new Error("no lowest");
        const mallName =
          lowest.mall === "yahoo"
            ? "Yahoo!ショッピング"
            : lowest.mall === "amazon"
              ? "Amazon"
              : "";
        if (!mallName) throw new Error("unknown mall");
        const when = new Date(body.fetchedAt || Date.now());
        const stamp = `${when.getMonth() + 1}/${when.getDate()} ${when.getHours()}:${String(when.getMinutes()).padStart(2, "0")}`;
        row.textContent =
          `Yahoo!/Amazon最安 ${Number(lowest.amount).toLocaleString("ja-JP")}円` +
          `（${mallName}・${stamp}時点）`;
        const note = document.createElement("span");
        note.className = "kattene__lowest-note";
        note.textContent = " 送料・ポイント除く。価格は変動します";
        row.appendChild(note);
        // Yahoo! APIの情報を表示したカードにはクレジット（既存と重複しない）
        if ((body.malls || []).some((m) => m && m.mall === "yahoo")) {
          katteneAddYahooCredit(el);
        }
      } catch {
        row.remove(); // 取得失敗時は行を出さず従来表示
      }
    });
  };

  // 画面に近づいたカードだけ取得する（記事内の全カード一斉取得を避ける）
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect();
          load();
        }
      },
      { rootMargin: "200px" }
    );
    observer.observe(el);
  } else {
    load();
  }
}

// 旧ファイル名 -> 新ファイル名 の対応表（blog-parts/aliases.json）で読み替える。
// 通常時（200）は呼ばれないため追加リクエストは発生しない。
let katteneAliasesPromise = null;
async function resolveKatteneAlias(jsonUrl) {
  try {
    const url = new URL(jsonUrl, location.href);
    const file = decodeURIComponent(url.pathname.split("/").pop() || "");
    if (!file.endsWith(".json")) return null;
    if (!katteneAliasesPromise) {
      const aliasesUrl = new URL("../aliases.json", url);
      katteneAliasesPromise = fetch(aliasesUrl)
        .then((r) => (r.ok ? r.json() : {}))
        .catch(() => ({}));
    }
    const aliases = await katteneAliasesPromise;
    const target = aliases && aliases[file];
    if (!target || target === file) return null;
    return new URL(target, url).href;
  } catch {
    return null;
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
        let res = await fetch(jsonUrl);
        if (!res.ok) {
          // エイリアス解決: リネーム済み旧ファイル名を aliases.json で新名へ読み替える
          const aliasUrl = await resolveKatteneAlias(jsonUrl);
          if (aliasUrl) res = await fetch(aliasUrl);
        }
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

    const amazonUrl = katteneAmazonUrl(data);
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

    // ASINがあればAPI画像へ差し替えを試みる（失敗時は現表示のまま）
    katteneApplyApiImage(el, data, amazonUrl || yahooUrl || rakutenUrl || "");

    // 単一JANパーツだけ最安値を表示する（ジェネリックは従来表示）
    katteneApplyLowest(el, data);
  });
});

// ===============================
//  AmazonボタンURL決定（ショートリンク拡張 2027-01-02）
//  モバイル判定（pointer:coarse かつ幅820px以下）かつ
//  aShortUrl が https://link.amazon/ 形式のときだけショートリンクを使う
//  （ディープリンクでAmazonアプリへ直接遷移させるため）。
//  それ以外は従来通り生URLからフルリンクを生成する。
//  楽天・Yahoo!のショートリンクは保管のみで表示には使わない。
// ===============================
function katteneAmazonUrl(data) {
  const short = typeof data.aShortUrl === "string" ? data.aShortUrl.trim() : "";
  const isMobile = typeof window !== "undefined"
    && typeof window.matchMedia === "function"
    && window.matchMedia("(pointer: coarse)").matches
    && window.innerWidth <= 820;
  if (isMobile && /^https:\/\/link\.amazon\/[A-Za-z0-9]+\/?$/.test(short)) {
    return short;
  }
  return data.aUrl ? generateAmazonAffiliateLink(data.aUrl, "yusatosh-22") : "";
}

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
