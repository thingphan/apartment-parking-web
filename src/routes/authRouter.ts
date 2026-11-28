// 김명관 / 60220889
import { Router } from 'express';
import * as auth from '../controllers/authController.js';
import { requireLogin } from '../middlewares/requireLogin.js';

const router = Router();

router.post('/signup', auth.signup);
router.post('/login', auth.login);
router.post('/logout', auth.logout);
router.get('/me', requireLogin, auth.me);

export default router;
