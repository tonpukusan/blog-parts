# アフィリエイトリンク変換の設計指針

最終検証: 2027-01-03（`common.js` / `promo-card.js` / `miturin-recent.js` / `miturin-recent.json` 実コードと、3ブログ最新テーマXMLを照合）

この文書は、他AI・将来の作業者が「ショートリンクを変換して壊さないか」「生URLをどこに書くべきか」を誤解しないための設計意図の記録である。コードを変更する場合は、まずこの指針に反しないか確認すること。

## 大原則

1. **保管データには原則として生URL（未変換URL）を書く。** アフィリエイト変換は表示時（描画時）に行う。
   - 商品JSON（`products/*.json` の `aUrl` / `yUrl` / `rUrl`）
   - プロモカードJSON（`cards/*.json` の `url`）
2. **例外は「発行済みショートリンク」である。** `link.amazon/...`、`yahoo.jp/...`、楽天の短縮・発行済みリンク（`hb.afl.rakuten.co.jp/...` 等）は、既にアフィリエイト計上が組み込まれた完成形なので、**展開も再変換もせず、そのまま出す**。展開すると自己クリック判定等のリスクがあるため、意図的に展開しない。
3. **変換はホスト／種別で判定し、対象外は素通しする。** 判定できないURLを無理に変換しない（誤変換より素通し／検索フォールバックを選ぶ）。

## 変換を担う場所（全体像）

| 場所 | 役割 |
|---|---|
| `common.js` の `generateAmazonAffiliateLink` | Amazon生URLへタグ付与（商品ページは `/dp/<ASIN>/?tag=...` に正規化、検索・一般URLは `tag` パラメータ付与） |
| `common.js` の `generateRakutenAffiliateUrl` | 楽天生URLを `hb.afl.rakuten.co.jp` 形式へラップ |
| `common.js` の商品カード描画 | `aUrl`→Amazon変換、`rUrl`→楽天ラップ、`yUrl`→そのまま（Yahoo!はLinkSwitch任せ） |
| `promo-card.js` の `convertCardUrl` | ホスト判定でAmazon／楽天だけ変換。Yahoo!・自ブログ・ショートリンクはそのまま |
| `miturin-recent.js` の `buttonFor` | 偵察リスト項目の `mall` と `kind` で出し分け（下表） |
| ValueCommerce LinkSwitch（`vcdal.js`、テーマ側で読込） | ページ内の広告主サイトへの直接リンク（主に `shopping.yahoo.co.jp`）を表示時に差し替え |
| ブログテーマXML（3ブログ） | 変換ロジック自体は持たない。上記スクリプトの読込と、プロモカード／偵察リストのマウント要素配置のみ |

## 偵察リスト（miturin-recent）の出し分け

データは `miturin-recent.json`（Threadsの #密林偵察 #楽天偵察 #Yahoo偵察 から生成）。各項目は `mall`（amazon / rakuten / yahoo）と `kind` を持つ。

- `kind: "plain"` … 生URLまたはASIN等へ正規化済み。表示時に変換してよい
- `kind: "direct_short"` … 発行済みショートリンク。そのまま出す（展開・再ラップ禁止）
- `kind: "original"` … 判定不能。原則として検索フォールバックに落とす

| mall | plain | direct_short 等（plain以外） | original / URL無し |
|---|---|---|---|
| amazon | ASINから `/dp/<ASIN>/` を組み立てタグ付与。URLがあればそのまま出す | `link.amazon/...` をそのまま出す | ASINがあればASIN経由、無ければAmazon検索へ |
| rakuten | `generateRakutenAffiliateUrl` でラップ | そのまま出す（展開・再ラップしない） | URLがあればそのまま、無ければ楽天検索へ |
| yahoo | `shopping.yahoo.co.jp` の生URLをそのまま置き、LinkSwitch変換に任せる | `yahoo.jp/...` をそのまま出す | Yahoo!検索へフォールバック |

検証時点の実データ（43件）でも、Amazonは plain=ASIN正規化／direct_short=`link.amazon`、Yahoo!は direct_short=`yahoo.jp`、楽天は plain=生URL、という形で上記どおり格納されていた。

## 商品カード・プロモカードでのショートリンク扱い

- 商品JSONの `aUrl` に `link.amazon/...` を書いてはいけない。`generateAmazonAffiliateLink` は `amazon.co.jp` / `amazon.com` ホスト以外を弾いて `null` を返すため、ボタンが消える。ショートリンクは専用フィールド `aShortUrl` に保管し、モバイル判定時のみそのまま使う（2027-01-02拡張）。楽天・Yahoo!のショートリンク用フィールドは保管のみで表示には使わない。
- 商品JSONの `rUrl` に `hb.afl.rakuten.co.jp/...`（変換済み）を書いてはいけない。表示時に無条件でラップするため二重ラップになる。`rUrl` は常に生URL。
- 商品JSONの `yUrl` はそのまま出る。生URLならLinkSwitch変換、発行済み `yahoo.jp/...` ならそのまま計上、どちらでも壊れない。
- プロモカードはホスト判定のため、`link.amazon` / `yahoo.jp` / 楽天短縮（`r10.to` 等）/ `hb.afl.rakuten.co.jp` はいずれも変換対象外として素通しされる（`hb.afl` は明示的に除外）。生URLを書くのが原則だが、ショートリンクを書いても壊れない。

## ブログテーマ（3ブログ）側の検証結果

対象: スモールフィッシング / 続・スモールフィッシング / 旧・スモールフィッシングの最新テーマXML（`blogger-templates-backups` の固定名XML、2027-01-03時点）。

- 3テーマとも、テーマ内に独自のURL変換関数は無い。変換はすべて `blog-parts` 側スクリプトとLinkSwitchに委譲されている。
- 読込構成（3ブログ共通）:
  - `common.js` … headで `defer` 読込
  - `promo-card.js` … body末尾で `defer` 読込（`defer` は文書順に実行されるため、`common.js` の変換関数が先に定義される）
  - LinkSwitch（`vcdal.js`）… headで `async` 読込。各ブログ固有の `vc_pid` をテーマ側で設定（値はここに書かない）
- 旧ブログのみ、記事ページに偵察リスト（`.miturin-recent`）のマウント要素と `miturin-recent.js` 読込がある。スモール／続の偵察リストはハブ等の固定ページ側に置かれる。
- 記事本文中の生リンクはテーマでは書き換えない。Yahoo!等の広告主直接リンクだけがLinkSwitchの差し替え対象になり、Amazon／楽天の本文リンクは書かれたまま出る。したがって本文に発行済みショートリンクを貼っても、テーマ側で壊されることはない。

## 残る注意点（設計上「保証できない」部分）

「不整合を起こすケースが絶対に無い」とまでは言えない。以下は既知の前提・残リスクとして明記する。

1. **偵察リストは `kind` 分類を信頼する。** 描画側はホストを再検証しないため、生成側で分類を誤ると、楽天の発行済みリンクを `plain` と誤認して二重ラップする／生URLを `direct_short` と誤認して未変換で出す、といった事故が起こり得る。分類はJSON生成側の責務。
2. **Amazon plainでURLだけがある項目はタグ付与されない**（そのまま出す）。現行データはASIN正規化されているため問題ないが、生成側で「plainのAmazonはASIN化する」前提を崩さないこと。
3. **LinkSwitchは外部スクリプトで対象パターンが非公開。** `yahoo.jp/...` は `shopping.yahoo.co.jp` 配下ではないため変換対象にならない、というのが設計前提だが、絶対の保証ではない。実ページでリンク先表示が `yahoo.jp/...` のままか一度確認するのが確実。
4. **動的描画・Shadow DOMとLinkSwitchの相性は未保証。** 偵察リストはShadow DOM内に描画され、カード類はJSON取得後に描画される。LinkSwitchが後から追加されたリンクやShadow DOM内のリンクを差し替えるかは外部仕様次第であり、Yahoo!生URL（plain）が未変換のまま出る可能性は残る。発行済み `yahoo.jp/...` はこの影響を受けない。
5. **`generateAmazonAffiliateLink` の検索URL分岐は `&tag=` を単純追加する。** 既にタグ付きの検索URLを渡すと `tag` が重複する（実害は小さいが、保管データはタグ無し生URLが原則）。

## 変更時のチェックリスト

- [ ] 新しいURL形式（新モールの短縮等）を足すときは、「生URLか発行済みか」を先に決め、発行済みは素通し経路に乗せる
- [ ] 変換関数の対象ホストを広げるときは、ショートリンク用ホスト（`link.amazon` / `yahoo.jp` / `r10.to` / `hb.afl.rakuten.co.jp`）を巻き込まないか確認する
- [ ] `miturin-recent.json` 生成側で `kind` 分類を変えたら、`buttonFor` の表とこの文書を同時に更新する
- [ ] テーマ側でスクリプト読込順（`common.js` → `promo-card.js` / `miturin-recent.js`）を変えない。`defer` を外すと変換関数未定義で素通しになる
