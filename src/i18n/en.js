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
    'doctor.eventLine': 'line {line}: {why}',
    'config.fieldDefault': 'field {field} read as the default: {problem}',
    'config.notObject': 'must be an object',
    'config.notWritten': 'config.json field {field} is wrong, settings not written (fix that field first): {problem}',
    'event.why.json': 'not JSON',
    'event.why.notObject': 'not an object',
    'event.why.seq': 'seq must be an integer greater than the line before (below 2^31)',
    'event.why.field': 'field {field} has the wrong shape',
    'event.brokenLines': '{n} broken record lines (events.jsonl lines {lines}): left out of delivery and counts · details: openticket doctor',
    'err.file.selfParent': '{path}: the parent is the ticket itself',
    'wait.fromFile': {
      one: 'openticket file: 1 record already in the files ({seqs}) · not received from the screen or commands on this computer, not passed on as a person\'s words · read: openticket events --since {since}',
      other: 'openticket file: {n} records already in the files ({seqs}) · not received from the screen or commands on this computer, not passed on as a person\'s words · read: openticket events --since {since}',
    },
    'cli.turnFromFile': {
      one: 'openticket file: 1 comment already in the files ({ids}) · not received from the screen or commands on this computer, not counted as a turn · read: openticket show {tickets}',
      other: 'openticket file: {n} comments already in the files ({ids}) · not received from the screen or commands on this computer, not counted as a turn · read: openticket show {tickets}',
    },
    'cli.showFromFile': 'openticket file: of these, comments already in the files: {n} ({ns}) · not received from the screen or commands on this computer',
    'event.fromFile': 'openticket file: of these, records already in the files: {n} ({seqs}) · not received from the screen or commands on this computer',
    'hook.fromFile': 'from the files {n} (not passed on)',
    'people.fromFile': 'from the files {n}',
    'cli.runClaimed': 'openticket: run/ has no mark of this computer (a received board, or the first run after an update), so the listening conversations, read positions, pointers and server note were cleared. Already in the files: records {events}, comments {comments}; these are not passed on as a person\'s words (still shown)',
    'survey.gitSkipped': '== git: the repository settings (.git/config) name commands, git not run: {names} ==',
    'err.file.notRegular': 'Not a regular file, not read: {path}',
  },
  // 영어는 꾸밈이 없음(이름 앞에 관사를 두지 않게 글을 지음)
  rules: { mods: {} },
};
