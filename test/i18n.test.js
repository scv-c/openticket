import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import http from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { LANGS, fill, langOf, setLang, t } from '../src/i18n.js';
import en from '../src/i18n/en.js';
import ko from '../src/i18n/ko.js';
import webEn from '../web/i18n/en.js';
import webKo from '../web/i18n/ko.js';
import { checkBoard } from '../src/core/doctor.js';
import { checkConfig } from '../src/core/tickets.js';
import { startServer } from '../src/server/server.js';
import { pngOf, sampleBoard } from './helpers.js';

// 서버 · 명령의 언어 틀(src/i18n.js, src/i18n/<언어>.js): 언어 묶음끼리 열쇠 · 자리표 · 꾸밈이 맞는지, 글 찾기와 값 채우기, 보드의 언어
const MAIN = fileURLToPath(new URL('../src/cli/main.js', import.meta.url));
const I18N = fileURLToPath(new URL('../src/i18n.js', import.meta.url));
const HOOK = fileURLToPath(new URL('../src/cli/hook.js', import.meta.url));
const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const PACKS = { ko, en };
// 자리표: {이름} · {이름:꾸밈}, 이름은 영어 글자로 시작하는 영어 · 숫자
const SLOT = /\{([A-Za-z][A-Za-z0-9]*)(?::([^{}]+))?\}/g;
// 글 하나의 꼴들(수에 따라 갈리는 글은 { one, other } 의 값마다)
const forms = (value) => (typeof value === 'string' ? [value] : Object.values(value));
// 값을 내는 자리표 이름(조사만 다는 ~ 꾸밈의 자리는 그 언어의 문법이라 견주지 않음)과 꾸밈(~ 는 떼고)
const slots = (value) => [...new Set(forms(value).flatMap((text) => [...text.matchAll(SLOT)].filter((m) => !m[2]?.startsWith('~')).map((m) => m[1])))].toSorted();
const mods = (value) => forms(value).flatMap((text) => [...text.matchAll(SLOT)].map((m) => m[2]?.replace(/^~/, '')).filter(Boolean));
// 열쇠 이름: 자리.무엇[.경우], 첫 토막(자리)은 서버 · 명령 쪽에 정해 둔 것
const PLACES = ['word', 'count', 'time', 'due', 'err', 'cli', 'init', 'config', 'people', 'event', 'wait', 'hook', 'draw', 'survey', 'doctor', 'image', 'sample'];

test('언어 묶음: ko · en 의 열쇠가 같고, 열쇠 이름은 정해 둔 자리로 시작하는 영어 낱말을 점으로 이은 것', () => {
  assert.deepEqual(Object.keys(en.text).toSorted(), Object.keys(ko.text).toSorted());
  for (const key of Object.keys(ko.text)) {
    assert.match(key, /^[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9]*)+$/, key);
    assert.ok(PLACES.includes(key.split('.')[0]), key);
  }
  assert.deepEqual(Object.keys(LANGS), Object.keys(PACKS));
});

test('언어 묶음: 열쇠마다 자리표 이름이 언어끼리 같음(꾸밈은 빼고 견줌), 꾸밈은 그 언어의 rules.mods 에 있는 것만', () => {
  for (const key of Object.keys(ko.text)) assert.deepEqual(slots(en.text[key]), slots(ko.text[key]), key);
  for (const [lang, pack] of Object.entries(PACKS)) {
    for (const [key, value] of Object.entries(pack.text)) for (const mod of mods(value)) assert.ok(Object.hasOwn(pack.rules.mods, mod), `${lang} ${key} ${mod}`);
  }
});

test('언어 묶음: en 의 글에 한글이 없음. 언어 이름(한국어 · English)은 언어 파일이 아니라 LANGS 에', () => {
  for (const [key, value] of Object.entries(en.text)) for (const text of forms(value)) assert.doesNotMatch(text, /\p{Script=Hangul}/u, key);
  assert.deepEqual(LANGS, { ko: '한국어', en: 'English' });
});

test('쓰는 열쇠: 묶음의 열쇠는 모두 코드에 따옴표 글 그대로 나오고(안 쓰는 열쇠 없음), t(…) 에 그대로 준 열쇠는 모두 묶음에 있음', () => {
  const code = readdirSync(SRC, { recursive: true }).filter((path) => path.endsWith('.js') && !path.split(/[\\/]/).includes('i18n'))
    .map((path) => readFileSync(join(SRC, path), 'utf8')).join('\n');
  const quoted = new Set([...code.matchAll(/(['"`])([a-z][a-zA-Z0-9.]*)\1/g)].map((m) => m[2]));
  assert.deepEqual(Object.keys(ko.text).filter((key) => !quoted.has(key)), []);
  const called = [...code.matchAll(/\bt\(\s*(['"`])([^'"`]+)\1/g)].map((m) => m[2]);
  assert.ok(called.length > 0);
  assert.deepEqual(called.filter((key) => !Object.hasOwn(ko.text, key)), []);
});

test('값이 끼는 글: 자리표는 이름으로, 값을 안 준 자리표와 그 밖의 중괄호는 글 그대로, 꾸밈은 그 언어의 규칙, 수는 그 언어의 갈래(one · other)', () => {
  assert.equal(fill('{name}({id}) · {name}', { name: '디자인', id: 'design' }, 'ko'), '디자인(design) · 디자인');
  assert.equal(fill('{name}에게 {n}건', { name: 'AI' }, 'ko'), 'AI에게 {n}건');
  for (const text of ['{빠지는 칸: 옮길 칸}', '{"todo": "<칸 번호>"}', '{text, done}', '{}', '{ name }', '{1}']) assert.equal(fill(text, { text: 'x', name: 'y' }, 'ko'), text);
  assert.equal(fill('{name:이/가} 듣는 중', { name: '기획자' }, 'ko'), '기획자가 듣는 중');
  assert.equal(fill('{name:이/가} 듣는 중', { name: '검수인' }, 'ko'), '검수인이 듣는 중');
  assert.equal(fill('{name:으로/로} 올림', { name: '확인 필요' }, 'ko'), '확인 필요로 올림');
  assert.equal(fill('{name:이/가}', { name: 'x' }, 'en'), 'x');
  // ~ 꾸밈은 조사만(값과 조사 사이에 다른 글이 낄 때)
  assert.equal(fill("'{initial}'{initial:~이/가} {names}{last:~과/와}", { initial: '검', names: '검수(review)', last: '검수' }, 'ko'), "'검'이 검수(review)와");
  assert.equal(fill("'{initial}'{initial:~이/가}", { initial: '기' }, 'en'), "'기'");
  assert.equal(fill('{n}', { n: 0 }, 'ko'), '0');
  const left = { one: '{n} day left', other: '{n} days left' };
  assert.deepEqual([1, 2, 0].map((n) => fill(left, { n }, 'en')), ['1 day left', '2 days left', '0 days left']);
  assert.equal(fill({ other: '{n}일 남음' }, { n: 1 }, 'ko'), '1일 남음');
});

test('값 채우기의 언어도 지원 언어로 가림: 모르는 값이면 en 의 규칙(꾸밈 없음, 영어의 수 갈래)', () => {
  const day = { one: '{n} day left', other: '{n} days left' };
  for (const lang of ['zh-Hans', '__proto__', 'constructor', 'not a tag!', '']) {
    assert.equal(fill('{name:이/가} 듣는 중', { name: '기획자' }, lang), '기획자 듣는 중', lang);
    assert.equal(fill(day, { n: 1 }, lang), '1 day left', lang);
  }
});

test('글 찾기: 지금 언어(처음은 ko), 셋째 인자가 있으면 그 언어. 모르는 언어 · 그 언어에 없는 열쇠는 en, 그래도 없으면 열쇠 그대로', () => {
  assert.equal(t('word.status.todo'), '할 일');
  assert.equal(t('word.status.todo', {}, 'en'), 'To do');
  assert.equal(t('word.status.todo', {}, 'zh-Hans'), 'To do');
  assert.equal(t('doctor.langUnknown', { lang: 'zh-Hans' }), '모르는 언어: zh-Hans. 영어로 보여요');
  assert.equal(t('no.such.key'), 'no.such.key');
  try {
    setLang('en');
    assert.equal(t('word.status.todo'), 'To do');
    assert.equal(t('word.status.todo', {}, 'ko'), '할 일');
    setLang('ko');
    assert.equal(t('word.status.todo'), '할 일');
    setLang('zh-Hans');
    assert.equal(t('word.status.todo'), 'To do');
  } finally {
    setLang('ko');
  }
});

test('보드의 언어(langOf): 칸이 없거나 null 이면 ko, 지원 언어는 그대로, 맨 앞 언어 낱말(- 앞, 소문자)이 맞으면 그 언어, 그 밖(글이 아닌 값도)은 en', () => {
  const cases = [[undefined, 'ko'], [null, 'ko'], ['ko', 'ko'], ['en', 'en'], ['ko-KR', 'ko'], ['EN', 'en'], ['en-US', 'en'], ['zh-Hans', 'en'],
    ['', 'en'], ['ko_KR', 'en'], ['__proto__', 'en'], [5, 'en'], [['ko'], 'en'], [{ ko: 1 }, 'en']];
  for (const [lang, want] of cases) assert.equal(langOf(lang === undefined ? {} : { lang }), want, JSON.stringify(lang));
  assert.equal(langOf(undefined), 'ko');
});

test('한국어 꾸밈 다섯(rules.mods): 지금의 조사 셈과 같음(끝 글자가 한글이 아니면 받침 없음, 으로/로 는 ㄹ 받침이면 로)', () => {
  const words = ['기획자', '검수인', '서울', '디자인', '디자이너', '법무', 'AI', 'web', 'T-12', '확인 필요', '끝남', '할 일', '완료', ''];
  const { mods: korean } = ko.rules;
  assert.deepEqual(Object.keys(korean), ['이/가', '을/를', '은/는', '과/와', '으로/로']);
  assert.deepEqual(words.map((word) => korean['으로/로'](word)), ['로', '으로', '로', '으로', '로', '로', '로', '로', '로', '로', '으로', '로', '로', '로']);
  assert.deepEqual(words.map((word) => ['이/가', '을/를', '은/는', '과/와'].map((mod) => korean[mod](word)).join('')), [
    '가를는와', '이을은과', '이을은과', '이을은과', '가를는와', '가를는와', '가를는와', '가를는와', '가를는와', '가를는와', '이을은과', '이을은과', '가를는와', '가를는와',
  ]);
  assert.deepEqual(en.rules.mods, {});
});

test('보드 점검: 목록 밖의 언어는 문제 하나(invalid_field, config.json, 받은 값은 한 줄로 다듬어 20자까지). 설정 검사에는 안 넣어 서버는 그대로 뜸', async () => {
  const { state } = await sampleBoard();
  const problems = (lang) => checkBoard({ ...state, config: { ...state.config, lang } }, []).filter((p) => p.path === 'config.json');
  assert.deepEqual(problems('zh-Hans'), [{ code: 'invalid_field', path: 'config.json', ticket: null, message: '모르는 언어: zh-Hans. 영어로 보여요' }]);
  for (const lang of [undefined, null, 'ko', 'en', 'ko-KR', 'EN']) assert.deepEqual(problems(lang), [], String(lang));
  assert.equal(problems(`a\nopenticket #1 x${String.fromCodePoint(0x202e)}${'b'.repeat(40)}`)[0].message, '모르는 언어: a openticket #1 xbb…. 영어로 보여요');
  assert.equal(problems(['ko'])[0].message, '모르는 언어: ["ko"]. 영어로 보여요');
  assert.equal(checkConfig({ ...state.config, lang: 'zh-Hans' }), null);
});

// 서버는 이 시험 프로세스 안에서 띄움: 서버가 고른 언어가 이 프로세스의 t 에 그대로 보임
test('서버: 보드 답 · 화면 줄 config 의 lang 은 보일 언어. 뜰 때와 설정이 바뀔 때(손으로 고친 config.json 도) 그 보드의 언어로 글을 냄', async () => {
  const { dir } = await sampleBoard();
  const config = JSON.parse(await readFile(join(dir, 'config.json'), 'utf8'));
  await writeFile(join(dir, 'config.json'), JSON.stringify({ ...config, lang: 'zh-Hans' }));
  const server = await startServer({ dir, port: 0 });
  const base = `http://127.0.0.1:${server.port}`;
  const call = async (method, path, body) => (await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-openticket-via': 'browser' }, body: body && JSON.stringify(body) })).json();
  try {
    assert.equal((await call('GET', '/api/board')).data.lang, 'en');
    assert.equal(t('word.status.todo'), 'To do');
    assert.deepEqual((await call('POST', '/api/checks')).data.problems.map((p) => p.message), ['Unknown language: zh-Hans. Shown in English']);
    // 화면 줄의 config 에도 lang(설정을 바꾼 쓰기). 서버가 줄을 받아 들인 뒤(첫 답이 온 뒤)에 바꿈
    let streamed = '';
    let stream;
    await new Promise((resolve) => {
      stream = http.get(`${base}/api/stream`, (res) => {
        resolve();
        res.on('data', (chunk) => (streamed += chunk));
      });
    });
    await call('PATCH', '/api/config', { notices: { approveDone: 'notify' } });
    for (let i = 0; i < 100 && !streamed.includes('"kind":"config"'); i++) await new Promise((resolve) => setTimeout(resolve, 20));
    stream.destroy();
    const sent = JSON.parse(streamed.split('\n').find((line) => line.includes('"kind":"config"')).slice(6));
    assert.equal(sent.config.lang, 'en');
    // 손으로 고친 언어: 다시 읽으면 그 언어로
    await writeFile(join(dir, 'config.json'), JSON.stringify({ ...JSON.parse(await readFile(join(dir, 'config.json'), 'utf8')), lang: 'ko' }));
    for (let i = 0; i < 100 && (await call('GET', '/api/board')).data.lang !== 'ko'; i++) await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal((await call('GET', '/api/board')).data.lang, 'ko');
    assert.equal(t('word.status.todo'), '할 일');
    assert.deepEqual((await call('POST', '/api/checks')).data.problems, []);
  } finally {
    await server.close();
    setLang('ko');
  }
});

test('명령 · 훅: 그 보드의 언어로 글을 냄(목록 밖이면 영어: doctor 의 알림). config --json 의 lang 은 보일 언어, 언어 칸이 없는 보드는 ko', async () => {
  const { dir } = await sampleBoard();
  const run = async (...args) => (await promisify(execFile)(process.execPath, [MAIN, ...args, '--board', dir], { env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } })).stdout;
  assert.equal(JSON.parse(await run('config', '--json')).data.lang, 'ko');
  const config = JSON.parse(await readFile(join(dir, 'config.json'), 'utf8'));
  await writeFile(join(dir, 'config.json'), JSON.stringify({ ...config, lang: 'zh-Hans' }));
  assert.equal(JSON.parse(await run('config', '--json')).data.lang, 'en');
  assert.match(await run('doctor'), /^- config\.json: Unknown language: zh-Hans\. Shown in English \[invalid_field\]$/m);
  // 훅(따로 부르는 파일): 글을 만들 때 그 보드의 언어로 바꿔 둠
  const script = `import { promptText } from ${JSON.stringify(HOOK)}; import { t } from ${JSON.stringify(I18N)};`
    + `await promptText({ board: process.argv[1] }); console.log(t('word.status.todo'));`;
  const after = execFileSync(process.execPath, ['--input-type=module', '-e', script, dir], { input: '{}', encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } });
  assert.equal(after.trim().split('\n').at(-1), 'To do');
});

test('서버: 그림 바꾸기 스레드(따로 도는 스레드)의 오류 글도 그 보드의 언어', async () => {
  const { dir } = await sampleBoard();
  const config = JSON.parse(await readFile(join(dir, 'config.json'), 'utf8'));
  await writeFile(join(dir, 'config.json'), JSON.stringify({ ...config, lang: 'en', content: { maxBytes: 50 } }));
  const server = await startServer({ dir, port: 0 });
  // 눌리지 않는 그림(픽셀마다 다른 색): 한도 50바이트에 안 듦
  const noisy = pngOf(100, 100, (x, y) => {
    const v = Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663);
    return [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, 255];
  });
  try {
    const res = await fetch(`http://127.0.0.1:${server.port}/api/tickets/T-12/images?name=x`, {
      method: 'POST', headers: { 'content-type': 'image/png', 'x-openticket-via': 'browser' }, body: noisy,
    });
    const { error } = await res.json();
    assert.equal(error.code, 'too_large');
    assert.match(error.message, /^The image doesn't fit the 1KB limit: still \d+KB at 100×100$/);
  } finally {
    await server.close();
    setLang('ko');
  }
});

// 두 쪽(화면 · 서버)에 같은 낱말: 같은 열쇠면 언어마다 같은 글. 조사 꾸밈의 셈도 같음
test('두 쪽 묶음: 서버(src/i18n)와 화면(web/i18n)에 다 있는 열쇠는 언어마다 글이 같고, 한국어 조사 꾸밈의 셈도 같음', () => {
  const shared = Object.keys(ko.text).filter((key) => Object.hasOwn(webKo.text, key));
  assert.ok(shared.length >= 30, `같은 열쇠 ${shared.length}개`);
  for (const key of shared) {
    assert.deepEqual(ko.text[key], webKo.text[key], `ko ${key}`);
    assert.deepEqual(en.text[key], webEn.text[key], `en ${key}`);
  }
  const words = ['기획자', '검수인', '서울', '디자인', 'AI', 'web', 'T-12', '확인 필요', '끝남', '할 일', '완료', '검', '기', ''];
  for (const mod of Object.keys(ko.rules.mods)) {
    for (const word of words) assert.equal(ko.rules.mods[mod](word), webKo.rules.mods[mod](word), `${mod} ${word}`);
  }
});

// AI 가 알아보는 고정 토막(줄머리, 끝 괄호의 ask · note, 명령 이름, 옵션)은 어느 언어의 글이든 그대로
const HEADS = ['openticket file: ', 'openticket wait: ', 'openticket role: ', 'openticket: ', 'Open ticket: '];
const COMMANDS = /\bopenticket (?:init|hook|survey|import|doctor|webp|serve|url|config|people|list|show|new|set|move|step|check|ask|decide|answer|comment|attach|turn|draw|point|events|wait|watch)\b/g;
const tokens = (text) => [...new Set([...text.matchAll(COMMANDS), ...text.matchAll(/--[a-z][a-z-]*/g)].map((m) => m[0]))].toSorted();
test('고정 토막: 줄머리 · 끝 괄호의 ask · note · 글 속의 명령과 옵션이 언어마다 같음', () => {
  for (const [key, value] of Object.entries(ko.text)) {
    const head = HEADS.find((h) => forms(value)[0].startsWith(h));
    for (const text of forms(en.text[key])) {
      if (head) assert.ok(text.startsWith(head), `${key}: ${head}`);
      assert.deepEqual(tokens(text), tokens(forms(value)[0]), key);
    }
  }
  for (const [lang, pack] of Object.entries(PACKS)) {
    for (const key of ['event.said.ask', 'event.said.askWritten']) for (const text of forms(pack.text[key])) assert.match(text, /^ask: /, `${lang} ${key}`);
    for (const key of ['event.said.note', 'event.said.noteWritten']) for (const text of forms(pack.text[key])) assert.match(text, /^note\b/, `${lang} ${key}`);
  }
});

/* 소스의 글: 따옴표 글과 템플릿 글의 글 조각(${…} 는 빼고). 주석 · 정규식은 건너뜀.
   정규식인지 나눗셈인지는 앞의 뜻 있는 글자 · 낱말로 가름(흔한 셈). 끝나지 않은 템플릿이면 던짐(셈이 틀어진 것을 넘기지 않게) */
function codeStrings(src) {
  const strings = [];
  const holes = [];
  let prev = '';
  let i = 0;
  // 템플릿 글 조각 하나(i 는 ` 나 ${…} 의 } 바로 뒤): ` 에서 끝나면 닫고, ${ 에서 멈추면 그 안의 코드로
  const piece = () => {
    let text = '';
    while (i < src.length) {
      if (src[i] === '\\') {
        text += src.slice(i, i + 2);
        i += 2;
      } else if (src[i] === '`') {
        i++;
        return strings.push(text);
      } else if (src[i] === '$' && src[i + 1] === '{') {
        i += 2;
        holes.push(0);
        return strings.push(text);
      } else {
        text += src[i++];
      }
    }
    throw new Error('끝나지 않은 템플릿 글');
  };
  while (i < src.length) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') {
      const end = src.indexOf('\n', i);
      i = end < 0 ? src.length : end;
    } else if (c === '/' && src[i + 1] === '*') {
      i = src.indexOf('*/', i + 2) + 2;
    } else if (c === '\'' || c === '"') {
      let j = i + 1;
      while (j < src.length && src[j] !== c) j += src[j] === '\\' ? 2 : 1;
      strings.push(src.slice(i + 1, j));
      i = j + 1;
      prev = c;
    } else if (c === '`' || (c === '}' && holes.at(-1) === 0)) {
      if (c === '}') holes.pop();
      i++;
      piece();
      prev = '`';
    } else if (c === '/' && (!/[\w$)\]'"`]/.test(prev) || /\b(return|typeof|case|in|of)\s*$/.test(src.slice(Math.max(0, i - 12), i)))) {
      let inClass = false;
      for (i++; i < src.length && (src[i] !== '/' || inClass); i++) {
        if (src[i] === '\\') i++;
        else if (src[i] === '[') inClass = true;
        else if (src[i] === ']') inClass = false;
      }
      i++;
      prev = '/';
    } else {
      if (holes.length && c === '{') holes[holes.length - 1]++;
      if (holes.length && c === '}') holes[holes.length - 1]--;
      if (!/\s/.test(c)) prev = c;
      i++;
    }
  }
  return strings;
}

// 명령 · 서버 · 훅의 글은 언어 묶음(src/i18n/)에만: 코드의 글에 한글이 남으면 그 자리를 찍음. 언어 이름(LANGS 의 값)은 언어 틀에 두는 자리라 둠
test('남은 한글 없음: src/ 의 코드 글(따옴표 글 · 템플릿 글)에 한글이 없음. 주석 · 정규식과 언어 묶음(src/i18n/)은 빼고', () => {
  // 셈이 글을 찾는지 먼저: 따옴표 글과 템플릿 글 조각만, 주석 · 정규식은 빼고
  assert.deepEqual(codeStrings("const a = '가'; // 나\n/* 다 */ b = `라${c ? `바${d}` : 'x'}마` + /바/.test(x) / 2;"), ['가', '라', '바', '', 'x', '마']);
  const allowed = new Set(Object.values(LANGS));
  const files = readdirSync(SRC, { recursive: true }).filter((path) => path.endsWith('.js') && !path.split(/[\\/]/).includes('i18n'));
  assert.ok(files.length > 30, `${files.length}파일`);
  const found = files.flatMap((path) => codeStrings(readFileSync(join(SRC, path), 'utf8'))
    .filter((text) => /\p{Script=Hangul}/u.test(text) && !allowed.has(text)).map((text) => `${path}: ${text.slice(0, 60)}`));
  assert.deepEqual(found, []);
});
