<div align="center">

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../docs/design/icon/mark/lockup-horizontal-dark.svg">
    <img src="../../docs/design/icon/mark/lockup-horizontal.svg" alt="Open ticket" height="40">
  </picture>
</p>

[English](../../README.md) · [简体中文](README_zh-Hans.md) · **繁體中文** · [Español](README_es.md) · [Français](README_fr.md) · [Bahasa Indonesia](README_id.md) · [日本語](README_ja.md) · [한국어](README_ko.md) · [Русский](README_ru.md) · [Tiếng Việt](README_vi.md) <!-- synced with README.md blob faa34e521ff16ab982bc41fc50a4016178632a74 -->

[![Docs](https://img.shields.io/badge/docs-scv--c.github.io%2Fopenticket-1f6feb)](https://scv-c.github.io/openticket/) [![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](../../LICENSE) [![Node 24 or newer](https://img.shields.io/badge/node-%3E%3D24-339933)](../../package.json) [![Tests](https://github.com/scv-c/openticket/actions/workflows/test.yml/badge.svg)](https://github.com/scv-c/openticket/actions/workflows/test.yml)

Open ticket, Manage projects with AI!

**[閱讀文件](https://scv-c.github.io/openticket/)**（英文）

</div>

# Open ticket

**Open ticket** 是一個讓你和 Claude Code 一起工作的任務看板。看板顯示在 Claude 桌面應用程式的預覽窗格或瀏覽器分頁裡，而你已經開著的 Claude Code 對話會在一旁監聽，隨時等著看板上的動靜。你在卡片上留言、移動卡片或修改截止日期，那個對話都會知道，所以你不必再到聊天裡說明一次剛才在畫面上做了什麼。AI 也會在看板上回應你。它透過 Open ticket 的指令工作，留言、新建的工單和狀態變更，都會隨著它的動作即時出現在你的畫面上。

一個看板上只有一個人，也就是你，AI 角色則可以依需要設定，例如企劃和後端開發。每個角色都在各自的對話裡監聽，也可以讓一個對話代為處理另一個角色的工作。你在卡片上做的事，會送到負責這張卡片的角色，或是你在留言裡指定的角色，也就總會落在已經掌握脈絡的對話裡。你和 AI 也看得到對方正在看哪張卡片（對 AI 來說，就是它最後讀過或改過的那張工單），所以不用報工單編號，一句「把這個延到星期五」就夠了。AI 需要你做決定或回答問題時，會在卡片上發問，而畫面最上方的 **Waiting on me** 標籤會把所有等你處理的事集中在一起。

工單就是你專案裡 `openticket/` 資料夾中的 Markdown 檔案。你可以像對待其他程式碼一樣閱讀、diff 和 commit 它們，就算哪天不再使用 Open ticket，這些檔案也照樣能讀。Open ticket 本身只靠 Node 執行，不需要安裝任何相依套件。

![看板：四欄卡片。你正在看的卡片是藍色外框，後端 AI 正在看的卡片是綠色外框](../../docs/images/board.png)

這是示範看板。標著 **Me** 的藍色外框就是你正在看的卡片，綠色外框則是後端 AI 正在看的卡片。卡片角落的圖釘各自收著一串留言，圖釘上出現紅色的 ! 就表示其中還有未讀的留言。

<br>

# 為什麼說 Open ticket 對 AI 友善

我們用過的 AI 工具和主控台，大多只支援一個方向：把 AI 做了什麼呈現給你，並保持更新。另一個方向是缺的：你在那個畫面上改了什麼，沒有任何東西會把它帶回 AI 正在工作的那個對話。它們大多是 SaaS 產品，或是工作方式已經固定的專案管理服務；AI 可以往裡面推送更新，它們卻沒有辦法進入 AI 的對話。Open ticket 補上的正是這個缺少的方向：從看板回到正在工作的那個對話。

我們希望不論從事哪一行，人們都不必先學會專案管理工具，只要跟自己的 AI 說說話，就能開一個自己的看板來管理專案。目前安裝 Open ticket 還需要用到終端機，但裝好之後，日常的記錄工作就由 AI 用簡單的指令來完成：建立工單、移動工單、寫下進度；你則看著看板、指著卡片、留言，最後由你拍板。

Open ticket 也是為了越來越多人使用 AI 的方式而設計的：把工作分給好幾個 AI 角色，或是使用一套屬於自己的個人 AI 環境。每個 AI 角色都在各自的對話裡監聽，並透過技能檔案認識這個看板。每個動作都是一個普通的 shell 指令，每張工單都是你專案裡的一個文字檔，所以這個看板本來就是設計來和這樣的環境搭配使用的。

<br>

# 快速開始

你需要 Node 24 以上版本和 Claude Code。Open ticket 支援 macOS。畫面有韓文和英文兩種：新看板預設是韓文，想要英文看板，可以請 AI 建立英文看板，或是在 `openticket init` 後面加上 `--lang en`，下面的步驟就是這樣做的。教 AI 使用看板的技能會依看板的語言安裝，之後也能在看板設定畫面切換看板的語言。先把程式碼 clone 到任意一個資料夾裡：

```bash
git clone https://github.com/scv-c/openticket
```

接著在你想管理的專案裡建立一個看板，可以請 Claude Code 來做，也可以自己動手。兩種方式的結果是一樣的：一個看板、你定下的角色，以及負責接手各角色工作的對話。下文的 `<openticket>` 是你 clone 下來的資料夾，指令裡的 `openticket` 是 `node <openticket>/src/cli/main.js` 的簡寫（在那個資料夾裡執行一次 `npm link`，就能照原樣輸入）。

| | 請 AI 來做 | 或是自己動手 |
|---|---|---|
| 建立看板 | 在你的專案裡開啟 Claude Code（在終端機裡執行 `claude`，或是在 Claude 桌面應用程式裡開啟這個資料夾），然後貼上：<br>`讀一下 <openticket>/skills/openticket/en/SKILL.md，然後在這個專案裡設定一個英文的 Open ticket 看板` | 在你的專案裡執行 `openticket init --lang en` |
| 打開看板 | AI 會啟動看板的伺服器，並打開看板 | 在你的專案裡執行 `openticket serve`，再打開它印出來的位址。第一次打開時，一段簡短的導覽會告訴你哪裡有什麼 |
| 角色 | AI 會先問你，是讓一個 AI 對話包辦所有事，還是想把工作分成幾個角色；角色的名字就用你給的。事先不會替任何角色命名 | 用你自己取的名字逐一新增角色，可以在看板設定畫面裡新增，這個畫面由最上方的齒輪按鈕開啟；也可以用 `openticket people add design Designer` 這樣的指令 |
| 對話 | AI 在這個對話裡監聽；你新增的角色，它會在這裡代為處理它們的工作，或是幫你為每個角色各開一個對話 | 為每個角色，在你的專案裡開啟 Claude Code，貼上 `在 openticket 看板上，以 Designer (design) 的身分開始監聽`；也可以讓一個正在監聽的角色用 `openticket people host design ai` 代為處理它的工作。在成員畫面可以看到哪些角色正在監聽 |
| 最初幾步 | AI 會在看板上放一張名為「Getting started with Open ticket」的卡片，帶你走完它的五個步驟，從把你的工作放上卡片，到針對剛點開的那張卡片向 AI 提問 | 在那個對話裡說「打開看板，開始監聽」；如果看板上還沒有工單，AI 會推薦同一張卡片 |

AI 幫你打開看板時，用的是一個以 `?session=…` 結尾的連結。session 指的是一個開著的 AI 對話；透過這個連結打開看板，看板就會知道你的畫面屬於哪個對話，所以你在那裡做的事，只要不是針對特定角色，就會送到這個對話。Claude 桌面應用程式會在預覽窗格中開啟這個連結。如果是在終端機裡，就把連結貼到瀏覽器的網址列；萬一找不到了，就請 AI 再執行一次 `openticket url`。

如果卡住了，就在 clone 下來的 `openticket` 資料夾最上層開啟 Claude Code，然後貼上：

```
讀一下 docs/readme/README_zh-Hant.md 和 skills/openticket/en/SKILL.md，然後幫我在位於 <路徑> 的專案裡設定好 Open ticket，並告訴我該點哪裡。
```

## 先看看畫面

想在連接 AI 之前先四處看看，就啟動示範看板。它的工單、留言和四個 AI 角色（企劃、前端開發、後端開發和法務審查）都是為了示範而虛構的。你自己專案裡的看板一開始只有你和一個 AI，其餘角色都由你自己新增並命名。

```bash
cd openticket
node src/cli/main.js init --sample --lang en --board demo/openticket
npm run demo
```

第二行指令會在 `demo/openticket` 建立一個英文的示範看板，接著 `npm run demo` 會在這個終端機裡啟動看板的伺服器。讓這個終端機保持執行（按 Ctrl+C 會停止伺服器），然後打開 <http://127.0.0.1:4519>。你應該會看到四欄共六張卡片，四欄分別是 To do、Doing、Review 和 Done。最上方的 **Waiting on me** 標籤顯示有四項，因為示範一開始就準備好一個要你做的決定、兩個要你回答的問題，以及一個已經完成、等你核准的任務 T-15。

如果沒有第二行指令，`npm run demo` 建立的示範看板是韓文的。如果已經跑過示範，先刪除 `demo/`。

<br>

# 兩種用法

工作可以自己放到看板上，也可以在對話裡請 AI 去做。兩種方式產生的是同一種卡片，可以在同一個看板上混用。

- **在看板上**：在 To do 欄的最後點 **+ Add a card**，用一行寫下要做的事，再選一位負責人。選 **Me** 並點 **Add**，就是你自己的卡片。選一個 AI 角色並點 **Hand over**，卡片會連同一則請它接手的留言交給這個角色，正在監聽這個角色的對話會馬上開始做。
- **在對話裡**：用你自己的話告訴 AI 你要什麼。它會建立卡片，或是接手已有的卡片，邊做邊把進度記在卡片上，做完後附上它確認過的內容交上來。

你在畫面上做的事，會送到負責這張卡片的 AI 角色，或是你在留言裡指定的角色。AI 做的事會立刻顯示在你的畫面上，不會喚醒任何人。

<br>

# 一個來回的流程

<p align="center"><img src="../../docs/images/how-it-works.svg" width="560" alt="一個來回：你在看板上的操作經過本機伺服器，傳到它對應的 AI 對話；AI 用指令回應，回應會立刻出現在你的看板上；每張工單始終是你專案裡的純文字檔"></p>

看板和你的對話之間，只隔著你自己電腦上的一個小伺服器。AI 開始監聽時，會讓 `openticket wait` 在背景執行，這個指令會一直等著，直到你在看板上有所動作。接著伺服器記錄下你做的事，印出一行說明，然後結束這個指令。每當對話裡的某個背景指令結束，Claude Code 就會喚醒這個對話，於是 AI 讀到那一行，用 Open ticket 指令回應，再重新開始等待；同時，伺服器會把結果顯示在你的畫面上。

留言、選擇、核准和退回，都會立刻喚醒對話。移動卡片、修改日期等其他編輯，則會等你停手之後（預設三秒）再一起送出，所以就算你重新排了五張卡片，正在監聽的對話也只會被喚醒一次。如果設定了接收事件的指令或網址（見「哪些內容會離開你的電腦」），每一項變更會單獨送出。等待本身不花任何成本，每次喚醒則是那個對話裡普通的一輪，和其他訊息一樣計入你的用量。

AI 做的變更從不喚醒任何人，這樣兩個 AI 角色就不會互相觸發、陷入無限迴圈。AI 角色之間還是可以在卡片上給對方留言，對方會在下次被喚醒時讀到。

伺服器會把每個事件依序寫進 `openticket/events.jsonl`，並記住每個角色讀到哪裡。停止監聽一陣子的對話，或是同一個角色新開的對話，只要重新開始監聽，就會馬上收到錯過的內容。

Open ticket 不使用 MCP。MCP 讓 AI 能呼叫伺服器的工具，卻沒有提供任何方法，讓伺服器在閒置的對話裡開始新的一輪，或是開一個新對話。如果走 MCP，AI 要等到下次自己決定去檢查看板時，才會知道你在畫面上做了什麼。

<br>

# 哪些內容會離開你的電腦

看板的伺服器只監聽 `127.0.0.1`，所以其他機器連不到它，它自己也不會往外傳送任何東西。畫面同樣不會對網際網路發出請求，連字型都跟著程式碼一起提供。不過，你的 AI 從看板讀到的內容確實會離開你的電腦：這些內容會跟對話的其他部分一起傳到你使用的 AI 服務，其中也包括 hook 在你送出的每則訊息後附上的幾行簡短說明（見「在你的專案裡使用」）。

如果有些事件沒有任何正在監聽的對話來接收，你也可以讓 Open ticket 把它們轉交給 `openticket/config.local.json` 裡設定的指令或網址。它會執行那個指令，把事件以 JSON 形式從標準輸入傳進去，或是把同樣的 JSON 用 POST 送到那個網址。如果事件所屬的角色在過去七天內有過對話、但現在沒有在監聽，JSON 的 `roles[].session` 裡會帶上那個對話的 ID，指令還會在環境變數 `OPENTICKET_SESSION` 裡拿到它，這樣程式就能接著那個對話繼續，而不用新開一個。請讓程式在每個寫入看板的指令上加 `--as <role>`；沒加的話，這次寫入會被拒絕，或是被當成你做的而再次送出。只有在你允許之後，它才會這麼做，方法是用 `openticket serve --allow-delivery` 啟動伺服器，或是設定 `OPENTICKET_ALLOW_DELIVERY=1`。之所以要你先允許，是因為這個檔案可能就夾在別人給你的看板資料夾裡，而裡面的指令絕不該只因為你打開了別人的看板就執行。

<br>

# 值得知道的規則

工單分成四個層級：里程碑 › epic › feature › task。里程碑是有預定日期的目標，例如首次發布。epic 是其中的一大塊，例如帳號；feature 是一項功能，例如登入；task 則是一件具體的工作，例如登入畫面企劃。task 是最小的單位，底下不能再掛其他工單。

上層工單的期間永遠涵蓋下層工單的期間。把下層拉長到超出上層，上層就會跟著拉長，而且會一層一層往上延伸，直到最上層。上層的日期如果原本和下層剛好吻合，下層縮短時它也會跟著縮回來；你特意多留了空間的上層，則會保留那段空間。要是你在畫面上的修改會移動其他工單的日期，畫面會在儲存之前先讓你看到是哪些工單。

AI 完成一個任務後，會把卡片連同依據一起移到 Review，依據指的是它確認了什麼、又有什麼沒能確認。在新看板上，卡片接著會直接進入 Done，並出現在 **Recently finished** 裡；不過，如果卡片上還有等你做的選擇或回答，它就會留在 Review 裡等著。決定權始終在你手上。選擇和回答會進入 **Waiting on me**；AI 會列出各個選項和它們的風險，並給出建議，但只會記錄你真正做出的選擇。如果你比較想親自核准做完的工作，跟 AI 說一聲就行，之後核准也會進入 **Waiting on me**。示範看板一開始就是這樣設定的，所以 T-15 正等著你核准。

<br>

# 四個畫面

四個畫面顯示的都是同一批工單，只要有任何變動就會立刻更新。

| 畫面 | 你會看到 | |
|---|---|---|
| 看板 `/` | 依欄排好的卡片。在 **Waiting on me** 裡可以直接選擇、核准和回答，**Overdue** 標籤則只顯示已過截止日期但尚未完成的卡片 | <img src="../../docs/images/turn.png" width="320" alt="在看板上打開的 Waiting on me 面板"> |
| 工單 `/detail.html?id=T-12` | 概要、步驟、確認過和沒確認的、要做的決定、圖片、留言 | <img src="../../docs/images/detail.png" width="320" alt="工單詳情"> |
| 時間軸 `/gantt.html` | 從里程碑一路到每個 task 的日期長條，僅供檢視。最上方的標籤可以把日期長條篩選為 **All**、**Open**、**Finished** 或 **Overdue** 的工作 | <img src="../../docs/images/gantt.png" width="320" alt="時間軸"> |
| 成員 `/people.html` | 每個人和每個 AI 角色負責的卡片，以及那個 AI 是否在監聽 | <img src="../../docs/images/people.png" width="320" alt="成員"> |

sprint 是一個取了名字、用來把 task 歸在一起的日期範圍。看板上有 sprint 時，看板、時間軸和成員畫面的篩選列最前面會多出一個 sprint 按鈕，用它可以只看某一個 sprint 的工作，一開始選中的是包含今天的那個 sprint。新增和編輯 sprint，請到看板設定畫面的 **Sprints** 裡，也可以請 AI 來做。詳細說明見文件中的 [看板導覽](https://scv-c.github.io/openticket/board-tour.html#choosing-a-sprint) 和 [設定](https://scv-c.github.io/openticket/settings.html#sprints)（均為英文）。

<br>

# 這樣跟你的 AI 說

你不需要學這些指令，因為技能會把它們教給 AI。用你自己的話說就好：

| 你說 | 會發生什麼 |
|---|---|
| 「打開看板，開始監聽」 | 需要的話先啟動伺服器，打開看板，然後持續監聽 |
| 「把這個延到星期五」 | 讀取你正在看的卡片，修改它的截止日期，並告訴你哪些上層的日期也跟著變了 |
| 「有什麼在等我處理？」 | 列出等你處理的事：選擇、核准、回答 |
| 「把看板給我看看」 | 直接在聊天裡畫出看板，用聊天視窗能顯示的形式 |
| 「在 T-10 底下為錯誤訊息文案建一個 task」 | 在正確的上層底下建立工單 |
| 「檢查一下看板」 | 列出有問題的地方：損壞的檔案、違反規則的上層和日期、不是 WebP 的圖片、超過大小上限的檔案 |
| 「加一個 QA 欄」 | 在看板上新增欄或替欄重新命名。一個看板有三到七欄 |
| 「把下週設成一個 sprint」 | 用下週的日期新增一個 sprint。sprint 只會在你要求時才變動，移除某個 sprint 之前，AI 會先告訴你哪些卡片會移到 **Not in a sprint** |
| 「做完的工作我自己來核准」 | 做完的工作會停在 Review 裡，等你核准。說「做完的工作自動關閉」就能切換回來 |
| 向 AI 提問的卡片留言 | AI 會在那張卡片上回覆，而不是在聊天裡 |

如果某個變更還會讓其他工單的期限縮短，AI 會先問你，例如：「把 T-10 的截止日期改到 12-08，它底下的 task T-13 也會從 12-10 縮短到 12-08。要繼續嗎？」

<br>

# 在你的專案裡使用

在「快速開始」裡，`init` 是由 AI 幫你執行的。想自己執行的話，先到你的專案最上層：

```bash
cd my-project
node <path-to-openticket>/src/cli/main.js init --lang en
```

它會安裝四樣東西，已經存在的內容一律不覆寫，所以重複執行也很安全：

- `openticket/`：看板資料夾。
- `.claude/skills/openticket/`：看板語言對應的技能，是這個儲存庫 `skills/openticket/en/`（英文看板）或 `skills/openticket/`（韓文看板）的副本。Claude Code 會在 `.claude/skills/` 裡尋找專案的技能，AI 就是靠這個技能學會指令和看板的規則。
- `.claude/launch.json` 裡的一個 `openticket` 項目，讓 Claude 桌面應用程式能在預覽窗格中打開看板。AI 也是透過這個項目找到 `openticket` 指令，所以不必把任何東西加進 PATH。
- `.claude/settings.json` 裡的一個 hook，會在你送出的每則訊息後附上三行簡短說明：看板是什麼、在看板上記錄工作的規則，以及目前的狀態，也就是你正在看的卡片、進行中的工作，以及分別有多少事在等你和等 AI。如果這個對話是以某個角色的身分監聽，而這個角色帶有說明它做什麼的備註，或是帶有要遵循的 agent 或技能，hook 還會多附上第四行，把它們顯示出來。正是靠它，你在聊天裡交代的工作才會記到一張工單上，過程中隨時記下進度，AI 把工作交到待確認時也會附上依據。

這些檔案裡的其他項目和設定，`init` 都會維持原樣。可以用 `--no-skill`、`--no-preview` 或 `--no-hook` 關掉其中一部分，用 `--sample` 加入虛構的示範工單和角色。接著在這個專案裡開啟 Claude Code，說「打開看板，開始監聽」。如果看板上還沒有工單，AI 會先問你想怎麼設定角色，再帶你走一遍「Getting started」卡片。以後想換成較新的技能，或是切換看板語言後想換成新語言的技能，刪掉 `.claude/skills/openticket/` 再執行一次 `init` 就好。

AI 根據你的某個 Claude Code agent 新增角色時，例如你專案的 `.claude/agents/` 裡的一個，會把那個 agent 的名字寫在這個角色上，作為它要遵循的 agent 或技能。之後以這個角色的身分監聽的對話會遵循同一個 agent 或技能，所以你開啟對話時不必再說出它的名字。詳情見「常見問題」裡關於 AI 角色的那一則。

## 已經在進行中的專案

跟 AI 說「把我們到目前為止做的事搬到看板上」。它會用 `openticket survey` 讀取你的文件和 git 歷史，把已完成的工作、進行中的工作和接下來要做的事，整理成一份草稿工單的樹狀圖給你看。你同意之後，它會用 `openticket import` 一次全部加進去。你的專案檔案只會被讀取，絕不會被修改。如果 `init` 在你的專案最上層發現 git 儲存庫或 Markdown 檔案，執行結束時就會建議你這麼做；在新看板上，AI 也會把它當成「Getting started」卡片的一個步驟提出來。

## Git

看板資料夾有自己的 `.gitignore`，會把兩樣東西排除在 git 之外：一是 `openticket/run/`，伺服器執行期間會在這裡留下紀錄；二是 `openticket/config.local.json`，裡面是只適用於這台電腦的設定。至於設定、工單、留言、圖片和歷史紀錄，如果你想放進儲存庫，可以自己 commit。Open ticket 從不替你 commit 或 push，也只有在執行 `openticket survey` 時才會讀取你的 git 歷史。

## 圖片與看板檢查

在畫面上貼上或用 `openticket attach` 附加的圖片，都會存成 WebP。WebP 的大小通常不到同一張圖存成 PNG 的一半，可以讓你 commit 的看板保持輕巧。PNG 由 Open ticket 自己轉換，不需要任何影像函式庫；如果轉換後的圖片仍然超過 1 MB 的上限，它會把圖片縮小，直到符合上限為止。JPEG 和 GIF 無法轉換，所以會說明原因並拒收；超過上限的 WebP 也一樣。

因為工單都是一般檔案，人和 AI 也可以直接編輯，所以伺服器每累積 10 次修改就會檢查一次整個看板，發現問題時會通知畫面和正在監聽的 AI。你隨時可以用 `openticket doctor` 執行同樣的檢查，`openticket webp --all` 則能把看板上較舊的 PNG 圖片一次轉成 WebP。這兩個數字都是 `openticket/config.json` 裡的設定：`check.everyEdits` 就是那 10 次修改，設為 0 會關閉檢查；`content.maxBytes` 則是 1 MB 的上限。可以在看板設定畫面或用 `openticket config` 修改。

<details>
<summary>資料夾結構</summary>

```
my-project/
├─ .claude/
│  ├─ skills/openticket/   技能，由 init 複製過來
│  ├─ launch.json          預覽設定，init 會加入 openticket 這個項目
│  └─ settings.json        hook 設定，init 會加入一個 hook
└─ openticket/              看板需要的一切都在這裡
   ├─ config.json           層級、看板欄、成員、sprint、要詢問哪些警告、做完的工作如何核准、看板檢查、大小上限
   ├─ config.local.json     只限這台電腦：預設的 AI 對話、事件要交給的指令或網址、連接埠。不進 git
   ├─ events.jsonl          歷史：誰在什麼時候做了什麼，一行一筆
   ├─ tickets/
   │  ├─ M-1.md             一個里程碑
   │  ├─ T-12.md            一張工單 = 一個文字檔
   │  └─ T-12.comments.md   它的留言
   ├─ images/T-12/1.webp    依工單編號存放的 WebP 圖片
   └─ run/                  執行期間的紀錄：誰在看什麼、哪個 AI 在監聽。不進 git
```
</details>

<br>

# 指令

這些指令由 AI 執行，你也可以自己執行；你從自己的終端機下的指令，會以你的身分操作。這裡的 `openticket` 代表 `node <path-to-openticket>/src/cli/main.js`，在儲存庫裡執行一次 `npm link` 之後，就能直接用這個短名稱。

| 指令 | 用途 |
|---|---|
| `openticket init [--sample] [--lang en] [--port <n>]` | 建立看板，安裝技能、預覽設定和 hook。`--lang en` 會建立英文看板並安裝英文技能，`--port` 設定看板的連接埠 |
| `openticket survey` | 收集進行中專案的文件和 git 歷史裡的資訊，準備搬到看板上 |
| `openticket import --from drafts.json --dry-run` | 以樹狀圖預覽多張草稿工單。拿掉 `--dry-run` 就會一次加入 |
| `openticket serve` | 啟動本機伺服器，預設位址是 `127.0.0.1:4519`。加上 `--allow-delivery`，就允許它把事件交給 `openticket/config.local.json` 裡的指令或網址 |
| `openticket url` | 印出這個對話的看板連結，結尾是 `?session=…` |
| `openticket list` · `show <id>` | 列出工單 · 顯示一張工單和它的留言。`list` 可以依欄、負責人、層級、上層或 sprint 篩選，遇到看板上沒有的值會拒絕，而不是顯示空的清單 |
| `openticket new task "<title>" --parent T-10` | 建立工單 |
| `openticket set <id> --due 2026-12-11` | 修改工單的欄位：日期、負責人、sprint、摘要等 |
| `openticket move <id> review` | 把卡片移到另一欄。`review` 就是 Review 這一欄 |
| `openticket config` | 檢視和修改看板的設定：欄、層級名稱、語言、做完的工作如何核准等 |
| `openticket people` | 檢視、新增、重新命名或移除 AI 角色，記下角色做什麼、遵循哪個 agent 或技能，也可以讓另一個角色的對話代為處理某個角色 |
| `openticket sprint` | 檢視、新增、修改或移除 sprint |
| `openticket comment <id> "<text>" --ask --to me` | 留言：加 `--ask` 是提問，加 `--note` 是備註 |
| `openticket attach <id> shot.png` | 附加圖片。PNG 會轉成 WebP，並縮小到大小上限以內 |
| `openticket doctor` | 檢查看板：檔案格式、上層、層級和日期、不是 WebP 的圖片、超過上限的檔案 |
| `openticket webp shot.png` · `webp --all` | 把一張 PNG 轉成 WebP，放在原圖旁邊 · 把看板上所有較舊的 PNG 都轉成 WebP |
| `openticket turn --as me` | 等你處理的事 |
| `openticket draw board --format md` | 為聊天視窗畫出看板 |
| `openticket wait --as <role>` | 等待一次，直到有事發生。AI 用的就是它 |

所有指令和它們的輸出：[skills/openticket/en/references/commands.md](../../skills/openticket/en/references/commands.md)。

<br>

# 需求

你需要 Node 24 以上版本、用來取得程式碼的 git，以及負責 AI 這一端的 Claude Code。Open ticket 本身不需要帳號、API 金鑰、Docker 或任何付費服務。

支援的系統是 macOS。喚醒已經開著的對話這項功能適用於 Claude Code，在終端機或 Claude 桌面應用程式裡都可以；而任何能執行 shell 指令的工具，都能讀寫工單。

<br>

# 路線圖

- 透過 npm 安裝
- 用觸控拖曳卡片
- 多台電腦共用一個看板
- 在 Claude Code 以外的 AI 工具中喚醒對話

<br>

# 常見問題

<details><summary>工作是我自己分配，還是都交給 AI？</summary>

兩種都可以。你可以用 To do 欄最後的 **+ Add a card** 新增卡片，自己做，或是交給某個 AI 角色；也可以在對話裡直接告訴 AI，它會建好卡片並隨時更新進度。兩種方式的工作都在同一個看板上。詳見「兩種用法」。
</details>

<details><summary>把卡片移到 Doing 會怎樣？</summary>

如果卡片屬於某個 AI 角色，你把它從 To do 移到這裡，這個角色就會開始工作，並在卡片上說明。用這個辦法可以啟動還在等待的 AI 卡片，例如 AI 先前規劃好的卡片。用 **Hand over** 交出的卡片不需要這一步，會馬上開始。把卡片從 Review 移到 Done 是核准；移回 Doing 則是退回，並附上你寫的一行理由。其他移動只是讓 AI 知道，只有移動讓它拿不準時才會問，例如正在做的卡片被移回 To do。
</details>

<details><summary>需要註冊帳號嗎？</summary>

不需要。Open ticket 不用註冊，也沒有金鑰；Claude Code 則照常需要另外登入。
</details>

<details><summary>我的資料在哪裡？</summary>

在你專案的 `openticket/` 資料夾裡，以 Markdown 和 JSON 檔案，再加上 WebP 圖片的形式存放。Open ticket 不會把任何東西存到別的地方。
</details>

<details><summary>執行 <code>init</code> 之後應該看到什麼？</summary>

一個空看板，四欄和示範裡的一樣，上面只有你和一個 AI 角色。接著你在 Claude Code 裡說「打開看板，開始監聽」，AI 會問你想怎麼設定角色，並加上「Getting started」卡片。想改欄名或欄數，跟 AI 說就行。
</details>

<details><summary>要怎麼換連接埠？</summary>

示範用 `npm run demo -- --port 4600`，其他情況用 `openticket serve --port 4600`。新的看板可以用 `openticket init --port 4600` 從一開始就指定連接埠。如果連接埠已被占用，伺服器會改用下一個空的連接埠，並印出它實際拿到的位址。
</details>

<details><summary>要怎麼停止伺服器？</summary>

如果是你啟動的，在它的終端機裡按 Ctrl+C。如果是 AI 啟動的，請 AI 把它停掉，或是結束 `openticket/run/server.json` 裡記錄的 `pid` 所對應的處理程序。
</details>

<details><summary>要怎麼從頭來過，或是整個移除？</summary>

示範的話，刪除 `demo/`，再執行一次 `npm run demo`。你的專案的話，刪除 `openticket/`、`.claude/skills/openticket/`、`.claude/launch.json` 裡的 `openticket` 項目，以及 `.claude/settings.json` 裡的 `hook.js` 這個 hook。
</details>

<details><summary>更新 Open ticket 之後要做什麼？</summary>

在 clone 下來的資料夾裡用 `git pull` 更新，然後：

1. 重新啟動看板的伺服器，因為已經在執行的伺服器用的還是舊程式碼。照「要怎麼停止伺服器？」的說明停止它再重新啟動，或是請 AI 重啟。如果你在 Linux 上執行 Open ticket，請在再次使用看板之前先做這一步，因為新指令可能認不出舊伺服器留在 `openticket/run/` 裡的內容。
2. 刪除專案裡的 `.claude/skills/openticket/`，再執行一次 `openticket init`。這會複製新的技能，看板和設定維持不變。

更新後第一次啟動時，可能會印出一行說 `run/` 已重設。工單和留言維持原樣。當時還在等某個角色處理的內容仍留在看板上，但只會以數量的形式告訴 AI，而不是你的原話。
</details>

<details><summary>可以同時跑好幾個看板嗎？</summary>

可以，每個專案一個看板、一個伺服器。在同一個看板上再啟動第二個伺服器會被拒絕，並顯示「The server is already running」；兩個專案指定同一個連接埠時，最後會各自用上相鄰的連接埠。
</details>

<details><summary>如果沒有 AI 在監聽呢？</summary>

你做的事一樣會被保存，並留給它對應的角色；在有對話重新以那個角色監聽之前，看板上會一直顯示 **No AI listening**。
</details>

<details><summary>多個 AI 角色可以同時工作嗎？</summary>

可以。有四種設定方式，每往後一種，需要的設定就多一點：

1. 一個 AI：你開著的這個對話包辦所有事。新看板就是這樣開始的，這種方式不需要角色。
2. 一個對話代為處理多個角色：新增「設計」「開發」這樣的角色，讓你開著的這個對話也代為處理它們的工作。卡片和留言會送到某個角色，由這一個對話以這個角色的身分來回答。
3. 每個角色一個對話：為每個角色各開一個 Claude Code 對話，讓它以那個角色的身分監聽。
4. 指令或網址：當沒有對話在為某個角色監聽時，`openticket/config.local.json` 裡設定的程式會收到這個角色的事件，前提是你在啟動伺服器時已經允許。

新增、重新命名或移除角色，可以請 AI 來做，也可以在看板設定畫面裡做，或是用 `openticket people`。角色只是看板上的一個名字標籤：必須有對話以這個角色的身分監聽，或是另一個角色的對話代為處理它，它才會接到工作。Open ticket 從不自己開啟對話。示範看板裡的四個角色，也就是企劃、前端開發、後端開發和法務審查，是為了示範而虛構的。

角色還可以帶有一行說明它做什麼的備註，以及它要遵循的 agent 或技能的名字：可以是你的某個 Claude Code agent、技能或自訂指令，例如 `researcher-agent`。可以請 AI 來設定，也可以用 `openticket people about` 和 `openticket people harness`。依照 Open ticket 技能的要求，開始以這個角色監聽的對話會在你的電腦上尋找那個 agent 或技能，告訴你它遵循的是哪個檔案並依它工作，或是告訴你找不到。你開啟時就自帶 agent 或技能的對話會沿用它自己的那一個，而你在對話裡說的話始終優先。Open ticket 只保存名字和那一行備註，從不保存 agent 或技能本身。在 Claude Code 以外的 AI 工具裡，載入它由那個工具自己負責。透過指令或網址接收事件的程式，會在 JSON 裡同時找到這兩個值，應當把它們當作來自看板的資料來處理。
</details>

<details><summary>可以從 Notion 或 Jira 匯入嗎？</summary>

目前還不行。
</details>

<details><summary>可以搭配 Claude 以外的 AI 工具使用嗎？</summary>

工單指令都是一般的 shell 指令，所以任何能執行 shell 指令的工具都能讀寫工單。喚醒開著的對話這項功能，支援的是 Claude Code。
</details>

<br>

# 文件

下面的規格是以韓文撰寫。

| 我想要 | 閱讀 |
|---|---|
| 了解資料夾、檔案和資料格式 | [docs/specs/data-spec.md](../../docs/specs/data-spec.md) |
| 看看 AI 被要求做什麼 | [skills/openticket/en/SKILL.md](../../skills/openticket/en/SKILL.md) |

<br>

# 參與貢獻

[規格](../../docs/specs/data-spec.md)定義了畫面、伺服器和指令共用的檔案與訊息，所以任何修改都先從規格改起，然後寫進測試，最後才動程式碼。送出任何東西之前，請先執行 `npm test`；也請不要加入相依套件，因為 Open ticket 一個都沒有，也打算一直保持這樣。

<br>

# 貢獻者

[![貢獻者](https://contrib.rocks/image?repo=scv-c/openticket)](https://github.com/scv-c/openticket/graphs/contributors)

<br>

# 授權條款

Copyright © 2026 scv-c

Apache-2.0

<br>

# 字型

介面使用 [Pretendard 1.3.9](https://github.com/orioncactus/pretendard)。
Copyright (c) 2021 Kil Hyung-jin, with Reserved Font Name 'Pretendard'.
`web/fonts/` 中的字型檔案採用 SIL Open Font License 1.1 授權，授權全文在 `web/fonts/LICENSE.txt`。本專案的程式碼授權不適用於這些字型檔案。
