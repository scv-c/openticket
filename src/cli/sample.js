import { langOf, t } from '../i18n.js';
import { isDay } from '../core/forms.js';
import { localStamp } from '../core/time.js';
import { commit, namedDefaults, readConfig, writeRun } from '../store/board.js';

// 시연용 보드(init --sample)의 티켓과 날짜. T-12 는 규격 Ⅳ-3 의 예에서 그림만 뺌(정하실 것은 그대로).
// 글은 그 보드 언어의 묶음(sample.*)에서: 짜임(번호 · 날짜 · 담당 · 칸 · 가리키기 · 읽음)은 언어와 상관없이 하나.
// 날짜 · 때는 이야기의 것(나의 가리키기 2026-12-03 11:04:40 이 '지금'). 깔 때 storyClock 으로 깐 날에 맞춰 밂
const STORY_NOW = '2026-12-03T11:04:40';
const DAY = 86_400_000;
const addDays = (day, n) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);

/**
 * 이야기의 날짜 · 때를 깐 날로 미는 셈: 깐 날이 이야기의 12-03 이 되게 모두 같은 날수만큼 밂.
 * 한 일의 날 · 때(…At, 댓글, 가리키기, 작업 순서의 끝낸 날)는 깐 때가 이야기의 지금 시각보다 이르면 하루 더 앞으로(깐 때보다 뒤인 때가 없게, 차례는 그대로).
 * 민 날이 날짜 검사(isDay, 1970~2200년)를 못 지나는 시계면 밀지 않음(이야기의 날짜 · 때 그대로): 이야기에서 가장 이른 날은 만든 때의 11-27(한 일의 때로 밂),
 *   가장 늦은 날은 s2 의 끝 12-27.
 * 때는 이야기의 시각에 깐 때의 시차를 붙임(이 제품이 때를 적는 꼴, core/time.js)
 * @param {string} now 깐 때(localStamp 꼴: 2026-12-03T11:30:00+09:00)
 * @returns {{day: Function, did: Function, at: Function}} day 는 정해 둔 날(시작 · 마감 · 스프린트), did 는 한 일의 날,
 *   at 은 한 일의 때('2026-12-01T09:30:00' 꼴로 받음)
 */
function storyClock(now) {
  let days = Math.round((Date.parse(now.slice(0, 10)) - Date.parse(STORY_NOW.slice(0, 10))) / DAY);
  let done = days - (now.slice(11, 19) < STORY_NOW.slice(11) ? 1 : 0);
  if (!isDay(addDays('2026-11-27', done)) || !isDay(addDays('2026-12-27', days))) days = done = 0;
  return {
    day: (day) => addDays(day, days),
    did: (day) => addDays(day, done),
    at: (stamp) => `${addDays(stamp.slice(0, 10), done)}${stamp.slice(10)}${now.slice(19)}`,
  };
}

const ticket = (at, fields) => ({
  status: 'todo', owner: null, parent: null, order: 1, start: null, due: null,
  createdAt: at('2026-11-27T10:00:00'), createdBy: 'me', doneAt: null, archivedAt: null,
  summary: null, summaryBy: null, summaryAt: null,
  overview: null, steps: [], progress: null, blocked: null, checks: [], decision: null, images: [],
  ...fields,
  ...(fields.summary && { summaryBy: fields.owner, summaryAt: at('2026-12-02T18:00:00') }),
});

const steps = (texts, doneCount, doneAt) => texts.map((text, i) => (i < doneCount ? { text, done: true, doneAt } : { text, done: false }));

// 티켓 · 댓글: say 는 그 보드 언어의 글, day · did · at 은 이야기의 날짜를 깐 날로 미는 셈(storyClock). task 는 모두 지금 스프린트(s1)에
function tickets(say, { day, did, at }) {
  const T12 = {
    id: 'T-12', level: 'task', title: say('sample.t12.title'), status: 'doing', owner: 'plan', parent: 'T-10', order: 2,
    start: day('2026-12-01'), due: day('2026-12-05'), createdAt: at('2026-12-01T09:30:00'), createdBy: 'me', doneAt: null, archivedAt: null,
    summary: say('sample.t12.summary'), summaryBy: 'plan', summaryAt: at('2026-12-03T10:40:00'),
    overview: { what: say('sample.t12.what'), why: say('sample.t12.why'), scope: say('sample.t12.scope') },
    steps: [
      { text: say('sample.t12.step1'), done: true, doneAt: did('2026-12-02') },
      { text: say('sample.t12.step2'), done: true, doneAt: did('2026-12-03') },
      { text: say('sample.t12.step3'), done: false, waitsForDecision: true },
      { text: say('sample.t12.step4'), done: false },
      { text: say('sample.t12.step5'), done: false },
    ],
    progress: say('sample.t12.progress'),
    blocked: say('sample.t12.blocked'),
    // 시연 보드에는 그림 파일을 넣지 않아 그림 절은 비우고, 확인 항목의 그림 번호도 뺌
    checks: [
      { text: say('sample.t12.check1'), verified: true, images: [] },
      { text: say('sample.t12.check2'), verified: false, images: [] },
    ],
    decision: {
      ask: say('sample.t12.ask'), note: say('sample.t12.note'), askedBy: 'plan', askedAt: at('2026-12-03T09:55:00'), picked: null,
      options: [
        { key: 'A', name: say('sample.t12.a.name'), recommended: true, what: say('sample.t12.a.what'), risk: say('sample.t12.a.risk') },
        { key: 'B', name: say('sample.t12.b.name'), what: say('sample.t12.b.what'), risk: say('sample.t12.b.risk') },
        { key: 'C', name: say('sample.t12.c.name'), what: say('sample.t12.c.what'), risk: say('sample.t12.c.risk') },
      ],
    },
    images: [],
  };
  return [
    ticket(at, { id: 'M-1', level: 'milestone', title: say('sample.m1.title'), status: 'doing', order: 3, start: day('2026-11-28'), due: day('2026-12-12'),
      overview: { what: say('sample.m1.what') } }),
    ticket(at, { id: 'T-1', level: 'epic', title: say('sample.t1.title'), status: 'doing', parent: 'M-1', order: 4, start: day('2026-11-29'), due: day('2026-12-10') }),
    ticket(at, { id: 'T-10', level: 'feature', title: say('sample.t10.title'), status: 'doing', parent: 'T-1', order: 5, start: day('2026-11-29'), due: day('2026-12-10') }),
    ticket(at, { id: 'T-8', level: 'feature', title: say('sample.t8.title'), status: 'doing', parent: 'T-1', order: 6, start: day('2026-11-30'), due: day('2026-12-08') }),
    T12,
    ticket(at, { id: 'T-15', level: 'task', title: say('sample.t15.title'), status: 'review', owner: 'server', parent: 'T-10', order: 1,
      start: day('2026-11-29'), due: day('2026-12-04'), summary: say('sample.t15.summary'),
      steps: steps(['sample.t15.step1', 'sample.t15.step2', 'sample.t15.step3', 'sample.t15.step4', 'sample.t15.step5'].map((key) => say(key)), 5, did('2026-12-02')),
      checks: [
        { text: say('sample.t15.check1'), verified: true, images: [] },
        { text: say('sample.t15.check2'), verified: true, images: [] },
        { text: say('sample.t15.check3'), verified: true, images: [] },
      ] }),
    ticket(at, { id: 'T-13', level: 'task', title: say('sample.t13.title'), status: 'todo', owner: 'web', parent: 'T-10', order: 1,
      start: day('2026-12-06'), due: day('2026-12-10'), summary: say('sample.t13.summary'),
      steps: steps(['sample.t13.step1', 'sample.t13.step2', 'sample.t13.step3', 'sample.t13.step4'].map((key) => say(key)), 0) }),
    ticket(at, { id: 'T-11', level: 'task', title: say('sample.t11.title'), status: 'doing', owner: 'plan', parent: 'T-8', order: 1,
      start: day('2026-12-02'), due: day('2026-12-08'), summary: say('sample.t11.summary'),
      steps: steps(['sample.t11.step1', 'sample.t11.step2', 'sample.t11.step3', 'sample.t11.step4'].map((key) => say(key)), 3, did('2026-12-02')) }),
    ticket(at, { id: 'T-14', level: 'task', title: say('sample.t14.title'), status: 'todo', owner: 'legal', parent: 'T-8', order: 2,
      start: day('2026-11-30'), due: day('2026-12-02'), summary: say('sample.t14.summary'),
      steps: steps(['sample.t14.step1', 'sample.t14.step2', 'sample.t14.step3'].map((key) => say(key)), 0) }),
    ticket(at, { id: 'T-9', level: 'task', title: say('sample.t9.title'), status: 'done', owner: 'plan', parent: 'M-1', order: 1,
      start: day('2026-11-28'), due: day('2026-11-30'), doneAt: at('2026-11-30T17:00:00'), summary: say('sample.t9.summary'),
      steps: steps(['sample.t9.step1', 'sample.t9.step2', 'sample.t9.step3'].map((key) => say(key)), 3, did('2026-11-30')) }),
  ].map((item) => (item.level === 'task' ? { ...item, sprint: 's1' } : item));
}

const comments = (say, at) => [
  { ticket: 'T-12', comment: { n: 1, by: 'plan', at: at('2026-12-02T16:20:00'), text: say('sample.c.t12n1'), intent: 'note', to: ['me'] } },
  { ticket: 'T-12', comment: { n: 4, by: 'plan', at: at('2026-12-03T10:25:00'), text: say('sample.c.t12n4'), intent: 'ask', to: ['me'] } },
  { ticket: 'T-14', comment: { n: 1, by: 'legal', at: at('2026-12-02T10:20:00'), text: say('sample.c.t14n1'), intent: 'ask', to: ['me'] } },
];

// 스프린트 둘: 이야기의 지금이 든 2주(s1)와 그다음 2주(s2). 설정의 처음 자료라 '스프린트 더함' 같은 기록 줄은 남지 않음
const sprints = (say, day) => [
  { id: 's1', name: say('sample.sprint', { n: 1 }), start: day('2026-11-30'), due: day('2026-12-13') },
  { id: 's2', name: say('sample.sprint', { n: 2 }), start: day('2026-12-14'), due: day('2026-12-27') },
];

/**
 * 갓 만든 보드 폴더에 시연용 티켓 · 댓글 · 가리키기 · 스프린트를 씀. 끝난 일은 사람이 승인(ask): T-15 가 확인 필요에서 승인을 기다리는 모습을 보이려고.
 * 참여자는 나 + 기획자 · 웹 개발자 · 서버 개발자 · 법무(README 의 시연이 '기획자에게 묻기'를 씀). 글과 이름은 그 보드의 언어로.
 * 날짜는 깐 날이 이야기의 12-03 이 되게 밂(storyClock). 설정의 sample: true 는 시연 보드라는 표시(보드 답에 실리고 명령 config 가 첫 줄로 알림).
 * @param {string} dir initBoard 가 방금 만든 보드 폴더(티켓이 없어야 함: 번호가 겹치면 덮어씀)
 * @param {string} [now] 깐 때(localStamp 꼴). 없으면 이 컴퓨터의 지금
 * @returns {Promise<void>}
 */
export async function writeSample(dir, now = localStamp(new Date())) {
  const state = { dir, tickets: {}, comments: {}, events: [], known: new Map() };
  const config = await readConfig(dir);
  const lang = langOf(config);
  const say = (key, values = {}) => t(key, values, lang);
  const clock = storyClock(now);
  const sample = {
    ...config, people: namedDefaults(lang).people, notices: { ...config.notices, approveDone: 'ask' }, sprints: sprints(say, clock.day), sample: true,
  };
  await commit(state, { config: sample, tickets: tickets(say, clock), comments: comments(say, clock.at) });
  // 규격 Ⅳ-5 의 예처럼: 나는 T-12 를, 서버 개발자는 T-15 를 봄. T-12 의 댓글은 3번까지 읽음. 나의 가리키기가 이야기의 지금
  await writeRun(dir, 'pointer', {
    me: { ticket: 'T-12', at: clock.at(STORY_NOW), via: 'browser' },
    server: { ticket: 'T-15', at: clock.at('2026-12-03T10:58:00'), via: 'cli' },
  });
  await writeRun(dir, 'read', { me: { 'T-12': 3 } });
}
