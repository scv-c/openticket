/* 화면 조각 도우미: 네 화면이 같이 쓰는 작은 것들(글 이스케이프, 아이콘, 오류 한 줄, 떠 있는 창 자리, 입력 칸, 움직임 다시 틀기) */

export const escapeHtml = text => String(text ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

export const ICON = {
  close: '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  chevron: '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  check: '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.2 5 8.5 9.5 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* 서버의 오류 한 줄을 아래에 6초 보임. 틀은 처음 쓸 때 만듦 */
let toast = null;
let toastTimer = null;
export function showError(error) {
  if (!toast) {
    document.body.insertAdjacentHTML('beforeend', `
      <div class="toast" role="alert" hidden><span class="toast-text"></span>
        <button class="icon-btn" type="button" data-close aria-label="닫기">${ICON.close}</button></div>`);
    toast = document.body.lastElementChild;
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
