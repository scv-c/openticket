import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { importTickets } from '../src/core/imports.js';
import { ctx, sampleBoard } from './helpers.js';

// import: 초안 여러 장을 한 번에. 규칙은 new · set 과 같고, 한 장이라도 틀리면 아무것도 안 씀. 기록은 imported, 아무도 안 깨움
const MAIN = fileURLToPath(new URL('../src/cli/main.js', import.meta.url));
const { state } = await sampleBoard();
const DRAFTS = [
  { ref: 'v0', level: 'milestone', title: '0차 시험판', status: 'done', start: '2026-11-01', due: '2026-11-20' },
  { ref: 'core', level: 'epic', title: '보드 뼈대', parent: 'v0', status: 'done' },
  { ref: 'cli', level: 'feature', title: '명령줄', parent: 'core', status: 'done', doneAt: '2026-11-15' },
  { ref: 'list', level: 'task', title: '목록 명령', parent: 'cli', status: 'done', owner: 'server', start: '2026-11-10', due: '2026-11-12',
    summary: '목록과 거르기 끝남', steps: [{ text: '목록 읽기', done: true }] },
  { ref: 'reset', level: 'task', title: '비밀번호 찾기', parent: 'T-10', owner: 'web', start: '2026-12-09', due: '2026-12-12', overview: { what: '메일로 다시 정하기' } },
];

test('나무 한 벌: ref 로 상위를 잇고, 끝난 일은 끝난 때를 채우고, 기존 상위의 날짜는 규칙대로 함께 늘어남', () => {
  const result = importTickets(state, DRAFTS, ctx('server'));
  assert.deepEqual(result.created, [{ ref: 'v0', id: 'M-2' }, { ref: 'core', id: 'T-16' }, { ref: 'cli', id: 'T-17' }, { ref: 'list', id: 'T-18' }, { ref: 'reset', id: 'T-19' }]);
  const t = Object.fromEntries(result.tickets.map((ticket) => [ticket.id, ticket]));
  assert.deepEqual([t['T-16'].parent, t['T-17'].parent, t['T-18'].parent, t['T-19'].parent], ['M-2', 'T-16', 'T-17', 'T-10']);
  assert.deepEqual([t['M-2'].doneAt, t['T-17'].doneAt, t['T-18'].doneAt], ['2026-11-20T00:00:00+09:00', '2026-11-15T00:00:00+09:00', '2026-11-12T00:00:00+09:00']);
  // 하위가 뒤에 와서 채운 상위의 마감이 끝난 때가 됨
  assert.deepEqual([t['T-16'].start, t['T-16'].due, t['T-16'].doneAt], ['2026-11-10', '2026-11-12', '2026-11-12T00:00:00+09:00']);
  assert.deepEqual(t['T-18'].steps, [{ text: '목록 읽기', done: true, doneAt: '2026-11-12' }]);
  assert.deepEqual([t['T-18'].summary, t['T-18'].summaryBy, t['T-18'].owner], ['목록과 거르기 끝남', 'server', 'server']);
  assert.deepEqual([t['T-19'].status, t['T-19'].doneAt, t['T-19'].overview], ['todo', null, { what: '메일로 다시 정하기' }]);
  assert.deepEqual(result.changes, [{ id: 'T-1', field: 'due', from: '2026-12-10', to: '2026-12-12' }, { id: 'T-10', field: 'due', from: '2026-12-10', to: '2026-12-12' }]);
});

test('기록: 장마다 ticket.created 하나, data.imported. 사람이 터미널에서 들여와도 받는 곳이 없어 아무도 안 깨움', () => {
  const listening = { ...state, local: { ...state.local, defaultSession: 'S-x' } };
  const { events } = importTickets(listening, DRAFTS, ctx('me', { via: 'cli' }));
  assert.equal(events.length, 5);
  for (const event of events) assert.deepEqual([event.type, event.by, event.to, event.wake, event.data.imported], ['ticket.created', 'me', null, 'none', true]);
  assert.deepEqual(events[4].data, { level: 'task', title: '비밀번호 찾기', parent: 'T-10', changes: [
    { id: 'T-10', field: 'due', from: '2026-12-10', to: '2026-12-12' }, { id: 'T-1', field: 'due', from: '2026-12-10', to: '2026-12-12' }], imported: true });
});

test('규칙 위반: 틀린 초안을 줄마다 모으고 아무것도 안 만듦', () => {
  const drafts = [
    { ref: 'a', level: 'feature', title: '마일스톤 바로 아래 feature', parent: 'M-1' },
    { ref: 'b', level: 'task', title: 'task 아래 task', parent: 'T-12' },
    { ref: 'c', level: 'task', title: '거꾸로 된 날짜', start: '2026-12-05', due: '2026-12-01' },
    { ref: 'd', level: 'task', title: '틀린 상위 아래', parent: 'a' },
    { ref: 'e', level: 'task', title: '상위가 뒤에', parent: 'f' },
    { ref: 'f', level: 'epic', title: '바른 epic' },
    { ref: 'f', level: 'epic', title: '겹친 ref' },
    { ref: 'g', level: 'task', title: '끝난 때가 틀림', status: 'done', doneAt: '어제' },
    { ref: 'h', level: 'task', title: '모르는 칸', priority: 1 },
  ];
  let error;
  try {
    importTickets(state, drafts, ctx('plan'));
  } catch (caught) {
    error = caught;
  }
  assert.equal(error.code, 'level_not_allowed');
  assert.deepEqual(error.details.errors.map((e) => [e.line, e.code]), [
    [1, 'level_not_allowed'], [2, 'leaf_level'], [3, 'invalid_dates'], [4, 'invalid_field'], [5, 'invalid_field'], [7, 'invalid_field'], [8, 'invalid_field'], [9, 'invalid_field'],
  ]);
  assert.match(error.message, /^초안이 틀려 아무것도 만들지 않음: 1째 초안\(a\) feature은\(는\) milestone 아래에 올 수 없음 · 2째 초안\(b\) task 아래에는/);
  assert.match(error.message, /4째 초안\(d\) 상위 a 초안이 틀려 함께 못 만듦 · 5째 초안\(e\) 상위 f는 이 초안보다 앞줄에 둬야 함/);
  assert.equal(Object.keys(state.tickets).length, 10);
});

const run = (cwd, args, input) => spawnSync(process.execPath, [MAIN, ...args], { cwd, input, encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } });

test('명령: --dry-run 은 나무만 보여 주고 안 씀, 진짜 들여오기는 ref → 번호, 틀리면 종료 1 과 까닭', async () => {
  const { dir } = await sampleBoard();
  const project = dirname(dir);
  const file = join(project, 'drafts.json');
  await writeFile(file, JSON.stringify(DRAFTS));
  const before = await readdir(join(dir, 'tickets'));

  const dry = run(project, ['import', '--from', file, '--dry-run']);
  assert.equal(dry.status, 0, dry.stderr);
  assert.deepEqual(await readdir(join(dir, 'tickets')), before);
  assert.equal(dry.stdout, [
    '들여올 것 5장, 아직 안 만듦: 마일스톤 1 · epic 1 · feature 1 · task 2',
    '- M-2 milestone 0차 시험판 · 끝남 · 2026-11-01 ~ 2026-11-20 · ref v0',
    '  - T-16 epic 보드 뼈대 · 끝남 · 2026-11-10 ~ 2026-11-12 · ref core',
    '    - T-17 feature 명령줄 · 끝남 · 2026-11-10 ~ 2026-11-12 · ref cli',
    '      - T-18 task 목록 명령 · 끝남 · server · 2026-11-10 ~ 2026-11-12 · 작업 순서 1/1 · ref list',
    '- T-10 로그인 만들기 · 이미 있음',
    '  - T-19 task 비밀번호 찾기 · 할 일 · web · 2026-12-09 ~ 2026-12-12 · ref reset',
    '함께 바뀌는 기존 티켓: T-1, T-10 마감 12-10 → 12-12',
    '',
  ].join('\n'));

  const done = run(project, ['import', '--from', '-'], JSON.stringify(DRAFTS));
  assert.equal(done.status, 0, done.stderr);
  assert.equal(done.stdout, '들여옴 5장 · 기록에 imported 로 남고 아무도 깨우지 않음\nv0 → M-2\ncore → T-16\ncli → T-17\nlist → T-18\nreset → T-19\n함께 바뀐 기존 티켓: T-1, T-10 마감 12-10 → 12-12\n');
  assert.match(await readFile(join(dir, 'tickets', 'T-18.md'), 'utf8'), /^status: done\n.*\ndoneAt: 2026-11-12T00:00:00\+09:00$/ms);
  const events = (await readFile(join(dir, 'events.jsonl'), 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
  assert.deepEqual(events.map((e) => [e.seq, e.type, e.ticket, e.to, e.wake, e.data.imported]).at(-1), [5, 'ticket.created', 'T-19', null, 'none', true]);

  const after = await readdir(join(dir, 'tickets'));
  const wrong = run(project, ['import', '--from', '-'], JSON.stringify([{ ref: 'x', level: 'task', title: '하위', parent: 'T-18' }]));
  assert.equal(wrong.status, 1);
  assert.match(wrong.stderr, /^openticket: 초안이 틀려 아무것도 만들지 않음: 1째 초안\(x\) task 아래에는 티켓을 달 수 없음 \(leaf_level\)\n$/);
  assert.deepEqual(await readdir(join(dir, 'tickets')), after);
});
