// 김명관 / 60220889
// 고유③ 방문차량 구역 안내 — 방문 시간과 구역 통제 시간을 비교하는 순수 함수

export interface ClosureInfo { startAt: Date; endAt: Date; reason: string }

export interface ZoneWithClosures {
  id: number;
  floor: string;
  name: string;
  spaceCount: number;
  allowedType: string;
  closures: ClosureInfo[];
}

export function buildZoneGuide(zones: ZoneWithClosures[], startAt: Date, endAt: Date) {
  const available: Omit<ZoneWithClosures, 'closures'>[] = [];
  const restricted: ZoneWithClosures[] = [];

  for (const zone of zones) {
    // 규칙 1: 입주민 전용 구역은 방문차량 안내 대상에서 제외
    if (zone.allowedType === 'RESIDENT') continue;

    const { id, floor, name, spaceCount, allowedType } = zone;
    const info = { id, floor, name, spaceCount, allowedType };

    // 규칙 2: 통제 시간이 방문 시간과 조금이라도 겹치면 제한 (끝과 시작이 맞닿는 것은 겹침이 아님)
    const overlapping = zone.closures
      .filter((c) => c.startAt < endAt && c.endAt > startAt)
      .map((c) => ({ startAt: c.startAt, endAt: c.endAt, reason: c.reason }));

    // 규칙 3: 겹치는 통제가 없는 구역만 이용 가능
    if (overlapping.length > 0) restricted.push({ ...info, closures: overlapping });
    else available.push(info);
  }

  const message = available.length > 0
    ? `이용 가능한 구역 ${available.length}곳`
    : '방문 시간 동안 이용 가능한 구역이 없습니다. 관리사무소에 문의하세요.';

  return { startAt, endAt, available, restricted, message };
}
