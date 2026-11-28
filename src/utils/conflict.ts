// 김명관 / 60220889
// 처리 중 상태가 바뀌었을 때 트랜잭션을 취소하고 409로 응답.
export class ConflictError extends Error {}
