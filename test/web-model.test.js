import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  DEFAULT_STATUSES, statusesOf, statusOf, kindOf, statusName, firstOfKind, boardColumns, heldLabel, openCounts, recentReports, personOf,
  levelNameOf, ownEntry, HIDDEN, UNSAFE, plainText, shownName, addColumnOf, addColumnLabel, addColumnText, addOwners, addCardBodies, addOwnerChips, addRouteText,
  addRefusalText,
} from '../web/model.js';
import { format, setLang } from '../web/i18n.js';
import { DEFAULT_STATUSES as SERVER_STATUSES } from '../src/core/statuses.js';
import { fill } from '../src/i18n.js';
import { HIDDEN as SERVER_HIDDEN, UNSAFE as SERVER_UNSAFE } from '../src/core/forms.js';
import { moveTicket, createTicket, addComment } from '../src/core/tickets.js';
import { boardOf } from '../src/core/cards.js';
import { ctx, sampleBoard, QUOTE_MARKS } from './helpers.js';

// 화면의 상태 칸 도우미(web/model.js): 칸은 보드 답의 statuses(왼쪽부터, 칸마다 종류), 규칙은 칸 번호가 아니라 종류를 봄
const FIVE = [
  { id: 'todo', name: '대기', kind: 'todo' },
  { id: 'doing', name: '진행 중', kind: 'doing' },
  { id: 'check', name: '검수', kind: 'doing' },
  { id: 'review', name: '확인 필요', kind: 'review' },
  { id: 'done', name: '끝남', kind: 'done' },
];
const five = (notices = {}) => ({ statuses: FIVE, notices: { approveDone: 'notify', ...notices } });
const card = (id, status, extra = {}) => ({ id, status, waitingFor: [], ...extra });

test('새 카드 만들기: 줄은 첫 시작 전 칸, 담당은 나와 빼지 않은 AI 역할(설정 차례), 몸통을 서버에 넣으면 그 칸 끝에 그 담당으로', async () => {
  const two = [{ id: 'backlog', name: '대기', kind: 'todo' }, { id: 'todo', name: '할 일', kind: 'todo' }, ...FIVE.slice(1)];
  assert.deepEqual([addColumnOf({ statuses: two }).id, addColumnLabel({ statuses: two }), addColumnLabel(null)], ['backlog', '대기', '할 일']);
  const people = [{ id: 'me', name: '나', kind: 'human' }, { id: 'plan', name: '기획자', kind: 'ai' }, { id: 'old', name: '옛 역할', kind: 'ai', handover: 'plan' }, { id: 'web', name: '웹', kind: 'ai' }];
  assert.deepEqual([addOwners(people), addOwners()], [['me', 'plan', 'web'], ['me']]);
  // 담당 나: 만들기만. AI 역할: 만들기 + 그 역할에게 물음 댓글. 거르는 중이면 그 상위 아래로
  assert.deepEqual(addCardBodies({ title: '  문구 다듬기 ', owner: 'me' }), { ticket: { level: 'task', title: '문구 다듬기', owner: 'me' }, ask: null });
  assert.deepEqual(addCardBodies({ title: '문구', owner: 'plan', parent: 'T-10' }), {
    ticket: { level: 'task', title: '문구', owner: 'plan', parent: 'T-10' },
    ask: { text: '이 카드 일을 맡아 주세요.', intent: 'ask', to: ['plan'] },
  });
  // 서버에 그대로: 첫 시작 전 칸(화면의 줄이 있는 칸) 끝에 만들어지고, 맡기기 댓글은 그 역할에게 가는 물음
  const { state } = await sampleBoard();
  const board = boardOf(state, 'me', ctx('me').at);
  const { ticket: body, ask } = addCardBodies({ title: '로그인 문구 다듬기', owner: 'plan' });
  const made = createTicket(state, body, ctx('me')).ticket;
  const last = Math.max(...Object.values(state.tickets).filter(t => t.status === made.status).map(t => t.order));
  assert.deepEqual([made.status, made.owner, made.order > last], [addColumnOf(board).id, 'plan', true]);
  state.tickets[made.id] = made;
  const comment = addComment(state, made.id, ask, ctx('me')).comment;
  assert.deepEqual([comment.intent, comment.to, comment.text], ['ask', ['plan'], '이 카드 일을 맡아 주세요.']);
});

test('새 카드 만들기의 거절 줄: 만들기가 거절되면 서버의 글, 만든 뒤 맡기기(물음 댓글)가 거절되면 카드는 만들었다는 화면의 글을 앞에', () => {
  assert.equal(addRefusalText('제목은 한 줄로 적어 주세요.'), '제목은 한 줄로 적어 주세요.');
  assert.equal(addRefusalText('글이 이 보드의 한도보다 커요.', 'T-7'), 'T-7 카드는 만들었지만 맡기지 못했어요. 글이 이 보드의 한도보다 커요.');
  assert.equal(addRefusalText('', 'T-7'), 'T-7 카드는 만들었지만 맡기지 못했어요.');
  setLang('en');
  try {
    assert.equal(addRefusalText('Too large for this board.', 'T-7'), "Added T-7, but couldn't hand it over. Too large for this board.");
  } finally {
    setLang('ko');
  }
});

test('새 카드 만들기 칸을 가리키는 글: 칸 이름이 끼울 꼴(한 줄 12자 안)이면 작은따옴표로 감싸 끼우고, 아니면 칸 이름 없는 글', () => {
  const board = name => ({ statuses: [{ id: 'todo', name, kind: 'todo' }, { id: 'done', name: '끝남', kind: 'done' }] });
  const keys = ['board.start.self.text', 'board.start.self.textColumn'];
  const named = "'할 일' 칸의 '+ 카드 만들기'로 카드를 만들어 내가 하거나 AI에게 맡겨요. 역할은 보드 설정에서 더해요.";
  assert.equal(addColumnText(board('할 일'), keys), named);
  assert.equal(addColumnText(null, keys), named, '칸이 없는 답(옛 서버)은 기본 칸');
  for (const name of ['열두 자를 넘는 아주 긴 칸 이름이에요', ' 할 일', '할 일\n다음', 42, undefined]) {
    assert.equal(addColumnLabel(board(name)), null);
    assert.equal(addColumnText(board(name), keys), "'+ 카드 만들기'로 카드를 만들어 내가 하거나 AI에게 맡겨요. 역할은 보드 설정에서 더해요.");
  }
  setLang('en');
  try {
    assert.equal(addColumnText(board('To do'), keys), "add a card with + Add a card in the 'To do' column, then do it yourself or hand it to the AI. Roles are added in board settings.");
    assert.equal(addColumnText(board('A column name longer than twelve'), keys), 'add a card with + Add a card, then do it yourself or hand it to the AI. Roles are added in board settings.');
  } finally {
    setLang('ko');
  }
});

test('칸 이름은 한글 · 라틴 글자 · 숫자 · 한 칸 빈칸만으로 된 것만 끼우고(글이 작은따옴표로 감싸 끼우므로), 그 밖의 글자가 하나라도 들면 칸 이름 없는 글', () => {
  const board = name => ({ statuses: [{ id: 'todo', name, kind: 'todo' }, { id: 'done', name: '끝남', kind: 'done' }] });
  const keys = ['board.start.self.text', 'board.start.self.textColumn'];
  const named = ['할 일', '진행 중', 'To do', 'Sprint 3', '검토 2차'];
  assert.deepEqual(named.map(name => addColumnLabel(board(name))), named);
  // 따옴표 꼴 글자, 따옴표가 아닌 문장 부호, 다른 글자 체계의 글자 · 숫자, 풀어 쓴 한글, 붙는 글자, 전각 글자, 두 칸 빈칸
  const others = [...QUOTE_MARKS.map(mark => `할 일${String.fromCodePoint(mark)} 말고`), "할 일' 말고 '삭제", '검토(1차)', 'Q&A', '할 일 · 급함', '할 일.',
    '\u0422\u0435\u0441\u0442', '\u0661\u0662', '할 일'.normalize('NFD'), 'cafe\u0301', '\uFF21\uFF22', '할  일'];
  for (const name of others) {
    assert.equal(addColumnLabel(board(name)), null, [...name].map(ch => `U+${ch.codePointAt(0).toString(16)}`).join(' '));
    assert.equal(addColumnText(board(name), keys), "'+ 카드 만들기'로 카드를 만들어 내가 하거나 AI에게 맡겨요. 역할은 보드 설정에서 더해요.");
  }
  setLang('en');
  try {
    assert.equal(addColumnText(board("x' or 'Done"), keys), 'add a card with + Add a card, then do it yourself or hand it to the AI. Roles are added in board settings.');
  } finally {
    setLang('ko');
  }
});

// 설정의 이름 · 색이 제각각인 보드: 사람의 이름 · 색 칸이 채워짐, AI 역할 이름이 '나' · 이름 꼴이 아닌 긴 글 · 'AI'
const DRESSED = [
  { id: 'me', name: '기획 AI', kind: 'human', color: 'role-1' },
  { id: 'ai', name: '나', kind: 'ai', color: '#2356D8' },
  { id: 'long', name: '이름 칸에 열두 자를 훌쩍 넘게 적은 아주 긴 역할 이름', kind: 'ai' },
  { id: 'helper', name: 'AI', kind: 'ai', color: 'role-3' },
];

test('담당 칩: 나는 화면의 고정 낱말과 나의 색(설정의 이름 · 색을 안 씀), AI 역할은 이름 옆에 화면이 그리는 AI 딱지(이름이 딱지 글과 같으면 없음)', () => {
  assert.deepEqual(addOwnerChips(DRESSED), [
    { id: 'me', name: '나', color: 'var(--brand-me)', tag: false },
    { id: 'ai', name: '나', color: '#2356D8', tag: true },
    { id: 'long', name: DRESSED[2].name, color: 'var(--brand-role-long, var(--brand-text-muted))', tag: true },
    { id: 'helper', name: 'AI', color: 'var(--brand-role-3)', tag: false },
  ]);
  setLang('en');
  try {
    assert.deepEqual(addOwnerChips(DRESSED).map(chip => [chip.name, chip.tag]), [['Me', false], ['나', true], [DRESSED[2].name, true], ['AI', false]]);
  } finally {
    setLang('ko');
  }
});

test('맡길 때 닿는 곳 한 줄: 역할 이름은 끼우지 않고 늘 이름 없는 글(고른 역할 · 다른 역할. 이름은 바로 위 칩에 보임). 영어는 첫 글자를 대문자로', () => {
  const people = [...DRESSED, { id: 'design', name: '디자인', kind: 'ai', host: 'long' }, { id: 'copy', name: '카피', kind: 'ai', host: 'ai' },
    { id: 'plan', name: '기획', kind: 'ai' }];
  const route = (to, listeners = []) => addRouteText({ to, people, listeners });
  for (const to of ['plan', 'ai', 'long']) assert.equal(route(to), 'AI 역할에게 맡겨요 · 고른 역할 대화가 아직 없어요. 열리면 그때 받아요', to);
  assert.equal(route('long', [{ session: 's', as: 'long', state: 'listening' }]), 'AI 역할에게 맡겨요 · 고른 역할이 바로 받아요');
  assert.equal(route('design', [{ session: 's', as: 'long', state: 'listening' }]), 'AI 역할에게 맡겨요 · 다른 역할 대화가 고른 역할 대신 바로 받아요');
  assert.equal(route('copy'), 'AI 역할에게 맡겨요 · 다른 역할 대화가 아직 없어요. 열리면 고른 역할 대신 받아요');
  setLang('en');
  try {
    for (const to of ['plan', 'ai', 'long']) assert.equal(route(to), "Handing over to an AI role · The chosen role has no conversation yet. It'll get this once you open one.", to);
    assert.equal(route('design', [{ session: 's', as: 'long', state: 'listening' }]), 'Handing over to an AI role · Another role gets it right away, covering the chosen role');
    assert.equal(addRouteText({ to: 'me2', people: [{ id: 'me2', name: 'Me', kind: 'ai' }] }),
      "Handing over to an AI role · The chosen role has no conversation yet. It'll get this once you open one.");
  } finally {
    setLang('ko');
  }
});

test('맡길 때 닿는 곳 한 줄은 역할 이름이 무엇이든 화면의 고정 글로 시작하고 이름을 끼우지 않음(줄이 AI 역할의 것임이 화면의 글로 보임)', () => {
  const route = name => addRouteText({ to: 'x', people: [{ id: 'me', name: '기획 AI', kind: 'human' }, { id: 'x', name, kind: 'ai' }] });
  for (const name of ['\u1102\u1161', '\uB098\uFE0F', '\uB098\u0301', '나 말고 아무도', '아님 · 내 일 · 나', '· 나', '디자인', 'me', 'ME', '\u041C\u0435']) {
    assert.equal(route(name), 'AI 역할에게 맡겨요 · 고른 역할 대화가 아직 없어요. 열리면 그때 받아요', name);
  }
  // 맡은 역할의 이름도 끼우지 않음
  const hosted = name => addRouteText({ to: 'design', people: [{ id: 'host', name, kind: 'ai' }, { id: 'design', name: '디자인', kind: 'ai', host: 'host' }] });
  assert.equal(hosted('아님 · 내 일 · 나'), 'AI 역할에게 맡겨요 · 다른 역할 대화가 아직 없어요. 열리면 고른 역할 대신 받아요');
  setLang('en');
  try {
    for (const name of ['me', 'ME', '\u041C\u0435', 'Me\uFE0F', 'Nobody. Me', 'No one · Me', 'Design']) {
      assert.equal(route(name), "Handing over to an AI role · The chosen role has no conversation yet. It'll get this once you open one.", name);
    }
    assert.equal(hosted('No one · Me'), "Handing over to an AI role · Another role covers the chosen role but has no conversation yet. It'll get this once you open one.");
  } finally {
    setLang('ko');
  }
});

test('칸이 없는 보드 답(옛 서버)은 서버의 기본 칸 넷, 있으면 그 칸을 왼쪽부터', () => {
  assert.deepEqual(DEFAULT_STATUSES, SERVER_STATUSES);
  assert.deepEqual(statusesOf(null), SERVER_STATUSES);
  assert.deepEqual(statusesOf({ statuses: [] }), SERVER_STATUSES);
  assert.deepEqual(statusesOf(five()).map((s) => s.id), ['todo', 'doing', 'check', 'review', 'done']);
});

test('칸 찾기: 종류 · 이름은 설정에서, 모르는 칸은 종류 없음 · 번호 그대로. 종류의 첫 칸은 왼쪽부터', () => {
  const board = five();
  assert.deepEqual([kindOf(board, 'check'), statusName(board, 'check'), statusName(board, 'todo')], ['doing', '검수', '대기']);
  assert.deepEqual([statusOf(board, 'gone'), kindOf(board, 'gone'), statusName(board, 'gone')], [null, null, 'gone']);
  assert.deepEqual([firstOfKind(board, 'doing').id, firstOfKind(board, 'done').name], ['doing', '끝남']);
  // 하는 중 칸이 둘이고 번호 doing 이 첫째가 아니어도 첫 하는 중 칸(되돌리기 · 반려가 가는 곳)은 왼쪽 것
  const built = { statuses: [FIVE[0], { id: 'build', name: '만드는 중', kind: 'doing' }, FIVE[1], FIVE[4]] };
  assert.equal(firstOfKind(built, 'doing').id, 'build');
  assert.equal(firstOfKind(built, 'review'), null);
});

test('보드의 칸: 설정의 칸 차례, 설정에 없는 칸의 카드가 있을 때만 맨 끝 "없는 칸"', () => {
  const cards = [card('T-1', 'check'), card('T-2', 'todo'), card('T-3', 'gone'), card('T-4', 'check')];
  const columns = boardColumns(five(), cards);
  assert.deepEqual(columns.map((c) => [c.id, c.name, c.cards.map((x) => x.id)]), [
    ['todo', '대기', ['T-2']], ['doing', '진행 중', []], ['check', '검수', ['T-1', 'T-4']], ['review', '확인 필요', []], ['done', '끝남', []],
    [null, '없는 칸', ['T-3']],
  ]);
  assert.deepEqual(boardColumns(five(), cards.filter((c) => c.status !== 'gone')).map((c) => c.id), ['todo', 'doing', 'check', 'review', 'done']);
});

test('머문 카드의 딱지: 사람 확인 칸 + 자동 방식 + 고르기 · 답하기가 남음. 사람 승인(ask)에서는 칸이 곧 승인 기다림이라 없음', () => {
  const held = card('T-12', 'review', { waitingFor: ['choose', 'answer'] });
  assert.equal(heldLabel(five(), held), '고르기 · 답 기다림');
  assert.equal(heldLabel(five({ approveDone: 'off' }), { ...held, waitingFor: ['choose'] }), '고르기 기다림');
  assert.equal(heldLabel(five(), { ...held, waitingFor: ['answer'] }), '답 기다림');
  assert.equal(heldLabel(five({ approveDone: 'ask' }), held), null);
  assert.equal(heldLabel({ statuses: FIVE }, held), null, '확인 방식이 없는 옛 보드는 ask');
  assert.equal(heldLabel(five(), { ...held, status: 'check' }), null, '하는 중 칸에서 묻는 것은 머묾이 아님');
  assert.equal(heldLabel(five(), { ...held, waitingFor: [] }), null);
});

test('담당별 구역 머리의 수: 끝남이 아닌 칸마다 설정 차례로, 0건은 뺌', () => {
  const cards = ['todo', 'todo', 'check', 'done', 'done', 'gone'].map((status, i) => card(`T-${i}`, status));
  assert.deepEqual(openCounts(five(), cards).map((c) => [c.id, c.name, c.count]), [['todo', '대기', 2], ['check', '검수', 1]]);
  assert.deepEqual(openCounts(five(), []), []);
});

test('칸 이름 뒤 로 · 으로는 서버의 글과 같음("끝남으로", "완료로", ㄹ 받침과 영어는 로)', () => {
  for (const name of ['끝남', '완료', '검수', '배포됨', '확인 필요', '마감할', 'Done']) assert.equal(format('{name:으로/로}', { name }, 'ko'), fill('{name:으로/로}', { name }, 'ko'), name);
});

test('새로 끝난 일 목록: 서버의 오래된 것부터를 최근 20건, 새것이 위로', () => {
  const list = Array.from({ length: 25 }, (_, i) => ({ id: `T-${i + 1}:done`, seq: i + 1 }));
  const recent = recentReports(list);
  assert.deepEqual([recent.length, recent[0].seq, recent.at(-1).seq], [20, 25, 6]);
  assert.deepEqual(recentReports(list.slice(0, 2)).map((r) => r.seq), [2, 1]);
});

test('서버의 보드 답 그대로: 자동 방식에서 물음이 남아 머문 T-12 는 딱지, 사람이 승인하는 보드에서는 없음', async () => {
  const { state } = await sampleBoard();
  const notify = { ...state, config: { ...state.config, notices: { ...state.config.notices, approveDone: 'notify' } } };
  const result = moveTicket(notify, 'T-12', { status: 'review' }, ctx('plan'));
  const moved = { ...notify, tickets: { ...notify.tickets, 'T-12': result.ticket } };
  const answer = boardOf(moved, 'me', ctx('me').at);
  const held = answer.tickets.find((t) => t.id === 'T-12');
  assert.equal(heldLabel(answer, held), '고르기 · 답 기다림');
  const asked = boardOf({ ...moved, config: state.config }, 'me', ctx('me').at);
  assert.equal(heldLabel(asked, asked.tickets.find((t) => t.id === 'T-12')), null);
  assert.deepEqual(boardColumns(answer, []).map((c) => c.id), ['todo', 'doing', 'review', 'done']);
});

// 참여자 색: 이름표 바탕 · 담당 점 · 핀 · 테두리 · 담당별 구역이 모두 personOf 의 color 를 씀
test('참여자 색: 자리 이름은 자리 색, 색 값은 그대로, 알 수 없는 값은 보조 글자색. 색 칸이 없으면 나 · 역할 색(옛 보드)', () => {
  const people = [
    { id: 'ai', name: 'AI', kind: 'ai', color: 'role-1' },
    { id: 'design', name: '디자이너', kind: 'ai', color: 'role-6' },
    { id: 'hex', name: '색', kind: 'ai', color: '#64748B' },
    { id: 'fn', name: '함수', kind: 'ai', color: 'rgb(10 20 30 / 50%)' },
    { id: 'odd', name: '없는 자리', kind: 'ai', color: 'role-7' },
    { id: 'word', name: '모르는 값', kind: 'ai', color: 'greenish' },
    { id: 'bad', name: '깨진 값', kind: 'ai', color: 'rgb(1,2,3); background: url(x)' },
    { id: 'plan', name: '기획자', kind: 'ai' },
    { id: 'newbie', name: '새 역할', kind: 'ai' },
    { id: 'me', name: '나', kind: 'human' },
  ];
  const color = (id) => personOf(id, people).color;
  assert.equal(color('ai'), 'var(--brand-role-1)');
  assert.equal(color('design'), 'var(--brand-role-6)');
  assert.equal(color('hex'), '#64748B');
  assert.equal(color('fn'), 'rgb(10 20 30 / 50%)');
  for (const id of ['odd', 'word', 'bad']) assert.equal(color(id), 'var(--brand-text-muted)', id);
  assert.equal(color('plan'), 'var(--brand-role-plan, var(--brand-text-muted))');
  assert.equal(color('newbie'), 'var(--brand-role-newbie, var(--brand-text-muted))');
  assert.equal(color('me'), 'var(--brand-me)');
  assert.equal(color('nobody'), 'var(--brand-role-nobody, var(--brand-text-muted))');
});

// 색 칸이 없는 참여자는 번호로 색 토큰 이름을 만듦: 번호가 CSS 이름 꼴(영문 · 숫자 · _ · -, 64자까지)일 때만
test('참여자 색: 색 칸이 없고 번호가 CSS 이름 꼴이 아니면 보조 글자색', () => {
  const odd = ['x);background:url(x);--z:(', 'x,url(x)', 'x)', 'a;b', 'a b', 'a:b', '기획자', '', 'a'.repeat(65)];
  for (const id of odd) assert.equal(personOf(id, []).color, 'var(--brand-text-muted)', id);
  assert.equal(personOf(odd[0], [{ id: odd[0], name: '손님', kind: 'ai' }]).color, 'var(--brand-text-muted)', '참여자 목록에 색 칸 없이 있어도');
  for (const id of ['newbie', 'role_x', 'Team-2', '7', 'a'.repeat(64)]) {
    assert.equal(personOf(id, []).color, `var(--brand-role-${id}, var(--brand-text-muted))`, id);
  }
});

test('참여자 색: 옛 네 역할, 자리 이름 role-1 ~ role-6, 나의 색은 그대로', () => {
  for (const id of ['server', 'plan', 'web', 'legal']) assert.equal(personOf(id, []).color, `var(--brand-role-${id}, var(--brand-text-muted))`, id);
  for (let n = 1; n <= 6; n += 1) {
    assert.equal(personOf('ai', [{ id: 'ai', name: 'AI', kind: 'ai', color: `role-${n}` }]).color, `var(--brand-role-${n})`);
  }
  assert.equal(personOf('me', [{ id: 'me', name: '나', kind: 'human' }]).color, 'var(--brand-me)');
});

// 색 값 안의 함수는 CSS 색 함수만. 브라우저의 색 검사(CSS.supports)는 늘 받는다고 답하는 대역으로 바꿔 이 규칙만 봄
test('참여자 색: 색 값에 CSS 색 함수가 아닌 함수가 들면 보조 글자색', () => {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'CSS');
  globalThis.CSS = { supports: () => true };
  try {
    const color = (value) => personOf('x', [{ id: 'x', name: 'X', kind: 'ai', color: value }]).color;
    for (const value of ['var(--x, url(x))', 'VAR(--x)', 'env(x, red)', 'rgb(1 2 3) url(x)', 'r\\67 b(1 2 3)', '(1)']) {
      assert.equal(color(value), 'var(--brand-text-muted)', value);
    }
    for (const value of ['#64748B', 'tomato', 'rgb(10 20 30 / 50%)', 'color-mix(in srgb, rgb(1 2 3) 50%, blue)', 'light-dark(#fff, #000)']) {
      assert.equal(color(value), value, value);
    }
  } finally {
    if (saved) Object.defineProperty(globalThis, 'CSS', saved); else delete globalThis.CSS;
  }
});

// 보드 파일의 번호는 글이 아닐 수도 있음(듣는 대화 · 기록 · 가리키기 파일을 손으로 고친 보드)
test('참여자: 번호가 글이 아니면 이름 · 동그라미는 ?, 색은 보조 글자색(던지지 않음)', () => {
  const people = [{ id: 'ai', name: 'AI', kind: 'ai', color: 'role-1' }];
  for (const id of [5, true, ['ai'], JSON.parse('{"toString":1,"valueOf":1}')]) {
    const p = personOf(id, people);
    assert.deepEqual([p.name, p.short, p.color], ['?', '?', 'var(--brand-text-muted)'], JSON.stringify(id));
  }
  assert.deepEqual([personOf(null).name, personOf(undefined).short], ['?', '?']);
  assert.equal(personOf('ghost').name, 'ghost', '모르는 번호는 그 번호를 이름으로(전과 같음)');
});

test('참여자 색: 64자를 넘는 색 값은 보조 글자색, 아주 긴 값도 바로', () => {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'CSS');
  globalThis.CSS = { supports: () => true };
  try {
    const color = (value) => personOf('x', [{ id: 'x', name: 'X', kind: 'ai', color: value }]).color;
    const fits = `rgb(${'1'.repeat(59)})`;
    assert.equal(fits.length, 64);
    assert.equal(color(fits), fits, '64자까지는 색 값 그대로');
    assert.equal(color(`rgb(${'1'.repeat(60)})`), 'var(--brand-text-muted)');
    const started = performance.now();
    assert.equal(color('a'.repeat(40_000)), 'var(--brand-text-muted)');
    const took = performance.now() - started;
    assert.ok(took < 300, `${Math.round(took)}ms`);
  } finally {
    if (saved) Object.defineProperty(globalThis, 'CSS', saved); else delete globalThis.CSS;
  }
});

test('참여자: 아주 긴 이름도 동그라미 한 글자는 첫 글자만 봄(그릴 때마다 이름 전체를 펴지 않음)', () => {
  const people = [{ id: 'ai', name: `\u{1F600}${'가'.repeat(1_000_000)}`, kind: 'ai' }];
  const started = performance.now();
  for (let i = 0; i < 200; i += 1) assert.equal(personOf('ai', people).short, '\u{1F600}');
  const took = performance.now() - started;
  assert.ok(took < 300, `${Math.round(took)}ms`);
});

// 이름 칸은 카드마다 되풀이해 그리는 글: 손으로 고친 설정의 아주 긴 이름도 64자까지만 그림
test('이름 칸(참여자 · 칸 · 단계 이름)의 글은 64자까지, 넘으면 앞부분과 …', () => {
  const long = '가'.repeat(100);
  const cut = `${'가'.repeat(63)}…`;
  const board = { statuses: [{ id: 'todo', name: long, kind: 'todo' }, ...FIVE.slice(1)], levels: [{ id: 'milestone', name: long }] };
  assert.equal(personOf('ai', [{ id: 'ai', name: long, kind: 'ai' }]).name, cut);
  assert.equal(personOf('x'.repeat(100), []).name, `${'x'.repeat(63)}…`, '모르는 번호도');
  assert.equal(statusName(board, 'todo'), cut);
  assert.equal(openCounts(board, [card('T-1', 'todo')])[0].name, cut, '담당별 구역 머리의 칸 이름도');
  assert.equal(levelNameOf(board, 'milestone'), cut);
  assert.equal(personOf('ai', [{ id: 'ai', name: '가'.repeat(64), kind: 'ai' }]).name, '가'.repeat(64), '64자는 그대로');
  assert.equal(personOf('ai', [{ id: 'ai', name: '\u{1F600}'.repeat(40), kind: 'ai' }]).name, `${'\u{1F600}'.repeat(32)}…`, '대리 쌍은 가르지 않음');
});

test('표 찾기: 표에 직접 든 이름만(물려받는 이름 · 글이 아닌 열쇠는 없는 것)', () => {
  const table = { ask: '사람이 승인' };
  assert.equal(ownEntry(table, 'ask'), '사람이 승인');
  for (const key of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 5, null, JSON.parse('{"toString":1}')]) {
    assert.equal(ownEntry(table, key), null, JSON.stringify(key));
  }
});

test('단계 이름: 설정의 이름, 없거나 글이 아니면(손으로 고친 설정) 단계 번호', () => {
  const board = { levels: [{ id: 'milestone', name: '마일스톤' }, { id: 'epic', name: JSON.parse('{"toString":1,"valueOf":1}') }, { id: 'feature', name: 7 }, { id: 'task', name: 'task' }] };
  assert.deepEqual(['milestone', 'epic', 'feature', 'task', 'gone'].map((id) => levelNameOf(board, id)), ['마일스톤', 'epic', 'feature', 'task', 'gone']);
  assert.equal(levelNameOf(null, 'task'), 'task');
});

test('자리 색 토큰 여섯: 밝은 바탕, 어두운 바탕(설정 · 시스템 두 곳) 차례로 자리 색 값', async () => {
  const css = await readFile(new URL('../web/style.css', import.meta.url), 'utf8');
  const LIGHT = ['#17804B', '#A83280', '#0A7088', '#A65B00', '#5E6E00', '#6A4FC8'];
  const DARK = ['#45C384', '#E585C6', '#4CC3DA', '#E8A64A', '#B4C443', '#A895F5'];
  LIGHT.forEach((light, i) => {
    const found = [...css.matchAll(new RegExp(`--brand-role-${i + 1}: (#[0-9A-F]{6})`, 'g'))].map((m) => m[1]);
    assert.deepEqual(found, [light, DARK[i], DARK[i]], `자리 ${i + 1}`);
  });
});

// 안 보이는 글자 · 방향을 바꾸는 글자: 목록은 서버(src/core/forms.js 의 HIDDEN · UNSAFE)와 같은 글 하나. 이름 · 칸 · 단계 이름을 그릴 때 뺌
test('안 보이는 글자 목록은 서버와 같은 하나: 참여자 · 칸 · 단계 이름을 그릴 때 빼고(그림 글자에 붙는 U+FE0F 는 둠), 64자는 뺀 뒤의 글로 셈', () => {
  assert.equal(HIDDEN, SERVER_HIDDEN);
  assert.equal(UNSAFE.source, SERVER_UNSAFE.source);
  assert.equal(UNSAFE.flags, SERVER_UNSAFE.flags);
  const bent = '\u202E법무\u200B 검토\u2066';
  assert.equal(plainText(bent), '법무 검토');
  assert.equal(plainText('❤\uFE0F 디자인'), '❤\uFE0F 디자인');
  const who = personOf('legal', [{ id: 'legal', name: bent, kind: 'ai' }]);
  assert.deepEqual([who.name, who.short], ['법무 검토', '법']);
  assert.equal(personOf('\u202Eghost', []).name, 'ghost', '모르는 번호를 이름으로 쓸 때도');
  const board = { statuses: [{ id: 'todo', name: '\u202E할 일', kind: 'todo' }, ...FIVE.slice(1)], levels: [{ id: 'task', name: 'task\u200F' }] };
  assert.equal(statusName(board, 'todo'), '할 일');
  assert.equal(levelNameOf(board, 'task'), 'task');
  assert.equal(shownName(`${'\u200B'.repeat(10)}${'가'.repeat(64)}`), '가'.repeat(64));
  assert.equal(shownName(`${'\u200B'.repeat(10)}${'가'.repeat(65)}`), `${'가'.repeat(63)}…`);
});
