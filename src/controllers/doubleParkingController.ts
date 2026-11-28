// 김명관 / 60220889
// doubleParkingController — 고유① 차량번호를 이용한 이중주차 알림 자동 생성, 고유② 이동 완료

import type { RequestHandler } from 'express';
import * as store from '../stores/doubleParkingStore.js';
import * as vehicleStore from '../stores/vehicleStore.js';
import { getUser } from '../middlewares/requireLogin.js';
import {
  isObjectBody, isPositiveInt, normalizePlate, optionalText, parseDateTime,
} from '../utils/validate.js';
import { DAY_MS } from '../utils/time.js';
import type { DoubleParkingBody, DoubleParkingUpdateBody, IdParams } from '../types.js';

const MAX_BLOCKED = 5;
const MEMO_MAX = 100;

// GET /double-parkings/active — 관리자 자신의 단지에 한정한 현황판.
export const active: RequestHandler = async (req, res) => {
  const items = await store.findActiveForComplex(getUser(req.session).complexId);
  const now = new Date();
  res.json({
    calculatedAt: now,
    summary: {
      active: items.length,
      overdue: items.filter((item) => item.expectedMoveAt <= now).length,
      pending: items.reduce((sum, item) => sum + item.targets.filter((target) => target.moveRequests[0]?.status === 'PENDING').length, 0),
    },
    items,
  });
};

// ── 보조 함수 ─────────────────────────────────────────

// 이동 예정 시각 규칙 — 통과하면 Date, 위반하면 오류 메시지
function parseExpectedMoveAt(value: unknown): Date | string {
  const date = parseDateTime(value);
  if (!date) return 'expectedMoveAt은 시간대를 포함한 ISO 8601 형식이어야 함';
  const now = Date.now();
  if (date.getTime() <= now) return '이동 예정 시각은 현재 이후여야 함';
  // 이중주차는 단기간의 상황이므로 하루를 넘는 시각은 입력 실수로 판단
  if (date.getTime() > now + DAY_MS) return '이동 예정 시각은 24시간 이내';
  return date;
}

// ── 요청 처리 함수 ────────────────────────────────────

// POST /double-parkings — 고유①
// ① 형식 400 → ② 내 차량 404 · 403 → ③ 진행 중 이중주차 409
// → ④ 같은 단지 차량번호 대조 404 → ⑤ 본인 차량 400 → ⑥ 저장 + 소유주 알림 201
export const create: RequestHandler<{}, unknown, DoubleParkingBody | undefined> =
  async (req, res) => {
    const body = req.body;
    if (!body || !isObjectBody(body)) {
      res.status(400).json({ message: '이중주차 정보가 필요함' });
      return;
    }
    const { vehicleId, blockedPlates } = body;
    if (!isPositiveInt(vehicleId)) {
      res.status(400).json({ message: 'vehicleId는 1 이상의 정수' });
      return;
    }
    if (!Array.isArray(blockedPlates)
      || blockedPlates.length < 1 || blockedPlates.length > MAX_BLOCKED) {
      res.status(400).json({ message: `막힌 차량번호를 1~${MAX_BLOCKED}개 입력` });
      return;
    }
    const plateSet = new Set<string>();
    for (const value of blockedPlates) {
      const plate = normalizePlate(value);
      if (plate === null) {
        res.status(400).json({ message: `차량번호 형식이 올바르지 않음: ${String(value)}` });
        return;
      }
      plateSet.add(plate);   // 같은 번호를 두 번 입력해도 대상은 하나 (입력 순서 유지)
    }
    const plates = [...plateSet];

    const expectedMoveAt = parseExpectedMoveAt(body.expectedMoveAt);
    if (typeof expectedMoveAt === 'string') {
      res.status(400).json({ message: expectedMoveAt });
      return;
    }
    const memo = optionalText(body.locationMemo, MEMO_MAX);
    if (memo === null) {
      res.status(400).json({ message: `locationMemo는 ${MEMO_MAX}자 이하의 문자열` });
      return;
    }

    const user = getUser(req.session);
    const vehicle = await vehicleStore.findById(vehicleId);
    if (!vehicle) {
      res.status(404).json({ message: '차량 없음' });
      return;
    }
    if (vehicle.ownerId !== user.userId) {
      res.status(403).json({ message: '본인 차량만 이중주차로 등록 가능' });
      return;
    }
    if (await store.hasActiveByVehicle(vehicle.id)) {
      res.status(409).json({ message: '이미 이동 완료되지 않은 이중주차가 있음' });
      return;
    }

    // 같은 단지에 등록된 차량번호와 대조 — 하나라도 없으면 아무것도 저장하지 않음
    // (일부만 저장하면 알림을 받지 못한 차주가 있는지 사용자가 모를 수 있음)
    const found = await vehicleStore.findByPlates(user.complexId, plates);
    const byPlate = new Map(found.map((v) => [v.plate, v]));
    const unmatchedPlates = plates.filter((plate) => !byPlate.has(plate));
    if (unmatchedPlates.length > 0) {
      res.status(404).json({
        message: '같은 단지에 등록되지 않은 차량번호가 있음', unmatchedPlates,
      });
      return;
    }
    // DB 조회 순서가 아닌 입력 순서로 정렬
    const blockedVehicles = plates.flatMap((plate) => byPlate.get(plate) ?? []);
    if (blockedVehicles.some((v) => v.ownerId === user.userId)) {
      res.status(400).json({ message: '본인 차량은 막힌 차량으로 등록할 수 없음' });
      return;
    }

    const created = await store.createWithTargets({
      vehicle: { id: vehicle.id, plate: vehicle.plate },
      blockedVehicles,
      expectedMoveAt,
      locationMemo: memo === '' ? null : memo,
    });
    res.status(201).json(created);
  };

// GET /double-parkings/mine — 내가 이중주차한 목록
export const mine: RequestHandler = async (req, res) => {
  res.json(await store.findByParker(getUser(req.session).userId));
};

// GET /double-parkings/blocked — 내 차량 차단 현황
export const blocked: RequestHandler = async (req, res) => {
  res.json(await store.findBlockedByOwner(getUser(req.session).userId));
};

// GET /double-parkings/:id — 이중주차한 차주와 막힌 차주만 조회 가능
export const getById: RequestHandler<IdParams> = async (req, res) => {
  const doubleParking = await store.findDetail(Number(req.params.id));
  if (!doubleParking) {
    res.status(404).json({ message: '이중주차 없음' });
    return;
  }
  const { userId } = getUser(req.session);
  const related = doubleParking.vehicle.ownerId === userId
    || doubleParking.targets.some((t) => t.blockedVehicle.ownerId === userId);
  if (!related) {
    res.status(403).json({ message: '관련된 사용자만 조회 가능' });
    return;
  }
  res.json(doubleParking);
};

// PATCH /double-parkings/:id — 이동 예정 시각, 위치 메모 수정
// ① 형식 400 → ② 404 → ③ 차주 본인 403 → ④ 이미 완료 409
export const update:
  RequestHandler<IdParams, unknown, DoubleParkingUpdateBody | undefined> =
  async (req, res) => {
    const body = req.body;
    if (!body || !isObjectBody(body)
      || (body.expectedMoveAt === undefined && body.locationMemo === undefined)) {
      res.status(400).json({ message: 'expectedMoveAt, locationMemo 중 하나 이상이 필요함' });
      return;
    }
    const changes: { expectedMoveAt?: Date; locationMemo?: string | null } = {};
    if (body.expectedMoveAt !== undefined) {
      const expectedMoveAt = parseExpectedMoveAt(body.expectedMoveAt);
      if (typeof expectedMoveAt === 'string') {
        res.status(400).json({ message: expectedMoveAt });
        return;
      }
      changes.expectedMoveAt = expectedMoveAt;
    }
    if (body.locationMemo !== undefined) {
      const memo = optionalText(body.locationMemo, MEMO_MAX);
      if (memo === null) {
        res.status(400).json({ message: `locationMemo는 ${MEMO_MAX}자 이하의 문자열` });
        return;
      }
      changes.locationMemo = memo === '' ? null : memo;
    }

    const doubleParking = await store.findDetail(Number(req.params.id));
    if (!doubleParking) {
      res.status(404).json({ message: '이중주차 없음' });
      return;
    }
    if (doubleParking.vehicle.ownerId !== getUser(req.session).userId) {
      res.status(403).json({ message: '이중주차한 차주만 수정 가능' });
      return;
    }
    if (doubleParking.status !== 'ACTIVE') {
      res.status(409).json({ message: '이미 이동 완료된 이중주차' });
      return;
    }
    res.json(await store.update(doubleParking.id, changes, {
      parkerPlate: doubleParking.vehicle.plate,
      ownerIds: store.uniqueOwnerIds(doubleParking.targets),
    }));
  };

// POST /double-parkings/:id/complete — 고유② 이동 완료: 차단 상태와 진행 중 요청 종료
// ① 404 → ② 차주 본인 403 → ③ 이미 완료 409
export const complete: RequestHandler<IdParams> = async (req, res) => {
  const doubleParking = await store.findDetail(Number(req.params.id));
  if (!doubleParking) {
    res.status(404).json({ message: '이중주차 없음' });
    return;
  }
  if (doubleParking.vehicle.ownerId !== getUser(req.session).userId) {
    res.status(403).json({ message: '이중주차한 차주만 이동 완료 가능' });
    return;
  }
  if (doubleParking.status !== 'ACTIVE') {
    res.status(409).json({ message: '이미 이동 완료된 이중주차' });
    return;
  }
  res.json(await store.complete(doubleParking.id, {
    parkerPlate: doubleParking.vehicle.plate,
    ownerIds: store.uniqueOwnerIds(doubleParking.targets),
  }));
};
