import { fail } from '../core/errors.js';
import { kindOf, statusName, statusOf } from '../core/statuses.js';
import { toCards, toFull } from '../core/cards.js';
import { fromFileRequest, listRequests, myTurn, turnFileLine } from '../core/requests.js';
import { blockText, lineText, oneLine } from '../core/text.js';
import { t } from '../i18n.js';
import { drawHtml } from './draw-html.js';

// 대화창에 그릴 재료(규격 Ⅴ-4): 무엇(board, ticket, turn, gantt)마다 한 모델을 만들고, 모양(html, md, text)마다 그림.
// 생김새는 화면과 같은 표시: 가리키는 참여자의 꼬리표, 안 읽은 댓글, 담당, 상위 일 › 번호
// 요청 종류의 이름(화면과 같은 낱말)
export const KIND_NAMES = { choose: 'word.kind.choose', approve: 'word.kind.approve', answer: 'word.kind.answer', fyi: 'word.kind.fyi' };
const DAY = 86_400_000;
// 일정을 그리는 기간의 한도(날): 넘으면 잘라 그리고 알림 줄(터무니없이 긴 기간이 수 MB 의 글이 되지 않게)
const GANTT_DAYS = 366;
const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
const addDays = (date, n) => new Date(Date.parse(date) + n * DAY).toISOString().slice(0, 10);

/**
 * 마감 글(화면의 web/model.js 와 같은 말): "12-05 · 2일 남음", "12-03 · 오늘", "12-04 · 내일", "12-01 · 2일 지남".
 * @param {string} due 마감 'YYYY-MM-DD'
 * @param {string} today 오늘 'YYYY-MM-DD'
 * @returns {{text: string, late: boolean}} late 는 마감이 지났는지
 */
export function dueLabel(due, today) {
  const days = daysBetween(today, due);
  const when = days < 0 ? t('due.late', { n: -days }) : days === 0 ? t('due.today') : days === 1 ? t('due.tomorrow') : t('due.left', { n: days });
  return { text: `${due.slice(5)} · ${when}`, late: days < 0 };
}

// 카드 한 장의 그릴 재료. done 은 끝남 종류의 칸에 있는지, statusName 은 설정의 칸 이름
// 보드 파일의 글은 여기서 한 번 다듬음: 이름 · 칸 이름은 lineText, 제목 · 요약은 oneLine(여러 줄 칸은 그릴 때 줄마다 들여 씀)
function cardModel(state, card, viewer, today) {
  const person = (id) => (id ? { id, name: lineText(state.config.people.find((p) => p.id === id)?.name ?? id) } : null);
  const parent = state.tickets[card.path.at(-1)];
  const watchers = Object.entries(state.pointer ?? {}).filter(([, p]) => p?.ticket === card.id).map(([who]) => who);
  const done = kindOf(state.config, card.status) === 'done';
  return {
    ...card,
    title: oneLine(card.title),
    summary: card.summary == null ? null : oneLine(card.summary),
    done,
    statusName: lineText(statusName(state.config, card.status)),
    parentTitle: parent ? oneLine(parent.title) : null,
    owner: person(card.owner),
    dueLabel: card.due && !done ? dueLabel(card.due, today) : null,
    tags: [...watchers.filter((w) => w === viewer), ...watchers.filter((w) => w !== viewer)].map(person),
    pin: card.commentCount ? { count: card.commentCount, first: person(card.firstCommentBy), unread: card.unread } : null,
  };
}

// 무엇마다의 모델. 보드는 화면처럼 task 만 설정의 칸 차례로, 설정에 없는 칸의 카드는 맨 끝 "없는 칸"에. 일정은 모든 단계를 나무로
function model(state, { what, id, viewer, today }) {
  const people = state.config.people;
  const name = (pid) => lineText(people.find((p) => p.id === pid)?.name ?? pid);
  const cards = toCards(state, viewer).map((card) => cardModel(state, card, viewer, today));
  if (what === 'board') {
    const tasks = cards.filter((c) => c.level === 'task');
    const columns = state.config.statuses.map(({ id: status, name: title }) => ({ status, name: lineText(title), cards: tasks.filter((c) => c.status === status) }));
    const lost = tasks.filter((c) => !statusOf(state.config, c.status));
    return { title: t('draw.board'), columns: [...columns, ...(lost.length ? [{ status: null, name: t('draw.lostColumn'), cards: lost }] : [])] };
  }
  if (what === 'ticket') {
    if (!/^[MT]-\d+$/.test(id ?? '')) fail('bad_request', 'draw ticket <id>');
    const ticket = state.tickets[id] ?? fail('not_found', t('err.ticket.missing', { id }));
    const card = cardModel(state, toCards(state, viewer, Boolean(ticket.archivedAt)).find((c) => c.id === id), viewer, today);
    const full = toFull(state, ticket, viewer);
    const read = state.read[viewer]?.[id] ?? 0;
    const comments = full.comments.map((c) => ({ ...c, byName: name(c.by), toNames: c.to.map(name), unread: c.n > read && c.by !== viewer }));
    return {
      title: `${id} ${oneLine(ticket.title)}`, fileMark: fileMark(),
      ticket: { ...full, ...card, comments, levelName: lineText(state.config.levels.find((l) => l.id === ticket.level)?.name ?? ticket.level) },
    };
  }
  if (what === 'turn') {
    // 파일에 있던 댓글(이 컴퓨터의 화면 · 명령에서 받지 않은 것)의 요청은 명령 turn 과 같이 빼고 끝에 한 줄(fileLine)
    const mine = listRequests(state).filter((r) => r.to.includes(viewer));
    const requests = mine.filter((r) => !fromFileRequest(state, r));
    const skipped = mine.filter((r) => r.state === 'waiting' && fromFileRequest(state, r));
    const item = (r) => {
      const ticket = state.tickets[r.ticket];
      const card = cards.find((c) => c.id === r.ticket);
      return { ...r, ask: oneLine(r.ask), title: oneLine(ticket?.title ?? r.ticket), byPerson: { id: r.by, name: name(r.by) }, options: r.kind === 'choose' ? ticket?.decision?.options ?? [] : [], card };
    };
    return {
      title: t('draw.turnTitle', { name: name(viewer) }), who: name(viewer),
      items: myTurn(requests, viewer).map(item),
      fyi: requests.filter((r) => r.kind === 'fyi' && r.state === 'waiting').map(item),
      fileLine: turnFileLine(skipped),
    };
  }
  if (what === 'gantt') {
    const rows = [];
    const walk = (parentId, depth) => {
      const kids = cards.filter((c) => (c.parent ?? null) === parentId && (parentId !== null || !cards.some((p) => p.id === c.parent)));
      kids.sort((a, b) => (a.start ?? '9').localeCompare(b.start ?? '9', 'en'));
      for (const c of kids) {
        rows.push({ ...c, depth, late: Boolean(c.due && !c.done && c.due < today) });
        walk(c.id, depth + 1);
      }
    };
    walk(null, 0);
    const dates = rows.flatMap((r) => [r.start, r.due]).filter(Boolean);
    const first = [...dates, today].sort()[0];
    // 마감 뒤로 사흘을 두어 목표 표시가 들어갈 자리를 둠
    const last = addDays([...dates, today].sort().at(-1), 3);
    // 기간이 한도를 넘으면 오늘 석 달 앞부터(처음이 그보다 늦으면 처음부터) 한도만큼만 그리고 알림 줄(clipped)
    const all = daysBetween(first, last) + 1;
    const from = all > GANTT_DAYS ? [first, addDays(today, -91)].sort().at(-1) : first;
    const to = all > GANTT_DAYS ? [addDays(from, GANTT_DAYS - 1), last].sort()[0] : last;
    const days = daysBetween(from, to) + 1;
    const clipped = all > GANTT_DAYS ? t('draw.ganttClipped', { from, to, days, allFrom: first, allTo: last, all }) : null;
    return { title: t('draw.gantt'), from, to, days, today, rows, clipped };
  }
  fail('bad_request', t('err.draw.what', { what: lineText(what ?? t('cli.missing'), 20) }));
}

// 터미널 칸 폭: 한글 · 한자 · 전각은 두 칸
const WIDE = /[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6]/u;
export const width = (text) => [...text].reduce((sum, ch) => sum + (WIDE.test(ch) ? 2 : 1), 0);
/**
 * 터미널 칸 폭 size 에 맞춤: 넘치면 자르고 끝에 …, 모자라면 빈칸으로 채움.
 * @param {string} text
 * @param {number} size 칸 수(한글은 두 칸)
 * @returns {string} 폭이 꼭 size 인 글(… 은 한 칸으로 셈)
 */
export function fit(text, size) {
  let out = '';
  for (const ch of text) {
    if (width(out + ch) > size - (width(text) > size ? 1 : 0)) return `${out}…${' '.repeat(Math.max(0, size - width(out) - 1))}`;
    out += ch;
  }
  return out + ' '.repeat(size - width(out));
}

// 칸을 맞춘 줄들: 열마다 가장 넓은 글에 맞춤(limit 를 넘으면 자름). 끝 열은 채우지 않음.
// 이 도구의 낱말만 드는 열(요청 종류, 추천)은 limit 를 Infinity 로: 언어마다 낱말 길이가 달라 자르지 않음
function columns(rows, limits = []) {
  const sizes = rows[0]?.map((_, i) => Math.min(limits[i] ?? 99, Math.max(...rows.map((r) => width(r[i] ?? ''))))) ?? [];
  return rows.map((r) => r.map((cell, i) => (i === r.length - 1 ? cell : fit(cell ?? '', sizes[i]))).join('  ').trimEnd());
}

const bar = (done, total) => (total ? `${'#'.repeat(done)}${'-'.repeat(total - done)} ${done}/${total}` : '');
// 파일에 있던 댓글(이 컴퓨터의 화면 · 명령에서 받지 않은 것)의 토막
export const fileMark = () => t('draw.fromFile');
const tagsText = (tags) => tags.map((p) => t('draw.watching', { name: p.name })).join(' ');
const pinText = (pin) => (!pin ? '' : pin.unread ? t('draw.pinUnread', { n: pin.count, unread: pin.unread }) : t('draw.pin', { n: pin.count }));
const parentId = (c) => (c.parentTitle ? `${c.parentTitle} › ${c.id}` : c.id);
const md = (text) => oneLine(String(text ?? '')).replace(/\|/g, '\\|');

const TEXT = {
  board(m) {
    const rows = m.columns.flatMap((col) => col.cards.map((c) => [parentId(c), c.title, c.owner?.name ?? t('cli.noOwner'), c.dueLabel?.text ?? '', bar(c.stepsDone, c.stepsTotal), [pinText(c.pin), tagsText(c.tags)].filter(Boolean).join(' ')]));
    const lines = columns(rows, [24, 22, 12]);
    let i = 0;
    return [m.title, ...m.columns.flatMap((col) => [`== ${col.name} ${col.cards.length} ==`, ...(col.cards.length ? col.cards.map(() => `  ${lines[i++]}`) : [`  ${t('draw.empty')}`])])].join('\n');
  },
  ticket({ ticket }) {
    const out = [
      `${parentId(ticket)} · ${ticket.levelName} · ${ticket.statusName}${ticket.archivedAt ? ` · ${t('draw.archived')}` : ''}  ${tagsText(ticket.tags)}`.trimEnd(),
      ticket.title,
      [t('draw.owner', { name: ticket.owner?.name ?? t('word.none') }),
        ticket.start || ticket.due ? `${ticket.start?.slice(5) ?? '?'} ~ ${ticket.due?.slice(5) ?? '?'}${ticket.dueLabel ? ` (${ticket.dueLabel.text.split(' · ')[1]})` : ''}` : null,
        ticket.stepsTotal ? t('cli.steps', { done: ticket.stepsDone, total: ticket.stepsTotal }) : null, pinText(ticket.pin) || null].filter(Boolean).join(' · '),
    ];
    if (ticket.summary) out.push(t('draw.summary', { summary: ticket.summary }));
    if (ticket.decision) {
      const d = ticket.decision;
      out.push('', d.picked ? t('draw.decisionPicked', { ask: oneLine(d.ask), key: d.picked }) : t('draw.decisionWaiting', { ask: oneLine(d.ask) }), ...(d.note ? [`  ${oneLine(d.note)}`] : []));
      out.push(...columns(d.options.map((o) => [`  (${o.key}) ${oneLine(o.name)}`, o.recommended ? t('draw.recommended') : '',
        [o.what, o.risk && t('draw.risk', { risk: o.risk })].filter(Boolean).map(oneLine).join(' / ')]), [24, Infinity]));
    }
    if (ticket.steps.length) {
      out.push('', t('cli.steps', { done: ticket.steps.filter((s) => s.done).length, total: ticket.steps.length }),
        ...ticket.steps.map((s, i) => `  [${s.done ? 'x' : ' '}] ${i + 1}. ${oneLine(s.text)}${s.doneAt ? `  ${s.doneAt.slice(5)}` : ''}`));
    }
    const indented = (label, text) => blockText(text).split('\n').map((line, i) => (i ? `  ${line}` : `${label}${line}`));
    if (ticket.progress) out.push('', ...indented(t('cli.progressLabel'), ticket.progress));
    out.push(...indented(t('cli.blockedLabel'), ticket.blocked ?? t('word.none')));
    const checks = (verified) => ticket.checks.filter((c) => c.verified === verified)
      .map((c) => `  [${verified ? 'x' : ' '}] ${oneLine(c.text)}${c.images.length ? `  ${t('draw.checkImages', { list: c.images.join(', ') })}` : ''}`);
    const none = [`  ${t('word.none')}`];
    if (ticket.checks.length) out.push('', t('word.field.checks'), ...(checks(true).length ? checks(true) : none), t('draw.unverified'), ...(checks(false).length ? checks(false) : none));
    if (ticket.images.length) out.push(t('cli.images', { list: ticket.images.map((image) => t('cli.image', { n: image.n, name: oneLine(image.name) })).join(', ') }));
    if (ticket.children.length) out.push(t('cli.children', { list: ticket.children.join(', ') }));
    out.push('', ticket.comments.length ? t('draw.comments', { n: ticket.comments.length }) : t('draw.noComments'));
    for (const c of ticket.comments) {
      out.push(`  #${c.n} ${c.byName}${c.toNames.length ? ` → ${c.toNames.join(', ')}` : ''} · ${t(c.intent === 'ask' ? 'cli.comment.ask' : 'cli.comment.note')} · ${c.at.slice(5, 16).replace('T', ' ')}`
        + `${c.unread ? `  ${t('draw.unreadMark')}` : ''}${c.origin === 'file' ? `  [${fileMark()}]` : ''}`, ...blockText(c.text).split('\n').map((line) => `     ${line}`));
    }
    return out.join('\n');
  },
  turn(m) {
    if (!m.items.length) return [`${m.title}\n  ${t('cli.turnEmpty')}${m.fyi.length ? `\n${t('draw.fyi', { n: m.fyi.length })}` : ''}`, m.fileLine].filter(Boolean).join('\n');
    const rows = m.items.map((r) => [t(KIND_NAMES[r.kind]), `${r.ticket} ${r.title}`, r.byPerson.name, `"${r.ask}"`]);
    const extra = (r) => (r.kind === 'choose' ? `     ${r.options.map((o) => `(${o.key}) ${o.name}${o.recommended ? ` ${t('draw.recommended')}` : ''}`).join(' · ')}`
      : r.kind === 'approve' && r.card ? `     ${t('draw.evidence', { verified: r.card.checksVerified, open: r.card.checksTotal - r.card.checksVerified, images: r.card.imageCount })}` : null);
    const lines = columns(rows, [Infinity, 24, 12]);
    return [t('draw.turnCount', { title: m.title, n: m.items.length }), ...m.items.flatMap((r, i) => [`  ${lines[i]}`, extra(r)].filter(Boolean)),
      ...(m.fyi.length ? [t('draw.fyiIdle', { n: m.fyi.length })] : []), ...(m.fileLine ? [m.fileLine] : [])].join('\n');
  },
  gantt(m) {
    // 하루 = 두 칸. = 기간, / 끝난 일, ! 마감 지남, | 오늘
    const label = (r) => `${'  '.repeat(r.depth)}${r.id} ${r.title}`;
    const size = Math.min(40, Math.max(0, ...m.rows.map((r) => width(label(r)))));
    const todayAt = daysBetween(m.from, m.today);
    const line = (r) => Array.from({ length: m.days }, (_, i) => {
      const day = addDays(m.from, i);
      const inside = r.start && r.due && day >= r.start && day <= r.due;
      if (inside) return r.done ? '//' : '==';
      if (r.late && day > r.due && day <= m.today) return '!!';
      return i === todayAt ? '| ' : '  ';
    }).join('');
    const axis = `${' '.repeat(size)}  ${m.from.slice(5)}${' '.repeat(Math.max(1, todayAt * 2 - 5))}${t('draw.today', { date: m.today.slice(5) })}`;
    const rows = m.rows.map((r) => `${fit(label(r), size)}  ${line(r).trimEnd()}${r.level === 'milestone' && r.due ? `  ${t('draw.target', { date: r.due.slice(5) })}` : ''}`
      + `${r.late ? `  ${dueLabel(r.due, m.today).text.split(' · ')[1]}` : ''}`);
    return [`${m.title} · ${m.from.slice(5)} ~ ${m.to.slice(5)}`, ...(m.clipped ? [m.clipped] : []), axis, ...rows].join('\n');
  },
};

const MD = {
  board(m) {
    const rows = m.columns.flatMap((col) => col.cards.map((c) => `| ${col.name} | ${md(parentId(c))} | **${md(c.title)}** | ${md(c.owner?.name ?? '')} | ${md(c.dueLabel?.text ?? '')} | ${c.stepsTotal ? `${c.stepsDone}/${c.stepsTotal}` : ''} | ${md([pinText(c.pin), tagsText(c.tags)].filter(Boolean).join(' '))} |`));
    const empty = m.columns.filter((col) => !col.cards.length).map((col) => col.name);
    return [t('draw.md.boardHead'), '|---|---|---|---|---|---|---|', ...rows, ...(empty.length ? ['', t('draw.emptyColumns', { list: empty.join(', ') })] : [])].join('\n');
  },
  ticket(m) {
    return ['```text', TEXT.ticket(m), '```'].join('\n');
  },
  turn(m) {
    const file = m.fileLine ? ['', m.fileLine] : [];
    if (!m.items.length) return [t('draw.md.turnEmpty', { title: md(m.title) }), ...file].join('\n');
    const options = (r) => md(r.options.map((o) => `(${o.key}) ${o.name}${o.recommended ? ` ${t('draw.recommended')}` : ''}`).join(' · '));
    const rows = m.items.map((r) => `| ${t(KIND_NAMES[r.kind])} | ${r.ticket} ${md(r.title)} | ${md(r.byPerson.name)} | ${md(r.ask)}${r.kind === 'choose' ? `<br>${options(r)}` : ''} |`);
    return [t('draw.md.turnCount', { title: md(m.title), n: m.items.length }), '', t('draw.md.turnHead'), '|---|---|---|---|', ...rows,
      ...(m.fyi.length ? ['', t('draw.fyiIdle', { n: m.fyi.length })] : []), ...file].join('\n');
  },
  gantt(m) {
    const rows = m.rows.map((r) => `| ${'· '.repeat(r.depth)}${r.id} ${md(r.title)} | ${md(r.owner?.name ?? '')} | ${r.start?.slice(5) ?? ''} | ${r.due?.slice(5) ?? ''} | ${r.done ? md(r.statusName) : r.late ? `**${dueLabel(r.due, m.today).text.split(' · ')[1]}**` : ''} |`);
    return [t('draw.md.ganttTitle', { title: m.title, from: m.from.slice(5), to: m.to.slice(5), today: m.today.slice(5) }), ...(m.clipped ? ['', m.clipped] : []), '',
      t('draw.md.ganttHead'), '|---|---|---|---|---|', ...rows].join('\n');
  },
};

/**
 * 대화창에 그릴 재료 하나(명령 draw).
 * @param {object} state 보드 한 판(파일에서 바로 읽은 것)
 * @param {object} options
 * @param {'board'|'ticket'|'turn'|'gantt'} options.what 무엇. 그 밖은 bad_request
 * @param {string} [options.id] ticket 의 번호
 * @param {'html'|'md'|'text'} options.format 모양. 그 밖은 bad_request
 * @param {string} options.viewer 누구의 눈으로(안 읽음 표시, 내 차례)
 * @param {string} options.today 오늘 'YYYY-MM-DD'(마감 글, 일정의 오늘 선)
 * @returns {{what: string, format: string, title: string, body: string}}
 */
export function draw(state, { what, id, format, viewer, today }) {
  if (!['html', 'md', 'text'].includes(format)) fail('bad_request', t('err.draw.format'));
  const m = model(state, { what, id, viewer, today });
  const body = format === 'html' ? drawHtml(what, m, state.config.people) : format === 'md' ? MD[what](m) : TEXT[what](m);
  return { what, format, title: m.title, body };
}
