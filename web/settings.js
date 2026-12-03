/* openticket 보드 설정 쪽(settings.html, 맨 위 막대의 톱니 단추로 옴).
   역할 구역: 살아 있는 AI 역할이 하나면 'AI 하나'의 모습(이름 바꾸기 · 역할 더하기만), 둘 이상이면 역할마다 이름 바꾸기 · 어떻게 받나 · 빼기와 '더 알아보기'.
   역할마다 이름 아래 흐린 한 줄(역할 정의 · 하는 일)과 [고치기](칸 둘). 더하기 폼에도 같은 칸 둘.
   더하면 폼 자리에 다음 걸음 상자(대신 받기 먼저, 새 대화의 한 줄 다음). 빼기는 확인 창(넘어갈 카드 · 물음, 넘겨받을 역할).
   칸과 끝난 일은 보기만. 바꾸기는 서버의 POST /api/people(사람 me 로), 되면 답의 참여자로 바로 그리고 실시간 줄의 설정 바뀜으로 다시 읽음.
   서버와 이어지지 않으면 바꾸는 단추를 막고 한 줄. 미리 검사 · 셈 · 까닭의 글은 roles.js, 화면 글은 언어 묶음(settings.*) */
import * as api from './api.js';
import { mountTopbar } from './topbar.js';
import { personOf, boardCards, statusesOf, seatOf, seatText, listenLine, placeOf, countOf, ownEntry } from './model.js';
import {
  layerOf, idProblem, nameProblem, addProblem, nameLength, revivedRole, sameInitialOf, hostChoices, suggestHost,
  removeProblem, handoverOf, removeWhat, problemText, refusalText, fieldValue, harnessName, harnessProblem, aboutProblem, NAME_MAX,
} from './roles.js';
import { escapeHtml, ICON, showError, setHtml, copyLineHtml, safely } from './ui.js';
import { bootLang, setBoardLang, t, currentLang } from './i18n.js';

/* 줄의 단추 이름(층 1 은 이름 바꾸기만, 층 2 는 어떻게 받나 · 빼기도), 더 알아보기의 네 줄 [이름, 글], 끝난 일의 확인 방식 */
const ACTION_TEXT = { rename: 'settings.rename', how: 'settings.how' };
const MORE_LINES = [
  ['settings.more.one.label', 'settings.more.one'],
  ['settings.more.split.label', 'settings.more.split'],
  ['settings.more.each.label', 'settings.more.each'],
  ['settings.more.send.label', 'settings.more.send'],
];
const APPROVE_TEXT = { ask: 'word.approve.ask', notify: 'word.approve.notify', off: 'word.approve.off' };
const approveText = mode => { const key = ownEntry(APPROVE_TEXT, mode); return key ? t(key) : mode; };

const root = document.getElementById('settings');
const rows = new Map();  // 역할 번호 → 줄 노드(다시 그려도 펼친 판 · 적던 글 · 초점이 남게)
let el = null;           // 틀의 자리들(처음 읽은 뒤 한 번 만듦)
let uid = 0;             // 판 안의 칸 id(역할 번호는 손으로 적은 꼴일 수 있어 id 에 안 씀)

/* 화면 상태: 서버가 준 보드 한 판(data) + 이 쪽에서만 쓰는 것 */
const state = {
  data: null,      // GET /api/board 의 data
  live: true,      // 실시간 줄이 이어져 있나(끊기면 바꾸는 단추를 막음)
  busy: false,     // 서버에 보내는 중
  panel: null,     // 펼친 줄 아래 판 {id, kind: 'rename' | 'how' | 'blocked'}
  adding: false,   // 역할 더하기 폼을 폈나
  added: null,     // 다음 걸음 상자: 방금 더한 {id}
  more: false,     // 더 알아보기를 폈나
};

/* 보드 데이터 읽기 도우미 */
const person = id => personOf(id, state.data?.people);
const aiRoles = () => (state.data?.people ?? []).filter(p => p.kind === 'ai' && !p.handover);
const roleById = id => aiRoles().find(p => p.id === id) ?? null;
const names = ids => ids.map(id => person(id).name);
const hostedNames = id => names(hostChoices({ role: id, people: state.data.people }).hosted);
const locked = () => !state.live || state.busy;

/* ── 그리기 ───────────────────────────────────────────── */

/* 틀: 쪽 머리(제목 · 한 줄 · 끊김 줄), 역할 구역(머리 글 · 줄 목록 · 끝난 일 한 줄 · 다음 걸음 · 더하기 · 더 알아보기), 칸과 끝난 일.
   언어가 바뀌면 다시 세움(줄 노드는 그대로 다시 꽂힘, 펼친 더하기 폼은 새로 만듦) */
function build() {
  root.innerHTML = `
    <header class="settings-head">
      <h2 class="settings-title">${escapeHtml(t('settings.title'))}</h2>
      <p class="settings-lead">${escapeHtml(t('settings.lead'))}</p>
      <p class="settings-offline" role="status" hidden>${escapeHtml(t('settings.offline'))}</p>
    </header>
    <section class="settings-box" aria-labelledby="roles-title">
      <h3 class="box-title" id="roles-title">${escapeHtml(t('settings.roles'))}</h3>
      <div class="box-lead"></div>
      <ul class="role-list"></ul>
      <p class="role-done" role="status"></p>
      <div class="role-next" role="group" aria-labelledby="next-title" hidden></div>
      <div class="role-add"></div>
      <div class="role-more" hidden>
        <button class="fold-btn" type="button" data-act="more" aria-expanded="${state.more}" aria-controls="more-list">${ICON.chevron}${escapeHtml(t('settings.more'))}</button>
        <ul class="more-list" id="more-list"${state.more ? '' : ' hidden'}>${MORE_LINES.map(([label, text]) => `<li><b>${escapeHtml(t(label))}:</b> ${escapeHtml(t(text))}</li>`).join('')}</ul>
      </div>
    </section>
    <section class="settings-box" aria-labelledby="columns-title">
      <h3 class="box-title" id="columns-title">${escapeHtml(t('settings.columns'))}</h3>
      <dl class="facts"></dl>
      <p class="box-note">${escapeHtml(t('settings.columns.note'))}</p>
    </section>`;
  const $ = selector => root.querySelector(selector);
  el = { lang: currentLang(), offline: $('.settings-offline'), lead: $('.box-lead'), list: $('.role-list'), done: $('.role-done'), next: $('.role-next'), add: $('.role-add'), more: $('.role-more'), facts: $('.facts') };
}

/* 쪽은 조각마다 그림: 보드의 값 하나로 한 조각이 던져도 다른 조각은 그려지게 */
function render() {
  if (!state.data) return;
  if (el?.lang !== currentLang()) build();
  const layer = layerOf(state.data.people);
  el.offline.hidden = state.live;
  for (const draw of [() => renderRoles(layer), renderNext, renderAdd, renderFacts, () => topbar.render()]) safely(draw);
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
/* 새 대화로 듣게 하기: 폴더 · Claude Code · 넣을 한 줄과 복사. 번호 · 이름이 받는 꼴이 아니면(listenLine) 없음 */
const newTalkHtml = (name, id) => {
  const line = listenLine(name, id);
  const project = placeOf(state.data)?.project;
  return line ? `<p><b>${escapeHtml(t('settings.newTalk.label'))}</b> ${escapeHtml(t(project ? 'settings.newTalk.folder' : 'settings.newTalk', { project }))}</p>${copyLineHtml(line)}` : '';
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
/* 끝난 일 한 줄(역할 목록 아래): 이름을 바꿨어요, OO를 뺐어요 … 다음 일을 시작하면 지움 */
const say = text => { el.done.textContent = text; };

/* 이름 바꾸기 검사: 빈 칸이면 글 없이 단추만 막음, 넘치면 까닭. 이름이 그대로면 [저장]을 막음 */
function checkRename(form, role) {
  const input = form.querySelector('[data-field="name"]');
  const problem = nameProblem(input.value);
  const count = nameLength(input.value);
  showLine(input, problem && input.value.trim() ? problemText(problem, { count }) : '', `${count}/${NAME_MAX}`);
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

/* 더하기 검사(서버와 같은 규칙): 칸마다 까닭이나 안내. 뺀 역할과 같은 번호면 되살린다는 안내. 번호 · 이름이 빈 칸이면 글 없이 단추만 막음,
   역할 정의 · 하는 일은 없어도 됨. 칸에 까닭이 서면 폼 아래 서버의 거절 줄은 거둠(다른 곳에서 같은 번호를 더해 거절된 뒤 다시 읽으면 칸이 같은 까닭을 말함) */
function checkAdd() {
  const form = el.add.querySelector('form');
  const idInput = form.querySelector('[data-field="id"]');
  const nameInput = form.querySelector('[data-field="name"]');
  const idIssue = idProblem(idInput.value, state.data.people);
  const revived = idIssue ? null : revivedRole(idInput.value, state.data.people);
  showLine(idInput, idIssue && idInput.value ? problemText(idIssue, { id: idInput.value }) : '', revived ? t('settings.revive', { name: revived.name }) : t('settings.id.hint'));
  const nameIssue = nameProblem(nameInput.value);
  showLine(nameInput, nameIssue && nameInput.value.trim() ? problemText(nameIssue, { count: nameLength(nameInput.value) }) : '', t('settings.name.hint'));
  const { issue: defIssue } = checkDefFields(form);
  if (idIssue || nameIssue || defIssue) showRefusal(form, '');
  form.querySelector('[type="submit"]').disabled = Boolean(idIssue || nameIssue || defIssue) || locked();
}

/* 칸과 끝난 일(보기만): 상태 칸 이름(설정 차례), 끝난 일의 확인 방식 */
function renderFacts() {
  const mode = state.data.notices?.approveDone ?? 'ask';
  setHtml(el.facts, `
    <div><dt>${escapeHtml(t('settings.statuses'))}</dt><dd>${escapeHtml(statusesOf(state.data).map(status => status.name).join(' · '))}</dd></div>
    <div><dt>${escapeHtml(t('settings.approve'))}</dt><dd>${escapeHtml(approveText(mode))}</dd></div>`);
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
  if (addProblem({ id, name, harness, about, people: state.data.people }) || locked()) return;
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
  if (nameProblem(name) || locked()) return;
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

/* ── 펴고 접기 · 초점 ─────────────────────────────────── */

const focusAction = (id, act) => rows.get(id)?.querySelector(`.role-line [data-act="${act}"]`)?.focus();

/* 줄 아래 판 펴기 · 접기(한 번에 하나). 펴면 이름 칸(글을 골라 둠)이나 고른 동그라미로 초점 */
function togglePanel(id, kind) {
  const same = state.panel?.id === id && state.panel.kind === kind;
  state.panel = same ? null : { id, kind };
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
root.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target;
  const id = form.closest('.role')?.dataset.id;
  if (form.dataset.form === 'add') addRole(form);
  else if (form.dataset.form === 'rename') renameRole(form, id);
  else if (form.dataset.form === 'define') defineRole(form, id);
  else if (form.dataset.form === 'how') hostRole(id, form.querySelector('input[type="radio"]:checked')?.value || null, form);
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
});
root.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || event.isComposing) return;
  if (event.target.closest('.role-panel')) { event.preventDefault(); closePanel(); }
  else if (event.target.closest('.add-form')) { event.preventDefault(); closeAdd(); }
});

/* ── 서버 읽기 · 시작 ─────────────────────────────────── */

/* 보드 한 판 다시 읽기. 처음에 못 읽으면 그 까닭 한 줄 */
async function reload() {
  let data;
  try {
    data = await api.getBoard();
  } catch (error) {
    if (!state.data) root.innerHTML = `<p class="settings-wait">${escapeHtml(error.message)}</p>`;
    else showError(error);
    return;
  }
  setBoardLang(data);
  state.data = data;
  render();
}
const scheduleReload = api.batchReads(reload);

// 첫 그리기 전에 정적 글을 채움(보드 답이 오면 그 보드의 언어로 맞춤)
bootLang();

/* 맨 위 막대: 보고 있는 카드 · 안 읽은 댓글은 그 티켓의 상세로. 듣는 대화가 바뀌면 대화 자리를 바로 그리고 쌓인 글 수를 다시 읽음.
   실시간 줄이 끊기면 바꾸는 단추를 막음 */
const cards = () => boardCards(state.data?.tickets ?? []);
const topbar = mountTopbar({
  board: () => state.data,
  unread: () => cards().reduce((sum, card) => sum + countOf(card.unread), 0),
  onViewing: id => location.assign(api.detailUrl(id)),
  onUnread: () => { const card = cards().find(c => countOf(c.unread) > 0); if (card) location.assign(api.detailUrl(card.id)); },
  reload: scheduleReload,
  onListeners: () => { render(); scheduleReload(); },
  onLive: live => { state.live = live; render(); },
});
reload();
