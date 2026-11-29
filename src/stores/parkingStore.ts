// 김명관 / 60220889
// parkingStore — 고유④ 주차 집계 기준, 입·출차 기록, 여유 면수
import { prisma } from '../db.js';
import { calcAvailability } from '../utils/availability.js';
import type { LogType } from '../types.js';
import { lockBaseline } from './parkingLock.js';
import { TX_OPTIONS } from './transaction.js';
import { ConflictError } from '../utils/conflict.js';

export const NO_VEHICLE_MESSAGE = '추정 차량 수가 0이라 출차를 기록할 수 없음';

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
  const data = { baselineId, type, occurredAt };
  if (type === 'IN') return prisma.entryExitLog.create({ data });
  // 출차는 추정 차량 수가 음수가 되면 안 되므로, 집계 기준을 잠그고 남은 수를 다시 확인한 뒤 저장
  return prisma.$transaction(async (tx) => {
    await lockBaseline(tx, baselineId);
    const baseline = await tx.countBaseline.findUniqueOrThrow({ where: { id: baselineId } });
    const period = { gte: baseline.startedAt };
    const inCount = await tx.entryExitLog.count({ where: { baselineId, type: 'IN', occurredAt: period } });
    const outCount = await tx.entryExitLog.count({ where: { baselineId, type: 'OUT', occurredAt: period } });
    if (baseline.vehicleCount + inCount - outCount <= 0) throw new ConflictError(NO_VEHICLE_MESSAGE);
    return tx.entryExitLog.create({ data });
  }, TX_OPTIONS);
}

export function createBaseline(complexId: number, vehicleCount: number, startedAt: Date) {
  return prisma.countBaseline.create({ data: { complexId, vehicleCount, startedAt } });
}
