/* 서버와 주고받기(규격 Ⅴ-1). 화면이 아는 것은 주소와 JSON 뿐. 화면 파일은 서버 주소를 여기서만 부름.
   화면 주소에 ?session=<번호> 가 있으면 미리보기(preview), 없으면 따로 띄운 화면(browser) 로 밝힘 */
import { readStream, shareStream } from './stream.js';
import { plainText } from './model.js';
import { t } from './i18n.js';

const session = new URLSearchParams(location.search).get('session');
/* 미리보기 창의 대화 번호(따로 띄운 화면이면 null): 화면에서 한 일은 서버가 이 대화로 보냄(댓글 칸의 닿는 대화 줄이 씀) */
export const previewSession = session;
const HEADERS = session
  ? { 'X-Openticket-Via': 'preview', 'X-Openticket-Session': session }
  : { 'X-Openticket-Via': 'browser' };
const ticketPath = id => `/api/tickets/${encodeURIComponent(id)}`;

/* 받은 답의 티켓 제목(티켓 한 장, 보드의 tickets, 고치기 · 옮기기 답의 ticket)은 그리는 곳이 여럿이라 받을 때 한 번 안 보이는 글자를 뺌
   (model.js 의 plainText. 이름은 그릴 때 shownName 이 뺌). 받은 답은 그대로 두고 새로 만듦 */
const plainTicket = ticket => (typeof ticket?.title === 'string' ? { ...ticket, title: plainText(ticket.title) } : ticket);
const plainTitles = data => (Array.isArray(data?.tickets) ? { ...data, tickets: data.tickets.map(plainTicket) }
  : data?.ticket ? { ...data, ticket: plainTicket(data.ticket) } : plainTicket(data));

/* 요청 한 번: 성공이면 data, 실패면 서버의 error.message 를 담은 Error(code, details 함께).
   그림(Blob)은 바이트 그대로 그 형식으로, 나머지는 JSON 으로 보냄 */
async function call(method, path, body) {
  const isBlob = body instanceof Blob;
  const headers = body === undefined ? HEADERS : { ...HEADERS, 'Content-Type': isBlob ? body.type : 'application/json' };
  let response;
  try {
    response = await fetch(path, { method, headers, body: body === undefined || isBlob ? body : JSON.stringify(body) });
  } catch {
    throw Object.assign(new Error(t('api.offline')), { code: 'offline' });
  }
  const reply = await response.json().catch(() => null);
  if (reply?.ok) return plainTitles(reply.data);
  const error = reply?.error ?? {};
  throw Object.assign(new Error(error.message || t('api.badReply', { status: response.status })), { code: error.code, details: error.details });
}

export const getBoard = () => call('GET', '/api/board');
export const getTicket = id => call('GET', ticketPath(id));
export const createTicket = body => call('POST', '/api/tickets', body);
export const patchTicket = (id, body) => call('PATCH', ticketPath(id), body);
export const moveTicket = (id, body) => call('POST', `${ticketPath(id)}/move`, body);
export const addComment = (id, body) => call('POST', `${ticketPath(id)}/comments`, body);
export const markRead = (id, n) => call('POST', `${ticketPath(id)}/read`, { n });
export const addImage = (id, file, name) => call('POST', `${ticketPath(id)}/images?name=${encodeURIComponent(name)}`, file);
export const pickDecision = (id, key) => call('POST', `${ticketPath(id)}/decision/pick`, { key });
export const getMyTurns = () => call('GET', '/api/requests?to=me&state=waiting');
export const getWaitingFor = to => call('GET', `/api/requests?to=${encodeURIComponent(to)}&state=waiting`);
/* 참여자 바꾸기(보드 설정 · 담당별의 대신 받기): {action: add | rename | host | remove, id, name?, host?, to?} */
export const changePeople = body => call('POST', '/api/people', body);
/* 보드 설정 읽기 · 바꾸기(보드 설정 쪽): 보낸 칸만 바꿈, dryRun 이면 쓰지 않고 바뀔 것만 답함. 옛 서버의 읽기는 not_found */
export const getConfig = () => call('GET', '/api/config');
export const changeConfig = body => call('PATCH', '/api/config', body);
/* 읽기만 되는 보드인지(보드 · 상세의 바꾸는 칸을 막음): 설정의 판(GET /api/config 의 spec)이 이 서버의 판(보드 답의 spec)보다 크면 쓰기가 spec_too_new 로 거절됨.
   설정 쪽이 없는 옛 서버 · 못 읽으면 쓸 수 있는 것으로 둠 */
export const isReadOnly = board => getConfig().then(config => Number(config?.spec) > Number(board?.spec), () => false);
export const getReports = () => call('GET', '/api/reports?to=me');
export const markReportsSeen = seq => call('POST', '/api/reports/read', { seq });
export const getEvents = id => call('GET', `/api/events?ticket=${encodeURIComponent(id)}`);
/* 보드 전체의 기록 가운데 차례 번호가 seq 보다 큰 것(보드 설정 쪽이 설정 바꿈을 모음) */
export const getEventsAfter = seq => call('GET', `/api/events?since=${encodeURIComponent(seq)}`);
export const putPointer = ticket => call('PUT', '/api/pointer', { ticket });

/**
 * 다시 읽기 묶음: 잇달아 불러도 wait 만큼 기다렸다 read() 를 한 번만 부름(부를 때마다 늘리지 않아 늦어도 wait).
 * 읽는 중에 또 부르면 끝난 뒤 한 번 더: 읽는 데 걸린 만큼은 쉬었다가(보드가 커서 읽기가 느릴 때 서버를 쉬지 않고 붙잡지 않게).
 * 탭이 뒤에 있으면 미뤘다가 다시 보일 때 바로 한 번.
 * @param {() => Promise<void>} read 다시 읽기(보드 한 판 읽고 그리기)
 * @param {number} [wait=150] 묶는 시간(ms)
 * @returns {() => void} 읽어 달라는 부름. 몇 번을 불러도 됨
 */
export function batchReads(read, wait = 150) {
  let timer = null;
  let reading = false;
  let again = false;
  async function run() {
    timer = null;
    if (document.hidden) { again = true; return; }
    again = false;
    reading = true;
    const started = performance.now();
    try { await read(); } finally {
      reading = false;
      if (again && !document.hidden) timer = setTimeout(run, Math.max(wait, performance.now() - started));
    }
  }
  function request() {
    if (reading || document.hidden) again = true;
    else timer ??= setTimeout(run, wait);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && again && !reading && !timer) run(); });
  return request;
}

/**
 * 다른 화면으로 갈 주소에 ?session= 을 이어 붙임(미리보기 창이면 그 대화로 계속 밝힘).
 * @param {string} url 화면 파일 주소(예: 'gantt.html', 'detail.html?id=T-3')
 * @returns {string} 따로 띄운 화면이면 url 그대로
 */
export function withSession(url) {
  if (!session) return url;
  return `${url}${url.includes('?') ? '&' : '?'}session=${encodeURIComponent(session)}`;
}
export const detailUrl = id => withSession(`detail.html?id=${encodeURIComponent(id)}`);

/* 실시간 줄(SSE): 줄마다 onMessage(JSON), 붙고 끊길 때 onLive(true/false).
   같은 주소의 탭들이 줄 하나를 나눠 씀(stream.js 의 shareStream: 브라우저가 한 서버에 연결을 6개까지만 열어 탭마다 줄을 물면 여섯 개쯤부터 멈춤).
   나눠 쓸 수 없는 브라우저(BroadcastChannel · Web Locks 없음)는 탭마다 제 줄: 쪽을 떠나면(뒤로 가기용으로 남겨 두는 쪽 포함) 줄을 놓고,
   뒤로 가기로 돌아오면 다시 붙음 */
export function openStream(onMessage, onLive) {
  if (typeof BroadcastChannel === 'function' && navigator.locks) return shareStream(HEADERS, onMessage, onLive);
  const own = readStream(HEADERS, onMessage, onLive);
  addEventListener('pagehide', () => own.stop());
  addEventListener('pageshow', event => { if (event.persisted) own.start(); });
}
