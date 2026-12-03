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
