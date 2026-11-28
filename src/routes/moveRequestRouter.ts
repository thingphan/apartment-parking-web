// 김명관 / 60220889
import { Router } from 'express';
import * as moveRequest from '../controllers/moveRequestController.js';
import { requireLogin } from '../middlewares/requireLogin.js';
import { validateId } from '../middlewares/validateId.js';

const router = Router();
router.use(requireLogin);

router.post('/:id/accept', validateId, moveRequest.accept);
router.post('/:id/propose', validateId, moveRequest.propose);
router.post('/:id/agree', validateId, moveRequest.agree);
router.post('/:id/decline', validateId, moveRequest.decline);
router.post('/:id/cancel', validateId, moveRequest.cancel);

export default router;
