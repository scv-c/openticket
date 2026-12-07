import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { execFile, spawnSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { changeConfig } from '../src/core/config.js';
import { eventLine } from '../src/core/events.js';
import { listReports } from '../src/core/requests.js';
import { DEFAULT_STATUSES } from '../src/core/statuses.js';
import { moveTicket } from '../src/core/tickets.js';
import { startServer } from '../src/server/server.js';
import { DEFAULT_CONFIG, initBoard } from '../src/store/board.js';
import { ctx, sampleBoard, tempDir } from './helpers.js';

// 설정 바꾸기(openticket config, PATCH /api/config): 상태 칸과 끝난 일의 확인 방식. 서버는 config.json 을 직접 고친 것도 다시 읽음
const MAIN = fileURLToPath(new URL('../src/cli/main.js', import.meta.url));
const AT = '2026-12-03T11:00:00+09:00';
const FIVE = [
  { id: 'todo', name: '대기', kind: 'todo' },
  { id: 'doing', name: '진행 중', kind: 'doing' },
  { id: 'check', name: '검수', kind: 'doing' },
  { id: 'review', name: '확인 필요', kind: 'review' },
  { id: 'done', name: '끝남', kind: 'done' },
];
const { state } = await sampleBoard();
const apply = (board, result) => ({
  ...board,
  config: result.config ?? board.config,
  tickets: { ...board.tickets, ...Object.fromEntries((result.tickets ?? []).map((t) => [t.id, t])) },
  events: [...board.events, ...(result.events ?? []).map((e, i) => ({ seq: board.events.length + i + 1, ...e }))],
});
const error = (fn) => {
  try {
    fn();
  } catch (e) {
    return e;
  }
  return assert.fail('오류가 나야 함');
};

test('사람 승인에서 자동으로 바꾸면 확인 필요에 있던 일 가운데 물음이 남지 않은 것은 끝남(새로 끝난 일), 물음이 남은 것은 머묾', () => {
  // T-12 를 확인 필요로(고르기 · 답하기가 남음). T-15 는 시연 보드에서 확인 필요에 있음(물음 없음)
  const board = apply(state, moveTicket(state, 'T-12', { status: 'review' }, ctx('plan')));
  const result = changeConfig(board, { notices: { approveDone: 'notify' } }, ctx('me'));
  assert.equal(result.config.notices.approveDone, 'notify');
  assert.deepEqual([result.answer.changed, result.answer.done, result.answer.held], [
    { approveDone: ['ask', 'notify'] }, ['T-15'], [{ id: 'T-12', waiting: [{ id: 'T-12:decision', kind: 'choose' }, { id: 'T-12:c4', kind: 'answer' }] }],
  ]);
  assert.deepEqual(result.events.map((e) => [e.type, e.ticket, e.by, e.data]), [
    ['config.changed', null, 'me', { approveDone: ['ask', 'notify'] }],
    ['ticket.approved', 'T-15', null, { auto: true, approveDone: 'notify' }],
  ]);
  assert.deepEqual(result.tickets.map((t) => [t.id, t.status, t.doneAt]), [['T-15', 'done', AT]]);
  const after = apply(board, result);
  assert.deepEqual(listReports(after).map((r) => r.id), ['T-15:done']);
  assert.equal(eventLine(after.events.at(-2), after), 'openticket #2 config.changed - me@browser :: 나: 설정 바꿈: 확인 방식 ask → notify');
});

test('칸 바꾸기: 기본과 다른 칸이면 판 2, 이름만 바꾸면 판 그대로. 빠지는 칸의 티켓은 같은 종류의 첫 칸이나 moves 의 칸으로, 둘 다 없으면 거절', () => {
  const five = changeConfig(state, { statuses: FIVE }, ctx('me'));
  assert.deepEqual([five.config.statuses, five.config.spec, five.tickets, five.events.map((e) => e.type)], [FIVE, 2, [], ['config.changed']]);
  assert.match(eventLine({ seq: 1, ...five.events[0] }, apply(state, five)), /:: 나: 설정 바꿈: 상태 칸 할 일 · 진행 중 · 확인 필요 · 끝남 → 대기 · 진행 중 · 검수 · 확인 필요 · 끝남$/);
  assert.equal(changeConfig(state, { statuses: DEFAULT_STATUSES.map((s) => (s.id === 'todo' ? { ...s, name: '대기' } : s)) }, ctx('me')).config.spec, 1);

  // 검수 칸의 T-11 은 검수를 빼면 같은 종류(하는 중)의 첫 칸으로
  let board = { ...apply(state, five), tickets: { ...state.tickets, 'T-11': { ...state.tickets['T-11'], status: 'check' } } };
  const back = changeConfig(board, { statuses: DEFAULT_STATUSES }, ctx('me'));
  assert.deepEqual([back.answer.moved, back.tickets.map((t) => [t.id, t.status]), back.events.map((e) => [e.type, e.ticket, e.data.from, e.data.to])], [
    [{ id: 'T-11', from: 'check', to: 'doing' }], [['T-11', 'doing']], [['config.changed', null, undefined, undefined], ['ticket.moved', 'T-11', 'check', 'doing']],
  ]);

  // 사람 확인 칸을 빼면 그 칸의 T-15 를 옮길 곳이 없어 거절. moves 로 정하면 그리로
  board = { ...board, config: { ...board.config, notices: { ...board.config.notices, approveDone: 'notify' } } };
  const noReview = FIVE.filter((s) => s.kind !== 'review');
  const refused = error(() => changeConfig(board, { statuses: noReview }, ctx('me')));
  assert.deepEqual([refused.code, refused.message, refused.details], ['invalid_field', '빠지는 칸의 티켓을 옮길 곳이 없음: review. moves로 {"review": "<칸 번호>"}', { field: 'moves', reason: 'moves_needed', statuses: ['review'] }]);
  assert.deepEqual(changeConfig(board, { statuses: noReview, moves: { review: 'check' } }, ctx('me')).answer.moved, [{ id: 'T-15', from: 'review', to: 'check' }]);
});

test('틀린 설정은 거절하고 까닭을 돌려줌: 칸 규칙, 확인 방식 값, 바꿀 수 없는 칸, 없는 칸으로 옮기기. 바뀐 것이 없으면 안 씀', () => {
  const why = (input) => {
    const e = error(() => changeConfig(state, input, ctx('me')));
    return [e.code, e.message];
  };
  assert.deepEqual(why({ statuses: FIVE.slice(0, 2) }), ['invalid_field', '상태 칸은 3~7개여야 함(지금 2개)']);
  assert.deepEqual(why({ notices: { approveDone: 'auto' } }), ['invalid_field', 'notices.approveDone은 ask, notify, off 가운데 하나']);
  assert.deepEqual(why({ statuses: FIVE.filter((s) => s.kind !== 'review') }), ['invalid_field', '사람 확인(review) 칸이 없으면 notices.approveDone은 notify나 off여야 함']);
  assert.deepEqual(why({ notices: { rejectReason: 'notify' } }), ['invalid_field', 'notices.rejectReason은 ask, off 가운데 하나']);
  assert.deepEqual(why({ levels: [] }), ['invalid_field', '단계는 이름만 바꿈: 번호 · 차례 · 수는 그대로, 이름은 12자 안의 한 줄로 겹치지 않게']);
  assert.deepEqual(why({ port: 4520 }), ['invalid_field', '모르는 칸: port']);
  assert.deepEqual(why({ statuses: FIVE, moves: { check: 'later' } }), ['invalid_field', '옮길 칸이 없음: check → later']);
  const same = changeConfig(state, { notices: { approveDone: 'ask' }, statuses: DEFAULT_STATUSES }, ctx('me'));
  assert.deepEqual([same.config, same.tickets, same.events, same.answer.changed], [undefined, [], [], {}]);
});

// 서버: 시연 보드를 띄우고 화면 줄(SSE)을 엶
const { dir } = await sampleBoard();
await writeFile(join(dir, 'config.json'), JSON.stringify({ ...JSON.parse(await readFile(join(dir, 'config.json'), 'utf8')), wake: { debounceMs: 50 } }));
const server = await startServer({ dir, port: 0 });
const base = `http://127.0.0.1:${server.port}`;
test.after(() => server.close());
const PLAN = { 'x-openticket-via': 'cli', 'x-openticket-session': 'S-plan', 'x-openticket-as': 'plan' };
const api = async (method, path, body, headers = { 'x-openticket-via': 'browser' }) => {
  const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  return res.json();
};
// 화면 줄을 until 이 참이 될 때까지 모음(1초가 지나도 안 오면 모은 것만)
// 화면 줄(SSE)을 열어 until 이 참이 되면(아니면 2초 뒤) 끊고 받은 글. ready 는 서버가 줄을 받아 들인 때(첫 답이 옴): 그 뒤에 일을 시킴
const stream = (until) => {
  let opened;
  const ready = new Promise((resolve) => (opened = resolve));
  const done = new Promise((resolve) => {
    let text = '';
    const req = http.get(`${base}/api/stream`, (res) => {
      opened();
      res.on('data', (chunk) => {
        text += chunk;
        if (until(text)) req.destroy();
      });
      res.on('close', () => resolve(text));
    });
    setTimeout(() => req.destroy(), 2000);
  });
  return Object.assign(done, { ready });
};
const messages = (text) => text.split('\n').filter((line) => line.startsWith('data: ')).map((line) => JSON.parse(line.slice(6)));
const waitFor = async (check) => {
  for (let i = 0; i < 40; i++) {
    const value = await check();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return assert.fail('기다려도 오지 않음');
};

test('PATCH /api/config: config.json 에 쓰고 화면 줄에 config, 보드 답에 칸 목록. 자동으로 끝난 일은 GET /api/reports, 보면 POST /api/reports/read', async () => {
  const sse = stream((text) => text.includes('"kind":"config"'));
  await sse.ready;
  const changed = await api('PATCH', '/api/config', { statuses: FIVE, notices: { approveDone: 'notify' } });
  assert.deepEqual([changed.data.statuses, changed.data.notices.approveDone, changed.data.spec, changed.data.done], [FIVE, 'notify', 2, ['T-15']]);
  const config = messages(await sse).find((m) => m.kind === 'config').config;
  assert.deepEqual([config.statuses, config.notices.approveDone, config.levels.length, config.people.length], [FIVE, 'notify', 4, 5]);
  const file = JSON.parse(await readFile(join(dir, 'config.json'), 'utf8'));
  assert.deepEqual([file.spec, file.statuses, file.notices.approveDone], [2, FIVE, 'notify']);
  assert.deepEqual((await api('GET', '/api/board')).data.statuses, FIVE);

  // AI 가 근거를 채워 올리면 자동으로 끝남, 물음이 남은 T-12 는 머묾
  await api('PATCH', '/api/tickets/T-11', { checks: [{ text: '새 흐름 그림', verified: true }] }, PLAN);
  const auto = await api('POST', '/api/tickets/T-11/move', { status: 'review' }, PLAN);
  assert.deepEqual([auto.data.auto, auto.data.ticket.status, auto.data.held], [true, 'done', undefined]);
  const held = await api('POST', '/api/tickets/T-12/move', { status: 'review' }, PLAN);
  assert.deepEqual([held.data.ticket.status, held.data.held, held.data.ticket.waitingFor], ['review', [{ id: 'T-12:decision', kind: 'choose' }, { id: 'T-12:c4', kind: 'answer' }], ['choose', 'answer']]);

  const reports = (await api('GET', '/api/reports?to=me&state=waiting')).data;
  assert.deepEqual(reports.map((r) => [r.id, r.kind, r.state]), [['T-15:done', 'report', 'waiting'], ['T-11:done', 'report', 'waiting']]);
  assert.equal((await api('GET', '/api/board')).data.reportCount, 2);
  assert.deepEqual(await api('POST', '/api/reports/read', { seq: reports.at(-1).seq }), { ok: true, data: {} });
  assert.deepEqual([(await api('GET', '/api/board')).data.reportCount, (await api('GET', '/api/reports?state=waiting')).data], [0, []]);
  await waitFor(async () => JSON.parse(await readFile(join(dir, 'run', 'seen.json'), 'utf8').catch(() => '{}')).me === reports.at(-1).seq);
  assert.equal((await api('POST', '/api/reports/read', { seq: '마지막' })).error.code, 'invalid_field');
  assert.equal((await api('PATCH', '/api/config', { statuses: FIVE.slice(0, 2) })).error.message, '상태 칸은 3~7개여야 함(지금 2개)');
});

test('본 것 표시는 화면 줄에 seen 으로 나가 같은 사람의 다른 탭에도 닿음. 번호가 그대로면 안 보냄', async () => {
  const WEB = { ...PLAN, 'x-openticket-session': 'S-web', 'x-openticket-as': 'web' };
  await api('PATCH', '/api/tickets/T-13', { checks: [{ text: '360px 첫 화면', verified: true }] }, WEB);
  assert.equal((await api('POST', '/api/tickets/T-13/move', { status: 'review' }, WEB)).data.auto, true);
  const [report] = (await api('GET', '/api/reports?to=me&state=waiting')).data;
  assert.equal(report.id, 'T-13:done');

  // 탭 둘이 화면 줄을 연 채, 한 탭이 본 것으로 침
  const tabs = [1, 2].map(() => stream((text) => text.includes('"kind":"seen"')));
  await Promise.all(tabs.map((tab) => tab.ready));
  await api('POST', '/api/reports/read', { seq: report.seq });
  for (const tab of await Promise.all(tabs)) assert.deepEqual(messages(tab).find((m) => m.kind === 'seen'), { kind: 'seen', seen: { me: report.seq } });

  const quiet = stream((text) => text.includes('"kind":"seen"'));
  await quiet.ready;
  await api('POST', '/api/reports/read', { seq: report.seq - 1 });
  assert.equal(messages(await quiet).some((m) => m.kind === 'seen'), false);
  assert.equal((await api('GET', '/api/board')).data.reportCount, 0);
});

test('config.json 을 손으로 고치면 다시 읽음: 맞으면 화면 줄에 config 와 기록 file.changed, 틀리면 마지막 성한 판을 두고 화면에 오류', async () => {
  const path = join(dir, 'config.json');
  const good = JSON.parse(await readFile(path, 'utf8'));
  let sse = stream((text) => text.includes('"kind":"config"'));
  await sse.ready;
  await writeFile(path, JSON.stringify({ ...good, notices: { ...good.notices, approveDone: 'off' } }, null, 2));
  assert.equal(messages(await sse).find((m) => m.kind === 'config').config.notices.approveDone, 'off');
  const event = await waitFor(async () => (await api('GET', '/api/events')).data.findLast((e) => e.type === 'file.changed' && e.data.path === 'config.json'));
  assert.deepEqual([event.ticket, event.by, event.via], [null, null, 'file']);

  sse = stream((text) => text.includes('"kind":"error"'));
  await sse.ready;
  await writeFile(path, JSON.stringify({ ...good, statuses: FIVE.slice(0, 2) }));
  assert.deepEqual(messages(await sse).find((m) => m.kind === 'error').error, { code: 'invalid_field', message: 'config.json: 상태 칸은 3~7개여야 함(지금 2개)', details: { path: 'config.json' } });
  sse = stream((text) => text.includes('"kind":"error"'));
  await sse.ready;
  await writeFile(path, '{ 깨진 설정');
  assert.equal(messages(await sse).find((m) => m.kind === 'error').error.code, 'broken_file');
  const board = (await api('GET', '/api/board')).data;
  assert.deepEqual([board.statuses, board.notices.approveDone], [FIVE, 'off']);
});

test('config.json 에 칸 · 확인 방식이 없는 옛 보드: 기본 칸 넷과 사람 승인으로 그대로 돎', async () => {
  const old = await sampleBoard();
  const { statuses, check, content, ...rest } = DEFAULT_CONFIG;
  await writeFile(join(old.dir, 'config.json'), JSON.stringify({ ...rest, notices: { cascadeDates: 'ask', shrinkOutside: 'ask', rejectReason: 'ask', evidenceForReview: 'ask' } }));
  const oldServer = await startServer({ dir: old.dir, port: 0 });
  try {
    const call = (method, path, body, headers = { 'x-openticket-via': 'browser' }) => fetch(`http://127.0.0.1:${oldServer.port}${path}`, {
      method, headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body),
    }).then((r) => r.json());
    await call('PATCH', '/api/tickets/T-11', { checks: [{ text: '새 흐름 그림', verified: true }] }, PLAN);
    const raised = await call('POST', '/api/tickets/T-11/move', { status: 'done' }, PLAN);
    assert.deepEqual([raised.data.ticket.status, raised.data.auto], ['review', undefined]);
    const board = (await call('GET', '/api/board')).data;
    assert.deepEqual([board.statuses, board.notices.approveDone, board.reportCount, board.myTurnCount], [DEFAULT_STATUSES, 'ask', 0, 5]);
    assert.ok((await call('GET', '/api/requests?to=me&state=waiting')).data.some((r) => r.id === 'T-11:review' && r.kind === 'approve'));
  } finally {
    await oldServer.close();
  }
});

// 명령: 서버 없이 파일에서 바로
const cli = (project, args, input) => spawnSync(process.execPath, [MAIN, ...args], { cwd: project, input, encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } });
// 시연 보드(init --sample)의 config 첫 줄(스킬이 이 줄로 시연 보드를 알아봄)
const SAMPLE_LINE = '시연 보드: 티켓 · 댓글 · 역할은 보여 주려고 지어낸 것';
// config 보기의 끝 여섯 줄(기본값): 언어, 먼저 묻기 넷, 깨우기 지연, 자동 점검, 파일 하나의 한도, 단계
const DEFAULT_TAIL = '언어: ko(한국어)\n먼저 묻기: cascadeDates ask · shrinkOutside ask · rejectReason ask · evidenceForReview ask\n깨우기 지연: 3000ms(wake.debounceMs)\n'
  + '자동 점검: 기록 10건마다(check.everyEdits, 0이면 끔)\n파일 하나의 한도: 1MB(content.maxBytes 1048576)\n단계: 마일스톤(milestone) › epic › feature › task\n';

test('명령 config: 보기, --approve-done, --from 으로 칸 바꾸기, 틀리면 종료 1 과 까닭. move 의 답은 자동 · 머묾 · 승인 기다림을 한 줄로', async () => {
  const project = dirname((await sampleBoard()).dir);
  assert.equal(cli(project, ['config']).stdout, `${SAMPLE_LINE}\n상태 칸: 할 일(todo, 시작 전) · 진행 중(doing, 하는 중) · 확인 필요(review, 사람 확인) · 끝남(done, 끝남)\n끝난 일의 확인: ask(사람이 승인)\n${DEFAULT_TAIL}`);
  assert.equal(cli(project, ['config', '--approve-done', 'notify']).stdout, '설정 바꿈: 확인 방식 ask → notify\n확인 필요에 있던 1장을 끝남으로, 새로 끝난 일로 알림: T-15\n');
  assert.equal(cli(project, ['config', '--from', '-'], JSON.stringify({ statuses: FIVE })).stdout,
    '설정 바꿈: 상태 칸\n상태 칸: 대기(todo, 시작 전) · 진행 중(doing, 하는 중) · 검수(check, 하는 중) · 확인 필요(review, 사람 확인) · 끝남(done, 끝남)\n');
  const file = JSON.parse(await readFile(join(project, 'openticket', 'config.json'), 'utf8'));
  assert.deepEqual([file.spec, file.statuses, file.notices.approveDone], [2, FIVE, 'notify']);
  const wrong = cli(project, ['config', '--approve-done', 'auto']);
  assert.deepEqual([wrong.status, wrong.stderr], [1, 'openticket: notices.approveDone은 ask, notify, off 가운데 하나 (invalid_field)\n']);

  assert.equal(cli(project, ['move', 'T-12', 'review', '--as', 'plan']).stdout, 'T-12 → 확인 필요. 기다리는 것: 고르기 T-12:decision, 답하기 T-12:c4\n');
  cli(project, ['check', 'T-11', '새 흐름 그림', '--as', 'plan']);
  assert.equal(cli(project, ['move', 'T-11', 'done', '--as', 'plan']).stdout, 'T-11 → 끝남(자동). 확인한 것 1건 · 그림 0장\n');
  assert.equal(cli(project, ['move', 'T-14', 'check']).stdout, 'T-14 → 검수\n');
  assert.match(cli(project, ['list', '--status', 'doing', '--level', 'task']).stdout, /^T-14 \[검수\] 약관 검토/);
  cli(project, ['config', '--approve-done', 'ask']);
  cli(project, ['check', 'T-13', '화면 시험', '--as', 'web']);
  assert.equal(cli(project, ['move', 'T-13', 'done', '--as', 'web']).stdout, 'T-13 → 확인 필요. 사람의 승인을 기다림\n');
});

test('명령 list: 거르는 값이 보드에 없으면 거절(오타가 빈 목록으로 읽히지 않게). 칸은 번호와 종류 이름(그 종류의 칸이 없으면 없는 칸), 상위는 보관한 티켓도', async () => {
  const project = dirname((await sampleBoard()).dir);
  const list = (dir, ...args) => {
    const { status, stdout, stderr } = cli(dir, ['list', ...args]);
    return [status, stdout, stderr];
  };
  const refused = (message) => [1, '', `openticket: ${message}\n`];
  assert.deepEqual(list(project, '--status', 'QA'), refused('없는 상태: QA (invalid_field)'));
  assert.deepEqual(list(project, '--owner', 'ghost'), refused('없는 참여자: ghost (invalid_field)'));
  assert.deepEqual(list(project, '--level', 'story'), refused('없는 단계: story (invalid_field)'));
  assert.deepEqual(list(project, '--parent', 'T-99'), refused('없는 티켓: T-99 (not_found)'));
  // 있는 값은 전과 같이 거름. 보관한 상위(보드 답에는 빠짐)로도 그 아래 티켓을 거름
  const ids = (...args) => cli(project, ['list', ...args]).stdout.trim().split('\n').map((line) => line.split(' ')[0]);
  assert.deepEqual(ids('--status', 'review'), ['T-15']);
  assert.deepEqual(ids('--status', 'todo', '--owner', 'web', '--level', 'task'), ['T-13']);
  cli(project, ['set', 'T-8', '--archived']);
  assert.deepEqual(ids('--parent', 'T-8'), ['T-11', 'T-14']);

  // 사람 확인 칸이 없는 보드: 종류 이름 review 는 move 처럼 없는 칸
  const fresh = await tempDir();
  await initBoard(join(fresh, 'openticket'));
  cli(fresh, ['config', '--from', '-'], JSON.stringify({ statuses: DEFAULT_STATUSES.filter((s) => s.kind !== 'review') }));
  assert.deepEqual(list(fresh, '--status', 'review'), refused('없는 상태: review (invalid_field)'));
  assert.deepEqual(list(fresh, '--status', 'doing'), [0, '(티켓 없음)\n', '']);
});

test('명령 config 의 시연 보드 줄: 시연 보드만 첫 줄에, --json 은 sample. 서버가 떠 있으면 보드 답의 sample 로 같게', async () => {
  const fresh = await tempDir();
  await initBoard(join(fresh, 'openticket'));
  assert.equal(cli(fresh, ['config']).stdout, `상태 칸: 할 일(todo, 시작 전) · 진행 중(doing, 하는 중) · 확인 필요(review, 사람 확인) · 끝남(done, 끝남)\n끝난 일의 확인: notify(자동으로 끝내고 보고)\n${DEFAULT_TAIL}`);
  assert.equal(JSON.parse(cli(fresh, ['config', '--json']).stdout).data.sample, false);

  const project = dirname((await sampleBoard()).dir);
  assert.equal(JSON.parse(cli(project, ['config', '--json']).stdout).data.sample, true);
  const fromFile = cli(project, ['config']).stdout;
  // 서버가 이 시험 안에 떠 있어 명령은 따로 돌려 기다림(spawnSync 는 서버의 답을 막음). 서버의 답(보드 답 + 설정 쪽의 답)으로도 같은 보기
  const server = await startServer({ dir: join(project, 'openticket'), port: 0 });
  try {
    const { stdout } = await promisify(execFile)(process.execPath, [MAIN, 'config'], { cwd: project, env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } });
    assert.equal(stdout.split('\n')[0], SAMPLE_LINE);
    assert.equal(stdout, fromFile);
  } finally {
    await server.close();
  }
});
