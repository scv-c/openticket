# Open ticket docs

Open ticket, Manage projects with AI!

Open ticket is a task board that you and Claude Code work on together. The board runs on your own computer, and each piece of work is one card. You can add cards yourself on the screen, or tell the AI in a conversation and let it add them. Either way, you can do a card yourself or hand it to the AI.

[Image] The demo board (1280px): cards in four columns. The card you picked has a blue border and a **Me** tag; the card the AI is looking at has a green border and a tag with the role's name.

## What it does

You can run a kanban board for your project by talking to the AI, without learning a project management tool first.

1. You create a board in your project folder and start it. The board is kept as text files in an `openticket/` folder inside that project.
2. You put the work on cards. Add them yourself with **+ Add a card**, or describe the work in a Claude Code conversation.
3. You do a card yourself or hand it to the AI. The AI notes its progress on the card, and when it's done, it hands the card in with what it verified and what it couldn't verify.

What you do on the screen, such as moving a card, commenting or choosing an option, reaches the conversation of the AI it's meant for as you go. Comments and choices go right away; card moves go together once you pause. So you never have to repeat in the chat what you just did on the board. What the AI does shows up on your screen right away too.

## Where to start

| If you want to | Read first | Then |
|---|---|---|
| Start on your own, by hand | [Quick start](quick-start.md), "By hand" | [Two ways to work](two-ways.md) |
| Use it with Claude Code | [Quick start](quick-start.md), "With the AI" | [Roles and conversations](roles.md) |
| Connect your own bot or another AI tool | [Connect your own bot](bot.md) | [Roles and conversations](roles.md), and "This computer" in [Settings](settings.md) |
| See the screens before installing anything | [Quick start](quick-start.md), "See the screens first" | [Board tour](board-tour.md) |

## What you need

To run the board, you need Node 24 or newer, and git to get the code. To work with the AI, you also need Claude Code. Open ticket is supported on macOS. Open ticket itself needs no account, no API key and no paid service. [Quick start](quick-start.md) has the details.

Waking a conversation that's already open works with Claude Code. Other AI tools can read and write the board with shell commands, and [Connect your own bot](bot.md) shows how they can get work.

The code is open source under the [Apache-2.0](contributing.md#license) license.

## Pages

| Page | What you'll find |
|---|---|
| [Quick start](quick-start.md) | From getting the code to starting a board and adding your first card |
| [Two ways to work](two-ways.md) | Doing work or handing it over on the board, asking for it in a conversation, and what reaches the AI when |
| [Board tour](board-tour.md) | What each part of the screen and each mark means |
| [Roles and conversations](roles.md) | How to split the work into AI roles, and which conversation gets what |
| [Connect your own bot](bot.md) | How to have your own program get the work instead of a conversation |
| [Settings](settings.md) | Columns, what happens when the AI finishes work, language, and settings for this computer only |
| [FAQ and troubleshooting](faq.md) | The server, connections, where your data lives and git, boards someone gave you |
| [Glossary](glossary.md) | What the words in these docs mean |
| [Commands](commands.md) | Every `openticket` command |
| [For contributors](contributing.md) | The spec, the tests and the order of changes |
