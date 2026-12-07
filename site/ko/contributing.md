# 만드는 사람에게

Open ticket을 고치거나 보태려면 규격을 먼저 고치고, 그다음 시험, 마지막으로 코드를 고쳐요. 이 쪽은 이 저장소(도구 자체)의 소스를 다뤄요. 보드 폴더 `openticket/` 안의 파일은 [자주 묻는 것 · 막힐 때](faq.md)의 '자료는 어디에 있나요?'에 있어요.

## 고치는 차례

[규격](https://github.com/scv-c/openticket/blob/main/docs/specs/data-spec.md)은 화면과 서버와 명령이 주고받는 파일과 메시지의 모양을 정해요. 그래서 무언가 바꿀 때는 규격을 먼저 고치고, 그다음 시험, 마지막으로 코드를 고쳐요.

## 시험 돌리기

보내기 전에는 `npm test`를 돌려 주세요. Node 24의 `node --test`로 돌아요. 올리거나 PR을 내면 GitHub에서 같은 시험이 돌아요.

```bash
npm test
```

## 의존성 없음

Open ticket은 의존성이 하나도 없고 앞으로도 그렇게 두려고 하니, 의존성은 추가하지 말아 주세요.

## 소스의 층

| 자리 | 맡는 것 |
|---|---|
| `src/core/` | 규칙: 날짜, 단계, 상태, 알림 판단, 요청 셈, 이벤트 봉투, 받는 곳 고르기. 파일 · HTTP · 명령줄은 모름 |
| `src/store/` | 저장: 폴더 배치, 티켓과 댓글 파일 문법, 원자적 쓰기, 기록 덧붙이기, 잠금 |
| `src/server/` | HTTP: 주소, 화면 실시간 줄(SSE), 기다리기, 대기자 목록 |
| `src/cli/` | 명령줄: 인자, 출력 모양, 그릴 재료, 서버 찾기, 서버가 없을 때 직접 쓰기 |
| `src/i18n.js` · `src/i18n/` | 명령의 글: 언어마다 한 파일 |
| `web/` | 화면: 빌드 없는 정적 파일. 아는 것은 주소와 JSON뿐 |
| `skills/openticket/` | AI용 안내(`SKILL.md`, `references/`, 영어판은 `en/`). 아는 것은 명령 이름과 출력뿐 |
| `test/` | `node:test`. 소스와 같은 이름 + `.test.js` |

의존 방향은 server · cli → core · store예요. core는 아무것도 부르지 않는 순수 함수예요.

## 화면 글 두 판

화면 글은 `web/i18n/ko.js` · `web/i18n/en.js`, 명령의 글은 `src/i18n/ko.js` · `src/i18n/en.js`에 있어요. 두 언어의 열쇠가 같아야 하고, 시험(`test/web-i18n.test.js` · `test/i18n.test.js`)이 봐요.

## 스킬

`init`은 보드 언어의 판을 프로젝트의 `.claude/skills/openticket/`으로 복사해요. 한국어판은 `skills/openticket/`, 영어판은 `skills/openticket/en/`이에요. `evals/`와 한국어판 안의 `en/`은 복사하지 않아요. 스킬의 설명과 본문의 크기 한도는 시험(`test/skill-size.test.js`)이 봐요.

## 판 번호

규격의 판 번호는 규격 맨 위, `config.json`의 `spec`, 서버의 답과 `--json` 출력의 `spec` 세 곳에 있어요. 칸, 이벤트 종류, 오류 코드를 더할 때는 판 번호를 그대로 두고, 이름이나 뜻을 바꾸거나 칸을 뺄 때는 판 번호를 하나 올려요.

## 화면 띄워 보기

받은 폴더에서 아래를 치면 `demo/openticket`에 시연 보드를 만들고 서버를 띄워요. 브라우저로 <http://127.0.0.1:4519>를 열어요.

```bash
npm run demo
```

## 안내서 고치기

이 안내서의 원본은 저장소의 `site/ko/`(한국어)와 `site/en/`(영어)에 쪽마다 마크다운 파일 하나로 있어요. 두 판을 함께 고쳐요. 글에는 제목, 소제목, 문단, 차례 있는 단계, 표, 명령 블록, '알아 둘 것' 상자, 그림 자리만 써요. 그 밖의 꼴이 있으면 만들기가 멈춰요.

`npm run site`가 `_site/`에 정적 쪽을 만들어요. main에 올라오면 GitHub Pages로 올라가요. 그림 조각과 그림 파일은 `node scripts/site-figures.js`가 제품 화면을 임시 보드에 띄워 다시 만들어요. 이 명령에는 크롬이 있어야 해요.

```bash
npm run site
```

## 라이선스

Copyright © 2026 scv-c

코드는 Apache-2.0이에요. 화면 글꼴은 [Pretendard 1.3.9](https://github.com/orioncactus/pretendard)이고, `web/fonts/`의 글꼴 파일은 SIL Open Font License 1.1을 따라요. 이 저장소의 코드 라이선스는 글꼴 파일에 적용되지 않아요.
