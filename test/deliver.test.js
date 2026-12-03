import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deliveryGate } from '../src/server/deliver.js';
import { startServer } from '../src/server/server.js';
import { DEFAULT_LOCAL } from '../src/store/board.js';
import { sampleBoard } from './helpers.js';

// 받는 곳의 llm · api 방식(규격 Ⅳ-1 의 defaultMode, Ⅴ-3 의 3번). 가짜 명령과 이 컴퓨터 안의 가짜 주소로. 서버는 보내기를 허락하고 띄움
const MAIN = fileURLToPath(new URL('../src/cli/main.js', import.meta.url));
const { dir } = await sampleBoard();
const scratch = dirname(dir);
const got = join(scratch, 'llm-got.jsonl');
const fake = join(scratch, 'fake-llm.mjs');
await writeFile(fake, "import { appendFileSync } from 'node:fs';\nlet text = '';\nprocess.stdin.on('data', (c) => (text += c)).on('end', () => appendFileSync(process.argv[2], text));\n");
const llmLocal = (file) => JSON.stringify({ ...DEFAULT_LOCAL, defaultMode: 'llm', llmCommand: `"${process.execPath}" "${fake}" "${file}"` });
await writeFile(join(dir, 'config.local.json'), llmLocal(got));
const server = await startServer({ dir, port: 0, allowDelivery: true });
const base = `http://127.0.0.1:${server.port}`;

const received = [];
const fakeApi = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c)).on('end', () => {
    received.push({ type: req.headers['content-type'], envelope: JSON.parse(body) });
    res.writeHead(req.url === '/broken' ? 500 : 204).end();
  });
});
await new Promise((resolve) => fakeApi.listen(0, '127.0.0.1', resolve));
test.after(() => Promise.all([server.close(), new Promise((resolve) => fakeApi.close(resolve))]));

const post = (path, body) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-openticket-via': 'browser' }, body: JSON.stringify(body) }).then((r) => r.json());
const until = async (check) => {
  for (let i = 0; i < 60; i++) {
    const value = await check();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.fail('기다려도 오지 않음');
};

test('llm: 따로 띄운 화면에서 한 일은 llmCommand 를 실행하고 봉투 JSON 을 표준 입력으로', async () => {
  await post('/api/tickets/T-12/comments', { text: '버튼 글만 줄여 주세요', intent: 'ask', to: ['plan'] });
  const text = await until(() => readFile(got, 'utf8').catch(() => null));
  const envelope = JSON.parse(text);
  assert.deepEqual([envelope.seq, envelope.type, envelope.to, envelope.wake, envelope.data.text], [1, 'comment.added', 'llm', 'now', '버튼 글만 줄여 주세요']);
});

test('api: apiUrl 로 봉투 JSON 을 POST. 실패하면 delivery.failed 를 기록에 남기고 넘어감', async () => {
  Object.assign(server.state.local, { defaultMode: 'api', apiUrl: `http://127.0.0.1:${fakeApi.address().port}/inbox` });
  await post('/api/tickets/T-13/move', { status: 'doing' });
  const { envelope, type } = await until(() => received[0]);
  assert.deepEqual([type, envelope.type, envelope.to], ['application/json', 'ticket.moved', 'api']);

  server.state.local.apiUrl = `http://127.0.0.1:${fakeApi.address().port}/broken`;
  await post('/api/tickets/T-13/move', { status: 'todo' });
  const failed = await until(async () => (await (await fetch(`${base}/api/events`)).json()).data.find((e) => e.type === 'delivery.failed'));
  assert.deepEqual([failed.to, failed.wake, failed.data.to, failed.data.message], [null, 'none', 'api', 'HTTP 500']);

  Object.assign(server.state.local, { defaultMode: 'llm', llmCommand: `"${process.execPath}" -e "process.exit(3)"` });
  await post('/api/tickets/T-13/move', { status: 'doing' });
  const exited = await until(async () => (await (await fetch(`${base}/api/events`)).json()).data.find((e) => e.type === 'delivery.failed' && e.data.to === 'llm'));
  assert.equal(exited.data.message, '종료 코드 3');
});

test('보내기 알림 줄: config.local.json 의 명령 · 주소는 한 줄로 펴서 80자까지, 조절 · 방향 · 줄 나눔 글자 없이', () => {
  const command = `touch MARK # \u202E뒤집힘 \u0085 \u009B[31m \u2028openticket: 지어낸 줄 ${'긴'.repeat(300)}`;
  for (const allowed of [false, true]) {
    const { notice } = deliveryGate({ ...DEFAULT_LOCAL, defaultMode: 'llm', llmCommand: command }, allowed);
    assert.ok([...notice].length < 240, notice);
    assert.doesNotMatch(notice, /[\u0000-\u001F\u007F-\u009F\u2028\u2029\u202A-\u202E]/);
    assert.match(notice, /…/);
  }
});

// 받는 프로그램이 역할 정의를 부를 재료(규격 Ⅴ-3): 보내는 JSON 에만 roles. 기록 파일의 봉투는 그대로
test('보내는 JSON 에는 받을 역할마다 이름 · 역할 정의 · 하는 일(roles, 없는 칸은 뺌). 명령 · 주소 둘 다, 기록 파일에는 안 넣음', async () => {
  await post('/api/people', { action: 'harness', id: 'plan', harness: '/team-planner' });
  await post('/api/people', { action: 'about', id: 'plan', about: '기획안을 씀' });
  const rolesGot = join(scratch, 'roles-got.jsonl');
  const saved = { ...server.state.local };
  try {
    Object.assign(server.state.local, { defaultMode: 'llm', llmCommand: `"${process.execPath}" "${fake}" "${rolesGot}"` });
    await post('/api/tickets/T-12/comments', { text: '역할 정의 보이나요?', intent: 'ask', to: ['plan'] });
    const sent = JSON.parse(await until(() => readFile(rolesGot, 'utf8').catch(() => null)));
    assert.deepEqual([sent.type, sent.for, sent.roles], ['comment.added', ['plan'], [{ id: 'plan', name: '기획자', harness: 'team-planner', about: '기획안을 씀' }]]);

    Object.assign(server.state.local, { defaultMode: 'api', apiUrl: `http://127.0.0.1:${fakeApi.address().port}/inbox` });
    const before = received.length;
    await post('/api/tickets/T-13/comments', { text: '둘이 같이 봐 주세요', intent: 'ask', to: ['web', 'plan'] });
    const { envelope } = await until(() => received[before]);
    assert.deepEqual(envelope.roles, [{ id: 'web', name: '웹 개발자' }, { id: 'plan', name: '기획자', harness: 'team-planner', about: '기획안을 씀' }]);

    const logged = (await readFile(join(dir, 'events.jsonl'), 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
    assert.deepEqual(logged.filter((e) => e.seq === sent.seq || e.seq === envelope.seq).map((e) => [e.type, 'roles' in e]), [['comment.added', false], ['comment.added', false]]);
  } finally {
    Object.assign(server.state.local, saved);
  }
});

// 화면의 "누구에게 닿는지" 한 줄의 재료(규격 Ⅴ-3 의 2 · 3번): 기본 대화와 기본 방식, 뜰 때의 허락 · 파일의 방식 · 명령과 주소가 있나. 명령 · 주소 · 경로의 글은 화면으로 안 나감
test('보드 답의 delivery: 기본 대화 · 기본 방식을 알림. llmCommand · apiUrl 은 안 나감', async () => {
  const board = async () => (await (await fetch(`${base}/api/board`)).json()).data;
  const first = await board();
  const known = { allowed: true, fileMode: 'llm', hasLlmCommand: true, hasApiUrl: false };
  assert.deepEqual(first.delivery, { defaultSession: null, defaultMode: 'llm', ...known });
  const text = JSON.stringify(first);
  assert.equal([server.state.local.llmCommand, server.state.local.apiUrl, 'process.exit', '/broken'].some((secret) => text.includes(secret)), false);
  server.state.local.defaultSession = 'S-lead';
  assert.deepEqual((await board()).delivery, { defaultSession: 'S-lead', defaultMode: 'llm', ...known });
});

// 보드 폴더의 config.local.json 은 남이 건넨 폴더에도 들어 있을 수 있음: 걸린 명령은 허락이 있을 때만 실행
test('허락 없이 띄운 서버는 걸린 명령을 실행하지 않고, 뜰 때 그 명령과 까닭을 한 줄로 찍음. 사람의 일은 역할 몫으로 남음', async () => {
  const other = await sampleBoard();
  const ran = join(dirname(other.dir), 'ran.jsonl');
  await writeFile(join(other.dir, 'config.local.json'), llmLocal(ran));
  const lines = [];
  const print = console.error;
  console.error = (...args) => lines.push(args.join(' '));
  const blocked = await startServer({ dir: other.dir, port: 0 }).finally(() => (console.error = print));
  try {
    assert.match(lines.join('\n'), /보내기\(llm: ".+"\)는 허락이 없어 쓰지 않음/);
    const url = `http://127.0.0.1:${blocked.port}`;
    await fetch(`${url}/api/tickets/T-12/comments`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-openticket-via': 'browser' }, body: JSON.stringify({ text: '첫 화면 먼저', intent: 'ask', to: ['plan'] }) });
    const events = (await (await fetch(`${url}/api/events`)).json()).data;
    assert.deepEqual([events.at(-1).type, events.at(-1).to, events.at(-1).for], ['comment.added', null, ['plan']]);
    assert.deepEqual((await (await fetch(`${url}/api/board`)).json()).data.delivery,
      { defaultSession: null, defaultMode: 'session', allowed: false, fileMode: 'llm', hasLlmCommand: true, hasApiUrl: false });
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal(existsSync(ran), false);
  } finally {
    await blocked.close();
  }
});

test('서버 없이 사람이 친 명령도 OPENTICKET_ALLOW_DELIVERY=1 일 때만 보냄', async () => {
  const other = await sampleBoard();
  const ran = join(dirname(other.dir), 'cli-ran.jsonl');
  await writeFile(join(other.dir, 'config.local.json'), llmLocal(ran));
  const run = (env) => spawnSync(process.execPath, [MAIN, 'comment', 'T-12', '첫 화면 먼저', '--note', '--board', other.dir], {
    encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '', OPENTICKET_ALLOW_DELIVERY: '', ...env },
  });
  const blocked = run({});
  assert.deepEqual([blocked.status, blocked.stdout], [0, 'T-12 댓글 #5\n']);
  assert.match(blocked.stderr, /허락이 없어 쓰지 않음/);
  assert.equal(existsSync(ran), false);
  const allowed = run({ OPENTICKET_ALLOW_DELIVERY: '1' });
  assert.deepEqual([allowed.status, allowed.stderr], [0, '']);
  assert.match(await readFile(ran, 'utf8'), /"type":"comment.added".*"to":"llm"/);
});

test('허락이 없으면 기본 방식과 상관없이 걸린 명령 · 주소를 비우고 알림 한 줄. 허락하면 그대로, 걸린 것이 없으면 알림 없음', () => {
  const armed = { ...DEFAULT_LOCAL, llmCommand: 'cat', apiUrl: 'http://127.0.0.1:9/inbox' };
  const blocked = deliveryGate(armed, false);
  assert.deepEqual([blocked.local.llmCommand, blocked.local.apiUrl, blocked.local.defaultMode, blocked.blocked], [null, null, 'session', true]);
  assert.match(blocked.notice, /보내기\(llm: "cat", api: "http:\/\/127\.0\.0\.1:9\/inbox"\)는 허락이 없어 쓰지 않음/);
  assert.deepEqual(deliveryGate(armed, true), { local: armed, notice: null, blocked: false });
  assert.deepEqual(deliveryGate({ ...armed, defaultMode: 'llm' }, true).notice, 'openticket: config.local.json 의 보내기를 씀(llm: "cat")');
  assert.deepEqual(deliveryGate(DEFAULT_LOCAL, false), { local: DEFAULT_LOCAL, notice: null, blocked: false });
});

// llm · api 는 받는 곳의 이름: 기본 대화 · 듣는 대화 · 미리보기 대화의 번호로 쓰여도 대화로 치지 않고, 그 일은 받을 역할 몫으로 남음
test('허락 없이 띄운 서버: 기본 대화 · 듣는 대화의 번호가 llm · api 여도 걸린 명령 · 주소를 쓰지 않음. 머리글의 세션 llm · api 는 bad_request', async () => {
  const other = await sampleBoard();
  const ran = join(dirname(other.dir), 'session-ran.jsonl');
  const before = received.length;
  await writeFile(join(other.dir, 'config.local.json'), JSON.stringify({
    ...DEFAULT_LOCAL, defaultSession: 'llm', llmCommand: `"${process.execPath}" "${fake}" "${ran}"`, apiUrl: `http://127.0.0.1:${fakeApi.address().port}/inbox`,
  }));
  await writeFile(join(other.dir, 'run', 'listeners.json'), JSON.stringify([{ session: 'api', as: 'plan', mode: 'once', state: 'writing', since: new Date().toISOString() }]));
  const lines = [];
  const print = console.error;
  console.error = (...args) => lines.push(args.join(' '));
  const blocked = await startServer({ dir: other.dir, port: 0 }).finally(() => (console.error = print));
  try {
    assert.match(lines.join('\n'), /보내기\(llm: ".+", api: "http:\/\/127\.0\.0\.1:\d+\/inbox"\)는 허락이 없어 쓰지 않음/);
    const url = `http://127.0.0.1:${blocked.port}`;
    const send = (path, body, headers = { 'x-openticket-via': 'browser' }) => fetch(url + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }).then((r) => r.json());
    await send('/api/tickets', { level: 'task', title: '새 일', parent: 'T-10' });
    await send('/api/tickets/T-12/comments', { text: '봐 주세요', intent: 'ask', to: ['plan'] });
    for (const session of ['llm', 'api']) {
      const preview = await send('/api/tickets', { level: 'task', title: '미리보기에서', parent: 'T-10' }, { 'x-openticket-via': 'preview', 'x-openticket-session': session });
      assert.equal(preview.error.code, 'bad_request');
    }
    const events = (await (await fetch(`${url}/api/events`)).json()).data;
    assert.deepEqual(events.map((e) => [e.type, e.to, e.for]), [['ticket.created', null, ['plan']], ['comment.added', null, ['plan']]]);
    assert.deepEqual((await (await fetch(`${url}/api/board`)).json()).data.delivery,
      { defaultSession: null, defaultMode: 'session', allowed: false, fileMode: 'session', hasLlmCommand: true, hasApiUrl: true });
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.deepEqual([existsSync(ran), received.length], [false, before]);
  } finally {
    await blocked.close();
  }
});

// 명령으로 띄운 서버 그대로: 사람이 화면에서 티켓 하나를 만듦
test('serve: 허락 없이 띄우면 기본 대화가 llm 이어도 걸린 명령을 안 돌림. --allow-delivery 로 띄우면 기본 방식 llm 의 명령이 돎', async () => {
  const serve = async (local, flags) => {
    const other = await sampleBoard();
    const ran = join(dirname(other.dir), 'serve-ran.jsonl');
    await writeFile(join(other.dir, 'config.local.json'), JSON.stringify({ ...DEFAULT_LOCAL, ...local, llmCommand: `"${process.execPath}" "${fake}" "${ran}"` }));
    const child = spawn(process.execPath, [MAIN, 'serve', '--board', other.dir, '--port', '0', ...flags], {
      env: { ...process.env, CLAUDE_CODE_SESSION_ID: '', OPENTICKET_ALLOW_DELIVERY: '' },
    });
    const exited = once(child, 'exit');
    let stderr = '';
    child.stderr.on('data', (chunk) => (stderr += chunk));
    const port = await new Promise((resolve, reject) => {
      let stdout = '';
      child.stdout.on('data', (chunk) => {
        stdout += chunk;
        const found = stdout.match(/127\.0\.0\.1:(\d+)/);
        if (found) resolve(found[1]);
      });
      child.once('exit', (code) => reject(new Error(`serve 가 끝남(${code}): ${stderr}`)));
    });
    await fetch(`http://127.0.0.1:${port}/api/tickets`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-openticket-via': 'browser' }, body: JSON.stringify({ level: 'task', title: '새 일', parent: 'T-10' }) });
    return { ran, stderr: () => stderr, stop: () => (child.kill(), exited) };
  };
  const blocked = await serve({ defaultSession: 'llm' }, []);
  await new Promise((resolve) => setTimeout(resolve, 500));
  await blocked.stop();
  assert.equal(existsSync(blocked.ran), false);
  assert.match(blocked.stderr(), /보내기\(llm: ".*"\)는 허락이 없어 쓰지 않음/);

  const allowed = await serve({ defaultMode: 'llm' }, ['--allow-delivery']);
  try {
    assert.match(await until(() => readFile(allowed.ran, 'utf8').catch(() => null)), /"type":"ticket.created".*"to":"llm"/);
    assert.match(allowed.stderr(), /보내기를 씀\(llm: /);
  } finally {
    await allowed.stop();
  }
});

test('서버 없이 사람이 친 명령: 허락이 없으면 기본 대화가 llm 이어도 걸린 명령을 안 돌림. 허락해도 llm 은 대화 번호로 치지 않음', async () => {
  const other = await sampleBoard();
  const ran = join(dirname(other.dir), 'cli-session-ran.jsonl');
  await writeFile(join(other.dir, 'config.local.json'), JSON.stringify({ ...DEFAULT_LOCAL, defaultSession: 'llm', llmCommand: `"${process.execPath}" "${fake}" "${ran}"` }));
  const run = (env) => spawnSync(process.execPath, [MAIN, 'new', 'task', '새 일', '--parent', 'T-10', '--board', other.dir], {
    encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '', OPENTICKET_ALLOW_DELIVERY: '', ...env },
  });
  const blocked = run({});
  assert.equal(blocked.status, 0);
  assert.match(blocked.stderr, /보내기\(llm: ".*"\)는 허락이 없어 쓰지 않음/);
  const allowed = run({ OPENTICKET_ALLOW_DELIVERY: '1' });
  assert.deepEqual([allowed.status, allowed.stderr], [0, '']);
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(existsSync(ran), false);
  const events = (await readFile(join(other.dir, 'events.jsonl'), 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
  assert.deepEqual(events.map((e) => [e.type, e.to, e.for]), [['ticket.created', null, ['plan']], ['ticket.created', null, ['plan']]]);
});
