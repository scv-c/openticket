# 명령

Open ticket의 명령은 AI가 쓰지만 내가 터미널에서 직접 쳐도 되고, 내 터미널에서 친 명령은 내가 한 일로 기록돼요. `openticket`이라는 짧은 이름으로 부르는 법은 [빠른 시작](quick-start.md)에 있어요.

서버가 꺼져 있어도 읽기와 쓰기는 보드 폴더의 파일로 바로 돼요. `url`, `point`, `wait`, `watch`는 서버가 떠 있어야 돼요.

## 공통 옵션과 종료 코드

| 옵션 | 하는 일 |
|---|---|
| `--json` | 결과를 한 줄 JSON으로 찍어요 |
| `--as <참여자>` | 누구로 쓰는지 정해요. AI는 쓰는 명령에 붙이고, 내 터미널에서 칠 때는 없어도 내가 한 일로 기록돼요 |
| `--board <보드 폴더>` | 쓸 보드 폴더를 정해요. 없으면 지금 폴더에서 위로 `openticket/`을 찾아요 |
| `--confirm <알림 종류>` | 쓰는 명령이 확인이 필요하다며 멈췄을 때, 사람에게 물은 뒤 출력이 알려 준 종류를 붙여 다시 해요. 여럿이면 되풀이해요 |

| 종료 코드 | 뜻 |
|---|---|
| 0 | 성공 |
| 1 | 실패 |
| 2 | 명령을 잘못 씀 |
| 3 | 확인이 필요함 |

오류에는 사람이 읽는 한 줄과 함께 끝 괄호에 코드가 붙어요.

| 오류 코드 | 종료 코드 | 뜻 |
|---|---|---|
| `bad_request` | 2 | 몸통이나 인자 모양이 틀림 |
| `invalid_field` · `invalid_dates` | 1 | 칸 값이 규격 밖 · 시작이 마감보다 늦음 |
| `not_found` | 1 | 없는 티켓, 그림, 스프린트 |
| `needs_confirm` | 3 | 사람의 확인이 필요함 |
| `broken_file` | 1 | 티켓 파일 모양이 틀려 고쳐 쓸 수 없음 |
| `locked` | 1 | 다른 곳이 보드에 쓰는 중, 또는 서버가 이미 떠 있는데 `serve` |
| `conflict` | 1 | 판을 연 사이 다른 곳이 바꿔 써서 쓰지 않음 |
| `role_removed` | 1 | 뺀 역할로 듣기를 걺, 또는 듣던 역할이 빠져 기다리기 · 감시가 끊김 |
| `reason_required` · `level_not_allowed` · `leaf_level` | 1 | 되돌리는 이유 없음 · 단계 차례에 안 맞는 상위 · task 아래에 달려 함 |
| `spec_too_new` | 1 | 보드 폴더가 서버보다 새 판(읽기만 됨) |
| `server_down` | 1 | 서버가 꺼져 있거나 닿지 않음 |
| `too_large` · `unsupported_type` | 1 | 그림이나 글이 너무 큼 · 그림이 아님 |
| `internal` | 1 | 서버나 명령 안의 오류 |

## 띄우기

| 명령 | 하는 일 |
|---|---|
| `init [--sample] [--lang ko\|en] [--port <n>] [--no-skill] [--no-preview] [--no-hook]` | 보드 폴더를 만들고 프로젝트에 스킬, 미리보기 설정, 훅을 깔아요. 이미 있는 것은 그대로 둬요. `--lang`은 새 보드의 언어(없으면 한국어), `--port`는 새 보드의 서버와 미리보기 포트(없으면 4519)예요. 보드가 이미 있으면 둘 다 무시돼요 |
| `serve [--port <n>] [--allow-delivery]` | 서버를 띄워요. `--allow-delivery`는 `config.local.json`의 명령이나 주소로 보내기를 허락해요 |
| `url` | 이 대화의 미리보기 주소(`?session=…`으로 끝남)를 찍어요 |
| `hook prompt` | 보드가 있으면 규칙과 지금 상태를 서너 줄로 찍어요. Claude Code가 내 말마다 훅으로 부르는 명령이에요 |

`serve --allow-delivery`로 무엇이 켜지는지는 [내 봇에 붙이기](bot.md)에 있어요.

## 옮겨 오기

| 명령 | 하는 일 |
|---|---|
| `survey [--since <날짜>] [--max <줄 수>]` | 이미 진행 중인 프로젝트를 보드로 옮길 재료(폴더, 문서, git 이력)를 모아 찍어요. 읽기만 해요 |
| `import --from <JSON 파일 또는 -> [--dry-run]` | 초안 여러 장을 한 번에 만들어요. `--dry-run`은 쓰지 않고 나무만 보여 줘요 |

Open ticket 스킬은 AI가 초안을 사람에게 먼저 보여 주고, 좋다는 답을 받은 뒤에만 들여오게 해요.

## 점검 · 그림

| 명령 | 하는 일 |
|---|---|
| `doctor` | 보드를 점검해요: 파일 모양, 상위 · 단계 · 날짜, 그림이 WebP인지, 한도를 넘는 파일 |
| `webp <그림 파일>... \| --all` | PNG를 WebP로 바꿔 옆에 둬요(보드의 한도를 넘으면 줄임). `--all`은 보드의 옛 그림을 한 번에 |

점검은 고치지 않고 문제만 알려요.

## 설정

| 명령 | 하는 일 |
|---|---|
| `config` | 지금 설정을 한 줄씩 찍어요: 칸, 끝난 일의 확인, 언어, 먼저 묻기 넷, 깨우기 지연, 자동 점검, 파일 하나의 한도, 단계 |
| `config --lang ko\|en` | 언어를 바꿔요 |
| `config --approve-done ask\|notify\|off` | 끝난 일의 확인 방식을 바꿔요 |
| `config --cascade-dates\|--shrink-outside\|--reject-reason\|--evidence-for-review ask\|off` | 먼저 묻기 넷을 켜고 꺼요 |
| `config --debounce-ms <0~60000>` · `--every-edits <0~1000>` · `--max-bytes <65536~10485760>` | 깨우기 지연(밀리초), 자동 점검(기록 n건마다, 0이면 끔), 파일 하나의 한도(바이트) |
| `config --from <JSON 파일 또는 ->` | 상태 칸과 단계 이름을 바꿔요(`{"statuses": [...], "moves": {...}, "levels": [...]}`) |
| `config … --dry-run` | 바꾸지 않고 바꿀 것만 보여 줘요 |

화면의 보드 설정에서 하는 일과 같아요. 무엇을 고를 수 있는지는 [설정](settings.md)에 있어요.

## 역할

| 명령 | 하는 일 |
|---|---|
| `people` | AI 역할을 봐요 |
| `people add <번호> <이름> [--host <역할>] [--harness <이름>] [--about <글>]` | 역할을 더해요 |
| `people rename <번호> <이름>` | 이름을 바꿔요 |
| `people host <번호> <역할>` · `people host <번호> --none` | 대신 받기: 다른 역할의 대화가 이 역할의 일을 받게 해요 · 풀어요 |
| `people harness <번호> <이름>` · `people harness <번호> --none` | 역할 정의(에이전트 · 스킬 이름)를 적어요 · 지워요 |
| `people about <번호> <글>` · `people about <번호> --none` | 하는 일(한 줄)을 적어요 · 지워요 |
| `people remove <번호> --to <역할>` | 역할을 빼요. `--to`는 그 일을 넘겨받을 역할이에요 |

역할을 나누고 대화를 정하는 법은 [역할과 대화](roles.md)에 있어요.

## 스프린트

| 명령 | 하는 일 |
|---|---|
| `sprint` | 스프린트를 시작 차례로 한 줄씩 찍어요. 오늘이 든 스프린트 끝에는 `· 지금`이 붙어요 |
| `sprint add <이름> --start <날짜> --due <날짜>` | 스프린트를 더해요. 번호(`s1`, `s2` …)는 명령이 매겨요 |
| `sprint set <번호> [--name <이름>] [--start <날짜>] [--due <날짜>]` | 이름이나 기간을 고쳐요 |
| `sprint remove <번호>` | 스프린트를 빼요. 그 스프린트의 카드는 스프린트 없는 일로 돌아가요 |
| `sprint … --dry-run` | 바꾸지 않고 바꿀 것만 보여 줘요. 빼기에서는 돌아갈 카드도 보여 줘요 |

```
$ openticket sprint
s1 1주차 2026-11-30 ~ 2026-12-06 · 지금
s2 2주차 2026-12-07 ~ 2026-12-13
$ openticket sprint remove s2 --dry-run
바꿀 것(아직 안 바꿈): 스프린트 뺌 2주차(s2)
스프린트 없는 일로 돌릴 티켓 2장: T-13, T-14
```

카드는 `new`와 `set`의 `--sprint <번호>`로 스프린트에 넣고, `--sprint none`으로 빼요. `list --sprint <번호|none>`으로 걸러 봐요. `new`로 만든 task는 `--sprint`가 없으면 오늘이 든 스프린트로 들어가요. 오늘이 든 스프린트가 없으면 스프린트 없이 만들어져요. 스프린트에는 task만 들어서, 다른 단계에 `--sprint`를 붙이면 거절돼요.

화면의 보드 설정에서 하는 일과 같아요. 규칙은 [설정](settings.md#스프린트)에 있어요.

## 읽기

| 명령 | 하는 일 |
|---|---|
| `list [--status --owner --level --parent --sprint --archived]` | 티켓 목록. 보드에 없는 칸, 참여자, 단계, 상위 티켓, 스프린트로 거르면 빈 목록 대신 거절해요(`openticket: 없는 상태: QA (invalid_field)`) |
| `show <id>` | 티켓 한 장을 댓글과 함께 |
| `turn [--all]` | 내 차례(`--all`이면 참고까지) |
| `events [--since <n> --ticket <id>]` | 기록 |
| `point` | 누가 어느 카드를 보고 있는지 |
| `draw board\|gantt\|turn\|ticket <id> --format html\|md\|text` | 대화창에 그릴 보드 · 일정 · 내 차례 · 티켓. 미리보기 창이 없을 때 대화창에 보드를 그려요 |

## 쓰기

| 명령 | 하는 일 |
|---|---|
| `new <단계> <제목> [--parent --owner --start --due --sprint]` | 티켓 만들기 |
| `set <id> [--title --summary --owner --parent --start --due --sprint --archived \| --no-archived] [--from <JSON 파일 또는 ->]` | 티켓 칸 고치기 |
| `move <id> <칸 번호 또는 종류 이름> [--reason <글>]` | 다른 칸으로 옮기기 |
| `step <id> add <글> \| done <n> \| undo <n>` | 작업 순서 더하기 · 끝냄 · 되돌림 |
| `check <id> <글> [--image <n>]... [--unverified]` | 확인한 것(`--unverified`면 확인 못 한 것) 적기 |
| `attach <id> <그림 파일> [--name <이름>]` | 그림 붙이기(PNG는 WebP로 바꿔 붙임) |
| `comment <id> <글> (--ask 또는 --note) [--to <참여자>]... [--reply-to <n>]` | 댓글. 물음은 `--ask`, 알림은 `--note` |
| `ask <id> --from <JSON 파일 또는 ->` | 정하실 것 올리기 |
| `decide <id> <key>` | 사람이 대화에서 고른 것을 옮겨 적기 |
| `answer <id> <n> <답>` | 사람이 대화에서 한 답을 물음 댓글 #n에 옮겨 적기 |
| `point <id>` | 보고 있는 카드 바꾸기 |

`decide`와 `answer`는 사람이 대화에서 한 말을 AI가 보드에 옮겨 적는 것뿐이에요. 사람은 화면에서 고르거나 답해요.

## 듣기

| 명령 | 하는 일 |
|---|---|
| `wait [--since <n>]` | 한 번 기다려요. 깨우는 일이 오면 줄을 찍고 끝나요 |
| `watch` | 끝나지 않고 계속 기다려요 |

AI가 쓰는 명령이에요. 대화의 번호는 `CLAUDE_CODE_SESSION_ID`에서, 없으면 `OPENTICKET_SESSION`에서 읽어요.

모든 명령과 출력은 [skills/openticket/references/commands.md](https://github.com/scv-c/openticket/blob/main/skills/openticket/references/commands.md)에 있어요. AI가 읽으려고 쓴 글이에요.
