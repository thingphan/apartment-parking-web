// 김명관 / 60220889
import { Router } from 'express';
import * as notification from '../controllers/notificationController.js';
import { requireLogin } from '../middlewares/requireLogin.js';
import { validateId } from '../middlewares/validateId.js';

// 알림 — 모두 로그인 필요. 본인 알림인지는 Controller에서 확인
const router = Router();
router.use(requireLogin);

router.get('/', notification.list);
router.get('/unread-count', notification.unreadCount);
router.get('/stream', notification.stream);   // 실시간 알림(SSE)
router.patch('/read-all', notification.readAll);
router.patch('/:id/read', validateId, notification.read);

export default router;
