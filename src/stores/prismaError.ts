// 김명관 / 60220889
// Prisma 오류 코드 확인
import { Prisma } from '../generated/prisma/client.js';

// P2025 — 대상 행 없음. P2003 — 외래키 제약 위반. P2002 — 고유 제약 위반
export function isPrismaError(err: unknown, code: string): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError
    && err.code === code;
}
