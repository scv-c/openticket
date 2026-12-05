import { createHmac } from 'node:crypto';

// 들어온 길(규격 Ⅳ-5 의 run/origin.jsonl): 이 컴퓨터의 화면 · 명령에서 서버나 명령이 받아 쓴 기록 · 댓글에만 표시가 있음.
// 표시 = 열쇠(store/board.js 의 originKey, 이 컴퓨터에서만 셀 수 있는 값)로 맺은 HMAC-SHA256 의 앞 32자(16진).
// 표시가 없거나 맞지 않는 기록 · 댓글은 파일에 있던 글(받은 폴더, pull, 손으로 고침): 보기에는 그대로 보이고 사람의 말로 전하지 않음
export const markOf = (key, kind, text) => createHmac('sha256', key).update(`${kind}\n${text}`).digest('hex').slice(0, 32);
// 기록 한 줄은 쓴 그대로의 JSON 글, 댓글은 파일에서 다시 읽은 모양(store/ticket-file.js 의 parseComments)의 JSON 글로 맺음
export const eventMark = (key, event) => markOf(key, 'event', JSON.stringify(event));
export const commentMark = (key, ticket, comment) => markOf(key, 'comment', `${ticket}\n${JSON.stringify(comment)}`);
// 이 run/ 을 이 컴퓨터가 만들었다는 표시(첫 줄), 쓰기 잠금의 표시
export const ownerMark = (key) => markOf(key, 'owner', '');
export const lockMark = (key, pid) => markOf(key, 'lock', String(pid));
// 듣는 대화 목록(run/listeners.json)의 한 줄: 그 목록을 쓴 차례 n 과 표시 칸을 뺀 줄의 JSON 글을 함께 맺음(줄의 mark 칸에 둠).
// 목록을 쓸 때마다 차례를 올리고 run/origin.jsonl 에 {"listeners": n, "mark": listenersMark} 를 덧붙임: 읽을 때는 그 가운데 가장 큰 차례로 맺은 줄만 믿음
export const listenerMark = (key, n, listener) => markOf(key, 'listener', `${n}\n${JSON.stringify(listener)}`);
export const listenersMark = (key, n) => markOf(key, 'listeners', String(n));

// 한 번 본 것은 기억해 둠(같은 판의 기록 · 댓글 객체마다)
function remembered(origin, object, check) {
  if (!origin.memo.has(object)) origin.memo.set(object, check());
  return origin.memo.get(object);
}

/**
 * 이 컴퓨터의 화면 · 명령에서 받아 쓴 기록인가.
 * @param {{origin?: object}} state 보드 한 판(loadBoard 가 붙인 origin: {key, owned, events, comments, memo})
 * @param {object} event 기록 한 줄
 * @returns {boolean} run/ 이 이 컴퓨터의 것이고 그 seq 의 표시가 지금 줄과 맞을 때만 true
 */
export function isLocalEvent(state, event) {
  const origin = state.origin;
  if (!origin?.owned) return false;
  return remembered(origin, event, () => origin.events.get(event.seq) === eventMark(origin.key, event));
}

/**
 * 이 컴퓨터의 화면 · 명령에서 받아 쓴 댓글인가.
 * @param {{origin?: object}} state 보드 한 판
 * @param {string} ticket 티켓 번호
 * @param {object} comment 댓글 한 건(파일에서 읽은 모양)
 * @returns {boolean}
 */
export function isLocalComment(state, ticket, comment) {
  const origin = state.origin;
  if (!origin?.owned || !comment) return false;
  return remembered(origin, comment, () => origin.comments.get(`${ticket}:${comment.n}`) === commentMark(origin.key, ticket, comment));
}
