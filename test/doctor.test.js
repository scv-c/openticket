import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import http from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { checkBoard } from '../src/core/doctor.js';
import { eventLine } from '../src/core/events.js';
import { checkConfig } from '../src/core/tickets.js';
import { convertImages, imageType, toWebp } from '../src/core/images.js';
import { decodePng } from '../src/core/png.js';
import { DEFAULT_CONFIG, commit, initBoard, loadBoard, readImageFile, scanFiles } from '../src/store/board.js';
import { formatTicket } from '../src/store/ticket-file.js';
import { startServer } from '../src/server/server.js';
import { ctx, pngOf, sampleBoard, tempDir } from './helpers.js';
import { readWebp } from './webp-reader.js';

const MAIN = fileURLToPath(new URL('../src/cli/main.js', import.meta.url));
// 사람이 터미널에서 친 것처럼(세션 번호 없음 → me)
const cli = (dir, ...args) => execFileSync(process.execPath, [MAIN, ...args, '--board', dir], { encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } });
const shot = pngOf(48, 32, (x, y) => [x * 5, y * 7, 120, 255]);
const put = (dir, ticket) => writeFile(join(dir, 'tickets', `${ticket.id}.md`), formatTicket(ticket));
const found = (problems) => problems.map((p) => `${p.code} ${p.path}`).toSorted();
const check = async (dir) => {
  const state = await loadBoard(dir);
  return checkBoard(state, await scanFiles(state));
};

// 옛 보드처럼: T-12 에 PNG 그림 하나
async function withOldPng(dir, state) {
  await mkdir(join(dir, 'images', 'T-12'), { recursive: true });
  await writeFile(join(dir, 'images', 'T-12', '1.png'), shot);
  await put(dir, { ...state.tickets['T-12'], images: [{ n: 1, name: '옛 그림', url: '/images/T-12/1.png', by: 'plan', at: '2026-12-02T15:10:00+09:00' }] });
}

test('설정: init 이 자동 점검 10번과 한도 1MB 를 적음. 그 칸이 없는 옛 보드도 같은 기본값으로 돎', async () => {
  const dir = join(await tempDir(), 'openticket');
  await initBoard(dir);
  const config = JSON.parse(await readFile(join(dir, 'config.json'), 'utf8'));
  assert.deepEqual([config.check, config.content], [{ everyEdits: 10 }, { maxBytes: 1048576 }]);
  const { check: _check, content: _content, ...old } = config;
  await writeFile(join(dir, 'config.json'), JSON.stringify(old));
  const state = await loadBoard(dir);
  assert.deepEqual([state.config.check, state.config.content], [{ everyEdits: 10 }, { maxBytes: 1048576 }]);
});

test('점검(구조): 성한 보드는 문제 없음. 담당 · 단계 차례 · 날짜 · 상위 고리 · 설정이 틀리면 그 코드와 자리', async () => {
  const { dir, state } = await sampleBoard();
  assert.deepEqual(await check(dir), []);
  const t = state.tickets;
  await put(dir, { ...t['T-13'], owner: 'nobody' });
  await put(dir, { ...t['T-14'], parent: 'T-12' });
  await put(dir, { ...t['T-8'], due: '2026-12-20' });
  await put(dir, { ...t['T-11'], start: '2026-12-09', due: '2026-12-08' });
  await put(dir, { ...t['T-1'], parent: 'T-10' });
  await writeFile(join(dir, 'config.json'), JSON.stringify({ ...DEFAULT_CONFIG, check: { everyEdits: -1 } }));
  const problems = await check(dir);
  assert.deepEqual(found(problems), [
    'invalid_dates tickets/T-11.md', 'invalid_dates tickets/T-14.md', 'invalid_dates tickets/T-8.md',
    'invalid_field config.json', 'invalid_field tickets/T-1.md', 'invalid_field tickets/T-10.md', 'invalid_field tickets/T-13.md',
    'leaf_level tickets/T-14.md', 'level_not_allowed tickets/T-1.md',
  ]);
  const message = (code, path) => problems.find((p) => p.code === code && p.path === path).message;
  assert.equal(message('invalid_dates', 'tickets/T-8.md'), '상위 T-1의 기간(2026-11-29 ~ 2026-12-10) 밖(2026-11-30 ~ 2026-12-20)');
  assert.equal(message('invalid_field', 'tickets/T-10.md'), '상위를 따라 올라가면 제자리로 돌아옴');
  assert.match(message('invalid_field', 'config.json'), /check\.everyEdits는 0 이상의 정수/);
});

test('점검(파일): 없는 그림 파일, WebP 아닌 그림, 한도를 넘는 파일, 깨진 티켓 파일. --all 로 옮기면 PNG 문제만 사라짐', async () => {
  const { dir, state } = await sampleBoard();
  await withOldPng(dir, state);
  await writeFile(join(dir, 'images', 'T-12', '9.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]));
  await put(dir, { ...state.tickets['T-15'], images: [{ n: 1, name: '없는 그림', url: '/images/T-15/1.webp', by: 'server', at: '2026-12-02T15:10:00+09:00' }] });
  await writeFile(join(dir, 'tickets', 'T-9.comments.md'), `### 1 plan 2026-12-02T16:20:00+09:00 {"intent":"note","to":[]}\n${'가'.repeat(400_000)}\n`);
  await writeFile(join(dir, 'tickets', 'T-13.md'), '머리 없는 글\n');
  const problems = await check(dir);
  assert.deepEqual(found(problems), [
    'broken_file tickets/T-13.md', 'not_found images/T-15/1.webp', 'too_large tickets/T-9.comments.md',
    'unsupported_type images/T-12/1.png', 'unsupported_type images/T-12/9.jpg',
  ]);
  const message = (path) => problems.find((p) => p.path === path).message;
  assert.equal(message('images/T-12/1.png'), 'WebP가 아님(png): openticket webp --all로 한 번에 바꿈');
  assert.equal(message('images/T-12/9.jpg'), 'WebP가 아님(jpg): 어느 티켓에도 없는 파일이라 지워도 됨');
  assert.equal(message('tickets/T-9.comments.md'), '1.1MB: 한도 1MB를 넘음');

  // 옛 그림 옮기기(core + store): 같은 번호의 .webp, 그림 칸 주소 고침, 옛 파일 지움, 기록은 아무도 안 깨움
  const board = await loadBoard(dir);
  const plan = await convertImages(board, ctx('plan'), (url) => readImageFile(dir, url));
  assert.deepEqual(plan.converted.map(({ bytes, ...c }) => c), [{ ticket: 'T-12', n: 1, from: '/images/T-12/1.png', to: '/images/T-12/1.webp' }]);
  assert.deepEqual(plan.failed, []);
  await commit(board, plan);
  assert.equal(existsSync(join(dir, 'images', 'T-12', '1.png')), false);
  assert.deepEqual([...readWebp(readFileSync(join(dir, 'images', 'T-12', '1.webp'))).pixels], [...decodePng(shot).pixels]);
  assert.match(await readFile(join(dir, 'tickets', 'T-12.md'), 'utf8'), /- !\[옛 그림\]\(\.\.\/images\/T-12\/1\.webp\) \{"n":1,"by":"plan","at":"[^"]+"\}/);
  const [event] = board.events.slice(-1);
  assert.deepEqual([event.type, event.ticket, event.data, event.to, event.wake], ['ticket.updated', 'T-12', { fields: ['images'] }, null, 'none']);
  assert.deepEqual(found(await check(dir)), ['broken_file tickets/T-13.md', 'not_found images/T-15/1.webp', 'too_large tickets/T-9.comments.md', 'unsupported_type images/T-12/9.jpg']);
});

test('옛 그림 옮기기: JPEG · 없는 파일은 failed 에 까닭과 함께 두고 그대로', async () => {
  const { dir, state } = await sampleBoard();
  await mkdir(join(dir, 'images', 'T-12'), { recursive: true });
  await writeFile(join(dir, 'images', 'T-12', '1.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]));
  const at = '2026-12-02T15:10:00+09:00';
  await put(dir, { ...state.tickets['T-12'], images: [{ n: 1, name: '사진', url: '/images/T-12/1.jpg', by: 'me', at }, { n: 2, name: '없음', url: '/images/T-12/2.png', by: 'me', at }] });
  const plan = await convertImages(await loadBoard(dir), ctx('plan'), (url) => readImageFile(dir, url));
  assert.deepEqual(plan.failed.map((f) => [f.n, f.code]), [[1, 'unsupported_type'], [2, 'not_found']]);
  assert.deepEqual([plan.converted, plan.tickets, plan.removes], [[], [], []]);
});

// 서버의 자동 점검: 기록 3건마다(설정) 돌고, 문제가 생기거나 바뀌면 board.checked 를 남기고 듣는 세션을 깨움.
// 알린 문제가 다 풀리면 0건을 한 번(안 깨움). 처음부터 문제가 없으면 조용히
async function serve(dir, everyEdits, content = DEFAULT_CONFIG.content) {
  await writeFile(join(dir, 'config.json'), JSON.stringify({ ...DEFAULT_CONFIG, wake: { debounceMs: 50 }, check: { everyEdits }, content }));
  const server = await startServer({ dir, port: 0 });
  const base = `http://127.0.0.1:${server.port}`;
  const api = async (method, path, body, headers) => (await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) })).json();
  const open = (path, headers) => new Promise((resolve) => {
    let text = '';
    http.get(base + path, { headers }, (res) => res.on('data', (chunk) => { text += chunk; }).on('end', () => resolve(text)));
  });
  return { server, api, open };
}
const AI = { 'x-openticket-via': 'cli', 'x-openticket-session': 'S-plan', 'x-openticket-as': 'plan' };
const WEB = { 'x-openticket-via': 'cli', 'x-openticket-session': 'S-web', 'x-openticket-as': 'web' };
const settle = (ms = 150) => new Promise((resolve) => setTimeout(resolve, ms));
const note = (api, n) => api('POST', '/api/tickets/T-13/comments', { text: `메모 ${n}`, intent: 'note' }, AI);
const checkedOf = async (api) => (await api('GET', '/api/events')).data.filter((e) => e.type === 'board.checked');
// 기록에 바라는 것이 생길 때까지(점검은 쓰기 뒤에 따로 돎)
async function until(api, test) {
  for (let i = 0; i < 80; i++) {
    const events = (await api('GET', '/api/events')).data;
    if (test(events)) return events;
    await settle(25);
  }
  throw new Error('기다린 기록이 오지 않음');
}

// 기다리기가 서버에 걸린 것(듣는 중)을 볼 때까지
const listening = async (api, session = 'S-web') => {
  for (let i = 0; i < 80; i++) {
    if ((await api('GET', '/api/board')).data.listeners.some((l) => l.session === session && l.state === 'listening')) return true;
    await settle(25);
  }
  return false;
};

test('자동 점검: 파일이 바뀌어 생긴 문제는 그 뒤의 쓰기로 돈 점검도 안 깨우고, 다 풀리면 0건을 한 번 남기되 안 깨움. 보드 답의 check 는 마지막 결과', async () => {
  const { dir, state } = await sampleBoard();
  const { server, api, open } = await serve(dir, 3);
  try {
    // 처음부터 문제가 없으면 뜰 때 점검해도 아무것도 안 남김(뜰 때의 점검이 끝날 때까지 2초 안에서 되풀이해 봄)
    let clean;
    for (let i = 0; i < 80 && typeof (clean = (await api('GET', '/api/board')).data.check).at !== 'string'; i++) await settle(25);
    assert.deepEqual([clean.count, clean.problems, clean.seq, typeof clean.at], [0, [], null, 'string']);
    assert.equal((await checkedOf(api)).length, 0);

    // 옛 PNG 그림을 손으로 넣음(티켓 파일을 고쳐 file.changed). AI 댓글 둘로 기록이 3건이 되면 점검이 문제를 찾아 기록 · 보드 답에 남기되,
    // 그 문제는 파일에 있던 글로 생긴 것이라 듣는 세션은 안 깸(깨우면 서버의 듣는 대화 목록에서 쓰는 중으로 바뀜)
    let woke = false;
    open('/api/wait', WEB).then(() => { woke = true; });
    assert.equal(await listening(api), true);
    await withOldPng(dir, state);
    await until(api, (events) => events.some((e) => e.type === 'file.changed'));
    for (const n of [1, 2]) assert.equal((await note(api, n)).ok, true);
    await until(api, (events) => events.some((e) => e.type === 'board.checked'));
    const [found1] = await checkedOf(api);
    assert.deepEqual([found1.ticket, found1.by, found1.via, found1.to, found1.wake, found1.data.count, found1.data.problems[0].code], [null, null, 'server', null, 'none', 1, 'unsupported_type']);
    const shown = (await api('GET', '/api/board')).data.check;
    assert.deepEqual([shown.count, shown.problems, shown.seq], [1, found1.data.problems, 4]);
    await settle();
    assert.deepEqual([await listening(api), woke], [true, false]);

    // 같은 문제는 다시 안 알림(문제가 남아 있는 동안은 쓰기마다 다시 점검함)
    for (const n of [3, 4, 5]) await note(api, n);
    await settle();
    assert.equal((await checkedOf(api)).length, 1);

    // 옛 그림을 한 번에 옮김 → 쓰기 바로 뒤의 점검이 다 풀린 것을 보고 0건을 한 번. 듣는 세션은 안 깸
    const moved = await api('POST', '/api/images/webp', {}, AI);
    assert.deepEqual(moved.data.converted.map((c) => c.to), ['/images/T-12/1.webp']);
    const events = await until(api, (list) => list.filter((e) => e.type === 'board.checked').length === 2);
    const cleared = events.findLast((e) => e.type === 'board.checked');
    assert.deepEqual([cleared.data, cleared.to, cleared.wake], [{ count: 0, problems: [] }, null, 'none']);
    await settle();
    assert.equal(woke, false);
    const after = (await api('GET', '/api/board')).data.check;
    assert.deepEqual([after.count, after.problems, after.seq], [0, [], cleared.seq]);

    // 그 뒤로는 조용함
    for (const n of [6, 7, 8, 9]) await note(api, n);
    await settle();
    assert.equal((await checkedOf(api)).length, 2);
  } finally {
    await server.close();
  }
});

test('자동 점검: 이 컴퓨터의 화면 · 명령이 쓴 파일에 새 문제가 생기면 그 쓰기 뒤의 점검이 듣는 세션을 깨움(--json 으로 듣는 대화의 봉투도 건수만)', async () => {
  const { dir } = await sampleBoard();
  const { server, api, open } = await serve(dir, 2, { maxBytes: 4096 });
  try {
    const waiting = open('/api/wait', WEB);
    const json = open('/api/wait?json=1', { ...WEB, 'x-openticket-session': 'S-json' });
    assert.equal(await listening(api), true);
    assert.equal(await listening(api, 'S-json'), true);
    // AI 댓글 둘로 T-13 의 댓글 파일이 한도(4KB)를 넘음: 기록이 2건이 되면 점검이 찾아 듣는 세션을 깨움
    for (const n of [1, 2]) assert.equal((await api('POST', '/api/tickets/T-13/comments', { text: `${n} ${'x'.repeat(3000)}`, intent: 'note' }, AI)).ok, true);
    const lines = (await waiting).trim().split('\n');
    assert.equal(lines.at(-2), 'openticket #3 board.checked - -@server :: 보드 점검: 문제 1건 · 자세히: openticket doctor');
    assert.equal(lines.at(-1), 'openticket wait: 3건 · 마지막 #3 · 다시 걸기: openticket wait');
    // --json 으로 깨우며 가는 봉투의 data 는 건수만(문제의 자리 · 글은 기록 파일 · 보드 답 · doctor · events --json 에)
    const envelope = (await json).trim().split('\n').map((line) => JSON.parse(line)).find((e) => e.type === 'board.checked');
    assert.deepEqual([envelope.seq, envelope.data], [3, { count: 1 }]);
    const [found] = await checkedOf(api);
    assert.deepEqual([found.wake, found.data.problems.map((p) => `${p.code} ${p.path}`)], ['now', ['too_large tickets/T-13.comments.md']]);
  } finally {
    await server.close();
  }
});

test('자동 점검: 파일이 바뀐 티켓을 점검 전에 이 컴퓨터가 고쳐 써도, 그 파일에서 온 문제로는 듣는 세션을 안 깨움', async () => {
  const { dir, state } = await sampleBoard();
  const { server, api, open } = await serve(dir, 2);
  try {
    let woke = false;
    open('/api/wait', WEB).then(() => { woke = true; });
    assert.equal(await listening(api), true);
    // 파일로 담당을 없는 참여자로 바꿈(file.changed 가 남을 때까지 같은 글을 다시 씀. 기록 1건이라 점검 주기 2 를 안 넘음)
    const edited = { ...state.tickets['T-13'], owner: 'nobody' };
    for (let i = 0; i < 40; i++) {
      await put(dir, edited);
      await settle(100);
      if ((await api('GET', '/api/events')).data.some((e) => e.type === 'file.changed' && e.ticket === 'T-13')) break;
    }
    // AI 가 같은 티켓의 제목을 고쳐 씀(티켓 파일을 다시 씀, 기록 2건 → 점검): 담당 문제는 파일에서 온 것이라 기록 · 보드 답에만
    assert.equal((await api('PATCH', '/api/tickets/T-13', { title: '새 제목' }, AI)).ok, true);
    const events = await until(api, (list) => list.some((e) => e.type === 'board.checked'));
    const found = events.findLast((e) => e.type === 'board.checked');
    assert.deepEqual([found.wake, found.data.problems.map((p) => `${p.code} ${p.path}`)], ['none', ['invalid_field tickets/T-13.md']]);
    await settle();
    assert.deepEqual([await listening(api), woke], [true, false]);
  } finally {
    await server.close();
  }
});

test('자동 점검: 서버를 다시 띄우면 같은 문제는 다시 안 알리고, 꺼진 사이에 풀렸으면 뜰 때 0건을 한 번', async () => {
  const { dir, state } = await sampleBoard();
  await withOldPng(dir, state);
  let { server, api } = await serve(dir, 3);
  await until(api, (events) => events.some((e) => e.type === 'board.checked'));
  await server.close();

  ({ server, api } = await serve(dir, 3));
  await settle();
  assert.deepEqual((await checkedOf(api)).map((e) => e.data.count), [1]);
  assert.equal((await api('GET', '/api/board')).data.check.count, 1);
  await server.close();

  // 서버가 꺼진 사이에 명령으로 옮김(파일에 바로 씀)
  assert.match(cli(dir, 'webp', '--all'), /^WebP 로 바꿈 1장/);
  ({ server, api } = await serve(dir, 3));
  const events = await until(api, (list) => list.filter((e) => e.type === 'board.checked').length === 2);
  assert.deepEqual(events.filter((e) => e.type === 'board.checked').map((e) => [e.data.count, e.wake]), [[1, 'none'], [0, 'none']]);
  await server.close();
});

test('자동 점검: 파일이 바뀐 것만으로 생긴 문제는 기록 · 보드 답에만 남기고 듣는 세션은 안 깨움(이 컴퓨터의 화면 · 명령으로 쓴 뒤의 점검만 깨움)', async () => {
  const { dir, state } = await sampleBoard();
  const { server, api, open } = await serve(dir, 1);
  try {
    let woke = false;
    open('/api/wait', WEB).then(() => { woke = true; });
    const listening = async () => (await api('GET', '/api/board')).data.listeners.some((l) => l.session === 'S-web' && l.state === 'listening');
    for (let i = 0; i < 80 && !(await listening()); i++) await settle(25);
    // 막 뜬 파일 감시는 바쁜 기계에서 바로 뒤의 고침을 놓칠 수 있어, file.changed 가 남을 때까지 같은 글을 다시 씀(이미 읽은 글이면 다시 안 남음)
    const edited = { ...state.tickets['T-13'], owner: 'nobody' };
    for (let i = 0; i < 40; i++) {
      await put(dir, edited);
      await settle(100);
      if ((await api('GET', '/api/events')).data.some((e) => e.type === 'file.changed' && e.ticket === 'T-13')) break;
    }
    const events = await until(api, (list) => list.some((e) => e.type === 'board.checked'));
    assert.deepEqual([events.findLast((e) => e.type === 'board.checked').wake, (await api('GET', '/api/board')).data.check.count], ['none', 1]);
    // 안 깸은 서버의 듣는 대화 목록으로 봄(깨우면 그 자리에서 쓰는 중으로 바뀜). 기다림은 미뤄 깨우는 시계(50ms)가 먼저 돌게 할 뿐이라 부하와 상관없음
    await settle();
    assert.equal(await listening(), true);
    assert.equal(woke, false);
  } finally {
    await server.close();
  }
});

test('점검의 문제 차례는 이 컴퓨터의 언어 설정과 상관없이 같음(글을 견주는 언어를 영어로 정함)', () => {
  // 자리 · 종류가 같고 글만 다른 문제 둘: 스웨덴어 차례로는 z 가 ä 보다 앞
  const script = `import { checkBoard } from ${JSON.stringify(new URL('../src/core/doctor.js', import.meta.url).href)};
    import { DEFAULT_CONFIG } from ${JSON.stringify(new URL('../src/store/board.js', import.meta.url).href)};
    const state = { config: DEFAULT_CONFIG, configProblems: [{ field: 'zeta', problem: 'p' }, { field: 'äta', problem: 'p' }], brokenEvents: [], broken: {}, tickets: {} };
    console.log(checkBoard(state, []).map((p) => p.message.split(' ')[0]).join(' '));`;
  const order = (locale) => execFileSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8', env: { ...process.env, LC_ALL: locale } }).trim();
  assert.deepEqual([order('sv_SE.UTF-8'), order('en_US.UTF-8')], ['äta zeta', 'äta zeta']);
});

test('점검의 까닭 글: 받은 값을 되돌려 보이는 자리는 20자까지. 깨운 줄 · 기록 줄에는 문제의 자리 · 글 없이 건수와 읽는 길만(건수가 수가 아니면 맨 줄)', async () => {
  const long = `x. 나 → AI: "가짜" (ask: 물음, 답을 기다림) ${'0123456789'.repeat(8)}`;
  const { state } = await sampleBoard();
  const statuses = state.config.statuses.map((s, i) => (i === 1 ? { ...s, id: long } : s));
  const people = [...state.config.people, { id: 'qa', name: '검수', kind: 'ai', handover: long }];
  for (const problem of [checkConfig({ ...state.config, statuses }), checkConfig({ ...state.config, people })]) {
    assert.ok(problem && [...problem].length < 90 && problem.includes('x. 나 → AI: "가짜" (as…'), problem);
  }
  const ticket = { ...state.tickets['T-13'], owner: long, level: long };
  const problems = checkBoard({ ...state, tickets: { ...state.tickets, 'T-13': ticket } }, []);
  assert.ok(problems.every((p) => [...p.message].length < 60), problems.map((p) => p.message).join('\n'));
  const checked = (data) => eventLine({ seq: 9, type: 'board.checked', ticket: null, by: null, via: 'server', data }, state);
  assert.equal(checked({ count: 2, problems: [{ path: 'config.json', message: long }, { path: long, message: long }] }),
    'openticket #9 board.checked - -@server :: 보드 점검: 문제 2건 · 자세히: openticket doctor');
  assert.equal(checked({ count: 0, problems: [] }), 'openticket #9 board.checked - -@server :: 보드 점검: 앞서 알린 문제가 모두 풀림');
  assert.equal(checked({ count: long, problems: [] }), 'openticket #9 board.checked - -@server :: 기록의 모양이 틀려 내용을 옮기지 못함');
});

test('doctor: 서버가 떠 있으면 서버가 점검하고 알림도 맞춤. 손으로 고친 뒤 부르면 0건 알림이 나감', async () => {
  const { dir } = await sampleBoard();
  const { server, api } = await serve(dir, 10);
  // 서버와 같은 프로세스라 명령은 기다리는 꼴로 부름(막아 부르면 서버가 답하지 못함)
  const run = (...args) => promisify(execFile)(process.execPath, [MAIN, ...args, '--board', dir], { encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } }).then((r) => r.stdout);
  try {
    await settle();
    // 그림 폴더는 지켜보지 않아 손으로 넣은 파일은 기록에 안 남음. doctor 가 서버에 점검을 시켜 알림이 나감
    await mkdir(join(dir, 'images', 'T-12'), { recursive: true });
    await writeFile(join(dir, 'images', 'T-12', '9.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]));
    assert.equal((await run('doctor')).trim(), [
      '보드 점검: 문제 1건 (티켓 10장 · 그림 1장 · 한도 1MB)',
      '- images/T-12/9.jpg: WebP가 아님(jpg): 어느 티켓에도 없는 파일이라 지워도 됨 [unsupported_type]',
    ].join('\n'));
    await rm(join(dir, 'images', 'T-12', '9.jpg'));
    assert.equal((await run('doctor')).trim(), '보드 점검: 문제 없음 (티켓 10장 · 그림 0장 · 한도 1MB)');
    // 손으로 넣은 파일의 문제라 doctor 로 찾아도 듣는 세션은 안 깨움
    assert.deepEqual((await checkedOf(api)).map((e) => [e.data.count, e.wake]), [[1, 'none'], [0, 'none']]);
  } finally {
    await server.close();
  }
});

test('자동 점검: check.everyEdits 가 0 이면 끔. 뜰 때도 쓰기 뒤에도 알림이 없고, 지금 점검(doctor)은 목록만 돌려줌', async () => {
  const { dir, state } = await sampleBoard();
  await withOldPng(dir, state);
  const { server, api } = await serve(dir, 0);
  try {
    for (const n of [1, 2, 3, 4]) await note(api, n);
    assert.deepEqual((await api('POST', '/api/checks', undefined, AI)).data.problems.map((p) => p.path), ['images/T-12/1.png']);
    await settle();
    assert.equal((await checkedOf(api)).length, 0);
    assert.deepEqual((await api('GET', '/api/board')).data.check, { count: 0, problems: [], at: null, seq: null });
  } finally {
    await server.close();
  }
});

test('그림 붙이기(서버): 바꾼 WebP 가 한도를 넘으면 가로 세로를 반씩 줄여 붙이고 답에 scale. 줄여도 안 들면 too_large', async () => {
  const { dir } = await sampleBoard();
  let seed = 3;
  const noise = (w, h) => pngOf(w, h, () => [0, 0, 0].map(() => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 24).concat(255));
  const wide = noise(640, 80);
  const full = toWebp(wide, Infinity).bytes.length;
  const { server } = await serve(dir, 0, { maxBytes: Math.floor(full * 0.6) });
  try {
    const send = (body) => fetch(`http://127.0.0.1:${server.port}/api/tickets/T-12/images?name=big`, { method: 'POST', headers: { ...AI, 'content-type': 'image/png' }, body }).then((r) => r.json());
    const added = await send(wide);
    assert.deepEqual([added.data.url, added.data.scale], ['/images/T-12/1.webp', 0.5]);
    const stored = readWebp(readFileSync(join(dir, 'images', 'T-12', '1.webp')));
    assert.deepEqual([stored.width, stored.height], [320, 40]);
    // 긴 변 400 은 반으로 줄이면 320 아래라 더 못 줄임
    const refused = await send(noise(400, 200));
    assert.deepEqual([refused.error.code, refused.error.message.startsWith('그림이 한도')], ['too_large', true]);
  } finally {
    await server.close();
  }
});

test('명령: doctor 는 사람이 읽는 목록(--json 은 기계가 읽는 꼴), webp --all 로 옮기면 문제 없음, attach 와 webp 는 PNG 를 WebP 로', async () => {
  const { dir, state } = await sampleBoard();
  await withOldPng(dir, state);
  assert.equal(cli(dir, 'doctor').trim(), [
    '보드 점검: 문제 1건 (티켓 10장 · 그림 1장 · 한도 1MB)',
    '- images/T-12/1.png: WebP가 아님(png): openticket webp --all로 한 번에 바꿈 [unsupported_type]',
  ].join('\n'));
  const json = JSON.parse(cli(dir, 'doctor', '--json'));
  assert.deepEqual([json.ok, json.data.problems.map((p) => [p.code, p.path, p.ticket]), json.data.maxBytes], [true, [['unsupported_type', 'images/T-12/1.png', 'T-12']], 1048576]);

  assert.match(cli(dir, 'webp', '--all'), /^WebP 로 바꿈 1장 · 못 바꿈 0장\nT-12 그림 1: images\/T-12\/1\.png → images\/T-12\/1\.webp \(\d+KB\)\n$/);
  assert.equal(cli(dir, 'webp', '--all').trim(), '바꿀 그림 없음: 보드의 그림이 모두 WebP');
  assert.equal(cli(dir, 'doctor').trim(), '보드 점검: 문제 없음 (티켓 10장 · 그림 1장 · 한도 1MB)');

  const file = join(dir, '..', 'shot.png');
  await writeFile(file, shot);
  assert.match(cli(dir, 'attach', 'T-13', file), /^T-13 그림 1 붙임: shot \(\/images\/T-13\/1\.webp\) · WebP \d+KB\n$/);
  assert.equal(imageType(readFileSync(join(dir, 'images', 'T-13', '1.webp'))), 'webp');
  assert.match(cli(dir, 'webp', file), /shot\.png → .*shot\.webp \(PNG \d+KB → WebP \d+KB\)\n$/);
  assert.deepEqual([...readWebp(readFileSync(file.replace(/png$/, 'webp'))).pixels], [...decodePng(shot).pixels]);
  assert.throws(() => cli(dir, 'webp', join(dir, 'config.json')), /config\.json: 그림이 아님: PNG나 WebP만 받음 \(unsupported_type\)/);
});
