/* openticket 담당별 화면.
   설정의 참여자(people)마다 구역 하나: 머리(맡은 일 수 · 마감 지남 · AI 세션 상태 · 지금 보는 카드)와 그 담당의 task 카드.
   카드는 마감 가까운 순, 끝난 일(끝남 종류의 칸)은 접어 둠. 나의 구역 맨 위에는 내 차례(turn.js 의 목록을 펼쳐 둠).
   AI 역할의 대화가 깨어 있지 않으면 머리에 '연결하는 법'(펴면 지금 듣는 대화가 대신 받게 하는 단추 · 새 대화에 넣을 한 줄),
   구역들 맨 아래에 '역할 더하기' 상자(보드 설정으로).
   맨 위 스프린트 줄의 고르기(sprint-pick.js, 스프린트가 있는 보드만)로 고른 스프린트의 카드만 구역에 놓음(주소 ?sprint=, 내 차례는 그대로 전부).
   카드를 다른 구역으로 끌면 담당을 바꿈(PATCH). 실시간 줄(SSE)이 오면 보드와 내 차례를 다시 읽음 */
import * as api from './api.js';
import { statusName, kindOf, openCounts, boardCards, parentIdOf, localDate, dueLabel, personOf, activeRole, countOf, seatOf, howtoOf, folderText, shownName,
  sprintsOf, sprintPick, sprintUrl, inSprint } from './model.js';
import { hostChoices, refusalText } from './roles.js';
import { mountTopbar } from './topbar.js';
import { mountSprintPick } from './sprint-pick.js';
import { turnList } from './turn.js';
import { seatHtml } from './connect.js';
import { setupThread, closeThread, toggleThread, threadId, threadEvent, placeThread } from './thread.js';
import { whoIsAt, paintPresence, paintPin, pointTo } from './marks.js';
import { enableDrag, isDragging, near } from './drag.js';
import { escapeHtml, ICON, showError, replay, reduceMotion, setHtml, copyLineHtml, safely, mountChipRow } from './ui.js';
import { bootLang, setBoardLang, applyText, t, tHtml, currentLang } from './i18n.js';

const $ = selector => document.querySelector(selector);
const peopleEl = $('#people');
const cardNodes = new Map();

/* 화면 상태: 서버가 준 보드 한 판(data) + 이 화면에서만 쓰는 것 */
const state = {
  data: null,           // GET /api/board 의 data
  openFolds: new Set(), // '끝난 일'을 편 구역
  openHowto: new Set(), // '연결하는 법'을 편 역할
  reloadWaiting: false, // 끄는 중이라 미룬 다시 읽기
};
let myTurns = null;     // '나' 구역의 내 차례 목록(turnList)

/* 보드 데이터 읽기 도우미. 스프린트는 주소의 ?sprint= 로 고른 것(처음 값은 오늘이 든 스프린트, 없으면 전체. 스프린트가 없는 보드는 늘 전체) */
const ticketById = id => state.data?.tickets.find(ticket => ticket.id === id);
const cards = () => boardCards(state.data?.tickets ?? []);
const sprints = () => sprintsOf(state.data);
const sprintNow = () => sprintPick(location.search, sprints(), localDate());
const inPicked = card => inSprint(card, sprintNow(), sprints());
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

/* 쪽은 조각마다 그림: 보드의 값 하나로 한 조각이 던져도 다른 조각은 그려지게 */
function render() {
  if (!state.data) return;
  // 구역 틀은 참여자 · 이름 · 하는 일 · 역할 정의(보드 설정에서 바꾸면 바로 보이게)나 언어가 바뀔 때 다시 만듦
  safely(() => {
    const key = JSON.stringify([currentLang(), ...workers().map(worker => [worker.id, worker.kind, worker.name, worker.about, worker.harness])]);
    if (peopleEl.dataset.key !== key) {
      peopleEl.dataset.key = key;
      buildWorkers();
    }
  });
  for (const draw of [renderSprints, renderWorkers, renderAddRole, renderPresence, renderPins, () => topbar.render(), placeThread]) safely(draw);
}

/* 스프린트 줄: 고르기 하나. 스프린트가 없는 보드는 줄째 숨김(지금 화면 그대로) */
function renderSprints() {
  const html = picker.html();
  $('#sprints-bar').hidden = !html;
  paintSprints(html);
  picker.render();
}

/* 스프린트를 고름(고르는 창): 주소에 남기고(새로 고쳐도 그대로, 다른 보기로도 따라감) 다시 그림 */
function setSprint(pick) {
  history.replaceState(null, '', sprintUrl(location.href, pick));
  closeThread();
  render();
}

/* 구역 틀을 한 번 만듦(참여자가 바뀔 때만). 나의 구역에는 내 차례 자리, AI 역할에는 '연결하는 법' 단추와 펴는 자리. 맨 아래 역할 더하기 상자.
   AI 역할의 이름 옆에 하는 일(흐린 한 줄, 길면 말줄임), 역할 정의는 이름에 마우스를 올리면. 두 값은 남이 건넨 보드의 글일 수 있어 글로만 넣음 */
function buildWorkers() {
  peopleEl.innerHTML = workers().map(worker => {
    const p = person(worker.id);
    const id = escapeHtml(p.id);
    const turns = p.id === 'me'
      ? `<div class="turns-wrap"><h3 class="sub">${escapeHtml(t('people.turns'))} <span class="count" id="turn-count"></span></h3><div class="turns"></div></div>`
      : '';
    const ai = p.kind === 'ai';
    const harness = ai && worker.harness ? ` title="${escapeHtml(t('settings.harness.line', { name: worker.harness }))}"` : '';
    const about = ai && worker.about ? `<span class="worker-about" title="${escapeHtml(worker.about)}">${escapeHtml(worker.about)}</span>` : '';
    return `
    <section class="worker${p.kind === 'human' ? ' is-human' : ''}" data-owner="${id}" style="--who:${escapeHtml(p.color)}" aria-labelledby="name-${id}">
      <header class="worker-head">
        <h2 class="worker-name" id="name-${id}"${harness}><i></i>${escapeHtml(p.name)}</h2>${about}
        <div class="seat"><span class="session" hidden></span>${ai
          ? `<button class="howto-btn" type="button" aria-expanded="false" aria-controls="how-${id}" hidden>${escapeHtml(t('people.howto'))}${ICON.chevron}</button>` : ''}</div>
        <div class="worker-meta"><span class="counts"></span><button class="looking" type="button" hidden></button></div>
      </header>
      ${ai ? `<div class="howto" id="how-${id}" hidden></div>` : ''}
      ${turns}
      <div class="cards" data-t-empty="people.empty"></div>
      <div class="fold" hidden>
        <button class="fold-btn" type="button" aria-expanded="false"></button>
        <div class="cards" data-t-empty="board.empty" hidden></div>
      </div>
    </section>`;
  }).join('') + '<section class="add-role"></section>';
  applyText(peopleEl);
  const box = peopleEl.querySelector('.turns');
  myTurns = box && turnList(box, { board: () => state.data, onChange: scheduleReload });
  myTurns?.refresh();
}

/* 역할 더하기 상자(늘): 역할을 더하고 바꾸는 곳은 보드 설정, AI 에게 말해도 됨 */
function renderAddRole() {
  setHtml(peopleEl.querySelector('.add-role'), `
    <p>${escapeHtml(t('people.addRole'))} <a class="start-go" href="${escapeHtml(api.withSession('settings.html'))}">${escapeHtml(t('settings.open'))}</a></p>
    <p class="add-role-note">${escapeHtml(t('settings.sayToAi'))}</p>`);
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
    <div class="card-id">${parent ? `<span class="parent">${escapeHtml(shownName(parent.title))}</span><span class="sep">›</span>` : ''}${escapeHtml(card.id)}</div>
    <h3 class="card-title">${escapeHtml(card.title)}</h3>
    <div class="card-meta"><span class="state${review ? ' is-review' : ''}">${escapeHtml(statusName(state.data, card.status))}</span>${due ? `<span class="due${due.late ? ' late' : ''}">${escapeHtml(due.text)}</span>` : ''}${total ? `<span class="ratio">${done}/${total}</span>` : ''}</div>
    ${total ? `<div class="bar" aria-hidden="true">${segments}</div>` : ''}`;
}

/* 구역마다: 머리(칸마다 일 수 · 마감 지남 · 세션 · 보는 카드)를 갱신하고 카드를 마감 가까운 순으로 꽂음. 끝난 일은 접힌 칸에.
   카드와 수는 고른 스프린트의 것만. 일 수는 끝남이 아닌 칸마다 설정 차례로, 0건인 칸은 뺌. 끄는 중에는 카드 자리를 안 바꿈 */
function renderWorkers() {
  const [pick, list] = [sprintNow(), sprints()];
  const all = cards().filter(card => inSprint(card, pick, list));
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
      ...openCounts(state.data, active).map(status => tHtml('people.countHtml', { name: status.name, n: status.count })),
      ...(late ? [`<span class="late">${escapeHtml(t('people.late', { n: late }))}</span>`] : []),
    ].join(' · ');
    renderSession(section, worker);
    renderLooking(section, worker.id);

    const fold = section.querySelector('.fold');
    const isOpen = state.openFolds.has(worker.id);
    fold.hidden = done.length === 0;
    setHtml(fold.querySelector('.fold-btn'), `${ICON.chevron}${tHtml('people.doneHtml', { n: done.length })}`);
    fold.querySelector('.fold-btn').setAttribute('aria-expanded', String(isOpen));
    fold.querySelector('.cards').hidden = !isOpen;

    for (const card of owned) placed.add(card.id);
    if (isDragging()) continue;
    placeNodes(section.querySelector(':scope > .cards'), active.map(cardNode));
    placeNodes(fold.querySelector('.cards'), done.map(cardNode));
  }
  alignHeads();
  // 구역에서 빠진 카드(보관, 단계 바뀜, 담당 없음)의 노드는 버림
  if (isDragging()) return;
  for (const [id, node] of cardNodes) if (!placed.has(id)) { node.remove(); cardNodes.delete(id); }
}

/* 순서가 같으면 건드리지 않음(초점 · 핀 움직임 유지) */
function placeNodes(list, want) {
  const have = [...list.children];
  if (want.length !== have.length || want.some((node, i) => node !== have[i])) list.replaceChildren(...want);
}

/* 나란한 AI 구역끼리 머리 높이를 맞춤: 대화 자리가 이름 옆에 드는지(이름 길이 · 대화 상태 · 언어마다 다름)에 따라 옆 구역과 머리 높이가 어긋나지 않게.
   위 끝이 같은 구역끼리 가장 높은 머리에 맞추고, 남는 자리는 줄 사이로 감(people.css 의 .worker-head). 머리 글 · 폭 · 글꼴이 바뀔 때마다 다시 셈 */
function alignHeads() {
  const heads = [...peopleEl.querySelectorAll('.worker:not(.is-human) > .worker-head')];
  for (const head of heads) head.style.minHeight = '';
  const rows = new Map();
  for (const head of heads) {
    const top = Math.round(head.getBoundingClientRect().top);
    rows.set(top, [...(rows.get(top) ?? []), head]);
  }
  for (const row of rows.values()) {
    if (row.length < 2) continue;
    const tallest = Math.max(...row.map(head => head.getBoundingClientRect().height));
    for (const head of row) head.style.minHeight = `${tallest}px`;
  }
}
addEventListener('resize', alignHeads);
document.fonts.addEventListener('loadingdone', alignHeads);

/* 대화 자리(AI 만, model.js 의 seatOf): 그 역할로 든 대화 가운데 가장 깨어 있는 것. 적는 중(역할 색 점) · 듣는 중(번지는 점) ·
   쉬는 중(빈 점, 언제부터) · 대화 없음(7일 안에 들은 적 없음, 빈 점). 맡긴 역할(host)은 제 대화가 깨어 있지 않으면
   'OO 대화가 대신 받음'이고 점은 맡은 대화의 상태. 그 역할 몫으로 남은 글(보드 답의 waiting)이 있으면 뒤에 '쌓인 글 n건'.
   제 대화도 맡은 대화도 깨어 있지 않으면 옆에 '연결하는 법' 단추 */
function renderSession(section, worker) {
  const slot = section.querySelector('.session');
  slot.hidden = worker.kind !== 'ai';
  if (slot.hidden) return;
  const seat = seatOf({ role: worker.id, people: state.data.people, listeners: state.data.listeners ?? [], waiting: state.data.waiting });
  renderHowto(section, worker, seat);
  const key = `${seat.host ?? ''}|${seat.now}|${seat.since ?? ''}|${seat.waiting}`;
  if (slot.dataset.key === key) return;
  slot.dataset.key = key;
  slot.classList.toggle('is-busy', !seat.host && seat.now === 'writing');
  slot.innerHTML = seatHtml(seat, worker.id, person);
}

/* 연결하는 법(펴면 머리 아래, model.js 의 howtoOf): 다른 AI 역할의 대화가 깨어 있으면 그 대화가 대신 받게 하는 단추(층 ② 먼저), 새 대화에 넣을 한 줄.
   연결되면(깨어 있으면), 또는 보일 것이 없으면(깨어 있는 다른 대화가 없고 번호 · 이름이 받는 꼴이 아님) 단추와 펼친 자리를 감춤 */
function renderHowto(section, worker, seat) {
  const button = section.querySelector('.howto-btn');
  const panel = section.querySelector('.howto');
  const { line, host } = howtoOf({ role: worker.id, people: state.data.people, listeners: state.data.listeners ?? [] });
  const offered = !seat.awake && Boolean(line || host);
  const open = offered && state.openHowto.has(worker.id);
  button.hidden = !offered;
  button.setAttribute('aria-expanded', String(open));
  panel.hidden = !open;
  if (!open) return;
  setHtml(panel, `
    ${host ? `<p><b>${escapeHtml(t('people.howto.host'))}</b> <button class="start-go host-btn" type="button" data-host="${escapeHtml(host)}">${escapeHtml(t('settings.host.button', { name: person(host).name }))}</button></p>` : ''}
    ${line ? `<p><b>${escapeHtml(t('settings.newTalk.label'))}</b> ${escapeHtml(folderText(state.data, ['people.howto.say', 'people.howto.sayFolder']))}</p>
    ${copyLineHtml(line)}` : ''}
    <p class="howto-note">${escapeHtml(t(host ? 'people.howto.noteHost' : 'people.howto.note', { name: host && person(host).name }))}</p>`);
}

/* 대신 받게 하기(연결하는 법의 단추): 서버에 맡기기를 보내고(POST /api/people), 되면 보드를 다시 읽음(대화 자리가 'OO 대화가 대신 받음'으로).
   안 되면 까닭 이름의 화면 글 */
async function hostFrom(button) {
  const role = button.closest('.worker').dataset.owner;
  button.disabled = true;
  try {
    await api.changePeople({ action: 'host', id: role, host: button.dataset.host });
    scheduleReload();
  } catch (error) {
    button.disabled = false;
    const hosted = hostChoices({ role, people: state.data.people }).hosted.map(id => person(id).name);
    showError({ message: refusalText(error, { name: person(role).name, hosted, action: 'host' }) });
  }
}

function toggleHowto(owner) {
  if (state.openHowto.has(owner)) state.openHowto.delete(owner); else state.openHowto.add(owner);
  renderWorkers();
}

/* 다른 화면의 '연결하는 법 ›'(주소 #how-<역할>)으로 오면 그 역할의 연결하는 법을 펴고 그 구역으로 감 */
function openHowtoFromHash() {
  const worker = workers().find(w => w.kind === 'ai' && location.hash === `#how-${encodeURIComponent(w.id)}`);
  if (!worker) return;
  state.openHowto.add(worker.id);
  renderWorkers();
  const section = sectionOf(worker.id);
  section?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  section?.querySelector('.howto-btn:not([hidden])')?.focus({ preventScroll: true });
}
addEventListener('hashchange', () => { if (state.data) openHowtoFromHash(); });

/* 지금 보는 카드(가리키기): 누르면 그 카드로 감. 가리키기 파일의 값이 글이 아니면(손으로 고친 보드) 없는 것으로 */
function renderLooking(section, id) {
  const button = section.querySelector('.looking');
  const pointed = state.data.pointer?.[id]?.ticket;
  const ticket = typeof pointed === 'string' ? pointed : null;
  button.hidden = !ticket;
  if (!ticket) return;
  button.dataset.go = ticket;
  button.innerHTML = tHtml('people.lookingHtml', { id: ticket });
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
  setBoardLang(data);
  const first = !state.data;
  state.data = data;
  render();
  if (first) openHowtoFromHash();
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

/* 카드로 가기: 고른 스프린트 밖이면 전체로, 끝난 일이면 접힌 칸을 펴고, 내 테두리를 옮긴 뒤 화면 가운데로. pingPin 이면 핀에 빨간 고리 */
function goTo(id, pingPin) {
  const card = ticketById(id);
  if (!card) return;
  if (!inPicked(card) && cards().includes(card)) setSprint('all');
  if (isDone(card) && card.owner) { state.openFolds.add(card.owner); renderWorkers(); }
  select(id);
  const node = cardNodes.get(id);
  if (!node?.isConnected) return;
  node.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
  node.focus({ preventScroll: true });
  if (pingPin) replay(node.querySelector(':scope > .pin'), 'is-ping');
}

/* 누르기: 핀이면 댓글 묶음, 보는 중 단추면 그 카드로, 끝난 일 · 연결하는 법 단추면 펴고 접기, 대신 받기 단추면 맡기기, 카드면 가리키기. 내 차례 목록은 제 손으로 처리 */
peopleEl.addEventListener('click', event => {
  if (event.target.closest('.turns')) return;
  const host = event.target.closest('.host-btn');
  if (host) { hostFrom(host); return; }
  const pin = event.target.closest('.pin');
  if (pin) { toggleThread(pin.closest('.card').dataset.id); return; }
  const go = event.target.closest('[data-go]');
  if (go) { goTo(go.dataset.go, false); return; }
  const fold = event.target.closest('.fold-btn');
  if (fold) { toggleFold(fold.closest('.worker').dataset.owner); return; }
  const howto = event.target.closest('.howto-btn');
  if (howto) { toggleHowto(howto.closest('.worker').dataset.owner); return; }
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

/* 안 읽은 댓글: 누르면 안 읽은 핀이 있는 카드로 감(여럿이면 화면 차례대로 돌아가며). 고른 스프린트 안에 없고 밖에 있으면 전체로 돌려 찾음 */
function nextUnread() {
  const unreadIds = () => [...peopleEl.querySelectorAll('.card')].map(node => node.dataset.id)
    .filter(id => ticketById(id)?.unread > 0 && threadId() !== id);
  let ids = unreadIds();
  if (!ids.length && cards().some(card => card.unread > 0 && threadId() !== card.id && !inPicked(card))) {
    setSprint('all');
    ids = unreadIds();
  }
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

// 첫 그리기 전에 정적 글을 채움(보드 답이 오면 그 보드의 언어로 맞춤)
bootLang();
// 스프린트 줄(ui.js 의 mountChipRow, 보드 · 일정의 거르는 줄과 같은 틀)과 그 고르기
const paintSprints = mountChipRow($('#sprints-bar'));
const picker = mountSprintPick($('#sprints-bar'), { board: () => state.data, pick: sprintNow, onPick: setSprint });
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
