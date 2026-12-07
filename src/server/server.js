import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import http from 'node:http';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OtError, fail } from '../core/errors.js';
import { SPEC, addComment, answerAsk, checkConfig, checkTextSize, createTicket, moveTicket, updateTicket } from '../core/tickets.js';
import { actorOf, eventLine, eventsFor, isSession, listenerState, makeEvent, startSeq } from '../core/events.js';
import { isLocalEvent } from '../core/origin.js';
import { boardOf, moveAnswer, toFull } from '../core/cards.js';
import { changeConfig, lastChanges, settingsOf } from '../core/config.js';
import { planDates } from '../core/dates.js';
import { askDecision, pickDecision } from '../core/decisions.js';
import { checkBoard } from '../core/doctor.js';
import { isCount, isSessionId, isTicketId } from '../core/forms.js';
import { addImage, convertImages } from '../core/images.js';
import { importTickets } from '../core/imports.js';
import { changePeople, heldLine, personOf, roleNotes, rolesHeardBy } from '../core/people.js';
import { fromFileRequest, listReports, listRequests } from '../core/requests.js';
import { sprintsOf } from '../core/sprints.js';
import { idText, nameText, printText } from '../core/text.js';
import { localStamp } from '../core/time.js';
import { langOf, setLang, t } from '../i18n.js';
import {
  acquireLock, claimRun, commit, listenersFile, loadBoard, readConfigFile, readImageFile, releaseLock, reloadFile, removeRun, scanFiles, ticketFiles, watchConfig, watchTickets,
  withTooLarge, writeListenersFile, writeRun,
} from '../store/board.js';
import { distrustTracked } from '../cli/survey.js';
import { toWebpAside } from './convert.js';
import { deliverAll, deliveryGate, forgetResting } from './deliver.js';
import { SAME_ORIGIN, listenFrom, ok, readBody, readImage, send, serveImage, servePage } from './http.js';

// 화면 ↔ 서버(규격 Ⅴ-1). 127.0.0.1 에만 뜸. 화면 파일은 이 저장소의 web/
const VIAS = ['preview', 'browser', 'cli'];
const now = () => localStamp(new Date());
// 보드 점검 기록(board.checked)에 담는 문제 수. 나머지는 openticket doctor 로
const SHOWN_PROBLEMS = 20;

// 파일에 있던 기록의 한 줄(깨운 줄 끝): 'openticket file:' 로 시작하고 건수 · 차례 번호(다섯까지) · 읽는 길만, 보드의 글은 싣지 않음
const fileLine = (events) => t('wait.fromFile', {
  n: events.length, since: events[0].seq - 1,
  seqs: `${events.slice(0, 5).map((e) => `#${e.seq}`).join(' · ')}${events.length > 5 ? ' …' : ''}`,
});

// 듣기 시작할 때의 역할 줄: 줄머리 'openticket role:' 은 AI 가 알아보는 열쇠라 언어와 상관없이 그대로(뒤의 글만 그 언어)
const roleLine = (text) => `openticket role: ${text}`;

/**
 * 명령줄에 그대로 쳐서 되는 낱말: 셸이 가르는 글자(빈칸, 따옴표, $, ~ 등)가 들었거나 비었으면 작은따옴표로 감쌈.
 * @param {string} word
 * @returns {string}
 */
export const shellWord = (word) => (/^[\p{L}\p{N}_./:@+,-]+$/u.test(word) ? word : `'${word.replaceAll("'", "'\\''")}'`);
// 이 컴퓨터에서 이 도구를 부르는 명령의 앞부분(보드 답의 command, init 의 '다음' 줄): npm link 를 했는지 몰라 늘 node 와 main.js 의 절대 경로
export const COMMAND = `node ${shellWord(fileURLToPath(new URL('../cli/main.js', import.meta.url)))}`;

/**
 * 보드 서버를 띄움: 보드를 읽어 설정을 검사하고, 쓰기 잠금을 쥐고, tickets/ · config.json 을 감시하고, 빈 포트에 뜬 뒤 run/server.json 을 씀.
 * @param {object} options
 * @param {string} options.dir 보드 폴더
 * @param {number} [options.port] 처음 해 볼 포트. 없으면 config.local.json 의 port(기본 4519). 쓰고 있으면 다음 빈 포트
 * @param {boolean} [options.allowDelivery=false] config.local.json 의 보내기(llm · api)를 허락함(deliver.js 의 deliveryGate).
 *   허락이 없는데 명령 · 주소가 걸려 있거나, 허락했고 기본 방식이 llm · api 면 뜰 때 그 명령 · 주소를 표준 오류에 한 줄로 찍음
 * @returns {Promise<{port: number, close: () => Promise<void>, state: object}>} close 는 감시 · 연결을 닫고 쓰던 것을 마친 뒤
 *   run/server.json 과 잠금을 지움. 설정이 틀리면 bad_request, 다른 곳이 잠금을 쥐고 있으면 locked 를 던짐
 */
export async function startServer({ dir, port: wanted, allowDelivery = false }) {
  const state = await loadBoard(dir);
  // 서버의 글(오류, 깨운 줄, 점검)은 이 보드의 언어. 설정이 바뀌면 configChanged 가 다시 고름
  setLang(langOf(state.config));
  const gate = deliveryGate(state.local, allowDelivery);
  // 보드 답의 보내기 칸(화면의 '이 컴퓨터의 설정'): 뜰 때 읽은 config.local.json 기준의 허락 · 적힌 방식 · 명령과 주소가 있나만(글은 안 실음, cards.js 가 낱말로 거름)
  state.delivery = { allowed: Boolean(allowDelivery), fileMode: state.local.defaultMode, hasLlmCommand: Boolean(state.local.llmCommand), hasApiUrl: Boolean(state.local.apiUrl) };
  state.local = gate.local;
  if (gate.notice) console.error(printText(gate.notice));
  // 화면이 모르는 것(보드 답에만 실음, 파일에는 안 적음): 보드 폴더의 자리와 이 컴퓨터에서 이 도구를 부르는 명령의 앞부분
  const where = resolve(dir);
  state.place = { project: basename(dirname(where)), board: basename(where), path: where };
  state.command = COMMAND;
  const problem = checkConfig(state.config);
  if (problem) throw new OtError('bad_request', `config.json: ${problem}`);
  // 설정의 틀린 칸(기본값으로 읽음)과 깨진 파일마다 한 줄: 줄 번호가 있으면 그 줄, 없으면(심볼릭 링크 등) 까닭(까닭에 경로가 들어 있음).
  // 깨진 기록 줄은 한 줄로 묶어(전달과 셈에서 뺌)
  for (const odd of state.configProblems) console.error(printText(`config.json: ${t('config.fieldDefault', odd)}`));
  for (const broken of Object.values(state.broken)) {
    console.error(printText(Number.isInteger(broken.line) ? t('event.brokenFileLine', { path: broken.path, line: broken.line }) : t('event.brokenFile', { why: broken.message })));
  }
  const brokenLines = state.brokenEvents.map((b) => b.line);
  if (brokenLines.length) console.error(t('event.brokenLines', { n: brokenLines.length, lines: `${brokenLines.slice(0, 5).join(' · ')}${brokenLines.length > 5 ? ' …' : ''}` }));
  await acquireLock(dir);
  // 들어온 길: 이 컴퓨터의 표시가 없는 run/ 이면 새로 시작하고 한 줄로 알림(그때까지 파일에 있던 글은 사람의 말로 전하지 않음)
  const claimed = await claimRun(state).catch(async (error) => {
    await releaseLock(dir);
    throw error;
  });
  if (claimed) console.error(claimed);
  // run/ 을 git 이 따라가면 읽은 듣는 대화 목록을 믿지 않고 빈 것으로 시작함(뜰 때 다시 쓰는 목록도 빈 것이라 그 뒤의 훅 글도 그것을 읽음). 한 줄로 알림
  const tracked = distrustTracked(state);
  if (tracked) console.error(tracked);
  // 이 컴퓨터의 화면 · 명령에서 받은 기록만 사람의 글로 전하고 깨움. 파일에 있던 기록은 깨운 줄 끝에 건수 한 줄로만
  const isLocal = (event) => isLocalEvent(state, event);
  const isFromFile = (event) => !isLocalEvent(state, event);

  const streams = new Set();
  const waiters = new Map();
  const lastSeq = () => state.events.at(-1)?.seq ?? 0;
  // 뜰 때 만든 표: run/server.json 과 GET /api/health 에 같이 실음. 명령은 둘이 같을 때만 이 서버를 이 보드의 서버로 봄
  const token = randomUUID();
  const listeners = () => state.listeners.map((l) => ({ ...l, state: listenerState(l, now()) }));
  let port = null;

  // 쓰기는 한 줄로 세움: 앞의 쓰기가 끝나야 다음 쓰기가 보드를 읽음
  let writes = Promise.resolve();
  const serial = (task) => {
    const run = writes.then(task);
    writes = run.catch(() => {});
    return run;
  };

  // run/ 파일은 부른 차례대로 씀(마지막 것이 남음)
  let runWrites = Promise.resolve();
  const saveRun = (name, data) => {
    runWrites = runWrites.then(() => writeRun(dir, name, data)).catch((error) => console.error(error));
  };
  // 듣는 대화 목록은 쓸 때마다 차례를 올려 줄마다 이 컴퓨터의 표시를 붙여 씀(읽을 때 마지막 차례의 표시가 맞는 줄만 믿음).
  // 돌려주는 것은 이 쓰기가 끝나면(실패해도) 풀림: 한 번 대기는 이것을 기다려 답을 맺음
  const saveListeners = () => {
    const file = listenersFile(state);
    runWrites = runWrites.then(() => writeListenersFile(dir, file)).catch((error) => console.error(error));
    return runWrites;
  };

  // 못 보내고 쌓인 것이 4MB(큰 댓글 몇 개)를 넘은 화면 줄은 읽지 않는 화면이라 끊음. 화면은 Last-Event-ID 로 다시 붙어 빠진 것을 받음
  function broadcast(message, id) {
    const chunk = `${id ? `id: ${id}\n` : ''}data: ${JSON.stringify(message)}\n\n`;
    for (const res of streams) {
      if (res.writableLength > 4_000_000) res.destroy();
      else res.write(chunk);
    }
  }

  // 듣는 세션: 7일 넘게 안 건 세션은 목록에서 뺌(세션마다 한 줄씩 끝없이 늘지 않게). 지금 걸려 있는 세션은 둠.
  // 읽은 번호(cursors)는 그대로 둠: 지우면 그 세션이 다시 걸 때 옛 이벤트를 또 받음(규격 Ⅳ-5)
  const stale = (l) => !waiters.has(l.session) && Date.now() - Date.parse(l.since) > 7 * 86_400_000;

  function setListener(session, patch) {
    const old = state.listeners.find((l) => l.session === session);
    state.listeners = [...state.listeners.filter((l) => l !== old && !stale(l)), { session, ...old, ...patch }];
    const written = saveListeners();
    broadcast({ kind: 'listeners', listeners: listeners() });
    return written;
  }

  // 쓰기로 안 대화(규격 Ⅳ-5): 이 컴퓨터의 명령으로 쓴 대화가 빼지 않은 AI 역할이면 듣는 대화 목록에 쉬는 중으로 적음(mode 없이).
  // 목록에 없으면 한 줄, 같은 역할로 쉬는 중이면 since 만 지금으로. 듣는 중 · 적는 중이거나 다른 역할로 든 대화는 그대로(받는 곳은 깨어 있는 대화만 봄).
  // 보내기 봉투가 이 번호로 그 역할의 대화를 이음(deliver.js)
  function noteWriter(ctx) {
    const person = personOf(state.config, ctx.by);
    if (ctx.via !== 'cli' || !isSessionId(ctx.session) || person?.kind !== 'ai' || person.handover) return;
    const known = state.listeners.find((l) => l.session === ctx.session);
    if (known && (known.as !== ctx.by || known.state !== 'resting')) return;
    setListener(ctx.session, known ? { since: now() } : { as: ctx.by, state: 'resting', since: now() });
  }

  function point(ctx, ticket) {
    state.pointer[ctx.as] = { ticket, at: ctx.at, via: ctx.via, ...(ctx.session && { session: ctx.session }) };
    saveRun('pointer', state.pointer);
    broadcast({ kind: 'pointer', pointer: state.pointer });
  }

  // 세션 S 가 받는 역할들(듣는 역할, 그 역할이 맡은 역할, 그리로 넘겨진 뺀 역할)과 그 역할들이 받은 데까지(규격 Ⅴ-3 의 받기)
  const heard = (waiter) => ({ roles: rolesHeardBy(state.config, waiter.as), received: state.received });

  // 기다리는 대화가 받을 깨우는 일(이 대화 앞, 이 대화가 받는 역할 몫). 다른 대화가 그 역할 몫으로 이미 받은 것은 빠짐
  const owed = (waiter) => eventsFor(state.events, waiter.session, waiter.cursor, { ...heard(waiter), local: isLocal })
    .filter((e) => e.wake && e.wake !== 'none' && (e.to === waiter.session || e.for));
  // 미뤄 깨우기: 시계가 울릴 때 이 대화의 몫이 아직 남아 있을 때만 깨움(그사이 같은 역할의 다른 대화가 받아 갔으면 맥락 줄만으로 깨우지 않음)
  const later = (waiter, ms) => {
    clearTimeout(waiter.timer);
    waiter.timer = setTimeout(() => owed(waiter).length && flush(waiter), ms);
  };

  // 기다리는 대화 앞에 이미 와 있는 것(이 대화 앞, 이 대화가 받는 역할 몫)이 있으면 깨움:
  // 바로 깨우는 일이 하나라도 있으면 바로, 손짓뿐이면 마지막 손짓에서 손이 멈춘 만큼 뒤에
  function wakeOwed(waiter) {
    const pending = owed(waiter);
    if (pending.some((e) => e.wake === 'now')) return flush(waiter);
    if (pending.length) later(waiter, Math.max(0, Date.parse(pending.at(-1).at) + state.config.wake.debounceMs - Date.now()));
  }

  // 설정이 바뀜(명령 config · people · sprint, 또는 config.json 을 직접 고침): 서버의 글은 그 설정의 언어로. 화면은 이것으로 칸 · 스프린트를 다시 세움(보드 답의 설정 칸과 같은 모양).
  // 뺀 역할로 듣던 대화는 오류 한 줄(role_removed, 오류의 모양 그대로. 글에 다시 걸 역할)로 끊음(그 대화의 듣기는 쉬는 중으로).
  // 글과 details 의 역할 번호는 역할 줄처럼 번호 꼴이 아니면 -.
  // 명령은 이 줄을 찍지 않고 그 오류로 끝남. 맡기기 · 빼기로 기다리는 대화가 받는 역할이 늘었을 수 있어, 그 역할 몫으로 남은 글이 있으면 깨움.
  // 점검을 켜거나 켠 채 주기 · 한도를 바꾸면 바로 한 번 점검(이 컴퓨터의 화면 · 명령으로 쓴 것이면 local: 새 문제가 있으면 듣는 대화를 깨움),
  // 끄면 마지막 점검 결과를 비움(맨 위 점검 칩이 사라짐). 화면 줄보다 먼저 해서 다시 읽는 화면이 비운 결과를 봄
  const configChanged = (local = false) => {
    const settings = `${every()} ${state.config.content.maxBytes}`;
    if (settings !== checkSettings) {
      checkSettings = settings;
      if (every()) queueCheck(local).catch(console.error);
      else check = { count: 0, problems: [], at: null, seq: null };
    }
    const { levels, statuses, people, notices } = state.config;
    const lang = langOf(state.config);
    setLang(lang);
    broadcast({ kind: 'config', config: { levels, statuses, people, notices, lang, sprints: sprintsOf(state.config) } });
    const handover = (role) => people.find((p) => p.id === role)?.handover;
    for (const waiter of [...waiters.values()].filter((w) => handover(w.as))) {
      waiters.delete(waiter.session);
      clearTimeout(waiter.timer);
      const [command, role, to] = [`openticket ${waiter.mode === 'watch' ? 'watch' : 'wait'}`, idText(waiter.as), idText(handover(waiter.as))];
      const error = { code: 'role_removed', message: t('wait.removed', { role, command, to }), details: { role, to } };
      waiter.res.end(`${JSON.stringify({ ok: false, error })}\n`);
    }
    for (const l of state.listeners.filter((l) => handover(l.as) && l.state !== 'resting')) setListener(l.session, { state: 'resting', since: now() });
    for (const waiter of [...waiters.values()]) wakeOwed(waiter);
  };

  // 세션 S 를 깨움: 읽은 번호 다음의 S 앞 · 맥락, S 가 받는 역할 몫을 찍고 읽은 번호와 그 역할들이 받은 데를 올림(한 역할의 글은 한 대화가 한 번만).
  // AI 에게 온 알림(티켓 번호 · 댓글 번호의 꼴이 맞는 것)은 그 역할의 대화가 찍으면 읽은 것으로. 한 번 대기는 맺는 줄을 찍고 끝남.
  // 줄을 다 만든 뒤에 표시를 올림(모양이 틀린 기록은 맨 줄 하나가 되어, 같은 묶음의 글이 안 찍힌 채 받은 것이 되지 않게)
  function flush(waiter) {
    clearTimeout(waiter.timer);
    const { roles, received } = heard(waiter);
    const items = eventsFor(state.events, waiter.session, waiter.cursor, { roles, received, local: isLocal });
    if (!items.length) return;
    // --json 으로 깨우며 가는 점검(board.checked)의 봉투는 data 를 건수만(문제의 자리 · 글은 기록 파일 · 보드 답 · doctor 에서)
    const envelope = (e) => (e.type === 'board.checked' ? { ...e, data: { count: e.data?.count } } : e);
    const lines = items.map((e) => (waiter.json ? JSON.stringify(envelope(e)) : eventLine(e, state)));
    // 같은 자리의 파일에 있던 기록: 글은 싣지 않고 건수 · 차례 번호 · 읽는 길만(받은 데는 함께 올라가 다시 알리지 않음). --json 은 봉투만이라 싣지 않음
    const skipped = waiter.json ? [] : eventsFor(state.events, waiter.session, waiter.cursor, { roles, received, local: isFromFile });
    if (skipped.length) lines.push(fileLine(skipped));
    waiter.cursor = lastSeq();
    state.cursors[waiter.session] = { seq: waiter.cursor, at: now() };
    saveRun('cursors', state.cursors);
    for (const role of roles) received[role] = Math.max(received[role] ?? 0, waiter.cursor);
    saveRun('received', received);
    const notes = items.filter((e) => e.type === 'comment.added' && e.data?.intent === 'note' && isTicketId(e.ticket) && isCount(e.data.n));
    for (const e of notes) for (const role of roles.filter((r) => Array.isArray(e.data.to) && e.data.to.includes(r))) {
      const mine = (state.read[role] ??= {});
      mine[e.ticket] = Math.max(mine[e.ticket] ?? 0, e.data.n);
    }
    if (notes.length) saveRun('read', state.read);
    if (waiter.mode === 'watch') return waiter.res.write(lines.join('\n') + '\n');
    if (!waiter.json) lines.push(t('wait.end', { n: items.length, seq: items.at(-1).seq }));
    waiters.delete(waiter.session);
    // 듣는 대화 목록 파일에 이 대화의 줄을 적은 뒤에 답을 맺음(답을 받자마자 읽는 훅 · 명령도 이 역할로)
    setListener(waiter.session, { state: 'writing', since: now() }).then(() => waiter.res.end(lines.join('\n') + '\n'));
  }

  // 새 이벤트: 화면 줄(SSE)로 보내고, 받는 세션이 기다리는 중이면 깨움 등급대로 깨움. llm · api 앞이면 보내고 실패는 기록에.
  // 보드 점검(board.checked)은 받는 곳 없이(to null), 깨움 등급이 now 일 때만 듣는 세션을 모두 바로 깨움(보드 전체의 일이라. runCheck 가 정함).
  // 역할 몫으로 남긴 사람의 일(to null)은 그 역할을 받는 기다리는 대화를 깨움: 받는 곳을 정한 뒤 기록에 붙기 전에 기다리기를 건 대화(그 뒤에 건 대화는 걸 때 받음)
  // 실패한 봉투로 넘긴 대화(llm 은 첫 받을 역할의 것, api 는 실은 것 모두)의 쉬는 줄을 목록에서 뺌(deliver.js 의 forgetResting): 다음 봉투부터 그 번호를 안 실음
  function forget(sessions) {
    const kept = forgetResting(state.listeners, sessions);
    if (kept.length === state.listeners.length) return;
    state.listeners = kept;
    saveListeners();
    broadcast({ kind: 'listeners', listeners: listeners() });
  }

  function publish(events) {
    deliverAll(state, events, now, forget).then((failed) => failed.length && serial(async () => publish(await commit(state, { events: failed })))).catch(console.error);
    for (const event of events) {
      broadcast({ kind: 'event', event }, event.seq);
      if (event.type === 'board.checked') {
        if (event.wake === 'now') for (const waiter of [...waiters.values()]) flush(waiter);
        continue;
      }
      if (event.wake === 'none') continue;
      if (event.to === null) {
        for (const waiter of [...waiters.values()].filter((w) => heard(w).roles.some((role) => event.for?.includes(role)))) wakeOwed(waiter);
        continue;
      }
      const waiter = waiters.get(event.to);
      if (!waiter) continue;
      clearTimeout(waiter.timer);
      if (event.wake === 'now') flush(waiter);
      else later(waiter, state.config.wake.debounceMs);
    }
  }

  // 듣기 시작할 때의 역할 줄(규격 Ⅴ-3): 듣는 역할을 먼저, 맡은 역할은 "이 대화가 대신 받음"을 붙여 줄마다. 역할 정의나 하는 일이 있는 역할만(뺀 역할은 뺌).
  // 이름은 훅 글처럼 한 줄로 펴서 12자까지, 번호는 번호 꼴이 아니면 -(손으로 고친 설정의 이름 · 번호가 줄의 다른 토막이 되지 않게).
  // 역할 정의 · 하는 일은 이 컴퓨터의 화면 · 명령에서 저장한 값만(roleNotes). 싣지 않은 칸이 있는 역할마다 끝에 openticket file: 한 줄(빠진 칸만 말함)
  const roleLines = (as) => {
    const people = [as, ...rolesHeardBy(state.config, as).filter((id) => id !== as)].map((id) => personOf(state.config, id))
      .filter((p) => p?.kind === 'ai' && !p.handover && (p.harness || p.about));
    const notes = people.map((p) => ({ p, ...roleNotes(state, p) }));
    return [
      ...notes.filter((n) => n.notes.length).map(({ p, notes: tail }) => roleLine([`${nameText(p.name, 12)}(${idText(p.id)})`, p.id !== as && t('wait.hosted'), ...tail].filter(Boolean).join(' · '))),
      ...notes.map(({ p, withheld }) => heldLine(idText(p.id), withheld)).filter(Boolean),
    ];
  };

  // 기다리기(once) · 계속 감시(watch). 세션마다 하나, 새로 걸면 앞의 것은 닫음. 뺀 역할로는 못 들음(역할 번호는 번호 꼴이 아니면 -).
  // 걸 때 그 역할 · 맡은 역할 몫으로 남은 사람의 글이 있으면 곧바로 깨움(바로 깨우는 일이 하나라도 있으면 바로, 손짓뿐이면 손이 멈춘 만큼 뒤에).
  // 세션이 이 역할로 처음 걸면(듣는 대화 목록에 이 역할로 든 적이 없으면) 역할 줄을 먼저: 한 번 대기는 역할 줄과 맺는 줄만 찍고 끝남(다시 걸면 안 찍음),
  // 계속 감시는 찍고 이어 감. --json 은 봉투만이라 안 찍음
  function listen(req, res, ctx, mode, query) {
    if (!ctx.session) fail('bad_request', t('err.wait.session'));
    // 참여자를 모르면(--as 없이, 이 대화가 듣기를 건 적도 없음) 듣지 않음: 쓰기로만 안 줄의 역할을 지우지 않게
    needActor(ctx);
    const handover = state.config.people.find((p) => p.id === ctx.as)?.handover;
    if (handover) {
      const [role, to] = [idText(ctx.as), idText(handover)];
      fail('role_removed', t('err.wait.removed', { role, to }), { role, to });
    }
    const since = query.has('since') ? Number(query.get('since')) : null;
    if (since !== null && !Number.isInteger(since)) fail('bad_request', t('err.wait.since'));
    const old = waiters.get(ctx.session);
    if (old) {
      waiters.delete(ctx.session);
      clearTimeout(old.timer);
      old.res.end();
    }
    const cursor = startSeq(state.events, ctx.session, state.cursors[ctx.session]?.seq, since);
    const waiter = { session: ctx.session, as: ctx.as, mode, res, cursor, json: query.get('json') === '1', timer: null };
    // 이 역할로 들은 적이 있나: 쓰기로만 안 줄(mode 없음)은 든 적으로 치지 않음
    const heardBefore = state.listeners.some((l) => l.session === ctx.session && l.as === ctx.as && l.mode);
    const first = !waiter.json && !heardBefore ? roleLines(ctx.as) : [];
    res.writeHead(200, { 'content-type': waiter.json ? 'application/x-ndjson' : 'text/plain; charset=utf-8', 'cache-control': 'no-cache', ...SAME_ORIGIN });
    res.flushHeaders();
    if (first.length && mode === 'once') {
      // 듣는 대화 목록 파일에 이 대화의 줄을 적은 뒤에 답을 맺음(flush 와 같음)
      return setListener(ctx.session, { as: ctx.as, mode, state: 'writing', since: ctx.at }).then(() => res.end([...first, t('wait.roleOnly')].join('\n') + '\n'));
    }
    if (first.length) res.write(first.join('\n') + '\n');
    waiters.set(ctx.session, waiter);
    res.on('close', () => {
      if (waiters.get(ctx.session) !== waiter) return;
      waiters.delete(ctx.session);
      clearTimeout(waiter.timer);
      setListener(ctx.session, { state: 'resting', since: now() });
    });
    setListener(ctx.session, { as: ctx.as, mode, state: 'listening', since: ctx.at });
    // 기다리기 전에 이미 와 있던 것: 이 대화 앞, 이 대화가 받는 역할 몫(새로 연 대화여도)
    wakeOwed(waiter);
  }

  // 화면 실시간 줄(SSE): hello 뒤 Last-Event-ID 다음 이벤트부터 다시 보냄
  function stream(req, res) {
    res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache', connection: 'keep-alive', ...SAME_ORIGIN });
    res.write(`data: ${JSON.stringify({ kind: 'hello', spec: SPEC, lastSeq: lastSeq() })}\n\n`);
    const last = Number(req.headers['last-event-id']);
    if (req.headers['last-event-id'] && Number.isInteger(last)) {
      for (const event of state.events.filter((e) => e.seq > last)) res.write(`id: ${event.seq}\ndata: ${JSON.stringify({ kind: 'event', event })}\n\n`);
    }
    streams.add(res);
    res.on('close', () => streams.delete(res));
  }

  // 머리글로 누가 · 어디서: Via(preview, browser, cli), Session, As(명령만). 세션 번호로 llm · api 는 못 씀(받는 곳의 이름).
  // 명령의 번호가 꼴(isSessionId)에 안 맞으면(명령은 못 믿는 번호를 - 로 보냄) 번호 없이, 참여자는 --as 로만(me 로 치지 않음, unknown)
  function context(req) {
    const via = req.headers['x-openticket-via'] || 'browser';
    if (!VIAS.includes(via)) fail('bad_request', t('err.http.via', { vias: VIAS.join(', ') }));
    const given = req.headers['x-openticket-session'] || null;
    if (given && !isSession(given)) fail('bad_request', t('err.http.session', { session: given }));
    const unknown = via === 'cli' && given !== null && !isSessionId(given);
    const session = unknown ? null : given;
    const as = actorOf(state, { via, session, as: req.headers['x-openticket-as'], unknown });
    return { via, session, as, by: as, at: now(), unknown };
  }
  // 참여자를 모르면 쓰기 · 듣기 · 가리키기를 막음. 번호를 못 믿는 명령(꼴이 틀린 번호, 보내기 명령 아래의 번호 없는 명령)이면 그 까닭과 --as me 를 말하는 글
  const needActor = (ctx) => ctx.as || fail('bad_request', t(ctx.unknown ? 'err.http.asUnknown' : 'err.http.as'));

  // 보드 점검(core/doctor.js). check = 마지막 점검 결과(보드 답에 실림): count · problems 는 board.checked 의 data 와 같고,
  // at 은 마지막으로 점검한 때, seq 는 그 결과를 알린 board.checked 의 차례 번호. 처음에는 기록의 마지막 board.checked 라서
  // 서버를 다시 띄워도 같은 문제를 또 알리지 않음. 자동 점검을 껐으면(everyEdits 0) 점검도 알림도 없음. 설정을 다시 읽으면 그 값을 따름
  const every = () => (state.config.spec > SPEC ? 0 : state.config.check.everyEdits);
  const logged = every() ? state.events.findLast((e) => e.type === 'board.checked') : null;
  let check = logged ? {
    count: Number.isInteger(logged.data.count) ? logged.data.count : 0, problems: Array.isArray(logged.data.problems) ? logged.data.problems : [], at: logged.at, seq: logged.seq,
  } : { count: 0, problems: [], at: null, seq: null };
  // 점검을 정하는 설정(주기 · 한도). 바뀌면 configChanged 가 바로 점검하거나 결과를 비움
  let checkSettings = `${every()} ${state.config.content.maxBytes}`;
  // 점검이 깨우는 것은 이 컴퓨터의 쓰기가 만든 문제뿐: 지난 점검 뒤로 이 컴퓨터의 화면 · 명령이 쓴 파일(written, 보드 폴더에서 본 경로),
  // 지난 점검에서 찾은 문제(lastProblems), 감시가 본 파일 바뀜의 수(fileChanges)와 지난 점검이 시작될 때의 그 수(checkedChanges)
  let written = new Set();
  let lastProblems = new Set(check.problems.map((p) => JSON.stringify(p)));
  let fileChanges = 0;
  let checkedChanges = 0;
  const pathsOf = (plan) => [
    ...(plan.config ? ['config.json'] : []),
    ...(plan.tickets ?? []).map((ticket) => `tickets/${ticket.id}.md`),
    ...(plan.comments ?? []).map(({ ticket }) => `tickets/${ticket}.comments.md`),
    ...(plan.uploads ?? []).map(({ ticket, file }) => `images/${ticket}/${file}`),
  ];

  // 점검 한 번: 지난번에 알린 것과 다를 때만 board.checked. 문제가 생기거나 바뀌면 화면에 알리고, 이 컴퓨터의 화면 · 명령으로 쓴 뒤의
  // 점검(wake)이 그 쓰기가 쓴 파일에서 새 문제를 찾았고 그사이(지난 점검이 시작된 뒤로) 파일이 바뀌지 않았으면 듣는 세션을 모두 깨움.
  // 파일에 있던 글만으로 생긴 문제(pull, 손으로 고침, 그림 폴더에 넣은 파일)와 뜰 때 찾은 문제는 기록과 보드 답에만(다음에 깰 때 맥락으로 감).
  // 있던 문제가 다 풀리면 0건을 한 번(화면이 알림을 지우게, 좋은 소식이라 세션은 안 깨움). 처음부터 문제가 없으면 아무것도 안 남김
  async function runCheck(wake) {
    const [mine, changes] = [written, fileChanges];
    written = new Set();
    const files = await scanFiles(state);
    const problems = checkBoard(state, files);
    const keys = problems.map((p) => JSON.stringify(p));
    const fresh = problems.some((p, i) => mine.has(p.path) && !lastProblems.has(keys[i]));
    const quiet = fileChanges !== checkedChanges;
    [lastProblems, checkedChanges] = [new Set(keys), changes];
    const data = { count: problems.length, problems: problems.slice(0, SHOWN_PROBLEMS) };
    let { seq } = check;
    if (JSON.stringify(data) !== JSON.stringify({ count: check.count, problems: check.problems })) {
      const event = { ...makeEvent(state, { by: null, via: 'server', session: null, at: now() }, { type: 'board.checked', data }), wake: wake && fresh && !quiet ? 'now' : 'none' };
      seq = await serial(async () => {
        const stamped = await commit(state, { events: [event] });
        publish(stamped);
        return stamped[0].seq;
      });
    }
    check = { ...data, at: now(), seq };
    return { problems, images: files.filter((file) => file.head).length };
  }

  // 점검은 한 번에 하나씩 차례로. 기다리는 점검이 이미 있으면 더 쌓지 않음(그것이 가장 새 보드를 봄). local 은 이 컴퓨터의 화면 · 명령으로
  // 쓴 뒤의 점검인가(기다리는 점검에 합쳐진 것도 셈)
  let checks = Promise.resolve();
  let waiting = false;
  let wakeNext = false;
  function queueCheck(local = false) {
    waiting = true;
    wakeNext ||= local;
    const run = checks.then(() => {
      const wake = wakeNext;
      [waiting, wakeNext] = [false, false];
      return runCheck(wake);
    });
    checks = run.catch(() => {});
    return run;
  }

  // 쓰기 뒤의 자동 점검: 기록이 everyEdits 건 쌓일 때마다(차례 번호가 그 배수를 넘을 때), 알린 문제가 남아 있는 동안은
  // 쓰기마다(고친 것이 바로 알림에서 빠지게). 쓰기는 점검을 기다리지 않음. 파일이 바뀐 뒤(local 아님)면 그 수를 셈(다음 점검은 안 깨움)
  function checkSoon(before, local) {
    if (!local) fileChanges++;
    const n = every();
    if (!n) return;
    if (waiting) {
      wakeNext ||= local;
      return;
    }
    if (!check.count && Math.floor(lastSeq() / n) === Math.floor(before / n)) return;
    queueCheck(local).catch(console.error);
  }

  // 쓰기 한 건: core 로 셈 → 파일에 씀 → SSE · 깨우기 → 때가 되면 점검. 명령으로 고친 AI 는 그 티켓을 가리킴(여러 장을 들여오면 안 바꿈).
  // 설정을 바꾼 쓰기면 화면 줄에 config 를 먼저 보냄(뒤따르는 옮김 · 자동 승인을 새 칸으로 그리게). 몸통의 글 하나는 보드의 한도까지.
  // 명령으로 쓴 AI 역할의 대화는 쓰기로 안 대화로 적음(noteWriter, 미리 묻기는 빼고)
  async function write(req, res, ctx, id, plan, answer, read = readBody) {
    needActor(ctx);
    if (state.config.spec > SPEC) fail('spec_too_new', t('err.http.spec', { spec: state.config.spec }));
    const body = await read(req);
    checkTextSize(body, state.config.content.maxBytes);
    const result = await serial(async () => {
      const planned = await plan(body);
      const before = lastSeq();
      const stamped = await commit(state, planned);
      if (!planned.answer?.dryRun) noteWriter(ctx);
      if (every()) for (const path of pathsOf(planned)) written.add(path);
      if (planned.config) configChanged(true);
      publish(stamped);
      // 미리 묻기(설정 바꾸기의 dryRun)는 아무것도 안 써서 점검도 안 함
      if (!planned.answer?.dryRun) checkSoon(before, true);
      return planned;
    });
    const target = id ?? result.ticket?.id;
    if (ctx.via === 'cli' && target) point(ctx, target);
    ok(res, answer(result));
  }

  // 있는 티켓만: tickets 에 직접 든 번호(물려받은 이름은 티켓이 아님)
  const ticketOf = (id) => (typeof id === 'string' && Object.hasOwn(state.tickets, id) ? state.tickets[id] : fail('not_found', t('err.ticket.missing', { id })));

  async function api(req, res, url) {
    const route = `${req.method} ${url.pathname}`;
    const ctx = context(req);
    const viewer = ctx.as ?? 'me';
    const [, id, sub] = url.pathname.match(/^\/api\/tickets\/([MT]-\d+)(?:\/(move|comments|answer|read|images|decision|decision\/pick))?$/) ?? [];
    const full = (ticket) => toFull(state, ticket, viewer);

    if (route === 'GET /api/health') return ok(res, { spec: SPEC, pid: process.pid, token });
    if (route === 'GET /api/board') return ok(res, { ...boardOf(state, viewer, now()), check });
    // 지금 점검(openticket doctor): 문제 전부를 돌려주고, 자동 점검이 켜져 있으면 알림도 갈음(고친 뒤 부르면 알림이 지워짐)
    if (route === 'POST /api/checks') {
      const result = every() ? await queueCheck(true) : await scanFiles(state).then((files) => ({ problems: checkBoard(state, files), images: files.filter((file) => file.head).length }));
      return ok(res, { problems: result.problems, tickets: Object.keys(state.tickets).length, images: result.images, maxBytes: state.config.content.maxBytes });
    }
    // 요청과 내 차례(/api/requests), 새로 끝난 일(/api/reports, 요청과 같은 모양에 kind report · seq). 둘 다 ?to=&state= 로 거름.
    // 파일에 있던 댓글(이 컴퓨터의 화면 · 명령에서 받지 않은 것)에서 온 답하기 · 참고에는 댓글과 같은 칸 origin: 'file'
    if (route === 'GET /api/requests' || route === 'GET /api/reports') {
      const [to, want] = [url.searchParams.get('to'), url.searchParams.get('state')];
      if (want && !['waiting', 'done'].includes(want)) fail('bad_request', t('err.http.state'));
      const list = route === 'GET /api/reports' ? listReports(state) : listRequests(state).map((r) => (fromFileRequest(state, r) ? { ...r, origin: 'file' } : r));
      return ok(res, list.filter((r) => (!to || r.to.includes(to)) && (!want || r.state === want)));
    }
    // 새로 끝난 일을 봄: 그 사람이 본 차례 번호를 run/seen.json 에(댓글 읽음과 같이 git 에 안 올라감). 줄어들지 않음.
    // 번호가 올라가면 화면 줄에 seen 을 보내 같은 사람의 다른 탭도 칩을 바로 맞춤(기록에는 안 남김, 가리키기와 같음)
    if (route === 'POST /api/reports/read') {
      const { seq } = await readBody(req);
      if (!Number.isInteger(seq)) fail('invalid_field', t('err.http.seq'), { field: 'seq' });
      if (seq > (state.seen[viewer] ?? 0)) {
        state.seen[viewer] = seq;
        saveRun('seen', state.seen);
        broadcast({ kind: 'seen', seen: state.seen });
      }
      return ok(res, {});
    }
    // 설정 쪽이 읽는 설정(기본값을 채운 것, config.local.json 의 것은 없음)과 묶음마다 마지막으로 바꾼 기록(lastChange).
    // 바꾸기의 dryRun 은 쓰지 않고 답만(한도를 줄이면 넘는 파일 수)
    if (route === 'GET /api/config') return ok(res, { ...settingsOf(state.config), lastChange: lastChanges(state) });
    if (route === 'PATCH /api/config') return write(req, res, ctx, null, (body) => withTooLarge(state, changeConfig(state, body, ctx)), (r) => r.answer);
    // 참여자 바꾸기(명령 people): {action: add · rename · host · remove, id, name?, host?, to?}
    if (route === 'POST /api/people') return write(req, res, ctx, null, (body) => changePeople(state, body, ctx), (r) => r.answer);
    if (route === 'POST /api/tickets') return write(req, res, ctx, null, (body) => createTicket(state, body, ctx), (r) => full(r.ticket));
    if (route === 'POST /api/imports') return write(req, res, ctx, null, (body) => importTickets(state, body, ctx), (r) => ({ created: r.created, changes: r.changes }));
    if (id && !sub && req.method === 'GET') {
      const ticket = ticketOf(id);
      if (ctx.via === 'cli' && ctx.as) point(ctx, id);
      return ok(res, full(ticket));
    }
    if (id && !sub && req.method === 'PATCH') {
      return write(req, res, ctx, id, (body) => updateTicket(state, id, body, ctx), (r) => ({ ticket: full(r.ticket), changes: r.changes }));
    }
    if (id && sub === 'move' && req.method === 'POST') {
      return write(req, res, ctx, id, (body) => moveTicket(state, id, body, ctx), (r) => moveAnswer(full(r.ticket), r));
    }
    if (id && sub === 'comments' && req.method === 'POST') return write(req, res, ctx, id, (body) => addComment(state, id, body, ctx), (r) => r.comment);
    // 그림: 받은 바이트를 WebP 로(한도를 넘으면 줄임) 바꾼 뒤 붙임. 줄였으면 답에 scale(0.5, 0.25 …)
    if (id && sub === 'images' && req.method === 'POST') {
      const name = url.searchParams.get('name');
      const read = async (req) => toWebpAside(await readImage(req), state.config.content.maxBytes);
      return write(req, res, ctx, id, (webp) => ({ ...addImage(state, id, { name, bytes: webp.bytes }, ctx), scale: webp.scale }),
        (r) => ({ ...r.image, ...(r.scale < 1 && { scale: r.scale }) }), read);
    }
    // 옛 그림(WebP 아님)을 한 번에 WebP 로(openticket webp --all)
    if (route === 'POST /api/images/webp') {
      const plan = () => convertImages(state, ctx, (path) => readImageFile(dir, path), toWebpAside);
      return write(req, res, ctx, null, plan, (r) => ({ converted: r.converted, failed: r.failed }));
    }
    if (id && sub === 'decision' && req.method === 'PUT') return write(req, res, ctx, id, (body) => askDecision(state, id, body, ctx), (r) => r.decision);
    if (id && sub === 'decision/pick' && req.method === 'POST') return write(req, res, ctx, id, (body) => pickDecision(state, id, body, ctx), (r) => r.decision);
    // 사람이 대화에서 한 답을 옮겨 적기(명령 answer): {n, text} → 단 답글
    if (id && sub === 'answer' && req.method === 'POST') return write(req, res, ctx, id, (body) => answerAsk(state, id, body, ctx), (r) => r.comment);
    if (id && sub === 'read' && req.method === 'POST') {
      ticketOf(id);
      const { n } = await readBody(req);
      if (!Number.isInteger(n)) fail('invalid_field', t('err.http.readN'), { field: 'n' });
      const mine = (state.read[viewer] ??= {});
      mine[id] = Math.max(mine[id] ?? 0, n);
      saveRun('read', state.read);
      return ok(res, {});
    }
    if (route === 'GET /api/pointer') return ok(res, state.pointer);
    if (route === 'PUT /api/pointer') {
      needActor(ctx);
      const { ticket = null } = await readBody(req);
      if (ticket !== null) ticketOf(ticket);
      point(ctx, ticket);
      return ok(res, state.pointer);
    }
    if (route === 'GET /api/events') {
      const since = Number(url.searchParams.get('since') ?? 0);
      const ticket = url.searchParams.get('ticket');
      // 파일에 있던 기록(이 컴퓨터의 화면 · 명령에서 받지 않은 것)에는 origin: 'file'
      return ok(res, state.events.filter((e) => e.seq > since && (!ticket || e.ticket === ticket)).map((e) => (isLocal(e) ? e : { ...e, origin: 'file' })));
    }
    if (route === 'GET /api/stream') return stream(req, res);
    if (route === 'GET /api/wait') return listen(req, res, ctx, 'once', url.searchParams);
    if (route === 'GET /api/watch') return listen(req, res, ctx, 'watch', url.searchParams);
    fail('not_found', t('err.http.route', { route }));
  }

  // 이 컴퓨터의 화면과 명령만 받음: 다른 사이트가 브라우저를 시켜 보내는 요청(Origin)과 DNS 다시 묶기(Host)를 막음
  function checkOrigin(req) {
    const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
    const origin = req.headers.origin;
    if (!hosts.includes(req.headers.host) || (origin && !hosts.some((host) => origin === `http://${host}`))) {
      fail('bad_request', t('err.http.origin'));
    }
  }

  // 브라우저가 붙이는 Sec-Fetch-Site 가 같은 출처(same-origin) · 사람이 연 것(none)이 아니면 다른 출처의 페이지가 시킨 요청(그림 · object · 틀로 부른 것도)이라
  // 화면 파일을 여는 맨 위 이동만 받음. 막힌 요청은 무엇이 있든 checkOrigin 과 같은 답. 이 머리글이 없는 요청(명령, 옛 브라우저)은 그대로
  function checkFetchSite(req, pathname) {
    const site = req.headers['sec-fetch-site'];
    if (!site || site === 'same-origin' || site === 'none') return;
    const page = !pathname.startsWith('/api/') && !pathname.startsWith('/images/');
    if (page && req.headers['sec-fetch-mode'] === 'navigate' && req.headers['sec-fetch-dest'] === 'document') return;
    fail('bad_request', t('err.http.origin'));
  }

  const server = http.createServer(async (req, res) => {
    try {
      checkOrigin(req);
      const url = new URL(req.url, 'http://127.0.0.1');
      checkFetchSite(req, url.pathname);
      if (url.pathname.startsWith('/api/')) return await api(req, res, url);
      if (url.pathname.startsWith('/images/')) return await serveImage(res, dir, url.pathname);
      return await servePage(req, res, url.pathname);
    } catch (error) {
      if (!(error instanceof OtError)) console.error(error);
      const known = error instanceof OtError ? error : new OtError('internal', t('err.http.internal'));
      if (res.headersSent) return res.end();
      send(res, known.status, { ok: false, error: { code: known.code, message: known.message, details: known.details } });
    }
  });

  // 지난번에 떠 있던 서버의 기다리기는 끊겼음: 듣던 대화는 쉬는 중으로(다시 걸면 깨어 있음). 적는 중이던 대화는 그대로(아직 일하는 중일 수 있어
  // 보내기 봉투에 안 실림. 10분이 넘으면 보기에는 쉬는 중). 7일 넘게 안 건 세션은 뺌
  state.listeners = state.listeners.filter((l) => !stale(l)).map((l) => (l.state === 'listening' ? { ...l, state: 'resting', since: now() } : l));
  saveListeners();

  // tickets/ 를 직접 고치면 다시 읽고 file.changed 를 남김. 모양이 틀리면 마지막 성한 판을 두고 화면에 오류(알린 깨짐 그대로면 다시 안 알림)
  // 날짜도 같은 셈을 돌림(규격 Ⅵ-1). 물을 사람이 없어 하위 자르기까지 하고, 함께 바뀐 것은 file.changed 의 changes 에
  const sayError = (error) => broadcast({ kind: 'error', error: { code: error.code, message: error.message, details: error.details } });
  const ticketChanged = (name) => serial(async () => {
    const before = { ...state.tickets };
    const said = { ...state.broken };
    const change = await reloadFile(state, name);
    if (!change) return;
    if (change.error) {
      if (change.error.message === said[change.id]?.message) return;
      console.error(printText(change.error.message));
      return sayError(change.error);
    }
    let dates = { tickets: [], changes: [] };
    const edited = name.endsWith('.comments.md') ? null : state.tickets[change.id];
    try {
      if (edited) dates = planDates(before, edited);
    } catch (error) {
      if (!(error instanceof OtError)) throw error;
      console.error(printText(`${change.path}: ${error.message}`));
      sayError(error);
    }
    const ctx = { by: null, via: 'file', session: null, at: now() };
    const data = { path: change.path, ...(dates.changes.length && { changes: dates.changes }) };
    const seq = lastSeq();
    publish(await commit(state, { tickets: dates.tickets, events: [makeEvent(state, ctx, { type: 'file.changed', ticket: change.id, data })] }));
    checkSoon(seq, false);
  }).catch((error) => console.error(error));
  const watcher = watchTickets(dir, ticketChanged);

  // config.json 을 직접 고치면 다시 읽고 검사(규격 Ⅱ-1). 틀리면 마지막 성한 판을 두고 화면에 오류, 맞으면 바꾸고 화면 줄에 config 와 기록 file.changed.
  // 서버가 쓴 것은 읽은 설정이 지금 것과 같아 그냥 지나감. 티켓은 옮기지 않음(설정에서 빠진 칸의 카드는 점검이 짚음)
  const configFileChanged = () => serial(async () => {
    let next;
    try {
      next = await readConfigFile(dir);
    } catch (error) {
      if (!(error instanceof OtError)) throw error;
      console.error(printText(error.message));
      return sayError(error);
    }
    // 틀린 칸이 하나라도 있으면 마지막 성한 판을 그대로(기본값으로 채운 판을 쓰지 않음). 뜰 때 알린 틀린 칸 그대로면 다시 안 알림
    const problem = next.problems[0]?.problem ?? checkConfig(next.config);
    if (problem) {
      if (next.problems.length && JSON.stringify(next.problems) === JSON.stringify(state.configProblems)) return;
      console.error(printText(`config.json: ${problem}`));
      return sayError(new OtError('invalid_field', `config.json: ${problem}`, { path: 'config.json' }));
    }
    state.configProblems = [];
    if (JSON.stringify(next.config) === JSON.stringify(state.config)) return;
    state.config = next.config;
    configChanged();
    const seq = lastSeq();
    const ctx = { by: null, via: 'file', session: null, at: now() };
    publish(await commit(state, { events: [makeEvent(state, ctx, { type: 'file.changed', data: { path: 'config.json' } })] }));
    checkSoon(seq, false);
  }).catch((error) => console.error(error));
  const configWatcher = watchConfig(dir, configFileChanged);

  try {
    port = await listenFrom(server, wanted ?? state.local.port);
  } catch (error) {
    watcher.close();
    configWatcher.close();
    await releaseLock(dir);
    throw error;
  }
  await writeRun(dir, 'server', { pid: process.pid, port, token });
  // 감시가 듣기 시작한 뒤에 tickets/ · config.json 을 한 번 훑음: 보드를 읽은 뒤 감시가 듣기 전에 고친 것(새로 생기거나 지운 파일도)을 받음.
  // 이 뒤의 손 고침은 감시가 받음
  await Promise.all([watcher.ready, configWatcher.ready]);
  await Promise.all([...(await ticketFiles(state)).map(ticketChanged), existsSync(join(dir, 'config.json')) && configFileChanged()]);
  // 뜰 때 한 번 점검: 꺼진 사이에 생기거나 풀린 문제를 보드 답과 알림에 맞춤(깨우지는 않음)
  if (every()) queueCheck(false).catch(console.error);

  async function close() {
    watcher.close();
    configWatcher.close();
    for (const waiter of waiters.values()) waiter.res.end();
    for (const res of streams) res.end();
    // 듣는 대화 목록을 쓴 뒤에 맺을 한 번 대기의 답이 맺힌 다음에 연결을 끊음
    await runWrites;
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    // 도는 점검이 기록에 쓰는 것까지 끝낸 뒤 잠금을 놓음
    await checks;
    await runWrites;
    await removeRun(dir, 'server');
    await releaseLock(dir);
  }

  return { port, close, state };
}
