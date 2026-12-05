/* 보드 설정 바꾸기(보드 설정 쪽의 언어 · 칸과 끝난 일 · 스프린트 · 먼저 묻기 · 알리기와 점검 · 이 컴퓨터의 설정): 화면용 순수 함수(DOM 도 서버도 모름).
   칸 수 · 종류마다의 수, 스프린트의 이름 · 날짜 · 겹침은 서버(src/core/statuses.js 의 checkStatuses, src/core/sprints.js 의 sprintProblem)와 같은 규칙이라
   시험이 같은 표로 두 쪽을 봄. 칸 · 단계 이름의 12자 · 겹침은 화면만 봄.
   주고받는 꼴은 PATCH /api/config 의 몸통(보낸 칸만 바꿈, dryRun 이면 쓰지 않고 답만)과 답, GET /api/config 의 답.
   보드에서 온 글(칸 · 단계 · 스프린트 이름)은 shownName 으로 안 보이는 글자를 빼고, 부르는 쪽이 글로만 넣음. 화면 글은 언어 묶음(settings.*) */
import { t, LANGS } from './i18n.js';
import { isoDate, ownEntry, personOf, shownName, sprintSpan, statusesOf, timeLabel } from './model.js';
import { nameLength, NAME_MAX, unseenIssue } from './roles.js';

/* ── 값 읽기 ─────────────────────────────────────────── */

/* 설정 쪽이 쓰는 설정 칸(GET /api/config 의 답과 같은 이름) */
const FIELDS = ['spec', 'lang', 'levels', 'statuses', 'notices', 'wake', 'check', 'content', 'sprints'];

/**
 * 설정 쪽이 그릴 설정: GET /api/config 의 답, 없으면(옛 서버) 보드 답의 설정 칸(숫자 셋은 모름).
 * @param {object|null} board 보드 답
 * @param {object|null} config GET /api/config 의 답
 * @returns {{lang?: string, levels: object[], statuses: object[], notices: object, wake?: object, check?: object, content?: object}}
 */
export function settingsOf(board, config) {
  if (config) return config;
  return { lang: board?.lang, levels: board?.levels ?? [], statuses: statusesOf(board), notices: board?.notices ?? {} };
}

/**
 * 쓴 답을 지금 설정에 얹음(실시간 줄로 다시 읽기 전에 고른 것이 되돌아 보이지 않게). 답에 든 설정 칸만.
 * @param {object|null} config 지금 설정
 * @param {object} answer PATCH /api/config 의 답
 * @returns {object|null}
 */
export const mergeAnswer = (config, answer) => (config ? { ...config, ...Object.fromEntries(FIELDS.filter(field => answer?.[field] !== undefined).map(field => [field, answer[field]])) } : config);

/** 칸 · 단계 이름(그리는 이름: 안 보이는 글자를 빼고 64자까지). 글이 아니면 번호 */
export const nameOf = item => (typeof item?.name === 'string' ? shownName(item.name) : String(item?.id ?? ''));
/** 단계 이름을 잇는 글(마일스톤 › epic › feature › task) */
export const LEVEL_SEP = ' › ';
const firstName = (statuses, kind) => {
  const status = statuses.find(s => s.kind === kind);
  return status ? nameOf(status) : '';
};
const columnName = (statuses, id) => nameOf(statuses.find(s => s.id === id) ?? { id });

/* 번호 목록(카드 · 일): 번호 차례, 6개까지(넘으면 …). 빼기 확인 창과 같음 */
const SHOWN_IDS = 6;
const byNumber = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true });
const idsText = ids => {
  const sorted = [...ids].sort(byNumber);
  return sorted.length > SHOWN_IDS ? `${sorted.slice(0, SHOWN_IDS).join(t('word.listSep'))} …` : sorted.join(t('word.listSep'));
};

/* ── 먼저 묻기 넷 ────────────────────────────────────── */

export const ASKS = ['cascadeDates', 'shrinkOutside', 'rejectReason', 'evidenceForReview'];

/**
 * 켜고 끄기에 보일 값: 지금 서버가 도는 대로. 셋은 ask 일 때만 묻고, 되돌릴 때(rejectReason)는 off 가 아니면 물음(파일의 notify 포함).
 * @param {string} kind ASKS 의 하나
 * @param {*} value 설정의 값
 * @returns {boolean}
 */
export const askOn = (kind, value) => (kind === 'rejectReason' ? value !== 'off' : value === 'ask');

/** 켜고 끄기의 몸통: 켬 ask, 끔 off */
export const askBody = (kind, on) => ({ notices: { [kind]: on ? 'ask' : 'off' } });

/* ── 숫자 셋(알리기와 점검) ─────────────────────────────── */

/* 설정마다: 묶음 이름, 고르는 상자의 값(쓰는 길의 범위 안), 기본값, 쓰는 길의 범위 */
export const NUMBERS = {
  debounceMs: { group: 'wake', choices: [0, 1000, 3000, 10000, 30000, 60000], base: 3000, min: 0, max: 60000 },
  everyEdits: { group: 'check', choices: [0, 5, 10, 20, 50, 100], base: 10, min: 0, max: 1000 },
  maxBytes: { group: 'content', choices: [262144, 524288, 1048576, 2097152, 5242880, 10485760], base: 1048576, min: 65536, max: 10485760 },
};

/** 숫자 하나의 몸통: {wake: {debounceMs}} 처럼 그 묶음 안 */
export const numberBody = (field, value) => ({ [NUMBERS[field].group]: { [field]: value } });

/**
 * 크기 글(서버의 점검 글과 같은 셈): 1MB 아래는 KB 로 올림, 1MB 부터는 MB 소수 첫째 자리.
 * @param {number} bytes
 * @returns {string} '512KB' · '1.5MB'
 */
export const sizeText = bytes => (bytes >= 1024 * 1024 ? `${+(bytes / (1024 * 1024)).toFixed(1)}MB` : `${Math.ceil(bytes / 1024)}KB`);

/* 값 하나의 글: 기다림은 바로 · n초(소수 둘째 자리까지) · n분, 점검은 끔 · n건마다, 한도는 크기 */
function numberText(field, value) {
  if (field === 'debounceMs') {
    if (value === 0) return t('settings.wake.instant');
    return value % 60000 === 0 ? t('settings.wake.minutes', { n: value / 60000 }) : t('settings.wake.seconds', { n: +(value / 1000).toFixed(2) });
  }
  if (field === 'everyEdits') return value === 0 ? t('settings.wake.off') : t('settings.wake.everyN', { n: value });
  return sizeText(value);
}

/**
 * 고르는 상자의 선택지: 정해 둔 값(기본값 글 뒤에 '(기본)'), 목록에 없는 값이면 맨 위에 '지금 값: …'(골라진 채로).
 * @param {'debounceMs'|'everyEdits'|'maxBytes'} field
 * @param {*} value 설정의 값
 * @returns {{value: number, label: string, selected: boolean}[]|null} 값이 수가 아니면(옛 서버가 안 줌) null
 */
export function numberChoices(field, value) {
  if (!Number.isFinite(value)) return null;
  const { choices, base } = NUMBERS[field];
  const list = choices.map(choice => ({
    value: choice, selected: choice === value,
    label: choice === base ? t('settings.wake.default', { value: numberText(field, choice) }) : numberText(field, choice),
  }));
  return choices.includes(value) ? list : [{ value, label: t('settings.wake.now', { value: numberText(field, value) }), selected: true }, ...list];
}

/* ── 칸 고치기 판 ─────────────────────────────────────── */

const KINDS = ['todo', 'doing', 'review', 'done'];
/* 종류마다 칸 수 [최소, 최대], 칸 수 3~7(서버 src/core/statuses.js 와 같은 수) */
const COUNTS = { todo: [1, 7], doing: [1, 7], review: [0, 1], done: [1, 1] };
const MIN_COLUMNS = 3;
const MAX_COLUMNS = 7;
const KIND_TEXT = { todo: 'word.kind.todo', doing: 'word.kind.doing', review: 'word.kind.review', done: 'word.kind.done' };

/** 칸 종류의 이름(시작 전 · 하는 중 · 사람 확인 · 끝남). 모르는 종류는 그대로 */
export const kindText = kind => { const key = ownEntry(KIND_TEXT, kind); return key ? t(key) : String(kind); };

/**
 * 판의 줄: 보드의 칸마다 하나. key 는 판 안의 이름(있던 칸은 번호, 새 칸은 번호가 될 수 없는 '+n'),
 * removed 는 뺄 칸, moveTo 는 뺄 칸의 카드를 옮길 줄의 key.
 * @param {object[]} statuses 설정의 칸
 * @returns {{key: string, id: string|null, name: string, kind: string, removed: boolean, moveTo: string|null}[]}
 */
export const draftOf = statuses => statuses.map(({ id, name, kind }) => ({ key: id, id, name: typeof name === 'string' ? name : '', kind, removed: false, moveTo: null }));

const keptRows = rows => rows.filter(row => !row.removed);
/** 새 칸(아직 번호가 없는 줄) */
export const isNew = row => row.id === null;

/* 뺄 칸의 처음 옮길 칸: 같은 종류의 첫 남는 칸(사람 확인 칸이면 첫 하는 중 칸), 없으면 첫 남는 칸 */
function defaultMoveTo(rows, row) {
  const kept = keptRows(rows).filter(other => other.key !== row.key);
  const kind = row.kind === 'review' ? 'doing' : row.kind;
  return (kept.find(other => other.kind === kind) ?? kept[0])?.key ?? null;
}

/** 칸 더하기: 끝남 칸 바로 앞에 새 줄(이름 빈 칸, 종류 하는 중) */
export function addColumn(rows) {
  const n = Math.max(0, ...rows.filter(isNew).map(row => Number(row.key.slice(1)))) + 1;
  const at = rows.findIndex(row => row.kind === 'done' && !row.removed);
  const next = [...rows];
  next.splice(at < 0 ? rows.length : at, 0, { key: `+${n}`, id: null, name: '', kind: 'doing', removed: false, moveTo: null });
  return next;
}

/** 빼기: 새 칸은 줄째 사라지고, 있던 칸은 뺄 칸(옮길 칸은 처음 값). 그 칸을 옮길 칸으로 고른 다른 뺄 칸은 다시 처음 값으로 */
export function removeColumn(rows, key) {
  const row = rows.find(r => r.key === key);
  if (!row) return rows;
  let next = isNew(row) ? rows.filter(r => r.key !== key) : rows.map(r => (r.key === key ? { ...r, removed: true } : r));
  next = next.map(r => (r.removed && (r.key === key || r.moveTo === key) ? { ...r, moveTo: defaultMoveTo(next, r) } : r));
  return next;
}

/** 되살리기: 뺄 칸을 남는 칸으로 */
export const restoreColumn = (rows, key) => rows.map(row => (row.key === key ? { ...row, removed: false, moveTo: null } : row));

/** 차례: 위(-1) · 아래(1)의 줄과 자리를 바꿈. 맨 위의 위 · 맨 아래의 아래는 그대로 */
export function moveColumn(rows, key, step) {
  const at = rows.findIndex(row => row.key === key);
  const to = at + step;
  if (at < 0 || to < 0 || to >= rows.length) return rows;
  const next = [...rows];
  [next[at], next[to]] = [next[to], next[at]];
  return next;
}

/** 줄 하나 고치기: name · kind(새 칸) · moveTo(뺄 칸) */
export const setColumn = (rows, key, patch) => rows.map(row => (row.key === key ? { ...row, ...patch } : row));

/**
 * 새 칸의 번호(사람에게 안 보임): 그 종류 이름이 비어 있으면 그 이름, 아니면 종류 + 2부터 빈 수. 뺄 칸의 번호도 쓴 것으로 셈
 * (빼는 칸의 카드가 같은 번호의 새 칸에 그대로 남지 않게).
 * @param {object[]} rows 판의 줄
 * @returns {Map<string, string>} 새 줄의 key → 번호(판의 차례)
 */
export function newColumnIds(rows) {
  const used = new Set(rows.filter(row => !isNew(row)).map(row => row.id));
  const ids = new Map();
  for (const row of rows.filter(isNew)) {
    let id = row.kind;
    for (let n = 2; used.has(id); n++) id = `${row.kind}${n}`;
    used.add(id);
    ids.set(row.key, id);
  }
  return ids;
}

/**
 * 칸 몸통: 남는 칸(판의 차례, 이름은 앞뒤 빈칸을 뺌)과 빼는 칸마다 옮길 칸(빼는 칸이 없으면 moves 없음).
 * 빼는 칸에는 보이는 카드가 없어도 늘 moves 를 둠(보관한 카드만 있을 때 서버가 moves_needed 로 거절하지 않게).
 * @param {object[]} rows 판의 줄
 * @returns {{statuses: object[], moves?: Object<string, string>}}
 */
export function columnsBody(rows) {
  const ids = newColumnIds(rows);
  const idOf = key => { const row = rows.find(r => r.key === key); return row ? row.id ?? ids.get(row.key) : null; };
  const statuses = keptRows(rows).map(row => ({ id: idOf(row.key), name: row.name.trim(), kind: row.kind }));
  const removed = rows.filter(row => row.removed);
  return removed.length ? { statuses, moves: Object.fromEntries(removed.map(row => [row.id, idOf(row.moveTo)])) } : { statuses };
}

/**
 * 칸 수 · 종류마다의 수(서버의 칸 검사 가운데 수 규칙): 3~7개, 시작 전 · 하는 중 1개 이상, 사람 확인 0~1개, 끝남 1개.
 * @param {{kind: string}[]} statuses
 * @returns {string|null} 걸린 것('count' 나 종류 이름), 맞으면 null
 */
export function columnsRule(statuses) {
  if (statuses.length < MIN_COLUMNS || statuses.length > MAX_COLUMNS) return 'count';
  for (const kind of KINDS) {
    const n = statuses.filter(status => status.kind === kind).length;
    if (n < COUNTS[kind][0] || n > COUNTS[kind][1]) return kind;
  }
  return null;
}

/**
 * 이름 하나(칸 · 단계, 화면만 봄): 앞뒤 빈칸을 뺀 1~12자(역할 이름과 같은 셈), 다른 것과 겹치지 않음.
 * 안 보이는 글자는 역할 이름 칸과 같은 셈(roles.js 의 unseenIssue): 빼고 남는 글이 없으면 빈 이름, 못 넣는 글자가 섞여 있으면 막음
 * @param {*} name 적은 이름
 * @param {*[]} [others=[]] 견줄 다른 이름들
 * @returns {'empty'|'unsafe'|'long'|'same'|null} 빈 칸은 글 없이 [저장]만 막음
 */
export function nameIssue(name, others = []) {
  const unseen = unseenIssue(name);
  if (unseen) return unseen;
  const text = String(name ?? '').trim();
  if (nameLength(text) > NAME_MAX) return 'long';
  return others.some(other => String(other ?? '').trim() === text) ? 'same' : null;
}

/** 남는 칸마다 이름의 까닭(뺄 칸은 빼고 견줌: 같은 이름으로 빼고 더하기는 됨) */
export function columnIssues(rows) {
  const kept = keptRows(rows);
  return new Map(kept.map(row => [row.key, nameIssue(row.name, kept.filter(other => other.key !== row.key).map(other => other.name))]));
}

/**
 * 줄의 [빼기]: 끝남 칸은 단추 없음(none), 하나뿐인 시작 전 · 하는 중 칸과 사람이 승인하는 동안의 사람 확인 칸은 막음(blocked).
 * @param {object[]} rows 판의 줄
 * @param {object} row 그 줄
 * @param {string} approveMode 지금 끝난 일의 확인 방식
 * @returns {'none'|'blocked'|'ok'}
 */
export function removeState(rows, row, approveMode) {
  if (row.kind === 'done') return 'none';
  if (row.kind === 'review') return approveMode === 'ask' ? 'blocked' : 'ok';
  return keptRows(rows).filter(other => other.kind === row.kind).length > 1 ? 'ok' : 'blocked';
}

/** 새 칸이 고를 종류: 시작 전 · 하는 중, 사람 확인은 다른 남는 칸에 없을 때만(끝남은 꼭 하나라 없음) */
export const addKinds = (rows, row) => (keptRows(rows).some(other => other.key !== row.key && other.kind === 'review') ? ['todo', 'doing'] : ['todo', 'doing', 'review']);

/** 칸 더하기를 누를 수 있나: 남는 칸이 7개 아래 */
export const canAdd = rows => keptRows(rows).length < MAX_COLUMNS;

/**
 * [저장]을 누를 수 있나: 이름이 다 맞고, 칸 수 · 종류마다의 수가 맞고, 판을 연 때와 다름(이름은 앞뒤 빈칸을 빼고 견줌).
 * @param {object[]} rows 판의 줄
 * @param {object[]} statuses 판을 연 때의 칸
 * @returns {boolean}
 */
export function columnsReady(rows, statuses) {
  const body = columnsBody(rows);
  if ([...columnIssues(rows).values()].some(Boolean) || columnsRule(body.statuses)) return false;
  return JSON.stringify(body) !== JSON.stringify({ statuses: statuses.map(({ id, name, kind }) => ({ id, name: typeof name === 'string' ? name.trim() : name, kind })) });
}

/* ── 단계 이름 판 ─────────────────────────────────────── */

/** 단계마다 이름의 까닭(칸 이름과 같은 검사) */
export const levelIssues = names => names.map((name, i) => nameIssue(name, names.filter((_, j) => j !== i)));

/** 단계 몸통: 번호 · 차례 · 수는 그대로, 이름만(앞뒤 빈칸을 뺌) */
export const levelsBody = (levels, names) => ({ levels: levels.map((level, i) => ({ id: level.id, name: String(names[i] ?? '').trim() })) });

/* ── 스프린트 판 ──────────────────────────────────────── */

/* 스프린트 날짜: 서버(src/core/forms.js 의 isDay)와 같은 셈. YYYY-MM-DD 이고 달력에 있는 날, 1970~2200년 */
const isSprintDay = value => typeof value === 'string' && value.length === 10 && Boolean(isoDate(value)) && value >= '1970-01-01' && value <= '2200-12-31';
const datedRow = row => isSprintDay(row.start) && isSprintDay(row.due) && row.start <= row.due;
/* 'YYYY-MM-DD' 의 n 날 뒤(UTC 자정으로 읽어 서머타임에도 그 날), 두 날 사이의 날 수 */
const dayAfter = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

/**
 * 판을 연 때의 스프린트(번호 · 이름 · 시작 · 끝만, 서버의 차례): 그사이 바뀜을 견주고 쓰기에 base 로 실음.
 * @param {*} sprints GET /api/config 의 sprints. 배열이 아니면 빈 목록
 * @returns {{id: *, name: *, start: *, due: *}[]}
 */
export const plainSprints = sprints => (Array.isArray(sprints) ? sprints : []).map(sprint => ({ id: sprint?.id, name: sprint?.name, start: sprint?.start, due: sprint?.due }));

/**
 * 판의 줄: 스프린트마다 하나. key 는 판 안의 이름(있던 것은 번호, 새 것은 번호가 될 수 없는 '+n'), removed 는 뺄 스프린트,
 * typed 는 이름 칸에 적은 적이 있나(갓 더한 줄의 빈 이름은 글 없이 [저장]만 막음).
 * @param {object[]} sprints plainSprints 의 답
 * @returns {{key: string, id: string|null, name: string, start: string, due: string, removed: boolean, typed: boolean}[]}
 */
export const sprintDraftOf = sprints => sprints.map(({ id, name, start, due }) => ({
  key: id, id, name: typeof name === 'string' ? name : '', start: typeof start === 'string' ? start : '', due: typeof due === 'string' ? due : '', removed: false, typed: false,
}));

/**
 * 스프린트 더하기: 맨 아래에 새 줄(이름 빈 칸). 기간은 가장 늦게 끝나는 스프린트의 다음 날부터(오늘이 더 늦으면 오늘부터) 그 스프린트와 같은 길이,
 * 날짜가 맞는 스프린트가 없으면 오늘부터 7일. 그래서 처음 기간은 남는 스프린트와 겹치지 않음.
 * @param {object[]} rows 판의 줄
 * @param {string} today 오늘 'YYYY-MM-DD'(localDate)
 * @returns {object[]}
 */
export function addSprint(rows, today) {
  const n = Math.max(0, ...rows.filter(isNew).map(row => Number(row.key.slice(1)))) + 1;
  const last = keptRows(rows).filter(datedRow).toSorted((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0)).at(-1);
  const next = last && dayAfter(last.due, 1);
  const start = next && next > today ? next : today;
  return [...rows, { key: `+${n}`, id: null, name: '', start, due: dayAfter(start, last ? daysBetween(last.start, last.due) : 6), removed: false, typed: false }];
}

/** 빼기: 새 줄은 줄째 사라지고, 있던 스프린트는 뺄 스프린트 */
export const removeSprint = (rows, key) => rows.flatMap(row => (row.key !== key ? [row] : isNew(row) ? [] : [{ ...row, removed: true }]));
/** 되살리기: 뺄 스프린트를 남는 스프린트로 */
export const restoreSprint = (rows, key) => rows.map(row => (row.key === key ? { ...row, removed: false } : row));
/** 줄 하나 고치기: name · start · due · typed */
export const setSprint = (rows, key, patch) => rows.map(row => (row.key === key ? { ...row, ...patch } : row));

/* 줄의 까닭 → 글의 열쇠(겹침은 상대를 끼워 따로, 갓 더한 줄의 빈 이름 blank 는 글 없음). 이름의 까닭은 이름 칸을, 그 밖은 날짜 칸을 짚음 */
const SPRINT_TEXT = { empty: 'settings.sprints.nameEmpty', unsafe: 'settings.problem.aboutUnsafe', long: 'settings.problem.tooLong', date: 'settings.sprints.dateMissing', order: 'settings.sprints.order' };
const NAME_KINDS = ['blank', 'empty', 'unsafe', 'long'];
/** 까닭이 짚는 칸: 'name' 이나 'dates' */
export const sprintField = problem => (NAME_KINDS.includes(problem?.kind) ? 'name' : 'dates');

/**
 * 남는 줄마다 첫 까닭(서버 src/core/sprints.js 의 sprintProblem 과 같은 규칙): 이름(앞뒤 빈칸을 뺀 1~12자 한 줄, 안 보이는 글자 없이) → 날짜(그 꼴) →
 * 차례(시작 ≤ 끝) → 겹침(끝 날도 기간에 듦, 맞닿은 날도 겹침). 갓 더해 아직 안 적은 줄의 빈 이름은 blank(글 없이 [저장]만 막음, 날짜 · 겹침의 까닭이 있으면 그것).
 * 뺄 스프린트는 견주지 않음(그 기간에 새 스프린트를 넣는 것은 됨). 겹침의 상대는 날짜가 맞는 줄을 한 번만 거른 목록에서 찾음(줄이 많아도 날짜를 다시 읽지 않게).
 * @param {object[]} rows 판의 줄
 * @returns {Map<string, {kind: string, other?: string}|null>} 남는 줄의 key → 까닭(겹침은 상대 줄의 key), 없으면 null
 */
export function sprintIssues(rows) {
  const kept = keptRows(rows);
  const dated = kept.filter(datedRow);
  return new Map(kept.map(row => {
    const name = nameIssue(row.name);
    const quiet = name === 'empty' && isNew(row) && !row.typed;
    const dates = !isSprintDay(row.start) || !isSprintDay(row.due) ? 'date' : row.start > row.due ? 'order' : null;
    const other = dates ? null : dated.find(item => item !== row && item.start <= row.due && row.start <= item.due);
    const kind = (!quiet && name) || dates || (other && 'overlap') || (quiet ? 'blank' : null);
    return [row.key, kind && { kind, ...(kind === 'overlap' && { other: other.key }) }];
  }));
}

/**
 * 줄 아래 한 줄의 글. 겹침은 상대 스프린트의 이름과 기간("기간이 2주차(12-04 ~ 12-10)와 겹쳐요"), 상대의 이름이 비었으면 기간만.
 * @param {object} row 그 줄
 * @param {{kind: string, other?: string}|null} problem sprintIssues 의 값
 * @param {object[]} rows 판의 줄(겹친 상대를 찾음)
 * @returns {string} 까닭이 없거나 blank 면 ''
 */
export function sprintIssueText(row, problem, rows) {
  if (problem?.kind === 'overlap') {
    const other = rows.find(item => item.key === problem.other);
    if (!other) return '';
    const name = shownName(other.name.trim());
    return name ? t('settings.sprints.overlap', { name, span: sprintSpan(other) }) : t('settings.sprints.overlapUnnamed', { span: sprintSpan(other) });
  }
  const key = ownEntry(SPRINT_TEXT, problem?.kind);
  return key ? t(key, { max: NAME_MAX, n: nameLength(row.name) }) : '';
}

/**
 * 스프린트 몸통: 남는 줄(판의 차례, 새 스프린트는 번호 없이, 이름은 앞뒤 빈칸을 뺌). 서버가 시작 차례로 놓고 새 번호를 매김.
 * @param {object[]} rows 판의 줄
 * @returns {{sprints: {id?: string, name: string, start: string, due: string}[]}}
 */
export const sprintsBody = rows => ({ sprints: keptRows(rows).map(row => ({ ...(isNew(row) ? {} : { id: row.id }), name: row.name.trim(), start: row.start, due: row.due })) });

/**
 * [저장]을 누를 수 있나: 남는 줄에 까닭이 없고, 판을 연 때와 다름(이름은 앞뒤 빈칸을 빼고 견줌).
 * @param {object[]} rows 판의 줄
 * @param {object[]} base 판을 연 때의 스프린트(plainSprints)
 * @returns {boolean}
 */
export function sprintsReady(rows, base) {
  if ([...sprintIssues(rows).values()].some(Boolean)) return false;
  const opened = base.map(({ id, name, start, due }) => ({ id, name: typeof name === 'string' ? name.trim() : name, start, due }));
  return JSON.stringify(sprintsBody(rows).sprints) !== JSON.stringify(opened);
}

/* 판을 연 때의 스프린트 이름(뺄 스프린트의 확인 창): 그리는 이름, 없으면 번호 */
const sprintNameOf = (base, id) => { const sprint = base.find(item => item.id === id); return typeof sprint?.name === 'string' ? shownName(sprint.name) : String(id ?? ''); };

/**
 * 빼기 확인 창(미리 묻기의 답에 스프린트 없는 일로 돌아갈 카드가 있을 때만): 뺄 스프린트마다 한 줄(보이는 카드 수와 번호, 보관한 카드만이면 그 수,
 * 카드가 없으면 빼기만), 보이는 카드와 함께 돌아가는 보관한 카드, 끝에 보조 글자 한 줄.
 * @param {{cleared?: {id: string, from: string, archived?: boolean}[]}} answer 미리 묻기의 답
 * @param {object[]} rows 판의 줄
 * @param {object[]} base 판을 연 때의 스프린트(뺄 스프린트의 이름)
 * @returns {{lines: string[], note: string}|null} 돌아갈 카드가 없으면 null(창 없이 씀)
 */
export function sprintsConfirm(answer, rows, base) {
  const cleared = Array.isArray(answer?.cleared) ? answer.cleared : [];
  if (!cleared.length) return null;
  const lines = [];
  for (const row of rows.filter(r => r.removed)) {
    const name = sprintNameOf(base, row.id);
    const mine = cleared.filter(item => item?.from === row.id);
    const shown = mine.filter(item => !item.archived).map(item => item.id);
    const archived = mine.length - shown.length;
    lines.push(shown.length ? t('settings.sprints.confirmCards', { name, n: shown.length, ids: idsText(shown) })
      : archived ? t('settings.sprints.confirmArchivedOnly', { name, n: archived }) : t('settings.confirm.removeOnly', { name }));
    if (shown.length && archived) lines.push(t('settings.sprints.confirmArchived', { n: archived }));
  }
  return { lines, note: t('settings.sprints.confirmNote') };
}

/**
 * 스프린트를 바꾼 끝난 한 줄: 스프린트 없는 일로 돌아간 카드가 있으면 그 수(보관한 것도).
 * @param {{cleared?: object[]}} answer 쓴 답
 * @returns {string}
 */
export function sprintsDone(answer) {
  const n = Array.isArray(answer?.cleared) ? answer.cleared.length : 0;
  return [t('settings.sprints.done'), n ? t('settings.sprints.doneCleared', { n }) : ''].filter(Boolean).join(' ');
}

/* 줄 하나를 짚는 서버의 거절(details.index 는 보낸 목록 = 남는 줄의 몇째, 겹침은 details.other 도) */
const ROW_REASONS = ['sprint_name', 'sprint_dates', 'sprint_overlap'];

/**
 * 서버가 줄 하나를 짚어 거절한 것을 그 줄 아래 한 줄로: 겹침은 상대 줄을 끼운 글, 그 밖은 화면의 검사가 같은 줄 · 같은 칸에서 본 까닭의 글
 * (갓 더한 줄의 빈 이름도 '이름을 적어 주세요'), 그것도 없으면 서버의 글.
 * @param {{details?: {field?: string, reason?: string, index?: number, other?: number}, message?: string}} error api.js 가 던진 오류
 * @param {object[]} rows 보낸 판의 줄
 * @returns {{key: string, field: 'name'|'dates', text: string}|null} 줄을 짚지 않은 거절이면 null(판 아래 한 줄로)
 */
export function sprintRefusal(error, rows) {
  const { field, reason, index, other } = error?.details ?? {};
  const kept = keptRows(rows);
  const row = field === 'sprints' && ROW_REASONS.includes(reason) && Number.isInteger(index) ? kept[index] : null;
  if (!row) return null;
  const at = reason === 'sprint_name' ? 'name' : 'dates';
  const mate = reason === 'sprint_overlap' && Number.isInteger(other) ? kept[other] : null;
  const found = sprintIssues(rows).get(row.key);
  const mine = found?.kind === 'blank' ? { kind: 'empty' } : found;
  const text = mate ? sprintIssueText(row, { kind: 'overlap', other: mate.key }, rows) : mine && sprintField(mine) === at ? sprintIssueText(row, mine, rows) : '';
  return { key: row.key, field: at, text: text || error.message || '' };
}

/* ── 확인 창과 끝난 한 줄 ─────────────────────────────── */

/**
 * 확인 창을 거쳐 쓰기: 미리 물은 답으로 확인 창(contentOf 가 null 이면 창 없이 씀). 고른 뒤 쓰기 직전에 한 번 더 미리 물어,
 * 확인 창이 떠 있는 사이 다른 곳(AI 의 명령 · 다른 탭)이 바꿔 일어날 일이 달라졌으면 새 답으로 다시 물음(본 적 없는 일을 쓰지 않게).
 * stale 은 쓰기 바로 앞의 마지막 확인(판을 연 때의 칸 · 단계가 그사이 바뀌었으면 true: 쓰지 않음).
 * @param {{preview: () => Promise<object>, contentOf: (answer: object) => object|null, ask: (content: object) => Promise<boolean>,
 *   write: () => Promise<object>, stale?: () => Promise<boolean>}} p
 * @returns {Promise<object|null>} 쓴 답. 그만뒀거나 그사이 바뀌었으면 null
 */
export async function confirmWrite({ preview, contentOf, ask, write, stale = async () => false }) {
  let shown = null;
  for (;;) {
    const content = contentOf(await preview());
    if (!content || (shown && JSON.stringify(content) === JSON.stringify(shown))) return (await stale()) ? null : write();
    if (!(await ask(content))) return null;
    shown = content;
  }
}

/**
 * 설정 바꾸기 한 번(쓰기 · 미리 묻기). 칸 · 단계 판의 저장은 몸통에 판을 연 때 읽은 값(base: {statuses} · {levels})을 실음:
 * 서버가 그사이 바뀐 것을 보면 409 conflict(columns_changed · levels_changed)로 거절. base 를 모르는 서버(모르는 칸으로 거절)면
 * base 를 빼고 한 번 더 보냄(그때는 쓰기 직전의 다시 읽기만 그사이 바뀜을 막음)
 * @param {(body: object) => Promise<object>} send PATCH /api/config
 * @param {object} body 몸통
 * @returns {Promise<object>} 답
 */
export async function sendBase(send, body) {
  try {
    return await send(body);
  } catch (error) {
    if (body.base === undefined || error?.details?.field !== 'base' || error.details.reason !== 'unknown_field') throw error;
    const { base, ...rest } = body;
    return send(rest);
  }
}

const MODE_TEXT = { ask: 'word.approve.ask', notify: 'word.approve.notify', off: 'word.approve.off' };
/** 끝난 일의 확인 방식의 이름(사람이 승인 · 자동으로 끝내고 보고 · 자동으로 끝내기만). 모르는 값은 그대로 */
export const modeText = mode => { const key = ownEntry(MODE_TEXT, mode); return key ? t(key) : String(mode); };

/**
 * 칸 확인 창(미리 묻기의 답에 옮겨 갈 카드가 있을 때만): 빼는 칸마다 한 줄(보이는 카드 수와 번호, 옮길 칸),
 * 그 칸의 보관한 카드, 더하는 칸마다 한 줄, 끝에 보조 글자 한 줄.
 * @param {{statuses: object[], moved: {id: string, from: string, to: string, archived?: boolean}[]}} answer 미리 묻기의 답(바뀐 뒤의 칸)
 * @param {object[]} rows 판의 줄
 * @param {object[]} base 판을 연 때의 칸(빼는 칸의 이름)
 * @returns {{lines: string[], note: string}|null} 옮겨 갈 카드가 없으면 null(창 없이 씀)
 */
export function columnsConfirm(answer, rows, base) {
  const moved = answer?.moved ?? [];
  if (!moved.length) return null;
  const after = answer.statuses ?? [];
  const lines = [];
  for (const row of rows.filter(r => r.removed)) {
    const name = columnName(base, row.id);
    const mine = moved.filter(move => move.from === row.id);
    const shown = mine.filter(move => !move.archived).map(move => move.id);
    const archived = mine.length - shown.length;
    const to = mine.length ? columnName(after, mine[0].to) : '';
    lines.push(shown.length ? t('settings.confirm.remove', { name, n: shown.length, ids: idsText(shown), to }) : t('settings.confirm.removeOnly', { name }));
    if (archived) lines.push(shown.length ? t('settings.confirm.archived', { n: archived }) : t('settings.confirm.archivedOnly', { n: archived, to }));
  }
  for (const row of rows.filter(isNew)) lines.push(t('settings.confirm.add', { name: shownName(row.name.trim()) }));
  return { lines, note: t('settings.confirm.note') };
}

/**
 * 칸을 바꾼 끝난 한 줄: 옮긴 카드가 있으면 그 수(옮겨 간 칸이 하나면 그 칸 이름).
 * @param {{statuses?: object[], moved?: object[]}} answer 쓴 답
 * @returns {string}
 */
export function columnsDone(answer) {
  const moved = answer?.moved ?? [];
  const targets = [...new Set(moved.map(move => move.to))];
  const tail = !moved.length ? ''
    : targets.length === 1 ? t('settings.editor.doneMoved', { n: moved.length, to: columnName(answer.statuses ?? [], targets[0]) })
      : t('settings.editor.doneMovedMany', { n: moved.length });
  return [t('settings.editor.done'), tail].filter(Boolean).join(' ');
}

/* 머물 일의 한 줄: 남은 사람의 일이 모두 고르기 · 모두 답하기 · 섞임 */
const HELD = { choose: 'settings.confirm.heldChoose', answer: 'settings.confirm.heldAnswer', mixed: 'settings.confirm.heldMixed' };

/**
 * 끝난 일의 확인 창(사람이 승인 → 자동에서 끝날 일이 있을 때만): 끝날 일 한 줄, 머물 일이 있으면 한 줄.
 * @param {{done?: string[], held?: {id: string, waiting?: {kind: string}[]}[]}} answer 미리 묻기의 답
 * @param {'notify'|'off'} mode 고른 방식
 * @param {object[]} statuses 지금 칸(사람 확인 · 끝남 칸의 이름)
 * @returns {string[]|null} 끝날 일이 없으면 null(머물 일만 있으면 그 일들은 그대로라 창 없음)
 */
export function approveConfirm(answer, mode, statuses) {
  const done = answer?.done ?? [];
  if (!done.length) return null;
  const review = firstName(statuses, 'review');
  const lines = [t(mode === 'off' ? 'settings.confirm.approveOff' : 'settings.confirm.approveNotify', {
    mode: modeText(mode), review, n: done.length, ids: idsText(done), done: firstName(statuses, 'done'),
  })];
  const held = answer.held ?? [];
  if (held.length) {
    const kinds = new Set(held.flatMap(item => (item.waiting ?? []).map(wait => wait.kind)));
    const key = kinds.size === 1 && kinds.has('choose') ? HELD.choose : kinds.size === 1 && kinds.has('answer') ? HELD.answer : HELD.mixed;
    lines.push(t(key, { n: held.length, ids: idsText(held.map(item => item.id)), hold: review }));
  }
  return lines;
}

/**
 * 끝난 일의 확인을 바꾼 끝난 한 줄: 끝낸 일이 있으면 그 수.
 * @param {{done?: string[]}} answer 쓴 답
 * @param {string} mode 고른 방식
 * @param {object[]} statuses 지금 칸
 * @returns {string}
 */
export function approveDoneText(answer, mode, statuses) {
  const n = answer?.done?.length ?? 0;
  return [t('settings.approve.done', { mode: modeText(mode) }), n ? t('settings.approve.doneMoved', { n, done: firstName(statuses, 'done') }) : ''].filter(Boolean).join(' ');
}

/**
 * 동그라미 셋의 풀이: 칸 이름을 끼움. 사람 확인 칸이 없으면 '사람이 승인' 자리에 고를 수 없는 까닭.
 * @param {'ask'|'notify'|'off'} mode
 * @param {object[]} statuses 지금 칸
 * @returns {string}
 */
export function approveHelp(mode, statuses) {
  if (mode === 'ask') return statuses.some(s => s.kind === 'review') ? t('settings.approve.askHelp', { review: firstName(statuses, 'review') }) : t('settings.approve.needReview');
  return t(mode === 'off' ? 'settings.approve.offHelp' : 'settings.approve.notifyHelp', { done: firstName(statuses, 'done') });
}

/** 동그라미 셋 아래 한 줄: 머무는 칸은 사람 확인 칸, 없으면 첫 하는 중 칸 */
export const heldNote = statuses => t('settings.approve.held', { hold: firstName(statuses, 'review') || firstName(statuses, 'doing') });

/**
 * 한도 확인 창(줄여서 넘는 파일이 있을 때만).
 * @param {{tooLarge?: number}} answer 미리 묻기의 답
 * @param {number} value 새 한도(바이트)
 * @param {boolean} checkOn 자동 점검이 켜져 있나(바로 점검한다는 한 줄)
 * @returns {{title: string, lines: string[]}|null}
 */
export function sizeConfirm(answer, value, checkOn) {
  const n = answer?.tooLarge;
  if (!Number.isInteger(n) || n < 1) return null;
  const size = sizeText(value);
  return { title: t('settings.confirm.sizeTitle', { size }), lines: [t('settings.confirm.sizeBody', { n, size }), ...(checkOn ? [t('settings.confirm.sizeCheck')] : [])] };
}

/**
 * 언어를 바꾸며 함께 바뀐 이름의 수: 답의 changed 에서 칸 · 단계 · 참여자마다 같은 번호의 이름이 달라진 것.
 * @param {object} [changed={}] 답의 changed(목록은 [전, 후])
 * @returns {number}
 */
export function renamedCount(changed = {}) {
  let n = 0;
  for (const field of ['statuses', 'levels', 'people']) {
    const [before, after] = Array.isArray(changed?.[field]) ? changed[field] : [];
    if (!Array.isArray(before) || !Array.isArray(after)) continue;
    n += after.filter(item => before.some(old => old?.id === item?.id && old.name !== item.name)).length;
  }
  return n;
}

/**
 * 언어를 바꾼 끝난 한 줄(새 언어로 부름): 바꾼 언어, 처음 그대로였던 이름을 바꿨으면 그 수.
 * @param {{lang: string, changed?: object}} answer 쓴 답
 * @returns {string[]}
 */
export function langDone(answer) {
  const n = renamedCount(answer?.changed);
  return [t('settings.lang.done', { lang: ownEntry(LANGS, answer?.lang) ?? String(answer?.lang) }), ...(n ? [t('settings.lang.renamed', { n })] : [])];
}

/* ── 마지막으로 바꾼 참여자 ─────────────────────────────── */

/* 설정 묶음(보드 설정 쪽의 자리) → 그 묶음에 드는 바꿈의 열쇠(설정 바꿈 기록 config.changed 의 data, 바꾼 답의 changed 의 열쇠) */
export const CHANGE_GROUPS = {
  lang: ['lang'], statuses: ['statuses'], levels: ['levels'], approveDone: ['approveDone'], asks: ASKS, numbers: Object.keys(NUMBERS), sprints: ['sprints'],
};

/**
 * 기록의 설정 바꿈(config.changed)을 묶음마다 마지막 것으로 모음. 앞서 모은 것에 이어 모음(기록을 since 로 나눠 읽음).
 * 파일에 있던 기록(origin: 'file')은 그 표시를 옮겨 실음(changedByText 가 줄을 안 닮)
 * @param {object} folded 앞서 모은 것(묶음 → {by, at, seq, origin?})
 * @param {object[]} events GET /api/events 의 답(차례 번호 차례)
 * @returns {object} 새로 모은 것
 */
export function foldChanges(folded, events) {
  const next = { ...folded };
  for (const event of events) {
    const data = event?.type === 'config.changed' ? event.data : null;
    if (!data || typeof data !== 'object') continue;
    for (const [group, keys] of Object.entries(CHANGE_GROUPS)) {
      if (keys.some(key => Object.hasOwn(data, key))) next[group] = { by: event.by ?? null, at: event.at, seq: event.seq, ...(event.origin === 'file' && { origin: 'file' }) };
    }
  }
  return next;
}

/**
 * 묶음마다 마지막 바꿈: GET /api/config 의 lastChange 가 있으면 그것(묶음 이름의 칸, 없으면 그 묶음의 바꿈 열쇠 칸 가운데 차례 번호가 큰 것),
 * 없으면(그 칸을 모르는 서버) 기록에서 모은 것.
 * @param {object|null} config GET /api/config 의 답
 * @param {object} [folded={}] foldChanges 로 모은 것
 * @returns {Object<string, {by: string|null, at: string, seq: number}|undefined>}
 */
export function lastChanges(config, folded = {}) {
  const given = config?.lastChange;
  if (!given || typeof given !== 'object') return folded;
  const newest = (a, b) => (Number(b.seq) || 0) - (Number(a.seq) || 0);
  return Object.fromEntries(Object.entries(CHANGE_GROUPS).map(([group, keys]) => [group,
    [group, ...keys].map(key => ownEntry(given, key)).filter(change => change && typeof change === 'object').sort(newest)[0]]));
}

/**
 * 묶음 옆 한 줄: 보드의 사람이 아닌 참여자(AI 역할, 뺀 역할도)가 마지막으로 바꿨으면 "기획자가 바꿈 · 3분 전". 사람이 바꿨거나 누가 없거나,
 * 보드에 없는 참여자 번호거나, 파일에 있던 기록(origin: 'file', 이 컴퓨터의 화면 · 명령에서 받지 않은 것)이면 빈 글.
 * @param {{by?: string|null, at?: string, origin?: string}|undefined} change 그 묶음의 마지막 바꿈
 * @param {object[]} people 보드의 참여자(보드 답의 people)
 * @param {Date} [now=new Date()]
 * @returns {string}
 */
export function changedByText(change, people, now = new Date()) {
  const by = change?.by;
  if (typeof by !== 'string' || !by || by === 'me' || change.origin === 'file' || !(Array.isArray(people) && people.some(p => p?.id === by))) return '';
  const who = personOf(by, people);
  if (who.kind === 'human') return '';
  const time = timeLabel(change.at, now);
  return time ? t('settings.changedByTime', { name: who.name, time }) : t('settings.changedBy', { name: who.name });
}

/* ── 거절의 글 ─────────────────────────────────────────── */

/* 까닭 이름(서버의 details.reason) → 화면 글. 서버의 글에는 칸 자리가 섞여 그대로 보이지 않음 */
const REASON = {
  lang_unknown: 'settings.reason.langUnknown',
  notice_value: 'settings.reason.badValue',
  out_of_range: 'settings.reason.badValue',
  unknown_field: 'settings.reason.badValue',
  bad_shape: 'settings.reason.badValue',
  review_needed: 'settings.reason.reviewNeeded',
  moves_needed: 'settings.reason.movesNeeded',
  statuses_invalid: 'settings.reason.columnsChanged',
  moves_invalid: 'settings.reason.columnsChanged',
  levels_invalid: 'settings.reason.levelsChanged',
  sprints_invalid: 'settings.reason.sprintsChanged',
  // 판을 연 때 읽은 값(base)과 서버의 지금 값이 다름(409 conflict)
  columns_changed: 'settings.reason.columnsChanged',
  levels_changed: 'settings.reason.levelsChanged',
  sprints_changed: 'settings.reason.sprintsChanged',
};

/**
 * 설정 바꾸기가 거절된 글: 까닭 이름이 있으면 그 글, 서버에 닿지 않으면 끊김 글, 그 밖은 서버의 글 한 줄.
 * @param {{code?: string, details?: {reason?: string}, message?: string}} error api.js 가 던진 오류
 * @returns {string}
 */
export function configRefusal(error) {
  if (error?.code === 'offline') return t('settings.offline');
  const key = ownEntry(REASON, error?.details?.reason);
  return key ? t(key) : error?.message || String(error);
}

/* ── 이 컴퓨터의 설정(보기만) ─────────────────────────── */

const MODE_LINE = { session: 'settings.local.mode.session', llm: 'settings.local.mode.llm', api: 'settings.local.mode.api' };
const TARGET = { none: 'settings.local.target.none', llm: 'settings.local.target.llm', api: 'settings.local.target.api', both: 'settings.local.target.both' };

/**
 * 이 컴퓨터의 설정 줄 [이름표, 값]: 정해진 낱말과 있다 · 없다만(명령 · 주소의 글은 싣지 않음).
 * 보내기 허락 칸(delivery.allowed)이 없는 옛 서버면 '보낼 명령 · 주소' · '보내기 허락' 줄을 뺌.
 * @param {object} [delivery={}] 보드 답의 delivery
 * @param {string} port 화면 자기 주소의 포트
 * @returns {[string, string][]}
 */
export function localRows(delivery = {}, port) {
  const rows = [[t('settings.local.mode'), t(ownEntry(MODE_LINE, delivery.defaultMode) ?? MODE_LINE.session)]];
  if (typeof delivery.allowed === 'boolean') {
    const target = delivery.hasLlmCommand ? (delivery.hasApiUrl ? 'both' : 'llm') : delivery.hasApiUrl ? 'api' : 'none';
    rows.push([t('settings.local.target'), t(TARGET[target])], [t('settings.local.allowed'), t(delivery.allowed ? 'settings.local.allowed.yes' : 'settings.local.allowed.no')]);
  }
  rows.push([t('settings.local.session'), t(delivery.defaultSession ? 'settings.local.session.set' : 'settings.local.session.none')], [t('settings.local.port'), String(port)]);
  return rows;
}

/**
 * 파일과 다를 때의 한 줄: config.local.json 에 명령 · 주소로 보내기가 적혀 있지만 서버를 허락 없이 띄워 쓰지 않음.
 * @param {object} [delivery={}] 보드 답의 delivery
 * @returns {string} 다르지 않으면 ''
 */
export function blockedText(delivery = {}) {
  if (delivery.allowed !== false || delivery.fileMode === delivery.defaultMode) return '';
  if (delivery.fileMode === 'llm') return t('settings.local.blocked');
  return delivery.fileMode === 'api' ? t('settings.local.blockedApi') : '';
}
