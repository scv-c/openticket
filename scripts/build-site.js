/* 안내서 만들기: site/<언어>/<쪽>.md 와 틀로 정적 쪽을 만들어 _site/ 에 씀. 의존성 없이 Node 만.
   - 글의 요소는 여덟: 제목(#) · 소제목(## · ###) · 문단 · 차례 있는 단계(1.) · 표 · 명령 블록(```) · '알아 둘 것' 상자(> **…**) · 그림 자리([그림] · [Image]).
     글자는 모두 이스케이프하고 이 요소와 줄 안의 표시 넷(`코드`, [글](쪽.md), **굵게**, <http…>)만 바꿈. 그 밖의 꼴(점 목록, ####)은 멈춤
   - 주소: 영어가 맨 위(index.html, <쪽>.html), 한국어는 ko/. 링크는 모두 상대 경로라 저장소 이름 아래(…/openticket/)에서도 열림.
     첫 쪽으로 가는 링크는 canonical 과 같은 폴더 주소(./ · ko/ · ../)라 파일로 바로 열면(file://) 폴더가 열림.
     한 언어에 아직 없는 쪽은 그 언어의 차례에서 빠지고, 그 쪽으로 가는 링크는 다른 언어의 같은 쪽으로 감
   - 검색 · 공유: 쪽마다 머리에 canonical, 언어마다의 같은 쪽(hreflang, x-default 는 맨 위 언어), og · twitter 태그. 이 절대 주소는 사이트 주소(SITE_URL)에서.
     사이트 뿌리에 sitemap.xml(쪽마다 언어의 짝, 날짜 없음)과 404.html(사이트 뿌리 /openticket/ 에서 시작하는 주소, noindex).
     검색 소유 확인 파일(site/root/ 의 google<영문자 · 숫자>.html)은 틀 없이 바이트 그대로 사이트 뿌리에 둠(쪽 · 사이트 지도 밖). 그 폴더에 다른 것이 있으면 멈춤
   - 틀: 첫 쪽은 편집 구도(큰 제목 · 넓고 좁은 단 · 제품 화면 한 장 · 쪽 목록), 나머지는 차례(묶음마다 접고 펼침) · 본문 · 이 쪽에서.
     번호 붙은 소제목(## 1. …)은 번호 붙은 세로 줄의 단계로, 그 단계의 그림은 옆 단에 붙어 따라옴
   - 글꼴 · 제품 화면 스타일(web/style.css) · 마크는 web/ 에서 가져다 씀(저장소에 두 벌 두지 않음). 바깥으로 가는 요청 없음
   - 그림 조각(site/figures)은 스크립트 · 스타일 · 다른 문서를 부르는 태그, 이벤트 속성, 주소를 받는 속성, url(), @import, javascript: 가 들면 멈춤.
     넣을 때 구역 · 소제목 태그(main · article · section · header · h1~h6 등)만 div 로 바꾸고(class 는 그대로라 모양은 같음), 틀에 data-nosnippet 을 붙임:
     쪽의 구조 · 검색 결과의 설명으로 읽히지 않게
   - 쪽을 다 그린 뒤 out 을 비우고 씀. out 이 없거나 빈 폴더거나 전에 만든 안내서(index.html 과 assets/site.js)일 때만 비우고, 아니면 멈춤
   실행: node scripts/build-site.js [--out <폴더>] (기본 _site/, 1초 안팎) */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COPYRIGHT, FIGURES, GROUPS, LANGS, REPO, SHARE_IMAGE, SITE_URL, UI } from '../site/pages.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SITE = join(ROOT, 'site');
const PAGES = GROUPS.flatMap(group => group.pages);
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** 글자를 HTML 에 그대로 보이게 바꿈 */
export const escapeHtml = text => String(text).replace(/[&<>"']/g, ch => ESC[ch]);

/* 줄 안의 표시를 걷어 낸 글(닻 이름 · 설명 · 차례에 씀) */
export const plainText = text => text
  .replace(/\[((?:`[^`]*`|[^\]`])+)\]\([^)\s]+\)/g, '$1')
  .replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, '$2')
  .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '$1');

/** 소제목의 닻 이름: 표시를 걷고 소문자, 글자 · 숫자 · 빈칸 · - 만 남겨 빈칸을 - 로 */
export const slugOf = text => plainText(text).toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '-');

/**
 * 쪽 설명(description · og:description): 표시를 걷고 빈칸을 하나로. max 자를 넘으면 그 안의 마지막 낱말 끝에서 자르고 … 를 붙임(… 까지 max 자 안)
 * @param {string} text 글(쪽의 첫 문단)
 * @param {number} [max]
 */
export function descriptionOf(text, max = 160) {
  const flat = plainText(text).replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const cut = flat.lastIndexOf(' ', max - 1);
  return `${flat.slice(0, cut > 0 ? cut : max - 1).replace(/[\s,;:·]+$/, '')}…`;
}

/* ── 글 읽기: 마크다운 → 덩어리 목록 ─────────────────────────────── */

const FIGURE_LINE = /^\[(그림|Image)\] (.+)$/;
const ITEM_LINE = /^(\d+)\. (.+)$/;
const startsBlock = line => /^(```|#|>|\|)/.test(line) || FIGURE_LINE.test(line) || ITEM_LINE.test(line);

/* 표의 한 줄을 칸으로: 바깥 | 를 떼고, `코드` 안과 \| 의 | 는 나누지 않음 */
function cellsOf(line) {
  const cells = [];
  let cell = '';
  let inCode = false;
  const body = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === '\\' && body[i + 1] === '|') { cell += '|'; i++; continue; }
    if (ch === '`') inCode = !inCode;
    if (ch === '|' && !inCode) { cells.push(cell.trim()); cell = ''; continue; }
    cell += ch;
  }
  cells.push(cell.trim());
  return cells;
}

/**
 * 마크다운 한 쪽을 덩어리로 나눔. 여덟 요소 밖의 꼴을 만나면 던짐(글이 정한 꼴을 벗어난 것을 만들기에서 잡음)
 * @param {string} md 글
 * @param {string} where 오류 글에 붙일 자리(파일 이름)
 * @returns {object[]} {type: 'heading'|'para'|'list'|'table'|'code'|'note'|'figure', …}
 */
export function parse(md, where = '') {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  const fail = (i, why) => { throw new Error(`${where}:${i + 1}: ${why}`); };
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    let m;
    if (!line.trim()) { i++; continue; }
    if ((m = line.match(/^```(.*)$/))) {
      const start = i++;
      const body = [];
      while (i < lines.length && !/^```\s*$/.test(lines[i])) body.push(lines[i++]);
      if (i === lines.length) fail(start, '닫히지 않은 명령 블록');
      i++;
      blocks.push({ type: 'code', lang: m[1].trim(), text: body.join('\n') });
    } else if ((m = line.match(/^(#{1,3}) (\S.*)$/))) {
      blocks.push({ type: 'heading', level: m[1].length, text: m[2].trim() });
      i++;
    } else if (line.startsWith('#')) {
      fail(i, `제목은 #, ##, ### 셋뿐: ${line}`);
    } else if ((m = line.match(FIGURE_LINE))) {
      blocks.push({ type: 'figure', text: m[2].trim() });
      i++;
    } else if (line.startsWith('>')) {
      const body = [];
      while (i < lines.length && lines[i].startsWith('>')) body.push(lines[i++].replace(/^> ?/, ''));
      const label = body[0].match(/^\*\*(.+)\*\*$/);
      if (label) body.shift();
      const paras = body.join('\n').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
      blocks.push({ type: 'note', label: label ? label[1] : '', paras });
    } else if (line.startsWith('|')) {
      const start = i;
      const rows = [];
      while (i < lines.length && lines[i].startsWith('|')) rows.push(cellsOf(lines[i++]));
      if (rows.length < 2 || !rows[1].every(cell => /^:?-+:?$/.test(cell))) fail(start, '표의 둘째 줄은 |---| 이어야 함');
      const head = rows[0];
      const body = rows.slice(2);
      if (body.some(row => row.length !== head.length)) fail(start, '표의 칸 수가 머리와 다름');
      blocks.push({ type: 'table', head, rows: body });
    } else if (ITEM_LINE.test(line)) {
      const items = [];
      const start = Number(line.match(ITEM_LINE)[1]);
      while (i < lines.length && ITEM_LINE.test(lines[i])) items.push(lines[i++].match(ITEM_LINE)[2]);
      blocks.push({ type: 'list', start, items });
    } else if (/^\s*([-*+]|\d+[.)])\s/.test(line) || /^\s{2,}\S/.test(line)) {
      fail(i, `여덟 요소 밖의 꼴(점 목록 · 들여 쓴 줄): ${line}`);
    } else {
      const body = [];
      while (i < lines.length && lines[i].trim() && !(body.length && startsBlock(lines[i]))) body.push(lines[i++].trim());
      blocks.push({ type: 'para', text: body.join('\n') });
    }
  }
  return blocks;
}

/* ── 줄 안의 표시 ─────────────────────────────── */

/**
 * 줄 안의 글을 HTML 로: `코드`, [글](링크), **굵게**, <http…> 만 표시로 바꾸고 나머지는 이스케이프
 * @param {string} text
 * @param {(href: string) => string} link 글에 적힌 링크를 쪽의 주소로 바꿈(모르는 링크는 던짐)
 */
export function inline(text, link) {
  let html = '';
  let i = 0;
  while (i < text.length) {
    const rest = text.slice(i);
    let m;
    if ((m = rest.match(/^(`+)([\s\S]*?[^`])\1(?!`)/))) {
      html += `<code>${escapeHtml(m[2])}</code>`;
    } else if ((m = rest.match(/^\[((?:`[^`]*`|[^\]`])+)\]\(([^)\s]+)\)/))) {
      html += `<a href="${escapeHtml(link(m[2]))}">${inline(m[1], link)}</a>`;
    } else if ((m = rest.match(/^\*\*(?=\S)([\s\S]*?\S)\*\*/))) {
      html += `<strong>${inline(m[1], link)}</strong>`;
    } else if ((m = rest.match(/^<(https?:\/\/[^\s<>]+)>/))) {
      html += `<a href="${escapeHtml(m[1])}">${escapeHtml(m[1])}</a>`;
    } else {
      html += escapeHtml(text[i]);
      i++;
      continue;
    }
    i += m[0].length;
  }
  return html;
}

/* ── 주소 ─────────────────────────────── */

/* 쪽 파일 이름과, 주소에서 쪽의 자리(첫 쪽은 폴더 주소라 빈 글). 맨 위 언어는 바로 아래, 나머지는 <언어>/ 아래 */
const fileOf = page => `${page}.html`;
const pathOf = page => (page === 'index' ? '' : fileOf(page));
const dirOf = lang => (lang === LANGS[0] ? '' : `${lang}/`);
const rootOf = lang => (lang === LANGS[0] ? '' : '../');

/* 같은 언어의 쪽으로 가는 상대 주소(첫 쪽은 ./)와, 한 언어의 쪽에서 다른 쪽(언어 · 쪽)으로 가는 상대 주소(다른 언어의 첫 쪽은 ko/ · ../) */
const hrefOf = page => pathOf(page) || './';
const hrefTo = (from, to, page) => (from === to ? hrefOf(page) : `${rootOf(from)}${dirOf(to)}${pathOf(page)}`);

/* 절대 주소(canonical · og:url · hreflang · 사이트 지도): 사이트 주소 + 언어 폴더 + 쪽 파일. 첫 쪽은 폴더 주소(…/openticket/, …/openticket/ko/) */
const urlOf = (lang, page) => `${SITE_URL}${dirOf(lang)}${pathOf(page)}`;

/* 같은 쪽의 언어마다의 절대 주소와 x-default(맨 위 언어의 쪽). 머리의 hreflang 과 사이트 지도가 같이 씀 */
function alternatesOf(page, has) {
  const list = LANGS.filter(lang => has(lang, page)).map(lang => ({ hreflang: lang, href: urlOf(lang, page) }));
  if (has(LANGS[0], page)) list.push({ hreflang: 'x-default', href: urlOf(LANGS[0], page) });
  return list;
}

/**
 * 글에 적힌 링크를 쪽의 주소로: 같은 언어의 쪽(그 언어에 없으면 다른 언어의 같은 쪽), 바깥 주소(http · https)는 그대로. 그 밖은 던짐
 * @param {string} href 글의 링크(<쪽>.md, <쪽>.md#닻, https://…)
 * @param {{lang: string, has: (lang: string, page: string) => boolean, where?: string}} at 지금 쪽의 언어, 언어마다 쪽이 있는지
 */
export function linkOf(href, { lang, has, where = '' }) {
  if (/^https?:\/\//.test(href)) return href;
  const m = href.match(/^([a-z0-9-]+)\.md(#\S*)?$/);
  if (!m || !PAGES.includes(m[1])) throw new Error(`${where}: 모르는 링크 ${href}`);
  const to = has(lang, m[1]) ? lang : LANGS.find(other => has(other, m[1]));
  if (!to) throw new Error(`${where}: 어느 언어에도 없는 쪽 ${m[1]}`);
  return hrefTo(lang, to, m[1]) + (m[2] ?? '');
}

/* ── 그림 ─────────────────────────────── */

/* [그림] 줄의 글에서 만들기 지시인 폭(1280px 등)을 뺀 그림 설명 */
export const captionOf = text => text
  .replace(/\(\s*\d+px\s*\)/g, '')
  .replace(/\(\s*\d+px\s*,\s*/g, '(')
  .replace(/\s+([,:])/g, '$1')
  .replace(/\s{2,}/g, ' ')
  .trim();

/**
 * WebP 머리에서 폭 · 높이(VP8 · VP8L · VP8X 셋)
 * @param {Buffer} bytes
 * @returns {{width: number, height: number}}
 */
export function webpSize(bytes) {
  const tag = bytes.toString('ascii', 12, 16);
  if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP') throw new Error('WebP 가 아님');
  if (tag === 'VP8X') return { width: 1 + bytes.readUIntLE(24, 3), height: 1 + bytes.readUIntLE(27, 3) };
  if (tag === 'VP8L') {
    const bits = bytes.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (tag === 'VP8 ') return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
  throw new Error(`모르는 WebP 조각 ${tag}`);
}

/**
 * PNG 머리(IHDR)에서 폭 · 높이
 * @param {Buffer} bytes
 * @returns {{width: number, height: number}}
 */
export function pngSize(bytes) {
  if (bytes.readUInt32BE(0) !== 0x89504e47 || bytes.toString('latin1', 12, 16) !== 'IHDR') throw new Error('PNG 가 아님');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

/* 그림 조각에 둘 수 없는 것: 스크립트 · 스타일 · 다른 문서를 부르는 태그, 이벤트 속성(on…=),
   주소를 받는 속성(src · srcset · href · action · poster · background · data · formaction · ping, xlink:href 포함), url(), @import, javascript: */
const UNSAFE_FIGURE = [
  /<(script|style|iframe|object|embed|link|meta|base|form)\b/i,
  /[\s/"']on[a-z]+\s*=/i,
  /[\s/"':](src|srcset|href|action|poster|background|data|formaction|ping)\s*=/i,
  /url\(/i,
  /@import/i,
  /javascript:/i,
];

/**
 * 그림 조각 검사: 둘 수 없는 것이 들었으면 파일 이름과 함께 던지고, 아니면 조각을 그대로 돌려줌
 * @param {string} html 조각
 * @param {string} where 오류 글에 붙일 자리(파일 이름)
 */
export function checkFigure(html, where) {
  const hit = UNSAFE_FIGURE.map(pattern => html.match(pattern)).find(Boolean);
  if (hit) throw new Error(`${where}: 그림 조각에 둘 수 없는 것 ${hit[0].trim()}`);
  return html;
}

/* 조각 안의 구역 · 소제목 태그(여는 · 닫는): 제품 화면의 칸 이름 · 카드 제목이 쪽의 구조(본문 · 소제목)로 읽히지 않게 div 로 바꿈.
   class · 속성 · 글은 그대로 두고 태그 이름만 바꿈. 제품 스타일은 class 로 그려서 모양은 같음 */
const FIGURE_OUTLINE = /<(\/?)(?:main|article|section|aside|nav|header|footer|h[1-6])(?=[\s/>])/gi;

/**
 * 그림 조각의 구역 · 소제목 태그를 div 로(다른 태그는 그대로)
 * @param {string} html 검사(checkFigure)를 지난 조각
 */
export const flattenFigure = html => html.replace(FIGURE_OUTLINE, '<$1div');

/* 그림 하나: 제품 화면의 스타일로 그린 조각(html) 또는 찍은 그림(img, 밝은 · 어두운 바탕 둘. 크기는 파일 머리에서).
   조각의 틀은 화면 읽기 · 누르기에서 빠지고(inert · aria-hidden) 검색 결과의 설명에도 쓰이지 않음(data-nosnippet).
   찍은 그림은 쪽의 첫 그림이면 바로 부르고(머리글 바로 아래라 곧 보임), 둘째부터는 다가갈 때 부름(lazy) */
function figureHtml(spec, n, text, ctx) {
  const ui = UI[ctx.lang];
  const caption = captionOf(text);
  const head = `<figcaption><b>${escapeHtml(ui.figure)} ${n}</b> ${inline(caption, ctx.link)}</figcaption>`;
  if (spec.html) {
    const file = join(SITE, 'figures', ctx.lang, `${spec.html}.html`);
    if (!existsSync(file)) throw new Error(`그림 조각이 없음: ${relative(ROOT, file)}`);
    const body = flattenFigure(checkFigure(readFileSync(file, 'utf8').trim(), relative(ROOT, file)));
    return `<figure class="fig fig-ui fig-${spec.html}${spec.zoom ? ' is-zoom' : ''}"><div class="ui-shot" inert aria-hidden="true" data-nosnippet>${body}</div>${head}</figure>`;
  }
  const base = `assets/img/${spec.img}-${ctx.lang}`;
  for (const suffix of ['', '-dark']) {
    if (!existsSync(join(SITE, `${base}${suffix}.webp`))) throw new Error(`그림 파일이 없음: site/${base}${suffix}.webp`);
  }
  const { width, height } = webpSize(readFileSync(join(SITE, `${base}.webp`)));
  const alt = plainText(caption.split(/[:：]/)[0]);
  return `<figure class="fig fig-img"><picture><source srcset="${ctx.root}${base}-dark.webp" media="(prefers-color-scheme: dark)">`
    + `<img src="${ctx.root}${base}.webp" width="${width}" height="${height}" alt="${escapeHtml(alt)}"${n > 1 ? ' loading="lazy"' : ''} decoding="async"></picture>${head}</figure>`;
}

/* ── 덩어리 → HTML ─────────────────────────────── */

/* 명령 블록: 언어 이름이 있으면 머리 줄에, '$ ' 로 시작하는 줄은 $ 를 흐리게. 복사 단추는 site.js 가 머리 줄에 붙임 */
function codeHtml(block) {
  const lines = block.text.split('\n').map(line => (line.startsWith('$ ') ? `<span class="pr">$</span> ${escapeHtml(line.slice(2))}` : escapeHtml(line)));
  const head = block.lang ? `<div class="code-head"><span class="code-lang">${escapeHtml(block.lang)}</span></div>` : '';
  return `<div class="code">${head}<pre><code>${lines.join('\n')}</code></pre></div>`;
}

/* 표: 첫 칸은 줄의 머리(th). 좁은 화면에서 줄마다 쌓을 때 칸 이름을 data-label 로 */
function tableHtml(block, link) {
  const head = block.head.map(cell => `<th scope="col">${inline(cell, link)}</th>`).join('');
  const rows = block.rows.map(row => `<tr>${row.map((cell, k) => (k === 0
    ? `<th scope="row">${inline(cell, link)}</th>`
    : `<td data-label="${escapeHtml(plainText(block.head[k]))}">${inline(cell, link)}</td>`)).join('')}</tr>`).join('\n');
  return `<div class="table"><table><thead><tr>${head}</tr></thead><tbody>\n${rows}\n</tbody></table></div>`;
}

/* 차례 있는 단계: 번호는 글에 적힌 대로 동그라미에(화면 읽기는 목록의 차례로 읽음) */
function listHtml(block, link) {
  const items = block.items.map((item, k) => `<li><span class="li-no" aria-hidden="true">${block.start + k}</span><span class="li-text">${inline(item, link)}</span></li>`);
  return `<ol class="steps" role="list"${block.start === 1 ? '' : ` start="${block.start}"`}>${items.join('')}</ol>`;
}

function noteHtml(block, link) {
  const label = block.label ? `<p class="note-label">${inline(block.label, link)}</p>` : '';
  return `<div class="note" role="note">${label}${block.paras.map(p => `<p>${inline(p, link)}</p>`).join('')}</div>`;
}

/* 덩어리 하나(소제목 · 그림 말고) */
function blockHtml(block, ctx) {
  switch (block.type) {
    case 'para': return `<p>${inline(block.text, ctx.link)}</p>`;
    case 'list': return listHtml(block, ctx.link);
    case 'table': return tableHtml(block, ctx.link);
    case 'code': return codeHtml(block);
    case 'note': return noteHtml(block, ctx.link);
    case 'figure': return figureHtml(ctx.figures[ctx.figureCount++] ?? fail(ctx, '그림 자리가 FIGURES 보다 많음'), ctx.figureCount, block.text, ctx);
    default: throw new Error(`모르는 덩어리 ${block.type}`);
  }
}
function fail(ctx, why) { throw new Error(`${ctx.where}: ${why}`); }

/* 소제목: 닻(겹치면 -2, -3)을 달고, 이 쪽에서의 차례에 넣음 */
function headingHtml(block, ctx, number) {
  let id = slugOf(block.text) || 'section';
  for (let k = 2; ctx.ids.has(id); k++) id = `${slugOf(block.text)}-${k}`;
  ctx.ids.add(id);
  ctx.outline.push({ level: block.level, id, text: plainText(block.text), html: inline(block.text, ctx.link) });
  const text = number ? block.text.replace(/^\d+\.\s+/, '') : block.text;
  const no = number ? `<span class="step-no">${number}</span><span class="sr-only">. </span>` : '';
  return `<h${block.level} id="${escapeHtml(id)}">${no}${inline(text, ctx.link)}</h${block.level}>`;
}

/**
 * 본문(제목 아래): ## 마다 절로 묶음. 첫 ## 앞의 첫 문단은 머리글.
 * 번호 붙은 ## (1. …)은 세로 줄의 단계: 글은 왼쪽, 그 단계의 그림은 옆 단(넓을 때 붙어 따라옴)
 */
function bodyHtml(blocks, ctx) {
  const items = [];
  let section = null;
  let lede = true;
  for (const block of blocks) {
    if (block.type === 'heading' && block.level === 2) {
      const step = block.text.match(/^(\d+)\.\s/)?.[1];
      section = { step, parts: [headingHtml(block, ctx, step)], side: [] };
      items.push(section);
      lede = false;
      continue;
    }
    const html = block.type === 'heading' ? headingHtml(block, ctx) : blockHtml(block, ctx);
    if (!section) items.push({ html: lede && block.type === 'para' ? html.replace(/^<p>/, '<p class="lede">') : html });
    else if (section.step && block.type === 'figure') section.side.push(html);
    else section.parts.push(html);
    lede = false;
  }
  return items.map((item, k) => {
    if (!item.parts) return item.html;
    if (!item.step) return `<section class="sec">${item.parts.join('\n')}</section>`;
    // 이어진 단계의 마지막에는 아래로 잇는 줄을 긋지 않음
    const last = !items[k + 1]?.step;
    const side = item.side.length ? `<div class="step-side">${item.side.join('\n')}</div>` : '';
    return `<section class="step${item.side.length ? ' has-side' : ''}${last ? ' is-last' : ''}" data-step="${item.step}"><div class="step-main">${item.parts.join('\n')}</div>${side}</section>`;
  }).join('\n');
}

/* ── 틀 ─────────────────────────────── */

/* 머리: 글꼴 · 제품 화면 스타일 · 안내서 스타일, 검색 · 공유용 태그.
   canonical 과 og:url 은 이 쪽의 절대 주소, hreflang 은 언어마다의 같은 쪽과 x-default,
   og:title 은 쪽 제목(첫 쪽은 <title> 그대로, 사이트 이름은 og:site_name. twitter:title 은 따로 두지 않아 og:title 을 씀),
   og:type 은 첫 쪽 website · 나머지 article, 공유 그림은 한 장(크기는 파일 머리에서) */
function headHtml(page, ctx, title, description) {
  const ui = UI[ctx.lang];
  const url = urlOf(ctx.lang, page);
  const ogTitle = page === 'index' ? title : ctx.titles[page];
  const alternates = alternatesOf(page, ctx.has)
    .map(({ hreflang, href }) => `<link rel="alternate" hreflang="${hreflang}" href="${escapeHtml(href)}">`).join('\n');
  const otherLocales = LANGS.filter(lang => lang !== ctx.lang && ctx.has(lang, page))
    .map(lang => `<meta property="og:locale:alternate" content="${UI[lang].locale}">`).join('\n');
  return `<!doctype html>
<html lang="${ctx.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<meta name="color-scheme" content="light dark">
<link rel="canonical" href="${escapeHtml(url)}">
${alternates}
<meta property="og:type" content="${page === 'index' ? 'website' : 'article'}">
<meta property="og:site_name" content="${escapeHtml(ctx.titles.index)}">
<meta property="og:title" content="${escapeHtml(ogTitle)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${escapeHtml(url)}">
<meta property="og:locale" content="${ui.locale}">
${otherLocales}
<meta property="og:image" content="${escapeHtml(SITE_URL + SHARE_IMAGE)}">
<meta property="og:image:width" content="${ctx.share.width}">
<meta property="og:image:height" content="${ctx.share.height}">
<meta property="og:image:alt" content="${escapeHtml(ui.shareAlt)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${ctx.root}assets/icons/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${ctx.root}assets/fonts/pretendardvariable-dynamic-subset.css">
<link rel="stylesheet" href="${ctx.root}assets/app.css">
<link rel="stylesheet" href="${ctx.root}assets/site.css">
<script src="${ctx.root}assets/site.js" defer></script>
</head>`;
}

/* 맨 위 막대: 이름(첫 쪽으로) · 안내서 · 언어 문(같은 쪽의 다른 언어. 그 언어에 없는 쪽이면 그 언어의 첫 쪽) · GitHub */
function topHtml(page, ctx) {
  const ui = UI[ctx.lang];
  const doors = LANGS.map(lang => {
    const to = ctx.has(lang, page) ? page : 'index';
    const current = lang === ctx.lang ? ' aria-current="true"' : '';
    return `<a href="${hrefTo(ctx.lang, lang, to)}" lang="${lang}" hreflang="${lang}"${current}>${escapeHtml(UI[lang].name)}</a>`;
  }).join('');
  return `<a class="skip" href="#main">${escapeHtml(ui.skip)}</a>
<header class="site-top">
  <div class="site-top-in">
    <a class="brand" href="${hrefOf('index')}"><span class="brand-mark" aria-hidden="true"></span>Open ticket</a>
    <span class="site-kind">${escapeHtml(ui.docs)}</span>
    <nav class="langs" aria-label="${escapeHtml(ui.language)}">${doors}</nav>
    <a class="site-gh" href="${REPO}">GitHub</a>
  </div>
</header>`;
}

/* 꼬리말: 이름(첫 쪽으로, home 은 그 주소) · 저작권 줄 */
const footHtml = (home = hrefOf('index')) => `<footer class="site-foot"><div class="site-foot-in"><a class="brand" href="${home}"><span class="brand-mark" aria-hidden="true"></span>Open ticket</a><p>${escapeHtml(COPYRIGHT)}</p></div></footer>`;

/* 차례: 묶음마다 접고 펼침(지금 쪽이 든 묶음만 펴짐, 스크립트 없이). 지금 쪽 아래에는 그 쪽의 ## 소제목 */
function tocHtml(page, ctx) {
  const ui = UI[ctx.lang];
  return GROUPS.map(group => {
    const pages = group.pages.filter(p => ctx.has(ctx.lang, p));
    if (!pages.length) return '';
    const items = pages.map(p => {
      const name = p === 'index' ? ui.home : ctx.titles[p];
      if (p !== page) return `<li><a href="${hrefOf(p)}">${escapeHtml(name)}</a></li>`;
      const sections = ctx.outline.filter(h => h.level === 2).map(h => `<li><a href="#${escapeHtml(h.id)}">${escapeHtml(h.text)}</a></li>`).join('');
      return `<li><a href="${hrefOf(p)}" aria-current="page">${escapeHtml(name)}</a>${sections ? `<ol class="toc-sections">${sections}</ol>` : ''}</li>`;
    }).join('');
    const open = group.pages.includes(page) ? ' open' : '';
    return `<details class="toc-group"${open}><summary>${escapeHtml(ui.groups[group.id])}</summary><ol>${items}</ol></details>`;
  }).join('\n');
}

/* 이 쪽에서: ## 와 그 아래 ### */
function onPageHtml(ctx) {
  const ui = UI[ctx.lang];
  if (!ctx.outline.length) return '';
  let html = '';
  let open = false;
  for (const h of ctx.outline) {
    const link = `<a href="#${escapeHtml(h.id)}">${escapeHtml(h.text)}</a>`;
    if (h.level === 2) {
      html += `${open ? '</ol></li>' : html ? '</li>' : ''}<li>${link}`;
      open = false;
    } else {
      html += `${open ? '' : '<ol>'}<li>${link}</li>`;
      open = true;
    }
  }
  html += open ? '</ol></li>' : '</li>';
  return `<aside class="onpage" aria-labelledby="onpage-title"><p id="onpage-title">${escapeHtml(ui.onPage)}</p><ol>${html}</ol></aside>`;
}

/* 이전 · 다음: 이 언어에 있는 쪽의 차례대로 */
function pagerHtml(page, ctx) {
  const ui = UI[ctx.lang];
  const order = PAGES.filter(p => ctx.has(ctx.lang, p));
  const at = order.indexOf(page);
  const door = (p, cls, label) => (p ? `<a class="${cls}" href="${hrefOf(p)}"><span>${escapeHtml(label)}</span><b>${escapeHtml(p === 'index' ? ui.home : ctx.titles[p])}</b></a>` : '<span></span>');
  return `<nav class="pager" aria-label="${escapeHtml(`${ui.prev} · ${ui.next}`)}">${door(order[at - 1], 'prev', ui.prev)}${door(order[at + 1], 'next', ui.next)}</nav>`;
}

/* 본문 쪽: 차례 · 본문 · 이 쪽에서 */
function docPage(page, blocks, ctx) {
  const ui = UI[ctx.lang];
  const [h1, ...rest] = blocks;
  const title = ctx.titles[page];
  const content = bodyHtml(rest, ctx);
  const group = GROUPS.find(g => g.pages.includes(page));
  const description = descriptionOf(rest.find(b => b.type === 'para')?.text ?? title);
  const toc = tocHtml(page, ctx);
  return `${headHtml(page, ctx, `${title} · ${ctx.titles.index}`, description)}
<body class="is-doc" data-copy="${escapeHtml(ui.copy)}" data-copied="${escapeHtml(ui.copied)}">
${topHtml(page, ctx)}
<div class="frame">
  <nav class="side" aria-label="${escapeHtml(ui.toc)}">${toc}</nav>
  <main id="main" class="doc">
    <details class="toc-narrow"><summary><span>${escapeHtml(ui.toc)}</span><span class="toc-now">${escapeHtml(title)}</span></summary><nav aria-label="${escapeHtml(ui.toc)}">${toc}</nav></details>
    <p class="crumb"><a href="${hrefOf('index')}">${escapeHtml(ui.docs)}</a><span aria-hidden="true">&rsaquo;</span>${escapeHtml(ui.groups[group.id])}</p>
    <h1>${inline(h1.text, ctx.link)}</h1>
${content}
${pagerHtml(page, ctx)}
  </main>
  ${onPageHtml(ctx)}
</div>
${footHtml()}
</body>
</html>
`;
}

/* 첫 쪽의 쪽 목록 표: 줄마다 첫 칸이 쪽 링크 하나뿐인 표 → 큰 번호 + 쪽 이름 + 한 줄 */
function pageListHtml(block, ctx) {
  const numbered = PAGES.filter(p => p !== 'index');
  const items = block.rows.map(([first, ...more]) => {
    const page = first.match(/^\[[^\]]+\]\(([a-z0-9-]+)\.md\)$/)[1];
    const no = String(numbered.indexOf(page) + 1).padStart(2, '0');
    const label = first.match(/^\[([^\]]+)\]/)[1];
    return `<li><a href="${escapeHtml(ctx.link(`${page}.md`))}"><span class="n">${no}</span><span class="t">${inline(label, () => '#')}</span><span class="d">${more.map(cell => inline(cell, ctx.link)).join(' ')}</span></a></li>`;
  });
  return `<ol class="contents-list" role="list">${items.join('')}</ol>`;
}
const isPageList = block => block.type === 'table' && block.rows.every(([first]) => /^\[[^\]]+\]\([a-z0-9-]+\.md\)$/.test(first));

/* 첫 쪽: 편집 구도. 표지(제목 · 한 줄 소개 · 머리글 · 문 둘) → 넓은 단의 그림(설명은 여백 단) → ## 마다 굵은 선 아래 왼쪽 제목 · 오른쪽 글.
   <title> 은 무엇인지 말하는 첫 쪽 제목(UI 의 homeTitle), # 제목은 사이트 이름(og:site_name · 다른 쪽 제목의 꼬리)으로 씀 */
function homePage(blocks, ctx) {
  const ui = UI[ctx.lang];
  const [h1, ...rest] = blocks;
  const firstH2 = rest.findIndex(b => b.type === 'heading');
  const intro = rest.slice(0, firstH2);
  const paras = intro.filter(b => b.type === 'para');
  const figures = intro.filter(b => b.type === 'figure');
  const extra = intro.filter(b => b.type !== 'para' && b.type !== 'figure');
  if (paras.length < 2 || extra.length) throw new Error(`${ctx.where}: 첫 쪽의 머리는 문단 둘(한 줄 소개, 머리글)과 그림이어야 함`);

  // ## 마다 절. 표가 든 첫 절이 두 번째 문(시작할 곳)
  const sections = [];
  for (const block of rest.slice(firstH2)) {
    if (block.type === 'heading' && block.level === 2) sections.push({ head: block, blocks: [] });
    else sections.at(-1).blocks.push(block);
  }
  const sectionHtml = sections.map(({ head, blocks: body }) => {
    const heading = headingHtml(head, ctx);
    const list = body.find(isPageList);
    const inner = body.map(b => (b === list ? pageListHtml(b, ctx) : b.type === 'heading' ? headingHtml(b, ctx) : blockHtml(b, ctx))).join('\n');
    return list
      ? `<section class="contents wrap">${heading}\n${inner}</section>`
      : `<section class="part wrap"><div class="part-head">${heading}</div><div class="part-body">${inner}</div></section>`;
  }).join('\n');
  const goTo = sections.find(s => s.blocks.some(b => b.type === 'table' && !isPageList(b)))?.head;
  const quick = PAGES[1];
  const strip = PAGES.filter(p => p !== 'index' && ctx.has(ctx.lang, p))
    .map(p => `<li><a href="${hrefOf(p)}"><span class="n">${String(PAGES.indexOf(p)).padStart(2, '0')}</span>${escapeHtml(ctx.titles[p])}</a></li>`).join('');
  const figure = figures.map(f => blockHtml(f, ctx)).join('');
  return `${headHtml('index', ctx, ui.homeTitle, descriptionOf(paras[1].text))}
<body class="is-home" data-copy="${escapeHtml(ui.copy)}" data-copied="${escapeHtml(ui.copied)}">
${topHtml('index', ctx)}
<nav class="strip" aria-label="${escapeHtml(ui.pages)}"><ol class="wrap" role="list">${strip}</ol></nav>
<details class="toc-narrow home-toc wrap"><summary><span>${escapeHtml(ui.toc)}</span><span class="toc-now">${escapeHtml(ui.home)}</span></summary><nav aria-label="${escapeHtml(ui.toc)}">${tocHtml('index', ctx)}</nav></details>
<main id="main" class="home">
  <section class="cover wrap">
    <h1 class="cover-kicker">${inline(h1.text, ctx.link)}</h1>
    <p class="cover-title">${inline(paras[0].text, ctx.link)}</p>
    <div class="cover-side">
      <p class="standfirst">${inline(paras[1].text, ctx.link)}</p>
      ${paras.slice(2).map(p => `<p>${inline(p.text, ctx.link)}</p>`).join('\n')}
      <p class="cover-go"><a class="go" href="${hrefOf(quick)}">${escapeHtml(ctx.titles[quick])}</a>${goTo ? `<a class="go-quiet" href="#${escapeHtml(slugOf(goTo.text))}">${inline(goTo.text, ctx.link)}</a>` : ''}</p>
    </div>
  </section>
  ${figure ? `<div class="spread wrap">${figure}</div>` : ''}
${sectionHtml}
</main>
${footHtml()}
</body>
</html>
`;
}

/* ── 사이트 지도 · 404 ─────────────────────────────── */

/* 사이트 지도: 언어마다 쪽마다 <url> 하나(절대 주소 + 언어마다의 같은 쪽 짝). 만들 때마다 달라지는 값(lastmod)은 넣지 않음 */
function sitemapXml(has) {
  const urls = LANGS.flatMap(lang => PAGES.filter(page => has(lang, page)).map(page => {
    const links = alternatesOf(page, has)
      .map(({ hreflang, href }) => `    <xhtml:link rel="alternate" hreflang="${hreflang}" href="${escapeHtml(href)}"/>`).join('\n');
    return `  <url>\n    <loc>${escapeHtml(urlOf(lang, page))}</loc>\n${links}\n  </url>`;
  }));
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`;
}

/* 없는 주소의 쪽(사이트 뿌리의 404.html): 언어마다 한 줄과 언어마다의 첫 쪽으로 가는 문(글은 그 첫 쪽의 제목).
   GitHub Pages 가 어느 깊이의 없는 주소에도 이 쪽을 보여 주므로 스타일 · 링크는 사이트 뿌리(/openticket/)에서 시작하는 주소.
   검색에 넣지 않음(noindex), 스크립트 없음. 모양은 본문 쪽의 읽는 단 그대로 */
function notFoundHtml(homeTitles) {
  const base = new URL(SITE_URL).pathname;
  const langAttr = lang => (lang === LANGS[0] ? '' : ` lang="${lang}"`);
  const lines = LANGS.map(lang => `<p class="lede"${langAttr(lang)}>${escapeHtml(UI[lang].notFound)}</p>`).join('\n');
  const doors = LANGS.map(lang => `<a href="${base}${dirOf(lang)}"${langAttr(lang)}>${escapeHtml(homeTitles[lang])}</a>`).join(' · ');
  return `<!doctype html>
<html lang="${LANGS[0]}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>404 · ${escapeHtml(homeTitles[LANGS[0]])}</title>
<meta name="robots" content="noindex">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="${base}assets/icons/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${base}assets/fonts/pretendardvariable-dynamic-subset.css">
<link rel="stylesheet" href="${base}assets/app.css">
<link rel="stylesheet" href="${base}assets/site.css">
</head>
<body>
<header class="site-top"><div class="site-top-in"><a class="brand" href="${base}"><span class="brand-mark" aria-hidden="true"></span>Open ticket</a></div></header>
<main class="doc">
<h1>404</h1>
${lines}
<p>${doors}</p>
</main>
${footHtml(base)}
</body>
</html>
`;
}

/* ── 만들기 ─────────────────────────────── */

/* 한 언어의 쪽 글을 읽음(없는 쪽은 빠짐) */
function readLang(lang) {
  const pages = new Map();
  for (const page of PAGES) {
    const file = join(SITE, lang, `${page}.md`);
    if (existsSync(file)) pages.set(page, parse(readFileSync(file, 'utf8'), `site/${lang}/${page}.md`));
  }
  return pages;
}

/* 폴더 안 파일 크기의 합(바이트) */
function sizeOf(path) {
  if (!existsSync(path)) return 0;
  const stat = statSync(path);
  if (!stat.isDirectory()) return stat.size;
  return readdirSync(path).reduce((sum, name) => sum + sizeOf(join(path, name)), 0);
}

/* out 을 비워도 되는지: 없음 · 빈 폴더 · 전에 만든 안내서(index.html 과 assets/site.js 가 둘 다 있음)일 때만. 아니면 까닭 한 줄로 던짐 */
function checkOut(out) {
  if (!existsSync(out)) return;
  if (!statSync(out).isDirectory()) throw new Error(`안내서를 쓸 자리가 폴더가 아니라 멈춤: ${out}`);
  if (!readdirSync(out).length) return;
  if (existsSync(join(out, 'index.html')) && existsSync(join(out, 'assets/site.js'))) return;
  throw new Error(`안내서를 쓸 폴더가 비어 있지 않고 전에 만든 안내서(index.html · assets/site.js)도 아니라 지우지 않음: ${out}`);
}

/* 사이트 뿌리에 바이트 그대로 싣는 파일(site/root/)의 이름: 검색 소유 확인 파일 google<영문자 · 숫자>.html 꼴만 */
export const ROOT_FILE = /^google[A-Za-z0-9]+\.html$/;

/**
 * 안내서를 out 폴더에 처음부터 만듦: 쪽, 사이트 지도(sitemap.xml), 없는 주소의 쪽(404.html), 검색 소유 확인 파일(site/root/), 바탕 파일.
 * 쪽을 다 그린 뒤에 out 을 비우고 씀(글이 틀려 멈추면 out 은 그대로)
 * @param {{out?: string}} [options] out 기본 <저장소>/_site. 없거나 빈 폴더거나 전에 만든 안내서여야 함(아니면 던짐)
 * @returns {{out: string, pages: {lang: string, page: string, file: string, bytes: number}[], sizes: {html: number, images: number, fonts: number, total: number}}}
 */
export function buildSite({ out = join(ROOT, '_site') } = {}) {
  const langs = new Map(LANGS.map(lang => [lang, readLang(lang)]));
  const has = (lang, page) => langs.get(lang).has(page);
  const shareFile = join(SITE, SHARE_IMAGE);
  if (!existsSync(shareFile)) throw new Error(`공유 그림이 없음: site/${SHARE_IMAGE} (node scripts/site-figures.js share 로 만듦)`);
  const share = pngSize(readFileSync(shareFile));

  const written = [];
  const htmlOf = new Map();
  const homeTitles = {};
  for (const lang of LANGS) {
    const pages = langs.get(lang);
    if (!pages.has('index')) throw new Error(`site/${lang}/index.md 가 없음`);
    const titles = Object.fromEntries([...pages].map(([page, blocks]) => {
      if (blocks[0]?.type !== 'heading' || blocks[0].level !== 1) throw new Error(`site/${lang}/${page}.md: 첫 줄은 # 제목이어야 함`);
      return [page, plainText(blocks[0].text)];
    }));
    homeTitles[lang] = titles.index;
    for (const [page, blocks] of pages) {
      const where = `site/${lang}/${page}.md`;
      const link = href => linkOf(href, { lang, has, where });
      const figures = FIGURES[page] ?? [];
      const ctx = { lang, where, root: rootOf(lang), has, titles, link, share, ids: new Set(), outline: [], figures, figureCount: 0 };
      const html = page === 'index' ? homePage(blocks, ctx) : docPage(page, blocks, ctx);
      if (ctx.figureCount !== figures.length) throw new Error(`${where}: 그림 자리 ${ctx.figureCount}개, FIGURES 에는 ${figures.length}개`);
      const file = join(out, dirOf(lang), fileOf(page));
      htmlOf.set(file, html);
      written.push({ lang, page, file, bytes: Buffer.byteLength(html) });
    }
  }
  htmlOf.set(join(out, 'sitemap.xml'), sitemapXml(has));
  htmlOf.set(join(out, '404.html'), notFoundHtml(homeTitles));

  // 검색 소유 확인 파일(site/root/): 쪽이 아니라 틀 없이 바이트 그대로 사이트 뿌리에. 정한 꼴의 이름인 파일 말고 다른 것(폴더 · 링크 포함)이 있으면 멈춤
  const rootDir = join(SITE, 'root');
  for (const entry of existsSync(rootDir) ? readdirSync(rootDir, { withFileTypes: true }) : []) {
    if (!entry.isFile() || !ROOT_FILE.test(entry.name)) throw new Error(`site/root/${entry.name}: 사이트 뿌리에 둘 수 없는 것(google<영문자 · 숫자>.html 파일만)`);
    htmlOf.set(join(out, entry.name), readFileSync(join(rootDir, entry.name)));
  }

  // 다 그렸으면 out 을 비우고 쪽을 씀
  checkOut(out);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, 'assets'), { recursive: true });
  for (const [file, html] of htmlOf) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, html);
  }

  // 바탕 파일: 안내서의 스타일 · 스크립트 · 그림, 제품 화면의 스타일 · 마크 · 글꼴(web/ 에서)
  cpSync(join(SITE, 'assets'), join(out, 'assets'), { recursive: true });
  cpSync(join(ROOT, 'web/style.css'), join(out, 'assets/app.css'));
  for (const icon of ['icon.svg', 'mark.svg', 'mark-dark.svg']) cpSync(join(ROOT, 'web/icons', icon), join(out, 'assets/icons', icon));
  cpSync(join(ROOT, 'web/fonts'), join(out, 'assets/fonts'), { recursive: true });

  const fonts = sizeOf(join(out, 'assets/fonts'));
  const sizes = { html: written.reduce((sum, p) => sum + p.bytes, 0), images: sizeOf(join(out, 'assets/img')), fonts, total: sizeOf(out) - fonts };
  return { out, pages: written, sizes };
}

/* 명령줄에서 부르면 만들고 한 줄로 알림. 멈추면 까닭 한 줄과 종료 코드 1 */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const started = performance.now();
  const at = process.argv.indexOf('--out');
  try {
    const { out, pages, sizes } = buildSite(at > 0 ? { out: resolve(process.argv[at + 1]) } : {});
    const kb = bytes => `${Math.round(bytes / 1024)}KB`;
    const counts = LANGS.map(lang => `${lang} ${pages.filter(p => p.lang === lang).length}쪽`).join(' · ');
    console.log(`안내서: ${counts} · sitemap.xml · 404.html, HTML ${kb(sizes.html)} · 그림 ${kb(sizes.images)} · 글꼴 ${kb(sizes.fonts)} · 글꼴 뺀 전체 ${kb(sizes.total)} → ${relative(process.cwd(), out) || '.'} (${((performance.now() - started) / 1000).toFixed(1)}초)`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
