# 규칙과 오류 코드

서버가 지키는 규칙은 어기면 명령이 거절된다. 스킬이 지키는 규칙(사람이 고름, 묻고 나서 확인, 다시 걸기)은 SKILL.md 에 있다.

## 단계

- 차례: `milestone`(마일스톤) › `epic` › `feature` › `task`. 보드 설정 `config.json` 의 `levels` 로 바뀔 수 있음(첫째는 늘 `milestone`, 끝은 늘 `task`, 4~7개). 명령 · 화면으로는 이름만 바꿈(`config --from -` 의 `levels`, 번호 · 차례 · 수는 그대로. SKILL.md 16장)
- task 는 맨 아래: task 아래에 티켓을 달면 `leaf_level`
- task 는 어느 단계 아래에나 달 수 있음. 나머지는 바로 위 단계 아래에만(feature 는 epic 아래). 어기면 `level_not_allowed`
- 마일스톤은 상위가 없음. 상위는 비워도 됨
- 번호: 마일스톤은 `M-1`, 나머지는 `T-12`. 서버가 매기고 다시 쓰지 않음. 단계를 바꿔도 번호와 파일 이름은 그대로

## 날짜

셈하는 날짜는 시작(`start`)과 마감(`due`)뿐. 날짜는 `YYYY-MM-DD`.

- 상위의 기간은 늘 하위의 기간을 담는다
- 하위를 늘리면 상위가 따라 늘고, 그 위도 차례로 확인한다
- 하위가 줄면: 상위의 그쪽 끝이 하위들의 끝과 맞닿아 있었으면 따라 줄고, 사람이 일부러 넓게 잡아 둔 끝은 그대로 둔다
- 상위를 직접 줄여 하위가 밖으로 나가면 `needs_confirm`(`shrinkOutside`). 사람이 받아들이면 하위를 상위 기간 안으로 자른다
- 시작이 마감보다 늦으면 `invalid_dates`

예: M-1 은 사람이 01-10 까지 넓게 잡아 둠

| 한 일 | T-12 (task) | T-10 (feature) | T-1 (epic) | M-1 |
|---|---|---|---|---|
| 처음 | 01-01 ~ 01-02 | 01-01 ~ 01-02 | 01-01 ~ 01-02 | 01-01 ~ 01-10 |
| T-12 끝을 01-03 으로 | ~ 01-03 | ~ 01-03 늘어남 | ~ 01-03 늘어남 | 그대로 |
| T-12 끝을 01-02 로 되돌림 | ~ 01-02 | ~ 01-02 따라 줄어듦 | ~ 01-02 따라 줄어듦 | 그대로 |
| T-10 끝을 01-01 로 줄임 | 확인 뒤 ~ 01-01 | ~ 01-01 | ~ 01-01 따라 줄어듦 | 그대로 |

- AI 가 명령으로 날짜를 바꾸면 함께 바뀐 것이 출력 끝에 나온다: `· 함께 바뀜: T-10, T-1 마감 12-10 → 12-11`. 사람에게 그대로 알린다
- 쓰지 않고 함께 바뀔 것만 보려면 `openticket set <id> --from -` 에 `{"due": "2026-12-12", "dryRun": true}` 를 넣는다. 출력은 `T-12 고침: … · 함께 바뀜: …` 으로 같지만 파일은 안 바뀐다. 확인이 필요한 바뀜이면 dryRun 이어도 `needs_confirm` 이 오고, 그 답에 함께 바뀔 것이 이미 나온다

## 상태 칸

칸은 보드 설정 `config.json` 의 `statuses`(왼쪽부터 차례). 한 칸 = `{id, name, kind}`: `id` 는 티켓 파일의 `status` 값, `name` 은 화면 글, `kind` 는 규칙이 보는 종류.

| 종류 | 기본 칸 | 붙는 규칙 |
|---|---|---|
| `todo` 시작 전 | 할 일 | 새 티켓은 첫 시작 전 칸 |
| `doing` 하는 중 | 진행 중 | 반려 · 되돌리기는 첫 하는 중 칸으로 |
| `review` 사람 확인 | 확인 필요 | 들어올 때 근거 검사. 확인 방식이 `ask` 면 승인을 기다림 |
| `done` 끝남 | 끝남 | 끝난 때(`doneAt`)를 채움(나오면 비움) |

- 3~7칸. 시작 전 · 하는 중 1칸 이상, 사람 확인 0~1칸, 끝남 1칸. `id` 는 영어 소문자 한 낱말이고 겹치지 않음. 종류 이름과 같은 `id`(`done` 등)는 그 종류
- 명령의 상태(`move`, `list --status`, 들여오기 초안의 `status`)는 칸 `id` 나 종류 이름. 종류 이름은 그 종류의 첫 칸(`list --status` 는 그 종류의 칸 모두). 칸 이름(`검수`)이나 그 보드에 없는 종류(사람 확인 칸이 없는 보드의 `review`)는 거절된다: 셋 다 `없는 상태`(`invalid_field`). `list` 는 보드에 없는 `--owner` · `--level` · `--sprint` 의 값(`invalid_field`)과 `--parent` 의 티켓(`not_found`)도 거절
- 사람 확인 → 끝남은 승인, 사람 확인 → 하는 중은 반려. 반려는 이유 한 줄이 필요함(`move <id> doing --reason "<이유>"`). 끝남 → 하는 중을 이유와 함께 옮기면 되돌리기(반려와 같은 기록). 셋 다 사람이 함
- 확인한 것 · 못 한 것(`checks`)이 빈 채 일을 올리면(사람 확인이나 끝남으로) `needs_confirm`(`evidenceForReview`). 근거부터 채운다
- 보관은 상태가 아니다(`set <id> --archived`). 보관한 티켓은 보드와 "내 차례"에서 빠지고 `list --archived` 로 본다
- 칸은 사람이 말하면 `openticket config --from -` 로 바꾼다(SKILL.md 16장)

## 끝난 일의 확인 방식 (`notices.approveDone`)

AI 가 일을 사람 확인이나 끝남 칸으로 올리면 서버가 이 값대로 한다.

| 값 | 올린 일 | 사람의 차례 | 보고 |
|---|---|---|---|
| `ask` 사람이 승인 | 사람 확인 칸에서 승인을 기다림 | 승인 · 고르기 · 답하기 | 없음 |
| `notify` 자동으로 끝내고 보고 | 바로 끝남(서버의 자동 승인) | 고르기 · 답하기 | 화면과 훅 글의 '새로 끝난 일' |
| `off` 자동으로 끝내기만 | `notify` 와 같음 | 고르기 · 답하기 | 기록에만 |

- 자동으로 끝내는 조건 셋: AI 가 올림(사람이 옮긴 카드는 그대로 둠), 근거 검사 통과, 그 티켓에 처리 안 된 사람의 고르기 · 답하기가 없음
- 고르기 · 답하기가 남은 일은 사람 확인 칸(없으면 하는 중 칸)에 머묾. 답을 읽은 AI 가 다시 끝남으로 옮기면 같은 셈으로 끝남
- 물음 댓글은 받은 사람의 답글(`replyTo`), 또는 받은 사람이 그 뒤에 그 티켓에서 물은 쪽에게 단 새 댓글로 처리됨(물은 쪽이 앞서 그 사람에게 한 물음 모두). 사람이 대화에서 한 답은 AI 가 `answer` 로 옮겨 적어도 처리됨. 고르기는 사람이 대화에서 고른 것을 AI 가 `decide` 로 옮겨 적어도 처리됨
- 사람 확인 칸이 없는 보드는 `ask` 를 못 고름
- 사람의 승인에서 자동으로 바꾸는 순간, 사람 확인 칸에 있던 일 가운데 고르기 · 답하기가 남지 않은 것은 끝남(`notify` 면 새로 끝난 일로 알림)
- 새로 끝난 일에 안 오르는 것: 사람이 직접 끝남으로 옮긴 것, 들여오기로 넣은 끝난 일, `off` 로 끝난 것
- 새 보드(`init`)는 `notify`, 시연 보드(`init --sample`)와 이 값이 없는 옛 보드는 `ask`
- 사람이 말하면 `openticket config --approve-done <값>` 으로 바꾼다(SKILL.md 16장)

## 알림 설정 (`config.json` 의 `notices`)

| 종류 | 언제 | 명령에서 | 바꾸는 옵션 |
|---|---|---|---|
| `cascadeDates` | 고친 티켓 말고 다른 티켓의 날짜도 바뀜 | 묻지 않고 바꾸고 출력에 알림(`ask` 면 화면만 먼저 물음) | `--cascade-dates ask\|off` |
| `shrinkOutside` | 상위를 줄여 하위가 밖으로 나감 | `ask` 면 `needs_confirm` | `--shrink-outside ask\|off` |
| `rejectReason` | 반려 | `ask` 면 이유 필수(`reason_required`) | `--reject-reason ask\|off` |
| `evidenceForReview` | 근거 없이 일을 올림(사람 확인이나 끝남으로) | `ask` 면 `needs_confirm` | `--evidence-for-review ask\|off` |
| `approveDone` | AI 가 일을 올림 | 위의 '끝난 일의 확인 방식' | `--approve-done ask\|notify\|off` |

값은 `ask`(묻기) · `notify`(하고 알리기) · `off`(하기만). 기본은 `ask`(`approveDone` 만 새 보드에서 `notify`). 명령 `config` 와 화면의 보드 설정은 앞의 넷(먼저 묻기)을 `ask` · `off` 로, `approveDone` 을 셋 가운데 하나로 바꾼다. 파일에 적힌 `notify`(`cascadeDates` · `shrinkOutside` · `evidenceForReview`)는 지금 `off` 와 같게 돈다. 사람이 이 대화에서 말할 때만 바꾸고, 일이 막혔다고 끄지 않는다(SKILL.md 16장).

## 깨우기 지연 · 점검 · 한도 (`config.json` 의 `wake` · `check` · `content`)

| 칸 | 기본 | 뜻 | 바꾸는 옵션(받는 값) |
|---|---|---|---|
| `wake.debounceMs` | `3000`(3초) | 사람의 손짓(옮기기 · 날짜 · 담당 등)을 이만큼 묶어 한 번에 깨움. 댓글 · 승인 · 반려 · 고르기는 바로 | `--debounce-ms`(0~60000 밀리초) |
| `check.everyEdits` | `10` | 기록이 이만큼 쌓일 때마다 서버가 보드를 점검. `0` 이면 끔 | `--every-edits`(0~1000) |
| `content.maxBytes` | `1048576`(1MB) | 그림 · 티켓 · 댓글 파일 하나의 한도. 그림은 붙일 때 이 안으로 줄이고, 점검은 넘는 파일을 짚음 | `--max-bytes`(65536~10485760 바이트) |

그 칸이 없는 보드도 기본값으로 돈다. 명령 · 화면은 위 범위의 정수만 받는다(손으로 고친 값은 더 넓게 읽음). 점검을 켜거나 켠 채 주기 · 한도를 바꾸면 바로 한 번 점검한다. 바꾸는 것은 사람이 이 대화에서 말할 때만(SKILL.md 16장). 보드의 그림은 모두 WebP 다.

## 언어 (`config.json` 의 `lang`)

- `ko` · `en`. 칸이 없으면 `ko`. 화면 · 명령 · 깨운 줄 · 훅 글 · 오류의 글이 이 언어로 찍힌다. 가르는 열쇠(줄머리, 깨운 줄의 앞 다섯 토막, `(ask: …)` · `(note: …)`, 오류 코드, `--json` 의 칸)는 그대로(SKILL.md 0장)
- 새 보드는 `init --lang`, 있는 보드는 `config --lang`(SKILL.md 16장). 바꾸면 처음 이름 그대로인 칸 넷(`todo` · `doing` · `review` · `done`), 마일스톤, 나, 옛 역할 넷(`plan` · `web` · `server` · `legal`)의 이름도 함께 바뀐다. 사람이 지은 이름과 티켓 · 댓글의 글은 그대로
- 목록 밖의 값(손으로 적은 `zh-Hans` 등)은 영어로 보이고 값은 그대로 둔다. 점검이 `invalid_field` 로 짚음(`Unknown language: zh-Hans. Shown in English`)

## 오류 코드

실패하면 `openticket: <사람이 읽는 한 줄> (<코드>)` 가 찍힌다. `--json` 이면 `{"ok": false, "error": {"code", "message", "details"}}`.

| 코드 | 종료 | 뜻 | 할 일 |
|---|---|---|---|
| `bad_request` | 2 | 명령을 잘못 씀(옵션, 모양, `--ask`/`--note` 빠짐, 역할 모름, `없는 참여자`) | 메시지대로 고쳐 다시. 역할을 모르면 `--as <역할>`, 없는 역할이면 `openticket people` 로 봄 |
| `invalid_field` | 1 | 칸 값이 틀림(`details.field`). `없는 상태: …`, 설정 검사에 걸린 칸 · 확인 방식 · 역할의 번호 · 이름 · 맡기기 · 역할 정의 · 하는 일 · 빼기(까닭 한 줄). 설정 바꾸기는 `details.field`(`lang`, `notices.rejectReason`, `wake.debounceMs` 등)와 `details.reason`(`lang_unknown`, `notice_value`, `out_of_range`, `unknown_field` 등) | 값을 고쳐 다시(날짜는 `YYYY-MM-DD`, 상태는 `openticket config` 의 칸 `id` 나 종류 이름). 설정 · 역할이면 그 까닭으로 사람에게 되물음. 점검(`doctor`)이 짚은 자리 `.gitignore` · `.claude/…` 는 고치지 않고 사람에게 알림(SKILL.md 15장) |
| `invalid_dates` | 1 | 시작이 마감보다 늦음 | 날짜를 고치거나 사람에게 물음 |
| `not_found` | 1 | 없는 티켓 · 그림 · 역할, 또는 보드 폴더를 못 찾음 | 번호를 `list` · `people` 로 확인. 보드가 없으면 `init` 또는 `--board` |
| `needs_confirm` | 3 | 사람의 확인이 필요함(`details.kinds`, `details.changes`) | 사람에게 묻고, 받아들이면 `--confirm <종류>` 를 붙여 다시. `evidenceForReview` 는 묻지 않고 근거부터 채움(SKILL.md 9장). 그 알림을 꺼서 피하지 않음(SKILL.md 16장) |
| `reason_required` | 1 | 반려 이유가 없음 | 반려는 사람의 일. 사람에게 이유를 받음. `--reject-reason off` 로 풀지 않음(SKILL.md 16장) |
| `level_not_allowed` · `leaf_level` | 1 | 단계 차례에 안 맞는 상위 · task 아래 | 맞는 상위를 고르거나 단계를 바꿈 |
| `broken_file` | 1 | 티켓 파일 모양이 틀려 고쳐 쓸 수 없음(`details.path`, `line`. 댓글 번호가 앞 댓글보다 크지 않은 댓글 파일도), 또는 위로 찾은 보드 폴더가 이 프로젝트 밖을 가리키는 링크(`보드 폴더(…)가 이 프로젝트 밖을 가리키는 링크라 읽지도 쓰지도 않음. …`) | 사람에게 그 줄을 알림. 내가 직접 고친 것이면 되돌림. 보드 링크면 스스로 `--board` 를 붙이지 않고 사람이 그 보드를 쓰라고 할 때만(SKILL.md 19장의 3) |
| `locked` | 1 | 다른 곳이 보드에 쓰는 중, 또는 서버가 이미 떠 있음 | 잠시 뒤 다시. 서버가 떠 있으면 그대로 씀 |
| `role_removed` | 1 | 뺀 역할로 듣기를 걺, 또는 듣던 역할이 빠져 기다리기 · 감시가 끊김(`details.role` 뺀 역할, `details.to` 넘겨받은 역할) | 다시 걸지 않고 넘겨받은 역할로 들을지 사람에게 물음(SKILL.md 2장) |
| `server_down` | 1 | 서버가 꺼졌거나 닿지 않음 | `openticket url` 로 확인하고 띄움(SKILL.md 1장) |
| `spec_too_new` | 1 | 보드가 이 도구보다 새 판 | 읽기만 됨. 사람에게 도구를 새로 받으라고 알림 |
| `too_large` · `unsupported_type` | 1 | 그림이 줄여도 한도(기본 1MB)에 안 들거나 보낸 그림이 10MB 를 넘음 · PNG 나 WebP 가 아님 | PNG 로 붙이면 WebP 로 바꾸고 한도 안으로 줄임. JPEG · GIF 는 PNG 로 바꿔서. 그림이 아닌 자료(md · pdf 등)는 붙이지 않고 프로젝트 안의 경로를 댓글로(SKILL.md 13장의 3) |
