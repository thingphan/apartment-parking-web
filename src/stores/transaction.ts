// 김명관 / 60220889
// 트랜잭션 공통 설정 — 원격 DB(Supabase)는 질의마다 왕복 시간이 있어
// 기본 제한 시간(5초)보다 넉넉하게 지정
export const TX_OPTIONS = { maxWait: 10_000, timeout: 20_000 };
