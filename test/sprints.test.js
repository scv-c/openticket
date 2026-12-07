import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { execFile } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { changeConfig, lastChanges } from '../src/core/config.js';
import { checkBoard } from '../src/core/doctor.js';
import { eventLine } from '../src/core/events.js';
import { sprintOn } from '../src/core/sprints.js';
import { importTickets } from '../src/core/imports.js';
import { CONFIG_CHECKS, createTicket, updateTicket } from '../src/core/tickets.js';
import { localStamp } from '../src/core/time.js';
import { formatTicket, parseTicket } from '../src/store/ticket-file.js';
import { loadBoard } from '../src/store/board.js';
import { startServer } from '../src/server/server.js';
import en from '../src/i18n/en.js';
import ko from '../src/i18n/ko.js';
import { ctx, sampleBoard } from './helpers.js';

// 스프린트(규격 Ⅳ-1 · Ⅳ-2): 설정의 기간 목록 sprints 와 task 의 sprint 칸. 스프린트가 없는 보드는 지금과 똑같이 돎
const MAIN = fileURLToPath(new URL('../src/cli/main.js', import.meta.url));
const CLOCK = pathToFileURL(fileURLToPath(new URL('./fixed-clock.js', import.meta.url))).href;
const S1 = { id: 's1', name: '1주차', start: '2026-11-27', due: '2026-12-03' };
const S2 = { id: 's2', name: '2주차', start: '2026-12-04', due: '2026-12-10' };
const RLO = String.fromCodePoint(0x202e);
// 주마다 하나씩 n개(s1 1주차 2026-01-01 ~ 2026-01-07, s2 2주차 …): 스프린트 수 한도(200)의 시험
const day = (n) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10);
const weekly = (n) => Array.from({ length: n }, (_, i) => ({ id: `s${i + 1}`, name: `${i + 1}주차`, start: day(7 * i), due: day(7 * i + 6) }));
// 쓰는 길의 새 스프린트(번호 없이)
const unnumbered = ({ name, start, due }) => ({ name, start, due });
// 스프린트를 처음부터 만드는 시험은 스프린트 없는 시연 보드에서 시작(시연 보드의 스프린트 둘은 sample.test.js 가 봄)
const { state } = await sampleBoard({ sprints: false });
// 스프린트 둘이 든 보드: T-12 · T-13(보관) 은 s1, T-11 은 s2, T-14 는 s1 이지만 파일이 깨짐
const withSprints = (board, sprints = [S1, { ...S2, goal: '로그인까지' }]) => ({
  ...board,
  config: { ...board.config, sprints },
  tickets: {
    ...board.tickets,
    'T-12': { ...board.tickets['T-12'], sprint: 's1' },
    'T-13': { ...board.tickets['T-13'], sprint: 's1', archivedAt: '2026-12-02T10:00:00+09:00' },
    'T-11': { ...board.tickets['T-11'], sprint: 's2' },
    'T-14': { ...board.tickets['T-14'], sprint: 's1' },
  },
  broken: { 'T-14': { path: 'tickets/T-14.md', line: 3, message: '깨짐' } },
});
const apply = (board, result) => ({
  ...board,
  config: result.config ?? board.config,
  tickets: { ...board.tickets, ...Object.fromEntries((result.tickets ?? []).map((t) => [t.id, t])) },
  events: [...board.events, ...(result.events ?? []).map((e, i) => ({ seq: (board.events.at(-1)?.seq ?? 0) + i + 1, ...e }))],
});
const error = (fn) => {
  try {
    fn();
  } catch (e) {
    return e;
  }
  return assert.fail('오류가 나야 함');
};

test('설정을 읽을 때: 맞는 목록은 그대로(줄 안의 모르는 칸도), 칸이 없거나 null 이면 스프린트 없음, 틀린 목록은 까닭 한 줄', () => {
  const check = (sprints) => CONFIG_CHECKS.sprints({ ...state.config, sprints });
  for (const sprints of [undefined, null, [], [S1, { ...S2, goal: 'x' }], [{ ...S1, start: '2026-12-03' }]]) assert.equal(check(sprints), null, JSON.stringify(sprints));
  const cases = [
    ['s1', 'sprints는 {id, name, start, due}의 배열이어야 함'],
    [[S1, 'x'], 'sprints는 {id, name, start, due}의 배열이어야 함'],
    [[{ ...S1, id: 'x1' }], '스프린트 번호는 s1 꼴: x1'],
    [[S1, { ...S2, id: 's1' }], '스프린트 번호가 겹침: s1'],
    [[{ ...S1, name: '열세 글자짜리 스프린트 이름' }], '스프린트 이름은 12자 안의 한 줄(안 보이는 글자 없이)'],
    [[{ ...S1, name: `1주${RLO}차` }], '스프린트 이름은 12자 안의 한 줄(안 보이는 글자 없이)'],
    [[{ ...S1, name: '1주\n차' }], '스프린트 이름은 12자 안의 한 줄(안 보이는 글자 없이)'],
    [[{ ...S1, due: '2026-02-30' }], '스프린트의 시작 · 끝은 YYYY-MM-DD 날짜(1970~2200년)'],
    [[{ ...S1, start: '2026-12-10', due: '2026-12-04' }], '스프린트의 시작(2026-12-10)이 끝(2026-12-04)보다 늦음'],
    [[S1, { ...S2, start: '2026-12-03' }], '스프린트 기간이 겹침: 1주차(s1) 2026-11-27 ~ 2026-12-03 · 2주차(s2) 2026-12-03 ~ 2026-12-10'],
    [[{ ...S2, start: '2026-11-20' }, S1], '스프린트 기간이 겹침: 2주차(s2) 2026-11-20 ~ 2026-12-10 · 1주차(s1) 2026-11-27 ~ 2026-12-03'],
  ];
  for (const [sprints, why] of cases) assert.equal(check(sprints), why, JSON.stringify(sprints));
  // 되돌려 보이는 이름은 줄에 싣는 꼴(따옴표 · 괄호를 바꿈)
  assert.equal(check([{ ...S1, name: '1"주(차)' }, { ...S2, start: '2026-12-01' }]), "스프린트 기간이 겹침: 1'주（차）(s1) 2026-11-27 ~ 2026-12-03 · 2주차(s2) 2026-12-01 ~ 2026-12-10");
});

test('설정 파일의 틀린 sprints 는 빈 목록으로 읽고 서버는 뜸(점검이 짚고, 고칠 때까지 설정을 안 씀)', async () => {
  const { dir } = await sampleBoard();
  const path = join(dir, 'config.json');
  const config = JSON.parse(await readFile(path, 'utf8'));
  await writeFile(path, JSON.stringify({ ...config, sprints: [S1, { ...S2, start: '2026-12-01' }] }));
  const board = await loadBoard(dir);
  assert.equal(board.config.sprints, undefined);
  assert.deepEqual(board.configProblems.map((p) => p.field), ['sprints']);
  const server = await startServer({ dir, port: 0 });
  try {
    const res = await fetch(`http://127.0.0.1:${server.port}/api/config`, { headers: { 'x-openticket-via': 'browser' } });
    assert.deepEqual((await res.json()).data.sprints, []);
  } finally {
    await server.close();
  }
  await writeFile(path, JSON.stringify({ ...config, sprints: [S1, S2] }));
  assert.deepEqual((await loadBoard(dir)).config.sprints, [S1, S2]);
});

test('설정 바꾸기: 새 스프린트는 번호 없이 보내면 시작 차례로 s1, s2 를 매김. 같은 목록 · 차례만 다른 목록은 바뀐 것 없음', () => {
  const sent = [{ name: ' 2주차 ', start: S2.start, due: S2.due }, { name: '1주차', start: S1.start, due: S1.due }];
  const result = changeConfig(state, { sprints: sent }, ctx('me'));
  assert.deepEqual(result.config.sprints, [S1, S2]);
  assert.deepEqual([result.answer.sprints, result.answer.changed, result.answer.cleared], [[S1, S2], { sprints: [[], [S1, S2]] }, []]);
  assert.deepEqual(result.events.map((e) => [e.type, e.by, e.wake, e.to, e.data]), [['config.changed', 'me', 'none', null, { sprints: [[], [S1, S2]] }]]);
  const after = apply(state, result);
  assert.equal(eventLine(after.events.at(-1), after), `openticket #${after.events.at(-1).seq} config.changed - me@browser :: 나: 설정 바꿈: 스프린트 더함 1주차(s1) 11-27 ~ 12-03, 더함 2주차(s2) 12-04 ~ 12-10`);
  for (const again of [[S1, S2], [S2, S1]]) {
    const same = changeConfig(after, { sprints: again }, ctx('me'));
    assert.deepEqual([same.config, same.events, same.answer.changed], [undefined, [], {}]);
  }
  // 스프린트를 안 쓰는 보드에서 빈 목록을 보내도 바뀐 것 없음(설정 파일에 칸이 생기지 않음)
  assert.equal(changeConfig(state, { sprints: [] }, ctx('me')).config, undefined);
});

test('설정 바꾸기: 고친 스프린트는 줄 안의 모르는 칸을 남기고, 뺀 스프린트의 카드(보관한 것도)는 스프린트 없는 일로(깨진 파일은 안 고침)', () => {
  const board = withSprints(state);
  const body = { sprints: [{ id: 's2', name: '2주차', start: '2026-12-04', due: '2026-12-11' }] };
  const result = changeConfig(board, body, ctx('me'));
  const s2 = { ...S2, goal: '로그인까지', due: '2026-12-11' };
  assert.deepEqual(result.config.sprints, [s2]);
  assert.deepEqual(result.answer.cleared, [{ id: 'T-12', from: 's1' }, { id: 'T-13', from: 's1', archived: true }]);
  assert.deepEqual(result.tickets.map((t) => [t.id, t.sprint ?? null]), [['T-12', null], ['T-13', null]]);
  // 기록 · 답의 changed 는 줄마다 id · name · start · due 만(줄 안의 모르는 칸 goal 은 위의 쓸 설정에만 남음)
  const changed = { sprints: [[S1, S2], [{ ...S2, due: '2026-12-11' }]] };
  assert.deepEqual(result.answer.changed, changed);
  // 사람이 했으면 돌린 카드마다 칸 고침(담당을 손짓으로), 설정 바꿈은 아무도 안 깨움
  assert.deepEqual(result.events.map((e) => [e.type, e.ticket, e.wake, e.for ?? null, e.data]), [
    ['config.changed', null, 'none', null, changed],
    ['ticket.updated', 'T-12', 'debounce', ['plan'], { fields: ['sprint'] }],
    ['ticket.updated', 'T-13', 'debounce', ['web'], { fields: ['sprint'] }],
  ]);
  const after = apply(board, result);
  assert.match(eventLine(after.events.at(-3), after), /:: 나: 설정 바꿈: 스프린트 고침 2주차\(s2\) 12-04 ~ 12-11, 뺌 1주차\(s1\)$/);
  assert.match(eventLine(after.events.at(-2), after), /^openticket #\d+ ticket\.updated T-12 me@browser :: 나: "로그인 화면 기획" 스프린트 고침$/);
  // AI 가 명령으로 하면 아무도 안 깨움
  assert.deepEqual(changeConfig(board, body, ctx('plan')).events.map((e) => e.wake), ['none', 'none', 'none']);
  // 미리 묻기: 같은 셈, 쓰지 않음
  const dry = changeConfig(board, { ...body, dryRun: true }, ctx('me'));
  assert.deepEqual([dry.config, dry.events, dry.tickets, dry.answer.dryRun, dry.answer.cleared.length, dry.answer.sprints], [undefined, [], [], true, 2, [s2]]);
  // 쓴 번호는 다시 안 씀: 가장 큰 번호를 뺀 뒤 더해도 그다음 번호
  const removed = apply(board, changeConfig(board, { sprints: [{ id: 's1', name: '1주차', start: S1.start, due: S1.due }] }, ctx('me')));
  assert.deepEqual(changeConfig(removed, { sprints: [S1, { name: '3주차', start: '2026-12-11', due: '2026-12-17' }] }, ctx('me')).config.sprints.map((s) => s.id), ['s1', 's3']);
  assert.deepEqual(lastChanges(removed).sprints, { by: 'me', at: '2026-12-03T11:00:00+09:00', seq: removed.events.at(-2).seq, origin: 'file' });
  // 받은 보드의 아주 큰 번호 다음은 번호 꼴을 넘음: 다시 읽지 못할 설정을 쓰지 않음
  const huge = { ...board, tickets: { ...board.tickets, 'T-9': { ...board.tickets['T-9'], sprint: 's999999999' } } };
  const over = error(() => changeConfig(huge, { sprints: [S1, { name: '3주차', start: '2026-12-11', due: '2026-12-17' }] }, ctx('me')));
  assert.deepEqual([over.code, over.details, over.message], ['invalid_field', { field: 'sprints', reason: 'sprints_invalid' }, '스프린트 번호는 s1 꼴: s1000000000']);
});

test('설정 바꾸기의 까닭: 꼴 · 번호 · 이름 · 날짜 · 겹침(details.index · other), 칸 다음 · 알림 앞, 판을 연 사이 바뀌면 conflict', () => {
  const board = withSprints(state, [S1, S2]);
  const refusal = (body, at = board) => {
    const e = error(() => changeConfig(at, body, ctx('me')));
    return [e.code, e.details.field, e.details.reason, e.details.index, e.details.other];
  };
  const fresh = (extra) => ({ name: '3주차', start: '2026-12-11', due: '2026-12-17', ...extra });
  assert.deepEqual(refusal({ sprints: 's1' }), ['invalid_field', 'sprints', 'sprints_invalid', undefined, undefined]);
  assert.deepEqual(refusal({ sprints: [S1, 'x'] }), ['invalid_field', 'sprints', 'sprints_invalid', 1, undefined]);
  assert.deepEqual(refusal({ sprints: [S1, fresh({ goal: 'x' })] }), ['invalid_field', 'sprints', 'sprints_invalid', 1, undefined]);
  assert.deepEqual(refusal({ sprints: [S1, fresh({ id: 's9' })] }), ['invalid_field', 'sprints', 'sprints_invalid', 1, undefined]);
  assert.deepEqual(refusal({ sprints: [S1, { ...S2, id: 's1' }] }), ['invalid_field', 'sprints', 'sprints_invalid', 1, undefined]);
  assert.deepEqual(refusal({ sprints: [fresh({ name: '  ' })] }), ['invalid_field', 'sprints', 'sprint_name', 0, undefined]);
  assert.deepEqual(refusal({ sprints: [fresh({ name: `3${RLO}주차` })] }), ['invalid_field', 'sprints', 'sprint_name', 0, undefined]);
  assert.deepEqual(refusal({ sprints: [fresh({ start: '12-11' })] }), ['invalid_field', 'sprints', 'sprint_dates', 0, undefined]);
  assert.deepEqual(refusal({ sprints: [fresh({ due: '2026-12-10' })] }), ['invalid_field', 'sprints', 'sprint_dates', 0, undefined]);
  assert.deepEqual(refusal({ sprints: [S1, S2, fresh({ start: '2026-12-10' })] }), ['invalid_field', 'sprints', 'sprint_overlap', 2, 1]);
  assert.equal(error(() => changeConfig(board, { sprints: [S1, fresh({ id: 's9' })] }, ctx('me'))).message, '없는 스프린트: s9');
  assert.equal(error(() => changeConfig(board, { sprints: 's1' }, ctx('me'))).message, '스프린트는 {id?, name, start, due}의 배열(새 스프린트는 id 없이)');
  // 여럿이 틀리면 칸 → 스프린트 → 알림 차례
  assert.deepEqual(refusal({ statuses: [], sprints: 'x' }).slice(0, 3), ['invalid_field', 'statuses', 'statuses_invalid']);
  assert.deepEqual(refusal({ sprints: 'x', notices: { cascadeDates: 'x' } }).slice(0, 3), ['invalid_field', 'sprints', 'sprints_invalid']);
  // 판을 연 때의 목록(번호 · 이름 · 시작 · 끝과 차례)이 지금과 다르면 아무것도 안 씀(dryRun 도)
  for (const extra of [{}, { dryRun: true }]) {
    const stale = error(() => changeConfig(board, { sprints: [S1], base: { sprints: [S1] }, ...extra }, ctx('me')));
    assert.deepEqual([stale.code, stale.details, stale.message], ['conflict', { reason: 'sprints_changed' }, '판을 연 사이 다른 곳이 스프린트를 바꿔 쓰지 않음(설정을 다시 읽어 주세요)']);
  }
  assert.equal(changeConfig(board, { sprints: [S1], base: { sprints: [S1, S2] } }, ctx('me')).config.sprints.length, 1);
  assert.deepEqual(refusal({ base: { sprints: 's1' } }).slice(0, 3), ['invalid_field', 'base.sprints', 'bad_shape']);
  // 스프린트가 없는 보드의 판은 빈 목록
  assert.equal(changeConfig(state, { sprints: [fresh()], base: { sprints: [] } }, ctx('me')).config.sprints[0].id, 's1');
});

test('스프린트는 200개까지: 읽을 때 · 쓸 때 200개는 받고 201개는 sprints_invalid(목록 전체의 까닭이라 index 없음)', () => {
  const check = (sprints) => CONFIG_CHECKS.sprints({ ...state.config, sprints });
  assert.equal(check(weekly(200)), null);
  assert.equal(check(weekly(201)), '스프린트는 200개 이하여야 함(지금 201개)');
  // 쓰는 길: 새 스프린트 200개는 시작 차례로 s1 ~ s200, 200개인 보드에 하나 더는 거절
  const full = changeConfig(state, { sprints: weekly(200).map(unnumbered) }, ctx('me'));
  assert.deepEqual(full.config.sprints, weekly(200));
  const over = error(() => changeConfig(apply(state, full), { sprints: [...weekly(200), unnumbered(weekly(201)[200])] }, ctx('me')));
  assert.deepEqual([over.code, over.details, over.message], ['invalid_field', { field: 'sprints', reason: 'sprints_invalid' }, '스프린트는 200개 이하여야 함(지금 201개)']);
});

test('티켓의 sprint: task 만, 있는 스프린트만. 넣기 · 바꾸기 · 빼기는 ticket.updated {fields: ["sprint"]}(사람이면 손짓, AI 면 안 깨움)', () => {
  const board = withSprints(state, [S1, S2]);
  const made = createTicket(board, { level: 'task', title: '새 일', parent: 'T-10', sprint: 's2' }, ctx('me'));
  assert.equal(made.ticket.sprint, 's2');
  assert.deepEqual(made.events[0].data, { level: 'task', title: '새 일', parent: 'T-10' });
  // sprint 칸이 없으면 task 는 오늘(한 일의 때 ctx.at 의 날짜)이 든 스프린트로, null 이면 스프린트 없는 일. task 가 아니면 · 오늘이 든 스프린트가 없으면 스프린트 없음.
  // 들여오기는 스프린트 없는 일
  assert.equal(createTicket(board, { level: 'task', title: '오늘의 일' }, ctx('me')).ticket.sprint, 's1');
  assert.equal(createTicket(board, { level: 'task', title: '오늘의 일', due: '2026-12-09' }, ctx('me', { at: '2026-12-05T09:00:00+09:00' })).ticket.sprint, 's2');
  assert.equal(createTicket(board, { level: 'task', title: '백로그', sprint: null }, ctx('me')).ticket.sprint ?? null, null);
  assert.equal(createTicket(board, { level: 'task', title: '빈 주의 일' }, ctx('me', { at: '2026-12-20T09:00:00+09:00' })).ticket.sprint ?? null, null);
  assert.equal(createTicket(board, { level: 'feature', title: '새 기능', parent: 'T-1' }, ctx('me')).ticket.sprint ?? null, null);
  assert.equal(importTickets(board, [{ ref: 'a', level: 'task', title: '들여온 일' }], ctx('me')).tickets[0].sprint ?? null, null);
  for (const [level, sprint, message] of [['feature', 's1', '스프린트에는 task 만 넣음'], ['task', 's9', '없는 스프린트: s9'], ['task', 5, '없는 스프린트: 5']]) {
    const e = error(() => createTicket(board, { level, title: 'x', sprint }, ctx('me')));
    assert.deepEqual([e.code, e.details, e.message], ['invalid_field', { field: 'sprint' }, message]);
  }
  const moved = updateTicket(board, 'T-12', { sprint: 's2' }, ctx('me'));
  assert.equal(moved.ticket.sprint, 's2');
  assert.deepEqual(moved.events.map((e) => [e.type, e.wake, e.for, e.data]), [['ticket.updated', 'debounce', ['plan'], { fields: ['sprint'] }]]);
  assert.deepEqual(updateTicket(board, 'T-12', { sprint: 's2', title: '로그인 화면' }, ctx('plan')).events.map((e) => [e.wake, e.data]), [['none', { fields: ['title', 'sprint'] }]]);
  assert.equal(updateTicket(board, 'T-12', { sprint: null }, ctx('me')).ticket.sprint, null);
  assert.deepEqual(updateTicket(board, 'T-12', { sprint: 's1' }, ctx('me')).events, []);
  assert.equal(error(() => updateTicket(board, 'T-10', { sprint: 's1' }, ctx('me'))).message, '스프린트에는 task 만 넣음');
});

test('티켓 파일의 sprint 머리 칸(마감 다음)과 꼴, 점검: 없는 스프린트 · task 가 아닌 티켓의 스프린트', () => {
  const text = formatTicket({ ...state.tickets['T-12'], sprint: 's2' });
  assert.match(text, /\ndue: 2026-12-05\nsprint: s2\ncreatedAt: /);
  assert.equal(parseTicket(text, 'tickets/T-12.md').sprint, 's2');
  assert.doesNotMatch(formatTicket(state.tickets['T-12']), /sprint/);
  assert.equal(error(() => parseTicket(text.replace('sprint: s2', 'sprint: "s 2"'), 'tickets/T-12.md')).code, 'broken_file');
  const board = { ...state, config: { ...state.config, sprints: [S1] }, tickets: { ...state.tickets, 'T-12': { ...state.tickets['T-12'], sprint: 's9' }, 'T-10': { ...state.tickets['T-10'], sprint: 's1' } } };
  assert.deepEqual(checkBoard(board, []).filter((p) => p.message.includes('스프린트')).map((p) => [p.code, p.path, p.message]), [
    ['invalid_field', 'tickets/T-10.md', '스프린트에는 task 만 넣음'],
    ['invalid_field', 'tickets/T-12.md', '없는 스프린트: s9'],
  ]);
});

test('기록 줄의 스프린트 토막은 줄에 싣는 꼴: 이름의 따옴표 · 괄호를 바꾸고, 번호 · 날짜는 꼴이 맞을 때만', () => {
  const sneaky = { ...S1, name: '1"주 (ask:' };
  const line = (data) => eventLine({ seq: 9, at: '2026-12-03T11:00:00+09:00', type: 'config.changed', ticket: null, by: 'me', via: 'browser', data }, state);
  assert.equal(line({ sprints: [[], [sneaky]] }), "openticket #9 config.changed - me@browser :: 나: 설정 바꿈: 스프린트 더함 1'주 （ask:(s1) 11-27 ~ 12-03");
  assert.equal(line({ sprints: [[{ id: 'a b', name: 5, start: 'x', due: null }], []] }), 'openticket #9 config.changed - me@browser :: 나: 설정 바꿈: 스프린트 뺌 5(-)');
  assert.equal(line({ sprints: [5, [{ ...S1, start: '2026/11/27' }]] }), 'openticket #9 config.changed - me@browser :: 나: 설정 바꿈: 스프린트 더함 1주차(s1) - ~ 12-03');
});

test('오늘이 든 스프린트(명령 new 의 기본): 날짜를 받아 셈, 끝 날도 듦', () => {
  const config = { sprints: [S1, S2] };
  assert.deepEqual(['2026-11-26', '2026-11-27', '2026-12-03', '2026-12-04', '2026-12-10', '2026-12-11'].map((day) => sprintOn(config, day)?.id ?? null), [null, 's1', 's1', 's2', 's2', null]);
  assert.equal(sprintOn({}, '2026-12-03'), null);
});

test('쓰는 법: list · new · set 줄에 --sprint(한국어 · 영어)', () => {
  for (const pack of [ko, en]) {
    const lines = pack.text['cli.usage'].split('\n');
    for (const name of ['list', 'new', 'set']) assert.match(lines.find((line) => line.startsWith(`  ${name} `)), / --sprint\b/, name);
  }
});

// 명령: 시계를 2026-12-03 11:30(서울)로 고정해 띄움(오늘이 든 스프린트가 늘 같게)
const ENV = { ...process.env, TZ: 'Asia/Seoul', OPENTICKET_TEST_NOW: '2026-12-03T11:30:00+09:00', CLAUDE_CODE_SESSION_ID: '', OPENTICKET_SESSION: '', OPENTICKET_ALLOW_DELIVERY: '' };
const command = (dir) => (...args) => promisify(execFile)(process.execPath, ['--import', CLOCK, MAIN, ...args, '--board', dir], { env: ENV })
  .then(({ stdout, stderr }) => ({ code: 0, stdout: stdout.trimEnd(), stderr: stderr.trimEnd() }), (e) => ({ code: e.code, stdout: e.stdout.trimEnd(), stderr: e.stderr.trimEnd() }));

test('명령 sprint · new · set · list · show 의 스프린트(서버 없이)', { timeout: 60_000 }, async () => {
  const { dir } = await sampleBoard({ sprints: false });
  const run = command(dir);
  assert.equal((await run('sprint')).stdout, '(스프린트 없음)');
  assert.equal((await run('sprint', 'add', '1주차', '--start', '2026-11-27', '--due', '2026-12-03')).stdout, '설정 바꿈: 스프린트 더함 1주차(s1) 11-27 ~ 12-03');
  const overlap = await run('sprint', 'add', '2주차', '--start', '2026-12-03', '--due', '2026-12-10');
  assert.deepEqual([overlap.code, overlap.stderr], [1, 'openticket: 스프린트 기간이 겹침: 1주차(s1) 2026-11-27 ~ 2026-12-03 · 2주차 2026-12-03 ~ 2026-12-10 (invalid_field)']);
  assert.equal((await run('sprint', 'add', '2주차', '--start', '2026-12-04', '--due', '2026-12-10', '--as', 'plan')).stdout, '설정 바꿈: 스프린트 더함 2주차(s2) 12-04 ~ 12-10');
  assert.equal((await run('sprint')).stdout, 's1 1주차 2026-11-27 ~ 2026-12-03 · 지금\ns2 2주차 2026-12-04 ~ 2026-12-10');
  assert.deepEqual(JSON.parse((await run('sprint', '--json')).stdout).data, { sprints: [S1, S2], current: 's1' });

  // 새 task 는 오늘이 든 스프린트로, --sprint none 이면 스프린트 없는 일. task 가 아니면 기본 스프린트 없음
  assert.equal((await run('new', 'task', '새 일', '--parent', 'T-10')).stdout, 'T-16 만듦: 새 일 · 스프린트 1주차(s1)');
  assert.equal((await run('new', 'task', '미룬 일', '--sprint', 'none')).stdout, 'T-17 만듦: 미룬 일');
  assert.equal((await run('new', 'feature', '새 기능', '--parent', 'T-1')).stdout, 'T-18 만듦: 새 기능');
  assert.equal((await run('set', 'T-17', '--sprint', 's2')).stdout, 'T-17 고침: 미룬 일 · 스프린트 2주차(s2)');
  // set 의 답: 스프린트를 고치면 줄 끝에 든 스프린트, none 이면 스프린트 없음. 다른 칸만 고치면 그대로
  assert.equal((await run('set', 'T-16', '--sprint', 'none')).stdout, 'T-16 고침: 새 일 · 스프린트 없음');
  assert.equal((await run('set', 'T-16', '--sprint', 's1')).stdout, 'T-16 고침: 새 일 · 스프린트 1주차(s1)');
  assert.equal((await run('set', 'T-16', '--summary', '요약')).stdout, 'T-16 고침: 새 일');
  const listed = (await run('list', '--sprint', 's2')).stdout;
  assert.match(listed, /^T-17 \[할 일\] 미룬 일 · 담당 없음 · 0\/0 · 스프린트 2주차\(s2\)$/);
  const backlog = (await run('list', '--sprint', 'none', '--level', 'task')).stdout.split('\n').map((line) => line.split(' ')[0]);
  assert.deepEqual(backlog.toSorted(), ['T-11', 'T-12', 'T-13', 'T-14', 'T-15', 'T-9']);
  // 없는 번호로 거르면 new 와 같은 글로 거절
  for (const args of [['list', '--sprint', 's9'], ['new', 'task', '없는 스프린트의 일', '--sprint', 's9']]) {
    const refused = await run(...args);
    assert.deepEqual([refused.code, refused.stdout, refused.stderr], [1, '', 'openticket: 없는 스프린트: s9 (invalid_field)'], args[0]);
  }
  assert.match((await run('show', 'T-17')).stdout.split('\n')[1], / · 스프린트 2주차\(s2\)$/);
  assert.doesNotMatch((await run('show', 'T-12')).stdout, /스프린트/);
  const wrong = await run('set', 'T-10', '--sprint', 's1');
  assert.deepEqual([wrong.code, wrong.stderr], [1, 'openticket: 스프린트에는 task 만 넣음 (invalid_field)']);

  // 고치기 · 빼기(미리 묻기). 없는 번호, 고칠 것 없는 고치기
  assert.equal((await run('sprint', 'set', 's2', '--due', '2026-12-11')).stdout, '설정 바꿈: 스프린트 고침 2주차(s2) 12-04 ~ 12-11');
  assert.equal((await run('sprint', 'set', 's2', '--due', '2026-12-11')).stdout, '바뀐 것 없음');
  assert.equal((await run('sprint', 'remove', 's2', '--dry-run')).stdout, '바꿀 것(아직 안 바꿈): 스프린트 뺌 2주차(s2)\n스프린트 없는 일로 돌릴 티켓 1장: T-17');
  assert.equal((await run('sprint', 'remove', 's2', '--as', 'plan')).stdout, '설정 바꿈: 스프린트 뺌 2주차(s2)\n스프린트 없는 일로 돌린 티켓 1장: T-17');
  assert.doesNotMatch((await run('show', 'T-17')).stdout, /스프린트/);
  const missing = await run('sprint', 'remove', 's9');
  assert.deepEqual([missing.code, missing.stderr], [1, 'openticket: 없는 스프린트: s9 (not_found)']);
  assert.equal((await run('sprint', 'set', 's1')).code, 2);
  assert.equal((await run('sprint', 'frob')).code, 2);
  // 쓴 번호(s2)는 다시 안 씀. AI 역할이 명령으로 바꾼 것도 설정 바꿈의 기록으로 남아 lastChange 에 잡힘
  assert.equal((await run('sprint', 'add', '3주차', '--start', '2026-12-04', '--due', '2026-12-10')).stdout, '설정 바꿈: 스프린트 더함 3주차(s3) 12-04 ~ 12-10');
  const board = await loadBoard(dir);
  const plan = board.events.findLast((e) => e.type === 'config.changed' && e.by === 'plan');
  assert.deepEqual(plan.data.sprints, [[S1, { ...S2, due: '2026-12-11' }], [S1]]);
  assert.equal(lastChanges(board).sprints.by, 'me');
  assert.deepEqual(board.events.filter((e) => e.type === 'ticket.updated' && e.ticket === 'T-17').map((e) => [e.by, e.wake, e.data]), [['me', 'debounce', { fields: ['sprint'] }], ['plan', 'none', { fields: ['sprint'] }]]);
});

// 서버: 이 시험 프로세스 안에 띄움. 명령은 기다리지 않고 돌림(서버가 답해야 해서)
async function serve(dir) {
  const server = await startServer({ dir, port: 0 });
  const base = `http://127.0.0.1:${server.port}`;
  const api = async (method, path, body, headers = {}) => {
    const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-openticket-via': 'browser', ...headers }, body: body && JSON.stringify(body) });
    return { status: res.status, ...(await res.json()) };
  };
  return { server, base, api };
}
const until = async (read) => {
  for (let i = 0; i < 200; i++) {
    const value = await read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return assert.fail('기다린 것이 오지 않음');
};

test('API: 설정 읽기 · 보드 답 · 화면 줄의 sprints, 카드의 sprint, 만들기 · 고치기의 sprint, 목록 바꾸기와 base, lastChange', { timeout: 60_000 }, async () => {
  const { dir } = await sampleBoard({ sprints: false });
  const { server, base, api } = await serve(dir);
  try {
    const opened = (await api('GET', '/api/config')).data;
    assert.deepEqual(Object.keys(opened), ['spec', 'lang', 'levels', 'statuses', 'notices', 'wake', 'check', 'content', 'sprints', 'lastChange']);
    assert.deepEqual(opened.sprints, []);
    const board = (await api('GET', '/api/board')).data;
    assert.deepEqual([board.sprints, board.tickets.find((c) => c.id === 'T-12').sprint], [[], null]);

    // 화면이 목록을 바꿈: 화면 줄 config 에 sprints
    let streamed = '';
    const stream = await new Promise((resolve) => {
      const req = http.get(`${base}/api/stream`, (res) => {
        res.on('data', (chunk) => (streamed += chunk));
        resolve(req);
      });
    });
    const added = await api('PATCH', '/api/config', { sprints: [{ name: '1주차', start: S1.start, due: S1.due }], base: { sprints: opened.sprints } });
    assert.deepEqual([added.status, added.data.sprints, added.data.changed, added.data.cleared], [200, [S1], { sprints: [[], [S1]] }, []]);
    await until(() => streamed.includes('"kind":"config"'));
    stream.destroy();
    const sent = JSON.parse(streamed.split('\n').find((line) => line.includes('"kind":"config"')).slice(6));
    assert.deepEqual(sent.config.sprints, [S1]);
    assert.deepEqual((await api('GET', '/api/board')).data.sprints, [S1]);
    const stale = await api('PATCH', '/api/config', { sprints: [], base: { sprints: opened.sprints } });
    assert.deepEqual([stale.status, stale.error.code, stale.error.details], [409, 'conflict', { reason: 'sprints_changed' }]);
    const bad = await api('PATCH', '/api/config', { sprints: [S1, { name: '2주차', start: '2026-12-01', due: '2026-12-08' }] });
    assert.deepEqual([bad.status, bad.error.code, bad.error.details], [400, 'invalid_field', { field: 'sprints', reason: 'sprint_overlap', index: 1, other: 0 }]);

    // 티켓: 화면이 고른 스프린트를 실어 만들고, 카드를 스프린트에 넣으면 담당을 손짓으로
    const made = await api('POST', '/api/tickets', { level: 'task', title: '화면에서 만든 일', parent: 'T-10', sprint: 's1' });
    assert.equal(made.data.sprint, 's1');
    const put = await api('PATCH', '/api/tickets/T-12', { sprint: 's1' });
    assert.equal(put.data.ticket.sprint, 's1');
    const event = (await api('GET', '/api/events?ticket=T-12')).data.at(-1);
    assert.deepEqual([event.type, event.by, event.wake, event.for, event.data], ['ticket.updated', 'me', 'debounce', ['plan'], { fields: ['sprint'] }]);
    assert.equal((await api('PATCH', '/api/tickets/T-10', { sprint: 's1' })).error.message, '스프린트에는 task 만 넣음');

    // AI 역할이 명령으로 목록을 바꿈: 기록과 lastChange 에 그 역할로. 명령은 서버를 거쳐 씀(판을 base 로)
    const run = command(dir);
    assert.equal((await run('sprint', 'add', '2주차', '--start', S2.start, '--due', S2.due, '--as', 'plan')).stdout, '설정 바꿈: 스프린트 더함 2주차(s2) 12-04 ~ 12-10');
    assert.equal((await api('GET', '/api/config')).data.lastChange.sprints.by, 'plan');
    // 스프린트를 실어 만듦(칸 없이 만들면 서버의 오늘로 정함: 아래 시험)
    assert.equal((await run('new', 'task', '명령으로 만든 일', '--sprint', 's1', '--as', 'plan')).stdout, 'T-17 만듦: 명령으로 만든 일 · 스프린트 1주차(s1)');

    // config.json 을 손으로 고쳐 스프린트를 빼면 다시 읽기만 함: 카드는 그대로(점검이 짚음), 깨우는 기록 없음
    const seq = (await api('GET', '/api/board')).data.lastSeq;
    const path = join(dir, 'config.json');
    await writeFile(path, JSON.stringify({ ...JSON.parse(await readFile(path, 'utf8')), sprints: [S2] }, null, 2));
    // 설정을 다시 읽은 뒤 기록을 덧붙이므로 기록이 붙을 때까지 기다림
    const later = await until(async () => {
      const events = (await api('GET', `/api/events?since=${seq}`)).data;
      return events.some((e) => e.type === 'file.changed') && events;
    });
    assert.equal((await api('GET', '/api/config')).data.sprints.length, 1);
    assert.deepEqual(later.filter((e) => e.type !== 'board.checked').map((e) => [e.type, e.via, e.wake]), [['file.changed', 'file', 'none']]);
    assert.ok(later.every((e) => e.wake === 'none'));
    assert.equal((await api('GET', '/api/tickets/T-12')).data.sprint, 's1');
    const problems = (await api('POST', '/api/checks')).data.problems.filter((p) => p.message.includes('스프린트'));
    assert.deepEqual(problems.map((p) => p.ticket).toSorted(), ['T-12', 'T-16', 'T-17']);
  } finally {
    await server.close();
  }
});

test('만들기의 sprint 칸이 없으면 task 는 서버의 오늘이 든 스프린트로: 화면이 전체로 만든 카드 · 명령 new 가 같음. null 이면 스프린트 없는 일', { timeout: 60_000 }, async () => {
  const { dir } = await sampleBoard();
  // 서버(이 시험 프로세스)의 오늘을 앞뒤 하루씩 둘러싼 스프린트. 명령은 시계를 2026-12-03 으로 고정해 돌려도 서버의 날짜로 정해짐
  const around = (days) => localStamp(new Date(Date.now() + days * 86_400_000)).slice(0, 10);
  const path = join(dir, 'config.json');
  await writeFile(path, JSON.stringify({ ...JSON.parse(await readFile(path, 'utf8')), sprints: [{ id: 's1', name: '이번 주', start: around(-1), due: around(1) }] }, null, 2));
  const { server, api } = await serve(dir);
  try {
    // 화면: 전체면 칸 없이, 스프린트 없는 일이면 null
    const all = await api('POST', '/api/tickets', { level: 'task', title: '전체에서 만든 일', owner: 'me' });
    const none = await api('POST', '/api/tickets', { level: 'task', title: '스프린트 없는 일', owner: 'me', sprint: null });
    const feature = await api('POST', '/api/tickets', { level: 'feature', title: '새 기능', parent: 'T-1' });
    assert.deepEqual([all, none, feature].map((made) => made.data.sprint ?? null), ['s1', null, null]);
    // 명령 new: --sprint 가 없으면 칸 없이, none 이면 null 로 보냄
    const run = command(dir);
    assert.match((await run('new', 'task', '명령으로 만든 일', '--as', 'plan')).stdout, /^T-\d+ 만듦: 명령으로 만든 일 · 스프린트 이번 주\(s1\)$/);
    assert.match((await run('new', 'task', '미룬 일', '--sprint', 'none', '--as', 'plan')).stdout, /^T-\d+ 만듦: 미룬 일$/);
  } finally {
    await server.close();
  }
});

test('명령 · API 의 스프린트 수 한도: 200개째 더하기는 받고, 201개째(sprint add · config --from · PATCH /api/config)는 거절하고 설정 파일은 그대로', { timeout: 60_000 }, async () => {
  const { dir } = await sampleBoard();
  const path = join(dir, 'config.json');
  await writeFile(path, JSON.stringify({ ...JSON.parse(await readFile(path, 'utf8')), sprints: weekly(199) }, null, 2));
  const run = command(dir);
  const [last, next] = weekly(201).slice(199);
  const added = await run('sprint', 'add', last.name, '--start', last.start, '--due', last.due);
  assert.equal(added.stdout, `설정 바꿈: 스프린트 더함 200주차(s200) ${last.start.slice(5)} ~ ${last.due.slice(5)}`);
  const kept = await readFile(path, 'utf8');
  const over = 'openticket: 스프린트는 200개 이하여야 함(지금 201개) (invalid_field)';
  const refused = await run('sprint', 'add', next.name, '--start', next.start, '--due', next.due);
  assert.deepEqual([refused.code, refused.stdout, refused.stderr], [1, '', over]);
  const body = join(dir, '..', 'sprints.json');
  await writeFile(body, JSON.stringify({ sprints: [...weekly(200), unnumbered(next)] }));
  const from = await run('config', '--from', body);
  assert.deepEqual([from.code, from.stdout, from.stderr], [1, '', over]);
  const { server, api } = await serve(dir);
  try {
    const sent = await api('PATCH', '/api/config', { sprints: [...weekly(200), unnumbered(next)] });
    assert.deepEqual([sent.status, sent.error.code, sent.error.details, sent.error.message], [400, 'invalid_field', { field: 'sprints', reason: 'sprints_invalid' }, '스프린트는 200개 이하여야 함(지금 201개)']);
  } finally {
    await server.close();
  }
  assert.equal(await readFile(path, 'utf8'), kept);
});

test('설정 파일의 스프린트가 200개를 넘으면 빈 목록으로 읽음: 점검이 짚고, 고칠 때까지 설정을 안 씀(파일은 그대로)', { timeout: 60_000 }, async () => {
  const { dir } = await sampleBoard();
  const path = join(dir, 'config.json');
  await writeFile(path, JSON.stringify({ ...JSON.parse(await readFile(path, 'utf8')), sprints: weekly(201) }, null, 2));
  const kept = await readFile(path, 'utf8');
  const board = await loadBoard(dir);
  assert.equal(board.config.sprints, undefined);
  assert.deepEqual(board.configProblems, [{ field: 'sprints', problem: '스프린트는 200개 이하여야 함(지금 201개)' }]);
  const run = command(dir);
  assert.equal((await run('sprint')).stdout, '(스프린트 없음)');
  assert.match((await run('doctor')).stdout, /^- config\.json: sprints 칸을 기본값으로 읽음: 스프린트는 200개 이하여야 함\(지금 201개\) \[invalid_field\]$/m);
  const refused = await run('sprint', 'add', '새 주차', '--start', '2030-01-01', '--due', '2030-01-07');
  assert.deepEqual([refused.code, refused.stderr], [1, 'openticket: config.json 의 sprints 칸이 틀려 설정을 쓰지 않음(먼저 그 칸을 고쳐 주세요): 스프린트는 200개 이하여야 함(지금 201개) (invalid_field)']);
  assert.equal(await readFile(path, 'utf8'), kept);
});
