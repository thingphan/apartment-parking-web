// 김명관 / 60220889
// userStore — 사용자 조회와 등록
import { prisma } from '../db.js';

// 응답에 포함해도 되는 열 — passwordHash는 제외
const publicFields = {
  id: true, email: true, name: true, role: true, complexId: true,
} as const;

// 로그인 확인용 — 비밀번호 해시와 단지 이름 포함 (단지 이름은 세션에 저장해 화면 상단에 표시)
export function findByEmail(email: string) {
  return prisma.user.findUnique({
    where: { email },
    include: { complex: { select: { name: true } } },
  });
}

// 이메일이 중복되면 고유 제약 위반(P2002) → 에러 핸들러가 409로 응답
export function create(data: {
  email: string; passwordHash: string; name: string; complexId: number;
}) {
  return prisma.user.create({ data, select: publicFields });
}
