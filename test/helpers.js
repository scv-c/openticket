import { appendFileSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { eventMark } from '../src/core/origin.js';
import { initBoard, listenersFile, loadBoard, originKey, readOrigin, writeRun } from '../src/store/board.js';
import { formatTicket } from '../src/store/ticket-file.js';
import { writeSample } from '../src/cli/sample.js';

// 시험용: 듣는 대화 목록의 줄에 이 컴퓨터의 서버가 쓴 것처럼 표시를 붙임(쓴 차례를 하나 올려 run/origin.jsonl 에 덧붙이고 줄마다 그 차례로 맺음).
// 표시 없는 줄 · 앞 차례의 줄은 파일만 바뀐 줄(받은 폴더, pull, 손으로 고침, 되돌려 놓은 옛 목록)이라 읽을 때 버려짐
export async function markListeners(dir, listeners) {
  const file = listenersFile({ listeners, origin: await readOrigin(dir) });
  appendFileSync(join(dir, 'run', 'origin.jsonl'), `${JSON.stringify(file.turn)}\n`);
  return file.lines;
}
export const writeListeners = async (dir, listeners) => writeRun(dir, 'listeners', await markListeners(dir, listeners));

// 시험용: 손으로 지은 기록 줄을 이 컴퓨터의 서버 · 명령이 쓴 것처럼 덧붙임(run/origin.jsonl 에 표시도 남김).
// 파일에 있던 글(받은 폴더, pull)로 다룰 줄은 표시 없이 events.jsonl 에 바로 씀
export async function appendLocalEvents(dir, events) {
  const key = await originKey(dir);
  appendFileSync(join(dir, 'events.jsonl'), events.map((event) => `${JSON.stringify(event)}\n`).join(''));
  appendFileSync(join(dir, 'run', 'origin.jsonl'), events.map((event) => `${JSON.stringify({ seq: event.seq, mark: eventMark(key, event) })}\n`).join(''));
}

// 설정 파일에 바로 적은 역할 정의 · 하는 일을 이 컴퓨터의 명령으로 저장한 것처럼: 그 두 칸을 정한 config.changed 하나를 표시와 함께 덧붙임
export async function appendSavedNotes(dir, people) {
  const lines = readFileSync(join(dir, 'events.jsonl'), 'utf8').split('\n').filter(Boolean);
  const seq = (lines.length ? JSON.parse(lines.at(-1)).seq : 0) + 1;
  const bare = people.map(({ harness, about, ...rest }) => rest);
  const event = { seq, at: '2026-12-01T09:00:00+09:00', type: 'config.changed', ticket: null, by: 'me', via: 'cli', session: null, to: null, wake: 'none', data: { people: [bare, people] } };
  await appendLocalEvents(dir, [event]);
}

// 시험용 PNG: rows = 줄마다 표본 바이트(거르기 없음). 색 종류 · 깊이 · 비월 · 팔레트 · 투명 · 색 프로필을 골라 만듦.
// level 은 그림 바이트의 압축 수준(기본은 zlib 의 기본값). 0 이면 압축하지 않아 파일 크기가 압축 라이브러리의 판 · 기계에 기대지 않음
export function makePng({ width, height, rows, depth = 8, type = 6, interlace = 0, palette = null, trns = null, icc = null, level = -1 }) {
  const chunk = (name, data) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(name, 4, 'latin1');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])));
    return Buffer.concat([head, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = depth;
  ihdr[9] = type;
  ihdr[12] = interlace;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    ...(icc ? [chunk('iCCP', Buffer.concat([Buffer.from('test\0\0', 'latin1'), deflateSync(icc)]))] : []),
    ...(palette ? [chunk('PLTE', Buffer.from(palette))] : []),
    ...(trns ? [chunk('tRNS', Buffer.from(trns))] : []),
    chunk('IDAT', deflateSync(Buffer.concat(rows.map((row) => Buffer.from([0, ...row]))), { level })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// 시험용 RGBA PNG: color(x, y) → [r, g, b, a]. level 은 makePng 와 같음
export function pngOf(width, height, color, level) {
  const rows = Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => color(x, y)).flat());
  return makePng({ width, height, rows, level });
}

// 시험용 임시 폴더(openticket-*): 시험 프로세스가 끝날 때 지움
const temps = [];
process.on('exit', () => temps.forEach((dir) => rmSync(dir, { recursive: true, force: true })));
export async function tempDir(prefix = 'openticket-') {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  temps.push(dir);
  return dir;
}

// 시험용 보드: 임시 폴더에 init --sample 과 같은 보드. 깐 때는 시험의 시계(fixed-clock.js)와 같은 이야기의 날이라 날짜가 지은 그대로.
// sprints: false 면 스프린트 없는 보드(스프린트를 처음부터 만드는 시험): 설정의 sprints 와 task 의 sprint 칸을 지운 파일로
export async function sampleBoard({ sprints = true } = {}) {
  const dir = join(await tempDir(), 'openticket');
  await initBoard(dir);
  await writeSample(dir, '2026-12-03T11:30:00+09:00');
  if (!sprints) {
    const { sprints: _sprints, ...config } = JSON.parse(readFileSync(join(dir, 'config.json'), 'utf8'));
    writeFileSync(join(dir, 'config.json'), `${JSON.stringify(config, null, 2)}\n`);
    for (const ticket of Object.values((await loadBoard(dir)).tickets).filter((t) => t.sprint)) {
      writeFileSync(join(dir, 'tickets', `${ticket.id}.md`), formatTicket({ ...ticket, sprint: null }));
    }
  }
  return { dir, state: await loadBoard(dir) };
}

export const ctx = (by, extra = {}) => ({ by, via: by === 'me' ? 'browser' : 'cli', session: null, at: '2026-12-03T11:00:00+09:00', ...extra });

// 따옴표 꼴 글자(글자 번호): 곧은 · 굽은 · 낮은 · 전각 · 꺾쇠 · 낫표 인용 부호, 억음 · 양음 부호와 그 전각 · 그리스 글자,
// 따옴표처럼 보이는 변경 글자(글자 갈래) · 프라임 · 다른 글자의 아포스트로피 · 장식 따옴표,
// 다른 글자 체계의 글자 · 붙는 글자 · 부호 가운데 화면의 글꼴에서 따옴표처럼 보이는 것
export const QUOTE_MARKS = [0x22, 0x27, 0x2018, 0x2019, 0x201a, 0x201b, 0x201c, 0x201d, 0x201e, 0x201f, 0xff02, 0xff07, 0xab, 0xbb, 0x2039, 0x203a,
  0x300c, 0x300d, 0x300e, 0x300f, 0x301d, 0x301e, 0xff62, 0x60, 0xb4, 0xff40, 0x1fef, 0x1ffd, 0x2b9, 0x2ba, 0x2bb, 0x2bc, 0x2bd, 0x2c8, 0x2ee, 0xa78c,
  0x2032, 0x2033, 0x2035, 0x55a, 0x5f3, 0x5f4, 0x1fbd, 0x1fbf, 0x1ffe, 0x275b, 0x275c, 0x275d, 0x275e,
  0x2be, 0x2bf, 0x559, 0x5d9, 0x674, 0x7f4, 0x141f, 0x1420, 0x144a, 0x16cc, 0x313, 0x315, 0x2dd, 0x3003];

// 큰따옴표로 읽힐 글자(글자 번호): 곧은 · 굽은 · 낮은 · 전각 · 꺾쇠 · 겹 프라임 꼴 큰따옴표, 따옴표 부류(Pi · Pf)의 홑 꼴이 아닌 괄호,
// 겹 프라임 · 겹 악센트 · 겹 아포스트로피 꼴의 변경 글자와 세 · 네 겹 프라임, 디토 · 게르샤임 · 겹 요드 · 니시바사 · 탁점, 장식 큰따옴표
export const DOUBLE_QUOTES = [0x22, 0x201c, 0x201d, 0x201e, 0x201f, 0xff02, 0xab, 0xbb, 0x301d, 0x301e, 0x301f, 0x2e42,
  0x2e02, 0x2e03, 0x2e04, 0x2e05, 0x2e09, 0x2e0a, 0x2e0c, 0x2e0d, 0x2e1c, 0x2e1d, 0x2e20, 0x2e21,
  0x2ba, 0x2dd, 0x2ee, 0x2f5, 0x2f6, 0x2033, 0x2034, 0x2036, 0x2037, 0x2057, 0x3003, 0x5f4, 0x5f2, 0x1cd3, 0x309b, 0xff9e,
  0x275d, 0x275e, 0x2760, 0x1f676, 0x1f677, 0x1f678];
