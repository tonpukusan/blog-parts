# blog-parts

スモールフィッシング / 続・スモールフィッシング / 旧・スモールフィッシングで共通利用する部品置き場。
GitHub Pages（`https://tonpukusan.github.io/blog-parts/`）と jsDelivr 経由で各ブログのテーマ・固定ページから読み込まれる。

## 主な部品

- `common.js` / `common.css` … 商品JSONカード描画、アフィリエイト変換関数、共通スタイル
- `products/*.json` … 商品パーツ（1商品1ファイル。生URLのみ保管し、変換は表示時）
- `promo-card.js` / `cards/*.json` … プロモカード
- `miturin-recent.js` / `miturin-recent.json` … 「直近の偵察内容」リスト（#密林偵察 #楽天偵察 #Yahoo偵察）
- `related.js` / `toc.js` / `latest-posts.js` … 関連記事・目次・最新記事
- `kyu-*.js` … 旧ブログ専用部品（流入バナー、関連カード等）

## 設計書

- [アフィリエイトリンク変換の設計指針](docs/affiliate-link-conversion-design.md)
  生URL保管・表示時変換の原則、Amazon／楽天／Yahoo!ショートリンクの扱い、偵察リストの `kind` 分類、3ブログテーマ側の読込構成、既知の残リスクをまとめたもの。リンク変換まわりを変更する前に必読。
