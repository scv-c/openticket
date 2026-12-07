import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fileEventsOf, talkOf, waitingOf } from '../core/events.js';
import { isSessionId } from '../core/forms.js';
import { heldLine, hostOf, personOf, roleNotes, rolesHeardBy } from '../core/people.js';
import { fromFileRequest, listRequests, myTurn, unseenReports } from '../core/requests.js';
import { firstOf, kindOf, statusName } from '../core/statuses.js';
import { checkConfig } from '../core/tickets.js';
import { idText, lineText, nameText, printText } from '../core/text.js';
import { localStamp } from '../core/time.js';
import { langOf, setLang, t } from '../i18n.js';
import { findBoard, givenBoard, readBoard } from '../store/board.js';

// 훅 글(Claude Code 의 UserPromptSubmit): 사람이 말할 때마다 표준 출력이 그 차례의 대화에 붙음.
// 보드의 규칙 한 줄과 지금 상태 한 줄. 말할 때마다 붙으므로 400자 안, 서버에 묻지 않고 파일에서 읽음(서버가 없으면 쓰기 잠금을 쥐고, readBoard).
// 이 세션이 듣는 역할에 역할 정의나 하는 일이 있으면 지금 줄 앞에 역할 줄 하나 더(120자 안, 넘으면 끝의 하는 일부터 자름).
// 역할 줄의 이름 · 번호는 듣기 시작할 때의 줄과 같게 다듬음(이름은 12자까지, 번호는 번호 꼴이 아니면 -).
// init 이 까는 훅은 이 파일을 바로 부름: main.js 를 거치지 않아 불러오는 모듈이 적고 빠름. openticket hook prompt 도 같은 글.
// 보드 폴더의 글(설정, run/ 파일)은 글만 받아 한 줄로 편 뒤에 자름(text.js 의 lineText. 글이 아닌 값은 빈 글)
const clip = (text, size) => (typeof text === 'string' ? lineText(text, size) : '');
// 지금 줄에 넣는 상태 칸 이름은 참여자 이름과 같이 줄에 싣는 꼴(nameText)로 12자까지. 규칙 줄은 정해진 글만(보드 설정의 글을 싣지 않음)
const columnName = (config, kind) => nameText(statusName(config, firstOf(config, kind)), 12);

// 듣는 역할의 역할 줄 한도: "역할: 디자인(design) · 역할 정의 researcher-agent · 하는 일: 화면 디자인과 문구"
const ROLE_LINE = 120;
// 사람이 본 지 얼마나: 분 · 시간 · 날
const ago = (at) => {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(at)) / 60_000));
  return minutes < 60 ? t('time.minutesAgo', { n: minutes })
    : minutes < 2880 ? t('time.hoursAgo', { n: Math.round(minutes / 60) }) : t('time.daysAgo', { n: Math.round(minutes / 1440) });
};

// 훅 입력(표준 입력의 JSON: session_id, prompt 등). 사람이 터미널에서 치면 안 기다리고, 못 읽으면 빈 것
function hookInput() {
  try {
    return process.stdin.isTTY ? {} : JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    return {};
  }
}

// 쌓인 글(규격 Ⅴ-1 의 보드 답 waiting 과 같은 셈): 자기 대화도 맡은 대화도 깨어 있지 않은 역할 앞에 남은 사람의 글. "디자이너 1건(대화 없음)", 쉬는 대화가 있으면 (쉬는 중).
// 역할 이름은 역할 줄과 같이 줄에 싣는 꼴로 12자까지
function piledText(state) {
  const at = localStamp(new Date());
  return Object.entries(waitingOf(state)).filter(([, n]) => n).flatMap(([role, n]) => {
    const talks = [role, hostOf(state.config, role)].filter(Boolean).map((id) => talkOf(state, id, at));
    if (talks.some((talk) => talk === 'listening' || talk === 'writing')) return [];
    return [t(talks.includes('resting') ? 'hook.piledResting' : 'hook.piledNone', { name: nameText(personOf(state.config, role)?.name ?? idText(role), 12), n })];
  }).join(', ');
}

/**
 * 훅 글 세 줄: 무엇인지, 규칙, 지금 상태(듣는 역할에 역할 정의나 하는 일이 있으면 그 앞에 역할 줄). 세션의 역할은 그 세션이 기다리기에 쓴 --as(run/listeners.json).
 * 진행 중은 하는 중 종류의 칸 모두(이름은 그 첫 칸의 것), 올리는 칸은 사람 확인 칸(없으면 끝남 칸)의 이름.
 * 역할의 차례에는 그 역할이 맡은 역할의 것도 셈. 새로 끝난 일은 사람이 화면에서 보기 전까지 건수와 번호를 붙임.
 * @param {{board?: string}} [flags={}] --board. 없으면 CLAUDE_PROJECT_DIR(없으면 지금 폴더)에서 위로 찾음
 * @returns {Promise<string|null>} 보드가 없으면 null(아무것도 안 찍음)
 */
export async function promptText(flags = {}) {
  const dir = flags.board ? givenBoard(flags.board) : findBoard(process.env.CLAUDE_PROJECT_DIR || process.cwd());
  if (!dir || !existsSync(join(dir, 'config.json'))) return null;
  const input = hookInput();
  const state = await readBoard(dir, undefined, 300);
  const { config } = state;
  setLang(langOf(config));
  // 서버가 받지 않는 설정이면(서버가 뜰 때와 같은 검사) 보드의 글을 대화에 붙이지 않음
  if (checkConfig(config)) return null;
  // 이 대화의 번호: 훅 입력의 session_id, 없으면 명령과 같은 환경 변수 둘(CLAUDE_CODE_SESSION_ID → OPENTICKET_SESSION). 꼴이 틀리면 번호 없음.
  // 역할은 그 대화가 듣기를 건 줄에서만(쓰기로만 안 줄, mode 없음은 안 봄)
  const session = [input.session_id, process.env.CLAUDE_CODE_SESSION_ID, process.env.OPENTICKET_SESSION].find(Boolean);
  const role = (isSessionId(session) && clip(state.listeners.find((l) => l.session === session && l.mode)?.as, 64)) || undefined;
  // 사람이 보는 티켓: 가리키기가 tickets 에 직접 든 번호일 때만(아니면 가리키기 없음으로)
  const pointed = state.pointer.me?.ticket;
  const seen = typeof pointed === 'string' && Object.hasOwn(state.tickets, pointed) ? state.tickets[pointed] : null;
  const doing = Object.values(state.tickets).filter((t) => kindOf(config, t.status) === 'doing' && !t.archivedAt && t.owner && (!role || t.owner === role));
  // 기다리는 차례의 수는 기록 없이도 같음(기록은 처리된 요청의 때와 사람에만 씀). 기록이 길어져도 빠르게.
  // 파일에 있던 댓글(이 컴퓨터의 화면 · 명령에서 받지 않은 것)의 요청은 차례로 치지 않고, 파일에 있던 기록과 함께 건수만 한 토막
  const all = listRequests({ ...state, events: [] });
  const requests = all.filter((r) => !fromFileRequest(state, r));
  const fromFile = fileEventsOf(state).length + all.filter((r) => r.state === 'waiting' && fromFileRequest(state, r)).length;
  const reports = unseenReports(state, 'me');
  const piled = piledText(state);
  const turn = { n: myTurn(requests, 'me').length, role, m: role && myTurn(requests, [role, ...rolesHeardBy(config, role)]).length };
  const now = [
    seen && t('hook.seen', { id: seen.id, title: nameText(typeof seen.title === 'string' ? seen.title : '', 20), ago: ago(state.pointer.me.at) }),
    t(role ? 'hook.doingRole' : 'hook.doing', {
      role, column: columnName(config, 'doing'), list: clip(doing.map((ticket) => (role ? ticket.id : `${ticket.id} ${idText(ticket.owner)}`)).join(', '), 60) || t('word.none'),
    }).trim(),
    t(role ? 'hook.turnRole' : 'hook.turn', turn),
    reports.length && t('hook.reports', { n: reports.length, tickets: clip(reports.map((r) => r.ticket).join(', '), 30) }),
    piled && t('hook.piled', { piled: clip(piled, 60) }),
    fromFile && t('hook.fromFile', { n: fromFile }),
  ];
  // 역할 줄의 역할 정의 · 하는 일은 이 컴퓨터의 화면 · 명령에서 저장한 값만(roleNotes). 싣지 않은 칸이 있으면 그 아래 openticket file: 한 줄(빠진 칸만 말함)
  const person = role ? personOf(config, role) : null;
  const { notes, withheld } = person?.kind === 'ai' && !person.handover ? roleNotes(state, person) : { notes: [], withheld: [] };
  return printText([
    t('hook.head', { board: lineText(basename(dir)) }),
    firstOf(config, 'review') ? t('hook.ruleReview') : t('hook.ruleDone'),
    notes.length && clip(t('hook.role', { who: `${nameText(person.name, 12)}(${idText(role)})`, notes: notes.join(' · ') }), ROLE_LINE),
    heldLine(idText(role), withheld),
    t('hook.now', { items: now.filter(Boolean).join(' · ') }),
  ].filter(Boolean).join('\n'));
}

// 바로 불렸을 때(node src/cli/hook.js): 글을 찍고, 무슨 일이 있어도 종료 0(대화를 막지 않게)
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const text = await promptText().catch(() => null);
  if (text) console.log(text);
}
