import { createHash } from 'node:crypto';
import { appendFile, lstat, lutimes, mkdir, open, readFile, readdir, realpath, rename, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import { existsSync, lstatSync, mkdirSync, realpathSync, watch } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { basename, dirname, join, relative as relativePath, resolve, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { OtError } from '../core/errors.js';
import { isStamp, isTicketId } from '../core/forms.js';
import { commentMark, eventMark, listenerMark, listenersMark, lockMark, ownerMark } from '../core/origin.js';
import { cleanPeople } from '../core/people.js';
import { defaultStatuses, firstOf } from '../core/statuses.js';
import { CONFIG_CHECKS, NOTICE_VALUES } from '../core/tickets.js';
import { langOf, t } from '../i18n.js';
import { formatComment, formatTicket, parseComments, parseTicket } from './ticket-file.js';

// 보드 폴더(규격 Ⅱ-1): config.json, config.local.json, events.jsonl, tickets/, images/, run/
// 설정 파일에 없는 칸은 이 값으로 읽음. statuses: 상태 칸(기본 넷), notices.approveDone: 끝난 일의 확인 방식(값이 없는 옛 보드는 ask, 지금 동작 그대로)
// check.everyEdits: 기록이 이만큼 쌓일 때마다 서버가 보드를 점검(0 이면 끔). content.maxBytes: 그림 · 티켓 · 댓글 파일 하나의 한도(1MB)
// 기본 이름(칸 넷 · 마일스톤 · 나 · 옛 역할 넷)의 정본은 언어 파일: 그 보드의 언어로 읽음(언어 칸이 없는 보드는 한국어).
// DEFAULT_CONFIG 는 한국어 이름. 새 보드(init)는 --lang 의 언어 이름과 lang 칸, 없으면 지금처럼 한국어 이름에 lang 칸 없이
export const namedDefaults = (lang) => ({
  levels: [
    { id: 'milestone', name: t('word.level.milestone', {}, lang) }, { id: 'epic', name: 'epic' },
    { id: 'feature', name: 'feature' }, { id: 'task', name: 'task' },
  ],
  statuses: defaultStatuses(lang),
  people: [
    { id: 'me', name: t('config.person.me', {}, lang), kind: 'human' }, { id: 'plan', name: t('config.role.plan', {}, lang), kind: 'ai' },
    { id: 'web', name: t('config.role.web', {}, lang), kind: 'ai' }, { id: 'server', name: t('config.role.server', {}, lang), kind: 'ai' },
    { id: 'legal', name: t('config.role.legal', {}, lang), kind: 'ai' },
  ],
});
export const DEFAULT_CONFIG = {
  spec: 1,
  ...namedDefaults('ko'),
  notices: { cascadeDates: 'ask', shrinkOutside: 'ask', rejectReason: 'ask', evidenceForReview: 'ask', approveDone: 'ask' },
  wake: { debounceMs: 3000 },
  check: { everyEdits: 10 },
  content: { maxBytes: 1024 * 1024 },
};
// 새 보드(init)가 적는 설정: 끝난 일은 자동으로 끝내고 보고(notify), 참여자는 나 + AI(색 자리 1). 역할은 AI 가 사람에게 물어 people 로 더함.
// people 칸이 없는 옛 설정은 DEFAULT_CONFIG 의 다섯으로 읽음(옛 담당이 이름을 잃지 않게)
const newBoard = (lang) => ({
  ...DEFAULT_CONFIG, ...namedDefaults(lang),
  people: [{ id: 'me', name: t('config.person.me', {}, lang), kind: 'human' }, { id: 'ai', name: 'AI', kind: 'ai', color: 'role-1' }],
  notices: { ...DEFAULT_CONFIG.notices, approveDone: 'notify' },
});
export const DEFAULT_LOCAL = { defaultSession: null, defaultMode: 'session', llmCommand: null, apiUrl: null, port: 4519 };
const TICKET_FILE = /^([MT]-\d+)(\.comments)?\.md$/;

const json = (data) => JSON.stringify(data, null, 2) + '\n';
// run/ 의 표(참여자 · 세션 번호가 열쇠)는 물려받는 칸이 없는 객체로 읽음: 어떤 번호든 그 번호의 칸에만 적힘
const table = (value) => Object.assign(Object.create(null), value && typeof value === 'object' && !Array.isArray(value) ? value : {});

/**
 * 서버가 들을 포트로 쓸 수 있나: 0~65535 의 정수(0 은 아무 빈 포트).
 * @param {*} port
 * @returns {boolean}
 */
export const isPort = (port) => Number.isInteger(port) && port >= 0 && port <= 65535;

/**
 * 보드 폴더 안의 진짜 자리인지 봄: 끝이 심볼릭 링크가 아니고, 링크를 다 풀어도 있는 가장 가까운 위 폴더가 보드 폴더 안.
 * 남이 건넨 보드 폴더에 든 링크를 따라 폴더 밖을 읽거나 쓰지 않으려고, 보드의 파일을 읽고 쓰고 지우기 전에 늘 이것을 거침.
 * 가는 길에 있는데 풀리지 않는 자리(끊긴 링크)가 있으면 그 위로 올라가 보지 않고 밖으로 봄(쓰다가 날것의 오류로 멈추지 않게)
 * @param {string} dir 보드 폴더(이것 자체는 링크여도 됨)
 * @param {string} path 볼 파일(보드 폴더 아래 경로). 아직 없어도 됨
 * @returns {Promise<string>} path 그대로. 링크거나 보드 폴더 밖으로 풀리면 broken_file 을 던짐
 */
export async function insideBoard(dir, path) {
  const root = await realpath(dir);
  let near = dirname(path);
  let real = await realpath(near).catch(() => null);
  while (!real && dirname(near) !== near && !(await lstat(near).catch(() => null))) real = await realpath((near = dirname(near))).catch(() => null);
  const leaf = await lstat(path).catch(() => null);
  if (real && (real === root || real.startsWith(root + sep)) && !leaf?.isSymbolicLink()) return path;
  const shown = relativePath(dir, path).split(sep).join('/');
  throw new OtError('broken_file', t('err.file.link', { path: shown }), { path: shown });
}

// 보드 폴더의 JSON(설정, run/ 의 것) 읽기: 보통 파일만(이름 붙은 파이프 같은 것은 읽지 않고 깨진 파일로). 없으면 fallback
async function readJson(dir, path, fallback) {
  await insideBoard(dir, path);
  const stat = await lstat(path).catch(() => null);
  if (stat && !stat.isFile()) throw new OtError('broken_file', t('err.file.notRegular', { path }), { path });
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw new OtError('broken_file', t('err.file.json', { path }), { path });
  }
}

// 보드 폴더가 링크면 그 끝이 그 부모 폴더(프로젝트) 안이어야 함: 남이 건넨 프로젝트의 링크로 이 컴퓨터의 다른 보드를 읽거나 쓰지 않게
// (init 이 새로 만들 때의 검사와 같은 잣대). 밖으로 풀리면 broken_file. 설정 파일이 보이는 보드에만 부름(풀리지 않는 링크는 그 전에 걸러짐)
function checkBoardLink(board) {
  if (lstatSync(board).isSymbolicLink() && !realpathSync(board).startsWith(realpathSync(dirname(board)) + sep)) {
    throw new OtError('broken_file', t('err.board.outside', { path: board }), { path: basename(board) });
  }
}

/**
 * 지금 폴더에서 위로 올라가며 `openticket/config.json` 을 찾음. 찾은 보드 폴더가 링크면 그 끝이 그 프로젝트 폴더 안이어야 함(checkBoardLink)
 * @param {string} from 찾기 시작할 폴더(절대 경로)
 * @returns {string|null} 보드 폴더의 경로, 끝까지 없으면 null. 프로젝트 밖으로 풀리는 링크면 broken_file 을 던짐
 */
export function findBoard(from) {
  for (let dir = from; ; dir = dirname(dir)) {
    const board = join(dir, 'openticket');
    if (existsSync(join(board, 'config.json'))) {
      checkBoardLink(board);
      return board;
    }
    if (dirname(dir) === dir) return null;
  }
}

/**
 * --board 로 준 보드 폴더(절대 경로로): 위로 찾은 보드와 같은 잣대(checkBoardLink). 그 링크의 보드를 쓰려면 풀린 자리를 직접 줌
 * @param {string} path 명령의 --board 값
 * @returns {string} 보드 폴더의 절대 경로. 설정 파일이 안 보이면 그대로(읽을 때 not_found)
 */
export function givenBoard(path) {
  const board = resolve(path);
  if (existsSync(join(board, 'config.json'))) checkBoardLink(board);
  return board;
}

// 보드 폴더 만들기. 이미 있으면 아무것도 안 건드리고 false. 설정이 없는 폴더에 만들 때도 그 폴더에 이미 있는 파일은 덮지 않음.
// run/ 에는 이 컴퓨터의 표시 파일(들어온 길, 첫 줄만)을 둠. lang(지원 언어)을 주면 그 언어의 처음 이름과 lang 칸, port 는 config.local.json 의 포트
export async function initBoard(dir, lang = null, port = DEFAULT_LOCAL.port) {
  if (existsSync(join(dir, 'config.json'))) return false;
  await mkdir(dir, { recursive: true });
  const config = lang ? { ...newBoard(lang), lang } : newBoard('ko');
  const files = { 'config.json': json(config), 'config.local.json': json({ ...DEFAULT_LOCAL, port }), '.gitignore': 'run/\nconfig.local.json\n', 'events.jsonl': '' };
  for (const path of [...['tickets', 'images', 'run'], ...Object.keys(files)].map((name) => join(dir, name))) await insideBoard(dir, path);
  for (const sub of ['tickets', 'images', 'run']) await mkdir(join(dir, sub), { recursive: true });
  files[`run/${ORIGIN}`] = `${JSON.stringify({ owner: ownerMark(await originKey(dir)) })}\n`;
  for (const [name, text] of Object.entries(files)) {
    await writeFile(join(dir, name), text, { flag: 'wx' }).catch((error) => {
      if (error.code !== 'EEXIST') throw error;
    });
  }
  return true;
}

// 들어온 길의 표시(규격 Ⅳ-5, core/origin.js): run/origin.jsonl. 첫 줄은 {"owner": 표시}(이 run/ 을 이 컴퓨터가 만들었다는 표시),
// 그 뒤는 이 컴퓨터의 서버 · 명령이 쓴 기록마다 {"seq", "mark"}, 댓글마다 {"ticket", "n", "mark"}, 듣는 대화 목록을 쓸 때마다 {"listeners": 차례, "mark"}. 덧붙이기만 함
const ORIGIN = 'origin.jsonl';
const RUN_FILES = [ORIGIN, ...['listeners', 'cursors', 'pointer', 'server', 'received', 'seen', 'read'].map((name) => `${name}.json`)];

/**
 * 열쇠에 쓰는 폴더의 만든 때(나노초). 리눅스에서는 만든 때를 주지 못하는 길(Node 가 statx 를 못 쓰는 컴퓨터)이면 바꾼 때가 대신 와서(어느 파일이나 두 값이 같음)
 * 0 으로 셈(폴더 안이 바뀔 때마다 열쇠가 달라지지 않게). 그 길인지는 probes(열쇠는 홈 폴더와 /proc) 가운데 두 값이 다른 것이 있는지로 봄:
 * 리눅스는 파일 시각이 거칠어 막 만든 폴더(보드 폴더, 새 홈 폴더)는 만든 때를 주는 길이어도 두 값이 같다가 안이 바뀌면 달라짐(그 폴더로만 보면 그때 열쇠가 바뀜).
 * /proc 은 만든 때를 주지 않는 자리라 만든 때를 주는 길이면 0 이 와서 늘 다름(폴더의 나이와 상관없이 처음부터 같은 판단). 못 읽으면 홈 폴더로만 봄.
 * 맥 · 윈도는 받은 그대로: 초 단위로만 적는 디스크에서 만든 직후에 두 값이 같아도 뒤에 열쇠가 바뀌지 않게
 * @param {{birthtimeNs: bigint, ctimeNs: bigint}} stats fs.stat 의 bigint 답
 * @param {string} [platform=process.platform]
 * @param {...?{birthtimeNs: bigint, ctimeNs: bigint}} probes 만든 때를 주는 길인지 볼 자리의 답(주지 않으면 stats, null 은 못 읽은 자리라 건너뜀)
 * @returns {bigint}
 */
export const birthOf = (stats, platform = process.platform, ...probes) => {
  const copied = (probes.length ? probes : [stats]).every((probe) => !probe || probe.birthtimeNs === probe.ctimeNs);
  return ['linux', 'android'].includes(platform) && copied ? 0n : stats.birthtimeNs;
};

/**
 * 표시의 열쇠: 이 컴퓨터의 사용자와, 홈 폴더 · 보드 폴더가 이 컴퓨터의 디스크에서 받은 값(inode 번호, 만든 때의 나노초)을 sha256 으로 묶음.
 * 보드 폴더에서 오지 않고 맞히기 어려움. 프로젝트 밖(홈 폴더, /proc)은 읽기만 하고 아무것도 안 씀, 열쇠는 파일로 두지 않고 쓸 때마다 셈.
 * 폴더를 복사 · 압축 · clone 으로 옮기면 보드 폴더의 값이 달라져 표시가 맞지 않음(같은 디스크 안에서 이름을 바꾸거나 옮기면 그대로). 만든 때는 birthOf
 * @param {string} dir 보드 폴더
 * @param {string} [platform=process.platform]
 * @param {(path: string) => Promise<import('node:fs').BigIntStats>} [statOf] 디스크의 값을 읽는 길(시험은 지은 값을 넣음)
 * @returns {Promise<Buffer>}
 */
export async function originKey(dir, platform = process.platform, statOf = (path) => stat(path, { bigint: true })) {
  let user;
  try {
    user = userInfo();
  } catch {
    user = { uid: -1, homedir: homedir() };
  }
  const [home, board, proc] = await Promise.all([statOf(user.homedir).catch(() => null), statOf(await realpath(dir)), statOf('/proc').catch(() => null)]);
  // 만든 때를 주는 길인지는 홈 폴더와 /proc 로 봄(birthOf): 막 만든 보드 폴더 · 새 홈 폴더도 안이 바뀐 뒤와 같은 열쇠
  const place = (s) => (s ? [String(s.ino), String(birthOf(s, platform, home ?? s, proc))] : ['-', '-']);
  return createHash('sha256').update(JSON.stringify(['openticket-origin-2', user.uid, user.homedir, ...place(home), ...place(board)])).digest();
}

/**
 * 들어온 길의 표시 읽기. 첫 줄의 표시가 이 컴퓨터의 열쇠와 맞을 때만 owned(이 컴퓨터의 run/). 못 읽는 줄은 건너뜀
 * @param {string} dir 보드 폴더
 * @returns {Promise<{key: Buffer, owned: boolean, events: Map<number, string>, comments: Map<string, string>, listeners: number, memo: WeakMap}>}
 *   events 는 차례 번호 → 표시, comments 는 'T-12:3' → 표시. 같은 번호가 또 적히면 나중 것.
 *   listeners 는 듣는 대화 목록을 쓴 마지막 차례(표시가 맞는 차례 줄 가운데 가장 큰 것, 없으면 0)
 */
export async function readOrigin(dir) {
  const key = await originKey(dir);
  const origin = { key, owned: false, events: new Map(), comments: new Map(), listeners: 0, memo: new WeakMap() };
  const path = await insideBoard(dir, join(dir, 'run', ORIGIN)).catch(() => null);
  if (!path || !(await lstat(path).catch(() => null))?.isFile()) return origin;
  const parse = (line) => {
    try {
      return JSON.parse(line);
    } catch {
      return null;
    }
  };
  const [head, ...lines] = (await readFile(path, 'utf8').catch(() => '')).split('\n');
  if (parse(head)?.owner !== ownerMark(key)) return origin;
  origin.owned = true;
  const turns = [];
  for (const line of lines) {
    const mark = parse(line);
    if (typeof mark?.mark !== 'string') continue;
    if (Number.isInteger(mark.seq)) origin.events.set(mark.seq, mark.mark);
    else if (isTicketId(mark.ticket) && Number.isInteger(mark.n)) origin.comments.set(`${mark.ticket}:${mark.n}`, mark.mark);
    else if (Number.isSafeInteger(mark.listeners) && mark.listeners > 0) turns.push(mark);
  }
  // 목록의 마지막 차례: 뒤에서부터 지금까지 찾은 것보다 큰 차례만 표시를 셈(옛 차례 줄을 덧붙여도 차례가 내려가지 않음, 보통은 한 번만 셈)
  for (const turn of turns.reverse()) if (turn.listeners > origin.listeners && turn.mark === listenersMark(key, turn.listeners)) origin.listeners = turn.listeners;
  return origin;
}

/**
 * 이 컴퓨터의 표시가 없는 run/(받은 폴더에 들어 있던 것, 표시가 생기기 전의 보드)을 이 컴퓨터의 것으로 새로 시작함:
 * 이 도구가 쓰는 자리의 링크 · 보통 파일이 아닌 것과 듣는 대화 · 읽은 데(cursors) · 가리키기 · 서버 표를 지우고 표시 파일을 첫 줄만으로 새로 씀. 받은 데 · 읽음 · 본 것은 지금 파일에 있는 데까지로
 * 줄여 다시 적음(받은 데 · 본 것은 마지막 기록 번호, 읽음은 그 티켓의 마지막 댓글 번호까지. 지난 글의 셈은 그대로 두고, 남이 적은 큰 값이 앞으로
 * 이 컴퓨터에서 쓸 글을 받은 · 읽은 것으로 만들지 않게). 그때까지 파일에 있던 기록 · 댓글은 표시가 없어 사람의 말로 전하지 않음.
 * 서버 · 명령이 쓰기 잠금을 쥔 뒤에 부름
 * @param {object} state 보드 한 판(loadBoard)
 * @returns {Promise<string|null>} 새로 시작했으면 알릴 한 줄, 이미 이 컴퓨터의 run/ 이면 null
 */
export async function claimRun(state) {
  state.origin ??= await readOrigin(state.dir);
  if (state.origin.owned) return null;
  await mkdir(join(state.dir, 'run'), { recursive: true });
  // 링크는 따라가지 않고 링크 자체를 지움. run/ 이 보드 안의 진짜 폴더일 때만(아니면 broken_file)
  const run = await insideBoard(state.dir, join(state.dir, 'run'));
  for (const name of RUN_FILES) {
    const entry = await lstat(join(run, name)).catch(() => null);
    if (entry && !entry.isFile()) await rm(join(run, name), { recursive: true, force: true });
  }
  for (const name of ['listeners', 'cursors', 'pointer', 'server']) await removeRun(state.dir, name).catch(() => {});
  await writeAtomic(state.dir, join(state.dir, 'run', ORIGIN), `${JSON.stringify({ owner: ownerMark(state.origin.key) })}\n`);
  Object.assign(state, { listeners: [], cursors: table(), pointer: table() });
  const lastComment = (id) => Math.max(0, ...(state.comments?.[id] ?? []).map((c) => c.n));
  for (const inner of Object.values(state.read ?? {})) for (const id of Object.keys(inner)) inner[id] = Math.min(inner[id], lastComment(id));
  for (const name of ['received', 'seen', 'read']) await writeRun(state.dir, name, state[name] ?? {});
  state.origin = { ...state.origin, owned: true, events: new Map(), comments: new Map(), listeners: 0, memo: new WeakMap() };
  const comments = Object.values(state.comments ?? {}).reduce((sum, list) => sum + list.length, 0);
  return t('cli.runClaimed', { events: state.events?.length ?? 0, comments });
}

// 임시 파일에 쓴 뒤 이름 바꾸기: 끊겨도 반쪽 파일이 안 남음. 임시 파일은 새로 만듦(같은 이름의 링크가 놓여 있어도 따라가지 않게 지우고 wx 로)
async function writeAtomic(dir, path, text) {
  await insideBoard(dir, path);
  const temp = `${path}.${process.pid}.tmp`;
  await rm(temp, { force: true });
  await writeFile(temp, text, { flag: 'wx' });
  await rename(temp, path);
}

// 기록 한 줄 = 봉투 하나. 줄의 꼴(규격 Ⅳ-4): 객체, seq 는 앞 줄보다 큰 2^31 미만의 정수, at 은 시각, type · via 는 글, ticket 은 null 이나 티켓 번호,
// by · session · to 는 없거나 null 이나 글, for 는 없거나 글의 목록, wake 는 없거나 now · debounce · none, data 는 객체.
// 틀린 줄(덧붙이다 끊긴 반쪽 줄도)은 깨진 줄로 세어 점검이 짚고, 전달과 셈에서 뺌. 나머지 줄은 그대로
const SEQ_LIMIT = 2 ** 31;
const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const orText = (value) => value == null || typeof value === 'string';
function eventProblem(event, lastSeq) {
  if (!isObject(event)) return t('event.why.notObject');
  if (!Number.isInteger(event.seq) || event.seq <= lastSeq || event.seq >= SEQ_LIMIT) return t('event.why.seq');
  const fields = {
    at: isStamp(event.at), type: typeof event.type === 'string' && event.type !== '', via: typeof event.via === 'string',
    ticket: event.ticket == null || isTicketId(event.ticket), by: orText(event.by), session: orText(event.session), to: orText(event.to),
    for: event.for === undefined || (Array.isArray(event.for) && event.for.every((role) => typeof role === 'string')),
    wake: event.wake === undefined || ['now', 'debounce', 'none'].includes(event.wake), data: isObject(event.data),
  };
  const odd = Object.keys(fields).find((field) => !fields[field]);
  return odd ? t('event.why.field', { field: odd }) : null;
}

function readEvents(text) {
  const events = [];
  const broken = [];
  text.split('\n').forEach((line, i) => {
    if (!line.trim()) return;
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      return broken.push({ line: i + 1, why: t('event.why.json') });
    }
    const why = eventProblem(event, events.at(-1)?.seq ?? 0);
    if (why) broken.push({ line: i + 1, why });
    else events.push(event);
  });
  return { events, broken };
}

/**
 * run/<name>.json 읽기.
 * @param {string} dir 보드 폴더
 * @param {string} name 확장자 없는 이름(server · pointer · listeners · cursors · read · seen · received)
 * @param {*} fallback 파일이 없을 때의 값. JSON 모양이 틀리면 broken_file 을 던짐
 */
export const readRun = (dir, name, fallback) => readJson(dir, join(dir, 'run', `${name}.json`), fallback);
export const writeRun = (dir, name, data) => writeAtomic(dir, join(dir, 'run', `${name}.json`), json(data));
export const removeRun = async (dir, name) => rm(await insideBoard(dir, join(dir, 'run', `${name}.json`)), { force: true });
// 듣는 대화 목록을 파일에 쓰는 꼴: 쓸 때마다 차례를 하나 올려 줄마다 그 차례와 함께 맺은 이 컴퓨터의 표시(origin.js 의 listenerMark)를 mark 칸에,
// 같은 차례의 줄(turn)은 들어온 길에 덧붙임(writeListenersFile). 읽을 때(loadBoard)는 들어온 길의 마지막 차례로 맺은 줄만 믿음
export function listenersFile(state) {
  const { key } = state.origin;
  const n = ++state.origin.listeners;
  return { lines: state.listeners.map((l) => ({ ...l, mark: listenerMark(key, n, l) })), turn: { listeners: n, mark: listenersMark(key, n) } };
}
// 목록 파일을 쓴 뒤 그 차례를 들어온 길에 덧붙임. 둘 사이에서 끊기면 차례가 어긋나 읽을 때 목록을 버림(듣는 대화가 없는 것으로, 해가 없음)
export async function writeListenersFile(dir, file) {
  await writeRun(dir, 'listeners', file.lines);
  await appendFile(await insideBoard(dir, join(dir, 'run', ORIGIN)), `${JSON.stringify(file.turn)}\n`);
}

/**
 * 보드 설정 읽기: 없는 칸은 기본값(그 칸이 생기기 전에 만든 보드도 기본값으로 돎). 역할의 하는 일 · 역할 정의 · 색은 꼴에 맞는 값만(틀리면 그 칸만 빼고 읽음).
 * 칸마다 검사(core/tickets.js 의 CONFIG_CHECKS)해서 틀린 칸은 기본값으로 읽고 {field, problem} 을 problems 에 적음(서버는 그대로 뜨고 점검이 짚음, 규격 Ⅳ-1).
 * 알림은 종류마다 틀린 값만 기본값으로, 사람 확인 칸이 없는데 끝난 일의 확인 방식이 사람의 승인(ask)이면 notify 로.
 * @param {string} dir 보드 폴더
 * @returns {Promise<{config: object, problems: {field: string, problem: string}[]}>} JSON 모양이 틀리거나 객체가 아니면 broken_file 을 던짐
 */
export async function readConfigFile(dir) {
  const path = join(dir, 'config.json');
  const file = await readJson(dir, path, {});
  if (!isObject(file)) throw new OtError('broken_file', t('err.file.json', { path }), { path });
  const problems = [];
  const odd = (field, problem) => problems.push({ field, problem });
  for (const group of ['notices', 'wake', 'check', 'content']) if (file[group] !== undefined && !isObject(file[group])) odd(group, t('config.notObject'));
  // 없는 칸 · 틀린 칸의 기본값: 이름이 든 칸(단계 · 상태 칸 · 참여자)은 그 보드의 언어로
  const defaults = { ...DEFAULT_CONFIG, ...namedDefaults(langOf(file)) };
  const config = {
    ...defaults, ...file,
    ...Object.fromEntries(['notices', 'wake', 'check', 'content'].map((group) => [group, { ...defaults[group], ...(isObject(file[group]) ? file[group] : {}) }])),
  };
  config.people = cleanPeople(config.people);
  for (const [field, check] of Object.entries(CONFIG_CHECKS)) {
    const problem = check(config);
    if (!problem) continue;
    odd(field, problem);
    config[field] = field !== 'notices' ? structuredClone(defaults[field])
      : Object.fromEntries(Object.entries(config.notices).map(([kind, value]) => [kind, NOTICE_VALUES[kind]?.includes(value) === false ? DEFAULT_CONFIG.notices[kind] : value]));
    if (field === 'notices' && config.notices.approveDone === 'ask' && !firstOf(config, 'review')) config.notices.approveDone = 'notify';
  }
  return { config, problems };
}

// 보드 설정만(틀린 칸은 기본값으로 읽은 것)
export const readConfig = async (dir) => (await readConfigFile(dir)).config;

// run/ 의 표를 읽을 때의 꼴(규격 Ⅳ-5): 꼴이 틀린 줄 · 값은 빼고, 차례 번호는 0 이상의 정수를 기록의 마지막 번호까지로(넘으면 그 번호로)
const LISTENER_STATES = ['listening', 'writing', 'resting'];
const isListener = (l) => isObject(l) && typeof l.session === 'string' && l.session !== '' && typeof l.as === 'string'
  && (l.mode === undefined || ['once', 'watch'].includes(l.mode)) && LISTENER_STATES.includes(l.state) && isStamp(l.since);
function runTables(raw, lastSeq) {
  const seq = (value) => (Number.isInteger(value) && value >= 0 ? Math.min(value, lastSeq) : null);
  const tableOf = (value, pick) => {
    const out = table();
    for (const [key, inner] of Object.entries(isObject(value) ? value : {})) {
      const kept = pick(inner);
      if (kept != null) out[key] = kept;
    }
    return out;
  };
  return {
    pointer: tableOf(raw.pointer, (p) => (isObject(p) && (p.ticket === null || isTicketId(p.ticket)) && isStamp(p.at) ? p : null)),
    listeners: Array.isArray(raw.listeners) ? raw.listeners.filter(isListener) : [],
    cursors: tableOf(raw.cursors, (c) => (isObject(c) && seq(c.seq) !== null && isStamp(c.at) ? { ...c, seq: seq(c.seq) } : null)),
    read: tableOf(raw.read, (inner) => (isObject(inner) ? Object.fromEntries(Object.entries(inner).filter(([id, n]) => isTicketId(id) && Number.isInteger(n) && n >= 0)) : null)),
    seen: tableOf(raw.seen, seq),
    received: tableOf(raw.received, seq),
  };
}

/**
 * 보드 한 판을 메모리로. 깨진 티켓 파일은 broken 에 적고 건너뜀. 다른 층이 받는 state 는 이 모양.
 * @param {string} dir 보드 폴더. config.json 이 없으면 not_found
 * @returns {Promise<object>} {dir, config(기본값을 채운 설정), local(config.local.json), tickets(번호 → 티켓), comments(번호 → 댓글 목록),
 *   broken(번호 → {path, line, message}), known(경로 → 마지막으로 읽거나 쓴 글, 바뀌지 않은 알림을 거름), events(기록 전체),
 *   pointer, listeners, cursors, read, seen, received(run/ 의 같은 이름 파일)}
 */
export async function loadBoard(dir) {
  if (!existsSync(join(dir, 'config.json'))) throw new OtError('not_found', t('err.board.missing', { dir }));
  const { config, problems } = await readConfigFile(dir);
  // config.local.json 의 port 가 0~65535 의 정수가 아니면 기본 포트로 읽음. 객체가 아니면 기본값
  const file = await readJson(dir, join(dir, 'config.local.json'), {});
  const local = { ...DEFAULT_LOCAL, ...(isObject(file) ? file : {}) };
  const { events, broken } = readEvents(await readEventsFile(dir));
  // run/ 의 파일은 못 읽으면(모양이 틀림, 링크, 보통 파일이 아님) 없는 것으로 읽음: 보드는 그대로 뜸
  const run = {};
  for (const [name, fallback] of [['pointer', {}], ['listeners', []], ['cursors', {}], ['read', {}], ['seen', {}], ['received', {}]]) {
    run[name] = await readRun(dir, name, fallback).catch(() => fallback);
  }
  // 들어온 길: 이 컴퓨터의 run/ 이 아니면(표시가 없거나 맞지 않음) 듣는 대화 · 읽은 데 · 가리키기를 믿지 않고 빈 것으로(새로 시작은 쓰는 쪽이 claimRun 으로).
  // 이 컴퓨터의 run/ 이어도 듣는 대화는 이 컴퓨터가 마지막으로 쓴 목록의 줄(들어온 길의 마지막 차례로 맺은 표시가 맞는 줄)만, 표시 칸을 빼고 읽음
  // (파일만 바뀐 줄, 예전에 쓴 목록을 되돌려 놓은 것은 버림). 같은 세션의 줄이 또 있으면 앞의 줄만
  const origin = await readOrigin(dir);
  const tables = runTables(run, events.at(-1)?.seq ?? 0);
  const state = {
    dir, config, configProblems: problems,
    local: isPort(local.port) ? local : { ...local, port: DEFAULT_LOCAL.port },
    tickets: {}, comments: {}, broken: {}, known: new Map(), events, brokenEvents: broken, origin,
    ...tables,
    listeners: tables.listeners.flatMap(({ mark, ...l }) => (origin.owned && mark === listenerMark(origin.key, origin.listeners, l) ? [l] : []))
      .filter((l, i, kept) => kept.findIndex((other) => other.session === l.session) === i),
    ...(!origin.owned && { cursors: table(), pointer: table() }),
  };
  // run/ 이 없으면 만듦. 만들 수 없는 자리(끊긴 링크, 폴더가 아닌 것)면 보드를 읽지 않음(broken_file, 밖에는 아무것도 안 만듦)
  await mkdir(join(dir, 'run'), { recursive: true }).catch(async (error) => {
    const link = (await lstat(join(dir, 'run')).catch(() => null))?.isSymbolicLink();
    throw new OtError('broken_file', link ? t('err.file.link', { path: 'run' }) : t('err.file.unreadable', { path: 'run', why: error.code ?? error.message }), { path: 'run' });
  });
  // tickets/ 가 없는 보드(빈 폴더는 git 이 안 실음)는 티켓 없이 읽음. 쓸 때 만듦(commit). 풀리지 않는 링크(끊긴 링크)면 보드를 읽지 않음
  const names = await readdir(join(dir, 'tickets')).catch(async (error) => {
    if (error.code !== 'ENOENT') throw error;
    if (await lstat(join(dir, 'tickets')).catch(() => null)) throw new OtError('broken_file', t('err.file.link', { path: 'tickets' }), { path: 'tickets' });
    return [];
  });
  // 이름 차례로 읽음(티켓을 훑는 차례가 폴더를 읽는 차례에 기대지 않게: 기계가 달라도 같음)
  for (const name of names.sort()) await reloadFile(state, name);
  return state;
}

// 기록 파일의 글. 링크면(insideBoard) · 보통 파일이 아니면(이름 붙은 파이프 같은 것은 읽다가 멈추지 않게) broken_file, 없으면 빈 글
async function readEventsFile(dir) {
  const path = await insideBoard(dir, join(dir, 'events.jsonl'));
  const stat = await lstat(path).catch(() => null);
  if (stat && !stat.isFile()) throw new OtError('broken_file', t('err.file.notRegular', { path: 'events.jsonl' }), { path: 'events.jsonl' });
  return readFile(path, 'utf8').catch(() => '');
}

/**
 * 티켓이나 댓글 파일 하나를 다시 읽어 state 를 고침. 모양이 틀리거나 읽다가 오류가 나면 state.broken 에 적고 앞의 판을 그대로 둠
 * (그 파일만 깨진 파일, 나머지 보드는 그대로 읽음).
 * @param {object} state 보드 한 판
 * @param {string} name tickets/ 안의 파일 이름(T-12.md, T-12.comments.md). 그 밖의 이름은 null
 * @returns {Promise<{id: string, path: string, error?: Error}|null>} 바뀐 것이 없으면 null, path 는 보드 폴더에서 본 경로,
 *   error 는 그 파일을 못 읽었을 때의 broken_file
 */
export async function reloadFile(state, name) {
  const match = name.match(TICKET_FILE);
  if (!match) return null;
  const [, id, isComments] = match;
  const path = join(state.dir, 'tickets', name);
  const relative = `tickets/${name}`;
  try {
    // 링크는 읽지 않고 깨진 파일로 둠(보드 폴더 밖의 글이 티켓 · 댓글로 들어오지 않게). 보통 파일이 아닌 것(폴더, 이름 붙은 파이프)도 읽지 않음(읽다가 멈추지 않게)
    await insideBoard(state.dir, path);
    const stat = await lstat(path).catch(() => null);
    if (stat && !stat.isFile()) throw new OtError('broken_file', t('err.file.notRegular', { path: relative }), { path: relative });
    const text = await readFile(path, 'utf8').catch(() => null);
    if (text === state.known.get(path)) return null;
    state.known.set(path, text);
    if (isComments) {
      state.comments[id] = text === null ? [] : parseComments(text, relative);
    } else if (text === null) {
      delete state.tickets[id];
    } else {
      const ticket = parseTicket(text, relative);
      if (ticket.id !== id) throw new OtError('broken_file', t('err.file.idMismatch', { path: relative, id: ticket.id }), { path: relative, line: 2 });
      if (ticket.parent === id) throw new OtError('broken_file', t('err.file.selfParent', { path: relative }), { path: relative });
      state.tickets[id] = ticket;
    }
    // 티켓 파일과 댓글 파일은 깨짐을 따로 봄: 한쪽을 잘 읽었다고 다른 쪽의 깨짐을 지우지 않음
    if (state.broken[id]?.path === relative) delete state.broken[id];
    return { id, path: relative };
  } catch (error) {
    // 꼴이 틀린 것 말고 읽다가 난 다른 오류도 그 파일만 깨진 파일로(까닭에 경로와 오류 글)
    const failure = error.code === 'broken_file' ? error : new OtError('broken_file', t('err.file.unreadable', { path: relative, why: error.message }), { path: relative });
    state.broken[id] = { ...failure.details, message: failure.message };
    return { id, path: relative, error: failure };
  }
}

/**
 * core 의 결과를 파일에 씀: 설정 · 그림 · 티켓은 통째로(임시 파일 뒤 이름 바꾸기), 댓글과 기록은 덧붙이기. 메모리의 보드도 같이 고침.
 * 설정을 맨 먼저 써서 옮긴 티켓의 칸이 설정에 있게 하고, 그림을 티켓보다 먼저 써서 티켓이 없는 그림을 가리키는 틈이 없게 하고,
 * 지울 그림(WebP 로 옮긴 옛 파일)은 맨 끝에 지움. core 가 돌려준 것을 그대로 넘기면 되고, 없는 칸은 쓰지 않음.
 * @param {object} state 보드 한 판
 * @param {object} plan
 * @param {object|null} [plan.config=null] 통째로 쓸 설정
 * @param {object[]} [plan.tickets=[]] 통째로 쓸 티켓
 * @param {{ticket: string, comment: object}[]} [plan.comments=[]] 덧붙일 댓글
 * @param {object[]} [plan.events=[]] 덧붙일 봉투(seq 없이)
 * @param {{ticket: string, file: string, bytes: Buffer}[]} [plan.uploads=[]] images/<ticket>/<file> 에 쓸 그림
 * @param {{ticket: string, file: string}[]} [plan.removes=[]] 지울 그림
 * @returns {Promise<object[]>} 차례 번호(seq)를 붙여 기록에 덧붙인 봉투
 */
export async function commit(state, { config = null, tickets = [], comments = [], events = [], uploads = [], removes = [] }) {
  // 설정 파일에 틀린 칸이 있으면(그 칸은 기본값으로 읽은 것) 설정을 쓰지 않음: 사람이 고치기 전에 기본값으로 덮지 않게
  if (config && state.configProblems?.length) throw new OtError('invalid_field', t('config.notWritten', state.configProblems[0]), { field: 'config' });
  // 쓸 자리를 먼저 다 봄: 하나라도 링크면 아무것도 안 씀(반쯤 쓴 판이 남지 않게)
  const at = (...parts) => join(state.dir, ...parts);
  await Promise.all([
    ...(config ? [at('config.json')] : []),
    ...uploads.map(({ ticket, file }) => at('images', ticket, file)),
    ...tickets.map((ticket) => at('tickets', `${ticket.id}.md`)),
    ...comments.map(({ ticket }) => at('tickets', `${ticket}.comments.md`)),
    ...(events.length ? [at('events.jsonl')] : []),
    ...removes.map(({ ticket, file }) => at('images', ticket, file)),
  ].map((path) => insideBoard(state.dir, path)));
  // 댓글은 쓰기 전에 파일에서 다시 읽을 모양으로 만들어 둠(표시를 그 모양으로 맺고 메모리에도 그 모양으로 둠. 못 읽는 모양이면 아무것도 안 씀)
  const written = comments.map(({ ticket, comment }) => {
    const text = formatComment(comment);
    return { ticket, text, stored: parseComments(text, `tickets/${ticket}.comments.md`)[0] };
  });
  let seq = state.events.at(-1)?.seq ?? 0;
  const stamped = events.map((event) => ({ seq: ++seq, ...event }));
  if (config) {
    await writeAtomic(state.dir, join(state.dir, 'config.json'), json(config));
    state.config = config;
  }
  for (const { ticket, file, bytes } of uploads) {
    await mkdir(join(state.dir, 'images', ticket), { recursive: true });
    await writeAtomic(state.dir, join(state.dir, 'images', ticket, file), bytes);
  }
  if (tickets.length || comments.length) await mkdir(join(state.dir, 'tickets'), { recursive: true });
  for (const ticket of tickets) {
    const path = join(state.dir, 'tickets', `${ticket.id}.md`);
    const text = formatTicket(ticket);
    await writeAtomic(state.dir, path, text);
    state.known.set(path, text);
    state.tickets[ticket.id] = ticket;
  }
  // 들어온 길: 이 컴퓨터가 쓰는 댓글 · 기록마다 표시를 먼저 덧붙임(끊겨도 표시 없는 글이 이 컴퓨터의 것으로 읽히지 않고, 남는 것은 해가 없는 표시뿐).
  // 이 컴퓨터의 run/ 이 아니면 먼저 새로 시작함(claimRun)
  if (written.length || stamped.length) {
    if (!state.origin?.owned) await claimRun(state);
    const { key, memo } = state.origin;
    const marks = [
      ...written.map(({ ticket, stored }) => ({ ticket, n: stored.n, mark: commentMark(key, ticket, stored) })),
      ...stamped.map((event) => ({ seq: event.seq, mark: eventMark(key, event) })),
    ];
    await appendFile(await insideBoard(state.dir, join(state.dir, 'run', ORIGIN)), marks.map((mark) => `${JSON.stringify(mark)}\n`).join(''));
    for (const { ticket, n, mark } of marks.slice(0, written.length)) state.origin.comments.set(`${ticket}:${n}`, mark);
    for (const { seq: number, mark } of marks.slice(written.length)) state.origin.events.set(number, mark);
    for (const object of [...written.map((w) => w.stored), ...stamped]) memo.set(object, true);
  }
  for (const { ticket, text, stored } of written) {
    const path = join(state.dir, 'tickets', `${ticket}.comments.md`);
    await appendFile(path, text);
    state.known.set(path, (state.known.get(path) ?? '') + text);
    (state.comments[ticket] ??= []).push(stored);
  }
  if (stamped.length) await appendFile(join(state.dir, 'events.jsonl'), stamped.map((e) => JSON.stringify(e) + '\n').join(''));
  state.events.push(...stamped);
  for (const { ticket, file } of removes) await rm(join(state.dir, 'images', ticket, file), { force: true });
  return stamped;
}

// 그림 칸의 주소(/images/T-12/1.png)로 파일 바이트. 없거나 보통 파일이 아니면 null, 링크면 broken_file. 주소 모양은 부르는 쪽(core)이 먼저 봄
export async function readImageFile(dir, url) {
  const path = await insideBoard(dir, join(dir, ...url.split('/').filter(Boolean)));
  const stat = await lstat(path).catch(() => null);
  return stat?.isFile() ? readFile(path).catch(() => null) : null;
}

/**
 * 설정 바꾸기의 미리 묻기(core/config.js 의 changeConfig, dryRun)에서 한도를 줄이면 답에 tooLarge: 새 한도를 넘는 파일 수.
 * 점검의 파일 훑기(scanFiles)와 같은 재료, 링크는 셈하지 않음
 * @param {object} state 보드 한 판
 * @param {{answer: object}} result changeConfig 의 답
 * @returns {Promise<{answer: object}>} 미리 묻기가 아니거나 한도를 줄이지 않으면 그대로
 */
export async function withTooLarge(state, result) {
  const [was, now] = result.answer.changed.maxBytes ?? [];
  if (!result.answer.dryRun || !(now < was)) return result;
  const over = (await scanFiles(state)).filter((file) => !file.link && file.size > now).length;
  return { ...result, answer: { ...result.answer, tooLarge: over } };
}

/**
 * 점검 재료(core/doctor.js 의 checkBoard): 티켓 · 댓글 파일의 크기(메모리의 글로 셈)와 images/ 아래 파일마다 크기 · 첫머리 12바이트.
 * @returns {Promise<{path: string, size: number, head?: Buffer, link?: true}[]>} path 는 보드 폴더에서 본 '/' 경로. head 는 그림 파일에만,
 *   link 는 따라가지 않은 심볼릭 링크
 */
export async function scanFiles(state) {
  const boardPath = (path) => relativePath(state.dir, path).split(sep).join('/');
  const files = [];
  for (const [path, text] of state.known) if (text !== null) files.push({ path: boardPath(path), size: Buffer.byteLength(text) });
  // 링크는 따라가지 않고 점검이 짚게 링크라고만 적음(link). images/ 자체가 링크면 그 안은 보지 않음
  if ((await lstat(join(state.dir, 'images')).catch(() => null))?.isSymbolicLink()) return [...files, { path: 'images', size: 0, link: true }];
  const entries = await readdir(join(state.dir, 'images'), { recursive: true, withFileTypes: true }).catch(() => []);
  for (const entry of entries.filter((e) => e.isSymbolicLink())) files.push({ path: boardPath(join(entry.parentPath, entry.name)), size: 0, link: true });
  // 쓰는 중인 임시 파일(*.tmp, writeAtomic)은 뺌. 그림이 많아도 빨리 끝나게 32개씩 한꺼번에 읽음
  const images = entries.filter((e) => e.isFile() && !e.name.endsWith('.tmp')).map((e) => join(e.parentPath, e.name));
  const head = async (path) => {
    const handle = await open(path).catch(() => null);
    if (!handle) return;
    try {
      const { size } = await handle.stat();
      const { bytesRead, buffer } = await handle.read(Buffer.alloc(12), 0, 12, 0);
      files.push({ path: boardPath(path), size, head: buffer.subarray(0, bytesRead) });
    } finally {
      await handle.close();
    }
  };
  for (let i = 0; i < images.length; i += 32) await Promise.all(images.slice(i, i + 32).map(head));
  return files;
}

/**
 * 그 프로세스가 살아 있나(신호 0 으로 물음). EPERM 은 살아 있지만 다른 사용자의 것이라 살아 있음으로 셈.
 * @param {number} pid run/server.json · write.lock 에 적힌 번호
 * @returns {boolean}
 */
export const isAlive = (pid) => {
  try {
    return pid > 0 && process.kill(pid, 0);
  } catch (error) {
    return error.code === 'EPERM';
  }
};

/**
 * 쓰는 곳은 늘 하나: run/write.lock 을 배타로 만듦. 쥔 프로세스가 죽었으면 넘겨받음.
 * shortcut: 죽은 잠금을 둘이 동시에 넘겨받는 아주 짧은 틈은 막지 않음, 여러 사람이 한 보드를 동시에 쓰면 그때 막기
 * @param {string} dir 보드 폴더
 * @param {number} [waitMs=10000] 산 프로세스가 쥐고 있으면 기다리는 시간. 10초: 서버 없이 명령 여럿이 한꺼번에 써도 차례로 끝나게
 *   (명령 하나가 큰 보드를 통째로 읽는 동안 잠금을 쥠)
 * @param {boolean} [reading=false] 읽는 쪽: 잠금 자리에 이 도구의 잠금 꼴(`<pid> <표시 32자>`, 막 만드는 중의 빈 파일)이 아닌 것이 있으면
 *   (다른 프로그램의 것일 수 있음) 지우지 않고 쥐지도 않음
 * @returns {Promise<boolean>} 쥐었으면 true, 읽는 쪽이 비켜 갔으면 false. 못 쥐면 locked, 보드가 아니면(config.json 이 없음) 아무것도 건드리지 않고
 *   not_found 를 던짐. 놓는 것은 releaseLock
 */
export async function acquireLock(dir, waitMs = 10_000, reading = false) {
  if (!existsSync(join(dir, 'config.json'))) throw new OtError('not_found', t('err.board.missing', { dir }));
  // run/ 은 보드 안의 진짜 폴더여야 함(아니면 broken_file). 잠금 자리의 링크는 따라가지 않고 보통 파일이 아닌 잠금처럼 지움(받은 폴더에 들어 있던 것).
  // 잠금 글은 "pid 표시": 이 컴퓨터의 열쇠로 맺은 표시가 맞지 않는 잠금(받은 폴더에 들어 있던 것, 손으로 적은 것)은 죽은 잠금으로 봄.
  // run/ 이 없는 보드(git 으로 받은 보드, run/ 은 git 에 안 실림)는 링크 검사 뒤에 만듦. 폴더가 아닌 것이면 broken_file(loadBoard 와 같은 글)
  const run = await insideBoard(dir, join(dir, 'run'));
  await mkdir(run, { recursive: true }).catch((error) => {
    throw new OtError('broken_file', t('err.file.unreadable', { path: 'run', why: error.code ?? error.message }), { path: 'run' });
  });
  const path = join(run, 'write.lock');
  const key = await originKey(dir);
  const deadline = Date.now() + waitMs;
  for (;;) {
    try {
      await writeFile(path, `${process.pid} ${lockMark(key, process.pid)}`, { flag: 'wx' });
      return true;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const entry = await lstat(path).catch(() => null);
      if (!entry) continue;
      // 보통 파일이 아닌 잠금(링크 · 이름 붙은 파이프 · 폴더 등)은 읽지 않음(읽다가 멈추지 않게). 읽는 쪽은 이 도구의 꼴이 아닌 자리를 비켜 가고,
      // 쓰는 쪽은 그 자리만 지움
      const text = entry.isFile() ? (await readFile(path, 'utf8').catch(() => '')).trim() : null;
      if (reading && (text === null || !/^(\d+ [0-9a-f]{32})?$/.test(text))) return false;
      if (text === null) {
        await rm(path, { recursive: true, force: true });
        continue;
      }
      const [pid, mark] = text.split(' ');
      const holder = Number(pid);
      if (mark !== lockMark(key, holder) || !isAlive(holder)) {
        await rm(path, { force: true });
      } else if (Date.now() > deadline) {
        throw new OtError('locked', t('err.board.locked', { pid: holder }), { pid: holder });
      } else {
        await sleep(50);
      }
    }
  }
}

export const releaseLock = async (dir) => rm(await insideBoard(dir, join(dir, 'run', 'write.lock')), { force: true });

/**
 * 읽는 명령 · 훅 글이 보드를 읽음(loadBoard). 떠 있는 서버가 없으면(run/server.json 의 pid 가 살아 있지 않음) 쓰기와 같은 잠금을 쥐고 읽음:
 * 서버 없이 쓰는 명령이 반쯤 쓴 판을 읽지 않게. 서버가 떠 있으면 서버가 잠금을 늘 쥐고 있어 그대로 읽음.
 * 서버 표(run/server.json)는 이 컴퓨터의 run/(들어온 길의 표시가 맞음)일 때만 믿음.
 * 다른 곳이 waitMs 안에 잠금을 안 놓거나(오래 걸리는 보내기, 묵은 잠금), 잠금 자리를 쓸 수 없거나(run 이 산 링크 등), 잠금 자리에 이 도구의 꼴이
 * 아닌 것이 있으면(지우지 않음, acquireLock 의 reading) 잠금 없이 읽음(멈추지 않게)
 * @param {string} dir 보드 폴더
 * @param {(state: object) => *} [then] 잠금을 쥔 채로 할 것(점검의 파일 훑기처럼 더 읽는 것). 없으면 보드 한 판
 * @param {number} [waitMs=1500] 잠금을 기다리는 시간(훅 글은 사람이 말할 때마다라 더 짧게)
 * @returns {Promise<*>} then 의 답
 */
export async function readBoard(dir, then = (state) => state, waitMs = 1500) {
  const owned = await readOrigin(dir).then((origin) => origin.owned, () => false);
  const server = owned ? await readRun(dir, 'server', null).catch(() => null) : null;
  const held = !isAlive(server?.pid) && await acquireLock(dir, waitMs, true).catch(() => false);
  try {
    return await then(await loadBoard(dir));
  } finally {
    if (held) await releaseLock(dir);
  }
}

// 감시가 듣기 시작했는지 볼 때 tickets/ 에 잠깐 만들고 지우는 빈 폴더(남아도 git 은 빈 폴더를 안 실음). 티켓 파일 이름과 겹치지 않음
const PROBE = '.openticket-watch';

// 폴더 하나를 지켜봄: 알림의 이름마다 onName. 돌려주는 감시의 ready 는 감시가 실제로 듣기 시작하면 풀림(맥의 FSEvents 는 watch() 가 돌아온 뒤에
// 따로 켜져, 켜지기 전의 고침은 알리지 않음): poke 로 그 폴더에 이름이 probe 인 알림을 일으켜 그 알림이 오면 풂. 25ms 마다 다시, 2초 안에 안 오면
// (알림이 없는 파일 시스템), poke 가 안 되면(그 자리가 보드 밖을 가리키는 링크 등) 또는 감시를 닫으면 그냥 풂
function watchFolder(folder, onName, probe, poke) {
  let heard;
  const ready = new Promise((resolve) => (heard = resolve));
  const watcher = watch(folder, (type, name) => (name === probe ? heard() : onName(name)));
  watcher.once('close', () => heard());
  (async () => {
    for (let i = 0; i < 80 && (await poke().then(() => true, () => false)); i++) {
      if (await Promise.race([ready.then(() => true), sleep(25, false)])) break;
    }
    heard();
  })();
  return Object.assign(watcher, { ready });
}

/**
 * config.json 감시: 직접 고치면 onChange(). 보드 폴더를 보고 그 이름만 거름(편집기가 파일을 바꿔 끼워도 놓치지 않게).
 * 잇단 알림은 50ms 묶음, 그때 파일이 없으면(지우는 중) 부르지 않음.
 * 듣기 시작했는지는 run/ 의 시각만 고쳐 그 알림으로 봄: 보드 폴더 안에는 아무것도 만들거나 지우지 않음(보드 폴더가 바뀌면 리눅스에서 열쇠가 달라질 수 있음, birthOf)
 * @returns {import('node:fs').FSWatcher & {ready: Promise<void>}} 그만 볼 때 close(). ready 는 감시가 듣기 시작하면 풀림(watchFolder)
 */
export function watchConfig(dir, onChange) {
  let timer = null;
  const poke = async () => {
    const now = new Date();
    await lutimes(await insideBoard(dir, join(dir, 'run')), now, now);
  };
  return watchFolder(dir, (name) => {
    if (name !== 'config.json') return;
    clearTimeout(timer);
    timer = setTimeout(() => existsSync(join(dir, 'config.json')) && onChange(), 50);
  }, 'run', poke);
}

/**
 * tickets/ 감시: 사람이나 AI 가 파일을 직접 고치면 onChange(파일 이름). 같은 파일의 잇단 알림은 50ms 묶음.
 * 서버가 쓴 파일에도 알림이 오지만, reloadFile 이 known 과 견줘 바뀌지 않았으면 건너뜀.
 * @returns {import('node:fs').FSWatcher & {ready: Promise<void>}} 그만 볼 때 close(). ready 는 감시가 듣기 시작하면 풀림(watchFolder)
 */
export function watchTickets(dir, onChange) {
  const timers = new Map();
  // tickets/ 가 없는 보드(빈 폴더는 git 이 안 실음)면 만들고 지켜봄
  const folder = join(dir, 'tickets');
  mkdirSync(folder, { recursive: true });
  const poke = async () => {
    const probe = await insideBoard(dir, join(folder, PROBE));
    await mkdir(probe).catch(() => {});
    await rmdir(probe).catch(() => {});
  };
  return watchFolder(folder, (name) => {
    if (!name || !TICKET_FILE.test(name)) return;
    clearTimeout(timers.get(name));
    timers.set(name, setTimeout(() => onChange(name), 50));
  }, PROBE, poke);
}

/**
 * tickets/ 에 있는 파일 이름과 읽어 둔 티켓 · 댓글 파일의 이름(그사이 지운 것도). 서버가 뜰 때 감시가 듣기 전에 바뀐 것을 다시 볼 이름.
 * 이름 차례로(loadBoard 와 같이 폴더를 읽는 차례에 기대지 않게)
 * @param {object} state 보드 한 판
 * @returns {Promise<string[]>}
 */
export async function ticketFiles(state) {
  const names = await readdir(join(state.dir, 'tickets')).catch(() => []);
  return [...new Set([...names, ...[...state.known.keys()].map((path) => basename(path))])].sort();
}
