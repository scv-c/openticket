/* 티켓 상세의 일(task): 정하실 것 · 작업 순서 · 확인한 것 · 그림(크게 보기 · 붙이기) · 개요.
   detail.js 가 setupWork(page) 로 부르고, 돌려받은 render 를 쪽을 그릴 때마다 부름 */
import * as api from './api.js';
import { localDate, timeLabel, shortDate, isoDate } from './model.js';
import { escapeHtml, ICON, setHtml, showError } from './ui.js';
import { applyText, t, tHtml, tSplit } from './i18n.js';

const $ = selector => document.querySelector(selector);
const ICON_IMAGE = '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="1.5" y="2" width="9" height="8" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M2.6 9 5 6.4l1.5 1.5L8 6.6 9.5 8.3" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>';
const ICON_VERIFIED = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M5.2 8.2 7.2 10l3.6-4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON_OPEN = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2.6 2.4"/></svg>';

/* page: id, state{board, ticket, choosing}, person · ownerTag · avatar · isTask, load · scheduleLoad · render */
export function setupWork(page) {
  const { id, state, person, ownerTag, avatar, isTask } = page;

  /* 정하실 것(task): 고르기 전에는 선택지, 고르면 "A 고름 · 시각" 한 줄로 접힘 */
  function renderDecide() {
    const decision = isTask() ? state.ticket.decision : null;
    $('#decide').hidden = !decision;
    if (!decision) return;
    const options = decision.options ?? [];
    const picked = options.find(option => option.key === decision.picked);
    const asker = person(decision.askedBy).name;
    $('#decide').classList.toggle('is-pending', !picked);
    $('#decide-by').textContent = decision.askedBy
      ? (decision.askedAt ? t('detail.decide.byTime', { name: asker, time: timeLabel(decision.askedAt) }) : t('detail.decide.by', { name: asker }))
      : '';
    setHtml($('#decide-ask'), tHtml('detail.decide.askHtml', { ask: decision.ask }));
    $('#decide-note').textContent = decision.note ?? '';
    $('#decide-note').hidden = Boolean(picked) || !decision.note;
    setHtml($('#options'), options.map(option => `
      <button class="option" type="button" data-pick="${escapeHtml(option.key)}" aria-pressed="${option.key === decision.picked}">
        <span class="key">${escapeHtml(option.key)}</span>
        <span class="option-body">
          <span class="option-name">${escapeHtml(option.name)}${option.recommended ? `<span class="rec">${escapeHtml(t('detail.option.recommended'))}</span>` : ''}</span>
          ${option.what ? `<span class="option-what">${escapeHtml(option.what)}</span>` : ''}
          ${option.risk ? `<span class="option-risk"><b>${escapeHtml(t('detail.option.risk'))}</b>${escapeHtml(option.risk)}</span>` : ''}
        </span>
      </button>`).join(''));
    $('#options').setAttribute('aria-label', t('detail.options.label', { ask: decision.ask }));
    $('#options').hidden = Boolean(picked) && !state.choosing;
    $('#decided').hidden = !picked || state.choosing;
    if (picked) setHtml($('#decided-text'), `<span><b>${escapeHtml(t('detail.picked', { key: picked.key }))}</b>${decision.pickedAt ? ` · ${escapeHtml(timeLabel(decision.pickedAt))}` : ''}</span><span class="soft">${escapeHtml(picked.name)}</span>`);
  }

  /* 작업 순서(task): 끝난 단계는 날짜, 지금 단계는 "지금" + 담당 + 막힘 */
  function renderSteps() {
    $('#steps-box').hidden = !isTask();
    if (!isTask()) return;
    const ticket = state.ticket;
    const steps = ticket.steps ?? [];
    const current = steps.findIndex(step => !step.done);
    $('#steps-count').textContent = `${steps.filter(step => step.done).length}/${steps.length}`;
    setHtml($('#steps'), steps.length ? steps.map((step, i) => {
      const isNow = i === current;
      let note = '';
      if (step.done) note = isoDate(step.doneAt) ? escapeHtml(t('detail.step.done', { date: shortDate(step.doneAt) })) : '';
      else if (isNow) {
        note = `<span class="now">${escapeHtml(t('detail.step.now'))}</span>${ticket.owner ? ownerTag(ticket.owner) : ''}`;
        if (step.waitsForDecision && ticket.decision && ticket.decision.picked == null) note += `<button class="text-btn" type="button" data-go="decide">${escapeHtml(t('detail.step.blocked', { ask: ticket.decision.ask }))}</button>`;
      }
      return `<li class="step${step.done ? ' is-done' : ''}${isNow ? ' is-now' : ''}">
        <button class="step-check" type="button" role="checkbox" aria-checked="${Boolean(step.done)}" data-step="${i}" aria-label="${escapeHtml(t('detail.step.label', { n: i + 1, text: step.text }))}">${ICON.check}</button>
        <div><span class="step-name">${escapeHtml(step.text)}</span>${note ? `<span class="step-note">${note}</span>` : ''}</div>
      </li>`;
    }).join('') : `<li><p class="empty-line">${escapeHtml(t('detail.empty'))}</p></li>`);
  }

  /* 확인한 것 · 못 한 것(task): 근거 그림은 "그림 N" 단추로 이음 */
  function renderChecks() {
    $('#checks-box').hidden = !isTask();
    if (!isTask()) return;
    const checks = state.ticket.checks ?? [];
    const line = check => `<li>${check.verified ? ICON_VERIFIED : ICON_OPEN}<span>${escapeHtml(check.text)} ${(check.images ?? []).map(figLink).join('')}</span></li>`;
    const list = items => (items.length ? items.map(line).join('') : `<li class="empty-line">${escapeHtml(t('detail.empty'))}</li>`);
    setHtml($('#checks-done'), list(checks.filter(check => check.verified)));
    setHtml($('#checks-open'), list(checks.filter(check => !check.verified)));
  }
  const hasImage = n => (state.ticket.images ?? []).some(image => image.n === Number(n));
  const figLink = n => (hasImage(n)
    ? `<button class="fig-link" type="button" data-fig="${Number(n)}">${ICON_IMAGE}${escapeHtml(t('word.imageRef', { n: Number(n) }))}</button>`
    : escapeHtml(t('word.imageRef', { n })));
  /* 글 속 "그림 N" 을 그 그림을 여는 단추로 바꿈(있는 그림만). 이미 이스케이프한 글에 씀. 낱말은 보드 언어의 것(word.imageRef: 그림 N · Image N) */
  const figureRef = () => {
    const [before, after] = tSplit('word.imageRef', 'n').map(part => escapeHtml(part).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return new RegExp(`${before}(\\d+)${after}`, 'g');
  };
  const linkFigures = html => html.replace(figureRef(), (text, n) => (hasImage(n) ? figLink(n) : text));

  /* 그림(task): 작은 그림들. 끌어 놓기 자리는 그 아래 한 줄로 고정 */
  function renderFigures() {
    $('#figures').hidden = !isTask();
    if (!isTask()) return;
    const images = state.ticket.images ?? [];
    $('#fig-count').textContent = images.length;
    setHtml($('#thumbs'), images.map(image => `
      <li><button class="thumb" type="button" data-fig="${escapeHtml(image.n)}" aria-label="${escapeHtml(t('detail.figure.open', { n: image.n, name: image.name }))}">
        <span class="thumb-art"><img src="${escapeHtml(image.url)}" alt="" loading="lazy"></span>
        <span class="thumb-cap"><b>${escapeHtml(t('word.imageRef', { n: image.n }))}</b>${escapeHtml(image.name)}</span>
      </button></li>`).join(''));
  }

  /* 개요: 무엇을 · 왜 · 어디까지 */
  const OVERVIEW = [['detail.overview.what', 'what'], ['detail.overview.why', 'why'], ['detail.overview.scope', 'scope']];
  function renderOverview() {
    const ticket = state.ticket;
    const overview = ticket.overview ?? {};
    const rows = OVERVIEW.map(([label, field]) => [label, overview[field]]).filter(([, text]) => text);
    $('#overview-box').hidden = false;
    $('#overview-by').textContent = ticket.createdBy ? `${person(ticket.createdBy).name} · ${shortDate(ticket.createdAt)}` : '';
    setHtml($('#overview'), rows.length
      ? rows.map(([label, text]) => `<dt>${escapeHtml(t(label))}</dt><dd>${escapeHtml(text)}</dd>`).join('')
      : `<dd class="soft">${escapeHtml(t('detail.empty'))}</dd>`);
  }

  /* ── 정하실 것 고르기 · 단계 체크 ── */

  $('#options').addEventListener('click', async event => {
    const button = event.target.closest('[data-pick]');
    if (!button) return;
    const decision = state.ticket.decision;
    if (button.dataset.pick === decision.picked) { state.choosing = false; page.render(); return; }
    try {
      const picked = await api.pickDecision(id, button.dataset.pick);
      state.ticket.decision = { ...decision, ...picked, picked: picked?.picked ?? button.dataset.pick };
      state.choosing = false;
      page.render();
      $('#redo').focus({ preventScroll: true });
    } catch (error) {
      showError(error);
    }
    page.scheduleLoad();
  });
  $('#redo').addEventListener('click', () => {
    state.choosing = true;
    page.render();
    $('#options .option[aria-pressed="true"]')?.focus({ preventScroll: true });
  });

  /* 단계 체크: 누르면 끝남 ↔ 다시 엶. 배열은 통째로 보냄(PATCH {steps}). 실패하면 되돌림 */
  $('#steps').addEventListener('click', async event => {
    const check = event.target.closest('.step-check');
    if (!check || check.disabled) return;
    const i = Number(check.dataset.step);
    const before = state.ticket.steps;
    const steps = before.map((step, j) => {
      if (j !== i) return step;
      const { doneAt, ...rest } = step;
      return step.done ? { ...rest, done: false } : { ...rest, done: true, doneAt: localDate() };
    });
    state.ticket.steps = steps;
    state.ticket.stepsDone = steps.filter(step => step.done).length;
    page.render();
    $(`[data-step="${i}"]`)?.focus({ preventScroll: true });
    try {
      const result = await api.patchTicket(id, { steps });
      if (result?.ticket) Object.assign(state.ticket, result.ticket);
    } catch (error) {
      state.ticket.steps = before;
      state.ticket.stepsDone = before.filter(step => step.done).length;
      showError(error);
    }
    page.render();
  });

  /* ── 그림: 크게 보기 · 붙이기 ── */

  const viewer = $('#viewer');
  let viewing = 0;
  function openViewer(n) {
    const images = state.ticket.images ?? [];
    const index = images.findIndex(image => image.n === n);
    if (index < 0) return;
    viewing = index;
    renderViewer();
    if (!viewer.open) viewer.showModal();
  }
  function renderViewer() {
    const images = state.ticket.images ?? [];
    const image = images[viewing];
    $('#viewer-num').textContent = t('word.imageRef', { n: image.n });
    $('#viewer-title').textContent = image.name;
    $('#viewer-stage').innerHTML = `<img src="${escapeHtml(image.url)}" alt="${escapeHtml(image.name)}">`;
    $('#viewer-by').innerHTML = image.by ? `${avatar(image.by, '', true)}${escapeHtml(t('detail.viewer.by', { name: person(image.by).name, time: timeLabel(image.at) }))}` : '';
    $('#viewer-pos').textContent = `${viewing + 1} / ${images.length}`;
  }
  function stepViewer(delta) {
    const count = state.ticket.images?.length ?? 0;
    if (!count) return;
    viewing = (viewing + delta + count) % count;
    renderViewer();
  }
  $('#viewer-close').addEventListener('click', () => viewer.close());
  $('#viewer-prev').addEventListener('click', () => stepViewer(-1));
  $('#viewer-next').addEventListener('click', () => stepViewer(1));
  viewer.addEventListener('click', event => { if (event.target === viewer) viewer.close(); });
  viewer.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') stepViewer(-1);
    if (event.key === 'ArrowRight') stepViewer(1);
  });
  // 작은 그림 · "그림 N" 단추(확인한 것 · 댓글 · 기록 어디서든): 그 그림을 엶
  document.addEventListener('click', event => {
    const fig = event.target.closest('[data-fig]');
    if (fig) openViewer(Number(fig.dataset.fig));
  });

  /* 그림 붙이기: 끌어 놓기 · 붙여 넣기 · 파일 고르기(task 만). 바이트 그대로 보내고, 이름은 파일 이름, 붙여 넣은 것은 "붙인 그림".
     서버가 WebP 로 바꾸며 한도에 맞춰 줄였으면(scale) 그렇다고, 못 붙였으면 서버가 준 까닭을 그림 칸 아래에 한 줄씩 남김 */
  async function addImages(files) {
    if (!state.ticket || !isTask()) return;
    const results = [];
    const notes = $('#drop-notes');
    notes.innerHTML = '';
    // "붙이는 중" 은 오래 걸릴 때만(큰 PNG 를 줄이는 중): 금방 끝나면 줄이 나왔다 사라지며 깜빡이지 않게
    const busy = setTimeout(() => { notes.innerHTML = `<p>${escapeHtml(t('detail.figure.adding'))}</p>`; }, 300);
    // 파일 고르기 칸의 목록은 칸을 비우면 같이 비므로 먼저 옮겨 둠
    for (const file of [...files]) {
      const base = file.name.replace(/\.[^.]+$/, '');
      if (!file.type.startsWith('image/')) {
        results.push({ name: file.name, why: t('detail.figure.notImage') });
        continue;
      }
      try {
        results.push({ image: await api.addImage(id, file, !base || base === 'image' ? t('detail.figure.pasted') : base) });
      } catch (error) {
        results.push({ name: file.name, why: error.message });
      }
    }
    // 새 그림이 읽힌 뒤에 그려야 "그림 N" 이 그 그림을 여는 단추가 됨
    if (results.some(result => result.image)) await page.load();
    clearTimeout(busy);
    notes.innerHTML = results.map(noteHtml).join('');
  }
  /* 붙인 결과 한 줄: 못 붙였으면 까닭, 줄였으면 얼마나. 그대로 붙인 것은 작은 그림이 보이므로 줄을 안 둠.
     "그림 N 붙임"의 그림 N 은 단추라 문장을 그 자리에서 갈라 끼움(tSplit) */
  const noteHtml = ({ name, why, image }) => {
    if (!image) return `<p><b>${escapeHtml(t('detail.figure.failed', { name }))}</b> · ${escapeHtml(why)}</p>`;
    if (!(image.scale < 1)) return '';
    const [before, after] = tSplit('detail.figure.added', 'figure');
    return `<p><b>${escapeHtml(before)}${figLink(image.n)}${escapeHtml(after)}</b> · ${escapeHtml(t('detail.figure.scaled', { n: 1 / image.scale }))}</p>`;
  };
  const hasFiles = event => [...(event.dataTransfer?.types ?? [])].includes('Files');
  window.addEventListener('dragover', event => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    $('#drop').classList.add('is-over');
  });
  window.addEventListener('dragleave', event => { if (!event.relatedTarget) $('#drop').classList.remove('is-over'); });
  window.addEventListener('drop', event => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    $('#drop').classList.remove('is-over');
    addImages(event.dataTransfer.files);
  });
  document.addEventListener('paste', event => {
    const files = [...(event.clipboardData?.files ?? [])];
    if (!files.some(file => file.type.startsWith('image/'))) return;
    event.preventDefault();
    addImages(files);
  });
  $('#drop').addEventListener('click', () => $('#file-input').click());
  $('#file-input').addEventListener('change', event => {
    addImages(event.target.files);
    event.target.value = '';
  });
  // 붙여 넣는 글쇠: 맥이 아니면 Ctrl+V 글로(열쇠를 바꿔 두면 언어가 바뀌어도 맞는 글)
  if (!/Mac|iPhone|iPad/.test(navigator.platform)) {
    $('#drop-text').dataset.t = 'detail.drop.other';
    applyText($('#drop-text'));
  }

  return {
    render() { renderDecide(); renderSteps(); renderChecks(); renderFigures(); renderOverview(); },
    linkFigures,
  };
}
