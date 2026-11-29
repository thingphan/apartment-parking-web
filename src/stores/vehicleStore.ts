// 김명관 / 60220889
// vehicleStore — 주민 차량 조회, 등록, 삭제
import { prisma } from '../db.js';
import type { Prisma } from '../generated/prisma/client.js';
import { lockVehicle } from './parkingLock.js';
import { TX_OPTIONS } from './transaction.js';
import { ConflictError } from '../utils/conflict.js';

export const IN_USE_MESSAGE = '진행 중인 이중주차에 연결된 차량은 삭제할 수 없음';

export function findByOwner(ownerId: number) {
  return prisma.vehicle.findMany({ where: { ownerId }, orderBy: { id: 'asc' } });
}

export function findById(id: number) {
  return prisma.vehicle.findUnique({ where: { id } });
}

// 같은 단지에 등록된 차량 중 번호가 일치하는 차량 — 고유① 차량번호 대조
export function findByPlates(complexId: number, plates: string[]) {
  return prisma.vehicle.findMany({
    where: { complexId, plate: { in: plates } },
    select: { id: true, plate: true, ownerId: true },
  });
}

// 같은 단지에 같은 번호가 있으면 복합 고유 제약 위반(P2002) → 409
export function create(data: { plate: string; ownerId: number; complexId: number }) {
  return prisma.vehicle.create({ data });
}

// 이중주차를 했거나 막혀 있는 상태가 아직 끝나지 않았는지 확인
export async function hasActiveDoubleParking(
  vehicleId: number, db: Prisma.TransactionClient = prisma,
): Promise<boolean> {
  const count = await db.doubleParking.count({
    where: {
      status: 'ACTIVE',
      OR: [
        { vehicleId },
        { targets: { some: { blockedVehicleId: vehicleId } } },
      ],
    },
  });
  return count > 0;
}

// 차량 행을 잠그고 다시 확인한 뒤 삭제 — 같은 순간의 이중주차 등록이 함께 지워지지 않게 함
export async function remove(id: number): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await lockVehicle(tx, id);
    if (await hasActiveDoubleParking(id, tx)) throw new ConflictError(IN_USE_MESSAGE);
    await tx.vehicle.delete({ where: { id } });
  }, TX_OPTIONS);
}
