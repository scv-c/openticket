/* 화면 글 견주기: 기준 판(git 가지, 기본 origin/main)과 지금 판(이 작업 폴더)의 화면을 같은 보드 · 같은 시각으로 띄워
   보이는 글을 떠서 견줌. 화면 글을 언어 묶음으로 옮기는 동안 한국어 화면이 한 글자도 안 바뀌었는지 보는 도구(바깥 꾸러미 없음).
     node scripts/screen-text.js [--base <git 가지>] [--out <폴더>] [--chrome <경로>] [--dark]
   - 뜨는 것: 보이는 글(글 마디마다 한 줄), 숨은 글, aria-label · title · placeholder · alt, ::before · ::after 의 글(빈 목록 글),
     쪽 제목, <html lang>. 글 마디만 보므로 글을 <span> 으로 감싸도 같고, 글자 · 차례 · 보이고 숨음이 바뀌면 다름
   - 보드 둘(시연 보드 · 빈 보드)은 기준 판의 명령으로 한 번 만들고, 판마다 그 복사본을 그 판의 서버로 띄움(빈 포트, 4518 · 4519 를 쓰지 않음)
   - 브라우저는 창 없는 Chrome: 판마다 새 프로필(처음 열면 뜨는 화면 안내가 같게), 시계 고정(2026-12-03 11:05 KST), 시간대 Asia/Seoul
   - 1280 · 480px 에서 네 화면 · 보드 설정 쪽 · 연결 창, 1280px 에서 화면 안내(장마다) · 내 차례 · 댓글 묶음을 뜸. 480px 은 그림도 남김
   - 결과: <out>/base.json · head.json, <out>/base/*.png · head/*.png(눈으로 나란히 견줌). 콘솔 오류 · 실패한 요청 · 바깥 요청은 판마다 셈
   - 종료: 0 같음, 1 다름(다른 줄을 찍음), 2 못 돌림, 끊기면(SIGINT · SIGTERM) 130 · 143.
     못 돌리거나 끊기면 띄운 브라우저 · 서버를 끄고 임시 폴더와 스스로 만든 결과 폴더를 지움(SIGKILL 로 죽이면 남을 수 있음) */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const { values: opts } = parseArgs({ options: {
  base: { type: 'string', default: 'origin/main' }, out: { type: 'string' }, chrome: { type: 'string' }, dark: { type: 'boolean' },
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

/* 탭 하나: 열기 · 기다리기 · 누르기 · 뜨기 · 그림. 콘솔 오류 · 실패한 요청 · 바깥 요청은 problems 에 모음 */
async function openTab(browser, origin, problems) {
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => browser.send(method, params, sessionId);
  let state = '';
  const waiters = new Set();
  browser.listeners.add(({ method, params, sessionId: from }) => {
    if (from !== sessionId) return;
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
  return { origin, stop: () => (proc.kill('SIGTERM'), Promise.race([exited, sleep(5000)])) };
}

/* 기준 판: git 가지의 package.json · src · web 만 풀어 둠(가지 이름이 - 로 시작해도 옵션으로 읽지 않게 --end-of-options) */
function extract(ref, dir) {
  const archive = spawnSync('git', ['-C', ROOT, 'archive', '--format=tar', '--end-of-options', ref, 'package.json', 'src', 'web'], { maxBuffer: 1 << 28 });
  if (archive.status !== 0) throw new Error(`git archive ${ref} 실패: ${archive.stderr}`);
  const untar = spawnSync('tar', ['-x', '-C', dir], { input: archive.stdout });
  if (untar.status !== 0) throw new Error(`tar 실패: ${untar.stderr}`);
}

/* ── 뜨는 차례: 판 하나 ────────────────────────────────── */

async function captureSide(side, root, boards, out) {
  const result = {};
  const problems = [];
  const servers = {};
  let browser = null;
  try {
    // 보드 복사본은 두 판이 같은 자리에(꼬리말에 보드의 절대 경로가 보여서): 판을 하나씩 돌리고 판마다 새로 복사
    for (const [name, template] of Object.entries(boards)) {
      const copy = join(out.work, 'run', name, 'openticket');
      await rm(copy, { recursive: true, force: true });
      await cp(template, copy, { recursive: true });
      servers[name] = await serve(root, copy);
    }
    browser = await launchChrome(join(out.work, side, 'profile'));
    let origin = '';
    const tab = await openTab(browser, () => origin, problems);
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
    }
  } finally {
    await browser?.close();
    await Promise.all(Object.values(servers).map(server => server.stop()));
  }
  return { result, problems };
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
try {
  const started = Date.now();
  await mkdir(dir, { recursive: true });
  const baseRoot = join(work, 'base-src');
  await mkdir(baseRoot);
  extract(opts.base, baseRoot);
  // 보드 둘(시연 · 빈 보드): 기준 판의 명령으로 한 번. 스킬 · 미리보기 · 훅은 깔지 않음
  const boards = { demo: join(work, 'boards/demo/openticket'), empty: join(work, 'boards/empty/openticket') };
  cli(baseRoot, ['init', '--sample', '--no-skill', '--no-preview', '--no-hook', '--board', boards.demo]);
  cli(baseRoot, ['init', '--no-skill', '--no-preview', '--no-hook', '--board', boards.empty]);
  const out = { dir, work };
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
  console.error(`screen-text: ${error.message}`);
} finally {
  await cleanup(code === 2);
}
process.exit(code);
