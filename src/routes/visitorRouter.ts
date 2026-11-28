// 김명관 / 60220889
import { Router } from 'express';
import * as visitor from '../controllers/visitorController.js';
import { requireLogin } from '../middlewares/requireLogin.js';
import { validateId } from '../middlewares/validateId.js';

const router = Router();
router.use(requireLogin);

router.get('/', visitor.list);
router.get('/:id', validateId, visitor.getById);
router.post('/', visitor.create);
router.patch('/:id', validateId, visitor.update);
router.delete('/:id', validateId, visitor.remove);

export default router;
