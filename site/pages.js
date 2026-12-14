/* 안내서의 쪽 지도: 언어, 묶음과 쪽의 차례, 쪽마다의 그림, 틀이 쓰는 글.
   쪽의 글은 site/<언어>/<쪽>.md, 만들기는 scripts/build-site.js. 언어의 첫째(영어)가 맨 위 주소(/), 나머지는 /<언어>/ */
export const LANGS = ['en', 'ko'];

/* 묶음 다섯과 쪽 열하나. 첫 쪽(index)은 편집 구도, 나머지는 차례 · 본문 · 이 쪽에서의 세 단.
   첫 쪽 말고는 이 차례대로 01 ~ 10 번호를 붙임 */
export const GROUPS = [
  { id: 'start', pages: ['index', 'quick-start'] },
  { id: 'use', pages: ['two-ways', 'board-tour', 'roles'] },
  { id: 'connect', pages: ['bot', 'settings'] },
  { id: 'help', pages: ['faq'] },
  { id: 'reference', pages: ['glossary', 'commands', 'contributing'] },
];

/* 쪽마다 [그림] 줄의 차례대로 그림 하나.
   html: site/figures/<언어>/<이름>.html 을 넣음(제품 화면에서 떼어 낸 조각, 또는 제품의 글과 토큰으로 그린 조각. 제품 스타일로 그려짐.
         넣을 때 구역 · 소제목 태그만 div 로 바꿈)
   img: site/assets/img/<이름>-<언어>.webp 와 어두운 바탕의 <이름>-<언어>-dark.webp(제품 화면을 찍은 것)
   zoom: 조각을 키워 보임(확대 그림). 그림 파일과 뽑은 조각은 scripts/site-figures.js 가 만듦 */
export const FIGURES = {
  index: [{ html: 'board' }],
  'quick-start': [{ html: 'add-form' }],
  'two-ways': [{ html: 'hand-over' }],
  'board-tour': [{ img: 'board' }, { html: 'two-cards', zoom: true }, { img: 'detail' }],
  roles: [{ html: 'people' }],
  bot: [{ html: 'local' }],
  settings: [{ html: 'settings' }],
};

/* 사이트 주소(GitHub Pages). canonical · hreflang · og · 사이트 지도의 절대 주소와 404 쪽의 뿌리 주소(/openticket/)는 모두 여기서 만듦 */
export const SITE_URL = 'https://scv-c.github.io/openticket/';

/* 링크를 나눌 때 보이는 공유 그림(1200×630 PNG, 밝은 바탕): 마크와 이름, 한 줄 소개, 시연 보드의 칸 둘.
   scripts/site-figures.js 가 찍음. 한 줄 소개는 설명서 맨 위 줄과 같은 글자 */
export const SHARE_IMAGE = 'assets/img/share.png';
export const TAGLINE = 'Open ticket, Manage projects with AI!';

/* 틀의 글. 복사 단추의 글은 제품 화면(web/i18n 의 ui.copy · ui.copied)과 같음.
   homeTitle 은 첫 쪽의 제목(<title> · og:title, 무엇인지 말하는 한 줄. 사이트 이름과 다른 쪽 제목의 꼬리는 첫 쪽의 # 제목 그대로),
   locale 은 og:locale, shareAlt 는 공유 그림의 설명, notFound 는 404 쪽의 한 줄 */
export const UI = {
  en: {
    homeTitle: 'Open ticket: a task board for you and Claude Code',
    name: 'English', docs: 'Docs', home: 'Home', toc: 'Contents', onPage: 'On this page', pages: 'Pages',
    prev: 'Previous', next: 'Next', skip: 'Skip to content', copy: 'Copy', copied: 'Copied', figure: 'Figure', language: 'Language',
    groups: { start: 'Start', use: 'Use it', connect: 'Connect and change', help: 'Help', reference: 'Reference' },
    locale: 'en_US', shareAlt: `Open ticket mark and the line "${TAGLINE}" beside cards on a sample board`,
    notFound: "There's no page at this address.",
  },
  ko: {
    homeTitle: 'Open ticket: 나와 Claude Code가 함께 쓰는 작업 보드',
    name: '한국어', docs: '안내서', home: '첫 쪽', toc: '차례', onPage: '이 쪽에서', pages: '쪽',
    prev: '이전', next: '다음', skip: '본문으로 건너뛰기', copy: '복사', copied: '복사했어요', figure: '그림', language: '언어',
    groups: { start: '시작', use: '쓰기', connect: '붙이기 · 바꾸기', help: '도움', reference: '찾아보기' },
    locale: 'ko_KR', shareAlt: `Open ticket 마크와 한 줄 소개(${TAGLINE}), 시연 보드의 카드`,
    notFound: '이 주소에는 쪽이 없어요.',
  },
};

/* 저장소 주소(맨 위 막대의 GitHub 문)와 저작권 줄(꼬리말) */
export const REPO = 'https://github.com/scv-c/openticket';
export const COPYRIGHT = 'Copyright © 2026 scv-c';
