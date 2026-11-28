// 김명관 / 60220889
// vehicleController — 주민 차량 조회, 등록, 삭제

import type { RequestHandler } from 'express';
import * as store from '../stores/vehicleStore.js';
import { getUser } from '../middlewares/requireLogin.js';
import { normalizePlate } from '../utils/validate.js';
import type { IdParams, VehicleBody } from '../types.js';

// GET /vehicles — 내 차량 목록
export const list: RequestHandler = async (req, res) => {
  res.json(await store.findByOwner(getUser(req.session).userId));
};

// POST /vehicles — ① 형식 400 → ② 같은 단지에 이미 등록 409(DB 고유 제약)
export const create: RequestHandler<{}, unknown, VehicleBody | undefined> =
  async (req, res) => {
    const plate = normalizePlate(req.body?.plate);
    if (plate === null) {
      res.status(400).json({ message: '차량번호 형식이 올바르지 않음 (예: 12가3456)' });
      return;
    }
    // 소유자와 단지는 클라이언트 값이 아닌 세션에서 결정
    const { userId, complexId } = getUser(req.session);
    res.status(201).json(await store.create({ plate, ownerId: userId, complexId }));
  };

// DELETE /vehicles/:id — ① 404 → ② 소유자 403 → ③ 진행 중 이중주차 409
export const remove: RequestHandler<IdParams> = async (req, res) => {
  const vehicle = await store.findById(Number(req.params.id));
  if (!vehicle) {
    res.status(404).json({ message: '차량 없음' });
    return;
  }
  if (vehicle.ownerId !== getUser(req.session).userId) {
    res.status(403).json({ message: '본인 차량만 삭제 가능' });
    return;
  }
  // 삭제하면 이중주차 기록이 함께 지워지므로 이동이 끝나기 전에는 거부
  if (await store.hasActiveDoubleParking(vehicle.id)) {
    res.status(409).json({ message: '진행 중인 이중주차에 연결된 차량은 삭제할 수 없음' });
    return;
  }
  await store.remove(vehicle.id);
  res.status(204).end();
};
