# 図の書き方

見た目（どの部品をどう並べるか）はテンプレートの `style.md`。ここは仕組みの説明。

## 目次

1. 構造
2. ステップと動き（data-*）
3. 線（wire）
4. 線の上を流れる点（data-flow）
5. コードの行の強調（data-focus）
6. 自由な動き（Diagram.custom）
7. 画像
8. やってはいけないこと

## 1. 構造

```html
<head>
  <link rel="stylesheet" href="diagram/diagram.css">   <!-- 実行系の土台 -->
  <link rel="stylesheet" href="diagram/player.css">    <!-- 外枠（操作の帯・修正の列）の見た目 -->
  <link rel="stylesheet" href="diagram/kit.css">       <!-- テンプレートの見た目 -->
  <style>/* この図だけの調整 */</style>
</head>
<body>
<main id="diagram" data-size="1920x1080" data-template="clean">
  <h1 class="dg-title">…</h1>
  <div class="dg-stage">…</div>
  <svg class="wires">…</svg>        <!-- 線は最後にまとめる -->
</main>
<script src="diagram/diagram.js"></script>
<script>/* 自由な動きがあればここ（Diagram.custom） */</script>
</body>
```

| 属性（`#diagram`） | 意味 |
|---|---|
| `data-size="1920x1080"` | 大きさ（`init --size` が書く）。実行系が `data-shape`（`wide`・`square`・`tall`）を付け、テンプレートの `.flow`・`.split` が向きを変える |
| `data-template="clean"` | 使っているテンプレート（`update` が読む） |
| `data-static` | 動かない図。どの要素も完成した状態で出る |
| `data-step-frames="45"` | 自動再生での1ステップの長さ（30で1秒） |
| `data-end-hold="60"` | 完成図で止まる長さ（GIF・MP4 の最後） |

- `diagram/` のファイルは編集しない（`update` で配り直す）。図だけの調整は `<style>` に書く。
- 画像は図のフォルダの `images/` に置き、`<img src="images/…">` で読む。書き出した1ファイルの HTML には埋め込まれる。

## 2. ステップと動き（data-*）

| 属性 | 値 | 意味 |
|---|---|---|
| `data-at` | 1以上の整数 | そのステップで現れる。付けない要素は最初（ステップ0）から出ている |
| `data-anim` | 下の一覧から（空白区切りで複数可） | 動き方。既定は箱など `up`、線（`.wire`）は `draw`、SVG の要素は `fade` |
| `data-delay` | フレーム数 | ステップの始まりからの遅れ |
| `data-dur` | フレーム数（既定 24） | `draw` `wipe` `wipe-left` `grow` `grow-y` `count` の長さ |
| `data-ease` | `out`（既定）`in` `in-out` `linear` | 上の補間の緩急 |
| `data-until` | ステップ番号 | そのステップで消える（約10フレーム） |
| `data-active` | `"2"`（2から最後まで）`"2..4"`（4の前まで）`"..3"` | 範囲内は `is-active`、過ぎたら `is-done` のクラス。強調の見た目はテンプレートの CSS |
| `data-now` | `data-active` と同じ | 今の印。範囲内は `is-now`（太い枠と「いま」の札）、過ぎたら `is-done`。輪・時間軸・一覧で「いまここ」を移す。動かない図で印を残すなら `class="is-now"` を直接書く |
| `data-stagger` | フレーム数（既定 6） | 親に付けると、子を順に同じ動きで出す（親の `data-at`・`data-anim` を子が受け継ぐ） |
| `data-to` `data-from` `data-format="plain"` | 数値 | `count` の終点・始点（小数の桁は `data-to` に合わせる。`plain` で桁区切りなし） |

| 動き | 種類 | 向いているもの |
|---|---|---|
| `up`（既定）`down` `left` `right` | ばね。下・上・左・右から | 箱、文、札 |
| `fade` | ばね。透明度だけ | まとまり、背景、控えめな注記 |
| `scale` | ばね。0.85倍から | 図、画像 |
| `pop` | ばね。0.4倍から弾んで | 結論、数字、画像の上の印 |
| `draw` | 補間。SVG の線を描く | 線（既定）、手書きの囲み |
| `wipe` / `wipe-left` | 補間。左から・右から見せる | 表、帯、やりとりの矢印（`.msg`。右から左の `.back` は `wipe-left`） |
| `grow` / `grow-y` | 補間。横（左から）・縦（下から）に伸びる | 棒グラフの棒（`.bar-fill`・`.col-fill`） |
| `count` | 補間。数字を数え上げる | 棒グラフの値、`.big` |

- 実行系は `opacity`・`transform`・`clip-path` をインラインで上書きする。自分で `transform` を付けたい要素は内側に包む。`data-anim` を付ける要素と、`data-active` で見た目が変わる要素は分けてもよい（同じでも動く）。
- 出る前の要素は `visibility:hidden` で場所を取ったまま隠れる（レイアウトが跳ねない）。

## 3. 線（wire）

```html
<svg class="wires">
  <path class="wire" data-link="#a #b" data-label="① リクエスト" data-at="2"/>
</svg>
```

座標は書かない。開いたときの箱の位置から、実行系が線・矢じり・ラベルを作る。

| 属性 | 意味 |
|---|---|
| `data-link="#a #b"` | `#a` から `#b` へ引く（矢じりは `#b` 側）。セレクタは図の中で1つに決まるもの（id がよい） |
| `data-route="elbow"` | 縦横の折れ線。既定はまっすぐ（箱の縦か横の範囲が重なれば水平・垂直に引く） |
| `data-route="arc"` | 輪（`.cycle`）の中の箱どうしを、外へふくらむ弧で結ぶ |
| `data-gate="pass"` / `"block"` | 線の途中の関所（✓ 通る／✕ 止まる）。`block` の線では流れる点が関所で止まる。位置は `data-gate-pos`（0〜1、既定 0.5）。ラベルは関所をよけて置く |
| `data-offset="16"` | 平行にずらす。行きと帰りを同じ値にすると、2本が左右（上下）に分かれる |
| `data-label="…"` | ラベル。横向きの線は上、縦向きの線は右、ずらした線はずらした側の外に置く |
| `data-head="none"` / `"both"` | 矢じりなし／両端 |
| `data-gap="10"` | 箱と線の端のすき間 |
| クラス | `accent` `orange` `purple` `warn` `ok` `dashed`（色と点線。テンプレートの CSS） |

- 矢じりとラベルは、線を描き終えたころに出る。
- 線は開いたときのレイアウトで一度だけ引く。箱を `transform` で動かしても線はついてこない。
- ラベルが箱と重なったら（`check` が知らせる）、箱の間を広げるか、ラベルを短くする。

## 4. 線の上を流れる点（data-flow）

```html
<path class="wire" data-link="#a #b" data-at="2" data-flow="2..4" data-flow-dots="2"/>
```

| 属性 | 意味 |
|---|---|
| `data-flow` | 点を流す範囲（`data-active` と同じ書き方）。値なしは線が描けてから最後まで |
| `data-flow-dots` | 点の数（既定 1） |
| `data-flow-speed` | 線の端から端までのフレーム数（既定 50） |

- 点の色は線のクラス（`accent` など）に合わせる。
- 完成図で止まったあとも流れ続ける（自動再生・ステップ送り）。GIF・MP4 では最後の止まる間も流れる。
- 「今ここを通っている」を見せたいときに使い、1枚で2本程度までにする。

## 5. コードの行の強調（data-focus）

```html
<pre class="code" data-focus="1:1 2:2-3 3:4 6:"><code><span class="k">const</span> …
…</code></pre>
```

- 実行系がコードを1行ずつに分ける（`span.ln`）。色分けの `<span>` は1行の中で閉じる（行をまたがない）。
- `data-focus` は空白区切りの「ステップ:行」。行は `1-3,5` のように書ける。ステップ2で2〜3行目、3で4行目、6（`6:`）で強調なし。ステップなしの `3-4` は最初から。
- 強調がある間は、ほかの行が薄くなる。右の図の `data-active` と同じステップ番号にすると、コードの行と図の箱がそろって動く（構図 code-flow）。
- 色分けのクラス：`k`（予約語）`s`（文字列）`n`（数字）`f`（関数）`c`（コメント）。

## 6. 自由な動き（Diagram.custom）

data-* で書けない動き（決まった経路を動く、複数の要素の連動）は、`diagram.js` の後の `<script>` に書く。

```html
<script>
Diagram.custom((d) => {
  // 準備（一度だけ）：要素を探す
  const gauge = d.$('#gauge-fill');
  return (frame, clock) => {
    // 毎フレーム：frame と d.* だけから見た目を決める（状態を溜めない）
    const p = d.progress(3, { dur: 40 });             // ステップ3の始まりから40フレームで 0→1
    gauge.style.transform = `scaleX(${p})`;
  };
});
</script>
```

| 名前 | 返り値 |
|---|---|
| `frame` | 今のフレーム（ステップの時間軸。止まっている間は変わらない） |
| `clock` | 止まっていても進む時計（流れる点と同じ。繰り返す動きに使う） |
| `d.step` | 今のステップ |
| `d.$(sel)` `d.$$(sel)` | 図の中の要素 |
| `d.start(k)` | ステップ k の始まりのフレーム |
| `d.since(k, delay?)` | ステップ k の始まりからの経過フレーム（前は負） |
| `d.reached(k, delay?)` | 始まったか |
| `d.appear(k, {delay, damping, mass, stiffness}?)` | 始まりで 0→1 に動くばね |
| `d.progress(k, {dur, delay, ease}?)` | 始まりから `dur` フレームで 0→1 |
| `d.interpolate(x, [入力…], [出力…], ease?)` `d.clamp` `d.ease` | 補間（両端は止める） |
| `d.random(seed)` | 種から決まる 0〜1（`Math.random()` の代わり） |

- `setTimeout`・`Date.now()`・`Math.random()`・CSS の `transition` は使わない（書き出しと再生がずれる）。
- 中で例外が出ると `check` がエラーにする。
- 自由な動きがあるときは、完成図で止まったあとも描き続ける（`clock` を使えるように）。

## 7. 画像

- `<figure class="shot"><img src="images/…"></figure>`。上に `.pin`（番号の印）を `style="left:30%; top:40%"` で置ける（画像に対する割合）。
- 箱の中に小さな画像を入れるときは `<img>` に `style="height:48px"` などを付ける。
- 画像の読み込みが終わってから線を引く。読めない画像は `check` がエラーにする。

## 8. やってはいけないこと

- CSS の `animation`・`transition` で動かす（`check` がエラーにする）。
- 線の座標を手で書く（箱を動かすとずれる。`data-link` を使う）。
- 画面の外にはみ出す・文字が箱からあふれる・ラベルと箱が重なる（`check` が知らせる）。
- 1ステップに意味を2つ以上入れる。
