import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isoDate, shortDate, dueLabel, countOf, timeLabel } from '../web/model.js';
import { setLang } from '../web/i18n.js';

// 화면 모듈을 노드에서 부르려고 브라우저에만 있는 둘을 흉내(주소 · 움직임 줄이기 설정)
globalThis.location ??= new URL('http://127.0.0.1/index.html');
globalThis.matchMedia ??= () => ({ matches: false });
const { commentHtml } = await import('../web/thread.js');
const { pinHtml, pinLabel } = await import('../web/marks.js');
const { fromFileTag } = await import('../web/ui.js');
const api = await import('../web/api.js');

// 서버가 준 날짜 · 때 · 수 칸은 보드 파일에서 온 값이라 꼴이 다를 수 있음. 꼴이 다른 값들
const ODD = ['2026-12-<b>05</b>', '12" title="x', '<i>3</i>', '1"><img src=x>', ['2026-12-05', '<b>'], { n: 1 }, -1, 1.5, '', null, undefined];
const NOW = new Date('2026-12-03T09:00:00+09:00');
const person = (id) => ({ id, name: id, short: 'A', color: '#000000' });

test('화면이 날짜와 번호 칸을 꼴을 보고 그림: 날짜 · 때', () => {
  assert.equal(isoDate('2026-12-05'), '2026-12-05');
  assert.equal(isoDate('2026-12-03T09:00:00+09:00'), '2026-12-03T09:00:00+09:00');
  assert.deepEqual([shortDate('2026-12-05'), shortDate('2026-12-03T09:00:00.000Z'), shortDate(null)], ['12-05', '12-03', '없음']);
  assert.deepEqual(dueLabel('2026-12-05', '2026-12-03'), { text: '12-05 · 2일 남음', when: '2일 남음', late: false });
  assert.equal(timeLabel('2026-12-03T08:30:00+09:00', NOW), '30분 전');
  for (const value of ODD) {
    assert.equal(isoDate(value), null);
    assert.equal(shortDate(value), '없음');
    assert.equal(dueLabel(value, '2026-12-03'), null);
    assert.doesNotMatch(timeLabel(value, NOW), /[<>"]/);
  }
});

// 꼴은 맞지만 달력에 없는 날(손으로 고친 티켓 파일): 날짜가 아닌 값과 같이 그림(날 수 셈이 NaN 이 되지 않게)
test('화면이 날짜 칸을 달력으로 봄: 13월 · 2월 30일처럼 달력에 없는 날은 날짜가 아닌 값과 같이', () => {
  for (const value of ['2026-13-45', '2026-02-30', '2025-02-29', '2026-04-31', '2026-00-10', '2026-12-00', '2026-13-45T09:00:00+09:00']) {
    assert.equal(isoDate(value), null, value);
    assert.equal(shortDate(value), '없음', value);
    assert.equal(dueLabel(value, '2026-12-03'), null, value);
  }
  assert.equal(isoDate('2024-02-29'), '2024-02-29');
  assert.deepEqual(dueLabel('2028-02-29', '2028-02-27'), { text: '02-29 · 2일 남음', when: '2일 남음', late: false });
});

test('화면이 날짜와 번호 칸을 꼴을 보고 그림: 개수 · 번호', () => {
  assert.deepEqual([countOf(0), countOf(3), countOf('4')], [0, 3, 4]);
  for (const value of ODD) assert.equal(countOf(value), 0);
});

// 보드 파일의 JSON 값은 글이나 수로 바뀌지 않는 것일 수도 있음(제 칸에 toString · valueOf 가 든 객체 등)
test('화면이 수 · 때 칸을 꼴을 보고 그림: 글이나 수로 바뀌지 않는 값도 던지지 않고 없는 값으로', () => {
  for (const value of [JSON.parse('{"toString":1,"valueOf":1}'), JSON.parse('[{"toString":1}]')]) {
    assert.equal(countOf(value), 0);
    assert.equal(timeLabel(value, NOW), '');
    assert.equal(shortDate(value), '없음');
  }
});

test('화면이 날짜와 번호 칸을 꼴을 보고 그림: 댓글 한 건 · 핀', () => {
  // 바른 값은 전과 같게
  const plain = commentHtml({ n: 3, by: 'plan', at: '2026-12-03T08:30:00+09:00', text: '본문', to: [], intent: 'note' }, person);
  assert.match(plain, /data-n="3"/);
  assert.match(pinHtml(person('plan'), 4, 1), /<\/span>4<span class="mark">!<\/span>$/);
  assert.equal(pinLabel(4, 1), '댓글 4개, 안 읽음 1개');
  // 카드 · 줄의 핀: 번호와 수 사이를 쉼표로 끊음(읽어 줄 때 'T-14 1 comment' 로 붙지 않게)
  assert.equal(pinLabel(1, 0, 'T-14'), 'T-14, 댓글 1개');
  assert.equal(pinLabel(4, 1, 'T-14'), 'T-14, 댓글 4개, 안 읽음 1개');
  setLang('en');
  try {
    assert.deepEqual([pinLabel(1, 0, 'T-14'), pinLabel(4, 1, 'T-14')], ['T-14, 1 comment', 'T-14, 4 comments, 1 unread']);
  } finally {
    setLang('ko');
  }
  // 꼴이 다른 값은 글로만 남고 마크업이 되지 않음(값 속의 태그 · 따옴표가 그대로 나오지 않음)
  const raw = /<b>05|<i>3|<img|title="x/;
  for (const value of ODD) {
    const html = commentHtml({ n: value, by: 'plan', at: value, text: '본문', to: [], intent: 'note' }, person);
    assert.doesNotMatch(html, raw);
    assert.doesNotMatch(`${pinHtml(person('plan'), value, value)}${pinLabel(value, value)}`, raw);
  }
});

// 파일에만 있던 글: 서버가 댓글 · 요청에 싣는 origin: 'file'. 칸이 없으면(이 컴퓨터의 화면 · 명령에서 받은 글, 칸을 모르는 서버) 딱지 없음
test('파일에 있던 댓글 · 요청에는 작은 딱지(내 차례의 종류 딱지와 같은 모양)와 풀이, 칸이 없거나 다른 값이면 없음', () => {
  const tag = '<span class="kind-tag" title="이 컴퓨터의 화면이나 명령에서 받은 글이 아니에요">파일에 있던 글</span>';
  const comment = { n: 1, by: 'me', at: '2026-12-03T08:30:00+09:00', text: '본문', to: ['plan'], intent: 'ask' };
  assert.ok(commentHtml({ ...comment, origin: 'file' }, person).includes(tag));
  assert.ok(!commentHtml(comment, person).includes('kind-tag'));
  assert.equal(fromFileTag({ kind: 'answer', origin: 'file' }), tag);
  for (const item of [{ kind: 'answer' }, { origin: 'local' }, { origin: ['file'] }, null, undefined]) assert.equal(fromFileTag(item), '', JSON.stringify(item));
});

// 티켓 제목은 그리는 곳이 많아 받은 답에서 한 번 안 보이는 글자 · 방향을 바꾸는 글자를 뺌(서버의 목록). 제목 말고 다른 글은 그대로
test('받은 답의 티켓 제목에서 안 보이는 글자를 뺌: 보드의 카드, 티켓 한 장, 고치기 · 옮기기의 답', async () => {
  const bent = '\u202E약관\u200B 검토';
  const ticket = { id: 'T-1', title: bent, comments: [{ n: 1, text: '본문\u200B' }] };
  const answers = { '/api/board': { tickets: [{ id: 'T-1', title: bent }], people: [] }, '/api/tickets/T-1': ticket, '/api/events?ticket=T-1': [] };
  const saved = globalThis.fetch;
  globalThis.fetch = async (path, { method }) => ({ status: 200, json: async () => ({ ok: true, data: method === 'GET' ? answers[path] : { ticket, changes: [] } }) });
  try {
    assert.equal((await api.getBoard()).tickets[0].title, '약관 검토');
    const one = await api.getTicket('T-1');
    assert.deepEqual([one.title, one.comments[0].text], ['약관 검토', '본문\u200B']);
    assert.equal((await api.patchTicket('T-1', { due: null })).ticket.title, '약관 검토');
    assert.equal((await api.moveTicket('T-1', { status: 'done' })).ticket.title, '약관 검토');
    assert.deepEqual(await api.getEvents('T-1'), []);
    assert.equal(ticket.title, bent, '받은 답 자체는 바꾸지 않음');
  } finally {
    globalThis.fetch = saved;
  }
});
