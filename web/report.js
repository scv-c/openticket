/* 새로 끝난 일: 끝난 일의 확인 방식이 '자동으로 끝내고 보고'(notify)일 때 AI 가 끝낸 일. 네 화면이 같이 씀.
   맨 위 막대에 안 본 것이 있을 때만 "새로 끝난 일 n건" 칩(보드 답의 reportCount). 누르면 칩 아래에 최근 20건 목록 창.
   창에 보인 안 본 것은 본 것으로 침(POST /api/reports/read, 사람마다 run/seen.json). 한 장마다 되돌리기:
   이유를 한 줄 적으면 첫 하는 중 칸으로 옮김(기록은 반려와 같고 담당 AI 가 깸) */
import * as api from './api.js';
import { personOf, parentIdOf, firstOfKind, timeLabel, towardParticle, recentReports, countOf, shownName } from './model.js';
import { formHtml } from './turn.js';
import { escapeHtml, ICON, setHtml, showError } from './ui.js';

/**
 * '새로 끝난 일' 칩과 그 창.
 * @param {HTMLElement} chip 맨 위 막대의 칩(안 본 것이 없으면 숨김)
 * @param {object} options
 * @param {() => object|null} options.board 지금 보드 답(사람 · 카드 · 칸 · 안 본 수)
 * @param {() => void} options.onChange 본 것 표시 · 되돌리기 뒤(다시 읽게)
 * @returns {{render: () => void, refresh: () => void}} render 는 칩과 (열려 있으면) 창을 다시 그림, refresh 는 창이 열려 있을 때만 목록을 다시 읽음
 */
export function mountReports(chip, { board, onChange }) {
  const pop = document.createElement('section');
  pop.className = 'pop turn-pop report-pop';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', '새로 끝난 일');
  pop.hidden = true;
  pop.innerHTML = `
    <div class="pop-head"><span class="title">새로 끝난 일</span>
      <button class="icon-btn" type="button" data-close aria-label="닫기">${ICON.close}</button></div>
    <div class="turn-body"><div class="asks"></div></div>
    <p class="report-foot"></p>`;
  document.body.append(pop);
  const asks = pop.querySelector('.asks');
  const foot = pop.querySelector('.report-foot');

  /* reports: 창에 보이는 것(새것이 위) + 되돌려서 '처리함' 줄로 잠깐 남은 것. 처음 읽기 전에는 null.
     local: 한 장마다 화면에서만 쓰는 것(이유 칸 · 적던 글 · 안내 · 처리함). 같은 티켓이 다시 끝나면 번호(T-15:done)가 같아 자동 승인의 차례 번호까지 붙여 가름.
     창이 열려 있는 동안 칩의 수: 연 때의 수(openCount)와 이번에 본 것으로 친 일(seenNow) 가운데 큰 것(다른 탭이 먼저 봐도 0 이 되지 않게) */
  let reports = null;
  const local = new Map();
  let seenNow = new Set();
  let openCount = 0;
  const keyOf = report => `${report.id}#${report.seq}`;
  const mine = report => local.get(keyOf(report)) ?? local.set(keyOf(report), {}).get(keyOf(report));
  const person = id => personOf(id, board()?.people);
  const cardOf = id => board()?.tickets.find(ticket => ticket.id === id);

  /* 읽기: 최근 20건. 되돌려서 빠진 것은 '처리함' 줄이 사라질 때까지 제자리에 둠.
     끝난 때 글은 읽을 때 정함(이유를 적는 중에 "n분 전"이 바뀌어 칸이 다시 그려지지 않게) */
  async function load() {
    const fresh = recentReports(await api.getReports()).map(report => ({ ...report, when: timeLabel(report.at) }));
    (reports ?? []).forEach((old, i) => {
      const finishing = mine(old).doneText && !mine(old).gone;
      if (finishing && !fresh.some(report => keyOf(report) === keyOf(old))) fresh.splice(Math.min(i, fresh.length), 0, old);
    });
    reports = fresh;
    for (const key of local.keys()) if (!fresh.some(report => keyOf(report) === key)) local.delete(key);
  }

  /* 본 것 표시: 창에 보인 안 본 것 가운데 가장 큰 차례 번호까지 보냄(서버는 줄이지 않음). 그 뒤 보드를 다시 읽어 칩의 수를 맞춤 */
  async function markSeen() {
    const unseen = (reports ?? []).filter(report => report.state === 'waiting' && !seenNow.has(keyOf(report)));
    if (pop.hidden || !unseen.length) return;
    unseen.forEach(report => seenNow.add(keyOf(report)));
    try {
      await api.markReportsSeen(Math.max(...unseen.map(report => report.seq)));
      onChange();
    } catch (error) {
      showError(error);
    }
  }

  async function refresh() {
    try { await load(); } catch (error) { showError(error); }
    render();
    await markSeen();
  }

  /* 칩: 안 본 것이 있을 때만. 창이 열려 있는 동안은 연 때의 수로 남김(열면 본 것으로 쳐서 서버의 수가 0 이 됨) */
  function renderChip() {
    const unseen = countOf(board()?.reportCount);
    const count = pop.hidden ? unseen : Math.max(openCount, seenNow.size, unseen);
    chip.hidden = pop.hidden && !count;
    if (!chip.hidden) setHtml(chip, `${ICON.check}새로 끝난 일 <span><b>${count}</b>건</span>`);
  }

  /* 칩과 창 그리기. 한 장마다 따로 그려서 적던 이유가 다른 장의 변화에 지워지지 않게 함(내 차례 목록과 같음) */
  function render() {
    renderChip();
    if (pop.hidden) return;
    const done = firstOfKind(board(), 'done')?.name ?? '끝남';
    foot.textContent = `AI가 끝낸 일은 바로 ${done}${towardParticle(done)} 가요`;
    const shown = (reports ?? []).filter(report => !mine(report).gone);
    if (!shown.length) {
      asks.innerHTML = `<p class="turns-empty">${reports ? '지금은 새로 끝난 일이 없어요' : '읽는 중'}</p>`;
      return;
    }
    const nodes = shown.map(report => {
      const key = keyOf(report);
      let node = [...asks.children].find(child => child.dataset.key === key);
      if (!node) {
        node = document.createElement('article');
        node.className = 'ask report';
        node.dataset.key = key;
      }
      const state = mine(report);
      const html = reportHtml(report, state);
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

  /* 한 장: 동그라미(올린 AI) · 제목 · 누가 · 번호 · 상위 · 끝난 때 / 요약(제목과 같으면 뺌) / 근거 수 / 되돌리기. 제목 · 근거 수는 보드 카드에서 */
  function reportHtml(report, state) {
    if (state.doneText) return `${ICON.check}<span><b>처리함</b> · ${escapeHtml(state.doneText)}</span>`;
    const who = person(report.by);
    const card = cardOf(report.ticket);
    const parent = card && cardOf(parentIdOf(card));
    const title = card?.title ?? report.ticket;
    const from = [who.name, report.ticket, parent && shownName(parent.title)].filter(Boolean).map(escapeHtml).join(' · ');
    const proof = card
      ? `<p class="ask-proof">확인한 것 <b>${countOf(card.checksVerified)}</b>건 · 못 한 것 <b>${countOf(card.checksTotal) - countOf(card.checksVerified)}</b>건 · 그림 <b>${countOf(card.imageCount)}</b>장</p>`
      : '';
    return `
      <div class="ask-head">
        <span class="avatar" style="--who:${escapeHtml(who.color)}">${escapeHtml(who.short)}</span>
        <a class="ask-title" href="${escapeHtml(api.detailUrl(report.ticket))}"><b class="ask-verb">${escapeHtml(title)}</b><span class="ask-from">${from}</span></a>
        <span class="report-when">${escapeHtml(report.when)}</span>
      </div>
      ${report.ask && report.ask !== title ? `<p class="ask-text">${escapeHtml(report.ask)}</p>` : ''}
      ${proof}
      ${state.open
        ? formHtml(state, 'reason', '되돌리는 이유를 한 줄로')
        : '<div class="ask-actions"><button class="act" type="button" data-act="open">되돌리기</button></div>'}`;
  }

  const reportOf = element => reports?.find(report => keyOf(report) === element.closest('[data-key]')?.dataset.key);
  const focusInput = report => asks.querySelector(`[data-key="${CSS.escape(keyOf(report))}"] .ask-input`)?.focus();

  /* 되돌리기: 이유 칸 열기 · 취소 */
  pop.addEventListener('click', event => {
    const button = event.target.closest('[data-act]');
    const report = button && reportOf(button);
    if (!report) return;
    const state = mine(report);
    Object.assign(state, { open: button.dataset.act === 'open', hint: null });
    render();
    if (state.open) focusInput(report);
  });

  /* 보내기: 이유와 함께 첫 하는 중 칸으로(이유 없이는 반려 이유를 끈 보드에서만). '처리함' 한 줄로 바뀌었다가 1.6초 뒤 빠짐 */
  pop.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.target.closest('.ask-form');
    const report = reportOf(form);
    if (!report) return;
    const state = mine(report);
    if (state.busy) return;
    const text = form.querySelector('.ask-input').value.trim();
    if (!text && board()?.notices?.rejectReason !== 'off') {
      state.hint = '이유를 한 줄 적어야 되돌릴 수 있어요';
      render();
      focusInput(report);
      return;
    }
    state.busy = true;
    render();
    try {
      await api.moveTicket(report.ticket, { status: firstOfKind(board(), 'doing').id, reason: text || undefined });
      Object.assign(state, { doneText: `${report.ticket} 되돌림`, open: false, hint: null, busy: false, draft: '' });
      render();
      onChange();
      setTimeout(() => { state.gone = true; render(); }, 1600);
    } catch (error) {
      state.busy = false;
      render();
      showError(error);
    }
  });
  pop.addEventListener('input', event => {
    if (!event.target.matches('.ask-input')) return;
    const report = reportOf(event.target);
    if (report) mine(report).draft = event.target.value;
    event.target.form.querySelector('[type="submit"]').setAttribute('aria-disabled', String(!event.target.value.trim()));
  });

  /* 창 열기 · 닫기: 칩 아래 8px 에 붙이고 화면 밖으로 안 나가게(내 차례 창과 같음). 키보드로 열면 창 안으로 초점, 닫으면 칩으로 */
  function place() {
    const anchor = chip.getBoundingClientRect();
    const edge = 12;
    const left = Math.min(Math.max(edge, anchor.left), document.documentElement.clientWidth - pop.offsetWidth - edge);
    const top = anchor.bottom + 8;
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
    pop.style.maxHeight = `${Math.max(200, window.innerHeight - top - edge)}px`;
  }
  async function open(byKeyboard) {
    seenNow = new Set();
    openCount = board()?.reportCount ?? 0;
    pop.hidden = false;
    chip.setAttribute('aria-expanded', 'true');
    render();
    place();
    await refresh();
    place();
    if (byKeyboard && !pop.hidden) (pop.querySelector('.ask-title') ?? pop.querySelector('[data-close]')).focus();
  }
  function close() {
    if (pop.hidden) return;
    const hadFocus = pop.contains(document.activeElement);
    pop.hidden = true;
    chip.setAttribute('aria-expanded', 'false');
    renderChip();
    if (hadFocus && !chip.hidden) chip.focus();
  }
  chip.setAttribute('aria-expanded', 'false');
  chip.addEventListener('click', event => (pop.hidden ? open(event.detail === 0) : close()));
  pop.querySelector('[data-close]').addEventListener('click', close);
  document.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
  document.addEventListener('pointerdown', event => {
    if (!pop.hidden && !pop.contains(event.target) && !chip.contains(event.target)) close();
  });
  window.addEventListener('resize', () => { if (!pop.hidden) place(); });

  return { render, refresh: api.batchReads(() => (pop.hidden ? undefined : refresh())) };
}
