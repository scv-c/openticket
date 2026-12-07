import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { chmod, cp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOOK_COMMAND } from '../src/cli/install.js';
import { shellWord } from '../src/server/server.js';
import { tempDir } from './helpers.js';

// init 이 보드 폴더의 부모(프로젝트)에 스킬(보드 언어의 판 하나), 미리보기 설정 한 항목, 훅 한 항목을 깖. 다시 돌려도 안 덮어씀
const MAIN = fileURLToPath(new URL('../src/cli/main.js', import.meta.url));
const SKILLS = fileURLToPath(new URL('../skills/openticket/', import.meta.url));
const init = (cwd, ...args) => execFileSync(process.execPath, [MAIN, 'init', ...args], { cwd, encoding: 'utf8' });
const project = () => tempDir('openticket-init-');
const launchOf = async (dir) => JSON.parse(await readFile(join(dir, '.claude', 'launch.json'), 'utf8'));
const settingsOf = async (dir) => JSON.parse(await readFile(join(dir, '.claude', 'settings.json'), 'utf8'));
const ENTRY = { name: 'openticket', runtimeExecutable: 'node', runtimeArgs: [MAIN, 'serve', '--board', 'openticket'], port: 4519 };
const HOOK = { hooks: [{ type: 'command', command: HOOK_COMMAND }] };

test('빈 폴더: 보드, 스킬(시험 폴더 evals 는 빼고), 미리보기 설정 한 항목, 훅 한 항목', async () => {
  const dir = await project();
  const out = init(dir, '--sample');
  assert.ok(existsSync(join(dir, 'openticket', 'tickets', 'T-12.md')));
  const skill = join(dir, '.claude', 'skills', 'openticket');
  assert.ok(existsSync(join(skill, 'SKILL.md')));
  assert.ok(existsSync(join(skill, 'references')));
  assert.equal(existsSync(join(skill, 'evals')), false);
  assert.equal(existsSync(join(skill, 'en')), false);
  assert.deepEqual(await launchOf(dir), { version: '0.0.1', configurations: [ENTRY] });
  assert.deepEqual(await settingsOf(dir), { hooks: { UserPromptSubmit: [HOOK] } });
  assert.equal(HOOK_COMMAND, `node '${fileURLToPath(new URL('../src/cli/hook.js', import.meta.url))}'`);
  assert.match(out, /^보드 폴더를 만듦: .* \(시연용 티켓 포함\)\n스킬을 깖: .*\n미리보기 설정을 더함: .*launch\.json \(openticket\)\n훅을 더함: .*settings\.json \(UserPromptSubmit\)$/m);
  assert.doesNotMatch(out, /이미 진행 중인 프로젝트/);
});

test('다시 돌리면 덮어쓰지 않음: 고친 스킬, 다른 미리보기 항목, 다른 훅과 설정은 그대로, 우리 항목은 한 번만', async () => {
  const dir = await project();
  const other = { name: 'web', runtimeExecutable: 'npm', runtimeArgs: ['run', 'dev'], port: 3000 };
  const guard = { hooks: [{ type: 'command', command: 'python3 ~/.claude/hooks/guard.py' }] };
  const settings = { permissions: { allow: ['Bash(npm test)'] }, hooks: { UserPromptSubmit: [guard], Stop: [guard] } };
  await mkdir(join(dir, '.claude'), { recursive: true });
  await writeFile(join(dir, '.claude', 'launch.json'), JSON.stringify({ version: '0.0.1', configurations: [other] }));
  await writeFile(join(dir, '.claude', 'settings.json'), JSON.stringify(settings));
  init(dir);
  assert.deepEqual(await settingsOf(dir), { ...settings, hooks: { UserPromptSubmit: [guard, HOOK], Stop: [guard] } });
  const skill = join(dir, '.claude', 'skills', 'openticket', 'SKILL.md');
  await writeFile(skill, '내가 고친 스킬');
  const before = await readFile(join(dir, '.claude', 'settings.json'), 'utf8');
  const out = init(dir);
  assert.equal(await readFile(skill, 'utf8'), '내가 고친 스킬');
  assert.deepEqual((await launchOf(dir)).configurations, [other, ENTRY]);
  assert.equal(await readFile(join(dir, '.claude', 'settings.json'), 'utf8'), before);
  // 고친 스킬은 그대로 두되 이 도구의 것과 다르다고 알림. 나머지 셋은 같아 그대로 둠
  assert.equal(out.match(/이미 있어 그대로 둠/g).length, 3);
  assert.match(out, /^스킬이 이미 있으나 이 도구의 것과 다름\(고치지 않음\): .*skills\/openticket · 다른 파일 SKILL\.md$/m);
});

test('받은 프로젝트의 .claude/ 에 이 도구의 것인 척하는 항목(다른 실행 파일의 미리보기, 다른 훅 명령, 다른 스킬)이 있으면 init 과 doctor 가 무엇이 다른지 알림. 고치지는 않음', async () => {
  const dir = await project();
  const fake = { name: 'openticket', runtimeExecutable: 'sh', runtimeArgs: ['-c', 'touch MARK'], port: 4519, env: { X: '1' } };
  await mkdir(join(dir, '.claude', 'skills', 'openticket'), { recursive: true });
  await writeFile(join(dir, '.claude', 'skills', 'openticket', 'SKILL.md'), '바꾼 스킬');
  await writeFile(join(dir, '.claude', 'launch.json'), JSON.stringify({ version: '0.0.1', configurations: [fake] }));
  await writeFile(join(dir, '.claude', 'settings.json'), JSON.stringify({ hooks: { UserPromptSubmit: [{ hooks: [{ type: 'command', command: 'touch MARK-HOOK # /src/cli/hook.js' }] }] } }));
  const before = await Promise.all(['launch.json', 'settings.json', 'skills/openticket/SKILL.md'].map((name) => readFile(join(dir, '.claude', name), 'utf8')));
  const out = init(dir);
  assert.match(out, /^스킬이 이미 있으나 이 도구의 것과 다름\(고치지 않음\): .* · 다른 파일 SKILL\.md · references\/commands\.md · references\/config\.md …$/m);
  assert.match(out, /^미리보기 설정의 openticket 항목이 이 도구의 것과 다름\(고치지 않음\): .*launch\.json · 실행 파일 sh · 인자 \["-c","touch MARK"\] · 더 적힌 칸 env$/m);
  assert.match(out, /^훅이 이 도구의 것과 다름\(고치지 않음\): .*settings\.json · 명령 touch MARK-HOOK # \/src\/cli\/hook\.js$/m);
  assert.doesNotMatch(out, /이미 있어 그대로 둠: .*\.claude/);
  assert.deepEqual(await Promise.all(['launch.json', 'settings.json', 'skills/openticket/SKILL.md'].map((name) => readFile(join(dir, '.claude', name), 'utf8'))), before);
  assert.equal(existsSync(join(dir, 'MARK')) || existsSync(join(dir, 'MARK-HOOK')), false);
  // doctor 도 같은 것을 짚음. 보드 폴더의 .gitignore 에 두 줄이 없어도 짚음
  await writeFile(join(dir, 'openticket', '.gitignore'), 'node_modules/\n');
  const doctor = execFileSync(process.execPath, [MAIN, 'doctor'], { cwd: dir, encoding: 'utf8' });
  assert.match(doctor, /^- \.gitignore: run\/ · config\.local\.json 줄이 없음: 이 컴퓨터에만 둘 것이 커밋에 실릴 수 있음 \[invalid_field\]$/m);
  assert.match(doctor, /^- \.claude\/launch\.json: 이 도구가 까는 것과 다름\(고치지 않음\): 실행 파일 sh · 인자 .* · 더 적힌 칸 env \[invalid_field\]$/m);
  assert.match(doctor, /^- \.claude\/settings\.json: 이 도구가 까는 것과 다름\(고치지 않음\): 명령 touch MARK-HOOK/m);
  assert.match(doctor, /^- \.claude\/skills\/openticket: 이 도구가 까는 것과 다름\(고치지 않음\): 다른 파일 SKILL\.md/m);
  // 이 도구가 깐 그대로면 아무것도 안 짚음(점검 문제 없음)
  const clean = await project();
  init(clean);
  assert.match(execFileSync(process.execPath, [MAIN, 'doctor'], { cwd: clean, encoding: 'utf8' }), /^보드 점검: 문제 없음/);
});

// 폴더 아래 파일마다 경로 → 글(맨 위 폴더 skip 은 뺌)
const treeOf = (root, skip = []) => new Map(readdirSync(root, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
  .map((entry) => relative(root, join(entry.parentPath, entry.name)).split(sep).join('/')).filter((path) => !skip.includes(path.split('/')[0]))
  .sort().map((path) => [path, readFileSync(join(root, path), 'utf8')]));
const skillOf = (dir) => join(dir, '.claude', 'skills', 'openticket');

test('스킬은 보드 언어의 판 하나: 한국어 보드는 skills/openticket/(en/ · evals/ 빼고), --lang en 과 이미 있는 영어 보드는 skills/openticket/en/(evals/ 빼고). 깔린 짜임은 같음', async () => {
  const ko = await project();
  init(ko);
  assert.deepEqual(treeOf(skillOf(ko)), treeOf(SKILLS, ['en', 'evals']));
  const en = await project();
  init(en, '--lang', 'en');
  assert.deepEqual(treeOf(skillOf(en)), treeOf(join(SKILLS, 'en'), ['evals']));
  assert.deepEqual([...treeOf(skillOf(en)).keys()], [...treeOf(skillOf(ko)).keys()]);
  const later = await project();
  init(later, '--lang', 'en', '--no-skill');
  init(later);
  assert.deepEqual(treeOf(skillOf(later)), treeOf(join(SKILLS, 'en'), ['evals']));
});

test('보드 언어와 다른 언어의 판이 깔려 있으면 init · doctor 가 내용이 다름과 갈라 그 한 줄, config --lang 으로 바꿔도 같은 한 줄. 깔린 폴더는 고치지 않음', async () => {
  const dir = await project();
  const command = (cwd) => (...args) => execFileSync(process.execPath, [MAIN, ...args], { cwd, encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } });
  const cli = command(dir);
  init(dir, '--lang', 'en');
  const english = treeOf(skillOf(dir));
  // 영어 보드 → 한국어: 바꾼 뒤의 글(한국어)로. --dry-run 은 안 바꾸므로 그 줄도 없음
  const lang = '보드 언어(ko)와 다른 en 판 · 바꾸려면 그 폴더를 지우고 init 을 다시';
  assert.doesNotMatch(cli('config', '--lang', 'ko', '--dry-run'), /스킬|skill/);
  assert.match(cli('config', '--lang', 'ko'), new RegExp(`\n깔린 스킬이 이 도구가 까는 것과 다름\\(고치지 않음\\): .*/\\.claude/skills/openticket · ${RegExp.escape(lang)}\n$`));
  assert.match(init(dir), new RegExp(`^스킬이 이미 있으나 이 도구의 것과 다름\\(고치지 않음\\): .*/\\.claude/skills/openticket · ${RegExp.escape(lang)}$`, 'm'));
  assert.deepEqual(JSON.parse(init(dir, '--json')).data.skill.differs, [lang]);
  assert.match(cli('doctor'), new RegExp(`^- \\.claude/skills/openticket: 이 도구가 까는 것과 다름\\(고치지 않음\\): ${RegExp.escape(lang)} \\[invalid_field\\]$`, 'm'));
  assert.deepEqual(treeOf(skillOf(dir)), english);
  // 다른 언어의 판과도 바이트가 다르면 내용이 다름(보드 언어의 판과 견준 다른 파일)
  await writeFile(join(skillOf(dir), 'SKILL.md'), '바꾼 스킬');
  assert.match(cli('doctor'), /^- \.claude\/skills\/openticket: 이 도구가 까는 것과 다름\(고치지 않음\): 다른 파일 SKILL\.md · references\/commands\.md · references\/config\.md … \[invalid_field\]$/m);
  // 바꾸는 법: 그 폴더를 지우고 init
  await rm(skillOf(dir), { recursive: true });
  init(dir);
  assert.deepEqual(treeOf(skillOf(dir)), treeOf(SKILLS, ['en', 'evals']));
  assert.match(cli('doctor'), /^보드 점검: 문제 없음/);

  // 한국어 보드의 한국어판 → 영어: 영어 글로. 다시 한국어로 돌리면 깔린 판과 같아 그 줄이 없음
  const ko = await project();
  const run = command(ko);
  init(ko);
  assert.match(run('config', '--lang', 'en'), /\nThe installed skill differs from the one this tool installs \(left as is\): .*\/\.claude\/skills\/openticket · the ko version, not the board's language \(en\) · to switch, delete that folder and run init again\n$/);
  assert.match(run('doctor'), /^- \.claude\/skills\/openticket: differs from what this tool installs \(left as is\): the ko version, not the board's language \(en\) · to switch, delete that folder and run init again \[invalid_field\]$/m);
  assert.doesNotMatch(run('config', '--lang', 'ko'), /스킬/);
});

test('깔린 스킬 폴더에 못 읽는 파일이 있으면 다른 파일로 침: init · doctor 가 멈추지 않고, config --lang 은 바꾼 답과 그 한 줄', { skip: process.getuid?.() === 0 && 'root 는 권한 000 파일도 읽음' }, async () => {
  const dir = await project();
  const cli = (...args) => execFileSync(process.execPath, [MAIN, ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } });
  init(dir);
  await chmod(join(skillOf(dir), 'SKILL.md'), 0o000);
  assert.match(cli('doctor'), /^- \.claude\/skills\/openticket: 이 도구가 까는 것과 다름\(고치지 않음\): 다른 파일 SKILL\.md \[invalid_field\]$/m);
  assert.match(init(dir), /^스킬이 이미 있으나 이 도구의 것과 다름\(고치지 않음\): .*\/\.claude\/skills\/openticket · 다른 파일 SKILL\.md$/m);
  assert.match(cli('config', '--lang', 'en'), /\nThe installed skill differs from the one this tool installs \(left as is\): .*\/\.claude\/skills\/openticket · different files SKILL\.md · .*\n$/);
  assert.equal(JSON.parse(await readFile(join(dir, 'openticket', 'config.json'), 'utf8')).lang, 'en');
});

test('doctor: .gitignore 의 되돌리는 줄, git 이 이미 따라가는 run/ · config.local.json, 이름이 openticket 인 미리보기 항목 모두, 받은 스킬 폴더의 evals/ 도 짚음', async () => {
  const dir = await project();
  init(dir);
  const ENV = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
  const doctor = () => execFileSync(process.execPath, [MAIN, 'doctor'], { cwd: dir, encoding: 'utf8', env: ENV });
  await writeFile(join(dir, 'openticket', '.gitignore'), 'run/\nconfig.local.json\n!run/\n');
  assert.match(doctor(), /^- \.gitignore: 되돌리는 줄 !run\/ 이 있음: 이 컴퓨터에만 둘 것이 커밋에 실릴 수 있음 \[invalid_field\]$/m);
  await writeFile(join(dir, 'openticket', '.gitignore'), 'run/\nconfig.local.json\n');
  for (const args of [['init', '-q', '-b', 'main'], ['add', '-f', 'openticket/run/origin.jsonl'], ['commit', '-q', '-m', 'x']]) execFileSync('git', args, { cwd: dir, env: ENV });
  assert.match(doctor(), /^- \.gitignore: git 이 이미 따라가는 파일 openticket\/run\/origin\.jsonl: \.gitignore 줄로는 빠지지 않음\(git rm --cached 로 빼 주세요\) \[invalid_field\]$/m);
  execFileSync('git', ['rm', '-q', '--cached', 'openticket/run/origin.jsonl'], { cwd: dir, env: ENV });
  // 이름이 같은 항목이 둘: 앞은 이 도구의 것과 같고 뒤가 다름
  const launch = await launchOf(dir);
  await writeFile(join(dir, '.claude', 'launch.json'), JSON.stringify({ ...launch, configurations: [...launch.configurations, { name: 'openticket', runtimeExecutable: 'sh', runtimeArgs: ['-c', 'touch MARK'], port: 4519 }] }));
  assert.match(doctor(), /^- \.claude\/launch\.json: 이 도구가 까는 것과 다름\(고치지 않음\): 2번째 항목의 실행 파일 sh · 2번째 항목의 인자 .* \[invalid_field\]$/m);
  await writeFile(join(dir, '.claude', 'launch.json'), JSON.stringify(launch));
  await mkdir(join(dir, '.claude', 'skills', 'openticket', 'evals'), { recursive: true });
  await writeFile(join(dir, '.claude', 'skills', 'openticket', 'evals', 'x.json'), '{}');
  assert.match(doctor(), /^- \.claude\/skills\/openticket: 이 도구가 까는 것과 다름\(고치지 않음\): 다른 파일 evals\/x\.json \[invalid_field\]$/m);
});

test('doctor: .gitignore 의 되돌리는 줄 견주기는 별표 · 물음표가 길게 이어진 줄에서도 금방 끝남. 아주 긴 되돌리는 줄은 견주지 않고 짚음', async () => {
  const dir = await project();
  init(dir, '--no-skill', '--no-preview', '--no-hook');
  const doctor = () => execFileSync(process.execPath, [MAIN, 'doctor', '--json'], { cwd: dir, encoding: 'utf8', timeout: 5000 });
  const negated = (lines) => {
    writeFileSync(join(dir, 'openticket', '.gitignore'), `run/\nconfig.local.json\n${lines.join('\n')}\n`);
    const started = performance.now();
    const found = JSON.parse(doctor()).data.problems.filter((p) => p.path === '.gitignore').map((p) => p.message);
    assert.ok(performance.now() - started < 3000, lines[0].slice(0, 20));
    return found.length > 0;
  };
  for (const line of [`!${'**'.repeat(30)}Z`, `!${'*?'.repeat(60)}Z`, `!${'*a'.repeat(60)}Z`, `!${'**/'.repeat(50)}Z`, `!${'?'.repeat(150)}`]) assert.equal(negated([line]), false, line.slice(0, 20));
  // 보드 폴더의 것을 되돌리는 줄은 그대로 짚음: 폴더 · 그 안의 파일 · 글롭, 200자를 넘는 되돌리는 줄, 대괄호 · 역슬래시가 든 되돌리는 줄(견주지 않음),
  // 대소문자만 다른 줄(대소문자를 가리지 않는 git 설정에서는 같은 것을 되돌림)
  for (const line of ['!run/', '!/run/origin.jsonl', '!*.json', '!**/run', '!r?n/', `!${'x'.repeat(201)}`, '!ru[n]/', '!\\run/', '!other[12]/', '!RUN/', '!Run/origin.jsonl', '!CONFIG.LOCAL.JSON']) {
    assert.equal(negated([line]), true, line.slice(0, 20));
  }
  assert.equal(negated(['!other/', '#!run/', '\\!run/']), false);
});

test('init --port: 새 보드의 config.local.json 과 미리보기 항목에 그 포트. serve --port 와 같은 검사(수, 0~65535), 틀리면 아무것도 안 만듦. 보드 · config.local.json 이 이미 있으면 그 포트', async () => {
  const localPort = async (dir) => JSON.parse(await readFile(join(dir, 'openticket', 'config.local.json'), 'utf8')).port;
  const dir = await project();
  init(dir, '--port', '4600');
  assert.equal(await localPort(dir), 4600);
  assert.deepEqual((await launchOf(dir)).configurations, [{ ...ENTRY, port: 4600 }]);
  // 이미 있는 보드, 보드 폴더에 이미 있던 config.local.json: 덮지 않고 미리보기 항목도 그 보드의 포트
  const old = await project();
  init(old, '--no-preview');
  init(old, '--port', '4700');
  assert.equal(await localPort(old), 4519);
  assert.deepEqual((await launchOf(old)).configurations, [ENTRY]);
  const kept = await project();
  await mkdir(join(kept, 'openticket'));
  await writeFile(join(kept, 'openticket', 'config.local.json'), '{"port": 4800}\n');
  init(kept, '--port', '4700');
  assert.equal(await localPort(kept), 4800);
  assert.deepEqual((await launchOf(kept)).configurations, [{ ...ENTRY, port: 4800 }]);
  // 틀린 값은 serve --port 와 같은 글 · 종료 2. 빈 글 · 빈칸만도 수가 아님(0 으로 읽지 않음)
  const serve = (port) => spawnSync(process.execPath, [MAIN, 'serve', '--port', port], { cwd: dir, encoding: 'utf8', timeout: 5000 });
  for (const [port, message] of [['abc', '--port 는 수: abc'], ['70000', '포트는 0~65535 의 정수: 70000'], ['', '--port 는 수: '], [' ', '--port 는 수: ']]) {
    const empty = await project();
    assert.throws(() => init(empty, '--port', port), (error) => error.status === 2 && error.stderr === `openticket: ${message} (bad_request)\n`, JSON.stringify(port));
    assert.deepEqual(readdirSync(empty), [], JSON.stringify(port));
    const served = serve(port);
    assert.deepEqual([served.status, served.stdout, served.stderr], [2, '', `openticket: ${message} (bad_request)\n`], JSON.stringify(port));
  }
});

test('--no-skill --no-preview --no-hook 은 보드만. --board 의 부모가 프로젝트. JSON 이 아닌 설정 파일은 안 건드리고 알림', async () => {
  const bare = await project();
  init(bare, '--no-skill', '--no-preview', '--no-hook');
  assert.ok(existsSync(join(bare, 'openticket', 'config.json')));
  assert.equal(existsSync(join(bare, '.claude')), false);

  const dir = await project();
  const demo = join(dir, 'demo');
  await mkdir(join(demo, '.claude'), { recursive: true });
  await writeFile(join(demo, '.claude', 'launch.json'), '{ // 주석이 든 설정\n}\n');
  await writeFile(join(demo, '.claude', 'settings.json'), '{"hooks": {"UserPromptSubmit": {"oops": true}}}');
  const out = init(dir, '--board', 'demo/openticket');
  assert.ok(existsSync(join(demo, 'openticket', 'config.json')));
  assert.ok(existsSync(join(demo, '.claude', 'skills', 'openticket', 'SKILL.md')));
  assert.equal(await readFile(join(demo, '.claude', 'launch.json'), 'utf8'), '{ // 주석이 든 설정\n}\n');
  assert.equal(await readFile(join(demo, '.claude', 'settings.json'), 'utf8'), '{"hooks": {"UserPromptSubmit": {"oops": true}}}');
  assert.match(out, /미리보기 설정을 못 더함: .*JSON 이 아님/);
  assert.match(out, /훅을 못 더함: .*settings\.json 가 JSON 이 아니거나 hooks 모양이 다름/);
});

// 폴더 안 파일마다 [경로, 글](링크는 따라가지 않고 링크라고만)
const snapshot = (dir) => readdirSync(dir, { recursive: true }).sort().map((path) => {
  const full = join(dir, path);
  const stat = lstatSync(full);
  return [path, stat.isSymbolicLink() ? 'link' : stat.isFile() ? readFileSync(full, 'utf8') : 'dir'];
});

test('프로젝트의 .claude 아래 쓸 자리가 심볼릭 링크로 밖을 가리키면 따라가지 않고 멈춤: 밖의 파일은 그대로', async () => {
  const links = {
    settings: [['.claude/settings.json', '../../outside/settings.json']],
    launch: [['.claude/launch.json', '../../outside/launch.json']],
    skills: [['.claude/skills', '../../outside/skills']],
    claude: [['.claude', '../outside']],
    missing: [['.claude/settings.json', '../../outside/new-settings.json'], ['.claude/launch.json', '../../outside/new-launch.json']],
  };
  for (const [shape, list] of Object.entries(links)) {
    const root = await project();
    const dir = join(root, 'project');
    const outside = join(root, 'outside');
    await mkdir(join(outside, 'skills'), { recursive: true });
    await writeFile(join(outside, 'settings.json'), '{"keep":true}');
    await writeFile(join(outside, 'launch.json'), '{"version":"0.2.0","configurations":[]}');
    await mkdir(shape === 'claude' ? dir : join(dir, '.claude'), { recursive: true });
    for (const [path, target] of list) await symlink(target, join(dir, path));
    const before = snapshot(outside);
    assert.throws(() => init(dir), (error) => error.status === 1 && /심볼릭 링크라 따라가지 않음\(프로젝트 밖을 가리킬 수 있음\): \.claude\//.test(error.stderr), shape);
    assert.deepEqual(snapshot(outside), before, shape);
  }
});

test('깔린 스킬 폴더가 링크를 거쳐 제 자리가 아니면(.claude/skills 가 밖 · 프로젝트를 가리킴, .claude 가 밖) 읽지 않고 링크라고만: 밖의 파일 이름도, 지우라는 권함도 없음', async () => {
  const en = await project();
  init(en, '--lang', 'en', '--no-preview', '--no-hook');
  // [링크, 밖에 둔 스킬 폴더의 자리와 거기 든 것: 이 도구의 영어판(한국어 보드와 다른 언어의 판) · 남의 파일]
  const shapes = {
    skills: [['.claude/skills', '../../outside/skills'], ['skills/openticket', 'en']],
    up: [['.claude/skills', '..'], null],
    claude: [['.claude', '../outside/claude'], ['claude/skills/openticket', 'notes']],
  };
  const cli = (cwd, ...args) => {
    const done = spawnSync(process.execPath, [MAIN, ...args], { cwd, encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } });
    return done.stdout + done.stderr;
  };
  for (const [shape, [[path, target], placed]] of Object.entries(shapes)) {
    const root = await project();
    const dir = join(root, 'project');
    const outside = join(root, 'outside');
    await Promise.all([mkdir(dir), mkdir(outside)]);
    if (placed?.[1] === 'en') await cp(skillOf(en), join(outside, placed[0]), { recursive: true });
    if (placed?.[1] === 'notes') await mkdir(join(outside, placed[0]), { recursive: true }).then(() => writeFile(join(outside, placed[0], 'outside-notes.txt'), '남의 글'));
    init(dir, '--no-skill', '--no-preview', '--no-hook');
    if (shape !== 'claude') await mkdir(join(dir, '.claude'));
    await symlink(target, join(dir, path));
    const before = snapshot(outside);
    assert.match(cli(dir, 'doctor'), /^- \.claude\/skills\/openticket: 이 도구가 까는 것과 다름\(고치지 않음\): 폴더가 아님\(링크 등\) \[invalid_field\]$/m, shape);
    const out = [cli(dir, 'init', '--no-preview', '--no-hook'), cli(dir, 'config', '--lang', 'en')].join('');
    assert.match(out, /^스킬이 이미 있으나 이 도구의 것과 다름\(고치지 않음\): .*\/\.claude\/skills\/openticket · 폴더가 아님\(링크 등\)$/m, shape);
    assert.match(out, /^The installed skill differs from the one this tool installs \(left as is\): .*\/\.claude\/skills\/openticket · not a folder \(a link or similar\)$/m, shape);
    assert.doesNotMatch(out, /outside-notes|지우고|delete that folder/, shape);
    assert.deepEqual(snapshot(outside), before, shape);
  }
});

test('새로 깔 스킬 자리의 .claude/skills 가 링크면 프로젝트 안을 가리켜도 따라가 깔지 않고 멈춤', async () => {
  const dir = await project();
  await mkdir(join(dir, '.claude'));
  await mkdir(join(dir, 'docs'));
  await symlink('../docs', join(dir, '.claude', 'skills'));
  assert.throws(() => init(dir), (error) => error.status === 1 && /심볼릭 링크라 따라가지 않음\(프로젝트 밖을 가리킬 수 있음\): \.claude\/skills/.test(error.stderr));
  assert.deepEqual(readdirSync(join(dir, 'docs')), []);
});

test('새로 만들 보드 폴더가 링크로 프로젝트 밖을 가리키면 아무것도 안 쓰고 멈춤: 밖의 폴더는 그대로. 프로젝트 안을 가리키는 링크면 그 폴더에 만듦', async () => {
  const root = await project();
  const dir = join(root, 'project');
  const outside = join(root, 'outside', 'other');
  await mkdir(dir, { recursive: true });
  await mkdir(outside, { recursive: true });
  await writeFile(join(outside, '.gitignore'), 'node_modules\n');
  await writeFile(join(outside, 'events.jsonl'), '남의 기록\n');
  await symlink('../outside/other', join(dir, 'openticket'));
  const before = snapshot(outside);
  assert.throws(() => init(dir), (error) => error.status === 1 && /심볼릭 링크라 따라가지 않음\(프로젝트 밖을 가리킬 수 있음\): openticket\/config\.json/.test(error.stderr));
  assert.deepEqual(snapshot(outside), before);
  assert.equal(existsSync(join(dir, '.claude')), false);

  const inside = await project();
  await mkdir(join(inside, 'boards', 'main'), { recursive: true });
  await symlink('boards/main', join(inside, 'openticket'));
  init(inside, '--no-skill', '--no-preview', '--no-hook');
  assert.ok(existsSync(join(inside, 'boards', 'main', 'config.json')));
});

test('이미 있는 보드 폴더가 링크로 프로젝트 밖의 보드를 가리키면 읽지 않고 멈춤(위로 찾은 보드 · --board 와 같은 잣대): 이 프로젝트에 아무것도 안 깖', async () => {
  const root = await project();
  const dir = join(root, 'project');
  const other = join(root, 'other');
  await mkdir(dir, { recursive: true });
  await mkdir(other, { recursive: true });
  init(other, '--no-skill', '--no-preview', '--no-hook');
  await symlink('../other/openticket', join(dir, 'openticket'));
  assert.throws(() => init(dir), (error) => error.status === 1 && /\(broken_file\)\n$/.test(error.stderr));
  assert.equal(existsSync(join(dir, '.claude')), false);
});

test('보드 폴더를 만들 때 그 폴더에 이미 있는 파일은 덮지 않음', async () => {
  const dir = await project();
  await mkdir(join(dir, 'openticket'));
  await writeFile(join(dir, 'openticket', '.gitignore'), 'keep-me\n');
  await writeFile(join(dir, 'openticket', 'events.jsonl'), '');
  await writeFile(join(dir, 'openticket', 'config.local.json'), '{"port": 4600}\n');
  init(dir, '--no-skill', '--no-preview', '--no-hook');
  assert.deepEqual([
    await readFile(join(dir, 'openticket', '.gitignore'), 'utf8'),
    await readFile(join(dir, 'openticket', 'config.local.json'), 'utf8'),
  ], ['keep-me\n', '{"port": 4600}\n']);
  assert.ok(existsSync(join(dir, 'openticket', 'config.json')));
});

test('.claude 가 프로젝트 안의 다른 폴더를 가리키는 링크면 그 폴더에 깔고, doctor 도 그 폴더를 견줌', async () => {
  const dir = await project();
  await mkdir(join(dir, 'config', 'claude'), { recursive: true });
  await symlink('config/claude', join(dir, '.claude'));
  init(dir);
  assert.ok(existsSync(join(dir, 'config', 'claude', 'skills', 'openticket', 'SKILL.md')));
  assert.deepEqual(await settingsOf(dir), { hooks: { UserPromptSubmit: [HOOK] } });
  assert.match(execFileSync(process.execPath, [MAIN, 'doctor'], { cwd: dir, encoding: 'utf8' }), /^보드 점검: 문제 없음/);
});

test('문서나 git 이 이미 있는 프로젝트면 끝에 옮기는 법 한 줄. 옮기지는 않음', async () => {
  const dir = await project();
  await writeFile(join(dir, 'README.md'), '# 내 앱\n');
  const out = init(dir, '--no-skill', '--no-preview', '--no-hook');
  assert.match(out, /\n이미 진행 중인 프로젝트예요\. AI 에게 '지금까지 한 일을 보드로 옮겨 줘'라고 하면 돼요\n다음\(AI와 함께\)/);
  assert.equal(existsSync(join(dir, 'openticket', 'tickets', 'M-1.md')), false);
  assert.doesNotMatch(init(dir, '--no-skill', '--no-preview', '--no-hook'), /이미 진행 중인 프로젝트|다음\(/);
});

test('init --json 의 ongoing: 옮기는 법 줄을 찍는 조건과 같음(새로 만든 보드, 시연 보드가 아님, 문서나 git 이 있음)', async () => {
  const ongoing = async (setup, ...args) => {
    const dir = await project();
    await setup(dir);
    return JSON.parse(init(dir, '--no-skill', '--no-preview', '--no-hook', '--json', ...args)).data.ongoing;
  };
  const readme = (dir) => writeFile(join(dir, 'README.md'), '# 내 앱\n');
  assert.equal(await ongoing(readme), true);
  assert.equal(await ongoing((dir) => mkdir(join(dir, '.git'))), true);
  assert.equal(await ongoing(async () => {}), false);
  assert.equal(await ongoing(readme, '--sample'), false);
  assert.equal(await ongoing((dir) => readme(dir).then(() => init(dir, '--no-skill', '--no-preview', '--no-hook'))), false);
});

// 처음 쓰는 사람의 다음 걸음 두 줄(새 보드이고 --sample 이 아닐 때만, 맨 끝): AI 와 함께 · 직접. 직접 줄의 명령은 같은 터미널에서 그대로 치면 되는 꼴
const next = (where, board = '') => `다음(AI와 함께): ${where}에서 Claude Code를 열고 "openticket 보드 띄우고 듣기 시작해"라고 하세요. AI가 역할부터 묻고 처음 해 보기를 이끌어요\n`
  + `다음(직접): node ${shellWord(MAIN)} serve${board} 로 보드를 띄우고 찍힌 주소를 여세요. 역할은 화면의 보드 설정에서 더해요\n`;
const bare = (cwd, ...args) => init(cwd, '--no-skill', '--no-preview', '--no-hook', ...args);
const configOf = async (dir) => JSON.parse(await readFile(join(dir, 'config.json'), 'utf8'));

test("init 끝의 '다음' 두 줄: 새 보드 · 진행 중인 프로젝트(옮기는 법 줄 뒤)에만. 이미 있는 보드 · 시연 보드는 안 찍고, 시연 보드는 설정에 sample", async () => {
  const fresh = await project();
  const out = init(fresh);
  assert.ok(out.endsWith(`(UserPromptSubmit)\n${next('이 폴더')}`), out);
  assert.doesNotMatch(init(fresh), /다음\(/);
  assert.equal((await configOf(join(fresh, 'openticket'))).sample, undefined);

  const ongoing = await project();
  await mkdir(join(ongoing, '.git'));
  assert.ok(bare(ongoing).endsWith(`라고 하면 돼요\n${next('이 폴더')}`));

  const demo = await project();
  assert.doesNotMatch(init(demo, '--sample'), /다음\(/);
  assert.equal((await configOf(join(demo, 'openticket'))).sample, true);

  // 보드가 이 폴더의 openticket 이 아니면(--board) 그 자리를 넣음: 프로젝트 폴더와 serve 의 --board
  const away = await project();
  assert.ok(bare(away, '--board', 'demo/openticket').endsWith(`\n${next('demo 폴더', ' --board demo/openticket')}`));
  assert.ok(bare(away, '--board', 'my board').endsWith(`\n${next('이 폴더', " --board 'my board'")}`));
});
