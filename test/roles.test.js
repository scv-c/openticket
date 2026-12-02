import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../src/server/server.js';
import { DEFAULT_CONFIG, initBoard } from '../src/store/board.js';
import { sampleBoard, tempDir } from './helpers.js';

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
// 기다리기 한 번: 끝나면 찍힌 줄들. 끝나지 않고 있으면 still() 이 참
function wait(headers) {
  let text = '';
  let ended = false;
  const done = new Promise((resolve) => {
    http.get(`${base}/api/wait`, { headers }, (res) => {
      res.on('data', (chunk) => (text += chunk));
      res.on('end', () => {
        ended = true;
        resolve(text.trim().split('\n'));
      });
    });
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
  assert.match(design[0], /comment\.added T-1 me@browser :: 나 → 디자이너: "첫 화면 색은 어떻게 할까요\?" \(물음, 답을 기다림\)$/);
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
  assert.deepEqual(await designWaiting.done, ['openticket wait: 뺀 역할(design)이라 끊음 · 다시 걸기: openticket wait --as ai']);
  assert.equal((await api('GET', '/api/board')).data.listeners.find((l) => l.session === 'S-design').state, 'resting');
  assert.equal((await api('GET', `/api/tickets/${ticket}`)).data.owner, 'ai');
  const aiTurn = (await api('GET', '/api/requests?to=ai&state=waiting')).data.map((r) => r.id);
  assert.ok(aiTurn.includes('T-1:c1') && aiTurn.includes('T-1:c2'), aiTurn.join(', '));
  assert.deepEqual((await api('GET', '/api/board')).data.waiting, { ai: 0, docs: 0 });
  const refused = await new Promise((resolve) => http.get(`${base}/api/wait`, { headers: as('design', 'S-design2') }, (res) => {
    let body = '';
    res.on('data', (chunk) => (body += chunk)).on('end', () => resolve(JSON.parse(body)));
  }));
  assert.deepEqual([refused.error.code, refused.error.message], ['bad_request', '뺀 역할로는 들을 수 없음: design. 넘겨받은 역할 ai 로 들어 주세요']);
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
  const old = await sampleBoard();
  const { people, ...rest } = DEFAULT_CONFIG;
  await writeFile(join(old.dir, 'config.json'), JSON.stringify({ ...rest, wake: { debounceMs: 50 } }));
  await appendFile(join(old.dir, 'events.jsonl'), `${JSON.stringify({ seq: 1, at: '2026-12-01T10:00:00+09:00', type: 'comment.added', ticket: 'T-14', by: 'me', via: 'browser', session: null, to: null, wake: 'now', data: { n: 2, text: '옛 물음', intent: 'ask', to: ['legal'] } })}\n`);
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
    assert.match(text, /#2 ticket\.moved T-12 me@browser :: 나: 로그인 화면 기획 진행 중 → 할 일/);
  } finally {
    await oldServer.close();
  }
});

const cli = (project, ...args) => spawnSync(process.execPath, [MAIN, ...args], { cwd: project, encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } });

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
    [2, 'openticket: people [add <번호> <이름> [--host <역할>] | rename <번호> <이름> | host <번호> <역할> | host <번호> --none | remove <번호> --to <역할>] (bad_request)\n'],
  ]);
  // 훅 글: 대화가 없는 역할 앞에 쌓인 글(뺀 디자이너 몫은 넘겨받은 AI 에게)
  const hook = spawnSync(process.execPath, [MAIN, 'hook', 'prompt'], { cwd: project, input: '{}', encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: project, CLAUDE_CODE_SESSION_ID: '' } });
  assert.match(hook.stdout, /^지금: .* · 쌓인 글 AI 1건\(대화 없음\)$/m);
});
