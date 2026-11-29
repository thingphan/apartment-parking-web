// 김명관 / 60220889
import { Router } from 'express';
import * as moveRequest from '../controllers/moveRequestController.js';
import { requireLogin } from '../middlewares/requireLogin.js';
import { validateId } from '../middlewares/validateId.js';

// 이동 요청에 대한 응답(고유②) — 수락·제안은 이중주차 차주, 동의·거절·취소는 요청자 (Controller에서 확인)
const router = Router();
router.use(requireLogin);

router.post('/:id/accept', validateId, moveRequest.accept);
router.post('/:id/propose', validateId, moveRequest.propose);
router.post('/:id/agree', validateId, moveRequest.agree);
router.post('/:id/decline', validateId, moveRequest.decline);
router.post('/:id/cancel', validateId, moveRequest.cancel);

export default router;
