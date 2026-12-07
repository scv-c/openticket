import { t } from '../i18n.js';
import { fail } from './errors.js';
import { isDay } from './forms.js';
import { isName } from './people.js';
import { idText, lineText, nameText } from './text.js';

// 스프린트(규격 Ⅳ-1): 설정의 기간 목록 sprints, 줄마다 {id, name, start, due}. 번호 s1, s2 … 는 서버가 매기고(쓴 번호는 다시 안 씀),
// 이름은 칸 · 단계 이름과 같은 한 줄 1~12자, 시작 ≤ 끝(끝 날도 듦), 기간끼리 겹치지 않음, 목록은 200개까지(MAX, 주 단위로 4년쯤).
// task 의 sprint 칸이 번호로 가리킴. 칸이 없으면(스프린트를 안 쓰는 보드) 빈 목록이라 지금과 똑같이 돎
const ID = /^s[1-9]\d{0,8}$/;
const KEYS = ['id', 'name', 'start', 'due'];
const MAX = 200;
const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const byStart = (a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0);

export const isSprintId = (value) => typeof value === 'string' && ID.test(value);
export const sprintsOf = (config) => (Array.isArray(config?.sprints) ? config.sprints : []);
export const sprintOf = (config, id) => sprintsOf(config).find((s) => s.id === id) ?? null;
// 그날이 든 스프린트(만들기의 기본, 명령 sprint 의 지금). 날짜는 부르는 쪽이 줌
export const sprintOn = (config, day) => sprintsOf(config).find((s) => s.start <= day && day <= s.due) ?? null;

/**
 * 줄에 싣는 스프린트(명령 list · show · new): '2주차(s2)'. 이름은 줄에 싣는 꼴(nameText)로 12자까지, 설정에 없는 번호면 번호만(번호 꼴이 아니면 -)
 * @param {object} config 보드 설정
 * @param {*} id 티켓의 sprint
 * @returns {string}
 */
export const sprintText = (config, id) => {
  const sprint = sprintOf(config, id);
  return sprint ? `${nameText(sprint.name, 12)}(${sprint.id})` : idText(id);
};

// 까닭 글에 되돌려 보이는 스프린트: '2주차(s2) 2026-12-04 ~ 2026-12-10'(번호가 없는 새 스프린트는 번호 없이). 꼴을 본 뒤에만 부름
const spanOf = (s) => `${nameText(s.name, 12)}${isSprintId(s.id) ? `(${s.id})` : ''} ${s.start} ~ ${s.due}`;

/**
 * 스프린트 목록의 첫 문제. 설정을 읽을 때(old 없음)와 쓰는 길(old 는 지금 목록)이 같이 씀.
 * 읽을 때: 줄마다 번호가 s1 꼴이고 겹치지 않음, 줄 안의 모르는 칸은 둠. 쓰는 길: 줄은 id · name · start · due 만, 번호는 지금 있는 것만(새 스프린트는 번호 없이).
 * 둘 다: 목록은 MAX 개까지(줄을 보기 전에 셈), 이름은 isName, 시작 · 끝은 날짜(isDay)이고 시작 ≤ 끝, 기간끼리 겹치지 않음(맞닿은 날도 겹침)
 * @param {*} list 받은 sprints
 * @param {object[]|null} [old=null] 쓰는 길이면 지금 설정의 목록
 * @returns {{reason: string, message: string, index?: number, other?: number}|null} reason 은 sprints_invalid · sprint_name · sprint_dates · sprint_overlap,
 *   index 는 받은 목록에서 몇째 줄(0부터, 배열이 아니거나 수가 넘으면 없음), other 는 기간이 겹친 상대 줄
 */
export function sprintProblem(list, old = null) {
  const shape = old ? 'err.sprint.list' : 'config.check.sprints';
  if (!Array.isArray(list)) return { reason: 'sprints_invalid', message: t(shape) };
  if (list.length > MAX) return { reason: 'sprints_invalid', message: t('config.check.sprintCount', { max: MAX, n: list.length }) };
  const ids = new Set();
  for (const [index, s] of list.entries()) {
    const at = (reason, key, values) => ({ reason, message: t(key, values), index });
    if (!isObject(s) || (old && Object.keys(s).some((key) => !KEYS.includes(key)))) return at('sprints_invalid', shape);
    if (s.id !== undefined || !old) {
      if (old ? !old.some((o) => o.id === s.id) : !isSprintId(s.id)) return at('sprints_invalid', old ? 'err.sprint.missing' : 'err.sprint.idForm', { id: lineText(s.id, 20) });
      if (ids.has(s.id)) return at('sprints_invalid', 'err.sprint.twice', { id: s.id });
      ids.add(s.id);
    }
    if (!isName(s.name)) return at('sprint_name', 'err.sprint.name');
    if (!isDay(s.start) || !isDay(s.due)) return at('sprint_dates', 'err.sprint.date');
    if (s.start > s.due) return at('sprint_dates', 'err.sprint.order', { start: s.start, due: s.due });
  }
  // 겹침: 시작 차례로 놓고 이웃끼리 봄(이웃끼리 안 겹치면 다 안 겹침)
  const order = list.map((s, index) => ({ ...s, index })).toSorted(byStart);
  for (let i = 1; i < order.length; i++) {
    const [a, b] = [order[i - 1], order[i]];
    if (b.start <= a.due) return { reason: 'sprint_overlap', message: t('err.sprint.overlap', { a: spanOf(a), b: spanOf(b) }), index: b.index, other: a.index };
  }
  return null;
}

/**
 * 쓰는 길의 새 목록(sprintProblem 을 거친 것): 시작 차례로 두고, 번호 없는 새 스프린트에 그 차례로 새 번호를 매김.
 * 있던 스프린트는 줄 안의 모르는 칸을 남기고 이름(앞뒤 빈칸을 뺌) · 날짜만 바꿈.
 * 새 번호 = 설정 · 티켓의 sprint · 기록(config.changed 의 sprints)에 나온 가장 큰 수 + 1(뺀 스프린트의 번호를 다시 쓰지 않게)
 * @param {object} state 보드 한 판
 * @param {object[]} list 받은 sprints
 * @returns {object[]} 새 번호가 번호 꼴을 넘으면(받은 보드에 아주 큰 번호가 있을 때) 다시 읽지 못할 설정을 쓰지 않게 invalid_field(sprints_invalid)를 던짐
 */
export function placeSprints(state, list) {
  const old = sprintsOf(state.config);
  const number = (id) => (isSprintId(id) ? Number(id.slice(1)) : 0);
  const recorded = state.events.filter((e) => e.type === 'config.changed' && Array.isArray(e.data?.sprints))
    .flatMap((e) => e.data.sprints.flatMap((side) => (Array.isArray(side) ? side : [])));
  const used = [...old, ...recorded].map((s) => s?.id).concat(Object.values(state.tickets).map((ticket) => ticket.sprint));
  let last = used.reduce((max, id) => Math.max(max, number(id)), 0);
  const fresh = () => {
    const id = `s${++last}`;
    return isSprintId(id) ? id : fail('invalid_field', t('err.sprint.idForm', { id }), { field: 'sprints', reason: 'sprints_invalid' });
  };
  return list.toSorted(byStart).map(({ id, name, start, due }) => ({ ...old.find((s) => s.id === id), id: id ?? fresh(), name: name.trim(), start, due }));
}

/**
 * 티켓의 sprint 칸(만들기 · 고치기 · 점검): task 만, 지금 설정에 있는 스프린트만. null 이면 스프린트 없는 일
 * @param {object} state 보드 한 판
 * @param {string} level 티켓의 단계
 * @param {*} value 받은 값
 * @returns {string|null} 맞으면 value 그대로. 틀리면 invalid_field(details.field 'sprint')를 던짐
 */
export function checkSprint(state, level, value) {
  if (value == null) return null;
  if (level !== 'task') fail('invalid_field', t('err.sprint.level'), { field: 'sprint' });
  if (!sprintOf(state.config, value)) fail('invalid_field', t('err.sprint.missing', { id: lineText(value, 20) }), { field: 'sprint' });
  return value;
}
