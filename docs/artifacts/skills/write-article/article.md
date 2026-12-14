# 図は「完成図」より「組み立てる順番」で伝わる：motion-diagram で1枚の HTML から PNG・GIF まで

## 矢印だらけの完成図、どこから読めばいいんでしょう

技術記事やドキュメントで、矢印がたくさん引かれた完成図を見せられて、手が止まったことはありませんか。

箱がいくつも並んで、矢印もたくさん。全部の情報は載っているはずなのに、どこから読めばいいのかわからない。結局、本文を読みながら「この矢印はどれのことだろう」と図の中を探しにいくことになります。

正直に言うと、これは自分もずっともやもやしていたところです。

## TLS のハンドシェイクを描いたときの話

TLS のハンドシェイクの図を作ったことがあります。クライアントとサーバーの間を、メッセージが行ったり来たりするあれです。

ところが、完成図だけだと矢印の順番が伝わりませんでした。どの矢印が先でどれが後なのかが、一目ではわからないんですね。

そこで、矢印を1本ずつ順に出すステップの形にしてみました。すると、一目で追えるようになりました。

## 1ステップに1つの意味。読む順番は図が教えてくれる

ここが今回一番伝えたいところです。

**1ステップに1つの意味だけを載せて、要素を順に出していく。そうすると、読む順番を図のほうが教えてくれます。**

下の図は、TLS 1.3 のハンドシェイクを1ステップに矢印1本ずつで組み立てたものです。

![1ステップ＝矢印1本。どこから読むかは図が教えてくれる](tls-handshake.gif)

ClientHello、ServerHello、証明書と Finished、クライアントの Finished、そしてアプリのデータ。この並びは RFC 8446 の流れに沿っています（RFC では「鍵の交換」「サーバー側の設定」「認証」の3つの段階として説明されています）。完成図として一度に見ると5本の矢印が並んでいるだけですが、1本ずつ出てくると「次はサーバーが返すんだな」と目が勝手に追いかけてくれます。

ちなみに、完成図を捨てるわけではありません。この図も最後は完成図で止まりますし、完成図だけを見ても読めるように作っています。完成図に「組み立てる順番」を足す、くらいの感覚です。

## motion-diagram なら、書くのは HTML 1枚だけ

こういう図を毎回手で GIF にするのはさすがに大変です。そこで使っているのが **motion-diagram** という、アニメーションでわかる1枚の図を HTML で作るスキルです。

書くのは、図のフォルダの `index.html` だけです。

```console
node scripts/diagram.mjs init figures/tls-handshake --title "TLS 1.3 のハンドシェイク" --layout sequence --size 16:9
```

`init` で雛形ができるので、あとは要素に「何ステップ目で出すか」を書いていきます。

```html
<div class="msg" style="--a:1; --b:2" data-at="2" data-anim="wipe">① ClientHello</div>
<div class="msg back" style="--a:1; --b:2" data-at="3" data-anim="wipe-left">② ServerHello</div>
```

`data-at` がそのステップで現れるという意味で、`data-anim` が出方です。箱と箱をつなぐ線も座標は書かず、「どこからどこへ」だけを書けば線と矢じりを引いてくれます。

ちなみに「1ステップ＝1つの意味」は、自分の思い込みではなく、motion-diagram の見た目の決まりにもそのまま書かれています。「1ステップに意味を2つ以上入れる」は、やってはいけないことの一覧に入っています。

開いた図は、自動で1回流れて完成図で止まります。クリックや → キーで1ステップずつ進めることもできて、`P` で切り替えられます。同じ1枚が、記事用の動く図にも、説明しながら進める図にもなるわけです。

## check で崩れを見つけて、PNG と GIF に書き出す

書いたら `check` にかけます。

```console
node scripts/diagram.mjs check figures/tls-handshake
```

属性の書き間違いや、つなぐ先のない線を調べ、さらに各ステップの終わりの画面で、はみ出し・文字の切れ・箱とラベルの重なりがないかを見てくれます。上の TLS の図では「7ステップ、12.9秒、エラー 0件」でした。

試しに、CSS の `transition` で箱を動かそうとしてみると、ちゃんと怒られます。

```text
エラー 1件
  - CSS の animation・transition は使わないでください（data-anim で動かす）: …
```

動きをすべて「何フレーム目にどう見えるか」で決めているので、ブラウザで見たときと書き出した GIF がずれない、という作りです。

あとは書き出すだけです。

```console
node scripts/diagram.mjs export figures/tls-handshake --png --gif --steps
```

完成図の PNG、記事に貼れる GIF（毎秒15コマ、幅960px）、それに各ステップの PNG まで出てきます。ほかに MP4 や、1ファイルにまとめた HTML にも書き出せます。必要なのは Node.js 22 以上と Chrome、GIF や MP4 を作るなら FFmpeg です。

## まとめ

- 矢印だらけの完成図は、情報は全部あっても読む順番が伝わりにくい。
- 1ステップに1つの意味で要素を順に出すと、読む順番を図が教えてくれる。
- motion-diagram なら、HTML を1枚書いて `check` して `export` するだけで、PNG と GIF まで出せる。

次に図を描くときは、完成図を描き終えたあとに「これ、どの順番で見てほしいんだっけ」と一度だけ考えてみてください。その順番を `data-at` に書けば、もうステップの図になっています。

## 参考

- motion-diagram の SKILL.md（手順、書き出しの形式、必要なもの）：utils/skills/media/motion-diagram/SKILL.md
- 図の書き方（`data-at`・`data-anim`・線の書き方）：utils/skills/media/motion-diagram/references/authoring.md
- clean テンプレートの決まり（「1ステップ＝1つの意味」「完成図だけでも読めるようにする」）：utils/skills/media/motion-diagram/template/clean/style.md
- 書き出しの中身（GIF は毎秒15コマ・幅960px）：utils/skills/media/motion-diagram/scripts/diagram.mjs
- RFC 8446 The Transport Layer Security (TLS) Protocol Version 1.3, Section 2：https://www.rfc-editor.org/rfc/rfc8446#section-2
