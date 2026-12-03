<div align="center">

<img src="public/brand-mark.svg" width="72" alt="차곡차곡 로고" />

# 차곡차곡

**이중주차, 내려가기 전에 확인하세요.**<br />
이중주차 알림부터 비대면 이동 시간 조율, 방문차량 구역 안내까지 — 아파트 단지 주차 관리 웹 서비스

![Node.js](https://img.shields.io/badge/Node.js-22.12%2B-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Supabase-4169E1?logo=postgresql&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-0.187-000000?logo=threedotjs&logoColor=white)


<img src="docs/images/home.jpg" width="860" alt="홈 화면 — 아파트 지상 주차장 그림에서 내 차를 막은 차량 확인" />

</div>

---

## 목차

1. [왜 만들었나](#왜-만들었나)
2. [고유 기능](#고유-기능)
3. [빠른 시작](#빠른-시작)
4. [시드 계정](#시드-계정)
5. [화면](#화면)
6. [구조](#구조)
7. [데이터 모델](#데이터-모델)
8. [API](#api)
9. [테스트](#테스트)
10. [설계 결정과 질의응답](#설계-결정과-질의응답)

---

## 왜 만들었나

저녁에 주차장이 가득 차면 이중주차가 생기고, 다음 날 아침 막힌 차주는 **주차장에 내려가서야** 그 사실을 알게 됩니다.
상대 차주와 연락이 닿지 않으면 출차가 늦어지고 이웃 간 갈등으로 이어집니다.

차곡차곡은 이중주차한 주민이 **막은 차량번호와 이동 예정 시각**을 입력하면, 같은 단지에 등록된 차량의 차주에게 바로 알림을 보냅니다.
더 일찍 나가야 하는 차주는 웹에서 **희망 시각을 요청**하고, 두 사람은 얼굴을 붉히지 않고 시간을 맞출 수 있습니다.

| 사용자 | 하는 일 |
|---|---|
| 🏠 입주민 | 차량 등록, 이중주차 알리기 · 이동 요청 · 응답, 방문차량 등록 |
| 🛠 관리사무소 | 구역 통제(청소·공사) 등록, 방문차량 조회, 단지 이중주차 현황 확인, 입·출차 기록 |

---

## 고유 기능

<table>
<tr>
<td width="50%" valign="top">

### ① 차량번호로 이중주차 알림 자동 생성
막은 차량번호(최대 5대)와 이동 예정 시각을 입력하면 **같은 단지**의 등록 차량과 대조해, 막힌 차량마다 그 차주에게 알림을 보냅니다.
등록되지 않은 번호가 하나라도 있으면 아무것도 저장하지 않고 `404`와 해당 번호 목록을 돌려줍니다.

</td>
<td width="50%"><img src="docs/images/double-parking.jpg" alt="이중주차 등록 화면" /></td>
</tr>
<tr>
<td valign="top">

### ② 이동 희망 시각 제안과 비대면 응답
막힌 차주가 **안내 시각보다 이른** 희망 시각을 보내면, 이중주차한 차주는 **수락**하거나 **다른 시각을 제안**합니다.
합의되면 이동 예정 시각이 바뀌고 함께 막힌 모든 차주에게 새 시각을 알립니다. 응답이 없으면 요청을 취소하고, 예정 시각이 지나면 재알림을 보낼 수 있습니다.

</td>
<td><img src="docs/images/move-request-agreed.jpg" alt="이동 요청과 응답을 대화 형태로 보여 주는 화면" /></td>
</tr>
<tr>
<td valign="top">

### ③ 방문차량 등록과 구역 안내
방문 시간과 구역 통제(청소·공사) 일정을 비교해 **이용 가능한 구역**과 **통제로 제한되는 구역**을 바로 안내합니다.
입주민 전용 구역은 안내에서 제외합니다.

</td>
<td><img src="docs/images/visitor-form.jpg" alt="방문차량 등록과 구역 미리 보기" /></td>
</tr>
<tr>
<td valign="top">

### ④ 단지 전체 주차 여유 안내
**집계 시작 시점 차량 수 + 입차 − 출차**로 현재 차량 수를 추정하고, 단지 전체 주차면 수에서 빼서 추정 여유 면수를 보여 줍니다.
관리사무소는 모의 입·출차를 기록해 시연할 수 있습니다.

</td>
<td><img src="docs/images/map.jpg" alt="주차장 지도와 추정 여유 면수" /></td>
</tr>
</table>

---

## 빠른 시작

> 필요 환경: **Node.js 22.12 이상** (Prisma 7.10.1 요구 사항: `^20.19 || ^22.12 || >=24.0`), PostgreSQL(Supabase 권장 — **서울 리전**이면 응답이 빠릅니다)

```bash
# 1. 환경 변수 — .env.example을 복사한 뒤 DATABASE_URL에 Supabase Session pooler 연결 문자열 입력
cp .env.example .env

# 2. 설치 (postinstall에서 Prisma Client 생성, 브라우저용 Three.js 복사)
npm install

# 3. DB 초기화 → 마이그레이션 → 시드 데이터 입력
#    ⚠️ 연결된 DB의 모든 데이터가 삭제됩니다. 프로젝트 전용 DB에서만 실행하세요.
npm run reset

# 4. 서버 실행 → http://localhost:3000
npm run dev
```

**휴대폰에서 확인** — PC와 같은 Wi-Fi에 연결한 뒤 `http://PC의-IPv4-주소:3000`으로 접속합니다(`ipconfig`로 확인). `http` 접속에서는 브라우저 알림 팝업이 나오지 않으며, 앱 안의 알림은 동작합니다.

| 명령 | 설명 |
|---|---|
| `npm run dev` | 개발 서버 (파일 변경 시 자동 재시작) |
| `npm run check` | TypeScript 타입 검사 |
| `npm run reset` | DB 초기화 + 시드 데이터 입력 |
| `npm run test:http` | requests.http 98개 요청 자동 실행 (서버 실행 중) |
| `npm run test:parking` | 임시 스키마에서 전체 회귀 + 동시성·권한 검사 |

---

## 시드 계정

> 테스트용 계정입니다. 비밀번호는 모두 **`pass1234`** 이며 로그인 화면의 시연 계정 버튼으로 바로 로그인할 수 있습니다.

| 이메일 | 이름 | 권한 | 단지 | 차량 |
|---|---|---|---|---|
| `admin@test.com` | 관리사무소 | 관리자 | 명지숲마을 | — |
| `a@test.com` | 홍길동 | 입주민 | 명지숲마을 | `12가3456` `34나5678` |
| `b@test.com` | 주민B | 입주민 | 명지숲마을 | `56다7890` |
| `c@test.com` | 주민C | 입주민 | 명지숲마을 | `78라1234` `22사3333` |
| `d@test.com` | 주민D | 입주민 | 솔빛마을 | `90마5678` |

시드에는 **주민C(78라1234)가 홍길동(34나5678)을 막고 있는** 진행 중 이중주차 1건이 들어 있습니다.

<details>
<summary><b>2분 시연 순서 예시</b></summary>

1. 일반 창은 **주민B**, 시크릿 창은 **홍길동**으로 로그인 (프로필 메뉴 → 브라우저 알림 켜기)
2. 주민B: 이중주차 → **내가 막았어요** 탭에서 `12가3456`을 막았다고 등록
3. 홍길동: 홈 패널 위쪽의 선택 상자에서 **내 차 12가3456 · 앞차 56다7890** 선택 → **시간 조율** → 희망 시각을 골라 **이동 요청 보내기**
4. 주민B: 내가 막았어요 목록에서 **응답 필요** 차량 선택 → 시각을 골라 **이 시각으로 제안**
5. 홍길동: 홈 패널의 **이 시각으로 할게요** → 주민B: 이중주차 목록에서 **이동 완료**
6. 홍길동: 방문차량 등록 → 구역 안내 확인 / 주차장 지도에서 여유 면수 확인

상대 창에는 새로고침 없이 바로 나타납니다(SSE). 두 창을 나란히 띄워 두면 시연하기 좋습니다.

</details>

---

## 화면

### 홈 — 누가 내 차를 막았는지 한눈에

홈은 화면 전체가 아파트 지상 주차장입니다. 내 차(초록)와 이중주차로 얽힌 차량을 보여 주고, 차나 번호판을 누르면 패널에서 바로 이동 요청·응답·이동 완료를 처리합니다.
서버에는 실제 주차 좌표가 없으므로, 배치는 **등록된 "누가 누구를 막았는지"를 그린 가상 배치**이고 주변 차량은 장식입니다. 3D를 쓸 수 없는 환경에서는 같은 정보를 차량 목록으로 보여 줍니다.

| 낮 (라이트 모드) | 밤 (다크 모드) |
|---|---|
| ![낮 홈](docs/images/home.jpg) | ![밤 홈](docs/images/home-night.jpg) |

### 나머지 화면

모든 화면은 홈의 주차장을 배경으로 하고, 라이트·다크 모드를 지원합니다(프로필 메뉴에서 시스템·라이트·다크 선택).
메뉴는 데스크톱과 모바일 모두 **홈 · 주차장 · 이중주차 · 방문차량 · 내 차량** 다섯 개입니다.
관리사무소는 프로필 메뉴에서 단지 이중주차 현황, 구역 통제, 방문차량 조회를 엽니다.

| 로그인 | 이중주차 — 내 차가 막혔어요 | 이동 요청 — 제안받은 시각 |
|---|---|---|
| ![로그인](docs/images/login.jpg) | ![내 차가 막혔어요](docs/images/blocks.jpg) | ![제안받은 시각](docs/images/move-request-owner.jpg) |
| **방문차량 상세 · 구역 안내** | **알림** | **내 차량** |
| ![방문차량 상세](docs/images/visitor-detail.jpg) | ![알림](docs/images/notifications.jpg) | ![내 차량](docs/images/vehicles.jpg) |
| **관리자 — 단지 이중주차 현황** | **관리자 — 구역 통제** | **관리자 — 방문차량 조회** |
| ![단지 이중주차 현황](docs/images/admin-double-parking.jpg) | ![구역 통제](docs/images/admin-closures.jpg) | ![방문차량 조회](docs/images/admin-visitors.jpg) |

<details>
<summary><b>모바일 화면</b></summary>

| 홈 | 이중주차 | 이동 요청 |
|---|---|---|
| <img src="docs/images/mobile-home.jpg" width="260" alt="모바일 홈" /> | <img src="docs/images/mobile-blocks.jpg" width="260" alt="모바일 이중주차" /> | <img src="docs/images/mobile-move.jpg" width="260" alt="모바일 이동 요청" /> |

</details>

---

## 구조

```mermaid
flowchart LR
  B["브라우저<br/>public/*.html · js"] -- "fetch (JSON, 세션 쿠키)" --> R["Router<br/>src/routes"]
  R --> MW["미들웨어<br/>requireLogin · requireAdmin · validateId"]
  MW --> C["Controller<br/>입력 검증 · 권한 · 상태 코드"]
  C --> S["Store<br/>Prisma 질의 · 트랜잭션"]
  S --> DB[("PostgreSQL<br/>Supabase")]
  C -. "오류" .-> E["errorHandler<br/>{ message } JSON"]
```

- **Router ↔ Controller ↔ Store** 를 분리했습니다. Controller는 HTTP(검증·권한·상태 코드)를, Store는 데이터(Prisma)를 담당하며 Store는 HTTP를 알지 못합니다.
- 상태를 바꾸면서 알림을 만드는 작업(이중주차 등록, 요청·응답, 이동 완료)은 **한 트랜잭션**으로 저장해 "알림 없는 변경"이 남지 않게 했습니다.
- 비밀번호는 **bcrypt** 해시로 저장합니다. 로그인은 **Passport(passport-local)** 로 확인하고, **express-session** 세션에는 사용자 id만 저장해 요청마다 `req.user`를 복원합니다(`src/passport.ts`).

```text
final_project/
├─ prisma/            schema.prisma · migrations/ · seed.ts
├─ src/
│  ├─ passport.ts     LocalStrategy · serializeUser · deserializeUser
│  ├─ routes/         URL ↔ Controller 연결
│  ├─ controllers/    입력 검증 · 권한 확인 · 응답 결정
│  ├─ stores/         Prisma 데이터 접근 · 트랜잭션 · 행 잠금
│  ├─ middlewares/    로그인 · 관리자 확인 · id 검증 · 에러 처리
│  └─ utils/          차량번호·시각 검증, 알림 문구, 구역 안내·여유 면수 계산
├─ public/            화면 (HTML · CSS · JS · 폰트 · 아이콘 · 배경 이미지)
│  └─ js/             parking-scene · scene-* (홈 3D 장면), home-parking (패널),
│                     parking-request-ui (홈·상세 공용 이동 요청 UI)
├─ tools/             requests.http 실행기 · 통합 테스트 · Three.js 복사(postinstall)
├─ docs/images/       README 화면 캡처
└─ requests.http      평가용 요청 98개
```

---

## 데이터 모델

```mermaid
erDiagram
  Complex ||--o{ User : "거주"
  Complex ||--o{ Vehicle : "등록"
  Complex ||--o{ ParkingZone : "보유"
  Complex ||--o{ CountBaseline : "집계"
  User ||--o{ Vehicle : "소유"
  User ||--o{ VisitorVehicle : "등록"
  User ||--o{ MoveRequest : "요청"
  User ||--o{ Notification : "수신"
  Vehicle ||--o{ DoubleParking : "이중주차"
  Vehicle ||--o{ DoubleParkingTarget : "막힘"
  DoubleParking ||--o{ DoubleParkingTarget : "대상"
  DoubleParkingTarget ||--o{ MoveRequest : "이동 요청"
  DoubleParking ||--o{ Notification : "관련"
  MoveRequest ||--o{ Notification : "관련"
  ParkingZone ||--o{ ZoneClosure : "통제"
  CountBaseline ||--o{ EntryExitLog : "입출차"
```

| 모델 | 주요 필드 |
|---|---|
| `User` | email(고유), passwordHash, name, role(`RESIDENT`·`ADMIN`), complexId |
| `Vehicle` | plate, complexId, ownerId — 단지 안에서 차량번호 고유 |
| `DoubleParking` | vehicleId, expectedMoveAt, locationMemo, status(`ACTIVE`·`COMPLETED`) |
| `DoubleParkingTarget` | doubleParkingId, blockedVehicleId — 막힌 차량 1대당 1건 |
| `MoveRequest` | targetId, requesterId, desiredAt, proposedAt, status |
| `Notification` | userId, type, message, isRead, doubleParkingId, moveRequestId |
| `ParkingZone` · `ZoneClosure` | 층·구역·면수·허용 유형 / 통제 시작·종료·사유 |
| `VisitorVehicle` | userId, plate, startAt, endAt, memo — **주요 데이터(CRUD)** |
| `CountBaseline` · `EntryExitLog` | 집계 시작 시각·차량 수 / 입차·출차 기록 |

<details>
<summary><b>이동 요청 상태 흐름</b></summary>

```mermaid
stateDiagram-v2
  [*] --> PENDING: 막힌 차주가 요청
  PENDING --> ACCEPTED: 이중주차 차주 수락
  PENDING --> PROPOSED: 다른 시각 제안
  PROPOSED --> AGREED: 요청자 동의
  PROPOSED --> DECLINED: 요청자 거절
  PENDING --> CANCELLED: 요청자 취소
  PROPOSED --> CANCELLED: 요청자 취소
  PENDING --> CLOSED: 이동 완료
  PROPOSED --> CLOSED: 이동 완료
```

</details>

---

## API

🔓 로그인 불필요 · 🔒 로그인 필요(없으면 `401`) · 👮 관리사무소 전용(아니면 `403`)

<details open>
<summary><b>인증 · 차량 · 방문차량</b></summary>

| 메서드 | 경로 | 권한 | 설명 |
|---|---|---|---|
| POST | `/auth/signup` | 🔓 | 회원가입 (`201` · 이메일 중복 `409`) |
| POST | `/auth/login` | 🔓 | 로그인 (`200` · 실패 `401`) |
| POST | `/auth/logout` | 🔓 | 로그아웃 |
| GET | `/auth/me` | 🔒 | 현재 사용자 |
| GET | `/complexes` | 🔓 | 단지 목록 (회원가입용) |
| GET · POST | `/vehicles` | 🔒 | 내 차량 목록 · 등록 |
| DELETE | `/vehicles/:id` | 🔒 | 차량 삭제 (본인 · 진행 중 이중주차면 `409`) |
| GET | `/visitors?date=&plate=` | 🔒 | 방문차량 목록·검색 (관리자는 단지 전체) |
| GET | `/visitors/:id` | 🔒 | 상세 + 구역 안내 |
| POST | `/visitors` | 🔒 | 등록 + 구역 안내 (`201` · 기간 겹침 `409`) |
| PATCH · DELETE | `/visitors/:id` | 🔒 | 수정 · 삭제 (작성자 본인만, 아니면 `403`) |

</details>

<details>
<summary><b>이중주차 · 이동 요청 · 알림</b></summary>

| 메서드 | 경로 | 권한 | 설명 |
|---|---|---|---|
| POST | `/double-parkings` | 🔒 | 이중주차 등록 + 막힌 차주 알림 (미등록 번호 `404`) |
| GET | `/double-parkings/mine` | 🔒 | 내가 한 이중주차 |
| GET | `/double-parkings/blocked` | 🔒 | 내 차를 막은 이중주차 |
| GET | `/double-parkings/active` | 👮 | 단지 진행 중 현황 |
| GET · PATCH | `/double-parkings/:id` | 🔒 | 상세 · 시각/위치 수정 |
| POST | `/double-parkings/:id/complete` | 🔒 | 이동 완료 (진행 중 요청 종료) |
| GET | `/targets/:id` | 🔒 | 이동 요청 화면 정보 |
| POST | `/targets/:id/move-requests` | 🔒 | 이동 요청 (안내 시각보다 늦으면 `400`) |
| POST | `/targets/:id/remind` | 🔒 | 예정 시각 경과 후 재알림 (5분 간격, 초과 `429`) |
| POST | `/move-requests/:id/accept` | 🔒 | 수락 |
| POST | `/move-requests/:id/propose` | 🔒 | 다른 시각 제안 |
| POST | `/move-requests/:id/agree` | 🔒 | 제안 동의 |
| POST | `/move-requests/:id/decline` | 🔒 | 제안 거절 |
| POST | `/move-requests/:id/cancel` | 🔒 | 요청 취소 |
| GET | `/notifications?unread=` | 🔒 | 알림 목록 |
| GET | `/notifications/unread-count` | 🔒 | 안 읽은 알림 수 |
| GET | `/notifications/stream` | 🔒 | 실시간 알림 연결 (SSE) |
| PATCH | `/notifications/read-all` · `/notifications/:id/read` | 🔒 | 읽음 처리 |

</details>

<details>
<summary><b>주차 구역 · 여유 면수</b></summary>

| 메서드 | 경로 | 권한 | 설명 |
|---|---|---|---|
| GET | `/zones` | 🔒 | 구역 목록 + 현재 통제 여부 |
| GET | `/zones/guide?startAt=&endAt=` | 🔒 | 방문 시간 구역 안내 미리 보기 |
| GET | `/zones/:id` | 🔒 | 구역 상세 + 예정 통제 |
| GET | `/zones/closures` | 👮 | 통제 일정 목록 |
| POST | `/zones/:id/closures` | 👮 | 통제 등록 (시간 겹침 `409`) |
| DELETE | `/zones/closures/:id` | 👮 | 통제 삭제 |
| GET | `/parking/availability` | 🔒 | 추정 여유 면수 |
| POST | `/parking/logs` | 👮 | 모의 입·출차 기록 |
| POST | `/parking/baselines` | 👮 | 집계 기준 새로 시작 |

</details>

모든 오류 응답은 `{ "message": "..." }` 형식입니다. 로그인 확인(`401`)과 관리자 확인(`403`)이 Router에서 먼저 실행되고, Controller 안의 검증 순서는 API마다 다릅니다(설명 문서 4장).

---

## 테스트

`requests.http`는 `npm run reset` 직후 **01번부터 순서대로** 실행하면 모든 요청이 제목의 상태 코드를 반환합니다.

| 번호 | 범위 |
|---|---|
| 01–15 | 필수 시나리오 — 회원가입·로그인, 방문차량 CRUD·검색, 403·404·401 |
| 16–34 | 고유 ① 이중주차 알림 자동 생성 |
| 35–51 | 고유 ② 이동 시각 제안과 비대면 응답 |
| 52–63 | 고유 ③ 방문차량 등록과 구역 안내 |
| 64–70 | 고유 ④ 단지 전체 주차 여유 안내 |
| 71–98 | 추가 — 요청 취소, 재알림 권한, 관리자 현황 |

- 시드 이중주차의 이동 예정 시각이 `reset 시각 + 10시간`이므로 reset 후 몇 시간 안에 실행합니다.
- 현재 시각이 필요한 값은 REST Client의 `{{$datetime iso8601 N h}}`를 사용해 언제 실행해도 결과가 같습니다.
- `npm run test:parking`은 프로젝트 DB에 **임시 스키마**를 만들어 마이그레이션·시드·98개 요청과 동시성·권한 검사를 실행한 뒤 정리합니다. 기존 데이터는 건드리지 않으며, DB 계정에 스키마 생성·삭제 권한이 필요합니다.

---

## 설계 결정과 질의응답

<details>
<summary><b>미등록 차량번호가 섞이면 왜 전체를 거부하나요?</b></summary>

일부만 저장하면 알림을 받지 못한 차주가 있다는 사실을 등록한 사람이 놓치기 쉽습니다. 하나라도 없으면 아무것도 저장하지 않고 `404`와 `unmatchedPlates`를 돌려줍니다.
</details>

<details>
<summary><b>응답이 없으면 요청자는 계속 기다려야 하나요?</b></summary>

확정 전(`PENDING`·`PROPOSED`) 요청은 요청자가 취소하고 새 시각으로 다시 요청할 수 있습니다. 취소 이력과 상대방 알림은 남습니다.
</details>

<details>
<summary><b>취소와 수락이 동시에 들어오면 어떻게 되나요?</b></summary>

같은 이중주차 행을 트랜잭션 안에서 잠근 뒤 요청의 현재 상태를 조건으로 갱신합니다. 먼저 처리된 하나만 성공하고 나머지는 `409`가 됩니다. 알림도 같은 트랜잭션에서 저장합니다.
</details>

<details>
<summary><b>알림은 어떻게 바로 도착하나요? 왜 WebSocket이 아닌가요?</b></summary>

화면이 `GET /notifications/stream`(Server-Sent Events) 연결을 열어 두고, 서버는 알림을 저장한 트랜잭션이 끝난 뒤 받을 사용자에게 신호를 보냅니다. 서버에서 화면으로만 알리면 되고 등록·응답은 `fetch`로 보내므로 양방향인 WebSocket은 필요하지 않았습니다. SSE는 브라우저 기본 기능이고 끊기면 자동으로 다시 연결합니다. 연결이 안 될 때를 대비해 20초 주기 확인도 남겼습니다. 화면을 닫은 상태의 알림은 푸시 알림이 필요하며 지원하지 않습니다.
</details>

<details>
<summary><b>같은 등록이 동시에 여러 번 들어오면 어떻게 되나요?</b></summary>

"겹치는 것이 있는지 확인"과 "저장"이 따로 실행되면 둘 다 확인을 통과할 수 있습니다. 그래서 트랜잭션 안에서 기준이 되는 행(이중주차는 차량, 방문차량은 단지, 구역 통제는 구역, 출차는 집계 기준)을 먼저 잠그고 다시 확인한 뒤 저장합니다(`src/stores/parkingLock.ts`). 하나만 성공하고 나머지는 `409`입니다.
</details>

<details>
<summary><b>예정 시각이 지나면 왜 자동으로 이동 완료하지 않나요?</b></summary>

시간이 지났다고 실제로 차가 이동한 것은 아니기 때문입니다. 지연 표시와 재알림(같은 건 5분에 한 번)을 제공하고, 완료는 이중주차한 차주가 직접 확인합니다.
</details>

<details>
<summary><b>관리자가 다른 단지 정보를 볼 수 있나요?</b></summary>

서버가 로그인 사용자(`req.user`)의 `complexId`로 조회 범위를 제한합니다. 클라이언트가 단지를 지정하는 방식이 아닙니다.
</details>

<details>
<summary><b>시간대는 어떻게 처리하나요?</b></summary>

DB에는 UTC로 저장하고, 날짜 검색과 알림 문구는 한국 시간(Asia/Seoul) 기준으로 계산합니다. 클라이언트는 시간대가 포함된 ISO 8601 문자열만 보낼 수 있습니다.
</details>

---

<div align="center">
<sub>
글꼴 <a href="https://github.com/orioncactus/pretendard">Pretendard</a> (SIL OFL 1.1, <code>public/fonts/OFL-Pretendard.txt</code>) ·
아이콘 <a href="https://lucide.dev">Lucide</a> 0.468.0 (ISC, <code>public/licenses/lucide.txt</code>) ·
3D <a href="https://threejs.org">Three.js</a> 0.187.0 (MIT, 설치 시 <code>public/vendor/three/LICENSE</code>로 복사)<br />
세션은 서버 메모리에 저장하므로 서버를 다시 시작하면 다시 로그인해야 합니다.
</sub>
</div>
