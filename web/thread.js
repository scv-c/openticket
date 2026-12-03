/* 댓글 묶음: 핀을 누르면 열리는 떠 있는 창. 보드 · 일정 · 담당별이 같이 쓰고, 댓글 한 건의 모양은 상세도 같이 씀.
   열면 티켓 한 장(GET /api/tickets/<id>)의 댓글과 그 티켓에서 내게 온 열린 물음을 읽어 그리고, 안 읽은 것은 읽음(POST …/read).
   댓글 칸의 보낼 곳은 상세와 같음(composer.js): 내게 온 물음이 있으면 먼저 그 답. 보내기는 POST …/comments.
   화면마다 다른 것(카드 찾기, 핀 자리, 가리키기, 다시 그리기)은 setupThread 로 받음 */
import * as api from './api.js';
import { personOf, timeLabel } from './model.js';
import { escapeHtml, ICON, showError, placePop, growInput, submitOnEnter, fromFileTag } from './ui.js';
import { mountAim, openQuestions } from './composer.js';
import { t, applyText } from './i18n.js';

/* 댓글 한 건의 머리: 누구에게 물음 · 답 · 알림 */
const TO_TEXT = { ask: 'comment.to.ask', reply: 'comment.to.reply', note: 'comment.to.note' };

/**
 * 댓글 한 건의 HTML: 동그라미(안 읽었으면 !), 이름, 시각 · 누구에게 물음/답/알림, 단추, 글.
 * @param {object} comment 댓글({n, by, at, text, intent, to, replyTo})
 * @param {(id: string) => object} person 참여자(personOf)
 * @param {object} [options]
 * @param {boolean} [options.unread=false] 안 읽은 댓글이면 동그라미에 !
 * @param {string} [options.buttons=''] 머리 줄 오른쪽에 넣을 단추 HTML(상세의 답하기 · 읽음 표시)
 * @param {string} [options.text] 글 HTML. 이미 이스케이프한 것이어야 함(상세는 그림 단추를 넣은 글). 기본은 comment.text 를 이스케이프한 것
 * @returns {string}
 */
export function commentHtml(comment, person, { unread = false, buttons = '', text = escapeHtml(comment.text) } = {}) {
  const who = person(comment.by);
  const to = (comment.to ?? []).map(id => person(id).name).join(t('word.listSep'));
  const kind = comment.intent === 'ask' ? 'ask' : comment.replyTo ? 'reply' : 'note';
  const meta = [timeLabel(comment.at), to && t(TO_TEXT[kind], { to })].filter(Boolean).join(t('word.sep'));
  return `<li class="comment${unread ? ' is-unread' : ''}" data-n="${escapeHtml(comment.n)}">
    <span class="avatar" style="--who:${escapeHtml(who.color)}">${escapeHtml(who.short)}${unread ? '<span class="mark">!</span>' : ''}</span>
    <div><div class="comment-head"><b>${escapeHtml(who.name)}</b><span>${escapeHtml(meta)}</span>${fromFileTag(comment)}${buttons}</div><p>${text}</p></div>
  </li>`;
}

/* 화면이 넘겨주는 것: card(id) 카드, people() 참여자, board() 보드 답(듣는 대화), anchor(id) 핀 노드, select(id) 가리키기, changed() 핀 · 맨 위 막대 다시 그리기 */
let page = null;
let thread = null;   // 열린 묶음 {id, ticket}
let aim = null;      // 댓글 칸의 보낼 곳(composer.js)
let pop, list, input;

const person = id => personOf(id, page.people());
const ownerAi = id => {
  const owner = page.card(id)?.owner;
  return owner && person(owner).kind === 'ai' ? person(owner) : null;
};

export const threadId = () => thread?.id ?? null;

/**
 * 보드 카드의 댓글 묶음 창을 한 번 만들고 누르기 · 글쇠를 엮음(보드 · 일정 · 담당별이 씀).
 * @param {object} options 화면이 넘기는 것
 * @param {(id: string) => object|undefined} options.card 티켓 번호로 보드 답의 카드
 * @param {() => object[]} options.people 보드 답의 참여자
 * @param {() => object|null} options.board 보드 답(댓글 칸의 닿는 곳 한 줄이 씀)
 * @param {(id: string) => HTMLElement|null} options.anchor 창을 붙일 핀. 없으면(접힘 · 거름) 창을 닫음
 * @param {(id: string) => void} options.select 창을 열 때 그 카드를 고른 것으로 그림
 * @param {() => void} options.changed 읽음 · 댓글 수가 바뀌면(핀과 맨 위 막대를 다시 그리게)
 */
export function setupThread(options) {
  page = options;
  // 창의 틀: 고정 글은 열쇠 칸(언어가 바뀌면 applyText 가 함께 바꿈). 글 칸의 안내는 보낼 곳에 따라 composer.js 가 바꿈
  document.body.insertAdjacentHTML('beforeend', `
    <section class="pop" id="thread" role="dialog" data-t-aria="detail.comments" hidden>
      <div class="pop-head">
        <span class="id"></span><span class="title"></span>
        <button class="icon-btn" type="button" data-close data-t-aria="ui.close">${ICON.close}</button>
      </div>
      <ol class="comments" id="thread-comments"></ol>
      <form class="reply" id="thread-reply">
        <div class="aim" role="radiogroup" data-t-aria="comment.aim" hidden></div>
        <p class="aim-quote" hidden></p>
        <div class="reply-row">
          <textarea rows="1" placeholder="${escapeHtml(t('comment.write'))}" data-t-aria="comment.write"></textarea>
          <button class="send" type="submit" data-t="comment.send"></button>
        </div>
        <p class="aim-route"></p>
      </form>
    </section>`);
  pop = document.getElementById('thread');
  applyText(pop);
  list = document.getElementById('thread-comments');
  const form = document.getElementById('thread-reply');
  input = form.querySelector('textarea');
  aim = mountAim(form.querySelector('.aim'), form.querySelector('.aim-quote'), form.querySelector('.aim-route'), {
    person,
    board: page.board,
    changed: () => { input.placeholder = aim.placeholder(); placeThread(); },
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    sendReply();
  });
  input.addEventListener('input', () => growInput(input));
  submitOnEnter(input, form);

  // 닫기: × · Esc · 창 바깥 누르기(핀은 빼고: 핀은 화면이 열고 닫음)
  pop.querySelector('[data-close]').addEventListener('click', closeThread);
  document.addEventListener('keydown', event => { if (event.key === 'Escape') closeThread(); });
  document.addEventListener('pointerdown', event => {
    if (!pop.hidden && !pop.contains(event.target) && !event.target.closest('.pin')) closeThread();
  });
  window.addEventListener('scroll', placeThread, { passive: true });
  window.addEventListener('resize', placeThread);
}

/* 열기: 그 티켓을 보는 것으로 삼고, 댓글과 내게 온 물음을 읽어 그리고, 읽음 표시. 댓글 칸은 기본에서 시작 */
export function openThread(id) {
  page.select(id);
  thread = { id, ticket: null };
  pop.querySelector('.id').textContent = id;
  pop.querySelector('.title').textContent = page.card(id)?.title ?? '';
  list.innerHTML = '';
  aim.reset();
  aim.update({ owner: ownerAi(id), questions: [] });
  page.changed();
  pop.hidden = false;
  placeThread();
  input.focus({ preventScroll: true });
  refreshThread();
}

export function closeThread() {
  if (!pop || pop.hidden) return;
  pop.hidden = true;
  thread = null;
  page.changed();
}

export const toggleThread = id => (threadId() === id ? closeThread() : openThread(id));

/* 실시간 줄의 이벤트가 열린 묶음의 티켓이면 다시 읽음 */
export function threadEvent(ticketId) {
  if (ticketId && ticketId === thread?.id) refreshThread();
}

/* 티켓 한 장과 내게 온 열린 물음을 읽어 묶음을 다시 그림. 안 읽은 것이 있으면 마지막 번호까지 읽음 */
async function refreshThread() {
  const id = thread?.id;
  if (!id) return;
  try {
    const [ticket, questions] = await Promise.all([api.getTicket(id), openQuestions(id).catch(() => [])]);
    if (thread?.id !== id) return;
    thread.ticket = ticket;
    // 핀은 실시간 줄의 다시 읽기를 기다리지 않고 바로 맞춤
    const card = page.card(id);
    if (card) Object.assign(card, { commentCount: ticket.commentCount, firstCommentBy: ticket.firstCommentBy, lastCommentBy: ticket.lastCommentBy });
    const comments = ticket.comments ?? [];
    list.innerHTML = comments.length ? comments.map(comment => commentHtml(comment, person)).join('') : `<li class="empty">${escapeHtml(t('detail.comments.empty'))}</li>`;
    list.scrollTop = list.scrollHeight;
    aim.update({ owner: ownerAi(id), questions });
    page.changed();
    placeThread();
    if (ticket.unread > 0 && comments.length) {
      await api.markRead(id, Math.max(...comments.map(comment => comment.n)));
      if (card) card.unread = 0;
      page.changed();
    }
  } catch (error) {
    showError(error);
  }
}

/* 보내기: 보낼 곳대로 답 · 묻기 · 알림만. 보낸 뒤 댓글 칸은 기본으로(남은 물음이 있으면 다시 답) */
async function sendReply() {
  const text = input.value.trim();
  if (!text || !thread || input.disabled) return;
  const { id } = thread;
  input.disabled = true;
  try {
    await api.addComment(id, aim.body(text));
    input.value = '';
    growInput(input);
    aim.reset();
    if (thread?.id === id) await refreshThread();
  } catch (error) {
    showError(error);
  } finally {
    input.disabled = false;
    input.focus({ preventScroll: true });
  }
}

/* 창 자리: 핀 아래(모자라면 위), 핀의 오른쪽 끝에 맞춤. 핀이 사라지면(접힘 · 거름) 닫음 */
export function placeThread() {
  if (!thread || pop.hidden) return;
  const box = page.anchor(thread.id)?.getBoundingClientRect();
  if (!box?.width) { closeThread(); return; }
  placePop(pop, box, 'end');
}
