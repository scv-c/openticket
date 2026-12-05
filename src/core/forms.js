// 칸 값의 꼴(규격 Ⅳ-3 의 값의 꼴). 티켓 · 댓글 파일에서 읽은 값과 API 로 들어온 값을 같은 잣대로 봄.
// 꼴이 틀린 값은 화면과 명령으로 내보내지 않음: 파일이면 그 파일을 깨진 것(broken_file)으로, API 면 invalid_field 로
// 날짜: YYYY-MM-DD 이고 달력에 있는 날(02-30 같은 것은 틀림), 해는 1970~2200(일정을 그릴 때 기간이 터무니없이 길어지지 않게)
export const isDay = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '1970-01-01' || value > '2200-12-31') return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
};
// 시각: ISO 8601, 초까지에 시차(+09:00 · Z)이고 날짜로 읽히는 값(13월 같은 것은 틀림). 손으로 적은 소수 초도 받음
export const isStamp = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/.test(value)
  && !Number.isNaN(Date.parse(value));
export const isTicketId = (value) => typeof value === 'string' && /^[MT]-\d+$/.test(value);
// 1 이상의 정수: 댓글 · 그림 번호, 답글이 가리키는 번호
export const isCount = (value) => Number.isInteger(value) && value > 0;
// 대화 번호(세션)의 꼴: 글자 · 숫자로 시작하고 글자 · 숫자 · . _ : - 로 128자까지. 쓰기로 안 대화로 적는 번호, 보내는 봉투 · 환경 변수에 싣는 번호,
// 명령이 환경 변수에서 읽는 번호가 모두 이 검사를 거침(셸 · 명령 줄에 섞여도 다른 뜻이 되지 않는 글자만)
export const isSessionId = (value) => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);

// 홀로 안 보이는 글자(정규식 글자 묶음의 안쪽): 서식 문자(폭 없는 · 방향을 바꾸는 · 꼬리표 글자), 짝 없는 대리 · 사용자 정의 글자,
// 글자 잇기 U+034F, 한글 채움 글자, 크메르 모음 둘, 점자 빈칸, 변형 선택자(그림 글자에 붙는 U+FE0F 는 뺌)
export const HIDDEN = '\\p{Cf}\\p{Cs}\\p{Co}\\u034F\\u115F\\u1160\\u17B4\\u17B5\\u2800\\u3164\\uFE00-\\uFE0E\\uFFA0\\u{E0100}-\\u{E01EF}';
// 한 줄 글에 못 넣는 글자: 조절 문자(줄바꿈 포함), 줄 · 문단 나눔, 홀로 안 보이는 글자
export const UNSAFE = new RegExp(`[\\p{Cc}\\p{Zl}\\p{Zp}${HIDDEN}]`, 'u');

/**
 * 줄에 그대로 실어도 되는 번호(참여자 · 역할): 글자 · 숫자 · '_' · '-' 로 된 한 낱말, 64자까지(손으로 적은 옛 번호의 대문자 · 한글도).
 * @param {*} value
 * @returns {boolean}
 */
export const isId = (value) => typeof value === 'string' && /^[\p{L}\p{N}_-]{1,64}$/u.test(value);

/**
 * 한 낱말 값(참여자 · 상태 칸 · 단계의 번호, 고른 선택지): 빈칸 없이 64자까지.
 * 손으로 적은 옛 번호(대문자, 한글 등)도 받되, 화면의 속성 · style 에 들어가도 틀이 깨지지 않게 꺾쇠 · 따옴표 · & · 역슬래시는 안 받음.
 * 조절 글자 · 안 보이는 글자(UNSAFE)도 안 받음.
 * @param {*} value
 * @returns {boolean}
 */
export const isWord = (value) => typeof value === 'string' && /^[^\s"'`<>&\\]{1,64}$/.test(value) && !UNSAFE.test(value);
