# 아파트 주차장 관리 웹 — 구현 계획서 (PLAN.md)

## 2026-11-29 확정 변경 사항

아래 항목은 사용자 요청으로 반영한 최신 설계이며, 본문의 초기 계획과 다르면 이 항목을 우선합니다.

- 서비스명은 **차곡차곡**. 데스크톱·모바일의 다섯 메뉴를 통일하고, 이중주차 안에 **내 차가 막혔어요 / 내가 막았어요** 탭을 둡니다.
- 알림은 종 아이콘과 전용 목록(`/notifications.html`)으로 통합합니다. 홈과 이중주차 탭의 중복 알림 목록은 제거합니다.
- `PENDING` 표시는 요청자에게 **응답 대기**, 이중주차 차주에게 **응답 필요**입니다. 요청 상세의 뒤로 가기는 역할별 탭으로 연결합니다.
- 진행 중 이중주차가 없으면 모바일에서 등록 양식을 먼저 배치합니다. 번호판에는 얇은 테두리를 유지합니다.
- 요청자는 확정 전(`PENDING`, `PROPOSED`) 요청을 `POST /move-requests/:id/cancel`로 취소할 수 있습니다. `CANCELLED` 상태와 상대방 알림을 함께 저장하며 예정 시각은 바꾸지 않습니다. 자동 만료 대신 명시적 취소를 채택했습니다.
- 예정 시각이 지나면 지연 표시와 `POST /targets/:id/remind` 재알림을 제공합니다. 막힌 차주만 보낼 수 있고 같은 이중주차 건에 5분 간격을 둡니다. 시간 경과만으로 이동 완료를 추정하지 않습니다.
- 관리자 현황판(`/admin-double-parking.html`)과 `GET /double-parkings/active`는 로그인한 관리자의 단지에 한정합니다.
- 이중주차 행 잠금과 조건부 요청 상태 갱신으로 요청 생성·취소·응답·완료의 경합을 처리합니다.
- 기존 평가 요청 01~70은 유지하고 71~98을 추가했습니다. `npm run test:parking`은 별도 임시 스키마에서 전체 요청과 동시성·권한을 검증한 뒤 정리합니다.
- 상세 API 규칙과 질의응답은 `README.md`의 **요청 취소 · 지연 재알림 · 관리자 현황**, **질의응답 대비**를 참고합니다.

> 고급웹프로그래밍 2026-2 기말 프로젝트 · 60220889 김명관
> 이 문서는 **구현 담당자(AI 모델 포함)가 위에서부터 순서대로 그대로 따라 하면 완성**되도록 작성한 계획서다.
> 결정이 필요한 부분은 모두 확정해 두었다. 문서와 다르게 구현해야 할 이유가 생기면 **임의로 바꾸지 말고 사용자에게 먼저 질문**한다.

---

## 0. 꼭 지켜야 할 규칙 (채점 기준에서 나온 것)

| # | 규칙 | 이유 |
|---|---|---|
| R1 | 과제3(`../과제3-reading-log`)과 같은 기술 스택·버전·구조를 쓴다: Express 5 + TypeScript + Prisma 7(`prisma-client` generator, `@prisma/adapter-pg`) + Supabase PostgreSQL, ESM(`"type": "module"`), import 경로는 `.js` 확장자 | 수업 방식과 동일해야 평가 환경에서 그대로 실행됨 |
| R2 | 테이블 변경은 **반드시 `schema.prisma` 수정 → `npx prisma migrate dev --name ...`**. `db push`나 Supabase Table Editor 직접 수정 금지 | 평가자는 `migrations/` 기록으로 DB를 만든다 |
| R3 | `npm run reset` = `prisma migrate reset --force && prisma db seed` 로 DB 초기화+시드. 시드는 **항상 같은 id**가 나오도록 순서대로 create | requests.http가 id를 하드코딩함 |
| R4 | `requests.http`는 reset 직후 **01번부터 끝까지 순서대로 실행하면 모든 요청이 제목의 상태 코드와 일치**해야 함. 제목 형식 `### 01. 설명 → 201` | 소스 코드 점수의 핵심 |
| R5 | 오류 응답은 항상 `{ "message": "..." }` JSON (추가 필드 허용: `code`, `unmatchedPlates` 등) | 과제3과 동일 |
| R6 | 비밀번호는 `bcrypt`로 해시, 로그인 상태는 `express-session` 세션 | 제안서·평가 기준 |
| R7 | Router ↔ Controller ↔ Store 분리. Controller = 입력 검증·권한·상태 코드 결정, Store = DB 접근(HTTP 모름) | 서버 구조 점수 |
| R8 | 핵심 기능마다 "왜 이렇게 하는지" 설명하는 **의미 있는 한국어 주석** (파일 머리 주석 + 규칙/판단 조건 주석) | 주석 2점 + 질의응답 대비 |
| R9 | 모든 파일 머리에 `// 김명관 / 60220889` | 과제3 관례 |
| R10 | 제출 zip에는 `node_modules`, `.env`, `src/generated` 제외 | 감점 방지 |
| R11 | 화면 JS에서 사용자 입력/서버 데이터를 DOM에 넣을 때는 `textContent` 사용 (`innerHTML`에 데이터 직접 삽입 금지) | XSS 방지 |

---

## 1. 확정된 설계 결정 요약

| 항목 | 결정 |
|---|---|
| 단지 | **다중 단지**. `Complex` 모델, 시드 2개 단지. 회원가입 시 단지 선택. 차량번호 매칭·구역·집계는 모두 "로그인 사용자의 단지" 기준 |
| 주요 데이터(CRUD) | **방문차량 등록(VisitorVehicle)** — 필수 요청 03~15에 사용 |
| 고유 기능 | 4개 모두 구현. ①이중주차 알림 자동 생성 ②이동 희망 시각 제안·비대면 응답 ③방문차량 등록과 구역 안내 ④단지 전체 주차 여유 안내 |
| 미등록 차량번호 | 이중주차 등록 시 하나라도 같은 단지에 없으면 **전체 거부 404** + `unmatchedPlates` 배열 |
| 알림 | DB 알림함 + 상단 메뉴 배지(20초마다 fetch 폴링) + **브라우저 Notification API 팝업**(권한 허용 시) |
| 비밀번호 | `bcrypt` (saltRounds 10) |
| 화면 | 멀티 페이지 HTML + 화면별 JS + 공통 `common.js` / `style.css` (`public/` 폴더, `express.static`) |
| 시간 | DB에는 UTC(`DateTime`). 서버의 알림 문구·날짜 필터는 **KST(Asia/Seoul) 고정**. 클라이언트는 ISO 문자열로 전송 |
| 상태 값 | Prisma enum 대신 **String + TS 유니온 타입 + 타입 가드** (과제3 방식) |

---

## 2. 폴더 구조 (최종)

```
final_project/
├─ package.json / package-lock.json / tsconfig.json / prisma.config.ts
├─ .env.example / .gitignore / requests.http / README.md / PLAN.md
├─ prisma/
│  ├─ schema.prisma
│  ├─ seed.ts
│  └─ migrations/              ← migrate dev가 생성 (직접 작성 X)
├─ tools/
│  └─ run-requests.mjs         ← requests.http 자동 검증 스크립트(개발용, 제출해도 무방)
├─ src/
│  ├─ app.ts  config.ts  db.ts  types.ts
│  ├─ types/session.d.ts
│  ├─ utils/
│  │  ├─ validate.ts           ← 차량번호/시각/문자열 검증 함수
│  │  ├─ time.ts               ← KST 포맷, 날짜 범위
│  │  ├─ notifyText.ts         ← 알림 문구 생성
│  │  ├─ zoneGuide.ts          ← (고유③) 구역 안내 계산 — 순수 함수
│  │  └─ availability.ts       ← (고유④) 여유 면수 계산 — 순수 함수
│  ├─ middlewares/
│  │  ├─ errorHandlers.ts  requireLogin.ts  requireAdmin.ts  validateId.ts
│  ├─ routes/
│  │  ├─ authRouter.ts  complexRouter.ts  vehicleRouter.ts  visitorRouter.ts
│  │  ├─ zoneRouter.ts  doubleParkingRouter.ts  targetRouter.ts
│  │  ├─ moveRequestRouter.ts  notificationRouter.ts  parkingRouter.ts
│  ├─ controllers/  (Router와 1:1 — authController.ts … parkingController.ts)
│  └─ stores/
│     ├─ prismaError.ts  userStore.ts  complexStore.ts  vehicleStore.ts
│     ├─ visitorStore.ts  zoneStore.ts  doubleParkingStore.ts
│     ├─ moveRequestStore.ts  notificationStore.ts  parkingStore.ts
└─ public/
   ├─ index.html  login.html  signup.html  vehicles.html  map.html
   ├─ double-parking.html  blocks.html  move-request.html
   ├─ visitors.html  visitor-detail.html  visitor-form.html
   ├─ admin-closures.html  admin-visitors.html
   ├─ css/style.css
   └─ js/ common.js + 화면별 js (login.js, signup.js, …)
```

---

## 3. Phase 0 — 프로젝트 준비

### 3.1 사용자에게 받아야 할 것 (구현 시작 전에 질문)
- **Supabase 연결 문자열** (Connect → Session pooler). `npm run reset`이 DB를 전부 지우므로 **기말 프로젝트 전용 Supabase 프로젝트**를 쓰는 것을 권장한다고 안내.
- 받은 값으로 `final_project/.env` 작성 (이 파일은 제출하지 않음).

### 3.2 package.json
```json
{
  "name": "apartment-parking",
  "version": "1.0.0",
  "description": "고급웹프로그래밍 기말 프로젝트 — 아파트 주차장 관리 웹",
  "type": "module",
  "scripts": {
    "postinstall": "prisma generate",
    "dev": "tsx watch --env-file=.env src/app.ts",
    "check": "tsc --noEmit",
    "build": "tsc",
    "start": "node --env-file=.env dist/app.js",
    "reset": "prisma migrate reset --force && prisma db seed",
    "test:http": "node tools/run-requests.mjs"
  },
  "dependencies": {
    "@prisma/adapter-pg": "^7.10.1",
    "@prisma/client": "^7.10.1",
    "bcrypt": "^6.0.0",
    "express": "^5.3.0",
    "express-session": "^1.19.0",
    "pg": "^8.23.1"
  },
  "devDependencies": {
    "@types/bcrypt": "^6.0.0",
    "@types/express": "^5.0.6",
    "@types/express-session": "^1.19.0",
    "@types/node": "^26.6.5",
    "@types/pg": "^8.23.1",
    "prisma": "^7.10.1",
    "tsx": "^4.23.15",
    "typescript": "^7.0.2"
  }
}
```
- `prisma`는 반드시 `^7.10.1` (npm latest가 8.x rc로 나올 수 있음 — 7 버전 유지).
- 파일 작성 후 `npm install` → `package-lock.json` 생성 확인.

### 3.3 tsconfig.json
과제3의 `tsconfig.json`을 **그대로 복사** (`rootDir ./src`, `module nodenext`, `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `include: ["src"]`).
- `exactOptionalPropertyTypes` 때문에 선택 속성에 `undefined`를 대입하면 오류 → 객체는 **조건부로 속성을 추가**하는 방식으로 만든다 (과제3 `changes` 객체 방식).

### 3.4 prisma.config.ts — 과제3과 동일
```ts
import { defineConfig, env } from 'prisma/config';

// Prisma CLI는 --env-file을 거치지 않으므로 .env를 직접 읽음
process.loadEnvFile('.env');

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: { url: env('DATABASE_URL') },
});
```

### 3.5 .env.example
```
PORT=3000
# Supabase → Connect → Session pooler 연결 문자열
DATABASE_URL=
# 세션 서명 키 (그대로 사용해도 됨)
SESSION_SECRET=parking-final-session-secret-2026
```
> SESSION_SECRET에 기본값을 넣어 두는 이유: 평가자가 값을 비워 두면 서버가 시작되지 않아 "간단한 수정으로 실행되는 오류"(4점 감점)가 될 수 있음.

### 3.6 .gitignore
```
node_modules/
dist/
.env
src/generated/
```

---

## 4. Phase 1 — 데이터 모델 (prisma/schema.prisma)

### 4.1 관계 요약 (설명 문서 관계도에도 사용)
- Complex 1:N User, Vehicle, ParkingZone, CountBaseline
- User 1:N Vehicle(소유), VisitorVehicle, MoveRequest(요청자), Notification(수신자)
- Vehicle 1:N DoubleParking(이중주차한 차량), DoubleParkingTarget(막힌 차량)
- DoubleParking 1:N DoubleParkingTarget, Notification
- DoubleParkingTarget 1:N MoveRequest
- MoveRequest 1:N Notification
- ParkingZone 1:N ZoneClosure
- CountBaseline 1:N EntryExitLog

### 4.2 schema.prisma (그대로 작성)
```prisma
// 김명관 / 60220889
// 아파트 주차장 관리 웹 — 데이터 모델

generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
}

// 아파트 단지 — 차량번호 매칭, 주차 구역, 집계의 범위
model Complex {
  id        Int             @id @default(autoincrement())
  name      String          @unique
  users     User[]
  vehicles  Vehicle[]
  zones     ParkingZone[]
  baselines CountBaseline[]

  @@map("complexes")
}

// 사용자 — role: 'RESIDENT'(입주민) | 'ADMIN'(관리사무소)
model User {
  id            Int              @id @default(autoincrement())
  email         String           @unique
  passwordHash  String           @map("password_hash")
  name          String
  role          String           @default("RESIDENT")
  complexId     Int              @map("complex_id")
  createdAt     DateTime         @default(now()) @map("created_at")
  complex       Complex          @relation(fields: [complexId], references: [id])
  vehicles      Vehicle[]
  visitors      VisitorVehicle[]
  moveRequests  MoveRequest[]
  notifications Notification[]

  @@map("users")
}

// 주민 차량 — 같은 단지 안에서 차량번호는 하나만 등록 가능
model Vehicle {
  id             Int                   @id @default(autoincrement())
  plate          String
  complexId      Int                   @map("complex_id")
  ownerId        Int                   @map("owner_id")
  createdAt      DateTime              @default(now()) @map("created_at")
  complex        Complex               @relation(fields: [complexId], references: [id])
  owner          User                  @relation(fields: [ownerId], references: [id], onDelete: Cascade)
  doubleParkings DoubleParking[]
  blockedBy      DoubleParkingTarget[]

  @@unique([complexId, plate])
  @@map("vehicles")
}

// 이중주차 등록 — status: 'ACTIVE' | 'COMPLETED'
model DoubleParking {
  id             Int                   @id @default(autoincrement())
  vehicleId      Int                   @map("vehicle_id")
  locationMemo   String?               @map("location_memo")
  expectedMoveAt DateTime              @map("expected_move_at")
  status         String                @default("ACTIVE")
  createdAt      DateTime              @default(now()) @map("created_at")
  completedAt    DateTime?             @map("completed_at")
  vehicle        Vehicle               @relation(fields: [vehicleId], references: [id], onDelete: Cascade)
  targets        DoubleParkingTarget[]
  notifications  Notification[]

  @@map("double_parkings")
}

// 이중주차 대상 — 이중주차 1건이 막은 차량 1대
model DoubleParkingTarget {
  id               Int           @id @default(autoincrement())
  doubleParkingId  Int           @map("double_parking_id")
  blockedVehicleId Int           @map("blocked_vehicle_id")
  identifiedAt     DateTime      @default(now()) @map("identified_at")
  doubleParking    DoubleParking @relation(fields: [doubleParkingId], references: [id], onDelete: Cascade)
  blockedVehicle   Vehicle       @relation(fields: [blockedVehicleId], references: [id], onDelete: Cascade)
  moveRequests     MoveRequest[]

  @@unique([doubleParkingId, blockedVehicleId])
  @@map("double_parking_targets")
}

// 이동 요청 — status: 'PENDING' | 'PROPOSED' | 'ACCEPTED' | 'AGREED' | 'DECLINED' | 'CLOSED'
model MoveRequest {
  id            Int                 @id @default(autoincrement())
  targetId      Int                 @map("target_id")
  requesterId   Int                 @map("requester_id")
  desiredAt     DateTime            @map("desired_at")
  message       String              @default("")
  status        String              @default("PENDING")
  proposedAt    DateTime?           @map("proposed_at")
  createdAt     DateTime            @default(now()) @map("created_at")
  respondedAt   DateTime?           @map("responded_at")
  target        DoubleParkingTarget @relation(fields: [targetId], references: [id], onDelete: Cascade)
  requester     User                @relation(fields: [requesterId], references: [id], onDelete: Cascade)
  notifications Notification[]

  @@map("move_requests")
}

// 알림 — type은 4.3 표 참고
model Notification {
  id              Int            @id @default(autoincrement())
  userId          Int            @map("user_id")
  type            String
  message         String
  doubleParkingId Int?           @map("double_parking_id")
  moveRequestId   Int?           @map("move_request_id")
  isRead          Boolean        @default(false) @map("is_read")
  createdAt       DateTime       @default(now()) @map("created_at")
  user            User           @relation(fields: [userId], references: [id], onDelete: Cascade)
  doubleParking   DoubleParking? @relation(fields: [doubleParkingId], references: [id], onDelete: SetNull)
  moveRequest     MoveRequest?   @relation(fields: [moveRequestId], references: [id], onDelete: SetNull)

  @@index([userId, isRead])
  @@map("notifications")
}

// 주차 구역 — allowedType: 'ALL'(전체) | 'RESIDENT'(입주민 전용) | 'VISITOR'(방문차량 전용)
model ParkingZone {
  id          Int           @id @default(autoincrement())
  complexId   Int           @map("complex_id")
  floor       String
  name        String
  spaceCount  Int           @map("space_count")
  allowedType String        @map("allowed_type")
  complex     Complex       @relation(fields: [complexId], references: [id])
  closures    ZoneClosure[]

  @@unique([complexId, floor, name])
  @@map("parking_zones")
}

// 구역 통제 일정 (청소·공사)
model ZoneClosure {
  id        Int         @id @default(autoincrement())
  zoneId    Int         @map("zone_id")
  startAt   DateTime    @map("start_at")
  endAt     DateTime    @map("end_at")
  reason    String
  createdAt DateTime    @default(now()) @map("created_at")
  zone      ParkingZone @relation(fields: [zoneId], references: [id], onDelete: Cascade)

  @@map("zone_closures")
}

// 방문차량 등록 — 주요 데이터(CRUD)
model VisitorVehicle {
  id        Int      @id @default(autoincrement())
  userId    Int      @map("user_id")
  plate     String
  startAt   DateTime @map("start_at")
  endAt     DateTime @map("end_at")
  memo      String   @default("")
  createdAt DateTime @default(now()) @map("created_at")
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@map("visitor_vehicles")
}

// 주차 집계 기준 — 집계 시작 시각과 그 시점의 단지 내 차량 수
model CountBaseline {
  id           Int            @id @default(autoincrement())
  complexId    Int            @map("complex_id")
  startedAt    DateTime       @map("started_at")
  vehicleCount Int            @map("vehicle_count")
  createdAt    DateTime       @default(now()) @map("created_at")
  complex      Complex        @relation(fields: [complexId], references: [id])
  logs         EntryExitLog[]

  @@map("count_baselines")
}

// 입·출차 기록 — type: 'IN' | 'OUT'
model EntryExitLog {
  id         Int           @id @default(autoincrement())
  baselineId Int           @map("baseline_id")
  type       String
  occurredAt DateTime      @default(now()) @map("occurred_at")
  baseline   CountBaseline @relation(fields: [baselineId], references: [id], onDelete: Cascade)

  @@map("entry_exit_logs")
}
```

### 4.3 알림 type
| type | 받는 사람 | 발생 시점 |
|---|---|---|
| `DOUBLE_PARKED` | 막힌 차량 소유주 (대상마다 1건) | 이중주차 등록 |
| `TIME_CHANGED` | 막힌 차량 소유주 (소유주별 1건, 제외 대상 있음) | 이중주차 수정에서 시각 변경 / 요청 수락 / 제안 동의 |
| `MOVE_REQUESTED` | 이중주차 차주 | 이동 요청 등록 |
| `TIME_PROPOSED` | 요청자 | 이중주차 차주가 다른 시각 제안 |
| `REQUEST_ACCEPTED` | 요청자 | 이중주차 차주가 요청 수락 |
| `PROPOSAL_AGREED` | 이중주차 차주 | 요청자가 제안 시각에 동의 |
| `PROPOSAL_DECLINED` | 이중주차 차주 | 요청자가 제안 시각 거절 |
| `MOVED` | 막힌 차량 소유주 (소유주별 1건) | 이동 완료 |

### 4.4 마이그레이션
```bash
npx prisma migrate dev --name init
npx prisma generate
```
→ `prisma/migrations/<timestamp>_init/migration.sql` 생성 확인. 이후 스키마를 바꿀 일이 생기면 `--name <변경내용>`으로 새 마이그레이션 추가.

---

## 5. Phase 1 — 시드 데이터 (prisma/seed.ts)

**id가 항상 같도록 아래 순서대로 하나씩 create** (createMany 대신 for 루프 + create 권장. 알림은 createMany도 OK).
비밀번호는 전부 `pass1234` → `await bcrypt.hash('pass1234', 10)` 한 번 계산 후 재사용.
`seedNow = new Date()` 기준 상대 시각 함수 `h(n) = new Date(seedNow.getTime() + n * 3600_000)`.
고정 시각은 `new Date('2026-12-20T10:00:00+09:00')` 처럼 **+09:00을 명시**.
시작 시 `if (await prisma.user.count() > 0) return;` (과제3 seed 방식), 마지막에 `prisma.$disconnect()`.

### 5.1 단지
| id | name |
|---|---|
| 1 | 명지숲마을 |
| 2 | 솔빛마을 |

### 5.2 사용자 (비밀번호 모두 `pass1234`)
| id | email | name | role | complexId | 용도 |
|---|---|---|---|---|---|
| 1 | admin@test.com | 관리사무소 | ADMIN | 1 | 관리자 |
| 2 | a@test.com | 홍길동 | RESIDENT | 1 | **사용자 A** |
| 3 | b@test.com | 주민B | RESIDENT | 1 | **사용자 B** |
| 4 | c@test.com | 주민C | RESIDENT | 1 | 사용자 C |
| 5 | d@test.com | 주민D | RESIDENT | 2 | 다른 단지 사용자 |

### 5.3 주민 차량
| id | plate | owner | complex |
|---|---|---|---|
| 1 | 12가3456 | A(2) | 1 |
| 2 | 34나5678 | A(2) | 1 |
| 3 | 56다7890 | B(3) | 1 |
| 4 | 78라1234 | C(4) | 1 |
| 5 | 22사3333 | C(4) | 1 |
| 6 | 90마5678 | D(5) | 2 |

### 5.4 주차 구역
| id | complex | floor | name | spaceCount | allowedType |
|---|---|---|---|---|---|
| 1 | 1 | B1 | A구역 | 30 | ALL |
| 2 | 1 | B1 | B구역 | 20 | RESIDENT |
| 3 | 1 | B2 | A구역 | 40 | ALL |
| 4 | 1 | B2 | B구역 | 10 | VISITOR |
| 5 | 1 | 지상 | 방문자 구역 | 8 | VISITOR |
| 6 | 2 | B1 | A구역 | 50 | ALL |
| 7 | 2 | 지상 | 방문자 구역 | 10 | VISITOR |

→ 단지1 총 108면, 단지2 총 60면

### 5.5 구역 통제
| id | zone | startAt | endAt | reason |
|---|---|---|---|---|
| 1 | 3 (B2 A구역) | 2026-12-20T10:00+09:00 | 2026-12-20T14:00+09:00 | 바닥 물청소 |
| 2 | 4 (B2 B구역) | 2026-12-20T16:00+09:00 | 2026-12-20T18:00+09:00 | 주차선 도색 |
| 3 | 2 (B1 B구역) | h(-1) | h(24*30) | 전기차 충전기 설치 공사 |

(3번은 지도 화면에서 "현재 통제 중" 표시를 시연하기 위한 상대 시각 데이터. 입주민 전용 구역이라 방문 안내 결과에는 영향 없음)

### 5.6 방문차량 등록
| id | user | plate | startAt | endAt | memo |
|---|---|---|---|---|---|
| 1 | A | 23하4567 | 2026-12-20T09:00+09:00 | 2026-12-20T18:00+09:00 | 부모님 방문 |
| 2 | A | 45허6789 | 2026-12-24T18:00+09:00 | 2026-12-25T12:00+09:00 | 친구 방문 |
| 3 | B | 67호8901 | 2026-12-20T13:00+09:00 | 2026-12-20T15:00+09:00 | 인테리어 견적 방문 |
| 4 | D | 89하1234 | 2026-12-20T10:00+09:00 | 2026-12-20T12:00+09:00 | 가족 방문 |

### 5.7 이중주차 (시연·테스트용 진행 중 1건)
- DoubleParking id 1: vehicleId 4 (C의 78라1234), expectedMoveAt `h(10)`, locationMemo `B1 A구역 12번 기둥 앞`, status ACTIVE
- DoubleParkingTarget id 1: doubleParkingId 1, blockedVehicleId 2 (A의 34나5678)
- Notification id 1: userId 2(A), type DOUBLE_PARKED, doubleParkingId 1, message는 `notifyText.doubleParked(...)`로 생성

### 5.8 주차 집계
- CountBaseline id 1: complex 1, startedAt `h(-6)`, vehicleCount 80
  - EntryExitLog: IN 12건 + OUT 5건 (occurredAt은 h(-6)~h(-0.5) 사이에 20분 간격 등으로 분산. 모두 **seedNow 이전**)
- CountBaseline id 2: complex 2, startedAt `h(-6)`, vehicleCount 30 → IN 3건, OUT 1건
- 결과: 단지1 추정 차량 80+12-5 = **87**, 여유 108-87 = **21** / 단지2 추정 32, 여유 28

seed 마지막에 `console.log('시드 완료: 사용자 5명, 차량 6대, ...')`.

---

## 6. Phase 2 — 서버 골격

### 6.1 src/config.ts
```ts
// 환경 변수 검증 — 필수값이 없으면 서버를 시작하지 않음
const PORT = Number(process.env.PORT ?? 3000);
const DATABASE_URL = process.env.DATABASE_URL;
const SESSION_SECRET = process.env.SESSION_SECRET;
if (!DATABASE_URL || !SESSION_SECRET) {
  throw new Error('.env에 DATABASE_URL · SESSION_SECRET 필요');
}
export const config = { PORT, DATABASE_URL, SESSION_SECRET };
```

### 6.2 src/db.ts — 과제3과 동일 (PrismaPg 어댑터 + PrismaClient 하나 공유)

### 6.3 src/types/session.d.ts
```ts
import 'express-session';
declare module 'express-session' {
  interface SessionData {
    userId?: number;
    role?: 'RESIDENT' | 'ADMIN';
    complexId?: number;
    name?: string;
  }
}
```

### 6.4 src/app.ts
```ts
import path from 'node:path';
import express from 'express';
import session from 'express-session';
// ... 각 router import
const app = express();
app.use(express.json());
app.use(session({
  secret: config.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, maxAge: 1000 * 60 * 60 * 2 },   // 2시간
}));
// 화면 파일 (public/*.html, css, js)
app.use(express.static(path.join(import.meta.dirname, '..', 'public')));

app.use('/auth', authRouter);
app.use('/complexes', complexRouter);
app.use('/vehicles', vehicleRouter);
app.use('/visitors', visitorRouter);
app.use('/zones', zoneRouter);
app.use('/double-parkings', doubleParkingRouter);
app.use('/targets', targetRouter);
app.use('/move-requests', moveRequestRouter);
app.use('/notifications', notificationRouter);
app.use('/parking', parkingRouter);
app.use(notFound);
app.use(errorHandler);
app.listen(config.PORT, () => console.log(`http://localhost:${config.PORT}에서 대기 중`));
```

### 6.5 src/types.ts — 도메인 타입 + 타입 가드
```ts
export type Role = 'RESIDENT' | 'ADMIN';
export type ZoneType = 'ALL' | 'RESIDENT' | 'VISITOR';
export type DoubleParkingStatus = 'ACTIVE' | 'COMPLETED';
export type MoveRequestStatus = 'PENDING' | 'PROPOSED' | 'ACCEPTED' | 'AGREED' | 'DECLINED' | 'CLOSED';
export type NotificationType = 'DOUBLE_PARKED' | 'TIME_CHANGED' | 'MOVE_REQUESTED' | 'TIME_PROPOSED'
  | 'REQUEST_ACCEPTED' | 'PROPOSAL_AGREED' | 'PROPOSAL_DECLINED' | 'MOVED';
export type LogType = 'IN' | 'OUT';
export const OPEN_REQUEST_STATUSES = ['PENDING', 'PROPOSED'] as const; // 진행 중 요청

export interface IdParams { id: string }
export interface SessionUser { userId: number; role: Role; complexId: number; name: string }
export function isLogType(v: unknown): v is LogType { return v === 'IN' || v === 'OUT'; }

// 요청 본문 인터페이스 — 모든 필드 unknown (Controller에서 검증)
export interface SignupBody { email?: unknown; password?: unknown; name?: unknown; complexId?: unknown }
export interface LoginBody { email?: unknown; password?: unknown }
export interface VehicleBody { plate?: unknown }
export interface VisitorBody { plate?: unknown; startAt?: unknown; endAt?: unknown; memo?: unknown }
export interface VisitorQuery { plate?: unknown; date?: unknown }
export interface GuideQuery { startAt?: unknown; endAt?: unknown }
export interface ClosureBody { startAt?: unknown; endAt?: unknown; reason?: unknown }
export interface DoubleParkingBody { vehicleId?: unknown; blockedPlates?: unknown; expectedMoveAt?: unknown; locationMemo?: unknown }
export interface DoubleParkingUpdateBody { expectedMoveAt?: unknown; locationMemo?: unknown }
export interface MoveRequestBody { desiredAt?: unknown; message?: unknown }
export interface ProposeBody { proposedAt?: unknown }
export interface NotificationQuery { unread?: unknown }
export interface LogBody { type?: unknown }
export interface BaselineBody { vehicleCount?: unknown }
```

### 6.6 src/utils/validate.ts
```ts
// 차량번호 형식: (선택)지역명 2글자 + 숫자 2~3자리 + 한글 1글자 + 숫자 4자리. 예) 12가3456, 123가4567, 서울12가3456
const PLATE_REGEX = /^(?:[가-힣]{2})?\d{2,3}[가-힣]\d{4}$/;

// 공백을 제거한 뒤 형식이 맞으면 정규화된 번호, 아니면 null
export function normalizePlate(value: unknown): string | null

// ISO 8601 날짜-시각 문자열만 허용 ('2026-12-20T09:00:00+09:00', '...Z'). 형식 오류·잘못된 날짜면 null
// 정규식 /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/ 로 시작 확인 + new Date() 결과가 NaN이 아닌지 확인
export function parseDateTime(value: unknown): Date | null

// 앞뒤 공백 제거 후 1~max자 문자열이면 반환, 아니면 null
export function cleanText(value: unknown, max: number): string | null

// 1 이상의 정수인지
export function isPositiveInt(value: unknown): value is number

// 요청 본문이 객체인지 (null·배열 제외)
export function isObjectBody(body: unknown): body is Record<string, unknown>

// 'YYYY-MM-DD' 형식이면 true
export function isDateString(value: unknown): value is string
```

### 6.7 src/utils/time.ts
```ts
// 알림 문구용 KST 표기 — 예) "12. 20. 09:00" (Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit', hour12:false }))
export function formatKst(date: Date): string
// 'YYYY-MM-DD'를 KST 하루 범위로 → { start: 그날 00:00 KST, end: 다음날 00:00 KST }
export function kstDayRange(date: string): { start: Date; end: Date }   // new Date(`${date}T00:00:00+09:00`)
export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;
```

### 6.8 src/utils/notifyText.ts — 알림 문구 (한 곳에서 관리)
```ts
doubleParked(parkerPlate, blockedPlate, expectedMoveAt, memo | null)
  → `${parkerPlate} 차량이 회원님의 ${blockedPlate} 차량 앞에 이중주차했습니다. 이동 예정 ${formatKst(t)}` + (memo ? ` · 위치: ${memo}` : '')
timeChanged(parkerPlate, newTime)      → `${parkerPlate} 차량의 이동 예정 시각이 ${t}(으)로 변경되었습니다.`
moveRequested(blockedPlate, desiredAt, message) → `${blockedPlate} 차주가 ${t}까지 이동을 요청했습니다.` + (message ? ` "${message}"` : '')
timeProposed(parkerPlate, proposedAt)  → `${parkerPlate} 차주가 ${t} 이동을 제안했습니다. 동의 또는 거절해 주세요.`
requestAccepted(parkerPlate, newTime)  → `${parkerPlate} 차주가 요청을 수락했습니다. 이동 예정 ${t}`
proposalAgreed(blockedPlate, newTime)  → `${blockedPlate} 차주가 제안 시각 ${t}에 동의했습니다. 이 시각까지 이동해 주세요.`
proposalDeclined(blockedPlate)         → `${blockedPlate} 차주가 제안 시각을 거절했습니다.`
moved(parkerPlate)                     → `${parkerPlate} 차량이 이동을 완료했습니다. 이제 출차할 수 있습니다.`
```

### 6.9 미들웨어
- **requireLogin.ts**: `req.session.userId`가 없으면 `401 { message: '로그인 필요' }`. 같은 파일에 헬퍼:
  ```ts
  // requireLogin 통과 후 Controller에서 현재 사용자 정보를 꺼낼 때 사용
  export function getUser(session: Partial<SessionData>): SessionUser {
    const { userId, role, complexId, name } = session;
    if (userId === undefined || role === undefined || complexId === undefined || name === undefined) {
      throw new Error('세션에 사용자 정보 없음');   // requireLogin 뒤에서는 발생하지 않음
    }
    return { userId, role, complexId, name };
  }
  ```
- **requireAdmin.ts**: requireLogin 다음에 사용. `role !== 'ADMIN'` → `403 { message: '관리사무소 권한 필요' }`
- **validateId.ts**: 과제3 파일 그대로 (모든 경로 매개변수가 1 이상 정수가 아니면 400 `잘못된 id`)
- **errorHandlers.ts**: 과제3 errorHandler 그대로 + 다음 처리
  - `headersSent` → next(err)
  - JSON 파싱 오류(`entity.parse.failed`) → 400 `잘못된 JSON 본문`
  - Prisma `P2002` → 409 `이미 등록된 데이터`, `P2025` → 404 `대상 없음`, 그 외 Prisma → 500 `데이터베이스 오류` (모두 `{ message, code }`)
  - 그 외 → 500 `서버 오류`

### 6.10 stores/prismaError.ts — 과제3 그대로 (`isPrismaError(err, code)`)

---

## 7. API 명세 (전체)

> 표기: 🔓 로그인 불필요 / 🔒 로그인 필요(401) / 👮 관리자 전용(403)
> **검증 순서**는 requests.http 결과에 직접 영향을 주므로 반드시 표의 순서대로 검사한다.
> 일반 원칙: ①본문/쿼리 형식(400) → ②대상 존재(404) → ③권한(403) → ④상태 충돌(409) → ⑤비즈니스 규칙(400/404/409, 표에 명시).

### 7.1 인증 `/auth` — authRouter / authController / userStore

| 메서드 | 경로 | 인증 | 성공 | 실패 |
|---|---|---|---|---|
| POST | /auth/signup | 🔓 | 201 사용자 | 400, 404(단지 없음), 409(이메일 중복) |
| POST | /auth/login | 🔓 | 200 | 400, 401 |
| POST | /auth/logout | 🔓 | 200 | — |
| GET | /auth/me | 🔒 | 200 | 401 |

- **signup** 검증: 본문 객체 → email(문자열, trim, `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`) → password(문자열 8~64자) → name(cleanText 1~20) → complexId(isPositiveInt) — 위반 시 400. 단지 없으면 404 `단지 없음`. `bcrypt.hash(password, 10)` 후 create(role은 항상 RESIDENT). 중복 이메일은 사전 조회하지 않고 **P2002 → 에러 핸들러 409**. 응답: `{ id, email, name, role, complexId }` (**passwordHash 절대 응답 금지** — userStore.create에서 select로 제외). 가입만 하고 자동 로그인은 하지 않음.
- **login**: email·password가 문자열이 아니면 400. `userStore.findByEmail` → 없거나 `bcrypt.compare` 실패 → 401 `이메일 또는 비밀번호가 올바르지 않음`(어느 쪽이 틀렸는지 구분하지 않음). 성공 시 세션에 `userId, role, complexId, name` 저장(다른 사용자로 로그인하면 덮어씀) → 200 `{ message: '로그인 성공', user: {id,email,name,role,complexId} }`.
- **logout**: 10강 코드와 동일 (`req.session.destroy` → `res.clearCookie('connect.sid')` → 200 `{ message: '로그아웃' }`).
- **me**: 세션의 사용자 + 단지 이름 반환 `{ id, email, name, role, complexId, complexName }`.
- bcrypt import: `import bcrypt from 'bcrypt';` (타입 오류 시 `import * as bcrypt from 'bcrypt';`)

### 7.2 단지 `/complexes`
| GET | /complexes | 🔓 | 200 `[{id, name}]` id순 | — | (회원가입 화면의 단지 선택용)

### 7.3 주민 차량 `/vehicles` — 🔒 전체
| 메서드 | 경로 | 성공 | 실패 |
|---|---|---|---|
| GET | /vehicles | 200 내 차량 목록(id순) | 401 |
| POST | /vehicles | 201 차량 | 400(형식), 409(같은 단지에 이미 등록 — P2002) |
| DELETE | /vehicles/:id | 204 | 400, 404, 403(소유자 아님), 409(진행 중 이중주차에 연결됨) |

- POST: `normalizePlate` 실패 → 400 `차량번호 형식이 올바르지 않음 (예: 12가3456)`. complexId·ownerId는 세션에서.
- DELETE 409 조건: 이 차량의 ACTIVE 이중주차가 있거나, 이 차량이 대상인 target 중 doubleParking.status가 ACTIVE인 것이 있음.

### 7.4 방문차량 `/visitors` — 주요 데이터 CRUD + 고유③ — 🔒 전체

| 메서드 | 경로 | 성공 | 실패 |
|---|---|---|---|
| GET | /visitors?plate=&date= | 200 목록 | 400(쿼리 형식) |
| GET | /visitors/:id | 200 상세 + zoneGuide | 400, 404, 403 |
| POST | /visitors | 201 등록 결과 + zoneGuide | 400, 409(기간 겹침) |
| PATCH | /visitors/:id | 200 수정 결과 + zoneGuide | 400, 404, 403, 409 |
| DELETE | /visitors/:id | 204 | 400, 404, 403 |

- **목록 범위**: RESIDENT → 내 등록만 / ADMIN → **같은 단지 사용자 전체**(`where.user = { complexId }`). 정렬 `startAt asc, id asc`. include `user: { select: { id, name } }`.
- **쿼리**: `plate` — 문자열 아니면 400, 공백 제거 후 빈 값이면 무시, `contains`(부분 일치). `date` — `YYYY-MM-DD` 아니면 400, `kstDayRange`로 범위 계산 후 **겹침 조건** `startAt < end AND endAt > start`.
- **상세 권한**: 본인 또는 (ADMIN이고 등록자가 같은 단지) → 아니면 403 `본인이 등록한 방문차량만 조회 가능`.
- **POST 검증 순서**: 본문 객체(400) → plate normalizePlate(400 `차량번호 형식…`, **누락도 여기서 400**) → startAt·endAt parseDateTime(400) → `endAt > startAt`(400 `종료 시각은 시작 시각보다 늦어야 함`) → 기간 ≤ 7일(400 `방문 기간은 최대 7일`) → memo(생략 시 '', 문자열 0~100자 아니면 400) → **같은 단지에서 같은 차량번호의 방문 기간이 겹치는 등록이 있으면 409** `같은 차량의 방문 기간이 겹치는 등록이 있음` → create → zoneGuide 계산 → 201.
- **PATCH 검증 순서**: 본문 객체 → plate/startAt/endAt/memo 중 하나도 없으면 400 → 전달된 필드 형식 검증(400) → 대상 조회(404 `방문차량 없음`) → 소유자 확인(403 `본인이 등록한 방문차량만 수정 가능` — ADMIN도 남의 것은 수정 불가) → 기존 값과 합친 start/end로 범위·7일 규칙(400) → 겹침(자기 자신 제외, 409) → update → 200 + zoneGuide.
- **DELETE**: 404 → 403 → delete → 204.
- **응답 형태**: `{ ...visitor, user: {id,name}, zoneGuide }` (목록에는 zoneGuide 없음).

### 7.5 주차 구역·통제 `/zones` — 고유③ — 🔒 전체
| 메서드 | 경로 | 인증 | 성공 | 실패 |
|---|---|---|---|---|
| GET | /zones | 🔒 | 200 내 단지 구역 목록 + `closedNow`, `currentClosure` | — |
| GET | /zones/guide?startAt=&endAt= | 🔒 | 200 구역 안내 | 400 |
| GET | /zones/closures | 👮 | 200 내 단지 통제 일정 전체(startAt desc) | 403 |
| DELETE | /zones/closures/:id | 👮 | 204 | 400, 403, 404 |
| GET | /zones/:id | 🔒 | 200 구역 + 종료되지 않은 통제 목록(startAt asc) | 400, 404(없거나 다른 단지) |
| POST | /zones/:id/closures | 👮 | 201 통제 | 400, 403, 404, 409(같은 구역 통제 시간 겹침) |

- **라우트 등록 순서 주의**: `/guide`, `/closures`, `/closures/:id`를 `/:id`보다 **먼저** 등록.
- 👮 경로는 라우트 단위로 `requireAdmin`을 붙임 (예: `router.post('/:id/closures', requireAdmin, validateId, zone.createClosure)`). 403이 400보다 먼저 나오도록 **requireAdmin을 validateId 앞에** 둔다.
- GET /zones 응답 항목: `{ id, floor, name, spaceCount, allowedType, closedNow: boolean, currentClosure: {startAt,endAt,reason} | null }`, 정렬 floor·name 또는 id 순(id순 권장).
- **POST closure 검증**: startAt/endAt parseDateTime(400) → endAt > startAt(400) → reason cleanText 1~50(400) → 구역 존재 & 같은 단지(404) → 같은 구역에서 겹치는 통제 존재(409 `같은 시간대에 이미 통제 일정이 있음`) → 201.

#### 고유③ 구역 안내 규칙 (utils/zoneGuide.ts — 순수 함수)
```ts
// 방문 시간 [startAt, endAt)와 구역별 통제 일정을 비교해 방문차량이 이용할 수 있는 구역을 안내
// 1) 방문차량은 allowedType이 'ALL' 또는 'VISITOR'인 구역만 이용 가능 ('RESIDENT' 구역 제외)
// 2) 통제 시간이 방문 시간과 조금이라도 겹치면(closure.startAt < endAt && closure.endAt > startAt) restricted
// 3) 겹치는 통제가 없으면 available
export function buildZoneGuide(zones: ZoneWithClosures[], startAt: Date, endAt: Date): ZoneGuide
// 반환: { startAt, endAt,
//         available: [{ id, floor, name, spaceCount, allowedType }],
//         restricted: [{ id, floor, name, spaceCount, allowedType, closures: [{ startAt, endAt, reason }] }],
//         message: available.length > 0 ? `이용 가능한 구역 ${n}곳` : '방문 시간 동안 이용 가능한 구역이 없습니다. 관리사무소에 문의하세요.' }
```
- zoneStore에 `findZonesForGuide(complexId, startAt, endAt)`: 단지의 구역(id순) + `closures: { where: { startAt: { lt: endAt }, endAt: { gt: startAt } }, orderBy: { startAt: 'asc' } }`.
- 방문차량 등록·수정·상세 응답과 `/zones/guide` 모두 이 함수를 사용 (단지 = 등록자의 complexId).
- `/zones/guide` 검증: startAt·endAt parseDateTime(400) → endAt > startAt(400) → 7일 이하(400).

### 7.6 이중주차 `/double-parkings` — 고유① — 🔒 전체
| 메서드 | 경로 | 성공 | 실패 |
|---|---|---|---|
| POST | /double-parkings | 201 이중주차 상세 | 400, 403, 404, 409 |
| GET | /double-parkings/mine | 200 내가 한 이중주차 목록 | — |
| GET | /double-parkings/blocked | 200 내 차량 차단 현황 | — |
| GET | /double-parkings/:id | 200 상세 | 400, 404, 403 |
| PATCH | /double-parkings/:id | 200 수정된 상세 | 400, 404, 403, 409 |
| POST | /double-parkings/:id/complete | 200 완료된 상세 | 400, 404, 403, 409 |

(`/mine`, `/blocked`를 `/:id`보다 먼저 등록)

#### POST /double-parkings — 고유① 처리 규칙과 검증 순서
요청 본문: `{ vehicleId: 3, blockedPlates: ["12가3456", "22사3333"], expectedMoveAt: "ISO", locationMemo?: "B1 A구역 3번 기둥" }`
1. 본문 객체 아님 → 400
2. `vehicleId` isPositiveInt 아님 → 400 `vehicleId는 1 이상의 정수`
3. `blockedPlates`가 배열이 아니거나 길이 0 또는 5 초과 → 400 `막힌 차량번호를 1~5개 입력`
4. 각 번호 normalizePlate 실패 → 400 (실패한 번호를 메시지에 포함). **중복 번호는 하나만 남김(입력 순서 유지)**
5. `expectedMoveAt` parseDateTime 실패 → 400 / 현재 이전이거나 같음 → 400 `이동 예정 시각은 현재 이후여야 함` / 현재+24시간 초과 → 400 `이동 예정 시각은 24시간 이내`
6. `locationMemo` 생략/null 허용, 있으면 문자열 0~100자(빈 문자열이면 null 저장) 아니면 400
7. vehicleId 차량 없음 → 404 `차량 없음`
8. 차량 소유자가 본인 아님 → 403 `본인 차량만 이중주차로 등록 가능`
9. 이 차량의 ACTIVE 이중주차가 이미 있음 → 409 `이미 이동 완료되지 않은 이중주차가 있음`
10. **같은 단지(세션 complexId)** 의 차량 중 plate가 목록에 있는 것을 조회 → 하나라도 없으면 **404** `{ message: '같은 단지에 등록되지 않은 차량번호가 있음', unmatchedPlates: [...] }` (아무것도 저장하지 않음)
11. 매칭된 차량 중 본인 소유가 있으면 → 400 `본인 차량은 막힌 차량으로 등록할 수 없음`
12. `doubleParkingStore.createWithTargets(...)` (트랜잭션) → 201 + 상세

#### doubleParkingStore.createWithTargets — 트랜잭션 (코드 형태)
```ts
// 이중주차 1건 + 대상(막힌 차량마다 1건) + 막힌 차량 소유주 알림을 한 트랜잭션으로 저장
// 중간에 실패하면 전부 취소되어 "알림 없는 이중주차" 같은 불완전한 데이터가 남지 않음
export function createWithTargets(input: {
  vehicle: { id: number; plate: string };
  blockedVehicles: { id: number; plate: string; ownerId: number }[];  // 입력 순서대로 정렬된 상태
  expectedMoveAt: Date;
  locationMemo: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const dp = await tx.doubleParking.create({
      data: { vehicleId: input.vehicle.id, expectedMoveAt: input.expectedMoveAt, locationMemo: input.locationMemo },
    });
    for (const bv of input.blockedVehicles) {           // id가 입력 순서대로 부여되도록 하나씩 생성
      await tx.doubleParkingTarget.create({ data: { doubleParkingId: dp.id, blockedVehicleId: bv.id } });
    }
    await tx.notification.createMany({
      data: input.blockedVehicles.map((bv) => ({
        userId: bv.ownerId,
        type: 'DOUBLE_PARKED',
        message: doubleParked(input.vehicle.plate, bv.plate, input.expectedMoveAt, input.locationMemo),
        doubleParkingId: dp.id,
      })),
    });
    return dp.id;
  }).then((id) => findDetail(id));
}
```
- `findDetail(id)` include: `vehicle: { select: { id, plate, ownerId } }`, `targets: { orderBy: { id: 'asc' }, include: { blockedVehicle: { select: { id, plate, ownerId, owner: { select: { name: true } } } }, moveRequests: { orderBy: { id: 'desc' } } } }`.
- Controller는 10번 단계에서 `findMany` 결과를 **입력 순서(plates 배열 순서)로 재정렬**해서 넘긴다.

#### GET /double-parkings/mine
내 차량(`vehicle.ownerId = me`)의 이중주차, `status asc`(ACTIVE 먼저) → `id desc`. include는 findDetail과 동일.

#### GET /double-parkings/blocked — "내 차량 차단 현황"
```ts
prisma.doubleParkingTarget.findMany({
  where: { blockedVehicle: { ownerId: me }, doubleParking: { status: 'ACTIVE' } },
  orderBy: { id: 'desc' },
  include: {
    blockedVehicle: { select: { id: true, plate: true } },
    doubleParking: { include: { vehicle: { select: { id: true, plate: true } } } },
    moveRequests: { orderBy: { id: 'desc' }, take: 1 },   // 최근 요청 상태 표시용
  },
});
```

#### GET /double-parkings/:id
권한: 이중주차 차주(vehicle.ownerId) 또는 대상 차량 소유주 중 하나 → 아니면 403 `관련된 사용자만 조회 가능`.

#### PATCH /double-parkings/:id
본문 객체 → expectedMoveAt·locationMemo 둘 다 없으면 400 → 형식 검증(5·6번 규칙과 동일, 400) → 대상(404) → 차주 본인(403) → status가 ACTIVE 아님(409 `이미 이동 완료된 이중주차`) → 트랜잭션: update + **expectedMoveAt이 전달되었으면** 막힌 차량 소유주(중복 제거, target id순)에게 `TIME_CHANGED` 알림 → 200 상세.

#### POST /double-parkings/:id/complete — 고유② "이동 완료"
대상(404) → 차주 본인(403) → ACTIVE 아님(409) → 트랜잭션:
1. `status: 'COMPLETED', completedAt: now`
2. 이 이중주차 대상들의 진행 중 요청(`PENDING`, `PROPOSED`) → `CLOSED`, respondedAt now (`moveRequest.updateMany({ where: { target: { doubleParkingId: id }, status: { in: [...] } } })`)
3. 막힌 차량 소유주(중복 제거)에게 `MOVED` 알림
→ 200 상세

### 7.7 이중주차 대상 `/targets` — 고유② — 🔒 전체
| 메서드 | 경로 | 성공 | 실패 |
|---|---|---|---|
| GET | /targets/:id | 200 대상 상세 + 요청 이력 + `viewerRole` | 400, 404, 403 |
| POST | /targets/:id/move-requests | 201 이동 요청 | 400, 404, 403, 409 |

- GET 응답: target + `doubleParking(vehicle 포함)` + `blockedVehicle` + `moveRequests(id desc)` + `viewerRole: 'BLOCKED_OWNER' | 'PARKER'` (화면이 버튼을 고르는 데 사용). 둘 다 아니면 403.
- **POST move-requests 검증 순서** (본문 `{ desiredAt, message? }`):
  1. 본문 객체(400) → desiredAt parseDateTime(400) → desiredAt ≤ 현재(400 `희망 시각은 현재 이후여야 함`) → message 생략 시 '', 문자열 0~100자 아니면 400
  2. 대상 없음 → 404 `이중주차 대상 없음`
  3. 막힌 차량 소유주가 본인 아님 → 403 `막힌 차량의 차주만 이동 요청 가능`
  4. 이중주차가 ACTIVE 아님 → 409 `이미 이동 완료된 이중주차`
  5. **desiredAt ≥ 현재 이동 예정 시각** → 400 `희망 시각은 현재 안내된 이동 예정 시각보다 빨라야 함` (제안서: "안내받은 시각보다 일찍 출차해야 할 경우")
  6. 같은 대상에 진행 중 요청(PENDING/PROPOSED) 있음 → 409 `처리 중인 이동 요청이 있음`
  7. 트랜잭션: moveRequest 생성 + 이중주차 차주에게 `MOVE_REQUESTED` 알림(moveRequestId, doubleParkingId 연결) → 201

### 7.8 이동 요청 응답 `/move-requests` — 고유② — 🔒 전체
모든 액션은 공통으로 `moveRequestStore.findWithContext(id)`로 요청 + 대상 + 이중주차(+차량 + 모든 대상의 차량 소유주)를 함께 조회한다.

| 메서드 | 경로 | 누가 | 필요한 상태 | 결과 |
|---|---|---|---|---|
| POST | /move-requests/:id/accept | 이중주차 차주 | PENDING | ACCEPTED, 이동 예정 시각 = desiredAt |
| POST | /move-requests/:id/propose | 이중주차 차주 | PENDING | PROPOSED, proposedAt 저장 |
| POST | /move-requests/:id/agree | 요청자 | PROPOSED | AGREED, 이동 예정 시각 = proposedAt |
| POST | /move-requests/:id/decline | 요청자 | PROPOSED | DECLINED (시각 변경 없음) |

**공통 검증 순서**: (propose만) 본문·proposedAt 형식 400, proposedAt ≤ 현재 400 → 요청 없음 404 `이동 요청 없음` → 역할 아님 403 (`이중주차 차주만 응답 가능` / `요청한 차주만 응답 가능`) → 상태 불일치 409 `이미 처리된 요청` → 이중주차 ACTIVE 아님 409 → 액션별 규칙 → 트랜잭션 → 200 `{ ...moveRequest(갱신 후), expectedMoveAt }`

**액션별 규칙과 트랜잭션 내용**
- **accept**: desiredAt ≤ 현재면 409 `희망 시각이 지나 수락할 수 없음`. 트랜잭션: 요청 ACCEPTED·respondedAt → 이중주차 expectedMoveAt = desiredAt → 요청자에게 `REQUEST_ACCEPTED` → **요청자를 제외한** 다른 막힌 차량 소유주(중복 제거)에게 `TIME_CHANGED`.
- **propose**: proposedAt ≥ 현재 이동 예정 시각이면 400 `제안 시각은 현재 이동 예정 시각보다 빨라야 함`. 트랜잭션: PROPOSED·proposedAt·respondedAt → 요청자에게 `TIME_PROPOSED`.
- **agree**: proposedAt ≤ 현재면 409 `제안 시각이 지나 동의할 수 없음`. 트랜잭션: AGREED → expectedMoveAt = proposedAt → 이중주차 차주에게 `PROPOSAL_AGREED` → 요청자 제외 막힌 차량 소유주에게 `TIME_CHANGED`.
- **decline**: 트랜잭션: DECLINED → 이중주차 차주에게 `PROPOSAL_DECLINED`. (이후 요청자는 새 요청 가능)
- 공통 헬퍼(같은 파일 내부 함수) 권장: `changeMoveTime(tx, dp, newTime, excludeUserId)` — expectedMoveAt 업데이트 + TIME_CHANGED 알림 생성.
- **알림 생성 순서**(id 결정): 요청자/차주 대상 알림 먼저 → TIME_CHANGED 나중.

### 7.9 알림 `/notifications` — 🔒 전체
| 메서드 | 경로 | 성공 | 실패 |
|---|---|---|---|
| GET | /notifications?unread=true | 200 내 알림(id desc, 최대 50건) | 400(unread가 true/false 아님) |
| GET | /notifications/unread-count | 200 `{ count, latestId }` | — |
| PATCH | /notifications/read-all | 200 `{ updated: n }` | — |
| PATCH | /notifications/:id/read | 200 갱신된 알림 | 400, 404, 403(다른 사람 알림) |

- 목록 include: `moveRequest: { select: { id: true, targetId: true, status: true } }` (화면에서 이동 요청 상세로 링크하기 위함).
- `latestId` = 내 알림 중 가장 큰 id (없으면 0). 브라우저 팝업 중복 방지용.
- `/unread-count`, `/read-all`을 `/:id/read`보다 먼저 등록.

### 7.10 주차 여유 `/parking` — 고유④ — 🔒 전체
| 메서드 | 경로 | 인증 | 성공 | 실패 |
|---|---|---|---|---|
| GET | /parking/availability | 🔒 | 200 추정 여유 면수 | 404(집계 기준 없음) |
| POST | /parking/logs | 👮 | 201 기록 + 갱신된 availability | 400, 403, 404, 409 |
| POST | /parking/baselines | 👮 | 201 새 집계 기준 | 400, 403 |

#### 고유④ 계산 규칙 (utils/availability.ts + parkingStore)
```ts
// 추정 차량 수 = 집계 시작 시점 차량 수 + (집계 시작 이후 현재까지 입차 수) - (출차 수)
// 추정 여유 면수 = 단지 전체 주차면 수(구역 spaceCount 합) - 추정 차량 수 (음수면 0 — 이중주차로 면수를 초과할 수 있음)
export function calcAvailability(i: { totalSpaces: number; baselineCount: number; inCount: number; outCount: number }) {
  const estimatedVehicles = i.baselineCount + i.inCount - i.outCount;
  return { estimatedVehicles, availableSpaces: Math.max(0, i.totalSpaces - estimatedVehicles) };
}
```
- parkingStore.getAvailability(complexId, now):
  - 최신 기준: `countBaseline.findFirst({ where: { complexId }, orderBy: [{ startedAt: 'desc' }, { id: 'desc' }] })` — 없으면 null → Controller 404 `집계 기준이 없는 단지`
  - inCount/outCount: `entryExitLog.count({ where: { baselineId, type, occurredAt: { gte: baseline.startedAt, lte: now } } })`
  - totalSpaces: `parkingZone.aggregate({ where: { complexId }, _sum: { spaceCount: true } })` (null이면 0)
  - closedSpacesNow(참고 표시): 현재 통제 중(`startAt ≤ now < endAt`)인 구역 spaceCount 합
- 응답: `{ complexName, totalSpaces, closedSpacesNow, baselineStartedAt, baselineCount, inCount, outCount, estimatedVehicles, availableSpaces, calculatedAt }`
- **POST /parking/logs** (관리사무소의 모의 입·출차 기록): requireAdmin(403) → type이 'IN'|'OUT' 아님(400 `type은 IN 또는 OUT`) → 기준 없음(404) → OUT인데 추정 차량 수가 0 이하(409 `추정 차량 수가 0이라 출차를 기록할 수 없음`) → create(occurredAt = now) → 201 `{ log, availability }`
- **POST /parking/baselines**: requireAdmin → vehicleCount 0 이상 정수 아님(400) → create(startedAt = now) → 201

---

## 8. Phase 3~7 — 구현 순서와 체크포인트

각 단계 끝에서 `npm run check`(타입 오류 0) + 해당 요청을 실행해 확인한다.

| 단계 | 작업 | 체크포인트 |
|---|---|---|
| 3 | config/db/app/session.d.ts/types/utils/middlewares/errorHandlers, auth + complexes | `npm run dev` 기동, 회원가입·로그인·me·로그아웃 |
| 4 | vehicles, visitors(CRUD + 검색) — 우선 zoneGuide 없이 | requests 01~15 통과 |
| 5 | zones, closures, zoneGuide 연결(visitor 응답에 포함) | 고유③ 요청 통과 |
| 6 | doubleParkings + notifications | 고유① 요청 통과 |
| 7 | targets + moveRequests | 고유② 요청 통과 |
| 8 | parking availability / logs / baselines | 고유④ 요청 통과 |
| 9 | requests.http 완성 + `npm run reset && npm run test:http` 전체 통과 | 실패 0 |
| 10 | 화면(public) | 브라우저에서 시연 시나리오(12장) 전부 동작 |
| 11 | README, 주석 점검, 제출 자가 점검(13장) | zip 새 폴더에서 재실행 성공 |

Controller 작성 패턴은 과제3 `bookController.ts`를 따른다: `RequestHandler<Params, unknown, Body | undefined, Query>` 제네릭, 검증 실패 시 `res.status(400).json({message}); return;`, Store 호출은 `await`, 예외는 Express 5가 자동으로 errorHandler에 전달.

---

## 9. requests.http (평가용) — 전체 시나리오

### 9.1 작성 규칙
- 맨 위 `@baseUrl = http://localhost:3000`
- 주석 줄 맨 위에 실행 안내: `# npm run reset 직후 01번부터 순서대로 실행 (id는 시드 기준으로 고정)`
- **요청 제목 줄만 `###`으로 시작**한다 (구역 구분 주석은 `# ── 고유 기능 1 ──` 처럼 `#` 하나). tools/run-requests.mjs가 `###` 줄을 요청 경계로 사용하기 때문.
- 제목: `### 03. 방문차량 등록 → 201`. 기대 결과 설명은 제목 다음 줄에 `# ` 주석으로.
- 현재 시각 기준 값은 REST Client 동적 변수 사용: `"{{$datetime iso8601 10 h}}"` (= 지금+10시간, UTC ISO)
- 쿼리스트링의 시각은 `+` 인코딩 문제를 피하려고 **`Z`(UTC) 형식** 사용: `2026-12-20T00:00:00Z` = KST 09:00
- 본문 JSON의 고정 시각은 `+09:00` 명시

### 9.2 요청 목록 (번호·순서·기대 코드 그대로)

**필수 시나리오**
| No | 요청 | 본문/설명 | 기대 |
|---|---|---|---|
| 01 | POST /auth/signup | `{"email":"new@test.com","password":"pass1234","name":"주민E","complexId":1}` | 201 (user id 6) |
| 02 | POST /auth/login | A: `a@test.com / pass1234` | 200 |
| 03 | POST /visitors | `{"plate":"50러1234","startAt":"2026-12-20T09:00:00+09:00","endAt":"2026-12-20T18:00:00+09:00","memo":"이삿짐 차량"}` | 201 · id 5 · zoneGuide.available = B1 A구역, 지상 방문자 구역 / restricted = B2 A구역, B2 B구역 |
| 04 | POST /visitors | 차량번호 없음 `{"startAt":…,"endAt":…}` | 400 |
| 05 | GET /visitors | — | 200 · 3건(startAt·id 오름차순: id 1, 5, 2) |
| 06 | GET /visitors?date=2026-12-20 | 방문 날짜 검색 | 200 · 2건(id 1, 5) |
| 07 | GET /visitors/5 | — | 200 + zoneGuide |
| 08 | GET /visitors/9999 | — | 404 |
| 09 | PATCH /visitors/5 | `{"endAt":"2026-12-20T20:00:00+09:00","memo":"이삿짐 차량 (오후 8시까지)"}` | 200 |
| 10 | POST /auth/login | B: `b@test.com` | 200 |
| 11 | PATCH /visitors/5 | `{"memo":"B가 수정 시도"}` | 403 |
| 12 | POST /auth/login | A | 200 |
| 13 | DELETE /visitors/5 | — | 204 |
| 14 | POST /auth/logout | — | 200 |
| 15 | POST /visitors | 03과 같은 본문 | 401 |

**고유 기능 1 — 차량번호를 이용한 이중주차 알림 자동 생성**
| No | 요청 | 본문/설명 | 기대 |
|---|---|---|---|
| 16 | POST /auth/login | B | 200 |
| 17 | GET /vehicles | B의 차량 | 200 · 1대(56다7890) |
| 18 | POST /vehicles | `{"plate":"77아 7777"}` (공백 제거되어 저장) | 201 · vehicle id 7 · plate "77아7777" |
| 19 | POST /vehicles | `{"plate":"1234"}` | 400 |
| 20 | POST /vehicles | `{"plate":"12가3456"}` (A가 이미 등록) | 409 |
| 21 | POST /double-parkings | `{"vehicleId":3,"blockedPlates":["12가3456","90마5678"],"expectedMoveAt":"{{$datetime iso8601 10 h}}"}` — 90마5678은 다른 단지 차량 | 404 · unmatchedPlates ["90마5678"] |
| 22 | POST /double-parkings | `vehicleId: 1`(A 차량), 나머지 정상 | 403 |
| 23 | POST /double-parkings | `vehicleId 3`, `"expectedMoveAt":"2020-01-01T08:00:00+09:00"` | 400 |
| 24 | POST /double-parkings | `vehicleId 3`, `blockedPlates ["77아7777"]`(본인 차량) | 400 |
| 25 | POST /double-parkings | `{"vehicleId":3,"blockedPlates":["12가3456","22사 3333"],"expectedMoveAt":"{{$datetime iso8601 10 h}}","locationMemo":"B1 A구역 출입구 쪽"}` | 201 · dp id 2 · targets id 2(A 12가3456), 3(C 22사3333) · 알림 id 2(A), 3(C) |
| 26 | POST /double-parkings | 25와 같은 본문 | 409 |
| 27 | PATCH /double-parkings/2 | `{"expectedMoveAt":"{{$datetime iso8601 8 h}}","locationMemo":"B1 A구역 3번 기둥 앞"}` | 200 · 알림 id 4(A), 5(C) TIME_CHANGED |
| 28 | GET /double-parkings/mine | — | 200 · 1건(dp 2, 대상 2대) |
| 29 | POST /auth/login | A | 200 |
| 30 | GET /notifications?unread=true | — | 200 · 3건(id 4, 2, 1) |
| 31 | PATCH /notifications/2/read | — | 200 · isRead true |
| 32 | PATCH /notifications/3/read | C의 알림 | 403 |
| 33 | GET /double-parkings/blocked | — | 200 · 2건(target 2 ← 56다7890, target 1 ← 78라1234) |
| 34 | GET /double-parkings/2 | A는 막힌 차주라 조회 가능 | 200 |

**고유 기능 2 — 이동 희망 시각 제안과 비대면 응답**
| No | 요청 | 본문/설명 | 기대 |
|---|---|---|---|
| 35 | POST /targets/2/move-requests | `{"desiredAt":"{{$datetime iso8601 2 h}}","message":"아침 7시에 출근해야 해요"}` | 201 · request id 1 · 알림 id 6(B) |
| 36 | POST /targets/1/move-requests | `{"desiredAt":"{{$datetime iso8601 20 h}}"}` — 안내 시각(시드+10h)보다 늦음 | 400 |
| 37 | POST /targets/2/move-requests | `{"desiredAt":"{{$datetime iso8601 3 h}}"}` — 진행 중 요청 있음 | 409 |
| 38 | POST /auth/login | B | 200 |
| 39 | POST /targets/2/move-requests | `{"desiredAt":"{{$datetime iso8601 1 h}}"}` — B는 막힌 차주 아님 | 403 |
| 40 | POST /move-requests/1/propose | `{"proposedAt":"{{$datetime iso8601 4 h}}"}` | 200 · PROPOSED · 알림 id 7(A) |
| 41 | POST /move-requests/1/propose | 같은 본문 — 이미 응답함 | 409 |
| 42 | POST /auth/login | A | 200 |
| 43 | POST /move-requests/1/agree | — | 200 · AGREED · expectedMoveAt = proposedAt · 알림 id 8(B), 9(C) |
| 44 | POST /move-requests/1/agree | — | 409 |
| 45 | POST /targets/1/move-requests | `{"desiredAt":"{{$datetime iso8601 3 h}}","message":"병원 예약이 있어요"}` | 201 · request id 2 · 알림 id 10(C) |
| 46 | POST /auth/login | C: `c@test.com` | 200 |
| 47 | POST /move-requests/2/accept | — | 200 · ACCEPTED · dp 1의 expectedMoveAt = desiredAt · 알림 id 11(A) |
| 48 | POST /double-parkings/2/complete | B의 이중주차 | 403 |
| 49 | POST /double-parkings/1/complete | — | 200 · COMPLETED · 알림 id 12(A) MOVED |
| 50 | POST /double-parkings/1/complete | — | 409 |
| 51 | PATCH /double-parkings/1 | `{"locationMemo":"수정 시도"}` | 409 |

**고유 기능 3 — 방문차량 등록과 구역 안내** (C로 로그인된 상태 유지)
| No | 요청 | 본문/설명 | 기대 |
|---|---|---|---|
| 52 | GET /zones/guide?startAt=2026-12-20T00:00:00Z&endAt=2026-12-20T09:00:00Z | KST 09~18시 | 200 · available 2곳(B1 A구역, 지상 방문자 구역), restricted 2곳(B2 A구역 10~14시 바닥 물청소, B2 B구역 16~18시 주차선 도색) |
| 53 | GET /zones/guide?startAt=2026-12-20T09:00:00Z&endAt=2026-12-20T00:00:00Z | 종료가 시작보다 빠름 | 400 |
| 54 | POST /visitors | `{"plate":"33어4444","startAt":"2026-12-20T13:00:00+09:00","endAt":"2026-12-20T15:00:00+09:00","memo":"택배 기사 아님, 가족"}` | 201 · id 6 · available 3곳(B1 A, B2 B, 지상 방문자) · restricted 1곳(B2 A) |
| 55 | POST /visitors | `{"plate":"23하4567","startAt":"2026-12-20T12:00:00+09:00","endAt":"2026-12-20T13:00:00+09:00"}` — A의 1번과 겹침 | 409 |
| 56 | POST /visitors | `{"plate":"44어5555","startAt":"2026-12-20T09:00:00+09:00","endAt":"2026-12-28T09:00:00+09:00"}` — 8일 | 400 |
| 57 | POST /zones/5/closures | C(주민) `{"startAt":"2026-12-20T08:00:00+09:00","endAt":"2026-12-20T12:00:00+09:00","reason":"제설 작업"}` | 403 |
| 58 | POST /auth/login | admin@test.com | 200 |
| 59 | POST /zones/5/closures | 57과 같은 본문 | 201 · closure id 4 |
| 60 | POST /zones/5/closures | `10:00~11:00` 겹침 | 409 |
| 61 | GET /zones/guide?…(52와 동일) | 통제 반영 확인 | 200 · available 1곳(B1 A구역) · restricted 3곳 |
| 62 | GET /visitors?date=2026-12-20 | 관리사무소 날짜 검색 — 같은 단지 전체 | 200 · 3건(id 1, 3, 6) (다른 단지 4번 제외) |
| 63 | GET /visitors?plate=4567 | 관리사무소 차량번호 검색 | 200 · 1건(id 1, 23하4567) |

**고유 기능 4 — 단지 전체 주차 여유 안내** (관리자 로그인 상태)
| No | 요청 | 본문/설명 | 기대 |
|---|---|---|---|
| 64 | GET /zones | 지도용 구역 목록 | 200 · 5개 구역(B1 B구역 closedNow true) |
| 65 | GET /parking/availability | — | 200 · totalSpaces 108 · estimatedVehicles 87 · availableSpaces 21 |
| 66 | POST /parking/logs | `{"type":"IN"}` | 201 · estimatedVehicles 88 · availableSpaces 20 |
| 67 | POST /parking/logs | `{"type":"PARK"}` | 400 |
| 68 | POST /auth/login | A | 200 |
| 69 | POST /parking/logs | `{"type":"OUT"}` — 주민은 기록 불가 | 403 |
| 70 | GET /parking/availability | — | 200 · availableSpaces 20 |

> 주의: 36·45·47은 시드 시각(seedNow+10h) 기준이므로 **reset 후 몇 시간 안에** 실행해야 한다(평가 절차가 reset 직후 실행이므로 문제 없음). README와 설명 문서에도 이 점을 적는다.

### 9.3 tools/run-requests.mjs (자동 검증 스크립트, 의존성 없이 Node 22 내장 fetch 사용)
동작 명세:
1. `requests.http`를 읽어 `@baseUrl = ...` 변수를 얻는다.
2. `###`로 시작하는 줄마다 새 요청 블록. 제목에서 `→ (\d{3})`로 기대 코드 추출.
3. 블록 안에서 `#`로 시작하는 줄은 무시, 첫 번째 비주석 줄 = `METHOD URL`, 이어지는 `Header: value` 줄들, 빈 줄 이후 = 본문.
4. `{{baseUrl}}` 치환, `{{$datetime iso8601 N h}}` → `new Date(Date.now() + N*3600000).toISOString()` 치환 (단위 h만 지원하면 충분, m·d도 지원하면 좋음).
5. 쿠키 jar: 응답의 `set-cookie`에서 `connect.sid=...` 부분을 저장해 다음 요청의 `Cookie` 헤더로 전송 (로그아웃 시 clearCookie가 오면 비우기).
6. 각 요청마다 `✅/❌ 제목 (실제 코드)` 출력, ❌이면 응답 본문 앞 300자 출력. 끝에 `통과 n / 전체 m`, 실패가 있으면 `process.exitCode = 1`.
사용: 서버 실행 중 다른 터미널에서 `npm run reset` 후 `npm run test:http`.

---

## 10. 화면 (public/)

### 10.1 공통 — public/js/common.js (모든 페이지에서 `<script src="/js/common.js"></script>` 후 화면 JS 로드)
```js
// fetch 래퍼 — JSON 요청/응답, 401이면 로그인 화면으로 이동
async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (res.status === 401 && !location.pathname.endsWith('/login.html')) {
    location.href = '/login.html';
  }
  return { ok: res.ok, status: res.status, data };
}
// 현재 사용자 확인 — 로그인 안 했으면 login.html로. adminOnly면 관리자 아닐 때 map.html로
async function requireUser({ adminOnly = false } = {}) { ... GET /auth/me ... renderNav(user); startNotificationPolling(user); return user; }
// 상단 메뉴: 로고 "단지명 주차장" | 주차장 지도 | 내 차량 | 이중주차 | 차단 현황·알림(배지) | 방문차량 | (관리자) 구역 통제, 방문차량 조회 | 이름 | 🔔 알림 켜기 | 로그아웃
function renderNav(user) { ... }
// 시각 표시 — "12월 20일 오전 09:00"
function fmt(iso) { return new Date(iso).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }); }
// <input type="datetime-local"> 값 ↔ ISO
function localInputToIso(v) { return new Date(v).toISOString(); }
function isoToLocalInput(iso) { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
// 메시지 표시 (오류는 빨간색)
function showMessage(el, text, isError = false) { el.textContent = text; el.className = isError ? 'msg error' : 'msg ok'; }
// URL 쿼리 값
function qs(name) { return new URLSearchParams(location.search).get(name); }
// 요소 생성 헬퍼 — textContent만 사용 (XSS 방지)
function el(tag, text, className) { ... }
```
**알림 폴링 + 브라우저 팝업** (`startNotificationPolling(user)`):
- 20초마다(+페이지 로드 직후 1회) `GET /notifications/unread-count` → 배지 숫자 갱신(0이면 숨김).
- `localStorage` 키 `lastNotifiedId:<userId>` (try/catch로 감쌈). 값이 없으면 현재 `latestId`로 초기화만 하고 팝업 X.
- `latestId > 저장값`이고 `Notification.permission === 'granted'`면 `GET /notifications?unread=true` → id가 저장값보다 큰 알림마다 `new Notification('주차 알림', { body: n.message, tag: 'n' + n.id })`, 클릭 시 `window.focus(); location.href = '/blocks.html'`. 그 후 저장값 = latestId.
- 메뉴의 "🔔 알림 켜기" 버튼: `Notification.permission === 'default'`일 때만 표시, 클릭 시 `Notification.requestPermission()` (사용자 클릭 이벤트 안에서 호출해야 함). `'Notification' in window`가 아니면 숨김. localhost는 보안 컨텍스트라 동작함.

### 10.2 화면별 명세 (제안서 5장 화면 목록과 1:1)

| # | 파일 | 화면 | 사용하는 API | 핵심 동작 |
|---|---|---|---|---|
| 0 | index.html | 진입 | GET /auth/me | 로그인 상태면 map.html, 아니면 login.html로 이동 |
| 1 | signup.html | 회원가입 | GET /complexes, POST /auth/signup | 단지 select 채우기 → 가입 성공 시 "가입 완료" 후 login.html |
| 2 | login.html | 로그인 | POST /auth/login | 성공 → map.html. 실패 메시지 표시. 하단에 시드 테스트 계정 안내 문구(a@test.com 등) |
| 3 | vehicles.html | 주민 차량 등록 | GET/POST /vehicles, DELETE /vehicles/:id | 목록 표 + 등록 폼 + 삭제 버튼(확인은 페이지 내 "정말 삭제?" 2단계 버튼, confirm() 사용 가능) |
| 4 | map.html | 주차장 지도 및 구역 상세 | GET /parking/availability, GET /zones, GET /zones/:id, (관리자) POST /parking/logs | 상단 카드: **추정 여유 N면 / 총 M면**, 추정 차량 수, 기준 시각, 현재 통제 중 면수. 아래: 층별 섹션에 구역 타일(색: ALL 회색·RESIDENT 파랑·VISITOR 초록, 통제 중이면 빨간 테두리+"통제 중"). 타일 클릭 → 우측/하단 상세 패널(면수, 허용 유형, 예정 통제 목록). 관리자면 "모의 입차 +1 / 출차 −1" 버튼 → 카드 갱신. 60초마다 availability 재조회 |
| 5 | double-parking.html | 이중주차 등록·수정 | GET /vehicles, GET /double-parkings/mine, POST /double-parkings, PATCH /double-parkings/:id, POST /double-parkings/:id/complete | 위: "내 이중주차" 카드 목록(상태, 이동 예정 시각, 위치, 막힌 차량 목록과 각 최근 요청 상태 → "요청 보기" 링크 `move-request.html?targetId=`), ACTIVE면 [수정] [이동 완료] 버튼. 아래: 등록 폼(내 차량 select, 막힌 차량번호 입력칸 + "번호 추가" 버튼으로 최대 5칸, 이동 예정 시각 datetime-local, 위치 메모). [수정] 누르면 폼이 수정 모드(시각·메모만 편집). 404 응답이면 `unmatchedPlates`를 메시지에 표시 |
| 6 | blocks.html | 내 차량 차단 현황 및 알림함 | GET /double-parkings/blocked, GET /notifications, PATCH /notifications/:id/read, PATCH /notifications/read-all | 위: 차단 현황 카드(내 차량 ← 막은 차량번호, 이동 예정 시각, 위치 메모, 최근 요청 상태, [이동 요청] → move-request.html?targetId=). 아래: 알림 목록(안 읽음 굵게, 클릭 시 읽음 처리, moveRequest가 있으면 해당 targetId 화면으로 이동), [모두 읽음] 버튼, "안 읽은 것만" 체크박스 |
| 7 | move-request.html?targetId= | 이동 요청·응답 상세 | GET /targets/:id, POST /targets/:id/move-requests, POST /move-requests/:id/(accept\|propose\|agree\|decline) | 상단: 이중주차 정보(차량, 막힌 내 차량, 현재 이동 예정 시각, 상태). 요청 이력 타임라인. `viewerRole`에 따라: BLOCKED_OWNER → 진행 중 요청 없고 ACTIVE면 요청 폼(희망 시각, 메시지), PROPOSED면 [동의] [거절]. PARKER → PENDING이면 [수락] + [다른 시각 제안](datetime-local). 액션 후 화면 다시 불러오기 |
| 8a | visitors.html | 내 방문차량 목록 | GET /visitors?date=&plate= | 날짜·차량번호 필터 폼 + 표(차량번호, 방문 시작~종료, 메모) → 행 클릭 시 visitor-detail.html?id= . [방문차량 등록] 버튼 |
| 8b | visitor-detail.html?id= | 방문차량 상세 | GET /visitors/:id, DELETE /visitors/:id | 정보 + **구역 안내 박스**(이용 가능 구역 초록 목록 / 통제로 제한된 구역과 통제 시간·사유 주황 목록). [수정] → visitor-form.html?id= , [삭제] → 목록으로 |
| 9 | visitor-form.html(?id=) | 방문차량 등록·수정 | GET /visitors/:id(수정 시), POST /visitors, PATCH /visitors/:id, GET /zones/guide | 차량번호, 시작·종료 datetime-local, 메모. **시간 입력이 바뀔 때마다 /zones/guide로 미리보기** 표시. 저장 성공 → visitor-detail.html?id= |
| 10 | admin-closures.html | 관리자 구역 통제 | GET /zones, GET /zones/closures, POST /zones/:id/closures, DELETE /zones/closures/:id | requireUser({adminOnly:true}). 구역 select + 시작/종료 + 사유 폼, 통제 일정 표(진행 중/예정/종료 표시) + 삭제 버튼 |
| 11 | admin-visitors.html | 관리자 방문차량 조회 | GET /visitors?date=&plate= | adminOnly. 날짜·차량번호 검색 → 표(등록 주민 이름, 차량번호, 기간, 메모) → 행 클릭 시 visitor-detail.html |

### 10.3 스타일 (public/css/style.css)
- 최대 폭 960px 가운데 정렬, 시스템 폰트, 기본 색: 진한 남색 `#1f3a5f` 헤더, 강조 `#2b7a78`, 오류 `#c0392b`, 경고 `#e67e22`.
- 공통 클래스: `.card`, `.grid`(구역 타일), `.tile.all/.resident/.visitor/.closed`, `.badge`, `.btn`, `.btn.secondary`, `.btn.danger`, `.msg.ok/.error`, `table.list`.
- 모바일(폭 600px 이하)에서 폼·표가 한 줄로 쌓이도록 flex-wrap.

---

## 11. 주석 작성 기준 (2점 + 질의응답 대비)
- 각 Controller 함수 위: `// POST /double-parkings — 고유① 이중주차 등록` + 검증 순서를 번호 목록으로 (예: `// ① 형식 400 → ② 차량 404 → ③ 소유자 403 → ④ 진행 중 409 → ⑤ 같은 단지 차량번호 대조 404`).
- 트랜잭션을 쓰는 Store 함수: 왜 트랜잭션이 필요한지 한 줄.
- 판단 조건 줄 옆: `// 희망 시각이 현재 안내 시각보다 빨라야 의미 있는 요청`처럼 규칙의 이유.
- 과도한 주석(코드를 그대로 읽어주는 주석)은 쓰지 않는다.

---

## 12. 발표 시연 시나리오 (2분 — 참고용)
1. (사전) `npm run reset` → `npm run dev` → 브라우저 2개 창(일반 창 = B, 시크릿 창 = A) 각각 로그인, A 창에서 🔔 알림 허용
2. B: 이중주차 등록(56다7890 → 12가3456 막음, 이동 예정 내일 08:00) → **A 창에 브라우저 팝업 + 배지**
3. A: 차단 현황 → 이동 요청(07:00, "출근해야 해요") → B 창 알림
4. B: 다른 시각 제안 07:30 → A: 동의 → 이동 예정 시각 변경 확인 → B: 이동 완료 → A 알림
5. A: 방문차량 등록(12/20 09~18시) → 구역 안내(가능/통제) 표시 → 목록 조회
6. 지도 화면에서 추정 여유 면수 표시

---

## 13. 제출 전 자가 점검 (안내 PDF 6쪽 그대로)
1. 프로젝트 폴더를 zip으로 압축 (`node_modules`, `.env`, `src/generated`, `dist` 제외) → 파일명 `김명관_60220889_고급웹final.zip`
2. 새 폴더에 압축 해제 → `.env.example` 복사해 `.env` 작성
3. `npm install` → `npm run reset` → `npm run dev`
4. requests.http 전체 실행 (REST Client로 직접 + `npm run test:http`) → 모두 제목 코드와 일치
5. 브라우저에서 11개 화면 모두 동작 확인
6. 필수 파일 확인: package.json, package-lock.json, tsconfig.json, prisma.config.ts, prisma/(schema.prisma, migrations/, seed.ts), .env.example, requests.http, public/ 전체

---

## 14. README.md (프로젝트 루트) 내용
- 프로젝트 이름·이름·학번, 한 줄 소개
- 실행 순서: `.env.example` → `.env` (DATABASE_URL 입력) → `npm install` → `npm run reset` → `npm run dev` → http://localhost:3000
- 시드 계정 표 (5.2 표, 비밀번호 pass1234 — 테스트용)
- requests.http 실행 안내 (reset 직후 순서대로)
- 폴더 구조 간단 설명

---

## 15. 설명 문서(PDF) 준비 메모 — 구현 완료 후 작성
안내 PDF 7쪽의 **순서와 제목 그대로**: 1.표지 / 2.개요와 실행 방법 / 3.데이터 모델 / 4.API 목록 / 5.화면과 동작 흐름도 / 6.고유 기능
- 2장에 **제안서 대비 변경 사항과 이유** 기재:
  - 알림: 웹 알림을 "알림함 + 배지 폴링 + 브라우저 Notification 팝업"으로 구체화
  - 이동 요청에 "제안 거절(decline)" 상태 추가 — 제안을 거절한 뒤 새 요청을 할 수 있도록
  - 주차 구역 허용 차량 유형을 ALL/RESIDENT/VISITOR로 정의 — 방문차량 안내 기준으로 사용
  - 단지 모델(Complex) 명시 — 같은 단지 차량번호 대조 범위
  - 관리사무소의 모의 입·출차 기록 API 추가 — 시연용
  - 이중주차 대상 차량번호 중 미등록 번호가 있으면 전체 거부(404)
- 3장 관계도: 4.1 관계를 ERD로 (dbdiagram 등)
- 4장: 7장 API 표를 정리해 사용
- 5장: 화면별 캡처 + 흐름도(로그인 / 데이터 등록(방문차량) / 고유①~④ 각각): `사용자 동작 → fetch(메서드 경로) → Router → Controller 함수 → Store 함수 → 응답 코드 → 화면 표시`
- 6장: 7.5·7.6·7.7·7.8·7.10의 처리 규칙, 구현 위치(파일·함수), 거부 시 상태 코드
