// 김명관 / 60220889
// moveRequestController — 고유② 비대면 응답: 수락 · 대체 시각 제안 · 동의 · 거절
// 공통 검증 순서: ① 요청 404 → ② 역할 403 → ③ 요청 상태 409 → ④ 이중주차 완료 409

import type { RequestHandler, Response } from 'express';
import * as store from '../stores/moveRequestStore.js';
import { getUser } from '../middlewares/requireLogin.js';
import { parseDateTime } from '../utils/validate.js';
import type { IdParams, MoveRequestStatus, ProposeBody } from '../types.js';
import { OPEN_REQUEST_STATUSES } from '../types.js';

// ── 보조 함수 ─────────────────────────────────────────

// 공통 검증을 통과하면 요청 정보를, 실패하면 오류 응답을 보내고 null을 반환
async function loadForResponse(
  res: Response, id: number, userId: number,
  responder: 'PARKER' | 'REQUESTER', requiredStatus: MoveRequestStatus,
): Promise<store.MoveRequestContext | null> {
  const request = await store.findWithContext(id);
  if (!request) {
    res.status(404).json({ message: '이동 요청 없음' });
    return null;
  }
  const allowedId = responder === 'PARKER'
    ? request.target.doubleParking.vehicle.ownerId
    : request.requesterId;
  if (userId !== allowedId) {
    res.status(403).json({
      message: responder === 'PARKER'
        ? '이중주차 차주만 응답 가능' : '요청한 차주만 응답 가능',
    });
    return null;
  }
  // 정해진 순서(PENDING → PROPOSED → AGREED/DECLINED)를 벗어난 응답은 거부
  if (request.status !== requiredStatus) {
    res.status(409).json({ message: '이미 처리된 요청' });
    return null;
  }
  if (request.target.doubleParking.status !== 'ACTIVE') {
    res.status(409).json({ message: '이미 이동 완료된 이중주차' });
    return null;
  }
  return request;
}

// ── 요청 처리 함수 ────────────────────────────────────

// POST /move-requests/:id/accept — 이중주차 차주가 희망 시각 수락
export const accept: RequestHandler<IdParams> = async (req, res) => {
  const request = await loadForResponse(
    res, Number(req.params.id), getUser(req.session).userId, 'PARKER', 'PENDING',
  );
  if (!request) return;
  if (request.desiredAt.getTime() <= Date.now()) {
    res.status(409).json({ message: '희망 시각이 지나 수락할 수 없음' });
    return;
  }
  const updated = await store.accept(request);
  res.json({ ...updated, expectedMoveAt: request.desiredAt });
};

// POST /move-requests/:id/propose — 이중주차 차주가 다른 시각 제안
export const propose: RequestHandler<IdParams, unknown, ProposeBody | undefined> =
  async (req, res) => {
    const proposedAt = parseDateTime(req.body?.proposedAt);
    if (!proposedAt) {
      res.status(400).json({ message: 'proposedAt은 시간대를 포함한 ISO 8601 형식이어야 함' });
      return;
    }
    if (proposedAt.getTime() <= Date.now()) {
      res.status(400).json({ message: '제안 시각은 현재 이후여야 함' });
      return;
    }
    const request = await loadForResponse(
      res, Number(req.params.id), getUser(req.session).userId, 'PARKER', 'PENDING',
    );
    if (!request) return;
    const { expectedMoveAt } = request.target.doubleParking;
    // 요청에 대한 대안이므로 지금 예정보다는 앞당겨야 함
    if (proposedAt >= expectedMoveAt) {
      res.status(400).json({ message: '제안 시각은 현재 이동 예정 시각보다 빨라야 함' });
      return;
    }
    const updated = await store.propose(request, proposedAt);
    res.json({ ...updated, expectedMoveAt });
  };

// POST /move-requests/:id/agree — 요청자가 제안 시각에 동의
export const agree: RequestHandler<IdParams> = async (req, res) => {
  const request = await loadForResponse(
    res, Number(req.params.id), getUser(req.session).userId, 'REQUESTER', 'PROPOSED',
  );
  if (!request) return;
  const { proposedAt } = request;
  if (!proposedAt || proposedAt.getTime() <= Date.now()) {
    res.status(409).json({ message: '제안 시각이 지나 동의할 수 없음' });
    return;
  }
  const updated = await store.agree(request, proposedAt);
  res.json({ ...updated, expectedMoveAt: proposedAt });
};

// POST /move-requests/:id/decline — 요청자가 제안 시각 거절
export const decline: RequestHandler<IdParams> = async (req, res) => {
  const request = await loadForResponse(
    res, Number(req.params.id), getUser(req.session).userId, 'REQUESTER', 'PROPOSED',
  );
  if (!request) return;
  const updated = await store.decline(request);
  res.json({ ...updated, expectedMoveAt: request.target.doubleParking.expectedMoveAt });
};

// POST /move-requests/:id/cancel — 요청자만 확정 전 요청을 취소 가능.
export const cancel: RequestHandler<IdParams> = async (req, res) => {
  const request = await store.findWithContext(Number(req.params.id));
  if (!request) { res.status(404).json({ message: '이동 요청 없음' }); return; }
  if (request.requesterId !== getUser(req.session).userId) {
    res.status(403).json({ message: '요청한 차주만 취소 가능' }); return;
  }
  if (!OPEN_REQUEST_STATUSES.includes(request.status as MoveRequestStatus)) {
    res.status(409).json({ message: '확정되거나 종료된 요청은 취소할 수 없음' }); return;
  }
  res.json(await store.cancel(request));
};
