import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shareStream } from '../web/stream.js';

// 화면의 실시간 줄 나눠 쓰기(web/stream.js): 같은 주소의 탭들이 줄 하나만 열고(Web Locks 로 뽑힌 이끄는 탭),
// 받은 것을 BroadcastChannel 로 나눔. 이끄는 탭이 떠나거나 숨으면 다음 탭이 마지막 이벤트 번호부터 이어받음.
// Node 의 BroadcastChannel · navigator.locks 를 그대로 쓰고, 서버 줄(fetch)과 탭의 pagehide · 숨김만 흉내 냄
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, what) {
  for (let waited = 0; !check(); waited += 10) {
    if (waited > 3000) assert.fail(`기다려도 안 됨: ${what}`);
    await sleep(10);
  }
}

// 서버 줄 흉내: fetch 한 번에 줄 하나. push 로 SSE 한 덩이를 흘리고, 탭이 줄을 놓으면 aborted
const calls = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, { headers, signal }) => {
  let controller;
  const body = new ReadableStream({ start(c) { controller = c; } });
  const call = { url, headers, aborted: false, push: (text) => controller.enqueue(new TextEncoder().encode(text)) };
  signal?.addEventListener('abort', () => {
    call.aborted = true;
    controller.error(new DOMException('aborted', 'AbortError'));
  });
  calls.push(call);
  return new Response(body, { status: 200 });
};
const frame = (message, id) => `${id ? `id: ${id}\n` : ''}data: ${JSON.stringify(message)}\n\n`;
const event = (seq) => frame({ kind: 'event', event: { seq, type: 'ticket.moved' } }, seq);

// 탭 하나 흉내: shareStream 은 그 순간의 addEventListener(pagehide) 와 document(숨김)를 쥐므로 탭마다 제 것을 끼워 둠.
// 연 탭은 시험이 끝나면(실패해도) 모두 떠나게 함: 채널 · 잠금이 남으면 프로세스가 안 끝남
function tabsFor(t) {
  const opened = [];
  t.after(() => opened.forEach((tab) => tab.leave()));
  return function openTab() {
    const page = new EventTarget();
    const doc = Object.assign(new EventTarget(), { hidden: false });
    globalThis.addEventListener = page.addEventListener.bind(page);
    globalThis.document = doc;
    const got = { messages: [], live: [] };
    shareStream({ 'X-Openticket-Via': 'browser' }, (message) => got.messages.push(message), (live) => got.live.push(live));
    delete globalThis.addEventListener;
    delete globalThis.document;
    const tab = {
      got,
      leave: () => page.dispatchEvent(new Event('pagehide')),
      hide: (hidden) => { doc.hidden = hidden; doc.dispatchEvent(new Event('visibilitychange')); },
      seqs: () => got.messages.filter((m) => m.kind === 'event').map((m) => m.event.seq),
    };
    opened.push(tab);
    return tab;
  };
}
test.after(() => { globalThis.fetch = realFetch; });

test('같은 주소의 탭 셋이 줄 하나를 나눠 받고, 이끄는 탭이 떠나면 다음 탭이 마지막 번호부터 이어받음', async (t) => {
  const openTab = tabsFor(t);
  const first = calls.length;
  const tabs = [openTab(), openTab(), openTab()];
  await until(() => calls.length === first + 1, '첫 탭이 줄을 엶');
  await sleep(50);
  assert.equal(calls.length, first + 1, '줄은 하나');
  calls.at(-1).push(frame({ kind: 'hello', spec: 2, lastSeq: 4 }) + event(5) + event(6));
  await until(() => tabs.every((tab) => tab.seqs().length === 2), '세 탭 모두 이벤트 둘');
  assert.deepEqual(tabs.map((tab) => tab.seqs()), [[5, 6], [5, 6], [5, 6]]);
  assert.ok(tabs.every((tab) => tab.got.live.at(-1) === true), '세 탭 모두 이어짐으로 보임');

  // 이끄는 탭(첫 탭)이 떠남: 그 줄은 끊기고, 다음 탭이 6번 다음부터 다시 받음
  tabs[0].leave();
  await until(() => calls.length === first + 2, '다음 탭이 줄을 이어받음');
  assert.equal(calls.at(-2).aborted, true);
  assert.equal(String(calls.at(-1).headers['Last-Event-ID']), '6');
  calls.at(-1).push(frame({ kind: 'hello', spec: 2, lastSeq: 6 }) + event(7));
  await until(() => tabs[2].seqs().length === 3, '셋째 탭도 7번을 받음');
  assert.deepEqual(tabs.map((tab) => tab.seqs()), [[5, 6], [5, 6, 7], [5, 6, 7]]);

  // 늦게 뜬 탭: 이끄는 탭이 지금까지의 hello(마지막 번호 7)를 그 탭에만 줌
  const late = openTab();
  await until(() => late.got.messages.some((m) => m.kind === 'hello'), '늦게 뜬 탭이 hello 를 받음');
  assert.deepEqual([late.got.messages[0], late.got.live.at(-1)], [{ kind: 'hello', spec: 2, lastSeq: 7 }, true]);
  assert.equal(tabs[2].got.messages.filter((m) => m.kind === 'hello').length, 2, '다른 탭에는 그 답이 안 감');
  assert.equal(calls.length, first + 2, '탭이 넷이어도 줄은 하나');

  for (const tab of [...tabs.slice(1), late]) tab.leave();
  await sleep(50);
  assert.ok(calls.slice(first).every((call) => call.aborted), '다 떠나면 줄도 놓음');
});

test('숨은 탭은 이끌지 않음: 이끄는 탭이 숨으면 보이는 탭이 이어받고, 다 숨었다가 다시 보이면 마지막 번호부터 받음', async (t) => {
  const openTab = tabsFor(t);
  const first = calls.length;
  const [a, b] = [openTab(), openTab()];
  await until(() => calls.length === first + 1, 'A 가 줄을 엶');
  calls.at(-1).push(frame({ kind: 'hello', spec: 2, lastSeq: 9 }) + event(10));
  await until(() => b.seqs().length === 1, 'B 가 10번을 받음');

  a.hide(true);
  await until(() => calls.length === first + 2, '보이는 B 가 이어받음');
  assert.equal(String(calls.at(-1).headers['Last-Event-ID']), '10');
  calls.at(-1).push(event(11));
  await until(() => a.seqs().length === 2, '숨은 A 도 11번을 나눠 받음');

  b.hide(true);
  await sleep(100);
  assert.equal(calls.length, first + 2, '다 숨으면 줄을 새로 열지 않음');
  assert.ok(calls.slice(first).every((call) => call.aborted), '다 숨으면 줄이 없음');

  a.hide(false);
  await until(() => calls.length === first + 3, '다시 보인 A 가 줄을 엶');
  assert.equal(String(calls.at(-1).headers['Last-Event-ID']), '11');
  calls.at(-1).push(frame({ kind: 'hello', spec: 2, lastSeq: 12 }) + event(12));
  await until(() => b.seqs().length === 3, '숨은 B 도 12번을 받음');
  assert.deepEqual([a.seqs(), b.seqs()], [[10, 11, 12], [10, 11, 12]]);
});
