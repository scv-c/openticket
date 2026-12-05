import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, lstatSync, symlinkSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { connect, readDirect } from '../src/cli/client.js';
import { shellWord, startServer } from '../src/server/server.js';
import { DEFAULT_LOCAL, acquireLock, initBoard, readRun, releaseLock, writeRun } from '../src/store/board.js';
import { sampleBoard, tempDir } from './helpers.js';

const MAIN = fileURLToPath(new URL('../src/cli/main.js', import.meta.url));
const cli = (...args) => execFileSync(process.execPath, [MAIN, ...args], { encoding: 'utf8', stdio: 'pipe', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } });
const execFileAsync = promisify(execFile);

test('서버 없이 쓰는 명령도 글 하나는 보드의 한도(content.maxBytes)까지: 넘으면 too_large 이고 아무것도 안 씀', async () => {
  const { dir } = await sampleBoard();
  const config = JSON.parse(await readFile(join(dir, 'config.json'), 'utf8'));
  await writeFile(join(dir, 'config.json'), JSON.stringify({ ...config, content: { maxBytes: 1000 } }));
  const comments = () => readFile(join(dir, 'tickets', 'T-12.comments.md'), 'utf8');
  const before = await comments();
  assert.throws(() => cli('comment', 'T-12', 'x'.repeat(1001), '--note', '--board', dir), (error) => error.status === 1 && /too_large/.test(error.stderr));
  assert.equal(await comments(), before);
  assert.match(cli('comment', 'T-12', 'x'.repeat(1000), '--note', '--board', dir), /^T-12 댓글 #\d+/);
});

// 서버 없이 읽는 명령은 쓰는 명령과 같은 잠금을 쥐고 읽음: 읽는 사이에 쓰기가 끼어 반쯤 쓴 판(티켓은 고쳤고 기록은 아직)을 읽지 않게
test('서버 없이 읽는 동안에는 쓰기 잠금을 쥠: 그사이 쓰려는 곳은 잠금을 못 쥐고(locked), 다 읽으면 놓음', async () => {
  const { dir } = await sampleBoard();
  const during = await readDirect({ dir, base: null }, {}, () => acquireLock(dir, 0).then(() => releaseLock(dir).then(() => 'taken'), (error) => error.code));
  assert.equal(during, 'locked');
  await acquireLock(dir, 0);
  await releaseLock(dir);
});

// 떠 있는 서버를 알리는 run/server.json 은 이 컴퓨터의 run/(들어온 길의 표시가 맞음)일 때만 믿음
test('이 컴퓨터의 run/ 이 아니면 run/server.json 을 믿지 않고, 서버 없이 읽을 때처럼 잠금을 쥐고 읽음', async () => {
  const { dir } = await sampleBoard();
  await writeFile(join(dir, 'run', 'origin.jsonl'), '{"owner":"0"}\n');
  await writeRun(dir, 'server', { pid: 1, port: 4519, token: 'x' });
  const during = await readDirect({ dir, base: null }, {}, () => acquireLock(dir, 0).then(() => releaseLock(dir).then(() => 'taken'), (error) => error.code));
  assert.equal(during, 'locked');
});

// 잠금은 반쯤 쓴 판을 피하려고 쥐는 것이라, 산 프로세스가 오래 쥐고 있으면 읽기는 짧게 기다린 뒤 잠금 없이 읽음(멈추거나 locked 로 끝나지 않음)
test('다른 곳이 잠금을 오래 쥐고 있어도 읽는 명령 · 훅 글은 짧게 기다린 뒤 잠금 없이 읽음', async () => {
  const { dir } = await sampleBoard();
  await acquireLock(dir);
  try {
    const run = (...args) => spawnSync(process.execPath, [MAIN, ...args, '--board', dir], { encoding: 'utf8', input: '{}', timeout: 30_000, env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } });
    const list = run('list');
    assert.deepEqual([list.status, /^T-12 /m.test(list.stdout)], [0, true], list.stderr);
    assert.match(run('hook', 'prompt').stdout, /^Open ticket: /);
  } finally {
    await releaseLock(dir);
  }
});

// 서버 없이 쓰는 명령은 잠금을 쥔 채 받는 곳(llm)으로 보냄: 그 명령이 띄운 쪽도 같은 보드를 읽음
test('서버 없이 보내는 명령이 잠금을 쥔 채 보내기를 기다리는 동안, 보내기가 띄운 명령도 같은 보드를 읽음', async () => {
  const dir = join(await tempDir(), 'openticket');
  await initBoard(dir);
  const listed = join(await tempDir(), 'listed.txt');
  const command = `${shellWord(process.execPath)} ${shellWord(MAIN)} list --board ${shellWord(dir)} > ${shellWord(listed)}`;
  await writeFile(join(dir, 'config.local.json'), JSON.stringify({ ...DEFAULT_LOCAL, defaultMode: 'llm', llmCommand: command }));
  const made = spawnSync(process.execPath, [MAIN, 'new', 'task', '보낼 일', '--board', dir], {
    encoding: 'utf8', timeout: 60_000, env: { ...process.env, CLAUDE_CODE_SESSION_ID: '', OPENTICKET_ALLOW_DELIVERY: '1' },
  });
  assert.equal(made.status, 0, made.stderr);
  assert.match(await readFile(listed, 'utf8'), /^T-1 \[[^\]]+\] 보낼 일 · /m);
});

// git 으로 받은 보드에는 run/ 이 없음(git 에 안 실림): 서버 없이 쓰는 첫 명령이 잠금 자리를 만들고 씀.
// run/ 이 링크면 따라가지 않고 멈추고(broken_file), 보드가 아닌 폴더에는 run/ 을 만들지 않음
test('run/ 이 없는 보드(받은 보드)에서도 서버 없이 쓰는 첫 명령이 됨: 잠금 자리를 만듦. run/ 이 링크면 멈추고, 보드가 아닌 폴더에는 안 만듦', async () => {
  const dir = join(await tempDir(), 'openticket');
  await initBoard(dir);
  await rm(join(dir, 'run'), { recursive: true });
  assert.match(cli('new', 'task', '받은 보드의 첫 일', '--board', dir), /^T-1 /);
  assert.equal(lstatSync(join(dir, 'run')).isDirectory(), true);

  const outside = await tempDir();
  await rm(join(dir, 'run'), { recursive: true });
  symlinkSync(outside, join(dir, 'run'));
  assert.throws(() => cli('new', 'task', '링크 보드의 일', '--board', dir), (error) => error.status === 1 && /\(broken_file\)/.test(error.stderr));
  assert.deepEqual(await readdir(outside), []);

  const plain = await tempDir();
  assert.throws(() => cli('new', 'task', '보드 아닌 폴더의 일', '--board', plain), (error) => error.status === 1);
  assert.equal(existsSync(join(plain, 'run')), false);
});

test('run 이 폴더가 아니면(보통 파일) 쓰는 명령도 읽는 명령처럼 깨진 파일로 멈춤(날것의 오류 없이)', async () => {
  const dir = join(await tempDir(), 'openticket');
  await initBoard(dir);
  await rm(join(dir, 'run'), { recursive: true });
  await writeFile(join(dir, 'run'), '');
  for (const args of [['list'], ['new', 'task', '일']]) {
    assert.throws(() => cli(...args, '--board', dir), (error) => error.status === 1 && /\(broken_file\)\n$/.test(error.stderr), args[0]);
  }
});

test('잠금 자리에 이 도구의 잠금 꼴(<pid> <표시 32자>, 빈 파일)이 아닌 것이 있으면 읽는 명령은 지우지 않고 잠금 없이 읽음. 쓰는 명령의 locked 글에는 묵은 잠금을 푸는 길', async () => {
  const folder = await tempDir();
  await writeFile(join(folder, 'config.json'), '{"name":"other-app","port":8080}\n');
  await mkdir(join(folder, 'run'));
  await writeFile(join(folder, 'run', 'write.lock'), '다른 프로그램의 잠금\n');
  const read = (...args) => spawnSync(process.execPath, [MAIN, ...args, '--board', folder], { encoding: 'utf8', timeout: 30_000, env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } });
  for (const args of [['list'], ['people'], ['doctor']]) assert.equal(read(...args).status, 0, args[0]);
  assert.equal(await readFile(join(folder, 'run', 'write.lock'), 'utf8'), '다른 프로그램의 잠금\n');
  await rm(join(folder, 'run', 'write.lock'));
  await mkdir(join(folder, 'run', 'write.lock'));
  await writeFile(join(folder, 'run', 'write.lock', 'keep.txt'), '안의 파일\n');
  assert.equal(read('list').status, 0);
  assert.equal(await readFile(join(folder, 'run', 'write.lock', 'keep.txt'), 'utf8'), '안의 파일\n');

  const { dir } = await sampleBoard();
  await acquireLock(dir);
  try {
    await assert.rejects(acquireLock(dir, 0), (error) => error.code === 'locked' && error.message.endsWith('묵은 잠금(그 pid 의 프로세스가 없음)이면 run/write.lock 을 지우면 됨'));
  } finally {
    await releaseLock(dir);
  }
});

test('보드가 아닌 폴더를 --board 로 주면 읽는 명령 · 쓰는 명령 모두 그 폴더에 있는 것을 건드리지 않고 not_found', async () => {
  const asFile = await tempDir();
  await mkdir(join(asFile, 'run'));
  await writeFile(join(asFile, 'run', 'write.lock'), '다른 프로그램의 것\n');
  const asFolder = await tempDir();
  await mkdir(join(asFolder, 'run', 'write.lock'), { recursive: true });
  await writeFile(join(asFolder, 'run', 'write.lock', 'keep.txt'), '안의 파일\n');
  for (const plain of [asFile, asFolder]) {
    for (const args of [['list'], ['show', 'T-1'], ['doctor'], ['new', 'task', '보드 아닌 폴더의 일']]) {
      assert.throws(() => cli(...args, '--board', plain), (error) => error.status === 1 && /\(not_found\)\n$/.test(error.stderr), args.join(' '));
    }
  }
  assert.equal(await readFile(join(asFile, 'run', 'write.lock'), 'utf8'), '다른 프로그램의 것\n');
  assert.equal(await readFile(join(asFolder, 'run', 'write.lock', 'keep.txt'), 'utf8'), '안의 파일\n');
});

// 명령이 서버를 찾는 길: run/server.json 의 pid 가 살아 있고 포트가 1~65535 의 정수이고,
// 그 포트의 서버가 뜰 때 만든 표(GET /api/health)가 파일의 표와 같을 때만 그 주소로. 아니면 파일을 직접 읽고 씀
test('run/server.json 의 표가 그 포트에서 듣는 서버의 표와 같을 때만 그 서버로. 표가 없거나 다르거나 포트가 정수가 아니면 떠 있는 서버가 없는 것으로', async () => {
  const { dir } = await sampleBoard();
  const { dir: other } = await sampleBoard();
  const server = await startServer({ dir, port: 0 });
  try {
    const own = await readRun(dir, 'server', null);
    assert.equal(typeof own.token, 'string');
    assert.equal((await connect({ board: dir })).base, `http://127.0.0.1:${server.port}`);
    for (const planted of [{ pid: own.pid, port: own.port }, { ...own, token: 'x' }, { pid: 1, port: own.port, token: '' }]) {
      await writeRun(other, 'server', planted);
      assert.equal((await connect({ board: other })).base, null, JSON.stringify(planted));
    }
    for (const port of ['4999@example.com', '1/x', 0, 70000, 1.5, null]) {
      await writeRun(other, 'server', { ...own, port });
      assert.equal((await connect({ board: other })).base, null, String(port));
    }
  } finally {
    await server.close();
  }
});

test('다른 보드의 서버를 가리키는 run/server.json 이 있어도 명령은 그 보드의 파일을 읽고 쓰고, serve 도 그 보드에 뜸', async () => {
  const { dir } = await sampleBoard();
  const empty = join(await tempDir(), 'openticket');
  await initBoard(empty);
  const server = await startServer({ dir, port: 0 });
  // 서버가 이 시험 프로세스 안에 있으므로 명령은 기다리지 않고 돌림(execFileSync 면 서버가 답하지 못함)
  const run = async (...args) => (await execFileAsync(process.execPath, [MAIN, ...args], { env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } })).stdout;
  try {
    await writeRun(empty, 'server', { pid: 1, port: server.port });
    const tickets = () => readdir(join(dir, 'tickets'));
    const before = await tickets();
    assert.equal((await run('list', '--board', empty)).trim(), '(티켓 없음)');
    assert.match(await run('new', 'task', '빈 보드의 첫 일', '--board', empty), /^T-1 /);
    assert.deepEqual([await readdir(join(empty, 'tickets')), await tickets()], [['T-1.md'], before]);
    const served = spawn(process.execPath, [MAIN, 'serve', '--board', empty, '--port', '0'], { env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } });
    const line = await new Promise((done) => {
      let out = '';
      served.stdout.on('data', (chunk) => (out += chunk) && out.includes('\n') && done(out));
      served.on('exit', () => done(out));
    });
    served.kill();
    assert.match(line, /^openticket 서버: http:\/\/127\.0\.0\.1:\d+ \(보드 /);
  } finally {
    await server.close();
  }
});
