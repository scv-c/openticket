import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { OtError } from '../core/errors.js';
import { imageType, toWebp } from '../core/images.js';
import { currentLang, setLang, t } from '../i18n.js';

// 바꾸기는 한 번에 하나씩: 큰 그림 한 장에 스레드가 수백 MB 를 쓰므로, 여러 장이 한꺼번에 와도 앞의 스레드가 끝난 뒤 다음 것을 시작
let queue = Promise.resolve();

/**
 * 서버의 그림 바꾸기(core 의 toWebp)는 따로 도는 스레드에서: 바꾸는 동안(화면 캡처 0.2초, 큰 사진 몇 초)
 * 서버의 다른 일(화면 실시간 줄, 기다리기, 쓰기)이 멈추지 않게. 이미 WebP 면 한도만 보면 되어 그 자리에서.
 * @param {Buffer} bytes 받은 그림
 * @param {number} maxBytes 보드의 한도
 * @returns {Promise<{bytes: Buffer, from: string, scale: number}>} toWebp 와 같은 답. 실패도 같은 OtError,
 *   스레드가 답 없이 끝나면 internal. 앞의 바꾸기가 끝나야 시작함
 */
export function toWebpAside(bytes, maxBytes) {
  if (imageType(bytes) === 'webp') return Promise.resolve(toWebp(bytes, maxBytes));
  const turn = queue.then(() => convertAside(bytes, maxBytes));
  queue = turn.catch(() => {});
  return turn;
}

// 스레드 하나로 바꾸고, 스레드가 끝난 뒤에 답함(다음 바꾸기는 앞의 스레드가 메모리를 놓은 뒤에).
// 스레드의 오류 글도 서버와 같은 언어로(언어를 넘김). 답 없이 끝나면(메모리가 모자라 죽는 등) 요청이 매달리지 않게 internal
function convertAside(bytes, maxBytes) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { bytes, maxBytes, lang: currentLang() } });
    let answer = null;
    worker.once('message', (message) => {
      answer = message;
    });
    worker.once('error', reject);
    worker.once('exit', (code) => {
      if (answer?.error) reject(new OtError(answer.error.code, answer.error.message, answer.error.details));
      else if (answer) resolve({ ...answer.result, bytes: Buffer.from(answer.result.bytes.buffer, answer.result.bytes.byteOffset, answer.result.bytes.length) });
      else reject(new OtError('internal', t('image.convertStopped', { code })));
    });
  });
}

if (!isMainThread && workerData?.maxBytes) {
  const { bytes, maxBytes, lang } = workerData;
  setLang(lang);
  try {
    parentPort.postMessage({ result: toWebp(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length), maxBytes) });
  } catch (error) {
    parentPort.postMessage({ error: { code: error instanceof OtError ? error.code : 'internal', message: error.message, details: error.details } });
  }
}
