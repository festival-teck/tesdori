# テスドリのソース

直下の `*.html`・`data.js`・`app.js`・`sitemap.xml` は生成物です。**直接編集しないでください**（次のビルドで消えます）。

| 直したいもの | 編集するファイル |
|---|---|
| 各ページの本文 | `src/pages/*.html` |
| ページ名・説明文・AdSense の有無・noindex | `src/pages.json` |
| ヘッダー・フッター・計測タグ | `src/layout.html` |
| 見た目 | `src/style.css` |
| 問題・模擬試験セット・用語集・更新履歴 | `src/data/*.js` |
| FL の誤答の理由（選択肢ごと） | `src/data/fl-why/ch*.txt` |
| 画面の動き | `src/js/app.js` |
| 画面とビルドの両方で使う HTML の組み立て | `src/js/render.js` |

    node build.mjs           # 書き出す
    node build.mjs --check   # 直下の生成物が src/ と一致しているかだけ確認する

追加のライブラリは不要です（Node.js 18 以上）。
更新したら `src/data/changelog.js` の先頭に日付と内容を足します。一番上の日付がフッターの「最終更新」になります。
`_headers` で `/src/*` と `build.mjs` に noindex を付けています（リポジトリの中身がそのまま公開されるため）。
