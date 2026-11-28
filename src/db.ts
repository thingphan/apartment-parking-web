// 김명관 / 60220889
// PrismaClient 생성 및 공유
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';
import { config } from './config.js';

// pg 드라이버 어댑터 — PostgreSQL 연결 준비
const adapter = new PrismaPg({
  connectionString: config.DATABASE_URL,
  // 기본값(10초)이면 잠시 쉰 뒤의 첫 요청마다 원격 DB에 다시 접속(TLS 연결)하느라 1초 가까이 걸림
  // → 연결을 10분 동안 유지해 클릭할 때마다 재접속하지 않게 함
  idleTimeoutMillis: 10 * 60_000,
  keepAlive: true,
});

// 서버 전체에서 하나만 생성하여 공유
export const prisma = new PrismaClient({ adapter });
