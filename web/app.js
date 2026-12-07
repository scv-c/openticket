/* openticket 보드 화면.
   서버의 보드(GET /api/board)를 그리고, 사람이 카드를 누르고 · 옮기고 · 댓글을 달면 서버에 보냄.
   서버가 밀어 주는 실시간 줄(SSE)이 오면 보드를 다시 읽어 AI 가 한 일을 새로 고침 없이 보임(설정의 칸이 바뀌면 칸을 다시 세움).
   카드를 두 번 누르면 티켓 상세로 감. 놓을 카드가 없으면 칸 띠 위에 빈 보드 글.
   거르는 줄 맨 앞의 스프린트 고르기(sprint-pick.js, 스프린트가 있는 보드만)로 고른 스프린트의 카드만 보임(주소 ?sprint=).
   첫 시작 전 칸의 카드 목록 끝에 새 카드 만들기 줄(add-card.js, 새 카드는 고른 스프린트로). 서버와 끊겼거나 읽기만 되는 보드면 없음.
   마감 지남으로 거르는 동안은 그 자리에 못 만드는 까닭 한 줄과 '전체에서 만들기'.
   처음 열면 화면 안내(tour.js)를 이 브라우저에서 한 번 띄우고, 도움말 단추나 다른 화면의 도움말(#tour)로 다시 띄움 */
import * as api from './api.js';
import { enableDrag, isDragging } from './drag.js';
import { mountTopbar } from './topbar.js';
import { setupThread, toggleThread, closeThread, threadId, threadEvent, placeThread } from './thread.js';
import { whoIsAt, paintPresence, paintPin, pointTo } from './marks.js';
import { startTour, shouldAutoStart } from './tour.js';
import { mountAddCard } from './add-card.js';
import { mountSprintPick } from './sprint-pick.js';
import { escapeHtml, showError, placePop, growInput, submitOnEnter, replay, reduceMotion, setHtml, copyLineHtml, safely, mountChipRow } from './ui.js';
import { boardColumns, kindOf, heldLabel, boardCards, parentIdOf, localDate, dueLabel, orderBetween, personOf, countOf, isAwake, folderText, tourSteps, shownName, addColumnOf, addColumnText, showOf, showUrl,
  sprintsOf, sprintPick, sprintUrl, inSprint, newCardSprint } from './model.js';
import { bootLang, setBoardLang, applyText, t } from './i18n.js';

const $ = selector => document.querySelector(selector);
const board = $('#board');
const start = $('#start');
const rejectPop = $('#reject');
const cardNodes = new Map();
// 상위 일로 거르는 줄(ui.js 의 mountChipRow): 넘치면 옆으로 밀고 끝이 옅어짐, 다시 그려도 초점은 같은 칩에
const paintGroups = mountChipRow($('#groups-bar'));

/* 화면 상태: 서버가 준 보드 한 판(data) + 이 화면에서만 쓰는 것 */
const state = {
  data: null,          // GET /api/board 의 data: {levels, statuses, people, notices, tickets, pointer, listeners, myTurnCount, reportCount, lastSeq}
  group: null,         // 거르는 상위 일 번호
  show: showOf(location.search, ['all', 'late']), // 마감 지남으로 거르나(주소 ?show=late, 새로 고쳐도 그대로). 상위 일과 함께 걸지 않음
  reject: null,        // 이유를 기다리는 반려 {id, from, to}
  flash: new Set(),    // 다음 그리기에서 깜빡일 카드(AI 가 고침)
  reloadWaiting: false, // 끄는 중이거나 이유를 묻는 중이라 미룬 다시 읽기
  live: true,          // 실시간 줄이 이어져 있나(끊기면 새 카드 만들기 줄을 숨김)
  readOnly: false,     // 읽기만 되는 보드(보드 폴더가 이 서버보다 새 판: 쓰기가 spec_too_new 로 거절됨)
};

/* 보드 데이터 읽기 도우미. 마감 지남은 끝남 종류가 아닌 카드의 마감이 오늘보다 앞(카드의 빨간 'n일 지남'과 같은 셈).
   스프린트는 주소의 ?sprint= 로 고른 것(처음 값은 오늘이 든 스프린트, 없으면 전체. 스프린트가 없는 보드는 늘 전체) */
const ticketById = id => state.data?.tickets.find(ticket => ticket.id === id);
const cards = () => boardCards(state.data?.tickets ?? []);
const sprints = () => sprintsOf(state.data);
const sprintNow = () => sprintPick(location.search, sprints(), localDate());
const sprintCards = () => { const pick = sprintNow(); const list = sprints(); return cards().filter(card => inSprint(card, pick, list)); };
const isLate = card => kindOf(state.data, card.status) !== 'done' && Boolean(dueLabel(card.due, localDate())?.late);
const visibleCards = () => sprintCards().filter(card => (state.show !== 'late' || isLate(card)) && (!state.group || parentIdOf(card) === state.group));
const person = id => personOf(id, state.data?.people);
const isAi = id => Boolean(id) && person(id).kind === 'ai';
const unreadOf = card => (threadId() === card.id ? 0 : card.unread || 0);

/* 새 카드 만들기 자리(add-card.js): 상위 일로 거르는 중이면 새 카드도 그 아래로, 스프린트를 골랐으면 그 스프린트로(model.js 의 newCardSprint), 만든 뒤 보드를 다시 읽음 */
const adder = mountAddCard({ board: () => state.data, parent: () => state.group, sprint: () => newCardSprint(sprintNow()), created: () => scheduleReload() });
/* 마감 지남으로 거르는 동안 만들기 자리에 두는 한 줄(새 카드는 마감이 없어 만들자마자 거르개에 가려짐): 까닭과 '전체에서 만들기'.
   단추를 누르면 전체로 돌리고 만들기 칸을 엶(이미 펼쳐 둔 칸이면 제목 칸으로 초점) */
const lateNote = document.createElement('p');
lateNote.className = 'add-note';
lateNote.addEventListener('click', event => {
  if (!event.target.closest('button')) return;
  setShow('all');
  closeThread();
  render();
  const line = adder.node.querySelector('.add-line');
  if (line) line.click(); else adder.node.querySelector('.add-title')?.focus();
});
/* 스프린트 고르기(sprint-pick.js): 거르는 줄 맨 앞의 단추와 고르는 창 */
const picker = mountSprintPick($('#groups-bar'), { board: () => state.data, pick: sprintNow, onPick: setSprint });

/* ── 그리기 ───────────────────────────────────────────── */

/* 칸을 설정의 칸 차례로 만들어 둠(설정에 없는 칸의 카드가 있으면 맨 끝 "없는 칸"). 카드는 그 뒤로 자리만 옮김.
   칸 목록이 바뀌면(설정을 바꿈) 다시 세움: 카드 노드는 그대로라 꼬리표 · 핀이 유지됨 */
const columnsOf = () => boardColumns(state.data, cards());
const sectionOf = id => board.querySelector(`.column[data-status="${CSS.escape(id ?? '')}"]`);
function buildBoard(columns) {
  board.innerHTML = columns.map(col => {
    // "없는 칸"의 머리 번호는 칸 번호(영어 소문자 · 숫자)와 겹치지 않게 '-lost'
    const key = escapeHtml(col.id ?? '-lost');
    return `
    <section class="column${col.id === null ? ' is-lost' : ''}" data-status="${escapeHtml(col.id ?? '')}" aria-labelledby="head-${key}">
      <h2 class="column-head" id="head-${key}">${escapeHtml(col.name)} <span class="count"></span></h2>
      <div class="cards" data-t-empty="board.empty"></div>
    </section>`;
  }).join('');
  applyText(board);
}

/* 쪽은 조각마다 그림: 보드의 값 하나로 한 조각이 던져도 다른 조각은 그려지게 */
function render() {
  if (!state.data) return;
  for (const draw of [renderGroups, renderStart, renderColumns, renderPresence, renderPins, () => topbar.render()]) safely(draw);
}

/* 빈 보드 글: 놓을 카드가 없을 때만. 듣는 AI 가 있으면 대화창으로 이끄는 한 줄, 없으면 시작하는 길 둘
   (AI와 함께: 말할 한 줄과 복사 / 직접: 첫 시작 전 칸의 '+ 카드 만들기'로 만들어 내가 하거나 맡기기, 역할은 보드 설정으로. 칸 이름은 addColumnText).
   폴더 이름은 보드 답의 자리(folderText: 폴더 이름 꼴일 때만, 옛 서버면 문장에서 빠짐) */
function renderStart() {
  start.hidden = cards().length > 0;
  if (start.hidden) return;
  const box = start.firstElementChild;
  if ((state.data.listeners ?? []).some(isAwake)) {
    setHtml(box, `<p>${escapeHtml(t('board.start.listening'))}</p>`);
    return;
  }
  const startLine = copyLineHtml(t('connect.startLine'));
  setHtml(box, `
    <p>${escapeHtml(t('board.start.lead'))}</p>
    <p><b>${escapeHtml(t('board.start.ai'))}</b> ${escapeHtml(folderText(state.data, ['board.start.ai.say', 'board.start.ai.sayFolder']))}</p>
    ${startLine}
    <p><b>${escapeHtml(t('board.start.self'))}</b> ${escapeHtml(addColumnText(state.data, ['board.start.self.text', 'board.start.self.textColumn']))} <a class="start-go" href="${escapeHtml(api.withSession('settings.html'))}">${escapeHtml(t('settings.open'))}</a></p>`);
}

/* 카드 노드: 번호마다 하나를 두고, 글이 바뀐 때만 속을 다시 씀(꼬리표 · 핀 · 초점 유지) */
function cardNode(card) {
  let node = cardNodes.get(card.id);
  if (!node) {
    node = document.createElement('article');
    node.className = 'card';
    node.tabIndex = 0;
    node.dataset.id = card.id;
    node.innerHTML = '<div class="tags"></div><div class="card-body"></div>';
    cardNodes.set(card.id, node);
  }
  const html = cardBodyHtml(card);
  if (node.bodyHtml !== html) {
    node.bodyHtml = html;
    node.querySelector('.card-body').innerHTML = html;
    node.setAttribute('aria-label', `${card.id} ${card.title}`);
  }
  return node;
}

/* 카드 속: 상위 일 › 번호, 제목, 요약, 머문 카드의 기다림 딱지 · 담당 색 점 · 마감과 남은 날(끝남 종류는 뺌), 진행도 */
function cardBodyHtml(card) {
  const parent = ticketById(parentIdOf(card));
  const owner = card.owner ? person(card.owner) : null;
  const due = card.due && kindOf(state.data, card.status) !== 'done' ? dueLabel(card.due, localDate()) : null;
  const held = heldLabel(state.data, card);
  const total = countOf(card.stepsTotal);
  const done = countOf(card.stepsDone);
  const segments = Array.from({ length: total }, (_, i) => `<i${i < done ? ' class="on"' : ''}></i>`).join('');
  return `
    <div class="card-id">${parent ? `<span class="parent">${escapeHtml(shownName(parent.title))}</span><span class="sep">›</span>` : ''}${escapeHtml(card.id)}</div>
    <h3 class="card-title">${escapeHtml(card.title)}</h3>
    ${card.summary ? `<p class="card-sum">${escapeHtml(card.summary)}</p>` : ''}
    <div class="card-meta">${held ? `<span class="held">${escapeHtml(held)}</span>` : ''}${owner ? `<span class="owner" style="--owner:${escapeHtml(owner.color)}"><i></i>${escapeHtml(owner.name)}</span>` : ''}${due ? `<span class="due${due.late ? ' late' : ''}">${escapeHtml(due.text)}</span>` : ''}${total ? `<span class="ratio">${done}/${total}</span>` : ''}</div>
    ${total ? `<div class="bar" aria-hidden="true">${segments}</div>` : ''}`;
}

/* 칸마다 카드를 순서대로 꽂고 개수를 갱신. 끄는 중에는 자리를 안 바꿈.
   빠진 카드만 떼고 자리가 다른 카드만 옮김(칸을 통째로 다시 꽂으면 카드가 많을 때 스타일 셈이 큼).
   칸 목록(번호 · 이름, "없는 칸"이 있나)은 거르기와 상관없이 카드 전부로 정함: 거를 때마다 칸이 생겼다 사라지지 않게.
   첫 시작 전 칸에는 카드 뒤에 새 카드 만들기 자리(빈 칸이면 '비어 있음' 대신). 끊겼거나 읽기만 되는 보드면 뺌.
   마감 지남으로 거르는 중에는 만들기 줄 대신 까닭 한 줄(lateNote) */
function renderColumns() {
  cards().forEach(cardNode);
  const columns = columnsOf();
  const key = JSON.stringify(columns.map(col => [col.id, col.name]));
  const rebuild = board.dataset.columns !== key && !isDragging();
  if (rebuild) {
    board.dataset.columns = key;
    buildBoard(columns);
  }
  const shown = new Set(visibleCards());
  const addTo = state.live && !state.readOnly ? addColumnOf(state.data)?.id : null;
  const addNode = state.show === 'late' ? lateNote : adder.node;
  for (const node of [adder.node, lateNote]) if (!addTo || node !== addNode) node.remove();
  for (const col of columns) {
    const section = sectionOf(col.id);
    if (!section) continue;
    const list = section.querySelector('.cards');
    const inColumn = col.cards.filter(card => shown.has(card));
    section.querySelector('.count').textContent = inColumn.length;
    if (isDragging()) continue;
    const want = inColumn.map(card => cardNodes.get(card.id));
    if (addTo && col.id === addTo) want.push(addNode);
    const keep = new Set(want);
    for (const node of [...list.children]) if (!keep.has(node)) node.remove();
    want.forEach((node, i) => { if (list.children[i] !== node) list.insertBefore(node, list.children[i] ?? null); });
  }
  if (addTo && addNode === adder.node) adder.render();
  if (addTo && addNode === lateNote) setHtml(lateNote, `${escapeHtml(t('board.add.lateNote'))} <button type="button">${escapeHtml(t('board.add.toAll'))}</button>`);
  // 보드에서 빠진 카드(보관, 단계 바뀜)의 노드는 버림
  const onBoard = new Set(cards().map(card => card.id));
  for (const [id, node] of cardNodes) if (!onBoard.has(id)) { node.remove(); cardNodes.delete(id); }
  // 칸을 다시 세웠으면 카드가 다 꽂힌 뒤 열린 댓글 묶음을 그 핀에 다시 붙임
  if (rebuild) placeThread();
}

/* 가리키기: 나는 나의 색 테두리 + 옅은 고리, AI 는 역할 색 테두리. 꼬리표는 이름 */
function renderPresence() {
  const at = whoIsAt(state.data.pointer);
  for (const [id, node] of cardNodes) {
    const who = at.get(id) ?? [];
    paintPresence([node], node.querySelector('.tags'), id, who, person);
    if (who[0] === 'me') node.setAttribute('aria-current', 'true'); else node.removeAttribute('aria-current');
  }
}

/* 댓글 핀: 처음 말 건 사람 + 댓글 수 + 안 읽음 !. 댓글이 없으면 숨은 댓글 단추 */
function renderPins() {
  for (const card of cards()) paintPin(cardNodes.get(card.id), card, { person, unread: unreadOf(card), addable: true });
}

/* 상위 일로 거르는 줄: 스프린트 고르기(스프린트가 있는 보드만) + 전체 + 마감 지남(1건 이상일 때만) + 상위 일마다 하나.
   칩과 숫자는 고른 스프린트의 카드로 셈, 마감 지남의 수는 알림 빨강. 하나만 고름. 마감 지난 카드가 없어지면 전체로(주소도) */
function renderGroups() {
  const all = sprintCards();
  const counts = new Map();
  for (const card of all) counts.set(parentIdOf(card), (counts.get(parentIdOf(card)) ?? 0) + 1);
  const parents = state.data.tickets.filter(ticket => counts.has(ticket.id));
  const late = all.filter(isLate).length;
  if (state.group && !parents.some(parent => parent.id === state.group)) state.group = null;
  if (!late) setShow('all');
  const chip = (id, label, count, on = state.show === 'all' && state.group === id) =>
    `<button class="group${on ? ' is-on' : ''}" type="button" data-group="${escapeHtml(id ?? '')}" aria-pressed="${on}">${escapeHtml(label)}<b>${count}</b></button>`;
  const lateOn = state.show === 'late';
  const lateChip = late
    ? `<button class="group${lateOn ? ' is-on' : ''}" type="button" data-show="late" aria-pressed="${lateOn}" aria-label="${escapeHtml(t('board.groups.lateAria', { n: late }))}">${escapeHtml(t('board.groups.late'))}<b class="is-late">${late}</b></button>`
    : '';
  paintGroups(picker.html() + chip(null, t('board.groups.all'), all.length) + lateChip
    + parents.map(parent => chip(parent.id, parent.title, counts.get(parent.id))).join(''));
  picker.render();
}

/* ── 서버 읽기 ────────────────────────────────────────── */

/* 보드 한 판 다시 읽기. 끄는 중이거나 반려 이유를 묻는 중이면 끝난 뒤로 미룸 */
async function reloadBoard() {
  if (isDragging() || state.reject) { state.reloadWaiting = true; return; }
  state.reloadWaiting = false;
  let data;
  try {
    data = await api.getBoard();
  } catch (error) {
    if (!state.data) board.innerHTML = `<p class="board-note">${escapeHtml(error.message)}</p>`;
    else showError(error);
    return;
  }
  if (isDragging() || state.reject) { state.reloadWaiting = true; return; }
  setBoardLang(data);
  const first = !state.data;
  state.data = data;
  render();
  // AI 가 방금 고친 카드를 한 번 깜빡임
  for (const id of state.flash) replay(cardNodes.get(id), 'is-flash');
  state.flash.clear();
  if (first) {
    probeReadOnly();
    scrollToMine();
    // 화면 안내: 다른 화면의 도움말로 왔으면(#tour) 늘, 아니면 이 브라우저에서 처음일 때만. 주소의 #tour 는 지움(새로 고침에 다시 뜨지 않게)
    const asked = location.hash === '#tour';
    if (asked) history.replaceState(null, '', location.pathname + location.search);
    if (asked || shouldAutoStart()) openTour();
  }
}

/* 읽기만 되는 보드인지(api.js 의 isReadOnly): 처음 읽은 뒤와 실시간 줄이 다시 이어질 때만 물음 */
async function probeReadOnly() {
  state.readOnly = await api.isReadOnly(state.data);
  render();
}

/* 화면 안내를 띄움: 열린 댓글 묶음 · 되돌리는 이유 창은 닫고, 지금 보드로 장을 고름 */
function openTour() {
  closeThread();
  closeReject(false);
  startTour(tourSteps(state.data));
}

const scheduleReload = api.batchReads(reloadBoard);

/* ── 누르기: 가리키기 · 댓글 묶음 ─────────────────────── */

/* 카드를 누르면 내가 보는 카드로 삼고 서버에 알림 */
function select(id) {
  if (!pointTo(state.data, id)) return;
  renderPresence();
  topbar.render();
}

board.addEventListener('click', event => {
  const node = event.target.closest('.card');
  if (!node) return;
  if (event.target.closest('.pin')) {
    closeReject(false);
    toggleThread(node.dataset.id);
  } else {
    select(node.dataset.id);
  }
});
/* 두 번 누르기(키보드는 고른 카드에서 Enter 한 번 더): 티켓 상세로 감 */
board.addEventListener('dblclick', event => {
  const node = event.target.closest('.card');
  if (node && !event.target.closest('.pin')) location.href = api.detailUrl(node.dataset.id);
});
board.addEventListener('keydown', event => {
  if ((event.key === 'Enter' || event.key === ' ') && event.target.classList.contains('card')) {
    event.preventDefault();
    const id = event.target.dataset.id;
    if (event.key === 'Enter' && state.data.pointer?.me?.ticket === id) location.href = api.detailUrl(id);
    else select(id);
  }
});

/* ── 옮기기 ───────────────────────────────────────────── */

/* 끌 때: 커서 아래 칸(맨 위 막대 위나 보드 밖, "없는 칸"이면 없음), 빈 틀은 커서 높이에 맞는 카드 앞(카드 뒤면 새 카드 만들기 자리 앞), 가장자리면 옆 칸으로 밂 */
function columnAt(x, y) {
  const area = board.getBoundingClientRect();
  const top = Math.max(area.top, $('#topbar').getBoundingClientRect().bottom);
  if (y < top || y > area.bottom || x < area.left || x > area.right) return null;
  return [...board.querySelectorAll('.column:not(.is-lost)')].find(col => {
    const r = col.getBoundingClientRect();
    return x >= r.left - 6 && x <= r.right + 6;
  }) || null;
}
function placeSlot(column, drag) {
  if (!column) return;
  const list = column.querySelector('.cards');
  const before = [...list.querySelectorAll('.card:not(.is-lifted)')].find(node => {
    const r = node.getBoundingClientRect();
    return drag.y < r.top + r.height / 2;
  });
  const end = before ?? list.querySelector(':scope > .add-card, :scope > .add-note');
  if (drag.slot.parentNode !== list || drag.slot.nextElementSibling !== end) list.insertBefore(drag.slot, end);
}
function scrollEdge(drag) {
  const r = board.getBoundingClientRect();
  const zone = 48;
  let step = 0;
  if (drag.x < r.left + zone) step = -Math.ceil((r.left + zone - drag.x) / 3);
  else if (drag.x > r.right - zone) step = Math.ceil((drag.x - (r.right - zone)) / 3);
  const before = board.scrollLeft;
  board.scrollLeft += step;
  return board.scrollLeft !== before;
}

/* 놓인 자리를 상태 · 순서로 바꿔 보냄. 사람 확인 종류 → 하는 중 종류(반려)는 먼저 이유를 물음 */
function onDrop({ id, target, prevId, nextId }) {
  const card = ticketById(id);
  const status = target.dataset.status;
  if (!card) return;
  if (card.status === status) {
    const column = visibleCards().filter(other => other.status === status);
    const at = column.findIndex(other => other.id === id);
    if ((column[at - 1]?.id ?? null) === prevId && (column[at + 1]?.id ?? null) === nextId) return;
  }
  const order = orderBetween(ticketById(prevId)?.order, ticketById(nextId)?.order);
  const move = { id, from: { status: card.status, order: card.order }, to: { status, order } };
  Object.assign(card, { status, order: order ?? card.order });
  render();
  const isReject = kindOf(state.data, move.from.status) === 'review' && kindOf(state.data, status) === 'doing';
  if (isReject && state.data.notices?.rejectReason !== 'off') openReject(move);
  else sendMove(move);
}

/* 서버에 보냄. 오류면 카드를 제자리로 돌리고 서버의 말을 보임 */
async function sendMove(move, reason) {
  try {
    const result = await api.moveTicket(move.id, { status: move.to.status, order: move.to.order, reason });
    const card = ticketById(move.id);
    if (card && result?.ticket) Object.assign(card, result.ticket);
    render();
  } catch (error) {
    const card = ticketById(move.id);
    if (card) Object.assign(card, move.from);
    render();
    showError(error);
  }
}

/* 되돌리는 이유 창: 한 줄을 적어야 되돌리기가 눌림. 그만두면 카드를 제자리로 */
function openReject(move) {
  closeThread();
  state.reject = move;
  const card = ticketById(move.id);
  rejectPop.querySelector('.id').textContent = card.id;
  rejectPop.querySelector('.title').textContent = card.title;
  const input = $('#reject-text');
  input.value = '';
  growInput(input);
  rejectPop.querySelector('.send').disabled = true;
  rejectPop.hidden = false;
  placeReject();
  input.focus({ preventScroll: true });
}
const placeReject = () => { if (state.reject) placePop(rejectPop, cardNodes.get(state.reject.id).getBoundingClientRect(), 'start'); };

function closeReject(send) {
  const move = state.reject;
  if (!move) return;
  state.reject = null;
  rejectPop.hidden = true;
  const reason = $('#reject-text').value.trim();
  if (send && reason) {
    sendMove(move, reason);
  } else {
    const card = ticketById(move.id);
    if (card) Object.assign(card, move.from);
    render();
  }
  if (state.reloadWaiting) scheduleReload();
}

$('#reject-form').addEventListener('submit', event => {
  event.preventDefault();
  closeReject(true);
});
$('#reject-text').addEventListener('input', event => {
  growInput(event.target);
  rejectPop.querySelector('.send').disabled = !event.target.value.trim();
});
submitOnEnter($('#reject-text'), $('#reject-form'));
rejectPop.querySelector('[data-close]').addEventListener('click', () => closeReject(false));
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !isDragging()) closeReject(false); });
document.addEventListener('pointerdown', event => { if (!rejectPop.hidden && !rejectPop.contains(event.target)) closeReject(false); });

/* ── 거르기 · 맨 위 막대의 칩 ─────────────────────────── */

/* 칩 하나를 고름: 전체 · 마감 지남 · 상위 일 가운데 하나 */
$('#groups').addEventListener('click', event => {
  const button = event.target.closest('.group');
  if (!button) return;
  state.group = button.dataset.group || null;
  setShow(button.dataset.show ?? 'all');
  closeThread();
  render();
});

/* 마감 지남으로 거르기를 주소에 남김(전체면 칸을 뺌): 새로 고쳐도 그대로. 다른 보기로 가는 링크에는 붙지 않음 */
function setShow(show) {
  if (state.show === show) return;
  state.show = show;
  history.replaceState(null, '', showUrl(location.href, show));
}

/* 스프린트를 고름(고르는 창): 주소에 남기고(새로 고쳐도 그대로, 다른 보기로도 따라감) 다시 그림 */
function setSprint(pick) {
  history.replaceState(null, '', sprintUrl(location.href, pick));
  closeThread();
  render();
}

/* 안 읽은 댓글: 누르면 안 읽은 핀이 있는 카드로 감(여럿이면 칸 차례로), 핀에 빨간 고리. 거르개에 가린 카드면 전체로(고른 스프린트 밖이면 스프린트도) */
function nextUnread() {
  const ids = columnsOf().flatMap(col => col.cards)
    .filter(card => card.unread > 0).map(card => card.id);
  if (!ids.length) return;
  const next = ids[(ids.indexOf(state.data.pointer?.me?.ticket) + 1) % ids.length];
  if (!visibleCards().some(card => card.id === next)) {
    state.group = null;
    setShow('all');
    if (!inSprint(ticketById(next), sprintNow(), sprints())) history.replaceState(null, '', sprintUrl(location.href, 'all'));
    render();
  }
  select(next);
  revealCard(next, true);
}

function revealCard(id, pingPin) {
  const node = cardNodes.get(id);
  if (!node?.isConnected) return;
  node.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest', inline: 'nearest' });
  node.focus({ preventScroll: true });
  if (pingPin) replay(node.querySelector(':scope > .pin'), 'is-ping');
}

/* 좁은 폭에서 처음 열면 내가 보는 카드의 칸부터 보이게 */
function scrollToMine() {
  const column = cardNodes.get(state.data.pointer?.me?.ticket)?.closest('.column');
  if (column) board.scrollLeft = Math.max(0, column.offsetLeft - 40);
}

/* 창 자리 따라가기 */
function repositionPops() {
  placeThread();
  placeReject();
}
board.addEventListener('scroll', repositionPops, { passive: true });
window.addEventListener('scroll', placeReject, { passive: true });
window.addEventListener('resize', placeReject);

/* ── 시작 ─────────────────────────────────────────────── */

// 첫 그리기 전에 정적 글을 채움(보드 답이 오면 그 보드의 언어로 맞춤)
bootLang();
const topbar = mountTopbar({
  board: () => state.data,
  unread: () => cards().reduce((sum, card) => sum + unreadOf(card), 0),
  onViewing: id => revealCard(id, false),
  onUnread: nextUnread,
  reload: scheduleReload,
  onEvent: event => {
    if (event.ticket && isAi(event.by)) state.flash.add(event.ticket);
    threadEvent(event.ticket);
  },
  onPointer: renderPresence,
  // 듣는 대화가 붙거나 떨어지면 빈 보드 글이 바뀜
  onListeners: () => { if (state.data) renderStart(); },
  // 실시간 줄이 끊기면 새 카드 만들기 줄을 숨김. 다시 이어지면 읽기만 되는 보드인지 다시 물음(서버를 바꿔 띄웠을 수 있음)
  onLive: live => {
    const back = live && !state.live;
    state.live = live;
    if (!state.data) return;
    render();
    if (back) probeReadOnly();
  },
  onHelp: () => { if (state.data) openTour(); },
});
// 빈 보드 글의 높이 기록(칸 띠가 꼬리말까지 첫 화면 안에 들게. 숨으면 0)
new ResizeObserver(() => {
  document.documentElement.style.setProperty('--start-h', `${Math.ceil(start.getBoundingClientRect().height)}px`);
}).observe(start);
setupThread({
  card: ticketById,
  people: () => state.data?.people ?? [],
  board: () => state.data,
  anchor: id => cardNodes.get(id)?.querySelector(':scope > .pin'),
  select,
  changed: () => { renderPins(); topbar.render(); },
});
enableDrag(board, {
  findTarget: columnAt,
  placeSlot,
  scrollEdge,
  onStart: id => { closeThread(); closeReject(false); select(id); },
  onDrop,
  onEnd: () => { if (state.reloadWaiting) scheduleReload(); },
});
reloadBoard();
