/* 화면 글 견주기: 기준 판(git 가지, 기본 origin/main)과 지금 판(이 작업 폴더)의 화면을 같은 보드 · 같은 시각으로 띄워
   보이는 글을 떠서 견줌. 화면 글을 언어 묶음으로 옮기는 동안 한국어 화면이 한 글자도 안 바뀌었는지 보는 도구(바깥 꾸러미 없음).
     node scripts/screen-text.js [--base <git 가지>] [--out <폴더>] [--chrome <경로>] [--dark] [--lang <en>]
   - 뜨는 것: 보이는 글(글 마디마다 한 줄), 숨은 글, aria-label · title · placeholder · alt, ::before · ::after 의 글(빈 목록 글),
     쪽 제목, <html lang>. 글 마디만 보므로 글을 <span> 으로 감싸도 같고, 글자 · 차례 · 보이고 숨음이 바뀌면 다름
   - 보드 둘(시연 보드 · 빈 보드)은 기준 판의 명령으로 한 번 만들고, 판마다 그 복사본을 그 판의 서버로 띄움(빈 포트, 4518 · 4519 를 쓰지 않음)
   - 브라우저는 창 없는 Chrome: 판마다 새 프로필(처음 열면 뜨는 화면 안내가 같게), 시계 고정(2026-12-03 11:05 KST), 시간대 Asia/Seoul
   - 1280 · 480px 에서 네 화면 · 보드 설정 쪽 · 연결 창, 1280px 에서 화면 안내(장마다) · 내 차례 · 댓글 묶음을 뜸. 480px 은 그림도 남김
   - 1280px 에서 더 뜨는 것(SCENES): 다른 티켓의 상세(단계마다 · 끝난 일 · 없는 번호), 고치는 칸 · 날짜 확인 창 둘, 내 차례의 답 칸과 안내,
     담당별의 연결하는 법 · 끝난 일, 보드 설정의 판 · 폼과 까닭 · 빼기 확인 창 · 더한 뒤 다음 걸음, 듣는 AI 가 있을 때, 새로 끝난 일 · 점검 문제 창,
     서버가 끊겼을 때(맨 끝). 듣는 대화 · 확인 방식 바꾸기 · 점검은 명령처럼 서버를 바로 부르고, 깨진 티켓 파일은 보드 복사본에 씀
   - 결과: <out>/base.json · head.json, <out>/base/*.png · head/*.png(눈으로 나란히 견줌). 콘솔 오류 · 실패한 요청 · 바깥 요청은 판마다 셈
     (서버가 끊긴 장면의 실패한 요청도 그 장면 이름을 달고 셈에 듦)
   - --lang en: 기준 판 없이 지금 판만, 보드 설정에 그 언어를 적어 같은 장면을 뜸. 보드에서 온 글(서버 답의 모든 글: 티켓 · 댓글 · 기록 ·
     칸 · 역할 이름, 서버가 적은 점검 글)과 언어 이름(언어 고르기의 선택지)을 뺀 뒤에도 한글이 남은 줄을 찍음(<out>/head.json). 남은 줄이 있으면 종료 1
   - 종료: 0 같음, 1 다름(다른 줄을 찍음), 2 못 돌림, 끊기면(SIGINT · SIGTERM) 130 · 143.
     못 돌리거나 끊기면 띄운 브라우저 · 서버를 끄고 임시 폴더와 스스로 만든 결과 폴더를 지움(SIGKILL 로 죽이면 남을 수 있음) */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { LANGS } from '../web/i18n.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const { values: opts } = parseArgs({ options: {
  base: { type: 'string', default: 'origin/main' }, out: { type: 'string' }, chrome: { type: 'string' }, dark: { type: 'boolean' }, lang: { type: 'string' },
} });
const CHROME = opts.chrome ?? process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const NOW = Date.parse('2026-12-03T11:05:00+09:00');
const ENV = { ...process.env, CLAUDE_CODE_SESSION_ID: '', OPENTICKET_ALLOW_DELIVERY: '' };
const sleep = ms => new Promise(done => setTimeout(done, ms));

/* 띄운 프로세스(브라우저 · 서버): 끝날 때까지 여기 두고, 못 돌리거나 끊길 때 뒷정리(cleanup)가 한꺼번에 끔 */
const running = new Set();
const track = proc => { running.add(proc); proc.on('exit', () => running.delete(proc)); return proc; };
const ended = proc => proc.pid === undefined || proc.exitCode !== null || proc.signalCode !== null;

/* 쪽에 먼저 넣는 것: 시계를 고정(Date 만. 기다리기 · 움직임의 시간은 그대로) */
const FREEZE = `(() => { const Real = Date; const now = ${NOW};
  class Fixed extends Real { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } }
  globalThis.Date = Fixed; })();`;

/* 쪽 안에서 도는 글 뜨기(바깥 이름을 쓰지 않음): 한 줄에 하나 */
function capture() {
  const lines = [`html lang: ${document.documentElement.lang}`, `page title: ${document.title}`];
  const norm = text => text.replace(/\s+/g, ' ').trim();
  const shown = node => node.checkVisibility({ visibilityProperty: true });
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = norm(node.data);
      const parent = node.parentElement;
      if (text && parent && !parent.closest('script, style, template')) lines.push(`${shown(parent) ? 'text' : 'hidden'}: ${text}`);
      continue;
    }
    for (const attr of ['aria-label', 'title', 'placeholder', 'alt']) {
      const value = norm(node.getAttribute(attr) ?? '');
      if (value) lines.push(`${attr}: ${value}`);
    }
    if (!shown(node)) continue;
    // 빈 목록 글처럼 CSS 가 그리는 글: attr() 은 그 속성의 값으로 풂
    for (const which of ['::before', '::after']) {
      const style = getComputedStyle(node, which);
      if (style.display === 'none') continue;
      const attr = style.content.match(/^attr\(([\w-]+)\)$/);
      let text = '';
      if (attr) text = node.getAttribute(attr[1]) ?? '';
      else if (style.content.startsWith('"')) try { text = JSON.parse(style.content); } catch { text = style.content; }
      if (norm(text)) lines.push(`${which}: ${norm(text)}`);
    }
  }
  return lines;
}

/* ── 브라우저(DevTools 줄) ─────────────────────────────── */

async function launchChrome(profile) {
  const args = ['--headless=new', `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-background-networking', '--disable-sync', '--disable-component-update', '--hide-scrollbars', 'about:blank'];
  const proc = track(spawn(CHROME, args, { stdio: ['ignore', 'ignore', 'pipe'] }));
  const exited = new Promise(done => proc.on('exit', done));
  // 주소를 못 받거나 줄에 못 붙으면 띄운 브라우저를 끄고 던짐
  let ws;
  try {
    const url = await new Promise((resolve, reject) => {
      let seen = '';
      const timer = setTimeout(() => reject(new Error(`Chrome 이 15초 안에 뜨지 않음: ${CHROME}`)), 15000);
      proc.on('error', error => { clearTimeout(timer); reject(new Error(`Chrome 을 못 띄움(--chrome 이나 CHROME 으로 경로): ${error.message}`)); });
      proc.on('exit', () => { clearTimeout(timer); reject(new Error(`Chrome 이 주소를 내기 전에 멈춤: ${seen.slice(-300)}`)); });
      proc.stderr.on('data', chunk => {
        seen += chunk;
        const found = seen.match(/DevTools listening on (ws:\/\/\S+)/);
        if (found) { clearTimeout(timer); resolve(found[1]); }
      });
    });
    ws = new WebSocket(url);
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error('Chrome 의 DevTools 줄에 못 붙음')); });
  } catch (error) {
    proc.kill();
    throw error;
  }
  const pending = new Map();
  const listeners = new Set();
  let id = 0;
  ws.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (!message.id) return listeners.forEach(listener => listener(message));
    const call = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) call.reject(new Error(`${call.method}: ${message.error.message}`)); else call.resolve(message.result);
  };
  // 줄이 끊기면(브라우저가 멈춤) 기다리던 부름을 모두 실패로: 도구가 멈춰 서지 않게
  ws.onclose = () => {
    for (const call of pending.values()) call.reject(new Error(`${call.method}: Chrome 의 DevTools 줄이 끊김`));
    pending.clear();
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    pending.set(++id, { resolve, reject, method });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
  return { send, listeners, close: () => { ws.close(); proc.kill(); return Promise.race([exited, sleep(5000)]); } };
}

/* 탭 하나: 열기 · 기다리기 · 누르기 · 뜨기 · 그림. 콘솔 오류 · 실패한 요청 · 바깥 요청은 problems 에 모음.
   서버가 거절한 답(/api/ 의 4xx · 5xx)의 글은 serverTexts 에 모음(화면에 그대로 뜨는 서버의 글: 언어를 바꿔 뜰 때 화면 글과 갈라 봄) */
async function openTab(browser, origin, problems, serverTexts = new Set()) {
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => browser.send(method, params, sessionId);
  let state = '';
  const waiters = new Set();
  const refused = new Set();
  browser.listeners.add(({ method, params, sessionId: from }) => {
    if (from !== sessionId) return;
    if (method === 'Network.responseReceived' && params.response.status >= 400 && params.response.url.startsWith(`${origin()}/api/`)) refused.add(params.requestId);
    if (method === 'Network.loadingFinished' && refused.delete(params.requestId)) {
      send('Network.getResponseBody', { requestId: params.requestId })
        .then(({ body }) => { const message = JSON.parse(body)?.error?.message; if (message) serverTexts.add(message); }).catch(() => {});
    }
    if (method === 'Page.loadEventFired') waiters.forEach(done => done());
    if (method === 'Runtime.exceptionThrown') problems.push(`${state} 예외: ${params.exceptionDetails.exception?.description ?? params.exceptionDetails.text}`);
    if (method === 'Runtime.consoleAPICalled' && params.type === 'error') problems.push(`${state} console.error: ${params.args.map(arg => arg.value ?? arg.description).join(' ')}`);
    if (method === 'Log.entryAdded' && params.entry.level === 'error') problems.push(`${state} 로그 오류: ${params.entry.text}`);
    if (method === 'Network.loadingFailed' && !params.canceled) problems.push(`${state} 요청 실패: ${params.errorText}`);
    if (method === 'Network.requestWillBeSent' && !/^(data|blob|about):/.test(params.request.url) && !params.request.url.startsWith(origin())) {
      problems.push(`${state} 바깥 요청: ${params.request.url}`);
    }
  });
  for (const domain of ['Page', 'Runtime', 'Network', 'Log']) await send(`${domain}.enable`);
  await send('Page.addScriptToEvaluateOnNewDocument', { source: FREEZE });
  await send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Seoul' });
  await send('Emulation.setEmulatedMedia', { features: [
    { name: 'prefers-color-scheme', value: opts.dark ? 'dark' : 'light' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });

  const evaluate = async expression => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(`쪽에서 돌린 것이 실패함(${state}): ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
    return result.value;
  };
  return {
    name: next => { state = next; },
    width: width => send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false }),
    async open(url) {
      const loaded = new Promise(done => { const once = () => (waiters.delete(once), done()); waiters.add(once); });
      await send('Page.navigate', { url });
      await Promise.race([loaded, sleep(10000)]);
    },
    click: selector => evaluate(`(() => { const node = ${selector}; if (node) node.click(); return Boolean(node); })()`),
    evaluate,
    /* 글이 0.6초 동안 그대로일 때까지(보드 읽기 · 실시간 줄이 붙음 · 창 열림) 기다렸다 뜸. 10초가 넘으면 마지막 것 */
    async settle() {
      let last = '';
      let same = 0;
      for (let tries = 0; tries < 50 && same < 3; tries++) {
        await sleep(200);
        const now = JSON.stringify(await evaluate(`(${capture})()`));
        same = now === last ? same + 1 : 0;
        last = now;
      }
      return JSON.parse(last);
    },
    async shot(file) {
      await evaluate('document.fonts.ready.then(() => true)');
      const { cssContentSize } = await send('Page.getLayoutMetrics');
      const clip = { x: 0, y: 0, width: Math.ceil(cssContentSize.width), height: Math.min(Math.ceil(cssContentSize.height), 6000), scale: 1 };
      const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip });
      await writeFile(file, Buffer.from(data, 'base64'));
    },
  };
}

/* ── 보드와 서버 ───────────────────────────────────────── */

const cli = (root, args) => {
  const run = spawnSync(process.execPath, [join(root, 'src/cli/main.js'), ...args], { env: ENV, encoding: 'utf8' });
  if (run.status !== 0) throw new Error(`openticket ${args.join(' ')} 실패: ${run.stderr || run.stdout}`);
};

async function serve(root, board) {
  const port = 42000 + Math.floor(Math.random() * 10000);
  const proc = track(spawn(process.execPath, [join(root, 'src/cli/main.js'), 'serve', '--board', board, '--port', String(port)], { env: ENV, stdio: ['ignore', 'pipe', 'pipe'] }));
  const exited = new Promise(done => proc.on('exit', done));
  const origin = await new Promise((resolve, reject) => {
    let seen = '';
    const timer = setTimeout(() => { proc.kill(); reject(new Error(`서버가 10초 안에 뜨지 않음: ${seen}`)); }, 10000);
    const read = chunk => {
      seen += chunk;
      const found = seen.match(/http:\/\/127\.0\.0\.1:\d+/);
      if (found) { clearTimeout(timer); resolve(found[0]); }
    };
    proc.stdout.on('data', read);
    proc.stderr.on('data', read);
    proc.on('exit', code => { clearTimeout(timer); reject(new Error(`서버가 멈춤(${code}): ${seen}`)); });
  });
  return { origin, board, stop: () => (proc.kill('SIGTERM'), Promise.race([exited, sleep(5000)])) };
}

/* 서버를 명령처럼 바로 부름(듣는 대화 걸기, 확인 방식 바꾸기, 점검, 보드의 글 모으기) */
const callServer = (origin, method, path, { body, headers = {}, signal } = {}) => fetch(`${origin}${path}`, {
  method, signal, body: body && JSON.stringify(body),
  headers: { 'X-Openticket-Via': 'cli', ...(body && { 'Content-Type': 'application/json' }), ...headers },
});
async function readServer(origin, path) {
  const reply = await (await callServer(origin, 'GET', path, { headers: { 'X-Openticket-Via': 'browser' } })).json();
  if (!reply?.ok) throw new Error(`${path}: ${reply?.error?.message}`);
  return reply.data;
}

/* 듣는 대화 하나를 걸어 둠(그 역할로 계속 감시, 명령의 watch 와 같음). 돌려받은 stop 으로 끊음 */
async function listenAs(origin, as) {
  const controller = new AbortController();
  const response = await callServer(origin, 'GET', '/api/watch', { signal: controller.signal, headers: { 'X-Openticket-Session': `screen-text-${as}`, 'X-Openticket-As': as } });
  if (!response.ok) throw new Error(`듣기를 못 걺: ${response.status}`);
  response.body.getReader().read().catch(() => {});
  return { stop: () => controller.abort() };
}

/* 보드에서 온 글 모두(보드 답, 티켓마다 한 장 · 기록, 내 차례, 새로 끝난 일): 언어를 바꿔 뜬 화면에서 이 글들은 빼고 한글을 셈 */
async function boardTexts(origin) {
  const texts = new Set();
  const walk = value => {
    if (typeof value === 'string') texts.add(value);
    else if (value && typeof value === 'object') Object.values(value).forEach(walk);
  };
  const board = await readServer(origin, '/api/board');
  walk(board);
  for (const ticket of board.tickets) {
    walk(await readServer(origin, `/api/tickets/${encodeURIComponent(ticket.id)}`));
    walk(await readServer(origin, `/api/events?ticket=${encodeURIComponent(ticket.id)}`));
  }
  walk(await readServer(origin, '/api/requests?to=me&state=waiting'));
  walk(await readServer(origin, '/api/reports?to=me'));
  return texts;
}

/* 기준 판: git 가지의 package.json · src · web 만 풀어 둠(가지 이름이 - 로 시작해도 옵션으로 읽지 않게 --end-of-options) */
function extract(ref, dir) {
  const archive = spawnSync('git', ['-C', ROOT, 'archive', '--format=tar', '--end-of-options', ref, 'package.json', 'src', 'web'], { maxBuffer: 1 << 28 });
  if (archive.status !== 0) throw new Error(`git archive ${ref} 실패: ${archive.stderr}`);
  const untar = spawnSync('tar', ['-x', '-C', dir], { input: archive.stdout });
  if (untar.status !== 0) throw new Error(`tar 실패: ${untar.stderr}`);
}

/* ── 더 뜨는 장면(1280px) ──────────────────────────────── */

/* 쪽 안에서 할 일 하나를 식으로: 누르기 · 칸에 적기(input 알림까지) · Enter. 찾을 것이 없으면 false */
const onNode = body => selector => `(() => { const node = document.querySelector(${JSON.stringify(selector)}); if (!node) return false; ${body} return true; })()`;
const press = onNode('node.click();');
const fill = (selector, value) => onNode(`node.focus(); node.value = ${JSON.stringify(value)}; node.dispatchEvent(new Event('input', { bubbles: true }));`)(selector);
const enter = onNode("node.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));");
const LONG_NAME = '열세글자가넘는역할이름입니다';

/* 장면: [이름, 쪽 주소(null 이면 지금 쪽), ...할 일] 이나 서버에 할 일 { listen · unlisten · config · broken · offline }.
   판 둘이 같은 차례로 돌아 같은 보드 상태에서 뜸(보드에 쓰는 장면은 뒤쪽, 서버 끄기는 맨 끝) */
const SCENES = {
  demo: [
    ['detail-M-1', 'detail.html?id=M-1'],
    ['detail-T-10', 'detail.html?id=T-10'],
    ['detail-T-15', 'detail.html?id=T-15'],
    ['detail-T-9', 'detail.html?id=T-9'],
    ['detail-missing', 'detail.html?id=T-999'],
    ['detail-noid', 'detail.html'],
    ['detail-title-edit', 'detail.html?id=T-12', press('[data-edit="title"]')],
    ['detail-date-edit', 'detail.html?id=T-12', press('[data-edit="due"]')],
    ['detail-add-child', 'detail.html?id=T-10', press('[data-add]')],
    ['confirm-cascade', 'detail.html?id=T-12', press('[data-edit="due"]'), fill('.date-input', '2026-12-20'), enter('.date-input')],
    ['confirm-shrink', 'detail.html?id=T-10', press('[data-edit="due"]'), fill('.date-input', '2026-12-03'), enter('.date-input')],
    ['turn-answer', 'index.html', press('#turn'), press('[data-act="open"][data-form="answer"]'), press('.ask-form [type="submit"]')],
    ['turn-reason', 'index.html', press('#turn'), press('[data-act="open"][data-form="reason"]')],
    ['people-howto', 'people.html', press('.howto-btn:not([hidden])')],
    ['people-done', 'people.html', press('.fold:not([hidden]) .fold-btn')],
    ['settings-more', 'settings.html', press('[data-act="more"]')],
    ['settings-rename', 'settings.html', press('.role [data-act="rename"]'), fill('.role-panel [data-field="name"]', LONG_NAME)],
    ['settings-how', 'settings.html', press('.role [data-act="how"]'), press('.how-option input[value=""]')],
    ['settings-define', 'settings.html', press('.role [data-act="define"]'), fill('[data-field="harness"]', '.claude/agents/x.md'), fill('[data-field="about"]', '가'.repeat(61))],
    ['settings-add', 'settings.html', press('[data-act="add"]'), fill('#add-id', 'all'), fill('#add-name', LONG_NAME)],
    ['settings-add-taken', 'settings.html', press('[data-act="add"]'), fill('#add-id', 'plan')],
    ['settings-remove', 'settings.html', press('.role [data-act="remove"]')],
    { listen: 'plan' },
    ['listen-board', 'index.html'],
    ['listen-connect', 'index.html', press('#listening')],
    ['listen-thread', 'index.html', press('.card[data-id="T-12"] > .pin:not(.is-add)')],
    ['listen-people', 'people.html'],
    ['listen-settings', 'settings.html'],
    { unlisten: true },
    ['rest-people', 'people.html'],
    // 확인 방식을 자동으로 끝내고 보고(notify)로: 확인 필요 칸에서 기다리던 일이 끝나 새로 끝난 일로 옴
    { config: { notices: { approveDone: 'notify' } } },
    ['report-board', 'index.html'],
    ['report-pop', 'index.html', press('#reports')],
    ['report-reason', 'index.html', press('#reports'), press('.report [data-act="open"]'), press('.report .ask-form [type="submit"]')],
    // 깨진 티켓 파일 하나 + 점검: 점검 문제 칩과 창
    { broken: 'tickets/T-99.md' },
    ['check-pop', 'index.html', press('#check')],
    { offline: true },
    ['offline-connect', null, press('#listening')],
    ['offline-toast', null, press('.card[data-id="T-13"]')],
  ],
  empty: [
    { listen: 'ai' },
    ['listen-board', 'index.html'],
    ['listen-tour', 'index.html', press('#help'), ...Array(5).fill(press('dialog.tour .tour-next'))],
    ['listen-connect', 'index.html', press('#listening')],
    ['listen-people', 'people.html'],
    { unlisten: true },
    ['settings-added', 'settings.html', press('[data-act="add"]'), fill('#add-id', 'design'), fill('#add-name', '디자인'), press('.add-form [type="submit"]')],
    ['settings-two', 'settings.html'],
    ['people-two', 'people.html'],
    { offline: true },
    ['offline-connect', null, press('#listening')],
  ],
};

/* ── 뜨는 차례: 판 하나 ────────────────────────────────── */

async function captureSide(side, root, boards, out, lang = null) {
  const result = {};
  const problems = [];
  const servers = {};
  const texts = new Set();
  const serverTexts = new Set();
  let browser = null;
  let listener = null;
  try {
    // 보드 복사본은 두 판이 같은 자리에(꼬리말에 보드의 절대 경로가 보여서): 판을 하나씩 돌리고 판마다 새로 복사.
    // 언어를 주면 복사본의 설정에 적음(언어를 바꾸는 길이 아직 없어 설정 파일에 바로)
    for (const [name, template] of Object.entries(boards)) {
      const copy = join(out.work, 'run', name, 'openticket');
      await rm(copy, { recursive: true, force: true });
      await cp(template, copy, { recursive: true });
      if (lang) {
        const file = join(copy, 'config.json');
        await writeFile(file, `${JSON.stringify({ ...JSON.parse(await readFile(file, 'utf8')), lang }, null, 2)}\n`);
      }
      servers[name] = await serve(root, copy);
    }
    browser = await launchChrome(join(out.work, side, 'profile'));
    let origin = '';
    const tab = await openTab(browser, () => origin, problems, serverTexts);
    await mkdir(join(out.dir, side), { recursive: true });
    const take = async (key, width) => {
      result[key] = await tab.settle();
      if (width === 480) await tab.shot(join(out.dir, side, `${key.replace(/[^\w-]+/g, '_')}.png`));
    };
    const page = async (key, width, path, act) => {
      tab.name(key);
      await tab.open(`${origin}/${path}`);
      if (act) { await tab.settle(); if (!(await tab.click(act))) throw new Error(`${key}: 누를 것이 없음`); }
      await take(key, width);
    };
    for (const [name, server] of Object.entries(servers)) {
      origin = server.origin;
      const demo = name === 'demo';
      for (const width of [1280, 480]) {
        await tab.width(width);
        const at = suffix => `${name}/${suffix}@${width}`;
        if (width === 1280) {
          // 처음 연 보드: 화면 안내를 장마다 넘기며 뜬 뒤 안내가 닫힌 보드
          tab.name(at('tour-1'));
          await tab.open(`${origin}/index.html`);
          await tab.settle();
          for (let step = 1; step <= 10 && (await tab.evaluate("Boolean(document.querySelector('dialog.tour')?.open)")); step++) {
            tab.name(at(`tour-${step}`));
            await take(at(`tour-${step}`), width);
            await tab.click("document.querySelector('dialog.tour .tour-next')");
          }
        }
        await page(at('board'), width, 'index.html');
        await page(at('connect'), width, 'index.html', "document.querySelector('#listening')");
        if (width === 1280) await page(at('turn'), width, 'index.html', "document.querySelector('#turn')");
        if (demo && width === 1280) await page(at('thread'), width, 'index.html', "document.querySelector('.card > .pin:not(.is-add)')");
        if (demo) await page(at('detail-T-12'), width, 'detail.html?id=T-12');
        await page(at('gantt'), width, 'gantt.html');
        await page(at('people'), width, 'people.html');
        await page(at('settings'), width, 'settings.html');
      }
      // 더 뜨는 장면(1280px): 쪽을 열고 할 일을 차례로 한 뒤 뜸. 서버에 할 일은 그 자리에서
      await tab.width(1280);
      for (const scene of SCENES[name]) {
        if (Array.isArray(scene)) {
          const [key, path, ...steps] = scene;
          const full = `${name}/${key}@1280`;
          tab.name(full);
          if (path) await tab.open(`${origin}/${path}`);
          for (const step of steps) {
            await tab.settle();
            if (!(await tab.evaluate(step))) throw new Error(`${full}: 할 일을 못 함 ${step.slice(0, 120)}`);
          }
          await take(full, 1280);
        } else if (scene.listen) {
          listener = await listenAs(origin, scene.listen);
        } else if (scene.unlisten) {
          listener.stop();
          listener = null;
          await sleep(300);
        } else if (scene.config) {
          const response = await callServer(origin, 'PATCH', '/api/config', { body: scene.config, headers: { 'X-Openticket-Via': 'browser' } });
          if (!response.ok) throw new Error(`설정을 못 바꿈: ${response.status}`);
        } else if (scene.broken) {
          // 서버의 파일 감시가 새 파일을 읽은 뒤에 점검(바로 점검하면 아직 모름)
          await writeFile(join(server.board, scene.broken), '깨진 티켓 파일\n');
          await sleep(1500);
          const response = await callServer(origin, 'POST', '/api/checks', { headers: { 'X-Openticket-Via': 'browser' } });
          if (!response.ok) throw new Error(`점검을 못 함: ${response.status}`);
        } else if (scene.offline) {
          // 서버가 끊김: 보드를 열어 둔 채 서버를 끔. 언어를 바꿔 뜰 때는 끄기 전에 보드에서 온 글을 모음
          if (lang) (await boardTexts(origin)).forEach(text => texts.add(text));
          const full = `${name}/offline-board@1280`;
          tab.name(full);
          await tab.open(`${origin}/index.html`);
          await tab.settle();
          await server.stop();
          await sleep(1500);
          await take(full, 1280);
        }
      }
    }
  } finally {
    listener?.stop();
    await browser?.close();
    await Promise.all(Object.values(servers).map(server => server.stop()));
  }
  return { result, problems, texts, serverTexts };
}

/* 줄 견주기(가장 긴 같은 줄을 따라감): 빠진 줄은 -, 생긴 줄은 + */
function diffLines(a, b) {
  const table = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  }
  const out = [];
  for (let i = 0, j = 0; i < a.length || j < b.length;) {
    if (i < a.length && j < b.length && a[i] === b[j]) { i++; j++; } else if (j < b.length && (i === a.length || table[i][j + 1] >= table[i + 1][j])) out.push(`+ ${b[j++]}`);
    else out.push(`- ${a[i++]}`);
  }
  return out;
}

/* 언어를 바꿔 뜬 화면에 남은 한글: 보드에서 온 글(이름의 첫 글자인 동그라미 글자 포함)과 언어 이름(보드 설정의 언어 고르기는
   언어마다 제 말로 씀: web/i18n.js 의 LANGS)을 지운 뒤에도 한글이 남은 줄을
   서버가 거절하며 준 글(서버 쪽 옮기기의 몫)로 풀리는 줄과 화면 글(이 쪽에서 못 옮긴 글)로 가름. 화면 글이 남으면 1 */
async function reportLang(head, started) {
  await writeFile(join(dir, 'head.json'), `${JSON.stringify(head.result, null, 1)}\n`);
  const hangul = /\p{Script=Hangul}/u;
  const pieces = texts => [...texts].filter(text => hangul.test(text)).sort((a, b) => b.length - a.length);
  const initials = [...head.texts].map(text => String.fromCodePoint(text.codePointAt(0) ?? 32));
  const board = pieces(new Set([...head.texts, ...initials, ...Object.values(LANGS)]));
  const server = pieces(head.serverTexts);
  const strip = (text, list) => list.reduce((rest, piece) => rest.split(piece).join(' '), text);
  const fromServer = [];
  const left = [];
  for (const [key, lines] of Object.entries(head.result)) {
    for (const line of lines) {
      const rest = strip(line.slice(line.indexOf(': ') + 2), board);
      if (!hangul.test(rest)) continue;
      (hangul.test(strip(rest, server)) ? left : fromServer).push(`${key} · ${line}`);
    }
  }
  const langs = new Set(Object.values(head.result).map(lines => lines[0]));
  if (fromServer.length) console.log(`서버가 준 글(서버 쪽에서 옮길 것) ${fromServer.length}줄:\n${fromServer.map(line => `  ${line}`).join('\n')}`);
  if (left.length) console.log(`화면 글 ${left.length}줄:\n${left.map(line => `  ${line}`).join('\n')}`);
  console.log(`\n언어 ${opts.lang}: 뜬 화면 ${Object.keys(head.result).length}개(${[...langs].join(' · ')}), 보드에서 온 한글 글 ${board.length}가지를 빼고 `
    + `한글이 남은 줄: 화면 글 ${left.length}줄 · 서버가 준 글 ${fromServer.length}줄, ${Math.round((Date.now() - started) / 1000)}초`);
  console.log(`콘솔 오류 · 실패한 요청 · 바깥 요청: ${head.problems.length}건`);
  head.problems.slice(0, 20).forEach(problem => console.log(`  ${problem}`));
  console.log(`결과: ${dir}`);
  return left.length ? 1 : 0;
}

/* ── 시작 ─────────────────────────────────────────────── */

const work = await mkdtemp(join(tmpdir(), 'openticket-screen-work-'));
// 결과 폴더: 이 도구가 만든 것만 못 돌린 때 지움(--out 으로 준 이미 있는 폴더는 그대로)
const madeOut = !opts.out || !existsSync(opts.out);
const dir = opts.out ?? await mkdtemp(join(tmpdir(), 'openticket-screen-text-'));

/* 뒷정리(한 번만): 남은 브라우저 · 서버를 끄고(3초 안에 안 꺼지면 SIGKILL, 5초까지 기다림) 작업 폴더를 지움. 못 돌린 때는 만든 결과 폴더도 */
let cleaning = null;
const cleanup = failed => (cleaning ??= (async () => {
  await Promise.all([...running].filter(proc => !ended(proc)).map(proc => {
    const exit = new Promise(done => proc.once('exit', done));
    proc.kill();
    const force = setTimeout(() => proc.kill('SIGKILL'), 3000);
    return Promise.race([exit, sleep(5000)]).finally(() => clearTimeout(force));
  }));
  await rm(work, { recursive: true, force: true, maxRetries: 3 });
  if (failed && madeOut) await rm(dir, { recursive: true, force: true, maxRetries: 3 });
})());
// 밖에서 끊겨도(Ctrl+C, 시간 초과로 죽이기) 같은 뒷정리 뒤 끝냄
for (const [signal, number] of [['SIGINT', 2], ['SIGTERM', 15]]) {
  process.once(signal, () => {
    console.error(`screen-text: ${signal} 로 끊김. 띄운 것을 끄고 임시 폴더를 지움`);
    cleanup(true).finally(() => process.exit(128 + number));
  });
}

let code = 2;
const DONE = Symbol('done');  // 언어를 바꿔 뜬 때: 견주기 없이 여기서 끝냄
try {
  const started = Date.now();
  await mkdir(dir, { recursive: true });
  const baseRoot = join(work, 'base-src');
  await mkdir(baseRoot);
  // 언어를 바꿔 뜰 때는 기준 판이 없어 보드도 지금 판의 명령으로
  if (!opts.lang) extract(opts.base, baseRoot);
  const maker = opts.lang ? ROOT : baseRoot;
  // 보드 둘(시연 · 빈 보드): 기준 판의 명령으로 한 번. 스킬 · 미리보기 · 훅은 깔지 않음
  const boards = { demo: join(work, 'boards/demo/openticket'), empty: join(work, 'boards/empty/openticket') };
  cli(maker, ['init', '--sample', '--no-skill', '--no-preview', '--no-hook', '--board', boards.demo]);
  cli(maker, ['init', '--no-skill', '--no-preview', '--no-hook', '--board', boards.empty]);
  const out = { dir, work };
  if (opts.lang) {
    code = await reportLang(await captureSide('head', ROOT, boards, out, opts.lang), started);
    throw DONE;
  }
  const base = await captureSide('base', baseRoot, boards, out);
  const head = await captureSide('head', ROOT, boards, out);
  await writeFile(join(dir, 'base.json'), `${JSON.stringify(base.result, null, 1)}\n`);
  await writeFile(join(dir, 'head.json'), `${JSON.stringify(head.result, null, 1)}\n`);

  const keys = [...new Set([...Object.keys(base.result), ...Object.keys(head.result)])];
  const changed = keys.filter(key => JSON.stringify(base.result[key]) !== JSON.stringify(head.result[key]));
  for (const key of changed) {
    console.log(`\n## ${key}`);
    console.log(diffLines(base.result[key] ?? [], head.result[key] ?? []).slice(0, 60).join('\n'));
  }
  const lines = side => Object.values(side.result).reduce((sum, list) => sum + list.length, 0);
  console.log(`\n기준 ${opts.base} · 지금 ${ROOT}`);
  console.log(`뜬 화면 ${keys.length}개(기준 ${lines(base)}줄 · 지금 ${lines(head)}줄), 다른 화면 ${changed.length}개, ${Math.round((Date.now() - started) / 1000)}초`);
  for (const [name, side] of [['기준', base], ['지금', head]]) {
    console.log(`${name} 판의 콘솔 오류 · 실패한 요청 · 바깥 요청: ${side.problems.length}건`);
    side.problems.slice(0, 20).forEach(problem => console.log(`  ${problem}`));
  }
  console.log(`결과: ${dir}`);
  code = changed.length ? 1 : 0;
} catch (error) {
  if (error !== DONE) console.error(`screen-text: ${error.message}`);
} finally {
  await cleanup(code === 2);
}
process.exit(code);
