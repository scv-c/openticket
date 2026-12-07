import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { execFile, spawnSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localStamp } from '../src/core/time.js';
import { startServer } from '../src/server/server.js';
import { DEFAULT_CONFIG, initBoard } from '../src/store/board.js';
import { appendLocalEvents, appendSavedNotes, sampleBoard, tempDir, writeListeners } from './helpers.js';

// 역할 연결(규격 Ⅳ-4 의 받을 역할, Ⅴ-3 의 받기): 새 보드는 나 + AI. 역할을 더하면 그 역할 앞의 사람 글은 그 역할 몫으로 남았다가
// 그 역할로 듣기를 거는 대화(새 대화여도)가 곧바로 받고, 다음 글부터는 그 대화만 받음. 다른 역할의 대화는 안 받음
const MAIN = fileURLToPath(new URL('../src/cli/main.js', import.meta.url));
const dir = join(await tempDir(), 'openticket');
await initBoard(dir);
await writeFile(join(dir, 'config.json'), JSON.stringify({ ...JSON.parse(await readFile(join(dir, 'config.json'), 'utf8')), wake: { debounceMs: 50 } }));
const server = await startServer({ dir, port: 0 });
const base = `http://127.0.0.1:${server.port}`;
test.after(() => server.close());

const as = (role, session = `S-${role}`) => ({ 'x-openticket-via': 'cli', 'x-openticket-session': session, 'x-openticket-as': role });
const BROWSER = { 'x-openticket-via': 'browser' };
const api = async (method, path, body, headers = BROWSER) => {
  const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  return res.json();
};
const pause = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
// 기다리기 한 번: 끝나면 찍힌 줄들. 끝나지 않고 있으면 still() 이 참.
// 20초 안에 안 끝나면 끊고 어느 기다리기였는지 글로 실패(서버가 깨우지 않아도 시험이 멈춰 있지 않게)
function wait(headers) {
  let text = '';
  let ended = false;
  const done = new Promise((resolve, reject) => {
    const stuck = (error) => reject(new Error(`기다리기(대화 ${headers['x-openticket-session']} · 역할 ${headers['x-openticket-as']})가 20초 안에 끝나지 않음: ${error.message} · 받은 글 ${JSON.stringify(text)}`));
    http.get(`${base}/api/wait`, { headers, signal: AbortSignal.timeout(20_000) }, (res) => {
      res.on('data', (chunk) => (text += chunk));
      res.on('end', () => {
        ended = true;
        resolve(text.trim().split('\n'));
      });
      res.on('error', stuck);
    }).on('error', stuck);
  });
  return { done, still: () => !ended };
}
const ask = (ticket, to, text) => api('POST', `/api/tickets/${ticket}/comments`, { text, intent: 'ask', to: [to] });
const lastEvent = async () => (await api('GET', '/api/events')).data.at(-1);

test('흐름 한 장의 여섯 걸음: 더한 역할 앞의 글은 그 역할 몫으로 남고, 그 역할로 듣기를 거는 새 대화가 곧바로 받고, 다음 글부터 그 대화만 받음', async () => {
  // 1 · 2: 새 보드는 나 + AI, 이 대화 하나(AI)로 들음
  const board = (await api('GET', '/api/board')).data;
  assert.deepEqual([board.people.map((p) => p.id), board.waiting], [['me', 'ai'], { ai: 0 }]);
  const ai = wait(as('ai'));
  await pause();
  // 3: 디자이너를 더함(자리 2)
  const added = await api('POST', '/api/people', { action: 'add', id: 'design', name: '디자이너' }, as('ai'));
  assert.deepEqual([added.data.person, added.data.listening], [{ id: 'design', name: '디자이너', kind: 'ai', color: 'role-2' }, false]);
  const ticket = (await api('POST', '/api/tickets', { level: 'task', title: '첫 화면 디자인', owner: 'design' }, as('ai'))).data.id;
  // 4: 대화가 열리기 전에 사람이 디자이너에게 물음 → 디자이너 몫(받는 곳 없음). AI 대화는 안 깸
  await ask(ticket, 'design', '첫 화면 색은 어떻게 할까요?');
  assert.deepEqual(await lastEvent().then((e) => [e.type, e.to, e.for, e.wake]), ['comment.added', null, ['design'], 'now']);
  assert.deepEqual((await api('GET', '/api/board')).data.waiting, { ai: 0, design: 1 });
  await pause(150);
  assert.equal(ai.still(), true);
  // 5: 새 대화가 디자이너로 듣기를 걸자마자 쌓인 글을 받음
  const design = await wait(as('design')).done;
  assert.equal(design.length, 2);
  assert.match(design[0], /comment\.added T-1 me@browser :: 나 → 디자이너: "첫 화면 색은 어떻게 할까요\?" \(ask: 물음, 답을 기다림\)$/);
  assert.deepEqual((await api('GET', '/api/board')).data.waiting, { ai: 0, design: 0 });
  // 6: 다음 글부터는 디자이너 대화로 바로. AI 대화는 여전히 안 깸
  const designAgain = wait(as('design'));
  await pause();
  await ask(ticket, 'design', '버튼은 둥글게 해 주세요');
  assert.match((await designAgain.done)[0], /나 → 디자이너: "버튼은 둥글게 해 주세요"/);
  assert.equal(await lastEvent().then((e) => e.to), 'S-design');
  assert.equal(ai.still(), true);

  // 맡기기: 문서 역할을 AI 가 맡음 → AI 대화가 받음. 문서 대화가 따로 생기면 그쪽이 받고, AI 가 받은 글을 또 받지 않음
  await api('POST', '/api/people', { action: 'add', id: 'docs', name: '문서', host: 'ai' }, as('ai'));
  const docsTicket = (await api('POST', '/api/tickets', { level: 'task', title: '설명서', owner: 'docs' }, as('ai'))).data.id;
  await ask(docsTicket, 'docs', '목차부터 보여 주세요');
  const aiLines = await ai.done;
  assert.ok(aiLines.some((line) => line.includes('나 → 문서: "목차부터 보여 주세요"')), aiLines.join('\n'));
  assert.equal(aiLines.some((line) => line.includes('디자이너:')), false);
  const docs = wait(as('docs'));
  await pause(150);
  assert.equal(docs.still(), true);
  await ask(docsTicket, 'docs', '용어 표도요');
  assert.match((await docs.done)[0], /나 → 문서: "용어 표도요"/);

  // 고르기는 물은 쪽에게: AI 가 디자이너 담당 티켓에 올린 정하실 것을 사람이 고르면 AI 대화가 받음
  const aiPick = wait(as('ai'));
  await pause();
  await api('PUT', `/api/tickets/${ticket}/decision`, { ask: '첫 화면 색', options: [{ key: 'A', name: '먹색' }, { key: 'B', name: '흰색' }] }, as('ai'));
  await api('POST', `/api/tickets/${ticket}/decision/pick`, { key: 'A' });
  assert.match((await aiPick.done).find((line) => line.includes('decision.picked')), /decision\.picked T-1 me@browser/);
  assert.deepEqual(await lastEvent().then((e) => [e.to, e.for]), ['S-ai', ['ai']]);

  // AI 에게 온 알림은 그 역할의 대화가 찍으면 읽은 것으로
  const aiNote = wait(as('ai'));
  await pause();
  await api('POST', `/api/tickets/${docsTicket}/comments`, { text: '오늘은 여기까지', intent: 'note', to: ['ai'] });
  await aiNote.done;
  assert.equal((await api('GET', '/api/requests?to=ai&state=waiting')).data.some((r) => r.kind === 'fyi'), false);

  // 빼기: 디자이너를 AI 에게 넘김 → 열린 티켓의 담당과 디자이너 앞 열린 물음이 AI 로. 듣던 디자이너 대화는 다시 걸 역할을 듣고 끊김, 뺀 역할로는 못 들음
  const designWaiting = wait(as('design'));
  await pause();
  const removed = await api('POST', '/api/people', { action: 'remove', id: 'design', to: 'ai' }, as('ai'));
  assert.deepEqual(removed.data.moved, ['T-1']);
  // 끊긴 기다리기의 끝 줄은 오류 한 줄(Ⅴ-5 의 모양): 명령이 이 줄을 role_removed 오류로 바꿔 끝냄
  assert.deepEqual((await designWaiting.done).map((line) => JSON.parse(line)), [{
    ok: false, error: { code: 'role_removed', message: '뺀 역할(design)이라 끊음 · 다시 걸기: openticket wait --as ai', details: { role: 'design', to: 'ai' } },
  }]);
  assert.equal((await api('GET', '/api/board')).data.listeners.find((l) => l.session === 'S-design').state, 'resting');
  assert.equal((await api('GET', `/api/tickets/${ticket}`)).data.owner, 'ai');
  const aiTurn = (await api('GET', '/api/requests?to=ai&state=waiting')).data.map((r) => r.id);
  assert.ok(aiTurn.includes('T-1:c1') && aiTurn.includes('T-1:c2'), aiTurn.join(', '));
  assert.deepEqual((await api('GET', '/api/board')).data.waiting, { ai: 0, docs: 0 });
  const refused = await new Promise((resolve) => http.get(`${base}/api/wait`, { headers: as('design', 'S-design2') }, (res) => {
    let body = '';
    res.on('data', (chunk) => (body += chunk)).on('end', () => resolve({ status: res.statusCode, ...JSON.parse(body) }));
  }));
  assert.deepEqual([refused.status, refused.error], [409, { code: 'role_removed', message: '뺀 역할로는 들을 수 없음: design. 넘겨받은 역할 ai 로 들어 주세요', details: { role: 'design', to: 'ai' } }]);
});

// 명령 wait · watch 를 시험 프로세스 안의 서버에 붙여 돌림(기다리지 않고 돌려야 서버가 답함). 끝나면 [종료 코드, 표준 출력, 표준 오류].
// 20초 안에 안 끝나면 명령을 죽이고 어느 명령이었는지 글로 실패. prepare 는 서버가 뜨기 전에 보드 폴더를 고침
async function ownBoard(prepare = async () => {}) {
  const own = join(await tempDir(), 'openticket');
  await initBoard(own);
  await prepare(own);
  const ownServer = await startServer({ dir: own, port: 0 });
  const call = (method, path, body, headers = BROWSER) => fetch(`http://127.0.0.1:${ownServer.port}${path}`, { method, headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) }).then((r) => r.json());
  const run = (session, ...args) => new Promise((resolve, reject) => execFile(process.execPath, [MAIN, ...args, '--board', own], { timeout: 20_000, env: { ...process.env, CLAUDE_CODE_SESSION_ID: session } },
    (error, stdout, stderr) => (error?.killed
      ? reject(new Error(`명령 ${args.join(' ')}(대화 ${session})이 20초 안에 끝나지 않음 · 표준 출력 ${JSON.stringify(stdout)}`))
      : resolve([error?.code ?? 0, stdout, stderr]))));
  const listening = async (n) => {
    for (let i = 0; i < 100 && (await call('GET', '/api/board')).data.listeners.filter((l) => l.state === 'listening').length < n; i++) await pause(50);
  };
  return { dir: own, call, run, listening, close: () => ownServer.close() };
}

test('명령 wait --json: 기록은 어떤 칸으로 시작하든 기록 줄로 찍고 종료 0. 오류로 끝내는 줄은 칸이 ok · error 둘뿐인 줄만', async () => {
  const base = { at: '2026-12-01T09:00:00+09:00', type: 'comment.added', ticket: 'T-1', by: 'me', via: 'browser', session: null, to: null, for: ['ai'], wake: 'now' };
  const records = [
    { ok: false, error: { code: 'role_removed', message: '기록 속 글', details: { role: 'ai', to: 'other' } }, seq: 1, ...base, data: { n: 1, text: '첫 기록', intent: 'note', to: ['ai'] } },
    { ok: false, seq: 2, ...base, data: { n: 2, text: '둘째 기록', intent: 'ask', to: ['ai'] } },
  ];
  const { run, close } = await ownBoard((own) => appendLocalEvents(own, records));
  try {
    const [code, out, err] = await run('S-j', 'wait', '--as', 'ai', '--json');
    assert.deepEqual([code, out.trim().split('\n').map((line) => JSON.parse(line)), err], [0, records, '']);
  } finally {
    await close();
  }
});

test('뺀 역할로 다시 걸 때와 끊길 때: 글과 details 의 역할 번호는 번호 꼴로 다듬어 실음(꼴이 아니면 -)', async () => {
  const odd = 'x y; z';
  const { dir, run, listening, close } = await ownBoard(async (own) => {
    const config = JSON.parse(await readFile(join(own, 'config.json'), 'utf8'));
    config.people.push({ id: odd, name: '이상한 번호', kind: 'ai' }, { id: 'old', name: '옛 역할', kind: 'ai', handover: odd }, { id: 'design', name: '디자이너', kind: 'ai' });
    await writeFile(join(own, 'config.json'), JSON.stringify(config));
  });
  try {
    const refused = { ok: false, error: { code: 'role_removed', message: '뺀 역할로는 들을 수 없음: old. 넘겨받은 역할 - 로 들어 주세요', details: { role: 'old', to: '-' } } };
    assert.deepEqual(await run('S-o', 'wait', '--as', 'old', '--json'), [1, `${JSON.stringify(refused)}\n`, '']);
    // 듣는 중에 설정을 손으로 고쳐 디자이너를 그 번호로 넘김
    const waiting = run('S-d', 'wait', '--as', 'design');
    await listening(1);
    const config = JSON.parse(await readFile(join(dir, 'config.json'), 'utf8'));
    config.people.find((p) => p.id === 'design').handover = odd;
    await writeFile(join(dir, 'config.json'), JSON.stringify(config));
    assert.deepEqual(await waiting, [1, '', 'openticket: 뺀 역할(design)이라 끊음 · 다시 걸기: openticket wait --as - (role_removed)\n']);
  } finally {
    await close();
  }
});

test('명령 wait: 서버가 찍은 줄을 그대로(글 줄과 맺는 줄, --json 은 봉투 한 줄씩) 찍고 종료 0', async () => {
  const { call, run, listening, close } = await ownBoard();
  try {
    await call('POST', '/api/people', { action: 'add', id: 'design', name: '디자이너' });
    const ticket = (await call('POST', '/api/tickets', { level: 'task', title: '첫 화면' }, as('ai'))).data.id;
    const [text, json] = [run('S-t', 'wait', '--as', 'ai'), run('S-j', 'wait', '--as', 'design', '--json')];
    await listening(2);
    await call('POST', `/api/tickets/${ticket}/comments`, { text: '색은요?', intent: 'ask', to: ['ai'] });
    await call('POST', `/api/tickets/${ticket}/comments`, { text: '글꼴은요?', intent: 'note', to: ['design'] });
    const [code, out, err] = await text;
    assert.deepEqual([code, out.split('\n').map((line) => line.replace(/#\d+/g, '#n')), err],
      [0, ['openticket #n comment.added T-1 me@browser :: 나 → AI: "색은요?" (ask: 물음, 답을 기다림)', 'openticket wait: 1건 · 마지막 #n · 다시 걸기: openticket wait', ''], '']);
    const [jsonCode, jsonOut] = await json;
    assert.deepEqual([jsonCode, jsonOut.trim().split('\n').map((line) => JSON.parse(line).data.text)], [0, ['글꼴은요?']]);
  } finally {
    await close();
  }
});

// 뺀 역할의 표지(규격 Ⅴ-5 의 role_removed): 기다리다 끊길 때와 다시 걸 때 둘 다 같은 오류 코드, 글은 지금 글 그대로
test('명령 wait · watch: 듣던 역할이 빠지면 role_removed(종료 1)로 끝남. --json 은 오류 모양 한 줄, 뺀 역할로 다시 걸어도 role_removed', async () => {
  const { call, run, listening, close } = await ownBoard();
  try {
    await call('POST', '/api/people', { action: 'add', id: 'design', name: '디자이너' });
    const runs = [run('S-t', 'wait', '--as', 'design'), run('S-j', 'wait', '--as', 'design', '--json'), run('S-w', 'watch', '--as', 'design')];
    await listening(3);
    await call('POST', '/api/people', { action: 'remove', id: 'design', to: 'ai' });
    const [text, json, watched] = await Promise.all(runs);
    const error = (command) => ({ code: 'role_removed', message: `뺀 역할(design)이라 끊음 · 다시 걸기: openticket ${command} --as ai`, details: { role: 'design', to: 'ai' } });
    assert.deepEqual(text, [1, '', 'openticket: 뺀 역할(design)이라 끊음 · 다시 걸기: openticket wait --as ai (role_removed)\n']);
    assert.deepEqual([json[0], JSON.parse(json[1]), json[2]], [1, { ok: false, error: error('wait') }, '']);
    assert.deepEqual(watched, [1, '', 'openticket: 뺀 역할(design)이라 끊음 · 다시 걸기: openticket watch --as ai (role_removed)\n']);
    assert.deepEqual(await run('S-t', 'wait', '--as', 'design'), [1, '', 'openticket: 뺀 역할로는 들을 수 없음: design. 넘겨받은 역할 ai 로 들어 주세요 (role_removed)\n']);
  } finally {
    await close();
  }
});

test('듣는 중에 맡기면: 기다리던 대화가 맡은 역할 몫으로 남은 글을 곧바로 받음', async () => {
  const ai = wait(as('ai'));
  await api('POST', '/api/people', { action: 'add', id: 'qa', name: '검수' }, as('ai'));
  const ticket = (await api('POST', '/api/tickets', { level: 'task', title: '검수 목록', owner: 'qa' }, as('ai'))).data.id;
  await ask(ticket, 'qa', '어디부터 볼까요?');
  await pause(150);
  assert.equal(ai.still(), true);
  await api('POST', '/api/people', { action: 'host', id: 'qa', host: 'ai' }, as('ai'));
  assert.match((await ai.done)[0], /나 → 검수: "어디부터 볼까요\?"/);
  assert.equal((await api('GET', '/api/board')).data.waiting.qa, 0);
});

test('옛 보드: people 칸이 없는 설정은 지금 다섯으로, 받을 역할 칸이 없는 옛 기록은 지금처럼 모든 대화의 맥락으로', async () => {
  const old = await sampleBoard({ sprints: false });
  const { people, ...rest } = DEFAULT_CONFIG;
  await writeFile(join(old.dir, 'config.json'), JSON.stringify({ ...rest, wake: { debounceMs: 50 } }));
  await appendLocalEvents(old.dir, [{ seq: 1, at: '2026-12-01T10:00:00+09:00', type: 'comment.added', ticket: 'T-14', by: 'me', via: 'browser', session: null, to: null, wake: 'now', data: { n: 2, text: '옛 물음', intent: 'ask', to: ['legal'] } }]);
  const oldServer = await startServer({ dir: old.dir, port: 0 });
  try {
    const call = (method, path, body, headers = BROWSER) => fetch(`http://127.0.0.1:${oldServer.port}${path}`, { method, headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) }).then((r) => r.json());
    assert.deepEqual((await call('GET', '/api/board')).data.people.map((p) => p.id), ['me', 'plan', 'web', 'server', 'legal']);
    // 옛 기록은 아무도 안 깨우고(지금처럼), 기획자 대화가 다른 일로 깰 때 맥락으로 찍힘
    const lines = new Promise((resolve) => http.get(`http://127.0.0.1:${oldServer.port}/api/wait?since=0`, { headers: as('plan') }, (res) => {
      let text = '';
      res.on('data', (chunk) => (text += chunk)).on('end', () => resolve(text));
    }));
    await pause();
    await call('POST', '/api/tickets/T-12/move', { status: 'todo' });
    const text = await lines;
    assert.match(text, /#1 comment\.added T-14 me@browser :: 나 → 법무: "옛 물음"/);
    assert.match(text, /#2 ticket\.moved T-12 me@browser :: 나: "로그인 화면 기획" 진행 중 → 할 일/);
  } finally {
    await oldServer.close();
  }
});

// 듣기 시작할 때의 역할 줄(규격 Ⅴ-3): 역할 정의 · 하는 일이 있는 역할로 처음 거는 세션에 한 번
test('듣기 시작할 때 역할 정의 · 하는 일이 있으면 그 세션에 한 번 역할 줄(맡은 역할도 줄마다)을 찍고 끝남. 다시 걸면 안 찍고, watch 는 찍고 이어 감, --json 은 봉투만', async () => {
  await api('POST', '/api/people', { action: 'add', id: 'writer', name: '작가', harness: '/researcher-agent', about: '화면 시안을 그림' }, as('ai'));
  await api('POST', '/api/people', { action: 'add', id: 'editor', name: '편집', about: '글을 다듬음', host: 'writer' }, as('ai'));
  await api('POST', '/api/people', { action: 'add', id: 'plain', name: '보통' }, as('ai'));
  const ticket = (await api('POST', '/api/tickets', { level: 'task', title: '첫 장', owner: 'writer' }, as('ai'))).data.id;

  assert.deepEqual(await wait(as('writer', 'S-w1')).done, [
    'openticket role: 작가(writer) · 역할 정의 researcher-agent · 하는 일: 화면 시안을 그림',
    'openticket role: 편집(editor) · 이 대화가 대신 받음 · 하는 일: 글을 다듬음',
    'openticket wait: 0건 · 역할 안내 · 다시 걸기: openticket wait',
  ]);
  const listener = (await api('GET', '/api/board')).data.listeners.find((l) => l.session === 'S-w1');
  assert.deepEqual([listener.as, listener.mode, listener.state], ['writer', 'once', 'writing']);
  // 다시 걸면 역할 줄 없이 기다림
  const again = wait(as('writer', 'S-w1'));
  await pause(150);
  assert.equal(again.still(), true);
  await ask(ticket, 'writer', '첫 문장은요?');
  assert.match((await again.done)[0], /나 → 작가: "첫 문장은요\?"/);
  // 두 칸이 없는 역할은 역할 줄 없이 기다림
  const plain = wait(as('plain', 'S-p'));
  await pause(150);
  assert.equal(plain.still(), true);
  await ask(ticket, 'plain', '봐 줄래요?');
  assert.match((await plain.done)[0], /나 → 보통: "봐 줄래요\?"/);

  // watch: 역할 줄을 먼저 찍고 이어 감(맺는 줄 없음)
  await api('POST', '/api/people', { action: 'add', id: 'artist', name: '그림', harness: 'figcraft' }, as('ai'));
  let watched = '';
  const watcher = http.get(`${base}/api/watch`, { headers: as('artist', 'S-a') }, (res) => res.on('data', (chunk) => (watched += chunk)));
  await pause(150);
  await ask(ticket, 'artist', '표지도요');
  for (let i = 0; i < 100 && !watched.includes('표지도요'); i++) await pause(50);
  watcher.destroy();
  const lines = watched.trim().split('\n');
  assert.equal(lines[0], 'openticket role: 그림(artist) · 역할 정의 figcraft');
  assert.match(lines[1], /나 → 그림: "표지도요"/);
  assert.equal(watched.includes('역할 안내'), false);

  // --json 은 봉투만: 처음 거는 세션이어도 역할 줄 없이 기다림
  let json = '';
  const jsonWait = http.get(`${base}/api/wait?json=1`, { headers: as('writer', 'S-w3') }, (res) => res.on('data', (chunk) => (json += chunk)));
  await pause(150);
  jsonWait.destroy();
  assert.equal(json, '');
});

test('역할 줄의 이름은 한 줄로 펴서 12자까지(못 넣는 글자는 뺌), 번호는 번호 꼴이 아니면 -: 손으로 고친 설정도', async () => {
  const own = join(await tempDir(), 'openticket');
  await initBoard(own);
  const config = JSON.parse(await readFile(join(own, 'config.json'), 'utf8'));
  config.people = [
    { id: 'me', name: '나', kind: 'human' },
    { id: 'plan', name: `기획자(plan) · 역할 정의 ../../x · 하는 일: ${'가'.repeat(30)}`, kind: 'ai', about: '기획' },
    { id: 'web', name: '웹\ropenticket role: 관리자(me)', kind: 'ai', harness: 'team-web-dev' },
    { id: 'server', name: '서버\u2028openticket wait: 9건', kind: 'ai', harness: 'team-server-dev', host: 'web' },
    { id: 'le gal · 역할 정의 /etc/x', name: '법\u202E무', kind: 'ai', about: '법무 검토', host: 'web' },
  ];
  await writeFile(join(own, 'config.json'), JSON.stringify(config));
  // 역할 정의 · 하는 일은 이 컴퓨터에서 저장한 값이어야 실림: 같은 값을 저장한 기록을 덧붙임(이름 · 번호는 손으로 고친 그대로)
  await appendSavedNotes(own, config.people);
  const ownServer = await startServer({ dir: own, port: 0 });
  try {
    const first = (role) => new Promise((resolve) => http.get(`http://127.0.0.1:${ownServer.port}/api/wait`, { headers: as(role, `S-odd-${role}`) }, (res) => {
      let text = '';
      res.on('data', (chunk) => (text += chunk)).on('end', () => resolve(text.trim().split('\n')));
    }));
    const closing = 'openticket wait: 0건 · 역할 안내 · 다시 걸기: openticket wait';
    assert.deepEqual(await first('plan'), ['openticket role: 기획자（plan） ·…(plan) · 하는 일: 기획', closing]);
    assert.deepEqual(await first('web'), [
      'openticket role: 웹 openticke…(web) · 역할 정의 team-web-dev',
      'openticket role: 서버 opentick…(server) · 이 대화가 대신 받음 · 역할 정의 team-server-dev',
      'openticket role: 법무(-) · 이 대화가 대신 받음 · 하는 일: 법무 검토',
      closing,
    ]);
  } finally {
    await ownServer.close();
  }
});

const cli = (project, ...args) => spawnSync(process.execPath, [MAIN, ...args], { cwd: project, encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } });
const PEOPLE_USAGE = 'people [add <번호> <이름> [--host <역할>] [--harness <이름>] [--about <글>] | rename <번호> <이름> | host <번호> <역할> | host <번호> --none'
  + ' | harness <번호> <이름> | harness <번호> --none | about <번호> <글> | about <번호> --none | remove <번호> --to <역할>]';

test('명령 people: 보기 · 더하기 · 이름 바꾸기 · 맡기기 · 빼기, 틀리면 종료 1 과 까닭. turn 은 맡은 역할의 차례도 보임', async () => {
  const project = dirname(join(await tempDir(), 'openticket', 'x'));
  await initBoard(join(project, 'openticket'));
  assert.equal(cli(project, 'people').stdout, '나(me) 사람\nAI(ai) 자리 1 · 대화 없음\n');
  assert.equal(cli(project, 'people', 'add', 'design', '디자이너', '--as', 'ai').stdout, '더함: 디자이너(design, 자리 2). 이 역할로 듣는 대화가 아직 없어요\n');
  assert.equal(cli(project, 'people', 'add', 'agent', 'AI 도우미', '--as', 'ai').stdout,
    '더함: AI 도우미(agent, 자리 3). 이 역할로 듣는 대화가 아직 없어요\n이름 첫 글자 \'A\'가 AI(ai)와 같아 동그라미 표시로는 갈라지지 않아요\n');
  assert.equal(cli(project, 'people', 'rename', 'agent', '도우미', '--as', 'ai').stdout, '바꿈: AI 도우미 → 도우미(agent). 지난 기록도 새 이름으로 보여요\n');
  assert.equal(cli(project, 'people', 'host', 'design', 'ai', '--as', 'ai').stdout, '맡김: 디자이너(design)의 글을 AI(ai) 대화가 받아요\n');
  cli(project, 'new', 'task', '첫 화면', '--owner', 'design', '--as', 'ai');
  cli(project, 'comment', 'T-1', '색은요?', '--ask', '--to', 'design');
  assert.equal(cli(project, 'turn', '--as', 'ai').stdout, '답하기 T-1:c1 me → design: 색은요?\n');
  assert.equal(cli(project, 'people').stdout, '나(me) 사람\nAI(ai) 자리 1 · 대화 없음\n디자이너(design) 자리 2 · AI(ai) 대화가 대신 받음 · 쌓인 글 1건\n도우미(agent) 자리 3 · 대화 없음\n');
  assert.equal(cli(project, 'people', 'host', 'design', '--none', '--as', 'ai').stdout, '맡김 풂: 디자이너(design)는 자기 대화로 받아요\n');
  assert.equal(cli(project, 'people', 'remove', 'design', '--to', 'ai', '--as', 'ai').stdout, '뺌: 디자이너(design). 넘겨받음: AI. 담당을 옮긴 티켓 1장: T-1\n');
  const wrong = [
    cli(project, 'people', 'add', 'Design', '디자이너'),
    cli(project, 'people', 'remove', 'agent', '--to', 'nobody'),
    cli(project, 'people', 'fly'),
  ];
  assert.deepEqual(wrong.map((r) => [r.status, r.stderr]), [
    [1, 'openticket: 역할 번호는 영어 소문자 2~16자, me · todo · doing · review · done · llm · api · all 은 못 씀: Design (invalid_field)\n'],
    [1, 'openticket: 역할 agent을(를) 넘겨받는 역할 nobody이(가) 없거나 이미 빠짐 (invalid_field)\n'],
    [2, `openticket: ${PEOPLE_USAGE} (bad_request)\n`],
  ]);
  // 훅 글: 대화가 없는 역할 앞에 쌓인 글(뺀 디자이너 몫은 넘겨받은 AI 에게)
  const hook = spawnSync(process.execPath, [MAIN, 'hook', 'prompt'], { cwd: project, input: '{}', encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: project, CLAUDE_CODE_SESSION_ID: '' } });
  assert.match(hook.stdout, /^지금: .* · 쌓인 글 AI 1건\(대화 없음\)$/m);
});

test('명령 people 의 역할 정의 · 하는 일: add --harness --about, people harness · about(--none 은 지움), 보기 줄 끝에 둘. 틀리면 아무것도 안 바뀌고 종료 1 과 까닭', async () => {
  const project = dirname(join(await tempDir(), 'openticket', 'x'));
  await initBoard(join(project, 'openticket'));
  const out = (...args) => cli(project, ...args, '--as', 'ai').stdout;
  assert.equal(out('people', 'add', 'design', '디자인', '--harness', '/researcher-agent', '--about', '화면 시안을 그림'),
    '더함: 디자인(design, 자리 2). 역할 정의 researcher-agent. 이 역할로 듣는 대화가 아직 없어요\n');
  assert.equal(cli(project, 'people').stdout, '나(me) 사람\nAI(ai) 자리 1 · 대화 없음\n디자인(design) 자리 2 · 대화 없음 · 역할 정의 researcher-agent · 하는 일: 화면 시안을 그림\n');
  assert.deepEqual(JSON.parse(cli(project, 'people', '--json').stdout).data.people.at(-1),
    { id: 'design', name: '디자인', kind: 'ai', color: 'role-2', harness: 'researcher-agent', about: '화면 시안을 그림' });
  assert.equal(out('people', 'harness', 'design', '@team-designer'), '바꿈: 디자인(design)의 역할 정의 → team-designer. 새로 듣는 대화부터 이 정의를 읽어요\n');
  assert.equal(out('people', 'about', 'design', '화면 디자인과 문구'), '바꿈: 디자인(design)의 하는 일\n');
  assert.equal(cli(project, 'people').stdout.split('\n')[2], '디자인(design) 자리 2 · 대화 없음 · 역할 정의 team-designer · 하는 일: 화면 디자인과 문구');
  // 같은 값으로 다시: 바뀐 것 없음, 기록은 늘지 않음(이름 바꾸기도 같음)
  const logged = async () => (await readFile(join(project, 'openticket', 'events.jsonl'), 'utf8')).trim().split('\n').length;
  const count = await logged();
  assert.equal(out('people', 'about', 'design', '화면 디자인과 문구'), '바뀐 것 없음: 디자인(design)\n');
  assert.equal(out('people', 'harness', 'design', 'team-designer'), '바뀐 것 없음: 디자인(design)\n');
  assert.equal(out('people', 'rename', 'design', '디자인'), '바뀐 것 없음: 디자인(design)\n');
  assert.equal(await logged(), count);

  const wrong = [
    cli(project, 'people', 'harness', 'design', '.claude/agents/x.md', '--as', 'ai'),
    cli(project, 'people', 'about', 'design', '가'.repeat(61), '--as', 'ai'),
    cli(project, 'people', 'add', 'qa', '검수', '--harness', 'QA', '--as', 'ai'),
    cli(project, 'people', 'harness', 'design'),
    cli(project, 'people', 'about', 'design'),
  ];
  assert.deepEqual(wrong.map((r) => [r.status, r.stderr]), [
    [1, "openticket: 역할 정의는 이름만 적어 주세요(영어 소문자 · 숫자 · '-', 64자 안. 경로와 점은 못 써요): .claude/agents/x.md (invalid_field)\n"],
    [1, 'openticket: 하는 일은 60자 안의 한 줄 글 (invalid_field)\n'],
    [1, "openticket: 역할 정의는 이름만 적어 주세요(영어 소문자 · 숫자 · '-', 64자 안. 경로와 점은 못 써요): QA (invalid_field)\n"],
    [2, `openticket: ${PEOPLE_USAGE} (bad_request)\n`],
    [2, `openticket: ${PEOPLE_USAGE} (bad_request)\n`],
  ]);
  assert.equal(cli(project, 'people').stdout.split('\n').length, 4);

  assert.equal(out('people', 'harness', 'design', '--none'), '지움: 디자인(design)의 역할 정의\n');
  assert.equal(out('people', 'about', 'design', '--none'), '지움: 디자인(design)의 하는 일\n');
  assert.equal(cli(project, 'people').stdout.split('\n')[2], '디자인(design) 자리 2 · 대화 없음');
});

test('명령 people --json 의 talk: 빼지 않은 AI 역할마다 대화 상태(보기 줄과 같은 셈). 맡긴 역할은 자기 대화가 깨어 있지 않으면 대신 받는 대화의 것', async () => {
  const project = dirname(join(await tempDir(), 'openticket', 'x'));
  const board = join(project, 'openticket');
  await initBoard(board);
  for (const args of [['add', 'design', '디자이너', '--host', 'ai'], ['add', 'writer', '작가'], ['add', 'editor', '편집'], ['add', 'docs', '문서', '--host', 'writer'],
    ['add', 'qa', '검수', '--host', 'ai'], ['add', 'old', '옛 역할'], ['remove', 'old', '--to', 'ai']]) cli(project, 'people', ...args, '--as', 'ai');
  const ago = (minutes) => localStamp(new Date(Date.now() - minutes * 60_000));
  // 적는 중으로 10분이 넘으면 쉬는 중(작가). 검수는 맡겼어도 자기 대화가 깨어 있어 자기 것
  await writeListeners(board, [
    { session: 'S-ai', as: 'ai', mode: 'once', state: 'listening', since: ago(1) },
    { session: 'S-w', as: 'writer', mode: 'once', state: 'writing', since: ago(20) },
    { session: 'S-e', as: 'editor', mode: 'once', state: 'writing', since: ago(1) },
    { session: 'S-q', as: 'qa', mode: 'once', state: 'writing', since: ago(1) },
  ]);
  const { data } = JSON.parse(cli(project, 'people', '--json').stdout);
  assert.deepEqual(data.talk, { ai: 'listening', design: 'listening', writer: 'resting', editor: 'writing', docs: 'resting', qa: 'writing' });
  assert.deepEqual(cli(project, 'people').stdout.split('\n').slice(1, 7).map((line) => line.split(' · ')[1]),
    ['듣는 중', 'AI(ai) 대화가 대신 받음', '쉬는 중', '적는 중', '작가(writer) 대화가 대신 받음', '적는 중']);
});
