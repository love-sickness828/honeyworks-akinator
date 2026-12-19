# HoneyWorks Music Akinator

HoneyWorksの曲を質問で予想するファンメイドWebゲームです。

## ファイル構成
- `index.html` : ゲーム画面
- `css/style.css` : デザイン
- `js/app.js` : CSV読み込み・質問選択・予想処理
- `data/songs.csv` : 曲データ

## 曲データの登録
1. `data/songs.csv` をExcelで開きます。
2. 1行につき1曲を入力します。
3. `曲名` は必須です。`歌唱者`、`公開年`、`説明`、`画像URL` は任意です。
4. それ以外の列は質問項目になります。列名がそのまま質問文に使われます。
5. 特徴の値は `1`（はい）または `0`（いいえ）で入力します。空欄は不明として扱います。
6. CSV UTF-8形式で保存し、GitHub上の `data/songs.csv` を置き換えます。

## 質問の仕組み
残っている候補の中から、回答によって候補を最も均等に分けられる質問を優先します。「わからない」「どちらともいえない」は絞り込みに使いません。候補がなくなった場合は、回答との一致度をもとに元の曲データから予想します。

## GitHub Pages
Repository Settings → Pages → Deploy from a branch → Branch `main` / folder `/ (root)` → Save
