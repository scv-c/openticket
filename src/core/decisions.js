import { t } from '../i18n.js';
import { fail } from './errors.js';
import { makeEvent } from './events.js';
import { bad, checkKeys, isLine, ticketToWrite } from './tickets.js';

/**
 * 정하실 것 올리기(규격 Ⅳ-2): 티켓마다 하나. 새로 올리면 앞의 것은 기록(decision.asked)에만 남음.
 * @param {object} state 보드 한 판
 * @param {string} id 티켓 번호
 * @param {{ask: string, note?: string|null, options: {key: string, name: string, what?: string, risk?: string, recommended?: boolean}[]}} input
 *   선택지는 둘 이상, key 는 A~Z 한 글자로 겹치지 않게. recommended 는 true 일 때만 추천
 * @param {object} ctx 한 일의 자리. 올린 참여자가 askedBy
 * @returns {{decision: object, tickets: object[], events: object[]}}
 */
export function askDecision(state, id, input, ctx) {
  checkKeys(input, ['ask', 'note', 'options']);
  const { ask, note = null, options } = input;
  const ticket = ticketToWrite(state, id);
  if (!isLine(ask)) bad('ask', t('err.decision.ask'));
  if (note !== null && typeof note !== 'string') bad('note', t('err.decision.note'));
  const keys = Array.isArray(options) ? options.map((o) => o?.key) : [];
  const valid = (o) => o && /^[A-Z]$/.test(o.key) && isLine(o.name) && ['what', 'risk'].every((f) => o[f] == null || typeof o[f] === 'string');
  if (keys.length < 2 || !options.every(valid) || new Set(keys).size !== keys.length) {
    bad('options', t('err.decision.options'));
  }
  const decision = {
    ask: ask.trim(), ...(note?.trim() && { note: note.trim() }), askedBy: ctx.by, askedAt: ctx.at, picked: null,
    options: options.map((o) => ({ key: o.key, name: o.name.trim(), recommended: o.recommended === true, ...(o.what && { what: o.what }), ...(o.risk && { risk: o.risk }) })),
  };
  const event = makeEvent(state, ctx, { type: 'decision.asked', ticket: id, data: { ask: decision.ask, keys }, roles: [ticket.owner] });
  return { decision, tickets: [{ ...ticket, decision }], events: [event] };
}

/**
 * 고르기. 명령(decide)은 사람이 대화에서 고른 것을 옮겨 적기만 함(서버는 가리지 못함, 규격 Ⅵ-3). 이미 고른 것도 다시 고를 수 있음.
 * @param {{key: string}} input 고른 선택지
 * @returns {{decision: object, tickets: object[], events: object[]}} pickedBy 는 ctx.by(옮겨 적었으면 옮겨 적은 참여자)
 */
export function pickDecision(state, id, input, ctx) {
  checkKeys(input, ['key']);
  const ticket = ticketToWrite(state, id);
  if (!ticket.decision) fail('not_found', t('err.decision.none', { id }));
  const option = ticket.decision.options.find((o) => o.key === input.key) ?? bad('key', t('err.decision.option', { key: input.key }));
  const decision = { ...ticket.decision, picked: option.key, pickedBy: ctx.by, pickedAt: ctx.at };
  // 받을 역할: 정하실 것을 올린 AI(사람이 올렸으면 담당)
  const askedBy = state.config.people.find((p) => p.id === ticket.decision.askedBy)?.kind === 'ai' ? ticket.decision.askedBy : ticket.owner;
  const event = makeEvent(state, ctx, { type: 'decision.picked', ticket: id, data: { key: option.key, name: option.name }, roles: [askedBy] });
  return { decision, tickets: [{ ...ticket, decision }], events: [event] };
}
