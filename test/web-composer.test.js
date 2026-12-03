import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aimPlan, commentBody, routeText } from '../web/model.js';
import { addComment } from '../src/core/tickets.js';
import { listRequests } from '../src/core/requests.js';
import { makeEvent } from '../src/core/events.js';
import { boardOf } from '../src/core/cards.js';
import { ctx, sampleBoard } from './helpers.js';

// 댓글 칸의 보낼 곳(web/model.js 의 aimPlan · commentBody · routeText): 내게 온 물음이 열려 있으면 받는 사람은 물은 쪽이고
// 'OO에게 답'이 먼저. 고르기는 라디오라 고를 것 목록과 골라진 것을 셈. 그 아래 한 줄은 이 글이 지금 닿는 곳(서버의 받는 차례 그대로)
const NAMES = { me: '나', lead: '팀장', plan: '기획자', web: '웹 개발자', legal: '법무', design: '디자이너', old: '옛 역할' };
const person = (id) => ({ id, name: NAMES[id] ?? id });
const legal = person('legal');
const question = (n, by, ask) => ({ n, by, ask });

test('물음이 없으면 담당 AI 에게 묻기가 먼저, 알림만은 담당에게. 담당도 물음도 없으면 고를 것 없이 알림', () => {
  const plan = aimPlan({ owner: legal, person });
  assert.deepEqual([plan.options, plan.aim, plan.recipient], [[['ask', '법무에게 묻기'], ['note', '알림만']], 'ask', 'legal']);
  assert.deepEqual(commentBody(plan, '초안 언제 돼요?'), { text: '초안 언제 돼요?', intent: 'ask', to: ['legal'] });
  assert.deepEqual(commentBody(aimPlan({ owner: legal, choice: 'note', person }), '참고'), { text: '참고', intent: 'note', to: ['legal'] });
  const alone = aimPlan({ owner: null, person });
  assert.deepEqual([alone.options, alone.aim, commentBody(alone, '메모')], [[['note', '알림만']], 'note', { text: '메모', intent: 'note', to: [] }]);
});

test('내게 온 물음이 열려 있으면 물은 쪽에게 답이 먼저이고, 묻기 · 알림만도 받는 사람이 물은 쪽(담당이 아니어도)', () => {
  const asked = [question(3, 'lead', '이름 후보 셋 가운데 고르셨나요?')];
  const plan = aimPlan({ owner: legal, questions: asked, person });
  assert.deepEqual([plan.options.map(([, label]) => label), plan.aim, plan.recipient], [['팀장에게 답', '팀장에게 묻기', '알림만'], 'reply', 'lead']);
  assert.deepEqual(commentBody(plan, 'B 로 할게요'), { text: 'B 로 할게요', intent: 'note', to: ['lead'], replyTo: 3 });
  assert.deepEqual(commentBody(aimPlan({ owner: legal, questions: asked, choice: 'ask', person }), '그 전에 하나만요'), { text: '그 전에 하나만요', intent: 'ask', to: ['lead'] });
  assert.deepEqual(commentBody(aimPlan({ owner: legal, questions: asked, choice: 'note', person }), '봤어요'), { text: '봤어요', intent: 'note', to: ['lead'] });
  // 물음이 둘이면 가장 최근 것, '답하기'로 고른 물음이 있으면 그것. 없어진 고르기는 기본으로
  const two = [question(1, 'plan', '첫 물음'), question(4, 'plan', '둘째 물음')];
  assert.equal(aimPlan({ owner: null, questions: two, person }).question.n, 4);
  assert.equal(aimPlan({ owner: null, questions: two, target: 1, person }).question.n, 1);
  assert.equal(aimPlan({ owner: null, questions: [], choice: 'reply', person }).aim, 'note');
});

test('서버의 셈 그대로: 화면이 고른 받는 사람으로 보내면 담당이 아닌 쪽의 물음도 풀림', async () => {
  const { state } = await sampleBoard();
  // T-14 의 담당은 법무. 기획자가 그 티켓에서 내게 물음
  const asked = addComment(state, 'T-14', { text: '동의 문구에 이름을 넣을까요?', intent: 'ask', to: ['me'] }, ctx('plan'));
  const withAsk = { ...state, comments: { ...state.comments, 'T-14': [...state.comments['T-14'], asked.comment] } };
  const open = () => listRequests(withAsk).filter((r) => r.id === `T-14:c${asked.comment.n}`)[0].state;
  assert.equal(open(), 'waiting');
  const questions = [question(asked.comment.n, 'plan', asked.comment.text)];
  for (const choice of ['reply', 'ask', 'note']) {
    const body = commentBody(aimPlan({ owner: legal, questions, choice, person }), '넣어 주세요');
    const sent = addComment(withAsk, 'T-14', body, ctx('me'));
    const after = { ...withAsk, comments: { ...withAsk.comments, 'T-14': [...withAsk.comments['T-14'], sent.comment] } };
    assert.equal(listRequests(after).find((r) => r.id === `T-14:c${asked.comment.n}`).state, 'done', `${choice} 로 보내도 풀림`);
  }
  // 예전 화면처럼 담당(법무)에게 보내면 기획자의 물음은 그대로 남음
  const old = addComment(withAsk, 'T-14', { text: '넣어 주세요', intent: 'ask', to: ['legal'] }, ctx('me'));
  const stale = { ...withAsk, comments: { ...withAsk.comments, 'T-14': [...withAsk.comments['T-14'], old.comment] } };
  assert.equal(listRequests(stale).find((r) => r.id === `T-14:c${asked.comment.n}`).state, 'waiting');
});

test('뺀 역할은 받는 사람에서 빠지고 넘겨받은 역할로(그 역할이 물었어도, 담당이어도). 넘겨받은 역할에게 단 답도 그 물음을 풂', async () => {
  const people = [{ id: 'me', kind: 'human' }, { id: 'legal', kind: 'ai' }, { id: 'old', kind: 'ai', handover: 'legal' }];
  const asked = [question(2, 'old', '이 문구 괜찮나요?')];
  const plan = aimPlan({ owner: person('old'), questions: asked, people, person });
  assert.deepEqual([plan.recipient, plan.options.map(([, label]) => label)], ['legal', ['법무에게 답', '법무에게 묻기', '알림만']]);
  assert.deepEqual(commentBody(plan, '괜찮아요'), { text: '괜찮아요', intent: 'note', to: ['legal'], replyTo: 2 });
  assert.equal(aimPlan({ owner: person('old'), people, person }).recipient, 'legal');
  // 서버: 뺀 역할(old)이 내게 물은 것을, 화면이 넘겨받은 역할(법무)에게 단 답으로 풂
  const { state } = await sampleBoard();
  const board = { ...state, config: { ...state.config, people: [...state.config.people, { id: 'old', name: '옛 역할', kind: 'ai', handover: 'legal' }] } };
  const ask = addComment(board, 'T-14', { text: '이 문구 괜찮나요?', intent: 'ask', to: ['me'] }, ctx('old'));
  const withAsk = { ...board, comments: { ...board.comments, 'T-14': [...board.comments['T-14'], ask.comment] } };
  const reply = addComment(withAsk, 'T-14', commentBody(aimPlan({ owner: legal, questions: [question(ask.comment.n, 'old', '')], people: board.config.people, person }), '괜찮아요'), ctx('me'));
  const after = { ...withAsk, comments: { ...withAsk.comments, 'T-14': [...withAsk.comments['T-14'], reply.comment] } };
  assert.equal(listRequests(after).find((r) => r.id === `T-14:c${ask.comment.n}`).state, 'done');
});

// 닿는 곳 한 줄. design 은 팀장 대화에 맡긴 역할, old 는 법무에게 넘긴 뺀 역할
const PEOPLE = [
  { id: 'me', name: '나', kind: 'human' },
  { id: 'lead', name: '팀장', kind: 'ai' },
  { id: 'plan', name: '기획자', kind: 'ai' },
  { id: 'legal', name: '법무', kind: 'ai' },
  { id: 'design', name: '디자이너', kind: 'ai', host: 'lead' },
  { id: 'old', name: '옛 역할', kind: 'ai', handover: 'legal' },
];
const listen = (session, as, state = 'listening', since = '2026-12-03T09:00:00+09:00') => ({ session, as, state, since });
const route = (to, listeners, extra = {}) => routeText({ to, people: PEOPLE, listeners, person, ...extra });

test('닿는 곳 한 줄(받을 역할이 있는 글): 그 역할의 깨어 있는 대화 → 맡은 대화 → 기본 방식 → 그 역할 몫으로 남음', () => {
  // 받을 역할의 대화: 듣는 중 · 적는 중 · 쉬는 중(전에 들음) · 없음
  assert.equal(route('legal', [listen('s-legal', 'legal')]), '법무가 바로 받아요');
  assert.equal(route('legal', [listen('s-legal', 'legal', 'writing')]), '법무가 다음에 들을 때 받아요');
  assert.equal(route('legal', [listen('s-legal', 'legal', 'resting')]), '법무는 지금 듣고 있지 않아요. 다음에 들을 때 받아요');
  assert.equal(route('legal', [listen('s-lead', 'lead')]), '법무 대화가 아직 없어요. 열리면 그때 받아요');
  // 한 역할로 둘이 들으면 가장 최근에 건 대화(서버와 같음)
  assert.equal(route('legal', [listen('s-a', 'legal'), listen('s-b', 'legal', 'writing', '2026-12-03T10:00:00+09:00')]), '법무가 다음에 들을 때 받아요');
  // 맡긴 역할: 제 대화가 깨어 있으면 그 대화, 아니면 맡은 역할의 대화
  assert.equal(route('design', [listen('s-design', 'design'), listen('s-lead', 'lead')]), '디자이너가 바로 받아요');
  assert.equal(route('design', [listen('s-lead', 'lead')]), '팀장 대화가 디자이너 대신 바로 받아요');
  assert.equal(route('design', [listen('s-lead', 'lead', 'writing')]), '팀장 대화가 디자이너 대신 다음에 들을 때 받아요');
  assert.equal(route('design', [listen('s-lead', 'lead', 'resting')]), '팀장 대화는 지금 듣고 있지 않아요. 다음에 들을 때 디자이너 대신 받아요');
  assert.equal(route('design', []), '팀장 대화가 아직 없어요. 열리면 디자이너 대신 받아요');
  // 뺀 역할은 넘겨받은 역할로
  assert.equal(route('old', [listen('s-legal', 'legal')]), '법무가 바로 받아요');
  // 기본 방식 llm · api 는 받을 역할의 대화가 깨어 있지 않을 때만
  const mode = (defaultMode) => ({ delivery: { defaultSession: null, defaultMode } });
  assert.equal(route('legal', [], mode('llm')), '정해 둔 명령으로 바로 보내요');
  assert.equal(route('legal', [listen('s-legal', 'legal')], mode('llm')), '법무가 바로 받아요');
  assert.equal(route('design', [listen('s-lead', 'lead')], mode('api')), '팀장 대화가 디자이너 대신 바로 받아요');
  assert.equal(route('legal', [listen('s-legal', 'legal', 'resting')], mode('api')), '정해 둔 주소로 바로 보내요');
  // 미리보기 창 · 기본 대화는 받을 역할이 있는 글에는 안 통함
  assert.equal(route('legal', [listen('s-lead', 'lead')], { preview: 's-lead', delivery: { defaultSession: 's-lead', defaultMode: 'session' } }), '법무 대화가 아직 없어요. 열리면 그때 받아요');
});

test('닿는 곳 한 줄(받을 역할이 없는 글): 미리보기 대화 → 기본 대화 → 기본 방식 → 첫 AI 역할을 받을 역할로', () => {
  const lead = listen('s-lead', 'lead');
  assert.equal(route(null, [lead], { preview: 's-lead' }), '이 대화의 팀장이 바로 받아요');
  assert.equal(route(null, [listen('s-lead', 'lead', 'writing')], { preview: 's-lead' }), '이 대화의 팀장이 다음에 들을 때 받아요');
  assert.equal(route(null, [], { preview: 's-other' }), '이 대화가 다음에 들을 때 받아요');
  assert.equal(route(null, [lead], { delivery: { defaultSession: 's-lead', defaultMode: 'llm' } }), '기본 대화의 팀장이 바로 받아요');
  assert.equal(route(null, [], { delivery: { defaultSession: 's-gone', defaultMode: 'session' } }), '기본 대화가 다음에 들을 때 받아요');
  assert.equal(route(null, [lead], { delivery: { defaultSession: null, defaultMode: 'api' } }), '정해 둔 주소로 바로 보내요');
  // 그 밖은 첫 AI 역할(팀장). 받는 사람이 사람이면 받을 역할이 없는 글
  assert.equal(route(null, [lead]), '팀장이 바로 받아요');
  assert.equal(route(null, []), '팀장 대화가 아직 없어요. 열리면 그때 받아요');
  assert.equal(route('me', [lead]), '팀장이 바로 받아요');
});

// 손으로 고친 보드: 기본 방식(config.local.json)이 모르는 값이거나 듣는 대화의 때가 글이 아니어도 한 줄은 글로
test('닿는 곳 한 줄: 기본 방식이 물려받는 이름(__proto__ 등)이면 모르는 방식과 같이, 듣는 대화의 때가 글이 아니어도 그대로 셈', () => {
  for (const defaultMode of ['__proto__', 'constructor', 'toString']) {
    const delivery = { defaultSession: null, defaultMode };
    assert.equal(route('legal', [], { delivery }), route('legal', []), defaultMode);
    assert.equal(route(null, [], { delivery }), route(null, []), defaultMode);
  }
  const odd = JSON.parse('{"toString":1,"valueOf":1}');
  assert.equal(route('legal', [listen('s-a', 'legal', 'listening', odd), listen('s-b', 'legal', 'listening', 5)]), '법무가 바로 받아요');
});

// 서버가 실제로 보내는 곳(makeEvent 의 to)과, 화면이 보드 답(boardOf: 참여자 · 듣는 대화 · delivery)으로 쓴 한 줄을 나란히
async function sideBySide() {
  const { state } = await sampleBoard();
  const at = ctx('me').at;
  const named = (id) => state.config.people.find((p) => p.id === id) ?? { id, name: id };
  const listener = (session, as, s = 'listening', since = at) => ({ session, as, mode: 'once', state: s, since });
  const board = ({ listeners = [], local = {}, people = state.config.people } = {}) => ({ ...state, listeners, local: { ...state.local, ...local }, config: { ...state.config, people } });
  const both = (b, { roles = ['legal'], to = 'legal', by = ctx('me'), preview = null } = {}) => {
    const answer = boardOf(b, 'me', at);
    return [
      makeEvent(b, by, { type: 'comment.added', ticket: 'T-14', roles }).to,
      routeText({ to, people: answer.people, listeners: answer.listeners, person: named, preview, delivery: answer.delivery }),
    ];
  };
  return { state, at, listener, board, both };
}

test('닿는 곳 한 줄은 서버의 받는 곳과 같은 곳을 가리킴: 받을 역할의 대화 · 쉬는 대화 · 맡기기 · 기본 방식 · 미리보기', async () => {
  const { state, at, listener, board, both } = await sideBySide();
  const longAgo = new Date(Date.parse(at) - 11 * 60_000).toISOString();
  assert.deepEqual(both(board({ listeners: [listener('s-legal', 'legal'), listener('s-plan', 'plan')] })), ['s-legal', '법무가 바로 받아요']);
  // 기획자만 들음: 법무 몫으로 남음. 법무 대화가 10분 넘게 적는 중이면 쉬는 중
  assert.deepEqual(both(board({ listeners: [listener('s-plan', 'plan')] })), [null, '법무 대화가 아직 없어요. 열리면 그때 받아요']);
  assert.deepEqual(both(board({ listeners: [listener('s-legal', 'legal', 'writing', longAgo)] })), [null, '법무는 지금 듣고 있지 않아요. 다음에 들을 때 받아요']);
  // 법무를 기획자 대화에 맡김
  const hosted = state.config.people.map((p) => (p.id === 'legal' ? { ...p, host: 'plan' } : p));
  assert.deepEqual(both(board({ people: hosted, listeners: [listener('s-plan', 'plan')] })), ['s-plan', '기획자 대화가 법무 대신 바로 받아요']);
  // 기본 방식 llm: 법무 대화가 깨어 있지 않을 때만 명령으로
  assert.deepEqual(both(board({ local: { defaultMode: 'llm' } })), ['llm', '정해 둔 명령으로 바로 보내요']);
  assert.deepEqual(both(board({ local: { defaultMode: 'llm' }, listeners: [listener('s-legal', 'legal')] })), ['s-legal', '법무가 바로 받아요']);
  // 미리보기 창 · 기본 대화는 받을 역할이 있는 글에는 안 통함
  const preview = { ...ctx('me'), via: 'preview', session: 's-plan' };
  assert.deepEqual(both(board({ listeners: [listener('s-plan', 'plan')], local: { defaultSession: 's-plan' } }), { by: preview, preview: 's-plan' }), [null, '법무 대화가 아직 없어요. 열리면 그때 받아요']);
});

test('받을 역할이 없는 일도 서버와 같은 곳: 미리보기 대화 → 기본 대화 → 기본 방식 → 첫 AI 역할(기획자)', async () => {
  const { listener, board, both } = await sideBySide();
  const none = { roles: [], to: null };
  const planOn = [listener('s-plan', 'plan')];
  const preview = { ...ctx('me'), via: 'preview', session: 's-other' };
  assert.deepEqual(both(board({ listeners: planOn }), { ...none, by: preview, preview: 's-other' }), ['s-other', '이 대화가 다음에 들을 때 받아요']);
  assert.deepEqual(both(board({ listeners: planOn, local: { defaultSession: 's-plan' } }), none), ['s-plan', '기본 대화의 기획자가 바로 받아요']);
  assert.deepEqual(both(board({ local: { defaultSession: 's-plan' } }), none), ['s-plan', '기본 대화가 다음에 들을 때 받아요']);
  assert.deepEqual(both(board({ listeners: planOn, local: { defaultMode: 'api' } }), none), ['api', '정해 둔 주소로 바로 보내요']);
  assert.deepEqual(both(board({ listeners: planOn }), none), ['s-plan', '기획자가 바로 받아요']);
  assert.deepEqual(both(board(), none), [null, '기획자 대화가 아직 없어요. 열리면 그때 받아요']);
});
