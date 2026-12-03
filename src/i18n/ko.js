// 한국어 글(열쇠 → 글)과 규칙. 열쇠는 '자리.무엇[.경우]', 값이 끼는 자리는 {이름} · {이름:꾸밈}(src/i18n.js).
// 수에 따라 글이 갈리면 값을 { one, other } 로(한국어는 늘 other 라 한 줄 글로 둠)

// 끝 글자의 받침 번호(0 없음, 8 ㄹ). 한글이 아니면 받침 없음으로 셈("AI가")
const final = (word) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code < 11172 ? code % 28 : 0;
};
const particle = (withFinal, without) => (word) => (final(word) ? withFinal : without);

export default {
  text: {
    // 두 쪽(화면 · 서버)에 같은 낱말: 새 보드의 칸 · 단계 이름
    'word.status.todo': '할 일',
    'word.status.doing': '진행 중',
    'word.status.review': '확인 필요',
    'word.status.done': '끝남',
    'word.level.milestone': '마일스톤',
    // 설정의 기본 이름: 사람, 참여자 칸이 없는 옛 설정 · 시연 보드의 역할 넷
    'config.person.me': '나',
    'config.role.plan': '기획자',
    'config.role.web': '웹 개발자',
    'config.role.server': '서버 개발자',
    'config.role.legal': '법무',
    // 보드 점검
    'doctor.langUnknown': '모르는 언어: {lang}. 영어로 보여요',
    'doctor.eventLine': '{line}째 줄: {why}',
    // 파일을 읽을 때의 꼴: 설정의 틀린 칸은 기본값으로, 틀린 기록 줄은 깨진 줄로
    'config.fieldDefault': '{field} 칸을 기본값으로 읽음: {problem}',
    'config.notObject': '객체여야 함',
    'config.notWritten': 'config.json 의 {field} 칸이 틀려 설정을 쓰지 않음(먼저 그 칸을 고쳐 주세요): {problem}',
    'event.why.json': 'JSON 이 아님',
    'event.why.notObject': '객체가 아님',
    'event.why.seq': 'seq 는 앞 줄보다 큰 정수(2^31 미만)',
    'event.why.field': '{field} 칸의 꼴이 틀림',
    'event.brokenLines': '깨진 기록 줄 {n}개(events.jsonl {lines}째 줄): 전달과 셈에서 뺌 · 자세히: openticket doctor',
    'err.file.selfParent': '{path}: 상위가 자기 자신',
    'err.file.commentOrder': '댓글 번호가 앞 댓글보다 크지 않음(#{before} 다음에 #{n})',
    'err.board.outside': '보드 폴더({path})가 이 프로젝트 밖을 가리키는 링크라 읽지도 쓰지도 않음. 그 보드를 쓰려면 --board 로 그 자리를 직접 주세요',
    // 들어온 길: 파일에 있던 글(이 컴퓨터의 화면 · 명령에서 받지 않은 기록 · 댓글)을 알리는 줄. 'openticket file:' 은 AI 가 알아보는 열쇠라 옮기지 않음
    'wait.fromFile': 'openticket file: 파일에 있던 기록 {n}건({seqs}) · 이 컴퓨터의 화면 · 명령에서 받은 글이 아니라 사람의 말로 전하지 않음 · 보기: openticket events --since {since}',
    'cli.turnFromFile': 'openticket file: 파일에 있던 댓글 {n}건({ids}) · 이 컴퓨터의 화면 · 명령에서 받은 글이 아니라 차례로 치지 않음 · 보기: openticket show {tickets}',
    'cli.showFromFile': 'openticket file: 이 가운데 파일에 있던 댓글 {n}건({ns}) · 이 컴퓨터의 화면 · 명령에서 받은 글이 아님',
    'event.fromFile': 'openticket file: 이 가운데 파일에 있던 기록 {n}건({seqs}) · 이 컴퓨터의 화면 · 명령에서 받은 글이 아님',
    // 훅 글의 규칙 줄: 정해진 글만(칸 이름 같은 보드의 글은 지금 줄에만). 올리는 곳은 사람 확인 칸이 있으면 그 칸, 없으면 끝남 칸
    'hook.ruleReview': '규칙: 사용자의 이번 말이 업무 지시(만들기 · 고치기 · 조사 · 검토 같은 할 일)면 openticket list 로 그 일의 티켓을 찾고, 없으면 만들고, 하는 동안 진행을 남기고, 끝나면 근거를 채워 사람 확인 칸으로 올림. 물음이나 잡담이면 티켓을 만들지 않음',
    'hook.ruleDone': '규칙: 사용자의 이번 말이 업무 지시(만들기 · 고치기 · 조사 · 검토 같은 할 일)면 openticket list 로 그 일의 티켓을 찾고, 없으면 만들고, 하는 동안 진행을 남기고, 끝나면 근거를 채워 끝남 칸으로 올림. 물음이나 잡담이면 티켓을 만들지 않음',
    'hook.fromFile': '파일에 있던 글 {n}건(전하지 않음)',
    'people.fromFile': '파일에 있던 글 {n}건',
    // 역할 줄 · 훅 글의 역할 정의 · 하는 일: 이 컴퓨터의 화면 · 명령에서 저장한 값만 싣고, 아니면 그 역할마다 이 한 줄(빠진 칸만 말함: 둘 다 · 역할 정의만 · 하는 일만).
    // 같은 값을 다시 저장하면 그 뒤로 실림
    'people.notesFromFile': 'openticket file: {role} 의 역할 정의 · 하는 일은 이 컴퓨터의 화면 · 명령에서 저장한 값이 아니라 싣지 않음 · 보기: openticket people',
    'people.harnessFromFile': 'openticket file: {role} 의 역할 정의는 이 컴퓨터의 화면 · 명령에서 저장한 값이 아니라 싣지 않음 · 보기: openticket people',
    'people.aboutFromFile': 'openticket file: {role} 의 하는 일은 이 컴퓨터의 화면 · 명령에서 저장한 값이 아니라 싣지 않음 · 보기: openticket people',
    'people.keptAbout': '다시 저장함: {who}의 하는 일(값은 그대로). 이제 듣기 시작할 때의 역할 줄 · 훅 글에 실려요',
    'people.keptHarness': '다시 저장함: {who}의 역할 정의(값은 그대로). 이제 듣기 시작할 때의 역할 줄 · 훅 글에 실려요',
    'event.keptAbout': '하는 일 다시 저장 {who}',
    'event.keptHarness': '역할 정의 다시 저장 {who}',
    'cli.runClaimed': 'openticket: 이 컴퓨터의 표시가 없는 run/ 이라(받은 보드, 또는 판을 올린 뒤 처음) 듣는 대화 · 읽은 데 · 가리키기 · 서버 표를 비우고 새로 시작함. 이미 파일에 있던 기록 {events}건 · 댓글 {comments}건은 사람의 말로 전하지 않음(보기는 그대로)',
    // init 과 점검: 프로젝트의 .claude/ 에 이미 있는 항목이 이 도구가 까는 것과 다름(고치지 않음), 보드 폴더의 .gitignore
    'init.skillDiffers': '스킬이 이미 있으나 이 도구의 것과 다름(고치지 않음): {path} · {what}',
    'init.previewDiffers': '미리보기 설정의 openticket 항목이 이 도구의 것과 다름(고치지 않음): {path} · {what}',
    'init.hookDiffers': '훅이 이 도구의 것과 다름(고치지 않음): {path} · {what}',
    'init.differs.files': '다른 파일 {names}',
    'init.differs.link': '폴더가 아님(링크 등)',
    'init.differs.executable': '실행 파일 {value}',
    'init.differs.args': '인자 {value}',
    'init.differs.keys': '더 적힌 칸 {keys}',
    'init.differs.command': '명령 {value}',
    'doctor.claudeDiffers': '이 도구가 까는 것과 다름(고치지 않음): {what}',
    'doctor.gitignore': '{lines} 줄이 없음: 이 컴퓨터에만 둘 것이 커밋에 실릴 수 있음',
    'doctor.gitignoreNegated': '되돌리는 줄 {lines} 이 있음: 이 컴퓨터에만 둘 것이 커밋에 실릴 수 있음',
    'doctor.tracked': 'git 이 이미 따라가는 파일 {paths}: .gitignore 줄로는 빠지지 않음(git rm --cached 로 빼 주세요)',
    'init.differs.entry': '{n}번째 항목의 {what}',
    // 그리기: 일정의 기간이 길어 잘라 그림
    'draw.ganttClipped': '기간이 길어 {from} ~ {to}({days}일)만 그림 · 전체 {allFrom} ~ {allTo}({all}일)',
    'draw.fromFile': '파일에 있던 글',
    // 옮길 재료(survey): 받은 프로젝트의 git 설정에 이 도구가 모르는 칸(명령 · 다른 폴더를 부를 수 있는 칸)이 있으면 git 을 부르지 않음
    'survey.gitSkipped': '== git: 이 저장소의 설정(.git/config)에 이 도구가 모르는 칸이 있어 git 을 부르지 않음: {names} ==',
    'survey.gitUnreadable': '== git: 이 저장소의 설정(.git/config)을 읽지 못해 git 을 부르지 않음 ==',
    // 오류
    'err.file.notRegular': '보통 파일이 아니라 읽지 않음: {path}',
  },
  rules: {
    // 조사: 앞 낱말의 받침에 맞춰 고름. 으로/로 는 ㄹ 받침이면 로
    mods: {
      '이/가': particle('이', '가'),
      '을/를': particle('을', '를'),
      '은/는': particle('은', '는'),
      '과/와': particle('과', '와'),
      '으로/로': (word) => (final(word) && final(word) !== 8 ? '으로' : '로'),
    },
  },
};
