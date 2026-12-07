import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { execFile, execFileSync } from 'node:child_process';
import { appendFileSync, cpSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localStamp } from '../src/core/time.js';
import { deliveryGate } from '../src/server/deliver.js';
import { startServer } from '../src/server/server.js';
import { DEFAULT_LOCAL, initBoard, loadBoard, writeRun } from '../src/store/board.js';
import { markListeners, tempDir, writeListeners } from './helpers.js';

// 역할의 대화를 잇는 배선(규격 Ⅳ-5 · Ⅴ-3): 명령으로 쓴 AI 역할의 대화를 듣는 대화 목록에 쉬는 중으로 적고,
// 보내는 JSON 의 roles[].session 과 llm 명령의 환경 변수 OPENTICKET_SESSION 으로 그 번호를 넘김(받는 쪽이 있으면 잇고 없을 때만 새로 엶)
const AT = '2026-12-05T09:00:00+09:00';
const ticket = (id, owner) => `---\nid: ${id}\nlevel: task\ntitle: ${id} 일\nstatus: todo\nowner: ${owner}\norder: 1\ncreatedAt: ${AT}\ncreatedBy: me\n---\n`;

// 보드 하나: 나 + AI(ai), 담당 ai 인 T-1 과 담당 me 인 T-2. lang 을 주면 그 언어의 보드
async function board(lang = null) {
  const dir = join(await tempDir(), 'openticket');
  await initBoard(dir, lang);
  writeFileSync(join(dir, 'tickets', 'T-1.md'), ticket('T-1', 'ai'));
  writeFileSync(join(dir, 'tickets', 'T-2.md'), ticket('T-2', 'me'));
  return dir;
}

// 받는 쪽 흉내: api 는 받은 몸통을 모으고(/broken 은 받고 나서 500), llm 은 명령이 본 환경 변수 둘과 표준 입력의 봉투를 파일에 한 줄씩
const received = [];
const api = http.createServer((req, res) => {
  let body = '';
  req.on('data', (chunk) => (body += chunk)).on('end', () => {
    received.push(JSON.parse(body));
    res.writeHead(req.url === '/broken' ? 500 : 204).end();
  });
});
await new Promise((resolve) => api.listen(0, '127.0.0.1', resolve));
test.after(() => new Promise((resolve) => api.close(resolve)));
const apiUrl = `http://127.0.0.1:${api.address().port}/inbox`;
const fake = join(await tempDir(), 'fake-llm.mjs');
writeFileSync(fake, [
  "import { appendFileSync } from 'node:fs';",
  "let text = '';",
  'process.stdin.on(\'data\', (chunk) => (text += chunk)).on(\'end\', () => appendFileSync(process.argv[2], JSON.stringify({',
  '  OPENTICKET_SESSION: process.env.OPENTICKET_SESSION ?? null, CLAUDE_CODE_SESSION_ID: process.env.CLAUDE_CODE_SESSION_ID ?? null, envelope: JSON.parse(text),',
  "}) + '\\n'));",
  '',
].join('\n'));

async function serve(dir, local) {
  writeFileSync(join(dir, 'config.local.json'), JSON.stringify({ ...DEFAULT_LOCAL, ...local }));
  const server = await startServer({ dir, port: 0, allowDelivery: true });
  const base = `http://127.0.0.1:${server.port}`;
  const call = async (method, path, body, headers = {}) => (await fetch(base + path, {
    method, headers: { 'content-type': 'application/json', 'x-openticket-via': 'browser', ...headers }, body: body && JSON.stringify(body),
  })).json();
  return { server, base, call, listeners: async () => (await call('GET', '/api/board')).data.listeners };
}
// 명령의 머리글(대화 번호 · 참여자)
const cli = (session, as) => ({ 'x-openticket-via': 'cli', ...(session && { 'x-openticket-session': session }), ...(as && { 'x-openticket-as': as }) });
const until = async (check) => {
  for (let i = 0; i < 200; i++) {
    const value = await check();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return assert.fail('기다려도 오지 않음');
};
// api 로 새로 온 봉투 하나(앞서 받은 수 다음)
const nextSent = (count) => until(() => received[count]);

const MAIN = fileURLToPath(new URL('../src/cli/main.js', import.meta.url));
const HOOK = fileURLToPath(new URL('../src/cli/hook.js', import.meta.url));
// 이 시험 프로세스 안에 서버가 떠 있어 명령은 기다리지 않고 따로 돌림. 대화 번호의 환경 변수 둘과 보내기 표시는 비우고 시작
const run = (file, args, env, input = '') => new Promise((resolve) => {
  const child = execFile(process.execPath, [file, ...args], { encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '', OPENTICKET_SESSION: '', OPENTICKET_DELIVERY: '', ...env } },
    (error, stdout, stderr) => resolve({ status: error?.code ?? 0, stdout, stderr }));
  child.stdin.end(input);
});

test('쓰기로 안 대화: 명령으로 쓴 AI 역할의 대화를 쉬는 중으로 적음(mode 없음), 다시 쓰면 since 만 올림. 듣는 중 · 다른 역할로 든 대화 · 사람 · 꼴이 틀린 번호는 그대로', async () => {
  const dir = await board();
  const { server, base, call, listeners } = await serve(dir, {});
  let waiting = Promise.resolve();
  try {
    assert.equal((await call('POST', '/api/people', { action: 'add', id: 'design', name: '디자인' })).ok, true);
    assert.equal((await call('POST', '/api/tickets/T-1/comments', { text: '봤어요', intent: 'note' }, cli('S-writer', 'ai'))).ok, true);
    const [writer] = await listeners();
    assert.deepEqual([writer.session, writer.as, writer.state, 'mode' in writer], ['S-writer', 'ai', 'resting', false]);
    // 같은 대화가 같은 역할로 다시 쓰면 줄은 하나 그대로, since 만 지금으로
    const hourAgo = localStamp(new Date(Date.now() - 3_600_000));
    server.state.listeners[0] = { ...server.state.listeners[0], since: hourAgo };
    assert.equal((await call('POST', '/api/tickets/T-1/comments', { text: '또 봤어요', intent: 'note' }, cli('S-writer', 'ai'))).ok, true);
    const again = await listeners();
    assert.deepEqual([again.length, again[0].session, Date.parse(again[0].since) > Date.parse(hourAgo)], [1, 'S-writer', true]);

    // 듣는 중인 대화가 쓰면 듣는 중 그대로
    waiting = new Promise((resolve) => http.get(`${base}/api/wait`, { headers: cli('S-listen', 'ai') }, (res) => res.resume().on('end', resolve)));
    await until(async () => (await listeners()).some((l) => l.session === 'S-listen' && l.state === 'listening'));
    assert.equal((await call('POST', '/api/tickets/T-1/comments', { text: '듣다가 씀', intent: 'note' }, cli('S-listen', 'ai'))).ok, true);
    assert.equal((await listeners()).find((l) => l.session === 'S-listen').state, 'listening');
    // 다른 역할로 든 대화는 그 역할 그대로
    assert.equal((await call('POST', '/api/tickets/T-1/comments', { text: '디자인으로', intent: 'note' }, cli('S-design', 'design'))).ok, true);
    assert.equal((await call('POST', '/api/tickets/T-1/comments', { text: 'AI 로', intent: 'note' }, cli('S-design', 'ai'))).ok, true);
    assert.equal((await listeners()).find((l) => l.session === 'S-design').as, 'design');
    // 사람(화면 · 번호 없는 명령)과 꼴이 틀린 번호는 안 적음
    const before = (await listeners()).length;
    await call('POST', '/api/tickets/T-1/comments', { text: '사람', intent: 'note' });
    await call('POST', '/api/tickets/T-1/comments', { text: '번호 없음', intent: 'note' }, cli(null, 'ai'));
    await call('POST', '/api/tickets/T-1/comments', { text: '틀린 꼴', intent: 'note' }, cli('bad session', 'ai'));
    assert.equal((await listeners()).length, before);
  } finally {
    await server.close();
    await waiting;
  }
});

test('보내는 JSON 의 roles[].session: 그 역할의 쉬는 대화 가운데 가장 늦은 것, 없으면 맡은 역할의 것. 대화 없음 · 적는 중 10분 넘음 · 꼴이 틀린 번호는 칸 없음. 받을 역할이 없는 일은 첫 AI', async () => {
  const dir = await board();
  const { server, call } = await serve(dir, { defaultMode: 'api', apiUrl });
  const move = async (id, status) => {
    const count = received.length;
    assert.equal((await call('POST', `/api/tickets/${id}/move`, { status })).ok, true);
    return nextSent(count);
  };
  try {
    // 대화 없음: 칸 없음
    assert.deepEqual((await move('T-1', 'doing')).roles, [{ id: 'ai', name: 'AI' }]);
    // 쓰기로 안 대화 둘: 가장 늦게 쓴 것
    for (const session of ['S-old', 'S-new']) await call('POST', '/api/tickets/T-1/comments', { text: session, intent: 'note' }, cli(session, 'ai'));
    assert.deepEqual((await move('T-1', 'todo')).roles, [{ id: 'ai', name: 'AI', session: 'S-new' }]);
    // 받을 역할이 없는 일(담당 me 카드): 받을 역할 · roles 는 첫 AI
    const mine = await move('T-2', 'doing');
    assert.deepEqual([mine.to, mine.for, mine.roles], ['api', ['ai'], [{ id: 'ai', name: 'AI', session: 'S-new' }]]);
    // 맡기기: 디자인을 AI 가 맡고 디자인에는 대화가 없으면 맡은 역할(ai)의 쉬는 대화
    await call('POST', '/api/people', { action: 'add', id: 'design', name: '디자인', host: 'ai' });
    const made = await (async () => {
      const count = received.length;
      assert.equal((await call('POST', '/api/tickets', { level: 'task', title: '디자인 일', owner: 'design' })).ok, true);
      return nextSent(count);
    })();
    assert.deepEqual([made.for, made.roles], [['design'], [{ id: 'design', name: '디자인', session: 'S-new' }]]);
    // 적는 중으로 10분이 넘은 대화(쉬는 중으로 셈하나 아직 일하는 중일 수 있음) · 꼴이 틀린 번호는 안 실음
    const old = localStamp(new Date(Date.now() - 11 * 60_000));
    server.state.listeners = [{ session: 'S-busy', as: 'ai', mode: 'once', state: 'writing', since: old }, { session: 'bad session', as: 'ai', state: 'resting', since: old }];
    assert.deepEqual((await move('T-1', 'doing')).roles, [{ id: 'ai', name: 'AI' }]);
    // 기록 파일의 봉투에는 roles 가 없음
    const logged = (await readFile(join(dir, 'events.jsonl'), 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
    assert.equal(logged.some((e) => 'roles' in e), false);
  } finally {
    await server.close();
  }
});

test('llm 명령의 환경: OPENTICKET_SESSION 에 첫 받을 역할의 대화 번호(없으면 안 실음), 서버를 띄운 대화의 CLAUDE_CODE_SESSION_ID 는 물려주지 않음', async () => {
  const dir = await board();
  const got = join(await tempDir(), 'llm-got.jsonl');
  const saved = { CLAUDE_CODE_SESSION_ID: process.env.CLAUDE_CODE_SESSION_ID, OPENTICKET_SESSION: process.env.OPENTICKET_SESSION };
  Object.assign(process.env, { CLAUDE_CODE_SESSION_ID: 'X-starter', OPENTICKET_SESSION: 'Y-inherited' });
  const { server, call } = await serve(dir, { defaultMode: 'llm', llmCommand: `"${process.execPath}" "${fake}" "${got}"` });
  const lines = async () => (await readFile(got, 'utf8').catch(() => '')).trim().split('\n').filter(Boolean).map((line) => JSON.parse(line));
  try {
    await call('POST', '/api/tickets/T-1/move', { status: 'doing' });
    const [first] = await until(async () => ((await lines()).length === 1 ? lines() : null));
    assert.deepEqual([first.OPENTICKET_SESSION, first.CLAUDE_CODE_SESSION_ID, first.envelope.roles], [null, null, [{ id: 'ai', name: 'AI' }]]);
    await call('POST', '/api/tickets/T-1/comments', { text: '이 대화가 씀', intent: 'note' }, cli('S-bot', 'ai'));
    await call('POST', '/api/tickets/T-1/move', { status: 'todo' });
    const [, second] = await until(async () => ((await lines()).length === 2 ? lines() : null));
    assert.deepEqual([second.OPENTICKET_SESSION, second.CLAUDE_CODE_SESSION_ID, second.envelope.roles[0].session], ['S-bot', null, 'S-bot']);
  } finally {
    await server.close();
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('받은 폴더의 run/(이 컴퓨터의 표시가 없음): 듣는 대화 목록을 비워 남의 대화 번호가 봉투에 안 실림', async () => {
  const mine = await board();
  const first = await serve(mine, {});
  try {
    await first.call('POST', '/api/tickets/T-1/comments', { text: '남의 대화', intent: 'note' }, cli('S-foreign', 'ai'));
    assert.equal((await first.listeners())[0]?.session, 'S-foreign');
  } finally {
    await first.server.close();
  }

  const copy = join(await tempDir(), 'openticket');
  cpSync(mine, copy, { recursive: true });
  const { server, call, listeners } = await serve(copy, { defaultMode: 'api', apiUrl });
  try {
    assert.deepEqual(await listeners(), []);
    const count = received.length;
    await call('POST', '/api/tickets/T-1/move', { status: 'doing' });
    assert.deepEqual((await nextSent(count)).roles, [{ id: 'ai', name: 'AI' }]);
  } finally {
    await server.close();
  }
});

test('쓰기로만 안 대화가 처음 들을 때도 역할 줄을 먼저 받음(쓰기로 안 줄은 그 역할로 들은 적으로 치지 않음)', async () => {
  const dir = await board();
  const { server, base, call } = await serve(dir, {});
  try {
    assert.equal((await call('POST', '/api/people', { action: 'about', id: 'ai', about: '화면을 그림' })).ok, true);
    assert.equal((await call('POST', '/api/tickets/T-1/comments', { text: '씀', intent: 'note' }, cli('S-w', 'ai'))).ok, true);
    const text = await new Promise((resolve) => http.get(`${base}/api/wait`, { headers: cli('S-w', 'ai') }, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk)).on('end', () => resolve(body));
    }));
    assert.deepEqual(text.trim().split('\n'), ['openticket role: AI(ai) · 하는 일: 화면을 그림', 'openticket wait: 0건 · 역할 안내 · 다시 걸기: openticket wait']);
  } finally {
    await server.close();
  }
});

test('명령이 읽는 대화 번호: CLAUDE_CODE_SESSION_ID 가 없으면 OPENTICKET_SESSION(꼴이 틀리면 번호 없음). 훅 글도 같게 그 대화가 듣기를 건 역할로 읽음', async () => {
  const dir = await board();
  const { server, base, call, listeners } = await serve(dir, {});
  try {
    assert.equal((await call('POST', '/api/people', { action: 'about', id: 'ai', about: '화면을 그림' })).ok, true);
    const comment = (env) => run(MAIN, ['comment', 'T-1', '봤어요', '--note', '--as', 'ai', '--board', dir], env);
    for (const env of [{ OPENTICKET_SESSION: 'S-bot' }, { OPENTICKET_SESSION: 'bad session;rm' }, { CLAUDE_CODE_SESSION_ID: 'S-claude', OPENTICKET_SESSION: 'S-other' }]) {
      assert.equal((await comment(env)).status, 0, JSON.stringify(env));
    }
    assert.deepEqual((await listeners()).map((l) => [l.session, l.as, l.state]), [['S-bot', 'ai', 'resting'], ['S-claude', 'ai', 'resting']]);
    // 훅 글: 훅 입력에 번호가 없어도 OPENTICKET_SESSION 의 대화가 듣기를 건 역할로(역할 줄이 붙음). 꼴이 틀린 번호면 역할 없음.
    // 서버는 듣는 대화 목록 파일에 듣기를 건 줄을 적은 뒤에 기다리기의 답을 맺음: 답이 오자마자 훅을 돌려도 그 역할로
    await new Promise((resolve) => http.get(`${base}/api/wait`, { headers: cli('S-bot', 'ai') }, (res) => res.resume().on('end', resolve)));
    const hook = async (env) => (await run(HOOK, [], { CLAUDE_PROJECT_DIR: dirname(dir), ...env }, '{}')).stdout;
    assert.match(await hook({ OPENTICKET_SESSION: 'S-bot' }), /^역할: AI\(ai\) · 하는 일: 화면을 그림$/m);
    assert.doesNotMatch(await hook({ OPENTICKET_SESSION: 'bad session' }), /^역할:/m);
  } finally {
    await server.close();
  }
});

// 한 번 대기의 답은 그 대화의 줄을 듣는 대화 목록 파일에 적은 뒤에 맺음(규격 Ⅳ-5): 답을 받자마자 파일을 읽는 훅 · 명령도 그 역할로 읽음
test('한 번 대기의 답은 듣는 대화 목록 파일에 그 대화의 줄을 적은 뒤에: 걸자마자 깨운 답(처음 듣는 대화) · 처음 걸 때 역할 줄만 찍는 답', async () => {
  const dir = await board();
  const { server, base, call } = await serve(dir, {});
  // 기다리기 하나를 끝까지 받고, 답이 끝난 그때 파일에서 읽은 그 대화의 줄 [역할, mode, state]
  const waited = async (session, query = '') => {
    const text = await new Promise((resolve) => http.get(`${base}/api/wait${query}`, { headers: cli(session, 'ai') }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => (body += chunk)).on('end', () => resolve(body));
    }));
    const line = (await loadBoard(dir)).listeners.find((l) => l.session === session);
    return [text, line ? [line.as, line.mode, line.state] : null];
  };
  try {
    assert.equal((await call('POST', '/api/people', { action: 'about', id: 'ai', about: '화면을 그림' })).ok, true);
    // 이미 와 있는 물음으로 걸자마자 깨움(--json 이라 역할 줄 없이 봉투만)
    assert.equal((await call('POST', '/api/tickets/T-1/comments', { text: '확인해 주세요', intent: 'ask', to: ['ai'] })).ok, true);
    const seq = (await call('GET', '/api/board')).data.lastSeq;
    const [envelopes, now] = await waited('S-now', `?json=1&since=${seq - 1}`);
    assert.deepEqual([envelopes.trim().split('\n').map((line) => JSON.parse(line).seq), now], [[seq], ['ai', 'once', 'writing']]);
    // 처음 걸면 역할 줄과 맺는 줄만 찍고 끝남
    const [text, first] = await waited('S-first');
    assert.deepEqual([text.split('\n')[0], first], ['openticket role: AI(ai) · 하는 일: 화면을 그림', ['ai', 'once', 'writing']]);
  } finally {
    await server.close();
  }
});

// 서버가 뜰 때(규격 Ⅳ-5): 지난 서버에서 듣던 대화만 쉬는 중으로. 적는 중이던 대화는 그대로라 10분이 넘어도 봉투에 안 실림(아직 일하는 중일 수 있음)
test('서버를 다시 띄워도 적는 중이던 대화는 적는 중 그대로라 봉투에 안 실림. 듣던 대화는 쉬는 중으로 실림', async () => {
  const dir = await board();
  const ago = (minutes) => localStamp(new Date(Date.now() - minutes * 60_000));
  await writeListeners(dir, [
    { session: 'S-heard', as: 'ai', mode: 'watch', state: 'listening', since: ago(30) },
    { session: 'S-busy', as: 'ai', mode: 'once', state: 'writing', since: ago(11) },
  ]);
  const { server, call } = await serve(dir, { defaultMode: 'api', apiUrl });
  try {
    assert.deepEqual(server.state.listeners.map((l) => [l.session, l.state]), [['S-heard', 'resting'], ['S-busy', 'writing']]);
    const count = received.length;
    await call('POST', '/api/tickets/T-1/move', { status: 'doing' });
    assert.equal((await nextSent(count)).roles[0].session, 'S-heard');
  } finally {
    await server.close();
  }
});

// 이을 대화가 사라졌을 때(규격 Ⅴ-3): 대화 번호를 실은 봉투의 보내기가 실패하면 그 번호는 다음 봉투부터 안 실음(받는 쪽이 새 대화를 열게)
test('대화 번호를 실은 봉투가 실패하면 그 번호는 다음 봉투부터 안 실음(서버 · 서버 없이). 그 대화가 다시 쓰면 다시 실림', async () => {
  const dir = await board();
  const broken = apiUrl.replace('/inbox', '/broken');
  const { server, call, listeners } = await serve(dir, { defaultMode: 'api', apiUrl: broken });
  const move = async (status) => {
    const count = received.length;
    assert.equal((await call('POST', '/api/tickets/T-1/move', { status })).ok, true);
    return nextSent(count);
  };
  const failures = async () => (await call('GET', '/api/events')).data.filter((e) => e.type === 'delivery.failed').length;
  try {
    assert.equal((await call('POST', '/api/tickets/T-1/comments', { text: '씀', intent: 'note' }, cli('S-gone', 'ai'))).ok, true);
    assert.equal((await move('doing')).roles[0].session, 'S-gone');
    await until(async () => (await failures()) === 1);
    assert.deepEqual(await listeners(), []);
    assert.equal((await move('todo')).roles[0].session, undefined);
    await until(async () => (await failures()) === 2);
    // 그 대화가 다시 쓰면 다시 실림
    assert.equal((await call('POST', '/api/tickets/T-1/comments', { text: '다시', intent: 'note' }, cli('S-gone', 'ai'))).ok, true);
    assert.equal((await move('doing')).roles[0].session, 'S-gone');
    await until(async () => (await failures()) === 3);
  } finally {
    await server.close();
  }
  // 서버 없이 친 명령(보내기 허락)도 실패한 봉투에 실은 번호를 목록 파일에서 뺌
  await writeListeners(dir, [{ session: 'S-cli', as: 'ai', state: 'resting', since: localStamp(new Date()) }]);
  const count = received.length;
  const moved = await run(MAIN, ['move', 'T-1', 'todo', '--board', dir], { OPENTICKET_ALLOW_DELIVERY: '1' });
  assert.equal(moved.status, 0, moved.stderr);
  assert.equal((await nextSent(count)).roles[0].session, 'S-cli');
  assert.deepEqual(JSON.parse(await readFile(join(dir, 'run', 'listeners.json'), 'utf8')), []);
});

// 실패한 보내기에서 빼는 번호(규격 Ⅴ-3): llm 은 명령에 넘긴 첫 받을 역할의 번호(OPENTICKET_SESSION)만, api 는 봉투에 실은 번호 모두
test('받을 역할이 둘인 봉투의 보내기가 실패하면: llm 은 명령에 넘긴 첫 역할의 번호만 빼고(둘째 역할의 쉬는 줄은 남음), api 는 실은 번호를 모두 뺌', async () => {
  const dir = await board();
  const { server, call, listeners } = await serve(dir, { defaultMode: 'llm', llmCommand: `"${process.execPath}" -e "process.exit(3)"` });
  const failures = async () => (await call('GET', '/api/events')).data.filter((e) => e.type === 'delivery.failed').length;
  const resting = async () => (await listeners()).map((l) => l.session).toSorted();
  const ask = async (text) => assert.equal((await call('POST', '/api/tickets/T-1/comments', { text, intent: 'ask', to: ['ai', 'design'] })).ok, true);
  const write = async () => {
    for (const [session, as] of [['S-ai', 'ai'], ['S-design', 'design']]) {
      assert.equal((await call('POST', '/api/tickets/T-1/comments', { text: session, intent: 'note' }, cli(session, as))).ok, true);
    }
  };
  try {
    assert.equal((await call('POST', '/api/people', { action: 'add', id: 'design', name: '디자인' })).ok, true);
    await write();
    assert.deepEqual(await resting(), ['S-ai', 'S-design']);
    await ask('둘에게 물음');
    await until(async () => (await failures()) === 1);
    assert.deepEqual(await resting(), ['S-design']);
    // api: 봉투에 실은 번호 모두가 그 주소로 나가 모두 뺌
    Object.assign(server.state.local, { defaultMode: 'api', apiUrl: apiUrl.replace('/inbox', '/broken') });
    await write();
    const count = received.length;
    await ask('다시 둘에게');
    assert.deepEqual((await nextSent(count)).roles.map((r) => r.session), ['S-ai', 'S-design']);
    await until(async () => (await failures()) === 2);
    assert.deepEqual(await resting(), []);
  } finally {
    await server.close();
  }
});

// 쓰기로만 안 대화(mode 없는 줄, 규격 Ⅳ-5)는 보내기의 재료로만: 참여자 · 훅 글의 역할은 듣기를 건 대화에만
test('쓰기로만 안 대화는 보내기의 재료로만: --as 없이 쓰거나 기다리면 bad_request, 훅 글에 역할 줄 없음. 듣기를 건 뒤로는 그 역할로', async () => {
  const dir = await board();
  const { server, base, call } = await serve(dir, {});
  const hook = async () => (await run(HOOK, [], { CLAUDE_PROJECT_DIR: dirname(dir), OPENTICKET_SESSION: 'S-w' }, '{}')).stdout;
  try {
    assert.equal((await call('POST', '/api/people', { action: 'about', id: 'ai', about: '화면을 그림' })).ok, true);
    assert.equal((await call('POST', '/api/tickets/T-1/comments', { text: '씀', intent: 'note' }, cli('S-w', 'ai'))).ok, true);
    assert.equal((await call('POST', '/api/tickets/T-1/comments', { text: '번호만', intent: 'note' }, cli('S-w'))).error?.code, 'bad_request');
    assert.equal((await call('GET', '/api/wait', undefined, cli('S-w'))).error?.code, 'bad_request');
    assert.match((await run(MAIN, ['comment', 'T-1', '명령', '--note', '--board', dir], { OPENTICKET_SESSION: 'S-w' })).stderr, /참여자를 모름.*\(bad_request\)/);
    assert.doesNotMatch(await hook(), /^역할:/m);
    // 듣기를 건 뒤로는 그 역할로(처음 들으면 역할 줄만 찍고 끝남). 서버는 듣는 대화 목록 파일에 듣기를 건 줄을 적은 뒤에 답을 맺음
    await new Promise((resolve) => http.get(`${base}/api/wait`, { headers: cli('S-w', 'ai') }, (res) => res.resume().on('end', resolve)));
    assert.equal((await call('POST', '/api/tickets/T-1/comments', { text: '이제 됨', intent: 'note' }, cli('S-w'))).ok, true);
    assert.equal((await call('GET', '/api/events')).data.findLast((e) => e.type === 'comment.added').by, 'ai');
    assert.match(await hook(), /^역할: AI\(ai\) · 하는 일: 화면을 그림$/m);
  } finally {
    await server.close();
  }
});

// 듣는 대화 목록의 줄 표시(규격 Ⅳ-5): 이 컴퓨터의 서버가 쓴 줄(표시가 맞는 줄)만 믿음. since 가 앞날인 줄은 이을 대화로 안 뽑음
test('듣는 대화 목록은 표시가 맞는 줄만: 파일만 바뀐 줄은 봉투 · --as 없는 쓰기 · 훅 글의 역할 어디에도 안 쓰임. since 가 앞날인 줄은 이을 대화로 안 뽑음', async () => {
  const dir = await board();
  const first = await serve(dir, {});
  try {
    assert.equal((await first.call('POST', '/api/people', { action: 'about', id: 'ai', about: '화면을 그림' })).ok, true);
  } finally {
    await first.server.close();
  }
  const ago = (minutes) => localStamp(new Date(Date.now() - minutes * 60_000));
  const line = (session, since) => ({ session, as: 'ai', mode: 'once', state: 'resting', since });
  // 이 컴퓨터의 서버가 쓴 줄 둘(하나는 since 가 앞날) + 파일만 바뀐 줄 하나(표시 없음, 가장 늦게 쉼)
  await writeRun(dir, 'listeners', [...await markListeners(dir, [line('S-real', ago(60)), line('S-future', '2099-01-01T00:00:00+09:00')]), line('S-planted', ago(1))]);
  const hook = async (session) => (await run(HOOK, [], { CLAUDE_PROJECT_DIR: dirname(dir), OPENTICKET_SESSION: session }, '{}')).stdout;
  assert.doesNotMatch(await hook('S-planted'), /^역할:/m);
  assert.match(await hook('S-real'), /^역할: AI\(ai\) · 하는 일: 화면을 그림$/m);
  const direct = await run(MAIN, ['comment', 'T-1', '서버 없이', '--note', '--board', dir], { OPENTICKET_SESSION: 'S-planted' });
  assert.match(direct.stderr, /참여자를 모름.*\(bad_request\)/);

  const { server, call, listeners } = await serve(dir, { defaultMode: 'api', apiUrl });
  try {
    assert.equal((await call('POST', '/api/tickets/T-1/comments', { text: '번호만', intent: 'note' }, cli('S-planted'))).error?.code, 'bad_request');
    assert.deepEqual((await listeners()).map((l) => l.session), ['S-real', 'S-future']);
    const count = received.length;
    await call('POST', '/api/tickets/T-1/move', { status: 'doing' });
    assert.equal((await nextSent(count)).roles[0].session, 'S-real');
    // 서버가 다시 쓴 줄에는 모두 표시
    const saved = JSON.parse(await readFile(join(dir, 'run', 'listeners.json'), 'utf8'));
    assert.deepEqual(saved.map((l) => [l.session, typeof l.mark]), [['S-real', 'string'], ['S-future', 'string']]);
  } finally {
    await server.close();
  }
});

// 듣는 대화 목록의 쓴 차례(규격 Ⅳ-5): 목록을 쓸 때마다 올리는 차례를 들어온 길에도 적고, 읽을 때는 마지막 차례로 맺은 줄만 믿음
test('되돌려 놓은 옛 목록은 안 믿음: 이 컴퓨터가 예전에 쓴 목록 파일을 그대로 되돌려 놓아도(들어온 길에 옛 차례 줄을 덧붙여도) 버림. 같은 줄 두 번은 한 번만', async () => {
  const dir = await board();
  const path = join(dir, 'run', 'listeners.json');
  const origin = join(dir, 'run', 'origin.jsonl');
  const sessions = async () => (await loadBoard(dir)).listeners.map((l) => [l.session, l.as]);
  // 예전 목록: 대화 S-flip 이 나(me)로 들음(이 컴퓨터가 쓴 것)
  await writeListeners(dir, [{ session: 'S-flip', as: 'me', mode: 'once', state: 'resting', since: localStamp(new Date()) }]);
  const old = await readFile(path, 'utf8');
  const oldTurns = (await readFile(origin, 'utf8')).split('\n').filter((line) => line.includes('"listeners"'));
  // 같은 대화가 AI 로 다시 듦(처음 들으면 역할 줄만 찍고 끝남): 서버가 목록을 다시 씀
  const first = await serve(dir, {});
  try {
    assert.equal((await first.call('POST', '/api/people', { action: 'about', id: 'ai', about: '화면을 그림' })).ok, true);
    await new Promise((resolve) => http.get(`${first.base}/api/wait`, { headers: cli('S-flip', 'ai') }, (res) => res.resume().on('end', resolve)));
  } finally {
    await first.server.close();
  }
  assert.deepEqual(await sessions(), [['S-flip', 'ai']]);
  // 지금 목록의 줄을 두 번 적으면 한 번만
  const current = JSON.parse(await readFile(path, 'utf8'));
  writeFileSync(path, JSON.stringify([...current, ...current]));
  assert.deepEqual(await sessions(), [['S-flip', 'ai']]);
  // 옛 목록을 그대로 되돌려 놓음(git 으로 바뀌어 들어옴 등): 버림. 들어온 길에 그때의 차례 줄을 다시 덧붙여도 같음
  writeFileSync(path, old);
  assert.deepEqual(await sessions(), []);
  appendFileSync(origin, oldTurns.map((line) => `${line}\n`).join(''));
  assert.deepEqual(await sessions(), []);
  // 다시 띄워도 그 대화가 --as 없이 쓴 글은 사람(me)으로 적히지 않음
  const { server, call } = await serve(dir, {});
  try {
    assert.equal((await call('POST', '/api/tickets/T-1/comments', { text: '--as 없이', intent: 'note' }, cli('S-flip'))).error?.code, 'bad_request');
  } finally {
    await server.close();
  }
});

// git 이 따라가는 run/(규격 Ⅳ-5): 서버가 뜰 때 · 서버 없이 쓰는 명령은 읽은 듣는 대화 목록을 믿지 않고 한 줄로 알림. 따라가지 않으면 지금 그대로
test('run/ 을 git 이 따라가면 서버가 뜰 때 · 서버 없이 쓰는 명령은 듣는 대화 목록을 믿지 않음(봉투 · --as 없는 쓰기 · 뜬 뒤의 훅 글). 한 줄로 알림', async () => {
  const dir = await board();
  const project = dirname(dir);
  const ENV = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
  const git = (...args) => execFileSync('git', args, { cwd: project, env: ENV });
  const NOTICE = 'openticket: git 이 따라가는 run/ 이라(pull 로 예전 파일이 되돌아올 수 있음) 듣는 대화 목록을 믿지 않고 빈 것으로 읽음. '
    + 'git rm -r --cached 로 빼고 .gitignore 에 run/ 줄을 두세요 · 자세히: openticket doctor';
  const noticed = (lines) => lines.filter((line) => line === NOTICE).length;
  const first = await serve(dir, {});
  try {
    assert.equal((await first.call('POST', '/api/people', { action: 'about', id: 'ai', about: '화면을 그림' })).ok, true);
  } finally {
    await first.server.close();
  }
  // 이 컴퓨터가 쓴 목록: 대화 S-me 는 나(me)로, S-ai 는 ai 로 들음
  const since = localStamp(new Date());
  const plant = () => writeListeners(dir, [{ session: 'S-me', as: 'me', mode: 'once', state: 'resting', since }, { session: 'S-ai', as: 'ai', mode: 'once', state: 'resting', since }]);
  await plant();
  const write = (text) => run(MAIN, ['comment', 'T-1', text, '--note', '--board', dir], { OPENTICKET_SESSION: 'S-me' });
  const hook = async () => (await run(HOOK, [], { CLAUDE_PROJECT_DIR: project, OPENTICKET_SESSION: 'S-ai' }, '{}')).stdout;
  const lastBy = async () => JSON.parse((await readFile(join(dir, 'events.jsonl'), 'utf8')).trim().split('\n').at(-1)).by;
  assert.match(await hook(), /^역할: AI\(ai\) · 하는 일: 화면을 그림$/m);

  // 저장소여도 run/ 을 따라가지 않으면(보드 폴더의 .gitignore) 지금 그대로: --as 없이 쓴 글은 그 대화가 든 역할로
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-q', '-m', 'board');
  const kept = await write('따라가지 않음');
  assert.deepEqual([kept.status, kept.stderr], [0, '']);
  assert.equal(await lastBy(), 'me');

  // run/ 의 두 파일을 억지로 따라가게 함. 서버: 뜰 때 한 줄, 목록은 빈 것으로(봉투에 대화 번호 없음, --as 없는 쓰기는 참여자 모름)
  git('add', '-f', 'openticket/run/listeners.json', 'openticket/run/origin.jsonl');
  git('commit', '-q', '-m', 'run');
  const said = [];
  const print = console.error;
  console.error = (line) => said.push(String(line));
  const { server, call, listeners } = await serve(dir, { defaultMode: 'api', apiUrl }).finally(() => (console.error = print));
  try {
    assert.equal(noticed(said), 1);
    assert.deepEqual(await listeners(), []);
    assert.equal((await call('POST', '/api/tickets/T-1/comments', { text: '--as 없이', intent: 'note' }, cli('S-me'))).error?.code, 'bad_request');
    const count = received.length;
    await call('POST', '/api/tickets/T-1/move', { status: 'doing' });
    assert.deepEqual((await nextSent(count)).roles, [{ id: 'ai', name: 'AI', about: '화면을 그림' }]);
  } finally {
    await server.close();
  }
  // 뜰 때 빈 목록으로 다시 써서 훅 글도 역할 줄 없음
  assert.doesNotMatch(await hook(), /^역할:/m);

  // 목록이 다시 그 모양이어도(훅 글은 git 을 부르지 않아 그대로 읽음) 서버 없이 쓰는 명령은 믿지 않음(참여자를 모름) + 한 줄, 빈 목록으로 다시 씀
  await plant();
  assert.match(await hook(), /^역할: AI\(ai\) · 하는 일: 화면을 그림$/m);
  const direct = await write('따라감');
  assert.equal(direct.status, 2);
  assert.equal(noticed(direct.stderr.split('\n')), 1);
  assert.match(direct.stderr, /참여자를 모름.*\(bad_request\)/);
  assert.doesNotMatch(await hook(), /^역할:/m);
});

// 못 믿는 대화 번호(규격 Ⅴ-2): 환경 변수 둘 가운데 하나라도 꼴이 틀리면, 또는 보내기 명령이 띄운 명령(OPENTICKET_DELIVERY=1)이 번호가 없으면
// 사람(me)으로 치지 않고 참여자 모름(--as 가 있어야 씀)
test('못 믿는 대화 번호: 하나라도 꼴이 틀린 번호 · 번호 없는 보내기 명령은 --as 없이 못 씀(서버 · 서버 없이), 읽어도 사람의 가리키기 그대로. --as 를 붙이면 번호 없이 씀', async () => {
  const dir = await board();
  const { server, call, listeners } = await serve(dir, {});
  const comment = (env, ...more) => run(MAIN, ['comment', 'T-1', '봤어요', '--note', '--board', dir, ...more], env);
  const untrusted = [
    { CLAUDE_CODE_SESSION_ID: 'bad session' }, { OPENTICKET_SESSION: '-x' },
    // CLAUDE_CODE_SESSION_ID 가 틀리면 OPENTICKET_SESSION 이 맞아도 못 믿음(그 반대도)
    { CLAUDE_CODE_SESSION_ID: 'bad session', OPENTICKET_SESSION: 'S-ok' }, { CLAUDE_CODE_SESSION_ID: 'S-ok', OPENTICKET_SESSION: 'bad session' },
    { OPENTICKET_DELIVERY: '1' },
  ];
  try {
    // 사람(번호 없는 명령)이 T-2 를 봄
    assert.equal((await run(MAIN, ['show', 'T-2', '--board', dir], {})).status, 0);
    for (const env of untrusted) {
      assert.match((await comment(env)).stderr, /참여자를 모름.*\(bad_request\)/, JSON.stringify(env));
      assert.equal((await run(MAIN, ['show', 'T-1', '--board', dir], env)).status, 0);
      assert.equal((await call('GET', '/api/pointer')).data.me.ticket, 'T-2', JSON.stringify(env));
      assert.equal((await comment(env, '--as', 'ai')).status, 0, JSON.stringify(env));
    }
    // --as 로 쓴 글은 그 역할로, 번호 없이(쓰기로 안 대화로도 안 적음)
    const written = (await call('GET', '/api/events')).data.filter((e) => e.type === 'comment.added');
    assert.deepEqual(written.map((e) => [e.by, e.session]), untrusted.map(() => ['ai', null]));
    assert.deepEqual(await listeners(), []);
  } finally {
    await server.close();
  }
  for (const env of untrusted) assert.match((await comment(env)).stderr, /참여자를 모름.*\(bad_request\)/, `서버 없이 ${JSON.stringify(env)}`);
});

// 못 믿는 번호로 막힐 때의 글(규격 Ⅴ-2): 번호를 믿는데 참여자를 모를 때의 글과 따로, 까닭(꼴이 틀린 번호 · 보내기 명령 아래)과 --as(사람이면 --as me).
// 서버의 글은 이 시험 프로세스의 언어를 바꾸므로 영어 보드를 먼저 돌려 한국어로 끝냄
test('못 믿는 번호 · 보내기 명령 아래의 명령이 --as 없이 쓰면 그 까닭과 --as me 를 알림(서버 · 서버 없이, 영어 · 한국어). 번호를 믿는데 참여자를 모를 때는 그 글 그대로', async () => {
  for (const [lang, said, known] of [
    ['en', /under a delivery command \(OPENTICKET_DELIVERY=1\).*--as me.*\(bad_request\)/, /Unknown participant for this session: add --as \(bad_request\)/],
    [null, /보내기 명령 아래\(OPENTICKET_DELIVERY=1\).*사람이면 --as me.*\(bad_request\)/, /세션 번호는 있는데 참여자를 모름: --as ?를 붙여 주세요 \(bad_request\)/],
  ]) {
    const dir = await board(lang);
    const comment = (env) => run(MAIN, ['comment', 'T-1', '봤어요', '--note', '--board', dir], env);
    const check = async (where) => {
      for (const env of [{ OPENTICKET_DELIVERY: '1' }, { CLAUDE_CODE_SESSION_ID: 'bad session' }, { OPENTICKET_SESSION: '-x' }]) {
        const { stderr } = await comment(env);
        assert.match(stderr, said, `${where} ${lang} ${JSON.stringify(env)}`);
        assert.doesNotMatch(stderr, known, `${where} ${lang} ${JSON.stringify(env)}`);
      }
      assert.match((await comment({ OPENTICKET_SESSION: 'S-known' })).stderr, known, `${where} ${lang}`);
    };
    await check('서버 없이');
    const { server } = await serve(dir, {});
    try {
      await check('서버');
    } finally {
      await server.close();
    }
  }
});

// 보내기로 뜬 봇 흉내: 봉투를 받으면 --as 없이 댓글을 달아 보고 그 결과(와 OPENTICKET_DELIVERY)를 파일에 한 줄. 세 번째부터는 달지 않음(고리가 돌아도 시험이 끝나게)
const bot = join(await tempDir(), 'fake-bot.mjs');
writeFileSync(bot, [
  "import { appendFileSync, readFileSync } from 'node:fs';",
  "import { spawnSync } from 'node:child_process';",
  'const [main, dir, out] = process.argv.slice(2);',
  "const seen = () => { try { return readFileSync(out, 'utf8').split('\\n').filter(Boolean).length; } catch { return 0; } };",
  "process.stdin.resume().on('end', () => {",
  "  const result = seen() < 2 ? spawnSync(process.execPath, [main, 'comment', 'T-1', '봇의 답', '--note', '--board', dir], { encoding: 'utf8' }) : { status: null, stderr: '' };",
  "  appendFileSync(out, JSON.stringify({ delivery: process.env.OPENTICKET_DELIVERY ?? null, status: result.status, stderr: result.stderr }) + '\\n');",
  '});',
  '',
].join('\n'));

test('보내기 명령이 띄운 봇이 --as 없이 쓰면 거절: 사람의 글로 적혀 보내기를 다시 부르지 않음(llm 명령의 환경에 OPENTICKET_DELIVERY=1)', async () => {
  const dir = await board();
  const got = join(await tempDir(), 'bot-got.jsonl');
  const { server, call } = await serve(dir, { defaultMode: 'llm', llmCommand: `"${process.execPath}" "${bot}" "${MAIN}" "${dir}" "${got}"` });
  try {
    assert.equal((await call('POST', '/api/tickets/T-1/comments', { text: '봐 주세요', intent: 'ask', to: ['ai'] })).ok, true);
    const [answer] = await until(async () => {
      const lines = (await readFile(got, 'utf8').catch(() => '')).trim().split('\n').filter(Boolean);
      return lines.length && lines.map((line) => JSON.parse(line));
    });
    assert.equal(answer.delivery, '1');
    assert.match(answer.stderr, /참여자를 모름.*\(bad_request\)/);
    // 봇의 글은 안 적힘: 댓글은 사람의 것 하나
    assert.deepEqual((await call('GET', '/api/events')).data.filter((e) => e.type === 'comment.added').map((e) => e.by), ['me']);
  } finally {
    await server.close();
  }
});

// 보내지 않을 일(규격 Ⅴ-3): 깨움 등급 none 은 llm · api 로 안 보냄. config.local.json 의 deliverWake 가 now 면 바로 깨우는 일만 보냄(다른 값은 all)
test('보내지 않을 일: 칸 안 순서 바꿈(깨움 none)은 llm · api 로 안 보내고 그 역할 몫으로(to null). deliverWake now 면 바로 깨우는 일만, 틀린 값은 all', async () => {
  const dir = await board();
  const { server, call } = await serve(dir, { defaultMode: 'api', apiUrl });
  const logged = async () => (await call('GET', '/api/events')).data;
  // 이 시험에서 받은 봉투의 차례 번호(앞 시험의 보드와 번호가 겹치지 않게 이 시험 몫만)
  const start = received.length;
  const sentSeqs = () => received.slice(start).map((e) => e.seq);
  try {
    // 칸 안 순서: 기록에는 to null · 받을 역할 ai(그 역할의 대화가 다음에 깰 때 맥락으로), 보내지 않음. 바로 뒤의 댓글은 보냄
    const before = received.length;
    assert.equal((await call('POST', '/api/tickets/T-1/move', { status: 'todo', order: 5 })).ok, true);
    assert.equal((await call('POST', '/api/tickets/T-1/comments', { text: '봐 주세요', intent: 'ask', to: ['ai'] })).ok, true);
    const comment = await nextSent(before);
    const reordered = (await logged()).find((e) => e.type === 'ticket.reordered');
    assert.deepEqual([reordered.to, reordered.for, reordered.wake, comment.type], [null, ['ai'], 'none', 'comment.added']);
    assert.equal(sentSeqs().includes(reordered.seq), false);
    // deliverWake now: 옮기기(손짓)는 보내지 않고 받을 역할 몫으로, 댓글(바로 깨움)은 보냄
    server.state.local.deliverWake = 'now';
    const next = received.length;
    assert.equal((await call('POST', '/api/tickets/T-1/move', { status: 'doing' })).ok, true);
    assert.equal((await call('POST', '/api/tickets/T-1/comments', { text: '또 봐 주세요', intent: 'ask', to: ['ai'] })).ok, true);
    assert.equal((await nextSent(next)).type, 'comment.added');
    const moved = (await logged()).findLast((e) => e.type === 'ticket.moved');
    assert.deepEqual([moved.to, moved.for, moved.wake, sentSeqs().includes(moved.seq)], [null, ['ai'], 'debounce', false]);
    // 틀린 값은 all: 옮기기도 보냄
    server.state.local.deliverWake = 'sometimes';
    const third = received.length;
    assert.equal((await call('POST', '/api/tickets/T-1/move', { status: 'todo' })).ok, true);
    assert.equal((await nextSent(third)).type, 'ticket.moved');
  } finally {
    await server.close();
  }
  // 뜰 때의 보내기 알림 줄: now · 틀린 값이면 같은 줄 끝에 그 말(all · 없음이면 지금 줄 그대로)
  const notice = (deliverWake) => deliveryGate({ ...DEFAULT_LOCAL, defaultMode: 'llm', llmCommand: 'cat', ...(deliverWake && { deliverWake }) }, true).notice;
  assert.equal(notice(), 'openticket: config.local.json 의 보내기를 씀(llm: "cat")');
  assert.equal(notice('all'), notice());
  assert.equal(notice('now'), 'openticket: config.local.json 의 보내기를 씀(llm: "cat") · 바로 깨우는 일(댓글 · 고르기 · 승인 · 반려)만 보냄(deliverWake now)');
  assert.equal(notice('sometimes'), 'openticket: config.local.json 의 보내기를 씀(llm: "cat") · deliverWake 는 all · now 가운데 하나라 sometimes 는 all 로 읽음');
});
