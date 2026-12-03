/* 내 차례(규격 Ⅳ-6): 나에게 온 요청을 그 자리에서 끝내는 목록. 네 화면이 같이 씀.
   맨 위 막대의 "내 차례 n건" 칩을 누르면 떠 있는 창으로 열리고(mountTurns), 담당별의 '나' 구역에는 그대로 펼쳐 둠(turnList).
   choose 고르기 · approve 승인 · answer 답하기가 '내 차례', fyi 참고는 아래에 접어 두고 펴면 읽음.
   승인은 끝난 일의 확인 방식이 사람의 승인(ask)일 때만 옴(자동이면 서버가 끝내고 새로 끝난 일로 알림, report.js) */
import * as api from './api.js';
import { personOf, firstOfKind, routeText, countOf } from './model.js';
import { escapeHtml, ICON, showError, fromFileTag } from './ui.js';
import { t, tHtml, applyText } from './i18n.js';

/* 요청 종류마다 할 일(첫 줄)과 종류 딱지 */
const VERB = { choose: 'turn.verb.choose', approve: 'turn.verb.approve', answer: 'turn.verb.answer' };
const KIND = { choose: 'word.kind.choose', approve: 'word.kind.approve', answer: 'word.kind.answer', fyi: 'word.kind.fyi' };
/* 댓글 요청의 번호: id 가 "T-12:c4" 꼴이면 4 */
const commentNumber = request => Number(request.id.split(':c')[1]);

/**
 * 한 줄 적어 보내는 칸(새로 끝난 일 창의 되돌리기도 씀): 비어 있으면 보내기가 흐리고, 눌러도 안 보내지고 안내가 뜸.
 * @param {{draft?: string, busy?: boolean, hint?: string}} state 그 항목의 화면 상태: 적던 글, 보내는 중, 안내 한 줄
 * @param {'answer'|'reason'} kind 답하기 · 되돌리는 이유(보낼 때 form 의 data-form 으로 가름)
 * @param {string} placeholderKey 빈 칸의 안내 글의 열쇠
 * @returns {string}
 */
export function formHtml(state, kind, placeholderKey) {
  const empty = !state.draft?.trim();
  return `<form class="ask-form" data-form="${kind}">
      <input class="ask-input" type="text" placeholder="${escapeHtml(t(placeholderKey))}" aria-label="${escapeHtml(t(placeholderKey))}" value="${escapeHtml(state.draft ?? '')}">
      <button class="act is-primary" type="submit" aria-disabled="${empty}"${state.busy ? ' disabled' : ''}>${escapeHtml(t('comment.send'))}</button>
      <button class="act" type="button" data-act="cancel">${escapeHtml(t('turn.cancel'))}</button>
    </form>${state.hint ? `<p class="ask-hint" role="alert">${escapeHtml(state.hint)}</p>` : ''}`;
}

/**
 * 근거 수 한 줄(승인 · 새로 끝난 일): 확인한 것 · 못 한 것 · 그림 수. 수는 보드 카드에서.
 * @param {object} card 보드 답의 카드(checksVerified · checksTotal · imageCount)
 * @returns {string}
 */
export const proofHtml = card => `<p class="ask-proof">${tHtml('turn.proofHtml', {
  verified: countOf(card.checksVerified), open: countOf(card.checksTotal) - countOf(card.checksVerified), images: countOf(card.imageCount),
})}</p>`;

/**
 * 끝낸 항목의 한 줄: "처리함 · T-15 되돌림"(1.6초 뒤 빠짐).
 * @param {string} text 끝낸 일의 글
 * @returns {string}
 */
export const doneHtml = text => `${ICON.check}<span><b>${escapeHtml(t('turn.done'))}</b> · ${escapeHtml(text)}</span>`;

/**
 * 내 차례 목록 하나를 box 안에 둠.
 * @param {HTMLElement} box 목록을 그릴 자리
 * @param {object} options
 * @param {() => object|null} options.board 지금 보드 답(사람 · 카드 · 알림 설정 · 듣는 대화)
 * @param {() => void} options.onChange 한 일을 처리한 뒤(보드 · 칩을 다시 읽게)
 * @returns {{refresh: () => Promise<void>, closeNotes: () => void}} refresh 는 요청을 다시 읽어 그림, closeNotes 는 펼친 참고를 접음
 */
export function turnList(box, { board, onChange }) {
  // 읽기 전 글은 열쇠 칸: 보드 답보다 먼저 그려져도 보드의 언어로 바뀜(그 뒤 목록을 그리면 사라짐)
  box.innerHTML = `
    <div class="asks"><p class="turns-empty" data-t="turn.loading"></p></div>
    <div class="notes" hidden>
      <button class="fold-btn" type="button" aria-expanded="false"></button>
      <ol class="notes-list" hidden></ol>
    </div>`;
  applyText(box);
  const asks = box.querySelector('.asks');
  const notesWrap = box.querySelector('.notes');
  const notesButton = box.querySelector('.fold-btn');
  const notesList = box.querySelector('.notes-list');

  /* requests: 서버가 준 기다리는 요청 + 처리해서 '처리함' 줄로 잠깐 남은 것. local: 요청마다 화면에서만 쓰는 것 */
  let requests = [];
  const tickets = new Map();
  const local = new Map();
  let notesOpen = false;
  const person = id => personOf(id, board()?.people);
  const titleOf = id => board()?.tickets.find(ticket => ticket.id === id)?.title ?? '';
  const mine = request => local.get(request.id) ?? local.set(request.id, {}).get(request.id);

  /* 읽기: 고르기는 선택지를 보이려고 그 티켓 한 장을 함께 읽음(승인의 근거 수는 보드 카드에 있어 안 읽음) */
  async function load() {
    const startedAt = Date.now();
    const fresh = await api.getMyTurns();
    const need = [...new Set(fresh.filter(r => r.kind === 'choose').map(r => r.ticket))];
    const loaded = await Promise.all(need.map(id => api.getTicket(id).catch(() => null)));
    loaded.forEach((ticket, i) => tickets.set(need[i], ticket));
    // 끝낸 뒤에 읽었는데도 같은 번호가 오면(다시 확인 필요로 옴 등) 새 요청으로 봄
    for (const request of fresh) if (local.get(request.id)?.finishedAt < startedAt) local.delete(request.id);
    const finishing = requests.filter(r => local.get(r.id)?.doneText && !local.get(r.id).gone && !fresh.some(f => f.id === r.id));
    requests = [...fresh, ...finishing];
  }

  async function refresh() {
    try { await load(); } catch (error) { showError(error); }
    render();
  }

  /* 내 차례: 항목마다 따로 그려서, 적던 글이 다른 항목의 변화에 지워지지 않게 함 */
  function render() {
    const turns = requests.filter(r => r.kind !== 'fyi' && !local.get(r.id)?.gone);
    if (!turns.length) {
      asks.innerHTML = `<p class="turns-empty">${escapeHtml(t('turn.empty'))}</p>`;
    } else {
      const nodes = turns.map(request => {
        let node = asks.querySelector(`:scope > [data-req="${CSS.escape(request.id)}"]`);
        if (!node) {
          node = document.createElement('article');
          node.className = 'ask';
          node.dataset.req = request.id;
        }
        const state = mine(request);
        const html = askHtml(request, state);
        if (node.lastHtml !== html) {
          node.lastHtml = html;
          node.classList.toggle('is-done', Boolean(state.doneText));
          node.innerHTML = html;
        }
        return node;
      });
      const have = [...asks.children];
      if (nodes.length !== have.length || nodes.some((node, i) => node !== have[i])) asks.replaceChildren(...nodes);
    }
    paintRoutes();
    renderNotes();
  }

  /* 요청 한 장: 첫 줄은 할 일과 종류 딱지, 그 아래 누가 · 어느 티켓, 실제 물음, 그 자리에서 끝내는 단추 */
  function askHtml(request, state) {
    if (state.doneText) return doneHtml(state.doneText);
    const who = person(request.by);
    const ticket = tickets.get(request.ticket);
    const said = request.kind === 'answer' ? `“${escapeHtml(request.ask)}”` : escapeHtml(request.ask);
    const head = `
      <div class="ask-head">
        <span class="avatar" style="--who:${escapeHtml(who.color)}">${escapeHtml(who.short)}</span>
        <a class="ask-title" href="${escapeHtml(api.detailUrl(request.ticket))}"><b class="ask-verb">${escapeHtml(t(VERB[request.kind]))}</b><span class="ask-from">${escapeHtml(who.name)} · ${escapeHtml(request.ticket)} ${escapeHtml(titleOf(request.ticket))}</span></a>
        ${fromFileTag(request)}<span class="kind-tag">${escapeHtml(t(KIND[request.kind]))}</span>
      </div>
      ${request.ask ? `<p class="ask-text">${said}</p>` : ''}`;
    if (request.kind === 'choose') {
      const decision = ticket?.decision;
      if (!decision?.options?.length) return `${head}<p class="ask-note"><a href="${escapeHtml(api.detailUrl(request.ticket))}">${escapeHtml(t('turn.pickInDetail'))}</a></p>`;
      const options = decision.options.map(option => `<button class="act" type="button" data-act="pick" data-key="${escapeHtml(option.key)}"><span class="key">${escapeHtml(option.key)}</span>${escapeHtml(option.name)}${option.recommended ? `<span class="rec">${escapeHtml(t('detail.option.recommended'))}</span>` : ''}</button>`).join('');
      return `${head}<div class="ask-actions">${options}</div>${decision.note ? `<p class="ask-note">${escapeHtml(decision.note)}</p>` : ''}`;
    }
    if (request.kind === 'approve') {
      const card = board()?.tickets.find(other => other.id === request.ticket);
      return head + (card ? proofHtml(card) : '') + (state.open === 'reason'
        ? formHtml(state, 'reason', 'board.reject.placeholder')
        : `<div class="ask-actions"><button class="act is-primary" type="button" data-act="approve">${escapeHtml(t('turn.approve'))}</button><button class="act" type="button" data-act="open" data-form="reason">${escapeHtml(t('board.reject.send'))}</button></div>`);
    }
    return head + (state.open === 'answer'
      ? `${formHtml(state, 'answer', 'turn.answer.placeholder')}<p class="aim-route"></p>`
      : `<div class="ask-actions"><button class="act" type="button" data-act="open" data-form="answer">${escapeHtml(t('turn.answer'))}</button></div>`);
  }

  /* 참고: 할 일 없는 알림. 숫자는 참고 수, 안 읽은 것이 있으면 ! */
  function renderNotes() {
    const notes = requests.filter(r => r.kind === 'fyi');
    notesWrap.hidden = !notes.length;
    const unread = notes.filter(note => !mine(note).read).length;
    notesButton.setAttribute('aria-expanded', String(notesOpen));
    notesButton.innerHTML = `${ICON.chevron}${tHtml('turn.fyiHtml', { n: notes.length })}${unread ? `<span class="mark" aria-label="${escapeHtml(t('turn.fyi.unread', { n: unread }))}">!</span>` : ''}`;
    notesList.hidden = !notesOpen;
    notesList.innerHTML = [...notes].reverse().map(note => {
      const who = person(note.by);
      return `<li><a class="fyi" href="${escapeHtml(api.detailUrl(note.ticket))}">
        <span class="avatar" style="--who:${escapeHtml(who.color)}">${escapeHtml(who.short)}</span>
        <span class="fyi-text"><span class="ask-from">${escapeHtml(who.name)} · ${escapeHtml(note.ticket)} ${escapeHtml(titleOf(note.ticket))}</span><span>${escapeHtml(note.ask)}</span></span>${fromFileTag(note)}
        <span class="kind-tag is-fyi">${escapeHtml(t('word.kind.fyi'))}</span>
      </a></li>`;
    }).join('');
  }

  /* 참고를 펴면 읽음: 티켓마다 가장 큰 댓글 번호까지 POST …/read */
  async function readNotes() {
    const unread = requests.filter(r => r.kind === 'fyi' && !mine(r).read);
    const upTo = new Map();
    for (const note of unread) upTo.set(note.ticket, Math.max(upTo.get(note.ticket) ?? 0, commentNumber(note)));
    try {
      await Promise.all([...upTo].map(([id, n]) => api.markRead(id, n)));
      unread.forEach(note => { mine(note).read = true; });
      render();
      onChange();
    } catch (error) {
      showError(error);
    }
  }

  /* 끝낸 항목: '처리함' 한 줄로 바뀌었다가 1.6초 뒤 빠짐 */
  function finish(request, text) {
    const state = Object.assign(mine(request), { doneText: text, open: null, hint: null, busy: false, finishedAt: Date.now() });
    render();
    onChange();
    // 그사이 같은 번호의 새 요청이 와서 local 이 바뀌었으면 그것은 건드리지 않음
    setTimeout(() => { state.gone = true; render(); }, 1600);
  }

  /* 서버에 보내기. 실패하면 서버의 말을 보이고 항목은 그대로 둠 */
  async function act(request, send, doneText) {
    const state = mine(request);
    if (state.busy) return;
    state.busy = true;
    render();
    try {
      await send();
      finish(request, doneText);
    } catch (error) {
      state.busy = false;
      render();
      showError(error);
    }
  }

  const requestOf = element => requests.find(r => r.id === element.closest('[data-req]')?.dataset.req);
  const focusInput = request => asks.querySelector(`[data-req="${CSS.escape(request.id)}"] .ask-input`)?.focus();

  /* 답 칸 아래 닿는 대화 한 줄(댓글 칸과 같은 셈, 받는 사람은 물은 쪽). 글은 그린 뒤에 채워서,
     듣는 대화가 바뀌면 그 줄만 바뀌고 적던 칸은 다시 그리지 않음 */
  function paintRoutes() {
    for (const line of asks.querySelectorAll('[data-req] .aim-route')) {
      const request = requestOf(line);
      if (request) line.textContent = routeText({ to: request.by, people: board()?.people, listeners: board()?.listeners, delivery: board()?.delivery, person, preview: api.previewSession });
    }
  }
  document.addEventListener('listeners-changed', paintRoutes);

  /* 단추: 고르기 · 승인 · 이유/답 칸 열기 · 취소 · 참고 펴고 접기 */
  box.addEventListener('click', event => {
    if (event.target.closest('.notes > .fold-btn')) {
      notesOpen = !notesOpen;
      render();
      if (notesOpen) readNotes();
      return;
    }
    const button = event.target.closest('[data-act]');
    const request = button && requestOf(button);
    if (!request) return;
    const state = mine(request);
    const { act: what } = button.dataset;
    if (what === 'pick') {
      const key = button.dataset.key;
      const name = tickets.get(request.ticket)?.decision?.options?.find(o => o.key === key)?.name ?? '';
      act(request, () => api.pickDecision(request.ticket, key), name ? t('detail.picked.name', { key, name }) : t('detail.picked', { key }));
    } else if (what === 'approve') {
      const done = firstOfKind(board(), 'done');
      act(request, () => api.moveTicket(request.ticket, { status: done.id }), t('turn.approved', { id: request.ticket, name: done.name }));
    } else if (what === 'open') {
      Object.assign(state, { open: button.dataset.form, hint: null });
      render();
      focusInput(request);
    } else if (what === 'cancel') {
      Object.assign(state, { open: null, hint: null });
      render();
    }
  });

  /* 한 줄 보내기: 되돌리기는 이유와 함께 첫 하는 중 칸으로, 답하기는 물은 사람에게 그 댓글의 답으로 */
  box.addEventListener('submit', event => {
    event.preventDefault();
    const form = event.target.closest('.ask-form');
    const request = requestOf(form);
    if (!request) return;
    const state = mine(request);
    const text = form.querySelector('.ask-input').value.trim();
    const isReason = form.dataset.form === 'reason';
    if (!text && !(isReason && board()?.notices?.rejectReason === 'off')) {
      state.hint = t(isReason ? 'turn.reason.need' : 'turn.answer.need');
      render();
      focusInput(request);
      return;
    }
    state.draft = '';
    if (isReason) {
      act(request, () => api.moveTicket(request.ticket, { status: firstOfKind(board(), 'doing').id, reason: text || undefined }), t('turn.sentBack', { id: request.ticket }));
    } else {
      act(request, () => api.addComment(request.ticket, { text, intent: 'note', to: [request.by], replyTo: commentNumber(request) }), t('turn.answered'));
    }
  });
  box.addEventListener('input', event => {
    if (!event.target.matches('.ask-input')) return;
    const request = requestOf(event.target);
    if (request) mine(request).draft = event.target.value;
    event.target.form.querySelector('[type="submit"]').setAttribute('aria-disabled', String(!event.target.value.trim()));
  });

  return { refresh, closeNotes: () => { notesOpen = false; } };
}

/**
 * 칩과 떠 있는 창: 칩을 누르면 칩 아래에 목록을 엶.
 * @param {HTMLElement} chip 맨 위 막대의 '내 차례' 칩
 * @param {object} options turnList 와 같음({board, onChange})
 * @returns {{refresh: () => void, close: () => void}} refresh 는 창이 열려 있을 때만 다시 읽음(묶어서 한 번)
 */
export function mountTurns(chip, options) {
  // 창의 틀: 고정 글은 열쇠 칸(언어가 바뀌면 applyText 가 함께 바꿈)
  const pop = document.createElement('section');
  pop.className = 'pop turn-pop';
  pop.setAttribute('role', 'dialog');
  pop.dataset.tAria = 'turn.title';
  pop.hidden = true;
  pop.innerHTML = `
    <div class="pop-head"><span class="title" data-t="turn.title"></span>
      <button class="icon-btn" type="button" data-close data-t-aria="ui.close">${ICON.close}</button></div>
    <div class="turn-body"></div>`;
  applyText(pop);
  document.body.append(pop);
  const list = turnList(pop.querySelector('.turn-body'), options);

  /* 창 열기 · 닫기: 칩 아래에 붙이고, 화면 밖으로 안 나가게 */
  function place() {
    const anchor = chip.getBoundingClientRect();
    const edge = 12;
    const left = Math.min(Math.max(edge, anchor.left), document.documentElement.clientWidth - pop.offsetWidth - edge);
    const top = anchor.bottom + 8;
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
    pop.style.maxHeight = `${Math.max(200, window.innerHeight - top - edge)}px`;
  }
  async function open() {
    pop.hidden = false;
    chip.setAttribute('aria-expanded', 'true');
    place();
    await list.refresh();
    place();
  }
  function close() {
    if (pop.hidden) return;
    pop.hidden = true;
    chip.setAttribute('aria-expanded', 'false');
    list.closeNotes();
  }
  pop.querySelector('[data-close]').addEventListener('click', close);
  chip.setAttribute('aria-expanded', 'false');
  chip.addEventListener('click', () => (pop.hidden ? open() : close()));
  document.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
  document.addEventListener('pointerdown', event => {
    if (!pop.hidden && !pop.contains(event.target) && !chip.contains(event.target)) close();
  });
  window.addEventListener('resize', () => { if (!pop.hidden) place(); });

  return { refresh: api.batchReads(() => (pop.hidden ? undefined : list.refresh())), close };
}
