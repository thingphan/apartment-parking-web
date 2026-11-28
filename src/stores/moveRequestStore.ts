// 김명관 / 60220889
// moveRequestStore — 고유② 이동 요청과 응답 (상태 변경과 알림을 한 트랜잭션으로 처리)
import { prisma } from '../db.js';
import * as notifications from './notificationStore.js';
import { changeMoveTime, uniqueOwnerIds } from './doubleParkingStore.js';
import { TX_OPTIONS } from './transaction.js';
import {
  moveRequested, proposalAgreed, proposalDeclined, requestAccepted, timeProposed,
} from '../utils/notifyText.js';
import { OPEN_REQUEST_STATUSES } from '../types.js';

// 응답 처리에 필요한 정보 — 요청, 대상, 이중주차, 모든 막힌 차량의 소유주
export function findWithContext(id: number) {
  return prisma.moveRequest.findUnique({
    where: { id },
    include: {
      target: {
        include: {
          blockedVehicle: { select: { plate: true } },
          doubleParking: {
            include: {
              vehicle: { select: { plate: true, ownerId: true } },
              targets: {
                orderBy: { id: 'asc' },
                include: { blockedVehicle: { select: { ownerId: true } } },
              },
            },
          },
        },
      },
    },
  });
}

export type MoveRequestContext = NonNullable<Awaited<ReturnType<typeof findWithContext>>>;

export async function hasOpenRequest(targetId: number): Promise<boolean> {
  const count = await prisma.moveRequest.count({
    where: { targetId, status: { in: OPEN_REQUEST_STATUSES } },
  });
  return count > 0;
}

export function create(input: {
  targetId: number; requesterId: number; desiredAt: Date; message: string;
  doubleParkingId: number; parkerId: number; blockedPlate: string;
}) {
  return prisma.$transaction(async (tx) => {
    const created = await tx.moveRequest.create({
      data: {
        targetId: input.targetId,
        requesterId: input.requesterId,
        desiredAt: input.desiredAt,
        message: input.message,
      },
    });
    await notifications.createMany(tx, [{
      userId: input.parkerId,
      type: 'MOVE_REQUESTED',
      message: moveRequested(input.blockedPlate, input.desiredAt, input.message),
      doubleParkingId: input.doubleParkingId,
      moveRequestId: created.id,
    }]);
    return created;
  }, TX_OPTIONS);
}

// 이중주차 차주가 요청 수락 → 이동 예정 시각 = 희망 시각
export function accept(request: MoveRequestContext) {
  const { doubleParking } = request.target;
  return prisma.$transaction(async (tx) => {
    const updated = await tx.moveRequest.update({
      where: { id: request.id },
      data: { status: 'ACCEPTED', respondedAt: new Date() },
    });
    await notifications.createMany(tx, [{
      userId: request.requesterId,
      type: 'REQUEST_ACCEPTED',
      message: requestAccepted(doubleParking.vehicle.plate, request.desiredAt),
      doubleParkingId: doubleParking.id,
      moveRequestId: request.id,
    }]);
    // 함께 막혀 있는 다른 차주에게도 새 시각 안내
    await changeMoveTime(tx, {
      doubleParkingId: doubleParking.id,
      parkerPlate: doubleParking.vehicle.plate,
      ownerIds: uniqueOwnerIds(doubleParking.targets),
      newTime: request.desiredAt,
      excludeUserId: request.requesterId,
    });
    return updated;
  }, TX_OPTIONS);
}

// 이중주차 차주가 다른 시각 제안 → 요청자의 동의를 기다림 (예정 시각은 아직 그대로)
export function propose(request: MoveRequestContext, proposedAt: Date) {
  const { doubleParking } = request.target;
  return prisma.$transaction(async (tx) => {
    const updated = await tx.moveRequest.update({
      where: { id: request.id },
      data: { status: 'PROPOSED', proposedAt, respondedAt: new Date() },
    });
    await notifications.createMany(tx, [{
      userId: request.requesterId,
      type: 'TIME_PROPOSED',
      message: timeProposed(doubleParking.vehicle.plate, proposedAt),
      doubleParkingId: doubleParking.id,
      moveRequestId: request.id,
    }]);
    return updated;
  }, TX_OPTIONS);
}

// 요청자가 제안 시각에 동의 → 이동 예정 시각 = 제안 시각
export function agree(request: MoveRequestContext, proposedAt: Date) {
  const { doubleParking } = request.target;
  return prisma.$transaction(async (tx) => {
    const updated = await tx.moveRequest.update({
      where: { id: request.id },
      data: { status: 'AGREED', respondedAt: new Date() },
    });
    await notifications.createMany(tx, [{
      userId: doubleParking.vehicle.ownerId,
      type: 'PROPOSAL_AGREED',
      message: proposalAgreed(request.target.blockedVehicle.plate, proposedAt),
      doubleParkingId: doubleParking.id,
      moveRequestId: request.id,
    }]);
    await changeMoveTime(tx, {
      doubleParkingId: doubleParking.id,
      parkerPlate: doubleParking.vehicle.plate,
      ownerIds: uniqueOwnerIds(doubleParking.targets),
      newTime: proposedAt,
      excludeUserId: request.requesterId,
    });
    return updated;
  }, TX_OPTIONS);
}

// 요청자가 제안 거절 → 예정 시각은 바뀌지 않고, 새 요청을 다시 보낼 수 있음
export function decline(request: MoveRequestContext) {
  const { doubleParking } = request.target;
  return prisma.$transaction(async (tx) => {
    const updated = await tx.moveRequest.update({
      where: { id: request.id },
      data: { status: 'DECLINED', respondedAt: new Date() },
    });
    await notifications.createMany(tx, [{
      userId: doubleParking.vehicle.ownerId,
      type: 'PROPOSAL_DECLINED',
      message: proposalDeclined(request.target.blockedVehicle.plate),
      doubleParkingId: doubleParking.id,
      moveRequestId: request.id,
    }]);
    return updated;
  }, TX_OPTIONS);
}
