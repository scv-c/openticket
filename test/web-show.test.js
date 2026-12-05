import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHOWS, showOf, showUrl, keepInTree } from '../web/model.js';

// 상태로 거르기(일정의 칩 넷 · 보드의 마감 지남, 주소 ?show=): 정해 둔 낱말만 받고, 고른 것은 주소에만 남기며, 거른 뒤에도 나무가 끊기지 않음

test('주소의 거르기: 정해 둔 낱말만 받고 없거나 그 밖의 값은 전체. 보드는 마감 지남 하나만', () => {
  assert.deepEqual(SHOWS, ['all', 'open', 'done', 'late']);
  assert.deepEqual(['', '?show=open', '?show=done', '?show=late', '?show=all', '?session=s1&show=late'].map((search) => showOf(search)),
    ['all', 'open', 'done', 'late', 'all', 'late']);
  // 대소문자 · 빈칸 · 물려받는 이름 · 마크업 · 빈 값 · 둘을 이은 값은 전체(화면에 그대로 찍지 않음)
  for (const search of ['?show=LATE', '?show=late%20', '?show=', '?show', '?show=__proto__', '?show=constructor', '?show=%3Cb%3Elate%3C/b%3E', '?show=open,late']) {
    assert.equal(showOf(search), 'all', search);
  }
  assert.deepEqual(['?show=late', '?show=open', '?show=done', ''].map((search) => showOf(search, ['all', 'late'])), ['late', 'all', 'all', 'all']);
});

test('거르기를 담은 주소: 고른 낱말을 show 칸에, 전체면 칸을 빼고, 다른 칸(session)과 # 은 그대로', () => {
  const at = 'http://127.0.0.1:4871';
  assert.equal(showUrl(`${at}/gantt.html`, 'late'), '/gantt.html?show=late');
  assert.equal(showUrl(`${at}/gantt.html?session=s1`, 'done'), '/gantt.html?session=s1&show=done');
  assert.equal(showUrl(`${at}/gantt.html?show=open&session=s1#tour`, 'late'), '/gantt.html?show=late&session=s1#tour');
  assert.equal(showUrl(`${at}/gantt.html?session=s1&show=open#tour`, 'all'), '/gantt.html?session=s1#tour');
  assert.equal(showUrl(`${at}/index.html?show=late`, 'all'), '/index.html');
  // 만든 주소를 다시 읽으면 같은 것
  for (const show of SHOWS) assert.equal(showOf(new URL(showUrl(`${at}/gantt.html?session=s1`, show), at).search), show);
});

test('나무 거르기: 맞는 티켓과 그 위 상위 일(맥락)만 남고, 맞는 것 아래의 하위와 옆 가지는 빠짐', () => {
  const node = (id) => ({ id });
  // M-1 아래 T-1 · T-7, T-1 아래 T-2, T-2 아래 T-21 · T-22, T-7 아래 T-71
  const kids = new Map([[null, [node('M-1')]], ['M-1', [node('T-1'), node('T-7')]], ['T-1', [node('T-2')]], ['T-2', [node('T-21'), node('T-22')]], ['T-7', [node('T-71')]]]);
  const keep = (...ids) => [...keepInTree(kids, (ticket) => ids.includes(ticket.id))].sort();
  assert.deepEqual(keep('T-22'), ['M-1', 'T-1', 'T-2', 'T-22']);
  assert.deepEqual(keep('T-7'), ['M-1', 'T-7'], '맞는 상위 일의 하위는 맞을 때만');
  assert.deepEqual(keep('T-21', 'T-71'), ['M-1', 'T-1', 'T-2', 'T-21', 'T-7', 'T-71']);
  assert.deepEqual(keep('M-1'), ['M-1']);
  assert.deepEqual(keep(), []);
  assert.equal(keep('M-1', 'T-1', 'T-2', 'T-21', 'T-22', 'T-7', 'T-71').length, 7);
  // 나무가 비었거나 맨 위만 있어도 됨
  assert.deepEqual([...keepInTree(new Map([[null, [node('T-9')]]]), () => true)], ['T-9']);
  assert.deepEqual([...keepInTree(new Map(), () => true)], []);
});
