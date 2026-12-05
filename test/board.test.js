import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { commit, loadBoard, readImageFile, reloadFile, scanFiles } from '../src/store/board.js';
import { checkBoard } from '../src/core/doctor.js';
import { addComment } from '../src/core/tickets.js';
import { serveImage } from '../src/server/http.js';
import { startServer } from '../src/server/server.js';
import { ctx, sampleBoard, tempDir } from './helpers.js';

const MAIN = fileURLToPath(new URL('../src/cli/main.js', import.meta.url));

// 보드 폴더 안의 심볼릭 링크는 따라가지 않음: 폴더 밖을 읽거나 쓰지 않고, 점검이 짚음
async function outsideFolder() {
  const outside = await tempDir();
  writeFileSync(join(outside, 'note.txt'), '밖의 글\n');
  return outside;
}

test('링크는 따라가지 않음: 댓글 파일 · 그림 · 그림 폴더. 밖의 파일은 그대로이고 점검이 짚음, 서버는 뜰 때 그 까닭을 찍음', async () => {
  const { dir } = await sampleBoard();
  const outside = await outsideFolder();
  symlinkSync(join(outside, 'note.txt'), join(dir, 'tickets', 'T-13.comments.md'));
  mkdirSync(join(dir, 'images', 'T-12'), { recursive: true });
  symlinkSync(join(outside, 'note.txt'), join(dir, 'images', 'T-12', '1.webp'));
  symlinkSync(outside, join(dir, 'images', 'T-15'));
  const state = await loadBoard(dir);

  assert.equal(state.broken['T-13'].path, 'tickets/T-13.comments.md');
  const comment = { n: 1, by: 'me', at: '2026-12-03T11:00:00+09:00', text: 'x', intent: 'note', to: [] };
  await assert.rejects(commit(state, { comments: [{ ticket: 'T-13', comment }] }), { code: 'broken_file' });
  await assert.rejects(commit(state, { uploads: [{ ticket: 'T-15', file: '1.webp', bytes: Buffer.from('x') }] }), { code: 'broken_file' });
  await assert.rejects(readImageFile(dir, '/images/T-12/1.webp'), { code: 'broken_file' });
  await assert.rejects(serveImage({}, dir, '/images/T-12/1.webp'), { code: 'not_found' });

  assert.equal(readFileSync(join(outside, 'note.txt'), 'utf8'), '밖의 글\n');
  assert.deepEqual(readdirSync(outside), ['note.txt']);
  const problems = checkBoard(state, await scanFiles(state)).filter((p) => p.code === 'broken_file').map((p) => p.path);
  assert.deepEqual(problems, ['images/T-12/1.webp', 'images/T-15', 'tickets/T-13.comments.md']);

  const lines = [];
  const print = console.error;
  console.error = (...args) => lines.push(args.join(' '));
  await (await startServer({ dir, port: 0 }).finally(() => (console.error = print))).close();
  assert.deepEqual(lines, ['깨진 파일: 심볼릭 링크라 따라가지 않음(보드 폴더 밖을 가리킬 수 있음): tickets/T-13.comments.md']);
});

test('기록 파일이 링크면 보드를 읽지 않음, 쓸 자리에 놓인 임시 파일 링크는 따라가지 않음', async () => {
  const { dir } = await sampleBoard();
  const outside = await outsideFolder();
  symlinkSync(join(outside, 'note.txt'), join(dir, 'tickets', `T-12.md.${process.pid}.tmp`));
  const state = await loadBoard(dir);
  await commit(state, { tickets: [state.tickets['T-12']] });
  assert.equal(readFileSync(join(outside, 'note.txt'), 'utf8'), '밖의 글\n');
  assert.ok(lstatSync(join(dir, 'tickets', 'T-12.md')).isFile());

  rmSync(join(dir, 'events.jsonl'));
  symlinkSync(join(outside, 'note.txt'), join(dir, 'events.jsonl'));
  await assert.rejects(loadBoard(dir), { code: 'broken_file' });
});

test('끊긴 링크: tickets 가 끊긴 링크면 보드를 읽지 않고(서버도 안 뜸), 그림 폴더가 끊긴 링크면 붙이기가 깨진 파일로 멈춤. 밖에는 아무것도 안 생김', async () => {
  const { dir } = await sampleBoard();
  const gone = join(await tempDir(), 'gone');
  rmSync(join(dir, 'tickets'), { recursive: true });
  symlinkSync(gone, join(dir, 'tickets'));
  await assert.rejects(loadBoard(dir), { code: 'broken_file', message: '심볼릭 링크라 따라가지 않음(보드 폴더 밖을 가리킬 수 있음): tickets' });
  await assert.rejects(startServer({ dir, port: 0 }), { code: 'broken_file' });
  const cli = (...args) => spawnSync(process.execPath, [MAIN, ...args, '--board', dir], { encoding: 'utf8', timeout: 10_000, env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } });
  for (const args of [['list'], ['new', 'task', '새 일']]) {
    const run = cli(...args);
    assert.deepEqual([run.status, run.stderr], [1, 'openticket: 심볼릭 링크라 따라가지 않음(보드 폴더 밖을 가리킬 수 있음): tickets (broken_file)\n']);
  }

  // 그림 폴더가 끊긴 링크: 읽기는 그대로, 그림을 쓸 자리는 링크 너머라 깨진 파일
  rmSync(join(dir, 'tickets'));
  mkdirSync(join(dir, 'tickets'));
  rmSync(join(dir, 'images'), { recursive: true });
  symlinkSync(gone, join(dir, 'images'));
  const state = await loadBoard(dir);
  await assert.rejects(commit(state, { uploads: [{ ticket: 'T-15', file: '1.webp', bytes: Buffer.from('x') }] }), { code: 'broken_file' });
  assert.deepEqual(readdirSync(join(gone, '..')), []);
});

test('run 이 끊긴 링크거나 폴더가 아니면 보드를 읽지 않음: 읽는 명령 · 서버가 깨진 파일로 멈춤(날것의 오류 없이). 밖에는 아무것도 안 생김', async () => {
  const { dir } = await sampleBoard();
  const gone = join(await tempDir(), 'gone');
  rmSync(join(dir, 'run'), { recursive: true });
  symlinkSync(gone, join(dir, 'run'));
  await assert.rejects(loadBoard(dir), { code: 'broken_file', message: '심볼릭 링크라 따라가지 않음(보드 폴더 밖을 가리킬 수 있음): run' });
  await assert.rejects(startServer({ dir, port: 0 }), { code: 'broken_file' });
  const list = spawnSync(process.execPath, [MAIN, 'list', '--board', dir], { encoding: 'utf8', timeout: 10_000, env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } });
  assert.deepEqual([list.status, list.stderr], [1, 'openticket: 심볼릭 링크라 따라가지 않음(보드 폴더 밖을 가리킬 수 있음): run (broken_file)\n']);
  assert.deepEqual(readdirSync(join(gone, '..')), []);
  rmSync(join(dir, 'run'));
  writeFileSync(join(dir, 'run'), '');
  await assert.rejects(loadBoard(dir), { code: 'broken_file' });
});

test('티켓은 파일 이름 차례로 읽음(폴더를 읽는 차례는 기계마다 달라서): 티켓을 훑는 차례가 같음', async () => {
  const { dir } = await sampleBoard();
  for (const id of ['T-30', 'T-4', 'M-2']) writeFileSync(join(dir, 'tickets', `${id}.md`), `---\nid: ${id}\nlevel: task\ntitle: ${id}\nstatus: todo\norder: 1\n---\n`);
  const ids = readdirSync(join(dir, 'tickets')).filter((name) => !name.includes('.comments.')).map((name) => name.slice(0, -3));
  assert.deepEqual(Object.keys((await loadBoard(dir)).tickets), ids.toSorted());
});

test('설정 JSON 은 보통 파일만 읽음(아니면 깨진 파일). 쓰는 법은 그 보드 아래에서도 바로 찍음', async () => {
  const project = await tempDir();
  const board = join(project, 'openticket');
  mkdirSync(board);
  // 보통 파일이 아닌 config.json(이름 붙은 파이프). 명령은 따로 띄워 10초 안에 끝나는지 봄
  assert.equal(spawnSync('mkfifo', [join(board, 'config.json')]).status, 0);
  const cli = (...args) => spawnSync(process.execPath, [MAIN, ...args], { cwd: project, encoding: 'utf8', timeout: 10_000, env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } });
  const help = cli('--help');
  assert.deepEqual([help.status, help.stdout.split('\n')[0]], [0, '쓰는 법: openticket <명령> [옵션]']);
  const list = cli('list');
  assert.deepEqual([list.status, list.stderr.includes('config.json'), list.stderr.endsWith('(broken_file)\n')], [1, true, true]);
});

test('보드 폴더 자체가 링크여도 그 안은 그대로 읽고 씀', async () => {
  const { dir } = await sampleBoard();
  const link = join(await tempDir(), 'openticket');
  symlinkSync(dir, link);
  const state = await loadBoard(link);
  assert.deepEqual(state.broken, {});
  await commit(state, addComment(state, 'T-12', { text: '링크 보드', intent: 'note' }, ctx('me')));
  assert.match(readFileSync(join(dir, 'tickets', 'T-12.comments.md'), 'utf8'), /링크 보드/);
});

test('머리 칸 이름이 물려받는 이름인 티켓 파일은 그 파일만 깨진 파일: 보드 · 서버 · 명령이 뜨고 나머지 티켓은 그대로', async () => {
  const { dir } = await sampleBoard();
  const ticketFiles = readdirSync(join(dir, 'tickets')).filter((name) => /^[MT]-\d+\.md$/.test(name)).length;
  const path = join(dir, 'tickets', 'T-13.md');
  writeFileSync(path, readFileSync(path, 'utf8').replace('\ntitle:', '\nconstructor: 1\ntitle:'));
  const state = await loadBoard(dir);
  assert.deepEqual([state.broken['T-13'].path, state.broken['T-13'].line, Object.keys(state.tickets).length], ['tickets/T-13.md', 4, ticketFiles - 1]);

  const lines = [];
  const print = console.error;
  console.error = (...args) => lines.push(args.join(' '));
  await (await startServer({ dir, port: 0 }).finally(() => (console.error = print))).close();
  assert.deepEqual(lines, ['깨진 파일: tickets/T-13.md 4째 줄']);
  const list = spawnSync(process.execPath, [MAIN, 'list', '--board', dir], { encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } });
  assert.equal(list.status, 0, list.stderr);
  assert.deepEqual([/^T-12 /m.test(list.stdout), /^T-13 /m.test(list.stdout)], [true, false]);
});

test('티켓 · 댓글 파일 하나를 읽다가 어떤 오류가 나도 그 파일만 깨진 파일(경로와 까닭)', async () => {
  const { state } = await sampleBoard();
  state.known = {
    get: () => {
      throw new TypeError('읽다가 남');
    },
  };
  const change = await reloadFile(state, 'T-13.md');
  assert.deepEqual([change.error.code, state.broken['T-13']], ['broken_file', { path: 'tickets/T-13.md', message: 'tickets/T-13.md: 읽지 못함(읽다가 남)' }]);
});
