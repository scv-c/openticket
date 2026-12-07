#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { LANGS, langOf, setLang, t } from '../i18n.js';
import { OtError, fail } from '../core/errors.js';
import { SPEC, addComment, answerAsk, createTicket, moveTicket, updateTicket } from '../core/tickets.js';
import { eventLine, fromFileOf, langChange, settingChanges, talkOf, waitingOf } from '../core/events.js';
import { isLocalEvent } from '../core/origin.js';
import { aboutText, changePeople, harnessText, personOf, roleNotes, rolesHeardBy, slotOf } from '../core/people.js';
import { KINDS, KIND_LABELS, findStatus, firstOf, kindOf, statusName } from '../core/statuses.js';
import { moveAnswer, toCards, toFull } from '../core/cards.js';
import { changeConfig } from '../core/config.js';
import { changesText } from '../core/dates.js';
import { askDecision, pickDecision } from '../core/decisions.js';
import { addImage, sizeText, toWebp } from '../core/images.js';
import { fromFileRequest, listRequests, turnFileLine } from '../core/requests.js';
import { sprintOf, sprintOn, sprintText, sprintsOf } from '../core/sprints.js';
import { isStamp, isTicketId } from '../core/forms.js';
import { blockText, idText, jsonText, lineText, nameText, oneLine, printText } from '../core/text.js';
import { localStamp } from '../core/time.js';
import { findBoard, givenBoard, readBoard, readConfig, withTooLarge } from '../store/board.js';
import { startServer } from '../server/server.js';
import { deliveryAllowed } from '../server/deliver.js';
import { call, connect, defined, listen, patchList, readDirect, readInput, readJsonArg, session, write } from './client.js';
import { KIND_NAMES, draw } from './draw.js';
import { skillDiffers } from './install.js';
import { PROJECT_COMMANDS } from './project.js';

// 명령줄 ↔ 서버(규격 Ⅴ-2). 서버가 떠 있으면 주소를 부르고, 꺼져 있으면 같은 core 와 store 로 파일을 직접 읽고 씀(Ⅴ-5).
// 쓰는 법(cli.usage)과 모든 글은 찾은 보드의 언어로(main 이 고름)

const OPTIONS = {
  json: { type: 'boolean' }, as: { type: 'string' }, board: { type: 'string' }, confirm: { type: 'string', multiple: true },
  help: { type: 'boolean', short: 'h' }, sample: { type: 'boolean' }, skill: { type: 'boolean' }, preview: { type: 'boolean' }, port: { type: 'string' },
  hook: { type: 'boolean' }, 'dry-run': { type: 'boolean' }, max: { type: 'string' },
  status: { type: 'string' }, owner: { type: 'string' }, level: { type: 'string' }, parent: { type: 'string' },
  title: { type: 'string' }, summary: { type: 'string' }, start: { type: 'string' }, due: { type: 'string' },
  archived: { type: 'boolean' }, from: { type: 'string' }, reason: { type: 'string' },
  ask: { type: 'boolean' }, note: { type: 'boolean' }, to: { type: 'string', multiple: true }, 'reply-to': { type: 'string' },
  since: { type: 'string' }, ticket: { type: 'string' },
  image: { type: 'string', multiple: true }, unverified: { type: 'boolean' }, name: { type: 'string' },
  all: { type: 'boolean' }, format: { type: 'string' }, 'approve-done': { type: 'string' }, host: { type: 'string' }, none: { type: 'boolean' },
  'allow-delivery': { type: 'boolean' }, harness: { type: 'string' }, about: { type: 'string' }, lang: { type: 'string' },
  'cascade-dates': { type: 'string' }, 'shrink-outside': { type: 'string' }, 'reject-reason': { type: 'string' }, 'evidence-for-review': { type: 'string' },
  'debounce-ms': { type: 'string' }, 'every-edits': { type: 'string' }, 'max-bytes': { type: 'string' }, sprint: { type: 'string' },
};

const ticketId = (id) => (/^[MT]-\d+$/.test(id ?? '') ? id : fail('bad_request', t('err.cli.ticketId', { id: lineText(id ?? t('cli.missing'), 20) })));

// 칸 이름은 보드 설정의 것(config.json 을 바로 읽음)
const configOf = async (flags) => readConfig((await connect(flags)).dir);
// 이 컴퓨터의 오늘(오늘이 든 스프린트를 고를 때)
const today = () => localStamp(new Date()).slice(0, 10);

// 보드 파일의 글을 줄에 실을 때: 한 줄 칸은 한 줄로(oneLine), 참여자 번호는 번호 꼴(idText), 여러 줄 칸은 둘째 줄부터 들여 씀(지어낸 줄이 머리 줄처럼 보이지 않게).
// 스프린트에 든 티켓은 줄 끝에 ' · 스프린트 2주차(s2)'(이름은 줄에 싣는 꼴, sprintText)
const sprintPart = (config, id) => (id ? ` · ${t('cli.sprint', { sprint: sprintText(config, id) })}` : '');
const cardLine = (c, config) => `${c.id} [${lineText(statusName(config, c.status))}] ${oneLine(c.title)} · ${c.owner == null ? t('cli.noOwner') : idText(c.owner)} · ${c.stepsDone}/${c.stepsTotal}`
  + `${c.path.length ? ` · ${c.path.join(' › ')}` : ''}${c.unread ? ` · ${t('cli.unread', { n: c.unread })}` : ''}${sprintPart(config, c.sprint)}`;
const indented = (label, text) => {
  const [first, ...rest] = blockText(text).split('\n');
  return [`${label}${first}`, ...rest.map((line) => `  ${line}`)];
};

function ticketText(ticket, config) {
  const owner = ticket.owner == null ? t('word.none') : idText(ticket.owner);
  const lines = [
    `${ticket.id} ${oneLine(ticket.title)}`,
    `${oneLine(ticket.level)} · ${lineText(statusName(config, ticket.status))} · ${t('cli.owner', { owner })}${ticket.path.length ? ` · ${t('cli.parentPath', { path: ticket.path.join(' › ') })}` : ''}`
      + `${ticket.start || ticket.due ? ` · ${ticket.start ?? '?'} ~ ${ticket.due ?? '?'}` : ''}${sprintPart(config, ticket.sprint)}`,
  ];
  if (ticket.summary) lines.push(t('cli.summary', { summary: oneLine(ticket.summary), by: idText(ticket.summaryBy) }));
  if (ticket.overview) lines.push(...Object.entries(ticket.overview).map(([key, text]) => `${key}: ${oneLine(text)}`));
  if (ticket.stepsTotal) {
    lines.push(t('cli.steps', { done: ticket.stepsDone, total: ticket.stepsTotal }), ...ticket.steps.map((s, i) => `  ${i + 1}. [${s.done ? 'x' : ' '}] ${oneLine(s.text)}`));
  }
  if (ticket.progress) lines.push(...indented(t('cli.progressLabel'), ticket.progress));
  lines.push(...indented(t('cli.blockedLabel'), ticket.blocked ?? t('word.none')));
  if (ticket.checks.length) lines.push(t('cli.checks'), ...ticket.checks.map((c) => `  [${c.verified ? 'x' : ' '}] ${oneLine(c.text)}`));
  if (ticket.decision) {
    const d = ticket.decision;
    const values = { ask: oneLine(d.ask), options: d.options.map((o) => `(${o.key}) ${oneLine(o.name)}`).join(' '), key: d.picked };
    lines.push(t(d.picked ? 'cli.decisionPicked' : 'cli.decisionWaiting', values));
  }
  if (ticket.images.length) lines.push(t('cli.images', { list: ticket.images.map((image) => t('cli.image', { n: image.n, name: oneLine(image.name) })).join(', ') }));
  if (ticket.children.length) lines.push(t('cli.children', { list: ticket.children.join(', ') }));
  for (const c of ticket.comments) {
    lines.push(`#${c.n} ${idText(c.by)}${c.to.length ? ` → ${c.to.map(idText).join(', ')}` : ''} (${t(c.intent === 'ask' ? 'cli.comment.ask' : 'cli.comment.note')}) ${c.at}`,
      ...blockText(c.text).split('\n').map((line) => `  ${line}`));
  }
  return lines.join('\n');
}

// 줄 번호(1부터)
function lineNumber(list, n, field) {
  const i = Number(n) - 1;
  if (!Number.isInteger(i) || !list[i]) fail('invalid_field', t('err.cli.line', { n: lineText(n ?? t('cli.missing'), 20) }), { field });
  return i;
}

const changedText = (changes) => (changes?.length ? ` · ${t('cli.changed', { list: changesText(changes).join(', ') })}` : '');

// 설정 글(config): 칸마다 이름(번호, 종류), 끝난 일의 확인 방식. 시연 보드(init --sample)면 첫 줄에 시연 보드 줄(config.sampleLine, 스킬이 이 줄로 알아봄)
const MODE_NAMES = { ask: 'word.approve.ask', notify: 'word.approve.notify', off: 'word.approve.off' };
const columnsText = (statuses) => t('config.columns', { columns: statuses.map((s) => `${lineText(s.name)}(${s.id}, ${t(KIND_LABELS[s.kind])})`).join(' · ') });
const modeText = (mode) => t('config.mode', { mode, name: t(MODE_NAMES[mode]) });
// 보기의 나머지 줄(규격 Ⅴ-2): 언어, 먼저 묻기 넷, 깨우기 지연, 자동 점검, 파일 하나의 한도, 단계(이름이 번호와 다를 때만 괄호에 번호).
// 그 칸을 모르는 옛 서버의 답이면 그 줄은 뺌
const ASK_KINDS = ['cascadeDates', 'shrinkOutside', 'rejectReason', 'evidenceForReview'];
function settingsText(config) {
  const { notices, wake, check, content, levels } = config;
  const lang = langOf(config);
  const level = (l) => (l.name === l.id ? lineText(l.name) : `${lineText(l.name)}(${lineText(l.id)})`);
  return [
    t('config.lang', { lang, name: LANGS[lang] }),
    t('config.asks', { list: ASK_KINDS.map((kind) => `${kind} ${lineText(notices[kind] ?? '-', 20)}`).join(' · ') }),
    wake && t('config.debounce', { ms: wake.debounceMs }),
    check && (check.everyEdits ? t('config.everyEdits', { n: check.everyEdits }) : t('config.checkOff')),
    content && t('config.maxBytes', { size: sizeText(content.maxBytes), bytes: content.maxBytes }),
    levels && t('config.levels', { levels: levels.map(level).join(' › ') }),
  ];
}

// 바꾼 결과 글: 무엇이 바뀌었나(깨운 줄과 같은 토막), 새 칸, 언어를 바꾸며 함께 바꾼 처음 이름, 옮긴 티켓, 스프린트 없는 일로 돌린 티켓, 자동으로 바꾸며 끝낸 일과 머문 일.
// 미리 묻기(--dry-run)는 첫 줄과 스프린트 없는 일로 돌릴 티켓 줄이 다르고, 한도를 줄이면 넘는 파일 수
function configChangedText(a) {
  const { statuses, approveDone } = a.changed;
  if (!Object.keys(a.changed).length) return [t('config.unchanged'), columnsText(a.statuses), modeText(a.notices.approveDone)].join('\n');
  const name = (kind) => lineText(statusName(a, firstOf(a, kind)));
  // 언어를 바꾸며 함께 바뀐 단계 이름은 토막 대신 처음 이름 줄(renamed)에만
  const what = [
    ...langChange(a.changed), statuses && t('config.changedStatuses'), approveDone && t('event.config.approveDone', { modes: approveDone.join(' → ') }),
    ...settingChanges(a.changed.lang ? { ...a.changed, levels: undefined } : a.changed),
  ].filter(Boolean).join(', ');
  const renamed = a.changed.lang ? ['statuses', 'levels', 'people'].flatMap((field) => {
    const [before, after] = a.changed[field] ?? [[], []];
    return after.filter((item) => before.some((old) => old.id === item.id && old.name !== item.name)).map((item) => lineText(item.name));
  }) : [];
  return [
    t(a.dryRun ? 'config.dryRun' : 'config.changed', { what }),
    statuses && columnsText(a.statuses),
    renamed.length && t('config.renamed', { n: renamed.length, names: renamed.join(' · ') }),
    a.moved.length && t('config.moved', { n: a.moved.length, list: a.moved.map((m) => `${m.id} ${m.from} → ${m.to}`).join(', ') }),
    a.cleared?.length && t(a.dryRun ? 'config.clearedPlanned' : 'config.cleared', { n: a.cleared.length, list: a.cleared.map((c) => c.id).join(', ') }),
    a.done.length && t(a.notices.approveDone === 'notify' ? 'config.closedNotify' : 'config.closed', { review: name('review'), n: a.done.length, done: name('done'), list: a.done.join(', ') }),
    a.held.length && t('config.held', { n: a.held.length, list: a.held.map((h) => `${h.id}(${h.waiting.map((r) => `${t(KIND_NAMES[r.kind])} ${r.id}`).join(', ')})`).join(' · ') }),
    Number.isInteger(a.tooLarge) && t('config.tooLarge', { n: a.tooLarge }),
  ].filter(Boolean).join('\n');
}

// 설정 옵션 → 몸통(규격 Ⅴ-2): [옵션, 묶음, 칸]. 옵션이 --from 의 같은 칸을 이김. 숫자는 글자 그대로의 정수만 수로(아니면 그대로 넘겨 core 가 거절)
const CONFIG_OPTIONS = [
  ['lang', null, 'lang'], ['approve-done', 'notices', 'approveDone'], ['cascade-dates', 'notices', 'cascadeDates'], ['shrink-outside', 'notices', 'shrinkOutside'],
  ['reject-reason', 'notices', 'rejectReason'], ['evidence-for-review', 'notices', 'evidenceForReview'],
  ['debounce-ms', 'wake', 'debounceMs'], ['every-edits', 'check', 'everyEdits'], ['max-bytes', 'content', 'maxBytes'],
];
function configBody(flags) {
  const body = flags.from === undefined ? {} : { ...readJsonArg(flags.from) };
  for (const [option, group, field] of CONFIG_OPTIONS) {
    const value = flags[option];
    if (value === undefined) continue;
    if (!group) body[field] = value;
    else body[group] = { ...body[group], [field]: group === 'notices' || !/^-?\d+$/.test(value) ? value : Number(value) };
  }
  return body;
}

// 설정 바꾸기(명령 config · sprint): 서버가 떠 있으면 서버가 쓰고 화면이 바로 따라옴. --dry-run 은 쓰지 않고 바뀔 것만,
// 서버가 꺼져 있으면 보드를 직접 읽어 같은 셈(잠금 · 들어온 길 표시 없이)
async function patchConfig(flags, body) {
  if (!flags['dry-run']) return write(flags, 'PATCH', '/api/config', body, (state, ctx) => changeConfig(state, body, ctx), (state, r) => r.answer);
  const conn = await connect(flags);
  const dry = { ...body, dryRun: true };
  return conn.base ? call(conn, flags, 'PATCH', '/api/config', dry)
    : (await readDirect(conn, flags, (state, by) => withTooLarge(state, changeConfig(state, dry, { by, via: 'cli', session: session(), at: localStamp(new Date()) })))).answer;
}

// 역할 글(people): 색 자리, 대화 상태(화면과 같은 낱말)
const slotText = (p) => (slotOf(p) ? t('people.slot', { n: slotOf(p) }) : p.color ? t('people.color', { color: p.color }) : t('people.noSlot'));
const TALK_NAMES = { listening: 'word.talk.listening', writing: 'word.talk.writing', resting: 'word.talk.resting', none: 'word.talk.none' };

// 역할의 대화 상태는 받는 차례대로: 자기 대화가 깨어 있으면(듣는 중 · 적는 중) 그 상태, 아니고 맡겼으면 맡은 역할의 대화(by)가 대신 받음,
// 아니면 자기 것(쉬는 중 · 대화 없음). 보기 줄과 --json 의 talk 가 같이 씀
function talkFor(state, p, at) {
  const own = talkOf(state, p.id, at);
  return p.host && !['listening', 'writing'].includes(own) ? { by: p.host, talk: talkOf(state, p.host, at) } : { by: p.id, talk: own };
}
// --json 의 talk: 빼지 않은 AI 역할마다 대화 상태(맡겨서 대신 받는 역할은 대신 받는 대화의 상태)
const talksOf = (state, at) => Object.fromEntries(state.config.people.filter((p) => p.kind === 'ai' && !p.handover).map((p) => [p.id, talkFor(state, p, at).talk]));

// 보기: 뺀 역할을 뺀 참여자마다 한 줄. 대화 상태(talkFor), 그 역할 몫으로 남은 글이 있으면 쌓인 글, 줄 끝에 역할 정의와 하는 일.
// 그 값이 이 컴퓨터의 화면 · 명령에서 저장한 값이 아니면(역할 줄에 안 실리는 칸, roleNotes 의 withheld) 끝에 그 말(빠진 칸만)
const HELD_NOTES = { harness: 'people.harnessHeld', about: 'people.aboutHeld' };
function peopleText(state, at) {
  const who = (id) => `${lineText(personOf(state.config, id)?.name ?? '')}(${idText(id)})`;
  const waiting = waitingOf(state);
  const fromFile = fromFileOf(state);
  return state.config.people.filter((p) => !p.handover).map((p) => {
    if (p.kind === 'human') return t('people.human', { who: who(p.id) });
    const { by, talk } = talkFor(state, p, at);
    const { withheld } = roleNotes(state, p);
    return [`${who(p.id)} ${slotText(p)}`, by === p.id ? t(TALK_NAMES[talk]) : t('word.talk.hosted', { name: who(by) }), waiting[p.id] && t('count.queued', { n: waiting[p.id] }),
      fromFile[p.id] && t('people.fromFile', { n: fromFile[p.id] }), harnessText(p), aboutText(p),
      withheld.length && t(withheld.length > 1 ? 'people.notesHeld' : HELD_NOTES[withheld[0]])]
      .filter(Boolean).join(' · ');
  }).join('\n');
}
// --json 의 withheld: 역할 정의 · 하는 일이 이 컴퓨터에서 저장한 값이 아닌 역할마다 그 칸들(없는 역할은 안 실음)
const withheldOf = (state) => Object.fromEntries(state.config.people.filter((p) => p.kind === 'ai')
  .map((p) => [p.id, roleNotes(state, p).withheld]).filter(([, fields]) => fields.length));

// 바꾼 결과 글. 더할 때 역할 정의가 있으면 그 이름, 다른 AI 와 이름 첫 글자가 같으면(동그라미 글자가 같아짐) 한 줄 더.
// 같은 값이라 바뀐 것이 없으면(답의 before 와 person 이 같음) 그 한 줄
function peopleChangedText(action, a) {
  const nameOf = (id) => lineText(a.people.find((p) => p.id === id)?.name ?? idText(id));
  const who = (id) => `${nameOf(id)}(${idText(id)})`;
  const { person } = a;
  const self = who(person.id);
  // 같은 값을 다시 저장해 기록만 남긴 역할 정의 · 하는 일(kept): 그 뒤로 역할 줄 · 훅 글에 실림
  if (a.kept) return t(a.kept === 'harness' ? 'people.keptHarness' : 'people.keptAbout', { who: self });
  if (JSON.stringify(a.before) === JSON.stringify(person)) return t('people.unchanged', { who: self });
  if (action === 'add') {
    const talk = a.listening ? t('people.talk.listening') : person.host ? t('people.talk.hosted', { who: who(person.host) }) : t('people.talk.none');
    const added = t('people.added', { name: nameOf(person.id), id: idText(person.id), slot: slotText(person) });
    // 이름 첫 글자가 같은 역할들: 조사는 첫 글자와 마지막 역할의 이름에 맞춤
    const same = a.sameInitial && t('people.sameInitial', { initial: Array.from(nameOf(person.id))[0], names: a.sameInitial.map(who).join(' · '), last: nameOf(a.sameInitial.at(-1)) });
    return [[added, harnessText(person), talk].filter(Boolean).join('. '), same].filter(Boolean).join('\n');
  }
  if (action === 'rename') return t('people.renamed', { old: lineText(a.before.name), who: self });
  if (action === 'host') return person.host ? t('people.hosted', { who: self, host: who(person.host) }) : t('people.unhosted', { who: self, name: nameOf(person.id) });
  if (action === 'harness') return person.harness ? t('people.harnessSet', { who: self, name: person.harness }) : t('people.harnessCleared', { who: self });
  if (action === 'about') return person.about ? t('people.aboutSet', { who: self }) : t('people.aboutCleared', { who: self });
  const removed = { who: self, to: nameOf(person.handover), n: a.moved.length, list: a.moved.join(', ') };
  return t(a.moved.length ? 'people.removedMoved' : 'people.removed', removed);
}

// 명령마다 (위치 인자, 옵션) → { data: --json 의 data, text: 사람이 읽는 출력 } 또는 없음(스스로 찍는 명령: serve, hook, wait, watch)
const COMMANDS = {
  // init · hook · survey · import · doctor · webp 는 project.js
  ...PROJECT_COMMANDS,

  async serve(args, flags) {
    const conn = await connect(flags);
    if (conn.base) fail('locked', t('err.cli.serving', { base: conn.base }));
    // --port 는 수만(빈 글 · 빈칸만은 Number 가 0 으로 읽으므로 수가 아닌 것으로)
    const port = flags.port === undefined ? undefined : flags.port.trim() ? Number(flags.port) : NaN;
    if (port !== undefined && !Number.isInteger(port)) fail('bad_request', t('err.cli.port', { port: lineText(flags.port, 20) }));
    const server = await startServer({ dir: conn.dir, port, allowDelivery: deliveryAllowed(flags['allow-delivery']) });
    console.log(t('cli.serving', { port: server.port, dir: conn.dir }));
    const stop = () => server.close().then(() => process.exit(0));
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  },

  // 설정 보기 · 바꾸기(규격 Ⅴ-2): 끝난 일의 확인 방식(--approve-done)과 상태 칸(--from 의 statuses, 빠지는 칸의 티켓은 moves).
  // 서버가 떠 있으면 서버가 쓰고 화면이 바로 따라옴. 아무 옵션이 없으면 지금 설정을 찍음
  async config(args, flags) {
    if (args.length) fail('bad_request', t('cli.usage.config'));
    const body = configBody(flags);
    if (!Object.keys(body).length) {
      const conn = await connect(flags);
      // 서버가 떠 있으면 서버의 설정(보드 답에 설정 쪽의 답을 얹음). 그 주소가 없는 옛 서버(not_found)면 보드 답의 줄만:
      // 보드 답의 check 는 마지막 점검 결과라 설정으로 읽지 않고, 새 설정의 줄과 --json 의 새 칸은 설정의 답을 받았을 때만
      const settings = conn.base ? await call(conn, flags, 'GET', '/api/config').catch((error) => (error.code === 'not_found' ? null : Promise.reject(error))) : null;
      const config = conn.base ? { ...(await call(conn, flags, 'GET', '/api/board')), ...settings } : await readConfig(conn.dir);
      const known = !conn.base || settings !== null;
      const { statuses, notices, wake, check, content, levels } = config;
      const sample = config.sample === true;
      return {
        data: { statuses, notices, sample, lang: langOf(config), ...(known && { wake, check, content, levels }) },
        text: [sample && t('config.sampleLine'), columnsText(statuses), modeText(notices.approveDone), ...(known ? settingsText(config) : [])].filter(Boolean).join('\n'),
      };
    }
    const answer = await patchConfig(flags, body);
    // 언어를 바꿨으면 쓴 뒤의 글은 새 언어로(미리 보기는 그대로). 깔린 스킬이 새 언어의 판과 다르면(다른 언어의 판 등)
    // init · doctor 와 같은 토막으로 한 줄 더(고치지 않음). 그 견주기가 실패해도 설정은 이미 바뀌었으므로 바꾼 답만
    if (!answer.changed.lang || flags['dry-run']) return { data: answer, text: configChangedText(answer) };
    setLang(answer.lang);
    const project = dirname((await connect(flags)).dir);
    const skill = await skillDiffers(project, answer.lang).catch(() => []);
    const skillLine = skill.length && t('config.skillDiffers', { path: join(project, '.claude', 'skills', 'openticket'), what: skill.join(' · ') });
    return { data: answer, text: [configChangedText(answer), skillLine].filter(Boolean).join('\n') };
  },

  // 스프린트 보기 · 더하기 · 고치기 · 빼기(규격 Ⅴ-2). 보기와 지금 목록은 설정 파일에서 바로 읽음(오늘이 든 스프린트는 끝에 지금).
  // 바꾸기는 설정 바꾸기(PATCH /api/config)의 sprints 통째로, 읽은 목록을 판(base)으로: 그사이 다른 곳이 바꿨으면 쓰지 않음(conflict)
  async sprint([action, arg], flags) {
    const config = await configOf(flags);
    const sprints = sprintsOf(config);
    if (!action) {
      const current = sprintOn(config, today())?.id ?? null;
      const line = (s) => `${s.id} ${nameText(s.name, 12)} ${s.start} ~ ${s.due}${s.id === current ? ` · ${t('cli.sprintNow')}` : ''}`;
      return { data: { sprints, current }, text: sprints.map(line).join('\n') || t('cli.noSprints') };
    }
    const opened = sprints.map(({ id, name, start, due }) => ({ id, name, start, due }));
    const usage = () => fail('bad_request', t('cli.usage.sprint'));
    const known = () => (opened.some((s) => s.id === arg) ? arg : fail('not_found', t('err.sprint.missing', { id: lineText(arg, 20) })));
    const lists = {
      add: () => [...opened, defined({ name: arg, start: flags.start, due: flags.due })],
      set: () => {
        const patch = defined({ name: flags.name, start: flags.start, due: flags.due });
        if (!Object.keys(patch).length) usage();
        const id = known();
        return opened.map((s) => (s.id === id ? { ...s, ...patch } : s));
      },
      remove: () => {
        const id = known();
        return opened.filter((s) => s.id !== id);
      },
    };
    if (!Object.hasOwn(lists, action) || !arg) usage();
    const answer = await patchConfig(flags, { sprints: lists[action](), base: { sprints: opened } });
    return { data: answer, text: Object.keys(answer.changed).length ? configChangedText(answer) : t('config.unchanged') };
  },

  // 역할 보기 · 바꾸기(규격 Ⅴ-2): 보기는 파일에서 바로 셈. 바꾸기는 더하기 · 이름 바꾸기 · 맡기기 · 맡김 풀기 · 역할 정의 · 하는 일(--none 은 지움) · 빼기,
  // 서버가 떠 있으면 서버가 쓰고 화면이 바로 따라옴
  async people([action, id, value], flags) {
    if (!action) {
      const state = await readBoard((await connect(flags)).dir);
      const at = localStamp(new Date());
      return { data: { people: state.config.people, waiting: waitingOf(state), fromFile: fromFileOf(state), talk: talksOf(state, at), withheld: withheldOf(state) }, text: peopleText(state, at) };
    }
    // 값 하나를 바꾸는 일(맡기기 · 역할 정의 · 하는 일): 값이 없으면 --none 으로만 지움
    const one = (field) => (flags.none || value ? { action, id, [field]: flags.none ? null : value } : fail('bad_request', t('people.usage')));
    const bodies = {
      add: () => defined({ action, id, name: value, host: flags.host, harness: flags.harness, about: flags.about }),
      rename: () => ({ action, id, name: value }),
      host: () => one('host'),
      harness: () => one('harness'),
      about: () => one('about'),
      remove: () => defined({ action, id, to: flags.to?.[0] }),
    };
    if (!Object.hasOwn(bodies, action) || !id) fail('bad_request', t('people.usage'));
    const body = bodies[action]();
    const answer = await write(flags, 'POST', '/api/people', body, (state, ctx) => changePeople(state, body, ctx), (state, r) => r.answer);
    return { data: answer, text: peopleChangedText(action, answer) };
  },

  async url(args, flags) {
    const conn = await connect(flags);
    if (!conn.base) fail('server_down', t('err.cli.serverDown'));
    const url = `${conn.base}/${session() ? `?session=${encodeURIComponent(session())}` : ''}`;
    return { data: { url }, text: url };
  },

  // 거르는 값이 보드에 없으면 거절(오타가 빈 목록으로 읽히지 않게, 글은 그 값을 받는 명령과 같음): --status 는 칸 번호, 또는 종류 이름(그 종류의 칸 모두,
  // 그 종류의 칸이 없으면 move 처럼 없는 칸), --owner 는 참여자, --level 은 단계, --sprint 는 스프린트 번호(none 이면 스프린트 없는 일),
  // --parent 는 티켓 번호(보관한 티켓도. 보드 답에는 빠지므로 파일에서 셈)
  async list(args, flags) {
    const conn = await connect(flags);
    const config = await readConfig(conn.dir);
    const value = (key) => lineText(flags[key], 20);
    if (flags.status !== undefined && !findStatus(config, flags.status)) fail('invalid_field', t('err.status.missing', { status: value('status') }), { field: 'status' });
    if (flags.owner !== undefined && !config.people.some((p) => p.id === flags.owner)) fail('invalid_field', t('err.person.missing', { id: value('owner') }), { field: 'owner' });
    if (flags.level !== undefined && !config.levels.some((l) => l.id === flags.level)) fail('invalid_field', t('err.level.missing', { level: value('level') }), { field: 'level' });
    if (![undefined, 'none'].includes(flags.sprint) && !sprintOf(config, flags.sprint)) fail('invalid_field', t('err.sprint.missing', { id: value('sprint') }), { field: 'sprint' });
    if (flags.parent !== undefined) await readBoard(conn.dir, (state) => Object.hasOwn(state.tickets, flags.parent) || fail('not_found', t('err.ticket.missing', { id: value('parent') })));
    // 보관한 티켓은 보드 답에서 빠지므로 파일에서 바로 읽음
    const cards = flags.archived ? await readDirect(conn, flags, (state, viewer) => toCards(state, viewer, true))
      : conn.base ? (await call(conn, flags, 'GET', '/api/board')).tickets : await readDirect(conn, flags, toCards);
    const status = (c) => flags.status === undefined || (KINDS.includes(flags.status) ? kindOf(config, c.status) === flags.status : c.status === flags.status);
    const sprint = (c) => flags.sprint === undefined || (c.sprint ?? null) === (flags.sprint === 'none' ? null : flags.sprint);
    const shown = cards.filter((c) => status(c) && sprint(c) && ['owner', 'level', 'parent'].every((key) => flags[key] === undefined || c[key] === flags[key]));
    return { data: shown, text: shown.map((c) => cardLine(c, config)).join('\n') || t('cli.noTickets') };
  },

  async show([id], flags) {
    ticketId(id);
    const conn = await connect(flags);
    const ticket = conn.base
      ? await call(conn, flags, 'GET', `/api/tickets/${id}`)
      : await readDirect(conn, flags, (state, viewer) => toFull(state, state.tickets[id] ?? fail('not_found', t('err.ticket.missing', { id })), viewer));
    // 파일에 있던 댓글(이 컴퓨터의 화면 · 명령에서 받지 않은 것, origin: 'file')은 그대로 보이되 끝에 한 줄로 짚음. 깨진 파일(brokenFile)도 한 줄
    const fromFile = ticket.comments.filter((c) => c.origin === 'file');
    const notice = fromFile.length && t('cli.showFromFile', { n: fromFile.length, ns: fromFile.slice(0, 5).map((c) => `#${c.n}`).join(' · ') + (fromFile.length > 5 ? ' …' : '') });
    const broken = ticket.brokenFile && t('cli.showBroken', { path: lineText(ticket.brokenFile, 60) });
    return { data: ticket, text: [ticketText(ticket, await readConfig(conn.dir)), notice, broken].filter(Boolean).join('\n') };
  },

  // --sprint 가 없으면 sprint 칸 없이 보내 만들기의 기본(task 는 오늘이 든 스프린트, 없으면 스프린트 없는 일)을 따르고, --sprint none 이면 null(스프린트 없는 일).
  // 든 스프린트는 답 줄 끝에
  async new([level, title], flags) {
    if (!level || !title) fail('bad_request', 'new <level> <title>');
    const config = await configOf(flags);
    const sprint = flags.sprint === 'none' ? null : flags.sprint;
    const body = defined({ level, title, parent: flags.parent, owner: flags.owner, start: flags.start, due: flags.due, sprint, confirm: flags.confirm });
    const ticket = await write(flags, 'POST', '/api/tickets', body,
      (state, ctx) => createTicket(state, body, ctx), (state, r, viewer) => toFull(state, r.ticket, viewer));
    return { data: ticket, text: `${t('cli.created', { id: ticket.id, title: oneLine(ticket.title) })}${sprintPart(config, ticket.sprint)}` };
  },

  // --sprint none 은 스프린트에서 뺌. 스프린트를 고쳤으면(--from 의 sprint 도) 답 줄 끝에 든 스프린트(new 와 같은 토막), 뺐으면 스프린트 없음
  async set([id], flags) {
    ticketId(id);
    const from = flags.from === undefined ? {} : readJsonArg(flags.from);
    const sprint = flags.sprint === 'none' ? null : flags.sprint;
    const patch = {
      ...from,
      ...defined({ title: flags.title, summary: flags.summary, owner: flags.owner, parent: flags.parent, start: flags.start, due: flags.due, sprint, archived: flags.archived }),
      ...(flags.confirm && { confirm: flags.confirm }),
    };
    if (!Object.keys(patch).length) fail('bad_request', t('err.cli.setNothing'));
    const result = await write(flags, 'PATCH', `/api/tickets/${id}`, patch,
      (state, ctx) => updateTicket(state, id, patch, ctx), (state, r, viewer) => ({ ticket: toFull(state, r.ticket, viewer), changes: r.changes }));
    const updated = t(result.ticket.archivedAt ? 'cli.updatedArchived' : 'cli.updated', { id, title: oneLine(result.ticket.title) });
    const sprintNote = Object.hasOwn(patch, 'sprint') ? sprintPart(await configOf(flags), result.ticket.sprint) || ` · ${t('cli.sprintNone')}` : '';
    return { data: result, text: `${updated}${sprintNote}${changedText(result.changes)}` };
  },

  async step([id, action, arg], flags) {
    ticketId(id);
    const at = (steps) => lineNumber(steps, arg, 'steps');
    const edits = {
      add: (steps) => (arg?.trim() ? [...steps, { text: arg, done: false }] : fail('bad_request', t('cli.usage.stepAdd'))),
      done: (steps) => steps.map((s, i) => (i === at(steps) ? { ...s, done: true } : s)),
      undo: (steps) => steps.map((s, i) => (i === at(steps) ? { ...s, done: false } : s)),
    };
    const edit = edits[action] ?? fail('bad_request', t('cli.usage.step'));
    const { ticket } = await patchList(flags, id, 'steps', edit);
    return { data: ticket, text: `${id} ${t('cli.steps', { done: ticket.steps.filter((s) => s.done).length, total: ticket.steps.length })}` };
  },

  async check([id, text], flags) {
    ticketId(id);
    if (!text?.trim()) fail('bad_request', t('cli.usage.check'));
    const images = (flags.image ?? []).map(Number);
    const { ticket } = await patchList(flags, id, 'checks', (checks) => [...checks, { text, verified: !flags.unverified, images }]);
    const verified = ticket.checks.filter((c) => c.verified).length;
    return { data: ticket, text: t('cli.checked', { id, verified, open: ticket.checks.length - verified }) };
  },

  async ask([id], flags) {
    ticketId(id);
    if (flags.from === undefined) fail('bad_request', t('cli.usage.ask'));
    const body = { ...readJsonArg(flags.from), ...(flags.confirm && { confirm: flags.confirm }) };
    const decision = await write(flags, 'PUT', `/api/tickets/${id}/decision`, body, (state, ctx) => askDecision(state, id, body, ctx), (state, r) => r.decision);
    return { data: decision, text: t('cli.asked', { id, ask: oneLine(decision.ask), keys: decision.options.map((o) => o.key).join(' · ') }) };
  },

  async decide([id, key], flags) {
    ticketId(id);
    if (!key) fail('bad_request', 'decide <id> <key>');
    const body = defined({ key, confirm: flags.confirm });
    const decision = await write(flags, 'POST', `/api/tickets/${id}/decision/pick`, body, (state, ctx) => pickDecision(state, id, body, ctx), (state, r) => r.decision);
    return { data: decision, text: t('cli.decided', { id, ask: oneLine(decision.ask), key: decision.picked }) };
  },

  // 사람이 대화에서 한 답을 옮겨 적기(decide 와 같은 길): 물음 번호는 4 · #4 · c4 · T-12:c4 모두 받음(내 차례 · 깨운 줄의 요청 번호 그대로)
  async answer([id, ask, text], flags) {
    ticketId(id);
    const n = Number(String(ask ?? '').match(/(\d+)$/)?.[1]);
    if (!Number.isInteger(n) || !text?.trim()) fail('bad_request', t('cli.usage.answer'));
    const body = { n, text };
    const comment = await write(flags, 'POST', `/api/tickets/${id}/answer`, body, (state, ctx) => answerAsk(state, id, body, ctx), (state, r) => r.comment);
    return { data: comment, text: t(comment.writtenBy ? 'cli.answeredWritten' : 'cli.answered', { id, n: comment.n, ask: n, by: idText(comment.by) }) };
  },

  // 그림은 이 명령에서 WebP 로 바꿔(보드의 한도를 넘으면 줄여) 보냄. 서버는 받은 WebP 의 한도만 봄
  async attach([id, file], flags) {
    ticketId(id);
    if (!file) fail('bad_request', t('cli.usage.attach'));
    const { maxBytes } = (await readConfig((await connect(flags)).dir)).content;
    const webp = toWebp(readInput(file), maxBytes);
    const name = flags.name ?? basename(file, extname(file));
    const image = await write(flags, 'POST', `/api/tickets/${id}/images?name=${encodeURIComponent(name)}`, webp.bytes,
      (state, ctx) => addImage(state, id, { name, bytes: webp.bytes }, ctx), (state, r) => r.image);
    const values = { id, n: image.n, name: oneLine(image.name), url: image.url, size: sizeText(webp.bytes.length), max: sizeText(maxBytes), k: 1 / webp.scale };
    return { data: { ...image, ...(webp.scale < 1 && { scale: webp.scale }) }, text: t(webp.scale < 1 ? 'cli.attachedShrunk' : 'cli.attached', values) };
  },

  // 내 차례(규격 Ⅳ-6): 고르기 · 승인 · 답하기. --all 이면 참고(fyi)까지. 파일에서 바로 셈.
  // 맡은 대화는 맡긴 역할 앞의 것도 보임: 줄에 "→ 그 역할"을 붙임(답할 때 --as 그 역할로 써야 그 역할의 차례가 풀림)
  async turn(args, flags) {
    const conn = await connect(flags);
    const { viewer, heard, requests, fromFile, broken } = await readDirect(conn, flags, (state, who) => {
      const all = listRequests(state);
      return {
        viewer: who, heard: [who, ...rolesHeardBy(state.config, who)], requests: all, fromFile: new Set(all.filter((r) => fromFileRequest(state, r)).map((r) => r.id)),
        broken: Object.values(state.broken).map((b) => b.path).sort(),
      };
    });
    const mine = requests.filter((r) => r.to.some((p) => heard.includes(p)) && r.state === 'waiting' && (flags.all || r.kind !== 'fyi'));
    // 파일에 있던 댓글(이 컴퓨터의 화면 · 명령에서 받지 않은 것)의 요청은 차례로 치지 않고 끝에 한 줄(--json 은 맨 위 칸 fromFile 에 그 번호들).
    // 읽는 길은 티켓마다(셋까지) openticket show 명령 하나씩
    const shown = mine.filter((r) => !fromFile.has(r.id));
    const skipped = mine.filter((r) => fromFile.has(r.id));
    const hosted = (r) => (r.to.includes(viewer) ? '' : ` → ${r.to.filter((p) => heard.includes(p)).map(idText).join(', ')}`);
    const line = (r) => `${t(KIND_NAMES[r.kind])} ${r.id} ${idText(r.by)}${hosted(r)}: ${oneLine(r.ask)}`;
    const notice = turnFileLine(skipped);
    // 깨진 티켓 · 댓글 파일: 그 티켓의 차례는 앞서 성하게 읽은 판으로만 셈(빠졌을 수 있음). 끝에 한 줄(경로는 한 줄로 펴서 60자까지, --json 은 맨 위 칸 brokenFiles 에 경로들)
    const brokenLine = broken.length && t('cli.turnBroken', { n: broken.length, paths: broken.slice(0, 3).map((path) => lineText(path, 60)).join(' · ') + (broken.length > 3 ? ' …' : '') });
    const more = { ...(skipped.length && { fromFile: skipped.map((r) => r.id) }), ...(broken.length && { brokenFiles: broken }) };
    return {
      data: shown, ...(Object.keys(more).length && { more }),
      text: [shown.map(line).join('\n') || t('cli.turnEmpty'), notice, brokenLine].filter(Boolean).join('\n'),
    };
  },

  // 대화창에 그릴 재료(규격 Ⅴ-4). 사람에게 보이는 그림이라 기본은 me 의 눈(안 읽음 표시), --as 로 바꿈
  async draw([what, id], flags) {
    const conn = await connect(flags);
    const state = await readBoard(conn.dir);
    const result = draw(state, { what, id, format: flags.format, viewer: flags.as ?? 'me', today: localStamp(new Date()).slice(0, 10) });
    return { data: result, text: result.body };
  },

  // 상태는 칸 번호나 종류 이름. 답의 둘째 토막: 자동으로 끝났으면 (자동)과 근거 수, 머물렀으면 기다리는 것,
  // 끝남으로 옮겼는데 사람의 승인(ask)을 기다리면 그 말
  async move([id, status], flags) {
    ticketId(id);
    const body = defined({ status, reason: flags.reason, confirm: flags.confirm });
    const result = await write(flags, 'POST', `/api/tickets/${id}/move`, body,
      (state, ctx) => moveTicket(state, id, body, ctx), (state, r, viewer) => moveAnswer(toFull(state, r.ticket, viewer), r));
    const config = await configOf(flags);
    const { ticket } = result;
    const name = lineText(statusName(config, ticket.status));
    const waitsForApproval = kindOf(config, findStatus(config, status)) === 'done' && kindOf(config, ticket.status) === 'review' && !result.held;
    const text = result.auto ? t('cli.movedAuto', { id, name, checks: ticket.checksVerified, images: ticket.imageCount })
      : result.held ? t('cli.movedHeld', { id, name, list: result.held.map((r) => `${t(KIND_NAMES[r.kind])} ${r.id}`).join(', ') })
      : waitsForApproval ? t('cli.movedWaiting', { id, name })
      : `${id} → ${name}`;
    return { data: result, text };
  },

  async comment([id, text], flags) {
    ticketId(id);
    if (flags.ask && flags.note) fail('bad_request', t('err.cli.askOrNote'));
    const replyTo = flags['reply-to'] === undefined ? undefined : Number(flags['reply-to']);
    const body = defined({ text, intent: flags.ask ? 'ask' : flags.note ? 'note' : undefined, to: flags.to ?? [], replyTo, confirm: flags.confirm });
    const comment = await write(flags, 'POST', `/api/tickets/${id}/comments`, body,
      (state, ctx) => addComment(state, id, body, ctx), (state, r) => r.comment);
    return { data: comment, text: t('cli.commented', { id, n: comment.n }) };
  },

  async point([id], flags) {
    const conn = await connect(flags);
    if (!conn.base) fail('server_down', t('err.cli.serverDown'));
    const pointer = id ? await call(conn, flags, 'PUT', '/api/pointer', { ticket: ticketId(id) }) : await call(conn, flags, 'GET', '/api/pointer');
    return { data: pointer, text: Object.entries(pointer).map(([who, p]) => `${idText(who)}: ${isTicketId(p?.ticket) ? p.ticket : '-'} (${isStamp(p?.at) ? p.at : '-'})`).join('\n') };
  },

  async events(args, flags) {
    const conn = await connect(flags);
    const since = Number(flags.since ?? 0);
    let events;
    let names;
    if (conn.base) {
      events = await call(conn, flags, 'GET', `/api/events?${new URLSearchParams(defined({ since: flags.since, ticket: flags.ticket }))}`);
      const board = await call(conn, flags, 'GET', '/api/board');
      names = { config: { people: board.people, statuses: board.statuses }, tickets: Object.fromEntries(board.tickets.map((c) => [c.id, c])) };
    } else {
      names = await readBoard(conn.dir);
      events = names.events.filter((e) => e.seq > since && (!flags.ticket || e.ticket === flags.ticket)).map((e) => (isLocalEvent(names, e) ? e : { ...e, origin: 'file' }));
    }
    // 파일에 있던 기록(서버 답에서는 origin: 'file')은 그대로 보이되 끝에 한 줄로 짚음
    const fromFile = events.filter((e) => e.origin === 'file');
    const notice = fromFile.length && t('event.fromFile', { n: fromFile.length, seqs: fromFile.slice(0, 5).map((e) => `#${e.seq}`).join(' · ') + (fromFile.length > 5 ? ' …' : '') });
    return { data: events, text: [...events.map((e) => eventLine(e, names)), notice].filter(Boolean).join('\n') || t('cli.noEvents') };
  },

  wait: (args, flags) => listen(flags, 'wait'),
  watch: (args, flags) => listen(flags, 'watch'),
};

async function main(argv) {
  const { values: flags, positionals } = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true, allowNegative: true });
  // 글은 찾은 보드의 언어로(설정을 못 읽으면 처음 값 ko). 보드가 아직 없으면(init 전, 보드 밖) --lang 의 언어, 없으면 ko.
  // 보드를 못 쓰는 까닭(프로젝트 밖으로 풀리는 링크 등)은 명령이 보드를 찾을 때 알림
  let board = null;
  try {
    board = flags.board ? givenBoard(flags.board) : findBoard(process.cwd());
  } catch {}
  const found = board && existsSync(join(board, 'config.json'));
  setLang(found ? langOf(await readConfig(board).catch(() => ({}))) : Object.hasOwn(LANGS, flags.lang) ? flags.lang : 'ko');
  const [command, ...args] = positionals;
  if (flags.help) return console.log(t('cli.usage'));
  const run = COMMANDS[command] ?? fail('bad_request', `${t('err.cli.command', { command: lineText(command ?? t('cli.missing'), 20) })}\n${t('cli.usage')}`);
  const result = await run(args, flags);
  if (!result) return;
  // 찍는 글은 마지막으로 한 번 더 거름: 글은 printText, --json 은 jsonText(text.js)
  if (flags.json) console.log(jsonText(JSON.stringify({ ok: true, spec: SPEC, data: result.data, ...result.more })));
  else console.log(printText(result.text));
}

// 인자 · JSON 을 못 읽은 글은 Node 가 지어 받은 값이 들어 있음: 글 전체를 한 줄로 펴서 200자까지(거절 글의 받은 값은 부르는 곳에서 20자)
main(process.argv.slice(2)).catch((error) => {
  const known = error instanceof OtError ? error
    : error.code?.startsWith('ERR_PARSE_ARGS') || error instanceof SyntaxError ? new OtError('bad_request', lineText(error.message, 200))
    : null;
  if (!known) {
    console.error(error);
    process.exitCode = 1;
    return;
  }
  if (process.argv.includes('--json')) console.log(jsonText(JSON.stringify({ ok: false, error: { code: known.code, message: known.message, details: known.details } })));
  else console.error(printText(`openticket: ${known.message} (${known.code})`));
  // 사람에게 묻고 같은 명령에 확인 표시를 붙여 다시(규격 Ⅵ-1)
  if (known.code === 'needs_confirm' && !process.argv.includes('--json')) {
    console.error(`  ${t('cli.confirmHint', { flags: known.details.kinds.map((kind) => `--confirm ${kind}`).join(' ') })}`);
  }
  process.exitCode = known.exitCode;
});
