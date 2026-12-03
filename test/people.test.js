import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { changePeople, checkPeople, nextSlot, rolesHeardBy } from '../src/core/people.js';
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
    ['bad_request', 'action은 add, rename, host, remove 가운데 하나'],
  ]);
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
