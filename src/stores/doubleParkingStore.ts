// 김명관 / 60220889
// doubleParkingStore — 이중주차 등록, 대상, 상태 변경 (관련 알림을 함께 저장)
import { prisma } from '../db.js';
import type { Prisma } from '../generated/prisma/client.js';
import * as notifications from './notificationStore.js';
import { TX_OPTIONS } from './transaction.js';
import { doubleParked, moved, timeChanged, moveReminder } from '../utils/notifyText.js';
import { OPEN_REQUEST_STATUSES } from '../types.js';
import { lockActiveParking, lockVehicle } from './parkingLock.js';
import { ConflictError } from '../utils/conflict.js';
import { publish } from '../utils/notificationHub.js';

// 상세 응답에 필요한 관계 — 이중주차한 차량, 막힌 차량과 소유주, 대상별 이동 요청
const detailInclude = {
  vehicle: { select: { id: true, plate: true, ownerId: true } },
  targets: {
    orderBy: { id: 'asc' },
    include: {
      blockedVehicle: {
        select: { id: true, plate: true, ownerId: true, owner: { select: { name: true } } },
      },
      moveRequests: { orderBy: { id: 'desc' } },
    },
  },
} satisfies Prisma.DoubleParkingInclude;

export function findDetail(id: number) {
  return prisma.doubleParking.findUnique({ where: { id }, include: detailInclude });
}

export async function hasActiveByVehicle(vehicleId: number): Promise<boolean> {
  return await prisma.doubleParking.count({ where: { vehicleId, status: 'ACTIVE' } }) > 0;
}

// 고유① — 이중주차 1건 + 대상(막힌 차량마다 1건) + 막힌 차량 소유주 알림
// 한 트랜잭션으로 저장하여 "알림 없는 이중주차" 같은 불완전한 데이터가 남지 않게 함
export async function createWithTargets(input: {
  vehicle: { id: number; plate: string };
  blockedVehicles: { id: number; plate: string; ownerId: number }[];
  expectedMoveAt: Date;
  locationMemo: string | null;
}) {
  const id = await prisma.$transaction(async (tx) => {
    // 같은 차량의 등록이 동시에 들어와도 하나만 저장 — Controller의 확인 뒤에 끼어든 요청을 여기서 거부
    // 막힌 차량까지 잠가, 등록 도중 관련 차량이 삭제되지 않게 함 (id 순서로 잠가 교착 방지)
    const vehicleIds = [input.vehicle.id, ...input.blockedVehicles.map((v) => v.id)].sort((a, b) => a - b);
    for (const vehicleId of vehicleIds) await lockVehicle(tx, vehicleId);
    if (await tx.doubleParking.count({ where: { vehicleId: input.vehicle.id, status: 'ACTIVE' } })) {
      throw new ConflictError('이미 이동 완료되지 않은 이중주차가 있음');
    }
    const created = await tx.doubleParking.create({
      data: {
        vehicleId: input.vehicle.id,
        expectedMoveAt: input.expectedMoveAt,
        locationMemo: input.locationMemo,
      },
    });
    // 입력한 순서대로 대상 id가 부여되도록 하나씩 생성
    for (const blocked of input.blockedVehicles) {
      await tx.doubleParkingTarget.create({
        data: { doubleParkingId: created.id, blockedVehicleId: blocked.id },
      });
    }
    // 막힌 차량마다 소유주에게 알림 1건
    await notifications.createMany(tx, input.blockedVehicles.map((blocked) => ({
      userId: blocked.ownerId,
      type: 'DOUBLE_PARKED' as const,
      message: doubleParked(
        input.vehicle.plate, blocked.plate, input.expectedMoveAt, input.locationMemo,
      ),
      doubleParkingId: created.id,
    })));
    return created.id;
  }, TX_OPTIONS);
  publish(input.blockedVehicles.map((v) => v.ownerId));   // 저장이 끝난 뒤 막힌 차주의 화면에 신호

  return findDetail(id);
}

// 내가 이중주차한 목록 — 진행 중(ACTIVE)이 먼저, 그 안에서는 최신순
export function findByParker(ownerId: number) {
  return prisma.doubleParking.findMany({
    where: { vehicle: { ownerId } },
    orderBy: [{ status: 'asc' }, { id: 'desc' }],
    include: detailInclude,
  });
}

// 관리사무소 전용: 같은 단지의 진행 중 건만, 이동 예정 시각순.
export function findActiveForComplex(complexId: number) {
  return prisma.doubleParking.findMany({
    where: { status: 'ACTIVE', vehicle: { complexId } },
    orderBy: [{ expectedMoveAt: 'asc' }, { id: 'asc' }],
    include: {
      ...detailInclude,
      vehicle: { select: { id: true, plate: true, ownerId: true, owner: { select: { name: true } } } },
    },
  });
}

export const REMINDER_COOLDOWN_MS = 5 * 60_000;

// 이중주차 행을 잠근 뒤 확인·발송하여 여러 차주의 동시 재알림도 5분에 한 번으로 제한.
export async function remind(input: { doubleParkingId: number; parkerId: number; blockedPlate: string }) {
  const result = await prisma.$transaction(async (tx) => {
    const parking = await lockActiveParking(tx, input.doubleParkingId);
    const now = new Date();
    if (parking.expectedMoveAt > now) return { status: 'not-overdue' as const };
    const latest = await tx.notification.findFirst({
      where: { doubleParkingId: input.doubleParkingId, type: 'MOVE_REMINDER', userId: input.parkerId },
      orderBy: { createdAt: 'desc' },
    });
    if (latest && now.getTime() - latest.createdAt.getTime() < REMINDER_COOLDOWN_MS) {
      return { status: 'cooldown' as const, retryAt: new Date(latest.createdAt.getTime() + REMINDER_COOLDOWN_MS) };
    }
    await notifications.createMany(tx, [{
      userId: input.parkerId, type: 'MOVE_REMINDER', message: moveReminder(input.blockedPlate),
      doubleParkingId: input.doubleParkingId,
    }]);
    return { status: 'sent' as const, retryAt: new Date(now.getTime() + REMINDER_COOLDOWN_MS) };
  }, TX_OPTIONS);
  if (result.status === 'sent') publish([input.parkerId]);
  return result;
}

// 내 차량 차단 현황 — 아직 이동 완료되지 않은 것만
export function findBlockedByOwner(ownerId: number) {
  return prisma.doubleParkingTarget.findMany({
    where: { blockedVehicle: { ownerId }, doubleParking: { status: 'ACTIVE' } },
    orderBy: { id: 'desc' },
    include: {
      blockedVehicle: { select: { id: true, plate: true } },
      doubleParking: { include: { vehicle: { select: { id: true, plate: true } } } },
      moveRequests: { orderBy: { id: 'desc' }, take: 1 },   // 최근 요청 상태 표시용
    },
  });
}

export function findTargetById(id: number) {
  return prisma.doubleParkingTarget.findUnique({
    where: { id },
    include: {
      blockedVehicle: { select: { id: true, plate: true, ownerId: true } },
      doubleParking: {
        include: { vehicle: { select: { id: true, plate: true, ownerId: true } } },
      },
      moveRequests: { orderBy: { id: 'desc' } },
    },
  });
}

// 같은 사람이 막힌 차량을 여러 대 가진 경우에도 알림은 한 번만 보내기 위한 중복 제거
export function uniqueOwnerIds(
  targets: { blockedVehicle: { ownerId: number } }[],
): number[] {
  return [...new Set(targets.map((t) => t.blockedVehicle.ownerId))];
}

// 이동 예정 시각을 바꾸고 막힌 차량 소유주에게 새 시각을 알림
// excludeUserId — 방금 합의한 요청자는 별도 알림을 받으므로 제외
export async function changeMoveTime(
  tx: Prisma.TransactionClient,
  input: {
    doubleParkingId: number; parkerPlate: string; ownerIds: number[];
    newTime: Date; excludeUserId?: number;
  },
): Promise<void> {
  await tx.doubleParking.update({
    where: { id: input.doubleParkingId },
    data: { expectedMoveAt: input.newTime },
  });
  await notifications.createMany(tx, input.ownerIds
    .filter((userId) => userId !== input.excludeUserId)
    .map((userId) => ({
      userId,
      type: 'TIME_CHANGED' as const,
      message: timeChanged(input.parkerPlate, input.newTime),
      doubleParkingId: input.doubleParkingId,
    })));
}

// 차주가 직접 수정 — 시각이 전달되면 막힌 차주 모두에게 알림
export async function update(
  id: number,
  changes: { expectedMoveAt?: Date; locationMemo?: string | null },
  notice: { parkerPlate: string; ownerIds: number[] },
) {
  await prisma.$transaction(async (tx) => {
    await lockActiveParking(tx, id);
    if (changes.locationMemo !== undefined) {
      await tx.doubleParking.update({
        where: { id }, data: { locationMemo: changes.locationMemo },
      });
    }
    if (changes.expectedMoveAt !== undefined) {
      await changeMoveTime(tx, {
        doubleParkingId: id, newTime: changes.expectedMoveAt, ...notice,
      });
    }
  }, TX_OPTIONS);
  if (changes.expectedMoveAt !== undefined) publish(notice.ownerIds);
  return findDetail(id);
}

// 이동 완료 — 상태 변경, 진행 중 요청 종료, 알림을 한 번에 처리
export async function complete(
  id: number, notice: { parkerPlate: string; ownerIds: number[] },
) {
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await lockActiveParking(tx, id);
    await tx.doubleParking.update({
      where: { id }, data: { status: 'COMPLETED', completedAt: now },
    });
    // 차량이 이동했으므로 응답을 기다리던 요청은 모두 종료
    await tx.moveRequest.updateMany({
      where: { target: { doubleParkingId: id }, status: { in: OPEN_REQUEST_STATUSES } },
      data: { status: 'CLOSED', respondedAt: now },
    });
    await notifications.createMany(tx, notice.ownerIds.map((userId) => ({
      userId,
      type: 'MOVED' as const,
      message: moved(notice.parkerPlate),
      doubleParkingId: id,
    })));
  }, TX_OPTIONS);
  publish(notice.ownerIds);
  return findDetail(id);
}
