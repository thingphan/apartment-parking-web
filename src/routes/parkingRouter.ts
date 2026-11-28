// 김명관 / 60220889
import { Router } from 'express';
import * as parking from '../controllers/parkingController.js';
import { requireLogin } from '../middlewares/requireLogin.js';
import { requireAdmin } from '../middlewares/requireAdmin.js';

const router = Router();
router.use(requireLogin);

router.get('/availability', parking.availability);
router.post('/logs', requireAdmin, parking.createLog);
router.post('/baselines', requireAdmin, parking.createBaseline);

export default router;
