/* 안내서(site/ → scripts/build-site.js): 만들기가 돌고, 두 언어의 쪽 짝이 맞고, 쪽마다 안쪽 링크가 실제 쪽 · 닻을 가리키고,
   바깥으로 가는 요청이 없고, 용량 한도(쪽 하나의 HTML 200KB, 그림 합 1MB · 한 장 150KB, 글꼴을 뺀 전체 3MB)를 넘지 않음.
   글의 글자는 이스케이프되고 여덟 요소 밖의 꼴은 만들기를 멈춤.
   쪽의 스크립트는 site.js 하나뿐이고, 그림 조각에 스크립트 · 주소가 들면 멈추고, 남의 폴더는 지우지 않고, site/ 에 링크 파일이 없음.
   검색 · 공유: 쪽마다 canonical · hreflang · og · twitter 머리가 사이트 주소의 절대 주소로 있고, 사이트 지도가 쪽을 다 담고,
   404 쪽이 사이트 뿌리에 있고, 검색 소유 확인 파일(site/root/)이 사이트 뿌리에 바이트 그대로 있되 사이트 지도와 쪽을 훑는 시험 밖이고,
   공유 그림이 1200×630 PNG(150KB 안, 글 조각 없음)임.
   첫 쪽 제목은 무엇인지 말하고(og:title 도 같음), 그림 조각은 쪽의 구조로 읽히지 않으며(쪽마다 <main> 하나, 조각 안에 구역 · 소제목 태그 없음, 틀에 data-nosnippet),
   첫 쪽으로 가는 링크는 폴더 주소(href 에 index.html 없음)이고, 쪽의 첫 그림은 lazy 없이 부름.
   스타일: 본문 단은 단의 여백으로 가운데에 둬서 그림 · 표가 글과 같은 축이고, 닻으로 간 소제목의 자리는 한 곳에서만 정함 */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT_FILE, buildSite, captionOf, checkFigure, descriptionOf, flattenFigure, inline, linkOf, parse, pngSize, slugOf, webpSize } from '../scripts/build-site.js';
import { FIGURES, GROUPS, LANGS, SHARE_IMAGE, SITE_URL, UI } from '../site/pages.js';

const out = mkdtempSync(join(tmpdir(), 'site-test-'));
const built = buildSite({ out });
after(() => rmSync(out, { recursive: true, force: true }));

const PAGES = GROUPS.flatMap(group => group.pages);
const KB = 1024;

/* 폴더 아래 파일 전부(상대 경로). 쪽을 훑는 시험의 HTML 에서는 사이트 뿌리에 그대로 싣는 파일(site/root/, 검색 소유 확인)을 뺌: 안내서의 쪽이 아님 */
const filesOf = dir => readdirSync(dir, { recursive: true }).filter(name => statSync(join(dir, name)).isFile());
const ROOT_DIR = fileURLToPath(new URL('../site/root', import.meta.url));
const rootFiles = existsSync(ROOT_DIR) ? readdirSync(ROOT_DIR) : [];
const htmlFiles = filesOf(out).filter(name => name.endsWith('.html') && !rootFiles.includes(name));
const read = name => readFileSync(join(out, name), 'utf8');
const decode = text => text.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const idsOf = html => [...html.matchAll(/\sid="([^"]*)"/g)].map(m => decode(m[1]));
const urlsOf = html => [...html.matchAll(/\s(href|src|srcset)="([^"]*)"/g)].map(m => ({ attr: m[1], url: decode(m[2]) }));

/* 쪽의 절대 주소(맨 위 언어는 바로 아래, 나머지는 <언어>/. 첫 쪽은 폴더 주소)와 404 쪽이 쓰는 사이트 뿌리(/openticket/) */
const pageUrl = (lang, page) => `${SITE_URL}${lang === LANGS[0] ? '' : `${lang}/`}${page === 'index' ? '' : `${page}.html`}`;
const BASE = new URL(SITE_URL).pathname;

/* 머리의 <meta property|name="…" content="…"> 값(여럿이면 모두)과 <link rel="…" [hreflang="…"] href="…"> 의 주소 */
const metasOf = (html, key) => [...html.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]*)">/g)].filter(m => m[1] === key).map(m => decode(m[2]));
const linkHrefs = (html, rel, hreflang) => [...html.matchAll(/<link rel="([^"]+)"(?: hreflang="([^"]+)")? href="([^"]*)">/g)]
  .filter(m => m[1] === rel && m[2] === hreflang).map(m => decode(m[3]));

/* 바깥 주소로 가는 <link>: canonical · alternate(hreflang)는 요청을 보내지 않는 주소 표시라 사이트 주소로 시작하는 것만 둠. 그 밖의 바깥 주소는 모두 걸림 */
const outsideLink = tag => {
  const href = decode(tag.match(/\shref="([^"]*)"/)?.[1] ?? '');
  if (/\srel="(canonical|alternate)"/.test(tag) && href.startsWith(SITE_URL)) return false;
  return /^(https?:)?\/\//.test(href);
};

/* PNG 조각 이름(차례대로) */
const pngChunks = bytes => {
  const kinds = [];
  for (let pos = 8; pos + 8 <= bytes.length; pos += 12 + bytes.readUInt32BE(pos)) kinds.push(bytes.toString('latin1', pos + 4, pos + 8));
  return kinds;
};

test('두 언어 모두 쪽 열하나를 만듦', () => {
  for (const lang of LANGS) {
    const pages = built.pages.filter(p => p.lang === lang).map(p => p.page).sort();
    assert.deepEqual(pages, [...PAGES].sort(), lang);
  }
  assert.ok(existsSync(join(out, 'index.html')), '영어 첫 쪽이 맨 위');
  assert.ok(existsSync(join(out, 'ko/index.html')), '한국어 첫 쪽은 ko/');
});

test('쪽마다 같은 쪽의 다른 언어로 가는 문이 있음(첫 쪽은 폴더 주소)', () => {
  for (const page of PAGES) {
    const en = read(`${page}.html`);
    const ko = read(`ko/${page}.html`);
    const file = page === 'index' ? '' : `${page}\\.html`;
    assert.match(en, new RegExp(`<a href="ko/${file}" lang="ko" hreflang="ko">`), `${page} en → ko`);
    assert.match(ko, new RegExp(`<a href="\\.\\./${file}" lang="en" hreflang="en">`), `${page} ko → en`);
  }
});

test('안쪽 링크는 모두 실제 파일과 닻을 가리킴(상대 경로. 404 쪽만 사이트 뿌리 /openticket/ 에서 시작)', () => {
  const ids = new Map(htmlFiles.map(name => [name, new Set(idsOf(read(name)))]));
  // 폴더 주소(./ · ko/ · ../ · /openticket/)는 그 폴더의 index.html
  const folder = path => path.replace(/(^|\/)$/, '$1index.html');
  for (const name of htmlFiles) {
    const html = read(name);
    assert.equal(ids.get(name).size, idsOf(html).length, `${name}: 겹친 id`);
    for (const { url } of urlsOf(html)) {
      if (/^(https?:|mailto:)/.test(url)) continue;
      // 404 쪽은 어느 깊이의 주소에서도 뜨므로 사이트 뿌리에서 시작하는 주소만, 나머지 쪽은 상대 경로만
      const rooted = name === '404.html';
      if (rooted) assert.ok(url.startsWith(BASE), `${name}: 사이트 뿌리 밖의 주소 ${url}`);
      else assert.ok(!url.startsWith('/'), `${name}: 맨 앞이 / 인 주소 ${url}`);
      const [path, hash] = (rooted ? url.slice(BASE.length) : url).split('#');
      const target = rooted ? folder(path) : path ? join(dirname(name), folder(path)) : name;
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

/* 안내서 스타일(주석을 뺀 글)과, CSS 값 하나를 맨 바깥 빈칸으로 나눈 낱말(괄호 안의 빈칸은 그대로) */
const siteCss = () => read('assets/site.css').replace(/\/\*[\s\S]*?\*\//g, '');
const cssWords = value => {
  const words = [''];
  let depth = 0;
  for (const ch of value.trim()) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (/\s/.test(ch) && !depth) {
      if (words.at(-1)) words.push('');
      continue;
    }
    words[words.length - 1] += ch;
  }
  return words;
};

test('본문 단은 단의 좌우 안쪽 여백으로 가운데에 둠: 그림 · 표 · 명령 · 상자의 margin 이 글의 축을 밀지 못함', () => {
  const css = siteCss();
  const paddings = [...css.matchAll(/(?:^|[}\n])\s*\.doc\s*\{([^}]*)\}/g)]
    .map(m => m[1].match(/(?:^|;)\s*padding:\s*([^;]+)/)?.[1]).filter(Boolean);
  assert.equal(paddings.length, 2, '넓은 화면 · 899px 까지의 .doc 여백');
  for (const padding of paddings) assert.match(cssWords(padding)[1], /^max\(\d+px, \(100% - var\(--read\)\) \/ 2\)$/, padding);
  // 덩어리마다 가운데에 두는 규칙(.doc > * 의 margin-inline: auto)은 뒤에 오는 .fig · .table 의 margin 에 져서 글 단 바로 아래의 그림 · 표만 왼쪽으로 치우침
  assert.doesNotMatch(css, /\.doc\s*>\s*\*/);
});

test('닻으로 간 소제목은 맨 위 막대 아래 16px: 자리는 html 의 scroll-padding-top 한 곳에서만 정함(소제목의 scroll-margin 과 더해지지 않게)', () => {
  const css = siteCss();
  assert.deepEqual([...css.matchAll(/([^{}]+)\{[^}]*scroll-padding-top:\s*([^;}]+)/g)].map(m => [m[1].trim(), m[2].trim()]),
    [['html', 'calc(var(--top-h) + 16px)']]);
  assert.doesNotMatch(css, /scroll-margin/);
});

test('바깥으로 가는 요청이 없음(글꼴 · 그림 · 스크립트 · 스타일 모두 같은 사이트 안)', () => {
  for (const name of htmlFiles) {
    const html = read(name);
    for (const { attr, url } of urlsOf(html)) {
      if (attr !== 'href') assert.ok(!/^(https?:)?\/\//.test(url), `${name}: 바깥 ${attr} ${url}`);
    }
    for (const [tag] of html.matchAll(/<link\b[^>]*>/g)) assert.ok(!outsideLink(tag), `${name}: ${tag}`);
    assert.doesNotMatch(html, /<iframe|<object|<embed/, name);
  }
  // 사이트 주소의 canonical · alternate 만 비켜 감: 다른 바깥 주소와 다른 rel 은 여전히 걸림
  assert.equal(outsideLink(`<link rel="canonical" href="${SITE_URL}faq.html">`), false);
  assert.equal(outsideLink(`<link rel="alternate" hreflang="ko" href="${SITE_URL}ko/">`), false);
  assert.equal(outsideLink('<link rel="canonical" href="https://example.com/faq.html">'), true);
  assert.equal(outsideLink('<link rel="alternate" hreflang="ko" href="//example.com/ko/">'), true);
  assert.equal(outsideLink(`<link rel="alternate" hreflang="ko" href="${SITE_URL.slice(0, -1)}.example.com/">`), true);
  assert.equal(outsideLink(`<link rel="stylesheet" href="${SITE_URL}assets/site.css">`), true);
  assert.equal(outsideLink('<link rel="preconnect" href="https://fonts.example.com">'), true);
});

test('용량 한도: 쪽 하나 200KB, 그림 합 1MB(한 장 150KB), 글꼴 뺀 전체 3MB', () => {
  for (const page of built.pages) assert.ok(page.bytes <= 200 * KB, `${relative(out, page.file)} ${page.bytes}B`);
  const images = filesOf(join(out, 'assets/img'));
  for (const name of images) assert.ok(statSync(join(out, 'assets/img', name)).size <= 150 * KB, name);
  assert.ok(built.sizes.images <= 1024 * KB, `그림 합 ${built.sizes.images}B`);
  assert.ok(built.sizes.total <= 3 * 1024 * KB, `글꼴 뺀 전체 ${built.sizes.total}B`);
});

test('그림 파일은 WebP 이고 밝은 · 어두운 판의 크기가 같음(공유 그림 PNG 하나만 빼고)', () => {
  const dir = join(out, 'assets/img');
  for (const name of filesOf(dir).filter(file => !file.includes('-dark') && join('assets/img', file) !== SHARE_IMAGE)) {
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

test('쪽의 스크립트는 assets/site.js 를 부르는 것 하나뿐(404 쪽은 없음)이고 이벤트 속성이 없음', () => {
  for (const name of htmlFiles) {
    const html = read(name);
    const scripts = html.match(/<script[^>]*>/gi) ?? [];
    assert.equal(scripts.length, name === '404.html' ? 0 : 1, `${name}: ${scripts.join(' ')}`);
    if (scripts.length) assert.match(scripts[0], /^<script src="(\.\.\/)?assets\/site\.js" defer>$/, name);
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

test('쪽마다 머리에 canonical · hreflang(x-default 포함) · og · twitter 가 있고 주소는 사이트 주소로 시작하는 절대 주소', () => {
  for (const lang of LANGS) {
    for (const page of PAGES) {
      const name = `${lang === LANGS[0] ? '' : `${lang}/`}${page}.html`;
      const html = read(name);
      const one = key => {
        const values = metasOf(html, key);
        assert.equal(values.length, 1, `${name}: ${key} ${values.length}개`);
        return values[0];
      };
      const url = pageUrl(lang, page);
      assert.deepEqual(linkHrefs(html, 'canonical'), [url], `${name}: canonical`);
      for (const other of LANGS) assert.deepEqual(linkHrefs(html, 'alternate', other), [pageUrl(other, page)], `${name}: hreflang ${other}`);
      assert.deepEqual(linkHrefs(html, 'alternate', 'x-default'), [pageUrl(LANGS[0], page)], `${name}: x-default`);
      assert.equal(one('og:type'), page === 'index' ? 'website' : 'article', name);
      assert.ok(one('og:site_name') && one('og:title'), name);
      assert.equal(one('og:description'), one('description'), name);
      assert.equal(one('og:url'), url, name);
      assert.equal(one('og:locale'), UI[lang].locale, name);
      assert.deepEqual(metasOf(html, 'og:locale:alternate'), LANGS.filter(other => other !== lang).map(other => UI[other].locale), name);
      assert.equal(one('og:image'), `${SITE_URL}${SHARE_IMAGE}`, name);
      assert.deepEqual([one('og:image:width'), one('og:image:height')], ['1200', '630'], name);
      assert.equal(one('og:image:alt'), UI[lang].shareAlt, name);
      assert.equal(one('twitter:card'), 'summary_large_image', name);
      for (const [, raw] of html.slice(0, html.indexOf('</head>')).matchAll(/(?:href|content)="(https?:[^"]*)"/g)) assert.ok(decode(raw).startsWith(SITE_URL), `${name}: ${raw}`);
    }
  }
});

test('쪽 설명은 160자 안, 넘으면 그 안의 마지막 낱말 끝에서 자르고 …', () => {
  assert.equal(descriptionOf('짧은 글'), '짧은 글');
  assert.equal(descriptionOf('**굵게**와 `코드`\n다음   줄'), '굵게와 코드 다음 줄');
  assert.equal(descriptionOf('one two three four', 12), 'one two…');
  assert.equal(descriptionOf('하나, 둘, 셋, 넷', 9), '하나, 둘…');
  assert.equal(descriptionOf('x'.repeat(200)).length, 160);
  for (const name of htmlFiles.filter(file => file !== '404.html')) {
    const [description] = metasOf(read(name), 'description');
    assert.ok(description.length <= 160, `${name}: ${description.length}자`);
  }
});

test('사이트 지도: 두 언어의 쪽을 모두(22개) 절대 주소로 담고, 쪽마다 언어마다의 같은 쪽 짝, 날짜와 404 는 없음', () => {
  const xml = read('sitemap.xml');
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9" xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml">/);
  const pageOf = new Map(LANGS.flatMap(lang => PAGES.map(page => [pageUrl(lang, page), page])));
  const urls = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(m => m[1]);
  const locs = urls.map(body => body.match(/<loc>([^<]*)<\/loc>/)[1]);
  assert.equal(locs.length, LANGS.length * PAGES.length);
  assert.deepEqual([...locs].sort(), [...pageOf.keys()].sort());
  urls.forEach((body, k) => {
    const pairs = Object.fromEntries([...body.matchAll(/<xhtml:link rel="alternate" hreflang="([^"]+)" href="([^"]*)"\/>/g)].map(m => [m[1], m[2]]));
    const page = pageOf.get(locs[k]);
    for (const lang of LANGS) assert.equal(pairs[lang], pageUrl(lang, page), `${locs[k]}: ${lang}`);
  });
  assert.doesNotMatch(xml, /lastmod|404/);
});

test('404 쪽: 사이트 뿌리에 있고 검색에서 빠지며(noindex), 두 언어의 첫 쪽으로 가는 문이 있음', () => {
  const html = read('404.html');
  assert.match(html, /<meta name="robots" content="noindex">/);
  for (const lang of LANGS) {
    assert.match(html, new RegExp(`<a href="${BASE}${lang === LANGS[0] ? '' : `${lang}/`}"`), lang);
    assert.ok(html.includes(UI[lang].notFound.replace(/'/g, '&#39;')), lang);
  }
  assert.ok(!built.pages.some(page => page.file.endsWith('404.html')), '404 는 쪽 목록 밖');
});

test('검색 소유 확인 파일(site/root/): 사이트 뿌리에 바이트 그대로 있고 사이트 지도에 없음. 싣는 이름은 google<영문자 · 숫자>.html 꼴만', () => {
  assert.ok(rootFiles.includes('google28d22471730af76b.html'), 'Search Console 확인 파일');
  const xml = read('sitemap.xml');
  for (const name of rootFiles) {
    // 받은 한 줄 그대로(끝 줄바꿈 없음)이고, 만든 결과에도 바이트까지 같게
    const bytes = readFileSync(join(ROOT_DIR, name));
    assert.equal(bytes.toString('utf8'), `google-site-verification: ${name}`, name);
    assert.deepEqual(readFileSync(join(out, name)), bytes, `${name}: 바이트 그대로`);
    assert.ok(!xml.includes(name), `${name}: 사이트 지도`);
  }
  for (const name of ['index.html', 'CNAME', 'google.html', 'google-1.html', 'google1.htm', 'google1.html.bak']) assert.doesNotMatch(name, ROOT_FILE, name);
});

test('공유 그림: 1200×630 PNG, 150KB 안, 이미지 조각뿐(글 · 시각 · EXIF 조각 없음)', () => {
  const bytes = readFileSync(join(out, SHARE_IMAGE));
  assert.deepEqual(pngSize(bytes), { width: 1200, height: 630 });
  assert.ok(bytes.length <= 150 * KB, `${bytes.length}B`);
  const IMAGE_ONLY = ['IHDR', 'PLTE', 'IDAT', 'IEND', 'sRGB', 'gAMA', 'cHRM', 'pHYs'];
  assert.deepEqual(pngChunks(bytes).filter(kind => !IMAGE_ONLY.includes(kind)), []);
  assert.throws(() => pngSize(readFileSync(join(out, 'assets/img/board-en.webp'))), /PNG 가 아님/);
});

/* 쪽의 <title> 글 */
const titleOf = html => decode(html.match(/<title>([^<]*)<\/title>/)[1]);

test('첫 쪽 제목은 무엇인지 말하고 og:title 도 같음. 다른 쪽은 "쪽 제목 · 사이트 이름" 그대로', () => {
  for (const lang of LANGS) {
    const dir = lang === LANGS[0] ? '' : `${lang}/`;
    const home = read(`${dir}index.html`);
    assert.match(UI[lang].homeTitle, /^Open ticket: .*Claude Code/, lang);
    assert.equal(titleOf(home), UI[lang].homeTitle, lang);
    assert.deepEqual(metasOf(home, 'og:title'), [UI[lang].homeTitle], lang);
    const [site] = metasOf(home, 'og:site_name');
    assert.notEqual(site, UI[lang].homeTitle, `${lang}: 사이트 이름은 첫 쪽 제목과 따로`);
    for (const page of PAGES.filter(p => p !== 'index')) {
      const html = read(`${dir}${page}.html`);
      assert.equal(titleOf(html), `${metasOf(html, 'og:title')[0]} · ${site}`, `${dir}${page}`);
    }
  }
});

test('그림 조각의 구역 · 소제목 태그는 div 로 바뀌고 class · 속성 · 글과 다른 태그는 그대로', () => {
  assert.equal(
    flattenFigure('<main class="board" data-columns="[]"><section class="column"><h2 class="column-head">To do <span class="count">2</span></h2><article class="card is-mine" style="--who:var(--x)"><h3 class="card-title">로그인</h3><p class="card-sum">글</p></article></section></main>'),
    '<div class="board" data-columns="[]"><div class="column"><div class="column-head">To do <span class="count">2</span></div><div class="card is-mine" style="--who:var(--x)"><div class="card-title">로그인</div><p class="card-sum">글</p></div></div></div>');
  assert.equal(flattenFigure('<header class="d-worker-head"><nav><aside><footer><H4>x</H4><h1>y</h1></footer></aside></nav></header>'),
    '<div class="d-worker-head"><div><div><div><div>x</div><div>y</div></div></div></div></div>');
  const keep = '<div class="d-box"><p>글</p><button type="button">단추</button><label><input type="radio" checked></label><dl class="d-rows"><div><dt>가</dt><dd>나</dd></div></dl><hr><b>굵게</b><i></i><svg viewBox="0 0 1 1"><path d="M0 0"></path></svg></div>';
  assert.equal(flattenFigure(keep), keep);
});

test('그림 조각은 쪽의 구조로 읽히지 않음: 쪽마다 <main> 하나, 조각 안에 구역 · 소제목 태그 없음, 조각의 틀은 data-nosnippet(화면 읽기 · 누르기에서 빠지는 것은 그대로)', () => {
  for (const name of htmlFiles) {
    const html = read(name);
    assert.equal(html.match(/<main\b/g)?.length, 1, `${name}: <main> 수`);
    const page = name.split('/').pop().replace(/\.html$/, '');
    const frames = [...html.matchAll(/<div class="ui-shot"([^>]*)>([\s\S]*?)<\/div><figcaption>/g)];
    assert.equal(frames.length, (FIGURES[page] ?? []).filter(figure => figure.html).length, `${name}: 조각 수`);
    for (const [, attrs, body] of frames) {
      assert.equal(attrs, ' inert aria-hidden="true" data-nosnippet', name);
      assert.doesNotMatch(body, /<\/?(main|article|section|aside|nav|header|footer|h[1-6])\b/i, name);
    }
  }
});

test('첫 쪽으로 가는 안쪽 링크는 canonical 과 같은 폴더 주소(./ · ko/ · ../): href 에 index.html 이 없음', () => {
  for (const name of htmlFiles) {
    for (const { attr, url } of urlsOf(read(name))) if (attr === 'href') assert.doesNotMatch(url, /(^|\/)index\.html/, `${name}: ${url}`);
  }
  const all = () => true;
  assert.equal(linkOf('index.md', { lang: 'en', has: all }), './');
  assert.equal(linkOf('index.md#start', { lang: 'ko', has: all }), './#start');
  assert.equal(linkOf('index.md', { lang: 'en', has: (lang, page) => lang === 'ko' || page !== 'index' }), 'ko/');
  assert.equal(linkOf('index.md', { lang: 'ko', has: (lang, page) => lang === 'en' || page !== 'index' }), '../');
  assert.match(read('ko/faq.html'), /<a class="brand" href="\.\/">/);
});

test('쪽의 첫 그림은 바로 부르고(lazy 없음) 둘째부터는 lazy', () => {
  const imgFirst = Object.keys(FIGURES).filter(page => FIGURES[page][0]?.img);
  assert.ok(imgFirst.length, '첫 그림이 찍은 그림인 쪽이 있음');
  for (const page of imgFirst) assert.match(read(`${page}.html`).match(/<figure\b[\s\S]*?<\/figure>/)[0], /<img\b/, page);
  for (const name of htmlFiles) {
    (read(name).match(/<figure\b[\s\S]*?<\/figure>/g) ?? []).forEach((figure, k) => {
      for (const [img] of figure.matchAll(/<img\b[^>]*>/g)) {
        if (k === 0) assert.doesNotMatch(img, /\sloading=/, `${name}: 그림 1`);
        else assert.match(img, /\sloading="lazy"/, `${name}: 그림 ${k + 1}`);
      }
    });
  }
});
