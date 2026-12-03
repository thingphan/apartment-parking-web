// 김명관 / 60220889
import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// Prisma CLI는 --env-file을 거치지 않으므로 .env를 직접 읽음
// .env가 아직 없어도 npm install(prisma generate)은 실패하지 않게 함 — generate는 DB 주소가 필요 없음
if (existsSync('.env')) process.loadEnvFile('.env');

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',   // npx prisma db seed가 실행하는 명령
  },
  // migrate reset · db seed는 이 주소를 사용 (비어 있으면 Prisma가 연결 오류를 알려 줌)
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
