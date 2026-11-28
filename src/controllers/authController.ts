// 김명관 / 60220889
// authController — 회원가입, 로그인, 로그아웃, 현재 사용자 확인 (세션 방식)

import bcrypt from 'bcrypt';
import type { RequestHandler } from 'express';
import * as userStore from '../stores/userStore.js';
import * as complexStore from '../stores/complexStore.js';
import { getUser } from '../middlewares/requireLogin.js';
import { cleanText, isObjectBody, isPositiveInt } from '../utils/validate.js';
import type { LoginBody, Role, SignupBody } from '../types.js';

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

// POST /auth/login — 성공하면 세션에 사용자 저장
export const login: RequestHandler<{}, unknown, LoginBody | undefined> =
  async (req, res) => {
    const email = req.body?.email;
    const password = req.body?.password;
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ message: 'email과 password가 필요함' });
      return;
    }

    const user = await userStore.findByEmail(email.trim());
    // 어느 쪽이 틀렸는지 알려 주면 가입된 이메일을 알아낼 수 있으므로 같은 메시지로 응답
    if (!user || !await bcrypt.compare(password, user.passwordHash)) {
      res.status(401).json({ message: '이메일 또는 비밀번호가 올바르지 않음' });
      return;
    }

    req.session.userId = user.id;
    req.session.role = user.role as Role;
    req.session.complexId = user.complexId;
    req.session.name = user.name;
    req.session.email = user.email;
    req.session.complexName = user.complex.name;
    res.json({
      message: '로그인 성공',
      user: {
        id: user.id, email: user.email, name: user.name,
        role: user.role, complexId: user.complexId,
      },
    });
  };

// POST /auth/logout — 서버의 세션을 삭제하고 브라우저의 세션 쿠키도 삭제
export const logout: RequestHandler = (req, res, next) => {
  req.session.destroy((err) => {
    if (err) {
      next(err);
      return;
    }
    res.clearCookie('connect.sid');
    res.json({ message: '로그아웃' });
  });
};

// GET /auth/me — 모든 화면이 처음에 호출하므로 DB를 조회하지 않고 세션 값으로 응답
export const me: RequestHandler = (req, res) => {
  const { userId, role, complexId, name } = getUser(req.session);
  res.json({
    id: userId, email: req.session.email ?? '', name, role, complexId,
    complexName: req.session.complexName ?? '',
  });
};
