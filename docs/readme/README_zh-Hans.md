<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../docs/design/icon/mark/lockup-horizontal-dark.svg">
    <img src="../../docs/design/icon/mark/lockup-horizontal.svg" alt="Open ticket" height="40">
  </picture>
</p>

[English](../../README.md) · **简体中文** · [繁體中文](README_zh-Hant.md) · [Español](README_es.md) · [Français](README_fr.md) · [Bahasa Indonesia](README_id.md) · [日本語](README_ja.md) · [한국어](README_ko.md) · [Русский](README_ru.md) · [Tiếng Việt](README_vi.md) <!-- synced with README.md blob ff96eea59813ae06f8ea35e035d191b8c7a94b0b -->

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](../../LICENSE) [![Node 24 or newer](https://img.shields.io/badge/node-%3E%3D24-339933)](../../package.json) [![Tests](https://github.com/scv-c/openticket/actions/workflows/test.yml/badge.svg)](https://github.com/scv-c/openticket/actions/workflows/test.yml)

> Open ticket, Manage projects with AI!

Open ticket 是一个你和 AI 一起看的任务看板，可以放在 Claude 桌面应用的预览窗格里，也可以在浏览器里打开。你在看板上的操作，比如发一条评论、挪一张卡片、改一个截止日期，只要你**已经打开**的 AI 对话正在监听，不到一秒就会传到那里。AI 调用技能文件里写好的命令来操作看板，它做的事也会马上出现在你的屏幕上。每张工单都是你自己项目里的一个纯文本文件。

<p align="center"><img src="../../docs/images/how-it-works.svg" width="560" alt="一个来回：你在看板上的操作经过本地服务器，传到它对应的 AI 对话；AI 用命令回应，结果立刻显示在你的看板上；每张工单都是你项目里的纯文本文件"></p>

**你的工单和历史记录都是你自己电脑上的纯文本文件**。没有账号，没有云端，也没有任何追踪；Open ticket 只靠 Node 运行，没有需要安装的依赖包。服务器只监听 `127.0.0.1`，自己不会往外发送任何内容。只有用 `openticket serve --allow-delivery` 启动服务器，或设置了 `OPENTICKET_ALLOW_DELIVERY=1` 时，它才会把事件交给 `openticket/config.local.json` 里设定的命令或地址，所以别人给你的看板文件夹里的命令不会自己运行。页面也从不向互联网发请求，连字体都随代码一起提供。你的 AI 读取看板时，读到的内容会和这段对话的其他内容一样，发送到你使用的 AI 服务。

![看板：四列卡片。你正在看的卡片是蓝色边框，服务器开发 AI 正在看的卡片是绿色边框](../../docs/images/board.png)

## 快速开始

需要 Node 24 或更高版本。

```bash
git clone https://github.com/scv-c/openticket
cd openticket
npm run demo
```

**让这个终端一直开着**。它就是看板的服务器，按 Ctrl+C 就会停止。打开 <http://127.0.0.1:4519>，看到“할 일”“진행 중”“확인 필요”“끝남”四列，也就是待办、进行中、待确认、已完成，里面共有六张卡片，**就说明成功了**。

### 连接你的 AI

1. 再打开**第二个**终端，在 `npm run demo` 生成的演示文件夹里启动 Claude Code：先 `cd openticket/demo`，再 `claude`。如果用的是 Claude 桌面应用，就改为打开 `demo` 文件夹。
2. 粘贴下面这一行。监听的意思是：AI 在后台一直运行着一条命令，等待看板上发生的事。

   ```
   打开看板，以策划的身份开始监听
   ```

3. AI 会按照演示事先放进文件夹的技能文件来操作。服务器已经在运行，所以 AI 不会再启动一个，而是直接连上它，开始监听，并给你一个以 `?session=…` 结尾的链接。session 指的是一个已经打开的 AI 对话，通过这个链接，你的屏幕就和这个对话关联起来了。
   - 在 Claude 桌面应用里，预览窗格会自动打开这个链接。
   - 在终端里，把链接粘贴到浏览器的地址栏。如果找不到了，就让 AI 再运行一次 `openticket url`。
4. 在 T-12 卡片“로그인 화면 기획”上点评论图钉，选择“기획자에게 묻기”，也就是向策划提问，然后发送 `请把按钮文字改短一点`。不到一秒，对话就会被唤醒，随后在那张卡片上回答。

如果看板右上角显示“AI가 듣는 중”，也就是有 AI 正在监听，而且你的评论下面出现了回答，**就说明成功了**。

卡住了？在克隆下来的 `openticket` 根目录打开 Claude Code 或其他 AI 编程助手，粘贴：

```
阅读 docs/readme/README_zh-Hans.md 和 skills/openticket/SKILL.md，启动 Open ticket 演示，用技能把你自己连上，然后告诉我该点哪里。
```

技能的原始文件在 `skills/openticket/`。`init` 和演示会把它复制到每个项目的 `.claude/skills/openticket/`，Claude Code 就是在那里查找技能的。

## 一个来回的流程

```
你在页面上操作 → 服务器记录下来 → 你开着的 AI 对话被唤醒 → AI 用命令回应 → 你在页面上看到结果
```

- 开始监听时，AI 会让 `openticket wait` 在后台运行。你一有操作，服务器就用一行文字说明发生了什么，并结束这条命令；后台命令结束了，Claude Code 就会唤醒这个对话。
- 看板和对话之间没有云端，也没有 MCP 连接器。Open ticket 是有意不用 MCP 的：最重要的是让你在页面上的操作送达 AI，而 MCP 没有给服务器提供唤醒已打开对话或新开对话的方法。Open ticket 的服务器按顺序保存每一个事件，所以即使 AI 中途停止监听了一段时间，重新开始监听后也能马上读到错过的内容。
- AI 自己做的改动不会唤醒任何人，所以 AI 之间不会互相触发、陷入循环。

## 为什么做它

- **连到你已经打开的对话**，而不是为每张卡片新开一个智能体。
- **不只是移动卡片**。评论、改日期、做选择、批准，都会传到对话里。
- **你一指，它就懂“这个”**。你和 AI 都能看到对方在看哪张卡片，所以“把这个推到周五”直接就能用。
- **“轮到我”告诉你该做什么**。点屏幕顶部的“내 차례”标签，就能看到等你处理的选择和回答；如果你选择自己确认做完的工作，批准也会出现在这里。
- **工单就是文件**。`openticket/tickets/` 里的 Markdown 和 `openticket/images/` 里的 WebP 图片，不用这个应用也能直接读。
- **截图很轻，不用另外安装什么**。粘贴或附加的 PNG 图片，Open ticket 会自己转成 WebP，通常不到原来的一半大小；超过 1 MB 的会被缩小。不超过上限的 WebP 图片原样保存，JPEG 等其他格式会被拒绝，并说明原因。
- **小而快**。零依赖，页面上的操作不到一秒就能传到开着的对话。

## 四个页面

| 页面 | 你会看到 | |
|---|---|---|
| 看板 `/` | 按列排好的卡片。在“轮到我”里可以就地选择、批准和回答 | <img src="../../docs/images/turn.png" width="320" alt="在看板上打开的“轮到我”面板"> |
| 工单 `/detail.html?id=T-12` | 概要、步骤、确认过的和没确认的、要做的决定、图片、评论 | <img src="../../docs/images/detail.png" width="320" alt="工单详情"> |
| 日程 `/gantt.html` | 从里程碑一直到每个 task 的日期条，仅供查看 | <img src="../../docs/images/gantt.png" width="320" alt="日程"> |
| 人员 `/people.html` | 每个人和每个 AI 角色负责的卡片，以及那个 AI 是否在监听 | <img src="../../docs/images/people.png" width="320" alt="人员"> |

## 这样跟你的 AI 说

| 你说 | 会发生什么 |
|---|---|
| “打开看板，开始监听” | 需要时先启动服务器，打开看板，然后一直监听 |
| “把这个推到周五” | 读取你正在看的卡片，修改它的截止日期，并告诉你哪些父工单的日期也跟着变了 |
| “现在轮到我做什么？” | 列出等你处理的事：选择、批准、回答 |
| “给我看看看板” | 直接在聊天里画出看板，用聊天窗口能显示的形式 |
| “在 T-10 下面为错误提示文案建一个 task” | 在对应的父工单下面创建工单 |
| “检查一下看板” | 列出有问题的地方：损坏的文件、违反规则的父工单和日期、不是 WebP 的图片、超过大小上限的文件 |
| “加一个 QA 列” | 在看板上添加列或重命名列。一个看板有三到七列 |
| “做完的工作我自己来批准” | 做完的工作会停在待确认里，等你批准。说“做完的工作自动关闭”就能切换回去 |
| 向 AI 提问的卡片评论 | AI 会在那张卡片上回答，而不是在聊天里 |

如果一项改动还会缩短其他工单的期限，AI 会先问你，例如：“把 T-10 的截止日期改到 12-08，它下面的 task T-13 也会从 12-10 提前到 12-08。要继续吗？”

## 在你的项目里使用

```bash
cd my-project
node <path-to-openticket>/src/cli/main.js init
```

`init` 会安装四样东西，已有的内容一律不覆盖，所以重复运行也没问题：

- `openticket/`：看板文件夹
- `.claude/skills/openticket/`：AI 遵循的技能文件
- `.claude/launch.json` 里的一条 `openticket` 配置，让 Claude 桌面应用能在预览窗格里打开看板。其他配置保持不变
- `.claude/settings.json` 里的一个钩子。每次你说话，AI 都会同时收到看板的规则和当前状态，所以你交代的工作都会记到一张工单上，随时更新进度，完成时附上可供核对的依据。其他设置保持不变

可以用 `--no-skill`、`--no-preview` 或 `--no-hook` 关掉其中一部分，用 `--sample` 加入示例工单。

**项目已经做了很久**：告诉 AI “把我们到目前为止做的事搬到看板上”。它会用 `openticket survey` 读取你的文档和 git 历史，把已完成、进行中和接下来要做的工作整理成一棵草稿树给你看；你同意后，再用 `openticket import` 一次性加进去。你的项目文件只会被读取，绝不会被修改。之后在那个项目里打开 Claude Code，说“打开看板，开始监听”。以后想换成新版技能，删掉 `.claude/skills/openticket/` 再运行一次 `init` 即可。

**Git**：`openticket/run/` 和 `openticket/config.local.json` 不会进入 git，因为看板文件夹自带的 `.gitignore` 已经把它们排除了。设置、工单、评论、图片和历史记录，你愿意的话可以提交。Open ticket 从不替你提交或推送；只有 `openticket survey` 会读取 git 历史。

**图片与看板检查**：在页面上粘贴或用 `openticket attach` 附加的图片都会存成 WebP。PNG 文件由 Open ticket 自己转换，超过 1 MB 上限的会缩小到上限以内；JPEG、GIF 以及超过上限的 WebP 会被拒绝，并说明原因。每累计 10 次修改，服务器就检查一次看板，发现问题时会通知页面和正在监听的 AI。`openticket doctor` 可以随时运行同样的检查，`openticket webp --all` 能把看板上以前的 PNG 图片一次性转成 WebP。“每 10 次修改”和“1 MB 上限”这两个数字都在 `openticket/config.json` 里：一个是 `check.everyEdits`，设为 0 就关闭检查；另一个是 `content.maxBytes`。

<details>
<summary>文件夹结构</summary>

```
my-project/
├─ .claude/
│  ├─ skills/openticket/   技能，由 init 复制过来
│  ├─ launch.json          预览设置，init 会加入 openticket 这一条
│  └─ settings.json        钩子设置，init 会加入一个钩子
└─ openticket/              看板的所有东西都在这里
   ├─ config.json           层级、列、人员、要询问哪些警告、做完的工作如何批准、看板检查、大小上限
   ├─ config.local.json     仅限这台电脑：默认的 AI 对话、事件要交给的命令或地址、端口。不进 git
   ├─ events.jsonl          历史：谁在什么时候做了什么，一行一条
   ├─ tickets/
   │  ├─ M-1.md             一个里程碑
   │  ├─ T-12.md            一张工单 = 一个文本文件
   │  └─ T-12.comments.md   它的评论
   ├─ images/T-12/1.webp    按工单编号存放的 WebP 图片
   └─ run/                  运行时的记录：谁在看什么，哪个 AI 在监听。不进 git
```
</details>

## 值得知道的三条规则

- **层级**依次是里程碑 › epic › feature › task：里程碑是像首次发布这样有预定日期的目标，epic 是像账号这样的一大块，feature 是像登录这样的一个功能，task 是像登录页面策划这样的一项具体工作。task 下面不能再挂其他工单。
- **日期**。父工单的日期范围总是涵盖它的子工单。子工单的时间拉长，父工单也会跟着拉长。如果你的修改会改变其他工单的日期，页面会先提醒你。
- **人来决定，做完的工作自动关闭**。AI 交付工作并附上依据后，卡片会直接进入已完成，同时告诉你这是新完成的工作。轮到你处理的，是在选项之间做选择和回答问题；还在等这些的工作会留在待确认里。AI 会把选项连同风险和推荐一起列出来，并且只记录你明确说出的选择。如果你更想逐项批准做完的工作，告诉 AI 就行，之后批准也会出现在“轮到我”里。演示看板一开始就是这样设置的，所以 T-15 会在那里等你批准。

## 命令

`openticket` 的运行方式是 `node <path-to-openticket>/src/cli/main.js`。在仓库里运行一次 `npm link`，之后就能用短名字调用。

| 命令 | 作用 |
|---|---|
| `openticket init [--sample]` | 创建看板，安装技能、预览设置和钩子 |
| `openticket survey` | 收集进行中项目的文档和 git 历史里的信息，准备搬到看板上 |
| `openticket import --from drafts.json --dry-run` | 以树状预览多张草稿工单。去掉 `--dry-run` 就会一次性加入 |
| `openticket serve` | 启动本地服务器，默认地址是 `127.0.0.1:4519`。加上 `--allow-delivery` 才会把事件交给 `openticket/config.local.json` 里的命令或地址 |
| `openticket list` · `show <id>` | 列出工单 · 显示一张工单及其评论 |
| `openticket new task "<title>" --parent T-10` | 创建工单 |
| `openticket set <id> --due 2026-12-11` | 修改字段：日期、负责人、摘要等 |
| `openticket move <id> review` | 把卡片移到另一列 |
| `openticket config` | 查看和修改看板的列，以及做完的工作如何批准 |
| `openticket people` | 查看、添加、重命名或移除 AI 角色，也可以让另一个角色的对话代收某个角色的消息 |
| `openticket comment <id> "<text>" --ask --to me` | 用 `--ask` 发提问，用 `--note` 发备注 |
| `openticket attach <id> shot.png` | 附加图片。PNG 会转成 WebP，并缩小到大小上限以内 |
| `openticket doctor` | 检查看板：文件格式、父工单、层级和日期、不是 WebP 的图片、超过上限的文件 |
| `openticket webp shot.png` · `webp --all` | 把一张 PNG 图片转成 WebP，放在原图旁边 · 把看板上所有旧 PNG 图片转成 WebP |
| `openticket turn --as me` | 等你处理的事 |
| `openticket draw board --format md` | 为聊天窗口画出看板 |
| `openticket wait --as <role>` | 等待一次，直到有事发生。AI 用的就是它 |

所有命令及其输出：[skills/openticket/references/commands.md](../../skills/openticket/references/commands.md)。

## 运行要求

Node 24 或更高版本，用来获取代码的 git，以及 AI 这一端的 Claude Code。Open ticket 本身不需要账号、API 密钥、Docker 或任何付费服务。

## 支持的环境

- macOS，Node 24 或更高版本
- 唤醒开着的对话：Claude Code，在终端或 Claude 桌面应用里都可以
- 读写工单：任何能运行 shell 命令的工具

## 路线图

- 通过 npm 安装
- 触屏拖动卡片
- 多台电脑共用一个看板
- 英文界面
- 在 Claude Code 以外的 AI 工具中唤醒对话

## 常见问题

<details><summary>需要注册账号吗？</summary>

不需要。Open ticket 没有注册，也没有密钥。Claude Code 本身照常需要登录。
</details>

<details><summary>我的数据在哪里？</summary>

在你项目的 `openticket/` 文件夹里：Markdown 和 JSON 文件，加上 WebP 图片。Open ticket 不会把它们存到别的地方；你的 AI 从看板读到的内容，会随那段对话发送到你使用的 AI 服务。
</details>

<details><summary>运行 <code>init</code> 之后应该看到什么？</summary>

一个有四列的空看板：“할 일”“진행 중”“확인 필요”“끝남”，也就是待办、进行中、待确认、已完成。想改列名或列数，跟 AI 说就行。要建第一张工单，可以对 AI 说“建一张工单”，或者用 `openticket new task "<title>"` 创建。
</details>

<details><summary>怎么修改端口？</summary>

演示用 `npm run demo -- --port 4600`，其他情况用 `openticket serve --port 4600`。如果端口被占用，服务器会换到下一个空闲端口，并打印实际使用的地址。
</details>

<details><summary>怎么停止服务器？</summary>

如果是你启动的，在它的终端里按 Ctrl+C。如果是 AI 启动的，让 AI 停掉它，或者结束 `openticket/run/server.json` 里记录的 `pid` 对应的进程。
</details>

<details><summary>怎么从头再来，或者彻底删除？</summary>

演示：删除 `demo/`，再运行一次 `npm run demo`。你的项目：删除 `openticket/`、`.claude/skills/openticket/`、`.claude/launch.json` 里的 `openticket` 配置，以及 `.claude/settings.json` 里的 `hook.js` 钩子。
</details>

<details><summary>能同时运行多个看板吗？</summary>

可以，每个项目一个看板、一个服务器。在同一个看板上再启动第二个服务器会被拒绝，并显示“서버가 이미 떠 있음”，意思是服务器已经在运行。两个项目要用同一个端口时，会分别落到相邻的端口上。
</details>

<details><summary>如果没有 AI 在监听呢？</summary>

你的操作照样会保存，看板上会显示“듣는 AI 없음”，意思是没有 AI 在监听。这些操作会留给它们对应的角色，之后以该角色开始监听的对话，即使是新开的，也会马上收到。
</details>

<details><summary>多个 AI 角色可以同时工作吗？</summary>

可以。新看板从你和一个 AI 角色开始。用 `openticket people add` 添加更多角色；如果某个角色不需要单独的对话，可以用 `openticket people host` 让另一个角色的对话代收它的消息。每个对话以一个角色的身份监听，收到发给这个角色的内容。演示看板自带四个角色：策划、Web 开发、服务器开发和法务审核。
</details>

<details><summary>可以从 Notion 或 Jira 导入吗？</summary>

暂时还不行。
</details>

<details><summary>能和 Claude 以外的 AI 工具一起用吗？</summary>

工单命令都是普通的 shell 命令，所以任何能运行 shell 命令的工具都能读写工单。唤醒开着的对话这一功能，支持的是 Claude Code。
</details>

## 文档

下面的文档都是用韩语写的。

| 我想 | 阅读 |
|---|---|
| 了解文件夹、文件和数据格式 | [docs/specs/data-spec.md](../../docs/specs/data-spec.md) |
| 看看 AI 被要求做什么 | [skills/openticket/SKILL.md](../../skills/openticket/SKILL.md) |

## 参与贡献

先改[规格](../../docs/specs/data-spec.md)，再改测试，最后改代码。提交之前请运行 `npm test`，也请不要添加依赖。

## 贡献者

[![贡献者](https://contrib.rocks/image?repo=scv-c/openticket)](https://github.com/scv-c/openticket/graphs/contributors)

## 许可证

Copyright © 2026 scv-c

Apache-2.0

## 字体

界面使用 [Pretendard 1.3.9](https://github.com/orioncactus/pretendard)。
Copyright (c) 2021 Kil Hyung-jin, with Reserved Font Name 'Pretendard'.
`web/fonts/` 中的字体文件采用 SIL Open Font License 1.1 授权，许可证全文见 `web/fonts/LICENSE.txt`。本项目的代码许可证不适用于这些字体文件。
