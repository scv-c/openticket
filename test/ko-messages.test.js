import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, cpSync, mkdirSync, readFileSync, realpathSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { changeConfig } from '../src/core/config.js';
import { changesText, checkConfirm, checkDate, planDates, requireConfirm } from '../src/core/dates.js';
import { askDecision, pickDecision } from '../src/core/decisions.js';
import { checkBoard, problemLine } from '../src/core/doctor.js';
import { actorOf, eventLine } from '../src/core/events.js';
import { addImage, convertImages, toWebp } from '../src/core/images.js';
import { importTickets } from '../src/core/imports.js';
import { aboutText, changePeople, checkPeople, harnessText, heldLine } from '../src/core/people.js';
import { decodePng } from '../src/core/png.js';
import { listRequests, turnFileLine } from '../src/core/requests.js';
import { checkStatuses } from '../src/core/statuses.js';
import {
  CONFIG_CHECKS, addComment, answerAsk, checkKeys, checkLevels, checkParent, checkTextSize, createTicket, moveTicket, ticketToWrite, updateTicket,
} from '../src/core/tickets.js';
import { encodeWebp } from '../src/core/webp.js';
import { parseComments, parseTicket } from '../src/store/ticket-file.js';
import { loadBoard, writeRun } from '../src/store/board.js';
import { deliver, deliverAll, deliveryGate } from '../src/server/deliver.js';
import { COMMAND, startServer } from '../src/server/server.js';
import { ctx, makePng, pngOf, sampleBoard, tempDir, writeListeners } from './helpers.js';

// 한국어 출력의 기준 둘째(test/fixtures/ko-messages.txt): 명령 출력의 기준(ko-output)에 없는 글.
// 오류 글(규칙 · 파일 · 그림 · 서버 · 명령), 서버가 찍는 줄, 깨운 줄의 모든 종류, 훅 글의 여러 꼴, 파일에 있던 글의 줄(openticket file:),
// 점검 · 그리기 · 옮길 재료의 갈래. 글을 언어 묶음으로 옮겨도 한국어 보드의 출력은 한 글자도 안 바뀌어야 함.
// 기준 파일은 한국어 글을 일부러 바꾸는 일만 다시 씀: OPENTICKET_WRITE_BASELINE=1 node --test test/ko-messages.test.js
const MAIN = fileURLToPath(new URL('../src/cli/main.js', import.meta.url));
const REPO = dirname(dirname(dirname(MAIN)));
const CLOCK = pathToFileURL(fileURLToPath(new URL('./fixed-clock.js', import.meta.url))).href;
const BASELINE = fileURLToPath(new URL('./fixtures/ko-messages.txt', import.meta.url));
const NOW = '2026-12-03T11:30:00+09:00';
const ENV = {
  ...process.env, TZ: 'Asia/Seoul', LANG: 'ko_KR.UTF-8', LC_ALL: '', LC_MESSAGES: '', OPENTICKET_TEST_NOW: NOW,
  CLAUDE_CODE_SESSION_ID: '', CLAUDE_PROJECT_DIR: '', OPENTICKET_ALLOW_DELIVERY: '',
  GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t',
};

// 부르기 하나의 한 줄: 돌려준 글(글이 아니면 JSON), 또는 던진 오류의 [코드] 글
async function noted(name, run) {
  try {
    const out = await run();
    return `${name}: ${typeof out === 'string' ? out : JSON.stringify(out)}`;
  } catch (error) {
    return `${name}: [${error.code ?? error.name}] ${error.message}`;
  }
}

// console.error 로 찍힌 줄을 모음(서버가 뜰 때 · 보내지 못했을 때 찍는 줄)
async function captured(run) {
  const lines = [];
  const original = console.error;
  console.error = (...args) => lines.push(args.map(String).join(' '));
  try {
    await run(lines);
  } finally {
    console.error = original;
  }
  return lines;
}

// 시험용 PNG 조각: 머리(IHDR)와 그대로 실을 IDAT 바이트
const chunk = (name, data) => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(name, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])));
  return Buffer.concat([head, data, crc]);
};
function rawPng(width, height, idat) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}
// 눌리지 않는 그림(픽셀마다 다른 색): 줄여도 한도에 안 드는 그림. level 은 PNG 의 압축 수준(helpers.js 의 makePng)
const noisy = (width, height, level) => pngOf(width, height, (x, y) => {
  const v = Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663);
  return [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, 255];
}, level);
const fakeWebp = (size) => Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(size)]);

// 규칙(core) · 파일 읽기(store)의 오류 글과 깨운 줄: 이 시험 프로세스 안에서 바로 부름
async function coreLines() {
  const { state: s } = await sampleBoard();
  const me = ctx('me');
  const plan = ctx('plan');
  const at = me.at;
  const calls = [];
  const note = (name, run) => calls.push([name, run]);

  // 단계 · 설정 · 칸 검사
  note('checkLevels 수', () => checkLevels([]));
  note('checkLevels 번호', () => checkLevels([{ id: 'a b', name: 'x' }, { id: 'b', name: 'y' }, { id: 'c', name: 'z' }, { id: 'task', name: 't' }]));
  note('checkLevels 처음 끝', () => checkLevels([{ id: 'epic', name: 'x' }, { id: 'b', name: 'y' }, { id: 'c', name: 'z' }, { id: 'task', name: 't' }]));
  note('설정 spec', () => CONFIG_CHECKS.spec({ ...s.config, spec: 0 }));
  note('설정 notices', () => CONFIG_CHECKS.notices({ ...s.config, notices: { ...s.config.notices, cascadeDates: 'x' } }));
  note('설정 notices 확인 칸', () => CONFIG_CHECKS.notices({ ...s.config, statuses: s.config.statuses.filter((c) => c.kind !== 'review') }));
  note('설정 check', () => CONFIG_CHECKS.check({ ...s.config, check: { everyEdits: -1 } }));
  note('설정 content', () => CONFIG_CHECKS.content({ ...s.config, content: { maxBytes: 0 } }));
  note('설정 wake', () => CONFIG_CHECKS.wake({ ...s.config, wake: { debounceMs: -1 } }));
  const col = (id, kind = id, name = id) => ({ id, name, kind });
  const four = ['todo', 'doing', 'review', 'done'].map((id) => col(id));
  note('checkStatuses 수', () => checkStatuses([]));
  note('checkStatuses 번호', () => checkStatuses([col('Todo', 'todo'), ...four.slice(1)]));
  note('checkStatuses 이름', () => checkStatuses([{ ...four[0], name: '' }, ...four.slice(1)]));
  note('checkStatuses 종류', () => checkStatuses([{ ...four[0], kind: 'x' }, ...four.slice(1)]));
  note('checkStatuses 종류 이름', () => checkStatuses([col('todo', 'doing'), ...four.slice(1)]));
  note('checkStatuses 겹침', () => checkStatuses([...four, col('done')]));
  note('checkStatuses 끝남 둘', () => checkStatuses([...four, col('shipped', 'done')]));
  note('checkStatuses 시작 전 없음', () => checkStatuses([col('a', 'doing'), col('doing'), col('review'), col('done')]));
  note('checkStatuses 확인 둘', () => checkStatuses([...four, col('qa', 'review')]));

  // 티켓 쓰기
  note('checkParent 없는 상위', () => checkParent(s, 'task', 'T-999'));
  note('checkParent task 아래', () => checkParent(s, 'task', 'T-12'));
  note('checkParent 단계', () => checkParent(s, 'feature', 'T-10'));
  note('ticketToWrite 깨짐', () => ticketToWrite({ ...s, broken: { 'T-12': { path: 'tickets/T-12.md', line: 3 } } }, 'T-12'));
  note('ticketToWrite 없음', () => ticketToWrite(s, 'T-99'));
  note('checkKeys 몸통', () => checkKeys(null, []));
  note('checkKeys 칸', () => checkKeys({ x: 1 }, []));
  note('checkKeys confirm', () => checkKeys({ confirm: 'x' }, []));
  note('checkTextSize', () => checkTextSize({ a: ['x'.repeat(20)] }, 10));
  for (const [field, value] of [['title', ''], ['summary', 5], ['owner', 'ghost'], ['parent', 'T-999'], ['start', '2026-02-30'], ['due', 'x'], ['progress', 5],
    ['blocked', 5], ['overview', 'x'], ['steps', 'x'], ['steps', [{ text: 'a', done: true, doneAt: 'x' }]], ['checks', 'x'], ['dryRun', 'x'], ['archived', 'x'], ['frob', 1]]) {
    note(`updateTicket ${field}`, () => updateTicket(s, 'T-12', { [field]: value }, me));
  }
  note('updateTicket 시작 마감', () => updateTicket(s, 'T-12', { start: '2026-12-09', due: '2026-12-01' }, me));
  note('updateTicket 함께 바뀜', () => updateTicket(s, 'T-12', { due: '2026-12-20' }, me));
  note('updateTicket 하위 자름', () => updateTicket(s, 'T-10', { due: '2026-12-04' }, me));
  note('createTicket 단계', () => createTicket(s, { level: 'zzz', title: 'a' }, me));
  note('createTicket 제목', () => createTicket(s, { level: 'task', title: '' }, me));
  note('createTicket 담당', () => createTicket(s, { level: 'task', title: 'a', owner: 'ghost' }, me));
  note('moveTicket 상태', () => moveTicket(s, 'T-12', { status: 'nowhere' }, me));
  note('moveTicket 순서', () => moveTicket(s, 'T-12', { status: 'doing', order: 'x' }, me));
  note('moveTicket 반려 이유', () => moveTicket(s, 'T-15', { status: 'doing' }, me));
  note('moveTicket 근거', () => moveTicket(s, 'T-13', { status: 'review' }, me));
  note('addComment 명령 밝힘', () => addComment(s, 'T-12', { text: 'a' }, plan));
  note('addComment 빈 글', () => addComment(s, 'T-12', { text: ' ', intent: 'note' }, me));
  note('addComment intent', () => addComment(s, 'T-12', { text: 'a', intent: 'x' }, me));
  note('addComment 받는 사람', () => addComment(s, 'T-12', { text: 'a', to: ['ghost'] }, me));
  note('addComment 물을 때', () => addComment(s, 'T-12', { text: 'a', intent: 'ask' }, plan));
  note('addComment 답글', () => addComment(s, 'T-12', { text: 'a', replyTo: 99 }, me));
  note('answerAsk 없는 물음', () => answerAsk(s, 'T-12', { n: 99, text: 'a' }, plan));
  note('answerAsk 빈 답', () => answerAsk(s, 'T-12', { n: 4, text: ' ' }, plan));
  const asked = { ...s, comments: { ...s.comments, 'T-12': [...s.comments['T-12'], { n: 5, by: 'me', at, text: 'q', intent: 'ask', to: ['plan'] }] } };
  note('answerAsk 사람에게 온 물음 아님', () => answerAsk(asked, 'T-12', { n: 5, text: 'a' }, plan));

  // 날짜 · 확인
  note('checkDate', () => checkDate('start', 'x'));
  note('planDates', () => planDates({}, { id: 'T-1', start: '2026-12-05', due: '2026-12-01' }));
  note('planDates 하위', () => planDates({ 'T-1': { id: 'T-1', start: '2026-12-01', due: '2026-12-10' }, 'T-2': { id: 'T-2', parent: 'T-1', start: '2026-12-08', due: '2026-12-05' } },
    { id: 'T-1', start: '2026-12-01', due: '2026-12-07' }));
  note('checkConfirm', () => checkConfirm('x'));
  note('changesText', () => changesText([{ id: 'T-10', field: 'due', from: '2026-12-10', to: '2026-12-11' }, { id: 'T-1', field: 'due', from: '2026-12-10', to: '2026-12-11' },
    { id: 'T-2', field: 'start', from: null, to: '2026-12-01' }]).join(' | '));
  note('requireConfirm', () => requireConfirm(s, me, ['shrinkOutside', 'cascadeDates', 'evidenceForReview'], [], [{ id: 'T-10', field: 'due', from: '2026-12-10', to: null }]));

  // 정하실 것 · 설정 바꾸기
  note('askDecision 물음', () => askDecision(s, 'T-12', { ask: '', options: [] }, plan));
  note('askDecision 덧붙임', () => askDecision(s, 'T-12', { ask: 'a', note: 5, options: [] }, plan));
  note('askDecision 선택지', () => askDecision(s, 'T-12', { ask: 'a', options: [{ key: 'A', name: 'x' }] }, plan));
  note('pickDecision 없음', () => pickDecision(s, 'T-13', { key: 'A' }, me));
  note('pickDecision 선택지', () => pickDecision(s, 'T-12', { key: 'Z' }, me));
  note('changeConfig 알림', () => changeConfig(s, { notices: { x: 1 } }, me));
  note('changeConfig 옮김 꼴', () => changeConfig(s, { moves: { a: 1 } }, me));
  note('changeConfig 칸', () => changeConfig(s, { statuses: [] }, me));
  note('changeConfig 옮길 칸', () => changeConfig(s, { moves: { todo: 'nowhere' } }, me));

  // 참여자
  const human = { id: 'me', name: '나', kind: 'human' };
  const ai = (id, extra = {}) => ({ id, name: id, kind: 'ai', ...extra });
  for (const [name, people] of [
    ['사람', []], ['kind', [human, { id: 'x', name: 'x', kind: 'robot' }]], ['번호', [human, ai('')]], ['이름', [human, ai('a', { name: '' })]],
    ['색', [human, ai('a', { color: 'red;' })]], ['겹침', [human, ai('a'), ai('a')]], ['AI', [human]],
    ['넘겨받기', [human, ai('a', { handover: 'b' }), ai('c')]], ['맡기', [human, ai('a', { host: 'a' })]],
  ]) note(`checkPeople ${name}`, () => checkPeople(people));
  const people = (input, st = s) => changePeople(st, input, me);
  note('changePeople 몸통', () => people(null));
  note('changePeople 칸', () => people({ x: 1 }));
  note('changePeople action', () => people({ action: 'x', id: 'a' }));
  note('changePeople 번호 꼴', () => people({ action: 'add', id: 'A', name: 'x' }));
  note('changePeople 못 쓰는 번호', () => people({ action: 'add', id: 'me', name: 'x' }));
  note('changePeople 있는 역할', () => people({ action: 'add', id: 'plan', name: 'x' }));
  note('changePeople 이름', () => people({ action: 'add', id: 'design', name: '' }));
  note('changePeople 역할 정의', () => people({ action: 'add', id: 'design', name: 'x', harness: 'Bad/Path' }));
  note('changePeople 하는 일', () => people({ action: 'add', id: 'design', name: 'x', about: 'x'.repeat(61) }));
  note('changePeople 없는 역할', () => people({ action: 'rename', id: 'zz', name: 'x' }));
  const removed = { ...s, config: { ...s.config, people: s.config.people.map((p) => (p.id === 'legal' ? { ...p, handover: 'plan' } : p)) } };
  note('changePeople 뺀 역할', () => people({ action: 'rename', id: 'legal', name: 'x' }, removed));
  note('changePeople 마지막', () => people({ action: 'remove', id: 'plan', to: 'x' }, { ...s, config: { ...s.config, people: [human, ai('plan')] } }));
  const hosting = { ...s, config: { ...s.config, people: s.config.people.map((p) => (p.id === 'web' ? { ...p, host: 'plan' } : p)) } };
  note('changePeople 맡고 있음', () => people({ action: 'remove', id: 'plan', to: 'server' }, hosting));
  note('changePeople 넘겨받을 역할 없음', () => people({ action: 'remove', id: 'web' }));
  note('changePeople 맡을 역할', () => people({ action: 'host', id: 'web', host: 'web' }));
  note('changePeople 넘겨받을 역할', () => people({ action: 'remove', id: 'web', to: 'zz' }));
  note('역할 줄 토막', () => [harnessText({ harness: 'researcher-agent' }), aboutText({ about: '화면' }), heldLine('plan', ['harness']), heldLine('plan', ['about']),
    heldLine('plan', ['harness', 'about'])].join(' | '));

  // 들여오기
  const imp = (drafts) => importTickets(s, drafts, me);
  note('importTickets 빈', () => imp([]));
  note('importTickets ref', () => imp([{ ref: 'T-1', level: 'task', title: 'a' }, { level: 'task', title: 'b' }]));
  note('importTickets 상위 차례', () => imp([{ ref: 'a', level: 'task', title: 'x', parent: 'b' }, { ref: 'b', level: 'feature', title: 'y', parent: 'T-1' }]));
  note('importTickets 상위 초안', () => imp([{ ref: 'a', level: 'zzz', title: 'x' }, { ref: 'b', level: 'task', title: 'y', parent: 'a' }]));
  note('importTickets 상태', () => imp([{ ref: 'a', level: 'task', title: 'x', status: 'nowhere' }]));
  note('importTickets 끝난 때', () => imp([{ ref: 'a', level: 'task', title: 'x', status: 'done', doneAt: 'x' }]));

  // 그림
  note('toWebp 그림 아님', () => toWebp(Buffer.from('hello'), 1000));
  note('toWebp JPEG', () => toWebp(Buffer.from([0xff, 0xd8, 0xff, 0, 0, 0]), 1000));
  note('toWebp GIF', () => toWebp(Buffer.from('GIF89a......'), 1000));
  note('toWebp WebP 한도', () => toWebp(fakeWebp(3000), 1000));
  note('toWebp 줄여도', () => toWebp(noisy(400, 400), 100));
  note('addImage WebP 아님', () => addImage(s, 'T-12', { name: 'a', bytes: Buffer.from('x') }, me));
  note('addImage 한도', () => addImage(s, 'T-12', { name: 'a', bytes: fakeWebp(1024 * 1024) }, me));
  note('addImage 이름', () => addImage(s, 'T-12', { name: 'a\nb', bytes: fakeWebp(10) }, me));
  note('addImage 기본 이름', () => addImage(s, 'T-12', { name: '', bytes: fakeWebp(10) }, me).image.name);
  note('convertImages', async () => {
    const old = {
      ...s, broken: { 'T-13': { path: 'tickets/T-13.md', line: 1 } },
      tickets: {
        ...s.tickets,
        'T-12': { ...s.tickets['T-12'], images: [{ n: 1, url: '/images/T-12/1.png' }, { n: 2, url: '/images/x.png' }, { n: 3, url: '/images/T-12/3.gif' }] },
        'T-13': { ...s.tickets['T-13'], images: [{ n: 1, url: '/images/T-13/1.png' }] },
      },
    };
    const result = await convertImages(old, me, async (url) => (url.endsWith('.gif') ? Buffer.from('GIF89a......') : null));
    return result.failed.map((f) => `${f.ticket} ${f.n} [${f.code}] ${f.message}`).join(' | ');
  });
  note('decodePng 머리', () => decodePng(makePng({ width: 1, height: 1, rows: [[0, 0, 0, 0]], depth: 3 })));
  note('decodePng 크기', () => decodePng(makePng({ width: 6000, height: 6000, rows: [] })));
  note('decodePng 깨짐', () => decodePng(rawPng(1, 1, Buffer.from('not zlib'))));
  note('decodePng 모자람', () => decodePng(makePng({ width: 2, height: 2, rows: [[0, 0, 0, 0, 0, 0, 0, 0]] })));
  note('decodePng 팔레트', () => decodePng(makePng({ width: 1, height: 1, rows: [[5]], type: 3, palette: [0, 0, 0] })));
  note('decodePng 거르기', () => decodePng(rawPng(1, 1, deflateSync(Buffer.from([9, 0, 0, 0, 0])))));
  note('encodeWebp', () => encodeWebp({ width: 0, height: 1, pixels: new Uint32Array(0) }));

  // 파일 읽기: 티켓 · 댓글 파일의 깨진 모양
  const head = (lines) => `---\nid: T-1\nlevel: task\ntitle: 제목\n${lines}---\n`;
  for (const [name, text] of [
    ['맨 위', 'id: T-1\n'], ['닫는 줄', '---\nid: T-1\n'], ['칸 모양', '---\n이건 칸이 아님\n---\n'], ['물려받는 이름', '---\nconstructor: x\n---\n'],
    ['번호', '---\nid: x\n---\n'], ['낱말', '---\nlevel: a b\n---\n'], ['한 줄 글', '---\ntitle: ""\n---\n'], ['수', '---\norder: "x"\n---\n'],
    ['날짜', '---\nstart: 2026-13-01\n---\n'], ['시각', '---\ncreatedAt: 어제\n---\n'], ['글', '---\nsummary: 5\n---\n'],
    ['개요', `${head('')}## overview\n이건 목록이 아님\n`], ['작업 순서', `${head('')}## steps\n- 상자 없음\n`],
    ['작업 순서 꼬리', `${head('')}## steps\n- [x] a {"doneAt": "x"}\n`], ['작업 순서 기다림', `${head('')}## steps\n- [ ] a {"waitsForDecision": "x"}\n`],
    ['확인', `${head('')}## checks\n- 상자 없음\n`], ['확인 그림', `${head('')}## checks\n- [x] a {"images": [0]}\n`],
    ['정하실 것', `${head('')}## decision\n목록 아님\n`], ['선택지', `${head('')}## decision\n- 물음\n- 괄호 없음\n`],
    ['선택지 꼬리', `${head('')}## decision\n- 물음\n- (A) 이름 {"recommended": "x"}\n`], ['고른 것', `${head('')}## decision\n- 물음 {"picked": "AB"}\n`],
    ['그림 줄', `${head('')}## images\n- 그림 아님\n`], ['그림 주소', `${head('')}## images\n- ![a](../images/x.png) {"n": 1}\n`],
    ['그림 번호', `${head('')}## images\n- ![a](../images/T-1/1.webp)\n`], ['그림 꼬리', `${head('')}## images\n- ![a](../images/T-1/1.webp) {"n": 1, "at": "x"}\n`],
  ]) note(`parseTicket ${name}`, () => parseTicket(text, 'tickets/T-1.md'));
  for (const [name, text] of [
    ['첫 줄', '그냥 글\n'], ['꼬리', '### 1 me 2026-12-03T10:00:00+09:00 [1]\n글\n'], ['번호', '### 0 me 2026-12-03T10:00:00+09:00\n글\n'],
    ['누가', '### 1 a"b 2026-12-03T10:00:00+09:00\n글\n'], ['때', '### 1 me 어제\n글\n'], ['intent', '### 1 me 2026-12-03T10:00:00+09:00 {"intent": "x"}\n'],
    ['to', '### 1 me 2026-12-03T10:00:00+09:00 {"to": "plan"}\n'], ['replyTo', '### 1 me 2026-12-03T10:00:00+09:00 {"replyTo": 0}\n'],
    ['차례', '### 2 me 2026-12-03T10:00:00+09:00\n글\n### 1 me 2026-12-03T10:00:00+09:00\n글\n'],
  ]) note(`parseComments ${name}`, () => parseComments(text, 'tickets/T-1.comments.md'));

  // 보드 점검: 손으로 고친 보드의 문제마다
  note('checkBoard', () => {
    const t = (id, extra) => ({ ...s.tickets[id], ...extra });
    const broken = {
      ...s,
      configProblems: [{ field: 'wake', problem: 'wake.debounceMs는 0~60000 의 정수(밀리초)여야 함' }], brokenEvents: [{ line: 3, why: 'JSON 이 아님' }],
      config: { ...s.config, lang: 'zh-Hans' },
      broken: { 'T-20': { path: 'tickets/T-20.md', line: 4 }, 'T-21': { path: 'tickets/T-21.md', line: 2, message: 'tickets/T-21.md 2째 줄: 맨 위가 ---가 아님' } },
      tickets: {
        ...s.tickets,
        'T-13': t('T-13', { level: 'zzz', images: [{ n: 1, url: '/images/T-13/1.png' }, { n: 2, url: '/images/T-13/2.gif' }, { n: 3, url: '/images/T-13/3.webp' }] }),
        'T-14': t('T-14', { status: 'nowhere' }), 'T-11': t('T-11', { owner: 'ghost', start: '2026-11-01' }),
        'T-15': t('T-15', { start: '2026-13-01' }), 'T-9': t('T-9', { start: '2026-12-02', due: '2026-12-01' }),
        'T-1': t('T-1', { parent: 'T-10' }), 'T-10': t('T-10', { parent: 'T-1' }),
      },
    };
    const files = [
      { path: 'images/T-13/1.png', size: 10, head: makePng({ width: 1, height: 1, rows: [[0, 0, 0, 0]] }).subarray(0, 12) },
      { path: 'images/T-13/2.gif', size: 10, head: Buffer.from('GIF89a......') },
      { path: 'images/T-12/9.png', size: 10, head: makePng({ width: 1, height: 1, rows: [[0, 0, 0, 0]] }).subarray(0, 12) },
      { path: 'images/T-12/8.webp', size: 10, head: Buffer.from('not an image') },
      { path: 'images/T-12/7.webp', size: 2 * 1024 * 1024, head: fakeWebp(4).subarray(0, 12) },
      { path: 'tickets/T-30.md', size: 10, link: true },
    ];
    return `\n${checkBoard(broken, files).map((p) => `  - ${problemLine(p)}`).join('\n')}`;
  });

  // 요청의 답(읽을 때 만드는 글): 승인 · 반려
  note('요청의 답', () => {
    const stamped = (seq, type, ticket, data = {}) => ({ seq, at, type, ticket, by: 'me', via: 'browser', session: null, to: null, wake: 'none', data });
    const st = {
      ...s, tickets: { ...s.tickets, 'T-15': { ...s.tickets['T-15'], status: 'doing' }, 'T-9': { ...s.tickets['T-9'] } },
      events: [stamped(1, 'ticket.moved', 'T-15', { to: 'review' }), stamped(2, 'ticket.rejected', 'T-15'), stamped(3, 'ticket.moved', 'T-9', { to: 'review' }),
        stamped(4, 'ticket.approved', 'T-9'), stamped(5, 'ticket.moved', 'T-14', { to: 'review' }), stamped(6, 'ticket.rejected', 'T-14', { reason: '다시 봐 주세요' })],
    };
    return listRequests(st).filter((r) => r.kind === 'approve').map((r) => `${r.id} ${r.answer}`).join(' | ');
  });
  note('turnFileLine', () => turnFileLine([{ id: 'T-12:c5', ticket: 'T-12' }, { id: 'T-14:c2', ticket: 'T-14' }]));

  // 깨운 줄: 기록 종류마다(앞 다섯 토막 + 글)
  note('actorOf', () => actorOf(s, { via: 'cli', session: null, as: 'ghost' }));
  const ev = (seq, type, data = {}, extra = {}) => ({ seq, at, type, ticket: 'T-12', by: 'me', via: 'browser', session: null, to: null, wake: 'none', data, ...extra });
  const server = { ticket: null, by: null, via: 'server' };
  const grown = [{ id: 'T-10', field: 'due', from: '2026-12-10', to: '2026-12-11' }, { id: 'T-1', field: 'due', from: '2026-12-10', to: '2026-12-11' },
    { id: 'T-13', field: 'start', from: null, to: '2026-12-06' }];
  const shrunk = [{ id: 'T-13', field: 'due', from: '2026-12-10', to: '2026-12-08' }];
  const before = s.config.people;
  const after = [
    ...before.map((p) => ({ legal: { ...p, handover: 'plan' }, web: { ...p, name: '화면 담당', host: 'plan' }, server: { ...p, harness: 'backend-agent', about: '서버를 맡음' } }[p.id] ?? p)),
    { id: 'design', name: '디자인', kind: 'ai', color: 'role-5' },
  ];
  const later = after.map((p) => ({ legal: { ...p, handover: null }, web: { ...p, host: null }, server: { ...p, harness: 'Bad Name', about: null } }[p.id] ?? p));
  const cleared = later.map((p) => (p.id === 'server' ? { ...p, harness: null } : p));
  const events = [
    ev(1, 'ticket.created', { level: 'task', title: '새 일', parent: 'T-10', changes: [...grown, ...shrunk] }),
    ev(2, 'ticket.created', { level: 'task', title: '새 일', parent: null }),
    ev(3, 'ticket.updated', { fields: ['title', 'summary', 'owner', 'parent', 'overview', 'steps', 'checks', 'progress', 'blocked', 'images', 'mystery'], changes: shrunk }),
    ev(4, 'ticket.rescheduled', { start: ['2026-12-01', '2026-12-02'], due: [null, '2026-12-09'], changes: grown }),
    ev(5, 'ticket.archived'), ev(6, 'ticket.unarchived'),
    ev(7, 'image.added', { n: 2, name: '오류 화면', url: '/images/T-12/2.webp' }),
    ev(8, 'decision.asked', { ask: '로그인 방식', keys: ['A', 'B'] }),
    ev(9, 'decision.picked', { key: 'A', name: '이메일 링크' }),
    ev(10, 'ticket.moved', { from: 'todo', to: 'doing' }),
    ev(11, 'ticket.assigned', { from: null, to: 'web' }),
    ev(12, 'ticket.reordered', { order: 2 }),
    ev(13, 'ticket.approved', {}),
    ev(14, 'ticket.approved', { auto: true, approveDone: 'notify' }, { by: null, via: 'server' }),
    ev(15, 'ticket.rejected', { reason: '다시', from: 'review', to: 'doing' }),
    ev(16, 'ticket.rejected', {}),
    ev(17, 'comment.added', { n: 5, text: '이 정도면?', intent: 'ask', to: ['me', 'web'] }, { by: 'plan', via: 'cli' }),
    ev(18, 'comment.added', { n: 6, text: '좋아요', intent: 'note', to: [] }),
    ev(19, 'comment.added', { n: 7, by: 'me', text: '네', intent: 'note', to: ['plan'], replyTo: 5, writtenBy: 'plan' }, { by: 'plan', via: 'cli' }),
    ev(20, 'comment.added', { n: 8, text: '옮겨 적은 물음', intent: 'ask', to: ['plan'], writtenBy: 'web' }),
    ev(21, 'file.changed', { path: 'tickets/T-12.md', changes: grown }),
    ev(22, 'file.changed', { path: 'tickets/T-12.md' }),
    ev(23, 'delivery.failed', { seq: 17, to: 'llm', message: '종료 코드 1' }, server),
    ev(24, 'board.checked', { count: 0, problems: [] }, server),
    ev(25, 'board.checked', { count: 3, problems: [{ path: 'tickets/T-12.md', message: '없는 상태: x' }, { path: 'config.json', message: 'x'.repeat(100) }] }, server),
    ev(26, 'board.checked', { count: 1, problems: [{ path: 'tickets/T-12.md', message: '없는 상태: x' }] }, server),
    ev(27, 'config.changed', { approveDone: ['ask', 'notify'], statuses: [s.config.statuses, s.config.statuses.slice(1)] }, { ticket: null }),
    ev(28, 'config.changed', { people: [before, after] }, { ticket: null }),
    ev(29, 'config.changed', { people: [after, later] }, { ticket: null }),
    ev(30, 'config.changed', { people: [later, cleared], kept: { id: 'plan', field: 'about' } }, { ticket: null }),
    ev(31, 'config.changed', { people: [cleared, cleared], kept: { id: 'plan', field: 'harness' } }, { ticket: null }),
    ev(32, 'mystery.kind', {}),
    ev(33, 'decision.asked', { ask: 'x', keys: 5 }),
  ];
  note('깨운 줄', () => `\n${events.map((e) => `  ${eventLine(e, s)}`).join('\n')}`);

  const lines = [];
  for (const [name, run] of calls) lines.push(await noted(name, run));
  return lines;
}

// 서버: 뜰 때 찍는 줄(설정의 틀린 칸 · 깨진 파일 · 깨진 기록 줄 · 새로 시작한 run/), 보내기, 주소마다의 오류 글
async function serverLines(tmp) {
  const lines = [];
  const { dir } = await sampleBoard();
  const config = JSON.parse(readFileSync(join(dir, 'config.json'), 'utf8'));
  // 손으로 고친 설정: 틀린 칸 둘(기본값으로 읽고 설정을 쓰지 않음), 손으로 뺀 역할 하나
  const handed = config.people.map((p) => (p.id === 'legal' ? { ...p, handover: 'plan' } : p));
  writeFileSync(join(dir, 'config.json'), JSON.stringify({ ...config, people: handed, wake: { debounceMs: -5 }, check: 'x' }));
  writeFileSync(join(dir, 'tickets', 'T-50.md'), '깨진 파일\n');
  appendFileSync(join(dir, 'events.jsonl'), 'not json\n{"seq": 1}\n');
  // 받은 보드처럼: 다른 자리로 옮겨 이 컴퓨터의 표시가 맞지 않는 run/
  const moved = join(tmp, 'moved', 'openticket');
  mkdirSync(dirname(moved), { recursive: true });
  cpSync(dir, moved, { recursive: true });
  let server;
  const started = await captured(async () => {
    server = await startServer({ dir: moved, port: 0 });
  });
  lines.push('뜰 때:', ...started.map((line) => `  ${line}`));
  const base = `http://127.0.0.1:${server.port}`;
  const ask = async (name, path, { method = 'GET', headers = {}, body } = {}) => {
    const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-openticket-via': 'browser', ...headers }, body, signal: AbortSignal.timeout(10_000) });
    const text = await res.text();
    let shown = text.trimEnd();
    try {
      const json = JSON.parse(text);
      shown = json.ok ? 'ok' : `[${json.error.code}] ${json.error.message}`;
    } catch {}
    lines.push(`${name}: ${res.status} ${shown}`);
  };
  try {
    await ask('없는 주소', '/api/nope');
    await ask('JSON 아님', '/api/tickets', { method: 'POST', body: 'x' });
    await ask('그림 종류', '/api/tickets/T-12/images', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: 'x' });
    await ask('Via', '/api/board', { headers: { 'x-openticket-via': 'x' } });
    await ask('Session', '/api/board', { headers: { 'x-openticket-session': 'llm' } });
    await ask('없는 참여자', '/api/board', { headers: { 'x-openticket-via': 'cli', 'x-openticket-as': 'ghost' } });
    await ask('세션 없이 기다리기', '/api/wait', { headers: { 'x-openticket-via': 'cli', 'x-openticket-as': 'plan' } });
    await ask('since', '/api/wait?since=x', { headers: { 'x-openticket-via': 'cli', 'x-openticket-session': 'S-1', 'x-openticket-as': 'plan' } });
    await ask('요청 state', '/api/requests?state=x');
    await ask('본 차례', '/api/reports/read', { method: 'POST', body: JSON.stringify({ seq: 'x' }) });
    await ask('읽은 댓글', '/api/tickets/T-12/read', { method: 'POST', body: JSON.stringify({ n: 'x' }) });
    await ask('참여자 모름', '/api/pointer', { method: 'PUT', headers: { 'x-openticket-via': 'cli', 'x-openticket-session': 'S-9' }, body: '{}' });
    await ask('참여자 모름 쓰기', '/api/tickets', { method: 'POST', headers: { 'x-openticket-via': 'cli', 'x-openticket-session': 'S-9' }, body: '{}' });
    await ask('없는 티켓', '/api/tickets/T-99');
    await ask('다른 사이트', '/api/board', { headers: { origin: 'http://evil.example' } });
    await ask('다른 출처의 요청', '/api/board', { headers: { 'sec-fetch-site': 'cross-site' } });
    await ask('없는 화면 파일', '/nope.js');
    await ask('화면 파일 주소', '/%E0%A4%A');
    await ask('없는 그림', '/images/T-12/9.webp');
    await ask('그림 주소', '/images/x.webp');
    // 틀린 칸이 있는 설정은 쓰지 않음, 뺀 역할로 듣기
    await ask('설정 쓰기', '/api/people', { method: 'POST', body: JSON.stringify({ action: 'remove', id: 'web', to: 'plan' }) });
    await ask('뺀 역할로 듣기', '/api/wait', { headers: { 'x-openticket-via': 'cli', 'x-openticket-session': 'S-2', 'x-openticket-as': 'legal' } });
  } finally {
    await server.close();
  }

  // 판이 더 새 보드에 쓰기
  const { dir: newer } = await sampleBoard();
  writeFileSync(join(newer, 'config.json'), JSON.stringify({ ...JSON.parse(readFileSync(join(newer, 'config.json'), 'utf8')), spec: 99 }));
  const later = await startServer({ dir: newer, port: 0 });
  try {
    const res = await fetch(`http://127.0.0.1:${later.port}/api/tickets/T-12`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: '{"title": "x"}' });
    const { error } = await res.json();
    lines.push(`새 판: ${res.status} [${error.code}] ${error.message}`);
  } finally {
    await later.close();
  }

  // 보내기(config.local.json 의 llm · api)
  const local = { defaultSession: null, defaultMode: 'llm', llmCommand: 'cat >/dev/null; echo 안 됨 >&2; exit 3', apiUrl: null, port: 4519 };
  lines.push(`허락 없음: ${deliveryGate(local, false).notice}`);
  lines.push(`허락 없음(api): ${deliveryGate({ ...local, defaultMode: 'api', apiUrl: 'http://127.0.0.1:9/x', llmCommand: null }, false).notice}`);
  lines.push(`허락: ${deliveryGate(local, true).notice}`);
  lines.push(`llm 빔: ${await deliver({ llmCommand: null }, { to: 'llm' })}`);
  lines.push(`api 빔: ${await deliver({ apiUrl: null }, { to: 'api' })}`);
  const { state } = await sampleBoard();
  const failed = await captured(async (printed) => {
    const out = await deliverAll({ ...state, local }, [{ seq: 41, at: NOW, type: 'comment.added', ticket: 'T-12', by: 'me', via: 'browser', session: null, to: 'llm', for: ['plan'], wake: 'now', data: {} }], () => NOW);
    printed.push(...out.map((e) => `기록: ${eventLine({ ...e, seq: 42 }, state)}`));
  });
  // 보내지 못한 줄과 그 기록만(앞서 닫은 서버가 늦게 찍는 다른 줄이 끼지 않게)
  lines.push('보내지 못함:', ...failed.filter((line) => /^(openticket: |기록: )/.test(line)).map((line) => `  ${line}`));
  return lines.map((line) => line.replaceAll(moved, '<moved>').replaceAll(realpathSync(moved), '<moved>'));
}

// 명령 하나: 고정한 시계로 띄우고 끝나면 {code, stdout, stderr}. 20초 안에 안 끝나면 끊음(keep 이면 시험이 끝낼 때까지 둠)
function start(cwd, args, { input = '', session = '', keep = false, env = {} } = {}) {
  const child = spawn(process.execPath, ['--import', CLOCK, MAIN, ...args], { cwd, env: { ...ENV, CLAUDE_CODE_SESSION_ID: session, ...env } });
  const out = { stdout: '', stderr: '' };
  child.stdout.setEncoding('utf8').on('data', (data) => (out.stdout += data));
  child.stderr.setEncoding('utf8').on('data', (data) => (out.stderr += data));
  child.stdin.end(input);
  const timer = keep ? null : setTimeout(() => child.kill(), 20_000);
  const done = new Promise((resolve) => child.on('close', (code) => {
    clearTimeout(timer);
    resolve({ code: code ?? 'killed', ...out });
  }));
  return { child, out, done };
}

test('한국어 보드의 오류 글 · 서버 줄 · 깨운 줄 · 훅 글 · 파일에 있던 글의 줄이 기준 파일과 같음(글을 옮겨도 그대로)', { timeout: 180_000 }, async () => {
  const tmp = await tempDir();
  const roots = [realpathSync(tmp), tmp];
  const normalize = (text) => [[COMMAND, '<command>'], [REPO, '<repo>'], ...roots.map((root) => [root, '<tmp>'])]
    .reduce((acc, [from, to]) => acc.replaceAll(from, to), text).replace(/http:\/\/127\.0\.0\.1:\d+/g, 'http://127.0.0.1:<port>');
  const blocks = [];
  const section = (title, lines) => blocks.push(normalize([`▶ ${title}`, ...lines].join('\n')));
  // 명령 한 덩어리(ko-output 과 같은 모양): ▶ 인자, 표준 출력, 표준 오류(줄마다 '! '), 0 이 아니면 '= 종료 코드'
  const record = (args, { code, stdout, stderr }) => {
    const lines = [`▶ ${args.join(' ')}`];
    if (stdout) lines.push(stdout.replace(/\n$/, ''));
    if (stderr) lines.push(...stderr.replace(/\n$/, '').split('\n').map((line) => `! ${line}`));
    if (code) lines.push(`= ${code}`);
    blocks.push(normalize(lines.join('\n')));
  };
  const run = async (cwd, args, options) => record(args, await start(cwd, args, options).done);
  const runAll = async (cwd, list) => {
    for (let i = 0; i < list.length; i += 4) {
      const group = list.slice(i, i + 4);
      (await Promise.all(group.map((args) => start(cwd, args).done))).forEach((result, j) => record(group[j], result));
    }
  };

  section('규칙 · 파일 읽기', await coreLines());
  section('서버', await serverLines(tmp));

  // 넣을 것: 프로젝트 밖에 둠
  const inputs = join(tmp, 'inputs');
  mkdirSync(inputs);
  const input = (name, data) => {
    writeFileSync(join(inputs, name), typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data));
    return join(inputs, name);
  };

  // 시연 보드: 쓰는 법이 틀린 명령, 서버 없이 듣기 · 가리키기, 그리기의 갈래
  const app = join(tmp, 'app');
  mkdirSync(app);
  await run(app, ['init', '--sample', '--no-skill', '--no-preview', '--no-hook']);
  const drafts = input('drafts.json', [{ ref: 'a', level: 'task', title: '알림 문구', parent: 'T-10', due: '2026-12-12' }]);
  await runAll(app, [
    ['new', 'task'], ['set', 'T-12'], ['step', 'T-12', 'frob'], ['step', 'T-12', 'add'], ['check', 'T-12'], ['ask', 'T-12'], ['decide', 'T-12'], ['answer', 'T-12'],
    ['attach', 'T-12'], ['comment', 'T-12', 'x', '--ask', '--note'], ['people', 'frob', 'x'], ['people', 'host', 'plan'], ['config', 'extra'],
    ['serve', '--port', 'x'], ['survey', '--max', '0'], ['survey', '--since', 'x'], ['import'], ['webp'], ['hook', 'x'],
    ['draw', 'board', '--format', 'x'], ['draw', 'x', '--format', 'text'], ['draw', 'ticket', '--format', 'text'], ['draw', 'ticket', 'T-99', '--format', 'text'],
    ['point'], ['wait', '--as', 'plan'], ['show', 'T-12', '--board', join(tmp, 'nowhere')], ['attach', 'T-12', join(inputs, 'none.png')],
  ]);
  // 쓰기는 다른 명령과 함께 돌리지 않음(서버 없이 읽는 명령은 잠금 없이 읽어, 함께 돌면 반쯤 쓴 보드를 봄).
  // 들여오기 미리 보기는 마감을 늦추기 전의 보드로 보고, 적는 차례는 그대로
  await run(app, ['move', 'T-12', 'review']);
  const preview = ['import', '--from', drafts, '--dry-run'];
  const previewed = await start(app, preview).done;
  await run(app, ['set', 'T-12', '--due', '2026-12-20']);
  record(preview, previewed);
  await runAll(app, [
    ['draw', 'ticket', 'T-15', '--format', 'text'], ['draw', 'ticket', 'T-15', '--format', 'html'],
    ['draw', 'turn', '--format', 'md'], ['draw', 'turn', '--format', 'html'], ['draw', 'gantt', '--format', 'md'], ['draw', 'gantt', '--format', 'html'],
    ['draw', 'board', '--format', 'html'], ['turn', '--as', 'web'], ['draw', 'turn', '--format', 'text', '--as', 'legal'],
  ]);
  // 쓰기의 답 갈래: 자동으로 끝냄 · 머묾 · 승인 기다림, 역할 바꾸기의 갈래
  for (const args of [
    ['move', 'T-13', 'done', '--as', 'web', '--confirm', 'evidenceForReview'],
    ['config', '--approve-done', 'notify'],
    ['move', 'T-12', 'done', '--as', 'plan', '--confirm', 'evidenceForReview'],
    ['move', 'T-11', 'done', '--as', 'plan', '--confirm', 'evidenceForReview'],
    ['people', 'add', 'helper', '도우미', '--host', 'plan', '--as', 'plan'], ['people', 'host', 'helper', '--none', '--as', 'plan'],
    ['people', 'harness', 'helper', 'helper-agent', '--as', 'plan'], ['people', 'harness', 'helper', '--none', '--as', 'plan'],
    ['people', 'about', 'helper', '문서를 맡음', '--as', 'plan'], ['people', 'about', 'helper', '--none', '--as', 'plan'],
    ['people', 'remove', 'helper', '--to', 'plan', '--as', 'plan'],
  ]) await run(app, args);
  await writeListeners(join(app, 'openticket'), [{ session: 'S-h', as: 'helper', mode: 'once', state: 'listening', since: '2026-12-03T11:29:00+09:00' }]);
  await run(app, ['people', 'add', 'helper', '도우미', '--as', 'plan']);
  await run(app, ['config', '--from', input('narrow.json', { statuses: [{ id: 'todo', name: '할 일', kind: 'todo' }, { id: 'doing', name: '하는 중', kind: 'doing' }, { id: 'done', name: '끝남', kind: 'done' }] })]);
  await runAll(app, [['config'], ['people'], ['events', '--since', '40'], ['draw', 'gantt', '--format', 'text']]);

  // 파일에 있던 글: 손으로 덧붙인 댓글 · 기록(이 컴퓨터의 표시 없음)과 그것을 짚는 줄들
  const files = join(tmp, 'files');
  mkdirSync(files);
  await run(files, ['init', '--sample', '--no-skill', '--no-preview', '--no-hook']);
  const board = join(files, 'openticket');
  appendFileSync(join(board, 'tickets', 'T-12.comments.md'), '### 9 legal 2026-12-03T10:00:00+09:00 {"intent":"ask","to":["me"]}\n파일에서 온 물음\n');
  appendFileSync(join(board, 'tickets', 'T-14.comments.md'), '### 3 me 2026-12-03T10:05:00+09:00 {"intent":"note","to":["legal"]}\n파일에서 온 알림\n');
  const lastSeq = Math.max(0, ...readFileSync(join(board, 'events.jsonl'), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line).seq));
  const fileEvents = [1, 2].map((i) => ({ seq: lastSeq + i, at: '2026-12-03T10:10:00+09:00', type: 'comment.added', ticket: 'T-12', by: 'me', via: 'browser', session: null, to: null, for: ['plan'], wake: 'now', data: { n: 20 + i, text: '파일에서 온 글', intent: 'note', to: ['plan'] } }));
  appendFileSync(join(board, 'events.jsonl'), fileEvents.map((e) => `${JSON.stringify(e)}\n`).join(''));
  await runAll(files, [['turn'], ['show', 'T-12'], ['events', '--since', String(lastSeq)], ['people'], ['draw', 'turn', '--format', 'text'], ['draw', 'ticket', 'T-12', '--format', 'text'],
    ['draw', 'ticket', 'T-12', '--format', 'html'], ['draw', 'turn', '--format', 'md']]);
  await run(files, ['hook', 'prompt'], { input: '{}' });
  const served = start(files, ['serve', '--port', '0'], { keep: true });
  await new Promise((resolve) => served.child.stdout.on('data', () => served.out.stdout.includes('\n') && resolve()));
  try {
    // 기다리기가 걸린 뒤에 댓글(듣는 대화 목록에 오른 것을 보고). 파일에 있던 기록은 깨운 줄 끝에 한 줄로
    const waiting = start(files, ['wait', '--as', 'plan'], { session: 'S-f' });
    const listening = () => {
      try {
        return readFileSync(join(board, 'run', 'listeners.json'), 'utf8').includes('"S-f"');
      } catch {
        return false;
      }
    };
    for (let i = 0; i < 200 && !listening(); i++) await new Promise((resolve) => setTimeout(resolve, 50));
    await run(files, ['comment', 'T-12', '버튼 글도요', '--ask', '--to', 'plan']);
    record(['wait', '--as', 'plan'], await waiting.done);
  } finally {
    served.child.kill('SIGTERM');
    await served.done;
  }
  record(['serve', '--port', '0'], { code: 0, stdout: served.out.stdout, stderr: served.out.stderr });

  // 훅 글의 여러 꼴: 사람이 본 지 몇 시간 · 며칠, 쉬는 대화의 쌓인 글, 새로 끝난 일, 역할 줄과 싣지 않은 칸
  const hooks = join(tmp, 'hooks');
  mkdirSync(hooks);
  await run(hooks, ['init', '--sample', '--no-skill', '--no-preview', '--no-hook']);
  const hookBoard = join(hooks, 'openticket');
  for (const args of [['config', '--approve-done', 'notify'], ['move', 'T-11', 'done', '--as', 'plan', '--confirm', 'evidenceForReview'],
    ['people', 'harness', 'plan', 'planner-agent', '--as', 'plan'], ['people', 'about', 'plan', '기획을 맡음', '--as', 'plan'],
    ['comment', 'T-13', '이것도 봐 주세요', '--note', '--to', 'web'], ['comment', 'T-14', '약관 봐 주세요', '--ask', '--to', 'legal']]) await run(hooks, args);
  const hookConfig = JSON.parse(readFileSync(join(hookBoard, 'config.json'), 'utf8'));
  writeFileSync(join(hookBoard, 'config.json'), JSON.stringify({ ...hookConfig, people: hookConfig.people.map((p) => (p.id === 'web' ? { ...p, about: '손으로 적은 하는 일' } : p)) }));
  const listeners = [
    { session: 'S-plan', as: 'plan', mode: 'once', state: 'listening', since: '2026-12-03T11:29:00+09:00' },
    { session: 'S-web', as: 'web', mode: 'once', state: 'resting', since: '2026-12-03T09:00:00+09:00' },
  ];
  await writeListeners(hookBoard, listeners);
  for (const [pointed, session] of [['2026-12-03T08:00:00+09:00', 'S-plan'], ['2026-11-28T11:30:00+09:00', 'S-web']]) {
    await writeRun(hookBoard, 'pointer', { me: { ticket: 'T-12', at: pointed, via: 'browser' } });
    await run(hooks, ['hook', 'prompt'], { input: JSON.stringify({ session_id: session }) });
  }

  // 점검 · 깔기의 새 줄: .gitignore 의 빠진 줄 · 되돌리는 줄 · git 이 따라가는 파일, .claude/ 항목이 이 도구의 것과 다름, 미리보기 · 훅 설정이 JSON 이 아님
  const care = join(tmp, 'care');
  mkdirSync(care);
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: care, env: ENV });
  await run(care, ['init']);
  const careBoard = join(care, 'openticket');
  writeFileSync(join(careBoard, '.gitignore'), '!run/origin.jsonl\n');
  writeFileSync(join(careBoard, 'config.local.json'), '{}\n');
  execFileSync('git', ['add', '-f', 'openticket/config.local.json'], { cwd: care, env: ENV });
  writeFileSync(join(care, '.claude', 'skills', 'openticket', 'SKILL.md'), '# 고친 스킬\n');
  writeFileSync(join(care, '.claude', 'settings.json'), JSON.stringify({ hooks: { UserPromptSubmit: [{ hooks: [{ type: 'command', command: 'echo 다른 훅' }] }] } }));
  const launch = JSON.parse(readFileSync(join(care, '.claude', 'launch.json'), 'utf8'));
  writeFileSync(join(care, '.claude', 'launch.json'), JSON.stringify({ ...launch, configurations: launch.configurations.map((c) => (c.name === 'openticket' ? { ...c, runtimeArgs: ['x'], extra: 1 } : c)) }));
  await run(care, ['doctor']);
  await run(care, ['init']);
  writeFileSync(join(care, '.claude', 'launch.json'), '{x');
  writeFileSync(join(care, '.claude', 'settings.json'), '{"hooks": 5}');
  await run(care, ['init']);

  // 그림: 한도에 맞춰 줄여 붙이기 · 바꾸기, 이미 WebP, 옛 그림을 한 번에(바꿈 · 못 바꿈), 바꿀 것 없음
  const pics = join(tmp, 'pics');
  mkdirSync(pics);
  await run(pics, ['init', '--sample', '--no-skill', '--no-preview', '--no-hook']);
  const picBoard = join(pics, 'openticket');
  const picConfig = JSON.parse(readFileSync(join(picBoard, 'config.json'), 'utf8'));
  writeFileSync(join(picBoard, 'config.json'), JSON.stringify({ ...picConfig, content: { maxBytes: 20_000 } }));
  // 출력에 PNG 크기가 실려 압축 없이 씀(압축한 크기는 압축 라이브러리의 판 · 기계마다 다름)
  const wide = input('wide.png', noisy(1400, 10, 0));
  await run(pics, ['attach', 'T-12', wide, '--name', '넓은 그림']);
  await run(pics, ['webp', wide]);
  await run(pics, ['webp', join(inputs, 'wide.webp')]);
  await run(pics, ['webp', '--all']);
  mkdirSync(join(picBoard, 'images', 'T-13'), { recursive: true });
  writeFileSync(join(picBoard, 'images', 'T-13', '1.png'), pngOf(4, 4, () => [10, 120, 200, 255]));
  writeFileSync(join(picBoard, 'images', 'T-13', '2.gif'), 'GIF89a......');
  const t13 = readFileSync(join(picBoard, 'tickets', 'T-13.md'), 'utf8');
  writeFileSync(join(picBoard, 'tickets', 'T-13.md'), `${t13.trimEnd()}\n## images\n- ![옛 그림](../images/T-13/1.png) {"n":1}\n- ![움직이는 그림](../images/T-13/2.gif) {"n":2}\n`);
  await run(pics, ['doctor']);
  await run(pics, ['webp', '--all']);

  // 옮길 재료: git 저장소의 줄을 --max 로 줄임, 저장소가 아님
  const repo = join(tmp, 'repo');
  mkdirSync(join(repo, 'docs'), { recursive: true });
  const git = (args, date) => execFileSync('git', args, { cwd: repo, env: { ...ENV, ...(date && { GIT_AUTHOR_DATE: `${date}T10:00:00+09:00`, GIT_COMMITTER_DATE: `${date}T10:00:00+09:00` }) } });
  git(['init', '-q', '-b', 'main']);
  for (const [i, date] of ['2026-10-05', '2026-10-20', '2026-11-02', '2026-11-11'].entries()) {
    writeFileSync(join(repo, 'README.md'), `# 가게 앱\n## 할 일\n- 결제 ${i}\n## 쓰는 법\n## 더\n## 그리고\n## 또\n## 마지막\n## 끝\n`);
    writeFileSync(join(repo, 'docs', `note${i}.md`), `# 노트 ${i}\n- [ ] 할 것 ${i}\n`);
    git(['add', '-A']);
    git(['commit', '-q', '-m', `feat: ${i}번째`], date);
  }
  git(['tag', 'v0.1']);
  writeFileSync(join(repo, 'new.txt'), 'x');
  await run(repo, ['survey', '--max', '12']);
  const plain = join(tmp, 'plain');
  mkdirSync(plain);
  writeFileSync(join(plain, 'README.md'), '# 옛 앱\n- [ ] 남은 일\n');
  // git 에 없는 문서의 고친 때는 파일 시각: 고정한 때로
  utimesSync(join(plain, 'README.md'), new Date(NOW), new Date(NOW));
  await run(plain, ['survey']);

  // 설정 바꾸기의 새 갈래: 먼저 묻기 넷 · 숫자 셋 · 단계 이름, 미리 보기(한도를 줄여 넘는 파일), 틀린 값, 그 기록의 깨운 줄
  const set = join(tmp, 'set');
  mkdirSync(set);
  await run(set, ['init', '--sample', '--no-skill', '--no-preview', '--no-hook']);
  const setBoard = join(set, 'openticket');
  writeFileSync(join(setBoard, 'images', 'big.webp'), fakeWebp(70_000));
  const setSeq = Math.max(0, ...readFileSync(join(setBoard, 'events.jsonl'), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line).seq));
  const setLevels = JSON.parse(readFileSync(join(setBoard, 'config.json'), 'utf8')).levels.map((level) => (level.id === 'milestone' ? { ...level, name: '목표' } : level));
  for (const args of [
    ['config', '--cascade-dates', 'off', '--shrink-outside', 'off', '--reject-reason', 'off', '--evidence-for-review', 'off'],
    ['config', '--debounce-ms', '10000', '--every-edits', '0', '--max-bytes', '524288'],
    ['config', '--from', input('levels.json', { levels: setLevels })],
    ['config', '--max-bytes', '65536', '--cascade-dates', 'ask', '--dry-run'],
    ['config', '--lang', 'fr'], ['config', '--debounce-ms', '2.5'], ['config', '--reject-reason', 'notify'], ['config', '--from', input('no-levels.json', { levels: [] })],
    ['config', '--from', input('local.json', { llmCommand: 'x' })], ['config', '--from', input('shape.json', { wake: 3000 })], ['init', '--lang', 'fr'],
    ['events', '--since', String(setSeq)],
  ]) await run(set, args);

  const actual = `${blocks.join('\n')}\n`;
  if (process.env.OPENTICKET_WRITE_BASELINE === '1') writeFileSync(BASELINE, actual);
  const split = (text) => text.split(/\n(?=▶ )/);
  const expected = split(readFileSync(BASELINE, 'utf8'));
  const got = split(actual);
  for (let i = 0; i < Math.max(expected.length, got.length); i++) assert.equal(got[i], expected[i], `${i + 1}번째 덩어리: ${(got[i] ?? expected[i]).split('\n')[0]}`);
});
