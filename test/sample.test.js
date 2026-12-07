import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { writeSample } from '../src/cli/sample.js';
import { checkBoard } from '../src/core/doctor.js';
import { sprintOn } from '../src/core/sprints.js';
import { kindOf } from '../src/core/statuses.js';
import { initBoard, loadBoard, scanFiles } from '../src/store/board.js';
import { tempDir } from './helpers.js';

// 시연 보드(init --sample)의 날짜와 스프린트. 이야기는 2026-12-03 11:04:40(나의 가리키기, 마지막 글)을 '지금'으로 지은 것:
// 깐 날이 이야기의 12-03 이 되게 날짜를 밀고, 한 일의 때는 깐 때보다 뒤가 되지 않게 함(차례는 그대로)
const MAIN = fileURLToPath(new URL('../src/cli/main.js', import.meta.url));
const CLOCK = pathToFileURL(fileURLToPath(new URL('./fixed-clock.js', import.meta.url))).href;
const STORY_NOW = '2026-12-03T11:30:00+09:00';
const dayBefore = (day) => new Date(Date.parse(day) - 86_400_000).toISOString().slice(0, 10);

// 그때(now)에 깐 시연 보드 한 판
async function sampleAt(now, lang = null) {
  const dir = join(await tempDir(), 'openticket');
  await initBoard(dir, lang);
  await writeSample(dir, now);
  return loadBoard(dir);
}

// 한 일의 때(늘 같은 차례): 티켓마다(번호 차례) 만든 때 · 요약한 때 · 끝낸 때 · 물은 때, 댓글, 가리키기. 작업 순서의 끝낸 날은 따로(날짜)
const ticketsOf = (state) => Object.values(state.tickets).toSorted((a, b) => a.id.localeCompare(b.id));
const stampsOf = (state) => [
  ...ticketsOf(state).flatMap((ticket) => [ticket.createdAt, ticket.summaryAt, ticket.doneAt, ticket.decision?.askedAt]),
  ...Object.values(state.comments).flat().map((comment) => comment.at),
  ...Object.values(state.pointer).map((pointer) => pointer.at),
].filter(Boolean);
const stepDaysOf = (state) => ticketsOf(state).flatMap((ticket) => ticket.steps.map((step) => step.doneAt)).filter(Boolean);
// 때의 차례: 이른 것부터 몇째 때인지(같은 때는 적힌 차례로)
const orderOf = (stamps) => stamps.map((at, i) => [Date.parse(at), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, i]) => i);

test('시연 보드: 이야기의 날(2026-12-03)에 깔면 지은 날짜 · 때 그대로', async () => {
  const state = await sampleAt(STORY_NOW);
  const T12 = state.tickets['T-12'];
  assert.deepEqual([T12.start, T12.due, T12.createdAt, T12.summaryAt, T12.decision.askedAt, T12.steps.map((step) => step.doneAt ?? null)],
    ['2026-12-01', '2026-12-05', '2026-12-01T09:30:00+09:00', '2026-12-03T10:40:00+09:00', '2026-12-03T09:55:00+09:00', ['2026-12-02', '2026-12-03', null, null, null]]);
  assert.deepEqual([state.tickets['T-14'].due, state.tickets['T-9'].doneAt, state.tickets['M-1'].createdAt], ['2026-12-02', '2026-11-30T17:00:00+09:00', '2026-11-27T10:00:00+09:00']);
  assert.deepEqual(state.comments['T-12'].map((comment) => comment.at), ['2026-12-02T16:20:00+09:00', '2026-12-03T10:25:00+09:00']);
  assert.deepEqual(state.pointer.me, { ticket: 'T-12', at: '2026-12-03T11:04:40+09:00', via: 'browser' });
});

test('다른 날에 깔아도 깐 날이 이야기의 12-03: 마감이 지난 카드는 T-14 하나(하루 지남), 아침 · 자정 · 해가 바뀌어도 같음', async () => {
  for (const now of ['2027-03-15T15:00:00+09:00', '2027-03-15T09:00:00+09:00', '2027-03-15T00:00:00+09:00', '2027-01-01T08:00:00+09:00']) {
    const state = await sampleAt(now);
    const today = now.slice(0, 10);
    const late = ticketsOf(state).filter((ticket) => ticket.due && ticket.due < today && kindOf(state.config, ticket.status) !== 'done');
    assert.deepEqual(late.map((ticket) => [ticket.id, ticket.due]), [['T-14', dayBefore(today)]], now);
  }
});

test('깐 때보다 뒤인 때가 없고 한 일의 차례는 이야기 그대로: 아침 · 이야기의 마지막 때 바로 앞과 그때 · 자정 바로 앞, 때의 시차는 깐 때의 것', async () => {
  const story = orderOf(stampsOf(await sampleAt(STORY_NOW)));
  for (const now of ['2027-03-15T00:00:00+09:00', '2027-03-15T09:00:00+09:00', '2027-03-15T11:04:39+09:00', '2027-03-15T11:04:40+09:00',
    '2027-03-15T23:59:59+09:00', '2027-03-15T09:00:00-05:00']) {
    const state = await sampleAt(now);
    const stamps = stampsOf(state);
    for (const at of stamps) assert.ok(Date.parse(at) <= Date.parse(now) && at.endsWith(now.slice(19)), `${now}: ${at}`);
    for (const day of stepDaysOf(state)) assert.ok(day <= now.slice(0, 10), `${now}: ${day}`);
    assert.deepEqual(orderOf(stamps), story, now);
  }
});

test('시계가 날짜 범위(1970~2200년) 밖인 컴퓨터: 밀지 않아 날짜 · 때가 이야기 그대로(아침에 깔아도), 깨진 파일 · 틀린 칸 없이 점검이 깨끗', async () => {
  const story = await sampleAt(STORY_NOW);
  for (const now of ['1970-01-01T09:00:00+09:00', '2201-01-01T09:00:00+09:00']) {
    const state = await sampleAt(now);
    assert.deepEqual(checkBoard(state, await scanFiles(state)), [], now);
    assert.deepEqual([state.config.sprints, state.tickets, state.comments, state.pointer], [story.config.sprints, story.tickets, story.comments, story.pointer], now);
  }
});

test('스프린트 둘: 깐 날이 든 지금 스프린트(이야기의 11-30 ~ 12-13)와 다음(12-14 ~ 12-27), task 는 모두 지금 스프린트에. 처음 자료라 기록 줄은 없고 점검은 깨끗', async () => {
  const state = await sampleAt('2027-03-15T09:00:00+09:00');
  assert.deepEqual(state.config.sprints, [
    { id: 's1', name: '1주차', start: '2027-03-12', due: '2027-03-25' },
    { id: 's2', name: '2주차', start: '2027-03-26', due: '2027-04-08' },
  ]);
  assert.equal(sprintOn(state.config, '2027-03-15').id, 's1');
  assert.deepEqual(ticketsOf(state).map((ticket) => [ticket.id, ticket.sprint ?? null]), [
    ['M-1', null], ['T-1', null], ['T-10', null], ['T-11', 's1'], ['T-12', 's1'], ['T-13', 's1'], ['T-14', 's1'], ['T-15', 's1'], ['T-8', null], ['T-9', 's1'],
  ]);
  assert.deepEqual(state.events, []);
  assert.deepEqual(checkBoard(state, await scanFiles(state)), []);
});

test('영어 보드의 스프린트 이름: Week 1 · Week 2', async () => {
  const state = await sampleAt(STORY_NOW, 'en');
  assert.deepEqual(state.config.sprints.map(({ name, start, due }) => [name, start, due]), [['Week 1', '2026-11-30', '2026-12-13'], ['Week 2', '2026-12-14', '2026-12-27']]);
});

test('init --sample 은 이 컴퓨터의 지금으로 밂: 명령 sprint 의 줄(영어 보드, 아침에 깖)', async () => {
  const project = await tempDir();
  const env = { ...process.env, TZ: 'Asia/Seoul', OPENTICKET_TEST_NOW: '2027-03-15T09:00:00+09:00', CLAUDE_CODE_SESSION_ID: '', OPENTICKET_SESSION: '' };
  const run = (...args) => promisify(execFile)(process.execPath, ['--import', CLOCK, MAIN, ...args], { cwd: project, env });
  await run('init', '--sample', '--lang', 'en', '--no-skill', '--no-preview', '--no-hook');
  assert.equal((await run('sprint')).stdout, 's1 Week 1 2027-03-12 ~ 2027-03-25 · now\ns2 Week 2 2027-03-26 ~ 2027-04-08\n');
});
