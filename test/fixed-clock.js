// 시험에서만: 명령 · 서버 프로세스의 시계를 고정(node --import 로 불러 씀). 인자 없는 new Date() 와 Date.now() 가 OPENTICKET_TEST_NOW 의 때.
// 날짜를 받는 new Date(x) 와 Date.parse 는 그대로
const NOW = Date.parse(process.env.OPENTICKET_TEST_NOW || '2026-12-03T11:30:00+09:00');
const RealDate = Date;

globalThis.Date = class extends RealDate {
  constructor(...args) {
    super(...(args.length ? args : [NOW]));
  }

  static now() {
    return NOW;
  }
};
