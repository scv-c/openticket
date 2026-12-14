import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listenerState } from '../src/core/events.js';
import { localStamp } from '../src/core/time.js';
import { startServer } from '../src/server/server.js';
import { loadBoard } from '../src/store/board.js';
import { markListeners, sampleBoard } from './helpers.js';

// 파일을 읽을 때의 꼴 검사(규격 Ⅳ): 꼴이 틀린 값 하나 때문에 서버가 안 뜨거나, 보드 답이 500 이 되거나, 사람의 글이 조용히 안 가거나,
// 명령이 멈추지 않음. 틀린 줄 · 칸 · 파일만 깨진 것(기본값)으로 보고 나머지는 그대로
const MAIN = fileURLToPath(new URL('../src/cli/main.js', import.meta.url));
const PLAN = { 'x-openticket-via': 'cli', 'x-openticket-session': 'S-plan', 'x-openticket-as': 'plan' };
const cli = (dir, ...args) => spawnSync(process.execPath, [MAIN, ...args, '--board', dir], { encoding: 'utf8', timeout: 15_000, env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } });
const quiet = async (task) => {
  const lines = [];
  const print = console.error;
  console.error = (...args) => lines.push(args.join(' '));
  try {
    return { result: await task(), lines };
  } finally {
    console.error = print;
  }
};
const editConfig = (dir, change) => {
  const config = JSON.parse(readFileSync(join(dir, 'config.json'), 'utf8'));
  change(config);
  writeFileSync(join(dir, 'config.json'), JSON.stringify(config));
};

// 듣기를 건 뒤 사람이 화면에서 댓글을 달면 그 대화가 받는지. 서버를 띄우고 닫는 것까지
async function personReaches(dir) {
  const { result: server } = await quiet(() => startServer({ dir, port: 0 }));
  try {
    const base = `http://127.0.0.1:${server.port}`;
    // 쌓여 있던 것은 먼저 받아 둠
    await fetch(`${base}/api/wait`, { headers: PLAN, signal: AbortSignal.timeout(500) }).then((res) => res.text()).catch(() => null);
    const got = new Promise((resolve) => {
      const req = http.get(`${base}/api/wait`, { headers: PLAN }, (res) => {
        let text = '';
        res.on('data', (chunk) => (text += chunk)).on('end', () => resolve(text));
      });
      setTimeout(() => (req.destroy(), resolve('(끊음)')), 5000);
    });
    await new Promise((resolve) => setTimeout(resolve, 150));
    const answer = await (await fetch(`${base}/api/tickets/T-12/comments`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-openticket-via': 'browser' }, body: JSON.stringify({ text: '사람의 물음', intent: 'ask', to: ['plan'] }),
    })).json();
    return { answer, text: await got, server, board: (await (await fetch(`${base}/api/board`)).json()).data };
  } finally {
    await server.close();
  }
}

test('기록 줄: null 줄 · 글 seq · 아주 큰 seq · 목록이 아닌 for · data 없는 점검 줄은 깨진 줄로 빼고, 서버는 뜨고 사람의 글은 감', async () => {
  const { dir } = await sampleBoard();
  const line = (fields) => JSON.stringify({ at: '2026-12-01T09:00:00+09:00', type: 'ticket.updated', ticket: 'T-12', by: 'plan', via: 'cli', session: null, to: null, wake: 'none', data: { fields: ['title'] }, ...fields });
  writeFileSync(join(dir, 'events.jsonl'), [
    line({ seq: 1 }), 'null', line({ seq: 'x' }), line({ seq: 9007199254740993 }), line({ seq: 2, for: 'plan', by: 'me', wake: 'now' }),
    JSON.stringify({ seq: 3, at: '2026-12-01T09:00:00+09:00', type: 'board.checked', ticket: null, by: null, via: 'server', to: null, wake: 'none' }), '',
  ].join('\n'));
  const state = await loadBoard(dir);
  assert.deepEqual([state.events.map((e) => e.seq), state.brokenEvents.map((b) => b.line)], [[1], [2, 3, 4, 5, 6]]);
  const { answer, text } = await personReaches(dir);
  assert.equal(answer.data.n, 5);
  assert.match(text, /^openticket #\d+ comment\.added T-12 me@browser :: 나 → 기획자: "사람의 물음"/m);
  // 새 기록은 마지막 성한 번호 다음부터(뜰 때의 점검 한 줄, 댓글 한 줄), 점검은 깨진 줄을 짚음
  const written = readFileSync(join(dir, 'events.jsonl'), 'utf8').trim().split('\n').slice(-2).map((l) => JSON.parse(l));
  assert.deepEqual(written.map((e) => [e.seq, e.type]), [[2, 'board.checked'], [3, 'comment.added']]);
  const doctor = cli(dir, 'doctor');
  assert.match(doctor.stdout, /^- events\.jsonl: 2째 줄: 객체가 아님 \[broken_file\]$/m);
  assert.match(doctor.stdout, /^- events\.jsonl: 3째 줄: seq 는 앞 줄보다 큰 정수\(2\^31 미만\) \[broken_file\]$/m);
  assert.match(doctor.stdout, /^- events\.jsonl: 5째 줄: for 칸의 꼴이 틀림 \[broken_file\]$/m);
  assert.match(doctor.stdout, /^- events\.jsonl: 6째 줄: data 칸의 꼴이 틀림 \[broken_file\]$/m);
});

test('설정: 틀린 칸(배열이 아닌 levels, 아주 큰 wake.debounceMs, 모르는 확인 방식, 음수 점검 주기)은 기본값으로 읽고 서버는 뜸. 그동안 설정은 쓰지 않음', async () => {
  const { dir } = await sampleBoard();
  editConfig(dir, (config) => {
    config.levels = 5;
    config.wake = { debounceMs: 2147483647 };
    config.notices.approveDone = 'x';
    config.check = { everyEdits: -1 };
  });
  const { result: server, lines } = await quiet(() => startServer({ dir, port: 0 }));
  try {
    assert.deepEqual(lines.filter((l) => l.startsWith('config.json: ')).map((l) => l.split(' 칸을 ')[0]),
      ['config.json: levels', 'config.json: notices', 'config.json: check', 'config.json: wake']);
    const { config } = server.state;
    assert.deepEqual([config.levels.length, config.wake.debounceMs, config.notices.approveDone, config.check.everyEdits], [4, 3000, 'ask', 10]);
    const base = `http://127.0.0.1:${server.port}`;
    assert.equal((await fetch(`${base}/api/board`)).status, 200);
    const refused = await (await fetch(`${base}/api/config`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ notices: { approveDone: 'notify' } }) })).json();
    assert.deepEqual([refused.error.code, refused.error.message.startsWith('config.json 의 levels 칸이 틀려 설정을 쓰지 않음')], ['invalid_field', true]);
    assert.equal(JSON.parse(readFileSync(join(dir, 'config.json'), 'utf8')).levels, 5);
  } finally {
    await server.close();
  }
  assert.match(cli(dir, 'doctor').stdout, /^- config\.json: wake 칸을 기본값으로 읽음: wake\.debounceMs는 0~60000 의 정수\(밀리초\)여야 함 \[invalid_field\]$/m);
});

test('run/: 배열이 아닌 듣는 대화 · null 이 든 목록 · 앞날의 적는 중 대화, 아주 큰 받은 데가 있어도 서버는 뜨고 사람의 글이 기다리는 대화에 감', async () => {
  for (const listeners of [{}, [null, 5], [{ session: 'ghost', as: 'plan', mode: 'once', state: 'writing', since: '2099-01-01T00:00:00+09:00' }]]) {
    const { dir } = await sampleBoard();
    // 줄 꼴인 목록은 이 컴퓨터의 서버가 쓴 것처럼 표시를 붙임(표시 없는 줄은 읽을 때 버려짐)
    writeFileSync(join(dir, 'run', 'listeners.json'), JSON.stringify(listeners[0]?.session ? await markListeners(dir, listeners) : listeners));
    writeFileSync(join(dir, 'run', 'received.json'), '{"plan":1e308}');
    const { text, board } = await personReaches(dir);
    assert.match(text, /^openticket #1 comment\.added T-12 me@browser :: 나 → 기획자: "사람의 물음"/m, JSON.stringify(listeners));
    assert.equal(board.listeners.some((l) => l.session === 'ghost' && l.state !== 'resting'), false);
  }
  // since 가 날짜로 읽히지 않는 줄(바꾸다 오류가 나는 객체, 글, 13월)은 그 줄만 버리고 뜸.
  // 남는 줄의 since 는 지금에서 셈함(서버는 7일 넘게 안 건 대화를 뺌)
  const { dir } = await sampleBoard();
  const odd = [{ toString: 1, valueOf: 1 }, 'x', '2026-13-45T00:00:00+09:00', 5].map((since, i) => ({ session: `S-${i}`, as: 'plan', mode: 'once', state: 'resting', since }));
  const hourAgo = localStamp(new Date(Date.now() - 3_600_000));
  writeFileSync(join(dir, 'run', 'listeners.json'), JSON.stringify(await markListeners(dir, [...odd, { session: 'S-ok', as: 'plan', mode: 'once', state: 'resting', since: hourAgo }])));
  const { result: server } = await quiet(() => startServer({ dir, port: 0 }));
  try {
    assert.deepEqual(server.state.listeners.map((l) => l.session), ['S-ok']);
  } finally {
    await server.close();
  }
  assert.equal(listenerState({ state: 'writing', since: '2099-01-01T00:00:00+09:00' }, '2026-12-03T11:00:00+09:00'), 'resting');
  assert.equal(listenerState({ state: 'writing', since: '2026-12-03T10:58:00+09:00' }, '2026-12-03T11:00:00+09:00'), 'writing');
});

test('역할의 색: 꼴이 틀리거나 64자를 넘으면 그 칸만 빼고 읽음(역할 줄은 그대로)', async () => {
  const { dir } = await sampleBoard();
  editConfig(dir, (config) => {
    config.people = config.people.map((p) => (p.id === 'plan' ? { ...p, color: 'a'.repeat(40_000) } : p.id === 'web' ? { ...p, color: 'red; x' } : p));
  });
  const { config, configProblems } = await loadBoard(dir);
  assert.deepEqual([configProblems, config.people.find((p) => p.id === 'plan').color, config.people.find((p) => p.id === 'web').color], [[], undefined, undefined]);
  assert.match(cli(dir, 'people').stdout, /^기획자\(plan\) 자리 2 · 대화 없음$/m);
});

test('티켓: 상위가 자기 자신이면 깨진 파일, 두 장이 서로를 상위로 두어도 보드 답 · 티켓 답 · 목록이 뜸', async () => {
  const { dir } = await sampleBoard();
  const ticket = (id, parent) => `---\nid: ${id}\nlevel: task\ntitle: 고리 ${id}\nstatus: todo\nowner: plan\nparent: ${parent}\norder: 9\ncreatedAt: 2026-12-01T09:00:00+09:00\ncreatedBy: me\n---\n`;
  writeFileSync(join(dir, 'tickets', 'T-30.md'), ticket('T-30', 'T-30'));
  writeFileSync(join(dir, 'tickets', 'T-31.md'), ticket('T-31', 'T-32'));
  writeFileSync(join(dir, 'tickets', 'T-32.md'), ticket('T-32', 'T-31'));
  const state = await loadBoard(dir);
  assert.equal(state.broken['T-30'].message, 'tickets/T-30.md: 상위가 자기 자신');
  const { result: server } = await quiet(() => startServer({ dir, port: 0 }));
  try {
    const base = `http://127.0.0.1:${server.port}`;
    assert.deepEqual([(await fetch(`${base}/api/board`)).status, (await fetch(`${base}/api/tickets/T-31`)).status], [200, 200]);
  } finally {
    await server.close();
  }
  for (const args of [['list'], ['show', 'T-32'], ['draw', 'gantt', '--format', 'text'], ['draw', 'board', '--format', 'text']]) assert.equal(cli(dir, ...args).status, 0, args.join(' '));
});

test('날짜: 달력에 없는 날과 1970~2200년 밖의 해는 깨진 파일(읽을 때와 고칠 때 같은 잣대)', async () => {
  const { dir } = await sampleBoard();
  const path = join(dir, 'tickets', 'T-13.md');
  const original = readFileSync(path, 'utf8');
  for (const day of ['2026-13-45', '2026-02-30', '0001-01-01', '9999-12-31', '1969-12-31', '2201-01-01']) {
    writeFileSync(path, original.replace('start: 2026-12-06', `start: ${day}`));
    assert.match((await loadBoard(dir)).broken['T-13']?.message ?? '', /start 는 YYYY-MM-DD 날짜\(1970~2200년\)/, day);
  }
  writeFileSync(path, original);
  assert.match(cli(dir, 'set', 'T-13', '--start', '2201-01-01').stderr, /시작은 YYYY-MM-DD 날짜\(1970~2200년\)나 null \(invalid_field\)/);
  assert.equal(cli(dir, 'set', 'T-13', '--start', '2026-12-07').status, 0);
});

test('보통 파일이 아닌 티켓 · 기록 · 잠금 파일(이름 붙은 파이프)에서 명령이 멈추지 않음', async () => {
  const { dir } = await sampleBoard();
  const fifo = (path) => assert.equal(spawnSync('mkfifo', [path]).status, 0);
  rmSync(join(dir, 'tickets', 'T-13.md'));
  fifo(join(dir, 'tickets', 'T-13.md'));
  fifo(join(dir, 'run', 'write.lock'));
  const list = cli(dir, 'list');
  assert.deepEqual([list.status, /^T-12 /m.test(list.stdout), /^T-13 /m.test(list.stdout)], [0, true, false]);
  assert.equal(cli(dir, 'new', 'task', '파이프 옆의 새 일').status, 0);
  assert.match(cli(dir, 'doctor').stdout, /tickets\/T-13\.md: 보통 파일이 아니라 읽지 않음: tickets\/T-13\.md \[broken_file\]/);
  rmSync(join(dir, 'events.jsonl'));
  fifo(join(dir, 'events.jsonl'));
  const broken = cli(dir, 'list');
  assert.deepEqual([broken.status, broken.stderr.trim()], [1, 'openticket: 보통 파일이 아니라 읽지 않음: events.jsonl (broken_file)']);
});

test('tickets/ 폴더가 없는 보드(빈 폴더는 git 이 안 실음): 읽는 명령은 티켓 없이, 쓰는 명령은 폴더를 만들고 씀, 서버도 뜸', async () => {
  const { dir } = await sampleBoard();
  rmSync(join(dir, 'tickets'), { recursive: true });
  rmSync(join(dir, 'images'), { recursive: true });
  const listed = cli(dir, 'list');
  assert.deepEqual([listed.status, listed.stderr], [0, '']);
  const made = cli(dir, 'new', 'task', '빈 보드의 첫 일');
  assert.deepEqual([made.status, made.stderr], [0, ''], made.stderr);
  assert.match(cli(dir, 'list').stdout, /빈 보드의 첫 일/);
  rmSync(join(dir, 'tickets'), { recursive: true });
  await quiet(async () => {
    const server = await startServer({ dir, port: 0 });
    await server.close();
  });
});
