# jumoku-karte

樹木点検・カルテ管理アプリ（PWA）

- [仕様](docs/spec.md)
- [実装計画](docs/plan.md)
- [進み具合](docs/progress.md)

## 動かし方

Node 22以上を使います。ビルドはありません。

| コマンド | 内容 |
| --- | --- |
| `npm start` | `http://localhost:8080/jumoku-karte/` で開く |
| `npm test` | 単体テスト。`npm install` は不要（Termuxでも動かす前提） |
| `npm run test:e2e` | ブラウザ操作のテスト。先に `npm ci` と `npx playwright install chromium`。普段はGitHub Actionsで動く |

ライセンスは設定していません（無断での再利用はできません）。
