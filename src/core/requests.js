import { t } from '../i18n.js';
import { isLocalComment } from './origin.js';
import { activeRole } from './people.js';
import { approveMode, kindOf } from './statuses.js';
import { oneLine } from './text.js';

// 요청과 "내 차례"(규격 Ⅳ-6): 저장하지 않고 티켓, 댓글, 기록에서 셈
// 고르기(choose) · 승인(approve) · 답하기(answer)는 받는 사람이 손을 써야 끝남, 참고(fyi)는 읽으면 끝남
export const TURN_KINDS = ['choose', 'approve', 'answer'];
const humansOf = (state) => state.config.people.filter((p) => p.kind === 'human').map((p) => p.id);

/**
 * 댓글을 받는 사람: 댓글의 to. 사람이 받는 사람 없이 단 댓글은 그 티켓의 담당에게 간 것으로 봄(화면 댓글 칸과 같음).
 * @returns {string[]} 받는 참여자들. AI 가 받는 사람 없이 단 댓글이나 담당이 없는 티켓은 []
 */
export function addressedTo(state, ticket, comment) {
  if (comment.to?.length) return comment.to;
  const human = state.config.people.some((p) => p.id === comment.by && p.kind === 'human');
  return human && ticket.owner ? [ticket.owner] : [];
}

// 요청을 만든 댓글(fromFileRequest 가 번호로 다시 찾지 않고 그 댓글 객체로 들어온 길을 봄). 요청 객체를 열쇠로, 답의 칸에는 안 실림
const SOURCES = new WeakMap();

export function listRequests(state) {
  const humans = humansOf(state);
  const requests = [];
  // 요청 한 건. 칸 차례는 규격의 예와 같게(id, kind, ticket, by, to, ask, state, at, answer, doneAt). source 는 그 요청을 만든 댓글
  const add = (ticket, key, f, source) => {
    const request = { id: `${ticket.id}:${key}`, kind: f.kind, ticket: ticket.id, by: f.by, to: f.to, ask: f.ask, state: f.state, at: f.at, answer: f.answer ?? null, doneAt: f.doneAt ?? null };
    if (source) SOURCES.set(request, source);
    requests.push(request);
  };
  // 기록을 티켓별로 한 번 묶음(기록 차례 그대로. 티켓마다 기록 전체를 훑지 않게). 셀 때마다 새로 만들고 버림
  const eventsOf = Map.groupBy(state.events, (e) => e.ticket);

  for (const ticket of Object.values(state.tickets)) {
    if (ticket.archivedAt) continue;
    const d = ticket.decision;
    if (d) {
      const picked = d.options.find((o) => o.key === d.picked);
      add(ticket, 'decision', {
        kind: 'choose', by: d.askedBy ?? null, to: humans, ask: d.ask, state: picked ? 'done' : 'waiting', at: d.askedAt ?? null,
        ...(picked && { answer: `(${picked.key}) ${picked.name}`, doneAt: d.pickedAt ?? null }),
      });
    }

    // 승인: 확인 방식이 사람의 승인(ask)이고 사람 확인 칸에 있으면 기다림, 승인 · 반려로 나왔으면 처리됨(마지막 한 바퀴만).
    // 자동으로 끝난 것은 승인이 아니라 보고(listReports)
    const events = eventsOf.get(ticket.id) ?? [];
    const entered = events.findLast((e) => e.type === 'ticket.moved' && kindOf(state.config, e.data?.to) === 'review');
    const settled = events.findLast((e) => e.type === 'ticket.approved' || e.type === 'ticket.rejected');
    const waiting = kindOf(state.config, ticket.status) === 'review' && approveMode(state.config) === 'ask';
    if (waiting || (settled && !settled.data?.auto)) {
      add(ticket, 'review', {
        kind: 'approve', by: entered?.by ?? ticket.owner, to: humans, ask: ticket.summary ?? ticket.title,
        state: waiting ? 'waiting' : 'done', at: entered?.at ?? ticket.summaryAt ?? ticket.createdAt,
        ...(!waiting && { answer: settled.type === 'ticket.approved' ? t('event.answer.approved') : settled.data?.reason ?? t('event.answer.rejected'), doneAt: settled.at }),
      });
    }

    // 댓글: 물음은 받는 사람이 답하면 처리됨. 답 = 그 물음에 단 답글(replyTo), 또는 그 뒤에 받는 사람이 물은 쪽에게 단 새 댓글
    // (답글이 아니어도. 이야기가 넘어간 것이라 앞선 물음을 모두 풂, 더 필요하면 물은 쪽이 다시 물음). 저장하지 않고 셈하므로 지난 기록에도 통함.
    // 뺀 역할은 넘겨받은 역할로 셈(그 역할 앞의 열린 물음 · 알림이 넘겨받은 역할의 차례로)
    const comments = state.comments[ticket.id] ?? [];
    const roles = (list) => [...new Set(list.map((id) => activeRole(state.config, id)))];
    for (const c of comments) {
      if (c.intent === 'ask') {
        const to = roles(addressedTo(state, ticket, c));
        const asker = activeRole(state.config, c.by);
        const reply = comments.find((r) => r.n > c.n && to.includes(activeRole(state.config, r.by))
          && (r.replyTo === c.n || roles(addressedTo(state, ticket, r)).includes(asker)));
        add(ticket, `c${c.n}`, {
          kind: 'answer', by: c.by, to, ask: oneLine(c.text), state: reply ? 'done' : 'waiting', at: c.at,
          ...(reply && { answer: reply.text, doneAt: reply.at }),
        }, c);
      } else if (c.to?.length) {
        const readBy = (p) => Math.max(state.read[p]?.[ticket.id] ?? 0, state.read[activeRole(state.config, p)]?.[ticket.id] ?? 0) >= c.n;
        add(ticket, `c${c.n}`, { kind: 'fyi', by: c.by, to: roles(c.to), ask: oneLine(c.text), state: c.to.every(readBy) ? 'done' : 'waiting', at: c.at }, c);
      }
    }
  }
  // 오래된 것부터
  return requests.sort((a, b) => (a.at ?? '').localeCompare(b.at ?? '', 'en'));
}

/**
 * 파일에 있던 댓글(이 컴퓨터의 화면 · 명령에서 받지 않은 댓글)에서 온 요청인가: 답하기 · 참고만. 내 차례(명령 turn · draw turn · 훅 글)에서는 빼고 한 줄로 알림.
 * 그 요청을 만든 댓글로 봄(listRequests 가 준 요청 객체가 아니면 모르는 댓글이라 파일에 있던 것으로)
 * @param {object} state 보드 한 판
 * @param {object} request listRequests 의 요청 한 건
 * @returns {boolean}
 */
export function fromFileRequest(state, request) {
  if (request.kind !== 'answer' && request.kind !== 'fyi') return false;
  return !isLocalComment(state, request.ticket, SOURCES.get(request));
}

/**
 * 차례에서 뺀 파일에 있던 댓글의 요청을 알리는 한 줄(명령 turn · draw turn): 건수 · 요청 번호(다섯까지) · 읽는 길(티켓마다 openticket show, 셋까지).
 * @param {object[]} skipped 뺀 요청들(listRequests 의 모양)
 * @returns {string|null} 없으면 null
 */
export const turnFileLine = (skipped) => (skipped.length ? t('cli.turnFromFile', {
  n: skipped.length, ids: skipped.slice(0, 5).map((r) => r.id).join(' · ') + (skipped.length > 5 ? ' …' : ''),
  tickets: [...new Set(skipped.map((r) => r.ticket))].slice(0, 3).join(' · openticket show '),
}) : null);

/**
 * "내 차례" = to 에 내가 있고 기다리는 고르기 · 승인 · 답하기.
 * @param {object[]} requests listRequests 의 답
 * @param {string|string[]} who 참여자 하나, 또는 여럿(맡은 대화가 받는 역할들). 여럿이면 그 가운데 하나라도 to 에 있으면 듦
 * @returns {object[]}
 */
export const myTurn = (requests, who) => requests.filter((r) => TURN_KINDS.includes(r.kind) && r.state === 'waiting' && [who].flat().some((p) => r.to.includes(p)));

/**
 * 사람의 손을 기다리는 고르기 · 답하기(기록 없이 셈). 확인 방식이 자동이어도 이것이 남은 일은 끝내지 않고 머묾(규격 Ⅵ-2).
 * @param {object} state 보드 한 판
 * @param {Object<string, object>} [tickets=state.tickets] 셀 티켓들(번호 → 티켓). 한 장만 볼 때는 그 한 장
 * @returns {object[]} 요청(listRequests 의 모양) 가운데 to 에 사람이 있는 choose · answer
 */
export function humanAsks(state, tickets = state.tickets) {
  const humans = humansOf(state);
  return listRequests({ ...state, tickets, events: [] })
    .filter((r) => (r.kind === 'choose' || r.kind === 'answer') && r.state === 'waiting' && r.to.some((p) => humans.includes(p)));
}

// 티켓 한 장의 기다리는 것: [{id, kind}]
export const pendingAsks = (state, ticket) => humanAsks(state, { [ticket.id]: ticket }).map(({ id, kind }) => ({ id, kind }));

/**
 * 새로 끝난 일(규격 Ⅳ-6 의 report): 확인 방식 notify 로 자동으로 끝나 지금 끝남 종류의 칸에 있는 일. 티켓마다 마지막 한 바퀴만.
 * 사람이 보면(run/seen.json 의 차례 번호) 처리됨. 사람이 직접 끝낸 것, 들여온 것, off 로 끝난 것은 안 올림.
 * @returns {object[]} 요청과 같은 모양에 kind 'report' 와 seq(자동 승인의 차례 번호)를 더한 것. seq 차례
 */
export function listReports(state) {
  const humans = humansOf(state);
  const eventsOf = Map.groupBy(state.events, (e) => e.ticket);
  const reports = [];
  for (const ticket of Object.values(state.tickets)) {
    if (ticket.archivedAt || kindOf(state.config, ticket.status) !== 'done') continue;
    const events = eventsOf.get(ticket.id) ?? [];
    const settled = events.findLast((e) => e.type === 'ticket.approved' || e.type === 'ticket.rejected');
    if (!settled?.data?.auto || settled.data.approveDone !== 'notify') continue;
    const raised = events.findLast((e) => e.type === 'ticket.moved' && e.seq < settled.seq);
    const seen = humans.every((p) => (state.seen?.[p] ?? 0) >= settled.seq);
    reports.push({
      id: `${ticket.id}:done`, kind: 'report', ticket: ticket.id, by: raised?.by ?? ticket.owner, to: humans, ask: ticket.summary ?? ticket.title,
      state: seen ? 'done' : 'waiting', at: settled.at, answer: null, doneAt: null, seq: settled.seq,
    });
  }
  return reports.sort((a, b) => a.seq - b.seq);
}

// 한 사람이 아직 안 본 보고
export const unseenReports = (state, who) => listReports(state).filter((r) => r.to.includes(who) && (state.seen?.[who] ?? 0) < r.seq);
