document.addEventListener("DOMContentLoaded", () => {
    if (!window.blogConfig || !window.blogConfig.latestPosts) return;

    const blogs = window.blogConfig.latestPosts;
    let loadedCount = 0;

    const escapeHtml = (text) => String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

    // URL比較用の正規化: ホスト名（www.除去）＋パス名のみ。
    // ?m=1・utm等のクエリ、ハッシュ、http/https、www有無の差を吸収する。
    const normalizeUrl = (href) => {
        try {
            const u = new URL(href, window.location.href);
            let path = u.pathname;
            try { path = decodeURIComponent(path); } catch (e) { /* そのまま使う */ }
            return u.hostname.replace(/^www\./, "") + path.replace(/\/$/, "");
        } catch (e) {
            return href;
        }
    };
    const currentUrl = normalizeUrl(window.location.href);

    blogs.forEach((blog, index) => {
        const callbackName = `latestPostCallback_${index}`;

        window[callbackName] = function (data) {
            const entries = (data.feed && data.feed.entry) || [];
            if (entries.length > 0) {
                // 表示中記事自身が最新記事の場合は次点を表示する。
                // 全て一致／1件しか無い場合は先頭にフォールバック。
                const entry = entries.find(e => {
                    const l = (e.link || []).find(x => x.rel === "alternate");
                    return l && normalizeUrl(l.href) !== currentUrl;
                }) || entries[0];
                const link = (entry.link || []).find(l => l.rel === "alternate");
                const postUrl = link ? link.href : "";
                const title = entry.title && entry.title.$t ? entry.title.$t : postUrl;

                const target = document.getElementById(blog.id);
                if (target) {
                    target.innerHTML = `<div class="ton3-card" data-url="${escapeHtml(postUrl)}"><a href="${escapeHtml(postUrl)}">${escapeHtml(title)}</a></div>`;
                }
            }

            loadedCount++;

            // 全ブログの JSONP が完了したら ton3card.js を実行
            if (loadedCount === blogs.length) {
                const ton3 = document.createElement("script");
                ton3.src = "https://ton3card.tonpukusan.workers.dev/ton3card.js";
                document.body.appendChild(ton3);
            }
        };

        // 自己除外のため最新2件を取得する（テーマ側 config はそのまま）
        const feedUrl = /max-results=\d+/.test(blog.feed)
            ? blog.feed.replace(/max-results=\d+/, "max-results=2")
            : `${blog.feed}&max-results=2`;

        const script = document.createElement("script");
        script.src = `${feedUrl}&callback=${callbackName}`;
        document.body.appendChild(script);
    });
});
