// 김명관 / 60220889
import { Router } from 'express';
import * as parking from '../controllers/parkingController.js';
import { requireLogin } from '../middlewares/requireLogin.js';
import { requireAdmin } from '../middlewares/requireAdmin.js';

// 주차 여유(고유④) — 조회는 로그인, 입·출차와 집계 기준 등록은 관리사무소만
const router = Router();
router.use(requireLogin);

router.get('/availability', parking.availability);
router.post('/logs', requireAdmin, parking.createLog);
router.post('/baselines', requireAdmin, parking.createBaseline);

export default router;
