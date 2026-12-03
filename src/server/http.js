import { readFile, stat } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fail } from '../core/errors.js';
import { MAX_IMAGE } from '../core/images.js';
import { t } from '../i18n.js';
import { isPort, readImageFile } from '../store/board.js';

// HTTP 의 그릇: 답 보내기, 몸통 읽기, 빈 포트 찾기, 화면 파일(web/)과 보드 그림 내보내기
const WEB = fileURLToPath(new URL('../../web/', import.meta.url));
const FONTS = join(WEB, 'fonts') + sep;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};
// 글꼴 묶음(web/fonts/ 안의 파일: 글꼴, 글꼴 CSS, 허가 글)은 한 주 동안 다시 묻지 않고, 그 뒤에는 ETag 로 물어 같으면 304(몸통 없음).
// 그 밖의 화면 파일은 캐시 머리 없이 늘 새로 줌(고친 화면이 바로 보이게)
const FONT_CACHE = 'public, max-age=604800';
// 모든 답에: 다른 출처의 페이지가 이 답을 그림 · 스크립트 · object 로 불러 쓰지 못하게(브라우저가 막음, 있든 없든 같게)
export const SAME_ORIGIN = { 'cross-origin-resource-policy': 'same-origin' };
// 화면 파일의 정책(화면 파일의 모든 답에, 글꼴 답도): 스크립트는 같은 출처의 파일만(화면에 보드의 글이 잘못 끼어도 스크립트로 돌지 않게.
// 인라인 손잡이도 막힘), 그림 · 글꼴 · 요청 · 그 밖의 것도 같은 출처만(화면이 바깥 주소로 아무것도 보내지 않게), style 요소는 같은 출처의 파일만이고
// style 속성(화면이 색 · 자리를 넣는 곳)은 받음, 다른 출처의 페이지가 화면을 틀(frame) 안에 그리지 못하게. X-Frame-Options: DENY 는 frame-ancestors 를 모르는 브라우저용
const PAGE_POLICY = "default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; frame-ancestors 'none'";
const PAGE_HEADERS = { 'content-security-policy': PAGE_POLICY, 'x-frame-options': 'DENY', ...SAME_ORIGIN };
const MAX_BODY = 1_000_000;

export const send = (res, status, payload) => res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...SAME_ORIGIN }).end(JSON.stringify(payload));
export const ok = (res, data) => send(res, 200, { ok: true, data });

/**
 * 요청 몸통을 JSON 으로 읽음(1MB 까지, 넘으면 too_large).
 * @returns {Promise<*>} 몸통이 비었으면 {}. JSON 이 아니면 bad_request 를 던짐
 */
export async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) fail('too_large', t('err.http.bodySize'));
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    fail('bad_request', t('err.http.bodyJson'));
  }
}

// 그림 바이트(Content-Type: image/*, 10MB 안). 넘치면 다 읽기 전에 끊음
export async function readImage(req) {
  if (!/^image\//.test(req.headers['content-type'] ?? '')) fail('unsupported_type', t('err.http.imageType'));
  if (Number(req.headers['content-length']) > MAX_IMAGE) fail('too_large', t('err.http.imageSize'));
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_IMAGE) fail('too_large', t('err.http.imageSize'));
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/**
 * 빈 포트를 찾아 127.0.0.1 에 띄움: 쓰고 있으면 다음 포트(규격 Ⅳ-1). 주소는 listen 의 옵션 안에 두어 늘 127.0.0.1.
 * @param {import('node:http').Server} server 아직 안 띄운 서버
 * @param {number} first 처음 해 볼 포트(0~65535 의 정수, 0 은 아무 빈 포트)
 * @returns {Promise<number>} 띄운 포트. first 가 0~65535 의 정수가 아니면 bad_request, first ~ first + 20 이 다 쓰고 있거나
 *   다른 오류면 그 오류를 던짐
 */
export async function listenFrom(server, first) {
  if (!isPort(first)) fail('bad_request', t('err.http.port', { port: JSON.stringify(first) }));
  for (let port = first; ; port++) {
    try {
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen({ port, host: '127.0.0.1' }, () => (server.off('error', reject), resolve()));
      });
      return server.address().port;
    } catch (error) {
      if (error.code !== 'EADDRINUSE' || port >= first + 20) throw error;
    }
  }
}

// 보드의 images/ 안 그림만. 링크 · 보통 파일이 아닌 것은 따라가거나 읽지 않고 없는 그림으로(store 의 readImageFile)
export async function serveImage(res, dir, pathname) {
  const [, file] = pathname.match(/^\/images\/[MT]-\d+\/(\d+\.(?:png|jpe?g|webp|gif))$/) ?? fail('not_found', t('err.http.image'));
  const data = (await readImageFile(dir, pathname).catch(() => null)) ?? fail('not_found', t('err.http.image'));
  res.writeHead(200, { 'content-type': TYPES[extname(file)], 'x-content-type-options': 'nosniff', ...SAME_ORIGIN }).end(data);
}

// 화면 파일(web/). web/ 이 비어 있어도 서버는 뜸. 글꼴 묶음인지는 주소의 글이 아니라 풀린 파일 자리(web/fonts/ 안)로 봄
export async function servePage(req, res, pathname) {
  let file;
  try {
    file = join(WEB, decodeURIComponent(pathname === '/' ? '/index.html' : pathname));
  } catch {
    fail('not_found', t('err.http.page'));
  }
  const info = file.startsWith(WEB) ? await stat(file).catch(() => null) : null;
  if (!info?.isFile()) return res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', ...PAGE_HEADERS }).end(`${t('err.http.noPage', { path: pathname })}\n`);
  const type = TYPES[extname(file)] ?? 'application/octet-stream';
  if (!file.startsWith(FONTS)) return res.writeHead(200, { 'content-type': type, ...PAGE_HEADERS }).end(await readFile(file));
  const etag = `W/"${info.size}-${Math.trunc(info.mtimeMs)}"`;
  const headers = { 'content-type': type, ...PAGE_HEADERS, 'cache-control': FONT_CACHE, etag };
  if ((req.headers['if-none-match'] ?? '').split(',').map((tag) => tag.trim()).includes(etag)) return res.writeHead(304, headers).end();
  res.writeHead(200, headers).end(await readFile(file));
}
