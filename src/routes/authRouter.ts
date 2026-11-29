// 김명관 / 60220889
import { Router } from 'express';
import * as auth from '../controllers/authController.js';
import { requireLogin } from '../middlewares/requireLogin.js';

// 인증 — 가입·로그인·로그아웃은 로그인 없이, 현재 사용자(/me)만 로그인 필요
const router = Router();

router.post('/signup', auth.signup);
router.post('/login', auth.login);
router.post('/logout', auth.logout);
router.get('/me', requireLogin, auth.me);

export default router;
