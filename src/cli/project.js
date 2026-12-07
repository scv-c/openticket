import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { OtError, fail } from '../core/errors.js';
import { statusName } from '../core/statuses.js';
import { changesText } from '../core/dates.js';
import { checkBoard, problemLine } from '../core/doctor.js';
import { convertImages, sizeText, toWebp } from '../core/images.js';
import { importTickets } from '../core/imports.js';
import { idText, lineText, oneLine } from '../core/text.js';
import { LANGS, langOf, t } from '../i18n.js';
import { localStamp } from '../core/time.js';
import { DEFAULT_CONFIG, findBoard, givenBoard, initBoard, isPort, loadBoard, readBoard, readConfig, readImageFile, scanFiles } from '../store/board.js';
import { COMMAND, shellWord } from '../server/server.js';
import { call, connect, readDirect, readInput, readJsonArg, session, write } from './client.js';
import { promptText } from './hook.js';
import { hookDiffers, inProject, installHook, installPreview, installSkill, previewDiffers, skillDiffers } from './install.js';
import { writeSample } from './sample.js';
import { survey, trackedIn } from './survey.js';

// 프로젝트에 깔고 옮겨 오고 돌보는 명령: init(보드 · 스킬 · 미리보기 · 훅), hook prompt(말할 때마다 대화에 붙는 글, hook.js),
// survey(이미 진행 중인 프로젝트를 옮길 재료), import(초안 여러 장을 한 번에), doctor(보드 점검), webp(그림을 WebP 로)

// 보드의 언어(스킬은 이 언어의 판을 깔고 견줌). 설정을 못 읽으면 처음 언어(main 이 글의 언어를 고를 때와 같음)
const boardLang = async (dir) => langOf(await readConfig(dir).catch(() => ({})));

// 들여올 것을 나무로(--dry-run). 번호는 지금 보드로 셈한 예상. 이미 있는 상위는 "이미 있음" 한 줄 아래에
function importTree(state, { tickets, created, changes }) {
  const refs = new Map(created.map(({ ref, id }) => [id, ref]));
  const fresh = tickets.filter((t) => refs.has(t.id));
  const lines = [];
  const walk = (parent, depth) => {
    for (const ticket of fresh.filter((draft) => draft.parent === parent)) {
      const steps = ticket.steps.length ? ` · ${t('cli.steps', { done: ticket.steps.filter((s) => s.done).length, total: ticket.steps.length })}` : '';
      const span = ticket.start || ticket.due ? ` · ${ticket.start ?? '?'} ~ ${ticket.due ?? '?'}` : '';
      lines.push(`${'  '.repeat(depth)}- ${ticket.id} ${oneLine(ticket.level)} ${oneLine(ticket.title)} · ${oneLine(statusName(state.config, ticket.status))}`
        + `${ticket.owner ? ` · ${idText(ticket.owner)}` : ''}${span}${steps} · ref ${oneLine(refs.get(ticket.id))}`);
      walk(ticket.id, depth + 1);
    }
  };
  walk(null, 0);
  for (const id of new Set(fresh.filter((ticket) => ticket.parent && !refs.has(ticket.parent)).map((ticket) => ticket.parent))) {
    lines.push(`- ${t('cli.import.exists', { id, title: oneLine(state.tickets[id].title) })}`);
    walk(id, 1);
  }
  const levels = state.config.levels.map((l) => [oneLine(l.name), fresh.filter((ticket) => ticket.level === l.id).length]).filter(([, n]) => n);
  return [
    t('cli.import.planned', { n: fresh.length, levels: levels.map(([name, n]) => `${name} ${n}`).join(' · ') }),
    ...lines,
    ...(changes.length ? [t('cli.import.alongPlanned', { list: changesText(changes).join(', ') })] : []),
  ].join('\n');
}

// 글롭 하나가 경로 하나에 맞는가: 이어진 별표 둘 이상(**)은 아무 글자나, **/ 는 폴더 0개 이상, * 는 / 를 뺀 글자, ? 는 / 를 뺀 한 글자.
// 되짚기 없이 경로의 자리마다 닿을 수 있는지를 표로 셈(글롭 길이 × 경로 길이): 받은 파일의 어떤 줄도 오래 걸리지 않게
function globMatches(glob, path) {
  const tokens = [];
  for (let i = 0; i < glob.length; i++) {
    if (glob[i] !== '*') {
      tokens.push(glob[i]);
      continue;
    }
    let end = i;
    while (glob[end] === '*') end++;
    const dirs = end - i > 1 && glob[end] === '/';
    tokens.push(end - i > 1 ? (dirs ? '**/' : '**') : '*');
    i = (dirs ? end : end - 1);
  }
  let reach = Array.from({ length: path.length + 1 }, (_, p) => p === 0);
  for (const token of tokens) {
    const next = new Array(path.length + 1).fill(false);
    for (let p = 0; p <= path.length; p++) {
      if (!reach[p]) continue;
      if (token === '**') {
        next.fill(true, p);
        break;
      }
      if (token === '**/') {
        next[p] = true;
        for (let q = p + 1; q <= path.length; q++) if (path[q - 1] === '/') next[q] = true;
      } else if (token === '*') {
        for (let q = p; q <= path.length && (q === p || path[q - 1] !== '/'); q++) next[q] = true;
      } else if (p < path.length && (token === '?' ? path[p] !== '/' : path[p] === token)) next[p + 1] = true;
    }
    reach = next;
  }
  return reach[path.length];
}

// .gitignore 의 한 줄이 보드 폴더 안의 경로(또는 그것을 담은 폴더)를 가리키는가: / 로 시작하거나 가운데 / 가 있으면 맨 위에서 본 경로에,
// 아니면 이름 하나에 견줌. / 로 끝나면 폴더만
function ignoreMatches(pattern, path) {
  const body = pattern.replace(/^\//, '').replace(/\/$/, '');
  const anchored = pattern.startsWith('/') || body.includes('/');
  const parts = path.replace(/\/$/, '').split('/');
  return parts.some((name, i) => {
    const isDir = i < parts.length - 1 || path.endsWith('/');
    return (isDir || !pattern.endsWith('/')) && globMatches(body, anchored ? parts.slice(0, i + 1).join('/') : name);
  });
}

// 보드 폴더의 .gitignore 에 이 컴퓨터에만 둘 것(run/ · config.local.json)의 줄이 있는지, 그것을 되돌리는 ! 줄이 없는지, git 이 이미 따라가는 그 파일이 없는지,
// 프로젝트의 .claude/ 항목(스킬 · 미리보기 · 훅)이 이 도구가 까는 것과 같은지. git 은 survey 와 같이 저장소 설정이 받는 목록의 칸뿐일 때만 부름(아니면 그 점검만 건너뜀).
// 점검의 문제 모양({code, path, ticket, message}). 자리는 .gitignore 는 보드 폴더에서, .claude/ 항목은 프로젝트에서 본 경로
async function projectProblems(dir) {
  const project = dirname(dir);
  const problems = [];
  const add = (path, message) => problems.push({ code: 'invalid_field', path, ticket: null, message });
  const path = join(dir, '.gitignore');
  const stat = lstatSync(path, { throwIfNoEntry: false });
  const lines = stat?.isFile() && stat.size <= 64 * 1024 ? readFileSync(path, 'utf8').split('\n').map((line) => line.trim()) : [];
  const missing = [['run/', /^\/?run(\/\**)?$/], ['config.local.json', /^\/?config\.local\.json$/]].filter(([, pattern]) => !lines.some((line) => pattern.test(line))).map(([name]) => name);
  if (missing.length) add('.gitignore', t('doctor.gitignore', { lines: missing.join(' · ') }));
  // 200자를 넘거나 대괄호 · 역슬래시가 든 되돌리는 줄은 견주지 않고 짚음(견주는 셈이 글자 묶음 · 이스케이프를 모름).
  // 소문자로 견줌(대소문자를 가리지 않는 git 설정에서는 대소문자만 다른 줄도 같은 것을 되돌림)
  const negated = lines.filter((line) => line.startsWith('!') && (line.length > 200 || /[[\\]/.test(line)
    || ['run/', 'run/origin.jsonl', 'config.local.json'].some((target) => ignoreMatches(line.slice(1).toLowerCase(), target))));
  if (negated.length) add('.gitignore', t('doctor.gitignoreNegated', { lines: lineText(negated.join(' · '), 60) }));
  const files = trackedIn(dir, ['run', 'config.local.json']) ?? [];
  if (files.length) add('.gitignore', t('doctor.tracked', { paths: lineText(`${files.slice(0, 3).join(' · ')}${files.length > 3 ? ' …' : ''}`, 120) }));
  for (const [item, what] of [['.claude/skills/openticket', await skillDiffers(project, await boardLang(dir))], ['.claude/launch.json', await previewDiffers(project, dir)], ['.claude/settings.json', await hookDiffers(project)]]) {
    if (what.length) add(item, t('doctor.claudeDiffers', { what: what.join(' · ') }));
  }
  return problems;
}

export const PROJECT_COMMANDS = {
  // 보드 폴더를 만들고, 그 부모(프로젝트)에 스킬 · 미리보기 설정 · 훅을 깖. 이미 있으면 그대로 둠.
  // 새로 만들 보드 폴더가 링크면 그 끝도 프로젝트 안이어야 함(아니면 아무것도 안 쓰고 멈춤). 이미 있는 보드는 읽기만 해서 보지 않음
  async init(args, flags) {
    // 새 보드의 언어(--lang): 지원 언어 그대로만. 보드가 이미 있으면 무시하고 그대로 둠(언어를 바꾸는 길은 config --lang)
    if (flags.lang !== undefined && !Object.hasOwn(LANGS, flags.lang)) {
      fail('invalid_field', t('err.config.lang', { langs: Object.keys(LANGS).join(', ') }), { field: 'lang', reason: 'lang_unknown' });
    }
    // 새 보드의 포트(--port): serve --port 와 같은 검사(수, 0~65535. 빈 글 · 빈칸만은 수가 아님). config.local.json 에 적히고 미리보기 항목은 늘 보드의 포트를 씀.
    // 보드나 그 폴더의 config.local.json 이 이미 있으면 덮지 않으므로 무시됨
    const port = flags.port === undefined ? undefined : flags.port.trim() ? Number(flags.port) : NaN;
    if (port !== undefined && !Number.isInteger(port)) fail('bad_request', t('err.cli.port', { port: lineText(flags.port, 20) }));
    if (port !== undefined && !isPort(port)) fail('bad_request', t('err.http.port', { port: JSON.stringify(port) }));
    // 이미 있는 보드 폴더가 링크면 그 끝이 프로젝트 안이어야 함(givenBoard: 위로 찾은 보드 · --board 와 같은 잣대)
    const dir = givenBoard(flags.board ?? 'openticket');
    const project = dirname(dir);
    if (!existsSync(join(dir, 'config.json'))) {
      mkdirSync(project, { recursive: true });
      await inProject(project, join(dir, 'config.json'));
    }
    const created = await initBoard(dir, flags.lang ?? null, port);
    if (created && flags.sample) await writeSample(dir);
    const skill = flags.skill === false ? null : await installSkill(project, await boardLang(dir));
    const preview = flags.preview === false ? null : await installPreview(project, dir, (await loadBoard(dir)).local.port);
    const hook = flags.hook === false ? null : await installHook(project);
    // 문서나 git 이 이미 있는 프로젝트면 옮기는 법 한 줄(--json 은 ongoing: true). 옮기기는 사람이 AI 에게 말할 때 스킬대로(survey → 초안 → 확인 → import)
    const ongoing = created && !flags.sample && (existsSync(join(project, '.git')) || readdirSync(project).some((name) => /\.md$/i.test(name)));
    // 새 보드(시연 보드 말고)면 맨 끝에 다음 걸음 두 줄: AI 와 함께 · 직접. 같은 터미널에서 그대로 치면 되게, 보드가 이 폴더의 openticket 이 아니면 그 자리(--board)를 넣음
    const next = created && !flags.sample;
    const serve = `${COMMAND} serve${dir === resolve('openticket') ? '' : ` --board ${shellWord(flags.board)}`}`;
    // 이미 있던 항목이 이 도구가 까는 것과 다르면 "그대로 둠" 대신 무엇이 다른지(고치지는 않음)
    const differs = (item) => item.differs?.join(' · ');
    const lines = [
      created ? t(flags.sample ? 'init.createdSample' : 'init.created', { dir }) : t('init.exists', { dir }),
      skill && (skill.created ? t('init.skill', { path: skill.path }) : differs(skill) ? t('init.skillDiffers', { path: skill.path, what: differs(skill) })
        : t('init.skillKept', { path: skill.path })),
      preview && (preview.broken ? t('init.previewBroken', { path: preview.path })
        : preview.created ? t('init.preview', { path: preview.path }) : differs(preview) ? t('init.previewDiffers', { path: preview.path, what: differs(preview) })
          : t('init.previewKept', { path: preview.path })),
      hook && (hook.broken ? t('init.hookBroken', { path: hook.path })
        : hook.created ? t('init.hook', { path: hook.path }) : differs(hook) ? t('init.hookDiffers', { path: hook.path, what: differs(hook) })
          : t('init.hookKept', { path: hook.path })),
      ongoing && t('init.ongoing'),
      next && (project === process.cwd() ? t('init.nextAiHere') : t('init.nextAiThere', { dir: dirname(flags.board) })),
      next && t('init.nextDirect', { command: serve }),
    ];
    return { data: { dir, created, skill, preview, hook, ongoing }, text: lines.filter(Boolean).join('\n') };
  },

  // Claude Code 의 UserPromptSubmit 훅: 표준 출력이 그 차례의 대화에 붙음. 보드가 없으면 아무것도 안 찍고, 무슨 일이 있어도 종료 0(대화를 막지 않게)
  async hook([kind], flags) {
    if (kind !== 'prompt') fail('bad_request', 'hook prompt');
    const text = await promptText(flags).catch(() => null);
    if (text) console.log(text);
  },

  // 읽기만 하는 재료 모으기. 프로젝트 맨 위는 보드 폴더의 부모, 보드가 아직 없으면 지금 폴더
  async survey(args, flags) {
    const board = flags.board ? givenBoard(flags.board) : findBoard(process.cwd());
    const max = flags.max === undefined ? 400 : Number(flags.max);
    if (!Number.isInteger(max) || max < 1) fail('bad_request', t('err.cli.max', { max: lineText(flags.max, 20) }));
    if (flags.since !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(flags.since)) fail('bad_request', t('err.cli.since', { since: lineText(flags.since, 20) }));
    return survey(board ? dirname(board) : process.cwd(), { board: board ? basename(board) : 'openticket', since: flags.since, max });
  },

  // 초안 여러 장을 한 번에(규칙은 new · set 과 같음). --dry-run 은 쓰지 않고 나무만 보여 줌
  async import(args, flags) {
    if (flags.from === undefined) fail('bad_request', t('cli.usage.import'));
    const drafts = readJsonArg(flags.from);
    if (flags['dry-run']) {
      return readDirect(await connect(flags), flags, (state, as) => {
        const result = importTickets(state, drafts, { by: as, via: 'cli', session: session(), at: localStamp(new Date()) });
        return { data: { created: result.created, changes: result.changes, tickets: result.tickets }, text: importTree(state, result) };
      });
    }
    const result = await write(flags, 'POST', '/api/imports', drafts,
      (state, ctx) => importTickets(state, drafts, ctx), (state, r) => ({ created: r.created, changes: r.changes }));
    return {
      data: result,
      text: [
        t('cli.import.done', { n: result.created.length }),
        ...result.created.map(({ ref, id }) => `${ref} → ${id}`),
        ...(result.changes.length ? [t('cli.import.along', { list: changesText(result.changes).join(', ') })] : []),
      ].join('\n'),
    };
  },

  // 보드 점검: 고치지 않고 문제만 찍음. 서버가 떠 있으면 서버가 점검해 알림도 갈음(고친 뒤 부르면 화면의 알림이 지워짐), 꺼져 있으면 파일에서 바로
  async doctor(args, flags) {
    const conn = await connect(flags);
    let data;
    if (conn.base) data = await call(conn, flags, 'POST', '/api/checks');
    else {
      data = await readBoard(conn.dir, async (state) => {
        const files = await scanFiles(state);
        return { problems: checkBoard(state, files), tickets: Object.keys(state.tickets).length, images: files.filter((file) => file.head).length, maxBytes: state.config.content.maxBytes };
      });
    }
    // 서버의 점검이 보지 않는 것: 보드 폴더의 .gitignore, 프로젝트의 .claude/ 항목이 이 도구가 까는 것과 같은지(고치지 않음)
    data = { ...data, problems: [...data.problems, ...(await projectProblems(conn.dir))] };
    const { problems } = data;
    const summary = t('doctor.summary', { tickets: data.tickets, images: data.images, max: sizeText(data.maxBytes) });
    return {
      data,
      text: problems.length ? [t('doctor.problems', { n: problems.length, summary }), ...problems.map((p) => `- ${problemLine(p)}`)].join('\n')
        : t('doctor.clean', { summary }),
    };
  },

  // 그림을 WebP 로. 파일을 주면 옆에 같은 이름의 .webp 를 씀(원본은 그대로, 보드가 있으면 그 한도, 없으면 기본 1MB 에 맞춰 줄임).
  // --all 은 보드의 옛 그림(WebP 아닌 그림 칸)을 한 번에 바꾸고 티켓의 그림 칸도 고침
  async webp(files, flags) {
    if (flags.all) {
      const result = await write(flags, 'POST', '/api/images/webp', {},
        (state, ctx) => convertImages(state, ctx, (url) => readImageFile(state.dir, url)), (state, r) => ({ converted: r.converted, failed: r.failed }));
      const lines = [
        ...result.converted.map((c) => t(c.scale ? 'cli.webp.convertedShrunk' : 'cli.webp.converted', {
          ticket: c.ticket, n: c.n, from: c.from.slice(1), to: c.to.slice(1), size: sizeText(c.bytes), k: c.scale && 1 / c.scale,
        })),
        ...result.failed.map((f) => t('cli.webp.failed', { ticket: f.ticket, n: f.n, message: f.message, code: f.code })),
      ];
      return { data: result, text: lines.length ? `${t('cli.webp.summary', { converted: result.converted.length, failed: result.failed.length })}\n${lines.join('\n')}` : t('cli.webp.none') };
    }
    if (!files.length) fail('bad_request', t('cli.usage.webp'));
    const board = flags.board ? givenBoard(flags.board) : findBoard(process.cwd());
    const { maxBytes } = (board ? await readConfig(board) : DEFAULT_CONFIG).content;
    const done = files.map((file) => {
      const bytes = readInput(file);
      let webp;
      try {
        webp = toWebp(bytes, maxBytes);
      } catch (error) {
        throw error instanceof OtError ? new OtError(error.code, `${oneLine(file)}: ${error.message}`, error.details) : error;
      }
      if (webp.from === 'webp') return { file, out: file, from: 'webp', before: bytes.length, bytes: bytes.length };
      const out = join(dirname(file), `${basename(file, extname(file))}.webp`);
      writeFileSync(out, webp.bytes);
      return { file, out, from: webp.from, before: bytes.length, bytes: webp.bytes.length, ...(webp.scale < 1 && { scale: webp.scale }) };
    });
    const line = (d) => (d.from === 'webp' ? t('cli.webp.already', { file: d.file, size: sizeText(d.bytes) })
      : t(d.scale ? 'cli.webp.fileShrunk' : 'cli.webp.file', {
        file: d.file, out: d.out, before: sizeText(d.before), after: sizeText(d.bytes), max: sizeText(maxBytes), k: d.scale && 1 / d.scale,
      }));
    return { data: done, text: done.map(line).join('\n') };
  },
};
