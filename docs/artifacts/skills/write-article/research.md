# motion-diagram（ステップで組み立てる図）

## 伝えたい流れ
- 読んでほしい人：技術記事やドキュメントに図を入れたいが、静止画の図だと説明が伝わりきらないと感じているエンジニア。
- 持ち帰ってほしいこと：「図はステップで組み立てると伝わる。motion-diagram なら1枚の HTML を書くだけで PNG・GIF まで出せる」。
- 話し始め：「矢印だらけの完成図を見せられても、どこから読めばいいかわからない」という書き手自身のもやもや。
- 一番伝えたいこと（真ん中）：1ステップ＝1つの意味で要素が順に現れると、読む順番を図が教えてくれる。
- 体験：TLS のハンドシェイクの図を作ったとき、完成図だけだと矢印の順番が伝わらなかった。ステップにしたら一目で追えた。
- 口調：です・ます、少しくだけた感じ。
- 図：1枚、記事の真ん中。

## わかったこと

### motion-diagram は何をするものか（書き手は何を書くのか）
- アニメーションでわかる1枚の図を HTML で作るスキル。箱と線の図を、ステップごとに要素が現れる形で組み立てる。開くと自動で1回流れて完成図で止まり、クリックや → で1ステップずつ進めることもできる（出典：utils/skills/media/motion-diagram/SKILL.md、確認日：2026-12-13）
- 書くのは図のフォルダの `index.html` 1つ。`init` で雛形（`index.html` と、実行系・見た目の入った `diagram/`）ができ、`diagram/` は編集しない（出典：utils/skills/media/motion-diagram/SKILL.md の手順1、実行：`node scripts/diagram.mjs init exp/try --title "試し" --layout sequence` で `index.html` と `diagram/`（diagram.css・diagram.js・kit.css・player.css）ができた、確認日：2026-12-13）
- 要素に `data-at="ステップ番号"` を付けると、そのステップで現れる。付けない要素は最初から出ている。動き方は `data-anim`（`up` `fade` `draw` `wipe` など）（出典：utils/skills/media/motion-diagram/references/authoring.md の2、確認日：2026-12-13）
- 線は座標を書かず、`<path class="wire" data-link="#a #b">` のように「どこからどこへ」だけ書く。開いたときの箱の位置から線・矢じり・ラベルが引かれる（出典：utils/skills/media/motion-diagram/references/authoring.md の3、確認日：2026-12-13）
- 依存は Node.js 22 以上（npm の依存なし）。検査と書き出しに Chrome/Chromium/Edge、GIF・MP4 に FFmpeg（出典：utils/skills/media/motion-diagram/SKILL.md の compatibility、確認日：2026-12-13）

### 「1ステップ＝1つの意味」はスキルの決まりか
- はい。テンプレート clean の「動きの決まり」に「1ステップ＝1つの意味。見る人が『次に何が起きたか』を1つずつ追えるようにする」「ステップは読む順（流れの向き）に進める。箱→その箱へ入る線、の順に出す」とある。authoring.md の「やってはいけないこと」にも「1ステップに意味を2つ以上入れる」がある（出典：utils/skills/media/motion-diagram/template/clean/style.md の5、utils/skills/media/motion-diagram/references/authoring.md の8、確認日：2026-12-13）
- 同じ決まりに「完成図（PNG）だけでも読めるようにする。通った道や結果は最後まで残す」もある。動く図にしても、完成図が読めないものにはしない（出典：utils/skills/media/motion-diagram/template/clean/style.md の5、確認日：2026-12-13）
- 1枚に載せる箱は多くても7個、やりとりの登場するものは4つまで、という目安がある（出典：utils/skills/media/motion-diagram/template/clean/style.md の4、確認日：2026-12-13）

### 完成図とステップのどちらで見せるのか
- 1つの図が「自動再生」と「ステップ送り」の両方になり、作り分けない。自動再生は開くと1回流れて完成図で止まる。ステップ送りは `P` で切り替え、クリック・→ で次、← で戻る（出典：utils/skills/media/motion-diagram/SKILL.md の「最初に守ること」3 と手順5、確認日：2026-12-13）
- 自動再生の1ステップの長さは既定で45フレーム（30フレームで1秒なので1.5秒）、完成図で止まる長さは既定で60フレーム（出典：utils/skills/media/motion-diagram/runtime/diagram.js の40〜41行、utils/skills/media/motion-diagram/references/authoring.md の1、確認日：2026-12-13）
- 構図 sequence の見本（6ステップ）を `check` すると「1920x1080、6ステップ、11.4秒」と出た（実行：`node scripts/diagram.mjs check exp/try`、確認日：2026-12-13）

### 何に書き出せるのか
- PNG（完成図。`--steps` で各ステップも）、GIF（1回流れて完成図で止まり、繰り返す。毎秒15コマ、幅は既定960）、MP4（毎秒30コマ）、CSS・JS・画像を埋め込んだ1ファイルの HTML（出典：utils/skills/media/motion-diagram/SKILL.md の手順4、utils/skills/media/motion-diagram/scripts/diagram.mjs の cmdExport、確認日：2026-12-13）
- 書き出しは、ブラウザで1フレームずつ時刻を合わせて撮り、FFmpeg でつなぐ（出典：utils/skills/media/motion-diagram/scripts/diagram.mjs の cmdExport、確認日：2026-12-13）
- 大きさは 16:9・1:1・4:5・9:16 から選べる（出典：utils/skills/media/motion-diagram/SKILL.md、確認日：2026-12-13）

### 書いた図が崩れていないかはどう確かめるのか
- `check` が、属性の誤り、つなぐ先のない線、読めない画像、CSS の動きの混入、各ステップの終わりでの画面からのはみ出し・文字の切れ・箱とラベルの重なりを調べる（出典：utils/skills/media/motion-diagram/SKILL.md の手順3、確認日：2026-12-13）
- 試しに雛形の箱に CSS の `transition` を足して `check` すると「エラー 1件　CSS の animation・transition は使わないでください（data-anim で動かす）: div#user.node, …」と出て、終了コードは1だった（実行：`node scripts/diagram.mjs check exp/try`、確認日：2026-12-13）
- CSS の動きを禁じる理由は、画面を「フレームの関数」にして書き出しと再生をそろえるため（出典：utils/skills/media/motion-diagram/SKILL.md の「最初に守ること」2、utils/skills/media/motion-diagram/references/authoring.md の6、確認日：2026-12-13）

### 体験の題材：TLS 1.3 のハンドシェイクの順番
- 完全なハンドシェイクは、クライアントの ClientHello（鍵の材料 key_share を含む）→ サーバーの ServerHello（key_share）と、暗号化された EncryptedExtensions・Certificate・CertificateVerify・Finished → クライアントの Finished → 両方向のアプリケーションデータ、の順（出典：RFC 8446 Section 2 Figure 1 https://www.rfc-editor.org/rfc/rfc8446#section-2 、確認日：2026-12-13）
- RFC はこれを「鍵交換」「サーバーのパラメータ」「認証」の3つの段階に分けて説明している。鍵交換より後はすべて暗号化される（出典：同上）

## 未確認・残った問い
- ユーザーが作った TLS の図が TLS 1.2 か 1.3 か、どんな見た目だったかは聞いていない。記事の図は RFC 8446（TLS 1.3）の流れで作る。
- 「ステップで見せると理解が速くなる」ことの一般的な研究の裏付けは調べていない（記事ではユーザーの体験として書き、一般論としては主張しない）。
- GIF の容量が記事の置き場所（ブログやドキュメントサイト）の上限に収まるかは、置き場所ごとに違うので未確認。

## 流れへの影響
- 「1ステップ＝1つの意味」はユーザーの主張であると同時に、スキル自身の決まり（style.md）でもある。真ん中の主張の裏付けとしてそのまま使える。順番は変えなくてよい。
- 「完成図だけでも読めるようにする」という決まりがあるので、「完成図はダメ」ではなく「完成図に、組み立てる順番を足す」という言い方にしたほうが事実に合う。流れの順番は変えず、言い方だけの調整。
- 記事の真ん中の図は、ユーザーの体験に合わせて TLS 1.3 のハンドシェイクをステップで組み立てる図にすると、主張と体験を1枚で見せられる。
