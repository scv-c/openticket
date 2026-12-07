import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng } from '../src/core/png.js';
import { encodeWebp } from '../src/core/webp.js';
import { listenFrom } from '../src/server/http.js';
import { shellWord, startServer } from '../src/server/server.js';
import { DEFAULT_CONFIG, DEFAULT_LOCAL, initBoard, loadBoard } from '../src/store/board.js';
import { appendLocalEvents, pngOf, sampleBoard, tempDir, writeListeners } from './helpers.js';
import { readWebp } from './webp-reader.js';

// 한 바퀴: 사람이 옮기거나 댓글을 달면 → 기록 → 듣는 세션의 기다리기가 줄을 찍고 끝남 → AI 가 고치면 SSE 로 나감
const { dir, state } = await sampleBoard();
await writeFile(join(dir, 'config.json'), JSON.stringify({ ...DEFAULT_CONFIG, sprints: state.config.sprints, wake: { debounceMs: 50 } }));
// 7일 넘게 안 건 세션은 서버가 뜰 때 듣는 세션 목록에서 빠짐
const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString();
await writeListeners(dir, [
  { session: 'S-old', as: 'legal', mode: 'once', state: 'resting', since: daysAgo(8) },
  { session: 'S-recent', as: 'legal', mode: 'once', state: 'resting', since: daysAgo(6) },
]);
const server = await startServer({ dir, port: 0 });
const base = `http://127.0.0.1:${server.port}`;
test.after(() => server.close());

const api = async (method, path, body, headers = { 'x-openticket-via': 'browser' }) => {
  const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  return res.json();
};

// 오래 걸리는 GET(wait, stream)의 몸통을 모음. until 이 참이 되면 끊음. ready 는 서버가 그 기다리기 · 줄을 받아 들인 때(첫 답이 옴)
function open(path, headers, until) {
  let opened;
  const ready = new Promise((resolve) => (opened = resolve));
  const done = new Promise((resolve) => {
    let text = '';
    const req = http.get(base + path, { headers }, (res) => {
      opened();
      res.on('data', (chunk) => {
        text += chunk;
        if (until?.(text)) req.destroy();
      });
      res.on('end', () => resolve(text));
      res.on('close', () => resolve(text));
    });
  });
  return Object.assign(done, { ready });
}

const PLAN = { 'x-openticket-via': 'cli', 'x-openticket-session': 'S-plan', 'x-openticket-as': 'plan' };
// 화면 파일의 정책: 스크립트 · 그림 · 글꼴 · 요청은 같은 출처의 것만, style 요소는 같은 출처의 파일만 · style 속성은 받음, 틀 안에 안 그려짐
const PAGE_POLICY = "default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; frame-ancestors 'none'";

test('사람이 카드를 옮기면 plan 의 기다리기가 규격 모양의 줄을 찍고 끝남', async () => {
  const waiting = open('/api/wait', PLAN);
  await waiting.ready;
  const moved = await api('POST', '/api/tickets/T-12/move', { status: 'review' });
  assert.equal(moved.ok, true);
  assert.equal(moved.data.ticket.status, 'review');
  const lines = (await waiting).trim().split('\n');
  assert.match(lines[0], /^openticket #1 ticket\.moved T-12 me@browser :: 나: "로그인 화면 기획" 진행 중 → 확인 필요$/);
  assert.equal(lines.at(-1), 'openticket wait: 1건 · 마지막 #1 · 다시 걸기: openticket wait');
  const board = await api('GET', '/api/board');
  assert.equal(board.data.listeners.find((l) => l.session === 'S-plan').state, 'writing');
  assert.deepEqual(board.data.listeners.map((l) => l.session).filter((s) => s !== 'S-plan'), ['S-recent']);
});

test('사람의 댓글은 바로 깨우고, AI 가 명령으로 단 댓글은 SSE 로만 나감', async () => {
  const waiting = open('/api/wait', { ...PLAN, 'x-openticket-as': '' });
  await waiting.ready;
  await api('POST', '/api/tickets/T-12/comments', { text: '버튼 글만 줄여 주세요', intent: 'ask', to: ['plan'] });
  assert.match(await waiting, /comment\.added T-12 me@browser :: 나 → 기획자: "버튼 글만 줄여 주세요" \(ask: 물음, 답을 기다림\)/);

  const stream = open('/api/stream', {}, (text) => text.includes('comment.added'));
  await stream.ready;
  const reply = await api('POST', '/api/tickets/T-12/comments', { text: '줄였어요', intent: 'note', to: ['me'], replyTo: 5 }, PLAN);
  assert.equal(reply.data.n, 6);
  const sse = await stream;
  assert.match(sse, /^data: \{"kind":"hello","spec":2,"lastSeq":2\}/);
  const event = JSON.parse(sse.split('\n').find((line) => line.includes('comment.added')).slice(6)).event;
  assert.deepEqual([event.seq, event.by, event.via, event.to, event.wake], [3, 'plan', 'cli', null, 'none']);
  assert.equal((await api('GET', '/api/pointer')).data.plan.ticket, 'T-12');
});

test('오류의 모양과 막는 것: 반려 이유, 칸 값, 다른 사이트에서 온 요청', async () => {
  assert.equal((await api('POST', '/api/tickets/T-15/move', { status: 'doing' })).error.code, 'reason_required');
  assert.equal((await api('PATCH', '/api/tickets/T-13', { due: '12-11' })).error.code, 'invalid_field');
  assert.equal((await api('GET', '/api/tickets/T-99')).error.code, 'not_found');
  const foreign = await api('POST', '/api/tickets/T-12/comments', { text: 'x' }, { origin: 'http://evil.example' });
  assert.equal(foreign.error.code, 'bad_request');
});

// 규격 Ⅳ-4 의 실제 예: T-13 마감을 12-11 로 늦추면 맞닿아 있던 T-10, T-1 이 따라 늘고, 12-12 로 잡아 둔 M-1 은 그대로
test('날짜: 화면에서 고치면 needs_confirm 과 changes, dryRun 은 안 씀, confirm 을 붙여 다시 보내면 ticket.rescheduled', async () => {
  const changes = [{ id: 'T-10', field: 'due', from: '2026-12-10', to: '2026-12-11' }, { id: 'T-1', field: 'due', from: '2026-12-10', to: '2026-12-11' }];
  const asked = await api('PATCH', '/api/tickets/T-13', { due: '2026-12-11' });
  assert.deepEqual([asked.error.code, asked.error.details], ['needs_confirm', { kinds: ['cascadeDates'], changes }]);
  const dry = await api('PATCH', '/api/tickets/T-13', { due: '2026-12-11', confirm: ['cascadeDates'], dryRun: true });
  assert.deepEqual([dry.data.ticket.due, dry.data.changes], ['2026-12-11', changes]);
  assert.equal((await api('GET', '/api/tickets/T-10')).data.due, '2026-12-10');
  const done = await api('PATCH', '/api/tickets/T-13', { due: '2026-12-11', confirm: ['cascadeDates'] });
  assert.deepEqual(done.data.changes, changes);
  const [event] = (await api('GET', '/api/events?ticket=T-13')).data.slice(-1);
  assert.deepEqual([event.type, event.data], ['ticket.rescheduled', { due: ['2026-12-10', '2026-12-11'], changes }]);
  assert.match(await readFile(join(dir, 'tickets', 'T-1.md'), 'utf8'), /^due: 2026-12-11$/m);
  assert.equal((await api('GET', '/api/tickets/M-1')).data.due, '2026-12-12');
});

test('그림: PNG 를 받아 WebP 로 바꿔 images/T-12/1.webp 에 두고 티켓의 그림 절에. WebP 는 그대로, JPEG · 그림 아닌 것 · 10MB 넘음은 막음', async () => {
  const png = pngOf(40, 30, (x, y) => [x * 6, y * 8, 100, 255]);
  const send = (body, type, name = '로그인 첫 화면') => fetch(`${base}/api/tickets/T-12/images?name=${encodeURIComponent(name)}`, { method: 'POST', headers: { ...PLAN, 'content-type': type }, body }).then((r) => r.json());
  const added = await send(png, 'image/png');
  assert.deepEqual([added.data.n, added.data.name, added.data.url, added.data.by, added.data.scale], [1, '로그인 첫 화면', '/images/T-12/1.webp', 'plan', undefined]);
  const res = await fetch(`${base}/images/T-12/1.webp`);
  assert.equal(res.headers.get('content-type'), 'image/webp');
  assert.deepEqual([...readWebp(Buffer.from(await res.arrayBuffer())).pixels], [...decodePng(png).pixels]);
  assert.match(await readFile(join(dir, 'tickets', 'T-12.md'), 'utf8'), /## images\n- !\[로그인 첫 화면\]\(\.\.\/images\/T-12\/1\.webp\) \{"n":1,"by":"plan","at":"[^"]+"\}\n/);

  const webp = encodeWebp(decodePng(png));
  assert.equal((await send(webp, 'image/webp', '그대로')).data.url, '/images/T-12/2.webp');
  assert.deepEqual(Buffer.from(await (await fetch(`${base}/images/T-12/2.webp`)).arrayBuffer()), webp);
  const jpeg = await send(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]), 'image/jpeg');
  assert.deepEqual([jpeg.error.code, jpeg.error.message], ['unsupported_type', 'JPEG 그림은 WebP로 바꾸지 못함: PNG나 WebP로 보내 주세요']);
  assert.equal((await send(Buffer.from('<html>'), 'image/png')).error.code, 'unsupported_type');
  assert.equal((await send(png, 'text/plain')).error.code, 'unsupported_type');
  assert.equal((await send(Buffer.alloc(10 * 1024 * 1024 + 1), 'image/png')).error.code, 'too_large');
  assert.equal((await api('GET', '/api/events?ticket=T-12')).data.at(-1).type, 'image.added');
});

test('정하실 것 · 요청 · 보관: 올리고 고르면 처리됨, 내 차례 수, 보관한 티켓은 보드 답에서 빠짐', async () => {
  const decision = { ask: '어느 쪽으로 만들까요?', options: [{ key: 'A', name: '한 장', recommended: true }, { key: 'B', name: '두 장' }] };
  assert.equal((await api('PUT', '/api/tickets/T-13/decision', decision, { ...PLAN, 'x-openticket-as': 'web' })).data.askedBy, 'web');
  const waiting = await api('GET', '/api/requests?to=me&state=waiting');
  assert.ok(waiting.data.some((r) => r.id === 'T-13:decision' && r.kind === 'choose'));
  const before = (await api('GET', '/api/board')).data.myTurnCount;
  assert.equal((await api('POST', '/api/tickets/T-13/decision/pick', { key: 'B' })).data.picked, 'B');
  assert.equal((await api('GET', '/api/board')).data.myTurnCount, before - 1);
  assert.equal((await api('GET', '/api/requests?state=later')).error.code, 'bad_request');

  assert.equal((await api('PATCH', '/api/tickets/T-9', { archived: true })).data.ticket.archivedAt !== null, true);
  assert.equal((await api('GET', '/api/board')).data.tickets.some((c) => c.id === 'T-9'), false);
  assert.equal((await api('GET', '/api/tickets/T-9')).data.status, 'done');
});

test('들여오기: 담당 역할이 듣고 있어도 깨우지 않음(to null · wake none), 기록에 imported, 화면 줄로는 나감', async () => {
  const WEB = { 'x-openticket-via': 'cli', 'x-openticket-session': 'S-web', 'x-openticket-as': 'web' };
  // 앞 시험에서 웹 몫으로 남은 사람의 글은 먼저 받아 둠(웹으로 듣기를 걸면 곧바로 받으므로)
  if ((await api('GET', '/api/board')).data.waiting.web) await open('/api/wait', WEB);
  const waiting = open('/api/wait', WEB);
  const stream = open('/api/stream', {}, (text) => text.includes('"imported":true'));
  await Promise.all([waiting.ready, stream.ready]);
  const result = await api('POST', '/api/imports', [{ ref: 'reset', level: 'task', title: '비밀번호 찾기', parent: 'T-10', owner: 'web' }]);
  assert.deepEqual(result.data.created.map((c) => c.ref), ['reset']);
  assert.match(await stream, /"type":"ticket\.created"/);
  const woke = await Promise.race([waiting.then(() => true), new Promise((resolve) => setTimeout(() => resolve(false), 300))]);
  assert.equal(woke, false);
  const [event] = (await api('GET', `/api/events?ticket=${result.data.created[0].id}`)).data;
  assert.deepEqual([event.type, event.by, event.to, event.wake, event.data.imported], ['ticket.created', 'me', null, 'none', true]);
  assert.equal((await api('POST', '/api/imports', { ref: 'x' })).error.code, 'bad_request');
});

test('POST /api/tickets/<id>/answer: 사람이 대화에서 한 답을 옮겨 적으면 그 사람의 답글로 달리고 물음이 내 차례에서 빠짐', async () => {
  const answered = await api('POST', '/api/tickets/T-14/answer', { n: 1, text: '내일 드릴게요' }, PLAN);
  assert.deepEqual([answered.data.by, answered.data.writtenBy, answered.data.replyTo, answered.data.to], ['me', 'plan', 1, ['legal']]);
  assert.equal((await api('GET', '/api/requests?to=me&state=waiting')).data.some((r) => r.id === 'T-14:c1'), false);
  assert.equal((await api('POST', '/api/tickets/T-14/answer', { n: 1 }, PLAN)).error.code, 'invalid_field');
});

test('화면 파일: 글꼴은 font/woff2 에 한 주 캐시와 ETag, 같은 것을 다시 물으면 304. 허가 글은 글. 글꼴 밖의 화면 파일은 늘 새로', async () => {
  const path = `${base}/fonts/woff2-dynamic-subset/PretendardVariable.subset.90.woff2`;
  const font = await fetch(path);
  const etag = font.headers.get('etag');
  assert.deepEqual([font.status, font.headers.get('content-type'), font.headers.get('cache-control'), /^W\/"\d+-\d+"$/.test(etag ?? '')],
    [200, 'font/woff2', 'public, max-age=604800', true]);
  assert.ok((await font.arrayBuffer()).byteLength > 0);
  const again = await fetch(path, { headers: { 'if-none-match': etag } });
  assert.deepEqual([again.status, again.headers.get('etag'), (await again.arrayBuffer()).byteLength], [304, etag, 0]);
  const license = await fetch(`${base}/fonts/LICENSE.txt`);
  assert.deepEqual([license.headers.get('content-type'), license.headers.get('cache-control')], ['text/plain; charset=utf-8', 'public, max-age=604800']);
  await license.text();
  const page = await fetch(`${base}/app.js`);
  assert.deepEqual([page.headers.get('content-type'), page.headers.get('cache-control'), page.headers.get('etag')], ['text/javascript; charset=utf-8', null, null]);
  await page.text();
  const index = await fetch(`${base}/`);
  assert.equal(index.headers.get('content-security-policy'), PAGE_POLICY);
  await index.text();
  assert.deepEqual((await api('GET', '/api/board')).data.delivery,
    { defaultSession: null, defaultMode: 'session', allowed: false, fileMode: 'session', hasLlmCommand: false, hasApiUrl: false });
});

test('파일을 직접 고쳐도 같은 날짜 셈: 맞닿은 상위가 따라 바뀌고 file.changed 의 changes 에', async () => {
  const path = join(dir, 'tickets', 'T-11.md');
  await writeFile(path, (await readFile(path, 'utf8')).replace('due: 2026-12-08', 'due: 2026-12-09'));
  let event;
  for (let i = 0; i < 40 && !event; i++) {
    await new Promise((resolve) => setTimeout(resolve, 50));
    event = (await api('GET', '/api/events?ticket=T-11')).data.find((e) => e.type === 'file.changed');
  }
  assert.deepEqual(event.data, { path: 'tickets/T-11.md', changes: [{ id: 'T-8', field: 'due', from: '2026-12-08', to: '2026-12-09' }] });
  assert.match(await readFile(join(dir, 'tickets', 'T-8.md'), 'utf8'), /^due: 2026-12-09$/m);
});

test('화면 파일의 정책: 바깥 주소로 그림 · 요청 · 글꼴을 보내지 못함(같은 출처만, style 속성은 받음). 다른 출처의 페이지 틀(frame) 안에 그려지지 않음', async () => {
  for (const path of ['/', '/detail.html', '/gantt.html', '/people.html', '/app.js']) {
    const page = await fetch(base + path);
    assert.deepEqual([page.status, page.headers.get('content-security-policy'), page.headers.get('x-frame-options')], [200, PAGE_POLICY, 'DENY'], path);
    await page.text();
  }
});

test('화면 파일의 모든 답에 정책 머리글(글꼴 답, 없는 파일의 404 도). 글꼴의 캐시 머리글은 받은 파일이 글꼴 묶음일 때만, 전과 같게', async () => {
  const POLICY = [PAGE_POLICY, 'DENY'];
  const policy = (res) => [res.headers.get('content-security-policy'), res.headers.get('x-frame-options')];
  for (const path of ['/fonts/..%2f/people.html', '/fonts/..%2Fdetail.html']) {
    const page = await fetch(base + path);
    assert.deepEqual([page.status, ...policy(page), page.headers.get('cache-control'), page.headers.get('etag')], [200, ...POLICY, null, null], path);
    assert.match(await page.text(), /^<!doctype html>/i, path);
  }
  const font = await fetch(`${base}/fonts/woff2-dynamic-subset/PretendardVariable.subset.90.woff2`);
  const etag = font.headers.get('etag');
  assert.deepEqual([font.status, ...policy(font), font.headers.get('cache-control'), /^W\/"\d+-\d+"$/.test(etag ?? '')], [200, ...POLICY, 'public, max-age=604800', true]);
  await font.arrayBuffer();
  const again = await fetch(font.url, { headers: { 'if-none-match': etag } });
  assert.deepEqual([again.status, ...policy(again), again.headers.get('cache-control'), again.headers.get('etag')], [304, ...POLICY, 'public, max-age=604800', etag]);
  await again.arrayBuffer();
  const missing = await fetch(`${base}/없는-화면.html`);
  assert.deepEqual([missing.status, ...policy(missing)], [404, ...POLICY]);
  await missing.text();
});

test('가리키기는 있는 티켓만: 물려받은 이름이나 글이 아닌 값은 not_found 이고 가리키기는 그대로', async () => {
  const before = (await api('GET', '/api/pointer')).data;
  for (const ticket of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 12, ['T-12']]) {
    assert.equal((await api('PUT', '/api/pointer', { ticket })).error?.code, 'not_found', JSON.stringify(ticket));
  }
  assert.deepEqual((await api('GET', '/api/pointer')).data, before);
  assert.equal((await api('PUT', '/api/pointer', { ticket: 'T-13' })).data.me.ticket, 'T-13');
  assert.equal((await api('PUT', '/api/pointer', { ticket: null })).data.me.ticket, null);
});

test('듣는 자리는 늘 127.0.0.1: 포트는 0~65535 의 정수만 받음. config.local.json 의 port 가 정수가 아니면 기본값으로 읽음', async () => {
  for (const port of [{ port: 0, host: '::1' }, '0', -1, 65536, 1.5, null]) {
    const other = http.createServer();
    try {
      await assert.rejects(listenFrom(other, port), { code: 'bad_request' }, JSON.stringify(port));
      assert.equal(other.listening, false);
    } finally {
      if (other.listening) other.close();
    }
  }
  const free = http.createServer();
  await listenFrom(free, 0);
  assert.equal(free.address().address, '127.0.0.1');
  await new Promise((resolve) => free.close(resolve));

  const { dir: board } = await sampleBoard();
  const portOf = async (port) => {
    await writeFile(join(board, 'config.local.json'), JSON.stringify({ ...DEFAULT_LOCAL, port }));
    return (await loadBoard(board)).local.port;
  };
  assert.deepEqual([await portOf({ port: 4803, host: '::1' }), await portOf('4803'), await portOf(-1), await portOf(4803), await portOf(0)], [4519, 4519, 4519, 4803, 0]);
});

// 머리글을 그대로 보내는 GET(브라우저가 붙이는 Sec-Fetch-* 를 흉내 냄)
const getRaw = (url, headers = {}) => new Promise((resolve, reject) => {
  http.get(url, { headers }, (res) => {
    let body = '';
    res.setEncoding('latin1');
    res.on('data', (chunk) => (body += chunk));
    res.on('end', () => resolve({ status: res.statusCode, body, headers: res.headers }));
  }).on('error', reject);
});

test('다른 출처의 페이지가 시킨 요청(Sec-Fetch-Site 가 same-origin · none 이 아님)은 무엇이 있든 같은 bad_request. 화면 파일을 여는 맨 위 이동은 받음', async () => {
  const { dir: board } = await sampleBoard();
  const own = await startServer({ dir: board, port: 0 });
  try {
    const url = `http://127.0.0.1:${own.port}`;
    const png = pngOf(8, 8, () => [10, 20, 30, 255]);
    await fetch(`${url}/api/tickets/T-12/images?name=x`, { method: 'POST', headers: { 'content-type': 'image/png' }, body: png });
    const targets = ['/api/tickets/T-12', '/api/tickets/T-99', '/images/T-12/1.webp', '/images/T-12/9.webp', '/api/board'];
    const refused = [];
    for (const site of ['cross-site', 'same-site']) {
      for (const path of targets) refused.push(await getRaw(url + path, { 'sec-fetch-site': site, 'sec-fetch-mode': 'no-cors', 'sec-fetch-dest': 'image' }));
      refused.push(await getRaw(`${url}/detail.html?id=T-12`, { 'sec-fetch-site': site, 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'iframe' }));
      refused.push(await getRaw(`${url}/api/board`, { 'sec-fetch-site': site, 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document' }));
    }
    assert.deepEqual(new Set(refused.map((r) => `${r.status} ${r.body}`)).size, 1);
    assert.equal(refused[0].status, 400);
    for (const site of ['same-origin', 'none', undefined]) {
      const headers = site ? { 'sec-fetch-site': site, 'sec-fetch-mode': 'no-cors', 'sec-fetch-dest': 'image' } : {};
      const answers = [];
      for (const path of targets.slice(0, 4)) answers.push((await getRaw(url + path, headers)).status);
      assert.deepEqual(answers, [200, 404, 200, 404], String(site));
    }
    const opened = await getRaw(`${url}/detail.html?id=T-12`, { 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document' });
    assert.match(opened.body, /^<!doctype html>/i);
  } finally {
    await own.close();
  }
});

test('모든 답에 Cross-Origin-Resource-Policy: same-origin(JSON 답과 오류, 그림, 화면 파일과 없는 파일, 실시간 줄)', async () => {
  const policy = async (path, headers) => (await getRaw(base + path, headers)).headers['cross-origin-resource-policy'];
  const stream = await new Promise((resolve) => {
    const req = http.get(`${base}/api/stream`, (res) => {
      resolve(res.headers['cross-origin-resource-policy']);
      req.destroy();
    });
  });
  const answers = [stream];
  for (const path of ['/api/board', '/api/tickets/T-99', '/images/T-12/1.webp', '/images/T-12/99.webp', '/', '/app.js', '/없는-화면.html', '/fonts/LICENSE.txt']) answers.push(await policy(path));
  assert.deepEqual(answers, Array(9).fill('same-origin'));
});

test('글 하나는 보드의 한도(content.maxBytes)까지: 넘는 글이 든 쓰기는 too_large 이고 아무것도 안 씀', async () => {
  const { dir: board } = await sampleBoard();
  const config = JSON.parse(await readFile(join(board, 'config.json'), 'utf8'));
  await writeFile(join(board, 'config.json'), JSON.stringify({ ...config, content: { maxBytes: 1000 } }));
  const own = await startServer({ dir: board, port: 0 });
  try {
    const send = (method, path, body) => fetch(`http://127.0.0.1:${own.port}${path}`, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((res) => res.json());
    const comments = () => readFile(join(board, 'tickets', 'T-12.comments.md'), 'utf8');
    const before = [await comments(), await readFile(join(board, 'tickets', 'T-12.md'), 'utf8')];
    assert.equal((await send('POST', '/api/tickets/T-12/comments', { text: '가'.repeat(334), intent: 'note' })).error?.code, 'too_large');
    assert.equal((await send('PATCH', '/api/tickets/T-12', { steps: [{ text: 'x'.repeat(1001), done: false }] })).error?.code, 'too_large');
    assert.deepEqual([await comments(), await readFile(join(board, 'tickets', 'T-12.md'), 'utf8')], before);
    assert.equal((await send('POST', '/api/tickets/T-12/comments', { text: 'x'.repeat(1000), intent: 'note' })).ok, true);
  } finally {
    await own.close();
  }
});

test('기록에 종류가 물려받는 이름(__proto__)인 줄이 있어도 기다리기는 그 줄(종류 토막은 -)을 찍고 맺는 줄로 끝남', async () => {
  const { dir: board } = await sampleBoard();
  const event = { seq: 1, at: '2026-12-03T11:00:00+09:00', type: '__proto__', ticket: 'T-12', by: 'me', via: 'browser', session: null, to: null, for: ['plan'], wake: 'now', data: {} };
  await appendLocalEvents(board, [event]);
  const own = await startServer({ dir: board, port: 0 });
  try {
    const lines = await (await fetch(`http://127.0.0.1:${own.port}/api/wait`, { headers: PLAN })).text();
    assert.match(lines, /^openticket #1 - T-12 me@browser :: 나: "로그인 화면 기획"\n(.*\n)*openticket wait: \d+건 · 마지막 #\d+ · 다시 걸기: openticket wait\n$/);
  } finally {
    await own.close();
  }
});

test('기록의 모양이 틀린 줄이 섞여도: 봉투의 꼴이 틀린 줄(종류 · 티켓이 글이 아님)은 깨진 줄로 빼고, 글로 못 옮기는 줄은 맨 줄로 찍고, 같은 묶음의 물음도 찍은 뒤 받은 표시를 올림', async () => {
  const shapes = [
    ['ticket.updated', 'T-12', { fields: 'x' }], ['comment.added', 'T-12', { n: 8, text: 't', to: 'abc' }], ['config.changed', null, { approveDone: 'x' }],
    ['ticket.created', 'T-12', { level: 'task', title: 't', changes: 'x' }], ['comment.added', 'T-12', { n: 8, text: '알림', intent: 'note', to: 5 }],
    [{ toString: 1 }, 'T-12', {}], ['ticket.moved', { toString: 1 }, { from: 'todo', to: 'doing' }],
  ];
  for (const [type, ticket, data] of shapes) {
    const { dir: board } = await sampleBoard();
    const line = (seq, fields) => ({ seq, at: '2026-12-03T11:00:00+09:00', by: 'me', via: 'browser', session: null, to: null, for: ['plan'], wake: 'now', ...fields });
    const question = { type: 'comment.added', ticket: 'T-12', data: { n: 9, text: '진짜 물음', intent: 'ask', to: ['plan'] } };
    await appendLocalEvents(board, [line(1, { type, ticket, data }), line(2, question)]);
    const own = await startServer({ dir: board, port: 0 });
    try {
      const lines = (await (await fetch(`http://127.0.0.1:${own.port}/api/wait`, { headers: PLAN })).text()).trim().split('\n');
      const name = JSON.stringify([type, ticket]);
      const envelope = typeof type !== 'string' || (ticket !== null && typeof ticket !== 'string');
      assert.deepEqual(own.state.brokenEvents.map((b) => b.line), envelope ? [1] : [], name);
      if (!envelope) assert.match(lines.shift(), /^openticket #1 \S+ \S+ me@browser :: /, name);
      assert.match(lines[0], /^openticket #2 comment\.added T-12 me@browser :: 나 → 기획자: "진짜 물음"/, name);
      assert.equal(lines[1], `openticket wait: ${envelope ? 1 : 2}건 · 마지막 #2 · 다시 걸기: openticket wait`, name);
      assert.equal(own.state.received.plan, 2, name);
    } finally {
      await own.close();
    }
  }
});

// 기다리기를 거는 사이에 온 사람의 글: 받는 곳을 정한 뒤(듣는 대화가 없어 역할 몫) 기록에 붙기 전에 건 기다리기도 그 글로 바로 깸.
// 기록 파일을 이름 붙은 파이프로 바꿔 그 쓰기를 기록을 덧붙이는 자리에서 세움(시간에 기대지 않음)
test('기다리기를 거는 사이에 온 역할 몫의 글: 받는 곳을 정한 뒤 기록에 붙기 전에 건 기다리기도 그 글로 바로 깸', async () => {
  const board = join(await tempDir(), 'openticket');
  await initBoard(board);
  const own = await startServer({ dir: board, port: 0 });
  const url = `http://127.0.0.1:${own.port}`;
  const AI = { 'x-openticket-via': 'cli', 'x-openticket-session': 'S-ai', 'x-openticket-as': 'ai' };
  const post = async (path, body, headers = { 'x-openticket-via': 'browser' }) => (await fetch(url + path, {
    method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body),
  })).json();
  try {
    const id = (await post('/api/tickets', { level: 'task', title: '첫 화면', owner: 'ai' }, AI)).data.id;
    const events = join(board, 'events.jsonl');
    const written = await readFile(events, 'utf8');
    await rm(events);
    assert.equal(spawnSync('mkfifo', [events]).status, 0);
    // 듣는 대화가 없을 때 사람이 AI 에게 물음 → 받는 곳 없음(역할 몫). 댓글까지 쓰고 기록을 덧붙이는 자리에서 섬
    const asked = post(`/api/tickets/${id}/comments`, { text: '색은요?', intent: 'ask', to: ['ai'] });
    const comments = join(board, 'tickets', `${id}.comments.md`);
    for (let i = 0; i < 1000 && !(await readFile(comments, 'utf8').catch(() => '')).includes('색은요?'); i++) await new Promise((resolve) => setTimeout(resolve, 10));
    // 그사이 AI 가 기다리기를 걺(서버가 받아 들인 것을 본 뒤에)
    let opened;
    const ready = new Promise((resolve) => (opened = resolve));
    const waited = new Promise((resolve) => http.get(`${url}/api/wait`, { headers: AI }, (res) => {
      let text = '';
      opened();
      res.on('data', (chunk) => (text += chunk)).on('end', () => resolve(text));
    }));
    await ready;
    // 파이프를 읽어 기록을 붙이게 한 뒤 기록 파일을 되돌림
    const appended = await readFile(events, 'utf8');
    await rm(events);
    await writeFile(events, written + appended);
    assert.equal((await asked).ok, true);
    // 다음 글: 앞의 글로 깨지 않았으면 이 글에서야 깨어 두 건을 함께 찍음
    await post(`/api/tickets/${id}/comments`, { text: '버튼도요', intent: 'ask', to: ['ai'] });
    assert.deepEqual((await waited).trim().split('\n'), [
      `openticket #2 comment.added ${id} me@browser :: 나 → AI: "색은요?" (ask: 물음, 답을 기다림)`,
      'openticket wait: 1건 · 마지막 #2 · 다시 걸기: openticket wait',
    ]);
  } finally {
    await own.close();
  }
});

// 같은 역할을 받는 대화 둘이 미뤄 깨우는 일 하나를 함께 기다림: 한 대화만 받고, 다른 대화는 그 몫이 남지 않았으면 맥락 줄만으로 깨지 않음.
// 미루는 시간 0 과 기록 파일의 파이프로 두 대화의 시계를 한 차례에 걺(먼저 건 대화가 먼저 울림, 시간에 기대지 않음)
test('미뤄 깨우는 일을 같은 역할의 두 대화가 기다리면 한 대화만 받고, 다른 대화는 남은 몫이 없으면 깨지 않음', async () => {
  const board = join(await tempDir(), 'openticket');
  await initBoard(board);
  await writeFile(join(board, 'config.json'), JSON.stringify({ ...JSON.parse(await readFile(join(board, 'config.json'), 'utf8')), wake: { debounceMs: 0 } }));
  const own = await startServer({ dir: board, port: 0 });
  const url = `http://127.0.0.1:${own.port}`;
  const as = (session) => ({ 'x-openticket-via': 'cli', 'x-openticket-session': session, 'x-openticket-as': 'ai' });
  const send = async (path, body, headers = { 'x-openticket-via': 'browser' }) => (await fetch(url + path, {
    method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body),
  })).json();
  // 기다리기 하나: done 은 끝날 때까지 받은 글, ready 는 서버가 받아 들인 때
  const wait = (session, query = '') => {
    let opened;
    let req;
    const ready = new Promise((resolve) => (opened = resolve));
    const done = new Promise((resolve) => {
      req = http.get(`${url}/api/wait${query}`, { headers: as(session) }, (res) => {
        let text = '';
        opened();
        res.on('data', (chunk) => (text += chunk)).on('end', () => resolve(text));
      });
    });
    return { ready, done, close: () => req.destroy() };
  };
  try {
    // AI 가 만든 티켓(그 기록이 맥락 줄)
    const id = (await send('/api/tickets', { level: 'task', title: '첫 화면', owner: 'ai' }, as('S-maker'))).data.id;
    const events = join(board, 'events.jsonl');
    const written = await readFile(events, 'utf8');
    await rm(events);
    assert.equal(spawnSync('mkfifo', [events]).status, 0);
    // 듣는 대화가 없을 때 사람이 옮김(미뤄 깨우는 일, 역할 몫). 티켓 파일까지 쓰고 기록을 덧붙이는 자리에서 섬
    const moved = send(`/api/tickets/${id}/move`, { status: 'doing' });
    const ticket = join(board, 'tickets', `${id}.md`);
    for (let i = 0; i < 1000 && !/^status: doing$/m.test(await readFile(ticket, 'utf8')); i++) await new Promise((resolve) => setTimeout(resolve, 10));
    // 그사이 두 대화가 같은 역할로 걺(맥락 줄이 보이게 처음부터)
    const first = wait('S-one', '?since=0');
    const second = wait('S-two', '?since=0');
    await Promise.all([first.ready, second.ready]);
    const appended = await readFile(events, 'utf8');
    await rm(events);
    await writeFile(events, written + appended);
    assert.equal((await moved).ok, true);
    assert.match(await first.done, /^openticket #2 ticket\.moved /m);
    // 다른 대화는 아직 기다리는 중: 같은 세션으로 다시 걸면 앞의 기다리기는 받은 글 없이 닫힘
    const again = wait('S-two');
    await again.ready;
    assert.equal(await second.done, '');
    again.close();
  } finally {
    await own.close();
  }
});

// 막 뜬 서버의 파일 감시: 보드를 읽은 뒤 감시가 듣기 시작하기 전에 고친 파일도 받음. 고치는 때는 서버가 뜨며 깨진 파일을 알리는 순간
// (보드는 읽었고 감시는 아직, 시간에 기대지 않음): 뜬 뒤에는 고친 판이 서버에 들어 있고 기록에 file.changed
test('막 뜬 서버는 뜨는 사이의 손 고침도 받음: 깨진 파일을 알리는 순간 고친 티켓 파일이 뜬 뒤 file.changed 로', async () => {
  const { dir: board } = await sampleBoard();
  const path = join(board, 'tickets', 'T-13.md');
  const good = await readFile(path, 'utf8');
  await writeFile(path, good.replace('\ntitle:', '\nconstructor: 1\ntitle:'));
  const print = console.error;
  console.error = (...args) => args.join(' ').includes('tickets/T-13.md') && writeFileSync(path, good);
  const own = await startServer({ dir: board, port: 0 }).finally(() => (console.error = print));
  try {
    assert.equal(own.state.broken['T-13'], undefined);
    assert.deepEqual(own.state.events.filter((e) => e.type === 'file.changed').map((e) => [e.ticket, e.data.path]), [['T-13', 'tickets/T-13.md']]);
  } finally {
    await own.close();
  }
});

// 읽음 표시(run/read.json): 참여자 번호와 기록의 티켓 칸이 그 표의 열쇠
test('읽음 표시: 참여자 번호가 물려받는 이름이어도 그 참여자의 칸에만 적고, 티켓 번호 꼴이 아닌 기록은 깨진 줄로 뺌. 다른 객체는 그대로', async () => {
  const { dir: board } = await sampleBoard();
  const config = JSON.parse(await readFile(join(board, 'config.json'), 'utf8'));
  config.people.push({ id: '__proto__', name: '도우미', kind: 'ai', host: 'plan' });
  await writeFile(join(board, 'config.json'), JSON.stringify(config));
  const note = (seq, ticket, n) => ({
    seq, at: '2026-12-03T11:00:00+09:00', type: 'comment.added', ticket, by: 'me', via: 'browser', session: null, to: null, for: ['plan'], wake: 'now',
    data: { n, text: '참고', intent: 'note', to: ['__proto__', 'plan'] },
  });
  await appendLocalEvents(board, [note(1, 'archivedAt', 7), note(2, 'T-12', 3)]);
  const own = await startServer({ dir: board, port: 0 });
  try {
    const url = `http://127.0.0.1:${own.port}`;
    const lines = await (await fetch(`${url}/api/wait`, { headers: PLAN })).text();
    assert.match(lines, /openticket wait: 1건/);
    assert.deepEqual(own.state.brokenEvents.map((b) => b.line), [1]);
    assert.equal(({}).archivedAt, undefined);
    assert.equal(Object.hasOwn(Object.prototype, 'T-12'), false);
    assert.deepEqual([Object.hasOwn(own.state.read, '__proto__'), own.state.read['__proto__'], own.state.read.plan], [true, { 'T-12': 3 }, { 'T-12': 3 }]);
    assert.ok((await (await fetch(`${url}/api/board`)).json()).data.tickets.length > 0);
  } finally {
    await own.close();
  }
});

// 보드 답의 sample · place · command(규격 Ⅴ-1): 화면이 모르는 것. 절대 경로가 실리므로 다른 출처의 페이지와 다른 Host(DNS 다시 묶기)로 온 요청은 이 답을 못 받음
const MAIN = fileURLToPath(new URL('../src/cli/main.js', import.meta.url));

test('보드 답: 시연 보드만 sample true, place 는 보드 폴더의 자리, command 는 그대로 치면 도는 명령. 다른 출처 · 다른 Host 는 bad_request', async () => {
  const fresh = join(await tempDir(), 'my-project', 'openticket');
  await initBoard(fresh);
  const own = await startServer({ dir: fresh, port: 0 });
  let board;
  try {
    const get = (headers) => new Promise((resolve, reject) => {
      http.get({ host: '127.0.0.1', port: own.port, path: '/api/board', headers }, (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => resolve({ status: res.statusCode, cors: res.headers['access-control-allow-origin'], body }));
      }).on('error', reject);
    });
    const same = await get({ origin: `http://127.0.0.1:${own.port}` });
    board = JSON.parse(same.body).data;
    assert.deepEqual([same.status, same.cors, board.sample, board.place, board.command],
      [200, undefined, false, { project: 'my-project', board: 'openticket', path: fresh }, `node ${shellWord(MAIN)}`]);
    for (const headers of [{ origin: 'http://evil.example' }, { origin: 'null' }, { host: 'evil.example' }, { host: `evil.example:${own.port}` }]) {
      const foreign = await get(headers);
      assert.deepEqual([foreign.status, JSON.parse(foreign.body).error.code, foreign.body.includes('my-project')], [400, 'bad_request', false], JSON.stringify(headers));
    }
  } finally {
    await own.close();
  }
  // 명령의 앞부분에 명령을 붙여 프로젝트 폴더에서 그대로 치면 돎(화면이 복사해 주는 명령과 같은 꼴)
  const people = spawnSync('sh', ['-c', `${board.command} people`], { cwd: dirname(fresh), encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } });
  assert.match(people.stdout, /^나\(me\) 사람\nAI\(ai\) .* · 대화 없음\n$/, people.stderr);

  const demo = await sampleBoard();
  const shown = await startServer({ dir: demo.dir, port: 0 });
  try {
    assert.equal((await (await fetch(`http://127.0.0.1:${shown.port}/api/board`)).json()).data.sample, true);
  } finally {
    await shown.close();
  }
});

test('shellWord: 셸이 가르는 글자가 든 낱말만 작은따옴표로 감싸고, sh 에 그대로 치면 같은 낱말로 돌아옴', () => {
  assert.deepEqual(['/Users/me/openticket/src/cli/main.js', 'demo/openticket', '내프로젝트/openticket'].map(shellWord),
    ['/Users/me/openticket/src/cli/main.js', 'demo/openticket', '내프로젝트/openticket']);
  const words = ['/Users/me/My Projects/openticket/src/cli/main.js', "it's", '$HOME', 'a;b', '~/x', '*', '', '내 프로젝트'];
  const echoed = execFileSync('sh', ['-c', `printf '%s\\n' ${words.map(shellWord).join(' ')}`], { encoding: 'utf8' });
  assert.deepEqual(echoed.split('\n').slice(0, -1), words);
});
