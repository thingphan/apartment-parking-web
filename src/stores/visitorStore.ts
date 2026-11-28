// 김명관 / 60220889
// visitorStore — 방문차량 등록(주요 데이터)의 등록, 조회, 수정, 삭제
import { prisma } from '../db.js';
import type { Prisma } from '../generated/prisma/client.js';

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
export async function hasOverlap(input: {
  complexId: number; plate: string; startAt: Date; endAt: Date; excludeId?: number;
}): Promise<boolean> {
  const where: Prisma.VisitorVehicleWhereInput = {
    plate: input.plate,
    user: { complexId: input.complexId },
    startAt: { lt: input.endAt },
    endAt: { gt: input.startAt },
  };
  // 수정할 때는 자기 자신을 겹침 검사에서 제외
  if (input.excludeId !== undefined) where.id = { not: input.excludeId };
  return await prisma.visitorVehicle.count({ where }) > 0;
}

export interface VisitorData {
  plate: string; startAt: Date; endAt: Date; memo: string;
}

export function create(userId: number, data: VisitorData) {
  return prisma.visitorVehicle.create({
    data: { ...data, userId },
    include: withUser,
  });
}

export function update(id: number, data: VisitorData) {
  return prisma.visitorVehicle.update({ where: { id }, data, include: withUser });
}

export async function remove(id: number): Promise<void> {
  await prisma.visitorVehicle.delete({ where: { id } });
}
