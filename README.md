# 乗り換えとバス

電車の乗り換えと、近くのバスのりばを調べる個人用のWebアプリです。鉄道会社・バス会社・東京都交通局が作ったものではありません。

- 電車: [Transit API](https://transit.ls8h.com/)（非公式）
- 都営バス: 東京都交通局・公共交通オープンデータ協議会のデータ（CC BY 4.0）を加工
- 地図: 地理院タイル（国土地理院）、表示は [Leaflet](https://leafletjs.com/)（BSD-2-Clause）
- 国際興業バスの停留所の位置: © OpenStreetMap contributors（ODbL）。時刻は使用条件により載せず、公式ページへつないでいます

`site/` が画面、`scripts/` がデータの変換、`.github/workflows/deploy.yml` が週2回の自動更新です。
