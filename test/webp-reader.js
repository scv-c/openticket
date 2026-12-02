// 시험 전용 WebP 무손실(VP8L, RFC 9649) 읽기: 우리가 쓴 파일을 다시 읽어 픽셀을 견줌.
// 쓰는 쪽(src/core/webp.js)이 쓰는 꼴만 읽음: 초록 빼기 · 예측 · 팔레트 변환, 색 캐시, 메타 부호 없음. 빠르기보다 읽기 쉽게.
// 거리 부호 표는 규격의 (x, y) 목록을 그대로 옮김(쓰는 쪽은 다른 꼴의 표를 써서 서로를 견줌)
const ORDER = [17, 18, 0, 1, 2, 3, 4, 5, 16, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
const NEAR = [[0, 1], [1, 0], [1, 1], [-1, 1], [0, 2], [2, 0], [1, 2], [-1, 2], [2, 1], [-2, 1], [2, 2], [-2, 2], [0, 3], [3, 0], [1, 3], [-1, 3],
  [3, 1], [-3, 1], [2, 3], [-2, 3], [3, 2], [-3, 2], [0, 4], [4, 0], [1, 4], [-1, 4], [4, 1], [-4, 1], [3, 3], [-3, 3], [2, 4], [-2, 4],
  [4, 2], [-4, 2], [0, 5], [3, 4], [-3, 4], [4, 3], [-4, 3], [5, 0], [1, 5], [-1, 5], [5, 1], [-5, 1], [2, 5], [-2, 5], [5, 2], [-5, 2],
  [4, 4], [-4, 4], [3, 5], [-3, 5], [5, 3], [-5, 3], [0, 6], [6, 0], [1, 6], [-1, 6], [6, 1], [-6, 1], [2, 6], [-2, 6], [6, 2], [-6, 2],
  [4, 5], [-4, 5], [5, 4], [-5, 4], [3, 6], [-3, 6], [6, 3], [-6, 3], [0, 7], [7, 0], [1, 7], [-1, 7], [5, 5], [-5, 5], [7, 1], [-7, 1],
  [4, 6], [-4, 6], [6, 4], [-6, 4], [2, 7], [-2, 7], [7, 2], [-7, 2], [3, 7], [-3, 7], [7, 3], [-7, 3], [5, 6], [-5, 6], [6, 5], [-6, 5],
  [8, 0], [4, 7], [-4, 7], [7, 4], [-7, 4], [8, 1], [8, 2], [6, 6], [-6, 6], [8, 3], [5, 7], [-5, 7], [7, 5], [-7, 5], [8, 4], [6, 7],
  [-6, 7], [7, 6], [-7, 6], [8, 5], [7, 7], [-7, 7], [8, 6], [8, 7]];

function bitReader(data) {
  let pos = 0;
  return {
    read(n) {
      let v = 0;
      for (let i = 0; i < n; i++, pos++) {
        if (pos >> 3 >= data.length) throw new Error('VP8L 가 중간에 끝남');
        v |= ((data[pos >> 3] >> (pos & 7)) & 1) << i;
      }
      return v >>> 0;
    },
  };
}

// 부호 길이 → 읽는 표. 쓰인 기호가 하나면 0비트. 부호가 꽉 차지 않으면 틀린 파일(libwebp 도 거절함)
function huffman(lengths) {
  const used = [...lengths.keys()].filter((s) => lengths[s]);
  if (used.length === 1) return { single: used[0] };
  const kraft = used.reduce((sum, s) => sum + 2 ** -lengths[s], 0);
  if (kraft !== 1) throw new Error(`허프만 부호가 꽉 차지 않음(${kraft})`);
  const table = new Map();
  for (let len = 1, code = 0; len <= 15; len++, code <<= 1) {
    for (const s of used) if (lengths[s] === len) table.set(`${len}:${code++}`, s);
  }
  return { table };
}

function decode(br, code) {
  if (code.single !== undefined) return code.single;
  for (let len = 1, value = 0; len <= 15; len++) {
    value = (value << 1) | br.read(1);
    const s = code.table.get(`${len}:${value}`);
    if (s !== undefined) return s;
  }
  throw new Error('없는 허프만 부호');
}

function readCode(br, size) {
  const lengths = new Uint8Array(size);
  if (br.read(1)) {
    const count = br.read(1) + 1;
    lengths[br.read(br.read(1) ? 8 : 1)] = 1;
    if (count === 2) lengths[br.read(8)] = 1;
    return huffman(lengths);
  }
  const small = new Uint8Array(19);
  const count = br.read(4) + 4;
  for (let i = 0; i < count; i++) small[ORDER[i]] = br.read(3);
  const lengthCode = huffman(small);
  let max = size;
  if (br.read(1)) max = 2 + br.read(2 + 2 * br.read(3));
  for (let s = 0, prev = 8; s < size && max-- > 0;) {
    const c = decode(br, lengthCode);
    if (c < 16) {
      lengths[s++] = c;
      if (c) prev = c;
      continue;
    }
    const [bits, base] = { 16: [2, 3], 17: [3, 3], 18: [7, 11] }[c];
    const repeat = br.read(bits) + base;
    if (s + repeat > size) throw new Error('부호 길이가 넘침');
    lengths.fill(c === 16 ? prev : 0, s, s + repeat);
    s += repeat;
  }
  return huffman(lengths);
}

const prefixValue = (br, prefix) => {
  if (prefix < 4) return prefix + 1;
  const extra = (prefix - 2) >> 1;
  return ((2 + (prefix & 1)) << extra) + br.read(extra) + 1;
};

function readImage(br, w, h, main) {
  const cacheBits = br.read(1) ? br.read(4) : 0;
  if (main && br.read(1)) throw new Error('메타 부호는 이 읽기가 모름');
  const cacheSize = cacheBits ? 1 << cacheBits : 0;
  const [G, R, B, A, D] = [280 + cacheSize, 256, 256, 256, 40].map((size) => readCode(br, size));
  const px = new Uint32Array(w * h);
  const cache = new Uint32Array(cacheSize);
  let cached = 0;
  for (let i = 0; i < px.length;) {
    const s = decode(br, G);
    if (s < 256) {
      const r = decode(br, R), b = decode(br, B), a = decode(br, A);
      px[i++] = ((a << 24) | (r << 16) | (s << 8) | b) >>> 0;
    } else if (s < 280) {
      const length = prefixValue(br, s - 256);
      const code = prefixValue(br, decode(br, D));
      const [x, y] = code > 120 ? [code - 120, 0] : NEAR[code - 1];
      const dist = Math.max(1, code > 120 ? x : y * w + x);
      if (dist > i || i + length > px.length) throw new Error(`되풀이가 그림 밖(${i}, ${dist}, ${length})`);
      for (let k = 0; k < length; k++, i++) px[i] = px[i - dist];
    } else {
      for (; cached < i; cached++) cache[Math.imul(px[cached], 0x1e35a7bd) >>> (32 - cacheBits)] = px[cached];
      px[i++] = cache[s - 280];
    }
  }
  return px;
}

const ch = (p, s) => (p >>> s) & 0xff;
const join = (f) => (...ps) => [24, 16, 8, 0].reduce((out, s) => (out | (Math.min(255, Math.max(0, f(...ps.map((p) => ch(p, s))))) << s)) >>> 0, 0);
const avg = join((a, b) => (a + b) >> 1);
const PREDICT = [
  () => 0xff000000, (L) => L, (L, T) => T, (L, T, TR) => TR, (L, T, TR, TL) => TL,
  (L, T, TR) => avg(avg(L, TR), T), (L, T, TR, TL) => avg(L, TL), (L, T) => avg(L, T), (L, T, TR, TL) => avg(TL, T),
  (L, T, TR) => avg(T, TR), (L, T, TR, TL) => avg(avg(L, TL), avg(T, TR)),
  (L, T, TR, TL) => ([24, 16, 8, 0].reduce((d, s) => d + Math.abs(ch(T, s) - ch(TL, s)) - Math.abs(ch(L, s) - ch(TL, s)), 0) < 0 ? L : T),
  join((L, T, TR, TL) => L + T - TL),
  (L, T, TR, TL) => join((a, tl) => a + Math.trunc((a - tl) / 2))(avg(L, T), TL),
];
const add = join((a, b) => (a + b) & 0xff);

export function readWebp(bytes) {
  if (bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.toString('latin1', 8, 12) !== 'WEBP') throw new Error('RIFF WEBP 가 아님');
  if (bytes.readUInt32LE(4) !== bytes.length - 8) throw new Error('RIFF 크기가 틀림');
  const chunks = {};
  for (let pos = 12; pos + 8 <= bytes.length;) {
    const size = bytes.readUInt32LE(pos + 4);
    chunks[bytes.toString('latin1', pos, pos + 4)] = bytes.subarray(pos + 8, pos + 8 + size);
    pos += 8 + size + (size & 1);
  }
  const br = bitReader(chunks.VP8L);
  if (br.read(8) !== 0x2f) throw new Error('VP8L 서명이 아님');
  const width = br.read(14) + 1, height = br.read(14) + 1, alpha = br.read(1);
  if (br.read(3) !== 0) throw new Error('VP8L 판이 0 이 아님');
  const transforms = [];
  let xsize = width;
  while (br.read(1)) {
    const type = br.read(2);
    if (type === 0) {
      const bits = br.read(3) + 2;
      transforms.push({ type, bits, modes: readImage(br, Math.ceil(width / (1 << bits)), Math.ceil(height / (1 << bits)), false) });
    } else if (type === 2) transforms.push({ type });
    else if (type === 3) {
      const size = br.read(8) + 1;
      const table = readImage(br, size, 1, false);
      for (let i = 1; i < size; i++) table[i] = add(table[i], table[i - 1]);
      const xbits = size <= 2 ? 3 : size <= 4 ? 2 : size <= 16 ? 1 : 0;
      xsize = Math.ceil(width / (1 << xbits));
      transforms.push({ type, table, xbits });
    } else throw new Error('색 변환은 이 읽기가 모름');
  }
  let px = readImage(br, xsize, height, true);
  const types = transforms.map((t) => t.type);
  for (const t of transforms.reverse()) {
    const out = new Uint32Array(width * height);
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i++) {
        if (t.type === 2) {
          const p = px[i], g = ch(p, 8);
          out[i] = ((p & 0xff00ff00) | (((ch(p, 16) + g) & 0xff) << 16) | ((ch(p, 0) + g) & 0xff)) >>> 0;
        } else if (t.type === 3) {
          const depth = 8 >> t.xbits;
          const index = (ch(px[y * xsize + (x >> t.xbits)], 8) >> (depth * (x & ((1 << t.xbits) - 1)))) & ((1 << depth) - 1);
          out[i] = t.table[index] ?? 0;
        } else {
          const tw = Math.ceil(width / (1 << t.bits));
          const mode = y === 0 ? (x === 0 ? 0 : 1) : x === 0 ? 2 : ch(t.modes[(y >> t.bits) * tw + (x >> t.bits)], 8) & 0xf;
          out[i] = add(px[i], PREDICT[mode](out[i - 1], out[i - width], out[i - width + 1], out[i - width - 1]));
        }
      }
    }
    px = out;
  }
  return { width, height, alpha, pixels: px, transforms: types, icc: chunks.ICCP ?? null, vp8x: chunks.VP8X ?? null };
}
