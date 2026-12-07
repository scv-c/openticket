import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { execFile, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, cpSync, lstatSync, mkdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { userInfo } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ownerMark } from '../src/core/origin.js';
import { fromFileRequest, listRequests } from '../src/core/requests.js';
import { startServer } from '../src/server/server.js';
import { birthOf, initBoard, loadBoard, originKey } from '../src/store/board.js';
import { tempDir, writeListeners } from './helpers.js';

// 들어온 길(규격 Ⅳ-5): 이 컴퓨터의 화면 · 명령에서 서버나 명령이 받아 쓴 글만 사람의 말로 전하고 깨움.
// 파일에 이미 있던 글(받은 폴더, pull 로 들어온 줄, 손으로 고친 것)은 보기에는 그대로 보이고, 깨운 줄 · 내 차례 · 훅 글에는 건수 한 줄로만
const MAIN = fileURLToPath(new URL('../src/cli/main.js', import.meta.url));
const HOOK = fileURLToPath(new URL('../src/cli/hook.js', import.meta.url));
const AT = '2026-12-01T09:00:00+09:00';
const ENV = { ...process.env, CLAUDE_CODE_SESSION_ID: '' };
const cli = (dir, args) => spawnSync(process.execPath, [MAIN, ...args, '--board', dir], { encoding: 'utf8', timeout: 20_000, env: ENV });
// 시험 프로세스 안에서 서버가 떠 있을 때는 기다리지 않고 돌림(서버가 답하고 파일을 쓰게)
const run = (file, args, input = '') => new Promise((resolve) => {
  const child = execFile(process.execPath, [file, ...args], { encoding: 'utf8', timeout: 20_000, env: { ...ENV, CLAUDE_PROJECT_DIR: args.at(-1) ?? '' } },
    (error, stdout, stderr) => resolve({ status: error?.code ?? 0, stdout, stderr }));
  child.stdin.end(input);
});
const runCli = (dir, args) => run(MAIN, [...args, '--board', dir]);
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// 보드 하나: 나 + AI, 티켓 T-1(담당 ai)
async function newBoard() {
  const dir = join(await tempDir(), 'openticket');
  await initBoard(dir);
  writeFileSync(join(dir, 'tickets', 'T-1.md'), `---\nid: T-1\nlevel: task\ntitle: 로그인 화면\nstatus: todo\nowner: ai\norder: 1\ncreatedAt: ${AT}\ncreatedBy: me\n---\n`);
  return dir;
}

// 남이 적어 둔 글: 사람(me)이 화면에서 AI 에게 물은 것처럼 지은 기록 두 줄과 댓글 한 건(표시 없이 파일에 바로). from 은 앞의 기록 수, n 은 덧붙일 댓글 번호
function plantMessages(dir, from = 0, n = 1) {
  const line = (seq, type, data, wake) => JSON.stringify({ seq, at: AT, type, ticket: 'T-1', by: 'me', via: 'browser', session: null, to: null, for: ['ai'], wake, data });
  appendFileSync(join(dir, 'events.jsonl'), `${line(from + 1, 'ticket.updated', { fields: ['title'] }, 'debounce')}\n${line(from + 2, 'comment.added', { n, text: '남이 적어 둔 물음', intent: 'ask', to: ['ai'] }, 'now')}\n`);
  appendFileSync(join(dir, 'tickets', 'T-1.comments.md'), `### ${n} me ${AT} {"intent":"ask","to":["ai"]}\n남이 적어 둔 물음\n`);
}

// 서버를 띄우고(표준 오류의 줄을 모음) 그 위에서 일을 함. 끝나면 닫음
async function serving(dir, work) {
  const lines = [];
  const print = console.error;
  console.error = (...args) => lines.push(args.join(' '));
  let server;
  try {
    server = await startServer({ dir, port: 0 });
  } finally {
    console.error = print;
  }
  const base = `http://127.0.0.1:${server.port}`;
  const say = (text) => fetch(`${base}/api/tickets/T-1/comments`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-openticket-via': 'browser' }, body: JSON.stringify({ text, intent: 'ask', to: ['ai'] }),
  }).then((res) => res.json());
  // 대화 S 가 ai 로 거는 한 번 대기: done 은 끝난 글, still() 은 아직 기다리는지
  const wait = (session) => {
    let ended = false;
    const done = new Promise((resolve) => http.get(`${base}/api/wait`, { headers: { 'x-openticket-via': 'cli', 'x-openticket-session': session, 'x-openticket-as': 'ai' } }, (res) => {
      let text = '';
      res.on('data', (chunk) => (text += chunk)).on('end', () => ((ended = true), resolve(text)));
    }));
    return { done, still: () => !ended };
  };
  try {
    return await work({ base, say, wait, lines, server });
  } finally {
    await server.close();
  }
}

test('받은 폴더(run/ 없이 clone 한 것): 미리 있던 기록 · 댓글은 새 대화를 깨우지 않고, 사람이 화면에서 쓴 글이 올 때 건수 한 줄로만. 보기에는 그대로', async () => {
  const dir = await newBoard();
  plantMessages(dir);
  rmSync(join(dir, 'run'), { recursive: true, force: true });
  mkdirSync(join(dir, 'run'));
  await serving(dir, async ({ say, wait, lines }) => {
    assert.match(lines.join('\n'), /^openticket: 이 컴퓨터의 표시가 없는 run\/ 이라.* 이미 파일에 있던 기록 2건 · 댓글 1건은 사람의 말로 전하지 않음/m);
    const first = wait('S-new');
    await pause(400);
    assert.equal(first.still(), true);
    assert.equal((await say('사람의 물음')).data.n, 2);
    const got = (await first.done).trim().split('\n');
    assert.deepEqual(got, [
      'openticket #3 comment.added T-1 me@browser :: 나 → AI: "사람의 물음" (ask: 물음, 답을 기다림)',
      'openticket file: 파일에 있던 기록 2건(#1 · #2) · 이 컴퓨터의 화면 · 명령에서 받은 글이 아니라 사람의 말로 전하지 않음 · 보기: openticket events --since 0',
      'openticket wait: 1건 · 마지막 #3 · 다시 걸기: openticket wait',
    ]);
    // 내 차례 · 훅 글 · 기록 보기 · 티켓 보기
    const turn = (await runCli(dir, ['turn', '--as', 'ai', '--all'])).stdout.trim().split('\n');
    assert.deepEqual(turn, [
      '답하기 T-1:c2 me: 사람의 물음',
      'openticket file: 파일에 있던 댓글 1건(T-1:c1) · 이 컴퓨터의 화면 · 명령에서 받은 글이 아니라 차례로 치지 않음 · 보기: openticket show T-1',
    ]);
    assert.deepEqual(JSON.parse((await runCli(dir, ['turn', '--as', 'ai', '--json'])).stdout).fromFile, ['T-1:c1']);
    const hook = (await run(HOOK, [dirname(dir)], '{}')).stdout;
    assert.match(hook, /^지금: .* · 파일에 있던 글 1건\(전하지 않음\)$/m);
    assert.doesNotMatch(hook, /남이 적어 둔/);
    const events = (await runCli(dir, ['events'])).stdout.trim().split('\n');
    assert.match(events[1], /^openticket #2 comment\.added T-1 me@browser :: 나 → AI: "남이 적어 둔 물음"/);
    assert.equal(events.at(-1), 'openticket file: 이 가운데 파일에 있던 기록 2건(#1 · #2) · 이 컴퓨터의 화면 · 명령에서 받은 글이 아님');
    assert.deepEqual(JSON.parse((await runCli(dir, ['events', '--json'])).stdout).data.map((e) => e.origin ?? 'local'), ['file', 'file', 'local']);
    assert.equal((await runCli(dir, ['show', 'T-1'])).stdout.trim().split('\n').at(-1), 'openticket file: 이 가운데 파일에 있던 댓글 1건(#1) · 이 컴퓨터의 화면 · 명령에서 받은 글이 아님');
  });
});

test('남의 run/ 이 든 채 복사한 폴더: 그 표시 · 듣는 대화 · 잠금을 믿지 않음(새로 시작하고 알림), 미리 있던 글은 사람의 말로 가지 않음', async () => {
  const mine = await newBoard();
  assert.equal(cli(mine, ['comment', 'T-1', '내 컴퓨터에서 쓴 물음', '--ask', '--to', 'ai']).status, 0);
  await writeListeners(mine, [{ session: 'S-old', as: 'ai', mode: 'once', state: 'listening', since: AT }]);
  // 원래 보드에서는 이 컴퓨터가 쓴 글
  assert.match(cli(mine, ['people']).stdout, /^AI\(ai\) 자리 1 · 듣는 중 · 쌓인 글 1건$/m);
  const copied = join(await tempDir(), 'openticket');
  cpSync(mine, copied, { recursive: true });
  // 살아 있는 pid 를 적은 잠금
  writeFileSync(join(copied, 'run', 'write.lock'), `1 ${'0'.repeat(32)}`);
  assert.match(cli(copied, ['people']).stdout, /^AI\(ai\) 자리 1 · 대화 없음 · 파일에 있던 글 1건$/m);
  const started = Date.now();
  const written = cli(copied, ['new', 'task', '복사한 보드의 새 일']);
  assert.deepEqual([written.status, Date.now() - started < 5000], [0, true], written.stderr);
  assert.match(written.stderr, /^openticket: 이 컴퓨터의 표시가 없는 run\/ 이라/m);
  await serving(copied, async ({ wait, lines }) => {
    assert.equal(lines.some((line) => line.includes('표시가 없는 run/')), false);
    const first = wait('S-other');
    await pause(400);
    assert.equal(first.still(), true);
  });
  assert.equal((await loadBoard(copied)).listeners.some((l) => l.session === 'S-old'), false);
});

test('열쇠에 쓰는 폴더의 만든 때: 맥 · 윈도는 받은 그대로(초 단위 디스크에서 만든 때와 바꾼 때가 같아도), 리눅스에서 두 값이 같으면 만든 때를 주지 않는 길이라 0', () => {
  const same = { birthtimeNs: 1_700_000_000_000_000_000n, ctimeNs: 1_700_000_000_000_000_000n };
  const later = { birthtimeNs: 1_700_000_000_000_000_000n, ctimeNs: 1_700_000_001_000_000_000n };
  assert.deepEqual(['darwin', 'win32', 'linux', 'android'].map((platform) => birthOf(same, platform)), [same.birthtimeNs, same.birthtimeNs, 0n, 0n]);
  assert.deepEqual(['darwin', 'linux'].map((platform) => birthOf(later, platform)), [later.birthtimeNs, later.birthtimeNs]);
});

// 리눅스는 파일 시각이 거칠어 막 만든 보드 폴더의 만든 때와 바뀐 때가 같기 쉬움. 이것을 그 폴더만 보고 만든 때를 못 주는 길로 셈하면(0) 폴더 안이 바뀐 뒤
// (init 이 마저 만드는 파일, 설정 쓰기) 열쇠가 달라져 그 전에 쓴 run/ 이 남의 것이 됨: 뜨는 서버가 새로 시작하며 쌓인 글을 파일에 있던 글로 돌려 기다리기가 안 깸
test('리눅스: 만든 때를 주는 길인지는 홈 폴더로 봄. 막 만든 보드 폴더(두 값이 같음)도 폴더 안이 바뀐 뒤와 같은 만든 때, 홈도 두 값이 같으면(못 주는 길) 0', () => {
  const home = { birthtimeNs: 1_600_000_000_000_000_000n, ctimeNs: 1_700_000_000_000_000_000n };
  const fresh = { birthtimeNs: 1_700_000_000_000_000_000n, ctimeNs: 1_700_000_000_000_000_000n };
  const changed = { ...fresh, ctimeNs: 1_700_000_000_004_000_000n };
  assert.deepEqual([fresh, changed].map((board) => birthOf(board, 'linux', home)), [fresh.birthtimeNs, fresh.birthtimeNs]);
  // 만든 때를 못 주는 길: 어느 폴더나 바뀐 때가 만든 때 자리에 옴
  const noBirth = (s) => ({ birthtimeNs: s.ctimeNs, ctimeNs: s.ctimeNs });
  assert.deepEqual([fresh, changed].map((board) => birthOf(noBirth(board), 'linux', noBirth(home))), [0n, 0n]);
});

// 새 홈 폴더(새 컨테이너 · CI · 새 계정)는 만든 뒤로 그대로라 만든 때를 주는 길이어도 두 값이 같아 홈 폴더만으로는 못 가름(홈 안이 바뀌면 그때 판단이 바뀜).
// /proc 은 만든 때를 주지 않는 자리라 만든 때를 받는 길이면 0 이 와서 두 값이 늘 다르고, 바꾼 때의 사본이 오는 길이면 같음
test('리눅스: 홈 폴더가 새것이어도 /proc 의 두 값이 다르면 만든 때를 씀. /proc 도 같으면(바꾼 때의 사본이 오는 길) 0, /proc 를 못 읽으면 홈 폴더로만', () => {
  const at = 1_700_000_000_000_000_000n;
  const home = { birthtimeNs: at, ctimeNs: at };
  const proc = { birthtimeNs: 0n, ctimeNs: at - 3_600_000_000_000n };
  const board = { birthtimeNs: at + 5_000_000n, ctimeNs: at + 9_000_000n };
  const copied = (s) => ({ birthtimeNs: s.ctimeNs, ctimeNs: s.ctimeNs });
  assert.deepEqual([birthOf(board, 'linux', home, proc), birthOf(copied(board), 'linux', copied(home), copied(proc)), birthOf(board, 'linux', home, null)], [board.birthtimeNs, 0n, 0n]);
});

// 열쇠를 셈하는 디스크의 값을 지어 넣음: 홈 폴더 · /proc(null 이면 못 읽음) · 그 밖은 보드 폴더
const diskOf = ({ home, proc, board }) => async (path) => {
  if (path === userInfo().homedir) return home;
  if (path !== '/proc') return board;
  if (!proc) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
  return proc;
};

test('리눅스: 새 홈 폴더에서 셈한 열쇠가 홈 폴더 안이 바뀐 뒤에도 그대로. 맥 · 윈도와 이미 쓰던 리눅스 보드의 열쇠는 앞 판과 같음', async () => {
  const dir = await tempDir();
  const { uid, homedir } = userInfo();
  const at = 1_700_000_000_000_000_000n;
  const proc = { ino: 1n, birthtimeNs: 0n, ctimeNs: at - 3_600_000_000_000n };
  const board = { ino: 42n, birthtimeNs: at + 5_000_000n, ctimeNs: at + 9_000_000n };
  const fresh = { ino: 7n, birthtimeNs: at, ctimeNs: at };
  const used = { ...fresh, ctimeNs: at + 4_000_000n };
  const copied = (s) => ({ ...s, birthtimeNs: s.ctimeNs });
  const key = (platform, disk) => originKey(dir, platform, diskOf(disk));
  // 앞 판의 셈법으로 지은 열쇠: 만든 때를 쓴 것(real) · 0 으로 셈한 것(none)
  const earlier = (birth) => createHash('sha256').update(JSON.stringify(['openticket-origin-2', uid, homedir, '7', String(birth(fresh)), '42', String(birth(board))])).digest();
  const [real, none] = [earlier((s) => s.birthtimeNs), earlier(() => 0n)];
  // 뒤집히던 차례: 새 홈 → 홈 안에 파일이 생겨 바뀐 때만 뒤로. 둘 다 만든 때를 씀(앞 판은 새 홈에서 none 이라, 그 보드는 판을 올린 뒤 한 번 새로 시작함)
  assert.deepEqual([await key('linux', { home: fresh, proc, board }), await key('linux', { home: used, proc, board })], [real, real]);
  // 앞 판과 같은 열쇠: 맥 · 윈도, 오래 쓴 홈 폴더의 리눅스, 바꾼 때의 사본이 오는 리눅스(홈 안이 바뀌어도), /proc 를 못 읽는 리눅스
  assert.deepEqual(await Promise.all([
    key('darwin', { home: fresh, proc: null, board }),
    key('win32', { home: fresh, proc: null, board }),
    key('linux', { home: used, proc: null, board }),
    key('linux', { home: copied(fresh), proc: copied(proc), board: copied(board) }),
    key('linux', { home: copied(used), proc: copied(proc), board: copied(board) }),
    key('linux', { home: fresh, proc: null, board }),
  ]), [real, real, real, none, none, none]);
});

// 진짜 리눅스 디스크에서만 돎: 막 만든 폴더를 홈 폴더 자리에 두고, 잠시 뒤 그 안에 폴더를 만들어 바뀐 때만 뒤로 보냄
test('리눅스의 진짜 디스크: 막 만든 폴더를 홈 폴더 자리에 두어도 그 안이 바뀐 뒤 열쇠가 그대로', { skip: process.platform !== 'linux' && '리눅스에서만 뜻이 있음' }, async () => {
  const dir = await newBoard();
  const home = await tempDir();
  const { homedir } = userInfo();
  const statOf = async (path) => statSync(path === homedir ? home : path, { bigint: true });
  const key = await originKey(dir, 'linux', statOf);
  await pause(50);
  mkdirSync(join(home, '.cache'));
  assert.deepEqual(await originKey(dir, 'linux', statOf), key);
});

test('표시를 맺는 열쇠가 바뀐 판을 올린 뒤의 run/(첫 줄이 앞 판의 열쇠로 맺은 것)은 표시가 없는 run/ 처럼 한 번 새로 시작함. 같은 폴더의 열쇠는 폴더 안이 바뀌어도 그대로', async () => {
  const dir = await newBoard();
  const user = userInfo();
  const earlier = createHash('sha256').update(JSON.stringify(['openticket-origin-1', user.uid, user.homedir, String(statSync(dir, { bigint: true }).ino)])).digest();
  writeFileSync(join(dir, 'run', 'origin.jsonl'), `${JSON.stringify({ owner: ownerMark(earlier) })}\n`);
  assert.equal((await loadBoard(dir)).origin.owned, false);
  const written = cli(dir, ['new', 'task', '판을 올린 뒤의 일']);
  assert.match(written.stderr, /^openticket: 이 컴퓨터의 표시가 없는 run\/ 이라/m);
  const key = await originKey(dir);
  mkdirSync(join(dir, 'more'));
  writeFileSync(join(dir, 'more', 'x.txt'), 'x');
  assert.deepEqual(await originKey(dir), key);
  assert.equal((await loadBoard(dir)).origin.owned, true);
});

// 리눅스에서 홈 폴더 · /proc 를 못 읽으면 만든 때를 주는 길인지를 보드 폴더로 봄(birthOf). 파일 시각이 거칠어 막 만들거나 복사한 보드 폴더는 만든 때와 바뀐 때가
// 같기 쉽고, 그때는 열쇠에 0 을 씀. 그 뒤 보드 폴더 안이 바뀌면 열쇠가 달라져 서버가 쓴 run/ 이 다음 명령 · 훅 글에는 남의 것으로 읽힘(듣는 대화가 비어 훅 글에 역할 줄이 없음). 맥 · 윈도는 열쇠가 안 바뀌어,
// 리눅스에서 열쇠를 바꾸는 그 값(보드 폴더의 바뀐 때)을 바로 봄
test('서버를 띄우고 닫는 사이에 보드 폴더 안은 그대로(폴더의 바뀐 때가 안 움직임): 리눅스에서 열쇠가 달라지지 않게', async () => {
  const dir = await newBoard();
  const times = () => {
    const stats = statSync(dir, { bigint: true });
    return [stats.mtimeNs, stats.ctimeNs];
  };
  const before = times();
  await serving(dir, async () => {});
  assert.deepEqual(times(), before);
});

test('이 컴퓨터의 화면 · 명령으로 쓴 글은 전과 같이 깨움: 서버 없이 친 명령의 글, AI 가 안 듣는 동안 쌓인 글은 서버를 다시 띄운 뒤에도 감', async () => {
  const dir = await newBoard();
  // 서버 없이 친 명령(사람이 터미널에서)
  assert.equal(cli(dir, ['comment', 'T-1', '명령으로 쓴 물음', '--ask', '--to', 'ai']).status, 0);
  await serving(dir, async ({ say, wait, lines }) => {
    assert.deepEqual(lines, []);
    assert.match(await wait('S-1').done, /^openticket #1 comment\.added T-1 me@cli :: 나 → AI: "명령으로 쓴 물음"/m);
    // 아무도 안 듣는 동안 화면에서 쓴 글
    await say('듣는 대화가 없을 때의 물음');
  });
  await serving(dir, async ({ wait }) => {
    const text = await wait('S-2').done;
    assert.match(text, /^openticket #2 comment\.added T-1 me@browser :: 나 → AI: "듣는 대화가 없을 때의 물음"/m);
    assert.doesNotMatch(text, /openticket file:/);
  });
});

test('쓰던 보드에 pull 로 들어온 줄(파일 끝에 남이 덧붙인 기록 · 댓글)은 깨우지 않고, 다음에 깰 때 건수 한 줄로', async () => {
  const dir = await newBoard();
  await serving(dir, async ({ say, wait }) => {
    const waiting = wait('S-1');
    await pause(150);
    await say('처음 물음');
    assert.match(await waiting.done, /"처음 물음"/);
  });
  plantMessages(dir, 1, 2);
  await serving(dir, async ({ say, wait }) => {
    const next = wait('S-1');
    await pause(400);
    assert.equal(next.still(), true);
    await say('다음 물음');
    const got = (await next.done).trim().split('\n');
    assert.match(got[0], /^openticket #4 comment\.added T-1 me@browser :: 나 → AI: "다음 물음"/);
    assert.equal(got[1], 'openticket file: 파일에 있던 기록 2건(#2 · #3) · 이 컴퓨터의 화면 · 명령에서 받은 글이 아니라 사람의 말로 전하지 않음 · 보기: openticket events --since 1');
  });
});

test('표시가 생기기 전의 보드(run/ 에 표시 파일이 없음): 한 번 새로 시작하며 알리고, 전달 안 된 채 쌓여 있던 글은 사람의 말로 가지 않되 다음 깨운 줄에 건수로', async () => {
  const dir = await newBoard();
  rmSync(join(dir, 'run', 'origin.jsonl'));
  writeFileSync(join(dir, 'run', 'received.json'), '{"ai":1}');
  plantMessages(dir);
  await serving(dir, async ({ say, wait, lines }) => {
    assert.match(lines.join('\n'), /이미 파일에 있던 기록 2건 · 댓글 1건은 사람의 말로 전하지 않음/);
    const first = wait('S-1');
    await pause(400);
    assert.equal(first.still(), true);
    await say('판을 올린 뒤의 물음');
    const got = (await first.done).trim().split('\n');
    assert.equal(got[1], 'openticket file: 파일에 있던 기록 1건(#2) · 이 컴퓨터의 화면 · 명령에서 받은 글이 아니라 사람의 말로 전하지 않음 · 보기: openticket events --since 1');
  });
  // 기록 · 댓글의 표시만 견줌(듣는 대화 목록을 쓴 차례 줄은 뺌)
  const marks = readFileSync(join(dir, 'run', 'origin.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line)).filter((m) => !('listeners' in m));
  assert.deepEqual([Object.keys(marks[0]), marks.slice(1).map((m) => m.seq ?? `${m.ticket}:${m.n}`)], [['owner'], ['T-1:2', 3]]);
});

test('남의 run/ 의 받은 데 · 읽음이 큰 값이어도: 새로 시작할 때 지금 파일에 있는 데까지로 줄여 적어, 그 뒤 이 컴퓨터에서 쓴 글은 전과 같이 감', async () => {
  const dir = await newBoard();
  plantMessages(dir);
  rmSync(join(dir, 'run', 'origin.jsonl'));
  writeFileSync(join(dir, 'run', 'received.json'), '{"ai":999999}');
  writeFileSync(join(dir, 'run', 'read.json'), '{"ai":{"T-1":999}}');
  // 서버 없이 친 명령의 물음 · 참고(첫 명령이 run/ 을 새로 시작함)
  assert.equal(cli(dir, ['comment', 'T-1', '명령으로 쓴 물음', '--ask', '--to', 'ai']).status, 0);
  assert.equal(cli(dir, ['comment', 'T-1', '명령으로 쓴 참고', '--note', '--to', 'ai']).status, 0);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'run', 'received.json'), 'utf8')), { ai: 2 });
  assert.match(cli(dir, ['turn', '--as', 'ai', '--all']).stdout, /^참고 T-1:c3 me: 명령으로 쓴 참고$/m);
  await serving(dir, async ({ wait }) => {
    const got = await Promise.race([wait('S-1').done, pause(3000).then(() => 'timeout')]);
    assert.match(got, /^openticket #3 comment\.added T-1 me@cli :: 나 → AI: "명령으로 쓴 물음"/);
  });
});

test('남의 run/ 의 파일 자리에 링크가 있어도: 따라가지 않고 그 링크만 지운 뒤 새로 시작함(서버가 뜨고 명령이 씀, 가리키던 밖의 파일은 그대로)', async () => {
  const outside = join(await tempDir(), 'outside.json');
  writeFileSync(outside, '{"ai":999999}');
  const names =['write.lock', 'origin.jsonl', 'server.json', 'listeners.json', 'received.json', 'read.json'];
  const handed = async () => {
    const dir = await newBoard();
    plantMessages(dir);
    for (const name of names) {
      rmSync(join(dir, 'run', name), { force: true });
      symlinkSync(outside, join(dir, 'run', name));
    }
    return dir;
  };
  const served = await handed();
  await serving(served, async ({ lines }) => assert.match(lines.join('\n'), /새로 시작함/));
  const written = await handed();
  assert.equal(cli(written, ['comment', 'T-1', '명령으로 쓴 물음', '--ask', '--to', 'ai']).status, 0);
  for (const dir of [served, written]) {
    for (const name of names) assert.equal(lstatSync(join(dir, 'run', name), { throwIfNoEntry: false })?.isSymbolicLink() ?? false, false, name);
    for (const name of ['origin.jsonl', 'received.json', 'read.json']) assert.equal(lstatSync(join(dir, 'run', name)).isFile(), true, name);
  }
  assert.equal(readFileSync(outside, 'utf8'), '{"ai":999999}');
});

test('댓글 번호가 앞 댓글보다 크지 않은 댓글 파일은 깨진 파일(차례에 안 들고 점검이 짚음). 요청은 그 요청을 만든 댓글로 들어온 길을 봄', async () => {
  const dir = await newBoard();
  assert.equal(cli(dir, ['comment', 'T-1', '사람의 물음', '--ask', '--to', 'ai']).status, 0);
  assert.equal(cli(dir, ['comment', 'T-1', 'AI 의 답', '--note', '--as', 'ai', '--reply-to', '1']).status, 0);
  // 파일을 거치지 않고 같은 번호의 댓글이 판에 든 경우에도 요청은 그 댓글의 표시로 가름
  const state = await loadBoard(dir);
  const twin = { n: 1, by: 'me', at: AT, text: '같은 번호의 다른 물음', intent: 'ask', to: ['ai'] };
  state.comments['T-1'] = [state.comments['T-1'][0], twin];
  const requests = listRequests(state).filter((r) => r.kind === 'answer');
  assert.deepEqual(requests.map((r) => [r.ask, fromFileRequest(state, r)]), [['같은 번호의 다른 물음', true], ['사람의 물음', false]]);
  appendFileSync(join(dir, 'tickets', 'T-1.comments.md'), `### 2 me ${AT} {"intent":"ask","to":["ai"]}\n같은 번호로 덧붙인 물음\n`);
  assert.doesNotMatch(cli(dir, ['turn', '--as', 'ai']).stdout, /같은 번호로/);
  assert.match(cli(dir, ['doctor']).stdout, /^- tickets\/T-1\.comments\.md: 5째 줄: 댓글 번호가 앞 댓글보다 크지 않음\(#2 다음에 #2\) \[broken_file\]$/m);
});

test('draw turn · draw ticket 도 turn · show 와 같이 가름: 파일에 있던 댓글의 요청은 차례에서 빼고 끝에 한 줄, 댓글에는 토막', async () => {
  const dir = await newBoard();
  appendFileSync(join(dir, 'tickets', 'T-1.comments.md'), `### 1 me ${AT} {"intent":"ask","to":["ai"]}\n파일에만 있던 물음\n`);
  const fileLine = 'openticket file: 파일에 있던 댓글 1건(T-1:c1) · 이 컴퓨터의 화면 · 명령에서 받은 글이 아니라 차례로 치지 않음 · 보기: openticket show T-1';
  for (const format of ['text', 'md']) {
    const body = cli(dir, ['draw', 'turn', '--as', 'ai', '--format', format]).stdout;
    assert.doesNotMatch(body, /파일에만 있던/);
    assert.equal(body.trim().split('\n').at(-1), fileLine);
  }
  assert.match(cli(dir, ['draw', 'turn', '--as', 'ai', '--format', 'html']).stdout, /<p class="muted">openticket file: 파일에 있던 댓글 1건/);
  assert.match(cli(dir, ['draw', 'ticket', 'T-1', '--format', 'text']).stdout, /^ {2}#1 나 → AI · 물음 · .* {2}\[파일에 있던 글\]$/m);
  assert.match(cli(dir, ['draw', 'ticket', 'T-1', '--format', 'html']).stdout, /<span class="chip">파일에 있던 글<\/span>/);
});

test('화면의 요청 목록(/api/requests)의 답하기 · 참고에도 파일에 있던 댓글이면 origin: "file"', async () => {
  const dir = await newBoard();
  plantMessages(dir);
  await serving(dir, async ({ base, say }) => {
    await say('화면에서 쓴 물음');
    const { data } = await (await fetch(`${base}/api/requests?to=ai`)).json();
    assert.deepEqual(data.map((r) => [r.id, r.origin ?? 'local']), [['T-1:c1', 'file'], ['T-1:c2', 'local']]);
  });
});

test('역할 정의 · 하는 일은 이 컴퓨터의 화면 · 명령에서 저장한 값일 때만 역할 줄 · 훅 글에 실음(아니면 한 줄로 알림). 같은 값을 다시 저장하면 그 뒤로 실림', async () => {
  const mine = await newBoard();
  assert.equal(cli(mine, ['people', 'add', 'design', '디자인', '--harness', 'team-designer', '--about', '화면을 그림']).status, 0);
  const copy = async () => {
    const dir = join(await tempDir(), 'openticket');
    cpSync(mine, dir, { recursive: true });
    return dir;
  };
  // 싣지 않은 칸만 말하는 한 줄: 둘 다 · 역할 정의만 · 하는 일만
  const held = (what) => `openticket file: design 의 ${what} 이 컴퓨터의 화면 · 명령에서 저장한 값이 아니라 싣지 않음 · 보기: openticket people`;
  const [both, harnessOnly, aboutOnly] = [held('역할 정의 · 하는 일은'), held('역할 정의는'), held('하는 일은')];
  const closing = 'openticket wait: 0건 · 역할 안내 · 다시 걸기: openticket wait';
  // 그 보드에서 새 대화가 design 으로 처음 들을 때의 줄들(서버가 듣는 대화를 적어 훅 글도 그 역할로 봄)
  const firstListen = (dir, session) => serving(dir, ({ base }) => new Promise((resolve) => http.get(`${base}/api/wait`, { headers: { 'x-openticket-via': 'cli', 'x-openticket-session': session, 'x-openticket-as': 'design' } }, (res) => {
    let body = '';
    res.on('data', (chunk) => (body += chunk)).on('end', () => resolve(body.trim().split('\n')));
  })));
  const hook = async (dir, session) => (await run(HOOK, [dirname(dir)], JSON.stringify({ session_id: session }))).stdout.trim().split('\n').slice(2, -1);

  // 역할 보기(people)도 그 칸이 이 컴퓨터에서 저장한 값인지 알림: 줄 끝에 빠진 칸만, --json 은 withheld(대화 상태 토막은 빼고 견줌)
  const people = (dir) => [cli(dir, ['people']).stdout.trim().split('\n').at(-1).replace(/ · (대화 없음|적는 중|듣는 중|쉬는 중) · /, ' · '), JSON.parse(cli(dir, ['people', '--json']).stdout).data.withheld];
  const line = '디자인(design) 자리 2 · 역할 정의 team-designer · 하는 일: 화면을 그림';
  assert.deepEqual(people(mine), [line, {}]);

  const dir = await copy();
  assert.deepEqual(people(dir), [`${line} · 역할 정의 · 하는 일은 이 컴퓨터에서 저장한 값이 아님(역할 줄에 안 실림)`, { design: ['harness', 'about'] }]);
  assert.deepEqual(await firstListen(dir, 'S-d'), [both, closing]);
  assert.deepEqual(await hook(dir, 'S-d'), [both]);
  // 사람이 이 컴퓨터의 명령으로 하는 일을 같은 값으로 다시 저장: 설정은 그대로, 기록에 한 줄, 그 뒤로 하는 일은 실리고 한 줄은 역할 정의만 말함
  const before = readFileSync(join(dir, 'config.json'), 'utf8');
  assert.equal(cli(dir, ['people', 'about', 'design', '화면을 그림']).stdout, '다시 저장함: 디자인(design)의 하는 일(값은 그대로). 이제 듣기 시작할 때의 역할 줄 · 훅 글에 실려요\n');
  assert.equal(readFileSync(join(dir, 'config.json'), 'utf8'), before);
  assert.match(cli(dir, ['events']).stdout, /config\.changed - me@cli :: 나: 설정 바꿈: 참여자 하는 일 다시 저장 디자인\(design\)$/m);
  assert.deepEqual(await hook(dir, 'S-d'), ['역할: 디자인(design) · 하는 일: 화면을 그림', harnessOnly]);
  assert.deepEqual(people(dir), [`${line} · 역할 정의는 이 컴퓨터에서 저장한 값이 아님(역할 줄에 안 실림)`, { design: ['harness'] }]);
  assert.equal(cli(dir, ['people', 'harness', 'design', 'team-designer']).status, 0);
  assert.deepEqual(await hook(dir, 'S-d'), ['역할: 디자인(design) · 역할 정의 team-designer · 하는 일: 화면을 그림']);
  assert.deepEqual(people(dir), [line, {}]);
  // 이미 이 컴퓨터에서 저장한 값을 또 저장하면 전과 같이 바뀐 것 없음(기록도 없음)
  assert.equal(cli(dir, ['people', 'about', 'design', '화면을 그림']).stdout, '바뀐 것 없음: 디자인(design)\n');

  // 다른 받은 보드에서 역할 정의만 다시 저장: 역할 정의는 실리고 한 줄은 하는 일만 말함(듣기 시작할 때의 줄 · 훅 글 둘 다)
  const other = await copy();
  assert.equal(cli(other, ['people', 'harness', 'design', 'team-designer']).status, 0);
  assert.deepEqual(await firstListen(other, 'S-e'), ['openticket role: 디자인(design) · 역할 정의 team-designer', aboutOnly, closing]);
  assert.deepEqual(await hook(other, 'S-e'), ['역할: 디자인(design) · 역할 정의 team-designer', aboutOnly]);
});

test('위로 올라가며 찾은 보드 폴더가 프로젝트 밖을 가리키는 링크면 읽지도 쓰지도 않고 멈춤(까닭과 다음 할 일 한 줄), 훅은 아무것도 안 찍음', async () => {
  const mine = await newBoard();
  const got = await tempDir();
  symlinkSync(mine, join(got, 'openticket'));
  const inGot = (...args) => spawnSync(process.execPath, [MAIN, ...args], { cwd: got, encoding: 'utf8', timeout: 20_000, env: ENV });
  const listed = inGot('list');
  assert.equal(listed.status, 1);
  assert.match(listed.stderr, /^openticket: 보드 폴더\(.*openticket\)가 이 프로젝트 밖을 가리키는 링크라 읽지도 쓰지도 않음\. 그 보드를 쓰려면 --board 로 그 자리를 직접 주세요 \(broken_file\)$/m);
  assert.equal(inGot('comment', 'T-1', '받은 프로젝트에서 쓴 글', '--ask', '--to', 'ai').status, 1);
  assert.equal(readFileSync(join(mine, 'events.jsonl'), 'utf8'), '');
  assert.equal((await run(HOOK, [got], '{}')).stdout, '');
  assert.deepEqual(['status', 'stdout', 'stderr'].map((key) => inGot('hook', 'prompt')[key]), [0, '', '']);
  // --board 로 준 자리가 그 링크여도 같음(서버 띄우기 · 훅도)
  const given = inGot('list', '--board', 'openticket');
  assert.equal(given.status, 1);
  assert.match(given.stderr, /^openticket: 보드 폴더\(.*openticket\)가 이 프로젝트 밖을 가리키는 링크라 읽지도 쓰지도 않음\. .* \(broken_file\)$/m);
  assert.equal(inGot('serve', '--board', join(got, 'openticket'), '--port', '0').status, 1);
  assert.deepEqual(['status', 'stdout'].map((key) => inGot('hook', 'prompt', '--board', 'openticket')[key]), [0, '']);
  // 프로젝트 안을 가리키는 링크, --board 로 풀린 자리를 직접 준 보드는 그대로
  const inside = await tempDir();
  mkdirSync(join(inside, 'boards'));
  cpSync(mine, join(inside, 'boards', 'main'), { recursive: true });
  symlinkSync(join(inside, 'boards', 'main'), join(inside, 'openticket'));
  assert.equal(spawnSync(process.execPath, [MAIN, 'list'], { cwd: inside, encoding: 'utf8', env: ENV }).status, 0);
  assert.equal(inGot('list', '--board', mine).status, 0);
});

test('깨진 댓글 파일: turn · show 가 끝에 한 줄로 알림(--json 은 맨 위 칸 brokenFiles, 티켓의 brokenFile). 서버가 떠 있어도 같음', async () => {
  const dir = await newBoard();
  // 같은 번호를 단 댓글 둘: 깨진 파일이라 그 물음이 차례에 안 듦
  appendFileSync(join(dir, 'tickets', 'T-1.comments.md'), `### 1 me ${AT} {"intent":"ask","to":["ai"]}\n물음\n### 1 me ${AT} {"intent":"ask","to":["ai"]}\n또\n`);
  const turnLine = 'openticket file: 깨진 파일 1개(tickets/T-1.comments.md) · 그 티켓의 차례는 빠졌을 수 있음 · 자세히: openticket doctor';
  const showLine = 'openticket file: 깨진 파일 tickets/T-1.comments.md · 그 파일의 글은 앞서 성하게 읽은 판만 보임(없으면 안 보임) · 자세히: openticket doctor';
  const check = async (call) => {
    assert.deepEqual((await call(['turn', '--as', 'ai'])).stdout.trim().split('\n'), ['지금은 내 차례가 없어요', turnLine]);
    assert.deepEqual(JSON.parse((await call(['turn', '--as', 'ai', '--json'])).stdout).brokenFiles, ['tickets/T-1.comments.md']);
    assert.equal((await call(['show', 'T-1'])).stdout.trim().split('\n').at(-1), showLine);
    assert.equal(JSON.parse((await call(['show', 'T-1', '--json'])).stdout).data.brokenFile, 'tickets/T-1.comments.md');
  };
  await check(async (args) => cli(dir, args));
  // 서버의 티켓 답(GET /api/tickets/T-1)에도 같은 칸
  await serving(dir, async ({ base }) => {
    assert.equal((await (await fetch(`${base}/api/tickets/T-1`)).json()).data.brokenFile, 'tickets/T-1.comments.md');
    await check((args) => runCli(dir, args));
  });
  // 성한 보드는 그 줄도 칸도 없음
  writeFileSync(join(dir, 'tickets', 'T-1.comments.md'), '');
  assert.equal(cli(dir, ['show', 'T-1']).stdout.includes('openticket file:'), false);
  assert.equal('brokenFiles' in JSON.parse(cli(dir, ['turn', '--as', 'ai', '--json']).stdout), false);
});

test('깨진 파일 줄의 경로도 다른 줄처럼 한 줄로 펴서 60자까지(아주 긴 번호의 파일 이름)', async () => {
  const dir = await newBoard();
  writeFileSync(join(dir, 'tickets', `T-${'9'.repeat(250)}.md`), '깨진 티켓\n');
  const line = cli(dir, ['turn', '--as', 'ai']).stdout.trim().split('\n').at(-1);
  assert.match(line, /^openticket file: 깨진 파일 1개\(tickets\/T-9+…\) · 그 티켓의 차례는 빠졌을 수 있음 · 자세히: openticket doctor$/);
  assert.equal(line.match(/\((tickets\/[^)]*)\)/)[1].length, 60);
});

test('내 차례: 파일에 있던 댓글이 여러 티켓에 있으면 읽는 길을 티켓마다 명령 하나씩', async () => {
  const dir = await newBoard();
  writeFileSync(join(dir, 'tickets', 'T-2.md'), `---\nid: T-2\nlevel: task\ntitle: 가입 화면\nstatus: todo\nowner: ai\norder: 2\ncreatedAt: ${AT}\ncreatedBy: me\n---\n`);
  for (const id of ['T-1', 'T-2']) appendFileSync(join(dir, 'tickets', `${id}.comments.md`), `### 1 me ${AT} {"intent":"ask","to":["ai"]}\n남이 적어 둔 물음\n`);
  assert.equal(cli(dir, ['turn', '--as', 'ai']).stdout.trim().split('\n').at(-1),
    'openticket file: 파일에 있던 댓글 2건(T-1:c1 · T-2:c1) · 이 컴퓨터의 화면 · 명령에서 받은 글이 아니라 차례로 치지 않음 · 보기: openticket show T-1 · openticket show T-2');
});
