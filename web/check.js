/* 보드 점검(규격 넷째 묶음): 서버는 고친 기록이 쌓일 때마다 보드를 점검하고, 문제가 새로 생기거나 바뀌거나 다 풀리면(0건) board.checked 로 알림.
   마지막 점검은 보드 답에도 실림(check). 맨 위 막대에 "점검 문제 n건" 칩을 문제가 있을 때만 두고, 누르면 문제 목록(티켓 · 글)을 떠 있는 창으로 엶.
   알림 빨강은 안 읽음 · 마감 지남에만 쓰므로 '기다리는 것'처럼 테두리를 진하게 하고, 새로 오면 한 번 깜빡임 */
import * as api from './api.js';
import { timeLabel, countOf } from './model.js';
import { escapeHtml, ICON, placePop, replay, setHtml, safely } from './ui.js';
import { t, tHtml, applyText } from './i18n.js';

/**
 * '점검 문제' 칩과 그 창.
 * @param {HTMLElement} chip 맨 위 막대의 칩(문제가 있을 때만 보임)
 * @param {object} options
 * @param {() => object|null} options.board 지금 보드 답(티켓 제목을 찾음)
 * @returns {{take: (check: object|null, fresh?: boolean) => void}} take 는 점검 결과(보드 답의 check · 실시간 줄의 board.checked)를 받음.
 *   fresh 는 실시간 줄로 방금 온 것(문제가 있으면 칩이 깜빡임)
 */
export function mountCheck(chip, { board }) {
  // 창의 틀: 고정 글은 열쇠 칸(언어가 바뀌면 applyText 가 함께 바꿈)
  const pop = document.createElement('section');
  pop.className = 'pop check-pop';
  pop.setAttribute('role', 'dialog');
  pop.dataset.tAria = 'check.title';
  pop.hidden = true;
  pop.innerHTML = `
    <div class="pop-head"><span class="title" data-t="check.title"></span><span class="check-when"></span>
      <button class="icon-btn" type="button" data-close data-t-aria="ui.close">${ICON.close}</button></div>
    <ol class="check-list"></ol>`;
  applyText(pop);
  const said = document.createElement('span');
  said.className = 'sr-only';
  said.setAttribute('role', 'status');
  document.body.append(pop, said);
  const list = pop.querySelector('.check-list');

  let last = null;  // 마지막 점검 {count, problems, at, seq}: 보드 답의 check 나 실시간 줄로 온 board.checked
  const count = () => countOf(last?.count);
  const titleOf = id => board()?.tickets.find(ticket => ticket.id === id)?.title ?? '';

  /* 문제 한 줄: 티켓이 있으면 그 상세로 가는 줄(번호 · 제목 / 서버의 글 / 티켓 파일이 아닌 경로), 없으면(설정 등) 경로와 글 */
  function rowHtml(problem) {
    const text = `<span class="problem-text">${escapeHtml(problem.message)}</span>`;
    if (!problem.ticket) return `<li><div class="problem"><span class="problem-head"><b>${escapeHtml(problem.path)}</b></span>${text}</div></li>`;
    const path = problem.path === `tickets/${problem.ticket}.md` ? '' : `<span class="problem-path">${escapeHtml(problem.path)}</span>`;
    return `<li><a class="problem" href="${escapeHtml(api.detailUrl(problem.ticket))}">
      <span class="problem-head"><b>${escapeHtml(problem.ticket)}</b> ${escapeHtml(titleOf(problem.ticket))}</span>${text}${path}</a></li>`;
  }

  /* 칩과 창 그리기. 서버는 목록을 20건까지만 실으므로 나머지 수는 명령으로 안내.
     첫 점검 결과는 기록 파일의 마지막 점검(손으로 고친 보드면 모양이 틀릴 수 있음): 목록이 아니면 빈 목록, 못 그리는 줄은 그 줄만 '읽을 수 없음' */
  function render() {
    const total = count();
    chip.hidden = !total;
    if (!total) return close();
    setHtml(chip, tHtml('check.chipHtml', { n: total }));
    pop.querySelector('.check-when').textContent = t('check.when', { time: timeLabel(last.at) });
    const problems = Array.isArray(last.problems) ? last.problems : [];
    const rest = total - problems.length;
    const unreadable = `<li><div class="problem"><span class="problem-text">${escapeHtml(t('value.unreadable'))}</span></div></li>`;
    setHtml(list, problems.map(problem => safely(() => rowHtml(problem), unreadable)).join('')
      + (rest > 0 ? `<li class="check-more">${tHtml('check.moreHtml', { n: rest })}</li>` : ''));
  }

  /* 점검 결과 받기: 보드 답의 check 와 실시간 줄의 board.checked 를 seq 로 견줘 옛것은 버림(seq 가 null 이면 점검 전).
     seq 가 같으면 받음(보드 답 쪽의 점검한 때가 더 새로움). fresh 는 실시간 줄로 방금 온 것: 문제가 있으면 깜빡이고 화면 읽기 프로그램에 알림 */
  function take(check, fresh) {
    if (!check || (last && (check.seq ?? -1) < (last.seq ?? -1))) return;
    last = check;
    render();
    if (!fresh || !count()) return;
    replay(chip, 'is-flash');
    said.textContent = t('check.said', { n: count() });
  }

  /* 창 열기 · 닫기: 칩 아래, 남은 높이만큼. 키보드로 열면 창 안으로 초점을 옮기고, 닫으면 칩으로 돌림 */
  function place() {
    const anchor = chip.getBoundingClientRect();
    pop.style.maxHeight = `${Math.max(200, window.innerHeight - anchor.bottom - 20)}px`;
    placePop(pop, anchor);
  }
  function open(byKeyboard) {
    render();
    pop.hidden = false;
    chip.setAttribute('aria-expanded', 'true');
    place();
    if (byKeyboard) (pop.querySelector('a.problem') ?? pop.querySelector('[data-close]')).focus();
  }
  function close() {
    if (pop.hidden) return;
    const hadFocus = pop.contains(document.activeElement);
    pop.hidden = true;
    chip.setAttribute('aria-expanded', 'false');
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

  return { take };
}
