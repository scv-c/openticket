<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../docs/design/icon/mark/lockup-horizontal-dark.svg">
    <img src="../../docs/design/icon/mark/lockup-horizontal.svg" alt="Open ticket" height="40">
  </picture>
</p>

[English](../../README.md) · [简体中文](README_zh-Hans.md) · [繁體中文](README_zh-Hant.md) · [Español](README_es.md) · [Français](README_fr.md) · [Bahasa Indonesia](README_id.md) · [日本語](README_ja.md) · **한국어** · [Русский](README_ru.md) · [Tiếng Việt](README_vi.md) <!-- synced with README.md blob ff96eea59813ae06f8ea35e035d191b8c7a94b0b -->

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](../../LICENSE) [![Node 24 or newer](https://img.shields.io/badge/node-%3E%3D24-339933)](../../package.json) [![Tests](https://github.com/scv-c/openticket/actions/workflows/test.yml/badge.svg)](https://github.com/scv-c/openticket/actions/workflows/test.yml)

> Open ticket, Manage projects with AI!

Open ticket 은 나와 AI 가 같은 작업 보드를 Claude 앱의 미리보기 창이나 브라우저에서 함께 보며 일하는 도구예요. 보드에서 단 댓글, 옮긴 카드, 바꾼 마감은 **이미 열려 있는** AI 대화가 듣고 있으면 1초 안에 거기 닿아요. AI 는 스킬 파일에 정리된 명령을 불러 보드를 다루고, 그 결과는 화면에 바로 보여요. 티켓 한 장은 내 프로젝트 안의 글 파일 하나예요.

<p align="center"><img src="../../docs/images/how-it-works.svg" width="560" alt="한 바퀴: 보드에서 한 일은 로컬 서버를 거쳐 그 일을 받을 AI 대화에 닿고, AI 가 명령으로 답한 것은 보드에 바로 보이며, 티켓은 모두 내 프로젝트의 글 파일로 남아요"></p>

**티켓과 기록은 내 컴퓨터에 있는 글 파일이에요.** 계정도 클라우드도 수집도 없고, Open ticket 은 Node 하나로 돌고 깔아야 할 의존성이 없어요. 서버는 `127.0.0.1` 에서만 듣고, 스스로는 어디로도 보내지 않아요. `openticket/config.local.json` 에 정한 명령이나 주소로 보드의 일을 넘기는 것은 `openticket serve --allow-delivery` 로 띄우거나 `OPENTICKET_ALLOW_DELIVERY=1` 을 줬을 때만 해요. 그래서 남이 건넨 보드 폴더에 든 명령이 저절로 실행되는 일은 없어요. 화면도 바깥으로 요청을 보내지 않아요. 글꼴까지 저장소에 함께 들어 있어요. 내 AI 가 보드를 읽으면 그 내용은 대화의 다른 내용처럼 내가 쓰는 AI 서비스로 가요.

![보드: 칸 넷에 카드가 놓임. 내가 보는 카드는 파란 테두리, 서버 개발자 AI 가 보는 카드는 초록 테두리](../../docs/images/board.png)

## 바로 해 보기

Node 24 이상이 있어야 해요.

```bash
git clone https://github.com/scv-c/openticket
cd openticket
npm run demo
```

**이 터미널은 켜 둔 채로 둬요.** 보드의 서버이고, Ctrl+C 를 누르면 꺼져요. 브라우저로 <http://127.0.0.1:4519> 를 열어요. 할 일, 진행 중, 확인 필요, 끝남 칸 넷에 카드 여섯 장이 보이면 **된 거예요**.

### AI 와 잇기

1. 터미널을 **하나 더** 열고 `npm run demo` 가 만든 시연 폴더에서 Claude Code 를 열어요: `cd openticket/demo` 다음 `claude`. Claude 앱이라면 `demo` 폴더를 열어요.
2. 이 한 줄을 붙여 넣어요. 듣기는 AI 가 보드의 일을 기다리는 명령을 뒤에 걸어 둔 상태예요.

   ```
   보드 띄우고 기획자로 듣기 시작해
   ```

3. AI 는 시연이 폴더에 미리 깔아 둔 스킬 파일을 따라 해요. 서버가 이미 떠 있으니 새로 띄우지 않고 그 서버에 붙어서 듣기 시작하고, `?session=…` 으로 끝나는 주소를 알려 줘요. 세션은 열려 있는 AI 대화 하나이고, 이 주소가 내 화면을 그 대화에 이어요.
   - Claude 앱에서는 미리보기 창에 저절로 열려요.
   - 터미널에서는 그 주소를 브라우저 주소창에 붙여 넣어 열어요. 주소를 놓쳤으면 AI 에게 `openticket url` 을 다시 쳐 달라고 해요.
4. T-12 카드 "로그인 화면 기획"의 댓글 핀을 누르고, "기획자에게 묻기"를 골라 `버튼 글만 줄여 주세요` 를 보내요. 1초 안에 대화가 깨어나고, 이어서 그 카드에 답을 달아요.

보드 오른쪽 위에 "AI가 듣는 중"이 보이고 내 댓글 아래에 답이 뜨면 **된 거예요**.

막히면 받은 `openticket` 폴더의 맨 위에서 Claude Code 나 다른 코딩 에이전트를 열고 이 줄을 붙여 넣어요.

```
docs/readme/README_ko.md 와 skills/openticket/SKILL.md 를 읽고 Open ticket 시연을 띄운 뒤, 스킬로 너를 이어 놓고 내가 무엇을 누르면 되는지 알려 줘.
```

스킬의 원본은 저장소의 `skills/openticket/` 에 있어요. `init` 과 시연이 그것을 프로젝트마다 `.claude/skills/openticket/` 로 복사해요. Claude Code 는 그 자리에서 스킬을 찾아요.

## 한 바퀴가 도는 모양

```
화면에서 한 일 → 서버가 기록 → 듣고 있던 AI 대화가 깸 → AI 가 명령으로 답 → 화면에 뜸
```

- 듣기 시작하면 AI 가 `openticket wait` 명령을 뒤에 걸어 둬요. 내가 무언가 하면 서버가 무슨 일인지 한 줄을 찍고 그 명령을 끝내고, 뒤에 걸어 둔 명령이 끝났으니 Claude Code 가 그 대화를 깨워요.
- 보드와 대화 사이에는 클라우드도 MCP 커넥터도 없어요. MCP 는 일부러 쓰지 않아요. 가장 중요한 것은 화면에서 한 일이 AI 에게 닿는 것인데, MCP 로는 서버가 열려 있는 대화를 깨우거나 대화를 새로 시작하게 할 수 없어서예요. Open ticket 서버가 일을 차례대로 쌓아 두니, 잠깐 안 듣고 있던 AI 도 다시 들으면 밀린 일을 바로 읽어요.
- AI 가 한 일은 아무도 깨우지 않아요. 그래서 AI 끼리 서로 깨우는 고리가 생기지 않아요.

## 왜 만들었나

- **내가 이미 연 대화에 닿아요.** 카드마다 에이전트를 새로 띄우지 않아요.
- **카드 옮기기만이 아니에요.** 댓글, 날짜, 고르기, 승인까지 대화에 닿아요.
- **가리키면 "이거"가 통해요.** 나와 AI 가 서로 어느 카드를 보고 있는지 보여서 "이거 금요일로 미뤄"가 그대로 돼요.
- **"내 차례"가 할 일을 말해요.** 화면 맨 위의 "내 차례" 칩을 누르면 나를 기다리는 고르기와 답하기가 보여요. 끝난 일을 내가 확인하기로 했다면 승인도 함께 와요.
- **티켓이 파일이에요.** `openticket/tickets/` 의 마크다운과 `openticket/images/` 의 WebP 그림은 이 도구 없이도 읽혀요.
- **스크린샷이 가벼워요. 따로 깔 것도 없어요.** 붙여 넣거나 붙인 PNG 그림은 Open ticket 이 스스로 WebP 로 바꿔요. 보통 크기가 절반이 안 되고, 1MB 를 넘을 그림은 줄여서 넣어요. WebP 는 한도 안이면 그대로 넣고, JPEG 같은 다른 형식은 까닭을 알리고 받지 않아요.
- **작고 빨라요.** 의존성은 0개이고, 화면에서 한 일이 열린 대화에 1초 안에 닿아요.

## 화면 네 가지

| 화면 | 보이는 것 | |
|---|---|---|
| 보드 `/` | 칸마다 카드. "내 차례"에서 고르기 · 승인 · 답하기를 그 자리에서 해요 | <img src="../../docs/images/turn.png" width="320" alt="보드에서 내 차례를 연 모습"> |
| 티켓 상세 `/detail.html?id=T-12` | 개요, 작업 순서, 확인한 것과 못 한 것, 정하실 것, 그림, 댓글 | <img src="../../docs/images/detail.png" width="320" alt="티켓 상세"> |
| 일정 `/gantt.html` | 마일스톤부터 task 까지 기간 막대를 보는 화면 | <img src="../../docs/images/gantt.png" width="320" alt="일정"> |
| 작업자별 `/people.html` | 사람과 AI 역할마다 맡은 카드, 그 AI 가 듣는 중인지 | <img src="../../docs/images/people.png" width="320" alt="작업자별"> |

## AI 에게 이렇게 말해요

| 이렇게 말하면 | 일어나는 일 |
|---|---|
| "보드 띄우고 듣기 시작해" | 서버가 없으면 띄우고, 보드를 열고, 계속 들어요 |
| "이거 금요일로 미뤄" | 내가 보고 있는 카드를 읽어 마감을 옮기고, 함께 늘어난 상위 날짜를 알려 줘요 |
| "내 차례 뭐 있어" | 나를 기다리는 고르기 · 승인 · 답하기를 보여 줘요 |
| "보드 보여 줘" | 대화창이 보여 줄 수 있는 모양으로 대화창 안에 보드를 그려요 |
| "T-10 아래에 오류 문구 task 만들어" | 맞는 상위 아래에 티켓을 만들어요 |
| "보드 점검해 줘" | 깨진 파일, 규칙에 어긋난 상위와 날짜, WebP 가 아닌 그림, 한도를 넘는 파일을 알려 줘요 |
| "검수 칸 더해 줘" | 보드의 칸을 더하거나 이름을 바꿔요. 칸은 3개에서 7개까지예요 |
| "끝난 일은 내가 승인할게" | 끝난 일이 확인 필요에서 내 승인을 기다려요. "끝난 일은 자동으로 끝내 줘"라고 하면 다시 알아서 끝내요 |
| AI 에게 묻는 카드 댓글 | AI 가 대화창이 아니라 그 카드에 답해요 |

다른 티켓까지 줄어드는 일이면 AI 가 먼저 물어요. 예: "T-10 마감을 12-08 로 당기면 하위 T-13 의 마감도 12-10 → 12-08 로 줄어요. 맞출까요?"

## 내 프로젝트에 쓰기

```bash
cd 내-프로젝트
node <openticket 저장소>/src/cli/main.js init
```

`init` 은 네 가지를 깔아요. 이미 있는 것은 덮어쓰지 않아서 다시 돌려도 괜찮아요.

- `openticket/`: 보드 폴더
- `.claude/skills/openticket/`: AI 가 따라 하는 스킬 파일
- `.claude/launch.json` 의 `openticket` 항목 하나: Claude 앱이 미리보기 창에 보드를 여는 설정이에요. 다른 항목은 그대로 둬요
- `.claude/settings.json` 의 훅 하나: 내가 말할 때마다 AI 가 보드의 규칙과 지금 상태를 함께 받아요. 일을 시키면 AI 가 그 일을 티켓에 적고, 하는 동안 진행을 남기고, 끝나면 근거를 붙여 확인 필요로 올려요. 다른 설정은 그대로 둬요

원하지 않는 것은 `--no-skill`, `--no-preview`, `--no-hook` 으로 끄고, 시연용 티켓은 `--sample` 로 넣어요.

**이미 진행 중인 프로젝트라면** AI 에게 "지금까지 한 일을 보드로 옮겨 줘"라고 해요. AI 가 `openticket survey` 로 문서와 git 이력을 읽고 끝난 일, 하는 중인 일, 할 일의 초안을 나무로 보여 줘요. 좋다고 하면 `openticket import` 로 한 번에 넣어요. 프로젝트 파일은 읽기만 하고 바꾸지 않아요. 그다음 그 프로젝트에서 Claude Code 를 열고 "보드 띄우고 듣기 시작해"라고 말해요. 스킬을 새 판으로 바꾸려면 `.claude/skills/openticket/` 를 지우고 `init` 을 다시 돌려요.

**git:** `openticket/run/` 과 `openticket/config.local.json` 은 보드 폴더 안의 `.gitignore` 가 막아 두어 올라가지 않아요. 설정, 티켓, 댓글, 그림, 기록은 원하면 올려요. Open ticket 이 대신 커밋하거나 푸시하지는 않아요. git 이력은 `openticket survey` 가 읽기만 해요.

**그림과 보드 점검:** 화면에 붙여 넣거나 `openticket attach` 로 붙인 그림은 WebP 로 저장돼요. PNG 는 Open ticket 이 스스로 바꾸고 1MB 한도를 넘으면 한도 안으로 줄여요. JPEG 와 GIF, 그리고 한도를 넘는 WebP 는 까닭을 알리고 받지 않아요. 서버는 고친 이력이 10건 쌓일 때마다 보드를 점검하고, 문제가 있으면 화면과 듣고 있는 AI 에게 알려요. `openticket doctor` 는 같은 점검을 원할 때 돌리고, `openticket webp --all` 은 보드에 남은 옛 PNG 그림을 한 번에 WebP 로 바꿔요. 10건과 1MB 라는 두 숫자는 `openticket/config.json` 의 `check.everyEdits` 와 `content.maxBytes` 에 있고, `check.everyEdits` 를 0 으로 두면 점검을 꺼요.

<details>
<summary>폴더 모양</summary>

```
내-프로젝트/
├─ .claude/
│  ├─ skills/openticket/   AI 용 스킬, init 이 복사
│  ├─ launch.json          미리보기 창 설정, init 이 openticket 항목을 더함
│  └─ settings.json        훅 설정, init 이 훅 하나를 더함
└─ openticket/              보드에 필요한 것이 다 여기 모임
   ├─ config.json           단계 이름, 상태 칸, 참여자, 중요한 알림을 물을지, 끝난 일의 확인 방식, 보드 점검, 크기 한도
   ├─ config.local.json     이 컴퓨터에서만: 기본으로 받을 AI 대화, 보낼 명령이나 주소, 포트. git 에 안 올림
   ├─ events.jsonl          기록: 누가 언제 무엇을 했나, 한 줄에 한 건
   ├─ tickets/
   │  ├─ M-1.md             마일스톤
   │  ├─ T-12.md            티켓 한 장 = 글 파일 하나
   │  └─ T-12.comments.md   그 티켓의 댓글
   ├─ images/T-12/1.webp    WebP 그림은 티켓 번호 폴더 아래 차례 번호로
   └─ run/                  켜져 있는 동안의 메모: 누가 무엇을 보는지, 어느 AI 가 듣는지. git 에 안 올림
```
</details>

## 알아 둘 규칙 셋

- **단계**는 마일스톤 › epic › feature › task 예요. 1차 공개처럼 목표 날짜가 있는 매듭, 회원 기능 같은 큰 묶음, 로그인 만들기 같은 기능 하나, 로그인 화면 기획 같은 할 일 하나의 차례예요. task 아래에는 티켓을 달 수 없어요.
- **날짜.** 상위 티켓의 기간은 늘 하위를 담아요. 하위를 늘리면 상위도 따라 늘어요. 내가 고친 것 때문에 다른 티켓 날짜가 바뀌면 화면이 먼저 알려 줘요.
- **정하는 건 사람, 끝난 일은 알아서.** AI 가 근거를 붙여 일을 올리면 바로 끝남으로 가고, 새로 끝난 일로 알려 줘요. 내 차례로 오는 것은 선택지 고르기와 물음에 답하기예요. 그것이 남은 일은 끝나지 않고 확인 필요에서 기다려요. AI 는 선택지와 걸림, 추천을 올리고, 내가 말로 고른 것만 옮겨 적어요. 끝난 일도 하나하나 승인하려면 AI 에게 그렇게 말해요. 그러면 승인도 내 차례로 와요. 시연 보드는 처음부터 이렇게 되어 있어서 T-15 가 내 승인을 기다려요.

## 명령

`openticket` 은 `node <openticket 저장소>/src/cli/main.js` 로 불러요. 저장소에서 `npm link` 를 한 번 쳐 두면 짧은 이름으로 불러요.

| 명령 | 하는 일 |
|---|---|
| `openticket init [--sample]` | 보드를 만들고 스킬, 미리보기 설정, 훅을 깔아요 |
| `openticket survey` | 이미 진행 중인 프로젝트의 문서와 git 이력에서 보드로 옮길 재료를 모아요 |
| `openticket import --from drafts.json --dry-run` | 초안 여러 장을 나무로 미리 봐요. `--dry-run` 을 빼면 한 번에 넣어요 |
| `openticket serve` | 서버를 띄워요. 기본 주소는 `127.0.0.1:4519`. `--allow-delivery` 를 붙이면 `openticket/config.local.json` 의 명령이나 주소로 보내기를 허락해요 |
| `openticket list` · `show <id>` | 티켓 목록 · 한 장을 댓글과 함께 |
| `openticket new task "<제목>" --parent T-10` | 티켓 만들기 |
| `openticket set <id> --due 2026-12-11` | 칸 고치기: 날짜, 담당, 요약 등 |
| `openticket move <id> review` | 카드를 다른 칸으로 |
| `openticket config` | 보드의 칸과 끝난 일의 확인 방식을 보고 바꿔요 |
| `openticket people` | AI 역할을 보고 더하고 이름을 바꾸고 빼요. 대화가 없는 역할의 글은 다른 역할의 대화에 맡겨요 |
| `openticket comment <id> "<글>" --ask --to me` | 물음은 `--ask`, 알림은 `--note` 로 다는 댓글 |
| `openticket attach <id> shot.png` | 그림 붙이기. PNG 는 WebP 로 바꾸고 한도에 맞춰 줄여요 |
| `openticket doctor` | 보드 점검: 파일 모양, 상위 · 단계 · 날짜, WebP 가 아닌 그림, 한도를 넘는 파일 |
| `openticket webp shot.png` · `webp --all` | PNG 그림을 WebP 로 바꿔 옆에 두기 · 보드의 옛 PNG 그림을 한 번에 WebP 로 |
| `openticket turn --as me` | 나를 기다리는 일 |
| `openticket draw board --format md` | 대화창에 그릴 보드 |
| `openticket wait --as <role>` | 일이 생길 때까지 한 번 기다리기. AI 가 써요 |

모든 명령과 출력: [skills/openticket/references/commands.md](../../skills/openticket/references/commands.md).

## 필요한 것

Node 24 이상, 코드를 받을 git, AI 쪽의 Claude Code 가 있으면 돼요. Open ticket 자체에는 계정, API 키, Docker, 유료 서비스가 필요 없어요.

## 지원 환경

- macOS, Node 24 이상
- 열린 대화 깨우기: 터미널이나 Claude 앱의 Claude Code
- 티켓 읽고 쓰기: 셸 명령을 칠 수 있는 어떤 도구든

## 앞으로 할 것

- npm 으로 설치하기
- 터치로 카드 끌기
- 여러 컴퓨터에서 한 보드 함께 쓰기
- 영어 화면
- Claude Code 가 아닌 AI 도구의 대화 깨우기

## 자주 묻는 것

<details><summary>계정이 있어야 하나요?</summary>

아니요. Open ticket 에는 가입도 키도 없어요. Claude Code 는 원래대로 따로 로그인해요.
</details>

<details><summary>데이터는 어디 있나요?</summary>

내 프로젝트의 `openticket/` 폴더에 있어요. 마크다운과 JSON 파일, WebP 그림이에요. Open ticket 은 다른 곳에 남기지 않고, 내 AI 가 보드에서 읽은 내용은 그 대화와 함께 내가 쓰는 AI 서비스로 가요.
</details>

<details><summary><code>init</code> 뒤에 무엇이 보이면 된 건가요?</summary>

할 일, 진행 중, 확인 필요, 끝남 칸 넷이 빈 보드예요. 칸의 이름과 개수는 AI 에게 말해 바꿔요. 첫 티켓은 AI 에게 "티켓 만들어"라고 하거나 `openticket new task "<제목>"` 으로 만들어요.
</details>

<details><summary>포트를 바꾸려면요?</summary>

시연은 `npm run demo -- --port 4600`, 그 밖에는 `openticket serve --port 4600`. 그 포트를 누가 쓰고 있으면 다음 빈 포트로 띄우고 실제 주소를 찍어요.
</details>

<details><summary>서버는 어떻게 꺼요?</summary>

직접 띄운 것은 그 터미널에서 Ctrl+C. AI 가 띄운 것은 AI 에게 꺼 달라고 하거나, `openticket/run/server.json` 에 적힌 `pid` 의 프로세스를 끝내요.
</details>

<details><summary>처음부터 다시 하거나 지우려면요?</summary>

시연은 `demo/` 를 지우고 `npm run demo` 를 다시. 내 프로젝트는 `openticket/`, `.claude/skills/openticket/`, `.claude/launch.json` 의 `openticket` 항목, `.claude/settings.json` 의 `hook.js` 훅을 지워요.
</details>

<details><summary>보드를 여러 개 동시에 띄울 수 있나요?</summary>

네, 프로젝트마다 보드 하나, 서버 하나예요. 같은 보드에 서버를 또 띄우면 "서버가 이미 떠 있음"으로 거절돼요. 두 프로젝트가 같은 포트를 달라고 하면 이웃 포트로 갈려요.
</details>

<details><summary>듣는 AI 가 없으면요?</summary>

내가 한 일은 그대로 저장되고, 보드에 "듣는 AI 없음"이 떠요. 그 일은 받을 역할 몫으로 쌓여 있다가, 그 역할로 듣기 시작하는 대화가 새 대화여도 곧바로 받아요.
</details>

<details><summary>AI 역할 여럿이 함께 일할 수 있나요?</summary>

네. 새 보드는 나와 AI 역할 하나로 시작해요. 역할은 `openticket people add` 로 더하고, 따로 대화를 두지 않을 역할의 글은 `openticket people host` 로 다른 역할의 대화에 맡겨요. 대화 하나가 역할 하나로 듣고, 그 역할에게 온 것을 받아요. 시연 보드에는 기획자, 웹 개발자, 서버 개발자, 법무 네 역할이 있어요.
</details>

<details><summary>노션이나 Jira 에서 가져올 수 있나요?</summary>

아직은 안 돼요.
</details>

<details><summary>Claude 가 아닌 AI 도구에서도 되나요?</summary>

티켓을 읽고 쓰는 명령은 보통의 셸 명령이라 어떤 도구에서도 쓸 수 있어요. 열린 대화를 깨우는 기능은 Claude Code 를 지원해요.
</details>

## 문서 길잡이

아래 문서는 한국어예요.

| 하고 싶은 일 | 읽을 문서 |
|---|---|
| 폴더 · 파일 · 데이터 모양 알기 | [docs/specs/data-spec.md](../../docs/specs/data-spec.md) |
| AI 가 무엇을 하라고 배우는지 보기 | [skills/openticket/SKILL.md](../../skills/openticket/SKILL.md) |

## 함께 만들기

[규격](../../docs/specs/data-spec.md)을 먼저 고치고, 그다음 시험, 그다음 코드를 고쳐요. 보내기 전에 `npm test` 를 돌리고, 의존성은 더하지 말아 주세요.

## 기여자

[![기여자](https://contrib.rocks/image?repo=scv-c/openticket)](https://github.com/scv-c/openticket/graphs/contributors)

## 라이선스

Copyright © 2026 scv-c

Apache-2.0

## 글꼴

화면 글꼴은 [Pretendard 1.3.9](https://github.com/orioncactus/pretendard)예요.
Copyright (c) 2021 Kil Hyung-jin, with Reserved Font Name 'Pretendard'.
`web/fonts/` 의 글꼴 파일은 SIL Open Font License 1.1 을 따르고, 허가 글은 같은 폴더의 `LICENSE.txt` 예요. 이 저장소의 코드 라이선스는 글꼴 파일에 적용되지 않아요.
