// 김명관 / 60220889
// 시드 데이터 — npm run reset → 테이블 초기화(migrate reset) 후 이 파일 실행(db seed)
// 순서대로 하나씩 등록하므로 id가 항상 같음 (requests.http가 이 id를 사용)

import bcrypt from 'bcrypt';
import { prisma } from '../src/db.js';
import { doubleParked } from '../src/utils/notifyText.js';
import { HOUR_MS } from '../src/utils/time.js';

// 시드 계정 공통 비밀번호 (테스트용)
const PASSWORD = 'pass1234';

// 실행 시각 기준 상대 시각 — hours가 음수면 과거
const seedNow = new Date();
const h = (hours: number) => new Date(seedNow.getTime() + hours * HOUR_MS);
// 고정 시각은 한국 시간(+09:00)으로 명시
const kst = (value: string) => new Date(`${value}:00+09:00`);

const complexes = ['명지숲마을', '솔빛마을'];   // id 1, 2

const users = [   // id 1~5
  { email: 'admin@test.com', name: '관리사무소', role: 'ADMIN', complexId: 1 },
  { email: 'a@test.com', name: '홍길동', role: 'RESIDENT', complexId: 1 },
  { email: 'b@test.com', name: '이서연', role: 'RESIDENT', complexId: 1 },
  { email: 'c@test.com', name: '박지호', role: 'RESIDENT', complexId: 1 },
  { email: 'd@test.com', name: '최유나', role: 'RESIDENT', complexId: 2 },
];

const vehicles = [   // id 1~6
  { plate: '12가3456', ownerId: 2, complexId: 1 },
  { plate: '34나5678', ownerId: 2, complexId: 1 },
  { plate: '56다7890', ownerId: 3, complexId: 1 },
  { plate: '78라1234', ownerId: 4, complexId: 1 },
  { plate: '22사3333', ownerId: 4, complexId: 1 },
  { plate: '90마5678', ownerId: 5, complexId: 2 },
];

const zones = [   // id 1~7 — 1단지 108면, 2단지 60면
  { complexId: 1, floor: 'B1', name: 'A구역', spaceCount: 30, allowedType: 'ALL' },
  { complexId: 1, floor: 'B1', name: 'B구역', spaceCount: 20, allowedType: 'RESIDENT' },
  { complexId: 1, floor: 'B2', name: 'A구역', spaceCount: 40, allowedType: 'ALL' },
  { complexId: 1, floor: 'B2', name: 'B구역', spaceCount: 10, allowedType: 'VISITOR' },
  { complexId: 1, floor: '지상', name: '방문자 구역', spaceCount: 8, allowedType: 'VISITOR' },
  { complexId: 2, floor: 'B1', name: 'A구역', spaceCount: 50, allowedType: 'ALL' },
  { complexId: 2, floor: '지상', name: '방문자 구역', spaceCount: 10, allowedType: 'VISITOR' },
];

const closures = [   // id 1~3
  { zoneId: 3, startAt: kst('2026-12-20T10:00'), endAt: kst('2026-12-20T14:00'), reason: '바닥 물청소' },
  { zoneId: 4, startAt: kst('2026-12-20T16:00'), endAt: kst('2026-12-20T18:00'), reason: '주차선 도색' },
  // 지도 화면의 "통제 중" 표시 확인용 — 입주민 전용 구역이라 방문차량 안내에는 영향 없음
  { zoneId: 2, startAt: h(-1), endAt: h(24 * 30), reason: '전기차 충전기 설치 공사' },
];

const visitors = [   // id 1~4
  { userId: 2, plate: '23하4567', startAt: kst('2026-12-20T09:00'), endAt: kst('2026-12-20T18:00'), memo: '부모님 방문' },
  { userId: 2, plate: '45허6789', startAt: kst('2026-12-24T18:00'), endAt: kst('2026-12-25T12:00'), memo: '친구 방문' },
  { userId: 3, plate: '67호8901', startAt: kst('2026-12-20T13:00'), endAt: kst('2026-12-20T15:00'), memo: '인테리어 견적 방문' },
  { userId: 5, plate: '89하1234', startAt: kst('2026-12-20T10:00'), endAt: kst('2026-12-20T12:00'), memo: '가족 방문' },
];

// 집계 기준(6시간 전)과 이후의 모의 입·출차 수
const baselines = [
  { complexId: 1, vehicleCount: 80, inCount: 12, outCount: 5 },   // 추정 87대, 여유 21면
  { complexId: 2, vehicleCount: 30, inCount: 3, outCount: 1 },    // 추정 32대, 여유 28면
];

async function main(): Promise<void> {
  // 이미 데이터가 있으면 입력하지 않음 — npm run reset은 테이블을 비운 뒤 실행
  if (await prisma.user.count() > 0) {
    console.log('이미 데이터가 있음 — npm run reset으로 초기화한 뒤 다시 실행');
    return;
  }

  for (const name of complexes) {
    await prisma.complex.create({ data: { name } });
  }

  // 시드 사용자도 bcrypt 해시로 저장해야 로그인 가능
  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  for (const user of users) {
    await prisma.user.create({ data: { ...user, passwordHash } });
  }

  for (const vehicle of vehicles) {
    await prisma.vehicle.create({ data: vehicle });
  }
  for (const zone of zones) {
    await prisma.parkingZone.create({ data: zone });
  }
  for (const closure of closures) {
    await prisma.zoneClosure.create({ data: closure });
  }
  for (const visitor of visitors) {
    await prisma.visitorVehicle.create({ data: visitor });
  }

  // 진행 중인 이중주차 1건 — C(78라1234)가 A(34나5678)를 막고 있음
  const expectedMoveAt = h(10);
  const memo = 'B1 A구역 12번 기둥 앞';
  await prisma.doubleParking.create({
    data: { vehicleId: 4, expectedMoveAt, locationMemo: memo },
  });
  await prisma.doubleParkingTarget.create({
    data: { doubleParkingId: 1, blockedVehicleId: 2 },
  });
  await prisma.notification.create({
    data: {
      userId: 2,
      type: 'DOUBLE_PARKED',
      message: doubleParked('78라1234', '34나5678', expectedMoveAt, memo),
      doubleParkingId: 1,
    },
  });

  for (const baseline of baselines) {
    const { complexId, vehicleCount, inCount, outCount } = baseline;
    const created = await prisma.countBaseline.create({
      data: { complexId, vehicleCount, startedAt: h(-6) },
    });
    // 입·출차 시각을 집계 시작(6시간 전)과 현재 사이에 20분 간격으로 분산
    const types = [
      ...Array<string>(inCount).fill('IN'),
      ...Array<string>(outCount).fill('OUT'),
    ];
    await prisma.entryExitLog.createMany({
      data: types.map((type, i) => ({
        baselineId: created.id, type, occurredAt: h(-6 + (i + 1) / 3),
      })),
    });
  }

  console.log(`시드 완료: 단지 ${complexes.length}곳, 사용자 ${users.length}명, `
    + `차량 ${vehicles.length}대, 구역 ${zones.length}곳, 방문차량 ${visitors.length}건`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
