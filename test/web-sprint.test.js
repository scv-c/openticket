import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SPRINT_WORDS, sprintsOf, sprintPick, sprintUrl, withSprint, sprintKeyOf, inSprint, sprintWhen, sprintSpan, sprintChoices, newCardSprint,
  addCardBodies, keepInTree,
} from '../web/model.js';
import { setLang } from '../web/i18n.js';
import { createTicket } from '../src/core/tickets.js';
import { boardOf } from '../src/core/cards.js';
import { ctx, sampleBoard } from './helpers.js';

// 스프린트로 거르기(보드 · 일정 · 담당별의 고르기, 주소 ?sprint=): 지금 있는 번호와 정해 둔 낱말만 받고, 처음 값은 오늘이 든 스프린트,
// 고른 것은 주소에만 남으며 다른 보기로 따라감. 스프린트가 없는 보드는 늘 전체(고르기를 그리지 않음)
const S1 = { id: 's1', name: '1주차', start: '2026-11-27', due: '2026-12-03' };
const S2 = { id: 's2', name: '2주차', start: '2026-12-04', due: '2026-12-10' };
const S3 = { id: 's3', name: '3주차', start: '2026-12-11', due: '2026-12-17' };
const SPRINTS = [S1, S2, S3];
const TODAY = '2026-12-06';

test('주소의 스프린트: 지금 있는 번호와 정해 둔 낱말(all · none)만 받고, 아니면 오늘이 든 스프린트, 그것도 없으면 전체', () => {
  assert.deepEqual(SPRINT_WORDS, ['all', 'none']);
  const pick = search => sprintPick(search, SPRINTS, TODAY);
  assert.deepEqual(['?sprint=s1', '?sprint=s3', '?sprint=all', '?sprint=none', '?session=x&sprint=s1&show=late'].map(pick), ['s1', 's3', 'all', 'none', 's1']);
  // 없는 번호 · 대소문자 · 물려받는 이름 · 마크업 · 빈 값 · 둘을 이은 값 · 뒤에 빈칸은 처음 값(오늘이 든 s2)
  for (const search of ['', '?sprint=s9', '?sprint=S1', '?sprint=ALL', '?sprint=__proto__', '?sprint=constructor', '?sprint=%3Cb%3Es1%3C/b%3E', '?sprint=', '?sprint', '?sprint=s1,s2', '?sprint=s1%20']) {
    assert.equal(pick(search), 's2', search);
  }
  // 시작 · 끝 날도 듦. 오늘이 든 스프린트가 없으면(사이에 낀 날 · 첫 스프린트 전 · 끝난 뒤) 전체
  assert.deepEqual(['2026-12-04', '2026-12-10', '2026-12-11', '2026-11-01', '2027-01-01'].map(day => sprintPick('', SPRINTS, day)), ['s2', 's2', 's3', 'all', 'all']);
  assert.equal(sprintPick('', [S1, S3], TODAY), 'all');
  // 스프린트가 없는 보드는 주소에 무엇이 있어도 전체
  for (const search of ['', '?sprint=s1', '?sprint=none', '?sprint=all']) assert.equal(sprintPick(search, [], TODAY), 'all', search);
});

test('보드 답의 스프린트: 칸이 없거나(옛 서버) 배열이 아니면 빈 목록, 번호 · 이름 · 날짜가 그 꼴인 줄만', () => {
  for (const board of [null, {}, { sprints: null }, { sprints: 's1' }, { sprints: { s1: S1 } }]) assert.deepEqual(sprintsOf(board), [], JSON.stringify(board));
  assert.deepEqual(sprintsOf({ sprints: SPRINTS }), SPRINTS);
  const bad = [null, 's2', { ...S1, id: '__proto__' }, { ...S1, id: 's0' }, { ...S1, id: 'all' }, { ...S1, name: 3 }, { ...S1, start: '2026-13-01' }, { ...S1, due: '2026-12-03T10:00' }];
  assert.deepEqual(sprintsOf({ sprints: [...bad, S2] }), [S2]);
});

test('스프린트를 담은 주소: sprint 칸에 고른 것(전체도: 처음 값이 오늘의 스프린트라), 다른 칸(session · show)과 # 은 그대로', () => {
  const at = 'http://127.0.0.1:4871';
  assert.equal(sprintUrl(`${at}/index.html`, 's2'), '/index.html?sprint=s2');
  assert.equal(sprintUrl(`${at}/gantt.html?session=a&show=late#tour`, 'all'), '/gantt.html?session=a&show=late&sprint=all#tour');
  assert.equal(sprintUrl(`${at}/people.html?sprint=s1&session=a`, 'none'), '/people.html?sprint=none&session=a');
  // 만든 주소를 다시 읽으면 같은 것
  for (const pick of ['s1', 's2', 's3', 'all', 'none']) assert.equal(sprintPick(new URL(sprintUrl(`${at}/index.html?session=a`, pick), at).search, SPRINTS, TODAY), pick);
});

test('보기 바꾸기의 주소: 고른 스프린트만 따라가고(상태로 거르기 show 는 안 따라감), 주소에 고른 것이 없거나 받지 않는 값이면 그대로', () => {
  assert.equal(withSprint('gantt.html', '?sprint=s1&show=late', SPRINTS), 'gantt.html?sprint=s1');
  assert.equal(withSprint('gantt.html?session=a', '?session=a&sprint=all', SPRINTS), 'gantt.html?session=a&sprint=all');
  assert.equal(withSprint('index.html', '?sprint=none', SPRINTS), 'index.html?sprint=none');
  for (const search of ['', '?show=late', '?sprint=s9', '?sprint=__proto__', '?sprint=NONE']) assert.equal(withSprint('people.html', search, SPRINTS), 'people.html', search);
  assert.equal(withSprint('people.html', '?sprint=s1', []), 'people.html', '스프린트가 없는 보드');
});

test('스프린트로 거르기: 전체는 다, 스프린트는 그 번호의 task, 스프린트 없는 일은 칸이 없거나 null 이거나 없는 번호인 task(상위 일은 스프린트에 안 듦)', () => {
  const cards = [
    { id: 'T-1', level: 'task', sprint: 's1' },
    { id: 'T-2', level: 'task', sprint: 's2' },
    { id: 'T-3', level: 'task', sprint: null },
    { id: 'T-4', level: 'task' },
    { id: 'T-5', level: 'task', sprint: 's9' },
    { id: 'T-6', level: 'task', sprint: '__proto__' },
    { id: 'T-7', level: 'task', sprint: 'none' },
    { id: 'T-8', level: 'task', sprint: 'all' },
    { id: 'F-1', level: 'feature', sprint: 's1' },
    { id: 'M-1', level: 'milestone' },
  ];
  const ids = pick => cards.filter(card => inSprint(card, pick, SPRINTS)).map(card => card.id);
  assert.deepEqual(ids('all'), cards.map(card => card.id));
  assert.deepEqual([ids('s1'), ids('s2'), ids('s3')], [['T-1'], ['T-2'], []]);
  assert.deepEqual(ids('none'), ['T-3', 'T-4', 'T-5', 'T-6', 'T-7', 'T-8']);
  // 든 스프린트: 지금 있는 번호만, 그 밖은 스프린트 없는 일
  assert.deepEqual(cards.slice(0, 8).map(card => sprintKeyOf(card, SPRINTS)), ['s1', 's2', 'none', 'none', 'none', 'none', 'none', 'none']);
  // 스프린트가 없는 보드는 전체만 고르므로 다
  assert.equal(cards.filter(card => inSprint(card, 'all', [])).length, cards.length);
});

test('일정의 나무 거르기: 스프린트와 상태를 함께 걸면 둘 다 맞는 task 와 그 위 상위 줄(맥락)만', () => {
  const node = (id, level, extra = {}) => ({ id, level, ...extra });
  // M-1 아래 E-1 · E-2, E-1 아래 T-1(s2, 끝남) · T-2(s2), E-2 아래 T-3(s1) · T-4(스프린트 없음)
  const kids = new Map([
    [null, [node('M-1', 'milestone')]], ['M-1', [node('E-1', 'epic'), node('E-2', 'epic')]],
    ['E-1', [node('T-1', 'task', { sprint: 's2', done: true }), node('T-2', 'task', { sprint: 's2' })]],
    ['E-2', [node('T-3', 'task', { sprint: 's1' }), node('T-4', 'task')]],
  ]);
  const keep = (pick, match = () => true) => [...keepInTree(kids, ticket => match(ticket) && inSprint(ticket, pick, SPRINTS))].sort();
  assert.deepEqual(keep('s2'), ['E-1', 'M-1', 'T-1', 'T-2']);
  assert.deepEqual(keep('s2', ticket => !ticket.done), ['E-1', 'M-1', 'T-2']);
  assert.deepEqual(keep('s2', ticket => ticket.done), ['E-1', 'M-1', 'T-1']);
  assert.deepEqual(keep('s1'), ['E-2', 'M-1', 'T-3']);
  assert.deepEqual(keep('none'), ['E-2', 'M-1', 'T-4']);
  assert.deepEqual(keep('s3'), []);
  assert.equal(keep('all').length, 7);
});

test('스프린트의 기간 글과 때: 한국어는 월-일 ~ 월-일, 영어는 달 이름. 오늘이 들면 지금, 끝 날이 지났으면 지남, 시작 전이면 없음', () => {
  assert.equal(sprintSpan(S2), '12-04 ~ 12-10');
  setLang('en');
  try {
    assert.equal(sprintSpan(S2), 'Dec 4 to Dec 10');
  } finally {
    setLang('ko');
  }
  assert.deepEqual(SPRINTS.map(sprint => sprintWhen(sprint, TODAY)), ['ended', 'now', null]);
  assert.deepEqual(['2026-12-03', '2026-12-04', '2026-12-10', '2026-12-11'].map(day => sprintWhen(S2, day)), [null, 'now', 'now', 'ended']);
});

test('고르는 창의 줄: 스프린트는 시작이 늦은 것부터, 그다음 스프린트 없는 일 · 전체. 줄마다 task 카드 수와 끝남 종류가 아닌 수', () => {
  const board = { statuses: [{ id: 'todo', kind: 'todo' }, { id: 'check', kind: 'review' }, { id: 'done', kind: 'done' }], sprints: SPRINTS };
  const cards = [
    { id: 'T-1', level: 'task', status: 'done', sprint: 's1' },
    { id: 'T-2', level: 'task', status: 'done', sprint: 's1' },
    { id: 'T-3', level: 'task', status: 'check', sprint: 's2' },
    { id: 'T-4', level: 'task', status: 'done', sprint: 's2' },
    { id: 'T-5', level: 'task', status: 'todo', sprint: 's7' },
  ];
  const rows = sprintChoices(board, cards, TODAY);
  assert.deepEqual(rows.map(({ pick, when, total, open }) => [pick, when, total, open]), [
    ['s3', null, 0, 0], ['s2', 'now', 2, 1], ['s1', 'ended', 2, 0], ['none', null, 1, 1], ['all', null, 5, 2],
  ]);
  assert.deepEqual(rows.map(row => row.sprint?.name ?? null), ['3주차', '2주차', '1주차', null, null]);
  // 스프린트가 없는 보드는 줄 둘(고르기를 그리지 않으므로 쓰이지 않음)
  assert.deepEqual(sprintChoices({}, cards, TODAY).map(row => [row.pick, row.total]), [['none', 5], ['all', 5]]);
});

test('고르는 창의 줄은 스프린트 2,000개 · 카드 1,000장에서도 1초 안에. 카드의 스프린트 값이 없는 번호 · 정해 둔 낱말 · 물려받는 이름 · 수면 스프린트 없는 일', () => {
  // 있는 번호의 task 만 그 스프린트 줄, 상위 일은 전체에만, 모르는 칸은 끝남이 아님
  const board = { statuses: [{ id: 'todo', kind: 'todo' }, { id: 'done', kind: 'done' }], sprints: [S1, S2] };
  const odd = [
    { id: 'T-1', level: 'task', status: 'todo', sprint: 's1' },
    { id: 'T-2', level: 'task', status: 'done', sprint: 's1' },
    { id: 'T-3', level: 'task', status: 'todo', sprint: 's3' },
    { id: 'T-4', level: 'task', status: 'todo', sprint: '__proto__' },
    { id: 'T-5', level: 'task', status: 'done', sprint: 'all' },
    { id: 'T-6', level: 'task', status: 'todo', sprint: 'none' },
    { id: 'T-7', level: 'task', status: 'todo', sprint: 'constructor' },
    { id: 'T-8', level: 'task', status: 'todo', sprint: 1 },
    { id: 'T-9', level: 'task', status: 'gone' },
    { id: 'F-1', level: 'feature', status: 'todo', sprint: 's2' },
  ];
  assert.deepEqual(sprintChoices(board, odd, TODAY).map(({ pick, total, open }) => [pick, total, open]), [['s2', 0, 0], ['s1', 2, 1], ['none', 7, 6], ['all', 10, 8]]);
  // 겹치지 않는 7일짜리 2,000개, 카드는 홀수 번호 스프린트에 한 장씩(열에 한 장은 스프린트 없음, 둘에 한 장은 끝남)
  const day = n => new Date(Date.UTC(2000, 0, 1 + n)).toISOString().slice(0, 10);
  const many = Array.from({ length: 2000 }, (_, i) => ({ id: `s${i + 1}`, name: `${i + 1}주차`, start: day(7 * i), due: day(7 * i + 6) }));
  const cards = Array.from({ length: 1000 }, (_, i) => ({ id: `T-${i + 1}`, level: 'task', status: i % 2 ? 'done' : 'todo', sprint: i % 10 ? `s${2 * i + 1}` : null }));
  const started = performance.now();
  const rows = sprintChoices({ ...board, sprints: many }, cards, TODAY);
  const took = performance.now() - started;
  assert.ok(took < 1000, `${Math.round(took)}ms`);
  assert.equal(rows.length, 2002);
  assert.deepEqual([rows[0].pick, rows[1999].pick], ['s2000', 's1']);
  assert.deepEqual(rows.slice(-2).map(({ pick, total, open }) => [pick, total, open]), [['none', 100, 100], ['all', 1000, 500]]);
  assert.equal(rows.slice(0, -2).reduce((sum, row) => sum + row.total, 0), 900);
  const at = pick => rows.find(row => row.pick === pick);
  assert.deepEqual(['s2', 's3', 's5'].map(pick => [at(pick).total, at(pick).open]), [[0, 0], [1, 0], [1, 1]]);
});

test('새 카드의 스프린트: 고른 스프린트면 그 번호, 스프린트 없는 일이면 null, 전체면 싣지 않음(서버의 기본: 오늘이 든 스프린트). 서버에 넣으면 고른 것으로 거른 보드에 보임', async () => {
  assert.deepEqual(['s2', 'none', 'all'].map(newCardSprint), ['s2', null, undefined]);
  assert.deepEqual(addCardBodies({ title: '문구', owner: 'me', sprint: 's2' }).ticket, { level: 'task', title: '문구', owner: 'me', sprint: 's2' });
  assert.deepEqual(addCardBodies({ title: '문구', owner: 'me', sprint: null }).ticket, { level: 'task', title: '문구', owner: 'me', sprint: null });
  assert.deepEqual(addCardBodies({ title: '문구', owner: 'me', parent: 'T-10', sprint: undefined }).ticket, { level: 'task', title: '문구', owner: 'me', parent: 'T-10' });
  const { state } = await sampleBoard();
  state.config = { ...state.config, sprints: [S1, S2] };
  // 전체로 만든 카드는 한 일의 날(2026-12-03)이 든 1주차로
  for (const [pick, sprint] of [['s2', 's2'], ['none', null], ['all', 's1']]) {
    const made = createTicket(state, addCardBodies({ title: `새 카드 ${pick}`, owner: 'me', sprint: newCardSprint(pick) }).ticket, ctx('me')).ticket;
    state.tickets[made.id] = made;
    const board = boardOf(state, 'me', ctx('me').at);
    const card = board.tickets.find(item => item.id === made.id);
    assert.equal(card.sprint ?? null, sprint, pick);
    assert.ok(inSprint(card, pick, sprintsOf(board)), `${pick}: 만든 카드가 고른 보드에 보임`);
    assert.equal(sprintKeyOf(card, sprintsOf(board)), sprint ?? 'none', pick);
  }
});
