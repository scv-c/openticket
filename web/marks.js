/* 카드 위 표시: 가리키기(테두리 · 이름 꼬리표)와 댓글 핀. 네 화면이 같이 씀.
   일정은 줄을 통째로 다시 그려서, 전과 같은 표시는 나타나는 움직임 없이 그림(다시 그릴 때마다 흐려지지 않게) */
import * as api from './api.js';
import { escapeHtml, showError, replay } from './ui.js';
import { countOf } from './model.js';
import { t } from './i18n.js';

const lastTags = new Map();  // 티켓 번호 → 지난번 꼬리표(누가)
const lastPins = new Map();  // 티켓 번호 → 지난번 핀 {key, count}

/**
 * 가리키기 표: 어느 카드를 누가 보고 있나.
 * @param {object} [pointer={}] 보드 답의 pointer({참여자: {ticket, at}})
 * @param {(ticket: string) => string|null} [place] 보이는 자리로 옮김(일정의 접힌 상위 줄처럼). null 이면 안 그림. 기본은 그대로
 * @returns {Map<string, string[]>} 티켓 번호 → 보는 사람들(나 먼저)
 */
export function whoIsAt(pointer = {}, place = id => id) {
  const at = new Map();
  const add = (who, ticket) => {
    const id = ticket && place(ticket);
    if (id) at.set(id, [...(at.get(id) ?? []), who]);
  };
  add('me', pointer.me?.ticket);
  for (const who of Object.keys(pointer)) if (who !== 'me') add(who, pointer[who]?.ticket);
  return at;
}

/* 한 자리의 가리키기: rings 에 내 테두리(is-mine) · AI 테두리(is-watched, --watch), tagBox 에 이름 꼬리표 */
export function paintPresence(rings, tagBox, id, who, person) {
  const isMine = who[0] === 'me';
  const watcher = who.find(p => p !== 'me');
  for (const node of rings) {
    node.classList.toggle('is-mine', isMine);
    node.classList.toggle('is-watched', Boolean(watcher));
    if (watcher) node.style.setProperty('--watch', person(watcher).color);
  }
  const key = who.join('|');
  if (tagBox.dataset.key === key) return;
  const still = lastTags.get(id) === key;
  tagBox.dataset.key = key;
  lastTags.set(id, key);
  tagBox.innerHTML = who.map(p => `<span class="tag${still ? ' is-still' : ''}" style="--tag:${escapeHtml(person(p).color)}">${escapeHtml(person(p).name)}</span>`).join('');
}

/* 내가 보는 카드 바꾸기: 화면에 먼저 보이고 서버에 알림(PUT /api/pointer). 바뀌었으면 true */
export function pointTo(board, id) {
  if (!board || board.pointer?.me?.ticket === id) return false;
  board.pointer = { ...board.pointer, me: { ticket: id } };
  api.putPointer(id).catch(showError);
  return true;
}

/**
 * 핀 속: 처음 말 건 사람의 동그라미 + 댓글 수 + 안 읽음 !.
 * @param {object} who 처음 말 건 사람(personOf)
 * @param {number} count 댓글 수
 * @param {number} unread 안 읽은 댓글 수(0 이면 ! 없음)
 * @param {boolean} [still=false] 다시 그릴 때 ! 가 튀어나오는 움직임을 안 함
 * @returns {string}
 */
export const pinHtml = (who, count, unread, still = false) =>
  `<span class="who">${escapeHtml(who.short)}</span>${countOf(count)}${unread ? `<span class="mark${still ? ' is-still' : ''}">!</span>` : ''}`;
/**
 * 핀의 이름(aria-label): 댓글 수 · 안 읽은 수. 카드 · 줄의 핀은 앞에 번호를 두고 쉼표로 끊음("T-14, 댓글 1개": 읽어 줄 때 번호와 수가 붙지 않게).
 * @param {number} count 댓글 수
 * @param {number} unread 안 읽은 댓글 수
 * @param {string} [id] 카드 번호(상세 머리의 핀은 없음)
 * @returns {string}
 */
export const pinLabel = (count, unread, id = '') => {
  const label = unread ? t('comment.pin.unread', { n: countOf(count), unread: countOf(unread) }) : t('comment.pin', { n: countOf(count) });
  return id ? `${id}${t('word.listSep')}${label}` : label;
};

/**
 * 댓글 핀: host 오른쪽 위에 걸림. 첫 댓글이 생기면 커지며 나타남.
 * @param {HTMLElement} host 핀을 걸 카드 · 줄
 * @param {object} card 보드 답의 카드(id · commentCount · firstCommentBy)
 * @param {object} options
 * @param {(id: string) => object} options.person 참여자(personOf)
 * @param {number} options.unread 안 읽은 댓글 수(열린 묶음의 카드는 0 으로 넘김)
 * @param {boolean} [options.addable=false] 댓글이 없을 때 핀을 지우지 않고, 마우스를 올릴 때만 보이는 댓글 단추로 둠
 */
export function paintPin(host, card, { person, unread, addable = false }) {
  const count = card.commentCount || 0;
  let pin = host.querySelector(':scope > .pin');
  const before = lastPins.get(card.id);
  if (!count && !addable) {
    pin?.remove();
    lastPins.set(card.id, { key: '', count: 0 });
    return;
  }
  if (!pin) {
    pin = document.createElement('button');
    pin.type = 'button';
    host.append(pin);
  }
  // 이름(aria-label)은 늘 지금 언어로: 아래 속 그리기는 수 · 안 읽음 · 처음 말 건 사람이 바뀔 때만
  pin.setAttribute('aria-label', count ? pinLabel(count, unread, card.id) : t('comment.pin.add', { id: card.id }));
  const key = `${count}|${unread}|${card.firstCommentBy ?? ''}`;
  if (pin.dataset.key === key) return;
  pin.dataset.key = key;
  lastPins.set(card.id, { key, count });
  if (!count) {
    pin.className = 'pin is-add';
    pin.style.removeProperty('--who');
    pin.innerHTML = ICON_COMMENT;
    return;
  }
  const starter = person(card.firstCommentBy);
  pin.className = 'pin';
  pin.style.setProperty('--who', starter.color);
  pin.innerHTML = pinHtml(starter, count, unread, before?.key === key);
  if (before?.count === 0) replay(pin, 'is-new');
}

const ICON_COMMENT = '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 2.5h8A1.5 1.5 0 0 1 12.5 4v4.5A1.5 1.5 0 0 1 11 10H6.2L3.5 12.2V10H3A1.5 1.5 0 0 1 1.5 8.5V4A1.5 1.5 0 0 1 3 2.5z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="M7 4.5v3.5M5.25 6.25h3.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
