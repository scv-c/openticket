# Glossary

What the terms in the Open ticket docs and on the screen mean. They're grouped by topic rather than listed alphabetically, and terms that appear on the screen are written exactly as the screen shows them. Each one links to the page that covers it in detail.

An ID is a short name that points to something: a card is `T-12` (a milestone is `M-1`), a role is `ai` or `design`, a column is `todo`, a comment is `#3`. Role and column IDs are English words.

## Board and cards

| Term | Meaning | Detail page |
|---|---|---|
| Board | The screen and the board folder together. There's one per project | [Home](index.md) |
| Board folder | The `openticket/` folder inside your project. The settings, tickets, comments, images and history are all kept there | [FAQ and troubleshooting](faq.md) |
| Card, ticket | The same thing. On the board it's a card; as a text file or on its own page it's a ticket. IDs look like `T-12`, and `M-1` for a milestone | [Board tour](board-tour.md) |
| Column, column type | The vertical lanes cards sit in. Each column has a type: Not started, In progress, Human review or Done | [Settings](settings.md) |
| Level | milestone › epic › feature › task. Nothing can go under a task | [Settings](settings.md) |
| Parent, child | Cards linked by level. A parent's dates always cover its children's | [FAQ and troubleshooting](faq.md) |
| Sprint | A named date range. Group tasks into sprints to filter Board, Timeline and People to that range's work. A task in no sprint is under **Not in a sprint** | [Settings](settings.md) |
| Owner | The person or AI role a card belongs to | [Roles and conversations](roles.md) |
| Steps, Verified, Not verified | The to-do lines on a card, and the evidence added when the work is done | [Board tour](board-tour.md) |
| Decision needed | A choice the AI raises. Each option comes with what it is, its risks and a recommendation, and a person makes the choice | [Two ways to work](two-ways.md) |
| Waiting on me | The choices, approvals and answers waiting for you. FYI items are kept apart | [Board tour](board-tour.md) |
| Recently finished | AI work that went to Done without a person's approval. It shows as a chip at the top | [Settings](settings.md) |
| Archive | Taking a card off the board without deleting it | [Settings](settings.md) |
| Review, Human review | Review is the name of the default column where finished work can wait; Human review is that column's type. When the AI finishes work (a setting) and Verified (evidence on a card) are separate things | [Settings](settings.md) |
| Batched change | Something done without words, such as moving a card, changing a date or adding a card. These go to the AI together once you pause | [Two ways to work](two-ways.md) |

## People and AI

| Term | Meaning | Detail page |
|---|---|---|
| Me | The person on the board. There's one per board, with the ID `me` | [Roles and conversations](roles.md) |
| Participant | You and the AI roles together. The `<participant>` in `--as <participant>` | [Commands](commands.md) |
| Usage | Usage on the AI side (Claude Code). Open ticket itself has none | [FAQ and troubleshooting](faq.md) |
| Role | The name tag an AI wears on the board. It has an ID (lowercase English) and a name | [Roles and conversations](roles.md) |
| Agent or skill | The name of the Claude Code agent, skill or command a role follows | [Roles and conversations](roles.md) |
| What it does | A one-line note that tells a role apart. It's for reference only | [Roles and conversations](roles.md) |
| Conversation | A Claude Code conversation that listens and works as a role. Technical documents call it a session | [Roles and conversations](roles.md) |
| Listening | A conversation leaving a wait command running and waiting for what you do on the screen | [Roles and conversations](roles.md) |
| Listening, Working…, Not listening, No conversation | The four states of a conversation | [Roles and conversations](roles.md) |
| Cover | One role's conversation getting another role's work. The command is `people host` | [Roles and conversations](roles.md) |
| Hand over | Choosing an AI role as the owner in **+ Add a card**, which adds the card along with a question comment | [Two ways to work](two-ways.md) |
| Role it's meant for | The AI role that should get something a person did | [Roles and conversations](roles.md) |
| Queued | Work a person did that's waiting for a role because no conversation was there to get it | [Roles and conversations](roles.md) |
| Preview pane | The pane on the right of the Claude desktop app. The `?session=` in its address tells the board which conversation the screen belongs to | [Quick start](quick-start.md) |
| Looking at | The card you clicked last. The card "this" points to | [Two ways to work](two-ways.md) |

## Delivery and safety

| Term | Meaning | Detail page |
|---|---|---|
| Delivery | Passing the work of a role with no listening conversation to a command or web address you set | [Connect your own bot](bot.md) |
| Envelope | The JSON for one thing a person did | [Connect your own bot](bot.md) |
| Delivery permission | The permission that turns delivery on: `openticket serve --allow-delivery` or the environment variable `OPENTICKET_ALLOW_DELIVERY=1` | [Connect your own bot](bot.md) |
| From the files | History entries and comments not received from the screen or commands on this computer. They're shown, but never passed to the AI as work | [FAQ and troubleshooting](faq.md) |
| This computer | `config.local.json`. It isn't committed to git | [Settings](settings.md) |
| Board check | The server (every n history entries) or `openticket doctor` looking over the board's files. It never fixes anything; it only reports | [FAQ and troubleshooting](faq.md) |

## Tools

| Term | Meaning | Detail page |
|---|---|---|
| Skill | The files that teach the AI how to use the board (`.claude/skills/openticket/`) | [Quick start](quick-start.md) |
| Hook | A Claude Code setting that adds a short note on the board's current state to each message you send | [Quick start](quick-start.md) |
| Demo board | The board made by `npm run demo` or `init --sample`. Its tickets, comments and roles are made up to show you around | [Quick start](quick-start.md) |
