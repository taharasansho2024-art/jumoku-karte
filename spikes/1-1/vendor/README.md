# 検証用の外部ライブラリ

採用が決まったものは、本番で使う手順（1-7、1-8）でリポジトリ直下の `vendor/` に移し、`sw.js` の `FILES` に足す。ここに置いている間は、アプリ本体の圏外用キャッシュには入らない。

| ファイル | 元（npm） | 用途 |
| --- | --- | --- |
| `pdf-lib.js` | pdf-lib 1.17.1 | PDF作成 |
| `fontkit.js` | @pdf-lib/fontkit 1.1.1 | フォントの埋め込み |
| `jsqr.js` | jsqr 1.4.0 | QRの読み取り |
| `qrcode.js` | qrcode-generator 2.0.4 | QRの作成 |
| `NotoSansJP-Regular.ttf` | @expo-google-fonts/noto-sans-jp 0.4.4 | PDF用の日本語フォント |

ライセンスは `LICENSES.txt` と `NotoSansJP-LICENSE.txt`。

## 作り直し方

- ライブラリ：esbuild 0.25.12 で `esbuild --bundle --format=esm --minify --legal-comments=inline` にかけ、1ファイルにまとめる（npmの配布物はそのままではブラウザで `import` できない）
- フォント：fonttools 4.69.1 を入れて `python make-font.py 元のttf NotoSansJP-Regular.ttf`。**元のttfをそのまま使ってはいけない**（理由は `make-font.py`）
