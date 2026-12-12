# clean の見た目の決まり

白地のすっきりした図解。技術記事やブログに貼ってもなじむ、細めの線とアクセント1色の図。

## 1. 骨格

- 左上に見出し（`.dg-title`）、その下に一行の補足（`.dg-lead`、なくてもよい）。
- 真ん中の `.dg-stage` に図を置く（残りの高さを使い、中身は中央寄せ）。左右に分けるときは `.split`。
- 結論の一言は下に `.dg-note`（なくてもよい）。強めたい語は `<span class="em">`。
- 線は `<svg class="wires">` を `#diagram` の直下（最後）に1つ置き、その中に並べる（[図の書き方](../../references/authoring.md)の3）。
- 余白は上下 72px・左右 88px（`--pad-y`・`--pad-x`）。

## 2. 色と文字

| 変数 | 値 | 使う所 |
|---|---|---|
| `--bg` | 白 | 地、箱の中 |
| `--ink` | ほぼ黒 | 文字 |
| `--sub` | 灰 | 補足、ラベル、まとまりの名前 |
| `--line` | 明るい灰 | 普通の枠と線 |
| `--accent`（`--accent-soft`） | 青（淡い青） | 主役、今の流れ。1枚で1〜2か所まで |
| `--warn`（`--warn-soft`） | 赤 | 問題、危険、失敗 |
| `--ok`（`--ok-soft`） | 緑 | 解決、安全、成功 |

- 色は変数で使う。新しい色を足さない。
- 文字はヒラギノ角ゴ。見出し 52px、箱 34px、補足・ラベル 22px、コード 28px（正方形・縦長は小さくなる）。

## 3. 部品

| 部品 | 書き方 | 向いているもの |
|---|---|---|
| 箱 | `<div class="node" id="名前">名前<span class="sub">補足</span></div>`。`accent` `warn` `ok` `muted`（点線・控えめ） `pill`（角丸） | 登場するもの（サーバー、人、手順） |
| アイコン付きの箱 | 箱の中に `<span class="icon">🔑</span>` | 種類を一目で分けたいとき |
| まとまり | `<div class="group"><span class="group-label">名前</span>…</div>`。`accent` も可 | 「サーバー側」「社内」など範囲 |
| 流れ | `<div class="flow">`。横長では横、正方形・縦長では縦に並ぶ | 順に進むもの（大きさを変えても崩れない） |
| 並び | `.row`（横）`.col`（縦）、詰めるなら `.tight` | 向きを固定したいとき |
| 左右に分ける | `<div class="split">左右</div>`。横長・正方形では左右、縦長では上下 | 左にコードや画像、右に図や説明 |
| 線 | `<path class="wire" data-link="#a #b">`。`accent` `warn` `ok` `dashed` | つながり、流れ |
| 流れる点 | 線に `data-flow`。色は線に合わせる | 今そこを通っているもの |
| 札 | `<span class="tag">新機能</span>`（`warn` `ok` も） | 箱や欄に添える短い印 |
| 大きな数字 | `<div class="big">`（`count` で数え上げる） | 1つの数字が主役の図 |
| コード | `<p class="code-title">ファイル名</p><pre class="code" data-focus="…"><code>…</code></pre>` | 行と図を対応させる |
| 横棒グラフ | `.bars` の中に `.bar`（`style="--v:0.62"`）＞ `.bar-label`・`.bar-track`＞`.bar-fill`・`.bar-value`。`accent` など、`data-active` で強調 | 数の比べ |
| 縦棒グラフ | `.cols` の中に `.col-bar`（`style="--v:0.62"`）＞ `.col-fill`・`.col-value`・`.col-label` | 時系列・少ない項目の比べ |
| 画像と印 | `<figure class="shot"><img src="images/…">` と `.pin`（`warn` も） | 画面の説明 |
| 番号つきの説明 | `<ol class="notes"><li><span class="num">1</span><div><b>…</b><span class="sub">…</span></div></li></ol>` | 画像の印に対応する説明 |
| 欄 | `<div class="panel"><span class="tag">…</span><div class="col">…</div></div>` | 比べる2つの側 |
| 今の印 | 箱・カード・層に `data-now="2..3"`（動かない図は `class="is-now"`） | 「いまここ」。輪・時間軸・一覧で、ステップごとに移す |
| 関所 | 線に `data-gate="pass"`（✓）か `"block"`（✕） | 権限・サンドボックス・パッチで止まる所。通る／止まるだけを示す（割れる演出などはその図で書く） |
| データのカード | `<div class="datacard"><p class="dc-title">名前</p><div class="dc-rows"><div class="dc-row add"><span class="k">キー</span><span>値</span></div>…</div></div>`。行は `add`（足した）`del`（消した）`chg`（変わった） | データの形の変化。変換の前後を2枚並べて線でつなぐ |
| やりとり | `<div class="seq" style="--n:3">` に `.seq-head`（箱）と `.seq-body`（`.msg`）。`.msg` は `style="--a:1; --b:2"`、帰りは `.back` | 往復の順番（構図 sequence） |
| 時間軸 | `.timeline` に `.tl-item`（`.tl-date`・`.tl-mark`・`.tl-body`）。色は `accent` `warn` `ok` | 日付・版の並び（構図 timeline） |
| 層 | `.stack-wrap` に `.stack-side`（強い／弱い）と `.stack`（`.layer`＞`.layer-name`・`.layer-items`・`.layer-note`） | 優先順位・層の構造（構図 stack） |
| カード | `.grid`（`style="--cols:3"`、正方形・縦長は `--cols-narrow`、既定 2）に `.card`（`.card-num`・`b`・`.sub`） | いくつもの型・機能の一覧（構図 grid） |
| 対応表 | `<table class="matrix">`。印は `<i class="mk yes|no|part"></i>` | 版・機能の対応（構図 matrix）。縦長では1行が1枚のカードになる |
| 輪 | `.cycle`（`data-start` で最初の箱の角度）に `.node` と `.cycle-center`。線は `data-route="arc"` | くり返し（構図 cycle） |

## 4. 構図の型（layouts/）

`init --layout <名前>` で見本から始める。見本帳（`template/clean/index.html`）で一覧を見られる。

| 名前 | 構図 | 使う時 |
|---|---|---|
| `flow` | `.flow` に箱、往復は `data-offset` の行きと帰り、範囲は `.group` | 仕組み・処理の流れ |
| `compare` | `.panel` を2つ（`warn` と `ok` の札）、中は箱の縦の流れ | これまでとこれから、悪い例と良い例 |
| `chart` | `.bars` と結論の `.dg-note`、最も大事な棒を `data-active` | 数の比べ |
| `code-flow` | `.split` の左にコード、右に `.col` の箱。`data-focus` と `data-active` のステップをそろえる | コードが何をしているか |
| `shot` | `.split` の左に画像と `.pin`、右に `.notes` | 画面のどこを見るか |
| `sequence` | `.seq` で登場するものを上に並べ、`.msg` を上から順に | API・ツール呼び出し・認証の往復 |
| `timeline` | `.timeline` に日付の印。今の項目を `data-now` で進める | 脆弱性の経緯、版の移り変わり |
| `cycle` | `.cycle` に箱を3〜5個、弧の線に流れる点。抜ける箱は外に置き、関所 `pass` の線でつなぐ | くり返し・状態の移り変わり |
| `stack` | `.stack` の層を下から積む（`data-at` を下の層ほど小さく）。横に `.stack-side` | 設定の優先順位、層の構造 |
| `grid` | `.grid` のカードを `data-stagger` で出し、`data-now` で注目を移す | いくつもの型・パターン・機能のまとめ |
| `matrix` | `table.matrix` の行を順に出し、見てほしい行を `data-active` | 影響を受ける版と直った版、機能の対応表 |
| `parts` | 部品の見本（動かない） | 見た目を確かめる |

- 1枚に載せる箱は多くても7個。それ以上なら図を分ける。やりとりの登場するものは4つまで（縦長で崩れる）、輪の箱は5つまで、一覧のカードは8枚まで、対応表は4列まで。
- 正方形・縦長でも崩れないよう、並べる向きは `.flow`・`.split` に任せ、px の幅を決めない。

## 5. 動きの決まり

- 1ステップ＝1つの意味。見る人が「次に何が起きたか」を1つずつ追えるようにする。
- ステップは読む順（流れの向き）に進める。箱→その箱へ入る線、の順に出す。
- 箱は `up`（既定）か `fade`、線は `draw`（既定）、まとまりと欄は `fade`、強調したい数字や画像の印は `pop`、棒は `grow`、値は `count`。
- 今の話の箱は `data-active` で強調する（青い縁と淡い輪）。範囲は `"2..4"` のように、次の話に移ったら外す。順に進む「いまここ」（輪・時間軸・一覧）は `data-now` で示す。
- 完成図（PNG）だけでも読めるようにする。通った道や結果（関所の ✓✕、時間軸の印、表の行）は最後まで残す。
- 流れる点は「今ここを通っている」ステップだけ（`data-flow="2..4"`）。1枚で2本程度まで。
- 見出しと補足は動かさない（最初から出しておく）。
- 動きの種類を1枚で3つより増やさない。
- 動かない図（`data-static`）は、どの部品も最初から完成した位置に置く。
