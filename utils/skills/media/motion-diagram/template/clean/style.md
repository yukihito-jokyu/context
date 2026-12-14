# clean の見た目の決まり

白地の図解。色で種類を分け、ものはアイコンや形で描き、左に太い帯のある箱と色の札のまとまりで組む。余白は詰め、文字は太く大きく。

ここに書いたことは土台の例。伝えたい中身に少しでも合わなければ、わかりやすさを優先して、その図の `<style>` で形・配置・色を作る（SKILL.md の「最初に守ること」）。

## 1. 骨格

- 左上に見出し（`.dg-title`）だけを置く。補足の一行や下の結論の一言は置かない。
- 真ん中の `.dg-stage` に図を置く（残りの高さを使い、中身は中央寄せ）。左右に分けるときは `.split`。
- 線は `<svg class="wires">` を `#diagram` の直下（最後）に1つ置き、その中に並べる（[図の書き方](../../references/authoring.md)の3）。
- 余白は上下 56px・左右 60px（`--pad-y`・`--pad-x`）。

## 2. 色と文字

| 変数 | 値 | 使う所 |
|---|---|---|
| `--bg` | 白 | 地 |
| `--ink` | ほぼ黒 | 文字 |
| `--sub` | 灰 | 補足、ラベル、まとまりの名前 |
| `--line` | 明るい灰 | 普通の線、まとまりの点線 |
| `--slate`（`--slate-soft`） | 濃い灰（ほぼ白） | 色を付けない箱、まとまりの札 |
| `--accent`（`--accent-soft`） | 青（淡い青） | 主役、今の流れ |
| `--orange`（`--orange-soft`） | 橙（淡い橙） | 種類を分ける色 |
| `--purple`（`--purple-soft`） | 紫（淡い紫） | 種類を分ける色 |
| `--warn`（`--warn-soft`） | 赤 | 問題、危険、失敗 |
| `--ok`（`--ok-soft`） | 緑 | 解決、安全、成功 |

- 色はクラスで付ける（`accent` `orange` `purple` `warn` `ok`、なしは灰）。箱・カード・層は、枠と左の帯がその色、中が淡い色、名前がその色の太字になる。
- 色は「種類」に1色ずつ割り当てる（同じ種類の箱は同じ色）。箱ごとに違う色を塗って飾らない。まだない・空のものは `muted` を重ねて点線にする（`purple muted` なら紫の点線）。1枚で灰を含めて3〜4色まで。`warn` と `ok` は問題・解決の意味のときだけ。
- 色は変数で使う。種類が足りず図がわかりにくくなるときは、その図の `<style>` で足してよい（わかりやすさが優先）。
- 文字はヒラギノ角ゴの太字で、大きめにする（縮小して貼っても読めるように）。見出し 56px、箱とアイコンの名前 44〜45px・補足 30〜35px、線のラベル 30px、コード 35px（正方形・縦長は小さくなる）。横長の図では、補足でも 28px より小さくしない。

## 3. 部品

**ものは、その形で描く。** 四角の箱を並べるだけでは、何が何なのか・どこに入っているのかが伝わらない。

- 人・サーバー・データベース・ブラウザ・AI など、見た目のあるものはアイコンで見せる（`.thing`）。
- コマンドはターミナル、フォルダはフォルダ、ファイルは紙の形にし、入っているものは形の入れ子で見せる。
- 箱（`.node`）は、形のない手順・状態・考え方に使う。アイコンを添えると意味が伝わりやすい（`<i class="ic ic-…">` を名前の前に）。
- 下の部品で表せないものは、その図の `<style>` で形を作る。

| 部品 | 書き方 | 向いているもの |
|---|---|---|
| 箱 | `<div class="node" id="名前">名前<span class="sub">補足</span></div>`。`accent` `orange` `purple` `warn` `ok` `muted`（点線・控えめ） `pill`（角丸） | 登場するもの（サーバー、人、手順） |
| アイコン付きの箱 | 箱の中に `<span class="icon">🔑</span>` | 種類を一目で分けたいとき |
| まとまり | `<div class="group"><span class="group-label">名前</span>…</div>`。札は左上の縁に重なる。色のクラスを付けると実線と色の札 | 「サーバー側」「社内」など範囲 |
| 流れ | `<div class="flow">`。横長では横、正方形・縦長では縦に並ぶ | 順に進むもの（大きさを変えても崩れない） |
| 並び | `.row`（横）`.col`（縦）、詰めるなら `.tight` | 向きを固定したいとき |
| 左右に分ける | `<div class="split">左右</div>`。横長・正方形では左右、縦長では上下 | 左にコードや画像、右に図や説明 |
| 線 | `<path class="wire" data-link="#a #b">`。`accent` `orange` `purple` `warn` `ok` `dashed` | つながり、流れ |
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
| アイコンで見せるもの | `<div class="thing 色"><div class="tile" id="名前"><i class="ic ic-server"></i></div><b>名前</b><span class="sub">補足</span></div>`。線と `data-active` は `.tile` に付ける。縦に並べて線でつなぐときは `side`（アイコンの右に文字）。正方形・縦長の `.flow` の中では自動で横向き | 人、サーバー、データベース、ブラウザ、AI、ツール |
| アイコン | `<i class="ic ic-名前"></i>`。色は文字の色。箱・カード・層・時間軸の中にも置ける。名前：`person` `people` `browser` `phone` `server` `db` `cloud` `robot` `bolt` `code` `terminal` `folder` `file` `gear` `sliders` `clock` `hand` `mail` `send` `search` `pencil` `plus` `eye` `repeat` `refresh` `bulb` `play` `flag` `check` `cross` `alert` `shield` `megaphone` `lock` `key` `chart` `package` `bug` | 種類を一目で分ける。合うものがなければ、その図で SVG を描く |
| ターミナル | `<div class="term"><div class="term-bar"><i></i><i></i><i></i></div><pre><span class="p">$</span> コマンド
<span class="out">出力</span></pre></div>` | 打つコマンドと、その出力 |
| フォルダ | `<div class="folder 色"><span class="folder-name">名前/</span>中身</div>`。入れ子にできる。空なら `empty`（点線）と `<span class="empty-note">` | ディレクトリの中身、何がどこにできるか |
| ファイル | `<div class="file 色"><div class="paper"><b>名前</b><code>中身の1行</code></div></div>` | 設定ファイル、作られるファイル |
| まだないもの | `<div class="file missing"><div class="paper"><b>名前</b><span class="sub">まだない</span></div></div>`（赤の点線） | 指す先がまだない、これからできる |
| 輪 | `.cycle`（`data-start` で最初の箱の角度）に `.node` と `.cycle-center`。線は `data-route="arc"` | くり返し（構図 cycle） |

## 4. 構図の型（layouts/）

`init --layout <名前>` で見本から始める。見本帳（`template/clean/index.html`）で一覧を見られる。

| 名前 | 構図 | 使う時 |
|---|---|---|
| `flow` | `.flow` にアイコンで見せるもの、往復は `data-offset` の行きと帰り、範囲は `.group` | 仕組み・処理の流れ |
| `compare` | `.panel` を上下に2つ（`warn` と `ok` の札）、中はアイコンの横の流れ。違う所だけ色を変える | これまでとこれから、悪い例と良い例 |
| `chart` | `.bars`、目標などの基準線、最も大事な棒を `data-active` | 数の比べ |
| `code-flow` | `.split` の左にコード、右に `.col` の `.thing.side`。`data-focus` と `data-active` のステップをそろえる | コードが何をしているか |
| `shot` | `.split` の左に画像と `.pin`、右に `.notes` | 画面のどこを見るか |
| `sequence` | `.seq` で登場するもの（アイコン）を上に並べ、`.msg` を上から順に | API・ツール呼び出し・認証の往復 |
| `timeline` | `.timeline` に日付の印。今の項目を `data-now` で進める | 脆弱性の経緯、版の移り変わり |
| `cycle` | `.cycle` に箱を3〜5個、弧の線に流れる点。抜ける箱は外に置き、関所 `pass` の線でつなぐ | くり返し・状態の移り変わり |
| `stack` | `.stack` の層を下から積む（`data-at` を下の層ほど小さく）。横に `.stack-side` | 設定の優先順位、層の構造 |
| `grid` | `.grid` のカードを `data-stagger` で出し、`data-now` で注目を移す | いくつもの型・パターン・機能のまとめ |
| `matrix` | `table.matrix` の行を順に出し、見てほしい行を `data-active` | 影響を受ける版と直った版、機能の対応表 |
| `files` | 左にターミナル、右にフォルダの入れ子とファイル。まだないものは点線で、指す線を引く | コマンドが何を作るか、ディレクトリの構成 |
| `parts` | 部品の見本（動かない） | 見た目を確かめる |

- 1枚に載せる箱は多くても7個。それ以上なら図を分ける。やりとりの登場するものは4つまで（縦長で崩れる）、輪の箱は5つまで、一覧のカードは8枚まで、対応表は4列まで。
- 正方形・縦長でも崩れないよう、並べる向きは `.flow`・`.split` に任せ、px の幅を決めない。

## 5. 動きの決まり

- 1ステップ＝1つの意味。見る人が「次に何が起きたか」を1つずつ追えるようにする。
- ステップは読む順（流れの向き）に進める。箱→その箱へ入る線、の順に出す。
- 箱は `up`（既定）か `fade`、線は `draw`（既定）、まとまりと欄は `fade`、強調したい数字や画像の印は `pop`、棒は `grow`、値は `count`。
- 今の話の箱は `data-active` で強調する（その箱の色の輪）。範囲は `"2..4"` のように、次の話に移ったら外す。順に進む「いまここ」（輪・時間軸・一覧）は `data-now` で示す。
- 完成図（PNG）だけでも読めるようにする。通った道や結果（関所の ✓✕、時間軸の印、表の行）は最後まで残す。
- 流れる点は「今ここを通っている」ステップだけ（`data-flow="2..4"`）。1枚で2本程度まで。
- 見出しと補足は動かさない（最初から出しておく）。
- 動きの種類を1枚で3つより増やさない。
- 動かない図（`data-static`）は、どの部品も最初から完成した位置に置く。
