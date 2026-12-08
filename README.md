# 星野起業塾のサイト（kigyojuku.nijin.co.jp）

星野起業塾のサイトです。2026年12月に WordPress（Xserver）から、この GitHub の置き場に移しました。住所（kigyojuku.nijin.co.jp）は変わりません。

- **速い**：ページを前もって作っておき、そのまま返します。
- **安全**：WordPress の管理画面・プラグイン・ログイン画面がありません。
- **AI で直せる**：Claude に「教育起業のコラムを1本足して」「エントリーボタンを目立たせて」と頼むと、AI が直して確認用のページを出します。

## 直し方（星野起業塾のみなさんへ）
1. Claude（デスクトップアプリ）で、このリポジトリを開く
2. 直したいことを、ふだんの言葉で頼む
3. AI が出した「確認用のページ」を見る
4. よければ PR を承認する → 本番（kigyojuku.nijin.co.jp）に出ます

決まりは [CLAUDE.md](CLAUDE.md) にあります（AI はこれを読んでから直します）。

## 中身
| 場所 | 中身 |
|---|---|
| `site/` | サイトのページ・画像（このまま公開されます） |
| `nginx/` | サーバーの設定・古い住所からの転送 |
| `tools/check-site.cjs` | 公開前のチェック（リンク切れ・WordPress の残り・canonical） |
| `tools/gen-sitemap.cjs` | サイトマップ（sitemap.xml・robots.txt）を作り直す |
| `tools/new-post.cjs` | 新しい記事を1本足す（ページを作り、一覧に足し、サイトマップとチェックまで） |
| `tools/preview-server.cjs` | 自分のパソコンで見る（http://localhost:8790/） |
| `tools/migrate-*.cjs` | WordPress から移したときの道具（1回だけ使ったもの） |
| `cloudbuild.yaml` | 本番（Cloud Run：nijin-kigyojuku-site）に出す手順 |

## 新しい記事を足す
1. アイキャッチの画像を `site/images/年-月/` に置く（例 `site/images/2026-12/kjk-thumb3-<slug>.jpg`）
2. 入力の JSON を作る（形は `tools/new-post.cjs` の先頭に例があります。入力の JSON はこのリポジトリに入れない）
3. `node tools/new-post.cjs <入力.json> --dry` で、どこに何を書くかを見る
4. `node tools/new-post.cjs <入力.json>` で書く。最後にサイトマップを作り直し、チェックが「だめ 0件」になることを確かめる
5. `node tools/preview-server.cjs` → http://localhost:8790/<slug>/ で見てから PR

道具が自動で直すところ・直さないところ：
- **記事のページ**：同じ言語・同じカテゴリのいちばん新しい記事を見本にして作る。題・説明・canonical・OGP・構造化データ・h1・日付・アイキャッチ・本文・カテゴリ・パンくず・シェアボタンを入れかえ、前の記事（いちばん新しい記事）と関連記事（同じカテゴリの新しい8本）を作り直す。見本の題・スラッグ・説明文・画像が残っていたら、何も書かずに止まる。
- **ひとつ前の記事**：「次の記事」のリンクを足す（日本語だけ）。
- **起業コラム一覧（`site/column/`）**：そのカテゴリの欄の先頭に足し、8枚ずつの箱と「○〜○本目」の見出し・本数（欄・テーマの一覧・上の合計）を直す。
- **カテゴリの一覧（`site/category/<名前>/`）**：1ページ目の先頭に足し、あふれた最後のカードを次のページの先頭へ順に送る。最後のページが1ページの枚数（10枚）をこえても、**新しいページは作らない**（注意を出すので、ふえてきたら手で `page/N/` を足す）。
- **英語**：`site/en/<slug>/` に作り、英語のコラム一覧（`site/en/column/`）のその見出しの欄の先頭に足す。英語の記事は固定ページの形なので、日付・アイキャッチの表示・前後の記事・関連記事はもともと無い。
- **直さないところ**：トップ（`site/index.html`）には記事のカードの欄が無い。英語のトップ（`site/en/index.html`）の9枚は選んだ記事なので変えない。サイドバーは「ランキング」（手で集計）だけで「新着記事」の部品が無いので変えない。ほかの記事の「関連記事」も変えない。
- アイキャッチは、WordPress の小さい版（`-300x169` など）があれば使い、無ければ元の画像をそのまま使う。

## 引っ越しのあいだ（WordPress がまだ残っているあいだ）
WordPress に新しい記事が出たら、もう一度まるごと写せます（ドメインを Cloud Run に向けたあとは使えません）：
```
node tools/migrate-crawl-wordpress.cjs <ホスト名> <一時フォルダ>
node tools/migrate-build-from-wordpress.cjs <ホスト名> <一時フォルダ> .
node tools/gen-sitemap.cjs && node tools/check-site.cjs
```
