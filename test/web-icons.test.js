import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { decodePng } from '../src/core/png.js';

// 웹 아이콘 묶음(scripts/web-icons.js 가 마크 판으로 만듦)이 다 있고, 판과 어긋나지 않는지
const web = (path) => new URL(`../web/${path}`, import.meta.url);
const mark = (file) => readFileSync(new URL(`../docs/design/icon/mark/${file}`, import.meta.url), 'utf8');
const PAGES = ['index.html', 'detail.html', 'gantt.html', 'people.html', 'settings.html'];

// SVG 의 칠한 path 들: 속성 이름 → 값. clipPath 안의 path(칠 없음)는 뺌
const shapes = (svg) => [...svg.matchAll(/<path\b([^>]*)\/>/g)]
  .map(([, attrs]) => Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, name, value]) => [name, value])))
  .filter((path) => path.fill || path.class);
const outline = (paths) => paths.map(({ transform, d }) => ({ transform, d }));

// ICO 의 층: 머리 6바이트 다음에 층마다 16바이트(너비 · 높이 · … · 바이트 수 · 자리), 층은 PNG 그대로
function icoLayers(bytes) {
  assert.deepEqual([bytes.readUInt16LE(0), bytes.readUInt16LE(2)], [0, 1], 'ICO 머리가 아님');
  return Array.from({ length: bytes.readUInt16LE(4) }, (_, i) => {
    const at = 6 + 16 * i;
    const start = bytes.readUInt32LE(at + 12);
    return { size: bytes[at] || 256, png: decodePng(bytes.subarray(start, start + bytes.readUInt32LE(at + 8))) };
  });
}

test('네 화면과 보드 설정 쪽이 탭 아이콘 · 홈 화면 아이콘 · 설치 정보를 걸고, 건 파일이 다 있음', () => {
  for (const page of PAGES) {
    const html = readFileSync(web(page), 'utf8');
    const links = [...html.matchAll(/<link rel="(?:icon|apple-touch-icon|manifest)" href="([^"]+)"/g)].map(([, href]) => href);
    assert.deepEqual(links, ['favicon.ico', 'icons/icon.svg', 'icons/apple-touch-icon.png', 'manifest.json'], page);
    for (const href of links) assert.ok(existsSync(web(href)), `${page}: ${href} 없음`);
  }
});

test('favicon.ico 는 16px 층과 32px 층 둘', () => {
  const layers = icoLayers(readFileSync(web('favicon.ico')));
  assert.deepEqual(layers.map(({ size, png }) => [size, png.width, png.height]), [[16, 16, 16], [32, 32, 32]]);
});

// 앱 아이콘 바탕: 먹색 #1B1E23(--brand-primary 의 밝은 바탕 값)을 꽉 채우고 어두운 바탕 판을 얹음
const INK = 0xff1b1e23;
const argb = (hex) => (0xff000000 | parseInt(hex.slice(1), 16)) >>> 0;

test('앱 아이콘은 먹색 바탕을 꽉 채운 정사각에 어두운 바탕 판, 배율은 iPhone · any 0.8배와 maskable 0.6배', () => {
  const plateColors = shapes(mark('mark-dark.svg')).map(({ fill }) => argb(fill));
  const icons = [['icons/apple-touch-icon.png', 180, 0.8], ['icons/icon-192.png', 192, 0.8], ['icons/icon-512.png', 512, 0.8], ['icons/icon-mask.png', 512, 0.6]];
  for (const [file, size, scale] of icons) {
    const { width, height, pixels } = decodePng(readFileSync(web(file)));
    assert.deepEqual([width, height], [size, size], file);
    assert.equal(pixels[0], INK, `${file}: 바탕이 먹색이 아님`);
    assert.ok(pixels.every((pixel) => pixel >>> 24 === 255), `${file}: 투명한 픽셀이 있음`);
    for (const color of plateColors) assert.ok(pixels.includes(color), `${file}: 어두운 바탕 판의 색이 없음`);
    // 바탕과 다른 픽셀 가운데 가운데서 가장 먼 것: 어두운 바탕 판은 굵기를 0.25칸 줄여 64칸 판의 가운데서 31.75칸
    let far = 0;
    pixels.forEach((pixel, i) => {
      if (pixel !== INK) far = Math.max(far, Math.hypot((i % size) + 0.5 - size / 2, Math.floor(i / size) + 0.5 - size / 2));
    });
    const want = (31.75 / 64) * scale * size;
    assert.ok(Math.abs(far - want) < 1, `${file}: 가장 먼 점 ${far.toFixed(1)}px, ${scale}배면 ${want.toFixed(1)}px`);
    if (scale === 0.6) assert.ok(far <= (size * 33) / 108, `${file}: Android 안전 원(108칸 중 지름 66칸) 밖`);
  }
});

test('설치 정보는 이름 Open ticket 과 아이콘 셋(any 192 · 512, maskable 512)을 가리키고, 적힌 크기가 그림과 같음', () => {
  const manifest = JSON.parse(readFileSync(web('manifest.json'), 'utf8'));
  assert.equal(manifest.name, 'Open ticket');
  assert.deepEqual(manifest.icons.map(({ src, sizes, purpose = 'any' }) => [src, sizes, purpose]), [
    ['icons/icon-192.png', '192x192', 'any'],
    ['icons/icon-512.png', '512x512', 'any'],
    ['icons/icon-mask.png', '512x512', 'maskable'],
  ]);
  for (const { src, sizes } of manifest.icons) {
    const { width, height } = decodePng(readFileSync(web(src)));
    assert.equal(`${width}x${height}`, sizes, src);
  }
});

test('웹에 둔 마크는 마크 판과 모양 · 색이 같음(판을 다시 구웠으면 node scripts/web-icons.js)', () => {
  for (const [ours, plate] of [['icons/mark.svg', 'mark.svg'], ['icons/mark-dark.svg', 'mark-dark.svg']]) {
    assert.deepEqual(shapes(readFileSync(web(ours), 'utf8')), shapes(mark(plate)), ours);
  }
  // 탭 아이콘: 16px 판의 모양 하나에 밝은 바탕 · 어두운 바탕 색. 겹친 clipPath 는 뺌
  const icon = readFileSync(web('icons/icon.svg'), 'utf8');
  const light = shapes(mark('mark-16.svg'));
  const dark = shapes(mark('mark-16-dark.svg'));
  assert.match(icon, /viewBox="0 0 16 16"/);
  assert.doesNotMatch(icon, /clip/i);
  assert.deepEqual(outline(shapes(icon)), outline(light));
  assert.deepEqual(outline(dark), outline(light), '16px 판의 어두운 바탕 판 모양이 달라짐: 탭 아이콘에 모양 둘을 넣어야 함');
  const [, base, darkRule] = icon.match(/<style>(.*)@media \(prefers-color-scheme: ?dark\)\s*\{(.*)\}<\/style>/) ?? [];
  assert.ok(base && darkRule, '어두운 바탕 대응(prefers-color-scheme)이 없음');
  for (const { fill } of light) assert.ok(base.includes(fill), `밝은 바탕 색 ${fill} 없음`);
  for (const { fill } of dark) assert.ok(darkRule.includes(fill), `어두운 바탕 색 ${fill} 없음`);
});
