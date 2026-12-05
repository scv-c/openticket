/* openticket 티켓 상세: detail.html?id=<번호>.
   티켓 한 장(GET /api/tickets/<id>)을 그리고, 사람 · 단계 이름 · 길과 하위의 카드는 보드(GET /api/board)에서,
   기록은 GET /api/events?ticket=<id>, 이 티켓에서 내게 온 열린 물음은 내 차례(GET /api/requests)에서 읽음.
   고치면 서버에 보내고, 실시간 줄(SSE)이 오면 넷을 다시 읽음.
   쪽은 셋으로 나눠 그림: 이 파일(머리 · 하위 · 제목 · 날짜 · 스프린트 고치기), detail-work.js(일), detail-talk.js(댓글 · 기록) */
import * as api from './api.js';
import { statusName, kindOf, localDate, dueLabel, personOf, timeLabel, shortDate, countOf, levelNameOf, ownEntry, shownName,
  sprintsOf, sprintKeyOf, sprintSpan, sprintChoices } from './model.js';
import { mountTopbar } from './topbar.js';
import { whoIsAt, paintPresence, pinHtml, pinLabel } from './marks.js';
import { sendWithConfirm } from './confirm.js';
import { escapeHtml, setHtml, showError, replay, reduceMotion, safely, ICON } from './ui.js';
import { setupWork } from './detail-work.js';
import { setupTalk } from './detail-talk.js';
import { openQuestions } from './composer.js';
import { bootLang, setBoardLang, t } from './i18n.js';

const $ = selector => document.querySelector(selector);
const id = new URLSearchParams(location.search).get('id');
/* 상태 표시: 칸의 종류마다 하나. 색 없이 동그라미 모양으로만 가름(시작 전 빈 · 하는 중 반 · 사람 확인 점 · 끝남 체크) */
const KIND_ICON = {
  todo: '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4.6" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>',
  doing: '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4.6" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M6 1.4a4.6 4.6 0 0 1 0 9.2z" fill="currentColor"/></svg>',
  review: '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4.6" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="6" cy="6" r="2" fill="currentColor"/></svg>',
  done: '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="5.3" fill="currentColor"/><path d="M3.6 6.1 5.2 7.6 8.4 4.4" fill="none" stroke="var(--brand-surface)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

/* 화면 상태: 서버가 준 셋(보드 · 티켓 · 기록) + 이 화면에서만 쓰는 것 */
const state = {
  board: null,     // GET /api/board: 사람, 단계, 카드, 가리키기, 듣는 세션
  ticket: null,    // GET /api/tickets/<id>
  events: [],      // GET /api/events?ticket=<id>
  questions: [],   // 이 티켓에서 내게 온 열린 물음(내 차례에서): 댓글 칸이 먼저 답으로 열림
  choosing: false, // 고른 정하실 것을 다시 고르는 중
  editing: null,   // 고치는 중인 칸(title · start · due · child): 다시 그릴 때 건드리지 않음
  live: true,      // 실시간 줄이 이어져 있나(끊기면 스프린트 칸을 막음)
  readOnly: false, // 읽기만 되는 보드(보드 폴더가 이 서버보다 새 판: 쓰기가 spec_too_new 로 거절됨)
};

/* 읽기 도우미 */
const person = who => personOf(who, state.board?.people);
const cardOf = ticketId => state.board?.tickets.find(ticket => ticket.id === ticketId);
const titleOf = ticketId => cardOf(ticketId)?.title ?? '';
const levelName = level => levelNameOf(state.board, level);
const isTask = () => state.ticket.level === 'task';
const isDone = ticket => kindOf(state.board, ticket.status) === 'done';
const ownerAi = () => { const owner = state.ticket.owner; return owner && person(owner).kind === 'ai' ? person(owner) : null; };
const avatar = (who, extra = '', small = false) => `<span class="avatar${small ? ' is-small' : ''}" style="--who:${escapeHtml(person(who).color)}">${escapeHtml(person(who).short)}${extra}</span>`;
const ownerTag = who => (who ? `<span class="owner" style="--owner:${escapeHtml(person(who).color)}"><i></i>${escapeHtml(person(who).name)}</span>` : `<span>${escapeHtml(t('detail.owner.none'))}</span>`);
const barHtml = (done, total) => (countOf(total) ? `<span class="bar" aria-hidden="true">${Array.from({ length: countOf(total) }, (_, i) => `<i${i < countOf(done) ? ' class="on"' : ''}></i>`).join('')}</span>` : '');

/* ── 읽기 ─────────────────────────────────────────────── */

async function load() {
  let board, ticket, events, questions;
  try {
    [board, ticket, events, questions] = await Promise.all([
      api.getBoard(), api.getTicket(id), api.getEvents(id).catch(() => []), openQuestions(id).catch(() => []),
    ]);
  } catch (error) {
    if (!state.ticket) showNote(error.code === 'not_found' ? t('detail.notFound', { id }) : error.message);
    else showError(error);
    return;
  }
  const first = !state.ticket;
  const freshSummary = state.ticket && state.ticket.summaryAt !== ticket.summaryAt;
  setBoardLang(board);
  Object.assign(state, { board, ticket, events, questions });
  if (board.pointer?.me?.ticket !== id) board.pointer = { ...board.pointer, me: { ticket: id } };
  render();
  if (freshSummary) replay($('#summary'), 'is-fresh');
  if (first) probeReadOnly();
}

const scheduleLoad = api.batchReads(load);

/* 읽기만 되는 보드인지(api.js 의 isReadOnly): 처음 읽은 뒤와 실시간 줄이 다시 이어질 때만 물음 */
async function probeReadOnly() {
  state.readOnly = await api.isReadOnly(state.board);
  render();
}

/* ── 그리기 ───────────────────────────────────────────── */

/* 쪽은 조각마다 그림: 보드의 값 하나로 한 조각이 던져도 다른 조각은 그려지게 */
function render() {
  if (!state.ticket) return;
  document.title = `${state.ticket.id} ${state.ticket.title} · Open ticket`;
  $('#note').hidden = true;
  $('#ticket').hidden = false;
  $('#side-col').hidden = false;
  for (const draw of [renderHead, renderChildren, () => work.render(), () => talk.render(), renderPresence, () => topbar.render()]) safely(draw);
}

/* 티켓 머리: 길 · 제목 · 상태 · 요약 · 한눈 칸 · 댓글 핀 */
function renderHead() {
  const ticket = state.ticket;
  fitCrumb();
  if (state.editing !== 'title') {
    setHtml($('#ticket-title'), `<button class="title-edit" type="button" data-edit="title" title="${escapeHtml(t('detail.title.edit'))}">${escapeHtml(ticket.title)}</button>`);
  }
  setHtml($('#state'), `${ownEntry(KIND_ICON, kindOf(state.board, ticket.status)) ?? ''}${escapeHtml(statusName(state.board, ticket.status))}`);
  const summary = $('#summary');
  summary.textContent = ticket.summary || t('detail.summary.none');
  summary.classList.toggle('is-empty', !ticket.summary);
  $('#summary-by').hidden = !ticket.summaryBy;
  if (ticket.summaryBy) {
    const name = person(ticket.summaryBy).name;
    const by = ticket.summaryAt ? t('detail.summary.byTime', { name, time: timeLabel(ticket.summaryAt) }) : t('detail.summary.by', { name });
    setHtml($('#summary-by'), `${avatar(ticket.summaryBy, '', true)}${escapeHtml(by)}`);
  }
  // 한눈 칸을 다시 써도 스프린트 고르기에 있던 초점은 새 고르기로
  if (state.editing !== 'start' && state.editing !== 'due') {
    const picking = document.activeElement?.matches('.sprint-select');
    setHtml($('#facts'), factsHtml());
    if (picking && !$('#facts').contains(document.activeElement)) $('#facts .sprint-select')?.focus({ preventScroll: true });
  }

  const comments = ticket.comments ?? [];
  const pin = $('#head-pin');
  pin.hidden = !comments.length;
  if (!comments.length) return;
  const unread = talk.unreadCount();
  pin.style.setProperty('--who', person(comments[0].by).color);
  setHtml(pin, pinHtml(person(comments[0].by), comments.length, unread));
  pin.setAttribute('aria-label', pinLabel(comments.length, unread));
}

/* 한눈 칸: task 는 담당 · 시작 · 마감 · 진행, 그 위는 기간과 하위 합계, 마일스톤은 목표 날짜. 날짜는 눌러서 고침.
   task 의 스프린트(스프린트가 있는 보드만)는 고르기 글이 길어 두 칸 폭으로 맨 끝에(칸 사이에 빈자리가 생기지 않게) */
function factsHtml() {
  const ticket = state.ticket;
  const fact = (label, html, extra = '') => `<div${extra}><dt>${escapeHtml(t(label))}</dt><dd${extra.includes('wide') ? ' class="progress"' : ''}>${html}</dd></div>`;
  const facts = [fact('word.field.owner', ownerTag(ticket.owner))];
  if (ticket.level === 'milestone') facts.push(fact('detail.fact.target', dateHtml('due')));
  else if (isTask()) facts.push(fact('word.field.start', dateHtml('start')), fact('word.field.due', dateHtml('due')));
  else facts.push(fact('detail.fact.period', `${dateHtml('start')}<span class="soft">${escapeHtml(t('word.rangeSep').trim())}</span>${dateHtml('due')}`));

  if (isTask()) {
    facts.push(`<div><dt>${escapeHtml(t('detail.fact.progress'))}</dt><dd class="progress"><span>${countOf(ticket.stepsDone)}/${countOf(ticket.stepsTotal)}</span>${barHtml(ticket.stepsDone, ticket.stepsTotal)}</dd></div>`);
  } else {
    const kids = childCards();
    const children = t('detail.fact.children', { done: kids.filter(isDone).length, total: kids.length, stepsDone: countOf(ticket.stepsDone), stepsTotal: countOf(ticket.stepsTotal) });
    facts.push(fact('detail.fact.progress', `<span>${escapeHtml(children)}</span>${barHtml(ticket.stepsDone, ticket.stepsTotal)}`, ' class="wide"'));
  }
  const milestone = (ticket.path ?? []).map(cardOf).find(card => card?.level === 'milestone');
  if (milestone) facts.push(fact('detail.fact.milestone', `<a href="${escapeHtml(api.detailUrl(milestone.id))}">${escapeHtml(milestone.title)}</a>${milestone.due ? `<span class="soft">${escapeHtml(shortDate(milestone.due))}</span>` : ''}`));
  facts.push(fact('detail.fact.created', `${escapeHtml(shortDate(ticket.createdAt))}${ticket.createdBy ? `<span class="soft">${escapeHtml(person(ticket.createdBy).name)}</span>` : ''}`));
  if (isTask() && sprintsOf(state.board).length) facts.push(`<div class="wide"><dt>${escapeHtml(t('word.field.sprint'))}</dt><dd>${sprintHtml()}</dd></div>`);
  return facts.join('');
}

/* 스프린트 고르기: 지금 든 스프린트(설정에 없는 번호는 스프린트 없는 일로 봄)와 바꿀 곳. 차례는 고르는 창과 같음(시작이 늦은 것부터, 오늘이 든 것은 '지금',
   끝난 것은 '지남') · 스프린트 없는 일. 이 컴퓨터에서 쓸 수 있을 때만 바꿈(서버와 이어져 있고 읽기만 되는 보드가 아님). 스프린트 이름은 보드의 글이라 글로만 넣음 */
function sprintHtml() {
  const now = sprintKeyOf(state.ticket, sprintsOf(state.board));
  const options = sprintChoices(state.board, [], localDate()).filter(row => row.pick !== 'all').map(({ pick, sprint, when }) => {
    const text = sprint
      ? [`${shownName(sprint.name)} ${sprintSpan(sprint)}`, when && t(when === 'now' ? 'sprint.now' : 'sprint.ended')].filter(Boolean).join(t('word.sep'))
      : t('sprint.none');
    return `<option value="${escapeHtml(pick)}"${pick === now ? ' selected' : ''}>${escapeHtml(text)}</option>`;
  });
  const writable = state.live && !state.readOnly;
  return `<select class="sprint-select" aria-label="${escapeHtml(t('word.field.sprint'))}"${writable ? '' : ' disabled'}>${options.join('')}</select>`;
}

/* 날짜 단추: 마감에는 남은 날을 붙임(끝난 일은 빼고, 지나면 알림 빨강) */
const DATE_LABEL = { start: 'detail.date.start', due: 'detail.date.due' };
function dateHtml(field) {
  const ticket = state.ticket;
  const value = ticket[field];
  let left = '';
  const due = field === 'due' && value && !isDone(ticket) ? dueLabel(value, localDate()) : null;
  if (due) left = `<span class="soft${due.late ? ' late' : ''}">${escapeHtml(due.when)}</span>`;
  return `<button class="date-edit" type="button" data-edit="${field}" aria-label="${escapeHtml(t(DATE_LABEL[field], { date: shortDate(value) }))}">${escapeHtml(shortDate(value))}</button>${left}`;
}

/* 길: 위 단계부터 바로 위 상위까지 링크 + 번호와 단계 표시. 넘치면 앞 마디부터 "…" 하나로 접음 */
function crumbHtml(folded) {
  const path = state.ticket.path ?? [];
  const parts = path.map(pid => `<a class="parent" href="${escapeHtml(api.detailUrl(pid))}">${escapeHtml(titleOf(pid) || pid)}</a>`);
  if (folded > 0) {
    const hidden = path.slice(0, folded).map(pid => titleOf(pid) || pid).join(' › ');
    parts.splice(0, folded, `<a class="parent" href="${escapeHtml(api.detailUrl(path[folded - 1]))}" title="${escapeHtml(hidden)}" aria-label="${escapeHtml(hidden)}">…</a>`);
  }
  return parts.map(part => `${part}<span class="sep">›</span>`).join('') + `${escapeHtml(state.ticket.id)}<span class="level">${escapeHtml(levelName(state.ticket.level))}</span>`;
}
function fitCrumb() {
  if (!state.ticket) return;
  const crumb = $('#crumb');
  let folded = 0;
  crumb.innerHTML = crumbHtml(folded);
  while (crumb.scrollWidth > crumb.clientWidth && folded < (state.ticket.path?.length ?? 0) - 1) crumb.innerHTML = crumbHtml(++folded);
}

/* 가리키기: 나는 나의 색 테두리 + 옅은 고리, AI 는 역할 색 테두리. 꼬리표는 이름 */
function renderPresence() {
  if (!state.ticket) return;
  paintPresence([$('#ticket')], $('#tags'), id, whoIsAt(state.board?.pointer).get(id) ?? [], person);
}

/* 하위 목록(상위 단계만): 카드는 보드에서. 더할 수 있는 단계는 바로 아래 단계와 task(번호가 글인 단계만, 이름은 levelNameOf) */
const childCards = () => (state.ticket.children ?? []).map(child => cardOf(child.id ?? child)).filter(card => card && !card.archivedAt);
function addableLevels() {
  const levels = state.board?.levels ?? [];
  const at = levels.findIndex(level => level?.id === state.ticket.level);
  return [...new Set([levels[at + 1], levels.at(-1)])].filter(level => typeof level?.id === 'string');
}
function renderChildren() {
  $('#children-box').hidden = isTask();
  if (isTask()) return;
  const kids = childCards();
  $('#children-count').textContent = kids.length;
  if (state.editing !== 'child') setHtml($('#children'), kids.length ? kids.map(card => `<li>${childHtml(card)}</li>`).join('') : `<li><p class="empty-line">${escapeHtml(t('detail.children.empty'))}</p></li>`);
  setHtml($('#add-row'), addableLevels().map(level => `<button class="add-child" type="button" data-add="${escapeHtml(level.id)}">${ICON.plus}${escapeHtml(t('detail.child.add', { level: levelName(level.id) }))}</button>`).join(''));
}

/* 하위 한 줄: 번호 · 제목 · 핀(task) 또는 단계 딱지 / 상태 · 담당 · 마감 · 진행 / 막대 */
function childHtml(card) {
  const due = card.due && !isDone(card) ? dueLabel(card.due, localDate()) : null;
  const ratio = `<span class="ratio">${countOf(card.stepsDone)}/${countOf(card.stepsTotal)}</span>`;
  const dueText = due ? `<span class="${due.late ? 'late' : ''}">${escapeHtml(due.text)}</span>` : '';
  let corner = '<span></span>';
  if (card.level !== 'task') corner = `<span class="level">${escapeHtml(levelName(card.level))}</span>`;
  else if (card.commentCount) {
    const who = person(card.firstCommentBy ?? card.lastCommentBy);
    corner = `<span class="pin" role="img" style="--who:${escapeHtml(who.color)}" aria-label="${escapeHtml(pinLabel(card.commentCount, card.unread))}">${pinHtml(who, card.commentCount, card.unread)}</span>`;
  }
  const lead = card.level === 'task'
    ? `<span class="child-state">${escapeHtml(statusName(state.board, card.status))}</span>`
    : `<span class="child-state">${escapeHtml(t('detail.child.count', { n: card.children?.length ?? 0 }))}</span>`;
  return `<a class="child" href="${escapeHtml(api.detailUrl(card.id))}">
    <span class="child-id">${escapeHtml(card.id)}</span><span class="child-title">${escapeHtml(card.title)}</span>${corner}
    <span class="child-meta">${lead}${ownerTag(card.owner)}${dueText}${ratio}</span>
    ${barHtml(card.stepsDone, card.stepsTotal)}
  </a>`;
}

/* ── 고치기: 제목 · 날짜 ──────────────────────────────── */

/* 누른 칸 자리에 입력 칸을 둠. Enter · 바깥 누르기로 보내고, Esc 로 그만둠 */
function startEdit(field, button) {
  if (state.editing) return;
  state.editing = field;
  const ticket = state.ticket;
  const input = document.createElement('input');
  if (field === 'title') {
    Object.assign(input, { type: 'text', className: 'title-input', value: ticket.title });
    input.setAttribute('aria-label', t('word.field.title'));
  } else {
    Object.assign(input, { type: 'date', className: 'date-input', value: ticket[field] ?? '' });
    input.setAttribute('aria-label', t(field === 'start' ? 'detail.date.startInput' : 'detail.date.dueInput'));
  }
  button.replaceWith(input);
  // 손으로 바꾼 자리라 다음 그리기에서 같은 글이어도 다시 씀(그만두면 단추로 돌아옴)
  $('#facts').lastHtml = $('#ticket-title').lastHtml = null;
  input.focus();
  if (field === 'title') input.select();
  let done = false;
  const finish = value => {
    if (done) return;
    done = true;
    state.editing = null;
    if (value === null || value === (ticket[field] ?? '') || (field === 'title' && !value)) { render(); return; }
    if (field === 'title') saveFields({ title: value });
    else saveFields({ [field]: value || null });
  };
  // 날짜 칸의 change 는 연도를 한 자리씩 칠 때도 와서 쓰지 않음: Enter 나 바깥 누르기로 보냄
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.stopPropagation(); finish(null); }
    if (event.key === 'Enter' && !event.isComposing && event.keyCode !== 229) { event.preventDefault(); finish(input.value.trim()); }
  });
  input.addEventListener('blur', () => finish(input.value.trim()));
}

/* PATCH 보내기. 다른 티켓의 날짜도 바뀌면(needs_confirm) 경고 팝업을 띄우고, 계속이면 confirm 을 붙여 다시 보냄 */
async function saveFields(body) {
  try {
    const result = await sendWithConfirm(
      confirm => api.patchTicket(id, confirm ? { ...body, confirm } : body),
      { ancestors: state.ticket.path ?? [], titleOf },
    );
    if (result?.ticket) Object.assign(state.ticket, result.ticket);
  } catch (error) {
    showError(error);
  }
  render();
  scheduleLoad();
}

$('#ticket').addEventListener('click', event => {
  const edit = event.target.closest('[data-edit]');
  if (edit) { startEdit(edit.dataset.edit, edit); return; }
  if (event.target.closest('#head-pin')) revealComment();
});

/* 스프린트 바꾸기: 고르면 바로 보냄(PATCH {sprint}, 스프린트 없는 일은 null). 보낸 뒤 한눈 칸을 지금 값으로 다시 씀(거절됐으면 고르기도 지금 값으로 돌아감) */
$('#ticket').addEventListener('change', async event => {
  if (!event.target.matches('.sprint-select')) return;
  await saveFields({ sprint: event.target.value === 'none' ? null : event.target.value });
  $('#facts').lastHtml = null;
  render();
});

/* 하위 더하기: 누르면 빈 줄 하나(제목 칸). Enter 로 POST /api/tickets {level, title, parent} */
$('#add-row').addEventListener('click', event => {
  const button = event.target.closest('[data-add]');
  if (!button) return;
  const draft = $('#children .child-input');
  if (draft) { draft.focus(); return; }
  const level = button.dataset.add;
  const name = levelName(level);
  state.editing = 'child';
  const item = document.createElement('li');
  item.innerHTML = `<div class="child"><span class="child-id">${escapeHtml(t('detail.child.new', { level: name }))}</span>`
    + `<input class="child-input" type="text" placeholder="${escapeHtml(t('detail.child.newTitle', { level: name }))}" aria-label="${escapeHtml(t('detail.child.newTitle', { level: name }))}"><span></span></div>`;
  $('#children').querySelector('.empty-line')?.closest('li').remove();
  $('#children').append(item);
  const input = item.querySelector('input');
  input.focus();
  const stop = () => { state.editing = null; $('#children').lastHtml = null; render(); };
  input.addEventListener('keydown', async event => {
    if (event.key === 'Escape') { event.stopPropagation(); stop(); return; }
    if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229) return;
    const title = input.value.trim();
    if (!title || input.disabled) return;
    input.disabled = true;
    try {
      await api.createTicket({ level, title, parent: id });
      state.editing = null;
      $('#children').lastHtml = null;
      await load();
    } catch (error) {
      input.disabled = false;
      input.focus();
      showError(error);
    }
  });
  input.addEventListener('blur', () => { if (!input.disabled && !input.value.trim()) stop(); });
});

/* ── 쪽 안에서 가기 ───────────────────────────────────── */

/* "막힘" 단추: 그 자리로 감 */
document.addEventListener('click', event => {
  const go = event.target.closest('[data-go]');
  if (go) reveal($(`#${go.dataset.go}`));
});

/* 맨 위 "안 읽은 댓글" · 머리 핀: 첫 안 읽은 댓글로 가서 한 번 깜빡임, 없으면 댓글 칸으로 */
function revealComment() {
  const item = $('.comment.is-unread');
  reveal(item ?? $('#comments-box'), Boolean(item));
}
function reveal(node, ping = false) {
  if (!node) return;
  node.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: node.classList.contains('comment') ? 'center' : 'start' });
  if (ping) replay(node, 'is-ping');
}

function showNote(text) {
  $('#note').hidden = false;
  // 읽는 중 글의 열쇠를 떼어 둠(언어가 바뀌어도 이 글을 덮지 않게)
  $('#note').removeAttribute('data-t');
  $('#note').textContent = text;
}

/* 머리 폭이 바뀌면 길을 다시 맞춤 */
new ResizeObserver(() => fitCrumb()).observe($('#ticket'));
document.fonts?.ready.then(fitCrumb);

/* ── 시작 ─────────────────────────────────────────────── */

// 첫 그리기 전에 정적 글을 채움(보드 답이 오면 그 보드의 언어로 맞춤)
bootLang();
const page = { id, state, person, ownerTag, avatar, isTask, ownerAi, load, scheduleLoad, render };
const work = setupWork(page);
const talk = setupTalk({ ...page, linkFigures: work.linkFigures });
const topbar = mountTopbar({
  board: () => state.board,
  unread: () => talk.unreadCount(),
  onViewing: ticketId => (ticketId === id ? reveal($('#ticket')) : location.assign(api.detailUrl(ticketId))),
  onUnread: revealComment,
  reload: () => { if (id) scheduleLoad(); },
  onPointer: renderPresence,
  // 실시간 줄이 끊기면 스프린트 칸을 막음. 다시 이어지면 읽기만 되는 보드인지 다시 물음(서버를 바꿔 띄웠을 수 있음)
  onLive: live => {
    const back = live && !state.live;
    state.live = live;
    if (!state.ticket) return;
    render();
    if (back) probeReadOnly();
  },
});
if (!id) {
  showNote(t('detail.noId'));
} else {
  load();
  api.putPointer(id).catch(showError);
}
