import { slotOf } from '../core/people.js';
import { t } from '../i18n.js';

// draw --format html(규격 Ⅴ-4): 대화창 그림 도구에 넣을 조각 하나. 스크립트와 바깥 주소 없음, 규칙은 모두 .ot-draw 아래.
// 색은 화면(web/style.css)의 --brand-* 토큰과 같은 값을 조각 안에 둠(그림 도구에는 화면의 CSS 가 없어서).
// 밝은 바탕과 어두운 바탕을 조각 안에서 prefers-color-scheme 로 가름. 표시는 화면과 같은 문법.
// 역할 색은 자리 여섯(규격 Ⅳ-1 의 color): 초록 · 자주 · 청록 · 호박 · 올리브 · 보라
const LIGHT = 'bg:#F2F3F5;surface:#FFFFFF;lane:#E7E9EE;text:#1B1E23;muted:#5A616C;line:#DADDE3;alert:#C42B2A;on-role:#FFFFFF;me:#2356D8;'
  + 'role-1:#17804B;role-2:#A83280;role-3:#0A7088;role-4:#A65B00;role-5:#5E6E00;role-6:#6A4FC8';
const DARK = 'bg:#111317;surface:#1A1D22;lane:#15181D;text:#E7E9EC;muted:#A2A8B2;line:#2F343C;alert:#F0565A;on-role:#0F1115;me:#6C9BFF;'
  + 'role-1:#45C384;role-2:#E585C6;role-3:#4CC3DA;role-4:#E8A64A;role-5:#B4C443;role-6:#A895F5';
const vars = (pairs) => pairs.split(';').map((pair) => `--ot-${pair.replace(':', ': ')}`).join('; ');

const CSS = `
.ot-draw { ${vars(LIGHT)}; font: 14px/1.45 "Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif;
  color: var(--ot-text); background: var(--ot-bg); padding: 16px; border-radius: 12px; word-break: keep-all; font-variant-numeric: tabular-nums; }
@media (prefers-color-scheme: dark) { .ot-draw { ${vars(DARK)}; } }
.ot-draw * { box-sizing: border-box; }
.ot-draw h2 { margin: 0 0 12px; font-size: 15px; font-weight: 700; }
.ot-draw .muted { color: var(--ot-muted); }
.ot-draw .lanes { display: flex; gap: 10px; overflow-x: auto; align-items: flex-start; }
.ot-draw .lane { flex: 1 0 200px; background: var(--ot-lane); border: 1px solid var(--ot-line); border-radius: 12px; }
.ot-draw .lane-head { padding: 10px 12px; border-bottom: 1px solid var(--ot-line); font-weight: 700; }
.ot-draw .lane-head b { margin-left: 6px; font-weight: 600; color: var(--ot-muted); }
.ot-draw .cards { display: grid; gap: 14px; padding: 16px 10px 12px; }
.ot-draw .card, .ot-draw .box { position: relative; padding: 10px 12px 11px; border: 1px solid var(--ot-line); border-radius: 10px; background: var(--ot-surface); }
.ot-draw .box { border-radius: 12px; margin-top: 14px; }
.ot-draw .is-mine { border-color: var(--ot-me); box-shadow: 0 0 0 1px var(--ot-me), 0 0 0 5px color-mix(in srgb, var(--ot-me) 18%, transparent); }
.ot-draw .is-watched { border-color: var(--watch); box-shadow: 0 0 0 1px var(--watch); }
.ot-draw .is-mine.is-watched { border-color: var(--ot-me); box-shadow: 0 0 0 1px var(--ot-me), 0 0 0 4px var(--ot-bg), 0 0 0 6px var(--watch); }
.ot-draw .tags { position: absolute; top: -10px; left: 10px; display: flex; gap: 4px; }
.ot-draw .tag { height: 20px; padding: 0 7px; border-radius: 5px; background: var(--tag); color: var(--ot-on-role); font-size: 12px; font-weight: 650; line-height: 20px; white-space: nowrap; }
.ot-draw .pin { position: absolute; top: -11px; right: -9px; display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 9px 0 4px;
  border: 1px solid var(--ot-line); border-radius: 13px; background: var(--ot-surface); box-shadow: 0 1px 3px rgba(15,18,24,.16); font-size: 12px; font-weight: 650; }
.ot-draw .who { display: inline-grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; background: var(--who); color: var(--ot-on-role); font-size: 10.5px; font-weight: 700; }
.ot-draw .mark { display: inline-grid; place-items: center; width: 16px; height: 16px; border-radius: 50%; background: var(--ot-alert); color: var(--ot-on-role); font-size: 11px; font-weight: 800; line-height: 1; }
.ot-draw .pin .mark { position: absolute; top: -6px; right: -6px; box-shadow: 0 0 0 2px var(--ot-surface); }
.ot-draw .card-id { font-size: 12px; font-weight: 600; color: var(--ot-muted); }
.ot-draw .card-id .parent { font-weight: 500; }
.ot-draw .sep { margin: 0 5px; }
.ot-draw .title { margin: 1px 0 0; font-size: 15px; font-weight: 650; line-height: 1.35; }
.ot-draw .sum { margin: 4px 0 0; color: var(--ot-muted); }
.ot-draw .meta { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 10px; margin-top: 10px; font-size: 13px; color: var(--ot-muted); white-space: nowrap; }
.ot-draw .owner { display: inline-flex; align-items: center; gap: 5px; color: var(--ot-text); font-weight: 600; }
.ot-draw .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--owner); }
.ot-draw .late { color: var(--ot-alert); font-weight: 600; }
.ot-draw .ratio { margin-left: auto; }
.ot-draw .bar { display: flex; gap: 3px; margin-top: 6px; }
.ot-draw .bar i { flex: 1; height: 4px; border-radius: 2px; background: var(--ot-line); }
.ot-draw .bar i.on { background: var(--ot-muted); }
.ot-draw .empty { color: var(--ot-muted); font-size: 13px; padding: 2px 2px 4px; }
.ot-draw h3 { margin: 0 0 6px; font-size: 14px; font-weight: 700; }
.ot-draw h1 { margin: 2px 0 0; font-size: 21px; font-weight: 700; line-height: 1.3; letter-spacing: -0.01em; }
.ot-draw .chip { display: inline-block; height: 16px; padding: 0 5px; border: 1px solid var(--ot-line); border-radius: 4px; font-size: 11px; font-weight: 650; line-height: 14px; color: var(--ot-muted); }
.ot-draw ul { list-style: none; margin: 0; padding: 0; }
.ot-draw li { padding: 3px 0; }
.ot-draw .is-done { color: var(--ot-muted); text-decoration: line-through; }
.ot-draw .is-pending { border-color: color-mix(in srgb, var(--ot-text) 55%, var(--ot-line)); }
.ot-draw .option { padding: 6px 8px; margin-top: 6px; border: 1px solid var(--ot-line); border-radius: 9px; }
.ot-draw .option.is-picked { border-color: var(--ot-text); }
.ot-draw .rec { margin-left: 6px; padding: 0 5px; border: 1px solid var(--ot-line); border-radius: 5px; font-size: 12px; font-weight: 650; color: var(--ot-muted); }
.ot-draw .comment { padding: 8px 0; border-top: 1px solid var(--ot-line); }
.ot-draw .comment-head { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--ot-muted); }
.ot-draw .comment-head b { color: var(--ot-text); font-weight: 600; }
.ot-draw .rows { display: grid; gap: 10px; }
.ot-draw .gantt { display: grid; grid-template-columns: minmax(140px, 38%) 1fr; border: 1px solid var(--ot-line); border-radius: 12px; background: var(--ot-surface); overflow: hidden; }
.ot-draw .g-name, .ot-draw .g-track { min-height: 34px; border-top: 1px solid var(--ot-line); }
.ot-draw .g-name { padding: 7px 10px; font-size: 13px; border-right: 1px solid var(--ot-line); }
.ot-draw .g-name.is-parent { font-weight: 700; }
.ot-draw .g-name.is-done { opacity: .5; text-decoration: line-through; }
.ot-draw .g-head { font-size: 12px; color: var(--ot-muted); padding: 6px 10px; border-top: 0; }
.ot-draw .g-track { position: relative; }
.ot-draw .g-bar { position: absolute; top: 9px; height: 16px; border-radius: 6px; background: color-mix(in srgb, var(--ot-text) 22%, var(--ot-surface)); }
.ot-draw .g-bar.is-done { background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--ot-muted) 40%, transparent) 0 2px, transparent 2px 6px); border: 1px dashed var(--ot-muted); }
.ot-draw .g-late { position: absolute; top: 9px; height: 16px; border: 1px solid var(--ot-alert); border-radius: 6px; background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--ot-alert) 35%, transparent) 0 2px, transparent 2px 5px); }
.ot-draw .g-today { position: absolute; top: 0; bottom: 0; width: 2px; background: var(--ot-me); }
.ot-draw .g-target { position: absolute; top: 9px; font-size: 12px; font-weight: 650; white-space: nowrap; }
`;

const escape = (text) => String(text ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
// 참여자 색: 자리(role-N, 색 칸이 없는 옛 번호 넷은 그 자리)는 자리 색, CSS 색(모양이 맞을 때만)은 그대로, 나는 나의 색, 그 밖은 보조 글자색
const color = (people, id) => {
  const person = people.find((p) => p.id === id);
  const slot = person && slotOf(person);
  if (slot) return `var(--ot-role-${slot})`;
  if (/^[#\w(),.% -]+$/.test(person?.color ?? '')) return person.color;
  return id === 'me' ? 'var(--ot-me)' : 'var(--ot-muted)';
};
const initial = (name) => escape(Array.from(name ?? '?')[0]);

function presence(card, people) {
  const mine = card.tags[0]?.id === 'me';
  const watcher = card.tags.find((p) => p.id !== 'me');
  const classes = [mine && 'is-mine', watcher && 'is-watched'].filter(Boolean).join(' ');
  const style = watcher ? ` style="--watch: ${color(people, watcher.id)}"` : '';
  const tags = card.tags.length ? `<div class="tags">${card.tags.map((p) => `<span class="tag" style="--tag: ${color(people, p.id)}">${escape(p.name)}</span>`).join('')}</div>` : '';
  const pin = card.pin ? `<span class="pin"><span class="who" style="--who: ${color(people, card.pin.first?.id)}">${initial(card.pin.first?.name)}</span>${card.pin.count}${card.pin.unread ? '<span class="mark">!</span>' : ''}</span>` : '';
  return { classes, style, marks: tags + pin };
}

const idLine = (c) => `<div class="card-id">${c.parentTitle ? `<span class="parent">${escape(c.parentTitle)}</span><span class="sep">›</span>` : ''}${escape(c.id)}</div>`;
const owner = (c, people) => (c.owner ? `<span class="owner"><span class="dot" style="--owner: ${color(people, c.owner.id)}"></span>${escape(c.owner.name)}</span>` : '');
const due = (c) => (c.dueLabel ? `<span${c.dueLabel.late ? ' class="late"' : ''}>${escape(c.dueLabel.text)}</span>` : '');
const progress = (c) => (c.stepsTotal ? `<div class="bar">${Array.from({ length: c.stepsTotal }, (_, i) => `<i${i < c.stepsDone ? ' class="on"' : ''}></i>`).join('')}</div>` : '');

function card(c, people) {
  const p = presence(c, people);
  return `<div class="card ${p.classes}"${p.style}>${p.marks}${idLine(c)}<div class="title">${escape(c.title)}</div>`
    + `${c.summary ? `<p class="sum">${escape(c.summary)}</p>` : ''}`
    + `<div class="meta">${owner(c, people)}${due(c)}${c.stepsTotal ? `<span class="ratio">${c.stepsDone}/${c.stepsTotal}</span>` : ''}</div>${progress(c)}</div>`;
}

// 묶음의 글은 escape 를 거쳐 끼움(맨 글이라)
const say = (key, values) => escape(t(key, values));
// 내 차례의 요청 종류(화면과 같은 낱말)와 할 일
const KIND = { choose: 'word.kind.choose', approve: 'word.kind.approve', answer: 'word.kind.answer' };
const VERB = { choose: 'draw.verb.choose', approve: 'draw.verb.approve', answer: 'draw.verb.answer' };

const VIEWS = {
  board: (m, people) => `<div class="lanes">${m.columns.map((col) => `<section class="lane"><div class="lane-head">${escape(col.name)}<b>${col.cards.length}</b></div>`
    + `<div class="cards">${col.cards.length ? col.cards.map((c) => card(c, people)).join('') : `<div class="empty">${say('draw.empty')}</div>`}</div></section>`).join('')}</div>`,

  ticket({ ticket, fileMark }, people) {
    const p = presence(ticket, people);
    const head = `<div class="card ${p.classes}"${p.style}>${p.marks}${idLine(ticket)} <span class="chip">${escape(ticket.levelName)}</span> <span class="chip">${escape(ticket.statusName)}</span>`
      + `${ticket.archivedAt ? ` <span class="chip">${say('draw.archived')}</span>` : ''}`
      + `<h1>${escape(ticket.title)}</h1>${ticket.summary ? `<p class="sum">${escape(ticket.summary)}</p>` : ''}`
      + `<div class="meta">${owner(ticket, people)}${ticket.start || ticket.due ? `<span>${escape(ticket.start?.slice(5) ?? '?')} ~ ${escape(ticket.due?.slice(5) ?? '?')}</span>` : ''}${due(ticket)}`
      + `${ticket.stepsTotal ? `<span class="ratio">${ticket.stepsDone}/${ticket.stepsTotal}</span>` : ''}</div>${progress(ticket)}</div>`;
    const d = ticket.decision;
    const decision = d ? `<section class="box${d.picked ? '' : ' is-pending'}"><h3>${say('draw.decision')}</h3><div class="title">${escape(d.ask)}</div>${d.note ? `<p class="sum">${escape(d.note)}</p>` : ''}`
      + d.options.map((o) => `<div class="option${d.picked === o.key ? ' is-picked' : ''}"><b>${escape(o.key)}</b> ${escape(o.name)}${o.recommended ? `<span class="rec">${say('draw.recommended')}</span>` : ''}`
        + `${d.picked === o.key ? `<span class="rec">${say('draw.picked')}</span>` : ''}`
        + `${o.what ? `<div class="sum">${escape(o.what)}</div>` : ''}${o.risk ? `<div class="sum">${say('draw.risk', { risk: o.risk })}</div>` : ''}</div>`).join('') + '</section>' : '';
    const list = (title, items) => `<section class="box"><h3>${title}</h3>${items}</section>`;
    const steps = ticket.steps.length ? list(say('cli.steps', { done: ticket.steps.filter((s) => s.done).length, total: ticket.steps.length }),
      `<ul>${ticket.steps.map((s, i) => `<li class="${s.done ? 'is-done' : ''}">${i + 1}. ${escape(s.text)}</li>`).join('')}</ul>`) : '';
    const work = list(say('word.field.progress'), `<div>${escape(ticket.progress ?? t('word.none'))}</div><h3 style="margin-top:10px">${say('word.field.blocked')}</h3><div>${escape(ticket.blocked ?? t('word.none'))}</div>`);
    const checks = (verified) => ticket.checks.filter((c) => c.verified === verified)
      .map((c) => `<li>${escape(c.text)}${c.images.length ? ` <span class="muted">${say('draw.imageNumbers', { list: c.images.join(', ') })}</span>` : ''}</li>`).join('')
      || `<li class="muted">${say('word.none')}</li>`;
    const evidence = ticket.checks.length ? list(say('word.field.checks'), `<ul>${checks(true)}</ul><h3 style="margin-top:10px">${say('draw.unverified')}</h3><ul>${checks(false)}</ul>`) : '';
    const images = ticket.images.length ? list(say('word.field.images'), `<ul>${ticket.images.map((image) => `<li>${escape(image.n)}. ${escape(image.name)}</li>`).join('')}</ul>`) : '';
    const comments = list(ticket.comments.length ? say('draw.comments', { n: ticket.comments.length }) : say('draw.commentsTitle'), ticket.comments.length
      ? ticket.comments.map((c) => `<div class="comment"><div class="comment-head"><span class="who" style="--who: ${color(people, c.by)}">${initial(c.byName)}</span>`
        + `<b>${escape(c.byName)}</b>${c.toNames.length ? ` → ${escape(c.toNames.join(', '))}` : ''} · ${say(c.intent === 'ask' ? 'cli.comment.ask' : 'cli.comment.note')} · ${escape(c.at.slice(5, 16).replace('T', ' '))}`
        + `${c.unread ? ' <span class="mark">!</span>' : ''}${c.origin === 'file' ? ` <span class="chip">${escape(fileMark)}</span>` : ''}</div>`
        + `<div>${escape(c.text).replace(/\n/g, '<br>')}</div></div>`).join('')
      : `<div class="empty">${say('draw.noComments')}</div>`);
    return head + decision + steps + work + evidence + images + comments;
  },

  turn(m, people) {
    const file = m.fileLine ? `<p class="muted">${escape(m.fileLine)}</p>` : '';
    if (!m.items.length) {
      return `<h2>${escape(m.title)}</h2><div class="empty">${say('cli.turnEmpty')}</div>${m.fyi.length ? `<div class="empty">${say('draw.fyi', { n: m.fyi.length })}</div>` : ''}${file}`;
    }
    const item = (r) => `<div class="card is-pending"><div class="comment-head"><span class="chip">${say(KIND[r.kind])}</span><span class="who" style="--who: ${color(people, r.by)}">${initial(r.byPerson.name)}</span>`
      + `<b>${escape(r.byPerson.name)}</b> · ${escape(r.ticket)} ${escape(r.title)}</div><div class="title">${escape(r.ask)}</div>`
      + (r.kind === 'choose' ? r.options.map((o) => `<div class="option"><b>${escape(o.key)}</b> ${escape(o.name)}${o.recommended ? `<span class="rec">${say('draw.recommended')}</span>` : ''}</div>`).join('') : '')
      + (r.kind === 'approve' && r.card ? `<div class="meta">${say('draw.evidence', { verified: r.card.checksVerified, open: r.card.checksTotal - r.card.checksVerified, images: r.card.imageCount })}</div>` : '')
      + `<div class="meta">${say(VERB[r.kind])}</div></div>`;
    return `<h2>${say('draw.turnCount', { title: m.title, n: m.items.length })}</h2><div class="rows">${m.items.map(item).join('')}</div>`
      + `${m.fyi.length ? `<div class="empty" style="margin-top:10px">${say('draw.fyiIdle', { n: m.fyi.length })}</div>` : ''}${file}`;
  },

  gantt(m) {
    const at = (date, end = false) => `${(((Date.parse(date) - Date.parse(m.from)) / 86_400_000 + (end ? 1 : 0)) / m.days * 100).toFixed(2)}%`;
    const today = `<span class="g-today" style="left: calc(${at(m.today)} + ${(50 / m.days).toFixed(2)}% - 1px)"></span>`;
    const row = (r) => {
      const name = `<div class="g-name${r.depth < 3 && m.rows.some((x) => x.parent === r.id) ? ' is-parent' : ''}${r.done ? ' is-done' : ''}" style="padding-left: ${10 + r.depth * 12}px">`
        + `<span class="muted">${escape(r.id)}</span> ${escape(r.title)}${r.late ? ` <span class="late">${escape(r.dueLabel?.text.split(' · ')[1] ?? '')}</span>` : ''}</div>`;
      const span = r.start && r.due ? `<span class="g-bar${r.done ? ' is-done' : ''}" style="left: ${at(r.start)}; width: calc(${at(r.due, true)} - ${at(r.start)})"></span>` : '';
      const late = r.late ? `<span class="g-late" style="left: ${at(r.due, true)}; width: calc(${at(m.today, true)} - ${at(r.due, true)})"></span>` : '';
      const target = r.level === 'milestone' && r.due ? `<span class="g-target" style="left: calc(${at(r.due, true)} + 4px)">◆ ${say('draw.target', { date: r.due.slice(5) })}</span>` : '';
      return `${name}<div class="g-track">${span}${late}${target}${today}</div>`;
    };
    return `<h2>${escape(m.title)} · ${escape(m.from.slice(5))} ~ ${escape(m.to.slice(5))}</h2>${m.clipped ? `<p class="muted">${escape(m.clipped)}</p>` : ''}`
      + `<div class="gantt"><div class="g-name g-head">${say('draw.ganttHead')}</div><div class="g-track g-head">${escape(m.from.slice(5))} · ${say('draw.today', { date: m.today.slice(5) })} · ${escape(m.to.slice(5))}</div>`
      + `${m.rows.map(row).join('')}</div>`;
  },
};

/**
 * --format html 의 조각 하나. 보드의 글은 모두 escape 를 거쳐 들어감.
 * @param {'board'|'ticket'|'turn'|'gantt'} what 무엇
 * @param {object} m draw.js 의 model 이 만든 그 무엇의 재료
 * @param {object[]} people 설정의 참여자(색을 찾음)
 * @returns {string} `<div class="ot-draw" …>` 하나
 */
export function drawHtml(what, m, people) {
  const title = what === 'board' ? `<h2>${escape(m.title)}</h2>` : '';
  return `<div class="ot-draw" data-what="${escape(what)}" data-spec="1"><style>${CSS}</style>${title}${VIEWS[what](m, people)}</div>`;
}
