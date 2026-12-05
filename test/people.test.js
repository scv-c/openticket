import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { aboutOf, changePeople, checkPeople, cleanPeople, harnessOf, nextSlot, rolesHeardBy } from '../src/core/people.js';
import { checkConfig } from '../src/core/tickets.js';
import { eventLine } from '../src/core/events.js';
import { startServer } from '../src/server/server.js';
import { DEFAULT_CONFIG, initBoard, readConfig } from '../src/store/board.js';
import { ctx, sampleBoard, tempDir } from './helpers.js';

// 참여자(규격 Ⅳ-1, Ⅴ-1 의 참여자 바꾸기): 새 보드는 나 + AI, 역할은 명령 people 로 더하고 이름을 바꾸고 맡기고 뺌
const { state } = await sampleBoard();
const AI = { id: 'ai', name: 'AI', kind: 'ai', color: 'role-1' };
const ME = { id: 'me', name: '나', kind: 'human' };
const fresh = { ...state, config: { ...state.config, people: [ME, AI] } };
const apply = (board, result) => ({
  ...board,
  config: result.config ?? board.config,
  tickets: { ...board.tickets, ...Object.fromEntries((result.tickets ?? []).map((t) => [t.id, t])) },
  events: [...board.events, ...(result.events ?? []).map((e, i) => ({ seq: board.events.length + i + 1, ...e }))],
});
const error = (fn) => {
  try {
    fn();
  } catch (e) {
    return [e.code, e.message];
  }
  return assert.fail('오류가 나야 함');
};

test('새 보드는 나 + AI(자리 1), 시연 보드는 넷 그대로, people 칸이 없는 옛 설정은 지금 다섯으로 읽음', async () => {
  const dir = join(await tempDir(), 'openticket');
  await initBoard(dir);
  const config = JSON.parse(await readFile(join(dir, 'config.json'), 'utf8'));
  assert.deepEqual(config.people, [ME, AI]);
  assert.equal(checkConfig(config), null);
  assert.deepEqual(state.config.people.map((p) => p.id), ['me', 'plan', 'web', 'server', 'legal']);
  const { people, ...old } = config;
  await writeFile(join(dir, 'config.json'), JSON.stringify(old));
  assert.deepEqual(await readConfig(dir).then((c) => c.people), DEFAULT_CONFIG.people);
});

test('참여자 검사: 사람은 me 하나, 번호 겹침 · 빈 이름 · 자리, 맡기기는 맡긴 데가 없는 다른 AI 에게, 넘김은 살아 있는 AI 에게, 살아 있는 AI 하나는 남음', () => {
  const why = (people) => checkPeople(people);
  assert.equal(why([ME, AI]), null);
  assert.equal(why(DEFAULT_CONFIG.people), null);
  assert.equal(why([ME, AI, { id: 'lead', name: '팀장', kind: 'ai', color: '#64748B' }]), null);
  // 손으로 적은 옛 번호 · 이름 · CSS 색은 읽을 때 그대로(모양 규칙은 people 로 더하거나 바꿀 때만)
  assert.equal(why([ME, AI, { id: 'QA_1', name: '아주 긴 이름을 가진 검수 역할', kind: 'ai', color: 'rgb(0, 128, 96)' }]), null);
  assert.deepEqual([
    why([AI]),
    why([ME, { ...ME, id: 'you' }, AI]),
    why([ME, AI, { ...AI, color: 'role-2' }]),
    why([ME, { ...AI, name: ' ' }]),
    why([ME, { ...AI, color: 'role-7' }]),
    why([ME, { ...AI, color: 'red; background: url(x)' }]),
    why([ME, { ...AI, kind: 'bot' }]),
    why([ME, { ...AI, handover: 'plan' }]),
    why([ME, AI, { id: 'design', name: '디자이너', kind: 'ai', host: 'design' }]),
    why([ME, AI, { id: 'design', name: '디자이너', kind: 'ai', host: 'ai' }, { id: 'docs', name: '문서', kind: 'ai', host: 'design' }]),
    why([ME, AI, { id: 'design', name: '디자이너', kind: 'ai', handover: 'nobody' }]),
  ], [
    '사람 참여자는 me 하나여야 함',
    '사람 참여자는 me 하나여야 함',
    '참여자 번호가 겹침: ai',
    '참여자 ai의 이름이 빔',
    '참여자 ai의 색은 role-1 ~ role-6 이나 CSS 색',
    '참여자 ai의 색은 role-1 ~ role-6 이나 CSS 색',
    '참여자 ai의 kind는 human이나 ai',
    'AI 역할이 하나는 남아야 함',
    '역할 design을(를) 맡는 역할 design은(는) 맡긴 데가 없는 다른 AI 역할이어야 함',
    '역할 docs을(를) 맡는 역할 design은(는) 맡긴 데가 없는 다른 AI 역할이어야 함',
    '역할 design을(를) 넘겨받는 역할 nobody이(가) 없거나 이미 빠짐',
  ]);
});

test('자리: 쓰지 않은 가장 앞 자리(옛 번호 넷은 그 자리), 빼도 자리는 안 비고, 여섯이 차면 1부터 다시', () => {
  assert.equal(nextSlot([ME, AI]), 'role-2');
  assert.equal(nextSlot(DEFAULT_CONFIG.people), 'role-5');
  const six = [ME, ...[1, 2, 3, 4, 5, 6].map((n) => ({ id: `r${'x'.repeat(n)}`, name: `역할${n}`, kind: 'ai', color: `role-${n}` }))];
  assert.equal(nextSlot(six), 'role-1');
  assert.equal(nextSlot([...six, { id: 'seven', name: '일곱', kind: 'ai', color: 'role-1' }]), 'role-2');
  assert.equal(nextSlot([ME, { ...AI, handover: 'plan' }, { id: 'plan', name: '기획자', kind: 'ai' }]), 'role-3');
});

test('people add · rename · host: 자리를 매기고 기록은 config.changed {people: [전, 후]}(아무도 안 깨움). 틀리면 까닭', () => {
  const added = changePeople(fresh, { action: 'add', id: 'design', name: '디자이너' }, ctx('ai'));
  assert.deepEqual(added.answer.person, { id: 'design', name: '디자이너', kind: 'ai', color: 'role-2' });
  assert.deepEqual(added.config.people, [ME, AI, { id: 'design', name: '디자이너', kind: 'ai', color: 'role-2' }]);
  assert.deepEqual(added.events.map((e) => [e.type, e.ticket, e.by, e.to, e.wake, 'for' in e, e.data.people.map((list) => list.length)]),
    [['config.changed', null, 'ai', null, 'none', false, [2, 3]]]);
  let board = apply(fresh, added);
  assert.equal(eventLine({ seq: 9, ...added.events[0] }, board), 'openticket #9 config.changed - ai@cli :: AI: 설정 바꿈: 참여자 더함 디자이너(design)');

  const renamed = changePeople(board, { action: 'rename', id: 'design', name: ' 디자인 ' }, ctx('ai'));
  assert.equal(renamed.answer.person.name, '디자인');
  board = apply(board, renamed);
  assert.match(eventLine({ seq: 10, ...renamed.events[0] }, board), /설정 바꿈: 참여자 이름 디자이너 → 디자인\(design\)$/);
  const hosted = changePeople(board, { action: 'host', id: 'design', host: 'ai' }, ctx('ai'));
  assert.deepEqual(hosted.answer.person, { id: 'design', name: '디자인', kind: 'ai', color: 'role-2', host: 'ai' });
  board = apply(board, hosted);
  assert.deepEqual(rolesHeardBy(board.config, 'ai'), ['ai', 'design']);
  assert.match(eventLine({ seq: 11, ...hosted.events[0] }, board), /참여자 맡김 디자인\(design\) → AI$/);
  assert.equal(changePeople(board, { action: 'host', id: 'design', host: null }, ctx('ai')).answer.person.host, undefined);

  const sameInitial = changePeople(fresh, { action: 'add', id: 'agent', name: 'AI 도우미' }, ctx('ai'));
  assert.deepEqual(sameInitial.answer.sameInitial, ['ai']);
  assert.deepEqual([
    error(() => changePeople(board, { action: 'add', id: 'design', name: '또' }, ctx('ai'))),
    error(() => changePeople(board, { action: 'add', id: 'me', name: '나2' }, ctx('ai'))),
    error(() => changePeople(board, { action: 'add', id: 'Design', name: '디자인' }, ctx('ai'))),
    error(() => changePeople(board, { action: 'add', id: 'd', name: '디자인' }, ctx('ai'))),
    error(() => changePeople(board, { action: 'add', id: 'all', name: '모두' }, ctx('ai'))),
    error(() => changePeople(board, { action: 'add', id: 'qa', name: '열세 글자가 넘는 검수 담당자' }, ctx('ai'))),
    error(() => changePeople(board, { action: 'rename', id: 'design', name: '두\n줄' }, ctx('ai'))),
    error(() => changePeople(board, { action: 'rename', id: 'nobody', name: '누구' }, ctx('ai'))),
    error(() => changePeople(board, { action: 'host', id: 'ai', host: 'design' }, ctx('ai'))),
    error(() => changePeople(board, { action: 'fly', id: 'ai' }, ctx('ai'))),
  ], [
    ['invalid_field', '이미 있는 역할: design'],
    ['invalid_field', '역할 번호는 영어 소문자 2~16자, me · todo · doing · review · done · llm · api · all 은 못 씀: me'],
    ['invalid_field', '역할 번호는 영어 소문자 2~16자, me · todo · doing · review · done · llm · api · all 은 못 씀: Design'],
    ['invalid_field', '역할 번호는 영어 소문자 2~16자, me · todo · doing · review · done · llm · api · all 은 못 씀: d'],
    ['invalid_field', '역할 번호는 영어 소문자 2~16자, me · todo · doing · review · done · llm · api · all 은 못 씀: all'],
    ['invalid_field', '참여자 qa의 이름은 12자 안의 한 줄 글'],
    ['invalid_field', '참여자 design의 이름은 12자 안의 한 줄 글'],
    ['not_found', '없는 역할: nobody'],
    ['invalid_field', '역할 ai을(를) 맡는 역할 design은(는) 맡긴 데가 없는 다른 AI 역할이어야 함'],
    ['bad_request', 'action은 add, rename, host, remove, harness, about 가운데 하나'],
  ]);
});

test('역할 이름도 칸 · 단계 이름처럼 안 보이는 글자 · 조절 글자 · 방향 글자 · 줄 나눔 글자를 안 받음(더하기 · 이름 바꾸기, 까닭 name_format)', () => {
  const reason = (fn) => {
    try {
      fn();
    } catch (e) {
      return [e.code, e.details.reason, e.message];
    }
    return assert.fail('오류가 나야 함');
  };
  for (const name of ['\u200B', '\u200B\u200B', '목\u200B표', '\u202E목표', '목표\u0007', '목\u2028표', '목\u2029표', '\u3164', '두\t칸']) {
    for (const body of [{ action: 'add', id: 'design', name }, { action: 'rename', id: 'ai', name }]) {
      assert.deepEqual(reason(() => changePeople(fresh, body, ctx('me'))), ['invalid_field', 'name_format', `참여자 ${body.id}의 이름은 12자 안의 한 줄 글`], JSON.stringify(body));
    }
  }
  // 그림 글자에 붙는 U+FE0F 는 받음
  assert.equal(changePeople(fresh, { action: 'rename', id: 'ai', name: 'AI\u2B50\uFE0F' }, ctx('me')).answer.person.name, 'AI\u2B50\uFE0F');
});

test('people remove: 줄은 남기고 handover. 끝나지 않은 티켓의 담당을 옮기고(아무도 안 깨움), 마지막 AI · 맡고 있는 역할은 못 뺌. 같은 번호로 다시 더하면 handover 를 지움', () => {
  // 시연 보드: 법무(legal)는 T-14(할 일) 담당. 법무를 기획자에게 넘김
  const removed = changePeople(state, { action: 'remove', id: 'legal', to: 'plan' }, ctx('plan'));
  assert.deepEqual(removed.answer.person, { id: 'legal', name: '법무', kind: 'ai', handover: 'plan' });
  assert.deepEqual(removed.answer.moved, ['T-14']);
  assert.deepEqual(removed.tickets.map((t) => [t.id, t.owner]), [['T-14', 'plan']]);
  assert.deepEqual(removed.events.map((e) => [e.type, e.ticket, e.to, e.wake, e.data.from, e.data.to]),
    [['config.changed', null, null, 'none', undefined, undefined], ['ticket.assigned', 'T-14', null, 'none', 'legal', 'plan']]);
  const board = apply(state, removed);
  assert.match(eventLine({ seq: 9, ...removed.events[0] }, board), /설정 바꿈: 참여자 뺌 법무\(legal\) → 기획자$/);
  assert.deepEqual(rolesHeardBy(board.config, 'plan'), ['plan', 'legal']);

  // 끝난 티켓(T-9, 담당 기획자)은 그대로
  assert.deepEqual(changePeople(state, { action: 'remove', id: 'plan', to: 'web' }, ctx('web')).answer.moved, ['T-11', 'T-12']);
  const hosting = { ...fresh, config: { ...fresh.config, people: [ME, AI, { id: 'design', name: '디자이너', kind: 'ai', color: 'role-2', host: 'ai' }] } };
  assert.deepEqual([
    error(() => changePeople(fresh, { action: 'remove', id: 'ai', to: 'ai' }, ctx('ai'))),
    error(() => changePeople(hosting, { action: 'remove', id: 'ai', to: 'design' }, ctx('ai'))),
    error(() => changePeople(state, { action: 'remove', id: 'legal' }, ctx('plan'))),
    error(() => changePeople(board, { action: 'remove', id: 'legal', to: 'plan' }, ctx('plan'))),
  ], [
    ['invalid_field', '마지막 AI 역할은 뺄 수 없음'],
    ['invalid_field', 'ai은(는) 다른 역할을 맡고 있음: design. 먼저 people host 로 옮겨 주세요'],
    ['invalid_field', '넘겨받을 역할을 --to 로 밝혀 주세요'],
    ['invalid_field', '이미 뺀 역할: legal'],
  ]);
  const back = changePeople(board, { action: 'add', id: 'legal', name: '법무' }, ctx('plan'));
  assert.deepEqual(back.answer.person, { id: 'legal', name: '법무', kind: 'ai' });
});

// 화면(보드 설정)도 POST /api/people 를 부름(사람 me). 틀리면 details.reason 의 까닭 이름으로 화면이 자기 글을 고름(규격 Ⅴ-1 의 표)
test('POST /api/people 를 화면처럼 부르면 me 의 config.changed. 틀리면 까닭마다 details.reason 의 이름이 답에 실림, 글은 명령의 글 그대로', async () => {
  const dir = join(await tempDir(), 'openticket');
  await initBoard(dir);
  const server = await startServer({ dir, port: 0 });
  try {
    const call = (method, path, body) => fetch(`http://127.0.0.1:${server.port}${path}`, {
      method, headers: { 'content-type': 'application/json', 'x-openticket-via': 'browser' }, body: body && JSON.stringify(body),
    }).then((r) => r.json());
    const why = async (body) => {
      const { error } = await call('POST', '/api/people', body);
      return [error.code, error.details.reason, error.details.field];
    };
    // 새 보드는 AI 하나: 마지막 AI 역할은 못 뺌
    assert.deepEqual(await why({ action: 'remove', id: 'ai', to: 'ai' }), ['invalid_field', 'last_ai', 'people']);
    // 판: design 은 ai 가 대신 받고(ai 가 design 을 맡음), qa 는 뺀 역할
    for (const body of [{ action: 'add', id: 'design', name: '디자인', host: 'ai' }, { action: 'add', id: 'qa', name: '검수' }, { action: 'remove', id: 'qa', to: 'ai' }]) {
      assert.equal((await call('POST', '/api/people', body)).ok, true, JSON.stringify(body));
    }
    const added = (await call('GET', '/api/events')).data.find((e) => e.type === 'config.changed');
    assert.deepEqual([added.by, added.via, added.to, added.wake], ['me', 'browser', null, 'none']);

    const cases = [
      ['id_format', { action: 'add', id: 'Design', name: '디자인' }],
      ['id_format', { action: 'add', id: 'd', name: '디' }],
      ['id_reserved', { action: 'add', id: 'all', name: '모두' }],
      ['id_taken', { action: 'add', id: 'design', name: '또' }],
      ['name_format', { action: 'add', id: 'dev', name: '열세 글자가 넘는 개발 담당자' }],
      ['name_format', { action: 'rename', id: 'design', name: '두\n줄' }],
      ['host_invalid', { action: 'add', id: 'dev', name: '개발', host: 'design' }],
      ['host_invalid', { action: 'host', id: 'design', host: 'design' }],
      ['host_invalid', { action: 'host', id: 'design', host: 'qa' }],
      ['hosting', { action: 'host', id: 'ai', host: 'design' }],
      ['hosting', { action: 'remove', id: 'ai', to: 'design' }],
      ['id_removed', { action: 'rename', id: 'qa', name: '검수' }],
      ['handover_missing', { action: 'remove', id: 'design' }],
      ['handover_invalid', { action: 'remove', id: 'design', to: 'qa' }],
      ['handover_invalid', { action: 'remove', id: 'design', to: 'me' }],
    ];
    for (const [reason, body] of cases) assert.deepEqual(await why(body), ['invalid_field', reason, 'people'], JSON.stringify(body));
    for (const id of ['nobody', 'me']) assert.deepEqual(await why({ action: 'rename', id, name: '누구' }), ['not_found', 'id_unknown', undefined]);
    // 몸통의 모양이 틀린 것에는 까닭 이름이 없음
    assert.deepEqual(await why({ action: 'fly', id: 'ai' }), ['bad_request', undefined, undefined]);
    // 글은 명령의 글 그대로
    assert.equal((await call('POST', '/api/people', { action: 'remove', id: 'design' })).error.message, '넘겨받을 역할을 --to 로 밝혀 주세요');
  } finally {
    await server.close();
  }
});

test('바꾸기 전의 참여자가 이미 틀린 설정(손으로 고침, 서버 없이 친 명령)이면 까닭 이름은 people_invalid', () => {
  const broken = { ...fresh, config: { ...fresh.config, people: [ME, AI, { ...AI, id: 'plan' }, { ...AI, id: 'plan', name: '또' }] } };
  assert.throws(() => changePeople(broken, { action: 'rename', id: 'ai', name: '에이아이' }, ctx('ai')),
    (e) => e.code === 'invalid_field' && e.details.reason === 'people_invalid' && e.message === '참여자 번호가 겹침: plan');
});

// 역할의 하는 일(about) · 역할 정의(harness)(규격 Ⅳ-1): 둘 다 선택 칸. 역할 정의는 쓰는 사람의 에이전트 · 스킬 이름만(정의의 글은 안 실음)
test('역할 정의는 이름 꼴만: 앞뒤 빈칸과 맨 앞의 @agent- 나 / 나 @ 하나를 빼고 받음. 경로 · 점 · 빈칸 · 대문자 · 64자 넘는 이름은 null', () => {
  const taken = ['researcher-agent', '/researcher-agent', '@researcher-agent', '  team-planner  ', 'figcraft', 'plugin:skill-name', 'a', '2d', 'x'.repeat(64),
    '@agent-researcher-agent', ' @agent-team-qa '];
  assert.deepEqual(taken.map(harnessOf), ['researcher-agent', 'researcher-agent', 'researcher-agent', 'team-planner', 'figcraft', 'plugin:skill-name', 'a', '2d', 'x'.repeat(64),
    'researcher-agent', 'team-qa']);
  const refused = ['Researcher', '.claude/agents/x.md', 'agents/x', '../x', '~/x', 'x.md', 'a b', 'a--b', '-a', 'a-', 'a:b:c', ':a', 'a:',
    '//x', '/@x', 'x'.repeat(65), '', '  ', '/', 'é', 'a_b', 'a\nb', 5, {}, ['a'], null, '@agent-', '@agent-Upper', '/@agent-x'];
  assert.deepEqual(refused.map(harnessOf), refused.map(() => null));
});

test('하는 일은 앞뒤 빈칸을 뺀 한 줄 1~60자: 줄바꿈 · 조절 · 안 보이는 · 방향을 바꾸는 글자가 들면 null', () => {
  assert.deepEqual(['화면 시안을 그림', '  화면 디자인과 문구  ', '가'.repeat(60), '👍'.repeat(60), '끝에 줄바꿈\n', '좋아요 \u2764\uFE0F'].map(aboutOf),
    ['화면 시안을 그림', '화면 디자인과 문구', '가'.repeat(60), '👍'.repeat(60), '끝에 줄바꿈', '좋아요 \u2764\uFE0F']);
  const refused = ['', '   ', '가'.repeat(61), 'a\nb', 'a\rb', 'a\tb', 'a\u0000b', 'a\u200Bb', 'a\u200Db', 'a\u202Eb', 'a\u2066b', 'a\u2028b',
    'a\u3164b', 'a\u00ADb', 'a\uFEFFb', 'a\uD800b', 'a\u034Fb', 'a\u17B4b', 'a\u17B5b', 'a\u2800b', 'a\uFE00b', 'a\uFE0Eb',
    'a\u{E0100}b', 'a\u{E01EF}b', 5, {}, null];
  assert.deepEqual(refused.map(aboutOf), refused.map(() => null));
});

test('설정을 읽을 때 하는 일 · 역할 정의가 꼴에 안 맞으면 그 칸만 빼고 나머지는 그대로(보드는 그대로 뜸)', async () => {
  const design = { id: 'design', name: '디자인', kind: 'ai', color: 'role-2' };
  const people = [ME, { ...AI, harness: '/team-lead', about: '  전체를 봄 ' }, { ...design, harness: '../x.md', about: '두\n줄' },
    { id: 'qa', name: '검수', kind: 'ai', harness: 'Upper', about: '가'.repeat(61) }, { id: 'docs', name: '문서', kind: 'ai', harness: ['a'], about: { text: 'x' } }];
  assert.deepEqual(cleanPeople(people), [ME, { ...AI, harness: 'team-lead', about: '전체를 봄' }, design, { id: 'qa', name: '검수', kind: 'ai' }, { id: 'docs', name: '문서', kind: 'ai' }]);
  assert.equal(cleanPeople(people)[0], ME);
  assert.equal(cleanPeople('people'), 'people');

  const dir = join(await tempDir(), 'openticket');
  await initBoard(dir);
  const config = JSON.parse(await readFile(join(dir, 'config.json'), 'utf8'));
  await writeFile(join(dir, 'config.json'), JSON.stringify({ ...config, people }));
  const read = await readConfig(dir);
  assert.deepEqual(read.people, cleanPeople(people));
  assert.equal(checkConfig(read), null);
});

test('people add 의 두 칸, action harness · about 로 바꾸고 null 이면 지움. 기록은 config.changed(아무도 안 깨움), 되살리면 몸통의 값으로', () => {
  const added = changePeople(fresh, { action: 'add', id: 'design', name: '디자인', harness: '/researcher-agent', about: ' 화면 시안을 그림 ' }, ctx('ai'));
  assert.deepEqual(added.answer.person, { id: 'design', name: '디자인', kind: 'ai', color: 'role-2', harness: 'researcher-agent', about: '화면 시안을 그림' });
  let board = apply(fresh, added);
  const line = (result, seq) => eventLine({ seq, ...result.events[0] }, apply(board, result));

  const harness = changePeople(board, { action: 'harness', id: 'design', harness: '@team-designer' }, ctx('ai'));
  assert.equal(harness.answer.person.harness, 'team-designer');
  assert.deepEqual(harness.events.map((e) => [e.type, e.to, e.wake, 'for' in e]), [['config.changed', null, 'none', false]]);
  assert.match(line(harness, 9), /설정 바꿈: 참여자 역할 정의 디자인\(design\) → team-designer$/);
  const noHarness = changePeople(board, { action: 'harness', id: 'design', harness: null }, ctx('ai'));
  assert.deepEqual([Object.hasOwn(noHarness.answer.person, 'harness'), noHarness.answer.person.about], [false, '화면 시안을 그림']);
  assert.match(line(noHarness, 10), /참여자 역할 정의 지움 디자인\(design\)$/);
  const about = changePeople(board, { action: 'about', id: 'design', about: '화면 디자인과 문구' }, ctx('ai'));
  assert.equal(about.answer.person.about, '화면 디자인과 문구');
  assert.match(line(about, 11), /참여자 하는 일 바꿈 디자인\(design\)$/);
  const noAbout = changePeople(board, { action: 'about', id: 'design' }, ctx('ai'));
  assert.deepEqual([Object.hasOwn(noAbout.answer.person, 'about'), noAbout.answer.person.harness], [false, 'researcher-agent']);
  assert.match(line(noAbout, 12), /참여자 하는 일 지움 디자인\(design\)$/);

  // 뺀 번호로 다시 더하면 두 칸도 몸통의 것(없으면 지움)
  board = apply(board, changePeople(board, { action: 'remove', id: 'design', to: 'ai' }, ctx('ai')));
  assert.deepEqual(changePeople(board, { action: 'add', id: 'design', name: '디자인' }, ctx('ai')).answer.person, { id: 'design', name: '디자인', kind: 'ai', color: 'role-2' });
  assert.equal(changePeople(board, { action: 'add', id: 'design', name: '디자인', about: '다시' }, ctx('ai')).answer.person.about, '다시');
});

test('같은 값으로 다시 바꾸면(이름 · 맡기기 · 역할 정의 · 하는 일) 설정도 기록도 없이 답만: 답의 before 와 person 이 같음. 역할 정의 · 하는 일이 이 컴퓨터에서 저장한 값이 아니면 기록 하나(kept)', () => {
  const design = { id: 'design', name: '디자인', kind: 'ai', color: 'role-2', host: 'ai', harness: 'researcher-agent', about: '화면 시안을 그림' };
  const board = { ...fresh, config: { ...fresh.config, people: [ME, AI, design, { id: 'docs', name: '문서', kind: 'ai', color: 'role-3' }] } };
  for (const body of [
    { action: 'rename', id: 'design', name: ' 디자인 ' }, { action: 'host', id: 'design', host: 'ai' }, { action: 'host', id: 'docs', host: null },
    { action: 'harness', id: 'design', harness: '/researcher-agent' }, { action: 'about', id: 'design', about: '화면 시안을 그림 ' },
    { action: 'harness', id: 'docs', harness: null }, { action: 'about', id: 'docs' },
  ]) {
    const same = changePeople(board, body, ctx('ai'));
    const name = JSON.stringify(body);
    // 이 판에는 기록이 없어(파일에 있던 값) design 의 두 칸을 다시 저장하면 그 칸을 정한 기록 하나
    const kept = body.id === 'design' && (body.action === 'harness' || body.action === 'about') ? body.action : undefined;
    assert.deepEqual([Object.hasOwn(same, 'config'), same.events.map((e) => [e.type, e.data.kept]), same.tickets, same.answer.kept],
      [false, kept ? [['config.changed', { id: 'design', field: kept }]] : [], [], kept], name);
    assert.deepEqual(same.answer.person, same.answer.before, name);
    assert.deepEqual(same.answer.people, board.config.people, name);
  }
});

test('하는 일 · 역할 정의가 틀리면 아무것도 안 바뀌고 까닭: harness_format(받은 값을 한 줄로 보임) · about_format', () => {
  const board = apply(fresh, changePeople(fresh, { action: 'add', id: 'design', name: '디자인' }, ctx('ai')));
  const harnessProblem = (value) => `역할 정의는 이름만 적어 주세요(영어 소문자 · 숫자 · '-', 64자 안. 경로와 점은 못 써요): ${value}`;
  const reason = (fn) => {
    try {
      fn();
    } catch (e) {
      return [e.code, e.details.reason, e.message];
    }
    return assert.fail('오류가 나야 함');
  };
  assert.deepEqual([
    reason(() => changePeople(fresh, { action: 'add', id: 'design', name: '디자인', harness: '.claude/agents/x.md' }, ctx('ai'))),
    reason(() => changePeople(fresh, { action: 'add', id: 'design', name: '디자인', about: '두\n줄' }, ctx('ai'))),
    reason(() => changePeople(board, { action: 'harness', id: 'design', harness: 'Researcher' }, ctx('ai'))),
    reason(() => changePeople(board, { action: 'harness', id: 'design', harness: '~/agents\n/x' }, ctx('ai'))),
    reason(() => changePeople(board, { action: 'harness', id: 'design', harness: 5 }, ctx('ai'))),
    reason(() => changePeople(board, { action: 'harness', id: 'design', harness: { toString: 'x' } }, ctx('ai'))),
    reason(() => changePeople(board, { action: 'about', id: 'design', about: { toString: 'x' } }, ctx('ai'))),
    reason(() => changePeople(board, { action: 'about', id: 'design', about: '가'.repeat(61) }, ctx('ai'))),
    reason(() => changePeople(board, { action: 'about', id: 'design', about: 'a\u202Eb' }, ctx('ai'))),
    reason(() => changePeople(board, { action: 'harness', id: 'nobody', harness: 'x' }, ctx('ai'))),
  ], [
    ['invalid_field', 'harness_format', harnessProblem('.claude/agents/x.md')],
    ['invalid_field', 'about_format', '하는 일은 60자 안의 한 줄 글'],
    ['invalid_field', 'harness_format', harnessProblem('Researcher')],
    ['invalid_field', 'harness_format', harnessProblem('~/agents /x')],
    ['invalid_field', 'harness_format', harnessProblem('5')],
    ['invalid_field', 'harness_format', harnessProblem('{"toString":"x"}')],
    ['invalid_field', 'about_format', '하는 일은 60자 안의 한 줄 글'],
    ['invalid_field', 'about_format', '하는 일은 60자 안의 한 줄 글'],
    ['invalid_field', 'about_format', '하는 일은 60자 안의 한 줄 글'],
    ['not_found', 'id_unknown', '없는 역할: nobody'],
  ]);
  // 받은 값은 80자까지, 못 넣는 글자는 빼고 보임
  assert.equal(reason(() => changePeople(board, { action: 'harness', id: 'design', harness: `a\u202E${'b'.repeat(100)}` }, ctx('ai')))[2], harnessProblem(`a${'b'.repeat(78)}…`));
  // 이름 바꾸기에 실린 두 칸은 보지 않음(그 일의 칸이 아님)
  assert.equal(changePeople(board, { action: 'rename', id: 'design', name: '디자이너', harness: 'Upper' }, ctx('ai')).answer.person.name, '디자이너');
});

test('POST /api/people 의 두 칸: 보드 답 · 화면 줄(config)의 people 에 실리고, 틀리면 details.reason 이 harness_format · about_format', async () => {
  const dir = join(await tempDir(), 'openticket');
  await initBoard(dir);
  const server = await startServer({ dir, port: 0 });
  const base = `http://127.0.0.1:${server.port}`;
  const stop = new AbortController();
  const stream = await fetch(`${base}/api/stream`, { signal: AbortSignal.any([stop.signal, AbortSignal.timeout(5000)]) });
  try {
    const call = (method, path, body) => fetch(base + path, {
      method, headers: { 'content-type': 'application/json', 'x-openticket-via': 'browser' }, body: body && JSON.stringify(body),
    }).then((r) => r.json());
    const added = await call('POST', '/api/people', { action: 'add', id: 'design', name: '디자인', harness: '/researcher-agent', about: '화면 시안을 그림' });
    const design = { id: 'design', name: '디자인', kind: 'ai', color: 'role-2', harness: 'researcher-agent', about: '화면 시안을 그림' };
    assert.deepEqual(added.data.person, design);
    assert.deepEqual((await call('GET', '/api/board')).data.people.at(-1), design);
    // 서버가 쓴 설정을 다시 읽어도 손으로 고친 것(file.changed)으로 치지 않음(설정을 읽을 때 칸 차례가 그대로)
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.deepEqual((await call('GET', '/api/events')).data.map((e) => e.type), ['config.changed']);
    // 화면 줄의 config 에도 같은 줄
    const reader = stream.body.getReader();
    let text = '';
    while (!text.includes('"kind":"config"')) {
      const { done, value } = await reader.read();
      if (done) break;
      text += new TextDecoder().decode(value);
    }
    const config = text.split('\n').filter((l) => l.startsWith('data: ')).map((l) => JSON.parse(l.slice(6))).find((m) => m.kind === 'config');
    assert.deepEqual(config.config.people.at(-1), design);

    const why = async (body) => {
      const { error } = await call('POST', '/api/people', body);
      return [error.code, error.details.reason, error.details.field];
    };
    for (const harness of ['.claude/agents/x.md', 'Upper', 'a b', '~/x', 'x'.repeat(65), 'a:b:c', { toString: 'x' }]) {
      assert.deepEqual(await why({ action: 'harness', id: 'design', harness }), ['invalid_field', 'harness_format', 'people'], JSON.stringify(harness));
    }
    for (const about of ['가'.repeat(61), 'a\u202Eb', '두\n줄', '   ', { toString: 'x' }]) {
      assert.deepEqual(await why({ action: 'about', id: 'design', about }), ['invalid_field', 'about_format', 'people'], JSON.stringify(about));
    }
    assert.deepEqual(await why({ action: 'add', id: 'dev', name: '개발', harness: 'x.md' }), ['invalid_field', 'harness_format', 'people']);
    assert.deepEqual(await why({ action: 'harness', id: 'nobody', harness: 'x' }), ['not_found', 'id_unknown', undefined]);
    assert.deepEqual(await why({ action: 'fly', id: 'design' }), ['bad_request', undefined, undefined]);
    // 같은 값으로 두 번: 답은 둘 다 성공, 기록은 한 줄만
    const count = async () => (await call('GET', '/api/events')).data.length;
    const before = await count();
    for (const body of [{ action: 'about', id: 'design', about: '하는 일 새로' }, { action: 'about', id: 'design', about: '하는 일 새로' }]) assert.equal((await call('POST', '/api/people', body)).ok, true);
    assert.equal(await count(), before + 1);
    // 지움(null)
    assert.equal(Object.hasOwn((await call('POST', '/api/people', { action: 'harness', id: 'design', harness: null })).data.person, 'harness'), false);
    assert.equal(Object.hasOwn((await call('POST', '/api/people', { action: 'about', id: 'design', about: null })).data.person, 'about'), false);
    assert.deepEqual(JSON.parse(await readFile(join(dir, 'config.json'), 'utf8')).people.at(-1), { id: 'design', name: '디자인', kind: 'ai', color: 'role-2' });
  } finally {
    stop.abort();
    await server.close();
  }
});
