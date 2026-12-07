import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync, realpathSync, utimesSync, writeFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { COMMAND } from '../src/server/server.js';
import { pngOf, tempDir, writeListeners } from './helpers.js';

// 명령 출력의 기준: 시연 보드 · 새 보드에서 명령마다 표준 출력 · 표준 오류 · 종료 코드를 차례로 모아 test/fixtures/<언어>-output.txt 와 견줌.
// 각본은 하나, 언어마다 한 판: 한국어 판(ko-output.txt)은 언어를 고르지 않은 보드. 다른 언어 판은 언어를 아직 모르는 명령(새 보드 · 보드 밖)에
// --lang 을 붙이고, 각본이 지어 넣는 값을 WORDS 의 그 언어 글로 바꿈. 글을 언어 묶음으로 옮겨도 한국어 보드의 출력은 한 글자도 안 바뀌어야 함.
// 시계는 고정(fixed-clock.js), 임시 폴더 · 이 도구를 부르는 명령 · 포트는 <tmp> · <command> · <port> 로 바꿔 견줌.
// 글을 일부러 바꾸는 일만 기준 파일을 다시 씀: OPENTICKET_WRITE_BASELINE=1 node --test test/ko-output.test.js
// (한 언어만 다시 쓰려면 시험 이름으로 고름: --test-name-pattern=영어)
const MAIN = fileURLToPath(new URL('../src/cli/main.js', import.meta.url));
const REPO = dirname(dirname(dirname(MAIN)));
const CLOCK = pathToFileURL(fileURLToPath(new URL('./fixed-clock.js', import.meta.url))).href;
const NOW = '2026-12-03T11:30:00+09:00';
const ENV = {
  ...process.env, TZ: 'Asia/Seoul', LANG: 'ko_KR.UTF-8', LC_ALL: '', LC_MESSAGES: '', OPENTICKET_TEST_NOW: NOW,
  CLAUDE_CODE_SESSION_ID: '', CLAUDE_PROJECT_DIR: '', OPENTICKET_ALLOW_DELIVERY: '',
};
// 각본이 지어 넣는 값(넣는 파일 · 제목 · 댓글 · 이름)의 다른 언어 글: 한국어 값 → 그 언어 값. 한글이 든 값이 표에 없으면 시험이 멈춤
const WORDS = {
  en: {
    '할 일': 'To do', '진행 중': 'Doing', '검토': 'In review', '끝남': 'Done',
    '버튼 모양': 'Button shape', 'T-13 이 기다려요': 'T-13 is waiting',
    '둥근 버튼': 'Round button', '모서리를 둥글게': 'Round the corners', '다른 화면과 달라 보임': 'Looks different from other screens',
    '각진 버튼': 'Square button', '지금 모양 그대로': 'Keep the current shape', '딱딱해 보임': 'Looks stiff',
    '알림 설정': 'Notification settings', '알림을 끄고 켜는 화면': 'Screen to turn notifications on and off',
    '알림 화면 그리기': 'Draw the notification screen', '첫 화면': 'First screen', '끄기 단추': 'Off button', '틀린 초안': 'Broken draft', '글만': 'Text only',
    '# 내 앱\n\n## 할 일\n- [ ] 로그인 화면\n- [x] 가입 화면\n': '# My app\n\n## To do\n- [ ] Login screen\n- [x] Sign-up screen\n', '# 옛 앱\n': '# Old app\n',
    '디자인': 'Design', '디자이너': 'Designer', '서기': 'Blogger', '화면을 그림': 'Draws the screens', '로그인 기획을 맡음': 'Owns the login plan',
    '안녕': 'Hello', '버튼 다듬기': 'Polish the button', '버튼 글을 줄임': 'Shortened the button text', '버튼 글 줄이기': 'Shorten the button text',
    '360px 에서 한 줄': 'One line at 360px', '이 정도면 될까요?': 'Is this good enough?', '좋아요': 'Sounds good', '말투 좋아요': 'The tone is fine',
    '만료 시험을 더 해 주세요': 'Please test expiry more', '버튼 글도요': 'The button text too',
  },
};

// 명령 하나: 고정한 시계로 띄우고 끝나면 {code, stdout, stderr}. input 은 표준 입력, session 은 CLAUDE_CODE_SESSION_ID.
// 20초 안에 안 끝나면 끊음(서버는 시험이 끝낼 때까지 둠)
function start(cwd, args, { input = '', session = '', keep = false } = {}) {
  const child = spawn(process.execPath, ['--import', CLOCK, MAIN, ...args], { cwd, env: { ...ENV, CLAUDE_CODE_SESSION_ID: session } });
  const out = { stdout: '', stderr: '' };
  child.stdout.setEncoding('utf8').on('data', (chunk) => (out.stdout += chunk));
  child.stderr.setEncoding('utf8').on('data', (chunk) => (out.stderr += chunk));
  child.stdin.end(input);
  const timer = keep ? null : setTimeout(() => child.kill(), 20_000);
  const done = new Promise((resolve) => child.on('close', (code) => {
    clearTimeout(timer);
    resolve({ code: code ?? 'killed', ...out });
  }));
  return { child, out, done };
}

// 한 언어의 각본을 돌려 그 언어의 기준 파일과 견줌
async function matchesBaseline(lang) {
  const baseline = fileURLToPath(new URL(`./fixtures/${lang}-output.txt`, import.meta.url));
  // 한국어 판은 각본의 값 그대로, 다른 언어 판은 한글이 든 값을 WORDS 의 글로. --lang 은 다른 언어 판에만
  const say = (text) => (lang === 'ko' || !/\p{Script=Hangul}/u.test(text) ? text : WORDS[lang][text] ?? assert.fail(`WORDS.${lang} 에 없는 값: ${text}`));
  const langFlag = lang === 'ko' ? [] : ['--lang', lang];
  const tmp = await tempDir();
  const roots = [realpathSync(tmp), tmp];
  const normalize = (text) => [[COMMAND, '<command>'], [REPO, '<repo>'], ...roots.map((root) => [root, '<tmp>'])]
    .reduce((acc, [from, to]) => acc.replaceAll(from, to), text).replace(/http:\/\/127\.0\.0\.1:\d+/g, 'http://127.0.0.1:<port>');
  const blocks = [];
  // 명령 한 덩어리: ▶ 인자, 표준 출력, 표준 오류(줄마다 '! '), 0 이 아니면 '= 종료 코드'
  const record = (args, { code, stdout, stderr }) => {
    const lines = [`▶ ${args.join(' ')}`];
    if (stdout) lines.push(stdout.replace(/\n$/, ''));
    if (stderr) lines.push(...stderr.replace(/\n$/, '').split('\n').map((line) => `! ${line}`));
    if (code) lines.push(`= ${code}`);
    blocks.push(normalize(lines.join('\n')));
  };
  const run = async (cwd, args, options) => {
    const local = args.map(say);
    record(local, await start(cwd, local, options).done);
  };
  // 보드를 안 바꾸는 명령 여럿은 넷씩 함께 돌리고 차례대로 적음(쓰기는 run 으로 하나씩). 한꺼번에 많이 띄우면 같이 도는 다른 시험의 시간이 밀림
  const runAll = async (cwd, list) => {
    for (let i = 0; i < list.length; i += 4) {
      const group = list.slice(i, i + 4).map((args) => args.map(say));
      (await Promise.all(group.map((args) => start(cwd, args).done))).forEach((result, j) => record(group[j], result));
    }
  };

  // 넣을 것: 프로젝트 밖에 둠(survey 가 읽지 않게)
  const inputs = join(tmp, 'inputs');
  await mkdir(inputs);
  const input = (name, data) => {
    writeFileSync(join(inputs, name), typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data, (key, value) => (typeof value === 'string' ? say(value) : value)));
    return join(inputs, name);
  };
  const column = (id, name, kind = id) => ({ id, name, kind });
  const twoColumns = input('two-columns.json', { statuses: [column('todo', '할 일'), column('done', '끝남')] });
  const renamed = input('renamed.json', { statuses: [column('todo', '할 일'), column('doing', '진행 중'), column('review', '검토'), column('done', '끝남')] });
  const decision = input('decision.json', {
    ask: '버튼 모양', note: 'T-13 이 기다려요',
    options: [{ key: 'A', name: '둥근 버튼', what: '모서리를 둥글게', risk: '다른 화면과 달라 보임', recommended: true }, { key: 'B', name: '각진 버튼', what: '지금 모양 그대로', risk: '딱딱해 보임' }],
  });
  const drafts = input('drafts.json', [
    { ref: 'f1', level: 'feature', title: '알림 설정', parent: 'T-1', start: '2026-12-07', due: '2026-12-09', summary: '알림을 끄고 켜는 화면' },
    { ref: 't1', level: 'task', title: '알림 화면 그리기', parent: 'f1', owner: 'plan', status: 'doing', steps: [{ text: '첫 화면', done: true }, { text: '끄기 단추', done: false }] },
  ]);
  const badDrafts = input('bad-drafts.json', [{ ref: 'x', level: 'task', title: '틀린 초안', steps: ['글만'] }]);
  const shot = input('shot.png', pngOf(4, 4, () => [10, 120, 200, 255]));

  // 시연 보드(init --sample): 읽기 · 틀린 명령 · 쓰기 · 다시 읽기
  const app = join(tmp, 'myapp');
  await mkdir(app);
  await writeFile(join(app, 'README.md'), say('# 내 앱\n\n## 할 일\n- [ ] 로그인 화면\n- [x] 가입 화면\n'));
  utimesSync(join(app, 'README.md'), new Date(NOW), new Date(NOW));
  await run(app, ['init', '--sample', ...langFlag]);
  await run(app, ['init']);
  // 읽기와 틀린 명령(아무것도 안 씀)
  await runAll(app, [
    ['--help'], ['list'], ['list', '--status', 'review'], ['list', '--archived'], ['show', 'T-12'], ['show', 'T-15'], ['show', 'T-14'],
    ['turn'], ['turn', '--as', 'plan', '--all'], ['people'], ['config'], ['events'],
    ['draw', 'board', '--format', 'text'], ['draw', 'board', '--format', 'md'], ['draw', 'ticket', 'T-12', '--format', 'html'], ['draw', 'ticket', 'T-12', '--format', 'text'],
    ['draw', 'turn', '--format', 'text'], ['draw', 'gantt', '--format', 'text'], ['doctor'], ['survey'],
    ['show', 'T-99'], ['show', 'xyz'], ['move', 'T-12', 'nowhere'],
    ['list', '--status', 'QA'], ['list', '--owner', 'ghost'], ['list', '--level', 'story'], ['list', '--parent', 'T-99'],
    ['people', 'add', 'Design', '디자인'], ['config', '--from', twoColumns], ['url'],
    ['frobnicate'], ['comment', 'T-12', '안녕'], ['new'], ['move', 'T-13', 'review', '--as', 'web'], ['step', 'T-12', 'done', '9'],
  ]);
  // 쓰기(차례대로)
  for (const args of [
    ['new', 'task', '버튼 다듬기', '--parent', 'T-10', '--owner', 'web', '--start', '2026-12-06', '--due', '2026-12-09'],
    ['set', 'T-16', '--due', '2026-12-11'], ['set', 'T-16', '--summary', '버튼 글을 줄임', '--as', 'web'],
    ['step', 'T-16', 'add', '버튼 글 줄이기', '--as', 'web'], ['step', 'T-16', 'done', '1', '--as', 'web'], ['check', 'T-16', '360px 에서 한 줄', '--as', 'web'],
    ['move', 'T-16', 'doing', '--as', 'web'], ['comment', 'T-16', '이 정도면 될까요?', '--ask', '--to', 'me', '--as', 'web'], ['comment', 'T-16', '좋아요', '--note', '--to', 'web'],
    ['answer', 'T-12', '4', '말투 좋아요', '--as', 'plan'], ['decide', 'T-12', 'A', '--as', 'plan'], ['set', 'T-13', '--owner', 'server'],
    ['move', 'T-15', 'doing', '--reason', '만료 시험을 더 해 주세요'], ['move', 'T-15', 'review', '--as', 'server'], ['move', 'T-15', 'done'],
    ['move', 'T-11', 'review', '--as', 'plan', '--confirm', 'evidenceForReview'],
    ['ask', 'T-16', '--from', decision, '--as', 'web'], ['move', 'T-16', 'done', '--as', 'web'],
    ['set', 'T-14', '--archived'], ['list', '--archived'], ['set', 'T-14', '--no-archived'],
    ['people', 'add', 'design', '디자인', '--about', '화면을 그림', '--as', 'plan'], ['people', 'rename', 'design', '디자이너', '--as', 'plan'],
    ['people', 'host', 'design', 'plan', '--as', 'plan'], ['people', 'harness', 'design', 'researcher-agent', '--as', 'plan'],
    ['people', 'about', 'plan', '로그인 기획을 맡음', '--as', 'plan'], ['people', 'add', 'writer', '서기', '--as', 'plan'], ['people'],
    ['people', 'rename', 'design', '디자이너', '--as', 'plan'], ['people', 'remove', 'design', '--to', 'plan', '--as', 'plan'], ['people', 'remove', 'writer', '--to', 'plan', '--as', 'plan'],
    ['config', '--approve-done', 'notify'], ['config', '--from', renamed], ['config'],
    ['attach', 'T-16', shot, '--as', 'web'], ['webp', shot],
    ['import', '--from', drafts, '--dry-run', '--as', 'plan'], ['import', '--from', drafts, '--as', 'plan'], ['import', '--from', badDrafts, '--as', 'plan'],
  ]) await run(app, args);
  await runAll(app, [
    ['events'], ['turn'], ['turn', '--as', 'web', '--all'], ['list'], ['show', 'T-16'], ['show', 'T-12'], ['doctor'],
    ['draw', 'board', '--format', 'text'], ['draw', 'gantt', '--format', 'text'],
  ]);

  // 훅 글: 세션 없이, 그리고 기획자로 듣는 세션에서. 그 뒤 people 의 듣는 중
  await run(app, ['hook', 'prompt'], { input: '{}' });
  await writeListeners(join(app, 'openticket'), [{ session: 'S-plan', as: 'plan', mode: 'once', state: 'listening', since: '2026-12-03T11:29:00+09:00' }]);
  await run(app, ['hook', 'prompt'], { input: JSON.stringify({ session_id: 'S-plan' }) });
  await run(app, ['people']);

  // 서버를 띄우고: 주소, 역할 줄과 맺는 줄, 기다리다 깨는 줄(그 역할 몫으로 쌓인 글과 함께), 가리키기, 점검, 이중으로 띄우기, 기록.
  // 기다리기와 댓글은 어느 쪽이 먼저 닿아도 같은 줄(댓글이 먼저면 다시 걸 때 바로 받음)
  const served = start(app, ['serve', '--port', '0'], { keep: true });
  await new Promise((resolve) => served.child.stdout.on('data', () => served.out.stdout.includes('\n') && resolve()));
  record(['serve', '--port', '0'], { code: 0, stdout: served.out.stdout, stderr: served.out.stderr });
  try {
    await run(app, ['url'], { session: 'S-1' });
    await run(app, ['wait', '--as', 'plan'], { session: 'S-plan2' });
    const waiting = start(app, ['wait', '--as', 'plan'], { session: 'S-plan2' });
    await run(app, ['comment', 'T-12', '버튼 글도요', '--ask', '--to', 'plan']);
    record(['wait', '--as', 'plan'], await waiting.done);
    await run(app, ['point', 'T-12', '--as', 'plan'], { session: 'S-plan2' });
    await run(app, ['doctor']);
    await run(app, ['serve']);
    await run(app, ['events', '--ticket', 'T-12']);
  } finally {
    served.child.kill('SIGTERM');
    await served.done;
  }

  // 새 보드: 문서가 있는 진행 중인 프로젝트, 빈 프로젝트, 보드 밖
  const ongoing = join(tmp, 'ongoing');
  await mkdir(ongoing);
  await writeFile(join(ongoing, 'README.md'), say('# 옛 앱\n'));
  await run(ongoing, ['init', '--no-skill', '--no-preview', '--no-hook', ...langFlag]);
  await runAll(ongoing, [['people'], ['config'], ['list'], ['turn'], ['events'], ['draw', 'board', '--format', 'text']]);
  await run(ongoing, ['hook', 'prompt'], { input: '{}' });
  const fresh = join(tmp, 'fresh');
  await mkdir(fresh);
  await run(fresh, ['init', '--no-skill', '--no-preview', '--no-hook', ...langFlag]);
  const outside = join(tmp, 'outside');
  await mkdir(outside);
  await run(outside, ['list', ...langFlag]);
  await run(outside, ['hook', 'prompt'], { input: '{}' });

  const actual = `${blocks.join('\n')}\n`;
  if (process.env.OPENTICKET_WRITE_BASELINE === '1') writeFileSync(baseline, actual);
  const split = (text) => text.split(/\n(?=▶ )/);
  const expected = split(readFileSync(baseline, 'utf8'));
  const got = split(actual);
  for (let i = 0; i < Math.max(expected.length, got.length); i++) assert.equal(got[i], expected[i], `${i + 1}번째 덩어리: ${(got[i] ?? expected[i]).split('\n')[0]}`);
}

test('한국어 보드의 명령 출력이 기준 파일과 같음(글을 옮겨도 그대로)', { timeout: 120_000 }, () => matchesBaseline('ko'));
test('영어 보드의 명령 출력이 기준 파일과 같음', { timeout: 120_000 }, () => matchesBaseline('en'));
