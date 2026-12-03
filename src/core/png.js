import { inflateSync } from 'node:zlib';
import { t } from '../i18n.js';
import { fail } from './errors.js';

// PNG 읽기: 바이트 → { width, height, pixels(ARGB 한 칸에 한 픽셀), icc(색 프로필 또는 null) }.
// 색 종류 다섯(회색, RGB, 팔레트, 회색+투명, RGBA), 깊이 1 ~ 16, 비월(Adam7) 모두. 16비트는 위 8비트만
// 화소 수는 MAX_PIXELS 까지: 작게 눌린 거대한 그림이 메모리를 다 먹지 않게 풀기 전에 막음(바꾸면 글 image.png.pixels 의 한도도)
export const MAX_PIXELS = 25_000_000;
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
const ADAM7 = [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]];

// 못 읽는 까닭(언어 묶음의 열쇠와 그 값)
const broken = (key, values) => fail('unsupported_type', t('image.png.broken', { why: t(key, values) }));

/**
 * PNG 바이트 → 픽셀.
 * @param {Buffer} bytes PNG 파일
 * @returns {{width: number, height: number, pixels: Uint32Array, icc: Buffer|null}} pixels 는 ARGB 한 칸에 한 픽셀(왼쪽 위부터 줄 차례).
 *   못 읽으면 unsupported_type, MAX_PIXELS 를 넘으면 too_large 를 던짐
 */
export function decodePng(bytes) {
  let width = 0, height = 0, depth = 0, type = 0, interlace = 0, palette = null, trns = null, icc = null;
  const idat = [];
  for (let pos = 8; pos + 8 <= bytes.length;) {
    const length = bytes.readUInt32BE(pos);
    const kind = bytes.toString('latin1', pos + 4, pos + 8);
    const data = bytes.subarray(pos + 8, pos + 8 + length);
    pos += 12 + length;
    if (kind === 'IHDR' && data.length >= 13) [width, height, depth, type, interlace] = [data.readUInt32BE(0), data.readUInt32BE(4), data[8], data[9], data[12]];
    else if (kind === 'PLTE') palette = data;
    else if (kind === 'tRNS') trns = data;
    else if (kind === 'IDAT') idat.push(data);
    else if (kind === 'iCCP') icc = profile(data);
    else if (kind === 'IEND') break;
  }
  const channels = CHANNELS[type];
  if (!width || !height || !channels || ![1, 2, 4, 8, 16].includes(depth) || (type === 3 && !palette)) broken('image.png.head');
  if (width * height > MAX_PIXELS) fail('too_large', t('image.png.pixels', { width, height }));

  // 줄마다 거르기 1바이트 + 줄 바이트. 비월이면 일곱 쪽의 작은 그림이 잇달아 있음
  const passes = (interlace ? ADAM7 : [[0, 0, 1, 1]])
    .map(([x0, y0, dx, dy]) => ({ x0, y0, dx, dy, w: Math.ceil((width - x0) / dx), h: Math.ceil((height - y0) / dy) }))
    .filter((p) => p.w > 0 && p.h > 0);
  const strideOf = (w) => Math.ceil((w * channels * depth) / 8);
  const expected = passes.reduce((sum, p) => sum + p.h * (1 + strideOf(p.w)), 0);
  let raw;
  try {
    raw = inflateSync(Buffer.concat(idat), { maxOutputLength: expected + (1 << 20) });
  } catch {
    broken('image.png.data');
  }

  const pixels = new Uint32Array(width * height);
  const bpp = Math.max(1, (channels * depth) >> 3);
  const max = (1 << depth) - 1;
  const scale = depth === 16 ? (v) => v >> 8 : depth === 8 ? (v) => v : (v) => Math.round((v * 255) / max);
  const key = (i) => trns?.readUInt16BE(i);
  let offset = 0;
  for (const { x0, y0, dx, dy, w, h } of passes) {
    const stride = strideOf(w);
    let prior = new Uint8Array(stride);
    for (let y = 0; y < h; y++) {
      if (offset + 1 + stride > raw.length) broken('image.png.short');
      const row = raw.subarray(offset + 1, offset + 1 + stride);
      unfilter(raw[offset], row, prior, bpp);
      offset += 1 + stride;
      prior = row;
      let bit = 0;
      const sample = depth === 8 ? () => row[bit++]
        : depth === 16 ? () => (row[bit++] << 8) | row[bit++]
        : () => {
          const v = (row[bit >> 3] >> (8 - depth - (bit & 7))) & max;
          bit += depth;
          return v;
        };
      for (let x = 0, at = (y0 + y * dy) * width + x0; x < w; x++, at += dx) {
        let a = 255, r, g, b;
        if (type === 3) {
          const i = sample();
          if (i * 3 + 2 >= palette.length) broken('image.png.palette');
          r = palette[i * 3];
          g = palette[i * 3 + 1];
          b = palette[i * 3 + 2];
          if (trns && i < trns.length) a = trns[i];
        } else if (type === 0 || type === 4) {
          const v = sample();
          r = g = b = scale(v);
          if (type === 4) a = scale(sample());
          else if (trns?.length >= 2 && v === key(0)) a = 0;
        } else {
          const vr = sample(), vg = sample(), vb = sample();
          r = scale(vr);
          g = scale(vg);
          b = scale(vb);
          if (type === 6) a = scale(sample());
          else if (trns?.length >= 6 && vr === key(0) && vg === key(2) && vb === key(4)) a = 0;
        }
        pixels[at] = ((a << 24) | (r << 16) | (g << 8) | b) >>> 0;
      }
    }
  }
  return { width, height, pixels, icc };
}

// 색 프로필(iCCP: 이름, 0, 누름 방식, 눌린 프로필). 못 읽으면 없는 것으로
function profile(data) {
  try {
    return inflateSync(data.subarray(data.indexOf(0) + 2), { maxOutputLength: 4 << 20 });
  } catch {
    return null;
  }
}

// 줄 거르기 되돌리기(PNG 규격의 다섯 가지): 왼쪽 a, 위 b, 왼쪽 위 c
function unfilter(filter, row, prior, bpp) {
  const n = row.length;
  if (filter === 1) for (let i = bpp; i < n; i++) row[i] = (row[i] + row[i - bpp]) & 0xff;
  else if (filter === 2) for (let i = 0; i < n; i++) row[i] = (row[i] + prior[i]) & 0xff;
  else if (filter === 3) for (let i = 0; i < n; i++) row[i] = (row[i] + (((i >= bpp ? row[i - bpp] : 0) + prior[i]) >> 1)) & 0xff;
  else if (filter === 4) {
    for (let i = 0; i < n; i++) {
      const a = i >= bpp ? row[i - bpp] : 0, b = prior[i], c = i >= bpp ? prior[i - bpp] : 0;
      const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
      row[i] = (row[i] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
    }
  } else if (filter !== 0) broken('image.png.filter', { filter });
}
