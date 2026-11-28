// 김명관 / 60220889
// 경로 매개변수 검증 — :id가 1 이상의 정수가 아니면 400

import type { NextFunction, Request, Response } from 'express';
import type { IdParams } from '../types.js';

export function validateId<P extends IdParams>(
  req: Request<P>, res: Response, next: NextFunction,
): void {
  for (const value of Object.values(req.params)) {
    const id = Number(value);
    // 2147483647은 PostgreSQL Int의 최댓값 — 넘으면 DB 오류(500)가 되므로 400으로 거부
    if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
      res.status(400).json({ message: '잘못된 id' });
      return;
    }
  }
  next();
}
