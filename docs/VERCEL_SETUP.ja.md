# Vercelとランキング用DBの設定

この手順書には設定名と記入例だけを置く。実際の接続URL、パスワード、`CRON_SECRET`、利用者の記録はGitHubに保存しない。

## 1. ゲームを公開する

GitHubリポジトリをVercelに取り込み、Frameworkを **Vite**、Build Commandを `npm run build`、Output Directoryを `dist` にする。Node.jsは`package.json`の`24.x`を使う。ローカルでも`nvm use`で24系に合わせる。

ゲーム本体は静的配信される。ランキング用のDBが未設定でも無料プレイはできるが、ランキングAPIは`SCORES_NOT_CONFIGURED`を返す。

## 2. 本番専用のPostgreSQLを用意する

Vercelの **Storage → Create Database → Neon** から作成する。初回はNeonの利用規約、VercelのMarketplace規約と、Neonへ共有されるアカウント情報を確認する。続くプラン画面でも料金・上限を確認してから作成する。

このゲームの本番専用DBを接続し、その接続URLをVercelの **Settings → Environment Variables → Production** の`DATABASE_URL`に設定する。連携が別名の変数を作る場合も、アプリが読む名前は`DATABASE_URL`。Previewやテストには別のDBを使い、本番の接続情報を共有しない。

ローカルで初期テーブルを作るときは、プロジェクト直下の`.env.local`に実際の接続URLを書く。下記は記入例であり、そのまま接続には使えない。

```dotenv
DATABASE_URL="postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require"
```

`.env.local`はGitの対象外になっていることを確認する。

```sh
git check-ignore .env.local
```

プロジェクトのルートで、対象がこのゲームの本番DBであることを確認して実行する。

```sh
node --env-file=.env.local scripts/migrate-postgres.mjs
```

機密扱いの環境変数は`vercel env pull`で実際の値を取得できないことがある。そのために機密指定を外さず、NeonのSQLコンソールで同じマイグレーションを適用する方法も使える。

マイグレーションは既存の適用状況とチェックサムを確認し、トランザクションで反映する。ローカルのプレイスコアやSQLiteファイルは本番へ移さない。

## 3. サーバー用の環境変数を設定する

| 名前 | 設定内容 |
| --- | --- |
| `DATABASE_URL` | 本番専用PostgreSQLの実際の接続URL |
| `PAYMENT_MODE` | 最初は`disabled` |
| `CRON_SECRET` | このプロジェクト用に生成した秘密のランダム文字列 |
| `WOS_ADDRESS` | 決済テストの準備後に設定する受取先のLightning Address |

`CRON_SECRET`は、例えば`openssl rand -hex 32`で生成する。出力値はVercelのサーバー用環境変数に保存し、GitHub、手順書、スクリーンショット、チャットには貼らない。

これらの名前に`VITE_`を付けない。`VITE_`で始まる設定はブラウザー向けのビルドに公開される。通常、`VITE_API_BASE_URL`は設定不要。環境変数を追加・変更した後は再デプロイする。

## 4. 無料プレイとランキングを確認する

- 無料プレイ、再挑戦、日英切り替え、ランキング表示が動く。
- `/api/challenge`と`/api/leaderboard`が正常に応答する。
- 匿名のランキング読み取りでCDNキャッシュの`MISS`→`HIT`を確認する。
- 認証付きの状態確認や`?fresh=1`は共有キャッシュされない。
- 決済画面を閉じる、またはタブを隠すと定期的な状態確認が止まる。

## 5. 決済を有効にする前に

21 satsと引き換えのランキング掲載には、商用利用に適したホスティングプラン、またはVercelによる利用可否の確認が必要になる。Hobbyのまま、手順に従って自動的に`PAYMENT_MODE=wos`へ切り替えない。根拠と消費削減の実装は[VERCEL_COSTS.md](VERCEL_COSTS.md)を参照。

利用条件と受取先の準備が整ったテスト環境で、`WOS_ADDRESS`と`PAYMENT_MODE=wos`を設定して再デプロイする。実際の支払いは利用者自身が行い、21 satsの支払い後に1件だけ掲載されること、再読み込み・遅れた入金の復旧、QR・コピー・ウォレット起動を確認する。WoSの受取ウォレットのAPIキーや秘密鍵は不要。

ランキングは通算で保存され、日付ではリセットしない。掲載済みの記録を消す保管期限や自動削除を設定しない。

## 公開前の確認

- `.env.example`以外の環境設定、DB本体、ログ、`.local/`、生成物をステージしない。
- `git diff --cached`と`git diff --cached --name-status`で、今回公開する内容を確認する。
- 値入りの運用メモは`.local/`などGit対象外の場所に保存する。
- 秘密を一度でも公開した場合は、ファイルを消すだけで済ませず、接続情報やトークンを失効・再発行する。

英語の詳細は[VERCEL_DEPLOYMENT.md](VERCEL_DEPLOYMENT.md)を参照。

## 2026-10-18の設定状況

公開ゲームは[mempool-panic.vercel.app](https://mempool-panic.vercel.app)。Neon FreeはProductionだけに接続し、PostgreSQLのマイグレーション2本を適用している。接続情報とcron認証情報はサーバー専用の機密環境変数で管理する。有料掲載は`PAYMENT_MODE=wos`で有効。実際の未払い21 sats請求書・QR表示・待機状態をVercel上で確認済みで、送金はしていない。実支払い後の掲載とホスティングの利用条件確認は別途残る。Preview・Developmentに本番DBを流用しない。

1プレイは開始APIが1回。掲載を有効にした場合は、得点検証・請求書作成・掲載後ランキングの各1回と、表示中だけ5秒ごとの支払い確認が加わる。30秒で支払いを確認する例なら計約10回。NeonはSQLの回数より、DBが起動している時間が消費に影響する。0.25 CUで停止まで5分なら約0.021 CU時間、24時間ずっと起動すれば30日で約180 CU時間となり、月100 CU時間の無料枠を超える。通信量やCPUも含め、実際の利用状況で確認する。[消費量の計算・検証条件](VERCEL_COSTS.md)

未検証の開始記録は48時間経過後に少量ずつ整理する。検証済みの下書きと請求書・ランキングに紐づく記録は削除しない。Neonを起こし続ける定期的な生存確認や、短い間隔のcronは追加しない。
