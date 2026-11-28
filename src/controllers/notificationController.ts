// 김명관 / 60220889
// notificationController — 웹 알림함과 읽음 처리

import type { RequestHandler } from 'express';
import * as store from '../stores/notificationStore.js';
import { getUser } from '../middlewares/requireLogin.js';
import type { IdParams, NotificationQuery } from '../types.js';

// GET /notifications?unread=true
export const list: RequestHandler<{}, unknown, unknown, NotificationQuery> =
  async (req, res) => {
    const { unread } = req.query;
    if (unread !== undefined && unread !== 'true' && unread !== 'false') {
      res.status(400).json({ message: 'unread는 true 또는 false' });
      return;
    }
    res.json(await store.findByUser(getUser(req.session).userId, unread === 'true'));
  };

// GET /notifications/unread-count — 상단 메뉴 배지와 브라우저 팝업이 주기적으로 호출
export const unreadCount: RequestHandler = async (req, res) => {
  res.json(await store.countUnread(getUser(req.session).userId));
};

// PATCH /notifications/read-all
export const readAll: RequestHandler = async (req, res) => {
  res.json({ updated: await store.markAllRead(getUser(req.session).userId) });
};

// PATCH /notifications/:id/read — ① 404 → ② 받은 사람 본인 403
export const read: RequestHandler<IdParams> = async (req, res) => {
  const notification = await store.findById(Number(req.params.id));
  if (!notification) {
    res.status(404).json({ message: '알림 없음' });
    return;
  }
  if (notification.userId !== getUser(req.session).userId) {
    res.status(403).json({ message: '본인의 알림만 읽음 처리 가능' });
    return;
  }
  res.json(await store.markRead(notification.id));
};
