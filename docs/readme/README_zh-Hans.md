<div align="center">

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../docs/design/icon/mark/lockup-horizontal-dark.svg">
    <img src="../../docs/design/icon/mark/lockup-horizontal.svg" alt="Open ticket" height="40">
  </picture>
</p>

[English](../../README.md) · **简体中文** · [繁體中文](README_zh-Hant.md) · [Español](README_es.md) · [Français](README_fr.md) · [Bahasa Indonesia](README_id.md) · [日本語](README_ja.md) · [한국어](README_ko.md) · [Русский](README_ru.md) · [Tiếng Việt](README_vi.md) <!-- synced with README.md blob faa34e521ff16ab982bc41fc50a4016178632a74 -->

[![Docs](https://img.shields.io/badge/docs-scv--c.github.io%2Fopenticket-1f6feb)](https://scv-c.github.io/openticket/) [![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](../../LICENSE) [![Node 24 or newer](https://img.shields.io/badge/node-%3E%3D24-339933)](../../package.json) [![Tests](https://github.com/scv-c/openticket/actions/workflows/test.yml/badge.svg)](https://github.com/scv-c/openticket/actions/workflows/test.yml)

Open ticket, Manage projects with AI!

**[阅读文档](https://scv-c.github.io/openticket/)**（英文）

</div>

# Open ticket

**Open ticket** 是一个让你和 Claude Code 一起工作的任务看板。看板显示在 Claude 桌面应用的预览窗格或浏览器标签页里，而你已经开着的 Claude Code 对话会在一旁监听，随时等着看板上的动静。你在卡片上发评论、移动卡片或修改截止日期，那个对话都会知道，所以你不必再到聊天里描述一遍刚才在屏幕上做了什么。AI 也会在看板上回应你。它通过 Open ticket 的命令来工作，发出的评论、新建的工单和状态变更，都会随着它的操作即时出现在你的屏幕上。

一块看板上只有一个人，也就是你，AI 角色则可以按需设置，比如策划和后端开发。每个角色都在各自的对话里监听，也可以让一个对话代为处理另一个角色的工作。你在卡片上做的事，会送到负责这张卡片的角色，或是你在评论里指定的角色，也就总会落在已经掌握上下文的对话里。你和 AI 还能看到对方正在看哪张卡片（对 AI 来说，就是它最后读过或改过的那张工单），所以不用报工单编号，一句“把这个推到周五”就够了。AI 需要你做决定或回答问题时，会在卡片上发问，而屏幕顶部的 **Waiting on me** 标签会把所有等你处理的事汇总在一起。

工单就是你项目里 `openticket/` 文件夹中的 Markdown 文件。你可以像对待其他代码一样阅读、diff 和提交它们，就算哪天不再用 Open ticket，这些文件也照样能读。Open ticket 本身只靠 Node 运行，不需要安装任何依赖包。

![看板：四列卡片。你正在看的卡片是蓝色边框，后端 AI 正在看的卡片是绿色边框](../../docs/images/board.png)

这是演示看板。标着 **Me** 的蓝色边框就是你正在看的卡片，绿色边框则是后端 AI 正在看的卡片。卡片角上的图钉各挂着一串评论，图钉上出现红色的 ! 就表示其中还有未读的评论。

<br>

# 为什么说 Open ticket 对 AI 友好

我们用过的 AI 工具和控制台，大多只支持一个方向：把 AI 做了什么展示给你，并保持更新。另一个方向是缺的：你在那个界面上改了什么，没有任何东西会把它带回 AI 正在工作的那个对话。它们大多是 SaaS 产品，或者是工作方式已经固定的项目管理服务；AI 可以往里面推送更新，它们却没有办法进入 AI 的对话。Open ticket 补上的正是这个缺失的方向：从看板回到正在工作的那个对话。

我们希望各行各业的人都不必先学会项目管理工具，只要跟自己的 AI 说说话，就能开一块自己的看板来管项目。目前安装 Open ticket 还需要用到终端，但装好之后，日常的记录工作就由 AI 用简单的命令来完成：创建工单、移动工单、写下进度；你则盯着看板，指指卡片，写写评论，最后拍板。

Open ticket 也是为越来越多人使用 AI 的方式而设计的：把工作分给好几个 AI 角色，或者用一套自己的个人 AI 环境。每个 AI 角色都在各自的对话里监听，并通过技能文件了解这块看板。每个操作都是一条普通的 shell 命令，每张工单都是你项目里的一个文本文件，所以这块看板本来就是要和这样的环境放在一起用的。

<br>

# 快速开始

你需要 Node 24 或更高版本，以及 Claude Code。Open ticket 支持 macOS。界面有韩语和英语两种：新看板默认是韩语，想要英语看板，可以让 AI 建英语看板，或者在 `openticket init` 后加上 `--lang en`，下面的步骤就是这样做的。教 AI 使用看板的技能会按看板的语言安装，之后也能在看板设置界面里切换看板的语言。先把代码克隆到任意一个文件夹里：

```bash
git clone https://github.com/scv-c/openticket
```

然后在你想管理的项目里建一块看板，可以请 Claude Code 来做，也可以自己动手。两种方式的结果是一样的：一块看板、你定下的角色，以及负责接手各角色工作的对话。下文中的 `<openticket>` 是你克隆下来的文件夹，命令里的 `openticket` 是 `node <openticket>/src/cli/main.js` 的简写（在那个文件夹里运行一次 `npm link`，就能照原样输入）。

| | 请 AI 来做 | 或者自己动手 |
|---|---|---|
| 创建看板 | 在你的项目里打开 Claude Code（在终端里运行 `claude`，或者在 Claude 桌面应用里打开这个文件夹），然后粘贴：<br>`阅读 <openticket>/skills/openticket/en/SKILL.md，然后在这个项目里设置一块英语的 Open ticket 看板` | 在你的项目里运行 `openticket init --lang en` |
| 打开看板 | AI 启动看板的服务器，并打开看板 | 在你的项目里运行 `openticket serve`，再打开它打印出来的地址。第一次打开时，一段简短的导览会告诉你哪里有什么 |
| 角色 | AI 会先问你，是让一个 AI 对话包办所有事，还是想把工作分成几个角色；角色的名字就用你给的。事先不会给任何角色命名 | 用你自己起的名字逐个添加角色，可以在看板设置页面里添加，这个页面由顶部的齿轮按钮打开；也可以用 `openticket people add design Designer` 这样的命令 |
| 对话 | AI 在这个对话里监听；你添加的角色，它要么在这里代为处理它们的工作，要么帮你为每个角色各开一个对话 | 为每个角色，在你的项目里打开 Claude Code，粘贴 `在 openticket 看板上，以 Designer (design) 的身份开始监听`；也可以让一个正在监听的角色用 `openticket people host design ai` 代为处理它的工作。在人员页面可以看到哪些角色正在监听 |
| 最初几步 | AI 会在看板上放一张名为“Getting started with Open ticket”的卡片，带你走完它的五个步骤，从把你的工作放到卡片上，到针对刚点开的那张卡片向 AI 提问 | 在那个对话里说“打开看板，开始监听”；如果看板上还没有工单，AI 会推荐同一张卡片 |

AI 替你打开看板时，用的是一个以 `?session=…` 结尾的链接。session 指的是一个打开着的 AI 对话；通过这个链接打开看板，看板就能知道你的屏幕属于哪个对话，所以你在那里做的事，凡是不针对某个特定角色的，都会发到这个对话。Claude 桌面应用会在预览窗格里打开这个链接。如果用的是终端，就把链接粘贴到浏览器的地址栏；链接要是找不到了，就让 AI 再运行一次 `openticket url`。

如果卡住了，就在克隆下来的 `openticket` 文件夹顶层打开 Claude Code，然后粘贴：

```
阅读 docs/readme/README_zh-Hans.md 和 skills/openticket/en/SKILL.md，然后帮我在位于 <路径> 的项目里设置好 Open ticket，并告诉我该点哪里。
```

## 先看看界面

想在连接 AI 之前先四处看看，就启动演示看板。它的工单、评论和四个 AI 角色（策划、前端开发、后端开发和法务审核）都是为演示虚构的。你自己项目里的看板一开始只有你和一个 AI，其余角色都由你自己添加并命名。

```bash
cd openticket
node src/cli/main.js init --sample --lang en --board demo/openticket
npm run demo
```

第二行命令会在 `demo/openticket` 里创建一块英语的演示看板，随后 `npm run demo` 会在这个终端里启动看板的服务器。让这个终端保持运行（按 Ctrl+C 会停止服务器），再打开 <http://127.0.0.1:4519>。你应该能看到四列共六张卡片，四列分别是 To do、Doing、Review 和 Done。顶部的 **Waiting on me** 标签显示有四项，因为演示一开始就为你准备了一个要做的决定、两个要回答的问题，以及一个等你批准的已完成任务 T-15。

如果没有第二行命令，`npm run demo` 创建的演示看板是韩语的。如果已经运行过演示，先删除 `demo/`。

<br>

# 两种用法

工作可以自己放到看板上，也可以在对话里让 AI 去做。两种方式生成的是同一种卡片，可以在同一块看板上混用。

- **在看板上**：在 To do 列的末尾点 **+ Add a card**，用一行写下要做的事，再选一个负责人。选 **Me** 并点 **Add**，就是你自己的卡片。选一个 AI 角色并点 **Hand over**，卡片会连同一条请它接手的评论交给这个角色，正在监听这个角色的对话会马上开始做。
- **在对话里**：用你自己的话告诉 AI 你要什么。它会建卡片，或者接手已有的卡片，边做边把进展记在卡片上，做完后附上它确认过的内容交上来。

你在屏幕上做的事，会送到负责这张卡片的 AI 角色，或你在评论里指定的角色。AI 做的事会立刻显示在你的屏幕上，不会唤醒任何人。

<br>

# 一个来回的流程

<p align="center"><img src="../../docs/images/how-it-works.svg" width="560" alt="一个来回：你在看板上的操作经过本地服务器，传到它对应的 AI 对话；AI 用命令回应，回应会立刻出现在你的看板上；每张工单始终是你项目里的纯文本文件"></p>

看板和你的对话之间，只隔着你自己电脑上的一个小服务器。AI 开始监听时，会让 `openticket wait` 在后台运行，这条命令会一直等着，直到你在看板上有所操作。随后服务器记录下你的操作，输出一行说明，并结束这条命令。每当对话里的某条后台命令结束，Claude Code 就会唤醒这个对话，于是 AI 读到那一行，用 Open ticket 命令作出回应，再重新开始等待；与此同时，服务器会把结果显示在你的屏幕上。

评论、选择、批准和退回，都会立刻唤醒对话。移动卡片、修改日期等其他编辑，则会等你停手之后（默认三秒）再一起送达，所以就算你重新排列了五张卡片，正在监听的对话也只会被唤醒一次。如果设置了接收事件的命令或网址（见“哪些内容会离开你的电脑”），每一项改动会单独送出。等待本身不花任何成本，每次唤醒则是那个对话里普通的一轮，和其他消息一样计入你的用量。

AI 做的改动从不唤醒任何人，这样两个 AI 角色就不会互相触发、陷入无休止的循环。AI 角色之间仍然可以在卡片上给对方留评论，对方会在下次被唤醒时读到。

服务器会把每个事件按顺序写进 `openticket/events.jsonl`，并记住每个角色读到了哪里。停止监听了一阵子的对话，或者同一角色新开的对话，只要重新开始监听，就能马上收到错过的内容。

Open ticket 不使用 MCP。MCP 让 AI 能调用服务器的工具，却没有给服务器任何办法，去让一个空闲的对话开始新的一轮，或者新开一个对话。如果走 MCP，AI 要等到下次自己决定去检查看板时，才会知道你在屏幕上做了什么。

<br>

# 哪些内容会离开你的电脑

看板的服务器只监听 `127.0.0.1`，所以其他机器连不上它，它自己也不会往外发送任何东西。页面同样不会向互联网发请求，连字体都是随代码一起提供的。不过，你的 AI 从看板上读到的内容确实会离开你的电脑：这些内容会和对话的其余部分一起发送到你使用的 AI 服务，其中也包括钩子给你发出的每条消息附上的几行简短说明（见“在你的项目里使用”）。

如果有些事件没有任何正在监听的对话来接收，你还可以让 Open ticket 把它们转交给 `openticket/config.local.json` 里设定的命令或网址。它会运行那条命令，把事件以 JSON 形式传给命令的标准输入，或者把同样的 JSON 以 POST 请求发到那个网址。如果事件所属的角色在过去七天里有过对话、但现在没有在监听，JSON 的 `roles[].session` 里会带上那个对话的 ID，命令还会在环境变量 `OPENTICKET_SESSION` 里拿到它，这样程序就能接着那个对话继续，而不用新开一个。请让程序在每条写入看板的命令上加 `--as <role>`；不加的话，这次写入会被拒绝，或者被算作你做的而再次送出。只有在你允许之后，它才会这样做，方法是用 `openticket serve --allow-delivery` 启动服务器，或者设置 `OPENTICKET_ALLOW_DELIVERY=1`。之所以要你先允许，是因为这个文件可能就夹在别人给你的看板文件夹里，而其中的命令绝不应该只因为你打开了别人的看板就运行。

<br>

# 值得知道的规则

工单分为四个层级：里程碑 › epic › feature › task。里程碑是有预定日期的目标，比如首次发布。epic 是其中的一大块，比如账号；feature 是一项功能，比如登录；task 则是一项具体的工作，比如登录页面策划。task 是最小的单位，下面不能再挂其他工单。

父工单的日期总是涵盖子工单的日期。把子工单拉长到超出父工单，父工单就会跟着拉长，并且一级一级往上延伸，直到最顶层。如果父工单的日期原本和子工单完全吻合，子工单缩短时它也会跟着缩回去；而你特意留了余量的父工单，会保留这段余量。要是你在页面上的某个改动会挪动其他工单的日期，页面会在保存之前先告诉你是哪些工单。

AI 完成一项任务后，会把卡片连同依据一起移到 Review，依据就是它确认了什么、又有什么没能确认。在新看板上，卡片随后会直接进入 Done，并出现在 **Recently finished** 里；但如果这张卡片上还有等你做的选择或回答，它就会留在 Review 里等着。决定权始终在你手里。选择和回答会进入 **Waiting on me**；AI 会列出各个选项和它们的风险，并给出推荐，但只记录你真正做出的选择。如果你更想亲自批准做完的工作，告诉 AI 就行，之后批准也会进入 **Waiting on me**。演示看板一开始就是这样设置的，所以 T-15 正等着你批准。

<br>

# 四个页面

四个页面显示的都是同一批工单，只要有任何变化就会立刻更新。

| 页面 | 你会看到 | |
|---|---|---|
| 看板 `/` | 按列排好的卡片。在 **Waiting on me** 里可以就地选择、批准和回答，**Overdue** 标签则只显示已过截止日期且尚未完成的卡片 | <img src="../../docs/images/turn.png" width="320" alt="在看板上打开的 Waiting on me 面板"> |
| 工单 `/detail.html?id=T-12` | 概要、步骤、确认过的和没确认的、要做的决定、图片、评论 | <img src="../../docs/images/detail.png" width="320" alt="工单详情"> |
| 时间线 `/gantt.html` | 从里程碑一直到每个 task 的日期条，仅供查看。顶部的标签可以把日期条筛选为 **All**、**Open**、**Finished** 或 **Overdue** 的工作 | <img src="../../docs/images/gantt.png" width="320" alt="时间线"> |
| 人员 `/people.html` | 每个人和每个 AI 角色负责的卡片，以及那个 AI 是否在监听 | <img src="../../docs/images/people.png" width="320" alt="人员"> |

sprint 是一个起了名字、用来把 task 归在一起的日期范围。看板上有 sprint 时，看板、时间线和人员页面的筛选栏最前面会多出一个 sprint 按钮，用它可以只看某一个 sprint 的工作，一开始选中的是包含今天的那个 sprint。添加和编辑 sprint，请到看板设置页面的 **Sprints** 里，也可以让 AI 来做。详细说明见文档中的 [看板导览](https://scv-c.github.io/openticket/board-tour.html#choosing-a-sprint) 和 [设置](https://scv-c.github.io/openticket/settings.html#sprints)（均为英文）。

<br>

# 这样跟你的 AI 说

你不需要学这些命令，因为技能会把它们教给 AI。用你自己的话说就行：

| 你说 | 会发生什么 |
|---|---|
| “打开看板，开始监听” | 需要时先启动服务器，打开看板，然后一直监听 |
| “把这个推到周五” | 读取你正在看的卡片，修改它的截止日期，并告诉你哪些父工单的日期也跟着变了 |
| “有什么在等我处理？” | 列出等你处理的事：选择、批准、回答 |
| “把看板给我看看” | 直接在聊天里画出看板，用聊天窗口能显示的形式 |
| “在 T-10 下面为错误提示文案建一个 task” | 在正确的父工单下面创建工单 |
| “检查一下看板” | 列出有问题的地方：损坏的文件、违反规则的父工单和日期、不是 WebP 的图片、超过大小上限的文件 |
| “加一个 QA 列” | 在看板上添加列或重命名列。一个看板有三到七列 |
| “把下周设成一个 sprint” | 用下周的日期添加一个 sprint。sprint 只会在你要求时才改动，删除某个 sprint 之前，AI 会先告诉你哪些卡片会移到 **Not in a sprint** |
| “做完的工作我自己来批准” | 做完的工作会停在 Review 里，等你批准。说“做完的工作自动关闭”就能切换回去 |
| 向 AI 提问的卡片评论 | AI 会在那张卡片上回答，而不是在聊天里 |

如果某个改动还会让其他工单的期限缩短，AI 会先问你，例如：“把 T-10 的截止日期改到 12-08，它下面的 task T-13 也会从 12-10 缩短到 12-08。要继续吗？”

<br>

# 在你的项目里使用

在“快速开始”里，`init` 是由 AI 替你运行的。想自己运行的话，先进入你的项目顶层：

```bash
cd my-project
node <path-to-openticket>/src/cli/main.js init --lang en
```

它会安装四样东西，已有的内容一律不覆盖，所以重复运行也很安全：

- `openticket/`：看板文件夹。
- `.claude/skills/openticket/`：看板语言对应的技能，是本仓库 `skills/openticket/en/`（英语看板）或 `skills/openticket/`（韩语看板）的副本。Claude Code 会在 `.claude/skills/` 里查找项目的技能，而 AI 正是靠这个技能学会命令和看板规则的。
- `.claude/launch.json` 里的一条 `openticket` 配置，让 Claude 桌面应用能在预览窗格里打开看板。AI 也是通过这条配置找到 `openticket` 命令的，所以不需要往 PATH 里添加任何东西。
- `.claude/settings.json` 里的一个钩子，它会给你发出的每条消息附上三行简短说明：看板是什么、在看板上记录工作的规则，以及看板当前的状态，也就是你正在看的卡片、进行中的工作，以及分别有多少事在等你和等 AI。如果这个对话是以某个角色的身份监听，而这个角色带有说明它做什么的备注，或者带有要遵循的智能体或技能，钩子还会多附上第四行，把它们显示出来。正是靠它，你在聊天里交代的工作才会落到一张工单上，过程中随时记下进度，AI 把工作交去待确认时也会附上依据。

这些文件里的其他配置和设置，`init` 都会原样保留。可以用 `--no-skill`、`--no-preview` 或 `--no-hook` 关掉其中某些部分，用 `--sample` 加入虚构的演示工单和角色。然后在这个项目里打开 Claude Code，说“打开看板，开始监听”。如果看板上还没有工单，AI 会先问你想怎么设置角色，再带你走一遍“Getting started”卡片。以后想换成更新的技能，或者在切换看板语言后换成新语言的技能，删掉 `.claude/skills/openticket/` 再运行一次 `init` 即可。

AI 根据你的某个 Claude Code 智能体来添加角色时，比如你项目的 `.claude/agents/` 里的一个，会把那个智能体的名字写在这个角色上，作为它要遵循的智能体或技能。之后以这个角色的身份监听的对话会遵循同一个智能体或技能，所以你打开对话时不必再说出它的名字。详情见“常见问题”里关于 AI 角色的那一条。

## 已经在进行中的项目

对 AI 说“把我们到目前为止做的事搬到看板上”。它会用 `openticket survey` 读取你的文档和 git 历史，把已完成的工作、进行中的工作和接下来要做的事整理成一棵草稿工单树给你看。你同意之后，它会用 `openticket import` 一次性全部加进去。你的项目文件只会被读取，绝不会被修改。如果 `init` 在你的项目顶层发现了 git 仓库或 Markdown 文件，它会在运行结束时建议你这么做；在新看板上，AI 也会把它作为“Getting started”卡片的一个步骤提出来。

## Git

看板文件夹有自己的 `.gitignore`，它把两样东西挡在 git 之外：一个是 `openticket/run/`，服务器运行期间会在这里存放记录；另一个是 `openticket/config.local.json`，里面是只对这台电脑生效的设置。至于设置、工单、评论、图片和历史记录，如果你想把它们放进仓库，可以自己提交。Open ticket 从不替你提交或推送，也只有在执行 `openticket survey` 时才会读取你的 git 历史。

## 图片与看板检查

在页面上粘贴或用 `openticket attach` 附加的图片都会存成 WebP。WebP 的体积通常不到同一张图存成 PNG 的一半，能让你提交的看板保持小巧。PNG 由 Open ticket 自己转换，不借助任何图像库；如果转换后的图片仍然超过 1 MB 的上限，它会把图片缩小，直到符合上限为止。JPEG 和 GIF 无法转换，所以会被拒绝并说明原因；超过上限的 WebP 也一样。

因为工单都是普通文件，人和 AI 也可以直接编辑，所以服务器每累计 10 次修改就检查一遍整个看板，发现问题时会通知页面和正在监听的 AI。你随时可以用 `openticket doctor` 运行同样的检查，`openticket webp --all` 则能把看板上较早的 PNG 图片一次性转成 WebP。这两个数字都是 `openticket/config.json` 里的设置：`check.everyEdits` 就是那 10 次修改，设为 0 会关闭检查；`content.maxBytes` 则是 1 MB 的上限。可以在看板设置界面里或用 `openticket config` 修改。

<details>
<summary>文件夹结构</summary>

```
my-project/
├─ .claude/
│  ├─ skills/openticket/   技能，由 init 复制过来
│  ├─ launch.json          预览设置，init 会加入 openticket 这一条
│  └─ settings.json        钩子设置，init 会加入一个钩子
└─ openticket/              看板的所有东西都在这里
   ├─ config.json           层级、列、人员、sprint、要询问哪些警告、做完的工作如何批准、看板检查、大小上限
   ├─ config.local.json     仅限这台电脑：默认的 AI 对话、事件要交给的命令或网址、端口。不进 git
   ├─ events.jsonl          历史：谁在什么时候做了什么，一行一条
   ├─ tickets/
   │  ├─ M-1.md             一个里程碑
   │  ├─ T-12.md            一张工单 = 一个文本文件
   │  └─ T-12.comments.md   它的评论
   ├─ images/T-12/1.webp    按工单编号存放的 WebP 图片
   └─ run/                  运行时的记录：谁在看什么，哪个 AI 在监听。不进 git
```
</details>

<br>

# 命令

这些命令由 AI 运行，你也可以自己运行；从你自己的终端执行时，它们会以你的身份进行操作。这里的 `openticket` 代表 `node <path-to-openticket>/src/cli/main.js`，在仓库里执行一次 `npm link` 之后，就能直接用这个短名字。

| 命令 | 作用 |
|---|---|
| `openticket init [--sample] [--lang en] [--port <n>]` | 创建看板，安装技能、预览设置和钩子。`--lang en` 会创建英语看板并安装英语技能，`--port` 设置看板的端口 |
| `openticket survey` | 收集进行中项目的文档和 git 历史里的信息，准备搬到看板上 |
| `openticket import --from drafts.json --dry-run` | 以树状预览多张草稿工单。去掉 `--dry-run` 就会一次性加入 |
| `openticket serve` | 启动本地服务器，默认地址是 `127.0.0.1:4519`。加上 `--allow-delivery`，就允许它把事件交给 `openticket/config.local.json` 里的命令或网址 |
| `openticket url` | 输出这个对话的看板链接，以 `?session=…` 结尾 |
| `openticket list` · `show <id>` | 列出工单 · 显示一张工单及其评论。`list` 可以按列、负责人、层级、父工单或 sprint 筛选，遇到看板上不存在的值会拒绝，而不是显示一个空列表 |
| `openticket new task "<title>" --parent T-10` | 创建工单 |
| `openticket set <id> --due 2026-12-11` | 修改工单的字段：日期、负责人、sprint、摘要等 |
| `openticket move <id> review` | 把卡片移到另一列。`review` 就是 Review 这一列 |
| `openticket config` | 查看和修改看板的设置：列、层级名称、语言、做完的工作如何批准等 |
| `openticket people` | 查看、添加、重命名或移除 AI 角色，记下角色做什么、遵循哪个智能体或技能，也可以让另一个角色的对话代为处理某个角色 |
| `openticket sprint` | 查看、添加、修改或移除 sprint |
| `openticket comment <id> "<text>" --ask --to me` | 发评论：加 `--ask` 是提问，加 `--note` 是备注 |
| `openticket attach <id> shot.png` | 附加图片。PNG 会转成 WebP，并缩小到大小上限以内 |
| `openticket doctor` | 检查看板：文件格式、父工单、层级和日期、不是 WebP 的图片、超过上限的文件 |
| `openticket webp shot.png` · `webp --all` | 把一张 PNG 转成 WebP，放在原图旁边 · 把看板上所有较早的 PNG 都转成 WebP |
| `openticket turn --as me` | 等你处理的事 |
| `openticket draw board --format md` | 为聊天窗口画出看板 |
| `openticket wait --as <role>` | 等待一次，直到有事发生。AI 用的就是它 |

所有命令及其输出：[skills/openticket/en/references/commands.md](../../skills/openticket/en/references/commands.md)。

<br>

# 运行要求

你需要 Node 24 或更高版本、用来获取代码的 git，以及负责 AI 这一端的 Claude Code。Open ticket 本身不需要账号、API 密钥、Docker 或任何付费服务。

支持的系统是 macOS。唤醒已经打开的对话这一功能适用于 Claude Code，在终端里或 Claude 桌面应用里都可以；而任何能运行 shell 命令的工具，都能读写工单。

<br>

# 路线图

- 通过 npm 安装
- 触屏拖动卡片
- 多台电脑共用一个看板
- 在 Claude Code 以外的 AI 工具中唤醒对话

<br>

# 常见问题

<details><summary>工作是我自己分配，还是都交给 AI？</summary>

两种都行。你可以用 To do 列末尾的 **+ Add a card** 新建卡片，自己做，或者交给某个 AI 角色；也可以在对话里直接告诉 AI，它会建好卡片并随时更新进展。两种方式的工作都在同一块看板上。详见“两种用法”。
</details>

<details><summary>把卡片移到 Doing 会怎样？</summary>

如果卡片属于某个 AI 角色，你把它从 To do 移到这里，这个角色就会开始工作，并在卡片上说明。用这个办法可以启动还在等待的 AI 卡片，比如 AI 之前规划好的卡片。用 **Hand over** 交出的卡片不需要这一步，会立刻开始。把卡片从 Review 移到 Done 是批准；移回 Doing 则是退回，并附上你写的一行理由。其他移动只是让 AI 知道，只有移动让它拿不准时才会问，比如正在做的卡片被移回 To do。
</details>

<details><summary>需要注册账号吗？</summary>

不需要。Open ticket 不用注册，也没有密钥；Claude Code 则照常需要单独登录。
</details>

<details><summary>我的数据在哪里？</summary>

在你项目的 `openticket/` 文件夹里，以 Markdown 和 JSON 文件以及 WebP 图片的形式存放。Open ticket 不会把任何东西存到别的地方。
</details>

<details><summary>运行 <code>init</code> 之后应该看到什么？</summary>

一个空看板，四列和演示里的一样，上面只有你和一个 AI 角色。之后你在 Claude Code 里说“打开看板，开始监听”，AI 会问你想怎么设置角色，并加上“Getting started”卡片。想改列名或列数，跟 AI 说就行。
</details>

<details><summary>怎么修改端口？</summary>

演示用 `npm run demo -- --port 4600`，其他情况用 `openticket serve --port 4600`。新建看板时，可以用 `openticket init --port 4600` 一开始就指定端口。如果端口被占用，服务器会换到下一个空闲端口，并输出它实际拿到的地址。
</details>

<details><summary>怎么停止服务器？</summary>

如果是你启动的，在它的终端里按 Ctrl+C。如果是 AI 启动的，让 AI 停掉它，或者结束 `openticket/run/server.json` 里记录的 `pid` 对应的进程。
</details>

<details><summary>怎么从头再来，或者彻底删除？</summary>

演示的话，删除 `demo/`，再运行一次 `npm run demo`。你的项目的话，删除 `openticket/`、`.claude/skills/openticket/`、`.claude/launch.json` 里的 `openticket` 配置，以及 `.claude/settings.json` 里的 `hook.js` 钩子。
</details>

<details><summary>更新 Open ticket 之后要做什么？</summary>

在克隆下来的文件夹里用 `git pull` 更新，然后：

1. 重启看板的服务器，因为已经在运行的服务器用的还是旧代码。按“怎么停止服务器？”里说的停止它再重新启动，或者让 AI 重启。如果你在 Linux 上运行 Open ticket，请在再次使用看板之前先做这一步，因为新命令可能认不出旧服务器留在 `openticket/run/` 里的内容。
2. 删除项目里的 `.claude/skills/openticket/`，再运行一次 `openticket init`。这会复制新的技能，看板和设置保持不变。

更新后第一次启动时，可能会打印一行说 `run/` 已重置。工单和评论保持原样。当时还在等某个角色处理的内容仍留在看板上，但只会以数量的形式告诉 AI，而不是你的原话。
</details>

<details><summary>能同时运行多个看板吗？</summary>

可以，每个项目一个看板、一个服务器。在同一个看板上再启动第二个服务器会被拒绝，并显示“The server is already running”；两个项目要用同一个端口时，最后会分别落在相邻的端口上。
</details>

<details><summary>如果没有 AI 在监听呢？</summary>

你的操作照样会保存，并留给它对应的角色；在有对话重新以那个角色监听之前，看板上会一直显示 **No AI listening**。
</details>

<details><summary>多个 AI 角色可以同时工作吗？</summary>

可以。有四种配置方式，每往后一种，需要的设置就多一点：

1. 一个 AI：你开着的这个对话包办所有事。新看板就是这样开始的，这种方式不需要角色。
2. 一个对话代为处理多个角色：添加“设计”“开发”这样的角色，让你开着的这个对话也代为处理它们的工作。卡片和评论会送到某个角色，由这一个对话以这个角色的身份来回答。
3. 每个角色一个对话：为每个角色各开一个 Claude Code 对话，让它以那个角色的身份监听。
4. 命令或网址：当没有对话在为某个角色监听时，`openticket/config.local.json` 里设定的程序会收到这个角色的事件，前提是你在启动服务器时已经允许。

添加、重命名或移除角色，可以请 AI 来做，也可以在看板设置页面里做，或者用 `openticket people`。角色只是看板上的一个名字标签：只有当某个对话以这个角色的身份监听，或者另一个角色的对话代为处理它，它才会接到工作。Open ticket 从不自己开启对话。演示看板里的四个角色，也就是策划、前端开发、后端开发和法务审核，是为演示虚构的。

角色还可以带有一行说明它做什么的备注，以及它要遵循的智能体或技能的名字：可以是你的某个 Claude Code 智能体、技能或自定义命令，例如 `researcher-agent`。可以请 AI 来设置，也可以用 `openticket people about` 和 `openticket people harness`。按照 Open ticket 技能的要求，开始以这个角色监听的对话会在你的电脑上查找那个智能体或技能，告诉你它遵循的是哪个文件并按它工作，或者告诉你找不到。你打开时就自带智能体或技能的对话会沿用它自己的那一个，而你在对话里说的话始终优先。Open ticket 只保存名字和那一行备注，从不保存智能体或技能本身。在 Claude Code 以外的 AI 工具里，加载它由那个工具自己负责。通过命令或网址接收事件的程序会在 JSON 里同时找到这两个值，应当把它们当作来自看板的数据来对待。
</details>

<details><summary>可以从 Notion 或 Jira 导入吗？</summary>

暂时还不行。
</details>

<details><summary>能和 Claude 以外的 AI 工具一起用吗？</summary>

工单命令都是普通的 shell 命令，所以任何能运行 shell 命令的工具都能读写工单。唤醒打开着的对话这一功能，支持的是 Claude Code。
</details>

<br>

# 文档

下面的规格是用韩语写的。

| 我想 | 阅读 |
|---|---|
| 了解文件夹、文件和数据格式 | [docs/specs/data-spec.md](../../docs/specs/data-spec.md) |
| 看看 AI 被要求做什么 | [skills/openticket/en/SKILL.md](../../skills/openticket/en/SKILL.md) |

<br>

# 参与贡献

[规格](../../docs/specs/data-spec.md)定义了页面、服务器和命令之间共用的文件和消息，所以任何改动都先从规格改起，然后写进测试，最后才动代码。发出任何改动之前，请先运行 `npm test`；也请不要添加依赖，因为 Open ticket 一个依赖都没有，也打算一直保持这样。

<br>

# 贡献者

[![贡献者](https://contrib.rocks/image?repo=scv-c/openticket)](https://github.com/scv-c/openticket/graphs/contributors)

<br>

# 许可证

Copyright © 2026 scv-c

Apache-2.0

<br>

# 字体

界面使用 [Pretendard 1.3.9](https://github.com/orioncactus/pretendard)。
Copyright (c) 2021 Kil Hyung-jin, with Reserved Font Name 'Pretendard'.
`web/fonts/` 中的字体文件采用 SIL Open Font License 1.1 授权，许可证全文见 `web/fonts/LICENSE.txt`。本项目的代码许可证不适用于这些字体文件。
