/* 화면 글: 영어(en). 열쇠는 ko.js 와 같음(test/web-i18n.test.js). 다른 언어에 없는 열쇠도 이 묶음의 글로 보임.
   ※ 초안: 이 파일의 영어 글은 모두 한국어 글을 옮기면서 임시로 적은 것. 화면 글을 다 옮긴 뒤 영어 글을 새로 써서 바꿈.
     그 전에는 보드의 언어를 영어로 바꾸는 길이 없어 쓰는 사람에게 보이지 않음.
   rules: 조사 같은 꾸밈은 없음. 수는 { one, other } 꼴의 글로 고름 */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default {
  text: {
    // 쪽 제목(<title>)
    'page.board': 'Board · Open ticket',
    'page.detail': 'Ticket · Open ticket',
    'page.gantt': 'Schedule · Open ticket',
    'page.people': 'People · Open ticket',
    'page.settings': 'Board settings · Open ticket',

    // 칸 기본 이름(칸이 없는 옛 서버의 답)
    'word.status.todo': 'To do',
    'word.status.doing': 'Doing',
    'word.status.review': 'Review',
    'word.status.done': 'Done',

    // 보드 파일의 값을 그릴 수 없을 때(손으로 고친 보드의 틀린 값): 그 줄 · 칸만 이 글로
    'value.unreadable': 'Unreadable',
    // 파일에만 있던 글(이 컴퓨터의 화면 · 명령에서 받지 않은 댓글 · 요청)에 붙는 딱지와 그 풀이
    'value.fromFile': 'From file',
    'value.fromFile.note': "Not received from this computer's screen or commands",

    // 보드
    'board.groups': 'Filter by parent',
    'board.label': 'Work board',
    'board.loading': 'Loading the board',
    'board.empty': 'Empty',
    'board.reject.reason': 'Reason for sending back',
    'board.reject.placeholder': 'Why send it back? One line',
    'board.reject.cancel': 'Cancel',
    'board.reject.send': 'Send back',

    // 티켓 상세
    'detail.loading': 'Loading the ticket',
    'detail.crumb': 'Parent path',
    'detail.children': 'Subtasks',
    'detail.decide': 'Decision needed',
    'detail.options': 'Options',
    'detail.redo': 'Choose again',
    'detail.steps': 'Steps',
    'detail.checks.done': 'Checked',
    'detail.checks.open': 'Not checked',
    'detail.figures': 'Images',
    'detail.drop.mac': 'Drop images here or paste with ⌘V',
    'detail.drop.other': 'Drop images here or paste with Ctrl+V',
    'detail.overview': 'Overview',
    'detail.comments': 'Comments',
    'detail.comments.empty': 'No comments yet',
    'detail.history': 'History',
    'detail.history.empty': 'Empty',
    'detail.viewer.close': 'Close',
    'detail.viewer.prev': 'Previous image',
    'detail.viewer.next': 'Next image',

    // 댓글 칸
    'comment.aim': 'Send to',
    'comment.write': 'Write a comment',
    'comment.send': 'Send',

    // 일정
    'gantt.label': 'Schedule',
    'gantt.today': 'Today',
    'gantt.readonly': 'View only',
    'gantt.readonly.note': 'Dragging bars to change dates comes in the next version',
    'gantt.head': 'Ticket',
    'gantt.rows': 'Tickets and schedule',
    'gantt.loading': 'Loading the schedule',
    'gantt.range.cut': 'Long period: showing {years} years',
    'gantt.legend.progress': 'Darker means more done',
    'gantt.legend.done': 'Done',
    'gantt.legend.late': 'Past due',

    // 담당별
    'people.label': 'People view',
    'people.loading': 'Loading people',
    'people.empty': 'Nothing assigned',

    // 보드 설정
    'settings.loading': 'Loading board settings',
  },
  rules: {
    mods: {},
    /* 'YYYY-MM-DD…' → 'Dec 5' */
    monthDay: iso => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}`,
    month: month => MONTHS[month - 1],
    weekdays: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
  },
};
