import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boardOf } from '../src/core/cards.js';
import { listRequests } from '../src/core/requests.js';
import { DEFAULT_CONFIG } from '../src/store/board.js';

const STATUSES = DEFAULT_CONFIG.statuses.map((status) => status.id);

// 큰 보드: 마일스톤 → epic → feature → task 나무, task 마다 작업 순서와 댓글 둘. 기록은 파일처럼 JSON 줄을 읽어 만듦
function bigBoard(size, eventCount) {
  const tickets = {};
  const comments = {};
  let n = 0;
  const add = (level, parent) => {
    const id = `${level === 'milestone' ? 'M' : 'T'}-${++n}`;
    tickets[id] = { id, level, title: `${level} ${n}`, status: STATUSES[n % 4], owner: 'web', parent, order: n, steps: [] };
    return id;
  };
  const milestones = Array.from({ length: size / 200 }, () => add('milestone', null));
  const epics = Array.from({ length: size / 50 }, (_, i) => add('epic', milestones[i % milestones.length]));
  const features = Array.from({ length: size / 10 }, (_, i) => add('feature', epics[i % epics.length]));
  while (n < size) {
    const id = add('task', features[n % features.length]);
    tickets[id].steps = [{ text: '하나', done: true }, { text: '둘', done: false }];
    comments[id] = [
      { n: 1, by: 'plan', at: '2026-12-03T10:00:00+09:00', text: '봐 주세요', intent: 'ask', to: ['me'] },
      { n: 2, by: 'web', at: '2026-12-03T10:05:00+09:00', text: '참고', intent: 'note', to: ['me'] },
    ];
  }
  const ids = Object.keys(tickets);
  const kinds = [['ticket.moved', { from: 'doing', to: 'review' }], ['ticket.approved', {}], ['comment.added', { n: 1 }]];
  const lines = Array.from({ length: eventCount }, (_, i) => JSON.stringify({
    seq: i + 1, at: '2026-12-03T10:00:00+09:00', type: kinds[i % 3][0], ticket: ids[(i * 7) % ids.length],
    by: 'plan', via: 'cli', session: null, to: null, wake: 'none', data: kinds[i % 3][1],
  }));
  return { config: DEFAULT_CONFIG, tickets, comments, events: lines.map((line) => JSON.parse(line)), read: {}, listeners: [], pointer: {} };
}

// 이 프로세스가 쓴 CPU 시간(ms)으로 셈: 다른 시험 파일이 함께 돌아 기계가 바빠도 기다린 시간은 안 듦. 세 번 가운데 가장 짧은 것
const timed = (fn) => {
  let best = Infinity;
  let result;
  for (let i = 0; i < 3; i++) {
    const start = process.cpuUsage();
    result = fn();
    const { user, system } = process.cpuUsage(start);
    best = Math.min(best, (user + system) / 1000);
  }
  return [best, result];
};

// 큰 보드에서 보드 셈 · 요청 셈이 한도 안에 끝나는지 봄: 티켓 수의 제곱이나 티켓 수 × 기록 줄 수로 늘지 않게.
// 한도는 느린 기계를 생각해 넉넉히
test('큰 보드(2,000장 · 기록 2만 줄)도 보드 셈은 300ms, 요청 셈은 100ms 안', () => {
  const state = bigBoard(2000, 20000);
  const [boardMs, board] = timed(() => boardOf(state, 'me', '2026-12-03T11:00:00+09:00'));
  const [requestsMs, requests] = timed(() => listRequests(state));
  assert.equal(board.tickets.length, 2000);
  assert.ok(board.myTurnCount > 0 && requests.length > 0);
  assert.ok(boardMs < 300, `보드 셈 ${boardMs.toFixed(0)}ms`);
  assert.ok(requestsMs < 100, `요청 셈 ${requestsMs.toFixed(0)}ms`);
});
