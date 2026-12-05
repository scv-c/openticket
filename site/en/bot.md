# Connect your own bot

When no conversation is listening as a role, you can have a program you choose get that role's work. If it's a command, Open ticket runs it and passes one piece of work to it as a single line of JSON on its standard input. If it's a web address, Open ticket POSTs the same JSON to it. We call this JSON the envelope. Delivery only turns on if you allow it when you start the server.

If a conversation is awake as that role, it gets the work first, and nothing goes to the program. For a role that only the program should handle, don't open a conversation that listens as that role.

## Turning it on

1. Open `openticket/config.local.json` in the board folder. `init` has already created it. Set `defaultMode` to how the work should be received, and write the command or address for it. The other fields are described in "This computer" in [Settings](settings.md).
2. Start the server with `--allow-delivery`. The server reads this file when it starts, so if it's already running, stop it and start it again. If the AI started the server through the preview pane, ask the AI to stop it, then start it yourself in a terminal.
3. Check the first line the server prints to see that delivery is on. The **This computer** box in Board settings also shows **Send to the set command** and **Allowed**.

To receive work through a command, write this:

```json
{
  "defaultSession": null,
  "defaultMode": "llm",
  "llmCommand": "sh /Users/me/bin/openticket-bot.sh",
  "apiUrl": null,
  "port": 4519
}
```

To receive it at a web address, set `"defaultMode": "api"` and put the address in `"apiUrl"` (for example `"http://127.0.0.1:8787/openticket"`). Even if you write both a command and an address, only the one `defaultMode` picks is used.

```bash
openticket serve --allow-delivery
```

[Image] The **This computer** box in Board settings, showing **When no conversation is listening · Send to the set command** and **Sending allowed · Allowed**, and **Delivering to a command** on the AI connection chip at the top

When delivery is on, the server prints a line like `openticket: sending work as set in config.local.json (llm: "sh /Users/me/bin/openticket-bot.sh")`. If you started it without permission, it prints `… but sending isn't allowed, so it isn't used. To allow it: openticket serve --allow-delivery, or the environment variable OPENTICKET_ALLOW_DELIVERY=1`, and the work isn't sent but queued for that role. When you use commands without a server, the environment variable `OPENTICKET_ALLOW_DELIVERY=1` gives the same permission. Set it only for the command you're running, and don't put it in your shell profile.

> **Good to know**
> `config.local.json` sits inside the board folder, so it can come along with a board folder someone hands you. A command in it should never run just because you opened their board, so permission can only come from the person who starts the server, from outside the board folder. When the server starts, it shows the command or address written in that file in one line, even without permission. Read that line, and allow delivery only if it's a command you wrote. A server the AI started through the preview pane has no permission, and the Open ticket skill keeps the AI from turning permission on unless you tell it to in the conversation.

## What's in an envelope

One envelope is one thing a person did. Below is the envelope that arrives when you move a card owned by an AI role from To do to Doing on the screen.

```json
{"seq":9,"at":"2026-12-05T22:40:57+09:00","type":"ticket.moved","ticket":"T-3","by":"me","via":"browser","session":null,"to":"llm","for":["ai"],"wake":"debounce","data":{"from":"todo","to":"doing"},"roles":[{"id":"ai","name":"AI","session":"4b1e9c2a-7d3f-4e8a-9b6c-2f5d8e1a0c37"}]}
```

| Field | Meaning |
|---|---|
| `seq` | The event's place in the history. The same number as the `#9` that `openticket events` prints |
| `at` | When the server received the event |
| `type` | What kind of event it is (table below) |
| `ticket` | The ticket ID |
| `by` | Who did it. Always `me` (the person) |
| `via` | Where it was done: `browser` (a board opened separately), `preview` (the preview pane) or `cli` (a command in the terminal) |
| `session` | If it was done in a preview pane, the ID of the conversation that pane belongs to; otherwise `null`. This is not the same as `session` in `roles` below |
| `to` | Where it's going: `llm` for a command, `api` for an address |
| `for` | The IDs of the roles it's meant for |
| `wake` | `now` for things that wake a conversation right away (comments, choices, approvals, send-backs), `debounce` for batched changes, which are things done without words, like moving a card |
| `data` | Details that depend on the type (table below) |
| `roles` | For each role it's meant for: the ID `id`, the name `name`, and when they exist, the agent or skill `harness`, what it does `about`, and `session`, the ID of the conversation that role should continue |

Role IDs are English words like `ai` and `design`. The agent or skill and what it does are included only if they were saved from the screen or commands on this computer. When several envelopes go out at nearly the same time, they can reach the receiver out of order. Use `seq` to put them back in the order things happened.

| `type` | What the person did | `data` |
|---|---|---|
| `comment.added` | Commented | `n` (the comment number), `text`, `intent` (`ask` for a question, `note` for a note), `to`, and `replyTo` for a reply |
| `ticket.created` | Added a card | `level`, `title`, `parent` |
| `ticket.moved` | Moved it to another column | `from`, `to` (column IDs) |
| `ticket.assigned` | Changed the owner | `from`, `to` (participant IDs) |
| `ticket.rescheduled` | Changed the start or due date | `start` · `due` (`[before, after]`), `changes` (cards that changed along with it) |
| `ticket.updated` | Edited a field such as the title, summary or steps | `fields` (names of the fields that changed), and `changes` if any |
| `ticket.approved` · `ticket.rejected` | Approved · sent back | An empty object for an approval; `reason`, `from`, `to` for a send-back |
| `decision.picked` | Chose on a decision | `key`, `name` |
| `image.added` | Attached an image | `n`, `name`, `url` |
| `ticket.archived` · `ticket.unarchived` | Archived · unarchived | An empty object |

To turn the column IDs in `data.from` and `data.to` into names, look at `statuses` in `openticket config --json`. For anything else about the card, read it with `openticket show <ticket ID>`.

## What you don't need to filter

Envelopes carry only what a person did on the screen or with commands on this computer. What an AI does with commands is never sent to anyone. Neither are history entries and comments that came in with the files, from a board someone gave you or from `git pull`. That's why `by` is always `me`, and your bot doesn't need to work out who did something in order to filter it. Your bot's own replies on the board don't come back to it either, as long as it follows "Writing to the board" below.

## When work doesn't go to the command or address

Even when a person did it on the screen, work doesn't go to the command or address in the cases below. Another conversation gets it instead, it queues up for that role, or it goes to no one.

| When | The work |
|---|---|
| You started the server without permission | Queues up for that role |
| A conversation is awake as that role (listening, or working on what it got, for up to 10 minutes) | That conversation gets it |
| The conversation of a role that covers this role is awake | That conversation gets it |
| It was done in a preview pane, and no AI role is meant to get it (a card owned by you, or by no one) | That pane's conversation gets it |
| `defaultSession` names a default conversation, and no AI role is meant to get the work | That conversation gets it |
| `deliverWake` is `now`, and it's a batched change (adding a card, moving, dates, owner, field edits, images, archiving) | Queues up for that role |
| Only reordering within a column | It wakes no one, so it isn't sent. The role's conversation sees it the next time it wakes |
| Only clicking a card | Not recorded |
| Something an AI did; history and comments that came in with the files | Not sent to anyone (see "What you don't need to filter" above) |

Queued work goes to the first conversation that listens as that role. Turning on delivery later doesn't send work that's already queued to the command or address. On a board that only uses delivery, it stays on the People screen as **queued**.

A listening conversation waits until you've paused for 3 seconds and then gets everything at once, but delivery doesn't batch like that. Each thing a person does is one envelope, so moving five cards in a row sends five separate envelopes.

`deliverWake` is a field in `config.local.json`. If it's missing or `all`, everything is sent except in the cases in the table above. If it's `now`, only things that wake a conversation right away are sent (comments, choices, approvals, send-backs).

> **Good to know**
> **Hand over** on the screen sends two envelopes at nearly the same time: one for the new card and one for the question comment. A bot that starts a new conversation for every envelope ends up with two conversations. To get only the question, set `deliverWake` to `now`. Moving a card to Doing to start it then no longer reaches the bot, so give your bot work with **Hand over** or a question in a comment.

## Continuing a role's conversation

`roles[].session` in the envelope is the ID of the conversation that role should continue (the JSON calls a conversation a session). It's the most recent conversation that listened or wrote as that role and isn't listening now. Conversations idle for more than 7 days aren't included. The receiving program continues that conversation when there's an ID, and opens a new one only when there isn't. Open ticket doesn't open conversations. This way a role's work stays in one conversation, and a new conversation doesn't have to read everything from scratch for each envelope.

With a command, the conversation ID for the first role in the envelope also comes in the `OPENTICKET_SESSION` environment variable. The ID is never put on the command line. If an envelope is meant for several roles, read the other roles' IDs from `roles`.

Once a newly opened conversation writes to the board as that role, the envelopes after that carry its ID. The board recognizes a conversation by the conversation ID that comes with each `openticket` command it runs. A Claude Code conversation sends its own ID with its commands automatically, so if you continue conversations with Claude Code as in the example below, there's nothing more to do. With another tool, the program that opened the conversation has to put `OPENTICKET_SESSION=<that conversation's ID>` in the environment of the commands the conversation runs. The ID must start with an English letter or a digit, use only letters, digits, `.`, `_`, `:` and `-`, and be at most 128 characters long.

If an envelope carrying an ID can't be delivered, that ID is left out of the envelopes that follow, so nothing keeps trying to continue a conversation that's gone. If the receiver then opens a new conversation, things continue in that one.

## Writing to the board

Every command the receiver uses to write to the board needs `--as <role>`. The role is `roles[0].id` from the envelope. To reply to a comment, pass that comment's number (`data.n`) with `--reply-to`.

```bash
openticket comment T-17 "Shortened the button text and put it in Image 3" --note --to me --reply-to 3 --as ai
```

Without `--as`, what happens depends on how the work is received, as below. So add it to every write.

| Received by | Without `--as` |
|---|---|
| Command (`llm`) | `openticket` commands run under that command are refused with `openticket: … so the participant is unknown: add --as (--as me if you're a person) (bad_request)` |
| Address (`api`) | A write with no conversation ID is recorded as yours and sent to the bot again |

A conversation woken by an envelope doesn't start listening (`openticket wait`, `openticket watch`). Those commands don't end until something happens, so the command that started the conversation wouldn't end either. The next piece of work comes in the next envelope. The Open ticket skill has an AI woken by an envelope work this way.

## Example: receiving work with Claude Code

This script goes in `llmCommand` as `sh <path to this file>`. It continues the role's conversation if there is one, or opens a new one, and passes the envelope along.

```sh
#!/bin/sh
# Open ticket delivery command. The envelope arrives on standard input as one line of JSON
envelope=$(cat)
# Continue the role's conversation if there is one, otherwise start a new one
if [ -n "$OPENTICKET_SESSION" ]; then set -- --resume "$OPENTICKET_SESSION"; fi
# The command must finish within a minute, so run Claude in the background and exit right away. Output goes to a log file
printf '%s\n' "$envelope" | claude -p "$@" --allowedTools "Bash(openticket *)" \
  "This is work from the board (JSON on standard input). Handle it as the openticket skill says." \
  >> "$HOME/openticket-bot.log" 2>&1 &
```

The command runs in the folder where you started the server. That's usually the top of the project, so a new conversation reads the openticket skill that `init` installed there. When envelopes come one after another, a separate command runs for each one, at the same time. The one minute here and the 10 seconds below can't be changed in the settings.

| Line | Why |
|---|---|
| Running in the background (`&`) | If the command doesn't finish within a minute, Open ticket stops it and records the envelope as not delivered. Work running in the background isn't stopped. So start long work in the background and let the command end right away |
| Output to a file (`>> … 2>&1`) | If background work holds on to the output, delivery doesn't finish until that work does |
| `--allowedTools "Bash(openticket *)"` | No one is there to approve each command, so this lets the conversation run `openticket` commands without asking. This form assumes you use the `openticket` name from `npm link`. Limit the bot's permission to `openticket` commands, and on a board someone gave you, read the cards before you turn delivery on |

## What's different with a web address

The server sends the envelope as the body of a POST with `Content-Type: application/json`. It counts as delivered only if the address answers with a 2xx within 10 seconds, so do the work separately, after answering. The conversation IDs of all the roles in the envelope go to that address.

A program receiving at an address wasn't started by the server, so nothing marks its commands and stops a write that's missing `--as`. Make sure it follows "Writing to the board" above.

> **Good to know**
> If the address is outside this computer, card titles, comment text and conversation IDs leave your computer. Only use an address you're fine sending them to.

## When delivery fails

Each envelope is sent once and never retried. If it can't be delivered, the server prints a line like `openticket: couldn't deliver #1 to llm: exit code 127: …` and records `delivery.failed` in the history, which you can see with `openticket events`. If the command exits with a code other than 0, the last line it printed as an error is recorded with it.

## Read next

Which role gets what is in [Roles and conversations](roles.md), the other fields of `config.local.json` are in [Settings](settings.md), and every command is in [Commands](commands.md).
