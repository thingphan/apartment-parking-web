// 김명관 / 60220889
// 시간 관련 함수 — DB는 UTC로 저장하고, 알림 문구와 날짜 검색은 한국 시간(KST) 기준

export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;

const KST_FORMAT = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Seoul',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

// 알림 문구용 표기 — 예) "12월 20일 09:00" (서버 위치와 관계없이 한국 시간)
export function formatKst(date: Date): string {
  const part = (type: string) => KST_FORMAT.formatToParts(date).find((p) => p.type === type)?.value ?? '';
  return `${part('month')}월 ${part('day')}일 ${part('hour')}:${part('minute')}`;
}

// 'YYYY-MM-DD' → 그날 00:00 KST 이상, 다음 날 00:00 KST 미만
export function kstDayRange(date: string): { start: Date; end: Date } {
  const start = new Date(`${date}T00:00:00+09:00`);
  return { start, end: new Date(start.getTime() + DAY_MS) };
}
