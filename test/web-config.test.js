import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkStatuses } from '../src/core/statuses.js';
import { sizeText as serverSize } from '../src/core/images.js';
import {
  ASKS, askOn, askBody, NUMBERS, numberBody, numberChoices, sizeText, settingsOf, mergeAnswer,
  draftOf, addColumn, removeColumn, restoreColumn, moveColumn, setColumn, newColumnIds, columnsBody, columnsRule,
  nameIssue, columnIssues, removeState, addKinds, canAdd, columnsReady, levelIssues, levelsBody,
  columnsConfirm, approveConfirm, sizeConfirm, columnsDone, approveDoneText, langDone, renamedCount, configRefusal,
  localRows, blockedText, approveHelp, heldNote, confirmWrite, sendBase, CHANGE_GROUPS, foldChanges, lastChanges, changedByText,
} from '../web/config.js';
import { setLang } from '../web/i18n.js';

// 보드 설정 쪽의 새 구역(web/config.js): 칸 고치기의 규칙(서버 src/core/statuses.js 와 같은 표), 화면만 보는 이름 규칙, 새 칸 번호,
// 고르는 상자의 선택지와 지금 값, 확인 창이 뜨는 조건과 글, 끝난 한 줄, 거절의 글, 주고받는 몸통의 꼴(규격의 PATCH /api/config)
const S = (id, name, kind) => ({ id, name, kind });
const BASE = [S('todo', '할 일', 'todo'), S('doing', '진행 중', 'doing'), S('hold', '보류', 'doing'), S('review', '확인 필요', 'review'), S('done', '끝남', 'done')];
const keys = rows => rows.map(row => row.key);
const kept = rows => rows.filter(row => !row.removed).map(row => row.key);

test('칸 수 · 종류마다의 수: 같은 표를 화면과 서버에 넣으면 둘 다 받거나 둘 다 거절', () => {
  const table = [
    [BASE, true],
    [BASE.filter(s => s.id !== 'review'), true],
    [[S('todo', 'a', 'todo'), S('doing', 'b', 'doing'), S('done', 'c', 'done')], true],
    [[S('todo', 'a', 'todo'), S('done', 'c', 'done')], false],
    [[S('todo', 'a', 'todo'), S('doing', 'b', 'doing'), S('x', 'x', 'todo'), S('y', 'y', 'todo'), S('z', 'z', 'doing'), S('w', 'w', 'doing'), S('done', 'c', 'done')], true],
    [[S('todo', 'a', 'todo'), S('doing', 'b', 'doing'), S('x', 'x', 'todo'), S('y', 'y', 'todo'), S('z', 'z', 'doing'), S('w', 'w', 'doing'), S('v', 'v', 'doing'), S('done', 'c', 'done')], false],
    [[S('doing', 'b', 'doing'), S('x', 'x', 'doing'), S('done', 'c', 'done')], false],
    [[S('todo', 'a', 'todo'), S('x', 'x', 'todo'), S('done', 'c', 'done')], false],
    [[S('todo', 'a', 'todo'), S('doing', 'b', 'doing'), S('review', 'r', 'review'), S('r2', 'r2', 'review'), S('done', 'c', 'done')], false],
    [[S('todo', 'a', 'todo'), S('doing', 'b', 'doing'), S('done', 'c', 'done'), S('d2', 'd2', 'done')], false],
    [[S('todo', 'a', 'todo'), S('doing', 'b', 'doing'), S('x', 'x', 'doing')], false],
    [[S('done', 'c', 'done'), S('doing', 'b', 'doing'), S('todo', 'a', 'todo')], true],
  ];
  for (const [statuses, ok] of table) {
    assert.equal(checkStatuses(statuses) === null, ok, `서버 ${statuses.map(s => s.kind)}`);
    assert.equal(columnsRule(statuses) === null, ok, `화면 ${statuses.map(s => s.kind)}`);
  }
});

test('칸 이름(화면만 봄): 앞뒤 빈칸을 뺀 1~12자, 남는 칸끼리 겹치지 않음. 빈 칸은 글 없이 막기만', () => {
  assert.equal(nameIssue('검수', ['할 일']), null);
  assert.equal(nameIssue(' 검수 ', []), null);
  assert.equal(nameIssue('열두글자칸이름입니다요', []), null);
  assert.equal(nameIssue('열세글자가넘는칸이름입니다', []), 'long');
  assert.equal(nameIssue('   ', []), 'empty');
  assert.equal(nameIssue('', []), 'empty');
  assert.equal(nameIssue('할 일 ', ['할 일']), 'same');
  // 뺄 칸은 빼고 봄: 같은 이름으로 빼고 더하기는 됨
  let rows = removeColumn(draftOf(BASE), 'hold');
  rows = addColumn(rows);
  rows = setColumn(rows, keys(rows).find(key => key.startsWith('+')), { name: '보류' });
  assert.deepEqual([...columnIssues(rows).values()].filter(Boolean), []);
  rows = setColumn(rows, 'doing', { name: '보류' });
  assert.deepEqual([...columnIssues(rows).entries()].filter(([, issue]) => issue).map(([key]) => key).sort(), ['+1', 'doing']);
});

test('칸 · 단계 이름의 안 보이는 글자: 거르고 남는 글이 없으면 빈 이름(글 없이 막음), 섞여 있으면 막음(안 보이는 · 방향 · 조절 글자)', () => {
  // 안 보이는 글자만: 폭 없는 빈칸, 낱말 잇기, 한글 채움 글자
  for (const name of ['\u200B', '\u2060 \u200B', ' \u3164 ', '\uFEFF']) assert.equal(nameIssue(name, []), 'empty', JSON.stringify(name));
  // 섞임: 폭 없는 빈칸, 오른쪽에서 왼쪽으로 바꾸기, 방향 표시, 조절 글자(종 · 탭 아닌 것), 낱말 잇기, 줄 나눔(Zl)
  for (const name of ['검\u200B수', '\u202E수검', '검수\u200F', '검수\u0007', '검\u2060수', '검\u2028수', '\u{1F469}\u{200D}\u{1F4BB} 검수']) {
    assert.equal(nameIssue(name, []), 'unsafe', JSON.stringify(name));
  }
  // 그림 글자에 붙는 모양 고르개(U+FE0F)는 받음(서버의 하는 일 칸과 같음)
  assert.equal(nameIssue('검수 \u2705\uFE0F', []), null);
  assert.deepEqual(levelIssues(['\u200B', 'epic', '목\u200D표', 'task']), ['empty', null, 'unsafe', null]);
  assert.equal(columnsReady(setColumn(draftOf(BASE), 'todo', { name: '할\u200B일' }), BASE), false);
  assert.equal(columnsReady(setColumn(draftOf(BASE), 'todo', { name: '\u200B' }), BASE), false);
});

test('확인 창을 거쳐 쓰기: 고른 뒤 한 번 더 미리 물어, 그사이 일어날 일이 달라졌으면 새 답으로 다시 묻고 본 적 없는 일은 쓰지 않음', async () => {
  // 미리 묻기의 답을 차례로 돌려주는 가짜 서버와 확인 창
  const run = async ({ previews, answers = [], stale = [] }) => {
    const log = [];
    const result = await confirmWrite({
      preview: async () => { log.push('preview'); return previews.shift(); },
      contentOf: answer => (answer ? { lines: [answer] } : null),
      ask: async content => { log.push(`ask ${content.lines[0]}`); return answers.shift(); },
      stale: async () => { log.push('stale?'); return stale.shift() ?? false; },
      write: async () => { log.push('write'); return { ok: true }; },
    });
    return { result, log };
  };
  // 일어날 일이 없으면 창 없이 씀
  assert.deepEqual(await run({ previews: [null] }), { result: { ok: true }, log: ['preview', 'stale?', 'write'] });
  // 고른 뒤 다시 물은 답이 같으면 씀
  assert.deepEqual((await run({ previews: ['A', 'A'], answers: [true] })).log, ['preview', 'ask A', 'preview', 'stale?', 'write']);
  // 그사이 달라졌으면 새 답으로 다시 물음
  assert.deepEqual((await run({ previews: ['A', 'B', 'B'], answers: [true, true] })).log, ['preview', 'ask A', 'preview', 'ask B', 'preview', 'stale?', 'write']);
  // 다시 물은 답에 일어날 일이 없어졌으면 그대로 씀
  assert.deepEqual((await run({ previews: ['A', null], answers: [true] })).log, ['preview', 'ask A', 'preview', 'stale?', 'write']);
  // 그만두면 안 씀
  assert.deepEqual(await run({ previews: ['A'], answers: [false] }), { result: null, log: ['preview', 'ask A'] });
  assert.deepEqual(await run({ previews: ['A', 'B'], answers: [true, false] }), { result: null, log: ['preview', 'ask A', 'preview', 'ask B'] });
  // 쓰기 직전에 설정이 그사이 바뀌었으면(stale) 안 씀
  assert.deepEqual(await run({ previews: ['A', 'A'], answers: [true], stale: [true] }), { result: null, log: ['preview', 'ask A', 'preview', 'stale?'] });
});

test('판의 쓰기에 실은 base: 받는 서버는 그대로, 그사이 바뀜(409)은 거절 그대로, base 를 모르는 서버(모르는 칸)면 base 를 빼고 한 번 더', async () => {
  // 받은 몸통을 적어 두고 차례로 답하는 가짜 서버(오류는 api.js 가 던지는 꼴)
  const refuse = (code, details) => Object.assign(new Error('서버 글'), { code, details });
  const server = replies => {
    const bodies = [];
    const send = async body => { bodies.push(body); const reply = replies.shift(); if (reply instanceof Error) throw reply; return reply; };
    return { send, bodies };
  };
  const base = { statuses: BASE };
  const body = { statuses: BASE.slice(1), base };
  // base 를 아는 서버: 한 번에 씀
  const knows = server([{ ok: 1 }]);
  assert.deepEqual(await sendBase(knows.send, body), { ok: 1 });
  assert.deepEqual(knows.bodies, [body]);
  // 그사이 바뀜: 다시 보내지 않고 거절 그대로(화면은 그사이 바뀜 글)
  const changed = server([refuse('conflict', { reason: 'columns_changed' })]);
  await assert.rejects(sendBase(changed.send, body), error => error.details.reason === 'columns_changed');
  assert.equal(changed.bodies.length, 1);
  // 지금 서버: base 를 모르는 칸으로 거절 → base 만 뺀 몸통으로 한 번 더
  const old = server([refuse('invalid_field', { field: 'base', reason: 'unknown_field' }), { ok: 2 }]);
  assert.deepEqual(await sendBase(old.send, { ...body, dryRun: true }), { ok: 2 });
  assert.deepEqual(old.bodies, [{ ...body, dryRun: true }, { statuses: BASE.slice(1), dryRun: true }]);
  // base 가 없는 몸통 · 다른 칸의 모르는 칸 거절은 그대로 던짐
  for (const [sent, error] of [[{ lang: 'en' }, refuse('invalid_field', { field: 'base', reason: 'unknown_field' })], [body, refuse('invalid_field', { field: 'wake', reason: 'unknown_field' })]]) {
    const other = server([error]);
    await assert.rejects(sendBase(other.send, sent));
    assert.equal(other.bodies.length, 1);
  }
});

test('칸 고치기 판: 더하면 끝남 칸 바로 앞(기본 하는 중), 새 칸은 빼면 사라지고 있던 칸은 뺄 칸, 되살리기 · 차례', () => {
  let rows = draftOf(BASE);
  assert.deepEqual(rows[0], { key: 'todo', id: 'todo', name: '할 일', kind: 'todo', removed: false, moveTo: null });
  rows = addColumn(rows);
  assert.deepEqual(keys(rows), ['todo', 'doing', 'hold', 'review', '+1', 'done']);
  assert.deepEqual([rows[4].id, rows[4].name, rows[4].kind], [null, '', 'doing']);
  // 끝남 칸을 옮긴 뒤에 더하면 그 앞
  rows = moveColumn(rows, 'done', -1);
  assert.deepEqual(keys(rows), ['todo', 'doing', 'hold', 'review', 'done', '+1']);
  rows = addColumn(rows);
  assert.deepEqual(keys(rows), ['todo', 'doing', 'hold', 'review', '+2', 'done', '+1']);
  assert.deepEqual(keys(moveColumn(rows, 'todo', -1)), keys(rows), '맨 위의 위로는 그대로');
  assert.deepEqual(keys(removeColumn(rows, '+2')), ['todo', 'doing', 'hold', 'review', 'done', '+1']);
  // 있던 칸을 빼면 옮길 칸은 같은 종류의 첫 칸(사람 확인 칸이면 첫 하는 중 칸), 되살리면 그대로
  rows = removeColumn(draftOf(BASE), 'hold');
  assert.deepEqual(rows.find(row => row.key === 'hold'), { key: 'hold', id: 'hold', name: '보류', kind: 'doing', removed: true, moveTo: 'doing' });
  assert.equal(removeColumn(rows, 'review').find(row => row.key === 'review').moveTo, 'doing');
  assert.equal(removeColumn(draftOf(BASE), 'doing').find(row => row.key === 'doing').moveTo, 'hold');
  assert.deepEqual(restoreColumn(rows, 'hold'), draftOf(BASE));
  // 옮길 칸으로 고른 칸을 빼면 그 줄의 옮길 칸은 다시 처음 값으로
  rows = setColumn(rows, 'hold', { moveTo: 'todo' });
  assert.equal(removeColumn(rows, 'todo').find(row => row.key === 'hold').moveTo, 'doing');
  assert.deepEqual(kept(removeColumn(rows, 'todo')), ['doing', 'review', 'done']);
});

test('막는 빼기와 고를 종류: 하나뿐인 시작 전 · 하는 중, 끝남(단추 없음), 사람이 승인하는 동안의 사람 확인 칸. 7개면 더하기를 막음', () => {
  const rows = draftOf(BASE);
  const state = (row, mode = 'ask') => removeState(rows, rows.find(r => r.key === row), mode);
  assert.deepEqual(['todo', 'doing', 'hold', 'review', 'done'].map(row => state(row)), ['blocked', 'ok', 'ok', 'blocked', 'none']);
  assert.equal(state('review', 'notify'), 'ok');
  const oneDoing = removeColumn(rows, 'hold');
  assert.equal(removeState(oneDoing, oneDoing.find(r => r.key === 'doing'), 'off'), 'blocked');
  // 새 칸의 종류: 사람 확인은 남는 칸에 없을 때만, 끝남은 없음
  let more = addColumn(rows);
  assert.deepEqual(addKinds(more, more.at(-2)), ['todo', 'doing']);
  more = removeColumn(more, 'review');
  assert.deepEqual(addKinds(more, more.find(row => row.key === '+1')), ['todo', 'doing', 'review']);
  more = setColumn(more, '+1', { kind: 'review' });
  assert.deepEqual(addKinds(more, more.find(row => row.key === '+1')), ['todo', 'doing', 'review'], '제 종류는 남음');
  assert.equal(canAdd(addColumn(addColumn(rows))), false);
  assert.equal(canAdd(addColumn(rows)), true);
  assert.equal(canAdd(removeColumn(addColumn(addColumn(rows)), 'hold')), true, '뺄 칸은 셈하지 않음');
});

test('새 칸 번호: 그 종류 이름이 비어 있으면 그 이름, 아니면 종류 + 2부터 빈 수. 이번 판에서 빼는 칸의 번호도 쓴 것으로 셈', () => {
  let rows = removeColumn(draftOf(BASE), 'review');
  rows = addColumn(rows);
  rows = setColumn(rows, '+1', { kind: 'review', name: '검수' });
  rows = addColumn(rows);
  rows = setColumn(rows, '+2', { name: '검토' });
  rows = addColumn(rows);
  rows = setColumn(rows, '+3', { kind: 'todo', name: '쌓아 둠' });
  assert.deepEqual([...newColumnIds(rows)], [['+1', 'review2'], ['+2', 'doing2'], ['+3', 'todo2']]);
  const fresh = setColumn(addColumn(draftOf([S('todo', 'a', 'todo'), S('doing', 'b', 'doing'), S('done', 'c', 'done')])), '+1', { kind: 'review', name: '검수' });
  assert.deepEqual([...newColumnIds(fresh)], [['+1', 'review']]);
  // 서버의 칸 검사(번호 꼴 · 종류 이름과 같은 번호)를 지남
  assert.equal(checkStatuses(columnsBody(rows).statuses), null);
});

test('칸 몸통: 남는 칸(차례대로, 이름은 앞뒤 빈칸을 뺌)과 빼는 칸마다 옮길 칸. 저장은 바뀐 것이 있고 맞을 때만', () => {
  let rows = removeColumn(draftOf(BASE), 'hold');
  rows = addColumn(rows);
  rows = setColumn(rows, '+1', { name: ' 검수 ' });
  rows = moveColumn(rows, '+1', -1);
  assert.deepEqual(columnsBody(rows), {
    statuses: [S('todo', '할 일', 'todo'), S('doing', '진행 중', 'doing'), S('doing2', '검수', 'doing'), S('review', '확인 필요', 'review'), S('done', '끝남', 'done')],
    moves: { hold: 'doing' },
  });
  // 옮길 칸으로 새 칸을 고르면 그 새 번호
  assert.deepEqual(columnsBody(setColumn(rows, 'hold', { moveTo: '+1' })).moves, { hold: 'doing2' });
  assert.deepEqual(columnsBody(draftOf(BASE)), { statuses: BASE });
  assert.equal(columnsReady(draftOf(BASE), BASE), false, '바뀐 것이 없음');
  assert.equal(columnsReady(setColumn(draftOf(BASE), 'todo', { name: '할 일 ' }), BASE), false, '앞뒤 빈칸만');
  assert.equal(columnsReady(rows, BASE), true);
  assert.equal(columnsReady(moveColumn(draftOf(BASE), 'done', -1), BASE), true, '차례만');
  assert.equal(columnsReady(addColumn(draftOf(BASE)), BASE), false, '새 칸 이름이 빔');
  assert.equal(columnsReady(setColumn(draftOf(BASE), 'todo', { kind: 'doing' }), BASE), false, '시작 전 칸이 없음');
});

test('단계 이름: 칸 이름과 같은 검사, 몸통은 번호 · 차례 · 수 그대로 이름만', () => {
  const levels = [{ id: 'milestone', name: '마일스톤' }, { id: 'epic', name: 'epic' }, { id: 'feature', name: 'feature' }, { id: 'task', name: 'task' }];
  assert.deepEqual(levelIssues(['목표', 'epic', 'feature', 'task']), [null, null, null, null]);
  assert.deepEqual(levelIssues(['task', 'epic', '', '열세글자가넘는단계이름입니다']), [null, null, 'empty', 'long']);
  assert.deepEqual(levelIssues(['epic', ' epic', 'feature', 'task']), ['same', 'same', null, null]);
  assert.deepEqual(levelsBody(levels, [' 목표 ', 'epic', 'feature', 'task']), { levels: [{ id: 'milestone', name: '목표' }, ...levels.slice(1)] });
});

test('고르는 상자: 정해 둔 값(기본에 "(기본)"), 쓰는 길의 범위 안. 목록에 없는 값은 맨 위 "지금 값: …"(수로만)', () => {
  const labels = (field, value) => numberChoices(field, value).map(choice => `${choice.selected ? '*' : ''}${choice.label}`);
  assert.deepEqual(labels('debounceMs', 3000), ['바로', '1초', '*3초(기본)', '10초', '30초', '1분']);
  assert.deepEqual(labels('everyEdits', 0), ['*끔', '5건마다', '10건마다(기본)', '20건마다', '50건마다', '100건마다']);
  assert.deepEqual(labels('maxBytes', 1048576), ['256KB', '512KB', '*1MB(기본)', '2MB', '5MB', '10MB']);
  assert.deepEqual(labels('debounceMs', 50).slice(0, 2), ['*지금 값: 0.05초', '바로']);
  assert.equal(labels('debounceMs', 2500)[0], '*지금 값: 2.5초');
  assert.equal(labels('everyEdits', 7)[0], '*지금 값: 7건마다');
  assert.equal(labels('maxBytes', 1000)[0], '*지금 값: 1KB');
  assert.equal(labels('maxBytes', 1572864)[0], '*지금 값: 1.5MB');
  assert.equal(numberChoices('debounceMs', undefined), null, '모르는 값(옛 서버)');
  assert.equal(numberChoices('maxBytes', '1048576'), null, '수가 아닌 값');
  for (const { choices, min, max } of Object.values(NUMBERS)) assert.ok(choices.every(value => Number.isInteger(value) && value >= min && value <= max));
  // 크기 글은 서버의 점검 글과 같은 셈
  for (const bytes of [1, 1000, 1024, 65536, 262144, 524288, 1048575, 1048576, 1572864, 5242880, 10485760]) assert.equal(sizeText(bytes), serverSize(bytes), String(bytes));
});

test('먼저 묻기 넷: 켬 = ask, 끔 = off. 파일의 notify 는 지금 도는 대로(셋은 끔, 되돌릴 때는 켬)', () => {
  assert.deepEqual(ASKS, ['cascadeDates', 'shrinkOutside', 'rejectReason', 'evidenceForReview']);
  assert.deepEqual(ASKS.map(kind => [askOn(kind, 'ask'), askOn(kind, 'notify'), askOn(kind, 'off')]), [
    [true, false, false], [true, false, false], [true, true, false], [true, false, false],
  ]);
  assert.deepEqual(askBody('rejectReason', false), { notices: { rejectReason: 'off' } });
  assert.deepEqual(askBody('cascadeDates', true), { notices: { cascadeDates: 'ask' } });
});

test('주고받는 꼴: 숫자 셋은 그 묶음 안에, 답은 아는 칸만 지금 설정에 얹음. 옛 서버면 보드 답의 설정 칸', () => {
  assert.deepEqual(numberBody('debounceMs', 10000), { wake: { debounceMs: 10000 } });
  assert.deepEqual(numberBody('everyEdits', 0), { check: { everyEdits: 0 } });
  assert.deepEqual(numberBody('maxBytes', 524288), { content: { maxBytes: 524288 } });
  const config = { spec: 2, lang: 'ko', levels: [], statuses: BASE, notices: { approveDone: 'ask' }, wake: { debounceMs: 3000 }, check: { everyEdits: 10 }, content: { maxBytes: 1048576 } };
  const answer = { notices: { approveDone: 'notify' }, statuses: BASE, spec: 2, changed: { approveDone: ['ask', 'notify'] }, moved: [], done: ['T-5'], held: [] };
  assert.deepEqual(mergeAnswer(config, answer), { ...config, notices: { approveDone: 'notify' } });
  const board = { lang: 'en', levels: [{ id: 'milestone', name: 'm' }], statuses: BASE, notices: { approveDone: 'off' }, tickets: [] };
  assert.deepEqual(settingsOf(board, null), { lang: 'en', levels: board.levels, statuses: BASE, notices: { approveDone: 'off' } });
  assert.equal(settingsOf(board, config), config);
});

test('칸 확인 창: 옮겨 갈 카드가 있을 때만. 빼는 칸마다 카드(번호 6개까지)와 보관한 카드, 더하는 칸, 끝에 한 줄', () => {
  let rows = removeColumn(draftOf(BASE), 'hold');
  rows = setColumn(addColumn(rows), '+1', { name: '검수' });
  const statuses = columnsBody(rows).statuses;
  const answer = { statuses, moved: [{ id: 'T-7', from: 'hold', to: 'doing' }, { id: 'T-6', from: 'hold', to: 'doing' }, { id: 'T-2', from: 'hold', to: 'doing', archived: true }], dryRun: true };
  assert.deepEqual(columnsConfirm(answer, rows, BASE), {
    lines: ['보류를 빼요. 카드 2장(T-6, T-7)을 진행 중으로 옮겨요.', '보관한 카드 1장도 같이 옮겨요.', '검수를 더해요.'],
    note: '옮긴 카드는 칸을 다시 더해도 저절로 돌아오지 않아요.',
  });
  assert.equal(columnsConfirm({ ...answer, moved: [] }, rows, BASE), null, '카드 없는 칸 빼기 · 이름 · 차례 · 더하기는 창 없이');
  // 보관한 카드만 옮겨 가는 칸, 카드 없는 칸도 함께 뺌
  const two = removeColumn(removeColumn(draftOf(BASE), 'hold'), 'review');
  const only = { statuses: columnsBody(two).statuses, moved: [{ id: 'T-2', from: 'hold', to: 'doing', archived: true }] };
  assert.deepEqual(columnsConfirm(only, two, BASE).lines, ['보류를 빼요.', '보관한 카드 1장을 진행 중으로 옮겨요.', '확인 필요를 빼요.']);
  const many = { statuses, moved: Array.from({ length: 8 }, (_, i) => ({ id: `T-${i + 1}`, from: 'hold', to: 'doing' })) };
  assert.equal(columnsConfirm(many, rows, BASE).lines[0], '보류를 빼요. 카드 8장(T-1, T-2, T-3, T-4, T-5, T-6 …)을 진행 중으로 옮겨요.');
  // 끝난 한 줄: 옮겨 간 칸이 하나면 그 칸 이름, 둘 이상이면 수만
  assert.equal(columnsDone({ statuses, moved: answer.moved }), '칸을 바꿨어요. 카드 3장을 진행 중으로 옮겼어요.');
  assert.equal(columnsDone({ statuses, moved: [{ id: 'T-1', from: 'hold', to: 'doing' }, { id: 'T-2', from: 'x', to: 'todo' }] }), '칸을 바꿨어요. 카드 2장을 옮겼어요.');
  assert.equal(columnsDone({ statuses, moved: [] }), '칸을 바꿨어요.');
});

test('끝난 일의 확인 창: 사람이 승인 → 자동에서 끝날 일이 있을 때만. 머물 일은 한 줄로(고르기 · 답하기 · 섞임)', () => {
  const answer = { done: ['T-5'], held: [{ id: 'T-4', waiting: [{ id: 'T-4:decision', kind: 'choose' }] }], dryRun: true };
  assert.deepEqual(approveConfirm(answer, 'notify', BASE), [
    "자동으로 끝내고 보고로 바꾸면, 확인 필요에서 기다리던 1장(T-5)이 바로 끝남으로 가고 맨 위 '새로 끝난 일'에 떠요.",
    '고르기가 남은 1장(T-4)은 확인 필요에 그대로 있어요.',
  ]);
  assert.equal(approveConfirm(answer, 'off', BASE)[0], '자동으로 끝내기만으로 바꾸면, 확인 필요에서 기다리던 1장(T-5)이 바로 끝남으로 가고 기록에만 남아요.');
  const answers = { ...answer, held: [{ id: 'T-4', waiting: [{ id: 'T-4:c1', kind: 'answer' }] }] };
  assert.equal(approveConfirm(answers, 'notify', BASE)[1], '답하기가 남은 1장(T-4)은 확인 필요에 그대로 있어요.');
  const mixed = { ...answer, held: [...answer.held, { id: 'T-3', waiting: [{ id: 'T-3:c1', kind: 'answer' }] }] };
  assert.equal(approveConfirm(mixed, 'notify', BASE)[1], '고르기나 답하기가 남은 2장(T-3, T-4)은 확인 필요에 그대로 있어요.');
  assert.equal(approveConfirm({ ...answer, done: [] }, 'notify', BASE), null, '머물 일만 있으면 창 없음');
  assert.equal(approveDoneText({ done: ['T-5'] }, 'notify', BASE), '끝난 일의 확인을 자동으로 끝내고 보고로 바꿨어요. 1장을 끝남으로 옮겼어요.');
  assert.equal(approveDoneText({ done: [] }, 'ask', BASE), '끝난 일의 확인을 사람이 승인으로 바꿨어요.');
  // 동그라미의 풀이: 칸 이름을 끼우고 받침에 맞춘 조사, 사람 확인 칸이 없으면 사람이 승인 대신 까닭
  const renamed = BASE.map(s => (s.kind === 'done' ? { ...s, name: '완료' } : s));
  assert.equal(approveHelp('notify', renamed), "AI가 끝낸 일은 바로 완료로 가고, 맨 위 '새로 끝난 일'에 떠요.");
  assert.equal(approveHelp('ask', BASE), 'AI가 끝낸 일은 확인 필요에서 기다리고, 내 차례에 승인으로 와요.');
  const noReview = BASE.filter(s => s.kind !== 'review');
  assert.equal(approveHelp('ask', noReview), '사람 확인 칸이 있어야 고를 수 있어요.');
  assert.equal(heldNote(noReview), '자동일 때도 고르기나 답하기가 남은 일은 진행 중에 머물러요.');
});

test('한도 확인 창: 줄여서 넘는 파일이 있을 때만. 자동 점검이 켜져 있으면 바로 점검한다는 한 줄', () => {
  assert.deepEqual(sizeConfirm({ tooLarge: 3, dryRun: true }, 524288, true), {
    title: '한도를 512KB로 줄일까요?',
    lines: ['지금 있는 파일 3개가 512KB를 넘어요. 지우거나 줄이지 않아요.', '바로 점검해 맨 위에 띄우고 듣는 AI에게도 알려요.'],
  });
  assert.deepEqual(sizeConfirm({ tooLarge: 1 }, 262144, false).lines, ['지금 있는 파일 1개가 256KB를 넘어요. 지우거나 줄이지 않아요.']);
  assert.equal(sizeConfirm({ tooLarge: 0 }, 262144, true), null);
  assert.equal(sizeConfirm({}, 262144, true), null);
});

test('언어를 바꾼 한 줄: 새 언어로, 처음 그대로였던 이름(칸 · 단계 · 참여자)의 수', () => {
  const changed = {
    lang: ['ko', 'en'],
    statuses: [[S('todo', '할 일', 'todo'), S('doing', '진행 중', 'doing'), S('done', '완료', 'done')], [S('todo', 'To do', 'todo'), S('doing', 'Doing', 'doing'), S('done', '완료', 'done')]],
    levels: [[{ id: 'milestone', name: '마일스톤' }], [{ id: 'milestone', name: 'Milestone' }]],
    people: [[{ id: 'me', name: '나' }, { id: 'ai', name: 'AI' }], [{ id: 'me', name: 'Me' }, { id: 'ai', name: 'AI' }]],
  };
  assert.equal(renamedCount(changed), 4);
  assert.equal(renamedCount({ lang: ['ko', 'en'] }), 0);
  assert.equal(renamedCount({ statuses: 'x', people: [null, []] }), 0, '꼴이 다른 값');
  assert.deepEqual(langDone({ lang: 'ko', changed }), ['한국어로 바꿨어요.', '처음 그대로였던 이름 4개도 함께 바꿨어요.']);
  setLang('en');
  try {
    assert.deepEqual(langDone({ lang: 'en', changed: { lang: ['ko', 'en'] } }), ['Switched to English.']);
    assert.deepEqual(langDone({ lang: 'en', changed }), ['Switched to English.', "Also renamed 4 names you hadn't changed."]);
  } finally {
    setLang('ko');
  }
});

test('거절의 글: 까닭 이름으로 고름, 끊기면 끊김 글, 까닭 이름이 없으면 서버의 글 그대로', () => {
  const refused = reason => configRefusal({ code: 'invalid_field', message: '서버 글', details: { field: 'x', reason } });
  assert.equal(refused('lang_unknown'), '고를 수 있는 언어가 아니에요');
  for (const reason of ['notice_value', 'out_of_range', 'unknown_field', 'bad_shape']) assert.equal(refused(reason), '이 보드가 받지 않는 값이에요. 쪽을 다시 열어 주세요');
  assert.equal(refused('review_needed'), '사람 확인 칸이 있어야 사람이 승인할 수 있어요');
  assert.equal(refused('moves_needed'), '빠지는 칸의 카드를 옮길 칸을 골라 주세요');
  for (const reason of ['statuses_invalid', 'moves_invalid']) assert.equal(refused(reason), '그사이 칸이 바뀌었어요. 다시 불러와 고쳐 주세요');
  assert.equal(refused('levels_invalid'), '그사이 티켓 단계가 바뀌었어요. 다시 불러와 고쳐 주세요');
  // 판을 연 때 읽은 값(base)과 서버의 지금 값이 다름(409 conflict)
  const conflict = reason => configRefusal({ code: 'conflict', message: '서버 글', details: { reason } });
  assert.equal(conflict('columns_changed'), '그사이 칸이 바뀌었어요. 다시 불러와 고쳐 주세요');
  assert.equal(conflict('levels_changed'), '그사이 티켓 단계가 바뀌었어요. 다시 불러와 고쳐 주세요');
  assert.equal(refused('constructor'), '서버 글', '표에 직접 든 이름만');
  // 지금 서버는 모르는 칸을 까닭 이름 없이 거절함: 그 글을 그대로
  assert.equal(configRefusal({ code: 'invalid_field', message: '모르는 칸: wake', details: { field: 'wake' } }), '모르는 칸: wake');
  assert.equal(configRefusal({ code: 'offline', message: 'x' }), '서버와 이어지지 않아 지금은 바꿀 수 없어요.');
});

test('누가 · 언제 바꿈: 묶음마다 마지막 설정 바꿈(lastChange 가 있으면 그것, 없으면 기록), 사람이 아닌 참여자가 바꿨을 때만 한 줄', () => {
  const changed = (seq, by, data, at = '2026-12-03T10:50:00+09:00') => ({ seq, at, type: 'config.changed', ticket: null, by, via: 'cli', data });
  const events = [
    changed(1, 'plan', { lang: ['ko', 'en'], statuses: [[], []] }),
    { seq: 2, at: '2026-12-03T10:51:00+09:00', type: 'ticket.moved', ticket: 'T-1', by: 'plan', data: { from: 'todo', to: 'doing' } },
    changed(3, 'me', { statuses: [[], []] }),
    changed(4, 'server', { cascadeDates: ['ask', 'off'], debounceMs: [3000, 0] }),
    changed(5, 'plan', { people: [[], []] }),
    changed(6, null, { approveDone: ['ask', 'notify'] }),
  ];
  // 기록에서: 묶음에 드는 열쇠가 있는 설정 바꿈만, 뒤의 것이 이김. 나눠 읽어도 같음
  const folded = foldChanges({}, events);
  assert.deepEqual(Object.fromEntries(Object.entries(folded).map(([group, change]) => [group, [change.by, change.seq]])), {
    lang: ['plan', 1], statuses: ['me', 3], asks: ['server', 4], numbers: ['server', 4], approveDone: [null, 6],
  });
  assert.deepEqual(foldChanges(foldChanges({}, events.slice(0, 3)), events.slice(3)), folded);
  assert.deepEqual(Object.keys(CHANGE_GROUPS), ['lang', 'statuses', 'levels', 'approveDone', 'asks', 'numbers', 'sprints']);
  // 설정 답의 lastChange 가 있으면 그것: 묶음 이름의 칸, 없으면 그 묶음의 열쇠 칸 가운데 차례 번호가 큰 것. 기록은 안 봄
  const lastChange = { lang: { by: 'web', at: '2026-12-03T11:00:00+09:00', seq: 9 }, everyEdits: { by: 'me', at: 'x', seq: 7 }, maxBytes: { by: 'plan', at: 'y', seq: 8 } };
  const fromServer = lastChanges({ lastChange }, folded);
  assert.deepEqual([fromServer.lang.by, fromServer.numbers.by, fromServer.statuses, fromServer.asks], ['web', 'plan', undefined, undefined]);
  assert.equal(lastChanges({ lang: 'ko' }, folded), folded);
  assert.equal(lastChanges(null, folded), folded);
  // 한 줄: 보드의 사람이 아닌 참여자만(뺀 역할도), 나 · 누가 없음 · 보드에 없는 번호는 빈 글. 때를 모르면 때 없이
  const people = [{ id: 'me', name: '나', kind: 'human' }, { id: 'plan', name: '기획자', kind: 'ai' }, { id: 'old', name: '옛 역할', kind: 'ai', handover: 'plan' }];
  const now = new Date('2026-12-03T11:05:00+09:00');
  assert.equal(changedByText(folded.lang, people, now), '기획자가 바꿈 · 15분 전');
  assert.equal(changedByText({ by: 'old', at: '2026-12-03T11:04:30+09:00' }, people, now), '옛 역할이 바꿈 · 방금');
  for (const change of [folded.statuses, folded.approveDone, { by: 'me', at: '2026-12-03T10:00:00+09:00' }, { by: '' }, undefined, { by: 'server', at: 'x' }]) {
    assert.equal(changedByText(change, people, now), '');
  }
  // 파일에 있던 기록(origin: 'file')은 줄이 없음: 설정 답의 lastChange 도, 기록에서 모은 것도(모을 때 origin 을 옮겨 실음)
  assert.equal(changedByText({ by: 'plan', at: '2026-12-03T11:00:00+09:00', origin: 'file' }, people, now), '');
  const fromFile = foldChanges({}, [{ ...changed(7, 'plan', { lang: ['en', 'ko'] }), origin: 'file' }]);
  assert.deepEqual([fromFile.lang.origin, changedByText(fromFile.lang, people, now)], ['file', '']);
  setLang('en');
  try {
    assert.equal(changedByText(folded.lang, people, now), 'Changed by 기획자 · 15 min ago');
  } finally {
    setLang('ko');
  }
});

test('이 컴퓨터의 설정: 있다 · 없다와 정해진 낱말만(명령 · 주소의 글은 안 실음). 허락 칸이 없는 옛 서버는 두 줄을 뺌', () => {
  const delivery = { defaultSession: null, defaultMode: 'session', allowed: false, fileMode: 'llm', hasLlmCommand: true, hasApiUrl: false };
  assert.deepEqual(localRows(delivery, '46311'), [
    ['듣는 대화가 없을 때', '그 역할 몫으로 남겨 둠'], ['보낼 명령 · 주소', '명령 있음'], ['보내기 허락', '허락하지 않음'], ['기본으로 받는 대화', '없음'], ['포트', '46311'],
  ]);
  assert.equal(blockedText(delivery), 'config.local.json에는 명령으로 보내기가 적혀 있지만, 서버를 허락해 띄우지 않아 쓰지 않아요.');
  assert.equal(blockedText({ ...delivery, fileMode: 'api' }), 'config.local.json에는 주소로 보내기가 적혀 있지만, 서버를 허락해 띄우지 않아 쓰지 않아요.');
  assert.equal(blockedText({ ...delivery, allowed: true, defaultMode: 'llm' }), '');
  assert.equal(blockedText({ ...delivery, fileMode: 'session' }), '');
  const allowed = { defaultSession: 's-1', defaultMode: 'api', allowed: true, fileMode: 'api', hasLlmCommand: true, hasApiUrl: true };
  assert.deepEqual(localRows(allowed, '4519').map(([, value]) => value), ['정해 둔 주소로 보냄', '명령과 주소 있음', '허락함', '정해 둠', '4519']);
  assert.deepEqual(localRows({ defaultSession: null, defaultMode: 'session' }, '4519').map(([label]) => label), ['듣는 대화가 없을 때', '기본으로 받는 대화', '포트']);
  assert.equal(localRows({ defaultMode: 'x; rm -rf ~' }, '1')[0][1], '그 역할 몫으로 남겨 둠', '모르는 낱말은 그리지 않음');
});
