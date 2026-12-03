<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../docs/design/icon/mark/lockup-horizontal-dark.svg">
    <img src="../../docs/design/icon/mark/lockup-horizontal.svg" alt="Open ticket" height="40">
  </picture>
</p>

[English](../../README.md) · [简体中文](README_zh-Hans.md) · **繁體中文** · [Español](README_es.md) · [Français](README_fr.md) · [Bahasa Indonesia](README_id.md) · [日本語](README_ja.md) · [한국어](README_ko.md) · [Русский](README_ru.md) · [Tiếng Việt](README_vi.md) <!-- synced with README.md blob ff96eea59813ae06f8ea35e035d191b8c7a94b0b -->

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](../../LICENSE) [![Node 24 or newer](https://img.shields.io/badge/node-%3E%3D24-339933)](../../package.json) [![Tests](https://github.com/scv-c/openticket/actions/workflows/test.yml/badge.svg)](https://github.com/scv-c/openticket/actions/workflows/test.yml)

> Open ticket, Manage projects with AI!

Open ticket 是一個你和 AI 一起看的任務看板，可以放在 Claude 桌面應用程式的預覽窗格裡，也可以用瀏覽器開啟。你在看板上的操作，例如留言、移動卡片、改截止日期，只要你**已經開著**的 AI 對話正在監聽，不到一秒就會傳到那裡。AI 呼叫技能檔案裡寫好的指令來操作看板，它做的事也會馬上出現在你的螢幕上。每張工單都是你自己專案裡的一個純文字檔。

<p align="center"><img src="../../docs/images/how-it-works.svg" width="560" alt="一個來回：你在看板上的操作經過本機伺服器，傳到它對應的 AI 對話；AI 用指令回應，結果立刻顯示在你的看板上；每張工單都是你專案裡的純文字檔"></p>

**你的工單和歷史紀錄都是你自己電腦上的純文字檔**。沒有帳號、沒有雲端，也沒有任何追蹤；Open ticket 只靠 Node 執行，沒有需要安裝的相依套件。伺服器只監聽 `127.0.0.1`，自己不會往外傳送任何內容。只有用 `openticket serve --allow-delivery` 啟動伺服器，或設定了 `OPENTICKET_ALLOW_DELIVERY=1` 時，它才會把事件交給 `openticket/config.local.json` 裡設定的指令或位址，所以別人給你的看板資料夾裡的指令不會自己執行。畫面也從不對外連網，連字型都跟著程式碼一起提供。你的 AI 讀取看板時，讀到的內容會和這段對話的其他內容一樣，傳到你使用的 AI 服務。

![看板：四欄卡片。你正在看的卡片是藍色外框，伺服器開發 AI 正在看的卡片是綠色外框](../../docs/images/board.png)

## 快速開始

需要 Node 24 以上版本。

```bash
git clone https://github.com/scv-c/openticket
cd openticket
npm run demo
```

**讓這個終端機一直開著**。它就是看板的伺服器，按 Ctrl+C 就會停止。打開 <http://127.0.0.1:4519>，看到「할 일」「진행 중」「확인 필요」「끝남」四欄，也就是待辦、進行中、待確認、已完成，裡面共有六張卡片，**就代表成功了**。

### 連接你的 AI

1. 再開**第二個**終端機，在 `npm run demo` 建立的示範資料夾裡啟動 Claude Code：先 `cd openticket/demo`，再 `claude`。如果用的是 Claude 桌面應用程式，就改成開啟 `demo` 資料夾。
2. 貼上下面這一行。監聽的意思是：AI 在背景持續執行一個指令，等待看板上發生的事。

   ```
   打開看板，以企劃的身分開始監聽
   ```

3. AI 會照著示範預先放進資料夾的技能檔案來做。伺服器已經在執行，所以 AI 不會再啟動一個，而是直接連上它、開始監聽，並給你一個以 `?session=…` 結尾的連結。session 指的是一個已經開啟的 AI 對話，透過這個連結，你的畫面就會和這個對話連在一起。
   - 在 Claude 桌面應用程式裡，預覽窗格會自動開啟這個連結。
   - 在終端機裡，把連結貼到瀏覽器的網址列。如果找不到了，就請 AI 再執行一次 `openticket url`。
4. 在 T-12 卡片「로그인 화면 기획」上點留言圖釘，選擇「기획자에게 묻기」，也就是向企劃提問，然後送出 `請把按鈕文字改短一點`。不到一秒，對話就會被喚醒，接著在那張卡片上回覆。

如果看板右上角顯示「AI가 듣는 중」，也就是有 AI 正在監聽，而且你的留言下方出現了回覆，**就代表成功了**。

卡住了嗎？在 clone 下來的 `openticket` 資料夾最上層開啟 Claude Code 或其他寫程式用的 AI 代理，然後貼上：

```
讀一下 docs/readme/README_zh-Hant.md 和 skills/openticket/SKILL.md，啟動 Open ticket 示範，用技能把你自己接上，然後告訴我該點哪裡。
```

技能的原始檔案在 `skills/openticket/`。`init` 和示範會把它複製到每個專案的 `.claude/skills/openticket/`，Claude Code 就是在那裡尋找技能的。

## 一個來回的流程

```
你在畫面上操作 → 伺服器記錄下來 → 你開著的 AI 對話被喚醒 → AI 用指令回應 → 你在畫面上看到結果
```

- 開始監聽時，AI 會讓 `openticket wait` 在背景執行。你一有操作，伺服器就用一行文字說明發生了什麼，並結束這個指令；背景指令一結束，Claude Code 就會喚醒這個對話。
- 看板和對話之間沒有雲端，也沒有 MCP 連接器。Open ticket 是刻意不用 MCP 的：最重要的是讓你在畫面上的操作送到 AI 手上，而 MCP 沒有讓伺服器喚醒已經開著的對話或開啟新對話的方法。Open ticket 的伺服器會依序保存每一個事件，所以停止監聽一陣子的 AI，只要重新開始監聽，就會讀到錯過的內容。
- AI 自己做的變更不會喚醒任何人，所以 AI 之間不會互相觸發、陷入無限迴圈。

## 我們為什麼做這個

- **連到你已經開著的對話**，而不是替每張卡片另外啟動一個代理。
- **不只是移動卡片**。留言、改日期、做選擇、核准，都會傳到對話裡。
- **你一指，它就懂「這個」**。你和 AI 都看得到對方在看哪張卡片，所以「把這個延到星期五」直接就能用。
- **「輪到我」告訴你該做什麼**。點畫面最上方的「내 차례」標籤，就能看到等你處理的選擇和回答；如果你選擇自己確認做完的工作，核准也會出現在這裡。
- **工單就是檔案**。`openticket/tickets/` 裡的 Markdown 和 `openticket/images/` 裡的 WebP 圖片，不用這個應用程式也能直接讀。
- **截圖很輕，不用另外安裝什麼**。貼上或附加的 PNG 圖片，Open ticket 都會自己轉成 WebP，通常不到原本的一半大小；超過 1 MB 的會被縮小。不超過上限的 WebP 圖片照原樣存下，JPEG 等其他格式則會說明原因並拒收。
- **小而快**。不依賴任何套件，畫面上的操作不到一秒就能傳到開著的對話。

## 四個畫面

| 畫面 | 你會看到 | |
|---|---|---|
| 看板 `/` | 依欄排好的卡片。在「輪到我」裡可以直接選擇、核准和回答 | <img src="../../docs/images/turn.png" width="320" alt="在看板上打開的「輪到我」面板"> |
| 工單 `/detail.html?id=T-12` | 概要、步驟、確認過和沒確認的、要做的決定、圖片、留言 | <img src="../../docs/images/detail.png" width="320" alt="工單詳情"> |
| 時程 `/gantt.html` | 從里程碑一路到每個 task 的日期長條，僅供檢視 | <img src="../../docs/images/gantt.png" width="320" alt="時程"> |
| 成員 `/people.html` | 每個人和每個 AI 角色負責的卡片，以及那個 AI 是否在監聽 | <img src="../../docs/images/people.png" width="320" alt="成員"> |

## 這樣跟你的 AI 說

| 你說 | 會發生什麼 |
|---|---|
| 「打開看板，開始監聽」 | 需要的話先啟動伺服器，打開看板，然後持續監聽 |
| 「把這個延到星期五」 | 讀取你正在看的卡片，修改它的截止日期，並告訴你哪些上層日期也跟著變了 |
| 「現在輪到我做什麼？」 | 列出等你處理的事：選擇、核准、回答 |
| 「給我看看板」 | 直接在對話裡畫出看板，用對話視窗能顯示的形式 |
| 「在 T-10 底下為錯誤訊息文案建一個 task」 | 在正確的上層底下建立工單 |
| 「檢查一下看板」 | 列出有問題的地方：損壞的檔案、違反規則的上層和日期、不是 WebP 的圖片、超過大小上限的檔案 |
| 「加一個 QA 欄」 | 在看板上新增欄或替欄重新命名。一個看板有三到七欄 |
| 「做完的工作我自己來核准」 | 做完的工作會停在待確認裡，等你核准。說「做完的工作自動關閉」就能切換回來 |
| 向 AI 提問的卡片留言 | AI 會在那張卡片上回覆，而不是在對話裡 |

如果某個變更還會縮短其他工單的期限，AI 會先問你，例如：「把 T-10 的截止日期改到 12-08，它底下的 task T-13 也會從 12-10 縮短到 12-08。要繼續嗎？」

## 在你的專案裡使用

```bash
cd my-project
node <path-to-openticket>/src/cli/main.js init
```

`init` 會安裝四樣東西，已經存在的內容一律不覆寫，所以重複執行也沒關係：

- `openticket/`：看板資料夾
- `.claude/skills/openticket/`：AI 遵循的技能檔案
- `.claude/launch.json` 裡的一個 `openticket` 項目，讓 Claude 桌面應用程式能在預覽窗格中打開看板。其他項目維持原樣
- `.claude/settings.json` 裡的一個 hook。每次你說話，AI 都會一併收到看板的規則和目前狀態，所以你交代的每件事都會記到一張工單上，隨時更新進度，完成時附上可供確認的依據。其他設定維持原樣

可以用 `--no-skill`、`--no-preview` 或 `--no-hook` 關掉其中一部分，用 `--sample` 加入範例工單。

**專案已經進行很久了**：跟 AI 說「把我們到目前為止做的事搬到看板上」。它會用 `openticket survey` 讀取你的文件和 git 歷史，把已完成、進行中和接下來要做的工作整理成一份草稿樹狀圖給你看；你同意之後，再用 `openticket import` 一次加進去。你的專案檔案只會被讀取，絕不會被修改。之後在那個專案裡開啟 Claude Code，說「打開看板，開始監聽」。以後想換成新版技能，刪掉 `.claude/skills/openticket/` 再執行一次 `init` 就好。

**Git**：`openticket/run/` 和 `openticket/config.local.json` 不會進入 git，因為看板資料夾自帶的 `.gitignore` 已經把它們排除在外。設定、工單、留言、圖片和歷史紀錄，你願意的話可以 commit。Open ticket 從不替你 commit 或 push；只有 `openticket survey` 會讀取 git 歷史。

**圖片與看板檢查**：在畫面上貼上或用 `openticket attach` 附加的圖片，都會存成 WebP。PNG 檔由 Open ticket 自己轉換，超過 1 MB 上限的會縮小到上限以內；JPEG、GIF 以及超過上限的 WebP，則會說明原因並拒收。每累積 10 次修改，伺服器就檢查一次看板，發現問題時會通知畫面和正在監聽的 AI。`openticket doctor` 可以隨時執行同樣的檢查，`openticket webp --all` 能把看板上以前的 PNG 圖片一次轉成 WebP。「每 10 次修改」和「1 MB 上限」這兩個數字都在 `openticket/config.json` 裡：一個是 `check.everyEdits`，設為 0 就會關閉檢查；另一個是 `content.maxBytes`。

<details>
<summary>資料夾結構</summary>

```
my-project/
├─ .claude/
│  ├─ skills/openticket/   技能，由 init 複製過來
│  ├─ launch.json          預覽設定，init 會加入 openticket 這個項目
│  └─ settings.json        hook 設定，init 會加入一個 hook
└─ openticket/              看板需要的一切都在這裡
   ├─ config.json           層級、看板欄、成員、要詢問哪些警告、做完的工作如何核准、看板檢查、大小上限
   ├─ config.local.json     只限這台電腦：預設的 AI 對話、事件要交給的指令或位址、連接埠。不進 git
   ├─ events.jsonl          歷史：誰在什麼時候做了什麼，一行一筆
   ├─ tickets/
   │  ├─ M-1.md             一個里程碑
   │  ├─ T-12.md            一張工單 = 一個文字檔
   │  └─ T-12.comments.md   它的留言
   ├─ images/T-12/1.webp    依工單編號存放的 WebP 圖片
   └─ run/                  執行期間的紀錄：誰在看什麼、哪個 AI 在監聽。不進 git
```
</details>

## 值得知道的三條規則

- **層級**依序是里程碑 › epic › feature › task：里程碑是像第一次公開發布這種訂有日期的目標，epic 是像會員帳號這樣的一大塊，feature 是像登入這樣的單一功能，task 則是像登入畫面企劃這樣的具體工作。task 底下不能再掛其他工單。
- **日期**。上層工單的期間永遠涵蓋它的下層。下層拉長，上層也會跟著拉長。如果你的修改會改變其他工單的日期，畫面會先提醒你。
- **人來決定，做完的工作自動關閉**。AI 交出工作並附上依據後，卡片會直接進入已完成，同時告訴你這是新完成的工作。輪到你處理的，是在選項之間做選擇和回答問題；還在等這些的工作會留在待確認裡。AI 會把選項連同風險和建議一起列出來，而且只記錄你明確說出的選擇。如果你比較想逐項核准做完的工作，跟 AI 說就行，之後核准也會出現在「輪到我」裡。示範看板一開始就是這樣設定的，所以 T-15 會在那裡等你核准。

## 指令

`openticket` 的執行方式是 `node <path-to-openticket>/src/cli/main.js`。在儲存庫裡執行一次 `npm link`，之後就能用短名稱呼叫。

| 指令 | 用途 |
|---|---|
| `openticket init [--sample]` | 建立看板，安裝技能、預覽設定和 hook |
| `openticket survey` | 收集進行中專案的文件和 git 歷史裡的資訊，準備搬到看板上 |
| `openticket import --from drafts.json --dry-run` | 以樹狀圖預覽多張草稿工單。拿掉 `--dry-run` 就會一次加入 |
| `openticket serve` | 啟動本機伺服器，預設位址是 `127.0.0.1:4519`。加上 `--allow-delivery` 才會把事件交給 `openticket/config.local.json` 裡的指令或位址 |
| `openticket list` · `show <id>` | 列出工單 · 顯示一張工單和它的留言 |
| `openticket new task "<title>" --parent T-10` | 建立工單 |
| `openticket set <id> --due 2026-12-11` | 修改欄位：日期、負責人、摘要等 |
| `openticket move <id> review` | 把卡片移到另一欄 |
| `openticket config` | 檢視和修改看板的欄，以及做完的工作如何核准 |
| `openticket people` | 檢視、新增、重新命名或移除 AI 角色，也可以讓另一個角色的對話代收某個角色的訊息 |
| `openticket comment <id> "<text>" --ask --to me` | 用 `--ask` 留下提問，用 `--note` 留下備註 |
| `openticket attach <id> shot.png` | 附加圖片。PNG 會轉成 WebP，並縮小到大小上限以內 |
| `openticket doctor` | 檢查看板：檔案格式、上層、層級和日期、不是 WebP 的圖片、超過上限的檔案 |
| `openticket webp shot.png` · `webp --all` | 把一張 PNG 圖片轉成 WebP，放在原圖旁邊 · 把看板上所有舊 PNG 圖片轉成 WebP |
| `openticket turn --as me` | 等你處理的事 |
| `openticket draw board --format md` | 為對話視窗畫出看板 |
| `openticket wait --as <role>` | 等待一次，直到有事發生。AI 用的就是它 |

所有指令和它們的輸出：[skills/openticket/references/commands.md](../../skills/openticket/references/commands.md)。

## 需求

Node 24 以上版本、用來取得程式碼的 git，以及 AI 這一端的 Claude Code。Open ticket 本身不需要帳號、API 金鑰、Docker 或任何付費服務。

## 支援的環境

- macOS，Node 24 以上版本
- 喚醒開著的對話：Claude Code，在終端機或 Claude 桌面應用程式裡都可以
- 讀寫工單：任何能執行 shell 指令的工具

## 路線圖

- 透過 npm 安裝
- 用觸控拖曳卡片
- 多台電腦共用一個看板
- 英文介面
- 在 Claude Code 以外的 AI 工具中喚醒對話

## 常見問題

<details><summary>需要註冊帳號嗎？</summary>

不需要。Open ticket 沒有註冊，也沒有金鑰。Claude Code 本身照常需要登入。
</details>

<details><summary>我的資料在哪裡？</summary>

在你專案的 `openticket/` 資料夾裡：Markdown 和 JSON 檔案，再加上 WebP 圖片。Open ticket 不會把它們存到別的地方；你的 AI 從看板讀到的內容，會隨著那段對話傳到你使用的 AI 服務。
</details>

<details><summary>執行 <code>init</code> 之後應該看到什麼？</summary>

一個有四欄的空看板：「할 일」「진행 중」「확인 필요」「끝남」，也就是待辦、進行中、待確認、已完成。想改欄名或欄數，跟 AI 說就行。第一張工單可以跟 AI 說「建一張工單」，或是用 `openticket new task "<title>"` 建立。
</details>

<details><summary>要怎麼換連接埠？</summary>

示範用 `npm run demo -- --port 4600`，其他情況用 `openticket serve --port 4600`。如果連接埠已被占用，伺服器會改用下一個空的連接埠，並顯示實際使用的位址。
</details>

<details><summary>要怎麼停止伺服器？</summary>

如果是你啟動的，在它的終端機裡按 Ctrl+C。如果是 AI 啟動的，請 AI 把它停掉，或是結束 `openticket/run/server.json` 裡記錄的 `pid` 所對應的處理程序。
</details>

<details><summary>要怎麼從頭來過，或是整個移除？</summary>

示範：刪除 `demo/`，再執行一次 `npm run demo`。你的專案：刪除 `openticket/`、`.claude/skills/openticket/`、`.claude/launch.json` 裡的 `openticket` 項目，以及 `.claude/settings.json` 裡的 `hook.js` 這個 hook。
</details>

<details><summary>可以同時跑好幾個看板嗎？</summary>

可以，每個專案一個看板、一個伺服器。在同一個看板上再啟動第二個伺服器會被拒絕，並顯示「서버가 이미 떠 있음」，意思是伺服器已經在執行。兩個專案指定同一個連接埠時，最後會各自用上相鄰的連接埠。
</details>

<details><summary>如果沒有 AI 在監聽呢？</summary>

你的操作一樣會被保存，看板上會顯示「듣는 AI 없음」，意思是沒有 AI 在監聽。這些操作會留給它們對應的角色，之後以該角色開始監聽的對話，就算是新開的，也會馬上收到。
</details>

<details><summary>多個 AI 角色可以同時工作嗎？</summary>

可以。新看板從你和一個 AI 角色開始。用 `openticket people add` 新增更多角色；如果某個角色不需要自己的對話，可以用 `openticket people host` 讓另一個角色的對話代收它的訊息。每個對話以一個角色的身分監聽，收到給這個角色的內容。示範看板內建四個角色：企劃、網頁開發、伺服器開發和法務審查。
</details>

<details><summary>可以從 Notion 或 Jira 匯入嗎？</summary>

目前還不行。
</details>

<details><summary>可以搭配 Claude 以外的 AI 工具使用嗎？</summary>

工單指令都是一般的 shell 指令，所以任何能執行 shell 指令的工具都能讀寫工單。喚醒開著的對話這項功能支援的是 Claude Code。
</details>

## 文件

下面的文件都是以韓文撰寫。

| 我想要 | 閱讀 |
|---|---|
| 了解資料夾、檔案和資料格式 | [docs/specs/data-spec.md](../../docs/specs/data-spec.md) |
| 看看 AI 被要求做什麼 | [skills/openticket/SKILL.md](../../skills/openticket/SKILL.md) |

## 參與貢獻

先改[規格](../../docs/specs/data-spec.md)，再改測試，最後改程式碼。送出任何東西之前請先執行 `npm test`，也請不要加入相依套件。

## 貢獻者

[![貢獻者](https://contrib.rocks/image?repo=scv-c/openticket)](https://github.com/scv-c/openticket/graphs/contributors)

## 授權條款

Copyright © 2026 scv-c

Apache-2.0

## 字型

介面使用 [Pretendard 1.3.9](https://github.com/orioncactus/pretendard)。
Copyright (c) 2021 Kil Hyung-jin, with Reserved Font Name 'Pretendard'.
`web/fonts/` 中的字型檔案採用 SIL Open Font License 1.1 授權，授權全文在 `web/fonts/LICENSE.txt`。本專案的程式碼授權不適用於這些字型檔案。
