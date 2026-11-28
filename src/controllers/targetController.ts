// 김명관 / 60220889
// targetController — 이중주차 대상 상세와 고유② 이동 희망 시각 요청

import type { RequestHandler } from 'express';
import * as store from '../stores/doubleParkingStore.js';
import * as requestStore from '../stores/moveRequestStore.js';
import { getUser } from '../middlewares/requireLogin.js';
import { isObjectBody, optionalText, parseDateTime } from '../utils/validate.js';
import type { IdParams, MoveRequestBody } from '../types.js';

const MESSAGE_MAX = 100;

// GET /targets/:id — 이동 요청·응답 화면. viewerRole로 화면이 보여 줄 버튼을 결정
export const getById: RequestHandler<IdParams> = async (req, res) => {
  const target = await store.findTargetById(Number(req.params.id));
  if (!target) {
    res.status(404).json({ message: '이중주차 대상 없음' });
    return;
  }
  const { userId } = getUser(req.session);
  if (target.blockedVehicle.ownerId === userId) {
    res.json({ ...target, viewerRole: 'BLOCKED_OWNER' });
    return;
  }
  if (target.doubleParking.vehicle.ownerId === userId) {
    res.json({ ...target, viewerRole: 'PARKER' });
    return;
  }
  res.status(403).json({ message: '관련된 사용자만 조회 가능' });
};

// POST /targets/:id/move-requests — 고유②
// ① 형식 400 → ② 대상 404 → ③ 막힌 차주 403 → ④ 완료됨 409
// → ⑤ 안내 시각보다 늦은 희망 시각 400 → ⑥ 진행 중 요청 409
export const createMoveRequest:
  RequestHandler<IdParams, unknown, MoveRequestBody | undefined> =
  async (req, res) => {
    const body = req.body;
    if (!body || !isObjectBody(body)) {
      res.status(400).json({ message: '요청 정보가 필요함' });
      return;
    }
    const desiredAt = parseDateTime(body.desiredAt);
    if (!desiredAt) {
      res.status(400).json({ message: 'desiredAt은 시간대를 포함한 ISO 8601 형식이어야 함' });
      return;
    }
    if (desiredAt.getTime() <= Date.now()) {
      res.status(400).json({ message: '희망 시각은 현재 이후여야 함' });
      return;
    }
    const message = optionalText(body.message, MESSAGE_MAX);
    if (message === null) {
      res.status(400).json({ message: `message는 ${MESSAGE_MAX}자 이하의 문자열` });
      return;
    }

    const target = await store.findTargetById(Number(req.params.id));
    if (!target) {
      res.status(404).json({ message: '이중주차 대상 없음' });
      return;
    }
    const { userId } = getUser(req.session);
    if (target.blockedVehicle.ownerId !== userId) {
      res.status(403).json({ message: '막힌 차량의 차주만 이동 요청 가능' });
      return;
    }
    if (target.doubleParking.status !== 'ACTIVE') {
      res.status(409).json({ message: '이미 이동 완료된 이중주차' });
      return;
    }
    // 안내받은 시각보다 일찍 출차해야 할 때만 요청할 수 있음
    if (desiredAt >= target.doubleParking.expectedMoveAt) {
      res.status(400).json({ message: '희망 시각은 현재 안내된 이동 예정 시각보다 빨라야 함' });
      return;
    }
    // 응답이 끝나지 않은 요청이 있으면 어느 시각을 기준으로 할지 알 수 없으므로 하나만 허용
    if (await requestStore.hasOpenRequest(target.id)) {
      res.status(409).json({ message: '처리 중인 이동 요청이 있음' });
      return;
    }

    res.status(201).json(await requestStore.create({
      targetId: target.id,
      requesterId: userId,
      desiredAt,
      message,
      doubleParkingId: target.doubleParkingId,
      parkerId: target.doubleParking.vehicle.ownerId,
      blockedPlate: target.blockedVehicle.plate,
    }));
  };
