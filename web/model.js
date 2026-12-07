/* 보드 규칙(화면용 순수 함수): DOM 도 서버도 모름. 다음 화면(일정 · 담당별)도 같이 씀. 글은 언어 묶음(i18n.js 의 t)에서 */
import { t, monthDay, LANGS } from './i18n.js';

/* 상태 칸(규격 Ⅳ-1): 보드 답의 statuses 를 왼쪽부터. 칸마다 종류 하나(todo 시작 전 · doing 하는 중 · review 사람 확인 · done 끝남),
   규칙은 칸 번호나 이름이 아니라 종류를 봄. 칸이 없는 답(옛 서버)은 기본 넷: 옛 서버의 보드는 언어 칸이 없어 한국어라 이름은 한국어 묶음의 글.
   board 는 보드 답(statuses · notices 를 읽음) */
export const DEFAULT_STATUSES = [
  { id: 'todo', name: t('word.status.todo', {}, 'ko'), kind: 'todo' },
  { id: 'doing', name: t('word.status.doing', {}, 'ko'), kind: 'doing' },
  { id: 'review', name: t('word.status.review', {}, 'ko'), kind: 'review' },
  { id: 'done', name: t('word.status.done', {}, 'ko'), kind: 'done' },
];
/**
 * 상태 칸 목록(왼쪽부터).
 * @param {object|null|undefined} board 보드 답. 없거나 statuses 가 빈 답(옛 서버)이면 DEFAULT_STATUSES
 * @returns {{id: string, name: string, kind: 'todo'|'doing'|'review'|'done'}[]}
 */
export const statusesOf = board => (board?.statuses?.length ? board.statuses : DEFAULT_STATUSES);
export const statusOf = (board, id) => statusesOf(board).find(status => status.id === id) ?? null;
export const kindOf = (board, id) => statusOf(board, id)?.kind ?? null;

/* 홀로 안 보이는 글자(정규식 글자 묶음의 안쪽. 서버 src/core/forms.js 의 HIDDEN 과 같은 글, 화면은 이 하나를 씀): 서식 문자(폭 없는 · 방향을 바꾸는 ·
   꼬리표 글자), 짝 없는 대리 · 사용자 정의 글자, 글자 잇기 U+034F, 한글 채움 글자, 크메르 모음 둘, 점자 빈칸, 모양 고르개(그림 글자에 붙는 U+FE0F 는 들지 않음).
   이름 · 제목을 그릴 때 이 글자를 뺌(서버의 명령 출력 src/core/text.js 와 같음). 소스에는 글자 번호로만 적음 */
export const HIDDEN = '\\p{Cf}\\p{Cs}\\p{Co}\\u034F\\u115F\\u1160\\u17B4\\u17B5\\u2800\\u3164\\uFE00-\\uFE0E\\uFFA0\\u{E0100}-\\u{E01EF}';
const HIDDEN_ALL = new RegExp(`[${HIDDEN}]`, 'gu');
/**
 * 그릴 이름 · 제목: 안 보이는 글자를 뺀 글.
 * @param {string} text
 * @returns {string}
 */
export const plainText = text => text.replace(HIDDEN_ALL, '');

/**
 * 카드 · 줄마다 되풀이해 그리는 이름(참여자 · 칸 · 단계 이름, 카드 위의 상위 일 제목): 안 보이는 글자를 빼고 64자(코드 단위)까지.
 * 손으로 고친 보드의 아주 긴 이름이 카드 수만큼 그리는 시간을 터뜨리지 않게 앞의 256 코드 단위만 봄(그보다 길면 늘 …).
 * @param {string} name
 * @returns {string} 넘으면 앞부분 + …(64 코드 단위 안에서 자르고 대리 쌍은 가르지 않음)
 */
const NAME_SHOWN = 64;
export const shownName = name => {
  const head = plainText(name.slice(0, NAME_SHOWN * 4));
  return head.length <= NAME_SHOWN && name.length <= NAME_SHOWN * 4 ? head : `${Array.from(head.slice(0, NAME_SHOWN)).slice(0, NAME_SHOWN - 1).join('')}…`;
};

/**
 * 칸 이름: 'check' → '검수'.
 * @returns {string} 설정에 없는 칸이면 칸 번호 그대로. 64자를 넘으면 줄임
 */
export function statusName(board, id) {
  const name = statusOf(board, id)?.name;
  return typeof name === 'string' ? shownName(name) : id;
}
/**
 * 그 종류의 첫 칸(왼쪽부터): 승인은 끝남 칸으로, 반려 · 되돌리기는 첫 하는 중 칸으로.
 * @param {'todo'|'doing'|'review'|'done'} kind
 * @returns {object|null} 그 종류의 칸이 없으면 null
 */
export const firstOfKind = (board, kind) => statusesOf(board).find(status => status.kind === kind) ?? null;
/* 끝난 일의 확인 방식(notices.approveDone): ask 사람이 승인 · notify 자동으로 끝내고 보고 · off 자동으로 끝내기만. 없으면 ask */
const approveMode = board => board?.notices?.approveDone ?? 'ask';

/**
 * 표 찾기(글 표 · 그릴 함수 표)에 서버가 준 값을 열쇠로 쓸 때: 표에 직접 든 이름만. 보드 파일의 값은 자료라
 * 모든 객체가 물려받는 이름(__proto__ · constructor 등)이나 글이 아닌 값이 올 수 있음(서버 src/core/events.js 의 own 과 같은 셈)
 * @param {object} table
 * @param {*} key
 * @returns {*} 없으면 null
 */
export const ownEntry = (table, key) => (typeof key === 'string' && Object.hasOwn(table, key) ? table[key] : null);

/**
 * 단계 이름(설정의 levels): 'milestone' → '마일스톤'. 서버는 단계의 개수와 첫째 · 끝 번호만 보므로 이름이 글이 아닐 수 있음.
 * @param {object|null} board 보드 답
 * @param {string} id 단계 번호
 * @returns {string} 설정에 없거나 이름이 글이 아니면 단계 번호 그대로. 64자를 넘으면 줄임
 */
export function levelNameOf(board, id) {
  const name = board?.levels?.find(level => level?.id === id)?.name;
  return typeof name === 'string' ? shownName(name) : id;
}

/**
 * 보드의 칸: 설정의 칸마다 그 칸의 카드.
 * @param {object} board 보드 답
 * @param {object[]} cards 놓을 카드(boardCards)
 * @returns {object[]} 칸마다 {...칸, cards}. 설정에 없는 칸의 카드(파일을 손으로 고침)가 있으면 맨 끝에 "없는 칸"(id · kind 가 null)
 */
export function boardColumns(board, cards) {
  const statuses = statusesOf(board);
  const lost = cards.filter(card => !statuses.some(status => status.id === card.status));
  return [
    ...statuses.map(status => ({ ...status, cards: cards.filter(card => card.status === status.id) })),
    ...(lost.length ? [{ id: null, name: t('board.column.lost'), kind: null, cards: lost }] : []),
  ];
}

/* 머문 카드의 딱지 글: 남은 사람의 일(고르기 · 답하기)마다. 서버는 늘 choose, answer 차례로 줌 */
const HELD = { choose: 'board.held.choose', answer: 'board.held.answer', both: 'board.held.both' };
/**
 * 머문 카드의 딱지: 자동 방식(notify · off)에서 사람의 고르기 · 답하기가 남아 사람 확인 칸에 머문 카드.
 * 사람이 승인(ask)하는 보드에서는 칸이 곧 승인 기다림이라 딱지가 없음.
 * @param {object} board 보드 답(notices.approveDone 을 읽음)
 * @param {object} card 보드 답의 카드. waitingFor 는 남은 사람의 일(['choose' | 'answer'])
 * @returns {string|null} "고르기 기다림" · "답 기다림" · 둘 다면 "고르기 · 답 기다림". 머물지 않았으면 null
 */
export function heldLabel(board, card) {
  const waiting = card.waitingFor ?? [];
  const [choose, answer] = ['choose', 'answer'].map(kind => waiting.includes(kind));
  if (!(choose || answer) || kindOf(board, card.status) !== 'review' || approveMode(board) === 'ask') return null;
  return t(HELD[choose && answer ? 'both' : choose ? 'choose' : 'answer']);
}

/**
 * 담당별 구역 머리의 수: 끝남이 아닌 칸마다(설정 차례) 그 칸의 카드 수.
 * @returns {object[]} {...칸, count}. 0건인 칸은 뺌(칸이 많아도 한 줄에 들게). 이름은 구역마다 되풀이해 그리므로 statusName(64자까지)
 */
export function openCounts(board, cards) {
  return statusesOf(board)
    .filter(status => status.kind !== 'done')
    .map(status => ({ ...status, name: statusName(board, status.id), count: cards.filter(card => card.status === status.id).length }))
    .filter(status => status.count > 0);
}

/**
 * 새로 끝난 일의 최근 몇 건을 새것이 위로.
 * @param {object[]} reports GET /api/reports 의 답(오래된 것부터)
 * @param {number} [limit=20] 보일 건수
 * @returns {object[]} 새것부터
 */
export const recentReports = (reports, limit = 20) => reports.slice(-limit).reverse();

const findPerson = (people, id) => people.find(p => p.id === id) ?? null;
/**
 * 지금 그 일을 받는 역할(서버의 core/people.js 와 같은 셈): 뺀 역할이면 넘겨받은 역할로, 넘긴 데를 끝까지 따라감.
 * @param {object[]} people 보드 답의 참여자(host 맡은 역할, handover 넘겨받은 역할)
 * @param {string} id 참여자 번호
 * @returns {string} 넘겨받은 역할의 번호. 없는 번호 · 사람 · 빼지 않은 역할은 id 그대로
 */
export function activeRole(people, id) {
  let person = findPerson(people, id);
  for (const seen = new Set(); person?.handover && !seen.has(person.id); person = findPerson(people, person.handover)) seen.add(person.id);
  return person?.id ?? id;
}

/**
 * 댓글 칸의 보낼 곳(composer.js 가 그림). 받는 사람은 내게 온 물음이 있으면 물은 쪽(물은 쪽에게 단 새 댓글도 그 물음을 풂),
 * 아니면 담당 AI. 뺀 역할이면 넘겨받은 역할.
 * @param {object} p
 * @param {object|null} p.owner 담당 AI 참여자(담당이 사람이거나 없으면 null)
 * @param {{n: number, by: string, ask: string}[]} [p.questions=[]] 이 티켓에서 내게 온 열린 물음(오래된 것부터)
 * @param {'reply'|'ask'|'note'|null} [p.choice=null] 사람이 고른 것. 지금 고를 수 없는 값이면 기본으로
 * @param {number|null} [p.target=null] '답하기'로 고른 물음의 댓글 번호. 없으면 가장 최근 물음
 * @param {(id: string) => {name: string}} p.person 참여자(이름)
 * @param {object[]} [p.people=[]] 보드 답의 참여자(뺀 역할을 넘겨받은 역할로 바꾸는 데 씀)
 * @returns {{question: object|null, recipient: string|null, options: [string, string][], aim: string}}
 *   options 는 [값, 글]: 물음이 있으면 'OO에게 답', 받는 사람이 있으면 'OO에게 묻기', 늘 '알림만'. aim 은 고른 것(기본은 options 의 첫째)
 */
export function aimPlan({ owner, questions = [], choice = null, target = null, person, people = [] }) {
  const question = questions.find(q => q.n === target) ?? questions.at(-1) ?? null;
  const asked = question?.by ?? owner?.id ?? null;
  const recipient = asked && activeRole(people, asked);
  const options = [
    question && ['reply', t('comment.aim.reply', { name: person(recipient).name })],
    recipient && ['ask', t('comment.aim.ask', { name: person(recipient).name })],
    ['note', t('comment.aim.note')],
  ].filter(Boolean);
  const values = options.map(([value]) => value);
  return { question, recipient, options, aim: values.includes(choice) ? choice : values[0] };
}

/**
 * 보낼 댓글의 몸통(POST …/comments).
 * @param {object} plan aimPlan 의 답
 * @param {string} text 적은 글
 * @returns {{text: string, intent: 'ask'|'note', to: string[], replyTo?: number}}
 *   답은 물은 쪽에게 그 물음의 답글(replyTo), 묻기는 받는 사람에게 물음, 알림만은 받는 사람에게(없으면 받는 사람 없이) 알림
 */
export function commentBody(plan, text) {
  if (plan.aim === 'reply') return { text, intent: 'note', to: [plan.recipient], replyTo: plan.question.n };
  if (plan.aim === 'ask') return { text, intent: 'ask', to: [plan.recipient] };
  return { text, intent: 'note', to: plan.recipient ? [plan.recipient] : [] };
}

/* 받는 곳 한 줄의 글: 기본 방식(명령 · 주소), 미리보기 창 · 기본 대화의 대화, 받을 역할 R 의 대화, R 을 맡은 역할 H 의 대화.
   now 는 받는 대화가 듣는 중(바로), later 는 적는 중이거나 그 대화가 없음(다음에 들을 때) */
const MODE_TEXT = { llm: 'route.mode.llm', api: 'route.mode.api' };
const SESSION_TEXT = {
  preview: { now: 'route.preview.now', later: 'route.preview.later', none: 'route.preview.none' },
  default: { now: 'route.default.now', later: 'route.default.later', none: 'route.default.none' },
};
/**
 * 이 글이 닿는 곳을 한 줄로(서버의 받는 곳 정하기 routeOf, 규격 Ⅴ-3 을 보드 답으로 따라 셈).
 * 받을 역할 R = 받는 사람(to)이 AI 면 그 역할(뺀 역할은 넘겨받은 역할). R 이 있으면 위에서 먼저 맞는 것:
 * 1) R 로 깨어 있는 대화(듣는 중 · 적는 중, 가장 최근에 건 것)  2) R 을 맡은 역할 H 로 깨어 있는 대화  3) 기본 방식 llm · api
 * 4) 없음: R 몫으로 남아 R(맡겼으면 H)의 대화가 들을 때 받음. 쉬는 대화가 있으면 '지금 듣고 있지 않아요', 없으면 '대화가 아직 없어요'.
 * R 이 없으면 미리보기 창의 대화 → 기본 대화 → 기본 방식 → 첫 AI 역할을 R 로 놓고 위 차례.
 * '바로'는 받는 대화가 지금 기다리는 중(listening)일 때만, 적는 중이면 다음에 들을 때.
 * @param {object} p
 * @param {string|null} p.to 받는 사람(없으면 null). 사람이거나 없는 번호면 받을 역할이 없는 글로 셈
 * @param {object[]} [p.people=[]] 보드 답의 참여자(kind · host · handover)
 * @param {object[]} [p.listeners=[]] 보드 답의 듣는 대화({session, as, state: listening · writing · resting, since})
 * @param {(id: string) => {name: string}} p.person 참여자(이름)
 * @param {string|null} [p.preview=null] 미리보기 창이면 그 창을 연 대화 번호
 * @param {{defaultSession: string|null, defaultMode: string}|null} [p.delivery=null] 보드 답의 delivery. 없는 답(옛 서버)은 기본 대화 · 기본 방식을 건너뜀
 * @returns {string} 한 줄. AI 역할이 하나도 없으면 ''
 */
export function routeText({ to, people = [], listeners = [], person, preview = null, delivery = null }) {
  const named = id => person(id).name;
  const now = listener => listener?.state === 'listening';
  const awake = role => listeners
    .filter(listener => listener.as === role && ['listening', 'writing'].includes(listener.state))
    .sort((a, b) => timeOf(b.since) - timeOf(a.since))[0] ?? null;
  const bySession = (session, text) => {
    const mine = listeners.find(listener => listener.session === session);
    if (!mine) return t(text.none);
    return t(now(mine) ? text.now : text.later, { name: named(mine.as) });
  };
  const mode = ownEntry(MODE_TEXT, delivery?.defaultMode);
  const isAi = id => findPerson(people, id)?.kind === 'ai';
  let role = to && isAi(to) ? activeRole(people, to) : null;
  if (!role) {
    if (preview) return bySession(preview, SESSION_TEXT.preview);
    if (delivery?.defaultSession) return bySession(delivery.defaultSession, SESSION_TEXT.default);
    if (mode) return t(mode);
    role = people.find(p => p.kind === 'ai' && !p.handover)?.id;
    if (!role) return '';
  }
  const name = named(role);
  const own = awake(role);
  if (own) return t(now(own) ? 'route.own.now' : 'route.own.later', { name });
  const host = findPerson(people, role)?.host ?? null;
  const hostTalk = host && awake(host);
  if (hostTalk) return t(now(hostTalk) ? 'route.host.now' : 'route.host.later', { host: named(host), name });
  if (mode) return t(mode);
  const heard = id => listeners.some(listener => listener.as === id);
  if (host) return t(heard(host) ? 'route.host.asleep' : 'route.host.none', { host: named(host), name });
  return t(heard(role) ? 'route.own.asleep' : 'route.own.none', { name });
}

/* ── AI 연결: 맨 위 칩 · 연결 창 · 담당별의 대화 자리와 '연결하는 법' ── */

/* 깨어 있는 대화: 듣는 중 · 적는 중 */
const AWAKE = ['listening', 'writing'];
export const isAwake = listener => AWAKE.includes(listener?.state);

/**
 * 맨 위 AI 연결 칩의 상태와 글.
 * @param {object} p
 * @param {boolean} p.live 서버와 실시간 줄이 이어져 있나
 * @param {object[]} [p.listeners=[]] 보드 답의 듣는 대화
 * @param {(id: string) => {name: string}} p.person 참여자(이름)
 * @param {{defaultMode: string}|null} [p.delivery=null] 보드 답의 delivery. 없는 답(옛 서버)은 대화(session)로 셈
 * @returns {{state: 'offline'|'writing'|'listening'|'none'|'llm'|'api', text: string, role: string|null}}
 *   차례: 끊김 → 적는 AI → 듣는 역할(하나면 그 이름, 여럿이면 수) → 듣는 대화 없음(기본 방식이 명령 · 주소면 그것이 받음). role 은 적거나 듣는 역할 하나
 */
export function listenChip({ live, listeners = [], person, delivery = null }) {
  if (!live) return { state: 'offline', text: t('topbar.listen.offline'), role: null };
  const name = id => person(id).name;
  const writer = listeners.find(listener => listener.state === 'writing');
  if (writer) return { state: 'writing', text: t('topbar.listen.writing', { name: name(writer.as) }), role: writer.as };
  const roles = [...new Set(listeners.filter(listener => listener.state === 'listening').map(listener => listener.as))];
  if (roles.length === 1) return { state: 'listening', text: t('topbar.listen.one', { name: name(roles[0]) }), role: roles[0] };
  if (roles.length) return { state: 'listening', text: t('topbar.listen.many', { n: roles.length }), role: null };
  if (delivery?.defaultMode === 'llm') return { state: 'llm', text: t('topbar.listen.llm'), role: null };
  if (delivery?.defaultMode === 'api') return { state: 'api', text: t('topbar.listen.api'), role: null };
  return { state: 'none', text: t('topbar.listen.none'), role: null };
}

/* 한 역할로 든 대화 가운데 가장 깨어 있는 것: 적는 중 · 듣는 중 · 쉬는 중(가장 최근에 쉰 때, 때가 글인 것만) · 대화 없음 */
function talkOf(listeners, role) {
  const mine = listeners.filter(listener => listener.as === role);
  const now = ['writing', 'listening'].find(name => mine.some(listener => listener.state === name)) ?? (mine.length ? 'resting' : 'none');
  return { now, since: now === 'resting' ? mine.map(listener => listener.since).filter(since => typeof since === 'string' && since).sort().at(-1) : null };
}

/**
 * 대화 자리: 그 AI 역할의 대화가 지금 어떤지(담당별 구역 머리 · AI 연결 창의 역할 줄).
 * 맡긴 역할(host)은 제 대화가 깨어 있지 않으면 맡은 역할의 대화 상태.
 * @param {object} p
 * @param {string} p.role 역할 번호
 * @param {object[]} [p.people=[]] 보드 답의 참여자
 * @param {object[]} [p.listeners=[]] 보드 답의 듣는 대화
 * @param {object} [p.waiting={}] 보드 답의 waiting(역할마다 쌓인 글 수)
 * @returns {{now: 'writing'|'listening'|'resting'|'none', since: string|null, host: string|null, waiting: number, awake: boolean}}
 *   now · since 는 보이는 대화(맡겼으면 맡은 역할의 것), awake 는 그 대화가 깨어 있나(아니면 '연결하는 법'을 보임)
 */
export function seatOf({ role, people = [], listeners = [], waiting = {} }) {
  const own = talkOf(listeners, role);
  const host = AWAKE.includes(own.now) ? null : findPerson(people, role)?.host ?? null;
  const shown = host ? talkOf(listeners, host) : own;
  return { ...shown, host, waiting: countOf(waiting?.[role]), awake: AWAKE.includes(shown.now) };
}

const SEAT_TEXT = { writing: 'word.talk.writing', listening: 'word.talk.listening', resting: 'word.talk.resting', none: 'word.talk.none' };
/**
 * 대화 자리의 글: "듣는 중", "쉬는 중 · 3분 전", "대화 없음", "팀장 대화가 대신 받음". 쌓인 글은 화면이 따로 작게 붙임.
 * @param {object} seat seatOf 의 답
 * @param {(id: string) => {name: string}} person 참여자(이름)
 * @param {Date} [now=new Date()] 지금(시험에서는 고정한 시각)
 * @returns {string}
 */
export const seatText = (seat, person, now = new Date()) => (seat.host
  ? t('word.talk.hosted', { name: person(seat.host).name })
  : `${t(SEAT_TEXT[seat.now])}${seat.since ? `${t('word.sep')}${timeLabel(seat.since, now)}` : ''}`);

/* 한 줄 글에 못 넣는 글자(서버 src/core/forms.js 의 UNSAFE 와 같은 글. 화면은 이 하나를 씀: 복사 줄, 보드 설정의 하는 일 칸 roles.js):
   조절 문자(줄바꿈 포함), 줄 · 문단 나눔, 홀로 안 보이는 글자(맨 위의 HIDDEN) */
export const UNSAFE = new RegExp(`[\\p{Cc}\\p{Zl}\\p{Zp}${HIDDEN}]`, 'u');

/* 복사할 한 줄(사람이 AI 대화에 그대로 붙이는 글)에 싣는 설정의 값은 서버가 people add 로 받는 꼴만. 설정 파일을 손으로 고친 보드도 있어서.
   번호: 영어 소문자 2~16자. 이름: 한 줄 12자 안이고, 화면에 보이는 글과 복사되는 글이 같은 것(못 넣는 글자 UNSAFE 와 아직 정해지지 않은 글자,
   보통 빈칸이 아닌 빈칸, 앞뒤 빈칸, 겹친 빈칸(화면에서는 하나로 보임)이 없음). 12자는 24 코드 단위를 넘지 않아 긴 이름은 펴 보기 전에 거름 */
const ROLE_ID = /^[a-z]{2,16}$/;
const UNSEEN = /\p{Cn}|[^\S ]| {2}/u;
const isRoleId = id => typeof id === 'string' && ROLE_ID.test(id);
/* 이름 꼴: 복사 줄 말고도 화면 글 속에 끼우는 보드의 이름은 이 꼴일 때만 끼움 */
export const isPlainName = name => typeof name === 'string' && name !== '' && name.length <= 24 && name === name.trim() && [...name].length <= 12
  && !UNSAFE.test(name) && !UNSEEN.test(name);
/* 작은따옴표로 감싸 끼우는 이름(칸 · 폴더)은 받는 글자만으로 된 것만 끼움(감싼 따옴표와 이름의 글자가 섞이지 않게. 따옴표처럼 보이는 글자는
   글꼴마다 달라 막는 목록으로는 다 못 거름). 한글은 완성형 음절(가-힣), 라틴 글자는 A-Z a-z, 숫자는 0-9 만(유니코드 글자 갈래로 넓게 받지 않음).
   칸 이름은 그 글자와 한 칸 빈칸(이름 꼴 isPlainName 과 함께: 앞뒤 · 겹친 빈칸 없이 12자 안). 폴더 이름은 FOLDER_NAME */
const COLUMN_LABEL = /^[가-힣A-Za-z0-9 ]+$/;

/**
 * 새 대화에 넣을 한 줄. 조사는 이름 끝 글자의 받침으로("디자인(design)으로", "디자이너(design)로").
 * @param {string} name 역할 이름
 * @param {string} id 역할 번호
 * @returns {string} 번호 · 이름이 받는 꼴이 아니면 빈 글(그 역할의 복사 줄을 보이지 않음)
 */
export const listenLine = (name, id) => (isRoleId(id) && isPlainName(name) ? t('connect.listenLine', { name, id }) : '');

/**
 * '연결하는 법'의 대신 받기 단추(누르면 POST /api/people 의 맡기기)에 넣을 맡을 역할: 대화가 깨어 있는 다른 AI 역할.
 * 서버 규칙대로 맡을 역할은 맡긴 데가 없는 살아 있는 AI 역할이고, 다른 역할을 맡고 있는 역할은 맡길 수 없음.
 * @param {object} p
 * @param {string} p.role 연결할 역할 번호
 * @param {object[]} [p.people=[]] 보드 답의 참여자
 * @param {object[]} [p.listeners=[]] 보드 답의 듣는 대화
 * @returns {string|null} 설정 차례로 첫째. 없으면 null
 */
export function hostFor({ role, people = [], listeners = [] }) {
  if (people.some(p => p.host === role && !p.handover)) return null;
  const awake = id => listeners.some(listener => listener.as === id && isAwake(listener));
  return people.find(p => p.kind === 'ai' && !p.handover && !p.host && p.id !== role && awake(p.id))?.id ?? null;
}

/**
 * 담당별의 '연결하는 법'에 실을 것(연결 창의 '연결하는 법 ›'도 같은 셈): 새 대화에 넣을 한 줄과 대신 받게 할 역할.
 * @param {object} p
 * @param {string} p.role 역할 번호
 * @param {object[]} [p.people=[]] 보드 답의 참여자
 * @param {object[]} [p.listeners=[]] 보드 답의 듣는 대화
 * @returns {{line: string, host: string|null}} 둘 다 없으면(깨어 있는 다른 대화가 없고 번호 · 이름이 받는 꼴이 아님) 연결하는 법을 보이지 않음
 */
export const howtoOf = ({ role, people = [], listeners = [] }) => ({
  line: listenLine(findPerson(people, role)?.name, role),
  host: hostFor({ role, people, listeners }),
});

/**
 * 보드 폴더의 자리(보드 답의 place: 프로젝트 폴더 이름 · 보드 폴더 이름 · 절대 경로). 옛 서버에는 없음.
 * 글 속 폴더 자리("'my-project' 폴더에서 …")는 folderText
 * @param {object|null} board 보드 답
 * @returns {{project: string, folder: string, path: string}|null} folder 는 "my-project/openticket". 보드 폴더 이름이 없으면 null
 */
export function placeOf(board) {
  const place = board?.place;
  if (typeof place?.board !== 'string' || !place.board) return null;
  const project = typeof place.project === 'string' ? place.project : '';
  return { project, folder: project ? `${project}/${place.board}` : place.board, path: typeof place.path === 'string' ? place.path : '' };
}

/* 글 속에 끼우는 폴더 이름(작은따옴표로 감쌈): 빈칸 없이 24자까지의 라틴 글자 · 숫자 · 한글 · 점 · 밑줄 · 붙임표만(받는 글자는 칸 이름과 같은 셈,
   12자를 넘는 my-awesome-project 같은 흔한 이름이 빠지지 않게 24자) */
const FOLDER_NAME = /^[가-힣A-Za-z0-9._-]{1,24}$/;
const isFolderName = name => typeof name === 'string' && FOLDER_NAME.test(name);
/**
 * 폴더 자리가 있는 글("'my-project' 폴더에서 Claude Code를 열고 …"): 프로젝트 폴더 이름이 폴더 이름 꼴(isFolderName)이면 그 이름이 든 글
 * (작은따옴표로 감쌈), 아니면 폴더가 빠진 글(모르는 옛 서버도).
 * @param {object|null} board 보드 답
 * @param {[string, string]} keys [폴더가 빠진 글, {project} 가 든 글]의 열쇠
 * @returns {string}
 */
export const folderText = (board, [plain, named]) => {
  const project = placeOf(board)?.project;
  return isFolderName(project) ? t(named, { project }) : t(plain);
};

/* 보드에 놓을 카드: task 단계이고 보관하지 않은 것. 칸 안 순서(order)가 작을수록 위 */
export function boardCards(tickets) {
  return tickets
    .filter(ticket => ticket.level === 'task' && !ticket.archivedAt)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id, 'en', { numeric: true }));
}

/* 처음 한 번의 화면 안내(보드)의 장: [제목, 글] 열쇠(칸 장의 글은 [칸 이름 없는 글, 칸 이름이 든 글]). 가리키는 곳은 장의 key(tour.js 가 찾음) */
const TOUR = {
  columns: ['tour.columns.title', ['tour.columns.text', 'tour.columns.textColumn']],
  card: ['tour.card.title', 'tour.card.text'],
  pin: ['tour.pin.title', 'tour.pin.text'],
  turn: ['tour.turn.title', 'tour.turn.text'],
  listen: ['tour.listen.title', 'tour.listen.text'],
  people: ['tour.people.title', 'tour.people.text'],
  settings: ['tour.settings.title', 'tour.settings.text'],
  start: ['tour.start.title', 'tour.start.text'],
  guide: ['tour.guide.title', 'tour.guide.text'],
};
/* ── 새 카드 만들기(add-card.js) ── */

/**
 * 새 카드 만들기 줄이 있는 칸: 첫 시작 전 칸(서버가 새 티켓을 놓는 칸).
 * @param {object|null} board 보드 답
 * @returns {object|null}
 */
export const addColumnOf = board => firstOfKind(board, 'todo');
/**
 * 글 속에 끼울 그 칸의 이름: 설정의 이름이 이름 꼴(isPlainName)이고 받는 글자(COLUMN_LABEL)만으로 되었을 때만(글이 작은따옴표로 감싸 끼움).
 * @param {object|null} board 보드 답
 * @returns {string|null} 아니면 null
 */
export const addColumnLabel = board => {
  const name = addColumnOf(board)?.name;
  return isPlainName(name) && COLUMN_LABEL.test(name) ? name : null;
};
/**
 * 새 카드 만들기 줄을 가리키는 글(빈 보드 글의 '직접', 화면 안내의 '칸' 장): 칸 이름을 끼울 수 있으면 그 이름이 든 글(작은따옴표로 감쌈),
 * 아니면 칸 이름 없는 글.
 * @param {object|null} board 보드 답
 * @param {[string, string]} keys [칸 이름 없는 글, {column} 이 든 글]의 열쇠
 * @returns {string}
 */
export const addColumnText = (board, [plain, named]) => {
  const column = addColumnLabel(board);
  return column ? t(named, { column }) : t(plain);
};

/**
 * 담당으로 고를 사람: 나, 그다음 빼지 않은 AI 역할(설정 차례).
 * @param {object[]} [people=[]] 보드 답의 참여자
 * @returns {string[]} 번호들
 */
export const addOwners = (people = []) => ['me', ...people.filter(p => p.kind === 'ai' && !p.handover).map(p => p.id)];

/**
 * 담당 칩: 나와 AI 역할을 가르는 표시는 화면이 정한 것만 씀. 나는 고정 낱말('나')과 나의 색(설정의 이름 · 색을 쓰지 않음),
 * AI 역할은 설정의 이름과 색에 화면이 그리는 'AI' 딱지. 이름이 딱지 글 그대로인 역할(새 보드의 첫 AI)은 딱지를 겹쳐 달지 않음
 * @param {object[]} [people=[]] 보드 답의 참여자
 * @returns {{id: string, name: string, color: string, tag: boolean}[]} 나 먼저, 그다음 설정 차례
 */
export function addOwnerChips(people = []) {
  const tagText = t('board.add.aiTag');
  return addOwners(people).map(id => {
    if (id === 'me') return { id, name: t('board.add.me'), color: 'var(--brand-me)', tag: false };
    const { name, color } = personOf(id, people);
    return { id, name, color, tag: name !== tagText };
  });
}

/**
 * 맡길 때 닿는 곳 한 줄(댓글 칸과 같은 셈 routeText). 역할 이름은 끼우지 않고 늘 이름 없는 글: 고른 역할은 '고른 역할', 그 역할을 맡은 역할은
 * '다른 역할'(이름은 바로 위 담당 칩에 보임). 줄이 그 글로 시작하면 첫 글자를 대문자로(영어).
 * 줄 앞에는 늘 화면의 고정 글('AI 역할에게 맡겨요 · '): 이 줄이 AI 역할의 것임이 화면의 글로 보이게
 * @param {{to: string, people?: object[], listeners?: object[], delivery?: object|null, preview?: string|null}} p 맡길 역할과 보드 답의 값
 * @returns {string}
 */
export function addRouteText({ to, people = [], listeners = [], delivery = null, preview = null }) {
  const chosen = activeRole(people, to);
  const labels = { chosen: t('board.add.route.chosen'), other: t('board.add.route.other') };
  const person = id => ({ name: id === chosen ? labels.chosen : labels.other });
  const text = routeText({ to, people, listeners, delivery, person, preview });
  const leads = Object.values(labels).some(label => text.startsWith(label));
  return `${t('board.add.route.lead')}${t('word.sep')}${leads ? text.charAt(0).toUpperCase() + text.slice(1) : text}`;
}

/**
 * 보낼 몸통: 만들기(POST /api/tickets, 늘 task)와 AI 역할에게 맡길 때 함께 다는 물음 댓글(POST …/comments, 그 역할의 대화가 바로 깸).
 * @param {{title: string, owner: string, parent?: string|null, sprint?: string|null}} p 적은 제목(앞뒤 빈칸은 뺌), 고른 담당, 상위 일로 거르는 중이면 그 번호,
 *   든 스프린트(newCardSprint: 번호 · null. undefined 면 싣지 않음)
 * @returns {{ticket: object, ask: object|null}} ask 는 담당이 나면 null
 */
export function addCardBodies({ title, owner, parent = null, sprint }) {
  return {
    ticket: { level: 'task', title: title.trim(), owner, ...(parent && { parent }), ...(sprint !== undefined && { sprint }) },
    ask: owner === 'me' ? null : { text: t('board.add.ask'), intent: 'ask', to: [owner] },
  };
}

/**
 * 거절 줄의 글: 서버의 거절 글. 만든 뒤 맡기기(물음 댓글)가 거절됐으면 카드는 만들어졌다는 화면의 글을 앞에.
 * @param {string} reason 서버의 거절 글
 * @param {string|null} [made=null] 만든 카드 번호(만들기부터 거절됐으면 null)
 * @returns {string}
 */
export const addRefusalText = (reason, made = null) => [made && t('board.add.madeNotHanded', { id: made }), reason].filter(Boolean).join(' ');

/* '처음 해 보기' 카드의 제목들(AI 가 보드 언어로 만듦): 이 가운데 하나와 글자 그대로 같은 카드를 그 안내 카드로 알아봄.
   화면 언어와 상관없이 언어 묶음마다의 제목을 다 받음(보드 언어를 바꾼 보드, 다른 언어의 스킬이 만든 카드) */
const GUIDE_TITLES = Object.keys(LANGS).map(lang => t('tour.guide.card', {}, lang));

/**
 * 처음 한 번의 화면 안내(보드)의 장들. 판은 셋: 빈 보드(놓을 카드 없음) · 카드가 있는 보드 · 시연 보드(보드 답의 sample).
 * 빈 보드: 칸 · 내 차례 · AI 연결 · 담당별 · 보드 설정 · 시작하기(듣는 AI 가 있으면 다른 글).
 * 카드가 있는 보드: 카드와 칸 · 댓글 · 내 차례 · AI 연결 · 담당별 · 보드 설정, 끝나지 않은 '처음 해 보기' 카드가 있으면 그 카드 한 장 더.
 * 시연 보드는 앞의 여섯 장만(시연이라는 말은 띠가 함).
 * 빈 보드의 칸 장의 글은 새 카드 만들기 줄이 있는 칸을 가리킴(addColumnText)
 * @param {object} board 보드 답(tickets · statuses · listeners · sample)
 * @returns {{key: string, title: string, text: string, ticket?: string}[]} key 는 가리키는 곳, ticket 은 처음 해 보기 카드의 번호
 */
export function tourSteps(board) {
  const step = key => {
    const [title, text] = TOUR[key];
    return { key, title: t(title), text: Array.isArray(text) ? addColumnText(board, text) : t(text) };
  };
  const cards = boardCards(board?.tickets ?? []);
  if (!cards.length) {
    const start = step('start');
    if ((board?.listeners ?? []).some(isAwake)) start.text = t('tour.start.awake');
    return [...['columns', 'turn', 'listen', 'people', 'settings'].map(step), start];
  }
  const guide = board.sample !== true && cards.find(card => GUIDE_TITLES.includes(card.title) && kindOf(board, card.status) !== 'done');
  return [...['card', 'pin', 'turn', 'listen', 'people', 'settings'].map(step), ...(guide ? [{ ...step('guide'), ticket: guide.id }] : [])];
}

/* 상위 일 번호: 위로 가는 길(path)의 마지막 = 바로 위 티켓 */
export const parentIdOf = card => card.path?.at(-1) ?? card.parent ?? null;

/* ── 상태로 거르기(일정의 칩 넷 · 보드의 마감 지남): 고른 것은 주소의 ?show= 에만 둠(브라우저 저장소는 쓰지 않음) ── */

/* 일정이 받는 낱말(칩 차례). 전체(all)는 주소에 칸을 두지 않음 */
export const SHOWS = ['all', 'open', 'done', 'late'];

/**
 * 주소의 거르기: 정해 둔 낱말만 받고, 없거나 그 밖의 값(대소문자가 다른 것 포함)은 전체. 값은 화면에 찍지 않고 고르는 데만 씀.
 * @param {string} search 주소의 물음 칸(location.search)
 * @param {string[]} [shows=SHOWS] 이 화면이 받는 낱말(보드는 ['all', 'late'])
 * @returns {string} shows 가운데 하나
 */
export function showOf(search, shows = SHOWS) {
  const show = new URLSearchParams(search).get('show');
  return shows.includes(show) ? show : 'all';
}

/**
 * 거르기를 담은 주소(history.replaceState 에 줌): 전체면 show 칸을 빼고, 그 밖의 칸(session)과 # 은 그대로.
 * @param {string} href 지금 주소(location.href)
 * @param {string} show
 * @returns {string} 경로 · 물음 칸 · #
 */
export function showUrl(href, show) {
  const url = new URL(href);
  if (show === 'all') url.searchParams.delete('show');
  else url.searchParams.set('show', show);
  return `${url.pathname}${url.search}${url.hash}`;
}

/**
 * 나무 거르기(일정): 맞는 티켓과, 아래에 맞는 티켓이 있는 상위 일(맥락)만 남김. 남긴 것끼리 나무가 끊기지 않음.
 * @param {Map<string|null, object[]>} kids 상위 번호(맨 위는 null) → 하위 티켓들
 * @param {(ticket: object) => boolean} matches 고른 것에 맞나
 * @returns {Set<string>} 남길 번호들
 */
export function keepInTree(kids, matches) {
  const keep = new Set();
  const walk = parent => {
    let any = false;
    for (const ticket of kids.get(parent) ?? []) {
      if (walk(ticket.id) || matches(ticket)) {
        keep.add(ticket.id);
        any = true;
      }
    }
    return any;
  };
  walk(null);
  return keep;
}

/* ── 스프린트로 거르기(보드 · 일정 · 담당별의 고르기): 설정의 기간 목록(보드 답의 sprints)과 task 의 sprint 칸.
   고른 것은 주소의 ?sprint= 에만 둠(브라우저 저장소는 쓰지 않음). 카드의 sprint 는 보드 파일의 값이라 객체 열쇠로 쓰지 않고 견주기로만 봄 ── */

/* 주소가 받는 낱말: 스프린트 번호 밖의 둘(전체 · 스프린트 없는 일) */
export const SPRINT_WORDS = ['all', 'none'];
const SPRINT_ID = /^s[1-9]\d{0,8}$/;
const isDay = value => typeof value === 'string' && value.length === 10 && Boolean(isoDate(value));

/**
 * 보드 답의 스프린트(서버가 시작 차례로 줌): 번호가 s1 꼴, 이름이 글, 시작 · 끝이 날짜인 줄만.
 * @param {object|null} board 보드 답. sprints 칸이 없는 답(옛 서버)이나 배열이 아니면 빈 목록
 * @returns {{id: string, name: string, start: string, due: string}[]}
 */
export const sprintsOf = board => (Array.isArray(board?.sprints) ? board.sprints : [])
  .filter(sprint => typeof sprint?.id === 'string' && SPRINT_ID.test(sprint.id) && typeof sprint.name === 'string' && isDay(sprint.start) && isDay(sprint.due));

/* 주소에 고른 것: 정해 둔 낱말이나 지금 있는 스프린트 번호일 때만 그 값, 아니면 null(값은 화면에 찍지 않고 고르는 데만 씀) */
function sprintIn(search, sprints) {
  const value = new URLSearchParams(search).get('sprint');
  return SPRINT_WORDS.includes(value) || sprints.some(sprint => sprint.id === value) ? value : null;
}

/**
 * 스프린트의 때: 오늘이 들면(시작 · 끝 날도) 지금, 끝 날이 지났으면 지남, 시작 전이면 없음.
 * @param {{start: string, due: string}} sprint
 * @param {string} today 오늘 'YYYY-MM-DD'(localDate)
 * @returns {'now'|'ended'|null}
 */
export const sprintWhen = (sprint, today) => (today < sprint.start ? null : today <= sprint.due ? 'now' : 'ended');

/**
 * 고른 스프린트: 주소의 ?sprint= 가 지금 있는 번호나 정해 둔 낱말이면 그것, 아니면 오늘이 든 스프린트, 그것도 없으면 전체.
 * @param {string} search 주소의 물음 칸(location.search)
 * @param {object[]} sprints sprintsOf 의 답. 비었으면(스프린트가 없는 보드) 늘 전체
 * @param {string} today 오늘 'YYYY-MM-DD'
 * @returns {string} 스프린트 번호 · 'all' · 'none'
 */
export function sprintPick(search, sprints, today) {
  if (!sprints.length) return 'all';
  return sprintIn(search, sprints) ?? sprints.find(sprint => sprintWhen(sprint, today) === 'now')?.id ?? 'all';
}

/**
 * 고른 스프린트를 담은 주소(history.replaceState 에 줌): 전체도 칸에 둠(처음 값이 오늘의 스프린트라). 그 밖의 칸(session · show)과 # 은 그대로.
 * @param {string} href 지금 주소(location.href)
 * @param {string} pick sprintPick 의 값
 * @returns {string} 경로 · 물음 칸 · #
 */
export function sprintUrl(href, pick) {
  const url = new URL(href);
  url.searchParams.set('sprint', pick);
  return `${url.pathname}${url.search}${url.hash}`;
}

/**
 * 다른 보기로 갈 주소(맨 위 막대의 보기 바꾸기)에 고른 스프린트를 이어 붙임: 주소에 받는 값으로 고른 것이 있을 때만(고른 적 없으면 그 보기도 처음 값).
 * @param {string} url 화면 파일 주소(api.withSession 을 거친 것)
 * @param {string} search 지금 주소의 물음 칸
 * @param {object[]} sprints sprintsOf 의 답
 * @returns {string}
 */
export function withSprint(url, search, sprints) {
  const pick = sprints.length ? sprintIn(search, sprints) : null;
  return pick ? `${url}${url.includes('?') ? '&' : '?'}sprint=${encodeURIComponent(pick)}` : url;
}

/**
 * 카드가 든 스프린트: 지금 있는 스프린트의 번호, 아니면(칸이 없음 · null · 없는 번호) 'none'.
 * @param {object} card 보드 답의 카드
 * @param {object[]} sprints sprintsOf 의 답
 * @returns {string}
 */
export const sprintKeyOf = (card, sprints) => (sprints.some(sprint => sprint.id === card?.sprint) ? card.sprint : 'none');

/**
 * 고른 스프린트에 드나: 전체면 다, 아니면 그 스프린트(스프린트 없는 일이면 든 스프린트가 없는 것)의 task. 상위 일은 스프린트에 안 듦(일정은 맥락으로 보임)
 * @param {object} card 보드 답의 카드
 * @param {string} pick sprintPick 의 값
 * @param {object[]} sprints sprintsOf 의 답
 * @returns {boolean}
 */
export const inSprint = (card, pick, sprints) => pick === 'all' || (card?.level === 'task' && sprintKeyOf(card, sprints) === pick);

/**
 * 스프린트의 기간 글: '12-04 ~ 12-10'(그 언어의 월-일과 날짜 범위 글).
 * @param {{start: string, due: string}} sprint
 * @returns {string}
 */
export const sprintSpan = sprint => `${monthDay(sprint.start)}${t('word.rangeSep')}${monthDay(sprint.due)}`;

/**
 * 고르는 창의 줄: 스프린트마다(시작이 늦은 것부터) · 스프린트 없는 일 · 전체. 줄마다 task 카드 수와 그 가운데 끝남 종류가 아닌 수.
 * 카드는 한 번만 돌며 줄의 열쇠(스프린트 번호 · 'none' · 'all')마다 셈. 카드의 sprint 는 있는 번호(Set)일 때만 Map 의 열쇠로 씀(inSprint 와 같은 셈).
 * @param {object|null} board 보드 답(statuses · sprints)
 * @param {object[]} cards 보드에 놓을 카드(boardCards)
 * @param {string} today 오늘 'YYYY-MM-DD'
 * @returns {{pick: string, sprint: object|null, when: 'now'|'ended'|null, total: number, open: number}[]}
 */
export function sprintChoices(board, cards, today) {
  const sprints = sprintsOf(board);
  const ids = new Set(sprints.map(sprint => sprint.id));
  const counts = new Map();
  const add = (key, open) => {
    const count = counts.get(key) ?? { total: 0, open: 0 };
    counts.set(key, { total: count.total + 1, open: count.open + open });
  };
  for (const card of cards) {
    const open = kindOf(board, card.status) !== 'done' ? 1 : 0;
    if (card.level === 'task') add(ids.has(card.sprint) ? card.sprint : 'none', open);
    add('all', open);
  }
  const row = (pick, sprint = null) => ({ pick, sprint, when: sprint && sprintWhen(sprint, today), total: 0, open: 0, ...counts.get(pick) });
  const latest = [...sprints].sort((a, b) => (a.start < b.start ? 1 : a.start > b.start ? -1 : 0));
  return [...latest.map(sprint => row(sprint.id, sprint)), row('none'), row('all')];
}

/**
 * 새 카드(보드의 카드 만들기)가 들 스프린트: 고른 스프린트면 그 번호, 스프린트 없는 일이면 null, 전체면 싣지 않음(서버의 기본에 맡김).
 * @param {string} pick sprintPick 의 값
 * @returns {string|null|undefined}
 */
export const newCardSprint = pick => (pick === 'all' ? undefined : pick === 'none' ? null : pick);

/**
 * 지역 날짜(브라우저의 시간대).
 * @param {Date} [time=new Date()]
 * @returns {string} 'YYYY-MM-DD'
 */
export function localDate(time = new Date()) {
  const pad = n => String(n).padStart(2, '0');
  return `${time.getFullYear()}-${pad(time.getMonth() + 1)}-${pad(time.getDate())}`;
}

/* 날짜 둘의 날 수 차이. 날짜만 있는 ISO 는 UTC 자정으로 읽혀 서머타임에도 정확함 */
const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
/* 때(ISO 글)의 수: 글이 아니면 NaN(셈에 넣어도 던지지 않게) */
const timeOf = value => (typeof value === 'string' ? Date.parse(value) : NaN);

/* 서버가 준 날짜 · 때 · 수는 보드 파일에서 온 값이라 꼴이 다를 수 있음: 그 꼴이고 달력에 있는 날일 때만 그 값으로 그림
   (13월 · 2월 30일은 날짜가 아닌 값과 같이: 날 수 셈이 NaN 이 되거나 다음 달로 넘어가지 않게. 서버의 checkDate 와 같은 셈) */
const DATE_FORM = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
const onCalendar = day => { const time = Date.parse(day); return !Number.isNaN(time) && new Date(time).toISOString().startsWith(day); };
/**
 * 날짜 · 때가 그 꼴이고 그 날이 달력에 있을 때만 그대로.
 * @param {*} value 'YYYY-MM-DD' 나 ISO 때('YYYY-MM-DDTHH:MM…')
 * @returns {string|null} 맞으면 value, 아니면 null
 */
export const isoDate = value => (typeof value === 'string' && DATE_FORM.test(value) && onCalendar(value.slice(0, 10)) ? value : null);
/**
 * 수 칸(개수 · 번호)이 0 이상의 정수일 때만 그 수.
 * @param {*} value 수나 수 글. 그 밖의 값(객체 등)은 수로 바꾸지 않음
 * @returns {number} 꼴이 다르거나 없으면 0
 */
export function countOf(value) {
  const n = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
  return Number.isInteger(n) && n >= 0 ? n : 0;
}

/* 짧은 날짜: 'YYYY-MM-DD…' → 그 언어의 월-일('12-05'), 없거나 날짜 꼴이 아니면 '없음' */
export const shortDate = date => { const day = isoDate(date); return day ? monthDay(day) : t('word.none'); };

/**
 * 마감 글: "12-05 · 2일 남음", "12-03 · 오늘", "12-04 · 내일", "12-01 · 2일 지남".
 * @param {string} due 마감 'YYYY-MM-DD'
 * @param {string} today 오늘 'YYYY-MM-DD'(localDate)
 * @returns {{text: string, when: string, late: boolean}|null} when 은 남은 날 글만, late 는 마감이 지났는지. due 가 날짜 꼴이 아니면 null
 */
export function dueLabel(due, today) {
  if (!isoDate(due)) return null;
  const days = daysBetween(today, due);
  const when = days < 0 ? t('due.late', { n: -days }) : days === 0 ? t('due.today') : days === 1 ? t('due.tomorrow') : t('due.left', { n: days });
  return { text: `${monthDay(due)}${t('word.sep')}${when}`, when, late: days < 0 };
}

/**
 * 끼울 자리의 순서 값(칸 안 차례, 작을수록 위).
 * shortcut: 앞뒤 값이 같으면 가운데도 같아 자리가 안 갈림, 겹치는 값이 보이면 서버가 다시 매기게
 * @param {number|null|undefined} before 바로 위 카드의 order(맨 위에 끼우면 없음)
 * @param {number|null|undefined} after 바로 아래 카드의 order(맨 아래에 끼우면 없음)
 * @returns {number|undefined} 앞뒤의 가운데, 맨 위 · 맨 아래면 1 빼거나 더함, 빈 칸이면 undefined(서버에 맡김)
 */
export function orderBetween(before, after) {
  if (before != null && after != null) return (before + after) / 2;
  if (after != null) return after - 1;
  if (before != null) return before + 1;
  return undefined;
}

/**
 * 참여자: 이름, 동그라미 한 글자(이름 첫 글자), 색.
 * 번호는 보드 파일(듣는 대화 · 기록 · 가리키기)에서 온 값일 수 있어 글이 아닐 수 있음: 그런 번호는 이름 '?' 에 보조 글자색
 * @param {string} id 참여자 번호
 * @param {object[]} [people=[]] 보드 답의 참여자. 없는 번호면 그 번호를 이름으로 한 AI 로 셈
 * @returns {object} 참여자에 short(한 글자)와 color(colorOf: CSS 색 값, var(--brand-…) 일 수 있음)를 더한 것. name 은 64자까지(넘으면 줄임)
 */
export function personOf(id, people = []) {
  const person = people.find(p => p.id === id) ?? { id, name: typeof id === 'string' ? id : '?', kind: 'ai' };
  const name = typeof person.name === 'string' ? shownName(person.name) : '?';
  return { ...person, name, short: initialOf(name), color: colorOf(id, person.color) };
}
/* 이름 첫 글자(코드 포인트 하나): 이름 전체를 펴지 않음(아주 긴 이름도 그릴 때마다 길이만큼 일하지 않게) */
const initialOf = name => (typeof name === 'string' && name ? String.fromCodePoint(name.codePointAt(0)) : '?');

const SLOT = /^role-([1-6])$/;
const TOKEN_ID = /^[A-Za-z0-9_-]{1,64}$/;
/* 색 값은 64자까지만 봄(손으로 고친 설정의 아주 긴 값). 함수 이름 찾기는 낱말의 첫 글자에서만 시작해 길이에 비례한 시간 */
const COLOR_MAX = 64;
const COLOR_FORM = /^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|(rgba?|hsla?|hwb|lab|lch|oklab|oklch)\([^;{}()]*\))$/i;
const COLOR_FUNCTION = /^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)$/i;
const onlyColorFunctions = value => !value.includes('\\') && [...value.matchAll(/(?<![\w-])([\w-]*)\(/g)].every(([, name]) => COLOR_FUNCTION.test(name));
const isColor = value => value.length <= COLOR_MAX && onlyColorFunctions(value) && (globalThis.CSS?.supports?.('color', value) ?? COLOR_FORM.test(value));
/**
 * 참여자 색(설정의 color)을 style 에 넣을 CSS 색 값으로.
 * shortcut: 색 칸도 색 토큰도 없는 역할은 보조 글자색
 * @param {string} id 참여자 번호
 * @param {string|undefined} color 색 자리 이름(role-1 ~ role-6)이나 CSS 색 값(#RRGGBB · rgb() · 색 이름 등). 없어도 됨
 * @returns {string} 자리 이름은 var(--brand-role-N), CSS 색 값은 그대로, 색 칸이 없으면 나 · 역할 색 토큰(옛 보드의 네 역할).
 *   역할 색 토큰의 이름은 번호가 CSS 이름 꼴(영문 · 숫자 · _ · -, 64자까지)일 때만 만들고, 아니면 보조 글자색.
 *   그 밖의 알 수 없는 값(글이 아님, 64자를 넘음 포함)은 보조 글자색(이름표가 바탕 없는 글자로 남지 않게, style 칸에 다른 선언이 끼지 않게).
 *   CSS 색인지는 브라우저에게 물음(CSS.supports). 값 안의 함수는 CSS 색 함수(rgb() · color-mix() 등)만, 이스케이프(\)는 받지 않음.
 *   브라우저가 아니면(시험) #RGB · #RRGGBB 꼴과 rgb() · hsl() 같은 함수 꼴만
 */
function colorOf(id, color) {
  if (!color) {
    if (id === 'me') return 'var(--brand-me)';
    return typeof id === 'string' && TOKEN_ID.test(id) ? `var(--brand-role-${id}, var(--brand-text-muted))` : 'var(--brand-text-muted)';
  }
  if (typeof color !== 'string') return 'var(--brand-text-muted)';
  const slot = color.match(SLOT);
  if (slot) return `var(--brand-role-${slot[1]})`;
  return isColor(color) ? color : 'var(--brand-text-muted)';
}

/**
 * 댓글 시각: 방금, n분 전, 오늘은 시:분, 어제 시:분, 그 전은 월-일 시:분(24시간).
 * @param {string} at ISO 시각
 * @param {Date} [now=new Date()] 지금(시험에서는 고정한 시각)
 * @returns {string} at 이 때로 읽히지 않으면 ''
 */
export function timeLabel(at, now = new Date()) {
  const time = new Date(timeOf(at));
  if (Number.isNaN(time.getTime())) return '';
  const minutes = Math.floor((now - time) / 60000);
  if (minutes < 1) return t('time.justNow');
  if (minutes < 60) return t('time.minutesAgo', { n: minutes });
  const clock = time.toTimeString().slice(0, 5);
  const days = daysBetween(localDate(time), localDate(now));
  if (days === 0) return clock;
  if (days === 1) return t('time.yesterday', { clock });
  return t('time.dateClock', { date: monthDay(localDate(time)), clock });
}
