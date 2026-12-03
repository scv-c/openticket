import { t } from '../i18n.js';

// WebP 쓰기(무손실 VP8L, RFC 9649): { width, height, pixels(ARGB), icc } → .webp 바이트. 다른 꾸러미 없이.
// 화면 캡처는 같은 색 · 같은 글자 모양이 되풀이되어 "앞에 나온 것 다시 쓰기"(LZ77)와 색 캐시로 거의 다 줄어듦.
// 되풀이가 적은 그림(사진)은 예측(주변 픽셀과의 차이)을 더한 판도 만들어 작은 쪽을 씀. 색이 256 개 이하면 팔레트
export const MAX_SIDE = 16384;
const ORDER = [17, 18, 0, 1, 2, 3, 4, 5, 16, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
// 거리 부호 1~120 이 가리키는 가까운 곳: (위 << 4) | (8 - 왼쪽)
const PLANE = [0x18, 0x07, 0x17, 0x19, 0x28, 0x06, 0x27, 0x29, 0x16, 0x1a, 0x26, 0x2a, 0x38, 0x05, 0x37, 0x39, 0x15, 0x1b, 0x36, 0x3a,
  0x25, 0x2b, 0x48, 0x04, 0x47, 0x49, 0x14, 0x1c, 0x35, 0x3b, 0x46, 0x4a, 0x24, 0x2c, 0x58, 0x45, 0x4b, 0x34, 0x3c, 0x03,
  0x57, 0x59, 0x13, 0x1d, 0x56, 0x5a, 0x23, 0x2d, 0x44, 0x4c, 0x55, 0x5b, 0x33, 0x3d, 0x68, 0x02, 0x67, 0x69, 0x12, 0x1e,
  0x66, 0x6a, 0x22, 0x2e, 0x54, 0x5c, 0x43, 0x4d, 0x65, 0x6b, 0x32, 0x3e, 0x78, 0x01, 0x77, 0x79, 0x53, 0x5d, 0x11, 0x1f,
  0x64, 0x6c, 0x42, 0x4e, 0x76, 0x7a, 0x21, 0x2f, 0x75, 0x7b, 0x31, 0x3f, 0x63, 0x6d, 0x52, 0x5e, 0x00, 0x74, 0x7c, 0x41,
  0x4f, 0x10, 0x20, 0x62, 0x6e, 0x30, 0x73, 0x7d, 0x51, 0x5f, 0x40, 0x72, 0x7e, 0x61, 0x6f, 0x50, 0x71, 0x7f, 0x60, 0x70];
const MAX_LENGTH = 4096;
const WINDOW = (1 << 20) - 120;
const HASH_BITS = 16;
const MIN_LENGTH = 3;
const COLOR_HASH = 0x1e35a7bd;

// 낮은 비트부터 채우는 비트 쓰기(한 번에 24비트까지)
class Bits {
  buf = new Uint8Array(1 << 16);
  pos = 0;
  acc = 0;
  n = 0;

  put(value, bits) {
    this.acc |= value << this.n;
    this.n += bits;
    while (this.n >= 8) {
      if (this.pos === this.buf.length) {
        const grown = new Uint8Array(this.buf.length * 2);
        grown.set(this.buf);
        this.buf = grown;
      }
      this.buf[this.pos++] = this.acc & 0xff;
      this.acc >>>= 8;
      this.n -= 8;
    }
  }

  bytes() {
    if (this.n) this.put(0, 8 - this.n);
    return this.buf.subarray(0, this.pos);
  }
}

// 빈도 → 허프만 부호 길이(limit 비트 안). 너무 깊으면 작은 빈도를 올려 다시 셈
function huffmanLengths(freqs, limit) {
  const lengths = new Uint8Array(freqs.length);
  const used = [];
  for (let s = 0; s < freqs.length; s++) if (freqs[s]) used.push(s);
  if (used.length === 1) lengths[used[0]] = 1;
  if (used.length < 2) return lengths;
  const m = used.length;
  for (let floor = 1; ; floor *= 2) {
    const leaves = used.map((s) => [Math.max(freqs[s], floor), s]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const weight = new Float64Array(2 * m - 1);
    const parent = new Int32Array(2 * m - 1);
    leaves.forEach(([w], i) => { weight[i] = w; });
    // 잎 줄과 새 마디 줄(늘 커지는 차례)에서 가장 가벼운 둘을 묶음
    let leaf = 0, inner = m, next = m;
    const lightest = () => (leaf < m && (inner === next || weight[leaf] <= weight[inner]) ? leaf++ : inner++);
    for (; next < 2 * m - 1; next++) {
      const a = lightest(), b = lightest();
      weight[next] = weight[a] + weight[b];
      parent[a] = parent[b] = next;
    }
    const depth = new Uint16Array(2 * m - 1);
    for (let i = 2 * m - 3; i >= 0; i--) depth[i] = depth[parent[i]] + 1;
    if (depth.subarray(0, m).some((d) => d > limit)) continue;
    leaves.forEach(([, s], i) => { lengths[s] = depth[i]; });
    return lengths;
  }
}

// 길이 → 정준 부호(뒤집어 낮은 비트부터 씀). 쓰인 기호가 하나뿐이면 0비트(디코더도 0비트로 읽음)
function codesOf(lengths) {
  const count = new Uint16Array(16);
  let used = 0;
  for (const len of lengths) if (len) (count[len]++, used++);
  const codes = new Uint16Array(lengths.length);
  const bits = new Uint8Array(lengths.length);
  if (used < 2) return { codes, bits };
  const next = new Uint16Array(16);
  for (let len = 1, code = 0; len < 16; len++) next[len] = code = (code + count[len - 1]) << 1;
  for (let s = 0; s < lengths.length; s++) {
    const len = lengths[s];
    if (!len) continue;
    let code = next[len]++, reversed = 0;
    for (let i = 0; i < len; i++, code >>= 1) reversed = (reversed << 1) | (code & 1);
    codes[s] = reversed;
    bits[s] = len;
  }
  return { codes, bits };
}

// 부호 길이 줄이기: 16 은 앞의 0 아닌 길이를 3~6번, 17 은 0을 3~10번, 18 은 0을 11~138번. 처음의 "앞 길이"는 8
function lengthTokens(lengths) {
  const tokens = [];
  let prev = 8;
  for (let i = 0; i < lengths.length;) {
    const value = lengths[i];
    let run = 1;
    while (i + run < lengths.length && lengths[i + run] === value) run++;
    i += run;
    if (value === 0) {
      for (; run >= 11; run -= Math.min(run, 138)) tokens.push([18, 7, Math.min(run, 138) - 11]);
      if (run >= 3) tokens.push([17, 3, run - 3]);
      else for (; run > 0; run--) tokens.push([0, 0, 0]);
      continue;
    }
    if (value !== prev) (tokens.push([value, 0, 0]), run--);
    for (; run >= 3; run -= Math.min(run, 6)) tokens.push([16, 2, Math.min(run, 6) - 3]);
    for (; run > 0; run--) tokens.push([value, 0, 0]);
    prev = value;
  }
  return tokens;
}

// 부호 하나 쓰기: 쓰인 기호가 둘 이하이고 256 아래면 짧은 꼴, 아니면 길이들을 다시 허프만으로 눌러 씀
function writeCode(out, lengths) {
  const used = [];
  for (let s = 0; s < lengths.length && used.length < 3; s++) if (lengths[s]) used.push(s);
  if (used.length <= 2 && used.every((s) => s < 256)) {
    const [first = 0, second] = used;
    out.put(1, 1);
    out.put(Math.max(0, used.length - 1), 1);
    if (first < 2) (out.put(0, 1), out.put(first, 1));
    else (out.put(1, 1), out.put(first, 8));
    if (second !== undefined) out.put(second, 8);
    return;
  }
  const tokens = lengthTokens(lengths);
  const freqs = new Uint32Array(19);
  for (const [code] of tokens) freqs[code]++;
  const small = huffmanLengths(freqs, 7);
  const { codes, bits } = codesOf(small);
  let count = 19;
  while (count > 4 && !small[ORDER[count - 1]]) count--;
  out.put(0, 1);
  out.put(count - 4, 4);
  for (let i = 0; i < count; i++) out.put(small[ORDER[i]], 3);
  out.put(0, 1);
  for (const [code, extraBits, extra] of tokens) {
    out.put(codes[code], bits[code]);
    if (extraBits) out.put(extra, extraBits);
  }
}

// 길이 · 거리(1부터) → [접두 부호, 덧붙일 비트 수, 덧붙일 값]
function prefixOf(value) {
  const d = value - 1;
  if (d < 4) return [d, 0, 0];
  const high = 31 - Math.clz32(d);
  return [2 * high + ((d >> (high - 1)) & 1), high - 1, d & ((1 << (high - 1)) - 1)];
}

// 거리 → 거리 부호: 가까운 120 곳(윗줄, 왼쪽 등)은 짧은 부호, 나머지는 거리 + 120
function distanceCode(xsize) {
  const near = new Map();
  for (let code = 120; code >= 1; code--) {
    const v = PLANE[code - 1];
    near.set(Math.max(1, (v >> 4) * xsize + 8 - (v & 0xf)), code);
  }
  return (dist) => near.get(dist) ?? dist + 120;
}

// LZ77: 앞 칸(거리 1), 윗줄(거리 xsize), 해시 사슬 chain 개 가운데 가장 긴 되풀이. 3칸보다 짧으면 픽셀 그대로.
// 결과 토큰: lens 가 0 이면 values 는 픽셀, 아니면 (길이, 거리). literals = 픽셀 그대로 쓴 수.
// 픽셀 그대로가 1/5 을 넘으면(사진) 멀리 찾아도 얻는 게 없어 사슬을 16 으로 줄임. 사슬은 창(2^20) 크기의 고리(큰 그림의 메모리)
function backwardRefs(px, xsize, chain = 128) {
  const n = px.length;
  const values = new Uint32Array(n);
  const lens = new Uint16Array(n);
  const head = new Int32Array(1 << HASH_BITS).fill(-1);
  const mask = (1 << Math.min(20, 32 - Math.clz32(Math.max(1, n - 1)))) - 1;
  const prev = new Int32Array(mask + 1);
  const hash = (i) => (Math.imul(px[i], 0x1e35a7bd) + Math.imul(px[i + 1], 0x2f0f3a65)) >>> (32 - HASH_BITS);
  const insert = (i) => {
    if (i + 1 >= n) return;
    const h = hash(i);
    prev[i & mask] = head[h];
    head[h] = i;
  };
  const lengthAt = (i, dist, max) => {
    let len = 0;
    while (len < max && px[i + len] === px[i + len - dist]) len++;
    return len;
  };
  let t = 0, literals = 0;
  for (let i = 0; i < n;) {
    if ((t & 0xfff) === 0 && literals * 5 > i) chain = Math.min(chain, 16);
    const max = Math.min(MAX_LENGTH, n - i);
    let best = i >= 1 ? lengthAt(i, 1, max) : 0;
    let bestDist = 1;
    if (i >= xsize && best < max) {
      const len = lengthAt(i, xsize, max);
      if (len > best) (best = len, bestDist = xsize);
    }
    if (best < max && i + 1 < n) {
      for (let j = head[hash(i)], left = chain; j >= 0 && left > 0 && i - j <= WINDOW; j = prev[j & mask], left--) {
        if (px[j + best] !== px[i + best]) continue;
        const len = lengthAt(i, i - j, max);
        if (len > best) (best = len, bestDist = i - j);
        if (best === max) break;
      }
    }
    if (best < MIN_LENGTH) (values[t] = px[i], lens[t++] = 0, best = 1, literals++);
    else (values[t] = bestDist, lens[t++] = best);
    for (let k = 0; k < best; k++) insert(i + k);
    i += best;
  }
  return { values: values.subarray(0, t), lens: lens.subarray(0, t), literals };
}

// 토큰을 다섯 부호(초록+길이+캐시, 빨강, 파랑, 알파, 거리)의 기호로. codes 가 없으면 빈도만 세어 돌려주고, 있으면 씀.
// 색 캐시: 지나간 픽셀을 해시 자리에 두고, 같은 픽셀이 다시 오면 캐시 번호 하나로 씀(디코더도 같은 차례로 채움)
function symbols(px, refs, xsize, cacheBits, out = null, codes = null) {
  const cacheSize = cacheBits ? 1 << cacheBits : 0;
  const hist = codes ? null : [new Uint32Array(280 + cacheSize), new Uint32Array(256), new Uint32Array(256), new Uint32Array(256), new Uint32Array(40)];
  const [G, R, B, A, D] = codes ?? [];
  const cache = new Uint32Array(cacheSize);
  const filled = new Uint8Array(cacheSize);
  const shift = 32 - cacheBits;
  const toDistance = distanceCode(xsize);
  const { values, lens } = refs;
  for (let t = 0, pos = 0; t < values.length; t++) {
    const len = lens[t];
    if (len === 0) {
      const p = values[t];
      const key = cacheSize ? Math.imul(p, COLOR_HASH) >>> shift : -1;
      if (key >= 0 && filled[key] && cache[key] === p) {
        if (hist) hist[0][280 + key]++;
        else out.put(G.codes[280 + key], G.bits[280 + key]);
      } else {
        const g = (p >>> 8) & 0xff, r = (p >>> 16) & 0xff, b = p & 0xff, a = p >>> 24;
        if (hist) (hist[0][g]++, hist[1][r]++, hist[2][b]++, hist[3][a]++);
        else (out.put(G.codes[g], G.bits[g]), out.put(R.codes[r], R.bits[r]), out.put(B.codes[b], B.bits[b]), out.put(A.codes[a], A.bits[a]));
        if (key >= 0) (cache[key] = p, filled[key] = 1);
      }
      pos++;
      continue;
    }
    const [lc, lb, lv] = prefixOf(len);
    const [dc, db, dv] = prefixOf(toDistance(values[t]));
    if (hist) (hist[0][256 + lc]++, hist[4][dc]++);
    else {
      out.put(G.codes[256 + lc], G.bits[256 + lc]);
      if (lb) out.put(lv, lb);
      out.put(D.codes[dc], D.bits[dc]);
      if (db) out.put(dv, db);
    }
    if (cacheSize) {
      for (let k = pos; k < pos + len; k++) {
        const key = Math.imul(px[k], COLOR_HASH) >>> shift;
        cache[key] = px[k];
        filled[key] = 1;
      }
    }
    pos += len;
  }
  return hist;
}

// 엔트로피로 눌린 그림 하나: [색 캐시] [부호 묶음 표시(맨 그림만)] 다섯 부호 + 기호.
// 맨 그림은 캐시 없음과 캐시 2^10 칸을 어림해 작은 쪽(어림 = 빈도 × 부호 길이 + 기호마다 머리 4비트)
function writeImage(out, px, xsize, refs, main) {
  let best = null;
  for (const bits of main ? [0, 10] : [0]) {
    const hist = symbols(px, refs, xsize, bits);
    const lengths = hist.map((h) => huffmanLengths(h, 15));
    let cost = 0;
    hist.forEach((h, c) => h.forEach((f, s) => { if (f) cost += f * lengths[c][s] + 4; }));
    if (!best || cost < best.cost) best = { bits, lengths, cost };
  }
  out.put(best.bits ? 1 : 0, 1);
  if (best.bits) out.put(best.bits, 4);
  if (main) out.put(0, 1);
  for (const lengths of best.lengths) writeCode(out, lengths);
  symbols(px, refs, xsize, best.bits, out, best.lengths.map(codesOf));
}

// 픽셀마다 채널별로 빼기 · 평균(넘침 없이)
const sub = (a, b) => ((((a | 0xff00ff00) - (b & 0x00ff00ff)) & 0x00ff00ff) | (((a | 0x00ff00ff) - (b & 0xff00ff00)) & 0xff00ff00)) >>> 0;
const avg = (a, b) => ((((a ^ b) & 0xfefefefe) >>> 1) + (a & b)) >>> 0;
const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
const clampFull = (L, T, TL) => {
  let out = 0;
  for (let s = 0; s < 32; s += 8) out |= clamp(((L >>> s) & 0xff) + ((T >>> s) & 0xff) - ((TL >>> s) & 0xff)) << s;
  return out >>> 0;
};
const clampHalf = (A, TL) => {
  let out = 0;
  for (let s = 0; s < 32; s += 8) {
    const a = (A >>> s) & 0xff;
    out |= clamp(a + Math.trunc((a - ((TL >>> s) & 0xff)) / 2)) << s;
  }
  return out >>> 0;
};
const select = (L, T, TL) => {
  let diff = 0;
  for (let s = 0; s < 32; s += 8) diff += Math.abs(((L >>> s) & 0xff) - ((TL >>> s) & 0xff)) - Math.abs(((T >>> s) & 0xff) - ((TL >>> s) & 0xff));
  return diff <= 0 ? T : L;
};
// 예측 방식 0~13 (L 왼쪽, T 위, TR 오른쪽 위, TL 왼쪽 위)
const PREDICT = [
  () => 0xff000000, (L) => L, (L, T) => T, (L, T, TR) => TR, (L, T, TR, TL) => TL,
  (L, T, TR) => avg(avg(L, TR), T), (L, T, TR, TL) => avg(L, TL), (L, T) => avg(L, T), (L, T, TR, TL) => avg(TL, T),
  (L, T, TR) => avg(T, TR), (L, T, TR, TL) => avg(avg(L, TL), avg(T, TR)), (L, T, TR, TL) => select(L, T, TL),
  (L, T, TR, TL) => clampFull(L, T, TL), (L, T, TR, TL) => clampHalf(avg(L, T), TL),
];
const COST = Float64Array.from({ length: 256 }, (_, v) => Math.log2(1 + Math.min(v, 256 - v)));
const PRED_BITS = 4;

// 예측 변환: 16×16 칸마다 남는 값의 어림 비트가 가장 적은 방식. 맨 윗줄은 왼쪽, 맨 왼쪽 칸은 위, 첫 픽셀은 검정으로 예측(규격)
function predict(px, w, h) {
  const size = 1 << PRED_BITS;
  const tw = Math.ceil(w / size), th = Math.ceil(h / size);
  const modes = new Uint32Array(tw * th);
  for (let ty = 0; ty < th; ty++) {
    for (let tx = 0; tx < tw; tx++) {
      let bestMode = 11, least = Infinity;
      for (let mode = 0; mode < PREDICT.length; mode++) {
        const f = PREDICT[mode];
        let cost = 0;
        for (let y = Math.max(1, ty * size); y < Math.min(h, ty * size + size) && cost < least; y++) {
          for (let x = Math.max(1, tx * size), i = y * w + x; x < Math.min(w, tx * size + size); x++, i++) {
            const r = sub(px[i], f(px[i - 1], px[i - w], px[i - w + 1], px[i - w - 1]));
            cost += COST[r & 0xff] + COST[(r >>> 8) & 0xff] + COST[(r >>> 16) & 0xff] + COST[r >>> 24];
          }
        }
        if (cost < least) [least, bestMode] = [cost, mode];
      }
      modes[ty * tw + tx] = (0xff000000 | (bestMode << 8)) >>> 0;
    }
  }
  const residual = new Uint32Array(px.length);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      const mode = y === 0 ? (x === 0 ? 0 : 1) : x === 0 ? 2 : (modes[(y >> PRED_BITS) * tw + (x >> PRED_BITS)] >>> 8) & 0xf;
      residual[i] = sub(px[i], PREDICT[mode](px[i - 1], px[i - w], px[i - w + 1], px[i - w - 1]));
    }
  }
  return { residual, modes, tw };
}

// 색이 256 개 이하면 색 목록, 넘으면 null. 앞 픽셀과 같은 색은 건너뜀(화면 캡처는 같은 색이 길게 이어짐)
function paletteOf(px) {
  const seen = new Set();
  for (let i = 0, last = -1; i < px.length; i++) {
    if (px[i] === last) continue;
    last = px[i];
    seen.add(last);
    if (seen.size > 256) return null;
  }
  return [...seen].sort((a, b) => a - b);
}

// VP8L 한 판: 머리 + 변환들 + 맨 그림
function vp8l(width, height, alpha, transforms, main, xsize, refs) {
  const out = new Bits();
  out.put(0x2f, 8);
  out.put(width - 1, 14);
  out.put(height - 1, 14);
  out.put(alpha ? 1 : 0, 1);
  out.put(0, 3);
  for (const write of transforms) (out.put(1, 1), write(out));
  out.put(0, 1);
  writeImage(out, main, xsize, refs, true);
  return out.bytes();
}

// RIFF 그릇. 색 프로필이 있으면 VP8X(프로필 · 알파 표시) + ICCP 를 앞에 둠
function container(data, width, height, alpha, icc) {
  const chunk = (name, body) => {
    const head = Buffer.alloc(8);
    head.write(name, 0, 'latin1');
    head.writeUInt32LE(body.length, 4);
    return [head, body, ...(body.length & 1 ? [Buffer.alloc(1)] : [])];
  };
  const parts = [];
  if (icc) {
    const x = Buffer.alloc(10);
    x[0] = 0x20 | (alpha ? 0x10 : 0);
    x.writeUIntLE(width - 1, 4, 3);
    x.writeUIntLE(height - 1, 7, 3);
    parts.push(...chunk('VP8X', x), ...chunk('ICCP', icc));
  }
  parts.push(...chunk('VP8L', data));
  const body = Buffer.concat(parts);
  const head = Buffer.alloc(12);
  head.write('RIFF', 0, 'latin1');
  head.writeUInt32LE(body.length + 4, 4);
  head.write('WEBP', 8, 'latin1');
  return Buffer.concat([head, body]);
}

/**
 * 픽셀 → 무손실 WebP 파일.
 * @param {object} image decodePng 의 답과 같은 모양
 * @param {number} image.width 1 ~ MAX_SIDE(넘으면 RangeError)
 * @param {number} image.height 1 ~ MAX_SIDE(넘으면 RangeError)
 * @param {Uint32Array} image.pixels ARGB 한 칸에 한 픽셀
 * @param {Buffer|null} [image.icc=null] 색 프로필. 있으면 VP8X · ICCP 묶음으로 실음
 * @returns {Buffer} .webp 파일 바이트
 */
export function encodeWebp({ width, height, pixels, icc = null }) {
  if (width < 1 || height < 1 || width > MAX_SIDE || height > MAX_SIDE) throw new RangeError(t('image.webpSide', { max: MAX_SIDE, width, height }));
  let alpha = false;
  for (let i = 0; i < pixels.length && !alpha; i++) alpha = pixels[i] < 0xff000000;
  const colors = paletteOf(pixels);
  let data;
  if (colors) {
    // 팔레트: 색 번호를 초록에 두고 색이 적으면 1·2·4 비트씩 한 칸에 묶음. 색표는 앞 색과의 차이로
    const index = new Map(colors.map((c, i) => [c, i]));
    const xbits = colors.length <= 2 ? 3 : colors.length <= 4 ? 2 : colors.length <= 16 ? 1 : 0;
    const depth = 8 >> xbits;
    const xsize = Math.ceil(width / (1 << xbits));
    const packed = new Uint32Array(xsize * height).fill(0xff000000);
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i++) packed[y * xsize + (x >> xbits)] |= index.get(pixels[i]) << (8 + depth * (x & ((1 << xbits) - 1)));
    }
    const table = colors.map((c, i) => (i ? sub(c, colors[i - 1]) : c));
    const writeTable = (out) => {
      out.put(3, 2);
      out.put(colors.length - 1, 8);
      const px = Uint32Array.from(table);
      writeImage(out, px, px.length, backwardRefs(px, px.length, 16), false);
    };
    data = vp8l(width, height, alpha, [writeTable], packed, xsize, backwardRefs(packed, xsize, 128));
  } else {
    // 초록 빼기(빨강 · 파랑에서 초록을 뺌) 뒤 LZ77. 되풀이가 많으면(화면 캡처) 더 멀리 찾아 다시 줄이고(빠름),
    // 적으면(픽셀 그대로가 1/5 넘음, 사진) 예측을 더한 판과 견줘 작은 쪽
    const green = pixels.map((p) => ((p & 0xff00ff00) | ((((p >>> 16) - (p >>> 8)) & 0xff) << 16) | (((p & 0xff) - ((p >>> 8) & 0xff)) & 0xff)) >>> 0);
    const subtractGreen = (out) => out.put(2, 2);
    const refs = backwardRefs(green, width);
    data = vp8l(width, height, alpha, [subtractGreen], green, width, refs);
    if (refs.literals > green.length / 5) {
      const { residual, modes, tw } = predict(green, width, height);
      const writeModes = (out) => {
        out.put(0, 2);
        out.put(PRED_BITS - 2, 3);
        writeImage(out, modes, tw, backwardRefs(modes, tw, 16), false);
      };
      const predicted = vp8l(width, height, alpha, [subtractGreen, writeModes], residual, width, backwardRefs(residual, width, 16));
      if (predicted.length < data.length) data = predicted;
    }
  }
  return container(data, width, height, alpha, icc);
}
