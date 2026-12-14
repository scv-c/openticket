# Two ways to work

With Open ticket, you work in two places: the board on your screen and a Claude Code conversation. You can add a card yourself on the board, or tell the AI in the conversation and let it add one. Whichever way a card was made, you can do it yourself or hand it to the AI. The board gives you three ways to put the AI to work (handing a card over, moving a card to Doing, and asking in a comment), and the conversation gives you one. It's fine to mix the two.

| To | On the board | In the conversation |
|---|---|---|
| Add a card | **+ Add a card** at the end of the To do column | "Put the sign-up screen plan on a card" |
| Do the work yourself | Add the card with **Me** as the owner, and move it across the columns as you go | None |
| Give the AI work | Choose an AI role as the owner and click **Hand over**, move a card an AI role owns to Doing, or ask in a comment on the card | "Work on T-12" |
| Get answers | That card's comments, and **Waiting on me** at the top | The AI's reply in the chat |

## On the board: add a card, then do it or hand it over

1. Click **+ Add a card** at the bottom of the To do column.
2. Write what needs doing in one line.
3. Choose the owner. **Me** is chosen to begin with. With **Me**, the button reads **Add**; choose an AI role, and it reads **Hand over**.
4. Click **Hand over**, and the card is created along with a question comment to that role: "Please take this card on." If a conversation is listening as that role, it wakes up right away and starts the work, and when it's done, it replies to that comment.

When you choose an AI role, a line under the buttons tells you who gets the work and when. For example, **Handing over to an AI role · The chosen role gets it right away** means a listening conversation gets it at once. A line ending in **… has no conversation yet. It'll get this once you open one.** means the role gets it once a conversation starts listening as that role.

[Image] The add-card form, open (375px): the title field, the owner chips **Me** and **AI** (with the AI tag), the **Hand over** and **Cancel** buttons, and the line under them that says where the work goes

A card owned by **Me** is your own work. Drag it to Doing and then Done as you go. The AI hears about moves of your cards too, but when the meaning is clear, it stays quiet and doesn't take up the work.

## On the board: move a card to get it started

Drag a card owned by an AI role from To do to Doing, and that role's AI starts working on it. Before anything else, it leaves a line on the card saying it's starting. This is how you start an AI-owned card that's waiting in To do, such as one the AI planned out earlier. A card you handed over with **Hand over** starts right away without being moved. If a card has only a title and could mean more than one thing, the AI asks once on the card before it starts. On a board with renamed columns, moving a card from a Not started column to an In progress column means the same thing.

If you only change an existing card's owner to an AI role, the AI just takes note and doesn't start. To get it started, move the card to Doing or ask in a comment. Once a card exists, you can't change its owner on the screen. Tell the AI in the conversation, or use a command (`openticket set T-12 --owner ai`).

> **Good to know**
> Moving a card and handing one over carry no words of yours, so the AI can't tell whether you read everything written on the card. That's why, when a card's overview or steps contain shell commands, web addresses or files outside the project, the Open ticket skill has the AI show them to you as they are and ask once before acting on them. A bot without a chat window asks in a comment on the card instead. What you typed into the title of a card you just made on this screen is not asked about.

## On the board: ask on a card and get an answer

Hover over a card, and a comment button appears at its top right corner. A card that has comments always shows a comment pin there. Click the button or the pin to open the comments. Choose **Ask AI** (on a board with roles, the role's name, such as **Ask Design**), write your comment, and that AI wakes up right away and answers on the card. **Just a note** is for comments that don't need an answer. If the AI has asked you something, **Reply to AI** is chosen to begin with. If your question asks for some work, the AI does the work and then answers.

Everything the AI is waiting on you to decide or answer collects under **Waiting on me** at the top. Click it to answer or approve right there. Choices can be made there or on the ticket page.

## In the conversation

Tell Claude Code what needs doing, and the AI ties the work to a card. If there's already a card for it, the AI uses that one; if not, it makes a new card in the right place, moves it to Doing and starts. As it works, it fills in the steps and a summary, and when it gets stuck, it asks you in a comment on the card. Its replies in the chat include the ticket ID, for example "Noted on T-31 and started."

Questions and small talk don't get cards. Requests about the board itself, like moving a card or changing a date, are carried out without making a card.

Things you can say in the conversation:

| Say | What happens |
|---|---|
| "Open the openticket board and start listening" | Starts the server if it isn't running, opens the board and keeps listening |
| "Push this to Friday" | Moves the due date of the card you're looking at, and tells you which parents' dates stretched along with it |
| "Make a task for the error copy under T-10" | Adds a card under that parent |
| "What's waiting on me?" | Shows the choices, approvals and answers waiting for you |
| "Show me the board" | Draws the board inside the chat. Use it when there's no preview pane |
| "I'll approve finished work myself" | Work the AI finishes waits in Review for your approval |
| "Set up next week as a sprint" | Adds a sprint for next week's dates |

If a change would also shorten other cards' dates, the AI asks first, for example: "Moving T-10's due date to 12-08 also cuts its task T-13 from 12-10 to 12-08. Go ahead?"

## Pointing with "this"

Click a card once on the board, and it becomes the card you're looking at. Then say "Make this due Friday" in the chat, with no ticket ID, and the AI takes it to mean that card. If you clicked it more than 10 minutes ago, or what you said doesn't fit that card, the AI checks first: "Do you mean T-12 Login screen design?"

## When the AI finishes

When the AI finishes a piece of work, it hands the card in with its evidence: what it verified and what it couldn't verify. On a new board, the card goes straight to Done and shows up under **Recently finished** at the top. If the card still has something for you to choose or answer, it waits in Review with a **Waiting for a choice** or **Waiting for an answer** tag.

To look over each piece of finished work yourself, set **When the AI finishes work** to **Ask me to approve**. Work the AI finishes then waits in Review and comes to **Waiting on me** for your approval. [Settings](settings.md) shows how to change this.

If you're not happy with the result, send it back. Move a card in Review back to Doing, or send a finished card back with a reason, and the reason goes to the AI that owns it. The AI fixes the work and hands it in again.

When the work could go more than one way, the AI doesn't pick. It raises a **Decision needed** instead, with what each option is, its risk and a recommendation. A person makes the choice.

## What reaches the AI, and when

| What you did (on the screen, or with a command in your own terminal) | When it reaches the AI |
|---|---|
| Comments (questions, notes, replies), choosing on a decision, approving, sending back | Right away |
| Adding a card, moving it to another column, changing its owner or dates, editing fields like the title, attaching images, archiving | All together, once you've paused for 3 seconds. Move five cards in a row, and a listening conversation wakes up once |
| Only reordering cards within a column, changing board settings | Wakes no one. The AI sees it along with whatever wakes it next |
| Only clicking a card | Not recorded. The AI only knows which card you're looking at |

Who gets what, and what happens when there's no conversation to get it, is covered in [Roles and conversations](roles.md). To change the 3 seconds, use **Wait before telling the AI** in [Settings](settings.md).

## Using it without AI

The board works without any AI. Adding cards, moving them, setting dates and commenting all work on the screen. What you do in the meantime is queued for the AI role, and once a conversation listens as that role, it gets all of it at once. The AI then handles it as usual: it answers questions in comments and starts the AI-owned cards you moved to Doing.

## Read next

For the marks and places on the screen, see [Board tour](board-tour.md). For splitting the work into roles and running several conversations, see [Roles and conversations](roles.md).
