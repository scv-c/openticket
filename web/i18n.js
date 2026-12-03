/* 화면의 언어 틀: 화면 글은 언어 묶음(i18n/<언어>.js)에 열쇠로 두고 여기서 부름. 언어는 보드마다 하나(보드 답의 lang).
   - t(key, params, lang) 맨 글. 화면에는 지금처럼 글로만 넣음(textContent, HTML 틀 안이면 escapeHtml(t(…))):
     끼운 값(보드의 글, 역할 이름)이 마크업으로 풀리는 길은 두지 않음
   - applyText(root) 정적 HTML · JS 가 그린 틀의 data-t… 를 채움
   - 글 속 자리표는 이름으로: {name}, 꾸밈(조사)이 붙으면 {name:이/가}. 그 밖의 중괄호는 글 그대로
   - { one, other } 꼴의 글은 {n} 의 수로 고름(그 언어의 복수 규칙)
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

/* 자리표: { 영어 글자로 시작하는 이름 } 이나 { 이름:꾸밈 } */
const PLACE = /\{([A-Za-z][A-Za-z0-9]*)(?::([^{}]+))?\}/g;

/**
 * 글 하나(묶음의 값)에 값을 끼운 맨 글. t 의 속(시험도 씀).
 * @param {string|{one?: string, other: string}} entry 글, 또는 {n} 의 수로 고를 글들
 * @param {object} [params={}] 자리표 이름 → 값. 안 준(없거나 null) 자리표는 {name} 그대로
 * @param {string} [lang] 꾸밈 · 복수 규칙의 언어. 없으면 지금 언어, 목록 밖이면 영어
 * @returns {string}
 */
export function format(entry, params = {}, lang = current) {
  const code = isLang(lang) ? lang : FALLBACK;
  const values = params ?? {};
  const has = name => Object.hasOwn(values, name) && values[name] != null;
  let text = entry;
  if (typeof entry !== 'string') {
    const n = has('n') ? Number(values.n) : NaN;
    const form = Number.isFinite(n) ? new Intl.PluralRules(code).select(n) : 'other';
    text = (Object.hasOwn(entry, form) ? entry[form] : entry.other) ?? '';
  }
  const mods = PACKS[code].rules.mods;
  return text.replace(PLACE, (whole, name, mod) => {
    if (!has(name)) return whole;
    const value = String(values[name]);
    return value + (mod && Object.hasOwn(mods, mod) ? mods[mod](value) : '');
  });
}

/* 열쇠의 글과 그 글의 언어: 그 언어 → 영어 → 열쇠 글자 그대로 */
function lookup(key, lang) {
  for (const code of [lang, FALLBACK]) {
    if (isLang(code) && Object.hasOwn(PACKS[code].text, key)) return [PACKS[code].text[key], code];
  }
  return [key, FALLBACK];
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
