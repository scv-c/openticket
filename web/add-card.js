/* 보드의 새 카드 만들기: 첫 시작 전 칸(기본 '할 일')의 카드 목록 끝. 닫히면 "+ 카드 만들기" 줄, 누르면 카드 모양의 만들기 칸.
   만들기 칸: 제목 한 줄 · 담당(나와 빼지 않은 AI 역할, 라디오 칩. 나는 고정 낱말, AI 역할은 AI 딱지) · [만들기](담당이 AI 역할이면 [맡기기]) · [그만두기],
   맡길 때만 닿는 곳 한 줄(댓글 칸과 같은 셈, 이름 꼴인 이름만 끼움, 앞에 늘 'AI 역할에게 맡겨요' 고정 글). 만들기는 POST /api/tickets, 맡기기는 그 뒤에 그 역할에게 물음 댓글(POST …/comments, intent ask):
   그 역할의 대화가 바로 깨어 일을 시작함. 보낼 몸통은 model.js 의 addCardBodies.
   만든 뒤에는 칸을 연 채 제목만 비움(잇달아 만들기). Esc · 그만두기, 빈 제목인 채 초점이 칸 밖으로 나가면 줄로 돌아감(보내는 중에는 안 돌아감).
   Enter 는 제목 칸에서만 보냄(한글 조합 중의 Enter 는 넘김). form 을 쓰지 않음: 조합을 맺는 Enter 로 폼이 저절로 보내지지 않게 */
import * as api from './api.js';
import { addOwners, addOwnerChips, addRouteText, addCardBodies, addRefusalText } from './model.js';
import { escapeHtml, setHtml, ICON } from './ui.js';
import { t } from './i18n.js';

/**
 * 만들기 자리 하나(보드 화면이 첫 시작 전 칸의 카드 목록 끝에 꽂음).
 * @param {object} options
 * @param {() => object|null} options.board 지금 보드 답(참여자 · 듣는 대화 · delivery)
 * @param {() => string|null} options.parent 상위 일로 거르는 중이면 그 번호(새 카드도 그 아래로: 거른 보드에 바로 보이게)
 * @param {() => string|null|undefined} options.sprint 새 카드가 들 스프린트(model.js 의 newCardSprint: 번호 · null, undefined 면 싣지 않음. 거른 보드에 바로 보이게)
 * @param {() => void} options.created 만든 뒤(보드를 다시 읽게)
 * @returns {{node: HTMLElement, render: () => void}} render 는 보드 답이 바뀌면(칩 · 단추 글 · 닿는 곳을 맞춤. 적던 제목은 그대로)
 */
export function mountAddCard({ board, parent, sprint, created }) {
  const node = document.createElement('div');
  node.className = 'add-card';
  let open = false;
  let owner = 'me';   // 고른 담당
  let busy = false;   // 보내는 중
  const $ = selector => node.querySelector(selector);

  /* 닫힘: 카드 폭의 점선 줄 하나 */
  const lineHtml = () => `<button class="add-line" type="button">${ICON.plus}<span>${escapeHtml(t('board.add'))}</span></button>`;

  /* 펼침의 틀(펼 때 한 번): 제목 칸 · 담당 칩 자리 · 단추 둘 · 닿는 곳 · 거절 줄. 칩과 바뀌는 글은 render 가 채움.
     틀은 초점을 받을 수 있게(tabindex -1): 칸 안의 빈 곳을 눌러도 초점이 칸 밖으로 나간 것으로 치지 않게 */
  const formHtml = () => `
    <div class="add-form" role="group" aria-label="${escapeHtml(t('board.add'))}" tabindex="-1">
      <input class="add-title" type="text" autocomplete="off" placeholder="${escapeHtml(t('board.add.title'))}" aria-label="${escapeHtml(t('board.add.title'))}">
      <div class="add-owners" role="radiogroup" aria-labelledby="add-owner-label"><span class="add-owner-label" id="add-owner-label">${escapeHtml(t('word.field.owner'))}</span><span class="add-chips"></span></div>
      <div class="add-actions"><button class="add-go" type="button"></button><button class="add-cancel" type="button">${escapeHtml(t('board.add.cancel'))}</button></div>
      <p class="add-route" hidden></p>
      <p class="add-error" role="alert" hidden></p>
    </div>`;

  /* 칩: 담당으로 고를 사람마다 하나(색 점 + 이름, AI 역할은 뒤에 AI 딱지. 값은 model.js 의 addOwnerChips).
     고른 표시는 글에 넣지 않음: 화살표로 고르는 동안 칩을 다시 그리지 않게(초점이 그대로) */
  const chipsHtml = () => addOwnerChips(board()?.people).map(chip => `<label class="add-owner"><input type="radio" name="add-owner" value="${escapeHtml(chip.id)}">`
    + `<i style="--who:${escapeHtml(chip.color)}"></i><span>${escapeHtml(chip.name)}</span>`
    + `${chip.tag ? `<small class="add-tag">${escapeHtml(t('board.add.aiTag'))}</small>` : ''}</label>`).join('');

  function render() {
    if (!open) {
      setHtml(node, lineHtml());
      return;
    }
    // 고른 담당이 빠졌으면(그사이 역할을 뺌) 나로
    if (!addOwners(board()?.people).includes(owner)) owner = 'me';
    setHtml($('.add-chips'), chipsHtml());
    for (const radio of node.querySelectorAll('[name="add-owner"]')) radio.checked = radio.value === owner;
    const go = $('.add-go');
    go.textContent = t(owner === 'me' ? 'board.add.create' : 'board.add.handOver');
    go.disabled = busy || !$('.add-title').value.trim();
    $('.add-cancel').disabled = busy;
    const route = $('.add-route');
    route.hidden = owner === 'me';
    if (!route.hidden) {
      const data = board();
      route.textContent = addRouteText({ to: owner, people: data?.people, listeners: data?.listeners, delivery: data?.delivery, preview: api.previewSession });
    }
  }

  /* 펴기 · 접기. 펴면 담당은 나부터, 초점은 제목 칸으로. 접을 때 focus 면 줄로 초점(편 동안 고른 담당은 잇달아 만들 때 그대로).
     보내는 중에는 접지 않음(그만두기 단추도 막음): 보낸 요청의 답(거절 글)을 그릴 칸이 남게 */
  function expand() {
    open = true;
    owner = 'me';
    node.lastHtml = null;
    node.innerHTML = formHtml();
    render();
    $('.add-title').focus();
  }
  function collapse(focus) {
    if (busy) return;
    open = false;
    render();
    if (focus) $('.add-line').focus();
  }
  const say = text => {
    const line = $('.add-error');
    line.textContent = text;
    line.hidden = !text;
  };

  /* 만들기 · 맡기기: 만들고 나서 맡길 역할에게 물음 댓글. 제목은 만들어지면 바로 비움(맡기기가 거절돼도 같은 카드를 또 만들지 않게).
     거절은 서버의 글을 거절 줄에, 만든 뒤 맡기기가 거절됐으면 카드는 만들었다는 글을 앞에(addRefusalText) */
  async function send() {
    const input = $('.add-title');
    if (busy || !input.value.trim()) return;
    const { ticket, ask } = addCardBodies({ title: input.value, owner, parent: parent(), sprint: sprint() });
    busy = true;
    say('');
    render();
    let made = null;
    try {
      made = await api.createTicket(ticket);
      input.value = '';
      if (ask) await api.addComment(made.id, ask);
    } catch (error) {
      say(addRefusalText(error.message, made?.id));
    } finally {
      busy = false;
      if (open) {
        render();
        input.focus();
      }
      created();
    }
  }

  node.addEventListener('click', event => {
    if (event.target.closest('.add-line')) expand();
    else if (event.target.closest('.add-go')) send();
    else if (event.target.closest('.add-cancel')) collapse(true);
  });
  node.addEventListener('change', event => {
    if (event.target.name !== 'add-owner') return;
    owner = event.target.value;
    render();
  });
  node.addEventListener('input', event => {
    if (!event.target.matches('.add-title')) return;
    say('');
    render();
  });
  node.addEventListener('keydown', event => {
    if (!open || event.isComposing || event.keyCode === 229) return;
    if (event.key === 'Escape') {
      event.stopPropagation();
      collapse(true);
    } else if (event.key === 'Enter' && event.target.matches('.add-title')) {
      event.preventDefault();
      send();
    }
  });
  // 빈 제목인 채 초점이 칸 밖으로 나가면 접음(상세 화면의 하위 더하기와 같음).
  // 펼 때 초점을 쥔 줄 단추가 틀로 갈리는 사이(제목 칸이 아직 없음)에도 초점 나감이 오므로 제목 칸이 있을 때만 봄
  node.addEventListener('focusout', event => {
    const title = $('.add-title');
    if (open && !busy && title && !node.contains(event.relatedTarget) && !title.value.trim()) collapse(false);
  });
  // 듣는 대화가 바뀌면(맨 위 막대가 실시간 줄로 받음) 닿는 곳 한 줄을 다시 셈
  document.addEventListener('listeners-changed', () => { if (open) render(); });

  render();
  return { node, render };
}
