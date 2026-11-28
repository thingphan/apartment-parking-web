// 김명관 / 60220889
// 관리사무소 권한 확인 — requireLogin 다음에 사용, 관리자가 아니면 403

import type { NextFunction, Request, Response } from 'express';

export function requireAdmin<P>(req: Request<P>, res: Response, next: NextFunction): void {
  if (req.session.role !== 'ADMIN') {
    res.status(403).json({ message: '관리사무소 권한 필요' });
    return;
  }
  next();
}
