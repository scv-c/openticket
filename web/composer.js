/* 댓글 칸의 '보낼 곳': 상세의 댓글 칸과 보드 카드의 댓글 묶음이 같이 씀.
   - 받는 사람: 내게 온 물음이 열려 있으면 물은 쪽, 아니면 담당 AI. 뺀 역할이면 넘겨받은 역할. 물은 쪽에게 단 댓글은 답이 아니어도 그 물음을 풂(서버의 셈)
   - 내게 온 물음이 열려 있으면 'OO에게 답'이 먼저 골라지고, 어느 물음에 답하는지 따옴표로 보임. 보내면 그 물음의 답(replyTo)이 되어 내 차례에서 빠짐
   - 'OO에게 묻기'(받는 사람이 답할 차례가 됨)와 '알림만'(답을 기다리지 않음)으로 바꿀 수 있음
   - 고르기는 라디오(동그라미 + 글)라 실행 단추로 읽히지 않음. 보내는 실행은 '보내기' 하나
   - 고를 것이 하나뿐이면(내게 온 물음도 AI 담당도 없음) 고르기를 숨기고 알림으로 보냄
   - 그 아래 한 줄: 이 글을 지금 어느 대화(또는 정해 둔 명령 · 주소)가 받는지(routeText, 보드 답의 듣는 대화 · delivery). 받는 사람과 받는 곳이 다를 수 있어서
   열린 물음은 서버의 내 차례(GET /api/requests)에서 셈: 어떤 댓글이 답이 되는지는 서버가 정함 */
import * as api from './api.js';
import { aimPlan, commentBody, routeText } from './model.js';
import { escapeHtml, setHtml } from './ui.js';
import { t } from './i18n.js';

let count = 0;

/**
 * 내 차례에서 이 티켓의 열린 물음(어떤 댓글이 답이 되는지는 서버가 셈).
 * @param {string} ticketId
 * @returns {Promise<{n: number, by: string, ask: string}[]>} 오래된 것부터. n 은 물음 댓글의 번호
 */
export async function openQuestions(ticketId) {
  const turns = await api.getMyTurns();
  return turns
    .filter(request => request.kind === 'answer' && request.ticket === ticketId)
    .map(request => ({ n: Number(request.id.split(':c')[1]), by: request.by, ask: request.ask }));
}

/**
 * 댓글 칸의 보낼 곳을 box 에 그림. 받는 사람 · 고를 것 · 보낼 댓글 · 닿는 곳의 셈은 model.js(aimPlan · commentBody · routeText).
 * @param {HTMLElement} box 라디오를 그릴 자리(고를 것이 하나뿐이면 숨김)
 * @param {HTMLElement} quote 답하는 물음 한 줄
 * @param {HTMLElement|null} route 닿는 곳 한 줄(없어도 됨)
 * @param {object} options
 * @param {(id: string) => object} options.person 참여자(personOf)
 * @param {() => object|null} [options.board] 보드 답(참여자 · 듣는 대화 · delivery). 기본은 없음
 * @param {() => void} [options.changed] 고른 것이 바뀌면(글 칸 안내 등)
 * @returns {object} update({owner, questions}) 담당 · 열린 물음이 바뀌면, answer(n) 그 물음에 답하기로, reset() 기본으로,
 *   placeholder() 글 칸 안내, body(text) 보낼 댓글의 몸통
 */
export function mountAim(box, quote, route, { person, board = () => null, changed = () => {} }) {
  const name = `aim-${++count}`;
  let owner = null;      // 담당 AI(없으면 null)
  let questions = [];    // 내게 온 열린 물음
  let choice = null;     // 사람이 고른 것(reply · ask · note). 없으면 기본
  let target = null;     // 답할 물음 번호. 없으면 가장 최근 물음
  const plan = () => aimPlan({ owner, questions, choice, target, person, people: board()?.people ?? [] });

  /* 라디오는 고를 것(이름)이 바뀔 때만 새로 그림: 글쇠(←→)로 고르는 동안 초점이 그대로 있게. 고른 표시 · 따옴표 줄 · 닿는 대화는 늘 맞춤 */
  function render() {
    const now = plan();
    box.hidden = now.options.length < 2;
    setHtml(box, now.options.map(([value, label]) => `<label class="aim-option">
      <input type="radio" name="${name}" value="${value}"><span>${escapeHtml(label)}</span></label>`).join(''));
    for (const input of box.querySelectorAll('input')) {
      input.checked = input.value === now.aim;
      input.closest('.aim-option').classList.toggle('is-on', input.checked);
    }
    const asked = now.aim === 'reply' ? now.question : null;
    quote.hidden = !asked;
    if (asked) quote.textContent = `“${asked.ask}”`;
    if (route) route.textContent = routeText({ to: now.recipient, people: board()?.people, listeners: board()?.listeners, delivery: board()?.delivery, person, preview: api.previewSession });
    changed();
  }

  box.addEventListener('change', event => {
    choice = event.target.value;
    render();
  });
  // 듣는 대화가 바뀌면(맨 위 막대가 실시간 줄로 받음) 닿는 대화 줄을 다시 셈
  document.addEventListener('listeners-changed', render);

  return {
    /* 담당과 열린 물음이 바뀌면 다시 그림(고른 것은 아직 있으면 그대로) */
    update(next) {
      ({ owner, questions } = { owner, questions, ...next });
      if (target !== null && !questions.some(q => q.n === target)) target = null;
      render();
    },
    /* 댓글의 '답하기': 그 물음에 답하는 것으로 고름 */
    answer(n) {
      target = n;
      choice = 'reply';
      render();
    },
    /* 보낸 뒤 · 다른 티켓을 열 때: 기본으로 돌림 */
    reset() {
      choice = null;
      target = null;
      render();
    },
    /* 글 칸 안내: 답이면 '답 적기', 아니면 '댓글 적기' */
    placeholder: () => t(plan().aim === 'reply' ? 'comment.writeAnswer' : 'comment.write'),
    /* 보낼 댓글(model.js 의 commentBody) */
    body: text => commentBody(plan(), text),
  };
}
