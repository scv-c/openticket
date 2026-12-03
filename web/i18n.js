/* 화면의 언어 틀: 화면 글은 언어 묶음(i18n/<언어>.js)에 열쇠로 두고 여기서 부름. 언어는 보드마다 하나(보드 답의 lang).
   - t(key, params, lang) 맨 글. 화면에는 지금처럼 글로만 넣음(textContent, HTML 틀 안이면 escapeHtml(t(…))):
     끼운 값(보드의 글, 역할 이름)이 마크업으로 풀리는 길은 두지 않음
   - tHtml(key, params) 굵은 수처럼 표시가 든 문장(열쇠 이름이 Html 로 끝남). 묶음의 글은 정해 둔 표시(b · span · code)가 든 HTML,
     끼운 값은 늘 이스케이프함(시험이 표시의 종류 · 차례와 부르는 길을 봄)
   - tSplit(key, name, params) 자리표 하나에서 가른 앞 · 뒤 맨 글(그 자리에 화면이 요소를 끼울 때)
   - applyText(root) 정적 HTML · JS 가 그린 틀의 data-t… 를 채움
   - 글 속 자리표는 이름으로: {name}, 꾸밈(조사)이 붙으면 {name:이/가}, 값과 조사 사이에 다른 글이 끼면 조사만 {name:~이/가}.
     그 밖의 중괄호는 글 그대로
   - { one, other } 꼴의 글은 {n} 의 수로 고름(그 언어의 복수 규칙)
   - 날짜 글: monthDay · monthName · weekdayName(그 언어 묶음의 rules)
   - 없는 열쇠는 영어 묶음, 그래도 없으면 열쇠 글자 그대로(화면에서 바로 보이게)
   불러올 때는 아무것도 짐작하지 않음(처음 언어는 한국어, node 시험이 그대로 돌게). 쪽마다 시작 코드가 bootLang() 을 부름 */
import ko from './i18n/ko.js';
import en from './i18n/en.js';

/* 지원 언어: 번호 → 그 언어로 쓴 이름. 언어 묶음은 이 목록의 것만 정적으로 부름(경로에 값을 끼우지 않음) */
export const LANGS = { ko: '한국어', en: 'English' };
const PACKS = { ko, en };
const FALLBACK = 'en';
const STORE = 'openticket.lang';
const isLang = lang => typeof lang === 'string' && Object.hasOwn(PACKS, lang);
let current = 'ko';

/* 글을 HTML 에 넣을 때의 이스케이프(ui.js 도 이것을 내보냄) */
export const escapeHtml = text => String(text ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

/* 자리표: { 영어 글자로 시작하는 이름 } 이나 { 이름:꾸밈 }. 꾸밈 앞의 ~ 는 값 없이 꾸밈만 */
const PLACE = /\{([A-Za-z][A-Za-z0-9]*)(?::([^{}]+))?\}/g;

/* 값 칸: 안 준 것(없거나 null)은 없는 것. 제 칸만 봄 */
const given = (values, name) => Object.hasOwn(values, name) && values[name] != null;

/* 글 하나의 꼴: { one, other } 면 {n} 의 수로 그 언어(목록 밖이면 영어)의 갈래 하나를 고름 */
function pick(entry, values, code) {
  if (typeof entry === 'string') return entry;
  const n = given(values, 'n') ? Number(values.n) : NaN;
  const form = Number.isFinite(n) ? new Intl.PluralRules(code).select(n) : 'other';
  return (Object.hasOwn(entry, form) ? entry[form] : entry.other) ?? '';
}

/* 글 하나에 값을 끼움. value 는 끼우는 값 · 꾸밈 글을 넣기 전에 거침(맨 글은 그대로, HTML 이면 이스케이프) */
function fill(entry, params, lang, value = String) {
  const code = isLang(lang) ? lang : FALLBACK;
  const values = params ?? {};
  const mods = PACKS[code].rules.mods;
  return pick(entry, values, code).replace(PLACE, (whole, name, mod = '') => {
    if (!given(values, name)) return whole;
    const raw = String(values[name]);
    const bare = mod.startsWith('~');
    const rule = bare ? mod.slice(1) : mod;
    return (bare ? '' : value(raw)) + (rule && Object.hasOwn(mods, rule) ? value(mods[rule](raw)) : '');
  });
}

/**
 * 글 하나(묶음의 값)에 값을 끼운 맨 글. t 의 속(시험도 씀).
 * @param {string|{one?: string, other: string}} entry 글, 또는 {n} 의 수로 고를 글들
 * @param {object} [params={}] 자리표 이름 → 값. 안 준(없거나 null) 자리표는 {name} 그대로
 * @param {string} [lang] 꾸밈 · 복수 규칙의 언어. 없으면 지금 언어, 목록 밖이면 영어
 * @returns {string}
 */
export const format = (entry, params = {}, lang = current) => fill(entry, params, lang);

/* 열쇠의 글과 그 글의 언어: 그 언어 → 영어 → 열쇠 글자 그대로(글이 아닌 열쇠도 글로) */
function lookup(key, lang) {
  for (const code of [lang, FALLBACK]) {
    if (isLang(code) && Object.hasOwn(PACKS[code].text, key)) return [PACKS[code].text[key], code];
  }
  return [String(key), FALLBACK];
}

/**
 * 열쇠의 맨 글. 화면에는 글로만 넣음(textContent, HTML 틀 안이면 escapeHtml(t(…))).
 * @param {string} key 열쇠('board.loading')
 * @param {object} [params={}] 자리표 이름 → 값
 * @param {string} [lang] 언어. 없으면 지금 언어(두 언어의 글이 함께 필요할 때만 줌)
 * @returns {string}
 */
export function t(key, params = {}, lang = current) {
  const [entry, code] = lookup(key, lang);
  return format(entry, params, code);
}

/**
 * 표시가 든 문장의 HTML(열쇠 이름이 Html 로 끝남): 묶음의 글은 정해 둔 표시(b · span · code)가 든 HTML 이라 그대로 두고,
 * 끼운 값과 그 꾸밈은 늘 이스케이프함(보드의 글이 마크업으로 풀리지 않게). 부르는 쪽은 innerHTML · HTML 틀에 그대로 넣음.
 * @param {string} key 'topbar.turnHtml' 처럼 Html 로 끝나는 열쇠
 * @param {object} [params={}] 자리표 이름 → 값(맨 글)
 * @returns {string}
 */
export function tHtml(key, params = {}) {
  const [entry, code] = lookup(key, current);
  return fill(entry, params, code, escapeHtml);
}

/**
 * 문장을 자리표 하나에서 가른 앞 · 뒤의 맨 글: 그 자리에 화면이 요소(폴더 이름 칸, 그림 단추)를 끼울 때. 나머지 자리표는 params 로 채움.
 * @param {string} key 열쇠
 * @param {string} name 가를 자리표 이름(꾸밈 없는 {name})
 * @param {object} [params={}]
 * @returns {[string, string]} 그 자리표가 없으면 [글 전체, '']
 */
export function tSplit(key, name, params = {}) {
  const [entry, code] = lookup(key, current);
  const text = pick(entry, params ?? {}, code);
  const at = text.indexOf(`{${name}}`);
  if (at < 0) return [fill(text, params, code), ''];
  return [fill(text.slice(0, at), params, code), fill(text.slice(at + name.length + 2), params, code)];
}

/* 지금 언어의 날짜 글: 'YYYY-MM-DD…' → 월-일, 달(1~12) 이름, 요일(0 일요일 ~ 6) 이름 */
export const monthDay = iso => PACKS[current].rules.monthDay(iso);
export const monthName = month => PACKS[current].rules.month(month);
export const weekdayName = day => PACKS[current].rules.weekdays[day];

/**
 * 지금 이 쪽이 쓰는 언어(언어가 바뀌면 다시 세울 틀의 열쇠에 넣음).
 * @returns {string}
 */
export const currentLang = () => current;

/**
 * 이 쪽이 쓸 언어. 목록 밖이면 그대로 둠.
 * @param {string} lang 언어 번호('ko' · 'en')
 */
export function setLang(lang) {
  if (isLang(lang)) current = lang;
}

/**
 * 보드 답의 언어: lang 칸이 없거나 null 이면 한국어(옛 서버 · 옛 보드), 목록에 있으면 그 언어, 목록 밖이면 영어.
 * @param {object|null} board 보드 답
 * @returns {string}
 */
export const langOfBoard = board => (board?.lang == null ? 'ko' : isLang(board.lang) ? board.lang : FALLBACK);

/* 정적 HTML 의 열쇠 칸 → 채울 자리. data-t 는 요소의 글을 통째로 바꾸므로 글만 든 요소에 둠 */
const SLOTS = { tAria: 'aria-label', tTitle: 'title', tPlaceholder: 'placeholder', tEmpty: 'data-empty' };
const SLOT_QUERY = '[data-t], [data-t-aria], [data-t-title], [data-t-placeholder], [data-t-empty]';

/**
 * 지금 언어로 열쇠 칸을 채움: data-t(글), data-t-aria(aria-label), data-t-title(title), data-t-placeholder(placeholder),
 * data-t-empty(data-empty: 빈 목록에 CSS 가 attr(data-empty) 로 보이는 글). root 가 document 면 <html lang> 도.
 * JS 가 그리는 틀도 열쇠 칸을 달면 언어가 바뀔 때 함께 바뀜.
 * @param {Document|Element} [root=document]
 */
export function applyText(root = document) {
  if (root === document) document.documentElement.lang = current;
  for (const node of [root, ...root.querySelectorAll(SLOT_QUERY)]) {
    const keys = node.dataset;
    if (!keys) continue;
    if (keys.t) node.textContent = t(keys.t);
    for (const [slot, attr] of Object.entries(SLOTS)) if (keys[slot]) node.setAttribute(attr, t(keys[slot]));
  }
}

/**
 * 쪽을 열 때(첫 그리기 전에) 한 번: 이 브라우저가 이 주소에서 마지막에 본 보드의 언어, 없으면 한국어로 정적 글을 채움.
 * 브라우저 언어로는 짐작하지 않음: 영어 글이 다 들어가 언어를 바꾸는 길을 열 때 더함(그 전에는 영어 보드가 없음).
 */
export function bootLang() {
  let seen = null;
  try { seen = localStorage.getItem(STORE); } catch { /* 저장소를 못 쓰는 창은 한국어로 */ }
  setLang(isLang(seen) ? seen : 'ko');
  applyText(document);
}

/**
 * 보드 답이 오면(그리기 전에): 그 보드의 언어로 맞추고 기억해 둠. 언어가 바뀌었으면 정적 글을 다시 채움(쪽은 이어서 다시 그림).
 * @param {object} board 보드 답
 */
export function setBoardLang(board) {
  const lang = langOfBoard(board);
  try { localStorage.setItem(STORE, lang); } catch { /* 기억 못 하면 다음에 한 번 더 바뀜 */ }
  if (lang === current) return;
  setLang(lang);
  applyText(document);
}
