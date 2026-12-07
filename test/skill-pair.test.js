import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import en from '../src/i18n/en.js';
import ko from '../src/i18n/ko.js';
import webEn from '../web/i18n/en.js';
import webKo from '../web/i18n/ko.js';

// 스킬의 두 판을 묶음(크기 한도는 skill-size.test.js). 한국어판(skills/openticket/)이 원본이고, 영어판(skills/openticket/en/)은
// 같은 파일 · 같은 짜임 · 같은 명령 글을 따라감. 영어판 파일마다 짝 한국어 파일의 지문(sha256 앞 12자)을 기준 파일(test/fixtures/skill-pair.json: 판에서 본 경로 → 지문)에 두어
// 한국어판만 고치면 떨어짐. 두 판을 맞춘 뒤 지문만 다시 씀: OPENTICKET_WRITE_SKILL_PAIR=1 node --test test/skill-pair.test.js
const KO = fileURLToPath(new URL('../skills/openticket/', import.meta.url));
const EN = join(KO, 'en');
const MARKS = fileURLToPath(new URL('./fixtures/skill-pair.json', import.meta.url));
const HANGUL = /\p{Script=Hangul}/u;

// 판의 파일들(맨 위 폴더 skip 은 뺌): 판에서 본 경로, 차례대로
const filesOf = (root, skip = []) => readdirSync(root, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
  .map((entry) => relative(root, join(entry.parentPath, entry.name)).split(sep).join('/')).filter((path) => !skip.includes(path.split('/')[0])).sort();
const FILES = filesOf(KO, ['en']);
const read = (root, name) => readFileSync(join(root, name), 'utf8');

// 코드 울타리(```) 밖의 줄들
function proseLines(text) {
  let fenced = false;
  const lines = [];
  for (const line of text.split('\n')) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    else if (!fenced) lines.push(line);
  }
  return lines;
}
// 백틱 토막(같은 수의 백틱으로 닫는 꼴, 한 줄 안)
const spansOf = (text) => proseLines(text).flatMap((line) => [...line.matchAll(/(`+)(.*?[^`])\1(?!`)/g)].map((m) => (m[1].length > 1 ? m[2].trim() : m[2])));
// 제목 줄(머리 --- 밖)마다 단계 표시와 앞의 번호: '## 18.' · '### 3~8.' · 번호가 없으면 '# '
const headingsOf = (text) => proseLines(text.replace(/^---\n[\s\S]*?\n---\n/, '')).filter((line) => /^#{1,6} /.test(line)).map((line) => line.match(/^#+ [\d~.]*/)[0]);

test('짜임 짝: 두 판의 파일 목록이 같음', () => {
  assert.deepEqual(filesOf(EN), FILES);
});

test('짜임 짝: 파일마다 제목 번호의 차례가 같음', () => {
  for (const name of FILES) assert.deepEqual(headingsOf(read(EN, name)), headingsOf(read(KO, name)), name);
});

// 한국어판의 한글 없는 백틱 토막 가운데 영어판 같은 파일에 없어도 되는 것: [파일, 토막, 까닭]
const ENGLISH_BOARD = '한국어판이 일부러 적은 영어 보드의 예시(영어판은 그 자리에 자기 보기 값이나 한국어 보드 쪽을 적음)';
const TOKEN_EXCEPTIONS = [
  ['evals/prompts.md', 'Role: Designer(design) · agent or skill researcher-agent · what it does: screen design and copy', ENGLISH_BOARD],
  ['evals/prompts.md', 'openticket #3 config.changed - web@cli :: Frontend: Changed settings: language ko → en, …', ENGLISH_BOARD],
  ['references/commands.md', 'Role: Designer(design) · agent or skill researcher-agent · what it does: …', ENGLISH_BOARD],
  ['references/commands.md', 'openticket role: Designer(design) · agent or skill researcher-agent · what it does: screen design and copy', ENGLISH_BOARD],
  ['references/commands.md', '"talk":{"ai":"listening","design":"none","qa":"listening"}', '보기 값이 다름(영어판은 plan · web · server · legal · qa 보드의 talk)'],
  ['references/commands.md', '--host ai', '보기 값이 다름(영어판은 --host plan)'],
  ['references/events.md', 'Rule:', ENGLISH_BOARD],
  ['references/events.md', 'Recently finished: 2 (T-15, T-13)', ENGLISH_BOARD],
  ['references/events.md', 'Queued: Designer 1 (no conversation)', ENGLISH_BOARD],
  ['references/events.md', 'from the files 3 (not passed on)', ENGLISH_BOARD],
  ['references/events.md', 'openticket role: Designer(design) · agent or skill researcher-agent · what it does: …', ENGLISH_BOARD],
  ['references/events.md', 'ai@cli', '보기 값이 다름(영어판은 plan@cli)'],
  ['references/roles.md', 'openticket role: Designer(design) · agent or skill researcher-agent · what it does: screen design and copy', ENGLISH_BOARD],
  ['references/roles.md', 'openticket file: the agent or skill of design wasn\'t saved … · read: openticket people', ENGLISH_BOARD],
];

test('짜임 짝: 한국어판의 한글 없는 백틱 토막(명령 · 옵션 · 칸 이름 · 오류 코드 등)이 영어판 같은 파일에 있음. 예외는 까닭과 함께, 쓸모없어진 예외도 떨어짐', () => {
  const missing = FILES.flatMap((name) => {
    const english = read(EN, name);
    return [...new Set(spansOf(read(KO, name)))].filter((span) => !HANGUL.test(span) && !english.includes(span)).map((span) => `${name} ${span}`);
  });
  assert.deepEqual(missing.sort(), TOKEN_EXCEPTIONS.map(([name, span]) => `${name} ${span}`).sort());
});

// 명령 글(src/i18n/<언어>.js) 한 열쇠의 토막. 한국어는 자리표 · 줄바꿈 사이의 글에서 한글 6자 이상인 것(이것을 담은 백틱 토막이 그 열쇠를 옮긴 것),
// 영어는 문장부호에서도 쪼갠 10자 이상인 것(줄여 옮긴 인용도 맞게), 없으면 가장 긴 것
const SLOT = /\{[A-Za-z][A-Za-z0-9]*(?::[^{}]+)?\}/;
const formsOf = (value) => (typeof value === 'string' ? [value] : Object.values(value));
const piecesOf = (value, split) => formsOf(value).flatMap((text) => text.split(split)).map((piece) => piece.trim()).filter(Boolean);
const koPieces = (key) => piecesOf(ko.text[key], new RegExp(`${SLOT.source}|\\n`)).filter((piece) => (piece.match(/\p{Script=Hangul}/gu) ?? []).length >= 6);
function enPieces(key) {
  const pieces = piecesOf(en.text[key], new RegExp(`${SLOT.source}|[\\n.,:;()·…"“”\\[\\]]+`));
  const long = pieces.filter((piece) => piece.length >= 10);
  return long.length ? long : pieces.toSorted((a, b) => b.length - a.length).slice(0, 1);
}

// 한국어판이 옮긴 열쇠 가운데 영어판 같은 파일에 그 영어 글이 없어도 되는 것: [파일, 열쇠, 까닭]
const QUOTE_EXCEPTIONS = [
  ['references/commands.md', 'config.check.kindExactly', '잘못 셈: 한국어판의 인용은 config.check.statusCount 의 글인데 한글 토막(개여야 함(지금)이 같음'],
  ['references/commands.md', 'word.approve.notify', '보기 값이 다름(config 출력 예가 한국어판은 notify, 영어판은 ask)'],
  ['references/events.md', 'hook.ruleReview', '영어판은 규칙 줄을 통째로 옮기지 않고 끝 토막만 적음(규칙 줄 전체는 commands.md)'],
];

test('출력 인용 짝: 한국어판이 옮긴 명령 글 열쇠마다 영어판 같은 파일에 그 열쇠의 영어 글 토막. 예외는 까닭과 함께, 쓸모없어진 예외도 떨어짐', () => {
  const missing = FILES.flatMap((name) => {
    const spans = spansOf(read(KO, name));
    const english = read(EN, name);
    return Object.keys(ko.text).filter((key) => koPieces(key).some((piece) => spans.some((span) => span.includes(piece))))
      .filter((key) => !enPieces(key).some((piece) => english.includes(piece))).map((key) => `${name} ${key}`);
  });
  assert.deepEqual(missing.sort(), QUOTE_EXCEPTIONS.map(([name, key]) => `${name} ${key}`).sort());
});

test('지문: 기준 파일에 영어판 파일마다 짝 한국어 파일의 sha256 앞 12자. 한국어판만 고치면 떨어짐', () => {
  const marks = Object.fromEntries(FILES.map((name) => [name, createHash('sha256').update(readFileSync(join(KO, name))).digest('hex').slice(0, 12)]));
  if (process.env.OPENTICKET_WRITE_SKILL_PAIR === '1') writeFileSync(MARKS, `${JSON.stringify(marks, null, 2)}\n`);
  const saved = JSON.parse(readFileSync(MARKS, 'utf8'));
  const changed = Object.keys({ ...saved, ...marks }).filter((name) => saved[name] !== marks[name]);
  assert.deepEqual(changed, [], `${changed.join(' · ')}: 한국어판이 바뀜. 영어판을 맞춘 뒤 지문을 다시 씀`);
});

test('안내 카드: 판마다 guide.md 가 적은 카드 제목(첫 백틱 토막)이 그 언어 화면 글의 tour.guide.card', () => {
  for (const [root, web] of [[KO, webKo], [EN, webEn]]) assert.equal(spansOf(read(root, 'references/guide.md'))[0], web.text['tour.guide.card']);
});
