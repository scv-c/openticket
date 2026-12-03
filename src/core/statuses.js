import { t } from '../i18n.js';
import { lineText } from './text.js';

// 상태 칸(규격 Ⅳ-1): 칸마다 종류 하나. 규칙은 칸 번호나 이름이 아니라 종류를 봄.
// 종류: todo 시작 전, doing 하는 중, review 사람 확인, done 끝남. 칸 차례 = 보드의 왼쪽부터
export const KINDS = ['todo', 'doing', 'review', 'done'];
export const KIND_LABELS = { todo: '시작 전', doing: '하는 중', review: '사람 확인', done: '끝남' };
// 기본 칸 넷(번호 = 종류). 이름의 정본은 언어 파일이고, 새 보드는 아직 늘 한국어 이름으로 적음
const DEFAULT_NAMES = { todo: 'word.status.todo', doing: 'word.status.doing', review: 'word.status.review', done: 'word.status.done' };
export const DEFAULT_STATUSES = KINDS.map((kind) => ({ id: kind, name: t(DEFAULT_NAMES[kind], {}, 'ko'), kind }));
// 끝난 일의 확인 방식(notices.approveDone): ask 사람이 승인, notify 자동으로 끝내고 보고, off 자동으로 끝내기만
export const APPROVE_MODES = ['ask', 'notify', 'off'];

// 종류마다 칸 수 [최소, 최대]. 3 = 규칙이 서는 가장 작은 판, 7 = 단계 수 한도와 같은 수
const COUNTS = { todo: [1, 7], doing: [1, 7], review: [0, 1], done: [1, 1] };
const countText = ([min, max]) => (min === max ? `${min}개여야` : max === 7 ? `${min}개 이상이어야` : `${min}~${max}개여야`);

// 칸 설정 검사: 3~7개, 번호는 영어 소문자 한 낱말이고 겹치지 않음, 이름은 한 줄 글, 종류 이름과 같은 번호는 그 종류(명령의 종류 이름이 어느 보드에서나 통하게). 틀리면 까닭 한 줄.
// 까닭에 되돌려 보이는 받은 값은 한 줄로 펴서 20자까지(점검 줄 · 깨운 줄에 실림)
export function checkStatuses(statuses) {
  const list = Array.isArray(statuses) ? statuses : [];
  if (list.length < 3 || list.length > 7) return `상태 칸은 3~7개여야 함(지금 ${list.length}개)`;
  for (const status of list) {
    const { id, name, kind } = status ?? {};
    const shown = lineText(id, 20);
    if (typeof id !== 'string' || !/^[a-z][a-z0-9]*$/.test(id)) return `칸 번호는 영어 소문자 한 낱말: ${shown}`;
    if (typeof name !== 'string' || !name.trim() || name.includes('\n')) return `칸 ${shown}의 이름은 한 줄 글`;
    if (!KINDS.includes(kind)) return `칸 ${shown}의 종류는 ${KINDS.join(', ')} 가운데 하나`;
    if (KINDS.includes(id) && kind !== id) return `칸 번호 ${shown}은(는) 종류 이름이라 종류도 ${shown}이어야 함`;
  }
  const ids = list.map((status) => status.id);
  const twice = ids.find((id, i) => ids.indexOf(id) !== i);
  if (twice) return `칸 번호가 겹침: ${lineText(twice, 20)}`;
  for (const kind of KINDS) {
    const n = list.filter((status) => status.kind === kind).length;
    if (n < COUNTS[kind][0] || n > COUNTS[kind][1]) return `${KIND_LABELS[kind]}(${kind}) 칸은 ${countText(COUNTS[kind])} 함(지금 ${n}개)`;
  }
  return null;
}

// 설정에서 칸 찾기. statuses 가 없는 설정(그 칸이 생기기 전의 보드)은 기본 칸 넷
const columns = (config) => config.statuses ?? DEFAULT_STATUSES;
export const statusOf = (config, id) => columns(config).find((status) => status.id === id) ?? null;
export const kindOf = (config, id) => statusOf(config, id)?.kind ?? null;
export const firstOf = (config, kind) => columns(config).find((status) => status.kind === kind)?.id ?? null;
export const statusName = (config, id) => statusOf(config, id)?.name ?? id;
export const approveMode = (config) => config.notices?.approveDone ?? 'ask';

// 칸 이름 + 로 · 으로(받침이 있으면 으로, ㄹ 받침과 한글이 아닌 끝은 로): "확인 필요로", "끝남으로", "완료로"
export function toward(name) {
  const code = name.charCodeAt(name.length - 1) - 0xac00;
  const batchim = code >= 0 && code <= 11171 ? code % 28 : 0;
  return `${name}${batchim && batchim !== 8 ? '으로' : '로'}`;
}

// 명령 · 초안의 상태: 칸 번호, 아니면 종류 이름(그 종류의 첫 칸). 없으면 null
export const findStatus = (config, name) => statusOf(config, name)?.id ?? (KINDS.includes(name) ? firstOf(config, name) : null);
