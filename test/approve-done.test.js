import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addComment, moveTicket } from '../src/core/tickets.js';
import { pickDecision } from '../src/core/decisions.js';
import { boardOf, toCard } from '../src/core/cards.js';
import { eventLine } from '../src/core/events.js';
import { listReports, listRequests, myTurn } from '../src/core/requests.js';
import { ctx, sampleBoard } from './helpers.js';

// 끝난 일의 확인 방식(notices.approveDone, 규격 Ⅵ-2): ask 사람이 승인, notify 자동으로 끝내고 보고, off 자동으로 끝내기만.
// 자동이어도 사람의 고르기 · 답하기가 남은 일은 끝내지 않고 사람 확인 칸에 머묾. 시연 보드에서 셈
const { state } = await sampleBoard();
const AT = '2026-12-03T11:00:00+09:00';
const withMode = (board, approveDone, statuses = board.config.statuses) => ({ ...board, config: { ...board.config, statuses, notices: { ...board.config.notices, approveDone } } });
// 결과를 보드에 얹음(기록에는 차례 번호를 붙여)
const apply = (board, result) => ({
  ...board,
  tickets: { ...board.tickets, ...Object.fromEntries((result.tickets ?? []).map((t) => [t.id, t])) },
  comments: { ...board.comments, ...Object.fromEntries((result.comments ?? []).map(({ ticket, comment }) => [ticket, [...(board.comments[ticket] ?? []), comment]])) },
  events: [...board.events, ...(result.events ?? []).map((e, i) => ({ seq: board.events.length + i + 1, ...e }))],
});
// T-11(진행 중, 기획자, 물음 없음)에 근거 하나를 붙여 확인 필요로 올릴 수 있게
const evidence = (board) => ({ ...board, tickets: { ...board.tickets, 'T-11': { ...board.tickets['T-11'], checks: [{ text: '새 흐름 그림', verified: true, images: [] }] } } });
const notify = evidence(withMode(state, 'notify'));
const error = (fn) => {
  try {
    fn();
  } catch (e) {
    return e;
  }
  return assert.fail('오류가 나야 함');
};

test('notify: AI 가 확인 필요로 올리면 바로 끝남. 기록은 AI 의 옮김 + 서버의 자동 승인(아무도 안 깨움), 새로 끝난 일로 잡히고 보면 처리됨', () => {
  const result = moveTicket(notify, 'T-11', { status: 'review' }, ctx('plan'));
  assert.deepEqual([result.auto, result.ticket.status, result.ticket.doneAt], [true, 'done', AT]);
  assert.deepEqual(result.events.map((e) => [e.type, e.by, e.via, e.to, e.wake, e.data]), [
    ['ticket.moved', 'plan', 'cli', null, 'none', { from: 'doing', to: 'review' }],
    ['ticket.approved', null, 'server', null, 'none', { auto: true, approveDone: 'notify' }],
  ]);
  const board = apply(notify, result);
  assert.equal(eventLine(board.events.at(-1), board), 'openticket #2 ticket.approved T-11 -@server :: "가입 흐름 정리" 자동으로 끝남');
  assert.deepEqual(listReports(board), [{
    id: 'T-11:done', kind: 'report', ticket: 'T-11', by: 'plan', to: ['me'], ask: '약관 동의를 첫 단계로 옮길지 보는 중',
    state: 'waiting', at: AT, answer: null, doneAt: null, seq: 2,
  }]);
  assert.deepEqual([boardOf(board, 'me', AT).reportCount, boardOf(board, 'plan', AT).reportCount], [1, 0]);
  // 승인 요청은 없음: 사람 차례는 고르기 · 답하기만(확인 필요에 놓인 T-15 도 승인을 기다리지 않음)
  assert.deepEqual(myTurn(listRequests(board), 'me').map((r) => r.id).sort(), ['T-12:c4', 'T-12:decision', 'T-14:c1']);
  const seen = { ...board, seen: { me: 2 } };
  assert.deepEqual([boardOf(seen, 'me', AT).reportCount, listReports(seen)[0].state], [0, 'done']);
});

test('notify: 사람의 고르기 · 답하기가 남은 일은 확인 필요에 머물고 카드에 기다리는 것. 사람이 답한 뒤 AI 가 끝남으로 옮기면 자동으로 끝남', () => {
  const held = moveTicket(notify, 'T-12', { status: 'review' }, ctx('plan'));
  assert.deepEqual([held.auto, held.ticket.status, held.events.map((e) => e.type)], [undefined, 'review', ['ticket.moved']]);
  assert.deepEqual(held.held, [{ id: 'T-12:decision', kind: 'choose' }, { id: 'T-12:c4', kind: 'answer' }]);
  let board = apply(notify, held);
  assert.deepEqual(toCard(board, board.tickets['T-12'], 'me').waitingFor, ['choose', 'answer']);
  // 물음이 남은 채 끝남으로 옮겨도 머묾(아무것도 안 씀)
  const still = moveTicket(board, 'T-12', { status: 'done' }, ctx('plan'));
  assert.deepEqual([still.ticket.status, still.tickets, still.events, still.held.length], ['review', [], [], 2]);

  board = apply(board, pickDecision(board, 'T-12', { key: 'A' }, ctx('me')));
  board = apply(board, addComment(board, 'T-12', { text: '말투 좋아요', replyTo: 4 }, ctx('me')));
  assert.deepEqual(toCard(board, board.tickets['T-12'], 'me').waitingFor, []);
  const finished = moveTicket(board, 'T-12', { status: 'done' }, ctx('plan'));
  assert.deepEqual([finished.auto, finished.ticket.status, finished.events.map((e) => [e.type, e.by, e.data])],
    [true, 'done', [['ticket.approved', null, { auto: true, approveDone: 'notify' }]]]);
  assert.deepEqual(listReports(apply(board, finished)).map((r) => [r.id, r.by]), [['T-12:done', 'plan']]);
});

test('ask: 지금처럼 확인 필요에서 사람의 승인을 기다림. AI 가 끝남으로 바로 옮겨도 확인 필요로, 사람이 승인하면 보고 없이 끝남', () => {
  const ask = evidence(state);
  const raised = moveTicket(ask, 'T-11', { status: 'review' }, ctx('plan'));
  assert.deepEqual([raised.ticket.status, raised.events.map((e) => e.type)], ['review', ['ticket.moved']]);
  const board = apply(ask, raised);
  assert.ok(myTurn(listRequests(board), 'me').some((r) => r.id === 'T-11:review' && r.kind === 'approve'));
  const jumped = moveTicket(ask, 'T-11', { status: 'done' }, ctx('plan'));
  assert.deepEqual([jumped.ticket.status, jumped.events.map((e) => e.data)], ['review', [{ from: 'doing', to: 'review' }]]);
  const approved = apply(board, moveTicket(board, 'T-11', { status: 'done' }, ctx('me')));
  assert.deepEqual([approved.tickets['T-11'].status, approved.events.at(-1).type, approved.events.at(-1).data, listReports(approved)], ['done', 'ticket.approved', {}, []]);
});

test('off: notify 처럼 자동으로 끝내되 보고에는 안 올림(기록에만)', () => {
  const off = evidence(withMode(state, 'off'));
  const result = moveTicket(off, 'T-11', { status: 'review' }, ctx('plan'));
  assert.deepEqual([result.auto, result.ticket.status, result.events.at(-1).data], [true, 'done', { auto: true, approveDone: 'off' }]);
  assert.deepEqual(listReports(apply(off, result)), []);
});

test('사람이 옮긴 카드는 자동이어도 그대로. 사람이 끝남으로 옮긴 일은 보고에 안 오름. 되돌리면 반려 기록이 남고 보고에서 빠짐', () => {
  const byHand = moveTicket(notify, 'T-11', { status: 'review' }, ctx('me'));
  assert.deepEqual([byHand.ticket.status, byHand.events.map((e) => e.type)], ['review', ['ticket.moved']]);
  const handDone = apply(notify, moveTicket(notify, 'T-13', { status: 'done' }, ctx('me')));
  assert.deepEqual([handDone.tickets['T-13'].status, listReports(handDone)], ['done', []]);
  const auto = apply(notify, moveTicket(notify, 'T-11', { status: 'review' }, ctx('plan')));
  const reverted = apply(auto, moveTicket(auto, 'T-11', { status: 'doing', reason: '약관 동의 위치를 다시' }, ctx('me')));
  assert.deepEqual([reverted.events.at(-1).type, reverted.events.at(-1).data], ['ticket.rejected', { reason: '약관 동의 위치를 다시', from: 'done', to: 'doing' }]);
  assert.deepEqual([reverted.tickets['T-11'].status, reverted.tickets['T-11'].doneAt, listReports(reverted)], ['doing', null, []]);
});

test('AI 가 끝남으로 바로 옮겨도 근거 · 물음 검사를 거침. 사람 확인 칸이 없는 보드는 물음이 남은 일이 하는 중 칸에 머묾', () => {
  assert.deepEqual(error(() => moveTicket(withMode(state, 'notify'), 'T-11', { status: 'done' }, ctx('plan'))).details.kinds, ['evidenceForReview']);
  const jumped = moveTicket(notify, 'T-11', { status: 'done' }, ctx('plan'));
  assert.deepEqual([jumped.ticket.status, jumped.events.map((e) => [e.type, e.data])],
    ['done', [['ticket.moved', { from: 'doing', to: 'review' }], ['ticket.approved', { auto: true, approveDone: 'notify' }]]]);

  const three = withMode(notify, 'notify', notify.config.statuses.filter((s) => s.kind !== 'review'));
  const stays = moveTicket(three, 'T-12', { status: 'done' }, ctx('plan'));
  assert.deepEqual([stays.ticket.status, stays.events, stays.held.map((r) => r.kind)], ['doing', [], ['choose', 'answer']]);
  const straight = moveTicket(three, 'T-11', { status: 'done' }, ctx('plan'));
  assert.deepEqual([straight.ticket.status, straight.events.map((e) => [e.type, e.data])],
    ['done', [['ticket.moved', { from: 'doing', to: 'done' }], ['ticket.approved', { auto: true, approveDone: 'notify' }]]]);
});
