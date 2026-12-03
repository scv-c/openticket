import { langOf, t } from '../i18n.js';
import { commit, namedDefaults, readConfig, writeRun } from '../store/board.js';

// 시연용 보드(init --sample)의 티켓과 날짜. T-12 는 규격 Ⅳ-3 의 예에서 그림만 뺌(정하실 것은 그대로).
// 글은 그 보드 언어의 묶음(sample.*)에서: 짜임(번호 · 날짜 · 담당 · 칸 · 가리키기 · 읽음)은 언어와 상관없이 하나
const ticket = (fields) => ({
  status: 'todo', owner: null, parent: null, order: 1, start: null, due: null,
  createdAt: '2026-11-27T10:00:00+09:00', createdBy: 'me', doneAt: null, archivedAt: null,
  summary: null, summaryBy: null, summaryAt: null,
  overview: null, steps: [], progress: null, blocked: null, checks: [], decision: null, images: [],
  ...fields,
  ...(fields.summary && { summaryBy: fields.owner, summaryAt: '2026-12-02T18:00:00+09:00' }),
});

const steps = (texts, doneCount, doneAt) => texts.map((text, i) => (i < doneCount ? { text, done: true, doneAt } : { text, done: false }));

// 티켓 · 댓글: say 는 그 보드 언어의 글
function tickets(say) {
  const T12 = {
    id: 'T-12', level: 'task', title: say('sample.t12.title'), status: 'doing', owner: 'plan', parent: 'T-10', order: 2,
    start: '2026-12-01', due: '2026-12-05', createdAt: '2026-12-01T09:30:00+09:00', createdBy: 'me', doneAt: null, archivedAt: null,
    summary: say('sample.t12.summary'), summaryBy: 'plan', summaryAt: '2026-12-03T10:40:00+09:00',
    overview: { what: say('sample.t12.what'), why: say('sample.t12.why'), scope: say('sample.t12.scope') },
    steps: [
      { text: say('sample.t12.step1'), done: true, doneAt: '2026-12-02' },
      { text: say('sample.t12.step2'), done: true, doneAt: '2026-12-03' },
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
      ask: say('sample.t12.ask'), note: say('sample.t12.note'), askedBy: 'plan', askedAt: '2026-12-03T09:55:00+09:00', picked: null,
      options: [
        { key: 'A', name: say('sample.t12.a.name'), recommended: true, what: say('sample.t12.a.what'), risk: say('sample.t12.a.risk') },
        { key: 'B', name: say('sample.t12.b.name'), what: say('sample.t12.b.what'), risk: say('sample.t12.b.risk') },
        { key: 'C', name: say('sample.t12.c.name'), what: say('sample.t12.c.what'), risk: say('sample.t12.c.risk') },
      ],
    },
    images: [],
  };
  return [
    ticket({ id: 'M-1', level: 'milestone', title: say('sample.m1.title'), status: 'doing', order: 3, start: '2026-11-28', due: '2026-12-12',
      overview: { what: say('sample.m1.what') } }),
    ticket({ id: 'T-1', level: 'epic', title: say('sample.t1.title'), status: 'doing', parent: 'M-1', order: 4, start: '2026-11-29', due: '2026-12-10' }),
    ticket({ id: 'T-10', level: 'feature', title: say('sample.t10.title'), status: 'doing', parent: 'T-1', order: 5, start: '2026-11-29', due: '2026-12-10' }),
    ticket({ id: 'T-8', level: 'feature', title: say('sample.t8.title'), status: 'doing', parent: 'T-1', order: 6, start: '2026-11-30', due: '2026-12-08' }),
    T12,
    ticket({ id: 'T-15', level: 'task', title: say('sample.t15.title'), status: 'review', owner: 'server', parent: 'T-10', order: 1,
      start: '2026-11-29', due: '2026-12-04', summary: say('sample.t15.summary'),
      steps: steps(['sample.t15.step1', 'sample.t15.step2', 'sample.t15.step3', 'sample.t15.step4', 'sample.t15.step5'].map((key) => say(key)), 5, '2026-12-02'),
      checks: [
        { text: say('sample.t15.check1'), verified: true, images: [] },
        { text: say('sample.t15.check2'), verified: true, images: [] },
        { text: say('sample.t15.check3'), verified: true, images: [] },
      ] }),
    ticket({ id: 'T-13', level: 'task', title: say('sample.t13.title'), status: 'todo', owner: 'web', parent: 'T-10', order: 1,
      start: '2026-12-06', due: '2026-12-10', summary: say('sample.t13.summary'),
      steps: steps(['sample.t13.step1', 'sample.t13.step2', 'sample.t13.step3', 'sample.t13.step4'].map((key) => say(key)), 0) }),
    ticket({ id: 'T-11', level: 'task', title: say('sample.t11.title'), status: 'doing', owner: 'plan', parent: 'T-8', order: 1,
      start: '2026-12-02', due: '2026-12-08', summary: say('sample.t11.summary'),
      steps: steps(['sample.t11.step1', 'sample.t11.step2', 'sample.t11.step3', 'sample.t11.step4'].map((key) => say(key)), 3, '2026-12-02') }),
    ticket({ id: 'T-14', level: 'task', title: say('sample.t14.title'), status: 'todo', owner: 'legal', parent: 'T-8', order: 2,
      start: '2026-11-30', due: '2026-12-02', summary: say('sample.t14.summary'),
      steps: steps(['sample.t14.step1', 'sample.t14.step2', 'sample.t14.step3'].map((key) => say(key)), 0) }),
    ticket({ id: 'T-9', level: 'task', title: say('sample.t9.title'), status: 'done', owner: 'plan', parent: 'M-1', order: 1,
      start: '2026-11-28', due: '2026-11-30', doneAt: '2026-11-30T17:00:00+09:00', summary: say('sample.t9.summary'),
      steps: steps(['sample.t9.step1', 'sample.t9.step2', 'sample.t9.step3'].map((key) => say(key)), 3, '2026-11-30') }),
  ];
}

const comments = (say) => [
  { ticket: 'T-12', comment: { n: 1, by: 'plan', at: '2026-12-02T16:20:00+09:00', text: say('sample.c.t12n1'), intent: 'note', to: ['me'] } },
  { ticket: 'T-12', comment: { n: 4, by: 'plan', at: '2026-12-03T10:25:00+09:00', text: say('sample.c.t12n4'), intent: 'ask', to: ['me'] } },
  { ticket: 'T-14', comment: { n: 1, by: 'legal', at: '2026-12-02T10:20:00+09:00', text: say('sample.c.t14n1'), intent: 'ask', to: ['me'] } },
];

/**
 * 갓 만든 보드 폴더에 시연용 티켓 · 댓글 · 가리키기를 씀. 끝난 일은 사람이 승인(ask): T-15 가 확인 필요에서 승인을 기다리는 모습을 보이려고.
 * 참여자는 나 + 기획자 · 웹 개발자 · 서버 개발자 · 법무(README 의 시연이 '기획자에게 묻기'를 씀). 글과 이름은 그 보드의 언어로.
 * 설정의 sample: true 는 시연 보드라는 표시(보드 답에 실리고 명령 config 가 첫 줄로 알림).
 * @param {string} dir initBoard 가 방금 만든 보드 폴더(티켓이 없어야 함: 번호가 겹치면 덮어씀)
 * @returns {Promise<void>}
 */
export async function writeSample(dir) {
  const state = { dir, tickets: {}, comments: {}, events: [], known: new Map() };
  const config = await readConfig(dir);
  const lang = langOf(config);
  const say = (key) => t(key, {}, lang);
  const sample = { ...config, people: namedDefaults(lang).people, notices: { ...config.notices, approveDone: 'ask' }, sample: true };
  await commit(state, { config: sample, tickets: tickets(say), comments: comments(say) });
  // 규격 Ⅳ-5 의 예처럼: 나는 T-12 를, 서버 개발자는 T-15 를 봄. T-12 의 댓글은 3번까지 읽음
  await writeRun(dir, 'pointer', {
    me: { ticket: 'T-12', at: '2026-12-03T11:04:40+09:00', via: 'browser' },
    server: { ticket: 'T-15', at: '2026-12-03T10:58:00+09:00', via: 'cli' },
  });
  await writeRun(dir, 'read', { me: { 'T-12': 3 } });
}
