import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addComment, checkLevels, createTicket, moveTicket, nextId, updateTicket } from '../src/core/tickets.js';
import { toCard } from '../src/core/cards.js';
import { ctx, sampleBoard } from './helpers.js';

const { state } = await sampleBoard();
const code = (fn) => {
  try {
    fn();
  } catch (error) {
    return error.code;
  }
  return 'no error';
};

test('확인 필요 → 끝남은 승인, → 진행 중은 반려이고 이유가 꼭 있어야 함', () => {
  const approved = moveTicket(state, 'T-15', { status: 'done' }, ctx('me'));
  assert.equal(approved.events[0].type, 'ticket.approved');
  assert.equal(approved.ticket.doneAt, '2026-12-03T11:00:00+09:00');
  assert.equal(code(() => moveTicket(state, 'T-15', { status: 'doing' }, ctx('me'))), 'reason_required');
  const rejected = moveTicket(state, 'T-15', { status: 'doing', reason: '갱신 시험이 빠짐' }, ctx('me'));
  assert.deepEqual([rejected.events[0].type, rejected.events[0].data], ['ticket.rejected', { reason: '갱신 시험이 빠짐', from: 'review', to: 'doing' }]);
  const off = { ...state, config: { ...state.config, notices: { ...state.config.notices, rejectReason: 'off' } } };
  assert.equal(moveTicket(off, 'T-15', { status: 'doing' }, ctx('me')).events[0].type, 'ticket.rejected');
});

test('그 밖의 옮기기는 ticket.moved, 같은 칸 안은 ticket.reordered, 끝남에서 나오면 doneAt 을 비움', () => {
  const moved = moveTicket(state, 'T-9', { status: 'doing' }, ctx('me'));
  assert.deepEqual(moved.events[0].data, { from: 'done', to: 'doing' });
  assert.equal(moved.ticket.doneAt, null);
  assert.equal(moveTicket(state, 'T-12', { status: 'doing', order: 0.5 }, ctx('me')).events[0].type, 'ticket.reordered');
  assert.equal(code(() => moveTicket(state, 'T-12', { status: 'later' }, ctx('me'))), 'invalid_field');
});

test('단계 규칙: task 아래 금지, 바로 아래 단계만, task 는 어디 아래나, 마일스톤은 상위 없음', () => {
  assert.equal(code(() => createTicket(state, { level: 'task', title: 'x', parent: 'T-12' }, ctx('me'))), 'leaf_level');
  assert.equal(code(() => createTicket(state, { level: 'feature', title: 'x', parent: 'M-1' }, ctx('me'))), 'level_not_allowed');
  assert.equal(code(() => createTicket(state, { level: 'milestone', title: 'x', parent: 'M-1' }, ctx('me'))), 'level_not_allowed');
  assert.equal(createTicket(state, { level: 'task', title: 'x', parent: 'M-1' }, ctx('me')).ticket.id, 'T-16');
  assert.equal(createTicket(state, { level: 'epic', title: 'x', parent: 'M-1' }, ctx('me')).ticket.parent, 'M-1');
  assert.equal(nextId(state, 'milestone'), 'M-2');
  assert.equal(checkLevels([{ id: 'epic' }, { id: 'task' }]), '단계는 4~7개여야 함(지금 2개)');
});

test('상위는 있는 티켓의 번호만: 물려받는 이름(constructor · __proto__ 등)이나 번호가 아닌 값은 없는 상위(invalid_field). 만들기와 고치기 모두', () => {
  for (const parent of ['constructor', '__proto__', 'toString', 'hasOwnProperty', ['T-10'], 10, { id: 'T-10' }]) {
    assert.equal(code(() => createTicket(state, { level: 'task', title: 'x', parent }, ctx('me'))), 'invalid_field', JSON.stringify(parent));
    assert.equal(code(() => updateTicket(state, 'T-12', { parent }, ctx('me'))), 'invalid_field', JSON.stringify(parent));
  }
  assert.equal(createTicket(state, { level: 'task', title: 'x', parent: 'T-10' }, ctx('me')).ticket.parent, 'T-10');
  assert.equal(updateTicket(state, 'T-12', { parent: 'T-8' }, ctx('me')).ticket.parent, 'T-8');
});

test('고치기: 규격의 칸만 받고, 담당은 ticket.assigned 로 따로. 칸 값이 틀리면 invalid_field', () => {
  const result = updateTicket(state, 'T-13', { title: '로그인 화면 만들기', owner: 'plan' }, ctx('me'));
  assert.deepEqual(result.events.map((e) => e.type), ['ticket.updated', 'ticket.assigned']);
  assert.deepEqual(result.events[0].data, { fields: ['title'] });
  for (const [field, value] of [['due', true], ['archived', 'yes'], ['dryRun', 1], ['checks', [{ text: 'x' }]], ['overview', 'x'], ['nope', true]]) {
    assert.equal(code(() => updateTicket(state, 'T-13', { [field]: value }, ctx('me'))), 'invalid_field', field);
  }
  const steps = updateTicket(state, 'T-13', { steps: [{ text: '첫 화면', done: true }] }, ctx('web')).ticket.steps;
  assert.deepEqual(steps, [{ text: '첫 화면', done: true, doneAt: '2026-12-03' }]);
});

test('작업 순서 · 확인 항목은 통째로 바꿈. 되돌린 줄은 끝난 날을 비움, 확인 항목의 그림은 번호들', () => {
  const steps = updateTicket(state, 'T-12', { steps: state.tickets['T-12'].steps.map((s, i) => (i === 0 ? { ...s, done: false } : s)) }, ctx('plan')).ticket.steps;
  assert.deepEqual(steps[0], { text: '로그인 첫 화면 그리기', done: false });
  const checks = [{ text: '오류 문구 확인', verified: true, images: [3] }, { text: '스팸함 확인', verified: false }];
  const result = updateTicket(state, 'T-12', { checks }, ctx('plan'));
  assert.deepEqual(result.ticket.checks.map((c) => c.images), [[3], []]);
  assert.deepEqual(result.events[0].data, { fields: ['checks'] });
});

test('작업 순서는 규격의 칸(text · done · doneAt · waitsForDecision)만 받고, doneAt 은 날짜만', () => {
  const steps = [{ text: '하나', done: true, doneAt: '2026-12-01', by: 'x', waitsForDecision: false }, { text: '둘', done: false, note: '<b>' }];
  assert.deepEqual(updateTicket(state, 'T-12', { steps }, ctx('plan')).ticket.steps,
    [{ text: '하나', done: true, waitsForDecision: false, doneAt: '2026-12-01' }, { text: '둘', done: false }]);
  for (const step of [{ text: '하나', done: true, doneAt: [0, '<i>'] }, { text: '하나', done: true, doneAt: '12-01' }, { text: '하나', done: false, waitsForDecision: 'yes' }]) {
    assert.equal(code(() => updateTicket(state, 'T-12', { steps: [step] }, ctx('plan'))), 'invalid_field');
  }
});

test('보관: archived 로 archivedAt 을 채우고 비움. 상태는 그대로, ticket.archived · unarchived', () => {
  const archived = updateTicket(state, 'T-9', { archived: true }, ctx('me'));
  assert.deepEqual([archived.ticket.archivedAt, archived.ticket.status, archived.events[0].type], ['2026-12-03T11:00:00+09:00', 'done', 'ticket.archived']);
  const back = updateTicket({ ...state, tickets: { ...state.tickets, 'T-9': archived.ticket } }, 'T-9', { archived: false }, ctx('me'));
  assert.deepEqual([back.ticket.archivedAt, back.events[0].type], [null, 'ticket.unarchived']);
  assert.deepEqual(updateTicket(state, 'T-9', { archived: false }, ctx('me')).events, []);
});

test('댓글: 명령은 물음과 알림을 밝히고, 물을 때는 받는 사람도. 번호는 티켓마다 이어 셈', () => {
  assert.equal(code(() => addComment(state, 'T-12', { text: '봐 주세요' }, ctx('plan'))), 'bad_request');
  assert.equal(code(() => addComment(state, 'T-12', { text: '봐 주세요', intent: 'ask' }, ctx('plan'))), 'bad_request');
  const human = addComment(state, 'T-12', { text: '버튼 글만 줄여 주세요' }, ctx('me'));
  assert.deepEqual(human.comment, { n: 5, by: 'me', at: '2026-12-03T11:00:00+09:00', text: '버튼 글만 줄여 주세요', intent: 'note', to: [] });
});

test('카드의 셈한 칸: 규격 Ⅳ-2 의 T-12 예와 같음, 상위는 아래 task 들의 합', () => {
  const card = toCard(state, state.tickets['T-12'], 'me');
  assert.deepEqual(card.path, ['M-1', 'T-1', 'T-10']);
  assert.deepEqual([card.children, card.stepsDone, card.stepsTotal, card.unread], [[], 2, 5, 1]);
  assert.deepEqual([card.commentCount, card.firstCommentBy, card.lastCommentBy, card.decisionPending], [2, 'plan', 'plan', true]);
  const feature = toCard(state, state.tickets['T-10'], 'me');
  assert.deepEqual([feature.children, feature.stepsDone, feature.stepsTotal], [['T-13', 'T-15', 'T-12'], 7, 14]);
});
