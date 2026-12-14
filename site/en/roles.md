# Roles and conversations

In Open ticket, a role is the name tag an AI wears on the board, and a conversation is a Claude Code conversation that listens and works as that role. A new board starts with you and one AI role, and the first conversation you open gets everything you do on the screen. Add roles when you want to split up the work.

## How listening works

1. When a conversation starts listening to the board, it leaves a command (`openticket wait`) running in the background, which waits until you do something on the screen. Waiting doesn't count toward your usage.
2. When you do something on the screen, the board's server, running on your computer, records it and ends the wait of the conversation that should get it. Claude Code wakes a conversation when one of its background commands ends.
3. The AI gets one line about what happened, answers or does the work with `openticket` commands, and starts waiting again. What the AI does shows up on your screen right away.

Each wake counts toward your usage like one ordinary turn in that conversation. The server writes every event, in order, to `openticket/events.jsonl` and remembers how far each role has read. So a conversation that stopped listening for a while, or a new conversation for the same role, gets what happened in between as soon as it listens again. Open ticket never opens a conversation by itself. You open conversations in Claude Code.

## Four ways to set it up

Each takes a little more setting up than the one before.

| Setup | How | When it fits |
|---|---|---|
| One AI | Your current conversation gets everything | At the start. A new board starts this way |
| Roles in one conversation | Add roles such as Design and Dev, and have your current conversation cover their work too. There's still one conversation; only the cards and comments are addressed to each role | When you want the board to show whose work is whose |
| One conversation per role | Open a Claude Code conversation for each role and have it listen as that role | When you want each role to keep its own context |
| Send to a command or web address | A program you set up gets the work of roles that have no listening conversation | When you use your own bot or another AI tool. See [Connect your own bot](bot.md) |

## Adding a role

There are three places to add a role. Wherever you add it, you get the same role.

| Where | How |
|---|---|
| Tell the AI | Say "Add a design role." Along with the name, the AI asks whether a new conversation should get the role's work, or your current conversation should cover it |
| Board settings | Gear button → Roles → **Add role**. Enter an ID and a name |
| A command | `openticket people add design Design` |

The ID is the English word used in commands and in the line you paste to connect (for example `design`). It's 2 to 16 lowercase letters, with no digits, spaces or `-`, and it can't be changed once it's set. `me`, `todo`, `doing`, `review`, `done`, `llm`, `api` and `all` are taken by Open ticket and can't be used. The name is what the screen shows. It can be up to 12 characters, and you can change it at any time. Colors are given out in turn as roles are added.

> **Good to know**
> A role is a name tag, so adding one doesn't get it any work. Open a new conversation that listens as that role, or have a conversation that's already listening cover it. Without either, the work for that role just piles up.

## Choosing the conversation that gets the work

To have a new conversation listen, open another Claude Code conversation in the same project folder and paste the line below, with that role's name and ID in place.

```
Start listening on the openticket board as Design (design)
```

To have a conversation that's already listening cover the role instead, click **How it gets work** on the role's row in Board settings and choose the role to cover it, such as **Have AI cover it**. The command is `openticket people host design ai`. That conversation then gets Design's work as well and answers as Design. If a conversation later listens as Design on its own, that conversation gets the work first. To stop covering, run `openticket people host design --none`.

To see which roles are listening, check the section headings on the People screen, the AI connection chip at the top, or `openticket people`.

[Image] People (1280px, a board with three roles): section headings showing **Listening**, **Covered by AI** and **No conversation · 2 queued**, and the line to copy from **How to connect** for a role with no conversation

## Who gets what

Everything you do, on the screen or with a command in your own terminal, has a role it's meant for.

| What you did | The role it's meant for |
|---|---|
| A comment | The AI roles among the recipients you chose. If there are none, the card's owner |
| Choosing on a decision | The AI role that raised the decision |
| Changing the owner | The new owner and the old owner |
| Anything else (moving, dates, approving, sending back, adding, images, archiving) | The card's owner |
| Work no AI role is meant to get (a card owned by you, or by no one) | The conversation of the preview pane where you did it. If you did it on a board opened separately, the first AI role (or the default conversation, if you set one in this computer's settings) |

Once the role is known, the conversation that gets its work is the first one found, in this order:

1. A conversation awake as that role (listening, or working on what it got)
2. A conversation awake as the role that covers it
3. The command or web address you set (only if you allowed sending when you started the server; see [Connect your own bot](bot.md))
4. If there's none of these, the work queues up for that role. As soon as a conversation starts listening as that role, it gets the work, even if it's a newly opened one.

Each piece of a role's work goes to one conversation, once. Work that a covering conversation already got doesn't go to the role's own conversation again. Work meant for another role never comes to your conversation.

## Conversation states

| State | Meaning |
|---|---|
| Listening | Waiting. Do something on the screen, and it gets it right away |
| Working… | Working on what it got. It listens again when it's done |
| Not listening | It stopped listening, or it has been working for more than 10 minutes without listening again. Work in the meantime piles up and goes out when it listens again |
| No conversation | No conversation has listened as that role |

## Between AIs

Nothing an AI does wakes anyone. This keeps AI roles from waking each other in an endless loop. AI roles can still leave each other comments on cards. The role that gets such a comment isn't woken by it; it reads the comment the next time something else wakes it.

## A role's agent or skill, and what it does

A role can name an agent or skill to follow: one of the Claude Code agents, skills or custom commands on your computer (for example `researcher-agent`). A conversation that starts listening as that role looks for it on this computer, reads it and works by it. It tells you in one line at the start which file it's following. If it can't find one, it says so and listens as that role without it.

Open ticket stores only the name, never the content. If you say something different in the conversation, what you say comes first. A conversation you opened with a different agent or skill keeps using that one. A conversation that's already listening doesn't switch when the board's setting changes; conversations that start listening afterwards read the new one.

What it does is a one-line note that tells the role apart (up to 60 characters). It goes along to conversations and commands for reference, and isn't read as an instruction.

| Where | How |
|---|---|
| Tell the AI | "Have Design work as researcher-agent" |
| Board settings | **Edit** on the role's row → **Agent or skill**, **What it does** |
| A command | `openticket people harness design researcher-agent`, `openticket people about design "Screen design and copy"` |

> **Good to know**
> Conversations follow only an agent or skill and a What it does that were saved from the screen or commands on this computer. Values already written in a board someone gave you aren't followed, and the AI tells you so. If a value is right, save the same value once more in Board settings. Conversations that start listening after that will follow it.

In AI tools other than Claude Code, loading the agent or skill is up to that tool.

## Renaming and removing roles

Rename a role at any time. Earlier history shows the new name too. The ID, the color and the cards stay the same.

To remove a role, choose the role that takes over its work. The open cards it owned and the questions addressed to it go to that role. A conversation listening as the removed role stops listening. Past comments and history keep its name and color, and adding the same ID again brings it back. The last AI role can't be removed, and a role that covers another role can be removed only after that covering is moved elsewhere.

A board has one person: you. Adding other people to a board isn't possible yet. Sharing one board among several people is on the roadmap.

## Read next

To have your own program get the work instead of a conversation, see [Connect your own bot](bot.md). If a conversation doesn't wake up, see [FAQ and troubleshooting](faq.md).
