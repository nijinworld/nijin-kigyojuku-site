# 星野起業塾のサイト（kigyojuku.nijin.co.jp）を AI で直すときの決まり

このリポジトリは 星野起業塾のサイトです。2026-12-08 に WordPress（Xserver）から移しました。住所（ドメイン）は同じです。
ページはすべて `site/` の中の HTML ファイルです。サーバーはそのファイルを返すだけです（ログイン画面・データベース・PHP はありません）。

## 返事
- 星野起業塾のメンバーは、エンジニアではありません。返事は日本語で、やさしい言葉で書いてください。
- 直したら、確認用のページのアドレスを必ず伝えてください。

## ファイルの場所
- ページ：`site/<スラッグ>/index.html`（例：`site/b-corp/index.html` → https://kigyojuku.nijin.co.jp/b-corp/）
- トップ：`site/index.html`
- 英語：`site/en/…`
- カテゴリの一覧：`site/category/<名前>/index.html`（2ページ目以降は `page/2/` など）
- 画像：`site/wp-content/uploads/年/月/…`。新しい画像は `site/images/年-月/` に入れてください。
- 古い住所からの転送：`nginx/redirects.conf`
- 見た目（テーマ）：`site/wp-content/themes/swell`・`swell_child/`。全ページに効くので、ここは原則さわらない。

## 直すときの決まり
1. **1つの変更 = 1つの PR**。main に直接 push しない（main への反映は、担当のリーダーが PR を確かめてから）。
2. 公開の前に必ず `node tools/check-site.cjs` を通す。「だめ 0件」になるまで直す。
3. 応募・エントリーのボタンは `https://studio.nijin.app/recruit/apply?job=internal-entrepreneur&utm_source=kigyojuku.nijin.co.jp&utm_medium=…&utm_campaign=…` に向ける。`utm_source`・`utm_medium`・`utm_campaign`・`utm_content` は消さない（どのページから応募があったかの記録に使っています）。
4. Google アナリティクスのタグ（`googletagmanager.com/gtag/js?id=G-WN4D3LMW3C` と `gtag('config', 'G-WN4D3LMW3C')`）は消さない。新しいページにも必ず入れる。
5. ページを新しく作るとき・題名を変えるときは、`<title>`・`<meta name="description">`・`<link rel="canonical">`・OGP（`og:title`・`og:description`・`og:url`・`og:image`）・構造化データ（`application/ld+json`）を、そのページに合わせて全部そろえる。canonical と og:url は `https://kigyojuku.nijin.co.jp/<スラッグ>/`。
6. 新しいページ・記事を足したり消したりしたら、`node tools/gen-sitemap.cjs` でサイトマップを、`node tools/gen-feed.cjs` で RSS（`site/feed.xml`・/feed/）を作り直し、その記事が出るべき一覧（トップの新着・カテゴリの一覧）にも足す。
   新しい記事（コラム）は `node tools/new-post.cjs <入力.json>` で足す（ページ・一覧・サイトマップ・チェックまでまとめて。使い方は README の「新しい記事を足す」）。
   記事を直して「直した日」（`article:modified_time`・構造化データの `dateModified`）を変えたときも `node tools/gen-sitemap.cjs` を走らせる。サイトマップの更新日と、記事の上に見える「更新日」がそろう（Google の検索結果に出る日付。2026-12-24）。
7. スラッグ（住所）を変えたり、ページを消したりしたら、`nginx/redirects.conf` に「古い住所 → 新しい住所」を足す（検索から来る人が迷子にならないように）。
8. 子ども・保護者・応募者の名前やメールアドレス、写真の使用許可が取れていない写真は載せない。
9. パスワード・APIキー・トークンは、このリポジトリに絶対に入れない（このリポジトリは公開されています）。
10. 下書き（まだ出さない記事）は、このリポジトリに入れない（公開リポジトリなので、だれでも読めてしまいます）。下書きは Google ドライブで作り、出すときに PR にする。
11. サイト内検索は Google のサイト内検索（`as_sitesearch=kigyojuku.nijin.co.jp`）です。WordPress の問い合わせフォーム・コメント欄はありません。

## 公開の流れ
1. AI がブランチを作って直し、PR を出す
2. 確認用のページ（Cloud Run のタグ付きの住所）を作る：`gcloud builds submit --region=global --config=cloudbuild.yaml --substitutions=_TAG=<commitの先頭8文字>,_TRAFFIC=none,_PREVIEW=pr-<番号> .`
3. 担当のリーダーが確認用のページを見て、PR を承認してマージ
4. main に入ったら `gcloud builds submit --region=global --config=cloudbuild.yaml --substitutions=_TAG=<commitの先頭8文字> .` で kigyojuku.nijin.co.jp に出る（Cloud Run：nijin-kigyojuku-site・プロジェクト nijin-ai-teacher-training・asia-northeast1）
5. ビルドの機械は E2_HIGHCPU_16 以下。同じ commit を2回ビルドしない（出す前に `gcloud artifacts docker images describe asia-northeast1-docker.pkg.dev/nijin-ai-teacher-training/nijin/kigyojuku-site:<タグ>` で画像があるか見る）。
