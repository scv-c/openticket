/* AI 연결: 맨 위 막대의 AI 연결 칩을 누르면 칩 아래에 여는 창(네 화면 같음).
   위에서부터 AI 역할마다 대화 자리(담당별 구역 머리와 같은 글. 자기 대화도 맡은 대화도 깨어 있지 않으면 '연결하는 법 ›')
   → 지금 상태의 글(듣는 대화 없음이면 연결하는 한 줄과 복사) → 역할 더하기 한 줄 */
import * as api from './api.js';
import { personOf, listenChip, seatOf, seatText, howtoOf, folderPhrase, commandOf } from './model.js';
import { escapeHtml, ICON, copyLineHtml, setHtml } from './ui.js';

const LISTEN_LINE = 'openticket 보드 띄우고 듣기 시작해';
const STATE_TEXT = {
  listening: '화면에서 하신 일은 그 일을 맡은 역할의 대화가 받아요.',
  llm: '듣는 대화가 없는 역할의 일은 config.local.json에 정해 둔 명령으로 보내요. 서버를 허락해 띄웠을 때만 이렇게 보내요.',
  api: '듣는 대화가 없는 역할의 일은 config.local.json에 정해 둔 주소로 보내요. 서버를 허락해 띄웠을 때만 이렇게 보내요.',
};
const ADD_ROLE = "역할은 AI에게 '디자인 맡을 역할 더해 줘'처럼 말하거나 담당별 화면에서 더해요. 더한 역할은 그 역할로 들을 대화를 열거나 지금 대화가 대신 받게 해야 일을 받아요.";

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
  return `${dot}<span>${escapeHtml(seatText(seat, person))}${seat.waiting ? `<span class="waiting"> · 쌓인 글 ${seat.waiting}건</span>` : ''}</span>`;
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
  const pop = document.createElement('section');
  pop.className = 'pop connect-pop';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', 'AI 연결');
  pop.hidden = true;
  pop.innerHTML = `
    <div class="pop-head"><span class="title">AI 연결</span>
      <button class="icon-btn" type="button" data-close aria-label="닫기">${ICON.close}</button></div>
    <div class="connect-body"></div>`;
  document.body.append(pop);
  const body = pop.querySelector('.connect-body');
  const person = id => personOf(id, board()?.people);

  /* 역할 줄: 살아 있는 AI 역할마다(설정 차례). 연결하는 법은 담당별 화면의 그 역할 자리로(#how-<번호>). 거기서 복사할 것이 없으면(howtoOf) 빼 둠 */
  function rolesHtml(data) {
    const roles = (data?.people ?? []).filter(p => p.kind === 'ai' && !p.handover);
    if (!roles.length) return '';
    return `<ul class="connect-roles">${roles.map(role => {
      const p = person(role.id);
      const listeners = data.listeners ?? [];
      const seat = seatOf({ role: role.id, people: data.people, listeners, waiting: data.waiting });
      const { line, host } = howtoOf({ role: role.id, people: data.people, listeners, command: commandOf(data) });
      const how = seat.awake || !(line || host) ? ''
        : `<a class="connect-how" href="${escapeHtml(`${api.withSession('people.html')}#how-${encodeURIComponent(role.id)}`)}">연결하는 법 ›</a>`;
      return `<li class="connect-role"><span class="connect-name" style="--who:${escapeHtml(p.color)}"><i></i>${escapeHtml(p.name)}</span>
        <span class="connect-seat">${seatHtml(seat, role.id, person)}</span>${how}</li>`;
    }).join('')}</ul>`;
  }

  /* 상태의 글: 끊김 · 듣는 대화 없음(연결하는 한 줄) · 듣는 대화 있음 · 명령 · 주소. 폴더 이름은 보드 답의 자리(옛 서버면 빠짐) */
  function stateHtml(state, data) {
    const folder = escapeHtml(folderPhrase(data));
    if (state === 'offline') return `<p>서버와 이어지지 않았어요. 오래 그대로면 AI에게 '보드 띄워'라고 하거나 ${folder}서버를 다시 띄우세요.</p>`;
    if (state === 'none') {
      return `<p>지금 이 보드를 듣는 AI 대화가 없어요. 화면에서 하신 일은 쌓여 있다가 대화가 연결되면 그때 가요.</p>
        <p>연결하려면 ${folder}Claude Code를 열고 이 한 줄을 말하세요.</p>${copyLineHtml(LISTEN_LINE)}`;
    }
    return `<p>${STATE_TEXT[state === 'writing' ? 'listening' : state]}</p>`;
  }

  function render() {
    if (pop.hidden) return;
    const data = board();
    const { state } = listenChip({ live: live(), listeners: data?.listeners ?? [], person, delivery: data?.delivery });
    setHtml(body, `${rolesHtml(data)}<div class="connect-state">${stateHtml(state, data)}</div><p class="connect-add">${ADD_ROLE}</p>`);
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
