// 김명관 / 60220889
import { Router } from 'express';
import * as target from '../controllers/targetController.js';
import { requireLogin } from '../middlewares/requireLogin.js';
import { validateId } from '../middlewares/validateId.js';

// 이중주차 대상(막힌 차량 1대) — 상세 조회, 이동 요청(고유②), 재알림
const router = Router();
router.use(requireLogin);

router.get('/:id', validateId, target.getById);
router.post('/:id/move-requests', validateId, target.createMoveRequest);
router.post('/:id/remind', validateId, target.remind);

export default router;
