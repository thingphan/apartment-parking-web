// 김명관 / 60220889
import { Router } from 'express';
import * as notification from '../controllers/notificationController.js';
import { requireLogin } from '../middlewares/requireLogin.js';
import { validateId } from '../middlewares/validateId.js';

const router = Router();
router.use(requireLogin);

router.get('/', notification.list);
router.get('/unread-count', notification.unreadCount);
router.patch('/read-all', notification.readAll);
router.patch('/:id/read', validateId, notification.read);

export default router;
