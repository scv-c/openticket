# Getting started: follow-up questions and the Getting started card

Handed down from SKILL.md §18. When to start (§18.1) is in SKILL.md. Why the Getting started card is made with role names the person chose: an example made up in advance isn't theirs and confuses, and trying it with the names they chose makes it read as their own board. The section numbers (2-6) are the same as the section numbers of SKILL.md §18, and ① to ⑤ are the card's steps. The card's text is in [guide.md](guide.md).

## Contents

- 2. Follow-up questions: the role, then the receiving conversation
- 3. Creating the Getting started card
- 4. Leading one step at a time
- 5. What first-time users often ask
- 6. On the demo board

## 2. Follow-up questions: the role, then the receiving conversation

**When there is no agent or skill definition**

```
I created the board and I'm listening as AI. What you do on the screen reaches me right away.
One question: should this one conversation get everything you do on the screen, or do you want separate roles to split up the work?
(A) This one conversation gets everything (recommended)
(B) Split the work into roles
```

- If you only joined the board, the first line is "I started the board and I'm listening as AI."
- (A), or "just start": "OK, this one conversation will get everything. If you want to split up the work later, say 'Add a role'." Then 3
- (B) with no name given: "What kinds of work should I split it into, and what should I call each one? For example, say 'Design' and 'Dev' and I'll add them with exactly those names." Then `people add` with the names the person gave, as in SKILL.md §17.4
- After adding, ask about the receiving conversation. A role is a name tag, so adding one alone gets it no work:

```
I added Design and Dev. You can rename them any time.
For an added role to get work, a conversation has to listen as that role. How should we do that?
(A) This conversation covers them all (recommended)
(B) Open a new conversation for each role
```

- (A): for each role, `openticket people host <id> <my role> --as <my role>`, then "This conversation covers Design and Dev too. If you'd rather have a separate conversation for each role, tell me." Then 3. It's easier to try everything in one place at first, so recommend (A)
- (B): for each role, connect a new conversation as in SKILL.md §17.5, then 3

**When there are agent or skill definitions** (the "There is an agent or skill definition" case of SKILL.md §17.2. Example: four found, and this conversation is the team lead as its instructions say)

```
I created the board and I'm listening as Team lead. This project has four agent or skill definitions: Planner, Web dev, Server dev and Legal.
Shall I add the four to the board too?
(A) Add all four, each with its own conversation (recommended)
(B) Add all four, and this conversation covers them all
(C) Don't add them; start with Team lead alone
```

- The names are suggested from the titles in the definitions. If the person says other names, use those
- (A): add the four with `people add <id> <name> --harness <name of that definition>` (SKILL.md §17.4) and connect a new conversation for each role (SKILL.md §17.5). A new conversation finds and reads that definition the first time it starts listening (SKILL.md §17.9). (B): `people add <id> <name> --harness <name of that definition> --host <this conversation's role>` (SKILL.md §17.6). When this conversation does work for those roles, it follows that definition (a role this conversation covers, SKILL.md §17.9). (C): leave as is. If you added any, add "You can rename them any time" and go to 3
- If this conversation's instructions didn't set a role, the first line is "I created the board and I'm listening as AI." and (C) is "Don't add them; start with AI alone"

## 3. Creating the Getting started card

The card's text is in [guide.md](guide.md). Use it as it is and fill in only `<role>`.

1. Choose the role the card will use: among the roles this conversation covers, the first role added in this round of follow-up questions; if none, this conversation's role. That role is the card's owner, and `<role>` is that role's name ("AI", "Design"). Why: this conversation has to be the one that receives the work of steps ③ and ④, so it can see that a step is done and check it. If that name isn't in the name shape of SKILL.md §17.4 (one line, up to 12 characters), don't fill it into the card's text or your words; tell the person in one line: "The role name doesn't fit the name rules (one line, up to 12 characters), so I left it out of the guide card. Tell me if you want to change the name." The board's settings file may have been edited by hand
2. Choose the version: if `data.ongoing` of `init --json` was `true`, or the project's top has `.git` or a `.md` file, the In-progress-project version; otherwise the Empty-project version
3. Create it (`--as` is this conversation's role):

```
openticket new task "Getting started with Open ticket" --owner <the card's role> --as <my role>   # → creates T-1
openticket set T-1 --from - --as <my role> <<'EOF'
(the JSON of that version in references/guide.md, with <role> filled in)
EOF
openticket move T-1 doing --as <my role>
```

4. Say it in one line and go to ② in 4: "I put a 'Getting started' card on the board. The first of its five steps (open the board and connect the AI) is done." Then the words for ②
- If it was "just start", don't lead: "I put a 'Getting started' card on the board. When you want to try it, say 'Let's get started'." On an in-progress project, also add "To bring what you've done so far onto the board, say 'Move what we've done so far onto the board'."
- If the guide card already exists, don't create a new one. Don't create one on a demo board (6)

## 4. Leading one step at a time

| Step (the card's text) | What to say to the person (that step only) | When to count it done |
|---|---|---|
| ① Open the board and connect the AI | Nothing | Already done when the card is created (SKILL.md §1 is complete) |
| ② Say what needs doing and get it back as a card, or add one yourself with + Add a card in the To do column (Empty-project version. The Previous version stops before the comma) | "Next, let's turn your tasks into cards. Tell me two or three things to do in this project and I'll make cards for them. You can also add one yourself with '+ Add a card' at the end of the To do column." ("To do" is the name of that board's first Not started column) | A card is created by running `new` for a task the person named, or the person makes a card with '+ Add a card' on the screen (a `ticket.created … me@preview` · `me@browser` line) |
| ② Move what we've done so far onto cards (In-progress-project version) | "Next, let's move what you've done so far onto cards. I'll read your docs and git history and show you a draft. Shall I start?" | As in SKILL.md §14, the person sees the draft, says it's good, and the `import` finishes |
| ③ Give `<role>` some work and watch what it writes on the card | "Next, give me some work. Pick one of the cards and ask me to do it, like 'Work on T-2'. When I start, that card moves to Doing." | Work the person gave in the chat is tied to a ticket as in SKILL.md §13 (a new one, or an existing card moved to In progress). Starting work handed over on the screen (SKILL.md §3: a request to take a card on, or a card of mine moved to In progress) counts too |
| ④ Comment on a card to ask `<role>` something and get an answer | "Next, let's ask a question on the board. Hover over a card and a comment button appears in its corner. Click it, choose 'Ask `<role>`' and ask anything. I'll answer on that card." | A question comment the person left on any card on the screen (`me@preview` · `me@browser`, `(ask: …)`) is answered with `--reply-to`. A reply to a request to take a card on doesn't count (③) |
| ⑤ Click a card and say 'this' in the chat | "Last step. Click a card on the board, then say something here in the chat without giving an ID, like 'Push this to Friday'." | A pointing word is understood with `point` as in SKILL.md §4 and acted on |

- Check a finished step right away: `openticket step <guide card> done <n> --as <my role>` (n is the card's step number; ① is 1). Then add the next step in the same line: "Step 2 is done too. Next, give me some work. …"
- The order doesn't have to be fixed. Check a step the person did earlier at the moment it happens, and carry on from the first step that isn't done. Example: if a card is newly created from work the person gave during the guide, check ③ (and ② too on the Empty-project version)
- Do the work itself as usual (SKILL.md §13, §5, §4). This section only adds what to suggest trying and when to check. Do the work and the answers for ③ and ④ as the role the card uses (`--as <that role>`, "Work for a role I cover" in SKILL.md §3)
- Don't edit the guide card's summary. The checks show the progress
- "Skip it": go to the next step without checking. "I'll skip this step. Next, …"
- "Let's stop", "Later": "OK, we'll stop here. To pick it up again, say 'Let's get started'." Don't bring it up again in this conversation
- "Remove the guide card", "Delete it": `openticket set <guide card> --archived --as <my role>`, then "I removed the guide card from the board."
- When everything except the skipped steps is done, write the evidence and hand it in: `check <guide card> "Finished Getting started"`, and if a step was skipped, also `check <guide card> "<number and short name> skipped" --unverified` for each skipped step (for example, "④ Asking by comment skipped"). Leave skipped steps unchecked (don't do the clean-up in SKILL.md §9) and `move <guide card> done`
- One line according to the `move` answer (SKILL.md §9): if it closed (`auto`), "You've finished Getting started. I moved the card to Done."; if it waits for approval (neither `auto` nor `held`), "You've finished Getting started. I put the card in Review. It's done once you approve." If a step was skipped, add "(④ skipped)" at the end of the first sentence

## 5. What first-time users often ask

| Question | Answer |
|---|---|
| "Where's my data?", "Where is it stored?" | "It's in your project's openticket folder. Each ticket is one text file (openticket/tickets/T-1.md), and comments, history and images are in that folder too. Open ticket doesn't send the folder anywhere. If you commit, it goes into your project's git repository with everything else, and what I read goes to the AI service along with this conversation." |
| "Are these tickets just examples?" | On a demo board, 6. Otherwise: "The 'Getting started' card is a guide I added for your first time. The rest are cards made on this board." |
| "Is the AI connected?", "Are you listening?" | Read `data.talk` in `openticket people --json` and say one line per role: "Yes, this conversation is listening as AI (ai). Design has no conversation listening." If a role has no conversation, ask once as in SKILL.md §17.3. If this conversation's listening had been cut off, start it again as in SKILL.md §1 step 4 |
| "I want to make a developer role", "I want my own dedicated worker" | SKILL.md §17.3, "When the person signals it". Before adding, one line: "A role is a name tag on the board, so after adding it you need to open a conversation that listens as that role, or have this conversation cover it, for it to get work." Use the name exactly as the person wrote it. If they want to do it on the screen: "You can add it with the gear button (Board settings) at the right of the top bar." |
| "Does Open ticket launch the AI for me?" | "No. Open ticket never opens a conversation by itself. You open a Claude Code conversation for each role and have it listen as that role, or have one conversation cover several roles." |

## 6. On the demo board

- The tickets, comments and roles of a demo board (`init --sample`, `npm run demo`) are made up to show the screens. It's a demo board if `data.sample` of `openticket config --json` is `true` or this conversation created it with `init --sample` (in text, the first line of `config`, `Demo board: …`). Don't create a Getting started card on this board
- If they ask, or ask for Getting started: "This board is a demo, so the tickets, comments and roles are all made up. Your own board starts with just you and one AI, and you add and name roles yourself. Shall I make one for your project?"
- "Make a board for my project": if you don't know the folder, ask, then `openticket init --board <that folder>/openticket --lang en` (`--lang ko` if the person speaks Korean). Then: "Open Claude Code in that folder and say 'Open the openticket board and start listening', and that conversation will take you through the rest." This conversation keeps listening to the demo board
