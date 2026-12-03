import { langOf, t } from '../i18n.js';
import { lineText } from './text.js';

// 상태 칸(규격 Ⅳ-1): 칸마다 종류 하나. 규칙은 칸 번호나 이름이 아니라 종류를 봄.
// 종류: todo 시작 전, doing 하는 중, review 사람 확인, done 끝남. 칸 차례 = 보드의 왼쪽부터. 종류의 이름은 언어 묶음의 열쇠(KIND_LABELS)
export const KINDS = ['todo', 'doing', 'review', 'done'];
export const KIND_LABELS = { todo: 'config.kind.todo', doing: 'config.kind.doing', review: 'config.kind.review', done: 'config.kind.done' };
// 기본 칸 넷(번호 = 종류). 이름의 정본은 언어 파일: 그 보드의 언어로(언어 칸이 없는 보드는 한국어). DEFAULT_STATUSES 는 한국어 이름
export const DEFAULT_NAMES = { todo: 'word.status.todo', doing: 'word.status.doing', review: 'word.status.review', done: 'word.status.done' };
export const defaultStatuses = (lang) => KINDS.map((kind) => ({ id: kind, name: t(DEFAULT_NAMES[kind], {}, lang), kind }));
export const DEFAULT_STATUSES = defaultStatuses('ko');
// 끝난 일의 확인 방식(notices.approveDone): ask 사람이 승인, notify 자동으로 끝내고 보고, off 자동으로 끝내기만
export const APPROVE_MODES = ['ask', 'notify', 'off'];

// 종류마다 칸 수 [최소, 최대]. 3 = 규칙이 서는 가장 작은 판, 7 = 단계 수 한도와 같은 수. 까닭의 글은 꼭 몇 개 · 몇 개 이상 · 몇 개에서 몇 개
const COUNTS = { todo: [1, 7], doing: [1, 7], review: [0, 1], done: [1, 1] };
const countKey = ([min, max]) => (min === max ? 'config.check.kindExactly' : max === 7 ? 'config.check.kindAtLeast' : 'config.check.kindBetween');

// 칸 설정 검사: 3~7개, 번호는 영어 소문자 한 낱말이고 겹치지 않음, 이름은 한 줄 글, 종류 이름과 같은 번호는 그 종류(명령의 종류 이름이 어느 보드에서나 통하게). 틀리면 까닭 한 줄.
// 까닭에 되돌려 보이는 받은 값은 한 줄로 펴서 20자까지(점검 줄 · 깨운 줄에 실림)
export function checkStatuses(statuses) {
  const list = Array.isArray(statuses) ? statuses : [];
  if (list.length < 3 || list.length > 7) return t('config.check.statusCount', { n: list.length });
  for (const status of list) {
    const { id, name, kind } = status ?? {};
    const shown = lineText(id, 20);
    if (typeof id !== 'string' || !/^[a-z][a-z0-9]*$/.test(id)) return t('config.check.statusId', { id: shown });
    if (typeof name !== 'string' || !name.trim() || name.includes('\n')) return t('config.check.statusName', { id: shown });
    if (!KINDS.includes(kind)) return t('config.check.statusKind', { id: shown, kinds: KINDS.join(', ') });
    if (KINDS.includes(id) && kind !== id) return t('config.check.statusKindId', { id: shown });
  }
  const ids = list.map((status) => status.id);
  const twice = ids.find((id, i) => ids.indexOf(id) !== i);
  if (twice) return t('config.check.statusTwice', { id: lineText(twice, 20) });
  for (const kind of KINDS) {
    const n = list.filter((status) => status.kind === kind).length;
    const [min, max] = COUNTS[kind];
    if (n < min || n > max) return t(countKey(COUNTS[kind]), { label: t(KIND_LABELS[kind]), kind, min, max, n });
  }
  return null;
}

// 설정에서 칸 찾기. statuses 가 없는 설정(그 칸이 생기기 전의 보드)은 그 보드 언어의 기본 칸 넷
const columns = (config) => config.statuses ?? defaultStatuses(langOf(config));
export const statusOf = (config, id) => columns(config).find((status) => status.id === id) ?? null;
export const kindOf = (config, id) => statusOf(config, id)?.kind ?? null;
export const firstOf = (config, kind) => columns(config).find((status) => status.kind === kind)?.id ?? null;
export const statusName = (config, id) => statusOf(config, id)?.name ?? id;
export const approveMode = (config) => config.notices?.approveDone ?? 'ask';

// 명령 · 초안의 상태: 칸 번호, 아니면 종류 이름(그 종류의 첫 칸). 없으면 null
export const findStatus = (config, name) => statusOf(config, name)?.id ?? (KINDS.includes(name) ? firstOf(config, name) : null);
