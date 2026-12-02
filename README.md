# ミルラ・帳合

個人事業主・小規模事業者向けの、架空の会計・簿記相談事務所のデモLPです。実在の事務所・人物・住所とは関係ありません。対応業務、税込料金の目安、初回相談の流れを日本語と英語で表示します。フォームは送信を模擬するだけで、入力内容の送信や相談日程の確定は行いません。

## 技術構成

Next.js 16（App Router）/ React 19 / TypeScript / Tailwind CSS。計測は Vercel Web Analytics（`@vercel/analytics/next`）です。ページの `robots` メタデータは `noindex, nofollow` です。

## ローカル実行

Node.js 24 と npm 11 を使用します。

```sh
npm install
npm run dev -- --port 3017
```

ブラウザで http://localhost:3017 を開きます。言語と通貨の切り替えは別々に選べます。初回表示はブラウザの言語に従い、再訪時は保存した設定を優先します。換算には2026年11月25日の参考レート、1米ドル＝159円を使用します。ドル建ての業務料金と月額システム費用は1ドル単位、初期システム費用は概算として5ドル単位に丸めています。料金はすべてデモ用の目安です。

## 背景とモーション

- 01 流体グラデーション: ファーストビューの背景の色の塊をゆっくり混ぜて
- 13 グラスモーフィズム: 動く背景の上にガラスのカードを置いて

ヒーローでは生成り、グレージュ、淡い朱茶の色面がゆっくり重なります。等高線は帳簿イラストの後ろで薄くゆっくり動きます。料金要約・対応業務・問い合わせフォームには、紙の罫線に合わせた半透明のガラス面を使い、広い画面で背景を軽くぼかします。

`prefers-reduced-motion: reduce` では色面と等高線が静止し、マーキーとカーテンフッターの動きも止まります。表示中に設定を切り替えても反映されます。JavaScript が無効でも、静止した色面とページ本文が表示されます。

## 検証

```sh
npm run typecheck
npm run lint
npm test
npm run build
node .codex-review/browser.mjs
```

ブラウザ検証は未使用のループバックポートで本番サーバーを起動し、Chromium、WebKitの順に390pxと1280pxで確認します。実行には Playwright が必要です。プロジェクトに入れていない場合は、導入先の `playwright` モジュールのパスを環境変数 `PLAYWRIGHT_MODULE` に指定します。メモリの都合で Chromium のみに絞る場合は `PLAYWRIGHT_BROWSER=chromium` を指定します。画像は `.codex-review/shots/`、結果は `.codex-review/verify.json` に保存します。ローカル検証では Analytics スクリプトへのリクエストをブラウザ内で代替し、フォームの通信がないことを検査します。

## Vercel Web Analytics

LPには `@vercel/analytics/next` を組み込み済みです。計測するには、Vercel のプロジェクトでダッシュボードの Web Analytics を有効化します（無料枠で利用できます）。

制作　きんじょー
