// 김명관 / 60220889
// 로그인 시 세션에 저장하는 사용자 정보
import 'express-session';

declare module 'express-session' {
  interface SessionData {
    userId?: number;
    role?: 'RESIDENT' | 'ADMIN';
    complexId?: number;
    name?: string;
    email?: string;
    complexName?: string;
  }
}
