---
title: motion-diagram — アニメーションでわかる1枚の図を作る
sidebar_label: motion-diagram
---

# motion-diagram

仕組みや流れを、1枚の図が順に組み上がっていく形で見せたいときに使います。アイコン・形・線・コード・表などの要素に「何ステップ目に出るか」を付けて書くと、開いたときに自動で1回流れて完成図で止まります。クリックや→・←で1ステップずつ進めることもでき、今どのステップにいるかは図の下の帯に出ます。PNG・GIF・MP4・1ファイルのHTMLに書き出せ、アニメーションなしの図（完成図だけ）も作れます。

わかりやすさを最優先にします。テンプレートはあくまで例で、伝えたい中身に少しでも合わなければ、テンプレートにない形や配置をその図で作ります。既定のcleanは白地の図解で、色で種類を分け、人・サーバー・データベースなどはアイコン、コマンドはターミナル、フォルダやファイルはその形で描きます。大きさは16:9・1:1・4:5・9:16から選び、どの構図も向きを変えて崩れないように作られています。複数枚のスライドやナレーション付きの動画は[motion-deck](motion-deck.md)を使います。

## 導入と前提

hooksを同梱しない単一Skillなので、[`npx skills add`](../../plugins/distribution.md)で導入します。pptxからテンプレートを作るときは、motion-deckの`extract`を使うため、motion-deckも導入します。

```sh
npx skills add https://github.com/yukihito-jokyu/context/tree/main/utils/skills --skill motion-diagram --agent codex claude-code
```

| 項目 | 内容 |
| --- | --- |
| 必要なソフト | Node.js 22以上（npmの依存なし）、Chrome・Chromium・Edgeのいずれか（検査・PNG・GIF・MP4）、FFmpeg（GIF・MP4） |
| 構図の見本 | 流れ・比べる・グラフ・左にコードと右に流れ・画面の説明・やりとり・時間軸・輪・層・一覧・ファイルとフォルダ・対応表の12と、部品の見本 |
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

TLS 1.3 のハンドシェイクを、ブラウザとサーバーのやりとりの図（構図 sequence を土台、テンプレート clean、16:9・1920x1080）にしました。ブラウザとサーバーはアイコンで描き、① ClientHello → ② ServerHello → 両側に「同じ鍵」の札 → 「ここから暗号化」の緑の帯と ③ 証明書・署名・Finished → ④ Finished → 青の ⑤ HTTP の通信（両向き）の7ステップで、自動再生は12.9秒です。鍵の札と暗号化の帯はテンプレートの見本にない形で、図の<style>で作りました。書き出しはPNG、GIF（960x540）、MP4（1920x1080・30fps）、1ファイルのHTML、各ステップの画像です。

**到達点：init から check・export（PNG・GIF・MP4・1ファイルのHTML・各ステップの画像）まで。完成図・各ステップの一覧・MP4の12.5秒の1コマをReadで見て確かめた。ブラウザでの再生の操作（自動再生・ステップ送り・修正の列）、GIFと1ファイルのHTMLを目で見る確認、16:9以外の大きさは未実施。MP4は公開物に版の文字列を残さないため、再エンコードせずにコンテナのメタデータとH.264のSEIを取り除いた。**

### 実行した依頼

```text
motion-diagramを使って、HTTPSの通信が始まるまで（TLSのハンドシェイク）を、ブラウザとサーバーのやりとりの図にしてください。16:9で、PNG・GIF・MP4・1ファイルのHTMLに書き出してください。
```

### 実際の画面

![「HTTPSの通信が始まるまで（TLS 1.3 のハンドシェイク）」の図の各ステップ（0〜7）を4列2段に並べた一覧画像。見出しだけの状態から、青い窓のアイコンのブラウザと橙のラックのアイコンのサーバーが出て、① ClientHello、② ServerHello の矢印が増え、両側に緑の「同じ鍵」の札が出る。続いて緑の点線の帯「ここから暗号化」の中に、錠前の付いた ③ 証明書・署名・Finished、④ Finished、青の両向きの ⑤ HTTP の通信 が順に出る](/skills/motion-diagram/steps.png)

[画像を原寸で開く](pathname:///skills/motion-diagram/steps.png)

書き出しの `--steps`（各ステップの終わりの画面）を並べたもの。完成図だけの画像は tls-handshake.png です。

### 実出力の抜粋

以下は保存した原本の冒頭です。全文は原本から取得できます。

````markdown
# 実行報告：HTTPSの通信が始まるまで

TLS 1.3 のハンドシェイクを、ブラウザとサーバーのやりとり（構図 sequence を土台、テンプレート clean）の動く図にした。大きさは 16:9（1920x1080）、7ステップ、自動再生で 12.9 秒。

## 構図

- ブラウザとサーバーは、四角の箱ではなくアイコン（`.thing`。ブラウザは青の窓、サーバーは橙のラック）で上に並べ、下に縦の点線を引いた。
- やりとりは上から順に矢印で出す（行きは実線、帰りは点線）。
- テンプレートの見本にない形を、この図の `<style>` で2つ足した。
  - ② ServerHello の両側に、緑の「鍵」の札（両方で同じ鍵ができたこと）。
  - ③〜⑤ を囲む緑の点線の帯と「ここから暗号化」の札。暗号化されたやりとりには錠前のアイコンを付けた。
- ⑤ HTTP の通信は主役なので青にし、行き来するので両向きの矢印にした。
- 色は種類ごと：ブラウザ＝青、サーバー＝橙、暗号・鍵＝緑、ふつうのやりとり＝灰。

## 出力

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
- check は「1920x1080、7ステップ、12.9秒／エラー 0件」だった（check.log）
- 完成図の PNG を Read で見て、ブラウザとサーバーがアイコンで描かれ、文字の切れや重なりがなく、鍵の札と暗号化の帯が矢印と重ならないことを確かめた
- steps.png（各ステップを4列2段）を Read で見て、1ステップに1つずつ増えることを確かめた
- ffprobe で、MP4 が 1920x1080・12.9秒・387コマ、GIF が 960x540・194コマであることを確かめた
- 版の文字列を取り除いた MP4 は、387コマすべてを読め、12.5秒の1コマが完成図と同じだった
- 公開フォルダの全ファイルに、手元の絶対パスとブラウザ・エンコーダーの版の文字列がないことを grep で確かめた

## 確認するポイント

自動再生とステップ送りの両方で開き、各ステップで「次に何が起きたか」が1つずつ追えるかを確かめます。完成図（PNG）だけでも内容が読めるかも見ます。正方形や縦長で使うときは、その大きさで完成図を見て、文字が小さすぎないか、線が箱を横切っていないかを確かめます。`check`の合格は、図の内容が正しいことの確認の代わりになりません。

## 正本を読む

詳細な手順と制約は[motion-diagramのSKILL.md](https://github.com/yukihito-jokyu/context/blob/main/utils/skills/media/motion-diagram/SKILL.md)を参照してください。
