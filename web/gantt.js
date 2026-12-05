/* openticket 일정 화면(보기 전용).
   GET /api/board 의 티켓 전부를 마일스톤 › epic › feature › task 나무로 펴고(상위는 parent, 단계 차례는 설정의 levels),
   날짜 판 위에 막대로 그림. 막대는 그 티켓의 start · due(상위도 파일에 적힌 기간 그대로, 하위에서 셈하지 않음).
   위의 칩 넷(전체 · 남은 일 · 끝난 일 · 마감 지남)으로 줄을 거름: 고른 것은 주소의 ?show= 에 남고, 맞는 줄과 그 위 상위 줄(맥락)만 그림.
   칩 앞의 스프린트 고르기(sprint-pick.js, 스프린트가 있는 보드만)로 고른 스프린트의 task 와 그 위 상위 줄만 남기고(상태와 함께 걸림, 주소 ?sprint=),
   그 스프린트의 기간을 날짜 쪽에 띠로 보임.
   줄을 누르면 가리키기(PUT /api/pointer), 두 번 누르면 상세. 실시간 줄(SSE)이 오면 다시 읽어 그림 */
import * as api from './api.js';
import { localDate, personOf, kindOf, statusName, shortDate, countOf, isoDate, levelNameOf, SHOWS, showOf, showUrl, keepInTree, sprintsOf, sprintPick, sprintUrl, sprintWhen, inSprint } from './model.js';
import { mountTopbar } from './topbar.js';
import { mountSprintPick } from './sprint-pick.js';
import { setupThread, toggleThread, threadId, threadEvent, placeThread } from './thread.js';
import { whoIsAt, paintPresence, paintPin, pointTo } from './marks.js';
import { escapeHtml, ICON, setHtml, showError, replay, reduceMotion, safely, mountChipRow } from './ui.js';
import { bootLang, setBoardLang, t, monthDay, monthName, weekdayName, currentLang } from './i18n.js';

const $ = selector => document.querySelector(selector);
const scroller = $('#scroller');
const plot = $('#plot');
const rowsEl = $('#rows');

/* 날짜 셈: 'YYYY-MM-DD' 는 UTC 자정으로 읽혀 날 번호(1970-01-01 부터)로 셈. 서머타임에도 하루는 하루 */
const DAY_MS = 86400000;
const dayNo = date => Date.parse(date) / DAY_MS;
const dateOf = n => new Date(n * DAY_MS).toISOString().slice(0, 10);
const weekdayOf = n => new Date(n * DAY_MS).getUTCDay();

/* 화면 상태: 서버가 준 보드 한 판(data) + 이 화면에서만 쓰는 것 */
const state = {
  data: null,        // GET /api/board 의 data: {levels, statuses, people, notices, tickets, pointer, listeners, myTurnCount, reportCount, lastSeq}
  kids: new Map(),   // 상위 번호(맨 위는 null) → 놓는 차례대로 하위 티켓들
  range: null,       // 보이는 기간 {first: 첫날 번호, days: 날 수, today: 오늘 칸}
  folded: new Set(), // 접은 상위 일
  byId: new Map(),   // 번호 → 보관 안 한 티켓(그릴 때마다 새로 만듦)
  show: showOf(location.search), // 상태로 거르기(SHOWS 가운데 하나, 주소 ?show=)
  keep: null,        // 거르는 중에 남긴 번호들(맞는 티켓 + 맥락). 전체면 null
};

/* 보드 데이터 읽기 도우미. 보관한 티켓은 일정에서 뺌.
   스프린트는 주소의 ?sprint= 로 고른 것(처음 값은 오늘이 든 스프린트, 없으면 전체. 스프린트가 없는 보드는 늘 전체) */
const liveTickets = () => (state.data?.tickets ?? []).filter(ticket => !ticket.archivedAt);
const sprints = () => sprintsOf(state.data);
const sprintNow = () => sprintPick(location.search, sprints(), localDate());
const pickedSprint = () => sprints().find(sprint => sprint.id === sprintNow()) ?? null;
const ticketById = id => state.byId.get(id);
const person = id => personOf(id, state.data?.people);
const levelName = id => levelNameOf(state.data, id);
const isDone = ticket => kindOf(state.data, ticket.status) === 'done';
const rowNode = id => rowsEl.querySelector(`.row[data-id="${CSS.escape(id)}"]`);
const pinHost = row => row.querySelector('.span') ?? row.querySelector('.name-box');
const pinOf = id => { const row = rowNode(id); return row && pinHost(row).querySelector(':scope > .pin'); };

/* ── 셈: 나무 · 기간 · 막대 ─────────────────────────────── */

/* 나무: 상위(parent)로 이음. 같은 상위 아래는 시작 날짜 순(날짜 없으면 뒤), 맨 위는 단계 차례(levels) 순.
   상위가 없거나 보관됐으면 맨 위로 */
function buildTree(tickets, levels) {
  const ids = new Set(tickets.map(ticket => ticket.id));
  const rank = level => levels.findIndex(item => item.id === level);
  const byStart = (a, b) => (a.start ?? '9999').localeCompare(b.start ?? '9999') || (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id, 'en', { numeric: true });
  const kids = new Map();
  for (const ticket of tickets) {
    const parent = ids.has(ticket.parent) ? ticket.parent : null;
    if (!kids.has(parent)) kids.set(parent, []);
    kids.get(parent).push(ticket);
  }
  for (const [parent, list] of kids) list.sort(parent ? byStart : (a, b) => rank(a.level) - rank(b.level) || byStart(a, b));
  return kids;
}

/* 보이는 기간: 티켓 날짜(스프린트가 있으면 그 기간도: 어느 스프린트를 골라도 머리가 그대로)의 처음 ~ 끝에 앞 2일 · 뒤 4일 여유. 처음 열면 오늘이 보여야 해서 오늘도 담음. 짧아도 2주.
   날짜 꼴이 아니거나 달력에 없는 값은 날짜 없음으로 셈(기간이 NaN 이 되어 화면이 멈추지 않게).
   날짜 칸은 하루에 하나라 기간이 CUT_YEARS 년을 넘으면(손으로 고친 파일의 아주 넓은 기간) 오늘이 가운데 오게 그만큼만 보임(cut) */
const CUT_YEARS = 10;
const MAX_DAYS = Math.ceil(CUT_YEARS * 365.25);
function rangeOf(tickets, today) {
  const days = tickets.flatMap(ticket => [isoDate(ticket.start), isoDate(ticket.due)]).filter(Boolean).map(dayNo);
  let first = Math.min(today, ...days) - 2;
  let last = Math.max(today, ...days, first + 9) + 4;
  const cut = last - first + 1 > MAX_DAYS;
  if (cut) {
    first = Math.min(Math.max(first, today - Math.floor(MAX_DAYS / 2)), last - MAX_DAYS + 1);
    last = first + MAX_DAYS - 1;
  }
  return { first, days: last - first + 1, today: today - first, cut };
}

/* 잘린 기간 안으로(cut 일 때): 시작 칸 from(0 부터) · 날 수 span · 지남 빗금 over 를 0 ~ days 칸 안으로.
   기간 밖에 있는 막대는 가까운 끝에 하루짜리로 남음(기간 밖에 일이 있다는 것은 보이게) */
function clipBar(from, span, over, days) {
  const start = Math.min(Math.max(from, 0), days - 1);
  const end = Math.min(Math.max(from + span, start + 1), days);
  return [start, end - start, Math.max(Math.min(from + span + over, days) - end, 0)];
}

/* 마감 지남: 끝나지 않았고(끝남 종류의 칸이 아님) 마감이 오늘(날 번호)보다 앞이면 지난 날 수, 아니면 0.
   막대의 빨간 빗금과 '마감 지남' 칩이 같은 셈 */
function lateDays(ticket, today) {
  const dueOn = isoDate(ticket.due);
  return !isDone(ticket) && dueOn && dayNo(dueOn) < today ? today - dayNo(dueOn) : 0;
}

/* 막대: 시작 ~ 마감(한쪽만 있으면 그날 하루). 날짜가 둘 다 없으면(날짜 꼴이 아닌 값도) null. late 는 마감이 지난 날 수 */
function barOf(ticket, today) {
  const [startOn, dueOn] = [isoDate(ticket.start), isoDate(ticket.due)];
  const start = startOn ?? dueOn;
  const due = dueOn ?? startOn;
  if (!start) return null;
  return { start, due, late: lateDays(ticket, today) };
}

/* 상태로 거르기(칩 차례는 SHOWS): 맞는 티켓(today 는 오늘의 날 번호), 칩 글 · 읽어 주는 이름(건수까지) · 남은 줄이 없을 때의 글 */
const SHOW = {
  all: { match: () => true, label: 'gantt.show.all', aria: 'gantt.show.allAria', empty: 'gantt.empty' },
  open: { match: ticket => !isDone(ticket), label: 'gantt.show.open', aria: 'gantt.show.openAria', empty: 'gantt.empty.open' },
  done: { match: ticket => isDone(ticket), label: 'gantt.show.done', aria: 'gantt.show.doneAria', empty: 'gantt.empty.done' },
  late: { match: (ticket, today) => lateDays(ticket, today) > 0, label: 'gantt.show.late', aria: 'gantt.show.lateAria', empty: 'gantt.empty.late' },
};
/* 오늘의 날 번호(보이는 기간을 셀 때의 오늘: 막대와 같은 날) */
const todayNo = () => state.range.first + state.range.today;

/* 나무를 위에서부터 펼친 줄 목록. 접힌 상위 일의 하위는 뺌(all 이면 다 넣음).
   keep 이 있으면(상태로 거르는 중) 그 안의 티켓만: 맞는 티켓과 그 위 상위 일이라 나무가 끊기지 않음.
   상위 일의 모양(isGroup)은 거르기와 상관없이, 접기 단추(canFold)는 남은 하위가 있을 때만 */
function treeRows(all = false, keep = null) {
  const rows = [];
  const walk = (parent, depth) => {
    for (const ticket of state.kids.get(parent) ?? []) {
      if (keep && !keep.has(ticket.id)) continue;
      const isGroup = state.kids.has(ticket.id);
      const canFold = isGroup && (!keep || state.kids.get(ticket.id).some(kid => keep.has(kid.id)));
      rows.push({ ticket, depth, isGroup, canFold });
      if (canFold && (all || !state.folded.has(ticket.id))) walk(ticket.id, depth + 1);
    }
  };
  walk(null, 0);
  return rows;
}

/* 접힌 상위 일 안에 있는 티켓은 가장 바깥의 접힌 상위 줄로 대신 보임 */
function shownAs(id) {
  const ticket = ticketById(id);
  if (!ticket) return null;
  const chain = [...(ticket.path ?? []), id];
  return chain.find((ancestor, i) => i < chain.length - 1 && state.folded.has(ancestor)) ?? id;
}

/* ── 그리기 ───────────────────────────────────────────── */

/* 쪽 그리기: 나무 · 기간과 머리, 거르는 줄, 줄, 스프린트 띠, 맨 위 막대를 조각마다(보드의 값 하나로 한 조각이 던져도 다른 조각은 그려지게) */
function render() {
  if (!state.data) return;
  safely(() => {
    const tickets = liveTickets();
    state.byId = new Map(tickets.map(ticket => [ticket.id, ticket]));
    state.kids = buildTree(tickets, state.data.levels);
    // 머리(달 · 요일 글)는 기간이나 언어가 바뀔 때만 다시 세움
    const range = { ...rangeOf([...tickets, ...sprints()], dayNo(localDate())), lang: currentLang() };
    if (JSON.stringify(range) !== JSON.stringify(state.range)) {
      state.range = range;
      buildFrame();
    }
  });
  safely(renderShows);
  safely(renderRows);
  safely(renderBand);
  safely(() => topbar.render());
}

/* 상태로 거르는 줄: 스프린트 고르기(스프린트가 있는 보드만) + 칩 넷과 그 수(보관 안 한 티켓 전부, 모든 단계. 스프린트를 골랐으면 그 스프린트의 task).
   하나만 고름, 고른 칩은 주색 바탕. 마감 지남의 수는 1건부터 알림 빨강. 읽어 주는 이름은 건수까지 */
function renderShows() {
  const pick = sprintNow();
  const list = sprints();
  const tickets = liveTickets().filter(ticket => inSprint(ticket, pick, list));
  const today = todayNo();
  paintShows(picker.html() + SHOWS.map(show => {
    const { match, label, aria } = SHOW[show];
    const n = tickets.filter(ticket => match(ticket, today)).length;
    const on = state.show === show;
    return `<button class="group${on ? ' is-on' : ''}" type="button" data-show="${show}" aria-pressed="${on}" aria-label="${escapeHtml(t(aria, { n }))}">${escapeHtml(t(label))}<b${show === 'late' && n ? ' class="is-late"' : ''}>${n}</b></button>`;
  }).join(''));
  picker.render();
}

/* 고른 스프린트의 기간 띠: 날짜 쪽의 그 날들(머리부터 판 끝까지). 전체 · 스프린트 없는 일이면 숨김. 잘린 기간(cut)이면 보이는 날 안으로 */
function renderBand() {
  const band = $('#band');
  const sprint = pickedSprint();
  const { first, days } = state.range;
  const from = sprint ? Math.max(dayNo(sprint.start) - first, 0) : 0;
  const to = sprint ? Math.min(dayNo(sprint.due) - first + 1, days) : 0;
  band.hidden = to <= from;
  band.style.setProperty('--from', from);
  band.style.setProperty('--len', Math.max(to - from, 0));
}

/* 머리(달 · 날짜)와 날짜 바탕. 날짜 칸 수는 보이는 기간에서 정함. 기간을 잘랐으면 기간 글 뒤에 한마디 */
function buildFrame() {
  const { first, days, today, cut } = state.range;
  const numbers = Array.from({ length: days }, (_, i) => first + i);
  const isWeekend = n => [0, 6].includes(weekdayOf(n));
  const first10 = dateOf(first);
  const last10 = dateOf(first + days - 1);
  const label = date => (first10.slice(0, 4) === last10.slice(0, 4) ? monthDay(date) : date);
  $('#chart').style.setProperty('--days', days);
  $('#range').textContent = `${label(first10)}${t('word.rangeSep')}${label(last10)}${cut ? ` · ${t('gantt.range.cut', { years: CUT_YEARS })}` : ''}`;
  $('#range').classList.toggle('is-cut', cut);
  $('#days').innerHTML = numbers.map((n, i) =>
    `<i class="${[isWeekend(n) && 'is-weekend', i === today && 'is-today'].filter(Boolean).join(' ')}"></i>`).join('');
  const months = [];
  numbers.forEach((n, i) => {
    const month = dateOf(n).slice(0, 7);
    if (months.at(-1)?.month === month) months.at(-1).span += 1;
    else months.push({ month, from: i, span: 1 });
  });
  $('#head-dates').innerHTML =
    months.map(m => `<div class="month" style="grid-column:${m.from + 1} / span ${m.span}"><span>${escapeHtml(monthName(Number(m.month.slice(5))))}</span></div>`).join('')
    + numbers.map((n, i) => {
      const classes = ['date', isWeekend(n) && 'is-weekend', i === today && 'is-today'].filter(Boolean).join(' ');
      return `<div class="${classes}" style="grid-column:${i + 1}"><small>${i === today ? escapeHtml(t('gantt.today.mark')) : escapeHtml(weekdayName(weekdayOf(n)))}</small><b>${Number(dateOf(n).slice(8))}</b></div>`;
    }).join('');
}

/* 줄을 다시 그림(줄 글이 지난번과 같으면 다시 쓰지 않음: 티켓이 많을 때 통째로 다시 그리는 비용이 큼).
   거르는 중이면(상태 · 스프린트, 둘이면 둘 다 맞는 것) 맞는 줄과 그 위 상위 줄만 남기고, 맞지 않는 상위 줄은 맥락(제목을 보조 글자로).
   남은 줄이 없으면 그 거르기의 빈 자리 글(상태가 전체면 스프린트의 빈 자리 글). 초점이 줄 안에 있었으면 같은 자리로 돌려 둠 */
function renderRows() {
  const active = document.activeElement;
  const focusId = rowsEl.contains(active) ? active.closest('.row')?.dataset.id : null;
  const onFold = active?.classList?.contains('fold');
  const { match: matchShow, empty } = SHOW[state.show];
  const today = todayNo();
  const pick = sprintNow();
  const list = sprints();
  const match = ticket => matchShow(ticket, today) && inSprint(ticket, pick, list);
  state.keep = state.show === 'all' && pick === 'all' ? null : keepInTree(state.kids, match);
  const rows = treeRows(false, state.keep).map(row => ({ ...row, context: Boolean(state.keep) && !match(row.ticket) }));
  const emptyKey = state.show === 'all' && pick !== 'all' ? 'gantt.empty.picked' : empty;
  setHtml(rowsEl, rows.length ? rows.map(rowHtml).join('') : `<p class="rows-note">${escapeHtml(t(emptyKey))}</p>`);
  renderPresence();
  renderPins();
  placeThread();
  const row = focusId && rowNode(focusId);
  if (row) (onFold ? row.querySelector('.fold') : row)?.focus({ preventScroll: true });
}

/* 막대 옆 글: 끝났으면 끝남 칸의 이름("끝남"), 아니면 진행 · 마감 지남 · 사람 확인 칸의 이름("확인 필요"). 담당 이름은 좁은 창에서만 보임 */
function noteHtml(ticket, late, owner) {
  const ownerHtml = owner ? `<span class="note-owner">${escapeHtml(owner.name)}</span>` : '';
  const name = escapeHtml(statusName(state.data, ticket.status));
  if (isDone(ticket)) return `<span class="done">${ICON.check}${name}</span>${ownerHtml}`;
  const ratio = countOf(ticket.stepsTotal) ? `<span>${countOf(ticket.stepsDone)}/${countOf(ticket.stepsTotal)}</span>` : '';
  const lateHtml = late ? `<span class="late">${escapeHtml(t('due.late', { n: late }))}</span>` : '';
  const flag = kindOf(state.data, ticket.status) === 'review' ? `<span class="flag">${name}</span>` : '';
  return ratio + lateHtml + flag + ownerHtml;
}

/* 줄 하나: 이름 칸(접기 단추 · 단계 · 번호 · 담당 · 제목) + 막대 자리(막대 · 꼬리표 · 옆 글 · 마일스톤 목표).
   마감 지남의 빨간 빗금은 task 막대에만(상위 막대는 옆 글로만 알림). 접기 단추는 접을 하위가 남은 줄에만(canFold), 맥락 줄은 is-context */
function rowHtml({ ticket, depth, isGroup, canFold, context }) {
  const { first, today } = state.range;
  const folded = state.folded.has(ticket.id);
  const level = levelName(ticket.level);
  const owner = ticket.owner ? person(ticket.owner) : null;
  const bar = barOf(ticket, first + today);
  const note = noteHtml(ticket, bar?.late ?? 0, owner);
  const short = shortDate;
  const dates = bar ? `${short(bar.start)}${t('word.rangeSep')}${short(bar.due)}` : t('gantt.noDate');
  const isGoal = ticket.level === state.data.levels[0]?.id && isoDate(ticket.due);
  const goal = isGoal ? t('gantt.goal', { date: short(ticket.due) }) : '';

  let track = `<span class="note no-date"><span>${escapeHtml(t('gantt.noDate'))}</span>${note}</span>`;
  if (bar) {
    let from = dayNo(bar.start) - first;
    let span = dayNo(bar.due) - dayNo(bar.start) + 1;
    let over = isGroup ? 0 : bar.late;
    let goalAt = dayNo(ticket.due) - first + 1;
    if (state.range.cut) {
      [from, span, over] = clipBar(from, span, over, state.range.days);
      goalAt = Math.min(Math.max(goalAt, 1), state.range.days);
    }
    const length = span + over;
    const fill = (ticket.stepsTotal ? ticket.stepsDone / ticket.stepsTotal : 0) * span / length * 100;
    const tail = isGoal
      ? `<span class="goal" style="--at:${goalAt}">${escapeHtml(goal)}<span class="goal-note">${note}</span></span>`
      : `<span class="note" style="--at:${from + length}">${note}</span>`;
    track = `
      <div class="span${isGroup ? ' is-group' : ''}" style="--from:${from};--len:${length}" title="${escapeHtml(dates)}${countOf(ticket.stepsTotal) ? ` · ${countOf(ticket.stepsDone)}/${countOf(ticket.stepsTotal)}` : ''}">
        <i class="fill${fill >= 99.9 ? ' is-full' : ''}" style="width:${fill}%"></i>
        ${over ? `<i class="over" style="width:calc(${over} / ${length} * 100% + 1px)"></i>` : ''}
        <div class="tags"></div>
      </div>${tail}`;
  }
  // 거르개에 하위가 다 가린 상위 일은 단추 없이 그 자리만 비움(거르기를 바꿔도 제목이 옆으로 움직이지 않게)
  const fold = canFold
    ? `<button class="fold" type="button" aria-label="${escapeHtml(t(folded ? 'gantt.unfold' : 'gantt.fold', { title: ticket.title }))}" aria-expanded="${!folded}">${ICON.chevron}</button>`
    : isGroup ? '<span class="fold-space"></span>' : '';
  const ownerHtml = owner
    ? `<span class="owner" style="--owner:${escapeHtml(owner.color)}"><i></i><span class="owner-name">${escapeHtml(owner.name)}</span></span>`
    : '';
  const done = isDone(ticket);
  const label = `${level} ${ticket.id} ${ticket.title}${owner ? `, ${owner.name}` : ''}, ${dates}${isGoal ? `, ${goal}` : ''}${done ? `, ${statusName(state.data, ticket.status)}` : ''}`;
  return `
    <div class="row${isGroup ? ' is-group' : ''}${folded ? ' is-folded' : ''}${done ? ' is-done' : ''}${context ? ' is-context' : ''}" data-id="${escapeHtml(ticket.id)}" role="treeitem" tabindex="0"
         aria-level="${depth + 1}"${canFold ? ` aria-expanded="${!folded}"` : ''} aria-label="${escapeHtml(label)}" style="--depth:${depth}">
      <div class="name"><div class="name-box" title="${escapeHtml(`${level} · ${ticket.id} ${ticket.title}${owner ? ` · ${owner.name}` : ''}`)}">
        ${fold}<div class="name-text"><div class="name-id"><span class="level">${escapeHtml(level)}</span><span class="sep">·</span>${escapeHtml(ticket.id)}${ownerHtml}</div><div class="name-title">${escapeHtml(ticket.title)}</div></div>
      </div></div>
      <div class="track">${track}</div>
    </div>`;
}

/* 가리키기: 내 테두리 · AI 테두리를 이름 칸과 막대에, 이름 꼬리표는 막대에(막대가 없으면 이름 칸에).
   접힌 상위 일 안의 티켓은 그 상위 일 줄에 걸림 */
function renderPresence() {
  if (!state.data) return;
  const at = whoIsAt(state.data.pointer, shownAs);
  for (const row of rowsEl.querySelectorAll('.row')) {
    const id = row.dataset.id;
    const who = at.get(id) ?? [];
    const host = pinHost(row);
    if (!host.querySelector(':scope > .tags')) host.insertAdjacentHTML('afterbegin', '<div class="tags"></div>');
    paintPresence(row.querySelectorAll('.name-box, .span'), host.querySelector(':scope > .tags'), id, who, person);
    if (who[0] === 'me') row.setAttribute('aria-current', 'true'); else row.removeAttribute('aria-current');
  }
}

/* 댓글 핀(보드와 같음): 댓글이 있는 티켓의 막대에. 처음 말 건 사람 + 댓글 수 + 안 읽음 ! */
function renderPins() {
  for (const row of rowsEl.querySelectorAll('.row')) {
    const ticket = ticketById(row.dataset.id);
    if (ticket) paintPin(pinHost(row), ticket, { person, unread: threadId() === ticket.id ? 0 : ticket.unread || 0 });
  }
}

/* ── 서버 읽기 ────────────────────────────────────────── */

async function reloadBoard() {
  let data;
  try {
    data = await api.getBoard();
  } catch (error) {
    if (!state.data) rowsEl.innerHTML = `<p class="rows-note">${escapeHtml(error.message)}</p>`;
    else showError(error);
    return;
  }
  setBoardLang(data);
  const first = !state.data;
  state.data = data;
  render();
  // 처음: 마감 지남이면 가장 이른 막대로, 오늘이 들지 않은 스프린트를 골랐으면 그 스프린트의 첫날로, 아니면 오늘로
  if (!first) return;
  const sprint = pickedSprint();
  if (state.show === 'late') scrollToEarliest('auto');
  else if (sprint && sprintWhen(sprint, localDate()) !== 'now') scrollToSprint('auto');
  else scrollToToday('auto');
}

const scheduleReload = api.batchReads(reloadBoard);

/* ── 누르기 · 글쇠 ────────────────────────────────────── */

/* 줄을 누르면 내가 보는 티켓으로 삼고 서버에 알림 */
function select(id) {
  if (!pointTo(state.data, id)) return;
  renderPresence();
  topbar.render();
}

/* 접고 펴기: 줄을 다시 그림(초점은 renderRows 가 돌려 둠). 열린 묶음의 핀이 접혀 사라지면 묶음은 닫힘 */
function toggleFold(id) {
  if (state.folded.has(id)) state.folded.delete(id); else state.folded.add(id);
  renderRows();
}

/* 누르기: 핀이면 댓글 묶음, 접기 단추면 접고 펴기, 그 밖의 줄 · 막대면 가리키기 */
rowsEl.addEventListener('click', event => {
  const row = event.target.closest('.row');
  if (!row) return;
  if (event.target.closest('.pin')) toggleThread(row.dataset.id);
  else if (event.target.closest('.fold')) toggleFold(row.dataset.id);
  else select(row.dataset.id);
});

/* 줄을 두 번 누르면 그 티켓의 상세 화면으로 감 */
rowsEl.addEventListener('dblclick', event => {
  const row = event.target.closest('.row');
  if (row && !event.target.closest('.pin, .fold')) location.href = api.detailUrl(row.dataset.id);
});

/* 글쇠: Enter · Space 가리키기, ← → 접고 펴기(접기 단추가 있는 줄만), ↑ ↓ 줄 옮기기 */
rowsEl.addEventListener('keydown', event => {
  const row = event.target;
  if (!row.classList?.contains('row')) return;
  const id = row.dataset.id;
  const rows = [...rowsEl.querySelectorAll('.row')];
  const at = rows.indexOf(row);
  const canFold = Boolean(row.querySelector('.fold'));
  if (event.key === 'Enter' || event.key === ' ') select(id);
  else if (event.key === 'ArrowDown') rows[at + 1]?.focus();
  else if (event.key === 'ArrowUp') rows[at - 1]?.focus();
  else if (event.key === 'ArrowRight' && canFold && state.folded.has(id)) toggleFold(id);
  else if (event.key === 'ArrowLeft' && canFold && !state.folded.has(id)) toggleFold(id);
  else return;
  event.preventDefault();
});

/* 날짜 칸 재기: 이름 칸 폭과 하루 폭(px) */
function measure() {
  const nameWidth = $('.head-name').offsetWidth;
  return { nameWidth, dayWidth: (plot.offsetWidth - nameWidth) / state.range.days };
}

/* 오늘로: 오늘이 보이는 날짜 중 세 번째 칸에 오게(앞 이틀을 함께 보임) */
function scrollToToday(behavior) {
  if (!state.range) return;
  scroller.scrollTo({ left: Math.max(0, (state.range.today - 2) * measure().dayWidth), behavior });
}
$('#to-today').addEventListener('click', () => scrollToToday(reduceMotion ? 'auto' : 'smooth'));

/* 마감 지남을 고르면: 맞는 줄(맥락 줄은 빼고) 가운데 가장 이른 막대가 첫 칸 다음에 오게(그 앞 하루를 함께 보임). 막대가 없으면 오늘로 */
function scrollToEarliest(behavior) {
  const froms = [...rowsEl.querySelectorAll('.row:not(.is-context) .span')].map(span => Number(span.style.getPropertyValue('--from')));
  if (!froms.length) return scrollToToday(behavior);
  scroller.scrollTo({ left: Math.max(0, (froms.reduce((a, b) => Math.min(a, b)) - 1) * measure().dayWidth), behavior });
}

/* 상태로 거르기를 바꿈: 주소에 남기고(전체면 칸을 뺌, 새로 고쳐도 그대로) 다시 그림. 마감 지남이면 가장 이른 막대로 밂 */
function setShow(show) {
  state.show = show;
  history.replaceState(null, '', showUrl(location.href, show));
  render();
  if (show === 'late') scrollToEarliest(reduceMotion ? 'auto' : 'smooth');
}
$('#shows').addEventListener('click', event => {
  const chip = event.target.closest('[data-show]');
  if (chip) setShow(chip.dataset.show);
});

/* 스프린트의 첫날로: 그 앞 하루를 함께 보임(마감 지남의 가장 이른 막대와 같은 자리) */
function scrollToSprint(behavior) {
  const sprint = pickedSprint();
  if (sprint) scroller.scrollTo({ left: Math.max(0, (dayNo(sprint.start) - state.range.first - 1) * measure().dayWidth), behavior });
}

/* 스프린트를 고름(고르는 창): 주소에 남기고(새로 고쳐도 그대로, 다른 보기로도 따라감) 다시 그림. 스프린트면 그 첫날로 밂.
   scroll 이 거짓이면 밀지 않음(보이게 하기가 스스로 밂) */
function setSprint(pick, scroll = true) {
  history.replaceState(null, '', sprintUrl(location.href, pick));
  render();
  if (scroll) scrollToSprint(reduceMotion ? 'auto' : 'smooth');
}

/* 보이게 하기: 거르개에 가린 티켓이면 상태를 전체로, 그래도 가렸으면(고른 스프린트 밖) 스프린트도 전체로 돌리고, 접힌 상위 일을 펴고,
   막대가 화면 밖이면 옆으로 밀어 앞쪽이 보이게. pingPin 이면 핀에 빨간 고리 */
function reveal(id, pingPin) {
  const ticket = ticketById(id);
  if (!ticket) return;
  if (state.keep && !state.keep.has(id)) setShow('all');
  if (state.keep && !state.keep.has(id)) setSprint('all', false);
  let unfolded = false;
  for (const ancestor of ticket.path ?? []) if (state.folded.delete(ancestor)) unfolded = true;
  if (unfolded) renderRows();
  const row = rowNode(id);
  if (!row) return;
  const behavior = reduceMotion ? 'auto' : 'smooth';
  const span = row.querySelector('.span');
  if (span) {
    const { nameWidth, dayWidth } = measure();
    const view = scroller.getBoundingClientRect();
    const bar = span.getBoundingClientRect();
    if (bar.left < view.left + nameWidth || bar.right > view.right) {
      scroller.scrollTo({ left: Math.max(0, (Number(span.style.getPropertyValue('--from')) - 1) * dayWidth), behavior });
    }
  }
  const box = row.getBoundingClientRect();
  const topEdge = $('#topbar').getBoundingClientRect().bottom;
  if (box.top < topEdge || box.bottom > innerHeight) window.scrollBy({ top: box.top - topEdge - 64, behavior });
  row.focus({ preventScroll: true });
  if (pingPin) replay(pinOf(id), 'is-ping');
}

/* 안 읽은 댓글: 누르면 안 읽은 핀이 있는 줄로 감(여럿이면 나무 차례대로 돌아가며) */
function nextUnread() {
  const ids = treeRows(true).map(row => row.ticket.id).filter(id => ticketById(id)?.unread > 0 && threadId() !== id);
  if (!ids.length) return;
  const next = ids[(ids.indexOf(state.data.pointer?.me?.ticket) + 1) % ids.length];
  select(next);
  reveal(next, true);
}

/* 옆으로 밀었는지 표시 · 묶음 창 자리 따라가기 */
scroller.addEventListener('scroll', () => {
  scroller.classList.toggle('is-scrolled', scroller.scrollLeft > 0);
  placeThread();
}, { passive: true });

/* ── 시작 ─────────────────────────────────────────────── */

// 첫 그리기 전에 정적 글을 채움(보드 답이 오면 그 보드의 언어로 맞춤)
bootLang();
// 상태로 거르는 줄(ui.js 의 mountChipRow, 보드의 줄과 같음): 넘치면 옆으로 밀고 끝이 옅어짐, 다시 그려도 초점은 같은 칩에. 맨 앞에 스프린트 고르기
const paintShows = mountChipRow($('#shows-bar'));
const picker = mountSprintPick($('#shows-bar'), { board: () => state.data, pick: sprintNow, onPick: setSprint });
const topbar = mountTopbar({
  board: () => state.data,
  unread: () => liveTickets().reduce((sum, ticket) => sum + (threadId() === ticket.id ? 0 : ticket.unread || 0), 0),
  onViewing: id => reveal(id, false),
  onUnread: nextUnread,
  reload: scheduleReload,
  onEvent: event => threadEvent(event.ticket),
  onPointer: renderPresence,
});
setupThread({
  card: ticketById,
  people: () => state.data?.people ?? [],
  board: () => state.data,
  anchor: pinOf,
  select,
  changed: () => { renderPins(); topbar.render(); },
});
reloadBoard();
