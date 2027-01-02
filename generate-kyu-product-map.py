#!/usr/bin/env python3
"""kyu-product-map.json 生成（手動運用）。

旧・スモールフィッシングの公開フィード（title / labels / URL のみ使用）と
products/*.json を照合し、記事URL -> 商品ファイル名 の対応表を作る。
kyu-product-card.js がこの対応表を読み、マッチした記事にだけ商品カードを出す。

採用条件（誤マッチ＝別商品への購入誘導になるため厳しめ）:
  - モデル名トークン（商品タイトル由来）が記事タイトル／ラベルに一致すること（必須）
  - メーカー／カテゴリ／魚種のいずれか1つ以上の裏付けがあること
  - 合計スコア60以上（モデル50 + メーカー20 / カテゴリ15 / 魚種10、
    モデル一致が複数あれば最大+20。弱いトークン単独は40点扱い）
  - status: "ai-draft" の商品は除外
  - セール／ダイジェスト記事（複数商品を列挙する記事）は対象外
同点時は imgUrl あり・3モールURLが揃う・updatedAt が新しい順を優先する。

使い方:
  python3 generate-kyu-product-map.py            # kyu-product-map.json を書き出す
  python3 generate-kyu-product-map.py --report   # マッチ統計とサンプルも表示
Python標準ライブラリのみ使用。アフィリエイトリンクは取得・展開しない。
"""
import argparse
import datetime
import json
import re
import sys
import unicodedata
import urllib.request
from pathlib import Path

FEED_BASE = "https://fishingtonpuku.blogspot.com/feeds/posts/default"

# kyu-related-cards.js のファセット辞書を踏襲（メーカーは英語表記・ファイル名
# スラッグも同じ正規名に寄せる）。
MAKERS = {
    "シマノ": "shimano", "shimano": "shimano",
    "ダイワ": "daiwa", "daiwa": "daiwa",
    "アイマ": "ima", "ima": "ima",
    "ロンジン": "longin", "longin": "longin",
    "duo": "duo", "デュオ": "duo",
    "バスデイ": "bassday", "bassday": "bassday",
    "アピア": "apia", "apia": "apia",
    "duel": "duel", "デュエル": "duel",
    "ヤマガブランクス": "yamaga", "ヤマガ": "yamaga", "yamaga": "yamaga",
    "リップルフィッシャー": "ripplefisher", "ripplefisher": "ripplefisher",
    "がまかつ": "gamakatsu", "gamakatsu": "gamakatsu",
    "メガバス": "megabass", "megabass": "megabass",
    "ジャクソン": "jackson", "jackson": "jackson",
    "タックルハウス": "tacklehouse", "tacklehouse": "tacklehouse",
    "エコギア": "ecogear", "ecogear": "ecogear",
    "バリバス": "varivas", "varivas": "varivas",
    "東レ": "toray", "toray": "toray",
    "ygk": "ygk", "よつあみ": "ygk",
    "サンライン": "sunline", "sunline": "sunline",
    "クレハ": "kureha", "kureha": "kureha",
    "パズデザイン": "pazdesign", "pazdesign": "pazdesign",
    "rbb": "rbb", "リバレイ": "rbb", "rivalley": "rbb",
    "マズメ": "mazume", "mazume": "mazume",
    "第一精工": "daiichiseiko", "daiichiseiko": "daiichiseiko",
    "ハピソン": "hapyson", "hapyson": "hapyson",
    "ゼクサス": "zexus", "zexus": "zexus",
    "ポジドライブガレージ": "pozidrivegarage",
    "pozidrivegarage": "pozidrivegarage",
    "邪道": "jado", "jado": "jado", "valleyhill": "jado",
    "ブルーブルー": "blueblue", "blueblue": "blueblue",
    "エバーグリーン": "evergreen", "evergreen": "evergreen",
    "ジップベイツ": "zipbaits", "zipbaits": "zipbaits",
    "コアマン": "coreman", "coreman": "coreman",
    "ジャッカル": "jackall", "jackall": "jackall",
    "スミス": "smith", "smith": "smith",
    "サーティーフォー": "34", "ティクト": "tict", "tict": "tict",
    "ゴーセン": "gosen", "gosen": "gosen",
    "ユニチカ": "unitika", "unitika": "unitika",
    "プロックス": "prox", "prox": "prox",
    "夢屋": "yumeya", "yumeya": "yumeya",
    "メジャークラフト": "majorcraft", "majorcraft": "majorcraft",
    "テイルウォーク": "tailwalk", "tailwalk": "tailwalk",
    "アブガルシア": "abugarcia", "abugarcia": "abugarcia",
    "がま磯": "gamakatsu",
    "マリア": "maria", "maria": "maria",
    "エクリプス": "eclipse", "eclipse": "eclipse",
    "ソルテック": "soltec", "ヤマトヨテグス": "yamatoyo",
    "ヤマトヨ": "yamatoyo", "ベルモント": "belmont", "belmont": "belmont",
    "フリーノット": "freeknot", "freeknot": "freeknot",
    "アルカジックジャパン": "arukazik", "オリムピック": "olympic",
    "olympic": "olympic", "スタジオオーシャンマーク": "studiooceanmark",
    "studiooceanmark": "studiooceanmark", "リーニア": "linha",
    "linha": "linha", "土肥富": "dohitomi", "ゴールデンミーン": "goldenmean",
    "bouz": "bouz", "dress": "dress", "aniary": "aniary",
    "breaden": "breaden", "ヘインズ": "hanes", "hanes": "hanes",
    "lenovo": "lenovo", "ugreen": "ugreen", "acebeam": "acebeam",
    "heighten": "heighten", "thrunite": "thrunite", "tumi": "tumi",
    "hamilton": "hamilton", "gransasso": "gransasso",
    "カイエン": "kaien", "パタゴニア": "patagonia",
    "patagonia": "patagonia", "バレーヒル": "jado", "明邦": "meiho",
    "meiho": "meiho", "マイクロソフト": "microsoft",
    "microsoft": "microsoft", "カツイチ": "katsuichi",
    "katsuichi": "katsuichi", "デコイ": "katsuichi", "decoy": "katsuichi", "オーナー": "owner", "カルティバ": "owner",
    "cultiva": "owner", "vanfook": "vanfook", "マルト": "maruto",
    "ラパラ": "rapala", "rapala": "rapala", "アクティブ": "active",
    "active": "active", "リトルプレゼンツ": "littlepresents",
}
FISH = {
    "シーバス": "seabass", "メバリング": "mebaru", "メバル": "mebaru",
    "アジング": "aji", "アジ": "aji", "チヌ": "chinu", "チニング": "chinu",
    "エギング": "egi", "アオリイカ": "egi", "ヒラメ": "hirame",
    "マゴチ": "magochi", "青物": "aomono", "ショアジギ": "aomono",
    "ブラックバス": "bass", "バス釣り": "bass", "トラウト": "trout",
    "タチウオ": "tachiuo", "カサゴ": "kasago", "ロックフィッシュ": "rockfish",
}
# 商品カテゴリ -> 記事側で裏付けになる語
CATEGORY_KEYWORDS = {
    "fishing-rod": ["ロッド", "竿", "rod"],
    "fishing-reel": ["リール", "reel", "スプール"],
    "fishing-lure": ["ルアー", "ミノー", "シンペン", "シンキングペンシル",
                     "バイブレーション", "ジグヘッド", "ワーム", "メタルジグ",
                     "ポッパー", "ペンシルベイト", "トップウォーター", "プラグ"],
    "fishing-line": ["ライン", "peライン", "フロロ", "ナイロン", "リーダー"],
    "fishing-hook-rig": ["ジグヘッド", "フック", "針", "ワーム", "仕掛け", "スナップ"],
    "fishing-gear": ["装備品", "タックル", "小物", "グッズ", "用品"],
    "fishing-wear": ["ウェーダー", "ジャケット", "レイン", "ウェア", "装備品",
                     "ベスト", "グローブ", "キャップ"],
    "electronics": ["ライト", "ヘッドライト", "電池", "充電", "電子"],
    "fashion-bag-accessory": ["バッグ", "ケース", "ポーチ"],
    "fashion-clothing": ["ジャケット", "シャツ", "パンツ", "ウェア", "服"],
    "fashion-shoes": ["シューズ", "靴", "ブーツ", "長靴"],
    "fashion-belt": ["ベルト"],
    "home-daily": ["日用品", "生活", "雑貨"],
}
# モデル名トークンにしない一般語（kyu-related-cards.js の STOP を拡張）
STOP = {
    "インプレ", "インプレッション", "ルアー", "シリーズ", "モデル", "タックル",
    "について", "レビュー", "使い方", "評価", "装備品", "フィッシング",
    "スモール", "カスタム", "スペシャル", "リミテッド", "エディション",
    "プロトタイプ", "ニューモデル", "シーズン", "パターン", "ゲーム", "エリア",
    "サイズ", "カラー", "タイプ", "システム", "テクノロジー", "コンセプト",
    "バージョン", "ラインアップ", "ラインナップ", "アイテム", "カスタマイズ",
    "チェック", "ポイント", "トラブル", "リリース", "ルアーフィッシング",
    "シーバスフィッシング", "ウェーディング", "オカッパリ", "ショアジギ",
    "ライトゲーム", "アジング", "メバリング", "チニング", "エギング", "レイン",
    "ロッド", "リール", "ライン", "スプール", "ハンドル", "ノブ", "ベアリング",
    "ドラグ", "ギア", "ボディ", "フレーム", "ガイド", "グリップ", "ブランクス",
    "ミノー", "シンペン", "シンキングペンシル", "バイブレーション", "ジグヘッド",
    "ワーム", "メタルジグ", "ポッパー", "ペンシルベイト", "トップウォーター",
    "プラグ", "フローティング", "シンキング", "サスペンド", "ジョイント",
    "ウェーダー", "ジャケット", "ベスト", "バッグ", "ケース", "ポーチ",
    "ライト", "ヘッドライト", "グローブ", "キャップ", "シューズ", "ブーツ",
    "シャツ", "パンツ", "ソックス", "ベルト", "ホルダー", "プライヤー",
    "フィッシュグリップ", "クーラー", "タモ", "ランディングネット",
    "ブラック", "ホワイト", "シルバー", "ゴールド", "レッド", "ブルー",
    "グリーン", "ピンク", "イエロー", "オレンジ", "パープル", "ブラウン",
    "グレー", "チャート", "クリア", "パール", "グロー", "ケイムラ", "ラメ",
    "ホログラム", "イワシ", "アジ", "サバ", "コノシロ", "ボラ", "アユ",
    "シーバス", "メバル", "チヌ", "ヒラメ", "マゴチ", "タチウオ", "カサゴ",
    "スピニング", "ベイト", "ベイトキャスティング", "オフショア", "ショア",
    "サーフ", "磯", "堤防", "河口", "港湾", "ボート", "カヤック",
    "プロ", "ライト", "ヘビー", "ミディアム", "ウルトラライト", "エクストラ",
    "スーパー", "ハイパー", "マックス", "プラス", "ネオ", "エア", "コア",
    "テクノロジー", "デザイン", "コンセプト", "スタイル", "フォーム",
    "セール", "特価", "お買い得", "おすすめ", "人気", "最新", "新型", "新作",
    "各種", "セット", "単品", "交換用", "純正", "専用", "対応", "限定",
    "はかり", "デジタル", "充電", "電池", "防水", "防寒", "速乾",
    "釣り", "釣具", "海釣り", "船釣り", "投げ釣り", "穴釣り", "堤防釣り",
    "商品", "製品", "用品", "グッズ", "小物", "雑貨", "日用品",
    "the", "for", "and", "with", "new", "pro", "custom", "limited",
    "special", "edition", "model", "series", "type", "light", "game",
    "area", "size", "color", "system", "concept", "version", "next",
    "stage", "fishing", "lure", "rod", "reel", "line", "jig", "minnow",
    "stream", "river", "ocean", "surf", "shore", "head", "grip",
    "holder", "case", "bag", "belt", "support", "digital", "scale",
    "black", "white", "silver", "gold", "red", "blue", "green", "pink",
    "clear", "pearl", "glow", "size", "free", "pack", "set", "ver",
    "spinning", "bait", "casting", "offshore", "salt", "fresh",
    "carbon", "titanium", "stainless", "waterproof", "charge",
    "usb", "led", "mini", "compact", "slim", "wide", "long", "short",
    "high", "low", "super", "hyper", "max", "plus", "neo", "air",
    "core", "design", "style", "form", "power", "speed", "slow",
    "fast", "deep", "shallow", "sinking", "floating", "joint",
    # 一般名詞・形容詞（モデル名ではない）
    "メンズ", "レディース", "フリー", "マイクロ", "モバイル", "ポケット",
    "フック", "スナップ", "スイベル", "レインウェア", "ソリッド",
    "リップレス", "ショックリーダー", "スピニングリール", "ハンドルノブ",
    "ドラグノブ", "エイガード", "ガード", "アジングライト", "スリム",
    "シャロー", "スタンド", "リペア", "シート", "ウェア", "ハット",
    "グローブ", "リールスタンド", "ラインローラー", "ケーブル",
    "nano", "generic", "spool", "wader", "stand", "blanks", "pouch",
    "glove", "tote", "repair", "works", "knob", "rubber", "handle",
    "snap", "drag", "jacket", "boots", "wood", "single", "tackle",
    "vest", "shield", "insect", "aluminum", "aluminium", "world",
    "xefo", "presents", "little", "cable", "shockleader",
    "カット", "スタッフ", "シングルフック", "トリプルフック",
    "ストッキング", "windows", "ワイヤレス", "フックケース", "knot",
}
# セール／ダイジェスト記事は複数商品を列挙するため対象外
EXCLUDE_LABELS = {"密林偵察", "Amazonセール情報", "釣具屋偵察", "楽天偵察",
                  "Yahoo偵察", "セール情報"}


def normalize(text):
    return unicodedata.normalize("NFKC", str(text or "")).lower()


def compact(text):
    """空白・記号を落とした照合用文字列（BCR-56 と BCR56 を同一視する）。"""
    return re.sub(r"[^0-9a-zぁ-んァ-ヶー一-龥]", "", normalize(text))


def facet_hits(dictionary, text):
    """辞書の語が text に含まれる正規名の集合。短い英字は単語境界を見る。"""
    norm = normalize(text)
    hits = set()
    for key, canonical in dictionary.items():
        k = normalize(key)
        if re.fullmatch(r"[a-z0-9]{2,4}", k):
            if re.search(r"(?<![a-z0-9])" + re.escape(k) + r"(?![a-z0-9])", norm):
                hits.add(canonical)
        elif k in norm:
            hits.add(canonical)
    return hits


def model_tokens(title, filename):
    """商品タイトル（とファイル名）からモデル名トークンを抽出する。

    戻り値: {compact済みトークン: 強いトークンか}
    強い = カタカナ3字以上／漢字2字以上／英字+数字の型番。
    弱い = 英単語・ひらがな（一般語の恐れがあるため単独では40点）。
    """
    tokens = {}

    def add(raw, strong):
        t = compact(raw)
        if len(t) < 3 or t in STOP or normalize(raw) in STOP:
            return
        if t in MAKERS or normalize(raw) in MAKERS:
            return
        if re.fullmatch(r"\d+", t):
            return
        tokens[t] = tokens.get(t, False) or strong

    norm = normalize(title)
    for m in re.findall(r"[ァ-ヶー]{3,}", norm):
        if "フィッシング" in m or "インプレ" in m:
            continue
        add(m, True)
    for m in re.findall(r"[一-龥]{2,}", norm):
        add(m, True)
    for m in re.findall(r"[ぁ-ん]{3,}", norm):
        add(m, False)
    for m in re.findall(r"[a-z][a-z0-9]*(?:-[a-z0-9]+)*", norm):
        c = compact(m)
        if any(ch.isdigit() for ch in c):
            # 型番（英字始まり＋数字）。H30 / BCR-56 / S68UL など。
            # C2000 のような番手コードは汎用なので弱いトークン扱い
            if len(c) >= 3:
                add(m, not re.fullmatch(r"c?\d{4}[a-z]{0,3}", c))
        elif len(c) >= 4:
            add(m, len(c) >= 7)
    for m in re.findall(r"\d+[a-z]+[a-z0-9]*", norm):
        # 数字始まりの型番（2500SHG等）。55F のようなサイズ表記は除く
        if len(compact(m)) >= 5:
            add(m, not re.fullmatch(r"\d{4}[a-z]{0,3}", compact(m)))
    # ファイル名スラッグの英単語（vanquish 等の英語モデル名を拾う）
    stem = Path(filename).stem
    for part in re.split(r"[_\-]", normalize(stem)):
        if re.fullmatch(r"[a-z]{4,}", part):
            add(part, len(part) >= 7)
        elif re.fullmatch(r"[a-z]+[0-9]+[a-z0-9]*", part) and len(part) >= 4:
            add(part, not re.fullmatch(r"c?\d{4}[a-z]{0,3}", part))
    return tokens


def first_word(title):
    m = re.findall(r"[ァ-ヶー]{3,}|[a-z]{3,}|[一-龥]{2,}", normalize(title))
    return compact(m[0]) if m else ""


def load_products(products_dir):
    raw = []
    for path in sorted(Path(products_dir).glob("*.json")):
        try:
            raw.append((path, json.loads(path.read_text(encoding="utf-8"))))
        except (OSError, ValueError):
            continue
    # タイトル先頭語が多数の商品で繰り返される場合はブランド名とみなす
    from collections import Counter
    first_counts = Counter(first_word(d.get("title") or "")
                           for _, d in raw if d.get("title"))
    products = []
    for path, data in raw:
        if data.get("status") == "ai-draft":
            continue
        title = str(data.get("title") or "").strip()
        mall_urls = [data.get(k) for k in ("aUrl", "yUrl", "rUrl")]
        mall_count = sum(1 for u in mall_urls
                         if isinstance(u, str) and u.strip().startswith("http"))
        if not title or mall_count == 0:
            continue
        tags = [str(t) for t in data.get("tags") or []]
        products.append({
            "file": path.name,
            "title": title,
            "tokens": model_tokens(title, path.name),
            "makers": facet_hits(MAKERS, title + " " + path.stem.replace("_", " ")),
            "fish": facet_hits(FISH, title + " " + " ".join(tags) + " "
                               + str(data.get("desc") or "")[:200]),
            "category": data.get("category") or "",
            "tags": tags,
            "has_img": bool(str(data.get("imgUrl") or "").strip()),
            "mall_count": mall_count,
            "updated": str(data.get("updatedAt") or ""),
        })
    products = [p for p in products if p["tokens"]]
    for p in products:
        fw = first_word(p["title"])
        if fw and first_counts.get(fw, 0) >= 3:
            p["tokens"].pop(fw, None)
    # 多数の商品に現れるトークン（シリーズ名・一般語）は弱いトークンに落とす
    from collections import Counter as _Counter
    df = _Counter()
    for p in products:
        for t in p["tokens"]:
            df[t] += 1
    for p in products:
        for t in list(p["tokens"]):
            if df[t] >= 12:
                p["tokens"][t] = False
    return [p for p in products if p["tokens"]]


def fetch_articles():
    """旧ブログ公開フィードをページングして title/labels/URL を集める。"""
    articles, seen, start = [], set(), 1
    while True:
        url = f"{FEED_BASE}?alt=json&max-results=150&start-index={start}"
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=60) as res:
            feed = json.load(res)["feed"]
        total = int(feed["openSearch$totalResults"]["$t"])
        entries = feed.get("entry", [])
        if not entries:
            break
        for e in entries:
            links = [l["href"] for l in e.get("link", [])
                     if l.get("rel") == "alternate"]
            if not links or links[0] in seen:
                continue
            seen.add(links[0])
            articles.append({
                "title": e["title"]["$t"],
                "url": links[0],
                "labels": [c["term"] for c in e.get("category", [])],
            })
        if len(seen) >= total:
            break
        start += len(entries)
    return articles


def score(article, product):
    """(スコア, 一致トークン, 裏付け種別) を返す。条件未満はスコア0。"""
    text = article["title"] + " " + " ".join(article["labels"])
    hay = compact(text)
    matched = [(t, strong) for t, strong in product["tokens"].items()
               if t in hay]
    if not matched:
        return 0, [], []
    strong_matched = [t for t, strong in matched if strong]
    base = 50 if strong_matched else 40
    base += min(20, 10 * (len(matched) - 1))

    backing = []
    points = 0
    if product["makers"] & facet_hits(MAKERS, text):
        backing.append("maker")
        points += 20
    keywords = CATEGORY_KEYWORDS.get(product["category"], [])
    norm = normalize(text)
    if (any(normalize(k) in norm for k in keywords)
            or any(normalize(t) in norm for t in product["tags"] if len(t) >= 2)):
        backing.append("category")
        points += 15
    if product["fish"] & facet_hits(FISH, text):
        backing.append("fish")
        points += 10
    if not backing:
        return 0, [t for t, _ in matched], []
    # 弱いトークン（シリーズ名・番手等）だけの場合はメーカー裏付けを必須にする
    if not strong_matched and "maker" not in backing:
        return 0, [t for t, _ in matched], backing
    total = base + points
    if total < 60:
        return 0, [t for t, _ in matched], backing
    return total, [t for t, _ in matched], backing


def build_map(articles, products):
    mapping, details = {}, {}
    for article in articles:
        if EXCLUDE_LABELS & set(article["labels"]):
            continue
        if "ダイジェスト" in article["title"]:
            continue
        best = None
        for product in products:
            total, matched, backing = score(article, product)
            if not total:
                continue
            key = (total, product["has_img"], product["mall_count"],
                   product["updated"])
            if best is None or key > best[0] or (
                    key == best[0] and product["file"] < best[1]["file"]):
                best = (key, product, matched, backing)
        if best:
            mapping[article["url"]] = best[1]["file"]
            details[article["url"]] = {
                "article": article["title"], "product": best[1]["title"],
                "score": best[0][0], "tokens": best[2], "backing": best[3],
            }
    return mapping, details


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    here = Path(__file__).resolve().parent
    parser.add_argument("--products-dir", default=str(here / "products"))
    parser.add_argument("--output", default=str(here / "kyu-product-map.json"))
    parser.add_argument("--report", action="store_true",
                        help="マッチ統計とサンプルを表示する")
    args = parser.parse_args()

    products = load_products(args.products_dir)
    articles = fetch_articles()
    mapping, details = build_map(articles, products)

    now = datetime.datetime.now(
        datetime.timezone(datetime.timedelta(hours=9)))
    payload = {
        "generatedAt": now.isoformat(timespec="seconds"),
        "count": len(mapping),
        "articles": dict(sorted(mapping.items())),
    }
    Path(args.output).write_text(
        json.dumps(payload, ensure_ascii=False, indent=1) + "\n",
        encoding="utf-8")
    print(f"articles={len(articles)} products={len(products)} "
          f"matched={len(mapping)} -> {args.output}")
    if args.report:
        for url in sorted(details, key=lambda u: -details[u]["score"])[:30]:
            d = details[url]
            print(f"[{d['score']}] {d['article']}  =>  {d['product']} "
                  f"(tokens={','.join(d['tokens'])} "
                  f"backing={','.join(d['backing'])})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
