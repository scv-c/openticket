/* 안내서(site/ → scripts/build-site.js): 만들기가 돌고, 두 언어의 쪽 짝이 맞고, 쪽마다 안쪽 링크가 실제 쪽 · 닻을 가리키고,
   바깥으로 가는 요청이 없고, 용량 한도(쪽 하나의 HTML 200KB, 그림 합 1MB · 한 장 150KB, 글꼴을 뺀 전체 3MB)를 넘지 않음.
   글의 글자는 이스케이프되고 여덟 요소 밖의 꼴은 만들기를 멈춤.
   쪽의 스크립트는 site.js 하나뿐이고, 그림 조각에 스크립트 · 주소가 들면 멈추고, 남의 폴더는 지우지 않고, site/ 에 링크 파일이 없음 */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSite, captionOf, checkFigure, inline, linkOf, parse, slugOf, webpSize } from '../scripts/build-site.js';
import { GROUPS, LANGS } from '../site/pages.js';

const out = mkdtempSync(join(tmpdir(), 'site-test-'));
const built = buildSite({ out });
after(() => rmSync(out, { recursive: true, force: true }));

const PAGES = GROUPS.flatMap(group => group.pages);
const KB = 1024;

/* 폴더 아래 파일 전부(상대 경로) */
const filesOf = dir => readdirSync(dir, { recursive: true }).filter(name => statSync(join(dir, name)).isFile());
const htmlFiles = filesOf(out).filter(name => name.endsWith('.html'));
const read = name => readFileSync(join(out, name), 'utf8');
const decode = text => text.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const idsOf = html => [...html.matchAll(/\sid="([^"]*)"/g)].map(m => decode(m[1]));
const urlsOf = html => [...html.matchAll(/\s(href|src|srcset)="([^"]*)"/g)].map(m => ({ attr: m[1], url: decode(m[2]) }));

test('두 언어 모두 쪽 열하나를 만듦', () => {
  for (const lang of LANGS) {
    const pages = built.pages.filter(p => p.lang === lang).map(p => p.page).sort();
    assert.deepEqual(pages, [...PAGES].sort(), lang);
  }
  assert.ok(existsSync(join(out, 'index.html')), '영어 첫 쪽이 맨 위');
  assert.ok(existsSync(join(out, 'ko/index.html')), '한국어 첫 쪽은 ko/');
});

test('쪽마다 같은 쪽의 다른 언어로 가는 문이 있음', () => {
  for (const page of PAGES) {
    const en = read(`${page}.html`);
    const ko = read(`ko/${page}.html`);
    assert.match(en, new RegExp(`<a href="ko/${page}\\.html" lang="ko" hreflang="ko">`), `${page} en → ko`);
    assert.match(ko, new RegExp(`<a href="\\.\\./${page}\\.html" lang="en" hreflang="en">`), `${page} ko → en`);
  }
});

test('안쪽 링크는 모두 실제 파일과 닻을 가리킴(상대 경로)', () => {
  const ids = new Map(htmlFiles.map(name => [name, new Set(idsOf(read(name)))]));
  for (const name of htmlFiles) {
    const html = read(name);
    assert.equal(ids.get(name).size, idsOf(html).length, `${name}: 겹친 id`);
    for (const { url } of urlsOf(html)) {
      if (/^(https?:|mailto:)/.test(url)) continue;
      assert.ok(!url.startsWith('/'), `${name}: 맨 앞이 / 인 주소 ${url}`);
      const [path, hash] = url.split('#');
      const target = path ? join(dirname(name), path) : name;
      assert.ok(existsSync(join(out, target)), `${name}: 없는 파일 ${url}`);
      if (hash !== undefined) assert.ok(ids.get(target)?.has(decodeURIComponent(hash)), `${name}: 없는 닻 ${url}`);
    }
  }
});

test('스타일의 url() 도 같은 사이트 안의 파일', () => {
  for (const name of filesOf(out).filter(file => file.endsWith('.css'))) {
    const css = read(name);
    assert.doesNotMatch(css, /@import/, `${name}: @import`);
    for (const [, raw] of css.matchAll(/url\(([^)]*)\)/g)) {
      const url = raw.trim().replace(/^['"]|['"]$/g, '');
      assert.ok(!/^(https?:)?\/\//.test(url), `${name}: 바깥 주소 ${url}`);
      if (url.startsWith('data:')) continue;
      assert.ok(existsSync(join(out, dirname(name), url)), `${name}: 없는 파일 ${url}`);
    }
  }
});

test('바깥으로 가는 요청이 없음(글꼴 · 그림 · 스크립트 · 스타일 모두 같은 사이트 안)', () => {
  for (const name of htmlFiles) {
    const html = read(name);
    for (const { attr, url } of urlsOf(html)) {
      if (attr !== 'href') assert.ok(!/^(https?:)?\/\//.test(url), `${name}: 바깥 ${attr} ${url}`);
    }
    for (const [tag] of html.matchAll(/<link\b[^>]*>/g)) assert.doesNotMatch(tag, /href="(https?:)?\/\//, `${name}: ${tag}`);
    assert.doesNotMatch(html, /<iframe|<object|<embed/, name);
  }
});

test('용량 한도: 쪽 하나 200KB, 그림 합 1MB(한 장 150KB), 글꼴 뺀 전체 3MB', () => {
  for (const page of built.pages) assert.ok(page.bytes <= 200 * KB, `${relative(out, page.file)} ${page.bytes}B`);
  const images = filesOf(join(out, 'assets/img'));
  for (const name of images) assert.ok(statSync(join(out, 'assets/img', name)).size <= 150 * KB, name);
  assert.ok(built.sizes.images <= 1024 * KB, `그림 합 ${built.sizes.images}B`);
  assert.ok(built.sizes.total <= 3 * 1024 * KB, `글꼴 뺀 전체 ${built.sizes.total}B`);
});

test('그림 파일은 WebP 이고 밝은 · 어두운 판의 크기가 같음', () => {
  const dir = join(out, 'assets/img');
  for (const name of filesOf(dir).filter(file => !file.includes('-dark'))) {
    assert.match(name, /\.webp$/);
    const light = webpSize(readFileSync(join(dir, name)));
    const dark = webpSize(readFileSync(join(dir, name.replace('.webp', '-dark.webp'))));
    assert.deepEqual(dark, light, name);
  }
});

test('글의 글자는 이스케이프되고 정한 표시만 바뀜', () => {
  const link = href => `${href.replace('.md', '.html')}`;
  assert.equal(inline('<script>alert("x")</script> & `<b>` [쪽](faq.md) **굵게**', link),
    '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; <code>&lt;b&gt;</code> <a href="faq.html">쪽</a> <strong>굵게</strong>');
  assert.equal(inline('<http://127.0.0.1:4519>를 열어요', link), '<a href="http://127.0.0.1:4519">http://127.0.0.1:4519</a>를 열어요');
  const blocks = parse('# 제목\n\n문단 한 줄\n둘째 줄\n\n| 가 | 나 |\n|---|---|\n| `a\\|b` | c |\n\n> **알아 둘 것**\n> 상자\n\n[그림] 보드(1280px): 칸 넷\n\n1. 하나\n2. 둘\n\n```bash\n$ ls\n```');
  assert.deepEqual(blocks.map(b => b.type), ['heading', 'para', 'table', 'note', 'figure', 'list', 'code']);
  assert.deepEqual(blocks[2].rows, [['`a|b`', 'c']]);
  assert.equal(blocks[3].label, '알아 둘 것');
  assert.equal(captionOf(blocks[4].text), '보드: 칸 넷');
});

test('여덟 요소 밖의 꼴과 모르는 링크는 만들기를 멈춤', () => {
  assert.throws(() => parse('- 점 목록'), /여덟 요소 밖/);
  assert.throws(() => parse('#### 넷째 제목'), /제목은/);
  assert.throws(() => parse('```\n닫히지 않음'), /닫히지 않은/);
  assert.throws(() => parse('| 가 |\n| 나 |'), /둘째 줄/);
  const all = () => true;
  assert.throws(() => linkOf('../README.md', { lang: 'ko', has: all }), /모르는 링크/);
  assert.throws(() => linkOf('nope.md', { lang: 'ko', has: all }), /모르는 링크/);
});

test('링크: 같은 언어의 쪽, 그 언어에 없는 쪽은 다른 언어의 같은 쪽, 바깥 주소는 그대로', () => {
  const all = () => true;
  assert.equal(linkOf('faq.md', { lang: 'ko', has: all }), 'faq.html');
  assert.equal(linkOf('faq.md#서버', { lang: 'en', has: all }), 'faq.html#서버');
  assert.equal(linkOf('https://github.com/scv-c/openticket', { lang: 'en', has: all }), 'https://github.com/scv-c/openticket');
  const koOnly = (lang, page) => lang === 'ko' || page !== 'glossary';
  assert.equal(linkOf('glossary.md', { lang: 'en', has: koOnly }), 'ko/glossary.html');
  assert.equal(linkOf('glossary.md', { lang: 'ko', has: (lang, page) => lang === 'en' || page !== 'glossary' }), '../glossary.html');
});

test('닻 이름: 표시를 걷고 글자 · 숫자만', () => {
  assert.equal(slugOf('1. 코드 받기'), '1-코드-받기');
  assert.equal(slugOf('`openticket` 명령을 못 찾는대요'), 'openticket-명령을-못-찾는대요');
  assert.equal(slugOf('자주 묻는 것 · 막힐 때'), '자주-묻는-것-막힐-때');
  assert.equal(slugOf('What it does'), 'what-it-does');
});

test('쪽의 스크립트는 assets/site.js 를 부르는 것 하나뿐이고 이벤트 속성이 없음', () => {
  for (const name of htmlFiles) {
    const html = read(name);
    const scripts = html.match(/<script[^>]*>/gi) ?? [];
    assert.equal(scripts.length, 1, `${name}: ${scripts.join(' ')}`);
    assert.match(scripts[0], /^<script src="(\.\.\/)?assets\/site\.js" defer>$/, name);
    assert.doesNotMatch(html, /<[^>]*[\s/"']on[a-z]+\s*=/i, name);
  }
});

test('그림 조각에 스크립트 · 스타일 · 이벤트 속성 · 주소 속성 · url() · @import · javascript: 가 들면 파일 이름과 함께 멈춤', () => {
  const where = 'site/figures/ko/x.html';
  const fine = '<article class="card" style="--who:var(--brand-me)"><svg viewBox="0 0 14 14"><path d="M3 2h8"></path></svg>카드</article>';
  assert.equal(checkFigure(fine, where), fine);
  const bad = [
    '<script>alert(1)</script>', '<IFRAME>', '<object>', '<embed>', '<link rel="stylesheet">', '<meta http-equiv="refresh">', '<base>', '<form>',
    '<div onclick="go()">', '<svg/onload=go()>', '<b class="x"onmouseover="go()">', '<img src="a.png">', '<source srcset="a.webp">',
    '<a href="faq.html">', '<use xlink:href="#a">', '<button action="x">', '<i style="background: url(a.png)">', '<i data-x="javascript:go()">',
    '<style>@import "//e";</style>', '<i>@import "//e"</i>', '<video poster=x>', '<table background="a.png">', '<i data="a">', '<button formaction="x">', '<a ping="x">',
  ];
  for (const html of bad) assert.throws(() => checkFigure(html, where), { message: /^site\/figures\/ko\/x\.html: / }, html);
});

test('만들 폴더가 비어 있지 않은 남의 폴더면 지우지 않고 멈춤. 전에 만든 안내서는 지우고 다시 만듦', () => {
  const other = mkdtempSync(join(tmpdir(), 'site-test-other-'));
  try {
    mkdirSync(join(other, 'assets'));
    writeFileSync(join(other, 'assets/site.js'), 'keep');
    writeFileSync(join(other, 'notes.md'), 'keep');
    const before = readdirSync(other, { recursive: true }).sort();
    assert.throws(() => buildSite({ out: other }), /지우지 않음/);
    assert.throws(() => buildSite({ out: join(other, 'notes.md') }), /폴더가 아니라/);
    // 명령줄에서 --out . 은 지금 폴더(남의 폴더)라 멈추고 까닭 한 줄
    const cli = spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/build-site.js', import.meta.url)), '--out', '.'], { cwd: other, encoding: 'utf8' });
    assert.equal(cli.status, 1);
    assert.match(cli.stderr, /^[^\n]*지우지 않음[^\n]*\n$/);
    assert.deepEqual(readdirSync(other, { recursive: true }).sort(), before);
    assert.equal(readFileSync(join(other, 'notes.md'), 'utf8'), 'keep');
  } finally {
    rmSync(other, { recursive: true, force: true });
  }
  assert.equal(buildSite({ out }).pages.length, built.pages.length);
});

test('site/ 아래에 심볼릭 링크가 없음', () => {
  const site = fileURLToPath(new URL('../site', import.meta.url));
  assert.deepEqual(readdirSync(site, { recursive: true }).filter(name => lstatSync(join(site, name)).isSymbolicLink()), []);
});
