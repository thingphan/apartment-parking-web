// 김명관 / 60220889
// complexStore — 아파트 단지 조회
import { prisma } from '../db.js';

export function findAll() {
  return prisma.complex.findMany({
    orderBy: { id: 'asc' },
    select: { id: true, name: true },
  });
}

export function findById(id: number) {
  return prisma.complex.findUnique({ where: { id } });
}
