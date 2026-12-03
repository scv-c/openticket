import en from './i18n/en.js';
import ko from './i18n/ko.js';

// 서버 · 명령 · 훅 · 깨운 줄 · 오류의 글(화면의 글은 web/ 에 따로). 언어마다 한 파일: src/i18n/<언어>.js 의 text(열쇠 → 글)와 rules(그 언어의 규칙).
// 지원 언어: 번호(BCP 47) → 그 언어로 쓴 이름. 언어를 더하면 언어 파일 하나와 이 표에 한 줄
export const LANGS = { ko: '한국어', en: 'English' };
const PACKS = { ko, en };
// 대체 언어: 모르는 언어, 그 언어에 없는 열쇠. 언어 칸이 없는 보드(이 칸이 생기기 전의 보드)는 ko
const FALLBACK = 'en';
const UNSET = 'ko';
// 자리표: {이름} · {이름:꾸밈}(이름은 영어 글자로 시작하는 영어 · 숫자). 그 밖의 중괄호는 글 그대로
const SLOT = /\{([A-Za-z][A-Za-z0-9]*)(?::([^{}]+))?\}/g;

// 이 프로세스가 쓰는 언어: 서버는 그 보드의 언어, 명령 · 훅은 찾은 보드의 언어(setLang). 처음 값은 ko
let current = UNSET;

/**
 * 적힌 언어 값에 맞는 지원 언어: 같은 것, 없으면 맨 앞 언어 낱말(- 앞, 소문자)이 같은 것(ko-KR → ko, EN → en).
 * @param {*} value 설정의 lang 등
 * @returns {string|null} 글이 아니거나 맞는 것이 없으면 null
 */
export function matchLang(value) {
  if (typeof value !== 'string') return null;
  if (Object.hasOwn(LANGS, value)) return value;
  const head = value.split('-')[0].toLowerCase();
  return Object.hasOwn(LANGS, head) ? head : null;
}

/**
 * 보드의 언어(보일 언어). 적힌 값은 고치지 않고 읽을 때 셈: 칸이 없거나 null 이면 ko, 맞는 지원 언어, 그 밖(글이 아닌 값도)은 en.
 * @param {{lang?: *}|undefined} config 보드 설정
 * @returns {string} LANGS 의 번호
 */
export const langOf = (config) => (config?.lang == null ? UNSET : matchLang(config.lang) ?? FALLBACK);

/**
 * 이 프로세스가 쓸 언어를 정함. 지원 언어가 아니면 대체 언어.
 * @param {string} lang LANGS 의 번호(보통 langOf 의 답)
 */
export function setLang(lang) {
  current = Object.hasOwn(PACKS, lang) ? lang : FALLBACK;
}

// 지금 쓰는 언어(따로 도는 스레드에 같은 언어를 넘길 때)
export const currentLang = () => current;

/**
 * 글 틀에 값을 채움. 자리표는 이름으로 찾고, 값을 안 준 자리표는 그대로 둠(시험에서 바로 보이게).
 * 꾸밈({name:이/가})은 그 언어의 rules.mods 가 값 뒤에 붙일 글을 고름. 꾸밈이 ~ 로 시작하면 값 없이 붙일 글만
 * (값과 조사 사이에 다른 글이 낄 때: "'{initial}'{initial:~이/가}" → "'기'가", 화면의 web/i18n.js 와 같음). 틀이 { one, other } 면 값 n 의 수로 그 언어의 갈래를 고름(Intl.PluralRules).
 * @param {string|Object<string, string>} text 글 틀, 또는 수의 갈래마다 글 틀
 * @param {object} [params={}] 자리표 이름 → 값. 값은 자료만(이름, 번호, 수, 날짜, 사람 글). 믿지 않는 글은 부르는 쪽이 다듬어서 넘김
 * @param {string} [lang=current] 꾸밈 · 수의 규칙을 쓸 언어. 지원 언어가 아니면 대체 언어의 규칙
 * @returns {string}
 */
export function fill(text, params = {}, lang = current) {
  const known = Object.hasOwn(PACKS, lang) ? lang : FALLBACK;
  const { rules } = PACKS[known];
  const form = typeof text === 'string' ? text : text[new Intl.PluralRules(known).select(Number(params.n))] ?? text.other;
  return form.replace(SLOT, (slot, name, mod = '') => {
    if (!Object.hasOwn(params, name)) return slot;
    const value = String(params[name]);
    const bare = mod.startsWith('~');
    const rule = bare ? mod.slice(1) : mod;
    return (bare ? '' : value) + (rule && Object.hasOwn(rules.mods, rule) ? rules.mods[rule](value) : '');
  });
}

/**
 * 글 하나. 그 언어에 열쇠가 없으면 en, 그래도 없으면 열쇠 글자 그대로. 열쇠는 부르는 자리에 글자 그대로 적음(이어 붙여 만들지 않음).
 * @param {string} key 열쇠('자리.무엇[.경우]')
 * @param {object} [params={}] 자리표의 값(fill)
 * @param {string} [lang=current] 언어. 두 언어의 글이 함께 필요할 때만 줌
 * @returns {string}
 */
export function t(key, params = {}, lang = current) {
  const own = Object.hasOwn(PACKS, lang) && Object.hasOwn(PACKS[lang].text, key) ? lang : null;
  const from = own ?? (Object.hasOwn(PACKS[FALLBACK].text, key) ? FALLBACK : null);
  return from ? fill(PACKS[from].text[key], params, from) : key;
}
