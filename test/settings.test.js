import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { boardOf } from '../src/core/cards.js';
import { changeConfig } from '../src/core/config.js';
import { eventLine } from '../src/core/events.js';
import { startServer } from '../src/server/server.js';
import { readConfigFile } from '../src/store/board.js';
import { formatTicket } from '../src/store/ticket-file.js';
import { CHANGE_GROUPS, foldChanges, lastChanges as screenChanges, renamedCount } from '../web/config.js';
import { ctx, sampleBoard, tempDir } from './helpers.js';

// 설정 2차: 화면 · 명령에서 바꾸는 설정(언어 · 단계 이름 · 먼저 묻기 넷 · 숫자 셋)과 미리 묻기(dryRun), 읽는 길 GET /api/config, 보드 답의 보내기 칸
const MAIN = fileURLToPath(new URL('../src/cli/main.js', import.meta.url));
const { state } = await sampleBoard();
const levels = (names) => state.config.levels.map((level, i) => ({ id: level.id, name: names[i] ?? level.name }));
// 거절의 [코드, 자리, 까닭 이름]
const refusal = (input, board = state) => {
  try {
    changeConfig(board, input, ctx('me'));
  } catch (error) {
    return [error.code, error.details?.field, error.details?.reason];
  }
  return assert.fail('거절되어야 함');
};
const FIVE = [
  { id: 'todo', name: '할 일', kind: 'todo' }, { id: 'doing', name: '진행 중', kind: 'doing' }, { id: 'check', name: '검수', kind: 'doing' },
  { id: 'review', name: '확인 필요', kind: 'review' }, { id: 'done', name: '끝남', kind: 'done' },
];

test('설정의 새 칸: 단계 이름 · 먼저 묻기 넷(ask · off) · 숫자 셋. changed 는 [전, 후], 기록은 받는 곳 없이(아무도 안 깨움)', () => {
  const body = {
    levels: levels(['목표']), notices: { cascadeDates: 'off', rejectReason: 'off' },
    wake: { debounceMs: 10000 }, check: { everyEdits: 0 }, content: { maxBytes: 524288 },
  };
  const result = changeConfig(state, body, ctx('me'));
  assert.deepEqual(result.answer.changed, {
    levels: [state.config.levels, levels(['목표'])], cascadeDates: ['ask', 'off'], rejectReason: ['ask', 'off'],
    debounceMs: [3000, 10000], everyEdits: [10, 0], maxBytes: [1048576, 524288],
  });
  assert.deepEqual([result.config.levels[0].name, result.config.notices.rejectReason, result.config.wake, result.config.check, result.config.content],
    ['목표', 'off', { debounceMs: 10000 }, { everyEdits: 0 }, { maxBytes: 524288 }]);
  const { lang, statuses, notices, wake, check, content, spec, moved, done, held } = result.answer;
  assert.deepEqual([lang, statuses, notices.cascadeDates, wake, check, content, spec, moved, done, held],
    ['ko', state.config.statuses, 'off', { debounceMs: 10000 }, { everyEdits: 0 }, { maxBytes: 524288 }, 1, [], [], []]);
  const [event] = result.events;
  assert.deepEqual([result.events.length, event.type, event.to, event.for, event.wake, event.by, event.via], [1, 'config.changed', null, undefined, 'none', 'me', 'browser']);
  assert.equal(eventLine({ seq: 61, ...event }, { ...state, config: result.config }),
    'openticket #61 config.changed - me@browser :: 나: 설정 바꿈: 단계 이름 마일스톤 → 목표, 묻기 cascadeDates ask → off, 묻기 rejectReason ask → off, '
    + '깨우기 지연 3000ms → 10000ms, 자동 점검 10 → 0, 한도 1MB → 512KB');
  // 같은 값을 다시 보내면 바뀐 것 없음(쓰지도 기록하지도 않음)
  const again = changeConfig({ ...state, config: result.config }, body, ctx('me'));
  assert.deepEqual([again.config, again.events, again.answer.changed], [undefined, [], {}]);
});

test('미리 묻기(dryRun): 같은 검사 · 같은 셈을 하고 쓰지 않음. 답은 바뀐 뒤의 값과 dryRun, 이름만 바꿔도 moved 는 빈 목록, 보관한 카드는 archived', () => {
  const dry = changeConfig(state, { notices: { approveDone: 'notify' }, dryRun: true }, ctx('me'));
  assert.deepEqual([dry.config, dry.tickets, dry.events], [undefined, [], []]);
  assert.deepEqual([dry.answer.dryRun, dry.answer.changed, dry.answer.done, dry.answer.notices.approveDone], [true, { approveDone: ['ask', 'notify'] }, ['T-15'], 'notify']);
  const renamed = changeConfig(state, { statuses: state.config.statuses.map((s) => (s.id === 'todo' ? { ...s, name: '대기' } : s)), dryRun: true }, ctx('me'));
  assert.deepEqual([renamed.answer.moved, renamed.answer.dryRun, renamed.events], [[], true, []]);
  assert.equal(changeConfig(state, { dryRun: false, wake: { debounceMs: 0 } }, ctx('me')).answer.dryRun, undefined);

  // 검수 칸을 빼면 거기 있던 카드(보관한 것 포함)가 옮겨 감
  const tickets = { ...state.tickets, 'T-11': { ...state.tickets['T-11'], status: 'check' }, 'T-8': { ...state.tickets['T-8'], status: 'check', archivedAt: '2026-12-02T10:00:00+09:00' } };
  const board = { ...state, config: { ...state.config, statuses: FIVE }, tickets };
  const moved = changeConfig(board, { statuses: FIVE.filter((s) => s.id !== 'check'), moves: { check: 'doing' }, dryRun: true }, ctx('me'));
  assert.deepEqual(moved.answer.moved.toSorted((a, b) => a.id.localeCompare(b.id)), [
    { id: 'T-11', from: 'check', to: 'doing' }, { id: 'T-8', from: 'check', to: 'doing', archived: true },
  ]);
});

test('틀린 값은 invalid_field 와 자리(details.field) · 까닭 이름(details.reason). 여럿이면 몸통 모양 → 모르는 칸 → 언어 → 단계 → 칸 → 묻기 → 숫자 → moves 차례', () => {
  assert.deepEqual(refusal({ notices: 'x' }), ['invalid_field', 'notices', 'bad_shape']);
  assert.deepEqual(refusal({ wake: [] }), ['invalid_field', 'wake', 'bad_shape']);
  assert.deepEqual(refusal({ dryRun: 'yes' }), ['invalid_field', 'dryRun', 'bad_shape']);
  // 이 컴퓨터의 칸(config.local.json)과 바꿀 수 없는 칸은 모르는 칸
  for (const key of ['llmCommand', 'apiUrl', 'defaultMode', 'defaultSession', 'port', 'people', 'spec', 'sample', 'confirm']) {
    assert.deepEqual(refusal({ [key]: 'x' }), ['invalid_field', key, 'unknown_field'], key);
  }
  assert.deepEqual(refusal({ wake: { debounce: 1 } }), ['invalid_field', 'wake.debounce', 'unknown_field']);
  assert.deepEqual(refusal({ notices: { approveDon: 'ask' } }), ['invalid_field', 'notices.approveDon', 'unknown_field']);
  for (const lang of ['fr', 'ko-KR', 'EN', 1, null, ['ko'], ['en']]) assert.deepEqual(refusal({ lang }), ['invalid_field', 'lang', 'lang_unknown'], JSON.stringify(lang));
  for (const names of [[], levels(['목표']).slice(0, 3), levels(['0123456789abc']), levels(['목표', '목표']), levels(['두\n줄']), levels(['  '])]) {
    assert.deepEqual(refusal({ levels: names }), ['invalid_field', 'levels', 'levels_invalid'], JSON.stringify(names));
  }
  assert.deepEqual(refusal({ levels: levels([]).toReversed() }), ['invalid_field', 'levels', 'levels_invalid']);
  assert.deepEqual(refusal({ levels: levels([]).map((l) => ({ ...l, color: 'x' })) }), ['invalid_field', 'levels', 'levels_invalid']);
  assert.deepEqual(refusal({ statuses: FIVE.slice(0, 2) }), ['invalid_field', 'statuses', 'statuses_invalid']);
  // 먼저 묻기 넷은 ask · off 만, 끝난 일의 확인은 셋. 사람 확인 칸을 빼며 ask 로 두면 review_needed
  for (const [kind, value] of [['cascadeDates', 'notify'], ['rejectReason', 'notify'], ['evidenceForReview', 'x'], ['approveDone', 'auto']]) {
    assert.deepEqual(refusal({ notices: { [kind]: value } }), ['invalid_field', `notices.${kind}`, 'notice_value'], kind);
  }
  assert.deepEqual(refusal({ statuses: FIVE.filter((s) => s.kind !== 'review') }), ['invalid_field', 'notices.approveDone', 'review_needed']);
  for (const [group, field, value] of [['wake', 'debounceMs', -1], ['wake', 'debounceMs', 60001], ['wake', 'debounceMs', '3000'], ['wake', 'debounceMs', 1.5],
    ['check', 'everyEdits', 1001], ['content', 'maxBytes', 65535], ['content', 'maxBytes', 10485761], ['content', 'maxBytes', 2 ** 53]]) {
    assert.deepEqual(refusal({ [group]: { [field]: value } }), ['invalid_field', `${group}.${field}`, 'out_of_range'], `${field} ${value}`);
  }
  try {
    changeConfig(state, { content: { maxBytes: 1 } }, ctx('me'));
  } catch (error) {
    assert.deepEqual([error.details.min, error.details.max], [65536, 10485760]);
  }
  assert.deepEqual(refusal({ statuses: FIVE, moves: { check: 'later' } }), ['invalid_field', 'moves', 'moves_invalid']);
  assert.deepEqual(refusal({ statuses: FIVE, moves: { check: 5 } }), ['invalid_field', 'moves', 'moves_invalid']);
  const notify = { ...state, config: { ...state.config, notices: { ...state.config.notices, approveDone: 'notify' } } };
  assert.deepEqual(refusal({ statuses: FIVE.filter((s) => s.kind !== 'review') }, notify), ['invalid_field', 'moves', 'moves_needed']);
  // 차례
  assert.deepEqual(refusal({ notices: 'x', foo: 1 }), ['invalid_field', 'notices', 'bad_shape']);
  assert.deepEqual(refusal({ foo: 1, lang: 'fr' }), ['invalid_field', 'foo', 'unknown_field']);
  assert.deepEqual(refusal({ lang: 'fr', levels: [] }), ['invalid_field', 'lang', 'lang_unknown']);
  assert.deepEqual(refusal({ levels: [], statuses: [] }), ['invalid_field', 'levels', 'levels_invalid']);
  assert.deepEqual(refusal({ statuses: [], notices: { rejectReason: 'x' } }), ['invalid_field', 'statuses', 'statuses_invalid']);
  assert.deepEqual(refusal({ notices: { rejectReason: 'x' }, wake: { debounceMs: -1 } }), ['invalid_field', 'notices.rejectReason', 'notice_value']);
  assert.deepEqual(refusal({ wake: { debounceMs: -1 }, statuses: FIVE, moves: { check: 'later' } }), ['invalid_field', 'wake.debounceMs', 'out_of_range']);
});

test('설정에 없는 칸의 티켓(번호가 constructor · toString · __proto__ 같은 것)은 moves 에 제 칸으로 있을 때만 옮김. 다른 설정 바꿈은 그 티켓을 안 건드림', () => {
  const odd = { 'T-11': 'constructor', 'T-12': 'toString', 'T-13': '__proto__' };
  const tickets = { ...state.tickets, ...Object.fromEntries(Object.entries(odd).map(([id, status]) => [id, { ...state.tickets[id], status }])) };
  const board = { ...state, tickets };
  for (const body of [{ wake: { debounceMs: 0 } }, { statuses: state.config.statuses.map((s) => (s.id === 'todo' ? { ...s, name: '대기' } : s)) }]) {
    const result = changeConfig(board, body, ctx('me'));
    assert.deepEqual([result.answer.moved, result.tickets], [[], []], JSON.stringify(body));
  }
  const asked = changeConfig(board, { wake: { debounceMs: 0 }, moves: JSON.parse('{"constructor": "doing", "__proto__": "todo"}') }, ctx('me'));
  assert.deepEqual(asked.answer.moved.toSorted((a, b) => a.id.localeCompare(b.id)), [{ id: 'T-11', from: 'constructor', to: 'doing' }, { id: 'T-13', from: '__proto__', to: 'todo' }]);
});

test('칸 · 단계 이름(쓰는 길)은 안 보이는 글자 · 조절 글자 · 방향 글자 · 줄 나눔 글자를 안 받음. 그런 글자만으로 된 이름은 빈 이름', () => {
  for (const name of ['\u200B', '\u200B\u200B', '목\u200B표', '\u202E목표', '목표\u0007', '목\u2028표', '목\u2029표', '\u3164']) {
    assert.deepEqual(refusal({ levels: levels([name]) }), ['invalid_field', 'levels', 'levels_invalid'], JSON.stringify(name));
    const statuses = state.config.statuses.map((s) => (s.id === 'todo' ? { ...s, name } : s));
    assert.deepEqual(refusal({ statuses }), ['invalid_field', 'statuses', 'statuses_invalid'], JSON.stringify(name));
  }
  // 그림 글자에 붙는 U+FE0F 는 받음
  assert.equal(changeConfig(state, { levels: levels(['목표\u2B50\uFE0F']) }, ctx('me')).config.levels[0].name, '목표\u2B50\uFE0F');
});

test('언어를 바꾸면 처음 그대로인 이름(칸 넷 · 마일스톤 · 나 · 옛 역할 넷)만 새 언어의 이름으로, 되돌리면 되돌아옴. 같은 언어면 바뀐 것 없음', () => {
  const board = { ...state, config: { ...state.config, statuses: state.config.statuses.map((s) => (s.id === 'doing' ? { ...s, name: '작업 중' } : s)) } };
  const en = changeConfig(board, { lang: 'en' }, ctx('me'));
  assert.deepEqual([en.config.lang, en.answer.lang], ['en', 'en']);
  assert.deepEqual(en.config.statuses.map((s) => s.name), ['To do', '작업 중', 'Review', 'Done']);
  assert.deepEqual(en.config.levels.map((l) => l.name), ['milestone', 'epic', 'feature', 'task']);
  assert.deepEqual(en.config.people.map((p) => p.name), ['Me', 'Planner', 'Frontend', 'Backend', 'Legal']);
  assert.deepEqual(Object.keys(en.answer.changed).toSorted(), ['lang', 'levels', 'people', 'statuses']);
  assert.deepEqual(en.answer.changed.lang, ['ko', 'en']);
  assert.match(eventLine({ seq: 7, ...en.events[0] }, { ...board, config: en.config }), /:: Me: 설정 바꿈: 언어 ko → en, 상태 칸 .* → To do · 작업 중 · Review · Done, 참여자 이름 나 → Me\(me\).*, 단계 이름 마일스톤 → milestone$/);
  const back = changeConfig({ ...board, config: en.config }, { lang: 'ko' }, ctx('me'));
  assert.deepEqual(back.config.statuses.map((s) => s.name), ['할 일', '작업 중', '확인 필요', '끝남']);
  assert.deepEqual(back.config.people.map((p) => p.name), state.config.people.map((p) => p.name));
  assert.deepEqual(changeConfig(state, { lang: 'ko' }, ctx('me')).answer.changed, {});
});

// 서버: 보드 하나를 띄워 주소로 부름
async function serve(dir, options = {}) {
  const server = await startServer({ dir, port: 0, ...options });
  const base = `http://127.0.0.1:${server.port}`;
  const api = async (method, path, body, headers = {}) => {
    const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-openticket-via': 'browser', ...headers }, body: body && JSON.stringify(body) });
    return { status: res.status, ...(await res.json()) };
  };
  return { server, api };
}
const settle = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// 기록 · 보드 답에 바라는 것이 생길 때까지(점검은 쓰기 뒤에 따로 돎). 바쁜 기계를 생각해 넉넉히
async function until(read, ok) {
  for (let i = 0; i < 400; i++) {
    const value = await read();
    if (ok(value)) return value;
    await settle(25);
  }
  throw new Error('기다린 것이 오지 않음');
}

test('GET /api/config: 설정 쪽이 읽는 칸(기본값을 채운 것). 이 컴퓨터의 값은 안 싣고, 다른 사이트의 요청은 지금 쓰기 주소와 같이 막음', async () => {
  const { dir } = await sampleBoard();
  const { server, api } = await serve(dir);
  try {
    const { ok, data } = await api('GET', '/api/config');
    assert.equal(ok, true);
    assert.deepEqual(Object.keys(data), ['spec', 'lang', 'levels', 'statuses', 'notices', 'wake', 'check', 'content', 'sprints', 'lastChange']);
    assert.deepEqual([data.spec, data.lang, data.wake, data.check, data.content, data.notices.rejectReason], [1, 'ko', { debounceMs: 3000 }, { everyEdits: 10 }, { maxBytes: 1048576 }, 'ask']);
    const cross = await api('GET', '/api/config', undefined, { origin: 'http://evil.example' });
    assert.deepEqual([cross.status, cross.error.code], [400, 'bad_request']);
    // 이 컴퓨터의 칸은 PATCH 로도 못 바꿈
    for (const key of ['llmCommand', 'apiUrl', 'defaultMode', 'defaultSession', 'port']) {
      const refused = await api('PATCH', '/api/config', { [key]: 'x' });
      assert.deepEqual([refused.status, refused.error.code, refused.error.details.reason], [400, 'invalid_field', 'unknown_field'], key);
    }
    // 언어는 글 그대로만(목록의 값이 든 배열도 거절)
    const listed = await api('PATCH', '/api/config', { lang: ['en'] });
    assert.deepEqual([listed.status, listed.error.details.reason, (await api('GET', '/api/config')).data.lang], [400, 'lang_unknown', 'ko']);
  } finally {
    await server.close();
  }
});

test('GET /api/config 의 lastChange: 바꿈 열쇠(config.changed 의 data 칸 이름)마다 마지막으로 바꾼 기록 {by, at, seq}. AI 역할이 명령으로 바꾼 것도 그 역할로, 파일에 있던 기록이면 origin: file. 화면의 묶음이 그 열쇠로 읽음', async () => {
  const { dir } = await sampleBoard();
  // 파일에 있던 기록(이 컴퓨터의 표시 없이 덧붙인 줄): 언어를 바꿨다는 config.changed
  const lines = (await readFile(join(dir, 'events.jsonl'), 'utf8')).split('\n').filter(Boolean);
  const seq = (lines.length ? JSON.parse(lines.at(-1)).seq : 0) + 1;
  const at = '2026-12-01T09:00:00+09:00';
  await writeFile(join(dir, 'events.jsonl'), [...lines, JSON.stringify({ seq, at, type: 'config.changed', ticket: null, by: 'plan', via: 'cli', session: null, to: null, wake: 'none', data: { lang: ['ko', 'ko'] } }), ''].join('\n'));
  const { server, api } = await serve(dir);
  try {
    assert.deepEqual((await api('GET', '/api/config')).data.lastChange, { lang: { by: 'plan', at, seq, origin: 'file' } });
    const ai = { 'x-openticket-via': 'cli', 'x-openticket-as': 'plan' };
    assert.equal((await api('PATCH', '/api/config', { notices: { rejectReason: 'off', approveDone: 'notify' }, check: { everyEdits: 5 } }, ai)).ok, true);
    assert.equal((await api('PATCH', '/api/config', { wake: { debounceMs: 1000 }, notices: { cascadeDates: 'off' } })).ok, true);
    assert.equal((await api('POST', '/api/people', { action: 'about', id: 'plan', about: '기획을 맡음' }, ai)).ok, true);
    const events = (await api('GET', '/api/events')).data.filter((e) => e.type === 'config.changed');
    const [byAi, byMe, people] = events.slice(-3).map((e) => ({ by: e.by, at: e.at, seq: e.seq }));
    assert.deepEqual([byAi.by, byMe.by, people.by], ['plan', 'me', 'plan']);
    const { lastChange } = (await api('GET', '/api/config')).data;
    assert.deepEqual(lastChange, {
      lang: { by: 'plan', at, seq, origin: 'file' }, approveDone: byAi, rejectReason: byAi, everyEdits: byAi, cascadeDates: byMe, debounceMs: byMe, people,
    });
    // 화면(web/config.js)의 묶음은 이 열쇠들로 읽음: 먼저 묻기 · 숫자는 그 묶음의 열쇠 가운데 나중 것. 참여자 밖의 열쇠는 모두 화면의 묶음에 듦
    assert.deepEqual(screenChanges({ lastChange }), { lang: lastChange.lang, statuses: undefined, levels: undefined, approveDone: byAi, asks: byMe, numbers: byMe, sprints: undefined });
    assert.deepEqual(Object.keys(lastChange).filter((key) => key !== 'people' && !Object.values(CHANGE_GROUPS).flat().includes(key)), []);
    // 바꾼 것이 없는 쓰기(같은 값)는 기록이 없어 그대로
    assert.equal((await api('PATCH', '/api/config', { wake: { debounceMs: 1000 } }, ai)).ok, true);
    assert.deepEqual((await api('GET', '/api/config')).data.lastChange.debounceMs, byMe);
  } finally {
    await server.close();
  }
});

test('설정 바꿈 기록의 칸 · 단계 · 참여자 목록은 줄마다 규격의 칸만: 설정 파일 줄 안의 모르는 칸은 기록 · 답에 안 실리고 파일에는 남음', async () => {
  const { dir } = await sampleBoard();
  const path = join(dir, 'config.json');
  // 더 새 도구가 적은 것처럼 칸 · 단계 · 참여자의 줄마다 모르는 칸
  const config = JSON.parse(await readFile(path, 'utf8'));
  const memo = '받은 보드의 글';
  const odd = (list) => list.map((item) => ({ ...item, memo }));
  await writeFile(path, JSON.stringify({ ...config, statuses: odd(config.statuses), levels: odd(config.levels), people: odd(config.people) }, null, 2));
  const { server, api } = await serve(dir);
  try {
    // 화면처럼 칸은 id · name · kind, 단계는 id · name 만 보냄
    const statuses = await api('PATCH', '/api/config', { statuses: config.statuses.map(({ id, name, kind }) => ({ id, name: id === 'doing' ? '하는 중' : name, kind })) });
    const levels = await api('PATCH', '/api/config', { levels: config.levels.map(({ id, name }) => ({ id, name: id === 'milestone' ? '목표' : name })) });
    const people = await api('POST', '/api/people', { action: 'rename', id: 'plan', name: '기획' });
    assert.deepEqual([statuses.status, levels.status, people.status], [200, 200, 200]);
    // 기록(events.jsonl, GET /api/events, 기다리기의 --json 봉투는 같은 줄)과 답의 changed 에 모르는 칸이 없음
    const records = (await api('GET', '/api/events')).data.filter((e) => e.type === 'config.changed');
    const lines = (await readFile(join(dir, 'events.jsonl'), 'utf8')).split('\n').filter((line) => line.includes('"config.changed"'));
    assert.deepEqual([records.length, lines.length], [3, 3]);
    for (const text of [...lines, ...records.map((e) => JSON.stringify(e)), JSON.stringify(statuses.data.changed), JSON.stringify(levels.data.changed)]) assert.ok(!text.includes(memo), text);
    const plan = config.people.find((p) => p.id === 'plan');
    assert.deepEqual(records.map((e) => e.data), [
      { statuses: [config.statuses, config.statuses.map((s) => (s.id === 'doing' ? { ...s, name: '하는 중' } : s))] },
      { levels: [config.levels, config.levels.map((l) => (l.id === 'milestone' ? { ...l, name: '목표' } : l))] },
      { people: [config.people, config.people.map((p) => (p === plan ? { ...p, name: '기획' } : p))] },
    ]);
    assert.deepEqual([statuses.data.changed, levels.data.changed], [records[0].data, records[1].data]);
    // 화면(web/config.js)이 읽는 것: 기록은 열쇠만, 언어를 바꾼 답은 번호 · 이름만
    assert.deepEqual(Object.keys(foldChanges({}, records)), ['statuses', 'levels']);
    assert.deepEqual([renamedCount(statuses.data.changed), renamedCount(levels.data.changed), renamedCount({ people: records[2].data.people })], [1, 1, 1]);
    // 파일에는 남음
    const saved = JSON.parse(await readFile(path, 'utf8'));
    for (const key of ['statuses', 'levels', 'people']) assert.ok(saved[key].every((item) => item.memo === memo), key);
    assert.deepEqual([saved.statuses[1].name, saved.levels[0].name, saved.people.find((p) => p.id === 'plan').name], ['하는 중', '목표', '기획']);
  } finally {
    await server.close();
  }
});

test('설정 바꿈 기록의 참여자 줄은 규격의 칸 가운데 글 값만: 받은 보드의 me 줄에 든 객체 · 배열(host · handover)은 참여자를 더하거나 언어를 바꿔도 기록 · 답에 안 실리고 파일에는 남음', async () => {
  const { dir } = await sampleBoard();
  const path = join(dir, 'config.json');
  const config = JSON.parse(await readFile(path, 'utf8'));
  const memo = '받은 보드의 글';
  await writeFile(path, JSON.stringify({ ...config, people: config.people.map((p) => (p.id === 'me' ? { ...p, host: { memo }, handover: [memo] } : p)) }, null, 2));
  // 설정 검사는 사람 줄의 맡김 · 넘김을 보지 않아 틀린 칸 없이 읽힘
  assert.deepEqual((await readConfigFile(dir)).problems, []);
  const { server, api } = await serve(dir);
  try {
    const added = await api('POST', '/api/people', { action: 'add', id: 'design', name: '디자인' });
    const lang = await api('PATCH', '/api/config', { lang: 'en' });
    assert.deepEqual([added.status, lang.status], [200, 200]);
    const records = (await api('GET', '/api/events')).data.filter((e) => e.type === 'config.changed');
    const lines = (await readFile(join(dir, 'events.jsonl'), 'utf8')).split('\n').filter((line) => line.includes('"config.changed"'));
    assert.deepEqual([records.length, lines.length], [2, 2]);
    for (const text of [...lines, ...records.map((e) => JSON.stringify(e)), JSON.stringify(lang.data.changed)]) assert.ok(!text.includes(memo), text);
    // 사람 줄은 번호 · 이름 · 종류만
    const me = (name) => ({ id: 'me', name, kind: 'human' });
    assert.deepEqual(records.map((e) => e.data.people.map((side) => side.find((p) => p.id === 'me'))), [[me('나'), me('나')], [me('나'), me('Me')]]);
    // 파일에는 남음
    const saved = JSON.parse(await readFile(path, 'utf8')).people.find((p) => p.id === 'me');
    assert.deepEqual([saved.name, saved.host, saved.handover], ['Me', { memo }, [memo]]);
  } finally {
    await server.close();
  }
});

test('설정 바꿈 기록의 목록 줄은 이름 12자 · 번호 64자까지(넘으면 끝을 …): 손으로 적은 긴 이름 · 번호는 기록 · 답에서만 자르고 바뀜은 온 값으로 가름. 설정 파일은 그대로', async () => {
  const { dir } = await sampleBoard();
  const path = join(dir, 'config.json');
  const config = JSON.parse(await readFile(path, 'utf8'));
  // 칸(doing) · 단계(epic) · 역할(plan)의 이름이 300자, 손으로 더한 역할의 번호가 100자(web 이 그 역할에 맡김)
  const long = (char) => char.repeat(300);
  const far = 'r'.repeat(100);
  const cut = (text, size) => `${[...text].slice(0, size - 1).join('')}…`;
  const named = (list, id, name) => list.map((item) => (item.id === id ? { ...item, name } : item));
  const find = (list, id) => list.find((item) => item.id === id);
  const people = [...named(config.people, 'plan', long('기')).map((p) => (p.id === 'web' ? { ...p, host: far } : p)), { id: far, name: '긴 번호', kind: 'ai', color: 'role-5' }];
  await writeFile(path, JSON.stringify({ ...config, statuses: named(config.statuses, 'doing', long('진')), levels: named(config.levels, 'epic', long('에')), people }, null, 2));
  assert.deepEqual((await readConfigFile(dir)).problems, []);
  const { server, api } = await serve(dir);
  try {
    // 언어를 바꾸면 처음 이름이 바뀌어 세 목록이 한 기록에. 칸의 긴 이름은 끝 글자만 바꿔도 바뀜으로 셈해 씀(자른 기록의 전 · 후는 같음)
    const lang = await api('PATCH', '/api/config', { lang: 'en' });
    const renamed = `${long('진').slice(1)}행`;
    const statuses = await api('PATCH', '/api/config', { statuses: named(lang.data.statuses, 'doing', renamed) });
    assert.deepEqual([lang.status, statuses.status], [200, 200]);
    const records = (await api('GET', '/api/events')).data.filter((e) => e.type === 'config.changed');
    assert.deepEqual(records.map((e) => e.data), [lang.data.changed, statuses.data.changed]);
    const [{ statuses: [columns], levels: [levels], people: [roles] }, { statuses: pair }] = records.map((e) => e.data);
    assert.deepEqual([find(columns, 'doing').name, find(levels, 'epic').name, find(roles, 'plan').name, roles.at(-1).id, find(roles, 'web').host],
      [cut(long('진'), 12), cut(long('에'), 12), cut(long('기'), 12), cut(far, 64), cut(far, 64)]);
    assert.deepEqual(pair.map((side) => find(side, 'doing').name), [cut(long('진'), 12), cut(long('진'), 12)]);
    // 기록의 모든 줄: 이름은 12자, 번호 · 맡김은 64자 안
    const rows = records.flatMap((e) => ['statuses', 'levels', 'people'].flatMap((key) => (e.data[key] ?? []).flat()));
    assert.ok(rows.every((row) => [...row.name].length <= 12 && [row.id, row.host ?? ''].every((value) => [...value].length <= 64)));
    // 파일은 그대로(바꾼 칸 이름은 온 값 그대로)
    const saved = JSON.parse(await readFile(path, 'utf8'));
    assert.deepEqual([find(saved.statuses, 'doing').name, find(saved.levels, 'epic').name, find(saved.people, 'plan').name, saved.people.at(-1).id, find(saved.people, 'web').host],
      [renamed, long('에'), long('기'), far, far]);
  } finally {
    await server.close();
  }
  // 스프린트도 같은 셈(파일에서 읽을 때는 이름이 12자를 넘으면 목록째 빈 목록이라 판으로 지음)
  const board = { ...state, config: { ...state.config, sprints: [{ id: 's1', name: long('스'), start: '2026-12-01', due: '2026-12-07' }] } };
  const { events: [record] } = changeConfig(board, { sprints: [{ id: 's1', name: '1주차', start: '2026-12-01', due: '2026-12-07' }] }, ctx('me'));
  assert.deepEqual(record.data.sprints.map(([sprint]) => sprint.name), [cut(long('스'), 12), '1주차']);
});

test('PATCH /api/config 의 base: 판을 연 때의 칸 · 단계가 지금 설정과 다르면 쓰지 않고 409 conflict(columns_changed · levels_changed). dryRun 도 같고, base 가 없으면 전과 같음', async () => {
  const { dir } = await sampleBoard();
  const { server, api } = await serve(dir);
  try {
    const opened = (await api('GET', '/api/config')).data;
    // 판을 연 사이 다른 곳(명령)이 칸 이름 · 단계 이름을 바꿈
    const cli = { 'x-openticket-via': 'cli' };
    assert.equal((await api('PATCH', '/api/config', { statuses: opened.statuses.map((s) => (s.id === 'todo' ? { ...s, name: '할 것' } : s)) }, cli)).ok, true);
    const [config, events] = [await readFile(join(dir, 'config.json'), 'utf8'), (await api('GET', '/api/events')).data];
    for (const extra of [{}, { dryRun: true }]) {
      const stale = await api('PATCH', '/api/config', { statuses: opened.statuses, base: { statuses: opened.statuses }, ...extra });
      assert.deepEqual([stale.status, stale.error.code, stale.error.details], [409, 'conflict', { reason: 'columns_changed' }]);
      assert.equal(stale.error.message, '판을 연 사이 다른 곳이 상태 칸을 바꿔 쓰지 않음(설정을 다시 읽어 주세요)');
    }
    assert.equal(await readFile(join(dir, 'config.json'), 'utf8'), config);
    assert.deepEqual((await api('GET', '/api/events')).data, events);
    // 차례만 바뀌어도 다름(번호 · 이름 · 종류 · 차례). 단계도 같은 식
    const [first, second, ...rest] = (await api('GET', '/api/config')).data.statuses;
    assert.equal((await api('PATCH', '/api/config', { notices: { rejectReason: 'off' }, base: { statuses: [second, first, ...rest] } })).error.details.reason, 'columns_changed');
    assert.equal((await api('PATCH', '/api/config', { levels: levels(['목표']) }, cli)).ok, true);
    const levelStale = await api('PATCH', '/api/config', { levels: levels(['큰 목표']), base: { levels: opened.levels } });
    assert.deepEqual([levelStale.status, levelStale.error.code, levelStale.error.details], [409, 'conflict', { reason: 'levels_changed' }]);
    // 지금 판을 base 로 보내면 씀. base 가 없으면 견주지 않음(전과 같음)
    const now = (await api('GET', '/api/config')).data;
    assert.equal((await api('PATCH', '/api/config', { levels: levels(['큰 목표']), base: { statuses: now.statuses, levels: now.levels } })).ok, true);
    assert.equal((await api('PATCH', '/api/config', { statuses: opened.statuses })).ok, true);
  } finally {
    await server.close();
  }
  // base 의 꼴: 객체, 그 안은 statuses · levels 배열만
  assert.deepEqual(refusal({ base: [] }), ['invalid_field', 'base', 'bad_shape']);
  assert.deepEqual(refusal({ base: { statuses: 'todo' } }), ['invalid_field', 'base.statuses', 'bad_shape']);
  assert.deepEqual(refusal({ base: { people: [] } }), ['invalid_field', 'base.people', 'unknown_field']);
});

test('PATCH /api/config 의 dryRun: 파일 · 기록 · 점검을 안 건드리고 답만. 한도를 줄이면 새 한도를 넘는 파일 수(tooLarge)', async () => {
  const { dir } = await sampleBoard();
  await mkdir(join(dir, 'images', 'T-12'), { recursive: true });
  await writeFile(join(dir, 'images', 'T-12', '9.webp'), Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(70_000)]));
  const { server, api } = await serve(dir);
  try {
    await until(() => api('GET', '/api/board'), (board) => typeof board.data.check.at === 'string');
    const [config, events, check] = [await readFile(join(dir, 'config.json'), 'utf8'), (await api('GET', '/api/events')).data, (await api('GET', '/api/board')).data.check];
    const dry = await api('PATCH', '/api/config', { content: { maxBytes: 65536 }, dryRun: true });
    assert.deepEqual([dry.ok, dry.data.dryRun, dry.data.tooLarge, dry.data.changed, dry.data.content], [true, true, 1, { maxBytes: [1048576, 65536] }, { maxBytes: 65536 }]);
    assert.equal((await api('PATCH', '/api/config', { content: { maxBytes: 2097152 }, dryRun: true })).data.tooLarge, undefined);
    await settle(100);
    assert.equal(await readFile(join(dir, 'config.json'), 'utf8'), config);
    assert.deepEqual((await api('GET', '/api/events')).data, events);
    assert.deepEqual((await api('GET', '/api/board')).data.check, check);
    assert.deepEqual((await api('GET', '/api/config')).data.content, { maxBytes: 1048576 });
  } finally {
    await server.close();
  }
});

test('자동 점검: 끄면 마지막 결과를 비우고(맨 위 칩이 사라짐), 켜거나 한도를 바꾸면 그 쓰기 뒤에 바로 한 번 점검', async () => {
  const { dir, state: board } = await sampleBoard();
  await writeFile(join(dir, 'tickets', 'T-13.md'), formatTicket({ ...board.tickets['T-13'], owner: 'nobody' }));
  const { server, api } = await serve(dir);
  const checked = async () => (await api('GET', '/api/events')).data.filter((e) => e.type === 'board.checked');
  try {
    await until(checked, (list) => list.length === 1);
    assert.equal((await api('PATCH', '/api/config', { check: { everyEdits: 0 } })).ok, true);
    assert.deepEqual((await api('GET', '/api/board')).data.check, { count: 0, problems: [], at: null, seq: null });
    assert.equal((await api('PATCH', '/api/config', { check: { everyEdits: 5 } })).ok, true);
    // 다시 켠 점검이 찾은 문제는 손으로 고친 티켓 파일의 것이라 듣는 세션을 안 깨움
    const [, again] = await until(checked, (list) => list.length === 2);
    assert.deepEqual([again.data.count, again.wake], [1, 'none']);
    // 한도를 줄여 넘는 파일이 생기면 바로 점검이 짚음
    await mkdir(join(dir, 'images', 'T-12'), { recursive: true });
    await writeFile(join(dir, 'images', 'T-12', '9.webp'), Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(70_000)]));
    assert.equal((await api('PATCH', '/api/config', { content: { maxBytes: 65536 } })).ok, true);
    const [, , shrunk] = await until(checked, (list) => list.length === 3);
    assert.ok(shrunk.data.problems.some((p) => p.code === 'too_large'), JSON.stringify(shrunk.data));
  } finally {
    await server.close();
  }
});

test('보드 답의 delivery: 허락(allowed) · 파일에 적힌 방식(fileMode) · 명령과 주소가 있나만(글은 안 실음)', async () => {
  const { dir } = await sampleBoard();
  const local = { defaultSession: null, defaultMode: 'llm', llmCommand: 'notify-cmd --token SECRET-1', apiUrl: 'https://hook.example/SECRET-2', port: 4519 };
  await writeFile(join(dir, 'config.local.json'), JSON.stringify(local));
  for (const allowDelivery of [false, true]) {
    const { server, api } = await serve(dir, { allowDelivery });
    try {
      const board = await api('GET', '/api/board');
      assert.deepEqual(board.data.delivery, {
        defaultSession: null, defaultMode: allowDelivery ? 'llm' : 'session', allowed: allowDelivery, fileMode: 'llm', hasLlmCommand: true, hasApiUrl: true,
      });
      assert.doesNotMatch(JSON.stringify(board) + JSON.stringify(await api('GET', '/api/config')), /SECRET/);
    } finally {
      await server.close();
    }
  }
  await writeFile(join(dir, 'config.local.json'), JSON.stringify({ ...local, defaultMode: '<b>x</b>', llmCommand: null, apiUrl: '' }));
  const { server, api } = await serve(dir);
  try {
    const { delivery } = (await api('GET', '/api/board')).data;
    assert.deepEqual([delivery.defaultMode, delivery.fileMode, delivery.hasLlmCommand, delivery.hasApiUrl], ['session', 'session', false, false]);
  } finally {
    await server.close();
  }
});

// 명령: 사람이 터미널에서 친 것처럼(세션 번호 없음 → me)
const run = (cwd, ...args) => promisify(execFile)(process.execPath, [MAIN, ...args], { cwd, encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } })
  .then((r) => ({ code: 0, stdout: r.stdout, stderr: r.stderr }), (e) => ({ code: e.code, stdout: e.stdout, stderr: e.stderr }));
const HANGUL = /[가-힣]/;

test('명령 config 의 새 옵션: 묻기 넷 · 숫자 셋 · --lang, 바꾼 줄은 설정 바꿈 한 줄에 토막. --dry-run 은 쓰지 않고 바꿀 것만(서버 없이도 같은 셈)', async () => {
  const { dir } = await sampleBoard();
  const project = join(dir, '..');
  const changed = await run(project, 'config', '--reject-reason', 'off', '--debounce-ms', '10000');
  assert.equal(changed.stdout.split('\n')[0], '설정 바꿈: 묻기 rejectReason ask → off, 깨우기 지연 3000ms → 10000ms');
  const config = JSON.parse(await readFile(join(dir, 'config.json'), 'utf8'));
  assert.deepEqual([config.notices.rejectReason, config.wake.debounceMs], ['off', 10000]);
  // 보기에 새 설정의 줄
  const view = (await run(project, 'config')).stdout.trim().split('\n');
  assert.deepEqual(view.slice(3), [
    '언어: ko(한국어)', '먼저 묻기: cascadeDates ask · shrinkOutside ask · rejectReason off · evidenceForReview ask', '깨우기 지연: 10000ms(wake.debounceMs)',
    '자동 점검: 기록 10건마다(check.everyEdits, 0이면 끔)', '파일 하나의 한도: 1MB(content.maxBytes 1048576)', '단계: 마일스톤(milestone) › epic › feature › task',
  ]);

  await mkdir(join(dir, 'images', 'T-12'), { recursive: true });
  await writeFile(join(dir, 'images', 'T-12', '9.webp'), Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(70_000)]));
  const before = await readFile(join(dir, 'config.json'), 'utf8');
  const dry = await run(project, 'config', '--max-bytes', '65536', '--every-edits', '0', '--cascade-dates', 'off', '--dry-run');
  assert.deepEqual(dry.stdout.trim().split('\n'), ['바꿀 것(아직 안 바꿈): 묻기 cascadeDates ask → off, 자동 점검 10 → 0, 한도 1MB → 64KB', '한도를 넘는 파일 1개(지우거나 줄이지 않음)']);
  assert.equal(await readFile(join(dir, 'config.json'), 'utf8'), before);

  const json = JSON.parse((await run(project, 'config', '--json')).stdout);
  assert.deepEqual([json.data.wake, json.data.check, json.data.content, json.data.levels.length], [{ debounceMs: 10000 }, { everyEdits: 10 }, { maxBytes: 1048576 }, 4]);
  const refused = await run(project, 'config', '--debounce-ms', 'x');
  assert.deepEqual([refused.code, refused.stderr.trim()], [1, 'openticket: wake.debounceMs는 0~60000의 정수 (invalid_field)']);
  assert.match((await run(project, 'config', '--lang', 'fr')).stderr, /^openticket: lang은 ko, en 가운데 하나 \(invalid_field\)/);
  const listed = join(project, 'listed-lang.json');
  await writeFile(listed, JSON.stringify({ lang: ['en'] }));
  assert.match((await run(project, 'config', '--from', listed)).stderr, /^openticket: lang은 ko, en 가운데 하나 \(invalid_field\)/);
  assert.equal(JSON.parse(await readFile(join(dir, 'config.json'), 'utf8')).lang, undefined);

  // 언어를 바꾸면 쓴 뒤 새 언어로 찍음
  const en = await run(project, 'config', '--lang', 'en');
  assert.doesNotMatch(en.stdout, HANGUL);
  assert.match(en.stdout, /^Changed settings: language ko → en/);
  assert.match(en.stdout, /\nAlso renamed 10 default names: To do · Doing · Review · Done · milestone · Me · Planner · Frontend · Backend · Legal$/m);
  assert.equal(JSON.parse(await readFile(join(dir, 'config.json'), 'utf8')).lang, 'en');
  const english = await run(project, 'config');
  assert.doesNotMatch(english.stdout, HANGUL);
  assert.match(english.stdout, /\nLanguage: en \(English\)\n/);
});

test('init --lang: 새 보드를 그 언어로(lang 칸과 처음 이름), 보드가 없을 때의 글도 그 언어. 없으면 지금처럼 한국어, 보드가 있으면 그대로 둠', async () => {
  const en = await tempDir();
  const made = await run(en, 'init', '--lang', 'en', '--no-skill', '--no-preview', '--no-hook');
  assert.equal(made.code, 0);
  assert.doesNotMatch(made.stdout, HANGUL);
  const config = JSON.parse(await readFile(join(en, 'openticket', 'config.json'), 'utf8'));
  assert.deepEqual([config.lang, config.statuses.map((s) => s.name), config.levels[0].name, config.people[0].name], ['en', ['To do', 'Doing', 'Review', 'Done'], 'milestone', 'Me']);
  const kept = await run(en, 'init', '--lang', 'ko', '--no-skill', '--no-preview', '--no-hook');
  assert.doesNotMatch(kept.stdout, HANGUL);
  assert.equal(JSON.parse(await readFile(join(en, 'openticket', 'config.json'), 'utf8')).lang, 'en');

  const ko = await tempDir();
  await run(ko, 'init', '--no-skill', '--no-preview', '--no-hook');
  assert.equal(JSON.parse(await readFile(join(ko, 'openticket', 'config.json'), 'utf8')).lang, undefined);
  const nowhere = await tempDir();
  const list = await run(nowhere, 'list', '--lang', 'en');
  assert.equal(list.code, 1);
  assert.doesNotMatch(list.stderr, HANGUL);
  assert.match((await run(nowhere, 'list')).stderr, HANGUL);
  assert.equal((await run(nowhere, 'init', '--lang', 'fr', '--no-skill', '--no-preview', '--no-hook')).code, 1);
});

test('옛 서버(설정 쪽의 길이 없음)에 config 를 치면 새 설정 줄 없이 지금의 줄만, --json 에도 새 칸 없음(보드 답의 점검 결과를 설정으로 읽지 않음)', async () => {
  const { dir, state: board } = await sampleBoard();
  const token = 'old-server';
  // 옛 서버: 건강 · 보드 답만 알고 그 밖은 not_found. 보드 답의 check 는 마지막 점검 결과
  const answer = { ...boardOf(board, 'me', '2026-12-03T11:00:00+09:00'), check: { count: 1, problems: [], at: null, seq: 3 } };
  const old = http.createServer((req, res) => {
    const reply = (status, body) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    if (req.url === '/api/health') return reply(200, { ok: true, data: { spec: 2, pid: process.pid, token } });
    if (req.url === '/api/board') return reply(200, { ok: true, data: answer });
    return reply(404, { ok: false, error: { code: 'not_found', message: '없는 주소' } });
  });
  await new Promise((resolve) => old.listen(0, '127.0.0.1', resolve));
  try {
    await writeFile(join(dir, 'run', 'server.json'), JSON.stringify({ pid: process.pid, port: old.address().port, token }));
    const project = join(dir, '..');
    assert.deepEqual((await run(project, 'config')).stdout.trim().split('\n'), [
      '시연 보드: 티켓 · 댓글 · 역할은 보여 주려고 지어낸 것', '상태 칸: 할 일(todo, 시작 전) · 진행 중(doing, 하는 중) · 확인 필요(review, 사람 확인) · 끝남(done, 끝남)',
      '끝난 일의 확인: ask(사람이 승인)',
    ]);
    assert.deepEqual(Object.keys(JSON.parse((await run(project, 'config', '--json')).stdout).data), ['statuses', 'notices', 'sample', 'lang']);
  } finally {
    old.close();
  }
});
