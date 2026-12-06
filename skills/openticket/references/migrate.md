# 이미 진행 중인 프로젝트를 보드로 옮기기

`init` 을 마친 프로젝트에 이미 문서나 git 이력이 있으면, 지금까지 한 일과 지금 하는 일을 티켓으로 옮겨 보드를 바로 쓰게 한다. 도구는 재료를 모으고(`survey`) 초안을 한 번에 넣을(`import`) 뿐이다. 무엇이 한 덩어리의 일인지 읽어 내는 것은 이 세션이 한다.

## 1. 재료 읽기: survey

```
openticket survey                                # 기본 400줄
openticket survey --since 2026-09-01 --max 300   # 이 날부터의 이력만, 300줄 안
```

- 읽기만 한다. 코드 파일의 내용은 읽지 않고, 어떤 파일도 쓰지 않는다
- 담기는 것: 맨 위 폴더마다 파일 수와 많은 확장자, 문서(README · `*.md`)의 제목과 할 일로 보이는 줄, git 커밋(최근 30개는 날짜 · 고친 파일 수 · 가장 많이 고친 폴더 · 제목, 그보다 앞선 것은 주마다 폴더별로), 안 합친 브랜치, 꼬리표, 커밋 안 한 변경, 다른 탐색 도구가 남긴 폴더(코드 그래프 · 색인)
- 길면 덜 아쉬운 것부터 줄이고 맨 끝에 `줄인 것` 한 줄이 붙는다. 더 보고 싶은 때만 `--since` 로 좁혀 다시 친다

## 2. 초안 짜기: 이력을 바탕으로 추론

- 파일을 하나하나 뒤지지 않는다. 커밋 제목, 고친 폴더, 날짜로 일의 덩어리를 읽는다. 이력만으로 뜻이 안 잡히는 곳만 그 파일이나 `git show <커밋>` 을 더 본다. 다른 탐색 도구의 폴더가 있으면 그 정리를 먼저 본다
- **끝난 일**(`done`): 이력의 묶음에서 굵게. 같은 기능을 고친 커밋 여럿을 feature 한 장으로, 큰 묶음은 epic 한 장으로. `start` 는 첫 커밋, `due` 와 `doneAt` 은 마지막 커밋의 날짜
- **하는 중**(`doing`): 최근 커밋, 커밋 안 한 변경, 안 합친 브랜치에서. 브랜치 하나는 보통 task 하나나 feature 하나. 무엇이 남았는지 `summary` 한 줄
- **할 일**(`todo`): 문서의 할 일 · 계획 · 로드맵 아래 목록과 `- [ ]`. `- [x]` 는 끝난 일의 근거로만 쓴다
- 커밋 하나를 티켓 하나로 옮기지 않는다. 까닭: 지나간 일은 큰 덩어리 몇 장이면 충분하고, 잘게 옮기면 보드가 지난 일로 덮여 지금 할 일이 안 보인다
- 나누기는 얕게 시작한다. 마일스톤 › epic › feature › task 가운데 필요한 만큼만: 지난 일은 feature 까지, 지금 하는 일과 할 일만 task 까지
- 담당(`owner`)은 사람이 정해 준 역할이나 이력에서 분명한 것만. 모르면 비운다

## 3. 초안의 모양

```
[{ref, level, title, parent, status, owner, start, due, summary, steps, overview, doneAt}]
```

- `ref`: 초안끼리 겹치지 않는 이름. 티켓 번호 모양(`T-3`)은 안 됨
- `parent`: 앞줄 초안의 `ref`, 또는 보드에 이미 있는 번호. 상위가 하위보다 앞줄에 와야 한다
- `status`: 종류 이름 `todo` · `doing` · `review` · `done`(그 종류의 첫 칸) 또는 칸 번호. 없으면 첫 시작 전 칸. 칸 이름이 다른 보드여도 종류 이름은 통한다(`review` 는 사람 확인 칸이 있는 보드만)
- 끝남 종류면 `doneAt` 이 끝난 때: 날짜나 시각이고, 없으면 마감, 그것도 없으면 지금. 들여온 끝난 일은 승인을 거치지 않고, 새로 끝난 일로 알리지도 않는다
- `title` 은 한 가지 일을 짧게([commands.md](commands.md) 의 '티켓의 글'), `summary` 는 한 줄, `steps` 는 `[{text, done}]`, `overview` 는 `{what, why, scope}`
- 단계 차례, task 아래 금지, 날짜 규칙은 `new` · `set` 과 같다([rules.md](rules.md)). 한 장이라도 틀리면 아무것도 만들지 않고 어느 초안이 왜 틀렸는지 낸다
- 기록에는 장마다 `ticket.created` 가 `imported` 로 남고, 듣는 세션이 있어도 아무도 깨우지 않는다

예: survey 에 상품 목록 · 로그인 커밋, 커밋 안 한 `web/cart.js`, 안 합친 `payment` 브랜치, 문서의 `- [ ] 환불 처리` 가 보였을 때

```json
[
  {"ref": "v1", "level": "milestone", "title": "첫 판 공개", "status": "doing"},
  {"ref": "shop", "level": "epic", "title": "사고팔기 기본", "parent": "v1", "status": "doing"},
  {"ref": "list", "level": "feature", "title": "상품 목록", "parent": "shop", "status": "done", "start": "2026-10-05", "due": "2026-10-07", "summary": "목록 화면과 API 끝남"},
  {"ref": "login", "level": "feature", "title": "로그인", "parent": "shop", "status": "done", "start": "2026-10-14", "due": "2026-10-15"},
  {"ref": "cart-qty", "level": "task", "title": "장바구니 수량 바꾸기", "parent": "shop", "status": "doing", "summary": "web/cart.js 를 고치는 중"},
  {"ref": "pay", "level": "feature", "title": "결제", "parent": "shop", "status": "doing", "start": "2026-11-10"},
  {"ref": "pay-screen", "level": "task", "title": "결제 화면", "parent": "pay", "status": "doing", "summary": "payment 브랜치에서 시작함"},
  {"ref": "refund", "level": "task", "title": "환불 처리", "parent": "pay"}
]
```

## 4. 사람의 확인 → 들여오기

1. `openticket import --from - --dry-run --as <역할>` 로 나무를 만든다. 쓰지 않고, 번호는 지금 보드로 셈한 예상이다
2. 그 나무를 사람에게 보여 준다. 무엇을 끝난 일로, 무엇을 하는 중과 할 일로 봤는지 한두 줄을 붙이고 "이대로 넣을까요?"라고 묻는다
3. 고치라는 말이 있으면 초안을 고쳐 1번부터. 좋다고 하면 같은 초안으로 `openticket import --from - --as <역할>`
4. 출력의 `ref → 번호` 와 함께 바뀐 기존 티켓을 사람에게 알린다. 그 뒤의 일은 SKILL.md 13장(일 하나의 한살이)대로

```
$ openticket import --from drafts.json --dry-run --as plan
들여올 것 8장, 아직 안 만듦: 마일스톤 1 · epic 1 · feature 3 · task 3
- M-1 milestone 첫 판 공개 · 진행 중 · 2026-10-05 ~ 2026-10-15 · ref v1
  - T-1 epic 사고팔기 기본 · 진행 중 · 2026-10-05 ~ 2026-10-15 · ref shop
    - T-2 feature 상품 목록 · 끝남 · 2026-10-05 ~ 2026-10-07 · ref list
    …
$ openticket import --from drafts.json --as plan
들여옴 8장 · 기록에 imported 로 남고 아무도 깨우지 않음
v1 → M-1
shop → T-1
…
```

- 사람의 확인 없이 들여오지 않는다
- 이미 티켓이 있는 보드에 더할 때는 먼저 `openticket list` 로 겹치는 것을 빼고, 기존 티켓 아래에 달 것은 `parent` 에 그 번호를 쓴다
