// 김명관 / 60220889
// visitorStore — 방문차량 등록(주요 데이터)의 등록, 조회, 수정, 삭제
import { prisma } from '../db.js';
import type { Prisma } from '../generated/prisma/client.js';
import { lockComplex } from './parkingLock.js';
import { TX_OPTIONS } from './transaction.js';
import { ConflictError } from '../utils/conflict.js';

export const OVERLAP_MESSAGE = '같은 차량의 방문 기간이 겹치는 등록이 있음';

const withUser = {
  user: { select: { id: true, name: true } },
} as const;

export interface VisitorFilter {
  userId?: number;                      // 입주민: 본인 등록만
  complexId?: number;                   // 관리사무소: 같은 단지 전체
  plate?: string;                       // 차량번호 부분 일치
  range?: { start: Date; end: Date };   // 방문 날짜 (KST 하루)
}

export function findAll(filter: VisitorFilter) {
  const where: Prisma.VisitorVehicleWhereInput = {};
  if (filter.userId !== undefined) where.userId = filter.userId;
  if (filter.complexId !== undefined) where.user = { complexId: filter.complexId };
  if (filter.plate !== undefined) where.plate = { contains: filter.plate };
  // 방문 기간이 검색한 날짜와 조금이라도 겹치는 등록
  if (filter.range !== undefined) {
    where.startAt = { lt: filter.range.end };
    where.endAt = { gt: filter.range.start };
  }
  return prisma.visitorVehicle.findMany({
    where,
    orderBy: [{ startAt: 'asc' }, { id: 'asc' }],
    include: withUser,
  });
}

// complexId는 구역 안내와 권한 확인에 사용
export function findById(id: number) {
  return prisma.visitorVehicle.findUnique({
    where: { id },
    include: { user: { select: { id: true, name: true, complexId: true } } },
  });
}

// 같은 단지에서 같은 차량번호의 방문 기간이 겹치는 등록이 있는지 확인
interface OverlapInput {
  complexId: number; plate: string; startAt: Date; endAt: Date; excludeId?: number;
}
export async function hasOverlap(input: OverlapInput, db: Prisma.TransactionClient = prisma): Promise<boolean> {
  const where: Prisma.VisitorVehicleWhereInput = {
    plate: input.plate,
    user: { complexId: input.complexId },
    startAt: { lt: input.endAt },
    endAt: { gt: input.startAt },
  };
  // 수정할 때는 자기 자신을 겹침 검사에서 제외
  if (input.excludeId !== undefined) where.id = { not: input.excludeId };
  return await db.visitorVehicle.count({ where }) > 0;
}

// 저장 직전에 단지 행을 잠그고 다시 확인 — 동시에 들어온 등록·수정이 둘 다 저장되지 않게 함
async function ensureNoOverlap(tx: Prisma.TransactionClient, input: OverlapInput) {
  await lockComplex(tx, input.complexId);
  if (await hasOverlap(input, tx)) throw new ConflictError(OVERLAP_MESSAGE);
}

export interface VisitorData {
  plate: string; startAt: Date; endAt: Date; memo: string;
}

export function create(userId: number, complexId: number, data: VisitorData) {
  return prisma.$transaction(async (tx) => {
    await ensureNoOverlap(tx, { complexId, ...data });
    return tx.visitorVehicle.create({ data: { ...data, userId }, include: withUser });
  }, TX_OPTIONS);
}

export function update(id: number, complexId: number, data: VisitorData) {
  return prisma.$transaction(async (tx) => {
    await ensureNoOverlap(tx, { complexId, ...data, excludeId: id });
    return tx.visitorVehicle.update({ where: { id }, data, include: withUser });
  }, TX_OPTIONS);
}

export async function remove(id: number): Promise<void> {
  await prisma.visitorVehicle.delete({ where: { id } });
}
