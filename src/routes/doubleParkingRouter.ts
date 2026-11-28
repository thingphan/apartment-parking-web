// 김명관 / 60220889
import { Router } from 'express';
import * as doubleParking from '../controllers/doubleParkingController.js';
import { requireLogin } from '../middlewares/requireLogin.js';
import { validateId } from '../middlewares/validateId.js';
import { requireAdmin } from '../middlewares/requireAdmin.js';

const router = Router();
router.use(requireLogin);

router.post('/', doubleParking.create);
// 고정 경로(/mine, /blocked)는 /:id보다 먼저 등록
router.get('/mine', doubleParking.mine);
router.get('/blocked', doubleParking.blocked);
router.get('/active', requireAdmin, doubleParking.active);
router.get('/:id', validateId, doubleParking.getById);
router.patch('/:id', validateId, doubleParking.update);
router.post('/:id/complete', validateId, doubleParking.complete);

export default router;
