// 김명관 / 60220889
// 알림 문구 — 서버와 시드가 같은 문구를 쓰도록 한 곳에서 관리
import { formatKst } from './time.js';

export function doubleParked(
  parkerPlate: string, blockedPlate: string, expectedMoveAt: Date, memo: string | null,
): string {
  const base = `${parkerPlate} 차량이 회원님의 ${blockedPlate} 차량 앞에 이중주차했습니다. `
    + `이동 예정 ${formatKst(expectedMoveAt)}`;
  return memo ? `${base} · 위치: ${memo}` : base;
}

export function timeChanged(parkerPlate: string, newTime: Date): string {
  return `${parkerPlate} 차량의 이동 예정 시각이 ${formatKst(newTime)}(으)로 변경되었습니다.`;
}

export function moveRequested(blockedPlate: string, desiredAt: Date, message: string): string {
  const base = `${blockedPlate} 차주가 ${formatKst(desiredAt)}까지 이동을 요청했습니다.`;
  return message ? `${base} "${message}"` : base;
}

export function timeProposed(parkerPlate: string, proposedAt: Date): string {
  return `${parkerPlate} 차주가 ${formatKst(proposedAt)} 이동을 제안했습니다. 동의 또는 거절해 주세요.`;
}

export function requestAccepted(parkerPlate: string, newTime: Date): string {
  return `${parkerPlate} 차주가 요청을 수락했습니다. 이동 예정 ${formatKst(newTime)}`;
}

export function proposalAgreed(blockedPlate: string, newTime: Date): string {
  return `${blockedPlate} 차주가 제안 시각 ${formatKst(newTime)}에 동의했습니다. 이 시각까지 이동해 주세요.`;
}

export function proposalDeclined(blockedPlate: string): string {
  return `${blockedPlate} 차주가 제안 시각을 거절했습니다.`;
}

export function moved(parkerPlate: string): string {
  return `${parkerPlate} 차량이 이동을 완료했습니다. 이제 출차할 수 있습니다.`;
}

export function requestCancelled(blockedPlate: string): string {
  return `${blockedPlate} 차주가 이동 요청을 취소했습니다.`;
}

export function moveReminder(blockedPlate: string): string {
  return `${blockedPlate} 차주가 다시 알림을 보냈습니다. 이동 예정 시각이 지났어요. 차량 이동 또는 예정 시각을 확인해 주세요.`;
}
