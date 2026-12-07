import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodePng } from '../src/core/png.js';
import { encodeWebp } from '../src/core/webp.js';
import { imageType, toWebp } from '../src/core/images.js';
import { makePng, pngOf } from './helpers.js';
import { readWebp } from './webp-reader.js';

const argb = ([r, g, b, a = 255]) => ((a << 24) | (r << 16) | (g << 8) | b) >>> 0;
const samePixels = (a, b) => a.length === b.length && a.every((p, i) => p === b[i]);
// 낮은 깊이의 표본을 한 바이트에 앞에서부터 채움
const pack = (values, depth) => {
  const out = new Array(Math.ceil((values.length * depth) / 8)).fill(0);
  values.forEach((v, i) => { out[(i * depth) >> 3] |= v << (8 - depth - ((i * depth) & 7)); });
  return out;
};

// 쓰고 다시 읽으면 크기와 픽셀이 같음
function roundTrip(image) {
  const webp = encodeWebp(image);
  const back = readWebp(webp);
  assert.deepEqual([back.width, back.height], [image.width, image.height]);
  assert.ok(samePixels(back.pixels, image.pixels), '다시 읽은 픽셀이 다름');
  return { webp, back };
}

test('PNG 읽기: 색 종류 다섯, 깊이 1 ~ 16, 투명(tRNS), 비월(Adam7)을 모두 ARGB 픽셀로', () => {
  const cases = [];
  // 회색 1비트(체크 무늬), 회색 2비트 + 투명 값 1, 회색 4비트
  const bits = (w, h, f) => Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => f(x, y)));
  const check1 = bits(10, 3, (x, y) => (x + y) % 2);
  cases.push([{ width: 10, height: 3, depth: 1, type: 0, rows: check1.map((r) => pack(r, 1)) }, check1.flat().map((v) => argb([v * 255, v * 255, v * 255]))]);
  const gray2 = bits(7, 2, (x, y) => (x + y) % 4);
  cases.push([{ width: 7, height: 2, depth: 2, type: 0, trns: [0, 1], rows: gray2.map((r) => pack(r, 2)) }, gray2.flat().map((v) => argb([v * 85, v * 85, v * 85, v === 1 ? 0 : 255]))]);
  const gray4 = bits(5, 2, (x, y) => x * 3 + y);
  cases.push([{ width: 5, height: 2, depth: 4, type: 0, rows: gray4.map((r) => pack(r, 4)) }, gray4.flat().map((v) => argb([v * 17, v * 17, v * 17]))]);
  // 회색 + 투명 8비트, RGB 8비트 + 투명 색 하나, RGBA 16비트(위 8비트만)
  cases.push([{ width: 2, height: 2, type: 4, rows: [[10, 255, 20, 0], [30, 128, 40, 64]] }, [[10, 10, 10, 255], [20, 20, 20, 0], [30, 30, 30, 128], [40, 40, 40, 64]].map(argb)]);
  cases.push([{ width: 2, height: 1, type: 2, trns: [0, 9, 0, 8, 0, 7], rows: [[9, 8, 7, 1, 2, 3]] }, [argb([9, 8, 7, 0]), argb([1, 2, 3])]]);
  cases.push([{ width: 1, height: 2, depth: 16, type: 6, rows: [[0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc, 0xff, 0xff], [0, 1, 2, 3, 4, 5, 0x80, 0]] }, [argb([0x12, 0x56, 0x9a, 0xff]), argb([0, 2, 4, 0x80])]]);
  // 팔레트 4비트 + 앞 세 색만 투명값
  const palette = [255, 0, 0, 0, 255, 0, 0, 0, 255, 9, 9, 9, 200, 100, 50];
  const indexes = [0, 1, 2, 3, 4, 2];
  cases.push([{ width: 6, height: 1, depth: 4, type: 3, palette, trns: [0, 128, 255], rows: [pack(indexes, 4)] },
    indexes.map((i) => argb([palette[i * 3], palette[i * 3 + 1], palette[i * 3 + 2], [0, 128, 255][i] ?? 255]))]);
  for (const [spec, expected] of cases) assert.deepEqual([...decodePng(makePng(spec)).pixels], expected, JSON.stringify(spec).slice(0, 60));

  // 비월: 일곱 쪽마다 그 쪽의 픽셀만 모은 줄. 비월 아닌 같은 그림과 같아야 함
  const color = (x, y) => [x * 20, y * 25, (x * y) % 256, 255 - x];
  const passes = [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]];
  const rows = passes.flatMap(([x0, y0, dx, dy]) => {
    const out = [];
    for (let y = y0; y < 10; y += dy) {
      const row = [];
      for (let x = x0; x < 9; x += dx) row.push(...color(x, y));
      if (row.length) out.push(row);
    }
    return out;
  });
  assert.ok(samePixels(decodePng(makePng({ width: 9, height: 10, interlace: 1, rows })).pixels, decodePng(pngOf(9, 10, color)).pixels));

  // 색 프로필(iCCP)은 풀어서 그대로
  assert.deepEqual(decodePng(makePng({ width: 1, height: 1, rows: [[1, 2, 3, 4]], icc: Buffer.from('display profile') })).icc, Buffer.from('display profile'));
});

test('PNG 읽기: 깨진 것과 화소가 너무 많은 것은 풀기 전에 막음', () => {
  assert.throws(() => decodePng(Buffer.concat([makePng({ width: 2, height: 2, rows: [[1, 2, 3, 4]] })])), { code: 'unsupported_type' });
  // 6000×6000(3600만 화소)이라 적힌 머리: 실제 데이터는 작아도 풀지 않음
  const claim = makePng({ width: 1, height: 1, rows: [[0, 0, 0, 0]] });
  claim.writeUInt32BE(6000, 16);
  claim.writeUInt32BE(6000, 20);
  assert.throws(() => decodePng(claim), { code: 'too_large' });
});

test('WebP 쓰기: 화면 같은 그림은 초록 빼기만, 사진 같은 그림은 예측까지, 색이 적으면 팔레트. 다시 읽으면 같은 픽셀', () => {
  // 화면: 맨 위 막대, 되풀이되는 글자, 칸 선, 아래 색 띠(색 256 개 넘김)
  const glyph = [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001];
  const screen = decodePng(pngOf(300, 140, (x, y) => {
    if (y < 16) return [32, 36, 44, 255];
    if (y >= 130) return [x % 256, (y * 9) % 256, 128, 255];
    const cx = x % 40, cy = (y - 16) % 24;
    if (cx < 5 && cy < 7 && (glyph[cy] >> (4 - cx)) & 1) return [20, 20, 20, 255];
    return cx === 39 || cy === 23 ? [220, 222, 226, 255] : [250, 250, 250, 255];
  }));
  assert.deepEqual(roundTrip(screen).back.transforms, [2]);

  // 사진: 부드러운 기울기 + 작은 잡음(되풀이가 없어 예측이 이김)
  let seed = 7;
  const noise = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 24) % 7;
  const photo = decodePng(pngOf(160, 120, (x, y) => [(x * 2 + noise()) & 255, (y * 2 + noise()) & 255, (x + y + noise()) & 255, 255]));
  assert.deepEqual(roundTrip(photo).back.transforms, [2, 0]);

  // 팔레트: 색 2 · 3 · 12 · 200 개(색이 적을수록 한 칸에 여러 픽셀을 묶음), 투명이 섞인 것
  for (const colors of [2, 3, 12, 200]) {
    const image = decodePng(pngOf(37, 11, (x, y) => {
      const i = (x * 7 + y * 13) % colors;
      return [i, 255 - i, (i * 3) % 256, i % 5 === 4 ? 0 : 255];
    }));
    const { back } = roundTrip(image);
    assert.deepEqual([back.transforms, back.alpha], [[3], colors >= 5 ? 1 : 0]);
  }

  // 아주 작은 그림과 투명
  for (const [w, h] of [[1, 1], [1, 7], [7, 1]]) roundTrip(decodePng(pngOf(w, h, (x, y) => [x * 30, y * 30, 99, 200])));
});

test('WebP 쓰기: 색 프로필이 있으면 VP8X(프로필 표시)와 ICCP 를 앞에 둠', () => {
  const icc = Buffer.from('fake display profile, odd length');
  const image = decodePng(makePng({ width: 3, height: 2, rows: [[1, 2, 3, 255, 4, 5, 6, 255, 7, 8, 9, 255], [9, 8, 7, 255, 6, 5, 4, 255, 3, 2, 1, 128]], icc }));
  const { webp, back } = roundTrip(image);
  assert.deepEqual(back.icc, icc);
  assert.equal(back.vp8x[0], 0x20 | 0x10);
  assert.deepEqual([back.vp8x.readUIntLE(4, 3) + 1, back.vp8x.readUIntLE(7, 3) + 1], [3, 2]);
  assert.equal(imageType(webp), 'webp');
});

test('WebP 쓰기: 저장소의 화면 캡처(docs/images/board.png)는 픽셀 그대로 PNG 의 절반보다 작게', () => {
  const png = readFileSync(new URL('../docs/images/board.png', import.meta.url));
  const { webp } = roundTrip(decodePng(png));
  assert.ok(webp.length < png.length / 2, `${webp.length} / ${png.length}`);
});

test('toWebp: PNG 는 바꾸고 WebP 는 그대로, JPEG · GIF · 그림 아닌 것은 거절, 한도를 넘으면 반씩 줄이고 그래도 안 되면 too_large', () => {
  const png = readFileSync(new URL('../docs/images/board.png', import.meta.url));
  const full = toWebp(png, 1024 * 1024);
  assert.deepEqual([full.from, full.scale, imageType(full.bytes)], ['png', 1, 'webp']);
  assert.equal(toWebp(full.bytes, 1024 * 1024).bytes, full.bytes);
  assert.throws(() => toWebp(full.bytes, 1000), { code: 'too_large', message: /WebP 그림이 한도 1KB를 넘음/ });

  // 한도는 제 크기 WebP 보다 1바이트 작게: 화면 캡처를 다시 찍어도 한 번 반으로 줄여 듦. 반 크기도 그 캡처의 크기에서 셈(홀수는 올림)
  const limit = full.bytes.length - 1;
  const halfSize = [Math.ceil(readWebp(full.bytes).width / 2), Math.ceil(readWebp(full.bytes).height / 2)];
  const half = toWebp(png, limit);
  assert.equal(half.scale, 0.5);
  assert.deepEqual([readWebp(half.bytes).width, readWebp(half.bytes).height], halfSize);
  assert.ok(half.bytes.length <= limit);
  assert.throws(() => toWebp(png, 200), { code: 'too_large', message: new RegExp(`안에 들지 않음: ${halfSize.join('×')}로 줄여도`) });

  assert.throws(() => toWebp(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]), 1e6), { code: 'unsupported_type', message: /JPEG 그림은 WebP로 바꾸지 못함/ });
  assert.throws(() => toWebp(Buffer.from('GIF89a......'), 1e6), { code: 'unsupported_type', message: /GIF/ });
  assert.throws(() => toWebp(Buffer.from('<html>'), 1e6), { code: 'unsupported_type', message: /그림이 아님/ });
});
