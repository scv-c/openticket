import { langOf } from '../i18n.js';
import { SPEC } from './tickets.js';
import { fromFileOf, isSession, listenerState, waitingOf } from './events.js';
import { isLocalComment } from './origin.js';
import { humanAsks, listRequests, myTurn, unseenReports } from './requests.js';
import { sprintsOf } from './sprints.js';

// 서버가 셈해 붙이는 칸(규격 Ⅳ-2). viewer 는 읽음 셈의 주인(화면은 me)
const CARD_FIELDS = ['id', 'level', 'title', 'status', 'owner', 'parent', 'order', 'start', 'due', 'sprint', 'createdAt', 'createdBy',
  'doneAt', 'archivedAt', 'summary', 'summaryBy', 'summaryAt', 'blocked'];

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);

// 상위 번호 → 하위 티켓들(티켓 차례 그대로). 보드 한 판을 셀 때 한 번 만들어 카드마다 넘기고 다 세면 버림(저장하지 않음)
const kidsOf = (state) => Map.groupBy(Object.values(state.tickets), (t) => t.parent);
// 티켓 번호 → 사람의 손을 기다리는 고르기 · 답하기의 종류(머문 카드의 딱지). kidsOf 와 같이 한 판에 한 번
const asksOf = (state, tickets) => {
  const asks = Map.groupBy(humanAsks(state, tickets), (r) => r.ticket);
  return (id) => ['choose', 'answer'].filter((kind) => asks.get(id)?.some((r) => r.kind === kind));
};

// 아래 티켓 모두. 손으로 고친 파일의 상위 고리(T-1 → T-2 → T-1)에서도 한 장은 한 번만 보고 멈춤
function descendants(kids, id, seen = new Set([id])) {
  return (kids.get(id) ?? []).filter((kid) => !seen.has(kid.id) && seen.add(kid.id)).flatMap((kid) => [kid, ...descendants(kids, kid.id, seen)]);
}

/**
 * 서버가 셈해 붙이는 칸(규격 Ⅳ-2): path, children, stepsDone · stepsTotal, unread, commentCount, firstCommentBy · lastCommentBy,
 * decisionPending, waitingFor, checksVerified · checksTotal · imageCount.
 * @param {object} state 보드 한 판
 * @param {object} ticket 티켓
 * @param {string} viewer 읽음 셈의 주인(unread 는 이 사람이 안 읽은 남의 댓글 수)
 * @param {Map} [kids] 상위 번호 → 하위 티켓들. 보드 한 판을 셀 때는 부르는 쪽이 한 번 만들어 넘김, 없으면 여기서 만듦
 * @param {(id: string) => string[]} [asks] 티켓 번호 → 기다리는 choose · answer. 없으면 이 티켓만으로 셈
 * @returns {object}
 */
export function computed(state, ticket, viewer, kids = kidsOf(state), asks = asksOf(state, { [ticket.id]: ticket })) {
  const path = [];
  for (let p = state.tickets[ticket.parent]; p && !path.includes(p.id); p = state.tickets[p.parent]) path.unshift(p.id);
  const children = (kids.get(ticket.id) ?? []).toSorted(byOrder).map((t) => t.id);
  // 상위는 아래 task 들의 작업 순서 합, 하위가 없으면 자기 것
  const steps = children.length
    ? descendants(kids, ticket.id).filter((t) => t.level === 'task').flatMap((t) => t.steps ?? [])
    : (ticket.steps ?? []);
  const comments = state.comments[ticket.id] ?? [];
  const readN = state.read[viewer]?.[ticket.id] ?? 0;
  return {
    path,
    children,
    stepsDone: steps.filter((s) => s.done).length,
    stepsTotal: steps.length,
    unread: comments.filter((c) => c.n > readN && c.by !== viewer).length,
    commentCount: comments.length,
    firstCommentBy: comments[0]?.by ?? null,
    lastCommentBy: comments.at(-1)?.by ?? null,
    decisionPending: Boolean(ticket.decision) && ticket.decision.picked == null,
    waitingFor: asks(ticket.id),
    // 확인 필요 카드의 근거(evidenceForReview 의 notify 는 0 이면 "근거 없음")
    checksVerified: (ticket.checks ?? []).filter((c) => c.verified).length,
    checksTotal: (ticket.checks ?? []).length,
    imageCount: (ticket.images ?? []).length,
  };
}

// 보드 목록의 카드 한 장 = id ~ summaryAt, blocked, 셈한 칸
export function toCard(state, ticket, viewer, kids, asks) {
  const card = {};
  for (const field of CARD_FIELDS) card[field] = ticket[field] ?? null;
  return { ...card, ...computed(state, ticket, viewer, kids, asks) };
}

// 티켓 한 장 = 파일의 모든 칸 + 댓글 + 셈한 칸. 파일에 있던 댓글(이 컴퓨터의 화면 · 명령에서 받지 않은 것)에는 origin: 'file'.
// 그 티켓의 파일(티켓 · 댓글)이 깨졌으면 brokenFile 에 그 경로(그 파일은 앞서 성하게 읽은 판만 실림)
export function toFull(state, ticket, viewer) {
  const comments = (state.comments[ticket.id] ?? []).map((c) => (isLocalComment(state, ticket.id, c) ? c : { ...c, origin: 'file' }));
  const broken = state.broken?.[ticket.id]?.path;
  return { ...ticket, comments, ...computed(state, ticket, viewer), ...(broken && { brokenFile: broken }) };
}

// 옮기기의 답(POST /api/tickets/<id>/move, 명령 move): 티켓 한 장 + 자동으로 끝났으면 auto, 머물렀으면 held(기다리는 [{id, kind}])
export const moveAnswer = (ticket, result) => ({ ticket, ...(result.auto && { auto: true }), ...(result.held && { held: result.held }) });

/**
 * 보드 목록의 카드들(order 차례). 보관한 티켓은 보드에서 빠짐.
 * @param {object} state 보드 한 판
 * @param {string} viewer 읽음 셈의 주인
 * @param {boolean} [archived=false] true 면 보관한 것만(list --archived)
 * @returns {object[]}
 */
export function toCards(state, viewer, archived = false) {
  const kids = kidsOf(state);
  const asks = asksOf(state, state.tickets);
  return Object.values(state.tickets).filter((t) => Boolean(t.archivedAt) === archived).sort(byOrder).map((ticket) => toCard(state, ticket, viewer, kids, asks));
}

/**
 * 보드 한 판(GET /api/board 의 답, 규격 Ⅴ-1). statuses: 상태 칸(왼쪽부터), reportCount: 이 사람이 아직 안 본 새로 끝난 일 수.
 * delivery: 받는 곳 정하기(규격 Ⅴ-3)의 받을 역할이 없는 일에 쓰는 config.local.json 의 기본 대화 · 기본 방식만(서버가 쓰는 값: 대화 번호가 될 수 없는
 *   기본 대화는 null). 서버의 답에는 뜰 때 붙인 allowed · fileMode · hasLlmCommand · hasApiUrl(참 · 거짓과 정해진 낱말만).
 *   방식은 session · llm · api 가운데 하나(아니면 session). 명령 · 주소의 글과 포트는 화면으로 안 나감.
 * waiting: 살아 있는 AI 역할마다 아직 어느 대화도 받지 않은 그 역할 몫의 사람의 글 수(쌓인 글). fromFile: 같은 셈의 파일에 있던 글(사람의 말로 전하지 않음).
 * sample: 시연 보드(init --sample)면 true. place · command: 보드 폴더의 자리({project, board, path})와 이 컴퓨터에서 이 도구를 부르는
 *   명령의 앞부분. 화면이 모르는 것이라 서버가 뜰 때 state 에 붙인 것을 그대로 실음(파일에는 안 적음).
 * lang: 보일 언어(langOf: 지원 언어 하나. 적힌 값이 목록 밖이면 en, 칸이 없으면 ko). sprints: 스프린트 목록(없으면 빈 목록), 카드마다 sprint(번호나 null).
 * @param {object} state 보드 한 판
 * @param {string} viewer 읽음 · 내 차례 · 새로 끝난 일을 셀 사람
 * @param {string} at 지금 시각(듣는 대화의 쉬는 중을 셈)
 * @returns {object} 점검 결과(check)는 서버가 붙임
 */
const modeWord = (mode) => (['session', 'llm', 'api'].includes(mode) ? mode : 'session');
export function boardOf(state, viewer, at) {
  return {
    spec: SPEC, levels: state.config.levels, statuses: state.config.statuses, people: state.config.people, notices: state.config.notices, lang: langOf(state.config),
    sprints: sprintsOf(state.config), tickets: toCards(state, viewer), pointer: state.pointer,
    listeners: state.listeners.map((l) => ({ ...l, state: listenerState(l, at) })),
    waiting: waitingOf(state), fromFile: fromFileOf(state),
    delivery: {
      defaultSession: isSession(state.local?.defaultSession) ? state.local.defaultSession : null, defaultMode: modeWord(state.local?.defaultMode),
      ...(state.delivery && { ...state.delivery, fileMode: modeWord(state.delivery.fileMode) }),
    },
    myTurnCount: myTurn(listRequests(state), viewer).length, reportCount: unseenReports(state, viewer).length,
    lastSeq: state.events.at(-1)?.seq ?? 0,
    sample: state.config.sample === true, place: state.place, command: state.command,
  };
}
