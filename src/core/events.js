import { t } from '../i18n.js';
import { fail } from './errors.js';
import { changesText, spanText } from './dates.js';
import { isDay, isTicketId } from './forms.js';
import { isLocalEvent } from './origin.js';
import { activeRole, firstAi, harnessOf, hostOf, receivingRoles } from './people.js';
import { idText, lineText, nameText, oneLine, sizeText } from './text.js';
import { KIND_LABELS, kindOf, statusName } from './statuses.js';

// 고친 칸의 이름(깨운 줄): 화면과 같은 낱말(word.field.*)
const FIELD_NAMES = {
  title: 'word.field.title', summary: 'word.field.summary', owner: 'word.field.owner', parent: 'word.field.parent', overview: 'word.field.overview',
  steps: 'word.field.steps', checks: 'word.field.checks', progress: 'word.field.progress', blocked: 'word.field.blocked', images: 'word.field.images',
  sprint: 'word.field.sprint',
};

// 사람이 했을 때의 깨움 등급(규격 Ⅳ-4 표). 표에 없는 종류는 안 깨움
const WAKE = {
  'ticket.created': 'debounce',
  'ticket.updated': 'debounce',
  'ticket.moved': 'debounce',
  'ticket.assigned': 'debounce',
  'ticket.reordered': 'none',
  'ticket.approved': 'now',
  'ticket.rejected': 'now',
  'ticket.rescheduled': 'debounce',
  'ticket.archived': 'debounce',
  'ticket.unarchived': 'debounce',
  'comment.added': 'now',
  'image.added': 'debounce',
  'decision.asked': 'none',
  'decision.picked': 'now',
  'file.changed': 'none',
};

// 감시를 다시 안 건 지 10분이 넘은 세션은 쉬는 중(규격 Ⅳ-5)
const RESTING_MS = 10 * 60_000;

/**
 * 듣는 대화의 지금 상태. 파일에 적힌 상태에 시간을 더해 셈(적는 중으로 10분이 넘으면 쉬는 중, 손으로 적은 앞날의 시각도 쉬는 중).
 * @param {{state: 'listening'|'writing'|'resting', since: string}} listener run/listeners.json 의 한 줄
 * @param {string} at 지금 시각(localStamp)
 * @returns {'listening'|'writing'|'resting'}
 */
export function listenerState(listener, at) {
  const age = Date.parse(at) - Date.parse(listener.since);
  const stale = listener.state === 'writing' && !(Math.abs(age) <= RESTING_MS);
  return stale ? 'resting' : listener.state;
}

/**
 * 역할의 대화 상태(명령 people · 훅 글): 그 역할로 든 대화 가운데 듣는 중 → 적는 중 → 쉬는 중 차례로 먼저 있는 것.
 * @returns {'listening'|'writing'|'resting'|'none'} 그 역할로 든 대화가 없으면 none
 */
export function talkOf(state, role, at) {
  const states = state.listeners.filter((l) => l.as === role).map((l) => listenerState(l, at));
  return ['listening', 'writing', 'resting'].find((s) => states.includes(s)) ?? 'none';
}

/**
 * 누가 했나(규격 Ⅴ-2): 화면은 me, 명령은 --as 또는 그 세션이 기다리기에 쓴 --as(쓰기로만 안 줄, mode 없음은 안 봄), 세션 번호가 없으면 me.
 * 번호를 못 믿는 명령(unknown: 꼴이 틀린 번호, 보내기 명령이 띄운 번호 없는 명령)은 번호 없이 --as 로만(me 로 치지 않음)
 * @param {object} state 보드 한 판
 * @param {{via: string, session: string|null, as?: string, unknown?: boolean}} who 머리글의 어디서 · 세션 · 참여자, 번호를 못 믿나
 * @returns {string|null} 참여자 번호. 세션 번호는 있는데(또는 못 믿는데) 참여자를 모르면 null(쓰기는 부르는 쪽이 bad_request 로 막음).
 *   보드에 없는 참여자면 bad_request 를 던짐
 */
export function actorOf(state, { via, session, as, unknown = false }) {
  const id = via !== 'cli' ? 'me' : as || state.listeners.find((l) => l.session === session && l.mode)?.as || (session || unknown ? null : 'me');
  if (id && !state.config.people.some((p) => p.id === id)) fail('bad_request', t('err.person.missing', { id }));
  return id;
}

/**
 * 대화 번호로 칠 수 있나: 빈 글이 아닌 글. llm · api 는 받는 곳의 이름이라 대화 번호가 아님(규격 Ⅴ-3).
 * @param {*} id 기본 대화 · 듣는 대화 · 미리보기 대화의 번호
 * @returns {boolean}
 */
export const isSession = (id) => typeof id === 'string' && id !== '' && id !== 'llm' && id !== 'api';

/**
 * 받는 곳(규격 Ⅴ-3): 받을 역할 R 마다 1 R 로 깨어 있는 대화(듣는 중 · 적는 중, 가장 최근에 건 것)
 * 2 R 을 맡은 역할로 깨어 있는 대화 3 기본 방식 llm · api 4 없음(R 몫으로 남김). 받을 역할이 여럿이면 첫째로 닿는 대화 하나가 받고,
 * 나머지 역할은 그 역할의 다음 듣기에 받음. 받을 역할이 없는 일만 미리보기 대화 → 기본 대화 → 기본 방식(받을 역할은 첫 AI 역할) → 첫 AI 역할을 R 로.
 * 대화 번호가 llm · api 면 그 대화는 건너뜀(isSession).
 * @param {object} state 보드 한 판(listeners, local 의 defaultSession · defaultMode 를 읽음)
 * @param {{via: string, session: string|null, at: string}} ctx 한 일의 자리. 미리보기(preview)에서 한 일만 그 대화가 받을 수 있음
 * @param {string[]} roles 받을 역할(receivingRoles 를 거친 것). 빈 배열이면 받을 역할이 없는 일
 * @returns {{to: string|null, for: string[]}} to 는 대화 번호 · 'llm' · 'api' · null(R 몫으로 남김), for 는 받을 역할들
 */
export function routeOf(state, ctx, roles) {
  const awake = (role) => state.listeners
    .filter((l) => l.as === role && isSession(l.session) && ['listening', 'writing'].includes(listenerState(l, ctx.at)))
    .sort((a, b) => Date.parse(b.since) - Date.parse(a.since))[0]?.session;
  const mode = ['llm', 'api'].includes(state.local.defaultMode) ? state.local.defaultMode : null;
  if (!roles.length) {
    if (ctx.via === 'preview' && isSession(ctx.session)) return { to: ctx.session, for: [] };
    if (isSession(state.local.defaultSession)) return { to: state.local.defaultSession, for: [] };
    const first = firstAi(state.config);
    // 기본 방식(llm · api)으로 보내는 일도 받을 역할은 첫 AI 역할(보내는 JSON 의 roles 와 이어 갈 대화의 재료)
    if (mode) return { to: mode, for: first ? [first] : [] };
    if (!first) return { to: null, for: [] };
    roles = [first];
  }
  for (const role of roles) {
    const host = hostOf(state.config, role);
    const session = awake(role) ?? (host && awake(host));
    if (session) return { to: session, for: roles };
  }
  return { to: mode, for: roles };
}

/**
 * 이벤트 봉투(규격 Ⅳ-4). seq 는 기록에 붙일 때 store 가 매김.
 * 사람이 한 일에만 for(받을 역할들)를 실음. AI · 서버 · 파일이 한 일(by 가 사람이 아님)은 늘 to: null, wake: none, for 없음.
 * 보내지 않을 일(규격 Ⅴ-3): 받는 곳이 llm · api 인데 깨움 등급이 none 이거나, config.local.json 의 deliverWake 가 now 인데 바로 깨우는 일이 아니면
 * to 를 null 로(보내지 않고 받을 역할 몫으로: 그 역할의 대화가 다음에 깰 때 맥락으로 봄). deliverWake 의 다른 값은 all(다 보냄)
 * @param {object} state 보드 한 판
 * @param {{by: string|null, via: string, session?: string|null, at: string}} ctx 한 일의 자리. 서버가 한 일은 by null · via 'server'
 * @param {object} event
 * @param {string} event.type 이벤트 종류(예: 'ticket.moved')
 * @param {string|null} [event.ticket=null] 티켓 번호
 * @param {object} [event.data={}] 종류마다의 data
 * @param {(string|null)[]} [event.roles=[]] 받을 역할의 후보(댓글은 받는 사람 가운데 AI, 없으면 담당 등). AI 만 남기고 뺀 역할은 넘겨받은 역할로
 * @returns {object} seq 없는 봉투
 */
export function makeEvent(state, ctx, { type, ticket = null, data = {}, roles = [] }) {
  const human = state.config.people.find((p) => p.id === ctx.by)?.kind === 'human';
  const base = { at: ctx.at, type, ticket, by: ctx.by ?? null, via: ctx.via, session: ctx.session ?? null };
  if (!human) return { ...base, to: null, wake: 'none', data };
  const { to, for: receivers } = routeOf(state, ctx, receivingRoles(state.config, roles));
  const wake = WAKE[type] ?? 'none';
  const held = (to === 'llm' || to === 'api') && (wake === 'none' || (state.local?.deliverWake === 'now' && wake !== 'now'));
  return { ...base, to: held ? null : to, for: receivers, wake, data };
}

// 역할 몫: 받을 역할(for)에 roles 가운데 하나가 있고 그 역할이 받은 데(received) 다음이며, 기본 방식(llm · api)으로 보내지 않은 사람의 일
const owedTo = (event, roles, received) => event.to !== 'llm' && event.to !== 'api'
  && (event.for ?? []).some((role) => roles.includes(role) && event.seq > (received[role] ?? 0));

/**
 * 세션 S 가 깰 때 찍을 이벤트(규격 Ⅴ-3 의 받기 · 깨면 찍는 것). S 가 명령으로 한 것은 뺌.
 * 읽은 번호 다음의 S 앞, S 가 받는 역할들의 몫(새로 연 대화도 받도록 읽은 번호와 상관없이 그 역할이 받은 데 다음부터),
 * 맥락으로 읽은 번호 다음의 받을 역할 칸 없는 일(AI · 서버가 한 일, 옛 기록). 다른 역할 몫으로 남은 사람의 일은 안 찍음.
 * S 앞이어도 S 가 받는 받을 역할을 다른 대화가 이미 받았으면 뺌(한 역할의 글은 한 대화가 한 번만).
 * @param {object[]} events 기록 전체(seq 차례)
 * @param {string} session 대화 번호 S
 * @param {number} afterSeq S 의 읽은 번호(이 번호 다음부터)
 * @param {object} [heard={}] 없으면 S 앞과 맥락만
 * @param {string[]} [heard.roles=[]] S 가 받는 역할들(듣는 역할 · 맡은 역할 · 넘겨진 뺀 역할, rolesHeardBy)
 * @param {Object<string, number>} [heard.received={}] 역할마다 받은 데까지의 차례 번호(run/received.json)
 * @param {(event: object) => boolean} [heard.local] 고를 기록(서버는 이 컴퓨터의 화면 · 명령에서 받은 기록만 찍고, 파일에 있던 기록은 따로 셈해 한 줄로 알림). 없으면 모두
 * @returns {object[]} 찍을 봉투(기록 차례)
 */
export function eventsFor(events, session, afterSeq, { roles = [], received = {}, local = () => true } = {}) {
  const taken = (e) => {
    const mine = (e.for ?? []).filter((role) => roles.includes(role));
    return mine.length > 0 && mine.every((role) => (received[role] ?? 0) >= e.seq);
  };
  return events.filter((e) => !(e.via === 'cli' && e.session === session) && (
    (e.seq > afterSeq && ((e.to === session && !taken(e)) || (e.to === null && !('for' in e)))) || owedTo(e, roles, received)
  ) && local(e));
}

/**
 * 쌓인 글(보드 답의 waiting): 살아 있는 AI 역할마다 아직 어느 대화도 받지 않은 그 역할 몫의 사람의 일(깨우는 것만) 수.
 * 뺀 역할 몫은 넘겨받은 역할에 셈. 이 컴퓨터의 화면 · 명령에서 받은 기록만 셈(파일에 있던 글은 fromFileOf)
 * @param {object} state 보드 한 판
 * @param {(event: object) => boolean} [counted] 셀 기록. 기본은 이 컴퓨터에서 받은 것(core/origin.js 의 isLocalEvent)
 * @returns {Object<string, number>} 역할 번호 → 건수. 빠지지 않은 AI 역할은 0 이어도 다 실음
 */
export function waitingOf(state, counted = (event) => isLocalEvent(state, event)) {
  const { config } = state;
  const received = state.received ?? {};
  const active = config.people.filter((p) => p.kind === 'ai' && !p.handover).map((p) => p.id);
  const counts = Object.fromEntries(active.map((id) => [id, 0]));
  for (const event of state.events) {
    if (event.wake === 'none') continue;
    const owners = new Set((event.for ?? []).filter((role) => owedTo(event, [role], received)).map((role) => activeRole(config, role)));
    if (owners.size && !counted(event)) continue;
    for (const owner of owners) if (owner in counts) counts[owner] += 1;
  }
  return counts;
}

// 파일에 있던 글(이 컴퓨터의 화면 · 명령에서 받지 않아 사람의 말로 전하지 않은 기록) 가운데 역할 몫으로 남은 것: 역할마다 수(보드 답 · people 의 fromFile)
export const fromFileOf = (state) => waitingOf(state, (event) => !isLocalEvent(state, event));

// 그 기록들의 차례 번호(역할이 여럿인 기록도 한 번): 훅 글의 건수
export const fileEventsOf = (state) => state.events
  .filter((e) => e.wake !== 'none' && (e.for ?? []).some((role) => owedTo(e, [role], state.received ?? {})) && !isLocalEvent(state, e)).map((e) => e.seq);

/**
 * 기다리기를 걸 때의 읽은 번호(이 번호 다음부터 찍음): --since, 지난번 읽은 번호, 처음이면 자기 앞으로 온 가장 이른 것의 앞, 없으면 지금.
 * @param {object[]} events 기록 전체
 * @param {string} session 대화 번호
 * @param {number|null|undefined} cursor 지난번 읽은 번호(run/cursors.json). 처음 듣는 대화면 없음
 * @param {number|null} since 명령의 --since. 있으면 그대로
 * @returns {number}
 */
export function startSeq(events, session, cursor, since) {
  if (since != null) return since;
  if (cursor != null) return cursor;
  const first = events.find((e) => e.to === session);
  return first ? first.seq - 1 : (events.at(-1)?.seq ?? 0);
}

// 참여자 바뀜([전, 후])을 한 토막씩: 더함 · 다시 더함 · 뺌(넘겨받는 역할) · 이름 · 맡김 · 맡김 풂 · 역할 정의 · 하는 일.
// 역할 정의는 이름 꼴(harnessOf)일 때만 그 이름을 찍고, 아니면(손으로 적은 기록 등) 바뀌었다고만. 이름은 줄에 싣는 꼴(nameText)로 12자까지
function peopleChanges([before, after]) {
  const nameOf = (id) => nameText(after.find((p) => p.id === id)?.name ?? idText(id), 12);
  return after.flatMap((p) => {
    const old = before.find((b) => b.id === p.id);
    const who = `${nameText(p.name, 12)}(${idText(p.id)})`;
    if (!old) return [t('event.person.added', { who })];
    if (!old.handover && p.handover) return [t('event.person.removed', { who, to: nameOf(p.handover) })];
    return [
      old.handover && !p.handover && t('event.person.restored', { who }),
      old.name !== p.name && t('event.person.renamed', { old: nameText(old.name, 12), who }),
      (old.host ?? null) !== (p.host ?? null) && (p.host ? t('event.person.hosted', { who, host: nameOf(p.host) }) : t('event.person.unhosted', { who })),
      (old.harness ?? null) !== (p.harness ?? null) && (!p.harness ? t('event.person.harnessCleared', { who })
        : harnessOf(p.harness) ? t('event.person.harnessSet', { who, name: harnessOf(p.harness) }) : t('event.person.harnessChanged', { who })),
      (old.about ?? null) !== (p.about ?? null) && (p.about ? t('event.person.aboutSet', { who }) : t('event.person.aboutCleared', { who })),
    ].filter(Boolean);
  });
}

// 같은 값을 다시 저장한 역할 정의 · 하는 일(config.changed 의 data.kept): "하는 일 다시 저장 디자인(design)"
const NOTE_KEYS = { about: 'event.keptAbout', harness: 'event.keptHarness' };
function keptText(d) {
  if (!d.kept || !Object.hasOwn(NOTE_KEYS, d.kept.field)) return [];
  const person = (Array.isArray(d.people[1]) ? d.people[1] : []).find((p) => p?.id === d.kept.id);
  return [t(NOTE_KEYS[d.kept.field], { who: `${nameText(person?.name ?? idText(d.kept.id), 12)}(${idText(d.kept.id)})` })];
}

// 스프린트 바뀜([전, 후])을 바뀐 스프린트마다 한 토막: 바뀐 뒤 목록의 차례로 더함 · 고침(바뀐 뒤의 이름과 기간), 끝에 뺌.
// 기록의 값은 줄에 싣는 꼴로(이름은 12자 nameText, 번호는 번호 꼴, 날짜는 날짜 꼴일 때만 월-일. 아니면 -)
function sprintChanges([before, after]) {
  const list = (side) => (Array.isArray(side) ? side.filter((s) => s && typeof s === 'object') : []);
  const [was, now] = [list(before), list(after)];
  const who = (s) => `${nameText(s.name ?? '', 12)}(${idText(s.id)})`;
  const day = (date) => (isDay(date) ? date.slice(5) : '-');
  const span = (s) => `${day(s.start)} ~ ${day(s.due)}`;
  return [
    ...now.flatMap((s) => {
      const old = was.find((o) => o.id === s.id);
      if (old && ['name', 'start', 'due'].every((key) => old[key] === s[key])) return [];
      return [t(old ? 'event.sprint.changed' : 'event.sprint.added', { who: who(s), span: span(s) })];
    }),
    ...was.filter((o) => !now.some((s) => s.id === o.id)).map((o) => t('event.sprint.removed', { who: who(o) })),
  ];
}

// 설정 바꿈(config.changed 의 data, 바꾼 답의 changed)의 토막: 언어 · 단계 이름(바뀐 단계만) · 먼저 묻기 넷 · 깨우기 지연 · 자동 점검 · 한도 · 스프린트.
// 깨운 줄과 명령 config · sprint 의 바꾼 줄이 같이 씀. 기록의 값은 줄에 싣는 꼴로(이름은 12자 nameText, 그 밖의 값은 20자 lineText)
const valueText = (value) => lineText(String(value), 20);
const twoValues = (pair, show = valueText) => pair.map(show).join(' → ');
export const langChange = (d) => (Array.isArray(d.lang) ? [t('event.config.lang', { langs: twoValues(d.lang) })] : []);
export function settingChanges(d) {
  const levels = ([before, after]) => after.filter((level) => before.some((old) => old.id === level.id && old.name !== level.name))
    .map((level) => `${nameText(before.find((old) => old.id === level.id).name, 12)} → ${nameText(level.name, 12)}`).join(', ');
  return [
    Array.isArray(d.levels) && t('event.config.levels', { changes: levels(d.levels) }),
    ...['cascadeDates', 'shrinkOutside', 'rejectReason', 'evidenceForReview'].map((kind) => Array.isArray(d[kind]) && t('event.config.notice', { kind, values: twoValues(d[kind]) })),
    Array.isArray(d.debounceMs) && t('event.config.debounce', { values: twoValues(d.debounceMs, (ms) => `${valueText(ms)}ms`) }),
    Array.isArray(d.everyEdits) && t('event.config.everyEdits', { values: twoValues(d.everyEdits) }),
    Array.isArray(d.maxBytes) && t('event.config.maxBytes', { values: twoValues(d.maxBytes, (n) => (Number.isInteger(n) ? sizeText(n) : valueText(n))) }),
    Array.isArray(d.sprints) && t('event.config.sprints', { changes: sprintChanges(d.sprints).join(', ') }),
  ].filter(Boolean);
}

// 기록 한 줄의 앞 다섯 토막(규격 Ⅴ-3). 기록 파일의 값을 그대로 찍지 않음(손으로 적은 기록이 머리를 지어내지 못하게):
// 차례 번호는 1 이상의 정수, 종류는 아는 이름, 티켓은 번호 꼴, 누가는 번호 꼴, 어디서는 정해진 다섯 낱말일 때만 그 값이고 아니면 '-'
const TYPES = [...Object.keys(WAKE), 'config.changed', 'delivery.failed', 'board.checked'];
const VIAS = ['preview', 'browser', 'cli', 'file', 'server'];
const head = (event) => {
  const seq = Number.isSafeInteger(event?.seq) && event.seq > 0 ? event.seq : '-';
  const type = TYPES.includes(event?.type) ? event.type : '-';
  const via = VIAS.includes(event?.via) ? event.via : '-';
  return `openticket #${seq} ${type} ${isTicketId(event?.ticket) ? event.ticket : '-'} ${idText(event?.by)}@${via}`;
};
// 기록 한 줄의 모양이 틀려(손으로 적은 줄 등) 글로 못 옮길 때의 맨 줄: 다섯 토막 + 고정된 글
const plainLine = (event) => `${head(event)} :: ${t('event.unreadable')}`;

/**
 * 기다리는 명령이 찍는 한 줄(규격 Ⅴ-3): 다섯 토막 + " :: " + 사람이 읽는 글. 모양이 틀려 글로 못 옮기는 기록도 맨 줄 하나로(던지지 않음)
 * @param {object} event seq 가 붙은 봉투
 * @param {{config: {people: object[], statuses?: object[]}, tickets: object}} state 이름과 제목을 찾을 재료. 보드 한 판,
 *   또는 서버의 보드 답으로 만든 이 두 칸만(명령 events). 칸 이름 · 참여자 이름은 지금 설정의 것
 * @returns {string} 줄바꿈 없는 한 줄
 */
export function eventLine(event, state) {
  try {
    return fullLine(event, state);
  } catch {
    return plainLine(event);
  }
}

// 기록 한 줄의 글(eventLine). 모양이 틀린 기록에서는 던질 수 있음. 모르는 번호는 번호 꼴이 아니면 -.
// 지금 설정 · 티켓 파일에서 가져오는 이름 · 칸 이름(12자) · 제목(40자)과 기록에 옮겨 적힌 만든 티켓의 제목 · 그림 이름 · 고른 선택지 이름(40자)은 줄에 싣는 꼴(nameText):
// 그 글로 사람의 말 꼴을 지어내지 못하게. 티켓 제목은 어느 줄에서나 큰따옴표로 묶음(어디까지가 제목인지), 모르는 종류의 줄도
function fullLine(event, state) {
  const name = (id) => nameText(state.config.people.find((p) => p.id === id)?.name ?? (id == null ? t('word.none') : idText(id)), 12);
  const title = nameText(state.tickets[event.ticket]?.title ?? event.ticket, 40);
  const d = event.data ?? {};
  // 칸 이름은 지금 설정의 것. 승인 · 반려의 두 칸은 칸 이름 대신 이 도구의 종류 낱말("승인:" · "반려:" 뒤에 보드의 글이 오지 않게):
  // 기록에 실린 칸의 종류(지금 설정에 없는 칸은 -), 칸이 실리기 전의 옛 기록은 사람 확인 → 하는 중(반려)
  const column = (id) => nameText(statusName(state.config, id), 12);
  const kindWord = (id, kind) => {
    const found = id === undefined ? kind : kindOf(state.config, id);
    return Object.hasOwn(KIND_LABELS, found ?? '') ? t(KIND_LABELS[found]) : '-';
  };
  // 댓글: 말한 사람은 data.by(옮겨 적은 답), 없으면 한 사람. 옮겨 적은 답은 꼬리에 옮겨 적은 참여자.
  // 끝 괄호는 영어 열쇠 ask · note 로 시작(AI 는 이 낱말로 물음과 알림을 가름, 뒤의 글은 읽는 글. 어느 언어의 글이든 이 낱말로 시작: test/i18n.test.js)
  const said = () => {
    const to = d.to?.length ? ` → ${d.to.map(name).join(', ')}` : '';
    const tail = d.writtenBy ? t(d.intent === 'ask' ? 'event.said.askWritten' : 'event.said.noteWritten', { writer: name(d.writtenBy) })
      : t(d.intent === 'ask' ? 'event.said.ask' : 'event.said.note');
    return `${name(d.by ?? event.by)}${to}: "${d.text}" (${tail})`;
  };
  // 함께 바뀐 날짜: "함께 늘어남: T-10, T-1 마감 12-10 → 12-11"(규격 Ⅴ-3 의 예)
  const along = () => {
    const grown = (d.changes ?? []).filter((c) => c.from === null || (c.field === 'due' ? c.to > c.from : c.to < c.from));
    const shrunk = (d.changes ?? []).filter((c) => !grown.includes(c));
    return [['event.along.grown', grown], ['event.along.shrunk', shrunk]].filter(([, list]) => list.length)
      .map(([key, list]) => `. ${t(key, { list: changesText(list).join(', ') })}`).join('');
  };
  // 종류 · 칸 이름은 표에 직접 든 것만 찾음(기록 파일의 이름이 물려받는 이름이어도 그 이름 그대로)
  const own = (table, key) => (Object.hasOwn(table, key) ? table[key] : null);
  const field = (f) => (own(FIELD_NAMES, f) ? t(FIELD_NAMES[f]) : f);
  const texts = {
    'ticket.created': () => `${t(d.parent ? 'event.createdUnder' : 'event.created', { level: d.level, title: nameText(d.title, 40), parent: d.parent })}${along()}`,
    'ticket.updated': () => `${t('event.updated', { title, fields: (d.fields ?? []).map(field).join(' · ') })}${along()}`,
    'ticket.rescheduled': () => `${t('event.rescheduled', { title, spans: ['start', 'due'].filter((f) => d[f]).map((f) => spanText(f, d[f][0], d[f][1])).join(', ') })}${along()}`,
    'ticket.archived': () => t('event.archived', { title }),
    'ticket.unarchived': () => t('event.unarchived', { title }),
    'image.added': () => t('event.imageAdded', { title, n: d.n, name: nameText(d.name, 40) }),
    'decision.asked': () => t('event.decisionAsked', { title, ask: d.ask, keys: (d.keys ?? []).join(' · ') }),
    'decision.picked': () => t('event.decisionPicked', { title, key: d.key, name: nameText(d.name, 40) }),
    'ticket.moved': () => t('event.moved', { title, from: column(d.from), to: column(d.to) }),
    'ticket.assigned': () => t('event.assigned', { title, from: name(d.from), to: name(d.to) }),
    'ticket.reordered': () => t('event.reordered', { title }),
    'ticket.approved': () => t('event.approved', { title, from: kindWord(undefined, 'review'), to: kindWord(undefined, 'done') }),
    'ticket.rejected': () => t(d.reason ? 'event.rejectedWhy' : 'event.rejected', {
      title, from: kindWord(d.from, 'review'), to: kindWord(d.to, 'doing'), reason: d.reason,
    }),
    'config.changed': () => t('event.configChanged', {
      changes: [
        ...langChange(d),
        d.approveDone && t('event.config.approveDone', { modes: d.approveDone.join(' → ') }),
        d.statuses && t('event.config.statuses', { columns: d.statuses.map((list) => list.map((s) => nameText(s.name, 12)).join(' · ')).join(' → ') }),
        d.people && t('event.config.people', { changes: [...peopleChanges(d.people), ...keptText(d)].join(', ') }),
        ...settingChanges(d),
      ].filter(Boolean).join(', '),
    }),
  };
  // 보드 점검: 문제 수와 읽는 길만(문제의 자리 · 글은 doctor 와 보드 답에서 봄). 0건은 앞서 알린 문제가 다 풀렸다는 알림. 수가 아니면 맨 줄
  const checked = () => {
    if (!Number.isSafeInteger(d.count) || d.count < 0) throw new TypeError('count');
    return t(d.count ? 'event.checked' : 'event.checkedClear', { n: d.count });
  };
  const text = event.type === 'comment.added' ? said()
    : event.type === 'ticket.approved' && d.auto ? t('event.autoDone', { title })
    : event.type === 'file.changed' ? `${t('event.fileChanged', { path: d.path })}${along()}`
    : event.type === 'delivery.failed' ? t('event.deliveryFailed', { seq: d.seq, to: d.to, message: d.message })
    : event.type === 'board.checked' ? checked()
    : `${name(event.by)}: ${own(texts, event.type)?.() ?? `"${title}"`}`;
  return oneLine(`${head(event)} :: ${text}`);
}
