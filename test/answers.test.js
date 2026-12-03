import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addComment, answerAsk } from '../src/core/tickets.js';
import { eventLine } from '../src/core/events.js';
import { listRequests, myTurn } from '../src/core/requests.js';
import { ctx, sampleBoard } from './helpers.js';

// 물음이 풀리는 길(규격 Ⅳ-6): 받은 사람의 답글, 받은 사람이 그 티켓에서 물은 쪽에게 단 새 댓글(앞선 물음 모두),
// 사람이 대화에서 한 답을 AI 가 옮겨 적은 것(명령 answer, 고르기의 decide 와 같은 길)
const MAIN = fileURLToPath(new URL('../src/cli/main.js', import.meta.url));
const AT = '2026-12-03T11:00:00+09:00';
const { state } = await sampleBoard();
const apply = (board, result) => ({
  ...board,
  comments: { ...board.comments, ...Object.fromEntries((result.comments ?? []).map(({ ticket, comment }) => [ticket, [...(board.comments[ticket] ?? []), comment]])) },
  events: [...board.events, ...(result.events ?? []).map((e, i) => ({ seq: board.events.length + i + 1, ...e }))],
});
const request = (board, id) => listRequests(board).find((r) => r.id === id);
const code = (fn) => {
  try {
    fn();
  } catch (error) {
    return error.code;
  }
  return 'no error';
};

test('물은 쪽에게 새 댓글을 달면 답글이 아니어도 그 물음이 풀림. 받는 사람 없이 단 사람의 댓글은 담당에게, 다른 사람에게 단 댓글로는 안 풀림', () => {
  // T-12: 기획자(담당)가 나에게 #4 를 물음. 화면 댓글 칸처럼 담당에게 새 댓글
  const t12 = apply(state, addComment(state, 'T-12', { text: '그림 3 말고 2 를 다시 봐 주세요', to: ['plan'] }, ctx('me')));
  assert.deepEqual(request(t12, 'T-12:c4'), {
    id: 'T-12:c4', kind: 'answer', ticket: 'T-12', by: 'plan', to: ['me'], ask: '오류 문구를 그림 3에 넣었어요. 말투만 봐 주세요',
    state: 'done', at: '2026-12-03T10:25:00+09:00', answer: '그림 3 말고 2 를 다시 봐 주세요', doneAt: AT,
  });
  // T-14: 법무(담당)의 #1. 기획자에게 단 댓글로는 안 풀리고, 받는 사람 없이 단 댓글(담당 법무에게 간 것)로 풀림
  const elsewhere = apply(state, addComment(state, 'T-14', { text: '기획자님 초안 언제 돼요?', to: ['plan'] }, ctx('me')));
  assert.equal(request(elsewhere, 'T-14:c1').state, 'waiting');
  const owner = apply(elsewhere, addComment(elsewhere, 'T-14', { text: '내일 드릴게요' }, ctx('me')));
  assert.deepEqual([request(owner, 'T-14:c1').state, request(owner, 'T-14:c1').answer], ['done', '내일 드릴게요']);
  // 물음을 받지 않은 참여자가 단 댓글로는 안 풀림
  const other = apply(state, addComment(state, 'T-12', { text: '웹에서 봤어요', intent: 'note', to: ['plan'] }, ctx('web')));
  assert.equal(request(other, 'T-12:c4').state, 'waiting');
});

test('이미 쌓인 기록에도 통함: 물음 #1 · #3 에 사람이 새 댓글 #2 · #4 로 답한 실이 모두 풀리고 사람 차례에서 빠짐(T-19 의 모양)', () => {
  const thread = [
    { n: 1, by: 'plan', at: '2026-12-02T09:54:19+09:00', text: '지난 일 15장을 들여올까요?', intent: 'ask', to: ['me'] },
    { n: 2, by: 'me', at: '2026-12-02T23:27:49+09:00', text: '뭔소린지?', intent: 'ask', to: ['plan'] },
    { n: 3, by: 'plan', at: '2026-12-02T23:28:20+09:00', text: '쉽게 다시 말할게요. 넣어 둘까요?', intent: 'ask', to: ['me'], replyTo: 2 },
    { n: 4, by: 'me', at: '2026-12-02T23:28:38+09:00', text: '안넣어도돼.생략. 끝', intent: 'ask', to: ['plan'] },
    { n: 5, by: 'plan', at: '2026-12-02T23:28:57+09:00', text: '알겠어요. 넣지 않을게요', intent: 'note', to: ['me'], replyTo: 4 },
  ];
  const board = { ...state, comments: { ...state.comments, 'T-11': thread } };
  const asks = listRequests(board).filter((r) => r.ticket === 'T-11');
  assert.deepEqual(asks.map((r) => [r.id, r.state, r.answer]), [
    ['T-11:c1', 'done', '뭔소린지?'], ['T-11:c2', 'done', '쉽게 다시 말할게요. 넣어 둘까요?'],
    ['T-11:c3', 'done', '안넣어도돼.생략. 끝'], ['T-11:c4', 'done', '알겠어요. 넣지 않을게요'], ['T-11:c5', 'waiting', null],
  ]);
  assert.equal(myTurn(listRequests(board), 'me').some((r) => r.ticket === 'T-11'), false);
});

test('사람이 대화에서 한 답을 AI 가 옮겨 적음: 물음을 받은 사람의 답글로 달리고 옮겨 적은 참여자가 남음. AI 가 한 일이라 아무도 안 깨움', () => {
  const result = answerAsk(state, 'T-12', { n: 4, text: ' 말투 좋아요 ' }, ctx('plan'));
  assert.deepEqual(result.comment, { n: 5, by: 'me', at: AT, text: '말투 좋아요', intent: 'note', to: ['plan'], replyTo: 4, writtenBy: 'plan' });
  const [event] = result.events;
  assert.deepEqual([event.type, event.by, event.to, event.wake, event.data],
    ['comment.added', 'plan', null, 'none', { n: 5, by: 'me', text: '말투 좋아요', intent: 'note', to: ['plan'], replyTo: 4, writtenBy: 'plan' }]);
  assert.equal(eventLine({ seq: 9, ...event }, state), 'openticket #9 comment.added T-12 plan@cli :: 나 → 기획자: "말투 좋아요" (note: 알림, 기획자 옮겨 적음)');
  const board = apply(state, result);
  assert.deepEqual([request(board, 'T-12:c4').state, request(board, 'T-12:c4').answer], ['done', '말투 좋아요']);
  // 사람이 터미널에서 직접 치면 옮겨 적은 이 없이 그 사람의 답글
  assert.equal(answerAsk(state, 'T-14', { n: 1, text: '내일 드릴게요' }, ctx('me', { via: 'cli' })).comment.writtenBy, undefined);

  // 틀린 것: 알림 댓글 · 없는 번호, 빈 글, 사람에게 온 물음이 아님
  const aiAsk = apply(state, addComment(state, 'T-13', { text: 'API 주소는요?', intent: 'ask', to: ['server'] }, ctx('web')));
  assert.deepEqual([
    code(() => answerAsk(state, 'T-12', { n: 1, text: 'x' }, ctx('plan'))),
    code(() => answerAsk(state, 'T-12', { n: 9, text: 'x' }, ctx('plan'))),
    code(() => answerAsk(state, 'T-12', { n: 4, text: ' ' }, ctx('plan'))),
    code(() => answerAsk(aiAsk, 'T-13', { n: 1, text: 'x' }, ctx('plan'))),
    code(() => answerAsk(state, 'T-12', { n: 4, text: 'x', to: ['web'] }, ctx('plan'))),
  ], ['invalid_field', 'invalid_field', 'invalid_field', 'invalid_field', 'invalid_field']);
});

test('명령 answer: 물음 번호는 4 · #4 · c4 · T-12:c4 모두 받음. 옮겨 적으면 머문 일이 풀려 끝남으로 감', async () => {
  const { dir } = await sampleBoard();
  const project = dirname(dir);
  const cli = (...args) => spawnSync(process.execPath, [MAIN, ...args], { cwd: project, encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } });
  cli('config', '--approve-done', 'notify');
  assert.equal(cli('move', 'T-12', 'done', '--as', 'plan').stdout, 'T-12 → 확인 필요. 기다리는 것: 고르기 T-12:decision, 답하기 T-12:c4\n');
  assert.equal(cli('answer', 'T-12', 'T-12:c4', '말투 좋아요', '--as', 'plan').stdout, 'T-12 댓글 #5: #4 에 me 의 답을 옮겨 적음\n');
  assert.match(await readFile(join(dir, 'tickets', 'T-12.comments.md'), 'utf8'), /### 5 me \S+ \{"intent":"note","to":\["plan"\],"replyTo":4,"writtenBy":"plan"\}\n말투 좋아요\n$/);
  cli('decide', 'T-12', 'A', '--as', 'plan');
  assert.match(cli('move', 'T-12', 'done', '--as', 'plan').stdout, /^T-12 → 끝남\(자동\)/);
  const wrong = cli('answer', 'T-12', 'decision', '네');
  assert.deepEqual([wrong.status, wrong.stderr], [2, 'openticket: answer <id> <물음 댓글 번호> <사람의 답> (bad_request)\n']);
});
