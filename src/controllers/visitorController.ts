// 김명관 / 60220889
// visitorController — 방문차량 등록(주요 데이터)의 CRUD·검색과 고유③ 구역 안내

import type { RequestHandler, Response } from 'express';
import * as store from '../stores/visitorStore.js';
import * as zoneStore from '../stores/zoneStore.js';
import { getUser } from '../middlewares/requireLogin.js';
import {
  isDateString, isObjectBody, normalizePlate, optionalText, parseDateTime,
} from '../utils/validate.js';
import { DAY_MS, kstDayRange } from '../utils/time.js';
import { buildZoneGuide } from '../utils/zoneGuide.js';
import type { IdParams, VisitorBody, VisitorQuery } from '../types.js';

const MAX_VISIT_DAYS = 7;
const MEMO_MAX = 100;
const PLATE_MESSAGE = '차량번호 형식이 올바르지 않음 (예: 12가3456)';
const TIME_MESSAGE = 'startAt과 endAt은 시간대를 포함한 ISO 8601 형식이어야 함';

// ── 보조 함수 ─────────────────────────────────────────

// 방문 기간 규칙 — 위반하면 오류 메시지, 통과하면 null
function periodError(startAt: Date, endAt: Date): string | null {
  if (endAt <= startAt) return '종료 시각은 시작 시각보다 늦어야 함';
  if (endAt.getTime() - startAt.getTime() > MAX_VISIT_DAYS * DAY_MS) {
    return `방문 기간은 최대 ${MAX_VISIT_DAYS}일`;
  }
  return null;
}

// 고유③ — 방문 시간 동안 이용할 수 있는 구역 안내
async function guideFor(complexId: number, startAt: Date, endAt: Date) {
  const zones = await zoneStore.findZonesForGuide(complexId, startAt, endAt);
  return buildZoneGuide(zones, startAt, endAt);
}

function sendOverlap(res: Response): void {
  res.status(409).json({ message: store.OVERLAP_MESSAGE });
}

// ── 요청 처리 함수 ────────────────────────────────────

// GET /visitors?plate=&date= — 목록과 검색
// 입주민은 본인 등록만, 관리사무소는 같은 단지 전체
export const list: RequestHandler<{}, unknown, unknown, VisitorQuery> =
  async (req, res) => {
    const user = getUser(req.session);
    const filter: store.VisitorFilter = {};
    if (user.role === 'ADMIN') filter.complexId = user.complexId;
    else filter.userId = user.userId;

    const { plate, date } = req.query;
    if (plate !== undefined) {
      if (typeof plate !== 'string') {
        res.status(400).json({ message: 'plate는 문자열이어야 함' });
        return;
      }
      const value = plate.replace(/\s+/g, '');
      if (value !== '') filter.plate = value;
    }
    if (date !== undefined && date !== '') {
      if (!isDateString(date)) {
        res.status(400).json({ message: 'date는 YYYY-MM-DD 형식이어야 함' });
        return;
      }
      filter.range = kstDayRange(date);
    }
    res.json(await store.findAll(filter));
  };

// GET /visitors/:id — ① 404 → ② 본인 또는 같은 단지 관리자 403 → 상세 + 구역 안내
export const getById: RequestHandler<IdParams> = async (req, res) => {
  const visitor = await store.findById(Number(req.params.id));
  if (!visitor) {
    res.status(404).json({ message: '방문차량 없음' });
    return;
  }
  const user = getUser(req.session);
  const isOwner = visitor.userId === user.userId;
  const isComplexAdmin = user.role === 'ADMIN' && visitor.user.complexId === user.complexId;
  if (!isOwner && !isComplexAdmin) {
    res.status(403).json({ message: '본인이 등록한 방문차량만 조회 가능' });
    return;
  }
  const { complexId, ...owner } = visitor.user;
  const zoneGuide = await guideFor(complexId, visitor.startAt, visitor.endAt);
  res.json({ ...visitor, user: owner, zoneGuide });
};

// POST /visitors — ① 형식 400 → ② 기간 규칙 400 → ③ 같은 차량 기간 겹침 409
export const create: RequestHandler<{}, unknown, VisitorBody | undefined> =
  async (req, res) => {
    const body = req.body;
    if (!body || !isObjectBody(body)) {
      res.status(400).json({ message: '방문차량 정보가 필요함' });
      return;
    }
    const plate = normalizePlate(body.plate);
    if (plate === null) {
      res.status(400).json({ message: PLATE_MESSAGE });
      return;
    }
    const startAt = parseDateTime(body.startAt);
    const endAt = parseDateTime(body.endAt);
    if (!startAt || !endAt) {
      res.status(400).json({ message: TIME_MESSAGE });
      return;
    }
    const invalid = periodError(startAt, endAt);
    if (invalid) {
      res.status(400).json({ message: invalid });
      return;
    }
    const memo = optionalText(body.memo, MEMO_MAX);
    if (memo === null) {
      res.status(400).json({ message: `memo는 ${MEMO_MAX}자 이하의 문자열` });
      return;
    }

    const { userId, complexId } = getUser(req.session);
    if (await store.hasOverlap({ complexId, plate, startAt, endAt })) {
      sendOverlap(res);
      return;
    }
    // 저장과 구역 안내 계산은 서로 관계없으므로 동시에 실행 (원격 DB 대기 시간 단축)
    const [visitor, zoneGuide] = await Promise.all([
      store.create(userId, complexId, { plate, startAt, endAt, memo }),
      guideFor(complexId, startAt, endAt),
    ]);
    res.status(201).json({ ...visitor, zoneGuide });
  };

// PATCH /visitors/:id
// ① 수정 항목 없음 · 형식 400 → ② 404 → ③ 작성자 본인 403 → ④ 기간 규칙 400 → ⑤ 겹침 409
export const update: RequestHandler<IdParams, unknown, VisitorBody | undefined> =
  async (req, res) => {
    const body = req.body;
    if (!body || !isObjectBody(body)) {
      res.status(400).json({ message: '수정할 정보가 필요함' });
      return;
    }
    if (body.plate === undefined && body.startAt === undefined
      && body.endAt === undefined && body.memo === undefined) {
      res.status(400).json({ message: 'plate, startAt, endAt, memo 중 하나 이상이 필요함' });
      return;
    }

    const changes: Partial<store.VisitorData> = {};
    if (body.plate !== undefined) {
      const plate = normalizePlate(body.plate);
      if (plate === null) {
        res.status(400).json({ message: PLATE_MESSAGE });
        return;
      }
      changes.plate = plate;
    }
    if (body.startAt !== undefined) {
      const startAt = parseDateTime(body.startAt);
      if (!startAt) {
        res.status(400).json({ message: TIME_MESSAGE });
        return;
      }
      changes.startAt = startAt;
    }
    if (body.endAt !== undefined) {
      const endAt = parseDateTime(body.endAt);
      if (!endAt) {
        res.status(400).json({ message: TIME_MESSAGE });
        return;
      }
      changes.endAt = endAt;
    }
    if (body.memo !== undefined) {
      const memo = optionalText(body.memo, MEMO_MAX);
      if (memo === null) {
        res.status(400).json({ message: `memo는 ${MEMO_MAX}자 이하의 문자열` });
        return;
      }
      changes.memo = memo;
    }

    const id = Number(req.params.id);
    const visitor = await store.findById(id);
    if (!visitor) {
      res.status(404).json({ message: '방문차량 없음' });
      return;
    }
    // 관리사무소도 다른 사람의 등록은 조회만 가능하고 수정할 수 없음
    if (visitor.userId !== getUser(req.session).userId) {
      res.status(403).json({ message: '본인이 등록한 방문차량만 수정 가능' });
      return;
    }

    // 일부 필드만 보내도 수정 후의 전체 값이 규칙을 지켜야 하므로 기존 값과 합쳐 검사
    const next: store.VisitorData = {
      plate: changes.plate ?? visitor.plate,
      startAt: changes.startAt ?? visitor.startAt,
      endAt: changes.endAt ?? visitor.endAt,
      memo: changes.memo ?? visitor.memo,
    };
    const invalid = periodError(next.startAt, next.endAt);
    if (invalid) {
      res.status(400).json({ message: invalid });
      return;
    }
    const { complexId } = visitor.user;
    if (await store.hasOverlap({
      complexId, plate: next.plate, startAt: next.startAt, endAt: next.endAt, excludeId: id,
    })) {
      sendOverlap(res);
      return;
    }

    const [updated, zoneGuide] = await Promise.all([
      store.update(id, complexId, next),
      guideFor(complexId, next.startAt, next.endAt),
    ]);
    res.json({ ...updated, zoneGuide });
  };

// DELETE /visitors/:id — ① 404 → ② 작성자 본인 403 → 204
export const remove: RequestHandler<IdParams> = async (req, res) => {
  const visitor = await store.findById(Number(req.params.id));
  if (!visitor) {
    res.status(404).json({ message: '방문차량 없음' });
    return;
  }
  if (visitor.userId !== getUser(req.session).userId) {
    res.status(403).json({ message: '본인이 등록한 방문차량만 삭제 가능' });
    return;
  }
  await store.remove(visitor.id);
  res.status(204).end();
};
