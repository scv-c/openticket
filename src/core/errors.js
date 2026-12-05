// 오류의 모양(규격 Ⅴ-5): 기계는 code 만 봄. code 마다 [HTTP 상태, 명령 종료 코드]
const CODES = {
  bad_request: [400, 2],
  invalid_field: [400, 1],
  invalid_dates: [400, 1],
  not_found: [404, 1],
  needs_confirm: [409, 3],
  broken_file: [409, 1],
  locked: [409, 1],
  role_removed: [409, 1],
  conflict: [409, 1],
  reason_required: [422, 1],
  level_not_allowed: [422, 1],
  leaf_level: [422, 1],
  spec_too_new: [503, 1],
  server_down: [503, 1],
  too_large: [413, 1],
  unsupported_type: [415, 1],
  internal: [500, 1],
};

export class OtError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.code = code;
    this.details = details;
  }

  get status() {
    return (CODES[this.code] ?? CODES.internal)[0];
  }

  get exitCode() {
    return (CODES[this.code] ?? CODES.internal)[1];
  }
}

/**
 * 오류를 던짐. 돌아오지 않음.
 * @param {string} code CODES 의 이름. 모르는 이름은 internal 처럼 HTTP 500 · 종료 1 로 나감
 * @param {string} message 사람이 읽는 한 줄(화면 팝업, 명령 출력에 그대로)
 * @param {object} [details={}] 코드마다 다른 덧붙임(예: invalid_field 의 field, needs_confirm 의 kinds · changes)
 * @returns {never}
 */
export function fail(code, message, details) {
  throw new OtError(code, message, details);
}
