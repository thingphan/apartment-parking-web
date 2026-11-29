// 김명관 / 60220889
// moveRequestStore — 고유② 이동 요청과 응답 (상태 변경과 알림을 한 트랜잭션으로 처리)
import { prisma } from '../db.js';
import type { Prisma } from '../generated/prisma/client.js';
import * as notifications from './notificationStore.js';
import { changeMoveTime, uniqueOwnerIds } from './doubleParkingStore.js';
import { TX_OPTIONS } from './transaction.js';
import {
  moveRequested, proposalAgreed, proposalDeclined, requestAccepted, timeProposed, requestCancelled,
} from '../utils/notifyText.js';
import { OPEN_REQUEST_STATUSES } from '../types.js';
import { lockActiveParking } from './parkingLock.js';
import { ConflictError } from '../utils/conflict.js';
import { publish } from '../utils/notificationHub.js';

async function transition(
  tx: Prisma.TransactionClient, request: MoveRequestContext,
  allowedStatuses: string[], data: Prisma.MoveRequestUpdateManyMutationInput,
  newTime?: Date, proposing = false,
) {
  const parking = await lockActiveParking(tx, request.target.doubleParking.id);
  if (newTime && (newTime.getTime() <= Date.now()
    || (proposing ? newTime >= parking.expectedMoveAt : newTime > parking.expectedMoveAt))) {
    throw new ConflictError('이동 시각이 바뀌었거나 지났습니다. 현재 정보를 확인해 주세요.');
  }
  const updated = await tx.moveRequest.updateMany({
    where: { id: request.id, status: { in: allowedStatuses } }, data,
  });
  if (!updated.count) throw new ConflictError('이미 처리되거나 취소된 이동 요청입니다.');
  return tx.moveRequest.findUniqueOrThrow({ where: { id: request.id } });
}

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

export async function create(input: {
  targetId: number; requesterId: number; desiredAt: Date; message: string;
  doubleParkingId: number; parkerId: number; blockedPlate: string;
}) {
  const result = await prisma.$transaction(async (tx) => {
    const parking = await lockActiveParking(tx, input.doubleParkingId);
    if (input.desiredAt.getTime() <= Date.now() || input.desiredAt >= parking.expectedMoveAt) {
      throw new ConflictError('이동 예정 시각이 바뀌었습니다. 현재 정보를 확인해 주세요.');
    }
    if (await tx.moveRequest.count({ where: { targetId: input.targetId, status: { in: OPEN_REQUEST_STATUSES } } })) {
      throw new ConflictError('처리 중인 이동 요청이 있습니다. 기존 요청을 먼저 확인해 주세요.');
    }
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
  publish([input.parkerId]);
  return result;
}

// 이중주차 차주가 요청 수락 → 이동 예정 시각 = 희망 시각
export async function accept(request: MoveRequestContext) {
  const { doubleParking } = request.target;
  const result = await prisma.$transaction(async (tx) => {
    const updated = await transition(tx, request, ['PENDING'],
      { status: 'ACCEPTED', respondedAt: new Date() }, request.desiredAt);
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
  publish([request.requesterId, ...uniqueOwnerIds(doubleParking.targets)]);
  return result;
}

// 이중주차 차주가 다른 시각 제안 → 요청자의 동의를 기다림 (예정 시각은 아직 그대로)
export async function propose(request: MoveRequestContext, proposedAt: Date) {
  const { doubleParking } = request.target;
  const result = await prisma.$transaction(async (tx) => {
    const updated = await transition(tx, request, ['PENDING'],
      { status: 'PROPOSED', proposedAt, respondedAt: new Date() }, proposedAt, true);
    await notifications.createMany(tx, [{
      userId: request.requesterId,
      type: 'TIME_PROPOSED',
      message: timeProposed(doubleParking.vehicle.plate, proposedAt),
      doubleParkingId: doubleParking.id,
      moveRequestId: request.id,
    }]);
    return updated;
  }, TX_OPTIONS);
  publish([request.requesterId]);
  return result;
}

// 요청자가 제안 시각에 동의 → 이동 예정 시각 = 제안 시각
export async function agree(request: MoveRequestContext, proposedAt: Date) {
  const { doubleParking } = request.target;
  const result = await prisma.$transaction(async (tx) => {
    const updated = await transition(tx, request, ['PROPOSED'],
      { status: 'AGREED', respondedAt: new Date() }, proposedAt);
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
  publish([doubleParking.vehicle.ownerId, ...uniqueOwnerIds(doubleParking.targets)]);
  return result;
}

// 요청자가 제안 거절 → 예정 시각은 바뀌지 않고, 새 요청을 다시 보낼 수 있음
export async function decline(request: MoveRequestContext) {
  const { doubleParking } = request.target;
  const result = await prisma.$transaction(async (tx) => {
    const updated = await transition(tx, request, ['PROPOSED'],
      { status: 'DECLINED', respondedAt: new Date() });
    await notifications.createMany(tx, [{
      userId: doubleParking.vehicle.ownerId,
      type: 'PROPOSAL_DECLINED',
      message: proposalDeclined(request.target.blockedVehicle.plate),
      doubleParkingId: doubleParking.id,
      moveRequestId: request.id,
    }]);
    return updated;
  }, TX_OPTIONS);
  publish([doubleParking.vehicle.ownerId]);
  return result;
}

// 확정 전 요청만 요청자가 취소. 예정 시각은 변경하지 않는다.
export async function cancel(request: MoveRequestContext) {
  const result = await prisma.$transaction(async (tx) => {
    const updated = await transition(tx, request, OPEN_REQUEST_STATUSES,
      { status: 'CANCELLED', respondedAt: new Date() });
    await notifications.createMany(tx, [{
      userId: request.target.doubleParking.vehicle.ownerId,
      type: 'REQUEST_CANCELLED',
      message: requestCancelled(request.target.blockedVehicle.plate),
      doubleParkingId: request.target.doubleParking.id,
      moveRequestId: request.id,
    }]);
    return updated;
  }, TX_OPTIONS);
  publish([request.target.doubleParking.vehicle.ownerId]);
  return result;
}
