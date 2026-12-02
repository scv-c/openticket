import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toWebpAside } from '../src/server/convert.js';
import { pngOf } from './helpers.js';

// 서버의 그림 바꾸기는 따로 도는 스레드에서 한 번에 하나씩: 큰 그림 여럿이 한꺼번에 와도 메모리를 겹쳐 쓰지 않게
test('그림 바꾸기는 한 번에 하나씩: 먼저 온 큰 그림이 끝나야 뒤에 온 작은 그림이 시작', async () => {
  const noise = (x, y) => {
    const v = Math.imul(x * 7919 + y * 104729, 2654435761) >>> 0;
    return [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, 255];
  };
  const big = pngOf(600, 600, noise);
  const small = pngOf(2, 2, () => [0, 0, 0, 255]);
  const order = [];
  const [first, second] = await Promise.all([
    toWebpAside(big, 8 << 20).then((result) => (order.push('big'), result)),
    toWebpAside(small, 8 << 20).then((result) => (order.push('small'), result)),
  ]);
  assert.deepEqual(order, ['big', 'small']);
  assert.deepEqual([first.from, first.scale, second.from], ['png', 1, 'png']);
  await assert.rejects(toWebpAside(Buffer.from('그림 아님'), 8 << 20), { code: 'unsupported_type' });
  assert.equal((await toWebpAside(small, 8 << 20)).from, 'png');
});
