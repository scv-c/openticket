import { t } from '../i18n.js';
import { OtError, fail } from './errors.js';
import { findStatus, kindOf } from './statuses.js';
import { bad, checkKeys, createTicket, endOrder, isLine, updateTicket } from './tickets.js';

// 들여오기(import): 초안 여러 장을 한 번에 만듦. 단계 · 날짜 규칙은 만들기 · 고치기를 그대로 거치고, 한 장이라도 틀리면 아무것도 안 씀.
// 기록은 장마다 ticket.created 하나에 data.imported. 수십 건이 한꺼번에 세션을 깨우지 않게 받는 곳 없이(to null, wake none)
const DRAFT_KEYS = ['ref', 'level', 'title', 'parent', 'status', 'owner', 'start', 'due', 'summary', 'steps', 'overview', 'doneAt'];
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/;

// 끝난 때: 초안의 doneAt(시각이나 날짜), 없으면 마감, 그것도 없으면 지금. 날짜만 오면 그날 0시(지금의 시차)
function doneStamp(value, ctx) {
  if (value == null) return ctx.at;
  if (typeof value === 'string' && STAMP.test(value)) return value;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) bad('doneAt', t('err.import.doneAt'));
  return `${value}T00:00:00${ctx.at.slice(19)}`;
}

/**
 * 초안 여러 장을 한 번에 만듦. 틀린 초안이 있으면 줄마다 까닭을 모아 첫 오류의 코드로 던짐(details.errors), 아무것도 안 씀.
 * @param {object} state 보드 한 판
 * @param {object[]} drafts 초안 [{ref, level, title, parent, status?, owner?, start?, due?, summary?, steps?, overview?, doneAt?}].
 *   ref 는 초안끼리 겹치지 않는 이름(번호 모양은 안 됨), parent 는 앞줄 초안의 ref 또는 이미 있는 번호.
 *   status 는 칸 번호나 종류 이름(그 종류의 첫 칸), 없으면 첫 시작 전 칸. 끝남 종류의 칸이면 끝난 때를 채움(보고에는 안 올림)
 * @param {object} ctx 한 일의 자리
 * @returns {{tickets: object[], events: object[], created: {ref: string, id: string}[], changes: object[]}}
 *   tickets 는 쓸 티켓(새것과 날짜가 함께 바뀐 기존 것), changes 는 기존 티켓의 날짜 바뀜
 */
export function importTickets(state, drafts, ctx) {
  if (!Array.isArray(drafts) || !drafts.length) fail('bad_request', t('err.import.notList'));
  const work = { ...state, tickets: { ...state.tickets }, events: [...state.events] };
  const ids = {};
  const events = [];
  const errors = [];
  drafts.forEach((draft, i) => {
    try {
      checkKeys(draft, DRAFT_KEYS);
      const { ref, parent = null, status: wanted, summary, steps, overview, doneAt, ...base } = draft;
      if (!isLine(ref) || /^[MT]-\d+$/.test(ref) || drafts.findIndex((d) => d?.ref === ref) !== i) bad('ref', t('err.import.ref', { ref }));
      const at = parent == null ? -1 : drafts.findIndex((d) => d?.ref === parent);
      if (at >= i) bad('parent', t('err.import.parentOrder', { parent }));
      if (at >= 0 && !ids[parent]) bad('parent', t('err.import.parentBroken', { parent }));
      const status = wanted === undefined ? null : findStatus(state.config, wanted) ?? bad('status', t('err.status.missing', { status: wanted }));

      // 들여온 task 는 스프린트 없는 일(만들기의 기본인 오늘이 든 스프린트로 넣지 않음)
      const made = createTicket(work, { ...base, parent: ids[parent] ?? parent, sprint: null }, ctx);
      const done = kindOf(state.config, status) === 'done' ? doneStamp(doneAt ?? made.ticket.due, ctx) : null;
      for (const ticket of made.tickets) work.tickets[ticket.id] = ticket;
      work.events.push(made.events[0]);
      const { id } = made.ticket;
      // 요약 · 작업 순서 · 개요는 고치기의 검사와 다듬기를 그대로. 끝난 일의 작업 순서는 끝난 날로
      const fields = Object.fromEntries(Object.entries({ summary, steps, overview }).filter(([, value]) => value !== undefined));
      let ticket = Object.keys(fields).length ? updateTicket(work, id, fields, { ...ctx, at: done ?? ctx.at }).ticket : made.ticket;
      if (status && status !== ticket.status) ticket = { ...ticket, status, order: endOrder(work, status), doneAt: done };
      work.tickets[id] = ticket;
      ids[ref] = id;
      // 받을 역할 칸 없이(역할 몫으로 쌓이지 않게)
      const { at: when, type, ticket: created, by, via, session, data } = made.events[0];
      events.push({ at: when, type, ticket: created, by, via, session, to: null, wake: 'none', data: { ...data, imported: true } });
    } catch (error) {
      if (!(error instanceof OtError)) throw error;
      errors.push({ line: i + 1, ref: draft?.ref ?? null, code: error.code, message: error.message });
    }
  });
  if (errors.length) {
    const list = errors.map((e) => t('err.import.line', { line: e.line, ref: e.ref ?? t('err.import.noRef'), message: e.message })).join(' · ');
    fail(errors[0].code, t('err.import.failed', { list }), { errors });
  }
  // doneAt 이 없는 끝난 일은 날짜 셈이 다 끝난 뒤의 마감으로(뒤에 온 하위가 상위의 마감을 채우므로)
  for (const draft of drafts) {
    const ticket = work.tickets[ids[draft.ref]];
    if (kindOf(state.config, ticket.status) === 'done' && draft.doneAt == null) work.tickets[ticket.id] = { ...ticket, doneAt: doneStamp(ticket.due, ctx) };
  }

  const tickets = Object.values(work.tickets).filter((t) => t !== state.tickets[t.id]);
  const changes = tickets.filter((t) => state.tickets[t.id]).flatMap((t) => ['start', 'due']
    .filter((field) => t[field] !== state.tickets[t.id][field])
    .map((field) => ({ id: t.id, field, from: state.tickets[t.id][field], to: t[field] })));
  return { tickets, events, created: drafts.map((d) => ({ ref: d.ref, id: ids[d.ref] })), changes };
}
