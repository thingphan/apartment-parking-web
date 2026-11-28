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
