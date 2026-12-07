/* openticket 보드 설정 쪽(settings.html, 맨 위 막대의 톱니 단추로 옴). 구역 일곱: 언어 · 역할 · 칸과 끝난 일 · 스프린트 · 먼저 묻기 · 알리기와 점검 · 이 컴퓨터의 설정.
   역할 구역: 살아 있는 AI 역할이 하나면 'AI 하나'의 모습(이름 바꾸기 · 역할 더하기만), 둘 이상이면 역할마다 이름 바꾸기 · 어떻게 받나 · 빼기와 '더 알아보기'.
   역할마다 이름 아래 흐린 한 줄(역할 정의 · 하는 일)과 [고치기](칸 둘). 더하기 폼에도 같은 칸 둘.
   더하면 폼 자리에 다음 걸음 상자(대신 받기 먼저, 새 대화의 한 줄 다음). 빼기는 확인 창(넘어갈 카드 · 물음, 넘겨받을 역할).
   역할 바꾸기는 서버의 POST /api/people(사람 me 로), 되면 답의 참여자로 바로 그리고 실시간 줄의 설정 바뀜으로 다시 읽음.
   설정 바꾸기는 PATCH /api/config: 고르는 것(언어 · 동그라미 · 켜고 끄기 · 고르는 상자)은 고르면 바로, 적는 것(칸 · 단계 이름 · 스프린트)은 펼친 판의 [저장].
   카드가 옮겨 가거나 기다리던 일이 끝나는 바꿈(칸 빼기, 스프린트 빼기, 사람이 승인 → 자동, 한도 줄이기)은 서버에 먼저 물어(dryRun) 확인 창.
   스프린트 구역: 스프린트마다 이름 · 기간 한 줄과 판을 여는 단추(없으면 한 줄 안내와 '스프린트 더하기'). 다른 화면의 고르는 창 아래 링크(#sprints)로 오면 이 구역으로.
   설정 묶음마다 사람이 아닌 참여자(AI 역할)가 마지막으로 바꿨으면 그 옆에 누가 · 언제 바꿨는지 한 줄.
   GET /api/config 가 없는 옛 서버면 새 구역은 보기만. 서버와 이어지지 않거나 읽기만 되는 보드면 바꾸는 것을 다 막고 한 줄.
   미리 검사 · 셈 · 까닭의 글은 roles.js(역할) · config.js(설정), 화면 글은 언어 묶음(settings.*) */
import * as api from './api.js';
import { mountTopbar } from './topbar.js';
import { personOf, boardCards, seatOf, seatText, listenLine, placeOf, folderText, countOf, ownEntry, shownName, sprintsOf, sprintSpan, sprintWhen, localDate } from './model.js';
import {
  layerOf, idProblem, nameCheck, addProblem, nameLength, revivedRole, sameInitialOf, hostChoices, suggestHost,
  removeProblem, handoverOf, removeWhat, problemText, refusalText, fieldValue, harnessName, harnessProblem, aboutProblem, NAME_MAX,
} from './roles.js';
import {
  ASKS, askOn, askBody, NUMBERS, numberBody, numberChoices, settingsOf, mergeAnswer, nameOf, LEVEL_SEP, modeText, kindText,
  draftOf, addColumn, removeColumn, restoreColumn, moveColumn, setColumn, isNew, columnsBody, columnIssues, removeState, addKinds, canAdd, columnsReady,
  levelIssues, levelsBody, columnsConfirm, columnsDone, approveConfirm, approveDoneText, approveHelp, heldNote, sizeConfirm, langDone, configRefusal,
  localRows, blockedText, confirmWrite, sendBase, foldChanges, lastChanges, changedByText,
  plainSprints, sprintDraftOf, addSprint, removeSprint, restoreSprint, setSprint, sprintIssues, sprintIssueText, sprintField, sprintsBody, sprintsReady,
  sprintsConfirm, sprintsDone, sprintRefusal,
} from './config.js';
import { escapeHtml, ICON, showError, setHtml, copyLineHtml, safely, reduceMotion } from './ui.js';
import { bootLang, setBoardLang, t, currentLang, LANGS } from './i18n.js';

/* 줄의 단추 이름(층 1 은 이름 바꾸기만, 층 2 는 어떻게 받나 · 빼기도), 더 알아보기의 네 줄 [이름, 글] */
const ACTION_TEXT = { rename: 'settings.rename', how: 'settings.how' };
const MORE_LINES = [
  ['settings.more.one.label', 'settings.more.one'],
  ['settings.more.split.label', 'settings.more.split'],
  ['settings.more.each.label', 'settings.more.each'],
  ['settings.more.send.label', 'settings.more.send'],
];
/* 새 구역의 글: 끝난 일의 확인 방식의 차례, 먼저 묻기 넷 · 숫자 셋의 [이름, 풀이] */
const MODES = ['ask', 'notify', 'off'];
const ASK_TEXT = {
  cascadeDates: ['settings.ask.cascadeDates', 'settings.ask.cascadeDatesHelp'],
  shrinkOutside: ['settings.ask.shrinkOutside', 'settings.ask.shrinkOutsideHelp'],
  rejectReason: ['settings.ask.rejectReason', 'settings.ask.rejectReasonHelp'],
  evidenceForReview: ['settings.ask.evidenceForReview', 'settings.ask.evidenceForReviewHelp'],
};
const NUMBER_TEXT = {
  debounceMs: ['settings.wake.debounce', 'settings.wake.debounceHelp'],
  everyEdits: ['settings.wake.every', 'settings.wake.everyHelp'],
  maxBytes: ['settings.wake.maxBytes', 'settings.wake.maxBytesHelp'],
};

const root = document.getElementById('settings');
const rows = new Map();  // 역할 번호 → 줄 노드(다시 그려도 펼친 판 · 적던 글 · 초점이 남게)
let el = null;           // 틀의 자리들(처음 읽은 뒤 한 번 만듦)
let uid = 0;             // 판 안의 칸 id(역할 번호는 손으로 적은 꼴일 수 있어 id 에 안 씀)

/* 화면 상태: 서버가 준 보드 한 판(data) · 설정(config) + 이 쪽에서만 쓰는 것 */
const state = {
  data: null,      // GET /api/board 의 data
  config: null,    // GET /api/config 의 data(옛 서버면 null: 보드 답의 설정 칸으로 그림)
  oldServer: false, // GET /api/config 가 없는 서버(새 구역은 보기만)
  live: true,      // 실시간 줄이 이어져 있나(끊기면 바꾸는 단추를 막음)
  busy: false,     // 서버에 보내는 중(설정 바꾸기는 미리 묻기 · 확인 창 · 쓰기를 한 덩이로)
  panel: null,     // 펼친 줄 아래 판 {id, kind: 'rename' | 'how' | 'blocked'}
  adding: false,   // 역할 더하기 폼을 폈나
  added: null,     // 다음 걸음 상자: 방금 더한 {id}
  more: false,     // 더 알아보기를 폈나
  editor: null,    // 펼친 설정 판 'columns' | 'levels' | 'sprints'(역할의 판과 함께 쪽 전체에서 하나)
  draft: null,     // 판에 적는 중인 것: 칸 줄들(config.js 의 draftOf) · 단계 이름들 · 스프린트 줄들(sprintDraftOf)
  draftBase: null, // 판을 연 때의 칸 · 단계 · 스프린트(그사이 다른 곳이 바꿨는지 견줌)
  draftRead: null, // 판을 연 때 읽은 값 {statuses} · {levels} · {sprints}: 판의 쓰기 · 미리 묻기에 base 로 실음
  sprintRefused: null, // 서버가 스프린트 판의 줄 하나를 짚어 거절한 것 {key, field, text}(그 줄 아래 한 줄, 판에 적으면 거둠)
  changes: {},     // 기록에서 모은 묶음마다의 마지막 설정 바꿈(config.js 의 foldChanges). lastChange 를 주는 서버면 안 씀
  eventSeq: 0,     // 기록을 여기까지 읽음(다음에는 그 뒤만)
};

/* 보드 데이터 읽기 도우미 */
const person = id => personOf(id, state.data?.people);
const aiRoles = () => (state.data?.people ?? []).filter(p => p.kind === 'ai' && !p.handover);
const roleById = id => aiRoles().find(p => p.id === id) ?? null;
const names = ids => ids.map(id => person(id).name);
const hostedNames = id => names(hostChoices({ role: id, people: state.data.people }).hosted);
/* 바꾸기를 막을 때(쪽의 모든 구역이 같음): 끊김 · 보내는 중 · 읽기만 되는 보드(설정 파일의 판이 이 서버보다 새 판이라 쓰기가 spec_too_new 로 거절됨.
   api.js 의 isReadOnly 와 같은 셈) */
const readOnly = () => Number(state.config?.spec) > Number(state.data?.spec);
const locked = () => !state.live || state.busy || readOnly();
/* 설정 쪽이 그리는 설정(옛 서버면 보드 답의 설정 칸), 새 구역의 바꾸기를 막을 때(위에 더해 옛 서버) */
const settings = () => settingsOf(state.data, state.config);
const fixed = () => locked() || state.oldServer;
const approveMode = () => settings().notices?.approveDone ?? 'ask';
/* 스프린트: 설정의 목록(스프린트를 모르는 서버면 null: 구역을 숨김) */
const sprintSource = () => (Array.isArray(state.config?.sprints) ? state.config.sprints : null);
/* 이 컴퓨터의 포트: 화면 자기 주소의 것(서버는 포트를 화면으로 내보내지 않음) */
const port = () => location.port || (location.protocol === 'https:' ? '443' : '80');

/* ── 그리기 ───────────────────────────────────────────── */

/* 틀: 쪽 머리(제목 · 한 줄 · 끊김 줄 · 옛 서버 줄 · 읽기만 되는 보드 줄), 언어, 역할 구역(머리 글 · 줄 목록 · 끝난 일 한 줄 · 다음 걸음 · 더하기 · 더 알아보기),
   칸과 끝난 일(칸 · 티켓 단계 줄과 그 아래 판, 동그라미 셋), 스프린트(머리 글 · 스프린트 줄 · 판을 여는 단추 · 판, 다른 화면의 링크가 찾는 id),
   먼저 묻기(체크 넷), 알리기와 점검(고르는 상자 셋), 이 컴퓨터의 설정(보기만).
   구역마다 맨 아래 끝난 한 줄(data-done: 쪽 전체에서 하나만). 고정 글은 여기서, 값은 render 가 씀.
   언어가 바뀌면 다시 세움(줄 노드는 그대로 다시 꽂힘, 펼친 더하기 폼 · 설정 판은 새로 만듦) */
function build() {
  const id = `f${++uid}`;
  root.innerHTML = `
    <header class="settings-head">
      <h2 class="settings-title">${escapeHtml(t('settings.title'))}</h2>
      <p class="settings-lead">${escapeHtml(t('settings.lead'))}</p>
      <p class="settings-offline" role="status" hidden>${escapeHtml(t('settings.offline'))}</p>
      <p class="settings-offline settings-old" role="status" hidden>${escapeHtml(t('settings.oldServer'))}</p>
      <p class="settings-offline settings-read-only" role="status" hidden>${escapeHtml(t('settings.readOnly'))}</p>
    </header>
    <section class="settings-box lang-box" aria-labelledby="lang-title">
      <div><h3 class="box-title" id="lang-title">${escapeHtml(t('settings.lang.title'))}</h3>
        <div class="box-lead"><p>${escapeHtml(t('settings.lang.lead'))}</p></div><p class="set-by" data-by="lang"></p></div>
      <select class="field-input set-select" id="lang-select" data-set="lang" aria-label="${escapeHtml(t('settings.lang.label'))}">
        ${Object.entries(LANGS).map(([code, name]) => `<option value="${escapeHtml(code)}">${escapeHtml(name)}</option>`).join('')}</select>
      <p class="box-done" data-done="lang" role="status"></p>
    </section>
    <section class="settings-box" data-box="roles" aria-labelledby="roles-title">
      <h3 class="box-title" id="roles-title">${escapeHtml(t('settings.roles'))}</h3>
      <div class="box-lead"></div>
      <ul class="role-list"></ul>
      <p class="role-done" data-done="roles" role="status"></p>
      <div class="role-next" role="group" aria-labelledby="next-title" hidden></div>
      <div class="role-add"></div>
      <div class="role-more" hidden>
        <button class="fold-btn" type="button" data-act="more" aria-expanded="${state.more}" aria-controls="more-list">${ICON.chevron}${escapeHtml(t('settings.more'))}</button>
        <ul class="more-list" id="more-list"${state.more ? '' : ' hidden'}>${MORE_LINES.map(([label, text]) => `<li><b>${escapeHtml(t(label))}:</b> ${escapeHtml(t(text))}</li>`).join('')}</ul>
      </div>
    </section>
    <section class="settings-box" aria-labelledby="columns-title">
      <h3 class="box-title" id="columns-title">${escapeHtml(t('settings.columns'))}</h3>
      <ul class="set-list">
        <li class="set-row">
          <div><p class="set-name">${escapeHtml(t('settings.columns.name'))}</p><p class="set-value" data-value="columns"></p><p class="set-by" data-by="statuses"></p></div>
          <button class="chip" type="button" data-cfg="columns" aria-expanded="false" aria-controls="${id}-columns">${escapeHtml(t('settings.columns.edit'))}</button>
          <div class="set-panel" id="${id}-columns" data-panel="columns" hidden></div>
        </li>
        <li class="set-row">
          <div><p class="set-name">${escapeHtml(t('settings.levels.name'))}</p><p class="set-value" data-value="levels"></p><p class="set-by" data-by="levels"></p></div>
          <button class="chip" type="button" data-cfg="levels" aria-expanded="false" aria-controls="${id}-levels">${escapeHtml(t('settings.levels.edit'))}</button>
          <div class="set-panel" id="${id}-levels" data-panel="levels" hidden></div>
        </li>
        <li class="set-row is-stack">
          <fieldset class="mode-list"><legend class="set-name">${escapeHtml(t('settings.approve'))}</legend><p class="set-by" data-by="approveDone"></p>
            ${MODES.map(mode => `<label class="aim-option mode-option"><input type="radio" name="${id}-mode" value="${mode}" data-set="approve">`
              + `<span class="mode-name">${escapeHtml(modeText(mode))}</span><span class="mode-help"></span></label>`).join('')}
          </fieldset>
          <p class="mode-note"></p>
        </li>
      </ul>
      <p class="box-done" data-done="columns" role="status"></p>
    </section>
    <section class="settings-box sprint-box" id="sprints" aria-labelledby="sprints-title" hidden>
      <h3 class="box-title" id="sprints-title">${escapeHtml(t('settings.sprints.title'))}</h3>
      <div class="box-lead"><p data-sprints="lead"></p></div><p class="set-by" data-by="sprints"></p>
      <ul class="set-list sprint-items" hidden></ul>
      <div class="sprint-foot"><button class="act" type="button" data-cfg="sprints" aria-expanded="false" aria-controls="${id}-sprints"></button></div>
      <div class="set-panel" id="${id}-sprints" data-panel="sprints" hidden></div>
      <p class="box-done" data-done="sprints" role="status"></p>
    </section>
    <section class="settings-box" aria-labelledby="ask-title">
      <h3 class="box-title" id="ask-title">${escapeHtml(t('settings.ask.title'))}</h3>
      <div class="box-lead"><p>${escapeHtml(t('settings.ask.lead'))}</p></div><p class="set-by" data-by="asks"></p>
      <div class="set-list">${ASKS.map(kind => `<label class="check-row"><input type="checkbox" value="${kind}" data-set="ask" aria-labelledby="${id}-${kind}" aria-describedby="${id}-${kind}-help">`
        + `<span class="set-name" id="${id}-${kind}">${escapeHtml(t(ASK_TEXT[kind][0]))}</span><span class="set-help" id="${id}-${kind}-help">${escapeHtml(t(ASK_TEXT[kind][1]))}</span></label>`).join('')}</div>
      <p class="box-done" data-done="ask" role="status"></p>
    </section>
    <section class="settings-box" aria-labelledby="wake-title">
      <h3 class="box-title" id="wake-title">${escapeHtml(t('settings.wake.title'))}</h3><p class="set-by" data-by="numbers"></p>
      <ul class="set-list">${Object.keys(NUMBERS).map(field => `<li class="set-row">
        <div><p class="set-name" id="${id}-${field}">${escapeHtml(t(NUMBER_TEXT[field][0]))}</p><p class="set-help" id="${id}-${field}-help">${escapeHtml(t(NUMBER_TEXT[field][1]))}</p></div>
        <select class="field-input set-select" data-set="number" data-number="${field}" aria-labelledby="${id}-${field}" aria-describedby="${id}-${field}-help" hidden></select></li>`).join('')}</ul>
      <p class="box-done" data-done="wake" role="status"></p>
    </section>
    <section class="settings-box" aria-labelledby="local-title">
      <div class="box-head"><h3 class="box-title" id="local-title">${escapeHtml(t('settings.local.title'))}</h3><span class="box-tag">${escapeHtml(t('settings.local.tag'))}</span></div>
      <div class="box-lead"><p>${escapeHtml(t('settings.local.lead'))}</p></div>
      <dl class="facts"></dl>
      <p class="local-note" data-local="how"></p>
      <p class="local-note">${escapeHtml(t('settings.local.allow'))}</p>
    </section>`;
  const $ = selector => root.querySelector(selector);
  el = {
    lang: currentLang(), offline: $('.settings-offline'), old: $('.settings-old'), readOnly: $('.settings-read-only'),
    lead: $('[data-box="roles"] .box-lead'), list: $('.role-list'), next: $('.role-next'), add: $('.role-add'), more: $('.role-more'),
    langSelect: $('#lang-select'), columns: $('[data-value="columns"]'), levels: $('[data-value="levels"]'),
    sprints: $('#sprints'), sprintLead: $('[data-sprints="lead"]'), sprintItems: $('.sprint-items'), sprintFoot: $('.sprint-foot'),
    chips: { columns: $('[data-cfg="columns"]'), levels: $('[data-cfg="levels"]'), sprints: $('[data-cfg="sprints"]') },
    panels: { columns: $('[data-panel="columns"]'), levels: $('[data-panel="levels"]'), sprints: $('[data-panel="sprints"]') },
    modes: [...root.querySelectorAll('[data-set="approve"]')], modeNote: $('.mode-note'), asks: [...root.querySelectorAll('[data-set="ask"]')],
    numbers: [...root.querySelectorAll('[data-set="number"]')], facts: $('.facts'), how: $('[data-local="how"]'), by: [...root.querySelectorAll('[data-by]')],
  };
}

/* 쪽은 조각마다 그림: 보드의 값 하나로 한 조각이 던져도 다른 조각은 그려지게 */
function render() {
  if (!state.data) return;
  if (el?.lang !== currentLang()) build();
  const layer = layerOf(state.data.people);
  el.offline.hidden = state.live;
  el.old.hidden = !state.oldServer;
  el.readOnly.hidden = !readOnly();
  for (const draw of [renderLang, () => renderRoles(layer), renderNext, renderAdd, renderColumns, renderSprints, renderEditors, renderAsk, renderWake, renderChangedBy, renderLocal, () => topbar.render()]) safely(draw);
  el.more.hidden = layer === 1;
}

/* 역할 구역: 층에 따른 머리 글(AI 하나 / 이름표 풀이), 살아 있는 AI 역할마다 한 줄(설정 차례). 줄은 번호로 찾아 다시 씀.
   펼친 판의 역할이 없어졌으면(다른 곳에서 뺌) 판을 닫음 */
function renderRoles(layer) {
  setHtml(el.lead, (layer === 1 ? ['settings.oneAi', 'settings.oneAi.split'] : ['settings.manyAi']).map(line => `<p>${escapeHtml(t(line))}</p>`).join(''));
  const roles = aiRoles();
  if (state.panel && !roles.some(role => role.id === state.panel.id)) state.panel = null;
  for (const id of rows.keys()) if (!roles.some(role => role.id === id)) rows.delete(id);
  const want = roles.map(role => rowOf(role.id));
  const have = [...el.list.children];
  if (want.length !== have.length || want.some((row, i) => row !== have[i])) el.list.replaceChildren(...want);
  for (const role of roles) renderRow(role, layer);
}

function rowOf(id) {
  if (!rows.has(id)) {
    const row = document.createElement('li');
    row.className = 'role';
    row.dataset.id = id;
    row.panelId = `f${++uid}`;
    row.innerHTML = `<div class="role-line"><div class="role-main"><p class="role-info"></p>`
      + `<p class="role-def"><span class="role-def-text"></span><button class="link-btn" type="button" data-act="define" aria-expanded="false" aria-controls="${row.panelId}"></button></p></div>`
      + `<div class="role-actions"></div></div><div class="role-panel" id="${row.panelId}" hidden></div>`;
    rows.set(id, row);
  }
  return rows.get(id);
}

/* 한 줄: 색 점 · 이름 · 번호 · 대화 자리(담당별 구역 머리와 같은 글, 쌓인 글은 뒤에), 이름 아래 흐린 한 줄(역할 정의 · 하는 일과 [고치기]).
   단추는 층 1 이면 이름 바꾸기만, 층 2 면 어떻게 받나 · 빼기도. 두 칸의 값은 남이 건넨 보드의 글일 수 있어 글로만 넣음 */
function renderRow(role, layer) {
  const row = rows.get(role.id);
  const p = person(role.id);
  const seat = seatOf({ role: role.id, people: state.data.people, listeners: state.data.listeners ?? [], waiting: state.data.waiting });
  row.style.setProperty('--who', p.color);
  setHtml(row.querySelector('.role-info'), `<i></i><b class="role-name">${escapeHtml(p.name)}</b> `
    + `<span class="role-meta">· ${escapeHtml(role.id)} · ${escapeHtml(seatText(seat, person))}${seat.waiting ? ` · ${escapeHtml(t('count.queued', { n: seat.waiting }))}` : ''}</span>`);
  const def = [role.harness && t('settings.harness.line', { name: role.harness }), role.about].filter(Boolean);
  row.querySelector('.role-def-text').textContent = def.length ? `${def.join(t('word.sep'))} ` : '';
  row.querySelector('[data-act="define"]').textContent = t(def.length ? 'settings.define' : 'settings.define.empty');
  setHtml(row.querySelector('.role-actions'), (layer === 1 ? ['rename'] : ['rename', 'how', 'remove']).map(act => (act === 'remove'
    ? `<button class="chip" type="button" data-act="remove">${escapeHtml(t('settings.remove'))}</button>`
    : `<button class="chip" type="button" data-act="${act}" aria-expanded="false" aria-controls="${row.panelId}">${escapeHtml(t(ACTION_TEXT[act]))}</button>`)).join(''));
  for (const button of row.querySelectorAll('.role-line button')) {
    button.disabled = locked();
    if (button.hasAttribute('aria-expanded')) button.setAttribute('aria-expanded', String(state.panel?.id === role.id && state.panel.kind === button.dataset.act));
  }
  renderPanel(row, role);
}

/* 줄 아래 판: 판이 바뀔 때만 새로 만들고(적던 글 · 고른 것 유지), 그 밖에는 검사 · 대화 자리만 다시 셈.
   어떻게 받나 · 못 빼는 까닭은 고를 것 · 대신 받는 역할 · 지금 맡긴 데가 바뀌면 다시 만듦 */
function renderPanel(row, role) {
  const panel = row.querySelector('.role-panel');
  const kind = state.panel?.id === role.id ? state.panel.kind : '';
  const { choices, hosted } = hostChoices({ role: role.id, people: state.data.people });
  const key = kind && `${currentLang()}|${['rename', 'define'].includes(kind) ? kind : `${kind}|${choices}|${hosted}|${role.host ?? ''}`}`;
  if (panel.dataset.key !== key) {
    panel.dataset.key = key;
    panel.innerHTML = kind ? PANELS[kind](role) : '';
    panel.hidden = !kind;
  }
  if (kind === 'rename') checkRename(panel.querySelector('form'), role);
  if (kind === 'define') checkDefine(panel.querySelector('form'), role);
  if (kind === 'how') checkHow(panel.querySelector('form'), role);
}

/* 폼 아래 단추 둘(보내기 · 그만두기)과 서버의 거절 줄. submit 은 보내기 단추 글의 열쇠 */
const actionsHtml = submit => `<div class="form-actions"><button class="act is-primary" type="submit">${escapeHtml(t(submit))}</button>`
  + `<button class="act" type="button" data-act="close">${escapeHtml(t('settings.cancel'))}</button></div><p class="form-error" role="alert" hidden></p>`;
/* 칸 하나: 이름표 · 입력 칸 · 칸 아래 한 줄(까닭이나 안내, 검사가 채움). label · placeholder 는 열쇠, 값은 서버가 준 글일 수 있어 이스케이프 */
const fieldHtml = (field, label, placeholder, value = '') => {
  const id = `f${++uid}`;
  return `<div class="field"><label class="field-label" for="${id}">${escapeHtml(t(label))}</label>
    <input class="field-input" id="${id}" data-field="${field}" value="${escapeHtml(value)}" placeholder="${escapeHtml(t(placeholder))}" autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="${id}-line">
    <p class="field-line" id="${id}-line"></p></div>`;
};
/* 역할 정의 · 하는 일 칸 둘(더하기 폼 · 고치기 판이 같이 씀) */
const defFieldsHtml = (role = {}) => fieldHtml('harness', 'settings.harness', 'settings.harness.placeholder', role.harness ?? '')
  + fieldHtml('about', 'settings.about', 'settings.about.placeholder', role.about ?? '');
/* 새 대화로 듣게 하기: 폴더(folderText) · Claude Code · 넣을 한 줄과 복사. 번호 · 이름이 받는 꼴이 아니면(listenLine) 없음 */
const newTalkHtml = (name, id) => {
  const line = listenLine(name, id);
  return line ? `<p><b>${escapeHtml(t('settings.newTalk.label'))}</b> ${escapeHtml(folderText(state.data, ['settings.newTalk', 'settings.newTalk.folder']))}</p>${copyLineHtml(line)}` : '';
};

const PANELS = {
  /* 이름 바꾸기: 새 이름 칸, 아래에 글자 수(넘으면 까닭) */
  rename(role) {
    const id = `f${++uid}`;
    return `<form class="role-form" data-form="rename" novalidate>
      <div class="field"><label class="field-label" for="${id}">${escapeHtml(t('settings.newName'))}</label>
        <input class="field-input" id="${id}" data-field="name" value="${escapeHtml(person(role.id).name)}" autocomplete="off" spellcheck="false" aria-describedby="${id}-line">
        <p class="field-line" id="${id}-line"></p></div>
      ${actionsHtml('settings.save')}</form>`;
  },
  /* 어떻게 받나: 대신 받을 수 있는 역할(층 차례: 대신 받기 먼저, 자기 대화 다음)과 그 대화 상태. 자기 대화를 고르면 새 대화의 한 줄.
     다른 역할을 대신 받고 있는 역할은 맡길 수 없다는 글과 자기 대화만 */
  how(role) {
    const name = person(role.id).name;
    const { choices, hosted } = hostChoices({ role: role.id, people: state.data.people });
    const group = `f${++uid}`;
    const now = role.host ?? '';
    const option = (value, label) => `<label class="aim-option how-option"><input type="radio" name="${group}" value="${escapeHtml(value)}"${value === now ? ' checked' : ''}>`
      + `<span>${escapeHtml(label)}${value ? ` <span class="how-seat" data-role="${escapeHtml(value)}"></span>` : ''}</span></label>`;
    const options = choices.map(host => option(host, t('settings.host.button', { name: person(host).name }))).join('') + option('', t('settings.how.self', { name }));
    const talk = newTalkHtml(name, role.id);
    return `<form class="role-form" data-form="how" novalidate>
      <fieldset class="how-set"><legend class="field-label">${escapeHtml(t('settings.how.ask', { name }))}</legend>
        ${hosted.length ? `<p class="field-line is-error">${escapeHtml(problemText('hosting', { name, hosted: names(hosted), action: 'host' }))}</p>` : ''}
        ${options}</fieldset>
      ${talk ? `<div class="how-self" hidden>${talk}</div>` : ''}
      ${actionsHtml('settings.save')}</form>`;
  },
  /* 역할 정의 · 하는 일 고치기: 칸 둘(지금 값을 넣어 둠). 비우고 저장하면 그 칸을 지움 */
  define(role) {
    return `<form class="role-form" data-form="define" novalidate>${defFieldsHtml(role)}${actionsHtml('settings.save')}</form>`;
  },
  /* 못 빼는 까닭: 다른 역할을 대신 받고 있음 */
  blocked(role) {
    return `<p class="field-line is-error">${escapeHtml(problemText('hosting', { name: person(role.id).name, hosted: hostedNames(role.id), action: 'remove' }))}</p>`;
  },
};

/* 칸 아래 한 줄: 까닭(진하게, 칸 테두리도 진하게)이 있으면 그것, 없으면 안내(흐리게) */
function showLine(input, problem, note) {
  const line = document.getElementById(input.getAttribute('aria-describedby'));
  line.textContent = problem || note;
  line.classList.toggle('is-error', Boolean(problem));
  input.setAttribute('aria-invalid', String(Boolean(problem)));
}
/* 서버가 거절한 까닭: 폼 아래 한 줄 */
function showRefusal(form, text) {
  const line = form.querySelector('.form-error');
  line.textContent = text;
  line.hidden = !text;
}
/* 끝난 한 줄(구역 맨 아래): 이름을 바꿨어요, 칸을 바꿨어요, 서버가 거절한 글 … 쪽 전체에서 하나만 남김(다음 일을 시작하면 지움).
   box 는 그 구역(roles · lang · columns · ask · wake) */
const say = (text, box = 'roles') => {
  for (const line of root.querySelectorAll('[data-done]')) line.textContent = line.dataset.done === box ? text : '';
};

/* 이름 바꾸기 검사(nameCheck): 빈 칸 · 안 보이는 글자뿐이면 글 없이 단추만 막음, 넘치거나 못 넣는 글자가 섞이면 까닭. 이름이 그대로면 [저장]을 막음 */
function checkRename(form, role) {
  const input = form.querySelector('[data-field="name"]');
  const problem = nameCheck(input.value);
  const count = nameLength(input.value);
  showLine(input, problem ? problemText(problem, { count }) : '', `${count}/${NAME_MAX}`);
  form.querySelector('[type="submit"]').disabled = Boolean(problem) || input.value.trim() === person(role.id).name || locked();
}

/* 역할 정의 · 하는 일 칸 검사(서버와 같은 규칙): 비었거나 맞으면 안내, 틀리면 까닭.
   돌려주는 것은 서버가 받아 둘 값(역할 정의는 앞의 / · @ 를 뗀 이름, 하는 일은 앞뒤 빈칸을 뺀 글, 빈 칸은 null)과 첫 까닭 */
function checkDefFields(form) {
  const harnessInput = form.querySelector('[data-field="harness"]');
  const aboutInput = form.querySelector('[data-field="about"]');
  const harness = fieldValue(harnessInput.value);
  const about = fieldValue(aboutInput.value);
  const harnessIssue = harnessProblem(harness);
  const aboutIssue = aboutProblem(about);
  showLine(harnessInput, harnessIssue ? problemText(harnessIssue, { harness }) : '', t('settings.harness.hint'));
  showLine(aboutInput, aboutIssue ? problemText(aboutIssue, { about }) : '', t('settings.about.hint'));
  return { harness: harnessName(harness), about: about?.trim() ?? null, issue: harnessIssue ?? aboutIssue };
}

/* 역할 정의 · 하는 일 고치기 검사: 틀렸거나 바뀐 것이 없으면 [저장]을 막음(빗금을 붙인 같은 이름은 바뀐 것이 아님) */
function checkDefine(form, role) {
  const { harness, about, issue } = checkDefFields(form);
  const changed = harness !== (role.harness ?? null) || about !== (role.about ?? null);
  form.querySelector('[type="submit"]').disabled = Boolean(issue) || !changed || locked();
}

/* 어떻게 받나 검사: 고른 것이 지금과 같으면 [저장]을 막음. 대화 상태 글 · 고른 줄의 진하기 · 자기 대화의 한 줄을 맞춤 */
function checkHow(form, role) {
  const picked = form.querySelector('input[type="radio"]:checked')?.value ?? null;
  for (const seat of form.querySelectorAll('.how-seat')) {
    seat.textContent = `· ${seatText(seatOf({ role: seat.dataset.role, people: state.data.people, listeners: state.data.listeners ?? [] }), person)}`;
  }
  for (const label of form.querySelectorAll('.how-option')) label.classList.toggle('is-on', label.querySelector('input').checked);
  const self = form.querySelector('.how-self');
  if (self) self.hidden = picked !== '';
  form.querySelector('[type="submit"]').disabled = picked === null || picked === (role.host ?? '') || locked();
}

/* 다음 걸음 상자(더한 뒤 폼 자리): 더한 역할이 일을 받게 하는 두 길. 대신 받기(깨어 있는 다른 역할, 없으면 맨 앞 역할) 먼저, 새 대화의 한 줄 다음.
   이름 첫 글자가 같은 역할이 있으면 이름 바꾸기 한 줄. 그 역할이 없어지거나 두 길 가운데 하나가 이어지면(맡김 · 제 대화가 깨어 있음) 닫음 */
function renderNext() {
  let role = state.added && roleById(state.added.id);
  if (role && (role.host || seatOf({ role: role.id, people: state.data.people, listeners: state.data.listeners ?? [] }).awake)) role = null;
  if (!role) state.added = null;
  el.next.hidden = !role;
  if (!role) { setHtml(el.next, ''); return; }
  const name = person(role.id).name;
  const host = suggestHost({ role: role.id, people: state.data.people, listeners: state.data.listeners ?? [] });
  const same = names(sameInitialOf({ role: role.id, people: state.data.people }));
  const sameText = same.length ? t('settings.sameInitial', { initial: Array.from(name)[0], names: same.join(t('word.listSep')) }) : '';
  const id = escapeHtml(role.id);
  setHtml(el.next, `
    <p id="next-title"><b>${escapeHtml(t('settings.added', { name, id: role.id }))}</b> ${escapeHtml(t('settings.added.note'))}</p>
    ${same.length ? `<p>${escapeHtml(sameText)} <button class="link-btn" type="button" data-act="rename" data-id="${id}">${escapeHtml(t('settings.rename'))}</button></p>` : ''}
    ${host ? `<p>${escapeHtml(t('settings.next.need', { name }))}</p>
    <div class="next-host"><button class="act is-primary" type="button" data-act="host" data-id="${id}" data-host="${escapeHtml(host.host)}">${escapeHtml(t('settings.host.button', { name: person(host.host).name }))}</button>${host.awake ? '' : `<span class="next-wait">${escapeHtml(t('settings.host.later'))}</span>`}
      <span class="next-why">${escapeHtml(t('settings.host.easy'))}</span></div>` : ''}
    ${newTalkHtml(name, role.id)}`);
  for (const button of el.next.querySelectorAll('button[data-act]')) button.disabled = locked();
}

/* 역할 더하기: 닫혀 있으면 [역할 더하기] 단추, 펴면 폼(번호 · 이름 · 미리 검사). 폼은 펼 때 한 번 만듦(적던 글 유지) */
function renderAdd() {
  if (state.adding && !el.add.querySelector('form')) el.add.innerHTML = addFormHtml();
  if (!state.adding && !el.add.querySelector('[data-act="add"]')) el.add.innerHTML = `<button class="act" type="button" data-act="add">${escapeHtml(t('settings.add'))}</button>`;
  if (state.adding) checkAdd();
  else el.add.querySelector('[data-act="add"]').disabled = locked();
}

const addFormHtml = () => `
  <form class="add-form" data-form="add" novalidate aria-labelledby="add-title">
    <h4 class="add-title" id="add-title">${escapeHtml(t('settings.add.title'))}</h4>
    <div class="field"><label class="field-label" for="add-id">${escapeHtml(t('settings.id'))}</label>
      <input class="field-input" id="add-id" data-field="id" placeholder="${escapeHtml(t('settings.id.placeholder'))}" autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="add-id-line">
      <p class="field-line" id="add-id-line"></p></div>
    <div class="field"><label class="field-label" for="add-name">${escapeHtml(t('settings.name'))}</label>
      <input class="field-input" id="add-name" data-field="name" placeholder="${escapeHtml(t('settings.name.placeholder'))}" autocomplete="off" spellcheck="false" aria-describedby="add-name-line">
      <p class="field-line" id="add-name-line"></p></div>
    ${defFieldsHtml()}
    <div class="form-actions"><button class="act is-primary" type="submit">${escapeHtml(t('settings.add.submit'))}</button><button class="act" type="button" data-act="add-close">${escapeHtml(t('settings.cancel'))}</button></div>
    <p class="form-error" role="alert" hidden></p>
    <p class="field-line">${escapeHtml(t('settings.sayToAi'))}</p>
  </form>`;

/* 더하기 검사(서버와 같은 규칙, 이름은 안 보이는 글자도: nameCheck): 칸마다 까닭이나 안내. 뺀 역할과 같은 번호면 되살린다는 안내. 번호 · 이름이 빈 칸이면 글 없이 단추만 막음,
   역할 정의 · 하는 일은 없어도 됨. 칸에 까닭이 서면 폼 아래 서버의 거절 줄은 거둠(다른 곳에서 같은 번호를 더해 거절된 뒤 다시 읽으면 칸이 같은 까닭을 말함) */
function checkAdd() {
  const form = el.add.querySelector('form');
  const idInput = form.querySelector('[data-field="id"]');
  const nameInput = form.querySelector('[data-field="name"]');
  const idIssue = idProblem(idInput.value, state.data.people);
  const revived = idIssue ? null : revivedRole(idInput.value, state.data.people);
  showLine(idInput, idIssue && idInput.value ? problemText(idIssue, { id: idInput.value }) : '', revived ? t('settings.revive', { name: revived.name }) : t('settings.id.hint'));
  const nameIssue = nameCheck(nameInput.value);
  showLine(nameInput, nameIssue ? problemText(nameIssue, { count: nameLength(nameInput.value) }) : '', t('settings.name.hint'));
  const { issue: defIssue } = checkDefFields(form);
  if (idIssue || nameIssue || defIssue) showRefusal(form, '');
  form.querySelector('[type="submit"]').disabled = Boolean(idIssue || nameIssue || defIssue) || locked();
}

/* ── 그리기: 설정 구역 ────────────────────────────────── */

/* 고르는 것은 보내는 동안 사람이 고른 그대로 두고, 그 밖에는 늘 서버의 값으로(실패하면 되돌아 보임) */

/* 언어: 고르는 상자는 이 쪽의 언어(= 보드의 언어) */
function renderLang() {
  el.langSelect.disabled = fixed();
  if (!state.busy) el.langSelect.value = currentLang();
}

/* 칸과 끝난 일: 칸 이름(' · ')과 단계 이름(' › ')의 줄, 판을 여는 칩(옛 서버면 숨김),
   동그라미 셋(사람 확인 칸이 없으면 '사람이 승인'을 막고 풀이 자리에 까닭)과 그 아래 한 줄. 보드의 이름은 글로만 넣음 */
function renderColumns() {
  const { statuses, levels } = settings();
  el.columns.textContent = statuses.map(nameOf).join(t('word.sep'));
  el.levels.textContent = levels.map(nameOf).join(LEVEL_SEP);
  for (const kind of ['columns', 'levels']) {
    const chip = el.chips[kind];
    chip.hidden = state.oldServer;
    chip.disabled = locked();
    chip.setAttribute('aria-expanded', String(state.editor === kind));
  }
  const mode = approveMode();
  const hasReview = statuses.some(status => status.kind === 'review');
  for (const radio of el.modes) {
    radio.disabled = fixed() || (radio.value === 'ask' && !hasReview);
    if (!state.busy) radio.checked = radio.value === mode;
    radio.closest('label').querySelector('.mode-help').textContent = approveHelp(radio.value, statuses);
  }
  el.modeNote.textContent = heldNote(statuses);
}

/* 스프린트: 머리 글(있으면 묶는 법, 없으면 한 줄 안내), 스프린트마다 한 줄(이름 · 기간 · 지금 / 지남, 서버의 차례 = 시작 차례), 판을 여는 단추(없으면 '스프린트 더하기').
   판을 펴면 줄과 단추를 숨김(판의 줄이 같은 스프린트). 스프린트를 모르는 서버(옛 서버 포함)면 구역째 숨기고, 끊김 · 보내는 중 · 읽기만 되는 보드면 단추를 막음.
   이름은 보드의 글이라 글로만 넣음 */
function renderSprints() {
  const source = sprintSource();
  el.sprints.hidden = !source;
  if (!source) return;
  const sprints = sprintsOf({ sprints: source });
  const today = localDate();
  const open = state.editor === 'sprints';
  el.sprintLead.textContent = t(sprints.length ? 'settings.sprints.lead' : 'settings.sprints.empty');
  el.sprintItems.hidden = open || !sprints.length;
  setHtml(el.sprintItems, sprints.map(sprint => {
    const when = sprintWhen(sprint, today);
    const note = [sprintSpan(sprint), when && t(when === 'now' ? 'sprint.now' : 'sprint.ended')].filter(Boolean).join(t('word.sep'));
    return `<li class="sprint-item"><b>${escapeHtml(shownName(sprint.name))}</b><span>${escapeHtml(note)}</span></li>`;
  }).join(''));
  el.sprintFoot.hidden = open;
  el.chips.sprints.textContent = t(sprints.length ? 'settings.sprints.edit' : 'settings.sprints.add');
  el.chips.sprints.disabled = fixed();
  el.chips.sprints.setAttribute('aria-expanded', String(open));
}

/* 먼저 묻기: 켜고 끄기 넷(지금 도는 대로 보임) */
function renderAsk() {
  const notices = settings().notices ?? {};
  for (const box of el.asks) {
    box.disabled = fixed();
    if (!state.busy) box.checked = askOn(box.value, notices[box.value]);
  }
}

/* 알리기와 점검: 고르는 상자 셋. 값을 모르면(옛 서버) 상자를 숨김. 선택지는 바뀔 때만 다시 씀 */
function renderWake() {
  const now = settings();
  for (const select of el.numbers) {
    const field = select.dataset.number;
    const choices = numberChoices(field, now[NUMBERS[field].group]?.[field]);
    select.hidden = !choices;
    if (!choices) continue;
    select.disabled = fixed();
    if (state.busy) continue;
    setHtml(select, choices.map(choice => `<option value="${choice.value}"${choice.selected ? ' selected' : ''}>${escapeHtml(choice.label)}</option>`).join(''));
    select.value = String(choices.find(choice => choice.selected).value);
  }
}

/* 설정 묶음 옆 한 줄(가장 조용하게: 12px 보조 글자): 보드의 사람이 아닌 참여자가 마지막으로 바꾼 묶음에만 "기획자가 바꿈 · 3분 전"(파일에 있던 기록은 빼고).
   마지막 바꿈은 GET /api/config 의 lastChange, 없으면 기록에서 모은 것(config.js 의 lastChanges) */
function renderChangedBy() {
  const changes = lastChanges(state.config, state.changes);
  for (const line of el.by) line.textContent = changedByText(ownEntry(changes, line.dataset.by), state.data?.people);
}

/* 이 컴퓨터의 설정(보기만): 정해진 낱말과 있다 · 없다(첫 줄 아래에 파일과 다를 때의 한 줄), 바꾸는 법의 폴더 */
function renderLocal() {
  const delivery = state.data.delivery ?? {};
  const blocked = blockedText(delivery);
  setHtml(el.facts, localRows(delivery, port()).map(([label, value], i) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd>`
    + `${i === 0 && blocked ? `<dd class="local-blocked">${escapeHtml(blocked)}</dd>` : ''}</div>`).join(''));
  const place = placeOf(state.data);
  el.how.textContent = place ? t('settings.local.how', { folder: place.folder }) : t('settings.local.howNoPlace');
}

/* ── 그리기: 칸 · 단계 이름 판 ─────────────────────────── */

/* 펼친 판: 열 때(또는 쪽을 다시 세운 뒤, 칸 판은 끝난 일의 확인 방식이 바뀐 뒤) 그리고, 그 밖에는 검사만.
   줄 모양이 바뀌면(차례 · 더하기 · 빼기 · 되살리기 · 종류) 부른 쪽이 다시 그림 */
function renderEditors() {
  for (const [kind, panel] of Object.entries(el.panels)) {
    if (state.editor !== kind) {
      if (!panel.hidden) { panel.hidden = true; panel.replaceChildren(); }
      continue;
    }
    if (panel.hidden || !panel.firstElementChild || (kind === 'columns' && panel.dataset.mode !== approveMode())) {
      panel.hidden = false;
      EDITORS[kind].draw();
    }
    EDITORS[kind].check();
  }
}
const panelForm = kind => el.panels[kind].querySelector('form');

/* 판 아래 단추 둘(저장 · 그만두기)과 서버의 거절 줄 */
const editorActionsHtml = () => `<div class="form-actions"><button class="act is-primary" type="submit">${escapeHtml(t('settings.save'))}</button>`
  + `<button class="act" type="button" data-cfg="close-editor">${escapeHtml(t('settings.cancel'))}</button></div><p class="form-error" role="alert" hidden></p>`;
/* 판을 연 사이 다른 곳이 바꿨을 때의 한 줄과 [다시 불러오기] */
const changedHtml = key => `<p class="cfg-changed" hidden>${escapeHtml(t(key))} <button class="link-btn" type="button" data-cfg="reload-editor">${escapeHtml(t('settings.editor.reload'))}</button></p>`;
/* 이름 칸 아래 한 줄: 12자를 넘음 · 겹침 · 못 넣는 글자(빈 칸은 글 없이 [저장]만 막음) */
function showNameIssue(input, issue, sameKey) {
  const line = document.getElementById(input.getAttribute('aria-describedby'));
  line.textContent = issue === 'long' ? t('settings.problem.tooLong', { max: NAME_MAX, n: nameLength(input.value) })
    : issue === 'same' ? t(sameKey) : issue === 'unsafe' ? t('settings.problem.aboutUnsafe') : '';
  line.classList.toggle('is-error', Boolean(line.textContent));
  input.setAttribute('aria-invalid', String(Boolean(line.textContent)));
}
/* 판을 연 때의 칸 · 단계 · 스프린트(번호 · 이름 · 종류 · 날짜만)와 지금 것이 다른가 */
const plainColumns = statuses => statuses.map(({ id, name, kind }) => ({ id, name, kind }));
const plainLevels = levels => levels.map(({ id, name }) => ({ id, name }));
const PLAIN = { columns: () => plainColumns(settings().statuses), levels: () => plainLevels(settings().levels), sprints: () => plainSprints(sprintSource()) };
const changedMeanwhile = kind => JSON.stringify(state.draftBase) !== JSON.stringify(PLAIN[kind]());

const EDITORS = {
  columns: {
    /* 칸 고치기 판: 줄(이름 칸 · 종류 · ↑ ↓ · 빼기, 뺄 칸은 취소선과 옮길 칸 · 되살리기), 칸 더하기와 수, 규칙 한두 줄, 단추와 거절 줄 */
    draw() {
      const draft = state.draft;
      const mode = approveMode();
      const review = settings().statuses.find(status => status.kind === 'review');
      el.panels.columns.dataset.mode = mode;
      el.panels.columns.innerHTML = `
        <form class="cfg-editor" data-form="columns" novalidate aria-labelledby="${el.panels.columns.id}-title">
          <h4 class="cfg-title" id="${el.panels.columns.id}-title">${escapeHtml(t('settings.editor.title'))}</h4>
          <p class="cfg-lead">${escapeHtml(t('settings.editor.lead'))}</p>
          ${changedHtml('settings.editor.changed')}
          <ul class="col-list">${draft.map((row, i) => columnRowHtml(row, i, draft, mode)).join('')}</ul>
          <div class="col-foot"><button class="act" type="button" data-cfg="add-column">${escapeHtml(t('settings.editor.add'))}</button><span class="col-count"></span></div>
          <p class="col-rules">${escapeHtml(t('settings.editor.rules'))}</p>
          ${mode === 'ask' && review ? `<p class="col-rules">${escapeHtml(t('settings.editor.askLock', { review: nameOf(review) }))}</p>` : ''}
          ${editorActionsHtml()}
        </form>`;
    },
    /* 적는 동안: 이름 칸 아래 한 줄, 칸 수, 옮길 칸 고르기의 이름, 그사이 바뀜, [칸 더하기] · [저장].
       그사이 바뀜 줄이 뜨면 판 아래 거절 줄은 거둠(다시 불러와야 하므로 같은 말이 두 번 보이지 않게) */
    check() {
      const form = panelForm('columns');
      const draft = state.draft;
      const issues = columnIssues(draft);
      for (const input of form.querySelectorAll('[data-col="name"]:not(:disabled)')) showNameIssue(input, issues.get(input.closest('.col-row').dataset.key), 'settings.editor.nameSame');
      for (const option of form.querySelectorAll('[data-col="move"] option')) option.textContent = targetName(draft.find(row => row.key === option.value));
      form.querySelector('.col-count').textContent = t('settings.editor.count', { n: draft.filter(row => !row.removed).length });
      const changed = changedMeanwhile('columns');
      form.querySelector('.cfg-changed').hidden = !changed;
      if (changed) showRefusal(form, '');
      form.querySelector('[data-cfg="add-column"]').disabled = !canAdd(draft) || locked();
      form.querySelector('[type="submit"]').disabled = changed || !columnsReady(draft, state.draftBase) || locked();
    },
  },
  levels: {
    /* 단계 이름 판: 단계마다 이름 칸과 번호(보조 글자). 차례 · 수는 못 바꿈 */
    draw() {
      const panel = el.panels.levels;
      panel.innerHTML = `
        <form class="cfg-editor" data-form="levels" novalidate aria-labelledby="${panel.id}-title">
          <h4 class="cfg-title" id="${panel.id}-title">${escapeHtml(t('settings.levels.edit'))}</h4>
          <p class="cfg-lead">${escapeHtml(t('settings.levels.lead'))}</p>
          ${changedHtml('settings.levels.changed')}
          <ul class="col-list">${state.draftBase.map((level, i) => {
            const id = `f${++uid}`;
            return `<li class="col-row"><input class="field-input" data-level="${i}" value="${escapeHtml(state.draft[i])}" aria-labelledby="${id}-id" aria-describedby="${id}-line" autocomplete="off" spellcheck="false">`
              + `<span class="col-kind" id="${id}-id">${escapeHtml(String(level.id))}</span><p class="field-line col-line" id="${id}-line"></p></li>`;
          }).join('')}</ul>
          ${editorActionsHtml()}
        </form>`;
    },
    /* 적는 동안: 이름 칸 아래 한 줄, 그사이 바뀜(뜨면 판 아래 거절 줄은 거둠), [저장](바뀐 것이 있고 다 맞을 때만) */
    check() {
      const form = panelForm('levels');
      const issues = levelIssues(state.draft);
      for (const input of form.querySelectorAll('[data-level]')) showNameIssue(input, issues[Number(input.dataset.level)], 'settings.levels.nameSame');
      const changed = changedMeanwhile('levels');
      const same = state.draft.every((name, i) => name.trim() === (typeof state.draftBase[i].name === 'string' ? state.draftBase[i].name.trim() : ''));
      form.querySelector('.cfg-changed').hidden = !changed;
      if (changed) showRefusal(form, '');
      form.querySelector('[type="submit"]').disabled = changed || same || issues.some(Boolean) || locked();
    },
  },
  sprints: {
    /* 스프린트 판: 줄(이름 칸 · 시작 ~ 끝 · 빼기, 뺄 스프린트는 취소선과 돌아갈 카드 수 · 되살리기), 스프린트 더하기, 규칙 한 줄, 단추와 거절 줄.
       스프린트가 없던 보드면 제목이 '스프린트 더하기' */
    draw() {
      const panel = el.panels.sprints;
      panel.innerHTML = `
        <form class="cfg-editor" data-form="sprints" novalidate aria-labelledby="${panel.id}-title">
          <h4 class="cfg-title" id="${panel.id}-title">${escapeHtml(t(state.draftBase.length ? 'settings.sprints.edit' : 'settings.sprints.add'))}</h4>
          <p class="cfg-lead">${escapeHtml(t('settings.sprints.editLead'))}</p>
          ${changedHtml('settings.sprints.changed')}
          <ul class="sprint-rows">${state.draft.map(sprintRowHtml).join('')}</ul>
          <div class="col-foot"><button class="act" type="button" data-cfg="add-sprint">${escapeHtml(t('settings.sprints.add'))}</button></div>
          <p class="col-rules">${escapeHtml(t('settings.sprints.rules'))}</p>
          ${editorActionsHtml()}
        </form>`;
    },
    /* 적는 동안: 줄 아래 한 줄(화면의 검사가 본 까닭, 없으면 서버가 그 줄을 짚은 거절)과 짚은 칸, 뺄 스프린트의 돌아갈 카드 수(보드의 카드),
       그사이 바뀜(뜨면 판 아래 거절 줄은 거둠), [스프린트 더하기] · 빼기 · 되살리기 · [저장](끊김 · 보내는 중 · 읽기만 되는 보드면 막음) */
    check() {
      const form = panelForm('sprints');
      const rows = state.draft;
      const issues = sprintIssues(rows);
      const cards = boardCards(state.data.tickets ?? []);
      for (const node of form.querySelectorAll('.sprint-row')) {
        const row = rows.find(item => item.key === node.dataset.key);
        if (!row) continue;
        if (row.removed) {
          const n = cards.filter(card => card.sprint === row.id).length;
          node.querySelector('.sprint-out-text').textContent = n ? t('settings.sprints.outCards', { n }) : t('settings.sprints.outEmpty');
          continue;
        }
        const problem = issues.get(row.key);
        const refused = !problem && state.sprintRefused?.key === row.key ? state.sprintRefused : null;
        const text = problem ? sprintIssueText(row, problem, rows) : refused?.text ?? '';
        const at = text ? (refused ? refused.field : sprintField(problem)) : '';
        const line = node.querySelector('.field-line');
        line.textContent = text;
        line.classList.toggle('is-error', Boolean(text));
        for (const input of node.querySelectorAll('[data-sprint-field]')) input.setAttribute('aria-invalid', String(at === (input.dataset.sprintField === 'name' ? 'name' : 'dates')));
      }
      const changed = changedMeanwhile('sprints');
      form.querySelector('.cfg-changed').hidden = !changed;
      if (changed) showRefusal(form, '');
      for (const button of form.querySelectorAll('[data-cfg="add-sprint"], [data-cfg="sprint-remove"], [data-cfg="sprint-restore"]')) button.disabled = fixed();
      form.querySelector('[type="submit"]').disabled = changed || !sprintsReady(rows, state.draftBase) || fixed();
    },
  },
};

/* 스프린트 줄 하나: 이름 칸(새 줄은 보기 글), 시작 ~ 끝 날짜 칸(서버가 받는 1970~2200년), 빼기 칩. 뺄 스프린트는 칸을 막고 취소선, 아래에 돌아갈 카드 수와 되살리기.
   칸마다 줄 아래 한 줄을 풀이로 가리킴. 이름 · 날짜는 남이 건넨 보드의 글일 수 있어 이스케이프 */
const DATE_RANGE = ' min="1970-01-01" max="2200-12-31"';
function sprintRowHtml(row) {
  const id = `f${++uid}`;
  const off = row.removed ? ' disabled' : '';
  const field = (slot, type, label, extra) => `<input class="field-input" type="${type}" data-sprint-field="${slot}" value="${escapeHtml(row[slot])}"`
    + ` aria-label="${escapeHtml(t(label))}" aria-describedby="${id}-line"${extra}${off}>`;
  const name = field('name', 'text', 'settings.sprints.name', `${row.id === null ? ` placeholder="${escapeHtml(t('settings.sprints.namePlaceholder'))}"` : ''} autocomplete="off" spellcheck="false"`);
  const dates = `<span class="sprint-dates">${field('start', 'date', 'settings.sprints.start', DATE_RANGE)}<span aria-hidden="true">~</span>${field('due', 'date', 'settings.sprints.due', DATE_RANGE)}</span>`;
  const tail = row.removed
    ? `<p class="col-move sprint-out" id="${id}-line"><span class="sprint-out-text"></span><button class="link-btn" type="button" data-cfg="sprint-restore">${escapeHtml(t('settings.editor.restore'))}</button></p>`
    : `<button class="chip" type="button" data-cfg="sprint-remove">${escapeHtml(t('settings.remove'))}</button><p class="field-line" id="${id}-line"></p>`;
  return `<li class="sprint-row${row.removed ? ' is-out' : ''}" data-key="${escapeHtml(row.key)}">${name}${dates}${tail}</li>`;
}
const sprintNode = (form, key) => [...(form?.querySelectorAll('.sprint-row') ?? [])].find(node => node.dataset.key === key);

/* 옮길 칸 고르기의 이름: 적은 이름, 아직 빈 새 칸이면 종류 */
const targetName = row => (row?.name.trim() ? shownName(row.name.trim()) : kindText(row?.kind));

/* 칸 줄 하나. 있던 칸의 종류는 글(못 바꿈), 새 칸은 종류 고르기(사람 확인은 없을 때만). ↑ ↓ 은 맨 위 · 맨 아래에서 막음,
   빼기는 끝남 칸에 없고 막는 칸(하나뿐인 시작 전 · 하는 중, 사람이 승인하는 동안의 사람 확인)에서 막음.
   뺄 칸: 이름에 취소선, 아래에 카드 수(보드 답의 카드: 보관한 것 빠짐)와 옮길 칸, 되살리기. 칸 이름은 남이 건넨 보드의 글일 수 있어 이스케이프 */
function columnRowHtml(row, i, draft, mode) {
  const id = `f${++uid}`;
  const label = targetName(row);
  const name = `<input class="field-input" id="${id}" data-col="name" value="${escapeHtml(row.name)}" aria-label="${escapeHtml(t('settings.editor.name'))}" aria-describedby="${id}-line"`
    + `${isNew(row) ? ` placeholder="${escapeHtml(t('settings.editor.namePlaceholder'))}"` : ''}${row.removed ? ' disabled' : ''} autocomplete="off" spellcheck="false">`;
  const kind = isNew(row)
    ? `<select class="field-input" data-col="kind" aria-label="${escapeHtml(t('settings.editor.kind'))}">${addKinds(draft, row).map(value => `<option value="${value}"${value === row.kind ? ' selected' : ''}>${escapeHtml(kindText(value))}</option>`).join('')}</select>`
    : `<span class="col-kind">${escapeHtml(kindText(row.kind))}</span>`;
  const line = `<p class="field-line col-line" id="${id}-line"></p>`;
  if (row.removed) {
    const cards = (state.data.tickets ?? []).filter(ticket => ticket.status === row.id).length;
    const targets = draft.filter(other => !other.removed);
    return `<li class="col-row is-out" data-key="${escapeHtml(row.key)}">${name}${kind}<span class="col-acts"></span>${line}
      <p class="col-move"><label for="${id}-move">${cards ? escapeHtml(t('settings.editor.moveTo', { n: cards })) : escapeHtml(t('settings.editor.moveHidden'))}</label>
        <select class="field-input" id="${id}-move" data-col="move">${targets.map(other => `<option value="${escapeHtml(other.key)}"${other.key === row.moveTo ? ' selected' : ''}>${escapeHtml(targetName(other))}</option>`).join('')}</select>
        <button class="link-btn" type="button" data-cfg="restore">${escapeHtml(t('settings.editor.restore'))}</button></p></li>`;
  }
  const remove = removeState(draft, row, mode);
  return `<li class="col-row" data-key="${escapeHtml(row.key)}">${name}${kind}<span class="col-acts">`
    + `<button class="icon-btn is-up" type="button" data-cfg="up" aria-label="${escapeHtml(t('settings.editor.up', { name: label }))}"${i === 0 ? ' disabled' : ''}>${ICON.chevron}</button>`
    + `<button class="icon-btn" type="button" data-cfg="down" aria-label="${escapeHtml(t('settings.editor.down', { name: label }))}"${i === draft.length - 1 ? ' disabled' : ''}>${ICON.chevron}</button>`
    + `${remove === 'none' ? '' : `<button class="chip" type="button" data-cfg="remove"${remove === 'blocked' ? ' disabled' : ''}>${escapeHtml(t('settings.remove'))}</button>`}</span>${line}</li>`;
}

/* ── 서버에 보내기 ────────────────────────────────────── */

/* 참여자 바꾸기 한 번: 보내는 동안 바꾸는 단추를 막고, 되면 답의 참여자로 바로 그림(실시간 줄의 설정 바뀜으로 곧 다시 읽음).
   실패는 부른 쪽이 그 자리에 글로 */
async function send(body) {
  state.busy = true;
  render();
  try {
    const result = await api.changePeople(body);
    if (Array.isArray(result?.people)) state.data.people = result.people;
    return result;
  } finally {
    state.busy = false;
    scheduleReload();
  }
}

/* 더하기: 되면 폼 자리에 다음 걸음 상자, 초점은 그 첫 단추(대신 받기). 이미 이어져 있어 상자가 안 뜨면(되살린 역할의 대화가 깨어 있음) 더했다는 한 줄만 */
async function addRole(form) {
  const id = form.querySelector('[data-field="id"]').value;
  const name = form.querySelector('[data-field="name"]').value;
  const { harness, about } = checkDefFields(form);
  if (addProblem({ id, name, harness, about, people: state.data.people }) || nameCheck(name) || locked()) return;
  try {
    await send({ action: 'add', id, name, ...(harness && { harness }), ...(about && { about }) });
    state.adding = false;
    state.added = { id };
    render();
    if (el.next.hidden) say(`${t('settings.added', { name: person(id).name, id })} ${t('settings.added.note')}`);
    (el.next.querySelector('button[data-act="host"]') ?? el.add.querySelector('button')).focus();
  } catch (error) {
    render();
    showRefusal(form, refusalText(error, { id, count: nameLength(name), harness, about }));
    form.querySelector('[data-field="id"]').focus();
  }
}

/* 역할 정의 · 하는 일 고치기: 바뀐 칸만 보냄(서버의 action harness · about, 빈 칸은 null 로 지움).
   역할 정의가 새로 서거나 바뀌면 '새로 듣는 대화부터 읽어요', 그 밖은 '바꿨어요'. 되면 판을 닫고 [고치기]로 초점 */
async function defineRole(form, id) {
  const role = roleById(id);
  const { harness, about, issue } = checkDefFields(form);
  if (!role || issue || locked()) return;
  const newHarness = harness !== (role.harness ?? null);
  try {
    if (newHarness) await send({ action: 'harness', id, harness });
    if (about !== (role.about ?? null)) await send({ action: 'about', id, about });
    state.panel = null;
    say(t(newHarness && harness ? 'settings.defined' : 'settings.changed'));
    render();
    focusAction(id, 'define');
  } catch (error) {
    render();
    showRefusal(form, refusalText(error, { harness, about }));
  }
}

/* 이름 바꾸기: 되면 판을 닫고 그 줄의 [이름 바꾸기]로 초점 */
async function renameRole(form, id) {
  const name = form.querySelector('[data-field="name"]').value;
  if (nameCheck(name) || locked()) return;
  try {
    await send({ action: 'rename', id, name });
    state.panel = null;
    say(t('settings.renamed'));
    render();
    focusAction(id, 'rename');
  } catch (error) {
    render();
    showRefusal(form, refusalText(error, { count: nameLength(name) }));
  }
}

/* 맡기기 · 풀기(host 가 null): 어떻게 받나의 [저장] 또는 다음 걸음 상자의 대신 받기 단추(form 없음) */
async function hostRole(id, host, form = null) {
  if (!roleById(id) || locked()) return;
  const name = person(id).name;
  try {
    await send({ action: 'host', id, host });
    if (form) state.panel = null; else state.added = null;
    say(host ? t('settings.host.done', { host: person(host).name, name }) : t('settings.self.done', { name }));
    render();
    if (form) focusAction(id, 'how'); else el.add.querySelector('button')?.focus();
  } catch (error) {
    const text = refusalText(error, { name, hosted: hostedNames(id), action: 'host' });
    render();
    if (form) showRefusal(form, text); else say(text);
  }
}

/* 빼기: 못 빼면(다른 역할을 대신 받고 있음) 줄 아래에 까닭, 아니면 그 역할 앞의 열린 물음을 읽어 확인 창(읽는 동안 또 누르면 한 번만) */
let asking = false;
async function askRemove(id) {
  const problem = removeProblem({ role: id, people: state.data.people });
  if (problem === 'hosting') { togglePanel(id, 'blocked'); return; }
  if (problem) { say(problemText(problem)); return; }
  if (asking) return;
  asking = true;
  state.panel = null;
  say('');
  render();
  try {
    const requests = await api.getWaitingFor(id);
    if (roleById(id)) openRemove(id, handoverOf({ board: state.data, role: id, requests }));
  } catch (error) {
    say(refusalText(error));
  } finally {
    asking = false;
  }
}

/* 빼기 확인 창(모달): 넘어갈 카드 · 물음, 넘겨받을 역할(맨 앞이 기본), 그 역할로 듣던 대화, 남는 기록. [빼기]로 보냄.
   Esc · 바깥 누르기 · 닫기 단추 · [그만두기]는 그만두기. 닫히면 그 줄의 [빼기](줄이 없어졌으면 [역할 더하기])로 초점 */
function openRemove(id, info) {
  const name = person(id).name;
  const dialog = document.createElement('dialog');
  dialog.className = 'pop remove-pop';
  dialog.setAttribute('aria-labelledby', 'remove-title');
  dialog.setAttribute('aria-describedby', 'remove-what');
  dialog.innerHTML = `
    <div class="pop-head"><span class="title" id="remove-title">${escapeHtml(t('settings.remove.title', { name }))}</span>
      <button class="icon-btn" type="button" data-close aria-label="${escapeHtml(t('settings.cancel'))}">${ICON.close}</button></div>
    <form class="remove-body" novalidate>
      <p id="remove-what">${escapeHtml(removeWhat({ name, ...info }))}</p>
      <div class="field"><label class="field-label" for="remove-to">${escapeHtml(t('settings.remove.to'))}</label>
        <select class="field-input" id="remove-to">${info.targets.map(to => `<option value="${escapeHtml(to)}">${escapeHtml(`${person(to).name} · ${to}`)}</option>`).join('')}</select></div>
      ${info.listening ? `<p>${escapeHtml(t('settings.remove.stops', { name }))}</p>` : ''}
      <p class="remove-note">${escapeHtml(t('settings.remove.keeps', { name }))}</p>
      <p class="form-error" role="alert" hidden></p>
      <div class="form-actions"><button class="act is-primary" type="submit">${escapeHtml(t('settings.remove'))}</button><button class="act" type="button" data-close>${escapeHtml(t('settings.cancel'))}</button></div>
    </form>`;
  document.body.append(dialog);
  const form = dialog.querySelector('form');
  dialog.addEventListener('click', event => { if (event.target === dialog || event.target.closest('[data-close]')) dialog.close(); });
  dialog.addEventListener('close', () => {
    dialog.remove();
    (rows.get(id)?.querySelector('[data-act="remove"]') ?? el.add.querySelector('button'))?.focus();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const to = form.querySelector('select').value;
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    try {
      await send({ action: 'remove', id, to });
      say(info.cards.length ? t('settings.removed.cards', { name, n: info.cards.length, to: person(to).name }) : t('settings.removed', { name }));
      dialog.close();
      render();
    } catch (error) {
      submit.disabled = false;
      render();
      showRefusal(form, refusalText(error, { name, hosted: hostedNames(id), action: 'remove' }));
    }
  });
  dialog.showModal();
  form.querySelector('select').focus();
}

/* ── 서버에 보내기: 설정 ──────────────────────────────── */

/* 설정 바꾸기 한 번(미리 묻기 · 확인 창 · 쓰기를 한 덩이로): 그동안 쪽의 바꾸는 것을 막고(고른 것은 고른 채로 보임), 끝나면 다시 읽음.
   그리기와 실패의 글은 부른 쪽이 그 자리에 */
async function busyWith(task) {
  state.busy = true;
  render();
  try {
    return await task();
  } finally {
    state.busy = false;
    scheduleReload();
  }
}
/* 쓰기: 되면 답의 설정 칸을 바로 얹음(실시간 줄로 다시 읽기 전에 고른 것이 되돌아 보이지 않게). 미리 묻기는 dryRun 을 붙여 바로 부름.
   판의 몸통에 실은 base 는 그것을 모르는 서버면 빼고 다시 보냄(config.js 의 sendBase) */
async function write(body) {
  const answer = await sendBase(api.changeConfig, body);
  state.config = mergeAnswer(state.config, answer);
  return answer;
}
const preview = body => sendBase(api.changeConfig, { ...body, dryRun: true });
/* 판의 쓰기 직전: 서버의 설정을 다시 읽어 판을 연 때의 칸 · 단계와 다른지(확인 창이 떠 있는 사이 AI · 다른 탭이 바꾼 것을 되돌리지 않게).
   다르면 새 설정을 얹어 판 위에 '그사이 바뀜' 줄이 뜸 */
async function changedOnServer(kind) {
  state.config = await api.getConfig();
  return changedMeanwhile(kind);
}
/* 판의 쓰기가 멈춘 뒤 초점: 그사이 바뀌었으면 [다시 불러오기], 확인 창을 그만뒀으면 [저장] */
function focusEditor(kind) {
  const form = panelForm(kind);
  form?.querySelector(changedMeanwhile(kind) ? '[data-cfg="reload-editor"]' : '[type="submit"]')?.focus();
}

/* 확인 창(모달, 빼기 확인 창과 같은 모양): 제목, 줄들, 끝에 보조 글자 한 줄. 첫 초점은 고르기 단추.
   Esc · 바깥 누르기 · 닫기 단추 · [그만두기]는 그만두기. 고르면 true */
function askYes({ title, lines, note = '', yes }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'pop remove-pop';
  dialog.setAttribute('aria-labelledby', 'ask-yes-title');
  dialog.innerHTML = `
    <div class="pop-head"><span class="title" id="ask-yes-title">${escapeHtml(title)}</span>
      <button class="icon-btn" type="button" data-close aria-label="${escapeHtml(t('settings.cancel'))}">${ICON.close}</button></div>
    <form class="remove-body" method="dialog">
      ${lines.map(line => `<p>${escapeHtml(line)}</p>`).join('')}
      ${note ? `<p class="remove-note">${escapeHtml(note)}</p>` : ''}
      <div class="form-actions"><button class="act is-primary" type="submit" value="yes">${escapeHtml(yes)}</button><button class="act" type="button" data-close>${escapeHtml(t('settings.cancel'))}</button></div>
    </form>`;
  document.body.append(dialog);
  return new Promise(resolve => {
    dialog.addEventListener('click', event => { if (event.target === dialog || event.target.closest('[data-close]')) dialog.close(); });
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue === 'yes');
    }, { once: true });
    dialog.showModal();
    dialog.querySelector('[type="submit"]').focus();
  });
}

/* 고르는 것 하나를 바꿈(언어 · 동그라미 · 켜고 끄기 · 고르는 상자): task 가 돌려준 끝난 한 줄을 그 구역에, 거절은 같은 자리에(고른 것은 서버의 값으로).
   task 가 null 을 돌려주면 그만둔 것. 끝나면 그 고르기로 초점(보내는 동안 막혀 초점을 잃음) */
async function pick(box, focus, task) {
  say('');
  try {
    const done = await busyWith(task);
    render();
    if (done) say(done, box);
  } catch (error) {
    render();
    say(configRefusal(error), box);
  }
  root.querySelector(focus)?.focus();
}

/* 언어: 쓴 뒤 새 언어로 쪽을 다시 세우고 끝난 한 줄도 새 언어로 */
function changeLang(select) {
  const lang = select.value;
  if (!ownEntry(LANGS, lang) || lang === currentLang() || fixed()) { render(); return; }
  pick('lang', '#lang-select', async () => {
    const answer = await write({ lang });
    setBoardLang({ lang: answer.lang ?? lang });
    render();
    return langDone(answer).join(' ');
  });
}

/* 끝난 일의 확인: 사람이 승인 → 자동이면 미리 물어 끝날 일이 있을 때 확인 창(그만두면 원래 동그라미로).
   고른 뒤 다시 물어 그사이 끝날 일이 달라졌으면 새 확인 창 */
function changeApprove(radio) {
  const mode = radio.value;
  const was = approveMode();
  if (!MODES.includes(mode) || mode === was || fixed()) { render(); return; }
  const { statuses } = settings();
  pick('columns', '[data-set="approve"]:checked', async () => {
    const body = { notices: { approveDone: mode } };
    const answer = was !== 'ask' ? await write(body) : await confirmWrite({
      preview: () => preview(body),
      contentOf: reply => { const lines = approveConfirm(reply, mode, statuses); return lines && { title: t('settings.confirm.approveTitle'), lines, yes: t('settings.confirm.yes') }; },
      ask: askYes,
      write: () => write(body),
    });
    return answer && approveDoneText(answer, mode, statuses);
  });
}

/* 먼저 묻기: 켬 ask, 끔 off */
function changeAsk(box) {
  const kind = box.value;
  if (!ASKS.includes(kind) || fixed()) { render(); return; }
  pick('ask', `[data-set="ask"][value="${kind}"]`, async () => {
    await write(askBody(kind, box.checked));
    return t('settings.changed');
  });
}

/* 숫자 셋: 한도를 줄이면 미리 물어 넘는 파일이 있을 때 확인 창(자동 점검이 켜져 있으면 바로 점검한다는 한 줄).
   고른 뒤 다시 물어 그사이 넘는 파일 수가 달라졌으면 새 확인 창 */
function changeNumber(select) {
  const field = select.dataset.number;
  if (!Object.hasOwn(NUMBERS, field)) return;
  const value = Number(select.value);
  const now = settings();
  const before = now[NUMBERS[field].group]?.[field];
  if (!Number.isFinite(value) || value === before || fixed()) { render(); return; }
  pick('wake', `[data-number="${field}"]`, async () => {
    const body = numberBody(field, value);
    const answer = !(field === 'maxBytes' && value < before) ? await write(body) : await confirmWrite({
      preview: () => preview(body),
      contentOf: reply => { const ask = sizeConfirm(reply, value, (now.check?.everyEdits ?? 0) > 0); return ask && { ...ask, yes: t('settings.confirm.shrink') }; },
      ask: askYes,
      write: () => write(body),
    });
    return answer && t('settings.changed');
  });
}

/* 칸 판의 [저장]: 미리 물어 옮겨 갈 카드가 있으면 확인 창, 없으면 바로 씀. 확인 창이 떠 있는 사이 옮겨 갈 카드가 달라졌으면 새 확인 창,
   쓰기 직전에 칸 자체가 바뀌었으면 쓰지 않음(판 위에 그사이 바뀜 줄). 미리 묻기 · 쓰기에는 판을 연 때 읽은 칸(base)을 실어
   그 뒤에 바뀐 것은 서버도 거절(columns_changed: 그사이 바뀜 글). 되면 판을 닫고 끝난 한 줄 · [칸 고치기]로 초점.
   거절은 판 아래 한 줄(판은 닫지 않고 적던 것은 그대로) */
async function saveColumns(form) {
  const draft = state.draft;
  const base = state.draftBase;
  if (changedMeanwhile('columns') || !columnsReady(draft, base) || locked()) return;
  const body = { ...columnsBody(draft), base: state.draftRead };
  say('');
  showRefusal(form, '');
  try {
    const answer = await busyWith(() => confirmWrite({
      preview: () => preview(body),
      contentOf: reply => { const ask = columnsConfirm(reply, draft, base); return ask && { title: t('settings.confirm.columnsTitle'), ...ask, yes: t('settings.confirm.yes') }; },
      ask: askYes,
      stale: () => changedOnServer('columns'),
      write: () => write(body),
    }));
    if (answer) closeEditor(columnsDone(answer));
    else { render(); focusEditor('columns'); }
  } catch (error) {
    render();
    showRefusal(panelForm('columns') ?? form, configRefusal(error));
  }
}

/* 단계 이름 판의 [저장]: 카드가 움직이지 않아 미리 묻지 않고 씀. 쓰기 직전에 단계가 그사이 바뀌었으면 쓰지 않음(판 위에 그사이 바뀜 줄).
   쓰기에는 판을 연 때 읽은 단계(base)를 실어 그 뒤에 바뀐 것은 서버도 거절(levels_changed: 그사이 바뀜 글) */
async function saveLevels(form) {
  const names = state.draft;
  if (changedMeanwhile('levels') || levelIssues(names).some(Boolean) || locked()) return;
  say('');
  showRefusal(form, '');
  try {
    const answer = await busyWith(async () => ((await changedOnServer('levels')) ? null : write({ ...levelsBody(state.draftBase, names), base: state.draftRead })));
    if (answer) closeEditor(t('settings.levels.done'));
    else { render(); focusEditor('levels'); }
  } catch (error) {
    render();
    showRefusal(panelForm('levels') ?? form, configRefusal(error));
  }
}

/* 스프린트 판의 [저장]: 칸 판의 저장과 같은 길(미리 물어 스프린트 없는 일로 돌아갈 카드가 있으면 확인 창, 없으면 바로 씀. 확인 창이 떠 있는 사이 돌아갈 카드가
   달라졌으면 새 확인 창, 쓰기 직전에 스프린트가 바뀌었으면 쓰지 않음. 판을 연 때 읽은 목록을 base 로 실어 서버도 sprints_changed 로 거절).
   되면 판을 닫고 끝난 한 줄 · 판을 여는 단추로 초점. 서버가 줄 하나를 짚은 거절(이름 · 날짜 · 겹침)은 그 줄 아래와 그 칸으로 초점, 그 밖은 판 아래 한 줄 */
async function saveSprints(form) {
  const rows = state.draft;
  const base = state.draftBase;
  if (changedMeanwhile('sprints') || !sprintsReady(rows, base) || fixed()) return;
  const body = { ...sprintsBody(rows), base: state.draftRead };
  say('');
  showRefusal(form, '');
  state.sprintRefused = null;
  try {
    const answer = await busyWith(() => confirmWrite({
      preview: () => preview(body),
      contentOf: reply => { const ask = sprintsConfirm(reply, rows, base); return ask && { title: t('settings.sprints.confirmTitle'), ...ask, yes: t('settings.remove') }; },
      ask: askYes,
      stale: () => changedOnServer('sprints'),
      write: () => write(body),
    }));
    if (answer) closeEditor(sprintsDone(answer));
    else { render(); focusEditor('sprints'); }
  } catch (error) {
    state.sprintRefused = sprintRefusal(error, rows);
    render();
    const now = panelForm('sprints') ?? form;
    if (!state.sprintRefused) { showRefusal(now, configRefusal(error)); return; }
    sprintNode(now, state.sprintRefused.key)?.querySelector(`[data-sprint-field="${state.sprintRefused.field === 'name' ? 'name' : 'start'}"]`)?.focus();
  }
}

/* ── 펴고 접기 · 초점 ─────────────────────────────────── */

const focusAction = (id, act) => rows.get(id)?.querySelector(`.role-line [data-act="${act}"]`)?.focus();

/* 줄 아래 판 펴기 · 접기(한 번에 하나, 설정 판과 함께 셈). 펴면 이름 칸(글을 골라 둠)이나 고른 동그라미로 초점 */
function togglePanel(id, kind) {
  const same = state.panel?.id === id && state.panel.kind === kind;
  state.panel = same ? null : { id, kind };
  if (!same) state.editor = null;
  say('');
  render();
  if (same) { focusAction(id, kind === 'blocked' ? 'remove' : kind); return; }
  const panel = rows.get(id)?.querySelector('.role-panel');
  const input = panel?.querySelector('input[type="radio"]:checked') ?? panel?.querySelector('input');
  input?.focus();
  if (input?.dataset.field) input.select();
}
function closePanel() {
  const { id, kind } = state.panel ?? {};
  state.panel = null;
  render();
  if (id) focusAction(id, kind === 'blocked' ? 'remove' : kind);
}
function openAdd() {
  state.adding = true;
  state.added = null;
  say('');
  render();
  el.add.querySelector('[data-field="id"]').focus();
}
function closeAdd() {
  state.adding = false;
  render();
  el.add.querySelector('button').focus();
}
function toggleMore(button) {
  state.more = !state.more;
  button.setAttribute('aria-expanded', String(state.more));
  el.more.querySelector('.more-list').hidden = !state.more;
}

/* 설정 판(칸 고치기 · 단계 이름) 펴기 · 접기: 칩을 다시 누르면 접음 */
function toggleEditor(kind) {
  if (state.editor === kind) closeEditor();
  else openEditor(kind);
}
/* 판 펴기(그사이 바뀐 뒤의 [다시 불러오기]도): 역할의 판은 닫고, 지금 칸 · 단계 · 스프린트로 적기 시작(판을 새로 그림), 첫 이름 칸으로 초점.
   스프린트가 없던 보드면 새 줄 하나를 더한 채로 엶 */
function openEditor(kind) {
  const now = settings();
  state.panel = null;
  state.editor = kind;
  state.sprintRefused = null;
  if (kind === 'sprints') {
    state.draftBase = plainSprints(sprintSource());
    state.draftRead = { sprints: state.draftBase };
    state.draft = sprintDraftOf(state.draftBase);
    if (!state.draft.length) state.draft = addSprint(state.draft, localDate());
  } else {
    state.draftBase = kind === 'columns' ? plainColumns(now.statuses) : plainLevels(now.levels);
    state.draftRead = kind === 'columns' ? { statuses: now.statuses } : { levels: now.levels };
    state.draft = kind === 'columns' ? draftOf(state.draftBase) : state.draftBase.map(level => (typeof level.name === 'string' ? level.name : ''));
  }
  el.panels[kind].replaceChildren();
  say('');
  render();
  el.panels[kind].querySelector('input:not(:disabled)')?.focus();
}
/* 판 접기: 끝난 한 줄이 있으면 그 판의 구역(칸과 끝난 일 · 스프린트) 아래에, 초점은 그 판을 연 칩 · 단추 */
function closeEditor(done = '') {
  const kind = state.editor;
  state.editor = null;
  state.draft = null;
  state.draftBase = null;
  state.draftRead = null;
  state.sprintRefused = null;
  render();
  if (done) say(done, kind === 'sprints' ? 'sprints' : 'columns');
  if (kind) el.chips[kind].focus();
}
/* 칸 판의 줄 모양을 바꾸고 다시 그림. 초점은 focus(새 줄들)가 고른 자리, 없으면 판의 첫 이름 칸 */
function reshape(draft, focus) {
  state.draft = draft;
  EDITORS.columns.draw();
  EDITORS.columns.check();
  const form = panelForm('columns');
  const target = focus(form);
  (target && !target.disabled ? target : form.querySelector('[data-col="name"]:not(:disabled)'))?.focus();
}
const rowNode = (form, key) => [...form.querySelectorAll('.col-row')].find(row => row.dataset.key === key);
/* 그 줄의 단추 하나: first 가 막혔으면 second */
const rowButton = (form, key, first, second) => {
  const [a, b] = [first, second].map(act => rowNode(form, key)?.querySelector(`[data-cfg="${act}"]`));
  return a && !a.disabled ? a : b;
};

/* 칸 판의 단추: 위로 · 아래로(같은 단추로 초점, 끝에 닿으면 반대쪽), 빼기(옮길 칸으로), 되살리기(빼기로), 칸 더하기(새 줄의 이름 칸으로) */
const COLUMN_ACTS = {
  up: key => reshape(moveColumn(state.draft, key, -1), form => rowButton(form, key, 'up', 'down')),
  down: key => reshape(moveColumn(state.draft, key, 1), form => rowButton(form, key, 'down', 'up')),
  remove: key => reshape(removeColumn(state.draft, key), form => rowNode(form, key)?.querySelector('[data-col="move"]')),
  restore: key => reshape(restoreColumn(state.draft, key), form => rowNode(form, key)?.querySelector('[data-cfg="remove"]')),
  'add-column': () => {
    const draft = addColumn(state.draft);
    const added = draft.find(row => isNew(row) && !state.draft.some(old => old.key === row.key));
    reshape(draft, form => rowNode(form, added.key)?.querySelector('[data-col="name"]'));
  },
};

/* 스프린트 판의 줄 모양을 바꾸고 다시 그림(적던 값은 판의 줄에 있음, 서버가 짚은 거절은 거둠). 초점은 focus(새 판)가 고른 자리 */
function reshapeSprints(rows, focus) {
  state.draft = rows;
  state.sprintRefused = null;
  EDITORS.sprints.draw();
  EDITORS.sprints.check();
  focus(panelForm('sprints'))?.focus();
}
/* 스프린트 판의 단추: 더하기(새 줄의 이름 칸으로), 빼기(되살리기로, 새 줄이 사라지면 그 자리의 다음 줄 · 없으면 더하기로), 되살리기(빼기로) */
const SPRINT_ACTS = {
  'add-sprint': () => {
    const rows = addSprint(state.draft, localDate());
    reshapeSprints(rows, form => sprintNode(form, rows.at(-1).key)?.querySelector('[data-sprint-field="name"]'));
  },
  'sprint-remove': key => {
    const at = state.draft.findIndex(row => row.key === key);
    const rows = removeSprint(state.draft, key);
    reshapeSprints(rows, form => sprintNode(form, key)?.querySelector('[data-cfg="sprint-restore"]')
      ?? sprintNode(form, rows[Math.min(at, rows.length - 1)]?.key)?.querySelector('input:not(:disabled), [data-cfg="sprint-restore"]')
      ?? form.querySelector('[data-cfg="add-sprint"]'));
  },
  'sprint-restore': key => reshapeSprints(restoreSprint(state.draft, key), form => sprintNode(form, key)?.querySelector('[data-cfg="sprint-remove"]')),
};

/* 설정 구역의 단추(data-cfg): 판 펴기 · 접기 · 다시 불러오기, 칸 판 · 스프린트 판의 줄 단추. 보내는 중 · 끊김 · 읽기만 되는 보드면 판 안의 단추는 안 먹음 */
function configClick(button) {
  const act = button.dataset.cfg;
  if (act === 'columns' || act === 'levels' || act === 'sprints') toggleEditor(act);
  else if (act === 'close-editor') closeEditor();
  else if (act === 'reload-editor' && state.editor) openEditor(state.editor);
  else if (Object.hasOwn(COLUMN_ACTS, act) && state.editor === 'columns' && !locked()) {
    say('');
    COLUMN_ACTS[act](button.closest('.col-row')?.dataset.key);
  } else if (Object.hasOwn(SPRINT_ACTS, act) && state.editor === 'sprints' && !fixed()) {
    say('');
    SPRINT_ACTS[act](button.closest('.sprint-row')?.dataset.key);
  }
}

/* 고르는 것이 바뀜: 언어 · 동그라미 · 켜고 끄기 · 고르는 상자는 바로 보냄, 칸 판의 종류(줄을 다시 그림) · 옮길 칸 */
function configChange(input) {
  const set = input.dataset.set;
  if (set === 'lang') changeLang(input);
  else if (set === 'approve') changeApprove(input);
  else if (set === 'ask') changeAsk(input);
  else if (set === 'number') changeNumber(input);
  else if (state.editor === 'columns' && input.dataset.col) {
    const key = input.closest('.col-row')?.dataset.key;
    if (input.dataset.col === 'kind') reshape(setColumn(state.draft, key, { kind: input.value }), form => rowNode(form, key)?.querySelector('[data-col="kind"]'));
    else if (input.dataset.col === 'move') { state.draft = setColumn(state.draft, key, { moveTo: input.value }); EDITORS.columns.check(); }
  }
}

/* 판에 적기: 적은 이름 · 날짜를 판의 줄에 두고 검사만(다시 그리지 않음: 적던 자리 · 한글 조합이 그대로). 스프린트 판은 서버가 짚은 거절을 거둠 */
const SPRINT_FIELDS = ['name', 'start', 'due'];
function configInput(form, input) {
  if (form.dataset.form === 'columns' && input.dataset.col === 'name') {
    state.draft = setColumn(state.draft, input.closest('.col-row').dataset.key, { name: input.value });
    EDITORS.columns.check();
  } else if (form.dataset.form === 'levels' && input.dataset.level !== undefined) {
    state.draft = state.draft.map((name, i) => (i === Number(input.dataset.level) ? input.value : name));
    EDITORS.levels.check();
  } else if (form.dataset.form === 'sprints' && SPRINT_FIELDS.includes(input.dataset.sprintField)) {
    const slot = input.dataset.sprintField;
    state.draft = setSprint(state.draft, input.closest('.sprint-row').dataset.key, { [slot]: input.value, ...(slot === 'name' && { typed: true }) });
    state.sprintRefused = null;
    EDITORS.sprints.check();
  }
}

/* 누르기 · 보내기 · 적기 · Esc: 쪽 하나에 묶음. 단추의 역할 번호는 data-id, 없으면 그 줄의 번호 */
root.addEventListener('click', event => {
  const button = event.target.closest('button[data-act]');
  if (!button || button.disabled) return;
  const id = button.dataset.id ?? button.closest('.role')?.dataset.id;
  const act = button.dataset.act;
  if (['rename', 'how', 'define'].includes(act)) togglePanel(id, act);
  else if (act === 'remove') askRemove(id);
  else if (act === 'close') closePanel();
  else if (act === 'add') openAdd();
  else if (act === 'add-close') closeAdd();
  else if (act === 'host') hostRole(id, button.dataset.host);
  else if (act === 'more') toggleMore(button);
});
root.addEventListener('click', event => {
  const button = event.target.closest('button[data-cfg]');
  if (button && !button.disabled && state.data) configClick(button);
});
root.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target;
  const id = form.closest('.role')?.dataset.id;
  if (form.dataset.form === 'add') addRole(form);
  else if (form.dataset.form === 'rename') renameRole(form, id);
  else if (form.dataset.form === 'define') defineRole(form, id);
  else if (form.dataset.form === 'how') hostRole(id, form.querySelector('input[type="radio"]:checked')?.value || null, form);
  else if (form.dataset.form === 'columns') saveColumns(form);
  else if (form.dataset.form === 'levels') saveLevels(form);
  else if (form.dataset.form === 'sprints') saveSprints(form);
});
root.addEventListener('input', event => {
  const form = event.target.closest('form');
  if (!form || !state.data) return;
  showRefusal(form, '');
  const role = roleById(form.closest('.role')?.dataset.id);
  if (form.dataset.form === 'add') checkAdd();
  else if (form.dataset.form === 'rename' && role) checkRename(form, role);
  else if (form.dataset.form === 'define' && role) checkDefine(form, role);
  else if (form.dataset.form === 'how' && role) checkHow(form, role);
  else if (state.editor === form.dataset.form) configInput(form, event.target);
});
root.addEventListener('change', event => {
  if (state.data) configChange(event.target);
});
root.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || event.isComposing) return;
  if (event.target.closest('.role-panel')) { event.preventDefault(); closePanel(); }
  else if (event.target.closest('.add-form')) { event.preventDefault(); closeAdd(); }
  else if (event.target.closest('.cfg-editor')) { event.preventDefault(); closeEditor(); }
});

/* ── 서버 읽기 · 시작 ─────────────────────────────────── */

/* 보드 한 판과 설정 다시 읽기. 처음에 못 읽으면 그 까닭 한 줄 */
async function reload() {
  let data;
  let config;
  try {
    [data, config] = await Promise.all([api.getBoard(), readConfig()]);
    if (!config?.lastChange) await readChanges();
  } catch (error) {
    if (!state.data) root.innerHTML = `<p class="settings-wait">${escapeHtml(error.message)}</p>`;
    else showError(error);
    return;
  }
  setBoardLang(data);
  const first = !state.data;
  state.data = data;
  state.config = config;
  render();
  if (first) goToSprints();
}

/* 다른 화면의 고르는 창 아래 '스프린트 더하기 · 고치기 ›'(주소 #sprints)로 오면 스프린트 구역으로 가서 그 구역의 단추로 초점
   (쪽은 보드를 읽은 뒤에 그려져 브라우저가 # 자리를 못 찾음. 담당별의 #how- 와 같은 길) */
function goToSprints() {
  if (location.hash !== '#sprints' || !el || el.sprints.hidden) return;
  el.sprints.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  el.chips.sprints.focus({ preventScroll: true });
}
addEventListener('hashchange', () => { if (state.data) goToSprints(); });
/* 설정 읽기: GET /api/config 가 없는 옛 서버(not_found)면 null(새 구역은 보기만). 옛 서버는 다시 이어질 때까지 묻지 않음 */
let probeConfig = true;
async function readConfig() {
  if (state.oldServer && !probeConfig) return null;
  probeConfig = false;
  try {
    const config = await api.getConfig();
    state.oldServer = false;
    return config;
  } catch (error) {
    if (error.code !== 'not_found') throw error;
    state.oldServer = true;
    return null;
  }
}
/* 설정 바꿈 모으기(설정 답에 lastChange 가 없는 서버): 지난번에 읽은 뒤의 기록만 읽어 묶음마다 마지막 바꿈을 이어 모음 */
async function readChanges() {
  const events = await api.getEventsAfter(state.eventSeq);
  state.eventSeq = events.reduce((last, event) => Math.max(last, Number(event?.seq) || 0), state.eventSeq);
  state.changes = foldChanges(state.changes, events);
}
const scheduleReload = api.batchReads(reload);

// 첫 그리기 전에 정적 글을 채움(보드 답이 오면 그 보드의 언어로 맞춤)
bootLang();

/* 맨 위 막대: 보고 있는 카드 · 안 읽은 댓글은 그 티켓의 상세로. 듣는 대화가 바뀌면 대화 자리를 바로 그리고 쌓인 글 수를 다시 읽음.
   실시간 줄이 끊기면 바꾸는 단추를 막음. 다시 이어지면 설정 읽기를 다시 물음(옛 서버를 새로 띄웠으면 새 구역이 바로 열림) */
const cards = () => boardCards(state.data?.tickets ?? []);
const topbar = mountTopbar({
  board: () => state.data,
  unread: () => cards().reduce((sum, card) => sum + countOf(card.unread), 0),
  onViewing: id => location.assign(api.detailUrl(id)),
  onUnread: () => { const card = cards().find(c => countOf(c.unread) > 0); if (card) location.assign(api.detailUrl(card.id)); },
  reload: scheduleReload,
  onListeners: () => { render(); scheduleReload(); },
  onLive: live => {
    if (live && !state.live) probeConfig = true;
    state.live = live;
    render();
  },
});
reload();
