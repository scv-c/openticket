import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OtError } from '../core/errors.js';
import { insideBoard } from '../store/board.js';

// init 이 프로젝트(보드 폴더의 부모)에 까는 것: AI 용 스킬, Claude 앱의 미리보기 설정 한 항목, 말할 때마다 도는 훅 한 항목. 이미 있으면 그대로 둠
const SKILL = fileURLToPath(new URL('../../skills/openticket/', import.meta.url));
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
  throw new OtError('broken_file', `심볼릭 링크라 따라가지 않음(프로젝트 밖을 가리킬 수 있음): ${shown}`, { path: shown });
});

/**
 * 스킬 폴더 복사(.claude/skills/openticket/). 시험(evals/)은 이 저장소에만 둠. 이미 있으면 안 건드림.
 * @param {string} project 프로젝트 맨 위(보드 폴더의 부모)
 * @returns {Promise<{path: string, created: boolean}>} 쓸 자리가 링크로 프로젝트 밖이면 broken_file 을 던짐
 */
export async function installSkill(project) {
  const path = join(project, '.claude', 'skills', 'openticket');
  if (existsSync(path)) return { path, created: false };
  await inProject(project, path);
  await cp(SKILL, path, { recursive: true, filter: (from) => relative(SKILL, from) !== 'evals' });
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
 * @returns {Promise<{path: string, created: boolean, broken?: true}>} broken 은 파일이 JSON 객체가 아니거나 configurations 가 배열이 아니라 못 더함
 */
export const installPreview = (project, board, port) => addEntry(project, join(project, '.claude', 'launch.json'), { version: '0.0.1', configurations: [] }, (launch) => {
  if (!Array.isArray(launch.configurations)) return null;
  if (launch.configurations.some((c) => c?.name === 'openticket')) return false;
  launch.configurations.push({ name: 'openticket', runtimeExecutable: 'node', runtimeArgs: [MAIN, 'serve', '--board', relative(project, board)], port });
  return true;
});

/**
 * .claude/settings.json 의 hooks.UserPromptSubmit 에 훅 하나: 사람이 말할 때마다 보드의 규칙과 지금 상태가 그 차례의 대화에 붙음.
 * 같은 훅(hook.js 나 hook prompt 를 부르는 것)이 이미 있으면 안 더함.
 * @param {string} project 프로젝트 맨 위
 * @returns {Promise<{path: string, created: boolean, broken?: true}>} broken 은 JSON 객체가 아니거나 hooks 모양이 달라 못 더함
 */
export const installHook = (project) => addEntry(project, join(project, '.claude', 'settings.json'), {}, (settings) => {
  const hooks = settings.hooks ?? {};
  const groups = hooks.UserPromptSubmit ?? [];
  if (typeof hooks !== 'object' || Array.isArray(hooks) || !Array.isArray(groups)) return null;
  if (groups.some((group) => group?.hooks?.some?.((h) => isOurHook(h?.command)))) return false;
  settings.hooks = { ...hooks, UserPromptSubmit: [...groups, { hooks: [{ type: 'command', command: HOOK_COMMAND }] }] };
  return true;
});
