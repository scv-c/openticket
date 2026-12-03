<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../docs/design/icon/mark/lockup-horizontal-dark.svg">
    <img src="../../docs/design/icon/mark/lockup-horizontal.svg" alt="Open ticket" height="40">
  </picture>
</p>

[English](../../README.md) · [简体中文](README_zh-Hans.md) · [繁體中文](README_zh-Hant.md) · [Español](README_es.md) · [Français](README_fr.md) · [Bahasa Indonesia](README_id.md) · **日本語** · [한국어](README_ko.md) · [Русский](README_ru.md) · [Tiếng Việt](README_vi.md) <!-- synced with README.md blob ff96eea59813ae06f8ea35e035d191b8c7a94b0b -->

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](../../LICENSE) [![Node 24 or newer](https://img.shields.io/badge/node-%3E%3D24-339933)](../../package.json) [![Tests](https://github.com/scv-c/openticket/actions/workflows/test.yml/badge.svg)](https://github.com/scv-c/openticket/actions/workflows/test.yml)

> Open ticket, Manage projects with AI!

Open ticket は、あなたと AI が Claude デスクトップアプリのプレビュー画面やブラウザで一緒に見るタスクボードです。コメントを書く、カードを動かす、期限を変えるといったボード上の操作は、**すでに開いている** AI との会話が待ち受けていれば、1秒以内にそこへ届きます。AI はスキルファイルに書かれたコマンドを呼び出してボードを操作し、その結果はすぐ画面に表示されます。チケットはどれも、プロジェクトの中にあるただのテキストファイルです。

<p align="center"><img src="../../docs/images/how-it-works.svg" width="560" alt="1往復の流れ：ボードでの操作はローカルサーバーを通って宛先の AI との会話に届き、AI がコマンドで応えるとすぐにボードに表示され、チケットはどれもプロジェクト内のテキストファイルのまま残ります"></p>

**チケットも履歴も、お使いのコンピューターにあるただのファイルです**。アカウントもクラウドもトラッキングもなく、Open ticket は Node だけで動き、インストールが必要なパッケージはありません。サーバーは `127.0.0.1` でしか接続を受け付けず、自分から外へ送ることはありません。`openticket/config.local.json` で決めたコマンドやアドレスにボードで起きたことを渡すのは、`openticket serve --allow-delivery` で起動したときか `OPENTICKET_ALLOW_DELIVERY=1` を設定したときだけなので、人から受け取ったボードのフォルダに入っているコマンドが勝手に動くことはありません。画面からインターネットに通信することもなく、フォントもコードに同梱されています。AI がボードを読むと、読んだ内容はその会話のほかの内容と同じく、お使いの AI サービスに送られます。

![ボード：4列に並んだカード。自分が見ているカードは青い枠、サーバー開発者の AI が見ているカードは緑の枠](../../docs/images/board.png)

## クイックスタート

Node 24 以上が必要です。

```bash
git clone https://github.com/scv-c/openticket
cd openticket
npm run demo
```

**このターミナルは開いたままにしてください**。これがボードのサーバーで、Ctrl+C で止まります。<http://127.0.0.1:4519> を開き、「할 일」「진행 중」「확인 필요」「끝남」の4列、つまり「やること」「進行中」「確認待ち」「完了」の列に、全部で6枚のカードが見えれば**成功です**。

### AI をつなぐ

1. **もう一つ**ターミナルを開き、`npm run demo` が作ったデモ用フォルダで Claude Code を起動します。`cd openticket/demo` のあと `claude` です。Claude デスクトップアプリの場合は、代わりに `demo` フォルダを開きます。
2. 次の一行を貼り付けます。待ち受けとは、ボードで起きることを待つコマンドを AI がバックグラウンドで動かし続けている状態のことです。

   ```
   ボードを開いて、企画担当として待ち受けを始めて
   ```

3. AI は、デモがあらかじめフォルダに置いたスキルファイルに従って動きます。サーバーはもう動いているので、AI は新たにサーバーを起動せず、そのサーバーに接続して待ち受けを始め、`?session=…` で終わるリンクを教えてくれます。session とは、開いている AI との会話ひとつのことです。このリンクで画面がその会話に結びつきます。
   - Claude デスクトップアプリでは、プレビュー画面がリンクを自動で開きます。
   - ターミナルの場合は、リンクをブラウザのアドレスバーに貼り付けます。見失ったら、AI に `openticket url` をもう一度実行するよう頼んでください。
4. T-12 のカード「로그인 화면 기획」でコメントのピンをクリックし、企画担当に質問する「기획자에게 묻기」を選んで、`ボタンの文言を短くしてください` と送ります。1秒以内に会話が目を覚まし、続いてそのカードに答えを書き込みます。

ボード右上に「AI가 듣는 중」、つまり AI が待ち受け中だという表示が出て、コメントの下に返事が現れれば**成功です**。

うまくいかないときは、クローンした `openticket` フォルダのルートで Claude Code かほかのコーディングエージェントを開き、次の文を貼り付けてください。

```
docs/readme/README_ja.md と skills/openticket/SKILL.md を読んで Open ticket のデモを起動し、スキルで自分自身をつないでから、私がどこをクリックすればいいか教えて。
```

スキルの原本は `skills/openticket/` にあります。`init` とデモがこれを各プロジェクトの `.claude/skills/openticket/` にコピーします。Claude Code はそこでスキルを探します。

## 1往復の仕組み

```
画面で操作する → サーバーが記録する → 開いている AI との会話が目を覚ます → AI がコマンドで応える → 画面に表示される
```

- 待ち受けを始めると、AI は `openticket wait` をバックグラウンドで動かしたままにします。何か操作すると、サーバーは何が起きたかを一行で伝えてそのコマンドを終わらせます。バックグラウンドのコマンドが終わったので、Claude Code が会話を起こします。
- ボードと会話の間には、クラウドも MCP コネクターもありません。MCP はあえて使っていません。いちばん大事なのは画面での操作が AI に届くことですが、MCP にはサーバーが開いている会話を起こしたり、会話を新しく始めさせたりする手段がないからです。Open ticket のサーバーはすべてのイベントを順番に保存しているので、しばらく待ち受けを止めていた AI も、また待ち受けを始めればすぐに見逃した分を読み取ります。
- AI 自身が行った変更では、どの会話も起こされません。そのため、AI 同士が互いを起こし合ってループすることはありません。

## なぜ作ったのか

- **すでに開いている会話に届く**。カードごとに新しいエージェントを立ち上げることはしません。
- **カードの移動だけではない**。コメント、日付の変更、選択、承認もすべて会話に届きます。
- **指させば「これ」で通じる**。相手がどのカードを見ているかが人にも AI にも見えるので、「これを金曜に延ばして」がそのまま通じます。
- **「自分の番」がやることを教えてくれる**。画面上部の「내 차례」チップを押すと、待っている「選ぶ」「答える」が表示されます。終わった作業を自分で確認する設定にすれば、「承認する」もここに届きます。
- **チケットはファイル**。`openticket/tickets/` の Markdown と `openticket/images/` の WebP 画像は、アプリがなくても読めます。
- **スクリーンショットは軽く、インストールも不要**。貼り付けたり添付したりした PNG 画像は、Open ticket が自前で WebP に変換します。たいてい元の半分以下のサイズになり、1 MB を超えるものは縮小します。上限内の WebP はそのまま保存し、JPEG などほかの形式は理由を示して受け付けません。
- **小さくて速い**。依存パッケージはゼロで、画面での操作は1秒以内に開いている会話に届きます。

## 4つの画面

| 画面 | 見えるもの | |
|---|---|---|
| ボード `/` | 列ごとのカード。「自分の番」から、その場で選択・承認・回答 | <img src="../../docs/images/turn.png" width="320" alt="ボードで「自分の番」を開いたところ"> |
| チケット `/detail.html?id=T-12` | 概要、手順、確認したことと確認していないこと、決めること、画像、コメント | <img src="../../docs/images/detail.png" width="320" alt="チケットの詳細"> |
| スケジュール `/gantt.html` | マイルストーンから各 task までの期間バー。閲覧用 | <img src="../../docs/images/gantt.png" width="320" alt="スケジュール"> |
| メンバー `/people.html` | 人と AI の役割ごとの担当カードと、その AI が待ち受け中かどうか | <img src="../../docs/images/people.png" width="320" alt="メンバー"> |

## AI にはこう話しかける

| こう言うと | 起きること |
|---|---|
| 「ボードを開いて待ち受けを始めて」 | 必要ならサーバーを起動し、ボードを開いて待ち受けを続けます |
| 「これを金曜に延ばして」 | 今見ているカードを読み取って期限を動かし、一緒に動いた親の日付を知らせます |
| 「自分の番、何がある？」 | 自分を待っている選択・承認・回答を一覧にします |
| 「ボードを見せて」 | チャットが表示できる形で、チャットの中にボードを描きます |
| 「T-10 の下にエラー文言の task を作って」 | 正しい親の下にチケットを作ります |
| 「ボードを点検して」 | 問題のある箇所を挙げます：壊れたファイル、ルールに反する親や日付、WebP でない画像、サイズ上限を超えるファイル |
| 「QA の列を追加して」 | ボードの列を追加したり、名前を変えたりします。列は1つのボードに3〜7列です |
| 「終わった作業は自分で承認する」 | 終わった作業は「確認待ち」の列で承認を待ちます。「終わった作業は自動で完了にして」と言えば元に戻ります |
| AI に質問するカードのコメント | AI はチャットではなく、そのカードに答えます |

ほかのチケットの期間まで短くなる変更のときは、AI が先に確認します。たとえば「T-10 の期限を 12-08 に変えると、その下の task T-13 も 12-10 から 12-08 に短くなります。進めますか？」

## 自分のプロジェクトで使う

```bash
cd my-project
node <path-to-openticket>/src/cli/main.js init
```

`init` は次の4つを入れます。すでにあるものは上書きしないので、もう一度実行しても安全です。

- `openticket/`：ボードのフォルダ
- `.claude/skills/openticket/`：AI が従うスキルファイル
- `.claude/launch.json` の `openticket` 項目1つ：Claude デスクトップアプリがプレビュー画面でボードを開けるようにします。ほかの項目はそのままです
- `.claude/settings.json` のフック1つ：話しかけるたびに、AI はボードのルールと今の状態も受け取ります。そのため、頼んだ作業は進捗とともにチケットに記録され、最後にはレビュー用の根拠が付きます。ほかの設定はそのままです

`--no-skill`、`--no-preview`、`--no-hook` で一部をオフにでき、`--sample` でデモ用のチケットを追加できます。

**すでに進行中のプロジェクトなら**、AI に「ここまでやったことをボードに移して」と伝えます。AI は `openticket survey` でドキュメントと git の履歴を読み、終わった作業・進行中の作業・次にやることの下書きをツリーで見せます。了承すると、`openticket import` でまとめて追加します。プロジェクトのファイルは読むだけで、変更はしません。そのあと、そのプロジェクトで Claude Code を開いて「ボードを開いて待ち受けを始めて」と言います。あとで新しいスキルにしたいときは、`.claude/skills/openticket/` を削除して `init` をもう一度実行します。

**Git**：`openticket/run/` と `openticket/config.local.json` は git に入りません。ボードのフォルダにある `.gitignore` が除外しているからです。設定、チケット、コメント、画像、履歴は、必要ならコミットしてください。Open ticket が代わりにコミットやプッシュをすることはなく、git の履歴は `openticket survey` が読むだけです。

**画像とボードの点検**：画面に貼り付けた画像や `openticket attach` で添付した画像は WebP で保存されます。PNG は Open ticket が自前で変換し、1 MB の上限を超えるものは上限に収まるよう縮小します。JPEG と GIF、それに上限を超える WebP は理由を示して受け付けません。変更が10件たまるごとにサーバーがボードを点検し、問題があれば画面と待ち受け中の AI に知らせます。`openticket doctor` はいつでも同じ点検を実行でき、`openticket webp --all` はボードに残っている古い PNG 画像をまとめて WebP に変換します。「10件」と「1 MB」の数値はどちらも `openticket/config.json` にあります。点検の間隔は `check.everyEdits` で、0にすると点検がオフになります。サイズ上限は `content.maxBytes` です。

<details>
<summary>フォルダ構成</summary>

```
my-project/
├─ .claude/
│  ├─ skills/openticket/   スキル。init がコピーする
│  ├─ launch.json          プレビューの設定。init が openticket 項目を追加
│  └─ settings.json        フックの設定。init がフックを1つ追加
└─ openticket/              ボードに必要なものはすべてここ
   ├─ config.json           階層、列、メンバー、どの警告を確認するか、終わった作業の承認方法、ボードの点検、サイズ上限
   ├─ config.local.json     このコンピューター専用：既定の AI との会話、渡す先のコマンドやアドレス、ポート。git に入れない
   ├─ events.jsonl          履歴：誰がいつ何をしたか、1行に1件
   ├─ tickets/
   │  ├─ M-1.md             マイルストーン
   │  ├─ T-12.md            チケット1枚 = テキストファイル1つ
   │  └─ T-12.comments.md   そのコメント
   ├─ images/T-12/1.webp    チケット番号ごとの WebP 画像
   └─ run/                  動作中のメモ：誰が何を見ているか、どの AI が待ち受けているか。git に入れない
```
</details>

## 知っておきたい3つのルール

- **階層**はマイルストーン › epic › feature › task の順です。初回リリースのような目標日のあるゴール、アカウント機能のような大きなかたまり、ログインのような個々の機能、ログイン画面の企画のような個々の作業、という並びです。task の下にはチケットを置けません。
- **日付**。親の期間は常に子を含みます。子を延ばすと親も一緒に延びます。編集によってほかのチケットの日付が変わるときは、画面が先に知らせます。
- **決めるのは人、終わった作業は自動で完了**。AI が根拠を添えて作業を提出すると、カードはそのまま完了に移り、新しく終わった作業として通知されます。自分の番に回ってくるのは、選択肢から選ぶことと質問に答えることで、それを待っている作業は確認待ちのまま残ります。AI は選択肢をリスクとおすすめとともに示し、あなたがはっきり選んだものだけを記録します。終わった作業を一つずつ承認したい場合は、AI にそう伝えてください。承認も「自分の番」に届くようになります。デモのボードは最初からこの設定なので、T-15 が承認を待っています。

## コマンド

`openticket` は `node <path-to-openticket>/src/cli/main.js` として実行します。リポジトリで一度 `npm link` を実行すると、短い名前で呼べます。

| コマンド | すること |
|---|---|
| `openticket init [--sample]` | ボードを作り、スキル、プレビューの設定、フックを入れる |
| `openticket survey` | 進行中のプロジェクトのドキュメントと git の履歴から、ボードに移す材料を集める |
| `openticket import --from drafts.json --dry-run` | 複数の下書きチケットをツリーでプレビューする。`--dry-run` を外すとまとめて追加 |
| `openticket serve` | ローカルサーバーを起動する。既定は `127.0.0.1:4519`。`--allow-delivery` を付けると `openticket/config.local.json` のコマンドやアドレスにイベントを渡す |
| `openticket list` · `show <id>` | チケットの一覧 · 1枚をコメントと一緒に表示 |
| `openticket new task "<title>" --parent T-10` | チケットを作る |
| `openticket set <id> --due 2026-12-11` | 項目を変える：日付、担当、概要など |
| `openticket move <id> review` | カードを別の列に移す |
| `openticket config` | ボードの列と、終わった作業の承認方法を確認・変更する |
| `openticket people` | AI の役割を表示・追加・名前変更・削除する。ある役割宛ての内容を、別の役割の会話に受け取らせることもできる |
| `openticket comment <id> "<text>" --ask --to me` | `--ask` で質問として、`--note` でメモとしてコメントする |
| `openticket attach <id> shot.png` | 画像を添付する。PNG は WebP に変換し、サイズ上限に収まるよう縮小 |
| `openticket doctor` | ボードを点検する：ファイルの形、親、階層と日付、WebP でない画像、上限を超えるファイル |
| `openticket webp shot.png` · `webp --all` | PNG を WebP にして元の画像の隣に置く · ボードの古い PNG をすべて WebP にする |
| `openticket turn --as me` | 自分を待っているもの |
| `openticket draw board --format md` | チャット画面用にボードを描く |
| `openticket wait --as <role>` | 何かが起きるまで一度だけ待つ。AI が使う |

すべてのコマンドとその出力は [skills/openticket/references/commands.md](../../skills/openticket/references/commands.md) にあります。

## 必要なもの

Node 24 以上、コードを取得するための git、AI 側の Claude Code。Open ticket 自体には、アカウント、API キー、Docker、有料サービスは不要です。

## 対応環境

- macOS、Node 24 以上
- 開いている会話を起こす：ターミナルまたは Claude デスクトップアプリの Claude Code
- チケットの読み書き：シェルコマンドを実行できるツールなら何でも

## ロードマップ

- npm からのインストール
- タッチ操作でカードをドラッグ
- 複数のコンピューターで1つのボードを共有
- 英語の画面
- Claude Code 以外の AI ツールで会話を起こす

## よくある質問

<details><summary>アカウントは必要ですか？</summary>

いいえ。Open ticket には登録もキーもありません。Claude Code へのサインインは通常どおり必要です。
</details>

<details><summary>データはどこにありますか？</summary>

プロジェクトの `openticket/` フォルダにあります。Markdown と JSON のファイル、それに WebP 画像です。Open ticket がほかの場所に保存することはなく、AI がボードから読んだ内容は、その会話と一緒にお使いの AI サービスに送られます。
</details>

<details><summary><code>init</code> のあと、何が見えればよいですか？</summary>

「할 일」「진행 중」「확인 필요」「끝남」、つまり「やること」「進行中」「確認待ち」「完了」の4列がある空のボードです。列の名前や数は AI に頼んで変えられます。最初のチケットは、AI に「チケットを作って」と言うか、`openticket new task "<title>"` で作ります。
</details>

<details><summary>ポートを変えるには？</summary>

デモなら `npm run demo -- --port 4600`、それ以外は `openticket serve --port 4600` です。そのポートが使われている場合、サーバーは次の空いているポートに移り、実際のアドレスを表示します。
</details>

<details><summary>サーバーを止めるには？</summary>

自分で起動したなら、そのターミナルで Ctrl+C を押します。AI が起動したなら、AI に止めるよう頼むか、`openticket/run/server.json` に書かれた `pid` のプロセスを終了します。
</details>

<details><summary>最初からやり直したり、削除したりするには？</summary>

デモ：`demo/` を削除して、もう一度 `npm run demo` を実行します。自分のプロジェクト：`openticket/`、`.claude/skills/openticket/`、`.claude/launch.json` の `openticket` 項目、`.claude/settings.json` の `hook.js` フックを削除します。
</details>

<details><summary>複数のボードを同時に動かせますか？</summary>

はい。プロジェクトごとにボード1つ、サーバー1つです。同じボードに2つ目のサーバーを起動しようとすると、「서버가 이미 떠 있음」、つまり「すでに起動している」として断られます。2つのプロジェクトが同じポートを求めた場合は、隣り合うポートに分かれます。
</details>

<details><summary>待ち受けている AI がいないときは？</summary>

操作はそのまま保存され、ボードには「듣는 AI 없음」、つまり待ち受けている AI がいないという表示が出ます。その内容は宛先の役割の分としてたまり、その役割で待ち受けを始めた会話が、新しい会話であってもすぐに受け取ります。
</details>

<details><summary>複数の AI の役割が同時に作業できますか？</summary>

はい。新しいボードは、あなたと AI の役割1つから始まります。役割は `openticket people add` で追加でき、自分の会話を持たせない役割は `openticket people host` で別の役割の会話に受け取らせます。会話はそれぞれ1つの役割として待ち受け、その役割宛ての内容を受け取ります。デモのボードには、企画担当、Web 開発者、サーバー開発者、法務レビュー担当の4つの役割があります。
</details>

<details><summary>Notion や Jira から取り込めますか？</summary>

まだできません。
</details>

<details><summary>Claude 以外の AI ツールでも使えますか？</summary>

チケットのコマンドはただのシェルコマンドなので、シェルコマンドを実行できるツールならどれでもチケットを読み書きできます。開いている会話を起こす機能が使えるのは Claude Code です。
</details>

## ドキュメント

以下のドキュメントは韓国語です。

| やりたいこと | 読むもの |
|---|---|
| フォルダ、ファイル、データ形式を知る | [docs/specs/data-spec.md](../../docs/specs/data-spec.md) |
| AI が何をするよう指示されているかを見る | [skills/openticket/SKILL.md](../../skills/openticket/SKILL.md) |

## コントリビュート

まず[仕様](../../docs/specs/data-spec.md)を変え、次にテスト、それからコードを変えてください。送る前に `npm test` を実行し、依存パッケージは追加しないでください。

## コントリビューター

[![コントリビューター](https://contrib.rocks/image?repo=scv-c/openticket)](https://github.com/scv-c/openticket/graphs/contributors)

## ライセンス

Copyright © 2026 scv-c

Apache-2.0

## フォント

UI には [Pretendard 1.3.9](https://github.com/orioncactus/pretendard) を使っています。
Copyright (c) 2021 Kil Hyung-jin, with Reserved Font Name 'Pretendard'.
`web/fonts/` のフォントファイルは SIL Open Font License 1.1 のもとで提供されており、ライセンス本文は `web/fonts/LICENSE.txt` です。このプロジェクトのコードのライセンスはフォントファイルには適用されません。
