# Quick start

Open ticket's quick start takes you from getting the code to starting a board and adding your first card. There are two ways to create a board: ask Claude Code to do it, or do it yourself in a terminal. Both give you the same board, and you can switch to the other way later.

## What you need

| What | What it's for |
|---|---|
| Node 24 or newer | The board's server and commands run on Node alone. There are no packages to install |
| git | Getting the code |
| Claude Code | Working with the AI, in a terminal or in the Claude desktop app |

Open ticket is supported on macOS. Its screens come in Korean and English, and a new board starts in Korean. For an English board, ask the AI for one (the line in "With the AI" below does that), or add `--lang en` to `openticket init`. You can also switch later in Board settings: click the gear button at the top and choose English under Language. On a Korean board, that heading reads "언어 · Language".

## 1. Get the code

Clone the code into any folder.

```bash
git clone https://github.com/scv-c/openticket
```

In these docs, `<openticket>` stands for the folder you cloned. `openticket` in a command is short for `node <openticket>/src/cli/main.js`. Run `npm link` once in the cloned folder, and you can type `openticket` from anywhere.

## 2. Create a board

Pick one of the two ways below.

### With the AI

1. Open Claude Code in the project folder you want to manage. In a terminal, run `claude` in that folder. In the Claude desktop app, open the folder.
2. Paste the line below, with `<openticket>` replaced by the path of the folder you cloned.
3. The AI creates the board, starts its server, opens the board and starts listening. Listening means the conversation waits for what you do on the screen. Then the AI asks whether this one conversation should get everything you do on the screen, or whether you'd rather split the work into roles ([Roles and conversations](roles.md)). The first time, one conversation is simpler.
4. The AI puts a card titled "Getting started with Open ticket" on the board and walks you through its five steps, one at a time.

```
Read <openticket>/skills/openticket/en/SKILL.md and set up an English Open ticket board in this project
```

To start the board in Korean, ask for a Korean board instead.

In the Claude desktop app, the board opens in the preview pane on the right. In a terminal, paste the address the AI gives you (it ends in `?session=…`) into your browser. The address carries that conversation's ID, so work that no particular role is set to get, such as work on a card with no owner, goes to that conversation. If you lose the address, ask the AI to run `openticket url` again.

The five steps on the Getting started card:

| Step | What you try |
|---|---|
| 1 | Open the board and connect the AI (already done by the time the card appears) |
| 2 | Say what needs doing and get it back as a card, or add one yourself with **+ Add a card** in the To do column |
| 3 | Give the AI some work and watch what it writes on the card |
| 4 | Comment on a card to ask the AI something, and get an answer |
| 5 | Click a card and say "this" in the chat |

If you don't need the guide, say "Remove the guide card" in the chat. To pick it up again later, say "Let's get started".

### By hand

1. Create the board at the top of the project folder you want to manage.
2. Start the server and open the address it prints in your browser. Keep that terminal open while the server runs.
3. The first time you open the board, a short tour points out each part of the screen. To see it again, click the **?** button at the top right.

```bash
cd my-project
openticket init --lang en
openticket serve
```

Without `--lang en`, the board starts in Korean.

If you haven't run `npm link`, write `node <openticket>/src/cli/main.js` in place of `openticket`, for example `node <openticket>/src/cli/main.js init --lang en`.

`serve` prints a line like `openticket server: http://127.0.0.1:4519 (board …)`. If another program is using port 4519, the server takes the next free port and prints that address. To use another port from the start, set it when you create the board, as in `openticket init --lang en --port 4600`.

`init` installs four things in your project. It never overwrites anything that's already there, so it's safe to run again.

| What it installs | What it does |
|---|---|
| `openticket/` | The board folder. Settings, tickets, comments, images and history all live here |
| `.claude/skills/openticket/` | The skill that teaches the AI how to use the board |
| An `openticket` entry in `.claude/launch.json` | Lets the Claude desktop app open the board in its preview pane |
| A hook in `.claude/settings.json` | Adds a short note on the board's current state to each message you send to Claude Code |

Leave out what you don't want with `--no-skill`, `--no-preview` or `--no-hook`. Other entries in the two settings files are left alone.

> **Good to know**
> The board folder gets its own `.gitignore`, which keeps `run/` (the server's notes while it's running) and `config.local.json` (settings for this computer only) out of git. Don't commit those two. The settings, tickets, comments, images and history are fine to commit.

A board you started yourself has no AI listening yet, so **No AI listening** shows at the top right. What you do on the screen in the meantime is queued and goes out once an AI connects. To connect one, open Claude Code in that project folder and say:

```
Open the openticket board and start listening
```

The AI uses the server that's already running. In the Claude desktop app, it opens the board in the preview pane; in a terminal, it gives you the board address for that conversation. A board you already have open in your browser keeps working too.

## 3. Add your first card

To add one yourself, click **+ Add a card** at the bottom of the To do column. Write what needs doing in one line, then click **Add** or press Enter. The owner starts out as **Me**. The card appears at the end of that column, and the form stays open so you can add several in a row.

To have the AI add one, tell it what needs doing in the chat. Say "The login screen copy needs polishing. Put it on a card," and the AI makes the card.

[Image] An empty board (1280px): the **+ Add a card** row at the end of the To do column, and the form it opens (a title field, the owner chips **Me** and **AI**, and the **Add** button)

## Check that it worked

You should see a board with four columns: To do, Doing, Review and Done. At the top right, **AI is listening** shows if you started with the AI, or **No AI listening** if you started the board yourself. The board has you and one AI role. You can change the columns' names and number, and the roles, later.

## If your project is already under way

Tell the AI "Move what we've done so far onto the board." It reads the project's docs and git history and shows you draft cards for finished work, work in progress and what's next. Once you say yes, it adds them all at once. Your project files are only read, never changed.

## See the screens first

To look around before connecting an AI, start the demo board. Run the lines below in the cloned folder. They create a demo board in `demo/openticket` and start its server in this terminal. Open <http://127.0.0.1:4519> in your browser, and press Ctrl+C in that terminal to stop it.

```bash
cd <openticket>
npm run demo
```

You'll see six cards in four columns, and **Waiting on me** at the top shows 4 items: one decision for you to make, two questions for you to answer, and one finished task (T-15) waiting for your approval. The demo board is set up so that a person approves the AI's finished work, so unlike on a new board, finished work waits in Review. The demo board's tickets, comments and four AI roles (a planner, a frontend developer, a backend developer and a legal reviewer) are made up for the demo. A board in your own project starts with just you and one AI, and any roles are yours to name and add.

The demo board opens in Korean. To see it in English, run this once in the cloned folder before `npm run demo`. If you've already started the demo, delete the `demo/` folder first.

```bash
node src/cli/main.js init --sample --lang en --board demo/openticket
```

## Read next

Whether to do a card yourself or hand it to the AI, and when what you do on the screen reaches the AI, are covered in [Two ways to work](two-ways.md). For what the marks on the screen mean, see [Board tour](board-tour.md). If you get stuck, see [FAQ and troubleshooting](faq.md).
