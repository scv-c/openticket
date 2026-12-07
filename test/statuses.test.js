import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { checkConfig, createTicket, moveTicket } from '../src/core/tickets.js';
import { DEFAULT_STATUSES, findStatus } from '../src/core/statuses.js';
import { boardOf } from '../src/core/cards.js';
import { checkBoard } from '../src/core/doctor.js';
import { eventLine } from '../src/core/events.js';
import { importTickets } from '../src/core/imports.js';
import { draw } from '../src/cli/draw.js';
import { DEFAULT_CONFIG, initBoard, readConfig } from '../src/store/board.js';
import { ctx, sampleBoard, tempDir } from './helpers.js';

// 상태 칸 설정(규격 Ⅳ-1): 칸마다 종류 하나(todo 시작 전, doing 하는 중, review 사람 확인, done 끝남). 규칙은 칸 번호나 이름이 아니라 종류를 봄
const FIVE = [
  { id: 'todo', name: '대기', kind: 'todo' },
  { id: 'doing', name: '진행 중', kind: 'doing' },
  { id: 'check', name: '검수', kind: 'doing' },
  { id: 'review', name: '확인 필요', kind: 'review' },
  { id: 'done', name: '끝남', kind: 'done' },
];
// 칸 번호가 기본과 모두 다른 보드: 시연 보드의 티켓을 같은 종류의 칸으로 옮겨 둠
const OWN = [
  { id: 'backlog', name: '쌓아 둠', kind: 'todo' },
  { id: 'build', name: '만드는 중', kind: 'doing' },
  { id: 'qa', name: '검수', kind: 'review' },
  { id: 'shipped', name: '배포됨', kind: 'done' },
];
const RENAME = { todo: 'backlog', doing: 'build', review: 'qa', done: 'shipped' };

const { state } = await sampleBoard();
const own = {
  ...state,
  config: { ...state.config, statuses: OWN },
  tickets: Object.fromEntries(Object.entries(state.tickets).map(([id, t]) => [id, { ...t, status: RENAME[t.status] }])),
};
const code = (fn) => {
  try {
    fn();
  } catch (error) {
    return error.code;
  }
  return 'no error';
};

test('새 보드는 끝난 일을 자동으로 끝내고 보고(notify), 칸 · 확인 방식이 없는 옛 보드는 기본 칸 넷과 사람 승인(ask)', async () => {
  const dir = join(await tempDir(), 'openticket');
  await initBoard(dir);
  const fresh = JSON.parse(await readFile(join(dir, 'config.json'), 'utf8'));
  assert.deepEqual([fresh.spec, fresh.statuses, fresh.notices.approveDone], [1, DEFAULT_STATUSES, 'notify']);
  assert.deepEqual(DEFAULT_STATUSES.map((s) => `${s.id} ${s.name} ${s.kind}`), ['todo 할 일 todo', 'doing 진행 중 doing', 'review 확인 필요 review', 'done 끝남 done']);

  // 이 저장소의 보드처럼 statuses · approveDone · check · content 가 없는 설정
  const { statuses, check, content, ...old } = fresh;
  await writeFile(join(dir, 'config.json'), JSON.stringify({ ...old, notices: { cascadeDates: 'ask', shrinkOutside: 'ask', rejectReason: 'ask', evidenceForReview: 'ask' } }));
  const config = await readConfig(dir);
  assert.deepEqual([config.statuses, config.notices.approveDone, checkConfig(config)], [DEFAULT_STATUSES, 'ask', null]);
  // 시연 보드(init --sample)는 사람이 승인
  assert.equal(state.config.notices.approveDone, 'ask');
});

test('칸 설정 검사: 3~7개, 종류마다 수(시작 전 · 하는 중 1개 이상, 사람 확인 0~1개, 끝남 1개), 번호 모양 · 겹침, 확인 방식 값', () => {
  const why = (statuses, approveDone = 'notify') => checkConfig({ ...DEFAULT_CONFIG, statuses, notices: { ...DEFAULT_CONFIG.notices, approveDone } });
  const noReview = FIVE.filter((s) => s.kind !== 'review');
  const extra = ['a', 'b', 'c'].map((id) => ({ id, name: id, kind: 'doing' }));
  assert.equal(why(FIVE), null);
  assert.equal(why(noReview), null);
  assert.equal(why(DEFAULT_STATUSES, 'off'), null);
  assert.deepEqual([
    why(FIVE.slice(0, 2)),
    why([...FIVE, ...extra]),
    why('넷'),
    why(FIVE.filter((s) => s.kind !== 'done')),
    why([...noReview, { id: 'shipped', name: '배포됨', kind: 'done' }]),
    why(FIVE.filter((s) => s.kind !== 'todo')),
    why(FIVE.filter((s) => s.kind !== 'doing')),
    why([...FIVE, { id: 'qa', name: '검수', kind: 'review' }]),
    why(FIVE.map((s) => (s.id === 'check' ? { ...s, id: 'Check' } : s))),
    why(FIVE.map((s) => (s.id === 'check' ? { ...s, id: 'doing' } : s))),
    why(FIVE.map((s) => (s.id === 'check' ? { ...s, kind: 'later' } : s))),
    why(FIVE.map((s) => (s.id === 'check' ? { ...s, name: ' ' } : s))),
    why(FIVE.map((s) => (s.id === 'done' ? { ...s, kind: 'doing' } : s))),
    why(FIVE, 'auto'),
    why(noReview, 'ask'),
  ], [
    '상태 칸은 3~7개여야 함(지금 2개)',
    '상태 칸은 3~7개여야 함(지금 8개)',
    '상태 칸은 3~7개여야 함(지금 0개)',
    '끝남(done) 칸은 1개여야 함(지금 0개)',
    '끝남(done) 칸은 1개여야 함(지금 2개)',
    '시작 전(todo) 칸은 1개 이상이어야 함(지금 0개)',
    '하는 중(doing) 칸은 1개 이상이어야 함(지금 0개)',
    '사람 확인(review) 칸은 0~1개여야 함(지금 2개)',
    '칸 번호는 영어 소문자 한 낱말: Check',
    '칸 번호가 겹침: doing',
    '칸 check의 종류는 todo, doing, review, done 가운데 하나',
    '칸 check의 이름은 한 줄 글',
    '칸 번호 done은(는) 종류 이름이라 종류도 done이어야 함',
    'notices.approveDone은 ask, notify, off 가운데 하나',
    '사람 확인(review) 칸이 없으면 notices.approveDone은 notify나 off여야 함',
  ]);
});

test('칸 번호가 다른 보드도 종류로: 새 티켓은 첫 시작 전 칸, 명령의 상태는 칸 번호나 종류 이름, 승인 · 반려 · 되돌리기, 기록 줄은 설정의 이름(승인 · 반려는 종류 낱말)', () => {
  assert.equal(createTicket(own, { level: 'task', title: '새 일', parent: 'T-10' }, ctx('me')).ticket.status, 'backlog');
  assert.deepEqual(['done', 'qa', 'doing', 'later'].map((name) => findStatus(own.config, name)), ['shipped', 'qa', 'build', null]);
  const started = moveTicket(own, 'T-13', { status: 'doing' }, ctx('me'));
  assert.deepEqual([started.ticket.status, started.events[0].type, started.events[0].data], ['build', 'ticket.moved', { from: 'backlog', to: 'build' }]);
  assert.equal(eventLine({ seq: 9, ...started.events[0] }, own), 'openticket #9 ticket.moved T-13 me@browser :: 나: "로그인 화면 구현" 쌓아 둠 → 만드는 중');

  // 사람: 사람 확인 → 끝남은 승인, 사람 확인 → 하는 중은 반려(이유 필수)
  const approved = moveTicket(own, 'T-15', { status: 'done' }, ctx('me'));
  assert.deepEqual([approved.ticket.status, approved.ticket.doneAt, approved.events[0].type], ['shipped', '2026-12-03T11:00:00+09:00', 'ticket.approved']);
  assert.match(eventLine({ seq: 10, ...approved.events[0] }, own), /:: 나: "서버 로그인 API" 승인: 사람 확인 → 끝남$/);
  assert.equal(code(() => moveTicket(own, 'T-15', { status: 'build' }, ctx('me'))), 'reason_required');

  // 되돌리기: 끝남 → 하는 중을 이유와 함께 옮기면 반려와 같은 기록(옮긴 칸도 실음). 이유가 없으면 그냥 옮기기
  const reverted = moveTicket(own, 'T-9', { status: 'doing', reason: '문구 하나 빠짐' }, ctx('me'));
  assert.deepEqual([reverted.ticket.status, reverted.ticket.doneAt, reverted.events[0].type, reverted.events[0].data],
    ['build', null, 'ticket.rejected', { reason: '문구 하나 빠짐', from: 'shipped', to: 'build' }]);
  assert.match(eventLine({ seq: 11, ...reverted.events[0] }, own), /:: 나: "결제 화면 문구" 반려: "문구 하나 빠짐" · 끝남 → 하는 중$/);
  assert.equal(moveTicket(own, 'T-9', { status: 'doing' }, ctx('me')).events[0].type, 'ticket.moved');
  assert.equal(code(() => moveTicket(own, 'T-9', { status: 'later' }, ctx('me'))), 'invalid_field');
});

test('사람 확인에서 첫째가 아닌 하는 중 칸으로 반려해도 기록에 옮겨 간 칸이 남고, 기록 줄은 그 칸의 종류 낱말', () => {
  const five = { ...state, config: { ...state.config, statuses: FIVE } };
  const rejected = moveTicket(five, 'T-15', { status: 'check', reason: '갱신 시험이 빠짐' }, ctx('me'));
  assert.deepEqual([rejected.ticket.status, rejected.events[0].type, rejected.events[0].data],
    ['check', 'ticket.rejected', { reason: '갱신 시험이 빠짐', from: 'review', to: 'check' }]);
  assert.match(eventLine({ seq: 12, ...rejected.events[0] }, five), /:: 나: "서버 로그인 API" 반려: "갱신 시험이 빠짐" · 사람 확인 → 하는 중$/);
  // 칸이 실리기 전의 옛 기록은 사람 확인 → 하는 중
  const old = { seq: 13, type: 'ticket.rejected', ticket: 'T-15', by: 'me', via: 'browser', data: { reason: '옛 반려' } };
  assert.match(eventLine(old, five), /반려: "옛 반려" · 사람 확인 → 하는 중$/);
});

test('들여오기: 초안의 상태는 칸 번호나 종류 이름, 없으면 첫 시작 전 칸, 끝남 종류면 끝난 때를 채움', () => {
  const result = importTickets(own, [
    { ref: 'a', level: 'task', title: '지난 일', parent: 'T-10', status: 'done', doneAt: '2026-11-20' },
    { ref: 'b', level: 'task', title: '검수 중인 일', parent: 'T-10', status: 'qa' },
    { ref: 'c', level: 'task', title: '새 일', parent: 'T-10' },
  ], ctx('server'));
  const made = Object.fromEntries(result.tickets.map((t) => [t.id, t]));
  assert.deepEqual(result.created.map(({ id }) => [made[id].status, made[id].doneAt]), [['shipped', '2026-11-20T00:00:00+09:00'], ['qa', null], ['backlog', null]]);
  assert.equal(code(() => importTickets(own, [{ ref: 'x', level: 'task', title: 'x', status: 'later' }], ctx('server'))), 'invalid_field');
});

test('보드 답 · 점검 · 그리기도 설정의 칸으로: 칸 목록, 없는 칸의 티켓은 점검이 짚고 그림의 맨 끝 "없는 칸"에, 끝남 종류는 빗금', () => {
  const five = {
    ...state,
    config: { ...state.config, statuses: FIVE },
    tickets: { ...state.tickets, 'T-11': { ...state.tickets['T-11'], status: 'check' }, 'T-14': { ...state.tickets['T-14'], status: 'later' } },
  };
  assert.deepEqual(boardOf(five, 'me', '2026-12-03T11:00:00+09:00').statuses, FIVE);
  const problems = checkBoard(five, []).filter((p) => p.message.startsWith('없는 상태'));
  assert.deepEqual(problems.map((p) => [p.ticket, p.message]), [['T-14', '없는 상태: later']]);
  const drawn = (board, what, id) => draw(board, { what, id, format: 'text', viewer: 'me', today: '2026-12-03' }).body;
  assert.deepEqual(drawn(five, 'board').split('\n').filter((line) => line.startsWith('==')),
    ['== 대기 1 ==', '== 진행 중 1 ==', '== 검수 1 ==', '== 확인 필요 1 ==', '== 끝남 1 ==', '== 없는 칸 1 ==']);
  assert.match(drawn(own, 'ticket', 'T-15'), /^로그인 만들기 › T-15 · task · 검수/);
  assert.match(drawn(own, 'gantt'), /T-9 결제 화면 문구 +\/\//);
  assert.match(draw(own, { what: 'gantt', format: 'md', viewer: 'me', today: '2026-12-03' }).body, /T-9 결제 화면 문구 \| 기획자 \| 11-28 \| 11-30 \| 배포됨 \|/);
});
