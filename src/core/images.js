import { t } from '../i18n.js';
import { OtError, fail } from './errors.js';
import { makeEvent } from './events.js';
import { decodePng } from './png.js';
import { bad, isLine, ticketToWrite } from './tickets.js';
import { MAX_SIDE, encodeWebp } from './webp.js';

// 그림(규격 Ⅲ, Ⅴ-1): 보드에는 WebP 만 둠. 받는 것은 10MB 안의 PNG 와 WebP. 종류는 머리글이 아니라 바이트의 첫머리로 가림
export const MAX_IMAGE = 10 * 1024 * 1024;
const SIGNS = [
  ['png', (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))],
  ['jpg', (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ['gif', (b) => ['GIF87a', 'GIF89a'].includes(b.subarray(0, 6).toString('latin1'))],
  ['webp', (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP'],
];
const TYPE_NAMES = { jpg: 'JPEG', gif: 'GIF' };
// 줄여도 긴 변이 이보다 짧아지면 그만 줄임(그림으로 알아볼 수 없음)
const MIN_SIDE = 320;
// 옛 그림 칸의 주소: /images/<번호>/<n>.<확장자>
const OLD_URL = /^\/images\/([MT]-\d+)\/(\d+)\.(png|jpe?g|gif)$/i;

/**
 * 그림의 종류를 바이트의 첫머리로 가림(머리글 · 확장자는 안 믿음).
 * @param {Buffer} bytes 그림 바이트(첫머리 12바이트만 있어도 됨)
 * @returns {'png'|'jpg'|'gif'|'webp'|null} 그림이 아니면 null
 */
export const imageType = (bytes) => SIGNS.find(([, test]) => test(bytes))?.[0] ?? null;
export const sizeText = (bytes) => (bytes >= 1024 * 1024 ? `${+(bytes / (1024 * 1024)).toFixed(1)}MB` : `${Math.ceil(bytes / 1024)}KB`);

// 가로 세로를 반으로: 2×2 픽셀의 평균. 투명한 픽셀의 색은 그만큼 덜 셈(가장자리가 검게 번지지 않게)
function halve({ width, height, pixels, icc }) {
  const w = Math.ceil(width / 2), h = Math.ceil(height / 2);
  const out = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let a = 0, r = 0, g = 0, b = 0, count = 0;
      for (let sy = 2 * y; sy < Math.min(height, 2 * y + 2); sy++) {
        for (let sx = 2 * x; sx < Math.min(width, 2 * x + 2); sx++) {
          const p = pixels[sy * width + sx], pa = p >>> 24;
          a += pa;
          r += ((p >>> 16) & 0xff) * pa;
          g += ((p >>> 8) & 0xff) * pa;
          b += (p & 0xff) * pa;
          count++;
        }
      }
      out[y * w + x] = a ? ((Math.round(a / count) << 24) | (Math.round(r / a) << 16) | (Math.round(g / a) << 8) | Math.round(b / a)) >>> 0 : 0;
    }
  }
  return { width: w, height: h, pixels: out, icc };
}

/**
 * 그림 바이트 → WebP. PNG 는 무손실 WebP 로 바꾸고, 한도(maxBytes)를 넘으면 가로 세로를 반씩 줄여 다시(긴 변 320 까지).
 * WebP 는 그대로 두고 한도만 봄. JPEG · GIF 와 그림이 아닌 것은 까닭과 함께 거절(unsupported_type), 줄여도 안 들면 too_large.
 * 큰 PNG 는 몇 초 걸리므로 서버는 따로 도는 스레드에서 부름(server/convert.js).
 * @param {Buffer} bytes 받은 그림
 * @param {number} maxBytes 보드의 한도(content.maxBytes)
 * @returns {{bytes: Buffer, from: 'png'|'webp', scale: number}} scale 은 1, 0.5, 0.25 …(줄이지 않았으면 1)
 */
export function toWebp(bytes, maxBytes) {
  const type = imageType(bytes);
  if (type === 'webp') {
    if (bytes.length > maxBytes) fail('too_large', t('image.webpTooLarge', { max: sizeText(maxBytes), size: sizeText(bytes.length) }), { bytes: bytes.length, maxBytes });
    return { bytes, from: 'webp', scale: 1 };
  }
  if (type !== 'png') fail('unsupported_type', type ? t('image.unsupported', { type: TYPE_NAMES[type] }) : t('image.notImage'));
  let image = decodePng(bytes);
  let scale = 1;
  while (image.width > MAX_SIDE || image.height > MAX_SIDE) (image = halve(image), scale /= 2);
  for (;;) {
    const webp = encodeWebp(image);
    if (webp.length <= maxBytes) return { bytes: webp, from: 'png', scale };
    if (Math.max(image.width, image.height) / 2 < MIN_SIDE) {
      fail('too_large', t('image.wontFit', { max: sizeText(maxBytes), width: image.width, height: image.height, size: sizeText(webp.length) }), { bytes: webp.length, maxBytes });
    }
    image = halve(image);
    scale /= 2;
  }
}

/**
 * 그림 붙이기: 번호는 티켓마다 1부터, 파일은 store 가 images/<번호>/<n>.webp 에 씀.
 * @param {object} state 보드 한 판
 * @param {string} id 티켓 번호
 * @param {{name?: string|null, bytes: Buffer}} image bytes 는 toWebp 를 거친 WebP(아니면 unsupported_type). name 이 없거나 비면 '그림 <n>'
 * @param {object} ctx 한 일의 자리
 * @returns {{image: object, tickets: object[], events: object[], uploads: {ticket: string, file: string, bytes: Buffer}[]}}
 */
export function addImage(state, id, { name, bytes }, ctx) {
  const ticket = ticketToWrite(state, id);
  if (imageType(bytes) !== 'webp') fail('unsupported_type', t('image.onlyWebp'));
  const max = state.config.content.maxBytes;
  if (bytes.length > max) fail('too_large', t('image.tooLarge', { max: sizeText(max), size: sizeText(bytes.length) }), { bytes: bytes.length, maxBytes: max });
  const n = Math.max(0, ...ticket.images.map((image) => image.n ?? 0)) + 1;
  if (name != null && name !== '' && !isLine(name)) bad('name', t('image.name'));
  const image = { n, name: name?.trim() || t('word.imageRef', { n }), url: `/images/${id}/${n}.webp`, by: ctx.by, at: ctx.at };
  const event = makeEvent(state, ctx, { type: 'image.added', ticket: id, data: { n, name: image.name, url: image.url }, roles: [ticket.owner] });
  return { image, tickets: [{ ...ticket, images: [...ticket.images, image] }], events: [event], uploads: [{ ticket: id, file: `${n}.webp`, bytes }] };
}

/**
 * 옛 그림(WebP 가 아닌 그림 칸)을 한 번에 WebP 로(openticket webp --all).
 * 같은 번호의 .webp 를 쓰고 그림 칸의 주소를 고친 뒤 옛 파일을 지움. 기록은 티켓마다 ticket.updated(그림) 하나, 들여오기처럼 아무도 깨우지 않음.
 * 깨진 티켓, 없는 파일, 바꾸지 못하는 그림(JPEG · GIF, 한도에 안 듦)은 failed 에 까닭과 함께 두고 나머지는 계속함.
 * @param {object} state 보드 한 판
 * @param {object} ctx 한 일의 자리
 * @param {(url: string) => Promise<Buffer|null>} read 그림 칸의 주소 → 파일 바이트, 없으면 null
 * @param {(bytes: Buffer, maxBytes: number) => object|Promise<object>} [convert=toWebp] 바꾸기(서버는 따로 도는 스레드의 것)
 * @returns {Promise<{tickets: object[], events: object[], uploads: object[], removes: object[], converted: object[], failed: object[]}>}
 *   store 의 commit 에 그대로 넘길 쓰기 + 답(converted, failed)
 */
export async function convertImages(state, ctx, read, convert = toWebp) {
  const plan = { tickets: [], events: [], uploads: [], removes: [], converted: [], failed: [] };
  for (const ticket of Object.values(state.tickets)) {
    if (!(ticket.images ?? []).some((image) => !image.url.endsWith('.webp'))) continue;
    const images = [];
    for (const image of ticket.images) {
      if (image.url.endsWith('.webp')) {
        images.push(image);
        continue;
      }
      try {
        if (state.broken[ticket.id]) fail('broken_file', t('image.ticketBroken'));
        const [, dir, base] = image.url.match(OLD_URL) ?? fail('invalid_field', t('image.badUrl', { url: image.url }));
        const bytes = (await read(image.url)) ?? fail('not_found', t('image.fileMissing', { path: image.url.slice(1) }));
        const result = await convert(bytes, state.config.content.maxBytes);
        const url = `/images/${dir}/${base}.webp`;
        plan.uploads.push({ ticket: dir, file: `${base}.webp`, bytes: result.bytes });
        plan.removes.push({ ticket: dir, file: image.url.split('/').at(-1) });
        plan.converted.push({ ticket: ticket.id, n: image.n, from: image.url, to: url, bytes: result.bytes.length, ...(result.scale < 1 && { scale: result.scale }) });
        images.push({ ...image, url });
      } catch (error) {
        if (!(error instanceof OtError)) throw error;
        plan.failed.push({ ticket: ticket.id, n: image.n, url: image.url, code: error.code, message: error.message });
        images.push(image);
      }
    }
    if (images.every((image, i) => image === ticket.images[i])) continue;
    plan.tickets.push({ ...ticket, images });
    const event = makeEvent(state, ctx, { type: 'ticket.updated', ticket: ticket.id, data: { fields: ['images'] } });
    plan.events.push({ ...event, to: null, wake: 'none' });
  }
  return plan;
}
