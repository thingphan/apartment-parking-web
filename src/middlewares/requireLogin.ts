// 김명관 / 60220889
// 로그인 확인 — 세션에 사용자가 없으면 401

import type { NextFunction, Request, Response } from 'express';
import type { SessionData } from 'express-session';
import type { SessionUser } from '../types.js';

// 제네릭 — /:id 같은 어떤 경로의 Router에도 장착할 수 있게 함
export function requireLogin<P>(req: Request<P>, res: Response, next: NextFunction): void {
  if (req.session.userId === undefined) {
    res.status(401).json({ message: '로그인 필요' });
    return;
  }
  next();
}

// requireLogin 통과 후 Controller에서 현재 사용자를 꺼낼 때 사용
export function getUser(session: Partial<SessionData>): SessionUser {
  const { userId, role, complexId, name } = session;
  if (userId === undefined || role === undefined
    || complexId === undefined || name === undefined) {
    throw new Error('세션에 사용자 정보 없음');
  }
  return { userId, role, complexId, name };
}
