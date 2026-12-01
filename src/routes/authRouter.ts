// 김명관 / 60220889
import { Router } from 'express';
import passport from '../passport.js';
import * as auth from '../controllers/authController.js';
import { requireLogin } from '../middlewares/requireLogin.js';

// 인증 — 가입·로그인·로그아웃은 로그인 없이, 현재 사용자(/me)만 로그인 필요
const router = Router();

router.post('/signup', auth.signup);
// 형식 검사 400 → LocalStrategy 인증 → 성공하면 login, 실패하면 loginFailed
// failWithError — Passport의 기본 문자열 응답 대신 다른 API처럼 { message } JSON으로 응답
router.post('/login',
  auth.checkLoginBody,
  passport.authenticate('local', { failWithError: true }),
  auth.login,
  auth.loginFailed);
router.post('/logout', auth.logout);
router.get('/me', requireLogin, auth.me);

export default router;
