/* AI 연결: 맨 위 막대의 AI 연결 칩을 누르면 칩 아래에 여는 창(네 화면 같음).
   위에서부터 AI 역할마다 대화 자리(담당별 구역 머리와 같은 글. 자기 대화도 맡은 대화도 깨어 있지 않으면 '연결하는 법 ›')
   → 지금 상태의 글(듣는 대화 없음이면 연결하는 한 줄과 복사) → 역할 더하기 한 줄 */
import * as api from './api.js';
import { personOf, listenChip, seatOf, seatText, howtoOf, placeOf } from './model.js';
import { escapeHtml, ICON, copyLineHtml, setHtml } from './ui.js';
import { t, applyText } from './i18n.js';

/* 지금 상태의 글(적는 중은 듣는 중과 같음) */
const STATE_TEXT = { listening: 'connect.state.listening', writing: 'connect.state.listening', llm: 'connect.state.llm', api: 'connect.state.api' };

/**
 * 대화 자리 한 줄(점 + 글 + 쌓인 글): 담당별 구역 머리와 연결 창이 같이 씀.
 * 적는 중은 그 역할(맡겼으면 맡은 역할) 색 점, 듣는 중은 번지는 점, 그 밖은 빈 점.
 * @param {object} seat seatOf 의 답
 * @param {string} role 역할 번호
 * @param {(id: string) => object} person 참여자(personOf: 이름 · 색)
 * @returns {string}
 */
export function seatHtml(seat, role, person) {
  const dot = seat.now === 'writing' ? `<span class="listen-dot" style="--dot:${escapeHtml(person(seat.host ?? role).color)}"></span>`
    : seat.now === 'listening' ? '<span class="listen-dot"></span>' : '<span class="rest-dot"></span>';
  return `${dot}<span>${escapeHtml(seatText(seat, person))}${seat.waiting ? `<span class="waiting"> · ${escapeHtml(t('count.queued', { n: seat.waiting }))}</span>` : ''}</span>`;
}

/**
 * 칩과 그 창.
 * @param {HTMLButtonElement} chip 맨 위 막대의 AI 연결 칩
 * @param {object} options
 * @param {() => object|null} options.board 지금 보드 답(참여자 · 듣는 대화 · 쌓인 글 · 기본 방식 · 자리)
 * @param {() => boolean} options.live 서버와 실시간 줄이 이어져 있나
 * @returns {{render: () => void}} render 는 창이 열려 있을 때 다시 그림(듣는 대화 · 연결이 바뀌면)
 */
export function mountConnect(chip, { board, live }) {
  // 창의 틀: 고정 글은 열쇠 칸(언어가 바뀌면 applyText 가 함께 바꿈)
  const pop = document.createElement('section');
  pop.className = 'pop connect-pop';
  pop.setAttribute('role', 'dialog');
  pop.dataset.tAria = 'connect.title';
  pop.hidden = true;
  pop.innerHTML = `
    <div class="pop-head"><span class="title" data-t="connect.title"></span>
      <button class="icon-btn" type="button" data-close data-t-aria="ui.close">${ICON.close}</button></div>
    <div class="connect-body"></div>`;
  applyText(pop);
  document.body.append(pop);
  const body = pop.querySelector('.connect-body');
  const person = id => personOf(id, board()?.people);

  /* 역할 줄: 살아 있는 AI 역할마다(설정 차례). 연결하는 법은 담당별 화면의 그 역할 자리로(#how-<번호>). 거기서 보일 것이 없으면(howtoOf) 빼 둠 */
  function rolesHtml(data) {
    const roles = (data?.people ?? []).filter(p => p.kind === 'ai' && !p.handover);
    if (!roles.length) return '';
    return `<ul class="connect-roles">${roles.map(role => {
      const p = person(role.id);
      const listeners = data.listeners ?? [];
      const seat = seatOf({ role: role.id, people: data.people, listeners, waiting: data.waiting });
      const { line, host } = howtoOf({ role: role.id, people: data.people, listeners });
      const how = seat.awake || !(line || host) ? ''
        : `<a class="connect-how" href="${escapeHtml(`${api.withSession('people.html')}#how-${encodeURIComponent(role.id)}`)}">${escapeHtml(t('connect.howto'))}</a>`;
      return `<li class="connect-role"><span class="connect-name" style="--who:${escapeHtml(p.color)}"><i></i>${escapeHtml(p.name)}</span>
        <span class="connect-seat">${seatHtml(seat, role.id, person)}</span>${how}</li>`;
    }).join('')}</ul>`;
  }

  /* 상태의 글: 끊김 · 듣는 대화 없음(연결하는 한 줄) · 듣는 대화 있음 · 명령 · 주소. 폴더 이름은 보드 답의 자리(옛 서버면 빠짐) */
  function stateHtml(state, data) {
    const project = placeOf(data)?.project;
    if (state === 'offline') return `<p>${escapeHtml(t(project ? 'connect.offline.folder' : 'connect.offline', { project }))}</p>`;
    if (state === 'none') {
      const startLine = copyLineHtml(t('connect.startLine'));
      return `<p>${escapeHtml(t('connect.none'))}</p>
        <p>${escapeHtml(t(project ? 'connect.none.sayFolder' : 'connect.none.say', { project }))}</p>${startLine}`;
    }
    return `<p>${escapeHtml(t(STATE_TEXT[state]))}</p>`;
  }

  function render() {
    if (pop.hidden) return;
    const data = board();
    const { state } = listenChip({ live: live(), listeners: data?.listeners ?? [], person, delivery: data?.delivery });
    setHtml(body, `${rolesHtml(data)}<div class="connect-state">${stateHtml(state, data)}</div><p class="connect-add">${escapeHtml(t('connect.addRole'))}</p>`);
  }

  /* 창 열기 · 닫기: 칩 아래 8px, 칩의 오른쪽 끝에 맞추고 화면 밖으로 안 나가게. 키보드로 열면 창 안으로 초점, 닫으면 칩으로 */
  function place() {
    const anchor = chip.getBoundingClientRect();
    const edge = 12;
    const width = pop.offsetWidth;
    const left = Math.min(Math.max(edge, anchor.right - width), document.documentElement.clientWidth - width - edge);
    const top = anchor.bottom + 8;
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
    pop.style.maxHeight = `${Math.max(200, window.innerHeight - top - edge)}px`;
  }
  function open(byKeyboard) {
    pop.hidden = false;
    chip.setAttribute('aria-expanded', 'true');
    render();
    place();
    if (byKeyboard) (body.querySelector('a, button') ?? pop.querySelector('[data-close]')).focus();
  }
  function close() {
    if (pop.hidden) return;
    const hadFocus = pop.contains(document.activeElement);
    pop.hidden = true;
    chip.setAttribute('aria-expanded', 'false');
    if (hadFocus) chip.focus();
  }
  chip.setAttribute('aria-haspopup', 'dialog');
  chip.setAttribute('aria-expanded', 'false');
  chip.addEventListener('click', event => (pop.hidden ? open(event.detail === 0) : close()));
  pop.querySelector('[data-close]').addEventListener('click', close);
  document.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
  document.addEventListener('pointerdown', event => {
    if (!pop.hidden && !pop.contains(event.target) && !chip.contains(event.target)) close();
  });
  window.addEventListener('resize', () => { if (!pop.hidden) place(); });

  return { render };
}
