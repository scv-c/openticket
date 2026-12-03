/* 화면 글: 한국어(ko). 열쇠(자리.무엇[.경우]) → 글. 열쇠는 en.js 와 같아야 함(test/web-i18n.test.js).
   - 문장 하나가 열쇠 하나. 다른 열쇠의 글을 끼우지 않고, 갈래가 있으면 열쇠를 나눔
   - 자리표는 이름으로({name}), 받침에 맞춰 조사를 붙일 때는 {name:이/가} 처럼 꾸밈을 적음(아래 rules.mods)
   - word.* 는 서버의 명령 글에도 같은 글이 있는 낱말(칸 기본 이름)
   rules: 이 언어만의 규칙. mods(조사), monthDay · month · weekdays(날짜 글) */

/* 받침: 끝 글자가 한글 음절이 아니면 받침 없음으로 셈("AI가"). 0 은 받침 없음, 8 은 ㄹ */
const finalOf = word => { const code = word.charCodeAt(word.length - 1) - 0xac00; return code >= 0 && code < 11172 ? code % 28 : 0; };
const hasFinal = word => finalOf(word) > 0;

export default {
  text: {
    // 쪽 제목(<title>)
    'page.board': 'Open ticket 보드',
    'page.detail': '티켓 상세 · Open ticket',
    'page.gantt': 'Open ticket 일정',
    'page.people': 'Open ticket 담당별',
    'page.settings': 'Open ticket 보드 설정',

    // 칸 기본 이름(칸이 없는 옛 서버의 답)
    'word.status.todo': '할 일',
    'word.status.doing': '진행 중',
    'word.status.review': '확인 필요',
    'word.status.done': '끝남',

    // 보드 파일의 값을 그릴 수 없을 때(손으로 고친 보드의 틀린 값): 그 줄 · 칸만 이 글로
    'value.unreadable': '읽을 수 없음',
    // 파일에만 있던 글(이 컴퓨터의 화면 · 명령에서 받지 않은 댓글 · 요청)에 붙는 딱지와 그 풀이
    'value.fromFile': '파일에 있던 글',
    'value.fromFile.note': '이 컴퓨터의 화면이나 명령에서 받은 글이 아니에요',

    // 보드
    'board.groups': '상위 일로 거르기',
    'board.label': '작업 보드',
    'board.loading': '보드를 읽는 중',
    'board.empty': '비어 있음',
    'board.reject.reason': '되돌리는 이유',
    'board.reject.placeholder': '되돌리는 이유를 한 줄로',
    'board.reject.cancel': '그만두기',
    'board.reject.send': '되돌리기',

    // 티켓 상세
    'detail.loading': '티켓을 읽는 중',
    'detail.crumb': '상위 길',
    'detail.children': '하위 일',
    'detail.decide': '정하실 것',
    'detail.options': '선택지',
    'detail.redo': '다시 고르기',
    'detail.steps': '작업 순서',
    'detail.checks.done': '확인한 것',
    'detail.checks.open': '확인 못 한 것',
    'detail.figures': '그림',
    'detail.drop.mac': '그림을 끌어 놓거나 ⌘V로 붙여 넣기',
    'detail.drop.other': '그림을 끌어 놓거나 Ctrl+V로 붙여 넣기',
    'detail.overview': '개요',
    'detail.comments': '댓글',
    'detail.comments.empty': '아직 댓글이 없어요',
    'detail.history': '기록',
    'detail.history.empty': '비어 있음',
    'detail.viewer.close': '닫기',
    'detail.viewer.prev': '앞 그림',
    'detail.viewer.next': '다음 그림',

    // 댓글 칸
    'comment.aim': '보낼 곳',
    'comment.write': '댓글 적기',
    'comment.send': '보내기',

    // 일정
    'gantt.label': '일정',
    'gantt.today': '오늘로',
    'gantt.readonly': '보기 전용',
    'gantt.readonly.note': '막대를 끌어 날짜를 바꾸는 건 다음 판에서 돼요',
    'gantt.head': '티켓',
    'gantt.rows': '티켓과 일정',
    'gantt.loading': '일정을 읽는 중',
    'gantt.range.cut': '기간이 길어 {years}년만 보여요',
    'gantt.legend.progress': '진한 만큼 끝남',
    'gantt.legend.done': '끝난 일',
    'gantt.legend.late': '마감 지남',

    // 담당별
    'people.label': '담당별 보기',
    'people.loading': '담당별을 읽는 중',
    'people.empty': '맡은 일 없음',

    // 보드 설정
    'settings.loading': '보드 설정을 읽는 중',
  },
  rules: {
    mods: {
      '이/가': word => (hasFinal(word) ? '이' : '가'),
      '을/를': word => (hasFinal(word) ? '을' : '를'),
      '은/는': word => (hasFinal(word) ? '은' : '는'),
      '과/와': word => (hasFinal(word) ? '과' : '와'),
      '으로/로': word => (hasFinal(word) && finalOf(word) !== 8 ? '으로' : '로'),
    },
    /* 'YYYY-MM-DD…' → '12-05' */
    monthDay: iso => iso.slice(5, 10),
    month: month => `${month}월`,
    weekdays: ['일', '월', '화', '수', '목', '금', '토'],
  },
};
