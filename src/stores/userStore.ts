// 김명관 / 60220889
// userStore — 사용자 조회와 등록
import { prisma } from '../db.js';
import type { Role } from '../types.js';

// 응답에 포함해도 되는 열 — passwordHash는 제외
const publicFields = {
  id: true, email: true, name: true, role: true, complexId: true,
} as const;

// 단지 이름은 화면 상단에 표시하므로 사용자와 함께 조회
const withComplexName = { complex: { select: { name: true } } } as const;

// 로그인 확인용(LocalStrategy만 사용) — 비밀번호 해시 포함
export function findByEmail(email: string) {
  return prisma.user.findUnique({ where: { email }, include: withComplexName });
}

// 로그인 유지용(deserializeUser) — passwordHash 제외
export function findById(id: number) {
  return prisma.user.findUnique({
    where: { id },
    select: { ...publicFields, ...withComplexName },
  });
}

// DB 조회 결과를 req.user 형태로 변환 — 필요한 값만 골라 passwordHash가 섞이지 않게 함
export function toSessionUser(user: {
  id: number; email: string; name: string; role: string; complexId: number;
  complex: { name: string };
}): Express.User {
  return {
    id: user.id, email: user.email, name: user.name, role: user.role as Role,
    complexId: user.complexId, complexName: user.complex.name,
  };
}

// 이메일이 중복되면 고유 제약 위반(P2002) → 에러 핸들러가 409로 응답
export function create(data: {
  email: string; passwordHash: string; name: string; complexId: number;
}) {
  return prisma.user.create({ data, select: publicFields });
}
