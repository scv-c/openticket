# Text of the Getting started card

Used in SKILL.md §18.3. The title is always `Getting started with Open ticket`.

- Put the JSON below into `openticket set <id> --from -` and replace only `<role>` with that role's name
- Don't change any other text. Why: it shows on the screen as written, and other conversations recognize this card by its title and step text
- The first step is already done when you make the card (`"done": true`)
- A card made on a Korean board is the same guide card: its title is `Open ticket 처음 해 보기` and its steps are, in order, `보드를 열고 AI 연결하기` · `할 일을 말해 카드로 받기, 또는 할 일 칸의 '+ 카드 만들기'로 직접` (in-progress-project version `지금까지 한 일을 카드로 옮기기`, previous version `할 일을 말해 카드로 받기`) · `<역할>에게 일을 시키고 카드에 적히는 것 보기` · `카드에 댓글을 달아 <역할>에게 묻고 답 받기` · `카드를 누르고 대화창에서 '이거'라고 말하기` (`<역할>` is the role slot). Lead it the same way; don't use this text for a new card

## Empty-project version

```json
{"summary": "A walkthrough for your first time. Do the five steps and you're done, or remove it if you don't need it.",
 "overview": {
   "what": "Go back and forth between the board and the chat and try five ways to use Open ticket yourself",
   "why": "To see for yourself, once each, that what you do on the screen reaches the AI right away and what the AI does shows on the screen right away",
   "scope": "Just these five steps. If you don't need it, say 'Remove the guide card' in the chat"},
 "steps": [
   {"text": "Open the board and connect the AI", "done": true},
   {"text": "Say what needs doing and get it back as a card, or add one yourself with + Add a card in the To do column", "done": false},
   {"text": "Give <role> some work and watch what it writes on the card", "done": false},
   {"text": "Comment on a card to ask <role> something and get an answer", "done": false},
   {"text": "Click a card and say 'this' in the chat", "done": false}]}
```

## In-progress-project version

Change only the second step in the JSON above.

```json
{"text": "Move what we've done so far onto cards", "done": false}
```

## Previous version

A card whose second step in the empty-project version is the text below is also this guide card (a card made with the previous version). Don't use it when making a new card.

```json
{"text": "Say what needs doing and get it back as a card", "done": false}
```

## Filled example

| Board | The card's owner | Third step |
|---|---|---|
| Roles not split | `ai` | Give AI some work and watch what it writes on the card |
| The person adds "Design" and this conversation covers it | `design` | Give Design some work and watch what it writes on the card |
| The person adds Design and Dev and opens a new conversation for each role | This conversation's role (`ai`) | Give AI some work and watch what it writes on the card |
