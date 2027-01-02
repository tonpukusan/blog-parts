#!/usr/bin/env python3
"""blog-parts 商品JSON（products/*.json）と aliases.json の検証。

使い方:
    python tools/validate_products.py [リポジトリルート] [--strict] [--max-examples N]

終了コード:
    0: エラーなし（警告のみの場合も 0。--strict 指定時は警告でも 1）
    1: エラーあり（または --strict で警告あり）

Python標準ライブラリのみ使用。
"""
import argparse
import json
import re
import sys
import unicodedata
from datetime import date, timedelta
from collections import Counter, defaultdict
from pathlib import Path

# 現行データ（2026-12-21 時点）から抽出した分類集合。
# 新しい category を追加する場合はここにも追加すること。
CATEGORIES = {
    "electronics",
    "fashion-bag-accessory",
    "fashion-belt",
    "fashion-clothing",
    "fashion-shoes",
    "fishing-gear",
    "fishing-hook-rig",
    "fishing-line",
    "fishing-lure",
    "fishing-reel",
    "fishing-rod",
    "fishing-wear",
    "home-daily",
}

BTN_STYLES = {"__one", "__two", "__three", "__four", "__five"}
MALL_URL_KEYS = ("aUrl", "yUrl", "rUrl")

INVALID_URL_VALUES = {"nan", "null", "undefined", "none", "imageurl"}
IMAGE_EXT_RE = re.compile(r"\.(?:jpe?g|png|gif|webp|bmp|svg)(?:[?#].*)?$", re.I)
# アフィリエイト変換済みURLの痕跡（source URL のみを保存する規約違反）
AFFILIATE_RE = re.compile(
    r"(?:[?&]tag=|a8mat|vc_url|hb\.afl\.rakuten\.co\.jp"
    r"|ck\.jp\.ap\.valuecommerce\.com|af\.moshimo\.com|px\.a8\.net"
    # ショートリンクは生URL欄（aUrl/yUrl/rUrl）に入れてはいけない
    # （専用フィールド aShortUrl 等に保管する。2027-01-02 設計決定7）
    r"|https?://(?:link\.amazon|a\.r10\.to|yahoo\.jp)/)",
    re.I,
)
# ショートリンク拡張（2027-01-02）: モール別 (URLキー, 発行日キー, 照合キー, 許可ホスト)
SHORTLINK_FIELDS = (
    ("aShortUrl", "aShortIssuedAt", "aShortSourceAsin", "link.amazon"),
    ("rShortUrl", "rShortIssuedAt", "rShortSourceUrl", "a.r10.to"),
    ("yShortUrl", "yShortIssuedAt", "yShortSourceUrl", "yahoo.jp"),
)
DATE_RE = re.compile(r"^(\d{4})-(\d{2})-(\d{2})$")
ASIN_RE = re.compile(r"^[A-Z0-9]{10}$")
JAN_RE = re.compile(r"^\d{13}$")


class Report:
    def __init__(self):
        self.errors = []
        self.warnings = []

    def error(self, code, message):
        self.errors.append((code, message))

    def warn(self, code, message):
        self.warnings.append((code, message))


def jan_check_digit_ok(jan):
    digits = [int(c) for c in jan]
    total = sum(d * (1 if i % 2 == 0 else 3) for i, d in enumerate(digits[:12]))
    return (10 - total % 10) % 10 == digits[12]


def is_valid_http_url(value):
    # 空白・日本語を含む検索URL（楽天等）はブラウザがエンコードして開けるため有効扱い。
    # ただし警告 url-encoding として別途報告する。
    return isinstance(value, str) and re.match(r"^https?://[^\s/]+(?:/.*)?$", value.strip(), re.S) is not None


def needs_encoding(value):
    return any(ord(c) > 127 or c == " " for c in value)


def normalize_title(title):
    text = unicodedata.normalize("NFKC", title).lower()
    return re.sub(r"[\s\-_・/()（）\[\]【】.,、。:：;；'\"’‘“”]+", "", text)


def normalize_filename(name):
    stem = name[:-5] if name.endswith(".json") else name
    return re.sub(r"[-_]+", "", stem.lower())


def validate_product(path, data, report):
    name = path.name
    if not isinstance(data, dict):
        report.error("schema", f"{name}: JSONオブジェクトではない")
        return

    title = data.get("title")
    if not isinstance(title, str) or not title.strip():
        report.error("title", f"{name}: title が無い/空")
    elif "\ufffd" in title:
        report.error("mojibake", f"{name}: title に置換文字(U+FFFD): {title!r}")

    desc = data.get("desc")
    if desc is not None and not isinstance(desc, str):
        report.error("schema", f"{name}: desc が文字列ではない")
    elif isinstance(desc, str) and "\ufffd" in desc:
        report.error("mojibake", f"{name}: desc に置換文字(U+FFFD)")

    valid_mall_urls = 0
    for key in MALL_URL_KEYS:
        value = data.get(key)
        if value is None or (isinstance(value, str) and not value.strip()):
            continue
        if not isinstance(value, str):
            report.error("url", f"{name}: {key} が文字列ではない: {value!r}")
            continue
        v = value.strip()
        if v.lower() in INVALID_URL_VALUES:
            report.error("url", f"{name}: {key} が不正値: {v!r}")
            continue
        if not is_valid_http_url(v):
            report.error("url", f"{name}: {key} が有効なhttp(s) URLではない: {v!r}")
            continue
        valid_mall_urls += 1
        if needs_encoding(v):
            report.warn("url-encoding", f"{name}: {key} に空白/日本語を含む（要URLエンコード）: {v}")
        if IMAGE_EXT_RE.search(v):
            report.error("url-image", f"{name}: {key} が画像URLになっている: {v}")
        if AFFILIATE_RE.search(v):
            report.error("url-affiliate", f"{name}: {key} にアフィリエイト変換済みURLが混入: {v}")
    if valid_mall_urls == 0:
        report.error("url", f"{name}: aUrl/yUrl/rUrl のいずれも有効なURLではない")

    btn = data.get("btnStyle")
    if btn not in BTN_STYLES:
        report.error("btnStyle", f"{name}: btnStyle が不正: {btn!r}（__one〜__five）")

    img_width = data.get("imgWidth")
    if isinstance(img_width, bool) or not isinstance(img_width, (int, float)):
        if isinstance(img_width, str) and img_width.strip().isdigit():
            report.warn("imgWidth", f"{name}: imgWidth が文字列: {img_width!r}")
        else:
            report.error("imgWidth", f"{name}: imgWidth が数値ではない: {img_width!r}")

    category = data.get("category")
    if category not in CATEGORIES:
        report.error("category", f"{name}: category が既存分類に無い: {category!r}")

    jans = data.get("jans")
    if jans is not None:
        if not isinstance(jans, list):
            report.error("jans", f"{name}: jans が配列ではない")
        else:
            seen = set()
            for jan in jans:
                if isinstance(jan, str) and re.match(r"^\d{12}$", jan):
                    # 海外製品のUPC-A（12桁）は正当な場合があるため警告
                    report.warn("jans-upc", f"{name}: 12桁コード（UPC-Aの可能性）: {jan}")
                elif not isinstance(jan, str) or not JAN_RE.match(jan):
                    report.error("jans", f"{name}: JANが13桁数字ではない: {jan!r}")
                elif not jan_check_digit_ok(jan):
                    report.error("jans", f"{name}: JANチェックデジット不一致: {jan}")
                if jan in seen:
                    report.warn("jans", f"{name}: JANがファイル内で重複: {jan}")
                seen.add(jan)

    asins = data.get("asins")
    if asins is not None:
        if not isinstance(asins, list):
            report.error("asins", f"{name}: asins が配列ではない")
        else:
            seen = set()
            for asin in asins:
                if not isinstance(asin, str) or not ASIN_RE.match(asin):
                    report.error("asins", f"{name}: ASIN形式不正: {asin!r}")
                if asin in seen:
                    report.warn("asins", f"{name}: ASINがファイル内で重複: {asin}")
                seen.add(asin)

    status = data.get("status")
    if status is not None and status != "ai-draft":
        report.error("status", f"{name}: status は ai-draft のみ許容: {status!r}")

    needs_review = data.get("needsReview")
    if needs_review is not None and not isinstance(needs_review, list):
        report.error("needsReview", f"{name}: needsReview が配列ではない")
    if status == "ai-draft" and not needs_review:
        report.warn("needsReview", f"{name}: ai-draft だが needsReview が無い/空")

    tags = data.get("tags")
    if tags is not None and not isinstance(tags, list):
        report.error("tags", f"{name}: tags が配列ではない")

    img_url = data.get("imgUrl")
    if img_url is not None and not isinstance(img_url, str):
        report.error("imgUrl", f"{name}: imgUrl が文字列ではない")
    elif isinstance(img_url, str) and img_url.strip():
        if img_url.strip().lower() in INVALID_URL_VALUES or not is_valid_http_url(img_url):
            report.error("imgUrl", f"{name}: imgUrl が有効なhttp(s) URLではない: {img_url!r}")

    validate_shortlinks(name, data, report)



def validate_shortlinks(name, data, report):
    """ショートリンク任意フィールドの検証（2027-01-02 設計）。"""
    today = date.today()
    for url_key, issued_key, source_key, host in SHORTLINK_FIELDS:
        value = data.get(url_key)
        issued = data.get(issued_key)
        source = data.get(source_key)
        has_url = isinstance(value, str) and bool(value.strip())
        if value is not None and not has_url:
            report.error("shortlink", f"{name}: {url_key} が空/文字列ではない: {value!r}（空ならキー自体を省略）")
            continue
        if not has_url:
            if issued is not None or source is not None:
                report.warn("shortlink", f"{name}: {url_key} が無いのに {issued_key}/{source_key} が残っている")
            continue
        v = value.strip()
        if not re.match(rf"^https://{re.escape(host)}/[^\s/]+/?$", v):
            report.error("shortlink", f"{name}: {url_key} は https://{host}/ 形式のみ許容: {v}")
        # 発行日: 必須・YYYY-MM-DD・未来日付エラー
        issued_date = None
        if not isinstance(issued, str) or not DATE_RE.match(issued.strip()):
            report.error("shortlink", f"{name}: {url_key} がある場合は {issued_key}（YYYY-MM-DD）が必須: {issued!r}")
        else:
            try:
                y, m, d = (int(x) for x in DATE_RE.match(issued.strip()).groups())
                issued_date = date(y, m, d)
            except ValueError:
                report.error("shortlink", f"{name}: {issued_key} が実在しない日付: {issued!r}")
            else:
                if issued_date > today:
                    report.error("shortlink", f"{name}: {issued_key} が未来日付: {issued}")
        # 照合用: 必須
        if not isinstance(source, str) or not source.strip():
            report.error("shortlink", f"{name}: {url_key} がある場合は {source_key}（発行時点の控え）が必須")
        elif url_key == "aShortUrl":
            asins = data.get("asins") or []
            if source.strip() not in asins:
                report.warn("shortlink-stale",
                            f"{name}: aShortSourceAsin {source.strip()} が現在の asins に無い（要再確認）")
        # 楽天: 発行後10年でアフィリエイト機能を失う
        if url_key == "rShortUrl" and issued_date is not None:
            try:
                expiry = issued_date.replace(year=issued_date.year + 10)
            except ValueError:  # 2/29発行
                expiry = issued_date.replace(year=issued_date.year + 10, day=28)
            if today > expiry:
                report.warn("shortlink-expired", f"{name}: rShortUrl は発行から10年超（期限 {expiry}、成果対象外）")
            elif expiry - today < timedelta(days=365):
                report.warn("shortlink-expiring", f"{name}: rShortUrl の10年期限が1年未満（期限 {expiry}）")

def validate_duplicates(products, report):
    jan_files = defaultdict(list)
    asin_files = defaultdict(list)
    title_files = defaultdict(list)
    filename_files = defaultdict(list)
    shortlink_files = defaultdict(list)

    for name, data in products.items():
        if isinstance(data, dict):
            for jan in data.get("jans") or []:
                if isinstance(jan, str):
                    jan_files[jan].append(name)
            for asin in data.get("asins") or []:
                if isinstance(asin, str):
                    asin_files[asin].append(name)
            for url_key, _, _, _ in SHORTLINK_FIELDS:
                v = data.get(url_key)
                if isinstance(v, str) and v.strip():
                    shortlink_files[v.strip()].append(name)
            title = data.get("title")
            if isinstance(title, str) and title.strip():
                title_files[normalize_title(title)].append(name)
        filename_files[normalize_filename(name)].append(name)

    for jan, files in sorted(jan_files.items()):
        if len(files) > 1:
            report.warn("dup-jan", f"JAN {jan} が複数ファイルに存在: {', '.join(sorted(files))}")
    for asin, files in sorted(asin_files.items()):
        if len(files) > 1:
            report.warn("dup-asin", f"ASIN {asin} が複数ファイルに存在: {', '.join(sorted(files))}")
    for norm, files in sorted(title_files.items()):
        if len(files) > 1:
            report.warn("dup-title", f"タイトル正規化一致（重複候補）: {', '.join(sorted(files))}")
    for link, files in sorted(shortlink_files.items()):
        if len(files) > 1:
            report.warn("dup-shortlink", f"ショートリンク {link} が複数ファイルに存在（貼り間違い候補）: {', '.join(sorted(files))}")
    for norm, files in sorted(filename_files.items()):
        if len(files) > 1:
            report.warn("dup-filename", f"ファイル名正規化一致（重複候補）: {', '.join(sorted(files))}")


def validate_aliases(root, product_files, report):
    path = root / "aliases.json"
    if not path.exists():
        report.warn("aliases", "aliases.json が無い")
        return 0
    try:
        aliases = json.loads(path.read_text(encoding="utf-8"))
    except Exception as e:
        report.error("aliases", f"aliases.json がJSONとして読めない: {e}")
        return 0
    if not isinstance(aliases, dict):
        report.error("aliases", "aliases.json がオブジェクトではない")
        return 0

    count = 0
    for old, new in sorted(aliases.items()):
        if old.startswith("_"):
            continue
        count += 1
        if old == new:
            report.error("aliases", f"自己参照: {old} -> {new}")
        if old in product_files:
            report.error("aliases", f"旧名ファイルが残っている: {old}（-> {new}）")
        if new not in product_files:
            report.error("aliases", f"対応先が実在しない: {old} -> {new}")
        if new in aliases and not str(new).startswith("_"):
            report.warn("aliases", f"エイリアスの連鎖: {old} -> {new} -> {aliases[new]}")
    return count


def print_section(title, items, max_examples):
    if not items:
        return
    print(f"\n== {title} ({len(items)}件) ==")
    by_code = Counter(code for code, _ in items)
    for code, n in sorted(by_code.items()):
        print(f"  [{code}] {n}件")
    shown = items if max_examples == 0 else items[:max_examples]
    for code, message in shown:
        print(f"  [{code}] {message}")
    if len(items) > len(shown):
        print(f"  ... 他 {len(items) - len(shown)}件（--max-examples 0 で全件表示）")


def main(argv=None):
    parser = argparse.ArgumentParser(description="blog-parts 商品JSON検証")
    parser.add_argument("root", nargs="?", default=None,
                        help="リポジトリルート（省略時はスクリプトの2つ上、無ければカレント）")
    parser.add_argument("--strict", action="store_true", help="警告でも終了コード1にする")
    parser.add_argument("--max-examples", type=int, default=50,
                        help="各区分の表示上限（0=全件）")
    args = parser.parse_args(argv)

    if args.root:
        root = Path(args.root)
    else:
        script_root = Path(__file__).resolve().parent.parent
        root = script_root if (script_root / "products").is_dir() else Path.cwd()

    products_dir = root / "products"
    if not products_dir.is_dir():
        print(f"products/ が見つからない: {products_dir}", file=sys.stderr)
        return 1

    report = Report()
    products = {}
    for path in sorted(products_dir.glob("*.json")):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except Exception as e:
            report.error("json", f"{path.name}: JSONとして読めない: {e}")
            continue
        products[path.name] = data
        validate_product(path, data, report)

    validate_duplicates(products, report)
    alias_count = validate_aliases(root, set(products), report)

    print(f"対象: products/*.json {len(products)}件 / aliases {alias_count}件")
    print_section("エラー", report.errors, args.max_examples)
    print_section("警告", report.warnings, args.max_examples)
    print(f"\nサマリ: エラー {len(report.errors)}件 / 警告 {len(report.warnings)}件")

    if report.errors or (args.strict and report.warnings):
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
