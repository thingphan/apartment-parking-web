// 김명관 / 60220889
// parkingController — 고유④ 단지 전체 주차 여유 안내

import type { RequestHandler } from 'express';
import * as store from '../stores/parkingStore.js';
import { getUser } from '../middlewares/requireLogin.js';
import { isLogType } from '../types.js';
import { calcAvailability } from '../utils/availability.js';
import type { BaselineBody, LogBody } from '../types.js';

const NO_BASELINE = '집계 기준이 없는 단지';

// GET /parking/availability — 추정 여유 면수. 집계 기준이 없는 단지는 표시하지 않음(404)
export const availability: RequestHandler = async (req, res) => {
  const result = await store.getAvailability(getUser(req.session).complexId, new Date());
  if (!result) {
    res.status(404).json({ message: NO_BASELINE });
    return;
  }
  res.json(result);
};

// POST /parking/logs — 관리사무소의 모의 입·출차 기록
// ① 관리자 403(Router) → ② type 400 → ③ 집계 기준 404 → ④ 차량 0대에서 출차 409
export const createLog: RequestHandler<{}, unknown, LogBody | undefined> =
  async (req, res) => {
    const type = req.body?.type;
    if (!isLogType(type)) {
      res.status(400).json({ message: 'type은 IN 또는 OUT' });
      return;
    }
    const { complexId } = getUser(req.session);
    const now = new Date();
    const current = await store.getAvailability(complexId, now);
    if (!current) {
      res.status(404).json({ message: NO_BASELINE });
      return;
    }
    // 추정 차량 수가 음수가 되는 기록은 거부
    if (type === 'OUT' && current.estimatedVehicles <= 0) {
      res.status(409).json({ message: '추정 차량 수가 0이라 출차를 기록할 수 없음' });
      return;
    }
    const log = await store.createLog(current.baselineId, type, now);
    // 방금 기록한 1건만 반영해 다시 계산 — DB를 다시 조회하지 않음
    const inCount = current.inCount + (type === 'IN' ? 1 : 0);
    const outCount = current.outCount + (type === 'OUT' ? 1 : 0);
    const availability = {
      ...current,
      inCount,
      outCount,
      ...calcAvailability({
        totalSpaces: current.totalSpaces, baselineCount: current.baselineCount, inCount, outCount,
      }),
    };
    res.status(201).json({ log, availability });
  };

// POST /parking/baselines — 관리사무소가 실제 차량 수를 확인해 집계를 새로 시작
export const createBaseline: RequestHandler<{}, unknown, BaselineBody | undefined> =
  async (req, res) => {
    const vehicleCount = req.body?.vehicleCount;
    if (typeof vehicleCount !== 'number' || !Number.isInteger(vehicleCount)
      || vehicleCount < 0 || vehicleCount > 100_000) {
      res.status(400).json({ message: 'vehicleCount는 0 이상의 정수' });
      return;
    }
    res.status(201).json(
      await store.createBaseline(getUser(req.session).complexId, vehicleCount, new Date()),
    );
  };
