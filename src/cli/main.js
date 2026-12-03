#!/usr/bin/env node
import { basename, extname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { langOf, setLang, t } from '../i18n.js';
import { OtError, fail } from '../core/errors.js';
import { SPEC, addComment, answerAsk, createTicket, moveTicket, updateTicket } from '../core/tickets.js';
import { eventLine, fromFileOf, talkOf, waitingOf } from '../core/events.js';
import { isLocalEvent } from '../core/origin.js';
import { aboutText, changePeople, harnessText, personOf, rolesHeardBy, slotOf } from '../core/people.js';
import { KINDS, KIND_LABELS, findStatus, firstOf, kindOf, statusName, toward } from '../core/statuses.js';
import { moveAnswer, toCards, toFull } from '../core/cards.js';
import { changeConfig } from '../core/config.js';
import { changesText } from '../core/dates.js';
import { askDecision, pickDecision } from '../core/decisions.js';
import { addImage, sizeText, toWebp } from '../core/images.js';
import { fromFileRequest, listRequests, turnFileLine } from '../core/requests.js';
import { isStamp, isTicketId } from '../core/forms.js';
import { blockText, idText, jsonText, lineText, oneLine, printText } from '../core/text.js';
import { localStamp } from '../core/time.js';
import { findBoard, loadBoard, readConfig } from '../store/board.js';
import { startServer } from '../server/server.js';
import { deliveryAllowed } from '../server/deliver.js';
import { call, connect, defined, listen, patchList, readDirect, readInput, readJsonArg, session, write } from './client.js';
import { KIND_NAMES, draw } from './draw.js';
import { PROJECT_COMMANDS } from './project.js';

// 명령줄 ↔ 서버(규격 Ⅴ-2). 서버가 떠 있으면 주소를 부르고, 꺼져 있으면 같은 core 와 store 로 파일을 직접 읽고 씀(Ⅴ-5)
const USAGE = `쓰는 법: openticket <명령> [옵션]
  init [--sample] [--no-skill] [--no-preview] [--no-hook]
                             보드 폴더 + 프로젝트에 스킬 · 미리보기 설정 · 훅 깔기(이미 있으면 그대로 둠)
  hook prompt                훅 글: 보드가 있으면 규칙과 지금 상태 서너 줄(Claude Code 가 말할 때마다 부름)
  survey [--since <날짜>] [--max <줄 수>]
                             이미 진행 중인 프로젝트를 옮길 재료(폴더 · 문서 · git 이력). 읽기만 함
  import --from <JSON 파일 또는 -> [--dry-run]
                             초안 여러 장을 한 번에 만들기(--dry-run 은 나무만 보여 줌)
  doctor                     보드 점검: 파일 모양, 상위 · 단계 · 날짜, 그림이 WebP 인지, 한도를 넘는 파일
  webp <그림 파일>... | --all
                             PNG 를 WebP 로 바꿔 옆에 둠(보드의 한도를 넘으면 줄임). --all 은 보드의 옛 그림을 한 번에
  serve [--port <n>] [--allow-delivery]
                             서버 띄우기(--allow-delivery: config.local.json 의 llm · api 보내기를 허락)
  url                        이 세션의 미리보기 주소
  config [--approve-done ask|notify|off] [--from <JSON 파일 또는 ->]
                             설정 보기 · 바꾸기: 끝난 일의 확인 방식, 상태 칸({"statuses": [...], "moves": {...}})
  people [add <번호> <이름> [--host <역할>] [--harness <이름>] [--about <글>] | rename <번호> <이름> | host <번호> <역할> | host <번호> --none
          | harness <번호> <이름> | harness <번호> --none | about <번호> <글> | about <번호> --none | remove <번호> --to <역할>]
                             AI 역할 보기 · 더하기 · 이름 바꾸기 · 맡기기(다른 역할의 대화가 대신 받음) · 역할 정의(에이전트 · 스킬 이름) · 하는 일(한 줄) · 빼기(넘겨받을 역할)
  list [--status --owner --level --parent --archived]
  show <id>
  new <level> <title> [--parent --owner --start --due]
  set <id> [--title --summary --owner --parent --start --due --archived | --no-archived] [--from <JSON 파일 또는 ->]
  move <id> <칸 번호 또는 종류 이름> [--reason <글>]
  step <id> add <글> | done <n> | undo <n>
  check <id> <글> [--image <n>]... [--unverified]
  ask <id> --from <JSON 파일 또는 ->    정하실 것 올리기
  decide <id> <key>          사람이 대화에서 고른 것을 옮겨 적기
  answer <id> <n> <답>       사람이 대화에서 한 답을 물음 댓글 #n 에 옮겨 적기
  comment <id> <글> (--ask 또는 --note) [--to <참여자>]... [--reply-to <n>]
  attach <id> <그림 파일> [--name <이름>]    그림 붙이기(PNG 는 WebP 로 바꿔 붙임)
  turn [--all]               내 차례(--all 이면 참고까지)
  draw board|gantt|turn|ticket <id> --format html|md|text
  point [<id>]               가리키기 읽기 · 바꾸기
  events [--since <n> --ticket <id>]
  wait [--since <n>]         한 번 대기: 깨우는 일이 오면 줄을 찍고 끝남
  watch                      계속 감시
공통: --json --as <참여자> --board <보드 폴더>, 쓰기 명령은 --confirm <알림 종류>`;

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
  'allow-delivery': { type: 'boolean' }, harness: { type: 'string' }, about: { type: 'string' },
};

const ticketId = (id) => (/^[MT]-\d+$/.test(id ?? '') ? id : fail('bad_request', `티켓 번호 모양이 아님: ${id ?? '(없음)'} (예 T-12)`));

// 칸 이름은 보드 설정의 것(config.json 을 바로 읽음)
const configOf = async (flags) => readConfig((await connect(flags)).dir);

// 보드 파일의 글을 줄에 실을 때: 한 줄 칸은 한 줄로(oneLine), 참여자 번호는 번호 꼴(idText), 여러 줄 칸은 둘째 줄부터 들여 씀(지어낸 줄이 머리 줄처럼 보이지 않게)
const cardLine = (c, config) => `${c.id} [${lineText(statusName(config, c.status))}] ${oneLine(c.title)} · ${c.owner == null ? '담당 없음' : idText(c.owner)} · ${c.stepsDone}/${c.stepsTotal}`
  + `${c.path.length ? ` · ${c.path.join(' › ')}` : ''}${c.unread ? ` · 안 읽은 댓글 ${c.unread}` : ''}`;
const indented = (label, text) => {
  const [first, ...rest] = blockText(text).split('\n');
  return [`${label}${first}`, ...rest.map((line) => `  ${line}`)];
};

function ticketText(t, config) {
  const lines = [
    `${t.id} ${oneLine(t.title)}`,
    `${oneLine(t.level)} · ${lineText(statusName(config, t.status))} · 담당 ${t.owner == null ? '없음' : idText(t.owner)}${t.path.length ? ` · 상위 ${t.path.join(' › ')}` : ''}`
      + `${t.start || t.due ? ` · ${t.start ?? '?'} ~ ${t.due ?? '?'}` : ''}`,
  ];
  if (t.summary) lines.push(`요약: ${oneLine(t.summary)} (${idText(t.summaryBy)})`);
  if (t.overview) lines.push(...Object.entries(t.overview).map(([key, text]) => `${key}: ${oneLine(text)}`));
  if (t.stepsTotal) lines.push(`작업 순서 ${t.stepsDone}/${t.stepsTotal}`, ...t.steps.map((s, i) => `  ${i + 1}. [${s.done ? 'x' : ' '}] ${oneLine(s.text)}`));
  if (t.progress) lines.push(...indented('진행: ', t.progress));
  lines.push(...indented('막힌 점: ', t.blocked ?? '없음'));
  if (t.checks.length) lines.push('확인', ...t.checks.map((c) => `  [${c.verified ? 'x' : ' '}] ${oneLine(c.text)}`));
  if (t.decision) lines.push(`정하실 것: ${oneLine(t.decision.ask)} ${t.decision.options.map((o) => `(${o.key}) ${oneLine(o.name)}`).join(' ')}${t.decision.picked ? ` → ${t.decision.picked}` : ' · 고르기 기다림'}`);
  if (t.images.length) lines.push(`그림: ${t.images.map((image) => `${image.n} ${oneLine(image.name)}`).join(', ')}`);
  if (t.children.length) lines.push(`하위: ${t.children.join(', ')}`);
  for (const c of t.comments) {
    lines.push(`#${c.n} ${idText(c.by)}${c.to.length ? ` → ${c.to.map(idText).join(', ')}` : ''} (${c.intent === 'ask' ? '물음' : '알림'}) ${c.at}`,
      ...blockText(c.text).split('\n').map((line) => `  ${line}`));
  }
  return lines.join('\n');
}

// 줄 번호(1부터)
function lineNumber(list, n, field) {
  const i = Number(n) - 1;
  if (!Number.isInteger(i) || !list[i]) fail('invalid_field', `없는 줄 번호: ${n ?? '(없음)'}`, { field });
  return i;
}

const changedText = (changes) => (changes?.length ? ` · 함께 바뀜: ${changesText(changes).join(', ')}` : '');

// 설정 글(config): 칸마다 이름(번호, 종류), 끝난 일의 확인 방식. 시연 보드(init --sample)면 첫 줄에 시연 보드 줄(스킬이 이 줄로 알아봄)
const SAMPLE_LINE = '시연 보드: 티켓 · 댓글 · 역할은 보여 주려고 지어낸 것';
const MODE_NAMES = { ask: '사람이 승인', notify: '자동으로 끝내고 보고', off: '자동으로 끝내기만' };
const columnsText = (statuses) => `상태 칸: ${statuses.map((s) => `${lineText(s.name)}(${s.id}, ${KIND_LABELS[s.kind]})`).join(' · ')}`;
const modeText = (mode) => `끝난 일의 확인: ${mode}(${MODE_NAMES[mode]})`;

// 바꾼 결과 글: 무엇이 바뀌었나, 새 칸, 옮긴 티켓, 자동으로 바꾸며 끝낸 일과 머문 일
function configChangedText(a) {
  const { statuses, approveDone } = a.changed;
  if (!statuses && !approveDone) return `바뀐 것 없음\n${columnsText(a.statuses)}\n${modeText(a.notices.approveDone)}`;
  const name = (kind) => lineText(statusName(a, firstOf(a, kind)));
  return [
    `설정 바꿈: ${[statuses && '상태 칸', approveDone && `확인 방식 ${approveDone.join(' → ')}`].filter(Boolean).join(', ')}`,
    statuses && columnsText(a.statuses),
    a.moved.length && `옮긴 티켓 ${a.moved.length}장: ${a.moved.map((m) => `${m.id} ${m.from} → ${m.to}`).join(', ')}`,
    a.done.length && `${name('review')}에 있던 ${a.done.length}장을 ${toward(name('done'))}${a.notices.approveDone === 'notify' ? ', 새로 끝난 일로 알림' : ''}: ${a.done.join(', ')}`,
    a.held.length && `물음이 남아 머묾 ${a.held.length}장: ${a.held.map((h) => `${h.id}(${h.waiting.map((r) => `${KIND_NAMES[r.kind]} ${r.id}`).join(', ')})`).join(' · ')}`,
  ].filter(Boolean).join('\n');
}

// 역할 글(people). 조사는 받침에 맞춤(한글이 아닌 끝은 받침 없음으로 셈): 이 · 가, 은 · 는, 과 · 와
const josa = (word, withFinal, without) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code < 11172 && code % 28 ? withFinal : without;
};
const slotText = (p) => (slotOf(p) ? `자리 ${slotOf(p)}` : p.color ? `색 ${p.color}` : '자리 없음');
const TALK_NAMES = { listening: '듣는 중', writing: '적는 중', resting: '쉬는 중', none: '대화 없음' };
const PEOPLE_USAGE = 'people [add <번호> <이름> [--host <역할>] [--harness <이름>] [--about <글>] | rename <번호> <이름> | host <번호> <역할> | host <번호> --none'
  + ' | harness <번호> <이름> | harness <번호> --none | about <번호> <글> | about <번호> --none | remove <번호> --to <역할>]';

// 이 파일이 새로 내는 글(언어 묶음으로 옮길 자리): 역할 정의 · 하는 일을 바꾼 결과, 같은 값이라 바뀐 것이 없을 때
const TEXT = {
  harnessSet: (who, name) => `바꿈: ${who}의 역할 정의 → ${name}. 새로 듣는 대화부터 이 정의를 읽어요`,
  harnessCleared: (who) => `지움: ${who}의 역할 정의`,
  aboutSet: (who) => `바꿈: ${who}의 하는 일`,
  aboutCleared: (who) => `지움: ${who}의 하는 일`,
  unchanged: (who) => `바뀐 것 없음: ${who}`,
};

// 역할의 대화 상태는 받는 차례대로: 자기 대화가 깨어 있으면(듣는 중 · 적는 중) 그 상태, 아니고 맡겼으면 맡은 역할의 대화(by)가 대신 받음,
// 아니면 자기 것(쉬는 중 · 대화 없음). 보기 줄과 --json 의 talk 가 같이 씀
function talkFor(state, p, at) {
  const own = talkOf(state, p.id, at);
  return p.host && !['listening', 'writing'].includes(own) ? { by: p.host, talk: talkOf(state, p.host, at) } : { by: p.id, talk: own };
}
// --json 의 talk: 빼지 않은 AI 역할마다 대화 상태(맡겨서 대신 받는 역할은 대신 받는 대화의 상태)
const talksOf = (state, at) => Object.fromEntries(state.config.people.filter((p) => p.kind === 'ai' && !p.handover).map((p) => [p.id, talkFor(state, p, at).talk]));

// 보기: 뺀 역할을 뺀 참여자마다 한 줄. 대화 상태(talkFor), 그 역할 몫으로 남은 글이 있으면 쌓인 글, 줄 끝에 역할 정의와 하는 일
function peopleText(state, at) {
  const who = (id) => `${lineText(personOf(state.config, id)?.name ?? '')}(${idText(id)})`;
  const waiting = waitingOf(state);
  const fromFile = fromFileOf(state);
  return state.config.people.filter((p) => !p.handover).map((p) => {
    if (p.kind === 'human') return `${who(p.id)} 사람`;
    const { by, talk } = talkFor(state, p, at);
    return [`${who(p.id)} ${slotText(p)}`, by === p.id ? TALK_NAMES[talk] : `${who(by)} 대화가 대신 받음`, waiting[p.id] && `쌓인 글 ${waiting[p.id]}건`,
      fromFile[p.id] && t('people.fromFile', { n: fromFile[p.id] }), harnessText(p), aboutText(p)]
      .filter(Boolean).join(' · ');
  }).join('\n');
}

// 바꾼 결과 글. 더할 때 역할 정의가 있으면 그 이름, 다른 AI 와 이름 첫 글자가 같으면(동그라미 글자가 같아짐) 한 줄 더.
// 같은 값이라 바뀐 것이 없으면(답의 before 와 person 이 같음) 그 한 줄
function peopleChangedText(action, a) {
  const nameOf = (id) => lineText(a.people.find((p) => p.id === id)?.name ?? idText(id));
  const who = (id) => `${nameOf(id)}(${idText(id)})`;
  const { person } = a;
  const self = who(person.id);
  // 같은 값을 다시 저장해 기록만 남긴 역할 정의 · 하는 일(kept): 그 뒤로 역할 줄 · 훅 글에 실림
  if (a.kept) return t(a.kept === 'harness' ? 'people.keptHarness' : 'people.keptAbout', { who: self });
  if (JSON.stringify(a.before) === JSON.stringify(person)) return TEXT.unchanged(self);
  if (action === 'add') {
    const talk = a.listening ? '이 역할로 듣는 대화가 받아요' : person.host ? `${who(person.host)} 대화가 대신 받아요` : '이 역할로 듣는 대화가 아직 없어요';
    const initial = Array.from(nameOf(person.id))[0];
    const same = a.sameInitial && `이름 첫 글자 '${initial}'${josa(initial, '이', '가')} ${a.sameInitial.map(who).join(' · ')}${josa(nameOf(a.sameInitial.at(-1)), '과', '와')} 같아 동그라미 표시로는 갈라지지 않아요`;
    return [[`더함: ${nameOf(person.id)}(${idText(person.id)}, ${slotText(person)})`, harnessText(person), talk].filter(Boolean).join('. '), same].filter(Boolean).join('\n');
  }
  if (action === 'rename') return `바꿈: ${lineText(a.before.name)} → ${self}. 지난 기록도 새 이름으로 보여요`;
  if (action === 'host') return person.host ? `맡김: ${self}의 글을 ${who(person.host)} 대화가 받아요` : `맡김 풂: ${self}${josa(nameOf(person.id), '은', '는')} 자기 대화로 받아요`;
  if (action === 'harness') return person.harness ? TEXT.harnessSet(self, person.harness) : TEXT.harnessCleared(self);
  if (action === 'about') return person.about ? TEXT.aboutSet(self) : TEXT.aboutCleared(self);
  return `뺌: ${self}. 넘겨받음: ${nameOf(person.handover)}${a.moved.length ? `. 담당을 옮긴 티켓 ${a.moved.length}장: ${a.moved.join(', ')}` : ''}`;
}

// 명령마다 (위치 인자, 옵션) → { data: --json 의 data, text: 사람이 읽는 출력 } 또는 없음(스스로 찍는 명령: serve, hook, wait, watch)
const COMMANDS = {
  // init · hook · survey · import · doctor · webp 는 project.js
  ...PROJECT_COMMANDS,

  async serve(args, flags) {
    const conn = await connect(flags);
    if (conn.base) fail('locked', `서버가 이미 떠 있음: ${conn.base}`);
    const port = flags.port === undefined ? undefined : Number(flags.port);
    if (port !== undefined && !Number.isInteger(port)) fail('bad_request', `--port 는 수: ${flags.port}`);
    const server = await startServer({ dir: conn.dir, port, allowDelivery: deliveryAllowed(flags['allow-delivery']) });
    console.log(`openticket 서버: http://127.0.0.1:${server.port} (보드 ${conn.dir})`);
    const stop = () => server.close().then(() => process.exit(0));
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  },

  // 설정 보기 · 바꾸기(규격 Ⅴ-2): 끝난 일의 확인 방식(--approve-done)과 상태 칸(--from 의 statuses, 빠지는 칸의 티켓은 moves).
  // 서버가 떠 있으면 서버가 쓰고 화면이 바로 따라옴. 아무 옵션이 없으면 지금 설정을 찍음
  async config(args, flags) {
    if (args.length) fail('bad_request', 'config [--approve-done ask|notify|off] [--from <JSON 파일 또는 ->]');
    const from = flags.from === undefined ? {} : readJsonArg(flags.from);
    const body = { ...from, ...(flags['approve-done'] !== undefined && { notices: { ...from.notices, approveDone: flags['approve-done'] } }) };
    if (!Object.keys(body).length) {
      const conn = await connect(flags);
      const config = conn.base ? await call(conn, flags, 'GET', '/api/board') : await readConfig(conn.dir);
      const sample = config.sample === true;
      return {
        data: { statuses: config.statuses, notices: config.notices, sample, lang: langOf(config) },
        text: [sample && SAMPLE_LINE, columnsText(config.statuses), modeText(config.notices.approveDone)].filter(Boolean).join('\n'),
      };
    }
    const answer = await write(flags, 'PATCH', '/api/config', body, (state, ctx) => changeConfig(state, body, ctx), (state, r) => r.answer);
    return { data: answer, text: configChangedText(answer) };
  },

  // 역할 보기 · 바꾸기(규격 Ⅴ-2): 보기는 파일에서 바로 셈. 바꾸기는 더하기 · 이름 바꾸기 · 맡기기 · 맡김 풀기 · 역할 정의 · 하는 일(--none 은 지움) · 빼기,
  // 서버가 떠 있으면 서버가 쓰고 화면이 바로 따라옴
  async people([action, id, value], flags) {
    if (!action) {
      const state = await loadBoard((await connect(flags)).dir);
      const at = localStamp(new Date());
      return { data: { people: state.config.people, waiting: waitingOf(state), fromFile: fromFileOf(state), talk: talksOf(state, at) }, text: peopleText(state, at) };
    }
    // 값 하나를 바꾸는 일(맡기기 · 역할 정의 · 하는 일): 값이 없으면 --none 으로만 지움
    const one = (field) => (flags.none || value ? { action, id, [field]: flags.none ? null : value } : fail('bad_request', PEOPLE_USAGE));
    const bodies = {
      add: () => defined({ action, id, name: value, host: flags.host, harness: flags.harness, about: flags.about }),
      rename: () => ({ action, id, name: value }),
      host: () => one('host'),
      harness: () => one('harness'),
      about: () => one('about'),
      remove: () => defined({ action, id, to: flags.to?.[0] }),
    };
    if (!Object.hasOwn(bodies, action) || !id) fail('bad_request', PEOPLE_USAGE);
    const body = bodies[action]();
    const answer = await write(flags, 'POST', '/api/people', body, (state, ctx) => changePeople(state, body, ctx), (state, r) => r.answer);
    return { data: answer, text: peopleChangedText(action, answer) };
  },

  async url(args, flags) {
    const conn = await connect(flags);
    if (!conn.base) fail('server_down', '서버가 꺼져 있음: openticket serve');
    const url = `${conn.base}/${session() ? `?session=${encodeURIComponent(session())}` : ''}`;
    return { data: { url }, text: url };
  },

  // --status 는 칸 번호, 또는 종류 이름(그 종류의 칸 모두)
  async list(args, flags) {
    const conn = await connect(flags);
    const config = await readConfig(conn.dir);
    // 보관한 티켓은 보드 답에서 빠지므로 파일에서 바로 읽음
    const cards = flags.archived ? await readDirect(conn, flags, (state, viewer) => toCards(state, viewer, true))
      : conn.base ? (await call(conn, flags, 'GET', '/api/board')).tickets : await readDirect(conn, flags, toCards);
    const status = (c) => flags.status === undefined || (KINDS.includes(flags.status) ? kindOf(config, c.status) === flags.status : c.status === flags.status);
    const shown = cards.filter((c) => status(c) && ['owner', 'level', 'parent'].every((key) => flags[key] === undefined || c[key] === flags[key]));
    return { data: shown, text: shown.map((c) => cardLine(c, config)).join('\n') || '(티켓 없음)' };
  },

  async show([id], flags) {
    ticketId(id);
    const conn = await connect(flags);
    const ticket = conn.base
      ? await call(conn, flags, 'GET', `/api/tickets/${id}`)
      : await readDirect(conn, flags, (state, viewer) => toFull(state, state.tickets[id] ?? fail('not_found', `없는 티켓: ${id}`), viewer));
    // 파일에 있던 댓글(이 컴퓨터의 화면 · 명령에서 받지 않은 것, origin: 'file')은 그대로 보이되 끝에 한 줄로 짚음
    const fromFile = ticket.comments.filter((c) => c.origin === 'file');
    const notice = fromFile.length && t('cli.showFromFile', { n: fromFile.length, ns: fromFile.slice(0, 5).map((c) => `#${c.n}`).join(' · ') + (fromFile.length > 5 ? ' …' : '') });
    return { data: ticket, text: [ticketText(ticket, await readConfig(conn.dir)), notice].filter(Boolean).join('\n') };
  },

  async new([level, title], flags) {
    if (!level || !title) fail('bad_request', 'new <level> <title>');
    const body = defined({ level, title, parent: flags.parent, owner: flags.owner, start: flags.start, due: flags.due, confirm: flags.confirm });
    const ticket = await write(flags, 'POST', '/api/tickets', body,
      (state, ctx) => createTicket(state, body, ctx), (state, r, viewer) => toFull(state, r.ticket, viewer));
    return { data: ticket, text: `${ticket.id} 만듦: ${oneLine(ticket.title)}` };
  },

  async set([id], flags) {
    ticketId(id);
    const from = flags.from === undefined ? {} : readJsonArg(flags.from);
    const patch = {
      ...from,
      ...defined({ title: flags.title, summary: flags.summary, owner: flags.owner, parent: flags.parent, start: flags.start, due: flags.due, archived: flags.archived }),
      ...(flags.confirm && { confirm: flags.confirm }),
    };
    if (!Object.keys(patch).length) fail('bad_request', '고칠 칸이 없음: --title, --summary, --owner, --parent, --start, --due, --archived 또는 --from');
    const result = await write(flags, 'PATCH', `/api/tickets/${id}`, patch,
      (state, ctx) => updateTicket(state, id, patch, ctx), (state, r, viewer) => ({ ticket: toFull(state, r.ticket, viewer), changes: r.changes }));
    return { data: result, text: `${id} 고침: ${oneLine(result.ticket.title)}${result.ticket.archivedAt ? ' (보관함)' : ''}${changedText(result.changes)}` };
  },

  async step([id, action, arg], flags) {
    ticketId(id);
    const at = (steps) => lineNumber(steps, arg, 'steps');
    const edits = {
      add: (steps) => (arg?.trim() ? [...steps, { text: arg, done: false }] : fail('bad_request', 'step <id> add <글>')),
      done: (steps) => steps.map((s, i) => (i === at(steps) ? { ...s, done: true } : s)),
      undo: (steps) => steps.map((s, i) => (i === at(steps) ? { ...s, done: false } : s)),
    };
    const edit = edits[action] ?? fail('bad_request', 'step <id> add <글> | done <n> | undo <n>');
    const { ticket } = await patchList(flags, id, 'steps', edit);
    return { data: ticket, text: `${id} 작업 순서 ${ticket.steps.filter((s) => s.done).length}/${ticket.steps.length}` };
  },

  async check([id, text], flags) {
    ticketId(id);
    if (!text?.trim()) fail('bad_request', 'check <id> <글> [--image <n>] [--unverified]');
    const images = (flags.image ?? []).map(Number);
    const { ticket } = await patchList(flags, id, 'checks', (checks) => [...checks, { text, verified: !flags.unverified, images }]);
    const verified = ticket.checks.filter((c) => c.verified).length;
    return { data: ticket, text: `${id} 확인한 것 ${verified} · 못 한 것 ${ticket.checks.length - verified}` };
  },

  async ask([id], flags) {
    ticketId(id);
    if (flags.from === undefined) fail('bad_request', 'ask <id> --from <JSON 파일 또는 ->: {ask, note, options: [{key, name, what, risk, recommended}]}');
    const body = { ...readJsonArg(flags.from), ...(flags.confirm && { confirm: flags.confirm }) };
    const decision = await write(flags, 'PUT', `/api/tickets/${id}/decision`, body, (state, ctx) => askDecision(state, id, body, ctx), (state, r) => r.decision);
    return { data: decision, text: `${id} 정하실 것 올림: ${oneLine(decision.ask)} (${decision.options.map((o) => o.key).join(' · ')})` };
  },

  async decide([id, key], flags) {
    ticketId(id);
    if (!key) fail('bad_request', 'decide <id> <key>');
    const body = defined({ key, confirm: flags.confirm });
    const decision = await write(flags, 'POST', `/api/tickets/${id}/decision/pick`, body, (state, ctx) => pickDecision(state, id, body, ctx), (state, r) => r.decision);
    return { data: decision, text: `${id} ${oneLine(decision.ask)}: ${decision.picked} 고름` };
  },

  // 사람이 대화에서 한 답을 옮겨 적기(decide 와 같은 길): 물음 번호는 4 · #4 · c4 · T-12:c4 모두 받음(내 차례 · 깨운 줄의 요청 번호 그대로)
  async answer([id, ask, text], flags) {
    ticketId(id);
    const n = Number(String(ask ?? '').match(/(\d+)$/)?.[1]);
    if (!Number.isInteger(n) || !text?.trim()) fail('bad_request', 'answer <id> <물음 댓글 번호> <사람의 답>');
    const body = { n, text };
    const comment = await write(flags, 'POST', `/api/tickets/${id}/answer`, body, (state, ctx) => answerAsk(state, id, body, ctx), (state, r) => r.comment);
    return { data: comment, text: `${id} 댓글 #${comment.n}: #${n} 에 ${idText(comment.by)} 의 답${comment.writtenBy ? '을 옮겨 적음' : ''}` };
  },

  // 그림은 이 명령에서 WebP 로 바꿔(보드의 한도를 넘으면 줄여) 보냄. 서버는 받은 WebP 의 한도만 봄
  async attach([id, file], flags) {
    ticketId(id);
    if (!file) fail('bad_request', 'attach <id> <그림 파일> [--name <이름>]');
    const { maxBytes } = (await readConfig((await connect(flags)).dir)).content;
    const webp = toWebp(readInput(file), maxBytes);
    const name = flags.name ?? basename(file, extname(file));
    const image = await write(flags, 'POST', `/api/tickets/${id}/images?name=${encodeURIComponent(name)}`, webp.bytes,
      (state, ctx) => addImage(state, id, { name, bytes: webp.bytes }, ctx), (state, r) => r.image);
    const shrunk = webp.scale < 1 ? ` · 한도 ${sizeText(maxBytes)} 에 맞춰 가로 세로를 1/${1 / webp.scale} 로 줄임` : '';
    return { data: { ...image, ...(webp.scale < 1 && { scale: webp.scale }) }, text: `${id} 그림 ${image.n} 붙임: ${oneLine(image.name)} (${image.url}) · WebP ${sizeText(webp.bytes.length)}${shrunk}` };
  },

  // 내 차례(규격 Ⅳ-6): 고르기 · 승인 · 답하기. --all 이면 참고(fyi)까지. 파일에서 바로 셈.
  // 맡은 대화는 맡긴 역할 앞의 것도 보임: 줄에 "→ 그 역할"을 붙임(답할 때 --as 그 역할로 써야 그 역할의 차례가 풀림)
  async turn(args, flags) {
    const conn = await connect(flags);
    const { viewer, heard, requests, fromFile } = await readDirect(conn, flags, (state, who) => {
      const all = listRequests(state);
      return { viewer: who, heard: [who, ...rolesHeardBy(state.config, who)], requests: all, fromFile: new Set(all.filter((r) => fromFileRequest(state, r)).map((r) => r.id)) };
    });
    const mine = requests.filter((r) => r.to.some((p) => heard.includes(p)) && r.state === 'waiting' && (flags.all || r.kind !== 'fyi'));
    // 파일에 있던 댓글(이 컴퓨터의 화면 · 명령에서 받지 않은 것)의 요청은 차례로 치지 않고 끝에 한 줄(--json 은 맨 위 칸 fromFile 에 그 번호들).
    // 읽는 길은 티켓마다(셋까지) openticket show 명령 하나씩
    const shown = mine.filter((r) => !fromFile.has(r.id));
    const skipped = mine.filter((r) => fromFile.has(r.id));
    const hosted = (r) => (r.to.includes(viewer) ? '' : ` → ${r.to.filter((p) => heard.includes(p)).map(idText).join(', ')}`);
    const line = (r) => `${KIND_NAMES[r.kind]} ${r.id} ${idText(r.by)}${hosted(r)}: ${oneLine(r.ask)}`;
    const notice = turnFileLine(skipped);
    return {
      data: shown, ...(skipped.length && { more: { fromFile: skipped.map((r) => r.id) } }),
      text: [shown.map(line).join('\n') || '지금은 내 차례가 없어요', notice].filter(Boolean).join('\n'),
    };
  },

  // 대화창에 그릴 재료(규격 Ⅴ-4). 사람에게 보이는 그림이라 기본은 me 의 눈(안 읽음 표시), --as 로 바꿈
  async draw([what, id], flags) {
    const conn = await connect(flags);
    const state = await loadBoard(conn.dir);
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
    const text = result.auto ? `${id} → ${name}(자동). 확인한 것 ${ticket.checksVerified}건 · 그림 ${ticket.imageCount}장`
      : result.held ? `${id} → ${name}. 기다리는 것: ${result.held.map((r) => `${KIND_NAMES[r.kind]} ${r.id}`).join(', ')}`
      : waitsForApproval ? `${id} → ${name}. 사람의 승인을 기다림`
      : `${id} → ${name}`;
    return { data: result, text };
  },

  async comment([id, text], flags) {
    ticketId(id);
    if (flags.ask && flags.note) fail('bad_request', '--ask 와 --note 가운데 하나만');
    const replyTo = flags['reply-to'] === undefined ? undefined : Number(flags['reply-to']);
    const body = defined({ text, intent: flags.ask ? 'ask' : flags.note ? 'note' : undefined, to: flags.to ?? [], replyTo, confirm: flags.confirm });
    const comment = await write(flags, 'POST', `/api/tickets/${id}/comments`, body,
      (state, ctx) => addComment(state, id, body, ctx), (state, r) => r.comment);
    return { data: comment, text: `${id} 댓글 #${comment.n}` };
  },

  async point([id], flags) {
    const conn = await connect(flags);
    if (!conn.base) fail('server_down', '서버가 꺼져 있음: openticket serve');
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
      names = await loadBoard(conn.dir);
      events = names.events.filter((e) => e.seq > since && (!flags.ticket || e.ticket === flags.ticket)).map((e) => (isLocalEvent(names, e) ? e : { ...e, origin: 'file' }));
    }
    // 파일에 있던 기록(서버 답에서는 origin: 'file')은 그대로 보이되 끝에 한 줄로 짚음
    const fromFile = events.filter((e) => e.origin === 'file');
    const notice = fromFile.length && t('event.fromFile', { n: fromFile.length, seqs: fromFile.slice(0, 5).map((e) => `#${e.seq}`).join(' · ') + (fromFile.length > 5 ? ' …' : '') });
    return { data: events, text: [...events.map((e) => eventLine(e, names)), notice].filter(Boolean).join('\n') || '(기록 없음)' };
  },

  wait: (args, flags) => listen(flags, 'wait'),
  watch: (args, flags) => listen(flags, 'watch'),
};

async function main(argv) {
  const { values: flags, positionals } = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true, allowNegative: true });
  // 글은 찾은 보드의 언어로(보드가 없거나 설정을 못 읽으면 처음 값 ko). 보드를 못 쓰는 까닭(프로젝트 밖으로 풀리는 링크 등)은 명령이 보드를 찾을 때 알림
  let board = null;
  try {
    board = flags.board ? resolve(flags.board) : findBoard(process.cwd());
  } catch {}
  if (board) setLang(langOf(await readConfig(board).catch(() => ({}))));
  const [command, ...args] = positionals;
  if (flags.help) return console.log(USAGE);
  const run = COMMANDS[command] ?? fail('bad_request', `모르는 명령: ${command ?? '(없음)'}\n${USAGE}`);
  const result = await run(args, flags);
  if (!result) return;
  // 찍는 글은 마지막으로 한 번 더 거름: 글은 printText, --json 은 jsonText(text.js)
  if (flags.json) console.log(jsonText(JSON.stringify({ ok: true, spec: SPEC, data: result.data, ...result.more })));
  else console.log(printText(result.text));
}

main(process.argv.slice(2)).catch((error) => {
  const known = error instanceof OtError ? error
    : error.code?.startsWith('ERR_PARSE_ARGS') || error instanceof SyntaxError ? new OtError('bad_request', error.message)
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
    console.error(`  사람에게 물은 뒤 같은 명령에 ${known.details.kinds.map((kind) => `--confirm ${kind}`).join(' ')} 를 붙여 다시`);
  }
  process.exitCode = known.exitCode;
});
