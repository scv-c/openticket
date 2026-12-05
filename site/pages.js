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
   html: site/figures/<언어>/<이름>.html 을 그대로 넣음(제품 화면에서 떼어 낸 조각, 또는 제품의 글과 토큰으로 그린 조각. 제품 스타일로 그려짐)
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

/* 틀의 글. 복사 단추의 글은 제품 화면(web/i18n 의 ui.copy · ui.copied)과 같음 */
export const UI = {
  en: {
    name: 'English', docs: 'Docs', home: 'Home', toc: 'Contents', onPage: 'On this page', pages: 'Pages',
    prev: 'Previous', next: 'Next', skip: 'Skip to content', copy: 'Copy', copied: 'Copied', figure: 'Figure', language: 'Language',
    groups: { start: 'Start', use: 'Use it', connect: 'Connect and change', help: 'Help', reference: 'Reference' },
  },
  ko: {
    name: '한국어', docs: '안내서', home: '첫 쪽', toc: '차례', onPage: '이 쪽에서', pages: '쪽',
    prev: '이전', next: '다음', skip: '본문으로 건너뛰기', copy: '복사', copied: '복사했어요', figure: '그림', language: '언어',
    groups: { start: '시작', use: '쓰기', connect: '붙이기 · 바꾸기', help: '도움', reference: '찾아보기' },
  },
};

/* 저장소 주소(맨 위 막대의 GitHub 문)와 저작권 줄(꼬리말) */
export const REPO = 'https://github.com/scv-c/openticket';
export const COPYRIGHT = 'Copyright © 2026 scv-c';
