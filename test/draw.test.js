import { test } from 'node:test';
import assert from 'node:assert/strict';
import { draw, width } from '../src/cli/draw.js';
import { sampleBoard } from './helpers.js';

// 대화창에 그리기(규격 Ⅴ-4): 시연 보드를 오늘 12-03 으로 그림
const { state } = await sampleBoard();
const drawn = (what, format, id) => draw(state, { what, id, format, viewer: 'me', today: '2026-12-03' });

test('text: 칸 머리와 카드 줄, 한글 폭을 두 칸으로 셈해 열이 맞음. 꼬리표와 안 읽은 댓글은 글자로', () => {
  const { body, title } = drawn('board', 'text');
  assert.equal(title, '보드');
  const lines = body.split('\n');
  assert.deepEqual(lines.filter((line) => line.startsWith('==')), ['== 할 일 2 ==', '== 진행 중 2 ==', '== 확인 필요 1 ==', '== 끝남 1 ==']);
  const cards = lines.filter((line) => line.startsWith('  T') || line.startsWith('  로그인') || line.startsWith('  가입') || line.startsWith('  1차'));
  const ownerAt = cards.map((line) => width(line.slice(0, line.search(/웹 개발자|법무|기획자|서버 개발자/))));
  assert.equal(new Set(ownerAt).size, 1, `담당 열의 시작 칸이 같아야 함: ${ownerAt}`);
  const t12 = lines.find((line) => line.includes('T-12'));
  assert.match(t12, /^ {2}로그인 만들기 › T-12 +로그인 화면 기획 +기획자 +12-05 · 2일 남음 +##--- 2\/5 +\[댓글 2, 안 읽음 1\] \[보는 중: 나\]$/);
  assert.match(lines.find((line) => line.includes('T-14')), /12-02 · 1일 지남/);
  assert.equal(width('로그인 a'), 8);
});

test('html: .ot-draw 조각 하나, 스크립트 · 바깥 주소 없음, 규칙은 .ot-draw 아래, 밝은 · 어두운 바탕 둘 다', () => {
  for (const [what, id] of [['board'], ['ticket', 'T-12'], ['turn'], ['gantt']]) {
    const { body } = drawn(what, 'html', id);
    assert.match(body, new RegExp(`^<div class="ot-draw" data-what="${what}" data-spec="1"><style>`));
    assert.ok(body.endsWith('</div>'));
    assert.doesNotMatch(body, /<script|https?:\/\/|url\(|@import/i);
    const css = body.match(/<style>([\s\S]*)<\/style>/)[1];
    const selectors = css.replace(/@media[^{]+\{/g, '').split('}').map((rule) => rule.split('{')[0].trim()).filter(Boolean);
    assert.ok(selectors.every((s) => s.split(',').every((part) => part.trim().startsWith('.ot-draw'))), selectors.find((s) => !s.startsWith('.ot-draw')));
    assert.match(css, /@media \(prefers-color-scheme: dark\)/);
  }
  // 색: 알림 빨강은 화면(web/style.css)과 같은 값, 역할은 자리 여섯(색 칸이 없는 옛 번호 넷은 그 자리: 서버 개발자 1, 기획자 2)
  const board = drawn('board', 'html').body;
  assert.match(board, /--ot-alert: #C42B2A;.*--ot-role-5: #5E6E00; --ot-role-6: #6A4FC8;/);
  assert.match(board, /<div class="card is-mine">.*?<span class="tag" style="--tag: var\(--ot-me\)">나<\/span>/);
  assert.match(board, /class="card is-watched" style="--watch: var\(--ot-role-1\)"/);
  assert.match(board, /<span class="parent">로그인 만들기<\/span><span class="sep">›<\/span>T-12/);
  assert.match(board, /<span class="who" style="--who: var\(--ot-role-2\)">기<\/span>2<span class="mark">!<\/span>/);
  assert.match(board, /<span class="dot" style="--owner: var\(--ot-role-2\)"><\/span>기획자/);
  // 자리를 적은 역할은 그 자리, #색은 그대로
  const people = state.config.people;
  state.config.people = people.map((p) => ({ ...p, ...(p.id === 'plan' && { color: 'role-6' }), ...(p.id === 'server' && { color: '#64748B' }) }));
  const recolored = drawn('board', 'html').body;
  state.config.people = people;
  assert.match(recolored, /--owner: var\(--ot-role-6\)"><\/span>기획자/);
  assert.match(recolored, /--watch: #64748B"/);
});

test('turn · ticket · gantt: 고르기 · 승인 · 답하기, 정하실 것과 작업 순서, 날짜 판', () => {
  const turn = drawn('turn', 'text').body;
  assert.match(turn, /^내 차례 · 나 · 4건\n/);
  assert.match(turn, /고르기 +T-12 로그인 화면 기획/);
  assert.match(turn, /\(A\) 이메일 링크 추천 · \(B\) 비밀번호 · \(C\) 소셜 로그인/);
  assert.match(turn, /승인 +T-15 서버 로그인 API[\s\S]*확인한 것 3 · 못 한 것 0 · 그림 0/);
  const ticket = drawn('ticket', 'text', 'T-12').body;
  assert.match(ticket, /정하실 것: 로그인 방식 · 고르기 기다림/);
  assert.match(ticket, /\[x\] 1\. 로그인 첫 화면 그리기/);
  assert.match(ticket, /#4 기획자 → 나 · 물음 · 12-03 10:25 {2}\[안 읽음\]/);
  const gantt = drawn('gantt', 'text').body;
  assert.match(gantt, /^일정 · 11-28 ~ 12-15\n/);
  assert.match(gantt, /M-1 1차 공개 +=+ +목표 12-12/);
  assert.match(gantt, /T-14 약관 검토 +.*!!.* 1일 지남/);
  assert.match(drawn('board', 'md').body, /^\| 칸 \| 상위 › 번호 \| 제목 \|/);
  assert.throws(() => drawn('ticket', 'text', 'T-99'), { code: 'not_found' });
  assert.throws(() => drawn('board', 'svg'), { code: 'bad_request' });
});

test('html: 그림 번호와 확인 항목의 그림 목록도 글로만 들어감', () => {
  const ticket = { ...state.tickets['T-12'], checks: [{ text: '근거', verified: true, images: ['<b>1</b>'] }], images: [{ n: '<i>2</i>', name: '그림', url: '/images/T-12/2.webp' }] };
  const body = draw({ ...state, tickets: { ...state.tickets, 'T-12': ticket } }, { what: 'ticket', id: 'T-12', format: 'html', viewer: 'me', today: '2026-12-03' }).body;
  assert.doesNotMatch(body, /<b>1<\/b>|<i>2<\/i>/);
  assert.match(body, /그림 &lt;b&gt;1&lt;\/b&gt;/);
  assert.match(body, /<li>&lt;i&gt;2&lt;\/i&gt;\. 그림<\/li>/);
});

test('일정: 기간이 한 해(366일)를 넘으면 오늘 석 달 앞부터 한 해만 그리고 알림 줄. 긴 기간도 글이 커지지 않음', () => {
  const wide = { ...state.tickets['T-13'], start: '1970-01-01', due: '2200-12-31' };
  const board = { ...state, tickets: { ...state.tickets, 'T-13': wide } };
  const at = (format) => draw(board, { what: 'gantt', format, viewer: 'me', today: '2026-12-03' }).body;
  const text = at('text');
  assert.equal(text.split('\n')[1], '기간이 길어 2026-09-03 ~ 2027-09-03(366일)만 그림 · 전체 1970-01-01 ~ 2201-01-03(84374일)');
  for (const format of ['text', 'md', 'html']) assert.ok(at(format).length < 100_000, `${format} ${at(format).length}`);
  assert.match(at('md'), /\n기간이 길어 2026-09-03 ~ 2027-09-03\(366일\)만 그림/);
  assert.match(at('html'), /<p class="muted">기간이 길어 2026-09-03 ~ 2027-09-03\(366일\)만 그림/);
  assert.doesNotMatch(drawn('gantt', 'text').body, /기간이 길어/);
  // 티켓이 하나도 없는 보드(모두 깨진 파일이어도)도 그림
  for (const format of ['text', 'md', 'html']) assert.match(draw({ ...state, tickets: {} }, { what: 'gantt', format, viewer: 'me', today: '2026-12-03' }).body, /일정/);
});
