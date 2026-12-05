/* 역할 다루기(보드 설정 쪽 · 담당별의 대신 받기): 화면용 순수 함수(DOM 도 서버도 모름).
   번호 · 이름 미리 검사는 서버(src/core/people.js 의 changePeople)와 같은 규칙 · 같은 차례라 시험이 같은 표로 두 쪽을 봄.
   맡을 수 있는 역할 · 빼기에서 넘어갈 것도 서버의 셈을 따름. 이 일의 화면 글은 언어 묶음(i18n/<언어>.js 의 settings.*)에 */
import { activeRole, kindOf, isAwake, UNSAFE, ownEntry, plainText } from './model.js';
import { t } from './i18n.js';

/* 번호: 영어 소문자 2~16자, 못 쓰는 낱말 여덟(규격 Ⅰ의 5). 이름: 빈 글이 아닌 한 줄, 앞뒤 빈칸을 빼고 12자 안(글자 수는 코드 포인트) */
const ID_FORM = /^[a-z]{2,16}$/;
export const RESERVED_IDS = ['me', 'todo', 'doing', 'review', 'done', 'llm', 'api', 'all'];
export const NAME_MAX = 12;

/* 살아 있는(빼지 않은) AI 역할, 설정 차례 */
const aiRoles = people => people.filter(p => p.kind === 'ai' && !p.handover);
const byNumber = (a, b) => a.localeCompare(b, 'en', { numeric: true });

/**
 * 이름의 글자 수: 앞뒤 빈칸을 뺀 코드 포인트 수(서버와 같음).
 * @param {*} name
 * @returns {number}
 */
export const nameLength = name => [...String(name ?? '').trim()].length;

/**
 * 새 역할 번호 검사(더하기).
 * @param {*} id 적은 번호
 * @param {object[]} [people=[]] 보드 답의 참여자
 * @returns {'id_format'|'id_reserved'|'id_taken'|null} 서버의 까닭 이름. 빈 칸도 id_format(화면은 빈 칸이면 글 없이 단추만 막음)
 */
export function idProblem(id, people = []) {
  if (typeof id !== 'string' || !ID_FORM.test(id)) return 'id_format';
  if (RESERVED_IDS.includes(id)) return 'id_reserved';
  if (people.some(p => p.id === id && !p.handover)) return 'id_taken';
  return null;
}

/**
 * 이름 검사(더하기 · 이름 바꾸기).
 * @param {*} name 적은 이름
 * @returns {'name_format'|null} 빈 글, 여러 줄 · 못 넣는 글자(UNSAFE), 12자를 넘음
 */
export const nameProblem = name => (typeof name === 'string' && name.trim() !== '' && !UNSAFE.test(name) && nameLength(name) <= NAME_MAX ? null : 'name_format');

/**
 * 이름의 안 보이는 글자(화면만 봄, 역할 · 칸 · 단계 이름이 같이 씀): 안 보이는 글자(model.js 의 plainText 가 빼는 글자)를 빼고 남는 글이 없으면 빈 이름,
 * 못 넣는 글자(UNSAFE: 안 보이는 · 방향 · 조절 글자)가 섞여 있으면 막음(빈 딱지나 겉과 다른 이름이 보드에 들지 않게)
 * @param {*} name 적은 이름
 * @returns {'empty'|'unsafe'|null}
 */
export function unseenIssue(name) {
  const raw = String(name ?? '');
  if (!plainText(raw).trim()) return 'empty';
  return UNSAFE.test(raw) ? 'unsafe' : null;
}

/**
 * 역할 이름 칸의 미리 검사(더하기 · 이름 바꾸기): 안 보이는 글자(unseenIssue, 칸 · 단계 이름과 같은 셈) 다음 서버와 같은 규칙(nameProblem).
 * 못 넣는 글자가 섞인 이름은 서버도 name_format 으로 거절하지만, 화면은 그 앞에서 칸 · 단계 이름과 같은 글(name_unsafe)로 막음
 * @param {*} name 적은 이름
 * @returns {'name_empty'|'name_unsafe'|'name_format'|null} name_empty 는 빈 칸 · 안 보이는 글자뿐: 화면은 글 없이 막음
 */
export function nameCheck(name) {
  const unseen = unseenIssue(name);
  if (unseen === 'empty') return 'name_empty';
  if (unseen === 'unsafe') return 'name_unsafe';
  return nameProblem(name);
}

/* 역할 정의(harness): 받을 때 앞뒤 빈칸과 맨 앞의 @agent- 나, / 나 @ 하나를 뺀 이름. 영어 소문자 · 숫자를 '-' 로 이은 이름, 플러그인 스킬이면 '플러그인:이름'(':' 하나까지), 64자 안.
   하는 일(about): 앞뒤 빈칸을 뺀 한 줄 1~60자(코드 포인트). 못 넣는 글자는 model.js 의 UNSAFE(복사 줄과 같은 목록 하나).
   둘 다 서버(src/core/people.js 의 harnessOf · aboutOf, 정규식 UNSAFE)와 같은 규칙. 칸이 비면(빈칸뿐이면) 없는 값(null): 더하기에서는 안 보내고, 고치기에서는 지움 */
const HARNESS_FORM = /^[a-z0-9]+(-[a-z0-9]+)*(:[a-z0-9]+(-[a-z0-9]+)*)?$/;
export const HARNESS_MAX = 64;
export const ABOUT_MAX = 60;

/**
 * 칸에 적은 글: 빈칸뿐이면 없는 값.
 * @param {*} raw
 * @returns {string|null}
 */
export const fieldValue = raw => (typeof raw === 'string' && raw.trim() ? raw : null);

/**
 * 받을 역할 정의 이름: 앞뒤 빈칸과 맨 앞의 @agent- 나, / 나 @ 하나를 뺌("/researcher-agent" · "@agent-researcher-agent" → "researcher-agent"). 대문자는 고치지 않음(검사에서 거절).
 * @param {string|null} value
 * @returns {string|null} 없는 값이면 null
 */
export const harnessName = value => (typeof value === 'string' ? value.trim().replace(/^(@agent-|[/@])/, '') : null);

/**
 * 역할 정의 검사.
 * @param {string|null} value 칸의 값(fieldValue). null 이면 없는 값이라 맞음
 * @returns {'harness_format'|null}
 */
export function harnessProblem(value) {
  if (value == null) return null;
  const name = harnessName(value);
  return name !== null && name.length <= HARNESS_MAX && HARNESS_FORM.test(name) ? null : 'harness_format';
}

/**
 * 하는 일 검사.
 * @param {string|null} value 칸의 값(fieldValue). null 이면 없는 값이라 맞음
 * @returns {'about_format'|null}
 */
export function aboutProblem(value) {
  if (value == null) return null;
  const text = typeof value === 'string' ? value.trim() : '';
  return text !== '' && [...text].length <= ABOUT_MAX && !UNSAFE.test(text) ? null : 'about_format';
}

/**
 * 더하기 몸통의 첫 까닭(서버와 같은 차례: 번호 · 이름 · 역할 정의 · 하는 일).
 * @param {{id: *, name: *, harness?: string|null, about?: string|null, people?: object[]}} input
 * @returns {string|null}
 */
export const addProblem = ({ id, name, harness = null, about = null, people = [] }) => idProblem(id, people) ?? nameProblem(name) ?? harnessProblem(harness) ?? aboutProblem(about);

/**
 * 같은 번호의 뺀 역할: 더하면 되살아남(지난 댓글과 기록이 이어짐).
 * @returns {object|null} 그 참여자 줄
 */
export const revivedRole = (id, people = []) => people.find(p => p.id === id && p.kind === 'ai' && p.handover) ?? null;

/**
 * 이름 첫 글자가 같은 다른 AI 역할(동그라미 한 글자로는 둘이 안 갈라짐). 서버가 더한 답에 싣는 sameInitial 과 같은 셈.
 * @param {{role: string, people?: object[]}} p
 * @returns {string[]} 그 역할들의 번호(설정 차례)
 */
export function sameInitialOf({ role, people = [] }) {
  const initial = text => Array.from(String(text ?? ''))[0];
  const self = people.find(p => p.id === role);
  return self ? aiRoles(people).filter(p => p.id !== role && initial(p.name) === initial(self.name)).map(p => p.id) : [];
}

/**
 * 숙련도 층: 살아 있는 AI 역할이 하나면 1(AI 하나), 둘 이상이면 2(역할을 나눔, 어떻게 받나 · 빼기 · 더 알아보기가 보임).
 * @param {object[]} people
 * @returns {1|2}
 */
export const layerOf = (people = []) => (aiRoles(people).length > 1 ? 2 : 1);

/**
 * 어떻게 받나: 이 역할의 글을 대신 받을 수 있는 역할(서버의 맡기기 규칙). 빼지 않은 다른 AI 역할 가운데 자기도 맡겨지지 않은 것, 설정 차례.
 * 이 역할이 다른 역할을 대신 받고 있으면 맡길 수 없어 choices 는 빔.
 * @param {{role: string, people?: object[]}} p
 * @returns {{choices: string[], hosted: string[]}} hosted 는 이 역할이 대신 받고 있는 역할들
 */
export function hostChoices({ role, people = [] }) {
  const hosted = aiRoles(people).filter(p => p.host === role).map(p => p.id);
  const choices = hosted.length ? [] : aiRoles(people).filter(p => p.id !== role && !p.host).map(p => p.id);
  return { choices, hosted };
}

/**
 * 더한 뒤 '다음 걸음'의 대신 받기: 맡을 수 있는 역할 가운데 대화가 깨어 있는 첫 역할, 없으면 첫 역할(그 대화가 열리면 받음).
 * @param {{role: string, people?: object[], listeners?: object[]}} p
 * @returns {{host: string, awake: boolean}|null} 맡을 역할이 없으면 null
 */
export function suggestHost({ role, people = [], listeners = [] }) {
  const { choices } = hostChoices({ role, people });
  const awake = choices.find(id => listeners.some(listener => listener.as === id && isAwake(listener)));
  return choices.length ? { host: awake ?? choices[0], awake: Boolean(awake) } : null;
}

/**
 * 빼기를 막는 까닭(서버와 같은 차례): 마지막 AI 역할, 다른 역할을 대신 받고 있음.
 * @param {{role: string, people?: object[]}} p
 * @returns {'last_ai'|'hosting'|null}
 */
export function removeProblem({ role, people = [] }) {
  if (!aiRoles(people).some(p => p.id !== role)) return 'last_ai';
  if (aiRoles(people).some(p => p.host === role)) return 'hosting';
  return null;
}

/**
 * 빼기에서 넘어갈 것(확인 창의 글). 카드는 그 역할이 맡은 끝나지 않은 티켓(보드 답이라 보관한 것은 없음):
 * 서버가 담당을 옮기는 것에 더해, 앞서 이 역할로 넘겨진 뺀 역할의 티켓도(넘김을 따라 함께 감). 담당별 구역에 보이는 것과 같은 셈.
 * @param {object} p
 * @param {object} p.board 보드 답(people · tickets · statuses · listeners)
 * @param {string} p.role 뺄 역할
 * @param {object[]} [p.requests=[]] GET /api/requests?to=<역할>&state=waiting 의 답
 * @returns {{cards: string[], asks: number, listening: boolean, targets: string[]}}
 *   cards 는 번호 차례, asks 는 그 역할 앞의 열린 물음 수, listening 은 그 역할로 깨어 있는 대화가 있나, targets 는 넘겨받을 수 있는 역할(설정 차례, 맨 앞이 기본)
 */
export function handoverOf({ board, role, requests = [] }) {
  const people = board?.people ?? [];
  const cards = (board?.tickets ?? [])
    .filter(ticket => !ticket.archivedAt && ticket.owner && activeRole(people, ticket.owner) === role && kindOf(board, ticket.status) !== 'done')
    .map(ticket => ticket.id).sort(byNumber);
  const asks = requests.filter(request => request.kind === 'answer' && request.state === 'waiting' && request.to?.includes(role)).length;
  const listening = (board?.listeners ?? []).some(listener => listener.as === role && isAwake(listener));
  const targets = aiRoles(people).filter(p => p.id !== role).map(p => p.id);
  return { cards, asks, listening, targets };
}

/* ── 화면 글(빼기 확인 창 · 오류): 글은 언어 묶음(settings.*), 이름을 끼우면 받침에 맞춰 조사를 고름 ── */

const SHOWN_CARDS = 6;  // 확인 창에 번호를 늘어놓는 카드 수(넘으면 …)

/**
 * 빼기 확인 창의 넘어갈 것 한 줄: 맡은 열린 카드와 그 역할 앞 물음이 있는지에 따라 글이 넷.
 * @param {{name: string, cards?: string[], asks?: number}} p 역할 이름, 넘어갈 카드 번호(handoverOf 의 cards), 열린 물음 수
 * @returns {string}
 */
export function removeWhat({ name, cards = [], asks = 0 }) {
  const ids = cards.length > SHOWN_CARDS ? `${cards.slice(0, SHOWN_CARDS).join(t('word.listSep'))} …` : cards.join(t('word.listSep'));
  const values = { name, n: cards.length, ids, asks };
  if (cards.length && asks) return t('settings.remove.what.both', values);
  if (cards.length) return t('settings.remove.what.cards', values);
  if (asks) return t('settings.remove.what.asks', values);
  return t('settings.remove.what.none');
}

/* 까닭 이름(서버의 details.reason · 미리 검사) → 화면 글. 서버의 글에는 명령 꼴이 섞여 화면에 그대로 보이지 않음.
   그사이 다른 곳에서 바뀐 경우(없는 · 뺀 역할, 맡을 · 넘겨받을 역할이 이제 안 됨)는 한 글로.
   목록(대신 받는 역할 이름들)은 이어 끼우고, 조사는 그 끝 이름에 맞춤 */
const CHANGED = () => t('settings.problem.changed');
const tooLong = (max, count) => t('settings.problem.tooLong', { max, n: count });
const PROBLEM = {
  id_format: () => t('settings.problem.idFormat'),
  id_reserved: ({ id }) => t('settings.problem.idReserved', { id }),
  id_taken: ({ id }) => t('settings.problem.idTaken', { id }),
  name_format: ({ count = 0 }) => (count > NAME_MAX ? tooLong(NAME_MAX, count) : t('settings.problem.maxChars', { max: NAME_MAX })),
  // 화면만 보는 까닭(nameCheck): 칸 · 단계 이름과 같은 글
  name_unsafe: () => t('settings.problem.aboutUnsafe'),
  // 역할 정의: 꼴은 맞는데 길기만 하면 글자 수, 그 밖은 이름 꼴. 하는 일: 길면 글자 수, 아니면 못 넣는 글자
  harness_format: ({ harness }) => {
    const name = harnessName(harness) ?? '';
    return name.length > HARNESS_MAX && HARNESS_FORM.test(name) ? tooLong(HARNESS_MAX, name.length) : t('settings.problem.harnessFormat');
  },
  about_format: ({ about }) => {
    const count = [...String(about ?? '').trim()].length;
    return count > ABOUT_MAX ? tooLong(ABOUT_MAX, count) : t('settings.problem.aboutUnsafe');
  },
  hosting: ({ name, hosted = [], action }) => t(action === 'remove' ? 'settings.problem.hosting.remove' : 'settings.problem.hosting', { name, hosted: hosted.join(t('word.listSep')) }),
  last_ai: () => t('settings.problem.lastAi'),
  handover_missing: () => t('settings.problem.handoverMissing'),
  people_invalid: () => t('settings.problem.peopleInvalid'),
  id_unknown: CHANGED,
  id_removed: CHANGED,
  host_invalid: CHANGED,
  handover_invalid: CHANGED,
};

/**
 * 까닭 이름의 화면 글.
 * @param {string} reason 까닭 이름(규격 Ⅴ-1 의 details.reason)
 * @param {object} [values={}] 끼울 값: id(번호), name(역할 이름), count(이름 글자 수), hosted(대신 받는 역할 이름들), action('host' · 'remove'),
 *   harness · about(칸에 적은 역할 정의 · 하는 일)
 * @returns {string} 모르는 까닭이면(표에 직접 든 이름이 아니면) ''
 */
export const problemText = (reason, values = {}) => ownEntry(PROBLEM, reason)?.(values) ?? '';

/**
 * 서버가 거절한 것을 화면 글로: 까닭 이름이 있으면 그 글, 서버에 닿지 않으면 끊김 글, 그 밖(까닭 이름이 없는 오류)은 서버의 글.
 * @param {{code?: string, details?: {reason?: string}, message?: string}} error api.js 가 던진 오류
 * @param {object} [values={}] problemText 와 같음
 * @returns {string}
 */
export function refusalText(error, values = {}) {
  if (error?.code === 'offline') return t('settings.offline');
  return problemText(error?.details?.reason, values) || error?.message || String(error);
}
