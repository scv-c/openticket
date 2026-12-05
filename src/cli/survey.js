import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { basename, dirname, extname, join, sep } from 'node:path';
import { oneLine } from '../core/text.js';
import { t } from '../i18n.js';
import { localStamp } from '../core/time.js';

// 기존 프로젝트를 보드로 옮길 재료(survey): 프로젝트를 읽기만 해서 폴더 · 문서 · git 이력을 한 묶음으로 냄.
// 초안을 짜는 추론은 그 프로젝트의 AI 세션이 스킬대로 함. 코드 파일의 내용은 안 읽고, 어떤 파일도 안 씀
const BUILD = ['node_modules', 'dist', 'build', 'out', 'target', 'coverage', 'vendor', '__pycache__', 'venv', 'Pods', 'DerivedData'];
// 다른 탐색 도구가 남긴 것(코드 그래프 · 색인 · 묶음 파일): 있다고 알리기만 하고 읽지 않음
const TRACES = ['graphify-out', '.graphify', '.serena', '.aider.tags.cache.v3', 'repomix-output.xml', 'repomix-output.md', '.sourcegraph', 'GTAGS', 'cscope.out', 'tags'];
const TODO_HEADING = /할 ?일|남은|계획|목표|로드맵|앞으로|다음 (단계|할|작업)|roadmap|todo|to-do|backlog|next steps?/i;
const LIMIT = { files: 20000, docs: 30, headings: 8, tasks: 12, subjects: 8, recent: 30, branches: 15, tags: 10, changes: 30 };

// 프로젝트의 글(파일 이름, 문서의 제목 · 할 일, 커밋 제목)은 한 줄로 펴서(text.js 의 oneLine) 자름
const clip = (text, size = Infinity) => {
  const line = oneLine(text);
  return line.length > size ? `${line.slice(0, size - 1)}…` : line;
};
// 목록을 size 개로 자르고 남은 수를 끝에 한 칸으로
const cap = (list, size) => (list.length > size ? [...list.slice(0, size), t('survey.more', { n: list.length - size })] : list);

// git 은 읽기 전용으로만(ls-files, log, branch, tag, status). 잠금 파일도 안 만들게 --no-optional-locks,
// 한글 파일 이름이 따옴표 · 숫자로 바뀌지 않게 core.quotePath=false. 받은 프로젝트의 설정에 적힌 명령이 돌지 않게 fsmonitor · 훅 자리 · 서명 확인을 끄고
// LFS 필터는 빈 명령으로 덮고(받는 목록의 filter.lfs.* 가 무엇을 적었든 안 돎), 빠진 객체를 받아 오지 않게(GIT_NO_LAZY_FETCH).
// 30초 안에 안 끝나면 멈춤. 출력은 limit 바이트까지(넘으면 실패). 저장소가 아니거나 실패하면 null
const QUIET = ['-c', 'core.quotePath=false', '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', '-c', 'log.showSignature=false',
  '-c', 'filter.lfs.clean=', '-c', 'filter.lfs.smudge=', '-c', 'filter.lfs.process=', '-c', 'filter.lfs.required=false'];
export function git(root, args, limit = 256 << 20) {
  try {
    return execFileSync('git', ['--no-optional-locks', ...QUIET, ...args], {
      cwd: root, encoding: 'utf8', maxBuffer: limit, stdio: ['ignore', 'pipe', 'ignore'], timeout: 30_000, env: { ...process.env, GIT_NO_LAZY_FETCH: '1' },
    });
  } catch {
    return null;
  }
}

// 저장소의 설정(.git/config 와 그것이 불러오는 파일)의 칸이 모두 받는 목록에 있을 때만 git 을 부름: 저장소를 만들고 받아 올 때 git 이 적는 칸,
// 가지 · 원격 · 하위 모듈의 주소와 이름, 사용자 이름 · 메일(이 칸들로는 읽기 명령이 다른 명령을 돌리거나 다른 폴더를 보지 않음).
// 흔한 도구가 적는 칸도 받음: gh 의 remote.*.gh-resolved, husky 의 core.hooksPath, LFS 의 filter.lfs.* · lfs.*(훅 자리와 LFS 필터는 QUIET 가 덮음).
// 그 밖의 칸(다른 필터, fsmonitor, 다른 작업 폴더, 받아 오는 명령, 불러오기, 확장 등)이 하나라도 있으면 그 칸 이름들을 돌려주고 git 을 더 부르지 않음.
// 칸 이름만 읽음(설정 읽기는 명령을 돌리지 않음). 이름 목록은 1MB 까지: 읽기가 실패하면(넘음, 저장소가 아님 등) null 이고 부르는 쪽도 git 을 더 부르지 않음.
// git 은 절 이름과 열쇠를 소문자로 찍고 아랫이름은 적힌 그대로 둠: 목록은 찍힌 꼴 그대로(대소문자를 가려) 견줌
const KNOWN = new RegExp(`^(${[
  'core\\.(repositoryformatversion|filemode|bare|logallrefupdates|ignorecase|precomposeunicode|symlinks|autocrlf|hookspath)',
  'remote\\..+\\.(url|pushurl|fetch|gh-resolved)', 'branch\\..+\\.(remote|merge|rebase|pushremote|description|vscode-merge-base)',
  'submodule\\..+\\.(url|active)', 'user\\.(name|email)', 'pull\\.(rebase|ff)',
  'filter\\.lfs\\.(clean|smudge|process|required)', 'lfs\\.(repositoryformatversion|.+\\.(access|locksverify))',
].join('|')})$`);
export function unknownConfig(root) {
  const names = git(root, ['config', '--local', '--includes', '--name-only', '--list'], 1 << 20);
  return names === null ? null : [...new Set(names.split('\n').filter((name) => name && !KNOWN.test(name)))];
}

// 보드 폴더 안에서 git 이 따라가는 파일(names 는 보드 폴더에서 본 이름, 답은 프로젝트에서 본 경로). git 은 보드 폴더의 부모(프로젝트)에서
// 저장소 설정이 받는 목록의 칸뿐일 때만 부름. 부르지 않았거나(저장소가 아님, git 이 없음, 모르는 칸) 실패하면 null
export function trackedIn(dir, names) {
  const project = dirname(dir);
  const unknown = unknownConfig(project);
  const listed = unknown && !unknown.length ? git(project, ['ls-files', '-z', '--', ...names.map((name) => `${basename(dir)}/${name}`)]) : null;
  return listed === null ? null : listed.split('\0').filter(Boolean);
}

/**
 * run/ 을 git 이 따라가면 읽은 듣는 대화 목록을 믿지 않고 빈 것으로(규격 Ⅳ-5: 이 컴퓨터만의 자리가 아니라 pull 로 바뀜).
 * 서버가 뜰 때와 서버 없이 쓰는 명령이 부름. 목록이 비었으면 git 을 부르지 않음(훅 글은 말할 때마다 돌아 부르지 않음)
 * @param {object} state 보드 한 판(loadBoard)
 * @returns {string|null} 목록을 믿지 않았으면 알릴 한 줄
 */
export function distrustTracked(state) {
  if (!state.listeners.length || !trackedIn(state.dir, ['run'])?.length) return null;
  state.listeners = [];
  return t('cli.runTracked');
}

// 파일 목록(뿌리에서 본 경로). git 저장소면 git 이 아는 것(무시 목록을 따름), 아니면(또는 git 을 부르지 않을 때) 폴더를 걸음. 숨은 것 · 빌드 · 흔적 · 보드 폴더는 뺌
function listFiles(root, board, useGit = true) {
  const skip = (name, top) => name.startsWith('.') || BUILD.includes(name) || TRACES.includes(name) || (top && name === board);
  const listed = useGit ? git(root, ['ls-files', '--cached', '--others', '--exclude-standard', '-z']) : null;
  if (listed !== null) {
    const files = [...new Set(listed.split('\0'))].filter((path) => path && !path.split('/').some((name, i) => skip(name, i === 0)));
    return { repo: true, files, capped: false };
  }
  // 폴더를 걸 때는 이름 차례로(폴더를 읽는 차례는 기계마다 달라서)
  const files = [];
  const walk = (dir) => {
    let entries = [];
    try {
      entries = readdirSync(join(root, dir), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    } catch {}
    for (const entry of entries) {
      if (files.length >= LIMIT.files || skip(entry.name, !dir)) continue;
      const path = dir ? `${dir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) files.push(path);
    }
  };
  walk('');
  return { repo: false, files, capped: files.length >= LIMIT.files };
}

// 맨 위 파일 이름들, 맨 위 폴더마다 파일 수와 많은 확장자 셋
function layout(files) {
  const folders = new Map();
  for (const path of files) {
    const cut = path.indexOf('/');
    if (cut < 0) continue;
    const folder = folders.get(path.slice(0, cut)) ?? { name: path.slice(0, cut), files: 0, exts: {} };
    const ext = extname(path).slice(1).toLowerCase() || basename(path);
    folder.files++;
    folder.exts[ext] = (folder.exts[ext] ?? 0) + 1;
    folders.set(folder.name, folder);
  }
  return {
    top: files.filter((path) => !path.includes('/')),
    folders: [...folders.values()].sort((a, b) => b.files - a.files)
      .map((f) => ({ ...f, exts: Object.entries(f.exts).sort((a, b) => b[1] - a[1]).slice(0, 3) })),
  };
}

// 문서 한 장의 뼈대: 제목 줄(# · ##)과 할 일로 보이는 줄(체크 상자, TODO · FIXME, 할 일 · 계획 같은 제목 아래의 목록). 코드 블록 안은 건너뜀
function outline(text) {
  const headings = [];
  const tasks = [];
  let fence = false;
  let todo = 0;
  for (const line of text.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) {
      fence = !fence;
      continue;
    }
    if (fence) continue;
    // 제목 글은 빈칸 뒤의 첫 글자부터 줄 끝까지(끝의 빈칸은 뺌). 빈칸만 긴 줄도 줄 길이에 비례한 시간에 지나가게 되짚지 않는 꼴로
    const heading = line.match(/^(#{1,6})\s+(\S.*)/);
    if (heading) {
      const level = heading[1].length;
      const title = heading[2].trimEnd();
      if (todo && level <= todo) todo = 0;
      if (!todo && TODO_HEADING.test(title)) todo = level;
      if (level <= 2) headings.push(clip(title, 60));
      continue;
    }
    // 할 일 · 계획 제목 아래는 맨 앞 목록만(들여 쓴 줄은 풀이)
    const item = /^([-*+]|\d+[.)])\s+\S/.test(line);
    if (/^\s*[-*+]\s+\[[ xX]\]\s/.test(line) || /\b(TODO|FIXME)\b/.test(line) || (todo && item)) tasks.push(clip(line.trim(), 120));
  }
  // 제목이 많으면 앞 넷과 뒤 넷(결정 기록처럼 최근 것이 끝에 쌓이는 문서도 보이게)
  const half = LIMIT.headings / 2;
  return {
    headings: headings.length > LIMIT.headings ? [...headings.slice(0, half), t('survey.moreHeadings', { n: headings.length - LIMIT.headings }), ...headings.slice(-half)] : headings,
    tasks: cap(tasks, LIMIT.tasks),
  };
}

// 프로젝트 안의 진짜 파일만: 끝이 심볼릭 링크가 아니고, 링크를 다 풀어도 프로젝트 안(git 은 링크도 보통 경로로 알려 줌). 아니면 null
function realFile(top, root, path) {
  try {
    const full = join(root, path);
    const stat = lstatSync(full);
    return stat.isFile() && realpathSync(full).startsWith(top) ? stat : null;
  } catch {
    return null;
  }
}

// 문서: README 와 *.md(폴더 깊이 3까지, 시험 · 견본 폴더는 뺌). 맨 위 README 먼저, 그다음 최근에 고친 차례로.
// 고친 때는 그 파일을 마지막으로 고친 커밋의 시각(touched), 커밋에 없으면 파일의 시각(받아 온 저장소는 파일 시각이 다 같아서)
function readDocs(root, files, touched = new Map()) {
  const readme = (path) => /^readme/i.test(path);
  const sample = (path) => path.split('/').slice(0, -1).some((name) => /^(tests?|__tests__|fixtures?|testdata)$/i.test(name));
  const top = realpathSync(root) + sep;
  const found = files.filter((path) => ((/\.md$/i.test(path) && path.split('/').length <= 4) || readme(path)) && !sample(path))
    .map((path) => ({ path, stat: realFile(top, root, path) }))
    .filter((doc) => doc.stat)
    .map(({ path, stat }) => ({ path, modified: touched.get(path) ?? localStamp(stat.mtime) }))
    .sort((a, b) => readme(b.path) - readme(a.path) || b.modified.localeCompare(a.modified, 'en'));
  const docs = found.slice(0, LIMIT.docs)
    .map(({ path, modified }) => ({ path, modified: modified.slice(0, 10), ...outline(readFileSync(join(root, path), 'utf8')) }));
  return { docs, docsTotal: found.length };
}

// 그 날이 든 주의 월요일
function monday(date) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}

// git 이력. 합치기 커밋은 빼고(가지 안의 커밋이 이미 있음) 주마다 묶음: 맨 위 폴더별로 그 폴더를 고친 커밋 수.
// 제목은 최근 커밋 목록에 한 번, 그보다 앞선 것은 그 커밋이 가장 많이 고친 폴더 아래에 한 번. 그리고 안 합친 브랜치, 꼬리표, 커밋 안 한 변경.
// 보드 폴더는 뺌. touched 는 파일마다 마지막으로 고친 커밋의 시각(문서의 차례에 씀)
function readGit(root, since, board) {
  const paths = ['--', '.', `:(exclude)${board}`];
  const log = git(root, ['log', '--no-merges', '--no-renames', '--relative', '--date=iso-strict', '--format=%x1e%ad%x1f%s', '--name-only',
    ...(since ? [`--since=${since}`] : []), ...paths]) ?? '';
  const commits = log.split('\x1e').slice(1).map((record) => {
    const [head, ...names] = record.split('\n');
    const [at, subject] = head.split('\x1f');
    return { at, date: at.slice(0, 10), subject: clip(subject, 100), files: names.filter(Boolean) };
  });
  const weeks = new Map();
  const touched = new Map();
  const top = t('survey.top');
  const topOf = (path) => (path.includes('/') ? path.split('/')[0] : top);
  commits.forEach((c, i) => {
    const week = weeks.get(monday(c.date)) ?? { week: monday(c.date), commits: 0, areas: new Map() };
    const tops = {};
    for (const path of c.files) {
      tops[topOf(path)] = (tops[topOf(path)] ?? 0) + 1;
      if (!touched.has(path)) touched.set(path, c.at);
    }
    c.area = Object.entries(tops).sort((a, b) => b[1] - a[1])[0]?.[0] ?? top;
    for (const name of new Set([...Object.keys(tops), c.area])) {
      const area = week.areas.get(name) ?? { name, commits: 0, subjects: [] };
      if (tops[name]) area.commits++;
      if (name === c.area && i >= LIMIT.recent) area.subjects.push(`${c.date.slice(5)} ${c.subject}`);
      week.areas.set(name, area);
    }
    week.commits++;
    weeks.set(week.week, week);
  });
  const lines = (args) => (git(root, args) ?? '').split('\n').filter(Boolean);
  const rows = (args) => lines(args).map((line) => line.split('\t'));
  const branches = rows(['branch', '--no-merged', 'HEAD', '--format=%(refname:short)%09%(committerdate:short)%09%(subject)']);
  // 커밋 안 한 변경에서 init 이 깐 .claude/ 도 뺌(하던 일이 아니라 설치한 것)
  const changes = lines(['-c', 'color.status=false', 'status', '--short', '--ignore-submodules=all', ...paths, ':(exclude).claude']);
  return {
    branch: lines(['branch', '--show-current'])[0] ?? null,
    commits: commits.length,
    first: commits.at(-1)?.date ?? null,
    last: commits[0]?.date ?? null,
    since: since ?? null,
    weeks: [...weeks.values()].sort((a, b) => b.week.localeCompare(a.week, 'en')).map((w) => ({
      week: w.week, commits: w.commits,
      areas: [...w.areas.values()].sort((a, b) => b.commits - a.commits).map((a) => ({ ...a, subjects: cap(a.subjects, LIMIT.subjects) })),
    })),
    older: null,
    recent: commits.slice(0, LIMIT.recent).map((c) => ({ date: c.date, files: c.files.length, area: c.area, subject: c.subject })),
    branches: branches.slice(0, LIMIT.branches).map(([name, date, ...subject]) => ({ name, date, subject: clip(subject.join('\t'), 80) })),
    branchesTotal: branches.length,
    tags: rows(['tag', '--sort=-creatordate', '--format=%(refname:short)%09%(creatordate:short)']).slice(0, LIMIT.tags).map(([name, date]) => ({ name, date })),
    changes: cap(changes, LIMIT.changes),
    changesTotal: changes.length,
    touched,
  };
}

// 사람과 AI 가 읽는 글
function render(m) {
  const out = [`openticket survey · ${m.name} · ${m.root}`, t('survey.readOnly'), '', t('survey.project')];
  out.push(m.top.length ? t('survey.topFiles', { n: m.top.length, list: cap(m.top, 20).map((name) => clip(name)).join(', ') }) : t('survey.noTopFiles', { n: 0 }));
  for (const f of m.folders) out.push(t('survey.folder', { name: clip(f.name), files: f.files, exts: f.exts.map(([ext, n]) => `${clip(ext)} ${n}`).join(', ') }));
  if (m.capped) out.push(t('survey.capped', { max: LIMIT.files }));
  if (m.traces.length) out.push(t('survey.traces', { list: m.traces.join(', ') }));

  out.push('', t('survey.docs', { n: m.docs.length, total: m.docsTotal }));
  for (const d of m.docs) {
    out.push(t('survey.doc', { path: clip(d.path), date: d.modified }));
    if (d.headings.length) out.push(`  ${t('survey.headings', { list: d.headings.join(' / ') })}`);
    out.push(...d.tasks.map((task) => `  ${task}`));
  }

  const g = m.git;
  if (m.gitUnreadable) return [...out, '', t('survey.gitUnreadable')];
  if (m.gitSkipped.length) return [...out, '', t('survey.gitSkipped', { names: clip(m.gitSkipped.slice(0, 3).join(' · '), 120) })];
  if (!g) return [...out, '', t('survey.noGit')];
  const head = { n: g.commits, first: g.first ?? '-', last: g.last ?? '-', since: g.since, branch: g.branch ?? '-' };
  out.push('', t(g.since ? 'survey.gitSince' : 'survey.git', head));
  out.push(t('survey.recent', { n: g.recent.length }), ...g.recent.map((c) => `  ${c.date.slice(5)} · ${c.files} · ${clip(c.area)} · ${c.subject}`));
  out.push(t('survey.weeksHead', { recent: LIMIT.recent }));
  for (const w of g.weeks) {
    out.push(t('survey.week', { week: w.week, n: w.commits, areas: w.areas.filter((a) => a.commits).map((a) => `${clip(a.name)} ${a.commits}`).join(', ') }));
    for (const a of w.areas) out.push(...a.subjects.map((subject) => `  ${clip(a.name)} · ${subject}`));
  }
  if (g.older) out.push(t('survey.older', { weeks: g.older.weeks, n: g.older.commits }));
  out.push(t('survey.branches', { n: g.branchesTotal }), ...g.branches.map((b) => `  ${clip(b.name)} · ${clip(b.date)} · ${b.subject}`));
  out.push(g.tags.length ? t('survey.tags', { n: g.tags.length, list: g.tags.map((tag) => `${clip(tag.name)} ${clip(tag.date)}`).join(', ') }) : t('survey.noTags', { n: 0 }));
  out.push(t('survey.changes', { n: g.changesTotal }), ...g.changes.map((line) => `  ${clip(line)}`));
  return out;
}

// --max 줄에 맞춤. 덜 아쉬운 것부터 줄임: 문서 제목 줄(오래 안 고친 문서부터) → 주마다의 커밋 제목(오래된 주부터, 최근 커밋은 따로 있음)
// → 오래된 주를 "그 전 N주" 한 줄로 → 오래 안 고친 문서. 할 일 줄과 최근 커밋 · 커밋 안 한 변경은 끝까지 남김. 줄인 것은 끝에 한 줄로
function fit(m, max) {
  if (render(m).length <= max) return render(m);
  // 줄인 것마다의 이름(언어 묶음의 열쇠)과 줄이는 한 걸음
  const steps = [
    ['survey.cut.headings', () => m.docs.findLast((d) => d.headings.length)?.headings.splice(0).length],
    ['survey.cut.subjects', () => {
      const week = m.git?.weeks.findLast((w) => w.areas.some((a) => a.subjects.length));
      week?.areas.forEach((a) => a.subjects.splice(0));
      return Boolean(week);
    }],
    ['survey.cut.weeks', () => {
      const week = m.git?.weeks.pop();
      if (week) m.git.older = { weeks: (m.git.older?.weeks ?? 0) + 1, commits: (m.git.older?.commits ?? 0) + week.commits };
      return Boolean(week);
    }],
    ['survey.cut.docs', () => m.docs.pop()],
  ];
  for (const [key, cut] of steps) {
    let n = 0;
    while (render(m).length > max - 1 && cut()) n++;
    if (n) m.trimmed.push(t(key, { n }));
  }
  let lines = render(m);
  if (lines.length > max - 1) {
    m.trimmed.push(t('survey.cut.tail', { n: lines.length - (max - 1) }));
    lines = lines.slice(0, max - 1);
  }
  return [...lines, t('survey.trimmed', { max, list: m.trimmed.join(', ') })];
}

/**
 * 옮길 재료 모으기(명령 survey). 읽기만 하고 아무것도 안 씀.
 * @param {string} root 프로젝트 맨 위
 * @param {object} [options={}]
 * @param {string} [options.board='openticket'] 건너뛸 보드 폴더 이름
 * @param {string} [options.since] git 이력의 시작 날짜 'YYYY-MM-DD'. 없으면 처음부터
 * @param {number} [options.max=400] 글의 줄 수 한도. 넘으면 덜 아쉬운 것부터 줄이고 끝에 줄인 것을 한 줄로
 * @returns {{data: object, text: string}} 명령의 답 모양(--json 의 data, 사람과 AI 가 읽는 글). git 저장소가 아니거나 저장소 설정에 받는 목록 밖의 칸이 있으면
 *   data.git 이 null(data.gitSkipped 는 그 칸 이름들, 없으면 빈 목록)
 */
export function survey(root, { board = 'openticket', since, max = 400 } = {}) {
  // 저장소 설정에 받는 목록 밖의 칸이 있거나 설정을 읽지 못하면 git 을 부르지 않고 폴더를 걸어 파일만 셈(git 이력은 그 까닭 한 줄).
  // 읽지 못했는데 .git 이 없으면 저장소가 아닌 폴더
  const unknown = unknownConfig(root);
  const gitSkipped = unknown ?? [];
  const gitUnreadable = unknown === null && existsSync(join(root, '.git'));
  const { repo, files, capped } = listFiles(root, board, unknown !== null && !gitSkipped.length);
  const { touched, ...history } = repo ? readGit(root, since, board) : {};
  const model = {
    root, name: basename(root), ...layout(files), capped, gitSkipped, gitUnreadable,
    traces: TRACES.filter((name) => existsSync(join(root, name))),
    ...readDocs(root, files, touched),
    git: repo ? history : null,
    trimmed: [],
  };
  const text = fit(model, max).join('\n');
  return { data: model, text };
}
