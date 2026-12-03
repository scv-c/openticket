import { DEFAULT_CONFIG, commit, readConfig, writeRun } from '../store/board.js';

// 시연용 보드(init --sample)의 티켓과 날짜. T-12 는 규격 Ⅳ-3 의 예에서 그림만 뺌(정하실 것은 그대로)
const ticket = (fields) => ({
  status: 'todo', owner: null, parent: null, order: 1, start: null, due: null,
  createdAt: '2026-11-27T10:00:00+09:00', createdBy: 'me', doneAt: null, archivedAt: null,
  summary: null, summaryBy: null, summaryAt: null,
  overview: null, steps: [], progress: null, blocked: null, checks: [], decision: null, images: [],
  ...fields,
  ...(fields.summary && { summaryBy: fields.owner, summaryAt: '2026-12-02T18:00:00+09:00' }),
});

const steps = (texts, doneCount, doneAt) => texts.map((text, i) => (i < doneCount ? { text, done: true, doneAt } : { text, done: false }));

const T12 = {
  id: 'T-12', level: 'task', title: '로그인 화면 기획', status: 'doing', owner: 'plan', parent: 'T-10', order: 2,
  start: '2026-12-01', due: '2026-12-05', createdAt: '2026-12-01T09:30:00+09:00', createdBy: 'me', doneAt: null, archivedAt: null,
  summary: '첫 화면과 오류 안내까지 그림. 로그인 방식 결정을 기다리는 중', summaryBy: 'plan', summaryAt: '2026-12-03T10:40:00+09:00',
  overview: {
    what: '로그인할 때 보는 화면을 처음부터 끝까지 그림. 오류와 빈 화면 포함',
    why: 'T-13 구현에 들어가기 전에 흐름과 문구를 먼저 맞추려고',
    scope: '그림과 화면 문구까지. 실제 구현은 T-13에서',
  },
  steps: [
    { text: '로그인 첫 화면 그리기', done: true, doneAt: '2026-12-02' },
    { text: '오류 안내 화면 그리기', done: true, doneAt: '2026-12-03' },
    { text: '고른 로그인 방식대로 남은 화면 그리기', done: false, waitsForDecision: true },
    { text: '오류 문구와 빈 화면 문구 다듬기', done: false },
    { text: 'T-13 구현에 넘길 화면 정리', done: false },
  ],
  progress: '첫 화면과 오류 안내 두 장을 그림',
  blocked: '로그인 방식 결정을 기다림',
  // 시연 보드에는 그림 파일을 넣지 않아 그림 절은 비우고, 확인 항목의 그림 번호도 뺌
  checks: [
    { text: '360px 폭에서 첫 화면이 스크롤 없이 다 보임', verified: true, images: [] },
    { text: '메일이 늦게 올 때 다시 보내기를 몇 초 뒤에 띄울지', verified: false, images: [] },
  ],
  decision: {
    ask: '로그인 방식', note: '남은 화면 세 장과 T-13 구현이 이걸 기다려요', askedBy: 'plan', askedAt: '2026-12-03T09:55:00+09:00', picked: null,
    options: [
      { key: 'A', name: '이메일 링크', recommended: true, what: '메일로 온 링크를 누르면 들어옴. 비밀번호가 없음', risk: '메일이 늦거나 스팸함에 빠지면 못 들어옴' },
      { key: 'B', name: '비밀번호', what: '이메일과 비밀번호로 들어옴. 누구나 익숙함', risk: '비밀번호 찾기 화면까지 더 그려야 함' },
      { key: 'C', name: '소셜 로그인', what: '구글이나 깃허브 계정으로 바로 들어옴', risk: '설치하는 곳마다 앱 등록을 따로 해야 함' },
    ],
  },
  images: [],
};

const TICKETS = [
  ticket({ id: 'M-1', level: 'milestone', title: '1차 공개', status: 'doing', order: 3, start: '2026-11-28', due: '2026-12-12',
    overview: { what: '회원 기능과 결제 화면 문구를 갖춘 첫 판을 공개함' } }),
  ticket({ id: 'T-1', level: 'epic', title: '회원 기능', status: 'doing', parent: 'M-1', order: 4, start: '2026-11-29', due: '2026-12-10' }),
  ticket({ id: 'T-10', level: 'feature', title: '로그인 만들기', status: 'doing', parent: 'T-1', order: 5, start: '2026-11-29', due: '2026-12-10' }),
  ticket({ id: 'T-8', level: 'feature', title: '가입 고치기', status: 'doing', parent: 'T-1', order: 6, start: '2026-11-30', due: '2026-12-08' }),
  T12,
  ticket({ id: 'T-15', level: 'task', title: '서버 로그인 API', status: 'review', owner: 'server', parent: 'T-10', order: 1,
    start: '2026-11-29', due: '2026-12-04', summary: '토큰 발급과 갱신, 시험 통과',
    steps: steps(['로그인 요청 받기', '토큰 발급', '토큰 갱신', '잘못된 요청의 오류', '시험 쓰기'], 5, '2026-12-02'),
    checks: [
      { text: '토큰 발급과 갱신 시험 통과', verified: true, images: [] },
      { text: '잘못된 요청은 400 과 오류 코드로 답함', verified: true, images: [] },
      { text: '만료된 토큰으로 부르면 401 로 막힘', verified: true, images: [] },
    ] }),
  ticket({ id: 'T-13', level: 'task', title: '로그인 화면 구현', status: 'todo', owner: 'web', parent: 'T-10', order: 1,
    start: '2026-12-06', due: '2026-12-10', summary: 'T-12 기획이 끝나면 시작',
    steps: steps(['로그인 첫 화면 만들기', '오류 안내 화면 만들기', '남은 화면 만들기', '화면 시험'], 0) }),
  ticket({ id: 'T-11', level: 'task', title: '가입 흐름 정리', status: 'doing', owner: 'plan', parent: 'T-8', order: 1,
    start: '2026-12-02', due: '2026-12-08', summary: '약관 동의를 첫 단계로 옮길지 보는 중',
    steps: steps(['지금 가입 흐름 적기', '빠지는 곳 찾기', '새 흐름 그리기', '약관 동의 자리 정하기'], 3, '2026-12-02') }),
  ticket({ id: 'T-14', level: 'task', title: '약관 검토', status: 'todo', owner: 'legal', parent: 'T-8', order: 2,
    start: '2026-11-30', due: '2026-12-02', summary: '동의 문구 초안을 기다리는 중',
    steps: steps(['약관 초안 읽기', '동의 문구 검토', '고칠 곳 정리'], 0) }),
  ticket({ id: 'T-9', level: 'task', title: '결제 화면 문구', status: 'done', owner: 'plan', parent: 'M-1', order: 1,
    start: '2026-11-28', due: '2026-11-30', doneAt: '2026-11-30T17:00:00+09:00', summary: '결제 버튼과 실패 안내 문구 확정',
    steps: steps(['결제 버튼 문구', '실패 안내 문구', '문구 확정'], 3, '2026-11-30') }),
];

const COMMENTS = [
  { ticket: 'T-12', comment: { n: 1, by: 'plan', at: '2026-12-02T16:20:00+09:00', text: '나머지 세 장은 로그인 방식이 정해져야 그릴 수 있어요', intent: 'note', to: ['me'] } },
  { ticket: 'T-12', comment: { n: 4, by: 'plan', at: '2026-12-03T10:25:00+09:00', text: '오류 문구를 그림 3에 넣었어요. 말투만 봐 주세요', intent: 'ask', to: ['me'] } },
  { ticket: 'T-14', comment: { n: 1, by: 'legal', at: '2026-12-02T10:20:00+09:00', text: '동의 문구 초안은 언제 받을 수 있나요?', intent: 'ask', to: ['me'] } },
];

/**
 * 갓 만든 보드 폴더에 시연용 티켓 · 댓글 · 가리키기를 씀. 끝난 일은 사람이 승인(ask): T-15 가 확인 필요에서 승인을 기다리는 모습을 보이려고.
 * 참여자는 나 + 기획자 · 웹 개발자 · 서버 개발자 · 법무(README 의 시연이 '기획자에게 묻기'를 씀).
 * 설정의 sample: true 는 시연 보드라는 표시(보드 답에 실리고 명령 config 가 첫 줄로 알림).
 * @param {string} dir initBoard 가 방금 만든 보드 폴더(티켓이 없어야 함: 번호가 겹치면 덮어씀)
 * @returns {Promise<void>}
 */
export async function writeSample(dir) {
  const state = { dir, tickets: {}, comments: {}, events: [], known: new Map() };
  const config = await readConfig(dir);
  const sample = { ...config, people: DEFAULT_CONFIG.people, notices: { ...config.notices, approveDone: 'ask' }, sample: true };
  await commit(state, { config: sample, tickets: TICKETS, comments: COMMENTS });
  // 규격 Ⅳ-5 의 예처럼: 나는 T-12 를, 서버 개발자는 T-15 를 봄. T-12 의 댓글은 3번까지 읽음
  await writeRun(dir, 'pointer', {
    me: { ticket: 'T-12', at: '2026-12-03T11:04:40+09:00', via: 'browser' },
    server: { ticket: 'T-15', at: '2026-12-03T10:58:00+09:00', via: 'cli' },
  });
  await writeRun(dir, 'read', { me: { 'T-12': 3 } });
}
