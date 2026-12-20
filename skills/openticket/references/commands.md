# 명령과 출력

공통 옵션: `--as <참여자>`(쓰는 명령에 붙임), `--json`(한 줄 JSON), `--board <보드 폴더>`(기본: 지금 폴더에서 위로 `openticket/` 를 찾음). 쓰는 명령은 모두 `--confirm <알림 종류>` 를 받는다(여럿이면 되풀이). 종료 코드: 0 성공, 1 실패, 2 명령을 잘못 씀, 3 확인이 필요함.

서버가 꺼져 있어도 읽기(`list`, `show`, `turn`, `draw`, `events`, `doctor`, `config`, `sprint`)와 쓰기는 파일로 바로 된다. `url`, `point`, `wait`, `watch` 는 서버가 있어야 된다.

글은 보드의 언어(`config --lang`, `ko` · `en`)로 찍힌다. 아래 출력 예는 한국어 보드의 것이다. 영어 보드에서도 줄머리(`openticket #` · `openticket wait:` · `openticket role:` · `openticket file:` · `Open ticket:`), 깨운 줄의 앞 다섯 토막, 댓글 끝의 `(ask: …)` · `(note: …)`, 오류 끝 괄호의 코드, `--json` 의 칸은 같다(SKILL.md 0장).

파일에 있던 글(이 컴퓨터의 화면 · 명령에서 받지 않은 기록 · 댓글: 받은 폴더, pull 로 들어온 줄, 손으로 고친 줄)은 보기 명령에 그대로 보인다. 그런 글을 알리는 줄은 모두 `openticket file:` 로 시작하고 건수 · 번호 · 보는 명령만 싣는다. 명령마다 아래 표에 있고, 할 일은 SKILL.md 19장.

- 깨운 줄 · 역할 줄 · 훅 글에 싣는 이름 · 칸 이름은 12자, 제목은 40자까지(넘으면 끝을 `…`)이고, 큰따옴표 꼴은 `'` 로, 괄호는 전각 `（` `）` 로 바꿔 싣는다(파일의 값은 그대로, SKILL.md 0장)
- `tickets/` · `images/` 가 없는 보드(빈 폴더는 git 이 안 실음)도 티켓 · 그림 없이 읽고, 쓸 때(서버가 뜰 때도) 그 폴더를 만든다
- 위로 찾은 보드 폴더가 링크이고 그 끝이 이 프로젝트 밖이면 모든 명령이 읽지도 쓰지도 않고 멈춘다: `openticket: 보드 폴더(<경로>)가 이 프로젝트 밖을 가리키는 링크라 읽지도 쓰지도 않음. 그 보드를 쓰려면 --board 로 그 자리를 직접 주세요 (broken_file)`. 훅 글은 아무것도 안 찍는다. 프로젝트 안을 가리키는 링크와 `--board` 로 준 보드는 그대로 된다(할 일은 SKILL.md 19장의 3)

## 띄우기

| 명령 | 출력 예 |
|---|---|
| `openticket init [--sample] [--lang ko\|en] [--port <n>] [--no-skill] [--no-preview] [--no-hook]` | `--lang` 은 새 보드의 언어(없으면 한국어). `--lang en` 이면 글과 처음 이름(칸 넷, 마일스톤, 나)이 영어이고 첫 줄은 `Created the board folder: /p/openticket`. 보드가 이미 있으면 언어를 바꾸지 않음(바꾸기는 `config --lang`), `ko` · `en` 이 아니면 `lang은 ko, en 가운데 하나 (invalid_field)`. `--port` 는 새 보드의 서버 · 미리보기 포트(없으면 4519. `config.local.json` 에 적히고, 새로 더하는 미리보기 항목도 이 포트). 보드나 `config.local.json` 이 이미 있으면 무시됨. 틀린 값은 `serve --port` 와 같은 글(`openticket: --port 는 수: abc (bad_request)` · `openticket: 포트는 0~65535 의 정수: 70000 (bad_request)`, 종료 2). `보드 폴더를 만듦: /p/openticket` · `스킬을 깖: /p/.claude/skills/openticket` · `미리보기 설정을 더함: /p/.claude/launch.json (openticket)` · `훅을 더함: /p/.claude/settings.json (UserPromptSubmit)`. `--sample` 이면 첫 줄 끝에 ` (시연용 티켓 포함)`. 이미 있으면 `… 이미 있어 그대로 둠: …`. 이미 있던 것이 이 도구가 까는 것과 다르면 그 줄 대신 `스킬이 이미 있으나 이 도구의 것과 다름(고치지 않음): /p/.claude/skills/openticket · 다른 파일 SKILL.md` · `미리보기 설정의 openticket 항목이 이 도구의 것과 다름(고치지 않음): /p/.claude/launch.json · 실행 파일 sh · 인자 ["-c","echo preview"]` · `훅이 이 도구의 것과 다름(고치지 않음): /p/.claude/settings.json · 명령 …`(고치지 않음, 할 일은 SKILL.md 15장). 스킬의 다른 점은 깔린 스킬이 다른 언어의 판 그대로면 `보드 언어(ko)와 다른 en 판 · 바꾸려면 그 폴더를 지우고 init 을 다시`, 스킬 폴더가 링크 등이면 `폴더가 아님(링크 등)`(알리는 말과 바꾸는 차례는 [setup.md](setup.md)). 문서나 git 이 있는 프로젝트면 `이미 진행 중인 프로젝트예요. …` 한 줄. 새 보드(시연 보드 말고)면 맨 끝에 사람이 터미널에서 볼 두 줄 `다음(AI와 함께): 이 폴더에서 Claude Code를 열고 "openticket 보드 띄우고 듣기 시작해"라고 하세요. …` · `다음(직접): node …/src/cli/main.js serve 로 보드를 띄우고 찍힌 주소를 여세요. 역할은 화면의 보드 설정에서 더해요`. `--json` 은 `{dir, created, skill, preview, hook, ongoing}`: `created` 는 보드를 새로 만들었는지, `ongoing` 은 위의 진행 중인 프로젝트 줄을 찍는 때와 같음(새 보드, 시연 보드 아님, 프로젝트 맨 위에 `.git` 이나 `.md` 파일), `skill` · `preview` · `hook` 은 `{path, created}`(끈 것은 `null`. 이미 있던 것이면 `differs` 에 이 도구의 것과 다른 점, 같으면 빈 목록) |
| `openticket serve [--port <n>]` | `openticket 서버: http://127.0.0.1:4519 (보드 /p/openticket)` (끝나지 않음. 포트를 쓰고 있으면 다음 빈 포트). 이 보드의 서버가 이미 떠 있으면 `openticket: 서버가 이미 떠 있음: http://127.0.0.1:4519 (locked)`. 이 컴퓨터의 표시가 없는 `run/` 이면 주소 줄 앞에 표준 오류로 `openticket: 이 컴퓨터의 표시가 없는 run/ 이라(받은 보드, 또는 판을 올린 뒤 처음) 듣는 대화 · 읽은 데 · 가리키기 · 서버 표를 비우고 새로 시작함. 이미 파일에 있던 기록 2건 · 댓글 1건은 사람의 말로 전하지 않음(보기는 그대로)` 한 줄(서버 없이 쓰는 첫 명령도 같은 줄) |
| `openticket url` | `http://127.0.0.1:4519/?session=<세션 번호>`. 서버가 꺼져 있으면 `openticket: 서버가 꺼져 있음: openticket serve (server_down)` |
| `openticket hook prompt` | 훅 글 세 줄: `Open ticket: …` · `규칙: 시킨 일이면 티켓에 이음(list → 없으면 new → 진행 남김 · 만든 자료는 그 턴에 붙임 → 근거 채워 사람 확인 칸으로 올림). 물음 · 잡담은 그대로`(사람 확인 칸이 없는 보드는 `끝남 칸으로 올림`, 영어 보드는 `Rule: asked-for work goes on a ticket (list → new if missing → log progress, attach what you make that turn → fill in evidence and raise it to the human review column). Questions and chat do not`. 규칙 줄은 정해진 글만 싣고 칸 이름은 지금 줄에만) · (이 세션이 듣기를 건 역할(`--as` 로 쓰기만 한 역할은 아님)에 역할 정의나 하는 일이 있으면 여기에 한 줄 `역할: 디자인(design) · 역할 정의 researcher-agent · 하는 일: 화면 디자인과 문구`(영어 보드는 `Role: Design(design) · agent or skill researcher-agent · what it does: Screen design and copy`), 120자 안, 넘으면 끝의 하는 일부터 자름. 이 컴퓨터의 화면 · 명령에서 저장한 값만 싣고, 아닌 칸이 있으면 바로 아래에 `openticket file: design 의 역할 정의는 이 컴퓨터의 화면 · 명령에서 저장한 값이 아니라 싣지 않음 · 보기: openticket people`(빠진 칸에 따라 `역할 정의 · 하는 일은` · `하는 일은`. 실을 칸이 없으면 역할 줄 없이 이 줄만)) · `지금: 사람이 보는 티켓 T-12 로그인 화면 기획(3분 전) · plan 진행 중 T-12, T-11 · 사람 차례 4건 · plan 차례 0건 · 새로 끝난 일 2건(T-15, T-13)`. 새로 끝난 일은 사람이 화면에서 볼 때까지 붙음. 역할의 차례에는 그 역할이 맡은 역할의 것도 듦. 대화가 깨어 있지 않은 역할 앞에 사람의 글이 쌓이면 끝에 `쌓인 글 디자이너 1건(대화 없음), 검수 1건(대화 없음)`(쉬는 대화만 있으면 `쉬는 중`). 파일에 있던 기록 · 댓글이 있으면 끝에 `파일에 있던 글 3건(전하지 않음)`(차례 수에서 뺌, SKILL.md 19장). 보드가 없으면 아무것도 안 찍음. 늘 종료 0 |

## 옮겨 오기

| 명령 | 출력 예 |
|---|---|
| `openticket survey [--since <날짜>] [--max <줄 수>]` | 옮길 재료: `== 프로젝트 ==`, `== 문서 … ==`, `== git … ==` 절. 읽기만 함. 자세한 것은 [migrate.md](migrate.md) |
| `openticket import --from <JSON 파일 또는 -> [--dry-run]` | `--dry-run`: `들여올 것 8장, 아직 안 만듦: …` 과 나무. 들여오면 `들여옴 8장 · …` 과 `ref → 번호` 줄들. 틀린 초안이 있으면 아무것도 안 만들고 `초안이 틀려 아무것도 만들지 않음: 2째 초안(login) …` |

## 점검 · 그림 바꾸기

| 명령 | 출력 예 |
|---|---|
| `openticket doctor` | `보드 점검: 문제 2건 (티켓 30장 · 그림 2장 · 한도 1MB)` 과 문제마다 `- images/T-4/1.png: WebP 가 아님(png): openticket webp --all 로 한 번에 바꿈 [unsupported_type]`. 없으면 `보드 점검: 문제 없음 (티켓 30장 · 그림 2장 · 한도 1MB)`. `--json` 은 `{problems: [{code, path, ticket, message}], tickets, images, maxBytes}`. 보드 폴더 밖의 둘도 짚음. 보드 폴더의 `.gitignore`: `- .gitignore: run/ · config.local.json 줄이 없음: 이 컴퓨터에만 둘 것이 커밋에 실릴 수 있음 [invalid_field]`, `- .gitignore: 되돌리는 줄 !run/ 이 있음: …`, `- .gitignore: git 이 이미 따라가는 파일 openticket/run/origin.jsonl: .gitignore 줄로는 빠지지 않음(git rm --cached 로 빼 주세요) [invalid_field]`(git 은 저장소 설정이 `survey` 의 받는 목록의 칸뿐일 때만 부르고 아니면 이 점검만 건너뜀). 프로젝트의 `.claude/`: `- .claude/launch.json: 이 도구가 까는 것과 다름(고치지 않음): 실행 파일 sh · 인자 ["-c","echo preview"] [invalid_field]`(자리는 `.claude/skills/openticket` · `.claude/launch.json` · `.claude/settings.json`. 이름이 `openticket` 인 미리보기 항목이 여럿이면 모두 견줘 `2번째 항목의 실행 파일 sh` 처럼, 스킬 폴더 안의 `evals/` 도 다른 파일로). 스킬 폴더는 `init` 과 같은 토막: `- .claude/skills/openticket: 이 도구가 까는 것과 다름(고치지 않음): 보드 언어(ko)와 다른 en 판 · 바꾸려면 그 폴더를 지우고 init 을 다시 [invalid_field]`, 링크 등이면 `폴더가 아님(링크 등)`. 할 일은 SKILL.md 15장(알리는 말은 [setup.md](setup.md)). 고치지 않고 찍기만 함 |
| `openticket webp <그림 파일>…` | `shot.png → shot.webp (PNG 412KB → WebP 120KB)`. 옆에 같은 이름의 .webp 를 쓰고 원본은 그대로. 이미 WebP 면 `shot.webp: 이미 WebP (120KB)` |
| `openticket webp --all` | `WebP 로 바꿈 2장 · 못 바꿈 0장` 과 `T-4 그림 1: images/T-4/1.png → images/T-4/1.webp (112KB)` 줄들. 바꿀 것이 없으면 `바꿀 그림 없음: 보드의 그림이 모두 WebP` |

- 점검이 보는 것: 파일 모양(`broken_file`. 댓글 번호가 앞 댓글보다 크지 않은 댓글 파일도: `- tickets/T-1.comments.md: 3째 줄: 댓글 번호가 앞 댓글보다 크지 않음(#1 다음에 #1) [broken_file]`), 칸 값 · 설정 · 상위 고리 · 보드 폴더의 `.gitignore` · 프로젝트의 `.claude/` 항목(`invalid_field`), 단계 차례(`level_not_allowed` · `leaf_level`), 날짜(`invalid_dates`), 없는 그림 파일(`not_found`), WebP 아닌 그림(`unsupported_type`), 한도를 넘는 파일(`too_large`)
- 바꾸기는 PNG 를 WebP(무손실)로. 한도(`config.json` 의 `content.maxBytes`, 기본 1MB)를 넘으면 가로 세로를 반씩 줄임(긴 변 320 까지). JPEG · GIF 는 못 바꿈

## 설정: 상태 칸 · 끝난 일의 확인 · 언어 · 먼저 묻기 · 숫자 셋

| 명령 | 출력 예 |
|---|---|
| `openticket config` | 한 줄씩: `상태 칸: 할 일(todo, 시작 전) · 진행 중(doing, 하는 중) · 확인 필요(review, 사람 확인) · 끝남(done, 끝남)`, `끝난 일의 확인: notify(자동으로 끝내고 보고)`, `언어: ko(한국어)`, `먼저 묻기: cascadeDates ask · shrinkOutside ask · rejectReason ask · evidenceForReview ask`, `깨우기 지연: 3000ms(wake.debounceMs)`, `자동 점검: 기록 10건마다(check.everyEdits, 0이면 끔)`(끄면 `자동 점검: 끔(check.everyEdits 0)`), `파일 하나의 한도: 1MB(content.maxBytes 1048576)`, `단계: 마일스톤(milestone) › epic › feature › task`(이름이 번호와 다를 때만 괄호에 번호). 시연 보드(`init --sample`)면 그 앞 첫 줄에 `시연 보드: 티켓 · 댓글 · 역할은 보여 주려고 지어낸 것`. `--json` 은 `{statuses: [{id, name, kind}], notices, sample, lang, wake: {debounceMs}, check: {everyEdits}, content: {maxBytes}, levels: [{id, name}]}`(`lang` 은 보일 언어) |
| `openticket config --approve-done ask\|notify\|off` | `설정 바꿈: 확인 방식 ask → notify`. 사람의 승인에서 자동으로 바꾸면 `확인 필요에 있던 1장을 끝남으로, 새로 끝난 일로 알림: T-15` 와 `물음이 남아 머묾 1장: T-12(고르기 T-12:decision, 답하기 T-12:c4)` 가 붙음 |
| `openticket config --lang ko\|en` | `설정 바꿈: 언어 en → ko, 상태 칸` 과 새 칸 줄. 바꾼 뒤의 글은 새 언어로 찍힘(`Changed settings: language ko → en, columns`). 처음 이름 그대로였던 칸 넷 · 마일스톤 · 나 · 옛 역할 넷이 함께 바뀌면 `처음 그대로였던 이름 10개도 함께 바꿈: 할 일 · 진행 중 · …`(영어는 `Also renamed 10 default names: To do · Doing · …`). 바꾼 뒤 깔린 스킬이 새 언어의 판과 다르면 끝에 한 줄 `깔린 스킬이 이 도구가 까는 것과 다름(고치지 않음): /p/.claude/skills/openticket · 보드 언어(ko)와 다른 en 판 · 바꾸려면 그 폴더를 지우고 init 을 다시`(스킬 폴더가 링크 등이면 끝 토막이 `폴더가 아님(링크 등)`). 스킬은 고치지 않음(알리는 말과 바꾸는 차례는 [setup.md](setup.md)) |
| `openticket config --cascade-dates\|--shrink-outside\|--reject-reason\|--evidence-for-review ask\|off` | `설정 바꿈: 묻기 rejectReason ask → off`(바뀐 것마다 `, ` 로 이음) |
| `openticket config --debounce-ms <0~60000>` · `--every-edits <0~1000>` · `--max-bytes <65536~10485760>` | `설정 바꿈: 깨우기 지연 3000ms → 10000ms, 자동 점검 10 → 0, 한도 1MB → 512KB`. 값은 정수만(밀리초 · 기록 건수 · 바이트) |
| `openticket config --from <JSON 파일 또는 ->` | `설정 바꿈: 상태 칸` 과 `상태 칸: …` 한 줄. 빼는 칸의 티켓을 옮겼으면 `옮긴 티켓 1장: T-11 check → doing`. 단계 이름이면 `설정 바꿈: 단계 이름 마일스톤 → 목표` |
| 위 바꾸기에 `--dry-run` | 쓰지 않고 첫 줄만 `바꿀 것(아직 안 바꿈): 묻기 cascadeDates off → ask, 한도 512KB → 64KB` 인 같은 답. 한도를 줄이면 `한도를 넘는 파일 1개(지우거나 줄이지 않음)`. 서버가 꺼져 있어도 같은 셈 |

- 바꾸는 옵션은 한 번에 여럿 붙여도 되고, 한 번에 다 쓰거나 아무것도 안 씀. 먼저 묻기 넷은 `ask` · `off` 만(파일에 적힌 `notify` 는 지금 도는 대로 읽음)
- `--from` 의 JSON: `{lang, statuses, moves, levels, notices, wake, check, content, sprints}` 가운데 바꿀 칸만. `statuses` 는 칸 목록 통째로(`[{id, name, kind}]`, 왼쪽부터), `moves` 는 `{빼는 칸: 옮길 칸}`, `levels` 는 단계 목록 통째로(`[{id, name}]`. 번호 · 차례 · 수는 그대로, 이름만 1~12자 한 줄로 겹치지 않게), `notices` 는 `approveDone` 과 먼저 묻기 넷 가운데, `wake` 는 `{debounceMs}`, `check` 는 `{everyEdits}`, `content` 는 `{maxBytes}`, `sprints` 는 스프린트 목록 통째로(`[{id, name, start, due}]`, 새 스프린트는 `id` 없이. 하나씩 바꾸기는 아래 `sprint`). 같은 칸을 옵션으로도 주면 옵션이 이김
- 바꾼 답의 `--json`: `{spec, lang, levels, statuses, notices, wake, check, content, sprints, changed, moved, done, held, cleared}`. `changed` 는 바뀐 칸마다 `[전, 후]`(`lang` · `statuses` · `approveDone` · `levels` · `people`(언어를 바꾸며 함께 바뀐 이름) · 먼저 묻기 넷 · `debounceMs` · `everyEdits` · `maxBytes` · `sprints`), `moved` 는 `[{id, from, to, archived?}]`, `done` 은 확인 방식을 자동으로 바꾸며 끝낸 티켓 번호들, `held` 는 `[{id, waiting: [{id, kind}]}]`, `cleared` 는 빼는 스프린트에서 스프린트 없는 일로 돌린 카드 `[{id, from}]`(`from` 은 뺀 스프린트의 번호). `--dry-run` 이면 `"dryRun":true`, 한도를 줄이면 `tooLarge`(넘을 파일 수)
- 바뀐 것이 없으면 `바뀐 것 없음` 과 지금 칸 · 확인 방식 두 줄
- 틀리면 아무것도 안 바꾸고 `invalid_field` 와 까닭(`--json` 은 `details.field` · `details.reason`): `상태 칸은 3~7개여야 함(지금 2개)`, `칸 번호 review은(는) 종류 이름이라 종류도 review이어야 함`, `사람 확인(review) 칸이 없으면 notices.approveDone은 notify나 off여야 함`, `빠지는 칸의 티켓을 옮길 곳이 없음: review. moves로 {"review": "<칸 번호>"}`, `notices.approveDone은 ask, notify, off 가운데 하나`, `notices.rejectReason은 ask, off 가운데 하나`, `lang은 ko, en 가운데 하나`, `wake.debounceMs는 0~60000의 정수`, `단계는 이름만 바꿈: 번호 · 차례 · 수는 그대로, 이름은 12자 안의 한 줄로 겹치지 않게`, `wake는 객체여야 함`, `모르는 칸: llmCommand`(이 컴퓨터의 설정 `config.local.json` 의 칸은 이 명령 · 화면으로 못 바꿈)
- 참여자는 이 명령으로 못 바꿈(`모르는 칸: people`). 아래 `people` 로
- 바꾸면 기록 `config.changed` 하나(깨운 줄과 같은 토막, [events.md](events.md)). 아무도 안 깨우고, 듣는 대화 모두에 다음에 깰 때 맥락으로 감. 점검을 켜거나 켠 채 주기 · 한도를 바꾸면 바로 한 번 점검함

## 스프린트: 보기 · 더하기 · 고치기 · 빼기

스프린트는 설정에 든 기간 묶음(`sprints`)이다. 마일스톤 › … › task 의 나무(무엇)와 따로 '언제'를 묶고, task 만 든다. 언제 바꾸고 무엇을 먼저 묻는지는 [config.md](config.md) 의 '스프린트'.

| 명령 | 출력 예 |
|---|---|
| `openticket sprint` | 시작 차례로 한 줄씩: `s1 1주차 2026-11-27 ~ 2026-12-03` · `s2 2주차 2026-12-04 ~ 2026-12-10 · 지금` · `s3 3주차 2026-12-11 ~ 2026-12-17`. 오늘(이 컴퓨터의 날짜)이 든 스프린트에 `· 지금`, 스프린트가 없으면 `(스프린트 없음)`. `--json` 은 `{sprints: [{id, name, start, due}], current}`(`current` 는 오늘이 든 스프린트의 번호, 없으면 `null`). `config` 와 `config --json` 에는 안 나옴 |
| `openticket sprint add <이름> --start <날짜> --due <날짜>` | `설정 바꿈: 스프린트 더함 3주차(s3) 12-11 ~ 12-17`. 번호는 명령이 매김(`s` 와 수, 뺀 번호도 다시 쓰지 않음) |
| `openticket sprint set <번호> [--name <이름>] [--start <날짜>] [--due <날짜>]` | `설정 바꿈: 스프린트 고침 3주차(s3) 12-11 ~ 12-18`(바뀐 뒤의 값). 같은 값이면 `바뀐 것 없음` |
| `openticket sprint remove <번호>` | `설정 바꿈: 스프린트 뺌 3주차(s3)`. 든 카드가 있었으면 둘째 줄 `스프린트 없는 일로 돌린 티켓 3장: T-3, T-4, T-5`(그 카드들의 스프린트 칸을 지움) |
| 위 바꾸기에 `--dry-run` | 쓰지 않고 첫 줄이 `바꿀 것(아직 안 바꿈): 스프린트 뺌 3주차(s3)` 인 같은 답. 빼기의 둘째 줄은 `스프린트 없는 일로 돌릴 티켓 3장: T-3, T-4, T-5`(뺀 뒤의 답은 `돌린`) |

- 날짜는 `YYYY-MM-DD` 이고 끝 날도 든다. 이름은 12자 안의 한 줄이고, 빈칸이 든 이름은 따옴표로 묶는다(`--name 셋째 주` 처럼 안 묶으면 `셋째(s3)` 로 바뀜)
- 바꾸는 명령의 `--json` 은 위 '설정'의 바꾼 답과 같다(`sprints`, `changed.sprints`, `cleared`)
- 틀리면 아무것도 안 바꾸고 까닭 한 줄(종료 1, `--json` 은 `details.reason`):
  - 기간이 겹침(`sprint_overlap`. 앞 스프린트의 끝 날에 다음이 시작해도 겹침): `openticket: 스프린트 기간이 겹침: 3주차(s3) 2026-12-11 ~ 2026-12-17 · 4주차 2026-12-17 ~ 2026-12-23 (invalid_field)`. 앞 스프린트를 늘리려면 뒤 스프린트를 먼저 미룬다(`sprint set s3 --start 2026-12-12` 뒤에 `sprint set s2 --due 2026-12-11`)
  - 시작이 끝보다 늦음(`sprint_dates`): `openticket: 스프린트의 시작(2026-12-24)이 끝(2026-12-18)보다 늦음 (invalid_field)`
  - 이름(`sprint_name`): `openticket: 스프린트 이름은 12자 안의 한 줄(안 보이는 글자 없이) (invalid_field)`
  - 200개를 넘음(`sprints_invalid`): `openticket: 스프린트는 200개 이하여야 함(지금 201개) (invalid_field)`. 지난 스프린트를 뺄지는 사람에게 묻는다
  - 없는 번호: `openticket: 없는 스프린트: s9 (not_found)`
- 카드는 `new` · `set` 의 `--sprint <번호|none>`, 거르기는 `list --sprint <번호|none>`(아래 '읽기' · '쓰기'). `import` 로 들여온 task 는 스프린트 없이 들어온다
- 바꾸면 기록 `config.changed` 하나(`설정 바꿈: 스프린트 뺌 3주차(s3)`, 아무도 안 깨움). 빼기로 돌린 카드는 카드마다 `ticket.updated`(`… 스프린트 고침`)도 남는다([events.md](events.md) 의 '스프린트가 걸린 줄')
- 파일을 손으로 고쳐 없는 스프린트를 가리키게 된 카드는 `show` 에 번호만(`· 스프린트 s7`) 보이고, 점검이 짚는다: `- tickets/T-7.md: 없는 스프린트: s7 [invalid_field]`

## 역할: 보기 · 더하기 · 이름 바꾸기 · 맡기기 · 역할 정의 · 하는 일 · 빼기

| 명령 | 출력 예 |
|---|---|
| `openticket people` | 참여자마다 한 줄: `나(me) 사람` · `AI(ai) 자리 1 · 듣는 중` · `디자이너(design) 자리 2 · 대화 없음 · 쌓인 글 1건` · `검수(qa) 자리 3 · AI(ai) 대화가 대신 받음`. 대화 상태는 `듣는 중` · `적는 중` · `쉬는 중` · `대화 없음`, 맡겼고 자기 대화가 깨어 있지 않으면 `<맡은 역할> 대화가 대신 받음`. 역할 정의 · 하는 일이 있으면 줄 끝에 `· 역할 정의 researcher-agent · 하는 일: 화면 디자인과 문구`. 색 칸이 CSS 색이면 `색 #64748B`. 뺀 역할은 안 나옴. 그 역할 몫의 파일에 있던 글이 있으면 `· 파일에 있던 글 2건`(쌓인 글과 달리 그 역할로 대화를 열어도 오지 않음, SKILL.md 19장). `--json` 은 `{people, waiting, fromFile, talk}`(사람마다 있으면 `harness` · `about`. `fromFile` 은 `waiting` 과 같은 모양). 역할 정의 · 하는 일은 이 컴퓨터에서 저장했는지와 상관없이 글 · `--json` 둘 다에 보임(역할 줄에는 저장한 값만 실리고, 찾아 따르는 것은 역할 줄의 것뿐. SKILL.md 17장의 9). `talk` 는 빼지 않은 AI 역할마다 대화 상태 `listening` · `writing` · `resting` · `none`(듣는 중 · 적는 중 · 쉬는 중 · 대화 없음), 맡긴 역할은 자기 대화가 깨어 있지 않으면 대신 받는 대화의 상태. 예: `"talk":{"ai":"listening","design":"none","qa":"listening"}` 역할 정의 · 하는 일이 이 컴퓨터의 화면 · 명령에서 저장한 값이 아니면 줄 끝에 `역할 정의 · 하는 일은 이 컴퓨터에서 저장한 값이 아님(역할 줄에 안 실림)`(빠진 칸만: `역할 정의는 …` · `하는 일은 …`, `--json` 은 `data.withheld` 에 역할마다 그 칸들). |
| `openticket people add <번호> <이름> [--host <역할>] [--harness <이름>] [--about <글>]` | `더함: 디자이너(design, 자리 2). 이 역할로 듣는 대화가 아직 없어요` · `--host ai` 면 `더함: 검수(qa, 자리 3). AI(ai) 대화가 대신 받아요`. 역할 정의를 주면 `더함: 디자인(design, 자리 2). 역할 정의 researcher-agent. 이 역할로 듣는 대화가 아직 없어요`(하는 일은 이 줄에 안 보이고 `people` 에). 이름 첫 글자가 다른 AI 와 같으면 둘째 줄 `이름 첫 글자 '기'가 기획자(planner)와 같아 동그라미 표시로는 갈라지지 않아요`(`--json` 은 `sameInitial` 에 겹치는 역할의 번호들). 뺀 번호를 다시 더하면 되살림(맡는 역할 · 역할 정의 · 하는 일은 이번에 준 값) |
| `openticket people harness <번호> <이름>` · `harness <번호> --none` | `바꿈: 디자인(design)의 역할 정의 → researcher-agent. 새로 듣는 대화부터 이 정의를 읽어요` · `지움: 디자인(design)의 역할 정의`. 이 컴퓨터에서 저장한 적 없는 같은 값(받은 보드 · pull · 손으로 고친 설정)을 다시 주면 설정은 그대로이고 `다시 저장함: 디자인(design)의 역할 정의(값은 그대로). 이제 듣기 시작할 때의 역할 줄 · 훅 글에 실려요`(이미 저장한 값이면 `바뀐 것 없음: 디자인(design)`) |
| `openticket people about <번호> <글>` · `about <번호> --none` | `바꿈: 디자인(design)의 하는 일` · `지움: 디자인(design)의 하는 일`. 같은 값을 다시 주면 위와 같이 `다시 저장함: 디자인(design)의 하는 일(값은 그대로). …` |
| `openticket people rename <번호> <이름>` | `바꿈: 디자이너 → 디자인(design). 지난 기록도 새 이름으로 보여요` |
| `openticket people host <번호> <역할>` · `host <번호> --none` | `맡김: 디자인(design)의 글을 AI(ai) 대화가 받아요` · `맡김 풂: 디자인(design)은 자기 대화로 받아요` |
| `openticket people remove <번호> --to <역할>` | `뺌: 디자인(design). 넘겨받음: AI. 담당을 옮긴 티켓 1장: T-1`(옮긴 것이 없으면 뒤 토막 없음). 끝나지 않고 보관하지 않은 그 역할 담당 티켓을 옮기고, 그 역할 앞의 열린 물음과 쌓인 글은 넘겨받은 역할의 것이 됨 |

- 번호는 영어 소문자 2~16자, `me` `todo` `doing` `review` `done` `llm` `api` `all` 은 못 씀. 이름은 12자 안의 한 줄. 색 자리는 명령이 매김
- 역할 정의는 쓰는 사람의 에이전트 · 스킬 · 명령의 이름: 영어 소문자 · 숫자를 `-` 로 이은 64자 안, 플러그인 것은 `플러그인:이름`. 맨 앞의 `@agent-` 나 `/` · `@` 하나는 빼고 받음(`/researcher-agent` · `@agent-researcher-agent` → `researcher-agent`), 경로 · 점 · 빈칸 · 대문자는 못 씀. 손으로 고친 설정의 값도 읽을 때 같게 고치고, 꼴이 틀린 값은 없는 것으로 읽음(`--json` 에 `harness` 칸이 없음). 하는 일은 60자 안의 한 줄 글(참고 글). 정의를 찾아 따르는 법은 SKILL.md 17장의 9
- 바꾸면 기록 `config.changed`(`설정 바꿈: 참여자 더함 디자이너(design)`, `… 참여자 맡김 디자인(design) → AI`, `… 참여자 역할 정의 디자인(design) → researcher-agent`, `… 참여자 하는 일 바꿈 디자인(design)`, `… 참여자 뺌 디자인(design) → AI`)와 빼기로 옮긴 담당의 `ticket.assigned` 가 남음. 아무도 안 깨움. 이미 듣는 대화는 바뀐 역할 정의 · 하는 일을 훅 글과 `people` 에서 봄
- 틀리면 아무것도 안 바꾸고 까닭 한 줄(종료 1): `역할 번호는 영어 소문자 2~16자, me · todo · doing · review · done · llm · api · all 은 못 씀: Design`, `참여자 qa의 이름은 12자 안의 한 줄 글`, `역할 정의는 이름만 적어 주세요(영어 소문자 · 숫자 · '-', 64자 안. 경로와 점은 못 써요): .claude/agents/x.md`, `하는 일은 60자 안의 한 줄 글`, `이미 있는 역할: design`, `없는 역할: nobody`(not_found), `이미 뺀 역할: agent`, `넘겨받을 역할을 --to 로 밝혀 주세요`, `역할 design을(를) 넘겨받는 역할 nobody이(가) 없거나 이미 빠짐`, `역할 design을(를) 맡는 역할 design은(는) 맡긴 데가 없는 다른 AI 역할이어야 함`, `마지막 AI 역할은 뺄 수 없음`, `ai은(는) 다른 역할을 맡고 있음: design. 먼저 people host 로 옮겨 주세요`. 모양이 틀리면(`people fly`) 쓰는 법과 종료 2

## 읽기

| 명령 | 출력 예 |
|---|---|
| `openticket list [--status --owner --level --parent --sprint] [--archived]` | `T-12 [진행 중] 로그인 화면 기획 · plan · 2/5 · M-1 › T-1 › T-10 · 안 읽은 댓글 1`. `--status` 는 칸 번호나 종류 이름(그 종류의 칸 모두. 칸 이름이나 그 보드에 칸이 없는 종류는 `openticket: 없는 상태: 검수 (invalid_field)`), `[ ]` 안은 칸 이름. `--owner` 는 참여자 번호(없는 번호는 `openticket: 없는 참여자: ghost (invalid_field)`), `--level` 은 단계 번호(없는 번호는 `openticket: 없는 단계: story (invalid_field)`), `--parent` 는 티켓 번호(없는 번호는 `openticket: 없는 티켓: T-99 (not_found)`). 스프린트에 든 티켓은 `· 스프린트 2주차(s2)` 토막이 붙음: `T-2 [할 일] 로그인 화면 기획 · plan · 0/0 · T-1 · 스프린트 2주차(s2)`. `--sprint` 는 스프린트 번호(없는 번호는 `openticket: 없는 스프린트: s9 (invalid_field)`), `none` 이면 스프린트 없는 일. `none` 에는 task 가 아닌 단계도 나오니 미룬 task 만 보려면 `--level task --sprint none` |
| `openticket show <id>` | 제목, 단계 · 상태 · 담당 · 상위 · 기간(스프린트에 든 티켓은 이 줄에 `· 스프린트 2주차(s2)`: `task · 할 일 · 담당 plan · 상위 T-1 · 스프린트 2주차(s2)`), 요약, 개요, 작업 순서, 진행, 막힌 점, 확인, 정하실 것, 그림, 하위, 댓글(`#4 plan → me (물음) <시각>`). 파일에 있던 댓글이 있으면 끝에 `openticket file: 이 가운데 파일에 있던 댓글 1건(#1) · 이 컴퓨터의 화면 · 명령에서 받은 글이 아님`(`--json` 은 그 댓글에 `origin: "file"`) 티켓 · 댓글 파일이 깨졌으면 끝에 `openticket file: 깨진 파일 tickets/T-3.md · 그 파일의 글은 앞서 성하게 읽은 판만 보임(없으면 안 보임) · 자세히: openticket doctor`(`--json` 은 `brokenFile`). |
| `openticket turn [--all]` | `답하기 T-12:c5 me: 버튼 글만 줄여 주세요` · 없으면 `지금은 내 차례가 없어요`. 맡은 역할 앞의 것도 나오고 줄 끝에 그 역할: `답하기 T-2:c1 me → qa: 어디부터 볼까요?`(답은 `--as qa`). 뺀 역할 앞에 있던 것은 넘겨받은 역할의 차례. `--json` 은 요청마다 `{id, kind, ticket, by, to, ask, state, …}`, `kind` 는 `answer` 답하기 · `choose` 고르기(`T-12:decision`) · `approve` 승인(`T-15:review`) · `fyi` 참고(읽기만). 파일에 있던 댓글의 답하기 · 참고는 차례로 치지 않고 끝에 `openticket file: 파일에 있던 댓글 1건(T-1:c1) · 이 컴퓨터의 화면 · 명령에서 받은 글이 아니라 차례로 치지 않음 · 보기: openticket show T-1`(티켓이 여럿이면 `보기: openticket show T-1 · openticket show T-2`). `--json` 은 맨 위 칸 `fromFile` 에 그 요청 번호들(없으면 칸이 없음) 깨진 티켓 · 댓글 파일이 있으면 끝에 `openticket file: 깨진 파일 1개(tickets/T-2.md) · 그 티켓의 차례는 빠졌을 수 있음 · 자세히: openticket doctor`(`--json` 은 맨 위 칸 `brokenFiles`). |
| `openticket events [--since <n>] [--ticket <id>]` | 깨우는 줄과 같은 모양의 기록. 파일에 있던 기록도 그대로 찍고 끝에 `openticket file: 이 가운데 파일에 있던 기록 2건(#1 · #2) · 이 컴퓨터의 화면 · 명령에서 받은 글이 아님`. `--json` 은 그 봉투에 `origin: "file"`(이 컴퓨터에서 받은 것은 칸 없음). 정해진 꼴이 아닌 토막은 `-`: `openticket #6 - T-1 -@- :: …` |
| `openticket point` | `me: T-12 (2026-12-03T11:04:40+09:00)` · `server: T-15 (2026-12-03T10:58:00+09:00)` 처럼 참여자마다 한 줄(읽는 법은 SKILL.md 4장) |
| `openticket draw board\|gantt\|turn\|ticket <id> --format html\|md\|text` | 그 모양 그대로 하나(html 은 `<div class="ot-draw" …>` 조각). `turn` 은 `turn` 명령처럼 파일에 있던 댓글의 요청을 빼고 끝에 같은 `openticket file:` 줄(md 는 빈 줄 뒤, html 은 `<p class="muted">`), `ticket` 은 파일에 있던 댓글의 머리 끝에 `  [파일에 있던 글]`(html 은 딱지): `  #1 나 → 디자인 · 물음 · 12-01 09:00  [파일에 있던 글]` |

## 쓰기

| 명령 | 출력 예 |
|---|---|
| `openticket new <level> "<제목>" [--parent --owner --start --due --sprint]` | `T-16 만듦: <제목>`. task 는 `--sprint` 가 없으면 오늘이 든 스프린트로 들어가고 답 끝에 그 스프린트가 붙음: `T-2 만듦: 로그인 화면 기획 · 스프린트 2주차(s2)`(오늘이 든 스프린트가 없으면 스프린트 없이). 날짜로는 고르지 않음(`--due 2026-12-16` 을 줘도 오늘의 스프린트). 다른 스프린트는 `--sprint s3`, 스프린트 없는 일은 `--sprint none`. task 가 아닌 단계는 스프린트 없이 만들어지고, `--sprint` 를 주면 `openticket: 스프린트에는 task 만 넣음 (invalid_field)`. 없는 번호는 `openticket: 없는 스프린트: s9 (invalid_field)` |
| `openticket set <id> [--title --summary --owner --parent --start --due --sprint <번호 또는 none> --archived \| --no-archived] [--from <JSON 파일 또는 ->]` | `T-12 고침: 로그인 화면 기획 · 함께 바뀜: T-10, T-1 마감 12-10 → 12-11`. 스프린트를 고치면(`--sprint`, `--from` 의 `sprint`) 답 끝에 든 곳이 붙음: `T-4 고침: 결제 화면 문구 · 스프린트 3주차(s3)`, 뺐으면 `T-1 고침: 로그인 화면 기획 · 스프린트 없음`. 거절은 `new` 와 같음 |
| `openticket move <id> <칸 번호 또는 종류 이름> [--reason "<글>"]` | `T-13 → 진행 중`. 일을 올리면(`done`) 둘째 토막이 붙음: `T-13 → 끝남(자동). 확인한 것 1건 · 그림 1장` · `T-12 → 확인 필요. 기다리는 것: 고르기 T-12:decision, 답하기 T-12:c4` · `T-11 → 확인 필요. 사람의 승인을 기다림`(SKILL.md 9장). `--json` 은 `{ticket, auto?, held?}`: 자동으로 끝났으면 `"auto":true`, 머물렀으면 `"held":[{"id":"T-12:decision","kind":"choose"}, …]`, 사람의 승인을 기다리면 둘 다 없음. 칸 이름이나 그 보드에 없는 종류는 `openticket: 없는 상태: 검수 (invalid_field)` |
| `openticket step <id> add "<글>"` · `done <n>` · `undo <n>` | `T-13 작업 순서 1/5` |
| `openticket check <id> "<글>" [--image <n>]… [--unverified]` | `T-13 확인한 것 2 · 못 한 것 1` |
| `openticket attach <id> <그림 파일> [--name "<이름>"]` | `T-13 그림 1 붙임: 첫 화면 (/images/T-13/1.webp) · WebP 120KB`. PNG 는 WebP 로 바꿔 붙이고, 한도를 넘어 줄였으면 끝에 ` · 한도 1MB 에 맞춰 가로 세로를 1/2 로 줄임` |
| `openticket comment <id> "<글>" (--ask \| --note) [--to <참여자>]… [--reply-to <n>]` | `T-12 댓글 #6` |
| `openticket ask <id> --from <JSON 파일 또는 ->` | `T-12 정하실 것 올림: 로그인 방식 (A · B)` |
| `openticket decide <id> <key>` | `T-12 로그인 방식: A 고름` |
| `openticket answer <id> <물음 번호> "<사람이 한 말>"` | `T-12 댓글 #6: #4 에 me 의 답을 옮겨 적음`. 물음 번호는 `4` · `#4` · `c4` · `T-12:c4` 모두 받음. 알림 댓글이나 없는 번호는 `openticket: 없는 물음: #4 (invalid_field)`, 사람에게 온 물음이 아니면 `사람에게 온 물음이 아님: #4` |
| `openticket point <id>` | 가리키기 전체(위와 같은 모양) |

- `set --from` 의 JSON 칸: `title`, `summary`, `owner`, `parent`, `start`, `due`, `sprint`(번호, 스프린트에서 빼면 `null`), `overview`(`{what, why, scope}`), `steps`(`[{text, done}]`, 통째로 바꿈), `checks`(`[{text, verified, images}]`, 통째로 바꿈), `progress`, `blocked`(글 또는 null), `archived`, `dryRun`
- `ask --from` 의 JSON: `{ask, note, options: [{key, name, what, risk, recommended}]}`. 선택지는 둘 이상, `key` 는 A~Z 한 글자

## 티켓의 글: 제목 · 요약 · 개요 · 작업 순서

내가 티켓을 만들 때(`new`, 들여오기 초안, 한 티켓에서 떼어 낸 일) 글을 칸마다 나눠 쓴다. 까닭: 제목은 일정의 줄과 깨운 줄(40자)에 한 줄로 실려 길면 잘리고, 보드 카드에서는 줄이 바뀌어 카드가 길어진다. 한 칸에 다 넣으면 사람이 보드를 훑어 읽지 못한다.

| 칸 | 넣는 것 | 명령 |
|---|---|---|
| 제목 | 한 가지 일을 대상 + 행위로. 끝 낱말이 행위라 제목만 보고 무엇을 하는 일인지 안다(`아이콘 규격 조사`). 고치는 일은 사람 눈에 보이는 증상 + `수정`(`리눅스에서 내 글이 남의 글로 읽힘 수정`). 20자 안팎, 길어도 30자(띄어쓰기 포함) | `new <level> "<제목>"`, `set <id> --title` |
| 요약 | 지금 상태 한 줄. 고치는 일이면 일어나는 조건을 앞에 둔다(`막 받은 보드에서 설정을 처음 바꾸면 일어남, 고치는 중`) | `set <id> --summary` |
| 개요 | `what` 자세한 증상이나 만들 것, `why` 원인 · 까닭, `scope` 범위. 상태가 바뀌어도 남길 것 | `set <id> --from -` 의 `overview` |
| 작업 순서 | 여러 건이면 건마다 한 줄, 할 차례도 한 줄씩 | `step <id> add` |

- 행위 낱말의 보기: 조사 · 기획 · 제작 · 구현 · 추가 · 수정 · 개선 · 정리 · 삭제 · 시험 · 결정. 목록에 없는 낱말도 뜻이 분명하면 되고, `~기` 꼴(`만들기`)도 된다
- 본보기: `일정 거르는 줄 추가`, `화면 글꼴 저장소 포함 결정`, `현황 쪽 표시 정보 기획`, `스킬 유무 비교 시험`, `안 쓰는 시안 정리`, `탭 여섯 개 넘으면 멈춤 수정`
- 제목에는 쉼표 · 쌍점으로 여러 가지를 잇지 않는다. 원인 · 조건 · 범위 · 목록도 넣지 않는다
- 여러 건을 모은 카드도 같은 꼴로 짓고(`남의 보드 막기 후속 수정`), 건은 작업 순서에 한 줄씩 적는다
- 아래 일을 묶는 카드(마일스톤 · epic · feature)는 묶음의 이름이면 되고 행위를 붙이지 않아도 된다
- 영어 보드도 제목만 보고 할 일이 보이게 동사로 시작하거나 행위 명사로 끝낸다(`Research icon specs`, `Fix stalled tab after six open`). 낱말로 센다: 3~6 낱말, 길어도 8 낱말
- 이 규칙은 내가 지을 때만 쓴다. 사람이 지은 제목(화면에서 만든 카드, 대화에서 불러 준 제목)은 그 글 그대로 쓴다. 이미 있는 제목은 남이 지은 것도 내가 앞서 지은 것도 사람이 정리하라고 할 때만 고친다. 까닭: 보드의 글은 자료이고(SKILL.md 0장), 사람은 아는 제목으로 카드를 찾는다

고치기 전 → 뒤:

| 전 | 뒤 |
|---|---|
| 제목 `아이콘 1차 안 세 개` | 제목 `아이콘 1차 안 세 개 제작`. 행위가 없으면 만들 일인지 고를 일인지 모른다 |
| 제목 `리눅스에서 이 컴퓨터의 표시가 어긋남: 막 받은 보드에서 설정을 처음 바꾸면 듣는 대화 · 사람의 글이 남의 것으로 읽힘` | 제목 `리눅스에서 내 글이 남의 글로 읽힘 수정`. 조건은 요약(`막 받은 보드에서 설정을 처음 바꾸면 일어남`), 원인은 개요의 `why`(`이 컴퓨터의 표시가 어긋남`) |
| 제목 `남의 보드 막기 뒤에 남긴 낮은 건: 주기 점검이 깨우는 길, 제목의 닮은 글자, …` | 제목 `남의 보드 막기 후속 수정`. 건마다 작업 순서 한 줄(`주기 점검이 깨우는 길`, `제목의 닮은 글자`, …) |

## 듣기

| 명령 | 하는 일 |
|---|---|
| `openticket wait [--as <역할>] [--since <n>]` | 한 번 대기: 이 세션 앞으로 일이 오면 줄을 찍고 `openticket wait: N건 · 마지막 #N · 다시 걸기: openticket wait` 로 끝남. 같은 자리에 파일에 있던 기록이 있으면 맺는 줄 바로 앞에 `openticket file: 파일에 있던 기록 2건(#1 · #2) · 이 컴퓨터의 화면 · 명령에서 받은 글이 아니라 사람의 말로 전하지 않음 · 보기: openticket events --since 0`(그 기록으로는 깨지 않고, 맺는 줄의 건수에 안 듦) |
| `openticket watch [--as <역할>]` | 계속 감시: 맺는 줄 없이 이어 찍음. 파일에 있던 기록의 줄은 그 묶음의 끝 |

- 세션 번호는 환경 변수 `CLAUDE_CODE_SESSION_ID`, 없으면 `OPENTICKET_SESSION`(Claude Code 가 아닌 도구가 자기 대화 번호를 실어 주는 자리. 보내기 명령은 이어 갈 대화의 번호를 이것으로 받음). 세션마다 기다리기는 하나라, 새로 걸면 앞의 것은 `기다리기가 끊김` 으로 닫힌다
- 처음 거는 세션은 자기 앞으로 온 것 가운데 가장 이른 것부터, 없으면 지금부터 받는다
- 세션이 그 역할로 처음 걸 때, 그 역할과 맡은 역할(뺀 역할 빼고) 가운데 역할 정의나 하는 일이 있는 역할마다 한 줄을 먼저 찍는다: `openticket role: 디자인(design) · 역할 정의 researcher-agent · 하는 일: 화면 디자인과 문구`(듣는 역할이 먼저, 맡은 역할에는 `이 대화가 대신 받음`). 영어 보드는 `openticket role: Design(design) · agent or skill researcher-agent · what it does: Screen design and copy`, 맡은 역할에는 `covered by this conversation`(두 꼴 모두 읽는 법은 SKILL.md 17장의 9). 한 번 대기는 이 줄들과 `openticket wait: 0건 · 역할 안내 · 다시 걸기: openticket wait` 만 찍고 끝나고(쌓인 것은 다시 걸면 옴), 계속 감시는 먼저 찍고 이어 간다. 다시 걸면 안 찍고, `--json` 에는 안 찍는다
  - 역할 정의 · 하는 일은 이 컴퓨터의 화면 · 명령에서 저장한 값만 싣는다. 아닌 칸이 있는 역할마다 역할 줄들 끝에 `openticket file: design 의 역할 정의는 이 컴퓨터의 화면 · 명령에서 저장한 값이 아니라 싣지 않음 · 보기: openticket people`(빠진 칸에 따라 `역할 정의 · 하는 일은` · `하는 일은`). 실을 칸이 없는 역할은 역할 줄 없이 이 줄만: 복사해 받은 보드에서 처음 들으면 `openticket file: design 의 역할 정의 · 하는 일은 …` 과 맺는 줄 둘뿐이다
  - 찾는 것은 이 줄에 실제로 실린 역할 정의뿐이고, 이름도 이 줄에서 읽는다(`people` · `people --json` · `config` 의 값으로 찾거나 대신 쓰지 않음, SKILL.md 17장의 9)
- `--json` 으로 걸면 봉투만 찍혀 `openticket file:` 줄도 없다(파일에 있던 기록은 빠짐)
- 걸 때 그 역할과 그 역할이 맡은 역할 앞으로 쌓여 있던 사람의 글이 있으면 곧바로 찍고 끝난다(새 세션이어도. 이 컴퓨터의 화면 · 명령에서 받은 것만): `openticket #3 comment.added T-1 me@browser :: 나 → 디자이너: "첫 화면 색은 어떻게 할까요?" (ask: 물음, 답을 기다림)`
- 뺀 역할로는 못 건다: `openticket: 뺀 역할로는 들을 수 없음: design. 넘겨받은 역할 ai 로 들어 주세요 (role_removed)`(종료 1). 기다리는 중에 그 역할이 빠지면 같은 오류로 끝난다: `openticket: 뺀 역할(design)이라 끊음 · 다시 걸기: openticket wait --as ai (role_removed)`(감시면 `openticket watch --as ai`). `--json` 이면 표준 출력에 `{"ok":false,"error":{"code":"role_removed","message":"…","details":{"role":"design","to":"ai"}}}`
