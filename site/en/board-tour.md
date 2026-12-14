# Board tour

Open ticket has four screens, Board, Ticket, Timeline and People, plus the Board settings page. All four show the same tickets and update as soon as a person or the AI changes something. The screens are made to work at narrow widths, such as the Claude desktop app's preview pane, and dark mode follows your system setting.

[Image] The whole demo board (1280px): the top bar, four columns, six cards and the two lines at the bottom

## Top bar

| Place | What it shows | Click it to |
|---|---|---|
| View switcher | Board · Timeline · People | Go to that screen |
| Looking at | The ID and title of the card you clicked last | Go to that card |
| Waiting on me | How many things the AI is waiting on you to decide or answer | Choose, approve or answer right there |
| Unread comments | How many comments you haven't read yet | Jump to that card's comment pin |
| Recently finished | How many pieces of work the AI finished and moved to Done. Shown only when there are some | See them, latest first, and send any of them back |
| Problems | How many problems the board check found. Shown only when there are some | See what's wrong |
| AI connection chip | Whether an AI is listening to this board, in words like **AI is listening**, **2 roles listening**, **Planner is working…**, **No AI listening** or **Delivering to a command** | See how to connect, and the line to paste into a new conversation |
| Gear button | Board settings | Open the Board settings page |
| **?** button | Show the tour again | See the screen tour from your first visit again |

## Board

Work sits in columns, one card per piece of work. A new board has four columns, To do, Doing, Review and Done, and you can change their names and number in [Settings](settings.md). At the bottom of the To do column, a **+ Add a card** row lets you add a card right there; [Two ways to work](two-ways.md) shows how. In the filter row above the columns, click a parent's chip to see only the cards under that parent.

When cards are overdue, an **Overdue** chip appears in that row. Its number is how many cards are past their due date and not finished. Click it to see only those cards. `?show=late` is added to the address, so the filter stays when you reload. **All**, **Overdue** and the parent chips are chosen one at a time. You can't add cards while you filter by **Overdue**, so the **+ Add a card** row gives way to a line that says so and an **Add in All** button. The button switches back to **All** and opens the add-card form.

Each card shows its parent and ID (**Build login › T-13**), its title, a one-line summary, the owner, the due date with the days left (**7 days left**) and how many of its steps are done (**0/4**).

| Mark | Meaning |
|---|---|
| Blue border and a **Me** tag | The card you're looking at. This is the card the AI takes "this" to mean |
| Border in a role's color and a tag with the role's name | The card that AI role is handling |
| Both borders on one card | You and the AI are looking at the same card |
| Comment pin at the top right corner | The card's comments. The circle shows who started the thread, and the number is how many comments there are. Click it to open the thread. On a card with no comments, hovering over the card shows a comment button in the same place |
| Red exclamation mark on a pin | At least one of those comments is unread |
| Red **n days overdue** | The due date has passed |
| **Waiting for a choice** or **Waiting for an answer** tag | The AI finished the work, but it isn't done until you choose or answer |
| **Unknown column** at the far end (dashed) | Cards whose column name isn't in the settings. This usually happens after a file was edited by hand |

Color is used only for people. You're blue, and each AI role has a color of its own. Columns and statuses are never colored.

Drag a card with the mouse to move it to another column. Dragging by touch doesn't work yet. Click a card once, and it becomes the card you're looking at; double-click it to open its ticket page. Moving a card from Review to Done approves it, and moving it to Doing sends it back. By default, sending back asks you for a one-line reason, which goes to the AI that owns the card.

[Image] Two cards up close: the card you're looking at (blue border, **Me** tag) and a card the AI is looking at (border in the role's color, name tag, and a comment pin with a red exclamation mark)

## Ticket page

This page shows everything about one card. From the top:

| Part | What it shows |
|---|---|
| Header | Level and ID, title, summary. Click the title or a date to edit it |
| Child tickets | The work under this card. Add it right here, with a row like **Add task** |
| Decision needed | A choice the AI raised, with what each option is, its risk and a recommendation |
| Steps | The lines still to do, and the ones already done |
| Verified | What the AI verified and what it couldn't verify |
| Images | Attached images. Drag them in, or paste them with ⌘V |
| Overview | What, why and the scope |
| Comments | The card's comments and the box for writing one |
| History | Who did what, and when |

The owner is shown under the header, but you don't change it on the screen. Tell the AI in the conversation, or use a command. On a wide screen, the comments and history move to a column on the right. Images can be PNG or WebP, and they're stored as WebP to keep the board folder small. An image over the size limit (1 MB by default) is shrunk to fit.

[Image] Ticket page (1280px, T-12 on the demo board): Decision needed and Steps in the left column, comments in the right column

## Timeline

Shows dates as bars, from milestones down to tasks. It's view only, so dragging bars to change dates doesn't work yet. Finished work is hatched, overdue work has red hatching, and a milestone's target date is a diamond. Click **Today** to jump to today.

Filter the rows by choosing **All**, **Open**, **Finished** or **Overdue** in the chips at the top. Each chip shows its count. **Open** is work that isn't finished, and **Overdue** is unfinished work past its due date. A filter keeps the matching work and the parents above it, so you can still see where each piece belongs. The chip you choose is kept in the address as `?show=`, so it stays when you reload.

## People

Shows the cards owned by you and by each AI role. Your section, **Me**, is at the top, and finished work is folded away. Each AI role's section heading shows how that role's conversation is doing.

| Heading text | Meaning |
|---|---|
| Listening | The role's conversation is waiting. Do something on the screen, and it gets it right away |
| Working… | It's working on what it got |
| Not listening · 3 min ago | It stopped listening. Work in the meantime is queued and goes out when it listens again |
| No conversation | No conversation has listened as that role |
| 2 queued | Work that came for that role and that no conversation has picked up yet |
| Covered by AI | Another role's conversation is getting this role's work in its place |

A role with no conversation has **How to connect**, where you can copy the line to paste into a new conversation. [Roles and conversations](roles.md) has the details.

## Choosing a sprint

When the board has sprints, a sprint button appears at the front of the filter row on Board, Timeline and People. It shows the chosen sprint's name and dates. At first, the sprint that includes today is chosen. If no sprint includes today, **All** is chosen.

Click the button to open the list.

| Row | What it shows |
|---|---|
| Each sprint | Its name, dates and tasks (**3 open of 5**). The sprint that includes today is marked **Now**, and a sprint whose end date has passed is marked **Ended**. Sprints that start later are higher up |
| Not in a sprint | Tasks that aren't in any sprint, and how many |
| All | All tasks, not split by sprint |

**Add or edit sprints ›** at the bottom of the list takes you to the Sprints section of Board settings.

The sprint you choose is kept in the address as `?sprint=`. It stays when you reload, and it comes along when you switch screens with the view switcher at the top.

| Screen | With a sprint chosen |
|---|---|
| Board | Only that sprint's cards are shown, and the chips count only those cards. A card added with **+ Add a card** goes into the chosen sprint. With **All** chosen, it goes into the sprint that includes today (or into no sprint, if none does), and with **Not in a sprint** chosen, it's added without a sprint |
| Timeline | Only that sprint's tasks and the parents above them stay, and the sprint's dates show as a band across the date area. The chip filter applies on top |
| People | Each section holds only that sprint's cards. **Waiting on me** still shows everything |

Only tasks go into sprints. A task added with **Add task** on a ticket page also goes into the sprint that includes today. On a board with sprints, a task's ticket page has a **Sprint** field in its header, and what you choose there is saved right away. Adding and editing sprints is covered in [Settings](settings.md#sprints).

A board with no sprints shows no sprint button.

## Board settings

Open it with the gear button at the top. Here you change Language, Roles, Columns and finished work, Sprints, Ask first, and Notify and check, and you can see the settings for This computer. What you choose is saved right away. [Settings](settings.md) has the details.

## The two lines at the bottom

At the bottom of the four screens and the Board settings page are two lines. One tells you which folder on this computer holds the tickets as text files. The other is the copyright line.

## The demo board banner

The demo board has a **Demo board** banner at the top. It means that board's tickets, comments and roles are made up for the demo.

## Read next

To add roles and connect conversations, see [Roles and conversations](roles.md).
