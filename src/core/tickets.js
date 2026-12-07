import { t } from '../i18n.js';
import { fail } from './errors.js';
import { makeEvent } from './events.js';
import { checkConfirm, checkDate, planDates, requireConfirm } from './dates.js';
import { isDay, isTicketId, isWord } from './forms.js';
import { checkPeople } from './people.js';
import { addressedTo, pendingAsks } from './requests.js';
import { checkSprint, sprintOn, sprintProblem } from './sprints.js';
import { APPROVE_MODES, approveMode, checkStatuses, findStatus, firstOf, kindOf } from './statuses.js';
import { lineText } from './text.js';

// 티켓 규칙(규격 Ⅳ-2, Ⅵ). 모두 (지금 보드, 요청, ctx{by, via, session, at}) → { 바뀔 티켓, 댓글, 이벤트 }.
// 지금 보드(state)는 store/board.js 의 loadBoard 가 읽은 한 판이고, 여기서는 고치지 않음: 돌려준 것을 store 의 commit 이 씀.
// ctx 는 한 일의 자리: by 참여자(서버가 한 일은 null), via preview · browser · cli · file · server, session 대화 번호, at 시각(localStamp)
// SPEC: 이 도구가 읽고 쓰는 판(규격 Ⅶ). 판 1 보드도 그대로 읽고 씀. 기본과 다른 칸을 저장한 보드가 판 2
export const SPEC = 2;
const EDITABLE = ['title', 'summary', 'owner', 'parent', 'start', 'due', 'overview', 'steps', 'checks', 'progress', 'blocked', 'sprint'];
const CREATABLE = ['level', 'title', 'parent', 'owner', 'start', 'due', 'sprint'];

// 단계 설정 검사: 4~7개, 단계마다 한 낱말 번호와 글 이름, 첫째 milestone, 끝 task. 틀리면 까닭 한 줄
export function checkLevels(levels) {
  const list = Array.isArray(levels) ? levels : [];
  if (list.length < 4 || list.length > 7) return t('config.check.levelCount', { n: list.length });
  if (!list.every((level) => isWord(level?.id) && typeof level.name === 'string' && level.name.trim())) return t('config.check.levelShape');
  if (list[0].id !== 'milestone' || list.at(-1).id !== 'task') return t('config.check.levelEnds');
  return null;
}

// 알림 종류마다 받는 값(규격 Ⅵ-2). 반려 이유는 ask · off 둘만
export const NOTICE_VALUES = {
  cascadeDates: ['ask', 'notify', 'off'], shrinkOutside: ['ask', 'notify', 'off'], rejectReason: ['ask', 'off'], evidenceForReview: ['ask', 'notify', 'off'],
  approveDone: APPROVE_MODES,
};
const between = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;

/**
 * 설정 칸마다의 검사(규격 Ⅳ-1), 칸 이름 → (기본값을 채운 설정) → 틀리면 까닭 한 줄, 맞으면 null. 차례가 곧 검사 차례(확인 방식은 상태 칸 뒤).
 * 파일을 읽을 때(store/board.js 의 readConfigFile)는 틀린 칸만 기본값으로 읽고, checkConfig 는 처음 걸린 까닭을 돌려줌.
 * 값의 크기: 손을 멈춘 뒤 깨우는 시간 0~60000ms, 자동 점검 0~1000000건마다(0 은 끔), 내용 하나의 한도 1B~64MB.
 * 스프린트는 칸이 없거나 null 이면 스프린트 없음(core/sprints.js 의 sprintProblem)
 */
export const CONFIG_CHECKS = {
  spec: (config) => (between(config.spec, 1, 1000) ? null : t('config.check.spec')),
  levels: (config) => checkLevels(config.levels),
  statuses: (config) => checkStatuses(config.statuses),
  people: (config) => checkPeople(config.people),
  notices: (config) => {
    const notices = config.notices ?? {};
    const odd = Object.entries(NOTICE_VALUES).find(([kind, values]) => !values.includes(notices[kind]));
    if (odd) return t('config.check.notice', { kind: odd[0], values: odd[1].join(', ') });
    return notices.approveDone === 'ask' && !firstOf(config, 'review') ? t('config.check.approveDone') : null;
  },
  check: (config) => (between(config.check?.everyEdits, 0, 1_000_000) ? null : t('config.check.everyEdits')),
  content: (config) => (between(config.content?.maxBytes, 1, 64 * 1024 * 1024) ? null : t('config.check.maxBytes')),
  wake: (config) => (between(config.wake?.debounceMs, 0, 60_000) ? null : t('config.check.debounce')),
  sprints: (config) => (config.sprints == null ? null : sprintProblem(config.sprints)?.message ?? null),
};

/**
 * 보드 설정 검사(설정을 쓰기 전, 점검): CONFIG_CHECKS 를 차례로 보아 처음 걸린 까닭.
 * @param {object} config 기본값을 채운 설정(store/board.js 의 readConfig)
 * @returns {string|null} 틀리면 앞에서부터 처음 걸린 까닭 한 줄, 맞으면 null
 */
export function checkConfig(config) {
  for (const check of Object.values(CONFIG_CHECKS)) {
    const problem = check(config);
    if (problem) return problem;
  }
  return null;
}

/**
 * 단계 차례 검사: 마일스톤은 상위 없음, task 아래 금지, task 는 어느 단계 아래나, 나머지는 바로 아래 단계만.
 * 상위는 tickets 에 직접 든 번호만(물려받는 이름이나 번호가 아닌 값은 없는 상위).
 * @param {object} state 보드 한 판
 * @param {string} level 달 티켓의 단계
 * @param {string|null} parentId 상위 번호. null 이면 볼 것 없음
 * @returns {void} 틀리면 invalid_field(없는 상위) · leaf_level · level_not_allowed 를 던짐
 */
export function checkParent(state, level, parentId) {
  if (parentId == null) return;
  // 까닭에 되돌려 보이는 값은 한 줄로 펴서 20자까지(점검 줄에도 실림)
  const parent = isTicketId(parentId) && Object.hasOwn(state.tickets, parentId) ? state.tickets[parentId]
    : fail('invalid_field', t('err.parent.missing', { id: lineText(parentId, 20) }), { field: 'parent' });
  if (parent.level === 'task') fail('leaf_level', t('err.parent.leaf'), { parent: parentId });
  const ids = state.config.levels.map((l) => l.id);
  if (level !== 'task' && ids.indexOf(level) !== ids.indexOf(parent.level) + 1) {
    fail('level_not_allowed', t('err.parent.level', { level: lineText(level, 20), parent: lineText(parent.level, 20) }), { level, parent: parentId });
  }
}

/**
 * 쓰기 전에 꺼냄: 파일이 깨진 티켓은 고쳐 쓰지 않음(사람이 고친 것을 덮지 않으려고).
 * @returns {object} 티켓. 깨졌으면 broken_file, 없으면 not_found 를 던짐
 */
export function ticketToWrite(state, id) {
  if (state.broken[id]) fail('broken_file', t('err.ticket.broken', { path: state.broken[id].path }), state.broken[id]);
  return state.tickets[id] ?? fail('not_found', t('err.ticket.missing', { id }));
}

// 새 번호 = 파일과 기록에 나온 가장 큰 수 + 1. 마일스톤 M 과 나머지 T 를 따로 셈
export function nextId(state, level) {
  const prefix = level === 'milestone' ? 'M-' : 'T-';
  const used = [...Object.keys(state.tickets), ...Object.keys(state.broken), ...state.events.map((e) => e.ticket)];
  let max = 0;
  for (const id of used) if (id?.startsWith(prefix)) max = Math.max(max, Number(id.slice(2)) || 0);
  return prefix + (max + 1);
}

// 칸의 맨 아래 순서
export function endOrder(state, status) {
  return Math.max(0, ...Object.values(state.tickets).filter((t) => t.status === status).map((t) => t.order ?? 0)) + 1;
}

export const isLine = (value) => typeof value === 'string' && value.trim() !== '' && !value.includes('\n');
export const isPerson = (state, id) => state.config.people.some((p) => p.id === id);
const isHuman = (state, id) => state.config.people.some((p) => p.id === id && p.kind === 'human');
const isText = (value) => value === null || typeof value === 'string';

/**
 * 칸 값이 틀림(invalid_field, details.field). 돌아오지 않아서 `값 ?? bad(…)` 꼴로도 씀.
 * @returns {never}
 */
export function bad(field, message) {
  fail('invalid_field', message, { field });
}

// 고칠 칸마다 값 검사와 다듬기. 틀리면 invalid_field
const FIELDS = {
  title: (state, ticket, value) => (isLine(value) ? value.trim() : bad('title', t('err.field.title'))),
  summary: (state, ticket, value) => (value === null || isLine(value) ? value?.trim() ?? null : bad('summary', t('err.field.summary'))),
  owner: (state, ticket, value) => (value === null || isPerson(state, value) ? value : bad('owner', t('err.person.missing', { id: value }))),
  parent: (state, ticket, value) => (checkParent(state, ticket.level, value), value),
  start: (state, ticket, value) => checkDate('start', value),
  due: (state, ticket, value) => checkDate('due', value),
  progress: (state, ticket, value) => (isText(value) ? value?.trim() || null : bad('progress', t('err.field.progress'))),
  blocked: (state, ticket, value) => (isText(value) ? value?.trim() || null : bad('blocked', t('err.field.blocked'))),
  overview: (state, ticket, value) => {
    if (value === null) return null;
    if (!value || typeof value !== 'object' || Array.isArray(value) || !Object.entries(value).every(([key, text]) => /^\w+$/.test(key) && isLine(text))) {
      bad('overview', t('err.field.overview'));
    }
    return Object.fromEntries(Object.entries(value).map(([key, text]) => [key, text.trim()]));
  },
  steps: (state, ticket, value, at) => {
    if (!Array.isArray(value) || !value.every((s) => s && isLine(s.text) && typeof s.done === 'boolean')) {
      bad('steps', t('err.field.steps'));
    }
    if (!value.every((s) => (s.doneAt == null || isDay(s.doneAt)) && (s.waitsForDecision == null || typeof s.waitsForDecision === 'boolean'))) {
      bad('steps', t('err.field.stepsForm'));
    }
    // 받는 칸은 규격 Ⅳ-2 의 넷(text · done · doneAt · waitsForDecision)뿐. 끝난 줄은 끝난 날을 채우고, 되돌린 줄은 비움
    return value.map(({ text, done, doneAt, waitsForDecision }) => ({
      text: text.trim(), done, ...(waitsForDecision != null && { waitsForDecision }), ...(done && { doneAt: doneAt ?? at.slice(0, 10) }),
    }));
  },
  checks: (state, ticket, value) => {
    const numbers = (images) => images === undefined || (Array.isArray(images) && images.every((n) => Number.isInteger(n) && n > 0));
    if (!Array.isArray(value) || !value.every((c) => c && isLine(c.text) && typeof c.verified === 'boolean' && numbers(c.images))) {
      bad('checks', t('err.field.checks'));
    }
    return value.map((check) => ({ ...check, text: check.text.trim(), images: check.images ?? [] }));
  },
  sprint: (state, ticket, value) => checkSprint(state, ticket.level, value),
};

/**
 * 들어온 칸 이름 검사: 모르는 칸은 invalid_field. confirm 은 늘 받음.
 * @param {object} input 몸통. JSON 객체가 아니면 bad_request
 * @param {string[]} allowed 받는 칸 이름
 * @returns {string[]} 몸통의 confirm(checkConfirm 을 거친 것, 없으면 [])
 */
export function checkKeys(input, allowed) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('bad_request', t('err.body.notObject'));
  for (const key of Object.keys(input)) if (!allowed.includes(key) && key !== 'confirm') bad(key, t('err.field.unknown', { key }));
  return checkConfirm(input.confirm);
}

/**
 * 쓰기 몸통의 글 값은 하나하나 보드의 한도(content.maxBytes) 안: 글 하나가 파일 하나의 한도를 넘지 않게.
 * 객체 · 배열은 깊이와 상관없이 안까지 봄(그림 바이트는 건너뜀).
 * @param {*} body 요청 몸통(JSON), 또는 그림 바이트가 든 것
 * @param {number} maxBytes 보드의 한도(바이트)
 * @returns {void} 넘는 글이 있으면 too_large 를 던짐
 */
export function checkTextSize(body, maxBytes) {
  const values = [body];
  for (const value of values) {
    const bytes = typeof value === 'string' ? Buffer.byteLength(value) : 0;
    if (bytes > maxBytes) fail('too_large', t('err.text.tooLarge', { bytes, maxBytes }), { bytes, maxBytes });
    if (value && typeof value === 'object' && !ArrayBuffer.isView(value)) for (const inner of Object.values(value)) values.push(inner);
  }
}

/**
 * 만들기. 번호는 nextId, 상태는 첫 시작 전 칸, 순서는 그 칸의 맨 아래. 하위로 만들면 상위의 날짜가 따라 늘 수 있음.
 * 스프린트: sprint 칸이 없으면 task 는 오늘(ctx.at 의 날짜)이 든 스프린트(화면 · 명령 new 의 기본이 여기 하나), null 이면 스프린트 없는 일.
 * 티켓의 날짜로는 고르지 않음. 스프린트가 없으면 칸도 없음(파일에서 읽은 티켓과 같게)
 * @param {object} state 보드 한 판
 * @param {{level: string, title: string, parent?: string|null, owner?: string|null, start?: string|null, due?: string|null, sprint?: string|null, confirm?: string[]}} input 몸통
 * @param {object} ctx 한 일의 자리
 * @returns {{ticket: object, tickets: object[], events: object[], changes: object[]}} tickets 는 쓸 것(새 티켓 + 날짜가 함께 바뀐 상위)
 */
export function createTicket(state, input, ctx) {
  const confirm = checkKeys(input, CREATABLE);
  const { level, title, parent = null, owner = null, start = null, due = null } = input;
  if (!state.config.levels.some((l) => l.id === level)) bad('level', t('err.level.missing', { level }));
  if (!isLine(title)) bad('title', t('err.field.title'));
  if (owner !== null && !isPerson(state, owner)) bad('owner', t('err.person.missing', { id: owner }));
  checkParent(state, level, parent);
  const sprint = input.sprint !== undefined ? checkSprint(state, level, input.sprint)
    : level === 'task' ? sprintOn(state.config, ctx.at.slice(0, 10))?.id ?? null : null;
  const id = nextId(state, level);
  // 새 티켓은 첫 시작 전 칸으로
  const status = firstOf(state.config, 'todo');
  const ticket = {
    id, level, title: title.trim(), status, owner, parent, order: endOrder(state, status),
    start: checkDate('start', start), due: checkDate('due', due), ...(sprint && { sprint }), createdAt: ctx.at, createdBy: ctx.by, doneAt: null, archivedAt: null,
    summary: null, summaryBy: null, summaryAt: null,
    overview: null, steps: [], progress: null, blocked: null, checks: [], decision: null, images: [],
  };
  // 하위를 만들어도 같은 날짜 셈(상위가 늘어날 수 있음)
  const dates = planDates(state.tickets, ticket);
  requireConfirm(state, ctx, dates.kinds, confirm, dates.changes);
  const data = { level, title: ticket.title, parent, ...(dates.changes.length && { changes: dates.changes }) };
  const event = makeEvent(state, ctx, { type: 'ticket.created', ticket: id, data, roles: [owner] });
  return { ticket, tickets: [ticket, ...dates.tickets], events: [event], changes: dates.changes };
}

/**
 * 칸 고치기. 날짜는 ticket.rescheduled, 담당은 ticket.assigned, 보관은 ticket.archived · unarchived, 나머지 칸은 ticket.updated.
 * 배열 칸은 통째로 바꿈. 날짜나 상위가 바뀌면 날짜 셈을 돌리고, 알림 설정이 ask 인 확인이 빠졌으면 needs_confirm.
 * @param {object} state 보드 한 판
 * @param {string} id 티켓 번호
 * @param {object} patch 바꿀 칸(EDITABLE) + archived?(true 면 보관, false 면 꺼냄) · dryRun? · confirm?. 값이 같은 칸은 바뀐 것으로 안 셈
 * @param {object} ctx 한 일의 자리
 * @returns {{ticket: object, tickets: object[], events: object[], changes: object[]}} ticket 은 고친 뒤의 판.
 *   dryRun 이면 확인 검사까지만 하고 tickets · events 가 빔. 바뀐 것이 없어도 tickets · events 가 빔
 */
export function updateTicket(state, id, patch, ctx) {
  const confirm = checkKeys(patch, [...EDITABLE, 'archived', 'dryRun']);
  if ('dryRun' in patch && typeof patch.dryRun !== 'boolean') bad('dryRun', t('err.field.dryRun'));
  if ('archived' in patch && typeof patch.archived !== 'boolean') bad('archived', t('err.field.archived'));
  const ticket = ticketToWrite(state, id);
  const changed = {};
  for (const field of EDITABLE) {
    if (!(field in patch)) continue;
    const value = FIELDS[field](state, ticket, patch[field], ctx.at);
    // 스프린트는 칸이 없는 티켓(파일에 안 적힘)과 null 이 같음: 없는 것을 빼도 바뀐 것 없음
    const was = field === 'sprint' ? ticket.sprint ?? null : ticket[field];
    if (JSON.stringify(value) !== JSON.stringify(was)) changed[field] = value;
  }
  const wasArchived = ticket.archivedAt ?? null;
  const archivedAt = 'archived' in patch ? (patch.archived ? wasArchived ?? ctx.at : null) : wasArchived;
  const updated = {
    ...ticket, ...changed, archivedAt,
    ...('summary' in changed && { summaryBy: ctx.by, summaryAt: ctx.at }),
  };
  const rescheduled = 'start' in changed || 'due' in changed;
  const dates = rescheduled || 'parent' in changed ? planDates(state.tickets, updated) : { tickets: [], changes: [], kinds: [] };
  requireConfirm(state, ctx, dates.kinds, confirm, dates.changes);

  const events = [];
  // 받을 역할: 담당. 담당 바꿈은 새 담당과 옛 담당
  const event = (type, data, roles = [updated.owner]) => events.push(makeEvent(state, ctx, { type, ticket: id, data, roles }));
  const fields = Object.keys(changed).filter((field) => !['owner', 'start', 'due'].includes(field));
  if (fields.length) event('ticket.updated', { fields, ...(!rescheduled && dates.changes.length && { changes: dates.changes }) });
  if (rescheduled) {
    const span = Object.fromEntries(['start', 'due'].filter((f) => f in changed).map((f) => [f, [ticket[f], changed[f]]]));
    event('ticket.rescheduled', { ...span, changes: dates.changes });
  }
  if ('owner' in changed) event('ticket.assigned', { from: ticket.owner, to: updated.owner }, [updated.owner, ticket.owner]);
  if (archivedAt !== wasArchived) event(archivedAt ? 'ticket.archived' : 'ticket.unarchived', {});
  if (patch.dryRun) return { ticket: updated, tickets: [], events: [], changes: dates.changes };
  return { ticket: updated, tickets: events.length ? [updated, ...dates.tickets] : [], events, changes: dates.changes };
}

/**
 * 상태 옮기기(규격 Ⅵ-2 · Ⅵ-3): 규칙은 칸의 종류를 봄. 상태는 칸 번호나 종류 이름(그 종류의 첫 칸).
 * 사람 확인 → 끝남은 승인, 사람 확인 → 하는 중은 반려(notices.rejectReason 이 off 가 아니면 이유 필수),
 * 끝남 → 하는 중을 이유와 함께 옮기면 되돌리기(반려와 같은 기록). 반려 기록에는 나온 칸과 옮겨 간 칸을 실음(첫째가 아닌 하는 중 칸도 그 이름으로 읽게).
 * 사람 확인 칸으로 가면 근거 검사(evidenceForReview).
 * AI 가 사람 확인이나 끝남으로 올리면 근거 검사를 거쳐 확인 방식(notices.approveDone)대로: ask 는 사람 확인 칸에서 승인을 기다림,
 * notify · off 는 사람의 고르기 · 답하기가 남았으면 사람 확인 칸(없으면 하는 중 칸)에 머물고(held), 아니면 끝남 칸으로 옮기고
 * 서버의 자동 승인(ticket.approved, data.auto, by null)을 남김(auto). 사람 확인에 머문 일을 AI 가 끝남으로 옮길 때도 같은 셈.
 * @param {object} state 보드 한 판
 * @param {string} id 티켓 번호
 * @param {{status: string, order?: number|null, reason?: string|null, confirm?: string[]}} input 몸통. order 는 요청한 칸에 놓일 때만 씀
 * @param {object} ctx 한 일의 자리
 * @returns {{ticket: object, tickets: object[], events: object[], auto?: true, held?: {id: string, kind: string}[]}}
 *   ticket 은 옮긴 뒤의 판(머물러 칸이 그대로면 옮기기 전 판). 같은 칸 같은 순서면 tickets · events 가 빔
 */
export function moveTicket(state, id, input, ctx) {
  const confirm = checkKeys(input, ['status', 'order', 'reason']);
  const { order = null, reason = null } = input;
  const ticket = ticketToWrite(state, id);
  const { config } = state;
  const status = findStatus(config, input.status) ?? bad('status', t('err.status.missing', { status: input.status }));
  if (order !== null && !Number.isFinite(order)) bad('order', t('err.field.order'));
  if (ticket.status === status) {
    if (order === null || order === ticket.order) return { ticket, tickets: [], events: [] };
    const reordered = { ...ticket, order };
    return { ticket: reordered, tickets: [reordered], events: [makeEvent(state, ctx, { type: 'ticket.reordered', ticket: id, data: { order }, roles: [ticket.owner] })] };
  }
  const [from, to] = [kindOf(config, ticket.status), kindOf(config, status)];
  const why = typeof reason === 'string' ? reason.trim() : '';
  const event = (type, data, by = ctx) => makeEvent(state, by, { type, ticket: id, data, roles: [ticket.owner] });
  const move = (where) => event('ticket.moved', { from: ticket.status, to: where });
  // 옮긴 한 장: 끝남 종류면 끝난 때를 채우고 나오면 비움. 순서는 요청한 칸에 놓일 때만 받음
  const put = (where, events, extra = {}) => {
    const next = { ...ticket, status: where, order: where === status && order !== null ? order : endOrder(state, where), doneAt: kindOf(config, where) === 'done' ? ctx.at : null };
    return { ticket: next, tickets: [next], events, ...extra };
  };

  const ai = !isHuman(state, ctx.by);
  const mode = approveMode(config);
  // AI 가 올림(사람 확인 · 끝남 칸으로) 또는 자동 방식에서 사람 확인에 머문 일을 끝냄: 확인 방식대로 셈
  const raise = ai && ['review', 'done'].includes(to) && !['review', 'done'].includes(from);
  const closing = raise || (ai && from === 'review' && to === 'done' && mode !== 'ask');
  if (from === 'review' && to === 'done' && !closing) return put(status, [event('ticket.approved', {})]);
  if (to === 'doing' && (from === 'review' || (from === 'done' && why))) {
    if (from === 'review' && !why && config.notices.rejectReason !== 'off') fail('reason_required', t('err.move.reason'));
    return put(status, [event('ticket.rejected', { reason: why || null, from: ticket.status, to: status })]);
  }
  if ((to === 'review' || raise) && !ticket.checks?.length) requireConfirm(state, ctx, ['evidenceForReview'], confirm);
  if (!closing) return put(status, [move(status)]);

  const review = firstOf(config, 'review');
  if (mode === 'ask') return put(review, [move(review)]);
  const waiting = pendingAsks(state, ticket);
  if (waiting.length) {
    const hold = review ?? (from === 'doing' ? ticket.status : firstOf(config, 'doing'));
    return hold === ticket.status ? { ticket, tickets: [], events: [], held: waiting } : put(hold, [move(hold)], { held: waiting });
  }
  const server = { by: null, via: 'server', session: null, at: ctx.at };
  const approved = event('ticket.approved', { auto: true, approveDone: mode }, server);
  return put(firstOf(config, 'done'), from === 'review' ? [approved] : [move(review ?? firstOf(config, 'done')), approved], { auto: true });
}

/**
 * 댓글: intent · to 가 빠지면 note · []. 명령으로 다는 댓글은 물음과 알림을 밝히고, 물을 때는 받는 사람도(규격 Ⅵ-3).
 * 받을 역할: 받는 사람 가운데 AI, 없으면 담당(받는 사람 없는 사람의 댓글도).
 * @param {object} state 보드 한 판
 * @param {string} id 티켓 번호
 * @param {{text: string, intent?: 'ask'|'note', to?: string[], replyTo?: number|null}} input 몸통. replyTo 는 이 티켓의 댓글 번호
 * @param {object} ctx 한 일의 자리
 * @returns {{comment: object, comments: {ticket: string, comment: object}[], events: object[]}} comment 의 번호는 그 티켓의 마지막 번호 + 1
 */
export function addComment(state, id, input, ctx) {
  checkKeys(input, ['text', 'intent', 'to', 'replyTo']);
  const { text, intent, to = [], replyTo = null } = input;
  const ticket = ticketToWrite(state, id);
  if (ctx.via === 'cli' && !intent) fail('bad_request', t('err.comment.intentCli'));
  if (typeof text !== 'string' || !text.trim()) bad('text', t('err.comment.empty'));
  if (intent != null && !['ask', 'note'].includes(intent)) bad('intent', t('err.comment.intent'));
  if (!Array.isArray(to) || !to.every((p) => isPerson(state, p))) bad('to', t('err.comment.to', { to }));
  if (ctx.via === 'cli' && intent === 'ask' && !to.length) fail('bad_request', t('err.comment.askTo'));
  const comments = state.comments[id] ?? [];
  if (replyTo !== null && !comments.some((c) => c.n === replyTo)) bad('replyTo', t('err.comment.replyTo', { n: replyTo }));
  const comment = {
    n: Math.max(0, ...comments.map((c) => c.n)) + 1, by: ctx.by, at: ctx.at, text: text.trim(),
    intent: intent ?? 'note', to, ...(replyTo !== null && { replyTo }),
  };
  const { n, by, at, ...data } = comment;
  const aiTo = to.filter((p) => !isHuman(state, p));
  const event = makeEvent(state, ctx, { type: 'comment.added', ticket: id, data: { n, ...data }, roles: aiTo.length ? aiTo : [ticket.owner] });
  return { comment, comments: [{ ticket: id, comment }], events: [event] };
}

/**
 * 사람이 대화에서 한 답을 옮겨 적기(명령 answer, 고르기의 decide 와 같은 길): 물음 #n 을 받은 사람의 답글을 물은 쪽에게 닮.
 * 댓글의 by 는 답한 사람, writtenBy 는 옮겨 적은 참여자(스스로 적으면 없음). 기록은 옮겨 적은 참여자가 한 일(AI 면 아무도 안 깨움)이고
 * data 에 답한 사람(by)과 writtenBy 를 실음. 서버는 그 사람이 정말 그렇게 말했는지 가리지 못함.
 * @param {object} state 보드 한 판
 * @param {string} id 티켓 번호
 * @param {{n: number, text: string}} input n 은 사람에게 온 물음 댓글의 번호
 * @param {object} ctx 한 일의 자리
 * @returns {{comment: object, comments: {ticket: string, comment: object}[], events: object[]}}
 */
export function answerAsk(state, id, input, ctx) {
  checkKeys(input, ['n', 'text']);
  const { n, text } = input;
  const ticket = ticketToWrite(state, id);
  const comments = state.comments[id] ?? [];
  const ask = comments.find((c) => c.n === n && c.intent === 'ask') ?? bad('n', t('err.answer.missing', { n }));
  if (typeof text !== 'string' || !text.trim()) bad('text', t('err.answer.empty'));
  const answerer = addressedTo(state, ticket, ask).find((p) => isHuman(state, p)) ?? bad('n', t('err.answer.notHuman', { n }));
  const comment = {
    n: Math.max(0, ...comments.map((c) => c.n)) + 1, by: answerer, at: ctx.at, text: text.trim(),
    intent: 'note', to: [ask.by], replyTo: n, ...(ctx.by !== answerer && { writtenBy: ctx.by }),
  };
  const { at, ...data } = comment;
  const event = makeEvent(state, ctx, { type: 'comment.added', ticket: id, data, roles: comment.to });
  return { comment, comments: [{ ticket: id, comment }], events: [event] };
}
