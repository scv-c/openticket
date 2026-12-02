// 시각 표기(규격 Ⅲ): 지역 시각 + 시차, 초까지. 예 2026-12-03T11:02:10+09:00
export function localStamp(date) {
  const offset = -date.getTimezoneOffset();
  const local = new Date(date.getTime() + offset * 60_000).toISOString().slice(0, 19);
  const sign = offset >= 0 ? '+' : '-';
  const pad = (n) => String(n).padStart(2, '0');
  return `${local}${sign}${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}`;
}
