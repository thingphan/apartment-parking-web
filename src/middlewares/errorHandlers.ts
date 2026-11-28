// 김명관 / 60220889
// 404 처리와 공통 에러 처리 — 모든 오류 응답은 { message } JSON

import type { RequestHandler, ErrorRequestHandler } from 'express';
import { Prisma } from '../generated/prisma/client.js';
import { ConflictError } from '../utils/conflict.js';

// 어떤 Router도 응답하지 않은 요청
export const notFound: RequestHandler = (req, res) => {
  res.status(404).json({ message: `Cannot ${req.method} ${req.path}` });
};

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (err instanceof ConflictError) {
    res.status(409).json({ message: err.message });
    return;
  }
  console.error(err);

  if (res.headersSent) {
    next(err);
    return;
  }

  // express.json()이 JSON 본문을 해석하지 못한 경우
  if (err instanceof SyntaxError && 'type' in err && err.type === 'entity.parse.failed') {
    res.status(400).json({ message: '잘못된 JSON 본문' });
    return;
  }

  // Prisma가 원인을 알고 있는 오류 — 원문은 응답하지 않고 코드만 전달
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {   // 고유 제약 위반 (이메일 · 차량번호 중복)
      res.status(409).json({ message: '이미 등록된 데이터', code: err.code });
      return;
    }
    if (err.code === 'P2025') {   // 처리 중 대상이 사라진 경우
      res.status(404).json({ message: '대상 없음', code: err.code });
      return;
    }
    res.status(500).json({ message: '데이터베이스 오류', code: err.code });
    return;
  }

  res.status(500).json({ message: '서버 오류' });
};
