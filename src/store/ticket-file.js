import { OtError } from '../core/errors.js';
import { isCount, isDay, isStamp, isTicketId, isWord } from '../core/forms.js';
import { t } from '../i18n.js';

// 티켓 파일 문법(규격 Ⅳ-3): `---` 사이의 머리 칸 + `## <칸>` 절. 모르는 머리 칸은 티켓의 칸으로,
// 모르는 절은 UNKNOWN 에 글 그대로 두었다가 다시 씀(JSON 에는 안 나감)
const HEAD = ['id', 'level', 'title', 'status', 'owner', 'parent', 'order', 'start', 'due', 'sprint', 'createdAt', 'createdBy',
  'doneAt', 'archivedAt', 'summary', 'summaryBy', 'summaryAt'];
// 값의 꼴(규격 Ⅳ-3): 머리 칸과 꼬리 칸마다 [맞는지, 틀렸을 때의 글(언어 묶음의 열쇠, 칸 이름이 {key})]. null 이거나 없는 칸은 보지 않음(빠진 칸은 점검이 짚음)
const isText = (value) => typeof value === 'string';
const isLine = (value) => isText(value) && value.trim() !== '' && !value.includes('\n');
const DAY = [isDay, 'err.form.day'];
const STAMP = [isStamp, 'err.form.stamp'];
const WORD = [isWord, 'err.form.word'];
const TEXT = [isText, 'err.form.text'];
const COUNT = [isCount, 'err.form.count'];
const BOOLEAN = [(v) => typeof v === 'boolean', 'err.form.boolean'];
const FORMS = {
  id: [isTicketId, 'err.form.ticketId'], level: WORD, title: [isLine, 'err.form.line'], status: WORD, owner: WORD,
  parent: [isTicketId, 'err.form.ticketId'], order: [Number.isFinite, 'err.form.number'], start: DAY, due: DAY, sprint: WORD,
  createdAt: STAMP, createdBy: WORD, doneAt: STAMP, archivedAt: STAMP, summary: TEXT, summaryBy: WORD, summaryAt: STAMP,
};
const STEP = { doneAt: DAY, waitsForDecision: BOOLEAN };
const CHECK = { images: [(v) => Array.isArray(v) && v.every(isCount), 'err.form.images'] };
const DECISION = { note: TEXT, askedBy: WORD, askedAt: STAMP, picked: [(v) => isText(v) && /^\w$/.test(v), 'err.form.choice'], pickedBy: WORD, pickedAt: STAMP };
const OPTION = { recommended: BOOLEAN, what: TEXT, risk: TEXT };
const IMAGE = { n: COUNT, by: WORD, at: STAMP };
const COMMENT = {
  intent: [(v) => v === 'ask' || v === 'note', 'err.form.intent'], to: [(v) => Array.isArray(v) && v.every(isWord), 'err.form.people'],
  replyTo: COUNT, writtenBy: WORD,
};
// 그림 주소: /images/<티켓 번호>/<n>.<확장자>(옛 그림의 png · jpg · gif 도)
const IMAGE_URL = /^\/images\/[MT]-\d+\/\d+\.(webp|png|jpe?g|gif)$/i;

// 값 묶음의 꼴 검사. 틀린 첫 칸을 'key 는 …' 한 줄로, 다 맞으면 null
function formProblem(values, forms) {
  for (const [key, [fits, want]] of Object.entries(forms)) {
    if (values[key] != null && !fits(values[key])) return t(want, { key });
  }
  return null;
}
const SECTIONS = ['overview', 'steps', 'progress', 'blocked', 'checks', 'decision', 'images'];
const blank = () => ({ overview: null, steps: [], progress: null, blocked: null, checks: [], decision: null, images: [] });
export const UNKNOWN = Symbol('unknown sections');

// 머리 값: JSON 으로 읽히면 JSON, 아니면 글 그대로. 쓸 때는 JSON 으로 잘못 읽힐 글을 따옴표로 감쌈
function readValue(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function writeValue(value) {
  if (typeof value !== 'string') return JSON.stringify(value);
  const misread = value !== value.trim() || value.includes('\n') || readValue(value) !== value;
  return misread ? JSON.stringify(value) : value;
}

// 목록 한 줄: `- <글> <꼬리>`. 꼬리는 줄 끝의 JSON 객체 하나(없어도 됨).
// 꼬리가 될 수 있는 것은 끝의 } 와 짝인 { 부터뿐이라, 뒤에서 한 번 훑어 그 자리를 찾고 JSON 으로 한 번만 읽어 봄(글 길이에 비례)
function readItem(line) {
  const body = line.slice(2);
  const at = tailStart(body);
  const tail = at > 0 && body[at - 1] === ' ' ? readValue(body.slice(at)) : null;
  return tail && typeof tail === 'object' && !Array.isArray(tail) ? { text: body.slice(0, at - 1), tail } : { text: body, tail: {} };
}

// 끝의 }(뒤의 JSON 빈칸은 건너뜀)와 짝인 { 의 자리, 없으면 -1. 따옴표 안의 괄호는 안 셈(앞에 역슬래시가 홀수 개면 글자인 따옴표)
function tailStart(text) {
  let end = text.length;
  while (end > 0 && ' \t\r\n'.includes(text[end - 1])) end--;
  if (text[end - 1] !== '}') return -1;
  let depth = 0;
  let quoted = false;
  for (let i = end - 1; i >= 0; i--) {
    if (text[i] === '"') {
      let slashes = 0;
      while (text[i - 1 - slashes] === '\\') slashes++;
      if (slashes % 2 === 0) quoted = !quoted;
    } else if (!quoted && text[i] === '}') depth++;
    else if (!quoted && text[i] === '{' && --depth === 0) return i;
  }
  return -1;
}

// 그림 줄의 글 `![이름](../images/…)` → [이름, 주소]: 이름은 가장 뒤의 ](../images/ 앞까지, 주소는 끝의 ) 앞까지(/images/ 뒤 한 글자 이상).
// 줄바꿈 글자(\r 등)가 든 줄은 모양이 틀린 줄. 맞지 않으면 null
function imageParts(text) {
  if (!text.startsWith('![') || !text.endsWith(')') || /[\r\n\p{Zl}\p{Zp}]/u.test(text)) return null;
  let at = text.lastIndexOf('](../images/');
  if (at === text.length - 13) at = text.lastIndexOf('](../images/', at - 1);
  return at >= 2 ? [text.slice(2, at), text.slice(at + 4, -1)] : null;
}

function writeItem(text, tail) {
  const needsTail = Object.keys(tail).length || readItem(`- ${text}`).text !== text;
  return `- ${text}${needsTail ? ` ${JSON.stringify(tail)}` : ''}`;
}

const omit = (object, keys) => Object.fromEntries(Object.entries(object).filter(([key]) => !keys.includes(key)));

// 절마다 줄 모양: 읽기(lines, broken) → 값, 쓰기(값) → 줄들.
// 꼬리는 줄 앞부분에서 읽은 칸(글, 끝남 · 확인 표시, 선택지의 key · name, 그림의 이름 · 주소)을 덮지 못함
const READ = {
  overview: (items, broken) => Object.fromEntries(items.map(({ line, i }) => {
    const match = line.match(/^- (\w+): ?(.*)$/) ?? broken(i, t('err.file.overview'));
    return [match[1], match[2]];
  })),
  // 작업 순서의 꼬리는 doneAt · waitsForDecision 만 받음(규격 Ⅳ-2 의 steps)
  steps: (items, broken) => items.map(({ line, i }) => {
    const box = line.match(/^- \[([ xX])\] /) ?? broken(i, t('err.file.step'));
    const { text, tail } = readItem(`- ${line.slice(box[0].length)}`);
    const { doneAt, waitsForDecision } = tail;
    const problem = formProblem({ doneAt, waitsForDecision }, STEP);
    if (problem) broken(i, problem);
    return { text, done: box[1] !== ' ', ...(doneAt != null && { doneAt }), ...(waitsForDecision != null && { waitsForDecision }) };
  }),
  checks: (items, broken) => items.map(({ line, i }) => {
    const box = line.match(/^- \[([ xX])\] /) ?? broken(i, t('err.file.check'));
    const { text, tail } = readItem(`- ${line.slice(box[0].length)}`);
    const more = omit(tail, ['text', 'verified']);
    const problem = formProblem(more, CHECK);
    if (problem) broken(i, problem);
    return { text, verified: box[1] !== ' ', images: [], ...more };
  }),
  decision: (items, broken) => {
    const [first, ...rest] = items.map(({ line, i }) => (line.startsWith('- ') ? { ...readItem(line), i } : broken(i, t('err.file.item'))));
    const options = rest.map(({ text, tail, i }) => {
      const match = text.match(/^\((\w)\) (.*)$/) ?? broken(i, t('err.file.option'));
      const more = omit(tail, ['key', 'name']);
      const problem = formProblem(more, OPTION);
      if (problem) broken(i, problem);
      return { key: match[1], name: match[2], recommended: false, ...more };
    });
    if (!first) return null;
    const more = omit(first.tail, ['ask', 'options']);
    const problem = formProblem(more, DECISION);
    if (problem) broken(first.i, problem);
    return { ask: first.text, ...more, options };
  },
  images: (items, broken) => items.map(({ line, i }) => {
    const { text, tail } = readItem(line);
    const [name, url] = imageParts(text) ?? broken(i, t('err.file.image'));
    if (!IMAGE_URL.test(url)) broken(i, t('err.file.imageUrl'));
    const problem = isCount(tail.n) ? formProblem(tail, IMAGE) : t('err.file.imageN');
    if (problem) broken(i, problem);
    return { ...tail, name, url };
  }),
};

const WRITE = {
  overview: (value) => Object.entries(value).map(([key, text]) => `- ${key}: ${text}`),
  steps: (value) => value.map((s) => `- [${s.done ? 'x' : ' '}] ${writeItem(s.text, omit(s, ['text', 'done'])).slice(2)}`),
  checks: (value) => value.map((c) => {
    const tail = omit(c, ['text', 'verified', ...(c.images?.length ? [] : ['images'])]);
    return `- [${c.verified ? 'x' : ' '}] ${writeItem(c.text, tail).slice(2)}`;
  }),
  decision: (value) => [
    writeItem(value.ask, omit(value, ['ask', 'options'])),
    ...(value.options ?? []).map((o) => writeItem(`(${o.key}) ${o.name}`, omit(o, ['key', 'name', ...(o.recommended ? [] : ['recommended'])]))),
  ],
  images: (value) => value.map((image) => writeItem(`![${image.name}](..${image.url})`, omit(image, ['name', 'url']))),
};

// 글 절(progress, blocked)의 줄이 절 머리처럼 보이면 앞에 빈칸 하나
const escapeText = (text) => text.split('\n').map((line) => (/^ ?## \S+$/.test(line) ? ` ${line}` : line));
const unescapeText = (lines) => lines.map((line) => (/^ ## \S+$/.test(line) ? line.slice(1) : line)).join('\n').trim() || null;

/**
 * 티켓 파일 → 티켓.
 * @param {string} text 파일 글(줄 끝 \r\n 도 받음)
 * @param {string} path 오류 글에 쓸 보드 폴더 안 경로(예: 'tickets/T-12.md')
 * @returns {object} 머리 칸 + 절 칸(빠진 절은 빈 값). 모르는 절은 [UNKNOWN] 에 글 그대로.
 *   모양이 틀리면 broken_file(details.path, details.line)을 던짐
 */
export function parseTicket(text, path) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const broken = (i, why) => {
    throw new OtError('broken_file', t('err.file.line', { path, line: i + 1, why }), { path, line: i + 1 });
  };
  if (lines[0] !== '---') broken(0, t('err.file.top'));
  const end = lines.indexOf('---', 1);
  if (end < 0) broken(0, t('err.file.headEnd'));

  const ticket = {};
  for (let i = 1; i < end; i++) {
    if (!lines[i].trim()) continue;
    const match = lines[i].match(/^(\w+):(.*)$/) ?? broken(i, t('err.file.headLine'));
    // 모든 객체가 물려받는 이름(constructor, toString, __proto__ …)은 칸 이름으로 못 씀(그 줄이 깨진 줄)
    if (match[1] in Object.prototype) broken(i, t('err.file.inherited', { name: match[1] }));
    ticket[match[1]] = readValue(match[2].trim());
    const problem = FORMS[match[1]] && formProblem({ [match[1]]: ticket[match[1]] }, { [match[1]]: FORMS[match[1]] });
    if (problem) broken(i, problem);
  }
  Object.assign(ticket, blank());

  // 몸: `## <이름>` 절로 나눔. 첫 절 앞의 글은 이름 없는 모르는 절
  const sections = [{ name: null, items: [] }];
  for (let i = end + 1; i < lines.length; i++) {
    const header = lines[i].match(/^## (\S+)$/);
    if (header) sections.push({ name: header[1], items: [] });
    else sections.at(-1).items.push({ line: lines[i], i });
  }
  const unknown = [];
  for (const { name, items } of sections) {
    if (!SECTIONS.includes(name)) {
      const raw = items.map((item) => item.line);
      if (name !== null || raw.some((line) => line.trim())) unknown.push({ name, lines: raw });
    } else if (READ[name]) {
      ticket[name] = READ[name](items.filter((item) => item.line.trim()), broken);
    } else {
      ticket[name] = unescapeText(items.map((item) => item.line));
    }
  }
  ticket[UNKNOWN] = unknown;
  return ticket;
}

/**
 * 티켓 → 티켓 파일 글. 이 함수가 쓴 파일은 읽어 다시 써도 같음(모르는 머리 칸 · 절도 남김).
 * @param {object} ticket parseTicket 의 답이나 core 가 만든 티켓. null 인 머리 칸과 빈 절은 안 씀
 * @returns {string} 끝에 줄바꿈 하나
 */
export function formatTicket(ticket) {
  const extraHead = Object.keys(ticket).filter((key) => !HEAD.includes(key) && !SECTIONS.includes(key));
  const head = [...HEAD, ...extraHead].filter((key) => ticket[key] != null).map((key) => `${key}: ${writeValue(ticket[key])}`);
  const body = SECTIONS.flatMap((name) => {
    const value = ticket[name];
    if (value == null || (Array.isArray(value) && !value.length)) return [];
    return [`## ${name}`, ...(WRITE[name] ? WRITE[name](value) : escapeText(value))];
  });
  const unknown = ticket[UNKNOWN] ?? [];
  const before = unknown.filter((s) => s.name === null).flatMap((s) => s.lines);
  const after = unknown.filter((s) => s.name !== null).flatMap((s) => [`## ${s.name}`, ...s.lines]);
  const text = ['---', ...head, '---', ...before, ...body, ...after].join('\n');
  // 끝의 빈 줄은 떼고 줄바꿈 하나로(끝에서 한 번 훑음)
  let end = text.length;
  while (end > 0 && text[end - 1] === '\n') end--;
  return `${text.slice(0, end)}\n`;
}

/**
 * 댓글 파일(규격 Ⅳ-3) → 댓글 목록. 한 건 = `### <n> <by> <at> <꼬리>` 줄 + 다음 `###` 까지의 글. 글 안의 `###` 줄은 앞에 빈칸 하나.
 * @param {string} text 파일 글
 * @param {string} path 오류 글에 쓸 보드 폴더 안 경로
 * @returns {object[]} 파일 차례. 꼬리가 없는 댓글은 intent 'note', to []. 모양이 틀리면 broken_file 을 던짐
 */
export function parseComments(text, path) {
  const comments = [];
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  lines.forEach((line, i) => {
    const match = line.match(/^### (\d+) (\S+) (\S+)(?: (\{.*\}))?\s*$/);
    if (match) {
      const broken = (why) => {
        throw new OtError('broken_file', t('err.file.line', { path, line: i + 1, why }), { path, line: i + 1 });
      };
      const tail = readValue(match[4] ?? '{}');
      if (!tail || typeof tail !== 'object' || Array.isArray(tail)) broken(t('err.file.tail'));
      // 꼬리는 머리의 n · by · at 과 글을 덮지 못함
      const more = omit(tail, ['n', 'by', 'at', 'text']);
      const problem = formProblem({ n: Number(match[1]), by: match[2], at: match[3] }, { n: COUNT, by: WORD, at: STAMP })
        ?? formProblem(more, COMMENT);
      if (problem) broken(problem);
      // 번호는 앞 댓글보다 커야 함(같은 번호 · 줄어드는 번호가 든 파일은 깨진 파일: 번호로 찾는 답글 · 읽음 · 들어온 길이 다른 댓글을 가리키지 않게)
      if (comments.length && Number(match[1]) <= comments.at(-1).n) broken(t('err.file.commentOrder', { n: Number(match[1]), before: comments.at(-1).n }));
      comments.push({ n: Number(match[1]), by: match[2], at: match[3], text: [], intent: 'note', to: [], ...more });
    } else if (comments.length) {
      comments.at(-1).text.push(line.startsWith(' ###') ? line.slice(1) : line);
    } else if (line.trim()) {
      throw new OtError('broken_file', t('err.file.commentHead', { path, line: i + 1 }), { path, line: i + 1 });
    }
  });
  for (const comment of comments) comment.text = comment.text.join('\n').trimEnd();
  return comments;
}

/**
 * 댓글 한 건 → 댓글 파일에 덧붙일 글. n · by · at 말고 모든 칸은 꼬리 JSON 으로.
 * @returns {string} 끝에 줄바꿈 하나
 */
export function formatComment(comment) {
  const { n, by, at, text, ...tail } = comment;
  const body = text.split('\n').map((line) => (line.startsWith('###') ? ` ${line}` : line)).join('\n');
  return `### ${n} ${by} ${at} ${JSON.stringify(tail)}\n${body}\n`;
}
