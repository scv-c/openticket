# FAQ and troubleshooting

Common questions about Open ticket: whether you need an account, what it costs, where your data lives, what the AI does and what to do when you're stuck.

## Getting started

### Is this a kanban board?

Yes. Work sits in columns, one card per piece of work, and a new board has To do, Doing, Review and Done. What's different is that the AI reads and writes the same board: it makes cards, moves them and notes its progress, and what you do on the screen reaches its conversation. Each card is a text file in your project, and besides the Board there's a Timeline that shows dates as bars and a People screen that shows each owner's cards.

### Do I need an account?

No. Open ticket has no sign-up and no keys. Only Claude Code needs its own sign-in, as usual.

### Do I give out the work myself, or does the AI do it all?

Both work. Add a card with **+ Add a card** in the To do column and do it yourself or hand it to an AI role, or tell the AI in the chat, and it makes the card and notes its progress. Either way, the work ends up on the same board. [Two ways to work](two-ways.md) has the details.

### What happens when I move a card to Doing?

If an AI role owns the card and you move it from To do to Doing, that role starts the work and leaves a note on the card saying so. A card you own is your own progress, so the AI doesn't start it. Moving a card from Review to Done approves it, and moving it to Doing sends it back.

### Can I use it without AI?

Yes. Adding cards, moving them, setting dates and commenting all work on the screen. What you do in the meantime is queued for the AI role, and when a conversation later listens as that role, it gets it.

### What computers does it run on?

It's supported on macOS, with Node 24 or newer.

### Can I see the screens in English?

Yes. In Board settings, choose English under **Language** (on a Korean board, that heading reads 언어 · Language). The screens, command output and the lines sent to the AI switch to English.

### Does it work with AI tools other than Claude?

The commands that read and write the board are plain shell commands, so any tool that can run shell commands can use them. Waking a conversation that's already open works in Claude Code. To have another tool get work, see [Connect your own bot](bot.md).

### Does it use MCP?

No. MCP lets an AI call a server's tools, but it gives the server no way to wake a conversation that's sitting idle. Open ticket wakes a conversation by ending the wait command the conversation left running in the background. That's how what you do on the screen reaches the conversation as you do it.

### Can I import from Notion or Jira?

Not yet. What you can do is move an ongoing project's docs and git history onto cards. Tell the AI "Move what we've done so far onto the board."

### I got stuck installing

In this case, open Claude Code at the top of the cloned `openticket` folder instead of your project. The AI reads that folder's README and skill and helps you set Open ticket up in your project. Paste this line, with your project's location in place of `<path>`.

```
Read README.md and skills/openticket/en/SKILL.md, then help me set up Open ticket in my project at <path> and tell me what to click.
```

## Server

### How do I stop the server?

If you started it yourself, press Ctrl+C in its terminal. If the AI started it (including through the preview pane), ask the AI to stop it, or end the process whose `pid` is in `openticket/run/server.json` (`kill <pid>`).

### How do I change the port?

Start the server with `openticket serve --port 4600`. For the demo board, use `npm run demo -- --port 4600`. To always use the same port, change `port` in `openticket/config.local.json` and restart the server. When you create a new board, you can set its port from the start with `openticket init --port 4600`. Whichever way you choose, if another program is using that port, the server takes the next free one and prints the actual address.

### Can I run several boards?

Yes, one board and one server per project. A second server on the same board is refused with `openticket: The server is already running: …`, and two projects that ask for the same port end up on neighboring ports.

### It says the `openticket` command can't be found

If you get `command not found`, type `node <openticket>/src/cli/main.js` instead, where `<openticket>` is the folder you cloned. Run `npm link` once in that folder, and plain `openticket` works.

### What do I do after updating Open ticket?

Get the new code with `git pull` in the cloned folder, then do two things.

1. Restart the board's server. A server that's already running keeps using the old code. Stop it and start it again, or ask the AI to restart it.
2. Delete the `.claude/skills/openticket/` folder in your project and run `openticket init` again. `init` never overwrites what's already there, so the old skill has to go first. `init` then copies in the new skill and leaves your board and settings as they are.

The first start after an update can print a line saying `run/` was reset. Cards and comments stay as they were. Anything that was queued for a role at that point stays on the board too, but it reaches the AI only as a count, not as your words.

On Linux, the first start after an update can print a one-time line that begins `openticket: run/ has no mark from this computer …`. If it does, resend anything you sent to the AI before the update that hadn't reached it yet.

### How do I start over, or remove it?

For the demo board, delete the `demo/` folder and run `npm run demo` again. In your project, delete the four things `init` installed: the `openticket/` folder, the `.claude/skills/openticket/` folder, the `openticket` entry in `.claude/launch.json`, and the `hook.js` hook in `.claude/settings.json`. Deleting the `openticket/` folder deletes your cards too.

## Connection

### It says No AI listening

It means no conversation is listening to this board. What you do on the screen is queued and goes out once a conversation connects. To connect one, open Claude Code in that project folder and say "Open the openticket board and start listening." Click the AI connection chip at the top to copy that line. On a board with roles, see how to connect each role on the People screen.

If the chip doesn't change after that, ask that conversation "Are you listening?" The AI checks whether each role is listening and starts listening again where it has stopped. Also check that the conversation was opened in the project folder that has the board.

### I did something on the screen, but the conversation didn't wake up

1. On the People screen, check that the conversation of the role that owns the card shows **Listening**. Work on a card owned by another role goes to that role's conversation.
2. If it shows **Not listening**, tell that conversation "Start listening again." A conversation that woke up and hasn't listened again within 10 minutes shows as not listening. What happened in the meantime arrives all at once when it listens again.
3. Card moves and date changes go out once you've paused for 3 seconds. Give it a moment.
4. Only reordering cards within a column, or only clicking a card, doesn't wake anyone.

### It says Reconnecting, or Can't reach the server

The server is off or can't be reached. If it stays that way, tell the AI "Open the board," or restart the server in that project folder.

### I lost the board's address

Ask the AI to run `openticket url` again, and open that address in the preview pane or your browser.

### Work has piled up for a role with no conversation

The role's section heading on the People screen shows something like **No conversation · 2 queued**. Open a new conversation that listens as that role, or have a conversation that's already listening cover it. Either way, the queued work goes out right away. [Roles and conversations](roles.md) has the details.

## Cards and dates

### A parent's dates grew on their own

A parent's dates always cover its children's. Stretch a child past its parent, and the parent stretches with it, all the way up. A parent whose dates matched its children exactly also follows them back when they get shorter, while a parent you gave extra room keeps that room. When something you change on the screen would change other cards' dates, the screen shows you which cards change and how before it saves.

### I can't put a card under a task

A task is the smallest unit, so nothing can go under it. The order is milestone › epic › feature › task, and a task can go under any level.

### Dragging bars on the Timeline doesn't move them

The Timeline is view only. Change dates by clicking them on the ticket page, or tell the AI.

### I can't drag cards on a phone or tablet

Dragging cards by touch doesn't work yet. Move cards with a mouse, or tell the AI.

### An image won't attach

Only PNG and WebP images are accepted, not JPEG or GIF. A PNG is converted to WebP when it's saved, and if it's over the size limit (1 MB by default), it's shrunk until it fits. A WebP over the limit is refused.

### Problems shows up at the top

The server checks the board every 10 history entries and shows any problems at the top. To see what's wrong, click that chip or run `openticket doctor`. A check never fixes the board; it only reports. Convert older PNG images to WebP all at once with `openticket webp --all`.

### An Unknown column appeared at the end of the board

It means a card has a column name that isn't in the settings. This usually happens when a ticket file was edited by hand. Move that card to an existing column, and the Unknown column goes away.

### I only want to see overdue work

On the Board, click the **Overdue** chip in the filter row. It appears only when some unfinished cards are past their due date. On the Timeline, choose **Overdue** in the chips at the top. The overdue work stays, along with the parents above it. Your choice is kept in the address, so it stays when you reload. While a sprint is chosen, the filter works within that sprint. To see everything, choose **All** in the sprint list.

### What happens to cards when I remove a sprint?

They move to **Not in a sprint**. The cards aren't deleted, and their columns and dates stay the same. When you remove a sprint in Board settings, the screen lists the cards that will move and asks you first when you save. Adding the sprint again with the same name and dates doesn't bring them back. To put a card back, choose the sprint in the **Sprint** field on its ticket page, or tell the AI.

## Data and safety

### Where is my data?

In the `openticket/` folder of your project, as Markdown and JSON files and WebP images. Each card is one text file (`openticket/tickets/T-12.md`), and its comments are in `T-12.comments.md`. They stay readable even if you stop using Open ticket. Open ticket stores nothing anywhere else.

### Does anything leave my computer?

The board's server accepts connections only on `127.0.0.1`, so other machines can't reach it, and it sends nothing out by itself. The screens make no requests to the internet either, and even their font ships with the code. What does leave your computer is what your AI reads from the board: it goes to the AI service you use, along with the rest of that conversation. The same goes for the short lines the hook adds to each message you send. If you turn on delivery and set an address outside this computer, envelopes go to that address too.

### What goes into git?

The settings (`config.json`), tickets, comments, images and history (`events.jsonl`) are fine to commit. Don't commit `run/` or `config.local.json`. `run/` holds this computer's notes while the server runs, such as who's looking at what and which conversations are listening, and `config.local.json` holds settings for this computer only. The board folder's `.gitignore` keeps both out. Open ticket never commits or pushes for you.

The preview entry and the hook entry that `init` added under `.claude/` contain the path where the code was cloned on this computer. On another computer, that path may be wrong. If so, `init` and `openticket doctor` on that computer tell you what's different. Neither changes entries that already exist.

> **Good to know**
> If those lines are missing from `.gitignore`, or one of the two is already in git, `openticket doctor` tells you. Take it out as it says.

### Can I put passwords or tokens on a card?

Don't. The board folder is meant to go into git, so keep secrets such as passwords, tokens and keys out of cards, comments and images.

### Can I open a board someone gave me?

Yes. Open ticket keeps track of how text got onto the board. Only text received from the screen or commands on this computer is passed to the AI as a person's words. Text that came inside a folder you received, arrived with `git pull`, or was written into a file by hand still shows on the screen, but it doesn't wake the AI and doesn't reach it as work. The AI mentions once in the conversation how many such items there are. If any of them is work you want done, say so in the conversation. The first time you start a board you received, the server prints a line once saying it's starting this computer's notes afresh.

On a board you received, these work differently too.

| What came with the board | What Open ticket does |
|---|---|
| A delivery command or address in `config.local.json` | Not used unless you allow it when you start the server |
| A role's agent or skill and What it does | Conversations follow only values saved on this computer. Values that were already written aren't followed, and the AI tells you so |
| Shell commands or addresses written on a card | The AI shows them to you as they are and asks before acting on them |
| Skill, preview or hook settings under `.claude/` that differ from what this tool installs | The AI tells you what differs and doesn't fix it on its own. `openticket doctor` tells you too |

### Can I use the same board on another computer?

You can carry the board folder over with git. But history and comments written on the other computer show up on this one as **From the files**, so they don't reach the AI as work. The same goes for moving the board folder to another disk or restoring it from a backup. Sharing one board among several people on several computers is on the roadmap.

## Usage

### How much usage does it take?

Open ticket itself has no usage costs. What you use is usage on the AI side (Claude Code). Waiting costs nothing, and each time a conversation wakes up, it counts like one ordinary turn in that conversation. Batched changes like card moves wait until you pause, so moving five cards in a row wakes a listening conversation once. Nothing the AI does wakes anyone.
