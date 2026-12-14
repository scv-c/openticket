# Settings

Open ticket's settings live in two files in the board folder. The board's rules are in `openticket/config.json`, and values used only on this computer are in `openticket/config.local.json`. Change the board's rules whichever way suits you: on the Board settings screen, by telling the AI, or with the `openticket config` command.

| File | What it holds | git |
|---|---|---|
| `config.json` | Language, columns, ticket level names, roles, what happens when the AI finishes work, sprints, ask-first settings, notify and check settings | Fine to commit |
| `config.local.json` | Where to send work when no conversation is listening, the default conversation, the port | Don't commit |

## Ways to change settings

| Way | How |
|---|---|
| Board settings screen | Open it with the gear button at the top. What you choose is saved right away |
| Telling the AI | Say things like "Add a QA column" or "Switch the board to English." The AI changes settings only when you ask for it in the conversation |
| A command | `openticket config` shows the current settings, and with options it changes them |

```
$ openticket config
Columns: To do(todo, Not started) · Doing(doing, In progress) · Review(review, Human review) · Done(done, Done)
When the AI finishes work: notify (Close and notify me)
Language: en (English)
Ask first: cascadeDates ask · shrinkOutside ask · rejectReason ask · evidenceForReview ask
Wake delay: 3000ms (wake.debounceMs)
Auto board check: every 10 events (check.everyEdits, 0 turns it off)
File limit: 1MB (content.maxBytes 1048576)
Levels: milestone › epic › feature › task
```

[Image] The Board settings page (375px), from the top: Language, Roles, Columns and finished work, Ask first, Notify and check, This computer

It's best not to edit `config.json` by hand. If a field is invalid, the server reads that field as its default, and settings can't be changed from the screen or commands until the field is fixed.

If the board folder is newer than the server you started, the board is read-only. A line at the top of the Board settings page says why, and every section is locked. Restart with a newer server to make changes.

## Language

Choose Korean or English. The screens, command output and the lines sent to the AI switch to that language. The names of columns, levels, Me and roles change too, but only those you haven't renamed. Names you chose yourself and the text of cards and comments stay as they are. Choose the language under **Language** in Board settings (on a Korean board, that heading reads 언어 · Language), or run `openticket config --lang en`. To make a new board in English from the start, use `openticket init --lang en`.

The skill is installed in the board's language at the time you run `init`. If you change the board's language later, the installed skill doesn't switch on its own; you only get a notice. To switch the skill too, delete the project's `.claude/skills/openticket/` folder and run `openticket init` again.

## Columns

A board has 3 to 7 columns. Each column has a type.

| Type | Meaning | How many |
|---|---|---|
| Not started | Work not started yet. New cards go at the end of the first Not started column | One or more |
| In progress | Work being done. Columns such as QA or On hold are this type too | One or more |
| Human review | Where you look over the AI's finished work and pass it on | At most one |
| Done | Finished work | Exactly one |

On a new board, To do is Not started, Doing is In progress, Review is Human review, and Done is Done. You can rename columns. Open ticket goes by a column's type, not its name.

In Board settings, under **Columns and finished work**, click **Edit columns** to add, rename, reorder or remove columns. Columns at the top go on the left of the board. Renaming a column keeps its cards in it. When you remove a column, you choose where its cards go. Moved cards don't come back on their own if you add the column again. Work you've dropped is archived to clear it off the board.

## Ticket levels

Tickets come in four levels: milestone › epic › feature › task. A milestone is a goal with a target date, an epic is a large part of it, a feature is one capability, and a task is one piece of work. In Board settings you can rename the levels, but their order and number stay the same.

## When the AI finishes work

This decides what happens when the AI finishes a piece of work and hands it in.

| Option | Work the AI finishes | What comes to Waiting on me |
|---|---|---|
| Ask me to approve | Waits in Review and comes to Waiting on me for your approval | Approvals, choices, answers |
| Close and notify me | Goes straight to Done and shows under Recently finished at the top. The default for a new board | Choices, answers |
| Close quietly | Goes straight to Done and is only noted in the history | Choices, answers |

Even with the automatic options, work that still has something for you to choose or answer stays in Review. While you approve work yourself, the Review column can't be removed. Switching from **Ask me to approve** to an automatic option sends the cards that were waiting straight to Done, but first the screen shows which cards will move and asks you. The demo board starts with **Ask me to approve**.

In the conversation, say "I'll approve finished work myself" or "Close finished work on its own." The command is `openticket config --approve-done ask` (Ask me to approve), `notify` (Close and notify me) or `off` (Close quietly).

> **Good to know**
> For work that needs a person's judgment, such as legal calls, spending money or publishing something, the Open ticket skill has the AI ask with a **Decision needed** before handing the work in, even when finished work closes automatically. Such work stays in Review until you choose.

## Sprints

A sprint is a named date range. Group tasks into sprints, and you can filter Board, Timeline and People to one sprint's work. How to choose a sprint on the screens is in [Board tour](board-tour.md#choosing-a-sprint).

In Board settings, under **Sprints**, click **Edit sprints**. If there are no sprints yet, the button reads **Add sprint**, and the editor opens with one new row.

1. To add a row, click **Add sprint**, then type a name in the new row. Its dates are filled in for you: from the day after the latest-ending sprint (or today, if that day has passed), as long as that sprint. With no sprints, it's 7 days from today. You can change the dates. A sprint runs from its start date through its end date.
2. Change the name and dates of existing rows. To remove one, click **Remove**. The row then shows how many cards will move to **Not in a sprint**, and **Restore** takes it back.
3. Click **Save**. Sprints are sorted by start date.

| Rule | Details |
|---|---|
| Name | One line of up to 12 characters |
| Dates | The start date can't be after the end date. Sprints can't overlap, not even by a day, so the next sprint can't start on the day the previous one ends |
| Number | Up to 200 |

A row that overlaps another gets a line such as **Overlaps Week 2 (Dec 7 to Dec 13)**, and **Save** stays unavailable until you fix it.

When you remove a sprint, its cards move to **Not in a sprint**. When you save, the screen lists the cards that will move and asks you once more. Adding a sprint with the same name and dates again doesn't bring the cards back.

In the conversation, say things like "Set up next week as a sprint," "Extend Week 2 to Friday" or "Remove Week 1." The Open ticket skill has the AI change sprints only when you ask, and show you which cards will move before it removes one. Doing it with commands is covered in [Commands](commands.md#sprints).

## Ask first

Anything turned on here is asked about before it happens. All four are on for a new board.

| Option | When it's on |
|---|---|
| When a parent's dates would change too | If a date change would also change a parent's dates, shows what will change and asks whether to go on. Only when you change it on the screen |
| When child tickets would fall outside | If shortening a parent's dates would leave child tickets outside them, asks whether to fit those too. Asks you first even when the AI makes the change |
| When sending work back | Asks for a one-line reason, which goes to the AI that owns the work |
| When moving to review without evidence | If Verified and Not verified are both empty, asks for the evidence first. The same applies when the AI moves it |

The AI never turns these off by itself because its work is stuck. It turns them off only when you tell it to in the conversation.

## Notify and check

| Option | What it does | Default | Choices on the screen |
|---|---|---|---|
| Wait before telling the AI | After you move cards or edit dates, waits until you've paused this long, then tells the AI once. Comments, approvals, send-backs and choices go right away, without waiting | 3 seconds | Right away, 1 second, 3 seconds, 10 seconds, 30 seconds, 1 minute |
| Automatic board check | Each time this many history entries pile up, checks the board's files, and shows any problems at the top and tells the listening AI | Every 10 entries | Off, or every 5, 10, 20, 50 or 100 entries |
| Limit per file | The size limit for one image, ticket or comment file. Images are shrunk to fit when attached | 1MB | 256KB, 512KB, 1MB, 2MB, 5MB, 10MB |

With commands, give the values in milliseconds, entries and bytes, as in `openticket config --debounce-ms 10000`, `--every-edits 20` and `--max-bytes 2097152`. Even with the automatic check off, you can run a check at any time with `openticket doctor`. A check never fixes the board; it only reports problems.

## This computer

`config.local.json` holds values for this computer only, so it stays out of git. The **This computer** box in Board settings shows them, but to change them, edit the file and restart the server.

| Field | Meaning | Default |
|---|---|---|
| `defaultMode` | What to do with work for a role that has no listening conversation. `session` keeps it queued for that role, `llm` sends it to the set command, and `api` sends it to the set address | `session` |
| `llmCommand` | The command to send work to | None |
| `apiUrl` | The address to send work to | None |
| `deliverWake` | `all` sends everything; `now` sends only things that wake a conversation right away (comments, choices, approvals, send-backs) | None (same as `all`) |
| `defaultSession` | The ID of the conversation that gets work no AI role is meant for | None |
| `port` | The server's port. If it's taken, the server uses the next free one. For a new board, you can set it with `openticket init --port <n>` | 4519 |

`llm` and `api` are used only when the server was started with `--allow-delivery`. Without that permission, they're not used even if they're set. See [Connect your own bot](bot.md) for details.

## Read next

Adding and removing roles is covered in [Roles and conversations](roles.md), and every command option is in [Commands](commands.md).
