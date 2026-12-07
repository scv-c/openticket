<div align="center">

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/design/icon/mark/lockup-horizontal-dark.svg">
    <img src="docs/design/icon/mark/lockup-horizontal.svg" alt="Open ticket" height="40">
  </picture>
</p>

**English** · [简体中文](docs/readme/README_zh-Hans.md) · [繁體中文](docs/readme/README_zh-Hant.md) · [Español](docs/readme/README_es.md) · [Français](docs/readme/README_fr.md) · [Bahasa Indonesia](docs/readme/README_id.md) · [日本語](docs/readme/README_ja.md) · [한국어](docs/readme/README_ko.md) · [Русский](docs/readme/README_ru.md) · [Tiếng Việt](docs/readme/README_vi.md)

[![Docs](https://img.shields.io/badge/docs-scv--c.github.io%2Fopenticket-1f6feb)](https://scv-c.github.io/openticket/) [![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE) [![Node 24 or newer](https://img.shields.io/badge/node-%3E%3D24-339933)](package.json) [![Tests](https://github.com/scv-c/openticket/actions/workflows/test.yml/badge.svg)](https://github.com/scv-c/openticket/actions/workflows/test.yml)

Open ticket, Manage projects with AI!

**[Read the docs](https://scv-c.github.io/openticket/)**

</div>

# Open ticket

**Open ticket** is a task board that you and Claude Code work on together. The board sits in the Claude desktop app's preview pane or in a browser tab, and a Claude Code conversation you already have going listens to it, waiting for whatever happens on the board. Comment on a card, move it or change its due date, and that conversation hears about it, so you don't have to describe in the chat what you just did on the screen. The AI answers on the board as well. It works through Open ticket's commands, and its comments, new tickets and status changes appear on your screen as it makes them.

A board has one person, you, and as many AI roles as you set up, say a planner and a backend developer. Each role listens in a conversation of its own, or one conversation can cover another role's work. What you do on a card reaches the role that owns it, or the role you address a comment to, so it lands where the context already is. You and the AI also see which card the other is looking at (for the AI, the ticket it last read or changed), which lets "push this to Friday" work without a ticket number. When the AI needs a decision or an answer, it asks on the card, and the **Waiting on me** chip at the top of the screen collects everything waiting on you.

The tickets are Markdown files in an `openticket/` folder inside your project. You can read, diff and commit them like the rest of your code, and they stay readable if you ever stop using Open ticket. Open ticket itself runs on Node alone, without any packages to install.

![The board: four columns of cards. Your card has a blue border, the card the Backend AI is on has a green one](docs/images/board.png)

This is the demo board. The blue outline marked **Me** is the card you're looking at, and the green one is the card the Backend AI is looking at. The pins on the card corners hold comment threads, and a red ! on a pin means one of its comments is still unread.

<br>

# Why Open ticket is AI-friendly

Most AI tools and consoles we have used support one direction: they show you what the AI did and keep it up to date. The other direction is missing. When you change something on that screen, nothing carries it back into the conversation where the AI is working. They are mostly SaaS products, or project management services with a fixed way of working; an AI can post updates to them, but they have no way into its conversation. Open ticket adds that missing direction, from the board back to the conversation doing the work.

We wanted people in any line of work to be able to run a kanban board of their own for a project just by talking to their AI, without learning a project management tool first. Setting Open ticket up still takes a terminal for now, but after that the AI does the bookkeeping with plain commands, creating the tickets, moving them and writing down progress, while you watch the board, point at cards, comment and make the calls.

Open ticket is also meant for the way more and more people work with AI, splitting the work among several AI roles or keeping a personal AI environment of their own. Each AI role listens in a conversation of its own and learns the board from a skill file. Every action is a plain shell command and every ticket a text file in your project, which is what lets the board sit alongside a setup like that.

<br>

# Quick start

You need Node 24 or newer and Claude Code. Open ticket is supported on macOS. Its screens come in Korean and English: a new board starts in Korean unless you ask the AI for an English board or add `--lang en` to `openticket init`, as the steps below do. The skill that teaches the AI to use the board is installed in the board's language, and you can switch the board's language later in Board settings. First get the code, into any folder:

```bash
git clone https://github.com/scv-c/openticket
```

Then set up a board in the project you want to manage, either by asking Claude Code or by hand. Both ways end in the same place: a board, the roles you chose, and a conversation that gets each role's work. Below, `<openticket>` is the folder you cloned, and `openticket` in a command is short for `node <openticket>/src/cli/main.js` (run `npm link` once in that folder to type it as is).

| | Ask the AI | Or do it yourself |
|---|---|---|
| Create the board | Open Claude Code in your project (`claude` in a terminal, or open the folder in the Claude desktop app) and paste:<br>`Read <openticket>/skills/openticket/en/SKILL.md and set up an English Open ticket board in this project` | In your project, run `openticket init --lang en` |
| Open it | The AI starts the board's server and opens the board | Run `openticket serve` in your project and open the address it prints. The first time, a short tour shows where things are |
| Roles | The AI asks whether one AI conversation should take everything or you'd like to split the work into roles, and uses the names you give. Nothing is named in advance | Add each role under a name you choose in Board settings, which the gear button at the top opens, or with a command such as `openticket people add design Designer` |
| Conversations | The AI listens in this conversation, and for the roles you add it either covers their work here or helps you open a conversation for each | For each role, open Claude Code in your project and paste `Start listening on the openticket board as Designer (design)`, or have a listening role cover it with `openticket people host design ai`. The People screen shows which roles are listening |
| First steps | The AI puts a card called "Getting started with Open ticket" on the board and walks you through its five steps, from putting your work on cards to asking about a card you just clicked | Say "Open the board and start listening" in that conversation, and on a board with no tickets yet the AI offers the same card |

When the AI opens the board for you, it uses a link ending in `?session=…`. A session is one open AI conversation, and opening the board through this link tells the board which conversation your screen belongs to, so anything you do there that isn't meant for a particular role goes to that conversation. The Claude desktop app opens the link in its preview pane. In a terminal, paste it into your browser's address bar, and if you lose it, ask the AI to run `openticket url` again.

If you get stuck, open Claude Code at the top of the cloned `openticket` folder and paste:

```
Read README.md and skills/openticket/en/SKILL.md, then help me set up Open ticket in my project at <path> and tell me what to click.
```

## See the screens first

To look around before you connect an AI, start the demo board. Its tickets, comments and four AI roles (a planner, a frontend developer, a backend developer and a legal reviewer) are made up for the demo. A board in your own project starts with only you and one AI, and any roles are yours to add and name.

```bash
cd openticket
node src/cli/main.js init --sample --lang en --board demo/openticket
npm run demo
```

The second line creates an English demo board in `demo/openticket`, and `npm run demo` then starts the board's server in this terminal. Leave that terminal running (Ctrl+C stops the server) and open <http://127.0.0.1:4519>. You should see six cards in four columns: To do, Doing, Review and Done. The **Waiting on me** chip at the top shows four items, because the demo starts with a decision for you to make, two questions for you to answer and a finished task, T-15, waiting for your approval.

Without the second line, `npm run demo` creates the demo board in Korean. If you have already run the demo, delete `demo/` first.

<br>

# Two ways to use it

You can put work on the board yourself or ask the AI for it in the chat. Both make the same cards, and you can mix the two on one board.

- **On the board.** At the end of the To do column, click **+ Add a card**, write the work in one line and choose an owner. Choose **Me** and click **Add** to keep it as your own card. Choose an AI role and click **Hand over**, and the card goes to that role with a comment asking it to take the work on. The conversation listening for that role starts on it right away.
- **In the chat.** Tell the AI what you need in your own words. It makes the card, or picks up the one that already exists, notes its progress there as it works and hands it in with what it verified.

What you do on the screen goes to the AI role that owns the card, or to the role you address a comment to. What the AI does shows up on your screen right away and wakes no one.

<br>

# How one round works

<p align="center"><img src="docs/images/how-it-works.svg" width="560" alt="One round: what you do on the board goes through the local server to the AI conversation it is for, the AI answers with a command that shows up on your board right away, and every ticket stays a plain text file in your project"></p>

The only thing between the board and your conversation is a small server on your own computer. When the AI starts listening, it leaves `openticket wait` running in the background, and that command waits until you do something on the board. The server then records what you did, prints a line about it and ends the command. Claude Code wakes a conversation whenever one of its background commands finishes. The AI reads that line, answers with Open ticket commands and starts waiting again, while the server shows the result on your screen.

Comments, choices, approvals and send-backs wake the conversation right away. Card moves, date changes and other edits wait until you have stopped for three seconds by default and then arrive together, so rearranging five cards wakes a listening conversation once. A command or web address set up to receive events instead (see What leaves your computer) is sent each change on its own. Waiting costs nothing, and each wake is an ordinary turn in that conversation that counts toward your usage like any other message.

Changes an AI makes never wake anyone, which keeps two AI roles from setting each other off in an endless loop. AI roles can still leave each other comments on cards, and the other role reads them the next time it wakes up.

The server writes every event, in order, to `openticket/events.jsonl` and remembers how far each role has read. A conversation that stopped listening for a while, or a new one for the same role, picks up what it missed as soon as it listens again.

Open ticket doesn't use MCP. MCP lets an AI call a server's tools, but it gives the server no way to start a turn in a conversation that is sitting idle, or to open a new one. Over MCP, the AI would only learn what you did on the screen when it next decided to check the board.

<br>

# What leaves your computer

The board's server listens only on `127.0.0.1`, so other machines can't reach it, and it sends nothing out by itself. The screens make no requests to the internet either, and even their font ships with the code. What your AI reads from the board does leave your computer: it goes to your AI service with the rest of the conversation, and that includes the short lines the hook adds to each message you send (see Use it in your project).

You can also have Open ticket pass events to a command or a web address set in `openticket/config.local.json`, for events that no listening conversation picks up. It runs the command with the event as JSON on its standard input, or posts the same JSON to the address. If the role an event is for has a conversation from the past seven days that isn't listening now, the JSON carries its ID in `roles[].session`, and a command also gets it in the `OPENTICKET_SESSION` environment variable, so the program can continue that conversation instead of starting a new one. Have the program add `--as <role>` to every command that writes to the board. Without it, a write is refused or counted as yours and sent out again. Open ticket only passes events on after you allow it, by starting the server with `openticket serve --allow-delivery` or by setting `OPENTICKET_ALLOW_DELIVERY=1`. That file could come inside a board folder someone else gives you, and a command in it should never run just because you opened their board.

<br>

# Rules worth knowing

Tickets come in four levels: milestone › epic › feature › task. A milestone is a goal with a target date, such as a first release. An epic is a large part of it, such as accounts; a feature is one capability, such as login; and a task is one piece of work, such as the login screen plan. A task is the smallest unit and can't hold other tickets.

A parent ticket's dates always cover its children's. Stretch a child past its parent and the parent stretches with it, all the way up. A parent whose dates matched its children exactly also follows them back when they get shorter, while a parent you gave extra room keeps that room. When something you change on the screen would move other tickets' dates, the screen shows you which ones before it saves.

When the AI finishes a task, it moves the card to Review along with its evidence, meaning what it verified and what it couldn't verify. On a new board the card then goes straight to Done and shows up under **Recently finished**, unless a choice or an answer from you is still pending on it, in which case it waits in Review. Decisions stay with you: choices and answers are what come to **Waiting on me**, and although the AI lays out the options with their risks and a recommendation, it only records a choice you actually made. If you would rather approve finished work yourself, tell the AI, and approvals will come to **Waiting on me** as well. The demo board starts that way, which is why T-15 is waiting for your approval.

<br>

# Four screens

All four screens show the same tickets and update as soon as anything changes.

| Screen | What you see | |
|---|---|---|
| Board `/` | Cards by column. **Waiting on me** lets you choose, approve and answer in place, and the **Overdue** chip shows only the unfinished cards past their due date | <img src="docs/images/turn.png" width="320" alt="Waiting on me panel open on the board"> |
| Ticket `/detail.html?id=T-12` | Overview, steps, what was verified and what was not, the decision needed, images, comments | <img src="docs/images/detail.png" width="320" alt="Ticket detail"> |
| Timeline `/gantt.html` | Date bars from the milestone down to each task, view only. The chips at the top filter them to **All**, **Open**, **Finished** or **Overdue** work | <img src="docs/images/gantt.png" width="320" alt="Timeline"> |
| People `/people.html` | Each person and AI role with their cards, and whether that AI is listening | <img src="docs/images/people.png" width="320" alt="People"> |

A sprint is a named date range that groups tasks. When a board has sprints, a sprint button at the front of the filter row on Board, Timeline and People shows one sprint's work, starting with the sprint that includes today. Add and edit sprints under **Sprints** in Board settings, or ask the AI. [Board tour](https://scv-c.github.io/openticket/board-tour.html#choosing-a-sprint) and [Settings](https://scv-c.github.io/openticket/settings.html#sprints) in the docs have the details.

<br>

# Talk to your AI like this

You don't need to learn the commands, because the skill teaches them to the AI. Ask in your own words:

| You say | What happens |
|---|---|
| "Open the board and start listening" | Starts the server if needed, opens the board and keeps listening |
| "Push this to Friday" | Reads the card you are looking at, moves its due date and tells you which parent dates moved with it |
| "What's waiting on me?" | Lists what waits for you: choose, approve, answer |
| "Show me the board" | Draws the board right in the chat, in whatever form the chat can show |
| "Make a task for the error copy under T-10" | Creates the ticket under the right parent |
| "Check the board" | Lists what is wrong: broken files, parents and dates that break the rules, images that are not WebP, files over the size limit |
| "Add a QA column" | Adds or renames columns on the board. A board has three to seven columns |
| "Set up next week as a sprint" | Adds a sprint with next week's dates. Sprints change only when you ask, and before removing one the AI shows which cards would move to **Not in a sprint** |
| "I'll approve finished work myself" | Finished work waits in Review for your approval. Say "Close finished work on its own" to switch back |
| A card comment that asks the AI | The AI answers on that card, not in the chat |

When a change would also cut other tickets short, the AI asks you first, for example "Moving T-10's due date to 12-08 also cuts its task T-13 from 12-10 to 12-08. Go ahead?"

<br>

# Use it in your project

In Quick start the AI runs `init` for you. To run it yourself, go to the top of your project:

```bash
cd my-project
node <path-to-openticket>/src/cli/main.js init --lang en
```

It installs four things and never overwrites what is already there, so running it again is safe:

- `openticket/`, the board folder.
- `.claude/skills/openticket/`, the skill in the board's language: a copy of this repository's `skills/openticket/en/` for an English board, or of `skills/openticket/` for a Korean one. Claude Code looks for a project's skills in `.claude/skills/`, and this skill is what teaches the AI the commands and the board's rules.
- An `openticket` entry in `.claude/launch.json`, which lets the Claude desktop app open the board in its preview pane. The AI also finds the `openticket` command through this entry, so nothing has to be on your PATH.
- A hook in `.claude/settings.json` that adds three short lines to each message you send: what the board is, the rule for recording work on it, and its current state, meaning the card you are looking at, the work in progress and how many items wait for you and for the AI. If the role that conversation listens as has a note on what it does or an agent or skill to follow, a fourth line shows them. That is how work you ask for in the chat ends up on a ticket, with progress noted along the way and the evidence attached when the AI hands it in for review.

`init` leaves the other entries and settings in those files as they are. Turn parts off with `--no-skill`, `--no-preview` or `--no-hook`, and add the made-up demo tickets and roles with `--sample`. Then open Claude Code in the project and say "Open the board and start listening". On a board with no tickets yet, the AI first asks how you want to set up roles and then walks you through the Getting started card. To get a newer skill later, or the skill in a new language after you switch the board's language, delete `.claude/skills/openticket/` and run `init` again.

When the AI adds a role from one of your Claude Code agents, for example one in your project's `.claude/agents/`, it writes that agent's name on the role as the agent or skill it follows. A conversation that later listens as that role follows the same one, so you don't have to name it when you open the conversation. The FAQ on AI roles has the details.

## A project that is already under way

Tell the AI "Move what we've done so far onto the board". It reads your docs and git history with `openticket survey` and shows you a tree of draft tickets for finished work, work in progress and what's next. Once you say yes, it adds them all at once with `openticket import`. Your project files are only read, never changed. If `init` finds a git repository or Markdown files at the top of your project, it suggests this when it finishes, and on a new board the AI offers it as a step of the Getting started card.

## Git

The board folder has its own `.gitignore`, which keeps two things out of git: `openticket/run/`, where the server keeps notes while it runs, and `openticket/config.local.json`, which holds settings for this computer only. The settings, tickets, comments, images and history are yours to commit if you want them in your repository. Open ticket never commits or pushes for you, and it reads your git history only for `openticket survey`.

## Images and board checks

Images you paste on the screen or attach with `openticket attach` are stored as WebP, which is usually less than half the size of the same PNG and keeps a board you commit small. Open ticket converts PNG itself, without any image library, and if a converted image is still over the 1 MB limit, it scales the image down until it fits. It can't convert JPEG or GIF and refuses them with the reason, as it does a WebP over the limit.

Since the tickets are plain files that people and AIs can also edit directly, the server checks the whole board every 10 changes and tells the screen and the listening AI when something is wrong. You can run the same check at any time with `openticket doctor`, and `openticket webp --all` converts a board's older PNG images in one go. Both numbers are settings in `openticket/config.json`: `check.everyEdits` is the 10 changes, and 0 turns the check off, while `content.maxBytes` is the 1 MB limit. Change them in Board settings or with `openticket config`.

<details>
<summary>Folder layout</summary>

```
my-project/
├─ .claude/
│  ├─ skills/openticket/   the skill, copied by init
│  ├─ launch.json          preview setting, init adds the openticket entry
│  └─ settings.json        hook setting, init adds one hook
└─ openticket/              everything for the board lives here
   ├─ config.json           levels, columns, people, sprints, which warnings to ask about, how finished work is approved, board checks, size limit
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

<br>

# Commands

The AI runs these commands, and you can run them too; from your own terminal they act as you. `openticket` here stands for `node <path-to-openticket>/src/cli/main.js`, and running `npm link` once in the repository gives you the short name.

| Command | What it does |
|---|---|
| `openticket init [--sample] [--lang en] [--port <n>]` | Create the board, install the skill, the preview setting and the hook. `--lang en` makes an English board with the English skill, and `--port` sets the board's port |
| `openticket survey` | Gather what an ongoing project's docs and git history say, ready to move onto the board |
| `openticket import --from drafts.json --dry-run` | Preview many draft tickets as a tree. Drop `--dry-run` to add them in one go |
| `openticket serve` | Start the local server, at `127.0.0.1:4519` by default. `--allow-delivery` lets it pass events to the command or address in `openticket/config.local.json` |
| `openticket url` | Print this conversation's board link, ending in `?session=…` |
| `openticket list` · `show <id>` | List tickets · show one with its comments. `list` filters by column, owner, level, parent or sprint, and refuses a value the board doesn't have instead of showing an empty list |
| `openticket new task "<title>" --parent T-10` | Create a ticket |
| `openticket set <id> --due 2026-12-11` | Change a ticket's fields: dates, owner, sprint, summary and more |
| `openticket move <id> review` | Move a card to another column. `review` is the Review column |
| `openticket config` | See and change the board's settings: columns, level names, language, how finished work is approved and more |
| `openticket people` | See, add, rename or remove AI roles, note what a role does and which agent or skill it follows, or have another role's conversation cover a role |
| `openticket sprint` | See, add, change or remove sprints |
| `openticket comment <id> "<text>" --ask --to me` | Comment as a question with `--ask` or as a note with `--note` |
| `openticket attach <id> shot.png` | Attach an image. A PNG becomes WebP, shrunk to fit the size limit |
| `openticket doctor` | Check the board: file shape, parents, levels and dates, images that are not WebP, files over the limit |
| `openticket webp shot.png` · `webp --all` | Turn a PNG into WebP next to the original · turn every older PNG on the board into WebP |
| `openticket turn --as me` | What waits for you |
| `openticket draw board --format md` | Draw the board for a chat window |
| `openticket wait --as <role>` | Wait once for something to happen. The AI uses this |

Every command and its output: [skills/openticket/en/references/commands.md](skills/openticket/en/references/commands.md).

<br>

# Requirements

You need Node 24 or newer, git to get the code, and Claude Code for the AI side. Open ticket itself doesn't need an account, an API key, Docker or any paid service.

macOS is the supported system. Waking a conversation that is already open works with Claude Code, in a terminal or in the Claude desktop app, and any tool that can run shell commands can read and write tickets.

<br>

# Roadmap

- Install from npm
- Drag cards by touch
- Share one board across several computers
- Wake conversations in AI tools other than Claude Code

<br>

# FAQ

<details><summary>Do I assign work myself, or does the AI do it all?</summary>

You can do both. Add a card with **+ Add a card** at the end of the To do column and do it yourself or hand it to an AI role, or tell the AI in the chat and it makes the card and keeps it up to date. Either way the work is on the same board. Two ways to use it has the details.
</details>

<details><summary>What happens when I move a card to Doing?</summary>

If an AI role owns the card and you move it there from To do, that role starts the work and says so on the card. Use this to start an AI's card that is still waiting, such as one the AI planned earlier. A card you hand over with **Hand over** starts right away without it. Moving a card from Review to Done approves it, and moving it back to Doing sends it back with a one-line reason you write. Other moves only keep the AI informed, and it asks only when a move leaves it unsure, such as a card it was working on going back to To do.
</details>

<details><summary>Do I need an account?</summary>

No. Open ticket has no sign-up and no keys, and Claude Code needs its own sign-in as usual.
</details>

<details><summary>Where is my data?</summary>

In the `openticket/` folder of your project, as Markdown and JSON files plus WebP images. Open ticket stores nothing anywhere else.
</details>

<details><summary>What should I see after <code>init</code>?</summary>

An empty board with the same four columns as the demo, and only you and one AI role on it. When you then say "Open the board and start listening" in Claude Code, the AI asks how you want to set up roles and adds the Getting started card. Ask the AI to rename the columns or change how many there are.
</details>

<details><summary>How do I change the port?</summary>

Use `npm run demo -- --port 4600` for the demo and `openticket serve --port 4600` otherwise. A new board can get its port from the start with `openticket init --port 4600`. If the port is taken, the server moves to the next free one and prints the address it got.
</details>

<details><summary>How do I stop the server?</summary>

If you started it, press Ctrl+C in its terminal. If the AI started it, ask the AI to stop it, or end the process whose `pid` is in `openticket/run/server.json`.
</details>

<details><summary>How do I start over, or remove it?</summary>

For the demo, delete `demo/` and run `npm run demo` again. For your project, delete `openticket/`, `.claude/skills/openticket/`, the `openticket` entry in `.claude/launch.json` and the `hook.js` hook in `.claude/settings.json`.
</details>

<details><summary>What do I do after updating Open ticket?</summary>

Update with `git pull` in the folder you cloned, then:

1. Restart the board's server, because a server that is already running keeps the old code. Stop it as described under "How do I stop the server?" and start it again, or ask the AI to restart it. If you run Open ticket on Linux, do this before you use the board again, as the new commands may not recognize what the old server keeps in `openticket/run/`.
2. Delete `.claude/skills/openticket/` in your project and run `openticket init` again. That copies the new skill and leaves your board and settings as they are.

The first start after an update can print a line saying `run/` was reset. Tickets and comments stay as they were. Anything that was still waiting for a role stays on the board, but it reaches the AI only as a count, not as your words.
</details>

<details><summary>Can I run several boards at once?</summary>

Yes, with one board and one server per project. A second server on the same board is refused with "The server is already running", and two projects that ask for the same port end up on neighbouring ports.
</details>

<details><summary>What if no AI is listening?</summary>

What you do is still saved and waits for the role it is meant for, and the board shows **No AI listening** until a conversation listens as that role again.
</details>

<details><summary>Can several AI roles work at the same time?</summary>

Yes. There are four ways to set it up, and each takes a little more setting up than the one before:

1. One AI. The conversation you have open takes everything. A new board starts this way, and you don't need roles for it.
2. Roles that one conversation covers. Add roles such as Design and Dev, and have the conversation you have open cover their work too. Cards and comments go to a role, and that one conversation answers as the role.
3. A conversation for each role. Open a Claude Code conversation for each role and have it listen as that role.
4. A command or a web address. When no conversation is listening for a role, a program set in `openticket/config.local.json` gets its events, once you allow it when you start the server.

Add, rename or remove roles by asking the AI, in Board settings, or with `openticket people`. A role is a name tag on the board: it gets work only once a conversation listens as that role, or another role's conversation covers it. Open ticket never opens a conversation by itself. The demo board's four roles, a planner, a frontend developer, a backend developer and a legal reviewer, are made up for the demo.

A role can also have a one-line note on what it does and the name of the agent or skill it follows: one of your Claude Code agents, skills or custom commands, such as `researcher-agent`. Ask the AI to set them, or use `openticket people about` and `openticket people harness`. Following the Open ticket skill, a conversation that starts listening as that role looks for that agent or skill on your computer, tells you which file it follows and works by it, or tells you that it can't find one. A conversation you opened with an agent or skill of its own keeps that one, and what you say in the conversation comes first. Open ticket stores only the name and the note, never the agent or skill itself. In AI tools other than Claude Code, loading it is up to that tool. A program that gets events by command or address finds both values in the JSON and should treat them as data from the board.
</details>

<details><summary>Can I import from Notion or Jira?</summary>

Not yet.
</details>

<details><summary>Does it work with AI tools other than Claude?</summary>

The ticket commands are plain shell commands, so any tool that runs shell commands can read and write tickets. Waking an open conversation is supported in Claude Code.
</details>

<br>

# Docs

The spec below is in Korean.

| I want to | Read |
|---|---|
| Know the folders, files and data formats | [docs/specs/data-spec.md](docs/specs/data-spec.md) |
| See what the AI is told to do | [skills/openticket/en/SKILL.md](skills/openticket/en/SKILL.md) |

<br>

# Contributing

The [spec](docs/specs/data-spec.md) defines the files and messages that the screens, the server and the commands share, so a change starts there, goes into the tests next, and only then into the code. Run `npm test` before you send anything, and please don't add dependencies: Open ticket has none and is meant to stay that way.

<br>

# Contributors

[![Contributors](https://contrib.rocks/image?repo=scv-c/openticket)](https://github.com/scv-c/openticket/graphs/contributors)

<br>

# License

Copyright © 2026 scv-c

Apache-2.0

<br>

# Fonts

The UI uses [Pretendard 1.3.9](https://github.com/orioncactus/pretendard).
Copyright (c) 2021 Kil Hyung-jin, with Reserved Font Name 'Pretendard'.
The font files in `web/fonts/` are licensed under the SIL Open Font License 1.1, and the license text is `web/fonts/LICENSE.txt`. This project's code license does not apply to them.
