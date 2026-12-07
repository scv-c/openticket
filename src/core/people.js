import { t } from '../i18n.js';
import { fail } from './errors.js';
import { UNSAFE } from './forms.js';
import { isLocalEvent } from './origin.js';
import { kindOf } from './statuses.js';
import { cutText, lineText } from './text.js';

// 참여자(규격 Ⅳ-1): 사람은 me 하나, AI 는 역할. 역할마다 번호 · 이름 · 색 자리(role-1 …),
// host(이 역할의 글을 대신 받는 역할), handover(뺀 역할을 넘겨받은 역할), about(하는 일) · harness(역할 정의).
// 뺀 역할의 줄은 지우지 않아 지난 기록에 이름과 색이 남음
export const SLOT_COUNT = 6;
const RESERVED = ['me', 'todo', 'doing', 'review', 'done', 'llm', 'api', 'all'];
const ID = /^[a-z]{2,16}$/;
// 색: 자리 이름(role-1 ~ role-6) 또는 CSS 색(#색 · 이름 · rgb() 같은 것. 화면 style 에 그대로 들어가므로 ; 같은 글자는 안 받음), 64자까지
const isColor = (color) => color.length <= 64 && (/^role-/.test(color) ? /^role-[1-6]$/.test(color) : /^[#\w(),.% -]+$/.test(color));
// 색 칸이 없는 옛 번호 넷의 자리(지금 색 그대로)
const OLD_SLOTS = { server: 1, plan: 2, web: 3, legal: 4 };
const ACTIONS = ['add', 'rename', 'host', 'remove', 'harness', 'about'];
const FIELDS = ['action', 'id', 'name', 'host', 'to', 'harness', 'about'];

const idProblem = (id) => t('err.people.idFormat', { reserved: RESERVED.join(' · '), id });
const nameProblem = (id) => t('err.people.nameFormat', { id });
// 이름 한 줄 1~12자(앞뒤 빈칸을 빼고 셈). 안 보이는 글자 · 조절 글자 · 방향 글자 · 줄 나눔 글자(forms.js 의 UNSAFE)가 든 이름은 안 받음
// (그런 글자만으로 된 이름은 빈 이름이라). 단계 · 칸 이름(core/config.js)도 같은 셈
export const isName = (name) => typeof name === 'string' && name.trim() !== '' && !UNSAFE.test(name) && [...name.trim()].length <= 12;

// 역할의 하는 일(about) · 역할 정의(harness), 둘 다 선택 칸. 보드는 역할 정의의 이름만 가짐(정의의 글은 쓰는 사람의 컴퓨터에만).
// 역할 정의: 영어 소문자 · 숫자를 '-' 로 이은 이름, 플러그인 스킬이면 '플러그인:이름'(':' 하나까지), 64자 안.
// 하는 일 같은 한 줄 글에 못 넣는 글자는 forms.js 의 UNSAFE(그림 글자에 붙는 U+FE0F 는 받음)
const HARNESS = /^[a-z0-9]+(-[a-z0-9]+)*(:[a-z0-9]+(-[a-z0-9]+)*)?$/;

/**
 * 받은 역할 정의 이름: 앞뒤 빈칸과 맨 앞의 @agent- 나, / 나 @ 하나를 뺌(부르는 꼴 /researcher-agent · @agent-researcher 를 붙여 넣어도 되게).
 * 대문자는 고치지 않고 거절.
 * @param {*} value 받은 값
 * @returns {string|null} 꼴에 맞으면 고친 이름, 아니면 null(경로 · 점 · 빈칸 · 대문자 · 64자 넘음 · 글이 아님)
 */
export function harnessOf(value) {
  if (typeof value !== 'string') return null;
  const name = value.trim().replace(/^(@agent-|[/@])/, '');
  return name.length <= 64 && HARNESS.test(name) ? name : null;
}

/**
 * 받은 하는 일: 앞뒤 빈칸을 뺀 한 줄 1~60자.
 * @param {*} value 받은 값
 * @returns {string|null} 맞으면 고친 글, 아니면 null(빈 글 · 60자 넘음 · 못 넣는 글자 · 글이 아님)
 */
export function aboutOf(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text !== '' && [...text].length <= 60 && !UNSAFE.test(text) ? text : null;
}

/**
 * 설정을 읽을 때(손으로 고친 config.json 도): 역할마다 하는 일 · 역할 정의를 받을 때와 같이 고쳐 보고, 꼴에 안 맞으면 그 칸만 뺌. 색도 꼴이 틀리면 그 칸만 뺌.
 * 나머지 칸과 보드는 그대로(틀린 값이 화면 · 훅 글 · 듣기 줄 · 보내는 JSON 으로 가지 않게).
 * 칸 차례는 그대로 둠: 서버는 다시 읽은 설정을 글(JSON) 그대로 견줘 자기가 쓴 것인지 가림
 * @param {*} people 설정의 people. 배열이 아니면 그대로(설정 검사가 짚음)
 * @returns {*} 세 칸이 없는 줄은 그 줄 그대로
 */
export function cleanPeople(people) {
  if (!Array.isArray(people)) return people;
  const clean = { about: aboutOf, harness: harnessOf, color: (value) => (typeof value === 'string' && isColor(value) ? value : null) };
  return people.map((p) => {
    if (!p || typeof p !== 'object' || !Object.keys(clean).some((key) => Object.hasOwn(p, key))) return p;
    return Object.fromEntries(Object.entries(p).flatMap(([key, value]) => {
      if (!Object.hasOwn(clean, key)) return [[key, value]];
      const good = clean[key](value);
      return good ? [[key, good]] : [];
    }));
  });
}

// 기록 config.changed(설정 바꾸기 답의 changed 도)에 싣는 목록 줄(참여자, core/config.js 의 칸 · 단계 · 스프린트).
// knownRows 는 규격(Ⅳ-1)의 칸 가운데 글 값만(바뀜을 가르는 값): 줄 안의 모르는 칸 · 글이 아닌 값은 설정 파일에만 남기고 기록으로 내보내지 않음.
// recordRows 는 그 값을 칸마다 한도까지(넘으면 끝을 …): 이름은 12자, 번호와 번호를 가리키는 맡김 · 넘김은 64자(깨운 줄 · 역할 줄이 번호를 싣는 길이라
// 손으로 적은 옛 번호도 그 길이까지는 그대로). 바뀜은 자르기 전의 값으로 가름
export const knownRows = (keys) => (list) => list.map((item) => Object.fromEntries(keys.filter((key) => typeof item[key] === 'string').map((key) => [key, item[key]])));
export const knownPeople = knownRows(['id', 'name', 'kind', 'color', 'host', 'handover', 'about', 'harness']);
const RECORD_SIZES = { name: 12, id: 64, host: 64, handover: 64 };
const recordText = (key, value) => (Object.hasOwn(RECORD_SIZES, key) ? cutText(value, RECORD_SIZES[key]) : value);
export const recordRows = (rows) => rows.map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, recordText(key, value)])));

// 역할 줄 꼬리의 두 토막(명령 people · 듣기 시작할 때의 줄 · 훅 글이 함께 씀): "역할 정의 researcher-agent", "하는 일: 화면 디자인과 문구". 칸이 없으면 null
export const harnessText = (person) => (person?.harness ? t('people.harnessNote', { name: person.harness }) : null);
export const aboutText = (person) => (person?.about ? t('people.aboutNote', { text: person.about }) : null);

// 이 컴퓨터의 화면 · 명령에서 저장한 역할 정의 · 하는 일: 들어온 길의 표시가 있는 config.changed 마다, 그 기록이 정한 칸의 값('<역할>\n<칸>' → 값).
// 정한 칸 = 새로 더하거나 다시 더한 역할의 두 칸, 전과 값이 달라진 칸, 같은 값을 다시 저장한 칸(kept). 나중 기록이 앞을 덮음.
// 기록 목록마다 한 번 셈해 둠(서버는 같은 목록에 덧붙이므로 길이가 같을 때만 다시 씀)
const SAVED = new WeakMap();
const NOTE_FIELDS = ['harness', 'about'];
function savedNotes(state) {
  const events = state.events ?? [];
  const memo = SAVED.get(events);
  if (memo?.length === events.length) return memo.saved;
  const saved = new Map();
  for (const event of events) {
    const [before, after] = event.type === 'config.changed' && Array.isArray(event.data?.people) ? event.data.people : [];
    if (!Array.isArray(before) || !Array.isArray(after) || !isLocalEvent(state, event)) continue;
    for (const p of after.filter((person) => person && typeof person.id === 'string')) {
      const old = before.find((b) => b?.id === p.id);
      for (const field of NOTE_FIELDS) {
        const kept = event.data.kept?.id === p.id && event.data.kept.field === field;
        if (!old || (old.handover && !p.handover) || (old[field] ?? null) !== (p[field] ?? null) || kept) saved.set(`${p.id}\n${field}`, p[field] ?? null);
      }
    }
  }
  SAVED.set(events, { length: events.length, saved });
  return saved;
}
const isSaved = (state, person, field) => person?.[field] != null && savedNotes(state).get(`${person.id}\n${field}`) === person[field];

/**
 * 역할 줄(듣기 시작할 때 · 훅 글) · 보내는 JSON 에 실을 역할 정의 · 하는 일: 이 컴퓨터의 화면 · 명령에서 저장한 값(savedNotes)과 지금 값이 같은 칸만.
 * 다른 길로 들어온 값(받은 보드의 설정, pull, 손으로 고침)은 싣지 않음(사람이 같은 값을 다시 저장하면 그 뒤로 실림)
 * @param {object} state 보드 한 판(기록 · 들어온 길)
 * @param {object} person 참여자 한 줄
 * @returns {{harness: string|null, about: string|null, notes: string[], withheld: ('harness'|'about')[]}} 실을 값, 역할 줄 꼬리의 토막들, 싣지 않은 칸
 */
export function roleNotes(state, person) {
  const [harness, about] = NOTE_FIELDS.map((field) => (isSaved(state, person, field) ? person[field] : null));
  return {
    harness, about,
    notes: [harnessText({ harness }), aboutText({ about })].filter(Boolean),
    withheld: NOTE_FIELDS.filter((field) => person?.[field] != null && !isSaved(state, person, field)),
  };
}

// 싣지 않은 칸을 알리는 한 줄(역할 줄 · 훅 글 공통). 실제로 빠진 칸만 말함: 역할 정의만 · 하는 일만 · 둘 다
const HELD_KEYS = { harness: 'people.harnessFromFile', about: 'people.aboutFromFile' };
/**
 * @param {string} role 줄에 실을 역할 번호(번호 꼴로 다듬은 것)
 * @param {('harness'|'about')[]} withheld roleNotes 의 withheld
 * @returns {string|null} 빠진 칸이 없으면 null
 */
export const heldLine = (role, withheld) => (!withheld.length ? null
  : t(withheld.length > 1 ? 'people.notesFromFile' : HELD_KEYS[withheld[0]], { role }));

/**
 * 참여자 검사(설정 검사의 한 부분). 번호 · 이름의 모양 규칙(영어 소문자 2~16자, 12자 안의 한 줄)은
 * people 로 더하거나 이름을 바꿀 때만 봄: 설정을 읽을 때는 손으로 적은 옛 번호 · 이름이 있어도 보드가 그대로 뜨게 겹침 · 빈 이름만 봄.
 * @param {object[]} people 설정의 people
 * @returns {string|null} 틀리면 까닭 한 줄, 맞으면 null
 */
export function checkPeople(people) {
  const list = Array.isArray(people) ? people : [];
  const humans = list.filter((p) => p?.kind === 'human');
  if (humans.length !== 1 || humans[0].id !== 'me') return t('config.check.human');
  // 까닭에 되돌려 보이는 받은 값(번호 · 넘겨받는 역할 · 맡는 역할)은 한 줄로 펴서 20자까지(점검 줄 · 깨운 줄에 실림)
  const shown = (value) => lineText(value, 20);
  for (const p of list) {
    if (p?.kind !== 'human' && p?.kind !== 'ai') return t('config.check.personKind', { id: shown(p?.id) });
    if (typeof p.id !== 'string' || !p.id.trim()) return t('config.check.personId');
    if (typeof p.name !== 'string' || !p.name.trim()) return t('config.check.personName', { id: shown(p.id) });
    if (p.color != null && (typeof p.color !== 'string' || !isColor(p.color))) return t('config.check.personColor', { id: shown(p.id) });
  }
  const ids = list.map((p) => p.id);
  const twice = ids.find((id, i) => ids.indexOf(id) !== i);
  if (twice) return t('config.check.personTwice', { id: shown(twice) });
  const active = list.filter((p) => p.kind === 'ai' && !p.handover);
  if (!active.length) return t('config.check.noAi');
  for (const p of list.filter((person) => person.kind === 'ai')) {
    if (p.handover != null && !active.some((a) => a.id === p.handover && a.id !== p.id)) return t('config.check.handover', { id: shown(p.id), to: shown(p.handover) });
    const host = p.host == null ? null : active.find((a) => a.id === p.host);
    if (p.host != null && (!host || host.id === p.id || host.host || p.handover)) return t('config.check.host', { id: shown(p.id), host: shown(p.host) });
  }
  return null;
}

export const personOf = (config, id) => config.people.find((p) => p.id === id) ?? null;
const isAi = (config, id) => personOf(config, id)?.kind === 'ai';

/**
 * 지금 그 일을 받는 역할(화면의 web/model.js 와 같은 셈): 뺀 역할이면 넘겨받은 역할로, 넘긴 데를 끝까지 따라감.
 * @param {object} config 보드 설정(people)
 * @param {string} id 참여자 번호
 * @returns {string} 넘겨받은 역할의 번호. 없는 번호 · 사람 · 빼지 않은 역할은 id 그대로
 */
export function activeRole(config, id) {
  let person = personOf(config, id);
  for (const seen = new Set(); person?.handover && !seen.has(person.id); person = personOf(config, person.handover)) seen.add(person.id);
  return person?.id ?? id;
}

/**
 * 받을 역할들: 후보 가운데 AI 역할을 넘겨받은 역할로 바꾸고 겹침을 뺌(차례 그대로).
 * @param {object} config 보드 설정
 * @param {(string|null)[]} candidates 후보(담당 · 받는 사람 등). null · 사람 · 없는 번호는 빠짐
 * @returns {string[]} 빠지지 않은 AI 역할들
 */
export const receivingRoles = (config, candidates) => [...new Set(candidates.filter((id) => id && isAi(config, id)).map((id) => activeRole(config, id)))]
  .filter((id) => isAi(config, id) && !personOf(config, id).handover);

// 보드 차례로 첫 AI 역할(뺀 역할은 건너뜀)
export const firstAi = (config) => config.people.find((p) => p.kind === 'ai' && !p.handover)?.id ?? null;
// 역할 R 을 맡은 역할(없으면 null). R 이 뺀 역할이면 넘겨받은 역할을 맡은 역할
export const hostOf = (config, role) => personOf(config, activeRole(config, role))?.host ?? null;

// 역할 A 로 듣는 대화가 받는 역할들: A 자신, A 가 맡은 역할, 그 역할들로 넘겨진 뺀 역할(보드 차례)
export function rolesHeardBy(config, as) {
  return config.people.filter((p) => p.kind === 'ai').map((p) => p.id)
    .filter((id) => { const role = activeRole(config, id); return role === as || personOf(config, role)?.host === as; });
}

/**
 * 색 자리의 번호.
 * @param {{id: string, color?: string}} person 참여자 한 줄
 * @returns {number|null} role-N 이면 N, 색 칸이 없는 옛 번호 넷은 그 자리, 그 밖(CSS 색 · 사람 · 새 번호)은 null
 */
export const slotOf = (person) => (person.color?.startsWith('role-') ? Number(person.color.slice(5)) : (!person.color && OLD_SLOTS[person.id]) || null);

// 새 역할의 자리: 쓰지 않은 가장 앞 자리. 뺀 역할의 자리도 쓴 것으로 셈(지난 일의 색이 그대로), 다 차면 1부터 다시
export function nextSlot(people) {
  const used = people.filter((p) => p.kind === 'ai').map(slotOf).filter(Boolean);
  for (let n = 1; n <= SLOT_COUNT; n++) if (!used.includes(n)) return `role-${n}`;
  return `role-${(used.length % SLOT_COUNT) + 1}`;
}

/**
 * 참여자 바꾸기(명령 people, 화면의 보드 설정. 둘 다 POST /api/people).
 * 기록은 config.changed {people: [전, 후]}. 빼기는 끝나지 않고 보관하지 않은 티켓의 담당을 넘겨받는 역할로 옮김(ticket.assigned).
 * 둘 다 사람 몫이 아니라 아무도 안 깨움(to null, wake none, 받을 역할 칸 없음).
 * 규칙에 걸리면 details.reason 에 까닭 이름(규격 Ⅴ-1 의 표): 화면은 이 이름으로 자기 글을 고르고, 글(message)은 명령에 찍는 글 그대로.
 * 하는 일 · 역할 정의는 받을 때의 고침(aboutOf · harnessOf)을 거쳐 둠. 뺀 번호로 다시 더하면 맡는 역할과 두 칸도 몸통의 값(없으면 지움).
 * 같은 값으로 다시 바꾸면(바뀐 것 없음) 설정도 기록도 안 씀(명령 config 와 같음): config 가 없고 events 는 빈 목록, 답의 before 와 person 이 같음.
 * 다만 역할 정의 · 하는 일을 이 컴퓨터에서 저장한 적 없는 같은 값으로 다시 저장하면 기록 config.changed 하나(data.kept {id, field})와 답의 kept(그 칸 이름)
 * @param {object} state 보드 한 판
 * @param {object} input 몸통
 * @param {'add'|'rename'|'host'|'remove'|'harness'|'about'} input.action
 * @param {string} input.id 바꿀 역할. add 는 새 번호(뺀 번호면 되살림)
 * @param {string} [input.name] add · rename 의 이름
 * @param {string|null} [input.host=null] add · host 의 맡는 역할. host 에서 null 이면 맡김을 풂
 * @param {string|null} [input.to=null] remove 의 넘겨받을 역할(꼭)
 * @param {string|null} [input.harness=null] add · harness 의 역할 정의 이름. harness 에서 null 이면 지움
 * @param {string|null} [input.about=null] add · about 의 하는 일. about 에서 null 이면 지움
 * @param {{by: string|null, via: string, session?: string|null, at: string}} ctx 한 일의 자리
 * @returns {{config?: object, tickets: object[], events: object[], answer: object}} answer 는
 *   {person, before, people, moved, sameInitial?, kept?, listening}. before 는 바꾸기 전 줄(새로 더하면 null),
 *   kept 는 같은 값을 다시 저장해 기록만 남긴 칸('harness' · 'about'), listening 은 이 역할로 듣는 중인 대화가 있나
 */
export function changePeople(state, input, ctx) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('bad_request', t('err.body.notObject'));
  for (const key of Object.keys(input)) if (!FIELDS.includes(key)) fail('invalid_field', t('err.field.unknown', { key }), { field: key });
  const { action, id, name, host = null, to = null } = input;
  if (!ACTIONS.includes(action)) fail('bad_request', t('err.people.action', { actions: ACTIONS.join(', ') }));
  const before = state.config.people;
  const old = before.find((p) => p.id === id);
  const bad = (reason, message) => fail('invalid_field', message, { field: 'people', reason });
  // 빈 칸(null)은 줄에서 뺌
  const compact = (person) => Object.fromEntries(Object.entries(person).filter(([, value]) => value != null));
  const set = (patch) => before.map((p) => (p.id === id ? compact({ ...p, ...patch }) : p));
  // 몸통의 역할 정의 · 하는 일(없으면 null: 지움). 꼴이 틀리면 harness_format · about_format
  const harnessIn = () => (input.harness == null ? null : harnessOf(input.harness) ?? bad('harness_format', t('err.people.harnessFormat', { value: lineText(input.harness, 80) })));
  const aboutIn = () => (input.about == null ? null : aboutOf(input.about) ?? bad('about_format', t('err.people.aboutFormat')));
  // 이 역할이 대신 받고 있는 역할들(맡기기 · 빼기를 막음)
  const hosted = before.filter((p) => p.host === id && !p.handover).map((p) => p.id);
  let after;
  if (action === 'add') {
    if (typeof id !== 'string' || !ID.test(id)) bad('id_format', idProblem(id));
    if (RESERVED.includes(id)) bad('id_reserved', idProblem(id));
    if (old && !old.handover) bad('id_taken', t('err.people.taken', { id }));
    if (!isName(name)) bad('name_format', nameProblem(id));
    const [harness, about] = [harnessIn(), aboutIn()];
    after = old ? set({ name: name.trim(), handover: null, host, harness, about })
      : [...before, compact({ id, name: name.trim(), kind: 'ai', color: nextSlot(before), host, harness, about })];
  } else {
    if (!old || old.kind !== 'ai') fail('not_found', t('err.people.missing', { id }), { reason: 'id_unknown' });
    if (old.handover) bad('id_removed', t('err.people.removed', { id }));
    if (action === 'rename') {
      if (!isName(name)) bad('name_format', nameProblem(id));
      after = set({ name: name.trim() });
    } else if (action === 'host') {
      after = set({ host });
    } else if (action === 'harness') {
      after = set({ harness: harnessIn() });
    } else if (action === 'about') {
      after = set({ about: aboutIn() });
    } else {
      if (!before.some((p) => p.kind === 'ai' && !p.handover && p.id !== id)) bad('last_ai', t('err.people.lastAi'));
      if (hosted.length) bad('hosting', t('err.people.hosting', { id, hosted: hosted.join(', ') }));
      if (to == null) bad('handover_missing', t('err.people.handoverMissing'));
      // 이 역할로 넘겨져 있던 뺀 역할도 새로 넘겨받는 역할로(넘김은 한 걸음)
      after = set({ handover: to, host: null }).map((p) => (p.handover === id ? { ...p, handover: to } : p));
    }
  }
  // 설정 검사에 걸린 까닭: 바꾸기 전 참여자가 이미 틀렸으면(손으로 고친 설정. 서버는 그런 설정으로 안 뜸) people_invalid,
  // 아니면 이 몸통 탓이라 빼기는 넘겨받을 역할, 더하기 · 맡기기는 맡을 역할(맡기려는 역할이 다른 역할을 대신 받고 있으면 hosting)
  const problem = checkPeople(after);
  if (problem) bad(checkPeople(before) ? 'people_invalid' : action === 'remove' ? 'handover_invalid' : hosted.length ? 'hosting' : 'host_invalid', problem);

  const config = { ...state.config, people: after };
  const envelope = (type, ticket, data) => ({ at: ctx.at, type, ticket, by: ctx.by ?? null, via: ctx.via, session: ctx.session ?? null, to: null, wake: 'none', data });
  const tickets = action === 'remove'
    ? Object.values(state.tickets).filter((t) => t.owner === id && !t.archivedAt && kindOf(state.config, t.status) !== 'done')
      .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true })).map((t) => ({ ...t, owner: to }))
    : [];
  const person = after.find((p) => p.id === id);
  const initial = (text) => Array.from(text)[0];
  const sameInitial = after.filter((p) => p.kind === 'ai' && !p.handover && p.id !== id && initial(p.name) === initial(person.name)).map((p) => p.id);
  // 같은 값으로 다시 바꾼 것(빼기 · 더하기는 늘 바뀜)은 설정 쓰기도 기록도 없이 답만. 다만 역할 정의 · 하는 일을 같은 값으로 다시 저장했는데
  // 그 값이 이 컴퓨터에서 저장한 값이 아니면(받은 보드 · 손으로 고친 설정) 설정은 그대로 두고 기록만 남김(kept): 그 뒤로 역할 줄에 실림.
  // 견주기는 규격의 칸 가운데 글 값으로(knownPeople), 기록에는 그 값을 칸마다 한도까지(recordRows, kept 의 번호도): 줄 안의 모르는 칸은 바꾸지 않고 설정 파일에만 남김
  const [was, now] = [knownPeople(before), knownPeople(after)];
  const unchanged = JSON.stringify(now) === JSON.stringify(was);
  const kept = NOTE_FIELDS.includes(action) && unchanged && person[action] != null && !isSaved(state, person, action) ? action : null;
  return {
    ...(!unchanged && { config }),
    tickets,
    events: unchanged && !kept ? []
      : [envelope('config.changed', null, { people: [recordRows(was), recordRows(now)], ...(kept && { kept: { id: recordText('id', id), field: kept } }) }),
        ...tickets.map((t) => envelope('ticket.assigned', t.id, { from: id, to }))],
    answer: {
      person, before: old ?? null, people: after, moved: tickets.map((t) => t.id),
      ...(action === 'add' && sameInitial.length && { sameInitial }),
      ...(kept && { kept }),
      listening: state.listeners.some((l) => l.as === id && l.state === 'listening'),
    },
  };
}
