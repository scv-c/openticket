/* 웹 아이콘 묶음 만들기: 마크 판(docs/design/icon/mark/, FigCraft 에서 구운 SVG)으로
   web/ 의 탭 아이콘 · 홈 화면 아이콘 · 맨 위 막대의 마크를 만듦. 모양과 색은 판 그대로 씀.
   - 판의 겹친 clipPath 는 판 전체를 덮어 아무것도 자르지 않아서 뺌. 뺀 판이 원래 판과 픽셀까지 같은지 여러 크기로 견줌
   - PNG 는 판을 구운 같은 엔진(figcraft-cli)으로 구움. SVG 의 width · height 가 PNG 의 크기
   - 16~23px 칸은 16px 판, 24px 칸부터 기본 판(작은 칸에서는 따로 그린 16px 판이 또렷함): 탭 SVG 와 ico 16px 층은 16px 판, ico 32px 층부터 기본 판
   - 앱 아이콘 넷: 먹색(--brand-primary 의 밝은 바탕 값)을 꽉 채우고 어두운 바탕 판을 줄여 가운데. 배율은 원으로 자르지 않는
     iPhone 홈 화면 · manifest 의 any 아이콘 0.8배, 원으로 잘릴 수 있는 maskable 0.6배(가로로 긴 마크가 안전 원 안에 들게)
   실행: node scripts/web-icons.js (1초 남짓, figcraft-cli 0.18 이 있어야 함). 설치 정보 web/manifest.json 은 손으로 씀 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng } from '../src/core/png.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PLATES = join(ROOT, 'docs/design/icon/mark');
const WEB = join(ROOT, 'web');
const SCALE = { app: 0.8, mask: 0.6 };
const started = performance.now();
const work = mkdtempSync(join(tmpdir(), 'web-icons-'));

/**
 * 판 하나 읽기.
 * @param {string} file 마크 폴더의 SVG 파일 이름
 * @returns {{file: string, svg: string, cells: number, paths: object[]}} cells 는 칸 수(viewBox 한 변),
 *   paths 는 칠한 path 둘(판에 적힌 차례대로 왼쪽 사람 괄호, 오른쪽 AI 괄호)의 속성. 정사각 판에 괄호 둘이 아니면 던짐
 */
function readPlate(file) {
  const svg = readFileSync(join(PLATES, file), 'utf8');
  const [, cells] = svg.match(/viewBox="0 0 (\d+) \1"/) ?? [];
  const paths = [...svg.matchAll(/<path\b([^>]*)\/>/g)]
    .map(([, attrs]) => Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, name, value]) => [name, value])))
    .filter((path) => path.fill);
  if (!cells || paths.length !== 2) throw new Error(`${file}: 정사각 판에 괄호 둘이 아님`);
  return { file, svg, cells: Number(cells), paths };
}

// SVG 조각: path 의 모양 속성(칠 빼고), 칠한 괄호 둘, 판 한 장
const outline = ({ transform, d, 'fill-rule': rule }) => `transform="${transform}" d="${d}"${rule ? ` fill-rule="${rule}"` : ''}`;
const painted = (plate) => plate.paths.map((path) => `<path ${outline(path)} fill="${path.fill}"/>`).join('');
const svgOf = (cells, px, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${cells} ${cells}">${body}</svg>\n`;
const clean = (plate, px = plate.cells) => svgOf(plate.cells, px, painted(plate));
const sized = (svg, px) => svg.replace(/width="[\d.]+" height="[\d.]+"/, `width="${px}" height="${px}"`);

let bakes = 0;
/**
 * figcraft-cli 로 PNG 굽기(작업 폴더에 차례 번호로 적고 구움).
 * @param {string} svg SVG 글. 그 width · height 가 PNG 의 픽셀 크기
 * @returns {Buffer} PNG 바이트
 */
function bake(svg) {
  const name = join(work, String(bakes++));
  writeFileSync(`${name}.svg`, svg);
  execFileSync('figcraft-cli', ['export', `${name}.svg`, '--out', `${name}.png`], { stdio: 'pipe' });
  return readFileSync(`${name}.png`);
}

/**
 * ICO 파일 만들기: 머리 6바이트 + 층마다 16바이트 + PNG 바이트(요즘 브라우저와 Windows Vista 부터 PNG 층을 그대로 읽음).
 * @param {{px: number, png: Buffer}[]} layers 층마다 한 변의 픽셀(1~255: 머리의 한 바이트에 들어감)과 그 크기의 PNG
 * @returns {Buffer}
 */
function ico(layers) {
  const head = Buffer.alloc(6 + 16 * layers.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(layers.length, 4);
  let offset = head.length;
  layers.forEach(({ px, png }, i) => {
    const at = 6 + 16 * i;
    head[at] = px;
    head[at + 1] = px;
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(png.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([head, ...layers.map(({ png }) => png)]);
}

try {
  const base = readPlate('mark.svg');
  const baseDark = readPlate('mark-dark.svg');
  const small = readPlate('mark-16.svg');
  const smallDark = readPlate('mark-16-dark.svg');

  // 다듬기 확인: clipPath 를 뺀 판이 원래 판과 픽셀까지 같은지(16 · 32 · 64 · 512px)
  for (const plate of [base, baseDark, small, smallDark]) {
    for (const px of [16, 32, 64, 512]) {
      const before = decodePng(bake(sized(plate.svg, px))).pixels;
      const after = decodePng(bake(clean(plate, px))).pixels;
      if (before.length !== after.length || before.some((pixel, i) => pixel !== after[i])) {
        throw new Error(`${plate.file}: clipPath 를 빼니 ${px}px 그림이 달라짐`);
      }
    }
  }

  // 탭 아이콘 SVG: 16px 판 모양 하나에 색만 바탕을 따름(16px 판은 밝은 · 어두운 바탕 판의 모양이 같음)
  if (small.paths.some((path, i) => outline(path) !== outline(smallDark.paths[i]))) {
    throw new Error('16px 판의 어두운 바탕 판 모양이 달라짐: 탭 아이콘에 모양 둘을 넣어야 함');
  }
  const [me, ai] = small.paths;
  const [meDark, aiDark] = smallDark.paths;
  const tabIcon = svgOf(small.cells, small.cells,
    `<style>.me{fill:${me.fill}}.ai{fill:${ai.fill}}@media (prefers-color-scheme:dark){.me{fill:${meDark.fill}}.ai{fill:${aiDark.fill}}}</style>`
    + `<path class="me" ${outline(me)}/><path class="ai" ${outline(ai)}/>`);

  // 앱 아이콘: 먹색 바탕을 꽉 채우고 어두운 바탕 판을 배율만큼 줄여 가운데. 먹색은 style.css 첫 :root(밝은 바탕)의 --brand-primary
  const ink = readFileSync(join(WEB, 'style.css'), 'utf8').match(/--brand-primary:\s*(#[0-9A-Fa-f]{6})/)[1];
  const appIcon = (px, scale) => {
    const inset = (baseDark.cells * (1 - scale)) / 2;
    return bake(svgOf(baseDark.cells, px,
      `<rect width="${baseDark.cells}" height="${baseDark.cells}" fill="${ink}"/><g transform="translate(${inset} ${inset}) scale(${scale})">${painted(baseDark)}</g>`));
  };

  const files = {
    'favicon.ico': ico([{ px: 16, png: bake(clean(small)) }, { px: 32, png: bake(clean(base, 32)) }]),
    'icons/icon.svg': tabIcon,
    'icons/mark.svg': clean(base),
    'icons/mark-dark.svg': clean(baseDark),
    'icons/apple-touch-icon.png': appIcon(180, SCALE.app),
    'icons/icon-192.png': appIcon(192, SCALE.app),
    'icons/icon-512.png': appIcon(512, SCALE.app),
    'icons/icon-mask.png': appIcon(512, SCALE.mask),
  };
  mkdirSync(join(WEB, 'icons'), { recursive: true });
  for (const [path, data] of Object.entries(files)) {
    writeFileSync(join(WEB, path), data);
    console.log(`web/${path}  ${Buffer.byteLength(data)}B`);
  }
  console.log(`판 4장 다듬기 확인(픽셀 같음), 파일 ${Object.keys(files).length}개, ${((performance.now() - started) / 1000).toFixed(1)}초`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
