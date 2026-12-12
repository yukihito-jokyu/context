---
title: motion-diagram — アニメーションでわかる1枚の図を作る
sidebar_label: motion-diagram
---

# motion-diagram

仕組みや流れを、1枚の図が順に組み上がっていく形で見せたいときに使います。箱・線・コード・表などの要素に「何ステップ目に出るか」を付けて書くと、開いたときに自動で1回流れて完成図で止まります。クリックや→・←で1ステップずつ進めることもでき、今どのステップにいるかは図の下の帯に出ます。PNG・GIF・MP4・1ファイルのHTMLに書き出せ、アニメーションなしの図（完成図だけ）も作れます。

見た目はテンプレートにそろえます。既定のcleanは白地のすっきりした図解です。大きさは16:9・1:1・4:5・9:16から選び、どの構図も向きを変えて崩れないように作られています。複数枚のスライドやナレーション付きの動画は[motion-deck](motion-deck.md)を使います。

## 導入と前提

hooksを同梱しない単一Skillなので、[`npx skills add`](../../plugins/distribution.md)で導入します。pptxからテンプレートを作るときは、motion-deckの`extract`を使うため、motion-deckも導入します。

```sh
npx skills add https://github.com/yukihito-jokyu/context/tree/main/utils/skills --skill motion-diagram --agent codex claude-code
```

| 項目 | 内容 |
| --- | --- |
| 必要なソフト | Node.js 22以上（npmの依存なし）、Chrome・Chromium・Edgeのいずれか（検査・PNG・GIF・MP4）、FFmpeg（GIF・MP4） |
| 構図の見本 | 流れ・比べる・グラフ・左にコードと右に流れ・画面の説明・やりとり・時間軸・輪・層・一覧・対応表の11と、部品の見本 |
| 見本帳 | テンプレートの`index.html`を開くと、部品と構図の完成図を大きさごとに一覧で見られます |

## 渡す情報

見せたい内容（何がどう動くか、何を伝えたいか）、大きさ、動くかどうか、出力の形式を伝えます。決めなければ、16:9の動く図をPNG・GIF・MP4・1ファイルのHTMLの全部に書き出します。構図は内容から選びます。

## 依頼例

```text
motion-diagramを使って、HTTPSの通信が始まるまで（TLSのハンドシェイク）を、ブラウザとサーバーのやりとりの図にしてください。16:9で、PNG・GIF・MP4・1ファイルのHTMLに書き出してください。
```

## 進め方

1. 内容・大きさ・動くかどうか・出力を確かめ、`init --layout <構図>`で構図の見本から雛形を作ります。
2. 1ステップ＝1つの意味で、要素に`data-at`（何ステップ目に出るか）を付けて書きます。線は座標を書かず、箱どうしを`data-link`でつなぎます。
3. `check`で、はみ出し・文字の切れ・重なり・再生の操作を検査し、完成図を見て確かめます。
4. `export`でPNG・GIF・MP4・1ファイルのHTMLに書き出し、確かめた範囲を報告します。
5. 直したい所があれば、図を開いて`E`で出る左右の列で指示を書きます。左のステップの一覧、`I`（DOM選択）で選んだ要素に指示を溜め、「全部コピー」した文を貼ると、その指示どおりに図を直します。

## 成果物の例

TLS 1.3 のハンドシェイクを、ブラウザとサーバーのやりとりの図（構図 sequence、テンプレート clean、16:9・1920x1080）にしました。7ステップで、ClientHello → ServerHello → 証明書・署名・Finished → Finished → 暗号化した HTTP の通信 の順に矢印が増え、最後に「鍵を決めて相手を確かめるのは1往復」という結論が出ます。自動再生で12.9秒です。書き出しはPNG、GIF（960x540）、MP4（1920x1080・30fps）、1ファイルのHTML、各ステップの画像です。

**到達点：init から check・export（PNG・GIF・MP4・1ファイルのHTML・各ステップの画像）まで。完成図・ステップ4・各ステップの一覧をRead で見て確かめた。ブラウザでの再生の操作（自動再生・ステップ送り・修正の列）、GIF と1ファイルのHTMLを目で見る確認、16:9 以外の大きさは未実施。MP4 は公開物に版の文字列を残さないため、再エンコードせずにコンテナのメタデータと H.264 の SEI を取り除いた。**

### 実行した依頼

```text
motion-diagramを使って、HTTPSの通信が始まるまで（TLSのハンドシェイク）を、ブラウザとサーバーのやりとりの図にしてください。16:9で、PNG・GIF・MP4・1ファイルのHTMLに書き出してください。
```

### 実際の画面

![「HTTPSの通信が始まるまで」の図の各ステップ（0〜7）を4列2段に並べた一覧画像。何もない状態から、ブラウザとサーバーの箱が出て、① ClientHello、② ServerHello、③ 証明書・署名・Finished、④ Finished、青の ⑤ 暗号化した HTTP の通信 の矢印が上から順に増えていき、最後のコマでは下に「鍵を決めて相手を確かめるのは1往復。そのあと HTTP を暗号化して送る」が出る](/skills/motion-diagram/steps.png)

[画像を原寸で開く](pathname:///skills/motion-diagram/steps.png)

書き出しの `--steps`（各ステップの終わりの画面）を並べたもの。完成図だけの画像は tls-handshake.png です。

### 実出力の抜粋

以下は保存した原本の冒頭です。全文は原本から取得できます。

````markdown
# 実行報告：HTTPSの通信が始まるまで

TLS 1.3 のハンドシェイクを、ブラウザとサーバーのやりとり（構図 sequence、テンプレート clean）の動く図にした。大きさは 16:9（1920x1080）、7ステップ、自動再生で 12.9 秒。

## 出力

| 出力 | 場所 | 中身 |
|---|---|---|
| 図の本体 | `<work>/tls-handshake/index.html`（ここでは `index.html`） | 開くと自動で1回流れて完成図で止まる。`P` でステップ送り |
| PNG | `<work>/tls-handshake/out/tls-handshake.png` | 完成図（1920x1080） |
| GIF | `<work>/tls-handshake/out/tls-handshake.gif` | 1回流れて完成図で止まり、繰り返す（幅 960） |
| MP4 | `<work>/tls-handshake/out/tls-handshake.mp4` | 1920x1080、毎秒30コマ、12.9 秒 |
| HTML | `<work>/tls-handshake/out/tls-handshake.html` | 1ファイルの HTML。自動再生とステップ送りの帯付き |
| 各ステップ | `<work>/tls-handshake/out/steps/step-0〜7.png` | ここでは `steps.png` に1枚に並べた |

## ステップの一覧
````

### 成果物を取得する

- [実行報告（Markdown）](pathname:///skills/motion-diagram/output.md#download)
- [書いた図の本体（index.html）](pathname:///skills/motion-diagram/index.html#download)
- [完成図（PNG）](pathname:///skills/motion-diagram/tls-handshake.png#download)
- [動き（GIF）](pathname:///skills/motion-diagram/tls-handshake.gif#download)
- [動き（MP4）](pathname:///skills/motion-diagram/tls-handshake.mp4#download)
- [checkの出力](pathname:///skills/motion-diagram/check.log#download)
- [実際のHTMLをブラウザで開く](pathname:///skills/motion-diagram/tls-handshake.html)
- [実行入力の原本](pathname:///skills/motion-diagram/input.md#download)
- [実行・検証記録（JSON）](pathname:///skills/motion-diagram/execution.json#download)

### 確認した結果

- SKILL.md、references/authoring.md、template/clean/style.md、layouts/sequence.html を読んでから書いた。スキルのフォルダは編集していない
- check を2回実行し、どちらも「1920x1080、7ステップ、12.9秒／エラー 0件」だった（check.log）
- 完成図の PNG とステップ4の画像を Read で見て、文字の切れや重なりがなく、青は ⑤ と結論の語だけであることを確かめた
- steps.png（各ステップを4列2段）を Read で見て、やりとりが1ステップに1つずつ増えることを確かめた
- ffprobe で、MP4 が 1920x1080・12.9秒・387コマ、GIF が 960x540 であることを確かめた
- 版の文字列を取り除いた MP4 は、387コマすべてを読め、12.5秒の1コマが完成図と同じだった
- 全ファイルに手元の絶対パスとブラウザ・エンコーダーの版の文字列がないことを確かめ、公開環境の検査は 0 findings だった

## 確認するポイント

自動再生とステップ送りの両方で開き、各ステップで「次に何が起きたか」が1つずつ追えるかを確かめます。完成図（PNG）だけでも内容が読めるかも見ます。正方形や縦長で使うときは、その大きさで完成図を見て、文字が小さすぎないか、線が箱を横切っていないかを確かめます。`check`の合格は、図の内容が正しいことの確認の代わりになりません。

## 正本を読む

詳細な手順と制約は[motion-diagramのSKILL.md](https://github.com/yukihito-jokyu/context/blob/main/utils/skills/media/motion-diagram/SKILL.md)を参照してください。
