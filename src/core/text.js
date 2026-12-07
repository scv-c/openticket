import { HIDDEN, isId } from './forms.js';

// 밖으로 내보내는 글(명령 출력, 깨운 줄, 훅 글, 오류 글)을 다듬는 한 곳. 보드 · 프로젝트 파일에서 온 글이 줄을 새로 만들거나
// 터미널을 다루거나 안 보이는 글을 싣지 못하게 함: 줄을 가르는 글자(LF · CR · VT · FF · NEL · U+2028 · U+2029)는 한 줄 글에서 빈칸 하나,
// 여러 줄 글에서 줄바꿈 하나로. 그 밖의 조절 글자(ESC · BEL 등)는 보이는 글자(␛ · ␇ …, C1 은 �)로 바꾸고, 홀로 안 보이는 글자는 뺌
const BREAK = /\r\n|[\n\r\v\f\u0085\u2028\u2029]/;
const HIDDEN_ALL = new RegExp(`[${HIDDEN}]`, 'gu');
const CONTROL = /\p{Cc}/gu;
const shown = (ch) => {
  const code = ch.codePointAt(0);
  return code < 0x20 ? String.fromCodePoint(0x2400 + code) : code === 0x7f ? '␡' : '�';
};
// keep 은 그대로 둘 조절 글자(줄바꿈 · 탭)
const visible = (text, keep) => text.replace(HIDDEN_ALL, '').replace(CONTROL, (ch) => (keep.includes(ch) ? ch : shown(ch)));

/**
 * 한 줄로(깨운 줄, 물음 한 줄): 줄을 가르는 글자와 그 둘레의 빈칸을 빈칸 하나로, 탭은 빈칸으로, 조절 글자는 보이는 글자로, 안 보이는 글자는 뺌.
 * 줄마다 다듬어 이어 붙여 글 길이에 비례한 시간에 셈. 줄 안의 빈칸은 그대로 둠.
 * @param {*} text
 * @returns {string}
 */
export function oneLine(text) {
  const lines = String(text).split(BREAK);
  const last = lines.length - 1;
  const joined = last === 0 ? lines[0] : lines.map((line, i) => (i === 0 ? line.trimEnd() : i === last ? line.trimStart() : line.trim()))
    .filter((line, i) => line || i === 0 || i === last).join(' ');
  return visible(joined.replaceAll('\t', ' '), []);
}

/**
 * 여러 줄 글(댓글 글, 진행 · 막힌 점): 줄을 가르는 글자는 줄바꿈 하나로, 탭은 그대로, 그 밖의 조절 글자는 보이는 글자로, 안 보이는 글자는 뺌.
 * @param {*} text
 * @returns {string}
 */
export const blockText = (text) => visible(String(text).split(BREAK).join('\n'), ['\n', '\t']);

/**
 * 찍기 직전의 글 전체(마지막 거름): 줄바꿈(LF · CRLF)만 줄을 가르고 홀로 선 CR · U+2028 같은 다른 줄 나눔은 빈칸으로
 * (한 줄 칸에 섞여 든 것이 새 줄을 만들지 못하게). 탭은 그대로, 그 밖의 조절 글자는 보이는 글자로, 안 보이는 글자는 뺌.
 * @param {*} text
 * @returns {string}
 */
export const printText = (text) => visible(String(text).replace(/\r\n/g, '\n').replace(/[\r\v\f\u0085\u2028\u2029]/g, ' '), ['\n', '\t']);

/**
 * JSON 글 한 줄(명령의 --json 출력, 기다리기의 봉투 줄): 글 값 안의 DEL · C1 조절 글자, 줄 나눔(U+2028 · U+2029), 홀로 안 보이는 글자를 \u 꼴로 적음
 * (값은 그대로이고 보이게만. C0 조절 글자는 JSON.stringify 가 이미 \u 꼴로 적음).
 * @param {string} json JSON.stringify 의 답
 * @returns {string}
 */
const JSON_HIDDEN = new RegExp(`[\\u007f-\\u009f\\u2028\\u2029${HIDDEN}]`, 'gu');
export const jsonText = (json) => json.replace(JSON_HIDDEN, (ch) => Array.from(ch.split(''), (unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, '0')}`).join(''));

/**
 * 줄에 실을 짧은 글(이름, 칸 이름, 제목 토막, 오류 글에 되돌려 보이는 받은 값): oneLine 을 거쳐 빈칸류를 한 칸으로 펴고 앞뒤를 뗀 뒤
 * size 자까지(넘으면 끝을 …). 글이 아닌 값은 JSON 글로.
 * @param {*} value
 * @param {number} [size=Infinity] 글자 수(코드 포인트)
 * @returns {string}
 */
export const lineText = (value, size = Infinity) => {
  const line = [...oneLine(typeof value === 'string' ? value : JSON.stringify(value) ?? String(value)).replace(/\s+/g, ' ').trim()];
  return line.length > size ? `${line.slice(0, size - 1).join('')}…` : line.join('');
};

/**
 * 기록에 싣는 글 값(설정 바꿈의 목록 줄): size 자까지(넘으면 lineText 처럼 끝을 …). 다듬지 않아 한도 안이면 받은 값 그대로.
 * @param {string} text
 * @param {number} size 글자 수(코드 포인트)
 * @returns {string}
 */
export const cutText = (text, size) => {
  const chars = [...text];
  return chars.length > size ? `${chars.slice(0, size - 1).join('')}…` : text;
};

/**
 * 깨운 줄 · 역할 줄 · 훅 글에 싣는 보드 설정 · 티켓 파일의 이름 · 제목 · 칸 이름: lineText 로 size 자까지, 큰따옴표 꼴은 작은따옴표로,
 * 괄호는 전각 괄호로(사람의 말 꼴 `: "…" (ask: …)` 을 이 글로 지어내지 못하게. 파일의 값은 그대로).
 * 큰따옴표 꼴(QUOTES): 따옴표 부류(Pi · Pf)에서 홑 꼴(U+2018 · U+2019 · U+201B · U+2039 · U+203A)을 뺀 것 모두, 낮은 · 겹 프라임 꼴 큰따옴표,
 * 겹 프라임 · 겹 악센트 · 겹 아포스트로피 꼴의 변경 글자와 세 · 네 겹 프라임, 디토 · 게르샤임 · 겹 요드 · 니시바사 · 탁점, 장식 큰따옴표.
 * 홑 꼴은 바꾼 결과와 같은 꼴이라 그대로, 붙는 글자(결합 부호)는 앞 글자에 얹혀 그려지고 풀어 쓴 글(NFD)의 일부라 넣지 않음
 * @param {*} value
 * @param {number} size 글자 수(이름 · 칸 이름 12, 제목 40)
 * @returns {string}
 */
const QUOTES = new RegExp('["\\u00AB\\u00BB\\u02BA\\u02DD\\u02EE\\u02F5\\u02F6\\u05F2\\u05F4\\u1CD3\\u201C-\\u201F\\u2033\\u2034\\u2036\\u2037\\u2057\\u275D\\u275E\\u2760'
  + '\\u2E02-\\u2E05\\u2E09\\u2E0A\\u2E0C\\u2E0D\\u2E1C\\u2E1D\\u2E20\\u2E21\\u2E42\\u3003\\u301D-\\u301F\\u309B\\uFF02\\uFF9E\\u{1F676}-\\u{1F678}]', 'gu');
export const nameText = (value, size) => lineText(value, size).replace(QUOTES, "'").replaceAll('(', '\uFF08').replaceAll(')', '\uFF09');

/**
 * 크기 글(점검 · 그림 · 설정 바꿈의 한도): 1MB 아래는 KB 로 올림, 1MB 부터는 MB 소수 첫째 자리.
 * @param {number} bytes
 * @returns {string} '512KB' · '1.5MB'
 */
export const sizeText = (bytes) => (bytes >= 1024 * 1024 ? `${+(bytes / (1024 * 1024)).toFixed(1)}MB` : `${Math.ceil(bytes / 1024)}KB`);

/**
 * 줄에 실을 번호(참여자 · 역할): 번호 꼴(forms.js 의 isId)이면 그대로, 아니면 '-'(손으로 고친 설정의 번호가 줄의 다른 토막처럼 읽히지 않게).
 * @param {*} id
 * @returns {string}
 */
export const idText = (id) => (isId(id) ? id : '-');
