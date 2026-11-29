// 김명관 / 60220889
// 실시간 알림(SSE) — 화면이 열어 둔 연결을 사용자별로 보관하고, 새 알림이 저장되면 신호를 보냄
// 신호에는 내용이 없음. 화면이 신호를 받으면 로그인 확인을 거치는 기존 API로 알림을 조회함
// 연결 목록은 서버 메모리에 있으므로 서버 1대 기준 (서버를 다시 시작하면 화면이 다시 연결)

import type { Response } from 'express';

const clients = new Map<number, Set<Response>>();

// 연결을 등록하고, 연결이 끝났을 때 부를 해제 함수를 돌려줌
export function subscribe(userId: number, res: Response): () => void {
  const connections = clients.get(userId) ?? new Set<Response>();
  connections.add(res);
  clients.set(userId, connections);
  return () => {
    connections.delete(res);
    if (connections.size === 0 && clients.get(userId) === connections) clients.delete(userId);
  };
}

// 알림을 저장한 트랜잭션이 끝난 뒤에 호출 — 먼저 보내면 화면이 조회할 때 알림이 아직 없음
export function publish(userIds: number[]): void {
  for (const userId of new Set(userIds)) {
    for (const res of clients.get(userId) ?? []) res.write('data: new\n\n');
  }
}
