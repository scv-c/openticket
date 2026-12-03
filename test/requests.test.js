import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listRequests, myTurn } from '../src/core/requests.js';
import { boardOf } from '../src/core/cards.js';
import { askDecision, pickDecision } from '../src/core/decisions.js';
import { addComment, moveTicket } from '../src/core/tickets.js';
import { ctx, sampleBoard } from './helpers.js';

// 요청과 "내 차례"(규격 Ⅳ-6): 시연 보드에서 셈. 저장하지 않으므로 티켓 · 댓글 · 기록을 바꾸면 바로 따라 바뀜
const { state } = await sampleBoard();
const apply = (board, result) => ({
  ...board,
  tickets: { ...board.tickets, ...Object.fromEntries((result.tickets ?? []).map((t) => [t.id, t])) },
  comments: { ...board.comments, ...Object.fromEntries((result.comments ?? []).map(({ ticket, comment }) => [ticket, [...(board.comments[ticket] ?? []), comment]])) },
  events: [...board.events, ...(result.events ?? []).map((e, i) => ({ seq: board.events.length + i + 1, ...e }))],
});

test('물음 한 줄(ask): 줄바꿈과 그 둘레의 빈칸은 한 칸으로. 빈칸이 아주 길어도 글 길이에 비례한 시간에 셈', () => {
  const ask = (text) => {
    const comment = { n: 9, by: 'me', at: '2026-12-03T11:00:00+09:00', text, intent: 'ask', to: ['plan'] };
    return listRequests({ ...state, comments: { ...state.comments, 'T-11': [comment] } }).find((r) => r.id === 'T-11:c9').ask;
  };
  assert.equal(ask('첫 줄  \n \t\n  둘째 줄\r\n셋째\n'), '첫 줄 둘째 줄 셋째 ');
  assert.equal(ask('\n  앞에 빈 줄'), ' 앞에 빈 줄');
  assert.equal(ask(`a${' \n'.repeat(500)}b`), 'a b');
  const long = `a${' '.repeat(50_000)}b`;
  const started = performance.now();
  assert.equal(ask(long), long);
  const took = performance.now() - started;
  assert.ok(took < 300, `${Math.round(took)}ms`);
});

test('시연 보드의 내 차례: 고르기 T-12, 승인 T-15, 답하기 T-12:c4 · T-14:c1. 읽은 참고는 처리됨', () => {
  const requests = listRequests(state);
  assert.deepEqual(myTurn(requests, 'me').map((r) => `${r.kind} ${r.id}`).sort(),
    ['answer T-12:c4', 'answer T-14:c1', 'approve T-15:review', 'choose T-12:decision']);
  assert.deepEqual(requests.find((r) => r.id === 'T-12:c4'), {
    id: 'T-12:c4', kind: 'answer', ticket: 'T-12', by: 'plan', to: ['me'], ask: '오류 문구를 그림 3에 넣었어요. 말투만 봐 주세요',
    state: 'waiting', at: '2026-12-03T10:25:00+09:00', answer: null, doneAt: null,
  });
  assert.deepEqual(requests.find((r) => r.id === 'T-12:c1').state, 'done');
  assert.equal(boardOf(state, 'me', '2026-12-03T11:00:00+09:00').myTurnCount, 4);
  assert.equal(myTurn(requests, 'plan').length, 0);
});

test('처리됨: 고르면, 승인 · 반려하면, 받는 사람이 replyTo 로 답하면. answer 와 doneAt 이 참', () => {
  let board = apply(state, pickDecision(state, 'T-12', { key: 'A' }, ctx('me')));
  board = apply(board, moveTicket(board, 'T-15', { status: 'doing', reason: '갱신 시험이 빠짐' }, ctx('me')));
  board = apply(board, addComment(board, 'T-14', { text: '내일 드릴게요', replyTo: 1 }, ctx('me')));
  const done = Object.fromEntries(listRequests(board).map((r) => [r.id, [r.state, r.answer]]));
  assert.deepEqual([done['T-12:decision'], done['T-15:review'], done['T-14:c1']], [['done', '(A) 이메일 링크'], ['done', '갱신 시험이 빠짐'], ['done', '내일 드릴게요']]);
  assert.equal(myTurn(listRequests(board), 'me').length, 1);
});

test('거꾸로: 사람이 AI 에게 물으면 그 역할의 차례. 받는 사람 없이 물으면 담당의 차례', () => {
  let board = apply(state, addComment(state, 'T-15', { text: '갱신 주기는요?', intent: 'ask', to: ['server'] }, ctx('me')));
  board = apply(board, addComment(board, 'T-11', { text: '약관은 몇 단계째인가요?', intent: 'ask' }, ctx('me')));
  assert.deepEqual(myTurn(listRequests(board), 'server').map((r) => r.id), ['T-15:c1']);
  assert.deepEqual(myTurn(listRequests(board), 'plan').map((r) => r.id), ['T-11:c1']);
});

test('정하실 것: 새로 올리면 앞의 것을 바꾸고 고르기를 기다림. 선택지 모양이 틀리면 invalid_field', () => {
  const options = [{ key: 'A', name: '하나', recommended: true, what: '쉬움' }, { key: 'B', name: '둘' }];
  const asked = askDecision(state, 'T-13', { ask: '어느 쪽?', options }, ctx('web'));
  assert.deepEqual(asked.decision, {
    ask: '어느 쪽?', askedBy: 'web', askedAt: '2026-12-03T11:00:00+09:00', picked: null,
    options: [{ key: 'A', name: '하나', recommended: true, what: '쉬움' }, { key: 'B', name: '둘', recommended: false }],
  });
  assert.deepEqual([asked.events[0].type, asked.events[0].data], ['decision.asked', { ask: '어느 쪽?', keys: ['A', 'B'] }]);
  const bad = (input) => {
    try {
      askDecision(state, 'T-13', input, ctx('web'));
    } catch (error) {
      return error.code;
    }
  };
  assert.deepEqual([bad({ ask: 'x', options: [options[0]] }), bad({ ask: 'x', options: [options[0], options[0]] }), bad({ ask: '', options })], ['invalid_field', 'invalid_field', 'invalid_field']);
  const picked = pickDecision(state, 'T-12', { key: 'B' }, ctx('me'));
  assert.deepEqual([picked.decision.picked, picked.decision.pickedBy, picked.events[0].wake, picked.events[0].data], ['B', 'me', 'now', { key: 'B', name: '비밀번호' }]);
});
