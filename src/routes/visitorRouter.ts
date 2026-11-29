// 김명관 / 60220889
import { Router } from 'express';
import * as visitor from '../controllers/visitorController.js';
import { requireLogin } from '../middlewares/requireLogin.js';
import { validateId } from '../middlewares/validateId.js';

// 방문차량(주요 데이터, 고유③) — 등록·조회·검색·수정·삭제, :id는 숫자 형식부터 검사
const router = Router();
router.use(requireLogin);

router.get('/', visitor.list);
router.get('/:id', validateId, visitor.getById);
router.post('/', visitor.create);
router.patch('/:id', validateId, visitor.update);
router.delete('/:id', validateId, visitor.remove);

export default router;
