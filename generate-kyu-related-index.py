#!/usr/bin/env python3
"""kyu-related-index.json 生成（手動運用、2026-12-30）。

スモール／続の公開フィードから、公開情報のみ
（title/url/blog/published/labels）でインデックスを作る。
impressions/location/postId/本文は含めない。
使い方: python3 generate-kyu-related-index.py > kyu-related-index.json
"""
import datetime
import json
import urllib.request

BLOGS = [("tsuzuki", "https://tonpuku3fishing.blogspot.com"),
         ("small", "https://www.small-fishing.com")]
ALLOWED = {"title", "url", "blog", "published", "labels"}


def fetch(base):
    out, seen, start = [], set(), 1
    while True:
        url = (f"{base}/feeds/posts/summary?alt=json"
               f"&max-results=150&start-index={start}")
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        feed = json.load(urllib.request.urlopen(req))["feed"]
        total = int(feed["openSearch$totalResults"]["$t"])
        entries = feed.get("entry", [])
        if not entries:
            break
        for e in entries:
            link = [l["href"] for l in e["link"] if l["rel"] == "alternate"][0]
            if link in seen:
                continue
            seen.add(link)
            out.append({
                "title": e["title"]["$t"], "url": link,
                "published": e["published"]["$t"][:10],
                "labels": [c["term"] for c in e.get("category", [])],
            })
        if len(seen) >= total:
            break
        start += len(entries)
    return out


def main():
    articles = []
    for name, base in BLOGS:
        for a in fetch(base):
            a["blog"] = name
            if "t_特価情報" in a["labels"] or "ダイジェスト" in a["title"]:
                continue
            assert set(a) <= ALLOWED
            articles.append(a)
    now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9)))
    print(json.dumps(
        {"generatedAt": now.isoformat(timespec="seconds"),
         "articles": articles},
        ensure_ascii=False, separators=(",", ":")))


if __name__ == "__main__":
    main()
