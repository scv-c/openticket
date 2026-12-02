import { test } from 'node:test';
import assert from 'node:assert/strict';
import { connect } from '../src/cli/client.js';
import { writeRun } from '../src/store/board.js';
import { sampleBoard } from './helpers.js';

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
