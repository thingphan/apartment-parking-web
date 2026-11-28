// 김명관 / 60220889
// 환경 변수 검증 — 필수값이 없으면 서버를 시작하지 않음

const PORT = Number(process.env.PORT ?? 3000);
const DATABASE_URL = process.env.DATABASE_URL;
const SESSION_SECRET = process.env.SESSION_SECRET;

if (!DATABASE_URL || !SESSION_SECRET) {
  throw new Error('.env에 DATABASE_URL · SESSION_SECRET 필요');
}

export const config = { PORT, DATABASE_URL, SESSION_SECRET };
