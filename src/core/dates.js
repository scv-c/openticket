import { t } from '../i18n.js';
import { fail } from './errors.js';
import { isDay } from './forms.js';
import { lineText } from './text.js';

// 날짜 규칙(규격 Ⅵ-1)과 알림 설정(Ⅵ-2). 상위의 기간은 늘 하위의 기간을 담음. 셈하는 날짜는 start 와 due 만
export const NOTICE_KINDS = ['cascadeDates', 'shrinkOutside', 'rejectReason', 'evidenceForReview'];
// 날짜 칸마다의 글(언어 묶음의 열쇠): 틀린 값, 함께 바뀐 날짜 한 토막(번호들과), 기간 한 토막
const DATE_KEYS = {
  start: { bad: 'err.date.start', change: 'event.change.start', span: 'event.span.start' },
  due: { bad: 'err.date.due', change: 'event.change.due', span: 'event.span.due' },
};
export const monthDay = (date) => date?.slice(5) ?? t('word.none');
// 기간 한 토막: "마감 12-10 → 12-11"(깨운 줄의 날짜 바뀜)
export const spanText = (field, from, to) => t(DATE_KEYS[field].span, { from: monthDay(from), to: monthDay(to) });

const first = (dates) => dates.filter(Boolean).sort()[0] ?? null;
const last = (dates) => dates.filter(Boolean).sort().at(-1) ?? null;
const clamp = (date, low, high) => (date == null ? date : low && date < low ? low : high && date > high ? high : date);
const kidsOf = (tickets, id) => Object.values(tickets).filter((t) => t.parent === id);

/**
 * 날짜 칸 값 검사: 티켓 파일을 읽을 때와 같은 꼴(forms.js 의 isDay: YYYY-MM-DD 이고 달력에 있는 날, 1970~2200년), 또는 null.
 * @param {'start'|'due'} field 오류의 details.field 와 글에 쓸 칸 이름
 * @param {*} value 들어온 값
 * @returns {string|null} 맞으면 value 그대로. 틀리면 invalid_field 를 던짐
 */
export function checkDate(field, value) {
  if (value !== null && !isDay(value)) fail('invalid_field', t(DATE_KEYS[field].bad), { field });
  return value;
}

/**
 * 날짜 셈(규격 Ⅵ-1). 아래로: 고친 티켓의 기간 밖으로 나간 하위를 자름(shrinkOutside). 위로: 하위가 바뀐 상위마다
 * 맞닿아 있던 끝은 따라가고(늘든 줄든) 아니면 늘리기만, 비어 있으면 채움. 바뀐 상위를 다시 하위로 보고 위로 차례로.
 * 확인을 묻지는 않음: 필요한 확인 종류를 돌려주면 부르는 쪽이 requireConfirm 으로 거름.
 * @param {Object<string, object>} before 지금 티켓들(번호 → 티켓)
 * @param {object} edited 고친 티켓의 새 판(새로 만드는 티켓도)
 * @returns {{tickets: object[], changes: {id: string, field: 'start'|'due', from: string|null, to: string|null}[], kinds: string[]}}
 *   tickets 는 함께 바뀐 다른 티켓들(edited 는 빼고), kinds 는 필요한 확인(shrinkOutside · cascadeDates). 시작이 마감보다 늦어지면 invalid_dates 를 던짐
 */
export function planDates(before, edited) {
  if (edited.start && edited.due && edited.start > edited.due) {
    fail('invalid_dates', t('err.dates.order', { start: edited.start, due: edited.due }), { id: edited.id, start: edited.start, due: edited.due });
  }
  const after = { ...before, [edited.id]: edited };
  const touched = [];
  const put = (ticket) => {
    if (!touched.includes(ticket.id)) touched.push(ticket.id);
    after[ticket.id] = ticket;
  };

  // 손으로 고친 파일의 상위 고리(T-1 → T-2 → T-1)에서도 끝나게 한 장은 한 번만 내려가고 한 번만 올라감
  let clamped = false;
  const down = new Set();
  const clampKids = (parent) => {
    down.add(parent.id);
    for (const kid of kidsOf(after, parent.id).filter((t) => !down.has(t.id))) {
      const start = clamp(kid.start, parent.start, parent.due);
      const due = clamp(kid.due, parent.start, parent.due);
      if (start === kid.start && due === kid.due) continue;
      clamped = true;
      put({ ...kid, start, due });
      clampKids(after[kid.id]);
    }
  };
  clampKids(edited);

  // 옛 상위와 새 상위 모두에서 올라감. 상위의 값은 늘 처음 판에서 다시 셈(두 길이 같은 조상을 지나도 같은 답)
  for (let id of new Set([before[edited.id]?.parent, edited.parent])) {
    const up = new Set();
    while (id && before[id] && !up.has(id)) {
      up.add(id);
      const was = kidsOf(before, id);
      const now = kidsOf(after, id);
      const follow = (field, pick) => {
        const own = before[id][field];
        const oldEdge = pick(was.map((t) => t[field]));
        const newEdge = pick(now.map((t) => t[field]));
        if (newEdge == null) return own;
        return own == null || own === oldEdge ? newEdge : pick([own, newEdge]);
      };
      const start = follow('start', first);
      const due = follow('due', last);
      if (start === after[id].start && due === after[id].due) break;
      put({ ...after[id], start, due });
      id = after[id].parent;
    }
  }

  const changes = touched.flatMap((id) => ['start', 'due']
    .filter((field) => (before[id][field] ?? null) !== (after[id][field] ?? null))
    .map((field) => ({ id, field, from: before[id][field] ?? null, to: after[id][field] ?? null })));
  for (const { id } of changes) {
    const ticket = after[id];
    if (ticket.start && ticket.due && ticket.start > ticket.due) fail('invalid_dates', t('err.dates.cascade', { id }), { id, start: ticket.start, due: ticket.due });
  }
  const ids = new Set(changes.map((c) => c.id));
  const kinds = [...(clamped && ids.size ? ['shrinkOutside'] : []), ...(ids.size ? ['cascadeDates'] : [])];
  return { tickets: touched.filter((id) => ids.has(id)).map((id) => after[id]), changes, kinds };
}

/**
 * 확인 표시(confirm) 검사: 사람이 받아들인 알림 종류의 목록.
 * @param {string[]|null|undefined} confirm 없으면 빈 목록으로 셈
 * @returns {string[]} 목록이 아니거나 모르는 종류가 있으면 invalid_field 를 던짐
 */
export function checkConfirm(confirm) {
  if (confirm == null) return [];
  if (!Array.isArray(confirm) || !confirm.every((kind) => NOTICE_KINDS.includes(kind))) {
    fail('invalid_field', t('err.confirm.kinds', { kinds: NOTICE_KINDS.join(', ') }), { field: 'confirm' });
  }
  return confirm;
}

/**
 * 함께 바뀐 날짜를 사람이 읽는 토막으로: "T-10, T-1 마감 12-10 → 12-11". 같은 바뀜끼리 묶음.
 * 칸 이름이 start · due 가 아니면(손으로 적은 기록의 data.changes) 그 이름을 한 줄로 펴서 20자까지 그대로.
 * @param {{id: string, field: 'start'|'due', from: string|null, to: string|null}[]} changes planDates 의 changes
 * @returns {string[]} 바뀜 묶음마다 한 토막. 한 줄로 잇는 것은 부르는 쪽(', ' · ' · ')
 */
export function changesText(changes) {
  const groups = new Map();
  for (const c of changes) {
    const key = `${c.field} ${c.from} ${c.to}`;
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  return [...groups.values()].map((group) => {
    const { field, from, to } = group[0];
    const values = { ids: group.map((c) => c.id).join(', '), from: monthDay(from), to: monthDay(to) };
    return Object.hasOwn(DATE_KEYS, field) ? t(DATE_KEYS[field].change, values) : t('event.change.other', { ...values, field: lineText(field, 20) });
  });
}

// 확인이 필요한 까닭(알림 종류마다)
const WHY = { shrinkOutside: 'err.confirm.shrinkOutside', cascadeDates: 'err.confirm.cascadeDates', evidenceForReview: 'err.confirm.evidenceForReview' };

/**
 * 알림 설정(규격 Ⅵ-2): ask 인 종류는 확인 표시가 없으면 needs_confirm. 명령에는 팝업이 없어 cascadeDates 의 ask 는 notify 처럼.
 * @param {object} state 보드 한 판(config.notices 를 읽음)
 * @param {{via: string}} ctx 한 일의 자리
 * @param {string[]} kinds 이 일에 필요한 확인 종류(planDates 의 kinds 등)
 * @param {string[]} confirm 사람이 받아들인 종류(checkConfirm 을 거친 것)
 * @param {object[]} [changes=[]] 오류의 details.changes 로 실을 날짜 바뀜(화면 팝업의 재료)
 * @returns {void} 확인이 모자라면 needs_confirm 을 던짐(details.kinds 는 아직 확인이 필요한 종류만)
 */
export function requireConfirm(state, ctx, kinds, confirm, changes = []) {
  const needed = kinds.filter((kind) => state.config.notices[kind] === 'ask' && !confirm.includes(kind)
    && !(kind === 'cascadeDates' && ctx.via === 'cli'));
  if (!needed.length) return;
  const list = changesText(changes).join(' · ');
  fail('needs_confirm', `${needed.map((kind) => t(WHY[kind])).join(' · ')}${list ? `: ${list}` : ''}`, { kinds: needed, changes });
}
