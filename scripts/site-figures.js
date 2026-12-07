/* 안내서 그림 만들기: 제품 화면을 임시 보드에 띄워 그림 조각(HTML)과 그림 파일(WebP)을 site/ 에 씀.
   - 조각 site/figures/<언어>/<이름>.html: 보드 쪽의 칸 · 카드 · 새 카드 만들기 칸을 실제 화면에서 떼어 냄(id · 링크 · 접근성 이름은 뺌).
     안내서에서 제품 스타일(web/style.css)로 그려지고 밝게 · 어둡게를 따름. 그린 조각(people · local · settings)은 손으로 쓰고 여기서 건드리지 않음
   - 그림 파일 site/assets/img/<이름>-<언어>[-dark].webp: 시연 보드 전체(1280×800)와 티켓 상세 T-12(폭 1280, 작업 순서 상자 끝까지)를 밝게 · 어둡게 찍음
   - 공유 그림 site/assets/img/share.png(1200×630, 밝은 바탕): 영어 시연 보드 쪽 위에 마크와 이름 · 한 줄 소개 · 보드의 칸 둘을 짜서 찍음.
     그림 파일에는 글 조각(tEXt 등)이 없음(크롬이 찍은 PNG 그대로)
   - 보드는 임시 폴더에 만들어 46110 번대 포트로 띄움(저장소의 보드와 4519 는 건드리지 않음). 끝나면 서버 · 크롬을 끄고 폴더를 지움
   - 머리 없는 크롬을 DevTools 프로토콜로 다룸(의존성 없음, Node 의 WebSocket). 크롬 자리는 환경 변수 CHROME, 없으면 macOS 의 Google Chrome
   실행: node scripts/site-figures.js (30초 안팎). 공유 그림만: node scripts/site-figures.js share (3초 안팎, 나머지 그림은 그대로 둠) */
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHARE_IMAGE, TAGLINE } from '../site/pages.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli/main.js');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const LANGS = ['en', 'ko'];
const QUALITY = 82;
const SHARE_ONLY = process.argv[2] === 'share';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const started = performance.now();
const work = mkdtempSync(join(tmpdir(), 'site-figures-'));
const children = [];

/* 이 대화 · 이 저장소의 대화 번호가 섞이지 않게 뺀 환경 */
const env = { ...process.env };
for (const key of ['CLAUDE_CODE_SESSION_ID', 'OPENTICKET_SESSION', 'CLAUDE_PROJECT_DIR']) delete env[key];
const ot = (cwd, ...args) => execFileSync(process.execPath, [CLI, ...args], { cwd, env, encoding: 'utf8' });

/* 보드 하나를 만들어 띄우고 주소를 돌려줌(서버가 찍는 첫 줄에서). 프로젝트 폴더 이름은 꼬리말에 보이므로 흔한 이름으로 */
async function board(name, lang, port, sample) {
  const dir = join(work, name, 'my-project');
  mkdirSync(dir, { recursive: true });
  ot(dir, 'init', '--lang', lang, '--no-skill', '--no-preview', '--no-hook', ...(sample ? ['--sample'] : []));
  const server = spawn(process.execPath, [CLI, 'serve', '--port', String(port)], { cwd: dir, env, stdio: ['ignore', 'pipe', 'inherit'] });
  children.push(server);
  const url = await new Promise((resolve, reject) => {
    server.stdout.on('data', chunk => { const m = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/); if (m) resolve(m[0]); });
    server.on('exit', code => reject(new Error(`${name} 서버가 멈춤(${code})`)));
  });
  return { dir, url };
}

/* 크롬을 띄우고 첫 탭에 붙음: send(메서드, 값) */
async function browser() {
  if (!existsSync(CHROME)) throw new Error(`크롬이 없음: ${CHROME} (환경 변수 CHROME 으로 자리를 주세요)`);
  const profile = join(work, 'chrome');
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--force-color-profile=srgb', 'about:blank'], { stdio: 'ignore' });
  children.push(chrome);
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100);
  const port = readFileSync(portFile, 'utf8').split('\n')[0];
  let page;
  for (let i = 0; i < 50 && !page; i++) {
    page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(target => target.type === 'page');
    if (!page) await sleep(100);
  }
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(resolve => socket.addEventListener('open', resolve, { once: true }));
  let id = 0;
  const waiting = new Map();
  socket.addEventListener('message', message => {
    const data = JSON.parse(message.data);
    if (data.id && waiting.has(data.id)) { waiting.get(data.id)(data); waiting.delete(data.id); }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const n = ++id;
    waiting.set(n, data => (data.error ? reject(new Error(`${method}: ${data.error.message}`)) : resolve(data.result)));
    socket.send(JSON.stringify({ id: n, method, params }));
  });
  await send('Page.enable');
  await send('Runtime.enable');
  return { send, close: () => socket.close() };
}

/* 쪽에서 식을 돌려 값을 받음 */
async function run(b, expression) {
  const r = await b.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(`${r.exceptionDetails.text} ${r.exceptionDetails.exception?.description ?? ''}`);
  return r.result.value;
}

/* 쪽 열기: 폭 · 높이 · 밝기. 처음 화면 안내는 본 것으로 두고, 글꼴과 그려질 것을 기다림 */
async function open(b, url, { width = 1280, height = 800, scheme = 'light', ready = '.card, .add-line, .detail, main' } = {}) {
  await b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
  await b.send('Page.navigate', { url });
  await sleep(300);
  await run(b, "localStorage.setItem('openticket.tour', 'done')");
  await b.send('Page.navigate', { url });
  for (let i = 0; i < 100; i++) {
    if (await run(b, `document.readyState === 'complete' && Boolean(document.querySelector(${JSON.stringify(ready)}))`)) break;
    await sleep(100);
  }
  await run(b, 'document.fonts.ready.then(() => true)');
  await sleep(500);
}

/* 밝기만 바꿔 다시 그려지기를 기다림 */
async function scheme(b, value) {
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
  await sleep(400);
}

/* 지금 화면을 WebP 로 */
async function shoot(b, file, { width, height }) {
  const shot = await b.send('Page.captureScreenshot', { format: 'webp', quality: QUALITY, clip: { x: 0, y: 0, width, height, scale: 1 } });
  writeFileSync(file, Buffer.from(shot.data, 'base64'));
}

/* 조각 떼기(쪽 안에서 돎): 고른 값(체크 · 입력 글)은 속성으로 옮기고, id · 링크 · 접근성 이름 · 이벤트에 쓰는 표시는 뺌 */
const SNAPSHOT = `(selectors) => selectors.map(selector => {
  const node = document.querySelector(selector);
  if (!node) throw new Error('없음: ' + selector);
  for (const input of node.querySelectorAll('input')) {
    if (input.checked) input.setAttribute('checked', ''); else input.removeAttribute('checked');
    if (input.type === 'text') input.setAttribute('value', input.value);
  }
  const copy = node.cloneNode(true);
  const drop = /^(id|for|href|tabindex|title|role|name|autocomplete|draggable|aria-.*|data-t.*)$/;
  for (const el of [copy, ...copy.querySelectorAll('*')]) {
    for (const attr of [...el.attributes]) if (drop.test(attr.name)) el.removeAttribute(attr.name);
  }
  return copy.outerHTML.replace(/\\n\\s*/g, '');
}).join('')`;
const snapshot = (b, ...selectors) => run(b, `(${SNAPSHOT})(${JSON.stringify(selectors)})`);

/* 공유 그림 짜기(쪽 안에서 돎): 보드 쪽의 내용을 감추고 1200×630 판을 얹음. 색 · 글꼴 · 모양은 제품 화면의 스타일(style.css) 그대로.
   왼쪽 위는 맨 위 막대의 이름(.brand, 마크 + Open ticket)을 30px 로, 왼쪽 아래는 한 줄 소개(60px · 700),
   오른쪽은 바탕색 판 위에 보드의 '하는 중' · '사람 확인' 칸(칸 폭 300px, 판과 칸은 오른쪽 · 아래 끝 밖으로 이어짐).
   보드 쪽의 보안 정책이 style 요소를 막고 style 속성만 받아서 모양은 속성으로 줌 */
const SHARE = `(tagline) => {
  const board = document.querySelector('.board').cloneNode(true);
  board.removeAttribute('id');
  for (const column of board.querySelectorAll('.column')) if (!['doing', 'review'].includes(column.dataset.status)) column.remove();
  board.setAttribute('style', 'min-height:620px;margin:0;padding:20px 16px 0;overflow:visible;grid-auto-columns:300px;gap:10px');
  const stage = document.createElement('div');
  stage.setAttribute('style', 'position:relative;width:1200px;height:630px;overflow:hidden;background:var(--brand-surface)');
  stage.innerHTML = '<span class="brand" style="position:absolute;left:64px;top:62px;font-size:30px;--mark-h:calc(30px / .825)"><span class="brand-mark"></span>Open ticket</span>'
    + '<p style="position:absolute;left:64px;bottom:60px;width:500px;margin:0;font-size:60px;font-weight:700;line-height:1.06;letter-spacing:-.04em"></p>'
    + '<div style="position:absolute;left:558px;top:60px;width:700px;height:700px;border:1px solid var(--brand-line);border-radius:var(--brand-radius-lg);background:var(--brand-bg)"></div>';
  stage.querySelector('p').textContent = tagline;
  stage.lastElementChild.append(board);
  for (const node of document.body.children) node.style.display = 'none';
  document.body.append(stage);
  document.documentElement.style.cssText = 'overflow:hidden;scrollbar-gutter:auto';
  return board.querySelectorAll('.column').length;
}`;

const figures = (lang, name, html) => {
  const dir = join(ROOT, 'site/figures', lang);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${name}.html`), `${html}\n`);
};
const image = (lang, name, dark) => join(ROOT, 'site/assets/img', `${name}-${lang}${dark ? '-dark' : ''}.webp`);

try {
  mkdirSync(join(ROOT, 'site/assets/img'), { recursive: true });
  const b = await browser();
  let port = 46110;
  for (const lang of SHARE_ONLY ? [] : LANGS) {
    const demo = await board(`demo-${lang}`, lang, port++, true);
    const empty = await board(`empty-${lang}`, lang, port++, false);

    // 시연 보드 전체와 티켓 상세: 밝게 · 어둡게 찍음. 상세는 작업 순서 상자의 끝까지(아래 여백 12px, 다음 상자와의 틈 18px 안이라 그 윗테가 걸리지 않음)
    for (const [name, url, size] of [['board', `${demo.url}/`, { width: 1280, height: 800 }], ['detail', `${demo.url}/detail.html?id=T-12`, { width: 1280, height: 1400 }]]) {
      await open(b, url, size);
      if (name === 'detail') size.height = await run(b, `Math.ceil([...document.querySelectorAll('h2, h3')].find(h => /작업 순서|Steps/.test(h.textContent)).closest('section, .box, article').getBoundingClientRect().bottom + 12)`);
      await shoot(b, image(lang, name, false), size);
      await scheme(b, 'dark');
      await shoot(b, image(lang, name, true), size);
    }

    // 첫 쪽의 보드: 칸 넷과 카드 여섯(꼬리표 · 핀 그대로)
    await open(b, `${demo.url}/`);
    figures(lang, 'board', await snapshot(b, '.board'));

    // 카드 두 장: 서버 개발자가 T-15 에 댓글을 남겨(안 읽음 핀) 내가 보는 T-12 와 나란히
    ot(demo.dir, 'comment', 'T-15', lang === 'ko' ? '시험 결과를 붙였어요' : 'I attached the test results', '--note', '--to', 'me', '--as', 'server');
    await open(b, `${demo.url}/`);
    figures(lang, 'two-cards', await snapshot(b, '.card[data-id="T-12"]', '.card[data-id="T-15"]'));

    // 빈 보드: 첫 칸 끝의 '+ 카드 만들기' 줄과, 눌러서 펼친 칸(담당 '나') → AI 칩을 고른 맡기기 칸
    await open(b, `${empty.url}/`, { ready: '.add-line' });
    const closed = await snapshot(b, '.column');
    await run(b, "document.querySelector('.add-line').click(), true");
    await sleep(300);
    figures(lang, 'add-form', closed + await snapshot(b, '.column'));
    await run(b, "document.querySelector('.add-owner input[value=\"ai\"]').click(), true");
    await sleep(400);
    figures(lang, 'hand-over', await snapshot(b, '.add-form'));
  }

  // 공유 그림: 영어 시연 보드(한 줄 소개가 영어)를 1200×630 으로 열어 판을 짜고 PNG 로 찍음
  const demo = await board('share', 'en', port++, true);
  await open(b, `${demo.url}/`, { width: 1200, height: 630 });
  if (await run(b, `(${SHARE})(${JSON.stringify(TAGLINE)})`) !== 2) throw new Error('공유 그림: 보드의 칸 둘(doing · review)을 못 찾음');
  await run(b, 'document.fonts.ready.then(() => true)');
  await sleep(300);
  const shot = await b.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1200, height: 630, scale: 1 } });
  writeFileSync(join(ROOT, 'site', SHARE_IMAGE), Buffer.from(shot.data, 'base64'));
  b.close();
  const made = SHARE_ONLY ? '' : `조각 ${LANGS.length * 4}개, 그림 파일 ${LANGS.length * 4}개, `;
  console.log(`안내서 그림: ${made}공유 그림 1개 → site/ (${((performance.now() - started) / 1000).toFixed(1)}초)`);
} finally {
  for (const child of children) child.kill();
  await sleep(300);
  rmSync(work, { recursive: true, force: true });
}
