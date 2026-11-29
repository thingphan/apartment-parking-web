// 김명관 / 60220889
// zoneStore — 주차 구역과 구역 통제 일정
import { prisma } from '../db.js';
import type { Prisma } from '../generated/prisma/client.js';
import { lockZone } from './parkingLock.js';
import { TX_OPTIONS } from './transaction.js';
import { ConflictError } from '../utils/conflict.js';

export const CLOSURE_OVERLAP_MESSAGE = '같은 시간대에 이미 통제 일정이 있음';

// 단지의 구역 목록 + 지금 진행 중인 통제
export function findZonesWithCurrentClosure(complexId: number, now: Date) {
  return prisma.parkingZone.findMany({
    where: { complexId },
    orderBy: { id: 'asc' },
    include: {
      closures: {
        where: { startAt: { lte: now }, endAt: { gt: now } },
        orderBy: { startAt: 'asc' },
      },
    },
  });
}

// 고유③ — 단지의 구역과, 방문 시간과 겹치는 통제만 조회
export function findZonesForGuide(complexId: number, startAt: Date, endAt: Date) {
  return prisma.parkingZone.findMany({
    where: { complexId },
    orderBy: { id: 'asc' },
    include: {
      closures: {
        where: { startAt: { lt: endAt }, endAt: { gt: startAt } },
        orderBy: { startAt: 'asc' },
      },
    },
  });
}

// 구역 상세 — 아직 끝나지 않은 통제 일정 포함
export function findById(id: number, now: Date) {
  return prisma.parkingZone.findUnique({
    where: { id },
    include: {
      closures: { where: { endAt: { gt: now } }, orderBy: { startAt: 'asc' } },
    },
  });
}

export function findClosuresByComplex(complexId: number) {
  return prisma.zoneClosure.findMany({
    where: { zone: { complexId } },
    orderBy: [{ startAt: 'desc' }, { id: 'desc' }],
    include: { zone: { select: { id: true, floor: true, name: true } } },
  });
}

export function findClosureById(id: number) {
  return prisma.zoneClosure.findUnique({
    where: { id },
    include: { zone: { select: { complexId: true } } },
  });
}

export async function hasClosureOverlap(
  zoneId: number, startAt: Date, endAt: Date, db: Prisma.TransactionClient = prisma,
): Promise<boolean> {
  const count = await db.zoneClosure.count({
    where: { zoneId, startAt: { lt: endAt }, endAt: { gt: startAt } },
  });
  return count > 0;
}

export function createClosure(data: {
  zoneId: number; startAt: Date; endAt: Date; reason: string;
}) {
  // 구역 행을 잠그고 다시 확인한 뒤 저장 — 동시 등록 중 하나만 성공
  return prisma.$transaction(async (tx) => {
    await lockZone(tx, data.zoneId);
    if (await hasClosureOverlap(data.zoneId, data.startAt, data.endAt, tx)) {
      throw new ConflictError(CLOSURE_OVERLAP_MESSAGE);
    }
    return tx.zoneClosure.create({ data });
  }, TX_OPTIONS);
}

export async function removeClosure(id: number): Promise<void> {
  await prisma.zoneClosure.delete({ where: { id } });
}
