// 김명관 / 60220889
// 입력 검증 함수 — 여러 Controller가 공통으로 사용

// 차량번호 형식: (선택) 지역명 2글자 + 숫자 2~3자리 + 한글 1글자 + 숫자 4자리
// 예) 12가3456, 123가4567, 서울12가3456
const PLATE_REGEX = /^(?:[가-힣]{2})?\d{2,3}[가-힣]\d{4}$/;

// 공백을 모두 제거해 "12가 3456"과 "12가3456"을 같은 번호로 취급 — 형식이 틀리면 null
export function normalizePlate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const plate = value.replace(/\s+/g, '');
  return PLATE_REGEX.test(plate) ? plate : null;
}

// ISO 8601 날짜-시각(시간대 포함) 문자열만 허용
// 시간대가 없으면 서버 환경에 따라 해석이 달라지므로 Z 또는 +09:00 표기를 요구
const DATE_TIME_REGEX =
  /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

export function parseDateTime(value: unknown): Date | null {
  if (typeof value !== 'string') return null;
  const matched = DATE_TIME_REGEX.exec(value);
  if (!matched || !isDateString(matched[1])) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

// 'YYYY-MM-DD' 형식이며 달력에 실제로 있는 날짜인지 확인 (2026-02-30은 거부)
export function isDateString(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

// 앞뒤 공백 제거 후 1~max자 문자열이면 반환, 아니면 null
export function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text.length >= 1 && text.length <= max ? text : null;
}

// 선택 입력 메모 — 생략하면 '', 문자열이 아니거나 max자를 넘으면 null
export function optionalText(value: unknown, max: number): string | null {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text.length <= max ? text : null;
}

export function isPositiveInt(value: unknown): value is number {
  // 2147483647은 PostgreSQL Int의 최댓값
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 2147483647;
}

// 요청 본문이 JSON 객체인지 확인 (없음 · null · 배열 제외)
export function isObjectBody(body: unknown): boolean {
  return typeof body === 'object' && body !== null && !Array.isArray(body);
}
