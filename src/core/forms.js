// 칸 값의 꼴(규격 Ⅳ-3 의 값의 꼴). 티켓 · 댓글 파일에서 읽은 값과 API 로 들어온 값을 같은 잣대로 봄.
// 꼴이 틀린 값은 화면과 명령으로 내보내지 않음: 파일이면 그 파일을 깨진 것(broken_file)으로, API 면 invalid_field 로
export const isDay = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
// 시각: ISO 8601, 초까지에 시차(+09:00 · Z). 손으로 적은 소수 초도 받음
export const isStamp = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/.test(value);
export const isTicketId = (value) => typeof value === 'string' && /^[MT]-\d+$/.test(value);
// 1 이상의 정수: 댓글 · 그림 번호, 답글이 가리키는 번호
export const isCount = (value) => Number.isInteger(value) && value > 0;

/**
 * 한 낱말 값(참여자 · 상태 칸 · 단계의 번호, 고른 선택지): 빈칸 없이 64자까지.
 * 손으로 적은 옛 번호(대문자, 한글 등)도 받되, 화면의 속성 · style 에 들어가도 틀이 깨지지 않게 꺾쇠 · 따옴표 · & · 역슬래시는 안 받음.
 * @param {*} value
 * @returns {boolean}
 */
export const isWord = (value) => typeof value === 'string' && /^[^\s"'`<>&\\]{1,64}$/.test(value);
