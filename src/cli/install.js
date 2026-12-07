import { existsSync } from 'node:fs';
import { cp, lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OtError } from '../core/errors.js';
import { lineText, oneLine } from '../core/text.js';
import { LANGS, t } from '../i18n.js';
import { insideBoard } from '../store/board.js';

// init 이 프로젝트(보드 폴더의 부모)에 까는 것: AI 용 스킬(보드 언어의 판 하나), Claude 앱의 미리보기 설정 한 항목, 말할 때마다 도는 훅 한 항목. 이미 있으면 그대로 둠.
// 스킬은 언어마다 한 판: 한국어판은 skills/openticket/, 다른 언어판은 그 아래 <언어>/. 어느 판이든 깔린 짜임은 같음(맨 위에 SKILL.md 와 references/).
// 깔지 않는 맨 위 폴더: 시험(evals/)은 이 저장소에만 두고, 한국어판 안의 다른 언어판 폴더도 뺌
const SKILL = fileURLToPath(new URL('../../skills/openticket/', import.meta.url));
const skillOf = (lang) => (lang === 'ko' ? SKILL : join(SKILL, lang));
const NOT_INSTALLED = ['evals', ...Object.keys(LANGS).filter((lang) => lang !== 'ko')];
const MAIN = fileURLToPath(new URL('./main.js', import.meta.url));
const HOOK = fileURLToPath(new URL('./hook.js', import.meta.url));
// 훅은 sh -c 로 돎. openticket 이 PATH 에 없어도 돌게 미리보기 항목처럼 경로로 부르고(경로는 작은따옴표로 감쌈),
// 말할 때마다 돌므로 main.js 대신 가벼운 hook.js 를 바로 부름. 글은 openticket hook prompt 와 같음
export const HOOK_COMMAND = `node '${HOOK.replaceAll("'", "'\\''")}'`;
const isOurHook = (command) => typeof command === 'string' && (command.includes('/src/cli/hook.js') || command.includes(' hook prompt'));

// 프로젝트 안의 진짜 자리에만 씀: 끝이 심볼릭 링크거나 링크를 다 풀면 프로젝트 밖이면 아무것도 안 쓰고 멈춤
// (보드 폴더의 링크 검사와 같은 검사, 뿌리만 프로젝트. 남이 건넨 프로젝트의 링크로 밖에 쓰지 않게). init 이 새로 만들 보드 폴더도 이것을 거침
export const inProject = (project, path) => insideBoard(project, path).catch(() => {
  const shown = relative(project, path).split(sep).join('/');
  throw new OtError('broken_file', t('err.file.projectLink', { path: oneLine(shown) }), { path: shown });
});

// 이미 있는 항목이 이 도구가 까는 것과 같은지(init 과 doctor 가 봄, 고치지는 않음): 다르면 무엇이 다른지 짧은 토막들, 같거나 없으면 빈 목록.
// 받은 프로젝트의 .claude/ 에 든 항목이 이 도구의 것인 척 그대로 남지 않게(미리보기 · 훅은 그 명령을 돌리고, 스킬은 AI 가 읽음)
const shortList = (names) => `${names.slice(0, 3).join(' · ')}${names.length > 3 ? ' …' : ''}`;

// 폴더 아래 파일들: 경로 → 보통 파일이면 그 자리, 링크 · 보통 파일이 아닌 것은 null(읽지 않고 다른 것으로).
// 이 도구의 판은 깔 때 안 옮기는 맨 위 폴더(skip)를 빼고, 프로젝트의 스킬 폴더는 다 셈(그 안의 evals/ 도 다른 파일로)
async function filesOf(root, skip = []) {
  const files = new Map();
  for (const entry of await readdir(root, { recursive: true, withFileTypes: true }).catch(() => [])) {
    const path = relative(root, join(entry.parentPath, entry.name)).split(sep).join('/');
    if (skip.includes(path.split('/')[0]) || entry.isDirectory()) continue;
    files.set(path, entry.isFile() ? join(entry.parentPath, entry.name) : null);
  }
  return files;
}

// 두 파일의 바이트가 같은지(크기부터 봄). 못 읽으면(권한 등) 다른 것으로
async function sameBytes(a, b) {
  try {
    return (await lstat(a)).size === (await lstat(b)).size && (await readFile(a)).equals(await readFile(b));
  } catch {
    return false;
  }
}

// 깔린 스킬 폴더의 파일들(theirs)이 한 언어판과 다른 파일 이름들. 파일 목록 · 바이트가 같으면 빈 목록
async function differingFiles(lang, theirs) {
  const ours = await filesOf(skillOf(lang), NOT_INSTALLED);
  const differ = [];
  for (const name of [...new Set([...ours.keys(), ...theirs.keys()])].sort()) {
    const [a, b] = [ours.get(name), theirs.get(name)];
    if (!(a && b && (await sameBytes(a, b)))) differ.push(name);
  }
  return differ;
}

// 스킬 폴더 자리(.claude/skills/openticket)가 제 자리인지: skills · openticket 은 링크가 아니고, 링크를 다 풀어도 프로젝트 안.
// .claude 는 프로젝트 안을 가리키는 링크여도 됨(설정 파일들과 같은 잣대). 견줄 때 · 깔 때 같은 검사, 아니면 broken_file
async function inSkillPlace(project, path) {
  await inProject(project, dirname(path));
  return inProject(project, path);
}

// 프로젝트의 JSON 설정 파일(보통 파일, 1MB 까지). 없거나 못 읽으면 null
async function readJsonIn(project, path) {
  const stat = await lstat(path).catch(() => null);
  if (!stat?.isFile() || stat.size > 1024 * 1024 || !(await inProject(project, path).then(() => true, () => false))) return null;
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch {
    return null;
  }
}

/**
 * 스킬 폴더가 보드 언어의 판(깔지 않는 폴더는 빼고)과 파일 목록 · 바이트가 같은지.
 * 다르나 다른 언어의 판과 바이트까지 같으면 내용이 다른 것과 갈라 그 판이라고 함(바꾸는 법과 함께, 고치지는 않음)
 * @param {string} project 프로젝트 맨 위
 * @param {string} lang 보드 언어(LANGS 의 번호)
 * @returns {Promise<string[]>} 다른 것(폴더가 아니거나 제 자리가 아님(링크), 다른 언어의 판, 다른 파일 이름들). 같거나 폴더가 없으면 빈 목록
 */
export async function skillDiffers(project, lang) {
  const path = join(project, '.claude', 'skills', 'openticket');
  const stat = await lstat(path).catch(() => null);
  if (!stat) return [];
  if (!stat.isDirectory() || !(await inSkillPlace(project, path).then(() => true, () => false))) return [t('init.differs.link')];
  const theirs = await filesOf(path);
  const differ = await differingFiles(lang, theirs);
  if (!differ.length) return [];
  for (const other of Object.keys(LANGS).filter((code) => code !== lang)) {
    if (!(await differingFiles(other, theirs)).length) return [t('init.differs.lang', { skill: other, board: lang })];
  }
  return [t('init.differs.files', { names: lineText(shortList(differ), 120) })];
}

/**
 * .claude/launch.json 의 openticket 항목이 이 도구가 까는 것(node <이 도구의 main.js> serve --board <보드>)과 같은지. 포트는 보지 않음.
 * 이름이 openticket 인 항목이 여럿이면 모두 견줌(앱이 어느 것을 쓸지 모름): 다른 것 앞에 "<n>번째 항목의"
 * @param {string} project 프로젝트 맨 위
 * @param {string} board 보드 폴더
 * @returns {Promise<string[]>} 다른 것(실행 파일, 인자, 더 적힌 칸). 같거나 항목이 없으면 빈 목록
 */
export async function previewDiffers(project, board) {
  const launch = await readJsonIn(project, join(project, '.claude', 'launch.json'));
  const entries = Array.isArray(launch?.configurations) ? launch.configurations.filter((c) => c && typeof c === 'object' && c.name === 'openticket') : [];
  return entries.flatMap((entry, i) => {
    const extra = Object.keys(entry).filter((key) => !['name', 'runtimeExecutable', 'runtimeArgs', 'port'].includes(key));
    return [
      entry.runtimeExecutable !== 'node' && t('init.differs.executable', { value: lineText(entry.runtimeExecutable ?? null, 40) }),
      JSON.stringify(entry.runtimeArgs) !== JSON.stringify([MAIN, 'serve', '--board', relative(project, board)]) && t('init.differs.args', { value: lineText(entry.runtimeArgs ?? null, 80) }),
      extra.length && t('init.differs.keys', { keys: lineText(shortList(extra), 60) }),
    ].filter(Boolean).map((what) => (entries.length > 1 ? t('init.differs.entry', { n: i + 1, what }) : what));
  });
}

/**
 * .claude/settings.json 의 UserPromptSubmit 훅 가운데 이 도구의 것처럼 보이는 것(hook.js · hook prompt 를 부르는 것)의 명령이 이 도구가 까는 것과 같은지.
 * @param {string} project 프로젝트 맨 위
 * @returns {Promise<string[]>} 다른 명령마다 한 토막. 같거나 없으면 빈 목록
 */
export async function hookDiffers(project) {
  const groups = (await readJsonIn(project, join(project, '.claude', 'settings.json')))?.hooks?.UserPromptSubmit;
  if (!Array.isArray(groups)) return [];
  return groups.flatMap((group) => (Array.isArray(group?.hooks) ? group.hooks : [])).map((hook) => hook?.command)
    .filter((command) => isOurHook(command) && command !== HOOK_COMMAND).map((command) => t('init.differs.command', { value: lineText(command, 80) }));
}

/**
 * 보드 언어의 스킬 판을 복사(.claude/skills/openticket/). 깔지 않는 맨 위 폴더(evals/, 다른 언어판)는 뺌. 이미 있으면 안 건드리고 이 도구의 것과 다른 점만 알림.
 * @param {string} project 프로젝트 맨 위(보드 폴더의 부모)
 * @param {string} lang 보드 언어(LANGS 의 번호)
 * @returns {Promise<{path: string, created: boolean, differs?: string[]}>} 쓸 자리가 제 자리가 아니면(skills 가 링크, 링크를 풀면 프로젝트 밖) broken_file 을 던짐
 */
export async function installSkill(project, lang) {
  const path = join(project, '.claude', 'skills', 'openticket');
  if (existsSync(path) || (await lstat(path).catch(() => null))) return { path, created: false, differs: await skillDiffers(project, lang) };
  await inSkillPlace(project, path);
  const from = skillOf(lang);
  await cp(from, path, { recursive: true, filter: (source) => !NOT_INSTALLED.includes(relative(from, source).split(sep)[0]) });
  return { path, created: true };
}

// JSON 설정 파일 하나에 우리 항목만 더함: 없으면 만들고, 다른 칸의 값은 그대로, JSON 객체로 못 읽는 파일은 안 건드림.
// add(설정)은 더했으면 true, 이미 있으면 false, 모양이 틀려 못 더하면 null. 쓸 자리가 링크로 프로젝트 밖이면 읽지도 않고 broken_file
// shortcut: 다시 쓸 때 들여쓰기는 2칸으로 맞춰짐, 줄 모양까지 지켜야 하면 글 자리에 끼워 넣기
async function addEntry(project, path, empty, add) {
  await inProject(project, path);
  let data = empty;
  if (existsSync(path)) {
    try {
      data = JSON.parse(await readFile(path, 'utf8'));
    } catch {
      return { path, created: false, broken: true };
    }
  }
  const added = data && typeof data === 'object' && !Array.isArray(data) ? add(data) : null;
  if (added === null) return { path, created: false, broken: true };
  if (!added) return { path, created: false };
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(data, null, 2) + '\n');
  return { path, created: true };
}

/**
 * .claude/launch.json 의 configurations 에 openticket 항목 하나(미리보기 창이 이 항목으로 서버를 띄움).
 * @param {string} project 프로젝트 맨 위
 * @param {string} board 보드 폴더(항목에는 프로젝트에서 본 상대 경로로 적음)
 * @param {number} port 미리보기가 열 포트
 * @returns {Promise<{path: string, created: boolean, broken?: true, differs?: string[]}>} broken 은 파일이 JSON 객체가 아니거나 configurations 가 배열이 아니라 못 더함.
 *   이미 있으면 differs 에 이 도구의 것과 다른 점(previewDiffers)
 */
export async function installPreview(project, board, port) {
  const result = await addEntry(project, join(project, '.claude', 'launch.json'), { version: '0.0.1', configurations: [] }, (launch) => {
    if (!Array.isArray(launch.configurations)) return null;
    if (launch.configurations.some((c) => c?.name === 'openticket')) return false;
    launch.configurations.push({ name: 'openticket', runtimeExecutable: 'node', runtimeArgs: [MAIN, 'serve', '--board', relative(project, board)], port });
    return true;
  });
  return result.created || result.broken ? result : { ...result, differs: await previewDiffers(project, board) };
}

/**
 * .claude/settings.json 의 hooks.UserPromptSubmit 에 훅 하나: 사람이 말할 때마다 보드의 규칙과 지금 상태가 그 차례의 대화에 붙음.
 * 같은 훅(hook.js 나 hook prompt 를 부르는 것)이 이미 있으면 안 더함.
 * @param {string} project 프로젝트 맨 위
 * @returns {Promise<{path: string, created: boolean, broken?: true, differs?: string[]}>} broken 은 JSON 객체가 아니거나 hooks 모양이 달라 못 더함.
 *   이미 있으면 differs 에 이 도구의 것과 다른 명령(hookDiffers)
 */
export async function installHook(project) {
  const result = await addEntry(project, join(project, '.claude', 'settings.json'), {}, (settings) => {
    const hooks = settings.hooks ?? {};
    const groups = hooks.UserPromptSubmit ?? [];
    if (typeof hooks !== 'object' || Array.isArray(hooks) || !Array.isArray(groups)) return null;
    if (groups.some((group) => group?.hooks?.some?.((h) => isOurHook(h?.command)))) return false;
    settings.hooks = { ...hooks, UserPromptSubmit: [...groups, { hooks: [{ type: 'command', command: HOOK_COMMAND }] }] };
    return true;
  });
  return result.created || result.broken ? result : { ...result, differs: await hookDiffers(project) };
}
