// 김명관 / 60220889
// 로그인 확인 — Passport의 req.isAuthenticated()가 false이면 401

import type { NextFunction, Request, Response } from 'express';
import type { SessionUser } from '../types.js';

// 제네릭 — /:id 같은 어떤 경로의 Router에도 장착할 수 있게 함
export function requireLogin<P>(req: Request<P>, res: Response, next: NextFunction): void {
  if (!req.isAuthenticated()) {
    res.status(401).json({ message: '로그인 필요' });
    return;
  }
  next();
}

// requireLogin 통과 후 Controller에서 현재 사용자(req.user)를 꺼낼 때 사용
export function getUser(req: { user?: Express.User | undefined }): SessionUser {
  if (!req.user) {
    throw new Error('로그인 사용자 정보 없음');
  }
  const { id, role, complexId, name } = req.user;
  return { userId: id, role, complexId, name };
}
