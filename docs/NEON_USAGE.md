# Neonの起動回数を減らす

2026-12-01、Neon Consoleの`mempool-panic-production`は0.25 CU、前日07:35 Asia/BangkokからSuspendedと表示された。月初の利用欄は0.84 CU-hoursだったが、集計遅延を含む表示であり、原因や日次増分の測定値にはしない。直近11時間の完全なVercel request logsは2件、いずれも`/robots.txt`の404で、ランキングAPIへのアクセスは観測されなかった。常時大量アクセスしている証拠はない。

従来は公開ランキングのキャッシュが30秒で切れ、originへ届く閲覧のたびに永続rate記録とランキング読取りに加え、支払い照合のlease取得を試みていた。leaseを取得した場合は未処理invoice照会、放置runとrate記録の掃除も動いた。

公開ランキングだけCDNキャッシュを15分へ延長する。Neon Freeの無操作5分による自動停止より長い間隔にし、繰り返しの閲覧でDBを起こし続ける機会を減らす。ブラウザのmax-age=0、challengeの30秒、Origin判定とoriginへ届く120 GET／分／IPの永続制限は保持する。地域・URL・Varyごとのcacheや直接の認証付きアクセスは別なので、全体で15分に1回のDB接続を保証しない。

閲覧からmaintenance起動を取り除く。本人のinvoice status照会は従来どおり即時照合し、表示中の5秒polling、署名済み入金確認、支払い後の認証付き`fresh=1`はno-storeを保持する。他の利用者の公開ランキングへの反映は最大15分30秒遅れる。画面を閉じた未処理の入金は既存の日次cronで回収し、本人が開き直せば即時確認する。

無料プレイ開始は、不正スコア検証のため開始時刻・seed・所有者を台帳へ記録する。これを無検証の自己申告へ変更せず、リプレイ照合、請求・公開記録、日次cronの頻度と認証、既存データを保持する。課金プラン変更やschema migrationは不要。

試験で公開／本人用cacheの分離、閲覧によるmaintenanceとleaseの不実行、保護された日次cron、本人照会による支払い確認を検証する。反映後のCU-hours削減量は未測定。次の確認では同等期間の利用増分と実際のAPI件数・停止時間を比較し、累計表示だけから削減率を算出しない。

## References

- [Neon scale to zero](https://neon.com/docs/introduction/scale-to-zero)
- [Vercel Cache-Control headers](https://vercel.com/docs/caching/cache-control-headers)
