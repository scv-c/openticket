# openticket 데이터 규격 (판 2)
[English](en/data-spec.md) · **한국어**

보드 폴더 하나, 이름은 영어 한 낱말, 오가는 것은 JSON 한 모양.

- 판 번호와 판마다 바뀐 것은 Ⅶ
- 고치는 차례: 이 문서 → 시험 → 코드(Ⅶ)

## Ⅰ. 맨 앞 한 장
- 보드가 내 프로젝트 안 어디에, 어떤 이름으로 파일을 두는지 정함
- 화면, AI, 보드 프로그램(서버: 내 컴퓨터에서 보드를 띄우고 일을 차례로 쌓는 작은 프로그램)이 주고받는 글의 모양을 정함
- 화면 만드는 사람과 서버 만드는 사람이 이 문서만 보고 따로 만들어도 맞물리게 하는 것이 목적
```
내 프로젝트/
└─ openticket/              보드 폴더 하나에 다 모임
   ├─ config.json           보드 설정: 단계 이름, 상태 칸, 참여자, 중요한 알림을 물을지, 끝난 일의 확인 방식, 스프린트
   ├─ config.local.json     이 컴퓨터에서만 쓰는 설정: 기본으로 받을 AI 대화 (git 에 안 올림)
   ├─ events.jsonl          기록: 누가 언제 무엇을 했나, 한 줄에 한 건
   ├─ tickets/
   │  ├─ M-1.md             마일스톤 "1차 공개"
   │  ├─ T-12.md            티켓 한 장 = 글 파일 하나
   │  └─ T-12.comments.md   그 티켓의 댓글
   ├─ images/T-12/1.webp    그림은 티켓 번호 폴더 아래 차례 번호로
   └─ run/                  켜져 있는 동안만 쓰는 메모: 누가 무엇을 보는지, 어느 AI 가 듣는지 (git 에 안 올림)
```
- 보드 폴더는 숨기지 않음(`.openticket/` 이 아님): 파인더나 편집기에서 바로 보여 티켓 파일을 열어 읽기 쉽게
- git(바뀐 기록을 남기는 도구)에 올리는 것: 설정, 티켓, 댓글, 그림, 기록. 올리지 않는 것: `run/`, `config.local.json`
- 상위 티켓과 하위 티켓은 폴더로 나누지 않음. 티켓 안의 "상위" 칸으로 이음

이름 규칙:
1. 티켓 번호: 마일스톤은 `M-1`, 나머지는 `T-12` 처럼 셈. 쓴 번호는 다시 안 씀. 단계를 바꿔도(feature → task) 번호가 안 바뀜
2. 파일 이름은 번호 그대로(`T-12.md`). 제목이나 상위를 바꿔도 파일 이름과 그림 경로는 안 바뀜
3. 날짜는 `2026-12-05`, 시각은 `2026-12-03T11:02:10+09:00`(지역 시각에 시차까지)
4. 파일 안의 칸 이름, 명령, 주소는 영어 낱말 하나씩으로 맞춤. 화면에는 한국어로 보임
5. 참여자: 사람은 `me`, AI 역할은 `ai`, `plan`, `design` 처럼 영어 소문자 2~16자 한 낱말. `me` `todo` `doing` `review` `done` `llm` `api` `all` 은 못 씀. 새 보드는 나 + AI(`ai`)

## Ⅱ. 폴더와 파일 구조
### 1. 보드 폴더 (`<프로젝트>/openticket/`, 모양은 Ⅰ의 그림)
- `tickets/` · `images/` 가 없는 보드(빈 폴더는 git 이 안 실음)는 티켓 · 그림 없이 읽고, 쓸 때(서버가 뜰 때도) 그 폴더를 만듦. `run/` 이 없는 보드(git 에 안 실림)는 잠금을 쥘 때 만듦(링크거나 폴더가 아닌 것이면 만들지 않고 `broken_file`). 보드가 아닌 폴더(`config.json` 이 없음)는 잠금도 그 폴더의 것도 건드리지 않고 `not_found`(읽는 명령 · 쓰는 명령 모두)
- `run/` 안: `server.json`(떠 있는 서버의 pid, 포트, 서버가 뜰 때 만든 표 `token`), `write.lock`(쓰는 곳 하나. 글은 `<pid> <표시>`), `pointer.json`, `listeners.json`, `cursors.json`, `read.json`, `seen.json`, `received.json`, `origin.jsonl`(들어온 길의 표시)(Ⅳ-5)
- `init` 이 보드 폴더 안 `.gitignore` 에 `run/` 과 `config.local.json` 을 적음. 프로젝트 맨 위 `.gitignore` 는 안 건드림. 도구는 git 을 부르지 않고 커밋은 사람이 함
- 쓰기는 늘 한 곳: 서버가 떠 있으면 서버가 `write.lock` 을 쥐고 혼자 씀, 꺼져 있으면 명령이 잠깐 쥐고 씀(Ⅴ-5). 서버가 꺼져 있으면 읽는 명령 · 훅 글도 같은 잠금을 잠깐 쥐고 읽음(반쯤 쓴 판을 읽지 않게. 짧게 기다려도 못 쥐면 잠금 없이, Ⅴ-5). 파일은 같은 폴더의 임시 파일에 쓴 뒤 이름을 바꿈(끊겨도 반쪽 파일 없음). `events.jsonl` 과 댓글 파일은 덧붙이기만
- `tickets/` 를 사람이나 AI 가 직접 고치면 서버가 폴더 감시로 알아채고 다시 읽음. 모양이 틀리면 마지막 성한 판을 쓰고 화면에 오류(같은 깨짐은 한 번만 알림)
  - 서버는 감시가 듣기 시작한 것을 본 뒤에 뜸: `tickets/` 에는 빈 폴더 `.openticket-watch` 를 잠깐 만들고 지우고, 보드 폴더에는 `run/` 의 시각만 고쳐 그 알림이 오면 듣는 중(2초 안에 안 오면 그냥 뜸). 보드 폴더 안에는 아무것도 만들거나 지우지 않음(리눅스는 막 만들거나 복사한 보드 폴더 안이 바뀌면 들어온 길의 열쇠가 달라질 수 있음, Ⅳ-5). 그때 `tickets/` 와 `config.json` 을 한 번 훑어, 보드를 읽은 뒤 감시가 듣기 전에 고친 것(새로 생기거나 지운 파일도)도 받음. 뜬 뒤의 손 고침은 놓치지 않음
- `config.json` 도 같음: 직접 고치면 다시 읽고 설정 검사(Ⅵ-3, 맡기기 · 넘김 포함). 틀리면 마지막 성한 판을 쓰고 화면에 오류, 맞으면 화면 줄에 `config` 와 기록 `file.changed {path: "config.json"}`. 다시 읽기만 함: 설정에서 빠진 칸의 티켓을 옮기거나 사람 확인 칸의 일을 끝내지 않음(빠진 칸의 티켓은 점검이 짚고, 옮기고 끝내는 것은 명령 `config`)
- 기록을 git 에 넣는 까닭: 누가 언제 무엇을 했나는 다시 볼 가치가 있음. 카드 누르기는 기록에 안 넣고 `pointer.json` 만 바꿔 소음을 막음
- 보드 폴더 안의 심볼릭 링크는 따라가지 않음: 읽기 · 쓰기 · 덧붙이기 · 지우기 전에 그 자리가 링크가 아니고, 링크를 다 풀어도 보드 폴더 안인지 봄(남이 건넨 보드 폴더로 폴더 밖을 읽거나 쓰지 않게). 보드 폴더 자체는 링크여도 됨(다만 `init` 이 새로 만들 때는 링크를 다 풀어도 프로젝트 안이어야 함, Ⅴ-2)
  - 링크인 티켓 · 댓글 파일은 깨진 파일, 링크인 그림은 없는 그림(`not_found`), 링크인 그림 폴더에는 그림을 안 씀. 설정 · 기록 파일이 링크면 보드를 읽지 않음. 모두 `broken_file` 이고 점검이 짚음
  - 풀리지 않는 링크(끊긴 링크)도 같음: `tickets` 가 끊긴 링크면 보드를 읽지 않고(서버도 안 뜸, `run` 이 끊긴 링크거나 폴더가 아닌 것이어도 같음), 쓸 자리로 가는 길에 끊긴 링크가 있으면(끊긴 그림 폴더 등) 아무것도 안 씀. 둘 다 `broken_file`(`심볼릭 링크라 따라가지 않음(보드 폴더 밖을 가리킬 수 있음): tickets`)
  - 설정(`config.json` · `config.local.json`)과 `run/` 의 JSON 은 보통 파일만 읽음: 폴더 · 이름 붙은 파이프 같은 것이면 읽지 않고 `broken_file`. 보드를 찾은 명령은 언어를 고르려고 설정부터 읽는데, 못 읽으면 처음 언어(`ko`)로 이어 감(쓰는 법 등은 그대로 찍힘)

### 2. 이 저장소(도구 자체)의 소스: 층마다 맡는 것 | 모르는 것
```
src/core/     규칙: 날짜, 단계, 상태, 알림 판단, 요청 셈, 이벤트 봉투, 받는 곳 고르기 | 모름: 파일, HTTP, 명령줄(시각도 인자로 받음)
src/store/    저장: 폴더 배치, 티켓과 댓글 파일 문법, 원자적 쓰기, 기록 덧붙이기, 잠금 | 모름: 규칙의 뜻
src/server/   전달(HTTP): 주소, 화면 실시간 줄(SSE), 기다리기, 대기자 목록 | 모름: 파일 문법(store 를 거침)
src/cli/      전달(명령줄): 인자, 출력 모양, 그릴 재료, 서버 찾기, 서버가 없을 때 직접 쓰기 | 모름: 파일 문법
src/i18n.js · src/i18n/   글: 언어마다 한 파일(<언어>.js 의 글과 조사 같은 규칙), 글 찾기 t(열쇠, 값, 언어), 보드의 언어 langOf | 모름: 파일, HTTP, 명령줄
web/          화면: 빌드 없는 정적 파일(index, detail, gantt, people 의 html 과 app.js, style.css) | 아는 것은 주소와 JSON 뿐
skills/openticket/   AI 용 안내(SKILL.md, references/, evals/). 한국어판이 원본, 영어판은 en/ 에 같은 짜임. init 이 보드 언어의 판 하나를 evals/ 를 빼고(한국어판은 en/ 도) 프로젝트의 .claude/skills/openticket/ 로 복사 | 아는 것은 명령 이름과 출력뿐
test/         node:test. 소스와 같은 이름 + .test.js. 소스 파일은 kebab-case .js, 함수 camelCase, 상수 UPPER_SNAKE
package.json  bin.openticket → src/cli/main.js, "type": "module", engines.node ">=24", 의존성 0개가 목표
```
- 의존 방향: server · cli → core · store. core 는 아무것도 안 부르는 순수 함수: (지금 보드, 요청, 시각) → (바뀔 티켓들, 이벤트, 확인 필요). 쓰지 않을 층(서비스 클래스, 저장소 인터페이스, 의존성 주입)은 만들지 않고 필요해질 때 나눔

## Ⅲ. 이름 규칙
| 대상 | 규칙 | 예 |
|---|---|---|
| 티켓 번호 | `M-<n>`(마일스톤)과 `T-<n>`(나머지)를 따로 셈. 새 번호 = 파일과 기록에 나온 가장 큰 수 + 1 | M-1, T-12 |
| 그림 · 댓글 번호 | 티켓마다 1부터. 그림은 webp 로 둠(옛 png, jpg, gif 는 읽기만) | images/T-12/3.webp |
| 칸 이름 · 알림 종류 | camelCase 영어. 파일, JSON, 설정 모두 같은 낱말 | createdAt, cascadeDates |
| 정해진 값 | 소문자 영어 한 낱말. 한국어 이름은 설정(단계, 상태 칸)에만 | 상태 칸의 종류 todo, doing, review, done |
| 날짜 · 시각 | `YYYY-MM-DD` · ISO 8601 지역 시각 + 시차, 초까지(파일을 연 사람의 벽시계와 같게. 순서는 `seq` 가 정함) | 2026-12-03T11:02:10+09:00 |
| 이벤트 종류 · 오류 코드 | `<대상>.<과거분사>` · snake_case | ticket.moved, needs_confirm |
| 명령 | `openticket <동사>`, 옵션은 `--kebab-case` | openticket move T-12 doing |
| 주소 · 머리글 | `/api/<복수 명사>/<번호>/<하위>` · `X-Openticket-<Name>` | /api/tickets/T-12/comments |
| 참여자 · 세션 | 사람 `me`(이번 판은 1명), AI 역할은 영어 소문자 2~16자(못 쓰는 번호 여덟은 Ⅰ의 5), 새 보드는 `ai`. 정한 번호는 안 바꿈(빼고 더함) · 세션은 `CLAUDE_CODE_SESSION_ID` 그대로 | ai, plan, design |
| 역할 정의 이름 | 쓰는 사람의 에이전트 · 스킬 이름 그대로. 영어 소문자 · 숫자를 `-` 로 이음, 플러그인 스킬은 `플러그인:이름`(`:` 하나까지), 1~64자. 경로 · 점 · 빈칸 · 대문자는 못 씀(`^[a-z0-9]+(-[a-z0-9]+)*(:[a-z0-9]+(-[a-z0-9]+)*)?$`) | researcher-agent, plugin:skill-name |

## Ⅳ. 데이터 규격
### 1. 설정
```json
{ "spec": 1,
  "levels": [{ "id": "milestone", "name": "마일스톤" }, { "id": "epic", "name": "epic" },
             { "id": "feature", "name": "feature" }, { "id": "task", "name": "task" }],
  "statuses": [{ "id": "todo", "name": "할 일", "kind": "todo" }, { "id": "doing", "name": "진행 중", "kind": "doing" },
               { "id": "review", "name": "확인 필요", "kind": "review" }, { "id": "done", "name": "끝남", "kind": "done" }],
  "people": [{ "id": "me", "name": "나", "kind": "human" }, { "id": "ai", "name": "AI", "kind": "ai", "color": "role-1" }],
  "notices": { "cascadeDates": "ask", "shrinkOutside": "ask", "rejectReason": "ask", "evidenceForReview": "ask", "approveDone": "notify" },
  "wake": { "debounceMs": 3000 },
  "check": { "everyEdits": 10 },
  "content": { "maxBytes": 1048576 },
  "sprints": [{ "id": "s1", "name": "1주차", "start": "2026-11-27", "due": "2026-12-03" }, { "id": "s2", "name": "2주차", "start": "2026-12-04", "due": "2026-12-10" }] }
```
- `levels[]`: 위에서 아래 차례. 첫째 `milestone`, 끝 `task`, 4~7개(마일스톤 1 + 기본 3 + 더하기 3). `name` 은 화면 글
  - 명령 `config --from` · 화면(보드 설정)은 이름만 바꿈: 번호 · 차례 · 수는 그대로, 이름은 앞뒤 빈칸을 뺀 1~12자 한 줄(역할 이름과 같은 셈), 단계끼리 겹치지 않음. 안 보이는 글자 · 조절 글자 · 방향 글자 · 줄 나눔 글자(역할의 `about` 에 못 쓰는 글자와 같은 목록)가 든 이름은 안 받음(그런 글자만으로 된 이름은 빈 이름)
- `statuses[]`: 상태 칸. 보드의 왼쪽부터. `id` 는 티켓의 `status` 값(영어 소문자 한 낱말, 겹치지 않음), `name` 은 화면 글, `kind` 는 규칙이 알아보는 종류
  - 종류 넷: `todo` 시작 전, `doing` 하는 중, `review` 사람 확인, `done` 끝남. 규칙은 칸 번호나 이름이 아니라 종류를 봄(Ⅵ-3)
  - 3~7개. 시작 전 · 하는 중 1개 이상, 사람 확인 0~1개, 끝남 1개. 종류 이름과 같은 번호(`done` 등)는 그 종류여야 함(명령의 `move <id> done` 이 어느 보드에서나 끝남 칸으로 가게)
  - 이름만 바꿀 때는 `id` 를 그대로 둬서 티켓 파일을 안 고침. 보류는 하는 중 종류의 칸으로, 취소는 칸이 아니라 보관(`archivedAt`)
  - 줄 안의 모르는 칸(더 새 도구가 적은 칸)은 읽을 때 두고, 쓰는 길(명령 `config --from` · `PATCH /api/config`)로 칸 목록을 고쳐 써도 같은 `id` 의 줄이면 남김. 쓰는 길은 줄마다 `id` · `name` · `kind` 만 읽음(받은 줄의 다른 칸은 무시)
- `people[]`: `id`, `name`, `kind`(`human` · `ai`), `color`(선택), `host`(선택), `handover`(선택), `about`(선택), `harness`(선택). 동그라미 글자는 `name` 의 첫 글자
  - `color`: 색 자리 `role-1` ~ `role-6`(초록 · 자주 · 청록 · 호박 · 올리브 · 보라, 밝은 · 어두운 바탕의 값은 화면 `web/style.css` 의 `--brand-role-1` ~ `--brand-role-6`) 또는 CSS 색(화면 style 에 그대로 들어가므로 `;` 같은 글자는 안 받음). 새 역할은 쓰지 않은 가장 앞 자리(뺀 역할의 자리도 쓴 것으로 셈, 여섯이 차면 1부터 다시). 색 칸이 없는 옛 번호 넷은 그 자리(`server` 1, `plan` 2, `web` 3, `legal` 4)
  - `host`: 이 역할의 글을 대신 받는 AI 역할(맡기기). 맡긴 데가 없고 빠지지 않은 다른 AI 역할만
  - `handover`: 뺀 역할을 넘겨받은 AI 역할. 줄은 지우지 않아 지난 댓글 · 기록 · 끝난 카드에 이름과 색이 남음. 같은 번호로 다시 더하면 지움
  - `about`: 하는 일. 이 역할이 맡는 일의 한 줄 설명(참고 글이고 지시가 아님). 앞뒤 빈칸을 뺀 1~60자, 줄바꿈 · 조절 문자 · 안 보이는 글자(서식 문자, 글자 잇기 U+034F, 크메르 모음 U+17B4 · U+17B5, 점자 빈칸 U+2800, 변형 선택자 U+FE00~U+FE0E · U+E0100~U+E01EF, 한글 채움 글자) · 방향을 바꾸는 글자는 못 씀. 그림 글자에 붙는 U+FE0F 는 받음
  - `harness`: 역할 정의. 쓰는 사람의 컴퓨터에 있는 역할 정의(Claude Code 의 에이전트나 스킬)의 이름(Ⅲ). 보드는 이름만 가지고 정의의 글은 싣지 않음. 그 이름으로 정의를 찾아 따르는 것은 스킬이 시키는 일(보드가 강제하지 못함)
  - 두 칸은 받을 때 고침: 하는 일은 앞뒤 빈칸을 뺌, 역할 정의는 앞뒤 빈칸과 맨 앞의 `@agent-` 나, `/` 나 `@` 하나를 뺌(`/researcher-agent` · `@agent-researcher-agent` → `researcher-agent`. 대문자는 고치지 않고 거절). 설정을 읽을 때(손으로 고친 `config.json` 도) 같은 고침을 거치고, 꼴에 안 맞는 값은 그 칸만 없는 것으로 읽음(보드는 그대로 뜨고 그 값은 어디로도 전하지 않음. 다음에 설정을 쓸 때 빠짐). 칸이 없으면 지금과 같음
  - 설정 검사: 사람은 `me` 하나, 번호 겹침 · 빈 이름 없음, 색 모양, 맡기기 · 넘김의 상대, 빠지지 않은 AI 역할 하나 이상. 번호 · 이름의 모양(영어 소문자 2~16자와 못 쓰는 번호, 12자 안의 한 줄)은 `people` 로 더하거나 바꿀 때만 봄(손으로 적은 옛 번호가 있어도 보드가 그대로 뜨게)
  - 참여자는 명령 `people`(Ⅴ-2)로만 바꿈. `config --from` 의 `people` 은 모르는 칸(`invalid_field`)
- `sprints[]`(선택): 스프린트, 기간 묶음 하나씩. 마일스톤 › epic › feature › task 나무(무엇)와 따로 '언제'를 묶음. 칸이 없거나 `null` 이면 빈 목록(스프린트를 안 쓰는 보드, 이 칸이 생기기 전의 보드는 지금과 똑같이 돎). 목록은 200개까지(주 단위로 4년쯤)
  - `id`: `s1`, `s2` 처럼 `s` + 1 이상의 수(아홉 자리까지). 서버가 매김: 새 번호 = 설정 · 티켓의 `sprint` · 기록(`config.changed` 의 `sprints`)에 나온 가장 큰 수 + 1, 쓴 번호는 다시 안 씀. 번호끼리 겹치지 않음
  - `name`: 화면 글. 칸 · 단계 이름과 같은 셈(앞뒤 빈칸을 뺀 1~12자 한 줄, 안 보이는 글자 · 조절 글자 · 방향 글자 · 줄 나눔 글자는 못 씀). 이름끼리는 겹쳐도 됨(기간으로 가름)
  - `start` · `due`: 시작 · 끝 날짜(티켓 날짜와 같은 꼴, Ⅳ-3). 끝 날도 듦. 시작이 끝보다 늦으면 안 되고, 기간끼리 겹치지 않음(앞 스프린트의 끝 날에 다음 스프린트가 시작해도 겹침). 서버가 시작 차례로 둠
  - 티켓의 `sprint` 칸(Ⅳ-2)이 번호로 가리킴. task 만 듦. 스프린트는 task 의 날짜를 묶지 않음(마감은 마감대로, 날짜 없는 일도 듦). 새 task 는 만들기에 `sprint` 칸이 없으면 오늘(이 컴퓨터의 날짜)이 든 스프린트로(없으면 스프린트 없는 일), `null` 이면 스프린트 없는 일. 화면 · 명령이 같은 규칙(서버가 정함. 서버 없이 친 명령이면 그 명령, Ⅴ-1 · 2). 티켓의 시작 · 마감 날짜로는 고르지 않음
  - 줄 안의 모르는 칸(더 새 도구가 적은 칸)은 읽을 때 두고, 그 스프린트를 고쳐 쓸 때도 남김
  - 바꾸는 길: 명령 `sprint`(Ⅴ-2)와 `PATCH /api/config` 의 `sprints`(목록 통째로, Ⅴ-1). 빼는 스프린트에 든 카드(보관한 것도)는 '스프린트 없는 일'로 돌림(그 카드의 `sprint` 칸을 지움). 깨진 티켓 파일은 고쳐 쓰지 않음(점검이 짚음). `config.json` 을 손으로 고친 것은 다시 읽기만 함(없는 스프린트를 가리키는 카드는 점검이 짚음)
- `notices`: 사람에게 묻는 순간마다 `ask`, `notify`, `off`(Ⅵ-2). `approveDone` 은 끝난 일의 확인 방식(사람이 승인 · 자동으로 끝내고 보고 · 자동으로 끝내기만). `wake.debounceMs`: 손이 멈춘 뒤 깨우기까지 기다리는 시간(기본 3000)
- `check.everyEdits`: 기록이 이만큼 쌓일 때마다 서버가 보드를 점검(기본 10, 0 이면 끔. Ⅵ-3 의 점검). `content.maxBytes`: 그림 · 티켓 · 댓글 파일 하나의 한도(기본 1048576 바이트. 넘는 그림은 줄여 넣음, Ⅴ-1). 쓰기 요청에 든 글 하나도 이 한도까지(넘으면 `too_large`, 서버 없이 쓰는 명령도 같음)
- 칸이 없는 설정은 기본값으로 읽음: `statuses` 는 위의 넷, `approveDone` 은 `ask`(그 칸이 생기기 전의 보드는 그때 동작 그대로), `people` 은 나와 옛 역할 넷(`plan` 기획자, `web` 웹 개발자, `server` 서버 개발자, `legal` 법무), `check` · `content` 는 위의 기본값, `sprints` 는 빈 목록. `init` 이 만드는 새 보드는 `approveDone: "notify"` 와 나 + AI, 시연 보드(`init --sample`)는 `ask` 와 옛 역할 넷, 스프린트 둘(깐 날이 든 2주 `s1` 과 그다음 2주 `s2`, task 는 모두 `s1`). 시연 보드의 날짜 · 때는 깐 날에 맞춰 밂: 이야기(2026-12-03 11:04:40 이 지금)의 12-03 이 깐 날이 되게 모두 같은 날수만큼, 한 일의 때 · 날(`…At`, 댓글 · 가리키기의 때, 작업 순서의 `doneAt`)은 깐 때가 그 시각보다 이르면 하루 더 앞으로(깐 때보다 뒤인 때가 없게). 민 날짜 · 때의 해가 1970~2200 밖이면 밀지 않음(이야기 그대로). 때의 시차는 깐 컴퓨터의 것
- 꼴이 틀린 칸도 기본값으로 읽음(칸 하나 때문에 서버가 안 뜨지 않게): 칸마다 검사(`spec` · `levels` · `statuses` · `people` · `notices` · `check` · `content` · `wake` · `sprints`, Ⅵ-3 의 설정 검사와 같음)해서 틀린 칸만 위의 기본값으로 읽고, 서버는 뜰 때 칸마다 한 줄(`config.json: wake 칸을 기본값으로 읽음: …`)을 찍고 점검이 `invalid_field` 로 짚음. 알림은 종류마다 틀린 값만 기본값으로, 사람 확인 칸이 없는데 `approveDone` 이 `ask` 면 `notify`. `notices` · `wake` · `check` · `content` 가 객체가 아니면 그 칸 전체가 기본값. 역할의 `color` 가 꼴이 틀리거나 64자를 넘으면 그 칸만 뺌(`about` · `harness` 와 같음). `sprints` 는 200개를 넘거나 한 줄이라도 틀리면(번호 꼴 · 겹친 번호 · 이름 · 날짜 · 기간 겹침) 빈 목록으로 읽음(그 스프린트를 가리키던 카드는 점검이 짚음)
  - 틀린 칸이 있는 동안은 설정을 쓰지 않음(명령 `config` · `people`, 화면의 보드 설정): `invalid_field`(`details.field` 는 `config`), 글은 `config.json 의 <칸> 칸이 틀려 설정을 쓰지 않음(먼저 그 칸을 고쳐 주세요): <까닭>`. 사람이 고친 것을 기본값으로 덮지 않게. 파일을 직접 고쳐 맞게 되면(서버가 다시 읽음) 다시 씀
  - 값의 크기: `wake.debounceMs` 0~60000 의 정수(밀리초), `check.everyEdits` 0~1000000 의 정수, `content.maxBytes` 1 ~ 64MB 의 정수(바이트), `spec` 1 이상의 정수. `config.json` 이 JSON 이 아니거나 객체가 아니면 보드를 읽지 않음(`broken_file`)
  - 쓰는 길(명령 `config`, `PATCH /api/config`, Ⅴ-1)은 더 좁게 받음: `wake.debounceMs` 0~60000, `check.everyEdits` 0~1000, `content.maxBytes` 65536~10485760 의 정수(JSON 의 정수만: 글 `"3000"` · 소수 · 음수는 거절), 먼저 묻기 넷(`cascadeDates` · `shrinkOutside` · `rejectReason` · `evidenceForReview`)은 `ask` · `off`, `approveDone` 은 셋. 손으로 고친 보드의 작은 값은 읽을 때의 범위라 그대로 뜸. `sprints` 의 줄은 `id` · `name` · `start` · `due` 만 받고, `id` 는 지금 있는 스프린트의 번호만(새 스프린트는 `id` 없이 보내면 서버가 매김)
- `sample`: 시연 보드(`init --sample`)만 `true`(티켓 · 댓글 · 역할이 보여 주려고 지어낸 것이라는 표시). 보드 답에 싣고 명령 `config` 가 첫 줄로 알림. 칸이 없으면 `false`
- `lang`(선택): 보드의 언어, 언어 번호(BCP 47 꼴: `ko`, `en`). 화면 · 명령 · 훅 · 깨운 줄 · 오류가 이 언어를 따름. 적힌 값은 고치지 않고 보일 언어는 읽을 때 셈: 칸이 없거나 `null` 이면 `ko`(이 칸이 생기기 전의 보드), 지원 언어와 같으면 그것, 아니면 맨 앞 언어 낱말(`-` 앞, 소문자)이 같은 것(`ko-KR` → `ko`), 그 밖(목록 밖의 값, 글이 아닌 값)은 `en`
  - 목록 밖의 값(남이 건넨 보드, 더 새 도구가 적은 `zh-Hans` 등)은 영어로 보이되 값은 그대로 둠(다른 설정을 바꿔 다시 쓸 때도). 보드 점검이 문제 하나로 알림: `invalid_field`, 자리 `config.json`, 받은 값을 한 줄로 다듬어 20자까지 넣은 글(그 보드의 언어라 영어: `Unknown language: zh-Hans. Shown in English`, 한국어 글은 `모르는 언어: zh-Hans. 영어로 보여요`). 설정 검사에는 넣지 않음(서버가 그대로 뜸)
  - 적는 길: `init --lang <ko|en>`(새 보드에 그 언어의 `lang` 과 처음 이름. 없으면 `lang` 칸 없이 한국어 이름, 환경에서 짐작하지 않음. 보드가 이미 있으면 무시), 명령 `config --lang <ko|en>` · `PATCH /api/config` 의 `lang`(목록의 값 그대로만, 아니면 `invalid_field` 의 `lang_unknown`). 보드가 아직 없을 때의 명령 글(`init` 전, 보드 밖의 `list` 등)은 `--lang` 이 있으면 그 언어, 없으면 한국어
  - 언어를 바꾸면 처음 이름 그대로인 것(번호가 기본 번호이고 이름이 옛 언어의 기본 이름과 같은 칸 `todo` · `doing` · `review` · `done`, 단계 `milestone`, 사람 `me`, 옛 역할 `plan` · `web` · `server` · `legal`)만 새 언어의 기본 이름으로 함께 바꿈. 사람이 고친 이름은 그대로, 되돌려 바꾸면 되돌아옴. 바뀐 이름은 `changed` 의 `statuses` · `levels` · `people`(Ⅴ-1)
  - 스킬: `init` 은 이 언어의 스킬 판을 깖(Ⅴ-2). 언어를 바꿔도 깔린 스킬은 바꾸지 않고 알리기만 함(명령 `config --lang` 의 한 줄, `init` · `doctor` 의 줄). 바꾸는 길은 깔린 폴더를 지우고 `init`
- `config.local.json`(git 뺌): `{ "defaultSession": null, "defaultMode": "session", "llmCommand": null, "apiUrl": null, "port": 4519 }`. 포트를 쓰고 있으면 다음 빈 포트, 실제 값은 `run/server.json`. `port` 는 0~65535 의 정수(아니면 기본값 4519 로 읽음)이고, 서버는 늘 `127.0.0.1` 에서만 들음
- `defaultMode`: `session`(듣는 세션에 알림), `llm`(`llmCommand` 를 실행하고 봉투 JSON 을 표준 입력으로), `api`(`apiUrl` 로 봉투 JSON 을 POST). 비밀값 칸은 두지 않음
  - `llm` · `api` 는 사람이 보드 폴더 밖에서 허락했을 때만 씀: `serve --allow-delivery`, 또는 환경 변수 `OPENTICKET_ALLOW_DELIVERY=1`(서버 없이 치는 명령 · 미리보기 설정). 이 파일은 남이 건넨 보드 폴더에도 들어 있을 수 있어서
  - 허락이 없으면 기본 방식과 상관없이 `llmCommand` · `apiUrl` 을 쓰지 않고 `session` 처럼 돎(그 일은 받을 역할 몫으로 남음). 둘 가운데 하나라도 걸려 있으면 서버는 뜰 때, 서버 없이 치는 명령은 사람이 쓸 때 그것과 쓰지 않는 까닭을 표준 오류에 한 줄로 찍음. 허락했고 기본 방식이 `llm` · `api` 면 뜰 때 그 명령 · 주소를 한 줄로 찍음. 이 두 줄의 명령 · 주소는 한 줄로 펴서 80자까지(Ⅴ-2 의 다듬기)
  - `defaultSession` 에 `llm` · `api` 는 못 씀(받는 곳의 이름, Ⅴ-3). 그 값이면 기본 대화가 없는 것으로 셈
  - `llm` 명령의 환경: 서버(서버 없이 친 명령이면 그 명령)의 환경에서 `CLAUDE_CODE_SESSION_ID`(서버를 띄운 대화의 번호)와 `OPENTICKET_SESSION` 을 빼고, 첫 받을 역할이 이어 갈 대화가 있으면(Ⅴ-3 의 `roles[].session`) 그 번호를 `OPENTICKET_SESSION` 에 실음. 번호는 명령 줄에 섞지 않음(봉투는 표준 입력). `OPENTICKET_DELIVERY=1` 도 실음: 그 명령이 띄운 명령은 대화 번호가 없어도 사람(`me`)으로 치지 않음(Ⅴ-2)
  - `deliverWake`(선택): `all`(없거나 다른 값도) · `now`. `now` 면 `llm` · `api` 로 바로 깨우는 일(댓글 · 고르기 · 승인 · 반려)만 보내고 손짓(옮기기 · 날짜 · 만들기 등)은 받을 역할 몫으로 남김(Ⅴ-3 의 보내지 않을 일). 보내기로만 도는 보드(그 역할로 듣는 대화가 없음)에서는 그 손짓이 듣는 대화가 생길 때까지 쌓인 글의 수(보드 답의 `waiting`, Ⅴ-1)로만 남음. 허락했고 기본 방식이 `llm` · `api` 면 뜰 때의 한 줄 끝에 `now` 이거나 틀린 값일 때 그 말(`… · 바로 깨우는 일(댓글 · 고르기 · 승인 · 반려)만 보냄(deliverWake now)`, `… · deliverWake 는 all · now 가운데 하나라 <값> 는 all 로 읽음`)

### 2. 티켓 (화면과 명령이 주고받는 JSON)
| 칸 | 모양 | 뜻 |
|---|---|---|
| `id`, `level`, `title` | 번호, `levels[].id`, 글 한 줄 | 번호는 서버가 매김 |
| `status` | `statuses[].id`(기본 `todo`, `doing`, `review`, `done`) | 상태 칸. 새 티켓은 첫 시작 전 칸. 보관은 상태가 아니라 `archivedAt` |
| `owner` · `parent` | 참여자 · 번호, 둘 다 null 가능 | 담당, 상위 티켓 |
| `order` | 수 | 칸 안 순서. 작을수록 위, 사이에 끼우면 앞뒤의 가운데 값 |
| `start` · `due` | 날짜 · null | 시작, 마감. 마일스톤은 `due` 가 목표 날짜 |
| `sprint` | 스프린트 번호 · null | 든 스프린트(`sprints[].id`, Ⅳ-1). task 만. null(칸 없음도)이면 '스프린트 없는 일' |
| `createdAt` · `createdBy` | 시각 · 참여자 | 서버가 채움 |
| `doneAt` · `archivedAt` | 시각 · null | 끝남 종류의 칸으로 가면 채우고 나오면 비움 · 보관한 때(상태는 그대로) |
| `summary`, `summaryBy`, `summaryAt` | 글 한 줄, 참여자, 시각 | 요약. 카드에도 보임 |
| `overview` | `{what, why, scope}` | 개요: 무엇을, 왜, 어디까지 |
| `steps[]` | `{text, done, doneAt?, waitsForDecision?}` | 작업 순서. 지금 단계 = 안 끝난 첫 줄 |
| `progress` · `blocked` | 글 · null | 진행, 막힌 점(null 이면 화면은 "없음") |
| `checks[]` | `{text, verified, images}` | 확인한 것(`true`) / 못 한 것(`false`). `images` 는 근거 그림 번호들 |
| `decision` | 아래 · null | 정하실 것. 티켓마다 하나, 새로 올리면 앞의 것은 기록에만 남음 |
| `images[]` | `{n, name, url, by, at}` | 그림. `url` 은 `/images/T-12/1.webp`(옛 그림은 `.png` · `.jpg` · `.gif`) |
| `comments[]` | `{n, by, at, text, intent, to, replyTo?, writtenBy?}` | 댓글. `intent` 는 `ask`(답이나 할 일을 기다림) · `note`(알림), `to` 는 받는 참여자들. `writtenBy` 는 사람이 대화에서 한 답을 옮겨 적은 참여자(`by` 는 답한 사람) |

- `decision` = `{ask, note, askedBy, askedAt, options[], picked, pickedBy, pickedAt}`, `options[]` = `{key, name, what, risk, recommended}`, `key` 는 `A`, `B`, `C`. 명령 `decide` 로 옮겨 적은 고르기는 `pickedBy` 가 옮겨 적은 참여자
- 값은 Ⅳ-3 파일의 칸과 같은 이름, 같은 값. 서버가 셈해 붙이는 칸: `path`(위로 가는 길), `children`(하위 티켓의 번호 목록), `stepsDone` · `stepsTotal`(상위는 아래 task 들의 합), `unread`, `commentCount`, `firstCommentBy`(댓글 핀의 동그라미는 처음 말 건 사람), `lastCommentBy`, `decisionPending`, `waitingFor`(사람의 손을 기다리는 `choose` · `answer`, 머문 카드의 딱지), `checksVerified` · `checksTotal` · `imageCount`(근거의 수: 화면의 승인 · 새로 끝난 일 항목의 근거 줄 "확인한 것 n건 · 못 한 것 n건 · 그림 n장", `draw turn` 의 승인 줄, 자동으로 끝낸 `move` 의 답). T-12 의 예: `"path": ["M-1", "T-1", "T-10"], "children": [], "stepsDone": 2, "stepsTotal": 5, "unread": 1, "waitingFor": ["choose", "answer"]`
- 카드(보드 목록의 한 장) = `id` ~ `summaryAt`, `blocked`, 셈한 칸

### 3. 티켓 파일과 댓글 파일
- 티켓 한 장은 글 파일 하나, 댓글은 그 옆의 댓글 파일(끝에 덧붙이기만). 열어 읽기 쉽고 git 에서 바뀐 줄이 잘 보이게, 댓글이 잦아도 티켓 파일이 안 흔들리고 AI 가 티켓을 고치는 순간 사람이 댓글을 달아도 안 겹치게
- 맨 위 `---` 두 줄 사이가 머리: 한 줄에 `칸: 값`. 값이 JSON 으로 읽히면 JSON(수, null, 배열, 따옴표 글), 아니면 글 그대로. 쓰는 쪽은 JSON 으로 잘못 읽힐 글(`123` 같은 제목)을 따옴표로 감쌈. YAML 이 아니라 이 문법만 씀(Node 에 YAML 읽기가 없어 의존성 없이 읽고 쓰려고)
- 머리 칸은 Ⅳ-2 표의 `id` ~ `summaryAt`(null 은 생략 가능). 몸은 `## <칸 이름>` 절: `overview`, `steps`, `progress`, `blocked`, `checks`, `decision`, `images`. 마일스톤 `M-1.md` 도 같은 모양(몸은 `overview` 만)
- 목록 한 줄 = `- <사람이 읽는 글> <꼬리>`. 꼬리는 줄 끝의 JSON 객체 하나, 없어도 됨. `[x]` 는 steps 에서 끝남, checks 에서 확인함. 모르는 머리 칸과 절은 지우지 않고 다시 씀(Ⅶ)
- 값의 꼴: 머리 칸과 꼬리 칸은 칸마다 정한 꼴만 받음. 번호(`id` · `parent`)는 `M-1` · `T-12` 꼴, 날짜(`start` · `due`, 작업 순서의 `doneAt`)는 `YYYY-MM-DD` 이고 달력에 있는 날, 해는 1970~2200(API 로 받을 때도 같음), 시각(`createdAt` 같은 `…At`, 기록의 `at`, 듣는 대화의 `since`)은 ISO 8601 에 시차이고 날짜로 읽히는 값, 참여자 · 상태 칸 · 단계 · 스프린트 번호는 빈칸 · 꺾쇠 · 따옴표 · `&` · 조절 글자 · 안 보이는 글자 없는 한 낱말(64자까지), `order` 는 수, 댓글 번호 · 그림 번호(확인 항목의 `images` 도)는 1 이상의 정수, 그림 주소는 `/images/<번호>/<n>.webp`(옛 그림은 png · jpg · gif). null 이거나 빠진 칸은 보지 않음(빠진 칸은 점검이 짚음)
  - 상위가 자기 자신인 티켓 파일, 보통 파일이 아닌 티켓 · 댓글 · 그림 파일(폴더, 이름 붙은 파이프 같은 것. 읽다가 멈추지 않게)도 깨진 파일 · 없는 그림. 여러 장이 서로를 상위로 두는 고리는 파일마다로는 못 가려 점검이 짚고, 셈(하위 · 날짜)은 한 장을 한 번만 보고 멈춤
  - 꼴이 틀린 파일은 깨진 파일(`broken_file`, Ⅴ-5): 화면과 명령에 내보내지 않고(앞서 성하게 읽은 판이 있으면 그것) 점검이 짚음. 같은 값을 API 로 보내면 `invalid_field`. 읽다가 다른 오류가 난 파일도 그 파일만 깨진 파일이고 나머지 보드는 그대로 읽음
  - 머리 칸 이름으로 모든 객체가 물려받는 이름(`constructor` · `toString` · `__proto__` 등)은 못 씀: 그 줄이 깨진 줄
  - 꼬리는 줄 앞부분에서 읽은 칸(댓글의 `n` · `by` · `at` 과 글, 작업 순서 · 확인 항목의 글과 표시, 선택지의 `key` · `name`, 그림의 이름과 주소)을 덮지 못함
  - 작업 순서의 꼬리는 `doneAt` · `waitsForDecision` 만 받음. 다른 칸은 파일에서 읽을 때와 API 로 받을 때 버림
- 절마다 줄 모양: `overview` 는 `- what: 글`, `progress` · `blocked` 는 그냥 글, `decision` 은 첫 줄이 물음이고 다음 줄부터 `- (A) 이름 {꼬리}`, `images` 는 `- ![이름](../images/T-12/1.webp) {꼬리}`. 아래는 `tickets/T-12.md`(그림은 옛 png 주소. 지금 붙이는 그림은 `.webp`)
```markdown
---
id: T-12
level: task
title: 로그인 화면 기획
status: doing
owner: plan
parent: T-10
order: 2
start: 2026-12-01
due: 2026-12-05
createdAt: 2026-12-01T09:30:00+09:00
createdBy: me
summary: 첫 화면과 오류 안내까지 그림. 로그인 방식 결정을 기다리는 중
summaryBy: plan
summaryAt: 2026-12-03T10:40:00+09:00
---
## overview
- what: 로그인할 때 보는 화면을 처음부터 끝까지 그림. 오류와 빈 화면 포함
- why: T-13 구현에 들어가기 전에 흐름과 문구를 먼저 맞추려고
- scope: 그림과 화면 문구까지. 실제 구현은 T-13에서
## steps
- [x] 로그인 첫 화면 그리기 {"doneAt":"2026-12-02"}
- [x] 오류 안내 화면 그리기 {"doneAt":"2026-12-03"}
- [ ] 고른 로그인 방식대로 남은 화면 그리기 {"waitsForDecision":true}
- [ ] 오류 문구와 빈 화면 문구 다듬기
- [ ] T-13 구현에 넘길 화면 정리
## progress
첫 화면과 오류 안내 두 장을 그림
## blocked
로그인 방식 결정을 기다림
## checks
- [x] 360px 폭에서 첫 화면이 스크롤 없이 다 보임 {"images":[1]}
- [ ] 메일이 늦게 올 때 다시 보내기를 몇 초 뒤에 띄울지 {"images":[2]}
## decision
- 로그인 방식 {"note":"남은 화면 세 장과 T-13 구현이 이걸 기다려요","askedBy":"plan","askedAt":"2026-12-03T09:55:00+09:00","picked":null}
- (A) 이메일 링크 {"recommended":true,"what":"메일로 온 링크를 누르면 들어옴. 비밀번호가 없음","risk":"메일이 늦거나 스팸함에 빠지면 못 들어옴"}
- (B) 비밀번호 {"what":"이메일과 비밀번호로 들어옴. 누구나 익숙함","risk":"비밀번호 찾기 화면까지 더 그려야 함"}
- (C) 소셜 로그인 {"what":"구글이나 깃허브 계정으로 바로 들어옴","risk":"설치하는 곳마다 앱 등록을 따로 해야 함"}
## images
- ![로그인 첫 화면](../images/T-12/1.png) {"n":1,"by":"plan","at":"2026-12-02T15:10:00+09:00"}
- ![메일 보낸 뒤](../images/T-12/2.png) {"n":2,"by":"plan","at":"2026-12-03T09:40:00+09:00"}
- ![오류 안내](../images/T-12/3.png) {"n":3,"by":"plan","at":"2026-12-03T10:38:00+09:00"}
```
`tickets/T-12.comments.md`: 한 건 = `### <n> <by> <at> <꼬리>` 줄 + 다음 `###` 까지의 글. 글 안의 줄이 `###` 로 시작하면 앞에 빈칸 하나. 번호는 앞 댓글보다 커야 함(같은 번호 · 줄어드는 번호가 들면 그 파일은 깨진 파일)
```markdown
### 1 plan 2026-12-02T16:20:00+09:00 {"intent":"note","to":["me"]}
나머지 세 장은 로그인 방식이 정해져야 그릴 수 있어요
### 4 plan 2026-12-03T10:25:00+09:00 {"intent":"ask","to":["me"]}
오류 문구를 그림 3에 넣었어요. 말투만 봐 주세요
```

### 4. 이벤트 (`events.jsonl` 한 줄 = 봉투 하나)
- `seq`: 1부터 오르는 차례 번호, 다시 안 씀. `at`: 서버가 받은 시각. `type` · `ticket`: 아래 표 · 번호 또는 null. `by`: 참여자(사람인지 AI 인지는 `people[].kind`, 파일 직접 고침과 서버가 한 일은 null)
- `via`: 어디서. `preview`(세션의 미리보기 화면), `browser`(따로 띄운 화면), `cli`(명령), `file`(파일 직접), `server`(서버가 한 일: 자동 승인, 보드 점검). `session`: 지나온 세션(명령을 친 세션, 또는 미리보기를 연 세션) · null
- 한 줄의 꼴: 객체이고 `seq` 는 앞 줄보다 큰 2^31 미만의 정수, `at` 은 시각, `type` · `via` 는 글, `ticket` 은 null 이나 티켓 번호, `by` · `session` · `to` 는 없거나 null 이나 글, `for` 는 없거나 글의 목록, `wake` 는 없거나 `now` · `debounce` · `none`, `data` 는 객체. 틀린 줄(JSON 이 아닌 줄, 덧붙이다 끊긴 반쪽 줄도)은 깨진 줄: 전달 · 쌓인 글 · 내 차례의 셈에서 빼고, 서버는 뜰 때 한 줄로 알리고, 점검이 `broken_file`(자리 `events.jsonl`, 글 `<n>째 줄: <까닭>`)로 짚음. 나머지 줄은 그대로 읽고, 새 줄의 `seq` 는 마지막 성한 줄 다음. 기록 파일이 보통 파일이 아니면 링크처럼 보드를 읽지 않음(`broken_file`)
- `to`: 받는 곳(Ⅴ-3). 세션 번호, `llm`, `api`, null(받을 역할 몫으로 남김, 또는 쌓아만 둠). `for`: 받을 역할들(아래 표, 사람이 한 일에만. AI · 서버 · 파일이 한 일과 옛 기록은 칸이 없음). `wake`: `now`(바로), `debounce`(손이 멈춘 뒤 한 번), `none`(안 깨움). `data`: 아래 표. `changes` = 함께 바뀐 다른 티켓들 `[{id, field, from, to}]`

| type | 일 | data | 사람이 할 때 wake |
|---|---|---|---|
| `ticket.created` | 만들기 | `{level, title, parent, changes?}`(들여오기는 `imported: true` 를 더함) | debounce |
| `ticket.updated` | 칸 고침(제목, 요약, 상위, 작업 순서, 스프린트 등) | `{fields, changes?}`(`fields` 는 바뀐 칸 이름 목록. 스프린트는 `["sprint"]` 이고 값은 안 실음) | debounce |
| `ticket.moved` · `ticket.assigned` | 상태 옮김 · 담당 바꿈 | `{from, to}`(칸 번호 · 참여자) | debounce |
| `ticket.reordered` | 같은 칸 안 순서 | `{order}` | none |
| `ticket.approved` · `ticket.rejected` | 사람 확인 → 끝남 · 하는 중. 반려는 끝남 → 하는 중을 이유와 함께 옮긴 되돌리기도 | `{}`(자동 승인은 `{auto, approveDone}`) · `{reason, from, to}`(나온 칸과 옮겨 간 칸의 번호. 칸이 실리기 전의 옛 기록은 `{reason}` 만) | now |
| `ticket.rescheduled` | 시작, 마감 | `{start?, due?, changes}`, 날짜는 `[전, 후]` | debounce |
| `ticket.archived` · `ticket.unarchived` | 보관, 꺼내기 | `{}` | debounce |
| `comment.added` | 댓글(옮겨 적은 답은 봉투의 `by` 가 옮겨 적은 참여자, `data.by` 가 답한 사람) | `{n, text, intent, to, replyTo?}`, 옮겨 적은 답은 `{n, by, text, intent, to, replyTo, writtenBy}` | now |
| `image.added` | 그림 | `{n, name, url}` | debounce |
| `decision.asked` · `decision.picked` | 정하실 것 올림 · 고름 | `{ask, keys}` · `{key, name}` | none · now |
| `config.changed` | 설정 바꿈(명령 `config` · `people` · `sprint`, 화면의 보드 설정) | `{lang?, statuses?, approveDone?, levels?, people?, cascadeDates?, shrinkOutside?, rejectReason?, evidenceForReview?, debounceMs?, everyEdits?, maxBytes?, sprints?, kept?}`, 값은 `[전, 후]`(목록은 통째의 전과 후. 줄마다 Ⅳ-1 의 칸 가운데 글 값만 싣고 설정 줄 안의 모르는 칸 · 글이 아닌 값은 안 실음: `statuses` 는 `id` · `name` · `kind`, `levels` 는 `id` · `name`, `people` 은 `id` · `name` · `kind` · `color` · `host` · `handover` · `about` · `harness`, `sprints` 는 `id` · `name` · `start` · `due`. 이름은 12자, 번호(`host` · `handover` · `kept` 의 `id` 도)는 64자까지 싣고 넘으면 끝을 `…` 로 자름: 바뀜은 자르기 전의 값으로 가르고 설정 파일은 그대로. `kept` 는 `{id, field}`: 같은 값을 다시 저장한 역할 정의 · 하는 일) | none |
| `file.changed` | 파일을 직접 고침(티켓 파일, 또는 `ticket` 이 null 인 `config.json`) | `{path, changes?}` | none |
| `delivery.failed` | 받는 곳 `llm` · `api` 로 보내지 못함(Ⅳ-1 의 `defaultMode`) | `{seq, to, message}`(`seq` 는 못 보낸 봉투) | -(아래) |
| `board.checked` | 서버의 보드 점검(Ⅵ-3) | `{count, problems}`, 문제는 20건까지 `{code, path, ticket, message}` | -(아래) |

- AI 가 명령으로 한 일은 늘 `wake: none`, `to: null`: AI 끼리 서로 깨우는 고리를 막음. 사람에게 물을 것은 `intent: ask` 댓글로(Ⅳ-6)
- 받을 역할(`for`). 뺀 역할은 넘겨받은 역할로 바꾸고 겹침은 뺌. 담당도 받는 사람도 없으면 빈 목록

| 사람이 한 일 | 받을 역할 |
|---|---|
| 댓글(물음 · 알림 · 답) | 받는 사람 가운데 AI 역할. 없으면 담당 |
| 고르기 | 정하실 것을 올린 AI 역할(`askedBy`). 사람이 올렸으면 담당 |
| 담당 바꿈 | 새 담당, 옛 담당 |
| 승인 · 반려 · 되돌리기, 그 밖(옮기기 · 날짜 · 칸 고침 · 만들기 · 그림 · 보관) | 담당 |

- 설정 바꾸기(명령 `config`, 화면의 보드 설정)의 기록 `config.changed` 도 받는 곳 없이(`to: null`, `wake: none`, `for` 칸 없음): 보드 전체의 바뀜이라 듣는 대화 모두가 다음에 깰 때 맥락으로 받음. 옮긴 카드 · 끝낸 일은 지금처럼 티켓마다 `ticket.moved` · `ticket.approved`. 빼는 스프린트에서 '스프린트 없는 일'로 돌린 카드는 티켓마다 `ticket.updated {fields: ["sprint"]}`(사람이 했으면 다른 칸 고침처럼 담당을 손짓(debounce)으로). 바뀐 것이 없으면 기록 없음
- 참여자 바꾸기(명령 `people`)의 기록: `config.changed {people: [전, 후]}`, 빼기로 옮긴 담당은 티켓마다 `ticket.assigned {from, to}`. 둘 다 아무도 안 깨움(`to: null`, `wake: none`, `for` 칸 없음). 같은 값으로 다시 바꾸면(바뀐 것 없음) 기록을 남기지 않음. 다만 역할 정의 · 하는 일을 이 컴퓨터에서 저장한 적 없는 같은 값으로 다시 저장하면(받은 보드 · 손으로 고친 설정의 값) 설정은 그대로 두고 `config.changed {people: [전, 후], kept: {id, field}}` 하나(글 `하는 일 다시 저장 <이름>(<번호>)` · `역할 정의 다시 저장 …`): 그 뒤로 역할 줄에 실림(Ⅴ-3)
- 자동 승인(Ⅵ-2 의 `approveDone` 이 `notify` · `off`): AI 의 `ticket.moved`(사람 확인 칸으로, 그 칸이 없으면 끝남 칸으로) 바로 뒤에 `ticket.approved` 한 줄. `by: null`, `via: "server"`, `data: {auto: true, approveDone}`, 아무도 안 깨움(AI 가 한 일의 결과라서). 사람 확인 칸에 머문 일을 AI 가 끝낼 때는 `ticket.approved` 만. `data` 에 그때의 확인 방식을 실어, 나중에 `off` 에서 `notify` 로 바꿔도 지난 일이 새로 끝난 일로 쏟아지지 않음
- 들여오기(명령 `import`)의 `ticket.created` 는 `data.imported: true`, `to: null`, `wake: none`, `for` 칸 없음: 수십 건이 한꺼번에 세션을 깨우지 않게
- 옛 그림 바꾸기(명령 `webp --all`)의 기록은 티켓마다 `ticket.updated {fields: ["images"]}` 하나, 아무도 안 깨움
- 보내기 실패(`delivery.failed`): 누가 한 일이 아니라 `by: null`, `to: null`, `wake: none`. 받는 곳(`llm` · `api`)에는 한 번만 보냄. 못 보낸 봉투에 실은 대화 번호(Ⅴ-3 의 `roles[].session`)는 다음 봉투부터 안 실음
- 보드 점검(`board.checked`): `by: null`, `via: "server"`, `to: null`. 문제가 새로 생기거나 바뀔 때만 남김. 이 컴퓨터의 화면 · 명령으로 쓴 뒤의 점검(과 `doctor`)이 그 쓰기가 쓴 파일(지난 점검 뒤로 이 컴퓨터가 쓴 티켓 · 댓글 · 그림 · 설정 파일)에서 지난 점검에 없던 문제를 찾았고, 지난 점검이 시작된 뒤로 파일이 바뀌지 않았으면(서버가 본 `file.changed` 없음) `wake: "now"` 로 듣는 세션을 모두 바로 깨움(보드 전체의 일이라). 그 밖의 점검은 `wake: "none"`: 파일에 있던 글만으로 생긴 문제(pull, 손으로 고침, 그림 폴더에 넣은 파일. 그 뒤의 쓰기나 `doctor` 로 찾아도), 이 컴퓨터가 쓰지 않은 파일의 문제(한도를 줄여 넘게 된 파일 등), 서버가 뜰 때의 점검. 기록 · 보드 답에만 남고 다음에 깰 때 맥락으로 감. 있던 문제가 다 풀리면 0건을 한 번 남기고 안 깨움. 처음부터 문제가 없으면 안 남김. 마지막 점검 결과는 보드 답의 `check`(Ⅴ-1)
- 점검의 까닭 글에 되돌려 보이는 받은 값(칸 번호, 참여자 번호, 넘겨받는 · 맡는 역할, 티켓의 단계 · 상태 · 담당 · 날짜 · 상위)은 한 줄로 펴서 20자까지. 깨운 줄 · 기록 줄(`events`)의 점검 글은 건수와 읽는 길만(`보드 점검: 문제 2건 · 자세히: openticket doctor`): 문제의 자리 · 글은 싣지 않고 보드 답의 `check` 와 `doctor` 에서 봄
- 실제 예: 미리보기에서 T-12 마감을 12-11 로 늦춤. 맞닿아 있던 T-10, T-1 이 따라 늘고, 사람이 12-12 로 잡아 둔 M-1 은 그대로
```json
{"seq":57,"at":"2026-12-03T11:05:02+09:00","type":"ticket.rescheduled","ticket":"T-12","by":"me","via":"preview","session":"8f3c…","to":"8f3c…","for":["plan"],"wake":"debounce","data":{"due":["2026-12-05","2026-12-11"],"changes":[{"id":"T-10","field":"due","from":"2026-12-10","to":"2026-12-11"},{"id":"T-1","field":"due","from":"2026-12-10","to":"2026-12-11"}]}}
```
### 5. 실행 중 상태 (`run/`, git 뺌)
```jsonc
// 차례대로 pointer.json(가리키기: 참여자마다 마지막으로 고르거나 본 티켓), listeners.json(듣는 세션), cursors.json(세션마다 마지막으로 받은 차례 번호), read.json(읽은 댓글 번호),
// seen.json(사람마다 새로 끝난 일을 본 차례 번호, Ⅳ-6 의 report), received.json(역할마다 받은 데까지의 차례 번호)
{ "me": { "ticket": "T-12", "at": "2026-12-03T11:04:40+09:00", "via": "preview" }, "server": { "ticket": "T-15", "at": "2026-12-03T10:58:00+09:00", "session": "2b7e…" } }
[{ "session": "8f3c…", "as": "plan", "mode": "once", "state": "listening", "since": "2026-12-03T11:00:12+09:00", "mark": "<32자>" }]
{ "8f3c…": { "seq": 56, "at": "2026-12-03T11:00:12+09:00" } }
{ "me": { "T-12": 3, "T-14": 0 } }
{ "me": 61 }
{ "plan": 56, "legal": 41 }
```
- 받은 데(`received.json`): 역할 R 로 듣는 대화(또는 R 을 맡은 대화)가 깨어 찍을 때 R 의 번호를 그때의 마지막 차례 번호로 올림. 이 번호 다음의 R 몫(`for` 에 R)은 아직 아무 대화도 안 받은 것. 한 역할의 글은 한 대화가 한 번만 찍음
- 가리키기가 바뀌는 때: 사람은 화면에서 카드를 누르거나 상세를 열 때. AI 는 명령으로 티켓을 읽거나 고칠 때(참여자를 알 때)와 `point`. 가리키는 것은 있는 티켓이나 없음(null)이고, 파일에 적힌 번호가 티켓이 아니면 가리키기가 없는 것으로 셈
- `state`: `listening`(기다리는 중), `writing`(한 번 대기가 이벤트를 받아 끝났고 아직 다시 안 걺), `resting`(10분 넘게 안 걺, 감시 끊김, 뺀 역할의 대화, `since` 가 앞날인 적는 중). `mode`: `once` · `watch`. 한 번 대기의 답(깨운 줄, 처음 걸 때의 역할 줄)은 그 대화의 줄을 `listeners.json` 에 적은 뒤에 맺음(답을 받은 명령 · 훅이 곧바로 읽어도 그 역할로). 서버가 뜰 때 지난 서버에서 듣던 대화는 쉬는 중으로(다시 걸면 깨어 있음). 적는 중이던 대화는 그대로(아직 일하는 중일 수 있어 보내는 JSON 의 대화 번호로 안 실림, Ⅴ-3)
- 쓰기로 안 대화: 이 컴퓨터의 명령(`via: cli`)으로 서버에 쓴 대화가 빼지 않은 AI 역할이고 그 번호가 `^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$` 이면, 서버가 그 쓰기 뒤에 `{session, as, state: "resting", since}`(`mode` 없음) 한 줄을 더함. 같은 대화가 같은 역할로 쉬는 중이면 `since` 만 지금으로(가장 최근에 쓴 대화를 따르게, 7일 지나 빠지지 않게). 듣는 중 · 적는 중이거나 다른 역할로 든 대화는 그대로. 깨어 있는 대화가 아니라 받는 곳(Ⅴ-3)은 그대로이고, 보내는 JSON 의 `roles[].session` 의 재료로만 씀: 참여자를 정하는 데는 안 씀(`--as` 없는 명령을 그 역할로 치지 않고(Ⅴ-2), 훅 글의 역할 줄도 안 붙음. 듣기를 걸면 그때부터). 화면 · 사람 · 서버 없이 친 명령 · 파일에 있던 글로는 안 더함. `mode` 없는 줄은 그 역할로 들은 적으로 치지 않음(처음 들을 때 역할 줄이 옴). 화면 줄로 `listeners` 가 나가 담당별 머리가 `쉬는 중 · n분 전`
- 읽을 때의 꼴: 꼴이 틀린 줄 · 값은 빼고 읽음(가리키기는 있는 티켓 번호나 null 과 시각, 듣는 대화는 세션 번호 · 역할 글 · `mode` · `state` · 시각, 읽은 번호는 티켓 번호마다 0 이상의 정수). 차례 번호(읽은 번호, 본 것, 받은 데)는 0 이상의 정수를 기록의 마지막 번호까지로 읽음(넘으면 그 번호로). JSON 이 아니거나 링크 · 보통 파일이 아닌 `run/` 파일은 없는 것으로 읽음(보드는 그대로 뜸)
- 읽은 번호는 이벤트를 내준 순간 올림. 처음 듣는 세션은 자기 앞으로 온 것 가운데 가장 이른 것부터, 없으면 지금부터

#### 들어온 길 (`run/origin.jsonl`)
보드의 글은 자료다. 사람의 말로 전하고 AI 를 깨우는 것은 이 컴퓨터의 화면 · 명령에서 서버(또는 서버 없이 친 이 컴퓨터의 명령)가 직접 받아 쓴 글뿐이다. 누구의 보드인가가 아니라 어느 길로 들어왔나로 가름
- 이 컴퓨터가 쓴 표시: 서버나 명령이 기록 한 줄 · 댓글 한 건을 덧붙일 때마다 그 전에 `run/origin.jsonl` 에 한 줄을 덧붙임. 기록은 `{"seq": 12, "mark": "<32자>"}`, 댓글은 `{"ticket": "T-12", "n": 3, "mark": "<32자>"}`. 듣는 대화 목록을 쓸 때마다 그 뒤에 쓴 차례 `{"listeners": 7, "mark": "<32자>"}`(아래). 첫 줄은 `{"owner": "<32자>"}`(이 `run/` 을 이 컴퓨터가 만들었다는 표시, `init` 이 씀)
- 표시 = 열쇠로 맺은 HMAC-SHA256 의 앞 32자(16진). 기록은 쓴 그대로의 JSON 줄, 댓글은 티켓 번호와 파일에서 다시 읽은 모양의 JSON 으로 맺음. 열쇠는 이 컴퓨터의 이 사용자와, 보드 폴더가 이 컴퓨터의 디스크에서 받은 값으로 셈한 맞히기 어려운 값(보드 폴더의 파일에서 오지 않음). 파일로 보관하지 않고 쓸 때마다 셈(프로젝트 밖은 읽기만 하고 아무것도 안 씀)
  - 리눅스에서 만든 때 대신 바꾼 때가 오는 컴퓨터(어느 파일이나 두 값이 같음)는 디스크의 값에서 만든 때를 빼고 셈. 그런 컴퓨터인지는 홈 폴더와 `/proc`(만든 때를 주지 않는 자리라 만든 때를 받는 컴퓨터면 두 값이 늘 다름) 가운데 두 값이 다른 것이 있는지로 봄(둘 다 못 읽으면 보드 폴더로). 막 만든 보드 폴더 · 새 홈 폴더는 만든 때를 받는 컴퓨터여도 두 값이 같다가 안이 바뀌면 달라져, 그것만으로는 보지 않음
- 표시가 없거나 맞지 않는 기록 · 댓글은 파일에 있던 글(받은 폴더에 들어 있던 것, pull 로 들어온 것, 손으로 고친 것): 화면 · `show` · `list` · `events` · 그리기에는 그대로 보이고, 기다리기 · `turn` · 훅 글 · 쌓인 글의 셈에서 빼고(사람의 말로 전하지 않고 깨우지 않음), 받는 곳 `llm` · `api` 로 보내지 않음(새로 쓴 것만 보냄). AI 는 `openticket file:` 로 시작하는 한 줄(Ⅴ-2 · Ⅴ-3)로 그런 글이 있다는 것만 앎
- 이 컴퓨터의 `run/` 이 아니면(첫 줄의 표시가 없거나 맞지 않음: 받은 폴더에 들어 있던 `run/`, 표시가 생기기 전의 보드) 읽는 명령 · 훅 글은 듣는 대화 · 읽은 데 · 가리키기를 빈 것으로 읽고, 서버가 뜰 때나 서버 없이 쓰는 명령이 한 번 새로 시작함: `listeners.json` · `cursors.json` · `pointer.json` · `server.json` 을 지우고 `origin.jsonl` 을 첫 줄만으로 새로 씀. 표준 오류에 한 줄(`openticket: 이 컴퓨터의 표시가 없는 run/ 이라(받은 보드, 또는 판을 올린 뒤 처음) … 이미 파일에 있던 기록 n건 · 댓글 n건은 사람의 말로 전하지 않음(보기는 그대로)`). `received.json` · `seen.json` 은 마지막 차례 번호까지, `read.json` 은 티켓마다 그 티켓의 마지막 댓글 번호까지로 줄여 다시 적음(지난 글의 셈은 그대로 두고, 남이 적은 큰 값이 앞으로 이 컴퓨터에서 쓸 글을 받은 · 읽은 것으로 만들지 않게)
- 듣는 대화 목록(`listeners.json`)의 줄에도 표시: 서버(서버 없이 친 명령이면 그 명령)가 목록을 쓸 때마다 쓴 차례(1 부터 하나씩 올림)를 정해, 줄마다 `mark`(그 차례와 표시 칸을 뺀 줄의 JSON 글을 함께 맺음)를 붙여 쓰고 같은 차례를 `origin.jsonl` 에 덧붙임. 읽을 때는 `origin.jsonl` 에서 표시가 맞는 차례 가운데 가장 큰 것으로 맺은 줄만 믿음(같은 세션의 줄이 또 있으면 앞의 것만). 이 컴퓨터의 `run/` 이어도 표시가 없거나 맞지 않는 줄(앞 판이 쓴 줄, pull 이나 손으로 바뀐 줄, 예전에 이 컴퓨터가 쓴 목록을 그대로 되돌려 놓은 것)은 읽을 때 버림: 보내는 JSON 의 대화 번호(Ⅴ-3), `--as` 없는 명령의 참여자(Ⅴ-2), 훅 글의 역할 어디에도 안 쓰임. 목록 파일과 차례 줄 사이에서 끊기면 차례가 어긋나 목록을 버림(듣는 대화가 없는 것으로)
- git 이 따라가는 `run/`: 서버가 뜰 때와 서버 없이 쓰는 명령은 읽은 목록에 줄이 있으면 보드 폴더의 `run/` 을 git 이 따라가는지 봄(점검 `doctor` 와 같은 검사. git 은 프로젝트에서 `survey` 와 같은 길로, 저장소가 아니거나 git 이 없거나 부르지 않는 설정이면 지금대로). 따라가면 목록을 믿지 않고 빈 목록으로 다시 씀(서버는 뜰 때, 명령은 그때) + 표준 오류에 한 줄 `openticket: git 이 따라가는 run/ 이라(pull 로 예전 파일이 되돌아올 수 있음) 듣는 대화 목록을 믿지 않고 빈 것으로 읽음. git rm -r --cached 로 빼고 .gitignore 에 run/ 줄을 두세요 · 자세히: openticket doctor`. 훅 글과 읽는 명령은 git 을 부르지 않음(말할 때마다 · 자주 돎): 서버 · 쓰는 명령이 목록을 다시 쓰기 전에는 그 목록의 역할을 씀. 훅 글은 역할 줄만 다루고 읽는 명령은 참여자를 모르면 사람의 눈으로 읽어, 둘 다 글을 받는 길이 아님
- 쓰기 잠금 `write.lock` 의 글은 `<pid> <표시>`: 표시가 맞지 않는 잠금(받은 폴더에 들어 있던 것, 손으로 적은 것)은 살아 있는 pid 를 적었어도 죽은 잠금으로 보고 넘겨받음. 잠금 자리의 링크 · 보통 파일이 아닌 것도 따라가지 않고 그 자리만 지움(`run/` 자체가 링크면 broken_file)
- 새로 시작할 때 이 도구가 쓰는 `run/` 자리(위 목록)에 놓인 링크 · 보통 파일이 아닌 것은 따라가지 않고 그 자리만 지움: 받은 폴더의 `run/` 에 든 링크로 서버가 안 뜨거나 밖의 파일을 쓰지 않게
- 막는 것: 받은 폴더(clone · 복사 · 압축)의 기록 · 댓글, 그 폴더에 함께 온 `run/`(표시 · 듣는 대화 · 잠금), 쓰던 보드에 pull 로 들어온 줄, 손으로 덧붙이거나 고친 줄이 사람의 말로 가거나 AI 를 깨우는 것. 꾸미려면 이 컴퓨터에서만 읽히는 값을 알아야 함(보드 폴더의 값은 폴더를 만들거나 풀 때 이 컴퓨터가 정하고 복사 · 압축 · git 으로 따라가지 않음)
- 못 막는 것: 이 컴퓨터에서 같은 사용자로 도는 프로그램(그 값을 다 읽을 수 있고 어차피 파일을 마음대로 씀), 사람이 이 컴퓨터의 화면 · 명령에 직접 붙여 넣은 글(사람이 한 일), 글을 자료로 보여 주는 길(화면 · 보기 명령의 제목 · 이름 · 댓글 글. 다듬기는 Ⅴ-2, 지시로 읽지 않는 것은 스킬), `run/` 의 낱 파일을 옛 것으로 덮는 것(받은 데를 올려 쌓인 글을 지난 것으로 만들 수는 있으나 사람의 말로 가는 것은 없음. `listeners.json` 만 덮으면 차례가 지나 버려지나, `origin.jsonl` 까지 옛 것으로 덮으면 같은 때의 것이 아니어도 알림 없이 옛 목록을 믿을 수 있음. git 이 따라가는 `run/` 을 pull 로 덮는 것은 서버가 뜰 때 · 서버 없이 쓰는 명령이 막음(위). 남는 것은 서버 · 쓰는 명령이 목록을 다시 쓰기 전의 훅 글 · 읽는 명령(그사이 따라가기를 빼면 그 뒤로도 그 목록을 믿음)과 git 밖의 길(동기화 폴더 등)), 폴더를 그대로 두어도 그 값이 바뀌는 파일 시스템
- 불편: 폴더를 다른 디스크로 옮기거나 백업에서 되살리면 그 값이 달라져 받은 보드처럼 다룸(쌓인 글이 사람의 말로 가지 않고 한 줄로 알림). 같은 사람이 다른 컴퓨터에서 쓴 글(동기화 폴더 · git)도 파일에 있던 글로 보임
- 판을 올리기 전의 보드: `origin.jsonl` 이 없어(또는 열쇠를 셈하는 법이 바뀐 판이라 첫 줄의 표시가 맞지 않아) 처음 뜰 때(또는 서버 없이 처음 쓸 때) 한 번 새로 시작하고 알림. 그때까지의 기록 · 댓글은 표시가 없어 파일에 있던 글이 됨: 이미 전달된 것(받은 데 앞)은 지난 일이고, 전달 안 된 채 쌓여 있던 글은 사람의 말로 가지 않되 그 역할의 다음 깨운 줄에 `openticket file:` 한 줄(건수 · 차례 번호 · 읽는 길)로 알리고 훅 글 · `people` 의 건수에 남음(조용히 사라지지 않음). 표시 없는 `run/` 이 이 컴퓨터의 것인지 받은 폴더의 것인지는 가릴 길이 없어 받아들이지 않음

### 6. 요청과 "내 차례"
| `kind` | 무엇 | 생기는 때 | 기다림 → 처리됨 | `answer` |
|---|---|---|---|---|
| `choose` | 고르기 | 정하실 것을 올림 | 고르면 | 고른 선택지 |
| `approve` | 승인 | 확인 방식이 `ask` 이고 티켓이 사람 확인 칸으로 감 | 끝남(승인)이나 하는 중(반려)으로 옮기면 | "승인" 또는 반려 이유 |
| `answer` | 답하기 | `intent: ask` 댓글 | 받는 사람이 `replyTo` 로 답하거나, 그 뒤에 물은 쪽에게 새 댓글을 달면 | 답 댓글의 글 |
| `fyi` | 참고 | `intent: note` 이고 `to` 가 있는 댓글 | 받는 사람이 읽으면 | 없음 |
| `report` | 새로 끝난 일 | 확인 방식 `notify` 로 자동으로 끝남 | 사람이 화면에서 보면(`seen.json` 의 차례 번호) | 없음 |

- 요청 한 건 = `{id, kind, ticket, by, to, ask, state, at, answer, doneAt}`. `state` 는 `waiting` · `done`, `ask` 는 물음 한 줄. `id` 는 `T-12:decision`, `T-15:review`, `T-12:c4` 꼴. 저장하지 않고 티켓, 댓글, 기록에서 셈
- `report` 는 `id` 가 `T-13:done` 꼴이고 `seq`(자동 승인의 차례 번호)를 더 실음. `at` 은 끝난 때. 티켓마다 마지막 한 바퀴만, 지금 끝남 종류의 칸에 있는 일만(되돌리거나 보관하면 빠짐). 내 차례가 아니라서 `/api/requests` 에 섞지 않고 `/api/reports` 로 냄(Ⅴ-1): 내 차례 목록을 읽는 화면과 명령이 모르는 종류를 받지 않게
- 올리지 않는 것: 사람이 직접 끝남으로 옮긴 일, 들여오기(import)로 넣은 끝난 일, `off` 로 끝난 일
- `to`: `choose` · `approve` 는 사람 참여자 전부(이번 판은 `me`), `answer` · `fyi` 는 댓글의 `to`. "내 차례" = `to` 에 내가 있고 `waiting` 인 `choose`, `approve`, `answer`. `fyi` 는 따로 둠
- 뺀 역할은 넘겨받은 역할로 셈: `to` 를 넘겨받은 역할로 바꿔 내고(겹침은 뺌), 풀림도 넘겨받은 역할의 답으로 셈. 그 역할 앞의 열린 물음이 넘겨받은 역할의 차례로 감
- 맡은 대화의 차례: 역할 A 로 듣는 대화의 "내 차례"(명령 `turn`, 훅 글)에는 A 가 맡은 역할 앞의 것도 듦. 답은 그 역할로 씀(`--as <그 역할>`)
- AI 역할에게 온 알림(`fyi`)은 그 역할의 대화(또는 맡은 대화)가 깨어 찍으면 읽은 것으로(`read.json` 의 그 역할 칸)
- 거꾸로도 같은 모양: 사람이 AI 역할에게 `intent: ask` 로 단 댓글(물음, 지시)은 그 역할의 "내 차례"이고 그 역할의 세션(없으면 맡은 대화)을 깨움, 둘 다 없으면 그 역할 몫으로 남음(Ⅴ-3)
- 물음이 풀리는 길 셋. 셈할 때마다 댓글에서 다시 보므로 이미 쌓인 기록에도 통함
  - 받는 사람이 그 물음에 단 답글(`replyTo`)
  - 받는 사람이 그 뒤에 물은 쪽에게 단 새 댓글(답글이 아니어도, 물음이어도). 이야기가 넘어간 것이라 물은 쪽이 앞서 그 사람에게 한 물음을 모두 풂. 더 필요하면 물은 쪽이 다시 물음. 받는 사람 없이 단 사람의 댓글은 담당에게 간 것으로 봄
  - 사람이 대화에서 한 답을 AI 가 옮겨 적은 답글(명령 `answer`, 고르기의 `decide` 와 같은 길). 댓글의 `by` 는 답한 사람, `writtenBy` 는 옮겨 적은 참여자
```json
{"id":"T-12:c4","kind":"answer","ticket":"T-12","by":"plan","to":["me"],"ask":"오류 문구를 그림 3에 넣었어요. 말투만 봐 주세요","state":"waiting","at":"2026-12-03T10:25:00+09:00","answer":null,"doneAt":null}
```

## Ⅴ. 오가는 통신
### 1. 화면 ↔ 서버 (HTTP, `http://127.0.0.1:<port>`, 이 컴퓨터 안에서만)
- 머리글: `X-Openticket-Via`(`preview`, `browser`, `cli`), `X-Openticket-Session`(세션 번호. `llm` · `api` 는 받는 곳의 이름이라 못 씀: `bad_request`. 명령(`cli`)의 번호가 꼴(Ⅴ-2)에 안 맞으면 번호 없이 참여자 모름으로 읽음: `--as` 로만), `X-Openticket-As`(참여자, 명령만). 화면은 자기 주소에 `?session=<번호>` 가 있으면 `preview`, 없으면 `browser` 로 보냄. 그 주소는 `openticket url` 이 세션 번호를 붙여 찍음(미리보기 설정의 주소에는 경로와 물음표를 못 붙여, 미리보기 창을 연 뒤 이 주소로 옮김)
- 이 컴퓨터의 화면과 명령만 받음: `Host` 가 `127.0.0.1:<port>` · `localhost:<port>` 가 아니거나 `Origin` 이 그 둘이 아닌 요청은 `bad_request`(다른 사이트가 브라우저를 시켜 보내는 요청과 DNS 다시 묶기를 막음)
  - 브라우저가 붙이는 `Sec-Fetch-Site` 가 `same-origin` · `none` 이 아닌 요청도 `bad_request`(다른 출처의 페이지가 그림 · object · 틀로 시킨 것. 있는 티켓 · 그림이든 없는 것이든 같은 답). 화면 파일을 여는 맨 위 이동(`Sec-Fetch-Mode: navigate`, `Sec-Fetch-Dest: document`)만 받음. 이 머리글이 없는 요청(명령)은 `Host` 와 `Origin` 만 봄
  - 모든 답에 `Cross-Origin-Resource-Policy: same-origin`(이 머리글을 모르는 브라우저에서도 다른 출처의 페이지가 답을 불러 쓰지 못하게)
- 답: 성공 `{"ok": true, "data": …}`, 실패 `{"ok": false, "error": {code, message, details}}`(Ⅴ-5). 배열 칸(`steps`, `checks`)은 통째로 바꾸고, 고친 뒤 티켓 전체를 돌려줌

| 방법 · 주소 | 하는 일 | 보내는 것 → 받는 것 |
|---|---|---|
| `GET /api/health` · `/api/board` | 살아 있나 · 보드 한 판 | → `{spec, pid, token}`(`token` 은 `run/server.json` 의 것과 같음) · `{spec, levels, statuses, people, notices, lang, sprints, tickets: [카드], pointer, listeners, waiting, fromFile, delivery, myTurnCount, reportCount, lastSeq, check}` |
| `GET /api/tickets/<id>` | 티켓 한 장 | → 티켓(Ⅳ-2). 그 티켓의 파일(티켓 · 댓글)이 깨졌으면 `brokenFile`(그 경로, 예: `tickets/T-1.comments.md`. 그 파일은 앞서 성하게 읽은 판만 실림), 성하면 칸이 없음 |
| `POST /api/tickets` | 만들기 | `{level, title, parent?, owner?, start?, due?, sprint?}` → 티켓 |
| `POST /api/imports` | 들여오기(명령 `import`): 여러 장을 한 번에 | `[초안]` → `{created, changes}` |
| `PATCH /api/tickets/<id>` | 칸 고치기, 보관(`archived: true`) | 바꿀 칸 + `confirm?` · `dryRun?` → `{ticket, changes}` |
| `POST /api/tickets/<id>/move` | 상태, 순서 | `{status, order?, reason?, confirm?}` → `{ticket, auto?, held?}` |
| `GET /api/config` | 설정 쪽이 읽는 설정(기본값을 채운 것. `config.local.json` 의 것은 없음) | → `{spec, lang, levels, statuses, notices, wake: {debounceMs}, check: {everyEdits}, content: {maxBytes}, sprints, lastChange}`(`lang` 은 보일 언어, `sprints` 는 스프린트가 없으면 빈 목록). `lastChange` 는 바꿈 열쇠(`config.changed`(Ⅳ-4)의 `data` · 설정 바꾸기 답의 `changed` 에 실리는 칸 이름 그대로: `lang` · `statuses` · `levels` · `approveDone` · `cascadeDates` · `shrinkOutside` · `rejectReason` · `evidenceForReview` · `debounceMs` · `everyEdits` · `maxBytes` · `sprints` · 참여자 바꾸기의 `people`)마다 그 칸을 바꾼 마지막 `config.changed` 의 `{by, at, seq}`(예: `{"approveDone": {"by": "plan", "at": "…", "seq": 41}}`. 화면은 묶음마다 그 묶음의 열쇠 가운데 차례 번호가 큰 것을 읽음)(`by` 는 바꾼 참여자: 화면은 `me`, AI 역할이 명령으로 바꾸면 그 역할). 그 기록이 이 컴퓨터의 화면 · 명령에서 받지 않은 것(파일에 있던 것, Ⅳ-5)이면 `origin: "file"`. 바꾼 기록이 없는 열쇠는 칸이 없음. `config.json` 을 손으로 고친 것(`file.changed`)은 셈하지 않음 |
| `PATCH /api/config` | 설정 바꾸기(언어, 상태 칸, 단계 이름, 스프린트, Ⅵ-2 의 알림, 숫자 셋). 보낸 칸만 바꿈(묶음 안도) | `{lang?, statuses?, moves?, levels?, sprints?, notices?, wake?, check?, content?, dryRun?, base?}` → `GET /api/config` 의 칸(`lastChange` 는 없음) + `{changed, moved, done, held, cleared, tooLarge?, dryRun?}`. `base` 는 판을 연 때의 `{statuses?, levels?, sprints?}`(아래) |
| `POST /api/people` | 참여자 바꾸기: 더하기 · 이름 바꾸기 · 맡기기(풀기는 `host: null`) · 역할 정의 · 하는 일(지우기는 `null`) · 빼기 | `{action: add\|rename\|host\|harness\|about\|remove, id, name?, host?, harness?, about?, to?}` → `{person, before, people, moved, sameInitial?, listening}` |
| `GET /api/reports?to=&state=` · `POST /api/reports/read` | 새로 끝난 일(Ⅳ-6 의 `report`) · 본 것 표시 | → `[요청]` · `{seq}` → `{}` |
| `POST /api/tickets/<id>/comments` · `/read` | 댓글 · 읽음 표시 | `{text, intent, to, replyTo?}` → 댓글 · `{n}` → `{}` |
| `POST /api/tickets/<id>/images?name=` | 그림 붙이기 | 그림 바이트(`Content-Type: image/*`, 10MB 안) → 그림(줄였으면 `scale`) |
| `POST /api/images/webp` | 옛 그림(WebP 가 아닌 그림 칸)을 한 번에 WebP 로(명령 `webp --all`) | → `{converted, failed}` |
| `POST /api/checks` | 지금 점검(명령 `doctor`) | → `{problems, tickets, images, maxBytes}` |
| `PUT /api/tickets/<id>/decision` · `POST …/decision/pick` | 정하실 것 올리기 · 고르기 | `{ask, note, options}` · `{key}` → 정하실 것 |
| `POST /api/tickets/<id>/answer` | 사람이 대화에서 한 답을 옮겨 적기 | `{n, text}`(`n` 은 물음 댓글 번호) → 단 답글(`by` 는 그 물음을 받은 사람, `writtenBy` 는 보낸 참여자) |
| `GET /api/requests?to=&state=` · `/api/events?since=&ticket=` | 요청과 "내 차례"(Ⅳ-6) · 기록(티켓 상세의 기록도) | → `[요청]` · `[봉투]` |
| `GET` · `PUT /api/pointer` | 가리키기 | `{ticket}`(있는 티켓 번호나 null. 아니면 `not_found`) → 가리키기 |
| `GET /api/stream`, `/api/wait`, `/api/watch` | 화면 실시간 줄(SSE) · 기다리기(명령 전용, Ⅴ-3) | 아래 |
| `GET /images/<id>/<파일>` · `/` | 그림 보기(보드의 `images/` 안만) · 화면 파일(`web/`). 화면 파일의 모든 답(글꼴, 없는 파일의 404 도)에 `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; frame-ancestors 'none'` 과 `X-Frame-Options: DENY`(스크립트 · 그림 · 글꼴 · 요청은 같은 출처의 것만이라 화면이 바깥 주소로 아무것도 보내지 않음. 인라인 손잡이도 막힘. style 요소는 같은 출처의 파일만, style 속성은 받음. 다른 출처의 페이지가 화면을 틀 안에 그리지 못함). 글꼴 묶음(받는 파일이 `web/fonts/` 안)은 `Cache-Control: public, max-age=604800` 과 `ETag`, `If-None-Match` 가 같으면 304. 그 밖의 화면 파일은 캐시 머리 없음 | |

- `confirm` 은 사람이 받아들인 알림 종류의 목록(`["shrinkOutside", "cascadeDates"]`), `dryRun: true` 는 쓰지 않고 `changes` 만 돌려받기(확인 검사는 그대로 해서 `needs_confirm` 도 옴). `needs_confirm` 의 `details.kinds` 에는 아직 확인이 필요한 종류만 담음. 댓글의 `intent` · `to` 가 빠지면 `note` · `[]`
- 보드 답의 `statuses` 는 상태 칸(왼쪽부터), `reportCount` 는 그 사람이 아직 안 본 새로 끝난 일의 수. 화면은 칸을 이 목록으로 그리고, 목록에 없는 칸의 카드는 맨 끝 "없는 칸"에 둠
- 보드 답의 `lang` 은 보일 언어(Ⅳ-1 의 셈을 거친 지원 언어 하나. 적힌 값이 아님). 이 칸이 없는 답(옛 서버)은 `ko` 로 봄
- 보드 답의 `sprints` 는 설정의 스프린트 목록(시작 차례, 없으면 빈 목록), 카드마다 `sprint`(번호나 null). 이 칸이 없는 답(옛 서버)은 빈 목록 · null 로 봄
- 티켓 만들기 · 고치기의 `sprint` 는 있는 스프린트의 번호, 또는 null(고치기에서는 빼기). task 만: 다른 단계 · 없는 번호는 `invalid_field`(`details.field` 는 `sprint`). 만들기에서 칸이 빠지면 task 는 오늘(이 컴퓨터의 날짜)이 든 스프린트로(없으면 스프린트 없는 일), `null` 이면 스프린트 없는 일(시작 · 마감 날짜로는 고르지 않음). 화면은 고른 스프린트를 싣고 '스프린트 없는 일'이면 `null`, '전체'면 칸 없이 보냄. 명령 `new` 는 `--sprint` 가 없으면 칸 없이, `none` 이면 `null`(Ⅴ-2). 들여오기(`POST /api/imports`)는 스프린트 없는 일. 바꾸면 `ticket.updated {fields: ["sprint"]}`
- 보드 답의 `delivery` 는 `{defaultSession, defaultMode}`: `config.local.json` 의 기본 대화와 기본 방식 가운데 서버가 쓰는 값(Ⅴ-3. 허락이 없으면 `defaultMode` 는 `session`, `llm` · `api` 인 `defaultSession` 은 null). 화면이 "이 글이 어디에 닿는지"를 서버와 같은 차례로 셈하는 재료. `llmCommand` · `apiUrl` · `port` 는 화면으로 내보내지 않음
  - 서버의 답에는 네 칸을 더 실음(화면의 '이 컴퓨터의 설정'): `allowed`(보내기를 허락해 띄웠나), `fileMode`(파일에 적힌 기본 방식), `hasLlmCommand` · `hasApiUrl`(값이 있나). 모두 서버가 뜰 때 읽은 파일 기준이고 참 · 거짓과 정해진 낱말뿐(방식은 `session` · `llm` · `api`, 그 밖의 값은 `session`). 명령 · 주소의 글은 싣지 않음. 이 컴퓨터의 설정은 화면 · 주소로 바꾸지 않음(`PATCH /api/config` 는 그 칸들을 모르는 칸으로 거절)
- 보드 답의 `waiting` 은 `{역할: 수}`: 빠지지 않은 AI 역할마다 아직 어느 대화도 받지 않은 그 역할 몫의 사람의 일(깨우는 것만, 뺀 역할 몫은 넘겨받은 역할에 셈). 담당별의 "쌓인 글 n건". 이 컴퓨터의 화면 · 명령에서 받은 글만 셈(Ⅳ-5 의 들어온 길)
- 보드 답의 `fromFile` 은 같은 모양 `{역할: 수}`: 같은 셈의 파일에 있던 글(사람의 말로 전하지 않은 것). 이 칸이 없는 답(옛 서버)은 모두 0 으로 봄
- 기록(`/api/events`)과 티켓 한 장의 댓글(`comments[]`)에서 파일에 있던 것에는 `origin: "file"` 을 더함(이 컴퓨터의 화면 · 명령에서 받은 것은 칸이 없음). 요청(`/api/requests`)의 답하기 · 참고도 그 요청을 만든 댓글이 파일에 있던 것이면 같은 칸. 기록 파일 · 댓글 파일에는 적지 않음
- 보드 답과 화면 줄 `config` 의 `people` 에는 역할의 `about` · `harness` 가 있으면 그대로 실림(꼴에 맞는 값만, Ⅳ-1). 화면의 보드 설정 · 담당별이 그리는 재료
- 보드 답의 `check` 는 마지막 점검 결과 `{count, problems, at, seq}`: `count` · `problems` 는 `board.checked` 의 `data` 와 같고, `at` 은 마지막으로 점검한 때, `seq` 는 그 결과를 알린 `board.checked` 의 차례 번호(점검 전이면 `at` · `seq` 가 null)
- 보드 답의 `sample` · `place` · `command`(위 표의 칸에 더해): `sample` 은 시연 보드면 `true`(Ⅳ-1). `place` 는 `{project, board, path}`(프로젝트 폴더 이름, 보드 폴더 이름, 보드 폴더의 절대 경로), `command` 는 이 컴퓨터에서 이 도구를 부르는 명령의 앞부분(`node /…/src/cli/main.js`, 셸이 가르는 글자가 든 경로는 작은따옴표로 감쌈. 뒤에 명령과 인자를 붙여 그대로 침). 둘은 서버가 뜰 때 셈하고 파일에는 안 적음. 화면이 자료 자리와 복사할 명령을 그리는 재료. 이 답도 위의 `Host` · `Origin` 검사를 거쳐 다른 출처의 페이지는 못 받음
- 참여자 바꾸기의 `id` 는 바꿀 역할. 더하기는 `name`(그리고 `host` · `harness` · `about`), 이름 바꾸기는 `name`, 맡기기는 `host`, 역할 정의는 `harness`, 하는 일은 `about`(둘 다 `null` 이면 지움, 받을 때의 고침은 Ⅳ-1), 빼기는 `to`(넘겨받을 역할, 꼭). 더하면 색 자리를 매김. 뺀 번호로 다시 더하면 맡는 역할 · 역할 정의 · 하는 일도 몸통의 값(없으면 지움). 빼면 끝나지 않고 보관하지 않은 그 역할 담당 티켓을 번호 차례로 `to` 에게 옮김(답의 `moved`). 답의 `before` 는 바꾸기 전 줄(새로 더하면 null), `sameInitial` 은 이름 첫 글자가 같은 다른 AI 역할(더할 때만), `listening` 은 그 역할로 듣는 중인 대화가 있나. 못 빼는 것: 마지막 AI 역할, 다른 역할을 맡고 있는 역할. 화면 줄로 `config` 가 나감. 이름 바꾸기 · 맡기기 · 역할 정의 · 하는 일을 같은 값으로 다시 하면(바뀐 것 없음) 설정 파일도 기록도 안 쓰고 화면 줄도 안 나감: 답은 같은 모양에 `before` 와 `person` 이 같음(명령 `config` 의 바뀐 것 없음과 같음)
- 참여자 바꾸기는 명령 `people` 과 화면(보드 설정)이 함께 부름. 화면에서 부르면 한 사람은 `me`, 기록은 `config.changed`(아무도 안 깨움). 틀리면 `details.reason` 에 까닭 이름(아래 표, `invalid_field` 는 `details.field` 가 `people`)을 실음: 화면은 이 이름으로 자기 글을 고르고, `message` 는 명령에 찍는 글 그대로(`--to` 같은 명령 꼴이 섞일 수 있음). 몸통의 모양이 틀린 것(`bad_request`, 모르는 칸의 `invalid_field`)에는 까닭 이름이 없음

| `details.reason` | 언제 | `code` |
|---|---|---|
| `id_format` | 더하기: 번호가 영어 소문자 2~16자가 아님 | `invalid_field` |
| `id_reserved` | 더하기: 못 쓰는 번호(Ⅰ의 5) | `invalid_field` |
| `id_taken` | 더하기: 빼지 않은 역할과 번호가 겹침(뺀 역할의 번호면 되살림) | `invalid_field` |
| `name_format` | 더하기 · 이름 바꾸기: 이름이 빈 글이거나 여러 줄이거나 12자를 넘음(칸 · 단계 이름처럼 안 보이는 글자 · 조절 글자 · 방향 글자 · 줄 나눔 글자가 든 이름 포함) | `invalid_field` |
| `harness_format` | 더하기 · 역할 정의: 역할 정의가 이름 꼴(Ⅲ)이 아님(경로, 점, 빈칸, 대문자, 64자 넘음, 글이 아님). 글은 받은 값을 한 줄로 펴서 80자까지 보임(글이 아닌 값은 JSON 글로) | `invalid_field` |
| `about_format` | 더하기 · 하는 일: 하는 일이 빈 글이거나 60자를 넘거나, 줄바꿈 · 조절 문자 · 안 보이는 글자 · 방향을 바꾸는 글자가 듦 | `invalid_field` |
| `id_unknown` | 이름 바꾸기 · 맡기기 · 역할 정의 · 하는 일 · 빼기: 없는 역할(사람 `me` 도) | `not_found` |
| `id_removed` | 이름 바꾸기 · 맡기기 · 역할 정의 · 하는 일 · 빼기: 이미 뺀 역할 | `invalid_field` |
| `host_invalid` | 더하기 · 맡기기: 맡을 역할이 없거나 뺐거나 자기 자신이거나, 그 역할도 맡겨져 있음 | `invalid_field` |
| `hosting` | 맡기기 · 빼기: 이 역할이 다른 역할을 대신 받고 있음 | `invalid_field` |
| `last_ai` | 빼기: 마지막 AI 역할 | `invalid_field` |
| `handover_missing` | 빼기: 넘겨받을 역할(`to`)이 없음 | `invalid_field` |
| `handover_invalid` | 빼기: 넘겨받을 역할이 없거나 뺐거나 자기 자신이거나 사람 | `invalid_field` |
| `people_invalid` | 바꾸기 전의 참여자가 이미 틀림(손으로 고친 `config.json`. 지금은 읽을 때 기본값으로 읽고 고칠 때까지 설정을 안 써서(Ⅳ-1) `details.field` 가 `config` 인 `invalid_field` 로 먼저 막힘) | `invalid_field` |

- 옮기기의 `status` 는 칸 번호나 종류 이름(그 종류의 첫 칸). 답의 `auto: true` 는 자동으로 끝남, `held: [{id, kind}]` 는 사람의 고르기 · 답하기가 남아 머묾(Ⅵ-2)
- 설정 바꾸기의 `moves` 는 `{빠지는 칸: 옮길 칸}`. 없으면 같은 종류의 첫 칸으로, 둘 다 없으면 `invalid_field`. 답의 `changed` 는 바뀐 칸마다 `[전, 후]`(Ⅳ-4 의 `config.changed` 와 같은 칸), `moved` 는 `[{id, from, to, archived?}]`(`archived` 는 보관한 카드면 `true`), `done` 은 확인 방식을 자동으로 바꾸며 끝낸 티켓 번호들, `held` 는 `[{id, waiting: [{id, kind}]}]`, `cleared` 는 빼는 스프린트에 들어 있어 '스프린트 없는 일'로 돌린 카드 `[{id, from, archived?}]`(`from` 은 뺀 스프린트의 번호, 번호 차례). 바뀐 것이 없으면 `changed` 가 빈 답이고 아무것도 안 씀
  - `sprints` 는 목록 통째로(Ⅳ-1): 보낸 차례와 상관없이 시작 차례로 둠. 줄마다 `{id?, name, start, due}`, 새 스프린트는 `id` 없이(서버가 매김), 있던 스프린트는 그 `id` 로(이름 · 날짜를 바꿈. 줄 안의 모르는 칸은 남김). 보내지 않은 번호의 스프린트는 뺌. 줄의 차례만 다르면 바뀐 것 없음
  - 한 번에 다 쓰거나 아무것도 안 씀. `dryRun: true` 면 같은 검사 · 같은 셈을 하고 쓰지 않음(파일 · 기록 · 화면 줄 · 점검 모두): 답은 쓴 때와 같은 답(바뀐 뒤의 값)에 `dryRun: true`, 한도를 줄일 때만 `tooLarge`(새 한도를 넘는 파일 수. 점검의 파일 훑기와 같은 재료, 링크는 셈하지 않음)
  - 점검을 켜거나(0 → 1 이상) 켠 채 `check.everyEdits` · `content.maxBytes` 를 바꾸면 그 쓰기 뒤에 바로 한 번 점검(쓰기의 답은 기다리지 않음), 끄면 보드 답의 `check` 를 비움. `config.json` 을 손으로 고쳐 다시 읽을 때도 같음(그때의 점검은 깨우지 않음)
  - 틀리면 `invalid_field` 에 `details.field`(칸의 자리: `lang`, `levels`, `notices.cascadeDates`, `wake.debounceMs` …)와 `details.reason`(까닭 이름). 몸통이 객체가 아니면 `bad_request`. 여럿이 틀리면 몸통 모양 → 모르는 칸 → `lang` → `levels` → `statuses` → `sprints` → `notices` → 숫자 셋 → `moves` 차례의 첫 까닭 하나. `sprints` 의 까닭에는 `details.index`(보낸 목록에서 몇째 줄, 0부터. 배열이 아니거나 200개를 넘으면 없음)를, 기간 겹침에는 `details.other`(겹친 상대 줄)도 실음
  - 판을 연 때 읽은 칸 · 단계 · 스프린트를 `base: {statuses?, levels?, sprints?}` 로 보내면(화면의 칸 · 단계 · 스프린트 판, `GET /api/config` 에서 읽은 배열 그대로) 쓰기 전에 지금 설정과 견줌: `base.statuses` 는 칸마다 번호 · 이름 · 종류와 차례, `base.levels` 는 번호 · 이름과 차례, `base.sprints` 는 스프린트마다 번호 · 이름 · 시작 · 끝과 차례. 다르면 아무것도 안 쓰고 `409` `conflict`(`details.reason` 은 `columns_changed` · `levels_changed` · `sprints_changed`, 글은 `판을 연 사이 다른 곳이 상태 칸을 바꿔 쓰지 않음(설정을 다시 읽어 주세요)`. 스프린트는 `… 다른 곳이 스프린트를 바꿔 …`). `dryRun` 도 같음. `base` 가 없으면 견주지 않음(전과 같음). 견주기는 몸통 모양 · 모르는 칸 다음, 다른 검사보다 먼저. 옛 서버는 `base` 를 모르는 칸(`unknown_field`)으로 거절

| `details.reason` | 칸 | 언제 |
|---|---|---|
| `bad_shape` | 그 묶음(`notices` · `wake` · `check` · `content` · `moves` · `base`) · `dryRun` · `base.statuses` · `base.levels` · `base.sprints` | 객체 · 참 거짓 · 배열이 아님 |
| `unknown_field` | 그 칸(묶음 안이면 `wake.x` 꼴) | 모르는 칸. `config.local.json` 의 칸(`llmCommand` · `apiUrl` · `defaultMode` · `defaultSession` · `port`)과 `people` · `spec` · `sample` 포함 |
| `lang_unknown` | `lang` | `ko` · `en` 인 글이 아님(배열 등 글이 아닌 값 포함) |
| `levels_invalid` | `levels` | 번호 · 차례 · 수가 다름, 이름이 1~12자 한 줄이 아님(안 보이는 글자 · 조절 글자 · 방향 글자 · 줄 나눔 글자가 든 이름 포함), 이름이 겹침 |
| `statuses_invalid` | `statuses` | 칸 규칙(글은 설정 검사의 글). 쓰는 길에서는 칸 이름에 안 보이는 글자 · 조절 글자 · 방향 글자 · 줄 나눔 글자도 안 받음 |
| `notice_value` | `notices.<종류>` | 그 종류가 쓰는 길에서 받는 값이 아님 |
| `review_needed` | `notices.approveDone` | 사람 확인 칸이 없는데 `ask`(같은 요청의 새 칸으로 봄) |
| `out_of_range` | `wake.debounceMs` · `check.everyEdits` · `content.maxBytes` | 정수가 아니거나 범위 밖. `details.min` · `max` |
| `moves_invalid` | `moves` | 옮길 칸이 새 설정에 없음(빠지는 칸 자신 포함), 값이 글이 아님 |
| `moves_needed` | `moves` | 빠지는 칸의 카드(보관한 것 포함)를 옮길 곳이 없음. `details.statuses` 는 그 칸들의 번호 |
| `sprints_invalid` | `sprints` | 배열이 아님, 200개를 넘음(글은 `스프린트는 200개 이하여야 함(지금 201개)`), 줄이 객체가 아니거나 `id` · `name` · `start` · `due` 밖의 칸이 있음, 없는 번호(지금 설정에 없는 `id`), 같은 번호가 두 번, 새로 매길 번호가 번호 꼴(아홉 자리)을 넘음(받은 보드에 아주 큰 번호가 있을 때. 다시 읽지 못할 설정을 쓰지 않게) |
| `sprint_name` | `sprints` | 이름이 1~12자 한 줄이 아님(안 보이는 글자 · 조절 글자 · 방향 글자 · 줄 나눔 글자가 든 이름 포함) |
| `sprint_dates` | `sprints` | 시작 · 끝이 날짜(`YYYY-MM-DD`, 1970~2200년)가 아님, 시작이 끝보다 늦음 |
| `sprint_overlap` | `sprints` | 다른 스프린트와 기간이 겹침(맞닿은 날도) |
- 들여오기의 초안 = `{ref, level, title, parent, status?, owner?, start?, due?, summary?, steps?, overview?, doneAt?}`. `ref` 는 초안끼리 겹치지 않는 이름(번호 모양은 안 됨), `parent` 는 앞줄 초안의 `ref` 나 이미 있는 번호, `status` 는 칸 번호나 종류 이름(없으면 첫 시작 전 칸, 끝남 종류면 끝난 때를 `doneAt` · 마감 · 지금 차례로 채움). 규칙은 만들기 · 고치기와 같고, 한 장이라도 틀리면 아무것도 안 만듦(`details.errors` 에 줄마다 까닭). 답의 `created` 는 `[{ref, id}]`, `changes` 는 날짜가 함께 바뀐 기존 티켓
- 그림 붙이기는 PNG 와 WebP 를 받아 WebP 로 둠. PNG 는 무손실 WebP 로 바꾸고, 보드의 한도(`content.maxBytes`)를 넘으면 가로 세로를 반씩 줄여(긴 변 320px 까지) 답에 `scale`(0.5, 0.25 …)을 실음. 그래도 넘으면 `too_large`, JPEG · GIF 와 그림이 아닌 것은 `unsupported_type`. 바꾸는 일은 서버의 다른 일이 멈추지 않게 따로 도는 스레드에서 함
- 옛 그림 바꾸기는 같은 번호의 `.webp` 를 쓰고 그림 칸의 주소를 고친 뒤 옛 파일을 지움. 바꾸지 못한 것(깨진 티켓, 없는 파일, JPEG · GIF, 한도에 안 듦)은 `failed` 에 까닭과 함께 두고 나머지는 계속함
- 지금 점검은 문제 전부를 돌려주고, 자동 점검이 켜져 있으면 알림(`board.checked`)도 갈음(고친 뒤 부르면 화면의 알림이 지워짐)
- 본 것 표시의 `seq` 는 화면이 보인 새로 끝난 일 가운데 가장 큰 차례 번호. 줄어들지 않음. 번호가 올라가면 화면 줄에 `seen` 을 보냄(기록에는 안 남김)
- SSE 는 모두 `data: <JSON>` 한 줄이고 `kind` 로 가름: `hello`(`{spec, lastSeq}`), `event`(`{"kind":"event","event":봉투}`), `pointer`(`{"kind":"pointer","pointer":가리키기}`), `listeners`(`{"kind":"listeners","listeners":[…]}`), `config`(`{"kind":"config","config":{levels, statuses, people, notices, lang, sprints}}`, 설정이 바뀌면), `seen`(`{"kind":"seen","seen":{"me":61}}`, 본 것 표시가 올라가면. 같은 사람의 다른 탭이 칩을 다시 셈), `error`(`{"kind":"error","error":{code, message, details}}`, 예: `broken_file`, 틀린 `config.json`). 이벤트에만 `id: <seq>` 를 붙임. 다시 붙을 때 보내는 `Last-Event-ID` 다음부터 서버가 다시 보냄. 화면은 머리글을 붙이려고 SSE 를 `fetch` 로 읽고 `Last-Event-ID` 를 직접 보냄
- `/api/wait` · `/api/watch` 는 세션 번호(`X-Openticket-Session`)가 꼭 있어야 하고(참여자를 모르면 `bad_request`: `--as` 가 없고 그 세션이 듣기를 건 적도 없을 때), Ⅴ-3 의 줄을 글로 보냄(맺는 줄도 서버가 찍음). `?json=1` 이면 봉투 한 줄씩(`application/x-ndjson`. 점검 `board.checked` 의 봉투는 `data` 를 `{count}` 만, 문제 목록은 기록 파일 · 보드 답 · `doctor` · `events --json` 에), `?since=<n>` 이면 그 번호 다음부터
  - 듣던 중에 끊는 일(듣던 역할이 빠짐, Ⅴ-3)은 두 모양 다 끝 줄 하나가 실패 답과 같은 `{"ok": false, "error": {code, message, details}}`(답의 상태는 이미 200). 명령은 칸이 `ok` · `error` 둘뿐인 줄만 이 오류로 보고, 찍지 않고 그 오류로 끝남(Ⅴ-5 의 모양과 종료 코드). 그 밖의 줄(기록의 봉투는 늘 `seq` 가 있음)은 어떤 칸으로 시작하든 그대로 찍음

### 2. 명령줄 ↔ 서버
- 명령은 `run/server.json` 으로 서버를 찾아 Ⅴ-1 의 주소를 부름. 그 포트의 서버가 `GET /api/health` 로 답한 `token` 이 파일의 `token` 과 같을 때만 이 보드의 서버로 봄(아니면 떠 있는 서버가 없는 것으로 보고 파일을 직접 읽고 씀, Ⅴ-5). 세션 번호는 `CLAUDE_CODE_SESSION_ID`, 없으면 `OPENTICKET_SESSION`(Claude Code 가 아닌 도구 · 보내기 명령이 자기 대화 번호를 실음). 둘 가운데 하나라도 빈 글이 아닌데 꼴이 `^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$` 가 아니면 번호를 못 믿음(`CLAUDE_CODE_SESSION_ID` 가 틀리면 `OPENTICKET_SESSION` 이 맞아도): 번호 없이 서버에 `-` 로 보내고 사람(`me`)으로 치지 않음. 보내기 명령이 띄운 명령(`OPENTICKET_DELIVERY=1`, Ⅳ-1)도 번호가 없으면 같음. 참여자는 `--as` 또는 그 세션이 기다리기에 쓴 역할(쓰기로만 안 줄은 안 봄, Ⅳ-5). 세션 번호가 없으면(사람이 터미널에서 침) `me`, 세션 번호는 있는데(또는 못 믿는데) 참여자를 모르면 쓰기 명령은 `bad_request`(읽기는 되나 가리키기를 안 바꿈). 번호를 못 믿어 막힐 때의 글은 따로: 번호의 꼴이 틀렸거나 보내기 명령 아래(`OPENTICKET_DELIVERY=1`)에서 친 명령이라 참여자를 모름, `--as` 를 붙이고 사람이면 `--as me`
- 공통 옵션: `--json`, `--as <참여자>`, `--board <폴더>`(기본: 지금 폴더에서 위로 찾음). 쓰기 명령은 모두 `--confirm <알림 종류>` 를 받음(여럿이면 되풀이)
- 위로 찾은 보드 폴더가 링크이고 그 끝이 그 프로젝트 폴더 밖이면 읽지도 쓰지도 않고 멈춤: `보드 폴더(<경로>)가 이 프로젝트 밖을 가리키는 링크라 읽지도 쓰지도 않음. 그 보드를 쓰려면 --board 로 그 자리를 직접 주세요`(`broken_file`). 훅 글은 아무것도 안 찍음. `--board` 로 준 자리가 링크이고 그 끝이 그 부모 폴더 밖이어도 같음(`serve` 포함). 프로젝트 안을 가리키는 링크와 `--board` 로 링크가 아닌 자리(풀린 자리)를 준 보드는 그대로

| 명령 | 하는 일 |
|---|---|
| `init [--sample --lang --port --no-skill --no-preview --no-hook]`, `serve [--port --allow-delivery]`, `url` | 보드 폴더 만들기(`--lang <ko\|en>` 은 새 보드의 언어, Ⅳ-1 의 `lang`. `--port <n>` 은 새 보드의 `config.local.json` 의 `port`(없으면 4519): `serve --port` 와 같이 수가 아니거나(빈 글 · 빈칸만도 수가 아님) 0~65535 밖이면 `bad_request` 로 아무것도 안 만듦, 보드나 그 폴더의 `config.local.json` 이 이미 있으면 덮지 않아 무시됨. 미리보기 항목의 `port` 는 늘 그 보드의 `config.local.json` 의 포트. 프로젝트의 `.claude/skills/openticket/` 에 보드 언어의 스킬 판 하나를 복사하고(한국어판 `skills/openticket/`, 영어판 `skills/openticket/en/`. `evals/` 와 한국어판 안의 `en/` 은 빼서 어느 판이든 맨 위에 `SKILL.md` 와 `references/`), `.claude/launch.json` 에 미리보기 항목 하나, `.claude/settings.json` 의 `UserPromptSubmit` 에 훅 항목 하나를 더함. 이미 있는 것은 그대로 둠(이 도구가 까는 것과 다르면 "그대로 둠" 대신 무엇이 다른지 한 줄: 스킬의 다른 파일(보드 언어의 판과 견줌. 못 읽는 파일도 다른 파일. 다른 언어의 판과 바이트까지 같으면 다른 파일 대신 `보드 언어(ko)와 다른 en 판 · 바꾸려면 그 폴더를 지우고 init 을 다시`. 스킬 폴더가 제 자리가 아니면 읽지 않고 `폴더가 아님(링크 등)`), 미리보기 항목의 실행 파일 · 인자 · 더 적힌 칸, 훅의 명령. `--json` 은 `skill` · `preview` · `hook` 의 `differs`. 고치지 않음). 쓸 자리가 심볼릭 링크거나 링크를 다 풀면 프로젝트 밖이면 따라가지 않고 `broken_file` 로 멈춤: Ⅱ-1 의 링크 검사와 같고 뿌리만 프로젝트. 스킬 폴더는 그 위 `.claude/skills` 도 링크가 아니어야 제 자리(프로젝트 안을 가리켜도 멈춤, `.claude` 는 프로젝트 안을 가리키는 링크여도 됨). 새로 만들 보드 폴더도 같음(프로젝트 안을 가리키는 링크는 됨), 그 폴더에 이미 있는 파일은 덮지 않음), 서버 띄우기, 이 세션의 미리보기 주소 찍기(`?session=` 붙음) |
| `hook prompt` | 훅 글: 보드가 있을 때만 세 줄(무엇인지, 규칙, 지금 상태). 세션 번호는 훅 입력의 `session_id`, 없으면 명령과 같은 환경 변수 둘(꼴이 틀리면 번호 없음). 그 세션이 듣기를 건 역할(쓰기로만 안 줄은 안 봄, Ⅳ-5)에 역할 정의나 하는 일이 있으면 지금 줄 앞에 역할 줄 하나(`역할: 디자인(design) · 역할 정의 researcher-agent · 하는 일: 화면 디자인과 문구`, 120자 안, 넘으면 끝의 하는 일부터 자름. 이름 · 번호와 싣는 값은 Ⅴ-3 의 역할 줄과 같음: 이 컴퓨터에서 저장하지 않은 칸은 빼고 그 아래 뺀 칸만 말하는 `openticket file:` 한 줄). 규칙 줄은 정해진 글만(올리는 곳은 사람 확인 칸이 있으면 `사람 확인 칸으로`, 없으면 `끝남 칸으로`. 칸 이름 같은 보드의 글은 지금 줄에만). 보드가 없거나 설정 파일을 못 읽으면 아무것도 안 찍고(틀린 칸은 서버처럼 기본값으로 읽음, Ⅳ-1), 늘 종료 0. 보드 폴더의 글(칸 · 참여자 이름, 듣는 대화의 역할, 제목)은 한 줄로 펴서 자름. `init` 이 까는 훅은 같은 글을 찍는 `src/cli/hook.js` 를 바로 부름 |
| `survey [--since --max]` | 이미 진행 중인 프로젝트를 옮길 재료: 폴더, 문서의 제목과 할 일, git 이력 요약을 읽기만 해서 찍음. 문서는 프로젝트 안의 진짜 파일만 읽음(심볼릭 링크는 건너뜀). git 은 fsmonitor · 훅 자리 · 서명 확인을 끄고 LFS 필터를 빈 명령으로 덮고 빠진 객체를 받아 오지 않게 부르고(받은 프로젝트의 설정에 적힌 명령이 돌지 않게), 저장소 설정(`.git/config` 와 그것이 불러오는 파일)의 칸이 모두 받는 목록(저장소를 만들고 받아 올 때 git 이 적는 `core` 의 칸, 원격의 주소 · 받아 올 가지, 가지의 원격 · 합칠 가지 같은 칸, 하위 모듈의 주소, 사용자 이름 · 메일, `pull` 의 방식, 흔한 도구가 적는 칸: gh 의 `remote.<이름>.gh-resolved`, husky 의 `core.hooksPath`, LFS 의 `filter.lfs.*`(clean · smudge · process · required) · `lfs.repositoryformatversion` · `lfs.<주소>.access` · `lfs.<주소>.locksverify`)에 있을 때만 부름(칸 이름은 git 이 찍은 꼴 그대로 견줌: 절 · 열쇠는 소문자로 찍히고 아랫이름은 대소문자를 가림). 그 밖의 칸이 하나라도 있으면 git 을 더 부르지 않고 폴더를 걸어 파일만 셈: git 절은 `== git: 이 저장소의 설정(.git/config)에 이 도구가 모르는 칸이 있어 git 을 부르지 않음: <칸 이름> ==`(`--json` 은 `data.gitSkipped` 에 칸 이름들). 설정을 읽지 못해도(칸 이름 목록이 1MB 를 넘음 등) 같이 부르지 않음: `== git: 이 저장소의 설정(.git/config)을 읽지 못해 git 을 부르지 않음 ==`(`--json` 은 `data.gitUnreadable: true`) |
| `import --from <JSON 파일 또는 -> [--dry-run]` | 초안 여러 장을 한 번에 만들기(Ⅴ-1 의 들여오기). `--dry-run` 은 쓰지 않고 나무만 보여 줌 |
| `doctor` · `webp <그림 파일>... \| --all` | 보드 점검(고치지 않고 알림. 서버가 떠 있으면 서버가 점검). 서버의 점검에 더해 보드 폴더의 `.gitignore` 에 `run/` · `config.local.json` 줄이 있는지, 그것을 되돌리는 `!` 줄이 없는지(줄의 글롭을 되짚기 없이 소문자로 견줌, 200자를 넘거나 대괄호 · 역슬래시가 든 `!` 줄은 견주지 않고 짚음), git 이 이미 따라가는 그 파일이 없는지(자리 `.gitignore`. git 은 `survey` 와 같이 저장소 설정을 읽었고 받는 목록의 칸뿐일 때만 부르고 아니면 그 점검만 건너뜀), 프로젝트의 `.claude/` 항목(스킬 · 미리보기 · 훅)이 이 도구가 까는 것과 같은지(자리 `.claude/…`, 프로젝트에서 본 경로. 이름이 `openticket` 인 미리보기 항목이 여럿이면 모두 견주고 `<n>번째 항목의` 를 붙임, 스킬은 보드 언어의 판과 견주고 다른 언어의 판이면 `init` 과 같은 토막, 스킬 폴더 안의 `evals/` 도 다른 파일로 셈, 제 자리가 아닌 스킬 폴더는 `init` 과 같이 읽지 않음)도 `invalid_field` 로 짚음 · PNG 를 WebP 로(옆에 같은 이름의 `.webp`. `--all` 은 보드의 옛 그림을 한 번에) |
| `config [--approve-done ask\|notify\|off] [--from <JSON 파일 또는 ->] [--lang ko\|en] [--cascade-dates · --shrink-outside · --reject-reason · --evidence-for-review ask\|off] [--debounce-ms <0~60000>] [--every-edits <0~1000>] [--max-bytes <65536~10485760>] [--dry-run]` | 설정 보기 · 바꾸기. `--from` 은 `{statuses, moves, levels}` 처럼 `PATCH /api/config` 의 몸통(Ⅴ-1), 옵션이 `--from` 의 같은 칸을 이김. 옵션이 없으면 지금 칸 · 확인 방식 · 언어 · 먼저 묻기 넷 · 깨우기 지연 · 자동 점검 · 파일 하나의 한도 · 단계(이름이 번호와 다를 때만 괄호에 번호)를 한 줄씩 찍음(시연 보드면 첫 줄에 `시연 보드: 티켓 · 댓글 · 역할은 보여 주려고 지어낸 것`, `--json` 은 `{statuses, notices, sample, lang, wake, check, content, levels}`, `lang` 은 보일 언어). 바꾸면 첫 줄 `설정 바꿈: …` 에 깨운 줄과 같은 토막(Ⅴ-3), 언어를 바꾸면 쓴 뒤의 글은 새 언어로 찍고 함께 바꾼 처음 이름 한 줄, 깔린 스킬이 새 언어의 판과 다르면 끝에 한 줄(`깔린 스킬이 이 도구가 까는 것과 다름(고치지 않음): <경로> · <다른 것>`, 다른 것은 `init` 과 같은 토막. 고치지 않음. 견주지 못하면 그 줄 없이 바꾼 답만). `--dry-run` 은 쓰지 않고 첫 줄이 `바꿀 것(아직 안 바꿈): …`(스프린트를 빼면 돌릴 카드 줄도 `스프린트 없는 일로 돌릴 티켓 …`), 한도를 줄이면 `한도를 넘는 파일 N개(지우거나 줄이지 않음)`. 서버가 꺼져 있어도 같은 셈 |
| `people [add <번호> <이름> [--host <역할>] [--harness <이름>] [--about <글>] \| rename <번호> <이름> \| host <번호> <역할> \| host <번호> --none \| harness <번호> <이름> \| harness <번호> --none \| about <번호> <글> \| about <번호> --none \| remove <번호> --to <역할>]` | 역할 보기(뺀 역할 빼고 한 줄씩: 자리, 대화 상태 듣는 중 · 적는 중 · 쉬는 중 · 대화 없음 · "OO 대화가 대신 받음", 쌓인 글, 줄 끝에 `역할 정의 <이름>` · `하는 일: <글>`, 그 값이 이 컴퓨터의 화면 · 명령에서 저장한 값이 아니면(역할 줄에 안 실리는 칸, Ⅴ-3) 그 뒤에 빠진 칸만 `역할 정의 · 하는 일은 이 컴퓨터에서 저장한 값이 아님(역할 줄에 안 실림)` · `역할 정의는 …` · `하는 일은 …`) · 바꾸기(`POST /api/people`). 역할 정의 · 하는 일은 `--none` 으로 지움. 더할 때 역할 정의가 있으면 답 줄에 그 이름(`더함: 디자인(design, 자리 2). 역할 정의 researcher-agent. …`). 같은 값이라 바뀐 것이 없으면 `바뀐 것 없음: 디자인(design)` |
| `list [--status --owner --level --parent --sprint --archived]` · `show <id>` | 티켓 목록 · 한 장(댓글, 그림, 하위 포함). `--status` 는 칸 번호, 또는 종류 이름(그 종류의 칸 모두). 거르는 값이 보드에 없으면 빈 목록 대신 거절(그 값을 받는 명령과 같은 글): 칸은 `move` 와 같이 `invalid_field` `없는 상태: QA`(그 종류의 칸이 없는 종류 이름도), 참여자 `없는 참여자: ghost` · 단계 `없는 단계: story` 는 `invalid_field`, 상위는 `not_found` `없는 티켓: T-99`(보관한 티켓은 있는 티켓). `--sprint` 는 스프린트 번호(설정에 없는 번호는 `new` 와 같이 `invalid_field` `없는 스프린트: s9`), `none` 이면 스프린트 없는 일. `--archived` 는 보관한 것만. 스프린트에 든 티켓은 목록 줄 끝과 보기의 둘째 줄 끝에 `· 스프린트 2주차(s2)`(이름은 줄에 싣는 꼴로 12자, Ⅴ-3. 설정에 없는 번호면 번호만) |
| `new <level> <title> [--parent --owner --start --due --sprint]` | 만들기. task 는 `--sprint` 가 없으면 오늘(이 컴퓨터의 날짜)이 든 스프린트로(없으면 스프린트 없는 일), `--sprint none` 이면 스프린트 없는 일. 스프린트에 들면 답 줄 끝에 `· 스프린트 2주차(s2)` |
| `set <id> [--title --summary --owner --parent --start --due --sprint <번호 또는 none> --archived \| --no-archived] [--from <JSON 파일 또는 ->]` · `move <id> <칸 번호 또는 종류 이름> [--reason]` | 칸 고치기(여러 칸은 `--from`, 보관에서 꺼내기는 `--no-archived`, `--sprint none` 은 스프린트에서 뺌. 스프린트를 고치면 답 줄 끝에 든 스프린트 `· 스프린트 2주차(s2)`, 뺐으면 `· 스프린트 없음`) · 상태 옮기기. 답의 둘째 토막: `(자동)`과 근거 수, 머물면 기다리는 것 |
| `sprint [add <이름> --start <날짜> --due <날짜> \| set <번호> [--name <이름>] [--start <날짜>] [--due <날짜>] \| remove <번호>] [--dry-run]` | 스프린트 보기(시작 차례로 한 줄씩 `s2 2주차 2026-12-04 ~ 2026-12-10`, 오늘이 든 것은 끝에 `· 지금`, 없으면 `(스프린트 없음)`. `--json` 은 `{sprints, current}`, `current` 는 오늘이 든 스프린트의 번호나 null) · 더하기 · 고치기 · 빼기(그 스프린트의 카드는 스프린트 없는 일로). 바꾸기는 `PATCH /api/config` 의 `sprints` 와 `base.sprints`(명령이 읽은 목록. 그사이 다른 곳이 바꿨으면 `conflict`), 서버가 꺼져 있어도 같은 셈. 답은 `config` 의 바꾼 줄과 같음(`설정 바꿈: 스프린트 더함 3주차(s3) 12-11 ~ 12-17`, 돌린 카드가 있으면 `스프린트 없는 일로 돌린 티켓 2장: T-3, T-5`, `--dry-run` 은 첫 줄이 `바꿀 것(아직 안 바꿈): …`, 돌릴 카드 줄이 `스프린트 없는 일로 돌릴 티켓 2장: …`). 없는 번호는 `not_found` |
| `step <id> add <글>`, `done <n>`, `undo <n>` · `check <id> <글> [--image <n>] [--unverified]` | 작업 순서 한 줄 · 확인 항목 더하기 |
| `ask <id> --from <JSON>` · `decide <id> <key>` | 정하실 것 올리기 · 사람이 대화에서 고른 것을 옮겨 적기만 |
| `answer <id> <n> <답>` | 사람이 대화에서 한 답을 물음 댓글 #n 에 옮겨 적기만. `n` 은 `4` · `#4` · `c4` · `T-12:c4` 모두 받음 |
| `comment <id> <글> (--ask 또는 --note) [--to <참여자>] [--reply-to <n>]` · `attach <id> <그림 파일> [--name]` | 댓글(`--ask` 와 `--note` 가운데 하나는 꼭) · 그림 붙이기(스스로 찍은 스크린샷도. PNG 는 이 명령이 WebP 로 바꿔 보냄) |
| `turn [--all]` · `draw <무엇> --format <모양>` | "내 차례"(Ⅳ-6, 맡은 역할 앞의 것은 줄에 `→ <역할>`) · 대화창에 그릴 재료(Ⅴ-4) |
| `point [<id>]` · `events [--since --ticket]` | 가리키기 읽기, 바꾸기 · 기록 읽기 |
| `wait [--as --since]` · `watch [--as]` | 한 번 대기 · 계속 감시. 뺀 역할로는 못 걺(`role_removed`, 넘겨받은 역할을 알려 줌). 듣던 역할이 빠져 끊겨도 `role_removed`(Ⅴ-3) |

- `--json` 출력: 한 줄 `{"ok": true, "spec": 2, "data": …}`, 실패는 `{"ok": false, "error": …}`. `wait` 과 `watch` 는 봉투 한 줄씩
- 내보내는 글은 한 곳(`src/core/text.js`)에서 다듬음(보드 · 프로젝트 파일의 글이 새 줄을 만들거나 터미널을 다루지 못하게): 한 줄 칸(제목, 이름, 칸 이름, 물음 한 줄)은 줄을 가르는 글자(LF · CR · VT · FF · NEL · U+2028 · U+2029)를 빈칸으로, 여러 줄 칸(댓글 글, 진행, 막힌 점)은 줄바꿈으로 바꾸고 둘째 줄부터 들여 씀. 그 밖의 조절 글자(ESC · BEL 등)는 보이는 글자(`␛` · `␇`, C1 은 `�`)로, 홀로 안 보이는 글자(서식 문자: 방향 · 폭 없는 · 꼬리표 글자, 한글 채움 글자 등, Ⅳ-1 의 `about` 과 같은 목록)는 뺌. 참여자 번호는 번호 꼴(글자 · 숫자 · `_` · `-` 64자)이 아니면 `-`. 찍기 직전에 출력 전체를 한 번 더 거름(LF 만 줄을 가름). `--json` 출력과 `wait --json` 의 봉투 줄은 값을 그대로 두고 글 안의 DEL · C1 조절 글자 · 줄 나눔 · 안 보이는 글자를 `\u` 꼴로 적음
- 거절 글에 되돌려 보이는 받은 값(명령의 인자 · 옵션 값: 티켓 번호, 줄 번호, 명령 이름, `draw` 의 그릴 것, `--port` · `--max` · `--since`, `list` 의 거르는 값 등)은 한 줄로 펴서 20자까지(`--port 는 수: x openticket #9 com…`). 파일 경로는 한 줄로만 펴고 자르지 않음(`--from` 의 파일도 다른 파일 인자처럼 못 읽으면 `not_found` `파일을 읽지 못함: <경로> (ENOENT)`). 인자 · `--from` 의 JSON 을 못 읽은 글(Node 가 지은 글에 값이 든 것)은 글 전체를 한 줄로 펴서 200자까지
- AI 가 알아보는 칸(사람이 읽는 글의 낱말로 가르지 않게): `init --json` 의 `data` 는 `{dir, created, skill, preview, hook, ongoing}`, `ongoing` 은 "이미 진행 중인 프로젝트" 줄을 찍는 조건과 같음(새로 만든 보드, 시연 보드가 아님, 프로젝트 맨 위에 `.git` 이나 `.md` 파일). `people --json`(보기)의 `data` 는 `{people, waiting, fromFile, talk, withheld}`, `withheld` 는 역할 정의 · 하는 일이 이 컴퓨터에서 저장한 값이 아닌 AI 역할마다 그 칸들(`{"design": ["harness", "about"]}`, 없으면 빈 객체), `talk` 는 빼지 않은 AI 역할마다 대화 상태 `listening` · `writing` · `resting` · `none`(보기 줄과 같은 셈. 맡긴 역할은 자기 대화가 깨어 있지 않으면 대신 받는 대화의 상태)
- 파일에 있던 글(Ⅳ-5 의 들어온 길)을 알리는 줄은 모두 `openticket file:` 로 시작하고 건수 · 번호 · 읽는 길만 실음(보드의 글은 안 실음). `turn` 은 파일에 있던 댓글의 답하기 · 참고를 차례로 치지 않고 끝에 `openticket file: 파일에 있던 댓글 1건(T-1:c1) · … 차례로 치지 않음 · 보기: openticket show T-1`(티켓이 여럿이면 `보기: openticket show T-1 · openticket show T-2`, 셋까지. `--json` 은 맨 위 칸 `fromFile` 에 그 요청 번호들, 없으면 칸이 없음). `events` · `show` 는 그대로 찍고 끝에 `openticket file: 이 가운데 파일에 있던 기록 2건(#1 · #2) · …` · `… 댓글 1건(#1) · …`(`--json` 은 그 봉투 · 댓글에 `origin: "file"`). `people` 은 줄에 `파일에 있던 글 n건`(`--json` 은 `fromFile`). 훅 글의 지금 줄은 `파일에 있던 글 n건(전하지 않음)`(그 기록 · 댓글의 수)이고 차례 수에서 뺌
- 깨진 티켓 · 댓글 파일(Ⅳ-3)도 `turn` · `show` 끝에 한 줄: `turn` 은 `openticket file: 깨진 파일 1개(tickets/T-1.comments.md) · 그 티켓의 차례는 빠졌을 수 있음 · 자세히: openticket doctor`(경로는 셋까지, 하나는 한 줄로 펴서 60자까지(`show` 도), `--json` 은 맨 위 칸 `brokenFiles` 에 경로들), `show` 는 그 티켓의 것이면 `openticket file: 깨진 파일 tickets/T-1.comments.md · 그 파일의 글은 앞서 성하게 읽은 판만 보임(없으면 안 보임) · 자세히: openticket doctor`(`--json` 은 티켓의 `brokenFile`). 깨진 파일이 없으면 줄도 칸도 없음
- 종료 코드: 0 성공, 1 실패, 2 명령을 잘못 씀, 3 확인이 필요함(`needs_confirm`)
- `turn`, `draw`, `list --archived` 는 서버가 떠 있어도 파일에서 바로 읽음. `draw` 는 기본으로 `me` 의 눈으로 그림(`--as` 로 바꿈)

### 3. 서버 → 세션 (기다리는 명령이 찍는 줄)
사람이 한 일의 받는 곳(`to`). 받을 역할(Ⅳ-4 의 `for`) R 마다 위에서 먼저 맞는 것. 받을 역할이 여럿이면 첫째로 닿는 대화 하나가 받고, 나머지 역할은 자기 몫으로 남아 그 역할의 다음 듣기에 받음:

| 차례 | 조건 | `to` |
|---|---|---|
| 1 | R 로 깨어 있는 대화(`listening` · `writing`, 여럿이면 가장 최근에 건 것) | 그 세션 |
| 2 | R 을 맡은 역할(`host`)로 깨어 있는 대화 | 그 세션 |
| 3 | `defaultMode` 가 `llm` 이나 `api` | `llm` · `api` |
| 4 | 그 밖 | null(R 몫으로 남김) |

- 받을 역할이 없는 일: 세션의 미리보기에서 했으면 그 세션 → `defaultSession` → `defaultMode` 의 `llm` · `api` → 첫 AI 역할(뺀 역할은 건너뜀)을 R 로 놓고 위 표. 미리보기 대화와 기본 대화는 이때만 받음. `defaultMode` 의 `llm` · `api` 로 보낼 때도 받을 역할(`for`)은 첫 AI 역할
- 보내지 않을 일: 사람의 일이라도 받는 곳이 `llm` · `api` 인데 깨움 등급이 `none` 이면(칸 안 순서 `ticket.reordered`, 사람이 올린 `decision.asked`), 또는 `config.local.json` 의 `deliverWake` 가 `now` 인데 바로 깨우는 일(`now`)이 아니면 `to` 는 null: 보내지 않고 받을 역할 몫으로 남겨, 그 역할의 대화가 다음에 깰 때 맥락으로 봄
- 쉬는 대화(`resting`: 듣기를 끊었거나 10분 넘게 다시 안 건 대화)는 깨어 있지 않음으로 셈
- `llm` · `api` 는 받는 곳의 이름이라 대화 번호가 아님: 미리보기 대화 · 기본 대화 · 듣는 대화의 번호가 그 낱말이면 그 대화는 없는 것으로 셈
- 세션 S 의 기다리기는 `to = S` 이고 `wake` 가 `none` 이 아닌 이벤트가 오면 깸. `now` 는 바로, `debounce` 는 `wake.debounceMs` 동안 S 앞으로 더 오는 것이 없을 때. 미룬 때가 되어도 그사이 같은 역할의 다른 대화가 그 몫을 받아 가 S 의 몫이 남지 않았으면 깨지 않음(맥락 줄만으로 깨우지 않음)
- 받기: S 가 역할 A 로 듣기를 걸면 A 와 A 가 맡은 역할(그리로 넘겨진 뺀 역할 포함) 몫으로 남은 사람의 일을 곧바로 찍음(새로 연 대화여도. 바로 깨우는 일이 하나라도 있으면 바로, 손짓뿐이면 손이 멈춘 만큼 뒤에). 맡기기 · 빼기로 기다리는 대화가 받는 역할이 늘어도 같음. 걸 때 받는 곳을 이미 정했고(그 역할 몫, `to` null) 기록에 아직 안 붙은 일도 붙는 대로 같은 셈으로 깸
- 깨면 찍는 것: S 의 읽은 번호 다음의 S 앞(다른 대화가 그 역할 몫으로 이미 받은 것은 뺌), S 가 받는 역할들 몫(그 역할의 받은 데 다음부터), 맥락으로 읽은 번호 다음의 `for` 칸 없는 일(AI · 서버가 한 일, 옛 기록. `none` 도). 다른 역할 몫으로 남은 사람의 일은 안 찍음. S 가 한 것(`via: cli` 이고 `session` 이 S)은 뺌. 찍은 뒤 S 가 받는 역할들의 받은 데를 올림
- 찍고 깨우는 것은 이 컴퓨터의 화면 · 명령에서 받은 기록뿐(Ⅳ-5 의 들어온 길). 같은 자리의 파일에 있던 기록은 깨우지 않고, 다른 일로 깰 때 맺는 줄 앞에 한 줄로만 알림(받은 데는 함께 올라가 다시 알리지 않음). `?json=1` 은 봉투만이라 파일에 있던 기록은 빠지고 이 줄도 없음
```
openticket #41 comment.added T-3 me@browser :: 나 → 기획자: "버튼 글도요" (ask: 물음, 답을 기다림)
openticket file: 파일에 있던 기록 2건(#38 · #39) · 이 컴퓨터의 화면 · 명령에서 받은 글이 아니라 사람의 말로 전하지 않음 · 보기: openticket events --since 37
openticket wait: 1건 · 마지막 #41 · 다시 걸기: openticket wait
```
  - 차례 번호는 다섯까지(넘으면 ` …`), `--since` 는 가장 앞 번호의 하나 앞. 맺는 줄의 건수는 찍은 기록(이 컴퓨터의 것)만 셈
- 뺀 역할로 기다리던 대화는 오류 `role_removed` 로 끝남(그 대화의 듣기는 쉬는 중). 글은 `뺀 역할(<역할>)이라 끊음 · 다시 걸기: openticket wait --as <넘겨받은 역할>`(계속 감시면 `watch`), `details` 는 `{role, to}`(뺀 역할, 넘겨받은 역할). 글과 `details` 의 역할 번호는 역할 줄처럼 번호 꼴이 아니면 `-`(뺀 역할로 다시 걸 때의 거절도 같음). 서버는 이것을 오류 한 줄로 보내고(Ⅴ-1) 명령은 다른 오류처럼 찍음: `openticket: <글> (role_removed)`, 종료 1
- 듣기 시작할 때의 역할 줄: 세션이 그 역할로 처음 걸 때(듣는 대화 목록에 그 세션이 그 역할로 든 적이 없을 때), 그 역할과 맡은 역할(뺀 역할은 빼고) 가운데 역할 정의나 하는 일이 있는 역할마다 한 줄. 듣는 역할이 먼저, 맡은 역할에는 `이 대화가 대신 받음` 을 붙임. 한 번 대기는 역할 줄과 맺는 줄만 찍고 끝남(찍을 일은 그대로 남아 다시 걸면 받음, 듣기는 적는 중). 이름은 한 줄로 펴서(빈칸류를 한 칸으로, 다듬기는 Ⅴ-2) 12자까지, 번호는 글자 · 숫자 · `_` · `-` 로 된 한 낱말(64자 안)이 아니면 `-`(손으로 고친 설정의 이름 · 번호가 줄의 다른 토막처럼 읽히지 않게). 계속 감시는 역할 줄을 먼저 찍고 이어 감. 다시 걸면 안 찍음. `?json=1` 은 봉투만이라 안 찍음. 이미 듣는 대화는 바뀐 값을 훅 글과 `people` 에서 봄
```
openticket role: 디자인(design) · 역할 정의 researcher-agent · 하는 일: 화면 디자인과 문구
openticket role: 개발(dev) · 이 대화가 대신 받음 · 하는 일: 화면 구현
openticket wait: 0건 · 역할 안내 · 다시 걸기: openticket wait
```
- 역할 줄 · 훅 글의 역할 줄에 싣는 역할 정의 · 하는 일은 이 컴퓨터의 화면 · 명령에서 저장한 값(들어온 길의 표시가 있는 `config.changed` 가운데 그 역할의 그 칸을 정한 마지막 기록의 값)과 지금 값이 같을 때만. 아니면(받은 보드의 설정, pull, 손으로 고친 설정) 그 칸을 빼고, 뺀 칸이 있는 역할마다 역할 줄들 끝에 한 줄(실제로 뺀 칸만 말함): `openticket file: <역할> 의 역할 정의 · 하는 일은 이 컴퓨터의 화면 · 명령에서 저장한 값이 아니라 싣지 않음 · 보기: openticket people`(둘 다), `… <역할> 의 역할 정의는 …`(역할 정의만), `… <역할> 의 하는 일은 …`(하는 일만). 사람이 같은 값을 다시 저장하면(`people about` · `people harness`, 화면의 보드 설정) 그 뒤로 실림(Ⅳ-4 의 `kept`)
- 명령 · 주소로 보내는 JSON(받는 곳 `llm` · `api`)은 봉투에 `roles` 를 더함: 받을 역할(`for`)마다 `{id, name, harness?, about?, session?}`(없는 칸은 뺌. `harness` · `about` 은 역할 줄과 같이 이 컴퓨터에서 저장한 값만). 기록 파일(`events.jsonl`)의 봉투에는 넣지 않음. 두 값은 남이 건넨 보드에 든 글일 수 있어 받는 프로그램은 자료로 다룸
  - `session` 은 그 역할이 이어 갈 대화의 번호: 그 역할(뺀 역할이면 넘겨받은 역할)로 쉬는 중인(파일의 `state` 가 `resting`, Ⅳ-5 의 쓰기로 안 대화 포함) 대화 가운데 `since` 가 가장 늦은 것(같으면 목록의 뒤 것), 없으면 그 역할을 맡은 역할의 같은 것. 꼴이 틀린 번호, 적는 중으로 10분이 넘은 대화(아직 일하는 중일 수 있음), 7일 넘게 쉰 대화, `since` 가 앞날인 줄은 안 실음. 깨어 있는 대화는 원래 그리로 가서 실릴 일이 없음. `api` 로 보내면 받을 역할 모두의 대화 번호가 그 주소로 나감(주소가 이 컴퓨터 밖이면 밖으로). 받은 폴더의 `run/` 은 읽을 때 비우고 표시가 맞지 않는 줄은 버려(Ⅳ-5) 남이 고른 번호는 안 실림
  - 받는 프로그램은 `roles[0].session` 의 대화가 있으면 잇고, 없을 때만 새로 엶. 번호를 실은 봉투의 보내기가 실패하면(`delivery.failed`) 서버(서버 없이 친 명령이면 그 명령)가 그 봉투로 넘긴 번호(`llm` 은 명령에 넘긴 `roles[0].session` 만, `api` 는 실은 번호 모두)의 쉬는 줄을 듣는 대화 목록에서 빼 다음 봉투부터 안 실음: 그 대화가 사라졌으면 받는 쪽이 새 대화를 열어 다시 이어짐(그 대화가 다시 쓰거나 들으면 줄이 다시 생김). 그 대화가 `--as` 로 한 번 쓰면 다음 봉투부터 그 번호가 옴(명령은 `CLAUDE_CODE_SESSION_ID` 나 `OPENTICKET_SESSION` 으로 대화 번호를 실음, Ⅴ-2)
  - 받는 프로그램이 보드에 쓸 때는 쓰기마다 `--as <역할>` 을 붙임: 대화 번호도 `--as` 도 없으면 사람(`me`)의 글로 적혀 다시 보내짐. `llm` 명령이 띄운 명령은 `OPENTICKET_DELIVERY=1` 로 막히나(Ⅴ-2), `api` 로 받는 프로그램은 서버가 띄운 것이 아니라 그 표시를 실을 길이 없음
- 한 줄 = 기계가 읽는 앞부분(빈칸으로 나뉜 다섯 토막) + ` :: ` + 사람이 읽는 글. 한 번 대기는 맺는 줄을 찍고 끝남, 계속 감시는 맺는 줄 없이 이어 찍음
- 다섯 토막은 기록 파일의 값을 그대로 찍지 않음: 차례 번호는 1 이상의 정수, 종류는 Ⅳ-4 표의 이름, 티켓은 번호 꼴, 누가는 참여자 번호 꼴(Ⅴ-2 의 다듬기), 어디서는 `preview` · `browser` · `cli` · `file` · `server` 일 때만 그 값이고 아니면 `-`. 글도 한 줄로 다듬음(Ⅴ-2)
- 댓글(`comment.added`)의 글 끝 괄호는 영어 열쇠로 시작: 물음은 `(ask: 물음, 답을 기다림)`, 알림은 `(note: 알림)`, 옮겨 적은 답은 `(note: 알림, <참여자> 옮겨 적음)`. 열쇠 `ask` · `note` 는 명령의 `--ask` · `--note` 와 같은 낱말이고 번역하지 않음. 콜론 뒤는 사람이 읽는 글
- 승인 · 반려 줄(`ticket.approved` · `ticket.rejected`)은 `"{제목}" 승인: 사람 확인 → 끝남`, `"{제목}" 반려: "이유" · 사람 확인 → 하는 중`: 두 칸은 칸 이름이 아니라 이 도구의 종류 낱말(시작 전 · 하는 중 · 사람 확인 · 끝남, 지금 설정에 없는 칸은 `-`). `승인:` · `반려:` 뒤에는 이 컴퓨터에서 적은 이유(큰따옴표)와 정해진 낱말만. 같은 종류의 칸이 둘이면 어느 칸인지는 `show` 로
- 글에 싣는 지금 설정 · 티켓 파일의 값(참여자 이름 · 칸 이름 · 스프린트 이름은 12자, 티켓 제목은 40자까지, 기록의 설정 바꿈에 든 이름 · 칸 이름 · 스프린트 이름도): 한 줄로 펴서 자르고, 큰따옴표 꼴(`"` `“` `”` `＂` `«` `»` `〃` `″` 등: 따옴표 부류 Pi · Pf 에서 홑 꼴을 뺀 것 모두와 큰따옴표를 닮은 글자. 홑 꼴과 붙는 글자는 그대로)은 작은따옴표로, 괄호는 전각 괄호(`（` `）`)로 바꿔 실음(그 글로 사람의 말 꼴 `: "…" (ask: …)` 을 지어내지 못하게. 파일의 값은 그대로). 역할 줄 · 훅 글의 역할 이름 · 쌓인 글의 역할 이름도 같음. 티켓 제목은 어느 기록 줄에서나 큰따옴표로 묶음(`나: "버튼 다듬기" 할 일 → 진행 중`)
- 스프린트 바꿈의 줄: 카드의 스프린트를 바꾸면 `나: "로그인 화면 기획" 스프린트 고침`(어느 스프린트인지는 안 실음, `show` 로), 설정의 스프린트를 바꾸면 바뀐 스프린트마다 `스프린트 고침 2주차(s2) 12-04 ~ 12-11, 더함 3주차(s3) 12-12 ~ 12-18, 뺌 1주차(s1)`(더함 · 고침은 바뀐 뒤 목록의 차례(시작 차례), 뺌은 끝에. 고침은 바뀐 뒤의 값. 번호는 번호 꼴, 날짜는 날짜 꼴일 때만 그 값이고 아니면 `-`). 훅 글에는 스프린트를 싣지 않음
- 모양이 틀려(손으로 적은 기록 등) 글로 못 옮기는 기록은 다섯 토막(위의 꼴이 아닌 토막은 `-`) + `기록의 모양이 틀려 내용을 옮기지 못함` 한 줄. 같은 묶음의 다른 줄은 그대로 찍고, 줄을 다 만든 뒤에 읽은 번호 · 받은 데를 올림
```
openticket #57 ticket.rescheduled T-12 me@preview :: 나: "로그인 화면 기획" 마감 12-05 → 12-11. 함께 늘어남: T-10, T-1 마감 12-10 → 12-11
openticket #58 comment.added T-12 me@preview :: 나 → 기획자: "버튼 글만 줄여 주세요" (ask: 물음, 답을 기다림)
openticket wait: 2건 · 마지막 #58 · 다시 걸기: openticket wait
```
### 4. 대화창에 그리기 (`draw`)
- 미리보기 창이 없어도 AI 가 그 세션의 대화창에 그려 보이는 재료. 무엇: `board`, `ticket <id>`, `turn`, `gantt`. 결과는 그 모양 그대로 표준 출력에 하나
- `--format html`: 대화창의 그림 도구(HTML 과 SVG 를 그리는 도구)에 넣을 조각. 바깥은 `<div class="ot-draw" data-what="board" data-spec="1">` 하나, 안의 `<style>` 규칙은 모두 `.ot-draw` 아래. 스크립트와 바깥 주소(글꼴, 그림) 없음
- `--format md`: 표와 목록(그림 도구는 없고 대화창이 마크다운을 그릴 때). `--format text`: 터미널용 고정폭 글자, 색 없이 `[보는 중: 나]` 같은 글자 꼬리표
- 일정(`gantt`)의 기간이 366일을 넘으면 오늘 91일 앞부터(가장 이른 날이 그보다 늦으면 그날부터) 366일만 그리고 제목 아래에 한 줄: `기간이 길어 <그린 처음> ~ <그린 끝>(366일)만 그림 · 전체 <처음> ~ <끝>(<n>일)`
- 들어온 길(Ⅳ-5)은 명령 `turn` · `show` 와 같음: `turn` 은 파일에 있던 댓글의 답하기 · 참고를 차례에서 빼고 끝에 `openticket file:` 한 줄(`turn` 과 같은 글, html 은 `<p class="muted">`), `ticket` 은 파일에 있던 댓글의 머리에 `[파일에 있던 글]`(html 은 같은 글의 딱지)
- 생김새는 화면과 같은 규칙: 가리키는 참여자의 색 테두리와 이름 꼬리표, 안 읽은 댓글 핀, 담당 색 점, 상위 일 › 번호. 어느 모양을 쓸지는 스킬이 그 환경에 있는 도구를 보고 고름(Claude 앱의 HTML · SVG 그림 도구가 있으면 `html`, 터미널이면 `text`). `--json` 이면 `{what, format, title, body}`

### 5. 서버가 꺼져 있을 때, 오류의 모양
- 읽기(`list`, `show`, `turn`, `draw`, `events`, `people`, `doctor`, 훅 글): 파일을 직접 읽음. 결과는 같음. 쓰기와 같은 `run/write.lock` 을 잠깐 쥐고 읽음(서버 없이 쓰는 명령이 반쯤 쓴 판을 읽지 않게)
  - 다른 곳이 쥐고 있으면 짧게 기다리고(명령 1.5초, 훅 글 0.3초) 그래도 못 쥐면 잠금 없이 읽음(멈추거나 `locked` 로 끝나지 않음: 잠금을 쥔 채 받는 곳으로 보내는 명령과 그 보내기가 띄운 명령, 묵은 잠금)
  - `run` 이 산 링크(폴더를 가리킴)라 잠금을 쥘 수 없는 보드도 잠금 없이 읽음(쓰는 명령은 `broken_file`). `run` 이 끊긴 링크거나 폴더가 아니면 보드를 읽지 않음(`broken_file`, Ⅱ-1)
  - 잠금 자리에 이 도구의 잠금 꼴(`<pid> <표시 32자>`, 막 만드는 중의 빈 파일)이 아닌 것이 있으면(다른 프로그램의 것일 수 있음) 읽기는 지우지 않고 잠금 없이 읽음. 쓰는 명령은 지금처럼 그 자리를 넘겨받음(Ⅳ-5)
  - 서버가 떠 있으면(서버가 잠금을 늘 쥠) 잠금 없이 읽음. 떠 있는지는 `run/server.json` 의 pid 로 보되, 이 컴퓨터의 `run/`(Ⅳ-5 의 들어온 길의 표시가 맞음)일 때만 그 파일을 믿음
- 쓰기: `run/write.lock` 을 쥐고 같은 core 와 store 로 직접 씀. 기록에도 차례 번호를 이어 붙임. 잠금을 못 쥐면 `locked`
- `point`, `url`, `wait`, `watch`: `server_down` 오류와 `openticket serve` 안내. 서버가 꺼져 있으면 열린 화면도 없음
- 오류의 `message` 는 사람이 읽는 한 줄(화면 팝업, 명령 출력에 그대로), `details` 는 코드마다. 기계는 `code` 만 봄

| code | HTTP | 종료 | 뜻 |
|---|---|---|---|
| `bad_request` | 400 | 2 | 몸통이나 인자 모양이 틀림 |
| `invalid_field` · `invalid_dates` | 400 | 1 | 칸 값이 규격 밖(`details.field`, 없는 상위 번호도) · 시작이 마감보다 늦음 |
| `not_found` | 404 | 1 | 없는 티켓, 그림 |
| `needs_confirm` | 409 | 3 | 사람의 확인이 필요함(`details.kinds`, `details.changes`) |
| `broken_file` | 409 | 1 | 티켓 파일 모양이 틀려 고쳐 쓸 수 없음(`details.path`, `line`) |
| `locked` | 409 | 1 | 다른 곳이 보드에 쓰는 중(쓰는 명령이 잠금을 10초 안에 못 쥠. 글 끝에 푸는 길: 묵은 잠금이면 `run/write.lock` 을 지움. 읽기는 잠금 없이 읽음, Ⅴ-5), 또는 서버가 이미 떠 있는데 `serve` |
| `conflict` | 409 | 1 | 판을 연 사이 다른 곳이 바꿔 쓰지 않음(설정 바꾸기의 `base`, Ⅴ-1. `details.reason` 은 `columns_changed` · `levels_changed` · `sprints_changed`) |
| `role_removed` | 409 | 1 | 뺀 역할로 듣기를 걺, 또는 듣던 역할이 빠져 기다리기 · 감시가 끊김(Ⅴ-3, `details.role` 뺀 역할 · `details.to` 넘겨받은 역할) |
| `reason_required`, `level_not_allowed`, `leaf_level` | 422 | 1 | 반려 이유 없음, 단계 차례에 안 맞는 상위, task 아래에 달려 함 |
| `spec_too_new` | 503 | 1 | 보드 폴더가 서버보다 새 판(읽기만 됨) |
| `server_down` | 503 | 1 | 서버가 꺼져 있거나 닿지 않음 |
| `too_large` · `unsupported_type` | 413 · 415 | 1 | 그림이나 글이 너무 큼 · 그림이 아님 |
| `internal` | 500 | 1 | 서버나 명령 안의 오류 |

## Ⅵ. 규칙을 지키는 곳
### 1. 날짜 규칙 (서버가 강제)
- 상위의 기간은 늘 하위의 기간을 담음. 셈하는 날짜는 `start` 와 `due` 만. 상위의 기간은 하위에서 셈하지 않고 파일에 둠(사람이 넓게 잡아 둔 기간을 남기려고)
- 늘리기와 따라 줄이기는 한 식. 상위 P 에 대해 하위들의 가장 늦은 끝을 바뀌기 전 `oldMax`, 바뀐 뒤 `newMax` 라 하면:
  - P 의 `due` 가 `oldMax` 와 같았으면(맞닿음): `P.due = newMax`. 늘든 줄든 따라감
  - 아니면(사람이 넓게 잡아 둠): `P.due = max(P.due, newMax)`. 늘리기만
  - 시작은 거꾸로(가장 이른 시작). 빈 날짜는 셈에서 빼고, P 의 날짜가 비어 있으면 하위 것으로 채움
  - 바뀐 P 를 다시 하위로 보고 위로 차례로 올라감. 하위를 만들거나 다른 상위로 옮겨도 같은 셈(옛 상위, 새 상위 모두)
- 상위를 직접 줄여 하위가 밖으로 나가면 `shrinkOutside` 확인을 받은 뒤 하위를 상위 기간 안으로 자름. 아래로 차례로. `start` 가 `due` 보다 늦으면 언제나 `invalid_dates`. 파일을 직접 고친 것도 다시 읽을 때 같은 셈을 돌림: 물을 사람이 없어 하위 자르기까지 하고, 함께 바뀐 것은 `file.changed` 의 `changes` 에

예: 상위가 01-01 ~ 01-02 인데 하위를 01-03 까지 늘리는 경우를 단계별로. M-1 은 사람이 01-10 까지 넓게 잡아 둠:

| 차례 | 한 일 | T-12 (task) | T-10 (feature) | T-1 (epic) | M-1 (마일스톤) |
|---|---|---|---|---|---|
| 0 | 처음 | 01-01 ~ 01-02 | 01-01 ~ 01-02 | 01-01 ~ 01-02 | 01-01 ~ 01-10 |
| 1 | T-12 끝을 01-03 으로 | ~ 01-03 | ~ 01-03 늘어남 | ~ 01-03 늘어남 | 그대로(더 넓음) |
| 2 | T-12 끝을 01-02 로 되돌림 | ~ 01-02 | ~ 01-02 따라 줄어듦 | ~ 01-02 따라 줄어듦 | 그대로 |
| 3 | T-12 시작을 2025-12-30 으로 | 12-30 ~ | 12-30 ~ | 12-30 ~ | 12-30 ~ (시작은 맞닿아 있었음) |
| 4 | T-10 끝을 01-01 로 줄임 | 밖으로 나감, 확인 뒤 ~ 01-01 | ~ 01-01 | ~ 01-01 따라 줄어듦 | 그대로 |

- 1, 2, 3: 사람이 화면에서 하면 바꾸기 전에 `cascadeDates` 팝업("상위 2개의 끝 날짜가 바뀌어요", 01-02 → 01-03, 계속 · 그만둠). 팝업의 재료는 `needs_confirm` 응답의 `changes`, 계속을 누르면 `confirm` 을 붙여 다시 보냄. AI 가 명령으로 하면 팝업 없이 바꾸고 기록과 화면 알림
- 4: `shrinkOutside` 와 `cascadeDates`. 화면은 팝업("하위도 맞춤 · 그만둠"), AI 는 사람에게 먼저 묻고 `--confirm shrinkOutside` 로 다시(명령에서는 `cascadeDates` 를 묻지 않으므로 붙일 필요 없음)

### 2. 알림 설정 (`config.json` 의 `notices`)
| 종류 | 언제 | `ask` (기본) | `notify` | `off` |
|---|---|---|---|---|
| `cascadeDates` | 고친 티켓 말고 다른 티켓의 기간도 바뀜(늘든 줄든) | 화면: 바꾸기 전 팝업 | 바꾸고 화면에 알림 | 바꾸기만 |
| `shrinkOutside` | 상위를 줄여 하위가 밖으로 나감 | 누구에게나 `needs_confirm` | 하위를 맞추고 알림 | 하위를 맞추기만 |
| `rejectReason` | 확인 필요 → 진행 중(반려) | 이유 한 줄 필수, 화면이 먼저 물음 | 없음 | 이유 없어도 됨 |
| `evidenceForReview` | 확인한 것, 못 한 것이 빈 채 확인 필요로(AI 가 끝남으로 바로 옮길 때도) | 누구에게나 `needs_confirm` | 옮김(승인 · 새로 끝난 일 항목의 근거 줄에 "확인한 것 0건 · 못 한 것 0건") | 그냥 옮김 |
| `approveDone` | AI 가 사람 확인 칸이나 끝남 칸으로 올림 | 사람 확인 칸에서 사람의 승인을 기다림(내 차례의 승인) | 바로 끝남, 새로 끝난 일로 알림 | 바로 끝남, 기록에만 |

- 명령에는 팝업이 없어 `cascadeDates` 의 `ask` 를 `notify` 처럼 다룸. 나머지 셋의 `ask` 는 명령에도 그대로(확인 표시 없으면 거절). 기록은 설정과 상관없이 늘 남고, `off` 는 화면 알림만 끔
- `approveDone` 은 확인 표시(`confirm`)가 아니라 끝난 일을 누가 끝내는지를 정함. `notify` · `off` 에서 자동으로 끝내는 조건 셋: AI 가 올림(사람이 옮긴 카드는 그대로 둠), 근거 검사 통과, 그 티켓에 처리 안 된 사람의 고르기 · 답하기 없음
  - 고르기 · 답하기가 남은 일은 사람 확인 칸에 머묾(그 칸이 없으면 하는 중 칸). 답을 읽은 AI 가 다시 끝남으로 옮기면 같은 셈으로 끝남
  - `ask` 에서 AI 가 끝남으로 바로 옮기면 사람 확인 칸으로 감. 사람 확인 칸이 없는 보드는 `ask` 를 고를 수 없음
  - 사람의 승인(`ask`)에서 자동으로 바꾸는 순간, 사람 확인 칸에 있던 일 가운데 고르기 · 답하기가 남지 않은 것은 끝냄(`notify` 면 새로 끝난 일로 알림)
- 반려 이유와 근거도 "사람에게 묻고 진행하는 순간"이라 같은 자리에 둠. `rejectReason` 은 `ask` · `off` 둘만
- `cascadeDates` · `shrinkOutside` · `evidenceForReview` 의 `notify` 는 지금은 `off` 와 같게 돎(서버는 `ask` 인지만 봄, 위 표의 화면 알림은 아직 없음). 그래서 화면 · 명령으로 바꾸는 먼저 묻기 넷은 켜고 끄기 둘(`ask` · `off`)만 받고, 파일에 적힌 `notify` 는 지금 도는 대로 읽음
- 설정으로 끌 수 없는 규칙: 상위가 하위를 담음, 시작은 마감보다 늦지 않음, task 아래 금지, 단계 차례. 끄면 데이터가 깨짐

### 3. 그 밖의 규칙
| 규칙 | 지키는 곳 | 어기면 |
|---|---|---|
| task 아래에 티켓을 못 닮 | 서버 | `leaf_level` |
| 단계 차례: task 는 어느 단계 아래나, 나머지는 바로 아래 단계만. 마일스톤은 상위 없음. 상위는 비워도 됨 | 서버 | `level_not_allowed` |
| 단계 4~7개, 단계마다 한 낱말 번호와 글 이름, 첫째 `milestone`, 끝 `task` | 서버(설정을 읽을 때, Ⅳ-1) | 그 칸을 기본값으로 읽고 까닭을 찍음(점검이 짚음, 고칠 때까지 설정은 안 씀) |
| 상태 칸 3~7개, 시작 전 · 하는 중 1개 이상, 사람 확인 0~1개, 끝남 1개, 번호는 겹치지 않음, 사람 확인 칸이 없으면 `approveDone` 은 `ask` 가 아님 | 서버(시작할 때, `config.json` 을 다시 읽을 때, 명령 `config`) | 그 칸을 기본값으로 읽고 뜸 · 마지막 성한 판을 쓰고 화면에 오류 · `invalid_field` 와 까닭 |
| 규칙은 칸의 종류를 봄: 새 티켓은 첫 시작 전 칸, 사람 확인 → 끝남은 승인, 사람 확인 → 하는 중은 반려, 끝남 → 하는 중을 이유와 함께 옮기면 되돌리기(반려와 같은 기록), 끝남 종류는 끝난 때를 채움 | 서버 | |
| 참여자: 사람은 `me` 하나, 번호 겹침 · 빈 이름 없음, 색은 자리나 CSS 색, 맡기기는 맡긴 데가 없고 빠지지 않은 다른 AI 역할에게, 넘김은 빠지지 않은 다른 AI 역할에게, 빠지지 않은 AI 역할 하나 이상 | 서버(시작할 때, `config.json` 을 다시 읽을 때, 명령 `people`) | 그 칸을 기본값으로 읽고 뜸 · 마지막 성한 판을 쓰고 화면에 오류 · `invalid_field` 와 까닭 |
| 새 역할 번호는 영어 소문자 2~16자(못 쓰는 번호 여덟), 이름은 12자 안의 한 줄. 마지막 AI 역할과 다른 역할을 맡은 역할은 못 뺌, 뺄 때는 넘겨받을 역할을 꼭. 뺀 역할로는 못 들음 | 서버(명령 `people`, 듣기) | `invalid_field` · `not_found` · `role_removed` 와 까닭 |
| 역할의 하는 일은 한 줄 1~60자, 역할 정의는 이름 꼴(Ⅲ). 손으로 고친 값이 틀려도 보드는 뜨고 그 칸만 없는 것으로 읽음 | 서버(명령 `people`, 설정을 읽을 때) | `invalid_field`(`about_format` · `harness_format`) · 읽을 때는 그 칸만 뺌 |
| 설정에 없는 칸의 티켓(손으로 고쳐 빠진 칸) | 서버(점검) · 화면 | 점검이 "없는 상태"를 짚고, 화면과 그리기는 맨 끝 "없는 칸"에 둠 |
| 스프린트: 200개까지, 번호는 `s1` 꼴로 겹치지 않음, 이름은 12자 안의 한 줄, 시작 ≤ 끝, 기간끼리 겹치지 않음 | 서버(시작할 때, `config.json` 을 다시 읽을 때, 명령 `sprint` · `PATCH /api/config`) | 읽을 때는 그 칸을 빈 목록으로 읽고 뜸(점검이 짚음, 고칠 때까지 설정은 안 씀) · 쓸 때는 `invalid_field` 와 까닭(Ⅴ-1) |
| 스프린트에는 task 만, 있는 스프린트만(손으로 고쳐 빠진 스프린트를 가리키는 카드 포함) | 서버(만들기 · 고치기) · 점검 | `invalid_field`(`details.field` 는 `sprint`) · 점검이 짚음 |
| 보드 점검: 설정, 파일 모양과 값의 꼴, 칸 값, 상위 연결과 단계 차례, 날짜(시작 ≤ 마감, 상위 기간 안), 상위 고리, 그림 파일이 있는지 · WebP 인지, 파일 하나가 한도 안인지, 심볼릭 링크 | 서버(뜰 때 한 번, 기록이 `check.everyEdits` 건 쌓일 때마다, 알린 문제가 남은 동안은 쓰기마다) · 명령 `doctor` | 고치지 않고 알림(`board.checked`, 문제의 `code` 는 오류 코드와 같은 낱말) |
| 승인하는 사람을 서버가 가리지 않음. 사람이 대화에서 한 승인을 AI 가 옮겨 적는 길(`decide` 와 같음)이 있어야 해서 | 스킬 | 기록의 `by` 로 남음 |
| 명령으로 다는 댓글은 물음과 알림을 밝힘. 물을 때는 받는 사람도 | 서버(명령) · 스킬 | `bad_request` |
| 깨어나면 기다리기를 다시 걺. 쓰기는 파일 대신 명령으로 | 스킬 | 화면에 "듣는 AI 없음" · 파일 직접 고침은 `file.changed` 로 받고 다시 셈 |
| 정하실 것은 사람이 고름. AI 는 사람의 말을 `decide` 로 옮기기만 | 스킬 | 서버는 가리지 못함 |
| 사람에게 온 물음의 답은 사람이 함. AI 는 사람이 대화에서 한 말을 `answer` 로 옮기기만 | 스킬 | 서버는 가리지 못함. 옮겨 적은 참여자는 댓글의 `writtenBy` 로 남음 |
| `needs_confirm` 이면 사람에게 묻고 `--confirm` 으로 다시. 근거가 없으면 근거부터 채움 | 스킬 | 서버가 거절 |

## Ⅶ. 판 번호와 바꾸는 법
- 판 번호는 세 곳: 이 문서 맨 위, `config.json` 의 `spec`, `GET /api/health` 와 `/api/board` 와 `--json` 출력의 `spec`
- 칸, 이벤트 종류, 오류 코드를 더할 때: 판 번호 그대로. 선택 칸으로만 더하고, 없을 때의 값을 이 문서에 적음. 읽는 쪽은 모르는 칸을 무시함. 다시 쓸 때 모르는 머리 칸, 절, JSON 칸을 지우지 않고 남김(작업 순서의 꼬리만 빼고, Ⅳ-3)
- 이름이나 뜻을 바꾸거나 칸을 뺄 때: 판 번호 + 1. 서버가 시작할 때 보드 폴더를 한 번 옮겨 씀(옮기기 전 `run/backup-<옛 판>/` 에 사본). `events.jsonl` 의 옛 줄은 안 고치고, 읽는 쪽이 옛 모양도 읽음. 서버보다 새 판의 보드 폴더는 읽기만 함(`spec_too_new`)
- 고치는 차례: 이 문서(판 번호와 바뀐 것 한 줄) → 시험 → 코드

판마다 바뀐 것:
- 판 1: 첫 판
- 판 2: 상태 칸 설정(`statuses`)과 끝난 일의 확인 방식(`notices.approveDone`). 판 1 보드는 옮겨 쓰지 않고 그대로 읽고 씀(칸이 없으면 기본 넷, 확인 방식이 없으면 `ask`)
  - 기본과 다른 칸(번호나 종류)을 저장하는 순간 그 보드의 `config.json` 의 `spec` 이 2. 판 1 의 도구는 그 보드를 읽기만 해서 모르는 칸의 카드를 흩뜨리지 않음. 이름만 바꾼 칸은 판 1 그대로
  - 대화창 그림 조각의 `data-spec="1"`(Ⅴ-4)은 조각의 모양 번호라 그대로
- 판 2 에 더하기만 한 것(판 번호 그대로): 역할 연결. `people[]` 의 `color` 자리 이름 · `host` · `handover`, 봉투의 `for`, `run/received.json`, `POST /api/people`, 보드 답의 `waiting`. 옛 보드는 옮겨 쓰지 않음(`people` 칸이 없으면 옛 다섯, `for` 칸이 없는 옛 기록은 모든 대화의 맥락으로 찍힘)
  - 판을 올리지 않은 까닭: 파일과 JSON 의 모양은 그대로이고, 뜻이 좁아진 것은 `defaultSession`(받을 역할이 없는 일에만) 하나. 옛 도구가 새 보드를 읽어도 모르는 칸을 무시하고 지금 차례로 받을 뿐 깨지지 않음. 옛 화면은 자리 이름(`role-1`)을 색으로 못 그려 그 역할의 색이 빔
- 판 2 에 더한 칸(판 번호 그대로): `run/server.json` 과 `GET /api/health` 의 `token`(Ⅴ-2). 이 칸이 생기기 전에 뜬 서버의 파일에는 없어서, 도구를 바꾼 뒤에는 떠 있던 서버를 다시 띄워야 명령이 그 서버를 씀
- 판 2 에 더한 칸(판 번호 그대로): 역할의 하는 일 · 역할 정의(`people[].about` · `harness`, Ⅳ-1), `POST /api/people` 의 action `harness` · `about` 과 까닭 이름 `harness_format` · `about_format`(Ⅴ-1), 명령 `people` 의 옵션과 줄 끝(Ⅴ-2), 듣기 시작할 때의 역할 줄과 보내는 JSON 의 `roles`(Ⅴ-3), 훅 글의 역할 줄. 옛 도구는 두 칸을 모르는 칸으로 두고(다시 쓸 때도 남김) 쓰지 않음
- 판 2 에 더한 것(판 번호 그대로): AI 가 사람이 읽는 글의 낱말 대신 알아보는 영어 열쇠. 오류 코드 `role_removed`(뺀 역할로 듣기를 걸 때와 듣던 역할이 빠져 끊길 때. 예전에는 걸 때 `bad_request`, 끊길 때 종료 0 의 맺는 줄), 기다리기 · 감시의 오류 한 줄(Ⅴ-1), 댓글 깨운 줄의 끝 괄호 `ask:` · `note:`(Ⅴ-3), `init --json` 의 `ongoing` 과 `people --json` 의 `talk`(Ⅴ-2). 도구를 바꾼 뒤에도 떠 있던 옛 서버는 끊길 때 예전 맺는 줄을 보냄(다시 띄우면 오류 한 줄)
- 판 2 에 더한 칸(판 번호 그대로): 설정의 `lang`(Ⅳ-1), 보드 답 · 화면 줄 `config` · `config --json` 의 `lang`(Ⅴ-1 · 2). 옛 도구는 모르는 칸이라 무시하고 한국어로 보이며, 다시 쓸 때 칸을 지우지 않음
- 판 2 에 더한 것(판 번호 그대로): 들어온 길(Ⅳ-5). `run/origin.jsonl` 과 `write.lock` 의 표시, 보드 답의 `fromFile`, 기록 · 댓글의 `origin: "file"`, `turn --json` 의 `fromFile`, `people --json` 의 `fromFile`, `openticket file:` 줄(Ⅴ-2 · 3). 기록 · 댓글 파일의 모양은 그대로. 표시가 생기기 전의 보드는 처음 뜰 때 한 번 새로 시작하고 그때까지의 글은 파일에 있던 글(Ⅳ-5 의 판을 올리기 전의 보드). 옛 도구는 `origin.jsonl` 을 모르는 파일로 두고 표시 없이 씀(그 판으로 쓴 글은 새 도구에서 파일에 있던 글)
- 판 2 에서 받는 값을 좁힌 것(파일과 JSON 의 모양은 그대로라 판 번호 그대로): `llm` · `api` 는 세션 번호로 못 씀(Ⅴ-1 · 3), `config.local.json` 의 `port` 는 0~65535 의 정수(Ⅳ-1), 머리 칸 이름으로 객체가 물려받는 이름은 못 씀(Ⅳ-3), 가리키기는 있는 티켓만(Ⅴ-1), 상위도 있는 티켓의 번호만(Ⅳ-2. 물려받는 이름이나 번호가 아닌 값은 없는 상위)
- 판 2 에 더한 것(판 번호 그대로): 화면 · 명령에서 바꾸는 설정. `GET /api/config`, `PATCH /api/config` 의 `lang` · `levels`(이름만) · 먼저 묻기 넷 · `wake` · `check` · `content` · `dryRun` 과 답의 `changed` 새 칸 · `moved[].archived` · `tooLarge` · 까닭 이름(`details.reason`), 보드 답 `delivery` 의 `allowed` · `fileMode` · `hasLlmCommand` · `hasApiUrl`(Ⅴ-1), 명령 `config` 의 옵션 여덟과 `--lang`, `init --lang`(Ⅴ-2), `config.changed` 의 새 칸(Ⅳ-4). 옛 도구는 모르는 칸이라 무시함
- 판 2 에 더한 것(판 번호 그대로): `PATCH /api/config` 의 `base` 와 오류 코드 `conflict`(Ⅴ-1 · Ⅴ-5), `GET /api/config` 의 `lastChange`, 티켓 답의 `brokenFile`, `turn --json` 의 `brokenFiles`, `people --json` 의 `withheld`(Ⅴ-2). 옛 도구는 모르는 칸이라 무시함(옛 서버는 `base` 를 모르는 칸으로 거절)
- 판 2 에 더한 것(판 번호 그대로): 듣는 대화 목록의 쓰기로 안 대화(`mode` 없는 쉬는 중 줄, Ⅳ-5), 보내는 JSON 의 `roles[].session` 과 `llm` 명령의 `OPENTICKET_SESSION`, 명령 · 훅 글이 읽는 `OPENTICKET_SESSION`, 못 믿는 번호와 `llm` 명령의 `OPENTICKET_DELIVERY`, `config.local.json` 의 `deliverWake`(Ⅳ-1 · Ⅴ-2 · Ⅴ-3). 옛 도구는 `mode` 없는 줄을 그대로 읽고(읽을 때의 꼴이 받음), 모르는 칸은 무시함. 듣는 대화 목록 줄의 표시 `mark` 와 `origin.jsonl` 의 쓴 차례 줄 `{"listeners", "mark"}`(Ⅳ-5): 새 도구는 표시 없는 옛 줄 · 지난 차례의 줄을 버림(다시 듣거나 쓰면 생김), 옛 도구는 차례 줄을 모르는 줄로 건너뜀
  - `config.changed` 의 받는 곳을 첫 AI 역할에서 받는 곳 없이(`for` 없음)로 바꿈: 모양은 그대로라 판 번호 그대로. 옛 기록의 `for` 는 그대로 읽음
- 판 2 에 더한 것(판 번호 그대로): 스프린트. 설정의 `sprints`(Ⅳ-1), 티켓의 `sprint`(Ⅳ-2 · 3), 보드 답 · 화면 줄 `config` · `GET /api/config` 의 `sprints`, 카드의 `sprint`, 만들기 · 고치기의 `sprint`, `PATCH /api/config` 의 `sprints` · `base.sprints` · 답의 `cleared` · 까닭 이름 넷과 `sprints_changed`(Ⅴ-1), 명령 `sprint` 와 `new` · `set` · `list` 의 `--sprint`(Ⅴ-2), `config.changed` 의 `sprints`(Ⅳ-4)
  - 판을 올리지 않은 까닭: 선택 칸만 더했고 이름 · 뜻을 바꾼 칸이 없음. 스프린트를 안 쓰는 보드는 파일이 그대로(카드 답에만 `sprint: null` 이 더해짐). 옛 도구가 새 보드를 읽으면: 설정의 `sprints` 는 모르는 칸이라 무시하고 설정을 다시 쓸 때도 남김, 티켓 파일의 `sprint` 머리 칸은 모르는 칸으로 남김(다시 쓰면 머리의 끝으로 옮겨 씀), 기록의 `fields: ["sprint"]` 는 칸 이름 그대로 보이고 `config.changed` 의 `sprints` 는 바뀜 토막 없이 보임. 옛 도구로 만든 task 는 스프린트 없는 일. 옛 서버는 `sprint` · `sprints` · `base.sprints` 를 모르는 칸으로 거절(도구를 바꾼 뒤에는 떠 있던 서버를 다시 띄움)
  - 만들기에 `sprint` 칸이 없는 task 를 오늘이 든 스프린트로 넣는 일을 명령 `new` 에서 만들기(서버)로 옮김(Ⅴ-1): 화면에서 '전체'를 고르고 만든 카드도 같은 규칙. 모양은 그대로라 판 번호 그대로. 도구를 바꾼 뒤에도 떠 있던 옛 서버는 칸이 없으면 스프린트 없이 만듦(다시 띄우면 이 규칙)
- 판 2 에서 들어온 길의 열쇠를 고친 것(판 번호 그대로): 리눅스에서 만든 때를 받는 컴퓨터인지 홈 폴더만이 아니라 `/proc` 로도 봄(Ⅳ-5). 만든 뒤로 그대로인 홈 폴더(새 컨테이너 · CI · 새 계정)에서 쓰던 리눅스 보드와, 홈 폴더를 못 읽는 컴퓨터의 만든 뒤로 그대로인 보드 폴더(statx 가 되고 `/proc` 를 읽는 리눅스)만 열쇠가 바뀌어 판을 올린 뒤 처음 한 번 새로 시작함(Ⅳ-5 의 판을 올리기 전의 보드. 도구를 바꾼 뒤에는 떠 있던 서버를 다시 띄움). 맥 · 윈도와 그 밖의 리눅스 보드는 열쇠가 그대로
- 판 2 에서 싣는 값을 좁힌 것(모양은 그대로라 판 번호 그대로): `config.changed` 와 설정 바꾸기 답의 `changed` 에 실리는 `statuses` · `levels` · `people` 도 `sprints` 처럼 줄마다 Ⅳ-1 의 칸만, 글 값만, 이름 · 번호는 한도까지(Ⅳ-4). 옛 기록에 실린 다른 칸 · 긴 값은 그대로 읽음. 칸 목록을 고쳐 써도 같은 `id` 의 줄 안의 모르는 칸은 남김(Ⅳ-1)
