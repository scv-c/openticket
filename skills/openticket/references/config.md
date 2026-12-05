# 설정: 출력 · 값 · 명령

SKILL.md 16장에서 내린 것이다. 언제 바꾸고 무엇을 스스로 바꾸지 않는지(바꾸는 때 · 스스로 바꾸지 않는 것 · 미리 보기)는 SKILL.md 16장을 따른다. 여기는 무엇을 어떻게 치는지와 출력이다.

## 차례

- 보기
- 끝난 일의 확인 방식과 먼저 묻기 넷
- 사람의 말과 명령
- 미리 보기의 출력
- 언어
- 칸 바꾸기
- 다른 대화 · 화면이 바꾼 설정

## 보기

```
$ openticket config
상태 칸: 할 일(todo, 시작 전) · 진행 중(doing, 하는 중) · 확인 필요(review, 사람 확인) · 끝남(done, 끝남)
끝난 일의 확인: notify(자동으로 끝내고 보고)
언어: ko(한국어)
먼저 묻기: cascadeDates ask · shrinkOutside ask · rejectReason ask · evidenceForReview ask
깨우기 지연: 3000ms(wake.debounceMs)
자동 점검: 기록 10건마다(check.everyEdits, 0이면 끔)
파일 하나의 한도: 1MB(content.maxBytes 1048576)
단계: 마일스톤(milestone) › epic › feature › task
```

- 상태 칸은 `이름(칸 번호, 종류)` 를 왼쪽부터. 명령에는 칸 번호나 종류 이름을 쓴다. 이름(`검수`)을 쓰면 `없는 상태` 로 거절된다
- 칸 번호와 종류는 `--json` 의 `data.statuses`(칸마다 `id` · `name` · `kind`)로 읽는다. 글의 종류(`시작 전` 등)는 사람이 읽는 말이다. 시연 보드면 `data.sample` 이 `true`(18장의 6)
- 나머지 줄은 `--json` 의 `data.lang`(보드의 언어), `data.notices`(먼저 묻기 넷과 끝난 일의 확인 `approveDone`), `data.wake.debounceMs`(사람의 손짓을 묶어 깨우기 전에 기다리는 밀리초, 2장), `data.check.everyEdits`(서버가 기록 몇 건마다 스스로 점검하나. `0` 이면 끔, 15장), `data.content.maxBytes`(그림 · 티켓 · 댓글 파일 하나의 한도 바이트, 9장), `data.levels`(단계의 번호 `id` 와 이름 `name`)로 읽는다

## 끝난 일의 확인 방식과 먼저 묻기 넷

- 끝난 일의 확인 방식(`notices.approveDone`): AI 가 일을 올리면(9장) 서버가 이대로 한다

| 값 | 올린 일 | 사람의 차례 |
|---|---|---|
| `ask` 사람이 승인 | 확인 필요에서 승인을 기다림 | 승인, 고르기, 답하기 |
| `notify` 자동으로 끝내고 보고 | 바로 끝남. 고르기 · 답하기가 남은 일은 머묾. 화면과 훅 글에 '새로 끝난 일' | 고르기, 답하기 |
| `off` 자동으로 끝내기만 | `notify` 와 같되 '새로 끝난 일'에 안 뜸(기록에만) | 고르기, 답하기 |

- 새 보드(`init`)는 `notify`, 시연 보드(`init --sample`)와 이 값이 없는 옛 보드는 `ask`
- 먼저 묻기 넷(`notices` 의 네 칸): 켠 것(`ask`)은 하기 전에 사람에게 먼저 묻고, 끈 것(`off`)은 묻지 않고 한다. 새 보드는 넷 다 `ask`

| 칸 | 켜 두면(`ask`) | 끄면(`off`) |
|---|---|---|
| `cascadeDates` | 날짜를 바꿔 상위 일의 기간도 바뀔 때 화면이 먼저 물음. 명령은 묻지 않고 함께 바뀐 것을 출력에 알림(8장) | 화면도 묻지 않음 |
| `shrinkOutside` | 상위를 줄여 하위가 기간 밖으로 나가면 `needs_confirm`(8장) | 묻지 않고 하위를 상위 기간 안으로 자름 |
| `rejectReason` | 사람이 되돌릴 때(반려 · 되돌리기) 이유 한 줄을 받음 | 이유 없이도 되돌림 |
| `evidenceForReview` | 확인한 것 · 못 한 것이 빈 일을 올리면 `needs_confirm`(9장) | 빈 채로도 올라감 |

## 사람의 말과 명령

설정은 사람이 이 대화에서 바꿔 달라고 할 때만 바꾼다(SKILL.md 16장의 '바꾸는 때').

| 사람의 말 | 명령 |
|---|---|
| "끝난 일은 자동으로 끝내 줘" | `openticket config --approve-done notify --as <역할>`(먼저 `--dry-run`, 아래 '미리 보기') |
| "끝난 일은 내가 승인할게" | `openticket config --approve-done ask --as <역할>` |
| "자동으로 끝내고 알리지는 마" | `openticket config --approve-done off --as <역할>`(사람의 승인에서 바꾸면 먼저 `--dry-run`) |
| "검수 칸 더해 줘", "할 일을 대기로 바꿔 줘", "보류 칸 빼 줘" | 칸 목록을 통째로 `openticket config --from - --as <역할>`(아래 '칸 바꾸기'. 칸을 빼면 먼저 `--dry-run`) |
| "영어로 바꿔 줘", "한국어로 바꿔 줘", "언어 바꿔" | `openticket config --lang en --as <역할>`(한국어는 `ko`, 아래 '언어') |
| "새 보드를 영어로 만들어 줘" | 보드가 없으면 `openticket init --lang en --json`(1장). 이미 있으면 `init` 은 언어를 바꾸지 않으니 `config --lang en` |
| "기다림을 늘려 줘", "손 멈추면 바로 알려 줘" | `openticket config --debounce-ms <밀리초> --as <역할>`(0~60000, 기본 3000. `0` 이면 바로) |
| "자동 점검 꺼 줘", "점검은 20건마다 해 줘" | `config --every-edits 0`(끔) · `config --every-edits 20`(0~1000, 기본 10). 꺼도 `openticket doctor` 는 된다(15장) |
| "파일 한도를 2MB 로 올려 줘" | `config --max-bytes 2097152`(바이트, 65536~10485760, 기본 1048576. 줄일 때는 먼저 `--dry-run`) |
| "되돌릴 때 이유 안 물어도 돼", "근거 없이 올려도 막지 마" | 위 먼저 묻기 표의 그 칸을 `off` 로: `config --reject-reason off` · `config --evidence-for-review off`(`--cascade-dates` · `--shrink-outside` 도 같은 꼴, 다시 켜기는 `ask`) |
| "마일스톤을 목표로 불러 줘" | 단계 이름: `data.levels` 를 읽어 이름만 바꾼 목록 전체를 `openticket config --from - --as <역할>` 에 `{"levels": […]}`(번호 · 차례 · 수는 그대로, 이름은 12자 안의 한 줄로 겹치지 않게) |
| "듣는 대화가 없을 때 명령으로 보내 줘" | 이 컴퓨터의 설정(보드 폴더의 `config.local.json`)이라 이 명령 · 화면으로 못 바꾼다(`모르는 칸: llmCommand`). 사람이 그 파일을 고치고 서버를 다시 띄워야 들어간다고 알린다. 보내기의 허락은 20장 |

- 옵션은 한 번에 여럿 붙여도 된다. 한 번에 다 쓰거나 아무것도 안 쓴다. 바꾸면 `설정 바꿈: 묻기 rejectReason ask → off, 깨우기 지연 3000ms → 10000ms` 처럼 바뀐 것마다 한 토막이 오고, 바뀐 것이 없으면 `바뀐 것 없음`
- 숫자를 말하지 않았으면("기다림을 늘려 줘") 얼마로 할지는 사람이 정하니 지금 값과 함께 하나를 제안해 한 줄로 묻는다: "지금은 3초예요. 10초로 늘릴까요?" 제안은 화면이 고르게 하는 값에서 한다: 기다림 0 · 1 · 3 · 10 · 30 · 60초, 점검 끔 · 5 · 10 · 20 · 50 · 100건마다, 한도 256KB · 512KB · 1MB · 2MB · 5MB · 10MB
- 틀리면 아무것도 안 바뀌고 `invalid_field` 와 까닭 한 줄이 온다(`--json` 은 `details.field` · `details.reason`). 예: `lang은 ko, en 가운데 하나`, `wake.debounceMs는 0~60000의 정수`, `notices.rejectReason은 ask, off 가운데 하나`. 그 까닭으로 사람에게 되묻는다

## 미리 보기의 출력

칸을 빼는 바꿈, 사람의 승인(`ask`)에서 자동(`notify` · `off`)으로 바꾸기, 한도 줄이기는 먼저 `--dry-run` 으로 친다(SKILL.md 16장의 '미리 보기').

```
$ openticket config --approve-done notify --dry-run --as plan
바꿀 것(아직 안 바꿈): 확인 방식 ask → notify
확인 필요에 있던 1장을 끝남으로, 새로 끝난 일로 알림: T-15
```

- 바꾼 뒤 끝난 것과 머문 것을 알린다(`물음이 남아 머묾 1장: T-12(고르기 T-12:decision, 답하기 T-12:c4)`)
- 한도를 줄이거나 점검을 켜면 곧 점검이 돌아 `board.checked` 로 깰 수 있다(15장). 미리 보기로 이미 알린 파일이면 다시 알리지 않는다

## 언어

**언어**: `--lang ko|en`. 고를 수 있는 것은 둘이다. 화면 · 명령 · 깨운 줄 · 훅 글 · 오류의 글이 그 언어로 바뀌고, 처음 이름 그대로인 칸 넷 · 마일스톤 · 나 · 옛 역할 넷(`plan` · `web` · `server` · `legal`)의 이름도 함께 바뀐다. 사람이 지은 이름과 티켓 · 댓글의 글은 그대로다. 가르는 열쇠(0장)도 그대로라 하던 대로 일한다. 카드를 옮기지 않으니 미리 보기 없이 바로 친다.

```
$ openticket config --lang en --as plan
Changed settings: language ko → en, columns
Columns: To do(todo, Not started) · Doing(doing, In progress) · Review(review, Human review) · Done(done, Done)
Also renamed 10 default names: To do · Doing · Review · Done · milestone · Me · Planner · Frontend · Backend · Legal
```

- 바꾼 뒤의 출력은 새 언어로 찍힌다(위). 사람에게는 이 대화의 언어로 알린다: "보드를 영어로 바꿨어요. 처음 이름 그대로였던 칸 넷과 마일스톤 · 나 · 역할 넷의 이름도 영어로 바뀌었어요."
- "언어 바꿔"처럼 언어를 말하지 않았으면 지금 언어(`data.lang`)가 아닌 쪽으로. 다른 언어("일본어로")면 치지 않고 묻는다: "고를 수 있는 언어는 한국어와 영어 둘이에요. 영어로 바꿀까요?"
- 사람에게 하는 말은 이 대화에서 사람이 쓰는 언어로 한다. 보드에 쓰는 글(티켓 · 댓글 · 요약)은 사람이 보드와 대화에 쓰던 언어를 따르고, 이미 쓴 글을 새 언어로 옮겨 쓰지 않는다. 사람이 다른 언어로 쓰라고 하면 그때부터. 까닭: 보드의 언어는 도구가 찍는 글의 언어이고, 티켓과 댓글은 사람이 읽고 쓰는 일의 내용이다

## 칸 바꾸기

**칸 바꾸기**: `openticket config --json` 의 `data.statuses` 를 읽고, 바꾼 목록 전체를 보낸다. 칸마다 `id`(영어 소문자 한 낱말, 겹치지 않게), `name`, `kind`. 차례가 곧 보드의 왼쪽부터다.

```
$ openticket config --from - --as plan <<'EOF'
{"statuses": [
  {"id": "todo", "name": "할 일", "kind": "todo"},
  {"id": "doing", "name": "진행 중", "kind": "doing"},
  {"id": "check", "name": "검수", "kind": "doing"},
  {"id": "review", "name": "확인 필요", "kind": "review"},
  {"id": "done", "name": "끝남", "kind": "done"}]}
EOF
설정 바꿈: 상태 칸
상태 칸: 할 일(todo, 시작 전) · 진행 중(doing, 하는 중) · 검수(check, 하는 중) · 확인 필요(review, 사람 확인) · 끝남(done, 끝남)
```

- 이름만 바꿀 때는 `id` 를 그대로 둔다. 까닭: 티켓 파일의 상태 값이 `id` 라서, 그대로 두면 티켓을 안 옮긴다
- 새 칸의 종류: 일하는 단계(검수, 보류)는 하는 중 `doing`, 사람이 보고 넘기는 칸은 사람 확인 `review`(한 칸뿐). 자리는 말이 없으면 같은 종류 칸의 뒤. 말로 갈리면 한 줄로 묻는다
- 칸 규칙: 3~7칸, 시작 전 · 하는 중 1칸 이상, 사람 확인 0~1칸, 끝남 1칸. 종류 이름과 같은 `id`(`done` 등)는 그 종류. 어기면 `invalid_field` 와 까닭 한 줄이 오고 아무것도 안 바뀐다. 그 까닭으로 사람에게 되묻는다
- 빼는 칸의 티켓은 같은 종류의 첫 칸으로 옮겨진다(`옮긴 티켓 1장: T-11 check → doing`). 다른 칸으로 보내려면, 또 같은 종류의 칸이 안 남으면 `"moves": {"<빼는 칸>": "<옮길 칸>"}` 를 함께 보낸다. 없으면 `빠지는 칸의 티켓을 옮길 곳이 없음` 으로 거절된다. 칸을 빼는 바꿈은 먼저 `--dry-run` 으로 옮길 티켓을 보여 준다(위 '미리 보기')
- 사람 확인 칸을 빼려면 확인 방식이 `notify` 나 `off` 여야 한다. 먼저 `--approve-done notify`(사람이 바라면 `off`)로 바꿔 그 칸의 일을 끝내거나 머물게 하고, 머문 일은 `"moves": {"review": "doing"}` 으로 보낸다
- 칸과 다른 설정은 한 번에 보내도 된다: `{"statuses": [...], "notices": {"approveDone": "ask"}}`. 같은 JSON 에 `lang` · `levels` · `notices`(먼저 묻기 넷과 `approveDone`) · `wake` · `check` · `content` 도 넣을 수 있고, 같은 칸을 옵션으로도 주면 옵션이 이긴다. `config.json` 은 손으로 고치지 않는다
- 종류 이름으로 쓴 명령은 칸이 바뀐 뒤에도 그대로 통한다

## 다른 대화 · 화면이 바꾼 설정

**다른 대화 · 화면이 바꾼 설정**: 설정 바꿈의 기록 `config.changed` 는 아무도 깨우지 않고, 듣는 대화 모두가 다음에 깰 때 맥락으로 받는다. 누가@어디서로 누가 바꿨는지 안다: `me@preview` · `me@browser` 는 사람이 화면에서, `<역할>@cli` 는 그 역할로 친 명령(대개 다른 대화)이다. 글은 찍는 때의 보드 언어로 온다.

```
openticket #9 config.changed - me@browser :: 나: 설정 바꿈: 묻기 rejectReason ask → off
openticket #12 config.changed - web@cli :: Frontend: Changed settings: language ko → en, columns 할 일 · 진행 중 · 확인 필요 · 끝남 → To do · Doing · Review · Done, …
```

- 맥락으로만 읽는다. 사람에게 다시 알리지 않고 되돌리지 않는다. 까닭: 바꾼 사람은 이미 알고, 바꾼 대화는 이미 알렸다
- 무엇이 바뀌었는지는 ` :: ` 뒤를 뜻으로 읽고, 가를 일이 있으면 지금 값을 `openticket config --json` 으로 본다
- 언어가 바뀌었으면: 그 뒤의 줄과 출력은 새 언어로 오지만 가르는 열쇠는 그대로다. 사람에게 하는 말과 보드에 쓰는 글의 언어는 위 '언어'와 같다
- 칸 · 단계 이름이 바뀌었으면: 명령은 종류 이름 · 칸 번호로 쓰니 그대로 통한다. 사람에게 칸을 말할 때는 새 이름으로
- 확인 방식 · 먼저 묻기가 바뀌었으면: 올리기(9장)와 날짜(8장)의 답이 달라질 뿐 하는 법은 같다. 자동으로 바꾸며 끝난 일(`-@server` 의 `ticket.approved`)은 다시 알리지 않는다(9장)
