// 김명관 / 60220889
import type { Prisma } from '../generated/prisma/client.js';
import { ConflictError } from '../utils/conflict.js';

// 동일 상태 UPDATE로 이중주차 행을 잠가 요청·응답·취소·완료의 경합을 막는다.
export async function lockActiveParking(tx: Prisma.TransactionClient, id: number) {
  const locked = await tx.doubleParking.updateMany({
    where: { id, status: 'ACTIVE' }, data: { status: 'ACTIVE' },
  });
  if (!locked.count) throw new ConflictError('이미 이동 완료된 이중주차입니다.');
  return tx.doubleParking.findUniqueOrThrow({ where: { id } });
}

// "겹치는 것이 없는지 확인 → 저장" 사이에 다른 요청이 끼어들지 못하게 기준이 되는 행을 먼저 잠근다.
// 같은 행을 잠그려는 요청은 앞 트랜잭션이 끝날 때까지 기다리므로, 확인할 때 앞에서 저장한 결과가 보인다.
// (값을 바꾸지 않는 UPDATE로 잠금. 대상이 이미 삭제됐으면 409)
async function ensureLocked(locked: Promise<{ count: number }>) {
  if (!(await locked).count) throw new ConflictError('처리 중에 대상이 변경됐습니다. 다시 시도해 주세요.');
}
// 이중주차 등록(이중주차한 차량 + 막힌 차량)과 차량 삭제
export const lockVehicle = (tx: Prisma.TransactionClient, id: number) =>
  ensureLocked(tx.vehicle.updateMany({ where: { id }, data: { id } }));
// 방문차량 등록·수정 — 같은 단지
export const lockComplex = (tx: Prisma.TransactionClient, id: number) =>
  ensureLocked(tx.complex.updateMany({ where: { id }, data: { id } }));
// 구역 통제 등록 — 같은 구역
export const lockZone = (tx: Prisma.TransactionClient, id: number) =>
  ensureLocked(tx.parkingZone.updateMany({ where: { id }, data: { id } }));
// 출차 기록 — 같은 집계 기준
export const lockBaseline = (tx: Prisma.TransactionClient, id: number) =>
  ensureLocked(tx.countBaseline.updateMany({ where: { id }, data: { id } }));
