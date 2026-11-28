# 차곡차곡

이웃과 함께 쓰는 아파트 주차 서비스.

고급웹프로그래밍 2026-2 기말 프로젝트 · 60220889 김명관

이중주차 사실과 이동 예정 시각을 막힌 차주에게 알리고, 웹에서 이동 시간을 조율하는 서비스입니다.
방문차량 등록과 구역 안내, 단지 전체의 추정 여유 면수도 제공합니다.

## 실행 순서

```bash
# 1. .env.example을 복사하여 .env를 만들고 DATABASE_URL에 Supabase Session pooler 연결 문자열 입력
# 2. 설치 (Prisma Client도 함께 생성)
npm install
# 3. DB 초기화 + 마이그레이션 + 시드 데이터 (연결된 DB의 모든 데이터가 삭제됨)
npm run reset
# 4. 서버 실행 → http://localhost:3000
npm run dev
```

`npm run check`는 타입 검사입니다.

## 시드 계정 (테스트용, 비밀번호는 모두 `pass1234`)

| 이메일 | 이름 | 권한 | 단지 | 차량 |
|---|---|---|---|---|
| admin@test.com | 관리사무소 | 관리자 | 명지숲마을 | — |
| a@test.com | 홍길동 | 입주민 | 명지숲마을 | 12가3456, 34나5678 |
| b@test.com | 주민B | 입주민 | 명지숲마을 | 56다7890 |
| c@test.com | 주민C | 입주민 | 명지숲마을 | 78라1234, 22사3333 |
| d@test.com | 주민D | 입주민 | 솔빛마을 | 90마5678 |

시드에는 C(78라1234)가 A(34나5678)를 막고 있는 진행 중 이중주차 1건이 있습니다.

## 평가용 요청 (requests.http)

- `npm run reset` 직후 **01번부터 순서대로** 실행합니다. 본문과 경로의 id는 시드 데이터 기준입니다.
- 시드 이중주차의 이동 예정 시각이 `reset 시각 + 10시간`이므로 reset 후 몇 시간 안에 실행합니다.
- 자동 확인: 서버를 실행한 상태에서 `npm run test:http` (`tools/run-requests.mjs`)

## 폴더 구조

| 경로 | 내용 |
|---|---|
| `prisma/` | schema.prisma, migrations, seed.ts |
| `src/routes/` | URL과 Controller 연결 |
| `src/controllers/` | 입력 검증, 권한 확인, 상태 코드와 응답 결정 |
| `src/stores/` | Prisma를 사용하는 데이터 접근 (HTTP를 알지 못함) |
| `src/middlewares/` | 로그인·관리자 확인, id 검증, 공통 에러 처리 |
| `src/utils/` | 입력 검증, 알림 문구, 구역 안내·여유 면수 계산 |
| `public/` | 화면 (HTML, CSS, JavaScript) |

## 고유 기능과 구현 위치

| 기능 | 주요 위치 |
|---|---|
| ① 차량번호를 이용한 이중주차 알림 자동 생성 | `doubleParkingController.create`, `doubleParkingStore.createWithTargets` |
| ② 이동 희망 시각 제안과 비대면 응답 | `targetController.createMoveRequest`, `moveRequestController`, `doubleParkingController.complete` |
| ③ 방문차량 등록과 구역 안내 | `visitorController.create`, `utils/zoneGuide.ts` |
| ④ 단지 전체 주차 여유 안내 | `parkingController`, `parkingStore.getAvailability`, `utils/availability.ts` |

## 화면

로그인 후 **홈**(내 차 차단 여부 · 여유 면수 · 다가오는 방문차량 · 최근 알림)에서 시작합니다.
주차 구역 안내, 이중주차, 이동 요청·알림, 방문차량(목록 · 상세 · 등록·수정), 내 차량,
관리사무소 전용 구역 통제 · 방문차량 조회 화면이 있으며 모바일에서는 하단 탭바로 이동합니다.
글꼴은 `public/fonts`의 Pretendard(SIL Open Font License, `OFL-Pretendard.txt`)를 사용합니다.
아이콘은 로컬 SVG 스프라이트의 Lucide 0.468.0을 사용합니다(`public/licenses/lucide.txt`).
모바일·태블릿 하단 메뉴는 홈, 주차장, 이동 요청, 방문차량, 내 차량입니다.
이중주차 등록은 홈의 **이중주차 알리기** 또는 이동 요청의 **내 이중주차 관리**에서 이용합니다.

## 브라우저 알림

오른쪽 위 프로필 메뉴의 **브라우저 알림 켜기**로 권한을 허용하면 새 알림이 팝업으로도 표시됩니다(약 20초 주기 확인).
세션은 서버 메모리에 저장하므로 서버를 다시 시작하면 다시 로그인해야 합니다.
