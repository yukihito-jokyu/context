---
name: motion-diagram
description: アニメーションでわかる1枚の図を HTML で作る。箱と線の図（仕組み、流れ、往復のやりとり、時間軸、くり返し、層、一覧、対応表、比較、グラフ、左にコード・右に流れ、画面の説明）を、ステップごとに要素が現れる形で組み立てる。開くと自動で1回流れて完成図で止まり、クリックや→で1ステップずつ進めることもでき、今のステップは図の下の帯に出る。線の上を流れる点、コードの行の強調、自由な動きも書ける。アニメーションなしの図（完成図だけ）も作れる。見た目はテンプレート（既定の clean は白地のすっきりした図解）にそろえ、大きさは 16:9・1:1・4:5・9:16 から選ぶ。PNG・GIF・MP4・1ファイルの HTML に書き出す。「図を作って」「図解して」「動く図」「アニメーションの図」「仕組みを1枚の図に」「構成図」「フロー図」「motion-diagram」で使う。既存の図（index.html と diagram/ のあるフォルダ）の修正、「motion-diagram の図を直してください。」で始まる貼られた指示、図のテンプレートを作る・直す（言葉の依頼や pptx から）ときにも使う。複数枚のスライドやナレーション付きの動画は motion-deck。
compatibility: Node.js 22以上（npmの依存なし）。検査と書き出しに Chrome/Chromium/Edge、GIF・MP4 に FFmpeg。pptx からテンプレートを作るときは隣の motion-deck スキルの extract（と LibreOffice）。
---

# motion-diagram

1枚の図を「ステップ」で組み立てる。motion-deck の考え方（画面はフレームの関数、動きはばねと補間）を借りた、ナレーションのない小さな版。
`<motion-diagram>`をこの SKILL.md のあるフォルダとして、すべて次の形で呼ぶ。

```console
node "<motion-diagram>/scripts/diagram.mjs" <command> <図のフォルダ> [options]
```

## 最初に守ること

1. **見た目はテンプレートの `template/<名前>/style.md` に従う**（既定は[clean](template/clean/style.md)）。部品は `motion/kit.css` のものを使い、図を書くときに新しい見た目を発明しない。新しい見た目は「テンプレートを作る・直す」の手順でだけ作る。
2. **画面はフレームの関数。** CSS の `transition`・`@keyframes`、`setTimeout` で動かさない。動きは `data-at` と `data-anim` で書き、書けない動きは `Diagram.custom` で書く（`check` が CSS の動きをエラーにする）。
3. **1つの図で「自動再生」と「ステップ送り」の両方になる。** 作り分けない。

## 手順

図ではなくテンプレート（見た目の型）を作る・直すよう頼まれたら、下の「テンプレートを作る・直す」に進む。

### 0. 決める

主題、何を伝える図か（見た人が持ち帰る一言）、構図、大きさ、動くか動かないか、出力（PNG・GIF・MP4・HTML）、置き場所を確かめる。会話から分かることは聞き直さない。
決まっていなければ：大きさは 16:9、動く図、出力は全部、テンプレートは clean。構図は内容から選ぶ（テンプレートの style.md の「構図の型」）。

### 1. 雛形を作る

```console
node "<motion-diagram>/scripts/diagram.mjs" init <フォルダ> --title "題名" --layout <構図> [--size 16:9|1:1|4:5|9:16|1920x1080] [--static] [--template clean]
```

`index.html`（構図の見本）と `diagram/`（実行系・外枠の見た目・テンプレートの見た目）ができる（見本が画像を使えば `images/` も）。`diagram/` は編集しない。`--static` は見本から動きの属性を外し、アニメーションなしの図にする。見本の中身は書き換えるが、構図と部品の使い方は流用する。
構図の一覧は style.md にある。見た目を一覧で見たいときは、テンプレートの見本帳 `template/<名前>/index.html` を開く。

### 2. 図を書く（index.html）

[図の書き方](references/authoring.md)を必ず読んでから書く。要点：

- 要素に `data-at="ステップ"` と `data-anim`。付けない要素は最初から出ている。1ステップ＝1つの意味。
- 線は座標を書かず、`<svg class="wires">` の中に `<path class="wire" data-link="#a #b">`。ラベル・矢じり・折れ線・平行のずらしは属性で。
- 今の話の箱は `data-active="2..4"`、線の上を流れる点は `data-flow`、コードの行は `pre.code` の `data-focus`。
- data-* で書けない動きは `Diagram.custom`（`diagram.js` の後の `<script>`）。
- この図だけの調整は `<head>` の `<style>`。画像は `images/` に置く。

### 3. 検査して、見て確かめる

```console
node "<motion-diagram>/scripts/diagram.mjs" check <フォルダ>
node "<motion-diagram>/scripts/diagram.mjs" export <フォルダ> --png --steps
```

- `check` は次を調べる。エラー0件まで直す。
  - 図：属性の誤り、つなぐ先のない線、読めない画像、CSS の動きの混入、`Diagram.custom` の例外、各ステップの終わりでの画面からのはみ出し・文字の切れ・箱とラベルの重なり。
  - 再生の画面：操作の帯（ステップの数だけの点）、→・←・End・P のキー、修正の列（最初から開いている、E で隠す、I で DOM選択、Esc でやめる）。
- `out/<名前>.png`（完成図）と `out/steps/step-<番号>.png`（各ステップ）を **Read で見て**、テンプレートの見た目になっているか、ステップの順で話が追えるかを確かめる。

### 4. 書き出す

```console
node "<motion-diagram>/scripts/diagram.mjs" export <フォルダ>            # 全部
node "<motion-diagram>/scripts/diagram.mjs" export <フォルダ> --gif --png # 選ぶ
```

| 出力 | 場所 | 中身 |
|---|---|---|
| PNG | `out/<名前>.png` | 完成図。`--scale 2` で2倍の解像度、`--steps` で各ステップも |
| GIF | `out/<名前>.gif` | 1回流れて完成図で止まり、繰り返す。毎秒15コマ、幅は `--gif-width`（既定960） |
| MP4 | `out/<名前>.mp4` | 毎秒30コマ、図と同じ大きさ |
| HTML | `out/<名前>.html` | CSS・JS・画像を埋め込んだ1ファイル。自動再生とステップ送りの帯は付き、修正の列は出ない |

動かない図（`data-static`）は PNG と HTML だけ。

### 5. 渡す

`open "<フォルダ>/index.html"` で見られる。

- 図の下の帯：「自動再生／ステップ送り」の切り替え、◀ 戻る、ステップの点（済んだ所は薄い青、今は大きな青。押すとそのステップへ）、「ステップ 2 / 5」、▶ 進む、↻ 最初から。自動再生中に ◀ ▶ を押すと、今見えているステップからステップ送りに移る（帯は書き出しに写らない）。
- 自動再生：開くと1回流れて完成図で止まる。クリック・Space・`R` でもう一度。
- ステップ送り：`P` で切り替え（`?mode=step` で最初から）。クリック・→・Space で次、← で戻る、`Home` で最初、`End` で完成図。

渡すときは、直したい所の伝え方も案内する：`index.html` を開くと左右に修正の列が出る（`E` で出し入れ）。`I`（DOM選択）で図の要素を、左のステップの「＋」でステップ全体を、「図全体を対象にする」で図全体を選び、指示を書いて溜め、「全部コピー」した文をそのまま貼ってもらう。

### 6. 貼られた指示で直す

「motion-diagram の図を直してください。」で始まる文が貼られたら、`## 番号`ごとに直す。

- **要素**：`図:` のフォルダの `index.html` で、セレクタ（`#id` か `main#diagram > …`）をたどる。属性と文字で同じ要素かを確かめる（要素を足し引きしたあとはセレクタがずれることがある）。線は `data-link` で見分ける。`見ていた画面` は指示を書いたときのステップで、手がかりにすぎない。直すのは要素そのもので、ステップごとに見た目を分けるのは指示がそれを求めているときだけ。
- **ステップ全体**：そのステップで出るもの（`data-at` がその番号の要素、`data-focus`・`data-flow` のその番号）。順番や速さの指示なら、`data-at` の付け替え、`data-delay`、`#diagram` の `data-step-frames` で直す。
- **図全体**：構図を変えるときもテンプレートの style.md の「構図の型」から選ぶ。
- 直したら `check` と `export --png --steps` で確かめ、PNG を見る。
- 報告では、どの指示をどう直したかを番号ごとに伝え、ページを再読み込みして確かめ、済んだ指示を「×」か「全部消す」で消すよう案内する。

## テンプレートを作る・直す

テンプレートは `template/<名前>/` に置く見た目の型（`motion/kit.css`・`style.md`・構図の見本 `layouts/`・見本帳 `index.html`、必要なら `motion/assets/`）。作ったら `init --template <名前>` で図に使う。操作の帯と修正の列の見た目はテンプレートに関係なく `template/base/player.css`。

| 頼まれたこと | 手順 |
|---|---|
| 言葉の依頼から作る（「紺色で落ち着いた図のテンプレートを作って」など） | [会話からテンプレートを作る](references/template-from-talk.md)。AI が選択肢を示して質問し、見本帳を見せ、指摘で直す |
| pptx から作る | [pptx からテンプレートを作る](references/template-from-pptx.md)（取り出しは motion-deck の `extract`） |
| 作ったテンプレートを直す | [会話からテンプレートを作る](references/template-from-talk.md)の「指摘で直す」 |
| 見た目を一覧で見る（見本帳） | `template/<名前>/index.html` を開く（大きさを切り替えられ、押すとその見本を再生の画面で開く） |
| 見本を全部検査し、見本帳を撮る | `catalog <作業フォルダ> [--template <名前>] [--sizes 16:9,1:1,9:16]`。`layouts/` の見本をその場で各大きさにして `check` と同じ検査をし、見本帳を `<作業フォルダ>/catalog.png` に撮る |

clean は、直すよう明示されたときだけ直す。`catalog` の画像はスキルの外の作業フォルダに作る。

## 報告

- 出力の場所、大きさ、構図、ステップ数と長さ（動く図）。
- `check` の結果と、PNG を見て確かめた範囲。
- 開き方（下の帯、自動再生とステップ送り、`P` での切り替え）と、修正の列での直し方。

## 気をつけること

- `diagram/` と `out/` は生成物。手で編集しない。実行系（`runtime/`）・外枠の見た目（`template/base/`）・テンプレートの見た目（`template/<名前>/motion/`）を直したら、そのテンプレートを使う図ごとに `update <フォルダ>` で `diagram/` を配り直し、`check` する（`index.html` は触らない）。
- 線は箱の位置から一度だけ引く（開いたときのレイアウト）。箱を `transform` で動かしても線はついてこない。
- 修正の列の指示は、図のフォルダごとにブラウザに保存される（コピーしても消えない）。

## 同梱物

| パス | 中身 | 読むとき |
|---|---|---|
| `references/authoring.md` | 構造、data-*、線、流れる点、コードの強調、`Diagram.custom`、画像 | 図を書く・直すとき（必ず） |
| `references/template-from-talk.md` | 質疑応答でテンプレートを作る手順と、指摘で直す手順 | テンプレートを作る・直すとき（必ず） |
| `references/template-from-pptx.md` | pptx からテンプレートを作る手順 | pptx から作るとき（必ず） |
| `scripts/diagram.mjs` | `init` `check` `export` `update` `catalog` | 実行、改修 |
| `runtime/diagram.js` | 実行系（ステップの時間軸、動き、線、流れる点、コードの強調、`Diagram.custom`、自動再生とステップ送りと操作の帯、修正の列、書き出し用の `window.__diagram`） | 実行系を直すとき |
| `runtime/diagram.css` | 土台（画面に合わせる、線の置き場、書き出しのときの配置） | 実行系を直すとき |
| `template/base/player.css` | 外枠の機能（操作の帯・修正の列）の見た目。どのテンプレートでも同じに当たる | 外枠の見た目を直すとき |
| `template/clean/style.md` | 見た目の決まり：骨格、色と文字、部品の一覧、構図の型、動きの決まり | clean の図を書く・直すとき（必ず） |
| `template/clean/motion/kit.css` | 今の見た目：色の変数、文字、部品（箱・線・札・コード・グラフ・画像の目印） | 見た目・部品を直すとき |
| `template/clean/layouts/` | `init` で配る構図の見本12（部品の見本 parts を含む）（`images/` は見本の画像）。テンプレートの中でそのまま開ける | 見本を変えるとき |
| `template/clean/index.html` | clean の見本帳（部品と構図を一覧で見る。人が見るためのもので、実装では読まない） | 見た目を確かめるとき |
| `template/<名前>/` | clean と同じ形の別のテンプレート（`init --template <名前>` で使う）。pptx から作ったものは元の pptx を `source.pptx` として同封する（git の対象外） | そのテンプレートの図を書くとき |
