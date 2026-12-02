# ミルラ・帳合

個人事業主・小規模事業者向けの、架空の会計・簿記相談事務所のデモLPです。対応業務、税込料金の目安、初回相談の流れを日英で表示します。フォームは送信を模擬し、入力内容の送信や相談日程の確定は行いません。

## ローカル実行

このフォルダ内で実行します。Node.js 24 と npm 11 を使用します。

```sh
npm install
npm run dev -- --port 3017
```

ブラウザで http://localhost:3017 を開きます。言語と通貨の切り替えは別々に選べます。初回表示はブラウザの言語に従い、再訪時は保存した設定を優先します。換算には2026年11月25日の参考レート、1米ドル＝159円を使用します。ドル建ての業務料金と月額システム費用は1ドル単位、初期システム費用は概算として5ドル単位に丸めています。

## 検証

作業前に `C:\Users\kj\codex-runner.lock` を確認し、記載された他のプロセスが終了してから実行します。ビルドとブラウザ検証は直列で行い、空きメモリが0.6 GBを下回った場合は中断します。

```sh
npm run typecheck
npm run lint
npm test
npm run build
node .codex-review/browser.mjs
```

ブラウザ検証は未使用のループバックポートで本番サーバーを起動し、Chromium、WebKitの順に確認します。実行には導入済みのPlaywrightが必要です。配置が既定と異なる場合は `PLAYWRIGHT_MODULE` にモジュールのパスを指定します。メモリの都合でChromiumのみに絞る場合は `PLAYWRIGHT_BROWSER=chromium` を指定します。画像は `.codex-review/shots/`、結果は `.codex-review/verify.json` に保存します。ローカル検証ではAnalyticsスクリプトへのリクエストをブラウザ内で代替し、フォームの通信を検査します。

## 公開前

- 新規Vercelプロジェクトは、金城さんのOKを得てから作成します。現在は公開を想定せず、ページのrobotsメタデータに `noindex` と `nofollow` を設定しています。
- Vercel Web Analyticsの無料枠を使う場合は、プロジェクト作成後にVercelダッシュボードでWeb Analyticsを有効化します。LPには `@vercel/analytics/next` を組み込み済みです。
- このリポジトリはOneDrive配下にあります。OneDriveは停止中のため同期されず、バックアップはローカルGitのみです。

制作　きんじょー
