// 김명관 / 60220889
// 도메인 타입과 요청 본문 타입
// 데이터 모델 타입은 generate가 src/generated/prisma에 생성하므로 여기에 작성하지 않음

export type Role = 'RESIDENT' | 'ADMIN';
// 구역 허용 차량 유형 — 전체 · 입주민 전용 · 방문차량 전용
export type ZoneType = 'ALL' | 'RESIDENT' | 'VISITOR';
export type DoubleParkingStatus = 'ACTIVE' | 'COMPLETED';
export type MoveRequestStatus =
  'PENDING' | 'PROPOSED' | 'ACCEPTED' | 'AGREED' | 'DECLINED' | 'CLOSED' | 'CANCELLED';
export type NotificationType =
  'DOUBLE_PARKED' | 'TIME_CHANGED' | 'MOVE_REQUESTED' | 'TIME_PROPOSED'
  | 'REQUEST_ACCEPTED' | 'PROPOSAL_AGREED' | 'PROPOSAL_DECLINED' | 'MOVED'
  | 'REQUEST_CANCELLED' | 'MOVE_REMINDER';
export type LogType = 'IN' | 'OUT';

// 아직 처리가 끝나지 않은 이동 요청 상태 (응답 대기 · 대체 시각 동의 대기)
export const OPEN_REQUEST_STATUSES: MoveRequestStatus[] = ['PENDING', 'PROPOSED'];

export interface IdParams { id: string }

// requireLogin을 통과한 요청의 사용자
export interface SessionUser {
  userId: number;
  role: Role;
  complexId: number;
  name: string;
}

export function isLogType(value: unknown): value is LogType {
  return value === 'IN' || value === 'OUT';
}

// ── 클라이언트가 보낸 값 — 형식을 보장할 수 없으므로 unknown으로 받아 Controller에서 검증 ──
export interface SignupBody { email?: unknown; password?: unknown; name?: unknown; complexId?: unknown }
export interface LoginBody { email?: unknown; password?: unknown }
export interface VehicleBody { plate?: unknown }
export interface VisitorBody { plate?: unknown; startAt?: unknown; endAt?: unknown; memo?: unknown }
export interface VisitorQuery { plate?: unknown; date?: unknown }
export interface GuideQuery { startAt?: unknown; endAt?: unknown }
export interface ClosureBody { startAt?: unknown; endAt?: unknown; reason?: unknown }
export interface DoubleParkingBody {
  vehicleId?: unknown; blockedPlates?: unknown; expectedMoveAt?: unknown; locationMemo?: unknown;
}
export interface DoubleParkingUpdateBody { expectedMoveAt?: unknown; locationMemo?: unknown }
export interface MoveRequestBody { desiredAt?: unknown; message?: unknown }
export interface ProposeBody { proposedAt?: unknown }
export interface NotificationQuery { unread?: unknown }
export interface LogBody { type?: unknown }
export interface BaselineBody { vehicleCount?: unknown }
