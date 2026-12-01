// 김명관 / 60220889
// authController — 회원가입, 로그인, 로그아웃, 현재 사용자 확인 (Passport + 세션)

import bcrypt from 'bcrypt';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import * as userStore from '../stores/userStore.js';
import * as complexStore from '../stores/complexStore.js';
import { getUser } from '../middlewares/requireLogin.js';
import { cleanText, isObjectBody, isPositiveInt } from '../utils/validate.js';
import type { LoginBody, SignupBody } from '../types.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SALT_ROUNDS = 10;

// POST /auth/signup — ① 입력 형식 400 → ② 단지 404 → ③ 이메일 중복 409(DB 고유 제약)
export const signup: RequestHandler<{}, unknown, SignupBody | undefined> =
  async (req, res) => {
    const body = req.body;
    if (!body || !isObjectBody(body)) {
      res.status(400).json({ message: '가입 정보가 필요함' });
      return;
    }
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    if (!EMAIL_REGEX.test(email)) {
      res.status(400).json({ message: '이메일 형식이 올바르지 않음' });
      return;
    }
    const { password } = body;
    if (typeof password !== 'string' || password.length < 8 || password.length > 64) {
      res.status(400).json({ message: '비밀번호는 8~64자' });
      return;
    }
    const name = cleanText(body.name, 20);
    if (name === null) {
      res.status(400).json({ message: '이름은 1~20자' });
      return;
    }
    const { complexId } = body;
    if (!isPositiveInt(complexId)) {
      res.status(400).json({ message: 'complexId는 1 이상의 정수' });
      return;
    }
    if (!await complexStore.findById(complexId)) {
      res.status(404).json({ message: '단지 없음' });
      return;
    }

    // 비밀번호는 원문을 저장하지 않고 bcrypt 해시만 저장. 가입 권한은 항상 입주민
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    res.status(201).json(await userStore.create({ email, passwordHash, name, complexId }));
  };

// POST /auth/login ① — passport-local은 문자열이 아닌 값도 그대로 넘기므로 형식을 먼저 검사
export const checkLoginBody: RequestHandler<{}, unknown, LoginBody | undefined> =
  (req, res, next) => {
    if (typeof req.body?.email !== 'string' || typeof req.body?.password !== 'string') {
      res.status(400).json({ message: 'email과 password가 필요함' });
      return;
    }
    next();
  };

// POST /auth/login ② — passport.authenticate('local') 통과 후 실행. 세션 저장은 Passport가 처리
export const login: RequestHandler = (req, res) => {
  const { userId, role, complexId, name } = getUser(req);
  res.json({
    message: '로그인 성공',
    user: { id: userId, email: req.user?.email, name, role, complexId },
  });
};

// POST /auth/login 실패 — 빈 값은 400, 이메일·비밀번호 불일치는 401. 그 밖의 오류는 에러 핸들러로
export const loginFailed: ErrorRequestHandler = (err, req, res, next) => {
  if (err?.name !== 'AuthenticationError') {
    next(err);
    return;
  }
  if (err.status === 400) {
    res.status(400).json({ message: 'email과 password가 필요함' });
    return;
  }
  // 어느 쪽이 틀렸는지 알려 주지 않도록 같은 메시지로 응답
  res.status(401).json({ message: '이메일 또는 비밀번호가 올바르지 않음' });
};

// POST /auth/logout — Passport가 세션의 로그인 정보를 지우고 세션 id를 새로 발급
export const logout: RequestHandler = (req, res, next) => {
  req.logout((err) => {
    if (err) {
      next(err);
      return;
    }
    res.json({ message: '로그아웃' });
  });
};

// GET /auth/me — deserializeUser가 req.user에 저장한 값으로 응답
export const me: RequestHandler = (req, res) => {
  res.json(req.user);
};
