import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect } from '../src/cli/client.js';
import { writeRun } from '../src/store/board.js';
import { sampleBoard } from './helpers.js';

const MAIN = fileURLToPath(new URL('../src/cli/main.js', import.meta.url));
const cli = (...args) => execFileSync(process.execPath, [MAIN, ...args], { encoding: 'utf8', stdio: 'pipe', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } });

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

// 명령이 서버를 찾는 길: run/server.json 의 pid 가 살아 있고 포트가 1~65535 의 정수일 때만 그 주소로
test('run/server.json 의 포트가 정수가 아니면 떠 있는 서버가 없는 것으로(파일을 직접 읽고 씀)', async () => {
  const { dir } = await sampleBoard();
  await writeRun(dir, 'server', { pid: process.pid, port: 4999 });
  assert.equal((await connect({ board: dir })).base, 'http://127.0.0.1:4999');
  for (const port of ['4999@example.com', '1/x', 0, 70000, 1.5, null]) {
    await writeRun(dir, 'server', { pid: process.pid, port });
    assert.equal((await connect({ board: dir })).base, null, String(port));
  }
});
