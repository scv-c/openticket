import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changePeople } from '../src/core/people.js';
import { listRequests } from '../src/core/requests.js';
import { boardOf } from '../src/core/cards.js';
import { activeRole, kindOf } from '../web/model.js';
import {
  RESERVED_IDS, idProblem, nameProblem, nameCheck, unseenIssue, addProblem, revivedRole, sameInitialOf, layerOf, hostChoices, suggestHost,
  removeProblem, handoverOf, removeWhat, problemText, refusalText, fieldValue, harnessName,
} from '../web/roles.js';
import { nameIssue } from '../web/config.js';
import { t } from '../web/i18n.js';
import { ctx, sampleBoard } from './helpers.js';

// 보드 설정 쪽의 역할 다루기(web/roles.js): 화면의 미리 검사 · 맡을 수 있는 역할 · 빼기에서 넘어갈 것이 서버(src/core/people.js)의 셈과 같은지.
// 같은 표를 화면 함수와 서버의 changePeople 에 함께 넣어 봄(서버 규칙이 바뀌면 여기서 어긋남이 드러남)
const { state: sample } = await sampleBoard();
const ME = { id: 'me', name: '나', kind: 'human' };
// AI · 팀장 · 디자인(AI 가 대신 받음) · 법무 · 개발(팀장이 대신 받음) · 옛 역할(뺌, 법무가 넘겨받음)
const PEOPLE = [
  ME,
  { id: 'ai', name: 'AI', kind: 'ai', color: 'role-1' },
  { id: 'lead', name: '팀장', kind: 'ai', color: 'role-2' },
  { id: 'design', name: '디자인', kind: 'ai', color: 'role-3', host: 'ai' },
  { id: 'legal', name: '법무', kind: 'ai', color: 'role-4' },
  { id: 'dev', name: '개발', kind: 'ai', color: 'role-5', host: 'lead' },
  { id: 'old', name: '옛 역할', kind: 'ai', color: 'role-6', handover: 'legal' },
];
const ROLES = PEOPLE.filter((p) => p.kind === 'ai' && !p.handover).map((p) => p.id);
const board = (people = PEOPLE) => ({ ...sample, config: { ...sample.config, people }, listeners: [] });
// 서버가 받으면 null, 거절하면 그 까닭 이름
function serverReason(state, input) {
  try {
    changePeople(state, input, ctx('me'));
    return null;
  } catch (error) {
    return error.details?.reason ?? error.code;
  }
}

// [번호, 이름, 까닭]: 번호는 영어 소문자 2~16자 · 못 쓰는 낱말 · 빼지 않은 역할과 겹침, 이름은 빈 글이 아닌 한 줄 · 앞뒤 빈칸을 빼고 12자 안
const ADD_TABLE = [
  ['qa', '검수', null],
  ['ab', '두 글자 번호', null],
  ['abcdefghijklmnop', '열여섯 글자', null],
  ['abcdefghijklmnopq', '열일곱 글자', 'id_format'],
  ['d', '한 글자', 'id_format'],
  ['', '빈 번호', 'id_format'],
  ['Design', '대문자', 'id_format'],
  ['design2', '숫자', 'id_format'],
  ['web-dev', '빼기표', 'id_format'],
  ['a b', '빈칸', 'id_format'],
  ['디자인', '한글 번호', 'id_format'],
  ...RESERVED_IDS.map((id) => [id, '못 쓰는 낱말', 'id_reserved']),
  ['ai', 'AI 둘', 'id_taken'],
  ['design', '맡긴 역할과 겹침', 'id_taken'],
  ['old', '되살림', null],
  ['qa', '', 'name_format'],
  ['qa', '   ', 'name_format'],
  ['qa', '두\n줄', 'name_format'],
  ['qa', ' 검수 ', null],
  ['qa', '열두글자역할이름입니다요', null],
  ['qa', '가나다라마바사아자차카타 ', null],
  ['qa', '열세글자가넘는역할이름입니다', 'name_format'],
  // 그림 글자를 이어 붙이는 글자(ZWJ)도 못 넣는 글자(칸 · 단계 이름과 같은 셈). 그림 글자에 붙는 모양 고르개(U+FE0F)는 받음
  ['qa', '\u{1F469}\u{200D}\u{1F4BB} 검수', 'name_format'],
  ['qa', '검수 \u2705\uFE0F', null],
  ['Design', '', 'id_format'],
];

test('더하기 미리 검사: 같은 표를 화면과 서버에 넣으면 같은 까닭(번호가 먼저, 뺀 역할의 번호는 되살림)', () => {
  const state = board();
  for (const [id, name, reason] of ADD_TABLE) {
    assert.equal(serverReason(state, { action: 'add', id, name }), reason, `서버 ${JSON.stringify([id, name])}`);
    assert.equal(addProblem({ id, name, people: PEOPLE }), reason, `화면 ${JSON.stringify([id, name])}`);
  }
  assert.deepEqual([idProblem('old', PEOPLE), revivedRole('old', PEOPLE)?.name, revivedRole('legal', PEOPLE), revivedRole('qa', PEOPLE)], [null, '옛 역할', null, null]);
  // 이름 바꾸기도 같은 이름 규칙
  for (const [, name, reason] of ADD_TABLE.filter(([id]) => id === 'qa')) {
    assert.equal(serverReason(state, { action: 'rename', id: 'legal', name }), reason, `서버 ${JSON.stringify(name)}`);
    assert.equal(nameProblem(name), reason, `화면 ${JSON.stringify(name)}`);
  }
});

// 역할 이름 칸의 화면 검사(nameCheck): 서버는 받는 이름이어도 칸 · 단계 이름과 같은 셈으로 안 보이는 · 방향 · 조절 글자를 막음
test('역할 이름의 안 보이는 글자: 거르고 남는 글이 없으면 빈 이름(글 없이 막음), 섞여 있으면 칸 · 단계 이름과 같은 글로 막음', () => {
  // 안 보이는 글자만: 폭 없는 빈칸, 낱말 잇기, 한글 채움 글자, 빈칸뿐
  const empties = ['', '   ', '\u200B', '\u2060 \u200B', ' \u3164 ', '\uFEFF'];
  for (const name of empties) assert.equal(nameCheck(name), 'name_empty', JSON.stringify(name));
  // 섞임: 폭 없는 빈칸, 오른쪽에서 왼쪽으로 바꾸기, 방향 표시, 조절 글자, 낱말 잇기, 줄 나눔, 그림 글자를 잇는 글자(ZWJ)
  const mixed = ['검\u200B수', '\u202E수검', '검수\u200F', '검수\u0007', '검\u2060수', '검\u2028수', '두\n줄', '\u{1F469}\u{200D}\u{1F4BB} 검수'];
  for (const name of mixed) assert.equal(nameCheck(name), 'name_unsafe', JSON.stringify(name));
  // 서버와 같은 규칙(nameProblem)과 서버도 그 이름들을 name_format 으로 막음: 화면이 먼저 제 글로 막고, 둘이 받는 이름이 갈리지 않음
  for (const name of [...empties, ...mixed]) {
    assert.deepEqual([nameProblem(name), serverReason(board(), { action: 'add', id: 'qa', name })], ['name_format', 'name_format'], JSON.stringify(name));
  }
  // 그 밖은 서버와 같은 규칙: 그림 글자에 붙는 모양 고르개(U+FE0F)는 받음, 12자를 넘으면 name_format
  assert.deepEqual([nameCheck('검수'), nameCheck(' 검수 '), nameCheck('검수 ✅\uFE0F'), nameCheck('열세글자가넘는역할이름입니다')], [null, null, null, 'name_format']);
  assert.equal(problemText('name_unsafe'), '안 보이는 글자는 빼고 적어 주세요');
  assert.equal(problemText('name_empty'), '', '빈 이름은 글 없이 막음');
  // 칸 · 단계 이름과 같은 셈(config.js 의 nameIssue 가 같은 함수를 씀)
  for (const name of ['\u200B', '검\u200B수', '검수']) assert.equal(unseenIssue(name), nameIssue(name), JSON.stringify(name));
});

// 역할 정의: [보낼 값, 까닭]. 맨 앞의 @agent- 나, / 나 @ 하나와 앞뒤 빈칸은 떼고 받음, 경로 · 점 · 빈칸 · 대문자 · 64자 넘음은 거절
const HARNESS_TABLE = [
  ['researcher-agent', null],
  ['/researcher-agent', null],
  ['@team-designer', null],
  ['  /researcher-agent  ', null],
  ['@agent-researcher-agent', null],
  [' @agent-team-qa ', null],
  ['@agent-', 'harness_format'],
  ['@agent-Upper', 'harness_format'],
  ['@agent-/x', 'harness_format'],
  ['plugin:skill-name', null],
  ['a1-b2', null],
  ['x'.repeat(64), null],
  ['x'.repeat(65), 'harness_format'],
  ['Researcher', 'harness_format'],
  ['.claude/agents/x.md', 'harness_format'],
  ['../x', 'harness_format'],
  ['~x', 'harness_format'],
  ['x.md', 'harness_format'],
  ['a b', 'harness_format'],
  ['a--b', 'harness_format'],
  ['-a', 'harness_format'],
  ['a:b:c', 'harness_format'],
  ['a:', 'harness_format'],
  ['//x', 'harness_format'],
  ['/@x', 'harness_format'],
  ['디자인', 'harness_format'],
  ['', 'harness_format'],
  ['   ', 'harness_format'],
];
// 하는 일: [보낼 값, 까닭]. 앞뒤 빈칸을 뺀 한 줄 1~60자, 줄바꿈 · 조절 · 안 보이는 · 방향을 바꾸는 글자 · 한글 채움 글자는 거절
const ABOUT_TABLE = [
  ['화면 디자인과 문구', null],
  ['  앞뒤 빈칸  ', null],
  ['가'.repeat(60), null],
  ['가'.repeat(61), 'about_format'],
  ['두\n줄', 'about_format'],
  ['탭\t글', 'about_format'],
  ['안 보이는\u{200B}글', 'about_format'],
  ['\u{202E}거꾸로', 'about_format'],
  ['\u{3164}', 'about_format'],
  ['\u{1F469}\u{200D}\u{1F4BB} 개발', 'about_format'],
  // 홀로 안 보이는 글자: 결합 글자 이음표, 크메르 둘, 점자 빈칸, 모양 고르개(U+FE0F 를 뺀 것, 보충 판의 처음과 끝). 그림 글자에 붙는 U+FE0F 는 받음
  ['결합\u{034F}이음', 'about_format'],
  ['\u{17B4}크메르', 'about_format'],
  ['\u{17B5}', 'about_format'],
  ['점자\u{2800}빈칸', 'about_format'],
  ['고르개\u{FE00}', 'about_format'],
  ['고르개\u{FE0E}', 'about_format'],
  ['보충\u{E0100}', 'about_format'],
  ['보충\u{E01EF}', 'about_format'],
  ['\u{2764}\u{FE0F} 디자인', null],
  ['', 'about_format'],
  ['   ', 'about_format'],
];

test('역할 정의 · 하는 일 미리 검사: 같은 표를 화면과 서버(더하기 · 고치기)에 넣으면 같은 까닭, 받아 둔 값도 같음', () => {
  const state = board();
  for (const [harness, reason] of HARNESS_TABLE) {
    assert.equal(serverReason(state, { action: 'add', id: 'qa', name: '검수', harness }), reason, `서버 더하기 ${JSON.stringify(harness)}`);
    assert.equal(serverReason(state, { action: 'harness', id: 'legal', harness }), reason, `서버 고치기 ${JSON.stringify(harness)}`);
    assert.equal(addProblem({ id: 'qa', name: '검수', harness, people: PEOPLE }), reason, `화면 ${JSON.stringify(harness)}`);
    if (!reason) assert.equal(changePeople(state, { action: 'harness', id: 'legal', harness }, ctx('me')).answer.person.harness, harnessName(harness), `받아 둔 이름 ${JSON.stringify(harness)}`);
  }
  for (const [about, reason] of ABOUT_TABLE) {
    assert.equal(serverReason(state, { action: 'add', id: 'qa', name: '검수', about }), reason, `서버 더하기 ${JSON.stringify(about)}`);
    assert.equal(serverReason(state, { action: 'about', id: 'legal', about }), reason, `서버 고치기 ${JSON.stringify(about)}`);
    assert.equal(addProblem({ id: 'qa', name: '검수', about, people: PEOPLE }), reason, `화면 ${JSON.stringify(about)}`);
    if (!reason) assert.equal(changePeople(state, { action: 'about', id: 'legal', about }, ctx('me')).answer.person.about, about.trim(), `받아 둔 글 ${JSON.stringify(about)}`);
  }
  // 차례: 번호 · 이름 · 역할 정의 · 하는 일
  for (const [input, reason] of [[{ harness: 'X', about: '\n' }, 'harness_format'], [{ name: '', harness: 'X' }, 'name_format'], [{ harness: 'x', about: '\n' }, 'about_format']]) {
    const body = { id: 'qa', name: '검수', ...input };
    assert.equal(serverReason(state, { action: 'add', ...body }), reason);
    assert.equal(addProblem({ ...body, people: PEOPLE }), reason);
  }
  // 칸이 빈칸뿐이면 화면은 없는 값(null)으로 봄: 더하기에서는 안 보내고, 고치기에서는 null 로 지움
  assert.deepEqual([fieldValue(''), fieldValue('   '), fieldValue(' x '), harnessName(null)], [null, null, ' x ', null]);
  assert.equal(addProblem({ id: 'qa', name: '검수', harness: null, about: null, people: PEOPLE }), null);
  const added = changePeople(state, { action: 'add', id: 'qa', name: '검수', harness: '/researcher-agent', about: ' 화면 디자인과 문구 ' }, ctx('me'));
  assert.deepEqual([added.answer.person.harness, added.answer.person.about], ['researcher-agent', '화면 디자인과 문구']);
  const cleared = changePeople({ ...state, config: added.config }, { action: 'harness', id: 'qa', harness: null }, ctx('me'));
  assert.deepEqual(['harness' in cleared.answer.person, cleared.answer.person.about], [false, '화면 디자인과 문구']);
});

test('이름 첫 글자가 같은 역할: 서버가 더한 답에 싣는 것과 같음', () => {
  const added = changePeople(board(), { action: 'add', id: 'qa', name: '디자이너' }, ctx('me'));
  assert.deepEqual(added.answer.sameInitial, ['design']);
  assert.deepEqual(sameInitialOf({ role: 'qa', people: added.config.people }), ['design']);
  assert.deepEqual(sameInitialOf({ role: 'legal', people: PEOPLE }), []);
});

test('숙련도 층: 살아 있는 AI 역할이 하나면 1, 둘 이상이면 2(뺀 역할은 셈하지 않음)', () => {
  assert.equal(layerOf([ME, { id: 'ai', name: 'AI', kind: 'ai' }]), 1);
  assert.equal(layerOf([ME, { id: 'ai', name: 'AI', kind: 'ai' }, { id: 'old', name: '옛', kind: 'ai', handover: 'ai' }]), 1);
  assert.equal(layerOf(PEOPLE), 2);
});

test('어떻게 받나의 맡을 수 있는 역할: 서버가 받는 맡기기와 같음(자기 · 뺀 역할 · 맡겨진 역할은 빠지고, 대신 받고 있는 역할은 맡길 수 없음)', () => {
  const state = board();
  const all = PEOPLE.filter((p) => p.kind === 'ai').map((p) => p.id);
  for (const role of ROLES) {
    const accepted = all.filter((host) => serverReason(state, { action: 'host', id: role, host }) === null);
    assert.deepEqual(hostChoices({ role, people: PEOPLE }).choices, accepted, role);
    assert.equal(serverReason(state, { action: 'host', id: role, host: null }), null, `${role}: 풀기(자기 대화)는 늘 됨`);
  }
  assert.deepEqual(hostChoices({ role: 'legal', people: PEOPLE }), { choices: ['ai', 'lead'], hosted: [] });
  assert.deepEqual(hostChoices({ role: 'ai', people: PEOPLE }), { choices: [], hosted: ['design'] });
  assert.equal(serverReason(state, { action: 'host', id: 'ai', host: 'lead' }), 'hosting');
  // 다음 걸음의 대신 받기: 깨어 있는 첫 역할, 없으면 맨 앞 역할(그 대화가 열리면 받음). 맡겨진 역할의 대화는 못 맡음
  const listen = (as, state = 'listening') => ({ session: `S-${as}`, as, state, since: '2026-12-03T09:00:00+09:00' });
  assert.deepEqual(suggestHost({ role: 'legal', people: PEOPLE, listeners: [listen('lead')] }), { host: 'lead', awake: true });
  assert.deepEqual(suggestHost({ role: 'legal', people: PEOPLE, listeners: [listen('lead', 'resting')] }), { host: 'ai', awake: false });
  assert.deepEqual(suggestHost({ role: 'legal', people: PEOPLE, listeners: [listen('design')] }), { host: 'ai', awake: false });
  assert.equal(suggestHost({ role: 'ai', people: PEOPLE, listeners: [listen('lead')] }), null);
});

test('빼기를 막는 까닭: 서버와 같음(마지막 AI 역할, 다른 역할을 대신 받고 있음)', () => {
  const state = board();
  for (const role of ROLES) {
    const to = handoverOf({ board: { people: PEOPLE }, role }).targets[0];
    assert.equal(serverReason(state, { action: 'remove', id: role, to }), removeProblem({ role, people: PEOPLE }), role);
  }
  assert.deepEqual(ROLES.map((role) => removeProblem({ role, people: PEOPLE })), ['hosting', 'hosting', null, null, null]);
  const lone = [ME, { id: 'ai', name: 'AI', kind: 'ai' }];
  assert.equal(removeProblem({ role: 'ai', people: lone }), 'last_ai');
  assert.equal(serverReason(board(lone), { action: 'remove', id: 'ai', to: 'me' }), 'last_ai');
});

test('빼기에서 넘어갈 것: 끝나지 않은 그 역할의 티켓(넘겨받았던 뺀 역할의 것도) · 그 역할 앞의 열린 물음. 뺀 뒤 넘겨받은 역할의 것이 되는 티켓과 같음', () => {
  // 시연 보드: 법무(legal)는 T-14(할 일). 옛 역할(old, 뺌 → 법무)이 T-20, 법무가 epic T-23(진행 중) · 끝난 T-21 · 보관한 T-22
  const T14 = sample.tickets['T-14'];
  const people = [...sample.config.people, { id: 'old', name: '옛 역할', kind: 'ai', handover: 'legal' }];
  const tickets = {
    ...sample.tickets,
    'T-20': { ...T14, id: 'T-20', owner: 'old' },
    'T-21': { ...T14, id: 'T-21', status: 'done' },
    'T-22': { ...T14, id: 'T-22', archivedAt: '2026-12-03T09:00:00+09:00' },
    'T-23': { ...T14, id: 'T-23', level: 'epic', status: 'doing', parent: 'M-1' },
  };
  const at = '2026-12-03T10:00:00+09:00';
  const comments = {
    ...sample.comments,
    'T-14': [...(sample.comments['T-14'] ?? []),
      { n: 2, by: 'me', at, text: '동의 문구 봐 주세요', intent: 'ask', to: ['legal'] },
      { n: 3, by: 'me', at, text: '참고만', intent: 'note', to: ['legal'] }],
    'T-20': [{ n: 1, by: 'me', at, text: '옛 역할에게 물음', intent: 'ask', to: ['old'] }],
  };
  const state = { ...sample, config: { ...sample.config, people }, tickets, comments, listeners: [{ session: 'S1', as: 'legal', state: 'listening', since: at }] };
  const answer = boardOf(state, 'me', at);
  const requests = listRequests(state).filter((r) => r.to.includes('legal') && r.state === 'waiting');
  const info = handoverOf({ board: answer, role: 'legal', requests });
  assert.deepEqual(info, { cards: ['T-14', 'T-20', 'T-23'], asks: 2, listening: true, targets: ['plan', 'web', 'server'] });
  // 서버의 빼기: 담당을 옮기는 것은 법무가 직접 맡은 끝나지 않은 티켓(모든 단계), 옛 역할의 것은 넘김을 따라 감
  const removed = changePeople(state, { action: 'remove', id: 'legal', to: 'plan' }, ctx('me'));
  assert.deepEqual(removed.answer.moved, ['T-14', 'T-23']);
  const after = { ...tickets, ...Object.fromEntries(removed.tickets.map((t) => [t.id, t])) };
  const wentToPlan = Object.values(tickets)
    .filter((t) => !t.archivedAt && t.owner && kindOf(state.config, t.status) !== 'done')
    .filter((t) => activeRole(people, t.owner) !== 'plan' && activeRole(removed.config.people, after[t.id].owner) === 'plan')
    .map((t) => t.id).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  assert.deepEqual(wentToPlan, info.cards);
  // 넘어갈 것이 없는 역할
  assert.deepEqual(handoverOf({ board: answer, role: 'server', requests: [] }), { cards: ['T-15'], asks: 0, listening: false, targets: ['plan', 'web', 'legal'] });
  assert.deepEqual(handoverOf({ board: answer, role: 'web', requests: [] }).cards, ['T-13']);
});

test('확인 창 · 다음 걸음 · 끝난 일의 글: 이름의 받침에 맞춘 조사, 넘어갈 것이 있을 때와 없을 때', () => {
  assert.equal(t('settings.remove.title', { name: '법무' }), '법무를 뺄까요?');
  assert.equal(removeWhat({ name: '법무', cards: ['T-14', 'T-21'], asks: 1 }), '법무가 맡은 열린 카드 2장(T-14, T-21)과 법무 앞 물음 1건이 넘어가요. 넘겨받을 역할을 골라 주세요.');
  assert.equal(removeWhat({ name: '디자인', cards: ['T-3'], asks: 0 }), '디자인이 맡은 열린 카드 1장(T-3)이 넘어가요. 넘겨받을 역할을 골라 주세요.');
  assert.equal(removeWhat({ name: '법무', cards: [], asks: 2 }), '법무 앞 물음 2건이 넘어가요. 넘겨받을 역할을 골라 주세요.');
  assert.equal(removeWhat({ name: '법무', cards: [], asks: 0 }), '넘어갈 카드와 물음은 없어요. 지난 기록을 이을 역할을 하나 골라 주세요.');
  assert.match(removeWhat({ name: '법무', cards: ['T-1', 'T-2', 'T-3', 'T-4', 'T-5', 'T-6', 'T-7'] }), /카드 7장\(T-1, T-2, T-3, T-4, T-5, T-6 …\)이 넘어가요/);
  assert.equal(t('settings.remove.stops', { name: '법무' }), '법무로 듣던 대화는 듣기를 멈춰요.');
  assert.equal(t('settings.remove.keeps', { name: '법무' }), '지난 댓글과 기록에는 법무의 이름과 색이 남아요. 같은 번호로 다시 더하면 되살아나요.');
  assert.equal(t('settings.removed.cards', { name: '법무', n: 2, to: '기획자' }), '법무를 뺐어요. 카드 2장이 기획자에게 넘어갔어요.');
  assert.equal(t('settings.removed', { name: '디자인' }), '디자인을 뺐어요.');
  assert.equal(t('settings.added', { name: '디자인', id: 'design' }), '디자인(design)을 더했어요.');
  assert.equal(t('settings.added', { name: '디자이너', id: 'design' }), '디자이너(design)를 더했어요.');
  assert.equal(t('settings.next.need', { name: '디자인' }), '디자인이 일을 받으려면 들을 대화가 있어야 해요. 둘 중 하나를 골라요.');
  assert.equal(t('settings.sameInitial', { initial: '디', names: '디자이너' }), "이름 첫 글자 '디'가 디자이너와 같아 동그라미 표시로는 둘이 안 갈라져요.");
  assert.equal(t('settings.sameInitial', { initial: '디', names: ['디자이너', '디자인'].join(t('word.listSep')) }), "이름 첫 글자 '디'가 디자이너, 디자인과 같아 동그라미 표시로는 둘이 안 갈라져요.");
  assert.equal(t('settings.host.button', { name: 'AI' }), 'AI 대화가 대신 받기');
  assert.equal(t('settings.how.ask', { name: '디자인' }), '디자인 앞의 글을 어느 대화가 받을까요?');
  assert.equal(t('settings.host.done', { host: 'AI', name: '디자인' }), 'AI 대화가 디자인 앞의 글을 대신 받아요.');
  assert.equal(t('settings.self.done', { name: '디자인' }), '디자인은 자기 대화로 받아요.');
  assert.equal(t('settings.revive', { name: '옛 역할' }), '예전에 뺀 옛 역할을 되살려요. 지난 댓글과 기록이 이어져요');
});

test('까닭 이름의 화면 글: 서버가 실을 수 있는 까닭 모두에 명령 꼴이 없는 화면의 말, 까닭 이름이 없으면 서버의 글', () => {
  assert.equal(problemText('id_format'), "영어 소문자 2~16자로 적어 주세요. 숫자와 빈칸, '-'는 못 써요");
  assert.equal(problemText('id_reserved', { id: 'all' }), "'all'는 Open ticket이 쓰는 낱말이라 못 써요");
  assert.equal(problemText('id_taken', { id: 'ai' }), '이미 있는 번호예요: ai');
  assert.equal(problemText('name_format', { count: 14 }), '12자 안으로 적어 주세요(지금 14자)');
  assert.equal(problemText('last_ai'), '마지막 AI 역할이라 뺄 수 없어요');
  assert.equal(problemText('hosting', { name: '디자인', hosted: ['개발'], action: 'host' }), '디자인은 개발을 대신 받고 있어 맡길 수 없어요');
  assert.equal(problemText('hosting', { name: '디자인', hosted: ['개발'], action: 'remove' }), '디자인이 대신 받던 개발부터 다른 대화로 옮겨 주세요');
  assert.equal(problemText('harness_format', { harness: '.claude/agents/x.md' }), "이름만 적어 주세요. 영어 소문자, 숫자, '-'만 쓰고 경로와 점은 못 써요");
  assert.equal(problemText('harness_format', { harness: `/${'x'.repeat(70)}` }), '64자 안으로 적어 주세요(지금 70자)');
  assert.equal(problemText('about_format', { about: '가'.repeat(72) }), '60자 안으로 적어 주세요(지금 72자)');
  assert.equal(problemText('about_format', { about: '안 보이는\u{200B}글' }), '안 보이는 글자는 빼고 적어 주세요');
  const values = { id: 'qa', name: '검수', count: 3, hosted: ['개발'], harness: 'X', about: '\n' };
  for (const reason of ['id_format', 'id_reserved', 'id_taken', 'name_format', 'id_unknown', 'id_removed', 'host_invalid', 'hosting', 'last_ai', 'handover_missing', 'handover_invalid', 'people_invalid', 'harness_format', 'about_format']) {
    assert.ok(problemText(reason, values), reason);
    assert.doesNotMatch(problemText(reason, values), /--|people (add|host|rename|remove)/, reason);
  }
  // 서버의 실제 거절: 글(message)에는 명령 꼴("--to", "people host")이 섞이지만 화면은 까닭 이름으로 제 글을 고름
  const refusal = (state, input) => {
    try {
      changePeople(state, input, ctx('me'));
    } catch (error) {
      return error;
    }
    return assert.fail('거절되어야 함');
  };
  const hosting = refusal(board(), { action: 'remove', id: 'ai', to: 'legal' });
  assert.match(hosting.message, /people host/);
  assert.equal(refusalText(hosting, { name: 'AI', hosted: ['디자인'], action: 'remove' }), 'AI가 대신 받던 디자인부터 다른 대화로 옮겨 주세요');
  const missing = refusal(board(), { action: 'remove', id: 'legal' });
  assert.match(missing.message, /--to/);
  assert.equal(refusalText(missing), '넘겨받을 역할을 골라 주세요');
  const path = refusal(board(), { action: 'harness', id: 'legal', harness: '.claude/agents/x.md' });
  assert.match(path.message, /^역할 정의는 이름만 적어 주세요/);
  assert.equal(refusalText(path, { harness: '.claude/agents/x.md' }), "이름만 적어 주세요. 영어 소문자, 숫자, '-'만 쓰고 경로와 점은 못 써요");
  assert.equal(refusalText(refusal(board(), { action: 'about', id: 'legal', about: '가'.repeat(72) }), { about: '가'.repeat(72) }), '60자 안으로 적어 주세요(지금 72자)');
  assert.equal(refusalText(refusal(board(), { action: 'about', id: 'nobody', about: '글' })), '그사이 역할이 바뀌었어요. 지금 목록을 보고 다시 해 주세요');
  assert.equal(refusalText(refusal(board(), { action: 'rename', id: 'nobody', name: '누구' })), '그사이 역할이 바뀌었어요. 지금 목록을 보고 다시 해 주세요');
  assert.equal(refusalText({ code: 'offline', message: '서버에 닿지 않아요' }), '서버와 이어지지 않아 지금은 바꿀 수 없어요.');
  assert.equal(refusalText({ code: 'locked', message: '다른 곳이 보드에 쓰는 중' }), '다른 곳이 보드에 쓰는 중');
  // 모르는 까닭은 물려받는 이름(__proto__ · constructor 등)이어도 모르는 까닭: 서버의 글
  for (const reason of ['__proto__', 'constructor', 'toString']) {
    assert.equal(problemText(reason), '', reason);
    assert.equal(refusalText({ code: 'bad_request', message: '서버의 글', details: { reason } }), '서버의 글', reason);
  }
});
