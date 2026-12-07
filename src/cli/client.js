import http from 'node:http';
import { readFileSync } from 'node:fs';
import { OtError, fail } from '../core/errors.js';
import { SPEC, checkTextSize, updateTicket } from '../core/tickets.js';
import { actorOf } from '../core/events.js';
import { toFull } from '../core/cards.js';
import { isSessionId } from '../core/forms.js';
import { imageType } from '../core/images.js';
import { jsonText, oneLine, printText } from '../core/text.js';
import { localStamp } from '../core/time.js';
import { t } from '../i18n.js';
import { acquireLock, claimRun, commit, findBoard, givenBoard, isAlive, listenersFile, loadBoard, readBoard, readRun, releaseLock, writeListenersFile } from '../store/board.js';
import { deliverAll, deliveryAllowed, deliveryGate, forgetResting } from '../server/deliver.js';
import { distrustTracked } from './survey.js';

// 명령줄 ↔ 서버(규격 Ⅴ-2): 서버 찾기, 주소 부르기, 서버가 꺼져 있을 때 같은 core 와 store 로 직접 읽고 쓰기(Ⅴ-5).
// 이 명령을 친 대화의 번호: CLAUDE_CODE_SESSION_ID(Claude Code 가 실음), 없으면 OPENTICKET_SESSION(다른 도구 · 보내기 명령이 실음).
// 둘 가운데 하나라도 빈 글이 아닌데 꼴이 틀리면(forms.js 의 isSessionId) 번호를 못 믿음(unknownSession): 번호 없이, 사람(me)으로도 치지 않음.
// 보내기 명령이 띄운 명령(OPENTICKET_DELIVERY=1)도 번호가 없으면 같음. 서버에는 못 믿는 번호를 - 로 보냄
const givenIds = () => [process.env.CLAUDE_CODE_SESSION_ID, process.env.OPENTICKET_SESSION].filter(Boolean);
export const unknownSession = () => givenIds().some((id) => !isSessionId(id)) || (!givenIds().length && process.env.OPENTICKET_DELIVERY === '1');
export const session = () => (unknownSession() ? null : givenIds()[0] ?? null);
// actorOf 에 넘길 이 명령의 자리
const cliWho = (flags) => ({ via: 'cli', session: session(), unknown: unknownSession(), as: flags.as });
export const defined = (object) => Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined));
// --from <JSON 파일 또는 -> 읽기(- 는 표준 입력, 파일을 못 읽으면 readInput 의 not_found)
export const readJsonArg = (from) => JSON.parse(from === '-' ? readFileSync(0, 'utf8') : readInput(from).toString('utf8'));

// 명령에 준 파일 읽기. 없거나 못 읽으면 not_found(글의 경로는 한 줄로 펴서)
export function readInput(file) {
  try {
    return readFileSync(file);
  } catch (error) {
    fail('not_found', t('err.cli.readFile', { file: oneLine(file), why: error.code ?? error.message }));
  }
}

/**
 * 보드 폴더와 떠 있는 서버 찾기: --board, 아니면 지금 폴더에서 위로. 보드가 없으면 not_found.
 * @param {{board?: string}} flags 명령의 옵션
 * @returns {Promise<{dir: string, base: string|null}>} base 는 서버의 주소(http://127.0.0.1:<port>). run/server.json 이 없거나
 *   그 pid 가 죽었거나, 그 포트의 서버가 이 보드의 서버가 아니면(표가 다름) null(파일을 직접 읽고 씀)
 */
export async function connect(flags) {
  const dir = flags.board ? givenBoard(flags.board) : findBoard(process.cwd());
  if (!dir) fail('not_found', t('err.cli.noBoard'));
  // 못 읽는 서버 표(모양이 틀림, 링크, 보통 파일이 아님)는 떠 있는 서버가 없는 것으로
  const server = await readRun(dir, 'server', null).catch(() => null);
  // 포트는 1~65535 의 정수일 때만 믿음(보드 폴더의 파일이라 주소에 다른 글이 끼지 않게). 아니면 떠 있는 서버가 없는 것으로.
  // 그 포트에서 듣는 서버가 뜰 때 만든 표(GET /api/health)가 파일의 표와 같을 때만 이 보드의 서버로(다른 보드의 서버를 가리키는 파일이면 직접 읽고 씀)
  const port = Number.isInteger(server?.port) && server.port > 0 && server.port < 65536 ? server.port : null;
  const token = typeof server?.token === 'string' ? server.token : '';
  const base = port && token && isAlive(server.pid) ? `http://127.0.0.1:${port}` : null;
  const health = base && await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(2000) }).then((res) => res.json()).catch(() => null);
  return { dir, base: health?.data?.token === token ? base : null };
}

const headers = (flags) => ({
  'content-type': 'application/json',
  'x-openticket-via': 'cli',
  ...((session() || unknownSession()) && { 'x-openticket-session': session() ?? '-' }),
  ...(flags.as && { 'x-openticket-as': flags.as }),
});

/**
 * 서버의 주소 하나를 부름. 몸통은 JSON, 그림이면 바이트 그대로(종류는 바이트의 첫머리로).
 * @param {{base: string}} conn connect 의 답(서버가 떠 있을 때)
 * @param {{as?: string}} flags 명령의 옵션(머리글의 참여자)
 * @param {string} method HTTP 방법
 * @param {string} path '/api/…' 주소
 * @param {object|Buffer} [body] 보낼 몸통. Buffer 면 그림
 * @returns {Promise<*>} 답의 data. 실패 답은 같은 code 의 OtError 로, 닿지 않으면 server_down 을 던짐
 */
export async function call(conn, flags, method, path, body) {
  const raw = Buffer.isBuffer(body);
  const type = raw ? `image/${{ jpg: 'jpeg' }[imageType(body)] ?? imageType(body) ?? 'unknown'}` : 'application/json';
  let res;
  try {
    res = await fetch(conn.base + path, { method, headers: { ...headers(flags), 'content-type': type }, body: raw ? body : body && JSON.stringify(body) });
  } catch {
    fail('server_down', t('err.cli.unreachable'));
  }
  const payload = await res.json();
  if (!payload.ok) throw new OtError(payload.error.code, payload.error.message, payload.error.details);
  return payload.data;
}

/**
 * 파일을 직접 읽어 서버의 답과 같은 모양으로(서버가 꺼져 있을 때, 또는 늘 파일에서 읽는 명령). 서버가 꺼져 있으면 쓰기 잠금을 쥐고 읽음(readBoard)
 * @param {{dir: string}} conn connect 의 답
 * @param {{as?: string}} flags 명령의 옵션
 * @param {(state: object, viewer: string) => *} pick 보드 한 판과 보는 사람(모르면 me)으로 답을 만듦
 * @returns {Promise<*>} pick 의 답
 */
export async function readDirect(conn, flags, pick) {
  return readBoard(conn.dir, (state) => pick(state, actorOf(state, cliWho(flags)) ?? 'me'));
}

/**
 * 쓰기: 서버가 있으면 주소로, 없으면 write.lock 을 쥐고 같은 core 와 store 로 직접 씀. 답의 모양은 같음.
 * @param {object} flags 명령의 옵션(--board, --as)
 * @param {string} method 서버가 있을 때의 HTTP 방법
 * @param {string} path 서버가 있을 때의 주소
 * @param {object|Buffer} body 서버가 있을 때의 몸통. 없을 때도 글 하나의 한도(content.maxBytes)는 이것으로 봄
 * @param {(state: object, ctx: object) => object|Promise<object>} plan 서버가 없을 때 core 로 셈해 commit 에 넘길 것
 *   (파일을 읽는 일도 있어 기다림)
 * @param {(state: object, result: object, viewer: string) => *} answer 서버가 없을 때 서버의 답과 같은 모양을 만듦
 * @returns {Promise<*>} 서버의 답 data, 또는 answer 의 답
 */
export async function write(flags, method, path, body, plan, answer) {
  const conn = await connect(flags);
  if (conn.base) return call(conn, flags, method, path, body);
  await acquireLock(conn.dir);
  try {
    const state = await loadBoard(conn.dir);
    // 들어온 길: 이 컴퓨터의 표시가 없는 run/ 이면 새로 시작하고 한 줄로 알림(서버가 뜰 때와 같음)
    const claimed = await claimRun(state);
    if (claimed) console.error(claimed);
    // run/ 을 git 이 따라가면 듣는 대화 목록을 믿지 않고 빈 목록으로 다시 씀(서버가 뜰 때와 같음. 그 뒤의 훅 글도 그것을 읽음)
    const tracked = distrustTracked(state);
    if (tracked) {
      console.error(tracked);
      await writeListenersFile(state.dir, listenersFile(state));
    }
    // 참여자를 모르면 막음. 번호를 못 믿는 명령이면 그 까닭과 --as me 를 말하는 글(서버와 같음)
    const as = actorOf(state, cliWho(flags));
    if (!as) fail('bad_request', t(unknownSession() ? 'err.cli.asUnknown' : 'err.cli.as'));
    // 서버 없이도 config.local.json 의 보내기는 허락(OPENTICKET_ALLOW_DELIVERY=1)이 있을 때만. 막혔으면 보낼 수 있던 사람에게만 까닭을 찍음
    const gate = deliveryGate(state.local, deliveryAllowed());
    state.local = gate.local;
    if (gate.blocked && state.config.people.find((p) => p.id === as)?.kind === 'human') console.error(printText(gate.notice));
    if (state.config.spec > SPEC) fail('spec_too_new', t('err.cli.spec', { spec: state.config.spec }));
    checkTextSize(body, state.config.content.maxBytes);
    const result = await plan(state, { via: 'cli', session: session(), as, by: as, at: localStamp(new Date()) });
    const stamped = await commit(state, result);
    // 서버가 없을 때도 llm · api 앞의 것은 보냄(사람이 터미널에서 친 것). 끝날 때까지 기다리고 실패는 기록에,
    // 실패한 봉투로 넘긴 대화의 쉬는 줄은 목록 파일에서 뺌(서버와 같음)
    const before = state.listeners.length;
    const failed = await deliverAll(state, stamped, () => localStamp(new Date()), (sessions) => (state.listeners = forgetResting(state.listeners, sessions)));
    if (failed.length) await commit(state, { events: failed });
    if (state.listeners.length < before) await writeListenersFile(state.dir, listenersFile(state));
    return answer(state, result, as);
  } finally {
    await releaseLock(conn.dir);
  }
}

// 서버가 듣기를 끊으며 보낸 오류 한 줄이면 그 error: 칸이 ok · error 둘뿐인 실패 답(기록의 봉투는 늘 seq 가 있어 이 꼴이 아님). 아니면 null
function failureOf(line) {
  if (!line.startsWith('{"ok":false')) return null;
  const answer = JSON.parse(line);
  return Object.keys(answer).join() === 'ok,error' ? answer.error : null;
}

// 기다리기 · 감시는 node:http 로 받음(fetch 는 몸통 없이 5분이 지나면 끊음). 서버가 찍은 줄을 줄마다 내보냄(글은 printText, --json 은 jsonText 를 거쳐).
// 오류 한 줄(failureOf: 듣던 역할이 빠져 끊김)은 찍지 않고 그 오류로 끝냄(다른 오류와 같이 찍히고 종료 코드도 그 코드의 것)
export async function listen(flags, path) {
  const shown = (line) => (flags.json ? jsonText(line) : printText(line));
  const conn = await connect(flags);
  if (!conn.base) fail('server_down', t('err.cli.waitDown'));
  const query = new URLSearchParams(defined({ since: flags.since, json: flags.json ? '1' : undefined }));
  await new Promise((done, reject) => {
    const req = http.get(`${conn.base}/api/${path}?${query}`, { headers: headers(flags) }, (res) => {
      let got = '';
      let rest = '';
      let failed = null;
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        got += chunk;
        if (res.statusCode !== 200) return;
        const lines = (rest + chunk).split('\n');
        rest = lines.pop();
        for (const line of lines) {
          const failure = failureOf(line);
          if (failure) failed = failure;
          else process.stdout.write(`${shown(line)}\n`);
        }
      });
      res.on('end', () => {
        if (res.statusCode !== 200) {
          const { error } = JSON.parse(got);
          return reject(new OtError(error.code, error.message, error.details));
        }
        if (rest) process.stdout.write(shown(rest));
        if (failed) return reject(new OtError(failed.code, failed.message, failed.details));
        if (!got) return reject(new OtError('server_down', t('err.cli.waitCut')));
        done();
      });
    });
    req.on('error', () => reject(new OtError('server_down', t('err.cli.waitLost'))));
  });
}

/**
 * 작업 순서 · 확인 항목 한 줄 고치기: 지금 배열을 읽어 고친 뒤 통째로 PATCH(규격 Ⅴ-1 은 배열 칸을 통째로 바꿈).
 * shortcut: 읽기와 쓰기 사이에 다른 곳이 같은 배열을 고치면 그쪽이 덮임, 여럿이 한 티켓을 자주 같이 고치면 서버에 한 줄 고치기 주소를 둠
 * @param {object} flags 명령의 옵션(--confirm 도 실어 보냄)
 * @param {string} id 티켓 번호
 * @param {'steps'|'checks'} field 고칠 배열 칸
 * @param {(list: object[]) => object[]} edit 지금 배열 → 새 배열
 * @returns {Promise<{ticket: object, changes: object[]}>} PATCH 의 답
 */
export async function patchList(flags, id, field, edit) {
  const conn = await connect(flags);
  const current = conn.base
    ? await call(conn, flags, 'GET', `/api/tickets/${id}`)
    : await readDirect(conn, flags, (state) => state.tickets[id] ?? fail('not_found', t('err.ticket.missing', { id })));
  const patch = { [field]: edit(current[field] ?? []), ...(flags.confirm && { confirm: flags.confirm }) };
  return write(flags, 'PATCH', `/api/tickets/${id}`, patch,
    (state, ctx) => updateTicket(state, id, patch, ctx), (state, r, viewer) => ({ ticket: toFull(state, r.ticket, viewer), changes: r.changes }));
}
