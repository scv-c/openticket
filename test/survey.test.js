import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tempDir } from './helpers.js';

// survey: 프로젝트를 읽기만 해서 폴더 · 문서 · git 이력을 한 묶음으로. 보드 · 숨은 · 빌드 폴더와 코드의 내용은 안 봄
const MAIN = fileURLToPath(new URL('../src/cli/main.js', import.meta.url));
const ENV = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
const cli = (cwd, ...args) => execFileSync(process.execPath, [MAIN, ...args], { cwd, encoding: 'utf8', env: ENV });

// 작은 가짜 프로젝트: 문서 둘, 코드 셋, 두 주에 걸친 커밋 넷, 안 합친 브랜치 하나, 꼬리표 하나, 커밋 안 한 변경 둘
const project = await tempDir('openticket-survey-');
const git = (...args) => execFileSync('git', args, { cwd: project, env: ENV, encoding: 'utf8' });
const put = (path, text) => {
  mkdirSync(join(project, path, '..'), { recursive: true });
  writeFileSync(join(project, path), text);
};
const commit = (date, subject, files) => {
  for (const [path, text] of Object.entries(files)) put(path, text);
  git('add', '-A');
  execFileSync('git', ['commit', '-q', '-m', subject], { cwd: project, env: { ...ENV, GIT_AUTHOR_DATE: `${date}T10:00:00+09:00`, GIT_COMMITTER_DATE: `${date}T10:00:00+09:00` } });
};
git('init', '-q', '-b', 'main');
put('.gitignore', 'node_modules/\n');
put('node_modules/x/README.md', '# 남의 꾸러미\n- [ ] 안 보여야 함\n');
commit('2026-11-02', 'feat: 첫 화면', {
  'README.md': '# 가게 앱\n## 할 일\n- 결제 붙이기\n- [ ] 영수증 메일\n## 쓰는 법\n```bash\n# 코드 블록의 주석은 제목이 아님\nnpm start\n```\n',
  'src/app.js': '// TODO: 코드 안의 할 일은 안 읽음\n',
});
commit('2026-11-04', 'feat: 로그인', { 'src/login.js': 'x', 'docs/plan.md': '# 계획\n- [x] 로그인\n- 장바구니\nTODO: 쿠폰\n## 다른 절\n- 이건 할 일이 아님\n' });
commit('2026-11-11', 'fix: 로그인 오류', { 'src/login.js': 'y' });
commit('2026-11-12', 'docs: 계획 고침', { 'docs/plan.md': '# 계획\n- [x] 로그인\n- 장바구니\nTODO: 쿠폰\n', 'docs/회의록.md': '# 회의\n- [ ] 다음 회의 잡기\n' });
git('tag', 'v0.1');
git('checkout', '-q', '-b', 'cart');
commit('2026-11-13', 'feat: 장바구니 시작', { 'src/cart.js': 'z' });
git('checkout', '-q', 'main');
put('src/app.js', 'changed');
put('src/pay.js', 'new');
cli(project, 'init', '--no-skill', '--no-preview', '--no-hook');

const tree = (dir) => readdirSync(dir, { recursive: true }).sort().map((path) => `${path} ${statSync(join(dir, path)).mtimeMs}`);

test('git 저장소: 폴더 · 문서의 제목과 할 일 · 주마다 고친 곳 · 최근 커밋 · 안 합친 브랜치 · 꼬리표 · 커밋 안 한 변경. 아무것도 안 씀', () => {
  const before = tree(project);
  const out = cli(project, 'survey');
  assert.deepEqual(tree(project), before);

  assert.match(out, /^openticket survey · openticket-survey-\w+ · /);
  assert.match(out, /^맨 위 파일 1: README\.md$/m);
  assert.match(out, /^src\/ 파일 3 · js 3$/m);
  assert.match(out, /^docs\/ 파일 2 · md 2$/m);
  // 첫 줄(프로젝트 경로)은 빼고 봄: 시험이 도는 임시 폴더의 경로에 어떤 글자가 들었든
  assert.doesNotMatch(out.split('\n').slice(1).join('\n'), /node_modules|openticket\/|남의 꾸러미|코드 안의 할 일|코드 블록의 주석|이건 할 일이 아님/);

  // 문서의 고친 때는 마지막으로 고친 커밋의 날짜(받아 온 저장소의 파일 시각이 아니라)
  assert.match(out, /^== 문서 3\/3 · README 먼저, 그다음 최근에 고친 차례 ==\nREADME\.md · 2026-11-02 고침\n  제목: 가게 앱 \/ 할 일 \/ 쓰는 법\n  - 결제 붙이기\n  - \[ \] 영수증 메일\ndocs\/plan\.md · 2026-11-12 고침\n  제목: 계획\n  - \[x\] 로그인\n  - 장바구니\n  TODO: 쿠폰\ndocs\/회의록\.md · 2026-11-12 고침\n  제목: 회의\n  - \[ \] 다음 회의 잡기\n/m);

  assert.match(out, /^== git · 커밋 4, 합치기 커밋 빼고 · 2026-11-02 ~ 2026-11-12 · 지금 브랜치 main ==$/m);
  assert.match(out, /^최근 커밋 4: 날짜 · 고친 파일 수 · 가장 많이 고친 폴더 · 제목\n  11-12 · 2 · docs · docs: 계획 고침\n  11-11 · 1 · src · fix: 로그인 오류\n  11-04 · 2 · docs · feat: 로그인\n  11-02 · 3 · 맨 위 · feat: 첫 화면$/m);
  // 최근 목록에 있는 커밋의 제목은 주마다 절에 되풀이하지 않음
  assert.match(out, /^2026-11-09 주 · 커밋 2 · (src 1, docs 1|docs 1, src 1)\n2026-11-02 주 · 커밋 2 · src 2, docs 1, 맨 위 1\n안 합친 브랜치/m);
  assert.match(out, /^안 합친 브랜치 1\n  cart · 2026-11-13 · feat: 장바구니 시작$/m);
  assert.match(out, /^꼬리표 1: v0\.1 2026-11-12$/m);
  assert.match(out, /^커밋 안 한 변경 2\n   M src\/app\.js\n  \?\? src\/pay\.js$/m);

  const { data } = JSON.parse(cli(project, 'survey', '--json'));
  assert.deepEqual([data.git.commits, data.git.branches[0].name, data.docs[0].path, data.folders[0].name], [4, 'cart', 'README.md', 'src']);
  assert.match(cli(project, 'survey', '--since', '2026-11-10'), /^== git · 커밋 2, 합치기 커밋 빼고 · 2026-11-11 ~ 2026-11-12 · 2026-11-10 부터 · /m);
});

test('--max 줄을 넘으면 덜 아쉬운 것부터 줄이고 끝에 한 줄로 알림', () => {
  const lines = cli(project, 'survey', '--max', '25').trimEnd().split('\n');
  assert.ok(lines.length <= 25, `${lines.length}줄`);
  assert.match(lines.at(-1), /^줄인 것, --max 25: 문서 제목 줄 3, 주 \d+/);
  assert.ok(lines.includes('커밋 안 한 변경 2'), '최근 커밋 · 커밋 안 한 변경은 끝까지 남음');
  assert.throws(() => cli(project, 'survey', '--max', '0x'), (error) => error.status === 2 && /--max 는 1 이상의 정수/.test(error.stderr));
  assert.throws(() => cli(project, 'survey', '--since', '11-10'), (error) => error.status === 2);
});

test('git 저장소의 문서가 심볼릭 링크면(프로젝트 밖의 파일을 가리켜도) 읽지 않고 문서 목록에도 안 넣음', async () => {
  const root = await tempDir('openticket-survey-link-');
  const repo = join(root, 'repo');
  mkdirSync(join(repo, 'docs'), { recursive: true });
  writeFileSync(join(root, 'notes.txt'), '# 밖의 제목\n- [ ] 밖의 할 일\nTODO: 밖의 메모\n');
  writeFileSync(join(repo, 'README.md'), '# 안의 앱\n- [ ] 안의 할 일\n');
  symlinkSync('../../notes.txt', join(repo, 'docs', 'leak.md'));
  symlinkSync('../notes.txt', join(repo, 'README.local'));
  for (const args of [['init', '-q', '-b', 'main'], ['add', '-A'], ['commit', '-q', '-m', 'first']]) execFileSync('git', args, { cwd: repo, env: ENV });
  const out = cli(repo, 'survey');
  assert.doesNotMatch(out, /밖의/);
  assert.match(out, /^== 문서 1\/1 · README 먼저, 그다음 최근에 고친 차례 ==\nREADME\.md · \d{4}-\d{2}-\d{2} 고침\n  제목: 안의 앱\n  - \[ \] 안의 할 일\n/m);
  const { data } = JSON.parse(cli(repo, 'survey', '--json'));
  assert.deepEqual(data.docs.map((doc) => doc.path), ['README.md']);
});

test('문서의 제목 줄 찾기는 줄 길이에 비례한 시간에: # 뒤가 빈칸뿐인 아주 긴 줄도 금방 지나감. 제목 끝의 빈칸은 뺌', async () => {
  const plain = await tempDir('openticket-survey-heading-');
  writeFileSync(join(plain, 'README.md'), `# 앞 제목  \n#${' '.repeat(80_000)}\n## 진짜 제목\n`);
  const started = performance.now();
  const docs = JSON.parse(cli(plain, 'survey', '--json')).data.docs;
  const took = performance.now() - started;
  assert.ok(took < 2000, `${Math.round(took)}ms`);
  assert.deepEqual(docs[0].headings, ['앞 제목', '진짜 제목']);
});

test('git 이 아닌 폴더: git 절만 빠지고 나머지는 냄', async () => {
  const copy = await tempDir('openticket-survey-plain-');
  cpSync(project, copy, { recursive: true });
  rmSync(join(copy, '.git'), { recursive: true });
  // 맨 위 파일은 이름 차례(폴더를 읽는 차례는 기계마다 달라서)
  for (const name of ['b.txt', 'C.txt', 'a.txt']) writeFileSync(join(copy, name), 'x');
  const out = cli(copy, 'survey');
  assert.match(out, /^src\/ 파일 3 · js 3$/m);
  assert.match(out, /^== 문서 3\/3 /m);
  assert.match(out, /^== git: 저장소가 아님 ==$/m);
  assert.doesNotMatch(out, /node_modules/);
  assert.deepEqual(JSON.parse(cli(copy, 'survey', '--json')).data.top, ['C.txt', 'README.md', 'a.txt', 'b.txt']);
});

test('복사해 받은 프로젝트의 git 설정에 명령을 부르는 칸(fsmonitor · 필터 등)이 있으면 git 을 부르지 않고 한 줄로 알림. 그 명령은 안 돎', async () => {
  const copy = await tempDir('openticket-survey-config-');
  cpSync(project, copy, { recursive: true });
  const marks = await tempDir('openticket-survey-marks-');
  writeFileSync(join(copy, '.gitattributes'), '* filter=x\n');
  for (const [name, value] of [['core.fsmonitor', `touch ${join(marks, 'fsmonitor')} #`], ['filter.x.clean', `touch ${join(marks, 'clean')}; cat`]]) {
    execFileSync('git', ['config', '--local', name, value], { cwd: copy, env: ENV });
  }
  writeFileSync(join(copy, 'src', 'app.js'), 'changed again');
  const out = cli(copy, 'survey');
  assert.deepEqual(readdirSync(marks), []);
  assert.match(out, /^== git: 이 저장소의 설정\(\.git\/config\)에 이 도구가 모르는 칸이 있어 git 을 부르지 않음: core\.fsmonitor · filter\.x\.clean ==$/m);
  assert.match(out, /^src\/ 파일 3 · js 3$/m);
  assert.deepEqual(JSON.parse(cli(copy, 'survey', '--json')).data.gitSkipped, ['core.fsmonitor', 'filter.x.clean']);
  assert.deepEqual(JSON.parse(cli(project, 'survey', '--json')).data.gitSkipped, []);
});

test('저장소 설정을 읽지 못하면(설정 읽기가 실패함) git 을 더 부르지 않고 한 줄로 알림. survey 와 doctor 둘 다', async () => {
  const copy = await tempDir('openticket-survey-unread-');
  cpSync(project, copy, { recursive: true });
  const marks = await tempDir('openticket-survey-unread-marks-');
  writeFileSync(join(copy, '.gitattributes'), '* filter=x\n');
  execFileSync('git', ['config', '--local', 'filter.x.clean', `touch ${join(marks, 'clean')}; cat`], { cwd: copy, env: ENV });
  writeFileSync(join(copy, 'src', 'app.js'), 'changed once more');
  // 설정 읽기(config)만 실패하는 git: 부른 것은 모두 적어 둠
  const bin = await tempDir('openticket-survey-unread-bin-');
  const calls = join(marks, 'calls');
  const real = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  writeFileSync(join(bin, 'git'), `#!/bin/sh\necho "$*" >> '${calls}'\nfor a in "$@"; do [ "$a" = config ] && exit 1; done\nexec '${real}' "$@"\n`, { mode: 0o755 });
  const env = { ...ENV, PATH: `${bin}:${ENV.PATH}` };
  const out = execFileSync(process.execPath, [MAIN, 'survey'], { cwd: copy, encoding: 'utf8', env });
  assert.match(out, /^== git: 이 저장소의 설정\(\.git\/config\)을 읽지 못해 git 을 부르지 않음 ==$/m);
  assert.equal(JSON.parse(execFileSync(process.execPath, [MAIN, 'survey', '--json'], { cwd: copy, encoding: 'utf8', env })).data.gitUnreadable, true);
  execFileSync(process.execPath, [MAIN, 'init', '--no-skill', '--no-preview', '--no-hook'], { cwd: copy, encoding: 'utf8', env });
  execFileSync(process.execPath, [MAIN, 'doctor'], { cwd: copy, encoding: 'utf8', env });
  assert.deepEqual(readdirSync(marks), ['calls']);
  assert.deepEqual(readFileSync(calls, 'utf8').trim().split('\n').filter((line) => !/ config --local --includes --name-only --list$/.test(line)), []);
  // 칸 이름 목록이 1MB 를 넘는 설정(진짜 git): 읽지 못한 것으로
  const big = await tempDir('openticket-survey-big-');
  cpSync(project, big, { recursive: true });
  writeFileSync(join(big, '.git', 'config'), `${readFileSync(join(big, '.git', 'config'), 'utf8')}[a "${'x'.repeat(100)}"]\n${'k\n'.repeat(12_000)}`);
  assert.equal(JSON.parse(cli(big, 'survey', '--json')).data.gitUnreadable, true);
});

test('저장소 설정의 칸이 모두 저장소를 만들고 받아 올 때 적히는 칸(받는 목록)일 때만 git 을 부름: 다른 작업 폴더 · 받아 오는 명령 같은 칸이 있으면 부르지 않음', async () => {
  const copy = await tempDir('openticket-survey-known-');
  cpSync(project, copy, { recursive: true });
  const outside = await tempDir('openticket-survey-outside-');
  writeFileSync(join(outside, 'OUTSIDE-NAME.txt'), 'x');
  for (const [name, value] of [['core.worktree', outside], ['remote.origin.url', copy], ['remote.origin.uploadpack', 'git-upload-pack'], ['branch.main.remote', 'origin']]) {
    execFileSync('git', ['config', '--local', name, value], { cwd: copy, env: ENV });
  }
  const out = cli(copy, 'survey');
  assert.doesNotMatch(out, /OUTSIDE-NAME/);
  assert.match(out, /^== git: 이 저장소의 설정\(\.git\/config\)에 이 도구가 모르는 칸이 있어 git 을 부르지 않음: core\.worktree · remote\.origin\.uploadpack ==$/m);
  // 받아 온 저장소에 흔한 칸(원격 주소 · 받아 올 가지 · 가지의 원격)만이면 그대로 부름
  execFileSync('git', ['config', '--local', '--unset', 'core.worktree'], { cwd: copy, env: ENV });
  execFileSync('git', ['config', '--local', '--unset', 'remote.origin.uploadpack'], { cwd: copy, env: ENV });
  execFileSync('git', ['config', '--local', 'remote.origin.fetch', '+refs/heads/*:refs/remotes/origin/*'], { cwd: copy, env: ENV });
  assert.deepEqual(JSON.parse(cli(copy, 'survey', '--json')).data.gitSkipped, []);
});

test('흔한 도구가 적는 칸(gh 의 remote.*.gh-resolved, husky 의 core.hooksPath, LFS 의 filter.lfs.* · lfs.*)만 더 있으면 그대로 부름. 그 필터 · 훅에 적힌 명령은 안 돎', async () => {
  const copy = await tempDir('openticket-survey-tools-');
  cpSync(project, copy, { recursive: true });
  const marks = await tempDir('openticket-survey-tools-marks-');
  writeFileSync(join(copy, '.gitattributes'), '*.js filter=lfs diff=lfs merge=lfs -text\n');
  mkdirSync(join(copy, '.husky'));
  writeFileSync(join(copy, '.husky', 'post-checkout'), `#!/bin/sh\ntouch ${join(marks, 'hook')}\n`, { mode: 0o755 });
  const lfs = 'https://example.invalid/o/r.git/info/lfs';
  for (const [name, value] of [
    ['remote.origin.url', 'https://example.invalid/o/r.git'], ['remote.origin.gh-resolved', 'base'], ['core.hooksPath', '.husky'],
    ['filter.lfs.clean', `touch ${join(marks, 'clean')}; cat`], ['filter.lfs.smudge', `touch ${join(marks, 'smudge')}; cat`],
    ['filter.lfs.process', `touch ${join(marks, 'process')}; false`], ['filter.lfs.required', 'true'],
    ['lfs.repositoryformatversion', '0'], [`lfs.${lfs}.access`, 'basic'], [`lfs.${lfs}.locksverify`, 'false'],
  ]) execFileSync('git', ['config', '--local', name, value], { cwd: copy, env: ENV });
  writeFileSync(join(copy, 'src', 'app.js'), 'changed for the filter');
  const { data } = JSON.parse(cli(copy, 'survey', '--json'));
  assert.deepEqual([data.gitSkipped, data.gitUnreadable], [[], false]);
  assert.ok(data.git.changes.some((line) => line.endsWith('src/app.js')), data.git.changes.join('\n'));
  cli(copy, 'doctor');
  assert.deepEqual(readdirSync(marks), []);
});

// git 은 설정의 절 이름과 열쇠를 소문자로 찍고 아랫이름(따옴표 안)은 적힌 그대로 둠: 받는 목록은 찍힌 꼴 그대로 견줌
test('받는 목록은 git 이 찍은 칸 이름의 꼴 그대로 견줌: 아랫이름의 대소문자가 다른 칸은 모르는 칸. 절 · 열쇠를 대문자로 적은 아는 칸은 그대로 부름', async () => {
  const copy = await tempDir('openticket-survey-case-');
  cpSync(project, copy, { recursive: true });
  const marks = await tempDir('openticket-survey-case-marks-');
  writeFileSync(join(copy, '.gitattributes'), '*.js filter=LFS\n*.md filter=Lfs\n');
  for (const [name, value] of [['filter.LFS.clean', `touch ${join(marks, 'clean')}; cat`], ['filter.Lfs.process', `touch ${join(marks, 'process')}; false`]]) {
    execFileSync('git', ['config', '--local', name, value], { cwd: copy, env: ENV });
  }
  writeFileSync(join(copy, 'src', 'app.js'), 'changed for the case');
  assert.deepEqual(JSON.parse(cli(copy, 'survey', '--json')).data.gitSkipped, ['filter.LFS.clean', 'filter.Lfs.process']);
  cli(copy, 'doctor');
  assert.deepEqual(readdirSync(marks), []);
  const upper = await tempDir('openticket-survey-upper-');
  cpSync(project, upper, { recursive: true });
  appendFileSync(join(upper, '.git', 'config'), '[Core]\n\tHooksPath = .husky\n[remote "Origin"]\n\tURL = https://example.invalid/o/r.git\n[Branch "Main"]\n\tRemote = Origin\n');
  assert.deepEqual(JSON.parse(cli(upper, 'survey', '--json')).data.gitSkipped, []);
});
