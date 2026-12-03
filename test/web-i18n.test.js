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
const HANGUL = /\p{Script=Hangul}/u;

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

/* 소스의 템플릿 글(`…`): 글 조각(text, ${…} 자리는 '${}')과 ${…} 속 코드(exprs). 주석 · 따옴표 글 · 정규식은 건너뜀.
   정규식인지 나눗셈인지는 앞 글자와 앞 낱말로 가름(흔한 셈). 끝나지 않은 템플릿 · ${ · 주석을 만나면 던짐(셈이 틀어진 것을 조용히 넘기지 않게) */
const REGEX_AFTER = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await']);
function templatesOf(src) {
  const found = [];
  let i = 0;
  const wordBefore = at => src.slice(Math.max(0, at - 20), at).match(/([A-Za-z_$][\w$]*)\s*$/)?.[1];
  const skipQuoted = quote => {
    for (i++; i < src.length && src[i] !== quote; i++) if (src[i] === '\\') i++;
    i++;
  };
  const skipRegex = () => {
    let inClass = false;
    for (i++; i < src.length; i++) {
      const c = src[i];
      if (c === '\\') i++;
      else if (c === '[') inClass = true;
      else if (c === ']') inClass = false;
      else if (c === '/' && !inClass) break;
    }
    for (i++; /[a-z]/i.test(src[i] ?? ''); i++);
  };
  // 코드를 읽음. 템플릿의 ${ 안이면(inside) 짝이 맞는 } 에서 멈추고 그때까지의 코드를 돌려줌
  function code(inside) {
    const start = i;
    let depth = 0;
    let prev = '';
    while (i < src.length) {
      const c = src[i];
      if (c === '/' && src[i + 1] === '/') { const end = src.indexOf('\n', i); i = end < 0 ? src.length : end; continue; }
      if (c === '/' && src[i + 1] === '*') {
        const end = src.indexOf('*/', i + 2);
        if (end < 0) throw new Error('끝나지 않은 주석');
        i = end + 2;
        continue;
      }
      if (c === '\'' || c === '"') { skipQuoted(c); prev = c; continue; }
      if (c === '`') { template(); prev = c; continue; }
      if (c === '/' && (!/[\w$)\]}'"`]/.test(prev) || REGEX_AFTER.has(wordBefore(i)))) { skipRegex(); prev = '/'; continue; }
      if (c === '{') depth++;
      else if (c === '}') {
        if (inside && depth === 0) return src.slice(start, i++);
        depth--;
      }
      if (!/\s/.test(c)) prev = c;
      i++;
    }
    if (inside) throw new Error('끝나지 않은 ${');
    return src.slice(start);
  }
  function template() {
    let text = '';
    const exprs = [];
    for (i++; i < src.length; i++) {
      const c = src[i];
      if (c === '`') { i++; found.push({ text, exprs }); return; }
      if (c === '\\') {
        text += src.slice(i, i + 2);
        i++;
      } else if (c === '$' && src[i + 1] === '{') {
        text += '${}';
        i += 2;
        exprs.push(code(true));
        i--;
      } else {
        text += c;
      }
    }
    throw new Error('끝나지 않은 템플릿 글');
  }
  code(false);
  return found;
}
/* HTML 틀: 글 조각에 태그가 있는 템플릿. 그 ${…} 속에서 escapeHtml( 바로 안이 아닌 t( 를 찾음 */
const HTML_TAG = /<\/?[a-z][a-z0-9-]*[\s/>]/i;
const UNESCAPED_T = /(?<!escapeHtml\()\bt\(/;
const htmlTemplatesOf = src => templatesOf(src).filter(template => HTML_TAG.test(template.text));
const unescapedIn = src => htmlTemplatesOf(src).flatMap(template => template.exprs.filter(expr => UNESCAPED_T.test(expr)));

// 화면 글은 맨 글이라, HTML 문자열 틀(innerHTML · setHtml 로 들어갈 템플릿 글)에 넣을 때는 escapeHtml(t(…)) 로 감싼다는 약속을 지키게 함.
// 한계(가장 단순한 규칙): 템플릿 글만 봄(+ 로 잇거나 배열을 join 한 HTML 은 못 봄), t 의 글을 변수에 담아 끼우면 못 봄,
// t 를 다른 이름으로 불러오거나 escapeHtml( t( 처럼 띄워 쓰면 잘못 봄. 그래서 틀 안에서 바로 escapeHtml(t(…)) 로 씀
test('HTML 틀 글 안의 화면 글은 escapeHtml(t(…)) 로만: 틀의 글과 끼운 값이 마크업으로 풀리지 않게', async ctx => {
  // 셈이 맞는지 먼저: 걸러야 할 것과 넘겨야 할 것
  assert.equal(unescapedIn("a = `<b>${t('x')}</b>`;").length, 1);
  assert.equal(unescapedIn("a = `<b>${on ? escapeHtml(t('x', { n })) : ''}</b>`;").length, 0);
  assert.equal(unescapedIn("a = `${t('x')} · ${b}`;").length, 0, 'HTML 이 아닌 틀(글로 넣는 곳)은 봄 밖');
  assert.equal(unescapedIn("const q = /[`'\"]/g; a = `<i>${list.map(x => `${t('y')}`).join('')}</i>`;").length, 1, '정규식 속 따옴표, 안쪽 틀');
  assert.equal(unescapedIn("function f(s) { return /`/.test(s); }\na = `<p>${t('k')}</p>`; // `").length, 1, 'return 뒤 정규식, 주석 속 `');
  // web/*.js 전부(언어 묶음은 web/i18n/ 안이라 읽지 않음)
  const dir = new URL('../web/', import.meta.url);
  const names = (await readdir(dir)).filter(name => name.endsWith('.js'));
  let html = 0;
  const found = [];
  for (const name of names) {
    const src = await readFile(new URL(name, dir), 'utf8');
    html += htmlTemplatesOf(src).length;
    found.push(...unescapedIn(src).map(expr => `${name}: \${${expr.slice(0, 80)}}`));
  }
  ctx.diagnostic(`HTML 틀 ${html}개(${names.length}파일)`);
  assert.ok(html > 100, '셈이 HTML 틀을 거의 못 찾음: 소스 읽기가 틀어졌는지 봄');
  assert.deepEqual(found, []);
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
