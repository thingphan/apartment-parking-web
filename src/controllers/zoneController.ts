// 김명관 / 60220889
// zoneController — 주차 구역, 구역 통제 일정, 고유③ 구역 안내

import type { RequestHandler } from 'express';
import * as store from '../stores/zoneStore.js';
import { getUser } from '../middlewares/requireLogin.js';
import { cleanText, isObjectBody, parseDateTime } from '../utils/validate.js';
import { DAY_MS } from '../utils/time.js';
import { buildZoneGuide } from '../utils/zoneGuide.js';
import type { ClosureBody, GuideQuery, IdParams } from '../types.js';

const TIME_MESSAGE = 'startAt과 endAt은 시간대를 포함한 ISO 8601 형식이어야 함';

// GET /zones — 지도 화면용: 내 단지의 구역과 현재 통제 여부
export const list: RequestHandler = async (req, res) => {
  const { complexId } = getUser(req.session);
  const zones = await store.findZonesWithCurrentClosure(complexId, new Date());
  res.json(zones.map(({ closures, complexId: _, ...zone }) => {
    const current = closures[0];
    return {
      ...zone,
      closedNow: current !== undefined,
      currentClosure: current
        ? { startAt: current.startAt, endAt: current.endAt, reason: current.reason }
        : null,
    };
  }));
};

// GET /zones/guide?startAt=&endAt= — 고유③ 등록 전에 이용 가능한 구역 미리 보기
export const guide: RequestHandler<{}, unknown, unknown, GuideQuery> =
  async (req, res) => {
    const startAt = parseDateTime(req.query.startAt);
    const endAt = parseDateTime(req.query.endAt);
    if (!startAt || !endAt) {
      res.status(400).json({ message: TIME_MESSAGE });
      return;
    }
    if (endAt <= startAt) {
      res.status(400).json({ message: '종료 시각은 시작 시각보다 늦어야 함' });
      return;
    }
    if (endAt.getTime() - startAt.getTime() > 7 * DAY_MS) {
      res.status(400).json({ message: '방문 기간은 최대 7일' });
      return;
    }
    const { complexId } = getUser(req.session);
    const zones = await store.findZonesForGuide(complexId, startAt, endAt);
    res.json(buildZoneGuide(zones, startAt, endAt));
  };

// GET /zones/:id — 구역 상세. 다른 단지의 구역은 존재하지 않는 것으로 처리
export const getById: RequestHandler<IdParams> = async (req, res) => {
  const zone = await store.findById(Number(req.params.id), new Date());
  if (!zone || zone.complexId !== getUser(req.session).complexId) {
    res.status(404).json({ message: '구역 없음' });
    return;
  }
  res.json(zone);
};

// GET /zones/closures — 관리사무소: 단지의 통제 일정 전체
export const listClosures: RequestHandler = async (req, res) => {
  res.json(await store.findClosuresByComplex(getUser(req.session).complexId));
};

// POST /zones/:id/closures — ① 형식 400 → ② 구역 404 → ③ 시간 겹침 409
export const createClosure: RequestHandler<IdParams, unknown, ClosureBody | undefined> =
  async (req, res) => {
    const body = req.body;
    if (!body || !isObjectBody(body)) {
      res.status(400).json({ message: '통제 일정 정보가 필요함' });
      return;
    }
    const startAt = parseDateTime(body.startAt);
    const endAt = parseDateTime(body.endAt);
    if (!startAt || !endAt) {
      res.status(400).json({ message: TIME_MESSAGE });
      return;
    }
    if (endAt <= startAt) {
      res.status(400).json({ message: '종료 시각은 시작 시각보다 늦어야 함' });
      return;
    }
    const reason = cleanText(body.reason, 50);
    if (reason === null) {
      res.status(400).json({ message: 'reason은 1~50자' });
      return;
    }

    const zoneId = Number(req.params.id);
    const zone = await store.findById(zoneId, new Date());
    if (!zone || zone.complexId !== getUser(req.session).complexId) {
      res.status(404).json({ message: '구역 없음' });
      return;
    }
    if (await store.hasClosureOverlap(zoneId, startAt, endAt)) {
      res.status(409).json({ message: store.CLOSURE_OVERLAP_MESSAGE });
      return;
    }
    res.status(201).json(await store.createClosure({ zoneId, startAt, endAt, reason }));
  };

// DELETE /zones/closures/:id — 관리사무소: 통제 일정 삭제
export const removeClosure: RequestHandler<IdParams> = async (req, res) => {
  const closure = await store.findClosureById(Number(req.params.id));
  if (!closure || closure.zone.complexId !== getUser(req.session).complexId) {
    res.status(404).json({ message: '통제 일정 없음' });
    return;
  }
  await store.removeClosure(closure.id);
  res.status(204).end();
};
