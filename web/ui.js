/* 화면 조각 도우미: 네 화면이 같이 쓰는 작은 것들(글 이스케이프, 한 조각 그리기, 아이콘, 오류 한 줄, 떠 있는 창 자리, 입력 칸, 거르는 줄, 복사 줄, 움직임 다시 틀기).
   글 이스케이프는 언어 틀(i18n.js, 표시가 든 문장의 값도 같은 셈)의 것을 그대로 내보냄 */
import { t, escapeHtml, applyText } from './i18n.js';

export { escapeHtml };

/* 파일에만 있던 글(서버가 댓글 · 요청에 싣는 origin: 'file', 이 컴퓨터의 화면 · 명령에서 받지 않은 글)의 딱지.
   내 차례의 종류 딱지(kind-tag)와 같은 모양, 풀이는 title. 칸이 없으면 빈 글 */
export const fromFileTag = item => (item?.origin === 'file'
  ? `<span class="kind-tag" title="${escapeHtml(t('value.fromFile.note'))}">${escapeHtml(t('value.fromFile'))}</span>` : '');

/**
 * 한 조각 그리기: 보드의 글은 자료라(남이 만든 보드 폴더의 손으로 고친 값도) 어떤 값이 와도 그 조각만 못 그리고 쪽의 다른 조각은 그려지게.
 * 던지면 콘솔에 한 줄 남기고 fallback 을 돌려줌(목록이면 그 한 줄의 '읽을 수 없음', 쪽의 조각이면 없음)
 * @param {() => *} draw 그리기(또는 그릴 HTML 을 만드는 셈)
 * @param {*} [fallback] 던졌을 때 돌려줄 것
 * @returns {*} draw 의 답이나 fallback
 */
export function safely(draw, fallback) {
  try {
    return draw();
  } catch (error) {
    console.warn(t('ui.drawFailed'), error);
    return fallback;
  }
}

export const ICON = {
  close: '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  chevron: '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  check: '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.2 5 8.5 9.5 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  // 더하기(상세의 하위 더하기 14px, 보드의 카드 만들기 줄은 CSS 로 12px)
  plus: '<svg width="14" height="14" viewBox="0 0 18 18" aria-hidden="true"><path d="M9 3.5v11M3.5 9h11" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  // 톱니(보드 설정): 이 여덟 개의 바깥 선 + 가운데 구멍
  gear: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.83 2.93L7.03 1.07L8.97 1.07L9.17 2.93A5.2 5.2 0 0 1 10.76 3.59L12.21 2.41L13.59 3.79L12.41 5.24A5.2 5.2 0 0 1 13.07 6.83L14.93 7.03L14.93 8.97L13.07 9.17A5.2 5.2 0 0 1 12.41 10.76L13.59 12.21L12.21 13.59L10.76 12.41A5.2 5.2 0 0 1 9.17 13.07L8.97 14.93L7.03 14.93L6.83 13.07A5.2 5.2 0 0 1 5.24 12.41L3.79 13.59L2.41 12.21L3.59 10.76A5.2 5.2 0 0 1 2.93 9.17L1.07 8.97L1.07 7.03L2.93 6.83A5.2 5.2 0 0 1 3.59 5.24L2.41 3.79L3.79 2.41L5.24 3.59A5.2 5.2 0 0 1 6.83 2.93Z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><circle cx="8" cy="8" r="2.2" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>',
};

export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* 서버의 오류 한 줄을 아래에 6초 보임. 틀은 처음 쓸 때 만듦(닫기 단추의 이름은 열쇠 칸: 언어가 바뀌면 함께 바뀜) */
let toast = null;
let toastTimer = null;
export function showError(error) {
  if (!toast) {
    document.body.insertAdjacentHTML('beforeend', `
      <div class="toast" role="alert" hidden><span class="toast-text"></span>
        <button class="icon-btn" type="button" data-close data-t-aria="ui.close">${ICON.close}</button></div>`);
    toast = document.body.lastElementChild;
    applyText(toast);
    toast.querySelector('[data-close]').addEventListener('click', () => { toast.hidden = true; });
  }
  toast.querySelector('.toast-text').textContent = error?.message || String(error);
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 6000);
}

/**
 * 떠 있는 창 자리: 기준 아래(모자라면 위), 화면 밖으로 안 나가게.
 * @param {HTMLElement} pop 떠 있는 창(position: fixed)
 * @param {HTMLElement} anchor 기준(누른 칩 · 핀)
 * @param {'start'|'end'} [align='start'] start 는 기준의 왼쪽 끝, end 는 오른쪽 끝에 맞춤
 */
export function placePop(pop, anchor, align = 'start') {
  const viewWidth = document.documentElement.clientWidth;
  const viewHeight = window.innerHeight;
  const { offsetWidth: width, offsetHeight: height } = pop;
  const gap = 8;
  const edge = 12;
  let left = align === 'end' ? anchor.right - width : anchor.left;
  left = Math.min(Math.max(edge, left), viewWidth - width - edge);
  let top = anchor.bottom + gap;
  if (top + height > viewHeight - edge && anchor.top - gap - height >= edge) top = anchor.top - gap - height;
  top = Math.min(Math.max(edge, top), Math.max(edge, viewHeight - height - edge));
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
}

/* 적는 칸: 글에 맞춰 38~120px 로 늘고, Enter 로 보냄(한글 조합 중엔 안 보냄), Shift+Enter 는 줄바꿈 */
export function growInput(input) {
  input.style.height = 'auto';
  input.style.height = `${Math.min(Math.max(input.scrollHeight + 2, 38), 120)}px`;
}
export function submitOnEnter(input, form) {
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
}

/**
 * innerHTML 을 바꾸되 지난번과 같은 글이면 안 씀(안의 초점 · 적던 글 · 고른 라디오가 그대로 남게).
 * 지난번 글은 node.lastHtml 에 둠: 다른 길로도 innerHTML 을 바꾸는 칸에는 맞지 않음(바뀐 것을 모름)
 * @param {HTMLElement} node
 * @param {string} html
 */
export function setHtml(node, html) {
  if (node.lastHtml === html) return;
  node.lastHtml = html;
  node.innerHTML = html;
}

/**
 * 거르는 줄(보드의 상위 일로 거르는 줄 · 일정의 상태로 거르는 줄 · 담당별의 스프린트 줄, 앞의 둘도 맨 앞에 스프린트 고르기): 칩을 한 줄에 두고 좁으면 옆으로 밂(손가락 · 트랙패드 · Shift+휠 · 키보드).
 * 옆으로 더 있는 쪽 끝이 옅어지고(bar 에 has-before · has-after) 마우스가 있으면 그 끝의 넘김 단추([data-step])가 보이는 폭의 4/5 씩 밂.
 * 칩 · 폭 · 글꼴이 바뀌거나 밀 때마다 양 끝을 다시 셈. 키보드로 끝의 칩에 닿으면 옅은 자리 밖까지 마저 밂(브라우저의 초점 따라가기는 옅은 자리를 모름).
 * 칩을 다시 그려도 초점은 같은 칩(data-show · data-group · data-sprint 가 같은 칩. 스프린트 고르기 단추는 data-sprint)에 남음: 키보드로 고른 뒤 줄의 처음으로 튀지 않게
 * @param {HTMLElement} bar .groups-bar(안에 칩 줄 .groups 하나와 넘김 단추 둘)
 * @returns {(html: string) => void} 칩 줄 그리기(지난번과 같은 글이면 안 씀)
 */
export function mountChipRow(bar) {
  const row = bar.querySelector('.groups');
  const keyOf = chip => `${chip.dataset.show ?? ''}|${chip.dataset.group ?? ''}|${chip.dataset.sprint ?? ''}`;
  const markEdges = () => {
    const end = row.scrollWidth - row.clientWidth;
    bar.classList.toggle('has-before', row.scrollLeft > 1);
    bar.classList.toggle('has-after', row.scrollLeft < end - 1);
  };
  row.addEventListener('scroll', markEdges, { passive: true });
  new ResizeObserver(markEdges).observe(row);
  document.fonts.addEventListener('loadingdone', markEdges);
  row.addEventListener('focusin', event => {
    if (event.target.matches(':focus-visible')) event.target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  bar.addEventListener('click', event => {
    const step = event.target.closest('[data-step]');
    if (step) row.scrollBy({ left: Number(step.dataset.step) * row.clientWidth * .8, behavior: reduceMotion ? 'auto' : 'smooth' });
  });
  // 넘김 단추는 막대처럼 초점을 가져가지 않음(누르기 전의 초점 그대로)
  bar.addEventListener('mousedown', event => { if (event.target.closest('[data-step]')) event.preventDefault(); });
  return html => {
    const focused = row.contains(document.activeElement) ? keyOf(document.activeElement) : null;
    setHtml(row, html);
    if (focused !== null && !row.contains(document.activeElement)) [...row.children].find(chip => keyOf(chip) === focused)?.focus({ preventScroll: true });
    markEdges();
  };
}

/**
 * 복사 줄: 붙여 넣을 글 + [복사] 단추(누르기는 copyOnClick). 단추는 이 줄에 보이는 글을 그대로 복사함.
 * @param {string} text 붙여 넣을 글. 서버가 준 글(이름 · 폴더 · 명령)이 섞여도 글로만 넣음
 * @returns {string}
 */
export const copyLineHtml = text =>
  `<div class="copy-line"><span class="copy-text">${escapeHtml(text)}</span><button class="copy-btn" type="button" aria-live="polite">${escapeHtml(t('ui.copy'))}</button></div>`;

/**
 * [복사] 누르기(화면마다 문서에 한 번 엮음): 그 줄의 글을 클립보드로 보내고 단추 글을 1.4초 "복사했어요"로.
 * 클립보드를 못 쓰는 창이면 글을 골라 복사 명령으로, 그것도 안 되면 글을 골라 둔 채로 둠(직접 복사하게)
 * @param {MouseEvent} event
 */
export async function copyOnClick(event) {
  const button = event.target.closest?.('.copy-btn');
  const line = button?.closest('.copy-line')?.querySelector('.copy-text');
  if (!line) return;
  try {
    await navigator.clipboard.writeText(line.textContent);
  } catch {
    const range = document.createRange();
    range.selectNodeContents(line);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    if (!document.execCommand('copy')) return;
    getSelection().removeAllRanges();
  }
  button.textContent = t('ui.copied');
  clearTimeout(button.copyTimer);
  button.copyTimer = setTimeout(() => { button.textContent = t('ui.copy'); }, 1400);
}

/**
 * 한 번 도는 움직임(깜빡임 · 핀 고리)을 처음부터 다시 틂. 움직임 줄이기 설정이면 안 함.
 * @param {HTMLElement|null} node 없으면 아무것도 안 함
 * @param {string} className 움직임이 걸린 클래스. 끝나면 스스로 뺌
 */
export function replay(node, className) {
  if (!node || reduceMotion) return;
  node.classList.remove(className);
  void node.offsetWidth;
  node.classList.add(className);
  node.addEventListener('animationend', () => node.classList.remove(className), { once: true });
}
