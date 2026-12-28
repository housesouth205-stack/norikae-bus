# 乗り換えとバス

電車の乗り換えと、近くのバスのりばを調べる個人用のWebアプリです。鉄道会社・バス会社・東京都交通局が作ったものではありません。

- 電車: [Transit API](https://transit.ls8h.com/)（非公式）
- 都営バス: 東京都交通局・公共交通オープンデータ協議会のデータ（CC BY 4.0）を加工
- 全国のバス: [GTFSデータリポジトリ](https://gtfs-data.jp/)と各社・自治体の公開データ（CC BY 4.0、CC BY 2.1 JP、CC0）を加工。1件ずつの出どころはアプリの「データの出どころ」に載せています
- 時刻が入っていないバス会社の停留所: 国土数値情報（バス停留所データ、国土交通省）を加工
- 地図: 地理院タイル（国土地理院）、表示は [Leaflet](https://leafletjs.com/)（BSD-2-Clause）
- 国際興業バスの停留所の位置: © OpenStreetMap contributors（ODbL）。時刻は使用条件により載せず、公式ページへつないでいます

`site/` が画面、`scripts/` がデータの変換、`.github/workflows/deploy.yml` が毎日の自動更新です。東京だけの版は `tokyo-v1` のタグにあります。
