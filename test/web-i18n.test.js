import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { LANGS, t, format, setLang, langOfBoard } from '../web/i18n.js';
import ko from '../web/i18n/ko.js';
import en from '../web/i18n/en.js';
import { DEFAULT_STATUSES, subjectParticle, objectParticle, topicParticle, andParticle, towardParticle } from '../web/model.js';

// 화면의 언어 틀(web/i18n.js, 언어 묶음 web/i18n/<언어>.js): 열쇠 → 글, 이름 붙은 자리표와 꾸밈(조사), 수 고르기,
// 없는 열쇠 · 모르는 언어, 보드 답의 언어. 묶음끼리 열쇠 · 자리표가 어긋나지 않는지와 화면 코드가 쓰는 열쇠를 함께 봄
const PACKS = { ko, en };
const PLACE = /\{([A-Za-z][A-Za-z0-9]*)(?::([^{}]+))?\}/g;
const forms = entry => (typeof entry === 'string' ? [entry] : Object.values(entry));
const placesOf = entry => [...new Set(forms(entry).flatMap(text => [...text.matchAll(PLACE)].map(m => m[1])))].sort();
const modsOf = entry => forms(entry).flatMap(text => [...text.matchAll(PLACE)].filter(m => m[2]).map(m => m[2]));
const HANGUL = /[ᄀ-ᇿ㄰-㆏ꥠ-꥿가-퟿]/;

test('묶음끼리: 열쇠가 같고, 열쇠마다 자리표 이름이 같음(꾸밈은 빼고 견줌)', () => {
  assert.deepEqual(Object.keys(en.text).sort(), Object.keys(ko.text).sort());
  for (const key of Object.keys(ko.text)) assert.deepEqual(placesOf(en.text[key]), placesOf(ko.text[key]), key);
});

test('꾸밈은 그 언어의 rules.mods 에 있는 것만. 영어 글에는 한글이 없고, 언어 이름은 묶음이 아니라 LANGS 에', () => {
  for (const [lang, pack] of Object.entries(PACKS)) {
    for (const [key, entry] of Object.entries(pack.text)) {
      for (const mod of modsOf(entry)) assert.ok(Object.hasOwn(pack.rules.mods, mod), `${lang} ${key}: ${mod}`);
    }
  }
  for (const [key, entry] of Object.entries(en.text)) assert.ok(!forms(entry).some(text => HANGUL.test(text)), key);
  assert.deepEqual(LANGS, { ko: '한국어', en: 'English' });
  assert.deepEqual(Object.keys(LANGS), Object.keys(PACKS));
});

test('화면 코드가 쓰는 열쇠: 묶음의 열쇠는 다 쓰이고, 쓰는 열쇠는 다 있음', async () => {
  const dir = new URL('../web/', import.meta.url);
  const names = (await readdir(dir)).filter(name => /\.(js|html)$/.test(name));
  const code = (await Promise.all(names.map(name => readFile(new URL(name, dir), 'utf8')))).join('\n');
  // 쓰지 않는 열쇠: 열쇠는 이어 붙여 만들지 않으므로 따옴표 글 그대로 어딘가에 나옴
  const unused = Object.keys(ko.text).filter(key => !['\'', '"', '`'].some(quote => code.includes(`${quote}${key}${quote}`)));
  assert.deepEqual(unused, []);
  // 쓰는 열쇠: t( 의 첫 인자, data-t · data-t-<속성> 의 값, dataset.t… = 로 넣는 값
  const USES = [/\bt\(\s*'([^']+)'/g, /\bdata-t(?:-[a-z]+)?="([^"]+)"/g, /\.dataset\.t[A-Za-z]*\s*=\s*'([^']+)'/g];
  const used = new Set(USES.flatMap(pattern => [...code.matchAll(pattern)].map(match => match[1])));
  assert.ok(used.size > 0);
  assert.deepEqual([...used].filter(key => !Object.hasOwn(ko.text, key)), []);
});

test('부르기: 지금 언어(처음은 한국어)의 글, 언어를 주면 그 언어. 없는 열쇠는 영어, 그래도 없으면 열쇠 그대로', () => {
  assert.equal(t('board.loading'), '보드를 읽는 중');
  assert.equal(t('board.loading', {}, 'en'), en.text['board.loading']);
  assert.equal(t('board.loading', {}, 'fr'), en.text['board.loading'], '모르는 언어는 영어');
  assert.equal(t('no.such.key'), 'no.such.key');
  assert.equal(t('constructor'), 'constructor', '묶음은 제 칸만 봄');
  setLang('en');
  assert.equal(t('board.loading'), en.text['board.loading']);
  setLang('toString');
  assert.equal(t('board.loading'), en.text['board.loading'], '목록 밖의 언어로는 안 바뀜');
  setLang('ko');
  assert.equal(t('board.loading'), '보드를 읽는 중');
});

test('값 끼우기: 이름 붙은 자리표만, 안 준 값과 자리표 꼴이 아닌 중괄호는 글 그대로', () => {
  assert.equal(format('{name}에게 묻기', { name: '법무' }, 'ko'), '법무에게 묻기');
  assert.equal(format('{name}에게 묻기', {}, 'ko'), '{name}에게 묻기');
  assert.equal(format('{name:이/가} 바로 받아요', { other: 1 }, 'ko'), '{name:이/가} 바로 받아요');
  assert.equal(format('{name}', { name: null }, 'ko'), '{name}');
  assert.equal(format('{constructor}', {}, 'ko'), '{constructor}', '값은 제 칸만 봄');
  const braces = '{빠지는 칸: 옮길 칸} · {"todo": "<칸 번호>"} · {text, done}';
  assert.equal(format(braces, { text: 'x', todo: 'y' }, 'ko'), braces);
  // 값은 글 그대로 끼움(마크업으로 풀지 않음, $ 꼴도 그대로): 화면에는 textContent · escapeHtml 로 넣음
  assert.equal(format('<{id}> {name:이/가}', { id: '<b>', name: "$&$'<i>검수인</i>" }, 'ko'), "<<b>> $&$'<i>검수인</i>가");
});

test('수 고르기: { one, other } 를 그 언어의 복수 규칙으로, 한국어는 늘 other', () => {
  const left = { one: '{n} day left', other: '{n} days left' };
  assert.deepEqual([0, 1, 2].map(n => format(left, { n }, 'en')), ['0 days left', '1 day left', '2 days left']);
  assert.equal(format({ other: '{n}일 남음' }, { n: 1 }, 'ko'), '1일 남음');
  assert.equal(format(left, {}, 'en'), '{n} days left', '수가 없으면 other');
});

test('한국어 조사: 끝 글자의 받침으로(한글이 아니면 받침 없음, 으로/로 는 ㄹ 받침이면 로). 화면의 옛 조사 함수도 이 셈', () => {
  const MODS = ['이/가', '을/를', '은/는', '과/와', '으로/로'];
  const cases = {
    기획자: ['가', '를', '는', '와', '로'],
    검수인: ['이', '을', '은', '과', '으로'],
    끝남: ['이', '을', '은', '과', '으로'],
    서울: ['이', '을', '은', '과', '로'],
    AI: ['가', '를', '는', '와', '로'],
    'T-13': ['가', '를', '는', '와', '로'],
  };
  for (const [word, expected] of Object.entries(cases)) {
    assert.deepEqual(MODS.map(mod => ko.rules.mods[mod](word)), expected, word);
    assert.deepEqual([subjectParticle, objectParticle, topicParticle, andParticle, towardParticle].map(fn => fn(word)), expected, word);
  }
  assert.equal(format('{name:이/가} 듣는 중 · {to:으로/로}', { name: '검수인', to: '완료' }, 'ko'), '검수인이 듣는 중 · 완료로');
  assert.equal(format('{name:이/가}', { name: '기획자' }, 'en'), '기획자', '그 언어에 없는 꾸밈은 값만');
  assert.deepEqual(en.rules.mods, {});
});

test('날짜 규칙: 한국어는 지금 화면 글 그대로(월-일, n월, 일~토), 영어는 달 이름', () => {
  assert.deepEqual([ko.rules.monthDay('2026-12-05'), ko.rules.monthDay('2026-01-09T10:00:00+09:00'), ko.rules.month(12)], ['12-05', '01-09', '12월']);
  assert.equal(ko.rules.weekdays.join(''), '일월화수목금토');
  assert.deepEqual([en.rules.monthDay('2026-12-05'), en.rules.monthDay('2026-01-09T10:00:00+09:00'), en.rules.month(1)], ['Dec 5', 'Jan 9', 'Jan']);
  assert.equal(en.rules.weekdays.length, 7);
});

test('보드 답의 언어: 칸이 없으면(옛 서버 · 옛 보드) 한국어, 목록에 있으면 그 언어, 목록 밖이면 영어', () => {
  assert.deepEqual([langOfBoard(null), langOfBoard({}), langOfBoard({ lang: null })], ['ko', 'ko', 'ko']);
  assert.deepEqual([langOfBoard({ lang: 'ko' }), langOfBoard({ lang: 'en' })], ['ko', 'en']);
  assert.deepEqual([langOfBoard({ lang: 'zh-Hans' }), langOfBoard({ lang: 'toString' }), langOfBoard({ lang: '"><b>' }), langOfBoard({ lang: 3 })], ['en', 'en', 'en', 'en']);
});

test('칸 기본 이름(칸이 없는 옛 서버의 답)은 한국어 묶음의 글', () => {
  assert.deepEqual(DEFAULT_STATUSES.map(status => status.name), ['todo', 'doing', 'review', 'done'].map(id => ko.text[`word.status.${id}`]));
});
