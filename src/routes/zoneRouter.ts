// 김명관 / 60220889
import { Router } from 'express';
import * as zone from '../controllers/zoneController.js';
import { requireLogin } from '../middlewares/requireLogin.js';
import { requireAdmin } from '../middlewares/requireAdmin.js';
import { validateId } from '../middlewares/validateId.js';

const router = Router();
router.use(requireLogin);

router.get('/', zone.list);
// 고정 경로(/guide, /closures)는 /:id보다 먼저 등록해야 id로 해석되지 않음
router.get('/guide', zone.guide);
router.get('/closures', requireAdmin, zone.listClosures);
router.delete('/closures/:id', requireAdmin, validateId, zone.removeClosure);
router.get('/:id', validateId, zone.getById);
router.post('/:id/closures', requireAdmin, validateId, zone.createClosure);

export default router;
