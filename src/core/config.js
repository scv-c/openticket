import { t } from '../i18n.js';
import { fail } from './errors.js';
import { makeEvent } from './events.js';
import { pendingAsks } from './requests.js';
import { DEFAULT_STATUSES, approveMode, firstOf, kindOf, statusOf } from './statuses.js';
import { bad, checkConfig, checkKeys, endOrder } from './tickets.js';

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
// 기본 칸과 번호 · 종류가 같은지(이름만 바꾼 것은 기본과 같다고 봄)
const shapeOf = (statuses) => statuses.map((s) => `${s.id}:${s.kind}`).join(' ');

/**
 * 설정 바꾸기(openticket config, PATCH /api/config, 규격 Ⅴ-1): 상태 칸 통째로와 끝난 일의 확인 방식.
 * 빠지는 칸의 티켓은 moves 의 칸, 없으면 같은 종류의 첫 칸으로(둘 다 없으면 거절). 손으로 고쳐 원래 없던 칸의 티켓은 moves 에 있을 때만 옮김.
 * 사람의 승인(ask)에서 자동으로 바꾸면 사람 확인 칸의 일 가운데 사람의 고르기 · 답하기가 남지 않은 것은 끝냄(서버의 자동 승인, notify 면 보고에 오름).
 * 기본과 다른 칸(번호 · 종류)을 저장하면 판 2: 판 1 의 도구는 그 보드를 읽기만 해서 모르는 칸의 카드를 흩뜨리지 않음.
 * @param {object} state 보드 한 판
 * @param {{statuses?: object[], notices?: {approveDone: string}, moves?: Object<string, string>}} input 몸통.
 *   moves 는 {빠지는 칸: 옮길 칸}. 틀리면 invalid_field 와 까닭(설정 검사의 글 그대로)
 * @param {{by: string|null, via: string, session?: string|null, at: string}} ctx 한 일의 자리
 * @returns {{config?: object, tickets: object[], events: object[], answer: object}} config 는 쓸 설정(바뀐 것이 없으면 없어서 아무것도 안 씀),
 *   answer 는 {statuses, notices, spec, changed, moved, done, held}
 */
export function changeConfig(state, input, ctx) {
  checkKeys(input, ['statuses', 'notices', 'moves']);
  const { statuses, notices = {}, moves = {} } = input;
  if (!isObject(notices) || Object.keys(notices).some((key) => key !== 'approveDone')) bad('notices', t('err.config.notices'));
  if (!isObject(moves) || !Object.values(moves).every((to) => typeof to === 'string')) bad('moves', t('err.config.moves'));
  const before = state.config;
  // 칸 한 장의 칸 차례를 id, name, kind 로 맞추고 이름의 앞뒤 빈칸을 뺌(같은 칸을 다시 보내면 바뀐 것 없음)
  const tidy = ({ id, name, kind, ...rest }) => ({ id, name: typeof name === 'string' ? name.trim() : name, kind, ...rest });
  const config = { ...before, ...(statuses !== undefined && { statuses: Array.isArray(statuses) ? statuses.map((s) => (isObject(s) ? tidy(s) : s)) : statuses }), notices: { ...before.notices, ...notices } };
  const problem = checkConfig(config);
  if (problem) fail('invalid_field', problem, { field: statuses !== undefined ? 'statuses' : 'notices' });
  for (const [from, to] of Object.entries(moves)) if (!statusOf(config, to)) bad('moves', t('err.config.moveTarget', { from, to }));

  const [wasMode, mode] = [approveMode(before), approveMode(config)];
  const changed = {
    ...(JSON.stringify(before.statuses) !== JSON.stringify(config.statuses) && { statuses: [before.statuses, config.statuses] }),
    ...(wasMode !== mode && { approveDone: [wasMode, mode] }),
  };
  const answer = (extra) => ({ statuses: config.statuses, notices: config.notices, spec: config.spec, changed, moved: [], done: [], held: [], ...extra });
  if (!Object.keys(changed).length) return { tickets: [], events: [], answer: answer({ statuses: before.statuses, notices: before.notices, spec: before.spec }) };
  if (shapeOf(config.statuses) !== shapeOf(DEFAULT_STATUSES)) config.spec = Math.max(before.spec ?? 1, 2);

  // 빠지는 칸의 티켓 옮기기(보관한 것도). 순서는 옮겨 간 칸의 맨 아래
  const work = { ...state, config, tickets: { ...state.tickets } };
  const moved = [];
  const missing = new Set();
  for (const ticket of Object.values(state.tickets)) {
    if (statusOf(config, ticket.status)) continue;
    const was = statusOf(before, ticket.status);
    const to = moves[ticket.status] ?? (was ? firstOf(config, was.kind) : null);
    if (!to) {
      if (was) missing.add(ticket.status);
      continue;
    }
    work.tickets[ticket.id] = { ...ticket, status: to, order: endOrder(work, to), doneAt: kindOf(config, to) === 'done' ? ticket.doneAt ?? ctx.at : null };
    moved.push({ id: ticket.id, from: ticket.status, to });
  }
  if (missing.size) {
    const [first] = missing;
    fail('invalid_field', t('err.config.noTarget', { list: [...missing].join(', '), first }), { field: 'moves', statuses: [...missing] });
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

  // 설정 바꿈의 기록은 받는 곳 없이(보드 전체의 일이라 듣는 대화 모두가 다음에 깰 때 맥락으로 받음. 참여자 바꾸기의 기록과 같음)
  const server = { by: null, via: 'server', session: null, at: ctx.at };
  const events = [
    { at: ctx.at, type: 'config.changed', ticket: null, by: ctx.by ?? null, via: ctx.via, session: ctx.session ?? null, to: null, wake: 'none', data: changed },
    ...moved.map(({ id, from, to }) => makeEvent(state, ctx, { type: 'ticket.moved', ticket: id, data: { from, to }, roles: [state.tickets[id].owner] })),
    ...done.map((id) => makeEvent(state, server, { type: 'ticket.approved', ticket: id, data: { auto: true, approveDone: mode } })),
  ];
  const tickets = [...new Set([...moved.map((m) => m.id), ...done])].map((id) => work.tickets[id]);
  return { config, tickets, events, answer: answer({ spec: config.spec, moved, done, held }) };
}
