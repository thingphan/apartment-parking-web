// 김명관 / 60220889
// notificationController — 웹 알림함과 읽음 처리

import type { RequestHandler } from 'express';
import * as store from '../stores/notificationStore.js';
import { getUser } from '../middlewares/requireLogin.js';
import { subscribe } from '../utils/notificationHub.js';
import type { IdParams, NotificationQuery } from '../types.js';

// 연결이 끊긴 것으로 오해하지 않도록 보내는 빈 신호의 간격
const HEARTBEAT_MS = 25_000;

// GET /notifications/stream — 실시간 알림(SSE). 응답을 끝내지 않고 열어 두었다가 새 알림이 생기면 신호를 보냄
export const stream: RequestHandler = (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
  });
  res.write('retry: 3000\n\n');   // 연결이 끊기면 브라우저가 3초 뒤 다시 연결
  const unsubscribe = subscribe(getUser(req.session).userId, res);
  const heartbeat = setInterval(() => res.write(': ping\n\n'), HEARTBEAT_MS);
  res.on('close', () => {   // 탭을 닫거나 다른 화면으로 이동
    clearInterval(heartbeat);
    unsubscribe();
  });
};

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
