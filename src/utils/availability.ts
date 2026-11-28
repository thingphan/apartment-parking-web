// 김명관 / 60220889
// 고유④ 단지 전체 추정 여유 면수 계산 — 순수 함수

export interface AvailabilityInput {
  totalSpaces: number;     // 단지 모든 구역의 주차면 수 합
  baselineCount: number;   // 집계 시작 시점의 단지 내 차량 수
  inCount: number;         // 집계 시작 이후 입차 수
  outCount: number;        // 집계 시작 이후 출차 수
}

export function calcAvailability(input: AvailabilityInput) {
  const estimatedVehicles = input.baselineCount + input.inCount - input.outCount;
  // 이중주차로 차량 수가 면수를 넘을 수 있으므로 여유 면수는 0 미만이 되지 않게 함
  const availableSpaces = Math.max(0, input.totalSpaces - estimatedVehicles);
  return { estimatedVehicles, availableSpaces };
}
