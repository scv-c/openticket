import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listenChip, seatOf, seatText, listenLine, hostFor, tourSteps, GUIDE_TITLE, placeOf, folderPhrase, commandOf } from '../web/model.js';
import { boardOf } from '../src/core/cards.js';
import { ctx, sampleBoard } from './helpers.js';

// 처음 쓰는 사람 이끌기(web/model.js): 맨 위 AI 연결 칩, 담당별의 대화 자리와 '연결하는 법', 보드의 처음 한 번 화면 안내,
// 보드 답의 자리(place) · 명령(command). 옛 서버는 place · command · sample 이 없음
const NAMES = { me: '나', ai: 'AI', lead: '팀장', plan: '기획자', design: '디자인', legal: '법무' };
const person = (id) => ({ id, name: NAMES[id] ?? id });
const listen = (session, as, state = 'listening', since = '2026-12-03T09:00:00+09:00') => ({ session, as, state, since });
const chip = (listeners, extra = {}) => listenChip({ live: true, listeners, person, ...extra });

test('AI 연결 칩: 끊김 · 적는 중 · 듣는 중(역할 하나 · 여럿) · 듣는 대화 없음(기본 방식마다)', () => {
  assert.deepEqual(listenChip({ live: false, listeners: [listen('s', 'ai')], person }), { state: 'offline', text: '다시 잇는 중', role: null });
  assert.deepEqual(chip([listen('s1', 'ai'), listen('s2', 'plan', 'writing')]), { state: 'writing', text: '기획자가 적는 중', role: 'plan' });
  assert.deepEqual(chip([listen('s', 'ai')]), { state: 'listening', text: 'AI가 듣는 중', role: 'ai' });
  assert.equal(chip([listen('s', 'lead')]).text, '팀장이 듣는 중');
  assert.equal(chip([listen('s1', 'lead'), listen('s2', 'lead')]).text, '팀장이 듣는 중', '한 역할로 든 대화 둘은 역할 하나');
  assert.deepEqual(chip([listen('s1', 'lead'), listen('s2', 'design'), listen('s3', 'legal', 'resting')]), { state: 'listening', text: '역할 2개가 듣는 중', role: null });
  // 듣는 대화 없음: 기본 방식이 대화(session)면 듣는 AI 없음, 명령(llm) · 주소(api)면 그것이 받음
  assert.deepEqual(chip([listen('s', 'ai', 'resting')]), { state: 'none', text: '듣는 AI 없음', role: null });
  assert.equal(chip([], { delivery: { defaultSession: null, defaultMode: 'session' } }).text, '듣는 AI 없음');
  assert.deepEqual(chip([], { delivery: { defaultSession: null, defaultMode: 'llm' } }), { state: 'llm', text: '정해 둔 명령이 받음', role: null });
  assert.deepEqual(chip([], { delivery: { defaultSession: null, defaultMode: 'api' } }), { state: 'api', text: '정해 둔 주소가 받음', role: null });
  assert.equal(chip([listen('s', 'ai')], { delivery: { defaultMode: 'llm' } }).state, 'listening', '듣는 대화가 기본 방식보다 먼저');
});

// design 은 AI 대화에 맡긴 역할
const PEOPLE = [
  { id: 'me', name: '나', kind: 'human' },
  { id: 'ai', name: 'AI', kind: 'ai' },
  { id: 'lead', name: '팀장', kind: 'ai' },
  { id: 'design', name: '디자인', kind: 'ai', host: 'ai' },
  { id: 'legal', name: '법무', kind: 'ai' },
];
const NOW = new Date('2026-12-03T09:03:00+09:00');
const seat = (role, listeners, waiting = {}) => seatOf({ role, people: PEOPLE, listeners, waiting });
const seatLine = (s) => seatText(s, person, NOW);

test('대화 자리: 그 역할의 가장 깨어 있는 대화, 맡긴 역할은 맡은 대화. 둘 다 깨어 있지 않을 때만 연결하는 법', () => {
  assert.equal(seatLine(seat('lead', [listen('s1', 'lead', 'resting'), listen('s2', 'lead')])), '듣는 중');
  assert.equal(seatLine(seat('lead', [listen('s1', 'lead', 'writing')])), '적는 중');
  assert.equal(seatLine(seat('lead', [listen('s1', 'lead', 'resting')])), '쉬는 중 · 3분 전');
  assert.equal(seatLine(seat('lead', [listen('s1', 'ai')])), '대화 없음');
  assert.deepEqual([seat('lead', [listen('s', 'lead', 'writing')]).awake, seat('lead', [listen('s', 'lead', 'resting')]).awake, seat('lead', []).awake], [true, false, false]);
  assert.deepEqual([seat('legal', [], { legal: 2 }).waiting, seat('legal', [], { legal: '2<b>' }).waiting], [2, 0]);
  // 맡긴 역할: 제 대화가 깨어 있으면 그것, 아니면 맡은 대화의 상태
  assert.deepEqual([seatLine(seat('design', [listen('s', 'design')])), seat('design', [listen('s', 'design')]).host], ['듣는 중', null]);
  const hosted = seat('design', [listen('s', 'ai')]);
  assert.deepEqual([seatLine(hosted), hosted.now, hosted.awake], ['AI 대화가 대신 받음', 'listening', true]);
  const sleeping = seat('design', [listen('s', 'ai', 'resting')]);
  assert.deepEqual([seatLine(sleeping), sleeping.now, sleeping.awake], ['AI 대화가 대신 받음', 'resting', false]);
});

test('새 대화에 넣을 한 줄: 이름 끝 글자에 받침이 있으면 으로, 없거나 ㄹ 받침 · 한글이 아니면 로', () => {
  assert.equal(listenLine('디자인', 'design'), 'openticket 보드에서 디자인(design)으로 듣기 시작해');
  assert.equal(listenLine('디자이너', 'design'), 'openticket 보드에서 디자이너(design)로 듣기 시작해');
  assert.equal(listenLine('팀장', 'lead'), 'openticket 보드에서 팀장(lead)으로 듣기 시작해');
  assert.equal(listenLine('개발', 'dev'), 'openticket 보드에서 개발(dev)로 듣기 시작해');
  assert.equal(listenLine('AI', 'ai'), 'openticket 보드에서 AI(ai)로 듣기 시작해');
});

test('연결하는 법의 대신 받게 하는 명령: 깨어 있는 다른 AI 역할(맡긴 데 없음, 설정 차례로 첫째). 터미널에 붙일 꼴의 번호만', () => {
  const people = [
    { id: 'me', name: '나', kind: 'human' },
    { id: 'copy', name: '카피', kind: 'ai', host: 'ai' },
    { id: 'old', name: '옛 역할', kind: 'ai', handover: 'ai' },
    { id: 'ai', name: 'AI', kind: 'ai' },
    { id: 'lead', name: '팀장', kind: 'ai' },
    { id: 'design', name: '디자인', kind: 'ai' },
    { id: 'x; rm -rf ~', name: '손님', kind: 'ai' },
  ];
  const host = (role, listeners) => hostFor({ role, people, listeners });
  assert.equal(host('design', []), null, '깨어 있는 대화가 없음');
  assert.equal(host('design', [listen('s', 'ai', 'resting')]), null, '쉬는 대화는 못 맡음');
  assert.equal(host('design', [listen('s', 'design')]), null, '제 대화는 맡을 역할이 아님');
  assert.equal(host('design', [listen('s', 'ai')]), 'ai');
  assert.equal(host('design', [listen('s', 'lead', 'writing'), listen('t', 'ai')]), 'ai', '설정 차례로 첫째');
  assert.equal(host('design', [listen('s', 'copy'), listen('t', 'old')]), null, '맡긴 역할 · 뺀 역할은 못 맡음');
  assert.equal(host('ai', [listen('s', 'lead')]), null, '다른 역할을 맡고 있는 역할은 맡길 수 없음(서버 규칙)');
  assert.equal(host('x; rm -rf ~', [listen('s', 'ai')]), null, '손으로 적은 다른 꼴의 번호는 명령에 넣지 않음');
  assert.equal(host('design', [listen('s', 'x; rm -rf ~')]), null);
});

const task = (id, status, extra = {}) => ({ id, title: `일 ${id}`, level: 'task', status, order: 1, ...extra });

test('화면 안내의 장: 빈 보드 5장 · 카드가 있는 보드 5장(처음 해 보기 카드가 있으면 6장) · 시연 보드 5장', () => {
  const keys = (board) => tourSteps(board).map((s) => s.key);
  // 빈 보드: 놓을 카드(보관하지 않은 task)가 없음
  const empty = { tickets: [task('T-1', 'todo', { archivedAt: '2026-12-03T09:00:00+09:00' }), task('T-2', 'todo', { level: 'epic' })], listeners: [] };
  assert.deepEqual(keys(empty), ['columns', 'turn', 'listen', 'people', 'start']);
  assert.deepEqual(tourSteps(empty).map((s) => s.title), ['칸', '내 차례', 'AI 연결', '담당별', '시작하기']);
  assert.equal(tourSteps(empty).at(-1).text, '여기 적힌 한 줄을 AI 대화창에 말하면 AI가 역할부터 묻고 처음 해 보기를 이끌어요. 직접 정하려면 담당별 화면을 따라가면 돼요.');
  assert.equal(tourSteps({ ...empty, listeners: [listen('s', 'ai')] }).at(-1).text, 'AI가 대화창에서 이어서 물어봐요. 답하면 첫 카드가 생겨요.');
  // 카드가 있는 보드
  const cards = { tickets: [task('T-1', 'todo')], listeners: [] };
  assert.deepEqual(keys(cards), ['card', 'pin', 'turn', 'listen', 'people']);
  assert.deepEqual(tourSteps(cards).map((s) => s.title), ['카드와 칸', '댓글', '내 차례', 'AI 연결', '담당별']);
  const guide = task('T-2', 'doing', { title: GUIDE_TITLE });
  assert.deepEqual(tourSteps({ ...cards, tickets: [...cards.tickets, guide] }).at(-1), {
    key: 'guide', ticket: 'T-2', title: '처음 해 보기', text: "이 카드의 다섯 단계를 AI와 한 단계씩 해 봐요. 대화창에 '처음 해 보기 하자'라고 하면 이어서 해요.",
  });
  assert.equal(tourSteps({ ...cards, tickets: [...cards.tickets, { ...guide, status: 'done' }] }).length, 5, '끝난 안내 카드');
  assert.equal(tourSteps({ ...cards, tickets: [...cards.tickets, { ...guide, archivedAt: '2026-12-03T09:00:00+09:00' }] }).length, 5, '보관한 안내 카드');
  // 시연 보드: 시연이라는 말은 띠가 하므로 1~5
  assert.deepEqual(keys({ ...cards, tickets: [...cards.tickets, guide], sample: true }), ['card', 'pin', 'turn', 'listen', 'people']);
});

test('서버의 보드 답으로: 시연 보드는 시연 판, 카드를 모두 보관하면 빈 보드 판', async () => {
  const { state } = await sampleBoard();
  const answer = { ...boardOf(state, 'me', ctx('me').at), sample: true };
  assert.deepEqual(tourSteps(answer).map((s) => s.key), ['card', 'pin', 'turn', 'listen', 'people']);
  const archived = answer.tickets.map((ticket) => ({ ...ticket, archivedAt: '2026-12-03T09:00:00+09:00' }));
  assert.equal(tourSteps({ ...answer, tickets: archived })[0].key, 'columns');
});

test('보드 자리와 명령: 옛 서버(칸이 없음)는 없음. 꼴이 다른 값은 쓰지 않음', () => {
  const where = { place: { project: 'my-project', board: 'openticket', path: '/Users/me/my-project/openticket' } };
  assert.deepEqual(placeOf(where), { project: 'my-project', folder: 'my-project/openticket', path: '/Users/me/my-project/openticket' });
  for (const board of [{}, null, { place: null }, { place: { project: 'my-project' } }, { place: { board: 3 } }]) assert.equal(placeOf(board), null);
  assert.deepEqual(placeOf({ place: { board: 'openticket' } }), { project: '', folder: 'openticket', path: '' });
  assert.deepEqual([folderPhrase(where), folderPhrase(where, '의'), folderPhrase({}), folderPhrase({ place: { board: 'openticket' } })], ['my-project 폴더에서 ', 'my-project 폴더의 ', '', '']);
  assert.equal(commandOf({ command: 'node /Users/me/openticket/src/cli/main.js' }), 'node /Users/me/openticket/src/cli/main.js');
  for (const command of [undefined, null, '', '  ', 3, ['node']]) assert.equal(commandOf({ command }), null);
});
