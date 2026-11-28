// 김명관 / 60220889
// parkingStore — 고유④ 주차 집계 기준, 입·출차 기록, 여유 면수
import { prisma } from '../db.js';
import { calcAvailability } from '../utils/availability.js';
import type { LogType } from '../types.js';

// 단지의 가장 최근 집계 기준
export function findLatestBaseline(complexId: number) {
  return prisma.countBaseline.findFirst({
    where: { complexId },
    orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
  });
}

// 최신 기준으로 추정 여유 면수를 계산 — 집계 기준이 없으면 null
export async function getAvailability(complexId: number, now: Date) {
  const baseline = await findLatestBaseline(complexId);
  if (!baseline) return null;

  // 집계 시작 시각 이후, 현재까지의 기록만 사용
  const period = { gte: baseline.startedAt, lte: now };
  const [complex, inCount, outCount, total, closed] = await Promise.all([
    prisma.complex.findUnique({ where: { id: complexId } }),
    prisma.entryExitLog.count({
      where: { baselineId: baseline.id, type: 'IN', occurredAt: period },
    }),
    prisma.entryExitLog.count({
      where: { baselineId: baseline.id, type: 'OUT', occurredAt: period },
    }),
    prisma.parkingZone.aggregate({ where: { complexId }, _sum: { spaceCount: true } }),
    // 지금 통제 중인 구역의 면수 (참고 표시용 — 여유 면수 계산에는 사용하지 않음)
    prisma.parkingZone.aggregate({
      where: { complexId, closures: { some: { startAt: { lte: now }, endAt: { gt: now } } } },
      _sum: { spaceCount: true },
    }),
  ]);

  const totalSpaces = total._sum.spaceCount ?? 0;
  const result = calcAvailability({
    totalSpaces, baselineCount: baseline.vehicleCount, inCount, outCount,
  });

  return {
    baselineId: baseline.id,
    complexName: complex?.name ?? '',
    totalSpaces,
    closedSpacesNow: closed._sum.spaceCount ?? 0,
    baselineStartedAt: baseline.startedAt,
    baselineCount: baseline.vehicleCount,
    inCount,
    outCount,
    ...result,
    calculatedAt: now,
  };
}

export function createLog(baselineId: number, type: LogType, occurredAt: Date) {
  return prisma.entryExitLog.create({ data: { baselineId, type, occurredAt } });
}

export function createBaseline(complexId: number, vehicleCount: number, startedAt: Date) {
  return prisma.countBaseline.create({ data: { complexId, vehicleCount, startedAt } });
}
