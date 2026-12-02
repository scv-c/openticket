/* openticket 작업자별 화면.
   설정의 참여자(people)마다 구역 하나: 머리(맡은 일 수 · 마감 지남 · AI 세션 상태 · 지금 보는 카드)와 그 담당의 task 카드.
   카드는 마감 가까운 순, 끝난 일(끝남 종류의 칸)은 접어 둠. 나의 구역 맨 위에는 내 차례(turn.js 의 목록을 펼쳐 둠).
   카드를 다른 구역으로 끌면 담당을 바꿈(PATCH). 실시간 줄(SSE)이 오면 보드와 내 차례를 다시 읽음 */
import * as api from './api.js';
import { statusName, kindOf, openCounts, boardCards, parentIdOf, localDate, dueLabel, personOf, timeLabel, activeRole, countOf } from './model.js';
import { mountTopbar } from './topbar.js';
import { turnList } from './turn.js';
import { setupThread, closeThread, toggleThread, threadId, threadEvent, placeThread } from './thread.js';
import { whoIsAt, paintPresence, paintPin, pointTo } from './marks.js';
import { enableDrag, isDragging, near } from './drag.js';
import { escapeHtml, ICON, showError, replay, reduceMotion } from './ui.js';

const $ = selector => document.querySelector(selector);
const peopleEl = $('#people');
const cardNodes = new Map();

/* 화면 상태: 서버가 준 보드 한 판(data) + 이 화면에서만 쓰는 것 */
const state = {
  data: null,           // GET /api/board 의 data
  openFolds: new Set(), // '끝난 일'을 편 구역
  reloadWaiting: false, // 끄는 중이라 미룬 다시 읽기
};
let myTurns = null;     // '나' 구역의 내 차례 목록(turnList)

/* 보드 데이터 읽기 도우미 */
const ticketById = id => state.data?.tickets.find(ticket => ticket.id === id);
const cards = () => boardCards(state.data?.tickets ?? []);
const person = id => personOf(id, state.data?.people);
const sectionOf = id => peopleEl.querySelector(`.worker[data-owner="${CSS.escape(id)}"]`);
const isDone = card => kindOf(state.data, card.status) === 'done';
const byDue = (a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id, 'en', { numeric: true });

/* 구역 차례: 사람 먼저, 그다음 AI 역할(설정의 차례 그대로). 뺀 역할(handover)은 구역이 없고, 그 역할이 담당인 카드는 넘겨받은 역할의 구역에 */
function workers() {
  const people = state.data?.people ?? [];
  return [...people.filter(p => p.kind === 'human'), ...people.filter(p => p.kind !== 'human' && !p.handover)];
}
const ownerSection = card => activeRole(state.data?.people ?? [], card.owner);

/* ── 그리기 ───────────────────────────────────────────── */

function render() {
  if (!state.data) return;
  const key = workers().map(worker => `${worker.id}:${worker.kind}`).join('|');
  if (peopleEl.dataset.key !== key) {
    peopleEl.dataset.key = key;
    buildWorkers();
  }
  renderWorkers();
  renderPresence();
  renderPins();
  topbar.render();
  placeThread();
}

/* 구역 틀을 한 번 만듦(참여자가 바뀔 때만). 나의 구역에는 내 차례 자리 */
function buildWorkers() {
  peopleEl.innerHTML = workers().map(worker => {
    const p = person(worker.id);
    const id = escapeHtml(p.id);
    const turns = p.id === 'me'
      ? '<div class="turns-wrap"><h3 class="sub">내 차례 <span class="count" id="turn-count"></span></h3><div class="turns"></div></div>'
      : '';
    return `
    <section class="worker${p.kind === 'human' ? ' is-human' : ''}" data-owner="${id}" style="--who:${escapeHtml(p.color)}" aria-labelledby="name-${id}">
      <header class="worker-head">
        <h2 class="worker-name" id="name-${id}"><i></i>${escapeHtml(p.name)}</h2>
        <span class="session" hidden></span>
        <div class="worker-meta"><span class="counts"></span><button class="looking" type="button" hidden></button></div>
      </header>
      ${turns}
      <div class="cards"></div>
      <div class="fold" hidden>
        <button class="fold-btn" type="button" aria-expanded="false">${ICON.chevron}끝난 일 <span><b></b>건</span></button>
        <div class="cards" hidden></div>
      </div>
    </section>`;
  }).join('');
  const box = peopleEl.querySelector('.turns');
  myTurns = box && turnList(box, { board: () => state.data, onChange: scheduleReload });
  myTurns?.refresh();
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

/* 카드 속: 상위 일 › 번호, 제목, 상태(사람 확인 종류는 테두리 진하게) · 마감과 남은 날(끝남 종류는 뺌) · 진행도 */
function cardBodyHtml(card) {
  const parent = ticketById(parentIdOf(card));
  const due = card.due && !isDone(card) ? dueLabel(card.due, localDate()) : null;
  const review = kindOf(state.data, card.status) === 'review';
  const total = countOf(card.stepsTotal);
  const done = countOf(card.stepsDone);
  const segments = Array.from({ length: total }, (_, i) => `<i${i < done ? ' class="on"' : ''}></i>`).join('');
  return `
    <div class="card-id">${parent ? `<span class="parent">${escapeHtml(parent.title)}</span><span class="sep">›</span>` : ''}${escapeHtml(card.id)}</div>
    <h3 class="card-title">${escapeHtml(card.title)}</h3>
    <div class="card-meta"><span class="state${review ? ' is-review' : ''}">${escapeHtml(statusName(state.data, card.status))}</span>${due ? `<span class="due${due.late ? ' late' : ''}">${escapeHtml(due.text)}</span>` : ''}${total ? `<span class="ratio">${done}/${total}</span>` : ''}</div>
    ${total ? `<div class="bar" aria-hidden="true">${segments}</div>` : ''}`;
}

/* 구역마다: 머리(칸마다 일 수 · 마감 지남 · 세션 · 보는 카드)를 갱신하고 카드를 마감 가까운 순으로 꽂음. 끝난 일은 접힌 칸에.
   일 수는 끝남이 아닌 칸마다 설정 차례로, 0건인 칸은 뺌. 끄는 중에는 카드 자리를 안 바꿈 */
function renderWorkers() {
  const all = cards();
  const today = localDate();
  const placed = new Set();
  const turnCount = $('#turn-count');
  if (turnCount) turnCount.textContent = state.data.myTurnCount ?? 0;
  for (const worker of workers()) {
    const section = sectionOf(worker.id);
    const owned = all.filter(card => ownerSection(card) === worker.id).sort(byDue);
    const active = owned.filter(card => !isDone(card));
    const done = owned.filter(isDone);
    const late = active.filter(card => card.due && card.due < today).length;
    section.querySelector('.counts').innerHTML = [
      ...openCounts(state.data, active).map(status => `${escapeHtml(status.name)} <b>${status.count}</b>건`),
      ...(late ? [`<span class="late">마감 지남 ${late}건</span>`] : []),
    ].join(' · ');
    renderSession(section, worker);
    renderLooking(section, worker.id);

    const fold = section.querySelector('.fold');
    const isOpen = state.openFolds.has(worker.id);
    fold.hidden = done.length === 0;
    fold.querySelector('.fold-btn b').textContent = done.length;
    fold.querySelector('.fold-btn').setAttribute('aria-expanded', String(isOpen));
    fold.querySelector('.cards').hidden = !isOpen;

    for (const card of owned) placed.add(card.id);
    if (isDragging()) continue;
    placeNodes(section.querySelector(':scope > .cards'), active.map(cardNode));
    placeNodes(fold.querySelector('.cards'), done.map(cardNode));
  }
  // 구역에서 빠진 카드(보관, 단계 바뀜, 담당 없음)의 노드는 버림
  if (isDragging()) return;
  for (const [id, node] of cardNodes) if (!placed.has(id)) { node.remove(); cardNodes.delete(id); }
}

/* 순서가 같으면 건드리지 않음(초점 · 핀 움직임 유지) */
function placeNodes(list, want) {
  const have = [...list.children];
  if (want.length !== have.length || want.some((node, i) => node !== have[i])) list.replaceChildren(...want);
}

/* 대화 자리(AI 만): 그 역할로 든 대화 가운데 가장 깨어 있는 것. 적는 중(역할 색 점) · 듣는 중(번지는 점) ·
   쉬는 중(빈 점, 언제부터) · 대화 없음(7일 안에 들은 적 없음, 빈 점). 맡긴 역할(host)은 제 대화가 깨어 있지 않으면
   'OO 대화가 대신 받음'이고 점은 맡은 대화의 상태. 그 역할 몫으로 남은 글(보드 답의 waiting)이 있으면 뒤에 '쌓인 글 n건' */
const SESSION_TEXT = { writing: '적는 중', listening: '듣는 중', resting: '쉬는 중', none: '대화 없음' };
function talkOf(role) {
  const mine = (state.data.listeners ?? []).filter(listener => listener.as === role);
  const now = ['writing', 'listening'].find(name => mine.some(listener => listener.state === name)) ?? (mine.length ? 'resting' : 'none');
  return { now, since: now === 'resting' ? mine.map(listener => listener.since).filter(Boolean).sort().at(-1) : null };
}
function renderSession(section, worker) {
  const slot = section.querySelector('.session');
  slot.hidden = worker.kind !== 'ai';
  if (slot.hidden) return;
  const own = talkOf(worker.id);
  const host = ['writing', 'listening'].includes(own.now) ? null : worker.host ?? null;
  const shown = host ? talkOf(host) : own;
  const waiting = countOf(state.data.waiting?.[worker.id]);
  const key = `${host ?? ''}|${shown.now}|${shown.since ?? ''}|${waiting}`;
  if (slot.dataset.key === key) return;
  slot.dataset.key = key;
  slot.classList.toggle('is-busy', !host && shown.now === 'writing');
  const dot = shown.now === 'writing' ? `<span class="listen-dot" style="--dot:${escapeHtml(person(host ?? worker.id).color)}"></span>`
    : shown.now === 'listening' ? '<span class="listen-dot"></span>' : '<span class="rest-dot"></span>';
  const text = host ? `${escapeHtml(person(host).name)} 대화가 대신 받음`
    : `${SESSION_TEXT[shown.now]}${shown.since ? ` · ${escapeHtml(timeLabel(shown.since))}` : ''}`;
  slot.innerHTML = `${dot}<span>${text}${waiting ? `<span class="waiting"> · 쌓인 글 ${waiting}건</span>` : ''}</span>`;
}

/* 지금 보는 카드(가리키기): 누르면 그 카드로 감 */
function renderLooking(section, id) {
  const button = section.querySelector('.looking');
  const ticket = state.data.pointer?.[id]?.ticket;
  button.hidden = !ticket;
  if (!ticket) return;
  button.dataset.go = ticket;
  button.innerHTML = `<b>${escapeHtml(ticket)}</b> 보는 중`;
}

/* 가리키기: 내 테두리 · AI 테두리와 이름 꼬리표(보드와 같음) */
function renderPresence() {
  const at = whoIsAt(state.data.pointer);
  for (const [id, node] of cardNodes) {
    const who = at.get(id) ?? [];
    paintPresence([node], node.querySelector('.tags'), id, who, person);
    if (who[0] === 'me') node.setAttribute('aria-current', 'true'); else node.removeAttribute('aria-current');
  }
}

/* 댓글 핀: 댓글이 있는 카드에만. 처음 말 건 사람 + 댓글 수 + 안 읽음 ! */
function renderPins() {
  for (const [id, node] of cardNodes) {
    const card = ticketById(id);
    if (card) paintPin(node, card, { person, unread: threadId() === id ? 0 : card.unread || 0 });
  }
}

/* ── 서버 읽기 ────────────────────────────────────────── */

/* 보드 한 판 다시 읽기. 끄는 중이면 끝난 뒤로 미룸 */
let reloadSeq = 0;
async function reload() {
  if (isDragging()) { state.reloadWaiting = true; return; }
  state.reloadWaiting = false;
  const seq = ++reloadSeq;
  let data;
  try {
    data = await api.getBoard();
  } catch (error) {
    if (!state.data) peopleEl.innerHTML = `<p class="people-note">${escapeHtml(error.message)}</p>`;
    else showError(error);
    return;
  }
  if (seq !== reloadSeq) return;
  if (isDragging()) { state.reloadWaiting = true; return; }
  state.data = data;
  render();
}

const scheduleReload = api.batchReads(reload);
const refreshTurns = api.batchReads(() => myTurns?.refresh());

/* ── 누르기 · 가리키기 ────────────────────────────────── */

/* 카드를 누르면 내가 보는 카드로 삼고 서버에 알림 */
function select(id) {
  if (!pointTo(state.data, id)) return;
  renderPresence();
  renderWorkers();
  topbar.render();
}

/* 카드로 가기: 끝난 일이면 접힌 칸을 펴고, 내 테두리를 옮긴 뒤 화면 가운데로. pingPin 이면 핀에 빨간 고리 */
function goTo(id, pingPin) {
  const card = ticketById(id);
  if (!card) return;
  if (isDone(card) && card.owner) { state.openFolds.add(card.owner); renderWorkers(); }
  select(id);
  const node = cardNodes.get(id);
  if (!node?.isConnected) return;
  node.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
  node.focus({ preventScroll: true });
  if (pingPin) replay(node.querySelector(':scope > .pin'), 'is-ping');
}

/* 누르기: 핀이면 댓글 묶음, 보는 중 단추면 그 카드로, 끝난 일 단추면 펴고 접기, 카드면 가리키기. 내 차례 목록은 제 손으로 처리 */
peopleEl.addEventListener('click', event => {
  if (event.target.closest('.turns')) return;
  const pin = event.target.closest('.pin');
  if (pin) { toggleThread(pin.closest('.card').dataset.id); return; }
  const go = event.target.closest('[data-go]');
  if (go) { goTo(go.dataset.go, false); return; }
  const fold = event.target.closest('.fold-btn');
  if (fold) { toggleFold(fold.closest('.worker').dataset.owner); return; }
  const node = event.target.closest('.card');
  if (node) select(node.dataset.id);
});
peopleEl.addEventListener('keydown', event => {
  if ((event.key === 'Enter' || event.key === ' ') && event.target.classList.contains('card')) {
    event.preventDefault();
    select(event.target.dataset.id);
  }
});

function toggleFold(owner) {
  if (state.openFolds.has(owner)) state.openFolds.delete(owner); else state.openFolds.add(owner);
  renderWorkers();
  placeThread();
}

/* 카드를 두 번 누르면 그 티켓의 상세 화면으로 감 */
peopleEl.addEventListener('dblclick', event => {
  const node = event.target.closest('.card');
  if (node && !event.target.closest('.pin')) location.href = api.detailUrl(node.dataset.id);
});

/* 안 읽은 댓글: 누르면 안 읽은 핀이 있는 카드로 감(여럿이면 화면 차례대로 돌아가며) */
function nextUnread() {
  const ids = [...peopleEl.querySelectorAll('.card')].map(node => node.dataset.id)
    .filter(id => ticketById(id)?.unread > 0 && threadId() !== id);
  if (!ids.length) return;
  goTo(ids[(ids.indexOf(state.data.pointer?.me?.ticket) + 1) % ids.length], true);
}

/* ── 끌어 옮기기(담당 바꾸기) ─────────────────────────── */

/* 받을 곳: 커서 아래의 다른 작업자 구역(맨 위 막대 위면 없음). 구역 사이 틈은 반씩 나눠 가짐 */
function workerAt(x, y, drag) {
  if (y < $('#topbar').getBoundingClientRect().bottom) return null;
  const section = [...peopleEl.querySelectorAll('.worker')].find(worker => near(worker.getBoundingClientRect(), x, y));
  return section && section.dataset.owner !== ticketById(drag.id)?.owner ? section : null;
}

/* 빈 틀 자리: 받을 구역이 있으면 마감 순서대로 들어갈 자리, 없으면 원래 자리 */
function placeSlot(target, drag) {
  if (target === drag.slotIn) return;
  drag.slotIn = target;
  if (!target) { drag.node.before(drag.slot); return; }
  const card = ticketById(drag.id);
  const list = target.querySelector(':scope > .cards');
  const before = isDone(card) ? null
    : [...list.querySelectorAll(':scope > .card')].find(node => byDue(card, ticketById(node.dataset.id)) < 0);
  if (before) list.insertBefore(drag.slot, before); else list.append(drag.slot);
}

/* 가장자리 밀기: 좁은 폭에서 화면 밖 구역으로 끌고 갈 때 페이지를 위아래로 밂 */
function scrollEdge(drag) {
  const top = $('#topbar').getBoundingClientRect().bottom;
  const zone = 56;
  let step = 0;
  if (drag.y < top + zone) step = -Math.ceil((top + zone - drag.y) / 3);
  else if (drag.y > window.innerHeight - zone) step = Math.ceil((drag.y - (window.innerHeight - zone)) / 3);
  const before = window.scrollY;
  if (step) window.scrollBy(0, step);
  return window.scrollY !== before;
}

/* 담당 바꾸기: 먼저 구역을 옮겨 보이고 서버에 보냄(PATCH {owner}). 안 되면 제자리로 돌리고 서버의 말을 보임 */
async function handOver(id, owner) {
  const card = ticketById(id);
  if (!card) { render(); return; }
  const from = card.owner;
  card.owner = owner;
  render();
  try {
    const result = await api.patchTicket(id, { owner });
    const now = ticketById(id);
    if (now && result?.ticket) now.owner = result.ticket.owner;
  } catch (error) {
    const now = ticketById(id);
    if (now) now.owner = from;
    showError(error);
  }
  render();
}

/* ── 시작 ─────────────────────────────────────────────── */

const topbar = mountTopbar({
  board: () => state.data,
  unread: () => cards().reduce((sum, card) => sum + (threadId() === card.id ? 0 : card.unread || 0), 0),
  onViewing: id => goTo(id, false),
  onUnread: nextUnread,
  reload: scheduleReload,
  onEvent: event => { threadEvent(event.ticket); refreshTurns(); },
  onPointer: () => { renderPresence(); renderWorkers(); },
  // 대화가 듣기를 걸면 쌓인 글을 받아 수가 바뀜(보드 답의 waiting): 대화 자리를 바로 그리고 보드를 다시 읽음
  onListeners: () => { renderWorkers(); scheduleReload(); },
});
setupThread({
  card: ticketById,
  people: () => state.data?.people ?? [],
  board: () => state.data,
  anchor: id => cardNodes.get(id)?.querySelector(':scope > .pin'),
  select,
  changed: () => { renderPins(); topbar.render(); },
});
enableDrag(peopleEl, {
  findTarget: workerAt,
  placeSlot,
  scrollEdge,
  onStart: id => { closeThread(); select(id); },
  onDrop: ({ id, target }) => handOver(id, target.dataset.owner),
  onEnd: () => (state.reloadWaiting ? scheduleReload() : render()),
});
reload();
