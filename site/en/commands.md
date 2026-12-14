# Commands

The AI runs Open ticket's commands, and you can run them too; from your own terminal they act as you. How to call them by the short name `openticket` is in [Quick start](quick-start.md).

Reading and writing work directly on the board folder's files even when the server is off. `url`, `point`, `wait` and `watch` need the server.

## Common options and exit codes

| Option | What it does |
|---|---|
| `--json` | Prints the result as one line of JSON |
| `--as <participant>` | Says who is writing. The AI adds it to write commands; from your own terminal you can leave it out and it acts as you |
| `--board <board folder>` | Picks the board folder. Without it, the command looks for `openticket/` from the current folder upward |
| `--confirm <ask-first kind>` | When a write command stops because it needs confirmation, run it again with the kind the output names, after asking the person. Repeat it for more than one |

| Exit code | Meaning |
|---|---|
| 0 | Success |
| 1 | Failure |
| 2 | The command was used wrongly |
| 3 | Confirmation needed |

An error comes as one line for people, with its code in brackets at the end.

| Error code | Exit code | Meaning |
|---|---|---|
| `bad_request` | 2 | The body or arguments are malformed |
| `invalid_field` · `invalid_dates` | 1 | A value is outside the spec · the start is after the due date |
| `not_found` | 1 | No such ticket, image or sprint |
| `needs_confirm` | 3 | A person needs to confirm |
| `broken_file` | 1 | A ticket file is malformed and can't be rewritten |
| `locked` | 1 | Something else is writing to the board, or `serve` while a server is already running |
| `conflict` | 1 | Something else changed it after you opened it, so nothing was written |
| `role_removed` | 1 | Listening as a removed role, or waiting stopped because the role was removed |
| `reason_required` · `level_not_allowed` · `leaf_level` | 1 | No reason for sending work back · a parent that doesn't fit the level order · something under a task |
| `spec_too_new` | 1 | The board folder is newer than the server (read-only) |
| `server_down` | 1 | The server is off or can't be reached |
| `too_large` · `unsupported_type` | 1 | An image or text is too large · not an image |
| `internal` | 1 | An error inside the server or the command |

## Starting

| Command | What it does |
|---|---|
| `init [--sample] [--lang ko\|en] [--port <n>] [--no-skill] [--no-preview] [--no-hook]` | Creates the board folder and adds the skill, preview settings and hook to the project (existing ones are left as is). `--lang` sets the new board's language (Korean if omitted), and `--port` sets the new board's server and preview port (4519 if omitted). Both are ignored if the board already exists |
| `serve [--port <n>] [--allow-delivery]` | Starts the server. `--allow-delivery` allows sending work to the command or web address set in `config.local.json` |
| `url` | Prints this conversation's preview address, ending in `?session=…` |
| `hook prompt` | Hook text: rules and current state, if there is a board. Claude Code runs it on every message |

What `serve --allow-delivery` turns on is in [Connect your own bot](bot.md).

## Bringing work in

| Command | What it does |
|---|---|
| `survey [--since <date>] [--max <lines>]` | Gathers material for bringing an ongoing project onto the board (folders, docs, git history). Read-only |
| `import --from <JSON file or - for stdin> [--dry-run]` | Creates many tickets from drafts at once. `--dry-run` only shows the tree |

The Open ticket skill has the AI show you the drafts first and import them only after you say they're fine.

## Checks and images

| Command | What it does |
|---|---|
| `doctor` | Board check: file format, parents, levels, dates, WebP images, files over the limit |
| `webp <image file>... \| --all` | Converts PNG to WebP next to the original (shrunk to fit the board limit). `--all` converts the board's older images at once |

A check never fixes anything; it only reports problems.

## Settings

| Command | What it does |
|---|---|
| `config` | Prints the current settings, one per line: columns, what happens when the AI finishes work, language, the four ask-first settings, wake delay, auto board check, file limit, levels |
| `config --lang ko\|en` | Changes the language |
| `config --approve-done ask\|notify\|off` | Changes what happens when the AI finishes work |
| `config --cascade-dates\|--shrink-outside\|--reject-reason\|--evidence-for-review ask\|off` | Turns the four ask-first settings on or off |
| `config --debounce-ms <0~60000>` · `--every-edits <0~1000>` · `--max-bytes <65536~10485760>` | Wake delay (ms), auto board check (every n events, 0 turns it off), file limit (bytes) |
| `config --from <JSON file or - for stdin>` | Changes the columns and level names (`{"statuses": [...], "moves": {...}, "levels": [...]}`) |
| `config … --dry-run` | Only shows what would change |

These do the same as Board settings on the screen. What you can choose is in [Settings](settings.md).

## Roles

| Command | What it does |
|---|---|
| `people` | Shows the AI roles |
| `people add <id> <name> [--host <role>] [--harness <name>] [--about <text>]` | Adds a role |
| `people rename <id> <name>` | Renames a role |
| `people host <id> <role>` · `people host <id> --none` | Cover: another role's conversation gets this role's work · stop covering |
| `people harness <id> <name>` · `people harness <id> --none` | Sets the agent or skill name · clears it |
| `people about <id> <text>` · `people about <id> --none` | Sets what it does (one line) · clears it |
| `people remove <id> --to <role>` | Removes a role. `--to` is the role that takes over its work |

How to split roles and pick conversations is in [Roles and conversations](roles.md).

## Sprints

| Command | What it does |
|---|---|
| `sprint` | Prints the sprints in order of start date, one per line. The sprint that includes today ends with `· now` |
| `sprint add <name> --start <date> --due <date>` | Adds a sprint. The command gives it an ID (`s1`, `s2` …) |
| `sprint set <id> [--name <name>] [--start <date>] [--due <date>]` | Changes a sprint's name or dates |
| `sprint remove <id>` | Removes a sprint. Its cards are left without a sprint |
| `sprint … --dry-run` | Only shows what would change. For a removal, it also lists the cards that would be left without a sprint |

```
$ openticket sprint
s1 Week 1 2026-11-30 ~ 2026-12-06 · now
s2 Week 2 2026-12-07 ~ 2026-12-13
$ openticket sprint remove s2 --dry-run
Dry run (nothing changed): sprints removed Week 2(s2)
Would take 2 tickets out of their sprints: T-13, T-14
```

Put a card in a sprint with `--sprint <id>` on `new` or `set`, and take it out with `--sprint none`. Filter with `list --sprint <id|none>`. A task made with `new` goes into the sprint that includes today unless you give `--sprint`. If no sprint includes today, it's made without one. Only tasks go into sprints, so `--sprint` on any other level is refused.

These do the same as Board settings on the screen. The rules are in [Settings](settings.md#sprints).

## Reading

| Command | What it does |
|---|---|
| `list [--status --owner --level --parent --sprint --archived]` | Lists tickets. Filtering by a column, participant, level, parent ticket or sprint the board doesn't have is refused instead of giving an empty list (`openticket: No such column: QA (invalid_field)`) |
| `show <id>` | Shows one ticket with its comments |
| `turn [--all]` | Waiting on me (`--all` adds FYI) |
| `events [--since <n> --ticket <id>]` | The history |
| `point` | Shows what everyone is looking at |
| `draw board\|gantt\|turn\|ticket <id> --format html\|md\|text` | Draws the board, timeline, waiting list or a ticket for a chat window, when there is no preview pane |

## Writing

| Command | What it does |
|---|---|
| `new <level> <title> [--parent --owner --start --due --sprint]` | Creates a ticket |
| `set <id> [--title --summary --owner --parent --start --due --sprint --archived \| --no-archived] [--from <JSON file or - for stdin>]` | Changes a ticket's fields |
| `move <id> <column id or kind name> [--reason <text>]` | Moves a card to another column |
| `step <id> add <text> \| done <n> \| undo <n>` | Adds a step · marks it done · undoes it |
| `check <id> <text> [--image <n>]... [--unverified]` | Notes what was verified (`--unverified` for what couldn't be) |
| `attach <id> <image file> [--name <name>]` | Attaches an image (PNG is converted to WebP) |
| `comment <id> <text> (--ask or --note) [--to <participant>]... [--reply-to <n>]` | Comments, as a question with `--ask` or as a note with `--note` |
| `ask <id> --from <JSON file or - for stdin>` | Asks for a decision |
| `decide <id> <key>` | Writes down what the person chose in the chat |
| `answer <id> <n> <answer>` | Writes down the person's answer to question #n |
| `point <id>` | Sets the card you're looking at |

`decide` and `answer` only let the AI write down what you said in the chat. On the screen, you choose and answer yourself.

## Listening

| Command | What it does |
|---|---|
| `wait [--since <n>]` | Waits until something wakes this session, prints its lines, then exits |
| `watch` | Like `wait`, but keeps running |

The AI uses these. The conversation's ID comes from `CLAUDE_CODE_SESSION_ID`, or from `OPENTICKET_SESSION` if that's not set.

Every command and its output: [skills/openticket/en/references/commands.md](https://github.com/scv-c/openticket/blob/main/skills/openticket/en/references/commands.md). It's written for the AI.
