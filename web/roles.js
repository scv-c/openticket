/* 역할 다루기(보드 설정 쪽 · 담당별의 대신 받기): 화면용 순수 함수(DOM 도 서버도 모름).
   번호 · 이름 미리 검사는 서버(src/core/people.js 의 changePeople)와 같은 규칙 · 같은 차례라 시험이 같은 표로 두 쪽을 봄.
   맡을 수 있는 역할 · 빼기에서 넘어갈 것도 서버의 셈을 따름. 이 일의 화면 글은 아래 TEXT 한곳에 */
import { activeRole, kindOf, isAwake, objectParticle, subjectParticle, topicParticle, towardParticle, andParticle } from './model.js';

/* 번호: 영어 소문자 2~16자, 못 쓰는 낱말 여덟(규격 Ⅰ의 5). 이름: 빈 글이 아닌 한 줄, 앞뒤 빈칸을 빼고 12자 안(글자 수는 코드 포인트) */
const ID_FORM = /^[a-z]{2,16}$/;
export const RESERVED_IDS = ['me', 'todo', 'doing', 'review', 'done', 'llm', 'api', 'all'];
export const NAME_MAX = 12;

/* 살아 있는(빼지 않은) AI 역할, 설정 차례 */
const aiRoles = people => people.filter(p => p.kind === 'ai' && !p.handover);
const byNumber = (a, b) => a.localeCompare(b, 'en', { numeric: true });

/**
 * 이름의 글자 수: 앞뒤 빈칸을 뺀 코드 포인트 수(서버와 같음).
 * @param {*} name
 * @returns {number}
 */
export const nameLength = name => [...String(name ?? '').trim()].length;

/**
 * 새 역할 번호 검사(더하기).
 * @param {*} id 적은 번호
 * @param {object[]} [people=[]] 보드 답의 참여자
 * @returns {'id_format'|'id_reserved'|'id_taken'|null} 서버의 까닭 이름. 빈 칸도 id_format(화면은 빈 칸이면 글 없이 단추만 막음)
 */
export function idProblem(id, people = []) {
  if (typeof id !== 'string' || !ID_FORM.test(id)) return 'id_format';
  if (RESERVED_IDS.includes(id)) return 'id_reserved';
  if (people.some(p => p.id === id && !p.handover)) return 'id_taken';
  return null;
}

/**
 * 이름 검사(더하기 · 이름 바꾸기).
 * @param {*} name 적은 이름
 * @returns {'name_format'|null} 빈 글, 여러 줄, 12자를 넘음
 */
export const nameProblem = name => (typeof name === 'string' && name.trim() !== '' && !name.includes('\n') && nameLength(name) <= NAME_MAX ? null : 'name_format');

/* 역할 정의(harness): 받을 때 앞뒤 빈칸과 맨 앞의 / 나 @ 하나를 뺀 이름. 영어 소문자 · 숫자를 '-' 로 이은 이름, 플러그인 스킬이면 '플러그인:이름'(':' 하나까지), 64자 안.
   하는 일(about): 앞뒤 빈칸을 뺀 한 줄 1~60자(코드 포인트). 조절 · 서식(안 보이는 · 방향을 바꾸는) 글자, 짝 없는 대리 · 사용자 정의 글자, 줄 · 문단 나눔,
   한글 채움 글자, 그 밖에 홀로 안 보이는 글자(결합 글자 이음표 U+034F, 크메르 U+17B4 · U+17B5, 점자 빈칸 U+2800, 모양 고르개 U+FE00~U+FE0E · U+E0100~U+E01EF)는 못 넣음.
   그림 글자에 붙는 모양 고르개 U+FE0F 는 받음. 소스에는 글자 번호로만 적음.
   둘 다 서버(src/core/people.js 의 harnessOf · aboutOf, 정규식 UNSAFE)와 같은 규칙. 칸이 비면(빈칸뿐이면) 없는 값(null): 더하기에서는 안 보내고, 고치기에서는 지움 */
const HARNESS_FORM = /^[a-z0-9]+(-[a-z0-9]+)*(:[a-z0-9]+(-[a-z0-9]+)*)?$/;
const UNSAFE = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Zl}\p{Zp}\u{034F}\u{115F}\u{1160}\u{17B4}\u{17B5}\u{2800}\u{3164}\u{FE00}-\u{FE0E}\u{FFA0}\u{E0100}-\u{E01EF}]/u;
export const HARNESS_MAX = 64;
export const ABOUT_MAX = 60;

/**
 * 칸에 적은 글: 빈칸뿐이면 없는 값.
 * @param {*} raw
 * @returns {string|null}
 */
export const fieldValue = raw => (typeof raw === 'string' && raw.trim() ? raw : null);

/**
 * 받을 역할 정의 이름: 앞뒤 빈칸과 맨 앞의 / 나 @ 하나를 뺌("/researcher-agent" → "researcher-agent"). 대문자는 고치지 않음(검사에서 거절).
 * @param {string|null} value
 * @returns {string|null} 없는 값이면 null
 */
export const harnessName = value => (typeof value === 'string' ? value.trim().replace(/^[/@]/, '') : null);

/**
 * 역할 정의 검사.
 * @param {string|null} value 칸의 값(fieldValue). null 이면 없는 값이라 맞음
 * @returns {'harness_format'|null}
 */
export function harnessProblem(value) {
  if (value == null) return null;
  const name = harnessName(value);
  return name !== null && name.length <= HARNESS_MAX && HARNESS_FORM.test(name) ? null : 'harness_format';
}

/**
 * 하는 일 검사.
 * @param {string|null} value 칸의 값(fieldValue). null 이면 없는 값이라 맞음
 * @returns {'about_format'|null}
 */
export function aboutProblem(value) {
  if (value == null) return null;
  const text = typeof value === 'string' ? value.trim() : '';
  return text !== '' && [...text].length <= ABOUT_MAX && !UNSAFE.test(text) ? null : 'about_format';
}

/**
 * 더하기 몸통의 첫 까닭(서버와 같은 차례: 번호 · 이름 · 역할 정의 · 하는 일).
 * @param {{id: *, name: *, harness?: string|null, about?: string|null, people?: object[]}} input
 * @returns {string|null}
 */
export const addProblem = ({ id, name, harness = null, about = null, people = [] }) => idProblem(id, people) ?? nameProblem(name) ?? harnessProblem(harness) ?? aboutProblem(about);

/**
 * 같은 번호의 뺀 역할: 더하면 되살아남(지난 댓글과 기록이 이어짐).
 * @returns {object|null} 그 참여자 줄
 */
export const revivedRole = (id, people = []) => people.find(p => p.id === id && p.kind === 'ai' && p.handover) ?? null;

/**
 * 이름 첫 글자가 같은 다른 AI 역할(동그라미 한 글자로는 둘이 안 갈라짐). 서버가 더한 답에 싣는 sameInitial 과 같은 셈.
 * @param {{role: string, people?: object[]}} p
 * @returns {string[]} 그 역할들의 번호(설정 차례)
 */
export function sameInitialOf({ role, people = [] }) {
  const initial = text => Array.from(String(text ?? ''))[0];
  const self = people.find(p => p.id === role);
  return self ? aiRoles(people).filter(p => p.id !== role && initial(p.name) === initial(self.name)).map(p => p.id) : [];
}

/**
 * 숙련도 층: 살아 있는 AI 역할이 하나면 1(AI 하나), 둘 이상이면 2(역할을 나눔, 어떻게 받나 · 빼기 · 더 알아보기가 보임).
 * @param {object[]} people
 * @returns {1|2}
 */
export const layerOf = (people = []) => (aiRoles(people).length > 1 ? 2 : 1);

/**
 * 어떻게 받나: 이 역할의 글을 대신 받을 수 있는 역할(서버의 맡기기 규칙). 빼지 않은 다른 AI 역할 가운데 자기도 맡겨지지 않은 것, 설정 차례.
 * 이 역할이 다른 역할을 대신 받고 있으면 맡길 수 없어 choices 는 빔.
 * @param {{role: string, people?: object[]}} p
 * @returns {{choices: string[], hosted: string[]}} hosted 는 이 역할이 대신 받고 있는 역할들
 */
export function hostChoices({ role, people = [] }) {
  const hosted = aiRoles(people).filter(p => p.host === role).map(p => p.id);
  const choices = hosted.length ? [] : aiRoles(people).filter(p => p.id !== role && !p.host).map(p => p.id);
  return { choices, hosted };
}

/**
 * 더한 뒤 '다음 걸음'의 대신 받기: 맡을 수 있는 역할 가운데 대화가 깨어 있는 첫 역할, 없으면 첫 역할(그 대화가 열리면 받음).
 * @param {{role: string, people?: object[], listeners?: object[]}} p
 * @returns {{host: string, awake: boolean}|null} 맡을 역할이 없으면 null
 */
export function suggestHost({ role, people = [], listeners = [] }) {
  const { choices } = hostChoices({ role, people });
  const awake = choices.find(id => listeners.some(listener => listener.as === id && isAwake(listener)));
  return choices.length ? { host: awake ?? choices[0], awake: Boolean(awake) } : null;
}

/**
 * 빼기를 막는 까닭(서버와 같은 차례): 마지막 AI 역할, 다른 역할을 대신 받고 있음.
 * @param {{role: string, people?: object[]}} p
 * @returns {'last_ai'|'hosting'|null}
 */
export function removeProblem({ role, people = [] }) {
  if (!aiRoles(people).some(p => p.id !== role)) return 'last_ai';
  if (aiRoles(people).some(p => p.host === role)) return 'hosting';
  return null;
}

/**
 * 빼기에서 넘어갈 것(확인 창의 글). 카드는 그 역할이 맡은 끝나지 않은 티켓(보드 답이라 보관한 것은 없음):
 * 서버가 담당을 옮기는 것에 더해, 앞서 이 역할로 넘겨진 뺀 역할의 티켓도(넘김을 따라 함께 감). 담당별 구역에 보이는 것과 같은 셈.
 * @param {object} p
 * @param {object} p.board 보드 답(people · tickets · statuses · listeners)
 * @param {string} p.role 뺄 역할
 * @param {object[]} [p.requests=[]] GET /api/requests?to=<역할>&state=waiting 의 답
 * @returns {{cards: string[], asks: number, listening: boolean, targets: string[]}}
 *   cards 는 번호 차례, asks 는 그 역할 앞의 열린 물음 수, listening 은 그 역할로 깨어 있는 대화가 있나, targets 는 넘겨받을 수 있는 역할(설정 차례, 맨 앞이 기본)
 */
export function handoverOf({ board, role, requests = [] }) {
  const people = board?.people ?? [];
  const cards = (board?.tickets ?? [])
    .filter(ticket => !ticket.archivedAt && ticket.owner && activeRole(people, ticket.owner) === role && kindOf(board, ticket.status) !== 'done')
    .map(ticket => ticket.id).sort(byNumber);
  const asks = requests.filter(request => request.kind === 'answer' && request.state === 'waiting' && request.to?.includes(role)).length;
  const listening = (board?.listeners ?? []).some(listener => listener.as === role && isAwake(listener));
  const targets = aiRoles(people).filter(p => p.id !== role).map(p => p.id);
  return { cards, asks, listening, targets };
}

/* ── 화면 글(보드 설정 쪽 · 다음 걸음 · 어떻게 받나 · 빼기 확인 창 · 오류). 이름을 끼우면 받침에 맞춰 조사를 고름 ── */

const list = names => names.join(', ');
const lastOf = names => names.at(-1) ?? '';
const SHOWN_CARDS = 6;  // 확인 창에 번호를 늘어놓는 카드 수(넘으면 …)

export const TEXT = {
  loading: '보드 설정을 읽는 중',
  title: '보드 설정',
  lead: '이 보드에서 일하는 역할을 정하고, 칸과 끝난 일의 확인 방식을 보는 곳이에요.',
  offline: '서버와 이어지지 않아 지금은 바꿀 수 없어요.',

  // 역할 구역: 층 1(AI 하나) · 층 2(둘 이상), 역할 줄, 단추
  roles: '역할',
  oneAi: ['지금은 AI 하나가 화면에서 하신 일을 다 받아요. 처음에는 이것으로 충분해요.', "일을 나눠 맡기고 싶으면 역할을 더해요. 예를 들면 '디자인', '개발'처럼요."],
  manyAi: '역할은 보드의 이름표예요. 일을 받으려면 그 역할로 듣는 대화가 있거나, 다른 역할의 대화가 대신 받아야 해요.',
  waiting: count => `쌓인 글 ${count}건`,
  rename: '이름 바꾸기',
  how: '어떻게 받나',
  remove: '빼기',
  add: '역할 더하기',
  save: '저장',
  cancel: '그만두기',
  more: '더 알아보기',
  moreLines: [
    ['AI 하나로', '지금 대화 하나가 다 받아요.'],
    ['역할을 더하고 지금 대화가 다 받기', '대화는 하나이고, 카드와 댓글의 받는 사람만 역할로 나뉘어요.'],
    ['역할마다 대화', '역할마다 Claude Code 대화를 하나씩 열어 둬요.'],
    ['명령이나 주소로 보내기', '대화 대신 config.local.json에 정해 둔 프로그램이 받아요. 서버를 허락해 띄웠을 때만 돼요.'],
  ],

  // 이름 바꾸기(줄 안에서)
  newName: '새 이름',
  nameCount: count => `${count}/${NAME_MAX}`,
  renamed: '이름을 바꿨어요. 지난 기록도 새 이름으로 보여요.',

  // 역할 정의 · 하는 일: 역할 줄 이름 아래 흐린 한 줄, [고치기](둘 다 없으면 두 칸 이름)를 누르면 칸 둘. 더하기 폼에도 같은 칸
  harnessLabel: '역할 정의',
  harnessPlaceholder: '예: researcher-agent',
  harnessHint: 'Claude Code의 에이전트나 스킬 이름이에요. 이 역할로 새로 듣는 대화가 그 정의를 읽고 일해요. /researcher-agent처럼 붙여 넣어도 이름만 남아요.',
  aboutLabel: '하는 일',
  aboutPlaceholder: '예: 화면 디자인과 문구',
  aboutHint: '역할을 알아보게 하는 한 줄이에요. 대화와 명령에 참고로 함께 가요.',
  harnessLine: name => `역할 정의 ${name}`,
  define: '고치기',
  defineEmpty: '역할 정의 · 하는 일',
  defined: '바꿨어요. 새로 듣는 대화부터 이 정의를 읽어요.',
  changed: '바꿨어요.',

  // 역할 더하기 폼
  addTitle: '역할 더하기',
  addButton: '더하기',
  idLabel: '번호',
  idPlaceholder: '예: design',
  idHint: '명령과 연결하는 한 줄에 쓰는 영어 낱말이에요. 소문자 2~16자, 한 번 정하면 못 바꿔요',
  nameLabel: '이름',
  namePlaceholder: '예: 디자인',
  nameHint: '화면에 보이는 이름이에요. 12자 안',
  sayToAi: "AI에게 '디자인 맡을 역할 더해 줘'처럼 말해도 돼요.",
  revive: name => `예전에 뺀 ${name}${objectParticle(name)} 되살려요. 지난 댓글과 기록이 이어져요`,

  // 더한 뒤 다음 걸음(대신 받기 먼저, 새 대화 다음)
  added: (name, id) => `${name}(${id})${objectParticle(name)} 더했어요.`,
  addedNote: '이름은 언제든 바꿀 수 있어요.',
  sameInitial: (initial, names) => `이름 첫 글자 '${initial}'${subjectParticle(initial)} ${list(names)}${andParticle(lastOf(names))} 같아 동그라미 표시로는 둘이 안 갈라져요.`,
  nextNeed: name => `${name}${subjectParticle(name)} 일을 받으려면 들을 대화가 있어야 해요. 둘 중 하나를 골라요.`,
  hostButton: hostName => `${hostName} 대화가 대신 받기`,
  hostLater: '· 그 대화가 열리면 받아요',
  hostEasy: '처음에는 이게 쉬워요. 대화는 하나 그대로예요',
  newTalkLabel: '새 대화로 듣게 하기:',
  newTalk: folder => `${folder}Claude Code를 열고 이 한 줄을 넣어요.`,

  // 어떻게 받나(줄 안에서)
  howAsk: name => `${name} 앞의 글을 어느 대화가 받을까요?`,
  howSelf: name => `${name} 대화가 받기(자기 대화)`,
  hostDone: (hostName, name) => `${hostName} 대화가 ${name} 앞의 글을 대신 받아요.`,
  selfDone: name => `${name}${topicParticle(name)} 자기 대화로 받아요.`,

  // 빼기 확인 창
  removeTitle: name => `${name}${objectParticle(name)} 뺄까요?`,
  removeWhat({ name, cards = [], asks = 0 }) {
    const ids = cards.length > SHOWN_CARDS ? `${cards.slice(0, SHOWN_CARDS).join(', ')} …` : cards.join(', ');
    const what = [
      cards.length && `${name}${subjectParticle(name)} 맡은 열린 카드 ${cards.length}장(${ids})`,
      asks && `${name} 앞 물음 ${asks}건`,
    ].filter(Boolean);
    if (!what.length) return '넘어갈 카드와 물음은 없어요. 지난 기록을 이을 역할을 하나 골라 주세요.';
    return `${what.join('과 ')}이 넘어가요. 넘겨받을 역할을 골라 주세요.`;
  },
  removeTo: '넘겨받을 역할',
  removeStops: name => `${name}${towardParticle(name)} 듣던 대화는 듣기를 멈춰요.`,
  removeKeeps: name => `지난 댓글과 기록에는 ${name}의 이름과 색이 남아요. 같은 번호로 다시 더하면 되살아나요.`,
  removed: (name, count, toName) => `${name}${objectParticle(name)} 뺐어요.${count ? ` 카드 ${count}장이 ${toName}에게 넘어갔어요.` : ''}`,

  // 칸과 끝난 일(보기만)
  columnsTitle: '칸과 끝난 일',
  statusesLabel: '상태 칸',
  approveLabel: '끝난 일의 확인',
  approveWords: { ask: '사람이 승인', notify: '자동으로 끝내고 보고', off: '자동으로 끝내기만' },
  columnsNote: "바꾸려면 AI에게 '검수 칸 더해 줘', '끝난 일은 내가 승인할게'처럼 말해요. 이 쪽에서 바꾸는 건 다음 판에서 돼요.",
};

/* 까닭 이름(서버의 details.reason · 미리 검사) → 화면 글. 서버의 글에는 명령 꼴이 섞여 화면에 그대로 보이지 않음.
   그사이 다른 곳에서 바뀐 경우(없는 · 뺀 역할, 맡을 · 넘겨받을 역할이 이제 안 됨)는 한 글로 */
const CHANGED = '그사이 역할이 바뀌었어요. 지금 목록을 보고 다시 해 주세요';
const PROBLEM = {
  id_format: () => "영어 소문자 2~16자로 적어 주세요. 숫자와 빈칸, '-'는 못 써요",
  id_reserved: ({ id }) => `'${id}'는 Open ticket이 쓰는 낱말이라 못 써요`,
  id_taken: ({ id }) => `이미 있는 번호예요: ${id}`,
  name_format: ({ count = 0 }) => (count > NAME_MAX ? `12자 안으로 적어 주세요(지금 ${count}자)` : '12자 안으로 적어 주세요'),
  // 역할 정의: 꼴은 맞는데 길기만 하면 글자 수, 그 밖은 이름 꼴. 하는 일: 길면 글자 수, 아니면 못 넣는 글자
  harness_format: ({ harness }) => {
    const name = harnessName(harness) ?? '';
    return name.length > HARNESS_MAX && HARNESS_FORM.test(name) ? `${HARNESS_MAX}자 안으로 적어 주세요(지금 ${name.length}자)`
      : "이름만 적어 주세요. 영어 소문자, 숫자, '-'만 쓰고 경로와 점은 못 써요";
  },
  about_format: ({ about }) => {
    const count = [...String(about ?? '').trim()].length;
    return count > ABOUT_MAX ? `${ABOUT_MAX}자 안으로 적어 주세요(지금 ${count}자)` : '안 보이는 글자는 빼고 적어 주세요';
  },
  hosting: ({ name, hosted = [], action }) => (action === 'remove'
    ? `${name}${subjectParticle(name)} 대신 받던 ${list(hosted)}부터 다른 대화로 옮겨 주세요`
    : `${name}${topicParticle(name)} ${list(hosted)}${objectParticle(lastOf(hosted))} 대신 받고 있어 맡길 수 없어요`),
  last_ai: () => '마지막 AI 역할이라 뺄 수 없어요',
  handover_missing: () => '넘겨받을 역할을 골라 주세요',
  people_invalid: () => 'config.json의 참여자 칸이 틀려 지금은 바꿀 수 없어요',
  id_unknown: () => CHANGED,
  id_removed: () => CHANGED,
  host_invalid: () => CHANGED,
  handover_invalid: () => CHANGED,
};

/**
 * 까닭 이름의 화면 글.
 * @param {string} reason 까닭 이름(규격 Ⅴ-1 의 details.reason)
 * @param {object} [values={}] 끼울 값: id(번호), name(역할 이름), count(이름 글자 수), hosted(대신 받는 역할 이름들), action('host' · 'remove'),
 *   harness · about(칸에 적은 역할 정의 · 하는 일)
 * @returns {string} 모르는 까닭이면 ''
 */
export const problemText = (reason, values = {}) => PROBLEM[reason]?.(values) ?? '';

/**
 * 서버가 거절한 것을 화면 글로: 까닭 이름이 있으면 그 글, 서버에 닿지 않으면 끊김 글, 그 밖(까닭 이름이 없는 오류)은 서버의 글.
 * @param {{code?: string, details?: {reason?: string}, message?: string}} error api.js 가 던진 오류
 * @param {object} [values={}] problemText 와 같음
 * @returns {string}
 */
export function refusalText(error, values = {}) {
  if (error?.code === 'offline') return TEXT.offline;
  return problemText(error?.details?.reason, values) || error?.message || String(error);
}
