// 영어 글(열쇠 → 글)과 규칙. 열쇠 · 자리표 이름은 한국어 파일과 같음.
// 임시 글: 아래는 모두 한국어 글을 옮기며 적어 둔 초안이고, 영어 글을 다듬을 때 다시 씀. 영어 보드를 만드는 길은 아직 없음
export default {
  text: {
    'word.status.todo': 'To do',
    'word.status.doing': 'Doing',
    'word.status.review': 'Review',
    'word.status.done': 'Done',
    'word.level.milestone': 'milestone',
    'config.person.me': 'Me',
    'config.role.plan': 'Planner',
    'config.role.web': 'Web dev',
    'config.role.server': 'Server dev',
    'config.role.legal': 'Legal',
    'doctor.langUnknown': 'Unknown language: {lang}. Shown in English',
    'err.file.notRegular': 'Not a regular file, not read: {path}',
  },
  // 영어는 꾸밈이 없음(이름 앞에 관사를 두지 않게 글을 지음)
  rules: { mods: {} },
};
