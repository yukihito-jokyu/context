---
title: write-article — 伝えたい流れから記事を書く
sidebar_label: write-article
---

# write-article

記事を書きたいときに使います。見出しの枠を先に決めるのではなく、「誰に、何を、どんな順で、どんな気持ちで伝えたいか」という流れを先に聞き、その流れに沿って書きます。書く前に必要なことを探索的に調べて`research.md`に残し、調べた内容を専門用語を使わない普通の言葉で説明します。記事に使う図は[motion-diagram](../media/motion-diagram.md)で作ります。

調べてわかりやすく教えてもらうだけ、記事用の図を作るだけの使い方もできます。

## 導入と前提

hooksを同梱しない単一Skillなので、[`npx skills add`](../../plugins/distribution.md)で導入します。図を作るときはmotion-diagramも導入します。

```sh
npx skills add https://github.com/yukihito-jokyu/context/tree/main/utils/skills --skill write-article --skill motion-diagram --agent codex claude-code
```

## 渡す情報

題材、読んでほしい人、読み終わって持ち帰ってほしいこと、話し始めたいところ、自分の体験、口調を伝えます。足りない分はスキルが聞きます。記事を置くフォルダも伝えます。

## 依頼例

```text
write-articleを使って、motion-diagramスキルを紹介する記事を書いてください。
```

## 進め方

1. 記事ごとのフォルダを決めます。`research.md`・`article.md`・`figures/`をここにまとめます。
2. 伝えたい流れを聞き、短く言い直して確かめます。
3. 流れの中で読者が引っかかりそうな所を問いにして調べ、出典付きで`research.md`に残します。
4. 調べた内容を普通の言葉で説明し、流れを変えたほうがよい点があれば聞きます。
5. 図が効く所を確かめ、motion-diagramで図を作ってPNG・GIFに書き出します。
6. 流れに沿って`article.md`を汎用Markdownで書き、図と出典を付けます。

## 成果物の例

motion-diagramスキルを紹介する記事を、依頼に書いた流れ（完成図へのもやもや → TLSの図を作った体験 → 真ん中で「1ステップ＝1つの意味だと読む順番を図が教えてくれる」 → 書き方 → checkと書き出し → まとめ）の順に、です・ます調で書きました。書く前にmotion-diagramの正本を読み、initとcheckを実際に動かし、TLS 1.3の順番をRFC 8446で確かめて、出典付きでresearch.mdに残しました。記事の真ん中には、motion-diagramで作ったTLS 1.3のハンドシェイクの図（16:9・clean・7ステップ）をGIFで置いています。

**到達点：手順1〜6すべて。ユーザーへの質問はできないため、流れの答えは依頼文から使い、手順4の説明（流れを変えるかの確認を含む）・図の置き場所の確認・直したい所の質問は、聞く内容をoutput.mdに書いて流れを変えずに進めた。図はブラウザでの自動再生とステップ送りを手で操作する確認は未実施。**

### 実行した依頼

```text
write-articleを使って、motion-diagramスキルを紹介する記事を書いてください。

伝えたい流れ：
- 読んでほしい人：技術記事やドキュメントに図を入れたいが、静止画の図だと説明が伝わりきらないと感じているエンジニア
- 持ち帰ってほしいこと：「図はステップで組み立てると伝わる。motion-diagramなら1枚のHTMLを書くだけでPNG・GIFまで出せる」
- 話し始め：「矢印だらけの完成図を見せられても、どこから読めばいいかわからない」という自分のもやもやから入りたい
- 一番伝えたいこと：真ん中あたりで、1ステップ＝1つの意味で要素が順に現れると、読む順番を図が教えてくれる、と言いたい
- 自分の体験：TLSのハンドシェイクの図を作ったとき、完成図だけだと矢印の順番が伝わらなかったが、ステップにしたら一目で追えた
- 口調：です・ます、少しくだけた感じ

図は1枚、記事の真ん中に置いてください。
```

### 実際の画面

![記事に置いた「TLS 1.3 のハンドシェイク」の図の各ステップ（0〜7）を4列2段に並べた一覧画像。見出しだけの状態から、クライアントとサーバーの箱が出て、① ClientHello、② ServerHello、③ 証明書と Finished、④ Finished、⑤ アプリのデータ の矢印が上から1本ずつ増え、最後のコマで「1ステップ＝矢印1本。どこから読むかは図が教えてくれる」が出る](/skills/write-article/steps.png)

[画像を原寸で開く](pathname:///skills/write-article/steps.png)

記事の真ん中に置いた図の各ステップ。記事にはGIF（tls-handshake.gif）を貼っています。

### 実出力の抜粋

以下は保存した原本の冒頭です。全文は原本から取得できます。

````markdown
# 図は「完成図」より「組み立てる順番」で伝わる：motion-diagram で1枚の HTML から PNG・GIF まで

## 矢印だらけの完成図、どこから読めばいいんでしょう

技術記事やドキュメントで、矢印がたくさん引かれた完成図を見せられて、手が止まったことはありませんか。

箱がいくつも並んで、矢印もたくさん。全部の情報は載っているはずなのに、どこから読めばいいのかわからない。結局、本文を読みながら「この矢印はどれのことだろう」と図の中を探しにいくことになります。

正直に言うと、これは自分もずっともやもやしていたところです。

## TLS のハンドシェイクを描いたときの話

TLS のハンドシェイクの図を作ったことがあります。クライアントとサーバーの間を、メッセージが行ったり来たりするあれです。

ところが、完成図だけだと矢印の順番が伝わりませんでした。どの矢印が先でどれが後なのかが、一目ではわからないんですね。

````

### 成果物を取得する

- [書いた記事（Markdown）](pathname:///skills/write-article/article.md#download)
- [集めた情報（research.md）](pathname:///skills/write-article/research.md#download)
- [実行報告（Markdown）](pathname:///skills/write-article/output.md#download)
- [記事の図（GIF）](pathname:///skills/write-article/tls-handshake.gif#download)
- [記事の図の完成図（PNG）](pathname:///skills/write-article/tls-handshake.png#download)
- [図のcheckの出力](pathname:///skills/write-article/check.log#download)
- [実際のHTMLをブラウザで開く](pathname:///skills/write-article/tls-handshake.html)
- [実行入力の原本](pathname:///skills/write-article/input.md#download)
- [実行・検証記録（JSON）](pathname:///skills/write-article/execution.json#download)

### 確認した結果

- research.mdの出典は、リポジトリからの相対パスとRFC 8446のURLだけで、確認日が付いている
- article.mdの段の順番と口調が、input.mdの流れ（話し始め・真ん中の主張・体験・です・ます）に沿っている
- output.mdに、専門用語を使わない普通の言葉での説明（手順4）が入っている
- 図のcheckは「1920x1080、7ステップ、12.9秒／エラー 0件」だった（check.log）
- steps.png（各ステップを4列2段）を見て、矢印が1ステップに1本ずつ増え、最後に結論の一言が出ることを確かめた
- 公開フォルダの全ファイルに、手元の絶対パスとブラウザの版の文字列がないことをgrepで確かめた

## 確認するポイント

記事の順番と語り口が、自分が話した流れのままになっているかを確かめます。事実には`research.md`の出典が付いているか、体験談が作り話で補われていないかも見ます。図は、その段で言いたいことを1枚で伝えているかを確かめます。

## 正本を読む

詳細な手順と制約は[write-articleのSKILL.md](https://github.com/yukihito-jokyu/context/blob/main/utils/skills/documentation/write-article/SKILL.md)を参照してください。
