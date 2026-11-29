// 김명관 / 60220889
import { Router } from 'express';
import * as vehicle from '../controllers/vehicleController.js';
import { requireLogin } from '../middlewares/requireLogin.js';
import { validateId } from '../middlewares/validateId.js';

// 주민 차량 — 알림을 받을 차량번호 등록·삭제
const router = Router();
router.use(requireLogin);

router.get('/', vehicle.list);
router.post('/', vehicle.create);
router.delete('/:id', validateId, vehicle.remove);

export default router;
