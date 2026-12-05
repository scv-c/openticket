import { LANGS, langOf, t } from '../i18n.js';
import { fail } from './errors.js';
import { makeEvent } from './events.js';
import { UNSAFE } from './forms.js';
import { isLocalEvent } from './origin.js';
import { isName } from './people.js';
import { pendingAsks } from './requests.js';
import { APPROVE_MODES, DEFAULT_NAMES as STATUS_NAMES, DEFAULT_STATUSES, approveMode, checkStatuses, firstOf, kindOf, statusOf } from './statuses.js';
import { endOrder } from './tickets.js';
import { lineText } from './text.js';

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
// 기본 칸과 번호 · 종류가 같은지(이름만 바꾼 것은 기본과 같다고 봄)
const shapeOf = (statuses) => statuses.map((s) => `${s.id}:${s.kind}`).join(' ');

// 쓰는 길(명령 config, PATCH /api/config)이 받는 칸. 묶음 안도 받는 칸만. 먼저 묻기 넷은 켜고 끄기(ask · off), 끝난 일의 확인은 셋.
// 숫자는 정수와 쓰는 길의 범위(읽을 때의 범위보다 좁음: 손으로 고친 보드의 작은 값은 그대로 읽고 뜸).
// base 는 쓰기 전에 견줄 판을 연 때의 칸 · 단계(base.statuses · base.levels 배열)
const FIELDS = ['lang', 'statuses', 'moves', 'levels', 'notices', 'wake', 'check', 'content', 'dryRun', 'base'];
const WRITE_NOTICES = { cascadeDates: ['ask', 'off'], shrinkOutside: ['ask', 'off'], rejectReason: ['ask', 'off'], evidenceForReview: ['ask', 'off'], approveDone: APPROVE_MODES };
const NUMBERS = { debounceMs: ['wake', 0, 60_000], everyEdits: ['check', 0, 1000], maxBytes: ['content', 65_536, 10_485_760] };
const GROUPS = { notices: Object.keys(WRITE_NOTICES), wake: ['debounceMs'], check: ['everyEdits'], content: ['maxBytes'], moves: null, base: ['statuses', 'levels'] };
// 판을 연 때 읽은 목록(base)이 지금 목록과 같은가: 수 · 차례와 칸마다 keys 의 값
const sameList = (base, now, keys) => base.length === now.length && base.every((item, i) => keys.every((key) => item?.[key] === now[i][key]));
// 언어를 바꿀 때 함께 바꾸는 처음 이름(번호 → 열쇠): 번호가 그 번호이고 이름이 옛 언어의 처음 이름 그대로인 것만(사람이 지은 이름은 그대로)
const FIRST_NAMES = {
  statuses: STATUS_NAMES,
  levels: { milestone: 'word.level.milestone' },
  people: { me: 'config.person.me', plan: 'config.role.plan', web: 'config.role.web', server: 'config.role.server', legal: 'config.role.legal' },
};

// 거절: invalid_field 에 자리와 까닭 이름(화면은 까닭 이름으로 제 글을 고르고, message 는 명령에 찍는 글)
const refuse = (field, reason, message, more = {}) => fail('invalid_field', message, { field, reason, ...more });

/**
 * 설정 쪽이 읽는 칸(GET /api/config, 설정 바꾸기의 답): 기본값을 채운 설정의 것. lang 은 보일 언어. config.local.json 의 것은 없음.
 * @param {object} config 보드 설정
 * @returns {{spec: number, lang: string, levels: object[], statuses: object[], notices: object, wake: object, check: object, content: object}}
 */
export const settingsOf = (config) => ({
  spec: config.spec, lang: langOf(config), levels: config.levels, statuses: config.statuses, notices: config.notices, wake: config.wake, check: config.check, content: config.content,
});

// 기록 config.changed 의 칸 → 설정 묶음(GET /api/config 의 칸 이름, 참여자는 people)
const GROUP_OF = {
  lang: 'lang', statuses: 'statuses', levels: 'levels', people: 'people', approveDone: 'notices', cascadeDates: 'notices', shrinkOutside: 'notices',
  rejectReason: 'notices', evidenceForReview: 'notices', debounceMs: 'wake', everyEdits: 'check', maxBytes: 'content',
};
/**
 * 설정 묶음마다 마지막으로 바꾼 기록(GET /api/config 의 lastChange): 그 묶음의 칸을 바꾼 마지막 config.changed 의 {by, at, seq}.
 * 이 컴퓨터의 화면 · 명령에서 받지 않은 기록(파일에 있던 것)이면 origin: 'file'. config.json 을 손으로 고친 것(file.changed)은 셈하지 않음
 * @param {object} state 보드 한 판(기록 · 들어온 길)
 * @returns {Object<string, {by: string|null, at: string, seq: number, origin?: 'file'}>} 바꾼 기록이 없는 묶음은 안 실음
 */
export function lastChanges(state) {
  const last = {};
  for (const event of state.events) {
    if (event.type !== 'config.changed' || !isObject(event.data)) continue;
    const change = { by: event.by ?? null, at: event.at, seq: event.seq, ...(!isLocalEvent(state, event) && { origin: 'file' }) };
    for (const key of Object.keys(event.data)) if (Object.hasOwn(GROUP_OF, key)) last[GROUP_OF[key]] = change;
  }
  return last;
}

// 처음 이름을 새 언어로(언어를 바꿀 때): 칸 · 단계 · 참여자마다 FIRST_NAMES 의 번호이고 이름이 옛 언어의 그 이름인 것만
function renameFirst(config, from, to) {
  const rename = (list, keys) => list.map((item) => (Object.hasOwn(keys, item.id) && item.name === t(keys[item.id], {}, from) ? { ...item, name: t(keys[item.id], {}, to) } : item));
  return { ...config, statuses: rename(config.statuses, FIRST_NAMES.statuses), levels: rename(config.levels, FIRST_NAMES.levels), people: rename(config.people, FIRST_NAMES.people) };
}

/**
 * 설정 바꾸기(openticket config, PATCH /api/config, 규격 Ⅴ-1): 언어, 상태 칸 통째로, 단계 이름, 알림(끝난 일의 확인 · 먼저 묻기 넷), 숫자 셋.
 * 보낸 칸만 바꾸고(묶음 안도), 한 번에 다 쓰거나 아무것도 안 씀. 틀린 것이 여럿이면 몸통 모양 → 모르는 칸 → 언어 → 단계 → 칸 → 알림 → 숫자 → moves 차례로 첫 까닭.
 * 빠지는 칸의 티켓은 moves 의 칸, 없으면 같은 종류의 첫 칸으로(둘 다 없으면 거절). 손으로 고쳐 원래 없던 칸의 티켓은 moves 에 있을 때만 옮김.
 * 사람의 승인(ask)에서 자동으로 바꾸면 사람 확인 칸의 일 가운데 사람의 고르기 · 답하기가 남지 않은 것은 끝냄(서버의 자동 승인, notify 면 보고에 오름).
 * 언어를 바꾸면 처음 그대로인 이름도 새 언어로. 기본과 다른 칸(번호 · 종류)을 저장하면 판 2: 판 1 의 도구는 그 보드를 읽기만 해서 모르는 칸의 카드를 흩뜨리지 않음.
 * dryRun 이면 같은 검사 · 같은 셈을 하고 쓰지 않음(config · 티켓 · 기록 없이 답만).
 * @param {object} state 보드 한 판
 * @param {object} input 몸통 {lang?, statuses?, moves?, levels?, notices?, wake?, check?, content?, dryRun?}. moves 는 {빠지는 칸: 옮길 칸}.
 *   틀리면 invalid_field 와 details {field, reason}(reason 은 bad_shape · unknown_field · lang_unknown · levels_invalid · statuses_invalid ·
 *   notice_value · review_needed · out_of_range · moves_invalid · moves_needed)
 * @param {{by: string|null, via: string, session?: string|null, at: string}} ctx 한 일의 자리
 * @returns {{config?: object, tickets: object[], events: object[], answer: object}} config 는 쓸 설정(바뀐 것이 없거나 dryRun 이면 없어서 아무것도 안 씀),
 *   answer 는 settingsOf 의 칸과 {changed, moved, done, held, dryRun?}. changed 는 바뀐 칸마다 [전, 후], moved 는 [{id, from, to, archived?}]
 */
export function changeConfig(state, input, ctx) {
  if (!isObject(input)) fail('bad_request', t('err.body.notObject'));
  for (const group of Object.keys(GROUPS)) if (input[group] !== undefined && !isObject(input[group])) refuse(group, 'bad_shape', t('err.config.shape', { field: group }));
  if (input.dryRun !== undefined && typeof input.dryRun !== 'boolean') refuse('dryRun', 'bad_shape', t('err.config.dryRun'));
  for (const key of Object.keys(input)) if (!FIELDS.includes(key)) refuse(key, 'unknown_field', t('err.field.unknown', { key: lineText(key, 20) }));
  for (const [group, keys] of Object.entries(GROUPS)) {
    for (const key of keys && input[group] ? Object.keys(input[group]) : []) {
      if (!keys.includes(key)) refuse(`${group}.${key}`, 'unknown_field', t('err.field.unknown', { key: lineText(`${group}.${key}`, 20) }));
    }
  }
  const before = state.config;
  // 판을 연 때의 칸(번호 · 이름 · 종류 · 차례) · 단계(번호 · 이름 · 차례)가 오면 지금 설정과 견줌: 그사이 다른 곳이 바꿨으면 쓰지 않음(dryRun 도)
  for (const [key, fields, reason, message] of [['statuses', ['id', 'name', 'kind'], 'columns_changed', 'err.config.columnsChanged'], ['levels', ['id', 'name'], 'levels_changed', 'err.config.levelsChanged']]) {
    const base = input.base?.[key];
    if (base === undefined) continue;
    if (!Array.isArray(base)) refuse(`base.${key}`, 'bad_shape', t('err.config.baseShape', { field: `base.${key}` }));
    if (!sameList(base, before[key], fields)) fail('conflict', t(message), { reason });
  }
  const wasLang = langOf(before);
  // 언어는 목록의 값 그대로인 글만(['ko'] 같은 배열은 글로 바뀌어 목록과 맞아 보이므로 꼴부터 봄)
  if (input.lang !== undefined && !(typeof input.lang === 'string' && Object.hasOwn(LANGS, input.lang))) {
    refuse('lang', 'lang_unknown', t('err.config.lang', { langs: Object.keys(LANGS).join(', ') }));
  }

  // 단계: 번호 · 차례 · 수는 그대로, 이름은 한 줄 1~12자로 겹치지 않게(역할 이름과 같은 셈). 안 보이는 글자 · 조절 글자 · 방향 글자 ·
  // 줄 나눔 글자(forms.js 의 UNSAFE)가 든 이름은 안 받음(그런 글자만으로 된 이름은 빈 이름이라)
  let levels = before.levels;
  if (input.levels !== undefined) {
    const list = Array.isArray(input.levels) ? input.levels : [];
    const same = list.length === before.levels.length && list.every((level, i) => isObject(level) && Object.keys(level).every((key) => key === 'id' || key === 'name')
      && level.id === before.levels[i].id && isName(level.name) && !UNSAFE.test(level.name));
    const names = same ? list.map((level) => level.name.trim()) : [];
    if (!same || new Set(names).size !== names.length) refuse('levels', 'levels_invalid', t('err.config.levels'));
    levels = before.levels.map((level, i) => ({ ...level, name: names[i] }));
  }
  // 칸 한 장의 칸 차례를 id, name, kind 로 맞추고 이름의 앞뒤 빈칸을 뺌(같은 칸을 다시 보내면 바뀐 것 없음)
  const tidy = ({ id, name, kind, ...rest }) => ({ id, name: typeof name === 'string' ? name.trim() : name, kind, ...rest });
  const statuses = input.statuses === undefined ? before.statuses : Array.isArray(input.statuses) ? input.statuses.map((s) => (isObject(s) ? tidy(s) : s)) : input.statuses;
  // 칸 이름도 쓰는 길에서는 단계 이름과 같이 UNSAFE 글자를 안 받음(읽을 때의 칸 검사는 그대로: 손으로 고친 보드가 그대로 뜨게)
  const oddName = Array.isArray(statuses) && statuses.find((s) => typeof s?.name === 'string' && UNSAFE.test(s.name));
  const statusProblem = input.statuses !== undefined && (checkStatuses(statuses) ?? (oddName ? t('config.check.statusName', { id: lineText(oddName.id, 20) }) : null));
  if (statusProblem) refuse('statuses', 'statuses_invalid', statusProblem);
  for (const [kind, value] of Object.entries(input.notices ?? {})) {
    if (!WRITE_NOTICES[kind].includes(value)) refuse(`notices.${kind}`, 'notice_value', t('config.check.notice', { kind, values: WRITE_NOTICES[kind].join(', ') }));
  }
  const notices = { ...before.notices, ...input.notices };
  if (notices.approveDone === 'ask' && !statuses.some((s) => s.kind === 'review')) refuse('notices.approveDone', 'review_needed', t('config.check.approveDone'));
  for (const [field, [group, min, max]] of Object.entries(NUMBERS)) {
    const value = input[group]?.[field];
    if (value !== undefined && !(Number.isInteger(value) && value >= min && value <= max)) {
      refuse(`${group}.${field}`, 'out_of_range', t('err.config.range', { field: `${group}.${field}`, min, max }), { min, max });
    }
  }
  const moves = input.moves ?? {};
  if (!Object.values(moves).every((to) => typeof to === 'string')) refuse('moves', 'moves_invalid', t('err.config.moves'));

  const lang = input.lang ?? wasLang;
  let config = {
    ...before, levels, statuses, notices,
    wake: { ...before.wake, ...input.wake }, check: { ...before.check, ...input.check }, content: { ...before.content, ...input.content },
  };
  if (lang !== wasLang) config = { ...renameFirst(config, wasLang, lang), lang };
  for (const [from, to] of Object.entries(moves)) if (!statusOf(config, to)) refuse('moves', 'moves_invalid', t('err.config.moveTarget', { from: lineText(from, 20), to: lineText(to, 20) }));

  const [wasMode, mode] = [approveMode(before), approveMode(config)];
  const pairs = [
    ['lang', wasLang, lang], ['statuses', before.statuses, config.statuses], ['approveDone', wasMode, mode], ['levels', before.levels, config.levels], ['people', before.people, config.people],
    ...['cascadeDates', 'shrinkOutside', 'rejectReason', 'evidenceForReview'].map((kind) => [kind, before.notices[kind], config.notices[kind]]),
    ...Object.entries(NUMBERS).map(([field, [group]]) => [field, before[group][field], config[group][field]]),
  ];
  const changed = Object.fromEntries(pairs.filter(([, was, now]) => JSON.stringify(was) !== JSON.stringify(now)).map(([key, was, now]) => [key, [was, now]]));
  const answer = (shown, extra) => ({ ...settingsOf(shown), changed, moved: [], done: [], held: [], ...extra, ...(input.dryRun && { dryRun: true }) });
  if (!Object.keys(changed).length) return { tickets: [], events: [], answer: answer(before) };
  if (shapeOf(config.statuses) !== shapeOf(DEFAULT_STATUSES)) config.spec = Math.max(before.spec ?? 1, 2);

  // 빠지는 칸의 티켓 옮기기(보관한 것도, 답에 archived). 순서는 옮겨 간 칸의 맨 아래
  const work = { ...state, config, tickets: { ...state.tickets } };
  const moved = [];
  const missing = new Set();
  for (const ticket of Object.values(state.tickets)) {
    if (statusOf(config, ticket.status)) continue;
    const was = statusOf(before, ticket.status);
    // moves 는 제 칸만 읽음(티켓 파일의 칸 이름이 constructor · __proto__ 여도 물려받은 값을 옮길 칸으로 읽지 않게)
    const to = (Object.hasOwn(moves, ticket.status) ? moves[ticket.status] : null) ?? (was ? firstOf(config, was.kind) : null);
    if (!to) {
      if (was) missing.add(ticket.status);
      continue;
    }
    work.tickets[ticket.id] = { ...ticket, status: to, order: endOrder(work, to), doneAt: kindOf(config, to) === 'done' ? ticket.doneAt ?? ctx.at : null };
    moved.push({ id: ticket.id, from: ticket.status, to, ...(ticket.archivedAt && { archived: true }) });
  }
  if (missing.size) {
    const [first] = missing;
    refuse('moves', 'moves_needed', t('err.config.noTarget', { list: [...missing].join(', '), first }), { statuses: [...missing] });
  }

  // 사람의 승인에서 자동으로: 사람 확인 칸에서 기다리던 일을 끝냄(물음이 남은 것은 머묾)
  const done = [];
  const held = [];
  if (wasMode === 'ask' && mode !== 'ask') {
    const doneStatus = firstOf(config, 'done');
    for (const ticket of Object.values(work.tickets)) {
      if (ticket.archivedAt || kindOf(config, ticket.status) !== 'review') continue;
      const waiting = pendingAsks(work, ticket);
      if (waiting.length) {
        held.push({ id: ticket.id, waiting });
        continue;
      }
      work.tickets[ticket.id] = { ...ticket, status: doneStatus, order: endOrder(work, doneStatus), doneAt: ctx.at };
      done.push(ticket.id);
    }
  }
  if (input.dryRun) return { tickets: [], events: [], answer: answer(config, { moved, done, held }) };

  // 설정 바꿈의 기록은 받는 곳 없이(보드 전체의 일이라 듣는 대화 모두가 다음에 깰 때 맥락으로 받음. 참여자 바꾸기의 기록과 같음)
  const server = { by: null, via: 'server', session: null, at: ctx.at };
  const events = [
    { at: ctx.at, type: 'config.changed', ticket: null, by: ctx.by ?? null, via: ctx.via, session: ctx.session ?? null, to: null, wake: 'none', data: changed },
    ...moved.map(({ id, from, to }) => makeEvent(state, ctx, { type: 'ticket.moved', ticket: id, data: { from, to }, roles: [state.tickets[id].owner] })),
    ...done.map((id) => makeEvent(state, server, { type: 'ticket.approved', ticket: id, data: { auto: true, approveDone: mode } })),
  ];
  const tickets = [...new Set([...moved.map((m) => m.id), ...done])].map((id) => work.tickets[id]);
  return { config, tickets, events, answer: answer(config, { moved, done, held }) };
}
