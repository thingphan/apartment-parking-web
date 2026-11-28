// 김명관 / 60220889
// vehicleStore — 주민 차량 조회, 등록, 삭제
import { prisma } from '../db.js';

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
export async function hasActiveDoubleParking(vehicleId: number): Promise<boolean> {
  const count = await prisma.doubleParking.count({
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

export async function remove(id: number): Promise<void> {
  await prisma.vehicle.delete({ where: { id } });
}
