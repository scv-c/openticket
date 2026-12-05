/* 티켓 상세의 말: 댓글(보드 묶음과 같은 조각 thread.js 의 commentHtml) · 댓글 칸(보낼 곳은 composer.js) · 기록.
   detail.js 가 setupTalk(page) 로 부르고, 돌려받은 render 를 쪽을 그릴 때마다 부름 */
import * as api from './api.js';
import { statusName, timeLabel, shortDate, ownEntry } from './model.js';
import { escapeHtml, setHtml, showError, growInput, submitOnEnter, safely } from './ui.js';
import { commentHtml } from './thread.js';
import { mountAim } from './composer.js';
import { t } from './i18n.js';

const $ = selector => document.querySelector(selector);
/* 기록에 나오는 티켓 칸의 이름(서버의 명령 글과 같은 낱말) */
const FIELD = {
  title: 'word.field.title', summary: 'word.field.summary', owner: 'word.field.owner', parent: 'word.field.parent', steps: 'word.field.steps',
  progress: 'word.field.progress', blocked: 'word.field.blocked', checks: 'word.field.checks', overview: 'word.field.overview',
  start: 'word.field.start', due: 'word.field.due', archived: 'word.field.archived', images: 'word.field.images', sprint: 'word.field.sprint',
};
/* 날짜를 바꾼 기록 한 칸: "시작 12-01 → 12-03" */
const DATE_CHANGE = { start: 'detail.history.start', due: 'detail.history.due' };

/* page: id, state{ticket, events, questions(내게 온 열린 물음)}, person · avatar · linkFigures · ownerAi, load · render */
export function setupTalk(page) {
  const { id, state, person, avatar, linkFigures, ownerAi } = page;
  const aim = mountAim($('#aim'), $('#aim-quote'), $('#aim-route'), {
    person,
    board: () => state.board,
    changed: () => { $('#reply-text').placeholder = aim.placeholder(); },
  });

  /* 안 읽은 댓글 번호: 내가 안 쓴 댓글 가운데 뒤에서부터 unread 개(서버는 마지막으로 읽은 번호 뒤를 셈) */
  function unreadNumbers() {
    const others = (state.ticket.comments ?? []).filter(comment => comment.by !== 'me');
    const count = state.ticket.unread ?? 0;
    return new Set(count ? others.slice(-count).map(comment => comment.n) : []);
  }

  /* 댓글: 보드의 댓글 묶음과 같은 모양. 안 읽은 것은 ! 와 "읽음 표시", 내게 온 열린 물음은 "답하기"(누르면 댓글 칸이 그 물음의 답으로) */
  function renderComments() {
    const comments = state.ticket.comments ?? [];
    const unread = unreadNumbers();
    const open = new Set(state.questions.map(question => question.n));
    $('#comment-count').textContent = comments.length;
    setHtml($('#comments'), comments.map(comment => {
      const isUnread = unread.has(comment.n);
      const buttons = (open.has(comment.n) ? `<button class="text-btn" type="button" data-answer="${escapeHtml(comment.n)}">${escapeHtml(t('detail.comment.answer'))}</button>` : '')
        + (isUnread ? `<button class="text-btn" type="button" data-read>${escapeHtml(t('detail.comment.read'))}</button>` : '');
      return commentHtml(comment, person, { unread: isUnread, buttons, text: linkFigures(escapeHtml(comment.text)) });
    }).join(''));
    aim.update({ owner: ownerAi(), questions: state.questions });
  }

  /* 기록: 누가 언제 무엇을 했나. 새것이 위. 기록 파일의 줄은 자료라 모양이 틀린 줄(손으로 고친 보드)은 그 줄만 '읽을 수 없음' */
  function renderChanges() {
    const unreadable = `<li><span></span><span class="what">${escapeHtml(t('value.unreadable'))}</span><span class="when"></span></li>`;
    setHtml($('#changes'), [...state.events].reverse().map(event => safely(() => `
      <li>${event.by ? avatar(event.by, '', true) : '<span></span>'}<span class="what">${event.by ? `<b>${escapeHtml(person(event.by).name)}</b> ` : ''}${describe(event)}</span><span class="when">${escapeHtml(timeLabel(event.at))}</span></li>`, unreadable)).join(''));
  }

  /* 기록 한 줄의 글(요약 · 기록 말투: 개조식). 돌려주는 글은 이스케이프한 HTML.
     칸 이름은 지금 설정의 것. 서버가 자동으로 끝낸 승인(확인 방식 notify · off)은 누가 없이 "자동으로 끝남".
     종류 · 고친 칸 이름은 표에 직접 든 것만 찾음(물려받는 이름이면 그 이름 그대로, 서버의 기다리는 줄과 같음) */
  function describe(event) {
    const d = event.data ?? {};
    const name = who => person(who).name;
    const column = id => statusName(state.board, id);
    const sep = t('word.sep');
    const fieldName = field => { const key = ownEntry(FIELD, field); return key ? t(key) : field; };
    const dates = ['start', 'due'].filter(field => d[field]).map(field => t(DATE_CHANGE[field], { from: shortDate(d[field][0]), to: shortDate(d[field][1]) }));
    const others = (d.changes ?? []).map(change => change.id);
    const texts = {
      'ticket.created': () => (d.parent ? t('detail.history.createdParent', { parent: d.parent }) : t('detail.history.created')),
      'ticket.updated': () => t('detail.history.updated', { fields: (d.fields ?? []).map(fieldName).join(sep) }),
      'ticket.moved': () => `${column(d.from)} → ${column(d.to)}`,
      'ticket.assigned': () => t('detail.history.assigned', { from: name(d.from), to: name(d.to) }),
      'ticket.reordered': () => t('detail.history.reordered'),
      'ticket.approved': () => t(d.auto ? 'detail.history.autoDone' : 'detail.history.approved'),
      'ticket.rejected': () => (d.reason ? t('detail.history.rejectedReason', { reason: d.reason }) : t('detail.history.rejected')),
      'ticket.rescheduled': () => `${dates.join(sep)}${others.length ? `${sep}${t('detail.history.together', { ids: [...new Set(others)].join(t('word.listSep')) })}` : ''}`,
      'ticket.archived': () => t('detail.history.archived'),
      'ticket.unarchived': () => t('detail.history.unarchived'),
      'comment.added': () => t('detail.history.comment', { text: d.text ?? '' }),
      'image.added': () => t('detail.history.image', { n: d.n }),
      'decision.asked': () => t('detail.history.asked', { ask: d.ask ?? '' }),
      'decision.picked': () => (d.name ? t('detail.picked.name', { key: d.key, name: d.name }) : t('detail.picked', { key: d.key })),
      'file.changed': () => t('detail.history.fileChanged'),
    };
    return linkFigures(escapeHtml(ownEntry(texts, event.type)?.() ?? event.type));
  }

  /* ── 누르기 · 보내기 ── */

  $('#comments').addEventListener('click', event => {
    const answer = event.target.closest('[data-answer]');
    if (answer) {
      aim.answer(Number(answer.dataset.answer));
      $('#reply-text').focus();
      return;
    }
    if (event.target.closest('[data-read]') || event.target.closest('.comment.is-unread')) markAllRead();
  });

  /* 읽음 표시: 이 티켓의 마지막 댓글 번호까지 읽음(POST …/read) */
  async function markAllRead() {
    const comments = state.ticket.comments ?? [];
    if (!state.ticket.unread || !comments.length) return;
    try {
      await api.markRead(id, Math.max(...comments.map(comment => comment.n)));
      state.ticket.unread = 0;
      page.render();
    } catch (error) {
      showError(error);
    }
  }

  /* 보내기: 보낼 곳(composer.js)대로 답 · 묻기 · 알림만. 보내면 안 읽음도 꺼지고, 댓글 칸은 기본으로(남은 물음이 있으면 다시 답) */
  $('#reply').addEventListener('submit', async event => {
    event.preventDefault();
    const input = $('#reply-text');
    const text = input.value.trim();
    if (!text || input.disabled) return;
    input.disabled = true;
    try {
      const comment = await api.addComment(id, aim.body(text));
      input.value = '';
      growInput(input);
      aim.reset();
      if (state.ticket.unread && comment?.n) await api.markRead(id, comment.n);
      await page.load();
    } catch (error) {
      showError(error);
    } finally {
      input.disabled = false;
      input.focus({ preventScroll: true });
    }
  });
  $('#reply-text').addEventListener('input', event => growInput(event.target));
  submitOnEnter($('#reply-text'), $('#reply'));

  return {
    render() { renderComments(); renderChanges(); },
    unreadCount: () => (state.ticket ? unreadNumbers().size : 0),
  };
}
