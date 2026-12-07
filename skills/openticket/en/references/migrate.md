# Bringing a project that's already under way onto the board

If a project that has finished `init` already has docs or git history, bring what's been done and what's being done onto the board as tickets so the board is usable right away. The tool only gathers the material (`survey`) and puts the drafts in at once (`import`). Reading what counts as one piece of work is this session's job.

## 1. Reading the material: survey

```
openticket survey                                # 400 lines by default
openticket survey --since 2026-09-01 --max 300   # only history from this date, within 300 lines
```

- It only reads. It doesn't read the contents of code files and doesn't write any file
- What it holds: for each top-level folder, the file count and the most common extensions; the headings of docs (README · `*.md`) and lines that look like to-dos; git commits (the 30 most recent with date · files changed · most changed folder · subject, earlier ones by week and by folder); unmerged branches; tags; uncommitted changes; folders left by other exploration tools (code graphs · indexes)
- If it's long, it cuts the least needed parts first and adds one line at the very end, such as `Cut to fit --max 25: headings of 2 docs, 4 weeks (added to the earlier weeks), 2 docs, the last 3 lines`. Only when you want to see more, narrow it with `--since` and run it again

## 2. Drafting: infer from the history

- Don't dig through the files one by one. Read the chunks of work from commit subjects, the folders changed and the dates. Look further, at the file or `git show <commit>`, only where the history alone doesn't make the meaning clear. If another exploration tool's folder exists, look at its summary first
- **Finished work** (`done`): coarse, from groups in the history. Several commits fixing the same feature become one feature ticket, and a big group becomes one epic ticket. `start` is the first commit, and `due` and `doneAt` are the date of the last commit
- **In progress** (`doing`): from recent commits, uncommitted changes and unmerged branches. One branch is usually one task or one feature. Put what's left in one line of `summary`
- **To do** (`todo`): from the lists under to-do · plan · roadmap in the docs, and `- [ ]`. Use `- [x]` only as evidence that something is done
- Don't turn one commit into one ticket. Why: a few big chunks are enough for what's past, and splitting it finely buries the board in the past so what to do now doesn't show
- Start with shallow splitting. Use only as many of milestone › epic › feature › task as needed: feature at most for what's past, task only for what's in progress and to do
- Set the owner (`owner`) only to a role the person gave or one that's clear from the history. If unsure, leave it empty

## 3. The shape of a draft

```
[{ref, level, title, parent, status, owner, start, due, summary, steps, overview, doneAt}]
```

- `ref`: a name that doesn't repeat among the drafts. A ticket-ID shape (`T-3`) isn't allowed
- `parent`: the `ref` of an earlier draft, or an ID already on the board. A parent has to come on an earlier line than its children
- `status`: a kind name `todo` · `doing` · `review` · `done` (the first column of that kind) or a column ID. If omitted, the first Not started column. A kind name works even on a board whose columns have other names (`review` only on a board that has a Human review column)
- For the Done kind, `doneAt` is the finish time: a date or a timestamp; if omitted, the due date; if that's missing too, now. Finished work that's imported doesn't go through approval and isn't reported as Recently finished
- `title` is one piece of work, short ("Ticket text" in [commands.md](commands.md)), `summary` is one line, `steps` is `[{text, done}]`, `overview` is `{what, why, scope}`
- The level order, no ticket under a task and the date rules are the same as for `new` and `set` ([rules.md](rules.md)). If even one draft is wrong, nothing is created and it says which draft is wrong and why
- For each ticket, the history gets a `ticket.created` marked `imported`, and nobody is woken even if a session is listening

Example: when the survey showed product list and login commits, an uncommitted `web/cart.js`, an unmerged `payment` branch and `- [ ] Handle refunds` in the docs

```json
[
  {"ref": "v1", "level": "milestone", "title": "First public release", "status": "doing"},
  {"ref": "shop", "level": "epic", "title": "Buying and selling basics", "parent": "v1", "status": "doing"},
  {"ref": "list", "level": "feature", "title": "Product list", "parent": "shop", "status": "done", "start": "2026-10-05", "due": "2026-10-07", "summary": "List screen and API done"},
  {"ref": "login", "level": "feature", "title": "Login", "parent": "shop", "status": "done", "start": "2026-10-14", "due": "2026-10-15"},
  {"ref": "cart-qty", "level": "task", "title": "Change cart quantity", "parent": "shop", "status": "doing", "summary": "Editing web/cart.js"},
  {"ref": "pay", "level": "feature", "title": "Payment", "parent": "shop", "status": "doing", "start": "2026-11-10"},
  {"ref": "pay-screen", "level": "task", "title": "Build payment screen", "parent": "pay", "status": "doing", "summary": "Started on the payment branch"},
  {"ref": "refund", "level": "task", "title": "Handle refunds", "parent": "pay"}
]
```

## 4. The person's confirmation → import

1. Build the tree with `openticket import --from - --dry-run --as <role>`. It writes nothing, and the IDs are estimates counted from the board as it is now
2. Show that tree to the person. Add a line or two on what you took as finished work, and what as in progress and to do, and ask "Shall I put it in like this?"
3. If they ask for changes, fix the draft and go back to 1. If they say it's good, run `openticket import --from - --as <role>` with the same draft
4. Tell the person the `ref → ID` lines in the output, together with any existing tickets that changed. What happens after that follows SKILL.md §13 (the life of one piece of work)

```
$ openticket import --from drafts.json --dry-run --as plan
Would import 8 tickets (not created yet): milestone 1 · epic 1 · feature 3 · task 3
- M-1 milestone First public release · Doing · 2026-10-05 ~ 2026-10-15 · ref v1
  - T-1 epic Buying and selling basics · Doing · 2026-10-05 ~ 2026-10-15 · ref shop
    - T-2 feature Product list · Done · 2026-10-05 ~ 2026-10-07 · ref list
    …
$ openticket import --from drafts.json --as plan
Imported 8 tickets · logged as an import, so nobody was woken
v1 → M-1
shop → T-1
…
```

- Don't import without the person's confirmation
- When adding to a board that already has tickets, first remove what overlaps by looking with `openticket list`, and for a draft that goes under an existing ticket, write that ID in `parent`
