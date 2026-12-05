import { spawn } from 'node:child_process';
import { makeEvent } from '../core/events.js';
import { isSessionId } from '../core/forms.js';
import { hostOf, personOf, roleNotes } from '../core/people.js';
import { lineText, printText } from '../core/text.js';
import { t } from '../i18n.js';

/**
 * 보내기 허락: 띄우는 명령의 --allow-delivery, 또는 환경 변수 OPENTICKET_ALLOW_DELIVERY=1(서버 없이 치는 명령 · 미리보기 설정에서).
 * 둘 다 보드 폴더 밖에서 사람이 주는 것이라 보드 폴더에 든 파일로는 켤 수 없음.
 * @param {boolean} [flag] --allow-delivery
 * @returns {boolean}
 */
export const deliveryAllowed = (flag) => flag === true || process.env.OPENTICKET_ALLOW_DELIVERY === '1';

/**
 * config.local.json 의 보내기(llm · api)를 쓸지 정함. 이 파일은 보드 폴더 안에 있어 남이 건넨 폴더에도 들어 있을 수 있으므로,
 * 걸려 있는 명령 · 주소는 사람이 따로 허락했을 때만 씀(deliveryAllowed). 허락이 없으면 기본 방식과 상관없이 명령 · 주소를 비우고
 * 기본 방식을 session 으로 돌려 그 일은 받을 역할 몫으로 남음(규격 Ⅴ-3 의 4번).
 * @param {object} local config.local.json
 * @param {boolean} allowed 허락이 있나
 * @returns {{local: object, notice: string|null, blocked: boolean}} local 은 쓸 설정, notice 는 한 줄 알림(허락했으면 기본 방식 llm · api 의
 *   명령 · 주소, 허락이 없으면 걸려 있는 명령 · 주소. 알릴 것이 없으면 null), blocked 는 허락이 없어 막았나
 */
export function deliveryGate(local, allowed) {
  const mode = local.defaultMode;
  // 알림 줄에 되돌려 보이는 명령 · 주소(보드 폴더의 파일에서 온 글)는 한 줄로 펴서 80자까지(text.js 의 lineText), 글이면 큰따옴표 안에
  const shown = (name, value) => `${name}: ${typeof value === 'string' ? `"${lineText(value, 80)}"` : lineText(JSON.stringify(value) ?? 'null', 80)}`;
  if (allowed) {
    const used = mode === 'llm' || mode === 'api' ? shown(mode, mode === 'llm' ? local.llmCommand : local.apiUrl) : null;
    // 보낼 일의 고르개(deliverWake): now 면 그 말을, all · now 가 아닌 값이면 all 로 읽는다는 말을 같은 줄 끝에(값은 20자까지)
    const wake = local.deliverWake;
    const gear = wake === 'now' ? t('config.deliverWakeNow') : wake == null || wake === 'all' ? null : t('config.deliverWakeOdd', { value: lineText(wake, 20) });
    return { local, notice: used && [t('config.deliveryUsed', { used }), gear].filter(Boolean).join(' · '), blocked: false };
  }
  const armed = [['llm', local.llmCommand], ['api', local.apiUrl]].filter(([name, value]) => value || mode === name);
  if (!armed.length) return { local, notice: null, blocked: false };
  const target = armed.map(([name, value]) => shown(name, value)).join(', ');
  return {
    local: { ...local, defaultMode: 'session', llmCommand: null, apiUrl: null },
    notice: t('config.deliveryBlocked', { target }),
    blocked: true,
  };
}

/**
 * 받는 곳이 llm · api 인 봉투를 보냄(규격 Ⅳ-1 의 defaultMode, Ⅴ-3 의 3번). 얇게: 한 번 보내고 다시 보내지 않음.
 * llm: llmCommand 를 셸로 실행하고 봉투 JSON 한 줄을 표준 입력으로(봉투의 글은 명령 줄에 섞이지 않음). api: apiUrl 로 봉투 JSON 을 POST.
 * @param {{llmCommand: string|null, apiUrl: string|null}} local config.local.json
 * @param {object} event seq 가 붙은 봉투(deliverAll 이 받을 역할의 roles 를 더한 것)
 * @returns {Promise<string|null>} 실패의 까닭 한 줄. 보냈거나 llm · api 앞이 아니면 null
 */
export function deliver(local, event) {
  if (event.to === 'llm') return local.llmCommand ? runCommand(local.llmCommand, event) : Promise.resolve(t('event.delivery.noCommand'));
  if (event.to === 'api') return local.apiUrl ? post(local.apiUrl, event) : Promise.resolve(t('event.delivery.noUrl'));
  return Promise.resolve(null);
}

// 1분 안에 안 끝나면 멈춤(안 끝나는 명령이 사람의 일마다 하나씩 쌓이지 않게). 멈춘 것도 실패로 기록에.
// 첫 받을 역할이 이어 갈 대화의 번호는 환경 변수 OPENTICKET_SESSION 으로만(명령 줄에 섞지 않음, 없으면 안 실음).
// 서버를 띄운 대화의 번호(CLAUDE_CODE_SESSION_ID)와 서버가 물려받은 OPENTICKET_SESSION 은 물려주지 않음.
// OPENTICKET_DELIVERY=1: 이 명령이 띄운 명령은 번호가 없어도 사람(me)으로 치지 않음(--as 가 있어야 씀, cli/client.js)
// shortcut: 셸이 따로 띄운 손자 프로세스(`a; b` 같은 묶음 명령)는 안 멈춤, 묶음 명령을 쓰게 되면 프로세스 묶음(detached)째 멈추기
function runCommand(command, event) {
  const env = { ...process.env, OPENTICKET_DELIVERY: '1' };
  delete env.CLAUDE_CODE_SESSION_ID;
  delete env.OPENTICKET_SESSION;
  const session = event.roles?.[0]?.session;
  if (session) env.OPENTICKET_SESSION = session;
  return new Promise((resolve) => {
    const child = spawn(command, { shell: true, env, stdio: ['pipe', 'ignore', 'pipe'], timeout: 60_000 });
    let stderr = '';
    child.stderr.on('data', (chunk) => {
      stderr = (stderr + chunk).slice(-500);
    });
    child.on('error', (error) => resolve(error.message));
    const last = () => stderr.trim().split('\n').at(-1);
    child.on('close', (code, signal) => resolve(code === 0 ? null
      : stderr.trim() ? t('event.delivery.exitWhy', { code: code ?? signal, why: last() }) : t('event.delivery.exit', { code: code ?? signal })));
    // 표준 입력을 안 읽고 끝나는 명령이면 EPIPE 가 남. 결과는 종료 코드로 봄
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify(event) + '\n');
  });
}

async function post(url, event) {
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(event), signal: AbortSignal.timeout(10_000) });
    return res.ok ? null : `HTTP ${res.status}`;
  } catch (error) {
    return error.cause?.message ?? error.message;
  }
}

// 보내지 못한 것은 기록에 남김: delivery.failed { seq, to, message }. 누가 한 일이 아니라 to null · wake none
export function deliveryFailed(state, event, message, at) {
  const ctx = { by: null, via: event.via, session: null, at };
  return makeEvent(state, ctx, { type: 'delivery.failed', ticket: event.ticket, data: { seq: event.seq, to: event.to, message } });
}

// 그 역할이 이어 갈 대화(규격 Ⅴ-3 의 roles[].session): 그 역할로 쉬는 중인(파일의 state 가 resting) 대화 가운데 가장 늦게 쉰 것
// (때가 같으면 목록의 뒤 것: 목록은 고친 줄을 끝으로 옮김), 없으면 그 역할을 맡은 역할의 같은 것. 꼴이 틀린 번호 · 7일 넘게 쉰 대화 · since 가 앞날인 줄은 뺌
// (적는 중으로 10분이 넘은 대화는 파일의 state 가 writing 이라 안 듦). 목록은 읽을 때 이 컴퓨터의 서버가 쓴 줄만 남아(받은 보드의 run/ 은 비움, 들어온 길)
// 남이 고른 번호가 실리지 않음
const WEEK = 7 * 86_400_000;
function sessionOf(state, role, at) {
  const age = (l) => Date.parse(at) - Date.parse(l.since);
  const resting = (id) => (state.listeners ?? [])
    .filter((l) => l.as === id && l.state === 'resting' && isSessionId(l.session) && age(l) >= 0 && age(l) <= WEEK)
    .reduce((best, l) => (!best || Date.parse(l.since) >= Date.parse(best.since) ? l : best), null)?.session;
  const host = hostOf(state.config, role);
  return resting(role) ?? (host ? resting(host) : undefined);
}

// 받을 역할(for)마다 {id, name, harness?, about?, session?}: 받는 프로그램이 역할 정의를 부르고 그 역할의 대화를 이을 재료. 없는 칸은 뺌.
// 역할 정의 · 하는 일은 역할 줄과 같이 이 컴퓨터의 화면 · 명령에서 저장한 값만(roleNotes)
const rolesOf = (state, event, at) => (event.for ?? []).map((id) => {
  const person = personOf(state.config, id);
  const { harness, about } = roleNotes(state, person);
  const session = sessionOf(state, id, at);
  return { id, name: person?.name ?? id, ...(harness && { harness }), ...(about && { about }), ...(session && { session }) };
});

/**
 * 기록에 붙인 봉투들 가운데 llm · api 앞인 것을 보내고, 실패한 것은 표준 오류에 한 줄 찍고 delivery.failed 봉투들로 돌려줌.
 * 보내는 JSON 에만 받을 역할의 roles 를 더함(기록 파일의 봉투는 그대로).
 * @param {object} state 보드 한 판(local · config 를 읽음)
 * @param {object[]} stamped commit 이 돌려준 봉투
 * @param {() => string} at 지금 시각을 주는 함수(보내기가 끝난 때의 시각을 실으려고 값이 아니라 함수)
 * @param {(sessions: string[]) => void} [forget] 실패한 봉투로 넘긴 대화 번호들(llm 은 첫 받을 역할의 것, api 는 실은 것 모두)을 받음: 부르는 쪽이 듣는 대화 목록에서 그 쉬는 줄을 빼
 *   다음 봉투부터 안 실음(forgetResting. 그 대화가 사라졌으면 받는 쪽이 새 대화를 엶)
 * @returns {Promise<object[]>} seq 없는 delivery.failed 봉투들. 부르는 쪽이 commit 으로 기록에 붙임
 */
export async function deliverAll(state, stamped, at, forget = () => {}) {
  const sent = stamped.filter((e) => e.to === 'llm' || e.to === 'api').map((event) => ({ ...event, roles: rolesOf(state, event, at()) }));
  const messages = await Promise.all(sent.map((envelope) => deliver(state.local, envelope)));
  return sent.flatMap((envelope, i) => {
    if (!messages[i]) return [];
    // 뺄 번호: llm 은 명령에 넘긴 첫 받을 역할의 번호(OPENTICKET_SESSION)만, api 는 봉투에 실어 보낸 번호 모두
    const sessions = (envelope.to === 'llm' ? envelope.roles.slice(0, 1) : envelope.roles).flatMap((role) => (role.session ? [role.session] : []));
    if (sessions.length) forget(sessions);
    console.error(printText(t('event.delivery.failedLine', { to: envelope.to, seq: envelope.seq, message: lineText(messages[i], 200) })));
    return [deliveryFailed(state, envelope, messages[i], at())];
  });
}

// 듣는 대화 목록에서 그 번호들의 쉬는 줄을 뺀 것(실패한 봉투로 넘긴 대화, deliverAll). 듣는 중 · 적는 중이면 그 사이에 다시 깬 대화라 둠.
// 그 대화가 다시 쓰거나 들으면 줄이 다시 생김
export const forgetResting = (listeners, sessions) => listeners.filter((l) => !(l.state === 'resting' && sessions.includes(l.session)));
