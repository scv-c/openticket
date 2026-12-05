/* 스프린트 고르기(보드 · 일정 · 담당별의 거르는 줄 맨 앞): 고른 것의 이름과 기간 단추 하나, 누르면 그 아래 고르는 창.
   창: 스프린트마다(시작이 늦은 것부터, 오늘이 든 것은 '지금', 끝난 것은 '지남') · 스프린트 없는 일 · 전체(스프린트로 나누지 않음),
   줄마다 task 카드 수(model.js 의 sprintChoices), 맨 아래 링크 한 줄(보드 설정 쪽의 스프린트 구역 #sprints 로, 미리보기 창이면 그 대화를 이어 붙임).
   줄은 라디오: 화살표로 옮기면 바로 거르고 창은 남음(Enter · Esc 로 닫음, 링크 위의 Enter 는 링크로 감), 마우스 · 손가락으로 고르면 닫힘. 키보드로 열면 고른 줄로 초점.
   고른 것은 화면이 주소의 ?sprint= 에 둠(sprintPick · sprintUrl). 스프린트가 없는 보드는 단추를 그리지 않음(html 이 빈 글).
   단추는 칩 줄(ui.js 의 mountChipRow)이 통째로 다시 쓰므로 그때그때 data-sprint 로 찾음 */
import { sprintsOf, sprintSpan, sprintChoices, shownName, boardCards, localDate } from './model.js';
import { escapeHtml, ICON, placePop, setHtml } from './ui.js';
import { t, applyText } from './i18n.js';
import { withSession } from './api.js';

/**
 * 고르기 하나(화면마다 거르는 줄 하나에).
 * @param {HTMLElement} bar 거르는 줄(.groups-bar). 단추는 화면이 칩 줄 맨 앞에 그림(html)
 * @param {object} options
 * @param {() => object|null} options.board 지금 보드 답(sprints · statuses · tickets)
 * @param {() => string} options.pick 지금 고른 것(sprintPick 의 값)
 * @param {(pick: string) => void} options.onPick 고르면(화면이 주소에 남기고 다시 그림)
 * @returns {{html: () => string, render: () => void}} html 은 칩 줄 맨 앞에 넣을 단추(스프린트가 없으면 빈 글),
 *   render 는 창이 열려 있으면 줄을 다시 그림(화면이 칩 줄을 그린 뒤에 부름)
 */
export function mountSprintPick(bar, { board, pick, onPick }) {
  // 창의 틀: 고정 글은 열쇠 칸(언어가 바뀌면 applyText 가 함께 바꿈), 줄은 render 가 씀
  // 창 자신도 초점을 받음(tabindex -1): 창 안의 빈 곳을 눌러도 초점이 창 밖으로 나간 것으로 치지 않게
  const pop = document.createElement('section');
  pop.className = 'pop sprint-pop';
  pop.setAttribute('role', 'dialog');
  pop.tabIndex = -1;
  pop.dataset.tAria = 'sprint.title';
  pop.hidden = true;
  pop.innerHTML = '<div class="sprint-list" role="radiogroup" data-t-aria="sprint.title"></div>'
    + `<p class="sprint-note"><a href="${escapeHtml(`${withSession('settings.html')}#sprints`)}" data-t="sprint.note"></a></p>`;
  applyText(pop);
  document.body.append(pop);
  const list = pop.querySelector('.sprint-list');
  const button = () => bar.querySelector('[data-sprint]');
  let byPointer = false;  // 창 안을 마지막으로 누른 것이 마우스 · 손가락인가(키보드면 고른 뒤에도 창이 남음)
  let redrawing = false;  // 줄을 다시 쓰는 중(초점이 있던 줄이 빠져도 창 밖으로 나간 것으로 치지 않게)

  /* 단추: 스프린트는 이름(650) + 기간(보조 글자), 스프린트 없는 일 · 전체는 창의 그 줄과 같은 글. 뒤에 꺾쇠. 읽어 주는 이름은 '스프린트: …' */
  function html() {
    const sprints = sprintsOf(board());
    if (!sprints.length) return '';
    const now = pick();
    const sprint = sprints.find(item => item.id === now);
    const [name, note] = sprint ? [shownName(sprint.name), sprintSpan(sprint)] : now === 'none' ? [t('sprint.none'), ''] : [t('sprint.all'), t('sprint.allNote')];
    const label = t('sprint.pickAria', { name: [name, note].filter(Boolean).join(' ') });
    return `<button class="sprint-pick" type="button" data-sprint="pick" aria-haspopup="dialog" aria-expanded="${!pop.hidden}" aria-label="${escapeHtml(label)}">`
      + `<b>${escapeHtml(name)}</b>${note ? `<span>${escapeHtml(note)}</span>` : ''}${ICON.chevron}</button>`;
  }

  /* 창의 줄: 라디오 + 이름 · 기간과 때(보조 글자) / 카드 수. 스프린트 이름은 보드의 글이라 글로만 넣음 */
  function rowsHtml() {
    const data = board();
    const now = pick();
    return sprintChoices(data, boardCards(data?.tickets ?? []), localDate()).map(({ pick: value, sprint, when, total, open }) => {
      const name = sprint ? shownName(sprint.name) : t(value === 'none' ? 'sprint.none' : 'sprint.all');
      const note = sprint ? [sprintSpan(sprint), when && t(when === 'now' ? 'sprint.now' : 'sprint.ended')].filter(Boolean).join(t('word.sep'))
        : value === 'all' ? t('sprint.allNote') : '';
      const count = sprint ? t('sprint.countOpen', { open, n: total }) : t('sprint.count', { n: total });
      return `<label class="sprint-option"><input type="radio" name="sprint-pick" value="${escapeHtml(value)}"${value === now ? ' checked' : ''}>`
        + `<span class="sprint-text"><span class="sprint-line"><b>${escapeHtml(name)}</b>${note ? `<span>${escapeHtml(note)}</span>` : ''}</span>`
        + `<span class="sprint-count">${escapeHtml(count)}</span></span></label>`;
    }).join('');
  }

  /* 창 자리: 단추 아래 8px(모자라면 위), 단추의 왼쪽 끝에 맞추고 화면 밖으로 안 나가게 */
  const place = () => {
    const anchor = button();
    if (anchor) placePop(pop, anchor.getBoundingClientRect(), 'start');
  };

  /* 열린 창을 다시 그림. 스프린트가 없어졌거나 단추가 없으면 닫음. 줄 안의 초점은 같은 줄로 돌려 둠 */
  function render() {
    if (pop.hidden) return;
    if (!sprintsOf(board()).length || !button()) {
      close(false);
      return;
    }
    const focused = list.contains(document.activeElement) ? document.activeElement.value : null;
    redrawing = true;
    setHtml(list, rowsHtml());
    redrawing = false;
    if (focused !== null && !list.contains(document.activeElement)) list.querySelector(`input[value="${CSS.escape(focused)}"]`)?.focus();
    place();
  }

  /* 열기 · 닫기: 키보드로 열면 고른 줄로 초점, 닫을 때 초점이 창 안이었으면 단추로(refocus 가 거짓이면 그대로) */
  function open(byKeyboard) {
    pop.hidden = false;
    byPointer = false;
    button()?.setAttribute('aria-expanded', 'true');
    render();
    if (byKeyboard) list.querySelector('input:checked')?.focus();
  }
  function close(refocus = true) {
    if (pop.hidden) return;
    const hadFocus = pop.contains(document.activeElement);
    pop.hidden = true;
    button()?.setAttribute('aria-expanded', 'false');
    if (refocus && hadFocus) button()?.focus();
  }

  bar.addEventListener('click', event => {
    if (!event.target.closest('[data-sprint]')) return;
    if (pop.hidden) open(event.detail === 0); else close();
  });
  // 고르기: 라디오가 바뀌면 바로 거름. 마우스 · 손가락으로 골랐으면 닫음(이미 고른 줄을 눌러도 닫음). Enter 는 고른 채로 닫음
  pop.addEventListener('pointerdown', () => { byPointer = true; });
  pop.addEventListener('change', event => {
    if (event.target.name !== 'sprint-pick') return;
    onPick(event.target.value);
    if (byPointer) close();
  });
  pop.addEventListener('click', event => {
    if (byPointer && event.target.name === 'sprint-pick' && event.target.value === pick()) close();
  });
  pop.addEventListener('keydown', event => {
    byPointer = false;
    if (event.key === 'Enter' && !event.target.closest('a')) {
      event.preventDefault();
      close();
    }
  });
  // 바깥: Esc · 바깥 누르기는 닫음, 초점이 창과 단추 밖으로 나가면(Tab, 쪽 밖으로 나가는 것도) 그 자리에 둔 채 닫음
  const outside = node => !pop.contains(node) && !node?.closest?.('[data-sprint]');
  document.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
  document.addEventListener('pointerdown', event => { if (!pop.hidden && outside(event.target)) close(false); });
  document.addEventListener('focusin', event => { if (!pop.hidden && outside(event.target)) close(false); });
  pop.addEventListener('focusout', event => { if (!pop.hidden && !redrawing && outside(event.relatedTarget)) close(false); });
  // 쪽이나 칩 줄이 밀리면 단추를 따라감
  addEventListener('resize', () => { if (!pop.hidden) place(); });
  document.addEventListener('scroll', () => { if (!pop.hidden) place(); }, { capture: true, passive: true });

  return { html, render };
}
