# 처음 해 보기 카드의 글

SKILL.md 18장의 3 에서 쓴다. 제목은 늘 `Open ticket 처음 해 보기`.

- 아래 JSON 을 `openticket set <id> --from -` 에 넣고 `<역할>` 만 그 역할의 이름으로 바꾼다. 이름 뒤의 조사는 늘 '에게'라 이름의 받침과 상관없다
- 다른 글은 고치지 않는다. 까닭: 화면에 그대로 보이는 글이고, 다른 대화도 제목과 단계의 글로 이 카드를 알아본다
- 첫 단계는 만들 때 이미 끝난 것으로 둔다(`"done": true`)
- 영어 보드에서 만든 카드도 같은 안내 카드다: 제목은 `Getting started with Open ticket`, 단계는 차례대로 `Open the board and connect the AI` · `Say what needs doing and get it back as a card, or add one yourself with + Add a card in the To do column`(진행 중인 프로젝트 판 `Move what we've done so far onto cards`, 앞 판 `Say what needs doing and get it back as a card`) · `Give <role> some work and watch what it writes on the card` · `Comment on a card to ask <role> something and get an answer` · `Click a card and say 'this' in the chat`(`<role>` 이 역할 자리). 이끄는 법은 같고, 새 카드에는 이 글을 쓰지 않는다

## 빈 프로젝트 판

```json
{"summary": "처음 쓸 때 해 보는 안내예요. 다섯 단계를 해 보면 끝나고, 필요 없으면 빼도 돼요.",
 "overview": {
   "what": "보드와 대화창을 오가며 Open ticket의 쓰임 다섯 가지를 직접 해 봐요",
   "why": "화면에서 한 일이 AI에게 바로 닿고, AI가 한 일이 화면에 바로 보이는 것을 한 번씩 겪어 보려고요",
   "scope": "다섯 단계까지예요. 필요 없으면 대화창에 '안내 카드 빼 줘'라고 하세요"},
 "steps": [
   {"text": "보드를 열고 AI 연결하기", "done": true},
   {"text": "할 일을 말해 카드로 받기, 또는 할 일 칸의 '+ 카드 만들기'로 직접", "done": false},
   {"text": "<역할>에게 일을 시키고 카드에 적히는 것 보기", "done": false},
   {"text": "카드에 댓글을 달아 <역할>에게 묻고 답 받기", "done": false},
   {"text": "카드를 누르고 대화창에서 '이거'라고 말하기", "done": false}]}
```

## 진행 중인 프로젝트 판

위 JSON 에서 둘째 단계만 바꾼다.

```json
{"text": "지금까지 한 일을 카드로 옮기기", "done": false}
```

## 앞 판

빈 프로젝트 판에서 둘째 단계만 아래 글인 카드도 같은 안내 카드다(앞 판으로 만든 카드). 새로 만들 때는 쓰지 않는다.

```json
{"text": "할 일을 말해 카드로 받기", "done": false}
```

## 채운 예

| 보드 | 카드의 담당 | 셋째 단계 |
|---|---|---|
| 역할을 나누지 않음 | `ai` | AI에게 일을 시키고 카드에 적히는 것 보기 |
| 사람이 '디자인'을 더하고 이 대화가 대신 받음 | `design` | 디자인에게 일을 시키고 카드에 적히는 것 보기 |
| 사람이 디자인 · 개발을 더하고 역할마다 새 대화를 엶 | 이 대화의 역할(`ai`) | AI에게 일을 시키고 카드에 적히는 것 보기 |
