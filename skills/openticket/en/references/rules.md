# Rules and error codes

A command that breaks a rule the server keeps is refused. The rules the skill keeps (a person chooses, ask then confirm, listen again) are in SKILL.md.

## Levels

- Order: `milestone` › `epic` › `feature` › `task`. The board's `levels` in `config.json` can change it (the first is always `milestone`, the last is always `task`, 4 to 7 levels). Commands and the screen change only the names (`levels` in `config --from -`; IDs, order and count stay. SKILL.md §16)
- A task is the bottom: a ticket put under a task gives `leaf_level`
- A task can go under any level. The others go only directly under the level above (a feature under an epic). Otherwise `level_not_allowed`
- A milestone has no parent. A parent can be left empty
- IDs: `M-1` for a milestone, `T-12` for the rest. The server assigns them and never reuses one. Changing the level keeps the ID and the file name

## Dates

The only dates the rules count are start (`start`) and due (`due`). Dates are `YYYY-MM-DD`.

- A parent's span always contains its children's span
- If a child grows, the parent grows with it, and the level above is checked in turn
- If a child shrinks: a parent end that was touching the children's end shrinks with it, and an end a person deliberately set wider is left alone
- If you shrink a parent directly and a child falls outside it, you get `needs_confirm` (`shrinkOutside`). If the person accepts, the children are cut to fit inside the parent's span
- If start is later than due, `invalid_dates`

Example: a person set M-1 wide, to 01-10

| What happened | T-12 (task) | T-10 (feature) | T-1 (epic) | M-1 |
|---|---|---|---|---|
| Start | 01-01 ~ 01-02 | 01-01 ~ 01-02 | 01-01 ~ 01-02 | 01-01 ~ 01-10 |
| T-12 due set to 01-03 | ~ 01-03 | ~ 01-03 extended | ~ 01-03 extended | unchanged |
| T-12 due put back to 01-02 | ~ 01-02 | ~ 01-02 shrinks with it | ~ 01-02 shrinks with it | unchanged |
| T-10 due cut to 01-01 | ~ 01-01 after confirmation | ~ 01-01 | ~ 01-01 shrinks with it | unchanged |

- When AI changes a date with a command, what changed along with it shows at the end of the output: `· Also changed: T-10, T-1 due 12-10 → 12-11`. Tell the person as it is
- To see only what would change along with it, without writing, put `{"due": "2026-12-12", "dryRun": true}` into `openticket set <id> --from -`. The output has the same form, `Updated T-12: … · Also changed: …`, but the file doesn't change. If the change needs confirmation, you get `needs_confirm` even with dryRun, and what would change along with it is already in that answer

## Status columns

Columns are the `statuses` of the board's `config.json` (in order from the left). One column = `{id, name, kind}`: `id` is the `status` value in the ticket file, `name` is the text on the screen, `kind` is the kind the rules look at.

| Kind | Default column | Rule attached |
|---|---|---|
| `todo` Not started | To do | A new ticket goes to the first Not started column |
| `doing` In progress | Doing | A send-back, or sending back a finished card, goes to the first In progress column |
| `review` Human review | Review | The evidence is checked on entry. If the finish setting is `ask`, it waits for approval |
| `done` Done | Done | Fills in the finish time (`doneAt`) (cleared when the ticket leaves) |

- 3 to 7 columns. At least 1 Not started and 1 In progress, 0 or 1 Human review, 1 Done. An `id` is one lowercase English word and is unique. An `id` that equals a kind name (`done` etc.) is that kind
- A status in a command (`move`, `list --status`, the `status` of an import draft) is a column `id` or a kind name. A kind name means the first column of that kind (`list --status` takes all columns of that kind). A column name (`QA`) or a kind the board doesn't have (`review` on a board with no Human review column) is refused: all three give `No such column` (`invalid_field`). `list` also refuses an `--owner`, `--level` or `--sprint` value the board doesn't have (`invalid_field`) and a `--parent` ticket it doesn't have (`not_found`)
- Human review → Done is an approval, and Human review → In progress is a send-back. A send-back needs a one-line reason (`move <id> doing --reason "<reason>"`). Moving Done → In progress with a reason sends a finished card back (recorded the same as a send-back). A person does all three
- If you hand in work (to Human review or Done) with Verified and Not verified (`checks`) both empty, you get `needs_confirm` (`evidenceForReview`). Fill in the evidence first
- Archiving isn't a status (`set <id> --archived`). An archived ticket leaves the board and "Waiting on me", and is seen with `list --archived`
- When a person says so, change columns with `openticket config --from -` (SKILL.md §16)

## The finish setting (`notices.approveDone`)

When AI hands work in to the Human review or Done column, the server does this according to the value.

| Value | The handed-in work | The person's list | Report |
|---|---|---|---|
| `ask` Ask me to approve | Waits for approval in the Human review column | Approve · Choose · Answer | None |
| `notify` Close and notify me | Done right away (the server's automatic approval) | Choose · Answer | "Recently finished" on the screen and in the hook text |
| `off` Close quietly | Same as `notify` | Choose · Answer | In the history only |

- Three conditions for closing automatically: AI handed it in (a card a person moved is left as it is), the evidence check passed, and that ticket has no unhandled Choose or Answer for the person
- Work with a Choose or Answer left stays in the Human review column (the In progress column if there is none). When the AI that read the answer moves it to Done again, it closes by the same rule
- A question comment counts as handled by a reply from its recipient (`replyTo`), or by a new comment the recipient wrote later on that ticket to the one who asked (this clears every earlier question the asker put to that person). An answer a person gave in the chat also counts as handled when the AI writes it down with `answer`. A choice a person made in the chat counts as handled when the AI writes it down with `decide`
- A board with no Human review column can't choose `ask`
- The moment the setting is switched from a person's approval to automatic, work in the Human review column that has no Choose or Answer left goes to Done (with `notify`, it's reported as Recently finished)
- What doesn't appear in Recently finished: what a person moved to Done themselves, finished work put in by an import, and what closed under `off`
- A new board (`init`) is `notify`. The demo board (`init --sample`) and old boards without this value are `ask`
- When a person says so, change it with `openticket config --approve-done <value>` (SKILL.md §16)

## Notice settings (`notices` in `config.json`)

| Kind | When | In a command | Option to change it |
|---|---|---|---|
| `cascadeDates` | Other tickets' dates change besides the one you edited | Changes without asking and says so in the output (with `ask`, only the screen asks first) | `--cascade-dates ask\|off` |
| `shrinkOutside` | Shrinking a parent pushes a child outside it | With `ask`, `needs_confirm` | `--shrink-outside ask\|off` |
| `rejectReason` | A send-back | With `ask`, a reason is required (`reason_required`) | `--reject-reason ask\|off` |
| `evidenceForReview` | Work handed in without evidence (to Human review or Done) | With `ask`, `needs_confirm` | `--evidence-for-review ask\|off` |
| `approveDone` | AI hands in work | "The finish setting" above | `--approve-done ask\|notify\|off` |

The values are `ask` (ask first), `notify` (act and tell) and `off` (just act). The default is `ask` (only `approveDone` is `notify` on a new board). The `config` command and Board settings on the screen change the first four (the ask-first ones) to `ask` or `off`, and `approveDone` to one of the three. A `notify` written in the file (`cascadeDates`, `shrinkOutside`, `evidenceForReview`) currently runs the same as `off`. Change them only when a person says so in this chat, and never turn one off because work is blocked (SKILL.md §16).

## Wake delay, board check and file limit (`wake`, `check` and `content` in `config.json`)

| Field | Default | Meaning | Option to change it (accepted values) |
|---|---|---|---|
| `wake.debounceMs` | `3000` (3 seconds) | Wordless actions (moving, dates, owner and so on) are held this long and wake the conversation together. Comments, approvals, send-backs and choices wake it at once | `--debounce-ms` (0 to 60000 milliseconds) |
| `check.everyEdits` | `10` | The server checks the board every time this many events pile up. `0` turns it off | `--every-edits` (0 to 1000) |
| `content.maxBytes` | `1048576` (1MB) | The limit for one image, ticket or comment file. Images are shrunk to fit it when attached, and the check points out files over it | `--max-bytes` (65536 to 10485760 bytes) |

A board without these fields also runs on the defaults. The command and the screen accept only whole numbers in the ranges above (a hand-edited value is read more loosely). Turning the check on, or changing its interval or the limit while it's on, runs one check right away. Change them only when a person says so in this chat (SKILL.md §16). Every image on a board is WebP.

## Language (`lang` in `config.json`)

- `ko` · `en`. If the field is missing, `ko`. The screen, commands, wake lines, hook text and error text print in this language. The keys you branch on (line heads, the first five segments of a wake line, `(ask: …)` · `(note: …)`, error codes, the fields of `--json`) stay the same (SKILL.md §0)
- For a new board, use `init --lang`; for an existing board, `config --lang` (SKILL.md §16). Changing it also changes the names of the four columns (`todo` · `doing` · `review` · `done`), the milestone, Me and the four old roles (`plan` · `web` · `server` · `legal`) if they still have their first names. Names a person chose, and the text of tickets and comments, stay as they are
- A value outside the list (a hand-written `zh-Hans`, etc.) shows in English and the value is left as it is. The check reports it as `invalid_field` (`Unknown language: zh-Hans. Shown in English`)

## Error codes

A failure prints `openticket: <one line for people> (<code>)`. With `--json` it's `{"ok": false, "error": {"code", "message", "details"}}`.

| Code | Exit | Meaning | What to do |
|---|---|---|---|
| `bad_request` | 2 | The command was used wrongly (an option, the shape, `--ask`/`--note` missing, unknown role, `No such participant`) | Fix it as the message says and run it again. If the role is unknown, add `--as <role>`; if the role doesn't exist, look with `openticket people` |
| `invalid_field` | 1 | A field value is wrong (`details.field`). `No such column: …`; a column, finish setting, role ID, name, cover, agent or skill, what it does or removal that failed the settings check (one line saying why). For changing settings, `details.field` (`lang`, `notices.rejectReason`, `wake.debounceMs`, etc.) and `details.reason` (`lang_unknown`, `notice_value`, `out_of_range`, `unknown_field`, etc.) | Fix the value and run it again (dates as `YYYY-MM-DD`, a status as a column `id` or kind name from `openticket config`). For settings or roles, ask the person back with that reason. Don't fix what the check (`doctor`) pointed out at `.gitignore` or `.claude/…`; tell the person (SKILL.md §15) |
| `invalid_dates` | 1 | Start is later than due | Fix the dates or ask the person |
| `not_found` | 1 | No such ticket, image or role, or the board folder wasn't found | Check the ID with `list` · `people`. If there's no board, `init` or `--board` |
| `needs_confirm` | 3 | A person's confirmation is needed (`details.kinds`, `details.changes`) | Ask the person, and if they accept, run it again with `--confirm <kind>`. For `evidenceForReview`, don't ask: fill in the evidence first (SKILL.md §9). Don't turn that notice off to get around it (SKILL.md §16) |
| `reason_required` | 1 | A send-back has no reason | A send-back is the person's job. Get the reason from the person. Don't release it with `--reject-reason off` (SKILL.md §16) |
| `level_not_allowed` · `leaf_level` | 1 | A parent that doesn't fit the level order, or a ticket under a task | Choose a parent that fits, or change the level |
| `broken_file` | 1 | A ticket file's shape is wrong and it can't be rewritten (`details.path`, `line`; also a comment file whose comment number isn't higher than the one before), or the board folder found by looking upward is a link pointing outside this project (`The board folder … is a link to a place outside this project, so it isn't read or written. …`) | Tell the person that line. If I edited it by hand, undo it. For a board link, don't add `--board` yourself; do it only when the person says to use that board (SKILL.md §19.3) |
| `locked` | 1 | Another place is writing to the board, or the server is already running | Try again shortly. If the server is already up, just use it |
| `role_removed` | 1 | Listening was started as a removed role, or the role being listened as was removed and waiting or watching ended (`details.role` the removed role, `details.to` the role that took over) | Don't start again; ask the person whether to listen as the role that took over (SKILL.md §2) |
| `server_down` | 1 | The server is off or can't be reached | Check with `openticket url` and start it (SKILL.md §1) |
| `spec_too_new` | 1 | The board is a newer version than this tool | It can only be read. Tell the person to get the new tool |
| `too_large` · `unsupported_type` | 1 | An image still doesn't fit the limit (1MB by default) after shrinking, or the image sent is over 10MB · it isn't PNG or WebP | Attach it as PNG and it's converted to WebP and shrunk to fit the limit. Convert JPEG and GIF to PNG first. Material that isn't an image (md, pdf, etc.) isn't attached: leave its path inside the project in a comment (SKILL.md §13 step 3) |
