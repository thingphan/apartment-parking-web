// 김명관 / 60220889 — 주차 장면 배치 계산 (화면·Three.js와 무관한 순수 함수)
// 서버에는 실제 주차 좌표가 없으므로 "누가 누구 앞에 이중주차했는지" 관계만 가상의 주차장에 배치함

export const SLOT_WIDTH = 3.2;           // 주차 칸 폭
export const MAIN_ROW_Z = -3.2;          // 뒤쪽 주차 줄 (막힌 차량이 서는 줄)
export const FRONT_ROW_Z = 9.4;          // 앞쪽 주차 줄 (배경)
export const AISLE_Z = 2.65;              // 통로 — 이중주차 차량이 가로로 서는 위치
export const MAIN_SLOTS = [-8, -7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8];

// 장면에 장식용 배경 차량을 넣을지 여부
export const SHOW_BACKGROUND_CARS = true;

const TYPES = ['sedan', 'hatch', 'suv', 'van'];
// 상대 차량 색 — 내 차(초록)와 겹치지 않는 색만 사용
const OTHER_COLORS = ['#d9544c', '#f1b434', '#4a86d8', '#e9ecee', '#6a7580', '#e07a3f', '#8a76c9'];
// 배경 차량은 눈에 덜 띄는 옅은 색
const BACKGROUND_COLORS = ['#cfd4d8', '#e8e9ea', '#9aa4ac', '#b9c7d3', '#d8cfc0', '#aab7ae'];
export const OWN_COLOR = '#2f9e6a';

// 문자열 → 숫자: 같은 번호판은 항상 같은 차종과 색
export function hashText(text) {
  let hash = 2166136261;
  for (const char of String(text)) {
    hash ^= char.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function carStyle(plate, own) {
  const hash = hashText(plate);
  return {
    type: TYPES[hash % TYPES.length],
    color: own ? OWN_COLOR : OTHER_COLORS[(hash >>> 4) % OTHER_COLORS.length],
  };
}

// 칸 번호들 — 대상 차량을 가운데 근처에 나란히 배치
function targetSlots(count) {
  const start = -Math.floor((count - 1) / 2);
  return Array.from({ length: count }, (_, i) => start + i);
}

/**
 * mode: 'blocked'(내 차가 막힘) | 'parker'(내가 막음) | 'clear'(이중주차 없음)
 * cars: 화면이 만든 차량 정보 [{ key, plate, own, kind, status }]
 *   kind: 'target'(막힌 차) | 'blocker'(상대 이중주차) | 'parker-own'(내 이중주차) | 'clear'
 */
export function layoutScene(mode, cars) {
  const targets = cars.filter((car) => car.kind === 'target' || car.kind === 'clear');
  const slots = targetSlots(Math.max(targets.length, 1));
  const placed = targets.map((car, i) => ({
    ...car, x: slots[i] * SLOT_WIDTH, z: MAIN_ROW_Z, angle: 0, slot: slots[i], ...carStyle(car.plate, car.own),
  }));

  const crosser = cars.find((car) => car.kind === 'blocker' || car.kind === 'parker-own');
  if (crosser) {
    const center = placed.reduce((sum, car) => sum + car.x, 0) / (placed.length || 1);
    // 차 앞부분이 오른쪽을 향하도록 가로로 배치, 대상과 살짝 어긋나게
    placed.push({
      ...crosser, x: center + (placed.length === 1 ? 0.7 : 0), z: AISLE_Z, angle: Math.PI / 2,
      ...carStyle(crosser.plate, crosser.own),
    });
  }
  return { cars: placed, blockedSlots: crosser ? placed.filter((c) => c.angle === 0).map((c) => c.slot) : [] };
}

// 배경 차량 — 대상 칸과 바로 옆 칸은 비워 두어 상황이 잘 보이게 함
export function layoutBackground(usedSlots) {
  if (!SHOW_BACKGROUND_CARS) return [];
  const reserved = new Set();
  for (const slot of usedSlots) for (const near of [-1, 0, 1]) reserved.add(slot + near);
  const result = [];
  const add = (row, slot, z, angle) => {
    const hash = hashText(`bg-${row}-${slot}`);
    result.push({
      x: slot * SLOT_WIDTH, z, angle,
      type: TYPES[hash % TYPES.length],
      color: BACKGROUND_COLORS[(hash >>> 5) % BACKGROUND_COLORS.length],
    });
  };
  for (const slot of MAIN_SLOTS) {
    if (!reserved.has(slot) && hashText(`main-${slot}`) % 10 < 6) add('main', slot, MAIN_ROW_Z, 0);
  }
  for (const slot of MAIN_SLOTS) {
    if (hashText(`front-${slot}`) % 10 < 4) add('front', slot, FRONT_ROW_Z, Math.PI);
  }
  return result;
}
