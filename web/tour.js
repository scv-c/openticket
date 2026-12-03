/* 처음 한 번의 화면 안내(보드): 화면을 어둡게 덮고 한 곳씩 밝혀 가리킴. 장은 model.js 의 tourSteps.
   [다음] · [건너뛰기], 마지막 장은 [끝]. Esc 는 건너뛰기, Enter 는 다음(처음 초점이 [다음]). 모달 창이라 뒤 화면은 눌리지 않고, Tab 은 창 안에서 돎.
   한 번 = 이 브라우저에서 한 번: [끝] · [건너뛰기] · Esc 면 저장소에 적고 저절로는 다시 안 띄움. 저장소를 못 쓰면 저절로는 안 띄움(도움말 단추로만).
   덮개 · 구멍 · 설명 창의 모양은 tour.css, 자리만 여기서 셈(CSSOM) */
import { t, applyText } from './i18n.js';

const SEEN_KEY = 'openticket.tour';
const PAD = 6;    // 가리키는 곳 둘레
const EDGE = 16;  // 설명 창과 화면 끝 사이
const GAP = 12;   // 설명 창과 가리키는 곳 사이

/* 가리키는 곳(보드 화면): 장의 key → 요소. 첫 카드 · 그 댓글 단추는 칸 차례로 첫 칸의 첫 카드(거르기로 숨은 카드는 빠짐).
   시작하기는 빈 보드 글 전체(설명 창이 그 글의 '직접' 줄을 가리지 않게) */
const TARGETS = {
  columns: () => document.getElementById('board'),
  card: () => document.querySelector('#board .card'),
  pin: () => document.querySelector('#board .card')?.querySelector(':scope > .pin'),
  turn: () => document.getElementById('turn'),
  listen: () => document.getElementById('listening'),
  people: () => document.querySelector('.views a[href^="people.html"]'),
  settings: () => document.querySelector('.settings-btn'),
  start: () => document.querySelector('#start .start-box'),
  guide: step => document.querySelector(`#board .card[data-id="${CSS.escape(step.ticket ?? '')}"]`),
};
/* 그 장이 가리킬 요소. 그사이 사라졌거나 안 보이면 null(가운데 창만) */
function targetOf(step) {
  const target = TARGETS[step.key]?.(step);
  return target?.isConnected && target.getClientRects().length ? target : null;
}

/**
 * 저절로 띄울지: 저장소에 쓸 수 있고 아직 끝내지 않았으면.
 * @returns {boolean}
 */
export function shouldAutoStart() {
  try {
    if (localStorage.getItem(SEEN_KEY) === 'done') return false;
    localStorage.setItem(`${SEEN_KEY}-probe`, '1');
    localStorage.removeItem(`${SEEN_KEY}-probe`);
    return true;
  } catch {
    return false;
  }
}
function markSeen() {
  try { localStorage.setItem(SEEN_KEY, 'done'); } catch { /* 저장소를 못 쓰는 창은 저절로 띄우지 않으므로 그대로 */ }
}

let dialog = null;
let steps = [];
let at = 0;
let frame = 0;      // 자리를 따라가는 다음 장면
let placed = '';    // 지난번에 놓은 자리(같으면 다시 쓰지 않음)
let lifted = null;  // 안내하는 동안 보이게 한 댓글 단추

/**
 * 안내를 띄움(이미 떠 있으면 그대로).
 * @param {{key: string, title: string, text: string, ticket?: string}[]} list tourSteps 의 답
 */
export function startTour(list) {
  if (!list.length || dialog?.open) return;
  dialog ??= build();
  steps = list;
  at = 0;
  placed = '';
  write();
  // 처음 장은 구멍이 화면 구석에서 날아오지 않게 움직임 없이 놓음
  dialog.classList.add('is-still');
  dialog.showModal();
  aim();
  track();
  requestAnimationFrame(() => requestAnimationFrame(() => dialog.classList.remove('is-still')));
  dialog.querySelector('.tour-next').focus();
}

function build() {
  const node = document.createElement('dialog');
  node.className = 'tour';
  node.setAttribute('aria-labelledby', 'tour-title');
  node.setAttribute('aria-describedby', 'tour-text');
  node.innerHTML = `
    <div class="tour-hole" aria-hidden="true"></div>
    <div class="tour-box">
      <div class="tour-copy" aria-live="polite">
        <h2 class="tour-title" id="tour-title"></h2>
        <p class="tour-text" id="tour-text"></p>
      </div>
      <div class="tour-actions">
        <span class="tour-count"></span>
        <button class="tour-skip" type="button" data-tour="skip" data-t="tour.skip"></button>
        <button class="act is-primary tour-next" type="button" data-tour="next"></button>
      </div>
    </div>`;
  applyText(node);
  document.body.append(node);
  node.addEventListener('click', event => {
    const action = event.target.closest('[data-tour]')?.dataset.tour;
    if (action === 'next') next();
    else if (action === 'skip') finish();
  });
  // Enter: 단추가 아닌 곳에 초점이 있어도 다음. Tab 은 창 안의 단추끼리 돎(마지막 다음은 처음으로). 덮개를 눌러도 초점이 단추에서 빠지지 않게
  node.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.target.closest('button')) { event.preventDefault(); next(); }
    if (event.key !== 'Tab') return;
    const buttons = [...node.querySelectorAll('button:not([hidden])')];
    const edge = event.shiftKey ? buttons[0] : buttons.at(-1);
    if (document.activeElement === edge || !node.contains(document.activeElement)) {
      event.preventDefault();
      (event.shiftKey ? buttons.at(-1) : buttons[0]).focus();
    }
  });
  node.addEventListener('mousedown', event => { if (!event.target.closest('button')) event.preventDefault(); });
  node.addEventListener('cancel', markSeen);  // Esc = 건너뛰기(창은 브라우저가 닫음)
  node.addEventListener('close', () => {
    cancelAnimationFrame(frame);
    lifted?.classList.remove('is-shown');
    lifted = null;
  });
  return node;
}

function next() {
  if (at === steps.length - 1) { finish(); return; }
  at += 1;
  write();
  aim();
}
function finish() {
  markSeen();
  dialog.close();
}

/* 한 장의 글 · 쪽수 · 단추. 마지막 장은 [끝] 하나(건너뛰기와 같은 결과라 뺌) */
function write() {
  const step = steps[at];
  const last = at === steps.length - 1;
  dialog.querySelector('.tour-title').textContent = step.title;
  dialog.querySelector('.tour-text').textContent = step.text;
  dialog.querySelector('.tour-count').textContent = `${at + 1}/${steps.length}`;
  dialog.querySelector('.tour-next').textContent = t(last ? 'tour.end' : 'tour.next');
  dialog.querySelector('.tour-skip').hidden = last;
}

/* 장을 바꿀 때 한 번: 가리키는 곳을 화면 안으로 굴림(보드는 옆으로 밂). 댓글 단추는 마우스 없이도 보이게 */
function aim() {
  lifted?.classList.remove('is-shown');
  lifted = null;
  const target = targetOf(steps[at]);
  if (!target) return;
  if (steps[at].key === 'pin') { lifted = target; lifted.classList.add('is-shown'); }
  target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/* 떠 있는 동안 장면마다: 가리키는 곳을 재어 구멍과 설명 창을 맞춤. 글꼴이 늦게 와 자리가 밀리거나, 보드가 다시 그려지거나, 창 크기가 바뀌어도 따라감 */
function track() {
  if (!dialog.open) return;
  const target = targetOf(steps[at]);
  if (target && target === lifted) target.classList.add('is-shown');
  place(target && holeOf(target, steps[at]));
  frame = requestAnimationFrame(track);
}

/* 구멍: 가리키는 곳 + 둘레 6px(화면 밖은 자름), 모서리는 그 요소 + 4px. 칸 띠 전체는 보드의 안쪽 여백을 빼고 칸 모서리로 */
function holeOf(target, step) {
  const rect = target.getBoundingClientRect();
  const style = getComputedStyle(target);
  const inset = step.key === 'columns'
    ? ['Top', 'Right', 'Bottom', 'Left'].map(side => parseFloat(style[`padding${side}`]) || 0)
    : [0, 0, 0, 0];
  const left = Math.max(0, rect.left + inset[3] - PAD);
  const top = Math.max(0, rect.top + inset[0] - PAD);
  const right = Math.min(document.documentElement.clientWidth, rect.right - inset[1] + PAD);
  const bottom = Math.min(window.innerHeight, rect.bottom - inset[2] + PAD);
  const width = Math.max(0, right - left);
  const height = Math.max(0, bottom - top);
  const corner = parseFloat(getComputedStyle(step.key === 'columns' ? target.querySelector('.column') ?? target : target).borderTopLeftRadius) || 0;
  return { left, top, width, height, radius: Math.min(corner + 4, width / 2, height / 2) };
}

/* 설명 창: 가리키는 곳 아래, 모자라면 위, 둘 다 모자라면(가리키는 곳이 화면만큼 큼) 화면 아래에 겹쳐 둠. 가로는 가리키는 곳 왼쪽에 맞추고 화면 안으로.
   가리킬 곳이 없으면 구멍 없이 가운데 */
function place(hole) {
  const box = dialog.querySelector('.tour-box');
  const viewWidth = document.documentElement.clientWidth;
  const viewHeight = window.innerHeight;
  const { offsetWidth: width, offsetHeight: height } = box;
  const spot = hole ?? { left: viewWidth / 2, top: viewHeight / 2, width: 0, height: 0, radius: 0 };
  let top = (viewHeight - height) / 2;
  let left = (viewWidth - width) / 2;
  if (hole) {
    const below = hole.top + hole.height + GAP;
    const above = hole.top - GAP - height;
    top = below + height <= viewHeight - EDGE ? below : above >= EDGE ? above : viewHeight - height - EDGE;
    left = Math.min(Math.max(EDGE, hole.left), viewWidth - width - EDGE);
  }
  const boxAt = [Math.round(Math.max(EDGE, left)), Math.round(Math.max(EDGE, top))];
  const key = [spot.left, spot.top, spot.width, spot.height, spot.radius, ...boxAt].map(Math.round).join();
  if (key === placed) return;
  placed = key;
  const holeNode = dialog.querySelector('.tour-hole');
  holeNode.style.transform = `translate(${spot.left}px, ${spot.top}px)`;
  holeNode.style.width = `${spot.width}px`;
  holeNode.style.height = `${spot.height}px`;
  holeNode.style.borderRadius = `${spot.radius}px`;
  box.style.transform = `translate(${boxAt[0]}px, ${boxAt[1]}px)`;
}
