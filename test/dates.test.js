import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTicket, moveTicket, updateTicket } from '../src/core/tickets.js';
import { DEFAULT_CONFIG, DEFAULT_LOCAL } from '../src/store/board.js';
import { ctx } from './helpers.js';

// 날짜 규칙(규격 Ⅵ-1)과 알림 설정(Ⅵ-2). 작은 보드를 손으로 세워 셈만 봄
const ticket = (id, level, parent, start, due) => ({
  id, level, title: id, status: 'doing', owner: null, parent, order: 1, start, due, createdAt: '2026-01-01T09:00:00+09:00', createdBy: 'me',
  doneAt: null, archivedAt: null, summary: null, overview: null, steps: [], progress: null, blocked: null, checks: [], decision: null, images: [],
});
const board = (tickets, notices = {}) => ({
  config: { ...DEFAULT_CONFIG, notices: { ...DEFAULT_CONFIG.notices, ...notices } }, local: DEFAULT_LOCAL,
  tickets: Object.fromEntries(tickets.map((t) => [t.id, t])), comments: {}, broken: {}, events: [], listeners: [], read: {},
});
const apply = (state, result) => {
  for (const t of result.tickets) state.tickets[t.id] = t;
  return result;
};
const error = (fn) => {
  try {
    fn();
  } catch (e) {
    return e;
  }
  assert.fail('오류가 나야 함');
};
const spans = (state, ids) => ids.map((id) => `${id} ${state.tickets[id].start} ~ ${state.tickets[id].due}`);
const IDS = ['T-12', 'T-10', 'T-1', 'M-1'];

// 규격 Ⅵ-1 의 예: 상위 01-01 ~ 01-02, M-1 은 사람이 01-10 까지 넓게 잡아 둠
const tableBoard = () => board([
  ticket('M-1', 'milestone', null, '2026-01-01', '2026-01-10'),
  ticket('T-1', 'epic', 'M-1', '2026-01-01', '2026-01-02'),
  ticket('T-10', 'feature', 'T-1', '2026-01-01', '2026-01-02'),
  ticket('T-12', 'task', 'T-10', '2026-01-01', '2026-01-02'),
]);

test('규격 Ⅵ-1 의 표, 차례 0~4: 늘리기, 맞닿은 끝만 따라 줄이기, 위로 차례로, 상위를 줄이면 확인 뒤 하위를 자름', () => {
  const state = tableBoard();
  const human = ctx('me');
  // 0: 처음
  assert.deepEqual(spans(state, IDS), ['T-12 2026-01-01 ~ 2026-01-02', 'T-10 2026-01-01 ~ 2026-01-02', 'T-1 2026-01-01 ~ 2026-01-02', 'M-1 2026-01-01 ~ 2026-01-10']);

  // 1: T-12 끝을 01-03 으로. 화면에서 하면 바꾸기 전에 cascadeDates 확인(changes 가 팝업의 재료)
  const asked = error(() => updateTicket(state, 'T-12', { due: '2026-01-03' }, human));
  assert.equal(asked.code, 'needs_confirm');
  assert.deepEqual(asked.details.kinds, ['cascadeDates']);
  assert.deepEqual(asked.details.changes, [
    { id: 'T-10', field: 'due', from: '2026-01-02', to: '2026-01-03' },
    { id: 'T-1', field: 'due', from: '2026-01-02', to: '2026-01-03' },
  ]);
  assert.equal(asked.message, '다른 티켓의 날짜도 함께 바뀜: T-10, T-1 마감 01-02 → 01-03');
  const one = apply(state, updateTicket(state, 'T-12', { due: '2026-01-03', confirm: ['cascadeDates'] }, human));
  assert.deepEqual(one.events.map((e) => [e.type, e.data.due]), [['ticket.rescheduled', ['2026-01-02', '2026-01-03']]]);
  assert.deepEqual(one.events[0].data.changes, asked.details.changes);
  assert.deepEqual(spans(state, IDS), ['T-12 2026-01-01 ~ 2026-01-03', 'T-10 2026-01-01 ~ 2026-01-03', 'T-1 2026-01-01 ~ 2026-01-03', 'M-1 2026-01-01 ~ 2026-01-10']);

  // 2: 되돌리면 맞닿아 있던 T-10, T-1 이 따라 줄어듦. M-1 은 그대로
  apply(state, updateTicket(state, 'T-12', { due: '2026-01-02', confirm: ['cascadeDates'] }, human));
  assert.deepEqual(spans(state, IDS), ['T-12 2026-01-01 ~ 2026-01-02', 'T-10 2026-01-01 ~ 2026-01-02', 'T-1 2026-01-01 ~ 2026-01-02', 'M-1 2026-01-01 ~ 2026-01-10']);

  // 3: 시작을 2025-12-30 으로. 시작은 M-1 까지 맞닿아 있었음
  const three = apply(state, updateTicket(state, 'T-12', { start: '2025-12-30', confirm: ['cascadeDates'] }, human));
  assert.deepEqual(three.changes.map((c) => c.id), ['T-10', 'T-1', 'M-1']);
  assert.deepEqual(spans(state, IDS), ['T-12 2025-12-30 ~ 2026-01-02', 'T-10 2025-12-30 ~ 2026-01-02', 'T-1 2025-12-30 ~ 2026-01-02', 'M-1 2025-12-30 ~ 2026-01-10']);

  // 4: T-10 끝을 01-01 로 줄이면 T-12 가 밖으로 나감: shrinkOutside 와 cascadeDates
  const shrink = error(() => updateTicket(state, 'T-10', { due: '2026-01-01', confirm: ['cascadeDates'] }, human));
  assert.deepEqual([shrink.code, shrink.details.kinds], ['needs_confirm', ['shrinkOutside']]);
  assert.deepEqual(shrink.details.changes, [
    { id: 'T-12', field: 'due', from: '2026-01-02', to: '2026-01-01' },
    { id: 'T-1', field: 'due', from: '2026-01-02', to: '2026-01-01' },
  ]);
  apply(state, updateTicket(state, 'T-10', { due: '2026-01-01', confirm: ['shrinkOutside', 'cascadeDates'] }, human));
  assert.deepEqual(spans(state, IDS), ['T-12 2025-12-30 ~ 2026-01-01', 'T-10 2025-12-30 ~ 2026-01-01', 'T-1 2025-12-30 ~ 2026-01-01', 'M-1 2025-12-30 ~ 2026-01-10']);
});

test('AI 가 명령으로 하면 cascadeDates 는 묻지 않고 바꿈. shrinkOutside 는 명령에도 확인이 필요함', () => {
  const state = tableBoard();
  const ai = ctx('plan');
  const grown = apply(state, updateTicket(state, 'T-12', { due: '2026-01-03' }, ai));
  assert.deepEqual([grown.events[0].to, grown.events[0].wake, grown.changes.length], [null, 'none', 2]);
  const shrink = error(() => updateTicket(state, 'T-10', { due: '2026-01-01' }, ai));
  assert.deepEqual(shrink.details.kinds, ['shrinkOutside']);
  apply(state, updateTicket(state, 'T-10', { due: '2026-01-01', confirm: ['shrinkOutside'] }, ai));
  assert.equal(state.tickets['T-12'].due, '2026-01-01');
});

test('알림 설정: off · notify 면 묻지 않고 바꿈(기록에는 changes 가 늘 남음)', () => {
  const state = board(Object.values(tableBoard().tickets), { cascadeDates: 'off', shrinkOutside: 'notify' });
  const result = updateTicket(state, 'T-10', { due: '2026-01-01' }, ctx('me'));
  assert.deepEqual(result.changes.map((c) => `${c.id} ${c.field}`), ['T-12 due', 'T-1 due']);
  assert.deepEqual(result.events[0].data.changes, result.changes);
});

test('dryRun 은 쓰지 않고 changes 만. 확인이 필요하면 needs_confirm 은 그대로', () => {
  const state = tableBoard();
  const dry = updateTicket(state, 'T-12', { due: '2026-01-03', dryRun: true, confirm: ['cascadeDates'] }, ctx('me'));
  assert.deepEqual([dry.tickets, dry.events, dry.changes.length], [[], [], 2]);
  assert.equal(error(() => updateTicket(state, 'T-12', { due: '2026-01-03', dryRun: true }, ctx('me'))).code, 'needs_confirm');
});

test('상위 바꾸기: 옛 상위는 맞닿은 끝이 따라 줄고, 새 상위는 늘어남. changes 는 ticket.updated 에', () => {
  const state = board([
    ticket('M-1', 'milestone', null, '2026-01-01', '2026-01-10'),
    ticket('T-1', 'epic', 'M-1', '2026-01-01', '2026-01-08'),
    ticket('T-10', 'feature', 'T-1', '2026-01-01', '2026-01-05'),
    ticket('T-12', 'task', 'T-10', '2026-01-01', '2026-01-02'),
    ticket('T-13', 'task', 'T-10', '2026-01-01', '2026-01-05'),
    ticket('T-20', 'feature', 'T-1', '2026-01-05', '2026-01-08'),
    ticket('T-21', 'task', 'T-20', '2026-01-05', '2026-01-08'),
  ]);
  const result = updateTicket(state, 'T-13', { parent: 'T-20', confirm: ['cascadeDates'] }, ctx('me'));
  assert.deepEqual(result.changes, [
    { id: 'T-10', field: 'due', from: '2026-01-05', to: '2026-01-02' },
    { id: 'T-20', field: 'start', from: '2026-01-05', to: '2026-01-01' },
  ]);
  assert.deepEqual(result.events.map((e) => [e.type, e.data.fields, e.data.changes?.length]), [['ticket.updated', ['parent'], 2]]);
});

test('하위 만들기도 같은 셈: 상위가 늘어나고 ticket.created 의 data 에 changes', () => {
  const state = tableBoard();
  assert.equal(error(() => createTicket(state, { level: 'task', title: '새 일', parent: 'T-10', due: '2026-01-04' }, ctx('me'))).code, 'needs_confirm');
  const made = createTicket(state, { level: 'task', title: '새 일', parent: 'T-10', start: '2026-01-02', due: '2026-01-04', confirm: ['cascadeDates'] }, ctx('me'));
  assert.deepEqual(made.tickets.map((t) => `${t.id} ${t.due}`), ['T-13 2026-01-04', 'T-10 2026-01-04', 'T-1 2026-01-04']);
  assert.deepEqual(made.events[0].data.changes.map((c) => c.id), ['T-10', 'T-1']);
});

test('빈 날짜: 셈에서 빼고, 상위가 비어 있으면 하위 것으로 채움. 하위 날짜를 지워도 상위는 남음', () => {
  const state = board([
    ticket('M-2', 'milestone', null, null, null),
    ticket('T-40', 'epic', 'M-2', null, null),
    ticket('T-42', 'task', 'T-40', null, null),
    ticket('T-43', 'task', 'T-40', null, null),
  ]);
  const filled = apply(state, updateTicket(state, 'T-42', { due: '2026-02-10' }, ctx('plan')));
  assert.deepEqual(filled.changes, [
    { id: 'T-40', field: 'due', from: null, to: '2026-02-10' },
    { id: 'M-2', field: 'due', from: null, to: '2026-02-10' },
  ]);
  assert.equal(state.tickets['T-40'].start, null);
  assert.deepEqual(updateTicket(state, 'T-42', { due: null }, ctx('plan')).changes, []);
  assert.deepEqual(updateTicket(state, 'T-43', { start: '2026-02-01' }, ctx('plan')).changes.map((c) => `${c.id} ${c.field} ${c.to}`), ['T-40 start 2026-02-01', 'M-2 start 2026-02-01']);
});

test('언제나 막는 것: 시작이 마감보다 늦음(invalid_dates), 달력에 없는 날(invalid_field)', () => {
  const state = tableBoard();
  assert.equal(error(() => updateTicket(state, 'T-12', { start: '2026-01-05' }, ctx('plan'))).code, 'invalid_dates');
  for (const due of ['2026-02-30', '2026/01/03', 20260103]) assert.equal(error(() => updateTicket(state, 'T-12', { due }, ctx('plan'))).code, 'invalid_field');
  assert.equal(error(() => updateTicket(state, 'T-12', { due: '2026-01-03', confirm: ['later'] }, ctx('me'))).code, 'invalid_field');
});

test('evidenceForReview: 확인한 것 · 못 한 것이 빈 채 확인 필요로 가면 누구에게나 needs_confirm', () => {
  const state = tableBoard();
  for (const who of ['me', 'plan']) assert.deepEqual(error(() => moveTicket(state, 'T-12', { status: 'review' }, ctx(who))).details.kinds, ['evidenceForReview']);
  assert.equal(moveTicket(state, 'T-12', { status: 'review', confirm: ['evidenceForReview'] }, ctx('plan')).ticket.status, 'review');
  const off = board(Object.values(state.tickets), { evidenceForReview: 'off' });
  assert.equal(moveTicket(off, 'T-12', { status: 'review' }, ctx('me')).ticket.status, 'review');
});
