<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/design/icon/mark/lockup-horizontal-dark.svg">
    <img src="docs/design/icon/mark/lockup-horizontal.svg" alt="Open ticket" height="40">
  </picture>
</p>

**English** · [简体中文](docs/readme/README_zh-Hans.md) · [繁體中文](docs/readme/README_zh-Hant.md) · [Español](docs/readme/README_es.md) · [Français](docs/readme/README_fr.md) · [Bahasa Indonesia](docs/readme/README_id.md) · [日本語](docs/readme/README_ja.md) · [한국어](docs/readme/README_ko.md) · [Русский](docs/readme/README_ru.md) · [Tiếng Việt](docs/readme/README_vi.md)

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE) [![Node 24 or newer](https://img.shields.io/badge/node-%3E%3D24-339933)](package.json) [![Tests](https://github.com/scv-c/openticket/actions/workflows/test.yml/badge.svg)](https://github.com/scv-c/openticket/actions/workflows/test.yml)

> Open ticket, Manage projects with AI!

Open ticket is a task board that you and your AI look at together, in the Claude desktop app's preview pane or in your browser. What you do on the board, such as a comment, a card move or a new due date, reaches the AI conversation you **already have open** in under a second while it listens. The AI works the board by calling the commands its skill file lays out, and what it does shows up on your screen right away. Every ticket is a plain text file inside your own project.

<p align="center"><img src="docs/images/how-it-works.svg" width="560" alt="One round: what you do on the board goes through the local server to the AI conversation it is for, the AI answers with a command that shows up on your board right away, and every ticket stays a plain text file in your project"></p>

**Your tickets and history are plain files on your own computer.** There is no account, no cloud and no tracking, and Open ticket runs on Node alone, with no packages to install. Its server listens only on `127.0.0.1` and sends nothing out by itself. It passes events to a command or address set in `openticket/config.local.json` only when you start it with `openticket serve --allow-delivery` or set `OPENTICKET_ALLOW_DELIVERY=1`, so a command inside a board folder someone else gave you never runs on its own. The screens never call out to the internet either, and their font ships with the code. When your AI reads the board, what it reads goes to your AI service like the rest of that conversation.

![The board: four columns of cards. Your card has a blue border, the card the server developer AI is on has a green one](docs/images/board.png)

## Quick start

You need Node 24 or newer.

```bash
git clone https://github.com/scv-c/openticket
cd openticket
npm run demo
```

**Leave this terminal running.** It is the board's server, and Ctrl+C stops it. Open <http://127.0.0.1:4519>. **It worked if** you see six cards in four columns: "할 일", "진행 중", "확인 필요" and "끝남", meaning to do, doing, review and done.

### Connect your AI

1. Open a **second** terminal and start Claude Code in the demo folder that `npm run demo` made: `cd openticket/demo`, then `claude`. In the Claude desktop app, open the `demo` folder instead.
2. Paste this line. Listening means the AI keeps a command running in the background that waits for what happens on the board.

   ```
   Open the board and start listening as the planner
   ```

3. The AI follows the skill file that the demo already placed in the folder. The server is already running, so the AI connects to it instead of starting another one, starts listening and gives you a link ending in `?session=…`. A session is one open AI conversation, and this link ties your screen to it.
   - In the Claude desktop app, the preview pane opens the link for you.
   - In a terminal, paste the link into your browser's address bar. If you lost it, ask the AI to run `openticket url` again.
4. On the T-12 card "로그인 화면 기획", click the comment pin, choose "기획자에게 묻기", the option that asks the planner, and send `Please make the button text shorter`. Within a second the conversation wakes up, then it answers on that card.

**It worked if** the top right of the board says "AI가 듣는 중", meaning an AI is listening, and the answer appears under your comment.

Stuck? Open Claude Code or another coding agent at the top of the cloned `openticket` folder and paste:

```
Read README.md and skills/openticket/SKILL.md, run the Open ticket demo, connect yourself with the skill, and tell me what to click.
```

The skill's original lives in `skills/openticket/`. `init` and the demo copy it into each project's `.claude/skills/openticket/`, which is where Claude Code looks for skills.

## How one round works

```
you act on the screen → the server records it → your open AI conversation wakes up → the AI answers with a command → you see it on the screen
```

- When it starts listening, the AI leaves `openticket wait` running in the background. When you do something, the server ends that command with one line saying what happened, and Claude Code wakes the conversation because its background command finished.
- Nothing sits between the board and your conversation, no cloud and no MCP connector. Open ticket leaves MCP out on purpose: what matters most is that what you do on the screen reaches the AI, and MCP gives a server no way to wake an open conversation or start one. Open ticket's server keeps every event in order, so an AI that stopped listening for a while reads what it missed as soon as it listens again.
- The AI's own changes never wake anyone, so AIs cannot set each other off in a loop.

## Why we made it

- **It reaches the conversation you already opened**, instead of starting a new agent for each card.
- **More than card moves.** Comments, date changes, picks and approvals all reach the conversation.
- **You point, it understands "this".** You and the AI see which card the other is looking at, so "push this to Friday" just works.
- **"My turn" says what to do.** The "내 차례" chip at the top of the screen opens what waits for you: choices and answers, plus approvals if you check finished work yourself.
- **Tickets are files.** Markdown in `openticket/tickets/` and WebP images in `openticket/images/` stay readable without the app.
- **Light screenshots, nothing to install.** Open ticket turns pasted or attached PNG images into WebP by itself, usually under half the size, and shrinks any that would go over 1 MB. A WebP within the limit goes in as it is, and formats such as JPEG are refused with the reason.
- **Small and quick.** Zero dependencies, and an action on the screen reaches the open conversation in under a second.

## Four screens

| Screen | What you see | |
|---|---|---|
| Board `/` | Cards by column. "My turn" lets you choose, approve and answer in place | <img src="docs/images/turn.png" width="320" alt="My turn panel open on the board"> |
| Ticket `/detail.html?id=T-12` | Overview, steps, what was checked and what was not, the decision to make, images, comments | <img src="docs/images/detail.png" width="320" alt="Ticket detail"> |
| Schedule `/gantt.html` | Date bars from the milestone down to each task, for viewing | <img src="docs/images/gantt.png" width="320" alt="Schedule"> |
| People `/people.html` | Each person and AI role with their cards, and whether that AI is listening | <img src="docs/images/people.png" width="320" alt="People"> |

## Talk to your AI like this

| You say | What happens |
|---|---|
| "Open the board and start listening" | Starts the server if needed, opens the board and keeps listening |
| "Push this to Friday" | Reads the card you are looking at, moves its due date and tells you which parent dates moved with it |
| "What's my turn?" | Lists what waits for you: choose, approve, answer |
| "Show me the board" | Draws the board right in the chat, in whatever form the chat can show |
| "Make a task for the error copy under T-10" | Creates the ticket under the right parent |
| "Check the board" | Lists what is wrong: broken files, parents and dates that break the rules, images that are not WebP, files over the size limit |
| "Add a QA column" | Adds or renames columns on the board. A board has three to seven columns |
| "I'll approve finished work myself" | Finished work waits in review for your approval. Say "Close finished work on its own" to switch back |
| A card comment that asks the AI | The AI answers on that card, not in the chat |

When a change would also cut other tickets short, the AI asks you first, for example "Moving T-10's due date to 12-08 also cuts its task T-13 from 12-10 to 12-08. Go ahead?"

## Use it in your project

```bash
cd my-project
node <path-to-openticket>/src/cli/main.js init
```

`init` installs four things and never overwrites what is already there, so running it again is safe:

- `openticket/`, the board folder
- `.claude/skills/openticket/`, the skill file the AI follows
- one `openticket` entry in `.claude/launch.json`, which lets the Claude desktop app open the board in its preview pane. Other entries stay as they are
- one hook in `.claude/settings.json`. Each time you speak, the AI also gets the board's rule and its current state, so work you ask for lands on a ticket with its progress and, at the end, the evidence for review. Other settings stay as they are

Turn parts off with `--no-skill`, `--no-preview` or `--no-hook`, and add demo tickets with `--sample`.

**Already deep into a project?** Tell the AI "Move what we've done so far onto the board". It reads your docs and git history with `openticket survey`, shows a tree of drafts for finished work, work in progress and what's next, and once you say yes, adds them in one go with `openticket import`. Your project files are only read, never changed. Then open Claude Code in that project and say "Open the board and start listening". To get a newer skill later, delete `.claude/skills/openticket/` and run `init` again.

**Git:** `openticket/run/` and `openticket/config.local.json` stay out of git, because the board folder's own `.gitignore` covers them. Commit the settings, tickets, comments, images and history if you like. Open ticket never commits or pushes for you; it only reads git history for `openticket survey`.

**Images and board checks:** Images pasted on the screen or attached with `openticket attach` are saved as WebP. Open ticket converts PNG files itself and shrinks one over the 1 MB limit to fit, while a JPEG, a GIF or a WebP over the limit is refused with the reason. Every 10 changes the server checks the board and tells the screen and the listening AI when something is wrong. `openticket doctor` runs the same check whenever you ask, and `openticket webp --all` turns older PNG images on a board into WebP in one go. The 10 changes and the 1 MB limit live in `openticket/config.json`: `check.everyEdits`, where 0 turns the check off, and `content.maxBytes`.

<details>
<summary>Folder layout</summary>

```
my-project/
├─ .claude/
│  ├─ skills/openticket/   the skill, copied by init
│  ├─ launch.json          preview setting, init adds the openticket entry
│  └─ settings.json        hook setting, init adds one hook
└─ openticket/              everything for the board lives here
   ├─ config.json           levels, columns, people, which warnings to ask about, how finished work is approved, board checks, size limit
   ├─ config.local.json     this computer only: default AI conversation, delivery command or address, port. Not in git
   ├─ events.jsonl          history: who did what and when, one line each
   ├─ tickets/
   │  ├─ M-1.md             a milestone
   │  ├─ T-12.md            one ticket = one text file
   │  └─ T-12.comments.md   its comments
   ├─ images/T-12/1.webp    WebP images by ticket number
   └─ run/                  notes while running: who looks at what, which AI listens. Not in git
```
</details>

## Three rules worth knowing

- **Levels** go milestone › epic › feature › task: a goal with a target date like a first release, a big chunk like accounts, one feature like login, and one piece of work like the login screen plan. A task cannot hold other tickets.
- **Dates.** A parent's dates always cover its children. Stretch a child and the parents stretch with it. When your edit would change other tickets' dates, the screen warns you first.
- **People decide, finished work closes itself.** When the AI hands in work with its evidence, the card goes straight to done and you are told it is newly finished. What comes to your turn is picking between options and answering questions, and work still waiting on one of those stays in review. The AI lays out the options with risks and a recommendation, and only records a pick you said out loud. If you would rather approve each piece of finished work, tell the AI, and approvals will come to your turn as well. The demo board starts that way, so T-15 waits there for your approval.

## Commands

`openticket` runs as `node <path-to-openticket>/src/cli/main.js`. Run `npm link` once in the repository to call it by the short name.

| Command | What it does |
|---|---|
| `openticket init [--sample]` | Create the board, install the skill, the preview setting and the hook |
| `openticket survey` | Gather what an ongoing project's docs and git history say, ready to move onto the board |
| `openticket import --from drafts.json --dry-run` | Preview many draft tickets as a tree. Drop `--dry-run` to add them in one go |
| `openticket serve` | Start the local server, at `127.0.0.1:4519` by default. `--allow-delivery` lets it pass events to the command or address in `openticket/config.local.json` |
| `openticket list` · `show <id>` | List tickets · show one with its comments |
| `openticket new task "<title>" --parent T-10` | Create a ticket |
| `openticket set <id> --due 2026-12-11` | Change fields: dates, owner, summary and more |
| `openticket move <id> review` | Move a card to another column |
| `openticket config` | See and change the board's columns and how finished work is approved |
| `openticket people` | See, add, rename or remove AI roles, or let another role's conversation take a role's messages |
| `openticket comment <id> "<text>" --ask --to me` | Comment as a question with `--ask` or as a note with `--note` |
| `openticket attach <id> shot.png` | Attach an image. A PNG becomes WebP, shrunk to fit the size limit |
| `openticket doctor` | Check the board: file shape, parents, levels and dates, images that are not WebP, files over the limit |
| `openticket webp shot.png` · `webp --all` | Turn a PNG into WebP next to the original · turn every older PNG on the board into WebP |
| `openticket turn --as me` | What waits for you |
| `openticket draw board --format md` | Draw the board for a chat window |
| `openticket wait --as <role>` | Wait once for something to happen. The AI uses this |

Every command and its output: [skills/openticket/references/commands.md](skills/openticket/references/commands.md).

## Requirements

Node 24 or newer, git to get the code, and Claude Code for the AI side. Open ticket itself needs no account, API key, Docker or paid service.

## Supported environment

- macOS with Node 24 or newer
- Waking an open conversation: Claude Code, in a terminal or in the Claude desktop app
- Reading and writing tickets: any tool that can run shell commands

## Roadmap

- Install from npm
- Drag cards by touch
- Share one board across several computers
- English screens
- Wake conversations in AI tools other than Claude Code

## FAQ

<details><summary>Do I need an account?</summary>

No. Open ticket has no sign-up and no keys. Claude Code needs its own sign-in as usual.
</details>

<details><summary>Where is my data?</summary>

In the `openticket/` folder of your project: Markdown and JSON files, plus WebP images. Open ticket stores nothing anywhere else, and what your AI reads from the board goes to your AI service with that conversation.
</details>

<details><summary>What should I see after <code>init</code>?</summary>

An empty board with four columns: "할 일", "진행 중", "확인 필요" and "끝남", meaning to do, doing, review and done. Ask the AI to rename them or change how many there are. Make the first ticket by telling the AI "create a ticket", or with `openticket new task "<title>"`.
</details>

<details><summary>How do I change the port?</summary>

`npm run demo -- --port 4600` for the demo, `openticket serve --port 4600` otherwise. If the port is taken, the server moves to the next free one and prints the address it got.
</details>

<details><summary>How do I stop the server?</summary>

If you started it, press Ctrl+C in its terminal. If the AI started it, ask the AI to stop it, or end the process whose `pid` is in `openticket/run/server.json`.
</details>

<details><summary>How do I start over, or remove it?</summary>

Demo: delete `demo/` and run `npm run demo` again. Your project: delete `openticket/`, `.claude/skills/openticket/`, the `openticket` entry in `.claude/launch.json` and the `hook.js` hook in `.claude/settings.json`.
</details>

<details><summary>Can I run several boards at once?</summary>

Yes, one board and one server per project. A second server on the same board is refused with "서버가 이미 떠 있음", meaning it is already running. Two projects asking for the same port end up on neighbouring ports.
</details>

<details><summary>What if no AI is listening?</summary>

Your actions are still saved, and the board shows "듣는 AI 없음", meaning no AI is listening. What you do waits for the role it is meant for, and the conversation that starts listening as that role, even a new one, gets it right away.
</details>

<details><summary>Can several AI roles work at the same time?</summary>

Yes. A new board starts with you and one AI role. Add more with `openticket people add`, and if a role should not get a conversation of its own, let another role's conversation take its messages with `openticket people host`. Each conversation listens as one role and gets what is sent to that role. The demo board comes with four roles: a planner, a web developer, a server developer and a legal reviewer.
</details>

<details><summary>Can I import from Notion or Jira?</summary>

Not yet.
</details>

<details><summary>Does it work with AI tools other than Claude?</summary>

The ticket commands are plain shell commands, so any tool that runs shell commands can read and write tickets. Waking an open conversation is supported in Claude Code.
</details>

## Docs

The docs below are in Korean.

| I want to | Read |
|---|---|
| Know the folders, files and data formats | [docs/specs/data-spec.md](docs/specs/data-spec.md) |
| See what the AI is told to do | [skills/openticket/SKILL.md](skills/openticket/SKILL.md) |

## Contributing

Change the [spec](docs/specs/data-spec.md) first, then the tests, then the code. Run `npm test` before you send anything, and please do not add dependencies.

## Contributors

[![Contributors](https://contrib.rocks/image?repo=scv-c/openticket)](https://github.com/scv-c/openticket/graphs/contributors)

## License

Copyright © 2026 scv-c

Apache-2.0

## Fonts

The UI uses [Pretendard 1.3.9](https://github.com/orioncactus/pretendard).
Copyright (c) 2021 Kil Hyung-jin, with Reserved Font Name 'Pretendard'.
The font files in `web/fonts/` are licensed under the SIL Open Font License 1.1, and the license text is `web/fonts/LICENSE.txt`. This project's code license does not apply to them.
