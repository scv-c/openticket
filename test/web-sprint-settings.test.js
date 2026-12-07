import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  plainSprints, sprintDraftOf, addSprint, removeSprint, restoreSprint, setSprint, sprintIssues, sprintIssueText, sprintField, sprintsBody, sprintsReady,
  sprintsConfirm, sprintsDone, sprintRefusal, configRefusal, mergeAnswer, lastChanges, changedByText,
} from '../web/config.js';
import { setLang } from '../web/i18n.js';
import { changeConfig } from '../src/core/config.js';
import { sprintProblem } from '../src/core/sprints.js';
import { ctx, sampleBoard } from './helpers.js';

// 보드 설정 쪽의 스프린트 판(web/config.js): 줄 더하기 · 빼기 · 되살리기, 줄마다 까닭(서버 src/core/sprints.js 와 같은 규칙이라 같은 표로 두 쪽을 봄),
// 몸통과 [저장], 빼기 확인 창과 끝난 한 줄, 서버가 줄을 짚은 거절의 글. 판의 몸통을 서버(changeConfig)에 그대로 넣어 받는지도 봄
const S1 = { id: 's1', name: '1주차', start: '2026-11-27', due: '2026-12-03' };
const S2 = { id: 's2', name: '2주차', start: '2026-12-04', due: '2026-12-10' };
const S3 = { id: 's3', name: '3주차', start: '2026-12-11', due: '2026-12-17' };
const SPRINTS = [S1, S2, S3];
const TODAY = '2026-12-06';
const RLO = String.fromCodePoint(0x202e);
const BASE = plainSprints(SPRINTS);
const draft = (list = SPRINTS) => sprintDraftOf(plainSprints(list));
const span = row => [row.start, row.due];
const kinds = rows => [...sprintIssues(rows)].map(([key, problem]) => [key, problem?.kind ?? null, problem?.other ?? null]);
const lineOf = (rows, key) => sprintIssueText(rows.find(row => row.key === key), sprintIssues(rows).get(key), rows);
// 새 스프린트(번호 없음)를 끼운 줄들: 판에서 더하고 적은 것과 같은 꼴
const rowsOf = list => list.map((s, i) => ({ key: s.id ?? `+${i}`, id: s.id ?? null, name: s.name, start: s.start, due: s.due, removed: false, typed: true }));

test('판의 줄: 설정의 차례 그대로(번호 · 이름 · 시작 · 끝만). 더하면 맨 아래에 가장 늦게 끝나는 스프린트 다음 날부터 같은 길이, 다 지났으면 오늘부터, 없으면 오늘부터 7일', () => {
  const rows = draft();
  assert.deepEqual(rows.map(row => [row.key, row.id, row.name, row.start, row.due, row.removed]), SPRINTS.map(s => [s.id, s.id, s.name, s.start, s.due, false]));
  assert.deepEqual(plainSprints([{ ...S2, goal: '로그인까지' }]), [S2], '줄 안의 모르는 칸은 견주지도 보내지도 않음');
  for (const value of [undefined, null, 's1', { s1: S1 }]) assert.deepEqual(plainSprints(value), [], JSON.stringify(value));
  const one = addSprint(rows, TODAY);
  assert.deepEqual(one.at(-1), { key: '+1', id: null, name: '', start: '2026-12-18', due: '2026-12-24', removed: false, typed: false });
  assert.deepEqual(span(addSprint(one, TODAY).at(-1)), ['2026-12-25', '2026-12-31'], '방금 더한 줄 다음');
  assert.equal(addSprint(one, TODAY).at(-1).key, '+2');
  assert.deepEqual(span(addSprint(draft([{ ...S1, start: '2026-12-01' }]), '2026-11-01').at(-1)), ['2026-12-04', '2026-12-06'], '3일짜리 다음은 3일');
  assert.deepEqual(span(addSprint(draft([S1]), '2026-12-20').at(-1)), ['2026-12-20', '2026-12-26'], '다 지났으면 오늘부터');
  assert.deepEqual(span(addSprint([], '2026-12-28').at(-1)), ['2026-12-28', '2027-01-03'], '스프린트가 없는 보드: 해를 넘김');
  // 뺄 스프린트와 날짜가 틀린 줄은 셈에 안 넣음. 더한 기간은 남는 스프린트와 안 겹침(이름만 빈 칸)
  assert.deepEqual(span(addSprint(removeSprint(draft(), 's3'), TODAY).at(-1)), ['2026-12-11', '2026-12-17']);
  assert.deepEqual(span(addSprint(setSprint(draft(), 's3', { due: '' }), TODAY).at(-1)), ['2026-12-11', '2026-12-17']);
  assert.deepEqual(kinds(one).at(-1), ['+1', 'blank', null]);
  // 빼기: 새 줄은 사라지고 있던 스프린트는 뺄 스프린트, 되살리기, 줄 하나 고치기
  const out = removeSprint(one, 's2');
  assert.deepEqual(out.map(row => [row.key, row.removed]), [['s1', false], ['s2', true], ['s3', false], ['+1', false]]);
  assert.deepEqual(removeSprint(out, '+1').map(row => row.key), ['s1', 's2', 's3']);
  assert.deepEqual(restoreSprint(out, 's2').map(row => row.removed), [false, false, false, false]);
  assert.deepEqual(setSprint(rows, 's2', { name: '둘째 주', typed: true })[1], { ...rows[1], name: '둘째 주', typed: true });
});

test('줄의 까닭: 같은 표를 화면과 서버(쓰는 길의 sprintProblem)에 넣으면 둘 다 받거나 둘 다 거절', () => {
  const fresh = (name, start, due) => ({ name, start, due });
  const table = [
    [SPRINTS, true],
    [[S1, { ...S2, name: '  ' }], false],
    [[S1, { ...S2, name: '열세 글자짜리 스프린트 이름' }], false],
    [[S1, { ...S2, name: '열두글자스프린트이름입니' }], true],
    [[S1, { ...S2, name: ' 2주차 ' }], true],
    [[S1, { ...S2, name: `2주${RLO}차` }], false],
    [[S1, { ...S2, name: '2주\n차' }], false],
    [[S1, { ...S2, name: '<b>"2주"</b>' }], true],
    [[S1, { ...S2, start: '' }], false],
    [[S1, { ...S2, due: '2026-02-30' }], false],
    [[S1, { ...S2, start: '1969-12-31' }], false],
    [[S1, { ...S2, due: '2201-01-01' }], false],
    [[S1, { ...S2, start: '2026-12-10', due: '2026-12-04' }], false],
    [[S1, { ...S2, start: '2026-12-03' }], false],
    [[S1, { ...S2, due: '2026-12-04' }], true],
    [[S1, S2, fresh('3주차', '2026-12-11', '2026-12-17')], true],
    [[S1, fresh('긴 기간', '2026-11-01', '2026-12-31')], false],
    [[fresh('하루', '2026-12-04', '2026-12-04'), fresh('하루 더', '2026-12-04', '2026-12-04')], false],
  ];
  for (const [list, ok] of table) {
    assert.equal(sprintProblem(list, SPRINTS) === null, ok, `서버 ${JSON.stringify(list)}`);
    assert.equal([...sprintIssues(rowsOf(list)).values()].every(problem => !problem), ok, `화면 ${JSON.stringify(list)}`);
  }
});

test('줄 아래 한 줄: 이름 → 날짜 → 차례 → 겹침 차례로 하나. 갓 더한 줄의 빈 이름은 글 없이 막고, 겹침은 두 줄 다 상대의 이름과 기간', () => {
  const added = addSprint(draft(), TODAY);
  assert.deepEqual([lineOf(added, '+1'), sprintsReady(added, BASE)], ['', false], '아직 안 적은 새 줄');
  assert.equal(lineOf(setSprint(added, '+1', { typed: true }), '+1'), '이름을 적어 주세요', '적었다 지움');
  assert.equal(lineOf(setSprint(draft(), 's2', { name: ' ' }), 's2'), '이름을 적어 주세요', '있던 스프린트의 이름을 지움');
  assert.equal(lineOf(setSprint(draft(), 's2', { name: '열세 글자짜리 스프린트 이름' }), 's2'), '12자 안으로 적어 주세요(지금 15자)');
  assert.equal(lineOf(setSprint(draft(), 's2', { name: `2${RLO}주차` }), 's2'), '안 보이는 글자는 빼고 적어 주세요');
  assert.equal(lineOf(setSprint(draft(), 's2', { start: '' }), 's2'), '시작 날과 끝 날을 골라 주세요');
  assert.equal(lineOf(setSprint(draft(), 's2', { start: '2026-12-11' }), 's2'), '시작 날이 끝 날보다 늦어요');
  // 이름과 날짜가 다 틀리면 이름 먼저, 새 줄의 빈 이름은 날짜의 까닭에 자리를 내줌. 까닭이 짚는 칸
  assert.deepEqual(kinds(setSprint(draft(), 's2', { name: '', start: '' }))[1], ['s2', 'empty', null]);
  assert.deepEqual(kinds(setSprint(added, '+1', { due: '2026-12-01' })).at(-1), ['+1', 'order', null]);
  assert.deepEqual(['blank', 'empty', 'unsafe', 'long', 'date', 'order', 'overlap'].map(kind => sprintField({ kind })), ['name', 'name', 'name', 'name', 'dates', 'dates', 'dates']);
  // 겹침: 맞닿은 날도 겹침, 두 줄 다 상대의 이름과 기간(받침에 맞춘 조사). 뺄 스프린트와는 안 견줌
  const touching = setSprint(setSprint(added, '+1', { name: '4주차', typed: true, start: '2026-12-17' }), 's3', { name: '마무리 주간' });
  assert.deepEqual(kinds(touching).slice(2), [['s3', 'overlap', '+1'], ['+1', 'overlap', 's3']]);
  assert.equal(lineOf(touching, 's3'), '기간이 4주차(12-17 ~ 12-24)와 겹쳐요');
  assert.equal(lineOf(touching, '+1'), '기간이 마무리 주간(12-11 ~ 12-17)과 겹쳐요');
  assert.equal(lineOf(setSprint(touching, '+1', { name: '' }), 's3'), '기간이 이름 없는 스프린트(12-17 ~ 12-24)와 겹쳐요');
  assert.deepEqual(kinds(removeSprint(touching, 's3')).map(([key, kind]) => [key, kind]), [['s1', null], ['s2', null], ['+1', null]]);
  // 이름의 꺾쇠 · 따옴표는 글 그대로(화면은 글로만 넣음). 끝 글자가 한글이 아니면 받침 없음으로 셈
  assert.equal(lineOf(setSprint(touching, 's3', { name: '<b>"끝"</b>' }), '+1'), '기간이 <b>"끝"</b>(12-11 ~ 12-17)와 겹쳐요');
  setLang('en');
  try {
    assert.equal(lineOf(touching, 's3'), 'Overlaps 4주차 (Dec 17 to Dec 24)');
    assert.equal(lineOf(setSprint(draft(), 's2', { start: '2026-12-11' }), 's2'), 'The start date is after the end date');
  } finally {
    setLang('ko');
  }
});

test('줄의 까닭은 스프린트 2,000개에서도 1초 안에. 겹침의 상대는 날짜가 맞는 남는 줄 가운데 판의 차례로 첫 줄', () => {
  // 날짜가 틀린 줄(차례가 거꾸로 · 빈 날짜)은 글자로 견주면 겹쳐 보여도 상대가 되지 않음
  const mixed = rowsOf([
    { name: '거꾸로', start: '2026-12-09', due: '2026-12-02' },
    { name: '날짜 빔', start: '2026-12-05', due: '' },
    { name: '긴 기간', start: '2026-12-01', due: '2026-12-10' },
    { name: '하루', start: '2026-12-05', due: '2026-12-05' },
    { name: '이틀', start: '2026-12-08', due: '2026-12-09' },
  ]);
  assert.deepEqual(kinds(mixed), [['+0', 'order', null], ['+1', 'date', null], ['+2', 'overlap', '+3'], ['+3', 'overlap', '+2'], ['+4', 'overlap', '+2']]);
  // 겹치지 않는 7일짜리 2,000개에서 맨 끝 줄만 첫 줄과 같은 기간
  const day = n => new Date(Date.UTC(2000, 0, 1 + n)).toISOString().slice(0, 10);
  const rows = draft(Array.from({ length: 2000 }, (_, i) => ({ id: `s${i + 1}`, name: `${i + 1}주차`, start: day(7 * i), due: day(7 * i + 6) })));
  const last = setSprint(rows, 's2000', { start: rows[0].start, due: rows[0].due });
  const started = performance.now();
  const issues = sprintIssues(last);
  const took = performance.now() - started;
  assert.ok(took < 1000, `${Math.round(took)}ms`);
  assert.equal(issues.size, 2000);
  assert.deepEqual([issues.get('s1'), issues.get('s2000')], [{ kind: 'overlap', other: 's2000' }, { kind: 'overlap', other: 's1' }]);
  assert.equal([...issues.values()].filter(Boolean).length, 2);
});

test('몸통과 [저장]: 남는 줄(판의 차례, 새 것은 번호 없이, 이름은 앞뒤 빈칸을 뺌). 판을 연 때와 다르고 까닭이 없을 때만', () => {
  const rows = draft();
  assert.equal(sprintsReady(rows, BASE), false, '그대로');
  assert.equal(sprintsReady(setSprint(rows, 's2', { name: ' 2주차 ' }), BASE), false, '앞뒤 빈칸만 다름');
  assert.equal(sprintsReady(draft([{ ...S1, name: ' 1주차 ' }]), plainSprints([{ ...S1, name: ' 1주차 ' }])), false, '손으로 고친 설정의 이름을 그대로 둠');
  const edited = setSprint(removeSprint(addSprint(rows, TODAY), 's1'), '+1', { name: ' 4주차 ', typed: true });
  assert.deepEqual(sprintsBody(edited), { sprints: [S2, S3, { name: '4주차', start: '2026-12-18', due: '2026-12-24' }] });
  assert.equal(sprintsReady(edited, BASE), true);
  assert.equal(sprintsReady(setSprint(edited, 's2', { due: '2026-12-11' }), BASE), false, '까닭이 있으면 막음');
  assert.equal(sprintsReady(removeSprint(rows, 's2'), BASE), true, '빼기만');
  assert.equal(sprintsReady(restoreSprint(removeSprint(rows, 's2'), 's2'), BASE), false, '빼고 되살림');
  // 스프린트가 없는 보드: 판은 새 줄 하나로 열리고, 이름을 적으면 저장
  const first = addSprint([], TODAY);
  assert.equal(sprintsReady(first, []), false);
  assert.deepEqual(sprintsBody(setSprint(first, '+1', { name: '1주차', typed: true })), { sprints: [{ name: '1주차', start: '2026-12-06', due: '2026-12-12' }] });
  assert.equal(sprintsReady(setSprint(first, '+1', { name: '1주차', typed: true }), []), true);
});

test('서버에 그대로: 판의 몸통과 base 를 받고, 미리 묻기의 돌아갈 카드로 확인 창(번호 · 보관한 카드 · 카드 없는 스프린트), 쓴 답으로 끝난 한 줄과 설정', async () => {
  const { state } = await sampleBoard({ sprints: false });
  const board = {
    ...state,
    config: { ...state.config, sprints: SPRINTS },
    tickets: {
      ...state.tickets,
      'T-12': { ...state.tickets['T-12'], sprint: 's1' },
      'T-13': { ...state.tickets['T-13'], sprint: 's1', archivedAt: '2026-12-02T10:00:00+09:00' },
      'T-11': { ...state.tickets['T-11'], sprint: 's2' },
      'T-9': { ...state.tickets['T-9'], sprint: 's3', archivedAt: '2026-12-02T10:00:00+09:00' },
    },
  };
  // 1주차(보이는 카드 하나 · 보관한 카드 하나) · 3주차(보관한 카드만)를 빼고 2주차 이름을 바꾸고 4주차를 더함
  const rows = setSprint(setSprint(removeSprint(removeSprint(addSprint(draft(), TODAY), 's1'), 's3'), '+1', { name: '4주차', typed: true }), 's2', { name: '둘째 주' });
  const body = { ...sprintsBody(rows), base: { sprints: BASE } };
  const dry = changeConfig(board, { ...body, dryRun: true }, ctx('me')).answer;
  assert.deepEqual(dry.cleared, [{ id: 'T-9', from: 's3', archived: true }, { id: 'T-12', from: 's1' }, { id: 'T-13', from: 's1', archived: true }]);
  assert.deepEqual(sprintsConfirm(dry, rows, BASE), {
    lines: ['1주차의 카드 1장(T-12)이 스프린트 없는 일로 돌아가요.', '보관한 카드 1장도 같이 돌아가요.', '3주차의 보관한 카드 1장이 스프린트 없는 일로 돌아가요.'],
    note: '스프린트를 다시 더해도 카드는 저절로 돌아오지 않아요.',
  });
  // 카드 없는 스프린트를 함께 빼면 빼기만 한 줄(판의 차례), 돌아갈 카드가 없으면 창 없이 씀
  const noCards = removeSprint(rows, 's2');
  assert.deepEqual(sprintsConfirm({ ...dry, cleared: dry.cleared.filter(item => item.from === 's1') }, noCards, BASE).lines.slice(2), ['2주차를 빼요.', '3주차를 빼요.']);
  assert.equal(sprintsConfirm(changeConfig(board, { sprints: sprintsBody(setSprint(draft(), 's2', { name: '둘째 주' })).sprints, dryRun: true }, ctx('me')).answer, draft(), BASE), null);
  // 쓰기: 새 스프린트는 쓴 적 없는 다음 번호, 답의 설정을 지금 설정에 얹음, 끝난 한 줄
  const written = changeConfig(board, body, ctx('me')).answer;
  assert.deepEqual(written.sprints, [{ ...S2, name: '둘째 주' }, { id: 's4', name: '4주차', start: '2026-12-18', due: '2026-12-24' }]);
  assert.deepEqual(mergeAnswer({ spec: 2, sprints: SPRINTS }, written).sprints, written.sprints);
  assert.equal(sprintsDone(written), '스프린트를 바꿨어요. 카드 3장이 스프린트 없는 일로 돌아갔어요.');
  assert.equal(sprintsDone({ ...written, cleared: [] }), '스프린트를 바꿨어요.');
  setLang('en');
  try {
    assert.deepEqual(sprintsConfirm(dry, rows, BASE).lines, [
      'The 1 card in 1주차 (T-12) moves to Not in a sprint.', 'So does 1 archived card.', 'The 1 archived card in 3주차 moves to Not in a sprint.',
    ]);
    assert.equal(sprintsDone(written), 'Changed the sprints. 3 cards moved to Not in a sprint.');
  } finally {
    setLang('ko');
  }
});

test('서버가 줄을 짚은 거절: 보낸 목록의 몇째 줄(남는 줄의 차례)에 그 줄의 글, 겹침은 상대 줄. 줄을 짚지 않은 거절 · 그사이 바뀜은 판 아래 한 줄', async () => {
  const { state } = await sampleBoard();
  const board = { ...state, config: { ...state.config, sprints: SPRINTS } };
  const refusalOf = body => {
    try {
      changeConfig(board, body, ctx('me'));
    } catch (error) {
      return error;
    }
    return assert.fail('서버가 거절해야 함');
  };
  // 겹침: 뺀 1주차는 몸통에 없어 남는 줄의 차례(2주차 0, 3주차 1, 새 줄 2)가 서버의 index · other
  const overlap = setSprint(removeSprint(addSprint(draft(), TODAY), 's1'), '+1', { name: '4주차', typed: true, start: '2026-12-15' });
  const error = refusalOf(sprintsBody(overlap));
  assert.deepEqual(error.details, { field: 'sprints', reason: 'sprint_overlap', index: 2, other: 1 });
  assert.deepEqual(sprintRefusal(error, overlap), { key: '+1', field: 'dates', text: '기간이 3주차(12-11 ~ 12-17)와 겹쳐요' });
  // 이름 · 날짜: 화면의 검사가 본 같은 칸의 글(갓 더한 줄의 빈 이름도 글로)
  const blank = addSprint(draft(), TODAY);
  assert.deepEqual(sprintRefusal(refusalOf(sprintsBody(blank)), blank), { key: '+1', field: 'name', text: '이름을 적어 주세요' });
  const order = setSprint(draft(), 's2', { start: '2026-12-11' });
  assert.deepEqual(sprintRefusal(refusalOf(sprintsBody(order)), order), { key: 's2', field: 'dates', text: '시작 날이 끝 날보다 늦어요' });
  // 화면의 검사가 그 칸에서 아무것도 못 보면 서버의 글
  const odd = Object.assign(new Error('서버 글'), { code: 'invalid_field', details: { field: 'sprints', reason: 'sprint_name', index: 0 } });
  assert.deepEqual(sprintRefusal(odd, draft()), { key: 's1', field: 'name', text: '서버 글' });
  // 줄을 짚지 않은 거절(꼴 · 없는 번호, 자리가 없는 index)과 그사이 바뀜(409)은 판 아래: 그사이 바뀜 글
  const changed = refusalOf({ sprints: sprintsBody(draft()).sprints.slice(1), base: { sprints: BASE.slice(1) } });
  assert.deepEqual([changed.code, changed.details], ['conflict', { reason: 'sprints_changed' }]);
  for (const refused of [changed, refusalOf({ sprints: [S1, { ...S2, id: 's9' }] }), { details: { field: 'sprints', reason: 'sprint_dates', index: 7 } }, null]) {
    assert.equal(sprintRefusal(refused, draft()), null, JSON.stringify(refused?.details));
  }
  assert.equal(configRefusal(changed), '그사이 스프린트가 바뀌었어요. 다시 불러와 고쳐 주세요');
  assert.equal(configRefusal(refusalOf({ sprints: [S1, { ...S2, id: 's9' }] })), '그사이 스프린트가 바뀌었어요. 다시 불러와 고쳐 주세요');
});

test('누가 · 언제 바꿈: 스프린트 묶음도 설정 답의 lastChange(sprints)로, AI 역할이 바꿨을 때만 한 줄', () => {
  const people = [{ id: 'me', name: '나', kind: 'human' }, { id: 'plan', name: '기획자', kind: 'ai' }];
  const now = new Date('2026-12-03T11:05:00+09:00');
  const lastChange = { sprints: { by: 'plan', at: '2026-12-03T10:50:00+09:00', seq: 4 } };
  assert.equal(changedByText(lastChanges({ lastChange }).sprints, people, now), '기획자가 바꿈 · 15분 전');
  assert.equal(changedByText(lastChanges({ lastChange: { sprints: { ...lastChange.sprints, by: 'me' } } }).sprints, people, now), '');
});
