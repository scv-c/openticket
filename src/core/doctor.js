import { matchLang, t } from '../i18n.js';
import { OtError, fail } from './errors.js';
import { checkDate } from './dates.js';
import { imageType, sizeText } from './images.js';
import { lineText, oneLine } from './text.js';
import { checkSprint } from './sprints.js';
import { statusOf } from './statuses.js';
import { bad, checkConfig, checkParent, isPerson } from './tickets.js';

/**
 * 보드 점검(openticket doctor, 서버의 자동 점검): 고치지 않고 문제만 셈.
 * code 는 오류 코드(규격 Ⅴ-5)와 같은 낱말: 파일 모양 broken_file, 칸 값 · 설정 · 상위 고리 invalid_field,
 * 단계 차례 level_not_allowed · leaf_level, 날짜 invalid_dates, 없는 파일 not_found, WebP 아닌 그림 unsupported_type, 한도 넘음 too_large.
 * @param {object} state 보드 한 판
 * @param {{path: string, size: number, head?: Buffer}[]} files 보드 폴더의 내용 파일(store/board.js 의 scanFiles): 티켓 · 댓글 파일은 크기만,
 *   images/ 아래 파일은 첫머리 12바이트까지. path 는 보드 폴더에서 본 '/' 경로
 * @returns {{code: string, path: string, ticket: string|null, message: string}[]} 파일 차례(같은 문제면 늘 같은 목록)
 */
export function checkBoard(state, files) {
  const problems = [];
  const add = (code, path, ticket, message) => problems.push({ code, path, ticket, message });

  // 설정: 틀려 기본값으로 읽은 칸(store 의 readConfigFile)과 지금 판의 설정 검사. 기록: 깨진 줄(전달과 셈에서 뺀 줄)
  for (const odd of state.configProblems ?? []) add('invalid_field', 'config.json', null, t('config.fieldDefault', odd));
  const configProblem = checkConfig(state.config);
  if (configProblem) add('invalid_field', 'config.json', null, configProblem);
  for (const { line, why } of state.brokenEvents ?? []) add('broken_file', 'events.jsonl', null, t('doctor.eventLine', { line, why }));
  // 목록 밖의 언어(남이 건넨 보드, 더 새 도구가 적은 값): 보드는 영어로 보이고 값은 그대로. 설정 검사에는 안 넣음(서버가 그대로 뜨게)
  const { lang } = state.config;
  if (lang != null && !matchLang(lang)) add('invalid_field', 'config.json', null, t('doctor.langUnknown', { lang: lineText(lang, 20) }));
  // 깨진 파일의 글이 그 경로로 시작하면 떼어 냄(자리에 이미 실려 경로가 두 번 찍히지 않게)
  for (const [id, broken] of Object.entries(state.broken)) {
    const message = broken.message?.startsWith(`${broken.path} `) ? broken.message.slice(broken.path.length + 1) : broken.message;
    add('broken_file', broken.path, id, message ?? t('doctor.brokenLine', { line: broken.line }));
  }

  // 티켓: 칸 값, 상위 연결과 단계 차례, 날짜(시작 ≤ 마감, 상위 기간 안), 상위 고리, 그림 파일
  const levels = state.config.levels.map((level) => level.id);
  const paths = new Set(files.map((file) => file.path));
  const referenced = new Map();
  for (const ticket of Object.values(state.tickets)) {
    const path = `tickets/${ticket.id}.md`;
    const rule = (check) => {
      try {
        check();
      } catch (error) {
        if (!(error instanceof OtError)) throw error;
        add(error.code, path, ticket.id, error.message);
      }
    };
    // 까닭에 되돌려 보이는 티켓 파일의 값은 한 줄로 펴서 20자까지(점검 줄 · 깨운 줄에 실림)
    const shown = (value) => lineText(value ?? '?', 20);
    rule(() => levels.includes(ticket.level) || bad('level', t('err.level.missing', { level: shown(ticket.level) })));
    rule(() => statusOf(state.config, ticket.status) || bad('status', t('err.status.missing', { status: shown(ticket.status) })));
    rule(() => ticket.owner == null || isPerson(state, ticket.owner) || bad('owner', t('err.person.missing', { id: shown(ticket.owner) })));
    rule(() => (checkDate('start', ticket.start ?? null), checkDate('due', ticket.due ?? null)));
    rule(() => !(ticket.start && ticket.due && ticket.start > ticket.due) || fail('invalid_dates', t('err.dates.order', { start: shown(ticket.start), due: shown(ticket.due) })));
    rule(() => checkParent(state, ticket.level, ticket.parent ?? null));
    // 스프린트: task 만, 지금 설정에 있는 것만(손으로 고쳐 빠진 스프린트를 가리키는 카드도)
    rule(() => checkSprint(state, ticket.level, ticket.sprint));
    const parent = state.tickets[ticket.parent];
    if (parent && ((ticket.start && parent.start && ticket.start < parent.start) || (ticket.due && parent.due && ticket.due > parent.due))) {
      add('invalid_dates', path, ticket.id, t('doctor.outsideParent', {
        parent: parent.id, start: shown(parent.start), due: shown(parent.due), ownStart: shown(ticket.start), ownDue: shown(ticket.due),
      }));
    }
    // 상위 고리: 따라 올라가다 자기에게 돌아오면(고리 안의 티켓만 알림, 그 아래 티켓은 조용히)
    for (let p = parent, seen = new Set(); p && !seen.has(p.id); p = state.tickets[p.parent]) {
      if (p.id === ticket.id) {
        add('invalid_field', path, ticket.id, t('doctor.parentLoop'));
        break;
      }
      seen.add(p.id);
    }
    for (const image of ticket.images ?? []) {
      const file = image.url.slice(1);
      referenced.set(file, ticket.id);
      if (!paths.has(file)) add('not_found', file, ticket.id, t('doctor.imageMissing', { n: shown(image.n) }));
    }
  }

  // 파일: 그림은 모두 WebP(바이트도, 이름도), 내용 하나는 한도 안
  const max = state.config.content.maxBytes;
  for (const file of files) {
    const ticket = file.path.match(/^(?:tickets|images)\/([MT]-\d+)/)?.[1] ?? null;
    if (file.link) {
      add('broken_file', file.path, ticket, t('doctor.link'));
      continue;
    }
    const type = file.head && imageType(file.head);
    if (file.head && (type !== 'webp' || !file.path.endsWith('.webp'))) {
      const old = referenced.has(file.path) && !file.path.endsWith('.webp');
      const fix = old && type === 'png' ? t('doctor.fix.convert') : referenced.has(file.path) ? t('doctor.fix.reattach') : t('doctor.fix.unused');
      add('unsupported_type', file.path, ticket, t('doctor.notWebp', { type: type ?? t('doctor.notImage'), fix }));
    }
    if (Number.isInteger(max) && file.size > max) add('too_large', file.path, ticket, t('doctor.tooLarge', { size: sizeText(file.size), max: sizeText(max) }));
  }
  // 파일 차례로(파일 훑기는 끝나는 차례가 매번 달라서. 같은 문제면 같은 목록이어야 자동 점검이 다시 알리지 않음)
  return problems.sort((a, b) => a.path.localeCompare(b.path, 'en') || a.code.localeCompare(b.code, 'en') || a.message.localeCompare(b.message, 'en'));
}

// 문제 한 줄(명령 출력, 기다리는 세션의 줄). 자리와 글은 한 줄로(파일 이름 · 설정 값이 섞여 있음)
export const problemLine = (p) => `${oneLine(p.path)}: ${oneLine(p.message)} [${oneLine(p.code)}]`;
