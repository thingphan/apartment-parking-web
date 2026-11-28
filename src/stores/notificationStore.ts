// 김명관 / 60220889
// notificationStore — 알림 조회와 읽음 처리, 알림 일괄 생성
import { prisma } from '../db.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { NotificationType } from '../types.js';

export interface NewNotification {
  userId: number;
  type: NotificationType;
  message: string;
  doubleParkingId?: number;
  moveRequestId?: number;
}

// 트랜잭션 안에서 알림 생성 — 데이터 변경과 알림이 함께 저장되거나 함께 취소됨
export async function createMany(
  tx: Prisma.TransactionClient, data: NewNotification[],
): Promise<void> {
  if (data.length > 0) await tx.notification.createMany({ data });
}

export function findByUser(userId: number, unreadOnly: boolean) {
  const where: Prisma.NotificationWhereInput = { userId };
  if (unreadOnly) where.isRead = false;
  return prisma.notification.findMany({
    where,
    orderBy: { id: 'desc' },
    take: 50,
    // 화면이 이동 요청 상세로 연결할 수 있도록 대상 id 포함
    include: { moveRequest: { select: { id: true, targetId: true, status: true } } },
  });
}

// 배지 숫자와, 브라우저 팝업 중복 방지에 쓰는 가장 최근 알림 id
export async function countUnread(userId: number) {
  const [count, latest] = await Promise.all([
    prisma.notification.count({ where: { userId, isRead: false } }),
    prisma.notification.aggregate({ where: { userId }, _max: { id: true } }),
  ]);
  return { count, latestId: latest._max.id ?? 0 };
}

export function findById(id: number) {
  return prisma.notification.findUnique({ where: { id } });
}

export function markRead(id: number) {
  return prisma.notification.update({ where: { id }, data: { isRead: true } });
}

export async function markAllRead(userId: number): Promise<number> {
  const result = await prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  });
  return result.count;
}
