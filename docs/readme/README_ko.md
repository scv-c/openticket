<div align="center">

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../docs/design/icon/mark/lockup-horizontal-dark.svg">
    <img src="../../docs/design/icon/mark/lockup-horizontal.svg" alt="Open ticket" height="40">
  </picture>
</p>

[English](../../README.md) · [简体中文](README_zh-Hans.md) · [繁體中文](README_zh-Hant.md) · [Español](README_es.md) · [Français](README_fr.md) · [Bahasa Indonesia](README_id.md) · [日本語](README_ja.md) · **한국어** · [Русский](README_ru.md) · [Tiếng Việt](README_vi.md) <!-- synced with README.md blob faa34e521ff16ab982bc41fc50a4016178632a74 -->

[![Docs](https://img.shields.io/badge/docs-scv--c.github.io%2Fopenticket-1f6feb)](https://scv-c.github.io/openticket/ko/) [![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](../../LICENSE) [![Node 24 or newer](https://img.shields.io/badge/node-%3E%3D24-339933)](../../package.json) [![Tests](https://github.com/scv-c/openticket/actions/workflows/test.yml/badge.svg)](https://github.com/scv-c/openticket/actions/workflows/test.yml)

Open ticket, Manage projects with AI!

**[안내서 보기](https://scv-c.github.io/openticket/ko/)**

</div>

# Open ticket

**Open ticket**은 나와 Claude Code가 함께 쓰는 작업 보드예요. 보드는 Claude 데스크톱 앱의 미리보기 창이나 브라우저 탭에 띄워 두고, 이미 이야기를 나누고 있던 Claude Code 대화는 보드에 일이 생기기를 기다리며 듣고 있어요. 카드에 댓글을 달거나 카드를 옮기거나 마감을 바꾸면 그 대화가 바로 알아차리니, 화면에서 한 일을 대화창에 다시 설명할 필요가 없어요. AI의 답도 보드에 올라와요. AI는 Open ticket의 명령으로 일해서 AI가 단 댓글이나 새로 만든 티켓, 옮긴 카드가 그때그때 내 화면에 나타나요.

보드에 사람은 나 한 명이고, AI 역할은 기획자, 서버 개발자처럼 필요한 만큼 둘 수 있어요. 역할마다 자기 대화에서 듣고, 한 대화가 다른 역할 앞으로 온 글을 대신 받게 할 수도 있어요. 카드에서 한 일은 그 카드를 맡은 역할에게, 댓글은 내가 고른 역할에게 가니까 이미 맥락을 알고 있는 대화가 받아요. 나와 AI는 서로 어느 카드를 보고 있는지(AI 쪽은 마지막으로 읽거나 고친 티켓) 알 수 있어서 티켓 번호를 대지 않고 "이거 금요일로 미뤄"라고만 해도 통해요. AI가 내 결정이나 답을 기다릴 때는 그 카드에 물어 두고, 화면 맨 위의 "내 차례" 칩이 나를 기다리는 일을 한데 모아 보여 줘요.

티켓은 내 프로젝트 안 `openticket/` 폴더의 마크다운 파일이에요. 코드처럼 읽고 바뀐 곳을 비교하고 커밋할 수 있어요. 나중에 Open ticket을 쓰지 않게 되어도 그대로 읽혀요. Open ticket은 Node 하나로 돌아가서 따로 설치할 패키지도 없어요.

![보드: 칸 넷에 카드가 놓임. 내가 보는 카드는 파란 테두리, 서버 개발자 AI가 보는 카드는 초록 테두리](../../docs/images/board.png)

시연 보드의 모습이에요. "나"라고 붙은 파란 테두리가 내가 보고 있는 카드이고, 초록 테두리는 서버 개발자 AI가 보고 있는 카드예요. 카드 모서리의 댓글 핀에는 댓글 묶음이 달려 있고 핀에 빨간 느낌표가 붙어 있으면 그중 아직 읽지 않은 댓글이 있다는 뜻이에요.

<br>

# 왜 Open ticket이 AI 친화적인가

우리가 써 본 AI 도구와 콘솔은 대부분 한 방향만 지원해요. AI가 한 일을 사람에게 보여 주고 갱신하는 데까지는 되지만, 사람이 그 화면에서 한 일이 AI가 일하고 있는 대화로 돌아가는 반대 방향은 없어요. 그런 도구는 대개 SaaS로 제공되거나 이미 틀이 잡힌 프로젝트 관리 서비스라서, AI가 결과를 올려 넣을 수는 있어도 AI의 대화로 들어갈 길은 없어요. Open ticket은 빠져 있던 그 방향, 곧 보드에서 한 일이 일하고 있는 대화로 돌아가는 길을 이어요.

그래서 어떤 직군의 사람이든 프로젝트 관리 도구를 따로 배우지 않고 AI에게 말하는 것만으로 자기만의 칸반 보드를 꾸려 프로젝트를 관리할 수 있게 하고 싶었어요. 아직은 처음 설치할 때 터미널이 필요하지만, 그다음부터는 티켓을 만들고 옮기고 진행을 적는 일을 AI가 명령으로 맡고 사람은 보드를 보며 카드를 가리키고 댓글을 달고 결정을 내려요.

AI에게 역할을 나눠 맡기거나 개인용 AI 환경을 꾸려 쓰는 사람이 늘고 있고, Open ticket은 그런 쓰임과 함께 가는 것을 염두에 두고 만들었어요. AI 역할마다 자기 대화에서 듣고 보드를 쓰는 법은 스킬 파일에서 배워요. 모든 일은 셸 명령 하나로 하고 티켓은 내 프로젝트의 글 파일이라 이미 꾸려 둔 환경 옆에 그대로 두고 쓸 수 있게 했어요.

<br>

# 바로 해 보기

Node 24 이상과 Claude Code가 있어야 하고, 지원하는 환경은 macOS예요. 화면은 한국어와 영어로 나와요. 새 보드는 한국어로 시작하고, 영어 보드를 쓰려면 AI에게 영어 보드로 만들어 달라고 하거나 `openticket init`에 `--lang en`을 붙여요. AI가 보드 쓰는 법을 배우는 스킬도 보드와 같은 언어로 깔리고, 보드 언어는 나중에 보드 설정 화면에서 바꿀 수도 있어요. 먼저 코드를 아무 폴더에나 받아요.

```bash
git clone https://github.com/scv-c/openticket
```

그다음 관리할 프로젝트에 보드를 만들어요. AI에게 시켜도 되고 직접 해도 돼요. 어느 쪽이든 끝나면 보드와 내가 정한 역할, 그리고 역할마다 그 글을 받는 대화가 생겨요. 아래에서 `<openticket>`은 받은 폴더이고, 명령의 `openticket`은 `node <openticket>/src/cli/main.js`를 줄인 거예요(그 폴더에서 `npm link`를 한 번 치면 그대로 쳐도 돼요).

| | AI에게 시키기 | 직접 하기 |
|---|---|---|
| 보드 만들기 | 내 프로젝트에서 Claude Code를 열고(터미널에서 `claude`, 또는 Claude 데스크톱 앱에서 그 폴더를 열기) 이렇게 붙여 넣어요.<br>`<openticket>/skills/openticket/SKILL.md를 읽고 이 프로젝트에 Open ticket 보드를 만들어 줘` | 내 프로젝트에서 `openticket init`을 쳐요 |
| 보드 열기 | AI가 보드 서버를 띄우고 보드를 열어요 | 내 프로젝트에서 `openticket serve`를 치고 찍힌 주소를 열어요. 처음 열면 짧은 안내가 화면의 자리를 보여 줘요 |
| 역할 | AI가 이 대화 하나로 다 받을지 역할을 나눌지 묻고, 내가 말한 이름 그대로 써요. 미리 정해 둔 이름은 없어요 | 내가 지은 이름으로 역할을 더해요. 맨 위의 톱니 단추로 여는 보드 설정 화면에서 하거나, `openticket people add design 디자이너` 같은 명령으로 해요 |
| 대화 | AI는 이 대화에서 듣고, 더한 역할의 글은 이 대화가 대신 받거나 역할마다 대화를 여는 것을 도와요 | 역할마다 내 프로젝트에서 Claude Code를 열고 `openticket 보드에서 디자이너(design)로 듣기 시작해`를 붙여 넣어요. 듣고 있는 역할이 대신 받게 하려면 `openticket people host design ai`예요. 어느 역할이 듣고 있는지는 담당별 화면에 보여요 |
| 처음 해 보기 | AI가 보드에 "Open ticket 처음 해 보기" 카드를 넣고 다섯 단계를 하나씩 이끌어요. 내 일을 카드에 올리는 것부터 방금 누른 카드를 "이거"로 가리켜 말하는 것까지예요 | 그 대화에 "보드 띄우고 듣기 시작해"라고 하면, 티켓이 아직 없는 보드에서는 AI가 같은 카드를 권해요 |

AI가 보드를 열 때는 `?session=…`으로 끝나는 주소를 써요. 세션은 열려 있는 AI 대화 하나를 말하고, 이 주소로 보드를 열면 내 화면이 어느 대화의 것인지 보드가 알게 돼요. 그래서 어느 역할에게 갈지 정해지지 않은 일은 그 대화가 받아요. Claude 데스크톱 앱에서는 미리보기 창이 이 주소를 알아서 열고, 터미널이라면 브라우저 주소창에 붙여 넣으면 돼요. 주소를 놓쳤으면 AI에게 `openticket url`을 다시 쳐 달라고 해요.

막히면 받은 `openticket` 폴더의 맨 위에서 Claude Code를 열고 이 줄을 붙여 넣어요.

```
docs/readme/README_ko.md와 skills/openticket/SKILL.md를 읽고, <경로>에 있는 내 프로젝트에 Open ticket을 설치하도록 도와준 뒤 내가 무엇을 누르면 되는지 알려 줘.
```

## 화면부터 보기

AI를 잇기 전에 화면부터 둘러보고 싶으면 시연 보드를 띄워요. 시연 보드의 티켓과 댓글, AI 역할 넷(기획자, 웹 개발자, 서버 개발자, 법무)은 보여 드리려고 지어낸 예시예요. 내 프로젝트의 보드는 나와 AI 하나로 시작하고, 역할은 내가 이름을 지어 더해요.

```bash
cd openticket
npm run demo
```

`npm run demo`는 `demo/openticket`에 보드를 만들고 이 터미널에서 보드 서버를 띄워요. 서버가 도는 동안 이 터미널은 켜 두고(끌 때는 Ctrl+C), 브라우저로 <http://127.0.0.1:4519>를 열어요. 할 일, 진행 중, 확인 필요, 끝남 칸 넷에 카드 여섯 장이 보이면 된 거예요. 맨 위의 "내 차례" 칩에는 4건이 떠 있을 텐데, 시연 보드에 내가 정할 것 하나, 내가 답할 물음 둘, 내 승인을 기다리는 끝난 일(T-15) 하나가 미리 들어 있어서 그래요.

영어 시연 보드를 보려면 `npm run demo` 전에 `node src/cli/main.js init --sample --lang en --board demo/openticket`을 돌려요. 시연 보드를 이미 띄운 적이 있으면 `demo/`를 지우고 해요.

<br>

# 두 가지 쓰는 법

일은 보드에서 직접 올려도 되고 대화에서 AI에게 시켜도 돼요. 어느 쪽이든 같은 카드가 생겨서 한 보드에서 섞어 쓸 수 있어요.

- **보드에서 직접**: 할 일 칸 맨 아래의 '+ 카드 만들기'를 눌러 할 일을 한 줄로 적고 담당을 골라요. 내가 할 일이면 나를 고르고 '만들기'를 눌러요. AI 역할을 고르고 '맡기기'를 누르면, 그 역할에게 이 일을 맡아 달라는 댓글이 달린 카드가 생기고 그 역할의 글을 받는 대화가 바로 일을 시작해요.
- **대화에서**: 할 일을 평소 말로 AI에게 시켜요. AI가 카드를 만들거나 이미 있는 카드를 찾아 잇고, 하는 동안 진행을 적고, 끝나면 확인한 것을 붙여 올려요.

화면에서 내가 한 일은 그 카드를 맡은 AI 역할에게, 댓글은 내가 고른 역할에게 가요. AI가 한 일은 내 화면에 바로 보이고 아무도 깨우지 않아요.

<br>

# 한 바퀴가 도는 모양

<p align="center"><img src="../../docs/images/how-it-works.svg" width="560" alt="한 바퀴: 보드에서 한 일은 로컬 서버를 거쳐 그 일을 받을 AI 대화에 닿고, AI가 명령으로 답한 것은 보드에 바로 보이며, 티켓은 모두 내 프로젝트의 글 파일로 남아요"></p>

보드와 대화 사이에는 내 컴퓨터에서 도는 작은 서버 하나만 있어요. AI는 듣기 시작할 때 `openticket wait` 명령을 뒤에서 돌려 두는데, 이 명령은 내가 보드에서 무언가 할 때까지 기다리기만 해요. 내가 무언가 하면 서버는 그 일을 기록하고 무슨 일이 있었는지 한 줄로 출력하고 나서 그 명령을 끝내요. Claude Code는 뒤에서 돌던 명령이 끝나면 그 대화를 깨우니, AI는 그 줄을 읽고 Open ticket 명령으로 답한 뒤 다시 기다리기 시작해요. 그동안 서버는 바뀐 것을 내 화면에 보여 줘요.

댓글과 선택지 고르기, 승인, 되돌리기는 대화를 바로 깨워요. 카드 옮기기나 날짜 바꾸기 같은 고침은 내 손이 멈출 때까지(기본 3초) 기다렸다가 한꺼번에 가서, 카드 다섯 장을 옮겨도 듣고 있는 대화는 한 번만 깨어나요. 명령이나 웹 주소로 일을 받게 해 두었다면(아래 '내 컴퓨터 밖으로 나가는 것') 고침이 하나씩 따로 가요. 기다리는 동안에는 아무것도 들지 않고, 한 번 깨어날 때마다 그 대화에서 말을 한 번 주고받는 만큼 사용량이 들어요.

AI가 한 일은 아무도 깨우지 않아요. 그래서 AI 역할끼리 서로를 깨우며 끝없이 맴도는 일은 없어요. AI 역할끼리도 카드에 댓글을 남길 수는 있고, 받은 역할은 다음에 깨어날 때 그 댓글을 읽어요.

서버는 모든 일을 차례대로 `openticket/events.jsonl`에 적고 역할마다 어디까지 받았는지 기억해요. 그래서 한동안 듣지 않던 대화나 같은 역할로 새로 연 대화도 다시 듣기 시작하면 그사이 놓친 일을 바로 받아요.

Open ticket은 MCP를 쓰지 않아요. MCP로는 AI가 서버의 도구를 부를 수는 있어도, 서버가 쉬고 있는 대화를 깨우거나 새 대화를 열 수는 없어요. MCP였다면 AI는 다음에 보드를 확인해 볼 때가 되어서야 내가 화면에서 한 일을 알았을 거예요.

<br>

# 내 컴퓨터 밖으로 나가는 것

보드 서버는 `127.0.0.1`에서만 연결을 받아서 다른 컴퓨터는 닿을 수 없고, 스스로 밖으로 보내는 것도 없어요. 화면도 인터넷에 요청을 보내지 않고, 글꼴까지 코드와 함께 들어 있어요. 밖으로 나가는 것은 내 AI가 보드에서 읽은 내용이고, 이것은 그 대화의 다른 내용과 함께 내가 쓰는 AI 서비스로 가요. 훅이 내가 보내는 말마다 붙이는 짧은 줄들(아래 '내 프로젝트에 쓰기')도 마찬가지예요.

Open ticket은 듣고 있는 대화가 없어 남는 일을 `openticket/config.local.json`에 정해 둔 명령이나 웹 주소로 넘길 수도 있어요. 명령은 그 일을 JSON으로 표준 입력에 받아 실행되고, 웹 주소로는 같은 JSON을 POST로 보내요. 그 일을 받을 역할로 쓰던 대화가 지난 7일 안에 있고 지금 듣고 있지 않으면, JSON의 `roles[].session`에 그 대화의 번호가 실리고 명령에는 환경 변수 `OPENTICKET_SESSION`으로도 가요. 그래서 받는 프로그램은 새 대화를 열지 않고 그 대화를 이어 갈 수 있어요. 받는 프로그램이 보드에 쓸 때는 쓰는 명령마다 `--as <역할>`을 붙여요. 빠지면 그 쓰기는 거절되거나, 내가 한 일로 적혀 다시 보내져요. 이 기능은 내가 허락해야 켜져요. 서버를 `openticket serve --allow-delivery`로 띄우거나 `OPENTICKET_ALLOW_DELIVERY=1`을 주면 돼요. 이 파일은 남이 건넨 보드 폴더에 들어 있을 수도 있는데, 남의 보드를 열었다는 이유만으로 그 안의 명령이 돌아서는 안 되기 때문이에요.

<br>

# 알아 둘 규칙

티켓은 마일스톤 › epic › feature › task 네 단계로 나뉘어요. 마일스톤은 1차 공개처럼 목표 날짜가 있는 매듭이에요. epic은 회원 기능처럼 그 안의 큰 덩어리, feature는 로그인 같은 기능 하나, task는 로그인 화면 기획 같은 일 한 가지예요. task가 가장 작은 단위라 그 아래에는 티켓을 달 수 없어요.

상위 티켓의 기간은 늘 하위 티켓의 기간을 감싸요. 하위를 상위 밖으로 늘리면 상위도 맨 위까지 차례로 따라 늘어요. 하위와 날짜가 꼭 맞던 상위는 하위가 줄어들 때도 따라 줄고, 내가 여유를 두고 넓게 잡아 둔 상위는 그 여유를 그대로 지켜요. 화면에서 고친 것 때문에 다른 티켓의 날짜가 바뀌게 되면, 저장하기 전에 어느 티켓이 어떻게 바뀌는지 먼저 보여 줘요.

AI는 일을 마치면 근거, 곧 무엇을 확인했고 무엇을 확인하지 못했는지를 붙여 카드를 확인 필요로 옮겨요. 새 보드라면 카드는 그 길로 끝남으로 가고 새로 끝난 일로 알려 주는데, 그 티켓에 내가 고르거나 답할 것이 남아 있으면 확인 필요에서 기다려요. 정하는 일은 사람 몫으로 남아서 내 차례로 오는 것은 이 고르기와 답하기이고, AI는 선택지마다 걸리는 점과 추천을 붙여 올리지만 내가 실제로 고른 것만 옮겨 적어요. 끝난 일도 하나하나 내가 승인하고 싶다면 AI에게 그렇게 말해요. 그러면 승인도 내 차례로 와요. 시연 보드가 처음부터 이렇게 되어 있어서 T-15가 내 승인을 기다리고 있어요.

<br>

# 화면 네 가지

네 화면 모두 같은 티켓을 보여 주고 무언가 바뀌면 바로 따라 바뀌어요.

| 화면 | 보이는 것 | |
|---|---|---|
| 보드 `/` | 칸마다 카드. "내 차례"에서 고르기 · 승인 · 답하기를 그 자리에서 해요. '마감 지남' 칩을 누르면 끝나지 않았는데 마감이 지난 카드만 봐요 | <img src="../../docs/images/turn.png" width="320" alt="보드에서 내 차례를 연 모습"> |
| 티켓 상세 `/detail.html?id=T-12` | 개요, 작업 순서, 확인한 것과 못 한 것, 정하실 것, 그림, 댓글 | <img src="../../docs/images/detail.png" width="320" alt="티켓 상세"> |
| 일정 `/gantt.html` | 마일스톤부터 task까지의 기간 막대. 보기만 하는 화면이에요. 위의 칩으로 '전체', '남은 일', '끝난 일', '마감 지남'을 골라 걸러요 | <img src="../../docs/images/gantt.png" width="320" alt="일정"> |
| 담당별 `/people.html` | 사람과 AI 역할마다 맡은 카드, 그 AI가 듣는 중인지 | <img src="../../docs/images/people.png" width="320" alt="담당별"> |

스프린트는 이름을 붙여 task를 묶는 기간이에요. 보드에 스프린트가 있으면 보드, 일정, 담당별의 거르는 줄 맨 앞에 스프린트 고르기 단추가 생겨서 한 스프린트의 일만 볼 수 있고, 처음에는 오늘이 든 스프린트가 골라져 있어요. 스프린트를 더하고 고치는 곳은 보드 설정의 '스프린트'이고, AI에게 말해도 돼요. 자세한 것은 안내서의 [보드 둘러보기](https://scv-c.github.io/openticket/ko/board-tour.html#스프린트-고르기)와 [설정](https://scv-c.github.io/openticket/ko/settings.html#스프린트)에 있어요.

<br>

# AI에게 이렇게 말해요

명령을 외울 필요는 없어요. 스킬이 AI에게 명령을 가르쳐 두었으니 평소 말로 시키면 돼요.

| 이렇게 말하면 | 일어나는 일 |
|---|---|
| "보드 띄우고 듣기 시작해" | 서버가 없으면 띄우고, 보드를 열고, 계속 들어요 |
| "이거 금요일로 미뤄" | 내가 보고 있는 카드를 읽어 마감을 옮기고, 함께 늘어난 상위 날짜를 알려 줘요 |
| "내 차례 뭐 있어" | 나를 기다리는 고르기 · 승인 · 답하기를 보여 줘요 |
| "보드 보여 줘" | 대화창이 보여 줄 수 있는 모양으로 대화창 안에 보드를 그려요 |
| "T-10 아래에 오류 문구 task 만들어" | 맞는 상위 아래에 티켓을 만들어요 |
| "보드 점검해 줘" | 깨진 파일, 규칙에 어긋난 상위와 날짜, WebP가 아닌 그림, 한도를 넘는 파일을 알려 줘요 |
| "검수 칸 추가해 줘" | 보드의 칸을 추가하거나 이름을 바꿔요. 칸은 3개에서 7개까지예요 |
| "다음 주를 스프린트로 잡아 줘" | 다음 주 날짜로 스프린트를 더해요. 스프린트는 내가 시킬 때만 바뀌고, 빼기 전에는 '스프린트 없는 일'로 갈 카드를 AI가 먼저 보여 줘요 |
| "끝난 일은 내가 승인할게" | 끝난 일이 확인 필요에서 내 승인을 기다려요. "끝난 일은 자동으로 끝내 줘"라고 하면 다시 알아서 끝내요 |
| AI에게 묻는 카드 댓글 | AI가 대화창이 아니라 그 카드에 답해요 |

다른 티켓까지 줄어드는 일이면 AI가 먼저 물어요. 예: "T-10 마감을 12-08로 당기면 하위 T-13의 마감도 12-10 → 12-08로 줄어요. 맞출까요?"

<br>

# 내 프로젝트에 쓰기

바로 해 보기에서는 AI가 `init`을 대신 돌려요. 직접 돌리려면 내 프로젝트의 맨 위에서 이렇게 해요.

```bash
cd 내-프로젝트
node <openticket 저장소>/src/cli/main.js init
```

`init`은 네 가지를 깔고 이미 있는 것은 덮어쓰지 않아서 다시 돌려도 괜찮아요.

- `openticket/`: 보드 폴더
- `.claude/skills/openticket/`: 보드 언어의 스킬을 복사한 것이에요. 한국어 보드는 이 저장소의 `skills/openticket/`을, 영어 보드는 `skills/openticket/en/`을 복사해요. Claude Code는 프로젝트의 스킬을 `.claude/skills/`에서 찾고, AI는 이 스킬에서 명령과 보드의 규칙을 배워요.
- `.claude/launch.json`의 `openticket` 항목: Claude 데스크톱 앱이 미리보기 창에 보드를 여는 설정이에요. AI도 이 항목에서 `openticket` 명령이 있는 곳을 찾으니, PATH에 따로 올려 둘 필요가 없어요.
- `.claude/settings.json`의 훅: 내가 보내는 말마다 짧은 세 줄을 붙여요. 보드가 무엇인지, 보드에 일을 적는 규칙, 그리고 지금 상태(내가 보고 있는 카드, 하는 중인 일, 나와 AI를 각각 기다리는 일의 수)예요. 그 대화가 듣는 역할에 하는 일이나 역할 정의가 적혀 있으면 그것을 보여 주는 한 줄이 더 붙어요. 그래서 대화로 시킨 일도 티켓에 적히고 하는 동안 진행이 남고, 끝나면 AI가 근거를 붙여 확인 필요로 올려요.

두 설정 파일의 다른 항목은 `init`이 건드리지 않아요. 원하지 않는 것은 `--no-skill`, `--no-preview`, `--no-hook`으로 끄고, 지어낸 시연용 티켓과 역할은 `--sample`로 넣어요. 그다음 그 프로젝트에서 Claude Code를 열고 "보드 띄우고 듣기 시작해"라고 말하면 돼요. 티켓이 아직 없는 보드라면 AI가 먼저 역할을 어떻게 둘지 묻고, 처음 해 보기 카드로 이끌어요. 나중에 스킬을 새 버전으로 바꾸거나, 보드 언어를 바꾼 뒤 스킬도 그 언어로 바꾸려면 `.claude/skills/openticket/`을 지우고 `init`을 다시 돌려요.

AI가 내 Claude Code 에이전트(예: 프로젝트의 `.claude/agents/`에 있는 것)로 역할을 더하면, 그 에이전트의 이름을 그 역할의 역할 정의로 적어 둬요. 나중에 그 역할로 듣는 대화도 같은 정의를 읽으니, 대화를 열 때 정의 이름을 따로 말하지 않아도 돼요. 자세한 것은 '자주 묻는 것'의 AI 역할 항목에 있어요.

## 이미 진행 중인 프로젝트라면

AI에게 "지금까지 한 일을 보드로 옮겨 줘"라고 해요. AI가 `openticket survey`로 문서와 git 이력을 읽고, 끝난 일과 하는 중인 일, 앞으로 할 일을 초안 티켓 트리로 보여 줘요. 좋다고 하면 `openticket import`로 한 번에 넣어요. 프로젝트 파일은 읽기만 하고 바꾸지 않아요. `init`도 프로젝트 맨 위에서 git 저장소나 마크다운 파일을 찾으면 끝날 때 이 방법을 알려 주고, 새 보드에서는 AI가 처음 해 보기의 한 단계로 이것을 권해요.

## git

보드 폴더에는 따로 `.gitignore`가 있어서 두 가지를 git에서 빼요. 서버가 켜져 있는 동안 메모를 남기는 `openticket/run/`과, 이 컴퓨터에서만 쓰는 설정인 `openticket/config.local.json`이에요. 설정, 티켓, 댓글, 그림, 기록은 저장소에 남기고 싶으면 커밋하면 돼요. Open ticket이 대신 커밋하거나 푸시하는 일은 없고, git 이력은 `openticket survey`가 읽을 때만 봐요.

## 그림과 보드 점검

화면에 붙여 넣거나 `openticket attach`로 붙인 그림은 WebP로 저장돼요. WebP는 같은 그림의 PNG보다 보통 절반도 안 되는 크기라 커밋하는 보드 폴더가 가벼워져요. PNG는 Open ticket이 이미지 라이브러리 없이 스스로 바꾸는데, 바꾼 뒤에도 1MB 한도를 넘으면 한도 안에 들 때까지 줄여요. JPEG와 GIF는 바꿀 수 없어서 까닭을 알리고 받지 않아요. 한도를 넘는 WebP도 마찬가지예요.

티켓은 사람이나 AI가 직접 고칠 수도 있는 글 파일이라 서버는 고친 기록이 10건 쌓일 때마다 보드 전체를 점검하고 문제가 있으면 화면과 듣고 있는 AI에게 알려요. 같은 점검은 `openticket doctor`로 언제든 돌릴 수 있고, 보드에 남은 옛 PNG 그림은 `openticket webp --all`로 한 번에 WebP로 바꿀 수 있어요. 두 숫자는 `openticket/config.json`의 설정이에요. 10건은 `check.everyEdits`(0이면 점검을 끔), 1MB는 `content.maxBytes`예요. 보드 설정 화면이나 `openticket config`로 바꿔요.

<details>
<summary>폴더 모양</summary>

```
내-프로젝트/
├─ .claude/
│  ├─ skills/openticket/   AI용 스킬, init이 복사
│  ├─ launch.json          미리보기 창 설정, init이 openticket 항목을 추가함
│  └─ settings.json        훅 설정, init이 훅 하나를 추가함
└─ openticket/              보드에 필요한 것이 다 여기 모임
   ├─ config.json           단계 이름, 상태 칸, 참여자, 스프린트, 중요한 알림을 물을지, 끝난 일의 확인 방식, 보드 점검, 크기 한도
   ├─ config.local.json     이 컴퓨터에서만: 기본으로 받을 AI 대화, 보낼 명령이나 주소, 포트. git에 안 올림
   ├─ events.jsonl          기록: 누가 언제 무엇을 했나, 한 줄에 한 건
   ├─ tickets/
   │  ├─ M-1.md             마일스톤
   │  ├─ T-12.md            티켓 한 장 = 글 파일 하나
   │  └─ T-12.comments.md   그 티켓의 댓글
   ├─ images/T-12/1.webp    WebP 그림은 티켓 번호 폴더 아래 차례 번호로
   └─ run/                  켜져 있는 동안의 메모: 누가 무엇을 보는지, 어느 AI가 듣는지. git에 안 올림
```
</details>

<br>

# 명령

명령은 AI가 쓰지만 내가 직접 쳐도 되고, 내 터미널에서 친 명령은 내가 한 일로 기록돼요. `openticket`은 `node <openticket 저장소>/src/cli/main.js`를 줄여 쓴 것이고, 저장소에서 `npm link`를 한 번 해 두면 짧은 이름으로 부를 수 있어요.

| 명령 | 하는 일 |
|---|---|
| `openticket init [--sample] [--lang en] [--port <n>]` | 보드를 만들고 스킬, 미리보기 설정, 훅을 깔아요. `--lang en`이면 영어 보드와 영어 스킬, `--port`는 보드의 포트 |
| `openticket survey` | 이미 진행 중인 프로젝트의 문서와 git 이력에서 보드로 옮길 재료를 모아요 |
| `openticket import --from drafts.json --dry-run` | 초안 여러 장을 트리로 미리 봐요. `--dry-run`을 빼면 한 번에 넣어요 |
| `openticket serve` | 서버를 띄워요. 기본 주소는 `127.0.0.1:4519`. `--allow-delivery`를 붙이면 `openticket/config.local.json`의 명령이나 주소로 보내기를 허락해요 |
| `openticket url` | 이 대화의 보드 주소(`?session=…`으로 끝남)를 찍어요 |
| `openticket list` · `show <id>` | 티켓 목록 · 한 장을 댓글과 함께. `list`는 칸, 담당, 단계, 상위, 스프린트로 거르고, 보드에 없는 값이면 빈 목록 대신 거절해요 |
| `openticket new task "<제목>" --parent T-10` | 티켓 만들기 |
| `openticket set <id> --due 2026-12-11` | 티켓 내용 고치기: 날짜, 담당, 스프린트, 요약 등 |
| `openticket move <id> review` | 카드를 다른 칸으로. `review`는 확인 필요 칸 |
| `openticket config` | 보드 설정을 보고 바꿔요: 칸, 단계 이름, 언어, 끝난 일의 확인 방식 등 |
| `openticket people` | AI 역할을 보고, 추가하고, 이름을 바꾸고, 빼요. 역할이 하는 일과 역할 정의를 적고, 대화가 없는 역할의 글은 다른 역할의 대화에 맡겨요 |
| `openticket sprint` | 스프린트를 보고, 더하고, 고치고, 빼요 |
| `openticket comment <id> "<글>" --ask --to me` | 물음은 `--ask`, 알림은 `--note`로 다는 댓글 |
| `openticket attach <id> shot.png` | 그림 붙이기. PNG는 WebP로 바꾸고 한도에 맞춰 줄여요 |
| `openticket doctor` | 보드 점검: 파일 모양, 상위 · 단계 · 날짜, WebP가 아닌 그림, 한도를 넘는 파일 |
| `openticket webp shot.png` · `webp --all` | PNG 그림을 WebP로 바꿔 옆에 두기 · 보드의 옛 PNG 그림을 한 번에 WebP로 |
| `openticket turn --as me` | 나를 기다리는 일 |
| `openticket draw board --format md` | 대화창에 그릴 보드 |
| `openticket wait --as <role>` | 일이 생길 때까지 한 번 기다리기. AI가 써요 |

모든 명령과 출력: [skills/openticket/references/commands.md](../../skills/openticket/references/commands.md)

<br>

# 필요한 것

Node 24 이상, 코드를 받을 git, AI 쪽을 맡을 Claude Code가 있으면 돼요. Open ticket 자체에는 계정, API 키, Docker, 유료 서비스가 필요 없어요.

지원하는 환경은 macOS예요. 열려 있는 대화를 깨우는 기능은 터미널이나 Claude 데스크톱 앱의 Claude Code에서 되고, 티켓을 읽고 쓰는 일은 셸 명령을 칠 수 있는 도구라면 어디서든 돼요.

<br>

# 앞으로 할 것

- npm으로 설치하기
- 터치로 카드 끌기
- 여러 컴퓨터에서 한 보드 함께 쓰기
- Claude Code가 아닌 AI 도구의 대화 깨우기

<br>

# 자주 묻는 것

<details><summary>일은 내가 직접 맡기나요, AI가 다 하나요?</summary>

둘 다 돼요. 할 일 칸의 '+ 카드 만들기'로 카드를 만들어 내가 하거나 AI 역할에게 맡겨도 되고, 대화에서 AI에게 시키면 AI가 카드를 만들고 진행을 적어요. 어느 쪽이든 같은 보드에 남아요. 자세한 것은 '두 가지 쓰는 법'에 있어요.
</details>

<details><summary>카드를 진행 중으로 옮기면 어떻게 되나요?</summary>

AI 역할이 맡은 카드를 할 일에서 진행 중으로 옮기면 그 역할이 일을 시작하고, 시작한다는 말을 카드에 남겨요. AI가 미리 짜 둔 카드처럼 할 일에서 기다리는 AI의 카드는 이렇게 시작시켜요. '맡기기'로 맡긴 카드는 옮기지 않아도 바로 시작해요. 확인 필요에 있는 카드를 끝남으로 옮기면 승인이고, 진행 중으로 옮기면 내가 적은 이유 한 줄과 함께 되돌리기예요. 그 밖의 옮기기는 AI가 알고만 있다가, 하던 카드가 할 일로 돌아왔을 때처럼 뜻이 갈릴 때만 짧게 물어요.
</details>

<details><summary>계정이 있어야 하나요?</summary>

아니요. Open ticket에는 가입도 키도 없고, Claude Code만 원래대로 따로 로그인해요.
</details>

<details><summary>데이터는 어디 있나요?</summary>

내 프로젝트의 `openticket/` 폴더에 마크다운과 JSON 파일, WebP 그림으로 있어요. Open ticket은 다른 곳에 아무것도 남기지 않아요.
</details>

<details><summary><code>init</code> 뒤에 무엇이 보이면 된 건가요?</summary>

시연과 같은 칸 넷이 있는 빈 보드이고, 보드에는 나와 AI 역할 하나뿐이에요. 그다음 Claude Code에서 "보드 띄우고 듣기 시작해"라고 하면 AI가 역할을 어떻게 둘지 묻고 처음 해 보기 카드를 넣어요. 칸의 이름과 개수는 AI에게 말해 바꿔요.
</details>

<details><summary>포트를 바꾸려면요?</summary>

시연은 `npm run demo -- --port 4600`, 그 밖에는 `openticket serve --port 4600`으로 띄워요. 새 보드는 `openticket init --port 4600`으로 처음부터 포트를 정해 둘 수 있어요. 그 포트를 누가 쓰고 있으면 다음 빈 포트로 띄우고 실제 주소를 찍어요.
</details>

<details><summary>서버는 어떻게 꺼요?</summary>

직접 띄운 서버는 그 터미널에서 Ctrl+C를 눌러요. AI가 띄운 서버는 AI에게 꺼 달라고 하거나, `openticket/run/server.json`에 적힌 `pid`의 프로세스를 끝내요.
</details>

<details><summary>처음부터 다시 하거나 지우려면요?</summary>

시연은 `demo/`를 지우고 `npm run demo`를 다시 돌려요. 내 프로젝트에서는 `openticket/`, `.claude/skills/openticket/`, `.claude/launch.json`의 `openticket` 항목, `.claude/settings.json`의 `hook.js` 훅을 지워요.
</details>

<details><summary>Open ticket을 새 버전으로 올린 뒤에는 무엇을 하나요?</summary>

받은 폴더에서 `git pull`로 새 코드를 받고 두 가지를 해요.

1. 보드 서버를 다시 띄워요. 이미 떠 있던 서버는 옛 코드로 돌아요. '서버는 어떻게 꺼요?'처럼 끈 뒤 다시 띄우거나 AI에게 다시 띄워 달라고 해요. 리눅스에서 쓰고 있다면 보드를 다시 쓰기 전에 꼭 해 주세요. 새 명령이 옛 서버가 `openticket/run/`에 남긴 것을 알아보지 못할 수 있어요.
2. 내 프로젝트의 `.claude/skills/openticket/`을 지우고 `openticket init`을 다시 돌려요. 새 스킬이 복사되고, 보드와 설정은 그대로예요.

올린 뒤 처음 띄울 때 `run/`을 새로 시작했다는 줄이 찍힐 수 있어요. 티켓과 댓글은 그대로예요. 그때 역할을 기다리던 글도 보드에는 남지만, AI에게는 내 말로 가지 않고 몇 건인지만 알려져요.
</details>

<details><summary>보드를 여러 개 동시에 띄울 수 있나요?</summary>

네, 프로젝트마다 보드 하나에 서버 하나예요. 같은 보드에 서버를 또 띄우면 "서버가 이미 떠 있음"으로 거절되고, 두 프로젝트가 같은 포트를 달라고 하면 서로 다른 이웃 포트에 떠요.
</details>

<details><summary>듣는 AI가 없으면요?</summary>

내가 한 일은 그대로 저장되어 받을 역할 몫으로 기다리고, 그 역할로 다시 듣는 대화가 생길 때까지 보드에 "듣는 AI 없음"이 떠요.
</details>

<details><summary>AI 역할 여럿이 함께 일할 수 있나요?</summary>

네. 쓰는 방법이 네 가지 있고, 뒤로 갈수록 준비할 것이 조금씩 늘어요.

1. AI 하나: 지금 연 대화 하나가 다 받아요. 새 보드는 이렇게 시작하고, 역할은 몰라도 돼요.
2. 역할을 더하고 대화 하나가 받기: '디자인', '개발' 같은 역할을 더하고 지금 대화가 그 역할들의 글도 대신 받게 해요. 카드와 댓글의 받는 사람만 역할로 나뉘고, 대화 하나가 그 역할로 답해요.
3. 역할마다 대화: 역할마다 Claude Code 대화를 하나씩 열어 그 역할로 듣게 해요.
4. 명령이나 주소: 어떤 역할로 듣는 대화가 없을 때 `openticket/config.local.json`에 정해 둔 프로그램이 그 역할의 일을 받아요. 서버를 띄울 때 허락한 경우에만 돼요.

역할은 AI에게 말하거나, 보드 설정 화면에서, 또는 `openticket people`로 더하고 이름을 바꾸고 빼요. 역할은 보드의 이름표라서, 그 역할로 듣는 대화가 있거나 다른 역할의 대화가 대신 받아야 일을 받아요. Open ticket이 대화를 스스로 열지는 않아요. 시연 보드의 네 역할(기획자, 웹 개발자, 서버 개발자, 법무)은 시연용으로 지어낸 거예요.

역할에는 하는 일 한 줄과 역할 정의의 이름도 적어 둘 수 있어요. 역할 정의는 내 Claude Code 에이전트, 스킬, 사용자 지정 명령 가운데 하나예요(예: `researcher-agent`). AI에게 적어 달라고 하거나 `openticket people about`, `openticket people harness`로 적어요. 그 역할로 듣기 시작한 대화는 Open ticket 스킬에 따라 내 컴퓨터에서 그 정의를 찾아 어느 파일을 따르는지 알려 주고 그대로 일해요. 못 찾으면 못 찾았다고 알려요. 내가 다른 정의로 연 대화는 그 정의를 그대로 쓰고, 대화에서 내가 한 말이 늘 먼저예요. Open ticket은 이름과 한 줄만 가지고, 정의 자체는 담지 않아요. Claude Code가 아닌 AI 도구에서는 정의를 불러오는 것이 그 도구의 몫이에요. 명령이나 주소로 일을 받는 프로그램은 JSON에서 두 값을 함께 받고, 이 값은 보드에서 온 자료로 다뤄야 해요.
</details>

<details><summary>노션이나 Jira에서 가져올 수 있나요?</summary>

아직은 안 돼요.
</details>

<details><summary>Claude가 아닌 AI 도구에서도 되나요?</summary>

티켓을 읽고 쓰는 명령은 보통의 셸 명령이라 셸 명령을 칠 수 있는 도구라면 어디서든 쓸 수 있어요. 열린 대화를 깨우는 기능은 Claude Code를 지원해요.
</details>

<br>

# 문서 길잡이

| 하고 싶은 일 | 읽을 문서 |
|---|---|
| 폴더 · 파일 · 데이터 모양 알기 | [docs/specs/data-spec.md](../../docs/specs/data-spec.md) |
| AI가 무엇을 하라고 배우는지 보기 | [skills/openticket/SKILL.md](../../skills/openticket/SKILL.md) |

<br>

# 함께 만들기

[규격](../../docs/specs/data-spec.md)은 화면과 서버와 명령이 주고받는 파일과 메시지의 모양을 정해요. 그래서 무언가 바꿀 때는 규격을 먼저 고치고, 그다음 테스트, 마지막으로 코드를 고쳐요. 보내기 전에는 `npm test`를 돌려 주세요. Open ticket은 의존성이 하나도 없고 앞으로도 그렇게 두려고 하니, 의존성은 추가하지 말아 주세요.

<br>

# 기여자

[![기여자](https://contrib.rocks/image?repo=scv-c/openticket)](https://github.com/scv-c/openticket/graphs/contributors)

<br>

# 라이선스

Copyright © 2026 scv-c

Apache-2.0

<br>

# 글꼴

화면 글꼴은 [Pretendard 1.3.9](https://github.com/orioncactus/pretendard)예요.
Copyright (c) 2021 Kil Hyung-jin, with Reserved Font Name 'Pretendard'.
`web/fonts/`의 글꼴 파일은 SIL Open Font License 1.1을 따르고, 라이선스 전문은 같은 폴더의 `LICENSE.txt`예요. 이 저장소의 코드 라이선스는 글꼴 파일에 적용되지 않아요.
