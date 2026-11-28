// 김명관 / 60220889
import { Router } from 'express';
import * as vehicle from '../controllers/vehicleController.js';
import { requireLogin } from '../middlewares/requireLogin.js';
import { validateId } from '../middlewares/validateId.js';

const router = Router();
router.use(requireLogin);

router.get('/', vehicle.list);
router.post('/', vehicle.create);
router.delete('/:id', validateId, vehicle.remove);

export default router;
