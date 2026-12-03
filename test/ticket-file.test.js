import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { formatComment, formatTicket, parseComments, parseTicket } from '../src/store/ticket-file.js';

const fixture = (name) => readFile(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

test('규격 Ⅳ-3 의 T-12.md 를 읽고 다시 써도 글자 하나 안 바뀜, 모든 절이 칸으로 나옴', async () => {
  const text = await fixture('T-12.md');
  const ticket = parseTicket(text, 'tickets/T-12.md');
  assert.equal(formatTicket(ticket), text);
  assert.equal(ticket.order, 2);
  assert.equal(ticket.steps.filter((s) => s.done).length, 2);
  assert.deepEqual(ticket.steps[2], { text: '고른 로그인 방식대로 남은 화면 그리기', done: false, waitsForDecision: true });
  assert.deepEqual(ticket.checks[0], { text: '360px 폭에서 첫 화면이 스크롤 없이 다 보임', verified: true, images: [1] });
  assert.deepEqual([ticket.decision.ask, ticket.decision.picked, ticket.decision.options.map((o) => o.recommended)], ['로그인 방식', null, [true, false, false]]);
  assert.deepEqual(ticket.images[0], { n: 1, by: 'plan', at: '2026-12-02T15:10:00+09:00', name: '로그인 첫 화면', url: '/images/T-12/1.png' });
  assert.equal(ticket.blocked, '로그인 방식 결정을 기다림');
});

test('규격 Ⅳ-3 의 댓글 파일을 읽고 다시 써도 같음', async () => {
  const text = await fixture('T-12.comments.md');
  const comments = parseComments(text, 'tickets/T-12.comments.md');
  assert.deepEqual(comments.map((c) => [c.n, c.intent]), [[1, 'note'], [4, 'ask']]);
  assert.equal(comments.map(formatComment).join(''), text);
  const tricky = { n: 2, by: 'me', at: '2026-12-03T11:00:00+09:00', text: '첫 줄\n### 둘째 줄', intent: 'note', to: [] };
  assert.deepEqual(parseComments(formatComment(tricky), 'x'), [tricky]);
});

test('모르는 머리 칸 · 절 · 꼬리 칸은 지우지 않고 다시 씀(작업 순서의 꼬리는 규격의 칸만). JSON 으로 잘못 읽힐 글은 따옴표', async () => {
  const text = (await fixture('T-12.md'))
    .replace('order: 2', 'order: 2\nmood: 좋음')
    .replace('## progress', '## notes\n사람이 적은 메모\n## progress')
    .replace('{"images":[1]}', '{"images":[1],"by":"plan"}')
    .replace('{"doneAt":"2026-12-02"}', '{"doneAt":"2026-12-02","by":"plan"}');
  const again = parseTicket(formatTicket(parseTicket(text, 'x')), 'x');
  assert.equal(again.mood, '좋음');
  assert.deepEqual(again.checks[0], { text: '360px 폭에서 첫 화면이 스크롤 없이 다 보임', verified: true, images: [1], by: 'plan' });
  assert.deepEqual(again.steps[0], { text: '로그인 첫 화면 그리기', done: true, doneAt: '2026-12-02' });
  assert.match(formatTicket(again), /## notes\n사람이 적은 메모/);
  const numberTitle = parseTicket(formatTicket({ ...again, title: '123', summary: 'null' }), 'x');
  assert.deepEqual([numberTitle.title, numberTitle.summary], ['123', 'null']);
});

test('긴 빈칸 · 빈 줄 · 괄호가 든 줄도 글 길이에 비례한 시간에 읽고 씀: 댓글 글, 진행, 작업 순서의 꼬리, 그림 줄', async () => {
  const ticket = parseTicket(await fixture('T-12.md'), 'x');
  const started = performance.now();
  const spaces = `a${' '.repeat(50_000)}b`;
  const [comment] = parseComments(`### 1 me 2026-12-03T11:00:00+09:00 {"intent":"note","to":[]}\n${spaces}  \n\n`, 'x');
  assert.equal(comment.text, spaces);
  const progress = `a${'\n'.repeat(50_000)}b`;
  assert.equal(parseTicket(formatTicket({ ...ticket, progress }), 'x').progress, progress);
  const braces = ' {"k":['.repeat(10_000);
  assert.deepEqual(parseTicket(`---\nid: T-1\n---\n## steps\n- [ ] x${braces}\n`, 'x').steps, [{ text: `x${braces}`, done: false }]);
  assert.throws(() => parseTicket(`---\nid: T-1\n---\n## images\n- ![a${'](../images/'.repeat(5_000)}x\n`, 'x'), { code: 'broken_file' });
  const took = performance.now() - started;
  assert.ok(took < 500, `${Math.round(took)}ms`);
});

test('목록 줄의 꼬리: 글과 꼬리에 { } · 따옴표 · 역슬래시가 섞여도 읽고 다시 써서 같음. 손으로 적은 꼬리의 빈칸도 읽음', async () => {
  const base = await fixture('T-12.md');
  const ticket = parseTicket(base, 'x');
  const steps = [
    { text: 'a {"b":1}', done: false },
    { text: 'if (x) { y } else { z }', done: true, doneAt: '2026-12-02' },
    { text: 'back\\slash "quote" {', done: false, waitsForDecision: true },
  ];
  const options = [
    { key: 'A', name: '하나 {}', recommended: true, what: '} {"x": "\\"} {', risk: '줄\n바꿈 \\' },
    { key: 'B', name: '둘 {"key":"Z"}', recommended: false },
  ];
  const decision = { ...ticket.decision, note: '덧붙임 {"n":1}', options };
  const again = parseTicket(formatTicket({ ...ticket, steps, decision }), 'x');
  assert.deepEqual([again.steps, again.decision.options, again.decision.note], [steps, options, '덧붙임 {"n":1}']);
  const image = parseTicket(base.replace('![로그인 첫 화면](../images/T-12/1.png)', '![로그인](..첫](../images/T-12/1.png)'), 'x').images[0];
  assert.deepEqual([image.name, image.url], ['로그인](..첫', '/images/T-12/1.png']);
  const hand = parseTicket(base.replace('{"doneAt":"2026-12-02"}', '{ "doneAt" : "2026-12-02" }  '), 'x');
  assert.deepEqual(hand.steps[0], { text: '로그인 첫 화면 그리기', done: true, doneAt: '2026-12-02' });
});

test('머리 칸 이름으로 모든 객체가 물려받는 이름(constructor · toString · __proto__ 등)은 못 씀: 그 줄이 broken_file', async () => {
  const base = await fixture('T-12.md');
  for (const line of ['constructor: 1', 'toString: x', 'hasOwnProperty: 1', 'valueOf: 2', '__proto__: {"title":"다른 제목"}']) {
    assert.throws(() => parseTicket(base.replace('order: 2', `order: 2\n${line}`), 'tickets/T-12.md'),
      (error) => error.code === 'broken_file' && error.details.line === 9 && /칸 이름으로 쓸 수 없음/.test(error.message), line);
  }
});

test('모양이 틀린 줄은 broken_file 과 줄 번호', async () => {
  const text = (await fixture('T-12.md')).replace('- [ ] 오류 문구와', '* 오류 문구와');
  assert.throws(() => parseTicket(text, 'tickets/T-12.md'), (error) => error.code === 'broken_file' && error.details.line === 25);
});

test('값의 꼴: 머리 칸 · 꼬리 칸이 칸마다 정한 꼴이 아니면 broken_file 과 그 줄', async () => {
  const base = await fixture('T-12.md');
  const cases = [
    ['due: 2026-12-05', 'due: 2026-<b>'],
    ['order: 2', 'order: "2"'],
    ['owner: plan', 'owner: x"y'],
    ['createdAt: 2026-12-01T09:30:00+09:00', 'createdAt: [1]'],
    ['parent: T-10', 'parent: ../x'],
    ['{"doneAt":"2026-12-02"}', '{"doneAt":[0,"<i>"]}'],
    ['{"waitsForDecision":true}', '{"waitsForDecision":"yes"}'],
    ['{"images":[1]}', '{"images":["1"]}'],
    ['"picked":null', '"picked":"<x>"'],
    ['{"n":1,', '{"n":"1",'],
    ['(../images/T-12/1.png)', '(../images/T-12/1.png"x)'],
  ];
  for (const [from, to] of cases) {
    const text = base.replace(from, to);
    const line = text.split('\n').findIndex((row) => row.includes(to)) + 1;
    assert.throws(() => parseTicket(text, 'tickets/T-12.md'), (error) => error.code === 'broken_file' && error.details.line === line, to);
  }
});

test('꼬리는 줄 앞부분의 칸을 덮지 못함: 댓글의 n · by · at · 글, 확인 항목의 글 · 표시, 선택지의 key · name', async () => {
  const comments = (await fixture('T-12.comments.md')).replace('{"intent":"note","to":["me"]}', '{"intent":"note","to":["me"],"n":"9","by":"x","at":"y","text":"z"}');
  const [first] = parseComments(comments, 'x');
  assert.deepEqual([first.n, first.by, first.at, first.text], [1, 'plan', '2026-12-02T16:20:00+09:00', '나머지 세 장은 로그인 방식이 정해져야 그릴 수 있어요']);
  const ticket = parseTicket((await fixture('T-12.md'))
    .replace('{"images":[1]}', '{"images":[1],"text":"z","verified":false}')
    .replace('- (B) 비밀번호 {', '- (B) 비밀번호 {"key":"Z","name":"z",'), 'x');
  assert.deepEqual([ticket.checks[0].text, ticket.checks[0].verified], ['360px 폭에서 첫 화면이 스크롤 없이 다 보임', true]);
  assert.deepEqual([ticket.decision.options[1].key, ticket.decision.options[1].name], ['B', '비밀번호']);
});

test('댓글 머리와 꼬리의 꼴이 틀리면 broken_file', async () => {
  const text = await fixture('T-12.comments.md');
  for (const [from, to] of [
    ['### 1 plan 2026', '### 1 plan<b> 2026'],
    ['### 1 plan 2026-12-02T16:20:00+09:00', '### 1 plan 2026-12-02'],
    ['### 1 plan', '### 0 plan'],
    ['"to":["me"]}', '"to":["m e"]}'],
    ['{"intent":"ask"', '{"intent":"shout"'],
    ['"to":["me"]', '"to":"me"'],
    ['{"intent":"note","to":["me"]}', '[1]'],
  ]) assert.throws(() => parseComments(text.replace(from, to), 'x'), { code: 'broken_file' }, to);
});
